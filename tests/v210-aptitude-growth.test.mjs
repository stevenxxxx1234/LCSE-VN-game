import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const aptitude = require('../.test-build/domain/aptitudeRules.js');
const calculator = require('../.test-build/services/systemCalculator.js');
const assertClose = (actual, expected, label = 'value') => assert.ok(Math.abs(actual - expected) < 1e-10, `${label}: expected ${expected}, got ${actual}`);

assert.equal(aptitude.MIN_APTITUDE_TIER, 1);
assert.equal(aptitude.MAX_APTITUDE_TIER, 5);

const aptitudeCatalogue = [
  { name: '普通', tier: 1 }, { name: '优秀', tier: 2 }, { name: '精英', tier: 3 },
  { name: '天才', tier: 4 }, { name: '传说', tier: 5 },
];
const ordinaryAptitude = aptitudeCatalogue[0];
assert.deepEqual(aptitude.normalizeAptitudeStat({ name: '任意 AI 文本', tier: 4 }, aptitudeCatalogue, ordinaryAptitude), aptitudeCatalogue[3]);
assert.deepEqual(aptitude.normalizeAptitudeStat({ name: '传说', tier: 999 }, aptitudeCatalogue, ordinaryAptitude), ordinaryAptitude,
  'an invalid numeric tier must not be rescued by a contradictory high-grade label');
assert.deepEqual(aptitude.normalizeAptitudeStat({ name: '天才级资质' }, aptitudeCatalogue, ordinaryAptitude), aptitudeCatalogue[3]);
assert.deepEqual(aptitude.normalizeAptitudeStat('传说级资质', aptitudeCatalogue, ordinaryAptitude), aptitudeCatalogue[4]);
assert.deepEqual(aptitude.normalizeAptitudeStat({ name: '不存在的资质' }, aptitudeCatalogue, ordinaryAptitude), ordinaryAptitude);
for (let tier = 1; tier <= 5; tier += 1) {
  assert.equal(aptitude.isValidAptitudeTier(tier), true);
  assert.equal(aptitude.normalizeAptitudeTier(tier), tier);
  assert.equal(aptitude.aptitudeGrowthFactor(tier), [0, 0.2, 0.4, 0.6, 0.8, 1.0][tier]);
}
for (const invalid of [0, -1, 6, 999, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '5', null, undefined]) {
  assert.equal(aptitude.isValidAptitudeTier(invalid), false);
  assert.equal(aptitude.normalizeAptitudeTier(invalid), 1);
  assert.equal(aptitude.aptitudeGrowthFactor(invalid), 0.2);
}

function makeCharacter({
  cultivationEP = 0,
  spiritEP = 0,
  cultivationAptitude = 1,
  spiritAptitude = 1,
  cultivationTier = 0,
  cultivationSubTier = 0,
  spiritTier = 0,
  spiritSubTier = 0,
  equipment = {},
} = {}) {
  return {
    name: '测试角色',
    equipment,
    combatStats: {
      cultivationLevel: { name: '修为', tier: cultivationTier, subTier: cultivationSubTier },
      spirit: { name: '精神', tier: spiritTier, subTier: spiritSubTier },
      cultivationAptitude: { name: '修行资质', tier: cultivationAptitude },
      spiritAptitude: { name: '精神资质', tier: spiritAptitude },
      enlightenment: { name: '未入阶', tier: 0, subTier: 0 },
      strength: { name: '未入阶', tier: 0, subTier: 0 },
      agility: { name: '未入阶', tier: 0, subTier: 0 },
      constitution: { name: '未入阶', tier: 0, subTier: 0 },
      cultivationEP,
      spiritEP,
      enlightenmentEP: 0,
      strengthEP: 0,
      agilityEP: 0,
      constitutionEP: 0,
    },
  };
}

// Cultivation passive growth uses the existing aptitude multiplier. Spirit aptitude
// is applied to the cultivation-linked EP projection; independent spirit gains
// require a selected dedicated spirit-cultivation technique.
const ordinary = calculator.calculatePassiveEpGains(makeCharacter(), 10);
assertClose(ordinary.cultivationEP, 0.1, 'ordinary cultivation gain');
assert.equal(ordinary.spiritEP, undefined, 'ordinary characters do not gain independent spirit EP without a selected spirit method');
const legend = calculator.calculatePassiveEpGains(makeCharacter({ cultivationAptitude: 5, spiritAptitude: 5 }), 10);
assertClose(legend.cultivationEP, 0.3, 'legend cultivation gain');
assert.equal(legend.spiritEP, undefined, 'higher spirit aptitude alone does not create independent spirit EP without a selected method');

// Out-of-range or corrupted aptitude values must fall back to ordinary growth, not gain an exploitative multiplier.
const corruptedAptitude = calculator.calculatePassiveEpGains(makeCharacter({ cultivationAptitude: 999, spiritAptitude: Number.NaN }), 10);
assert.deepEqual(corruptedAptitude, ordinary);

// Invalid/negative time does not decrease EP or create non-finite growth.
for (const invalidHours of [-1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0]) {
  assert.equal(calculator.calculatePassiveEpGains(makeCharacter(), invalidHours), null);
}
assert.equal(calculator.calculatePassiveEpGains(makeCharacter({ cultivationEP: 1.79e308, cultivationAptitude: 5 }), Number.MAX_VALUE), null, 'overflowing accumulated EP must be rejected');

// Explicit zero remains authoritative even when the displayed tier points to a higher EP value.
const explicitZero = calculator.calculatePassiveEpGains(makeCharacter({ cultivationEP: 0, cultivationTier: 12, cultivationSubTier: 4 }), 10);
assertClose(explicitZero.cultivationEP, 0.1, 'explicit zero cultivation gain');

// Missing/corrupt EP safely falls back to the saved tier projection.
const legacyTierFallback = calculator.calculatePassiveEpGains(makeCharacter({ cultivationEP: Number.NaN, cultivationTier: 2, cultivationSubTier: 2 }), 10);
assertClose(legacyTierFallback.cultivationEP, 12.1, 'legacy tier EP fallback');

// Corrupt equipment modifiers cannot poison numeric combat outputs with strings or Infinity.
const withBadEquipment = makeCharacter({
  equipment: {
    weapon: { stats: { physicalDamage: Number.POSITIVE_INFINITY, energyDamage: '999', hitRate: 5 } },
  },
});
const combat = calculator.calculateCombatStats(withBadEquipment);
assert.equal(combat.totalPhysicalDamage, 5);
assert.equal(combat.totalEnergyDamage, 0);
assert.equal(combat.totalHitRate, 85);
for (const [key, value] of Object.entries(combat)) {
  if (typeof value === 'number') assert.equal(Number.isFinite(value), true, `${key} must remain finite`);
}

console.log('V20.10 aptitude progression: fixed 1..5 grade validation, legacy-safe EP fallback, unchanged valid growth factors, invalid-time rejection, explicit-zero authority and finite equipment-derived stats — all passed.');
