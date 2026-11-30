import { describe, expect, it } from 'vitest';
import { clientStateFromPlayerView } from './playerView';
import { LocalGameController } from './localGameController';
import { enumerateLegalActions } from '../game/legal-actions';
import { loadDemoData } from '../data/load-card-data';

const loaded = loadDemoData();
const [deckA, deckB] = loaded.decks;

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
  });
});

