import React from 'react';
import { CORNER_CUTS } from './tokens';
import { ScenicBannerLayer, type ScenicSceneId } from './ScenicBackdrop';
import titaniumHudSurface from '../../assets/images/titanium_hud_surface_1795070730280.jpg';

export type PanelVariant = 'default' | 'raised' | 'dark' | 'glass';

export interface PanelProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  readonly title?: React.ReactNode;
  readonly codeName?: string;
  readonly actions?: React.ReactNode;
  readonly variant?: PanelVariant;
  readonly cornerCut?: boolean | 'sm' | 'md' | 'lg';
  readonly scanlines?: boolean;
  readonly grid?: boolean;
  readonly headerScene?: ScenicSceneId;
}

export const Panel = React.forwardRef<HTMLDivElement, PanelProps>(
  (
    {
      title,
      codeName,
      actions,
      variant = 'default',
      cornerCut = false,
      scanlines = false,
      grid = false,
      headerScene,
      children,
      className = '',
      style,
      ...props
    },
    ref,
  ) => {
    const variantClasses: Record<PanelVariant, string> = {
      default: 'bg-[#0d1620]/46 backdrop-blur-[12px] border-[#4a555b]/65 text-[#e8e9e6] light:bg-white/46 light:border-[#cbd5e1]/85 light:text-slate-900',
      raised: 'bg-[#0e1722]/48 backdrop-blur-[12px] border-[#5a666e]/75 text-[#e8e9e6] shadow-xl light:bg-white/48 light:border-[#b8c4d4]/85 light:text-slate-900',
      dark: 'bg-[#0a1118]/44 backdrop-blur-[12px] border-[#363f45]/75 text-[#e8e9e6] light:bg-[#f1f5f9]/48 light:border-[#cbd5e1]/85 light:text-slate-900',
      glass: 'bg-[#0a121b]/34 backdrop-blur-[12px] border-sky-400/35 text-[#e8e9e6] light:bg-white/36 light:border-[#cbd5e1]/80 light:text-slate-900',
    };

    let clipPathStyle: string | undefined;
    if (cornerCut === true || cornerCut === 'md') {
      clipPathStyle = CORNER_CUTS.md;
    } else if (cornerCut === 'sm') {
      clipPathStyle = CORNER_CUTS.sm;
    } else if (cornerCut === 'lg') {
      clipPathStyle = CORNER_CUTS.lg;
    }

    const combinedStyle = clipPathStyle
      ? {
          clipPath: clipPathStyle,
          ...style,
        }
      : style;

    return (
      <div
        ref={ref}
        className={`holo-panel relative flex flex-col border rounded-sm overflow-hidden ${variantClasses[variant]} ${className}`}
        style={combinedStyle}
        {...props}
      >
        {/* 顶部极简工业基准线 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-[#e5a52b]/70 via-slate-400/25 to-transparent light:from-[#d97706]/85 light:via-sky-500/30 z-20"
        />
        {/* 四角精密极简定位线标 */}
        <span aria-hidden="true" className="pointer-events-none absolute top-[3px] left-[3px] w-1.5 h-1.5 border-t border-l border-slate-400/50 light:border-slate-400 z-20" />
        <span aria-hidden="true" className="pointer-events-none absolute top-[3px] right-[3px] w-1.5 h-1.5 border-t border-r border-slate-500/40 light:border-slate-400/70 z-20" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-[3px] left-[3px] w-1.5 h-1.5 border-b border-l border-slate-500/40 light:border-slate-400/70 z-20" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-[3px] right-[3px] w-1.5 h-1.5 border-b border-r border-[#e5a52b]/55 light:border-[#d97706]/70 z-20" />
        {/* 哑光拉丝合金暗纹底衬 */}
        <img
          src={titaniumHudSurface}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-[0.06] light:opacity-[0.03] light:invert z-0"
        />

        {/* Subtle Scanlines Texture */}
        {scanlines && (
          <div
            className="prts-scanlines absolute inset-0 opacity-5 light:opacity-[0.03] pointer-events-none z-0"
            style={{
              backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.1) 2px, rgba(255,255,255,0.1) 4px)',
            }}
          />
        )}

        {/* Subtle Grid Pattern */}
        {grid && (
          <div
            className="prts-grid absolute inset-0 opacity-5 light:opacity-[0.06] pointer-events-none z-0"
            style={{
              backgroundImage: `
                linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px),
                linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)
              `,
              backgroundSize: '24px 24px',
            }}
          />
        )}

        {/* Optional Tactical Header */}
        {(title || codeName || actions) && (
          <div className="relative z-10 flex items-center justify-between px-3.5 py-2 border-b border-[#363f45]/75 bg-[#0d141d]/42 light:border-[#dbe3ed]/85 light:bg-white/46 select-none overflow-hidden">
            {headerScene && (
              <ScenicBannerLayer scene={headerScene} fade="right" translucent opacityClassName="opacity-26" />
            )}
            <div className="relative z-10 flex items-center gap-2 overflow-hidden">
              <span className="w-1.5 h-3.5 bg-[#e5a52b] light:bg-[#d97706] rounded-none shrink-0" />
              {title && <span className="font-bold text-xs tracking-wider text-slate-100 light:text-slate-900 uppercase truncate">{title}</span>}
              {codeName && (
                <span className="text-[10px] font-mono text-slate-400 light:text-slate-500 tracking-widest uppercase shrink-0">
                  · {codeName}
                </span>
              )}
            </div>
            {actions && <div className="relative z-10 flex items-center gap-1.5 shrink-0">{actions}</div>}
          </div>
        )}

        {/* Content Body */}
        <div className="relative z-10 flex-1 min-h-0 flex flex-col">{children}</div>
      </div>
    );
  },
);

Panel.displayName = 'Panel';
