import React, { useEffect, useState } from 'react';
import type { OnlineRole } from '../../client/protocol';
import { PRESET_EMOTES, getPresetEmote, type BattleEmoteEvent, type BattleEmoteId } from './emotePresets';

interface EmoteBarProps {
  readonly opponentConnected: boolean;
  readonly compact?: boolean;
  readonly disableMotion?: boolean;
  readonly onSendEmote: (emoteId: BattleEmoteId) => void;
}

const EMOTE_COOLDOWN_MS = 1100;

export function EmoteBar({
  opponentConnected,
  compact = false,
  disableMotion = false,
  onSendEmote,
}: EmoteBarProps) {
  const [coolingDown, setCoolingDown] = useState(false);
  const [lastPressedId, setLastPressedId] = useState<BattleEmoteId | null>(null);

  useEffect(() => {
    if (!coolingDown) return;
    const timer = window.setTimeout(() => {
      setCoolingDown(false);
      setLastPressedId(null);
    }, EMOTE_COOLDOWN_MS);
    return () => window.clearTimeout(timer);
  }, [coolingDown]);

  const handleClick = (emoteId: BattleEmoteId) => {
    if (!opponentConnected || coolingDown) return;
    setLastPressedId(emoteId);
    setCoolingDown(true);
    onSendEmote(emoteId);
  };

  return (
    <div
      data-testid="battle-emote-bar"
      role="toolbar"
      aria-label="联机快捷表情栏"
      className={`relative z-10 bg-[#0b1017]/95 light:bg-slate-100/95 border-t border-[#222d3d] light:border-slate-300 flex items-center gap-1.5 ${
        compact ? 'px-2 py-1.5 flex-wrap justify-between' : 'px-2.5 sm:px-4 py-1 justify-between overflow-x-auto'
      }`}
    >
      <div className="flex items-center gap-1.5 shrink-0">
        <span className="text-[10px] font-mono tracking-wider text-slate-400 light:text-slate-600 whitespace-nowrap">
          快捷表情
        </span>
        {!opponentConnected && (
          <span className="text-[10px] font-mono text-rose-300/80 light:text-rose-600 whitespace-nowrap">
            · 对手离线
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {PRESET_EMOTES.map((preset) => {
          const isJustSent = coolingDown && lastPressedId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              disabled={!opponentConnected || coolingDown}
              onClick={() => handleClick(preset.id)}
              title={`${preset.emoji} ${preset.label} · ${preset.zhHint}`}
              aria-label={`发送表情 ${preset.label}（${preset.zhHint}）`}
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 min-h-[28px] sm:min-h-[26px] text-[11px] font-mono font-bold tracking-wide border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5a52b] disabled:cursor-not-allowed ${
                isJustSent
                  ? `bg-[#241c0d] border-[#e5a52b] text-[#fcd34d] light:bg-amber-50 light:border-amber-600 light:text-amber-800 shadow-[0_0_10px_rgba(229,165,43,0.3)] ${
                      disableMotion ? '' : 'anim-emote-btn-pop'
                    }`
                  : coolingDown
                    ? 'bg-[#121821] border-[#263242] text-slate-400 light:bg-slate-200 light:border-slate-300 light:text-slate-500 opacity-50'
                    : 'bg-[#131b26] border-[#314154] text-slate-100 hover:border-[#e5a52b]/80 hover:text-[#fcd34d] hover:bg-[#1a222d] light:bg-white light:border-slate-300 light:text-slate-800 light:hover:border-amber-600 light:hover:text-amber-800 light:hover:bg-amber-50/70 disabled:opacity-45'
              }`}
            >
              <span aria-hidden="true" className="text-xs leading-none">
                {preset.emoji}
              </span>
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface EmoteToastBannerProps {
  readonly emote: BattleEmoteEvent;
  readonly localSeat: OnlineRole;
  readonly disableMotion?: boolean;
}

export function EmoteToastBanner({ emote, localSeat, disableMotion = false }: EmoteToastBannerProps) {
  const preset = getPresetEmote(emote.emoteId);
  const isFromMe = emote.senderSeat === localSeat;

  return (
    <div
      key={emote.id}
      data-testid="battle-emote-banner"
      data-sender={isFromMe ? 'ally' : 'enemy'}
      data-zone={isFromMe ? 'ally-zone' : 'opponent-zone'}
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-1 select-none ${
        isFromMe ? 'bottom-[205px] sm:bottom-[238px]' : 'top-[58px] sm:top-[68px]'
      }`}
    >
      {/* 漂浮 Emoji 视觉反馈（敌我双方均可见，按发送方对应区域悬浮漂浮） */}
      <div
        data-testid="battle-emote-float"
        data-sender={isFromMe ? 'ally' : 'enemy'}
        className={`relative flex flex-col items-center ${disableMotion ? '' : 'anim-emote-float'}`}
      >
        {!disableMotion && (
          <>
            <span
              aria-hidden="true"
              className="absolute -left-5 -top-1 text-base leading-none anim-emote-spark-left"
            >
              {preset.emoji}
            </span>
            <span
              aria-hidden="true"
              className="absolute -right-5 -top-1 text-base leading-none anim-emote-spark-right"
            >
              {preset.emoji}
            </span>
          </>
        )}

        <div
          className={`flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 border shadow-[0_12px_32px_rgba(0,0,0,0.72)] light:shadow-[0_12px_28px_rgba(15,23,42,0.18)] backdrop-blur-sm ${
            isFromMe
              ? 'bg-[#0e1b2b]/95 border-sky-400/90 light:bg-white/95 light:border-sky-500 shadow-[0_0_24px_rgba(56,189,248,0.28)]'
              : 'bg-[#26121b]/95 border-rose-400/90 light:bg-white/95 light:border-rose-500 shadow-[0_0_24px_rgba(244,63,94,0.3)]'
          }`}
        >
          <span className="text-2xl sm:text-3xl leading-none" aria-hidden="true">
            {preset.emoji}
          </span>
        </div>

        <div
          className={`mt-1 px-3 py-1 border shadow-[0_10px_24px_rgba(0,0,0,0.65)] light:shadow-[0_10px_24px_rgba(15,23,42,0.16)] backdrop-blur-sm flex items-center gap-1.5 font-mono whitespace-nowrap ${
            isFromMe
              ? 'bg-[#0e1926]/95 border-sky-400/80 text-sky-100 light:bg-white/95 light:border-sky-500 light:text-slate-900'
              : 'bg-[#211219]/95 border-rose-400/85 text-rose-100 light:bg-white/95 light:border-rose-500 light:text-slate-900'
          }`}
        >
          <span
            aria-hidden="true"
            className={`w-1.5 h-3 shrink-0 ${isFromMe ? 'bg-sky-400 light:bg-sky-600' : 'bg-rose-400 light:bg-rose-600'}`}
          />
          <span className={`text-[11px] font-bold ${isFromMe ? 'text-sky-300 light:text-sky-700' : 'text-rose-300 light:text-rose-700'}`}>
            {isFromMe ? '己方' : '对手'}
          </span>
          <span className="text-xs sm:text-sm font-black tracking-wide text-[#fcd34d] light:text-amber-700">
            {preset.label}
          </span>
          <span className="text-[11px] text-slate-300 light:text-slate-600">
            ({preset.zhHint})
          </span>
        </div>
      </div>
    </div>
  );
}
