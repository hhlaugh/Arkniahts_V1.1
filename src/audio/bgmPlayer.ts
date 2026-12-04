import { useSyncExternalStore } from 'react';
import { getAppSettings, subscribeAppSettings } from '../data/app-settings';

export type BgmScene = 'auth' | 'lobby' | 'battle';

export interface BgmTrackInfo {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly src: string;
}

export const BGM_SCENE_TRACKS: Record<BgmScene, BgmTrackInfo> = {
  auth: {
    id: 'm_sys_title',
    title: 'Rhodes Island',
    subtitle: '明日方舟默认标题主题曲',
    src: './assets/arknights/audio/m_sys_title.mp3',
  },
  lobby: {
    id: 'm_sys_void',
    title: '生命流 (Lifeflow)',
    subtitle: '明日方舟默认主界面主题曲',
    src: './assets/arknights/audio/m_sys_void.mp3',
  },
  battle: {
    id: 'm_bat_normal02',
    title: '行动#02 (Operation #02)',
    subtitle: '明日方舟默认作战主题曲',
    src: './assets/arknights/audio/m_bat_normal02.mp3',
  },
};

export interface BgmSnapshot {
  readonly scene: BgmScene;
  readonly track: BgmTrackInfo;
  readonly playing: boolean;
  readonly blockedByAutoplay: boolean;
}

const DEFAULT_SNAPSHOT: BgmSnapshot = {
  scene: 'auth',
  track: BGM_SCENE_TRACKS.auth,
  playing: false,
  blockedByAutoplay: false,
};

let currentScene: BgmScene = 'auth';
let isPlaying = false;
let isBlockedByAutoplay = false;
let activeAudio: HTMLAudioElement | null = null;
let activeSrc: string | null = null;
let sfxAudioContext: AudioContext | null = null;
let unlockBound = false;
let settingsSubscribed = false;
let snapshotCache: BgmSnapshot = DEFAULT_SNAPSHOT;

const listeners = new Set<() => void>();

function refreshSnapshotCache(): void {
  const track = BGM_SCENE_TRACKS[currentScene];
  if (
    snapshotCache.scene === currentScene &&
    snapshotCache.track.id === track.id &&
    snapshotCache.playing === isPlaying &&
    snapshotCache.blockedByAutoplay === isBlockedByAutoplay
  ) {
    return;
  }
  snapshotCache = {
    scene: currentScene,
    track,
    playing: isPlaying,
    blockedByAutoplay: isBlockedByAutoplay,
  };
  for (const listener of listeners) {
    listener();
  }
}

export function computeEffectiveBgmVolume(): number {
  const settings = getAppSettings();
  if (settings.muted) return 0;
  const master = Math.max(0, Math.min(1, settings.masterVolume / 100));
  const bgm = Math.max(0, Math.min(1, settings.bgmVolume / 100));
  return Math.max(0, Math.min(1, master * bgm * 0.55));
}

export function computeEffectiveSfxVolume(): number {
  const settings = getAppSettings();
  if (settings.muted) return 0;
  const master = Math.max(0, Math.min(1, settings.masterVolume / 100));
  const sfx = Math.max(0, Math.min(1, settings.sfxVolume / 100));
  return Math.max(0, Math.min(1, master * sfx * 0.45));
}

function applyVolumeToAudio(): void {
  if (!activeAudio) return;
  const vol = computeEffectiveBgmVolume();
  activeAudio.volume = vol;
  activeAudio.muted = vol === 0;
}

function ensureSettingsSubscription(): void {
  if (settingsSubscribed) return;
  settingsSubscribed = true;
  subscribeAppSettings(() => {
    applyVolumeToAudio();
    const vol = computeEffectiveBgmVolume();
    if (vol > 0 && activeAudio && activeAudio.paused && !isBlockedByAutoplay) {
      void tryPlayCurrentAudio();
    }
  });
}

function bindGlobalGestureUnlock(): void {
  if (unlockBound || typeof window === 'undefined') return;
  unlockBound = true;

  const handleFirstGesture = () => {
    unlockBound = false;
    window.removeEventListener('pointerdown', handleFirstGesture, true);
    window.removeEventListener('keydown', handleFirstGesture, true);
    void unlockBgmPlayback();
  };

  window.addEventListener('pointerdown', handleFirstGesture, { capture: true, passive: true });
  window.addEventListener('keydown', handleFirstGesture, { capture: true, passive: true });
}

async function tryPlayCurrentAudio(): Promise<void> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
  ensureSettingsSubscription();

  const track = BGM_SCENE_TRACKS[currentScene];
  if (!activeAudio || activeSrc !== track.src) {
    if (activeAudio) {
      try {
        activeAudio.pause();
        activeAudio.src = '';
      } catch {
        // 忽略清理异常
      }
    }
    const audio = new Audio(track.src);
    audio.loop = true;
    audio.preload = 'auto';
    audio.addEventListener('play', () => {
      isPlaying = true;
      isBlockedByAutoplay = false;
      refreshSnapshotCache();
    });
    audio.addEventListener('pause', () => {
      isPlaying = false;
      refreshSnapshotCache();
    });
    activeAudio = audio;
    activeSrc = track.src;
  }

  applyVolumeToAudio();
  if (computeEffectiveBgmVolume() === 0) {
    isPlaying = false;
    refreshSnapshotCache();
    return;
  }

  try {
    const playPromise = activeAudio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      await playPromise;
    }
    isPlaying = true;
    isBlockedByAutoplay = false;
    refreshSnapshotCache();
  } catch {
    isPlaying = false;
    isBlockedByAutoplay = true;
    bindGlobalGestureUnlock();
    refreshSnapshotCache();
  }
}

export function setBgmScene(scene: BgmScene): void {
  const prevScene = currentScene;
  currentScene = scene;
  refreshSnapshotCache();
  if (typeof window === 'undefined') return;
  ensureSettingsSubscription();
  if (prevScene !== scene || !activeAudio) {
    void tryPlayCurrentAudio();
  }
}

export async function unlockBgmPlayback(): Promise<void> {
  if (typeof window === 'undefined') return;
  isBlockedByAutoplay = false;
  await tryPlayCurrentAudio();
}

export function getBgmSnapshot(): BgmSnapshot {
  return snapshotCache;
}

export function subscribeBgm(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useBgmStatus(): BgmSnapshot {
  return useSyncExternalStore(subscribeBgm, getBgmSnapshot, () => DEFAULT_SNAPSHOT);
}

/**
 * 获取并按需唤醒全局共享的 SFX AudioContext（避免创建过多硬件音频节点）。
 */
export function getSfxAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  try {
    if (!sfxAudioContext) {
      sfxAudioContext = new AudioCtx();
    }
    if (sfxAudioContext.state === 'suspended') {
      void sfxAudioContext.resume();
    }
    return sfxAudioContext;
  } catch {
    return null;
  }
}

/**
 * 轻量 PRTS 战术终端合成音效（Web Audio API）：无需额外音效资源即可响应音量/静音调节。
 */
export function playTacticalSfx(kind: 'click' | 'confirm' | 'alert' = 'click'): void {
  const vol = computeEffectiveSfxVolume();
  if (vol <= 0) return;

  const ctx = getSfxAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'confirm') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(990, now + 0.085);
      gain.gain.setValueAtTime(vol * 0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (kind === 'alert') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.12);
      gain.gain.setValueAtTime(vol * 0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.15);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(840, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.045);
      gain.gain.setValueAtTime(vol * 0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now);
      osc.stop(now + 0.065);
    }
  } catch {
    // 忽略浏览器音频上下文限制异常
  }
}

/**
 * 干员寻访开包专属合成音效：
 * 3★/4★/5★ 统一使用清脆顺滑的实体翻牌音效，仅 6★ 具备专属预兆升格与传说级震撼金光和弦。
 */
export function playGachaSfx(
  kind:
    | 'summon'
    | 'flip'
    | 'upgrade'
    | 'rarity5'
    | 'rarity6'
    | 'packZip'
    | 'packTear'
    | 'packBurst'
    | 'packDeal'
    | 'coinSettle'
    | 'dataStream'
    | 'slotTick',
  rarity = 3,
  progress = 0,
): void {
  const vol = computeEffectiveSfxVolume();
  if (vol <= 0) return;

  const ctx = getSfxAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    const playTone = (
      freqStart: number,
      freqEnd: number,
      startOffset: number,
      duration: number,
      type: OscillatorType,
      peakGain: number,
      dest?: AudioNode,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now + startOffset);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(freqEnd, now + startOffset + duration);
      }
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.linearRampToValueAtTime(vol * peakGain, now + startOffset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(dest ?? ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.025);
    };

    const playWhoosh = (
      startOffset: number,
      duration: number,
      freqStart: number,
      freqEnd: number,
      q: number,
      peakGain: number,
    ) => {
      if (typeof ctx.createBuffer !== 'function' || typeof ctx.createBiquadFilter !== 'function') {
        return;
      }
      const sampleRate = ctx.sampleRate || 44100;
      const frameCount = Math.max(1, Math.floor(sampleRate * duration));
      const buffer = ctx.createBuffer(1, frameCount, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frameCount; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(q, now + startOffset);
      filter.frequency.setValueAtTime(freqStart, now + startOffset);
      filter.frequency.exponentialRampToValueAtTime(freqEnd, now + startOffset + duration);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.linearRampToValueAtTime(vol * peakGain, now + startOffset + duration * 0.28);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start(now + startOffset);
      source.stop(now + startOffset + duration + 0.02);
    };

    const playUnifiedFlip = () => {
      // 实体卡片翻动气流感 + 轻脆机械落位微响（3★/4★/5★ 统一）
      playWhoosh(0, 0.11, 920, 2500, 1.3, 0.16);
      playTone(460, 720, 0.02, 0.07, 'triangle', 0.13);
      playTone(720, 720, 0.055, 0.12, 'sine', 0.085);
    };

    const clampedProgress = Math.max(0, Math.min(1, progress));

    if (kind === 'summon') {
      playWhoosh(0, 0.22, 420, 1400, 1.1, 0.14);
      playTone(220, 440, 0, 0.24, 'triangle', 0.18);
      playTone(330, 660, 0.05, 0.24, 'sine', 0.14);
    } else if (kind === 'packZip') {
      // 拖拽拉链齿牙逐格咬合音：随进度音高微升，营造真实物理撕拉反馈
      const toothFreq = 1900 + clampedProgress * 2200;
      playWhoosh(0, 0.032, toothFreq, toothFreq * 1.28, 3.2, 0.13);
      playTone(980 + clampedProgress * 640, 720 + clampedProgress * 420, 0, 0.026, 'triangle', 0.075);
    } else if (kind === 'packTear') {
      // 拉链高速拉开收尾 + 铝箔撕裂嘶鸣 + 封口弹开微震
      for (let t = 0; t < 6; t += 1) {
        const offset = t * 0.024;
        const toothFreq = 2000 + t * 440;
        playWhoosh(offset, 0.03, toothFreq, toothFreq * 1.25, 3.0, 0.12);
        playTone(1100 + t * 180, 820 + t * 140, offset, 0.024, 'triangle', 0.07);
      }
      playWhoosh(0.04, 0.24, 1700, 4600, 1.45, 0.2);
      playTone(280, 680, 0.17, 0.12, 'triangle', 0.14);
    } else if (kind === 'packBurst') {
      // 撕开卡包瞬间依据整包最高稀有度释放的光芒音效
      if (rarity >= 6) {
        playTone(130.81, 65.41, 0, 0.34, 'triangle', 0.26);
        playWhoosh(0, 0.32, 900, 3800, 1.0, 0.2);
        playTone(392.0, 783.99, 0.04, 0.45, 'triangle', 0.16);
        playTone(523.25, 1046.5, 0.08, 0.52, 'sine', 0.16);
        playTone(659.25, 1318.5, 0.12, 0.5, 'sine', 0.13);
      } else if (rarity === 5) {
        playWhoosh(0, 0.24, 800, 3000, 1.2, 0.18);
        playTone(440, 659.25, 0.02, 0.32, 'triangle', 0.15);
        playTone(659.25, 880, 0.06, 0.36, 'sine', 0.13);
      } else if (rarity === 4) {
        playWhoosh(0, 0.18, 900, 2500, 1.35, 0.15);
        playTone(392, 587.33, 0.02, 0.26, 'sine', 0.13);
      } else {
        playWhoosh(0, 0.15, 700, 2000, 1.3, 0.13);
        playTone(330, 440, 0.02, 0.2, 'sine', 0.11);
      }
    } else if (kind === 'packDeal') {
      // 卡片从包内顺次滑出展开的轻脆纸牌滑音
      playWhoosh(0, 0.065, 1100, 2800, 1.5, 0.11);
      playTone(540, 760, 0.005, 0.045, 'sine', 0.07);
    } else if (kind === 'flip' || kind === 'rarity5') {
      playUnifiedFlip();
    } else if (kind === 'upgrade') {
      // 仅 6★ 翻卡扬起时的柔和上升气息预兆（流畅衔接重击和弦，无顿挫）
      playWhoosh(0, 0.42, 480, 1800, 1.2, 0.13);
      playTone(329.63, 523.25, 0.02, 0.36, 'sine', 0.11);
    } else if (kind === 'rarity6') {
      // 6★ 专属传说降临：翻牌气流 → 重击低频冲击 → 温润金色号角和弦 → 高音星芒余韵
      playWhoosh(0, 0.22, 820, 3200, 1.15, 0.18);

      // 落地重击低音与爆裂气流
      playTone(146.83, 55.0, 0.16, 0.38, 'triangle', 0.32);
      playTone(110.0, 48.0, 0.16, 0.34, 'sine', 0.26);
      playWhoosh(0.17, 0.34, 1400, 4600, 0.95, 0.22);

      // 温润低通滤波和弦总线，避免高频刺耳
      const bus =
        typeof ctx.createBiquadFilter === 'function' ? ctx.createBiquadFilter() : ctx.destination;
      if (bus !== ctx.destination) {
        const lpf = bus as BiquadFilterNode;
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(3200, now + 0.17);
        lpf.connect(ctx.destination);
      }

      // 传说金色宏大和弦（C大调九和弦层次绽放）
      playTone(261.63, 261.63, 0.18, 0.78, 'triangle', 0.22, bus);
      playTone(392.0, 392.0, 0.19, 0.78, 'triangle', 0.18, bus);
      playTone(523.25, 523.25, 0.21, 0.8, 'triangle', 0.22, bus);
      playTone(659.25, 659.25, 0.24, 0.8, 'sine', 0.19, bus);
      playTone(783.99, 783.99, 0.27, 0.82, 'triangle', 0.19, bus);
      playTone(1046.5, 1046.5, 0.31, 0.84, 'sine', 0.18, bus);
      playTone(1174.66, 1174.66, 0.35, 0.76, 'sine', 0.12, bus);
      playTone(1567.98, 1567.98, 0.4, 0.7, 'sine', 0.11, bus);
    } else if (kind === 'dataStream') {
      // 重复干员转化为合成玉数据流上涌至余额的科技脉冲音效
      playWhoosh(0, 0.36, 700, 3200, 1.4, 0.14);
      playTone(587.33, 1174.66, 0.02, 0.24, 'sine', 0.1);
      playTone(880.0, 1760.0, 0.1, 0.28, 'triangle', 0.1);
    } else if (kind === 'slotTick') {
      // 老虎机滚轮逐位跳字微机械声
      const baseFreq = 920 + clampedProgress * 460;
      playTone(baseFreq, baseFreq * 0.85, 0, 0.024, 'triangle', 0.07);
    } else if (kind === 'coinSettle') {
      // 重复干员转化合成玉汇入余额与老虎机定格的清脆晶矿汇集音效
      playTone(880.0, 880.0, 0, 0.14, 'sine', 0.11);
      playTone(1174.66, 1174.66, 0.06, 0.16, 'triangle', 0.11);
      playTone(1567.98, 1567.98, 0.12, 0.26, 'sine', 0.13);
    }
  } catch {
    // 忽略浏览器音频上下文限制异常
  }
}

