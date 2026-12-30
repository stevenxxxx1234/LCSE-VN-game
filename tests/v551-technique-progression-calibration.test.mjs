import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  TECHNIQUE_PROGRESSION_RULESET_V2,
  calculateTechniqueProgression,
} = require('../.test-build/domain/techniqueProgressionRules.js');
const {
  PASSIVE_EP_GROWTH_V1,
  TIER_ENERGY_VALUES,
} = require('../.test-build/domain/numericRulePack.js');

function ability(overrides = {}) {
  return {
    id: 'calibration-technique',
    category: 'technique',
    subCategory: '主修心法',
    tier: 1,
    potentialTier: 12,
    progressionModelVersion: 2,
    proficiency: 0,
    masteryRealm: 1,
    uses: 0,
    creditedUseCount: 0,
    effectMode: 'passive',
    techniqueModeOrigin: 'explicit-template',
    ...overrides,
  };
}

function simulateToMastery(enlightenmentTier, actionHours) {
  const context = { cultivationTier: 12, enlightenmentTier };
  let current = ability();
  let elapsedHours = 0;
  let actions = 0;
  while (!(current.tier === 12 && current.proficiency === 100 && current.masteryRealm === 5)) {
    if (actions >= 2_000) throw new Error('CALIBRATION_SIMULATION_DID_NOT_CONVERGE');
    const result = calculateTechniqueProgression({ ability: current, context, hours: actionHours });
    current = {
      ...current,
      tier: result.tier,
      potentialTier: result.potentialTier,
      proficiency: result.proficiency,
      masteryRealm: result.masteryRealm,
      creditedUseCount: result.creditedUseCount,
    };
    elapsedHours += actionHours;
    actions += 1;
  }
  return { elapsedHours, actions, final: current };
}

// Versioned coefficient contract: these values are intentionally calibrated
// separately from the V406 effect-template matrix and are not retuned here.
assert.deepEqual({
  maxTrainingHours: TECHNIQUE_PROGRESSION_RULESET_V2.maxTrainingHours,
  pointsPerRuntimeRank: TECHNIQUE_PROGRESSION_RULESET_V2.pointsPerRuntimeRank,
  basePointsPerHour: TECHNIQUE_PROGRESSION_RULESET_V2.basePointsPerHour,
  enlightenmentBonusBpsPerTier: TECHNIQUE_PROGRESSION_RULESET_V2.enlightenmentBonusBpsPerTier,
  rankGapBonusBpsPerTier: TECHNIQUE_PROGRESSION_RULESET_V2.rankGapBonusBpsPerTier,
  successfulActiveUseCredit: TECHNIQUE_PROGRESSION_RULESET_V2.successfulActiveUseCredit,
}, {
  maxTrainingHours: 24,
  pointsPerRuntimeRank: 100,
  basePointsPerHour: 1,
  enlightenmentBonusBpsPerTier: 1_000,
  rankGapBonusBpsPerTier: 2_000,
  successfulActiveUseCredit: 1,
});

const equalRankBase = calculateTechniqueProgression({
  ability: ability({ potentialTier: 1 }),
  context: { cultivationTier: 1, enlightenmentTier: 1 },
  hours: 24,
});
assert.equal(equalRankBase.progressGained, 24);
assert.equal(equalRankBase.tierUps, 0);
assert.equal(equalRankBase.proficiency, 24);

const equalRankHighEnlightenment = calculateTechniqueProgression({
  ability: ability({ potentialTier: 1 }),
  context: { cultivationTier: 1, enlightenmentTier: 12 },
  hours: 24,
});
assert.equal(equalRankHighEnlightenment.progressGained, 50.4);

const maximumCatchUp = calculateTechniqueProgression({
  ability: ability(),
  context: { cultivationTier: 12, enlightenmentTier: 12 },
  hours: 24,
});
assert.equal(maximumCatchUp.progressGained, 161.28);
assert.equal(maximumCatchUp.tierUps, 1);
assert.equal(maximumCatchUp.tier, 2);
assert.equal(maximumCatchUp.proficiency, 61.28);
assert.throws(() => calculateTechniqueProgression({
  ability: ability(),
  context: { cultivationTier: 12, enlightenmentTier: 12 },
  hours: 25,
}), /TECHNIQUE_TRAINING_HOURS_INVALID/);

// The 20% rank-gap bonus is based on the character capability rank, not a
// technique's lower potential ceiling.
const potentialCapped = calculateTechniqueProgression({
  ability: ability({ potentialTier: 5 }),
  context: { cultivationTier: 12, enlightenmentTier: 12 },
  hours: 1,
});
assert.equal(potentialCapped.effectiveCeiling, 5);
assert.equal(potentialCapped.progressGained, 6.72);

// Successful active uses are credited once via the persisted watermark.
const activeAbility = ability({
  category: 'technique',
  subCategory: '杀法',
  effectMode: 'active',
  uses: 3,
  creditedUseCount: 1,
});
const activeCredit = calculateTechniqueProgression({
  ability: activeAbility,
  context: { cultivationTier: 1, enlightenmentTier: 1 },
  hours: 1,
});
assert.equal(activeCredit.usesCredited, 2);
assert.equal(activeCredit.creditedUseCount, 3);
assert.equal(activeCredit.progressGained, 3);
const replayedUse = calculateTechniqueProgression({
  ability: { ...activeAbility, creditedUseCount: 3 },
  context: { cultivationTier: 1, enlightenmentTier: 1 },
  hours: 1,
});
assert.equal(replayedUse.usesCredited, 0);
assert.equal(replayedUse.progressGained, 1);
assert.equal(replayedUse.creditedUseCount, 3);

const passiveUse = calculateTechniqueProgression({
  ability: ability({ uses: 3, creditedUseCount: 1 }),
  context: { cultivationTier: 1, enlightenmentTier: 1 },
  hours: 1,
});
assert.equal(passiveUse.usesCredited, 0);
assert.equal(passiveUse.progressGained, 1);
assert.equal(passiveUse.creditedUseCount, 1);

// Full 12-rank potential at character capability 12: exact hours to 超然境.
// One-hour actions model one NPC training hour per in-game day; 24-hour
// actions model the maximum player training action.
const expectedOneHourDays = { 1: 648, 6: 432, 12: 309 };
const expectedMaxActionHours = { 1: 648, 6: 432, 12: 312 };
for (const enlightenmentTier of [1, 6, 12]) {
  const npc = simulateToMastery(enlightenmentTier, 1);
  const player = simulateToMastery(enlightenmentTier, 24);
  assert.equal(npc.elapsedHours, expectedOneHourDays[enlightenmentTier]);
  assert.equal(player.elapsedHours, expectedMaxActionHours[enlightenmentTier]);
  assert.equal(npc.final.masteryRealm, 5);
  assert.equal(player.final.masteryRealm, 5);
}

// Compare the single-rank technique mastery window with the existing
// cultivation tier-1 -> tier-2 passive EP curve; this is a calibration
// comparison, not a rewrite of the existing cultivation formula.
const firstBreakthroughEP = TIER_ENERGY_VALUES[2] - TIER_ENERGY_VALUES[1];
const aptitude1BreakthroughHours = firstBreakthroughEP
  / (PASSIVE_EP_GROWTH_V1.baseCultivationEPPerHour * PASSIVE_EP_GROWTH_V1.aptitudeMultipliers[1]);
const aptitude5BreakthroughHours = firstBreakthroughEP
  / (PASSIVE_EP_GROWTH_V1.baseCultivationEPPerHour * PASSIVE_EP_GROWTH_V1.aptitudeMultipliers[5]);
assert.equal(firstBreakthroughEP, 16);
assert.equal(aptitude1BreakthroughHours, 1_600);
assert.ok(Math.abs(aptitude5BreakthroughHours - 533.3333333333334) < 1e-9);
assert.ok(100 < aptitude5BreakthroughHours, 'equal-rank technique mastery must remain shorter than the first cultivation breakthrough even at max aptitude');
assert.ok(47.62 < aptitude5BreakthroughHours, 'high-enlightenment equal-rank mastery remains bounded against cultivation growth');

console.log(JSON.stringify({
  status: 'PASS',
  ruleset: TECHNIQUE_PROGRESSION_RULESET_V2,
  fullTwelveRankMasteryHoursByEnlightenment: expectedOneHourDays,
  fullTwelveRankMasteryHoursAtMaxAction: expectedMaxActionHours,
  firstCultivationBreakthroughHours: {
    aptitude1: aptitude1BreakthroughHours,
    aptitude5: aptitude5BreakthroughHours,
  },
}));
