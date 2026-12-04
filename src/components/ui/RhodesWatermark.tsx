import React from 'react';
import { useAppSettings } from '../../data/app-settings';

interface RhodesWatermarkBackdropProps {
  readonly standalone?: boolean;
}

/**
 * 罗德岛 & PRTS 官方纹章平铺暗纹背景层：
 * - 作为独立背景选项使用时具备更清晰的阵列纹理与终端底光；
 * - 同时适配暗夜终端与白昼工业两种模式。
 */
export function RhodesWatermarkBackdrop({ standalone = false }: RhodesWatermarkBackdropProps) {
  const { uiTheme } = useAppSettings();
  const isLight = uiTheme === 'light';

  const tileOpacity = standalone
    ? isLight
      ? 'opacity-[0.12]'
      : 'opacity-[0.16]'
    : isLight
      ? 'opacity-[0.042]'
      : 'opacity-[0.075]';

  const mainLogoOpacity = standalone
    ? isLight
      ? 'opacity-[0.14]'
      : 'opacity-[0.26]'
    : isLight
      ? 'opacity-[0.065]'
      : 'opacity-[0.16]';

  const diamondOpacity = standalone
    ? isLight
      ? 'opacity-[0.12]'
      : 'opacity-[0.22]'
    : isLight
      ? 'opacity-[0.055]'
      : 'opacity-[0.11]';

  return (
    <div
      data-testid="rhodes-watermark"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0"
      style={
        standalone
          ? {
              background: isLight
                ? 'radial-gradient(ellipse 80% 70% at 35% 40%, rgba(2,132,199,0.08) 0%, rgba(226,232,240,0.45) 58%, #e2e8f0 100%)'
                : 'radial-gradient(ellipse 80% 70% at 35% 40%, rgba(56,189,248,0.12) 0%, rgba(15,23,34,0.85) 58%, #090d12 100%)',
            }
          : undefined
      }
    >
      {/* 平铺斜向真实罗德岛徽章暗纹 */}
      <div
        className={`absolute -inset-28 -rotate-12 ${tileOpacity}`}
        style={{
          backgroundImage: isLight
            ? "url('./assets/arknights/logos/rhodes_island_dark.png')"
            : "url('./assets/arknights/logos/rhodes_island_light.png')",
          backgroundRepeat: 'repeat',
          backgroundSize: standalone ? '132px 132px' : '148px 148px',
        }}
      />

      {/* 左上与右下大型官方主纹章水印 */}
      <img
        src="./assets/arknights/logos/rhodes_island_dark.png"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className={`absolute -left-16 -top-16 w-[300px] h-[300px] sm:w-[420px] sm:h-[420px] object-contain -rotate-12 ${mainLogoOpacity}`}
      />
      <img
        src="./assets/arknights/logos/prts_diamond.png"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className={`absolute -right-14 -bottom-16 w-[320px] h-[320px] sm:w-[460px] sm:h-[460px] object-contain rotate-6 ${diamondOpacity}`}
        style={isLight ? { filter: 'invert(1) contrast(1.1)' } : undefined}
      />
    </div>
  );
}
