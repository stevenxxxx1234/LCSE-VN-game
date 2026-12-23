import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { validateTurnSnapshotShape } = require('../.test-build/services/turnSnapshotContract.js');
const { buildTechniqueDefinition } = require('../.test-build/domain/techniqueLibraryRules.js');

const definition = buildTechniqueDefinition({
  definitionId: 'techdef:turn-snapshot-rollback-001',
  definitionVersion: 1,
  name: '归元心法',
  description: '通过循序调息提升角色自身修炼效率。',
  category: 'technique',
  subCategory: '主修心法',
  potentialTier: 7,
  qualityTier: 4,
  effectMode: 'state',
  effectScope: 'cultivation',
  createdAtWorldHours: 24,
});
const makeSnapshot = (world = {}) => ({
  id: 'snapshot-technique-library-001',
  mode: 'story',
  createdAt: 1,
  status: 'pending',
  game: {
    gamePhase: 'playing',
    storyHistory: [],
    gameTimeInHours: 24,
    startYear: 1,
    lastNpcUpdateInHours: 24,
    isStoryCruising: false,
  },
  characters: { protagonistId: null, ecsState: {} },
  inventory: { inventory: [] },
  world: {
    worldEvents: [],
    countries: [],
    cultivationSystemMap: {},
    ...world,
  },
  relations: { edges: {} },
  journal: { goals: [], rumors: [], trackedGoalId: null },
  eroticStatus: { cards: {} },
  interaction: { interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' },
});

assert.equal(validateTurnSnapshotShape(makeSnapshot({ techniqueLibrary: [definition] })), true,
  'valid immutable technique definition is included in the rollback envelope');
assert.equal(validateTurnSnapshotShape(makeSnapshot()), true,
  'legacy rollback snapshots without techniqueLibrary remain backward compatible');
assert.equal(validateTurnSnapshotShape(makeSnapshot({ techniqueLibrary: null })), false,
  'present but malformed techniqueLibrary is rejected rather than silently discarded');
assert.equal(validateTurnSnapshotShape(makeSnapshot({ techniqueLibrary: [
  definition, { ...definition, effectProfile: { cultivationGrowthBonusBps: 999999 } },
] })), false, 'derived effect-profile tampering is rejected before restore');
assert.equal(validateTurnSnapshotShape(makeSnapshot({ techniqueLibrary: [
  definition, { ...definition },
] })), false, 'duplicate immutable definition versions are rejected');

const transactionSource = readFileSync(new URL('../services/turnTransaction.ts', import.meta.url), 'utf8');
assert.ok(transactionSource.includes("techniqueLibrary: cloneSerializable(world.techniqueLibrary || [], 'technique-library')"),
  'snapshot capture includes the exact canonical library state');
assert.ok(transactionSource.includes("techniqueLibrary: cloneSerializable(snapshot.world.techniqueLibrary || [], 'technique-library')"),
  'snapshot restore republishes the captured library atomically with other world state');

console.log('V396 canonical technique library turn snapshot / rollback contract — PASS');
