import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { TacticalCornerBrackets } from '../ui/TacticalCornerBrackets';
import { CORNER_CUTS } from '../ui/tokens';
import { PIXEL_AVATARS, getPixelAvatar } from './pixelAvatars';
import { PixelAvatar } from './PixelAvatar';

interface AvatarPickerModalProps {
  readonly isOpen: boolean;
  readonly currentAvatarId: string;
  readonly accountName: string;
  readonly onSelectAvatar: (avatarId: string) => void;
  readonly onClose: () => void;
}

export function AvatarPickerModal({
  isOpen,
  currentAvatarId,
  accountName,
  onSelectAvatar,
  onClose,
}: AvatarPickerModalProps) {
  const [draftAvatarId, setDraftAvatarId] = useState(currentAvatarId);

  useEffect(() => {
    if (isOpen) {
      setDraftAvatarId(getPixelAvatar(currentAvatarId).id);
    }
  }, [isOpen, currentAvatarId]);

  const selectedAvatar = getPixelAvatar(draftAvatarId);
  const savedAvatarId = getPixelAvatar(currentAvatarId).id;
  const hasChanged = selectedAvatar.id !== savedAvatarId;

  const handleConfirm = () => {
    onSelectAvatar(selectedAvatar.id);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="博士终端头像配置"
      codeName="DOCTOR.AVATAR"
      size="lg"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button
            variant="primary"
            size="sm"
            cornerCut
            onClick={handleConfirm}
            className="font-bold px-4"
          >
            {hasChanged ? '保存并启用头像' : '确认使用'}
          </Button>
        </>
      }
    >
      <div data-testid="avatar-picker-modal" className="space-y-4">
        {/* 当前选中预览卡 */}
        <div
          className="relative p-3.5 bg-[#0e141c] border border-[#2f3d4d] light:bg-[#f8fafc] light:border-[#cbd5e1] flex flex-col sm:flex-row sm:items-center gap-3.5 overflow-hidden"
          style={{ clipPath: CORNER_CUTS.md }}
        >
          <TacticalCornerBrackets tone="cyan" size="sm" />
          <PixelAvatar avatarId={selectedAvatar.id} size="xl" className="mx-auto sm:mx-0" />
          <div className="flex-1 min-w-0 space-y-1 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-[10px] font-mono">
              <span className="text-[#e5a52b] light:text-[#b45309] font-bold tracking-wider">{selectedAvatar.code}</span>
              <span className="text-slate-500 light:text-slate-400">·</span>
              <span className="text-sky-300 light:text-sky-700">《明日方舟》卫戍协议官方表情头像</span>
            </div>
            <div className="text-base font-black text-white light:text-slate-900">
              {selectedAvatar.name}
            </div>
            <p className="text-xs text-slate-300 light:text-slate-600 leading-relaxed m-0">
              {selectedAvatar.description}
            </p>
            <div className="text-[11px] font-mono text-slate-400 light:text-slate-500 pt-0.5">
              绑定档案：<strong className="text-slate-200 light:text-slate-900">{accountName}</strong>
            </div>
          </div>
        </div>

        {/* 12 款《明日方舟》卫戍协议官方表情头像网格 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 light:text-slate-600">
            <span>选择官方表情头像（共 {PIXEL_AVATARS.length} 款）</span>
            <span className="text-sky-300 light:text-sky-700">P2P 联机大厅同步展示</span>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
            {PIXEL_AVATARS.map((avatar) => {
              const active = avatar.id === selectedAvatar.id;
              return (
                <button
                  key={avatar.id}
                  type="button"
                  data-testid={`avatar-option-${avatar.id}`}
                  aria-pressed={active}
                  onClick={() => setDraftAvatarId(avatar.id)}
                  className={`group relative p-2.5 text-left border transition-colors flex flex-col items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5a52b] ${
                    active
                      ? 'bg-[#1d2633] border-[#e5a52b] ring-1 ring-[#e5a52b]/40 light:bg-amber-50 light:border-[#d97706] light:ring-[#d97706]/35'
                      : 'bg-[#121821] border-[#2c3846] hover:border-sky-400/70 hover:bg-[#17202b] light:bg-white light:border-slate-300 light:hover:border-sky-500 light:hover:bg-slate-50'
                  }`}
                  style={{ clipPath: CORNER_CUTS.sm }}
                >
                  <PixelAvatar avatarId={avatar.id} size="lg" />
                  <div className="w-full text-center space-y-0.5 min-w-0">
                    <div className="text-[10px] font-mono text-[#e5a52b] light:text-[#b45309] tracking-wider truncate">
                      {avatar.tag}
                    </div>
                    <div className={`text-xs font-bold truncate ${active ? 'text-white light:text-slate-900' : 'text-slate-200 light:text-slate-800'}`}>
                      {avatar.name}
                    </div>
                  </div>
                  {active && (
                    <span className="absolute top-1.5 right-1.5 text-[10px] font-mono text-[#e5a52b] light:text-[#d97706] font-bold">
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}
