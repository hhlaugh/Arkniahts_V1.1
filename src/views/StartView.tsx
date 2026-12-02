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
    <div className="relative min-h-screen w-full bg-[#0e1318] text-[#e8e9e6] flex flex-col justify-between select-none overflow-x-hidden">
      {/* 全屏舰桥空间底图 + 罗德岛纹章水印 + 层次暗角光影 */}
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
          background:
            'radial-gradient(ellipse 68% 48% at 58% 28%, rgba(56,189,248,0.07) 0%, rgba(229,165,43,0.05) 45%, transparent 78%)',
        }}
      />
      <div
        aria-hidden="true"
        className="prts-grid pointer-events-none fixed inset-0 opacity-[0.04] z-0"
        style={{
          backgroundImage: `
            linear-gradient(to right, rgba(148,163,184,0.18) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(148,163,184,0.18) 1px, transparent 1px)
          `,
          backgroundSize: '32px 32px',
        }}
      />

      {/* 顶部战术终端系统栏 */}
      <header className="relative z-20 w-full bg-[#0f151c]/90 backdrop-blur-md">
        <div className="w-full max-w-[1180px] mx-auto px-4 sm:px-6 py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
          {/* 左侧：PRTS Logo 与系统标识 */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="relative w-9 h-9 shrink-0 border border-sky-400/45 bg-[#090d12] p-1 flex items-center justify-center shadow-[0_0_16px_rgba(56,189,248,0.12)]"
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
                <h1 className="text-sm sm:text-base font-black tracking-[0.12em] text-slate-100 m-0 leading-tight whitespace-nowrap">
                  {activeIsTest ? 'PRTS · 战术演习测试终端' : 'PRTS · 罗德岛战术演习终端'}
                </h1>
                <span className="text-[11px] font-mono text-[#e5a52b] tabular-nums whitespace-nowrap">
                  v1.1
                </span>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400 tracking-[0.1em] truncate">
                <span>RHODES ISLAND TACTICAL EXERCISE TERMINAL</span>
                <span aria-hidden="true" className="hidden sm:inline text-slate-600">·</span>
                <span className="hidden sm:inline text-sky-300/80">
                  {activeIsTest ? 'TEST SANDBOX' : 'COMMAND LINK'}
                </span>
              </div>
            </div>
          </div>

          {/* 右侧：博士档案与规则/设置/登出入口 */}
          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-x-3.5 gap-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-300">
              <button
                type="button"
                onClick={() => setShowAvatarPicker(true)}
                aria-label="更换博士头像"
                title={`当前头像：${activeAvatar.name}（点击更换）`}
                className="inline-flex items-center gap-2 whitespace-nowrap group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <PixelAvatar avatarId={activeAvatar.id} size="sm" />
                <span className="inline-flex items-center gap-1">
                  <span className="text-slate-400">博士</span>
                  <strong className="text-white font-bold group-hover:text-sky-300 transition-colors">
                    {activeName}
                  </strong>
                </span>
              </button>
              <span aria-hidden="true" className="text-slate-600">|</span>
              <span className="inline-flex items-center gap-1.5 text-amber-300 font-bold whitespace-nowrap">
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
                  className="min-h-[34px] sm:min-h-[32px] text-[11px] font-mono px-2.5 text-slate-300 border border-[#3a4552] hover:border-rose-400 hover:text-rose-200 whitespace-nowrap shrink-0"
                >
                  退出登录
                </Button>
              )}
            </div>
          </div>
        </div>
        <div className="prts-grad-divider w-full" aria-hidden="true" />
      </header>

      {/* 主指挥中心工作区：紧凑 7+5 顶排 + 3 列整备底排 */}
      <main className="relative z-10 flex-1 w-full max-w-[1180px] mx-auto px-4 sm:px-6 py-4 sm:py-5 flex flex-col justify-center gap-3.5">
        {/* 上排：左侧紧凑作战主窗口 + 右侧博士档案面板 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          <section
            aria-label="罗德岛战术作战中枢"
            className="lg:col-span-7 holo-panel prts-panel-enter prts-grad-frame prts-grad-cyan relative bg-[#0c131a]/90 backdrop-blur-md overflow-hidden p-5 sm:p-6 flex flex-col justify-between gap-4"
          >
            <TacticalCornerBrackets tone="cyan" size="md" />
            <ScenicBannerLayer
              scene="rhodes-exterior"
              fade="right"
              opacityClassName="opacity-50"
              tint="radial-gradient(circle at 75% 42%, rgba(56,189,248,0.18) 0%, rgba(229,165,43,0.08) 46%, transparent 72%)"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0"
              style={{
                background:
                  'linear-gradient(96deg, rgba(10,16,23,0.96) 0%, rgba(12,19,27,0.82) 58%, rgba(12,19,27,0.48) 100%)',
              }}
            />
            <img
              src="./assets/arknights/logos/rhodes_island_dark.png"
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none select-none hidden sm:block absolute right-5 top-1/2 -translate-y-1/2 w-36 h-36 object-contain opacity-[0.15] z-0"
            />

            <div className="relative z-10 space-y-2.5">
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-sky-400/20">
                <div className="flex items-center gap-2 text-[11px] font-mono tracking-[0.14em] text-sky-300">
                  <span className="prts-status-breath inline-block w-1.5 h-1.5 bg-[#e5a52b]" aria-hidden="true" />
                  <span>OPERATIONS · 作战中枢</span>
                </div>
                <span className="text-[11px] font-mono text-slate-300 tabular-nums">72 干员 · {DEMO_CARDS.length} 卡牌</span>
              </div>

              <div className="flex items-center gap-3.5">
                <div
                  className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 border border-sky-400/50 bg-[#0b111a] overflow-hidden shadow-[0_0_18px_rgba(56,189,248,0.22)]"
                  style={{ clipPath: CORNER_CUTS.sm }}
                >
                  <img
                    src="./src/assets/images/app_icon_emblem_1796183361431.jpg"
                    alt="舟塔自走牌图标"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <h2 className="text-2xl sm:text-4xl font-black tracking-[0.06em] text-white m-0 leading-tight [text-wrap:balance]">
                    舟塔自走牌
                  </h2>
                  <p className="text-[11px] sm:text-xs font-mono tracking-[0.08em] text-sky-300/95 m-0">
                    RHODES ISLAND PRTS · 三路战术攻防推演终端
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-200/90 leading-relaxed max-w-lg m-0">
                {showHotseatNotice
                  ? '测试终端权限已验证。当前开放全干员图鉴调阅、测试授权推演通道及本地编队整备。'
                  : '博士，欢迎接入罗德岛舰桥战术演习终端。PRTS 拟真沙盘已同步 72 位干员作战档案与三路防线攻防规则。'}
              </p>
            </div>

            <div className="relative z-10 pt-3 border-t border-sky-400/20 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-300">
                <TacticalCornerSlashes tone="amber" />
                <span>20 张编队 · 三路攻防</span>
              </div>
              <Button
                variant="primary"
                size="md"
                cornerCut
                onClick={handleEnterCombat}
                className="min-h-[44px] px-6 text-sm font-black tracking-[0.12em] whitespace-nowrap shadow-[0_0_20px_rgba(229,165,43,0.2)]"
              >
                开始演习 · 进入作战
              </Button>
            </div>
          </section>

          {/* 右侧：博士神经档案与存档备份控制台 */}
          <Panel
            variant="dark"
            cornerCut="md"
            className="lg:col-span-5 prts-panel-enter prts-grad-frame prts-grad-slate bg-[#10161d]/92"
          >
            <TacticalCornerBrackets tone="slate" size="sm" />
            <div className="p-4 sm:p-5 h-full flex flex-col justify-between gap-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <span className="block text-[10px] font-mono text-[#e5a52b] tracking-wider">
                    ARCHIVE-IO · DOCTOR PROFILE
                  </span>
                  <span className="block text-xs text-slate-300">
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

              <div className="flex items-center justify-between gap-2.5 px-2.5 py-2 bg-[#141b23]/90 border border-[#2a3644]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <PixelAvatar avatarId={activeAvatar.id} size="lg" />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-sm font-black text-white truncate">{activeName}</span>
                      <span className="text-[10px] font-mono text-sky-300 shrink-0">{activeAvatar.tag}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-300 truncate">
                      {activeAvatar.name}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 truncate">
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
                          ? 'bg-[#29323d] border-[#e5a52b] text-white ring-1 ring-[#e5a52b]/40'
                          : 'bg-[#181d22] border-[#313b43] text-slate-300 hover:border-[#4b5a66]'
                      }`}
                    >
                      <PixelAvatar avatarId={account.avatarId} size="xs" />
                      <span>{account.name}</span>
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <OrundumIcon size="xs" />
                        <span>{account.originite}</span>
                      </span>
                      {account.name === activeName && <span className="text-[#e5a52b]">✓</span>}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#27303a]">
                <input
                  type="text"
                  value={newName}
                  maxLength={24}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreate();
                  }}
                  placeholder="新建博士代号（初始：3★×2 + 60000 合成玉 · 100 抽）"
                  className="flex-1 min-w-[160px] bg-[#1a2027] border border-[#3c4750] px-2.5 py-1.5 min-h-[34px] text-xs text-slate-100 font-mono placeholder:text-slate-400 focus:border-[#e5a52b] focus:outline-none"
                />
                <Button variant="secondary" size="sm" cornerCut onClick={handleCreate} className="min-h-[34px] whitespace-nowrap">
                  新建档案
                </Button>
                {notice && (
                  <span className="w-full text-[11px] font-mono text-emerald-300 leading-snug">
                    {notice}
                  </span>
                )}
              </div>
            </div>
          </Panel>
        </div>

        {/* 下排：三大战备整备模块（卡组构筑 / 干员寻访 / 干员图鉴） */}
        <section
          aria-label="战备整备模块"
          className={`prts-panel-enter prts-enter-delay-1 grid grid-cols-1 ${onLibrary ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3.5 items-stretch`}
        >
          {/* 卡组构筑器 */}
          <button
            type="button"
            onClick={onDeckEditor}
            className="holo-frame prts-module-tile prts-grad-frame prts-grad-cyan prts-grad-interactive group relative min-h-[116px] text-left flex flex-col justify-between p-4 bg-[#111820]/92 hover:bg-[#151e28] cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            style={{ clipPath: CORNER_CUTS.md }}
          >
            <TacticalCornerBrackets tone="cyan" size="sm" />
            <img
              src={tacticalCommandBackdrop}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-[0.26] group-hover:opacity-[0.38] transition-opacity"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(100deg, rgba(13,18,24,0.95) 0%, rgba(16,22,30,0.8) 58%, rgba(13,18,24,0.62) 100%)',
              }}
            />
            <div className="relative z-10 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                <span className="text-sky-300 font-semibold tracking-wider">MOD-02 · DECK BUILDER</span>
                <span className="text-slate-300 tabular-nums">{customDeckCount} 套自建</span>
              </div>
              <h3 className="text-base font-extrabold text-white group-hover:text-sky-300 transition-colors m-0">
                卡组构筑器
              </h3>
              <p className="text-xs text-slate-300 leading-snug m-0">
                整备 20 张编队，校验费用曲线与职业协同。
              </p>
            </div>
            <div className="relative z-10 mt-2.5 flex items-center justify-between text-[11px] font-mono">
              <span className="text-slate-400">收录 / 自由双模式</span>
              <span className="text-sky-300 font-bold tracking-wider group-hover:translate-x-0.5 transition-transform">
                进入整备 →
              </span>
            </div>
          </button>

          {/* 干员寻访 */}
          <button
            type="button"
            onClick={onRecruitment}
            className="holo-frame prts-module-tile prts-grad-frame prts-grad-amber prts-grad-interactive group relative min-h-[116px] text-left flex flex-col justify-between p-4 bg-[#12171e]/92 hover:bg-[#191f27] cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5a52b]"
            style={{ clipPath: CORNER_CUTS.md }}
          >
            <TacticalCornerBrackets tone="amber" size="sm" />
            <img
              src={headhuntingBannerArt}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-[0.28] group-hover:opacity-[0.42] transition-opacity"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(100deg, rgba(14,17,22,0.95) 0%, rgba(18,22,28,0.78) 58%, rgba(14,17,22,0.58) 100%)',
              }}
            />
            <div className="relative z-10 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                <span className="text-[#e5a52b] font-semibold tracking-wider">MOD-03 · HEADHUNTING</span>
                <span className="inline-flex items-center gap-1 text-amber-300 font-bold tabular-nums">
                  <OrundumIcon size="xs" />
                  <span>{collection.currency.originite}</span>
                </span>
              </div>
              <h3 className="text-base font-extrabold text-white group-hover:text-[#e5a52b] transition-colors m-0">
                干员寻访
              </h3>
              <p className="text-xs text-slate-300 leading-snug m-0">
                消耗合成玉执行单抽或十连寻访。
              </p>
            </div>
            <div className="relative z-10 mt-2.5 flex items-center justify-between text-[11px] font-mono">
              <span className="text-slate-400">6★ 递增保底</span>
              <span className="text-[#e5a52b] font-bold tracking-wider group-hover:translate-x-0.5 transition-transform">
                前往寻访 →
              </span>
            </div>
          </button>

          {/* 罗德岛干员图鉴 */}
          {onLibrary && (
            <button
              type="button"
              onClick={onLibrary}
              className="holo-frame prts-module-tile prts-grad-frame prts-grad-slate prts-grad-interactive group relative min-h-[116px] text-left flex flex-col justify-between p-4 bg-[#11171e]/92 hover:bg-[#17202a] cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
              style={{ clipPath: CORNER_CUTS.md }}
            >
              <TacticalCornerBrackets tone="slate" size="sm" />
              <ScenicBannerLayer
                scene="terra-landscape"
                fade="right"
                opacityClassName="opacity-28 group-hover:opacity-42 transition-opacity"
                tint="radial-gradient(circle at 80% 35%, rgba(148,163,184,0.12) 0%, transparent 64%)"
              />
              <div className="relative z-10 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                  <span className="text-slate-300 font-semibold tracking-wider">MOD-04 · ARCHIVE</span>
                  <span className="text-slate-300 tabular-nums">{DEMO_CARDS.length} 张档案</span>
                </div>
                <h3 className="text-base font-extrabold text-white group-hover:text-slate-100 transition-colors m-0">
                  罗德岛干员图鉴
                </h3>
                <p className="text-xs text-slate-300 leading-snug m-0">
                  检索全池干员技能与词条。
                </p>
              </div>
              <div className="relative z-10 mt-2.5 flex items-center justify-between text-[11px] font-mono">
                <span className="text-slate-400">全卡池只读</span>
                <span className="text-slate-200 font-bold tracking-wider group-hover:translate-x-0.5 transition-transform">
                  查阅 →
                </span>
              </div>
            </button>
          )}
        </section>
      </main>

      {/* 底部版本与终端标识栏 */}
      <footer className="relative z-20 w-full bg-[#0d1217]/92">
        <div className="prts-grad-divider w-full" aria-hidden="true" />
        <div className="w-full max-w-[1180px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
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
