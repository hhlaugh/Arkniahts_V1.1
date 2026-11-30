import type { OnlineRole } from '../../client/protocol';

export type BattleEmoteId = 'nice' | 'think' | 'whoa' | 'gg';

export interface PresetEmoteDef {
  readonly id: BattleEmoteId;
  readonly emoji: string;
  readonly label: string;
  readonly zhHint: string;
}

export const PRESET_EMOTES: readonly PresetEmoteDef[] = [
  { id: 'nice', emoji: '👍', label: 'Nice!', zhHint: '干得漂亮' },
  { id: 'think', emoji: '🤔', label: 'Think!', zhHint: '容我想想' },
  { id: 'whoa', emoji: '😮', label: 'Whoa!', zhHint: '漂亮反制' },
  { id: 'gg', emoji: '🤝', label: 'GG!', zhHint: '精彩对局' },
] as const;

const EMOTE_ID_SET = new Set<string>(PRESET_EMOTES.map((e) => e.id));

export function isValidBattleEmoteId(value: unknown): value is BattleEmoteId {
  return typeof value === 'string' && EMOTE_ID_SET.has(value);
}

export function getPresetEmote(emoteId: BattleEmoteId): PresetEmoteDef {
  return PRESET_EMOTES.find((e) => e.id === emoteId) ?? PRESET_EMOTES[0]!;
}

export interface BattleEmoteEvent {
  readonly id: string;
  readonly emoteId: BattleEmoteId;
  readonly senderSeat: OnlineRole;
  readonly sentAt: number;
}
