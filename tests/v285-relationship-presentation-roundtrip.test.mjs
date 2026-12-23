import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const presentation = require('../.test-build/domain/relationshipPresentation.js');
const saves = require('../.test-build/domain/saveBundleContract.js');
const { ecsManager } = require('../.test-build/services/ecsManager.js');

// Fingerprints are direction-aware, whitespace-normalized and order-independent.
{
  const local = [
    { type: '姐妹', selfIdentity: ' 姐姐 ', otherIdentity: '妹妹', fullDescription: '自幼相伴。' },
  ];
  const reverse = [
    { type: '姐妹', selfIdentity: '妹妹', otherIdentity: '姐姐', fullDescription: '自幼相伴。' },
  ];
  const baseline = presentation.fingerprintMirroredRelationshipPresentation(local, reverse, '姐妹');
  assert.equal(baseline, presentation.fingerprintMirroredRelationshipPresentation(
    [...local].reverse(), [...reverse].reverse(), '姐妹',
  ));
  assert.notEqual(baseline, presentation.fingerprintMirroredRelationshipPresentation(
    local,
    [{ type: '姐妹', selfIdentity: '姐姐', otherIdentity: '姐姐', fullDescription: '自幼相伴。' }],
    '姐妹',
  ), 'a changed inverse identity must invalidate a previous conflict acknowledgement');
  assert.notEqual(baseline, presentation.fingerprintMirroredRelationshipPresentation(
    local,
    [{ type: '姐妹', selfIdentity: '妹妹', otherIdentity: '姐姐', fullDescription: '最近才确认。' }],
    '姐妹',
  ), 'a changed description must invalidate a stale edit snapshot');
  const mirrored = [{ type: '姐妹', selfIdentity: '妹妹', otherIdentity: '姐姐', fullDescription: '自幼相伴。' }];
  const fullMirror = presentation.fingerprintMirroredRelationshipPresentation(local, mirrored, '姐妹');
  assert.notEqual(fullMirror, presentation.fingerprintMirroredRelationshipPresentation(
    local,
    [{ type: '姐妹', selfIdentity: '妹妹', otherIdentity: '', fullDescription: '自幼相伴。' }],
    '姐妹',
  ), 'clearing one endpoint mirror must invalidate the editor snapshot even when the other side still carries the value');
  assert.notEqual(fullMirror, presentation.fingerprintMirroredRelationshipPresentation(local, [], '姐妹'),
    'removing one endpoint row must invalidate the editor snapshot');
  assert.notEqual(fullMirror, presentation.fingerprintMirroredRelationshipPresentation(
    [...local, ...local], mirrored, '姐妹',
  ), 'changing duplicate-row count must invalidate the editor snapshot');
}

const characterId = 'char_relpersist001';
const name = '林澈';
const descriptor = {
  with: '沈月', type: '姐妹', selfIdentity: '姐姐', otherIdentity: '妹妹',
  fullDescription: '两人自幼一同成长并彼此视作亲姐妹。',
};
const character = {
  characterId, name, gender: '女性', affinities: [], relationships: [descriptor], equipment: {},
};
const entityTable = {
  [name]: { id: name, components: { character } },
};

// Actual ECS hydrate -> serialize -> hydrate keeps all presentation metadata.
{
  ecsManager.clear();
  ecsManager.fromJSON(entityTable);
  const first = ecsManager.getComponent(characterId, 'character');
  assert.deepEqual(first.relationships, [descriptor]);
  const serialized = ecsManager.toJSON();
  assert.deepEqual(serialized[name].components.character.relationships, [descriptor]);
  ecsManager.clear();
  ecsManager.fromJSON(serialized);
  assert.deepEqual(ecsManager.getComponent(characterId, 'character').relationships, [descriptor]);
  ecsManager.clear();
}

// Full SaveBundle canonicalization, checksum validation and turn-history preflight
// preserve the Character-side presentation fields rather than projecting them away.
{
  const wrap = state => JSON.stringify({ state, version: 0 });
  const baseData = Object.fromEntries(saves.CURRENT_GAME_SAVE_KEYS.map(key => [key, null]));
  baseData.visualNovelCharacterState_v10 = wrap({ protagonistId: characterId, ecsState: entityTable });
  baseData.visualNovelInventoryState_v1 = wrap({ inventory: [] });
  baseData.visualNovelCharacterInventories_v1 = wrap({ inventories: {} });
  baseData.visualNovelSystemInventory_v1 = wrap({ inventory: [] });
  const snapshot = {
    id: 'snapshot-relationship-presentation', mode: 'story', createdAt: 1, status: 'committed',
    game: { gamePhase: 'PLAYING', storyHistory: [], gameTimeInHours: 0, startYear: 1, lastNpcUpdateInHours: 0, worldVersion: 0, isStoryCruising: false },
    characters: { protagonistId: characterId, ecsState: entityTable },
    inventory: { inventory: [] }, world: { worldEvents: [], countries: [], cultivationSystemMap: {} },
    relations: { edges: {} }, journal: { goals: [], rumors: [], trackedGoalId: null },
    eroticStatus: { cards: {} },
    interaction: { interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' },
  };
  baseData.visualNovelTurnHistory_v1 = wrap({ snapshots: [snapshot] });
  const bundle = saves.createSaveBundle({ data: baseData, createdAt: '2026-12-13T06:00:00.000Z' });
  const validation = saves.validateSaveBundle(bundle);
  assert.equal(validation.ok, true, validation.error || 'save validation should succeed');
  const persistedCharacter = JSON.parse(validation.bundle.data.visualNovelCharacterState_v10).state.ecsState[name].components.character;
  assert.deepEqual(persistedCharacter.relationships, [descriptor]);
  const persistedSnapshot = JSON.parse(validation.bundle.data.visualNovelTurnHistory_v1).state.snapshots[0];
  assert.deepEqual(persistedSnapshot.characters.ecsState[name].components.character.relationships, [descriptor]);

  ecsManager.fromJSON(persistedCharacter ? { [name]: { id: name, components: { character: persistedCharacter } } } : {});
  assert.deepEqual(ecsManager.getComponent(characterId, 'character').relationships, [descriptor]);
  ecsManager.clear();
}

console.log('V20.61.11 relationship presentation fingerprint, ECS hydration, SaveBundle and turn-history round-trip tests passed');
