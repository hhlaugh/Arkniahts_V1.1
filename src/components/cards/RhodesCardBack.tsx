import React, { useState } from 'react';
import rhodesCardBackArt from '../../assets/images/rhodes_card_back_1796195662342.jpg';

export type CardBackAura = 'none' | 'standard' | 'gold' | 'rainbow';

export const CARD_OCTAGON_CLIP_MD =
  'polygon(10px 0, calc(100% - 10px) 0, 100% 10px, 100% calc(100% - 10px), calc(100% - 10px) 100%, 10px 100%, 0 calc(100% - 10px), 0 10px)';

export const CARD_OCTAGON_CLIP_SM =
  'polygon(6px 0, calc(100% - 6px) 0, 100% 6px, 100% calc(100% - 6px), calc(100% - 6px) 100%, 6px 100%, 0 calc(100% - 6px), 0 6px)';

export interface RhodesCardBackProps {
  readonly aura?: CardBackAura;
  readonly charging?: boolean;
  readonly interactive?: boolean;
  readonly label?: string;
  readonly className?: string;
  readonly onClick?: () => void;
}

/**
 * 罗德岛近未来工业风卡背组件：
 * 直接呈现 AIGC 生成的深色西洋棋全息卡背艺术资产，与正面卡框共用对称八角切角工业轮廓。
 */
export function RhodesCardBack({
  aura = 'none',
  charging = false,
  interactive = false,
  label = '点击翻开卡背',
  className = '',
  onClick,
}: RhodesCardBackProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const auraFrameCls =
    aura === 'rainbow'
      ? 'ring-2 ring-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.72),0_0_40px_rgba(56,189,248,0.48)]'
      : aura === 'gold'
        ? 'ring-2 ring-amber-400/90 shadow-[0_0_18px_rgba(245,158,11,0.58)]'
        : aura === 'standard'
          ? 'ring-1 ring-sky-400/80 shadow-[0_0_12px_rgba(56,189,248,0.38)]'
          : 'ring-1 ring-[#3a4654] light:ring-slate-400/75 shadow-lg light:shadow-[0_10px_24px_rgba(15,23,42,0.18)]';

  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      {...(onClick ? { type: 'button' as const, onClick, 'aria-label': label } : {})}
      data-testid="rhodes-card-back"
      className={`group relative w-full h-full overflow-hidden bg-[#0c1016] select-none transition-transform duration-200 ${
        interactive ? 'cursor-pointer hover:-translate-y-0.5 active:scale-[0.985]' : ''
      } ${auraFrameCls} ${className}`}
      style={{
        clipPath: CARD_OCTAGON_CLIP_MD,
      }}
    >
      {!imgFailed ? (
        <img
          src={rhodesCardBackArt}
          alt="罗德岛战术卡背"
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-center block"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-[#131820] via-[#0b0e14] to-[#131820] text-slate-300">
          <svg viewBox="0 0 64 96" className="w-12 h-16 opacity-80" fill="none" aria-hidden="true">
            <polygon points="32,12 42,24 37,56 48,74 16,74 27,56 22,24" stroke="#cbd5e1" strokeWidth="2" fill="rgba(229,165,43,0.12)" />
            <circle cx="32" cy="10" r="3.5" fill="#e5a52b" />
          </svg>
          <span className="mt-1 text-[9px] font-mono tracking-widest text-slate-400">RHODES ISLAND</span>
        </div>
      )}

      {/* 蓄力光晕与全息扫光（仅合成属性，不遮挡卡背主体棋子花纹） */}
      {charging && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 ${
            aura === 'rainbow'
              ? 'gacha-charge-rainbow'
              : aura === 'gold'
                ? 'gacha-charge-gold'
                : 'gacha-charge-standard'
          }`}
        />
      )}

      {/* 悬浮轻提示角标 */}
      {interactive && !charging && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-black/80 border border-slate-400/45 text-[9px] font-mono tracking-wider text-slate-100 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap"
        >
          点击翻开
        </span>
      )}
    </Tag>
  );
}
