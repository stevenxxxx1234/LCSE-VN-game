import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/techniqueProgressionRules.js');

const legacy = (patch = {}) => ({
  id: 'technique:v410-legacy',
  category: 'technique',
  subCategory: '主修心法',
  tier: 3,
  potentialTier: 3,
  proficiency: 100,
  qualityTier: 3,
  subTier: 4,
  uses: 0,
  ...patch,
});

const lowerPotential = rules.migrateLegacyTechniqueForExplicitWrite({
  ability: legacy({ potentialTier: 3 }),
  context: { cultivationTier: 12, spiritTier: 8, enlightenmentTier: 1 },
});
assert.equal(lowerPotential.progressionModelVersion, 2);
assert.equal(lowerPotential.tier, 3);
assert.equal(lowerPotential.potentialTier, 3);
assert.equal(lowerPotential.proficiency, 100);
assert.equal(lowerPotential.masteryRealm, 4,
  'legacy 100% 大圆满 at a potential-only cap must not be promoted to 超然境');

const matchedCapability = rules.migrateLegacyTechniqueForExplicitWrite({
  ability: legacy({ potentialTier: 7 }),
  context: { cultivationTier: 3, spiritTier: 8, enlightenmentTier: 1 },
});
assert.equal(matchedCapability.tier, 3);
assert.equal(matchedCapability.potentialTier, 7);
assert.equal(matchedCapability.masteryRealm, 5,
  'legacy migration grants 超然境 when the attained rank matches the current character capability');

const spiritPotentialOnly = rules.migrateLegacyTechniqueForExplicitWrite({
  ability: legacy({
    id: 'spirit_technique:v410-legacy',
    category: 'spirit_technique',
    subCategory: '精神修炼',
    potentialTier: 3,
  }),
  context: { cultivationTier: 12, spiritTier: 8, enlightenmentTier: 1 },
});
assert.equal(spiritPotentialOnly.masteryRealm, 4,
  'spirit technique potential-only ceiling does not grant 超然境 when the character spirit rank is higher');

const spiritMatched = rules.migrateLegacyTechniqueForExplicitWrite({
  ability: legacy({
    id: 'spirit_technique:v410-matched',
    category: 'spirit_technique',
    subCategory: '精神修炼',
    potentialTier: 7,
  }),
  context: { cultivationTier: 12, spiritTier: 3, enlightenmentTier: 1 },
});
assert.equal(spiritMatched.masteryRealm, 5,
  'spirit technique 超然境 uses the min(cultivation, spirit) capability ceiling');

console.log('V410 legacy migration grants 超然境 only at character capability ceiling — PASS');
