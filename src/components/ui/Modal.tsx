import React, { useEffect } from 'react';
import { Button } from './Button';
import { CORNER_CUTS } from './tokens';
import { ScenicBannerLayer, type ScenicSceneId } from './ScenicBackdrop';

export interface ModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly title: React.ReactNode;
  readonly codeName?: string;
  readonly headerScene?: ScenicSceneId;
  readonly children: React.ReactNode;
  readonly footer?: React.ReactNode;
  readonly size?: 'sm' | 'md' | 'lg' | 'xl';
}

export function Modal({
  isOpen,
  onClose,
  title,
  codeName = 'SYS.DIALOG',
  headerScene = 'rhodes-bridge',
  children,
  footer,
  size = 'md',
}: ModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sizeClasses = {
    sm: 'max-w-sm',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  }[size];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/75 light:bg-slate-900/35 backdrop-blur-sm animate-fade-in">
      {/* Backdrop close capture */}
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      {/* Modal Dialog Window */}
      <div
        className={`relative w-full ${sizeClasses} max-h-[calc(100dvh-1.25rem)] sm:max-h-[90dvh] bg-[#1e2329]/88 backdrop-blur-md border border-[#4a555e] text-[#e8e9e6] shadow-[0_20px_50px_rgba(0,0,0,0.8)] light:bg-white/88 light:border-[#cbd5e1] light:text-slate-900 light:shadow-[0_22px_50px_rgba(15,23,42,0.18)] z-10 flex flex-col overflow-hidden`}
        style={{ clipPath: CORNER_CUTS.md }}
        role="dialog"
        aria-modal="true"
      >
        {/* Subtle scanline background */}
        <div
          className="prts-scanlines absolute inset-0 opacity-5 light:opacity-[0.025] pointer-events-none"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(148,163,184,0.18) 2px, rgba(148,163,184,0.18) 4px)',
          }}
        />

        {/* Modal Header */}
        <div className="relative z-10 flex items-center justify-between px-3.5 sm:px-4 py-2.5 sm:py-3 bg-[#171a1d]/82 border-b border-[#363f45] light:bg-[#f8fafc]/85 light:border-[#dbe3ed] shrink-0 overflow-hidden">
          <ScenicBannerLayer scene={headerScene} fade="right" opacityClassName="opacity-38" />
          <div className="relative z-10 flex items-center gap-2 min-w-0">
            <span className="w-1.5 h-4 bg-[#e5a52b] light:bg-[#d97706] shrink-0" />
            <h3 className="font-bold text-sm tracking-wider text-slate-100 light:text-slate-900 uppercase truncate">{title}</h3>
            {codeName && (
              <span className="text-[10px] font-mono text-slate-400 light:text-slate-500 tracking-widest uppercase shrink-0 hidden sm:inline">
                · {codeName}
              </span>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="relative z-10 text-slate-400 hover:text-white light:text-slate-500 light:hover:text-slate-900 px-2 py-0.5 text-xs shrink-0"
            aria-label="关闭"
          >
            ✕
          </Button>
        </div>

        {/* Modal Body */}
        <div className="tactical-scrollbar relative z-10 flex-1 min-h-0 p-3.5 sm:p-5 overflow-y-auto overscroll-contain text-xs leading-relaxed text-slate-300 light:text-slate-700">
          {children}
        </div>

        {/* Optional Footer */}
        {footer && (
          <div className="relative z-10 flex flex-wrap items-center justify-end gap-2 px-3.5 sm:px-4 py-2.5 sm:py-3 bg-[#171a1d]/80 border-t border-[#363f45] light:bg-[#f8fafc]/84 light:border-[#dbe3ed] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
