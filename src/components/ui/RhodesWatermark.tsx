import React from 'react';
import { useAppSettings } from '../../data/app-settings';

/**
 * 主界面全屏罗德岛 & PRTS 官方纹章暗纹背景层：
 * - 暗夜模式采用亮纹章斜向平铺；白昼工业模式切换为压印灰黑纹章，维持低扰动工程制图质感。
 */
export function RhodesWatermarkBackdrop() {
  const { uiTheme } = useAppSettings();
  const isLight = uiTheme === 'light';

  return (
    <div
      data-testid="rhodes-watermark"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0"
    >
      {/* 平铺斜向真实罗德岛徽章暗纹 */}
      <div
        className={`absolute -inset-28 -rotate-12 ${isLight ? 'opacity-[0.042]' : 'opacity-[0.075]'}`}
        style={{
          backgroundImage: isLight
            ? "url('./assets/arknights/logos/rhodes_island_dark.png')"
            : "url('./assets/arknights/logos/rhodes_island_light.png')",
          backgroundRepeat: 'repeat',
          backgroundSize: '148px 148px',
        }}
      />

      {/* 左上与右下大型官方主纹章水印 */}
      <img
        src="./assets/arknights/logos/rhodes_island_dark.png"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className={`absolute -left-16 -top-16 w-[300px] h-[300px] sm:w-[420px] sm:h-[420px] object-contain -rotate-12 ${
          isLight ? 'opacity-[0.065]' : 'opacity-[0.16]'
        }`}
      />
      <img
        src="./assets/arknights/logos/prts_diamond.png"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className={`absolute -right-14 -bottom-16 w-[320px] h-[320px] sm:w-[460px] sm:h-[460px] object-contain rotate-6 ${
          isLight ? 'opacity-[0.055]' : 'opacity-[0.11]'
        }`}
        style={isLight ? { filter: 'invert(1) contrast(1.1)' } : undefined}
      />
    </div>
  );
}
