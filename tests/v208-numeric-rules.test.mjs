import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rules = require(path.join(root, '.test-build/domain/numericRulePack.js'));
const calculator = require(path.join(root, '.test-build/services/systemCalculator.js'));

assert.equal(rules.NUMERIC_RULE_PACK_ID, 'vn-simulator.numeric.v1');
assert.equal(rules.MAX_CULTIVATION_TIER, 12);
assert.equal(rules.TIER_ENERGY_VALUES[12], 195_312_500);
assert.equal(rules.TIER_ENERGY_VALUES[11], 39_062_500);
assert.deepEqual(rules.SUB_TIER_PROGRESS_BOUNDARIES, { 1: 0.25, 2: 0.5, 3: 0.75, 4: 1 });

// The four sub-stages use 25/50/75/100% of the current tier interval.
const boundaryCases = [
  [1, 1, 1], [1, 2, 2], [1, 3, 3], [1, 4, 4],
  [2, 1, 8], [2, 2, 12], [2, 3, 16], [2, 4, 20],
  [3, 1, 40], [3, 2, 60], [3, 3, 80], [3, 4, 100],
];
for (const [tier, subTier, expectedEp] of boundaryCases) {
  assert.equal(calculator.getEPForTier(tier, subTier), expectedEp, `tier=${tier}, subTier=${subTier}`);
  assert.deepEqual(calculator.getTierFromEP(expectedEp), { tier, subTier }, `inverse boundary tier=${tier}, subTier=${subTier}`);
}

// Exhaustively verify all 48 published tier/sub-tier boundary projections.
for (let tier = 1; tier <= rules.MAX_CULTIVATION_TIER; tier += 1) {
  const start = rules.TIER_ENERGY_VALUES[tier - 1];
  const end = rules.TIER_ENERGY_VALUES[tier];
  for (let subTier = 1; subTier <= 4; subTier += 1) {
    const expected = start + (end - start) * (subTier / 4);
    const ep = calculator.getEPForTier(tier, subTier);
    assert.equal(ep, expected, `full matrix tier=${tier}, subTier=${subTier}`);
    assert.deepEqual(calculator.getTierFromEP(ep), { tier, subTier }, `full matrix inverse tier=${tier}, subTier=${subTier}`);
  }
}

// Boundary values are inclusive and values just above them progress to the next stage.
assert.deepEqual(calculator.getTierFromEP(1 - 1e-10), { tier: 1, subTier: 1 });
assert.deepEqual(calculator.getTierFromEP(1 + 1e-10), { tier: 1, subTier: 2 });
assert.deepEqual(calculator.getTierFromEP(2 + 1e-10), { tier: 1, subTier: 3 });
assert.deepEqual(calculator.getTierFromEP(3 + 1e-10), { tier: 1, subTier: 4 });

// Invalid EP must not turn into max rank; high values saturate at the actual 12th-tier cap.
for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1]) {
  assert.deepEqual(calculator.getTierFromEP(bad), { tier: 0, subTier: 0 });
}
assert.deepEqual(calculator.getTierFromEP(195_312_500), { tier: 12, subTier: 4 });
assert.deepEqual(calculator.getTierFromEP(976_562_500), { tier: 12, subTier: 4 });
assert.equal(calculator.getEPForTier(13, 1), 0);
assert.equal(calculator.getEPForTier(Number.NaN, 1), 0);
assert.equal(calculator.getEPForTier(1, Number.NaN), 0);

// Explicit zero EP is authoritative and must not fall back to the displayed tier.
const unranked = { name: '未入阶', tier: 0, subTier: 0 };
const zeroCharacter = {
  name: '测试角色',
  equipment: {},
  combatStats: {
    cultivationLevel: { name: '十二阶 (圆满)', tier: 12, subTier: 4 },
    spirit: { name: '十二阶 (圆满)', tier: 12, subTier: 4 },
    enlightenment: unranked,
    strength: unranked,
    agility: unranked,
    constitution: unranked,
    cultivationEP: 0,
    spiritEP: 0,
    enlightenmentEP: 0,
    strengthEP: 0,
    agilityEP: 0,
    constitutionEP: 0,
  },
};
const calculated = calculator.calculateCombatStats(zeroCharacter);
assert.equal(calculated.cultivationEP, 0);
assert.equal(calculated.spiritEP, 0);
assert.equal(calculated.baseEnergyDamage, 0);
assert.equal(calculated.baseMentalDamage, 5);
assert.equal(calculated.basePhysicalDamage, 5);

// Corrupt persisted EP values fall back to the finite tier projection rather than
// leaking NaN/Infinity/negative values into the complete derived stat graph.
const invalidEpCharacter = {
  ...zeroCharacter,
  combatStats: {
    ...zeroCharacter.combatStats,
    cultivationEP: Number.NaN,
    spiritEP: Number.POSITIVE_INFINITY,
    strengthEP: -10,
    agilityEP: 'not-a-number',
  },
};
const sanitized = calculator.calculateCombatStats(invalidEpCharacter);
for (const key of [
  'cultivationEP', 'spiritEP', 'strengthEP', 'agilityEP', 'basePhysicalDamage',
  'baseEnergyDamage', 'baseMentalDamage', 'totalExternalHealth', 'totalInternalHealth',
]) {
  assert.equal(Number.isFinite(sanitized[key]), true, `${key} must remain finite for corrupt EP input`);
}
assert.equal(sanitized.cultivationEP, 195_312_500);
assert.equal(sanitized.spiritEP, 195_312_500);
assert.equal(sanitized.strengthEP, 0);
assert.equal(sanitized.agilityEP, 0);

console.log('V20.8 numeric rule pack: tier caps, 25/50/75/100 sub-stages, invalid EP sanitization, and explicit-zero authority — all passed.');
