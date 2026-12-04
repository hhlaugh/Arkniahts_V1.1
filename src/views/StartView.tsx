import React, { useMemo, useRef, useState } from 'react';
import { Panel } from '../components/ui/Panel';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { OrundumIcon } from '../components/ui/OrundumIcon';
import {
  SCENIC_SCENE_OPTIONS,
  SCENIC_SCENES,
  ScenicBackdrop,
  ScenicBannerLayer,
} from '../components/ui/ScenicBackdrop';
import { TacticalCornerBrackets, TacticalCornerSlashes } from '../components/ui/TacticalCornerBrackets';
import { CORNER_CUTS } from '../components/ui/tokens';
import { PixelAvatar } from '../components/avatar/PixelAvatar';
import { AvatarPickerModal } from '../components/avatar/AvatarPickerModal';
import { getPixelAvatar } from '../components/avatar/pixelAvatars';
import tacticalCommandBackdrop from '../assets/images/tactical_command_backdrop_1795044168530.jpg';
import headhuntingBannerArt from '../assets/images/headhunting_banner_art_1795044169776.jpg';
import appIconEmblem from '../assets/images/app_icon_emblem_1796183361431.jpg';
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
import { getCardPresentation, resolveAssetUrl } from '../data/card-presentation';
import type { CardId } from '../game/types';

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

const SECRETARY_STORAGE_KEY = 'arknight_home_secretary_v1';
const DEFAULT_SECRETARY_CARD_ID = 'OP-CAS-006' as CardId; // 阿米娅

const CLASS_LABEL_ZH: Record<string, string> = {
  vanguard: '先锋',
  guard: '近卫',
  defender: '重装',
  sniper: '狙击',
  caster: '术师',
  medic: '医疗',
  supporter: '辅助',
  specialist: '特种',
};

function loadSavedSecretaryId(): CardId {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(SECRETARY_STORAGE_KEY);
      if (saved) return saved as CardId;
    }
  } catch {
    // 忽略存储读取异常
  }
  return DEFAULT_SECRETARY_CARD_ID;
}

function saveSecretaryId(cardId: CardId): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SECRETARY_STORAGE_KEY, String(cardId));
    }
  } catch {
    // 忽略存储写入异常
  }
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
  const [showSecretaryPicker, setShowSecretaryPicker] = useState(false);
  const [showBackdropPicker, setShowBackdropPicker] = useState(false);
  const [secretarySearch, setSecretarySearch] = useState('');
  const [secretaryCardId, setSecretaryCardId] = useState<CardId>(() => loadSavedSecretaryId());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { uiTheme, backgroundPreset } = useAppSettings();
  const isLight = uiTheme === 'light';
  const activeBackdropLabel =
    backgroundPreset === 'auto'
      ? '默认舰桥'
      : SCENIC_SCENES[backgroundPreset]?.label ?? '默认舰桥';

  const activeIsTest = isTestVersion ?? (isTestAccountName(activeName) || isTestAccount(activeName));
  const showHotseatNotice = activeIsTest && Boolean(onHotseat);
  const visibleAccounts = accounts.filter((account) => !account.isTest && !isTestAccountName(account.name));
  const customDeckCount = collection.customDecks.length;
  const activeAvatar = getPixelAvatar(collection.avatarId);

  const operatorRoster = useMemo(() => {
    return DEMO_CARDS.filter((card) => card.card_type === 'operator').map((card) => ({
      card,
      presentation: getCardPresentation(card.card_id),
    }));
  }, []);

  const currentSecretary = useMemo(() => {
    const matched = operatorRoster.find((item) => item.card.card_id === secretaryCardId);
    if (matched) return matched;
    const amiya = operatorRoster.find((item) => item.presentation.operatorId === 'operator_amiya');
    return amiya ?? operatorRoster[0];
  }, [operatorRoster, secretaryCardId]);

  const filteredOperators = useMemo(() => {
    const keyword = secretarySearch.trim().toLowerCase();
    if (!keyword) return operatorRoster;
    return operatorRoster.filter(
      ({ card, presentation }) =>
        card.card_name_zh.toLowerCase().includes(keyword) ||
        presentation.codeNameEn.toLowerCase().includes(keyword),
    );
  }, [operatorRoster, secretarySearch]);

  const secretaryPortraitUrl = currentSecretary
    ? resolveAssetUrl(currentSecretary.presentation.assets.portrait)
    : './assets/arknights/operators/amiya/portrait.webp';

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

  const handlePickSecretary = (cardId: CardId, nameZh: string) => {
    setSecretaryCardId(cardId);
    saveSecretaryId(cardId);
    setShowSecretaryPicker(false);
    playTacticalSfx('click');
    setNotice(`舰桥助理干员已切换为【${nameZh}】`);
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
    setNotice('存档已导出');
    } catch {
      setNotice('导出失败');
    }
  };

  const handleImportFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = importAccountsJson(String(reader.result));
      setNotice(result.ok ? `已导入 ${result.accountCount} 个账户` : result.error ?? '导入失败');
      refreshAccounts();
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  return (
    <div className="relative min-h-screen w-full bg-[#0d1217] text-[#e8e9e6] light:bg-[#eef2f6] light:text-[#141b24] flex flex-col justify-between select-none overflow-x-hidden">
      {/* 全屏官方风景 / PRTS 暗纹并列背景 + 极轻全息氛围光 */}
      <ScenicBackdrop
        scene="rhodes-bridge"
        fixed
        fullBleed
        opacityClassName="opacity-[0.82]"
        baseColor="#0b1017"
        tint="radial-gradient(circle at 32% 40%, rgba(56,189,248,0.12) 0%, rgba(229,165,43,0.06) 48%, transparent 76%)"
      />
      <div
        aria-hidden="true"
        className="prts-ambient-glow pointer-events-none fixed inset-0 z-0"
        style={{
          background: isLight
            ? 'radial-gradient(ellipse 68% 52% at 32% 48%, rgba(2,132,199,0.06) 0%, rgba(217,119,6,0.04) 48%, transparent 78%)'
            : 'radial-gradient(ellipse 68% 52% at 32% 48%, rgba(56,189,248,0.08) 0%, rgba(229,165,43,0.04) 45%, transparent 78%)',
        }}
      />
      <div
        aria-hidden="true"
        className="prts-grid pointer-events-none fixed inset-0 opacity-[0.04] light:opacity-[0.045] z-0"
        style={{
          backgroundImage: `
            linear-gradient(to right, rgba(148,163,184,0.2) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(148,163,184,0.2) 1px, transparent 1px)
          `,
          backgroundSize: '32px 32px',
        }}
      />

      {/* 顶部 PRTS 全息状态栏 */}
      <header className="relative z-20 w-full bg-[#0b121a]/42 light:bg-white/44 backdrop-blur-md">
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="relative w-9 h-9 shrink-0 border border-sky-400/45 bg-[#090d12] light:border-sky-600/45 light:bg-slate-900 p-1 flex items-center justify-center shadow-[0_0_16px_rgba(56,189,248,0.14)]"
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
            </div>
          </div>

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

      {/* 明日方舟主界面排版：左侧看板干员与舰桥简报区 + 右侧阶梯式非对称功能控制台 */}
      <main className="relative z-10 flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 py-4 sm:py-5 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-[minmax(360px,0.92fr)_minmax(460px,1.08fr)] gap-5 lg:gap-6 items-stretch">
          {/* 左翼：明日方舟标志性舰桥助理干员展示舞台 + 左下角通讯简报坞 */}
          <section
            data-testid="arknights-secretary-showcase"
            aria-label="罗德岛舰桥看板干员与指挥简报"
            className="order-2 lg:order-1 prts-panel-enter prts-enter-delay-1 relative min-h-[500px] lg:min-h-[600px] border border-sky-400/35 light:border-sky-600/30 bg-[#0a121b]/32 light:bg-white/36 backdrop-blur-[10px] overflow-hidden flex flex-col justify-between shadow-[0_20px_54px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(125,211,252,0.18)] light:shadow-[0_18px_46px_rgba(15,23,42,0.10),inset_0_1px_0_rgba(255,255,255,0.65)]"
            style={{ clipPath: CORNER_CUTS.lg }}
          >
            <TacticalCornerBrackets tone="cyan" size="lg" />

            {/* 极淡全息玻璃折射光影层，保留背后风景透视 */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0"
              style={{
                background: isLight
                  ? 'linear-gradient(155deg, rgba(255,255,255,0.26) 0%, rgba(241,245,249,0.08) 48%, rgba(255,255,255,0.34) 100%)'
                  : 'linear-gradient(155deg, rgba(56,189,248,0.07) 0%, rgba(10,16,24,0.08) 48%, rgba(8,13,20,0.34) 100%)',
              }}
            />
            <img
              src="./assets/arknights/logos/rhodes_island_dark.png"
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none select-none absolute right-[-28px] top-[12%] w-64 h-64 object-contain opacity-[0.12] light:opacity-[0.06] z-0"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-16 bottom-28 w-1.5 bg-gradient-to-b from-[#00a8e8] via-[#e5a52b] to-transparent opacity-80 z-10"
            />

            {/* 看板干员官方全身立绘层 */}
            <div className="pointer-events-none absolute inset-x-0 top-6 bottom-20 flex items-end justify-center overflow-hidden z-0">
              <img
                src={secretaryPortraitUrl}
                alt={currentSecretary ? `${currentSecretary.card.card_name_zh} 立绘` : '罗德岛干员立绘'}
                referrerPolicy="no-referrer"
                className="h-[104%] w-auto max-w-none object-contain object-bottom drop-shadow-[0_18px_36px_rgba(0,0,0,0.68)] light:drop-shadow-[0_14px_26px_rgba(15,23,42,0.22)] transition-transform duration-500"
              />
              {/* 底部立绘轻柔渐隐遮罩，兼顾背后透视与文字对比度 */}
              <div
                className="absolute inset-x-0 bottom-0 h-40"
                style={{
                  background: isLight
                    ? 'linear-gradient(180deg, transparent 0%, rgba(248,250,252,0.44) 56%, rgba(255,255,255,0.64) 100%)'
                    : 'linear-gradient(180deg, transparent 0%, rgba(10,16,24,0.46) 54%, rgba(8,13,20,0.68) 100%)',
                }}
              />
            </div>

            {/* 顶部悬浮助理标识条与更换按钮 */}
            <div className="relative z-20 p-4 sm:p-5 flex items-start justify-between gap-3">
              <div className="bg-[#091119]/46 light:bg-white/52 backdrop-blur-md border border-sky-400/35 light:border-slate-300/80 px-3 py-2 shadow-md">
                <div className="flex items-center gap-2 text-[10px] font-mono tracking-[0.14em] text-sky-300 light:text-sky-700 font-bold">
                  <span>ASSISTANT · 舰桥助理</span>
                  {currentSecretary && (
                    <span className="text-[#e5a52b] light:text-[#b45309]">
                      {'★'.repeat(currentSecretary.card.rarity)}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="text-lg font-black text-white light:text-slate-900 tracking-wide">
                    {currentSecretary?.card.card_name_zh ?? '阿米娅'}
                  </span>
                  <span className="text-[11px] font-mono text-slate-300 light:text-slate-600 uppercase">
                    {currentSecretary?.presentation.codeNameEn ?? 'Amiya'}
                  </span>
                </div>
                {currentSecretary && (
                  <div className="text-[10px] font-mono text-slate-300/90 light:text-slate-600 mt-0.5">
                    {CLASS_LABEL_ZH[currentSecretary.presentation.profession] ?? '干员'} · {currentSecretary.presentation.source.notes ?? '罗德岛核心干员'}
                  </div>
                )}
              </div>

              <button
                type="button"
                data-testid="change-secretary-btn"
                onClick={() => setShowSecretaryPicker(true)}
                className="px-3 py-1.5 min-h-[32px] text-[11px] font-mono font-bold border border-sky-400/55 bg-[#0c141f]/54 backdrop-blur-md text-sky-200 hover:border-[#e5a52b] hover:text-white light:border-sky-600/45 light:bg-white/62 light:text-sky-800 light:hover:border-[#d97706] transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
                style={{ clipPath: CORNER_CUTS.sm }}
              >
                更换看板干员
              </button>
            </div>

            {/* 左下角：明日方舟式半透明全息指挥简报坞 */}
            <div className="relative z-20 p-4 sm:p-5 space-y-3">
              <div className="bg-[#0a121b]/44 light:bg-white/50 backdrop-blur-md border border-sky-400/30 light:border-slate-300/80 p-3.5 sm:p-4 shadow-lg">
                <div className="flex items-center gap-3">
                  <div
                    className="w-11 h-11 shrink-0 border border-sky-400/55 bg-[#0b111a]/80 light:border-amber-500/60 light:bg-slate-900 overflow-hidden shadow-[0_0_14px_rgba(56,189,248,0.2)]"
                    style={{ clipPath: CORNER_CUTS.sm }}
                  >
                    <img
                      src={appIconEmblem}
                      alt="舟塔自走牌图标"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xl sm:text-2xl font-black tracking-[0.06em] text-white light:text-slate-900 m-0 leading-tight [text-wrap:balance]">
                      舟塔自走牌
                    </h2>
                    <p className="text-[10px] font-mono tracking-[0.08em] text-sky-300/95 light:text-sky-700 m-0 mt-0.5 truncate">
                      三路战术攻防 · {showHotseatNotice ? '含测试热座模式' : '后手获赠【紧急突击令】'}
                    </p>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-sky-400/20 light:border-slate-300/70 grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
                  <div className="bg-[#0d1722]/44 border border-sky-400/20 light:bg-white/50 light:border-slate-200/80 px-2 py-1.5">
                    <div className="text-[10px] text-slate-300 light:text-slate-600">编队上限</div>
                    <div className="text-xs font-black text-white light:text-slate-900">20 张</div>
                  </div>
                  <div className="bg-[#0d1722]/44 border border-sky-400/20 light:bg-white/50 light:border-slate-200/80 px-2 py-1.5">
                    <div className="text-[10px] text-slate-300 light:text-slate-600">三路阵线</div>
                    <div className="text-xs font-black text-sky-300 light:text-sky-700">21·32·21</div>
                  </div>
                  <div className="bg-[#0d1722]/44 border border-sky-400/20 light:bg-white/50 light:border-slate-200/80 px-2 py-1.5">
                    <div className="text-[10px] text-slate-300 light:text-slate-600">基地耐久</div>
                    <div className="text-xs font-black text-amber-300 light:text-amber-700">20 HP</div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 右翼：明日方舟阶梯式非对称主控面板（作战 → 编队/图鉴并排 → 寻访横幅 → 风格与档案台） */}
          <div className="order-1 lg:order-2 flex flex-col gap-3.5 justify-between">
            {/* 第一层：半透明全息作战终端主板块（可透视背后全屏风景/暗纹） */}
            <section
              data-testid="arknights-command-deck"
              aria-label="罗德岛战术作战中枢"
              className="holo-panel prts-panel-enter prts-grad-frame prts-grad-cyan relative bg-[#0a121b]/32 light:bg-white/34 backdrop-blur-[12px] overflow-hidden p-4 sm:p-5 flex flex-col gap-3.5 shadow-[0_20px_56px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(125,211,252,0.22)] light:shadow-[0_18px_48px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.68)]"
              style={{ clipPath: CORNER_CUTS.lg }}
            >
              <TacticalCornerBrackets tone="cyan" size="lg" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0"
                style={{
                  background: isLight
                    ? 'linear-gradient(132deg, rgba(56,189,248,0.08) 0%, rgba(255,255,255,0.05) 45%, rgba(217,119,6,0.05) 100%)'
                    : 'linear-gradient(132deg, rgba(56,189,248,0.09) 0%, rgba(12,20,30,0.06) 48%, rgba(229,165,43,0.05) 100%)',
                }}
              />

              {/* 顶冠条 */}
              <div className="relative z-10 flex items-center justify-between gap-2 pb-2 border-b border-sky-400/25 light:border-slate-300/70">
                <div className="flex items-center gap-2 text-[11px] font-mono tracking-[0.14em] text-sky-300 light:text-sky-700 font-bold">
                  <span className="prts-status-breath inline-block w-2 h-2 bg-[#e5a52b] light:bg-[#d97706]" aria-hidden="true" />
                  <span>OPERATIONS · 作战中枢</span>
                </div>
                <span className="text-[11px] font-mono text-slate-200 light:text-slate-700 tabular-nums">
                  72 干员 · {DEMO_CARDS.length} 卡牌
                </span>
              </div>

              {/* 头部出战卡（半透明全息玻璃层，隐约透出底层背景） */}
              <div
                className="relative overflow-hidden border border-[#e5a52b]/75 light:border-[#d97706]/80 bg-[#0d1622]/40 light:bg-white/40 backdrop-blur-md p-4 sm:p-5 flex flex-col gap-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] light:shadow-[inset_0_1px_0_rgba(255,255,255,0.72)]"
                style={{ clipPath: CORNER_CUTS.md }}
              >
                <ScenicBannerLayer
                  scene="rhodes-exterior"
                  fade="right"
                  translucent
                  opacityClassName="opacity-[0.22]"
                  tint="radial-gradient(circle at 75% 42%, rgba(56,189,248,0.14) 0%, rgba(229,165,43,0.08) 48%, transparent 74%)"
                />
                <img
                  src="./assets/arknights/logos/rhodes_island_dark.png"
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none select-none absolute -right-4 top-1/2 -translate-y-1/2 w-28 h-28 object-contain opacity-[0.14] light:opacity-[0.07] z-0"
                />

                <div className="relative z-10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] font-mono text-amber-300 light:text-amber-800 font-bold">
                    <TacticalCornerSlashes tone="amber" />
                    <span>20 张编队 · 三路攻防</span>
                  </div>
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

              {/* 第二层：明日方舟特色双列并排战备入口（编队 / 图鉴） + 下方寻访长条 */}
              <nav aria-label="战备整备模块" className="relative z-10 flex flex-col gap-2.5">
                <div className={`grid grid-cols-1 ${onLibrary ? 'sm:grid-cols-2' : ''} gap-2.5`}>
                  {/* 左子模块：卡组构筑器（编队） */}
                  <button
                    type="button"
                    onClick={onDeckEditor}
                    className="holo-frame prts-module-tile prts-grad-frame prts-grad-cyan prts-grad-interactive group relative min-h-[92px] text-left flex flex-col justify-between gap-2 px-4 py-3 bg-[#0c1520]/38 hover:bg-[#122030]/50 light:bg-white/40 light:hover:bg-white/56 backdrop-blur-md cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    style={{ clipPath: CORNER_CUTS.md }}
                  >
                    <TacticalCornerBrackets tone="cyan" size="sm" />
                    <img
                      src={tacticalCommandBackdrop}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-[0.12] light:opacity-[0.06] group-hover:opacity-[0.20] light:group-hover:opacity-[0.12] transition-opacity"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background: isLight
                          ? 'linear-gradient(125deg, rgba(255,255,255,0.34) 0%, rgba(248,250,252,0.16) 65%, transparent 100%)'
                          : 'linear-gradient(125deg, rgba(10,16,24,0.38) 0%, rgba(14,22,32,0.18) 60%, transparent 100%)',
                      }}
                    />
                    <div className="relative z-10 min-w-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span className="text-sky-300 light:text-sky-700 font-semibold tracking-wider">MOD-02 · DECK BUILDER</span>
                        <span className="text-slate-200 light:text-slate-700 tabular-nums">{customDeckCount} 套自建</span>
                      </div>
                      <h3 className="text-[16px] font-extrabold text-white group-hover:text-sky-300 light:text-slate-900 light:group-hover:text-sky-700 transition-colors m-0">
                        卡组构筑器
                      </h3>
                    </div>
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-200 light:text-slate-700 truncate">
                        20 张编队 · 同名限 2 张
                      </span>
                      <span className="text-xs font-mono text-sky-300 light:text-sky-700 font-bold tracking-wider whitespace-nowrap shrink-0 group-hover:translate-x-0.5 transition-transform">
                        整备 →
                      </span>
                    </div>
                  </button>

                  {/* 右子模块：罗德岛干员图鉴（档案） */}
                  {onLibrary && (
                    <button
                      type="button"
                      onClick={onLibrary}
                      className="holo-frame prts-module-tile prts-grad-frame prts-grad-slate prts-grad-interactive group relative min-h-[92px] text-left flex flex-col justify-between gap-2 px-4 py-3 bg-[#0c1520]/38 hover:bg-[#131f2b]/50 light:bg-white/40 light:hover:bg-white/56 backdrop-blur-md cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
                      style={{ clipPath: CORNER_CUTS.md }}
                    >
                      <TacticalCornerBrackets tone="slate" size="sm" />
                      <ScenicBannerLayer
                        scene="terra-landscape"
                        fade="right"
                        translucent
                        opacityClassName="opacity-[0.18] group-hover:opacity-[0.28] transition-opacity"
                        tint="radial-gradient(circle at 80% 35%, rgba(148,163,184,0.12) 0%, transparent 64%)"
                      />
                      <div className="relative z-10 min-w-0 space-y-0.5">
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                          <span className="text-slate-200 light:text-slate-700 font-semibold tracking-wider">MOD-04 · ARCHIVE</span>
                          <span className="text-slate-200 light:text-slate-700 tabular-nums">{DEMO_CARDS.length} 张档案</span>
                        </div>
                        <h3 className="text-[16px] font-extrabold text-white group-hover:text-slate-100 light:text-slate-900 transition-colors m-0">
                          罗德岛干员图鉴
                        </h3>
                      </div>
                      <div className="relative z-10 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-200 light:text-slate-700 truncate">
                          全卡池技能与词条查阅
                        </span>
                        <span className="text-xs font-mono text-slate-200 light:text-slate-700 font-bold tracking-wider whitespace-nowrap shrink-0 group-hover:translate-x-0.5 transition-transform">
                          查阅 →
                        </span>
                      </div>
                    </button>
                  )}
                </div>

                {/* 横幅板块：干员寻访 */}
                <button
                  type="button"
                  onClick={onRecruitment}
                  className="holo-frame prts-module-tile prts-grad-frame prts-grad-amber prts-grad-interactive group relative min-h-[78px] text-left flex items-center justify-between gap-3 px-4 py-3 bg-[#0e151f]/40 hover:bg-[#16202e]/52 light:bg-white/42 light:hover:bg-white/58 backdrop-blur-md cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5a52b]"
                  style={{ clipPath: CORNER_CUTS.md }}
                >
                  <TacticalCornerBrackets tone="amber" size="sm" />
                  <img
                    src={headhuntingBannerArt}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-[0.14] light:opacity-[0.07] group-hover:opacity-[0.24] light:group-hover:opacity-[0.14] transition-opacity"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: isLight
                        ? 'linear-gradient(96deg, rgba(255,255,255,0.34) 0%, rgba(255,251,235,0.18) 62%, transparent 100%)'
                        : 'linear-gradient(96deg, rgba(12,16,22,0.38) 0%, rgba(16,20,28,0.18) 58%, transparent 100%)',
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
                    <h3 className="text-[16px] font-extrabold text-white group-hover:text-[#e5a52b] light:text-slate-900 light:group-hover:text-[#b45309] transition-colors m-0">
                      干员寻访
                    </h3>
                    <p className="text-[11px] text-slate-200 light:text-slate-700 m-0 truncate">
                      99 抽必出 6★ · 同名上限 2 张
                    </p>
                  </div>
                  <span className="relative z-10 text-xs font-mono text-[#e5a52b] light:text-[#b45309] font-bold tracking-wider whitespace-nowrap shrink-0 group-hover:translate-x-0.5 transition-transform">
                    前往寻访 →
                  </span>
                </button>
              </nav>

              {/* 视觉风格与背景快切栏 */}
              <div className="relative z-10 pt-2.5 border-t border-[#25313e] light:border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-slate-400 light:text-slate-500">
                  界面风格 · {isLight ? '白昼工业 Ceramic' : '暗夜终端 PRTS'} · 背景:{activeBackdropLabel}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="start-backdrop-picker-btn"
                    onClick={() => {
                      playTacticalSfx('click');
                      setShowBackdropPicker(true);
                    }}
                    className="px-2.5 py-1 border border-sky-400/55 bg-[#131c26]/90 text-sky-200 hover:border-[#e5a52b] hover:text-white light:border-sky-500/60 light:bg-sky-50/90 light:text-sky-800 light:hover:border-[#d97706] text-[11px] font-mono font-bold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    更换背景
                  </button>
                  <button
                    type="button"
                    data-testid="start-theme-dark"
                    aria-pressed={!isLight}
                    onClick={() => handleSelectTheme('dark')}
                    className={`px-2.5 py-1 border text-[11px] font-mono transition-colors whitespace-nowrap cursor-pointer ${
                      !isLight
                        ? 'bg-[#1a222c] border-[#e5a52b] text-white font-bold'
                        : 'bg-[#f8fafc] border-slate-300 text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    暗夜终端
                  </button>
                  <button
                    type="button"
                    data-testid="start-theme-light"
                    aria-pressed={isLight}
                    onClick={() => handleSelectTheme('light')}
                    className={`px-2.5 py-1 border text-[11px] font-mono transition-colors whitespace-nowrap cursor-pointer ${
                      isLight
                        ? 'bg-white border-[#d97706] text-slate-900 font-bold shadow-sm'
                        : 'bg-[#131922] border-[#2d3846] text-slate-300 hover:border-sky-400/70'
                    }`}
                  >
                    白昼工业
                  </button>
                </div>
              </div>
            </section>

            {/* 第三层：半透明全息博士神经档案与存档管理台 */}
            <Panel
              variant="glass"
              cornerCut="md"
              className="prts-panel-enter prts-enter-delay-2 prts-grad-frame prts-grad-slate !bg-[#0a121b]/32 light:!bg-white/36 backdrop-blur-[12px]"
            >
              <TacticalCornerBrackets tone="slate" size="sm" />
              <div className="p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <span className="block text-[10px] font-mono text-[#e5a52b] light:text-[#b45309] tracking-wider font-bold">
                      ARCHIVE-IO · DOCTOR PROFILE
                    </span>
                    <span className="block text-xs text-slate-200 light:text-slate-700">
                      本机博士档案（JSON 导入/导出）
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button variant="outline" size="sm" onClick={handleExport} className="min-h-[30px] whitespace-nowrap">
                      导出
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[30px] whitespace-nowrap"
                    >
                      导入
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

                <div className="flex items-center justify-between gap-2.5 px-3 py-2 bg-[#0d1622]/42 border border-sky-400/20 light:bg-white/48 light:border-slate-300/80 backdrop-blur-sm">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PixelAvatar avatarId={activeAvatar.id} size="md" />
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-sm font-black text-white light:text-slate-900 truncate">{activeName}</span>
                        <span className="text-[10px] font-mono text-sky-300 light:text-sky-700 shrink-0">{activeAvatar.tag}</span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-200 light:text-slate-700 truncate">
                        {activeAvatar.name} · {activeAvatar.code}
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
                        className={`px-2 py-1 min-h-[28px] text-[11px] font-mono tabular-nums border transition-colors flex items-center gap-1.5 cursor-pointer backdrop-blur-sm ${
                          account.name === activeName
                            ? 'bg-[#1a2634]/62 border-[#e5a52b] text-white ring-1 ring-[#e5a52b]/40 light:bg-amber-50/75 light:border-[#d97706] light:text-slate-900 light:ring-[#d97706]/35'
                            : 'bg-[#0f1822]/44 border-sky-400/20 text-slate-200 hover:border-sky-400/55 light:bg-white/50 light:border-slate-300/80 light:text-slate-700 light:hover:border-slate-400'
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

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-sky-400/20 light:border-slate-300/70">
                  <input
                    type="text"
                    value={newName}
                    maxLength={24}
                    onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCreate();
                    }}
                    placeholder="新建代号（初始 3★×2 + 60000 合成玉）"
                    className="flex-1 min-w-[160px] bg-[#0c141d]/52 border border-sky-400/30 px-2.5 py-1.5 min-h-[34px] text-xs text-slate-100 font-mono placeholder:text-slate-400 focus:border-[#e5a52b] light:bg-white/62 light:border-slate-300/85 light:text-slate-900 light:placeholder:text-slate-500 light:focus:border-[#d97706] focus:outline-none backdrop-blur-sm"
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
        </div>
      </main>

      {/* 底部全息版本标识栏 */}
      <footer className="relative z-20 w-full bg-[#0b121a]/42 light:bg-white/44 backdrop-blur-md">
        <div className="prts-grad-divider w-full" aria-hidden="true" />
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400 light:text-slate-600">
          <span>舟塔自走牌 v1.1</span>
          <span>20 张编制 · 三路攻防</span>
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

      {/* 舰桥看板干员选择浮窗 */}
      {showSecretaryPicker && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="选择舰桥看板干员"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setShowSecretaryPicker(false)}
        >
          <div
            className="w-full max-w-[740px] max-h-[82vh] flex flex-col border border-sky-400/50 bg-[#0e151d] light:border-slate-300 light:bg-white shadow-2xl overflow-hidden"
            style={{ clipPath: CORNER_CUTS.lg }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#25313e] light:border-slate-200 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono text-sky-300 light:text-sky-700 tracking-wider font-bold">
                  BRIDGE ASSISTANT · 72 OPERATORS
                </div>
                <h3 className="text-base font-black text-white light:text-slate-900 m-0">
                  选择舰桥看板干员
                </h3>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setShowSecretaryPicker(false)}>
                关闭
              </Button>
            </div>

            <div className="px-4 py-2.5 border-b border-[#1d2732] light:border-slate-200 bg-[#121a23] light:bg-slate-50">
              <input
                type="text"
                value={secretarySearch}
                onChange={(e) => setSecretarySearch(e.target.value)}
                placeholder="输入干员中文或英文代号检索..."
                className="w-full bg-[#0c1118] border border-[#2f3b49] px-3 py-1.5 text-xs text-slate-100 font-mono placeholder:text-slate-400 focus:border-[#e5a52b] light:bg-white light:border-slate-300 light:text-slate-900 focus:outline-none"
              />
            </div>

            <div className="p-4 overflow-y-auto grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
              {filteredOperators.map(({ card, presentation }) => {
                const isSelected = currentSecretary?.card.card_id === card.card_id;
                return (
                  <button
                    key={card.card_id}
                    type="button"
                    onClick={() => handlePickSecretary(card.card_id, card.card_name_zh)}
                    className={`p-2 border text-left transition-colors flex flex-col items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-[#1f2936] border-[#e5a52b] ring-1 ring-[#e5a52b]/50 light:bg-amber-50 light:border-[#d97706]'
                        : 'bg-[#131b24] border-[#293441] hover:border-sky-400/60 light:bg-slate-50 light:border-slate-200 light:hover:border-sky-500'
                    }`}
                    style={{ clipPath: CORNER_CUTS.sm }}
                  >
                    <img
                      src={resolveAssetUrl(presentation.assets.avatar)}
                      alt={card.card_name_zh}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 object-cover border border-white/15 light:border-slate-300"
                    />
                    <div className="w-full text-center">
                      <div className="text-xs font-bold text-white light:text-slate-900 truncate">
                        {card.card_name_zh}
                      </div>
                      <div className="text-[10px] font-mono text-amber-300 light:text-amber-700">
                        {'★'.repeat(card.rarity)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {/* 官方背景场景选择浮窗 */}
      {showBackdropPicker && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="选择终端背景场景"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setShowBackdropPicker(false)}
        >
          <div
            className="w-full max-w-[780px] max-h-[84vh] flex flex-col border border-sky-400/50 bg-[#0e151d]/90 light:border-slate-300 light:bg-white/92 backdrop-blur-md shadow-2xl overflow-hidden"
            style={{ clipPath: CORNER_CUTS.lg }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#25313e] light:border-slate-200 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono text-sky-300 light:text-sky-700 tracking-wider font-bold">
                  SCENIC ARCHIVE · {SCENIC_SCENE_OPTIONS.length} BACKDROPS
                </div>
                <h3 className="text-base font-black text-white light:text-slate-900 m-0">
                  选择官方风景背景
                </h3>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setShowBackdropPicker(false)}>
                关闭
              </Button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3">
              <button
                type="button"
                data-testid="start-backdrop-option-auto"
                onClick={() => {
                  updateAppSettings({ backgroundPreset: 'auto' });
                  playTacticalSfx('click');
                  setShowBackdropPicker(false);
                  setNotice('已切换为各界面默认官方背景');
                }}
                className={`w-full px-3 py-2.5 border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  backgroundPreset === 'auto'
                    ? 'bg-sky-500/20 border-sky-400 text-sky-100 light:bg-sky-50 light:border-sky-600 light:text-sky-900'
                    : 'bg-[#121a24] border-[#293441] text-slate-300 hover:border-sky-400/60 light:bg-slate-50 light:border-slate-200 light:text-slate-800'
                }`}
              >
                <div>
                  <div className="text-xs font-bold">跟随界面默认风景（自动）</div>
                  <div className="text-[10px] text-slate-400 light:text-slate-500">
                    随当前所在模块自动切换罗德岛、龙门、雪原等官方场景
                  </div>
                </div>
                {backgroundPreset === 'auto' && (
                  <span className="text-[10px] font-mono font-bold text-sky-300 light:text-sky-700 shrink-0">
                    使用中
                  </span>
                )}
              </button>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {SCENIC_SCENE_OPTIONS.map((opt) => {
                  const active = backgroundPreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`start-backdrop-option-${opt.id}`}
                      onClick={() => {
                        updateAppSettings({ backgroundPreset: opt.id });
                        playTacticalSfx('click');
                        setShowBackdropPicker(false);
                        setNotice(`背景场景已切换为【${opt.label}】`);
                      }}
                      className={`group relative overflow-hidden border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[#e5a52b] ring-1 ring-[#e5a52b]/60 light:border-[#d97706]'
                          : 'border-[#293441] hover:border-sky-400/70 light:border-slate-200 light:hover:border-sky-500'
                      }`}
                      style={{ clipPath: CORNER_CUTS.sm }}
                    >
                      <div className="relative h-24 w-full overflow-hidden bg-[#0b1016] light:bg-slate-200">
                        {opt.kind === 'watermark' ? (
                          <div
                            className="absolute -inset-6 -rotate-12 opacity-40 light:opacity-30 group-hover:scale-105 transition-transform duration-300"
                            style={{
                              backgroundImage: `url('${opt.src}')`,
                              backgroundRepeat: 'repeat',
                              backgroundSize: '36px 36px',
                            }}
                          />
                        ) : (
                          <img
                            src={opt.src}
                            alt={opt.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 text-[9px] font-mono bg-black/65 text-slate-200 border border-white/15">
                          {opt.region}
                        </span>
                        {active && (
                          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 text-[9px] font-mono font-bold bg-[#e5a52b] text-[#111418]">
                            ✓ 当前
                          </span>
                        )}
                      </div>
                      <div className="px-2.5 py-1.5 bg-[#121a24] light:bg-white text-xs font-bold text-white light:text-slate-900 truncate">
                        {opt.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
