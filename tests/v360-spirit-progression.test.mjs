import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reconcileSpiritProgression, SPIRIT_PROGRESSION_RULESET_V1, SPIRIT_PROGRESSION_RULESET_V4 } from '../.test-build/domain/spiritProgressionRules.js';
import { calculateAptitudeDerivedEP } from '../.test-build/domain/aptitudeRules.js';
import { MAX_CULTIVATION_TIER, TIER_ENERGY_VALUES } from '../.test-build/domain/numericRulePack.js';

const aptitudeFactors = { 1: 0.2, 2: 0.4, 3: 0.6, 4: 0.8, 5: 1.0 };
const linked = (cultivationEP, aptitudeTier) => cultivationEP * aptitudeFactors[aptitudeTier];
assert.equal(SPIRIT_PROGRESSION_RULESET_V1.id, 'cultivation-linked-spirit-progression-v1');
assert.equal(SPIRIT_PROGRESSION_RULESET_V4.cultivationBreakthrough, 'active-spirit-technique-bonus-on-current-spirit-per-tier-and-subtier-crossing');
for (let tier = 1; tier <= 5; tier += 1) assert.equal(calculateAptitudeDerivedEP(2500, tier), linked(2500, tier));

// Setup preserves the exact selected spirit state, including zero and a value
// below the cultivation/aptitude-linked projection. The signed offset is the
// durable difference from the linked component, not a replacement formula.
const initial = reconcileSpiritProgression({
  baseCultivationEP: 0, nextCultivationEP: 2500, baseSpiritEP: 0, requestedSpiritEP: 500,
  baseSpiritAptitudeTier: 2, nextSpiritAptitudeTier: 2, hasExistingCharacter: false,
  requestedSpiritEPProgressionOffset: 500 - linked(2500, 2),
});
assert.equal(initial.spiritEP, 500);
assert.equal(initial.spiritEPProgressionOffset, -500);
const explicitZero = reconcileSpiritProgression({
  baseCultivationEP: 0, nextCultivationEP: 2500, baseSpiritEP: 0, requestedSpiritEP: 0,
  baseSpiritAptitudeTier: 2, nextSpiritAptitudeTier: 2, hasExistingCharacter: false,
  requestedSpiritEPProgressionOffset: -1000,
});
assert.equal(explicitZero.spiritEP, 0);

// Without a dedicated spirit method, every cultivation EP increment continues
// to use the fixed spirit-aptitude factor; no extra breakthrough multiplier is
// added. The same projection is used for player and NPC through the Character Store.
for (let aptitudeTier = 1; aptitudeTier <= 5; aptitudeTier += 1) {
  const advanced = reconcileSpiritProgression({
    baseCultivationEP: 2500, nextCultivationEP: 5000,
    baseSpiritEP: linked(2500, aptitudeTier), requestedSpiritEP: linked(2500, aptitudeTier),
    baseSpiritAptitudeTier: aptitudeTier, nextSpiritAptitudeTier: aptitudeTier,
    hasExistingCharacter: true, allowIndependentSpiritGrowth: false,
    baseSpiritEPProgressionOffset: 0,
  });
  assert.equal(advanced.spiritEP, linked(5000, aptitudeTier));
}

// Major-tier boundary: current spirit is 1,800 EP. The active method adds 20%
// of that current state (360), not 20% of the cultivation-linked delta.
const majorBreakthrough = reconcileSpiritProgression({
  baseCultivationEP: 2500, nextCultivationEP: 2501, baseSpiritEP: 1800, requestedSpiritEP: 1800,
  baseSpiritAptitudeTier: 2, nextSpiritAptitudeTier: 2, hasExistingCharacter: true,
  allowIndependentSpiritGrowth: true, baseSpiritEPProgressionOffset: 800, spiritGrowthBonusBps: 2000,
});
assert.equal(majorBreakthrough.cultivationTierBreakthroughCount, 1);
assert.equal(majorBreakthrough.techniqueBreakthroughBonusEP, 360);
assert.equal(majorBreakthrough.spiritEP, 2160.4);

// Sub-tier advancement (not a major realm change) must trigger the same rule.
// Starting spirit is below the aptitude baseline: the method still uses the
// current 1,800 spirit EP as its base and adds 360 at the breakthrough.
const subTierBreakthrough = reconcileSpiritProgression({
  baseCultivationEP: 5000, nextCultivationEP: 5100, baseSpiritEP: 1800, requestedSpiritEP: 1800,
  baseSpiritAptitudeTier: 2, nextSpiritAptitudeTier: 2, hasExistingCharacter: true,
  allowIndependentSpiritGrowth: true, baseSpiritEPProgressionOffset: -200, spiritGrowthBonusBps: 2000,
});
assert.equal(subTierBreakthrough.cultivationTierBreakthroughCount, 1);
assert.equal(subTierBreakthrough.techniqueBreakthroughBonusEP, 360);
assert.equal(subTierBreakthrough.spiritEP, 2200);

// Passing multiple cultivation stages in one authoritative update compounds
// each method bonus on the spirit state already reached at the next boundary.
const multiStage = reconcileSpiritProgression({
  baseCultivationEP: 2500, nextCultivationEP: 7501, baseSpiritEP: 1800, requestedSpiritEP: 1800,
  baseSpiritAptitudeTier: 2, nextSpiritAptitudeTier: 2, hasExistingCharacter: true,
  allowIndependentSpiritGrowth: true, baseSpiritEPProgressionOffset: 800, spiritGrowthBonusBps: 2000,
});
assert.equal(multiStage.cultivationTierBreakthroughCount, 3);
assert.equal(multiStage.techniqueBreakthroughBonusEP, 1950.4);
assert.equal(multiStage.spiritEP, 5750.8);

// A change wholly inside the same displayed sub-tier has no breakthrough
// multiplier; it only receives the aptitude-linked increase.
const withinStage = reconcileSpiritProgression({
  baseCultivationEP: 5100, nextCultivationEP: 5200, baseSpiritEP: 1840, requestedSpiritEP: 1840,
  baseSpiritAptitudeTier: 2, nextSpiritAptitudeTier: 2, hasExistingCharacter: true,
  allowIndependentSpiritGrowth: true, baseSpiritEPProgressionOffset: -200, spiritGrowthBonusBps: 2000,
});
assert.equal(withinStage.cultivationTierBreakthroughCount, 0);
assert.equal(withinStage.techniqueBreakthroughBonusEP, 0);
assert.equal(withinStage.spiritEP, 1880);

// Prove generated boundaries cover each of the 12 displayed cultivation tiers
// and all three internal sub-tier advancements per tier.
let expectedThresholdCount = 0;
for (let tier = 1; tier <= MAX_CULTIVATION_TIER; tier += 1) {
  const lower = TIER_ENERGY_VALUES[tier - 1];
  const upper = TIER_ENERGY_VALUES[tier];
  for (let stage = 0; stage < 4; stage += 1) {
    const threshold = lower + (upper - lower) * stage / 4;
    const crossed = reconcileSpiritProgression({
      baseCultivationEP: threshold, nextCultivationEP: threshold + Math.max(0.001, (upper-lower)*0.001),
      baseSpiritEP: calculateAptitudeDerivedEP(threshold, 2), requestedSpiritEP: calculateAptitudeDerivedEP(threshold, 2),
      baseSpiritAptitudeTier: 2, nextSpiritAptitudeTier: 2, hasExistingCharacter: true,
      allowIndependentSpiritGrowth: true, baseSpiritEPProgressionOffset: 0, spiritGrowthBonusBps: 1000,
    });
    assert.equal(crossed.cultivationTierBreakthroughCount, 1, `threshold tier ${tier} stage ${stage}`);
    expectedThresholdCount += 1;
  }
}
assert.equal(expectedThresholdCount, 48);

// Simultaneous authorized passive spirit growth is added once, independently
// from cultivation-linked gain and the discrete technique breakthrough bonus.
const simultaneous = reconcileSpiritProgression({
  baseCultivationEP: 5100, nextCultivationEP: 5200, baseSpiritEP: 1840, requestedSpiritEP: 1852.5,
  baseSpiritAptitudeTier: 2, nextSpiritAptitudeTier: 2, hasExistingCharacter: true,
  allowIndependentSpiritGrowth: true, baseSpiritEPProgressionOffset: -200, spiritGrowthBonusBps: 2000,
});
assert.equal(simultaneous.requestedIndependentDeltaEP, 12.5);
assert.equal(simultaneous.spiritEP, 1892.5);

// V20.72.6 v2 saves intentionally preserved the signed offset of the setup
// dropdown. When upgrading to v4, that saved selection must not be uplifted.
const v2BelowLinked = reconcileSpiritProgression({
  baseCultivationEP: 2500, nextCultivationEP: 2500, baseSpiritEP: 500, requestedSpiritEP: 500,
  baseSpiritAptitudeTier: 2, nextSpiritAptitudeTier: 2, hasExistingCharacter: true,
  baseProgressionRuleVersion: 2, allowIndependentSpiritGrowth: false,
});
assert.equal(v2BelowLinked.spiritEP, 500);
assert.equal(v2BelowLinked.spiritEPProgressionOffset, -500);
const v2BelowLinkedAfterGrowth = reconcileSpiritProgression({
  baseCultivationEP: 2500, nextCultivationEP: 5000, baseSpiritEP: 500, requestedSpiritEP: 500,
  baseSpiritAptitudeTier: 2, nextSpiritAptitudeTier: 2, hasExistingCharacter: true,
  baseProgressionRuleVersion: 2, allowIndependentSpiritGrowth: false,
});
assert.equal(v2BelowLinkedAfterGrowth.spiritEP, 1500);
const v4MissingOffsetFallback = reconcileSpiritProgression({
  baseCultivationEP: 2500, nextCultivationEP: 2500, baseSpiritEP: 500, requestedSpiritEP: 500,
  baseSpiritAptitudeTier: 2, nextSpiritAptitudeTier: 2, hasExistingCharacter: true,
  baseProgressionRuleVersion: 4, allowIndependentSpiritGrowth: false,
});
assert.equal(v4MissingOffsetFallback.spiritEP, 500, 'a v4 record missing an optional offset is reconstructed from its authoritative current EP');

// Legacy unmarked saves without the additive offset retain prior migration
// policy; below-linked historical values are normalized on authoritative write.
const legacyUnderlinked = reconcileSpiritProgression({
  baseCultivationEP: 2500, nextCultivationEP: 5000, baseSpiritEP: 300, requestedSpiritEP: 300,
  baseSpiritAptitudeTier: 2, nextSpiritAptitudeTier: 2, hasExistingCharacter: true,
  allowIndependentSpiritGrowth: false,
});
assert.equal(legacyUnderlinked.spiritEP, 2000);

// Aptitude reclassification changes only the linked component and retains the
// existing signed offset; this does not retroactively grant a technique bonus.
const aptitudeChanged = reconcileSpiritProgression({
  baseCultivationEP: 2500, nextCultivationEP: 2500, baseSpiritEP: 1800, requestedSpiritEP: 1800,
  baseSpiritAptitudeTier: 2, nextSpiritAptitudeTier: 4, hasExistingCharacter: true,
  allowIndependentSpiritGrowth: false, baseSpiritEPProgressionOffset: 800,
});
assert.equal(aptitudeChanged.spiritEP, 2800);

// Invalid values are rejected before entering the authoritative character state.
assert.throws(() => reconcileSpiritProgression({
  baseCultivationEP: Number.NaN, nextCultivationEP: 1, baseSpiritEP: 0, requestedSpiritEP: 0,
  baseSpiritAptitudeTier: 1, nextSpiritAptitudeTier: 1, hasExistingCharacter: false,
}), /INVALID_SPIRIT_PROGRESSION_BASE_CULTIVATION_EP/);
assert.throws(() => reconcileSpiritProgression({
  baseCultivationEP: 0, nextCultivationEP: 1, baseSpiritEP: 0, requestedSpiritEP: 0,
  baseSpiritAptitudeTier: 1, nextSpiritAptitudeTier: 1, hasExistingCharacter: false,
  spiritGrowthBonusBps: 5001,
}), /INVALID_SPIRIT_PROGRESSION_TECHNIQUE_BONUS/);

// Integration guards: one Character Store authority serves player and NPC;
// initial template dropdown selection persists an exact signed offset.
const store = readFileSync('stores/useCharacterStore.ts', 'utf8');
assert.match(store, /reconcileSpiritProgression\(/);
assert.match(store, /baseProgressionRuleVersion:\s*baseChar\.spiritProgressionRuleVersion/);
assert.match(store, /baseSpiritEPProgressionOffset:\s*s_base\.spiritEPProgressionOffset/);
assert.match(store, /requestedSpiritEPProgressionOffset:\s*s_new\.spiritEPProgressionOffset/);
assert.match(store, /spiritGrowthBonusBps:\s*activeSpiritGrowthBonusBps/);
assert.match(store, /allowIndependentSpiritGrowth:\s*activeSpiritGrowthBonusBps\s*>\s*0/);
assert.match(store, /spiritEPProgressionOffset:\s*spiritProgression\.spiritEPProgressionOffset/);
assert.match(store, /hasExistingCharacter:\s*typeof baseChar\.characterId/);
assert.match(store, /const activeTechniqueBonuses = resolveTechniqueRuntimeBonuses/);
assert.match(store, /const activeSpiritGrowthBonusBps = activeTechniqueBonuses\.spiritGrowthBonusBps/);
assert.match(store, /spiritProgressionRuleVersion:\s*4/); // upgraded writes carry the new rule marker.
const template = readFileSync('services/templateApplier.ts', 'utf8');
assert.match(template, /spiritEPProgressionOffset:\s*getEPForTier\(spiritTier/);
assert.match(template, /calculateAptitudeDerivedEP\(getEPForTier\(cultTier/);
assert.match(template, /sanitizeAndCalculateStats\(partial, \{\}\)/);
assert.match(readFileSync('services/genesisEngine.ts', 'utf8'), /sanitizeAndCalculateStats\(characterData, \{\}\)/);
const passive = readFileSync('domain/numericCalculationRules.ts', 'utf8');
assert.match(passive, /techniqueBonuses\.spiritGrowthBonusBps\s*>\s*0/);
assert.match(passive, /SPIRIT_PROGRESSION_RULESET_V4/);
assert.match(readFileSync('services/actionHandler.ts', 'utf8'), /const projectedCharacter = characterStore\.sanitizeAndCalculateStats/);

console.log('V360 spirit progression V4: PASS');
