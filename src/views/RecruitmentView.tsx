import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CARD_BY_ID, CLASS_LABEL, DEMO_CARDS, type UiCardDefinition } from '../client/gameData';
import { DEFAULT_POOL, GACHA_CONFIG, derivePoolMembers } from '../data/load-gacha-data';
import { performPull } from '../data/recruitment';
import type { PullOutcome } from '../data/recruitment';
import { applyPullOutcome, getActiveAccountName, getActiveCollection, isTestAccount } from '../data/player-collection';
import { getCardPresentation } from '../data/card-presentation';
import { CardFrame } from '../components/cards/CardFrame';
import type { CardFrameProps } from '../components/cards/CardFrame';
import { Panel } from '../components/ui/Panel';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { OrundumIcon } from '../components/ui/OrundumIcon';
import { ScenicBackdrop, ScenicBannerLayer } from '../components/ui/ScenicBackdrop';
import { useAppSettings } from '../data/app-settings';
import headhuntingBannerArt from '../assets/images/headhunting_banner_art_1795044169776.jpg';

interface RecruitmentViewProps {
  readonly onBack: () => void;
  readonly onOpenDeckEditor?: () => void;
}

interface SlotPullStatus {
  readonly isNew: boolean;
  readonly afterCount: number;
  readonly convertedOriginite: number;
}

interface PendingReveal {
  readonly outcome: PullOutcome;
  readonly seed: number;
  readonly revealed: number;
  readonly slotStatuses: readonly SlotPullStatus[];
}

/**
 * 干员寻访：
 * 合成玉单货币；先算后演——performPull 纯函数产出结果 → applyPullOutcome 落库 → 演出只回放已落库结果；
 * seed 存入 pullHistory，结果可复现可审计。重复持有（≥2）自动转化为合成玉。
 */
export function RecruitmentView({ onBack, onOpenDeckEditor }: RecruitmentViewProps) {
  const { uiTheme } = useAppSettings();
  const isLight = uiTheme === 'light';
  const [accountName] = useState(() => getActiveAccountName());
  const [isTest] = useState(() => isTestAccount());
  const [collection, setCollection] = useState(() => getActiveCollection());
  const [pending, setPending] = useState<PendingReveal | null>(null);
  const [inspectCard, setInspectCard] = useState<UiCardDefinition | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const revealGridRef = useRef<HTMLDivElement | null>(null);

  const prefersReducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  const rarityOf = (cardId: CardFrameCardId) => CARD_BY_ID.get(cardId)?.rarity ?? 0;
  const membersByRarity = useMemo(() => derivePoolMembers(DEMO_CARDS, DEFAULT_POOL).byRarity, []);
  const economy = GACHA_CONFIG.economy;
  const ownedSpeciesCount = useMemo(
    () => DEMO_CARDS.filter((c) => (collection.owned[c.card_id] ?? 0) > 0).length,
    [collection.owned],
  );

  // 十连逐张揭示（可跳过）：只回放已落库结果；揭示节奏按稀有度分级制造期待感
  useEffect(() => {
    if (!pending || pending.revealed >= pending.outcome.results.length) return;
    const nextRarity = rarityOf(pending.outcome.results[pending.revealed]);
    const delay = prefersReducedMotion ? 90 : nextRarity >= 6 ? 850 : nextRarity === 5 ? 550 : 180;
    const timer = window.setTimeout(() => {
      setPending((prev) =>
        prev ? { ...prev, revealed: Math.min(prev.outcome.results.length, prev.revealed + 1) } : prev,
      );
      if (!prefersReducedMotion && nextRarity >= 6) {
        revealGridRef.current?.animate?.(
          [
            { transform: 'translate(0, 0)' },
            { transform: 'translate(-3px, 2px)' },
            { transform: 'translate(3px, -2px)' },
            { transform: 'translate(0, 0)' },
          ],
          { duration: 420, easing: 'ease-out' },
        );
      }
    }, delay);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, prefersReducedMotion]);

  const pull = (count: 1 | 10) => {
    const current = getActiveCollection();
    const cost = count === 10 ? DEFAULT_POOL.cost.ten : DEFAULT_POOL.cost.single;
    if (current.currency.originite < cost) {
      setNotice(
        `合成玉不足：本次需要 ${cost}，当前 ${current.currency.originite}，还差 ${cost - current.currency.originite}。完成对局可获得合成玉。`,
      );
      return;
    }

    const seed = Math.floor(Math.random() * 2 ** 31);
    const outcome = performPull({
      owned: current.owned,
      since6Star: current.pity[DEFAULT_POOL.poolId]?.since6Star ?? 0,
      membersByRarity,
      economy,
      count,
      seed,
    });

    // 记录逐抽收录/重复转化快照，确保演出底部标注与真实落库一致
    const simOwned: Record<string, number> = { ...current.owned };
    const slotStatuses: SlotPullStatus[] = outcome.results.map((cardId) => {
      const before = simOwned[cardId] ?? 0;
      if (before >= 2) {
        const rarKey = String(CARD_BY_ID.get(cardId)?.rarity ?? 3) as keyof typeof economy.conversion;
        return {
          isNew: false,
          afterCount: 2,
          convertedOriginite: economy.conversion[rarKey] ?? 0,
        };
      }
      const after = before + 1;
      simOwned[cardId] = after;
      return {
        isNew: before === 0,
        afterCount: after,
        convertedOriginite: 0,
      };
    });

    const updated = applyPullOutcome(outcome, DEFAULT_POOL.poolId, seed, count);
    setCollection(updated);
    setPending({ outcome, seed, revealed: 0, slotStatuses });
    setNotice(null);
  };

  const since6Star = collection.pity[DEFAULT_POOL.poolId]?.since6Star ?? 0;
  const pityPercent = Math.min(100, Math.round((since6Star / DEFAULT_POOL.pity.hardPityAt) * 100));
  const balance = collection.currency.originite;
  const singleCost = DEFAULT_POOL.cost.single;
  const tenCost = DEFAULT_POOL.cost.ten;
  const allRevealed = pending !== null && pending.revealed >= pending.outcome.results.length;
  const conversionTotal = pending?.outcome.originiteGained ?? 0;
  const maxResultRarity = pending ? Math.max(...pending.outcome.results.map((id) => rarityOf(id))) : 0;
  const isSinglePull = pending?.outcome.results.length === 1;

  const renderResultCard = (cardId: CardFrameCardId, index: number, slot?: SlotPullStatus) => {
    const definition = CARD_BY_ID.get(cardId) as UiCardDefinition | undefined;
    const rarity = definition?.rarity ?? 0;
    const revealCls = prefersReducedMotion ? '' : `gacha-reveal-${Math.min(Math.max(rarity, 4), 6)}`;

    return (
      <div key={`${cardId}-${index}`} className={`relative flex flex-col gap-1 ${revealCls}`}>
        <div className="relative">
          <CardFrame
            cardId={cardId}
            definition={definition}
            variant="deck"
            interactive
            onClick={() => {
              if (definition) setInspectCard(definition);
            }}
            className={`w-full ${
              rarity >= 6
                ? 'ring-2 ring-amber-400 shadow-[0_0_16px_rgba(245,185,66,0.55)]'
                : rarity === 5
                  ? 'ring-1 ring-fuchsia-400/80 shadow-[0_0_10px_rgba(232,121,249,0.4)]'
                  : ''
            }`}
          />
          {!prefersReducedMotion && rarity === 5 && (
            <div className="absolute inset-0 z-10 pointer-events-none gacha-burst-5 bg-[radial-gradient(circle_at_50%_45%,rgba(232,121,249,0.5),rgba(245,185,66,0.3)_45%,transparent_70%)]" />
          )}
          {!prefersReducedMotion && rarity >= 6 && (
            <>
              <div className="absolute inset-0 z-10 pointer-events-none gacha-burst-6 bg-[radial-gradient(circle_at_50%_40%,rgba(255,236,160,0.85),rgba(245,185,66,0.45)_45%,transparent_72%)]" />
              <div className="absolute inset-x-2 inset-y-0 z-10 pointer-events-none gacha-beam-6 bg-gradient-to-b from-amber-200/85 via-amber-400/30 to-transparent" />
              <div className="absolute inset-0 overflow-hidden pointer-events-none z-10">
                <div className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent gacha-sweep" />
              </div>
            </>
          )}
        </div>
        {slot && (
          <div className="text-center text-[10px] font-mono leading-none tabular-nums">
            {slot.convertedOriginite > 0 ? (
              <span className="text-emerald-300 light:text-emerald-700">重复转化 +{slot.convertedOriginite} 玉</span>
            ) : slot.isNew ? (
              <span className="text-amber-300 light:text-amber-700 font-bold">新收录 · 1/2</span>
            ) : (
              <span className="text-sky-300 light:text-sky-700">持有 +1 · {slot.afterCount}/2</span>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="relative min-h-screen w-full bg-[#12161b] text-[#e8e9e6] light:bg-[#eef2f6] light:text-slate-900 flex flex-col items-center justify-center p-3 sm:p-6 select-none overflow-hidden">
      <ScenicBackdrop
        scene="terra-landscape"
        fade="diagonal-tr"
        opacityClassName="opacity-[0.42] light:opacity-[0.2]"
        tint="radial-gradient(circle at 76% 24%, rgba(229,165,43,0.16) 0%, transparent 58%)"
      />
      <Panel
        variant="raised"
        cornerCut="lg"
        scanlines
        className="relative z-10 w-full max-w-4xl border border-[#4a555b] bg-[#161b22]/92 light:border-[#c5d0dd] light:bg-white/96 backdrop-blur-sm shadow-2xl light:shadow-[0_18px_48px_rgba(15,23,42,0.12)] flex flex-col overflow-hidden"
      >
        {/* Terminal Header */}
        <div className="relative flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-[#14171a] border-b border-[#363f45] light:bg-slate-50 light:border-slate-200 overflow-hidden">
          <ScenicBannerLayer
            scene="lungmen-night"
            fade="right"
            opacityClassName="opacity-35 light:opacity-18"
            tint="radial-gradient(circle at 80% 45%, rgba(229,165,43,0.16) 0%, transparent 58%)"
          />
          <div className="relative z-10 flex items-center gap-2 sm:gap-3">
            <Button variant="ghost" size="sm" onClick={onBack} className="text-xs px-2 sm:px-3">
              ◀ 返回
            </Button>
            <span className="w-1.5 h-5 bg-[#e5a52b] light:bg-amber-600" />
            <div>
              <h2 className="text-sm sm:text-base font-black tracking-widest text-slate-100 light:text-slate-900 uppercase m-0 leading-tight">
                干员寻访 · RECRUITMENT
              </h2>
              <span className="text-[10px] font-mono text-slate-400 light:text-slate-600 tracking-wider tabular-nums">
                {DEFAULT_POOL.label} · 6★ 2% · 51 抽起递增 · 99 抽必出
              </span>
            </div>
          </div>
          <div className="relative z-10 flex flex-wrap items-center gap-2.5 text-xs font-mono tabular-nums">
            {isTest && (
              <span className="text-[9px] font-black text-rose-300 bg-rose-950/70 border border-rose-500/60 light:text-rose-700 light:bg-rose-50 light:border-rose-300 px-1.5 py-0.5">
                TEST
              </span>
            )}
            <span className="text-slate-400 light:text-slate-600">
              账户 <strong className="text-slate-200 light:text-slate-900">{accountName}</strong> · 已收录 {ownedSpeciesCount}/{DEMO_CARDS.length}
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-300 light:text-amber-700 font-bold">
              <OrundumIcon size="sm" />
              <span>合成玉 {balance}</span>
            </span>
            {onOpenDeckEditor && (
              <Button variant="outline" size="sm" onClick={onOpenDeckEditor} className="text-xs">
                编制卡组
              </Button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 bg-gradient-to-b from-[#1b2025] to-[#14181c] light:from-slate-50 light:to-white">
          {notice && (
            <div className="px-3 py-2 bg-rose-950/70 border border-rose-500/60 text-rose-200 light:bg-rose-50 light:border-rose-300 light:text-rose-700 text-xs flex items-center justify-between">
              <span>⚠️ {notice}</span>
              <button type="button" onClick={() => setNotice(null)} className="text-rose-400 hover:text-white light:text-rose-600 light:hover:text-rose-900 ml-2 cursor-pointer">
                ✕
              </button>
            </div>
          )}

          {/* Pity Progress & Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[220px]">
              <div className="text-[11px] font-mono text-slate-300 light:text-slate-700 mb-1 tabular-nums">
                6★ 保底进度：{since6Star}/{DEFAULT_POOL.pity.hardPityAt}
                {since6Star >= DEFAULT_POOL.pity.softPityFrom ? ' · 概率提升中' : ''}
                {since6Star > 0 ? ` · 距必出还剩 ${DEFAULT_POOL.pity.hardPityAt - since6Star} 抽` : ''}
              </div>
              <div className="relative h-2 bg-[#0d1117] border border-[#2b353e] light:bg-slate-200 light:border-slate-300 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-amber-700 to-amber-400 light:from-amber-600 light:to-amber-500 transition-all" style={{ width: `${pityPercent}%` }} />
                {!prefersReducedMotion && (
                  <div className="absolute inset-y-0 w-1/4 bg-gradient-to-r from-transparent via-white/60 to-transparent gacha-progress-shine pointer-events-none" />
                )}
              </div>
              <div className="text-[10px] font-mono text-slate-500 light:text-slate-600 mt-1 tabular-nums">
                重复转化返还：4★ +{economy.conversion['4']} · 5★ +{economy.conversion['5']} · 6★ +{economy.conversion['6']}（持有满 2 张后自动触发）
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => pull(1)}
                disabled={balance < singleCost}
                title={balance < singleCost ? `还差 ${singleCost - balance} 合成玉` : undefined}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span>单抽</span>
                  <OrundumIcon size="xs" />
                  <span>{singleCost}</span>
                </span>
              </Button>
              <Button
                variant="primary"
                size="md"
                cornerCut
                onClick={() => pull(10)}
                disabled={balance < tenCost}
                className="font-bold px-5"
                title={balance < tenCost ? `还差 ${tenCost - balance} 合成玉` : undefined}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span>十连</span>
                  <OrundumIcon size="xs" />
                  <span>{tenCost}</span>
                </span>
              </Button>
            </div>
          </div>

          {/* Results */}
          {pending && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-slate-400 light:text-slate-600 tabular-nums">
                  寻访结果（seed {pending.seed} · 点击任意干员可查看完整档案）
                </span>
                {!allRevealed ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPending({ ...pending, revealed: pending.outcome.results.length })}
                  >
                    跳过动画 ▶▶
                  </Button>
                ) : (
                  <span className="text-[11px] font-mono font-bold text-amber-300 light:text-amber-700 tabular-nums">
                    {conversionTotal > 0 ? `重复转化 ×${pending.outcome.conversions.length}：+${conversionTotal} 合成玉` : '全部干员已加入库存'}
                  </span>
                )}
              </div>
              <div
                ref={revealGridRef}
                className={
                  isSinglePull
                    ? 'max-w-[210px] mx-auto'
                    : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-3'
                }
                onClick={() => !allRevealed && setPending({ ...pending, revealed: pending.outcome.results.length })}
              >
                {pending.outcome.results.map((cardId, index) =>
                  index < pending.revealed ? (
                    renderResultCard(cardId, index, pending.slotStatuses[index])
                  ) : (
                    <div
                      key={`pending-${index}`}
                      className="min-h-[178px] bg-[#0d1117] border border-[#2b353e] light:bg-slate-100 light:border-slate-300 flex items-center justify-center text-slate-600 light:text-slate-400 text-xl font-mono cursor-pointer"
                    >
                      ✦
                    </div>
                  ),
                )}
              </div>
              {allRevealed && maxResultRarity >= 5 && (
                <div
                  className={`animate-fade-in px-3 py-1.5 border text-center font-black tracking-widest text-sm ${
                    maxResultRarity >= 6
                      ? 'bg-gradient-to-r from-amber-950/80 via-amber-500/25 to-amber-950/80 border-amber-400 text-amber-300 light:from-amber-50 light:via-amber-100 light:to-amber-50 light:border-amber-500 light:text-amber-800 shadow-[0_0_14px_rgba(245,185,66,0.4)]'
                      : 'bg-gradient-to-r from-fuchsia-950/70 via-fuchsia-500/20 to-fuchsia-950/70 border-fuchsia-400/80 text-fuchsia-200 light:from-fuchsia-50 light:via-fuchsia-100 light:to-fuchsia-50 light:border-fuchsia-400 light:text-fuchsia-800'
                  }`}
                >
                  {maxResultRarity >= 6 ? '★★★★★★ 六星干员，加入作战！' : '★★★★★ 五星干员，加入作战！'}
                </div>
              )}
            </div>
          )}

          {!pending && (
            <div className="relative overflow-hidden border border-[#3a4654] bg-[#0e1319] light:border-slate-300 light:bg-slate-100 min-h-[170px] sm:min-h-[196px] flex flex-col justify-end p-4 sm:p-6 shadow-inner">
              <img
                src={headhuntingBannerArt}
                alt="罗德岛标准寻访卡池"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-85 light:opacity-55"
                style={{
                  maskImage: 'linear-gradient(95deg, rgba(0,0,0,0.08) 4%, rgba(0,0,0,0.62) 45%, rgba(0,0,0,1) 82%)',
                  WebkitMaskImage: 'linear-gradient(95deg, rgba(0,0,0,0.08) 4%, rgba(0,0,0,0.62) 45%, rgba(0,0,0,1) 82%)',
                }}
              />
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  background: isLight
                    ? 'linear-gradient(90deg, rgba(255,255,255,0.95) 0%, rgba(248,250,252,0.78) 50%, rgba(248,250,252,0.28) 100%)'
                    : 'linear-gradient(90deg, rgba(11,15,20,0.94) 0%, rgba(11,15,20,0.72) 50%, rgba(11,15,20,0.34) 100%)',
                }}
              />
              <div className="relative z-10 max-w-lg space-y-1.5">
                <div className="text-[10px] font-mono font-bold tracking-widest text-amber-300 light:text-amber-700 uppercase">
                  STANDARD HEADHUNTING · {DEFAULT_POOL.label}
                </div>
                <div className="text-base sm:text-lg font-black text-white light:text-slate-900 tracking-wide">
                  消耗合成玉寻访干员，收录后即可用于卡组构筑
                </div>
                <div className="text-[11px] font-mono text-slate-300 light:text-slate-700 leading-relaxed">
                  新干员收录进库存（同名上限 2 张）· 重复干员自动转化为合成玉 · 完成对局（胜 +{economy.battleRewards.win} / 负 +{economy.battleRewards.lose}）补充合成玉
                </div>
              </div>
            </div>
          )}
        </div>

        {/* History Footer */}
        <div className="px-4 sm:px-5 py-3 bg-[#121518] border-t border-[#313b43] light:bg-slate-50 light:border-slate-200 text-[10px] font-mono text-slate-400 light:text-slate-600 space-y-1">
          <div className="flex items-center justify-between">
            <span className="tracking-wider tabular-nums">最近寻访记录（{collection.pullHistory.length}/200）</span>
            <Button variant="ghost" size="sm" onClick={onBack}>
              ◀ 返回主菜单
            </Button>
          </div>
          {collection.pullHistory.length === 0 ? (
            <div className="text-slate-600 light:text-slate-400">暂无寻访记录</div>
          ) : (
            collection.pullHistory.slice(0, 5).map((record) => {
              const sixStars = record.results.filter((cardId) => CARD_BY_ID.get(cardId)?.rarity === 6);
              return (
                <div key={record.id} className="flex flex-wrap items-center justify-between gap-2 text-slate-500 light:text-slate-600 tabular-nums">
                  <span>
                    {new Date(record.ts).toLocaleTimeString('zh-CN', { hour12: false })} · {record.count === 10 ? '十连' : '单抽'}
                    {sixStars.length > 0 ? (
                      <span className="text-amber-300 light:text-amber-700 font-bold"> · 6★ {sixStars.map((cardId) => CARD_BY_ID.get(cardId)?.card_name_zh ?? cardId).join('/')}</span>
                    ) : (
                      ' · 无 6★'
                    )}
                  </span>
                  <span>
                    -{record.cost} 玉{record.conversions.length > 0 ? ` · 转化 ×${record.conversions.length} +${record.conversions.reduce((sum, c) => sum + c.originite, 0)} 玉` : ''}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </Panel>

      {/* Revealed Card Quick Dossier Modal */}
      <Modal
        isOpen={Boolean(inspectCard)}
        onClose={() => setInspectCard(null)}
        title={inspectCard?.card_name_zh ?? '干员档案'}
        codeName={inspectCard?.card_id}
        size="sm"
        footer={
          <Button variant="secondary" size="sm" onClick={() => setInspectCard(null)}>
            关闭
          </Button>
        }
      >
        {inspectCard && (() => {
          const p = getCardPresentation(inspectCard.card_id);
          const ownedCount = collection.owned[inspectCard.card_id] ?? 0;
          return (
            <div className="space-y-3 text-xs">
              <div className="flex justify-center">
                <CardFrame
                  cardId={inspectCard.card_id}
                  definition={inspectCard}
                  presentation={p}
                  variant="preview"
                  interactive={false}
                  ownedCount={ownedCount}
                  showOwnership
                  className="max-w-[220px] min-h-[260px]"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 light:text-slate-700">
                <Badge variant="class" value={p.profession}>{CLASS_LABEL[p.profession] ?? p.profession}</Badge>
                <span className="text-emerald-300 light:text-emerald-700 font-bold">当前库存：{ownedCount} / 2</span>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

type CardFrameCardId = CardFrameProps['cardId'];
