import React from 'react';
import { CORNER_CUTS } from '../ui/tokens';
import { getPixelAvatar, type AvatarTone } from './pixelAvatars';

export type PixelAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<PixelAvatarSize, string> = {
  xs: 'w-5 h-5 p-[1px]',
  sm: 'w-7 h-7 p-[2px]',
  md: 'w-9 h-9 p-[2px]',
  lg: 'w-14 h-14 p-1',
  xl: 'w-20 h-20 p-1.5',
};

const TONE_BORDER: Record<AvatarTone | 'neutral', string> = {
  cyan: 'border-sky-400/70 shadow-[0_0_12px_rgba(56,189,248,0.16)]',
  amber: 'border-[#e5a52b]/75 shadow-[0_0_12px_rgba(229,165,43,0.16)]',
  emerald: 'border-emerald-400/70 shadow-[0_0_12px_rgba(52,211,153,0.16)]',
  rose: 'border-rose-400/75 shadow-[0_0_12px_rgba(244,63,94,0.18)]',
  violet: 'border-violet-400/75 shadow-[0_0_12px_rgba(167,139,250,0.18)]',
  neutral: 'border-[#4a5766]',
};

interface PixelAvatarProps {
  readonly avatarId?: string | null;
  readonly size?: PixelAvatarSize;
  readonly tone?: AvatarTone | 'neutral';
  readonly className?: string;
}

export function PixelAvatar({
  avatarId,
  size = 'md',
  tone,
  className = '',
}: PixelAvatarProps) {
  const avatar = getPixelAvatar(avatarId);
  const resolvedTone = tone ?? avatar.tone;

  return (
    <span
      data-testid="pixel-avatar"
      data-avatar-id={avatar.id}
      title={`${avatar.name} (${avatar.code})`}
      className={`relative inline-flex items-center justify-center shrink-0 border overflow-hidden select-none ${SIZE_CLASSES[size]} ${TONE_BORDER[resolvedTone]} ${className}`}
      style={{
        backgroundColor: avatar.bgHex,
        clipPath: size === 'xs' || size === 'sm' ? CORNER_CUTS.sm : CORNER_CUTS.md,
      }}
    >
      {/* 微弱扫描线底纹，衬托卫戍协议全息表情终端质感 */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(56,189,248,0.14) 2px, rgba(56,189,248,0.14) 3px)',
        }}
      />
      <img
        src={avatar.imageSrc}
        alt={avatar.name}
        referrerPolicy="no-referrer"
        draggable={false}
        className="relative z-10 w-full h-full object-contain block select-none"
      />
    </span>
  );
}
