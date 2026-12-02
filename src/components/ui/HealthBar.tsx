import React, { useEffect, useRef, useState } from 'react';

export interface HealthBarHpCutPreview {
  readonly mode: 'decay' | 'turn_end_sim';
  readonly currentHp: number;
  readonly maxHp: number;
}

export interface HealthBarProps {
  readonly currentHp: number;
  readonly maxHp: number;
  readonly shield?: number;
  readonly size?: 'sm' | 'md' | 'lg';
  readonly compact?: boolean;
  readonly showNumbers?: boolean;
  readonly disableMotion?: boolean;
  readonly hpCutPreview?: HealthBarHpCutPreview;
  readonly className?: string;
}

export function HealthBar({
  currentHp,
  maxHp,
  shield = 0,
  size = 'md',
  compact = false,
  showNumbers = true,
  disableMotion = false,
  hpCutPreview,
  className = '',
}: HealthBarProps) {
  const safeMax = Math.max(1, maxHp);
  const hpPercent = Math.min(100, Math.max(0, (currentHp / safeMax) * 100));
  const shieldPercent = Math.min(100, (shield / safeMax) * 100);

  const [trailPercent, setTrailPercent] = useState<number>(hpPercent);
  const prevHpPercentRef = useRef<number>(hpPercent);

  useEffect(() => {
    const prev = prevHpPercentRef.current;
    prevHpPercentRef.current = hpPercent;

    if (disableMotion || hpPercent >= prev) {
      setTrailPercent(hpPercent);
      return;
    }

    // HP 下降时保留短暂残影条，随后平滑缩回当前比例
    setTrailPercent(prev);
    const timer = window.setTimeout(() => {
      setTrailPercent(hpPercent);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [hpPercent, disableMotion]);

  // Health color status & 50%/100% milestone feedback
  let hpColor = '#34d399'; // Emerald
  let hpMilestone: 'full' | 'healthy' | 'half' | 'critical' = 'healthy';
  if (hpPercent <= 25) {
    hpColor = '#f87171'; // Red / critical
    hpMilestone = 'critical';
  } else if (hpPercent <= 50) {
    hpColor = '#fbbf24'; // Yellow / warning
    hpMilestone = 'half';
  } else if (hpPercent >= 100) {
    hpMilestone = 'full';
  }

  const barPulseClass = disableMotion
    ? ''
    : hpMilestone === 'critical' || hpMilestone === 'full'
      ? 'anim-unit-bar-complete'
      : hpMilestone === 'half'
        ? 'anim-unit-bar-half'
        : '';

  const heightClasses = {
    sm: compact ? 'h-1' : 'h-1 sm:h-1.5',
    md: 'h-2.5',
    lg: 'h-3.5',
  }[size];

  return (
    <div className={`w-full flex flex-col ${compact ? 'gap-[1px]' : 'gap-0.5'} select-none ${className}`}>
      {showNumbers && (
        <div className={`flex items-center justify-between ${compact ? 'text-[9px]' : 'text-[9px] sm:text-[10px]'} font-mono tabular-nums leading-none tracking-tight`}>
          <span className="text-slate-400 light:text-slate-600 font-semibold">HP</span>
          <div className="flex items-center gap-0.5 sm:gap-1 font-bold">
            <span style={{ color: hpColor }}>{currentHp}</span>
            <span className="text-slate-600 light:text-slate-400">/</span>
            <span className="text-slate-400 light:text-slate-600">{maxHp}</span>
            {shield > 0 && (
              <span className="text-sky-400 light:text-sky-700 text-[8px] sm:text-[9px] bg-sky-950/80 light:bg-sky-100 px-0.5 sm:px-1 py-0.2 border border-sky-500/40 light:border-sky-300">
                +{shield}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Progress Track */}
      <div
        data-hp-milestone={hpMilestone}
        className={`relative w-full ${heightClasses} bg-slate-900 border border-slate-700/80 light:bg-slate-200 light:border-slate-300 overflow-hidden`}
      >
        {/* 50% Midpoint Tick */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-0 bottom-0 w-[1px] bg-white/25 z-20"
        />

        {/* Base Grid / Tick marks */}
        <div
          className="absolute inset-0 opacity-20 pointer-events-none z-20"
          style={{
            backgroundImage: 'repeating-linear-gradient(90deg, transparent, transparent 19px, rgba(255,255,255,0.4) 19px, rgba(255,255,255,0.4) 20px)',
          }}
        />

        {/* Delayed Damage Trail Fill */}
        {trailPercent > hpPercent && (
          <div
            className={`absolute inset-y-0 left-0 bg-amber-200/80 z-0 ${
              disableMotion ? '' : 'transition-all duration-500 ease-out'
            }`}
            style={{ width: `${trailPercent}%` }}
          />
        )}

        {/* Current HP Fill */}
        <div
          className={`relative z-10 h-full ${barPulseClass} ${disableMotion ? '' : 'transition-all duration-300 ease-out'}`}
          style={{
            width: `${hpPercent}%`,
            backgroundColor: hpColor,
          }}
        />

        {/* Facility -1 HP CSS Reduction Slice */}
        {!disableMotion && hpCutPreview && hpCutPreview.maxHp > 0 && (() => {
          const cutMax = Math.max(1, hpCutPreview.maxHp);
          const sliceWidthPct = Math.min(100, (1 / cutMax) * 100);
          const sliceLeftPct =
            hpCutPreview.mode === 'decay'
              ? Math.min(100 - sliceWidthPct, Math.max(0, (hpCutPreview.currentHp / cutMax) * 100))
              : Math.min(100 - sliceWidthPct, Math.max(0, ((hpCutPreview.currentHp - 1) / cutMax) * 100));
          return (
            <div
              data-testid="facility-hp-cut-fx"
              data-cut-mode={hpCutPreview.mode}
              aria-hidden="true"
              className={`absolute top-0 bottom-0 z-25 pointer-events-none bg-gradient-to-r from-amber-300 via-orange-400 to-rose-500 border-l border-amber-100/90 ${
                hpCutPreview.mode === 'decay' ? 'anim-facility-hp-cut' : 'anim-facility-hp-sim'
              }`}
              style={{
                left: `${sliceLeftPct}%`,
                width: `${sliceWidthPct}%`,
              }}
            />
          );
        })()}

        {/* Shield Overlay Fill */}
        {shield > 0 && (
          <div
            className={`absolute top-0 bottom-0 bg-sky-400/75 border-r border-sky-200 z-30 ${
              disableMotion ? '' : 'transition-all duration-300 ease-out'
            }`}
            style={{
              left: `${Math.min(100, hpPercent)}%`,
              width: `${Math.min(100 - hpPercent, shieldPercent)}%`,
            }}
          />
        )}
      </div>
    </div>
  );
}
