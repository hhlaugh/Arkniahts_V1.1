import React, { useState } from 'react';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { OrundumIcon } from '../components/ui/OrundumIcon';
import { RhodesWatermarkBackdrop } from '../components/ui/RhodesWatermark';
import { ScenicBackdrop, ScenicBannerLayer } from '../components/ui/ScenicBackdrop';
import { TacticalCornerBrackets, TacticalCornerSlashes } from '../components/ui/TacticalCornerBrackets';
import { CORNER_CUTS } from '../components/ui/tokens';
import { PixelAvatar } from '../components/avatar/PixelAvatar';
import { getActiveAccountName, getActiveCollection, isTestAccount, isTestAccountName } from '../data/player-collection';
import { useAppSettings } from '../data/app-settings';

interface CombatModeSelectViewProps {
  readonly isTestVersion?: boolean;
  readonly onSelectBot: () => void;
  readonly onSelectOnline: () => void;
  readonly onSelectHotseat?: () => void;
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
    summary: '支持简单 / 普通双难度推演 · 部署冷却与【突击】指令生效',
    details:
      '博士率领 20 张整备编制接入 PRTS 模拟对抗；出击前可选择简单（基础启发式）或普通（战斗前瞻与费用统筹）双难度教官，依循部署费用、前后排站位与阻挡规则展开推演。',
    scene: 'rhodes-command',
  },
  online: {
    code: 'LINK-01 · P2P WEBRTC',
    title: '博士联机演习（P2P 对抗）',
    summary: '免服务器点对点实时对战 · 房间信标码直连',
    details:
      '创建或输入好友房间信标码建立 WebRTC 加密直连，双方各自使用己方编队完成起手调度并展开同步三路对决。',
    scene: 'lungmen-night',
  },
  hotseat: {
    code: 'TEST-01 · LOCAL',
    title: '本地热座（双人同屏）',
    summary: '测试版本专属 · 双人同屏交替推演沙盘',
    details:
      '测试终端授权开放：双人于同一屏幕轮流完成调度、部署与技能结算，用于快速验证卡组配合与三路对战规则。',
    scene: 'snowfield',
  },
};

export function CombatModeSelectView({
  isTestVersion,
  onSelectBot,
  onSelectOnline,
  onSelectHotseat,
  onBack,
  onOpenSettings,
  onOpenRules,
  onLogout,
}: CombatModeSelectViewProps) {
  const [activeBriefing, setActiveBriefing] = useState<CombatBriefingId>('bot');
  const { uiTheme } = useAppSettings();
  const isLight = uiTheme === 'light';
  const activeName = getActiveAccountName();
  const collection = getActiveCollection();
  const activeIsTest = isTestVersion ?? (isTestAccountName(activeName) || isTestAccount(activeName));
  const showHotseatMode = activeIsTest && Boolean(onSelectHotseat);
  const briefing = COMBAT_BRIEFINGS[activeBriefing === 'hotseat' && !showHotseatMode ? 'bot' : activeBriefing];

  return (
    <div className="relative min-h-screen w-full bg-[#0e1318] text-[#e8e9e6] light:bg-[#eef2f6] light:text-slate-900 flex flex-col justify-between select-none overflow-x-hidden">
      <ScenicBackdrop
        scene="rhodes-bridge"
        fixed
        fade="diagonal-tr"
        opacityClassName="opacity-[0.44] light:opacity-[0.22]"
        baseColor="#0d1217"
        tint={
          isLight
            ? 'radial-gradient(circle at 72% 28%, rgba(2,132,199,0.08) 0%, rgba(217,119,6,0.06) 46%, transparent 74%)'
            : 'radial-gradient(circle at 72% 28%, rgba(56,189,248,0.14) 0%, rgba(229,165,43,0.06) 46%, transparent 74%)'
        }
      />
      <RhodesWatermarkBackdrop />
      <div
        aria-hidden="true"
        className="prts-grid pointer-events-none fixed inset-0 opacity-[0.04] z-0"
        style={{
          backgroundImage: isLight
            ? `
              linear-gradient(to right, rgba(15,23,42,0.08) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(15,23,42,0.08) 1px, transparent 1px)
            `
            : `
              linear-gradient(to right, rgba(148,163,184,0.18) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(148,163,184,0.18) 1px, transparent 1px)
            `,
          backgroundSize: '32px 32px',
        }}
      />

      {/* 顶部终端栏 */}
      <header className="relative z-20 w-full bg-[#0f151c]/90 light:bg-white/95 backdrop-blur-md">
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
              <div className="text-[10px] sm:text-[11px] font-mono text-slate-400 light:text-slate-600 tracking-[0.1em] truncate">
                {activeIsTest
                  ? 'TEST SANDBOX · 选择单人演习、P2P 联机或本地热座'
                  : 'PRTS OPERATIONS · 请选择单人模拟或 P2P 好友对抗'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-x-4 gap-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-300 light:text-slate-700">
              <span className="inline-flex items-center gap-2 whitespace-nowrap">
                <PixelAvatar avatarId={collection.avatarId} size="sm" />
                <span className="text-slate-400 light:text-slate-500">博士</span>
                <strong className="text-white light:text-slate-900 font-bold">{activeName}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-600 light:text-slate-300">|</span>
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
                  className="min-h-[36px] sm:min-h-[32px] text-[11px] font-mono px-2.5 text-slate-300 border border-[#3a4552] hover:border-rose-400 hover:text-rose-200 light:text-slate-600 light:border-slate-300 light:hover:border-rose-500 light:hover:text-rose-700 whitespace-nowrap shrink-0"
                >
                  退出登录
                </Button>
              )}
            </div>
          </div>
        </div>
        <div className="prts-grad-divider w-full" aria-hidden="true" />
      </header>

      {/* 主选择工作区：左右双列（左：作战通道态势 + 模式简报 / 右：单人演习 + 联机对抗 [+ 热座]） */}
      <main className="relative z-10 flex-1 w-full max-w-[1180px] mx-auto px-4 sm:px-6 py-4 sm:py-6 flex flex-col justify-center">
        <section
          aria-label="作战模式选择面板"
          className="holo-panel prts-panel-enter prts-grad-frame prts-grad-cyan relative bg-[#0c131a]/90 light:bg-white/95 backdrop-blur-md overflow-hidden"
        >
          <TacticalCornerBrackets tone="cyan" size="lg" />
          <div
            aria-hidden="true"
            className="prts-scanlines pointer-events-none absolute inset-0 opacity-[0.06] z-0"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.12) 2px, rgba(255,255,255,0.12) 4px)',
            }}
          />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* 左侧：场景态势图 + 实时模式简报 */}
            <div className="lg:col-span-6 flex flex-col justify-between">
              <div className="relative flex-1 p-5 sm:p-6 flex flex-col justify-between gap-4 overflow-hidden">
                <ScenicBannerLayer
                  scene={briefing.scene}
                  fade="right"
                  opacityClassName="opacity-55 light:opacity-26 transition-opacity duration-300"
                  tint={
                    isLight
                      ? 'radial-gradient(circle at 74% 42%, rgba(2,132,199,0.1) 0%, rgba(217,119,6,0.06) 46%, transparent 72%)'
                      : 'radial-gradient(circle at 74% 42%, rgba(56,189,248,0.18) 0%, rgba(229,165,43,0.08) 46%, transparent 72%)'
                  }
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-0"
                  style={{
                    background: isLight
                      ? 'linear-gradient(96deg, rgba(255,255,255,0.95) 0%, rgba(248,250,252,0.82) 54%, rgba(248,250,252,0.48) 100%)'
                      : 'linear-gradient(96deg, rgba(10,16,23,0.95) 0%, rgba(12,19,27,0.8) 54%, rgba(12,19,27,0.44) 100%)',
                  }}
                />
                <img
                  src="./assets/arknights/logos/rhodes_island_dark.png"
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none select-none hidden sm:block absolute right-6 top-1/2 -translate-y-1/2 w-36 h-36 object-contain opacity-[0.15] light:opacity-[0.06] z-0"
                />

                <div className="relative z-10 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-sky-400/20 light:border-slate-200">
                    <div className="flex items-center gap-2 text-[11px] font-mono tracking-[0.16em] text-sky-300 light:text-sky-700">
                      <span className="prts-status-breath inline-block w-1.5 h-1.5 bg-[#e5a52b] light:bg-amber-600" aria-hidden="true" />
                      <span>OPERATIONS · 作战通道确认</span>
                    </div>
                    <span className="text-[11px] font-mono text-[#e5a52b] light:text-amber-700 tabular-nums">{briefing.code}</span>
                  </div>

                  <div className="space-y-1.5 pt-0.5">
                    <h2 className="text-2xl sm:text-3xl font-black tracking-[0.06em] text-white light:text-slate-900 m-0 leading-[1.15]">
                      选择战术演习模式
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-200/90 light:text-slate-600 leading-relaxed max-w-lg m-0">
                      请根据当前作战需求接入单人模拟对抗或博士好友实时联机；进入后将完成 20 张编队与棋盘规格配置。
                    </p>
                  </div>
                </div>

                <div className="relative z-10 flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-300 light:text-slate-700">
                  <span className="px-2.5 py-1 border border-sky-400/35 bg-[#0b1219]/85 text-sky-200 light:border-sky-300 light:bg-sky-50 light:text-sky-800">
                    20 张标准编队
                  </span>
                  <span className="px-2.5 py-1 border border-amber-400/35 bg-[#0b1219]/85 text-amber-200 light:border-amber-300 light:bg-amber-50 light:text-amber-800">
                    经典三路 / 自定义路数
                  </span>
                  <span className="px-2.5 py-1 border border-slate-500/40 bg-[#0b1219]/85 text-slate-300 light:border-slate-300 light:bg-slate-100 light:text-slate-700">
                    后手开局获赠【突击】战术卡
                  </span>
                </div>
              </div>

              <div className="prts-grad-divider mx-4 sm:mx-6" aria-hidden="true" />

              <div className="p-4 sm:px-6 sm:py-4 bg-[#090f15]/82 light:bg-slate-50/95 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-sky-400/15 light:border-slate-200">
                  <span className="text-[11px] font-mono tracking-[0.16em] text-sky-300 light:text-sky-700">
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
                  <span className="text-[11px] font-mono text-slate-400 light:text-slate-500">
                    {briefing.summary}
                  </span>
                </div>
                <p className="text-xs text-slate-300 light:text-slate-600 leading-relaxed m-0">
                  {briefing.details}
                </p>
              </div>
            </div>

            {/* 右侧：作战模式选项卡栈 */}
            <div className="lg:col-span-6 flex flex-col border-t lg:border-t-0 lg:border-l border-sky-400/20 light:border-slate-200 bg-[#0a1017]/82 light:bg-slate-50/75 p-4 sm:p-5 gap-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-sky-400/20 light:border-slate-200">
                <span className="text-[11px] font-mono tracking-[0.16em] text-sky-300 light:text-sky-700">
                  COMBAT MODES · 作战模式
                </span>
                <span className="text-[11px] font-mono text-slate-400 light:text-slate-500 tabular-nums">
                  {showHotseatMode ? '3 项可选通道' : '2 项可选通道'}
                </span>
              </div>

              <div className="flex-1 flex flex-col justify-center gap-3">
                {/* 选项 1：单人战术演习 */}
                <div
                  onMouseEnter={() => setActiveBriefing('bot')}
                  onFocus={() => setActiveBriefing('bot')}
                  onClick={onSelectBot}
                  className="holo-frame prts-module-tile prts-grad-frame prts-grad-amber prts-grad-interactive group relative p-4 bg-gradient-to-br from-[#231b0e]/92 via-[#15181d]/92 to-[#0e1319]/95 light:bg-gradient-to-br light:from-amber-50/85 light:via-white light:to-slate-50 cursor-pointer overflow-hidden"
                  style={{ clipPath: CORNER_CUTS.md }}
                >
                  <TacticalCornerBrackets tone="amber" size="sm" />
                  <ScenicBannerLayer
                    scene="rhodes-command"
                    fade="right"
                    opacityClassName="opacity-36 group-hover:opacity-50 light:opacity-18 light:group-hover:opacity-26 transition-opacity"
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
                      <p className="text-xs text-slate-300 light:text-slate-600 leading-relaxed m-0">
                        博士率领己方整备编队接入 PRTS 模拟对抗，教官严格依循部署、阻挡与站位规则推演。
                      </p>
                    </div>

                    <div className="pt-0.5 flex items-center justify-between gap-3">
                      <span className="text-[11px] font-mono text-amber-200/85 light:text-amber-700">单机模拟 · 即时部署</span>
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
                  className="holo-frame prts-module-tile prts-grad-frame prts-grad-rose prts-grad-interactive group relative p-4 bg-gradient-to-br from-[#1b1218]/90 via-[#13171e]/92 to-[#0d1218]/95 light:bg-gradient-to-br light:from-rose-50/80 light:via-white light:to-slate-50 cursor-pointer overflow-hidden"
                  style={{ clipPath: CORNER_CUTS.md }}
                >
                  <TacticalCornerBrackets tone="rose" size="sm" />
                  <ScenicBannerLayer
                    scene="lungmen-night"
                    fade="right"
                    opacityClassName="opacity-34 group-hover:opacity-48 light:opacity-18 light:group-hover:opacity-26 transition-opacity"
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
                      <p className="text-xs text-slate-300 light:text-slate-600 leading-relaxed m-0">
                        与另一位博士建立点对点战术信标连线，生成演习房间码即可实时展开跨终端对抗。
                      </p>
                    </div>

                    <div className="pt-0.5 flex items-center justify-between gap-3">
                      <span className="text-[11px] font-mono text-rose-200/80 light:text-rose-700">好友联机 · 房间码直连</span>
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
                    className="holo-frame prts-module-tile prts-grad-frame prts-grad-cyan prts-grad-interactive group relative p-4 bg-gradient-to-br from-[#0e1b24]/90 via-[#121820]/92 to-[#0d1218]/95 light:bg-gradient-to-br light:from-sky-50/80 light:via-white light:to-slate-50 cursor-pointer overflow-hidden"
                    style={{ clipPath: CORNER_CUTS.md }}
                  >
                    <TacticalCornerBrackets tone="cyan" size="sm" />
                    <ScenicBannerLayer
                      scene="snowfield"
                      fade="right"
                      opacityClassName="opacity-30 group-hover:opacity-44 light:opacity-18 light:group-hover:opacity-26 transition-opacity"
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
                          <p className="text-[11px] text-slate-300 light:text-slate-600 leading-snug m-0">
                            测试版本专属：双人同屏交替推演沙盘。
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

      <footer className="relative z-20 w-full bg-[#0d1217]/92 light:bg-white/95">
        <div className="prts-grad-divider w-full" aria-hidden="true" />
        <div className="w-full max-w-[1180px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400 light:text-slate-600">
          <span>PRTS 战术演习终端 v1.1 · 作战模式接入终端</span>
          <span>RHODES ISLAND TACTICAL EXERCISE TERMINAL</span>
        </div>
      </footer>
    </div>
  );
}
