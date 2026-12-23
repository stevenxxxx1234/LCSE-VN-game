import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../.test-build/domain/v213ModelExtensions.js');
require('../.test-build/domain/v215ModelExtensions.js');
const library = require('../.test-build/domain/techniqueLibraryRules.js');
const academy = require('../.test-build/domain/factionAcademyRules.js');
const factionBooks = require('../.test-build/domain/factionLibraryRules.js');
const { ItemType } = require('../.test-build/types.js');

const definition = library.buildTechniqueDefinition({
  definitionId: 'techdef:cross-path-female-heart',
  definitionVersion: 1,
  name: '合元女心经',
  description: '女性 NPC 专属主修心法；自身修炼与双修增益分别结算。',
  category: 'technique',
  subCategory: '主修心法',
  potentialTier: 7,
  qualityTier: 4,
  femaleOnly: true,
  dualCultivation: true,
  femaleNpcOnly: true,
  effectMode: 'state',
  effectScope: 'cultivation',
  createdAtWorldHours: 48,
});

const book = library.buildTechniqueDefinitionBook({
  definition,
  bookInstanceId: 'owned-book-cross-path-001',
  price: 2500,
  factionId: 'faction-library-001',
});
assert.equal(book.type, ItemType.TECHNIQUE_BOOK);
assert.equal(book.grade.tier, 7);
assert.equal(book.grade.rarityTier, 4);
assert.equal(book.effects.abilityDefinition.definitionId, definition.definitionId);
assert.equal(book.effects.abilityDefinition.definitionVersion, 1);
assert.equal(book.effects.abilityDefinition.dualCultivation, true);
assert.equal(library.resolveAndValidateTechniqueDefinitionReference(
  [definition], book.effects.abilityDefinition,
).definitionVersion, 1, 'new books must prove their embedded snapshot against the exact library version');
assert.equal(book.effects.abilityDefinition.effectProfile.cultivationGrowthBonusBps,
  book.effects.abilityDefinition.effectProfile.dualCultivationGrowthBonusBps);

const offer = academy.createFactionOfferFromTechniqueDefinition({
  definition, factionId: 'faction-course-001', tuition: 600,
});
assert.equal(offer.definitionId, definition.definitionId);
assert.equal(offer.definitionVersion, 1);
assert.equal(offer.tier, 7);
assert.equal(offer.femaleOnly, true);
assert.equal(offer.dualCultivation, true);
assert.equal(offer.femaleNpcOnly, true);
assert.deepEqual(academy.validateFactionLearningOffer(offer), []);
assert.equal(library.resolveAndValidateTechniqueDefinitionReference([definition], offer).definitionId,
  definition.definitionId, 'faction courses are exact immutable library references');

const libraryOffers = factionBooks.createDefaultFactionLibraryOffers({
  idPrefix: 'faction-library-001',
  learningOffers: [offer],
});
assert.equal(libraryOffers.length, 1);
assert.equal(libraryOffers[0].definitionId, definition.definitionId);
assert.equal(libraryOffers[0].definitionVersion, 1);
assert.equal(libraryOffers[0].description, offer.description,
  'canonical library description remains an immutable snapshot; only legacy offers get the repeat-purchase decoration');

const purchasedBook = factionBooks.buildFactionLibraryBook({
  offer: libraryOffers[0],
  purchaseId: 'purchased-tech-book-001',
  factionId: 'faction-library-001',
});
assert.equal(purchasedBook.effects.abilityDefinition.definitionId, definition.definitionId);
assert.equal(purchasedBook.effects.abilityDefinition.definitionVersion, 1);
assert.equal(purchasedBook.effects.abilityDefinition.femaleOnly, true);
assert.equal(purchasedBook.effects.abilityDefinition.dualCultivation, true);
assert.equal(purchasedBook.effects.abilityDefinition.femaleNpcOnly, true);
assert.equal(purchasedBook.effects.abilityDefinition.effectMode, 'state');
assert.equal(purchasedBook.effects.abilityDefinition.effectScope, 'cultivation');
assert.equal(library.resolveAndValidateTechniqueDefinitionReference(
  [definition], purchasedBook.effects.abilityDefinition,
).definitionId, definition.definitionId,
'books purchased from the faction library preserve the exact source definition version');
assert.throws(() => library.resolveAndValidateTechniqueDefinitionReference(
  [definition], { ...purchasedBook.effects.abilityDefinition, name: '伪造的心法' },
), /TECHNIQUE_DEFINITION_REFERENCE_SNAPSHOT_MISMATCH/);
assert.throws(() => library.resolveAndValidateTechniqueDefinitionReference(
  [definition], { ...book.effects.abilityDefinition, definitionVersion: 99 },
), /TECHNIQUE_DEFINITION_REFERENCE_NOT_FOUND_OR_AMBIGUOUS/);

const renamedVersion = library.buildTechniqueDefinition({
  ...definition,
  definitionVersion: 2,
  name: '合元女心经·修订本',
  createdAtWorldHours: definition.createdAtWorldHours,
  updatedAtWorldHours: 50,
});
assert.equal(library.resolveTechniqueDefinitionVersion([definition, renamedVersion], definition.definitionId, 1).name, '合元女心经');
assert.equal(library.resolveTechniqueDefinitionVersion([definition, renamedVersion], definition.definitionId, 2).name, '合元女心经·修订本');

const referenceRows = library.collectTechniqueDefinitionReferences([
  { ownerType: 'character-ability', ownerId: 'character_female_001', value: { skills: [{ definitionId: definition.definitionId, definitionVersion: 1 }] }, description: 'learned record' },
  { ownerType: 'owned-book', ownerId: 'inventory_owner_001', value: { assets: { items: [book] } }, description: 'owned source book' },
  { ownerType: 'faction-course', ownerId: 'faction-course-001', value: { techniqueOffers: [offer] }, description: 'faction course reference' },
  { ownerType: 'faction-library', ownerId: 'faction-library-001', value: { libraryOffers }, description: 'faction book listing' },
  { ownerType: 'npc-memory', ownerId: 'npc_female_001', value: { memories: [{ rememberedDefinition: { definitionId: definition.definitionId, definitionVersion: 1 } }] }, description: 'NPC memory reference' },
]);
assert.equal(referenceRows.length, 5);
assert.deepEqual([...new Set(referenceRows.map(row => row.ownerType))].sort(),
  ['character-ability', 'faction-course', 'faction-library', 'npc-memory', 'owned-book']);
assert.throws(() => library.buildTechniqueDefinitionBook({
  definition: { ...definition, status: 'retired' }, bookInstanceId: 'owned-book-retired-001', price: 0,
}), /TECHNIQUE_DEFINITION_RETIRED/);

console.log('V391 technique library/book/faction/learning reference integration — PASS');
