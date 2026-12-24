import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/techniqueProgressionRules.js');

const base = {
  id: 'technique:v405-low-potential',
  category: 'technique',
  subCategory: '主修心法',
  tier: 1,
  potentialTier: 3,
  progressionModelVersion: 2,
  proficiency: 0,
  masteryRealm: 1,
  creditedUseCount: 0,
  uses: 0,
  qualityTier: 3,
  effectMode: 'state',
  techniqueModeOrigin: 'explicit-template',
};

const highCultivation = { cultivationTier: 12, spiritTier: 8, enlightenmentTier: 1 };
const state = rules.resolveTechniqueRuntimeState(base, highCultivation);
assert.equal(state.categoryCeiling, 12,
  'character cultivation capability remains independent from a rank-three technique potential');
assert.equal(state.effectiveCeiling, 3,
  'the actual running ceiling remains the lesser of character rank and technique potential');
assert.equal(state.effectiveRuntimeTier, 1);

const progress = rules.calculateTechniqueProgression({
  ability: base,
  context: highCultivation,
  hours: 1,
});
assert.equal(progress.progressGained, 3.2,
  'rank gap is character rank 12 minus runtime rank 1, not potential 3 minus runtime rank 1');
assert.equal(progress.effectiveCeiling, 3,
  'the larger training multiplier must not bypass the potential ceiling');

const potentialEnd = rules.resolveTechniqueRuntimeState({
  ...base,
  tier: 3,
  proficiency: 100,
  masteryRealm: 4,
}, highCultivation);
assert.equal(potentialEnd.categoryCeiling, 12);
assert.equal(potentialEnd.effectiveCeiling, 3);
assert.equal(potentialEnd.isAtPotentialCeiling, true);
assert.equal(potentialEnd.isAtCapabilityCeiling, false);
assert.equal(potentialEnd.masteryRealm, 4,
  'a lower potential ceiling does not grant 超然境 when the character rank is higher');
assert.equal(potentialEnd.canTrain, false,
  'rank-three potential at 100% 大圆满 is capped and cannot accumulate more hidden progress');

const lastStep = rules.calculateTechniqueProgression({
  ability: { ...base, tier: 3, proficiency: 99, masteryRealm: 4 },
  context: highCultivation,
  hours: 1,
});
assert.equal(lastStep.tier, 3);
assert.equal(lastStep.proficiency, 100);
assert.equal(lastStep.masteryRealm, 4,
  'reaching potential-only max rank produces 大圆满, not 超然境');

const matchedCharacter = rules.resolveTechniqueRuntimeState({
  ...base,
  tier: 3,
  proficiency: 100,
  masteryRealm: 4,
}, { cultivationTier: 3, spiritTier: 2, enlightenmentTier: 1 });
assert.equal(matchedCharacter.categoryCeiling, 3);
assert.equal(matchedCharacter.effectiveCeiling, 3);
assert.equal(matchedCharacter.isAtCapabilityCeiling, true);
assert.equal(matchedCharacter.masteryRealm, 5,
  'a rank-three technique at 100% remains eligible for 超然境 when the character capability rank is also three');

const spiritLowPotential = rules.calculateTechniqueProgression({
  ability: { ...base, id: 'spirit_technique:v405-low-potential', category: 'spirit_technique',
    subCategory: '精神修炼', potentialTier: 3 },
  context: highCultivation,
  hours: 1,
});
assert.equal(spiritLowPotential.effectiveCeiling, 3);
assert.equal(spiritLowPotential.progressGained, 2.4,
  'spirit technique training uses min(cultivation rank, spirit rank) as the character-side gap reference');

const breakthroughBefore = rules.resolveTechniqueRuntimeState({
  ...base,
  potentialTier: 7,
  tier: 3,
  proficiency: 100,
  masteryRealm: 5,
}, { cultivationTier: 4, spiritTier: 4, enlightenmentTier: 1 });
assert.equal(breakthroughBefore.effectiveRuntimeTier, 4);
assert.equal(breakthroughBefore.proficiency, 0);
assert.equal(breakthroughBefore.masteryRealm, 1);
assert.equal(breakthroughBefore.needsRolloverPersistence, true,
  'when potential permits further advancement, a character breakthrough still rolls the previous 超然境 into next-rank 初境');

console.log('V405 technique potential ceiling, character-rank gap and 超然境 boundary — PASS');
