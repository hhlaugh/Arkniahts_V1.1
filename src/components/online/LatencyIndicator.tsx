import React from 'react';

export type LatencyTier = 'offline' | 'waiting' | 'measuring' | 'excellent' | 'good' | 'fair' | 'poor';

export interface ConnectionQualityInfo {
  readonly tier: LatencyTier;
  readonly label: string;
  readonly activeBars: number;
  readonly textClass: string;
  readonly borderClass: string;
  readonly bgClass: string;
  readonly barActiveClass: string;
}

export function getConnectionQuality(
  rttMs: number | null | undefined,
  connected: boolean,
  opponentConnected: boolean,
): ConnectionQualityInfo {
  if (!connected) {
    return {
      tier: 'offline',
      label: '链路断开',
      activeBars: 0,
      textClass: 'text-rose-300 light:text-rose-700',
      borderClass: 'border-rose-500/50 light:border-rose-300',
      bgClass: 'bg-rose-950/60 light:bg-rose-50',
      barActiveClass: 'bg-rose-400 light:bg-rose-600',
    };
  }
  if (!opponentConnected) {
    return {
      tier: 'waiting',
      label: '等待对端',
      activeBars: 0,
      textClass: 'text-slate-300 light:text-slate-700',
      borderClass: 'border-[#3c4750] light:border-slate-300',
      bgClass: 'bg-[#111519]/90 light:bg-slate-100',
      barActiveClass: 'bg-slate-400 light:bg-slate-500',
    };
  }
  if (rttMs === null || rttMs === undefined || !Number.isFinite(rttMs)) {
    return {
      tier: 'measuring',
      label: '测速中',
      activeBars: 1,
      textClass: 'text-sky-300 light:text-sky-700',
      borderClass: 'border-sky-500/45 light:border-sky-300',
      bgClass: 'bg-sky-950/50 light:bg-sky-50',
      barActiveClass: 'bg-sky-400 light:bg-sky-600',
    };
  }
  if (rttMs <= 60) {
    return {
      tier: 'excellent',
      label: '极佳',
      activeBars: 4,
      textClass: 'text-emerald-300 light:text-emerald-700',
      borderClass: 'border-emerald-500/50 light:border-emerald-300',
      bgClass: 'bg-emerald-950/60 light:bg-emerald-50',
      barActiveClass: 'bg-emerald-400 light:bg-emerald-600',
    };
  }
  if (rttMs <= 120) {
    return {
      tier: 'good',
      label: '良好',
      activeBars: 3,
      textClass: 'text-sky-300 light:text-sky-700',
      borderClass: 'border-sky-500/50 light:border-sky-300',
      bgClass: 'bg-sky-950/60 light:bg-sky-50',
      barActiveClass: 'bg-sky-400 light:bg-sky-600',
    };
  }
  if (rttMs <= 220) {
    return {
      tier: 'fair',
      label: '一般',
      activeBars: 2,
      textClass: 'text-amber-300 light:text-amber-700',
      borderClass: 'border-amber-500/50 light:border-amber-300',
      bgClass: 'bg-amber-950/60 light:bg-amber-50',
      barActiveClass: 'bg-amber-400 light:bg-amber-600',
    };
  }
  return {
    tier: 'poor',
    label: '较差',
    activeBars: 1,
    textClass: 'text-rose-300 light:text-rose-700',
    borderClass: 'border-rose-500/50 light:border-rose-300',
    bgClass: 'bg-rose-950/60 light:bg-rose-50',
    barActiveClass: 'bg-rose-400 light:bg-rose-600',
  };
}

interface LatencyIndicatorProps {
  readonly rttMs: number | null | undefined;
  readonly connected: boolean;
  readonly opponentConnected: boolean;
  readonly className?: string;
}

const BAR_HEIGHTS = ['h-1.5', 'h-2', 'h-2.5', 'h-3.5'] as const;

export function LatencyIndicator({
  rttMs,
  connected,
  opponentConnected,
  className = '',
}: LatencyIndicatorProps) {
  const quality = getConnectionQuality(rttMs, connected, opponentConnected);
  const displayRtt =
    opponentConnected && rttMs !== null && rttMs !== undefined && Number.isFinite(rttMs)
      ? `${Math.max(1, Math.round(rttMs))} ms`
      : '-- ms';

  const ariaSummary =
    opponentConnected && rttMs !== null && rttMs !== undefined && Number.isFinite(rttMs)
      ? `当前联机延迟 ${Math.max(1, Math.round(rttMs))} ms，连接质量：${quality.label}`
      : `联机延迟状态：${quality.label}`;

  return (
    <div
      data-testid="lobby-rtt-indicator"
      data-quality={quality.tier}
      aria-label={ariaSummary}
      title="P2P 端到端延迟 (RTT)：≤60ms 极佳 · 61~120ms 良好 · 121~220ms 一般 · >220ms 较差"
      className={`inline-flex items-center gap-2 px-2.5 py-1 border font-mono text-[11px] tabular-nums rounded-none ${quality.borderClass} ${quality.bgClass} ${quality.textClass} ${className}`}
    >
      <span className="inline-flex items-end gap-[2px] h-3.5 shrink-0" aria-hidden="true">
        {BAR_HEIGHTS.map((heightClass, index) => (
          <span
            key={heightClass}
            className={`w-[3px] ${heightClass} ${
              index < quality.activeBars ? quality.barActiveClass : 'bg-slate-700/65 light:bg-slate-300'
            }`}
          />
        ))}
      </span>
      <span className="text-slate-400 light:text-slate-600 text-[10px] tracking-wider">RTT</span>
      <strong className="font-bold">{displayRtt}</strong>
      <span aria-hidden="true" className="text-slate-600 light:text-slate-400">·</span>
      <span className="font-semibold">{quality.label}</span>
    </div>
  );
}
