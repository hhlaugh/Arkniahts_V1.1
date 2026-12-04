import React, { useMemo, useState } from 'react';
import {
  DEMO_CARDS,
  CLASS_LABEL,
  type UiCardDefinition,
} from '../client/gameData';
import { getCardPresentation, type CardPresentation } from '../data/card-presentation';
import { getActiveAccountName, getActiveCollection } from '../data/player-collection';
import { Panel } from '../components/ui/Panel';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { BottomSheet } from '../components/ui/BottomSheet';
import { ScenicBackdrop, ScenicBannerLayer } from '../components/ui/ScenicBackdrop';
import { CardFrame } from '../components/cards/CardFrame';
import { KeywordGlossary } from '../components/cards/KeywordGlossary';
import { OperatorPortrait } from '../components/cards/OperatorPortrait';

interface CardLibraryViewProps {
  readonly onBack: () => void;
  readonly onOpenDeckEditor?: () => void;
  readonly onOpenRules?: () => void;
}

export function CardLibraryView({ onBack, onOpenDeckEditor, onOpenRules }: CardLibraryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedRarity, setSelectedRarity] = useState<string>('all');
  const [selectedCost, setSelectedCost] = useState<string>('all');
  const [selectedOwned, setSelectedOwned] = useState<'all' | 'owned' | 'unowned'>('all');
  const [sortBy, setSortBy] = useState<'rarity-desc' | 'cost-asc' | 'cost-desc' | 'atk-desc' | 'hp-desc' | 'name'>('rarity-desc');

  // Currently inspected card for detailed dossier
  const [inspectCard, setInspectCard] = useState<UiCardDefinition>(() => DEMO_CARDS[0] as UiCardDefinition);
  const [mobileDossierOpen, setMobileDossierOpen] = useState(false);
  // 持有数据在进入图鉴时读取一次（账户切换会重新挂载本视图）。
  const [accountName] = useState(() => getActiveAccountName());
  const [owned] = useState<Readonly<Record<string, number>>>(() => getActiveCollection().owned);
  const ownedSpeciesCount = useMemo(
    () => DEMO_CARDS.filter((c) => (owned[c.card_id] ?? 0) > 0).length,
    [owned],
  );

  const inspectPresentation = useMemo<CardPresentation>(() => {
    return getCardPresentation(inspectCard.card_id);
  }, [inspectCard.card_id]);

  const inspectClassKey =
    inspectCard.card_type === 'facility' || (inspectCard.card_type === 'support' && inspectCard.support_subtype === 'facility')
      ? 'facility'
      : inspectCard.card_type === 'support'
        ? 'support'
        : inspectPresentation.profession;
  const classLabelZh =
    inspectClassKey === 'facility'
      ? '🏗️ 设施'
      : inspectClassKey === 'support'
        ? '🔧 支援'
        : CLASS_LABEL[inspectClassKey] ?? inspectClassKey;

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedClass !== 'all' ||
    selectedRarity !== 'all' ||
    selectedCost !== 'all' ||
    selectedOwned !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedClass('all');
    setSelectedRarity('all');
    setSelectedCost('all');
    setSelectedOwned('all');
  };

  // Filter and sort catalog cards
  const filteredCards = useMemo(() => {
    const result = DEMO_CARDS.filter((card) => {
      const p = getCardPresentation(card.card_id);
      const uiDef = card as UiCardDefinition;
      const cardOwned = owned[card.card_id] ?? 0;

      if (selectedOwned === 'owned' && cardOwned === 0) return false;
      if (selectedOwned === 'unowned' && cardOwned > 0) return false;

      // 1. Search Query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchesName = card.card_name_zh.toLowerCase().includes(query);
        const matchesId = card.card_id.toLowerCase().includes(query);
        const matchesOpId = p.operatorId.toLowerCase().includes(query);
        const matchesEn = p.codeNameEn.toLowerCase().includes(query);
        const matchesSkill = uiDef.active_skill_text_zh?.toLowerCase().includes(query) ?? false;
        const matchesRules = uiDef.rules_text_zh?.toLowerCase().includes(query) ?? false;
        const matchesTags = uiDef.synergy_tags?.toLowerCase().includes(query) ?? false;
        const matchesArtsAlias =
          query.includes('法伤') &&
          (uiDef.damage_type === 'arts' || (uiDef.rules_text_zh ?? '').includes('法伤'));
        if (!matchesName && !matchesId && !matchesOpId && !matchesEn && !matchesSkill && !matchesRules && !matchesTags && !matchesArtsAlias) {
          return false;
        }
      }

      // 2. Class Filter
      if (selectedClass !== 'all') {
        if (selectedClass === 'facility') {
          if (card.card_type !== 'facility' && card.support_subtype !== 'facility') return false;
        } else if (selectedClass === 'support') {
          if (card.card_type !== 'support' || card.support_subtype === 'facility') return false;
        } else if (p.profession !== selectedClass) {
          return false;
        }
      }

      // 3. Rarity Filter
      if (selectedRarity !== 'all' && String(p.rarity) !== selectedRarity) {
        return false;
      }

      // 4. Cost Filter
      if (selectedCost !== 'all') {
        const c = card.cost ?? 0;
        if (selectedCost === '1-2' && (c < 1 || c > 2)) return false;
        if (selectedCost === '3-4' && (c < 3 || c > 4)) return false;
        if (selectedCost === '5-6' && (c < 5 || c > 6)) return false;
        if (selectedCost === '7+' && c < 7) return false;
      }

      return true;
    });

    // Sorting
    result.sort((a, b) => {
      const pA = getCardPresentation(a.card_id);
      const pB = getCardPresentation(b.card_id);
      if (sortBy === 'cost-asc') return (a.cost ?? 0) - (b.cost ?? 0) || pB.rarity - pA.rarity;
      if (sortBy === 'cost-desc') return (b.cost ?? 0) - (a.cost ?? 0) || pB.rarity - pA.rarity;
      if (sortBy === 'atk-desc') return (b.atk ?? 0) - (a.atk ?? 0) || (b.hp ?? 0) - (a.hp ?? 0);
      if (sortBy === 'hp-desc') return (b.hp ?? 0) - (a.hp ?? 0) || (b.atk ?? 0) - (a.atk ?? 0);
      if (sortBy === 'rarity-desc') return pB.rarity - pA.rarity || (a.cost ?? 0) - (b.cost ?? 0);
      return a.card_name_zh.localeCompare(b.card_name_zh, 'zh-CN');
    });

    return result;
  }, [owned, searchQuery, selectedClass, selectedOwned, selectedRarity, selectedCost, sortBy]);

  const onCardSelect = (uiCard: UiCardDefinition) => {
    setInspectCard(uiCard);
    setMobileDossierOpen(true);
  };

  const renderDossierBody = () => (
    <div className="flex flex-col h-full bg-transparent text-[#e8e9e6] light:text-slate-900">
      {/* Operator Portrait Showcase */}
      <div className="relative w-full h-56 sm:h-64 bg-[#0b121a]/42 border-b border-[#2d3848]/75 light:bg-slate-100/46 light:border-slate-200/80 overflow-hidden flex items-center justify-center shrink-0">
        <OperatorPortrait
          key={inspectCard.card_id}
          cardId={inspectCard.card_id}
          presentation={inspectPresentation}
          variant="portrait"
          className="w-full h-full"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0d141d]/75 light:from-white/75 via-transparent to-transparent pointer-events-none" />

        {/* Rarity & Class Overlay */}
        <div className="absolute top-3 left-3 flex items-center gap-2">
          <Badge variant="class" value={inspectClassKey}>
            {classLabelZh}
          </Badge>
          <Badge variant="rarity" value={inspectPresentation.rarity} />
        </div>

        {/* Deployment Cost Badge */}
        <div className="absolute top-3 right-3">
          <Badge variant="cost" value={inspectCard.cost} />
        </div>
      </div>

      {/* Dossier Information Body */}
      <div className="p-4 flex-1 overflow-y-auto tactical-scrollbar space-y-4 text-xs">
        {/* Names & ID */}
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-xl font-black text-white light:text-slate-900 tracking-wider m-0">
              {inspectCard.card_name_zh}
            </h2>
            <span className="font-mono text-slate-400 light:text-slate-500 text-[11px]">
              {inspectCard.card_id}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs font-mono pt-0.5">
            <span className="text-[#e5a52b] light:text-amber-700 tracking-widest uppercase">
              {inspectPresentation.codeNameEn}
            </span>
            <span className={(owned[inspectCard.card_id] ?? 0) > 0 ? 'text-emerald-300 light:text-emerald-700 font-bold' : 'text-slate-400 light:text-slate-500'}>
              {(owned[inspectCard.card_id] ?? 0) > 0
                ? `当前持有 ${owned[inspectCard.card_id]} / 2 张`
                : '未收录 · 可通过干员寻访收录'}
            </span>
          </div>
        </div>

        {/* Non-operator subtype badge */}
        {inspectCard.card_type !== 'operator' && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-amber-300 bg-[#0e1218] p-2 border border-[#2b3644] light:text-amber-800 light:bg-amber-50 light:border-amber-300">
            <span>
              {inspectCard.card_type === 'tactic'
                ? '战术指令（一次性效果，结算后进入弃牌堆）'
                : inspectCard.card_type === 'facility' || inspectCard.support_subtype === 'facility'
                  ? '场地设施（前后排占格 · 3 HP · 每回合自身 -1 HP · 不受治疗/增益/减益/位移影响）'
                  : inspectCard.card_type === 'support'
                    ? '支援装备（附着友方干员 · 每单位限装 1 件）'
                    : '支援卡'}
            </span>
          </div>
        )}

        {/* Combat Stats Grid (Operators Only) */}
        {inspectCard.card_type === 'operator' && (
          <div className="grid grid-cols-2 gap-2 bg-[#0e1218] p-2.5 border border-[#2b3644] light:bg-slate-50 light:border-slate-200 text-center font-mono">
            <div className="space-y-0.5">
              <span className="text-[10px] text-slate-400 light:text-slate-500 uppercase block">ATK 攻击</span>
              <span className="text-sm font-bold text-rose-400 light:text-rose-700">{inspectCard.atk ?? 0}</span>
            </div>
            <div className="space-y-0.5 border-l border-[#232c38] light:border-slate-200">
              <span className="text-[10px] text-slate-400 light:text-slate-500 uppercase block">HP 生命</span>
              <span className="text-sm font-bold text-emerald-400 light:text-emerald-700">{inspectCard.hp ?? 0}</span>
            </div>
          </div>
        )}

        {/* Deployment Rules & Attack Type (clean unboxed metadata strip) */}
        {inspectCard.card_type === 'operator' && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono text-slate-300 light:text-slate-700 px-1">
            <span>{inspectCard.attack_type === 'melee' ? '近战攻击' : '远程攻击'}</span>
            <span className="text-slate-600 light:text-slate-300">·</span>
            <span>
              {inspectCard.deploy_rule === 'front_only'
                ? '仅前排部署'
                : inspectCard.deploy_rule === 'back_only'
                  ? '仅后排部署'
                  : '前后排皆可'}
            </span>
            {typeof inspectCard.redeploy_cd_base === 'number' && (
              <>
                <span className="text-slate-600 light:text-slate-300">·</span>
                <span>再部署 CD {inspectCard.redeploy_cd_base} 回合</span>
              </>
            )}
            {inspectCard.floating && (
              <>
                <span className="text-slate-600 light:text-slate-300">·</span>
                <span className="text-amber-300 light:text-amber-700 font-bold">浮空特性</span>
              </>
            )}
          </div>
        )}

        {/* Passive Traits & Rules */}
        <div className="space-y-1">
          <span className="text-[11px] font-bold text-amber-300 light:text-amber-700 uppercase tracking-wide flex items-center gap-1.5">
            <span className="w-1 h-3 bg-amber-400 light:bg-amber-600" />
            被动特性 / 战术效果
          </span>
          <p className="text-slate-300 light:text-slate-700 leading-relaxed bg-[#11151c] p-2.5 border border-[#273240] light:bg-slate-50 light:border-slate-200 m-0">
            {inspectCard.rules_text_zh || '无常驻被动'}
          </p>
        </div>

        <KeywordGlossary definition={inspectCard} />

        {/* Synergy Tags & Lore Notes */}
        {(inspectCard.synergy_tags || inspectPresentation.source.notes) && (
          <div className="pt-2 border-t border-[#263140] light:border-slate-200 space-y-1 text-[11px] text-slate-400 light:text-slate-600 font-mono">
            {inspectCard.synergy_tags && (
              <div>战术标签: {inspectCard.synergy_tags}</div>
            )}
            {inspectPresentation.source.notes && (
              <div>档案备注: {inspectPresentation.source.notes}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative flex flex-col h-[100dvh] w-full bg-[#10141a] text-[#e8e9e6] light:bg-[#eef2f6] light:text-slate-900 font-sans overflow-hidden select-none">
      <ScenicBackdrop
        scene="terra-landscape"
        fixed
        fullBleed
        opacityClassName="opacity-[0.82]"
        baseColor="#10141a"
      />
      {/* 1. Top PRTS Archive Header */}
      <header className="relative z-10 flex items-center justify-between px-3 sm:px-4 py-2 bg-[#0a121b]/44 border-b border-[#2d3a4b]/75 text-slate-100 light:bg-white/48 light:border-slate-200/80 light:text-slate-900 backdrop-blur-[12px] shadow-md light:shadow-sm shrink-0 overflow-hidden">
        <ScenicBannerLayer
          scene="terra-landscape"
          fade="right"
          translucent
          opacityClassName="opacity-22 light:opacity-14"
          tint="radial-gradient(circle at 80% 45%, rgba(229,165,43,0.12) 0%, transparent 60%)"
        />
        <div className="relative z-10 flex items-center gap-2 sm:gap-3">
          <Button variant="ghost" size="sm" onClick={onBack} className="text-xs px-2 sm:px-3 text-slate-300 light:text-slate-700">
            ◀ 返回
          </Button>
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-4 bg-[#e5a52b] light:bg-amber-600" />
            <h1 className="text-sm sm:text-base font-black tracking-wider uppercase m-0 text-white light:text-slate-900">
              罗德岛战术卡牌图鉴
            </h1>
            <span className="text-[11px] font-mono text-slate-400 light:text-slate-600 hidden sm:inline tabular-nums">
              · {DEMO_CARDS.length} 张 · {accountName} 已收录 {ownedSpeciesCount}/{DEMO_CARDS.length}
            </span>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2">
          {onOpenRules && (
            <Button variant="secondary" size="sm" onClick={onOpenRules} className="text-xs px-2.5 sm:px-3">
              📖 规则说明
            </Button>
          )}
          {onOpenDeckEditor && (
            <Button variant="primary" size="sm" cornerCut onClick={onOpenDeckEditor} className="text-xs px-2.5 sm:px-3">
              前往编制卡组
            </Button>
          )}
        </div>
      </header>

      {/* 2. Main Work Area: Filtered Catalog Grid + Inspect Panel */}
      <div className="relative z-10 flex flex-1 overflow-hidden">
        {/* Left Column: Search, Filter Chips, and Grid of Cards */}
        <section className="flex-[3] flex flex-col border-r border-[#2a3748]/75 bg-[#0a121b]/34 light:border-slate-200/80 light:bg-white/36 backdrop-blur-[10px] overflow-hidden">
          {/* Filter Bar */}
          <div className="p-2 sm:p-3 bg-[#0c141e]/44 border-b border-[#2a3748]/75 light:bg-white/48 light:border-slate-200/80 backdrop-blur-[10px] flex flex-col gap-2 shrink-0">
            {/* Search Input & Sort Selector */}
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="relative flex-1">
                <input
                  type="text"
                  placeholder="搜索干员代号、中英文名、技能、战术标签 (如 银灰 / Texas / 先锋)..."
                  className="w-full bg-[#090c10] border border-[#2b3544] px-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 light:bg-slate-50 light:border-slate-300 light:text-slate-900 light:placeholder-slate-400 focus:outline-none focus:border-amber-400 light:focus:border-amber-600"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="清空搜索"
                    className="absolute right-2 top-1.5 text-xs text-slate-400 hover:text-white light:text-slate-500 light:hover:text-slate-900 cursor-pointer"
                    onClick={() => setSearchQuery('')}
                  >
                    ✕
                  </button>
                )}
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                aria-label="排序方式"
                className="bg-[#090c10] border border-[#2b3544] text-xs text-slate-300 light:bg-slate-50 light:border-slate-300 light:text-slate-800 px-2 py-1.5 focus:outline-none focus:border-amber-400 light:focus:border-amber-600 cursor-pointer"
              >
                <option value="rarity-desc">星级降序</option>
                <option value="cost-asc">费用升序</option>
                <option value="cost-desc">费用降序</option>
                <option value="atk-desc">攻击降序</option>
                <option value="hp-desc">生命降序</option>
                <option value="name">名称排序</option>
              </select>

              <span className="text-xs font-mono text-slate-400 light:text-slate-600 whitespace-nowrap hidden sm:inline">
                显示 <strong className="text-amber-300 light:text-amber-700">{filteredCards.length}</strong> / {DEMO_CARDS.length}
              </span>
            </div>

            {/* Filter Chips: Classes & Card Types (Horizontal scroll on mobile) */}
            <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 text-xs">
              <span className="text-slate-400 light:text-slate-600 text-[11px] mr-1 shrink-0">类别:</span>
              {[
                { id: 'all', label: '全部' },
                { id: 'vanguard', label: '先锋' },
                { id: 'guard', label: '近卫' },
                { id: 'defender', label: '重装' },
                { id: 'sniper', label: '狙击' },
                { id: 'caster', label: '术师' },
                { id: 'medic', label: '医疗' },
                { id: 'supporter', label: '辅助' },
                { id: 'specialist', label: '特种' },
                { id: 'tactic', label: '战术' },
                { id: 'facility', label: '设施' },
                { id: 'support', label: '支援' },
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedClass(c.id)}
                  className={`px-2 py-0.5 text-[11px] font-medium transition cursor-pointer border shrink-0 ${
                    selectedClass === c.id
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/60 light:bg-amber-50 light:text-amber-800 light:border-amber-500 font-bold'
                      : 'bg-[#12161d] text-slate-400 border-[#263140] hover:text-white hover:border-slate-600 light:bg-slate-50 light:text-slate-600 light:border-slate-200 light:hover:text-slate-900 light:hover:border-slate-400'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {/* Filter Chips: Rarity & Cost */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1">
                  <span className="text-slate-400 light:text-slate-600 text-[11px] mr-1">星级:</span>
                  {['all', '6', '5', '4', '3'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSelectedRarity(r)}
                      className={`px-1.5 sm:px-2 py-0.5 text-[11px] font-mono transition cursor-pointer border ${
                        selectedRarity === r
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/60 light:bg-amber-50 light:text-amber-800 light:border-amber-500 font-bold'
                          : 'bg-[#12161d] text-slate-400 border-[#263140] hover:text-white hover:border-slate-600 light:bg-slate-50 light:text-slate-600 light:border-slate-200 light:hover:text-slate-900 light:hover:border-slate-400'
                      }`}
                    >
                      {r === 'all' ? '全部' : `${r}★`}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-slate-400 light:text-slate-600 text-[11px] mr-1">费用:</span>
                  {[
                    { id: 'all', label: '全部' },
                    { id: '1-2', label: '1~2' },
                    { id: '3-4', label: '3~4' },
                    { id: '5-6', label: '5~6' },
                    { id: '7+', label: '7+' },
                  ].map((cost) => (
                    <button
                      key={cost.id}
                      type="button"
                      onClick={() => setSelectedCost(cost.id)}
                      className={`px-1.5 sm:px-2 py-0.5 text-[11px] font-mono transition cursor-pointer border ${
                        selectedCost === cost.id
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/60 light:bg-amber-50 light:text-amber-800 light:border-amber-500 font-bold'
                          : 'bg-[#12161d] text-slate-400 border-[#263140] hover:text-white hover:border-slate-600 light:bg-slate-50 light:text-slate-600 light:border-slate-200 light:hover:text-slate-900 light:hover:border-slate-400'
                      }`}
                    >
                      {cost.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-slate-400 light:text-slate-600 text-[11px] mr-1">收录:</span>
                  {[
                    { id: 'all', label: '全部' },
                    { id: 'owned', label: '已收录' },
                    { id: 'unowned', label: '未收录' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedOwned(item.id as 'all' | 'owned' | 'unowned')}
                      className={`px-1.5 sm:px-2 py-0.5 text-[11px] font-mono transition cursor-pointer border ${
                        selectedOwned === item.id
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/60 light:bg-emerald-50 light:text-emerald-700 light:border-emerald-500 font-bold'
                          : 'bg-[#12161d] text-slate-400 border-[#263140] hover:text-white hover:border-slate-600 light:bg-slate-50 light:text-slate-600 light:border-slate-200 light:hover:text-slate-900 light:hover:border-slate-400'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-[11px] text-sky-300 hover:text-sky-200 light:text-sky-700 light:hover:text-sky-900 underline cursor-pointer"
                >
                  重置筛选
                </button>
              )}
            </div>
          </div>

          {/* Cards Grid (2 cols on phone, 3 on tablet, 4 on desktop) */}
          <div className="flex-1 overflow-y-auto tactical-scrollbar p-2 sm:p-3 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3 content-start">
            {filteredCards.length === 0 ? (
              <div className="col-span-full py-20 text-center space-y-3">
                <div className="text-slate-400 light:text-slate-500 font-mono text-xs">
                  没有找到匹配的干员档案
                </div>
                {hasActiveFilters && (
                  <Button variant="outline" size="sm" onClick={resetFilters}>
                    清除筛选条件
                  </Button>
                )}
              </div>
            ) : (
              filteredCards.map((card) => {
                const uiCard = card as UiCardDefinition;
                const isSelected = inspectCard.card_id === card.card_id;
                const ownedCount = owned[card.card_id] ?? 0;
                return (
                  <div key={card.card_id} className="h-full flex flex-col">
                    <CardFrame
                      cardId={card.card_id}
                      definition={uiCard}
                      variant="deck"
                      selected={isSelected}
                      ownedCount={ownedCount}
                      showOwnership
                      onClick={() => onCardSelect(uiCard)}
                      onInspectClick={() => onCardSelect(uiCard)}
                      className="flex-1"
                    />
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right Column: Desktop High-Res Archive Dossier & Param Inspection */}
        <section className="hidden lg:flex flex-[2] max-w-md w-full flex-col bg-[#0a121b]/38 light:bg-white/40 backdrop-blur-[12px] overflow-hidden border-l border-[#2a3748]/75 light:border-slate-200/80">
          <Panel
            variant="glass"
            title="干员战术档案"
            codeName={inspectCard.card_id}
            headerScene="terra-landscape"
            scanlines
            grid
            className="flex-1 border-0 flex flex-col overflow-hidden"
          >
            {renderDossierBody()}
          </Panel>
        </section>
      </div>

      {/* 3. Mobile BottomSheet Drawer for Dossier */}
      <BottomSheet
        isOpen={mobileDossierOpen}
        onClose={() => setMobileDossierOpen(false)}
        title={inspectCard.card_name_zh}
        codeName={inspectCard.card_id}
        maxHeight="max-h-[90dvh]"
      >
        {renderDossierBody()}
      </BottomSheet>
    </div>
  );
}
