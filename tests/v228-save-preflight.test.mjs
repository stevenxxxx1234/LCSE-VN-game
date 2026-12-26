import assert from 'node:assert/strict';
import fs from 'node:fs';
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

// PRE-08/V506: FactionId references must remain closed across main-save import and Undo snapshots.
const organizationHeadquartersId = 'faction:v506:headquarters';
const organizationBranchId = 'faction:v506:branch';
const organizationFaction = (id, organizationStructure, extra = {}) => ({
  id, name: id, tier: 2, description: '', leader: '', members: [], assets: { currency: 0 }, diplomacy: [],
  ...(organizationStructure ? { organizationStructure } : {}),
  ...extra,
});
const validOrganizationCountries = [{
  id: 'country:v506:root', name: 'V506 country', description: '',
  cities: [{
    id: 'city:v506:root', name: 'V506 city', population: 0,
    factions: [
      organizationFaction(organizationHeadquartersId, {
        schemaVersion: 1, nodeKind: 'headquarters', controlMode: 'none', controllerFactionIds: [], equityHoldings: [],
      }),
      organizationFaction(organizationBranchId, {
        schemaVersion: 1, nodeKind: 'branch', parentFactionId: organizationHeadquartersId,
        controlMode: 'operational', controllerFactionIds: [organizationHeadquartersId], equityHoldings: [],
      }, {
        headquartersFactionId: organizationHeadquartersId,
        diplomacy: [{ targetFactionId: organizationHeadquartersId, friendliness: 10, status: '合作' }],
      }),
    ],
  }],
}];
const organizationSaveData = dataWithCharacters();
organizationSaveData.visualNovelWorldState_v2 = wrap({ countries: validOrganizationCountries, worldEvents: [] });
assert.doesNotThrow(() => makeBundle(organizationSaveData), 'valid parent/control/headquarters/diplomacy references remain importable');

const missingParentCountries = structuredClone(validOrganizationCountries);
missingParentCountries[0].cities[0].factions[1].organizationStructure.parentFactionId = 'faction:v506:missing-parent';
const missingParentData = dataWithCharacters();
missingParentData.visualNovelWorldState_v2 = wrap({ countries: missingParentCountries, worldEvents: [] });
assert.throws(() => makeBundle(missingParentData), /完整存档势力组织引用预检失败.*PARENT_NOT_FOUND/u);

const missingHeadquartersCountries = structuredClone(validOrganizationCountries);
missingHeadquartersCountries[0].cities[0].factions[1].headquartersFactionId = 'faction:v506:missing-headquarters';
const missingHeadquartersData = dataWithCharacters();
missingHeadquartersData.visualNovelWorldState_v2 = wrap({ countries: missingHeadquartersCountries, worldEvents: [] });
assert.throws(() => makeBundle(missingHeadquartersData), /完整存档势力组织引用预检失败.*HEADQUARTERS_NOT_FOUND/u);

const missingDiplomacyCountries = structuredClone(validOrganizationCountries);
missingDiplomacyCountries[0].cities[0].factions[1].diplomacy = [
  { targetFactionId: 'faction:v506:missing-diplomacy', friendliness: 0, status: '无关' },
];
const missingDiplomacyData = dataWithCharacters();
missingDiplomacyData.visualNovelWorldState_v2 = wrap({ countries: missingDiplomacyCountries, worldEvents: [] });
assert.throws(() => makeBundle(missingDiplomacyData), /完整存档势力组织引用预检失败.*DIPLOMACY_TARGET_NOT_FOUND/u);

const characterEquityCountries = structuredClone(validOrganizationCountries);
characterEquityCountries[0].cities[0].factions[0].organizationStructure.equityHoldings = [
  { holderKind: 'character', holderId: migratedNpcId, shareBasisPoints: 1_500 },
];
const validCharacterEquityData = dataWithCharacters();
validCharacterEquityData.visualNovelWorldState_v2 = wrap({ countries: characterEquityCountries, worldEvents: [] });
assert.doesNotThrow(() => makeBundle(validCharacterEquityData),
  'main-save character equity references resolve against the normalized CharacterId graph');
const missingCharacterEquityCountries = structuredClone(validOrganizationCountries);
missingCharacterEquityCountries[0].cities[0].factions[0].organizationStructure.equityHoldings = [
  { holderKind: 'character', holderId: 'char_v508_missing_holder', shareBasisPoints: 1_500 },
];
const missingCharacterEquityData = dataWithCharacters();
missingCharacterEquityData.visualNovelWorldState_v2 = wrap({ countries: missingCharacterEquityCountries, worldEvents: [] });
assert.throws(() => makeBundle(missingCharacterEquityData),
  /完整存档势力组织引用预检失败.*EQUITY_CHARACTER_HOLDER_NOT_FOUND/u);

const invalidOrganizationSnapshot = validSnapshot('v506-invalid-organization-snapshot');
invalidOrganizationSnapshot.world.countries = missingParentCountries;
assert.throws(() => makeBundle(dataWithCharacters({ snapshots: [invalidOrganizationSnapshot] })),
  /回合快照.*势力组织引用预检失败/u, 'Undo snapshots with dangling organization references are rejected before import');

const validOrganizationSnapshot = validSnapshot('v506-valid-organization-snapshot');
validOrganizationSnapshot.world.countries = validOrganizationCountries;
assert.doesNotThrow(() => makeBundle(dataWithCharacters({ snapshots: [validOrganizationSnapshot] })),
  'Undo snapshots preserve valid cross-faction references');

const validCharacterEquitySnapshot = validSnapshot('v508-valid-character-equity-snapshot');
const validCharacterEquitySnapshotCountries = structuredClone(validOrganizationCountries);
validCharacterEquitySnapshotCountries[0].cities[0].factions[0].organizationStructure.equityHoldings = [
  { holderKind: 'character', holderId: identity.createLegacyCharacterId('Hero', 'Hero'), shareBasisPoints: 500 },
];
validCharacterEquitySnapshot.world.countries = validCharacterEquitySnapshotCountries;
assert.doesNotThrow(() => makeBundle(dataWithCharacters({ snapshots: [validCharacterEquitySnapshot] })),
  'Undo snapshot character equity resolves against the migrated snapshot CharacterId graph');
const missingCharacterEquitySnapshot = validSnapshot('v508-missing-character-equity-snapshot');
const missingCharacterEquitySnapshotCountries = structuredClone(validOrganizationCountries);
missingCharacterEquitySnapshotCountries[0].cities[0].factions[0].organizationStructure.equityHoldings = [
  { holderKind: 'character', holderId: 'char_v508_missing_holder', shareBasisPoints: 500 },
];
missingCharacterEquitySnapshot.world.countries = missingCharacterEquitySnapshotCountries;
assert.throws(() => makeBundle(dataWithCharacters({ snapshots: [missingCharacterEquitySnapshot] })),
  /回合快照.*EQUITY_CHARACTER_HOLDER_NOT_FOUND/u);

const factionIdentitySource = fs.readFileSync('services/factionIdentityService.ts', 'utf8');
assert.match(factionIdentitySource, /validateFactionOrganizationReferenceClosure\(nextCountries, useCharacterStore\.getState\(\)\.getAllCharacters\(\)\)/u,
  'organization mutations use the same complete FactionId reference closure validator');
assert.doesNotMatch(factionIdentitySource, /validateFactionOrganizationStructure\(nextCountries\)/u,
  'no parallel weaker organization-only mutation validator remains');

const turnTransactionSource = fs.readFileSync('services/turnTransaction.ts', 'utf8');
const applySnapshotStart = turnTransactionSource.indexOf('async function applySnapshot(');
const normalizedSnapshotCharactersAt = turnTransactionSource.indexOf('const normalizedSnapshotCharacters =', applySnapshotStart);
const referenceGuardAt = turnTransactionSource.indexOf('validateFactionOrganizationReferenceClosure(', normalizedSnapshotCharactersAt);
const firstLiveMutationAt = turnTransactionSource.indexOf('ecsManager.fromJSON', applySnapshotStart);
assert.ok(applySnapshotStart >= 0 && normalizedSnapshotCharactersAt > applySnapshotStart && referenceGuardAt > normalizedSnapshotCharactersAt && firstLiveMutationAt > referenceGuardAt,
  'Undo restore validates organization references before mutating any live store');

console.log('PRE-08/V506 Faction reference closure: main SaveBundle import, Undo snapshot import and runtime restore reject dangling parent, headquarters and diplomacy IDs while preserving valid graphs.');
console.log('V20.28 P1-A save import preflight: deterministic identity migration, protagonist resolution, NPC ownership migration, cross-container/equipment uniqueness, checksum-independent semantic validation and undo-history preflight passed.');
