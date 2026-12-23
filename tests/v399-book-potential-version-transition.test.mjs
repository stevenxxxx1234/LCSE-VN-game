import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const catalog = require('../.test-build/domain/abilityCatalog.js');

const existing = {
  id: 'technique:stable-book-id',
  name: '旧主修心法',
  description: '已有高潜力版本。',
  type: 'cultivation',
  tier: 3,
  potentialTier: 7,
  progressionModelVersion: 2,
  masteryRealm: 2,
  creditedUseCount: 14,
  subTier: 1,
  currentEP: 0,
  category: 'technique',
  subCategory: '主修心法',
  qualityTier: 4,
  proficiency: 65,
  source: '悟道',
  sourceBookIds: [],
  learningSources: [],
  learnedAtHours: 24,
  cooldownHours: 0,
  resourceCost: 1,
  slotIndex: null,
  uses: 14,
  requiresCultivation: true,
  prerequisiteAbilityIds: [],
  effectProfile: { cultivationGrowthBonusBps: 900, proficiencyGrowthBonusBps: 700 },
  definitionId: 'techdef:insight:char-existing:technique:stable-book-id',
  definitionVersion: 1,
  templateId: 'technique.main-heart.v1',
  templateVersion: 1,
  effectMode: 'state',
  effectScope: 'cultivation',
  techniqueModeOrigin: 'explicit-template',
  femaleOnly: false,
  dualCultivation: false,
  femaleNpcOnly: false,
};

const book = { id: 'book-v399-instance', effects: {} };
const base = {
  id: existing.id,
  name: '书籍主修心法',
  description: '由书籍提供的确定性主修心法。',
  category: 'technique',
  subCategory: '主修心法',
  requiresCultivation: true,
  prerequisiteAbilityIds: [],
  resourceCost: 1,
  cooldownHours: 0,
  effectProfile: { cultivationGrowthBonusBps: 1100, proficiencyGrowthBonusBps: 800 },
  damageMode: undefined,
  elementalAffinity: [],
  minimumAptitudeTier: 1,
  templateId: 'technique.main-heart.v1',
  templateVersion: 1,
  effectMode: 'state',
  effectScope: 'cultivation',
  femaleOnly: false,
  dualCultivation: false,
  femaleNpcOnly: false,
};

const lowerBook = catalog.toAbilityRecord({
  book,
  definition: { ...base, bookTier: 5, qualityTier: 3 },
  existing,
  gameTimeInHours: 100,
});
assert.equal(lowerBook.tier, 3);
assert.equal(lowerBook.potentialTier, 7);
assert.equal(lowerBook.qualityTier, 4);
assert.equal(lowerBook.definitionId, existing.definitionId,
  'a lower/equal legacy book cannot replace a stronger existing canonical reference');
assert.equal(lowerBook.definitionVersion, 1);

const higherLegacyBook = catalog.toAbilityRecord({
  book: { ...book, id: 'book-v399-higher-legacy' },
  definition: { ...base, name: '九阶新主修心法', bookTier: 9, qualityTier: 5 },
  existing,
  gameTimeInHours: 120,
});
assert.equal(higherLegacyBook.tier, 3,
  'higher potential never promotes the current runtime tier on acquisition');
assert.equal(higherLegacyBook.potentialTier, 9);
assert.equal(higherLegacyBook.qualityTier, 5);
assert.equal(higherLegacyBook.proficiency, existing.proficiency);
assert.equal(higherLegacyBook.creditedUseCount, existing.creditedUseCount);
assert.equal(higherLegacyBook.definitionId, undefined,
  'an upgraded legacy book without its own canonical reference must clear the stale prior ref');
assert.equal(higherLegacyBook.definitionVersion, undefined);

const higherCanonicalBook = catalog.toAbilityRecord({
  book: { ...book, id: 'book-v399-higher-canonical' },
  definition: {
    ...base,
    name: '九阶规范主修心法',
    bookTier: 9,
    qualityTier: 5,
    definitionId: 'techdef:faction:rank-nine-heart',
    definitionVersion: 2,
  },
  existing,
  gameTimeInHours: 120,
});
assert.equal(higherCanonicalBook.definitionId, 'techdef:faction:rank-nine-heart');
assert.equal(higherCanonicalBook.definitionVersion, 2,
  'an explicit canonical source-book ref wins over the old mastered ref during a true upgrade');
assert.equal(higherCanonicalBook.tier, 3);
assert.equal(higherCanonicalBook.potentialTier, 9);

console.log('V399 legacy book potential upgrade preserves runtime/proficiency and advances canonical versioning — PASS');
