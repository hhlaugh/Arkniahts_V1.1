import React from 'react';
import {
  SCENIC_SCENE_IDS,
  useAppSettings,
  type BackgroundPresetId,
  type ScenicSceneId,
} from '../../data/app-settings';
import { RhodesWatermarkBackdrop } from './RhodesWatermark';

export type { BackgroundPresetId, ScenicSceneId };

export type ScenicFadeDirection = 'left' | 'right' | 'top' | 'diagonal-tr' | 'radial';

export interface ScenicSceneMeta {
  readonly src: string;
  readonly label: string;
  readonly region: string;
  readonly kind?: 'photo' | 'watermark';
  readonly defaultFilter?: string;
  readonly lightFilter?: string;
}

export const SCENIC_SCENES: Record<ScenicSceneId, ScenicSceneMeta> = {
  'rhodes-watermark': {
    src: './assets/arknights/logos/rhodes_island_dark.png',
    label: '罗德岛 PRTS 纹章暗纹',
    region: 'PRTS 终端',
    kind: 'watermark',
  },
  'rhodes-exterior': {
    src: './assets/arknights/backgrounds/bg_rhodes_exterior.png',
    label: '罗德岛舰体晨景',
    region: '罗德岛',
    defaultFilter: 'brightness(0.92) contrast(1.06)',
    lightFilter: 'brightness(1.04) contrast(0.96) saturate(0.88)',
  },
  'rhodes-bridge': {
    src: './assets/arknights/backgrounds/bg_rhodes_bridge.png',
    label: '罗德岛舰桥走廊',
    region: '罗德岛',
    defaultFilter: 'brightness(0.88) contrast(1.06)',
    lightFilter: 'brightness(1.06) contrast(0.96) saturate(0.86)',
  },
  'rhodes-command': {
    src: './assets/arknights/backgrounds/bg_rhodes_command.png',
    label: '罗德岛指挥中枢',
    region: '罗德岛',
    defaultFilter: 'brightness(0.94) contrast(1.08)',
    lightFilter: 'brightness(1.06) contrast(0.94) saturate(0.86)',
  },
  'terra-landscape': {
    src: './assets/arknights/backgrounds/bg_terra_landscape.png',
    label: '泰拉山岳水墨远景',
    region: '泰拉荒原',
    defaultFilter: 'brightness(0.66) contrast(1.1) saturate(0.88)',
    lightFilter: 'brightness(1.08) contrast(0.92) saturate(0.8)',
  },
  'lungmen-night': {
    src: './assets/arknights/backgrounds/bg_lungmen_night.png',
    label: '龙门不夜城天际线',
    region: '龙门',
    defaultFilter: 'brightness(0.9) contrast(1.08)',
    lightFilter: 'brightness(1.04) contrast(0.94) saturate(0.86)',
  },
  snowfield: {
    src: './assets/arknights/backgrounds/bg_snowfield.png',
    label: '极地雪原前哨风光',
    region: '谢拉格',
    defaultFilter: 'brightness(0.76) contrast(1.08) saturate(0.92)',
    lightFilter: 'brightness(1.06) contrast(0.94) saturate(0.86)',
  },
  'victoria-street': {
    src: './assets/arknights/backgrounds/bg_victoria_street.png',
    label: '维多利亚伦蒂尼姆街景',
    region: '维多利亚',
    defaultFilter: 'brightness(0.88) contrast(1.06)',
    lightFilter: 'brightness(1.04) contrast(0.95) saturate(0.88)',
  },
  'laterano-cathedral': {
    src: './assets/arknights/backgrounds/bg_laterano_cathedral.png',
    label: '拉特兰圣堂广场',
    region: '拉特兰',
    defaultFilter: 'brightness(0.9) contrast(1.06)',
    lightFilter: 'brightness(1.04) contrast(0.95) saturate(0.88)',
  },
  'yan-mountain-city': {
    src: './assets/arknights/backgrounds/bg_yan_mountain_city.png',
    label: '炎国山水城郭',
    region: '炎国',
    defaultFilter: 'brightness(0.88) contrast(1.06)',
    lightFilter: 'brightness(1.04) contrast(0.95) saturate(0.88)',
  },
  'rhinelab-corridor': {
    src: './assets/arknights/backgrounds/bg_rhinelab_corridor.png',
    label: '莱茵生命实验长廊',
    region: '哥伦比亚',
    defaultFilter: 'brightness(0.9) contrast(1.08)',
    lightFilter: 'brightness(1.04) contrast(0.95) saturate(0.88)',
  },
  'siesta-coast': {
    src: './assets/arknights/backgrounds/bg_siesta_coast.png',
    label: '汐斯塔海滨度假海岸',
    region: '汐斯塔',
    defaultFilter: 'brightness(0.9) contrast(1.06)',
    lightFilter: 'brightness(1.04) contrast(0.95) saturate(0.9)',
  },
};

export const SCENIC_SCENE_OPTIONS: readonly {
  readonly id: ScenicSceneId;
  readonly src: string;
  readonly label: string;
  readonly region: string;
  readonly kind: 'photo' | 'watermark';
}[] = SCENIC_SCENE_IDS.map((id) => ({
  id,
  src: SCENIC_SCENES[id].src,
  label: SCENIC_SCENES[id].label,
  region: SCENIC_SCENES[id].region,
  kind: SCENIC_SCENES[id].kind ?? 'photo',
}));

function getFadeMask(fade: ScenicFadeDirection): string {
  switch (fade) {
    case 'right':
      return 'linear-gradient(96deg, rgba(0,0,0,0.12) 6%, rgba(0,0,0,0.5) 42%, rgba(0,0,0,0.94) 76%, rgba(0,0,0,1) 100%)';
    case 'left':
      return 'linear-gradient(264deg, rgba(0,0,0,0.12) 6%, rgba(0,0,0,0.5) 42%, rgba(0,0,0,0.94) 76%, rgba(0,0,0,1) 100%)';
    case 'top':
      return 'linear-gradient(180deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0.74) 46%, rgba(0,0,0,0.22) 84%, rgba(0,0,0,0.06) 100%)';
    case 'diagonal-tr':
      return 'linear-gradient(218deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0.78) 44%, rgba(0,0,0,0.28) 78%, rgba(0,0,0,0.1) 100%)';
    case 'radial':
    default:
      return 'radial-gradient(ellipse at 65% 32%, rgba(0,0,0,0.98) 0%, rgba(0,0,0,0.6) 56%, rgba(0,0,0,0.14) 100%)';
  }
}

function getOverlayScrim(fade: ScenicFadeDirection, baseColor: string, tint?: string): string {
  const accentLayer = tint ? `${tint}, ` : '';
  switch (fade) {
    case 'right':
      return `${accentLayer}linear-gradient(96deg, ${baseColor}db 0%, ${baseColor}a8 38%, ${baseColor}4d 74%, ${baseColor}6e 100%), linear-gradient(180deg, ${baseColor}2e 0%, transparent 45%, ${baseColor}bd 100%)`;
    case 'left':
      return `${accentLayer}linear-gradient(264deg, ${baseColor}db 0%, ${baseColor}a8 38%, ${baseColor}4d 74%, ${baseColor}6e 100%), linear-gradient(180deg, ${baseColor}2e 0%, transparent 45%, ${baseColor}bd 100%)`;
    case 'top':
      return `${accentLayer}linear-gradient(180deg, ${baseColor}33 0%, ${baseColor}70 48%, ${baseColor}cc 88%, ${baseColor}e0 100%)`;
    case 'diagonal-tr':
      return `${accentLayer}linear-gradient(38deg, ${baseColor}db 12%, ${baseColor}a3 48%, ${baseColor}38 86%, ${baseColor}52 100%)`;
    case 'radial':
    default:
      return `${accentLayer}radial-gradient(circle at 60% 35%, ${baseColor}2e 0%, ${baseColor}9c 68%, ${baseColor}db 100%)`;
  }
}

export function resolveScenicSceneId(
  scene: ScenicSceneId,
  backgroundPreset: BackgroundPresetId = 'auto',
  respectPreset = true,
): ScenicSceneId {
  return respectPreset && backgroundPreset !== 'auto' && backgroundPreset in SCENIC_SCENES
    ? backgroundPreset
    : scene;
}

interface ScenicBackdropProps {
  readonly scene: ScenicSceneId;
  readonly fade?: ScenicFadeDirection;
  readonly fixed?: boolean;
  readonly fullBleed?: boolean;
  readonly opacityClassName?: string;
  readonly baseColor?: string;
  readonly tint?: string;
  readonly respectPreset?: boolean;
  readonly presetOverride?: BackgroundPresetId;
  readonly className?: string;
}

/**
 * 半边淡出 / 全景全息透视官方风景背景层：
 * 支持罗德岛 PRTS 平铺暗纹与 11 张官方风景原画并列切换，同时适配暗夜终端与白昼工业两套视觉系统。
 */
export function ScenicBackdrop({
  scene,
  fade = 'diagonal-tr',
  fixed = false,
  fullBleed = false,
  opacityClassName = 'opacity-[0.52]',
  baseColor = '#12161b',
  tint,
  respectPreset = true,
  presetOverride,
  className = '',
}: ScenicBackdropProps) {
  const { uiTheme, backgroundPreset } = useAppSettings();
  const isLight = uiTheme === 'light';
  const activeScene = resolveScenicSceneId(
    scene,
    presetOverride ?? backgroundPreset,
    respectPreset,
  );
  const meta = SCENIC_SCENES[activeScene] ?? SCENIC_SCENES[scene];

  if (activeScene === 'rhodes-watermark' || meta.kind === 'watermark') {
    return (
      <div
        data-testid="scenic-backdrop"
        data-scene={activeScene}
        aria-hidden="true"
        className={`pointer-events-none ${fixed ? 'fixed' : 'absolute'} inset-0 overflow-hidden z-0 select-none ${className}`}
      >
        <RhodesWatermarkBackdrop standalone />
        {tint && !isLight && (
          <div className="absolute inset-0" style={{ background: tint }} />
        )}
      </div>
    );
  }

  const maskImage = fullBleed ? undefined : getFadeMask(fade);
  const effectiveBaseColor = isLight ? '#eef2f6' : baseColor;
  const effectiveTint = isLight ? undefined : tint;
  const scrimBackground = fullBleed
    ? isLight
      ? 'radial-gradient(ellipse at 52% 42%, rgba(238,242,246,0.12) 0%, rgba(238,242,246,0.34) 72%, rgba(238,242,246,0.52) 100%)'
      : `${effectiveTint ? `${effectiveTint}, ` : ''}radial-gradient(ellipse at 52% 42%, rgba(11,16,23,0.14) 0%, rgba(11,16,23,0.38) 74%, rgba(10,14,20,0.62) 100%)`
    : getOverlayScrim(fade, effectiveBaseColor, effectiveTint);

  return (
    <div
      data-testid="scenic-backdrop"
      data-scene={activeScene}
      aria-hidden="true"
      className={`pointer-events-none ${fixed ? 'fixed' : 'absolute'} inset-0 overflow-hidden z-0 select-none ${className}`}
    >
      <img
        src={meta.src}
        alt=""
        referrerPolicy="no-referrer"
        className={`w-full h-full object-cover scale-[1.03] transition-opacity duration-500 ${
          fullBleed
            ? isLight
              ? 'opacity-[0.62]'
              : opacityClassName
            : isLight
              ? 'opacity-[0.38]'
              : opacityClassName
        }`}
        style={{
          filter: isLight ? meta.lightFilter : meta.defaultFilter,
          maskImage,
          WebkitMaskImage: maskImage,
        }}
      />
      <div
        className="absolute inset-0"
        style={{ background: scrimBackground }}
      />
    </div>
  );
}

interface ScenicBannerLayerProps {
  readonly scene: ScenicSceneId;
  readonly fade?: ScenicFadeDirection;
  readonly opacityClassName?: string;
  readonly tint?: string;
  readonly translucent?: boolean;
  readonly className?: string;
}

/**
 * 面板内部（Hero 区 / 页眉区）专用的半淡出官方风景层：
 * 让左侧文字区域保持高对比底板，右侧自然透出官方风景；开启 translucent 时保持通透以显露全屏背景。
 */
export function ScenicBannerLayer({
  scene,
  fade = 'right',
  opacityClassName = 'opacity-48',
  tint = 'radial-gradient(circle at 78% 42%, rgba(56,189,248,0.14) 0%, transparent 62%)',
  translucent = false,
  className = '',
}: ScenicBannerLayerProps) {
  const { uiTheme } = useAppSettings();
  const isLight = uiTheme === 'light';
  const meta = SCENIC_SCENES[scene];
  const maskImage = getFadeMask(fade);
  const scrimBackground = translucent
    ? isLight
      ? 'linear-gradient(96deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.08) 56%, transparent 100%)'
      : `${tint}, linear-gradient(96deg, rgba(10,16,24,0.34) 0%, rgba(10,16,24,0.12) 56%, transparent 100%)`
    : getOverlayScrim(
        fade,
        isLight ? '#ffffff' : '#131820',
        isLight ? 'radial-gradient(circle at 78% 42%, rgba(2,132,199,0.08) 0%, transparent 62%)' : tint,
      );

  return (
    <div
      data-testid="scenic-banner-layer"
      data-scene={scene}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none z-0 ${className}`}
    >
      <img
        src={meta.src}
        alt=""
        referrerPolicy="no-referrer"
        className={`w-full h-full object-cover ${
          translucent
            ? isLight
              ? 'opacity-[0.16]'
              : opacityClassName
            : isLight
              ? 'opacity-[0.28]'
              : opacityClassName
        }`}
        style={{
          filter: isLight ? meta.lightFilter : meta.defaultFilter,
          maskImage,
          WebkitMaskImage: maskImage,
        }}
      />
      <div
        className="absolute inset-0"
        style={{ background: scrimBackground }}
      />
    </div>
  );
}
