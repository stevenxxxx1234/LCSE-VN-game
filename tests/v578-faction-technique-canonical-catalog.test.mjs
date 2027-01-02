import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/factionTechniqueCatalogRules.js');
const academy = require('../.test-build/domain/factionAcademyRules.js');
const factionLibraryRules = require('../.test-build/domain/factionLibraryRules.js');
const techniqueRules = require('../.test-build/domain/techniqueRules.js');
const libraryRules = require('../.test-build/domain/techniqueLibraryRules.js');

const factionId = 'faction_pre04_canonical01';
const country = { id: 'country_pre04_01', name: '东洲', description: 'PRE-04 fixture', cities: [], factions: [{
  id: factionId, name: '青云宗', description: '以修行为核心的传承组织。', tier: 4, organizationType: 'sect',
  learningOffers: [], techniqueOffers: academy.createDefaultFactionTechniqueOffers({
    idPrefix: factionId, organizationType: 'sect', factionName: '青云宗',
    factionDescription: '以修行为核心的传承组织。', factionTier: 4, forceCultivation: true,
  }), libraryOffers: [],
}] };
const originalOffers = country.factions[0].techniqueOffers;

// Legacy vocational course books intentionally have no immutable technique identity.
// Do not materialize own-properties with undefined values: the cross-object reference
// collector correctly treats any present-but-invalid identity field as a hard error.
const legacyCourseBookSource = academy.createDefaultFactionLearningOffers({
  idPrefix: factionId, organizationType: 'sect', factionName: '青云宗',
  factionDescription: '以修行为核心的传承组织。',
})[0];
const legacyCourseBooks = factionLibraryRules.createDefaultFactionLibraryOffers({
  idPrefix: factionId, learningOffers: [legacyCourseBookSource],
});
assert.equal(Object.hasOwn(legacyCourseBooks[0], 'definitionId'), false);
assert.equal(Object.hasOwn(legacyCourseBooks[0], 'definitionVersion'), false);
assert.deepEqual(
  factionLibraryRules.createDefaultFactionLibraryOffers({
    idPrefix: factionId, learningOffers: [null, legacyCourseBookSource],
  }).map(row => row.id),
  legacyCourseBooks.map(row => row.id),
  'null legacy course rows retain the existing filter behavior',
);
assert.deepEqual(libraryRules.collectTechniqueDefinitionReferences([{
  ownerType: 'faction-course', ownerId: 'country_pre04_01',
  value: { factions: [{ libraryOffers: legacyCourseBooks }] }, description: 'legacy course fixture',
}]), [], 'legacy course books without definition identity are not malformed technique references');
assert.throws(() => factionLibraryRules.createDefaultFactionLibraryOffers({
  idPrefix: factionId,
  learningOffers: [{ ...legacyCourseBookSource, definitionId: 'techdef:partial-course' }],
}), /FACTION_LIBRARY_TECHNIQUE_REFERENCE_PARTIAL/u,
'partial immutable identity must fail closed rather than be silently stripped');

const first = rules.canonicalizeFactionTechniqueCatalogs([country], [], 0);
assert.equal(first.changed, true);
assert.equal(first.definitionsToCreate.length, originalOffers.length);
const faction = first.countries[0].factions[0];
assert.equal(faction.techniqueOffers.length, originalOffers.length);
assert.equal(faction.libraryOffers.length, originalOffers.length);
assert.ok(faction.techniqueOffers.every(row => row.definitionId && Number.isInteger(row.definitionVersion)));
assert.ok(faction.libraryOffers.every(row => row.definitionId && Number.isInteger(row.definitionVersion)));
assert.equal(new Set(faction.techniqueOffers.map(row => row.definitionId)).size, originalOffers.length);
for (const offer of faction.techniqueOffers) {
  const definition = first.definitionsToCreate.find(row => row.definitionId === offer.definitionId && row.definitionVersion === offer.definitionVersion);
  assert.ok(definition);
  assert.equal(definition.source, 'faction');
  assert.equal(libraryRules.resolveAndValidateTechniqueDefinitionReference(first.definitionsToCreate, offer)?.definitionId, definition.definitionId);
  const book = faction.libraryOffers.find(row => row.sourceOfferId === offer.id);
  assert.ok(book, 'every faction technique has exactly one linked library book offer');
  assert.equal(libraryRules.resolveAndValidateTechniqueDefinitionReference(first.definitionsToCreate, book)?.definitionId, definition.definitionId);
}
const second = rules.canonicalizeFactionTechniqueCatalogs(first.countries, first.definitionsToCreate, 0);
assert.equal(second.changed, false, 'canonicalization must be idempotent after one committed migration');
assert.equal(second.definitionsToCreate.length, 0);

// Legacy technique rows stored inside learningOffers are split once and linked to the same canonical library.
const legacyTechnique = structuredClone(originalOffers[0]);
const legacyCourse = academy.createDefaultFactionLearningOffers({ idPrefix: factionId, organizationType: 'sect', factionName: '青云宗', factionDescription: '以修行为核心的传承组织。' })[0];
const legacy = rules.canonicalizeFactionTechniqueCatalogs([{ ...country, factions: [{ ...country.factions[0], learningOffers: [legacyTechnique, legacyCourse], techniqueOffers: [], libraryOffers: [] }] }], [], 0);
assert.equal(legacy.countries[0].factions[0].learningOffers.length, 1);
assert.equal(legacy.countries[0].factions[0].learningOffers[0].id, legacyCourse.id);
assert.equal(legacy.countries[0].factions[0].techniqueOffers.length, 1);
assert.ok(legacy.countries[0].factions[0].techniqueOffers[0].definitionId);

// A technique book that predates the dedicated techniqueOffers array is recovered, not silently dropped.
const legacyBook = factionLibraryRules.createDefaultFactionLibraryOffers({ idPrefix: factionId, learningOffers: [originalOffers[0]] })[0];
const orphan = rules.canonicalizeFactionTechniqueCatalogs([{ ...country, factions: [{ ...country.factions[0], techniqueOffers: [], libraryOffers: [{ ...legacyBook, sourceOfferId: undefined }] }] }], [], 0);
assert.equal(orphan.countries[0].factions[0].techniqueOffers.length, 1);
assert.equal(orphan.countries[0].factions[0].libraryOffers.length, 1);
assert.equal(orphan.countries[0].factions[0].libraryOffers[0].id, legacyBook.id);
assert.ok(orphan.countries[0].factions[0].libraryOffers[0].sourceOfferId);
assert.ok(orphan.countries[0].factions[0].techniqueOffers[0].definitionId);

// Canonical library edits advance the faction snapshot to the current active immutable version.
const originalDefinition = first.definitionsToCreate[0];
const revisedDefinition = libraryRules.buildTechniqueDefinition({
  ...originalDefinition, definitionVersion: 2, name: originalDefinition.name + '·修订',
  description: originalDefinition.description + ' 修订说明。', createdAtWorldHours: originalDefinition.createdAtWorldHours,
  updatedAtWorldHours: 1, status: 'active',
});
const oldSuperseded = { ...originalDefinition, status: 'superseded' };
const edited = rules.canonicalizeFactionTechniqueCatalogs(first.countries, [...first.definitionsToCreate.filter(row => row.definitionId !== originalDefinition.definitionId), oldSuperseded, revisedDefinition], 1);
const editedOffer = edited.countries[0].factions[0].techniqueOffers.find(row => row.definitionId === originalDefinition.definitionId);
const editedBook = edited.countries[0].factions[0].libraryOffers.find(row => row.sourceOfferId === editedOffer.id);
assert.equal(editedOffer.definitionVersion, 2);
assert.equal(editedOffer.name, revisedDefinition.name);
assert.equal(editedBook.definitionVersion, 2);
assert.equal(editedBook.name, revisedDefinition.name);

assert.throws(() => rules.canonicalizeFactionTechniqueCatalogs([{ ...country, factions: [{ ...country.factions[0], techniqueOffers: [{ ...originalOffers[0], definitionId: 'techdef:partial' }] }] }], [], 0), /FACTION_TECHNIQUE_REFERENCE_PARTIAL/u);
assert.throws(() => rules.canonicalizeFactionTechniqueCatalogs([{ ...country, factions: [{ ...country.factions[0], techniqueOffers: [structuredClone(originalOffers[0])] }] }], [{ ...first.definitionsToCreate[0], status: 'superseded' }], 0), /FACTION_TECHNIQUE_STABLE_ID_NO_ACTIVE_VERSION/u);
const allRetired = rules.canonicalizeFactionTechniqueCatalogs(first.countries, first.definitionsToCreate.map(row => ({ ...row, status: 'retired' })), 0);
assert.equal(allRetired.countries[0].factions[0].techniqueOffers.length, 0);
assert.equal(allRetired.countries[0].factions[0].libraryOffers.length, 0);

// Dual-cultivation flags remain a strict subset of female-only definitions.
const dualProfile = techniqueRules.createTechniqueEffectProfile({ category: 'technique', subCategory: '主修心法', tier: 2, qualityTier: 2, dualCultivation: true });
const dualOffer = {
  id: 'offer_pre04_dualheart01', abilityId: 'ability_pre04_dualheart01', name: '女性双修主修心诀',
  description: '女性专属双修主修心法。', category: 'technique', subCategory: '主修心法', tier: 2,
  qualityTier: 2, tuition: 0, requiresCultivation: true, femaleOnly: true, dualCultivation: true,
  femaleNpcOnly: true, effectProfile: dualProfile,
};
const dual = rules.canonicalizeFactionTechniqueCatalogs([{ ...country, factions: [{ ...country.factions[0], techniqueOffers: [dualOffer], libraryOffers: [] }] }], [], 0);
const dualDefinition = dual.definitionsToCreate[0];
assert.equal(dualDefinition.femaleOnly, true);
assert.equal(dualDefinition.dualCultivation, true);
assert.equal(dualDefinition.femaleNpcOnly, true);
assert.equal(dual.countries[0].factions[0].techniqueOffers[0].femaleOnly, true);


const selected = rules.buildFactionTechniqueOfferFromDefinition(factionId, first.definitionsToCreate[0]);
assert.ok(selected.definitionId);
assert.equal(selected.abilityId, first.definitionsToCreate[0].definitionId);
assert.equal(selected.requiresCultivation, true);
assert.equal(selected.femaleOnly, first.definitionsToCreate[0].femaleOnly);
assert.equal(selected.dualCultivation, first.definitionsToCreate[0].dualCultivation);
assert.equal(rules.factionTechniqueOfferId(factionId, first.definitionsToCreate[0].definitionId), selected.id);

// Simulate the exact add transaction shape: a second faction links a definition
// owned by the first faction and receives a matching immutable library snapshot.
// The next canonical readback must be idempotent.
const targetFactionId = 'faction_pre04_target02';
const sourceFactionId = 'faction_pre04_source02';
const makeOffers = (id, name) => academy.createDefaultFactionTechniqueOffers({
  idPrefix: id, organizationType: 'sect', factionName: name,
  factionDescription: '以修行为核心的传承组织。', factionTier: 4, forceCultivation: true,
});
const targetInitialOffers = makeOffers(targetFactionId, '青云宗');
const sourceInitialOffers = makeOffers(sourceFactionId, '赤焰门');
const addCountry = {
  id: 'country_pre04_add01', name: '跨势力目录添加测试世界', description: '',
  cities: [], factions: [
    { ...country.factions[0], id: targetFactionId, name: '青云宗', techniqueOffers: targetInitialOffers, libraryOffers: [] },
    { ...country.factions[0], id: sourceFactionId, name: '赤焰门', techniqueOffers: sourceInitialOffers, libraryOffers: [] },
  ],
};
const canonicalBeforeAdd = rules.canonicalizeFactionTechniqueCatalogs([addCountry], [], 0);
const sourceOffer = canonicalBeforeAdd.countries[0].factions[1].techniqueOffers[0];
const sourceDefinition = canonicalBeforeAdd.definitionsToCreate.find(row =>
  row.definitionId === sourceOffer.definitionId && row.definitionVersion === sourceOffer.definitionVersion);
assert.ok(sourceDefinition);
const addedOffer = rules.buildFactionTechniqueOfferFromDefinition(targetFactionId, sourceDefinition);
const addedBook = rules.buildFactionTechniqueLibrarySnapshot(targetFactionId, addedOffer);
const targetBeforeAdd = canonicalBeforeAdd.countries[0].factions[0];
const addCountryAfter = {
  ...canonicalBeforeAdd.countries[0],
  factions: [
    { ...targetBeforeAdd, techniqueOffers: [...targetBeforeAdd.techniqueOffers, addedOffer],
      libraryOffers: [...targetBeforeAdd.libraryOffers, addedBook] },
    canonicalBeforeAdd.countries[0].factions[1],
  ],
};
const canonicalAfterAdd = rules.canonicalizeFactionTechniqueCatalogs(
  [addCountryAfter], canonicalBeforeAdd.definitionsToCreate, 0,
);
const canonicalCountryAfterAdd = canonicalAfterAdd.countries[0];
const summarizeArrayDiff = (before = [], after = []) => {
  const beforeById = new Map(before.map(row => [row.id, row]));
  const afterById = new Map(after.map(row => [row.id, row]));
  const ids = [...new Set([...beforeById.keys(), ...afterById.keys()])];
  return {
    added: ids.filter(id => !beforeById.has(id)),
    removed: ids.filter(id => !afterById.has(id)),
    modified: ids.filter(id => beforeById.has(id) && afterById.has(id)
      && JSON.stringify(beforeById.get(id)) !== JSON.stringify(afterById.get(id)))
      .map(id => ({
        id,
        fields: [...new Set([...Object.keys(beforeById.get(id)), ...Object.keys(afterById.get(id))])]
          .filter(key => JSON.stringify(beforeById.get(id)[key]) !== JSON.stringify(afterById.get(id)[key]))
          .map(key => ({ key, before: beforeById.get(id)[key], after: afterById.get(id)[key] })),
      })),
  };
};
const addReadbackDiffs = addCountryAfter.factions.map((inputFaction, index) => {
  const outputFaction = canonicalCountryAfterAdd.factions[index];
  return {
    factionId: inputFaction.id,
    techniqueOffers: summarizeArrayDiff(inputFaction.techniqueOffers, outputFaction.techniqueOffers),
    libraryOffers: summarizeArrayDiff(inputFaction.libraryOffers, outputFaction.libraryOffers),
    learningOffers: summarizeArrayDiff(inputFaction.learningOffers, outputFaction.learningOffers),
  };
}).filter(diff => ['techniqueOffers', 'libraryOffers', 'learningOffers'].some(key =>
  diff[key].added.length || diff[key].removed.length || diff[key].modified.length));
assert.equal(canonicalAfterAdd.changed, false,
  'a new cross-faction offer plus its exact book snapshot must pass immediate canonical readback: '
  + JSON.stringify({
    diffs: addReadbackDiffs,
    definitionsToCreate: canonicalAfterAdd.definitionsToCreate.map(row => row.definitionId),
  }));
const addedCanonicalOffer = canonicalCountryAfterAdd.factions[0].techniqueOffers
  .find(row => row.definitionId === sourceDefinition.definitionId);
assert.ok(addedCanonicalOffer);
for (const optionalField of [
  'minimumEnlightenmentTier', 'requiredProfessionCategory', 'minimumProfessionTier',
  'damageMode', 'elementalAffinity',
]) {
  assert.equal(Object.hasOwn(addedCanonicalOffer, optionalField), false,
    `canonical offer must not materialize absent ${optionalField} as an undefined own-property`);
}
assert.equal(canonicalAfterAdd.definitionsToCreate.length, 0);

// Retiring a canonical library definition removes it from both faction technique and book catalogs.
const retiredTarget = first.definitionsToCreate[0];
const retiredCatalog = rules.canonicalizeFactionTechniqueCatalogs(first.countries, [
  ...first.definitionsToCreate.filter(row => row.definitionId !== retiredTarget.definitionId),
  { ...retiredTarget, status: 'superseded' },
  { ...retiredTarget, definitionVersion: retiredTarget.definitionVersion + 1, status: 'retired' },
], 2);
assert.equal(retiredCatalog.countries[0].factions[0].techniqueOffers.some(row => row.definitionId === retiredTarget.definitionId), false);
assert.equal(retiredCatalog.countries[0].factions[0].libraryOffers.some(row => row.definitionId === retiredTarget.definitionId), false);

console.log('PRE-FIX-U04/V578 faction-generated technique offers, canonical definition/library links, legacy recovery, edit synchronization and female dual invariants — PASS');
