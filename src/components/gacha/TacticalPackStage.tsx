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
    if (!imgFailed) {
      return (
        <img
          src={rhodesTacticalPackArt}
          alt={part === 'cap' ? '卡包封口条' : '卡包主体'}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-center block select-none"
        />
      );
    }

    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-[#171d26] via-[#0d1118] to-[#141922] text-slate-200 border border-slate-500/40">
        <svg viewBox="0 0 80 96" className="w-14 h-16 opacity-85" fill="none" aria-hidden="true">
          <polygon points="40,12 72,74 8,74" stroke="#e2e8f0" strokeWidth="2.2" fill="rgba(15,23,42,0.75)" />
          <path d="M31 36h4v4h3v-4h4v4h3v-4h4v10l-3 3v18h-12V49l-3-3V36z" fill="#f8fafc" />
          <line x1="16" y1="22" x2="64" y2="22" stroke="#94a3b8" strokeDasharray="3 3" strokeWidth="1.2" />
        </svg>
      </div>
    );
  };

  const peelPercent = isOpened ? 100 : Math.min(100, Math.round(dragProgress * 100));

  return (
    <div
      data-testid="gacha-pack-stage"
      data-pack-phase={phase}
      data-pack-max-rarity={String(normalizedRarity)}
      data-pack-count={String(packCount)}
      className="relative flex flex-col items-center justify-center py-6 sm:py-8 px-3 min-h-[364px] overflow-visible select-none"
    >
      {/* Alpha 包主体拖拽容器（强制右滑撕开，无进度条与文字提示，仅以虚影光标引导） */}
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
        {/* 包体背后整包最高稀有度外溢光环 */}
        {showLightLeak && (
          <div
            aria-hidden="true"
            data-testid="gacha-pack-rarity-glow"
            data-pack-glow-rarity={rarityMeta.tier}
            className={`pointer-events-none absolute -inset-6 z-0 transition-opacity duration-150 ${rarityMeta.auraCls} ${
              phase === 'bursting' && !prefersReducedMotion ? 'gacha-pack-aura-burst' : ''
            }`}
            style={{
              opacity: isOpened ? 1 : Math.min(0.92, activeRatio * 1.35),
            }}
          />
        )}

        {/* 撕开缝隙向上喷涌的光柱锥体 */}
        {showLightLeak && (
          <div
            aria-hidden="true"
            data-testid="gacha-pack-light-cone"
            className={`pointer-events-none absolute -top-24 -inset-x-10 bottom-[84%] z-20 ${rarityMeta.coneCls} ${
              phase === 'bursting' && !prefersReducedMotion ? 'gacha-pack-cone-flare' : ''
            }`}
            style={{
              opacity: isOpened ? 1 : Math.min(0.95, 0.2 + activeRatio * 1.15),
              transform: isOpened
                ? undefined
                : `scaleY(${0.3 + activeRatio * 0.85}) scaleX(${0.28 + activeRatio * 0.85})`,
              transformOrigin: '24% 100%',
            }}
          />
        )}

        {/* 6★ 撕包瞬间的双层冲击波环 */}
        {phase === 'bursting' && normalizedRarity >= 6 && !prefersReducedMotion && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-4 z-30 gacha-legend-shockwave"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-7 z-30 gacha-legend-shockwave-2"
            />
          </>
        )}

        {/* 下半包体 */}
        <div
          className={`relative z-10 w-full h-full overflow-hidden rounded-[6px] shadow-[0_22px_48px_rgba(0,0,0,0.72)] light:shadow-[0_22px_42px_rgba(15,23,42,0.28)] transition-transform duration-150 ${
            phase === 'sealed' && !isDragging ? 'group-hover:-translate-y-0.5' : ''
          } ${phase === 'bursting' && !prefersReducedMotion ? 'gacha-pack-body-burst' : ''}`}
          style={{
            clipPath: 'inset(13.5% 0 0 0)',
            transform:
              phase === 'sealed' && dragProgress > 0
                ? `rotate(${dragProgress * 1.6}deg) translateY(${dragProgress * 3}px)`
                : undefined,
          }}
        >
          {renderPackArtwork('body')}

          {/* 内部金属袋口亮边 */}
          {showLightLeak && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-[13.5%] h-7"
              style={{
                width: `${peelPercent}%`,
                background:
                  normalizedRarity >= 6
                    ? 'linear-gradient(180deg, rgba(254,240,138,0.96) 0%, rgba(249,115,22,0.58) 48%, transparent 100%)'
                    : normalizedRarity === 5
                      ? 'linear-gradient(180deg, rgba(253,224,71,0.94) 0%, rgba(245,158,11,0.48) 48%, transparent 100%)'
                      : normalizedRarity === 4
                        ? 'linear-gradient(180deg, rgba(233,213,255,0.92) 0%, rgba(168,85,247,0.48) 48%, transparent 100%)'
                        : 'linear-gradient(180deg, rgba(241,245,249,0.88) 0%, rgba(148,163,184,0.4) 48%, transparent 100%)',
                opacity: isOpened ? 1 : Math.min(1, 0.35 + activeRatio * 1.25),
              }}
            />
          )}
        </div>

        {/* 撕开缝隙的锐利横向稀有度光刃 */}
        {showLightLeak && (
          <div
            aria-hidden="true"
            data-testid="gacha-pack-seam-flash"
            className={`pointer-events-none absolute -inset-x-5 top-[12%] h-4 z-30 ${rarityMeta.seamCls} ${
              phase === 'bursting' && !prefersReducedMotion ? 'gacha-pack-seam-burst' : ''
            }`}
            style={{
              transformOrigin: 'left center',
              transform: isOpened ? undefined : `scaleX(${Math.max(0.12, activeRatio)})`,
              opacity: isOpened ? 1 : Math.min(1, 0.45 + activeRatio),
            }}
          />
        )}

        {/* 上半截尚未撕开部分 */}
        {!isOpened && (
          <div
            className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-[6px]"
            style={{
              clipPath: `inset(0 0 86.5% ${peelPercent}%)`,
            }}
          >
            {renderPackArtwork('cap')}
          </div>
        )}

        {/* 已经撕起掀开的左段铝箔盖片 */}
        <div
          className={`pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-[6px] ${
            isOpened && !prefersReducedMotion ? 'gacha-pack-cap-rip' : ''
          }`}
          style={
            isOpened
              ? {
                  clipPath: 'inset(0 0 86.5% 0)',
                  opacity: prefersReducedMotion ? 0 : 1,
                }
              : {
                  clipPath: `inset(0 ${Math.max(0, 100 - peelPercent)}% 86.5% 0)`,
                  transformOrigin: `${peelPercent}% 13.5%`,
                  transform:
                    dragProgress > 0
                      ? `translate3d(${dragProgress * 12}px, ${-dragProgress * 28}px, 0) rotate(${-dragProgress * 14}deg) scaleY(${Math.max(0.76, 1 - dragProgress * 0.22)})`
                      : undefined,
                  opacity: dragProgress > 0.01 ? 1 : 0,
                  transition: isDragging ? 'none' : 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
                }
          }
        >
          {renderPackArtwork('cap')}
        </div>

        {/* 封口撕裂处动态火花头 */}
        {phase === 'sealed' && dragProgress > 0.04 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[12.8%] z-30 w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_16px_#ffffff,0_0_28px_#fbbf24]"
            style={{
              left: `${peelPercent}%`,
            }}
          />
        )}

        {/* 封口拉链轨与光标右拖虚影指引（无文字、无进度条） */}
        {phase === 'sealed' && (
          <div
            aria-hidden="true"
            data-testid="gacha-pack-tear-rail"
            className="pointer-events-none absolute -inset-x-2 top-[9.8%] z-30 flex items-center"
          >
            <div className="relative w-full h-7 flex items-center">
              {/* 虚线切痕 */}
              <div className="absolute inset-x-3 h-[2px] border-t-2 border-dashed border-amber-300/65" />

              {/* 纯视觉金属拉环（无提示文字） */}
              <div
                className={`relative flex items-center gap-1 px-2 py-1 bg-gradient-to-r from-amber-400 to-amber-500 text-[#0b0f14] border border-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.85)] ${
                  nudgePulse ? 'gacha-pack-nudge-pull' : ''
                }`}
                style={{
                  transform:
                    dragProgress > 0
                      ? `translate3d(${dragProgress * 158}px, 0, 0) scale(1.06)`
                      : undefined,
                  transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                <span className="inline-flex flex-col gap-[2px]">
                  <span className="w-[2px] h-1.5 bg-[#0b0f14]/85" />
                  <span className="w-[2px] h-1.5 bg-[#0b0f14]/85" />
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
                    className={`absolute left-1 right-2 top-1/2 -translate-y-1/2 h-[3px] rounded-full bg-gradient-to-r from-amber-300/15 via-amber-200/75 to-white/90 ${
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
                      className="absolute w-7 h-7 rounded-full bg-amber-300/35 blur-[4px]"
                    />
                    <svg
                      viewBox="0 0 28 28"
                      className="relative w-7 h-7 drop-shadow-[0_2px_8px_rgba(251,191,36,0.85)]"
                      fill="none"
                    >
                      <path
                        d="M11 4.5v10.2l-2.3-2.1a1.7 1.7 0 0 0-2.4 2.4l5.3 5.5a3.2 3.2 0 0 0 2.3.9h4.8a3.2 3.2 0 0 0 3.2-3.2v-5.7a1.6 1.6 0 0 0-3.2 0v-.9a1.6 1.6 0 0 0-3.1 0v-.8a1.6 1.6 0 0 0-3 0V4.5a1.6 1.6 0 0 0-3.2 0Z"
                        fill="rgba(255,255,255,0.82)"
                        stroke="rgba(251,191,36,0.95)"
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
