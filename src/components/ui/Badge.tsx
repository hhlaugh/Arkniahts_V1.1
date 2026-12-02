import React from 'react';
import { RARITY_THEMES } from './tokens';
import { CLASS_COLOR, CLASS_LABEL } from '../../client/gameData';
import { useAppSettings } from '../../data/app-settings';

export type BadgeVariant = 'class' | 'rarity' | 'status' | 'cost' | 'ally' | 'enemy' | 'neutral';

const LIGHT_RARITY_COLOR: Record<number, { color: string; badgeBg: string; border: string }> = {
  3: { color: '#475569', badgeBg: 'rgba(100, 116, 139, 0.12)', border: 'rgba(100, 116, 139, 0.4)' },
  4: { color: '#7e22ce', badgeBg: 'rgba(168, 85, 247, 0.12)', border: 'rgba(126, 34, 206, 0.4)' },
  5: { color: '#b45309', badgeBg: 'rgba(217, 119, 6, 0.12)', border: 'rgba(180, 83, 9, 0.45)' },
  6: { color: '#c2410c', badgeBg: 'rgba(234, 88, 12, 0.12)', border: 'rgba(194, 65, 12, 0.5)' },
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  readonly variant?: BadgeVariant;
  readonly value?: string | number;
  readonly unboxed?: boolean;
}

export function Badge({
  variant = 'neutral',
  value,
  unboxed = false,
  children,
  className = '',
  style,
  ...props
}: BadgeProps) {
  const { uiTheme } = useAppSettings();
  const isLight = uiTheme === 'light';

  // If unboxed is requested, render quiet text with high legibility, conforming to zero-pill discipline
  if (unboxed) {
    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] font-mono tracking-tight text-slate-400 light:text-slate-600 ${className}`}
        style={style}
        {...props}
      >
        {children ?? value}
      </span>
    );
  }

  // Rarity Variant
  if (variant === 'rarity') {
    const starCount = typeof value === 'number' ? value : Number(value) || 3;
    const baseTheme = RARITY_THEMES[starCount as keyof typeof RARITY_THEMES] ?? RARITY_THEMES[3];
    const lightOverride = isLight ? (LIGHT_RARITY_COLOR[starCount] ?? LIGHT_RARITY_COLOR[3]) : null;
    const theme = lightOverride ?? baseTheme;
    return (
      <span
        className={`inline-flex items-center gap-1 px-1.5 py-0.2 text-[10px] font-mono font-bold tracking-wider uppercase border rounded-none ${className}`}
        style={{
          color: theme.color,
          borderColor: theme.border,
          backgroundColor: theme.badgeBg,
          ...style,
        }}
        {...props}
      >
        <span>{'★'.repeat(starCount)}</span>
        {children && <span>{children}</span>}
      </span>
    );
  }

  // Class / Profession Variant
  if (variant === 'class') {
    const classKey = String(value ?? '').toLowerCase();
    const color = CLASS_COLOR[classKey] ?? '#94a3b8';
    const label = CLASS_LABEL[classKey] ?? classKey;
    return (
      <span
        className={`inline-flex items-center gap-1 px-1.5 py-0.2 text-[10px] font-bold border-l-2 rounded-none bg-slate-900/80 text-slate-200 border-slate-700/80 light:bg-slate-100 light:text-slate-800 light:border-slate-300 border ${className}`}
        style={{ borderLeftColor: color, ...style }}
        {...props}
      >
        <span>{children ?? label}</span>
      </span>
    );
  }

  // Cost Variant
  if (variant === 'cost') {
    return (
      <span
        className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 text-[11px] font-mono font-black text-amber-300 bg-amber-500/15 border border-amber-500/40 light:text-amber-800 light:bg-amber-100 light:border-amber-400/70 rounded-none ${className}`}
        style={style}
        {...props}
      >
        <span className="text-[9px]">DP</span>
        <span>{value ?? children}</span>
      </span>
    );
  }

  // Ally / Enemy Variant
  if (variant === 'ally') {
    return (
      <span
        className={`inline-flex items-center px-1.5 py-0.2 text-[10px] font-bold text-sky-300 bg-sky-950/60 border border-sky-500/50 light:text-sky-800 light:bg-sky-100 light:border-sky-400/70 rounded-none ${className}`}
        style={style}
        {...props}
      >
        {children ?? value ?? '友方'}
      </span>
    );
  }

  if (variant === 'enemy') {
    return (
      <span
        className={`inline-flex items-center px-1.5 py-0.2 text-[10px] font-bold text-rose-300 bg-rose-950/60 border border-rose-500/50 light:text-rose-800 light:bg-rose-100 light:border-rose-400/70 rounded-none ${className}`}
        style={style}
        {...props}
      >
        {children ?? value ?? '敌方'}
      </span>
    );
  }

  // Default Neutral Tag
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.2 text-[10px] font-mono text-slate-300 bg-[#1c2229] border border-[#3c4750] light:text-slate-700 light:bg-slate-100 light:border-slate-300 rounded-none ${className}`}
      style={style}
      {...props}
    >
      {children ?? value}
    </span>
  );
}
