import React, { useState } from 'react';
import { Panel } from '../components/ui/Panel';
import { Button } from '../components/ui/Button';
import { OrundumIcon } from '../components/ui/OrundumIcon';
import { ScenicBackdrop, ScenicBannerLayer } from '../components/ui/ScenicBackdrop';
import { PixelAvatar } from '../components/avatar/PixelAvatar';
import {
  listLoginableAccounts,
  loginAccount,
  loginAsGuest,
  quickLoginAccount,
  registerAccount,
} from '../data/auth-store';
import { DEFAULT_ACCOUNT_NAME } from '../data/player-collection';
import { playTacticalSfx, unlockBgmPlayback, useBgmStatus } from '../audio/bgmPlayer';
import { updateAppSettings, useAppSettings } from '../data/app-settings';

interface AuthViewProps {
  readonly onAuthenticated: (username: string) => void;
  readonly onOpenSettings: () => void;
}

type AuthMode = 'login' | 'register';

export function AuthView({ onAuthenticated, onOpenSettings }: AuthViewProps) {
  const settings = useAppSettings();
  const bgm = useBgmStatus();

  const [mode, setMode] = useState<AuthMode>('login');
  const [accounts] = useState(() => listLoginableAccounts().filter((acc) => !acc.isTest));
  const [username, setUsername] = useState(() => accounts[0]?.name ?? DEFAULT_ACCOUNT_NAME);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const selectedAccount = accounts.find((acc) => acc.name === username.trim());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    void unlockBgmPlayback();

    if (mode === 'login') {
      const result = loginAccount(username, password);
      if (!result.ok) {
        playTacticalSfx('alert');
        setError(result.error ?? '登录失败');
        return;
      }
      playTacticalSfx('confirm');
      onAuthenticated(username.trim());
      return;
    }

    const result = registerAccount(username, password, confirmPassword);
    if (!result.ok) {
      playTacticalSfx('alert');
      setError(result.error ?? '注册失败');
      return;
    }
    playTacticalSfx('confirm');
    onAuthenticated(username.trim());
  };

  const handleQuickLogin = (accountName: string) => {
    setError(null);
    setInfo(null);
    void unlockBgmPlayback();
    const res = quickLoginAccount(accountName);
    if (!res.ok) {
      setMode('login');
      setUsername(accountName);
      setInfo(`账户「${accountName}」已设置密码，请输入密码完成验证。`);
      playTacticalSfx('click');
      return;
    }
    playTacticalSfx('confirm');
    onAuthenticated(accountName);
  };

  const handleGuestLogin = () => {
    setError(null);
    setInfo(null);
    void unlockBgmPlayback();
    const res = loginAsGuest();
    if (!res.ok || !res.username) {
      playTacticalSfx('alert');
      setError(res.error ?? '游客终端接入失败，请重试。');
      return;
    }
    playTacticalSfx('confirm');
    onAuthenticated(res.username);
  };

  const isLight = settings.uiTheme === 'light';

  return (
    <div className="relative min-h-screen w-full bg-[#12161b] text-[#e8e9e6] light:bg-[#eef2f6] light:text-slate-900 flex flex-col justify-between p-4 sm:p-6 overflow-hidden select-none">
      {/* 官方罗德岛外景半淡出底图 + 塔形三角形官方 Logo 背景层 */}
      <div
        data-testid="auth-rhodes-tower-backdrop"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <ScenicBackdrop
          scene="rhodes-exterior"
          fade="diagonal-tr"
          opacityClassName="opacity-[0.44] light:opacity-[0.22]"
          tint={
            isLight
              ? 'radial-gradient(circle at 75% 24%, rgba(217,119,6,0.12) 0%, transparent 56%)'
              : 'radial-gradient(circle at 75% 24%, rgba(229,165,43,0.16) 0%, transparent 56%)'
          }
        />
        {/* 对角微弱重复暗纹 */}
        <div
          className="absolute -inset-24 -rotate-12 opacity-[0.04] light:opacity-[0.03]"
          style={{
            backgroundImage: isLight
              ? "url('./assets/arknights/logos/rhodes_island_dark.png')"
              : "url('./assets/arknights/logos/rhodes_island_light.png')",
            backgroundRepeat: 'repeat',
            backgroundSize: '156px 156px',
          }}
        />
        {/* 居中巨型罗德岛制药塔形三角形徽章 */}
        <div className="absolute inset-0 flex items-center justify-center">
          <img
            src="./assets/arknights/logos/rhodes_island_dark.png"
            alt="罗德岛制药塔形标识"
            referrerPolicy="no-referrer"
            className="w-[460px] h-[460px] sm:w-[620px] sm:h-[620px] object-contain opacity-[0.24] drop-shadow-[0_0_48px_rgba(0,0,0,0.9)] light:opacity-[0.06] light:drop-shadow-none"
          />
        </div>
      </div>

      {/* 顶部 PRTS 导航条：BGM 音乐状态、风格切换与全局设置按钮 */}
      <header className="relative z-10 w-full max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <img
            src="./assets/arknights/logos/prts_badge.svg"
            alt="PRTS"
            referrerPolicy="no-referrer"
            className="w-9 h-9 object-contain border border-[#3e4954] bg-black light:border-slate-300 light:bg-slate-900"
          />
          <div>
            <div className="text-xs font-black tracking-widest text-slate-100 light:text-slate-900 uppercase">
              PRTS · 罗德岛战术演习身份终端
            </div>
            <div className="text-[10px] font-mono text-slate-400 light:text-slate-500">
              RHODES ISLAND TACTICAL EXERCISE TERMINAL
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              playTacticalSfx('click');
              updateAppSettings({ uiTheme: isLight ? 'dark' : 'light' });
            }}
            className="px-2.5 py-1.5 border border-[#3a4551] bg-[#161c23]/90 hover:border-amber-400 text-[11px] font-mono text-slate-200 light:border-slate-300 light:bg-white/95 light:text-slate-700 light:hover:border-amber-600 flex items-center gap-1.5 cursor-pointer transition-colors"
            title="切换视觉终端风格"
          >
            <span>{isLight ? '☀' : '☾'}</span>
            <span>{isLight ? '白昼工业' : '暗夜终端'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (settings.muted) {
                updateAppSettings({ muted: false });
              }
              void unlockBgmPlayback();
              playTacticalSfx('click');
            }}
            className="px-2.5 py-1.5 border border-[#3a4551] bg-[#161c23]/90 hover:border-amber-400 text-[11px] font-mono text-slate-200 light:border-slate-300 light:bg-white/95 light:text-slate-700 light:hover:border-amber-600 flex items-center gap-1.5 cursor-pointer transition-colors"
            title="点击播放或切换背景音乐状态"
          >
            <span>{settings.muted ? '🔇' : '♪'}</span>
            <span className="text-amber-300 light:text-amber-700 font-bold">{bgm.track.title}</span>
            {bgm.blockedByAutoplay && !settings.muted && (
              <span className="text-[10px] text-sky-300 light:text-sky-700">· 点击开启声音</span>
            )}
          </button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              playTacticalSfx('click');
              onOpenSettings();
            }}
            aria-label="打开系统设置"
            className="font-mono"
          >
            ⚙ 设置
          </Button>
        </div>
      </header>

      {/* 中央登录 / 注册控制台卡片 */}
      <main className="relative z-10 w-full max-w-md mx-auto my-6">
        <Panel
          variant="glass"
          cornerCut="lg"
          scanlines
          grid
          className="border-[#546372] bg-[#141920]/90 light:border-[#c5d0dd] light:bg-white/96 backdrop-blur-sm shadow-[0_24px_64px_rgba(0,0,0,0.8)] light:shadow-[0_18px_48px_rgba(15,23,42,0.12)]"
        >
          {/* 标题与模式切换栏 */}
          <div className="relative px-5 pt-5 pb-4 border-b border-[#2e3842] light:border-slate-200 space-y-3 overflow-hidden">
            <ScenicBannerLayer
              scene="rhodes-bridge"
              fade="right"
              opacityClassName="opacity-38 light:opacity-20"
              tint={
                isLight
                  ? 'radial-gradient(circle at 82% 45%, rgba(217,119,6,0.1) 0%, transparent 60%)'
                  : 'radial-gradient(circle at 82% 45%, rgba(229,165,43,0.14) 0%, transparent 60%)'
              }
            />
            <div className="relative z-10 flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-mono tracking-widest text-[#e5a52b] light:text-amber-700 uppercase">
                  NEURAL AUTHENTICATION
                </div>
                <h1 className="text-xl font-black text-white light:text-slate-900 tracking-wide m-0 mt-0.5">
                  舟塔自走牌 · 终端登录
                </h1>
              </div>
              <img
                src="./assets/arknights/logos/prts_diamond.png"
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="w-10 h-10 object-contain opacity-85 light:invert light:opacity-75"
              />
            </div>

            <div className="relative z-10 grid grid-cols-2 border border-[#323d48] bg-[#111519]/90 light:border-slate-300 light:bg-slate-100 p-1 gap-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setInfo(null);
                  playTacticalSfx('click');
                }}
                aria-pressed={mode === 'login'}
                className={`py-2 text-xs font-bold tracking-wider transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[#e5a52b] text-[#111418] light:bg-amber-600 light:text-white'
                    : 'text-slate-300 hover:text-white light:text-slate-600 light:hover:text-slate-900'
                }`}
              >
                登录账户
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setUsername('');
                  setPassword('');
                  setConfirmPassword('');
                  setError(null);
                  setInfo(null);
                  playTacticalSfx('click');
                }}
                aria-pressed={mode === 'register'}
                className={`py-2 text-xs font-bold tracking-wider transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-[#e5a52b] text-[#111418] light:bg-amber-600 light:text-white'
                    : 'text-slate-300 hover:text-white light:text-slate-600 light:hover:text-slate-900'
                }`}
              >
                注册新档案
              </button>
            </div>
          </div>

          {/* 表单体 */}
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="auth-username"
                className="block text-[11px] font-mono font-bold text-slate-200 light:text-slate-800"
              >
                博士代号 / 用户名
              </label>
              <input
                id="auth-username"
                type="text"
                maxLength={24}
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={
                  mode === 'register'
                    ? '输入新博士代号（1~24 字符）'
                    : `输入博士代号（默认：${DEFAULT_ACCOUNT_NAME}）`
                }
                className="w-full bg-[#101419] border border-[#3a4552] px-3 py-2.5 text-sm text-white font-mono focus:border-[#e5a52b] light:bg-white light:border-slate-300 light:text-slate-900 light:focus:border-amber-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="auth-password"
                  className="block text-[11px] font-mono font-bold text-slate-200 light:text-slate-800"
                >
                  {mode === 'login' && selectedAccount && !selectedAccount.hasPassword
                    ? '设置或输入密码（首次登录本地账户可选填）'
                    : '接入密码'}
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="text-[10px] font-mono text-slate-400 hover:text-amber-300 light:text-slate-500 light:hover:text-amber-700 cursor-pointer"
                >
                  {showPassword ? '隐藏密码' : '显示密码'}
                </button>
              </div>
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === 'register'
                    ? '设置至少 4 位登录密码'
                    : selectedAccount && !selectedAccount.hasPassword
                      ? '留空可直接登入，或输入 4 位以上绑定密码'
                      : '请输入登录密码'
                }
                className="w-full bg-[#101419] border border-[#3a4552] px-3 py-2.5 text-sm text-white font-mono focus:border-[#e5a52b] light:bg-white light:border-slate-300 light:text-slate-900 light:focus:border-amber-600 focus:outline-none"
              />
            </div>

            {mode === 'register' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-[11px] font-mono font-bold text-slate-200 light:text-slate-800"
                >
                  确认登录密码
                </label>
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="再次输入登录密码"
                  className="w-full bg-[#101419] border border-[#3a4552] px-3 py-2.5 text-sm text-white font-mono focus:border-[#e5a52b] light:bg-white light:border-slate-300 light:text-slate-900 light:focus:border-amber-600 focus:outline-none"
                />
                <p className="text-[11px] text-slate-400 light:text-slate-600 m-0">
                  注册成功后自动获赠初始编队（3★干员全量×2 + 60000 合成玉，含 100 抽启动资源）。
                </p>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="px-3 py-2 bg-rose-950/80 border border-rose-500/70 text-rose-200 light:bg-rose-50 light:border-rose-300 light:text-rose-700 text-xs"
              >
                {error}
              </div>
            )}

            {info && (
              <div className="px-3 py-2 bg-sky-950/75 border border-sky-500/60 text-sky-200 light:bg-sky-50 light:border-sky-300 light:text-sky-700 text-xs">
                {info}
              </div>
            )}

            <div className="space-y-2">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                cornerCut
                className="w-full min-h-[44px] font-black tracking-widest"
              >
                {mode === 'login' ? '接入罗德岛战术演习终端' : '建档并接入演习终端'}
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="md"
                cornerCut
                onClick={handleGuestLogin}
                className="w-full font-bold tracking-wider"
              >
                以游客博士身份直接演习（初始 100 抽）
              </Button>
            </div>

            {/* 本机已存档普通博士账户快捷通道 */}
            {mode === 'login' && accounts.length > 0 && (
              <div className="pt-3 border-t border-[#2b343e] light:border-slate-200 space-y-2">
                <div className="text-[10px] font-mono text-slate-400 light:text-slate-600">
                  本机已存档博士档案（免密档案点击即可接入）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {accounts.map((acc) => (
                    <button
                      key={acc.name}
                      type="button"
                      onClick={() => {
                        if (acc.hasPassword) {
                          setUsername(acc.name);
                          setPassword('');
                          setInfo(`已选择「${acc.name}」，请输入密码登录。`);
                          playTacticalSfx('click');
                        } else {
                          handleQuickLogin(acc.name);
                        }
                      }}
                      className={`px-2 py-1 text-[11px] font-mono border transition-colors flex items-center gap-1.5 cursor-pointer ${
                        username.trim() === acc.name
                          ? 'bg-[#28313c] border-[#e5a52b] text-white light:bg-amber-50 light:border-amber-600 light:text-slate-900'
                          : 'bg-[#12171d] border-[#313b45] text-slate-300 hover:border-slate-500 light:bg-slate-50 light:border-slate-300 light:text-slate-700 light:hover:border-slate-400'
                      }`}
                    >
                      <PixelAvatar avatarId={acc.avatarId} size="xs" />
                      <span>{acc.name}</span>
                      <span className="inline-flex items-center gap-1 text-amber-300 light:text-amber-700 tabular-nums">
                        <OrundumIcon size="xs" />
                        <span>{acc.originite}</span>
                      </span>
                      <span className="text-[10px] text-slate-400 light:text-slate-500">
                        {acc.hasPassword ? '🔒' : '→'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </form>
        </Panel>
      </main>

      {/* 底部说明 */}
      <footer className="relative z-10 w-full max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500 light:text-slate-600">
        <span>本地凭证加密保存 · 多博士独立藏品与自定义卡组</span>
        <span>RHODES ISLAND TACTICAL CARD TERMINAL</span>
      </footer>
    </div>
  );
}
