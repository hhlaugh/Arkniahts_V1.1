import React, { useMemo, useState } from 'react';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { OrundumIcon } from '../components/ui/OrundumIcon';
import { ScenicBackdrop, ScenicBannerLayer } from '../components/ui/ScenicBackdrop';
import { TacticalCornerBrackets, TacticalCornerSlashes } from '../components/ui/TacticalCornerBrackets';
import { CORNER_CUTS } from '../components/ui/tokens';
import { PixelAvatar } from '../components/avatar/PixelAvatar';
import { getActiveAccountName, getActiveCollection, isTestAccount, isTestAccountName } from '../data/player-collection';
import { getCustomDecks } from '../client/gameData';
import { useAppSettings } from '../data/app-settings';
import {
  GLOBAL_BOARD_PRESETS,
  formatBoardProfileLabel,
  formatBoardProfileSummary,
  setGlobalBoardProfile,
  useGlobalBoardProfile,
} from '../data/board-preferences';
import { CLASSIC_BOARD_PROFILE, createCustomBoardProfile, validateBoardProfile } from '../game/board';
import type { BoardProfile } from '../game/types';
import { playTacticalSfx } from '../audio/bgmPlayer';

interface CombatModeSelectViewProps {
  readonly isTestVersion?: boolean;
  readonly onSelectBot: () => void;
  readonly onSelectOnline: () => void;
  readonly onSelectHotseat?: () => void;
  readonly onOpenDeckEditor?: () => void;
  readonly onBack: () => void;
  readonly onOpenSettings?: () => void;
  readonly onOpenRules?: () => void;
  readonly onLogout?: () => void;
}

type CombatBriefingId = 'bot' | 'online' | 'hotseat';

interface CombatBriefingMeta {
  readonly code: string;
  readonly title: string;
  readonly summary: string;
  readonly details: string;
  readonly scene: 'rhodes-command' | 'lungmen-night' | 'snowfield';
}

const COMBAT_BRIEFINGS: Record<CombatBriefingId, CombatBriefingMeta> = {
  bot: {
    code: 'PRTS-SIM 01',
    title: '单人战术演习（vs PRTS 模拟教官）',
    summary: '简单 / 普通双难度 AI',
    details: '可选简单或普通 AI，依部署费用、站位与阻挡规则展开对抗。',
    scene: 'rhodes-command',
  },
  online: {
    code: 'LINK-01 · P2P WEBRTC',
    title: '博士联机演习（P2P 对抗）',
    summary: 'P2P 房间码直连对战',
    details: '创建或输入 8 位房间码建立直连，双方各自编制完成调度后实时对抗。',
    scene: 'lungmen-night',
  },
  hotseat: {
    code: 'TEST-01 · LOCAL',
    title: '本地热座（双人同屏）',
    summary: '双人同屏交替操作',
    details: '双人于同一屏幕轮流调度、部署并结算战斗。',
    scene: 'snowfield',
  },
};

export function CombatModeSelectView({
  isTestVersion,
  onSelectBot,
  onSelectOnline,
  onSelectHotseat,
  onOpenDeckEditor,
  onBack,
  onOpenSettings,
  onOpenRules,
  onLogout,
}: CombatModeSelectViewProps) {
  const [activeBriefing, setActiveBriefing] = useState<CombatBriefingId>('bot');
  const [showBoardModal, setShowBoardModal] = useState(false);
  const globalBoard = useGlobalBoardProfile();
  const [draftBoard, setDraftBoard] = useState<BoardProfile>(globalBoard);
  const [showCustomLanes, setShowCustomLanes] = useState(globalBoard.mode !== 'classic');

  const { uiTheme } = useAppSettings();
  const isLight = uiTheme === 'light';
  const activeName = getActiveAccountName();
  const collection = getActiveCollection();
  const customDeckCount = getCustomDecks().length;
  const activeIsTest = isTestVersion ?? (isTestAccountName(activeName) || isTestAccount(activeName));
  const showHotseatMode = activeIsTest && Boolean(onSelectHotseat);
  const briefing = COMBAT_BRIEFINGS[activeBriefing === 'hotseat' && !showHotseatMode ? 'bot' : activeBriefing];

  const draftValidation = useMemo(() => validateBoardProfile(draftBoard), [draftBoard]);

  const openBoardConfig = () => {
    playTacticalSfx('click');
    setDraftBoard(globalBoard);
    setShowCustomLanes(globalBoard.mode !== 'classic' && !GLOBAL_BOARD_PRESETS.some((p) => p.profile.profileId === globalBoard.profileId));
    setShowBoardModal(true);
  };

  const setDraftLaneCount = (count: number) => {
    const clamped = Math.max(1, Math.min(5, count));
    const lanes = Array.from({ length: clamped }, (_, i) => {
      const existing = draftBoard.lanes[i];
      return {
        frontSlots: existing ? existing.frontSlots : 1,
        rearSlots: existing ? existing.rearSlots : 1,
      };
    });
    setDraftBoard(createCustomBoardProfile(lanes, `custom-${clamped}-lane`));
  };

  const updateDraftLaneSlot = (index: number, field: 'frontSlots' | 'rearSlots', value: number) => {
    const clamped = Math.max(0, Math.min(3, value));
    const lanes = draftBoard.lanes.map((lane, i) =>
      i === index
        ? {
            frontSlots: field === 'frontSlots' ? clamped : lane.frontSlots,
            rearSlots: field === 'rearSlots' ? clamped : lane.rearSlots,
          }
        : { frontSlots: lane.frontSlots, rearSlots: lane.rearSlots },
    );
    setDraftBoard(createCustomBoardProfile(lanes, `custom-${lanes.length}-lane`));
  };

  const handleSaveGlobalBoard = () => {
    if (!draftValidation.valid) return;
    setGlobalBoardProfile(draftBoard);
    playTacticalSfx('confirm');
    setShowBoardModal(false);
  };

  return (
    <div className="relative min-h-screen w-full bg-[#0e1318] text-[#e8e9e6] light:bg-[#eef2f6] light:text-slate-900 flex flex-col justify-between select-none overflow-x-hidden">
      <ScenicBackdrop
        scene="rhodes-bridge"
        fixed
        fullBleed
        opacityClassName="opacity-[0.82]"
        baseColor="#0d1217"
        tint={
          isLight
            ? 'radial-gradient(circle at 72% 28%, rgba(2,132,199,0.08) 0%, rgba(217,119,6,0.06) 46%, transparent 74%)'
            : 'radial-gradient(circle at 72% 28%, rgba(56,189,248,0.14) 0%, rgba(229,165,43,0.06) 46%, transparent 74%)'
        }
      />

      {/* 顶部终端栏 */}
      <header className="relative z-20 w-full bg-[#0a121b]/42 light:bg-white/44 backdrop-blur-md">
        <div className="w-full max-w-[1180px] mx-auto px-4 sm:px-6 py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="secondary"
              size="sm"
              cornerCut
              onClick={onBack}
              aria-label="返回罗德岛指挥中枢"
              className="min-h-[36px] sm:min-h-[34px] px-3 text-xs font-mono whitespace-nowrap shrink-0"
            >
              ← 返回指挥中枢
            </Button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm sm:text-base font-black tracking-[0.12em] text-slate-100 light:text-slate-900 m-0 leading-tight whitespace-nowrap">
                  作战接入 · 演习模式选择
                </h1>
                <span className="text-[11px] font-mono text-[#e5a52b] light:text-amber-700 tabular-nums whitespace-nowrap">
                  MODE SELECT
                </span>
              </div>
              <div className="text-[10px] sm:text-[11px] font-mono text-slate-300 light:text-slate-600 tracking-[0.1em] truncate">
                {activeIsTest ? '单人演习 / P2P 联机 / 本地热座' : '单人演习 / P2P 联机'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-x-4 gap-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-200 light:text-slate-800">
              <span className="inline-flex items-center gap-2 whitespace-nowrap">
                <PixelAvatar avatarId={collection.avatarId} size="sm" />
                <span className="text-slate-300 light:text-slate-600">博士</span>
                <strong className="text-white light:text-slate-900 font-bold">{activeName}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-500 light:text-slate-400">|</span>
              <span className="inline-flex items-center gap-1.5 text-amber-300 light:text-amber-700 font-bold whitespace-nowrap">
                <OrundumIcon size="sm" />
                <span>{collection.currency.originite}</span>
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onOpenRules ? (
                <Button
                  variant="outline"
                  size="sm"
                  cornerCut
                  onClick={onOpenRules}
                  aria-label="打开游戏规则补充说明"
                  className="min-h-[36px] sm:min-h-[32px] text-[11px] font-mono px-3 whitespace-nowrap shrink-0"
                >
                  📖 规则说明
                </Button>
              ) : (
                <Badge variant="rarity" value={6}>v1.1 规则</Badge>
              )}
              {onOpenSettings && (
                <Button
                  variant="secondary"
                  size="sm"
                  cornerCut
                  onClick={onOpenSettings}
                  aria-label="打开系统设置"
                  className="min-h-[36px] sm:min-h-[32px] text-[11px] font-mono px-3 whitespace-nowrap shrink-0"
                >
                  ⚙ 设置
                </Button>
              )}
              {onLogout && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onLogout}
                  aria-label="退出登录"
                  className="min-h-[36px] sm:min-h-[32px] text-[11px] font-mono px-2.5 text-slate-200 border border-sky-400/35 hover:border-rose-400 hover:text-rose-200 light:text-slate-700 light:border-slate-300 light:hover:border-rose-500 light:hover:text-rose-700 whitespace-nowrap shrink-0"
                >
                  退出登录
                </Button>
              )}
            </div>
          </div>
        </div>
        <div className="prts-grad-divider w-full" aria-hidden="true" />
      </header>

      {/* 主选择工作区：左右双列（左：作战通道态势 + 全局自定义棋盘/卡组 + 模式简报 / 右：单人演习 + 联机对抗 [+ 热座]） */}
      <main className="relative z-10 flex-1 w-full max-w-[1180px] mx-auto px-4 sm:px-6 py-4 sm:py-6 flex flex-col justify-center">
        <section
          aria-label="作战模式选择面板"
          className="holo-panel prts-panel-enter prts-grad-frame prts-grad-cyan relative bg-[#0a121b]/34 light:bg-white/36 backdrop-blur-[12px] overflow-hidden shadow-[0_20px_56px_rgba(0,0,0,0.46),inset_0_1px_0_rgba(125,211,252,0.2)] light:shadow-[0_18px_48px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.68)]"
        >
          <TacticalCornerBrackets tone="cyan" size="lg" />
          <div
            aria-hidden="true"
            className="prts-scanlines pointer-events-none absolute inset-0 opacity-[0.04] z-0"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.12) 2px, rgba(255,255,255,0.12) 4px)',
            }}
          />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* 左侧：场景态势图 + 全局战备配置（棋盘 & 卡组）+ 实时模式简报 */}
            <div className="lg:col-span-6 flex flex-col justify-between">
              <div className="relative flex-1 p-5 sm:p-6 flex flex-col justify-between gap-4 overflow-hidden">
                <ScenicBannerLayer
                  scene={briefing.scene}
                  fade="right"
                  translucent
                  opacityClassName="opacity-28 light:opacity-18 transition-opacity duration-300"
                  tint={
                    isLight
                      ? 'radial-gradient(circle at 74% 42%, rgba(2,132,199,0.1) 0%, rgba(217,119,6,0.06) 46%, transparent 72%)'
                      : 'radial-gradient(circle at 74% 42%, rgba(56,189,248,0.16) 0%, rgba(229,165,43,0.08) 46%, transparent 72%)'
                  }
                />
                <img
                  src="./assets/arknights/logos/rhodes_island_dark.png"
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none select-none hidden sm:block absolute right-6 top-1/2 -translate-y-1/2 w-36 h-36 object-contain opacity-[0.12] light:opacity-[0.06] z-0"
                />

                <div className="relative z-10 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-sky-400/25 light:border-slate-300/70">
                    <div className="flex items-center gap-2 text-[11px] font-mono tracking-[0.16em] text-sky-300 light:text-sky-700 font-bold">
                      <span className="prts-status-breath inline-block w-1.5 h-1.5 bg-[#e5a52b] light:bg-amber-600" aria-hidden="true" />
                      <span>OPERATIONS · 作战通道确认</span>
                    </div>
                    <span className="text-[11px] font-mono text-[#e5a52b] light:text-amber-700 tabular-nums">{briefing.code}</span>
                  </div>

                  <div className="space-y-1.5 pt-0.5">
                    <h2 className="text-2xl sm:text-3xl font-black tracking-[0.06em] text-white light:text-slate-900 m-0 leading-[1.15]">
                      选择战术演习模式
                    </h2>
                  </div>
                </div>

                {/* 全局战备入口：自定义棋盘 & 自定义卡组 */}
                <div
                  data-testid="mode-select-global-prep"
                  className="relative z-10 p-3 border border-sky-400/35 bg-[#0b141f]/44 light:border-slate-300/80 light:bg-white/50 backdrop-blur-md space-y-2.5"
                  style={{ clipPath: CORNER_CUTS.sm }}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="text-sky-300 light:text-sky-700 font-bold tracking-[0.14em] uppercase">
                      GLOBAL CONFIG · 全局战备配置
                    </span>
                    <span className="text-slate-300 light:text-slate-600 tabular-nums">
                      全模式默认同步
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="mode-select-custom-board-btn"
                      onClick={openBoardConfig}
                      className="group p-2.5 border border-[#e5a52b]/45 bg-[#111b26]/52 hover:border-[#e5a52b] hover:bg-[#192636]/66 light:border-amber-500/45 light:bg-white/62 light:hover:border-amber-600 light:hover:bg-amber-50/70 text-left transition-colors cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span className="text-[#e5a52b] light:text-amber-700 font-bold">自定义棋盘</span>
                        <span className="text-slate-300 light:text-slate-600 group-hover:text-amber-300 light:group-hover:text-amber-700">配置 →</span>
                      </div>
                      <div className="text-xs font-extrabold text-white light:text-slate-900 truncate">
                        {formatBoardProfileLabel(globalBoard)}
                      </div>
                      <div className="text-[10px] font-mono text-slate-300 light:text-slate-600 truncate">
                        {formatBoardProfileSummary(globalBoard)}
                      </div>
                    </button>

                    {onOpenDeckEditor && (
                      <button
                        type="button"
                        data-testid="mode-select-custom-deck-btn"
                        onClick={() => {
                          playTacticalSfx('click');
                          onOpenDeckEditor();
                        }}
                        className="group p-2.5 border border-sky-400/45 bg-[#101924]/52 hover:border-sky-300 hover:bg-[#162536]/66 light:border-sky-500/45 light:bg-white/62 light:hover:border-sky-600 light:hover:bg-sky-50/70 text-left transition-colors cursor-pointer space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                          <span className="text-sky-300 light:text-sky-700 font-bold">自定义卡组</span>
                          <span className="text-slate-300 light:text-slate-600 group-hover:text-sky-200 light:group-hover:text-sky-700">整备 →</span>
                        </div>
                        <div className="text-xs font-extrabold text-white light:text-slate-900 truncate">
                          打开卡组构筑器
                        </div>
                        <div className="text-[10px] font-mono text-slate-300 light:text-slate-600 tabular-nums">
                          已存 {customDeckCount} 套自建 · 20 张编队
                        </div>
                      </button>
                    )}
                  </div>
                </div>

                <div className="relative z-10 flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-200 light:text-slate-700">
                  <span className="px-2.5 py-1 border border-sky-400/35 bg-[#0b1219]/48 text-sky-200 light:border-sky-300 light:bg-white/55 light:text-sky-800 backdrop-blur-sm">
                    20 张标准编队
                  </span>
                  <span className="px-2.5 py-1 border border-amber-400/35 bg-[#0b1219]/48 text-amber-200 light:border-amber-300 light:bg-white/55 light:text-amber-800 backdrop-blur-sm">
                    经典三路 / 自定义路数
                  </span>
                  <span className="px-2.5 py-1 border border-slate-400/35 bg-[#0b1219]/48 text-slate-200 light:border-slate-300 light:bg-white/55 light:text-slate-700 backdrop-blur-sm">
                    后手开局获赠【突击】战术卡
                  </span>
                </div>
              </div>

              <div className="prts-grad-divider mx-4 sm:mx-6" aria-hidden="true" />

              <div className="p-4 sm:px-6 sm:py-4 bg-[#090f15]/38 light:bg-white/42 backdrop-blur-sm space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-sky-400/20 light:border-slate-300/70">
                  <span className="text-[11px] font-mono tracking-[0.16em] text-sky-300 light:text-sky-700 font-bold">
                    BRIEFING · 模式简报
                  </span>
                  <span className="text-[11px] font-mono text-[#e5a52b] light:text-amber-700 tabular-nums">
                    {briefing.code}
                  </span>
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-white light:text-slate-900 m-0">
                    {briefing.title}
                  </h3>
                  <span className="text-[11px] font-mono text-slate-300 light:text-slate-600">
                    {briefing.summary}
                  </span>
                </div>
                <p className="text-xs text-slate-200 light:text-slate-700 leading-relaxed m-0">
                  {briefing.details}
                </p>
              </div>
            </div>

            {/* 右侧：作战模式选项卡栈 */}
            <div className="lg:col-span-6 flex flex-col border-t lg:border-t-0 lg:border-l border-sky-400/25 light:border-slate-300/70 bg-[#0a1017]/30 light:bg-white/32 backdrop-blur-sm p-4 sm:p-5 gap-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-sky-400/20 light:border-slate-300/70">
                <span className="text-[11px] font-mono tracking-[0.16em] text-sky-300 light:text-sky-700 font-bold">
                  COMBAT MODES · 作战模式
                </span>
                <span className="text-[11px] font-mono text-slate-300 light:text-slate-600 tabular-nums">
                  {showHotseatMode ? '3 项可选通道' : '2 项可选通道'}
                </span>
              </div>

              <div className="flex-1 flex flex-col justify-center gap-3">
                {/* 选项 1：单人战术演习 */}
                <div
                  onMouseEnter={() => setActiveBriefing('bot')}
                  onFocus={() => setActiveBriefing('bot')}
                  onClick={onSelectBot}
                  className="holo-frame prts-module-tile prts-grad-frame prts-grad-amber prts-grad-interactive group relative p-4 bg-[#141a24]/44 hover:bg-[#1a222f]/58 light:bg-white/46 light:hover:bg-white/62 backdrop-blur-md cursor-pointer overflow-hidden"
                  style={{ clipPath: CORNER_CUTS.md }}
                >
                  <TacticalCornerBrackets tone="amber" size="sm" />
                  <ScenicBannerLayer
                    scene="rhodes-command"
                    fade="right"
                    translucent
                    opacityClassName="opacity-22 group-hover:opacity-34 light:opacity-14 light:group-hover:opacity-22 transition-opacity"
                    tint={
                      isLight
                        ? 'radial-gradient(circle at 78% 45%, rgba(217,119,6,0.1) 0%, transparent 66%)'
                        : 'radial-gradient(circle at 78% 45%, rgba(229,165,43,0.18) 0%, transparent 66%)'
                    }
                  />

                  <div className="relative z-10 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <TacticalCornerSlashes tone="amber" />
                      <span className="text-[10px] font-mono font-semibold text-[#e5a52b] light:text-amber-700 tracking-wider">
                        演习项目 01 · PRTS SIM
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-base sm:text-lg font-black text-white group-hover:text-[#fcd34d] light:text-slate-900 light:group-hover:text-amber-700 transition-colors m-0">
                        单人战术演习（vs PRTS 模拟教官）
                      </h3>
                      <p className="text-xs text-slate-200 light:text-slate-700 leading-relaxed m-0">
                        可选简单 / 普通难度 AI，支持 1~5 路棋盘。
                      </p>
                    </div>

                    <div className="pt-0.5 flex items-center justify-between gap-3">
                      <span className="text-[11px] font-mono text-amber-200/90 light:text-amber-700">单机演习</span>
                      <Button
                        variant="primary"
                        size="md"
                        cornerCut
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectBot();
                        }}
                        className="min-h-[38px] px-5 font-black tracking-[0.1em] whitespace-nowrap"
                      >
                        进入单人演习 →
                      </Button>
                    </div>
                  </div>
                </div>

                {/* 选项 2：博士联机演习 */}
                <div
                  onMouseEnter={() => setActiveBriefing('online')}
                  onFocus={() => setActiveBriefing('online')}
                  onClick={onSelectOnline}
                  className="holo-frame prts-module-tile prts-grad-frame prts-grad-rose prts-grad-interactive group relative p-4 bg-[#141722]/44 hover:bg-[#1c1f2e]/58 light:bg-white/46 light:hover:bg-white/62 backdrop-blur-md cursor-pointer overflow-hidden"
                  style={{ clipPath: CORNER_CUTS.md }}
                >
                  <TacticalCornerBrackets tone="rose" size="sm" />
                  <ScenicBannerLayer
                    scene="lungmen-night"
                    fade="right"
                    translucent
                    opacityClassName="opacity-22 group-hover:opacity-34 light:opacity-14 light:group-hover:opacity-22 transition-opacity"
                    tint={
                      isLight
                        ? 'radial-gradient(circle at 78% 45%, rgba(225,29,72,0.08) 0%, transparent 66%)'
                        : 'radial-gradient(circle at 78% 45%, rgba(244,63,94,0.16) 0%, transparent 66%)'
                    }
                  />

                  <div className="relative z-10 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <TacticalCornerSlashes tone="rose" />
                      <span className="text-[10px] font-mono font-semibold text-rose-300 light:text-rose-700 tracking-wider">
                        LINK-01 · P2P WEBRTC · 演习项目 02
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-base sm:text-lg font-black text-slate-100 group-hover:text-rose-200 light:text-slate-900 light:group-hover:text-rose-700 transition-colors m-0">
                        博士联机演习（P2P 对抗）
                      </h3>
                      <p className="text-xs text-slate-200 light:text-slate-700 leading-relaxed m-0">
                        8 位房间码点对点直连实时对战。
                      </p>
                    </div>

                    <div className="pt-0.5 flex items-center justify-between gap-3">
                      <span className="text-[11px] font-mono text-rose-200/90 light:text-rose-700">P2P 直连</span>
                      <Button
                        variant="outline"
                        size="md"
                        cornerCut
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectOnline();
                        }}
                        className="min-h-[38px] px-5 border-rose-400/60 text-rose-200 hover:bg-rose-500/15 hover:border-rose-300 light:border-rose-400 light:text-rose-700 light:hover:bg-rose-50 light:hover:border-rose-600 whitespace-nowrap"
                      >
                        进入联机大厅 →
                      </Button>
                    </div>
                  </div>
                </div>

                {/* 选项 3：本地热座（仅测试账号权限可见） */}
                {showHotseatMode && (
                  <div
                    onMouseEnter={() => setActiveBriefing('hotseat')}
                    onFocus={() => setActiveBriefing('hotseat')}
                    onClick={onSelectHotseat}
                    className="holo-frame prts-module-tile prts-grad-frame prts-grad-cyan prts-grad-interactive group relative p-4 bg-[#0f1924]/44 hover:bg-[#142333]/58 light:bg-white/46 light:hover:bg-white/62 backdrop-blur-md cursor-pointer overflow-hidden"
                    style={{ clipPath: CORNER_CUTS.md }}
                  >
                    <TacticalCornerBrackets tone="cyan" size="sm" />
                    <ScenicBannerLayer
                      scene="snowfield"
                      fade="right"
                      translucent
                      opacityClassName="opacity-22 group-hover:opacity-34 light:opacity-14 light:group-hover:opacity-22 transition-opacity"
                      tint={
                        isLight
                          ? 'radial-gradient(circle at 78% 45%, rgba(2,132,199,0.08) 0%, transparent 66%)'
                          : 'radial-gradient(circle at 78% 45%, rgba(56,189,248,0.16) 0%, transparent 66%)'
                      }
                    />

                    <div className="relative z-10 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <TacticalCornerSlashes tone="cyan" />
                        <span className="text-[10px] font-mono font-semibold text-sky-300 light:text-sky-700 tracking-wider">
                          TEST-01 · LOCAL
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                        <div className="space-y-0.5">
                          <h3 className="text-sm sm:text-base font-bold text-slate-100 group-hover:text-sky-200 light:text-slate-900 light:group-hover:text-sky-700 transition-colors m-0">
                            本地热座（双人同屏）
                          </h3>
                          <p className="text-[11px] text-slate-200 light:text-slate-700 leading-snug m-0">
                            双人同屏交替操作。
                          </p>
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          cornerCut
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectHotseat?.();
                          }}
                          className="min-h-[38px] px-4 border-sky-400/50 hover:border-sky-300 light:border-sky-400 light:hover:border-sky-600 whitespace-nowrap shrink-0"
                        >
                          同屏对战 →
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-20 w-full bg-[#0b121a]/42 light:bg-white/44 backdrop-blur-md">
        <div className="prts-grad-divider w-full" aria-hidden="true" />
        <div className="w-full max-w-[1180px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300 light:text-slate-600">
          <span>舟塔自走牌 v1.1</span>
          <span>作战模式选择</span>
        </div>
      </footer>

      {/* 全局自定义棋盘设置弹窗 */}
      <Modal
        isOpen={showBoardModal}
        onClose={() => setShowBoardModal(false)}
        title="全局自定义棋盘配置"
        codeName="BOARD.GLOBAL"
        size="lg"
        footer={
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowCustomLanes(false);
                setDraftBoard(CLASSIC_BOARD_PROFILE);
                playTacticalSfx('click');
              }}
            >
              恢复经典三路
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setShowBoardModal(false)}>
                取消
              </Button>
              <Button
                variant="primary"
                size="sm"
                cornerCut
                disabled={!draftValidation.valid}
                data-testid="global-board-save-btn"
                onClick={handleSaveGlobalBoard}
              >
                保存全局棋盘
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 light:text-slate-700">
            <span>配置后将自动作为单人演习、P2P 联机建房与本地热座的默认战场地形。</span>
            <span className="font-mono text-amber-300 light:text-amber-700 font-bold">
              {formatBoardProfileSummary(draftBoard)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {GLOBAL_BOARD_PRESETS.map((preset) => {
              const active = !showCustomLanes && draftBoard.profileId === preset.profile.profileId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setShowCustomLanes(false);
                    setDraftBoard(preset.profile);
                    playTacticalSfx('click');
                  }}
                  className={`px-2.5 py-1.5 text-[11px] font-mono border cursor-pointer transition ${
                    active
                      ? 'bg-[#e5a52b]/20 text-[#e5a52b] border-[#e5a52b] light:bg-amber-50 light:text-amber-800 light:border-amber-600 font-bold'
                      : 'bg-[#101419]/80 text-slate-300 border-[#2f3943] hover:border-slate-500 light:bg-white light:text-slate-700 light:border-slate-300 light:hover:border-slate-400'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setShowCustomLanes(true);
                if (draftBoard.mode === 'classic') {
                  setDraftLaneCount(draftBoard.laneCount);
                }
                playTacticalSfx('click');
              }}
              className={`px-2.5 py-1.5 text-[11px] font-mono border cursor-pointer transition ${
                showCustomLanes
                  ? 'bg-sky-500/20 text-sky-300 border-sky-400 light:bg-sky-50 light:text-sky-700 light:border-sky-500 font-bold'
                  : 'bg-[#101419]/80 text-slate-300 border-[#2f3943] hover:border-slate-500 light:bg-white light:text-slate-700 light:border-slate-300 light:hover:border-slate-400'
              }`}
            >
              ⚙ 自由调整 1~5 路
            </button>
          </div>

          {draftBoard.mode !== 'classic' && (
            <div className="px-3 py-2 bg-amber-950/55 border border-amber-500/45 text-[11px] text-amber-200 light:bg-amber-50 light:border-amber-300 light:text-amber-800">
              ⚠️ 自定义模式尚未单独平衡：卡牌数值按经典 3 路设计，不会随路数缩放。
            </div>
          )}

          <div className="p-3 bg-[#0e141b]/75 border border-[#2a3440] light:bg-slate-50/90 light:border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span className="text-slate-400 light:text-slate-600">路线数:</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setShowCustomLanes(true);
                    setDraftLaneCount(n);
                  }}
                  className={`px-2.5 py-0.5 border cursor-pointer ${
                    draftBoard.laneCount === n
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200 light:bg-sky-50 light:border-sky-500 light:text-sky-700 font-bold'
                      : 'bg-[#161c24] border-[#2e3844] text-slate-400 hover:text-white light:bg-white light:border-slate-300 light:text-slate-600 light:hover:text-slate-900'
                  }`}
                >
                  {n} 路
                </button>
              ))}
              {!draftValidation.valid && (
                <span className="text-rose-300 light:text-rose-700 ml-2">⚠ {draftValidation.errors[0]}</span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
              {draftBoard.lanes.map((lane, idx) => (
                <div
                  key={lane.laneId}
                  className="p-2 bg-[#141b23] border border-[#28323e] light:bg-white light:border-slate-200 space-y-1.5 text-[11px] font-mono"
                >
                  <div className="font-bold text-amber-300 light:text-amber-700">{lane.laneId}</div>
                  <label className="flex items-center justify-between text-slate-300 light:text-slate-700">
                    <span>前排 F</span>
                    <select
                      value={lane.frontSlots}
                      onChange={(e) => {
                        setShowCustomLanes(true);
                        updateDraftLaneSlot(idx, 'frontSlots', Number(e.target.value));
                      }}
                      className="bg-[#0d1116] border border-[#323d4a] px-1.5 py-0.5 text-white light:bg-slate-50 light:border-slate-300 light:text-slate-900"
                    >
                      {[0, 1, 2, 3].map((v) => (
                        <option key={v} value={v}>{v}格</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center justify-between text-slate-300 light:text-slate-700">
                    <span>后排 R</span>
                    <select
                      value={lane.rearSlots}
                      onChange={(e) => {
                        setShowCustomLanes(true);
                        updateDraftLaneSlot(idx, 'rearSlots', Number(e.target.value));
                      }}
                      className="bg-[#0d1116] border border-[#323d4a] px-1.5 py-0.5 text-white light:bg-slate-50 light:border-slate-300 light:text-slate-900"
                    >
                      {[0, 1, 2, 3].map((v) => (
                        <option key={v} value={v}>{v}格</option>
                      ))}
                    </select>
                  </label>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
