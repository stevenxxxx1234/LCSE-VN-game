import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { validateTurnSnapshotShape, assertValidTurnSnapshot, selectLatestCommittedSnapshot, appendBoundedSnapshot } = require('../.test-build/services/turnSnapshotContract.js');

function fixture(mode = 'story', status = 'pending') {
  return {
    id: 'turn-1', mode, createdAt: 123, status,
    game: { gamePhase: 'PLAYING', storyHistory: [], gameTimeInHours: 10, startYear: 1, lastNpcUpdateInHours: 0, isStoryCruising: false },
    characters: {
      protagonistId: 'hero',
      ecsState: { hero: { id: 'hero', components: { character: { name: 'Hero' } } } },
    },
    inventory: { inventory: [] },
    world: { worldEvents: [], countries: [], cultivationSystemMap: { '入门': 1 } },
    relations: { edges: {} },
    journal: { goals: [], rumors: [], trackedGoalId: null },
    eroticStatus: { cards: {} },
    interaction: { interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' },
  };
}

for (const mode of ['story', 'interaction', 'cruise']) {
  assert.equal(validateTurnSnapshotShape(fixture(mode)), true, `${mode} mode snapshot should be accepted`);
}

const bothModesSelected = fixture('story');
bothModesSelected.interaction.interactionTargets = ['女性目标'];
bothModesSelected.interaction.storyInteractionTargets = ['男性目标', '女性目标'];
assert.equal(validateTurnSnapshotShape(bothModesSelected), true, 'one world snapshot must retain both mode selectors together');

const stableIdSnapshot = fixture();
stableIdSnapshot.game.worldVersion = 7;
stableIdSnapshot.characters.ecsState.hero.components.character.characterId = 'char_12345678';
stableIdSnapshot.characters.ecsState.hero.components.character.entityVersion = 2;
stableIdSnapshot.characters.protagonistId = 'char_12345678';
assert.equal(validateTurnSnapshotShape(stableIdSnapshot), true, 'new stable-ID protagonist pointer must be accepted even though serialized ECS keys remain legacy display names');
const legacyNamePointerSnapshot = fixture();
legacyNamePointerSnapshot.characters.ecsState.hero.components.character.characterId = 'char_12345678';
assert.equal(validateTurnSnapshotShape(legacyNamePointerSnapshot), true, 'V20.3 legacy display-name protagonist pointers remain restorable');

const invalidCases = [
  snapshot => { delete snapshot.world; },
  snapshot => { snapshot.characters.protagonistId = 'missing'; },
  snapshot => { snapshot.inventory.inventory = null; },
  snapshot => { snapshot.game.gameTimeInHours = Number.NaN; },
  snapshot => { snapshot.interaction.interactionTargets = ['NPC', 42]; },
  snapshot => { snapshot.interaction.storyInteractionTargets = ['NPC', 42]; },
  snapshot => { snapshot.status = 'unknown'; },
  snapshot => { snapshot.mode = 'unregistered-mode'; },
  snapshot => { snapshot.characters.ecsState.hero.components.character.characterId = 'bad-id'; },
  snapshot => { snapshot.characters.ecsState.hero.components.character.entityVersion = -1; },
];
for (const mutate of invalidCases) {
  const snapshot = fixture();
  mutate(snapshot);
  assert.equal(validateTurnSnapshotShape(snapshot), false, 'corrupted snapshot should be rejected');
  assert.throws(() => assertValidTurnSnapshot(snapshot), /快照结构不完整/);
}

const history = [
  { id: 'a', status: 'committed' },
  { id: 'b', status: 'pending' },
  { id: 'c', status: 'committed' },
];
assert.equal(selectLatestCommittedSnapshot(history).id, 'c');
assert.equal(selectLatestCommittedSnapshot([{ status: 'pending' }]), undefined);
const archiveCursorSnapshot = fixture();
archiveCursorSnapshot.storyArchiveLength = 7;
assert.equal(validateTurnSnapshotShape(archiveCursorSnapshot), true, 'new snapshots retain the full-story-archive rollback cursor');
const invalidArchiveCursor = fixture();
invalidArchiveCursor.storyArchiveLength = -1;
assert.equal(validateTurnSnapshotShape(invalidArchiveCursor), false, 'negative story archive cursor must be rejected');
const fractionalArchiveCursor = fixture();
fractionalArchiveCursor.storyArchiveLength = 1.5;
assert.equal(validateTurnSnapshotShape(fractionalArchiveCursor), false, 'fractional story archive cursor must be rejected');

const internalCheckpoint = fixture('interaction', 'committed');
internalCheckpoint.id = 'internal-world-checkpoint';
internalCheckpoint.internalCheckpoint = true;
assert.equal(validateTurnSnapshotShape(internalCheckpoint), true, 'internal checkpoints must remain valid rollback envelopes');
assert.equal(selectLatestCommittedSnapshot([...history, internalCheckpoint]).id, 'c', 'internal checkpoints must not become a separate player Undo action');
assert.deepEqual(appendBoundedSnapshot([1, 2, 3], 4, 3), [2, 3, 4]);
assert.throws(() => appendBoundedSnapshot([], 1, 0), /正整数/);

console.log('Turn snapshot contract: stable-ID and legacy protagonist pointers, 3 turn modes, both interaction selectors retained, 10 corruption cases, internal checkpoint validation, hidden undo selection, retention — all passed.');
