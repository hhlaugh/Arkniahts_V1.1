import { Peer, type DataConnection } from 'peerjs';
import { CLASSIC_BOARD_PROFILE, validateBoardProfile } from '../game/board';
import { SECOND_PLAYER_ASSAULT_CARD_DEF, SECOND_PLAYER_ASSAULT_CARD_ID } from '../game/engine';
import { LocalGameController, type ActionResult, type LocalGameSnapshot } from './localGameController';
import { clientStateFromPlayerView, type PlayerView } from './playerView';
import type { ActionAck, ActionRequest, OnlineRole, RoomStatePayload } from './protocol';
import { DEMO_CARDS, DEMO_DECKS } from './gameData';
import type { BoardProfile, CardInstanceId, CombatLogEvent, DeckDefinition, GameAction, GameState, PlayerId } from '../game/types';
import { enumerateLegalActions } from '../game/legal-actions';
import {
  isValidBattleEmoteId,
  type BattleEmoteEvent,
  type BattleEmoteId,
} from '../components/battle/emotePresets';
import { DEFAULT_AVATAR_ID, isValidAvatarId } from '../components/avatar/pixelAvatars';
import { getActiveAvatarId } from '../data/player-collection';
import { getGlobalBoardProfile, setGlobalBoardProfile } from '../data/board-preferences';

export const PROTOCOL_VERSION = 1;
export const RULES_VERSION = '1.1';
export const ONLINE_TURN_IDLE_TIMEOUT_MS = 64_000;
export const ONLINE_SESSION_STORAGE_KEY = 'arknight_online_session_v1';
const PERSISTED_SESSION_TTL_MS = 4 * 60 * 60 * 1000;

export type { OnlineRole, RoomStatePayload };

export interface OnlineSessionStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PersistedOnlineSession {
  readonly version: 1;
  readonly roomCode: string;
  readonly seat: OnlineRole;
  readonly roomState: RoomStatePayload | null;
  readonly boardProfile: BoardProfile;
  readonly inGame: boolean;
  readonly matchId: string | null;
  readonly hostDeckId: string | null;
  readonly guestDeckId: string | null;
  readonly latestPlayerView: PlayerView | null;
  readonly hostGameSnapshot: {
    readonly state: GameState;
    readonly logHistory: readonly CombatLogEvent[];
  } | null;
  readonly updatedAt: number;
}

export interface OnlineMatchControllerOptions {
  readonly turnIdleTimeoutMs?: number;
  readonly storage?: OnlineSessionStorage | null;
  readonly autoRestore?: boolean;
}

export interface OnlineMatchSnapshot {
  readonly connected: boolean;
  readonly roomCode: string | null;
  readonly seat: OnlineRole | null;
  readonly roomState: RoomStatePayload | null;
  readonly boardProfile: BoardProfile;
  readonly inGame: boolean;
  readonly matchId: string | null;
  readonly opponentConnected: boolean;
  readonly pausedForGuest: boolean;
  readonly closedReason: string | null;
  readonly errorMessage: string | null;
  readonly gameSnapshot: LocalGameSnapshot | null;
  readonly latestPlayerView: PlayerView | null;
  readonly hostDeckId: string | null;
  readonly guestDeckId: string | null;
  readonly rttMs: number | null;
  readonly latestEmote: BattleEmoteEvent | null;
}

type Listener = () => void;

function randomUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'req_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

function randomCode(length = 8): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let res = '';
  for (let i = 0; i < length; i++) {
    res += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return res;
}

const PEER_PREFIX = 'mrfz7-';
const MAX_RECONNECT_ATTEMPTS = 8;

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

function resolveDefaultSessionStorage(): OnlineSessionStorage | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
    if (typeof globalThis !== 'undefined' && 'sessionStorage' in globalThis && (globalThis as any).sessionStorage) {
      return (globalThis as any).sessionStorage as OnlineSessionStorage;
    }
  } catch {
    // 忽略无痕/受限环境下的存储访问异常
  }
  return null;
}

export class OnlineMatchController {
  private peer: Peer | null = null;
  private p2pConn: DataConnection | null = null;

  private connected = true;
  private roomCode: string | null = null;
  private pendingJoinCode: string | null = null;
  private seat: OnlineRole | null = null;
  private roomState: RoomStatePayload | null = null;
  private boardProfile: BoardProfile = getGlobalBoardProfile();
  private inGame = false;
  private matchId: string | null = null;
  private hostDeckId: string | null = null;
  private guestDeckId: string | null = null;
  private opponentConnected = false;
  private pausedForGuest = false;
  private closedReason: string | null = null;
  private errorMessage: string | null = null;

  private hostController: LocalGameController | null = null;
  private hostUnsubscribe: (() => void) | null = null;

  private latestPlayerView: PlayerView | null = null;
  private guestSnapshot: LocalGameSnapshot | null = null;
  private pendingAcks = new Map<string, (ack: ActionAck) => void>();
  private rttMs: number | null = null;
  private pendingPings = new Map<string, number>();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private latestEmote: BattleEmoteEvent | null = null;
  private lastSentEmoteAt = 0;

  private readonly turnIdleTimeoutMs: number;
  private readonly storage: OnlineSessionStorage | null;
  private turnIdleTimer: ReturnType<typeof setTimeout> | null = null;
  private turnIdleTimerKey: string | null = null;

  private intendedClosed = false;
  private hostRebindTimer: ReturnType<typeof setTimeout> | null = null;
  private hostRebindAttempts = 0;
  private guestReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private guestReconnectAttempts = 0;
  private lifecycleBound = false;

  private readonly onAppResumeEvent = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    this.handleAppResume();
  };

  private readonly listeners = new Set<Listener>();
  private cachedSnapshot: OnlineMatchSnapshot;

  constructor(options: OnlineMatchControllerOptions = {}) {
    this.turnIdleTimeoutMs = Math.max(100, options.turnIdleTimeoutMs ?? ONLINE_TURN_IDLE_TIMEOUT_MS);
    this.storage = options.storage !== undefined ? options.storage : resolveDefaultSessionStorage();
    this.cachedSnapshot = this.computeSnapshot();
    this.ensureLifecycleListeners();
    if (options.autoRestore !== false) {
      this.restorePersistedSession();
    }
  }

  private ensureLifecycleListeners(): void {
    if (this.lifecycleBound) return;
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', this.onAppResumeEvent);
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('pageshow', this.onAppResumeEvent);
      window.addEventListener('focus', this.onAppResumeEvent);
      window.addEventListener('online', this.onAppResumeEvent);
    }
    this.lifecycleBound = true;
  }

  private teardownLifecycleListeners(): void {
    if (!this.lifecycleBound) return;
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', this.onAppResumeEvent);
    }
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('pageshow', this.onAppResumeEvent);
      window.removeEventListener('focus', this.onAppResumeEvent);
      window.removeEventListener('online', this.onAppResumeEvent);
    }
    this.lifecycleBound = false;
  }

  private clearReconnectTimers(): void {
    if (this.hostRebindTimer !== null) {
      globalThis.clearTimeout(this.hostRebindTimer);
      this.hostRebindTimer = null;
    }
    if (this.guestReconnectTimer !== null) {
      globalThis.clearTimeout(this.guestReconnectTimer);
      this.guestReconnectTimer = null;
    }
  }

  private isPageHidden(): boolean {
    return typeof document !== 'undefined' && document.visibilityState === 'hidden';
  }

  private persistSession(): void {
    if (!this.storage) return;
    if (this.intendedClosed || this.closedReason || !this.roomCode || !this.seat) {
      return;
    }
    const basePayload: PersistedOnlineSession = {
      version: 1,
      roomCode: this.roomCode,
      seat: this.seat,
      roomState: this.roomState,
      boardProfile: this.boardProfile,
      inGame: this.inGame,
      matchId: this.matchId,
      hostDeckId: this.hostDeckId,
      guestDeckId: this.guestDeckId,
      latestPlayerView: this.seat === 'guest' ? this.latestPlayerView : null,
      hostGameSnapshot:
        this.seat === 'host' && this.inGame && this.hostController
          ? this.hostController.getSnapshot()
          : null,
      updatedAt: Date.now(),
    };
    try {
      this.storage.setItem(ONLINE_SESSION_STORAGE_KEY, JSON.stringify(basePayload));
    } catch {
      // 存储配额受限时降级仅保留房间元数据，确保断线重连至少能恢复房间号与席位
      try {
        this.storage.setItem(
          ONLINE_SESSION_STORAGE_KEY,
          JSON.stringify({
            ...basePayload,
            latestPlayerView: null,
            hostGameSnapshot: null,
          }),
        );
      } catch {
        // 忽略写入失败
      }
    }
  }

  private clearPersistedSession(): void {
    if (!this.storage) return;
    try {
      this.storage.removeItem(ONLINE_SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  private readPersistedSession(): PersistedOnlineSession | null {
    if (!this.storage) return null;
    try {
      const raw = this.storage.getItem(ONLINE_SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<PersistedOnlineSession> | null;
      if (!parsed || parsed.version !== 1) return null;
      if (typeof parsed.roomCode !== 'string' || !/^[A-Z0-9]{8}$/.test(parsed.roomCode)) return null;
      if (parsed.seat !== 'host' && parsed.seat !== 'guest') return null;
      if (typeof parsed.updatedAt !== 'number' || Date.now() - parsed.updatedAt > PERSISTED_SESSION_TTL_MS) {
        return null;
      }
      return parsed as PersistedOnlineSession;
    } catch {
      return null;
    }
  }

  /**
   * 网页因切出被重载或刷新后，从 sessionStorage 检测活跃 roomCode 并自动恢复连接与匹配快照
   */
  restorePersistedSession(): boolean {
    if (this.roomCode || this.intendedClosed) return false;
    const saved = this.readPersistedSession();
    if (!saved) {
      this.clearPersistedSession();
      return false;
    }

    this.intendedClosed = false;
    this.closedReason = null;
    this.errorMessage = null;
    this.roomCode = saved.roomCode;
    this.seat = saved.seat;
    this.boardProfile =
      saved.boardProfile && validateBoardProfile(saved.boardProfile).valid
        ? saved.boardProfile
        : CLASSIC_BOARD_PROFILE;
    this.inGame = Boolean(saved.inGame);
    this.matchId = saved.matchId ?? null;
    this.hostDeckId = saved.hostDeckId ?? null;
    this.guestDeckId = saved.guestDeckId ?? null;
    this.opponentConnected = false;
    this.pausedForGuest = this.seat === 'host' && this.inGame;

    if (saved.roomState) {
      this.roomState = {
        ...saved.roomState,
        code: saved.roomCode,
        started: this.inGame,
        pausedForGuest: this.pausedForGuest,
        boardProfile: this.boardProfile,
        host: {
          ...saved.roomState.host,
          connected: this.seat === 'host',
        },
        guest: saved.roomState.guest
          ? {
              ...saved.roomState.guest,
              connected: this.seat === 'guest',
            }
          : null,
      };
    }

    if (this.seat === 'host') {
      if (this.inGame && saved.hostGameSnapshot?.state && Array.isArray(saved.hostGameSnapshot.logHistory)) {
        const deckA: DeckDefinition = DEMO_DECKS.find((d) => d.deck_id === this.hostDeckId) ?? DEMO_DECKS[0]!;
        const deckB: DeckDefinition = DEMO_DECKS.find((d) => d.deck_id === this.guestDeckId) ?? DEMO_DECKS[1] ?? deckA;
        const restoredState: GameState =
          saved.hostGameSnapshot.state.card_definitions &&
          Object.keys(saved.hostGameSnapshot.state.card_definitions).length > 0
            ? saved.hostGameSnapshot.state
            : {
                ...saved.hostGameSnapshot.state,
                card_definitions: {
                  ...Object.fromEntries(DEMO_CARDS.map((c) => [c.card_id, c])),
                  [SECOND_PLAYER_ASSAULT_CARD_ID]: SECOND_PLAYER_ASSAULT_CARD_DEF,
                },
              };
        const restoredController = LocalGameController.restore(
          {
            decks: { player_a: deckA, player_b: deckB },
            cards: DEMO_CARDS,
            seed: 0,
            boardProfile: this.boardProfile,
          },
          {
            state: restoredState,
            logHistory: saved.hostGameSnapshot.logHistory,
          },
        );
        this.bindHostController(restoredController);
      }
      this.publish();
      this.openHostPeer(saved.roomCode, true);
      return true;
    }

    if (saved.latestPlayerView) {
      this.latestPlayerView = saved.latestPlayerView;
      const clientState = clientStateFromPlayerView(saved.latestPlayerView);
      this.guestSnapshot = {
        state: clientState,
        logHistory: saved.latestPlayerView.combatLog,
      };
    }
    this.publish();
    this.connectGuestPeer(saved.roomCode, true);
    return true;
  }

  /**
   * 手机浏览器切后台复制/发送房间号再切回时，唤醒被挂起的 PeerJS 信令或重建同房间号 Peer
   */
  handleAppResume(): void {
    if (this.intendedClosed || !this.roomCode || !this.seat) return;

    if (this.seat === 'host') {
      if (!this.peer || this.peer.destroyed) {
        this.hostRebindAttempts = 0;
        this.openHostPeer(this.roomCode, true);
        return;
      }
      if ((this.peer as any).disconnected) {
        try {
          this.peer.reconnect();
        } catch {
          this.openHostPeer(this.roomCode, true);
        }
      }
      return;
    }

    if (this.seat === 'guest') {
      if (!this.peer || this.peer.destroyed) {
        this.guestReconnectAttempts = 0;
        this.reconnectGuestToHost();
        return;
      }
      if ((this.peer as any).disconnected) {
        try {
          this.peer.reconnect();
        } catch {
          this.reconnectGuestToHost();
          return;
        }
      }
      if (!this.p2pConn || !this.p2pConn.open) {
        this.reconnectGuestToHost();
      }
    }
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private computeSnapshot(): OnlineMatchSnapshot {
    return {
      connected: this.connected,
      roomCode: this.roomCode,
      seat: this.seat,
      roomState: this.roomState,
      boardProfile: this.boardProfile,
      inGame: this.inGame,
      matchId: this.matchId,
      opponentConnected: this.opponentConnected,
      pausedForGuest: this.pausedForGuest,
      closedReason: this.closedReason,
      errorMessage: this.errorMessage,
      gameSnapshot: this.seat === 'host' ? (this.hostController?.getSnapshot() ?? null) : this.guestSnapshot,
      latestPlayerView: this.latestPlayerView,
      hostDeckId: this.hostDeckId,
      guestDeckId: this.guestDeckId,
      rttMs: this.rttMs,
      latestEmote: this.latestEmote,
    };
  }

  getSnapshot = (): OnlineMatchSnapshot => this.cachedSnapshot;

  clearError(): void {
    this.errorMessage = null;
    this.publish();
  }

  setError(message: string): void {
    this.errorMessage = message;
    this.publish();
  }

  private publish(): void {
    this.cachedSnapshot = this.computeSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }

  private getNowMs(): number {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  }

  private sendPing(): void {
    if (!this.p2pConn || !this.p2pConn.open || !this.opponentConnected) return;
    const pingId = randomUUID();
    const sentAt = this.getNowMs();
    for (const [id, ts] of this.pendingPings) {
      if (sentAt - ts > 15000) {
        this.pendingPings.delete(id);
      }
    }
    this.pendingPings.set(pingId, sentAt);
    this.sendP2P('net:ping', { pingId, sentAt });
  }

  private startPingLoop(): void {
    this.stopPingLoop(false);
    this.sendPing();
    this.pingTimer = globalThis.setInterval(() => {
      this.sendPing();
    }, 2500);
  }

  private stopPingLoop(clearRtt = true): void {
    if (this.pingTimer !== null) {
      globalThis.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.pendingPings.clear();
    if (clearRtt) {
      this.rttMs = null;
    }
  }

  private clearTurnIdleTimer(): void {
    if (this.turnIdleTimer !== null) {
      globalThis.clearTimeout(this.turnIdleTimer);
      this.turnIdleTimer = null;
    }
    this.turnIdleTimerKey = null;
  }

  private syncTurnIdleTimer(): void {
    if (this.seat !== 'host' || !this.inGame || !this.hostController) {
      this.clearTurnIdleTimer();
      return;
    }
    const state = this.hostController.getSnapshot().state;
    const isInteractiveTurn =
      state.phase === 'action' ||
      (state.phase === 'turn_start' && state.turn_start_prepared && state.pending_effect_choices.length > 0);
    if (!isInteractiveTurn || state.winner !== null) {
      this.clearTurnIdleTimer();
      return;
    }
    const nextKey = `${state.state_version}:${state.phase}:${state.active_player_id}:${state.turn_number}`;
    if (this.turnIdleTimerKey === nextKey && this.turnIdleTimer !== null) {
      return;
    }
    this.clearTurnIdleTimer();
    this.turnIdleTimerKey = nextKey;
    this.turnIdleTimer = globalThis.setTimeout(() => {
      this.handleTurnIdleTimeout(nextKey);
    }, this.turnIdleTimeoutMs);
  }

  private handleTurnIdleTimeout(expectedKey: string): void {
    this.turnIdleTimer = null;
    if (this.seat !== 'host' || !this.inGame || !this.hostController) return;
    let state = this.hostController.getSnapshot().state;
    const currentKey = `${state.state_version}:${state.phase}:${state.active_player_id}:${state.turn_number}`;
    if (currentKey !== expectedKey || state.winner !== null) return;

    const timedOutPlayer = state.active_player_id;
    for (let guard = 0; guard < 16; guard += 1) {
      state = this.hostController.getSnapshot().state;
      if (state.active_player_id !== timedOutPlayer || state.pending_effect_choices.length === 0) break;
      const legal = enumerateLegalActions(state, timedOutPlayer);
      const resolveChoice = legal.find((a) => a.type === 'resolve_pending_choice');
      if (!resolveChoice) break;
      const res = this.hostController.dispatch(timedOutPlayer, resolveChoice);
      if (!res.ok) break;
    }

    state = this.hostController.getSnapshot().state;
    if (state.phase === 'action' && state.active_player_id === timedOutPlayer && state.winner === null) {
      this.hostController.dispatch(timedOutPlayer, { type: 'end_action_phase' });
    }
    this.syncTurnIdleTimer();
  }

  private sendP2P(event: string, payload: unknown): void {
    if (this.p2pConn && this.p2pConn.open) {
      try {
        this.p2pConn.send({ event, payload });
      } catch (err) {
        console.warn('P2P 发送失败:', err);
      }
    }
  }

  private handleP2PMessage(data: unknown): void {
    if (typeof data !== 'object' || data === null) return;
    const { event, payload } = data as { event: string; payload: any };

    if (event === 'net:ping') {
      if (typeof payload?.pingId === 'string' && typeof payload?.sentAt === 'number') {
        this.sendP2P('net:pong', { pingId: payload.pingId, sentAt: payload.sentAt });
      }
      return;
    }

    if (event === 'net:pong') {
      const pingId = typeof payload?.pingId === 'string' ? payload.pingId : null;
      if (pingId && this.pendingPings.has(pingId)) {
        const sentAt = this.pendingPings.get(pingId)!;
        this.pendingPings.delete(pingId);
        const rtt = Math.max(1, Math.round(this.getNowMs() - sentAt));
        if (this.rttMs !== rtt) {
          this.rttMs = rtt;
          this.publish();
        }
      }
      return;
    }

    if (event === 'battle:emote') {
      if (this.inGame && this.seat && isValidBattleEmoteId(payload?.emoteId)) {
        const senderSeat: OnlineRole = this.seat === 'host' ? 'guest' : 'host';
        this.latestEmote = {
          id: typeof payload?.id === 'string' && payload.id.length > 0 ? payload.id : randomUUID(),
          emoteId: payload.emoteId,
          senderSeat,
          sentAt: typeof payload?.sentAt === 'number' ? payload.sentAt : Date.now(),
        };
        this.publish();
      }
      return;
    }

    if (this.seat === 'host') {
      if (event === 'room:join_request') {
        if (this.roomState) {
          const guestAvatarId = isValidAvatarId(payload?.avatarId)
            ? payload.avatarId
            : (this.roomState.guest?.avatarId ?? DEFAULT_AVATAR_ID);
          this.roomState = {
            ...this.roomState,
            started: this.inGame,
            pausedForGuest: false,
            boardProfile: this.boardProfile,
            guest: {
              connected: true,
              deckId: this.roomState.guest?.deckId ?? DEMO_DECKS[1]?.deck_id ?? 'PRESET-02',
              ready: this.inGame ? true : (this.roomState.guest?.ready ?? false),
              avatarId: guestAvatarId,
            },
          };
          this.opponentConnected = true;
          this.pausedForGuest = false;
          this.persistSession();
          this.publish();
          this.sendP2P('room:joined', {
            code: this.roomCode,
            seat: 'guest',
            token: 'p2p-token',
            reconnected: this.inGame,
            roomState: this.roomState,
          });
          if (this.inGame && this.hostController) {
            this.sendP2P('match:start', {
              matchId: this.matchId,
              hostDeckId: this.hostDeckId,
              guestDeckId: this.guestDeckId,
              boardProfile: this.boardProfile,
            });
            this.sendP2P('view:update', { view: this.hostController.toPlayerView('player_b') });
          }
          if (this.pingTimer === null) {
            this.startPingLoop();
          }
        }
      } else if (event === 'room:selectDeck') {
        if (this.roomState?.guest) {
          this.roomState = {
            ...this.roomState,
            guest: { ...this.roomState.guest, deckId: payload.deckId },
          };
          this.sendP2P('room:state', this.roomState);
          this.persistSession();
          this.publish();
        }
      } else if (event === 'room:ready') {
        if (this.roomState?.guest) {
          this.roomState = {
            ...this.roomState,
            guest: { ...this.roomState.guest, ready: Boolean(payload.ready) },
          };
          this.sendP2P('room:state', this.roomState);
          this.persistSession();
          this.publish();
        }
      } else if (event === 'mulligan:submit') {
        if (this.hostController) {
          this.hostController.submitMulligan('player_b', payload.selections);
        }
      } else if (event === 'action:request') {
        if (this.hostController) {
          const ack = this.hostController.submitAction('player_b', payload.request);
          this.sendP2P('action:ack', { ack });
        }
      } else if (event === 'room:leave') {
        if (this.roomState?.guest) {
          this.roomState = {
            ...this.roomState,
            guest: { ...this.roomState.guest, connected: false },
          };
        }
        this.opponentConnected = false;
        if (this.inGame) {
          this.closedReason = 'GUEST_LEFT';
        }
        this.publish();
      }
    } else {
      if (event === 'room:joined') {
        this.roomCode = payload.code;
        this.pendingJoinCode = null;
        this.guestReconnectAttempts = 0;
        this.seat = 'guest';
        this.roomState = payload.roomState;
        if (payload.roomState?.boardProfile) {
          this.boardProfile = payload.roomState.boardProfile;
        }
        this.opponentConnected = true;
        this.connected = true;
        this.closedReason = null;
        this.errorMessage = null;
        this.persistSession();
        this.publish();
        if (this.pingTimer === null) {
          this.startPingLoop();
        }
      } else if (event === 'room:state') {
        this.roomState = payload;
        if (payload?.boardProfile) {
          this.boardProfile = payload.boardProfile;
        }
        this.opponentConnected = Boolean(payload?.host?.connected ?? true);
        this.persistSession();
        this.publish();
      } else if (event === 'match:start') {
        this.matchId = payload.matchId;
        this.hostDeckId = payload.hostDeckId;
        this.guestDeckId = payload.guestDeckId;
        if (payload.boardProfile) {
          this.boardProfile = payload.boardProfile;
        }
        this.inGame = true;
        this.persistSession();
        this.publish();
      } else if (event === 'view:update') {
        this.latestPlayerView = payload.view;
        const clientState = clientStateFromPlayerView(payload.view);
        this.guestSnapshot = {
          state: clientState,
          logHistory: payload.view.combatLog,
        };
        this.persistSession();
        this.publish();
      } else if (event === 'action:ack') {
        if (this.pendingAcks.has(payload.ack.requestId)) {
          const resolve = this.pendingAcks.get(payload.ack.requestId)!;
          this.pendingAcks.delete(payload.ack.requestId);
          resolve(payload.ack);
        }
      } else if (event === 'room:closed') {
        this.intendedClosed = true;
        this.clearReconnectTimers();
        this.clearPersistedSession();
        this.closedReason = payload.reason;
        this.inGame = false;
        this.publish();
      }
    }
  }

  private scheduleHostRebind(code: string, delayMs: number): void {
    if (this.hostRebindTimer !== null || this.intendedClosed || this.roomCode !== code) return;
    this.hostRebindTimer = globalThis.setTimeout(() => {
      this.hostRebindTimer = null;
      if (this.intendedClosed || this.seat !== 'host' || this.roomCode !== code) return;
      if (!this.peer || this.peer.destroyed) {
        this.openHostPeer(code, true);
      } else if ((this.peer as any).disconnected) {
        try {
          this.peer.reconnect();
        } catch {
          this.openHostPeer(code, true);
        }
      }
    }, delayMs);
  }

  private openHostPeer(code: string, isRebind: boolean): void {
    this.cleanupPeer();
    if (isRebind) {
      this.roomCode = code;
      this.seat = 'host';
    }
    const peerId = PEER_PREFIX + code.toLowerCase();

    try {
      const peer = new Peer(peerId, {
        debug: 1,
        config: { iceServers: ICE_SERVERS },
      });
      this.peer = peer;

      peer.on('open', () => {
        if (this.peer !== peer) return;
        this.roomCode = code;
        this.seat = 'host';
        this.connected = true;
        this.errorMessage = null;
        this.hostRebindAttempts = 0;

        if (isRebind && this.roomState && this.roomState.code === code) {
          this.roomState = {
            ...this.roomState,
            started: this.inGame,
            boardProfile: this.boardProfile,
            host: { ...this.roomState.host, connected: true },
          };
        } else {
          this.roomState = {
            code,
            started: this.inGame,
            pausedForGuest: this.pausedForGuest,
            boardProfile: this.boardProfile,
            host: {
              connected: true,
              deckId: DEMO_DECKS[0]?.deck_id ?? 'PRESET-01',
              ready: false,
              avatarId: getActiveAvatarId(),
            },
            guest: null,
          };
        }
        this.persistSession();
        this.publish();
      });

      peer.on('connection', (conn) => {
        if (this.peer !== peer) return;
        if (this.p2pConn && this.p2pConn !== conn) {
          try {
            (this.p2pConn as any).removeAllListeners?.();
            this.p2pConn.close();
          } catch {}
        }
        this.p2pConn = conn;

        const onConnected = () => {
          if (this.p2pConn !== conn) return;
          this.opponentConnected = true;
          this.pausedForGuest = false;
          if (this.roomState) {
            this.roomState = {
              ...this.roomState,
              started: this.inGame,
              pausedForGuest: false,
              boardProfile: this.boardProfile,
              guest: {
                connected: true,
                deckId: this.roomState.guest?.deckId ?? DEMO_DECKS[1]?.deck_id ?? 'PRESET-02',
                ready: this.inGame ? true : (this.roomState.guest?.ready ?? false),
                avatarId: this.roomState.guest?.avatarId ?? DEFAULT_AVATAR_ID,
              },
            };
          }
          this.persistSession();
          this.publish();

          try {
            conn.send({
              event: 'room:joined',
              payload: {
                code,
                seat: 'guest',
                token: 'p2p-token',
                reconnected: this.inGame,
                roomState: this.roomState,
              },
            });
            if (this.inGame && this.hostController) {
              conn.send({
                event: 'match:start',
                payload: {
                  matchId: this.matchId,
                  hostDeckId: this.hostDeckId,
                  guestDeckId: this.guestDeckId,
                  boardProfile: this.boardProfile,
                },
              });
              conn.send({
                event: 'view:update',
                payload: { view: this.hostController.toPlayerView('player_b') },
              });
            }
          } catch (e) {
            console.warn('向访客同步房间信息失败:', e);
          }
          this.startPingLoop();
        };

        if (conn.open) {
          onConnected();
        } else {
          conn.on('open', onConnected);
        }

        conn.on('data', (data) => {
          if (this.p2pConn !== conn) return;
          this.handleP2PMessage(data);
        });

        conn.on('close', () => {
          if (this.p2pConn !== conn) return;
          this.stopPingLoop(true);
          this.opponentConnected = false;
          if (this.inGame) {
            this.pausedForGuest = true;
          }
          if (this.roomState?.guest) {
            this.roomState = {
              ...this.roomState,
              pausedForGuest: this.inGame,
              guest: { ...this.roomState.guest, connected: false },
            };
          }
          this.publish();
        });

        conn.on('error', (err) => {
          console.warn('P2P 连接异常:', err);
        });
      });

      peer.on('disconnected', () => {
        if (this.peer !== peer) return;
        this.connected = false;
        this.publish();
        if (!this.intendedClosed && this.roomCode === code) {
          if (!this.isPageHidden()) {
            try {
              peer.reconnect();
            } catch {
              this.scheduleHostRebind(code, 800);
            }
          }
          this.scheduleHostRebind(code, 1500);
        }
      });

      peer.on('close', () => {
        if (this.peer !== peer) return;
        this.connected = false;
        this.publish();
        if (!this.intendedClosed && this.roomCode === code && this.hostRebindAttempts < MAX_RECONNECT_ATTEMPTS) {
          this.hostRebindAttempts += 1;
          this.scheduleHostRebind(code, 700 * this.hostRebindAttempts);
        }
      });

      peer.on('error', (err) => {
        if (this.peer !== peer) return;
        console.error('PeerJS 错误:', err);
        if (err.type === 'unavailable-id') {
          if (!isRebind && this.roomCode !== code) {
            this.createRoom();
          } else if (!this.intendedClosed && this.hostRebindAttempts < MAX_RECONNECT_ATTEMPTS) {
            this.hostRebindAttempts += 1;
            this.scheduleHostRebind(code, 900);
          } else {
            this.errorMessage = '房主信令重连冲突，请稍后重试或重新创建房间。';
            this.publish();
          }
          return;
        }

        if (
          err.type === 'network' ||
          err.type === 'server-error' ||
          err.type === 'socket-error' ||
          err.type === 'socket-closed'
        ) {
          this.connected = false;
          this.publish();
          if (!this.intendedClosed && this.roomCode === code && this.hostRebindAttempts < MAX_RECONNECT_ATTEMPTS) {
            this.hostRebindAttempts += 1;
            this.scheduleHostRebind(code, 1000 * this.hostRebindAttempts);
          }
          return;
        }

        this.errorMessage = `P2P 信号服务异常（${err.type}）。请稍后重试。`;
        this.publish();
      });
    } catch (err) {
      this.errorMessage = `创建 P2P 房间失败：${err instanceof Error ? err.message : String(err)}`;
      this.publish();
    }
  }

  createRoom(): void {
    this.ensureLifecycleListeners();
    this.intendedClosed = false;
    this.hostRebindAttempts = 0;
    this.clearReconnectTimers();
    this.clearPersistedSession();
    this.cleanupPeer();
    this.boardProfile = getGlobalBoardProfile();
    this.errorMessage = null;
    this.publish();

    const code = randomCode(8);
    this.openHostPeer(code, false);
  }

  private scheduleGuestReconnect(code: string, delayMs: number): void {
    if (this.guestReconnectTimer !== null || this.intendedClosed || this.closedReason) return;
    this.guestReconnectTimer = globalThis.setTimeout(() => {
      this.guestReconnectTimer = null;
      if (this.intendedClosed || this.closedReason || this.seat !== 'guest' || this.roomCode !== code) return;
      this.reconnectGuestToHost();
    }, delayMs);
  }

  private connectGuestPeer(formatted: string, isReconnect: boolean): void {
    const targetPeerId = PEER_PREFIX + formatted.toLowerCase();

    try {
      const peer = new Peer({
        debug: 1,
        config: { iceServers: ICE_SERVERS },
      });
      this.peer = peer;

      const openConnection = () => {
        if (this.peer !== peer) return;
        const conn = peer.connect(targetPeerId, { reliable: true });
        this.p2pConn = conn;

        const onConnOpen = () => {
          if (this.p2pConn !== conn) return;
          this.connected = true;
          this.opponentConnected = true;
          this.guestReconnectAttempts = 0;
          this.errorMessage = null;
          this.publish();
          try {
            conn.send({
              event: 'room:join_request',
              payload: { code: formatted, avatarId: getActiveAvatarId() },
            });
          } catch (e) {
            console.warn('向房主发送加入请求失败:', e);
          }
          this.startPingLoop();
        };

        if (conn.open) {
          onConnOpen();
        } else {
          conn.on('open', onConnOpen);
        }

        conn.on('data', (data) => {
          if (this.p2pConn !== conn) return;
          this.handleP2PMessage(data);
        });

        conn.on('close', () => {
          if (this.p2pConn !== conn) return;
          this.stopPingLoop(true);
          this.opponentConnected = false;
          if (!this.intendedClosed && !this.closedReason && this.seat === 'guest' && this.roomCode === formatted) {
            if (!this.isPageHidden() && this.guestReconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
              this.guestReconnectAttempts += 1;
              this.scheduleGuestReconnect(formatted, 800 * this.guestReconnectAttempts);
            }
          }
          this.publish();
        });

        conn.on('error', (err) => {
          console.warn('P2P 访客连接异常:', err);
        });
      };

      peer.on('open', openConnection);

      peer.on('disconnected', () => {
        if (this.peer !== peer) return;
        this.connected = false;
        this.publish();
        if (!this.intendedClosed && !this.isPageHidden()) {
          try {
            peer.reconnect();
          } catch {}
        }
      });

      peer.on('error', (err) => {
        if (this.peer !== peer) return;
        console.error('Peer 加入房间错误:', err);
        if (err.type === 'peer-unavailable') {
          if (isReconnect && this.seat === 'guest' && this.roomCode === formatted) {
            if (this.guestReconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
              this.guestReconnectAttempts += 1;
              this.scheduleGuestReconnect(formatted, 1200);
              return;
            }
            this.closedReason = 'HOST_LEFT';
            this.inGame = false;
            this.clearPersistedSession();
          } else {
            this.pendingJoinCode = null;
            this.errorMessage = `未找到房间「${formatted}」。请确认房主已创建房间并在等待大厅中。`;
          }
        } else {
          this.errorMessage = `P2P 直连失败（${err.type}）。请检查网络连接后重试。`;
        }
        this.publish();
      });
    } catch (err) {
      this.errorMessage = `连接 P2P 失败：${err instanceof Error ? err.message : String(err)}`;
      this.publish();
    }
  }

  private reconnectGuestToHost(): void {
    const code = this.roomCode ?? this.pendingJoinCode;
    if (!code || this.intendedClosed || this.closedReason) return;
    if (this.p2pConn && this.p2pConn.open) return;
    if (this.peer && !this.peer.destroyed && !(this.peer as any).disconnected) {
      const targetPeerId = PEER_PREFIX + code.toLowerCase();
      try {
        if (this.p2pConn) {
          (this.p2pConn as any).removeAllListeners?.();
          this.p2pConn.close();
          this.p2pConn = null;
        }
        const peer = this.peer;
        const conn = peer.connect(targetPeerId, { reliable: true });
        this.p2pConn = conn;
        const onConnOpen = () => {
          if (this.p2pConn !== conn) return;
          this.connected = true;
          this.opponentConnected = true;
          this.guestReconnectAttempts = 0;
          this.errorMessage = null;
          this.publish();
          try {
            conn.send({
              event: 'room:join_request',
              payload: { code, avatarId: getActiveAvatarId() },
            });
          } catch {}
          this.startPingLoop();
        };
        if (conn.open) {
          onConnOpen();
        } else {
          conn.on('open', onConnOpen);
        }
        conn.on('data', (data) => {
          if (this.p2pConn !== conn) return;
          this.handleP2PMessage(data);
        });
        conn.on('close', () => {
          if (this.p2pConn !== conn) return;
          this.stopPingLoop(true);
          this.opponentConnected = false;
          if (!this.intendedClosed && !this.closedReason && this.seat === 'guest' && this.roomCode === code) {
            if (!this.isPageHidden() && this.guestReconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
              this.guestReconnectAttempts += 1;
              this.scheduleGuestReconnect(code, 800 * this.guestReconnectAttempts);
            }
          }
          this.publish();
        });
        return;
      } catch {}
    }

    this.cleanupPeer();
    this.connectGuestPeer(code, true);
  }

  joinRoom(code: string): void {
    this.ensureLifecycleListeners();
    this.intendedClosed = false;
    this.guestReconnectAttempts = 0;
    this.clearReconnectTimers();
    this.clearPersistedSession();
    this.cleanupPeer();
    this.closedReason = null;
    this.errorMessage = null;
    this.publish();

    const formatted = code.trim().toUpperCase();
    if (formatted.length !== 8) {
      this.errorMessage = '房间码必须是 8 位字符。';
      this.publish();
      return;
    }

    this.pendingJoinCode = formatted;
    this.connectGuestPeer(formatted, false);
  }

  private bindHostController(controller: LocalGameController): void {
    if (this.hostUnsubscribe) {
      this.hostUnsubscribe();
      this.hostUnsubscribe = null;
    }
    this.hostController = controller;
    this.hostUnsubscribe = controller.subscribe(() => {
      const guestView = controller.toPlayerView('player_b');
      this.sendP2P('view:update', { view: guestView });
      this.syncTurnIdleTimer();
      this.persistSession();
      this.publish();
    });
    this.syncTurnIdleTimer();
  }

  private initHostGame(hostDeckId: string | null, guestDeckId: string | null): void {
    const deckA: DeckDefinition = DEMO_DECKS.find((d) => d.deck_id === hostDeckId) ?? DEMO_DECKS[0]!;
    const deckB: DeckDefinition = DEMO_DECKS.find((d) => d.deck_id === guestDeckId) ?? DEMO_DECKS[1] ?? deckA;
    const seed = randomSeed();

    const controller = LocalGameController.create({
      decks: { player_a: deckA, player_b: deckB },
      cards: DEMO_CARDS,
      seed,
      boardProfile: this.boardProfile,
    });
    this.bindHostController(controller);

    const initialGuestView = controller.toPlayerView('player_b');
    this.sendP2P('view:update', { view: initialGuestView });
    this.persistSession();
  }

  setBoardProfile(profile: BoardProfile): void {
    if (this.seat !== 'host') return;
    const check = validateBoardProfile(profile);
    if (!check.valid) {
      this.errorMessage = check.errors[0] ?? '棋盘配置不合法。';
      this.publish();
      return;
    }
    this.boardProfile = profile;
    setGlobalBoardProfile(profile);
    if (this.roomState) {
      this.roomState = { ...this.roomState, boardProfile: profile };
      this.sendP2P('room:state', this.roomState);
    }
    this.persistSession();
    this.publish();
  }

  selectDeck(deckId: string): void {
    if (!this.roomState) return;
    if (this.seat === 'host') {
      this.roomState = { ...this.roomState, host: { ...this.roomState.host, deckId } };
      this.sendP2P('room:state', this.roomState);
      this.persistSession();
      this.publish();
    } else if (this.seat === 'guest') {
      this.roomState = { ...this.roomState, guest: this.roomState.guest ? { ...this.roomState.guest, deckId } : null };
      this.sendP2P('room:selectDeck', { deckId });
      this.persistSession();
      this.publish();
    }
  }

  setReady(ready: boolean): void {
    if (!this.roomState) return;
    if (this.seat === 'host') {
      this.roomState = { ...this.roomState, host: { ...this.roomState.host, ready } };
      this.sendP2P('room:state', this.roomState);
      this.persistSession();
      this.publish();
    } else if (this.seat === 'guest') {
      this.roomState = { ...this.roomState, guest: this.roomState.guest ? { ...this.roomState.guest, ready } : null };
      this.sendP2P('room:ready', { ready });
      this.persistSession();
      this.publish();
    }
  }

  startMatch(): void {
    if (this.seat !== 'host') return;
    const matchId = randomUUID();
    this.matchId = matchId;
    this.hostDeckId = this.roomState?.host.deckId ?? DEMO_DECKS[0]?.deck_id ?? null;
    this.guestDeckId = this.roomState?.guest?.deckId ?? DEMO_DECKS[1]?.deck_id ?? null;
    this.latestEmote = null;
    this.lastSentEmoteAt = 0;
    this.inGame = true;
    this.initHostGame(this.hostDeckId, this.guestDeckId);
    this.sendP2P('match:start', {
      matchId,
      hostDeckId: this.hostDeckId,
      guestDeckId: this.guestDeckId,
      boardProfile: this.boardProfile,
    });
    this.persistSession();
    this.publish();
  }

  sendEmote(emoteId: BattleEmoteId): boolean {
    if (!this.inGame || !this.seat || !isValidBattleEmoteId(emoteId)) return false;
    const now = Date.now();
    if (now - this.lastSentEmoteAt < 1000) return false;
    this.lastSentEmoteAt = now;
    const emoteEvent: BattleEmoteEvent = {
      id: randomUUID(),
      emoteId,
      senderSeat: this.seat,
      sentAt: now,
    };
    this.latestEmote = emoteEvent;
    this.sendP2P('battle:emote', emoteEvent);
    this.publish();
    return true;
  }

  submitMulligan(selections: readonly CardInstanceId[]): ActionResult {
    if (this.seat === 'host') {
      if (!this.hostController) return { ok: false, reason: '房主对局未就绪。' };
      return this.hostController.submitMulligan('player_a', selections);
    }
    this.sendP2P('mulligan:submit', { selections });
    return { ok: true };
  }

  async dispatchAction(action: GameAction): Promise<ActionResult> {
    if (this.seat === 'host') {
      if (!this.hostController) return { ok: false, reason: '房主对局未就绪。' };
      const actor: PlayerId = 'player_a';
      return this.hostController.dispatch(actor, action);
    }

    if (!this.latestPlayerView) return { ok: false, reason: '尚未接收到有效视图。' };

    const requestId = randomUUID();
    const request: ActionRequest = {
      requestId,
      expectedStateVersion: this.latestPlayerView.stateVersion,
      action,
    };

    return new Promise<ActionResult>((resolve) => {
      const timer = setTimeout(() => {
        if (this.pendingAcks.has(requestId)) {
          this.pendingAcks.delete(requestId);
          resolve({ ok: false, reason: '等待房主确认操作超时。' });
        }
      }, 5000);

      this.pendingAcks.set(requestId, (ack) => {
        clearTimeout(timer);
        resolve({ ok: ack.ok, reason: ack.reason });
      });

      this.sendP2P('action:request', { request });
    });
  }

  private cleanupPeer(): void {
    this.stopPingLoop(true);
    if (this.p2pConn) {
      try {
        (this.p2pConn as any).removeAllListeners?.();
        this.p2pConn.close();
      } catch {}
      this.p2pConn = null;
    }
    if (this.peer) {
      try {
        (this.peer as any).removeAllListeners?.();
        this.peer.destroy();
      } catch {}
      this.peer = null;
    }
  }

  leaveRoom(): void {
    this.intendedClosed = true;
    this.clearReconnectTimers();
    this.clearPersistedSession();
    if (this.seat === 'host') {
      this.sendP2P('room:closed', { reason: 'HOST_LEFT' });
    } else if (this.seat === 'guest') {
      this.sendP2P('room:leave', {});
    }
    this.resetRoom();
  }

  private resetRoom(): void {
    this.intendedClosed = true;
    this.clearReconnectTimers();
    this.clearTurnIdleTimer();
    this.clearPersistedSession();
    this.stopPingLoop(true);
    if (this.hostUnsubscribe) {
      this.hostUnsubscribe();
      this.hostUnsubscribe = null;
    }
    this.hostController = null;
    this.latestPlayerView = null;
    this.guestSnapshot = null;
    this.roomCode = null;
    this.pendingJoinCode = null;
    this.seat = null;
    this.roomState = null;
    this.boardProfile = getGlobalBoardProfile();
    this.inGame = false;
    this.matchId = null;
    this.opponentConnected = false;
    this.pausedForGuest = false;
    this.closedReason = null;
    this.errorMessage = null;
    this.latestEmote = null;
    this.lastSentEmoteAt = 0;
    this.pendingAcks.clear();
    this.cleanupPeer();
    this.publish();
  }

  disconnect(): void {
    this.resetRoom();
    this.cleanupPeer();
    this.teardownLifecycleListeners();
    this.publish();
  }
}
