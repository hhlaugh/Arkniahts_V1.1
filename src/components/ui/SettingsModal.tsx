import React from 'react';
import { Modal } from './Modal';
import { Button } from './Button';
import {
  resetAppSettings,
  updateAppSettings,
  useAppSettings,
} from '../../data/app-settings';
import {
  playTacticalSfx,
  unlockBgmPlayback,
  useBgmStatus,
} from '../../audio/bgmPlayer';
import type { AnimationSpeedMode } from '../battle/combatPresentation';
import { SCENIC_SCENE_OPTIONS, SCENIC_SCENES } from './ScenicBackdrop';

interface SettingsModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly activeUsername?: string | null;
  readonly onLogout?: () => void;
}

const SPEED_OPTIONS: readonly { readonly mode: AnimationSpeedMode; readonly label: string; readonly hint: string }[] = [
  { mode: 'slow', label: '0.5x 慢速', hint: '推荐' },
  { mode: 'normal', label: '1x 标准', hint: '' },
  { mode: 'fast', label: '2x 加速', hint: '' },
  { mode: 'off', label: '关闭', hint: '' },
];

export function SettingsModal({
  isOpen,
  onClose,
  activeUsername = null,
  onLogout,
}: SettingsModalProps) {
  const settings = useAppSettings();
  const bgm = useBgmStatus();

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="系统设置"
      codeName="SYS.SETTINGS"
      size="md"
      footer={
        <div className="w-full flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              resetAppSettings();
              playTacticalSfx('confirm');
            }}
          >
            恢复默认设置
          </Button>
          <Button
            variant="primary"
            size="sm"
            cornerCut
            onClick={() => {
              playTacticalSfx('confirm');
              onClose();
            }}
          >
            完成并关闭
          </Button>
        </div>
      }
    >
      <div className="space-y-5 text-xs">
        {/* 0. 视觉风格主题切换 */}
        <section className="space-y-3 border border-[#323d48] bg-[#161b20]/76 light:border-[#cbd5e1] light:bg-[#f8fafc]/78 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#2a333d] light:border-[#e2e8f0]">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-3.5 bg-[#e5a52b] light:bg-[#d97706]" />
              <h4 className="font-bold text-slate-100 light:text-slate-900 tracking-wider uppercase m-0">
                视觉终端风格 (UI THEME)
              </h4>
            </div>
            <span className="text-[10px] font-mono text-slate-400 light:text-slate-600">
              {settings.uiTheme === 'light' ? '当前：白昼工业' : '当前：暗夜终端'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="theme-switch-dark"
              aria-pressed={settings.uiTheme === 'dark'}
              onClick={() => {
                updateAppSettings({ uiTheme: 'dark' });
                playTacticalSfx('click');
              }}
              className={`text-left p-2.5 border transition-colors cursor-pointer ${
                settings.uiTheme === 'dark'
                  ? 'bg-[#1a222d]/90 border-[#e5a52b] ring-1 ring-[#e5a52b]/45 light:bg-slate-900 light:border-[#d97706] light:text-white'
                  : 'bg-[#111519]/80 border-[#2c3642] hover:border-slate-500 light:bg-white/85 light:border-slate-300 light:hover:border-slate-400'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex w-4 h-4 border border-slate-500 bg-[#171a1d] items-center justify-center">
                    <span className="w-2 h-2 bg-[#e5a52b]" />
                  </span>
                  <span className={`font-bold text-xs ${settings.uiTheme === 'dark' ? 'text-amber-300' : 'text-slate-200 light:text-slate-800'}`}>
                    暗夜终端 · PRTS
                  </span>
                </div>
                {settings.uiTheme === 'dark' && (
                  <span className="text-[10px] font-mono font-bold text-amber-300">启用中</span>
                )}
              </div>
              <p className={`m-0 mt-1 text-[11px] ${settings.uiTheme === 'dark' ? 'text-slate-300' : 'text-slate-400 light:text-slate-600'}`}>
                深灰暗夜配色与琥珀标识
              </p>
            </button>

            <button
              type="button"
              data-testid="theme-switch-light"
              aria-pressed={settings.uiTheme === 'light'}
              onClick={() => {
                updateAppSettings({ uiTheme: 'light' });
                playTacticalSfx('click');
              }}
              className={`text-left p-2.5 border transition-colors cursor-pointer ${
                settings.uiTheme === 'light'
                  ? 'bg-white/90 border-[#d97706] ring-1 ring-[#d97706]/45 shadow-sm'
                  : 'bg-[#111519]/80 border-[#2c3642] hover:border-sky-400/70 light:bg-white/85 light:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex w-4 h-4 border border-slate-400 bg-[#eef2f6] items-center justify-center">
                    <span className="w-2 h-2 bg-[#0284c7]" />
                  </span>
                  <span className={`font-bold text-xs ${settings.uiTheme === 'light' ? 'text-slate-900' : 'text-slate-200 light:text-slate-900'}`}>
                    白昼工业 · 陶瓷实验室
                  </span>
                </div>
                {settings.uiTheme === 'light' && (
                  <span className="text-[10px] font-mono font-bold text-amber-700">启用中</span>
                )}
              </div>
              <p className={`m-0 mt-1 text-[11px] ${settings.uiTheme === 'light' ? 'text-slate-600' : 'text-slate-400 light:text-slate-600'}`}>
                浅灰白昼高对比工业配色
              </p>
            </button>
          </div>
        </section>

        {/* 0.5 官方背景场景预设切换 */}
        <section className="space-y-3 border border-[#323d48] bg-[#161b20]/76 light:border-[#cbd5e1] light:bg-[#f8fafc]/78 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#2a333d] light:border-[#e2e8f0]">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-3.5 bg-sky-400 light:bg-sky-600" />
              <h4 className="font-bold text-slate-100 light:text-slate-900 tracking-wider uppercase m-0">
                背景场景预设 (BACKDROP)
              </h4>
            </div>
            <span className="text-[10px] font-mono text-slate-400 light:text-slate-600">
              {settings.backgroundPreset === 'auto'
                ? '当前：跟随界面默认'
                : `当前：${SCENIC_SCENES[settings.backgroundPreset]?.label ?? settings.backgroundPreset}`}
            </span>
          </div>

          <button
            type="button"
            data-testid="backdrop-preset-auto"
            aria-pressed={settings.backgroundPreset === 'auto'}
            onClick={() => {
              updateAppSettings({ backgroundPreset: 'auto' });
              playTacticalSfx('click');
            }}
            className={`w-full text-left px-3 py-2 border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
              settings.backgroundPreset === 'auto'
                ? 'bg-sky-500/20 border-sky-400 text-sky-100 ring-1 ring-sky-400/45 light:bg-sky-50 light:border-sky-600 light:text-sky-900'
                : 'bg-[#111519]/80 border-[#2c3642] text-slate-300 hover:border-slate-500 light:bg-white/85 light:border-slate-300 light:text-slate-700'
            }`}
          >
            <div className="min-w-0">
              <div className="font-bold text-xs">跟随各界面默认风景（自动）</div>
              <div className="text-[10px] text-slate-400 light:text-slate-500">
                主页、编队、图鉴与寻访各使用专属官方原画
              </div>
            </div>
            {settings.backgroundPreset === 'auto' && (
              <span className="text-[10px] font-mono font-bold text-sky-300 light:text-sky-700 shrink-0">
                使用中
              </span>
            )}
          </button>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {SCENIC_SCENE_OPTIONS.map((opt) => {
              const active = settings.backgroundPreset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`backdrop-preset-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => {
                    updateAppSettings({ backgroundPreset: opt.id });
                    playTacticalSfx('click');
                  }}
                  className={`group relative overflow-hidden border text-left transition-all cursor-pointer ${
                    active
                      ? 'border-[#e5a52b] ring-1 ring-[#e5a52b]/60 light:border-[#d97706]'
                      : 'border-[#2c3642] hover:border-sky-400/70 light:border-slate-300 light:hover:border-sky-500'
                  }`}
                >
                  <div className="relative h-14 w-full overflow-hidden bg-[#0c1015] light:bg-slate-200">
                    {opt.kind === 'watermark' ? (
                      <div
                        className="absolute -inset-6 -rotate-12 opacity-40 light:opacity-30 group-hover:scale-105 transition-transform duration-300"
                        style={{
                          backgroundImage: `url('${opt.src}')`,
                          backgroundRepeat: 'repeat',
                          backgroundSize: '30px 30px',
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
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                    <span className="absolute top-1 left-1 px-1 py-0.5 text-[9px] font-mono bg-black/65 text-slate-200 border border-white/15">
                      {opt.region}
                    </span>
                    {active && (
                      <span className="absolute top-1 right-1 px-1 py-0.5 text-[9px] font-mono font-bold bg-[#e5a52b] text-[#111418]">
                        ✓
                      </span>
                    )}
                  </div>
                  <div className="px-2 py-1 bg-[#111519]/90 light:bg-white/90 text-[10px] font-bold text-slate-200 light:text-slate-800 truncate">
                    {opt.label}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 1. 音频与背景音乐 */}
        <section className="space-y-3 border border-[#323d48] bg-[#161b20]/76 light:border-[#cbd5e1] light:bg-[#f8fafc]/78 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#2a333d] light:border-[#e2e8f0]">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-3.5 bg-[#e5a52b] light:bg-[#d97706]" />
              <h4 className="font-bold text-slate-100 light:text-slate-900 tracking-wider uppercase m-0">
                音频与背景音乐 (AUDIO)
              </h4>
            </div>
            <button
              type="button"
              onClick={() => {
                const nextMuted = !settings.muted;
                updateAppSettings({ muted: nextMuted });
                if (!nextMuted) {
                  void unlockBgmPlayback();
                  playTacticalSfx('click');
                }
              }}
              aria-pressed={settings.muted}
              className={`px-2.5 py-1 border font-mono font-bold text-[11px] transition-colors cursor-pointer ${
                settings.muted
                  ? 'bg-rose-950/70 border-rose-500/70 text-rose-200 light:bg-rose-50 light:border-rose-300 light:text-rose-700'
                  : 'bg-emerald-950/60 border-emerald-500/60 text-emerald-200 light:bg-emerald-50 light:border-emerald-300 light:text-emerald-700'
              }`}
            >
              {settings.muted ? '🔇 已静音（点击恢复）' : '🔊 声音开启'}
            </button>
          </div>

          {/* 当前场景曲目状态 */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 bg-[#111519] border border-[#28313b] light:bg-white light:border-[#dbe3ed]">
            <div className="min-w-0">
              <div className="text-[10px] font-mono text-slate-400 light:text-slate-500">当前场景 BGM</div>
              <div className="text-xs font-bold text-amber-300 light:text-amber-700 truncate">
                ♪ {bgm.track.title}
                <span className="ml-2 text-[10px] font-normal text-slate-400 light:text-slate-500">
                  {bgm.track.subtitle}
                </span>
              </div>
            </div>
            {bgm.blockedByAutoplay && !settings.muted ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => void unlockBgmPlayback()}
              >
                ▶ 播放音乐
              </Button>
            ) : (
              <span className="text-[10px] font-mono text-slate-400 light:text-slate-600">
                {settings.muted ? '静音中' : bgm.playing ? '播放中' : '待命中'}
              </span>
            )}
          </div>

          {/* 主音量 */}
          <div className="space-y-1">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <label htmlFor="setting-master-volume" className="text-slate-200 light:text-slate-800 font-bold">
                主音量 (Master)
              </label>
              <span className="text-amber-300 light:text-amber-700 tabular-nums">{settings.masterVolume}%</span>
            </div>
            <input
              id="setting-master-volume"
              type="range"
              min={0}
              max={100}
              value={settings.masterVolume}
              onChange={(e) =>
                updateAppSettings({ masterVolume: Number(e.target.value), muted: false })
              }
              className="w-full accent-[#e5a52b] light:accent-[#d97706] cursor-pointer"
            />
          </div>

          {/* 背景音乐 BGM 音量 */}
          <div className="space-y-1">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <label htmlFor="setting-bgm-volume" className="text-slate-200 light:text-slate-800 font-bold">
                背景音乐 (BGM)
              </label>
              <span className="text-sky-300 light:text-sky-700 tabular-nums">{settings.bgmVolume}%</span>
            </div>
            <input
              id="setting-bgm-volume"
              type="range"
              min={0}
              max={100}
              value={settings.bgmVolume}
              onChange={(e) =>
                updateAppSettings({ bgmVolume: Number(e.target.value), muted: false })
              }
              className="w-full accent-sky-400 light:accent-sky-600 cursor-pointer"
            />
          </div>

          {/* 音效 SFX 音量 */}
          <div className="space-y-1">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <label htmlFor="setting-sfx-volume" className="text-slate-200 light:text-slate-800 font-bold">
                系统与交互音效 (SFX)
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => playTacticalSfx('confirm')}
                  className="px-1.5 py-0.5 border border-[#3d4a57] bg-[#1b2229] hover:border-amber-400 text-slate-200 light:border-slate-300 light:bg-white light:text-slate-700 light:hover:border-amber-600 text-[10px] font-mono cursor-pointer"
                >
                  试听音效
                </button>
                <span className="text-emerald-300 light:text-emerald-700 tabular-nums">{settings.sfxVolume}%</span>
              </div>
            </div>
            <input
              id="setting-sfx-volume"
              type="range"
              min={0}
              max={100}
              value={settings.sfxVolume}
              onChange={(e) =>
                updateAppSettings({ sfxVolume: Number(e.target.value), muted: false })
              }
              className="w-full accent-emerald-400 light:accent-emerald-600 cursor-pointer"
            />
          </div>
        </section>

        {/* 2. 战斗演出与视觉特效 */}
        <section className="space-y-3 border border-[#323d48] bg-[#161b20]/76 light:border-[#cbd5e1] light:bg-[#f8fafc]/78 p-3.5">
          <div className="flex items-center gap-2 pb-2 border-b border-[#2a333d] light:border-[#e2e8f0]">
            <span className="w-1.5 h-3.5 bg-sky-400 light:bg-sky-600" />
            <h4 className="font-bold text-slate-100 light:text-slate-900 tracking-wider uppercase m-0">
              特效与战斗演出 (EFFECTS)
            </h4>
          </div>

          {/* 动画倍速 */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-200 light:text-slate-800 font-bold">战斗动画与轨迹演出速度</span>
              <span className="text-[10px] font-mono text-slate-400 light:text-slate-500">
                实时同步战斗界面倍率
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {SPEED_OPTIONS.map((opt) => {
                const active = settings.animSpeedMode === opt.mode;
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      updateAppSettings({ animSpeedMode: opt.mode });
                      playTacticalSfx('click');
                    }}
                    className={`px-2 py-2 border font-mono font-bold text-[11px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-500/20 border-[#e5a52b] text-amber-200 ring-1 ring-[#e5a52b]/40 light:bg-amber-100 light:border-amber-600 light:text-amber-900 light:ring-amber-500/40'
                        : 'bg-[#12161b] border-[#313b45] text-slate-300 hover:border-slate-500 light:bg-white light:border-slate-300 light:text-slate-700 light:hover:border-slate-400'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {opt.hint && (
                      <span className="ml-1 text-[9px] text-amber-400 light:text-amber-700">({opt.hint})</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 战斗攻击路径与粒子冲击特效 */}
          <div className="flex items-center justify-between gap-3 px-2.5 py-2 bg-[#111519] border border-[#28313b] light:bg-white light:border-[#dbe3ed]">
            <div>
              <div className="font-bold text-slate-200 light:text-slate-800">战斗攻击路径与冲击特效</div>
              <div className="text-[11px] text-slate-400 light:text-slate-600">
                攻击轨迹、准星锁定与部署光效
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.combatVfxEnabled}
              onClick={() => {
                updateAppSettings({ combatVfxEnabled: !settings.combatVfxEnabled });
                playTacticalSfx('click');
              }}
              className={`shrink-0 px-3 py-1.5 border font-mono font-bold text-[11px] cursor-pointer transition-colors ${
                settings.combatVfxEnabled
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200 light:bg-sky-100 light:border-sky-600 light:text-sky-800'
                  : 'bg-[#1a1f26] border-[#3a4552] text-slate-400 light:bg-slate-100 light:border-slate-300 light:text-slate-500'
              }`}
            >
              {settings.combatVfxEnabled ? '已开启' : '已关闭'}
            </button>
          </div>

          {/* 终端扫描线与网格装饰 */}
          <div className="flex items-center justify-between gap-3 px-2.5 py-2 bg-[#111519] border border-[#28313b] light:bg-white light:border-[#dbe3ed]">
            <div>
              <div className="font-bold text-slate-200 light:text-slate-800">PRTS 终端扫描线与网格光效</div>
              <div className="text-[11px] text-slate-400 light:text-slate-600">
                界面扫描线与战术网格背景
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.scanlineFxEnabled}
              onClick={() => {
                updateAppSettings({ scanlineFxEnabled: !settings.scanlineFxEnabled });
                playTacticalSfx('click');
              }}
              className={`shrink-0 px-3 py-1.5 border font-mono font-bold text-[11px] cursor-pointer transition-colors ${
                settings.scanlineFxEnabled
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200 light:bg-sky-100 light:border-sky-600 light:text-sky-800'
                  : 'bg-[#1a1f26] border-[#3a4552] text-slate-400 light:bg-slate-100 light:border-slate-300 light:text-slate-500'
              }`}
            >
              {settings.scanlineFxEnabled ? '已开启' : '已关闭'}
            </button>
          </div>
        </section>

        {/* 3. 当前登录账户操作 */}
        {activeUsername && onLogout && (
          <section className="flex items-center justify-between gap-3 border border-[#323d48] bg-[#161b20]/76 light:border-[#cbd5e1] light:bg-[#f8fafc]/78 p-3.5">
            <div>
              <div className="text-[10px] font-mono text-slate-400 light:text-slate-500">当前接入博士</div>
              <div className="text-xs font-bold text-white light:text-slate-900">{activeUsername}</div>
            </div>
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                playTacticalSfx('alert');
                onClose();
                onLogout();
              }}
            >
              退出登录并返回登录界面
            </Button>
          </section>
        )}
      </div>
    </Modal>
  );
}
