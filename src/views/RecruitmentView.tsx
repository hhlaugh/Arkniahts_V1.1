import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CARD_BY_ID, CLASS_LABEL, DEMO_CARDS, type UiCardDefinition } from '../client/gameData';
import { DEFAULT_POOL, GACHA_CONFIG, derivePoolMembers } from '../data/load-gacha-data';
import { performPull } from '../data/recruitment';
import type { PullOutcome } from '../data/recruitment';
import { applyPullOutcome, getActiveAccountName, getActiveCollection, isTestAccount } from '../data/player-collection';
import { getCardPresentation } from '../data/card-presentation';
import { CardFrame } from '../components/cards/CardFrame';
import type { CardFrameProps } from '../components/cards/CardFrame';
import { RhodesCardBack, type CardBackAura } from '../components/cards/RhodesCardBack';
import { TacticalPackStage, type PackOpeningPhase } from '../components/gacha/TacticalPackStage';
import { Panel } from '../components/ui/Panel';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { OrundumIcon } from '../components/ui/OrundumIcon';
import { ScenicBackdrop, ScenicBannerLayer } from '../components/ui/ScenicBackdrop';
import { useAppSettings } from '../data/app-settings';
import { playGachaSfx, playTacticalSfx } from '../audio/bgmPlayer';
import headhuntingBannerArt from '../assets/images/headhunting_banner_art_1795044169776.jpg';
import rhodesTacticalPackArt from '../assets/images/rhodes_tactical_pack_1796340031161.jpg';

interface RecruitmentViewProps {
  readonly onBack: () => void;
  readonly onOpenDeckEditor?: () => void;
}

export interface SlotPullStatus {
  readonly isNew: boolean;
  readonly afterCount: number;
  readonly convertedOriginite: number;
}

export interface StreamRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface StreamBeamSpec {
  readonly slotIndex: number;
  readonly originite: number;
  readonly startX: number;
  readonly startY: number;
  readonly ctrlX: number;
  readonly ctrlY: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly orbTx: number;
  readonly orbTy: number;
  readonly delayMs: number;
}

/**
 * 为每张转化为合成玉的重复卡牌计算独立弧形光路，精确指向顶部「合成玉」余额数字中心。
 */
export function computeStreamBeams(params: {
  readonly containerRect: StreamRect | null;
  readonly balanceRect: StreamRect | null;
  readonly slotStatuses: readonly SlotPullStatus[];
  readonly slotRects: readonly (StreamRect | null)[];
}): readonly StreamBeamSpec[] {
  const { containerRect, balanceRect, slotStatuses, slotRects } = params;
  const hasValidContainer = containerRect !== null && containerRect.width > 0 && containerRect.height > 0;
  const fallbackW = 860;
  const fallbackH = 560;
  const stageW = hasValidContainer ? containerRect.width : fallbackW;

  const targetX =
    hasValidContainer && balanceRect && balanceRect.width > 0
      ? balanceRect.left + balanceRect.width * 0.72 - containerRect.left
      : stageW * 0.74;
  const targetY =
    hasValidContainer && balanceRect && balanceRect.height > 0
      ? balanceRect.top + balanceRect.height * 0.5 - containerRect.top
      : 28;

  const convertedIndices: number[] = [];
  slotStatuses.forEach((status, idx) => {
    if (status.convertedOriginite > 0) {
      convertedIndices.push(idx);
    }
  });
  if (convertedIndices.length === 0) return [];

  const totalSlots = Math.max(1, slotStatuses.length);
  const cols = totalSlots === 1 ? 1 : 5;

  return convertedIndices.map((slotIndex, rank) => {
    const slotRect = slotRects[slotIndex] ?? null;
    let startX: number;
    let startY: number;

    if (hasValidContainer && slotRect && slotRect.width > 0 && slotRect.height > 0) {
      startX = slotRect.left + slotRect.width * 0.5 - containerRect.left;
      startY = slotRect.top + slotRect.height * 0.45 - containerRect.top;
    } else if (totalSlots === 1) {
      startX = stageW * 0.5;
      startY = fallbackH * 0.48;
    } else {
      const col = slotIndex % cols;
      const row = Math.floor(slotIndex / cols);
      startX = stageW * (0.14 + col * 0.18);
      startY = 230 + row * 185;
    }

    const dx = targetX - startX;
    const midX = (startX + targetX) * 0.5;
    const midY = (startY + targetY) * 0.5;
    const lateralCurve = (startX < targetX ? -26 : 26) + ((rank % 3) - 1) * 14;
    const ctrlX = midX + lateralCurve;
    const ctrlY = Math.max(12, midY - Math.max(24, Math.abs(dx) * 0.11));

    return {
      slotIndex,
      originite: slotStatuses[slotIndex]!.convertedOriginite,
      startX: Math.round(startX * 10) / 10,
      startY: Math.round(startY * 10) / 10,
      ctrlX: Math.round(ctrlX * 10) / 10,
      ctrlY: Math.round(ctrlY * 10) / 10,
      targetX: Math.round(targetX * 10) / 10,
      targetY: Math.round(targetY * 10) / 10,
      orbTx: Math.round(targetX - startX),
      orbTy: Math.round(targetY - startY),
      delayMs: Math.min(rank, 9) * 52,
    };
  });
}

type RecruitmentPackStage = PackOpeningPhase | 'dealing' | 'cards';
type SettlementPhase = 'idle' | 'converting' | 'streaming' | 'rolling' | 'done';

interface SlotDigitCell {
  readonly char: string;
  readonly locked: boolean;
}

interface PendingReveal {
  readonly outcome: PullOutcome;
  readonly seed: number;
  readonly packStage: RecruitmentPackStage;
  readonly revealedSlots: readonly boolean[];
  readonly chargingSlot: number | null;
  readonly upgradeSlot: number | null;
  readonly upgradeTier: 'gold' | 'rainbow' | null;
  readonly instantReveal: boolean;
  readonly slotStatuses: readonly SlotPullStatus[];
  readonly autoPlaying: boolean;
  readonly balanceBeforeSettlement: number;
  readonly settlementPhase: SettlementPhase;
}

interface ConvertedSummaryItem {
  readonly cardId: CardFrameCardId;
  readonly name: string;
  readonly rarity: number;
  readonly count: number;
  readonly totalOriginite: number;
}

interface LegendaryParticleSpec {
  readonly left: string;
  readonly top: string;
  readonly px: string;
  readonly py: string;
  readonly sizeCls: string;
  readonly delay: string;
  readonly dur: string;
}

// 5★ 资深卡牌翻动轨迹散落的金色火花粒子（比 6★ 更干脆，0.68s 连续 3D 翻弧，无震屏）
const FIVE_STAR_ARC_PARTICLES: readonly LegendaryParticleSpec[] = [
  { left: '22%', top: '36%', px: '-44px', py: '-38px', sizeCls: 'w-1.5 h-1.5', delay: '0.12s', dur: '0.68s' },
  { left: '38%', top: '24%', px: '-16px', py: '-52px', sizeCls: 'w-2 h-2', delay: '0.18s', dur: '0.72s' },
  { left: '52%', top: '18%', px: '12px', py: '-56px', sizeCls: 'w-2 h-2', delay: '0.24s', dur: '0.74s' },
  { left: '68%', top: '28%', px: '44px', py: '-42px', sizeCls: 'w-1.5 h-1.5', delay: '0.3s', dur: '0.7s' },
  { left: '80%', top: '44%', px: '56px', py: '-14px', sizeCls: 'w-2 h-2', delay: '0.36s', dur: '0.7s' },
  { left: '16%', top: '62%', px: '-52px', py: '12px', sizeCls: 'w-1.5 h-1.5', delay: '0.2s', dur: '0.68s' },
  { left: '78%', top: '68%', px: '52px', py: '20px', sizeCls: 'w-1.5 h-1.5', delay: '0.42s', dur: '0.68s' },
  { left: '48%', top: '82%', px: '8px', py: '44px', sizeCls: 'w-1.5 h-1.5', delay: '0.44s', dur: '0.68s' },
  { left: '34%', top: '76%', px: '-28px', py: '38px', sizeCls: 'w-1.5 h-1.5', delay: '0.4s', dur: '0.68s' },
  { left: '62%', top: '54%', px: '36px', py: '-22px', sizeCls: 'w-1.5 h-1.5', delay: '0.34s', dur: '0.7s' },
];

// 6★ 传说卡牌沿 1.22s 炉石传说式翻弧甩出与重击落盘瞬间迸发的金色微粒
const LEGENDARY_PARTICLES: readonly LegendaryParticleSpec[] = [
  { left: '18%', top: '34%', px: '-54px', py: '-48px', sizeCls: 'w-2 h-2', delay: '0.24s', dur: '1.08s' },
  { left: '32%', top: '20%', px: '-24px', py: '-66px', sizeCls: 'w-2.5 h-2.5', delay: '0.34s', dur: '1.14s' },
  { left: '50%', top: '14%', px: '6px', py: '-82px', sizeCls: 'w-2.5 h-2.5', delay: '0.46s', dur: '1.2s' },
  { left: '68%', top: '22%', px: '38px', py: '-64px', sizeCls: 'w-2 h-2', delay: '0.56s', dur: '1.16s' },
  { left: '84%', top: '38%', px: '64px', py: '-28px', sizeCls: 'w-2 h-2', delay: '0.68s', dur: '1.12s' },
  { left: '12%', top: '52%', px: '-66px', py: '-24px', sizeCls: 'w-1.5 h-1.5', delay: '0.38s', dur: '1.14s' },
  { left: '88%', top: '52%', px: '68px', py: '-18px', sizeCls: 'w-2 h-2', delay: '0.74s', dur: '1.14s' },
  { left: '18%', top: '80%', px: '-56px', py: '26px', sizeCls: 'w-1.5 h-1.5', delay: '0.82s', dur: '1.08s' },
  { left: '82%', top: '78%', px: '60px', py: '28px', sizeCls: 'w-1.5 h-1.5', delay: '0.86s', dur: '1.1s' },
  { left: '34%', top: '10%', px: '-30px', py: '-78px', sizeCls: 'w-2.5 h-2.5', delay: '0.78s', dur: '1.22s' },
  { left: '66%', top: '12%', px: '32px', py: '-76px', sizeCls: 'w-2 h-2', delay: '0.82s', dur: '1.18s' },
  { left: '50%', top: '8%', px: '4px', py: '-90px', sizeCls: 'w-2.5 h-2.5', delay: '0.88s', dur: '1.26s' },
  { left: '28%', top: '90%', px: '-34px', py: '48px', sizeCls: 'w-1.5 h-1.5', delay: '0.9s', dur: '1.06s' },
  { left: '72%', top: '88%', px: '36px', py: '46px', sizeCls: 'w-1.5 h-1.5', delay: '0.92s', dur: '1.08s' },
  { left: '8%', top: '36%', px: '-70px', py: '-8px', sizeCls: 'w-1.5 h-1.5', delay: '0.58s', dur: '1.16s' },
  { left: '92%', top: '34%', px: '72px', py: '-10px', sizeCls: 'w-2 h-2', delay: '0.76s', dur: '1.18s' },
  { left: '26%', top: '32%', px: '-24px', py: '-54px', sizeCls: 'w-1.5 h-1.5', delay: '0.92s', dur: '1.04s' },
  { left: '74%', top: '30%', px: '26px', py: '-52px', sizeCls: 'w-1.5 h-1.5', delay: '0.94s', dur: '1.04s' },
  { left: '20%', top: '66%', px: '-46px', py: '-40px', sizeCls: 'w-1.5 h-1.5', delay: '0.88s', dur: '1.12s' },
  { left: '80%', top: '64%', px: '48px', py: '-38px', sizeCls: 'w-1.5 h-1.5', delay: '0.9s', dur: '1.1s' },
  { left: '44%', top: '92%', px: '-12px', py: '54px', sizeCls: 'w-1.5 h-1.5', delay: '0.92s', dur: '1.06s' },
  { left: '58%', top: '90%', px: '16px', py: '52px', sizeCls: 'w-1.5 h-1.5', delay: '0.95s', dur: '1.06s' },
];

/**
 * 干员寻访：
 * 合成玉单货币；先算后演——performPull 纯函数产出结果 → applyPullOutcome 落库 → 彩六 Alpha 包撕开 + 炉石传说级连续 3D 翻牌演出；
 * 全部翻开后需玩家点击确认，触发重复卡变合成玉 → 数据流上涌汇入余额 → 老虎机式数字滚动锁定动画。
 */
export function RecruitmentView({ onBack, onOpenDeckEditor }: RecruitmentViewProps) {
  const { uiTheme } = useAppSettings();
  const isLight = uiTheme === 'light';
  const [accountName] = useState(() => getActiveAccountName());
  const [isTest] = useState(() => isTestAccount());
  const [collection, setCollection] = useState(() => getActiveCollection());
  const [pending, setPending] = useState<PendingReveal | null>(null);
  const [displayBalance, setDisplayBalance] = useState(() => getActiveCollection().currency.originite);
  const [slotRollDigits, setSlotRollDigits] = useState<readonly SlotDigitCell[] | null>(null);
  const [streamBeams, setStreamBeams] = useState<readonly StreamBeamSpec[]>([]);
  const [settlementPulse, setSettlementPulse] = useState(false);
  const [settledDelta, setSettledDelta] = useState(0);
  const [inspectCard, setInspectCard] = useState<UiCardDefinition | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const streamStageRef = useRef<HTMLDivElement | null>(null);
  const balanceNumberRef = useRef<HTMLSpanElement | null>(null);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const revealGridRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const autoTimerRef = useRef<number | null>(null);
  const slotRafRef = useRef<number | null>(null);
  const pendingRef = useRef<PendingReveal | null>(null);
  const flippingSlotsRef = useRef<Set<number>>(new Set());

  pendingRef.current = pending;

  const prefersReducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  const rarityOf = (cardId: CardFrameCardId) => CARD_BY_ID.get(cardId)?.rarity ?? 0;
  const membersByRarity = useMemo(() => derivePoolMembers(DEMO_CARDS, DEFAULT_POOL).byRarity, []);
  const economy = GACHA_CONFIG.economy;
  const ownedSpeciesCount = useMemo(
    () => DEMO_CARDS.filter((c) => (collection.owned[c.card_id] ?? 0) > 0).length,
    [collection.owned],
  );

  const clearAutoTimer = useCallback(() => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  }, []);

  const clearSlotRaf = useCallback(() => {
    if (slotRafRef.current !== null) {
      window.cancelAnimationFrame(slotRafRef.current);
      slotRafRef.current = null;
    }
  }, []);

  const clearAllTimers = useCallback(() => {
    clearAutoTimer();
    clearSlotRaf();
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, [clearAutoTimer, clearSlotRaf]);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const scheduleAutoTimer = useCallback(
    (fn: () => void, ms: number) => {
      clearAutoTimer();
      autoTimerRef.current = window.setTimeout(() => {
        autoTimerRef.current = null;
        fn();
      }, ms);
    },
    [clearAutoTimer],
  );

  useEffect(() => {
    return () => {
      clearAllTimers();
    };
  }, [clearAllTimers]);

  const triggerRarityFeedback = useCallback(
    (rarity: number, immediate = false) => {
      if (rarity >= 6) {
        if (immediate || prefersReducedMotion) {
          playGachaSfx('rarity6');
          return;
        }
        // 起手轻扬预兆音 → 连续翻弧落地瞬间触发传说重击和弦与震撼震屏，全程零停顿
        playGachaSfx('upgrade');
        scheduleTimer(() => {
          playGachaSfx('rarity6');
        }, 720);
        scheduleTimer(() => {
          revealGridRef.current?.animate?.(
            [
              { transform: 'translate(0, 0) rotate(0deg)' },
              { transform: 'translate(10px, -8px) rotate(0.75deg)', offset: 0.16 },
              { transform: 'translate(-9px, 7px) rotate(-0.65deg)', offset: 0.34 },
              { transform: 'translate(6px, -4px) rotate(0.4deg)', offset: 0.54 },
              { transform: 'translate(-3px, 2px) rotate(-0.2deg)', offset: 0.76 },
              { transform: 'translate(0, 0) rotate(0deg)' },
            ],
            { duration: 520, easing: 'ease-out' },
          );
        }, 880);
      } else {
        // 5★ 及以下统一使用翻牌音效且不触发震屏，震动与专属音效仅保留给 6★
        if (immediate || prefersReducedMotion || rarity < 5) {
          playGachaSfx('flip');
        } else {
          scheduleTimer(() => {
            playGachaSfx('flip');
          }, 130);
        }
      }
    },
    [prefersReducedMotion, scheduleTimer],
  );

  const commitSlotReveal = useCallback(
    (index: number, instant = false) => {
      const current = pendingRef.current;
      if (!current || current.revealedSlots[index]) return;
      const cardId = current.outcome.results[index];
      const rarity = rarityOf(cardId);
      flippingSlotsRef.current.delete(index);
      triggerRarityFeedback(rarity, instant);

      setPending((prev) => {
        if (!prev) return prev;
        const nextRevealed = prev.revealedSlots.map((v, i) => (i === index ? true : v));
        return {
          ...prev,
          revealedSlots: nextRevealed,
          chargingSlot: prev.chargingSlot === index ? null : prev.chargingSlot,
          upgradeSlot: prev.upgradeSlot === index ? null : prev.upgradeSlot,
          upgradeTier: prev.upgradeSlot === index ? null : prev.upgradeTier,
        };
      });
    },
    [triggerRarityFeedback],
  );

  const runSlotFlipSequence = useCallback(
    (index: number, mode: 'auto' | 'manual', onSettled?: () => void) => {
      const current = pendingRef.current;
      if (!current || current.revealedSlots[index] || flippingSlotsRef.current.has(index)) {
        onSettled?.();
        return;
      }

      const rarity = rarityOf(current.outcome.results[index]);
      // 取消翻牌前摇晃卡顿等待：触发即刻进入连续 3D 翻弧（6★ 1.22s、5★ 0.68s 稍快、低星 0.56s）
      commitSlotReveal(index, false);

      if (onSettled) {
        const settleAfterFlipMs = prefersReducedMotion
          ? 70
          : mode === 'auto'
            ? rarity >= 6
              ? 1320
              : rarity === 5
                ? 600
                : 300
            : rarity >= 6
              ? 1100
              : rarity === 5
                ? 500
                : 240;
        scheduleAutoTimer(onSettled, settleAfterFlipMs);
      }
    },
    [commitSlotReveal, prefersReducedMotion, scheduleAutoTimer],
  );

  const stepAutoSequence = useCallback(() => {
    const current = pendingRef.current;
    if (!current || !current.autoPlaying) return;
    const nextIndex = current.revealedSlots.findIndex(
      (revealed, idx) => !revealed && !flippingSlotsRef.current.has(idx),
    );
    if (nextIndex === -1) {
      setPending((prev) => (prev ? { ...prev, autoPlaying: false } : prev));
      return;
    }

    runSlotFlipSequence(nextIndex, 'auto', () => {
      stepAutoSequence();
    });
  }, [runSlotFlipSequence]);

  const handleManualFlipSlot = (index: number) => {
    const current = pendingRef.current;
    if (!current || current.revealedSlots[index] || flippingSlotsRef.current.has(index)) return;
    clearAutoTimer();
    runSlotFlipSequence(index, 'manual', () => {
      if (pendingRef.current?.autoPlaying) {
        stepAutoSequence();
      }
    });
  };

  const handleToggleAutoPlay = () => {
    const current = pendingRef.current;
    if (!current) return;
    const isComplete = current.revealedSlots.every(Boolean);
    if (isComplete) return;
    playTacticalSfx('click');
    if (current.autoPlaying) {
      clearAutoTimer();
      setPending((prev) => (prev ? { ...prev, autoPlaying: false } : prev));
    } else {
      setPending((prev) => (prev ? { ...prev, autoPlaying: true } : prev));
      scheduleAutoTimer(() => {
        stepAutoSequence();
      }, 60);
    }
  };

  const handleTearPack = useCallback(() => {
    const current = pendingRef.current;
    if (!current || current.packStage !== 'sealed') return;

    const maxRarity = Math.max(...current.outcome.results.map((id) => rarityOf(id)));
    const count = current.outcome.results.length;

    if (prefersReducedMotion) {
      playGachaSfx('packBurst', maxRarity);
      playGachaSfx(maxRarity >= 6 ? 'rarity6' : 'flip', maxRarity);
      setPending((prev) => (prev ? { ...prev, packStage: 'cards' } : prev));
      return;
    }

    clearAllTimers();
    playGachaSfx('packTear', maxRarity);
    setPending((prev) => (prev ? { ...prev, packStage: 'tearing' } : prev));

    // 撕拉封条后约 220ms 爆出整包最高稀有度光芒，同时依据最高稀有度先播放一次翻卡音效增强获得感
    scheduleTimer(() => {
      playGachaSfx('packBurst', maxRarity);
      playGachaSfx(maxRarity >= 6 ? 'rarity6' : 'flip', maxRarity);
      setPending((prev) => (prev ? { ...prev, packStage: 'bursting' } : prev));

      const burstHoldMs = maxRarity >= 6 ? 920 : maxRarity === 5 ? 700 : 540;
      scheduleTimer(() => {
        setPending((prev) => (prev ? { ...prev, packStage: 'dealing' } : prev));

        const staggerMs = count === 1 ? 0 : 58;
        for (let i = 0; i < count; i += 1) {
          scheduleTimer(() => {
            playGachaSfx('packDeal', maxRarity);
          }, i * staggerMs);
        }

        const dealSettleMs = count === 1 ? 380 : count * staggerMs + 340;
        scheduleTimer(() => {
          setPending((prev) => (prev ? { ...prev, packStage: 'cards' } : prev));
        }, dealSettleMs);
      }, burstHoldMs);
    }, 220);
  }, [clearAllTimers, prefersReducedMotion, scheduleTimer]);

  const handleRevealAll = (instant = true) => {
    const current = pendingRef.current;
    if (!current) return;
    clearAllTimers();
    flippingSlotsRef.current.clear();

    let highestUnrevealedRarity = 0;
    current.outcome.results.forEach((cardId, idx) => {
      if (!current.revealedSlots[idx]) {
        highestUnrevealedRarity = Math.max(highestUnrevealedRarity, rarityOf(cardId));
      }
    });
    if (highestUnrevealedRarity > 0) {
      triggerRarityFeedback(highestUnrevealedRarity, true);
    }

    setPending((prev) =>
      prev
        ? {
            ...prev,
            packStage: 'cards',
            revealedSlots: prev.revealedSlots.map(() => true),
            chargingSlot: null,
            upgradeSlot: null,
            upgradeTier: null,
            instantReveal: instant,
            autoPlaying: false,
          }
        : prev,
    );
  };

  const pull = (count: 1 | 10) => {
    const current = getActiveCollection();
    const cost = count === 10 ? DEFAULT_POOL.cost.ten : DEFAULT_POOL.cost.single;
    if (current.currency.originite < cost) {
      playTacticalSfx('alert');
      setNotice(
        `合成玉不足：本次需要 ${cost}，当前 ${current.currency.originite}，还差 ${cost - current.currency.originite}。完成对局可获得合成玉。`,
      );
      return;
    }

    clearAllTimers();
    flippingSlotsRef.current.clear();

    const seed = Math.floor(Math.random() * 2 ** 31);
    const outcome = performPull({
      owned: current.owned,
      since6Star: current.pity[DEFAULT_POOL.poolId]?.since6Star ?? 0,
      membersByRarity,
      economy,
      count,
      seed,
    });

    // 记录逐抽收录/重复转化快照，确保演出底部标注与真实落库一致
    const simOwned: Record<string, number> = { ...current.owned };
    const slotStatuses: SlotPullStatus[] = outcome.results.map((cardId) => {
      const before = simOwned[cardId] ?? 0;
      if (before >= 2) {
        const rarKey = String(CARD_BY_ID.get(cardId)?.rarity ?? 3) as keyof typeof economy.conversion;
        return {
          isNew: false,
          afterCount: 2,
          convertedOriginite: economy.conversion[rarKey] ?? 0,
        };
      }
      const after = before + 1;
      simOwned[cardId] = after;
      return {
        isNew: before === 0,
        afterCount: after,
        convertedOriginite: 0,
      };
    });

    const updated = applyPullOutcome(outcome, DEFAULT_POOL.poolId, seed, count);
    const balanceBeforeSettlement = updated.currency.originite - outcome.originiteGained;
    slotRefs.current = [];
    setStreamBeams([]);
    setSlotRollDigits(null);
    setSettlementPulse(false);
    setSettledDelta(0);
    setCollection(updated);
    setDisplayBalance(balanceBeforeSettlement);
    playGachaSfx('summon');

    // 先进入 Alpha 包风格封包待撕开阶段 → 撕开亮出最高稀有度光芒 → 顺次展卡进入手动翻卡
    setPending({
      outcome,
      seed,
      packStage: 'sealed',
      revealedSlots: outcome.results.map(() => false),
      chargingSlot: null,
      upgradeSlot: null,
      upgradeTier: null,
      instantReveal: false,
      slotStatuses,
      autoPlaying: false,
      balanceBeforeSettlement,
      settlementPhase: 'idle',
    });
    setNotice(null);
  };

  const since6Star = collection.pity[DEFAULT_POOL.poolId]?.since6Star ?? 0;
  const pityPercent = Math.min(100, Math.round((since6Star / DEFAULT_POOL.pity.hardPityAt) * 100));
  const balance = collection.currency.originite;
  const singleCost = DEFAULT_POOL.cost.single;
  const tenCost = DEFAULT_POOL.cost.ten;
  const revealedCount = pending ? pending.revealedSlots.filter(Boolean).length : 0;
  const allRevealed = pending !== null && revealedCount >= pending.outcome.results.length;
  const conversionTotal = pending?.outcome.originiteGained ?? 0;
  const maxResultRarity = pending ? Math.max(...pending.outcome.results.map((id) => rarityOf(id))) : 0;
  const isSinglePull = pending?.outcome.results.length === 1;

  const convertedSummaries = useMemo<readonly ConvertedSummaryItem[]>(() => {
    if (!pending || pending.outcome.conversions.length === 0) return [];
    const grouped = new Map<string, ConvertedSummaryItem>();
    for (const conv of pending.outcome.conversions) {
      const def = CARD_BY_ID.get(conv.cardId);
      const existing = grouped.get(conv.cardId);
      if (existing) {
        grouped.set(conv.cardId, {
          ...existing,
          count: existing.count + 1,
          totalOriginite: existing.totalOriginite + conv.originite,
        });
      } else {
        grouped.set(conv.cardId, {
          cardId: conv.cardId as CardFrameCardId,
          name: def?.card_name_zh ?? conv.cardId,
          rarity: def?.rarity ?? 4,
          count: 1,
          totalOriginite: conv.originite,
        });
      }
    }
    return Array.from(grouped.values()).sort(
      (a, b) => b.totalOriginite - a.totalOriginite || b.rarity - a.rarity,
    );
  }, [pending]);

  // 在玩家点击确认后执行三段式结算演出：重复卡化作合成玉 → 每张卡独立弧形光路精准汇入余额数字 → 无边框老虎机数字快速滚动定格 → 回到初始抽卡界面形成闭环
  const handleConfirmSettlement = useCallback(() => {
    const current = pendingRef.current;
    if (!current || current.settlementPhase !== 'idle' || !current.revealedSlots.every(Boolean)) {
      return;
    }

    const gained = current.outcome.originiteGained;
    const finalBalance = current.balanceBeforeSettlement + gained;

    if (gained <= 0 || prefersReducedMotion) {
      playGachaSfx('coinSettle');
      setDisplayBalance(finalBalance);
      setSlotRollDigits(null);
      setStreamBeams([]);
      if (gained > 0) {
        setSettledDelta(gained);
        setSettlementPulse(true);
        scheduleTimer(() => {
          setSettlementPulse(false);
          setSettledDelta(0);
        }, 900);
      }
      setPending(null);
      return;
    }

    clearSlotRaf();
    setStreamBeams([]);
    // 阶段 1：每张重复卡转化为合成玉光徽
    playGachaSfx('coinSettle');
    setPending((prev) => (prev ? { ...prev, settlementPhase: 'converting' } : prev));

    // 阶段 2：为每张转化卡牌测算独立弧形光路，精准指向顶部「合成玉」数值并逐束发射
    scheduleTimer(() => {
      const containerRect = streamStageRef.current?.getBoundingClientRect() ?? null;
      const balanceRect = balanceNumberRef.current?.getBoundingClientRect() ?? null;
      const slotRects = current.slotStatuses.map(
        (_, idx) => slotRefs.current[idx]?.getBoundingClientRect() ?? null,
      );
      const beams = computeStreamBeams({
        containerRect,
        balanceRect,
        slotStatuses: current.slotStatuses,
        slotRects,
      });
      setStreamBeams(beams);
      playGachaSfx('dataStream');
      setPending((prev) => (prev ? { ...prev, settlementPhase: 'streaming' } : prev));
    }, 480);

    // 阶段 3：顶部余额数值无边框如老虎机般快速滚动 1.5 秒并逐位锁定，随后回到初始抽卡界面形成闭环
    scheduleTimer(() => {
      setStreamBeams([]);
      setPending((prev) => (prev ? { ...prev, settlementPhase: 'rolling' } : prev));
      setSettledDelta(gained);
      setSettlementPulse(true);

      const targetStr = String(finalBalance);
      const rollDurationMs = 1500;
      const startTs = performance.now();
      let lastRollStepTs = 0;
      let lastTickSoundTs = 0;
      let lastLockedCount = 0;

      const stepRoll = (now: number) => {
        const elapsed = now - startTs;
        const progress = Math.min(1, elapsed / rollDurationMs);

        if (progress >= 1) {
          setSlotRollDigits(null);
          setDisplayBalance(finalBalance);
          playGachaSfx('coinSettle');
          setPending((prev) => (prev ? { ...prev, settlementPhase: 'done' } : prev));
          scheduleTimer(() => {
            setPending(null);
          }, 420);
          scheduleTimer(() => {
            setSettlementPulse(false);
            setSettledDelta(0);
          }, 1100);
          slotRafRef.current = null;
          return;
        }

        if (now - lastRollStepTs >= 38) {
          lastRollStepTs = now;
          const lockProgress = Math.max(0, (progress - 0.36) / 0.62);
          const lockedCount = Math.min(
            targetStr.length,
            Math.floor(lockProgress * targetStr.length),
          );

          if (lockedCount > lastLockedCount) {
            lastLockedCount = lockedCount;
            playGachaSfx('slotTick', 5, 0.75 + lockedCount * 0.06);
          } else if (now - lastTickSoundTs >= 92) {
            lastTickSoundTs = now;
            playGachaSfx('slotTick', 3, progress * 0.6);
          }

          const nextCells: SlotDigitCell[] = [];
          for (let i = 0; i < targetStr.length; i += 1) {
            if (i < lockedCount) {
              nextCells.push({ char: targetStr[i]!, locked: true });
            } else {
              const seedStep = Math.floor(elapsed / 38) + i * 3;
              const spinDigit = String((seedStep * 7 + i * 5) % 10);
              nextCells.push({ char: spinDigit, locked: false });
            }
          }
          setSlotRollDigits(nextCells);
          setDisplayBalance(
            Math.round(current.balanceBeforeSettlement + gained * Math.min(1, progress * 1.1)),
          );
        }

        slotRafRef.current = window.requestAnimationFrame(stepRoll);
      };

      slotRafRef.current = window.requestAnimationFrame(stepRoll);
    }, 1160);
  }, [clearSlotRaf, prefersReducedMotion, scheduleTimer]);

  const renderFlipSlot = (cardId: CardFrameCardId, index: number, slot?: SlotPullStatus) => {
    const definition = CARD_BY_ID.get(cardId) as UiCardDefinition | undefined;
    const rarity = definition?.rarity ?? 0;
    const isRevealed = pending?.revealedSlots[index] ?? false;
    const isCharging = pending?.chargingSlot === index;
    const isUpgrading = pending?.upgradeSlot === index;
    const upgradeTier = isUpgrading ? pending?.upgradeTier : null;

    const cardBackAura: CardBackAura =
      upgradeTier === 'rainbow'
        ? 'rainbow'
        : upgradeTier === 'gold'
          ? 'gold'
          : isCharging
            ? 'standard'
            : 'none';

    const showSixStarVfx = isRevealed && rarity >= 6 && !prefersReducedMotion && !pending?.instantReveal;
    const showFiveStarVfx = isRevealed && rarity === 5 && !prefersReducedMotion && !pending?.instantReveal;
    const isDealing = pending?.packStage === 'dealing' && !prefersReducedMotion;
    const dealDelayMs = isSinglePull ? 0 : index * 58;

    const beamSpec = streamBeams.find((b) => b.slotIndex === index);

    return (
      <div
        key={`${cardId}-${index}`}
        ref={(el) => {
          slotRefs.current[index] = el;
        }}
        data-testid={`gacha-card-slot-${index}`}
        className={`relative flex flex-col gap-1.5 ${isDealing ? 'gacha-card-deal' : ''}`}
        style={isDealing ? ({ '--deal-delay': `${dealDelayMs}ms` } as React.CSSProperties) : undefined}
      >
        <div
          className={`gacha-flip-scene relative w-full aspect-[2/3] ${
            isSinglePull ? 'min-h-[300px]' : 'min-h-[192px]'
          }`}
        >
          {/* 信号升格冲击光环（5★ / 6★ 保持翻开模式并强化升格预兆） */}
          {!prefersReducedMotion && isUpgrading && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -inset-2 z-20 border-2 gacha-upgrade-ring ${
                upgradeTier === 'rainbow'
                  ? 'border-amber-200 shadow-[0_0_28px_rgba(251,191,36,0.88),0_0_46px_rgba(249,115,22,0.55)]'
                  : 'border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.6)]'
              }`}
            />
          )}

          {/* 信号升格悬浮提示 */}
          {isUpgrading && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 z-30 px-2 py-0.5 text-[9px] font-mono font-black tracking-wider whitespace-nowrap border shadow-md ${
                upgradeTier === 'rainbow'
                  ? 'bg-amber-950/95 border-amber-300 text-amber-200 light:bg-amber-600 light:border-amber-200 light:text-white'
                  : 'bg-amber-950/90 border-amber-400 text-amber-300 light:bg-amber-500 light:border-amber-200 light:text-white'
              }`}
            >
              {upgradeTier === 'rainbow' ? '★6 传说金光降临' : '★5 金色信号响应'}
            </div>
          )}

          {/* 5★ 资深卡牌翻弧轨迹拖影与金色粒子（随 3D 翻弧飞散，无震屏） */}
          {showFiveStarVfx && (
            <div
              aria-hidden="true"
              data-testid={`gacha-5star-arc-vfx-${index}`}
              className="pointer-events-none absolute -inset-4 z-30 overflow-visible"
            >
              <div className="absolute inset-2 gacha-flip-ghost-5" />
              <div className="absolute inset-y-4 -inset-x-3 gacha-arc-trail-5-a" />
              <div className="absolute inset-y-8 -inset-x-5 gacha-arc-trail-5-b" />
              {FIVE_STAR_ARC_PARTICLES.map((p, pIdx) => (
                <span
                  key={pIdx}
                  className={`absolute rounded-full -translate-x-1/2 -translate-y-1/2 ${p.sizeCls} gacha-arc-particle-5`}
                  style={
                    {
                      left: p.left,
                      top: p.top,
                      '--px': p.px,
                      '--py': p.py,
                      '--pdelay': p.delay,
                      '--pdur': p.dur,
                      '--ps': pIdx % 2 === 0 ? '1.1' : '0.85',
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          {/* 6★ 炉石传说级翻开特效外层（3D 翻弧轨迹金光拖影、双重残影、冲击波环与散射金色粒子） */}
          {showSixStarVfx && (
            <div
              aria-hidden="true"
              data-testid={`gacha-legend-vfx-${index}`}
              className="pointer-events-none absolute -inset-5 z-30 overflow-visible"
            >
              {/* 翻动过程中的金光拖影与双重残影 */}
              <div className="absolute inset-3 gacha-legend-trail-afterimage" />
              <div className="absolute inset-3 gacha-legend-trail-afterimage-2" />
              <div className="absolute inset-y-4 -inset-x-4 gacha-legend-trail-ribbon-1" />
              <div className="absolute inset-y-8 -inset-x-6 gacha-legend-trail-ribbon-2" />

              {/* 撞击瞬间的强烈金光爆发与冲击波环 */}
              <div className="absolute -inset-4 gacha-legend-flash" />
              <div className="absolute inset-2 gacha-legend-shockwave" />
              <div className="absolute inset-1 gacha-legend-shockwave-2" />

              {/* 沿翻开轨迹甩出并四散的金色圆形光尘粒子 */}
              {LEGENDARY_PARTICLES.map((p, pIdx) => (
                <span
                  key={pIdx}
                  className={`absolute rounded-full -translate-x-1/2 -translate-y-1/2 ${p.sizeCls} gacha-legend-particle`}
                  style={
                    {
                      left: p.left,
                      top: p.top,
                      '--px': p.px,
                      '--py': p.py,
                      '--pdelay': p.delay,
                      '--pdur': p.dur,
                      '--ps': pIdx % 3 === 0 ? '1.25' : '0.95',
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          <div
            className="gacha-flip-inner w-full h-full"
            data-rarity={String(rarity)}
            data-flipped={isRevealed ? 'true' : 'false'}
            data-charging={isCharging ? 'true' : 'false'}
            data-instant={pending?.instantReveal ? 'true' : 'false'}
          >
            {/* 正面（0deg，未翻开）：罗德岛制药故障风卡背 + 炉石式背面边缘漏光 */}
            <div className="gacha-flip-face gacha-flip-front">
              <RhodesCardBack
                aura={cardBackAura}
                rarityLeak={rarity}
                charging={isCharging}
                interactive={!isRevealed}
                label={`点击翻开第 ${index + 1} 张卡背`}
                onClick={() => handleManualFlipSlot(index)}
              />
            </div>

            {/* 背面（180deg，翻开后）：保留按星级递增的常驻边缘隐隐微光 + 5★/6★ 揭示演出 */}
            <div className="gacha-flip-face gacha-flip-back">
              {isRevealed && (
                <div
                  className="relative w-full h-full"
                  data-testid={`gacha-revealed-card-${index}`}
                >
                  {/* 翻开后常驻未裁切边缘光芒（强度按星级递增：3★ < 4★ < 5★ < 6★） */}
                  <div
                    aria-hidden="true"
                    data-testid={`gacha-revealed-glow-${index}`}
                    data-glow-rarity={String(rarity)}
                    className={`pointer-events-none absolute z-0 ${
                      rarity >= 6
                        ? '-inset-3 gacha-revealed-glow-6'
                        : rarity === 5
                          ? '-inset-2 gacha-revealed-glow-5'
                          : rarity === 4
                            ? '-inset-1.5 gacha-revealed-glow-4'
                            : '-inset-1 gacha-revealed-glow-3'
                    }`}
                  />
                  <CardFrame
                    cardId={cardId}
                    definition={definition}
                    variant={isSinglePull ? 'preview' : 'deck'}
                    interactive
                    onClick={() => {
                      if (definition) setInspectCard(definition);
                    }}
                    className={`relative z-10 w-full h-full ${isSinglePull ? '!max-w-none !min-h-0' : '!min-h-0'}`}
                  />
                  {/* 5★ 继承原 6★ 爆发光斑 + 光柱 + 扫光 */}
                  {showFiveStarVfx && (
                    <div
                      aria-hidden="true"
                      data-testid={`gacha-5star-vfx-${index}`}
                      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
                    >
                      <div className="absolute inset-0 gacha-burst-5 bg-[radial-gradient(circle_at_50%_40%,rgba(255,236,160,0.88),rgba(245,185,66,0.45)_45%,transparent_72%)]" />
                      <div className="absolute inset-x-2 inset-y-0 gacha-beam-5 bg-gradient-to-b from-amber-200/85 via-amber-400/30 to-transparent" />
                      <div className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent gacha-sweep" />
                    </div>
                  )}
                  {/* 6★ 卡面本体光柱 + 双重强扫光 */}
                  {showSixStarVfx && (
                    <>
                      <div className="absolute inset-0 z-10 pointer-events-none gacha-burst-6 bg-[radial-gradient(circle_at_50%_40%,rgba(255,250,210,0.95),rgba(251,191,36,0.6)_46%,transparent_74%)]" />
                      <div className="absolute inset-x-1 inset-y-0 z-10 pointer-events-none gacha-beam-6 bg-gradient-to-b from-amber-100/95 via-amber-400/45 to-transparent" />
                      <div className="absolute inset-0 overflow-hidden pointer-events-none z-10">
                        <div className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-amber-100/75 to-transparent gacha-sweep-6" />
                        <div className="absolute inset-y-0 w-1/4 bg-gradient-to-r from-transparent via-white/65 to-transparent gacha-sweep-echo" />
                      </div>
                    </>
                  )}
                  {/* 确认结算后：重复卡转化为合成玉并化作粒子上涌汇入余额 */}
                  {slot &&
                    slot.convertedOriginite > 0 &&
                    (pending?.settlementPhase === 'converting' || pending?.settlementPhase === 'streaming') && (
                      <div
                        data-testid={`gacha-slot-morph-${index}`}
                        className="gacha-dup-morph pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-gradient-to-t from-emerald-950/90 via-[#0d191e]/80 to-amber-950/75 light:from-emerald-100/90 light:via-white/85 light:to-amber-100/80 border border-emerald-400/80"
                      >
                        <div
                          className={`flex flex-col items-center gap-1 ${
                            pending?.settlementPhase === 'streaming' ? 'gacha-slot-orb-launch' : 'gacha-dup-orb-badge'
                          }`}
                          style={
                            pending?.settlementPhase === 'streaming'
                              ? ({
                                  '--stream-delay': `${beamSpec?.delayMs ?? (index % 5) * 52}ms`,
                                  '--orb-tx': `${beamSpec?.orbTx ?? 0}px`,
                                  '--orb-ty': `${beamSpec?.orbTy ?? -210}px`,
                                } as React.CSSProperties)
                              : undefined
                          }
                        >
                          <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-300/80 flex items-center justify-center shadow-[0_0_18px_rgba(52,211,153,0.75)]">
                            <OrundumIcon size="md" />
                          </div>
                          <span className="px-1.5 py-0.5 text-[11px] font-mono font-black text-amber-200 bg-black/65 border border-amber-400/60 light:text-amber-800 light:bg-white/95 light:border-amber-500 tabular-nums">
                            +{slot.convertedOriginite}
                          </span>
                        </div>
                      </div>
                    )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 翻开后的收录 / 转化状态脚标 */}
        <div className="min-h-[16px] text-center text-[10px] font-mono leading-none tabular-nums">
          {isRevealed && slot ? (
            slot.convertedOriginite > 0 ? (
              <span className="text-emerald-300 light:text-emerald-700">
                {pending?.settlementPhase === 'done'
                  ? `已汇入 +${slot.convertedOriginite} 玉`
                  : `重复转化 +${slot.convertedOriginite} 玉`}
              </span>
            ) : slot.isNew ? (
              <span className="text-amber-300 light:text-amber-700 font-bold">新收录 · 1/2</span>
            ) : (
              <span className="text-sky-300 light:text-sky-700">持有 +1 · {slot.afterCount}/2</span>
            )
          ) : (
            <span className="text-slate-500 light:text-slate-600">
              {isCharging ? '解析中…' : `#${index + 1}`}
            </span>
          )}
        </div>
      </div>
    );
  };

  const settlementPhase = pending?.settlementPhase ?? 'idle';
  const isSettlingAnimation =
    settlementPhase === 'converting' ||
    settlementPhase === 'streaming' ||
    settlementPhase === 'rolling';

  return (
    <div className="relative min-h-screen w-full bg-[#12161b] text-[#e8e9e6] light:bg-[#eef2f6] light:text-slate-900 flex flex-col items-center justify-center p-3 sm:p-6 select-none overflow-hidden">
      <ScenicBackdrop
        scene="terra-landscape"
        fade="diagonal-tr"
        opacityClassName="opacity-[0.58] light:opacity-[0.36]"
        tint="radial-gradient(circle at 76% 24%, rgba(229,165,43,0.16) 0%, transparent 58%)"
      />
      <Panel
        variant="raised"
        cornerCut="lg"
        scanlines
        className="relative z-10 w-full max-w-4xl border border-[#4a555b]/80 bg-[#161b22]/74 light:border-[#c5d0dd]/85 light:bg-white/78 backdrop-blur-md shadow-2xl light:shadow-[0_18px_48px_rgba(15,23,42,0.12)] flex flex-col overflow-hidden"
      >
        <div ref={streamStageRef} className="relative flex flex-col">
          {/* 每张转化为合成玉的卡牌各自生成一条弧形光路，精准射向顶部余额数字 */}
          {settlementPhase === 'streaming' && !prefersReducedMotion && streamBeams.length > 0 && (
            <svg
              aria-hidden="true"
              data-testid="gacha-data-stream"
              className="pointer-events-none absolute inset-0 z-30 w-full h-full overflow-visible"
            >
              <defs>
                <linearGradient id="gachaStreamGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#34d399" stopOpacity="0.95" />
                  <stop offset="52%" stopColor="#67e8f9" stopOpacity="0.98" />
                  <stop offset="100%" stopColor="#fbbf24" stopOpacity="1" />
                </linearGradient>
              </defs>
              {streamBeams.map((beam) => {
                const pathD = `M ${beam.startX} ${beam.startY} Q ${beam.ctrlX} ${beam.ctrlY} ${beam.targetX} ${beam.targetY}`;
                const delayStyle = { '--stream-delay': `${beam.delayMs}ms` } as React.CSSProperties;
                return (
                  <g
                    key={beam.slotIndex}
                    data-testid={`gacha-stream-path-${beam.slotIndex}`}
                    style={delayStyle}
                  >
                    <path
                      d={pathD}
                      fill="none"
                      stroke="url(#gachaStreamGrad)"
                      strokeWidth="2.5"
                      strokeOpacity="0.38"
                      className="gacha-stream-rail-path"
                    />
                    <path
                      d={pathD}
                      pathLength={100}
                      fill="none"
                      stroke="url(#gachaStreamGrad)"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      className="gacha-stream-pulse-path"
                    />
                    <path
                      d={pathD}
                      pathLength={100}
                      fill="none"
                      stroke="#fef3c7"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      className="gacha-stream-core-path"
                    />
                    <circle
                      cx={beam.targetX}
                      cy={beam.targetY}
                      r="8"
                      fill="#fbbf24"
                      fillOpacity="0.45"
                      className="gacha-balance-converge-flare"
                    />
                  </g>
                );
              })}
            </svg>
          )}

          {/* Terminal Header */}
          <div className="relative flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-[#14171a]/76 border-b border-[#363f45]/80 light:bg-slate-50/76 light:border-slate-200/80 overflow-hidden">
            <ScenicBannerLayer
              scene="lungmen-night"
              fade="right"
              opacityClassName="opacity-35 light:opacity-18"
              tint="radial-gradient(circle at 80% 45%, rgba(229,165,43,0.16) 0%, transparent 58%)"
            />
            <div className="relative z-10 flex items-center gap-2 sm:gap-3">
              <Button variant="ghost" size="sm" onClick={onBack} className="text-xs px-2 sm:px-3">
                ◀ 返回
              </Button>
              <span className="w-1.5 h-5 bg-[#e5a52b] light:bg-amber-600" />
              <div>
                <h2 className="text-sm sm:text-base font-black tracking-widest text-slate-100 light:text-slate-900 uppercase m-0 leading-tight">
                  干员寻访 · RECRUITMENT
                </h2>
                <span className="text-[10px] font-mono text-slate-400 light:text-slate-600 tracking-wider tabular-nums">
                  6★ 基础 2% · 51 抽起递增 · 99 抽必出
                </span>
              </div>
            </div>
            <div className="relative z-10 flex flex-wrap items-center gap-2.5 text-xs font-mono tabular-nums">
              {isTest && (
                <span className="text-[9px] font-black text-rose-300 bg-rose-950/70 border border-rose-500/60 light:text-rose-700 light:bg-rose-50 light:border-rose-300 px-1.5 py-0.5">
                  TEST
                </span>
              )}
              <span className="text-slate-400 light:text-slate-600">
                账户 <strong className="text-slate-200 light:text-slate-900">{accountName}</strong> · 已收录 {ownedSpeciesCount}/{DEMO_CARDS.length}
              </span>
              <span
                data-testid="gacha-balance-display"
                aria-label={`合成玉 ${displayBalance}`}
                className={`relative inline-flex items-center gap-1.5 text-amber-300 light:text-amber-700 font-bold transition-colors ${
                  settlementPulse && !prefersReducedMotion ? 'gacha-balance-pop' : ''
                }`}
              >
                <OrundumIcon size="sm" />
                {slotRollDigits ? (
                  <span ref={balanceNumberRef} className="inline-flex items-baseline gap-1">
                    <span>合成玉</span>
                    <span
                      data-testid="gacha-slot-digits"
                      className="inline-flex items-baseline gap-[0.5px] font-mono font-bold tracking-tight tabular-nums"
                    >
                      {slotRollDigits.map((cell, idx) => (
                        <span
                          key={idx}
                          className={`inline-block w-[0.62em] text-center ${
                            cell.locked
                              ? 'text-emerald-300 light:text-emerald-700 gacha-slot-digit-locked'
                              : 'text-amber-200 light:text-amber-700 gacha-slot-digit-spinning'
                          }`}
                        >
                          {cell.char}
                        </span>
                      ))}
                    </span>
                  </span>
                ) : (
                  <span ref={balanceNumberRef}>合成玉 {displayBalance}</span>
                )}
                {settlementPulse && settledDelta > 0 && (
                  <span
                    data-testid="gacha-balance-delta"
                    className="ml-1 px-1.5 py-0.5 text-[10px] font-mono font-black bg-emerald-500/20 border border-emerald-400/70 text-emerald-200 light:bg-emerald-50 light:border-emerald-400 light:text-emerald-700 gacha-balance-delta-float"
                  >
                    +{settledDelta}
                  </span>
                )}
              </span>
              {onOpenDeckEditor && (
                <Button variant="outline" size="sm" onClick={onOpenDeckEditor} className="text-xs">
                  编制卡组
                </Button>
              )}
            </div>
          </div>

          {/* Body */}
          <div className="relative p-4 sm:p-5 space-y-4 bg-gradient-to-b from-[#1b2025]/66 to-[#14181c]/74 light:from-slate-50/66 light:to-white/74">
            {notice && (
            <div className="px-3 py-2 bg-rose-950/70 border border-rose-500/60 text-rose-200 light:bg-rose-50 light:border-rose-300 light:text-rose-700 text-xs flex items-center justify-between">
              <span>⚠️ {notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-rose-400 hover:text-white light:text-rose-600 light:hover:text-rose-900 ml-2 cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* Pity Progress & Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[220px]">
              <div className="text-[11px] font-mono text-slate-300 light:text-slate-700 mb-1 tabular-nums">
                6★ 保底进度：{since6Star}/{DEFAULT_POOL.pity.hardPityAt}
                {since6Star >= DEFAULT_POOL.pity.softPityFrom ? ' · 概率提升中' : ''}
                {since6Star > 0 ? ` · 距必出还剩 ${DEFAULT_POOL.pity.hardPityAt - since6Star} 抽` : ''}
              </div>
              <div className="relative h-2 bg-[#0d1117] border border-[#2b353e] light:bg-slate-200 light:border-slate-300 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-700 to-amber-400 light:from-amber-600 light:to-amber-500 transition-all"
                  style={{ width: `${pityPercent}%` }}
                />
                {!prefersReducedMotion && (
                  <div className="absolute inset-y-0 w-1/4 bg-gradient-to-r from-transparent via-white/60 to-transparent gacha-progress-shine pointer-events-none" />
                )}
              </div>
              <div className="text-[10px] font-mono text-slate-500 light:text-slate-600 mt-1 tabular-nums">
                重复转化（满 2 张后）：4★ +{economy.conversion['4']} · 5★ +{economy.conversion['5']} · 6★ +{economy.conversion['6']}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => pull(1)}
                disabled={balance < singleCost || isSettlingAnimation}
                title={balance < singleCost ? `还差 ${singleCost - balance} 合成玉` : undefined}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span>单抽</span>
                  <OrundumIcon size="xs" />
                  <span>{singleCost}</span>
                </span>
              </Button>
              <Button
                variant="primary"
                size="md"
                cornerCut
                onClick={() => pull(10)}
                disabled={balance < tenCost || isSettlingAnimation}
                className="font-bold px-5"
                title={balance < tenCost ? `还差 ${tenCost - balance} 合成玉` : undefined}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span>十连</span>
                  <OrundumIcon size="xs" />
                  <span>{tenCost}</span>
                </span>
              </Button>
            </div>
          </div>

          {/* 彩六 Alpha 包开包阶段 + 顺次展开 + 3D 手动翻卡区 */}
          {pending && (() => {
            const isPackPhase =
              pending.packStage === 'sealed' ||
              pending.packStage === 'tearing' ||
              pending.packStage === 'bursting';
            const packCount: 1 | 10 = pending.outcome.results.length === 10 ? 10 : 1;

            return (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-slate-400 light:text-slate-600 tabular-nums">
                    {isPackPhase
                      ? ''
                      : !allRevealed
                        ? `已翻开 ${revealedCount}/${pending.outcome.results.length}`
                        : '点击卡牌查看属性'}
                  </span>
                  {!allRevealed ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!isPackPhase && !isSinglePull && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleToggleAutoPlay}
                          className="text-[11px]"
                        >
                          {pending.autoPlaying ? '暂停自动翻牌' : '自动依次翻开 ▶'}
                        </Button>
                      )}
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleRevealAll(true)}
                        className="text-[11px] font-bold"
                      >
                        一键翻开 / 跳过动画 ▶▶
                      </Button>
                    </div>
                  ) : (
                    <span className="text-[11px] font-mono font-bold text-amber-300 light:text-amber-700 tabular-nums">
                      {conversionTotal > 0 ? `重复转化 ×${pending.outcome.conversions.length}：+${conversionTotal} 合成玉` : '全部干员已加入库存'}
                    </span>
                  )}
                </div>

                <div
                  ref={revealGridRef}
                  data-testid="gacha-reveal-stage"
                  className={
                    isPackPhase || isSinglePull
                      ? 'relative py-6 px-4 border border-[#2d3845] bg-[#0f141b]/64 light:border-slate-300 light:bg-slate-200/58 backdrop-blur-sm flex flex-col items-center justify-center'
                      : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4 p-3 sm:p-4 border border-[#2d3845] bg-[#0f141b]/60 light:border-slate-300 light:bg-slate-200/54 backdrop-blur-sm'
                  }
                >
                  {isPackPhase ? (
                    <TacticalPackStage
                      packCount={packCount}
                      maxRarity={maxResultRarity}
                      phase={pending.packStage as PackOpeningPhase}
                      prefersReducedMotion={prefersReducedMotion}
                      onTearPack={handleTearPack}
                    />
                  ) : isSinglePull ? (
                    <div className="relative z-10 w-[206px] sm:w-[228px]">
                      {renderFlipSlot(pending.outcome.results[0], 0, pending.slotStatuses[0])}
                    </div>
                  ) : (
                    pending.outcome.results.map((cardId, index) =>
                      renderFlipSlot(cardId, index, pending.slotStatuses[index]),
                    )
                  )}
                </div>

                {allRevealed && conversionTotal > 0 && (
                  <div
                    data-testid="gacha-conversion-settlement"
                    className="gacha-settle-panel relative overflow-hidden px-3 py-2.5 border border-emerald-500/45 bg-gradient-to-r from-emerald-950/60 via-[#131c22]/78 to-amber-950/50 light:border-emerald-300 light:from-emerald-50/85 light:via-white/85 light:to-amber-50/85 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1.5 font-bold text-emerald-300 light:text-emerald-700">
                        <OrundumIcon size="xs" />
                        <span>
                          {settlementPhase === 'idle'
                            ? '重复干员可转化为合成玉（确认后汇入余额）'
                            : settlementPhase === 'converting'
                              ? '正在将重复干员转化为合成玉…'
                              : settlementPhase === 'streaming'
                                ? '数据流正汇入顶部合成玉余额…'
                                : settlementPhase === 'rolling'
                                  ? '余额数值高速结算中…'
                                  : '合成玉已全部汇入余额'}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-black text-amber-300 light:text-amber-700">
                        <span>+{conversionTotal} 合成玉</span>
                        {settlementPhase === 'streaming' && !prefersReducedMotion && (
                          <span aria-hidden="true" className="inline-flex items-center text-emerald-300 light:text-emerald-600 gacha-settle-stream">
                            ▲
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {convertedSummaries.map((item, idx) => (
                        <span
                          key={item.cardId}
                          style={{ '--settle-delay': `${idx * 55}ms` } as React.CSSProperties}
                          className={`gacha-settle-chip inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono border tabular-nums transition-colors ${
                            settlementPhase === 'converting' || settlementPhase === 'streaming'
                              ? 'border-emerald-400/80 bg-emerald-950/75 text-emerald-100 light:border-emerald-500 light:bg-emerald-50 light:text-emerald-900'
                              : 'border-slate-600/60 bg-slate-900/75 text-slate-200 light:border-slate-300 light:bg-white light:text-slate-800'
                          }`}
                        >
                          <span className={item.rarity >= 6 ? 'text-amber-300 light:text-amber-700 font-bold' : item.rarity === 5 ? 'text-amber-200 light:text-amber-700' : 'text-purple-300 light:text-purple-700'}>
                            {item.name}
                          </span>
                          {item.count > 1 && (
                            <span className="text-slate-400 light:text-slate-500">×{item.count}</span>
                          )}
                          <span className="text-emerald-300 light:text-emerald-700 font-bold">
                            +{item.totalOriginite}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {allRevealed && (
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-0.5">
                    {settlementPhase === 'idle' ? (
                      <Button
                        variant="primary"
                        size="md"
                        cornerCut
                        data-testid="gacha-confirm-settlement-btn"
                        onClick={handleConfirmSettlement}
                        className="font-black px-6 tracking-wider shadow-[0_0_20px_rgba(229,165,43,0.3)]"
                      >
                        {conversionTotal > 0 ? (
                          <span className="inline-flex items-center gap-1.5">
                            <OrundumIcon size="xs" />
                            <span>确认结算 · 收下 +{conversionTotal} 合成玉</span>
                          </span>
                        ) : (
                          '确认完成本轮寻访'
                        )}
                      </Button>
                    ) : settlementPhase === 'done' ? (
                      <span
                        data-testid="gacha-settlement-done-badge"
                        className="px-3 py-1 text-[11px] font-mono font-bold border border-emerald-500/50 bg-emerald-950/55 text-emerald-200 light:border-emerald-300 light:bg-emerald-50 light:text-emerald-700 tabular-nums"
                      >
                        ✓ 已确认入库 · 当前合成玉 {displayBalance}
                      </span>
                    ) : (
                      <span className="px-3 py-1 text-[11px] font-mono font-bold border border-amber-400/50 bg-amber-950/55 text-amber-200 light:border-amber-300 light:bg-amber-50 light:text-amber-800">
                        {settlementPhase === 'converting'
                          ? '正在转化合成玉…'
                          : settlementPhase === 'streaming'
                            ? '数据流汇入余额中…'
                            : '余额滚动结算中…'}
                      </span>
                    )}
                  </div>
                )}

                {allRevealed && maxResultRarity >= 5 && (
                  <div
                    className={`animate-fade-in px-3 py-1.5 border text-center font-black tracking-widest text-sm ${
                      maxResultRarity >= 6
                        ? 'bg-gradient-to-r from-amber-950/80 via-amber-500/25 to-amber-950/80 border-amber-400 text-amber-300 light:from-amber-50/90 light:via-amber-100/90 light:to-amber-50/90 light:border-amber-500 light:text-amber-800 shadow-[0_0_14px_rgba(245,185,66,0.4)]'
                        : 'bg-gradient-to-r from-fuchsia-950/70 via-fuchsia-500/20 to-fuchsia-950/70 border-fuchsia-400/80 text-fuchsia-200 light:from-fuchsia-50/90 light:via-fuchsia-100/90 light:to-fuchsia-50/90 light:border-fuchsia-400 light:text-fuchsia-800'
                    }`}
                  >
                    {maxResultRarity >= 6 ? '★★★★★★ 六星干员，加入作战！' : '★★★★★ 五星干员，加入作战！'}
                  </div>
                )}
              </div>
            );
          })()}

          {!pending && (
            <div className="relative overflow-hidden border border-[#3a4654] bg-[#0e1319] light:border-slate-300 light:bg-slate-100 min-h-[170px] sm:min-h-[196px] flex flex-col justify-end p-4 sm:p-6 shadow-inner">
              <img
                src={headhuntingBannerArt}
                alt="罗德岛标准寻访卡池"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-85 light:opacity-55"
                style={{
                  maskImage: 'linear-gradient(95deg, rgba(0,0,0,0.08) 4%, rgba(0,0,0,0.62) 45%, rgba(0,0,0,1) 82%)',
                  WebkitMaskImage: 'linear-gradient(95deg, rgba(0,0,0,0.08) 4%, rgba(0,0,0,0.62) 45%, rgba(0,0,0,1) 82%)',
                }}
              />
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  background: isLight
                    ? 'linear-gradient(90deg, rgba(255,255,255,0.95) 0%, rgba(248,250,252,0.78) 50%, rgba(248,250,252,0.28) 100%)'
                    : 'linear-gradient(90deg, rgba(11,15,20,0.94) 0%, rgba(11,15,20,0.72) 50%, rgba(11,15,20,0.34) 100%)',
                }}
              />
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="max-w-lg space-y-1.5">
                  <div className="text-[10px] font-mono font-bold tracking-widest text-amber-300 light:text-amber-700 uppercase">
                    {DEFAULT_POOL.label}
                  </div>
                  <div className="text-sm sm:text-base font-black text-white light:text-slate-900 tracking-wide">
                    6★ 基础 2% · 51 抽递增 · 99 抽必出
                  </div>
                  <div className="text-[11px] font-mono text-slate-300 light:text-slate-700 leading-relaxed">
                    同名上限 2 张 · 重复自动转合成玉 · 对局胜 +{economy.battleRewards.win} / 负 +{economy.battleRewards.lose}
                  </div>
                </div>
                {/* 寻访卡包与卡背实样预览 */}
                <div className="hidden sm:flex items-center -space-x-4 shrink-0 pr-1">
                  <div className="w-[68px] aspect-[2/3] -rotate-6 overflow-hidden rounded-[5px] shadow-2xl border border-slate-500/35">
                    <img
                      src={rhodesTacticalPackArt}
                      alt="罗德岛战术寻访卡包"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="w-full h-full object-cover block"
                    />
                  </div>
                  <div className="w-[70px] aspect-[2/3] rotate-6 shadow-xl">
                    <RhodesCardBack />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* History Footer */}
        <div className="px-4 sm:px-5 py-3 bg-[#121518]/78 border-t border-[#313b43]/80 light:bg-slate-50/78 light:border-slate-200/80 text-[10px] font-mono text-slate-400 light:text-slate-600 space-y-1">
          <div className="flex items-center justify-between">
            <span className="tracking-wider tabular-nums">最近寻访记录（{collection.pullHistory.length}/200）</span>
            <Button variant="ghost" size="sm" onClick={onBack}>
              ◀ 返回主菜单
            </Button>
          </div>
          {collection.pullHistory.length === 0 ? (
            <div className="text-slate-600 light:text-slate-400">暂无寻访记录</div>
          ) : (
            collection.pullHistory.slice(0, 5).map((record) => {
              const sixStars = record.results.filter((cardId) => CARD_BY_ID.get(cardId)?.rarity === 6);
              return (
                <div key={record.id} className="flex flex-wrap items-center justify-between gap-2 text-slate-500 light:text-slate-600 tabular-nums">
                  <span>
                    {new Date(record.ts).toLocaleTimeString('zh-CN', { hour12: false })} · {record.count === 10 ? '十连' : '单抽'}
                    {sixStars.length > 0 ? (
                      <span className="text-amber-300 light:text-amber-700 font-bold"> · 6★ {sixStars.map((cardId) => CARD_BY_ID.get(cardId)?.card_name_zh ?? cardId).join('/')}</span>
                    ) : (
                      ' · 无 6★'
                    )}
                  </span>
                  <span>
                    -{record.cost} 玉{record.conversions.length > 0 ? ` · 转化 ×${record.conversions.length} +${record.conversions.reduce((sum, c) => sum + c.originite, 0)} 玉` : ''}
                  </span>
                </div>
              );
            })
          )}
          </div>
        </div>
      </Panel>

      {/* Revealed Card Quick Dossier Modal */}
      <Modal
        isOpen={Boolean(inspectCard)}
        onClose={() => setInspectCard(null)}
        title={inspectCard?.card_name_zh ?? '干员档案'}
        codeName={inspectCard?.card_id}
        size="sm"
        footer={
          <Button variant="secondary" size="sm" onClick={() => setInspectCard(null)}>
            关闭
          </Button>
        }
      >
        {inspectCard && (() => {
          const p = getCardPresentation(inspectCard.card_id);
          const ownedCount = collection.owned[inspectCard.card_id] ?? 0;
          return (
            <div className="space-y-3 text-xs">
              <div className="flex justify-center">
                <CardFrame
                  cardId={inspectCard.card_id}
                  definition={inspectCard}
                  presentation={p}
                  variant="preview"
                  interactive={false}
                  ownedCount={ownedCount}
                  showOwnership
                  className="max-w-[220px] min-h-[260px]"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 light:text-slate-700">
                <Badge variant="class" value={p.profession}>{CLASS_LABEL[p.profession] ?? p.profession}</Badge>
                <span className="text-emerald-300 light:text-emerald-700 font-bold">当前库存：{ownedCount} / 2</span>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

type CardFrameCardId = CardFrameProps['cardId'];
