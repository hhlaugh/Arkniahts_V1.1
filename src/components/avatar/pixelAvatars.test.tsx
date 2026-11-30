import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_AVATAR_ID,
  PIXEL_AVATARS,
  getPixelAvatar,
  isValidAvatarId,
} from './pixelAvatars';
import { PixelAvatar } from './PixelAvatar';
import { AvatarPickerModal } from './AvatarPickerModal';

describe('卫戍协议官方表情用户头像模块', () => {
  it('全部 12 款头像均指向真实存在的官方 PNG 资源并淘汰旧版手绘头像', () => {
    expect(PIXEL_AVATARS.length).toBe(12);
    const seenIds = new Set<string>();
    const seenPaths = new Set<string>();

    for (const avatar of PIXEL_AVATARS) {
      expect(seenIds.has(avatar.id)).toBe(false);
      seenIds.add(avatar.id);
      expect(avatar.id.startsWith('sp-')).toBe(true);
      expect(avatar.imageSrc).toMatch(/^\.\/assets\/arknights\/avatars\/sp_[a-z]+\.png$/);
      expect(seenPaths.has(avatar.imageSrc)).toBe(false);
      seenPaths.add(avatar.imageSrc);

      const diskPath = path.resolve(process.cwd(), avatar.imageSrc.replace(/^\.\//, ''));
      expect(fs.existsSync(diskPath)).toBe(true);
    }

    expect(isValidAvatarId(DEFAULT_AVATAR_ID)).toBe(true);
    expect(isValidAvatarId('px-doctor-visor')).toBe(false);
    expect(isValidAvatarId('px-ami-smile')).toBe(false);
    expect(isValidAvatarId('unknown-avatar')).toBe(false);
    expect(getPixelAvatar('px-doctor-visor').id).toBe(DEFAULT_AVATAR_ID);
    expect(getPixelAvatar('unknown-avatar').id).toBe(DEFAULT_AVATAR_ID);
  });

  it('PixelAvatar 与 AvatarPickerModal 可在 SSR 下渲染官方 PNG 图像', () => {
    const html = renderToString(<PixelAvatar avatarId="sp-happy" size="lg" />);
    expect(html).toContain('data-testid="pixel-avatar"');
    expect(html).toContain('data-avatar-id="sp-happy"');
    expect(html).toContain('./assets/arknights/avatars/sp_happy.png');
    expect(html).toContain('referrerPolicy="no-referrer"');
    expect(html).not.toContain('<rect');

    const modalHtml = renderToString(
      <AvatarPickerModal
        isOpen
        currentAvatarId="sp-respect"
        accountName="刀客塔"
        onSelectAvatar={() => {}}
        onClose={() => {}}
      />,
    );
    expect(modalHtml).toContain('data-testid="avatar-picker-modal"');
    expect(modalHtml).toContain('《明日方舟》卫戍协议官方表情头像');
    expect(modalHtml).not.toContain('PROTOCOL');
    for (const avatar of PIXEL_AVATARS) {
      expect(modalHtml).toContain(`data-testid="avatar-option-${avatar.id}"`);
      expect(modalHtml).toContain(avatar.imageSrc);
    }
  });
});
