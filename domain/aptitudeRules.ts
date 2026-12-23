/**
 * Shared deterministic aptitude rules. The five aptitude grades are fixed by
 * the approved game framework; malformed save/AI values must never create a
 * sixth grade or grant a higher growth multiplier.
 */
import {
  APTITUDE_DERIVED_EP_FACTORS_V1,
  MAX_APTITUDE_TIER as PACK_MAX_APTITUDE_TIER,
  MIN_APTITUDE_TIER as PACK_MIN_APTITUDE_TIER,
  NUMERIC_RULE_PACK_V2_ID,
} from './numericRulePack';
import { createNumericCalculationResult, type NumericCalculationResult } from './numericRuleProvenance';

export const MIN_APTITUDE_TIER = PACK_MIN_APTITUDE_TIER;
export const MAX_APTITUDE_TIER = PACK_MAX_APTITUDE_TIER;

const APTITUDE_GROWTH_FACTORS = APTITUDE_DERIVED_EP_FACTORS_V1;

export function isValidAptitudeTier(value: unknown): value is number {
  return typeof value === 'number'
    && Number.isInteger(value)
    && value >= MIN_APTITUDE_TIER
    && value <= MAX_APTITUDE_TIER;
}

/** Invalid persisted or model-proposed aptitude grades fall back to tier 1. */
export function normalizeAptitudeTier(value: unknown, fallback: unknown = MIN_APTITUDE_TIER): number {
  if (isValidAptitudeTier(value)) return value;
  return isValidAptitudeTier(fallback) ? fallback : MIN_APTITUDE_TIER;
}

export function aptitudeGrowthFactor(value: unknown): number {
  return APTITUDE_GROWTH_FACTORS[normalizeAptitudeTier(value)];
}

/**
 * One authoritative conversion from a primary EP pool and aptitude grade to
 * a derived attribute EP pool. Invalid base EP is treated as zero; aptitude
 * always resolves through the fixed five-grade catalogue.
 */
export function calculateAptitudeDerivedEP(baseEP: unknown, aptitudeTier: unknown): number {
  const safeBaseEP = typeof baseEP === 'number' && Number.isFinite(baseEP) && baseEP >= 0
    ? baseEP
    : 0;
  const result = safeBaseEP * aptitudeGrowthFactor(aptitudeTier);
  return Number.isFinite(result) ? result : 0;
}

export function calculateAptitudeDerivedEPWithProvenance(
  baseEP: unknown,
  aptitudeTier: unknown,
): NumericCalculationResult<number> {
  return createNumericCalculationResult(calculateAptitudeDerivedEP(baseEP, aptitudeTier), {
    evaluatorRef: `domain.aptitudeRules.calculateAptitudeDerivedEP@${NUMERIC_RULE_PACK_V2_ID}`, 
    sourceRefs: ['baseEP', 'aptitudeTier', 'APTITUDE_DERIVED_EP_FACTORS_V1'],
    roundingPolicy: 'IEEE-754 binary64 multiplication; no rounding',
  });
}


export interface AptitudeOption {
  name: string;
  tier: number;
}

/** Normalize saved/AI aptitude data against the fixed five-grade catalogue. */
export function normalizeAptitudeStat(
  value: unknown,
  tiers: readonly AptitudeOption[],
  defaultTier: AptitudeOption,
): AptitudeOption {
  if (value && typeof value === 'object') {
    const candidate = value as { tier?: unknown; name?: unknown };
    if (Object.prototype.hasOwnProperty.call(candidate, 'tier')) {
      if (!isValidAptitudeTier(candidate.tier)) return defaultTier;
      return tiers.find(option => option.tier === normalizeAptitudeTier(candidate.tier)) || defaultTier;
    }
    if (typeof candidate.name === 'string') {
      const cleanedName = candidate.name.replace(/级资质|级|资质/g, '').trim();
      return tiers.find(option => option.name.startsWith(cleanedName)) || defaultTier;
    }
    return defaultTier;
  }
  if (typeof value === 'string' && value.trim()) {
    const cleanedName = value.replace(/级资质|级|资质/g, '').trim();
    return tiers.find(option => option.name.startsWith(cleanedName)) || defaultTier;
  }
  return defaultTier;
}
