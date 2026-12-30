import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const preflight = require('../.test-build/domain/saveBundlePreflight.js');
const contract = require('../.test-build/services/turnSnapshotContract.js');
const heroId = 'char_v534_persist_hero0001';

function envelope(state) { return JSON.stringify({ version: 1, state }); }
function worldGraph(overrides = {}) {
  const faction = {
    id: 'faction:v534:cohort', name: 'Cohort 持久化测试势力', tier: 1, description: '', leader: '',
    members: [], memberCharacterIds: [], roleAssignments: [], applications: [], jobApplications: [], enrollments: [],
    assets: { currency: 0 }, diplomacy: [], ...overrides,
  };
  return [{ id: 'country:v534:world', name: '持久化测试世界', description: '', factions: [faction], cities: [] }];
}
function ecsState() {
  return { hero: { id: 'hero', components: { character: {
    characterId: heroId, name: '存档主角', gender: '男性', skills: [], professions: [], equipment: {},
  } } } };
}
function snapshot(countries) {
  return {
    id: 'v534-cohort-history', mode: 'story', createdAt: 1, status: 'pending',
    game: { gamePhase: 'PLAYING', storyHistory: [], gameTimeInHours: 10, startYear: 1, lastNpcUpdateInHours: 0, isStoryCruising: false },
    characters: { protagonistId: heroId, ecsState: ecsState() },
    inventory: { inventory: [] },
    world: { worldEvents: [], countries, cultivationSystemMap: {} },
    relations: { edges: {} },
    journal: { goals: [], rumors: [], trackedGoalId: null },
    eroticStatus: { cards: {} },
    interaction: { interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' },
  };
}
function saveData(countries, historySnapshot) {
  const data = {
    visualNovelCharacterState_v10: envelope({ ecsState: ecsState(), protagonistId: heroId }),
    visualNovelInventoryState_v1: envelope({ inventory: [] }),
    visualNovelCharacterInventories_v1: envelope({ inventories: {} }),
    visualNovelSystemInventory_v1: envelope({ inventory: [] }),
    visualNovelWorldState_v2: envelope({ countries }),
    visualNovelGameState_v9: envelope({ gameTimeInHours: 10 }),
    visualNovelRelationEdges_v18: envelope({ edges: {} }),
    visualNovelJournalState_v1: envelope({ goals: [], rumors: [], trackedGoalId: null }),
    visualNovelEroticStatus_v9: envelope({ cards: {} }),
  };
  if (historySnapshot) data.visualNovelTurnHistory_v1 = envelope({ snapshots: [historySnapshot] });
  return data;
}

const validWorld = worldGraph({ memberCohorts: [], unitTemplates: [], unitCohorts: [] });
assert.doesNotThrow(() => preflight.preflightAndMigrateSaveOwnership(saveData(validWorld)),
  'valid aggregate Cohort collections pass main SaveBundle preflight');
const legacyWorld = worldGraph();
delete legacyWorld[0].factions[0].memberCohorts;
delete legacyWorld[0].factions[0].unitTemplates;
delete legacyWorld[0].factions[0].unitCohorts;
assert.doesNotThrow(() => preflight.preflightAndMigrateSaveOwnership(saveData(legacyWorld)),
  'legacy Factions without optional Cohort fields remain import-compatible');

for (const [label, overrides] of [
  ['MemberCohort', { memberCohorts: null }],
  ['UnitTemplate', { unitTemplates: [null] }],
  ['UnitCohort', { unitCohorts: [null] }],
]) {
  assert.throws(
    () => preflight.preflightAndMigrateSaveOwnership(saveData(worldGraph(overrides))),
    /Cohort 图谱预检失败/u,
    `main SaveBundle rejects malformed ${label} graph before import`,
  );
}

const invalidHistory = snapshot(worldGraph({ unitCohorts: [null] }));
assert.equal(contract.validateTurnSnapshotShape(invalidHistory), true,
  'the per-turn shape contract remains free of a full-world Cohort scan');
assert.throws(
  () => preflight.preflightAndMigrateSaveOwnership(saveData(validWorld, invalidHistory)),
  /Cohort 图谱预检失败/u,
  'SaveBundle history preflight rejects malformed Cohort graphs even in otherwise shape-valid legacy snapshots',
);

const transactionSource = readFileSync(new URL('../services/turnTransaction.ts', import.meta.url), 'utf8');
const restoreStart = transactionSource.indexOf('async function applySnapshot(');
const cohortCheck = transactionSource.indexOf('validateFactionCohortWorldGraph(snapshot.world.countries)', restoreStart);
const ecsHydration = transactionSource.indexOf('ecsManager.fromJSON(ecsState as any)', restoreStart);
const worldStoreWrite = transactionSource.indexOf('useWorldStore.setState({', restoreStart);
assert.ok(restoreStart >= 0 && cohortCheck > restoreStart && cohortCheck < ecsHydration && cohortCheck < worldStoreWrite,
  'Undo validates the Cohort graph before ECS hydration and any live Store mutation');

const snapshotContractSource = readFileSync(new URL('../services/turnSnapshotContract.ts', import.meta.url), 'utf8');
assert.ok(!snapshotContractSource.includes('validateFactionCohortWorldGraph'),
  'full Cohort graph validation is limited to import/restore boundaries, not every ordinary snapshot capture');

console.log('PRE-07/V534 Cohort SaveBundle, historical snapshot and Undo restore validation — PASS');