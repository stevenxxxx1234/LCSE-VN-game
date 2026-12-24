export const TECHNIQUE_PROGRESSION_RULESET_V2 = Object.freeze({
  id: 'technique-progression-v2',
  version: 2,
  minTier: 1,
  maxTier: 12,
  maxTrainingHours: 24,
  pointsPerRuntimeRank: 100,
  basePointsPerHour: 1,
  enlightenmentBonusBpsPerTier: 1_000,
  rankGapBonusBpsPerTier: 2_000,
  successfulActiveUseCredit: 1,
} as const);

export type TechniqueMasteryRealm = 1 | 2 | 3 | 4 | 5;
export type TechniqueCategory = 'technique' | 'spirit_technique' | 'secret_art';

export interface TechniqueProgressionRecord {
  id?: string;
  category: string;
  subCategory?: string;
  tier: number;
  potentialTier?: number;
  progressionModelVersion?: number;
  proficiency: number;
  subTier?: number;
  masteryRealm?: number;
  uses?: number;
  creditedUseCount?: number;
  qualityTier?: number;
  effectProfile?: Record<string, unknown>;
  effectMode?: 'state' | 'active' | 'passive';
  techniqueModeOrigin?: 'explicit-template' | 'legacy-default';
}

export interface TechniqueCapabilityContext {
  cultivationTier: number;
  spiritTier?: number;
  enlightenmentTier: number;
}

export interface TechniqueRuntimeState {
  model: 'legacy-v1' | 'v2';
  potentialTier: number;
  storedRuntimeTier: number;
  effectiveRuntimeTier: number;
  /** Maximum running rank: min(technique potential, character capability). */
  effectiveCeiling: number;
  /** Character capability rank before applying technique potential. */
  categoryCeiling: number;
  proficiency: number;
  masteryRealm: TechniqueMasteryRealm;
  isAtCapabilityCeiling: boolean;
  isAtPotentialCeiling: boolean;
  needsRolloverPersistence: boolean;
  canTrain: boolean;
}

export interface TechniqueProgressionResult {
  tier: number;
  potentialTier: number;
  proficiency: number;
  masteryRealm: TechniqueMasteryRealm;
  subTier: 1 | 2 | 3 | 4;
  creditedUseCount: number;
  usesCredited: number;
  tierUps: number;
  progressGained: number;
  effectiveCeiling: number;
  needsRolloverPersistence: boolean;
}

function validTier(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= TECHNIQUE_PROGRESSION_RULESET_V2.minTier
    && Number(value) <= TECHNIQUE_PROGRESSION_RULESET_V2.maxTier;
}

function validRankInput(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= TECHNIQUE_PROGRESSION_RULESET_V2.maxTier;
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

function roundHundredth(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function isTechniqueProgressionCategory(category: unknown): category is TechniqueCategory {
  return category === 'technique' || category === 'spirit_technique' || category === 'secret_art';
}

export function resolveTechniqueCapabilityCeiling(
  category: unknown,
  context: Pick<TechniqueCapabilityContext, 'cultivationTier' | 'spiritTier'>,
): number {
  if (!isTechniqueProgressionCategory(category) || !validRankInput(context.cultivationTier)) return 0;
  if (category === 'spirit_technique') {
    if (!validRankInput(context.spiritTier)) return 0;
    return Math.min(context.cultivationTier, context.spiritTier);
  }
  return context.cultivationTier;
}

function realmFromProficiency(proficiency: number): 1 | 2 | 3 | 4 {
  if (proficiency >= 75) return 4;
  if (proficiency >= 50) return 3;
  if (proficiency >= 25) return 2;
  return 1;
}

/**
 * Read-only projection. Legacy rows retain their original stored tier and profile;
 * this function never migrates, writes or downgrades a save.
 */
export function resolveTechniqueRuntimeState(
  ability: TechniqueProgressionRecord,
  context: TechniqueCapabilityContext,
): TechniqueRuntimeState {
  if (!isTechniqueProgressionCategory(ability.category)
    || !validTier(ability.tier)
    || !Number.isFinite(ability.proficiency)
    || ability.proficiency < 0 || ability.proficiency > 100
    || !validRankInput(context.cultivationTier)
    || !validRankInput(context.enlightenmentTier)) {
    throw new Error('TECHNIQUE_RUNTIME_STATE_INVALID');
  }
  const legacy = ability.progressionModelVersion !== TECHNIQUE_PROGRESSION_RULESET_V2.version;
  const savedPotential = validTier(ability.potentialTier) ? ability.potentialTier : ability.tier;
  const categoryCeiling = resolveTechniqueCapabilityCeiling(ability.category, context);
  const effectiveCeiling = Math.min(savedPotential, categoryCeiling);
  const storedRuntimeTier = ability.tier;
  const savedRealm = ability.masteryRealm;
  let effectiveRuntimeTier = Math.min(storedRuntimeTier, effectiveCeiling);
  let proficiency = clamp(ability.proficiency, 0, 100);
  let masteryRealm: TechniqueMasteryRealm = legacy
    ? (ability.subTier === 4 ? 4 : realmFromProficiency(proficiency))
    : (Number.isInteger(savedRealm) && Number(savedRealm) >= 1 && Number(savedRealm) <= 5
      ? Number(savedRealm) as TechniqueMasteryRealm : realmFromProficiency(proficiency));
  let needsRolloverPersistence = false;

  if (!legacy && effectiveCeiling > 0 && storedRuntimeTier < effectiveCeiling
    && ((masteryRealm === 5) || (proficiency >= 100 && masteryRealm === 4))) {
    effectiveRuntimeTier = storedRuntimeTier + 1;
    proficiency = 0;
    masteryRealm = 1;
    needsRolloverPersistence = true;
  } else if (!legacy && categoryCeiling > 0 && effectiveRuntimeTier === categoryCeiling
    && proficiency >= 100 && masteryRealm >= 4) {
    // 超然境 belongs to equality with the character's actual capability rank.
    // If technique potential is lower, reaching it remains 大圆满. Existing
    // saved fifth realms are preserved because their acquisition context may
    // have legitimately matched the character rank at the time.
    masteryRealm = 5;
  }

  const isAtCapabilityCeiling = categoryCeiling > 0 && effectiveRuntimeTier >= categoryCeiling;
  const isAtPotentialCeiling = effectiveCeiling > 0 && effectiveRuntimeTier >= effectiveCeiling;
  if (legacy) {
    masteryRealm = realmFromProficiency(proficiency);
  }
  return {
    model: legacy ? 'legacy-v1' : 'v2',
    potentialTier: savedPotential,
    storedRuntimeTier,
    effectiveRuntimeTier,
    effectiveCeiling,
    categoryCeiling,
    proficiency,
    masteryRealm,
    isAtCapabilityCeiling,
    isAtPotentialCeiling,
    needsRolloverPersistence,
    canTrain: !legacy && effectiveCeiling > 0 && storedRuntimeTier <= categoryCeiling
      && !(isAtPotentialCeiling && proficiency >= 100 && masteryRealm >= 4),
  };
}

/**
 * V2 deterministic progress candidate. The base calibration is 1 point/hour,
 * +10% for each enlightenment rank above one, +20% for each rank between the
 * technique's current runtime rank and the character's applicable capability
 * rank (cultivation rank, or min(cultivation, spirit) for spirit techniques),
 * and one point per newly credited successful active use. Technique potential
 * is a separate upper ceiling and does not shrink this character-rank gap.
 * These are versioned candidate coefficients; balance acceptance is separate
 * from deterministic correctness.
 */
export function calculateTechniqueProgression(input: {
  ability: TechniqueProgressionRecord;
  context: TechniqueCapabilityContext;
  hours: number;
}): TechniqueProgressionResult {
  const { ability, context, hours } = input;
  if (!Number.isInteger(hours) || hours < 1 || hours > TECHNIQUE_PROGRESSION_RULESET_V2.maxTrainingHours) {
    throw new Error('TECHNIQUE_TRAINING_HOURS_INVALID');
  }
  if (ability.progressionModelVersion !== TECHNIQUE_PROGRESSION_RULESET_V2.version
    || !validTier(ability.potentialTier)
    || !validTier(ability.tier)
    || !Number.isFinite(ability.proficiency) || ability.proficiency < 0 || ability.proficiency > 100
    || !validRankInput(context.cultivationTier) || !validRankInput(context.enlightenmentTier)
    || (ability.category === 'spirit_technique' && !validRankInput(context.spiritTier))) {
    throw new Error('TECHNIQUE_V2_RECORD_OR_CONTEXT_INVALID');
  }
  const uses = ability.uses ?? 0;
  const credited = ability.creditedUseCount ?? 0;
  if (!Number.isInteger(uses) || uses < 0 || !Number.isInteger(credited) || credited < 0 || credited > uses) {
    throw new Error('TECHNIQUE_USE_CREDIT_WATERMARK_INVALID');
  }
  const state = resolveTechniqueRuntimeState(ability, context);
  if (state.effectiveCeiling <= 0 || ability.tier > state.effectiveCeiling) {
    throw new Error('TECHNIQUE_RUNTIME_CEILING_NOT_REACHED');
  }
  if (!state.canTrain) throw new Error('TECHNIQUE_RUNTIME_CEILING_MASTERED');
  const isActiveTechnique = (ability.category === 'technique' && ability.subCategory === '杀法')
    || (ability.category === 'spirit_technique' && ability.subCategory === '精神攻击')
    // Burst secret arts may be state/passive templates too. Only explicit V2
    // active bursts (or legacy rows with no authored mode) receive use credit.
    || (ability.category === 'secret_art' && ability.subCategory === '爆发绝招'
      && (ability.effectMode === 'active'
        || (ability.effectMode === undefined && ability.techniqueModeOrigin === 'legacy-default')));
  const usesCredited = isActiveTechnique ? uses - credited : 0;
  const baseRate = TECHNIQUE_PROGRESSION_RULESET_V2.basePointsPerHour
    * (1 + Math.max(0, context.enlightenmentTier - 1)
      * TECHNIQUE_PROGRESSION_RULESET_V2.enlightenmentBonusBpsPerTier / 10_000);
  const gap = Math.max(0, state.categoryCeiling - state.effectiveRuntimeTier);
  const gapMultiplier = 1 + gap * TECHNIQUE_PROGRESSION_RULESET_V2.rankGapBonusBpsPerTier / 10_000;
  const timeProgress = baseRate * gapMultiplier * hours;
  const progressGained = roundHundredth(timeProgress
    + usesCredited * TECHNIQUE_PROGRESSION_RULESET_V2.successfulActiveUseCredit);
  let tier = state.effectiveRuntimeTier;
  let proficiency = state.proficiency;
  let masteryRealm = state.masteryRealm;
  let tierUps = Math.max(0, state.effectiveRuntimeTier - state.storedRuntimeTier);

  // A 100-point bar advances rank with overflow carry, but only inside the
  // min(potential, character-capability) ceiling. A completed bar unlocks
  // 超然境 only when that running rank equals the character's capability rank;
  // a lower potential-only ceiling ends at 大圆满.
  let remaining = roundHundredth(progressGained);
  while (remaining > 0 && tier < state.effectiveCeiling) {
    const needed = Math.max(0, 100 - proficiency);
    const applied = Math.min(remaining, needed);
    proficiency = roundHundredth(proficiency + applied);
    remaining = roundHundredth(remaining - applied);
    if (proficiency >= 100 && tier < state.effectiveCeiling) {
      tier += 1;
      tierUps += 1;
      proficiency = 0;
      masteryRealm = 1;
    }
  }
  if (tier >= state.effectiveCeiling) {
    proficiency = Math.min(100, roundHundredth(proficiency + remaining));
    if (proficiency >= 100) {
      // Reaching a potential-only cap is 大圆满. 超然境 requires matching the
      // character's actual applicable cultivation/spirit rank.
      masteryRealm = tier === state.categoryCeiling ? 5 : 4;
    } else masteryRealm = realmFromProficiency(proficiency);
  } else {
    masteryRealm = realmFromProficiency(proficiency);
  }
  return {
    tier,
    potentialTier: state.potentialTier,
    proficiency,
    masteryRealm,
    subTier: Math.min(4, Math.max(1, Math.floor(proficiency / 25) + 1)) as 1 | 2 | 3 | 4,
    creditedUseCount: isActiveTechnique ? uses : credited,
    usesCredited,
    tierUps,
    progressGained,
    effectiveCeiling: state.effectiveCeiling,
    needsRolloverPersistence: state.needsRolloverPersistence,
  };
}

export function migrateLegacyTechniqueForExplicitWrite(input: {
  ability: TechniqueProgressionRecord;
  context: TechniqueCapabilityContext;
}): TechniqueProgressionRecord & {
  progressionModelVersion: 2;
  potentialTier: number;
  masteryRealm: TechniqueMasteryRealm;
  creditedUseCount: number;
} {
  const { ability, context } = input;
  if (!isTechniqueProgressionCategory(ability.category) || !validTier(ability.tier)
    || ability.progressionModelVersion === TECHNIQUE_PROGRESSION_RULESET_V2.version) {
    throw new Error('TECHNIQUE_LEGACY_MIGRATION_NOT_APPLICABLE');
  }
  const ceiling = resolveTechniqueCapabilityCeiling(ability.category, context);
  if (!validRankInput(context.cultivationTier) || !validRankInput(context.enlightenmentTier)
    || ability.category === 'spirit_technique' && !validRankInput(context.spiritTier)
    || ceiling <= 0) {
    throw new Error('TECHNIQUE_LEGACY_MIGRATION_CONTEXT_INVALID');
  }
  const potentialTier = Math.max(ability.tier, validTier(ability.potentialTier) ? ability.potentialTier : ability.tier);
  // This function is called only from an explicit authoritative write.
  // Read-only projection never mutates legacy data. At the first versioned write,
  // preserve the ambiguous legacy rank as potential and materialize the current
  // capability-capped attained rank. Proficiency/use history remains intact.
  const proficiency = clamp(ability.proficiency, 0, 100);
  const effectiveRuntimeTier = Math.min(ability.tier, ceiling, potentialTier);
  // Legacy migration must not infer 超然境 from a potential-only ceiling.
  // The fifth realm is granted only when the runtime rank equals the actual
  // character capability rank; missing legacy metadata otherwise maps to the
  // four known proficiency realms without altering the saved proficiency.
  const isAtCapabilityCeiling = effectiveRuntimeTier >= ceiling;
  const masteryRealm: TechniqueMasteryRealm = isAtCapabilityCeiling && proficiency >= 100
    ? 5 : realmFromProficiency(proficiency);
  return {
    ...ability,
    tier: effectiveRuntimeTier,
    potentialTier,
    progressionModelVersion: 2,
    proficiency,
    subTier: Math.min(4, Math.max(1, Math.floor(proficiency / 25) + 1)),
    masteryRealm,
    creditedUseCount: Number.isInteger(ability.uses) && Number(ability.uses) >= 0 ? Number(ability.uses) : 0,
  };
}
