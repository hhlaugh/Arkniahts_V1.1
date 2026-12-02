import React from 'react';
import { useAppSettings } from '../../data/app-settings';

export type ResourceType = 'dp' | 'sp' | 'atk' | 'def' | 'hp';

export interface ResourceIndicatorProps {
  readonly type: ResourceType;
  readonly current: number;
  readonly max?: number;
  readonly label?: string;
  readonly size?: 'sm' | 'md' | 'lg';
  readonly showIcon?: boolean;
  readonly className?: string;
}

export function ResourceIndicator({
  type,
  current,
  max,
  label,
  size = 'md',
  showIcon = true,
  className = '',
}: ResourceIndicatorProps) {
  const { uiTheme } = useAppSettings();
  const isLight = uiTheme === 'light';

  const config = {
    dp: {
      color: isLight ? '#b45309' : '#e5a52b',
      bgColor: isLight ? 'rgba(217, 119, 6, 0.12)' : 'rgba(229, 165, 43, 0.12)',
      borderColor: isLight ? 'rgba(217, 119, 6, 0.48)' : 'rgba(229, 165, 43, 0.4)',
      label: label ?? 'DP',
      icon: (
        <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
      ),
    },
    sp: {
      color: isLight ? '#0284c7' : '#38bdf8',
      bgColor: isLight ? 'rgba(2, 132, 199, 0.12)' : 'rgba(56, 189, 248, 0.12)',
      borderColor: isLight ? 'rgba(2, 132, 199, 0.45)' : 'rgba(56, 189, 248, 0.4)',
      label: label ?? 'SP',
      icon: (
        <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor">
          <polygon points="12 2 19 8 19 16 12 22 5 16 5 8 12 2" />
        </svg>
      ),
    },
    atk: {
      color: isLight ? '#be123c' : '#fb7185',
      bgColor: isLight ? 'rgba(225, 29, 72, 0.10)' : 'rgba(251, 113, 133, 0.12)',
      borderColor: isLight ? 'rgba(225, 29, 72, 0.42)' : 'rgba(251, 113, 133, 0.4)',
      label: label ?? 'ATK',
      icon: (
        <svg viewBox="0 0 24 24" className="w-full h-full" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M14.5 17.5L3 6V3h3l11.5 11.5" />
          <path d="M13 19l6-6" />
          <path d="M16 16l4 4" />
          <path d="M19 21l2-2" />
        </svg>
      ),
    },
    def: {
      color: isLight ? '#1d4ed8' : '#60a5fa',
      bgColor: isLight ? 'rgba(37, 99, 235, 0.10)' : 'rgba(96, 165, 250, 0.12)',
      borderColor: isLight ? 'rgba(37, 99, 235, 0.42)' : 'rgba(96, 165, 250, 0.4)',
      label: label ?? 'DEF',
      icon: (
        <svg viewBox="0 0 24 24" className="w-full h-full" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      ),
    },
    hp: {
      color: isLight ? '#047857' : '#34d399',
      bgColor: isLight ? 'rgba(5, 150, 105, 0.11)' : 'rgba(52, 211, 153, 0.12)',
      borderColor: isLight ? 'rgba(5, 150, 105, 0.42)' : 'rgba(52, 211, 153, 0.4)',
      label: label ?? 'HP',
      icon: (
        <svg viewBox="0 0 24 24" className="w-full h-full" fill="currentColor">
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        </svg>
      ),
    },
  }[type];

  const sizeClasses = {
    sm: 'text-xs px-1.5 py-0.5 gap-1',
    md: 'text-sm px-2.5 py-1 gap-1.5 font-bold',
    lg: 'text-base px-3.5 py-1.5 gap-2 font-black',
  }[size];

  const iconSizeClasses = {
    sm: 'w-3 h-3',
    md: 'w-4 h-4',
    lg: 'w-5 h-5',
  }[size];

  return (
    <div
      className={`inline-flex items-center font-mono tracking-tight border select-none ${sizeClasses} ${className}`}
      style={{
        color: config.color,
        backgroundColor: config.bgColor,
        borderColor: config.borderColor,
      }}
    >
      {showIcon && <div className={`${iconSizeClasses} shrink-0`}>{config.icon}</div>}
      <span className="text-[10px] font-sans font-semibold tracking-wider uppercase opacity-80">
        {config.label}
      </span>
      <div className="flex items-center gap-0.5 font-bold">
        <span>{current}</span>
        {max !== undefined && (
          <>
            <span className="opacity-50 text-[10px]">/</span>
            <span className="opacity-75">{max}</span>
          </>
        )}
      </div>
    </div>
  );
}
