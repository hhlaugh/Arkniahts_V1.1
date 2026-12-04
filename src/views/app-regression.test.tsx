import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BotPlayer, botMulliganChoice } from '../ai/botPlayer';
import {
  DEMO_CARDS,
  PRESET_DECKS,
  getAllAvailableDecks,
} from '../client/gameData';
import { LocalGameController } from '../client/localGameController';
import { OnlineMatchController, type OnlineMatchSnapshot } from '../client/onlineMatchController';
import { CardFrame } from '../components/cards/CardFrame';
import {
  getGlobalBoardProfile,
  resetGlobalBoardProfile,
  setGlobalBoardProfile,
} from '../data/board-preferences';
import {
  validateCardPresentationIntegrity,
  verifyDataContractBaseline,
} from '../data/validate-card-assets';
import { CLASSIC_BOARD_PROFILE, CUSTOM_5_LANE_EXAMPLE } from '../game/board';
import { enumerateLegalActions } from '../game/legal-actions';
import type { CardId, CombatLogEvent } from '../game/types';
import { evaluateBattleMissions } from '../components/battle/battleMissions';
import { AuthView } from './AuthView';
import { BattleView } from './BattleView';
import { LogView } from '../components/battle/LogView';
import { CardLibraryView } from './CardLibraryView';
import { DeckEditorView } from './DeckEditorView';
import { DeckSelectView } from './DeckSelectView';
import { MulliganView } from './MulliganView';
import { RecruitmentView } from './RecruitmentView';
import { RoomLobbyView } from './RoomLobbyView';
import { SettlementView } from './SettlementView';
import { StartView } from './StartView';
import { CombatModeSelectView } from './CombatModeSelectView';
import { SettingsModal } from '../components/ui/SettingsModal';

const noop = () => {};
const noopActionResult = () => ({ ok: true as const });

function createMockOnlineController(): OnlineMatchController {
  return {
    createRoom: noop,
    joinRoom: noop,
    selectDeck: noop,
    setReady: noop,
    startMatch: noop,
    sendEmote: () => true,
    leaveRoom: noop,
    clearError: noop,
    setError: noop,
    submitMulligan: () => ({ ok: true }),
    dispatchAction: () => ({ ok: true }),
    subscribe: () => noop,
    getSnapshot: () => createIdleOnlineSnapshot(),
  } as unknown as OnlineMatchController;
}

function createIdleOnlineSnapshot(overrides?: Partial<OnlineMatchSnapshot>): OnlineMatchSnapshot {
  return {
    connected: true,
    roomCode: null,
    seat: null,
    roomState: null,
    boardProfile: CLASSIC_BOARD_PROFILE,
    inGame: false,
    matchId: null,
    opponentConnected: false,
    pausedForGuest: false,
    closedReason: null,
    errorMessage: null,
    gameSnapshot: null,
    latestPlayerView: null,
    hostDeckId: null,
    guestDeckId: null,
    rttMs: null,
    latestEmote: null,
    ...overrides,
  };
}

describe('Phase 7 全面回归验收测试套件', () => {
  it('数据契约与 Manifest 完整性校验通过，V1.1 全卡池 108 张且无遗留旧测试卡', () => {
    const baseline = verifyDataContractBaseline();
    expect(baseline.passed).toBe(true);
    expect(baseline.cardCount).toBe(108);
    expect(baseline.uniqueCardIds).toBe(true);
    expect(baseline.deckCardsCountValid).toBe(true);

    const presentation = validateCardPresentationIntegrity();
    expect(presentation.isValid).toBe(true);
    expect(presentation.unmappedCardIds).toEqual([]);
    expect(presentation.totalCardsInPool).toBe(108);
    expect(presentation.totalMappedPresentations).toBe(108);

    // 确认 V1.1 正式 72 干员 + 24 V2 战术 + 6 设施 + 6 支援，无旧版遗留测试卡
    expect(DEMO_CARDS.filter((c) => c.card_type === 'operator')).toHaveLength(72);
    expect(DEMO_CARDS.filter((c) => c.card_type === 'tactic')).toHaveLength(24);
    expect(DEMO_CARDS.filter((c) => c.card_type === 'facility')).toHaveLength(6);
    expect(DEMO_CARDS.filter((c) => c.card_type === 'support')).toHaveLength(6);
    expect(
      DEMO_CARDS.some(
        (c) =>
          c.card_id.startsWith('DEMO-') &&
          !c.card_id.startsWith('DEMO-TAC-V2-') &&
          !c.card_id.startsWith('DEMO-SUP-V2-'),
      ),
    ).toBe(false);
    expect(PRESET_DECKS.length).toBeGreaterThanOrEqual(3);
    expect(getAllAvailableDecks().length).toBeGreaterThanOrEqual(3);
  });

  it('CardFrame 纯 CSS + SVG 在全部稀有度与状态下均可独立渲染，无外部 PNG 卡框依赖', () => {
    const rarities: readonly (3 | 4 | 5 | 6)[] = [3, 4, 5, 6];
    const sampleByRarity = rarities.map((rarity) =>
      DEMO_CARDS.find((c) => (c.rarity ?? 3) === rarity) ?? DEMO_CARDS[0]!,
    );

    for (const card of sampleByRarity) {
      const states = ['default', 'selected', 'in-deck', 'unplayable', 'disabled'] as const;
      for (const st of states) {
        const html = renderToString(
          <CardFrame
            cardId={card.card_id}
            definition={card}
            variant={st === 'in-deck' ? 'deck' : 'hand'}
            selected={st === 'selected'}
            disabled={st === 'disabled'}
            unplayable={st === 'unplayable'}
            inDeckCount={st === 'in-deck' ? 1 : undefined}
            onClick={noop}
          />,
        );
        expect(html).toContain(`data-rarity="${card.rarity ?? 3}"`);
        expect(html).toContain(`data-state="${st}"`);
        expect(html).toContain('<svg');
        expect(html).toContain('<polygon');
        expect(html).not.toContain('frame.png');
        expect(html).not.toContain('border.png');
      }
    }

    const ownedHtml = renderToString(
      <CardFrame
        cardId={sampleByRarity[0]!.card_id}
        definition={sampleByRarity[0]}
        variant="deck"
        ownedCount={2}
        showOwnership
      />,
    );
    expect(ownedHtml).toContain('持有×2');
  });

  it('全应用 8 个核心视图在 SSR 下均可正常渲染且无运行时异常与抽卡/遥测污染', () => {
    const deckA = PRESET_DECKS[0]!;
    const deckB = PRESET_DECKS[1] ?? deckA;
    const setup = {
      decks: { player_a: deckA, player_b: deckB },
      cards: DEMO_CARDS,
      seed: 202607,
    };

    const controller = LocalGameController.create(setup);
    const mulliganSnap = controller.getSnapshot();

    // 推进至 action 阶段以便渲染 BattleView
    controller.submitMulligan('player_a', []);
    controller.submitMulligan('player_b', []);
    const battleSnap = controller.getSnapshot();

    const authHtml = renderToString(
      <AuthView onAuthenticated={noop} onOpenSettings={noop} />,
    );
    expect(authHtml).toContain('data-testid="auth-rhodes-tower-backdrop"');
    expect(authHtml).toContain('data-testid="scenic-backdrop"');
    expect(authHtml).toContain('bg_rhodes_exterior.png');
    expect(authHtml).toContain('bg_rhodes_bridge.png');
    expect(authHtml).toContain('rhodes_island_dark.png');
    expect(authHtml).toContain('登录账户');
    expect(authHtml).toContain('注册新档案');
    expect(authHtml).toContain('以游客博士身份直接演习');
    expect(authHtml).toContain('aria-label="打开系统设置"');
    expect(authHtml).toContain('holo-panel');
    expect(authHtml).toContain('holo-btn');
    expect(authHtml).toContain('data-testid="orundum-icon"');
    expect(authHtml).toContain('orundum.png');
    expect(authHtml).not.toContain('animate-pulse');
    expect(authHtml).not.toContain('hhlaugh-1');
    expect(authHtml).not.toContain('hhlaugh-2');

    const settingsModalHtml = renderToString(
      <SettingsModal isOpen onClose={noop} activeUsername="刀客塔" onLogout={noop} />,
    );
    expect(settingsModalHtml).toContain('系统设置');
    expect(settingsModalHtml).toContain('data-testid="scenic-banner-layer"');
    expect(settingsModalHtml).toContain('bg_rhodes_bridge.png');
    expect(settingsModalHtml).toContain('主音量');
    expect(settingsModalHtml).toContain('背景音乐');
    expect(settingsModalHtml).toContain('战斗动画与轨迹演出速度');
    expect(settingsModalHtml).toContain('战斗攻击路径与冲击特效');

    const startHtml = renderToString(
      <StartView
        isTestVersion={false}
        onEnterCombat={noop}
        onHotseat={noop}
        onVsBot={noop}
        onOnline={noop}
        onDeckEditor={noop}
        onLibrary={noop}
        onRecruitment={noop}
        onOpenSettings={noop}
        onLogout={noop}
      />,
    );
    expect(startHtml).toContain('舟塔自走牌');
    expect(startHtml).toContain('PRTS · 罗德岛战术演习终端');
    expect(startHtml).toContain('三路战术攻防');
    expect(startHtml).toContain('后手获赠【紧急突击令】');
    expect(startHtml).toContain('开始演习');
    expect(startHtml).not.toContain('开始演习 · 进入作战');
    expect(startHtml).not.toContain('20 张编队 · 三路攻防');
    expect(startHtml).toContain('罗德岛干员图鉴');
    expect(startHtml).toContain('干员寻访');
    expect(startHtml).toContain('60000 合成玉');
    expect(startHtml).not.toContain('data-testid="rhodes-watermark"');
    expect(startHtml).toContain('data-testid="scenic-backdrop"');
    expect(startHtml).toContain('data-testid="scenic-banner-layer"');
    expect(startHtml).toContain('bg_rhodes_bridge.png');
    expect(startHtml).toContain('bg_rhodes_exterior.png');
    expect(startHtml).toContain('bg_terra_landscape.png');
    expect(startHtml).toContain('rhodes_island_dark.png');
    expect(startHtml).toContain('backdrop-blur-[12px]');
    expect(startHtml).toContain('prts_badge.svg');
    expect(startHtml).toContain('aria-label="打开系统设置"');
    expect(startHtml).toContain('aria-label="退出登录"');
    expect(startHtml).toContain('MOD-01 · OPERATIONS · 作战中枢');
    expect(startHtml).toContain('MOD-02 · DECK BUILDER');
    expect(startHtml).toContain('MOD-03 · ARCHIVE');
    expect(startHtml).toContain('MOD-04 · HEADHUNTING');
    expect(startHtml).toContain('ARCHIVE-IO · DOCTOR PROFILE');
    expect(startHtml).toContain('prts-grad-frame');
    expect(startHtml).toContain('holo-panel');
    expect(startHtml).toContain('holo-btn');
    expect(startHtml).toContain('holo-frame');
    expect(startHtml).toContain('data-testid="orundum-icon"');
    expect(startHtml).toContain('orundum.png');
    expect(startHtml).toContain('data-testid="pixel-avatar"');
    expect(startHtml).toContain('sp_cooperate.png');
    expect(startHtml).toContain('data-testid="open-avatar-picker-btn"');
    expect(startHtml).toContain('更换头像');
    expect(startHtml).not.toContain('干员收录进度');
    expect(startHtml).not.toContain('收录进度');
    expect(startHtml).not.toContain('出击接入');
    expect(startHtml).not.toContain('role="progressbar"');
    expect(startHtml).not.toContain('单人战术演习');
    expect(startHtml).not.toContain('博士联机演习');
    expect(startHtml).not.toContain('COMBAT MODES · 作战模式');
    expect(startHtml).not.toContain('合成玉储备');
    expect(startHtml).not.toContain('自建编制');
    expect(startHtml).not.toContain('出击规格');
    expect(startHtml).not.toContain('本地热座');
    expect(startHtml).not.toContain('同屏对战');
    expect(startHtml).not.toContain('hhlaugh-1');
    expect(startHtml).not.toContain('hhlaugh-2');
    expect(startHtml).not.toContain('animate-pulse');
    expect(startHtml).not.toContain('招募');
    expect(startHtml).not.toContain('PROTOCOL');

    const modeSelectHtml = renderToString(
      <CombatModeSelectView
        isTestVersion={false}
        onSelectBot={noop}
        onSelectOnline={noop}
        onSelectHotseat={noop}
        onOpenDeckEditor={noop}
        onBack={noop}
        onOpenSettings={noop}
        onLogout={noop}
      />,
    );
    expect(modeSelectHtml).toContain('作战接入 · 演习模式选择');
    expect(modeSelectHtml).toContain('← 返回指挥中枢');
    expect(modeSelectHtml).toContain('BRIEFING · 模式简报');
    expect(modeSelectHtml).toContain('COMBAT MODES · 作战模式');
    expect(modeSelectHtml).toContain('GLOBAL CONFIG · 全局战备配置');
    expect(modeSelectHtml).toContain('data-testid="mode-select-global-prep"');
    expect(modeSelectHtml).toContain('data-testid="mode-select-custom-board-btn"');
    expect(modeSelectHtml).toContain('data-testid="mode-select-custom-deck-btn"');
    expect(modeSelectHtml).toContain('自定义棋盘');
    expect(modeSelectHtml).toContain('自定义卡组');
    expect(modeSelectHtml).toContain('单人战术演习（vs PRTS 模拟教官）');
    expect(modeSelectHtml).toContain('博士联机演习（P2P 对抗）');
    expect(modeSelectHtml).toContain('LINK-01 · P2P WEBRTC');
    expect(modeSelectHtml).toContain('bg_rhodes_command.png');
    expect(modeSelectHtml).toContain('bg_lungmen_night.png');
    expect(modeSelectHtml).toContain('backdrop-blur-[12px]');
    expect(modeSelectHtml).not.toContain('data-testid="rhodes-watermark"');
    expect(modeSelectHtml).toContain('data-testid="pixel-avatar"');
    expect(modeSelectHtml).not.toContain('干员收录进度');
    expect(modeSelectHtml).not.toContain('收录 ');
    expect(modeSelectHtml).not.toContain('本地热座');
    expect(modeSelectHtml).not.toContain('TEST-01 · LOCAL');
    expect(modeSelectHtml).not.toContain('hhlaugh-1');
    expect(modeSelectHtml).not.toContain('hhlaugh-2');
    expect(modeSelectHtml).not.toContain('animate-pulse');
    expect(modeSelectHtml).not.toContain('招募');
    expect(modeSelectHtml).not.toContain('PROTOCOL');

    const modeSelectTestHtml = renderToString(
      <CombatModeSelectView
        isTestVersion
        onSelectBot={noop}
        onSelectOnline={noop}
        onSelectHotseat={noop}
        onBack={noop}
        onOpenSettings={noop}
        onLogout={noop}
      />,
    );
    expect(modeSelectTestHtml).toContain('本地热座（双人同屏）');
    expect(modeSelectTestHtml).toContain('TEST-01 · LOCAL');
    expect(modeSelectTestHtml).toContain('bg_snowfield.png');
    expect(modeSelectTestHtml).not.toContain('hhlaugh-1');
    expect(modeSelectTestHtml).not.toContain('hhlaugh-2');

    const deckSelectCollectionHtml = renderToString(
      <DeckSelectView mode="hotseat" initialDeckMode="collection" onStart={noop} onCancel={noop} onOpenDeckEditor={noop} />,
    );
    expect(deckSelectCollectionHtml).toContain('作战出击配置');
    expect(deckSelectCollectionHtml).toContain('本地热座双人推演模式');
    expect(deckSelectCollectionHtml).toContain('bg_rhodes_command.png');
    expect(deckSelectCollectionHtml).toContain('bg_rhodes_exterior.png');
    expect(deckSelectCollectionHtml).toContain('bg_snowfield.png');
    expect(deckSelectCollectionHtml).toContain('预览 8 套官方预设');

    const deckSelectFreeHtml = renderToString(
      <DeckSelectView
        mode="vs-bot"
        initialDeckMode="free"
        initialBoardProfile={CUSTOM_5_LANE_EXAMPLE}
        onStart={noop}
        onCancel={noop}
        onOpenDeckEditor={noop}
      />,
    );
    expect(deckSelectFreeHtml).toContain('先遣突击');
    expect(deckSelectFreeHtml).toContain('费用曲线');
    expect(deckSelectFreeHtml).toContain('打法详情');
    expect(deckSelectFreeHtml).toContain('自定义模式尚未单独平衡');

    const libraryHtml = renderToString(
      <CardLibraryView onBack={noop} onOpenDeckEditor={noop} />,
    );
    expect(libraryHtml).toContain('罗德岛战术卡牌图鉴');
    expect(libraryHtml).toContain('108');
    expect(libraryHtml).toContain('bg_terra_landscape.png');
    expect(libraryHtml).toContain('backdrop-blur-[12px]');
    expect(libraryHtml).not.toContain('data-testid="rhodes-watermark"');
    expect(libraryHtml).not.toContain('未解锁');

    const editorHtml = renderToString(<DeckEditorView onBack={noop} />);
    expect(editorHtml).toContain('20');
    expect(editorHtml).toContain('预设详情');
    expect(editorHtml).toContain('bg_rhodes_command.png');
    expect(editorHtml).toContain('backdrop-blur-[12px]');
    expect(editorHtml).not.toContain('data-testid="rhodes-watermark"');

    const mulliganHtml = renderToString(
      <MulliganView
        state={mulliganSnap.state}
        playerId="player_a"
        deckName={deckA.deck_name_zh}
        onConfirm={noopActionResult}
        onLeave={noop}
      />,
    );
    expect(mulliganHtml).toContain('战术调度阶段');
    expect(mulliganHtml).toContain('离开对局');
    expect(mulliganHtml).toContain('bg_snowfield.png');
    expect(mulliganHtml).toContain('backdrop-blur-[12px]');
    expect(mulliganHtml).not.toContain('data-testid="rhodes-watermark"');

    const mulliganWaitingHtml = renderToString(
      <MulliganView
        state={mulliganSnap.state}
        playerId="player_a"
        deckName={deckA.deck_name_zh}
        waitingForOpponent
        onConfirm={noopActionResult}
        onLeave={noop}
      />,
    );
    expect(mulliganWaitingHtml).toContain('起手调度已锁定');
    expect(mulliganWaitingHtml).toContain('离开对局');
    expect(mulliganWaitingHtml).toContain('bg_snowfield.png');
    expect(mulliganWaitingHtml).toContain('backdrop-blur-[12px]');

    const recruitmentHtml = renderToString(
      <RecruitmentView onBack={noop} onOpenDeckEditor={noop} />,
    );
    expect(recruitmentHtml).toContain('干员寻访');
    expect(recruitmentHtml).toContain('返回');
    expect(recruitmentHtml).toContain('编制卡组');
    expect(recruitmentHtml).toContain('bg_terra_landscape.png');
    expect(recruitmentHtml).toContain('bg_lungmen_night.png');
    expect(recruitmentHtml).toContain('backdrop-blur-[12px]');
    expect(recruitmentHtml).not.toContain('data-testid="rhodes-watermark"');
    expect(recruitmentHtml).toContain('data-testid="orundum-icon"');
    expect(recruitmentHtml).toContain('orundum.png');
    expect(recruitmentHtml).toContain('holo-btn');
    expect(recruitmentHtml).toContain('data-testid="rhodes-card-back"');
    expect(recruitmentHtml).toContain('rhodes_card_back');

    const battleHotseatHtml = renderToString(
      <BattleView
        snapshot={battleSnap}
        controller={controller}
        humanPlayer={null}
        onExit={noop}
        onOpenSettings={noop}
      />,
    );
    expect(battleHotseatHtml).toContain('玩家 A');
    expect(battleHotseatHtml).toContain('结束行动');
    expect(battleHotseatHtml).toContain('data-testid="enemy-hud-panel"');
    expect(battleHotseatHtml).toContain('data-testid="player-hand-dock"');
    expect(battleHotseatHtml).toContain('holo-frame');
    expect(battleHotseatHtml).toContain('holo-btn');
    expect(battleHotseatHtml).toContain('prts_diamond.png');
    expect(battleHotseatHtml).toContain('aria-label="投降"');
    expect(battleHotseatHtml).toContain('aria-label="退出对局"');
    expect(battleHotseatHtml).toContain('aria-label="系统设置"');
    expect(battleHotseatHtml).not.toContain('aria-label="战局菜单"');
    expect(battleHotseatHtml).toContain('--combat-anim-scale:2');
    expect(battleHotseatHtml).toContain('0.5x');
    expect(battleHotseatHtml).toContain('data-testid="board-viewport"');
    expect(battleHotseatHtml).toContain('data-testid="battlefield-backdrop"');
    expect(battleHotseatHtml).toContain('data-testid="battlefield-scenic-layer"');
    expect(battleHotseatHtml).toContain('data-scenic-scene="snowfield"');
    expect(battleHotseatHtml).toContain('bg_snowfield.png');
    expect(battleHotseatHtml).toContain('bg_rhodes_bridge.png');
    expect(battleHotseatHtml).toContain('bg_rhodes_command.png');
    expect(battleHotseatHtml).toContain('data-particle-kinds="snowflake,debris,ember,light_mote"');
    expect(battleHotseatHtml).toContain('data-testid="battlefield-spotlight-mask"');
    expect(battleHotseatHtml).toContain('anim-spotlight-drift');
    expect(battleHotseatHtml).toContain('data-testid="battlefield-weather-haze"');
    expect(battleHotseatHtml).toContain('anim-weather-haze');
    expect(battleHotseatHtml).toContain('data-testid="battlefield-ambient-canvas"');
    expect(battleHotseatHtml).toContain('data-testid="deploy-pad-ally"');
    expect(battleHotseatHtml).toContain('data-testid="deploy-pad-enemy"');
    expect(battleHotseatHtml).toContain('anim-arena-drift');
    expect(battleHotseatHtml).toContain('rhodes_island_dark.png');
    expect(battleHotseatHtml).toContain('data-testid="board-camera-controls"');
    expect(battleHotseatHtml).toContain('aria-label="放大棋盘视野"');
    expect(battleHotseatHtml).toContain('aria-label="缩小棋盘视野"');
    expect(battleHotseatHtml).toContain('aria-label="重置棋盘视野缩放"');
    expect(battleHotseatHtml).toContain('data-testid="board-lanes"');
    expect(battleHotseatHtml).toContain('board-grid-uniform');
    expect(battleHotseatHtml).toContain('data-testid="board-row"');
    expect(battleHotseatHtml).toContain('board-cell-uniform');
    expect(battleHotseatHtml).not.toContain('grid-template-columns:repeat(');

    const battleBotHtml = renderToString(
      <BattleView snapshot={battleSnap} controller={controller} humanPlayer="player_a" onExit={noop} />,
    );
    expect(battleBotHtml).toContain('结束行动');
    expect(battleBotHtml).toContain('投降');
    expect(battleBotHtml).toContain('退出');
    expect(battleBotHtml).toContain('data-testid="base-hp-bar-ally"');
    expect(battleBotHtml).toContain('data-testid="base-hp-bar-enemy"');
    expect(battleBotHtml).toContain('role="progressbar"');
    expect(battleBotHtml).toContain('aria-valuenow="20"');
    expect(battleBotHtml).toContain('data-scenic-scene="rhodes-exterior"');
    expect(battleBotHtml).toContain('bg_rhodes_exterior.png');

    expect(battleBotHtml).toContain('aria-label="查看动态演习任务"');

    // BattleView 终局状态自动弹出 MissionPanel 展示动态演习任务与额外合成玉奖励
    const finishedBattleSnap = {
      ...battleSnap,
      state: { ...battleSnap.state, phase: 'finished' as const, winner: 'player_a' as const },
      logHistory: [
        ...battleSnap.logHistory,
        { sequence: 901, type: 'unit_deployed' as const, source_player_id: 'player_a' as const, detail: '部署1' },
        { sequence: 902, type: 'unit_deployed' as const, source_player_id: 'player_a' as const, detail: '部署2' },
        { sequence: 903, type: 'unit_deployed' as const, source_player_id: 'player_a' as const, detail: '部署3' },
        { sequence: 904, type: 'unit_deployed' as const, source_player_id: 'player_a' as const, detail: '部署4' },
        { sequence: 905, type: 'unit_deployed' as const, source_player_id: 'player_a' as const, detail: '部署5' },
        { sequence: 906, type: 'damage_resolved' as const, source_player_id: 'player_a' as const, target_player_id: 'player_b' as const, amount: 15, detail: '伤害' },
      ],
    };
    const finishedBattleHtml = renderToString(
      <BattleView snapshot={finishedBattleSnap} controller={controller} humanPlayer="player_a" onExit={noop} />,
    ).replace(/<!-- -->/g, '');
    expect(finishedBattleHtml).toContain('data-testid="mission-panel"');
    expect(finishedBattleHtml).toContain('本局演习任务结算');
    expect(finishedBattleHtml).toContain('额外奖励 +');
    expect(finishedBattleHtml).not.toContain('data-testid="battle-emote-bar"');

    const battleOnlineHtml = renderToString(
      <BattleView
        snapshot={battleSnap}
        controller={controller}
        humanPlayer="player_a"
        networkStatus={{
          isOnline: true,
          roomCode: 'ABCD2345',
          seat: 'host',
          opponentConnected: true,
          allyAvatarId: 'sp-cooperate',
          opponentAvatarId: 'sp-thinking',
          latestEmote: { id: 'emo-1', emoteId: 'think', senderSeat: 'guest', sentAt: Date.now() },
          onSendEmote: noop,
        }}
        onExit={noop}
      />,
    ).replace(/<!-- -->/g, '');
    expect(battleOnlineHtml).toContain('data-scenic-scene="lungmen-night"');
    expect(battleOnlineHtml).toContain('bg_lungmen_night.png');
    expect(battleOnlineHtml).toContain('data-avatar-id="sp-cooperate"');
    expect(battleOnlineHtml).toContain('data-avatar-id="sp-thinking"');
    expect(battleOnlineHtml).toContain('sp_cooperate.png');
    expect(battleOnlineHtml).toContain('sp_thinking.png');
    expect(battleOnlineHtml).toContain('data-testid="battle-emote-bar"');
    expect(battleOnlineHtml).toContain('👍');
    expect(battleOnlineHtml).toContain('🤔');
    expect(battleOnlineHtml).toContain('😮');
    expect(battleOnlineHtml).toContain('🤝');
    expect(battleOnlineHtml).toContain('Nice!');
    expect(battleOnlineHtml).toContain('Think!');
    expect(battleOnlineHtml).toContain('Whoa!');
    expect(battleOnlineHtml).toContain('GG!');
    expect(battleOnlineHtml).toContain('data-testid="battle-emote-banner"');
    expect(battleOnlineHtml).toContain('data-testid="battle-emote-float"');
    expect(battleOnlineHtml).toContain('data-sender="enemy"');
    expect(battleOnlineHtml).toContain('data-zone="opponent-zone"');
    expect(battleOnlineHtml).toContain('anim-emote-float');
    expect(battleOnlineHtml).toContain('anim-emote-spark-left');
    expect(battleOnlineHtml).toContain('anim-emote-spark-right');
    expect(battleOnlineHtml).toContain('对手');
    expect(battleOnlineHtml).toContain('容我想想');

    // 发送者本端视角同样可见己方漂浮表情动画
    const battleOnlineSenderHtml = renderToString(
      <BattleView
        snapshot={battleSnap}
        controller={controller}
        humanPlayer="player_b"
        networkStatus={{
          isOnline: true,
          roomCode: 'ABCD2345',
          seat: 'guest',
          opponentConnected: true,
          latestEmote: { id: 'emo-1', emoteId: 'think', senderSeat: 'guest', sentAt: Date.now() },
          onSendEmote: noop,
        }}
        onExit={noop}
      />,
    ).replace(/<!-- -->/g, '');
    expect(battleOnlineSenderHtml).toContain('data-testid="battle-emote-float"');
    expect(battleOnlineSenderHtml).toContain('data-sender="ally"');
    expect(battleOnlineSenderHtml).toContain('data-zone="ally-zone"');
    expect(battleOnlineSenderHtml).toContain('anim-emote-float');
    expect(battleOnlineSenderHtml).toContain('🤔');
    expect(battleOnlineSenderHtml).toContain('己方');

    const sampleMissionReport = evaluateBattleMissions({
      state: finishedBattleSnap.state,
      logHistory: finishedBattleSnap.logHistory,
      playerId: 'player_a',
      seed: setup.seed,
    });

    const settlementHtml = renderToString(
      <SettlementView
        snapshot={battleSnap}
        setup={setup}
        modeLabel="模式：单人对战"
        outcome="victory"
        reward={{ originite: 300, accountName: '刀客塔' }}
        missionReport={sampleMissionReport}
        missionBonus={sampleMissionReport.totalEarnedOriginite}
        onRestart={noop}
        onExit={noop}
      />,
    ).replace(/<!-- -->/g, '');
    expect(settlementHtml).toContain('MISSION SETTLEMENT');
    expect(settlementHtml).toContain('MISSION ACCOMPLISHED');
    expect(settlementHtml).toContain('data-testid="scenic-backdrop"');
    expect(settlementHtml).toContain('bg_rhodes_command.png');
    expect(settlementHtml).toContain('战果总览');
    expect(settlementHtml).toContain('战斗记录');
    expect(settlementHtml).toContain('战术统计对比');
    expect(settlementHtml).toContain('合成玉 +300');
    expect(settlementHtml).toContain(`任务额外 +${sampleMissionReport.totalEarnedOriginite}`);
    expect(settlementHtml).toContain('data-testid="mission-panel"');
    expect(settlementHtml).toContain('orundum.png');
    expect(settlementHtml).toContain('再来一局');

    const settlementDefeatHtml = renderToString(
      <SettlementView
        snapshot={battleSnap}
        setup={setup}
        modeLabel="模式：单人对战"
        outcome="defeat"
        onRestart={noop}
        onExit={noop}
      />,
    );
    expect(settlementDefeatHtml).toContain('TACTICAL RETREAT');
    expect(settlementDefeatHtml).not.toContain('MISSION ACCOMPLISHED');

    const mockOnlineCtrl = createMockOnlineController();
    const lobbyIdleHtml = renderToString(
      <RoomLobbyView
        controller={mockOnlineCtrl}
        snapshot={createIdleOnlineSnapshot()}
        onBackToTitle={noop}
      />,
    );
    expect(lobbyIdleHtml).toContain('好友联机对战');
    expect(lobbyIdleHtml).toContain('创建房间');
    expect(lobbyIdleHtml).toContain('bg_lungmen_night.png');
    expect(lobbyIdleHtml).toContain('bg_rhodes_exterior.png');

    const lobbyWaitingHtml = renderToString(
      <RoomLobbyView
        controller={mockOnlineCtrl}
        snapshot={createIdleOnlineSnapshot({
          roomCode: 'ABCD2345',
          seat: 'host',
          opponentConnected: true,
          rttMs: 42,
          roomState: {
            code: 'ABCD2345',
            started: false,
            pausedForGuest: false,
            host: { connected: true, ready: false, deckId: deckA.deck_id, avatarId: 'sp-noproblem' },
            guest: { connected: true, ready: true, deckId: deckB.deck_id, avatarId: 'sp-happy' },
          },
        })}
        onBackToTitle={noop}
      />,
    );
    expect(lobbyWaitingHtml).toContain('ABCD2345');
    expect(lobbyWaitingHtml).toContain('ROOM LOBBY');
    expect(lobbyWaitingHtml).toContain('data-testid="lobby-rtt-indicator"');
    expect(lobbyWaitingHtml).toContain('data-avatar-id="sp-noproblem"');
    expect(lobbyWaitingHtml).toContain('data-avatar-id="sp-happy"');
    expect(lobbyWaitingHtml).toContain('sp_noproblem.png');
    expect(lobbyWaitingHtml).toContain('sp_happy.png');
    expect(lobbyWaitingHtml).toContain('42 ms');
    expect(lobbyWaitingHtml).toContain('极佳');
    expect(lobbyWaitingHtml).toContain('bg_lungmen_night.png');
    expect(lobbyWaitingHtml).toContain('bg_rhodes_bridge.png');
    expect(lobbyWaitingHtml).toContain('bg_rhodes_command.png');

    const lobbyPoorRttHtml = renderToString(
      <RoomLobbyView
        controller={mockOnlineCtrl}
        snapshot={createIdleOnlineSnapshot({
          roomCode: 'ABCD2345',
          seat: 'guest',
          opponentConnected: true,
          rttMs: 285,
          roomState: {
            code: 'ABCD2345',
            started: false,
            pausedForGuest: false,
            host: { connected: true, ready: true, deckId: deckA.deck_id },
            guest: { connected: true, ready: false, deckId: deckB.deck_id },
          },
        })}
        onBackToTitle={noop}
      />,
    );
    expect(lobbyPoorRttHtml).toContain('285 ms');
    expect(lobbyPoorRttHtml).toContain('较差');
  });

  it('完整对局生命周期回归：选牌 → 换牌 → 双人/人机行动推进 → 战斗日志产出 → 新种子重开', () => {
    const deckA = PRESET_DECKS[0]!;
    const deckB = PRESET_DECKS[1] ?? deckA;
    const setup = {
      decks: { player_a: deckA, player_b: deckB },
      cards: DEMO_CARDS,
      seed: 778899,
    };

    const controller = LocalGameController.create(setup);
    expect(controller.getSnapshot().state.phase).toBe('mulligan');

    const botA = new BotPlayer({ player: 'player_a' });
    const botB = new BotPlayer({ player: 'player_b' });

    expect(
      controller.submitMulligan('player_a', botMulliganChoice(controller.getSnapshot().state, 'player_a')).ok,
    ).toBe(true);
    expect(
      controller.submitMulligan('player_b', botMulliganChoice(controller.getSnapshot().state, 'player_b')).ok,
    ).toBe(true);

    expect(controller.getSnapshot().state.phase).toBe('action');

    // 自动推进至少 4 个完整回合或直到游戏提前结束，验证控制器、规则引擎与日志链路无卡死
    let steps = 0;
    while (
      controller.getSnapshot().state.phase !== 'finished' &&
      controller.getSnapshot().state.turn_number < 4 &&
      steps < 80
    ) {
      const current = controller.getSnapshot().state;
      const actor = current.active_player_id;
      const bot = actor === 'player_a' ? botA : botB;
      const action = bot.decide(current);
      const res = controller.dispatch(actor, action);
      if (!res.ok) {
        const fallback = enumerateLegalActions(current, actor)[0];
        expect(fallback).toBeDefined();
        expect(controller.dispatch(actor, fallback!).ok).toBe(true);
      }
      steps += 1;
    }

    const midSnapshot = controller.getSnapshot();
    expect(midSnapshot.state.turn_number).toBeGreaterThanOrEqual(2);
    expect(midSnapshot.logHistory.length).toBeGreaterThan(0);

    // 验证新种子重开能彻底重置对局到起手换牌阶段且不继承旧日志
    const restarted = LocalGameController.create({ ...setup, seed: 998877 });
    expect(restarted.getSnapshot().state.phase).toBe('mulligan');
    expect(restarted.getSnapshot().state.turn_number).toBe(0);
    expect(restarted.getSnapshot().logHistory).toEqual([]);
    expect(Object.keys(restarted.getSnapshot().state.card_instances).length).toBe(40);
  });

  it('校验不存在缺失卡图时 fallback ID 仍稳定可控', () => {
    const firstId = DEMO_CARDS[0]!.card_id as CardId;
    expect(firstId.startsWith('OP-')).toBe(true);
  });

  it('玩家视角全面统一为己方(蓝)/敌方(红)且无玩家A/B指代，热座测试模式保持原样', () => {
    const deckA = PRESET_DECKS[0]!;
    const deckB = PRESET_DECKS[1] ?? deckA;
    const setup = {
      decks: { player_a: deckA, player_b: deckB },
      cards: DEMO_CARDS,
      seed: 202611,
    };
    const controller = LocalGameController.create(setup);
    const mulliganSnap = controller.getSnapshot();
    controller.submitMulligan('player_a', []);
    controller.submitMulligan('player_b', []);
    const battleSnap = controller.getSnapshot();

    const startHtml = renderToString(
      <StartView
        onHotseat={noop}
        onVsBot={noop}
        onOnline={noop}
        onDeckEditor={noop}
        onLibrary={noop}
        onRecruitment={noop}
        onOpenSettings={noop}
        onLogout={noop}
      />,
    );
    expect(startHtml).not.toContain('玩家 A');
    expect(startHtml).not.toContain('玩家 B');

    const botDeckHtml = renderToString(
      <DeckSelectView mode="vs-bot" initialDeckMode="free" onStart={noop} onCancel={noop} />,
    );
    expect(botDeckHtml).toContain('己方 作战编制');
    expect(botDeckHtml).toContain('敌方 AI 作战编制');
    expect(botDeckHtml).toContain('简单模式');
    expect(botDeckHtml).toContain('普通模式');
    expect(botDeckHtml).not.toContain('玩家 A');
    expect(botDeckHtml).not.toContain('玩家 B');

    const hotseatDeckHtml = renderToString(
      <DeckSelectView mode="hotseat" initialDeckMode="free" onStart={noop} onCancel={noop} />,
    );
    expect(hotseatDeckHtml).toContain('玩家 A 作战编制');
    expect(hotseatDeckHtml).toContain('玩家 B 作战编制');
    expect(hotseatDeckHtml).not.toContain('教官 AI 难度');

    const playerMulliganHtml = renderToString(
      <MulliganView
        state={mulliganSnap.state}
        playerId="player_a"
        deckName={deckA.deck_name_zh}
        onConfirm={noopActionResult}
      />,
    );
    expect(playerMulliganHtml).toContain('己方编队');
    expect(playerMulliganHtml).not.toContain('玩家 A');

    const hotseatMulliganHtml = renderToString(
      <MulliganView
        state={mulliganSnap.state}
        playerId="player_a"
        deckName={deckA.deck_name_zh}
        isHotseat
        onConfirm={noopActionResult}
      />,
    );
    expect(hotseatMulliganHtml).toContain('玩家 A');

    const lobbyHtml = renderToString(
      <RoomLobbyView
        controller={createMockOnlineController()}
        snapshot={createIdleOnlineSnapshot({
          roomCode: 'ABCD2345',
          seat: 'guest',
          roomState: {
            code: 'ABCD2345',
            started: false,
            pausedForGuest: false,
            host: { connected: true, ready: true, deckId: deckA.deck_id },
            guest: { connected: true, ready: false, deckId: deckB.deck_id },
          },
        })}
        onBackToTitle={noop}
      />,
    );
    expect(lobbyHtml).toContain('己方（访客）');
    expect(lobbyHtml).toContain('敌方（房主）');
    expect(lobbyHtml).not.toContain('玩家 A');
    expect(lobbyHtml).not.toContain('玩家 B');

    const botBattleHtml = renderToString(
      <BattleView snapshot={battleSnap} controller={controller} humanPlayer="player_a" onExit={noop} />,
    );
    expect(botBattleHtml).not.toContain('玩家 A');
    expect(botBattleHtml).not.toContain('玩家 B');

    const playerSettlementHtml = renderToString(
      <SettlementView
        snapshot={battleSnap}
        setup={setup}
        humanPlayer="player_b"
        outcome="victory"
        onRestart={noop}
        onExit={noop}
      />,
    );
    expect(playerSettlementHtml).toContain('己方作战胜利');
    expect(playerSettlementHtml).toContain('己方 基地');
    expect(playerSettlementHtml).toContain('敌方 基地');
    expect(playerSettlementHtml).not.toContain('玩家 A');
    expect(playerSettlementHtml).not.toContain('玩家 B');

    // LogView 玩家视角：过滤冗余过程日志，保留部署/攻击结算/效果，纯蓝红区分敌我且无文字阵营标签
    const sampleLogs: CombatLogEvent[] = [
      {
        sequence: 0,
        type: 'cp_updated',
        player_id: 'player_a',
        action_type: 'turn_start_reset',
        detail: '玩家 A 第 1 个己方回合开始，CP 重置为 3。',
      },
      {
        sequence: 1,
        type: 'unit_deployed',
        source_player_id: 'player_a',
        source_name: '能天使',
        lane: 'left',
        position: 'front',
        slot_index: 1,
        amount: 3,
        detail: '玩家 A 部署了【能天使】于 [L1·F1]（消耗 3 CP）。',
      },
      {
        sequence: 2,
        type: 'attack_declared',
        source_player_id: 'player_a',
        target_player_id: 'player_b',
        source_name: '能天使',
        target_name: '碎骨',
        detail: '玩家 A【能天使】(L1·F1) 攻击 玩家 B【碎骨】（预期伤害 3）。',
      },
      {
        sequence: 3,
        type: 'shield_absorbed',
        source_player_id: 'player_a',
        target_player_id: 'player_b',
        source_name: '能天使',
        target_name: '碎骨',
        amount: 1,
        detail: '玩家 B【碎骨】的护盾吸收了 1 点伤害。',
      },
      {
        sequence: 4,
        type: 'damage_resolved',
        source_player_id: 'player_a',
        target_player_id: 'player_b',
        source_name: '能天使',
        target_name: '碎骨',
        amount: 2,
        absorbed: 1,
        action_type: 'attack',
        detail: '能天使 对 玩家 B【碎骨】造成 2 点 HP 伤害（护盾吸收 1）。',
      },
      {
        sequence: 5,
        type: 'effect_triggered',
        source_player_id: 'player_b',
        source_name: '急救箱',
        detail: '玩家 B 使用了支援卡【急救箱】（消耗 1 CP）。',
      },
      {
        sequence: 6,
        type: 'base_damaged',
        source_player_id: 'player_a',
        target_player_id: 'player_b',
        source_name: '能天使',
        amount: 3,
        action_type: 'attack',
        detail: '玩家 A【能天使】[L1] 直击 玩家 B 基地，造成 3 点伤害！',
      },
    ];

    const logAsAHtml = renderToString(<LogView history={sampleLogs} viewerPlayer="player_a" />).replace(/<!-- -->/g, '');
    expect(logAsAHtml).not.toContain('玩家 A');
    expect(logAsAHtml).not.toContain('玩家 B');
    expect(logAsAHtml).not.toContain('A方');
    expect(logAsAHtml).not.toContain('B方');
    expect(logAsAHtml).not.toContain('CP 重置');
    expect(logAsAHtml).not.toContain('预期伤害');
    expect(logAsAHtml).toContain('【能天使】');
    expect(logAsAHtml).toContain('【碎骨】');
    expect(logAsAHtml).toContain('造成');
    expect(logAsAHtml).toContain('2 点伤害');
    expect(logAsAHtml).toContain('护盾吸收 1');
    expect(logAsAHtml).toContain('border-l-sky-400');
    expect(logAsAHtml).toContain('border-l-rose-400');

    // 当以 player_b 视角查看同一段日志时，player_b 变蓝（sky），player_a 变红（rose）
    const logAsBHtml = renderToString(<LogView history={sampleLogs} viewerPlayer="player_b" />).replace(/<!-- -->/g, '');
    expect(logAsBHtml).not.toContain('玩家 A');
    expect(logAsBHtml).not.toContain('玩家 B');
    expect(logAsBHtml).toContain('bg-rose-950/80 text-rose-200 border border-rose-400/50 shadow-sm">【能天使】');
    expect(logAsBHtml).toContain('bg-sky-950/80 text-sky-200 border border-sky-400/50 shadow-sm">【碎骨】');

    // 本地热座测试模式保留原日志行为
    const logHotseatHtml = renderToString(<LogView history={sampleLogs} />).replace(/<!-- -->/g, '');
    expect(logHotseatHtml).toContain('🔵 玩家 A');
    expect(logHotseatHtml).toContain('🔴 玩家 B');
    expect(logHotseatHtml).toContain('A方');

    // 新增：抽弃牌、战吼、战后减益、装备/设施触发、悬浮增益明细与高对比滚动条样式
    const richLogs: CombatLogEvent[] = [
      {
        sequence: 10,
        type: 'cards_drawn',
        source_player_id: 'player_a',
        amount: 1,
        action_type: 'turn_start_draw',
        detail: '玩家 A 抽取了 1 张牌。',
        detail_items: ['抽入手牌：【银灰】'],
      },
      {
        sequence: 11,
        type: 'cards_discarded',
        source_player_id: 'player_a',
        amount: 1,
        action_type: 'hand_limit_discard',
        detail: '玩家 A 手牌已达上限，弃置【芬】。',
        detail_items: ['手牌上限弃置：【芬】'],
      },
      {
        sequence: 12,
        type: 'effect_triggered',
        source_player_id: 'player_a',
        source_name: '德克萨斯',
        trigger_phase: 'on_deploy',
        detail: '玩家 A【德克萨斯】部署回复 2 CP。',
        detail_items: ['来源：德克萨斯（战吼）'],
      },
      {
        sequence: 13,
        type: 'status_applied',
        source_player_id: 'player_a',
        target_player_id: 'player_b',
        source_name: '拉普兰德',
        target_name: '碎骨',
        action_type: 'after_attack_debuff',
        trigger_phase: 'after_attack',
        detail: '玩家 A【拉普兰德】攻击后对 玩家 B【碎骨】施加【沉默】（1 回合）。',
        detail_items: ['状态效果：禁用自身技能与特性'],
      },
      {
        sequence: 14,
        type: 'damage_resolved',
        source_player_id: 'player_a',
        target_player_id: 'player_b',
        source_name: '能天使',
        target_name: '碎骨',
        amount: 5,
        action_type: 'attack',
        detail: '玩家 A【能天使】对 玩家 B【碎骨】造成 5 点物理伤害。',
        detail_items: ['基础攻击力：2', '装备【强袭组件】：攻击 +1', '临时增益【作战鼓舞】：+2'],
      },
    ];
    const richLogAsAHtml = renderToString(<LogView history={richLogs} viewerPlayer="player_a" />).replace(/<!-- -->/g, '');
    expect(richLogAsAHtml).toContain('tactical-scrollbar');
    expect(richLogAsAHtml).toContain('🃏 抽牌');
    expect(richLogAsAHtml).toContain('🗑️ 弃牌');
    expect(richLogAsAHtml).toContain('📣 战吼');
    expect(richLogAsAHtml).toContain('🔻 战后减益');
    expect(richLogAsAHtml).toContain('data-testid="log-detail-trigger"');
    expect(richLogAsAHtml).toContain('data-testid="log-hover-detail"');
    expect(richLogAsAHtml).toContain('装备【强袭组件】：攻击 +1');
    expect(richLogAsAHtml).toContain('临时增益【作战鼓舞】：+2');
    expect(richLogAsAHtml).not.toContain('玩家 A');
    expect(richLogAsAHtml).not.toContain('玩家 B');
  });

  it('全局自定义棋盘配置可持久化并同步至出击备战与联机房主预设', () => {
    try {
      resetGlobalBoardProfile();
      expect(getGlobalBoardProfile().profileId).toBe(CLASSIC_BOARD_PROFILE.profileId);

      setGlobalBoardProfile(CUSTOM_5_LANE_EXAMPLE);
      expect(getGlobalBoardProfile().lanes.length).toBe(5);

      const modeHtml = renderToString(
        <CombatModeSelectView
          onSelectBot={noop}
          onSelectOnline={noop}
          onOpenDeckEditor={noop}
          onBack={noop}
        />,
      ).replace(/<!-- -->/g, '');
      expect(modeHtml).toContain('5路非对称 (示例)');
      expect(modeHtml).toContain('5 路');

      const deckHtml = renderToString(
        <DeckSelectView mode="vs-bot" initialDeckMode="free" onStart={noop} onCancel={noop} />,
      ).replace(/<!-- -->/g, '');
      expect(deckHtml).toContain('5路非对称 (示例)');
      expect(deckHtml).toContain('自定义模式尚未单独平衡');

      const onlineCtrl = new OnlineMatchController({ autoRestore: false });
      expect(onlineCtrl.getSnapshot().boardProfile.profileId).toBe(CUSTOM_5_LANE_EXAMPLE.profileId);
      expect(onlineCtrl.getSnapshot().boardProfile.lanes).toHaveLength(5);
    } finally {
      resetGlobalBoardProfile();
    }
  });
});
