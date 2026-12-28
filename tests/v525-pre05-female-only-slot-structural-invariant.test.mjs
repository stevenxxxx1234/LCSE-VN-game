import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { EquipmentSlot } = require('../.test-build/types.js');
const rules = require('../.test-build/domain/characterEquipmentSlotRules.js');
const { ecsManager } = require('../.test-build/services/ecsManager.js');
const { createSaveBundle } = require('../.test-build/domain/saveBundleContract.js');
const { validateTurnSnapshotShape } = require('../.test-build/services/turnSnapshotContract.js');
const fs = require('node:fs');

const saveImportSource = fs.readFileSync(new URL('../services/persistentStorage.ts', import.meta.url), 'utf8');
const importStart = saveImportSource.indexOf('export async function importFullSave(');
const importEnd = saveImportSource.indexOf('/** Restore the last pre-import backup', importStart);
assert.ok(importStart >= 0 && importEnd > importStart, 'authoritative full-save import entry point must remain identifiable');
const importBody = saveImportSource.slice(importStart, importEnd);
assert.ok(importBody.indexOf('validateSaveBundle(parsed)') >= 0
  && importBody.indexOf('validateSaveBundle(parsed)') < importBody.indexOf('acquireSaveBarrier()')
  && importBody.indexOf('validateSaveBundle(parsed)') < importBody.indexOf('readAuthoritativeSaveKey(')
  && importBody.indexOf('validateSaveBundle(parsed)') < importBody.indexOf('commitStoryArchiveActivation('),
  'female-only SaveBundle shape validation must complete before backup reads or any import replacement write');

const transactionSource = fs.readFileSync(new URL('../services/turnTransaction.ts', import.meta.url), 'utf8');
const applySnapshotStart = transactionSource.indexOf('async function applySnapshot(');
const applySnapshotEnd = transactionSource.indexOf('\nasync function ', applySnapshotStart + 1);
assert.ok(applySnapshotStart >= 0 && applySnapshotEnd > applySnapshotStart, 'Undo snapshot application boundary must remain identifiable');
const applySnapshotBody = transactionSource.slice(applySnapshotStart, applySnapshotEnd);
assert.ok(applySnapshotBody.indexOf('assertValidTurnSnapshot(snapshot)')
  >= 0 && applySnapshotBody.indexOf('assertValidTurnSnapshot(snapshot)')
  < applySnapshotBody.indexOf('ecsManager.fromJSON(snapshot.characters.ecsState)'),
  'Undo validates the entire snapshot, including female-only slot keys, before replacing canonical ECS state');

const storeSource = fs.readFileSync(new URL('../stores/useCharacterStore.ts', import.meta.url), 'utf8');
assert.ok(storeSource.includes('assertFemaleOnlyEquipmentSlotShape(merged)'),
  'the authoritative CharacterStore sanitizer must reject invalid slot fields before ECS writes');

const lingerie = EquipmentSlot.LINGERIE;
const stockings = EquipmentSlot.STOCKINGS;

assert.equal(rules.validateFemaleOnlyEquipmentSlotShape({
  name: '女性 NPC', gender: '女性', equipment: { [lingerie]: null, [stockings]: null },
}).ok, true, 'female characters may structurally define both slots, independently of charm/protagonist equip rules');

assert.equal(rules.validateFemaleOnlyEquipmentSlotShape({
  name: '男性角色', gender: '男性', equipment: {},
}).ok, true);

for (const slot of [lingerie, stockings]) {
  const invalid = rules.validateFemaleOnlyEquipmentSlotShape({
    name: '男性角色', gender: '男性', equipment: { [slot]: null },
  });
  assert.equal(invalid.ok, false, 'an own key with null is still a defined slot');
  assert.deepEqual(invalid.forbiddenSlots, [slot]);
  assert.throws(() => rules.assertFemaleOnlyEquipmentSlotShape({
    name: '男性角色', gender: '男性', equipment: { [slot]: null },
  }), /不得定义女性专属槽位/);
}

// ECS is the canonical character-state boundary. The same rule covers direct
// entity creation, direct component updates, serialization and all fromJSON
// callers (startup hydration and Undo snapshot restore).
const male = {
  isProtagonist: true,
  characterId: 'char_v523_male_01',
  name: '结构守卫男性角色',
  gender: '男性',
  equipment: {},
};
ecsManager.clear();
assert.throws(() => ecsManager.addEntity({ id: 'char_v525_male_bad', components: { character: {
  characterId: 'char_v525_male_bad', name: '非法男性 NPC', gender: '男性', equipment: { [lingerie]: null },
} } }), /不得定义女性专属槽位/, 'ECS creation must reject injected keys for non-female NPCs');
ecsManager.addEntity({ id: male.characterId, components: { character: male } });
assert.throws(() => ecsManager.updateComponent(male.characterId, 'character', {
  equipment: { [lingerie]: null },
}), /不得定义女性专属槽位/);
assert.deepEqual(ecsManager.getComponent(male.characterId, 'character').equipment, {},
  'rejected component update must leave canonical state unchanged');

const liveBefore = ecsManager.getComponent(male.characterId, 'character');
assert.throws(() => ecsManager.fromJSON({
  '坏存档角色': { id: '坏存档角色', components: { character: {
    characterId: 'char_v523_male_02', name: '非法槽位注入', gender: '男性',
    equipment: { [stockings]: null },
  } } },
}), /不得定义女性专属槽位/);
assert.equal(ecsManager.getComponent(male.characterId, 'character'), liveBefore,
  'failed restore must preserve the pre-existing live ECS map');

const maleMutable = ecsManager.getComponent(male.characterId, 'character');
maleMutable.equipment[stockings] = null; // simulate an out-of-band mutation bypassing the Store
assert.throws(() => ecsManager.toJSON(), /不得定义女性专属槽位/,
  'serialization must fail closed if an out-of-band write bypasses normal boundaries');
delete maleMutable.equipment[stockings];

const femaleProtagonist = {
  characterId: 'char_v523_female_01',
  name: '女性主角槽位定义测试',
  gender: '女性',
  equipment: { [lingerie]: null, [stockings]: null },
};
ecsManager.clear();
ecsManager.addEntity({ id: femaleProtagonist.characterId, components: { character: femaleProtagonist } });
assert.equal(ecsManager.toJSON()['女性主角槽位定义测试'].components.character.equipment[lingerie], null,
  'slot existence is gender-based; existing protagonist equip restrictions remain a separate rule');


const invalidCharacterStore = JSON.stringify({
  state: {
    protagonistId: 'char_v525_male_03',
    version: 0,
    ecsState: {
      '恶意男性角色': { id: '恶意男性角色', components: { character: {
        characterId: 'char_v525_male_03', name: '恶意男性角色', gender: '男性',
        equipment: { [lingerie]: null },
      } } },
    },
  },
  version: 0,
});
assert.throws(() => createSaveBundle({
  data: { visualNovelCharacterState_v10: invalidCharacterStore },
  createdAt: '2026-12-29T00:00:00.000Z',
}), /visualNovelCharacterState_v10|女性专属槽位/,
  'SaveBundle canonicalization must reject forbidden slot keys before import can mutate persistent stores');

function turnSnapshot(equipment, gender = '男性') {
  return {
    id: 'v525-slot-snapshot', mode: 'story', createdAt: 123, status: 'pending',
    game: { gamePhase: 'PLAYING', storyHistory: [], gameTimeInHours: 10, startYear: 1, lastNpcUpdateInHours: 0, isStoryCruising: false },
    characters: {
      protagonistId: 'char_v525_male_04',
      ecsState: { hero: { id: 'hero', components: { character: {
        characterId: 'char_v525_male_04', name: '快照角色', gender, equipment,
      } } } },
    },
    inventory: { inventory: [] },
    world: { worldEvents: [], countries: [], cultivationSystemMap: { '入门': 1 } },
    relations: { edges: {} }, journal: { goals: [], rumors: [], trackedGoalId: null },
    eroticStatus: { cards: {} },
    interaction: { interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' },
  };
}
assert.equal(validateTurnSnapshotShape(turnSnapshot({ [stockings]: null })), false,
  'Undo snapshot contract must reject a null-valued forbidden slot key');
assert.equal(validateTurnSnapshotShape(turnSnapshot({ [lingerie]: null, [stockings]: null }, '女性')), true,
  'female character snapshots may retain both slot definitions');

console.log('PRE-05/V525-01 structural female-only equipment slot invariant — PASS');
