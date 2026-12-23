/**
 * Versioned numeric compatibility rules for the current 12-tier game model.
 *
 * IMPORTANT:
 * - Tier 0 means unranked; tiers 1..12 are the twelve actual ranks.
 * - The 12th full-rank cap remains 195,312,500 EP, matching the existing
 *   persisted-game implementation and the twelve-step x5 progression.
 * - The 976,562,500 value printed as "12th tier" in the legacy Framework.docx
 *   is the next (13th) x5 step: that source table contains a duplicated
 *   "10th tier" label. Do not silently migrate existing saves to that value.
 * - EP is the authoritative continuous value. Tier/sub-tier is a lossy display
 *   projection; converting arbitrary EP to a four-stage label and back cannot
 *   preserve the exact original EP without also retaining the original EP.
 */
/** Historical V1 identity retained for saved runs and old replay metadata. */
export const NUMERIC_RULE_PACK_ID = 'vn-simulator.numeric.v1' as const;
/** Current V2 pack adds a complete cross-domain catalog/provenance schema without retuning V1 formulas. */
export const NUMERIC_RULE_PACK_V2_ID = 'vn-simulator.numeric.v2' as const;
export const MAX_CULTIVATION_TIER = 12 as const;
export const SUB_TIER_COUNT = 4 as const;

/** Shared bounds for the game's independent numeric grade dimensions. */
export const MIN_ITEM_TIER = 1 as const;
export const MAX_ITEM_TIER = MAX_CULTIVATION_TIER;
export const MIN_ITEM_RARITY_TIER = 1 as const;
export const MAX_ITEM_RARITY_TIER = 5 as const;
export const MIN_PROGRESSION_TIER = 1 as const;
export const MAX_PROGRESSION_TIER = MAX_CULTIVATION_TIER;
export const MIN_APTITUDE_TIER = 1 as const;
export const MAX_APTITUDE_TIER = 5 as const;

/** Aptitude-derived EP and passive training are deliberately different rules. Spirit passive rate is enabled only by an active dedicated spirit-cultivation method. */
export const APTITUDE_DERIVED_EP_FACTORS_V1: Readonly<Record<number, number>> = Object.freeze({
  1: 0.2, 2: 0.4, 3: 0.6, 4: 0.8, 5: 1.0,
});
export const PASSIVE_EP_GROWTH_V1 = Object.freeze({
  baseCultivationEPPerHour: 0.01,
  baseSpiritEPPerHour: 0.005,
  aptitudeMultipliers: Object.freeze({ 1: 1, 2: 1.5, 3: 2, 4: 2.5, 5: 3 }),
});

/** Existing lifespan progression; bonus values are years, converted to days. */
export const LIFESPAN_RULES_V1 = Object.freeze({
  baseDays: 36_500,
  daysPerYear: 365,
  maxBonusDays: 365_000,
  bonusYearsByCultivationTier: Object.freeze({
    2: 50, 3: 100, 4: 200, 5: 400, 6: 800, 7: 1_500,
    8: 3_000, 9: 6_000, 10: 12_000, 11: 25_000, 12: 100_000,
  }),
});

/** Coefficients used by the existing combat-stat projection. */
export const COMBAT_STAT_RULES_V1 = Object.freeze({
  physicalDamage: Object.freeze({ base: 5, strengthEP: 1.2 }),
  energyDamage: Object.freeze({ cultivationEP: 0.8, spiritEP: 0.4 }),
  mentalDamage: Object.freeze({ base: 5, spiritEP: 1.2 }),
  dodgeRate: Object.freeze({ base: 5, agilityEP: 0.02 }),
  hitRate: Object.freeze({ base: 80, spiritEP: 0.02 }),
  externalHealth: Object.freeze({ base: 50, constitutionEP: 15, cultivationEP: 3 }),
  internalHealth: Object.freeze({ base: 50, spiritEP: 15, constitutionEP: 3 }),
  externalDamageReduction: Object.freeze({ base: 1, constitutionEP: 0.2 }),
  internalDamageReduction: Object.freeze({ base: 1, spiritEP: 0.2 }),
});

/** Existing item pricing/stat and charm coefficients; these are not balance retunes. */
export const ITEM_NUMERIC_RULES_V1 = Object.freeze({
  rarityBaseFactor: 0.8,
  rarityScalePerTier: 0.2,
  valuePerEP: 0.1,
  weaponPhysicalDamagePerEP: 0.1,
  weaponHitRatePerEP: 0.005,
  armorExternalReductionPerEP: 0.01,
  accessoryDodgePerEP: 0.005,
  accessoryInternalReductionPerEP: 0.005,
  attireCharmPerTierAndRarity: 2,
  eroticTagMinimumRarityTier: 4,
});

export const BOOK_READING_RULES_V1 = Object.freeze({ daysPerBookTier: 1 });

export const CHARM_RULES_V1 = Object.freeze({
  maleBaseByAptitude: Object.freeze({ 1: 30, 2: 35, 3: 40, 4: 45, 5: 50 }),
  femaleBaseByAptitude: Object.freeze({ 1: 50, 2: 60, 3: 70, 4: 80, 5: 90 }),
  maleAssetLogScale: 2.5,
  maleAssetCap: 25,
  maleCultivationPerTier: 1.5,
  maleCultivationCap: 20,
  maleProfessionPerTier: 1,
  maleProfessionCap: 5,
  maleCap: 100,
  femaleCap: 100,
  femaleEroticAttireCap: 200,
  maleBodyBonus: Object.freeze({ '普通': 0, '消瘦': 1, '标准': 2, '矫健': 3, '健壮': 2 }),
  femaleBodyBonus: Object.freeze({ '普通': 0, '高挑美丽': 2, '曲线迷人': 5, '风情曼妙': 8, '情欲诱惑': 10 }),
});

export const TIER_ENERGY_VALUES: Readonly<Record<number, number>> = Object.freeze({
  0: 0,
  1: 4,
  2: 20,
  3: 100,
  4: 500,
  5: 2_500,
  6: 12_500,
  7: 62_500,
  8: 312_500,
  9: 1_562_500,
  10: 7_812_500,
  11: 39_062_500,
  12: 195_312_500,
});

/** Upper progress boundaries within the current tier interval. */
export const SUB_TIER_PROGRESS_BOUNDARIES: Readonly<Record<number, number>> = Object.freeze({
  1: 0.25,
  2: 0.5,
  3: 0.75,
  4: 1,
});

/** Frozen V1 compatibility descriptor: the exact numeric surface available before V20.66. */
export const NUMERIC_RULE_PACK_V1 = Object.freeze({
  id: NUMERIC_RULE_PACK_ID,
  maxTier: MAX_CULTIVATION_TIER,
  tierEnergyValues: TIER_ENERGY_VALUES,
  subTierProgressBoundaries: SUB_TIER_PROGRESS_BOUNDARIES,
});

/** Current unified V2 rule pack. Numeric coefficients deliberately retain V1 game balance. */
export const NUMERIC_RULE_PACK_V2 = Object.freeze({
  id: NUMERIC_RULE_PACK_V2_ID,

  maxTier: MAX_CULTIVATION_TIER,
  tierEnergyValues: TIER_ENERGY_VALUES,
  subTierProgressBoundaries: SUB_TIER_PROGRESS_BOUNDARIES,
  itemTier: Object.freeze({ min: MIN_ITEM_TIER, max: MAX_ITEM_TIER }),
  itemRarityTier: Object.freeze({ min: MIN_ITEM_RARITY_TIER, max: MAX_ITEM_RARITY_TIER }),
  aptitudeTier: Object.freeze({ min: MIN_APTITUDE_TIER, max: MAX_APTITUDE_TIER }),
  aptitudeDerivedEPFactors: APTITUDE_DERIVED_EP_FACTORS_V1,
  passiveEPGrowth: PASSIVE_EP_GROWTH_V1,
  lifespan: LIFESPAN_RULES_V1,
  combatStats: COMBAT_STAT_RULES_V1,
  itemNumeric: ITEM_NUMERIC_RULES_V1,
  bookReading: BOOK_READING_RULES_V1,
  charm: CHARM_RULES_V1,
});
