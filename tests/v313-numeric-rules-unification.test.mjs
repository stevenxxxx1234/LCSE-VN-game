import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pack = require(path.join(root, '.test-build/domain/numericRulePack.js'));
const aptitude = require(path.join(root, '.test-build/domain/aptitudeRules.js'));
const attributes = require(path.join(root, '.test-build/domain/attributeRules.js'));
const progression = require(path.join(root, '.test-build/domain/numericCalculationRules.js'));
const lifecycle = require(path.join(root, '.test-build/domain/lifeCycleRules.js'));
const provenance = require(path.join(root, '.test-build/domain/numericRuleProvenance.js'));
const calculator = require(path.join(root, '.test-build/services/systemCalculator.js'));
const close = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-10, `${label}: expected ${expected}, got ${actual}`);

// Versioned catalog: these are distinct dimensions and must not be conflated.
assert.equal(pack.NUMERIC_RULE_PACK_ID, 'vn-simulator.numeric.v1');
assert.equal(pack.NUMERIC_RULE_PACK_V1.id, pack.NUMERIC_RULE_PACK_ID);
assert.equal(pack.NUMERIC_RULE_PACK_V2_ID, 'vn-simulator.numeric.v2');
assert.equal(pack.NUMERIC_RULE_PACK_V2.id, pack.NUMERIC_RULE_PACK_V2_ID);
assert.equal(pack.MAX_CULTIVATION_TIER, 12);
assert.equal(pack.TIER_ENERGY_VALUES[12], 195_312_500);
assert.deepEqual(pack.NUMERIC_RULE_PACK_V2.itemRarityTier, { min: 1, max: 5 });
assert.deepEqual(pack.NUMERIC_RULE_PACK_V2.itemTier, { min: 1, max: 12 });
assert.equal(pack.NUMERIC_RULE_PACK_V2.bookReading.daysPerBookTier, 1);

// EP conversion preserves every previous tier/sub-tier value and inclusive boundary.
for (let tier = 1; tier <= 12; tier += 1) {
  const low = pack.TIER_ENERGY_VALUES[tier - 1];
  const high = pack.TIER_ENERGY_VALUES[tier];
  for (let subTier = 1; subTier <= 4; subTier += 1) {
    const expected = low + (high - low) * (subTier / 4);
    assert.equal(progression.getEPForTier(tier, subTier), expected);
    assert.equal(calculator.getEPForTier(tier, subTier), expected);
    assert.deepEqual(progression.getTierFromEP(expected), { tier, subTier });
    assert.deepEqual(calculator.getTierFromEP(expected), { tier, subTier });
  }
}
for (const invalid of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1]) {
  assert.deepEqual(progression.getTierFromEP(invalid), { tier: 0, subTier: 0 });
}
assert.deepEqual(progression.getTierFromEP(976_562_500), { tier: 12, subTier: 4 });
assert.equal(progression.resolveAuthoritativeEP(0, 12, 4), 0);
assert.equal(progression.resolveAuthoritativeEP(Number.NaN, 2, 2), 12);

// The two existing aptitude curves are intentionally different: derived EP vs passive training.
for (let tier = 1; tier <= 5; tier += 1) {
  close(aptitude.aptitudeGrowthFactor(tier), tier * 0.2, `derived EP factor ${tier}`);
  assert.equal(pack.PASSIVE_EP_GROWTH_V1.aptitudeMultipliers[tier], 1 + (tier - 1) * 0.5);
}
const makeCharacter = (cultivationAptitude = 1, spiritAptitude = 1) => {
  const unranked = { name: '未入阶', tier: 0, subTier: 0 };
  return {
    characterId: 'numeric-v313-character', entityVersion: 7, equipment: {},
    combatStats: {
      cultivationLevel: unranked, spirit: unranked, strength: unranked, agility: unranked,
      constitution: unranked, enlightenment: unranked,
      cultivationAptitude: { name: '资质', tier: cultivationAptitude },
      spiritAptitude: { name: '资质', tier: spiritAptitude },
      cultivationEP: 0, spiritEP: 0, strengthEP: 0, agilityEP: 0, constitutionEP: 0, enlightenmentEP: 0,
    },
  };
};
for (let tier = 1; tier <= 5; tier += 1) {
  const gain = progression.calculatePassiveEpGains(makeCharacter(tier, tier), 10);
  close(gain.cultivationEP, 0.1 * (1 + (tier - 1) * 0.5), `passive cultivation gain ${tier}`);
  assert.equal(gain.spiritEP, undefined, `without a selected spirit method, cultivation/aptitude alone defines spirit EP ${tier}`);
}
assert.equal(progression.calculatePassiveEpGains(makeCharacter(), 0), null);
assert.equal(progression.calculatePassiveEpGains(makeCharacter(), Number.POSITIVE_INFINITY), null);

// Attribute derivation keeps base, derived, equipment and manual adjustment separate.
assert.equal(attributes.calculateDerivedEP({
  baseEP: 10, derivedEP: 20, equipmentEP: 5, manualAdjustmentEP: -2,
  cultivationSourceEP: 100, spiritSourceEP: 0, aptitudeTier: 1, finalEP: 0,
}), 33);
assert.equal(attributes.calculateDerivedEP({
  baseEP: 195_312_500, derivedEP: 1, equipmentEP: 0, manualAdjustmentEP: 0,
  cultivationSourceEP: 0, spiritSourceEP: 0, aptitudeTier: 1, finalEP: 0,
}), 195_312_500);

// Lifespan rule and transition consume the same versioned base-day constant.
assert.equal(progression.calculateLifespanDays({ combatStats: { cultivationLevel: { tier: 0 } } }), 36_500);
assert.equal(progression.calculateLifespanDays({ combatStats: { cultivationLevel: { tier: 2 } } }), 54_750);
assert.equal(progression.calculateLifespanDays({ combatStats: { cultivationLevel: { tier: 12 } } }), 54_439_750);
assert.equal(lifecycle.resolveLifeCycle({ ageInDays: 0, lifespanDays: 0, elapsedHours: 0, worldTimeAfterAdvanceHours: 0 }).status, 'alive');

// Golden combat-stat vector (from the V20.65.70 formula) plus additive provenance.
const u = { name: '未入阶', tier: 0, subTier: 0 };
const combatCharacter = {
  ...makeCharacter(),
  equipment: { weapon: { id: 'w1', stats: { physicalDamage: 7, energyDamage: 4, mentalDamage: 2, dodgeRate: 1, hitRate: 3, externalDamageReduction: 5, internalDamageReduction: 6 } } },
  combatStats: {
    ...makeCharacter().combatStats,
    cultivationLevel: { tier: 3, subTier: 4 }, spirit: { tier: 2, subTier: 3 },
    strength: { tier: 1, subTier: 4 }, agility: { tier: 1, subTier: 2 },
    constitution: { tier: 2, subTier: 2 }, enlightenment: { tier: 1, subTier: 1 },
    cultivationEP: 100, spiritEP: 20, strengthEP: 10, agilityEP: 5, constitutionEP: 8, enlightenmentEP: 3,
  },
};
const combat = progression.calculateCombatStats(combatCharacter);
const combatWithProvenance = progression.calculateCombatStatsWithProvenance(combatCharacter);
assert.equal(combat.basePhysicalDamage, 17);
assert.equal(combat.baseEnergyDamage, 88);
assert.equal(combat.baseMentalDamage, 29);
assert.equal(combat.totalPhysicalDamage, 24);
assert.equal(combat.totalEnergyDamage, 92);
assert.equal(combat.totalMentalDamage, 31);
assert.equal(combat.totalExternalHealth, 470);
assert.equal(combat.totalInternalHealth, 374);
assert.deepEqual(combat, calculator.calculateCombatStats(combatCharacter));
assert.equal(Object.hasOwn(combat, 'numericRuleProvenance'), false, 'legacy CombatStats/save shape must remain unchanged');
assert.equal(provenance.validateNumericRuleProvenance(combatWithProvenance.provenance), true);
assert.equal(combatWithProvenance.provenance.rulePackId, pack.NUMERIC_RULE_PACK_V2_ID);
assert.equal(combatWithProvenance.provenance.inputEntityVersions['numeric-v313-character'], 7);
assert.ok(combatWithProvenance.provenance.sourceRefs.includes('combatStats.cultivationEP'));
assert.deepEqual(combatWithProvenance.value, combat);
assert.equal(provenance.validateNumericRuleProvenance({ ...combatWithProvenance.provenance, rulePackId: 'untrusted' }), false);
const derivedWithProvenance = attributes.calculateDerivedEPWithProvenance({ baseEP: 10, derivedEP: 20, equipmentEP: 5, manualAdjustmentEP: -2, cultivationSourceEP: 100, spiritSourceEP: 0, aptitudeTier: 1, finalEP: 0 }, { c1: 3 });
assert.equal(derivedWithProvenance.value, 33);
assert.equal(derivedWithProvenance.provenance.inputEntityVersions.c1, 3);
const aptitudeWithProvenance = aptitude.calculateAptitudeDerivedEPWithProvenance(100, 4);
assert.equal(aptitudeWithProvenance.value, 80);
assert.equal(aptitudeWithProvenance.provenance.rulePackId, pack.NUMERIC_RULE_PACK_V2_ID);
const lifespanWithProvenance = progression.calculateLifespanDaysWithProvenance(combatCharacter);
assert.equal(lifespanWithProvenance.value, progression.calculateLifespanDays(combatCharacter));
assert.equal(progression.calculatePassiveEpGainsWithProvenance(makeCharacter(2, 4), 2).value.cultivationEP, 0.03);
assert.throws(() => provenance.createNumericRuleProvenance({ evaluatorRef: 'x', sourceRefs: [], inputEntityVersions: { c: -1 }, roundingPolicy: 'none' }), /ENTITY_VERSION/);

// Item value and rarity formula keep the original V20.65.70 multiplier semantics.
for (let rarity = 1; rarity <= 5; rarity += 1) {
  const item = calculator.calculateItemStats({
    name: '测试武器', grade: { tier: 1, rarityTier: rarity }, category: '武器',
  });
  const itemEP = 4 * (rarity * 0.2 + 0.8);
  assert.equal(item.value, Math.round(itemEP * 0.1), `item value rarity=${rarity}`);
  const itemProvenance = calculator.calculateItemStatsWithProvenance({ name: '测试武器', grade: { tier: 1, rarityTier: rarity }, category: '武器' });
  assert.deepEqual(itemProvenance.value, item);
  assert.equal(itemProvenance.provenance.rulePackId, pack.NUMERIC_RULE_PACK_V2_ID);
}

// Domain numeric modules remain framework/provider independent.
for (const file of ['numericCalculationRules.ts', 'numericRulePack.ts', 'numericRuleProvenance.ts', 'aptitudeRules.ts', 'attributeRules.ts', 'lifeCycleRules.ts']) {
  const source = fs.readFileSync(path.join(root, 'domain', file), 'utf8');
  assert.doesNotMatch(source, /from ['"](?:react|zustand|\.\/aiService|\.\.\/services\/aiService)/, `${file} must stay domain-pure`);
}

const charmCharacter = { ...combatCharacter, gender: '男', bodyType: '标准', assets: { currency: 1000 }, professions: [{ tier: 2 }] };
const charmProvenance = calculator.calculateCharmWithProvenance(charmCharacter);
assert.equal(charmProvenance.value, calculator.calculateCharm(charmCharacter));
assert.equal(charmProvenance.provenance.rulePackId, pack.NUMERIC_RULE_PACK_V2_ID);
const readingProvenance = calculator.calculateBookReadingTimeWithProvenance({ ...combatCharacter, combatStats: { ...combatCharacter.combatStats, enlightenment: { tier: 3 } } }, 2, 5);
assert.equal(readingProvenance.value, 2);
assert.equal(readingProvenance.provenance.rulePackId, pack.NUMERIC_RULE_PACK_V2_ID);
console.log('V313 numeric rules unification: shared versioned bounds/formula pack, EP, distinct aptitude curves, attributes, lifespan, combat/item/charm/book projections and provenance — all passed.');
