import React, { useEffect, useMemo, useState } from 'react';
import type { LocalGameSetup, LocalGameSnapshot } from '../client/localGameController';
import { PLAYER_LABEL } from '../client/gameData';
import { Panel } from '../components/ui/Panel';
import { Button } from '../components/ui/Button';
import { OrundumIcon } from '../components/ui/OrundumIcon';
import { ScenicBackdrop } from '../components/ui/ScenicBackdrop';
import { OperatorPortrait } from '../components/cards/OperatorPortrait';
import { LogView } from '../components/battle/LogView';
import { computeSettlementSummary } from '../components/battle/settlementStats';
import type { BattleMissionReport } from '../components/battle/battleMissions';
import { MissionPanel } from '../components/battle/MissionPanel';
import { playTacticalSfx } from '../audio/bgmPlayer';
import { playCombatSfx } from '../audio/combatSfx';
import { useAppSettings } from '../data/app-settings';
import settlementOperationKeyart from '../assets/images/settlement_operation_keyart_1795044171854.jpg';

import type { PlayerId } from '../game/types';

interface SettlementViewProps {
  readonly snapshot: LocalGameSnapshot;
  readonly setup: LocalGameSetup;
  readonly humanPlayer?: PlayerId | null;
  readonly modeLabel?: string;
  readonly outcome?: 'victory' | 'defeat' | 'draw';
  readonly reward?: { readonly originite: number; readonly accountName: string } | null;
  readonly missionReport?: BattleMissionReport;
  readonly missionBonus?: number;
  readonly onRestart: () => void;
  readonly onExit: () => void;
}

type SettlementTab = 'overview' | 'log';

interface ComparisonRowProps {
  readonly label: string;
  readonly leftValue: number;
  readonly rightValue: number;
  readonly unit?: string;
}

function ComparisonRow({ label, leftValue, rightValue, unit = '' }: ComparisonRowProps) {
  const total = Math.max(1, leftValue + rightValue);
  const leftPct = Math.round((leftValue / total) * 100);
  const rightPct = 100 - leftPct;

  return (
    <div className="space-y-1">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-xs font-mono tabular-nums">
        <span className="text-left font-bold text-sky-300 light:text-sky-700">
          {leftValue}
          {unit}
        </span>
        <span className="text-[11px] font-sans text-slate-400 light:text-slate-600">{label}</span>
        <span className="text-right font-bold text-rose-300 light:text-rose-700">
          {rightValue}
          {unit}
        </span>
      </div>
      <div className="h-1.5 w-full bg-[#0d1117] border border-[#25303d] light:bg-slate-200 light:border-slate-300 flex overflow-hidden" aria-hidden="true">
        <div
          className="h-full bg-gradient-to-r from-sky-600 to-cyan-400 transition-[width] duration-300"
          style={{ width: `${leftValue === 0 && rightValue === 0 ? 50 : leftPct}%`, opacity: leftValue === 0 && rightValue === 0 ? 0.2 : 1 }}
        />
        <div
          className="h-full bg-gradient-to-l from-rose-600 to-rose-400 transition-[width] duration-300"
          style={{ width: `${leftValue === 0 && rightValue === 0 ? 50 : rightPct}%`, opacity: leftValue === 0 && rightValue === 0 ? 0.2 : 1 }}
        />
      </div>
    </div>
  );
}

export function SettlementView({
  snapshot,
  setup,
  humanPlayer = null,
  modeLabel,
  outcome,
  reward,
  missionReport,
  missionBonus,
  onRestart,
  onExit,
}: SettlementViewProps) {
  const state = snapshot.state;
  const { uiTheme } = useAppSettings();
  const isLight = uiTheme === 'light';
  const [activeTab, setActiveTab] = useState<SettlementTab>('overview');
  const isPlayerPerspective = humanPlayer !== null;
  const leftId: PlayerId = humanPlayer ?? 'player_a';
  const rightId: PlayerId = leftId === 'player_a' ? 'player_b' : 'player_a';

  const resolvedOutcome: 'victory' | 'defeat' | 'draw' =
    outcome ??
    (state.winner === 'draw'
      ? 'draw'
      : isPlayerPerspective
        ? state.winner === humanPlayer
          ? 'victory'
          : 'defeat'
        : state.winner === 'player_a' || state.winner === 'player_b'
          ? 'victory'
          : 'draw');

  const summary = useMemo(() => computeSettlementSummary(snapshot), [snapshot]);
  const leftSide = summary.sides[leftId];
  const rightSide = summary.sides[rightId];
  const mvp = summary.mvp;

  const isVictory = resolvedOutcome === 'victory';
  const isDefeat = resolvedOutcome === 'defeat';
  const isDraw = resolvedOutcome === 'draw';

  const outcomeEn = isDraw ? 'TACTICAL DRAW' : isDefeat ? 'TACTICAL RETREAT' : 'MISSION ACCOMPLISHED';
  const headlineText = isDraw
    ? '战术平局 · 双方均势收官'
    : isPlayerPerspective
      ? isVictory
        ? '己方作战胜利'
        : '防线突破 · 作战撤退'
      : state.winner && state.winner !== 'draw'
        ? `${PLAYER_LABEL[state.winner]} 作战胜利`
        : isDefeat
          ? '防线突破 · 作战撤退'
          : '作战胜利';

  const accentBorderClass = isVictory
    ? 'border-t-amber-400/90'
    : isDefeat
      ? 'border-t-rose-500/90'
      : 'border-t-cyan-400/90';

  const outcomeTextClass = isVictory
    ? 'text-amber-300 light:text-amber-700'
    : isDefeat
      ? 'text-rose-300 light:text-rose-700'
      : 'text-cyan-300 light:text-sky-700';

  useEffect(() => {
    playCombatSfx(isVictory ? 'victory' : 'defeat_match', 90);
  }, [isVictory]);

  const hpPctLeft = Math.max(0, Math.min(100, (leftSide.baseHp / 20) * 100));
  const hpPctRight = Math.max(0, Math.min(100, (rightSide.baseHp / 20) * 100));
  const leftLabel = isPlayerPerspective ? '己方' : PLAYER_LABEL[leftId];
  const rightLabel = isPlayerPerspective ? '敌方' : PLAYER_LABEL[rightId];

  return (
    <div className="relative min-h-screen w-full bg-[#11151b] text-[#e8e9e6] light:bg-[#eef2f6] light:text-slate-900 flex flex-col items-center justify-center p-3 sm:p-6 select-none overflow-hidden">
      {/* 官方指挥中枢全幅背景 */}
      <ScenicBackdrop
        scene="rhodes-command"
        fixed
        fullBleed
        opacityClassName="opacity-[0.82]"
        baseColor="#11151b"
        tint="radial-gradient(circle at 76% 24%, rgba(56,189,248,0.14) 0%, transparent 58%)"
      />

      <Panel
        variant="raised"
        cornerCut="lg"
        scanlines
        grid
        className={`relative z-10 w-full max-w-3xl border !border-[#4a5d6e]/80 !bg-[#0a121b]/38 light:!border-[#c5d0dd]/85 light:!bg-white/42 backdrop-blur-[12px] border-t-2 ${accentBorderClass} shadow-[0_24px_64px_rgba(0,0,0,0.72)] light:shadow-[0_18px_48px_rgba(15,23,42,0.12)] flex flex-col overflow-hidden`}
      >
        {/* Terminal Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 bg-[#0c141e]/46 border-b border-[#2e3b4a]/75 light:bg-white/48 light:border-slate-200/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="./assets/arknights/logos/prts_diamond.png"
              alt="PRTS"
              referrerPolicy="no-referrer"
              className="w-5 h-5 object-contain opacity-90 light:invert light:opacity-80 shrink-0"
            />
            <h2 className="text-sm sm:text-base font-black tracking-widest text-slate-100 light:text-slate-900 uppercase m-0 leading-tight truncate">
              作战推演报告 · MISSION SETTLEMENT
            </h2>
          </div>
          {modeLabel && (
            <span className="text-[11px] font-mono text-slate-400 light:text-slate-600 truncate">
              {modeLabel}
            </span>
          )}
        </div>

        {/* Hero Result Banner with Atmospheric Key Art & Base Scoreboard */}
        <div className="relative px-4 sm:px-7 py-6 sm:py-8 bg-[#0b131d]/40 border-b border-[#2a3848]/75 light:bg-white/42 light:border-slate-200/80 overflow-hidden">
          <img
            src={settlementOperationKeyart}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-42 light:opacity-24"
            style={{
              maskImage:
                'linear-gradient(96deg, rgba(0,0,0,0.08) 6%, rgba(0,0,0,0.48) 45%, rgba(0,0,0,0.95) 82%, rgba(0,0,0,1) 100%)',
              WebkitMaskImage:
                'linear-gradient(96deg, rgba(0,0,0,0.08) 6%, rgba(0,0,0,0.48) 45%, rgba(0,0,0,0.95) 82%, rgba(0,0,0,1) 100%)',
            }}
          />
          <img
            src="./assets/arknights/logos/rhodes_island_dark.png"
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none select-none absolute right-4 top-1/2 -translate-y-1/2 w-40 h-40 object-contain opacity-[0.14] light:opacity-[0.06]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: isLight
                ? isVictory
                  ? 'radial-gradient(circle at 30% 45%, rgba(217,119,6,0.10) 0%, rgba(248,250,252,0.52) 55%, rgba(255,255,255,0.62) 100%)'
                  : isDefeat
                    ? 'radial-gradient(circle at 30% 45%, rgba(225,29,72,0.10) 0%, rgba(248,250,252,0.54) 55%, rgba(255,255,255,0.64) 100%)'
                    : 'radial-gradient(circle at 30% 45%, rgba(2,132,199,0.10) 0%, rgba(248,250,252,0.54) 55%, rgba(255,255,255,0.64) 100%)'
                : isVictory
                  ? 'radial-gradient(circle at 30% 45%, rgba(229,165,43,0.14) 0%, rgba(12,18,26,0.46) 55%, rgba(10,15,22,0.60) 100%)'
                  : isDefeat
                    ? 'radial-gradient(circle at 30% 45%, rgba(244,63,94,0.16) 0%, rgba(12,18,26,0.48) 55%, rgba(10,15,22,0.62) 100%)'
                    : 'radial-gradient(circle at 30% 45%, rgba(56,189,248,0.14) 0%, rgba(12,18,26,0.46) 55%, rgba(10,15,22,0.60) 100%)',
            }}
          />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className={`text-[11px] font-mono font-bold tracking-[0.22em] uppercase ${outcomeTextClass}`}>
                {outcomeEn}
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-white light:text-slate-900 tracking-wide m-0 drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)] light:drop-shadow-none">
                {headlineText}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 light:text-slate-600 font-mono tabular-nums pt-0.5">
                <span>推演回合 {state.turn_number}</span>
                <span aria-hidden="true">·</span>
                <span>战斗事件 {summary.totalEvents} 条</span>
                <span aria-hidden="true">·</span>
                <span>总伤害 {leftSide.damageDealt + rightSide.damageDealt}</span>
              </div>
            </div>

            {/* Base HP Duel Scoreline */}
            <div className="holo-frame shrink-0 px-3.5 py-2.5 bg-[#0b121b]/54 border border-[#323e4d]/80 light:bg-white/62 light:border-slate-300/85 backdrop-blur-[10px] flex items-center gap-4 font-mono tabular-nums">
              <div className="text-center">
                <div className="text-[10px] text-sky-400 light:text-sky-700 font-bold">{`${leftLabel} 基地`}</div>
                <div className="text-xl font-black text-white light:text-slate-900 leading-tight">
                  {leftSide.baseHp}
                  <span className="text-[11px] font-normal text-slate-500">/20</span>
                </div>
              </div>
              <span className="text-xs font-black text-slate-500">VS</span>
              <div className="text-center">
                <div className="text-[10px] text-rose-400 light:text-rose-700 font-bold">{`${rightLabel} 基地`}</div>
                <div className="text-xl font-black text-white light:text-slate-900 leading-tight">
                  {rightSide.baseHp}
                  <span className="text-[11px] font-normal text-slate-500">/20</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Orundum Reward Banner */}
        {(reward || (missionBonus ?? 0) > 0) && (
          <div className="px-4 sm:px-6 py-2.5 bg-[#0e1620]/46 border-b border-[#3a3b2e]/75 light:bg-amber-50/52 light:border-amber-200/80 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span className="inline-flex items-center gap-2 text-amber-300 light:text-amber-700 font-bold">
              <OrundumIcon size="md" />
              <span className="text-sm tabular-nums">
                {reward ? `战果补给 · 合成玉 +${reward.originite}` : '演习任务补给'}
                {(missionBonus ?? 0) > 0 ? ` · 任务额外 +${missionBonus}` : ''}
              </span>
            </span>
            <span className="text-slate-300 light:text-slate-600 text-[11px]">
              {reward ? `已记入 ${reward.accountName}` : '已记入当前账户'}
            </span>
          </div>
        )}

        {/* Segmented Tab Control */}
        <div className="px-4 sm:px-6 pt-3.5 pb-2 bg-[#0c141d]/42 light:bg-white/44 flex flex-wrap items-center justify-between gap-2 border-b border-[#2a3746]/75 light:border-slate-200/80">
          <div role="tablist" aria-label="战后报告视图" className="inline-flex items-center gap-1 p-1 bg-[#0a111a]/60 border border-[#2a3848]/75 light:bg-slate-200/55 light:border-slate-300/80">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'overview'}
              onClick={() => {
                playTacticalSfx('click');
                setActiveTab('overview');
              }}
              className={`px-3 py-1.5 text-xs font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'overview'
                  ? 'bg-[#e5a52b] text-[#11151b] light:bg-amber-600 light:text-white'
                  : 'text-slate-300 hover:text-white light:text-slate-600 light:hover:text-slate-900'
              }`}
            >
              战果总览
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'log'}
              onClick={() => {
                playTacticalSfx('click');
                setActiveTab('log');
              }}
              className={`px-3 py-1.5 text-xs font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                activeTab === 'log'
                  ? 'bg-sky-500 text-slate-950 light:bg-sky-600 light:text-white'
                  : 'text-slate-300 hover:text-white light:text-slate-600 light:hover:text-slate-900'
              }`}
            >
              战斗记录 ({summary.totalEvents})
            </button>
          </div>
          <span className="text-[11px] font-mono text-slate-400 light:text-slate-500 tabular-nums">
            种子 {setup.seed}
          </span>
        </div>

        {/* Main Tab Content */}
        {activeTab === 'overview' ? (
          <div className="p-4 sm:p-6 bg-transparent space-y-5">
            {/* MVP Operator Spotlight */}
            {mvp ? (
              <div
                data-testid="settlement-mvp-card"
                className="holo-frame relative p-3.5 sm:p-4 bg-[#0d1520]/48 border border-[#304256]/75 light:bg-white/52 light:border-slate-200/80 backdrop-blur-[8px] flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 overflow-hidden"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-amber-400/75 via-cyan-300/60 to-transparent light:from-amber-500 light:via-sky-500"
                />
                <div className="flex items-center gap-3 min-w-0">
                  <OperatorPortrait
                    cardId={mvp.cardId}
                    variant="avatar"
                    className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 border border-amber-400/60 bg-[#0b0e13] light:border-amber-500/70 light:bg-white"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 text-[10px] font-mono text-amber-300 light:text-amber-700 font-bold tracking-wider uppercase">
                      <span>全场关键干员 · MVP</span>
                      <span aria-hidden="true">·</span>
                      <span className={mvp.ownerId === leftId ? 'text-sky-300 light:text-sky-700' : 'text-rose-300 light:text-rose-700'}>
                        {isPlayerPerspective ? (mvp.ownerId === leftId ? '己方' : '敌方') : PLAYER_LABEL[mvp.ownerId]}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-base sm:text-lg font-black text-white light:text-slate-900 truncate">
                        {mvp.cardNameZh}
                      </span>
                      <span className="text-xs font-mono text-amber-400 light:text-amber-600 shrink-0">
                        {'★'.repeat(mvp.rarity)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 sm:gap-3 text-center font-mono tabular-nums pt-2 sm:pt-0 border-t sm:border-t-0 border-[#232d38] light:border-slate-200 shrink-0">
                  <div>
                    <div className="text-[10px] text-slate-400 light:text-slate-500">总输出</div>
                    <div className="text-sm font-black text-rose-300 light:text-rose-700">{mvp.damageDealt}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 light:text-slate-500">击倒</div>
                    <div className="text-sm font-black text-amber-300 light:text-amber-700">{mvp.kills}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 light:text-slate-500">治疗</div>
                    <div className="text-sm font-black text-emerald-300 light:text-emerald-700">{mvp.healingDone}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 light:text-slate-500">技能</div>
                    <div className="text-sm font-black text-cyan-300 light:text-sky-700">{mvp.skillsActivated}</div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="px-4 py-3 bg-[#0d1520]/48 border border-[#2b394a]/75 light:bg-white/52 light:border-slate-200/80 backdrop-blur-[8px] text-xs font-mono text-slate-400 light:text-slate-500 text-center">
                本局未发生交锋
              </div>
            )}

            {/* Dynamic Exercise Missions Summary */}
            {missionReport && (
              <MissionPanel
                report={missionReport}
                isMatchFinished
                variant="embedded"
                claimedAmount={missionBonus ?? null}
              />
            )}

            {/* Faction Decks & Base Integrity */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs font-mono tabular-nums">
              <div className="p-3.5 bg-[#0d1520]/48 border border-[#2d4054]/75 light:bg-white/52 light:border-sky-200/85 backdrop-blur-[8px] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sky-300 light:text-sky-700 font-black">{`${leftLabel}编队`}</span>
                  <span className="text-slate-200 light:text-slate-900 font-bold">{`${leftSide.baseHp} / 20 HP`}</span>
                </div>
                <div className="h-1.5 w-full bg-[#090d12] border border-[#233040] light:bg-slate-200 light:border-slate-300 overflow-hidden" aria-hidden="true">
                  <div className="h-full bg-sky-400 light:bg-sky-600 transition-[width] duration-300" style={{ width: `${hpPctLeft}%` }} />
                </div>
                <div className="text-[11px] text-slate-300 light:text-slate-700 truncate font-sans">
                  {setup.decks[leftId].deck_name_zh}
                </div>
                <div className="text-[10px] text-slate-400 light:text-slate-500 flex flex-wrap items-center gap-1.5">
                  <span>回合 {leftSide.turnsTaken}</span>
                  <span aria-hidden="true">·</span>
                  <span>手牌 {leftSide.handCount}</span>
                  <span aria-hidden="true">·</span>
                  <span>牌库 {leftSide.deckCount}</span>
                  <span aria-hidden="true">·</span>
                  <span>护盾抵伤 {leftSide.shieldAbsorbed}</span>
                </div>
              </div>

              <div className="p-3.5 bg-[#0d1520]/48 border border-[#46313b]/75 light:bg-white/52 light:border-rose-200/85 backdrop-blur-[8px] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-rose-300 light:text-rose-700 font-black">{`${rightLabel}编队`}</span>
                  <span className="text-slate-200 light:text-slate-900 font-bold">{`${rightSide.baseHp} / 20 HP`}</span>
                </div>
                <div className="h-1.5 w-full bg-[#090d12] border border-[#3a2530] light:bg-slate-200 light:border-slate-300 overflow-hidden" aria-hidden="true">
                  <div className="h-full bg-rose-400 light:bg-rose-600 transition-[width] duration-300" style={{ width: `${hpPctRight}%` }} />
                </div>
                <div className="text-[11px] text-slate-300 light:text-slate-700 truncate font-sans">
                  {setup.decks[rightId].deck_name_zh}
                </div>
                <div className="text-[10px] text-slate-400 light:text-slate-500 flex flex-wrap items-center gap-1.5">
                  <span>回合 {rightSide.turnsTaken}</span>
                  <span aria-hidden="true">·</span>
                  <span>手牌 {rightSide.handCount}</span>
                  <span aria-hidden="true">·</span>
                  <span>牌库 {rightSide.deckCount}</span>
                  <span aria-hidden="true">·</span>
                  <span>护盾抵伤 {rightSide.shieldAbsorbed}</span>
                </div>
              </div>
            </div>

            {/* Proportional Tactical Metrics Comparison */}
            <div className="p-4 bg-[#0d1520]/48 border border-[#2b394a]/75 light:bg-white/52 light:border-slate-200/80 backdrop-blur-[8px] space-y-3">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 light:text-slate-500 pb-1 border-b border-[#202934] light:border-slate-200">
                <span className="text-sky-300 light:text-sky-700 font-bold">{leftLabel}</span>
                <span className="tracking-wider text-slate-300 light:text-slate-700 font-bold">战术统计对比</span>
                <span className="text-rose-300 light:text-rose-700 font-bold">{rightLabel}</span>
              </div>
              <ComparisonRow label="总输出伤害" leftValue={leftSide.damageDealt} rightValue={rightSide.damageDealt} />
              <ComparisonRow label="基地直击伤害" leftValue={leftSide.baseDamageDealt} rightValue={rightSide.baseDamageDealt} />
              <ComparisonRow label="击倒干员数" leftValue={leftSide.kills} rightValue={rightSide.kills} />
              <ComparisonRow label="部署干员次数" leftValue={leftSide.deployments} rightValue={rightSide.deployments} />
              <ComparisonRow label="技能与治疗量" leftValue={leftSide.skillsActivated + leftSide.healingDone} rightValue={rightSide.skillsActivated + rightSide.healingDone} />
            </div>
          </div>
        ) : (
          <div className="p-4 sm:p-5 bg-transparent h-[340px] sm:h-[380px]">
            <LogView history={snapshot.logHistory} state={state} viewerPlayer={humanPlayer} />
          </div>
        )}

        {/* Actions Footer */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#0a121a]/46 border-t border-[#2d3a48]/75 light:bg-white/48 light:border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="ghost"
            size="md"
            onClick={() => {
              playTacticalSfx('click');
              onExit();
            }}
            className="min-h-[44px] whitespace-nowrap"
          >
            ◀ 返回主菜单
          </Button>
          <Button
            variant="primary"
            size="md"
            cornerCut
            onClick={() => {
              playTacticalSfx('confirm');
              onRestart();
            }}
            className="min-h-[44px] font-bold px-6 whitespace-nowrap"
          >
            再来一局（新种子） ▶
          </Button>
        </div>
      </Panel>
    </div>
  );
}
