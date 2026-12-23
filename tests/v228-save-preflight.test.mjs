import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const saves = require('../.test-build/domain/saveBundleContract.js');
const identity = require('../.test-build/domain/characterIdentity.js');

const wrap = state => JSON.stringify({ state, version: 0 });
const heroItem = id => ({ id, name: `Item ${id}` });
const entity = (name, characterId, equipment = {}) => ({
  id: name,
  components: { character: { name, ...(characterId ? { characterId } : {}), equipment } },
});
const baseData = () => Object.fromEntries(saves.CURRENT_GAME_SAVE_KEYS.map(key => [key, null]));
const dataWithCharacters = ({
  entities = { Hero: entity('Hero'), NPC: entity('NPC') },
  protagonistId = 'Hero',
  inventory = [],
  inventories = {},
  snapshots,
} = {}) => {
  const data = baseData();
  data.visualNovelCharacterState_v10 = wrap({ protagonistId, ecsState: entities });
  data.visualNovelInventoryState_v1 = wrap({ inventory });
  data.visualNovelCharacterInventories_v1 = wrap({ inventories });
  if (snapshots) data.visualNovelTurnHistory_v1 = wrap({ snapshots });
  return data;
};
const makeBundle = data => saves.createSaveBundle({ data, createdAt: '2026-12-06T00:00:00.000Z' });

// Legacy identities and name-keyed NPC containers migrate together before save import.
const legacyData = dataWithCharacters({
  inventories: { NPC: [heroItem('npc-owned')] },
});
const migratedBundle = makeBundle(legacyData);
const migratedCharacterState = JSON.parse(migratedBundle.data.visualNovelCharacterState_v10).state;
const migratedNpcId = identity.createLegacyCharacterId('NPC', 'NPC');
const migratedHeroId = identity.createLegacyCharacterId('Hero', 'Hero');
assert.equal(migratedCharacterState.protagonistId, migratedHeroId, 'legacy protagonist name must become stable CharacterId');
assert.equal(migratedCharacterState.ecsState.NPC.components.character.characterId, migratedNpcId, 'legacy ECS rows must materialize deterministic CharacterIds');
assert.deepEqual(Object.keys(JSON.parse(migratedBundle.data.visualNovelCharacterInventories_v1).state.inventories), [migratedNpcId], 'legacy personal-bag owner names must migrate to CharacterId');
assert.equal(JSON.parse(migratedBundle.data.visualNovelCharacterInventories_v1).state.inventories[migratedNpcId][0].id, 'npc-owned');

// Prototype-sensitive legacy entity keys must remain ordinary serialized entity keys.
const prototypeKeyBundle = makeBundle(dataWithCharacters({ entities: { ['__proto__']: entity('Odd Hero') }, protagonistId: 'Odd Hero' }));
const prototypeKeyState = JSON.parse(prototypeKeyBundle.data.visualNovelCharacterState_v10).state;
assert.ok(Object.hasOwn(prototypeKeyState.ecsState, '__proto__'), 'the legacy __proto__ entity must not be lost during normalization');
assert.equal(prototypeKeyState.ecsState.__proto__.components.character.characterId, identity.createLegacyCharacterId('__proto__', 'Odd Hero'));

// Already migrated identities and owners remain stable and importable.
const stableData = dataWithCharacters({
  entities: {
    Hero: entity('Hero', 'char_hero_0001'),
    NPC: entity('NPC', 'char_npc_00001'),
  },
  protagonistId: 'char_hero_0001',
  inventories: { char_npc_00001: [heroItem('stable-npc-owned')] },
});
const stableBundle = makeBundle(stableData);
assert.equal(JSON.parse(stableBundle.data.visualNovelCharacterInventories_v1).state.inventories.char_npc_00001[0].id, 'stable-npc-owned');

// Import must reject every cross-store ownership ambiguity before IDB writes.
assert.throws(() => makeBundle(dataWithCharacters({
  inventory: [heroItem('shared')], inventories: { NPC: [heroItem('shared')] },
})), /物品所有权预检失败/);
assert.throws(() => makeBundle(dataWithCharacters({
  entities: { Hero: entity('Hero', undefined, { weapon: heroItem('equipped') }), NPC: entity('NPC') },
  inventory: [heroItem('equipped')],
})), /同时存在于背包和装备槽/);
assert.throws(() => makeBundle(dataWithCharacters({
  entities: { Hero: entity('Hero'), NPC: entity('NPC', undefined, { weapon: heroItem('npc-equip') }) },
  inventories: { NPC: [heroItem('npc-equip')] },
})), /所有权冲突/);
assert.throws(() => makeBundle(dataWithCharacters({ inventories: { Unknown: [heroItem('orphan')] } })), /无法唯一对应角色/);
assert.throws(() => makeBundle(dataWithCharacters({ inventories: { char_missing_001: [heroItem('orphan')] } })), /不存在的 CharacterId/);
assert.throws(() => makeBundle(dataWithCharacters({ inventories: { Hero: [heroItem('wrong-owner')] } })), /主角个人物品必须存放在主角全局背包中/);
assert.throws(() => makeBundle(dataWithCharacters({
  entities: { Hero: entity('Hero'), HeroCopy: entity('Hero') },
})), /同名角色/);
assert.throws(() => makeBundle(dataWithCharacters({
  entities: { Hero: entity('Alice'), HeroCopy: entity(' ＡＬＩＣＥ ') },
})), /规范化后同名/, 'main save preflight rejects normalized duplicate full names before any live store writes');
assert.throws(() => makeBundle(dataWithCharacters({
  entities: { Hero: entity('Hero', 'char_duplicate_001'), NPC: entity('NPC', 'char_duplicate_001') },
})), /重复 CharacterId/);
assert.throws(() => makeBundle(dataWithCharacters({ protagonistId: 'missing-character' })), /主角引用.*找不到对应角色/);
assert.throws(() => makeBundle(dataWithCharacters({ protagonistId: '' })), /主角引用格式无效/, 'empty protagonist pointers must not silently become null');
assert.throws(() => makeBundle(dataWithCharacters({
  inventories: { NPC: [heroItem('same'), heroItem('same')] },
})), /重复物品 ID/);

// A valid checksum does not bypass the cross-store semantic preflight.
const tampered = structuredClone(stableBundle);
tampered.data.visualNovelCharacterInventories_v1 = wrap({ inventories: { char_npc_00001: [heroItem('shared')] } });
tampered.data.visualNovelInventoryState_v1 = wrap({ inventory: [heroItem('shared')] });
tampered.includedKeys = Object.keys(tampered.data).sort();
tampered.checksum = saves.calculateSaveBundleChecksum({
  format: tampered.format,
  formatVersion: tampered.formatVersion,
  gameSchemaVersion: tampered.gameSchemaVersion,
  createdAt: tampered.createdAt,
  includedKeys: tampered.includedKeys,
  data: tampered.data,
});
assert.equal(saves.validateSaveBundle(tampered).ok, false, 'semantic ownership conflicts must fail even with a valid checksum');

const validSnapshot = (id = 'snap-1') => ({
  id, mode: 'story', createdAt: 1, status: 'committed',
  game: { gamePhase: 'PLAYING', storyHistory: [], gameTimeInHours: 0, startYear: 1, lastNpcUpdateInHours: 0, worldVersion: 0, isStoryCruising: false },
  characters: { protagonistId: 'Hero', ecsState: { Hero: entity('Hero') } },
  inventory: { inventory: [] }, world: { worldEvents: [], countries: [], cultivationSystemMap: {} },
  relations: { edges: {} }, journal: { goals: [], rumors: [], trackedGoalId: null },
  eroticStatus: { cards: {} }, interaction: { interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' },
});

// Undo history is also preflighted; malformed and ambiguous snapshots cannot be imported.
const snapshotData = dataWithCharacters({ snapshots: [validSnapshot()] });
const normalizedSnapshotBundle = makeBundle(snapshotData);
const normalizedSnapshot = JSON.parse(normalizedSnapshotBundle.data.visualNovelTurnHistory_v1).state.snapshots[0];
assert.equal(normalizedSnapshot.characters.protagonistId, identity.createLegacyCharacterId('Hero', 'Hero'));
assert.equal(normalizedSnapshot.characters.ecsState.Hero.components.character.characterId, identity.createLegacyCharacterId('Hero', 'Hero'));
assert.throws(() => makeBundle(dataWithCharacters({ snapshots: [validSnapshot(), validSnapshot()] })), /重复快照 ID/);
const duplicateNameSnapshot = validSnapshot('duplicate-name-snapshot');
duplicateNameSnapshot.characters.protagonistId = 'Alice';
duplicateNameSnapshot.characters.ecsState = { Alice: entity('Alice'), second: { id: 'second', components: { character: { name: ' ＡＬＩＣＥ ' } } } };
assert.throws(() => makeBundle(dataWithCharacters({ snapshots: [duplicateNameSnapshot] })), /规范化后同名/, 'undo snapshot preflight applies the same normalized name identity rule');
const invalidSnapshot = validSnapshot('broken-snapshot');
invalidSnapshot.inventory.inventory = [heroItem('dup-snapshot-item')];
invalidSnapshot.characters.ecsState.Hero.components.character.equipment = { weapon: heroItem('dup-snapshot-item') };
assert.throws(() => makeBundle(dataWithCharacters({ snapshots: [invalidSnapshot] })), /回合快照.*物品所有权预检失败/);
const malformedSnapshot = { ...validSnapshot('bad-shape'), interaction: { interactionTargets: 'not-an-array', storyInteractionTargets: [], lastInteractionPrompt: '' } };
assert.throws(() => makeBundle(dataWithCharacters({ snapshots: [malformedSnapshot] })), /快照结构无效/);

console.log('V20.28 P1-A save import preflight: deterministic identity migration, protagonist resolution, NPC ownership migration, cross-container/equipment uniqueness, checksum-independent semantic validation and undo-history preflight passed.');
