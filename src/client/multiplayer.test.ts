import { afterEach, describe, expect, it, vi } from 'vitest';
import { clientStateFromPlayerView } from './playerView';
import { LocalGameController } from './localGameController';
import { enumerateLegalActions } from '../game/legal-actions';
import { getEffectiveDeployCost } from '../game/engine';
import { loadDemoData } from '../data/load-card-data';
import type { CardId, CardInstanceId, Cost } from '../game/types';

const loaded = loadDemoData();
const [deckA, deckB] = loaded.decks;

afterEach(() => {
  vi.useRealTimers();
});

describe('clientStateFromPlayerView projection', () => {
  it('projects PlayerView into a valid client GameState without leaking opponent private cards', () => {
    const controller = LocalGameController.create({
      decks: { player_a: deckA!, player_b: deckB! },
      cards: loaded.validCards,
      seed: 12345,
    });
    controller.submitMulligan('player_a', []);
    controller.submitMulligan('player_b', []);

    const guestView = controller.toPlayerView('player_b');
    const clientState = clientStateFromPlayerView(guestView);

    expect(clientState.rules_version).toBe('1.1');
    expect(clientState.state_version).toBe(guestView.stateVersion);
    expect(clientState.active_player_id).toBe(guestView.activePlayerId);
    expect(clientState.phase).toBe(guestView.phase);

    // Guest's own hand is visible
    expect(clientState.players.player_b.hand.length).toBe(guestView.hand.length);
    for (const card of guestView.hand) {
      expect(clientState.card_instances[card.instanceId]).toBeDefined();
      expect(clientState.card_instances[card.instanceId]?.zone).toBe('hand');
    }

    // Opponent's hand cards are masked (zero instances exposed in clientState)
    for (const cardId of clientState.players.player_a.hand) {
      expect(clientState.card_instances[cardId]).toBeUndefined();
    }

    // Board units are all available in clientState
    for (const unit of guestView.units) {
      const instance = clientState.card_instances[unit.cardInstanceId];
      expect(instance).toBeDefined();
      expect(instance?.operator_combat?.current_hp).toBe(unit.hp);
      expect(instance?.operator_combat?.current_sp).toBe(unit.sp);
    }

    // Legal action enumeration on clientState works without throwing
    const guestActions = enumerateLegalActions(clientState, 'player_b');
    expect(Array.isArray(guestActions)).toBe(true);
  });

  it('syncs redeployCdRemaining and facilityFirstDeployDiscountUsedTurn into clientState', () => {
    const controller = LocalGameController.create({
      decks: { player_a: deckA!, player_b: deckB! },
      cards: loaded.validCards,
      seed: 54321,
    });
    controller.submitMulligan('player_a', []);
    controller.submitMulligan('player_b', []);

    const rawState = controller.getSnapshot().state;
    const guestHandOpId = rawState.players.player_b.hand.find(
      (id) => rawState.card_definitions[rawState.card_instances[id]!.card_id]?.card_type === 'operator',
    )!;
    const guestOpDef = rawState.card_definitions[rawState.card_instances[guestHandOpId]!.card_id]!;
    const expectedReducedCost = Math.max(0, guestOpDef.cost - 2);

    // 注入再部署冷却与临时减费 Buff，验证客机 PlayerView 与 clientStateFromPlayerView 完整保留两者
    (controller as any).state = {
      ...rawState,
      players: {
        ...rawState.players,
        player_b: {
          ...rawState.players.player_b,
          cost: 6 as Cost,
          next_deploy_discounts: [
            { amount: 2, expires_player: 'player_b', source: 'DEMO-TAC-V2-002' },
          ],
          facility_first_deploy_discount_used_turn: rawState.turn_number,
        },
      },
      card_instances: {
        ...rawState.card_instances,
        [guestHandOpId]: {
          ...rawState.card_instances[guestHandOpId]!,
          operator_lifecycle: {
            redeploy_cd_remaining: 2,
            redeploy_cd_applied_owner_turn_index: 1,
            has_deployed_before: true,
            entered_battle_this_owner_turn: false,
            once_per_game_flags: {},
          },
        },
      },
    };

    const guestView = controller.toPlayerView('player_b');
    const viewedHandCard = guestView.hand.find((h) => h.instanceId === guestHandOpId)!;
    expect(viewedHandCard.redeployCdRemaining).toBe(2);
    expect(guestView.players.player_b.facilityFirstDeployDiscountUsedTurn).toBe(rawState.turn_number);

    const clientState = clientStateFromPlayerView(guestView);
    expect(clientState.card_instances[guestHandOpId]?.operator_lifecycle?.redeploy_cd_remaining).toBe(2);
    expect(clientState.card_instances[guestHandOpId]?.operator_lifecycle?.has_deployed_before).toBe(true);
    expect(clientState.players.player_b.facility_first_deploy_discount_used_turn).toBe(rawState.turn_number);
    expect(getEffectiveDeployCost(clientState, 'player_b', guestOpDef.cost).finalCost).toBe(expectedReducedCost);
  });
});

describe('P2P 延迟 (RTT) 质量分级与心跳计算', () => {
  it('getConnectionQuality maps RTT thresholds and connection states accurately', async () => {
    const { getConnectionQuality } = await import('../components/online/LatencyIndicator');

    expect(getConnectionQuality(35, false, false).tier).toBe('offline');
    expect(getConnectionQuality(null, true, false).tier).toBe('waiting');
    expect(getConnectionQuality(null, true, true).tier).toBe('measuring');
    expect(getConnectionQuality(28, true, true)).toMatchObject({ tier: 'excellent', label: '极佳', activeBars: 4 });
    expect(getConnectionQuality(95, true, true)).toMatchObject({ tier: 'good', label: '良好', activeBars: 3 });
    expect(getConnectionQuality(180, true, true)).toMatchObject({ tier: 'fair', label: '一般', activeBars: 2 });
    expect(getConnectionQuality(310, true, true)).toMatchObject({ tier: 'poor', label: '较差', activeBars: 1 });
  });

  it('OnlineMatchController exchanges net:ping / net:pong and updates rttMs in snapshot', async () => {
    const { OnlineMatchController } = await import('./onlineMatchController');
    const ctrl = new OnlineMatchController();
    const sent: Array<{ event: string; payload: any }> = [];

    (ctrl as any).p2pConn = {
      open: true,
      send: (msg: any) => sent.push(msg),
      close: () => {},
    };
    (ctrl as any).opponentConnected = true;

    // 1. Incoming ping from peer triggers immediate pong echo
    (ctrl as any).handleP2PMessage({
      event: 'net:ping',
      payload: { pingId: 'peer-ping-1', sentAt: 1000 },
    });
    expect(sent).toContainEqual({
      event: 'net:pong',
      payload: { pingId: 'peer-ping-1', sentAt: 1000 },
    });

    // 2. Outgoing ping + matching pong populates rttMs
    (ctrl as any).sendPing();
    const outboundPing = sent.find((m) => m.event === 'net:ping');
    expect(outboundPing).toBeDefined();

    // Simulate 36ms elapsed since outboundPing was recorded
    (ctrl as any).pendingPings.set(outboundPing!.payload.pingId, (ctrl as any).getNowMs() - 36);
    (ctrl as any).handleP2PMessage({
      event: 'net:pong',
      payload: outboundPing!.payload,
    });

    const snap = ctrl.getSnapshot();
    expect(snap.rttMs).toBeGreaterThanOrEqual(35);
    expect(snap.rttMs).toBeLessThanOrEqual(100);

    // 3. Disconnecting resets rttMs back to null
    ctrl.disconnect();
    expect(ctrl.getSnapshot().rttMs).toBeNull();
  });

  it('OnlineMatchController sends and receives preset emotes with validation and cooldown', async () => {
    const { OnlineMatchController } = await import('./onlineMatchController');
    const ctrl = new OnlineMatchController();
    const sent: Array<{ event: string; payload: any }> = [];

    (ctrl as any).p2pConn = {
      open: true,
      send: (msg: any) => sent.push(msg),
      close: () => {},
    };
    (ctrl as any).inGame = true;
    (ctrl as any).seat = 'host';
    (ctrl as any).opponentConnected = true;

    expect(ctrl.sendEmote('nice')).toBe(true);
    expect(sent.some((m) => m.event === 'battle:emote' && m.payload.emoteId === 'nice')).toBe(true);
    expect(ctrl.getSnapshot().latestEmote).toMatchObject({
      emoteId: 'nice',
      senderSeat: 'host',
    });

    // Spam within 1s cooldown is blocked
    expect(ctrl.sendEmote('think')).toBe(false);

    // Receiving an emote from peer sets senderSeat to the opposite seat ('guest') even if spoofed
    (ctrl as any).handleP2PMessage({
      event: 'battle:emote',
      payload: { id: 'remote-1', emoteId: 'think', senderSeat: 'host', sentAt: 12345 },
    });
    expect(ctrl.getSnapshot().latestEmote).toMatchObject({
      id: 'remote-1',
      emoteId: 'think',
      senderSeat: 'guest',
    });

    // Invalid emote ID is ignored
    (ctrl as any).handleP2PMessage({
      event: 'battle:emote',
      payload: { id: 'bad-1', emoteId: 'unknown_emote' },
    });
    expect(ctrl.getSnapshot().latestEmote?.id).toBe('remote-1');

    ctrl.disconnect();
  });
});

describe('移动端切后台房号保活与隐藏 64 秒防卡死计时器', () => {
  it('房主或访客在手机切后台唤醒时保留房间状态并重连信令，仅显式 room:closed 才会关闭房间', async () => {
    const { OnlineMatchController } = await import('./onlineMatchController');

    // 1. 房主切后台重连唤醒
    const hostCtrl = new OnlineMatchController();
    const reconnectSpy = vi.fn();
    (hostCtrl as any).seat = 'host';
    (hostCtrl as any).roomCode = 'ABCD2345';
    (hostCtrl as any).roomState = {
      code: 'ABCD2345',
      started: false,
      pausedForGuest: false,
      host: { connected: true, deckId: deckA!.deck_id, ready: false },
      guest: null,
    };
    (hostCtrl as any).peer = {
      destroyed: false,
      disconnected: true,
      reconnect: reconnectSpy,
      destroy: vi.fn(),
    };
    (hostCtrl as any).publish();

    hostCtrl.handleAppResume();
    expect(reconnectSpy).toHaveBeenCalledTimes(1);
    expect(hostCtrl.getSnapshot().roomCode).toBe('ABCD2345');
    expect(hostCtrl.getSnapshot().closedReason).toBeNull();
    hostCtrl.disconnect();

    // 2. 访客短时断连切回时尝试 reconnectGuestToHost，不误触发 HOST_LEFT
    const guestCtrl = new OnlineMatchController();
    const connectSpy = vi.fn(() => ({
      open: false,
      on: vi.fn(),
      send: vi.fn(),
      close: vi.fn(),
    }));
    (guestCtrl as any).seat = 'guest';
    (guestCtrl as any).roomCode = 'ABCD2345';
    (guestCtrl as any).inGame = true;
    (guestCtrl as any).peer = {
      destroyed: false,
      disconnected: false,
      connect: connectSpy,
      destroy: vi.fn(),
    };
    (guestCtrl as any).p2pConn = { open: false, close: vi.fn() };
    (guestCtrl as any).publish();

    guestCtrl.handleAppResume();
    expect(connectSpy).toHaveBeenCalledWith('mrfz7-abcd2345', { reliable: true });
    expect(guestCtrl.getSnapshot().closedReason).toBeNull();
    expect(guestCtrl.getSnapshot().roomCode).toBe('ABCD2345');

    // 3. 收到房主显式退房 room:closed 才会标记 HOST_LEFT
    (guestCtrl as any).handleP2PMessage({
      event: 'room:closed',
      payload: { reason: 'HOST_LEFT' },
    });
    expect(guestCtrl.getSnapshot().closedReason).toBe('HOST_LEFT');
    expect(guestCtrl.getSnapshot().inGame).toBe(false);
    guestCtrl.disconnect();
  });

  it('内置 64 秒防卡死计时器：不暴露 UI 倒计时、仅有效操作重置计时、超时自动跳过当前玩家回合', async () => {
    vi.useFakeTimers();
    const { OnlineMatchController, ONLINE_TURN_IDLE_TIMEOUT_MS } = await import('./onlineMatchController');
    expect(ONLINE_TURN_IDLE_TIMEOUT_MS).toBe(64_000);

    const ctrl = new OnlineMatchController({ turnIdleTimeoutMs: 64_000 });
    const sent: Array<{ event: string; payload: any }> = [];
    (ctrl as any).seat = 'host';
    (ctrl as any).roomCode = 'ROOM6464';
    (ctrl as any).inGame = true;
    (ctrl as any).opponentConnected = true;
    (ctrl as any).p2pConn = {
      open: true,
      send: (msg: any) => sent.push(msg),
      close: () => {},
    };
    (ctrl as any).initHostGame(deckA!.deck_id, deckB!.deck_id);

    // 完成双方换牌，进入首位玩家的 action 阶段
    ctrl.submitMulligan([]);
    (ctrl as any).hostController.submitMulligan('player_b', []);

    const snapAtStart = ctrl.getSnapshot();
    const initialState = snapAtStart.gameSnapshot!.state;
    expect(initialState.phase).toBe('action');
    const firstActive = initialState.active_player_id;
    const firstTurn = initialState.turn_number;

    // 确认 OnlineMatchSnapshot 不包含任何计时器/倒计时暴露给 UI
    expect(Object.keys(snapAtStart).some((k) => /timer|countdown|idle|deadline/i.test(k))).toBe(false);

    // 1. 30 秒后发送表情、心跳、以及非法操作均不得重置 64 秒计时器
    vi.advanceTimersByTime(30_000);
    ctrl.sendEmote('nice');
    (ctrl as any).handleP2PMessage({
      event: 'net:ping',
      payload: { pingId: 'p1', sentAt: 100 },
    });
    const invalidRes = (ctrl as any).hostController.dispatch(firstActive, {
      type: 'play_card',
      card_instance_id: 'non-existent-card' as CardInstanceId,
    });
    expect(invalidRes.ok).toBe(false);

    // 再推进 34 秒（累计 64 秒）：应自动跳过 firstActive 回合，轮到另一名玩家
    vi.advanceTimersByTime(34_000);
    const afterTimeoutState = ctrl.getSnapshot().gameSnapshot!.state;
    expect(
      afterTimeoutState.active_player_id !== firstActive || afterTimeoutState.turn_number > firstTurn,
    ).toBe(true);

    // 2. 有效状态变更操作（例如打出费用许可的手牌或切换费用后部署）会重置 64 秒计时
    const secondActive = afterTimeoutState.active_player_id;
    const secondTurn = afterTimeoutState.turn_number;
    vi.advanceTimersByTime(50_000);
    expect(ctrl.getSnapshot().gameSnapshot!.state.active_player_id).toBe(secondActive);

    // 为当前玩家注入一张 1 费「战术分析」并执行合法打出，触发有效状态变更
    const hc = (ctrl as any).hostController;
    const st = hc.getSnapshot().state;
    const tacDef = loaded.validCards.find((c) => c.card_id === ('DEMO-TAC-V2-021' as CardId))!;
    const tacId = 'idle-reset-tac' as CardInstanceId;
    hc.state = {
      ...st,
      card_definitions: { ...st.card_definitions, [tacDef.card_id]: tacDef },
      card_instances: {
        ...st.card_instances,
        [tacId]: {
          card_instance_id: tacId,
          card_id: tacDef.card_id,
          owner_id: secondActive,
          controller_id: secondActive,
          zone: 'hand',
          board_half: null,
          lane: null,
          position: null,
          slot_index: null,
        },
      },
      players: {
        ...st.players,
        [secondActive]: {
          ...st.players[secondActive],
          cost: 5 as Cost,
          hand: [...st.players[secondActive].hand, tacId],
        },
      },
    };
    const validPlay = hc.dispatch(secondActive, { type: 'play_card', card_instance_id: tacId });
    expect(validPlay.ok).toBe(true);

    // 有效操作后推进 20 秒（距回合开始已 70 秒，但距上次有效操作仅 20 秒），不应跳回合
    vi.advanceTimersByTime(20_000);
    expect(ctrl.getSnapshot().gameSnapshot!.state.active_player_id).toBe(secondActive);
    expect(ctrl.getSnapshot().gameSnapshot!.state.turn_number).toBe(secondTurn);

    // 再推进 44 秒（距上次有效操作满 64 秒），应触发超时跳过
    vi.advanceTimersByTime(44_000);
    const afterSecondTimeout = ctrl.getSnapshot().gameSnapshot!.state;
    expect(
      afterSecondTimeout.active_player_id !== secondActive || afterSecondTimeout.turn_number > secondTurn,
    ).toBe(true);

    ctrl.disconnect();
  });
});

describe('sessionStorage 房间持久化与页面重载自动重连恢复', () => {
  function createMemoryStorage() {
    const map = new Map<string, string>();
    return {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value);
      },
      removeItem: (key: string) => {
        map.delete(key);
      },
      rawMap: map,
    };
  }

  it('访客进入房间与对战后将 roomCode 与最新视图快照写入 sessionStorage；重载后自动恢复连接与匹配快照', async () => {
    const { OnlineMatchController, ONLINE_SESSION_STORAGE_KEY } = await import('./onlineMatchController');
    const storage = createMemoryStorage();

    // 构造一份真实的 guest PlayerView 用于模拟战局视图同步
    const local = LocalGameController.create({
      decks: { player_a: deckA!, player_b: deckB! },
      cards: loaded.validCards,
      seed: 7788,
    });
    local.submitMulligan('player_a', []);
    local.submitMulligan('player_b', []);
    const guestView = local.toPlayerView('player_b');

    const guestBeforeReload = new OnlineMatchController({ storage });
    (guestBeforeReload as any).handleP2PMessage({
      event: 'room:joined',
      payload: {
        code: 'SYNC8899',
        seat: 'guest',
        roomState: {
          code: 'SYNC8899',
          started: true,
          pausedForGuest: false,
          host: { connected: true, deckId: deckA!.deck_id, ready: true },
          guest: { connected: true, deckId: deckB!.deck_id, ready: true },
        },
      },
    });
    (guestBeforeReload as any).handleP2PMessage({
      event: 'match:start',
      payload: {
        matchId: 'match-sync-1',
        hostDeckId: deckA!.deck_id,
        guestDeckId: deckB!.deck_id,
      },
    });
    (guestBeforeReload as any).handleP2PMessage({
      event: 'view:update',
      payload: { view: guestView },
    });

    const persistedRaw = storage.getItem(ONLINE_SESSION_STORAGE_KEY);
    expect(persistedRaw).toBeTruthy();

    // 模拟网页切出后重载：新建 OnlineMatchController 实例并监听自动重连触发
    const connectGuestSpy = vi
      .spyOn(OnlineMatchController.prototype as any, 'connectGuestPeer')
      .mockImplementation(() => {});

    const guestAfterReload = new OnlineMatchController({ storage });
    const restoredSnap = guestAfterReload.getSnapshot();

    expect(connectGuestSpy).toHaveBeenCalledWith('SYNC8899', true);
    expect(restoredSnap.roomCode).toBe('SYNC8899');
    expect(restoredSnap.seat).toBe('guest');
    expect(restoredSnap.inGame).toBe(true);
    expect(restoredSnap.matchId).toBe('match-sync-1');
    expect(restoredSnap.latestPlayerView?.stateVersion).toBe(guestView.stateVersion);
    expect(restoredSnap.gameSnapshot?.state.state_version).toBe(guestView.stateVersion);
    expect(restoredSnap.gameSnapshot?.state.players.player_b.hand.length).toBe(guestView.hand.length);

    // 收到 room:closed 后应清除持久化缓存，下次重载不会再尝试恢复
    (guestAfterReload as any).handleP2PMessage({
      event: 'room:closed',
      payload: { reason: 'HOST_LEFT' },
    });
    expect(storage.getItem(ONLINE_SESSION_STORAGE_KEY)).toBeNull();

    connectGuestSpy.mockRestore();
    guestAfterReload.disconnect();
  });

  it('房主对局中持久化房号与权威战局快照；重载后自动重建 Host Peer 并恢复对局状态', async () => {
    const { OnlineMatchController, ONLINE_SESSION_STORAGE_KEY } = await import('./onlineMatchController');
    const storage = createMemoryStorage();

    const hostBeforeReload = new OnlineMatchController({ storage });
    (hostBeforeReload as any).seat = 'host';
    (hostBeforeReload as any).roomCode = 'HOST5678';
    (hostBeforeReload as any).roomState = {
      code: 'HOST5678',
      started: true,
      pausedForGuest: false,
      host: { connected: true, deckId: deckA!.deck_id, ready: true },
      guest: { connected: true, deckId: deckB!.deck_id, ready: true },
    };
    (hostBeforeReload as any).inGame = true;
    (hostBeforeReload as any).matchId = 'match-host-1';
    (hostBeforeReload as any).hostDeckId = deckA!.deck_id;
    (hostBeforeReload as any).guestDeckId = deckB!.deck_id;
    (hostBeforeReload as any).initHostGame(deckA!.deck_id, deckB!.deck_id);
    hostBeforeReload.submitMulligan([]);
    (hostBeforeReload as any).hostController.submitMulligan('player_b', []);

    const expectedStateVersion = hostBeforeReload.getSnapshot().gameSnapshot!.state.state_version;
    const expectedActive = hostBeforeReload.getSnapshot().gameSnapshot!.state.active_player_id;
    expect(storage.getItem(ONLINE_SESSION_STORAGE_KEY)).toBeTruthy();

    // 模拟房主网页切出重载
    const openHostSpy = vi
      .spyOn(OnlineMatchController.prototype as any, 'openHostPeer')
      .mockImplementation(() => {});

    const hostAfterReload = new OnlineMatchController({ storage });
    const restoredSnap = hostAfterReload.getSnapshot();

    expect(openHostSpy).toHaveBeenCalledWith('HOST5678', true);
    expect(restoredSnap.roomCode).toBe('HOST5678');
    expect(restoredSnap.seat).toBe('host');
    expect(restoredSnap.inGame).toBe(true);
    expect(restoredSnap.gameSnapshot?.state.state_version).toBe(expectedStateVersion);
    expect(restoredSnap.gameSnapshot?.state.active_player_id).toBe(expectedActive);

    // 主动 leaveRoom 会清空持久化记录，防止返回主页或刷新后重新拉回旧房间
    hostAfterReload.leaveRoom();
    expect(storage.getItem(ONLINE_SESSION_STORAGE_KEY)).toBeNull();

    const cleanCtrl = new OnlineMatchController({ storage });
    expect(cleanCtrl.getSnapshot().roomCode).toBeNull();

    openHostSpy.mockRestore();
    cleanCtrl.disconnect();
  });

  it('超过有效期的旧持久化房间记录会被自动丢弃且不触发重连', async () => {
    const { OnlineMatchController, ONLINE_SESSION_STORAGE_KEY } = await import('./onlineMatchController');
    const storage = createMemoryStorage();
    storage.setItem(
      ONLINE_SESSION_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        roomCode: 'OLD99999',
        seat: 'guest',
        roomState: null,
        boardProfile: null,
        inGame: false,
        matchId: null,
        hostDeckId: null,
        guestDeckId: null,
        latestPlayerView: null,
        hostGameSnapshot: null,
        updatedAt: Date.now() - 5 * 60 * 60 * 1000,
      }),
    );

    const connectGuestSpy = vi
      .spyOn(OnlineMatchController.prototype as any, 'connectGuestPeer')
      .mockImplementation(() => {});

    const ctrl = new OnlineMatchController({ storage });
    expect(connectGuestSpy).not.toHaveBeenCalled();
    expect(ctrl.getSnapshot().roomCode).toBeNull();
    expect(storage.getItem(ONLINE_SESSION_STORAGE_KEY)).toBeNull();

    connectGuestSpy.mockRestore();
    ctrl.disconnect();
  });
});



