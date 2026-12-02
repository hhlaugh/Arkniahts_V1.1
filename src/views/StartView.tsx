import React, { useRef, useState } from 'react';
import { Panel } from '../components/ui/Panel';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { OrundumIcon } from '../components/ui/OrundumIcon';
import { RhodesWatermarkBackdrop } from '../components/ui/RhodesWatermark';
import { ScenicBackdrop, ScenicBannerLayer } from '../components/ui/ScenicBackdrop';
import { TacticalCornerBrackets, TacticalCornerSlashes } from '../components/ui/TacticalCornerBrackets';
import { CORNER_CUTS } from '../components/ui/tokens';
import { PixelAvatar } from '../components/avatar/PixelAvatar';
import { AvatarPickerModal } from '../components/avatar/AvatarPickerModal';
import { getPixelAvatar } from '../components/avatar/pixelAvatars';
import tacticalCommandBackdrop from '../assets/images/tactical_command_backdrop_1795044168530.jpg';
import headhuntingBannerArt from '../assets/images/headhunting_banner_art_1795044169776.jpg';
import {
  createAccount,
  exportAccountsJson,
  getActiveAccountName,
  getActiveCollection,
  importAccountsJson,
  isTestAccount,
  isTestAccountName,
  listAccounts,
  setActiveAccount,
  setActiveAccountAvatar,
} from '../data/player-collection';
import type { AccountSummary } from '../data/player-collection';
import { updateAppSettings, useAppSettings, type UiTheme } from '../data/app-settings';
import { playTacticalSfx } from '../audio/bgmPlayer';
import { DEMO_CARDS } from '../client/gameData';

interface StartViewProps {
  readonly isTestVersion?: boolean;
  readonly onEnterCombat?: () => void;
  readonly onHotseat?: () => void;
  readonly onVsBot?: () => void;
  readonly onOnline?: () => void;
  readonly onDeckEditor: () => void;
  readonly onLibrary?: () => void;
  readonly onRecruitment: () => void;
  readonly onOpenSettings?: () => void;
  readonly onOpenRules?: () => void;
  readonly onLogout?: () => void;
}

export function StartView({
  isTestVersion,
  onEnterCombat,
  onHotseat,
  onVsBot,
  onOnline: _onOnline,
  onDeckEditor,
  onLibrary,
  onRecruitment,
  onOpenSettings,
  onOpenRules,
  onLogout,
}: StartViewProps) {
  const [accounts, setAccounts] = useState<AccountSummary[]>(() => listAccounts());
  const [activeName, setActiveNameState] = useState(() => getActiveAccountName());
  const [collection, setCollection] = useState(() => getActiveCollection());
  const [newName, setNewName] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { uiTheme } = useAppSettings();
  const isLight = uiTheme === 'light';

  const activeIsTest = isTestVersion ?? (isTestAccountName(activeName) || isTestAccount(activeName));
  const showHotseatNotice = activeIsTest && Boolean(onHotseat);
  const visibleAccounts = accounts.filter((account) => !account.isTest && !isTestAccountName(account.name));
  const customDeckCount = collection.customDecks.length;
  const activeAvatar = getPixelAvatar(collection.avatarId);

  const handleEnterCombat = () => {
    if (onEnterCombat) {
      onEnterCombat();
      return;
    }
    onVsBot?.();
  };

  const handleSelectTheme = (nextTheme: UiTheme) => {
    updateAppSettings({ uiTheme: nextTheme });
    playTacticalSfx('click');
  };

  const refreshAccounts = () => {
    setAccounts(listAccounts());
    setActiveNameState(getActiveAccountName());
    setCollection(getActiveCollection());
  };

  const handleSwitch = (name: string) => {
    setActiveAccount(name);
    setNotice(`已切换至博士档案「${name}」`);
    refreshAccounts();
  };

  const handleCreate = () => {
    const result = createAccount(newName);
    if (!result.ok) {
      setNotice(result.error ?? '创建失败');
      return;
    }
    setNotice(`博士档案「${newName.trim()}」已建档并激活（初始：3★×2 + 60000 合成玉 · 100 抽）`);
    setNewName('');
    refreshAccounts();
  };

  const handleExport = () => {
    try {
      const blob = new Blob([exportAccountsJson()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'arknight_accounts_backup.json';
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice('存档已导出（全部账户，可放 OneDrive 跨设备搬运）');
    } catch {
      setNotice('导出失败：浏览器拒绝了下载。');
    }
  };

  const handleImportFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = importAccountsJson(String(reader.result));
      setNotice(result.ok ? `存档已导入（${result.accountCount} 个账户）` : result.error ?? '导入失败');
      refreshAccounts();
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  return (
    <div className="relative min-h-screen w-full bg-[#0e1318] text-[#e8e9e6] light:bg-[#eef2f6] light:text-[#141b24] flex flex-col justify-between select-none overflow-x-hidden">
      {/* 全屏舰桥空间底图 + 罗德岛纹章水印 + 层次光影 */}
      <ScenicBackdrop
        scene="rhodes-bridge"
        fixed
        fade="diagonal-tr"
        opacityClassName="opacity-[0.46]"
        baseColor="#0d1217"
        tint="radial-gradient(circle at 74% 26%, rgba(56,189,248,0.14) 0%, rgba(229,165,43,0.06) 46%, transparent 74%)"
      />
      <RhodesWatermarkBackdrop />
      <div
        aria-hidden="true"
        className="prts-ambient-glow pointer-events-none fixed inset-0 z-0"
        style={{
          background: isLight
            ? 'radial-gradient(ellipse 68% 48% at 50% 28%, rgba(2,132,199,0.06) 0%, rgba(217,119,6,0.04) 48%, transparent 78%)'
            : 'radial-gradient(ellipse 68% 48% at 50% 28%, rgba(56,189,248,0.08) 0%, rgba(229,165,43,0.05) 45%, transparent 78%)',
        }}
      />
      <div
        aria-hidden="true"
        className="prts-grid pointer-events-none fixed inset-0 opacity-[0.04] light:opacity-[0.05] z-0"
        style={{
          backgroundImage: `
            linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)
          `,
          backgroundSize: '32px 32px',
        }}
      />

      {/* 顶部战术终端系统栏 */}
      <header className="relative z-20 w-full bg-[#0f151c]/90 light:bg-white/90 backdrop-blur-md">
        <div className="w-full max-w-[1260px] mx-auto px-4 sm:px-6 py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
          {/* 左侧：PRTS Logo 与系统标识 */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="relative w-9 h-9 shrink-0 border border-sky-400/45 bg-[#090d12] light:border-sky-600/45 light:bg-slate-900 p-1 flex items-center justify-center shadow-[0_0_16px_rgba(56,189,248,0.12)]"
              style={{ clipPath: CORNER_CUTS.sm }}
            >
              <img
                src="./assets/arknights/logos/prts_badge.svg"
                alt="PRTS Logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
              <span
                aria-hidden="true"
                className="prts-status-breath absolute top-1 right-1 w-1.5 h-1.5 bg-[#e5a52b]"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm sm:text-base font-black tracking-[0.12em] text-slate-100 light:text-slate-900 m-0 leading-tight whitespace-nowrap">
                  {activeIsTest ? 'PRTS · 战术演习测试终端' : 'PRTS · 罗德岛战术演习终端'}
                </h1>
                <span className="text-[11px] font-mono text-[#e5a52b] light:text-[#b45309] tabular-nums whitespace-nowrap font-bold">
                  v1.1
                </span>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400 light:text-slate-500 tracking-[0.1em] truncate">
                <span>RHODES ISLAND TACTICAL EXERCISE TERMINAL</span>
                <span aria-hidden="true" className="hidden sm:inline text-slate-600 light:text-slate-400">·</span>
                <span className="hidden sm:inline text-sky-300/80 light:text-sky-700">
                  {activeIsTest ? 'TEST SANDBOX' : 'COMMAND LINK'}
                </span>
              </div>
            </div>
          </div>

          {/* 右侧：博士档案与风格切换/规则/设置/登出入口 */}
          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-x-3 gap-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-300 light:text-slate-700">
              <button
                type="button"
                onClick={() => setShowAvatarPicker(true)}
                aria-label="更换博士头像"
                title={`当前头像：${activeAvatar.name}（点击更换）`}
                className="inline-flex items-center gap-2 whitespace-nowrap group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <PixelAvatar avatarId={activeAvatar.id} size="sm" />
                <span className="inline-flex items-center gap-1">
                  <span className="text-slate-400 light:text-slate-500">博士</span>
                  <strong className="text-white light:text-slate-900 font-bold group-hover:text-sky-300 light:group-hover:text-sky-700 transition-colors">
                    {activeName}
                  </strong>
                </span>
              </button>
              <span aria-hidden="true" className="text-slate-600 light:text-slate-300">|</span>
              <span className="inline-flex items-center gap-1.5 text-amber-300 light:text-amber-700 font-bold whitespace-nowrap">
                <OrundumIcon size="sm" />
                <span>{collection.currency.originite}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
              {/* 顶部快捷主题切换 */}
              <button
                type="button"
                data-testid="header-theme-toggle"
                onClick={() => handleSelectTheme(isLight ? 'dark' : 'light')}
                aria-label={isLight ? '切换至暗夜终端风格' : '切换至白昼工业风格'}
                className="inline-flex items-center gap-1.5 min-h-[34px] sm:min-h-[32px] px-2.5 text-[11px] font-mono font-bold border border-[#3a4856] bg-[#141c24] text-sky-200 hover:border-[#e5a52b] light:border-[#cbd5e1] light:bg-[#f8fafc] light:text-slate-800 light:hover:border-[#d97706] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{ clipPath: CORNER_CUTS.sm }}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block w-2 h-2 ${isLight ? 'bg-[#d97706]' : 'bg-sky-400'}`}
                />
                <span>{isLight ? '白昼工业' : '暗夜终端'}</span>
                <span className="text-[9px] text-slate-400 light:text-slate-500">⇄</span>
              </button>

              {onOpenRules ? (
                <Button
                  variant="outline"
                  size="sm"
                  cornerCut
                  onClick={onOpenRules}
                  aria-label="打开游戏规则补充说明"
                  className="min-h-[34px] sm:min-h-[32px] text-[11px] font-mono px-3 whitespace-nowrap shrink-0"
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
                  className="min-h-[34px] sm:min-h-[32px] text-[11px] font-mono px-3 whitespace-nowrap shrink-0"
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
                  className="min-h-[34px] sm:min-h-[32px] text-[11px] font-mono px-2.5 text-slate-300 border border-[#3a4552] hover:border-rose-400 hover:text-rose-200 light:text-slate-700 light:border-slate-300 light:hover:border-rose-500 light:hover:text-rose-700 whitespace-nowrap shrink-0"
                >
                  退出登录
                </Button>
              )}
            </div>
          </div>
        </div>
        <div className="prts-grad-divider w-full" aria-hidden="true" />
      </header>

      {/* 炉石传说风格主舞台：中央垂直核心匣箱 + 左翼简报与风格切换 + 右翼博士档案台 */}
      <main className="relative z-10 flex-1 w-full max-w-[1260px] mx-auto px-4 sm:px-6 py-4 sm:py-6 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-[minmax(250px,1fr)_minmax(380px,450px)_minmax(250px,1fr)] gap-4 lg:gap-5 items-center">
          {/* 左翼：作战简报 + 视觉风格切换台 */}
          <div className="order-2 lg:order-1 flex flex-col gap-3.5 prts-panel-enter prts-enter-delay-1">
            {/* 舟塔简报卡 */}
            <Panel
              variant="dark"
              cornerCut="md"
              className="prts-grad-frame prts-grad-slate bg-[#10161e]/92 light:bg-white/95"
            >
              <TacticalCornerBrackets tone="slate" size="sm" />
              <div className="p-4 sm:p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <div
                    className="w-12 h-12 shrink-0 border border-sky-400/50 bg-[#0b111a] light:border-amber-500/60 light:bg-slate-900 overflow-hidden shadow-[0_0_18px_rgba(56,189,248,0.2)]"
                    style={{ clipPath: CORNER_CUTS.sm }}
                  >
                    <img
                      src="./src/assets/images/app_icon_emblem_1796183361431.jpg"
                      alt="舟塔自走牌图标"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-2xl sm:text-[26px] font-black tracking-[0.06em] text-white light:text-slate-900 m-0 leading-tight [text-wrap:balance]">
                      舟塔自走牌
                    </h2>
                    <p className="text-[10px] font-mono tracking-[0.08em] text-sky-300/95 light:text-sky-700 m-0 mt-0.5 truncate">
                      RHODES ISLAND PRTS · 三路战术攻防推演终端
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-200/90 light:text-slate-600 leading-relaxed m-0">
                  {showHotseatNotice
                    ? '测试终端权限已验证。当前开放全干员图鉴调阅、测试授权推演通道及本地编队整备。'
                    : '博士，欢迎接入罗德岛舰桥战术演习终端。PRTS 拟真沙盘已同步 72 位干员作战档案与三路防线攻防规则。'}
                </p>

                <div className="pt-2.5 border-t border-[#26313d] light:border-slate-200 grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
                  <div className="bg-[#151d26] border border-[#283340] light:bg-[#f4f7fa] light:border-slate-200 px-2 py-1.5">
                    <div className="text-[10px] text-slate-400 light:text-slate-500">编队上限</div>
                    <div className="text-xs font-black text-slate-100 light:text-slate-900">20 张</div>
                  </div>
                  <div className="bg-[#151d26] border border-[#283340] light:bg-[#f4f7fa] light:border-slate-200 px-2 py-1.5">
                    <div className="text-[10px] text-slate-400 light:text-slate-500">三路阵线</div>
                    <div className="text-xs font-black text-sky-300 light:text-sky-700">21·32·21</div>
                  </div>
                  <div className="bg-[#151d26] border border-[#283340] light:bg-[#f4f7fa] light:border-slate-200 px-2 py-1.5">
                    <div className="text-[10px] text-slate-400 light:text-slate-500">基地耐久</div>
                    <div className="text-xs font-black text-amber-300 light:text-amber-700">20 HP</div>
                  </div>
                </div>
              </div>
            </Panel>

            {/* 视觉风格切换控制台（暗夜终端 vs 未来白昼工业） */}
            <Panel
              title="视觉风格切换"
              codeName="UI.THEME"
              variant="default"
              cornerCut="md"
              className="prts-grad-frame prts-grad-amber bg-[#111720]/92 light:bg-white/95"
            >
              <div className="p-3.5 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="start-theme-dark"
                    aria-pressed={!isLight}
                    onClick={() => handleSelectTheme('dark')}
                    className={`relative p-2.5 text-left border transition-all cursor-pointer ${
                      !isLight
                        ? 'bg-[#1a222c] border-[#e5a52b] ring-1 ring-[#e5a52b]/40 text-white'
                        : 'bg-[#f8fafc] border-slate-300 text-slate-700 hover:border-slate-400'
                    }`}
                    style={{ clipPath: CORNER_CUTS.sm }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold">
                        <span className="w-3 h-3 border border-slate-500 bg-[#171a1d] inline-flex items-center justify-center">
                          <span className="w-1.5 h-1.5 bg-[#e5a52b]" />
                        </span>
                        暗夜终端
                      </span>
                      {!isLight && <span className="text-[10px] font-mono text-[#e5a52b] font-bold">✓</span>}
                    </div>
                    <div className={`mt-1 text-[10px] font-mono ${!isLight ? 'text-slate-300' : 'text-slate-500'}`}>
                      PRTS 深灰钛金
                    </div>
                  </button>

                  <button
                    type="button"
                    data-testid="start-theme-light"
                    aria-pressed={isLight}
                    onClick={() => handleSelectTheme('light')}
                    className={`relative p-2.5 text-left border transition-all cursor-pointer ${
                      isLight
                        ? 'bg-white border-[#d97706] ring-1 ring-[#d97706]/45 text-slate-900 shadow-sm'
                        : 'bg-[#131922] border-[#2d3846] text-slate-300 hover:border-sky-400/70'
                    }`}
                    style={{ clipPath: CORNER_CUTS.sm }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold">
                        <span className="w-3 h-3 border border-slate-400 bg-[#eef2f6] inline-flex items-center justify-center">
                          <span className="w-1.5 h-1.5 bg-[#0284c7]" />
                        </span>
                        白昼工业
                      </span>
                      {isLight && <span className="text-[10px] font-mono text-[#d97706] font-bold">✓</span>}
                    </div>
                    <div className={`mt-1 text-[10px] font-mono ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      浅色航天陶瓷
                    </div>
                  </button>
                </div>
              </div>
            </Panel>
          </div>

          {/* 中央主舞台：炉石传说标志性纵向多层战术匣箱 */}
          <section
            data-testid="hearthstone-center-hub"
            aria-label="罗德岛战术作战中枢"
            className="order-1 lg:order-2 holo-panel prts-panel-enter prts-grad-frame prts-grad-cyan relative bg-[#0f161f]/95 light:bg-white/98 backdrop-blur-md overflow-hidden p-4 sm:p-5 flex flex-col gap-3.5 shadow-[0_24px_64px_rgba(0,0,0,0.72)] light:shadow-[0_22px_54px_rgba(15,23,42,0.14)]"
            style={{ clipPath: CORNER_CUTS.lg }}
          >
            <TacticalCornerBrackets tone="cyan" size="lg" />

            {/* 匣箱顶冠徽章条 */}
            <div className="relative z-10 flex items-center justify-between gap-2 pb-2 border-b border-sky-400/25 light:border-slate-200">
              <div className="flex items-center gap-2 text-[11px] font-mono tracking-[0.14em] text-sky-300 light:text-sky-700 font-bold">
                <span className="prts-status-breath inline-block w-2 h-2 bg-[#e5a52b] light:bg-[#d97706]" aria-hidden="true" />
                <span>OPERATIONS · 作战中枢</span>
              </div>
              <span className="text-[11px] font-mono text-slate-300 light:text-slate-600 tabular-nums">
                72 干员 · {DEMO_CARDS.length} 卡牌
              </span>
            </div>

            {/* 顶部头牌 Hero：炉石「对战」主按钮槽位 */}
            <div
              className="relative overflow-hidden border border-[#e5a52b]/65 light:border-[#d97706]/80 bg-[#121a24] light:bg-gradient-to-b light:from-amber-50/90 light:to-white p-4 sm:p-5 flex flex-col gap-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] light:shadow-[inset_0_1px_0_rgba(255,255,255,0.95)]"
              style={{ clipPath: CORNER_CUTS.md }}
            >
              <ScenicBannerLayer
                scene="rhodes-exterior"
                fade="right"
                opacityClassName="opacity-55"
                tint="radial-gradient(circle at 75% 42%, rgba(56,189,248,0.2) 0%, rgba(229,165,43,0.12) 48%, transparent 74%)"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0"
                style={{
                  background: isLight
                    ? 'linear-gradient(100deg, rgba(255,255,255,0.92) 0%, rgba(255,251,235,0.82) 55%, rgba(255,255,255,0.52) 100%)'
                    : 'linear-gradient(100deg, rgba(11,17,24,0.94) 0%, rgba(15,22,31,0.78) 58%, rgba(12,19,27,0.48) 100%)',
                }}
              />
              <img
                src="./assets/arknights/logos/rhodes_island_dark.png"
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="pointer-events-none select-none absolute -right-4 top-1/2 -translate-y-1/2 w-28 h-28 object-contain opacity-[0.16] light:opacity-[0.07] z-0"
              />

              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] font-mono text-amber-300 light:text-amber-800 font-bold">
                  <TacticalCornerSlashes tone="amber" />
                  <span>20 张编队 · 三路攻防</span>
                </div>
                <span className="text-[10px] font-mono tracking-widest text-slate-300 light:text-slate-600 uppercase">
                  MAIN ENGAGE
                </span>
              </div>

              <Button
                variant="primary"
                size="lg"
                cornerCut
                onClick={handleEnterCombat}
                className="relative z-10 w-full min-h-[54px] text-base font-black tracking-[0.14em] whitespace-nowrap shadow-[0_0_26px_rgba(229,165,43,0.28)] light:shadow-[0_6px_18px_rgba(217,119,6,0.26)]"
              >
                开始演习 · 进入作战
              </Button>
            </div>

            {/* 中央纵向堆叠三大战备木匣横条（卡组构筑器 / 干员寻访 / 罗德岛干员图鉴） */}
            <nav aria-label="战备整备模块" className="relative z-10 flex flex-col gap-2.5">
              {/* 1. 卡组构筑器 */}
              <button
                type="button"
                onClick={onDeckEditor}
                className="holo-frame prts-module-tile prts-grad-frame prts-grad-cyan prts-grad-interactive group relative min-h-[76px] text-left flex items-center justify-between gap-3 px-4 py-3 bg-[#121a23] hover:bg-[#16212d] light:bg-[#f8fafc] light:hover:bg-white cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                style={{ clipPath: CORNER_CUTS.md }}
              >
                <TacticalCornerBrackets tone="cyan" size="sm" />
                <img
                  src={tacticalCommandBackdrop}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-[0.26] light:opacity-[0.10] group-hover:opacity-[0.38] light:group-hover:opacity-[0.16] transition-opacity"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: isLight
                      ? 'linear-gradient(96deg, rgba(255,255,255,0.96) 0%, rgba(248,250,252,0.88) 62%, rgba(241,245,249,0.72) 100%)'
                      : 'linear-gradient(96deg, rgba(13,18,24,0.95) 0%, rgba(16,22,30,0.8) 58%, rgba(13,18,24,0.62) 100%)',
                  }}
                />
                <div className="relative z-10 min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 text-[10px] font-mono">
                    <span className="text-sky-300 light:text-sky-700 font-semibold tracking-wider">MOD-02 · DECK BUILDER</span>
                    <span className="text-slate-400 light:text-slate-500">·</span>
                    <span className="text-slate-300 light:text-slate-600 tabular-nums">{customDeckCount} 套自建</span>
                  </div>
                  <h3 className="text-[15px] font-extrabold text-white group-hover:text-sky-300 light:text-slate-900 light:group-hover:text-sky-700 transition-colors m-0">
                    卡组构筑器
                  </h3>
                  <p className="text-[11px] text-slate-300 light:text-slate-600 m-0 truncate">
                    整备 20 张编队，校验费用曲线与职业协同
                  </p>
                </div>
                <span className="relative z-10 text-xs font-mono text-sky-300 light:text-sky-700 font-bold tracking-wider whitespace-nowrap shrink-0 group-hover:translate-x-0.5 transition-transform">
                  进入整备 →
                </span>
              </button>

              {/* 2. 干员寻访 */}
              <button
                type="button"
                onClick={onRecruitment}
                className="holo-frame prts-module-tile prts-grad-frame prts-grad-amber prts-grad-interactive group relative min-h-[76px] text-left flex items-center justify-between gap-3 px-4 py-3 bg-[#141a22] hover:bg-[#1b222c] light:bg-[#fffdf7] light:hover:bg-white cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5a52b]"
                style={{ clipPath: CORNER_CUTS.md }}
              >
                <TacticalCornerBrackets tone="amber" size="sm" />
                <img
                  src={headhuntingBannerArt}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-[0.28] light:opacity-[0.11] group-hover:opacity-[0.42] light:group-hover:opacity-[0.18] transition-opacity"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: isLight
                      ? 'linear-gradient(96deg, rgba(255,255,255,0.96) 0%, rgba(255,251,235,0.88) 62%, rgba(254,243,199,0.68) 100%)'
                      : 'linear-gradient(96deg, rgba(14,17,22,0.95) 0%, rgba(18,22,28,0.78) 58%, rgba(14,17,22,0.58) 100%)',
                  }}
                />
                <div className="relative z-10 min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 text-[10px] font-mono">
                    <span className="text-[#e5a52b] light:text-[#b45309] font-semibold tracking-wider">MOD-03 · HEADHUNTING</span>
                    <span className="inline-flex items-center gap-1 text-amber-300 light:text-amber-700 font-bold tabular-nums">
                      <OrundumIcon size="xs" />
                      <span>{collection.currency.originite}</span>
                    </span>
                  </div>
                  <h3 className="text-[15px] font-extrabold text-white group-hover:text-[#e5a52b] light:text-slate-900 light:group-hover:text-[#b45309] transition-colors m-0">
                    干员寻访
                  </h3>
                  <p className="text-[11px] text-slate-300 light:text-slate-600 m-0 truncate">
                    消耗合成玉执行单抽或十连寻访 · 6★ 递增保底
                  </p>
                </div>
                <span className="relative z-10 text-xs font-mono text-[#e5a52b] light:text-[#b45309] font-bold tracking-wider whitespace-nowrap shrink-0 group-hover:translate-x-0.5 transition-transform">
                  前往寻访 →
                </span>
              </button>

              {/* 3. 罗德岛干员图鉴 */}
              {onLibrary && (
                <button
                  type="button"
                  onClick={onLibrary}
                  className="holo-frame prts-module-tile prts-grad-frame prts-grad-slate prts-grad-interactive group relative min-h-[76px] text-left flex items-center justify-between gap-3 px-4 py-3 bg-[#11171e] hover:bg-[#17202a] light:bg-[#f8fafc] light:hover:bg-white cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
                  style={{ clipPath: CORNER_CUTS.md }}
                >
                  <TacticalCornerBrackets tone="slate" size="sm" />
                  <ScenicBannerLayer
                    scene="terra-landscape"
                    fade="right"
                    opacityClassName="opacity-28 group-hover:opacity-42 transition-opacity"
                    tint="radial-gradient(circle at 80% 35%, rgba(148,163,184,0.12) 0%, transparent 64%)"
                  />
                  <div className="relative z-10 min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 text-[10px] font-mono">
                      <span className="text-slate-300 light:text-slate-600 font-semibold tracking-wider">MOD-04 · ARCHIVE</span>
                      <span className="text-slate-400 light:text-slate-500">·</span>
                      <span className="text-slate-300 light:text-slate-600 tabular-nums">{DEMO_CARDS.length} 张档案</span>
                    </div>
                    <h3 className="text-[15px] font-extrabold text-white group-hover:text-slate-100 light:text-slate-900 transition-colors m-0">
                      罗德岛干员图鉴
                    </h3>
                    <p className="text-[11px] text-slate-300 light:text-slate-600 m-0 truncate">
                      检索全池干员技能与词条 · 全卡池只读
                    </p>
                  </div>
                  <span className="relative z-10 text-xs font-mono text-slate-200 light:text-slate-700 font-bold tracking-wider whitespace-nowrap shrink-0 group-hover:translate-x-0.5 transition-transform">
                    查阅 →
                  </span>
                </button>
              )}
            </nav>

            {/* 炉石匣箱底沿功能槽 */}
            <div className="relative z-10 pt-2.5 border-t border-[#25313e] light:border-slate-200 flex items-center justify-between gap-2 text-[11px] font-mono">
              <span className="text-slate-400 light:text-slate-500 truncate">
                {isLight ? '白昼工业 · Ceramic UI' : '暗夜终端 · PRTS UI'}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSelectTheme(isLight ? 'dark' : 'light')}
                  className="px-2 py-1 border border-[#344251] bg-[#141c24] text-slate-200 hover:border-[#e5a52b] light:border-slate-300 light:bg-slate-100 light:text-slate-800 light:hover:border-[#d97706] transition-colors whitespace-nowrap cursor-pointer"
                >
                  {isLight ? '切回暗夜终端' : '切换白昼工业'}
                </button>
              </div>
            </div>
          </section>

          {/* 右翼：博士神经档案与存档备份控制台 */}
          <Panel
            variant="dark"
            cornerCut="md"
            className="order-3 prts-panel-enter prts-enter-delay-2 prts-grad-frame prts-grad-slate bg-[#10161d]/92 light:bg-white/95"
          >
            <TacticalCornerBrackets tone="slate" size="sm" />
            <div className="p-4 sm:p-5 h-full flex flex-col justify-between gap-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <span className="block text-[10px] font-mono text-[#e5a52b] light:text-[#b45309] tracking-wider font-bold">
                    ARCHIVE-IO · DOCTOR PROFILE
                  </span>
                  <span className="block text-xs text-slate-300 light:text-slate-600">
                    博士神经档案 · 本机保存（支持 JSON 备份）
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button variant="outline" size="sm" onClick={handleExport} className="min-h-[30px] whitespace-nowrap">
                    导出存档
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[30px] whitespace-nowrap"
                  >
                    导入存档
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={handleImportFile}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2.5 px-2.5 py-2.5 bg-[#141b23]/90 border border-[#2a3644] light:bg-[#f4f7fa] light:border-slate-200">
                <div className="flex items-center gap-2.5 min-w-0">
                  <PixelAvatar avatarId={activeAvatar.id} size="lg" />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-sm font-black text-white light:text-slate-900 truncate">{activeName}</span>
                      <span className="text-[10px] font-mono text-sky-300 light:text-sky-700 shrink-0">{activeAvatar.tag}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-300 light:text-slate-700 truncate">
                      {activeAvatar.name}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 light:text-slate-500 truncate">
                      {activeAvatar.code}
                    </div>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  cornerCut
                  data-testid="open-avatar-picker-btn"
                  onClick={() => setShowAvatarPicker(true)}
                  className="min-h-[32px] px-2.5 text-[11px] font-mono whitespace-nowrap shrink-0"
                >
                  更换头像
                </Button>
              </div>

              {!activeIsTest && visibleAccounts.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {visibleAccounts.map((account) => (
                    <button
                      key={account.name}
                      type="button"
                      onClick={() => handleSwitch(account.name)}
                      className={`px-2 py-1 min-h-[28px] text-[11px] font-mono tabular-nums border transition-colors flex items-center gap-1.5 cursor-pointer ${
                        account.name === activeName
                          ? 'bg-[#29323d] border-[#e5a52b] text-white ring-1 ring-[#e5a52b]/40 light:bg-amber-50 light:border-[#d97706] light:text-slate-900 light:ring-[#d97706]/35'
                          : 'bg-[#181d22] border-[#313b43] text-slate-300 hover:border-[#4b5a66] light:bg-white light:border-slate-300 light:text-slate-700 light:hover:border-slate-400'
                      }`}
                    >
                      <PixelAvatar avatarId={account.avatarId} size="xs" />
                      <span>{account.name}</span>
                      <span className="inline-flex items-center gap-1 text-amber-300 light:text-amber-700">
                        <OrundumIcon size="xs" />
                        <span>{account.originite}</span>
                      </span>
                      {account.name === activeName && <span className="text-[#e5a52b] light:text-[#d97706]">✓</span>}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#27303a] light:border-slate-200">
                <input
                  type="text"
                  value={newName}
                  maxLength={24}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreate();
                  }}
                  placeholder="新建博士代号（初始：3★×2 + 60000 合成玉 · 100 抽）"
                  className="flex-1 min-w-[160px] bg-[#1a2027] border border-[#3c4750] px-2.5 py-1.5 min-h-[34px] text-xs text-slate-100 font-mono placeholder:text-slate-400 focus:border-[#e5a52b] light:bg-white light:border-slate-300 light:text-slate-900 light:placeholder:text-slate-400 light:focus:border-[#d97706] focus:outline-none"
                />
                <Button variant="secondary" size="sm" cornerCut onClick={handleCreate} className="min-h-[34px] whitespace-nowrap">
                  新建档案
                </Button>
                {notice && (
                  <span className="w-full text-[11px] font-mono text-emerald-300 light:text-emerald-700 leading-snug">
                    {notice}
                  </span>
                )}
              </div>
            </div>
          </Panel>
        </div>
      </main>

      {/* 底部版本与终端标识栏 */}
      <footer className="relative z-20 w-full bg-[#0d1217]/92 light:bg-white/90">
        <div className="prts-grad-divider w-full" aria-hidden="true" />
        <div className="w-full max-w-[1260px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400 light:text-slate-600">
          <span>PRTS 战术演习终端 v1.1 · 支持多博士档案管理与 JSON 备份</span>
          <span>RHODES ISLAND TACTICAL EXERCISE TERMINAL</span>
        </div>
      </footer>

      <AvatarPickerModal
        isOpen={showAvatarPicker}
        currentAvatarId={activeAvatar.id}
        accountName={activeName}
        onSelectAvatar={(avatarId) => {
          setActiveAccountAvatar(avatarId);
          const picked = getPixelAvatar(avatarId);
          setNotice(`已将博士「${activeName}」头像切换为【${picked.name}】`);
          refreshAccounts();
        }}
        onClose={() => setShowAvatarPicker(false)}
      />
    </div>
  );
}
