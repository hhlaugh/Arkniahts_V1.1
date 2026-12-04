import { useSyncExternalStore } from 'react';
import {
  CLASSIC_BOARD_PROFILE,
  CUSTOM_5_LANE_EXAMPLE,
  createCustomBoardProfile,
  validateBoardProfile,
} from '../game/board';
import type { BoardProfile } from '../game/types';

export const GLOBAL_BOARD_PROFILE_STORAGE_KEY = 'arknight_global_board_profile_v1';

export const GLOBAL_BOARD_PRESETS: readonly {
  readonly id: string;
  readonly label: string;
  readonly profile: BoardProfile;
}[] = [
  { id: 'classic-21-32-21', label: '经典三路 (21/32/21)', profile: CLASSIC_BOARD_PROFILE },
  {
    id: 'custom-1-lane',
    label: '单路狭道 1×2',
    profile: createCustomBoardProfile([{ frontSlots: 1, rearSlots: 1 }], 'custom-1-lane'),
  },
  {
    id: 'custom-4-lane',
    label: '4路双前锋 (F2/R1)',
    profile: createCustomBoardProfile(
      [
        { frontSlots: 2, rearSlots: 1 },
        { frontSlots: 2, rearSlots: 1 },
        { frontSlots: 2, rearSlots: 1 },
        { frontSlots: 2, rearSlots: 1 },
      ],
      'custom-4-lane',
    ),
  },
  { id: 'custom-5-example', label: '5路非对称 (示例)', profile: CUSTOM_5_LANE_EXAMPLE },
];

const listeners = new Set<() => void>();
let cachedProfile: BoardProfile | null = null;

function cloneBoardProfile(profile: BoardProfile): BoardProfile {
  return {
    profileId: profile.profileId,
    mode: profile.mode,
    laneCount: profile.laneCount,
    lanes: profile.lanes.map((lane) => ({
      laneId: lane.laneId,
      laneOrder: lane.laneOrder,
      frontSlots: lane.frontSlots,
      rearSlots: lane.rearSlots,
    })),
  };
}

function loadBoardProfileFromStorage(): BoardProfile {
  if (typeof window === 'undefined') return CLASSIC_BOARD_PROFILE;
  try {
    const raw = window.localStorage.getItem(GLOBAL_BOARD_PROFILE_STORAGE_KEY);
    if (!raw) return CLASSIC_BOARD_PROFILE;
    const parsed = JSON.parse(raw) as unknown;
    if (validateBoardProfile(parsed).valid) {
      return cloneBoardProfile(parsed as BoardProfile);
    }
  } catch {
    // 忽略异常回退经典三路
  }
  return CLASSIC_BOARD_PROFILE;
}

function persistBoardProfile(profile: BoardProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GLOBAL_BOARD_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // 忽略存储配额异常
  }
}

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function getGlobalBoardProfile(): BoardProfile {
  if (cachedProfile === null) {
    cachedProfile = loadBoardProfileFromStorage();
  }
  return cachedProfile;
}

export function setGlobalBoardProfile(profile: BoardProfile): BoardProfile {
  const check = validateBoardProfile(profile);
  if (!check.valid) {
    return getGlobalBoardProfile();
  }
  const cloned = cloneBoardProfile(profile);
  cachedProfile = cloned;
  persistBoardProfile(cloned);
  notifyListeners();
  return cloned;
}

export function resetGlobalBoardProfile(): BoardProfile {
  cachedProfile = CLASSIC_BOARD_PROFILE;
  persistBoardProfile(CLASSIC_BOARD_PROFILE);
  notifyListeners();
  return CLASSIC_BOARD_PROFILE;
}

export function subscribeGlobalBoardProfile(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useGlobalBoardProfile(): BoardProfile {
  return useSyncExternalStore(
    subscribeGlobalBoardProfile,
    getGlobalBoardProfile,
    getGlobalBoardProfile,
  );
}

export function formatBoardProfileLabel(profile: BoardProfile): string {
  const matched = GLOBAL_BOARD_PRESETS.find((preset) => preset.profile.profileId === profile.profileId);
  if (matched) return matched.label;
  return profile.mode === 'classic' ? '经典三路 (21/32/21)' : `自定义 ${profile.laneCount} 路`;
}

export function formatBoardProfileSummary(profile: BoardProfile): string {
  return `${profile.laneCount} 路 (${profile.lanes.map((l) => `${l.laneId}:F${l.frontSlots}/R${l.rearSlots}`).join(' · ')})`;
}
