import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CARD_BY_ID, CLASS_LABEL, DEMO_CARDS, type UiCardDefinition } from '../client/gameData';
import { DEFAULT_POOL, GACHA_CONFIG, derivePoolMembers } from '../data/load-gacha-data';
import { performPull } from '../data/recruitment';
import type { PullOutcome } from '../data/recruitment';
import { applyPullOutcome, getActiveAccountName, getActiveCollection, isTestAccount } from '../data/player-collection';
import { getCardPresentation } from '../data/card-presentation';
import { CardFrame } from '../components/cards/CardFrame';
import type { CardFrameProps } from '../components/cards/CardFrame';
import { RhodesCardBack, type CardBackAura } from '../components/cards/RhodesCardBack';
import { Panel } from '../components/ui/Panel';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { OrundumIcon } from '../components/ui/OrundumIcon';
import { ScenicBackdrop, ScenicBannerLayer } from '../components/ui/ScenicBackdrop';
import { useAppSettings } from '../data/app-settings';
import { playGachaSfx, playTacticalSfx } from '../audio/bgmPlayer';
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
  readonly revealedSlots: readonly boolean[];
  readonly chargingSlot: number | null;
  readonly upgradeSlot: number | null;
  readonly upgradeTier: 'gold' | 'rainbow' | null;
  readonly instantReveal: boolean;
  readonly slotStatuses: readonly SlotPullStatus[];
  readonly autoPlaying: boolean;
}

interface LegendaryParticleSpec {
  readonly left: string;
  readonly top: string;
  readonly px: string;
  readonly py: string;
  readonly sizeCls: string;
  readonly delay: string;
  readonly dur: string;
}

// 6★ 传说卡牌翻开瞬间的金色火星微粒轨迹（沿卡框边缘四散漂浮升腾，同步 25% 放慢的 6★ 翻牌节奏）
const LEGENDARY_PARTICLES: readonly LegendaryParticleSpec[] = [
  { left: '16%', top: '22%', px: '-52px', py: '-68px', sizeCls: 'w-2 h-2', delay: '0.2s', dur: '1.22s' },
  { left: '84%', top: '20%', px: '56px', py: '-64px', sizeCls: 'w-2 h-2', delay: '0.22s', dur: '1.18s' },
  { left: '12%', top: '52%', px: '-64px', py: '-28px', sizeCls: 'w-1.5 h-1.5', delay: '0.25s', dur: '1.28s' },
  { left: '88%', top: '48%', px: '66px', py: '-26px', sizeCls: 'w-2 h-2', delay: '0.24s', dur: '1.25s' },
  { left: '18%', top: '80%', px: '-54px', py: '24px', sizeCls: 'w-1.5 h-1.5', delay: '0.28s', dur: '1.15s' },
  { left: '82%', top: '78%', px: '58px', py: '26px', sizeCls: 'w-1.5 h-1.5', delay: '0.26s', dur: '1.18s' },
  { left: '34%', top: '10%', px: '-28px', py: '-78px', sizeCls: 'w-2.5 h-2.5', delay: '0.19s', dur: '1.35s' },
  { left: '66%', top: '12%', px: '30px', py: '-76px', sizeCls: 'w-2 h-2', delay: '0.21s', dur: '1.3s' },
  { left: '50%', top: '8%', px: '4px', py: '-88px', sizeCls: 'w-2.5 h-2.5', delay: '0.18s', dur: '1.4s' },
  { left: '28%', top: '90%', px: '-32px', py: '46px', sizeCls: 'w-1.5 h-1.5', delay: '0.29s', dur: '1.1s' },
  { left: '72%', top: '88%', px: '34px', py: '44px', sizeCls: 'w-1.5 h-1.5', delay: '0.3s', dur: '1.12s' },
  { left: '8%', top: '36%', px: '-70px', py: '-8px', sizeCls: 'w-1.5 h-1.5', delay: '0.28s', dur: '1.3s' },
  { left: '92%', top: '34%', px: '72px', py: '-10px', sizeCls: 'w-2 h-2', delay: '0.29s', dur: '1.32s' },
  { left: '26%', top: '32%', px: '-22px', py: '-54px', sizeCls: 'w-1.5 h-1.5', delay: '0.34s', dur: '1.08s' },
  { left: '74%', top: '30%', px: '24px', py: '-52px', sizeCls: 'w-1.5 h-1.5', delay: '0.35s', dur: '1.05s' },
  { left: '20%', top: '66%', px: '-44px', py: '-40px', sizeCls: 'w-1.5 h-1.5', delay: '0.31s', dur: '1.22s' },
  { left: '80%', top: '64%', px: '46px', py: '-38px', sizeCls: 'w-1.5 h-1.5', delay: '0.32s', dur: '1.2s' },
  { left: '44%', top: '92%', px: '-12px', py: '54px', sizeCls: 'w-1.5 h-1.5', delay: '0.31s', dur: '1.15s' },
  { left: '58%', top: '90%', px: '16px', py: '52px', sizeCls: 'w-1.5 h-1.5', delay: '0.32s', dur: '1.12s' },
  { left: '48%', top: '20%', px: '-4px', py: '-68px', sizeCls: 'w-2 h-2', delay: '0.39s', dur: '1.25s' },
];

/**
 * 干员寻访：
 * 合成玉单货币；先算后演——performPull 纯函数产出结果 → applyPullOutcome 落库 → 3D 卡背手动翻牌演出；
 * 背面未翻开前可通过边缘漏光窥见稀有度；5★ 继承原 6★ 爆发特效，6★ 具备炉石传说级震动、强金光、粒子与翻动金光拖影。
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
  const timersRef = useRef<number[]>([]);
  const pendingRef = useRef<PendingReveal | null>(null);
  const flippingSlotsRef = useRef<Set<number>>(new Set());

  pendingRef.current = pending;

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

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    return () => {
      clearAllTimers();
    };
  }, [clearAllTimers]);

  const triggerRarityFeedback = useCallback(
    (rarity: number) => {
      if (rarity >= 6) {
        playGachaSfx('rarity6');
        if (!prefersReducedMotion) {
          // 6★ 炉石传说级翻开撞击震动：翻过中线瞬间触发强力多轴震撼
          revealGridRef.current?.animate?.(
            [
              { transform: 'translate(0, 0) rotate(0deg)' },
              { transform: 'translate(-2px, 1px) rotate(-0.2deg)', offset: 0.14 },
              { transform: 'translate(9px, -7px) rotate(0.75deg)', offset: 0.28 },
              { transform: 'translate(-9px, 6px) rotate(-0.7deg)', offset: 0.4 },
              { transform: 'translate(7px, -4px) rotate(0.5deg)', offset: 0.54 },
              { transform: 'translate(-5px, 3px) rotate(-0.35deg)', offset: 0.68 },
              { transform: 'translate(3px, -2px) rotate(0.2deg)', offset: 0.84 },
              { transform: 'translate(0, 0) rotate(0deg)' },
            ],
            { duration: 850, easing: 'ease-out' },
          );
        }
      } else {
        // 5★ 及以下统一使用翻牌音效且不触发震屏，震动与专属音效仅保留给 6★
        playGachaSfx('flip');
      }
    },
    [prefersReducedMotion],
  );

  const commitSlotReveal = useCallback(
    (index: number) => {
      const current = pendingRef.current;
      if (!current || current.revealedSlots[index]) return;
      const cardId = current.outcome.results[index];
      const rarity = rarityOf(cardId);
      flippingSlotsRef.current.delete(index);
      triggerRarityFeedback(rarity);

      setPending((prev) => {
        if (!prev) return prev;
        const nextRevealed = prev.revealedSlots.map((v, i) => (i === index ? true : v));
        return {
          ...prev,
          revealedSlots: nextRevealed,
          chargingSlot: prev.chargingSlot === index ? null : prev.chargingSlot,
          upgradeSlot: prev.upgradeSlot === index ? null : prev.upgradeSlot,
          upgradeTier: prev.upgradeSlot === index ? null : prev.upgradeTier,
        };
      });
    },
    [triggerRarityFeedback],
  );

  const runSlotFlipSequence = useCallback(
    (index: number, mode: 'auto' | 'manual', onSettled?: () => void) => {
      const current = pendingRef.current;
      if (!current || current.revealedSlots[index] || flippingSlotsRef.current.has(index)) {
        onSettled?.();
        return;
      }

      flippingSlotsRef.current.add(index);
      const rarity = rarityOf(current.outcome.results[index]);
      const isSingle = current.outcome.results.length === 1;

      if (prefersReducedMotion) {
        commitSlotReveal(index);
        if (onSettled) {
          scheduleTimer(onSettled, 70);
        }
        return;
      }

      // 玩家手动点击翻牌时响应迅速；6★ 整体翻开节奏比其他稀有度慢约 25% 以强化史诗厚重感
      const preChargeMs =
        rarity >= 6
          ? mode === 'manual'
            ? 115
            : isSingle
              ? 275
              : 200
          : mode === 'manual'
            ? rarity === 5
              ? 90
              : 20
            : isSingle
              ? 220
              : 160;
      const upgradeMs =
        rarity >= 6
          ? mode === 'manual'
            ? 300
            : 600
          : rarity === 5
            ? mode === 'manual'
              ? 160
              : 300
            : 0;
      const settleAfterFlipMs = rarity >= 6 ? 950 : rarity === 5 ? 440 : 180;

      if (preChargeMs <= 30 && upgradeMs === 0) {
        commitSlotReveal(index);
        if (onSettled) {
          scheduleTimer(onSettled, settleAfterFlipMs);
        }
        return;
      }

      setPending((prev) =>
        prev
          ? {
              ...prev,
              chargingSlot: index,
              upgradeSlot: null,
              upgradeTier: null,
            }
          : prev,
      );

      if (upgradeMs > 0) {
        scheduleTimer(() => {
          const latest = pendingRef.current;
          if (!latest || latest.revealedSlots[index]) return;
          if (rarity >= 6) {
            playGachaSfx('upgrade');
          }
          setPending((prev) =>
            prev
              ? {
                  ...prev,
                  chargingSlot: index,
                  upgradeSlot: index,
                  upgradeTier: rarity >= 6 ? 'rainbow' : 'gold',
                }
              : prev,
          );

          scheduleTimer(() => {
            commitSlotReveal(index);
            if (onSettled) {
              scheduleTimer(onSettled, settleAfterFlipMs);
            }
          }, upgradeMs);
        }, preChargeMs);
      } else {
        scheduleTimer(() => {
          commitSlotReveal(index);
          if (onSettled) {
            scheduleTimer(onSettled, settleAfterFlipMs);
          }
        }, preChargeMs);
      }
    },
    [commitSlotReveal, prefersReducedMotion, scheduleTimer],
  );

  const stepAutoSequence = useCallback(() => {
    const current = pendingRef.current;
    if (!current || !current.autoPlaying) return;
    const nextIndex = current.revealedSlots.findIndex(
      (revealed, idx) => !revealed && !flippingSlotsRef.current.has(idx),
    );
    if (nextIndex === -1) {
      setPending((prev) => (prev ? { ...prev, autoPlaying: false } : prev));
      return;
    }

    runSlotFlipSequence(nextIndex, 'auto', () => {
      stepAutoSequence();
    });
  }, [runSlotFlipSequence]);

  const handleManualFlipSlot = (index: number) => {
    const current = pendingRef.current;
    if (!current || current.revealedSlots[index] || flippingSlotsRef.current.has(index)) return;
    clearAllTimers();
    runSlotFlipSequence(index, 'manual', () => {
      if (pendingRef.current?.autoPlaying) {
        stepAutoSequence();
      }
    });
  };

  const handleToggleAutoPlay = () => {
    const current = pendingRef.current;
    if (!current) return;
    const isComplete = current.revealedSlots.every(Boolean);
    if (isComplete) return;
    playTacticalSfx('click');
    if (current.autoPlaying) {
      clearAllTimers();
      setPending((prev) => (prev ? { ...prev, autoPlaying: false } : prev));
    } else {
      setPending((prev) => (prev ? { ...prev, autoPlaying: true } : prev));
      scheduleTimer(() => {
        stepAutoSequence();
      }, 60);
    }
  };

  const handleRevealAll = (instant = true) => {
    const current = pendingRef.current;
    if (!current) return;
    clearAllTimers();
    flippingSlotsRef.current.clear();

    let highestUnrevealedRarity = 0;
    current.outcome.results.forEach((cardId, idx) => {
      if (!current.revealedSlots[idx]) {
        highestUnrevealedRarity = Math.max(highestUnrevealedRarity, rarityOf(cardId));
      }
    });
    if (highestUnrevealedRarity > 0) {
      triggerRarityFeedback(highestUnrevealedRarity);
    }

    setPending((prev) =>
      prev
        ? {
            ...prev,
            revealedSlots: prev.revealedSlots.map(() => true),
            chargingSlot: null,
            upgradeSlot: null,
            upgradeTier: null,
            instantReveal: instant,
            autoPlaying: false,
          }
        : prev,
    );
  };

  const pull = (count: 1 | 10) => {
    const current = getActiveCollection();
    const cost = count === 10 ? DEFAULT_POOL.cost.ten : DEFAULT_POOL.cost.single;
    if (current.currency.originite < cost) {
      playTacticalSfx('alert');
      setNotice(
        `合成玉不足：本次需要 ${cost}，当前 ${current.currency.originite}，还差 ${cost - current.currency.originite}。完成对局可获得合成玉。`,
      );
      return;
    }

    clearAllTimers();
    flippingSlotsRef.current.clear();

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
    playGachaSfx('summon');

    // 直接进入卡背待翻开阶段，默认由玩家手动点击卡背翻开
    setPending({
      outcome,
      seed,
      revealedSlots: outcome.results.map(() => false),
      chargingSlot: null,
      upgradeSlot: null,
      upgradeTier: null,
      instantReveal: false,
      slotStatuses,
      autoPlaying: false,
    });
    setNotice(null);
  };

  const since6Star = collection.pity[DEFAULT_POOL.poolId]?.since6Star ?? 0;
  const pityPercent = Math.min(100, Math.round((since6Star / DEFAULT_POOL.pity.hardPityAt) * 100));
  const balance = collection.currency.originite;
  const singleCost = DEFAULT_POOL.cost.single;
  const tenCost = DEFAULT_POOL.cost.ten;
  const revealedCount = pending ? pending.revealedSlots.filter(Boolean).length : 0;
  const allRevealed = pending !== null && revealedCount >= pending.outcome.results.length;
  const conversionTotal = pending?.outcome.originiteGained ?? 0;
  const maxResultRarity = pending ? Math.max(...pending.outcome.results.map((id) => rarityOf(id))) : 0;
  const isSinglePull = pending?.outcome.results.length === 1;

  const renderFlipSlot = (cardId: CardFrameCardId, index: number, slot?: SlotPullStatus) => {
    const definition = CARD_BY_ID.get(cardId) as UiCardDefinition | undefined;
    const rarity = definition?.rarity ?? 0;
    const isRevealed = pending?.revealedSlots[index] ?? false;
    const isCharging = pending?.chargingSlot === index;
    const isUpgrading = pending?.upgradeSlot === index;
    const upgradeTier = isUpgrading ? pending?.upgradeTier : null;

    const cardBackAura: CardBackAura =
      upgradeTier === 'rainbow'
        ? 'rainbow'
        : upgradeTier === 'gold'
          ? 'gold'
          : isCharging
            ? 'standard'
            : 'none';

    const showSixStarVfx = isRevealed && rarity >= 6 && !prefersReducedMotion && !pending?.instantReveal;
    const showFiveStarVfx = isRevealed && rarity === 5 && !prefersReducedMotion && !pending?.instantReveal;

    return (
      <div key={`${cardId}-${index}`} className="relative flex flex-col gap-1.5">
        <div
          className={`gacha-flip-scene relative w-full aspect-[2/3] ${
            isSinglePull ? 'min-h-[300px]' : 'min-h-[192px]'
          }`}
        >
          {/* 信号升格冲击光环（5★ / 6★ 保持翻开模式并强化升格预兆） */}
          {!prefersReducedMotion && isUpgrading && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -inset-2 z-20 border-2 gacha-upgrade-ring ${
                upgradeTier === 'rainbow'
                  ? 'border-amber-200 shadow-[0_0_28px_rgba(251,191,36,0.88),0_0_46px_rgba(249,115,22,0.55)]'
                  : 'border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.6)]'
              }`}
            />
          )}

          {/* 信号升格悬浮提示 */}
          {isUpgrading && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 z-30 px-2 py-0.5 text-[9px] font-mono font-black tracking-wider whitespace-nowrap border shadow-md ${
                upgradeTier === 'rainbow'
                  ? 'bg-amber-950/95 border-amber-300 text-amber-200 light:bg-amber-600 light:border-amber-200 light:text-white'
                  : 'bg-amber-950/90 border-amber-400 text-amber-300 light:bg-amber-500 light:border-amber-200 light:text-white'
              }`}
            >
              {upgradeTier === 'rainbow' ? '★6 传说金光降临' : '★5 金色信号响应'}
            </div>
          )}

          {/* 6★ 炉石传说级翻开特效外层（不随卡框裁切：翻动金光拖影、旋转神圣光柱、冲击波环与金色粒子） */}
          {showSixStarVfx && (
            <div
              aria-hidden="true"
              data-testid={`gacha-legend-vfx-${index}`}
              className="pointer-events-none absolute -inset-5 z-30 overflow-visible"
            >
              {/* 翻动过程中的金光拖影与残影 */}
              <div className="absolute inset-3 gacha-legend-trail-afterimage" />
              <div className="absolute inset-y-4 -inset-x-4 gacha-legend-trail-ribbon-1" />
              <div className="absolute inset-y-8 -inset-x-6 gacha-legend-trail-ribbon-2" />

              {/* 撞击瞬间的强烈金光爆发与冲击波环（已移除旋转放射星芒） */}
              <div className="absolute -inset-4 gacha-legend-flash" />
              <div className="absolute inset-2 gacha-legend-shockwave" />
              <div className="absolute inset-1 gacha-legend-shockwave-2" />

              {/* 喷溅金色圆形光尘粒子 */}
              {LEGENDARY_PARTICLES.map((p, pIdx) => (
                <span
                  key={pIdx}
                  className={`absolute rounded-full -translate-x-1/2 -translate-y-1/2 ${p.sizeCls} gacha-legend-particle`}
                  style={
                    {
                      left: p.left,
                      top: p.top,
                      '--px': p.px,
                      '--py': p.py,
                      '--pdelay': p.delay,
                      '--pdur': p.dur,
                      '--ps': pIdx % 3 === 0 ? '1.25' : '0.95',
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          <div
            className="gacha-flip-inner w-full h-full"
            data-rarity={String(rarity)}
            data-flipped={isRevealed ? 'true' : 'false'}
            data-charging={isCharging ? 'true' : 'false'}
            data-instant={pending?.instantReveal ? 'true' : 'false'}
          >
            {/* 正面（0deg，未翻开）：罗德岛制药故障风卡背 + 炉石式背面边缘漏光 */}
            <div className="gacha-flip-face gacha-flip-front">
              <RhodesCardBack
                aura={cardBackAura}
                rarityLeak={rarity}
                charging={isCharging}
                interactive={!isRevealed}
                label={`点击翻开第 ${index + 1} 张卡背`}
                onClick={() => handleManualFlipSlot(index)}
              />
            </div>

            {/* 背面（180deg，翻开后）：保留按星级递增的常驻边缘隐隐微光 + 5★/6★ 揭示演出 */}
            <div className="gacha-flip-face gacha-flip-back">
              {isRevealed && (
                <div
                  className={`relative w-full h-full ${showSixStarVfx ? 'gacha-legend-slam' : ''}`}
                  data-testid={`gacha-revealed-card-${index}`}
                >
                  {/* 翻开后常驻未裁切边缘光芒（强度按星级递增：3★ < 4★ < 5★ < 6★） */}
                  <div
                    aria-hidden="true"
                    data-testid={`gacha-revealed-glow-${index}`}
                    data-glow-rarity={String(rarity)}
                    className={`pointer-events-none absolute z-0 ${
                      rarity >= 6
                        ? '-inset-3 gacha-revealed-glow-6'
                        : rarity === 5
                          ? '-inset-2 gacha-revealed-glow-5'
                          : rarity === 4
                            ? '-inset-1.5 gacha-revealed-glow-4'
                            : '-inset-1 gacha-revealed-glow-3'
                    }`}
                  />
                  <CardFrame
                    cardId={cardId}
                    definition={definition}
                    variant={isSinglePull ? 'preview' : 'deck'}
                    interactive
                    onClick={() => {
                      if (definition) setInspectCard(definition);
                    }}
                    className={`relative z-10 w-full h-full ${isSinglePull ? '!max-w-none !min-h-0' : '!min-h-0'}`}
                  />
                  {/* 5★ 继承原 6★ 爆发光斑 + 光柱 + 扫光 */}
                  {showFiveStarVfx && (
                    <div
                      aria-hidden="true"
                      data-testid={`gacha-5star-vfx-${index}`}
                      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
                    >
                      <div className="absolute inset-0 gacha-burst-5 bg-[radial-gradient(circle_at_50%_40%,rgba(255,236,160,0.88),rgba(245,185,66,0.45)_45%,transparent_72%)]" />
                      <div className="absolute inset-x-2 inset-y-0 gacha-beam-5 bg-gradient-to-b from-amber-200/85 via-amber-400/30 to-transparent" />
                      <div className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent gacha-sweep" />
                    </div>
                  )}
                  {/* 6★ 卡面本体光柱 + 双重强扫光 */}
                  {showSixStarVfx && (
                    <>
                      <div className="absolute inset-0 z-10 pointer-events-none gacha-burst-6 bg-[radial-gradient(circle_at_50%_40%,rgba(255,250,210,0.95),rgba(251,191,36,0.6)_46%,transparent_74%)]" />
                      <div className="absolute inset-x-1 inset-y-0 z-10 pointer-events-none gacha-beam-6 bg-gradient-to-b from-amber-100/95 via-amber-400/45 to-transparent" />
                      <div className="absolute inset-0 overflow-hidden pointer-events-none z-10">
                        <div className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-amber-100/75 to-transparent gacha-sweep" />
                        <div className="absolute inset-y-0 w-1/4 bg-gradient-to-r from-transparent via-white/65 to-transparent gacha-sweep-echo" />
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 翻开后的收录 / 转化状态脚标 */}
        <div className="min-h-[16px] text-center text-[10px] font-mono leading-none tabular-nums">
          {isRevealed && slot ? (
            slot.convertedOriginite > 0 ? (
              <span className="text-emerald-300 light:text-emerald-700">重复转化 +{slot.convertedOriginite} 玉</span>
            ) : slot.isNew ? (
              <span className="text-amber-300 light:text-amber-700 font-bold">新收录 · 1/2</span>
            ) : (
              <span className="text-sky-300 light:text-sky-700">持有 +1 · {slot.afterCount}/2</span>
            )
          ) : (
            <span className="text-slate-500 light:text-slate-600">
              {isCharging ? '信号解析中…' : `点击卡背翻开 #${index + 1}`}
            </span>
          )}
        </div>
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
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-rose-400 hover:text-white light:text-rose-600 light:hover:text-rose-900 ml-2 cursor-pointer"
              >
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
                <div
                  className="h-full bg-gradient-to-r from-amber-700 to-amber-400 light:from-amber-600 light:to-amber-500 transition-all"
                  style={{ width: `${pityPercent}%` }}
                />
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

          {/* 3D 翻卡区（默认玩家手动逐张翻开，可选自动依次翻开或一键跳过动画） */}
          {pending && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-slate-400 light:text-slate-600 tabular-nums">
                  {!allRevealed
                    ? `请点击卡背手动翻牌（已翻开 ${revealedCount}/${pending.outcome.results.length}）`
                    : `寻访结果（seed ${pending.seed} · 点击任意干员可查看完整档案）`}
                </span>
                {!allRevealed ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!isSinglePull && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleToggleAutoPlay}
                        className="text-[11px]"
                      >
                        {pending.autoPlaying ? '暂停自动翻牌' : '自动依次翻开 ▶'}
                      </Button>
                    )}
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleRevealAll(true)}
                      className="text-[11px] font-bold"
                    >
                      一键翻开 / 跳过动画 ▶▶
                    </Button>
                  </div>
                ) : (
                  <span className="text-[11px] font-mono font-bold text-amber-300 light:text-amber-700 tabular-nums">
                    {conversionTotal > 0 ? `重复转化 ×${pending.outcome.conversions.length}：+${conversionTotal} 合成玉` : '全部干员已加入库存'}
                  </span>
                )}
              </div>

              <div
                ref={revealGridRef}
                data-testid="gacha-reveal-stage"
                className={
                  isSinglePull
                    ? 'relative py-6 px-4 border border-[#2d3845] bg-[#0f141b]/75 light:border-slate-300 light:bg-slate-200/70 flex flex-col items-center justify-center'
                    : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4 p-3 sm:p-4 border border-[#2d3845] bg-[#0f141b]/70 light:border-slate-300 light:bg-slate-200/65'
                }
              >
                {isSinglePull ? (
                  <div className="relative z-10 w-[206px] sm:w-[228px]">
                    {renderFlipSlot(pending.outcome.results[0], 0, pending.slotStatuses[0])}
                  </div>
                ) : (
                  pending.outcome.results.map((cardId, index) =>
                    renderFlipSlot(cardId, index, pending.slotStatuses[index]),
                  )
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
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="max-w-lg space-y-1.5">
                  <div className="text-[10px] font-mono font-bold tracking-widest text-amber-300 light:text-amber-700 uppercase">
                    STANDARD HEADHUNTING · {DEFAULT_POOL.label}
                  </div>
                  <div className="text-base sm:text-lg font-black text-white light:text-slate-900 tracking-wide">
                    消耗合成玉寻访干员，背面边缘漏光窥见稀有度，亲手翻开揭晓档案
                  </div>
                  <div className="text-[11px] font-mono text-slate-300 light:text-slate-700 leading-relaxed">
                    新干员收录进库存（同名上限 2 张）· 重复干员自动转化为合成玉 · 完成对局（胜 +{economy.battleRewards.win} / 负 +{economy.battleRewards.lose}）补充合成玉
                  </div>
                </div>
                {/* 寻访卡背实样预览 */}
                <div className="hidden sm:flex items-center gap-2 shrink-0">
                  <div className="w-[74px] aspect-[2/3] -rotate-3 shadow-xl">
                    <RhodesCardBack />
                  </div>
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
