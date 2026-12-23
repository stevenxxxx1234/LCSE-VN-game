/**
 * Authoritative cultivation-to-spirit progression.
 *
 * The linked component follows cultivation EP × spirit aptitude. The signed
 * offset records an intentional initial spirit setting (including a setting
 * below that linked baseline) and any separately-earned spirit growth. A
 * selected spirit-cultivation technique adds a discrete bonus when cultivation
 * crosses any displayed tier or sub-tier boundary. That bonus is computed from the spirit EP
 * already reached at the boundary; passive spirit training remains a separate
 * source and is added exactly once.
 *
 * V20.72.6 v2 saves retain their signed setup offset during upgrade. Older
 * unmarked saves without an offset keep the historical migration policy: a
 * positive surplus is retained, while an under-linked value is repaired upward.
 */
import { calculateAptitudeDerivedEP, aptitudeGrowthFactor } from './aptitudeRules';
import { MAX_CULTIVATION_TIER, TIER_ENERGY_VALUES } from './numericRulePack';

export const SPIRIT_PROGRESSION_RULESET_V1 = Object.freeze({
  id: 'cultivation-linked-spirit-progression-v1',
  aptitudeFactors: 'APTITUDE_DERIVED_EP_FACTORS_V1',
  independentGrowth: 'active-spirit-technique-only',
});

export const SPIRIT_PROGRESSION_RULESET_V2 = Object.freeze({
  id: 'cultivation-linked-spirit-progression-v2',
  aptitudeFactors: 'APTITUDE_DERIVED_EP_FACTORS_V1',
  initialSetting: 'signed-spirit-ep-progression-offset',
  independentGrowth: 'active-spirit-technique-only',
});

export const SPIRIT_PROGRESSION_RULESET_V3 = Object.freeze({
  id: 'cultivation-linked-spirit-progression-v3',
  aptitudeFactors: 'APTITUDE_DERIVED_EP_FACTORS_V1',
  initialSetting: 'signed-spirit-ep-progression-offset',
  cultivationBreakthrough: 'active-spirit-technique-bonus-on-current-spirit-per-cultivation-tier-crossing',
  independentGrowth: 'active-spirit-technique-only',
});

export const SPIRIT_PROGRESSION_RULESET_V4 = Object.freeze({
  id: 'cultivation-linked-spirit-progression-v4',
  aptitudeFactors: 'APTITUDE_DERIVED_EP_FACTORS_V1',
  initialSetting: 'signed-spirit-ep-progression-offset',
  cultivationBreakthrough: 'active-spirit-technique-bonus-on-current-spirit-per-tier-and-subtier-crossing',
  independentGrowth: 'active-spirit-technique-only',
});

export interface SpiritProgressionReconciliationInput {
  baseCultivationEP: number;
  nextCultivationEP: number;
  baseSpiritEP: number;
  requestedSpiritEP: number;
  baseSpiritAptitudeTier: number;
  nextSpiritAptitudeTier: number;
  hasExistingCharacter: boolean;
  allowIndependentSpiritGrowth: boolean;
  /** V20.72.6 marker: its saved spirit EP may intentionally be below linkage. */
  baseProgressionRuleVersion?: 2 | 4;
  /** Persisted signed offset from the cultivation-linked baseline, when present. */
  baseSpiritEPProgressionOffset?: number;
  /** Carries the offset through new-character preflight/sanitize passes. */
  requestedSpiritEPProgressionOffset?: number;
  /** Validated bonus from the currently selected spirit-cultivation method. */
  spiritGrowthBonusBps?: number;
}

export interface SpiritProgressionReconciliation {
  spiritEP: number;
  spiritEPProgressionOffset: number;
  baseLinkedSpiritEP: number;
  nextLinkedSpiritEP: number;
  retainedIndependentSpiritEP: number;
  requestedIndependentDeltaEP: number;
  cultivationLinkedIncrementEP: number;
  techniqueBreakthroughBonusEP: number;
  cultivationTierBreakthroughCount: number;
}

function nonNegativeFinite(value: number, field: string): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`INVALID_SPIRIT_PROGRESSION_${field.toUpperCase()}`);
  }
  return value;
}

function finiteSignedOffset(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Reconcile spirit EP without allowing stale partial writes to erase growth.
 *
 * For a new character, requestedSpiritEP is the exact initial world-setup
 * choice. For an existing legacy save without the additive offset field, the
 * prior non-negative surplus policy is retained. For characters carrying the
 * offset, the initial choice remains the base and subsequent cultivation
 * growth is accumulated from the current cultivation delta.
 */
export function reconcileSpiritProgression(input: SpiritProgressionReconciliationInput): SpiritProgressionReconciliation {
  const baseCultivationEP = nonNegativeFinite(input.baseCultivationEP, 'BASE_CULTIVATION_EP');
  const nextCultivationEP = nonNegativeFinite(input.nextCultivationEP, 'NEXT_CULTIVATION_EP');
  const baseSpiritEP = nonNegativeFinite(input.baseSpiritEP, 'BASE_SPIRIT_EP');
  const requestedSpiritEP = nonNegativeFinite(input.requestedSpiritEP, 'REQUESTED_SPIRIT_EP');
  const rawBonusBps = input.spiritGrowthBonusBps ?? 0;
  if (!Number.isFinite(rawBonusBps) || rawBonusBps < 0 || rawBonusBps > 5_000) {
    throw new RangeError('INVALID_SPIRIT_PROGRESSION_TECHNIQUE_BONUS');
  }

  const baseLinkedSpiritEP = calculateAptitudeDerivedEP(baseCultivationEP, input.baseSpiritAptitudeTier);
  const nextLinkedSpiritEP = calculateAptitudeDerivedEP(nextCultivationEP, input.nextSpiritAptitudeTier);
  const cultivationGrowthEP = Math.max(0, nextCultivationEP - baseCultivationEP);
  const cultivationLinkedIncrementEP = cultivationGrowthEP * aptitudeGrowthFactor(input.nextSpiritAptitudeTier);

  let baseOffset: number;
  if (input.hasExistingCharacter && finiteSignedOffset(input.baseSpiritEPProgressionOffset)) {
    baseOffset = input.baseSpiritEPProgressionOffset;
  } else if (!input.hasExistingCharacter && finiteSignedOffset(input.requestedSpiritEPProgressionOffset)) {
    baseOffset = input.requestedSpiritEPProgressionOffset;
  } else if (input.hasExistingCharacter) {
    // V20.72.6 explicitly persisted signed under-link offsets via its v2 marker.
    // Preserve that user's selected starting spirit rank during in-place
    // upgrade; only older unmarked saves retain the historical uplift policy.
    baseOffset = (input.baseProgressionRuleVersion === 2 || input.baseProgressionRuleVersion === 4)
      ? baseSpiritEP - baseLinkedSpiritEP
      : Math.max(0, baseSpiritEP - baseLinkedSpiritEP);
  } else {
    // Generic new characters without an explicitly selected spirit realm keep
    // the established aptitude-linked default. World-template characters set
    // requestedSpiritEPProgressionOffset explicitly, so even a selected zero
    // or below-baseline realm is preserved exactly. A positive explicit value
    // from legacy creation callers remains respected.
    baseOffset = requestedSpiritEP > 0 ? requestedSpiritEP - nextLinkedSpiritEP : 0;
  }

  // The ordinary linked component grows continuously with cultivation EP.
  // The selected spirit method adds a second, discrete effect only when the
  // displayed cultivation tier or sub-tier advances. Each bonus is based on the spirit
  // EP already reached at that boundary (including earlier bonuses in the
  // same multi-tier catch-up), rather than on a fixed aptitude multiplier.
  const nextAptitudeFactor = aptitudeGrowthFactor(input.nextSpiritAptitudeTier);
  let spiritAtCurrentCultivation = Math.max(0, calculateAptitudeDerivedEP(baseCultivationEP, input.nextSpiritAptitudeTier) + baseOffset);
  let lastBreakthroughEP = baseCultivationEP;
  let techniqueBreakthroughBonusEP = 0;
  let cultivationTierBreakthroughCount = 0;
  if (input.hasExistingCharacter && input.allowIndependentSpiritGrowth && rawBonusBps > 0 && nextCultivationEP > baseCultivationEP) {
    // Match the game's displayed cultivation progression exactly: each of
    // the 12 cultivation tiers has four displayed stages. getTierFromEP keeps
    // equality in the preceding stage, so the advancement event is the strict
    // crossing from <= threshold to > threshold. This includes the first
    // transition out of the unranked state at EP 0.
    const stageEntryThresholds: number[] = [];
    for (let tier = 1; tier <= MAX_CULTIVATION_TIER; tier += 1) {
      const lower = TIER_ENERGY_VALUES[tier - 1] ?? 0;
      const upper = TIER_ENERGY_VALUES[tier] ?? lower;
      const span = upper - lower;
      for (let completedStages = 0; completedStages < 4; completedStages += 1) {
        stageEntryThresholds.push(lower + span * completedStages / 4);
      }
    }
    for (const threshold of stageEntryThresholds) {
      if (baseCultivationEP > threshold || nextCultivationEP <= threshold) continue;
      // First bring the linked component up to the precise stage boundary,
      // then calculate the equipped technique's percentage from the spirit EP
      // currently reached there. Earlier breakthrough bonuses are compounded
      // into that current value before a later stage is processed.
      spiritAtCurrentCultivation += Math.max(0, threshold - lastBreakthroughEP) * nextAptitudeFactor;
      const bonus = spiritAtCurrentCultivation * rawBonusBps / 10_000;
      if (!Number.isFinite(bonus) || bonus < 0) throw new RangeError('INVALID_SPIRIT_PROGRESSION_BREAKTHROUGH_BONUS');
      techniqueBreakthroughBonusEP += bonus;
      spiritAtCurrentCultivation += bonus;
      lastBreakthroughEP = threshold;
      cultivationTierBreakthroughCount += 1;
    }
  }
  const requestedIndependentDeltaEP = input.hasExistingCharacter && input.allowIndependentSpiritGrowth
    ? Math.max(0, requestedSpiritEP - baseSpiritEP)
    : 0;
  const nextOffset = baseOffset + techniqueBreakthroughBonusEP + requestedIndependentDeltaEP;
  const spiritEP = Math.max(0, nextLinkedSpiritEP + nextOffset);
  if (!Number.isFinite(spiritEP) || !Number.isFinite(nextOffset) || spiritEP < 0) {
    throw new RangeError('INVALID_SPIRIT_PROGRESSION_RESULT');
  }

  return {
    spiritEP,
    spiritEPProgressionOffset: nextOffset,
    baseLinkedSpiritEP,
    nextLinkedSpiritEP,
    retainedIndependentSpiritEP: Math.max(0, nextOffset),
    requestedIndependentDeltaEP,
    cultivationLinkedIncrementEP,
    techniqueBreakthroughBonusEP,
    cultivationTierBreakthroughCount,
  };
}
