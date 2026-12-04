import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { Button, Panel, Badge, HealthBar, ResourceIndicator, TERMINAL_COLORS, RARITY_THEMES } from './index';
import { CardFrame } from '../cards/CardFrame';
import type { CardId, Cost, HpValue } from '../../game/types';

describe('Phase 1: Design Tokens 与基础 UI 终端组件', () => {
  it('Design Tokens: 集中管理终端色系与稀有度色值', () => {
    expect(TERMINAL_COLORS.bgBase).toBe('#171a1d');
    expect(TERMINAL_COLORS.accent).toBe('#e5a52b');
    expect(RARITY_THEMES[6].color).toBe('#f97316');
    expect(RARITY_THEMES[3].color).toBe('#94a3b8');
  });

  it('Badge: 正确渲染稀有度与职业徽章', () => {
    const htmlRarity = renderToString(<Badge variant="rarity" value={6} />);
    expect(htmlRarity).toContain('★★★★★★');

    const htmlClass = renderToString(<Badge variant="class" value="vanguard" />);
    expect(htmlClass).toContain('先锋');
  });

  it('HealthBar: 正确计算生命百分比与护盾显示', () => {
    const html = renderToString(<HealthBar currentHp={15} maxHp={30} shield={5} />).replace(/<!-- -->/g, '');
    expect(html).toContain('15');
    expect(html).toContain('30');
    expect(html).toContain('+5');
  });

  it('ResourceIndicator: 正确渲染 DP 与 SP 数值', () => {
    const htmlDp = renderToString(<ResourceIndicator type="dp" current={8} max={10} />);
    expect(htmlDp).toContain('DP');
    expect(htmlDp).toContain('8');
    expect(htmlDp).toContain('10');

    const htmlSp = renderToString(<ResourceIndicator type="sp" current={4} max={5} />);
    expect(htmlSp).toContain('SP');
    expect(htmlSp).toContain('4');
  });

  it('Button: 正确应用变体与禁用状态属性', () => {
    const html = renderToString(
      <Button variant="primary" disabled>
        确认行动
      </Button>,
    );
    expect(html).toContain('disabled');
    expect(html).toContain('确认行动');
  });

  it('Panel: 正确渲染战术标题与代号', () => {
    const html = renderToString(
      <Panel title="作战参数" codeName="SYS.GRID">
        <div>参数内容</div>
      </Panel>,
    );
    expect(html).toContain('作战参数');
    expect(html).toContain('SYS.GRID');
    expect(html).toContain('参数内容');
  });

  it('CardFrame: 正确渲染卡牌立绘、名称、费用与 SVG 几何框架', () => {
    const html = renderToString(
      <CardFrame
        cardId={'OP-VAN-001' as CardId}
        definition={{
          card_id: 'OP-VAN-001' as CardId,
          card_name_zh: '芬',
          card_type: 'operator',
          cost: 2 as Cost,
          rarity: 3,
          atk: 3,
          hp: 12 as HpValue,
          effect_trigger: 'none',
          effect_json: { trigger: 'none', actions: [] },
        }}
        variant="deck"
      />,
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('芬');
    expect(html).toContain('2'); // Cost
    expect(html).toContain('ATK 3');
    expect(html).toContain('<svg');
  });
});

describe('Phase 4: 卡牌视觉系统、只读图鉴与卡组编辑深化', () => {
  it('CardFrame: 通过 data-rarity 与 data-state 区分 3★/6★ 稀有度及不可出牌状态', async () => {
    const lowRarityHtml = renderToString(
      <CardFrame
        cardId={'OP-VAN-001' as CardId}
        definition={{
          card_id: 'OP-VAN-001' as CardId,
          card_name_zh: '芬',
          card_type: 'operator',
          cost: 2 as Cost,
          rarity: 3,
          atk: 3,
          hp: 12 as HpValue,
          effect_trigger: 'none',
          effect_json: { trigger: 'none', actions: [] },
        }}
        variant="hand"
        unplayable
      />,
    ).replace(/<!-- -->/g, '');
    expect(lowRarityHtml).toContain('data-rarity="3"');
    expect(lowRarityHtml).toContain('data-state="unplayable"');
    expect(lowRarityHtml).toContain('费用不足');
    expect(lowRarityHtml).not.toContain('card-frames');

    const highRarityHtml = renderToString(
      <CardFrame
        cardId={'OP-GUA-008' as CardId}
        definition={{
          card_id: 'OP-GUA-008' as CardId,
          card_name_zh: '银灰',
          card_type: 'operator',
          cost: 6 as Cost,
          rarity: 6,
          atk: 6,
          hp: 16 as HpValue,
          effect_trigger: 'none',
          effect_json: { trigger: 'none', actions: [] },
        }}
        variant="preview"
        selected
      />,
    ).replace(/<!-- -->/g, '');
    expect(highRarityHtml).toContain('data-rarity="6"');
    expect(highRarityHtml).toContain('data-state="selected"');
    expect(highRarityHtml).toContain('★★★★★★');
  });

  it('CardLibraryView: 全量只读展示 108 张官方卡牌且无伪库存锁', async () => {
    const { CardLibraryView } = await import('../../views/CardLibraryView');
    const html = renderToString(<CardLibraryView onBack={() => {}} />).replace(/<!-- -->/g, '');
    expect(html).toContain('罗德岛战术卡牌图鉴');
    expect(html).toContain('108');
    expect(html).not.toContain('未拥有');
    expect(html).not.toContain('招募获得');
  });

  it('DeckEditorView: 正确渲染高级搜索、费用曲线、职业分布与 20 张卡组校验（自由构筑）', async () => {
    const { DeckEditorView } = await import('../../views/DeckEditorView');
    const { setDeckMode } = await import('../../data/player-collection');
    // 默认构筑模式已改为收录模式（GACHA_PLAN_v0.3）；官方预设合法性在自由构筑下验证。
    setDeckMode('free');
    const html = renderToString(<DeckEditorView onBack={() => {}} />).replace(/<!-- -->/g, '');
    expect(html).toContain('平均费用');
    expect(html).toContain('费用分布');
    expect(html).toContain('20/20');
    expect(html).toContain('卡组合法');
    expect(html).toContain('自由构筑');
  });

  it('DeckEditorView: 收录模式下未持有干员拒收并显示持有徽标', async () => {
    const { DeckEditorView } = await import('../../views/DeckEditorView');
    const { setDeckMode } = await import('../../data/player-collection');
    setDeckMode('collection');
    const html = renderToString(<DeckEditorView onBack={() => {}} />).replace(/<!-- -->/g, '');
    expect(html).toContain('收录模式');
    // 默认载入的官方预设含未持有干员（新账户仅 3★×2），收录模式校验拒收
    expect(html).toContain('未持有「红豆」，收录模式下无法使用');
    // 已持有的 3★ 干员显示持有徽标
    expect(html).toContain('持有×2');
  });

  it('CardFrame & DeckEditorView: 卡组目录支持不点开详情直接减少携带数量(-)', async () => {
    const htmlWithRemove = renderToString(
      <CardFrame
        cardId={'OP-VAN-001' as CardId}
        definition={{
          card_id: 'OP-VAN-001' as CardId,
          card_name_zh: '芬',
          card_type: 'operator',
          cost: 2 as Cost,
          rarity: 3,
          atk: 3,
          hp: 12 as HpValue,
          effect_trigger: 'none',
          effect_json: { trigger: 'none', actions: [] },
        }}
        variant="deck"
        inDeckCount={1}
        maxInDeckCount={2}
        onActionClick={() => {}}
        onRemoveClick={() => {}}
      />,
    ).replace(/<!-- -->/g, '');
    expect(htmlWithRemove).toContain('aria-label="减少一张 芬"');
    expect(htmlWithRemove).toContain('1/2');

    const htmlZeroCount = renderToString(
      <CardFrame
        cardId={'OP-VAN-001' as CardId}
        definition={{
          card_id: 'OP-VAN-001' as CardId,
          card_name_zh: '芬',
          card_type: 'operator',
          cost: 2 as Cost,
          rarity: 3,
          atk: 3,
          hp: 12 as HpValue,
          effect_trigger: 'none',
          effect_json: { trigger: 'none', actions: [] },
        }}
        variant="deck"
        inDeckCount={0}
        maxInDeckCount={2}
        onActionClick={() => {}}
        onRemoveClick={() => {}}
      />,
    ).replace(/<!-- -->/g, '');
    expect(htmlZeroCount).not.toContain('aria-label="减少一张 芬"');

    const { DeckEditorView } = await import('../../views/DeckEditorView');
    const { setDeckMode } = await import('../../data/player-collection');
    setDeckMode('free');
    const editorHtml = renderToString(<DeckEditorView onBack={() => {}} />).replace(/<!-- -->/g, '');
    // 目录内已编入卡组的卡牌直接渲染 "-" 减量按钮，同时提供设施/支援独立筛选芯片
    expect(editorHtml).toContain('title="从卡组移出一张"');
    expect(editorHtml).toContain('>设施</button>');
    expect(editorHtml).toContain('>支援</button>');
  });

  it('卡牌类别区分: 设施(占格·HP) 与 支援(附着·限装1件) 在 CardFrame 与预览浮层中显著区分', async () => {
    const { DEMO_CARDS, PRESET_DECKS } = await import('../../client/gameData');
    const { createInitialGameState } = await import('../../game/engine');
    const { CardPreviewPopover } = await import('../battle/CardPreviewPopover');

    const facilityDef = DEMO_CARDS.find((c) => c.card_type === 'facility')!;
    const equipmentDef = DEMO_CARDS.find((c) => c.card_type === 'support')!;

    const facilityHtml = renderToString(
      <CardFrame cardId={facilityDef.card_id} definition={facilityDef} variant="deck" />,
    ).replace(/<!-- -->/g, '');
    expect(facilityHtml).toContain('data-support-subtype="facility"');
    expect(facilityHtml).toContain('🏗️ 设施');
    expect(facilityHtml).toContain('占格设施');
    expect(facilityHtml).toContain(`HP ${facilityDef.hp ?? 3}`);

    const equipmentHtml = renderToString(
      <CardFrame cardId={equipmentDef.card_id} definition={equipmentDef} variant="deck" />,
    ).replace(/<!-- -->/g, '');
    expect(equipmentHtml).toContain('data-support-subtype="equipment"');
    expect(equipmentHtml).toContain('🔧 支援');
    expect(equipmentHtml).toContain('支援装备·附着');
    expect(equipmentHtml).toContain('限装1件');

    const state = createInitialGameState({
      decks: { player_a: PRESET_DECKS[0], player_b: PRESET_DECKS[1] },
      cards: DEMO_CARDS,
      seed: 123,
    });
    const instA = Object.values(state.card_instances)[0];
    const previewState = {
      ...state,
      card_definitions: {
        ...state.card_definitions,
        [facilityDef.card_id]: facilityDef,
        [equipmentDef.card_id]: equipmentDef,
      },
      card_instances: {
        ...state.card_instances,
        'fac-inst': { ...instA, card_instance_id: 'fac-inst' as never, card_id: facilityDef.card_id },
        'eqp-inst': { ...instA, card_instance_id: 'eqp-inst' as never, card_id: equipmentDef.card_id },
      },
    };

    const facilityPopover = renderToString(
      <CardPreviewPopover
        state={previewState}
        hovered={{ instanceId: 'fac-inst' as never, rect: { left: 100, top: 200, right: 180, bottom: 300, width: 80, height: 100 } }}
      />,
    ).replace(/<!-- -->/g, '');
    expect(facilityPopover).toContain('🏗️ 设施');
    expect(facilityPopover).toContain('场地设施 · 占格部署');

    const equipmentPopover = renderToString(
      <CardPreviewPopover
        state={previewState}
        hovered={{ instanceId: 'eqp-inst' as never, rect: { left: 100, top: 200, right: 180, bottom: 300, width: 80, height: 100 } }}
      />,
    ).replace(/<!-- -->/g, '');
    expect(equipmentPopover).toContain('🔧 支援');
    expect(equipmentPopover).toContain('支援装备 · 附着强化');
  });

  it('RulesSupplementModal: 统一展示五大规则章节、设施/支援分离及词条图鉴（伏击与法伤并列呈现）', async () => {
    const { RulesSupplementModal } = await import('./RulesSupplementModal');
    const { StartView } = await import('../../views/StartView');

    const rulesHtml = renderToString(
      <RulesSupplementModal isOpen onClose={() => {}} />,
    ).replace(/<!-- -->/g, '');
    expect(rulesHtml).toContain('游戏规则补充说明');
    expect(rulesHtml).toContain('全部规则');
    expect(rulesHtml).toContain('回合与费用');
    expect(rulesHtml).toContain('01. 胜负判定、构筑规范与抽牌机制');
    expect(rulesHtml).toContain('02. 费用（CP）曲线与完整回合流程');
    expect(rulesHtml).toContain('03. 三路棋盘结构、站位规则与索敌顺位');
    expect(rulesHtml).toContain('04. 卡牌四大类别、主动撤离与位移交互');
    expect(rulesHtml).toContain('05. 统一伤害管线与词条图鉴');
    expect(rulesHtml).toContain('干员 · 战术 · 设施 · 支援');
    expect(rulesHtml).toContain('基础 CP：3 → 4 → 5 → 6 → 7 → 8');
    expect(rulesHtml).toContain('主动撤离不退还 CP（退款 0）');
    expect(rulesHtml).toContain('设施（6 张）· 独立卡牌类别与寿命限制');
    expect(rulesHtml).toContain('【法伤】');
    expect(rulesHtml).toContain('【伏击】');
    expect(rulesHtml).toContain('【突击】');
    expect(rulesHtml).toContain('紧急突击令');
    expect(rulesHtml).toContain('标记指令');
    expect(rulesHtml).toContain('近战单位位于后排时无法攻击敌方后排单位与敌方基本分');
    expect(rulesHtml).toContain('基础治疗量等于自身当前攻击力');
    expect(rulesHtml).toContain('近战距离、伤害等于当前攻击力的物理攻击能力');
    expect(rulesHtml).not.toContain('法术攻击');
    expect(rulesHtml).not.toContain('伏击客机制');
    expect(rulesHtml).not.toContain('集火指令');
    expect(rulesHtml).not.toContain('后手首次部署自动获【突击】');
    expect(rulesHtml).not.toContain('data-testid="ambusher-priority-popover"');

    const startHtml = renderToString(
      <StartView
        onHotseat={() => {}}
        onVsBot={() => {}}
        onOnline={() => {}}
        onDeckEditor={() => {}}
        onRecruitment={() => {}}
        onOpenRules={() => {}}
      />,
    ).replace(/<!-- -->/g, '');
    expect(startHtml).toContain('打开游戏规则补充说明');
    expect(startHtml).toContain('📖 规则说明');
  });

  it('RhodesCardBack: 使用罗德岛故障风卡背资产并支持翻开前按稀有度边缘漏光', async () => {
    const { RhodesCardBack } = await import('../cards/RhodesCardBack');

    const plainHtml = renderToString(<RhodesCardBack />).replace(/<!-- -->/g, '');
    expect(plainHtml).toContain('rhodes_card_back_1796257215323');
    expect(plainHtml).not.toContain('data-testid="card-back-rarity-leak"');

    const r4Html = renderToString(<RhodesCardBack rarityLeak={4} interactive />).replace(/<!-- -->/g, '');
    expect(r4Html).toContain('data-rarity-leak="4"');
    expect(r4Html).toContain('gacha-leak-under-4');
    expect(r4Html).toContain('gacha-leak-rim-4');
    expect(r4Html).not.toContain('gacha-leak-rays-6');

    const r5Html = renderToString(<RhodesCardBack rarityLeak={5} interactive />).replace(/<!-- -->/g, '');
    expect(r5Html).toContain('data-rarity-leak="5"');
    expect(r5Html).toContain('gacha-leak-under-5');
    expect(r5Html).toContain('gacha-leak-rim-5');

    const r6Html = renderToString(<RhodesCardBack rarityLeak={6} interactive />).replace(/<!-- -->/g, '');
    expect(r6Html).toContain('data-rarity-leak="6"');
    expect(r6Html).toContain('gacha-leak-under-6');
    expect(r6Html).not.toContain('gacha-leak-rays-6');
    expect(r6Html).toContain('gacha-leak-rim-6');
  });

  it('TacticalPackStage: 展示同款罗德岛卡包、强制右拉撕开指引，并在撕开时依最高稀有度绽放光芒', async () => {
    const { TacticalPackStage } = await import('../gacha/TacticalPackStage');
    const { StartView } = await import('../../views/StartView');

    const sealedHtml = renderToString(
      <TacticalPackStage packCount={10} maxRarity={6} phase="sealed" onTearPack={() => {}} />,
    ).replace(/<!-- -->/g, '');
    expect(sealedHtml).toContain('rhodes_tactical_pack_1796340031161');
    expect(sealedHtml).toContain('data-pack-phase="sealed"');
    expect(sealedHtml).not.toContain('data-testid="tear-pack-button"');
    expect(sealedHtml).toContain('data-testid="gacha-pack-tear-rail"');
    expect(sealedHtml).toContain('data-testid="gacha-pack-drag-ghost"');
    expect(sealedHtml).not.toContain('data-testid="gacha-pack-drag-guide"');
    expect(sealedHtml).not.toContain('data-testid="gacha-pack-gesture-hint"');
    expect(sealedHtml).toContain('role="slider"');
    expect(sealedHtml).toContain('aria-valuenow="0"');
    expect(sealedHtml).toContain('gacha-pack-nylon-weave');
    expect(sealedHtml).toContain('gacha-pack-pouch-seams');
    expect(sealedHtml).not.toContain('data-testid="gacha-pack-rarity-glow"');
    expect(sealedHtml).not.toContain('data-testid="gacha-pack-rarity-signal"');

    const burst4Html = renderToString(
      <TacticalPackStage packCount={10} maxRarity={4} phase="bursting" onTearPack={() => {}} />,
    ).replace(/<!-- -->/g, '');
    expect(burst4Html).toContain('gacha-pack-seam-4');
    expect(burst4Html).toContain('gacha-pack-cone-4');
    expect(burst4Html).toContain('gacha-pack-aura-4');
    expect(burst4Html).toContain('data-testid="gacha-pack-torn-lip"');
    expect(burst4Html).toContain('gacha-pack-lip-recoil');
    expect(burst4Html).toContain('★★★★');

    const burst6Html = renderToString(
      <TacticalPackStage packCount={10} maxRarity={6} phase="bursting" onTearPack={() => {}} />,
    ).replace(/<!-- -->/g, '');
    expect(burst6Html).toContain('gacha-pack-seam-6');
    expect(burst6Html).toContain('gacha-pack-cone-6');
    expect(burst6Html).toContain('gacha-pack-aura-6');
    expect(burst6Html).toContain('gacha-pack-shockwave-soft');
    expect(burst6Html).toContain('★★★★★★');

    const startHtml = renderToString(
      <StartView
        onDeckEditor={() => {}}
        onRecruitment={() => {}}
        onLibrary={() => {}}
      />,
    ).replace(/<!-- -->/g, '');
    expect(startHtml).toContain('data-testid="arknights-secretary-showcase"');
    expect(startHtml).toContain('data-testid="arknights-command-deck"');
    expect(startHtml).toContain('data-testid="start-backdrop-picker-btn"');
    expect(startHtml).toContain('更换背景');
    expect(startHtml).toContain('portrait.webp');
    expect(startHtml).toContain('更换看板干员');
  });

  it('干员寻访音效、每卡独立汇入光路与闭环初始界面契约', async () => {
    const { playGachaSfx } = await import('../../audio/bgmPlayer');
    const { RecruitmentView, computeStreamBeams } = await import('../../views/RecruitmentView');

    expect(() => {
      playGachaSfx('packZip', 6, 0.45);
      playGachaSfx('packTear', 6);
      playGachaSfx('packBurst', 6);
      playGachaSfx('flip', 5);
      playGachaSfx('rarity6', 6);
      playGachaSfx('dataStream');
      playGachaSfx('slotTick');
      playGachaSfx('coinSettle');
    }).not.toThrow();

    const beams = computeStreamBeams({
      containerRect: { left: 100, top: 80, width: 880, height: 620 },
      balanceRect: { left: 680, top: 96, width: 120, height: 24 },
      slotStatuses: [
        { isNew: true, afterCount: 1, convertedOriginite: 0 },
        { isNew: false, afterCount: 2, convertedOriginite: 150 },
        { isNew: false, afterCount: 2, convertedOriginite: 300 },
        { isNew: false, afterCount: 2, convertedOriginite: 150 },
      ],
      slotRects: [
        null,
        { left: 260, top: 280, width: 120, height: 192 },
        { left: 420, top: 280, width: 120, height: 192 },
        { left: 580, top: 280, width: 120, height: 192 },
      ],
    });
    expect(beams).toHaveLength(3);
    expect(beams.map((b) => b.slotIndex)).toEqual([1, 2, 3]);
    expect(new Set(beams.map((b) => b.startX)).size).toBe(3);
    // 所有重复卡牌光路均精准指向同一个合成玉余额数值中心
    expect(beams.every((b) => b.targetX === beams[0]!.targetX && b.targetY === beams[0]!.targetY)).toBe(true);
    expect(beams[0]!.targetX).toBeCloseTo(666.4, 1);
    expect(beams[0]!.targetY).toBeCloseTo(28, 1);

    const recruitmentHtml = renderToString(
      <RecruitmentView onBack={() => {}} onOpenDeckEditor={() => {}} />,
    ).replace(/<!-- -->/g, '');
    expect(recruitmentHtml).toContain('data-testid="gacha-balance-display"');
    expect(recruitmentHtml).toContain('合成玉 60000');
    expect(recruitmentHtml).toContain('单抽');
    expect(recruitmentHtml).toContain('十连');
    expect(recruitmentHtml).toContain('返回主菜单');
  });

  it('背景场景预设契约: SettingsModal 与 ScenicBackdrop 并列提供罗德岛暗纹及 11 张官方风景背景', async () => {
    const { SettingsModal } = await import('./SettingsModal');
    const { ScenicBackdrop, SCENIC_SCENE_OPTIONS, resolveScenicSceneId } = await import('./ScenicBackdrop');
    const { getAppSettings, resetAppSettings, updateAppSettings } = await import('../../data/app-settings');

    try {
      resetAppSettings();
      expect(SCENIC_SCENE_OPTIONS).toHaveLength(12);
      const settingsHtml = renderToString(
        <SettingsModal isOpen onClose={() => {}} />,
      ).replace(/<!-- -->/g, '');

      expect(settingsHtml).toContain('data-testid="backdrop-preset-auto"');
      expect(settingsHtml).toContain('data-testid="backdrop-preset-rhodes-watermark"');
      expect(settingsHtml).toContain('data-testid="backdrop-preset-victoria-street"');
      expect(settingsHtml).toContain('data-testid="backdrop-preset-laterano-cathedral"');
      expect(settingsHtml).toContain('data-testid="backdrop-preset-yan-mountain-city"');
      expect(settingsHtml).toContain('data-testid="backdrop-preset-rhinelab-corridor"');
      expect(settingsHtml).toContain('data-testid="backdrop-preset-siesta-coast"');
      expect(settingsHtml).toContain('bg_victoria_street.png');
      expect(settingsHtml).toContain('bg_siesta_coast.png');

      updateAppSettings({ backgroundPreset: 'siesta-coast' });
      const activePreset = getAppSettings().backgroundPreset;
      expect(resolveScenicSceneId('rhodes-bridge', activePreset)).toBe('siesta-coast');
      const overriddenHtml = renderToString(
        <ScenicBackdrop scene="rhodes-bridge" presetOverride={activePreset} />,
      ).replace(/<!-- -->/g, '');
      expect(overriddenHtml).toContain('data-scene="siesta-coast"');
      expect(overriddenHtml).toContain('bg_siesta_coast.png');
      expect(overriddenHtml).not.toContain('data-testid="rhodes-watermark"');

      updateAppSettings({ backgroundPreset: 'rhodes-watermark' });
      const watermarkHtml = renderToString(
        <ScenicBackdrop scene="rhodes-bridge" presetOverride={getAppSettings().backgroundPreset} />,
      ).replace(/<!-- -->/g, '');
      expect(watermarkHtml).toContain('data-scene="rhodes-watermark"');
      expect(watermarkHtml).toContain('data-testid="rhodes-watermark"');
      expect(watermarkHtml).not.toContain('bg_rhodes_bridge.png');
    } finally {
      resetAppSettings();
    }
  });
});

