import { areAdjacentLanes, normalizeLaneId, slotCountForRow, sortedLanes } from '../game/board';
import { resolveCombat } from '../game/combat';
import { advancePhase, reduceGameAction, SECOND_PLAYER_ASSAULT_CARD_ID } from '../game/engine';
import { enumerateLegalActions } from '../game/legal-actions';
import { getEntityKind, getEntityStats, hasStatus, isFacilityDisabled } from '../game/range';
import type {
  CardDefinition,
  CardId,
  CardInstance,
  CardInstanceId,
  Cost,
  GameAction,
  GameState,
  LaneId,
  PlayerId,
  Position,
} from '../game/types';

/**
 * 本地机器人（V1.1 自适应棋盘决策系统）。
 *
 * 难度分级：
 * - easy（简单模式）：单步静态启发式评分（保留原版基础 AI 逻辑）。
 * - normal（普通模式）：费用统筹、连携出牌推演、零信息泄露战斗前瞻与精确斩杀/保命评估。
 *
 * 信息边界：
 * - 动作候选只来自 enumerateLegalActions；
 * - 适配任意 1–5 路、每排 0–3 格的 BoardProfile；
 * - 不读取对手手牌内容、牌库顺序或 random_state（前瞻模拟前强制脱敏掩码）。
 */

const OTHER_PLAYER: Readonly<Record<PlayerId, PlayerId>> = { player_a: 'player_b', player_b: 'player_a' };

export type BotDifficulty = 'easy' | 'normal';

export const BOT_DIFFICULTY_META: Readonly<
  Record<
    BotDifficulty,
    {
      readonly code: string;
      readonly labelZh: string;
      readonly shortLabelZh: string;
      readonly descriptionZh: string;
    }
  >
> = {
  easy: {
    code: 'AI.EASY',
    labelZh: '简单模式',
    shortLabelZh: '简单',
    descriptionZh: '沿用基础启发式规则判断：单步出牌部署，适合新手熟悉规则与卡组节奏。',
  },
  normal: {
    code: 'AI.NORMAL',
    labelZh: '普通模式',
    shortLabelZh: '普通',
    descriptionZh: '结合回合费用规划、前后排护卫协同、实时战斗模拟推演与精确斩杀/撤离预判。',
  },
};

export interface BotWatchdogOptions {
  readonly maxScoredActions?: number;
  readonly maxDecisionsPerMatch?: number;
  readonly maxMsPerDecision?: number;
}

export interface BotOptions {
  readonly player: PlayerId;
  readonly difficulty?: BotDifficulty;
  readonly rng?: () => number;
  readonly log?: (message: string) => void;
  readonly watchdog?: BotWatchdogOptions;
}

export interface BotTelemetry {
  readonly decisions: number;
  readonly watchdogStops: number;
  readonly repetitionStops: number;
  readonly fallbacks: number;
}

const DEFAULT_WATCHDOG: Required<BotWatchdogOptions> = {
  maxScoredActions: 800,
  maxDecisionsPerMatch: 3000,
  maxMsPerDecision: 50,
};

interface ScoredAction {
  readonly action: GameAction;
  readonly score: number;
}

const SIM_UNKNOWN_CARD_ID = '__BOT_SIM_UNKNOWN_CARD__' as CardId;
const SIM_UNKNOWN_CARD_DEF: CardDefinition = {
  card_id: SIM_UNKNOWN_CARD_ID,
  card_name_zh: '未知卡牌',
  card_type: 'tactic',
  rarity: 1,
  cost: 99 as Cost,
  effect_trigger: 'none',
  effect_json: { trigger: 'none', actions: [] },
};

function boardEntities(state: GameState) {
  return Object.values(state.card_instances).filter((instance) => instance.zone === 'board' && instance.operator_combat);
}

function isDisabledControl(instance: ReturnType<typeof boardEntities>[number]): boolean {
  return hasStatus(instance, 'stun') || hasStatus(instance, 'freeze');
}

function getHitMultiplier(definition?: CardDefinition): number {
  if (definition?.attack_profile?.pattern === 'multi_hit') {
    return Math.max(2, Number(definition.attack_profile.hit_count ?? 2));
  }
  return 1;
}

function definitionWorth(definition?: CardDefinition): number {
  if (!definition) return 2;
  const hitMultiplier = getHitMultiplier(definition);
  let worth = (definition.hp ?? 0) * 0.7 + (definition.atk ?? 0) * hitMultiplier * 1.25;
  if (definition.floating) worth += 0.8;
  if (definition.taunt_scope === 'all_lanes') worth += 1.2;
  else if (definition.taunt_scope === 'same_lane') worth += 0.9;
  if ((definition.skill_effects?.length ?? 0) > 0) worth += 0.6;
  return worth;
}

function unitEffectiveThreat(state: GameState, unit: CardInstance): number {
  if (isDisabledControl(unit) || getEntityKind(state, unit) === 'facility') return 0;
  const def = state.card_definitions[unit.card_id];
  const hitMultiplier = getHitMultiplier(def);
  const atk = Math.max(0, getEntityStats(state, unit).atk);
  let total = atk * hitMultiplier;
  if (def?.attack_profile?.pattern === 'multi_target') {
    const limit = def.attack_profile.target_limit === 'all' ? 2.2 : Math.min(2, Number(def.attack_profile.target_limit ?? 2));
    total = Math.max(total, atk * limit * 0.85);
  }
  if (def?.attack_profile?.splash_damage) {
    total += Number(def.attack_profile.splash_damage) * 0.6;
  }
  if (def?.attack_profile?.jump_count && def.attack_profile.jump_damage) {
    total += Number(def.attack_profile.jump_damage) * Math.min(2, Number(def.attack_profile.jump_count)) * 0.5;
  }
  return total;
}

function laneThreat(state: GameState, defender: PlayerId, lane: LaneId): number {
  const attacker = OTHER_PLAYER[defender];
  const targetLane = normalizeLaneId(state.board_profile, lane);
  let threat = 0;
  for (const unit of boardEntities(state)) {
    if (unit.controller_id !== attacker || !unit.lane) continue;
    if (normalizeLaneId(state.board_profile, unit.lane) !== targetLane) continue;
    if (isDisabledControl(unit) || getEntityKind(state, unit) === 'facility') continue;
    const def = state.card_definitions[unit.card_id];
    const hitMultiplier = getHitMultiplier(def);
    threat = Math.max(threat, getEntityStats(state, unit).atk * hitMultiplier);
  }
  return threat;
}

function laneTotalEnemyThreat(state: GameState, defender: PlayerId, lane: LaneId): number {
  const attacker = OTHER_PLAYER[defender];
  const targetLane = normalizeLaneId(state.board_profile, lane);
  let threat = 0;
  for (const unit of boardEntities(state)) {
    if (unit.controller_id !== attacker || !unit.lane) continue;
    if (normalizeLaneId(state.board_profile, unit.lane) !== targetLane) continue;
    threat += unitEffectiveThreat(state, unit);
  }
  return threat;
}

function canAttackThisTurn(unit: CardInstance): boolean {
  if (!unit.operator_combat) return false;
  if (isDisabledControl(unit)) return false;
  if (!unit.operator_lifecycle?.entered_battle_this_owner_turn) return true;
  return Boolean(unit.operator_combat.granted_immediate_attack_this_turn || hasStatus(unit, 'assault'));
}

/** 重复状态检测哈希：只含公开与己方信息。 */
export function stateHashForRepetition(state: GameState, player: PlayerId): string {
  const parts: string[] = [`t${state.turn_number}`, `a${state.active_player_id}`, `b${state.board_profile.profileId}`];
  for (const playerId of ['player_a', 'player_b'] as const) {
    const p = state.players[playerId];
    parts.push(`${playerId}|bp${p.base_points}|c${p.cost}|cap${p.turn_cp_cap}|f${p.fatigue_count}|fc${p.focus_target_id ?? ''}|fac[${p.facility_ids.join(',')}]`);
  }
  parts.push(`hand[${state.players[player].hand.join(',')}]`);
  parts.push(`oppHandN${state.players[OTHER_PLAYER[player]].hand.length}`);
  const units = boardEntities(state)
    .map(
      (unit) =>
        `${unit.card_instance_id}@${unit.board_half}:${unit.lane}:${unit.position}:${unit.slot_index ?? 1}` +
        `|hp${unit.operator_combat?.current_hp}|atk${getEntityStats(state, unit).atk}|sh${unit.operator_combat?.shield}` +
        `|eq${unit.operator_combat?.equipped_package?.card_id ?? ''}` +
        `|st[${unit.operator_combat?.statuses.map((status) => `${status.kind}:${status.remaining_owner_turns}:${status.stacks ?? 1}`).join(',')}]`,
    )
    .sort();
  parts.push(`units[${units.join(';')}]`);
  parts.push(`pend[${state.pending_effect_choices.map((choice) => `${choice.source_instance_id}:${choice.effect}:${choice.amount}`).join(',')}]`);
  return parts.join('#');
}

function describeAction(action: GameAction): string {
  switch (action.type) {
    case 'deploy_operator':
      return `deploy ${action.card_instance_id} → ${action.lane}/${action.position}#${action.slot_index ?? 1}`;
    case 'play_card':
      return `play ${action.card_instance_id}${action.target_instance_id ? ` → ${action.target_instance_id}` : action.target_lane ? ` → ${action.target_lane}` : ''}`;
    case 'withdraw_operator':
      return `withdraw ${action.card_instance_id}`;
    case 'recall_summon':
      return `recall ${action.card_instance_id}`;
    case 'set_focus_target':
      return `focus ${action.target_instance_id ?? 'clear'}`;
    case 'activate_skill':
      return `skill ${action.card_instance_id}${action.target_instance_id ? ` → ${action.target_instance_id}` : ''}`;
    case 'resolve_pending_choice':
      return `resolve ${action.source_instance_id}${action.choice_id ? `:${action.choice_id}` : ''}${action.target_instance_id ? ` → ${action.target_instance_id}` : ''}`;
    case 'end_action_phase':
      return 'end action phase';
    case 'surrender':
      return 'surrender';
  }
}

/**
 * 为普通模式前瞻构造严格脱敏的仿真状态：
 * - 抹除对手手牌内容，仅保留手牌数量；
 * - 抹除双方牌库顺序与卡牌内容，仅保留牌库张数以准确计算疲劳；
 * - 重置 random_state 并清空战斗日志避免无谓开销。
 */
function sanitizeStateForLookahead(state: GameState, botPlayer: PlayerId): GameState {
  const enemyId = OTHER_PLAYER[botPlayer];
  const own = state.players[botPlayer];
  const enemy = state.players[enemyId];
  const simInstances: Record<CardInstanceId, CardInstance> = { ...state.card_instances };

  const maskIds = (ids: readonly CardInstanceId[], owner: PlayerId, zone: 'deck' | 'hand', prefix: string): CardInstanceId[] => {
    return ids.map((_, idx) => {
      const id = `${owner}:SIM:${prefix}:${idx}` as CardInstanceId;
      simInstances[id] = {
        card_instance_id: id,
        card_id: SIM_UNKNOWN_CARD_ID,
        owner_id: owner,
        controller_id: owner,
        board_half: null,
        lane: null,
        position: null,
        slot_index: null,
        zone,
      };
      return id;
    });
  };

  const maskedOwnDeck = maskIds(own.deck, botPlayer, 'deck', 'ODECK');
  const maskedEnemyDeck = maskIds(enemy.deck, enemyId, 'deck', 'EDECK');
  const maskedEnemyHand = maskIds(enemy.hand, enemyId, 'hand', 'EHAND');

  return {
    ...state,
    random_state: 1,
    combat_log: [],
    card_definitions: state.card_definitions[SIM_UNKNOWN_CARD_ID]
      ? state.card_definitions
      : { ...state.card_definitions, [SIM_UNKNOWN_CARD_ID]: SIM_UNKNOWN_CARD_DEF },
    players: {
      ...state.players,
      [botPlayer]: { ...own, deck: maskedOwnDeck },
      [enemyId]: { ...enemy, deck: maskedEnemyDeck, hand: maskedEnemyHand },
    } as GameState['players'],
    card_instances: simInstances,
  };
}

function getEffectiveDeployCost(state: GameState, playerId: PlayerId, definition: CardDefinition): number {
  const discounts = state.players[playerId]?.next_deploy_discounts ?? [];
  let reduction = 0;
  for (const d of discounts) {
    reduction += d.amount;
  }
  return Math.max(0, definition.cost - reduction);
}

function evaluateBoardState(state: GameState, botPlayer: PlayerId): number {
  const enemyId = OTHER_PLAYER[botPlayer];
  if (state.winner === botPlayer) return 100_000 + state.players[botPlayer].base_points * 10;
  if (state.winner === enemyId) return -100_000 - state.players[enemyId].base_points * 10;
  if (state.winner === 'draw') return 0;

  const own = state.players[botPlayer];
  const enemy = state.players[enemyId];
  if (enemy.base_points <= 0) return 100_000 + own.base_points * 10;
  if (own.base_points <= 0) return -100_000 - enemy.base_points * 10;

  // 1. 基地点（低血量时生命价值非线性升高）
  const baseValue = (bp: number) => bp * 2.4 - (bp <= 8 ? (9 - bp) * 1.4 : 0) - (bp <= 4 ? (5 - bp) * 2.5 : 0);
  let score = baseValue(own.base_points) - baseValue(enemy.base_points);

  const entities = boardEntities(state);
  const laneOwnUnits = new Map<LaneId, CardInstance[]>();
  const laneEnemyUnits = new Map<LaneId, CardInstance[]>();
  const laneHasFrontAlly = new Map<LaneId, boolean>();

  for (const lane of state.board_profile.lanes) {
    const cid = normalizeLaneId(state.board_profile, lane.laneId);
    laneOwnUnits.set(cid, []);
    laneEnemyUnits.set(cid, []);
    laneHasFrontAlly.set(cid, false);
  }

  for (const unit of entities) {
    if (!unit.lane) continue;
    const cid = normalizeLaneId(state.board_profile, unit.lane);
    if (unit.controller_id === botPlayer) {
      laneOwnUnits.get(cid)?.push(unit);
      if (unit.position === 'front' && getEntityKind(state, unit) !== 'facility') {
        laneHasFrontAlly.set(cid, true);
      }
    } else {
      laneEnemyUnits.get(cid)?.push(unit);
    }
  }

  // 2. 场上实体价值评估
  for (const unit of entities) {
    const isOwn = unit.controller_id === botPlayer;
    const sign = isOwn ? 1 : -1;
    const def = state.card_definitions[unit.card_id];
    const kind = getEntityKind(state, unit);
    const stats = getEntityStats(state, unit);

    if (kind === 'facility') {
      const disabled = isFacilityDisabled(state, unit);
      const turns = Math.max(1, unit.facility_state?.remaining_turns ?? 2);
      let facVal = disabled ? 0.45 : 3.1 + Math.min(3, turns) * 0.75;
      if (!disabled && unit.card_id === ('DEMO-SUP-V2-002' as CardId) && state.players[unit.controller_id].hand.length < 4) {
        facVal += 1.4;
      }
      if (!disabled && unit.card_id === ('DEMO-SUP-V2-006' as CardId)) {
        facVal += 1.1;
      }
      if (!disabled && unit.card_id === ('DEMO-SUP-V2-005' as CardId)) {
        facVal += 0.8;
      }
      score += sign * facVal;
      continue;
    }

    const hitMult = getHitMultiplier(def);
    let atkPower = Math.max(0, stats.atk) * hitMult;
    if (def?.attack_profile?.pattern === 'multi_target') {
      const limit = def.attack_profile.target_limit === 'all' ? 2.2 : Math.min(2, Number(def.attack_profile.target_limit ?? 2));
      atkPower = Math.max(atkPower, Math.max(0, stats.atk) * limit * 0.85);
    }
    if (def?.damage_type === 'arts') atkPower *= 1.12;

    let unitScore = atkPower * 1.55 + stats.currentHp * 1.15 + stats.shield * 0.9;
    if (hasStatus(unit, 'cover')) unitScore += 1.35;
    if (hasStatus(unit, 'fragile')) unitScore -= 1.25;
    if (hasStatus(unit, 'stun') || hasStatus(unit, 'freeze')) unitScore -= Math.max(1.2, atkPower * 0.9);
    if (hasStatus(unit, 'suppressed')) unitScore -= 0.75;
    if (hasStatus(unit, 'chilled') || hasStatus(unit, 'slow')) unitScore -= 0.7;
    if (unit.operator_combat?.equipped_package) unitScore += 1.55;
    if (def?.taunt_scope === 'all_lanes') unitScore += 1.2;
    else if (def?.taunt_scope === 'same_lane') unitScore += 0.8;
    if (def?.floating) unitScore += 0.7;
    if ((def?.skill_effects?.length ?? 0) > 0) unitScore += 0.45;
    const maxSp = def?.max_sp ?? 5;
    const currentSp = unit.operator_combat?.current_sp ?? 0;
    if (maxSp > 0 && currentSp > 0) {
      unitScore += (currentSp / maxSp) * 0.9;
    }

    // 站位护卫与存活率评估（针对敌方下回合进攻）
    if (isOwn && unit.lane) {
      const cid = normalizeLaneId(state.board_profile, unit.lane);
      const enemiesHere = laneEnemyUnits.get(cid) ?? [];
      if (unit.position === 'back' && laneHasFrontAlly.get(cid)) {
        unitScore += enemiesHere.length > 0 ? 1.1 : 0.15;
      }
      if (unit.position === 'front' && (laneOwnUnits.get(cid)?.some((u) => u.position === 'back' && getEntityKind(state, u) !== 'facility') ?? false)) {
        unitScore += enemiesHere.length > 0 ? 0.85 : 0.1;
      }
      let incomingLaneAtk = 0;
      const screenedByFront = unit.position === 'back' && Boolean(laneHasFrontAlly.get(cid));
      for (const e of enemiesHere) {
        if (screenedByFront) {
          const eDef = state.card_definitions[e.card_id];
          const canReachBack =
            Boolean(eDef?.attack_profile?.ignore_front_interception) ||
            Boolean(eDef?.attack_profile?.can_target_back);
          if (!canReachBack) continue;
        }
        incomingLaneAtk += unitEffectiveThreat(state, e);
      }
      const effectiveHp = stats.currentHp + stats.shield + (hasStatus(unit, 'cover') ? 1.5 : 0);
      if (incomingLaneAtk > 0 && effectiveHp <= incomingLaneAtk) {
        // 下回合无换代阵亡：自身站场价值近乎归零，仅保留吸收单次直伤的残值，促使 AI 用治疗/护盾/撤离保命
        unitScore = 0.25;
      }
    }

    score += sign * unitScore;
  }

  // 分路控制广度加分：仅计算可存活单位控制的路线，鼓励多路铺开占线
  let occupiedOwnLanes = 0;
  for (const lane of state.board_profile.lanes) {
    const cid = normalizeLaneId(state.board_profile, lane.laneId);
    const hasFront = Boolean(laneHasFrontAlly.get(cid));
    const enemiesHere = laneEnemyUnits.get(cid) ?? [];
    const ownCombatUnits = (laneOwnUnits.get(cid) ?? []).filter((u) => {
      if (getEntityKind(state, u) === 'facility') return false;
      const screened = u.position === 'back' && hasFront;
      let atkToUnit = 0;
      for (const e of enemiesHere) {
        if (screened) {
          const eDef = state.card_definitions[e.card_id];
          if (!eDef?.attack_profile?.ignore_front_interception && !eDef?.attack_profile?.can_target_back) continue;
        }
        atkToUnit += unitEffectiveThreat(state, e);
      }
      const st = getEntityStats(state, u);
      const effHp = st.currentHp + st.shield + (hasStatus(u, 'cover') ? 1.5 : 0);
      return !(atkToUnit > 0 && effHp <= atkToUnit);
    });
    if (ownCombatUnits.length > 0) occupiedOwnLanes += 1;
  }
  score += occupiedOwnLanes * 0.85;

  // 3. 分路压制与漏怪风险评估
  let expectedIncomingDirectDamage = 0;
  for (const lane of state.board_profile.lanes) {
    const cid = normalizeLaneId(state.board_profile, lane.laneId);
    const ownUnits = (laneOwnUnits.get(cid) ?? []).filter((u) => getEntityKind(state, u) !== 'facility');
    const enemyUnits = (laneEnemyUnits.get(cid) ?? []).filter((u) => getEntityKind(state, u) !== 'facility');

    let enemyAtkSum = 0;
    for (const e of enemyUnits) enemyAtkSum += unitEffectiveThreat(state, e);

    let ownAtkSum = 0;
    for (const o of ownUnits) ownAtkSum += unitEffectiveThreat(state, o);

    if (enemyAtkSum > 0 && ownUnits.length === 0) {
      expectedIncomingDirectDamage += enemyAtkSum;
      score -= enemyAtkSum * (own.base_points <= 8 ? 3.0 : 1.15);
    }
    if (ownAtkSum > 0 && enemyUnits.length === 0) {
      score += ownAtkSum * (enemy.base_points <= 8 ? 2.4 : 1.35);
    }
  }

  if (expectedIncomingDirectDamage >= own.base_points) {
    score -= 450 + (expectedIncomingDirectDamage - own.base_points) * 20;
  }

  // 4. 手牌资源与费用折扣价值
  let ownHandValue = 0;
  for (const id of own.hand) {
    const inst = state.card_instances[id];
    const def = inst ? state.card_definitions[inst.card_id] : undefined;
    const cd = inst?.operator_lifecycle?.redeploy_cd_remaining ?? 0;
    const hasOnDeployBonus = (def?.skill_effects ?? []).some((b) => b.trigger === 'on_deploy') ? 1.25 : 0;
    if (inst?.card_id === SECOND_PLAYER_ASSAULT_CARD_ID) {
      ownHandValue += 1.35;
    } else if (inst?.card_id === SIM_UNKNOWN_CARD_ID) {
      ownHandValue += 2.1;
    } else {
      ownHandValue += 2.0 + Math.min(1.1, (def?.cost ?? 2) * 0.12) + hasOnDeployBonus - cd * 0.1;
    }
  }
  score += ownHandValue;
  score -= enemy.hand.length * 1.65;

  for (const discount of own.next_deploy_discounts) {
    score += discount.amount * 0.65;
  }

  if (own.fatigue_count > enemy.fatigue_count) {
    score -= (own.fatigue_count - enemy.fatigue_count) * 1.8;
  }

  return score;
}

export class BotPlayer {
  readonly player: PlayerId;
  readonly difficulty: BotDifficulty;

  private readonly rng: () => number;
  private readonly log?: (message: string) => void;
  private readonly watchdog: Required<BotWatchdogOptions>;
  private readonly memory = new Map<string, number>();
  private readonly memoryOrder: string[] = [];
  private readonly telemetryInternal = { decisions: 0, watchdogStops: 0, repetitionStops: 0, fallbacks: 0 };

  constructor(options: BotOptions) {
    this.player = options.player;
    this.difficulty = options.difficulty ?? 'normal';
    this.rng = options.rng ?? Math.random;
    this.log = options.log;
    this.watchdog = { ...DEFAULT_WATCHDOG, ...options.watchdog };
  }

  getTelemetry(): BotTelemetry {
    return { ...this.telemetryInternal };
  }

  noteFallback(reason: string): void {
    this.telemetryInternal.fallbacks += 1;
    this.log?.(`[bot:${this.player}:${this.difficulty}] 回退动作（${reason}）。`);
  }

  decide(state: GameState): GameAction {
    this.telemetryInternal.decisions += 1;
    if (this.telemetryInternal.decisions > this.watchdog.maxDecisionsPerMatch) {
      this.telemetryInternal.watchdogStops += 1;
      this.log?.(`[bot:${this.player}:${this.difficulty}] watchdog：本局决策次数超过 ${this.watchdog.maxDecisionsPerMatch}，强制保守动作。`);
      return this.safeFallback(state, 'max-decisions');
    }
    const legal = enumerateLegalActions(state, this.player);
    if (legal.length === 0) throw new Error(`[bot:${this.player}] 决策点没有任何合法动作。`);
    const hash = stateHashForRepetition(state, this.player);
    const seenCount = this.memory.get(hash) ?? 0;
    let candidates = legal;
    let mode: string = this.difficulty;
    if (seenCount >= 2) {
      const advancing = legal.filter(
        (action) =>
          action.type === 'deploy_operator' ||
          action.type === 'play_card' ||
          action.type === 'resolve_pending_choice' ||
          action.type === 'end_action_phase',
      );
      if (advancing.length > 0) {
        candidates = advancing;
        mode = `${this.difficulty}:repetition-guard`;
        this.telemetryInternal.repetitionStops += 1;
        this.log?.(`[bot:${this.player}:${this.difficulty}] 重复状态检测：限制为推进型动作。`);
      }
    }

    const scored =
      this.difficulty === 'easy'
        ? this.scoreAllEasy(state, candidates, Date.now() + this.watchdog.maxMsPerDecision)
        : this.scoreAllNormal(state, candidates, Date.now() + this.watchdog.maxMsPerDecision);

    scored.sort((a, b) => b.score - a.score);
    this.recordHash(hash);
    const best = scored[0];
    if (!best) {
      return this.safeFallback(state, 'empty-scored');
    }
    this.log?.(
      `[bot:${this.player}:${this.difficulty}] turn${state.turn_number} ${mode} → ${describeAction(best.action)} score=${best.score.toFixed(2)} considered=${scored.length}`,
    );
    return best.action;
  }

  private recordHash(hash: string): void {
    this.memory.set(hash, (this.memory.get(hash) ?? 0) + 1);
    this.memoryOrder.push(hash);
    while (this.memoryOrder.length > 32) {
      const oldest = this.memoryOrder.shift() as string;
      const count = (this.memory.get(oldest) ?? 1) - 1;
      if (count <= 0) this.memory.delete(oldest);
      else this.memory.set(oldest, count);
    }
  }

  private safeFallback(state: GameState, reason: string): GameAction {
    this.telemetryInternal.fallbacks += 1;
    const legal = enumerateLegalActions(state, this.player);
    const end = legal.find((action) => action.type === 'end_action_phase');
    if (end) return end;
    const skip = legal.find((action) => action.type === 'resolve_pending_choice');
    if (skip) return skip;
    const first = legal[0];
    this.log?.(`[bot:${this.player}:${this.difficulty}] watchdog(${reason})：使用兜底动作 ${describeAction(first)}。`);
    return first;
  }

  // =========================================================================
  // 简单模式（Easy Mode）：保留原版基础启发式逻辑
  // =========================================================================

  private scoreAllEasy(state: GameState, candidates: readonly GameAction[], deadline: number): ScoredAction[] {
    const out: ScoredAction[] = [];
    let scored = 0;
    for (const action of candidates) {
      if (scored >= this.watchdog.maxScoredActions || (scored > 0 && scored % 64 === 0 && Date.now() > deadline)) {
        this.telemetryInternal.watchdogStops += 1;
        this.log?.(`[bot:${this.player}:easy] watchdog：单次决策预算用尽（已评分 ${scored} 个动作）。`);
        break;
      }
      out.push({ action, score: this.scoreEasyAction(state, action) + this.rng() * 0.05 });
      scored += 1;
    }
    return out;
  }

  private scoreEasyAction(state: GameState, action: GameAction): number {
    switch (action.type) {
      case 'end_action_phase':
        return 0;
      case 'surrender':
        return -9999;
      case 'resolve_pending_choice':
        return this.scoreEasyPendingChoice(state, action);
      case 'deploy_operator':
        return this.scoreEasyDeploy(state, action);
      case 'play_card':
        return this.scoreEasyPlayCard(state, action);
      case 'withdraw_operator':
        return this.scoreEasyNormalWithdrawal(state, action);
      case 'recall_summon':
        return this.scoreEasyRecallSummon(state, action);
      case 'set_focus_target':
        return this.scoreEasyFocusTarget(state, action);
      default:
        return -1;
    }
  }

  private scoreEasyDeploy(state: GameState, action: Extract<GameAction, { type: 'deploy_operator' }>): number {
    const instance = state.card_instances[action.card_instance_id];
    const definition = instance ? state.card_definitions[instance.card_id] : undefined;
    if (!definition) return -1;
    const own = state.players[this.player];
    const enemy = state.players[OTHER_PLAYER[this.player]];
    const lane = normalizeLaneId(state.board_profile, action.lane);
    let score = definitionWorth(definition) - definition.cost * 0.65;

    const allBoard = boardEntities(state);
    const ownUnits = allBoard.filter((u) => u.controller_id === this.player);
    const enemyUnits = allBoard.filter((u) => u.controller_id !== this.player && !isDisabledControl(u));
    const ownInLane = ownUnits.filter((u) => u.lane && normalizeLaneId(state.board_profile, u.lane) === lane).length;
    const enemyInLane = enemyUnits.filter((u) => u.lane && normalizeLaneId(state.board_profile, u.lane) === lane).length;

    if (ownInLane === 0) score += 1.2;
    if (enemyInLane > 0 && ownInLane === 0) score += 1.1;
    if (enemyInLane === 0) score += 1.0;
    if (enemy.base_points <= 8 && enemyInLane === 0) score += 0.9;
    if (own.base_points <= 8 && enemyInLane > 0) score += 0.9;
    if (definition.attack_type === 'ranged' && action.position === 'back') score += 0.35;
    if (definition.attack_type === 'melee' && action.position === 'front') score += 0.35;

    score += Math.min(2.0, definition.cost * 0.25);

    for (const block of definition.skill_effects ?? []) {
      if (block.trigger === 'on_deploy') {
        for (const op of block.effects) {
          if (op.op === 'grant_supply') score += Number(op.amount ?? 1) * 0.65;
          if (op.op === 'grant_shield') score += Number(op.amount ?? 1) * 0.3;
          if (op.op === 'deal_damage' && enemyInLane > 0) score += 0.8;
        }
      }
    }
    return score;
  }

  private scoreEasyPlayCard(state: GameState, action: Extract<GameAction, { type: 'play_card' }>): number {
    const instance = state.card_instances[action.card_instance_id];
    const definition = instance ? state.card_definitions[instance.card_id] : undefined;
    if (!definition) return -1;
    if (definition.card_type === 'support' || definition.card_type === 'facility') {
      return this.scoreEasySupport(state, action, definition);
    }

    const target = action.target_instance_id ? state.card_instances[action.target_instance_id] : undefined;
    const targetDef = target ? state.card_definitions[target.card_id] : undefined;
    const cardId = definition.card_id;

    switch (cardId) {
      case 'DEMO-TAC-V2-005' as CardId:
      case 'DEMO-TAC-V2-007' as CardId:
      case 'DEMO-TAC-V2-008' as CardId:
      case 'DEMO-TAC-V2-017' as CardId:
      case 'DEMO-TAC-V2-018' as CardId:
      case 'DEMO-TAC-V2-016' as CardId: {
        if (!target?.operator_combat || !targetDef) return -1;
        const stats = getEntityStats(state, target);
        const totalHp = stats.currentHp + stats.shield;
        const estDmg = cardId === ('DEMO-TAC-V2-005' as CardId) ? 4 : cardId === ('DEMO-TAC-V2-007' as CardId) ? 3 : cardId === ('DEMO-TAC-V2-017' as CardId) ? 2 : 1.5;
        let score = Math.min(estDmg, totalHp) * 0.75 + stats.atk * 0.15 - definition.cost * 0.55;
        if (estDmg >= totalHp) score += definitionWorth(targetDef) * 0.6;
        return score;
      }
      case 'DEMO-TAC-V2-006' as CardId: {
        const enemies = boardEntities(state).filter((u) => u.controller_id !== this.player && getEntityKind(state, u) === 'operator');
        return enemies.length * 0.9 - definition.cost * 0.55;
      }
      case 'DEMO-TAC-V2-014' as CardId: {
        const lanesSet = new Set((action.target_lanes ?? []).map((l) => normalizeLaneId(state.board_profile, l)));
        const count = boardEntities(state).filter(
          (u) => u.controller_id !== this.player && u.lane && lanesSet.has(normalizeLaneId(state.board_profile, u.lane)),
        ).length;
        return count * 0.7 - definition.cost * 0.55;
      }
      case 'DEMO-TAC-V2-003' as CardId:
      case 'DEMO-TAC-V2-011' as CardId: {
        if (!action.target_lane) return -1;
        const tLane = normalizeLaneId(state.board_profile, action.target_lane);
        const ownCount = boardEntities(state).filter(
          (u) => u.controller_id === this.player && getEntityKind(state, u) !== 'facility' && u.lane && normalizeLaneId(state.board_profile, u.lane) === tLane,
        ).length;
        return ownCount * 1.15 - definition.cost * 0.55;
      }
      case 'DEMO-TAC-V2-009' as CardId: {
        if (!target?.operator_combat) return -1;
        const missing = Math.max(0, getEntityStats(state, target).maxHp - target.operator_combat.current_hp);
        return Math.min(2, missing) * 0.85 - definition.cost * 0.55;
      }
      case 'DEMO-TAC-V2-010' as CardId: {
        if (!target?.operator_combat) return -1;
        return 1.3 + (target.position === 'front' ? 0.4 : 0) - definition.cost * 0.55;
      }
      case 'DEMO-TAC-V2-013' as CardId:
      case 'DEMO-TAC-V2-019' as CardId:
      case 'DEMO-TAC-V2-020' as CardId:
        return target ? 1.4 - definition.cost * 0.55 : -1;
      case 'DEMO-TAC-V2-002' as CardId:
        return state.players[this.player].hand.length >= 2 ? 1.5 : -0.5;
      case 'DEMO-TAC-V2-021' as CardId:
        return 0.9;
      case 'DEMO-TAC-V2-022' as CardId:
      case 'DEMO-TAC-V2-023' as CardId:
      case 'DEMO-TAC-V2-024' as CardId:
        return target ? 1.6 - definition.cost * 0.5 : -1;
      case 'DEMO-TAC-V2-004' as CardId: {
        if (!target?.operator_combat || !target.lane) return -1;
        const dying = laneThreat(state, this.player, target.lane) >= target.operator_combat.current_hp + target.operator_combat.shield;
        return dying ? 1.8 : -1.0;
      }
      case SECOND_PLAYER_ASSAULT_CARD_ID: {
        if (!target?.operator_combat) return -1;
        if (
          !target.operator_lifecycle?.entered_battle_this_owner_turn ||
          target.operator_combat.granted_immediate_attack_this_turn ||
          hasStatus(target, 'assault') ||
          hasStatus(target, 'freeze') ||
          hasStatus(target, 'stun')
        ) {
          return -1.5;
        }
        const stats = getEntityStats(state, target);
        const worth = targetDef ? definitionWorth(targetDef) : stats.atk * 1.2 + stats.currentHp * 0.5;
        return 1.6 + stats.atk * 0.45 + worth * 0.12;
      }
      default:
        return 0.4 - definition.cost * 0.4;
    }
  }

  private scoreEasySupport(state: GameState, action: Extract<GameAction, { type: 'play_card' }>, definition: CardDefinition): number {
    if (definition.card_type === 'facility' || definition.support_subtype === 'facility') {
      const rowBonus = action.target_position === 'back' ? 0.8 : -0.4;
      return 1.8 + rowBonus - definition.cost * 0.55;
    }
    if (definition.card_type === 'support') {
      const target = action.target_instance_id ? state.card_instances[action.target_instance_id] : undefined;
      if (!target?.operator_combat) return -1;
      const hasEquipPenalty = target.operator_combat.equipped_package ? -1.4 : 0.4;
      const frontBonus = target.position === 'front' ? 0.35 : 0.15;
      return 1.2 + hasEquipPenalty + frontBonus - definition.cost * 0.55;
    }
    return -1;
  }

  private scoreEasyNormalWithdrawal(state: GameState, action: Extract<GameAction, { type: 'withdraw_operator' }>): number {
    const target = state.card_instances[action.card_instance_id];
    if (!target?.operator_combat || !target.lane || target.controller_id !== this.player) return -1;
    const targetDefinition = state.card_definitions[target.card_id];
    const dying = laneThreat(state, this.player, target.lane) >= target.operator_combat.current_hp + target.operator_combat.shield;
    if (!dying) return -2.0;
    return definitionWorth(targetDefinition) * 0.45 + 0.1;
  }

  private scoreEasyRecallSummon(state: GameState, action: Extract<GameAction, { type: 'recall_summon' }>): number {
    const summon = state.card_instances[action.card_instance_id];
    if (!summon?.summon_state || !summon.lane) return -2;
    const hasDeathrattle = summon.summon_state.token_id === 'meebo' || summon.summon_state.token_id === 'phantom_shadow';
    if (!hasDeathrattle) return -2.5;
    const canonicalLane = normalizeLaneId(state.board_profile, summon.lane);
    const enemyInLane = boardEntities(state).filter(
      (u) => u.controller_id !== this.player && u.lane && normalizeLaneId(state.board_profile, u.lane) === canonicalLane,
    ).length;
    return enemyInLane >= 2 ? 0.8 : -1.5;
  }

  private scoreEasyFocusTarget(state: GameState, action: Extract<GameAction, { type: 'set_focus_target' }>): number {
    if (!action.target_instance_id) return -0.8;
    if (state.players[this.player].focus_target_id) return -0.9;
    const target = state.card_instances[action.target_instance_id];
    if (!target?.operator_combat) return -1;
    const stats = getEntityStats(state, target);
    const lowHp = stats.currentHp <= 2 ? 0.9 : 0;
    return 0.6 + stats.atk * 0.25 + lowHp;
  }

  private scoreEasyPendingChoice(state: GameState, action: Extract<GameAction, { type: 'resolve_pending_choice' }>): number {
    const pending = state.pending_effect_choices[0];
    if (!pending) return 0.1;
    if (pending.effect === 'choose_summon') {
      return action.choice_id === 'magallan_strike_drone' ? 2.5 : 2.0;
    }
    if (pending.effect === 'choose_discard') {
      const card = action.target_instance_id ? state.card_instances[action.target_instance_id] : undefined;
      const def = card ? state.card_definitions[card.card_id] : undefined;
      return def ? (def.cost >= 5 ? 2.0 : 1.0 - def.cost * 0.1) : 0.5;
    }
    if (!action.target_instance_id) return 0.2;
    const target = state.card_instances[action.target_instance_id];
    if (!target?.operator_combat) return -1;
    return 1.8 + (target.position === 'front' ? 0.4 : 0) + (target.operator_combat.current_hp <= 2 ? 0.3 : 0);
  }

  // =========================================================================
  // 普通模式（Normal Mode）：战术启发式 + 多步行动推演 + 脱敏战斗前瞻
  // =========================================================================

  private scoreAllNormal(state: GameState, candidates: readonly GameAction[], deadline: number): ScoredAction[] {
    if (state.pending_effect_choices.length > 0) {
      return candidates.map((action) => ({
        action,
        score:
          (action.type === 'resolve_pending_choice' ? this.scoreNormalPendingChoice(state, action) : -1) +
          this.rng() * 0.02,
      }));
    }

    // 1. 槽位去重与快速启发式初筛（仅保留每张卡每路每排的 1 个代表格位，极大压缩冗余分支）
    const deduplicated = this.deduplicatePlacementCandidates(candidates);
    const heuristicScored: ScoredAction[] = [];
    for (const action of deduplicated) {
      heuristicScored.push({ action, score: this.scoreNormalHeuristic(state, action) });
    }
    heuristicScored.sort((a, b) => b.score - a.score);

    // 2. 选取待前瞻验证的优质候选（保证包含 end_action_phase、核心部署、关键战术、撤离与集火切换）
    const shortlist = this.buildLookaheadShortlist(state, heuristicScored);
    const lookaheadDeadline = deadline - 4;
    const baseRedacted = sanitizeStateForLookahead(state, this.player);

    const endItem = shortlist.find((item) => item.action.type === 'end_action_phase') ?? {
      action: { type: 'end_action_phase' } as GameAction,
      score: 0,
    };
    const baselineBoardVal = this.simulateTurnOutcome(baseRedacted, endItem.action, 0, 0);

    const out: ScoredAction[] = [{ action: endItem.action, score: this.rng() * 0.01 }];
    let evaluated = 0;
    let timedOut = false;

    for (const item of shortlist) {
      if (item.action.type === 'end_action_phase') continue;
      if (!timedOut && (evaluated >= this.watchdog.maxScoredActions || (evaluated >= 4 && Date.now() > lookaheadDeadline))) {
        timedOut = true;
      }
      if (timedOut) {
        // 预算紧张时使用 0 中心快速启发式（与相对净收益同量纲）
        out.push({ action: item.action, score: item.score * 0.5 + this.rng() * 0.01 });
        continue;
      }
      const deltaScore = this.simulateTurnOutcome(baseRedacted, item.action, item.score, baselineBoardVal);
      const jitter = this.rng() * 0.01;
      out.push({ action: item.action, score: deltaScore + jitter });
      evaluated += 1;
    }

    if (out.length === 0) {
      for (const item of heuristicScored) {
        out.push({ action: item.action, score: item.score + this.rng() * 0.02 });
      }
    }
    return out;
  }

  private deduplicatePlacementCandidates(candidates: readonly GameAction[]): GameAction[] {
    const seen = new Set<string>();
    const out: GameAction[] = [];
    for (const action of candidates) {
      if (action.type === 'deploy_operator') {
        const key = `d:${action.card_instance_id}:${action.lane}:${action.position}`;
        if (seen.has(key)) continue;
        seen.add(key);
      } else if (action.type === 'play_card' && action.target_lane && action.target_position && !action.target_instance_id) {
        const key = `f:${action.card_instance_id}:${action.target_lane}:${action.target_position}`;
        if (seen.has(key)) continue;
        seen.add(key);
      }
      out.push(action);
    }
    return out;
  }

  private buildLookaheadShortlist(state: GameState, sorted: readonly ScoredAction[]): ScoredAction[] {
    const chosen: ScoredAction[] = [];
    const picked = new Set<GameAction>();

    const add = (item: ScoredAction) => {
      if (picked.has(item.action)) return;
      picked.add(item.action);
      chosen.push(item);
    };

    // 永远保留结束回合作为基线参照
    const endAction = sorted.find((s) => s.action.type === 'end_action_phase');
    if (endAction) add(endAction);

    // 永远保留【紧急突击令】和【空降部署】的最优候选，以便连携推演发现隐含配合
    for (const item of sorted) {
      if (item.action.type === 'play_card') {
        const inst = state.card_instances[item.action.card_instance_id];
        if (inst?.card_id === SECOND_PLAYER_ASSAULT_CARD_ID || inst?.card_id === ('DEMO-TAC-V2-002' as CardId)) {
          add(item);
          if (chosen.length >= 4) break;
        }
      }
    }

    // 分类型补充高分候选
    const limits: Record<string, number> = {
      deploy_operator: 5,
      play_card: 6,
      withdraw_operator: 2,
      recall_summon: 1,
      set_focus_target: 2,
    };
    const counts: Record<string, number> = {};

    for (const item of sorted) {
      if (chosen.length >= 15) break;
      if (picked.has(item.action)) continue;
      const t = item.action.type;
      const cap = limits[t] ?? 1;
      if ((counts[t] ?? 0) >= cap) continue;
      if (t === 'set_focus_target' && item.score < -0.6 && (counts[t] ?? 0) >= 1) continue;
      counts[t] = (counts[t] ?? 0) + 1;
      add(item);
    }

    return chosen;
  }

  private simulateTurnOutcome(
    redactedBase: GameState,
    firstAction: GameAction,
    firstHeuristic: number,
    baselineBoardVal: number,
  ): number {
    const firstRes = reduceGameAction(redactedBase, this.player, firstAction);
    if (!firstRes.ok) return -99_999;

    let sim = firstRes.value;

    // 处理可能立即触发的回合内选择（如麦哲伦选无人机等）
    sim = this.drainPendingChoicesInSim(sim);

    if (firstAction.type !== 'end_action_phase' && sim.phase === 'action' && !sim.winner) {
      // 最多向前贪心推演 3 步剩余费用 / 0费指令，发现“空降减费+部署”、“部署+紧急突击令”、“部署+战术补刀”等组合
      for (let step = 0; step < 3; step += 1) {
        if (sim.phase !== 'action' || sim.winner) break;
        const own = sim.players[this.player];
        const hasFreePlay = own.hand.some((id) => {
          const inst = sim.card_instances[id];
          const def = inst ? sim.card_definitions[inst.card_id] : undefined;
          return def && getEffectiveDeployCost(sim, this.player, def) === 0;
        });
        if (own.cost <= 0 && !hasFreePlay) break;

        const nextAction = this.pickBestRolloutStep(sim);
        if (!nextAction) break;
        const nextRes = reduceGameAction(sim, this.player, nextAction);
        if (!nextRes.ok) break;
        sim = this.drainPendingChoicesInSim(nextRes.value);
      }
    }

    // 推进至战斗结算完毕
    if (sim.phase === 'action' && !sim.winner) {
      const ended = advancePhase(sim);
      if (ended.ok) sim = ended.value;
    }
    if (sim.phase === 'combat' && !sim.winner) {
      sim = resolveCombat(sim);
    }

    const boardVal = evaluateBoardState(sim, this.player);
    if (firstAction.type === 'end_action_phase') return boardVal;

    const netDelta = boardVal - baselineBoardVal;
    // 集火切换只有在真正带来更高战后收益时才允许执行（防止原地反复切换触发重复状态锁）
    const actionCostBias = firstAction.type === 'set_focus_target' ? -0.25 : 0.015;
    const heuristicTie = firstAction.type === 'set_focus_target' ? 0 : Math.tanh(firstHeuristic / 6) * 0.03;
    return netDelta + actionCostBias + heuristicTie;
  }

  private drainPendingChoicesInSim(state: GameState): GameState {
    let sim = state;
    for (let i = 0; i < 4; i += 1) {
      if (sim.pending_effect_choices.length === 0 || sim.winner) break;
      const legalChoices = enumerateLegalActions(sim, this.player).filter(
        (act): act is Extract<GameAction, { type: 'resolve_pending_choice' }> => act.type === 'resolve_pending_choice',
      );
      if (legalChoices.length === 0) break;
      let bestChoice: Extract<GameAction, { type: 'resolve_pending_choice' }> = legalChoices[0];
      let bestScore = -Infinity;
      for (const act of legalChoices) {
        const s = this.scoreNormalPendingChoice(sim, act);
        if (s > bestScore) {
          bestScore = s;
          bestChoice = act;
        }
      }
      const res = reduceGameAction(sim, this.player, bestChoice);
      if (!res.ok) break;
      sim = res.value;
    }
    return sim;
  }

  private pickBestRolloutStep(state: GameState): GameAction | null {
    const candidates = this.generateFastRolloutCandidates(state);
    let best: GameAction | null = null;
    let bestScore = 0.08; // 必须严格优于空过阈值，避免无意义撤离或废卡空转
    for (const action of candidates) {
      const score = this.scoreNormalHeuristic(state, action);
      if (score > bestScore && reduceGameAction(state, this.player, action).ok) {
        bestScore = score;
        best = action;
      }
    }
    return best;
  }

  private generateFastRolloutCandidates(state: GameState): GameAction[] {
    const out: GameAction[] = [];
    const own = state.players[this.player];
    const lanes = sortedLanes(state.board_profile);
    const board = Object.values(state.card_instances).filter((u) => u.zone === 'board');
    const ownUnits = board.filter((u) => u.controller_id === this.player);
    const enemyUnits = board.filter((u) => u.controller_id !== this.player);

    for (const cardInstanceId of own.hand) {
      const inst = state.card_instances[cardInstanceId];
      const def = inst ? state.card_definitions[inst.card_id] : undefined;
      if (!def || inst?.card_id === SIM_UNKNOWN_CARD_ID) continue;
      if (getEffectiveDeployCost(state, this.player, def) > own.cost) continue;

      if (def.card_type === 'operator') {
        const preferredPos: Position[] = def.attack_type === 'ranged' ? ['back', 'front'] : ['front', 'back'];
        for (const lane of lanes) {
          for (const position of preferredPos) {
            const slots = slotCountForRow(lane, position);
            for (let slot = 1; slot <= slots; slot += 1) {
              const occupied = ownUnits.some(
                (u) =>
                  u.lane &&
                  normalizeLaneId(state.board_profile, u.lane) === lane.laneId &&
                  u.position === position &&
                  (u.slot_index ?? 1) === slot,
              );
              if (!occupied) {
                out.push({ type: 'deploy_operator', card_instance_id: cardInstanceId, lane: lane.laneId, position, slot_index: slot });
                break; // 每路每排只取首个空位
              }
            }
          }
        }
        continue;
      }

      if (def.card_type === 'facility' || (def.card_type === 'support' && def.support_subtype === 'facility')) {
        for (const lane of lanes) {
          const slots = slotCountForRow(lane, 'back');
          for (let slot = 1; slot <= slots; slot += 1) {
            const occupied = ownUnits.some(
              (u) =>
                u.lane &&
                normalizeLaneId(state.board_profile, u.lane) === lane.laneId &&
                u.position === 'back' &&
                (u.slot_index ?? 1) === slot,
            );
            if (!occupied) {
              out.push({ type: 'play_card', card_instance_id: cardInstanceId, target_lane: lane.laneId, target_position: 'back', target_slot_index: slot });
              break;
            }
          }
        }
        continue;
      }

      if (def.card_type === 'support') {
        for (const u of ownUnits) {
          if (getEntityKind(state, u) !== 'facility') {
            out.push({ type: 'play_card', card_instance_id: cardInstanceId, target_instance_id: u.card_instance_id });
          }
        }
        continue;
      }

      const cardId = def.card_id;
      if (cardId === ('DEMO-TAC-V2-002' as CardId) || cardId === ('DEMO-TAC-V2-006' as CardId) || cardId === ('DEMO-TAC-V2-021' as CardId)) {
        out.push({ type: 'play_card', card_instance_id: cardInstanceId });
      } else if (cardId === ('DEMO-TAC-V2-003' as CardId) || cardId === ('DEMO-TAC-V2-011' as CardId)) {
        for (const lane of lanes) {
          out.push({ type: 'play_card', card_instance_id: cardInstanceId, target_lane: lane.laneId });
        }
      } else if (cardId === ('DEMO-TAC-V2-014' as CardId)) {
        if (lanes.length === 1) {
          out.push({ type: 'play_card', card_instance_id: cardInstanceId, target_lanes: [lanes[0].laneId] });
        } else {
          for (let i = 0; i < lanes.length - 1; i += 1) {
            out.push({ type: 'play_card', card_instance_id: cardInstanceId, target_lanes: [lanes[i].laneId, lanes[i + 1].laneId] });
          }
        }
      } else if (cardId === ('DEMO-TAC-V2-001' as CardId)) {
        const ownOps = ownUnits.filter((u) => getEntityKind(state, u) === 'operator');
        if (ownOps.length >= 2) {
          out.push({
            type: 'play_card',
            card_instance_id: cardInstanceId,
            target_instance_id: ownOps[0].card_instance_id,
            secondary_target_instance_id: ownOps[1].card_instance_id,
          });
        }
      } else if (cardId === ('DEMO-TAC-V2-015' as CardId)) {
        for (const u of ownUnits) {
          if (getEntityKind(state, u) !== 'operator' || !u.lane) continue;
          for (const lane of lanes) {
            if (areAdjacentLanes(state.board_profile, u.lane, lane.laneId)) {
              out.push({ type: 'play_card', card_instance_id: cardInstanceId, target_instance_id: u.card_instance_id, target_lane: lane.laneId });
            }
          }
        }
      } else if (cardId === ('DEMO-TAC-V2-016' as CardId)) {
        for (const u of enemyUnits) {
          if (getEntityKind(state, u) !== 'operator' || u.position !== 'front' || !u.lane) continue;
          for (const lane of lanes) {
            if (areAdjacentLanes(state.board_profile, u.lane, lane.laneId)) {
              out.push({ type: 'play_card', card_instance_id: cardInstanceId, target_instance_id: u.card_instance_id, target_lane: lane.laneId });
            }
          }
        }
      } else {
        for (const u of board) {
          out.push({ type: 'play_card', card_instance_id: cardInstanceId, target_instance_id: u.card_instance_id });
        }
      }
    }

    return out;
  }

  private scoreNormalHeuristic(state: GameState, action: GameAction): number {
    switch (action.type) {
      case 'end_action_phase':
        return 0;
      case 'surrender':
        return -9999;
      case 'resolve_pending_choice':
        return this.scoreNormalPendingChoice(state, action);
      case 'deploy_operator':
        return this.scoreNormalDeploy(state, action);
      case 'play_card':
        return this.scoreNormalPlayCard(state, action);
      case 'withdraw_operator':
        return this.scoreNormalWithdrawalV2(state, action);
      case 'recall_summon':
        return this.scoreNormalRecallSummon(state, action);
      case 'set_focus_target':
        return this.scoreNormalFocusTarget(state, action);
      default:
        return -1;
    }
  }

  private scoreNormalDeploy(state: GameState, action: Extract<GameAction, { type: 'deploy_operator' }>): number {
    const instance = state.card_instances[action.card_instance_id];
    const definition = instance ? state.card_definitions[instance.card_id] : undefined;
    if (!definition) return -1;

    const own = state.players[this.player];
    const enemy = state.players[OTHER_PLAYER[this.player]];
    const lane = normalizeLaneId(state.board_profile, action.lane);
    const effectiveCost = getEffectiveDeployCost(state, this.player, definition);
    let score = definitionWorth(definition) - effectiveCost * 0.52;

    const allBoard = boardEntities(state);
    const ownInLane = allBoard.filter(
      (u) => u.controller_id === this.player && getEntityKind(state, u) !== 'facility' && u.lane && normalizeLaneId(state.board_profile, u.lane) === lane,
    );
    const enemyInLane = allBoard.filter(
      (u) => u.controller_id !== this.player && getEntityKind(state, u) !== 'facility' && u.lane && normalizeLaneId(state.board_profile, u.lane) === lane,
    );
    const activeEnemiesInLane = enemyInLane.filter((u) => !isDisabledControl(u));
    const enemyThreat = laneTotalEnemyThreat(state, this.player, action.lane);
    const hasBacklineAlly = ownInLane.some((u) => u.position === 'back');
    const hasFrontAlly = ownInLane.some((u) => u.position === 'front');

    // 1. 阻挡致命/高威肋线 vs 抢占空路输出
    if (enemyThreat > 0 && ownInLane.length === 0) {
      const baseUrgency = own.base_points <= 10 ? 1.8 : 1.1;
      score += Math.min(4.5, enemyThreat * 0.85) * baseUrgency;
    } else if (activeEnemiesInLane.length === 0) {
      const hitMult = getHitMultiplier(definition);
      const pressure = (definition.atk ?? 1) * hitMult;
      score += 0.9 + Math.min(2.4, pressure * 0.35);
      if (enemy.base_points <= 8) score += 1.1;
    }

    if (ownInLane.length === 0) {
      score += 0.95;
    }
    // 2. 前后排护卫协同：仅当该路存在敌方压力时优先护卫友方后排
    if (action.position === 'front' && hasBacklineAlly && !hasFrontAlly) {
      score += enemyThreat > 0 ? 1.55 : 0.15;
    }
    // 后排远程站在前排干员身后更安全
    if (action.position === 'back' && definition.attack_type === 'ranged') {
      score += hasFrontAlly ? 1.1 : 0.45;
    }
    if (action.position === 'front' && definition.attack_type === 'melee') {
      score += 0.55;
    }
    if (action.position === 'front' && (definition.taunt_scope === 'same_lane' || definition.taunt_scope === 'all_lanes')) {
      score += activeEnemiesInLane.length > 0 ? 0.7 : 0.25;
    }

    // 3. 费用契合与手中持有【紧急突击令】时的节奏加分
    const remainingAfter = own.cost - effectiveCost;
    if (remainingAfter === 0) score += 0.65;
    const holdsAssault = own.hand.some((id) => state.card_instances[id]?.card_id === SECOND_PLAYER_ASSAULT_CARD_ID);
    if (holdsAssault && (definition.atk ?? 0) * getHitMultiplier(definition) >= 2) {
      score += 0.85;
    }
    score += Math.min(2.2, effectiveCost * 0.28);

    // 4. 部署效果精准估值
    for (const block of definition.skill_effects ?? []) {
      if (block.trigger === 'on_deploy') {
        for (const op of block.effects) {
          if (op.op === 'grant_supply') score += Number(op.amount ?? 1) * (own.hand.length <= 6 ? 1.05 : 0.25);
          if (op.op === 'grant_shield') score += Number(op.amount ?? 1) * (enemyThreat > 0 ? 0.55 : 0.25);
          if (op.op === 'summon') score += 1.8;
          if (op.op === 'deal_damage') score += activeEnemiesInLane.length > 0 ? 1.35 : 0.1;
          if (op.op === 'apply_status') score += enemyInLane.length > 0 ? 1.15 : 0.1;
        }
      }
    }
    return score;
  }

  private scoreNormalPlayCard(state: GameState, action: Extract<GameAction, { type: 'play_card' }>): number {
    const instance = state.card_instances[action.card_instance_id];
    const definition = instance ? state.card_definitions[instance.card_id] : undefined;
    if (!definition) return -1;
    if (definition.card_type === 'support' || definition.card_type === 'facility') {
      return this.scoreNormalSupport(state, action, definition);
    }

    const own = state.players[this.player];
    const target = action.target_instance_id ? state.card_instances[action.target_instance_id] : undefined;
    const targetDef = target ? state.card_definitions[target.card_id] : undefined;
    const cardId = definition.card_id;

    switch (cardId) {
      case 'DEMO-TAC-V2-002' as CardId: { // 空降部署 (1 CP, 下次部署 -2)
        const remainingCpAfterPlay = own.cost - definition.cost;
        const canUnlockOrSaveDeploy = own.hand.some((id) => {
          if (id === action.card_instance_id) return false;
          const c = state.card_instances[id];
          const d = c ? state.card_definitions[c.card_id] : undefined;
          if (!d || d.card_type !== 'operator') return false;
          const currCost = getEffectiveDeployCost(state, this.player, d);
          const newCost = Math.max(0, currCost - 2);
          return currCost > remainingCpAfterPlay && newCost <= remainingCpAfterPlay;
        });
        const savesMultiple = own.hand.some((id) => {
          if (id === action.card_instance_id) return false;
          const c = state.card_instances[id];
          const d = c ? state.card_definitions[c.card_id] : undefined;
          return Boolean(d && d.card_type === 'operator' && getEffectiveDeployCost(state, this.player, d) >= 2 && getEffectiveDeployCost(state, this.player, d) - 2 <= remainingCpAfterPlay);
        });
        if (canUnlockOrSaveDeploy) return 3.2;
        if (savesMultiple && own.hand.length >= 3) return 1.8;
        return -2.2;
      }

      case 'DEMO-TAC-V2-005' as CardId: // 定点爆破 (3 CP, 4伤)
      case 'DEMO-TAC-V2-007' as CardId: // 后排狙杀 (3 CP, 3伤+压制)
      case 'DEMO-TAC-V2-008' as CardId: // 反召唤弹 (2 CP, 3伤)
      case 'DEMO-TAC-V2-017' as CardId: // 破甲弹 (3 CP, 清护盾掩护+2伤)
      case 'DEMO-TAC-V2-018' as CardId: // 电磁干扰 (3 CP, 压制+1伤，已被压制改3伤)
      case 'DEMO-TAC-V2-016' as CardId: { // 推进行动 (3 CP, 移位+1伤+压制)
        if (!target?.operator_combat || !targetDef) return -1;
        const stats = getEntityStats(state, target);
        const alreadySuppressed = hasStatus(target, 'suppressed');
        const hasCover = hasStatus(target, 'cover');
        const estDmg =
          cardId === ('DEMO-TAC-V2-005' as CardId)
            ? 4
            : cardId === ('DEMO-TAC-V2-007' as CardId) || cardId === ('DEMO-TAC-V2-008' as CardId)
              ? 3
              : cardId === ('DEMO-TAC-V2-018' as CardId)
                ? alreadySuppressed
                  ? 3
                  : 1
                : cardId === ('DEMO-TAC-V2-017' as CardId)
                  ? 2
                  : 1;
        const effectivePool =
          cardId === ('DEMO-TAC-V2-017' as CardId)
            ? stats.currentHp
            : stats.currentHp + stats.shield + (hasCover ? 1.5 : 0);
        let score = Math.min(estDmg, effectivePool) * 0.9 + unitEffectiveThreat(state, target) * 0.35 - definition.cost * 0.48;
        if (cardId === ('DEMO-TAC-V2-017' as CardId)) {
          score += (stats.shield > 0 ? stats.shield * 0.65 : 0) + (hasCover ? 1.1 : 0);
        }
        if (estDmg >= (cardId === ('DEMO-TAC-V2-017' as CardId) ? stats.currentHp : stats.currentHp + stats.shield)) {
          score += definitionWorth(targetDef) * 0.75 + 1.0;
        }
        return score;
      }

      case 'DEMO-TAC-V2-006' as CardId: { // 破片齐射 (4 CP)
        const enemies = boardEntities(state).filter((u) => u.controller_id !== this.player && getEntityKind(state, u) === 'operator');
        const killCount = enemies.filter((u) => u.operator_combat!.current_hp + u.operator_combat!.shield <= 1).length;
        return enemies.length * 0.95 + killCount * 1.4 - definition.cost * 0.5;
      }

      case 'DEMO-TAC-V2-014' as CardId: { // 全线压制 (4 CP)
        const lanesSet = new Set((action.target_lanes ?? []).map((l) => normalizeLaneId(state.board_profile, l)));
        const enemies = boardEntities(state).filter(
          (u) =>
            u.controller_id !== this.player &&
            u.lane &&
            lanesSet.has(normalizeLaneId(state.board_profile, u.lane)) &&
            !isDisabledControl(u) &&
            !hasStatus(u, 'suppressed'),
        );
        return enemies.length * 1.15 - definition.cost * 0.5;
      }

      case 'DEMO-TAC-V2-003' as CardId: { // 战线集结 (3 CP, 该路全友军+1攻)
        if (!action.target_lane) return -1;
        const tLane = normalizeLaneId(state.board_profile, action.target_lane);
        const attackers = boardEntities(state).filter(
          (u) =>
            u.controller_id === this.player &&
            getEntityKind(state, u) !== 'facility' &&
            u.lane &&
            normalizeLaneId(state.board_profile, u.lane) === tLane &&
            canAttackThisTurn(u),
        );
        let totalHits = 0;
        for (const a of attackers) totalHits += getHitMultiplier(state.card_definitions[a.card_id]);
        return totalHits * 1.15 - definition.cost * 0.5;
      }

      case 'DEMO-TAC-V2-011' as CardId: { // 防线固守 (3 CP, 该路友军掩护+守护)
        if (!action.target_lane) return -1;
        const tLane = normalizeLaneId(state.board_profile, action.target_lane);
        const ownUnits = boardEntities(state).filter(
          (u) => u.controller_id === this.player && getEntityKind(state, u) !== 'facility' && u.lane && normalizeLaneId(state.board_profile, u.lane) === tLane,
        );
        const threat = laneTotalEnemyThreat(state, this.player, action.target_lane);
        return ownUnits.length * (threat > 0 ? 1.35 : 0.65) - definition.cost * 0.5;
      }

      case 'DEMO-TAC-V2-009' as CardId: { // 急救包 (2 CP, 治疗2)
        if (!target?.operator_combat || !target.lane) return -1;
        const stats = getEntityStats(state, target);
        const missing = Math.max(0, stats.maxHp - target.operator_combat.current_hp);
        if (missing === 0) return -2.5;
        const threat = laneTotalEnemyThreat(state, this.player, target.lane);
        const savesLife = stats.currentHp + stats.shield <= threat && stats.currentHp + stats.shield + Math.min(2, missing) > threat;
        return Math.min(2, missing) * 1.0 + (savesLife ? 2.2 : 0) - definition.cost * 0.5;
      }

      case 'DEMO-TAC-V2-010' as CardId: { // 紧急护盾 (2 CP, 护盾2)
        if (!target?.operator_combat || !target.lane) return -1;
        const threat = laneTotalEnemyThreat(state, this.player, target.lane);
        if (threat === 0 && target.position === 'back') return -0.8;
        const savesLife =
          target.operator_combat.current_hp + target.operator_combat.shield <= threat &&
          target.operator_combat.current_hp + target.operator_combat.shield + 2 > threat;
        return 1.0 + (target.position === 'front' ? 0.55 : 0) + (savesLife ? 2.1 : 0) - definition.cost * 0.5;
      }

      case 'DEMO-TAC-V2-013' as CardId: { // 压制射击 (1 CP)
        if (!target?.operator_combat) return -1;
        if (isDisabledControl(target) || hasStatus(target, 'suppressed')) return -2.0;
        return 0.7 + unitEffectiveThreat(state, target) * 0.55 - definition.cost * 0.45;
      }

      case 'DEMO-TAC-V2-019' as CardId: { // 清障行动 (2 CP)
        if (!target?.operator_combat) return -1;
        const hasUsefulStrip =
          hasStatus(target, 'cover') || target.operator_combat.shield > 0 || Boolean(target.operator_combat.equipped_package);
        if (!hasUsefulStrip) return -2.0;
        return (hasStatus(target, 'cover') ? 1.4 : 0) + Math.min(2, target.operator_combat.shield) * 0.65 + (target.operator_combat.equipped_package ? 1.5 : 0) - definition.cost * 0.5;
      }

      case 'DEMO-TAC-V2-020' as CardId: { // 设施破坏 (2 CP)
        if (!target?.facility_state) return -1;
        if (isFacilityDisabled(state, target)) return -2.2;
        return 2.1 - definition.cost * 0.5;
      }

      case 'DEMO-TAC-V2-021' as CardId: // 战术分析 (1 CP, 抽1)
        return own.deck.length <= 2 ? -2.0 : own.hand.length <= 6 ? 1.15 : 0.2;

      case 'DEMO-TAC-V2-022' as CardId: // 集火标记 (1 CP, 首次攻击集火)
      case 'DEMO-TAC-V2-023' as CardId: // 先发制人 (3 CP, 立即普攻并集火2)
      case 'DEMO-TAC-V2-024' as CardId: { // 越线校准 (2 CP, 远程优先低血)
        if (!target?.operator_combat) return -1;
        if (isDisabledControl(target)) return -2.5;
        if (cardId !== ('DEMO-TAC-V2-023' as CardId) && !canAttackThisTurn(target)) return -2.2;
        const def = state.card_definitions[target.card_id];
        const stats = getEntityStats(state, target);
        const hitMult = getHitMultiplier(def);
        if (cardId === ('DEMO-TAC-V2-024' as CardId)) {
          return def?.attack_type === 'ranged' ? 0.9 + stats.atk * hitMult * 0.3 - definition.cost * 0.5 : -1.5;
        }
        return 0.6 + stats.atk * hitMult * 0.6 - definition.cost * 0.5;
      }

      case 'DEMO-TAC-V2-004' as CardId: { // 预备队换班 (2 CP)
        if (!target?.operator_combat || !target.lane) return -1;
        const dying = laneTotalEnemyThreat(state, this.player, target.lane) >= target.operator_combat.current_hp + target.operator_combat.shield;
        return dying ? 2.1 + definitionWorth(targetDef) * 0.3 : -1.5;
      }

      case 'DEMO-TAC-V2-001' as CardId: // 临机调度 (2 CP 换位)
      case 'DEMO-TAC-V2-012' as CardId: // 掩护撤退
      case 'DEMO-TAC-V2-015' as CardId: // 侧翼掩护
        return target ? 0.6 - definition.cost * 0.45 : -1;

      case SECOND_PLAYER_ASSAULT_CARD_ID: { // 紧急突击令 (0 CP)
        if (!target?.operator_combat) return -1;
        if (
          !target.operator_lifecycle?.entered_battle_this_owner_turn ||
          target.operator_combat.granted_immediate_attack_this_turn ||
          hasStatus(target, 'assault') ||
          isDisabledControl(target)
        ) {
          return -2.0;
        }
        const stats = getEntityStats(state, target);
        const hitMult = getHitMultiplier(targetDef);
        const attackPower = Math.max(0, stats.atk) * hitMult;
        if (attackPower <= 0) return -1.8;
        const laneEmptyEnemy =
          target.lane &&
          boardEntities(state).filter(
            (u) =>
              u.controller_id !== this.player &&
              getEntityKind(state, u) !== 'facility' &&
              u.lane &&
              normalizeLaneId(state.board_profile, u.lane) === normalizeLaneId(state.board_profile, target.lane!),
          ).length === 0;
        return 1.8 + attackPower * 0.75 + (laneEmptyEnemy ? 1.1 : 0);
      }

      default:
        return 0.4 - definition.cost * 0.4;
    }
  }

  private scoreNormalSupport(state: GameState, action: Extract<GameAction, { type: 'play_card' }>, definition: CardDefinition): number {
    if (definition.card_type === 'facility' || definition.support_subtype === 'facility') {
      const rowBonus = action.target_position === 'back' ? 1.3 : -1.2;
      let synergy = 0;
      if (definition.card_id === ('DEMO-SUP-V2-002' as CardId) && state.players[this.player].hand.length <= 4) synergy += 1.0;
      if (definition.card_id === ('DEMO-SUP-V2-005' as CardId)) {
        const enemyOps = boardEntities(state).filter((u) => u.controller_id !== this.player && getEntityKind(state, u) !== 'facility').length;
        synergy += Math.min(1.5, enemyOps * 0.4);
      }
      return 2.0 + rowBonus + synergy - definition.cost * 0.5;
    }

    if (definition.card_type === 'support') {
      const target = action.target_instance_id ? state.card_instances[action.target_instance_id] : undefined;
      if (!target?.operator_combat) return -1;
      if (target.operator_combat.equipped_package) return -2.5;
      const tDef = state.card_definitions[target.card_id];
      const hitMult = getHitMultiplier(tDef);
      const stats = getEntityStats(state, target);
      const isOffensiveEquip =
        definition.card_id === ('DEMO-SUP-V2-009' as CardId) ||
        definition.card_id === ('DEMO-SUP-V2-011' as CardId) ||
        definition.card_id === ('DEMO-SUP-V2-008' as CardId) ||
        definition.card_id === ('DEMO-SUP-V2-012' as CardId);
      if (definition.card_id === ('DEMO-SUP-V2-011' as CardId) && stats.currentHp <= 1) return -1.8;

      let fit = 0.6;
      if (isOffensiveEquip) {
        fit += hitMult * 0.9 + (canAttackThisTurn(target) ? 0.5 : 0);
      } else {
        fit += target.position === 'front' ? 1.1 : 0.2;
      }
      return 1.3 + fit - definition.cost * 0.5;
    }
    return -1;
  }

  private scoreNormalWithdrawalV2(state: GameState, action: Extract<GameAction, { type: 'withdraw_operator' }>): number {
    const target = state.card_instances[action.card_instance_id];
    if (!target?.operator_combat || !target.lane || target.controller_id !== this.player) return -1;
    const targetDefinition = state.card_definitions[target.card_id];
    const threat = laneTotalEnemyThreat(state, this.player, target.lane);
    const effectiveHp = target.operator_combat.current_hp + target.operator_combat.shield + (hasStatus(target, 'cover') ? 1.5 : 0);
    const dying = threat >= effectiveHp;
    if (!dying) return -2.2;
    // 若己方基地血量岌岌可危，不能撤离关键阻挡者
    const own = state.players[this.player];
    const ownInLane = boardEntities(state).filter(
      (u) =>
        u.controller_id === this.player &&
        getEntityKind(state, u) !== 'facility' &&
        u.lane &&
        normalizeLaneId(state.board_profile, u.lane) === normalizeLaneId(state.board_profile, target.lane!),
    ).length;
    if (ownInLane === 1 && own.base_points <= threat) return -4.0;
    return definitionWorth(targetDefinition) * 0.5 + 0.3;
  }

  private scoreNormalRecallSummon(state: GameState, action: Extract<GameAction, { type: 'recall_summon' }>): number {
    return this.scoreEasyRecallSummon(state, action);
  }

  private scoreNormalFocusTarget(state: GameState, action: Extract<GameAction, { type: 'set_focus_target' }>): number {
    if (!action.target_instance_id) return -1.2;
    const target = state.card_instances[action.target_instance_id];
    if (!target?.operator_combat) return -1;
    const stats = getEntityStats(state, target);
    const currentFocus = state.players[this.player].focus_target_id;
    const threat = unitEffectiveThreat(state, target);
    const killable = stats.currentHp + stats.shield <= 4 ? 0.8 : 0;
    const repeatPenalty = currentFocus === action.target_instance_id ? -1.5 : currentFocus ? -0.35 : 0;
    return 0.5 + threat * 0.35 + killable + repeatPenalty;
  }

  private scoreNormalPendingChoice(state: GameState, action: Extract<GameAction, { type: 'resolve_pending_choice' }>): number {
    const pending = state.pending_effect_choices[0];
    if (!pending) return 0.1;
    if (pending.effect === 'choose_summon') {
      const hasInjuredAlly = boardEntities(state).some(
        (u) => u.controller_id === this.player && u.operator_combat && u.operator_combat.current_hp < getEntityStats(state, u).maxHp,
      );
      if (state.players[this.player].base_points <= 8 && hasInjuredAlly) {
        return action.choice_id === 'magallan_support_drone' ? 2.8 : 2.1;
      }
      return action.choice_id === 'magallan_strike_drone' ? 2.8 : 2.1;
    }
    if (pending.effect === 'choose_discard') {
      const card = action.target_instance_id ? state.card_instances[action.target_instance_id] : undefined;
      const def = card ? state.card_definitions[card.card_id] : undefined;
      if (!def) return 0.5;
      const ownCp = state.players[this.player].turn_cp_cap;
      const unplayableGap = Math.max(0, def.cost - ownCp - 1);
      return unplayableGap * 1.4 + (def.card_id === SECOND_PLAYER_ASSAULT_CARD_ID ? -1.5 : 0.8 - def.cost * 0.05);
    }
    if (!action.target_instance_id) return 0.15;
    const target = state.card_instances[action.target_instance_id];
    if (!target?.operator_combat) return -1;
    const stats = getEntityStats(state, target);
    const threat = target.lane ? laneTotalEnemyThreat(state, this.player, target.lane) : 0;
    if (pending.effect === 'gain_sp') {
      const def = state.card_definitions[target.card_id];
      const maxSp = def?.max_sp ?? 5;
      const currentSp = target.operator_combat.current_sp;
      const nearTrigger = maxSp > 0 && currentSp + pending.amount >= maxSp ? 2.2 : 0.5;
      return 1.5 + nearTrigger + unitEffectiveThreat(state, target) * 0.25;
    }
    // 掩护 / 护盾优先给正在扛线的高威胁前排
    const needsCover = pending.effect === 'grant_front_cover' && hasStatus(target, 'cover') ? -1.2 : 0;
    return 1.6 + needsCover + (target.position === 'front' ? 0.8 : 0) + Math.min(3, threat) * 0.55;
  }
}

/** 起手换牌策略：简单模式仅换掉高费卡，普通模式按 3/4 CP 前期曲线精准调牌。 */
export function botMulliganChoice(
  state: GameState,
  player: PlayerId,
  difficulty: BotDifficulty = 'normal',
): readonly CardInstanceId[] {
  const hand = state.players[player].hand;
  if (difficulty === 'easy') {
    const swaps: CardInstanceId[] = [];
    for (const id of hand) {
      const instance = state.card_instances[id];
      const definition = instance ? state.card_definitions[instance.card_id] : undefined;
      if (!definition) continue;
      if (definition.card_type !== 'operator' && definition.cost >= 4) swaps.push(id);
      else if (definition.cost >= 5) swaps.push(id);
    }
    return swaps;
  }

  // 普通模式：确保第 1 回合（3 CP）与第 2 回合（4 CP）流畅展开
  const earlyOperators = hand.filter((id) => {
    const def = state.card_definitions[state.card_instances[id]?.card_id];
    return def && def.card_type === 'operator' && def.cost <= 3;
  });

  const swaps: CardInstanceId[] = [];
  let keptFourCostOperator = false;

  for (const id of hand) {
    const instance = state.card_instances[id];
    const def = instance ? state.card_definitions[instance.card_id] : undefined;
    if (!def) continue;

    if (def.cost >= 5) {
      swaps.push(id);
      continue;
    }
    if (def.card_type === 'operator') {
      if (def.cost === 4) {
        if (earlyOperators.length >= 1 && !keptFourCostOperator) {
          keptFourCostOperator = true;
        } else {
          swaps.push(id);
        }
      }
      continue;
    }

    // 非干员卡：4 费必换；3 费在缺乏低费干员时换掉找早期站场干员
    if (def.cost >= 4) {
      swaps.push(id);
    } else if (def.cost === 3 && earlyOperators.length < 2) {
      swaps.push(id);
    } else if (def.cost === 2 && earlyOperators.length === 0 && def.card_type !== 'facility') {
      swaps.push(id);
    }
  }
  return swaps;
}
