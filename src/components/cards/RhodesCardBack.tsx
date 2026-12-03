import React, { useState } from 'react';
import rhodesCardBackArt from '../../assets/images/rhodes_card_back_1796257215323.jpg';

export type CardBackAura = 'none' | 'standard' | 'gold' | 'rainbow';

export const CARD_OCTAGON_CLIP_MD =
  'polygon(10px 0, calc(100% - 10px) 0, 100% 10px, 100% calc(100% - 10px), calc(100% - 10px) 100%, 10px 100%, 0 calc(100% - 10px), 0 10px)';

export const CARD_OCTAGON_CLIP_SM =
  'polygon(6px 0, calc(100% - 6px) 0, 100% 6px, 100% calc(100% - 6px), calc(100% - 6px) 100%, 6px 100%, 0 calc(100% - 6px), 0 6px)';

export interface RhodesCardBackProps {
  readonly aura?: CardBackAura;
  readonly rarityLeak?: number;
  readonly charging?: boolean;
  readonly interactive?: boolean;
  readonly label?: string;
  readonly className?: string;
  readonly onClick?: () => void;
}

/**
 * 罗德岛近未来工业风卡背组件：
 * - 展示 AIGC 生成的深色罗德岛制药徽记 + 电子故障风格卡背艺术资产
 * - 支持炉石传说式「翻开前背面边缘漏光」按稀有度透出光晕（4★ 紫 / 5★ 金 / 6★ 炽金传说）
 */
export function RhodesCardBack({
  aura = 'none',
  rarityLeak,
  charging = false,
  interactive = false,
  label = '点击翻开卡背',
  className = '',
  onClick,
}: RhodesCardBackProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const leakLevel =
    rarityLeak && rarityLeak >= 6
      ? 6
      : rarityLeak === 5
        ? 5
        : rarityLeak === 4
          ? 4
          : rarityLeak && rarityLeak >= 1
            ? 3
            : 0;

  const auraFrameCls =
    aura === 'rainbow'
      ? 'ring-2 ring-amber-300 shadow-[0_0_26px_rgba(251,191,36,0.85),0_0_46px_rgba(249,115,22,0.55)]'
      : aura === 'gold'
        ? 'ring-2 ring-amber-400/95 shadow-[0_0_20px_rgba(245,158,11,0.65)]'
        : aura === 'standard'
          ? 'ring-1 ring-sky-400/80 shadow-[0_0_12px_rgba(56,189,248,0.38)]'
          : leakLevel === 6
            ? 'ring-1 ring-amber-400/90 shadow-[0_0_20px_rgba(249,115,22,0.68)]'
            : leakLevel === 5
              ? 'ring-1 ring-amber-400/75 shadow-[0_0_14px_rgba(234,179,8,0.5)]'
              : leakLevel === 4
                ? 'ring-1 ring-purple-400/70 shadow-[0_0_12px_rgba(168,85,247,0.42)]'
                : 'ring-1 ring-[#3a4654] light:ring-slate-400/75 shadow-lg light:shadow-[0_10px_24px_rgba(15,23,42,0.18)]';

  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      {...(onClick ? { type: 'button' as const, onClick, 'aria-label': label } : {})}
      data-testid="rhodes-card-back"
      data-rarity-leak={leakLevel > 0 ? String(leakLevel) : undefined}
      className={`group relative w-full h-full overflow-visible bg-transparent select-none transition-transform duration-200 ${
        interactive ? 'cursor-pointer hover:-translate-y-1 active:scale-[0.985]' : ''
      } ${className}`}
    >
      {/* 炉石传说式背面边缘漏光：位于裁切卡背正后方，翻开前透出平滑递增的稀有度边缘辉光，悬停进一步放大 */}
      {leakLevel > 0 && (
        <div
          aria-hidden="true"
          data-testid="card-back-rarity-leak"
          className={`pointer-events-none absolute z-0 transition-all duration-200 ${
            leakLevel >= 6
              ? '-inset-3 gacha-leak-under-6 opacity-95 group-hover:opacity-100 group-hover:scale-[1.06]'
              : leakLevel === 5
                ? '-inset-2 gacha-leak-under-5 opacity-80 group-hover:opacity-100 group-hover:scale-[1.05]'
                : leakLevel === 4
                  ? '-inset-1.5 gacha-leak-under-4 opacity-65 group-hover:opacity-95 group-hover:scale-[1.04]'
                  : '-inset-1 gacha-leak-under-3 opacity-35 group-hover:opacity-65'
          }`}
        />
      )}

      {/* 卡背主体八角工业框体 */}
      <div
        className={`relative z-10 w-full h-full overflow-hidden bg-[#0c1016] ${auraFrameCls}`}
        style={{
          clipPath: CARD_OCTAGON_CLIP_MD,
        }}
      >
        {!imgFailed ? (
          <img
            src={rhodesCardBackArt}
            alt="罗德岛制药故障风战术卡背"
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center block"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-[#131820] via-[#0b0e14] to-[#131820] text-slate-300">
            <svg viewBox="0 0 80 96" className="w-14 h-16 opacity-85" fill="none" aria-hidden="true">
              <polygon points="40,12 72,74 8,74" stroke="#e2e8f0" strokeWidth="2.2" fill="rgba(15,23,42,0.72)" />
              <path d="M31 36h4v4h3v-4h4v4h3v-4h4v10l-3 3v18h-12V49l-3-3V36z" fill="#f8fafc" />
              <line x1="18" y1="42" x2="32" y2="42" stroke="#38bdf8" strokeWidth="1.2" strokeOpacity="0.7" />
              <line x1="49" y1="56" x2="66" y2="56" stroke="#f59e0b" strokeWidth="1.2" strokeOpacity="0.75" />
            </svg>
            <span className="mt-1 text-[9px] font-mono tracking-widest text-slate-300">RHODES ISLAND</span>
          </div>
        )}

        {/* 卡背内缘倒角透光：让八角金属斜边也被背后漏出的稀有度光线照亮 */}
        {leakLevel >= 4 && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 transition-opacity duration-200 ${
              leakLevel >= 6
                ? 'gacha-leak-rim-6 opacity-85 group-hover:opacity-100'
                : leakLevel === 5
                  ? 'gacha-leak-rim-5 opacity-75 group-hover:opacity-100'
                  : 'gacha-leak-rim-4 opacity-60 group-hover:opacity-90'
            }`}
          />
        )}

        {/* 蓄力光晕与全息扫光（仅合成属性，不遮挡卡背主体徽记） */}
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
            className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-black/85 border border-slate-400/45 text-[9px] font-mono tracking-wider text-slate-100 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap"
          >
            点击翻开
          </span>
        )}
      </div>
    </Tag>
  );
}
