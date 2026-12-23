import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/techniqueProgressionRules.js');
const base = {
  id: 'secret_art:v402-burst',
  category: 'secret_art',
  subCategory: '爆发绝招',
  tier: 1,
  potentialTier: 7,
  progressionModelVersion: 2,
  proficiency: 0,
  masteryRealm: 1,
  qualityTier: 4,
  uses: 2,
  creditedUseCount: 0,
};
const context = { cultivationTier: 7, spiritTier: 7, enlightenmentTier: 1 };

const active = rules.calculateTechniqueProgression({
  ability: { ...base, effectMode: 'active' },
  context,
  hours: 1,
});
assert.equal(active.usesCredited, 2);
assert.equal(active.creditedUseCount, 2);
assert.equal(active.progressGained, 4.2,
  'two newly credited active uses add to the same deterministic time-progress formula');

const stateOnly = rules.calculateTechniqueProgression({
  ability: { ...base, effectMode: 'state' },
  context,
  hours: 1,
});
assert.equal(stateOnly.usesCredited, 0);
assert.equal(stateOnly.creditedUseCount, 0);
assert.equal(stateOnly.progressGained, 2.2,
  'a state-only burst template does not get fictional successful activation credit');

const passive = rules.calculateTechniqueProgression({
  ability: { ...base, effectMode: 'passive' },
  context,
  hours: 1,
});
assert.equal(passive.usesCredited, 0);
assert.equal(passive.creditedUseCount, 0);

const legacyBurst = rules.calculateTechniqueProgression({
  ability: { ...base, effectMode: undefined, techniqueModeOrigin: 'legacy-default' },
  context,
  hours: 1,
});
assert.equal(legacyBurst.usesCredited, 2,
  'records explicitly marked with legacy-default mode provenance keep the original active burst compatibility rule');

const killing = rules.calculateTechniqueProgression({
  ability: { ...base, category: 'technique', subCategory: '杀法', effectMode: 'active' },
  context,
  hours: 1,
});
assert.equal(killing.usesCredited, 2);
const spiritAttack = rules.calculateTechniqueProgression({
  ability: { ...base, category: 'spirit_technique', subCategory: '精神攻击', effectMode: 'active' },
  context,
  hours: 1,
});
assert.equal(spiritAttack.usesCredited, 2);

assert.throws(() => rules.calculateTechniqueProgression({
  ability: { ...base, effectMode: 'state', uses: 0, creditedUseCount: 1 },
  context,
  hours: 1,
}), /TECHNIQUE_USE_CREDIT_WATERMARK_INVALID/);

console.log('V402 progression use credit respects explicit active/state/passive templates — PASS');
