import React, { useEffect, useRef, useState } from 'react';
import rhodesTacticalPackArt from '../../assets/images/rhodes_tactical_pack_1796340031161.jpg';
import { playGachaSfx } from '../../audio/bgmPlayer';

export type PackOpeningPhase = 'sealed' | 'tearing' | 'bursting';

export interface TacticalPackStageProps {
  readonly packCount: 1 | 10;
  readonly maxRarity: number;
  readonly phase: PackOpeningPhase;
  readonly prefersReducedMotion?: boolean;
  readonly onTearPack: () => void;
}

const TEAR_COMPLETE_THRESHOLD = 0.72;

const PACK_RARITY_META: Record<
  3 | 4 | 5 | 6,
  {
    readonly tier: '3' | '4' | '5' | '6';
    readonly stars: string;
    readonly seamCls: string;
    readonly coneCls: string;
    readonly auraCls: string;
    readonly badgeCls: string;
  }
> = {
  3: {
    tier: '3',
    stars: '★★★',
    seamCls: 'gacha-pack-seam-3',
    coneCls: 'gacha-pack-cone-3',
    auraCls: 'gacha-pack-aura-3',
    badgeCls:
      'border-slate-400/70 bg-slate-900/90 text-slate-200 light:bg-slate-800 light:border-slate-500 light:text-slate-100',
  },
  4: {
    tier: '4',
    stars: '★★★★',
    seamCls: 'gacha-pack-seam-4',
    coneCls: 'gacha-pack-cone-4',
    auraCls: 'gacha-pack-aura-4',
    badgeCls:
      'border-purple-400/85 bg-purple-950/90 text-purple-200 light:bg-purple-700 light:border-purple-300 light:text-white',
  },
  5: {
    tier: '5',
    stars: '★★★★★',
    seamCls: 'gacha-pack-seam-5',
    coneCls: 'gacha-pack-cone-5',
    auraCls: 'gacha-pack-aura-5',
    badgeCls:
      'border-amber-400 bg-amber-950/92 text-amber-200 light:bg-amber-600 light:border-amber-300 light:text-white',
  },
  6: {
    tier: '6',
    stars: '★★★★★★',
    seamCls: 'gacha-pack-seam-6',
    coneCls: 'gacha-pack-cone-6',
    auraCls: 'gacha-pack-aura-6',
    badgeCls:
      'border-amber-300 bg-gradient-to-r from-amber-950 via-orange-950 to-amber-950 text-amber-100 shadow-[0_0_20px_rgba(249,115,22,0.55)] light:from-amber-600 light:via-orange-600 light:to-amber-600 light:border-amber-200 light:text-white',
  },
};

function normalizePackRarity(maxRarity: number): 3 | 4 | 5 | 6 {
  if (maxRarity >= 6) return 6;
  if (maxRarity === 5) return 5;
  if (maxRarity === 4) return 4;
  return 3;
}

/**
 * 彩六围攻 Alpha Pack 风格的罗德岛战术卡包撕开舞台：
 * - 强制通过向右拖拽封口撕开（点击不会自动撕包）
 * - 无进度条与多余文字说明，仅以封口处向右滑动的光标拖拽虚影直觉引导玩家操作
 */
export function TacticalPackStage({
  packCount,
  maxRarity,
  phase,
  prefersReducedMotion = false,
  onTearPack,
}: TacticalPackStageProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [dragProgress, setDragProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [nudgePulse, setNudgePulse] = useState(false);

  const packRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ x: number; moved: boolean } | null>(null);
  const nudgeTimerRef = useRef<number | null>(null);
  const lastZipBucketRef = useRef<number>(-1);

  const normalizedRarity = normalizePackRarity(maxRarity);
  const rarityMeta = PACK_RARITY_META[normalizedRarity];
  const isOpened = phase === 'tearing' || phase === 'bursting';
  const showLightLeak = isOpened || dragProgress > 0.05;
  const activeRatio = isOpened ? 1 : dragProgress;
  const progressPercent = isOpened ? 100 : Math.min(100, Math.round((dragProgress / TEAR_COMPLETE_THRESHOLD) * 100));

  useEffect(() => {
    return () => {
      if (nudgeTimerRef.current !== null) {
        window.clearTimeout(nudgeTimerRef.current);
      }
    };
  }, []);

  const triggerDirectionNudge = () => {
    setNudgePulse(false);
    window.requestAnimationFrame(() => {
      setNudgePulse(true);
    });
    if (nudgeTimerRef.current !== null) {
      window.clearTimeout(nudgeTimerRef.current);
    }
    nudgeTimerRef.current = window.setTimeout(() => {
      setNudgePulse(false);
      nudgeTimerRef.current = null;
    }, 640);
  };

  const commitTear = () => {
    if (phase !== 'sealed') return;
    lastZipBucketRef.current = -1;
    setDragProgress(1);
    setIsDragging(false);
    dragStartRef.current = null;
    onTearPack();
  };

  const emitZipperTickIfNeeded = (nextProgress: number) => {
    if (nextProgress <= 0.03) {
      lastZipBucketRef.current = -1;
      return;
    }
    const bucket = Math.floor(nextProgress / 0.075);
    if (bucket !== lastZipBucketRef.current) {
      lastZipBucketRef.current = bucket;
      playGachaSfx('packZip', normalizedRarity, nextProgress);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'sealed') return;
    dragStartRef.current = { x: e.clientX, moved: false };
    lastZipBucketRef.current = -1;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 忽略不支持指针捕获的环境
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current || phase !== 'sealed') return;
    const dx = e.clientX - dragStartRef.current.x;
    if (Math.abs(dx) > 6) {
      dragStartRef.current.moved = true;
    }
    const width = Math.max(140, packRef.current?.getBoundingClientRect().width ?? 220);
    const nextProgress = Math.max(0, Math.min(1, dx / (width * 0.78)));
    setDragProgress(nextProgress);
    if (nextProgress >= TEAR_COMPLETE_THRESHOLD) {
      commitTear();
      return;
    }
    emitZipperTickIfNeeded(nextProgress);
  };

  const handlePointerUp = () => {
    if (!isDragging || phase !== 'sealed') return;
    const start = dragStartRef.current;
    setIsDragging(false);
    dragStartRef.current = null;
    lastZipBucketRef.current = -1;

    if (dragProgress >= TEAR_COMPLETE_THRESHOLD) {
      commitTear();
      return;
    }

    if ((start && !start.moved) || dragProgress > 0.08) {
      setDragProgress(0);
      triggerDirectionNudge();
      return;
    }
    setDragProgress(0);
  };

  const handlePointerCancel = () => {
    setIsDragging(false);
    dragStartRef.current = null;
    lastZipBucketRef.current = -1;
    if (phase === 'sealed') {
      setDragProgress(0);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (phase !== 'sealed') return;
    if (e.key === 'ArrowRight' || e.key === 'Right') {
      e.preventDefault();
      const next = Math.min(1, dragProgress + 0.28);
      setDragProgress(next);
      if (next >= TEAR_COMPLETE_THRESHOLD) {
        commitTear();
      } else {
        playGachaSfx('packZip', normalizedRarity, next);
      }
    } else if (e.key === 'ArrowLeft' || e.key === 'Left') {
      e.preventDefault();
      setDragProgress((prev) => Math.max(0, prev - 0.25));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      triggerDirectionNudge();
    }
  };

  const renderPackArtwork = (part: 'cap' | 'body') => {
    return (
      <div className="relative w-full h-full">
        {!imgFailed ? (
          <img
            src={rhodesTacticalPackArt}
            alt={part === 'cap' ? '卡包封口条' : '卡包主体'}
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center block select-none brightness-[0.96] contrast-[0.97]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-[#171d26] via-[#0d1118] to-[#141922] text-slate-200 border border-slate-500/40">
            <svg viewBox="0 0 80 96" className="w-14 h-16 opacity-85" fill="none" aria-hidden="true">
              <polygon points="40,12 72,74 8,74" stroke="#e2e8f0" strokeWidth="2.2" fill="rgba(15,23,42,0.75)" />
              <path d="M31 36h4v4h3v-4h4v4h3v-4h4v10l-3 3v18h-12V49l-3-3V36z" fill="#f8fafc" />
              <line x1="16" y1="22" x2="64" y2="22" stroke="#94a3b8" strokeDasharray="3 3" strokeWidth="1.2" />
            </svg>
          </div>
        )}
        {/* 尼龙编织纹理 + 袋身压边褶皱 + 上下热封滚边，消除硬塑料感 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 gacha-pack-nylon-weave"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 gacha-pack-pouch-seams"
        />
        {part === 'cap' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-3.5 gacha-pack-heat-crimp"
          />
        )}
        {part === 'body' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-3 gacha-pack-heat-crimp"
          />
        )}
      </div>
    );
  };

  const peelPercent = isOpened ? 100 : Math.min(100, Math.round(dragProgress * 100));
  const bodyTearClipPath =
    'polygon(0% 13.8%, 7% 14.9%, 15% 12.9%, 23% 14.6%, 32% 13.1%, 41% 15.1%, 50% 12.8%, 59% 14.5%, 68% 12.6%, 77% 14.8%, 85% 13.0%, 93% 14.6%, 100% 13.4%, 100% 100%, 0% 100%)';
  const intactCapClipPath = `polygon(${peelPercent}% 0%, 100% 0%, 100% 13.4%, 93% 14.6%, 85% 13.0%, 77% 14.8%, 68% 12.6%, 59% 14.5%, 50% 12.8%, 41% 15.1%, 32% 13.1%, 23% 14.6%, 15% 12.9%, 7% 14.9%, ${peelPercent}% 13.8%)`;
  const tornCapClipPath = `polygon(0% 0%, ${peelPercent}% 0%, ${peelPercent}% 14.8%, 0% 14.8%)`;

  return (
    <div
      data-testid="gacha-pack-stage"
      data-pack-phase={phase}
      data-pack-max-rarity={String(normalizedRarity)}
      data-pack-count={String(packCount)}
      className="relative flex flex-col items-center justify-center py-8 sm:py-10 px-4 min-h-[388px] overflow-visible select-none"
    >
      {/* Alpha 包主体拖拽容器（软质尼龙/聚合物封装，强制右滑撕开并保留受力卷曲形变） */}
      <div
        ref={packRef}
        role="slider"
        tabIndex={phase === 'sealed' ? 0 : -1}
        aria-label="向右拖拽撕开卡包"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPercent}
        data-testid="tactical-pack-interactive"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onKeyDown={handleKeyDown}
        className={`group relative w-[212px] sm:w-[236px] aspect-[2/3] touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
          phase === 'sealed'
            ? isDragging
              ? 'cursor-grabbing'
              : 'cursor-grab'
            : 'pointer-events-none'
        } ${phase === 'bursting' && normalizedRarity >= 6 && !prefersReducedMotion ? 'gacha-pack-shake-6' : ''}`}
      >
        {/* 包体背后大范围虚化散射光晕（无矩形/硬边框边界） */}
        {showLightLeak && (
          <div
            aria-hidden="true"
            data-testid="gacha-pack-rarity-glow"
            data-pack-glow-rarity={rarityMeta.tier}
            className={`pointer-events-none absolute -inset-16 sm:-inset-20 z-0 transition-opacity duration-200 ${rarityMeta.auraCls} ${
              phase === 'bursting' && !prefersReducedMotion ? 'gacha-pack-aura-burst' : ''
            }`}
            style={{
              opacity: isOpened ? 0.94 : Math.min(0.82, activeRatio * 1.15),
            }}
          />
        )}

        {/* 撕开缝隙向上弥散的柔光锥（去除了多边形硬裁切，全向虚化羽化） */}
        {showLightLeak && (
          <div
            aria-hidden="true"
            data-testid="gacha-pack-light-cone"
            className={`pointer-events-none absolute -top-36 -inset-x-20 bottom-[78%] z-20 ${rarityMeta.coneCls} ${
              phase === 'bursting' && !prefersReducedMotion ? 'gacha-pack-cone-flare' : ''
            }`}
            style={{
              opacity: isOpened ? 0.9 : Math.min(0.86, 0.14 + activeRatio * 0.95),
              transform: isOpened
                ? undefined
                : `scaleY(${0.28 + activeRatio * 0.8}) scaleX(${0.32 + activeRatio * 0.78})`,
              transformOrigin: '26% 100%',
            }}
          />
        )}

        {/* 6★ 撕包瞬间的柔和扩散光环 */}
        {phase === 'bursting' && normalizedRarity >= 6 && !prefersReducedMotion && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-12 z-30 gacha-pack-shockwave-soft"
          />
        )}

        {/* 下半包体（不规则微锯齿撕裂边 + 受力后上缘柔韧卷曲与纤维应力褶皱） */}
        <div
          className={`relative z-10 w-full h-full overflow-hidden rounded-[9px] shadow-[0_22px_48px_rgba(0,0,0,0.68)] light:shadow-[0_22px_42px_rgba(15,23,42,0.24)] transition-transform duration-150 ${
            phase === 'sealed' && !isDragging ? 'group-hover:-translate-y-0.5' : ''
          } ${phase === 'bursting' && !prefersReducedMotion ? 'gacha-pack-body-burst' : ''}`}
          style={{
            clipPath: bodyTearClipPath,
            transform:
              phase === 'sealed' && dragProgress > 0
                ? `perspective(760px) rotateX(${-dragProgress * 5.5}deg) rotate(${dragProgress * 1.4}deg) translateY(${dragProgress * 2.5}px)`
                : undefined,
          }}
        >
          {renderPackArtwork('body')}

          {/* 撕开区域上缘应力卷边与织物折痕 */}
          {showLightLeak && (
            <div
              aria-hidden="true"
              data-testid="gacha-pack-torn-lip"
              className={`pointer-events-none absolute left-0 top-[11.2%] h-14 overflow-hidden ${
                isOpened && !prefersReducedMotion ? 'gacha-pack-lip-recoil' : ''
              }`}
              style={{
                width: `${peelPercent}%`,
                opacity: isOpened ? 0.96 : Math.min(0.92, 0.25 + activeRatio * 1.1),
              }}
            >
              <div className="absolute inset-x-0 top-0 h-6 gacha-pack-torn-lip-curl" />
              <div className="absolute inset-0 gacha-pack-stress-wrinkles" />
            </div>
          )}

          {/* 袋口内侧柔和散射反光（非硬边光带） */}
          {showLightLeak && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-[11.5%] h-12 blur-[6px]"
              style={{
                width: `${peelPercent}%`,
                background:
                  normalizedRarity >= 6
                    ? 'radial-gradient(ellipse 68% 58% at 50% 18%, rgba(254,240,138,0.82) 0%, rgba(249,115,22,0.34) 48%, transparent 78%)'
                    : normalizedRarity === 5
                      ? 'radial-gradient(ellipse 68% 58% at 50% 18%, rgba(253,224,71,0.78) 0%, rgba(245,158,11,0.3) 48%, transparent 78%)'
                      : normalizedRarity === 4
                        ? 'radial-gradient(ellipse 68% 58% at 50% 18%, rgba(233,213,255,0.74) 0%, rgba(168,85,247,0.3) 48%, transparent 78%)'
                        : 'radial-gradient(ellipse 68% 58% at 50% 18%, rgba(241,245,249,0.68) 0%, rgba(148,163,184,0.24) 48%, transparent 78%)',
                opacity: isOpened ? 0.92 : Math.min(0.9, 0.22 + activeRatio * 1.1),
              }}
            />
          )}
        </div>

        {/* 撕开缝隙处柔化弥散光晕（大边界+高模糊，无生硬线条边界） */}
        {showLightLeak && (
          <div
            aria-hidden="true"
            data-testid="gacha-pack-seam-flash"
            className={`pointer-events-none absolute -inset-x-12 top-[6.5%] h-14 z-30 ${rarityMeta.seamCls} ${
              phase === 'bursting' && !prefersReducedMotion ? 'gacha-pack-seam-burst' : ''
            }`}
            style={{
              transformOrigin: 'left center',
              transform: isOpened ? undefined : `scaleX(${Math.max(0.22, activeRatio)})`,
              opacity: isOpened ? 0.88 : Math.min(0.86, 0.25 + activeRatio * 0.9),
            }}
          />
        )}

        {/* 上半截尚未撕开部分（含左端小撕口缺口，贴合锯齿撕裂曲线） */}
        {!isOpened && (
          <div
            className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-[9px]"
            style={{
              clipPath: intactCapClipPath,
            }}
          >
            {renderPackArtwork('cap')}
          </div>
        )}

        {/* 已经撕起掀开的左段软质封条（随拉扯呈现3D卷曲与内面反卷高光） */}
        <div
          className={`pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-[9px] ${
            isOpened && !prefersReducedMotion ? 'gacha-pack-cap-rip' : ''
          }`}
          style={
            isOpened
              ? {
                  clipPath: 'polygon(0% 0%, 100% 0%, 100% 14.8%, 0% 14.8%)',
                  opacity: prefersReducedMotion ? 0 : 1,
                }
              : {
                  clipPath: tornCapClipPath,
                  transformOrigin: `${peelPercent}% 13.8%`,
                  transform:
                    dragProgress > 0
                      ? `perspective(720px) translate3d(${dragProgress * 8}px, ${-dragProgress * 30}px, ${dragProgress * 18}px) rotateX(${dragProgress * 46}deg) rotateY(${-dragProgress * 22}deg) rotateZ(${-dragProgress * 16}deg) scaleY(${Math.max(0.66, 1 - dragProgress * 0.3)})`
                      : undefined,
                  opacity: dragProgress > 0.01 ? 1 : 0,
                  transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                }
          }
        >
          {renderPackArtwork('cap')}
          {/* 反卷内衬曲面的弧形高光，强化布纸/软膜卷曲立体感 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[15%] gacha-pack-cap-curl-sheen"
            style={{ opacity: isOpened ? 0.85 : Math.min(0.85, dragProgress * 1.35) }}
          />
        </div>

        {/* 封口撕裂点柔和微光（去除了硬边缘白球） */}
        {phase === 'sealed' && dragProgress > 0.04 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[13.5%] z-30 w-10 h-10 -translate-x-1/2 -translate-y-1/2 rounded-full blur-[6px]"
            style={{
              left: `${peelPercent}%`,
              background:
                normalizedRarity >= 6
                  ? 'radial-gradient(circle, rgba(255,255,255,0.9) 0%, rgba(251,191,36,0.5) 45%, transparent 74%)'
                  : 'radial-gradient(circle, rgba(255,255,255,0.8) 0%, rgba(245,158,11,0.38) 45%, transparent 74%)',
            }}
          />
        )}

        {/* 封口压线切痕与织物拉耳、光标右拖虚影指引（无文字、无进度条） */}
        {phase === 'sealed' && (
          <div
            aria-hidden="true"
            data-testid="gacha-pack-tear-rail"
            className="pointer-events-none absolute -inset-x-2 top-[10.2%] z-30 flex items-center"
          >
            <div className="relative w-full h-7 flex items-center">
              {/* 柔和织物压线微切痕 */}
              <div className="absolute inset-x-3 h-[1.5px] border-t border-dashed border-slate-200/35" />

              {/* 柔性尼龙织带拉耳（随拉动微微向后翻卷，无硬金属块感） */}
              <div
                className={`relative flex items-center gap-1 px-2 py-1 rounded-[3px] bg-gradient-to-r from-[#d99b26]/90 to-[#b87b16]/90 text-[#12161c] border border-amber-200/55 shadow-[0_3px_10px_rgba(0,0,0,0.45)] ${
                  nudgePulse ? 'gacha-pack-nudge-pull' : ''
                }`}
                style={{
                  transform:
                    dragProgress > 0
                      ? `perspective(420px) translate3d(${dragProgress * 158}px, ${-dragProgress * 4}px, 0) rotateX(${dragProgress * 24}deg) rotateZ(${-dragProgress * 8}deg) scale(1.04)`
                      : undefined,
                  transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                <span className="inline-flex flex-col gap-[2px] opacity-80">
                  <span className="w-[3px] h-1 border-y border-[#12161c]/70" />
                  <span className="w-[3px] h-1 border-y border-[#12161c]/70" />
                </span>
                <span className="text-[11px] font-black leading-none">»</span>
              </div>

              {/* 光标向右拖动拉开的半透明虚影指引（拖拽开始后自动隐藏） */}
              {!isDragging && dragProgress <= 0.02 && (
                <div
                  data-testid="gacha-pack-drag-ghost"
                  className="pointer-events-none absolute left-4 right-3 top-1/2 -translate-y-1/2 h-8"
                >
                  {/* 虚影滑动轨迹尾迹 */}
                  <div
                    className={`absolute left-1 right-2 top-1/2 -translate-y-1/2 h-[3px] rounded-full bg-gradient-to-r from-amber-300/10 via-amber-200/55 to-white/80 blur-[0.5px] ${
                      !prefersReducedMotion ? 'gacha-drag-ghost-wake' : 'opacity-60'
                    }`}
                  />
                  {/* 半透明拖拽手势/光标虚影 */}
                  <div
                    className={`absolute left-0 top-1.5 flex items-center justify-center ${
                      nudgePulse
                        ? 'gacha-drag-ghost-nudge'
                        : !prefersReducedMotion
                          ? 'gacha-drag-ghost-cursor'
                          : 'translate-x-10 opacity-75'
                    }`}
                  >
                    <span
                      className="absolute w-7 h-7 rounded-full bg-amber-300/30 blur-[6px]"
                    />
                    <svg
                      viewBox="0 0 28 28"
                      className="relative w-7 h-7 drop-shadow-[0_2px_8px_rgba(251,191,36,0.75)]"
                      fill="none"
                    >
                      <path
                        d="M11 4.5v10.2l-2.3-2.1a1.7 1.7 0 0 0-2.4 2.4l5.3 5.5a3.2 3.2 0 0 0 2.3.9h4.8a3.2 3.2 0 0 0 3.2-3.2v-5.7a1.6 1.6 0 0 0-3.2 0v-.9a1.6 1.6 0 0 0-3.1 0v-.8a1.6 1.6 0 0 0-3 0V4.5a1.6 1.6 0 0 0-3.2 0Z"
                        fill="rgba(255,255,255,0.82)"
                        stroke="rgba(251,191,36,0.9)"
                        strokeWidth="1.4"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 撕开瞬间仅保留简短星级标识，撕开前无进度条与文字占位 */}
      {phase === 'bursting' && (
        <div
          data-testid="gacha-pack-rarity-signal"
          className={`relative z-20 mt-4 px-3.5 py-1 border text-xs font-mono font-bold tracking-widest animate-fade-in ${rarityMeta.badgeCls}`}
        >
          {rarityMeta.stars}
        </div>
      )}
    </div>
  );
}
