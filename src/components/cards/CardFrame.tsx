import React from 'react';
import type { CardDefinition, CardId } from '../../game/types';
import { getCardPresentation, type CardPresentation } from '../../data/card-presentation';
import { OperatorPortrait } from './OperatorPortrait';
import { RARITY_THEMES, CORNER_CUTS } from '../ui/tokens';
import { CLASS_COLOR, CLASS_LABEL, type UiCardDefinition } from '../../client/gameData';
import { useAppSettings } from '../../data/app-settings';
import tacticalCardBackplate from '../../assets/images/tactical_card_backplate_1795070703422.jpg';

export type CardFrameVariant = 'hand' | 'deck' | 'preview' | 'compact';

export interface CardFrameProps {
  readonly cardId: CardId;
  readonly definition?: CardDefinition | UiCardDefinition;
  readonly presentation?: CardPresentation;
  readonly variant?: CardFrameVariant;
  readonly selected?: boolean;
  readonly holding?: boolean;
  readonly disabled?: boolean;
  readonly dimmed?: boolean;
  readonly unplayable?: boolean;
  readonly effectiveCost?: number;
  readonly redeployCd?: number;
  readonly equippedName?: string | readonly string[];
  readonly checked?: boolean;
  readonly discardCandidate?: boolean;
  readonly interactive?: boolean;
  readonly inDeckCount?: number;
  readonly maxInDeckCount?: number;
  readonly ownedCount?: number;
  readonly showOwnership?: boolean;
  readonly onClick?: (e?: React.MouseEvent<HTMLDivElement>) => void;
  readonly onActionClick?: () => void;
  readonly onRemoveClick?: () => void;
  readonly onInspectClick?: () => void;
  readonly actionLabel?: string;
  readonly draggable?: boolean;
  readonly onDragStart?: (e: React.DragEvent<HTMLDivElement>) => void;
  readonly onDragEnd?: (e: React.DragEvent<HTMLDivElement>) => void;
  readonly onMouseEnter?: (e: React.MouseEvent<HTMLDivElement>) => void;
  readonly onMouseLeave?: (e: React.MouseEvent<HTMLDivElement>) => void;
  readonly onFocus?: (e: React.FocusEvent<HTMLDivElement>) => void;
  readonly onBlur?: (e: React.FocusEvent<HTMLDivElement>) => void;
  readonly onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  readonly onPointerMove?: (e: React.PointerEvent<HTMLDivElement>) => void;
  readonly onPointerUp?: (e: React.PointerEvent<HTMLDivElement>) => void;
  readonly onPointerCancel?: (e: React.PointerEvent<HTMLDivElement>) => void;
  readonly onPointerEnter?: (e: React.PointerEvent<HTMLDivElement>) => void;
  readonly onPointerLeave?: (e: React.PointerEvent<HTMLDivElement>) => void;
  readonly onContextMenu?: (e: React.MouseEvent<HTMLDivElement>) => void;
  readonly className?: string;
}

/**
 * 战术卡框 SVG 几何边框与稀有度差异化工业刻度层
 * 不同稀有度 (3★/4★/5★/6★) 不仅通过配色，也通过切角装饰线与几何刻度加以区分
 */
const LIGHT_CARD_RARITY_COLORS: Record<number, string> = {
  3: '#64748b',
  4: '#7e22ce',
  5: '#b45309',
  6: '#c2410c',
};

function FrameSvgBorder({
  rarity,
  rarityColor,
  variant,
  isLight = false,
}: {
  readonly rarity: number;
  readonly rarityColor: string;
  readonly variant: CardFrameVariant;
  readonly isLight?: boolean;
}) {
  const gradId = `card-bevel-${rarity}-${isLight ? 'light' : 'dark'}`;
  const innerLineStroke = isLight ? 'rgba(15,23,42,0.14)' : 'rgba(255,255,255,0.12)';
  const tickStroke = isLight ? 'rgba(15,23,42,0.24)' : 'rgba(255,255,255,0.28)';
  const rivetFill = isLight ? 'rgba(15,23,42,0.3)' : 'rgba(255,255,255,0.35)';
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none z-20"
      viewBox="0 0 160 220"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={isLight ? 'rgba(15,23,42,0.2)' : 'rgba(255,255,255,0.42)'} />
          <stop offset="35%" stopColor={rarityColor} stopOpacity="0.85" />
          <stop offset="70%" stopColor="rgba(148,163,184,0.32)" />
          <stop offset="100%" stopColor={rarityColor} stopOpacity="0.95" />
        </linearGradient>
      </defs>

      {/* 外部金属倒角主轮廓 */}
      <polygon
        points="0 0, 148 0, 160 12, 160 220, 12 220, 0 208"
        fill="none"
        stroke={`url(#${gradId})`}
        strokeOpacity={rarity >= 5 ? '0.8' : '0.45'}
        strokeWidth="1.75"
      />

      {/* 内部精密装甲框线 */}
      <polygon
        points="4 4, 145 4, 156 15, 156 216, 15 216, 4 205"
        fill="none"
        stroke={innerLineStroke}
        strokeWidth="0.75"
      />

      {/* 右上与左下金属护角 */}
      <polyline
        points="132 1.2, 148 1.2, 158.8 12, 158.8 28"
        fill="none"
        stroke={rarityColor}
        strokeWidth={rarity >= 5 ? '3' : '2.2'}
      />
      <polyline
        points="1.2 192, 1.2 208, 12 218.8, 28 218.8"
        fill="none"
        stroke={rarityColor}
        strokeWidth={rarity >= 5 ? '2.6' : '1.9'}
      />

      {/* 顶部技术刻度线与战术铆钉 */}
      <line
        x1="34"
        y1="3.5"
        x2="96"
        y2="3.5"
        stroke={tickStroke}
        strokeWidth="1"
        strokeDasharray="5 2"
      />
      <circle cx="104" cy="3.5" r="1.1" fill={rarityColor} fillOpacity="0.7" />
      <circle cx="110" cy="3.5" r="1.1" fill={rivetFill} />

      {/* 4★+ 左侧稀有度能量导轨 */}
      {rarity >= 4 && (
        <line
          x1="2.2"
          y1="36"
          x2="2.2"
          y2={rarity >= 6 ? '164' : '120'}
          stroke={rarityColor}
          strokeOpacity={rarity >= 6 ? '0.9' : '0.68'}
          strokeWidth="2.8"
        />
      )}

      {/* 5★+ 双层内角标与侧边标尺 */}
      {rarity >= 5 && (
        <>
          <polyline
            points="124 6, 144 6, 154 16, 154 36"
            fill="none"
            stroke={rarityColor}
            strokeOpacity="0.65"
            strokeWidth="1.2"
          />
          <line x1="156.5" y1="42" x2="156.5" y2="46" stroke={rarityColor} strokeWidth="1.4" />
          <line x1="156.5" y1="50" x2="156.5" y2="54" stroke={rarityColor} strokeWidth="1.4" />
          <line x1="156.5" y1="58" x2="156.5" y2="62" stroke={rarityColor} strokeWidth="1.4" />
        </>
      )}

      {/* 6★ 高级资深干员专属双线精雕底轨与角标三角形 */}
      {rarity >= 6 && (
        <>
          <polygon points="154 214, 154 200, 140 214" fill={rarityColor} fillOpacity="0.78" />
          <polygon points="6 6, 16 6, 6 16" fill={rarityColor} fillOpacity="0.48" />
          <polyline
            points="6 184, 6 204, 16 214, 36 214"
            fill="none"
            stroke={rarityColor}
            strokeOpacity="0.65"
            strokeWidth="1.2"
          />
        </>
      )}

      {/* 非 compact 模式右侧微标尺 */}
      {variant !== 'compact' && rarity < 5 && (
        <>
          <line x1="157" y1="44" x2="157" y2="48" stroke={tickStroke} strokeWidth="1" />
          <line x1="157" y1="52" x2="157" y2="56" stroke={tickStroke} strokeWidth="1" />
        </>
      )}
    </svg>
  );
}

/**
 * PRTS Tactical Terminal 卡框系统 (CardFrame)
 * 严格按照《UI_REDESIGN.md》Section 5.2 规范实现 8 层视觉结构：
 * 1. CardBackgroundLayer: CSS 背景纹理与稀有度微光
 * 2. ArtworkLayer: OperatorPortrait 立绘展示与可读暗场梯度
 * 3. FrameShapeLayer: SVG 几何切角边框与刻度
 * 4. RarityAccentLayer: 稀有度角标、色带与星级标记
 * 5. NameAndCostLayer: DP 费用切角徽章、中英文代号
 * 6. TypeAndStatsLayer: 职业、攻击/生命/SP、攻击方式与站位
 * 7. SkillSummaryLayer: 规则与技能摘要
 * 8. InteractionLayer: default / selected / disabled / unplayable / checked / CD
 */
export function CardFrame({
  cardId,
  definition,
  presentation,
  variant = 'deck',
  selected = false,
  holding = false,
  disabled = false,
  dimmed = false,
  unplayable = false,
  effectiveCost,
  redeployCd = 0,
  equippedName,
  checked = false,
  discardCandidate = false,
  interactive = true,
  inDeckCount,
  maxInDeckCount = 2,
  ownedCount,
  showOwnership = false,
  onClick,
  onActionClick,
  onRemoveClick,
  onInspectClick,
  actionLabel,
  draggable = false,
  onDragStart,
  onDragEnd,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onPointerEnter,
  onPointerLeave,
  onContextMenu,
  className = '',
}: CardFrameProps) {
  const { uiTheme } = useAppSettings();
  const isLight = uiTheme === 'light';
  const p = presentation ?? getCardPresentation(cardId);
  const rarity = p.rarity;
  const rarityTheme = RARITY_THEMES[rarity as keyof typeof RARITY_THEMES] ?? RARITY_THEMES[3];
  const activeRarityColor = isLight
    ? (LIGHT_CARD_RARITY_COLORS[rarity] ?? rarityTheme.color)
    : rarityTheme.color;
  const isFacility =
    definition?.card_type === 'facility' ||
    (definition?.card_type === 'support' && definition?.support_subtype === 'facility');
  const isEquipment =
    definition?.card_type === 'support' && definition?.support_subtype !== 'facility';
  const supportSubtype = isFacility ? 'facility' : isEquipment ? 'equipment' : '';
  const classColor = isFacility
    ? '#f59e0b'
    : isEquipment
      ? '#06b6d4'
      : CLASS_COLOR[p.profession] ?? '#94a3b8';
  const classLabelZh = isFacility
    ? '🏗️ 设施'
    : isEquipment
      ? '🔧 支援'
      : CLASS_LABEL[p.profession] ?? p.profession;

  const baseCost = definition?.cost ?? 0;
  const cost = effectiveCost ?? baseCost;
  const isDiscounted = effectiveCost !== undefined && effectiveCost < baseCost;
  const isOperator =
    (definition?.card_type ??
      (p.profession !== 'tactic' && p.profession !== 'support' && p.profession !== 'facility'
        ? 'operator'
        : p.profession)) === 'operator';
  const nameZh = definition?.card_name_zh ?? p.codeNameZh;

  const uiDef = definition as UiCardDefinition | undefined;
  const rulesSummary = uiDef?.rules_text_zh || '';
  const equippedNames = Array.isArray(equippedName)
    ? equippedName.filter((name): name is string => typeof name === 'string' && name.trim().length > 0)
    : typeof equippedName === 'string' && equippedName.trim().length > 0
      ? [equippedName.trim()]
      : [];

  const visualState =
    disabled || dimmed || redeployCd > 0
      ? 'disabled'
      : selected
        ? 'selected'
        : unplayable
          ? 'unplayable'
          : inDeckCount && inDeckCount > 0
            ? 'in-deck'
            : 'default';

  const isClickable = Boolean(interactive && !disabled && onClick);

  const sizeClasses = {
    compact: 'w-full min-w-[82px] h-[106px] p-1',
    hand: 'w-[82px] h-[108px] sm:w-[104px] sm:h-[138px] lg:w-[116px] lg:h-[154px] p-1 sm:p-1.5 shrink-0',
    deck: 'w-full min-h-[178px] p-2.5',
    preview: 'w-full max-w-[248px] min-h-[320px] p-3.5',
  }[variant];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isClickable || !onClick) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <div
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      aria-pressed={isClickable && selected ? true : undefined}
      aria-label={`${nameZh}，${classLabelZh}，${rarity}星，费用${cost}`}
      data-rarity={String(rarity)}
      data-state={visualState}
      data-effective-cost={String(cost)}
      data-discounted={isDiscounted ? 'true' : undefined}
      data-redeploy-cd={redeployCd > 0 ? String(redeployCd) : undefined}
      data-support-subtype={supportSubtype || undefined}
      data-discard-candidate={discardCandidate ? 'true' : undefined}
      data-interactive={isClickable ? 'true' : 'false'}
      draggable={draggable && !disabled && redeployCd <= 0}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onFocus={onFocus}
      onBlur={onBlur}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onContextMenu={onContextMenu}
      onClick={disabled ? undefined : (e) => onClick?.(e)}
      onKeyDown={handleKeyDown}
      className={`card-frame touch-gesture-surface group relative flex flex-col justify-between text-slate-100 light:text-slate-900 select-none overflow-hidden transition-all duration-150 border ${
        redeployCd > 0
          ? 'cursor-not-allowed grayscale-[65%] opacity-75 border-slate-600/80 light:border-slate-300'
          : isClickable
            ? 'cursor-pointer hover:-translate-y-1.5 hover:border-amber-400/75 hover:shadow-[0_10px_24px_rgba(0,0,0,0.65)] light:hover:border-amber-500 light:hover:shadow-[0_10px_24px_rgba(15,23,42,0.16)] hover:z-20'
            : variant === 'hand' || variant === 'compact'
              ? 'hover:-translate-y-1 hover:border-sky-400/60 hover:shadow-[0_8px_18px_rgba(0,0,0,0.55)] light:hover:border-sky-500 light:hover:shadow-[0_8px_18px_rgba(15,23,42,0.14)] hover:z-20'
              : ''
      } ${discardCandidate ? 'ring-2 ring-cyan-400 border-cyan-300 light:border-cyan-500 shadow-[0_0_16px_rgba(34,211,238,0.38)]' : ''} ${holding ? 'ring-2 ring-amber-400/80 border-amber-400 light:border-amber-500' : ''} ${sizeClasses} ${className}`}
      style={{
        clipPath: CORNER_CUTS.md,
      }}
    >
      {/* 长按查看详情蓄力进度条 */}
      {holding && (
        <div
          aria-hidden="true"
          className="absolute top-0 left-0 right-0 h-[3px] bg-amber-400 z-30 pointer-events-none anim-hold-charge"
        />
      )}
      {/* 1. CardBackgroundLayer：商业级钛金碳纤维机械框板素材 + 稀有度顶光 */}
      <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden bg-[#12161d] light:bg-[#f8fafc]">
        <img
          src={tacticalCardBackplate}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-[0.44] light:opacity-[0.07] light:invert scale-[1.03]"
        />
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: 'radial-gradient(circle at 88% 8%, var(--card-tint) 0%, transparent 60%)',
          }}
        />
      </div>

      {/* 2. ArtworkLayer：干员立绘与高对比渐变遮罩 */}
      <div className="absolute inset-0 z-1 pointer-events-none">
        <div className="w-full h-full opacity-55 light:opacity-80 group-hover:opacity-75 light:group-hover:opacity-95 transition-opacity duration-200">
          <OperatorPortrait
            cardId={cardId}
            presentation={p}
            variant="portrait"
            className="w-full h-full"
          />
        </div>
        {/* 顶部与底部渐暗护栏，保障文字 WCAG 对比度同时尽量不遮挡角色面部 */}
        <div
          className="absolute inset-0"
          style={{
            background: isLight
              ? 'linear-gradient(180deg, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.04) 34%, rgba(248,250,252,0.72) 66%, rgba(255,255,255,0.96) 100%)'
              : 'linear-gradient(180deg, rgba(14,18,24,0.68) 0%, rgba(14,18,24,0.08) 34%, rgba(14,18,24,0.62) 66%, rgba(13,17,23,0.96) 100%)',
          }}
        />
      </div>

      {/* 3. FrameShapeLayer：CSS + SVG 几何框体 */}
      <FrameSvgBorder rarity={rarity} rarityColor={activeRarityColor} variant={variant} isLight={isLight} />

      {/* 4 & 5 Top: NameAndCostLayer + RarityAccentLayer (费用+持有量 + 职业+星级) */}
      <div className="relative z-10 flex items-start justify-between gap-1 w-full">
        {/* DP 费用切角标记与可选持有量标签 */}
        <div className="flex flex-col items-start gap-1">
          <div
            data-testid="card-dp-badge"
            className={`flex items-baseline gap-0.5 px-1.5 py-0.5 font-mono font-black shadow-md ${
              unplayable
                ? 'bg-slate-800 text-rose-300 border border-rose-500/60 light:bg-slate-100 light:text-rose-700 light:border-rose-400'
                : isDiscounted
                  ? 'bg-emerald-400 text-slate-950 ring-1 ring-emerald-200/80 shadow-[0_0_10px_rgba(52,211,153,0.45)] light:bg-emerald-600 light:text-white light:ring-emerald-300'
                  : 'bg-[#e5a52b] text-slate-950 light:bg-[#d97706] light:text-white'
            }`}
            style={{ clipPath: 'polygon(0 0, 100% 0, 86% 100%, 0 100%)' }}
          >
            <span className="text-[8px] font-sans tracking-tight">DP</span>
            <span className="text-xs sm:text-sm leading-none">{cost}</span>
            {isDiscounted && (
              <span className="text-[9px] leading-none line-through opacity-75 ml-0.5">{baseCost}</span>
            )}
          </div>
          {unplayable && redeployCd === 0 && (
            <span className="px-1 py-0.2 bg-[#0f1318]/92 border border-rose-500/75 text-[8px] sm:text-[9px] font-bold text-rose-300 light:bg-white/95 light:border-rose-400 light:text-rose-700 leading-tight pointer-events-none shadow-sm">
              费用不足
            </span>
          )}
          {showOwnership && ownedCount !== undefined && (
            <span
              className={`px-1 py-0.2 text-[9px] font-mono font-bold leading-tight border ${
                ownedCount >= 2
                  ? 'bg-emerald-950/90 border-emerald-500/60 text-emerald-300 light:bg-emerald-50 light:border-emerald-400 light:text-emerald-700'
                  : ownedCount > 0
                    ? 'bg-sky-950/90 border-sky-500/60 text-sky-300 light:bg-sky-50 light:border-sky-400 light:text-sky-700'
                    : 'bg-[#0b0f14]/85 border-slate-700/80 text-slate-400 light:bg-slate-100 light:border-slate-300 light:text-slate-500'
              }`}
            >
              {ownedCount >= 2 ? `持有×${ownedCount} 满` : ownedCount > 0 ? `持有×${ownedCount}` : '未收录'}
            </span>
          )}
        </div>

        {/* 职业标志 / 支援类型与星级 */}
        <div className="flex flex-col items-end gap-0.5">
          <span
            className={`text-[9px] font-bold px-1.5 py-0.2 tracking-wider border-r-2 ${
              isFacility
                ? 'bg-amber-950/92 text-amber-200 border border-amber-500/65 light:bg-amber-50 light:text-amber-800 light:border-amber-400'
                : isEquipment
                  ? 'bg-cyan-950/92 text-cyan-200 border border-cyan-500/65 light:bg-cyan-50 light:text-cyan-800 light:border-cyan-400'
                  : 'bg-[#0b0f14]/85 text-slate-100 light:bg-white/90 light:text-slate-900 light:border light:border-slate-300'
            }`}
            style={{ borderRightColor: classColor }}
          >
            {classLabelZh}
          </span>
          <div
            className="flex items-center gap-0.5 px-1 bg-[#0b0f14]/75 light:bg-white/90 light:border light:border-slate-200 text-[9px] font-mono font-bold leading-tight"
            style={{ color: activeRarityColor }}
          >
            <span>{'★'.repeat(rarity)}</span>
          </div>
        </div>
      </div>

      {/* 5 Bottom & 6 & 7: 名称、属性与技能区 */}
      <div className="relative z-10 mt-auto flex flex-col gap-1 w-full">
        {/* 干员中英文代号 */}
        <div className="px-0.5">
          <div className="flex items-center justify-between gap-1">
            <h4 className={`font-black ${variant === 'hand' || variant === 'compact' ? 'text-[11px] sm:text-sm' : 'text-[13px] sm:text-sm'} text-white light:text-slate-900 tracking-wide truncate drop-shadow-md light:drop-shadow-none m-0 leading-tight`}>
              {nameZh}
            </h4>
            {variant === 'preview' && isOperator && uiDef?.attack_type && (
              <span className="text-[10px] font-mono text-slate-300 light:text-slate-600 shrink-0">
                {uiDef.attack_type === 'melee' ? '近战' : '远程'}
              </span>
            )}
          </div>
          {variant !== 'compact' && (
            <div className={`${variant === 'hand' ? 'hidden sm:flex' : 'flex'} items-center justify-between text-[9px] font-mono text-slate-400 light:text-slate-500 tracking-wider uppercase truncate leading-tight`}>
              <span className="truncate">{p.codeNameEn}</span>
              {variant === 'preview' && isOperator && uiDef?.deploy_rule && (
                <span className="text-amber-300/90 light:text-amber-700 shrink-0">
                  {uiDef.deploy_rule === 'front_only' ? '仅前排' : uiDef.deploy_rule === 'back_only' ? '仅后排' : '全阵位'}
                </span>
              )}
            </div>
          )}
        </div>

        {/* TypeAndStatsLayer：炉石布局 — 效果描述居中在上，底部左攻右血（无 SP） */}
        <div className={`flex flex-col gap-0.5 sm:gap-1 w-full pt-0.5 sm:pt-1 border-t border-slate-700/75 bg-[#10151b]/90 light:border-slate-200 light:bg-white/94 px-0.5 sm:px-1 ${variant === 'hand' || variant === 'compact' ? 'pb-0.5' : 'pb-1'}`}>
          {equippedNames.length > 0 && (
            <div
              data-testid="card-frame-equipped"
              title={`已附着装备：${equippedNames.join('、')}`}
              className={`flex items-center justify-center gap-1 px-1.5 py-0.5 bg-cyan-950/90 border border-cyan-400/65 text-cyan-200 light:bg-cyan-50 light:border-cyan-400 light:text-cyan-800 font-mono font-bold leading-tight truncate ${
                variant === 'compact' || variant === 'hand' ? 'text-[8px] sm:text-[9px]' : 'text-[10px]'
              }`}
            >
              <span className="shrink-0">🔧</span>
              <span className="truncate">装备：{equippedNames.join('、')}</span>
            </div>
          )}
          {/* 效果描述框 */}
          {variant !== 'compact' && rulesSummary && (
            <p
              className={`text-[10px] text-slate-200 light:text-slate-700 leading-snug m-0 ${
                variant === 'hand'
                  ? 'hidden sm:line-clamp-1'
                  : variant === 'preview'
                    ? 'text-[11px] leading-relaxed text-center py-0.5'
                    : 'line-clamp-2'
              }`}
            >
              {rulesSummary}
            </p>
          )}

          {/* 底部数值栏：左下攻击力 / 右下生命值 */}
          {isOperator && definition && (
            <div className={`flex items-center justify-between ${variant === 'hand' || variant === 'compact' ? 'text-[9px] sm:text-[11px]' : 'text-[10px] sm:text-[11px]'} font-mono tabular-nums leading-none`}>
              {variant === 'hand' ? (
                <>
                  <span className="px-1 py-0.5 bg-[#1b1216] border border-rose-500/45 text-rose-300 light:bg-rose-50 light:border-rose-300 light:text-rose-700 font-bold">
                    <span className="hidden sm:inline">ATK </span>
                    <span className="sm:hidden">⚔</span>
                    {definition.atk ?? 0}
                  </span>
                  <span className="px-1 py-0.5 bg-[#0e1c17] border border-emerald-500/45 text-emerald-300 light:bg-emerald-50 light:border-emerald-300 light:text-emerald-700 font-bold">
                    <span className="hidden sm:inline">HP </span>
                    <span className="sm:hidden">♥</span>
                    {definition.hp ?? 0}
                  </span>
                </>
              ) : variant === 'compact' ? (
                <>
                  <span className="text-rose-300 light:text-rose-700 font-bold">⚔{definition.atk ?? 0}</span>
                  <span className="text-emerald-300 light:text-emerald-700 font-bold">♥{definition.hp ?? 0}</span>
                </>
              ) : (
                <>
                  <span className="px-1.5 py-0.5 bg-[#1b1216] border border-rose-500/50 text-rose-300 light:bg-rose-50 light:border-rose-300 light:text-rose-700 font-bold">
                    ATK {definition.atk ?? 0}
                  </span>
                  <span className="px-1.5 py-0.5 bg-[#0e1c17] border border-emerald-500/50 text-emerald-300 light:bg-emerald-50 light:border-emerald-300 light:text-emerald-700 font-bold">
                    HP {definition.hp ?? 0}
                  </span>
                </>
              )}
            </div>
          )}

          {/* 支援卡显著标识：设施（占格·HP） vs 装备（附着·限1件） */}
          {!isOperator && definition && (
            <>
              {isFacility && (
                <div className={`flex items-center justify-between gap-1 ${variant === 'hand' || variant === 'compact' ? 'text-[8px] sm:text-[10px]' : 'text-[10px]'} font-mono tabular-nums leading-none`}>
                  <span className="px-1 py-0.5 bg-amber-950/85 border border-amber-500/60 text-amber-200 light:bg-amber-50 light:border-amber-400 light:text-amber-800 font-bold truncate">
                    {variant === 'hand' || variant === 'compact' ? '占格·设施' : '占格设施·-1HP/回'}
                  </span>
                  <span className="px-1 py-0.5 bg-[#0e1c17] border border-emerald-500/50 text-emerald-300 light:bg-emerald-50 light:border-emerald-300 light:text-emerald-700 font-bold shrink-0">
                    {variant === 'compact' ? `♥${definition.hp ?? 3}` : `HP ${definition.hp ?? 3}`}
                  </span>
                </div>
              )}
              {isEquipment && (
                <div className={`flex items-center justify-between gap-1 ${variant === 'hand' || variant === 'compact' ? 'text-[8px] sm:text-[10px]' : 'text-[10px]'} font-mono leading-none`}>
                  <span className="px-1 py-0.5 bg-cyan-950/85 border border-cyan-500/60 text-cyan-200 light:bg-cyan-50 light:border-cyan-400 light:text-cyan-800 font-bold truncate">
                    {variant === 'hand' || variant === 'compact' ? '附着·支援' : '支援装备·附着'}
                  </span>
                  {variant !== 'hand' && variant !== 'compact' && (
                    <span className="text-[9px] text-cyan-300/90 light:text-cyan-700 shrink-0">限装1件</span>
                  )}
                </div>
              )}
              {definition.card_type === 'tactic' && (variant === 'deck' || variant === 'preview') && (
                <div className="flex items-center justify-between text-[10px] font-mono leading-none">
                  <span className="px-1 py-0.5 bg-purple-950/75 border border-purple-500/45 text-purple-200 light:bg-purple-50 light:border-purple-400 light:text-purple-800 font-bold">
                    战术指令 · 一次性
                  </span>
                </div>
              )}
            </>
          )}

          {/* 卡组编辑 / 图鉴操作区 */}
          {variant === 'deck' && (inDeckCount !== undefined || onActionClick || onRemoveClick || onInspectClick) && (
            <div className="flex items-center justify-between gap-1 pt-1 mt-0.5 border-t border-slate-800/90 light:border-slate-200">
              <div className="flex items-center gap-1">
                {onRemoveClick && inDeckCount !== undefined && inDeckCount > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveClick();
                    }}
                    className="px-1.5 py-0.5 text-[11px] font-bold bg-[#232d3f] hover:bg-rose-900/80 text-slate-100 border border-slate-500/80 light:bg-slate-100 light:hover:bg-rose-100 light:text-slate-800 light:border-slate-300 cursor-pointer transition leading-none"
                    title="从卡组移出一张"
                    aria-label={`减少一张 ${nameZh}`}
                  >
                    -
                  </button>
                )}
                {inDeckCount !== undefined && (
                  <span
                    className={`text-[10px] font-mono font-bold px-1.5 py-0.5 border leading-none ${
                      inDeckCount >= maxInDeckCount
                        ? 'bg-amber-950/90 border-amber-500 text-amber-300 light:bg-amber-50 light:border-amber-400 light:text-amber-800'
                        : inDeckCount > 0
                          ? 'bg-sky-950/90 border-sky-500 text-sky-300 light:bg-sky-50 light:border-sky-400 light:text-sky-800'
                          : 'bg-slate-900 border-slate-700 text-slate-400 light:bg-slate-100 light:border-slate-300 light:text-slate-500'
                    }`}
                  >
                    {inDeckCount}/{maxInDeckCount}
                  </span>
                )}
                {onInspectClick && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onInspectClick();
                    }}
                    className="px-1.5 py-0.5 text-[10px] font-medium bg-[#1d2530] hover:bg-[#2a3545] text-slate-200 border border-slate-600/80 light:bg-slate-100 light:hover:bg-slate-200 light:text-slate-800 light:border-slate-300 cursor-pointer transition"
                    title="查看干员档案详情"
                  >
                    详情
                  </button>
                )}
              </div>
              {onActionClick && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onActionClick();
                  }}
                  disabled={inDeckCount !== undefined && inDeckCount >= maxInDeckCount}
                  className="px-2 py-0.5 text-[11px] font-bold bg-[#e5a52b] hover:bg-amber-400 text-slate-950 disabled:bg-slate-800 disabled:text-slate-500 light:disabled:bg-slate-200 light:disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed transition"
                >
                  {actionLabel ?? (inDeckCount !== undefined && inDeckCount >= maxInDeckCount ? '已满' : '+ 加入')}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 再部署 CD 遮罩覆层 */}
      {redeployCd > 0 && (
        <div
          data-testid="redeploy-cd-overlay"
          className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#06090e]/85 light:bg-white/92 border-2 border-amber-500/75 text-center p-1.5 pointer-events-none"
        >
          <span className="px-1.5 py-0.5 bg-amber-950/95 border border-amber-400/70 text-[9px] sm:text-[10px] text-amber-300 light:bg-amber-50 light:border-amber-400 light:text-amber-800 font-bold tracking-wide leading-none">
            再部署冷却
          </span>
          <span className="text-xl sm:text-2xl font-black font-mono text-white light:text-slate-900 mt-1 leading-none drop-shadow light:drop-shadow-none">
            {redeployCd}
          </span>
          <span className="text-[8px] sm:text-[9px] font-mono text-slate-300 light:text-slate-600 mt-0.5 leading-none">
            {redeployCd} 回合后可用
          </span>
        </div>
      )}

      {/* 选中勾选标记 (Mulligan 等多选场景) */}
      {checked && (
        <div className="absolute top-1.5 right-1.5 z-30 w-5 h-5 bg-[#e5a52b] text-slate-950 flex items-center justify-center font-black text-xs shadow-md border border-slate-950">
          ✓
        </div>
      )}

      {/* 弃牌抉择待选高亮标记（如「战术分析」抽1弃1） */}
      {discardCandidate && !checked && (
        <div
          data-testid="discard-candidate-badge"
          className="absolute top-1 right-1 z-30 px-1.5 py-0.5 bg-cyan-400 text-slate-950 font-mono font-black text-[9px] leading-none shadow-md border border-slate-950"
        >
          点击弃置
        </div>
      )}
    </div>
  );
}
