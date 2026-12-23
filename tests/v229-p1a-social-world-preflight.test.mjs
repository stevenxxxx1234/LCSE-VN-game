import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const saves = require('../.test-build/domain/saveBundleContract.js');
const graph = require('../.test-build/domain/persistentGraphPreflight.js');

const wrap = state => JSON.stringify({ state, version: 0 });
const baseData = () => Object.fromEntries(saves.CURRENT_GAME_SAVE_KEYS.map(key => [key, null]));
const makeBundle = data => saves.createSaveBundle({ data, createdAt: '2026-12-06T00:00:00.000Z' });

// Relation edges are normalized to the existing sorted-name key contract.
const relationData = baseData();
relationData.visualNovelRelationEdges_v18 = wrap({ edges: {
  'Alice::Bob': { a: 'Bob', b: 'Alice', tags: ['朋友', '朋友'], aToB: 15, bToA: -20, met: true, sources: ['story', 'story'] },
  'Bob::Carol': { id: 'Bob::Carol', a: 'Bob', b: 'Carol', tags: [], aToB: 0, bToA: 0, met: false, sources: ['manual'] },
} });
const relationBundle = makeBundle(relationData);
const edges = JSON.parse(relationBundle.data.visualNovelRelationEdges_v18).state.edges;
assert.deepEqual(edges['Alice::Bob'], {
  a: 'Alice', b: 'Bob', tags: ['朋友'], aToB: -20, bToA: 15, met: true, sources: ['story'], id: 'Alice::Bob',
});
assert.equal(edges['Bob::Carol'].id, 'Bob::Carol');
const legacyReverseEdges = graph.normalizeRelationEdges({
  'Bob::Alice': { id: 'Bob::Alice', a: 'Bob', b: 'Alice', tags: [], sources: ['legacy'], aToB: 13, bToA: -7, met: true },
});
assert.equal(legacyReverseEdges['Alice::Bob'].aToB, -7, 'legacy unsorted edge must swap directed affinity while re-keying');
assert.equal(legacyReverseEdges['Alice::Bob'].bToA, 13);
assert.throws(() => graph.normalizeRelationEdges({
  'A::B': { a: 'A', b: 'B', tags: [], sources: [], aToB: 0, bToA: 0, met: true },
  'B::A': { a: 'B', b: 'A', tags: [], sources: [], aToB: 0, bToA: 0, met: true },
}), /重复关系边/);
assert.throws(() => graph.normalizeRelationEdges({
  'A::B': { id: 'wrong', a: 'A', b: 'B', tags: [], sources: [], aToB: 0, bToA: 0, met: true },
}), /id 与端点不一致/);
assert.throws(() => graph.normalizeRelationEdges({
  'A::B': { id: 'A::B', a: 'A', b: 'B', tags: [], sources: [], aToB: 101, bToA: 0, met: true },
}), /好感值必须在 -100 至 100/);
assert.throws(() => graph.normalizeRelationEdges({
  'A::B': { id: 'A::B', a: 'A::B', b: 'C', tags: [], sources: [], aToB: 0, bToA: 0, met: true },
}), /保留分隔符/);
assert.throws(() => graph.normalizeRelationEdges({
  'A::B': { id: 'A::B', a: 'A', b: 'B', tags: [], sources: [], aToB: 0, bToA: 0, met: true },
  'B::A': { id: 'A::B', a: 'A', b: 'B', tags: [], sources: [], aToB: 0, bToA: 0, met: true },
}), /索引.*不一致/);

// Goals/rumors with missing legacy IDs migrate deterministically; trackedGoalId
// may refer to one unique legacy description but never to an ambiguous/missing row.
const journalData = baseData();
journalData.visualNovelJournalState_v1 = wrap({
  goals: [{ description: 'Find the lost archive' }, { id: 'goal_keep_0001', description: 'Train' }],
  rumors: ['A caravan arrived'],
  trackedGoalId: 'Find the lost archive',
});
const journalBundle = makeBundle(journalData);
const journal = JSON.parse(journalBundle.data.visualNovelJournalState_v1).state;
assert.match(journal.goals[0].id, /^legacy_goal_[a-f0-9]{8}$/);
assert.equal(journal.trackedGoalId, journal.goals[0].id);
assert.match(journal.rumors[0].id, /^legacy_rumor_[a-f0-9]{8}$/);
const journalAgain = saves.validateSaveBundle(journalBundle);
assert.equal(journalAgain.ok, true, journalAgain.error);
assert.equal(journalAgain.bundle.data.visualNovelJournalState_v1, journalBundle.data.visualNovelJournalState_v1, 'canonical journal save must be idempotent');
assert.throws(() => graph.normalizeJournalState({
  goals: [{ id: 'same_goal_0001', description: 'A' }, { id: 'same_goal_0001', description: 'B' }], rumors: [], trackedGoalId: null,
}), /目标存在重复 ID/);
assert.throws(() => graph.normalizeJournalState({
  goals: [{ description: 'Same' }, { description: 'Same' }], rumors: [], trackedGoalId: 'Same',
}), /对应多个同名目标/);
assert.throws(() => graph.normalizeJournalState({ goals: [], rumors: [], trackedGoalId: 'missing' }), /找不到目标/);

// Legacy world-event IDs use the same index/turn/description projection as the
// live world store, while malformed turns/status and duplicate IDs fail closed.
const worldData = baseData();
worldData.visualNovelWorldState_v2 = wrap({
  worldEvents: [
    { turn: 7, description: 'A storm crossed the northern valley' },
    { id: 'event_existing_0001', turn: 8, description: 'A treaty was signed', status: 'confirmed' },
  ],
});
const worldBundle = makeBundle(worldData);
const events = JSON.parse(worldBundle.data.visualNovelWorldState_v2).state.worldEvents;
assert.equal(events[0].id, 'legacy-0-7-A storm crossed the nort');
assert.equal(events[0].status, 'player');
assert.equal(events[1].id, 'event_existing_0001');
assert.throws(() => graph.normalizeWorldEvents([{ id: 'e', turn: -1, description: 'bad' }]), /非负安全整数/);
assert.throws(() => graph.normalizeWorldEvents([{ id: 'e', turn: 1, description: 'ok', status: 'unknown' }]), /status 无效/);
assert.throws(() => graph.normalizeWorldEvents([
  { id: 'same-event', turn: 1, description: 'one' }, { id: 'same-event', turn: 2, description: 'two' },
]), /重复事件 ID/);

// Undo snapshots receive exactly the same relation, journal and world-event checks.
const snapshot = {
  id: 'social-snapshot-0001', mode: 'story', createdAt: 1, status: 'committed',
  game: { gamePhase: 'PLAYING', storyHistory: [], gameTimeInHours: 0, startYear: 1, lastNpcUpdateInHours: 0, worldVersion: 0, isStoryCruising: false },
  characters: { protagonistId: null, ecsState: {} },
  inventory: { inventory: [] }, world: { worldEvents: [{ turn: 1, description: 'Old event' }], countries: [], cultivationSystemMap: {} },
  relations: { edges: { 'A::B': { a: 'A', b: 'B', tags: [], sources: ['legacy'], aToB: 0, bToA: 0, met: true } } },
  journal: { goals: [{ description: 'Snapshot goal' }], rumors: [], trackedGoalId: 'Snapshot goal' },
  eroticStatus: { cards: {} }, interaction: { interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' },
};
const snapshotData = baseData();
snapshotData.visualNovelTurnHistory_v1 = wrap({ snapshots: [snapshot] });
const snapshotBundle = makeBundle(snapshotData);
const restoredSnapshot = JSON.parse(snapshotBundle.data.visualNovelTurnHistory_v1).state.snapshots[0];
assert.equal(restoredSnapshot.world.worldEvents[0].id, 'legacy-0-1-Old event');
assert.equal(restoredSnapshot.relations.edges['A::B'].id, 'A::B');
assert.equal(restoredSnapshot.journal.trackedGoalId, restoredSnapshot.journal.goals[0].id);

const badSnapshot = structuredClone(snapshot);
badSnapshot.id = 'social-snapshot-bad-001';
badSnapshot.relations.edges['A::B'].aToB = 120;
const badSnapshotData = baseData();
badSnapshotData.visualNovelTurnHistory_v1 = wrap({ snapshots: [badSnapshot] });
assert.throws(() => makeBundle(badSnapshotData), /回合快照.*好感值必须在 -100 至 100/);

// Snapshot restore uses the same pure validators before any live Store mutation.
const restoreGraph = graph.normalizeSnapshotPersistentGraph(snapshot, 'test');
assert.equal(restoreGraph.journal.trackedGoalId, restoreGraph.journal.goals[0].id);
console.log('V20.29 P1-A relation/journal/world-event preflight: normalized edge identity/direction/ranges, goal and rumor migration, tracked-goal referential integrity, world-event legacy IDs, and shared undo snapshot validation passed.');
