import type { Character, CombatStats } from '../types';
import { normalizeAptitudeTier } from './aptitudeRules';
import { SPIRIT_PROGRESSION_RULESET_V4 } from './spiritProgressionRules';
import { createNumericCalculationResult, type NumericCalculationResult } from './numericRuleProvenance';
import { resolveTechniqueRuntimeBonuses } from './techniqueRules';
import '../domain/v217ModelExtensions';
import {
  COMBAT_STAT_RULES_V1,
  LIFESPAN_RULES_V1,
  NUMERIC_RULE_PACK_V2_ID,
  MAX_CULTIVATION_TIER,
  PASSIVE_EP_GROWTH_V1,
  SUB_TIER_PROGRESS_BOUNDARIES,
  TIER_ENERGY_VALUES,
} from './numericRulePack';

/**
 * Pure EP and progression calculations for the current versioned numeric pack.
 * Tier labels remain a lossy projection; callers must retain the raw EP value.
 */
export function getEPForTier(tier: number, subTier: number): number {
  if (!Number.isInteger(tier) || !Number.isInteger(subTier)) return 0;
  if (tier === 0) return 0;
  if (tier < 0 || tier > MAX_CULTIVATION_TIER) return 0;
  if (subTier < 0 || subTier > 4) subTier = 0;

  const baseTierEP = TIER_ENERGY_VALUES[tier - 1] ?? 0;
  const nextTierEP = TIER_ENERGY_VALUES[tier] ?? baseTierEP;
  const range = nextTierEP - baseTierEP;
  return baseTierEP + range * (subTier / 4);
}

export function getTierFromEP(ep: number): { tier: number; subTier: number } {
  if (!Number.isFinite(ep) || ep <= 0) return { tier: 0, subTier: 0 };

  for (let tier = 1; tier <= MAX_CULTIVATION_TIER; tier += 1) {
    const currentTierMaxEP = TIER_ENERGY_VALUES[tier];
    if (ep <= currentTierMaxEP) {
      const previousTierMaxEP = TIER_ENERGY_VALUES[tier - 1] ?? 0;
      const tierRange = currentTierMaxEP - previousTierMaxEP;
      const progressInTier = (ep - previousTierMaxEP) / tierRange;
      if (progressInTier <= SUB_TIER_PROGRESS_BOUNDARIES[1]) return { tier, subTier: 1 };
      if (progressInTier <= SUB_TIER_PROGRESS_BOUNDARIES[2]) return { tier, subTier: 2 };
      if (progressInTier <= SUB_TIER_PROGRESS_BOUNDARIES[3]) return { tier, subTier: 3 };
      return { tier, subTier: 4 };
    }
  }
  return { tier: MAX_CULTIVATION_TIER, subTier: 4 };
}

/** A valid explicit zero is authoritative; only missing/corrupt EP uses the label projection. */
export function resolveAuthoritativeEP(value: unknown, tier: number, subTier: number): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
  return getEPForTier(tier, subTier);
}

/** Deterministic passive growth. This 1x..3x aptitude curve is not the 0.2..1.0 derived-EP curve. */
export function calculatePassiveEpGains(character: Character, hours: number): Partial<CombatStats> | null {
  if (!character || !character.combatStats || !Number.isFinite(hours) || hours <= 0) return null;
  const stats = character.combatStats;
  const cultivationAptitudeTier = normalizeAptitudeTier(stats.cultivationAptitude?.tier);
  const spiritAptitudeTier = normalizeAptitudeTier(stats.spiritAptitude?.tier);
  const cultivationAptitudeFactor = PASSIVE_EP_GROWTH_V1.aptitudeMultipliers[cultivationAptitudeTier as 1 | 2 | 3 | 4 | 5];
  const spiritAptitudeFactor = PASSIVE_EP_GROWTH_V1.aptitudeMultipliers[spiritAptitudeTier as 1 | 2 | 3 | 4 | 5];

  const currentCultivationEP = resolveAuthoritativeEP(
    stats.cultivationEP, stats.cultivationLevel?.tier ?? 0, stats.cultivationLevel?.subTier ?? 0,
  );
  const currentSpiritEP = resolveAuthoritativeEP(
    stats.spiritEP, stats.spirit?.tier ?? 0, stats.spirit?.subTier ?? 0,
  );
  const techniqueBonuses = resolveTechniqueRuntimeBonuses(character as unknown as Record<string, unknown>);
  const cultivationEPGain = hours * PASSIVE_EP_GROWTH_V1.baseCultivationEPPerHour * cultivationAptitudeFactor
    * (10_000 + techniqueBonuses.cultivationGrowthBonusBps) / 10_000;
  // Without an actively selected rare spirit-cultivation technique, spirit is
  // determined solely by cultivation EP × spirit aptitude in the character
  // store. Independent spirit EP is earned only while the dedicated method is
  // active; the store preserves that accumulated surplus across breakthroughs.
  const spiritEPGain = techniqueBonuses.spiritGrowthBonusBps > 0
    ? hours * PASSIVE_EP_GROWTH_V1.baseSpiritEPPerHour * spiritAptitudeFactor
      * (10_000 + techniqueBonuses.spiritGrowthBonusBps) / 10_000
    : 0;
  const newCultivationEP = currentCultivationEP + cultivationEPGain;
  const newSpiritEP = currentSpiritEP + spiritEPGain;

  if (!Number.isFinite(newCultivationEP) || !Number.isFinite(newSpiritEP)) return null;
  if (cultivationEPGain === 0 && spiritEPGain === 0) return null;
  return spiritEPGain > 0
    ? { cultivationEP: newCultivationEP, spiritEP: newSpiritEP }
    : { cultivationEP: newCultivationEP };
}

export function calculatePassiveEpGainsWithProvenance(
  character: Character,
  hours: number,
): NumericCalculationResult<Partial<CombatStats> | null> {
  const value = calculatePassiveEpGains(character, hours);
  const characterId = typeof character?.characterId === 'string' && character.characterId.trim()
    ? character.characterId : undefined;
  const inputEntityVersions = characterId && Number.isSafeInteger(character.entityVersion) && Number(character.entityVersion) >= 0
    ? { [characterId]: Number(character.entityVersion) } : {};
  return createNumericCalculationResult(value, {
    evaluatorRef: `domain.numericCalculationRules.calculatePassiveEpGains@${NUMERIC_RULE_PACK_V2_ID}+${SPIRIT_PROGRESSION_RULESET_V4.id}`,
    sourceRefs: ['combatStats.cultivationEP', 'combatStats.spiritEP', 'combatStats.cultivationAptitude.tier', 'combatStats.spiritAptitude.tier', 'activeSpiritMethodId', 'skills', 'SPIRIT_PROGRESSION_RULESET_V4', 'elapsedHours'],
    inputEntityVersions,
    roundingPolicy: 'IEEE-754 binary64; additive EP values are not rounded',
  });
}

/** Pure deterministic mapping from authoritative EP plus equipment modifiers to combat projections. */
export function calculateCombatStats(character: Character): CombatStats {
  const stats = character.combatStats;
  const equipment = character.equipment || {};

  const cultivationEP = resolveAuthoritativeEP(stats.cultivationEP, stats.cultivationLevel.tier, stats.cultivationLevel.subTier);
  const spiritEP = resolveAuthoritativeEP(stats.spiritEP, stats.spirit.tier, stats.spirit.subTier);
  const strengthEP = resolveAuthoritativeEP(stats.strengthEP, stats.strength.tier, stats.strength.subTier);
  const agilityEP = resolveAuthoritativeEP(stats.agilityEP, stats.agility.tier, stats.agility.subTier);
  const constitutionEP = resolveAuthoritativeEP(stats.constitutionEP, stats.constitution.tier, stats.constitution.subTier);
  const enlightenmentEP = resolveAuthoritativeEP(stats.enlightenmentEP, stats.enlightenment.tier, stats.enlightenment.subTier);

  const rules = COMBAT_STAT_RULES_V1;
  const basePhysicalDamage = rules.physicalDamage.base + strengthEP * rules.physicalDamage.strengthEP;
  const baseEnergyDamage = cultivationEP * rules.energyDamage.cultivationEP + spiritEP * rules.energyDamage.spiritEP;
  const baseMentalDamage = rules.mentalDamage.base + spiritEP * rules.mentalDamage.spiritEP;
  const baseDodgeRate = rules.dodgeRate.base + agilityEP * rules.dodgeRate.agilityEP;
  const baseHitRate = rules.hitRate.base + spiritEP * rules.hitRate.spiritEP;
  const baseExternalHealth = rules.externalHealth.base + constitutionEP * rules.externalHealth.constitutionEP + cultivationEP * rules.externalHealth.cultivationEP;
  const baseInternalHealth = rules.internalHealth.base + spiritEP * rules.internalHealth.spiritEP + constitutionEP * rules.internalHealth.constitutionEP;
  const baseExternalDamageReduction = rules.externalDamageReduction.base + constitutionEP * rules.externalDamageReduction.constitutionEP;
  const baseInternalDamageReduction = rules.internalDamageReduction.base + spiritEP * rules.internalDamageReduction.spiritEP;
  // Compatibility baseline: before the elemental channel existed, energy damage
  // used internal resistance. Keep that exact baseline when no explicit
  // 元素能量防御 technique contributes a dedicated bonus.
  const baseEnergyDamageReduction = baseInternalDamageReduction;

  let equipPhysicalDamage = 0, equipEnergyDamage = 0, equipMentalDamage = 0,
    equipDodgeRate = 0, equipHitRate = 0,
    equipExternalDR = 0, equipInternalDR = 0;
  const safeEquipmentBonus = (value: unknown): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : 0;
  Object.values(equipment).forEach(item => {
    if (item && item.stats) {
      equipPhysicalDamage += safeEquipmentBonus(item.stats.physicalDamage);
      equipEnergyDamage += safeEquipmentBonus(item.stats.energyDamage);
      equipMentalDamage += safeEquipmentBonus(item.stats.mentalDamage);
      equipDodgeRate += safeEquipmentBonus(item.stats.dodgeRate);
      equipHitRate += safeEquipmentBonus(item.stats.hitRate);
      equipExternalDR += safeEquipmentBonus(item.stats.externalDamageReduction);
      equipInternalDR += safeEquipmentBonus(item.stats.internalDamageReduction);
    }
  });

  const techniqueBonuses = resolveTechniqueRuntimeBonuses(character as unknown as Record<string, unknown>);
  const totalPhysicalDamage = (basePhysicalDamage + equipPhysicalDamage)
    * (10_000 + techniqueBonuses.physicalDamageBonusBps + techniqueBonuses.combatDamageBonusBps) / 10_000;
  const totalEnergyDamage = (baseEnergyDamage + equipEnergyDamage)
    * (10_000 + techniqueBonuses.energyDamageBonusBps + techniqueBonuses.combatDamageBonusBps) / 10_000;
  const totalMentalDamage = (baseMentalDamage + equipMentalDamage)
    * (10_000 + techniqueBonuses.mentalDamageBonusBps + techniqueBonuses.combatDamageBonusBps) / 10_000;
  const totalDodgeRate = baseDodgeRate + equipDodgeRate + baseDodgeRate * techniqueBonuses.dodgeBonusBps / 10_000;
  const totalHitRate = (baseHitRate + equipHitRate) * (10_000 + techniqueBonuses.hitBonusBps) / 10_000;
  const totalExternalDamageReduction = baseExternalDamageReduction + equipExternalDR
    + baseExternalDamageReduction * techniqueBonuses.externalDefenseBonusBps / 10_000;
  const totalInternalDamageReduction = baseInternalDamageReduction + equipInternalDR
    + baseInternalDamageReduction * techniqueBonuses.internalDefenseBonusBps / 10_000;
  const totalEnergyDamageReduction = baseEnergyDamageReduction + equipInternalDR
    + baseEnergyDamageReduction * techniqueBonuses.elementalDefenseBonusBps / 10_000;
  const totalExternalHealth = baseExternalHealth * (10_000 + techniqueBonuses.externalHealthBonusBps) / 10_000;
  const totalInternalHealth = baseInternalHealth * (10_000 + techniqueBonuses.internalHealthBonusBps) / 10_000;

  return {
    ...stats,
    cultivationEP, spiritEP, enlightenmentEP, strengthEP, agilityEP, constitutionEP,
    basePhysicalDamage, baseEnergyDamage, baseMentalDamage,
    baseDodgeRate, baseHitRate,
    baseExternalDamageReduction, baseInternalDamageReduction, baseEnergyDamageReduction,
    baseExternalHealth, baseInternalHealth,
    totalPhysicalDamage, totalEnergyDamage, totalMentalDamage,
    totalDodgeRate, totalHitRate,
    totalExternalDamageReduction, totalInternalDamageReduction, totalEnergyDamageReduction,
    totalExternalHealth, totalInternalHealth,
  };
}

/** Additive metadata wrapper; the legacy projection remains an ordinary CombatStats object. */
export function calculateCombatStatsWithProvenance(character: Character): NumericCalculationResult<CombatStats> {
  const value = calculateCombatStats(character);
  const characterId = typeof character.characterId === 'string' && character.characterId.trim()
    ? character.characterId : undefined;
  const inputEntityVersions = characterId && Number.isSafeInteger(character.entityVersion) && Number(character.entityVersion) >= 0
    ? { [characterId]: Number(character.entityVersion) } : {};
  return createNumericCalculationResult(value, {
    evaluatorRef: `domain.numericCalculationRules.calculateCombatStats@${NUMERIC_RULE_PACK_V2_ID}`,
    sourceRefs: [
      'combatStats.cultivationEP', 'combatStats.spiritEP', 'combatStats.strengthEP',
      'combatStats.agilityEP', 'combatStats.constitutionEP', 'combatStats.enlightenmentEP',
      'equipment.*.stats.physicalDamage', 'equipment.*.stats.energyDamage',
      'equipment.*.stats.mentalDamage', 'equipment.*.stats.dodgeRate',
      'equipment.*.stats.hitRate', 'equipment.*.stats.externalDamageReduction',
      'equipment.*.stats.internalDamageReduction',
    ],
    inputEntityVersions,
    roundingPolicy: 'IEEE-754 binary64; no additional rounding in combat-stat projection',
  });
}

/** Current lifespan formula, expressed as a pure domain projection in days. */
export function calculateLifespanDays(character: Character): number {
  const baseLifespan = LIFESPAN_RULES_V1.baseDays;
  const rawTier = character?.combatStats?.cultivationLevel?.tier;
  const cultivationTier = typeof rawTier === 'number' && Number.isFinite(rawTier)
    ? Math.max(0, Math.min(MAX_CULTIVATION_TIER, Math.floor(rawTier))) : 0;
  let bonusLifespan = 0;
  for (let tier = 2; tier <= cultivationTier; tier += 1) {
    const bonusYears = LIFESPAN_RULES_V1.bonusYearsByCultivationTier[tier as keyof typeof LIFESPAN_RULES_V1.bonusYearsByCultivationTier] ?? 0;
    bonusLifespan += bonusYears * LIFESPAN_RULES_V1.daysPerYear;
  }
  const rawBonusDays = (character as Character & { lifespanBonusDays?: number }).lifespanBonusDays;
  const grantedLifespanDays = typeof rawBonusDays === 'number' && Number.isFinite(rawBonusDays)
    ? Math.max(0, Math.min(LIFESPAN_RULES_V1.maxBonusDays, rawBonusDays)) : 0;
  const result = baseLifespan + bonusLifespan + grantedLifespanDays;
  const techniqueBonus = resolveTechniqueRuntimeBonuses(character as unknown as Record<string, unknown>).lifespanBonusBps;
  const adjusted = result * (10_000 + techniqueBonus) / 10_000;
  return Number.isFinite(adjusted) && adjusted >= baseLifespan ? Math.floor(adjusted) : baseLifespan;
}


export function calculateLifespanDaysWithProvenance(character: Character): NumericCalculationResult<number> {
  const value = calculateLifespanDays(character);
  const characterId = typeof character?.characterId === 'string' && character.characterId.trim()
    ? character.characterId : undefined;
  const inputEntityVersions = characterId && Number.isSafeInteger(character.entityVersion) && Number(character.entityVersion) >= 0
    ? { [characterId]: Number(character.entityVersion) } : {};
  return createNumericCalculationResult(value, {
    evaluatorRef: `domain.numericCalculationRules.calculateLifespanDays@${NUMERIC_RULE_PACK_V2_ID}`,
    sourceRefs: ['combatStats.cultivationLevel.tier', 'lifespanBonusDays', 'activeTechniqueLoadout', 'skills.effectProfile.lifespanBonusBps'],
    inputEntityVersions,
    roundingPolicy: '365 days per framework year; integer day arithmetic',
  });
}
