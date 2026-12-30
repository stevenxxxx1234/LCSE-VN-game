import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const contract = require('../.test-build/services/turnSnapshotContract.js');
const preflight = require('../.test-build/domain/saveBundlePreflight.js');
const profession = require('../.test-build/domain/professionDefinitionLibrary.js');
const catalog = require('../.test-build/domain/professionDefinitionCatalog.js');
const qualification = require('../.test-build/domain/professionQualificationLibrary.js');
const course = require('../.test-build/domain/professionCourseCatalog.js');
const book = require('../.test-build/domain/professionBookCatalog.js');
const tool = require('../.test-build/domain/professionToolCatalog.js');
const facility = require('../.test-build/domain/professionFacilityCatalog.js');
const jobProfile = require('../.test-build/domain/professionJobProfileLibrary.js');

const seed = catalog.PROFESSION_DEFINITION_CATALOG_V1.find(row => row.id === 'profession.life.legal-services');
assert.ok(seed);
const node = seed.skillTree.nodes.find(row => row.skillCategory === 'life_profession');
assert.ok(node);
const abilityId = 'ability.v532.persistence.unique';
const definitionId = 'profession.v532.persistence.unique';
const definition = {
  ...structuredClone(seed),
  id: definitionId,
  displayName: '持久化唯一职业',
  definitionVersion: 1,
  lifecycle: 'template',
  jobProfileIds: [],
  uniquenessPolicy: {
    scope: 'world-unique',
    uniqueKey: 'profession.v532.persistence.unique',
    uniqueAbilityDefinitionIds: [abilityId],
  },
  skillTree: {
    ...structuredClone(seed.skillTree),
    nodes: seed.skillTree.nodes.map(row => row.nodeId === node.nodeId
      ? { ...row, abilityDefinitionId: abilityId } : { ...row }),
  },
  provenance: { sourceKind: 'player-authored', sourceId: definitionId, createdUnderCatalogVersion: 1 },
};
const professionLibrary = profession.createProfessionDefinitionV1(
  profession.createEmptyProfessionDefinitionLibraryStateV1(),
  { definition, source: 'manual', createdAtWorldHours: 1 },
);
const heroId = 'char_v532_persist_hero0001';
const npcId = 'char_v532_persist_npc0001';

function character(id, name, ownsUniqueAbility) {
  return {
    characterId: id, name, gender: id === heroId ? '男性' : '女性',
    skills: ownsUniqueAbility ? [{ id: abilityId, name: '唯一能力' }] : [],
    professions: [], professionCareerProgressions: [], equipment: {},
  };
}
function ecsState(rows) {
  return Object.fromEntries(rows.map((row, index) => {
    const key = index === 0 ? 'hero' : 'npc-' + index;
    return [key, { id: key, components: { character: row } }];
  }));
}
function attachCatalogBundle(snapshot, library = professionLibrary) {
  Object.assign(snapshot.world, {
    professionDefinitionLibrary: library,
    professionQualificationLibrary: qualification.createEmptyProfessionQualificationLibraryStateV1(),
    professionCourseLibrary: course.createEmptyProfessionCourseLibraryStateV1(),
    professionBookLibrary: book.createEmptyProfessionBookLibraryStateV1(),
    professionToolLibrary: tool.createEmptyProfessionToolLibraryStateV1(),
    professionFacilityLibrary: facility.createEmptyProfessionFacilityLibraryStateV1(),
    professionJobProfileLibrary: jobProfile.createEmptyProfessionJobProfileLibraryStateV1(),
  });
  return snapshot;
}
function snapshot(rows, includeCatalog = true) {
  const hero = rows.find(row => row.characterId === heroId);
  const value = {
    id: 'v532-unique-snapshot', mode: 'story', createdAt: 1, status: 'pending',
    game: { gamePhase: 'PLAYING', storyHistory: [], gameTimeInHours: 10, startYear: 1, lastNpcUpdateInHours: 0, isStoryCruising: false },
    characters: { protagonistId: heroId, ecsState: ecsState(rows) },
    inventory: { inventory: [] },
    world: { worldEvents: [], countries: [], cultivationSystemMap: {} },
    relations: { edges: {} },
    journal: { goals: [], rumors: [], trackedGoalId: null },
    eroticStatus: { cards: {} },
    interaction: { interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' },
  };
  assert.ok(hero);
  return includeCatalog ? attachCatalogBundle(value) : value;
}

const singleOwnerRows = [character(heroId, '主角', true), character(npcId, 'NPC', false)];
assert.equal(contract.validateTurnSnapshotShape(snapshot(singleOwnerRows)), true,
  'a world-unique ability with one stable Character owner is a valid TurnSnapshot');
const duplicateOwnerRows = [character(heroId, '主角', true), character(npcId, 'NPC', true)];
assert.equal(contract.validateTurnSnapshotShape(snapshot(duplicateOwnerRows)), false,
  'TurnSnapshot contract rejects duplicate world-unique ability owners');
const protagonistOnlyDefinition = {
  ...definition,
  id: 'profession.v532.protagonist-only',
  displayName: '主角专属职业',
  uniquenessPolicy: {
    scope: 'protagonist-only',
    uniqueKey: 'profession.v532.protagonist-only',
    uniqueAbilityDefinitionIds: [abilityId],
  },
};
const protagonistOnlyLibrary = profession.createProfessionDefinitionV1(
  profession.createEmptyProfessionDefinitionLibraryStateV1(),
  { definition: protagonistOnlyDefinition, source: 'manual', createdAtWorldHours: 1 },
);
const protagonistOnlySnapshot = snapshot(singleOwnerRows);
protagonistOnlySnapshot.world.professionDefinitionLibrary = protagonistOnlyLibrary;
assert.equal(contract.validateTurnSnapshotShape(protagonistOnlySnapshot), true,
  'protagonist-only unique ability owned by the protagonist remains valid');
const npcOwnerSnapshot = snapshot(duplicateOwnerRows);
npcOwnerSnapshot.world.professionDefinitionLibrary = protagonistOnlyLibrary;
assert.equal(contract.validateTurnSnapshotShape(npcOwnerSnapshot), false,
  'TurnSnapshot contract rejects protagonist-only ability owned by an NPC');

function envelope(state) { return JSON.stringify({ version: 1, state }); }
function saveData(mainRows, includeHistorySnapshot) {
  const data = {
    visualNovelCharacterState_v10: envelope({ ecsState: ecsState(mainRows), protagonistId: heroId }),
    visualNovelInventoryState_v1: envelope({ inventory: [] }),
    visualNovelCharacterInventories_v1: envelope({ inventories: {} }),
    visualNovelSystemInventory_v1: envelope({ inventory: [] }),
    visualNovelWorldState_v2: envelope({
      countries: [],
      professionDefinitionLibrary: professionLibrary,
      professionCourseLibrary: course.createEmptyProfessionCourseLibraryStateV1(),
    }),
    visualNovelGameState_v9: envelope({ gameTimeInHours: 10 }),
    visualNovelRelationEdges_v18: envelope({ edges: {} }),
    visualNovelJournalState_v1: envelope({ goals: [], rumors: [], trackedGoalId: null }),
    visualNovelEroticStatus_v9: envelope({ cards: {} }),
  };
  if (includeHistorySnapshot) data.visualNovelTurnHistory_v1 = envelope({ snapshots: [includeHistorySnapshot] });
  return data;
}
assert.doesNotThrow(() => preflight.preflightAndMigrateSaveOwnership(saveData(singleOwnerRows)),
  'main SaveBundle accepts a single unique profession owner');
assert.throws(() => preflight.preflightAndMigrateSaveOwnership(saveData(duplicateOwnerRows)),
  /PROFESSION_UNIQUENESS_WORLD_UNIQUE_MULTIPLE_OWNERS/u,
  'main SaveBundle rejects duplicate unique ability owners before import');
const legacyDuplicateHistory = snapshot(duplicateOwnerRows, false);
assert.equal(contract.validateTurnSnapshotShape(legacyDuplicateHistory), true,
  'legacy TurnSnapshots without profession catalog bundle remain shape-compatible');
assert.throws(() => preflight.preflightAndMigrateSaveOwnership(saveData(singleOwnerRows, legacyDuplicateHistory)),
  /职业唯一性预检失败/u,
  'SaveBundle history preflight applies the main save unique-profession policy to legacy snapshots');

console.log('PRE-09/V532-02 profession uniqueness TurnSnapshot, Undo and SaveBundle preflight: PASS');
