import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspectIdentityDrift } from '../.test-build/domain/identityDriftAudit.js';

const valid = inspectIdentityDrift({
  characters: [
    { characterId: 'char_12345678', name: '甲', location: { countryName: '天元', cityName: '青云' },
      affinities: [{ targetName: '乙', affinityValue: 24 }], relationships: [{ with: '乙', type: '朋友' }] },
    { characterId: 'char_abcdefgh', name: '乙', location: { countryName: '天元', cityName: '青云' },
      affinities: [{ targetName: '甲', affinityValue: 18 }], relationships: [{ with: '甲', type: '朋友' }] },
  ],
  countries: [{ id: 'country-1', name: '天元', cities: [{ id: 'city-1', name: '青云', factions: [{
    id: 'faction-1', name: '青云宗', memberCharacterIds: ['char_12345678', 'char_abcdefgh'],
    members: ['甲', '乙'], ownerCharacterId: 'char_12345678', controllerCharacterId: 'char_abcdefgh',
    leader: '乙', roleAssignments: [
      { characterId: 'char_12345678', characterName: '甲', roleKind: 'owner', title: '所有者' },
      { characterId: 'char_abcdefgh', characterName: '乙', roleKind: 'controller', title: '掌控人' },
    ],
  }] }] }],
  relationshipEdges: [{ storeKey: '甲::乙', id: '甲::乙', a: '甲', b: '乙', tags: ['朋友'], aToB: 24, bToA: 18, met: true }],
});
assert.equal(valid.status, 'VALID');
assert.equal(valid.counts.factions, 1);

const rootFaction = inspectIdentityDrift({
  characters: [{ characterId: 'char_root0001', name: '根级成员' }],
  countries: [{ id: 'root-world', name: '根世界', factions: [{ id: 'root-faction', name: '根级组织', memberCharacterIds: ['char_root0001'], members: ['根级成员'] }], cities: [] }],
  relationshipEdges: [],
});
assert.equal(rootFaction.counts.factions, 1, 'root factions are included in the drift audit');
assert.equal(rootFaction.status, 'VALID');

// Owner and controller are distinct roles, not a conflict when they point to
// different people and their matching role rows agree.
assert.ok(!valid.diagnostics.some(row => row.code === 'FACTION_SINGLETON_ROLE_MISMATCH'));

const factionDrift = inspectIdentityDrift({
  characters: [{ characterId: 'char_12345678', name: '新名' }],
  countries: [{ id: 'c', name: '国', cities: [{ id: 's', name: '城', factions: [{
    id: 'f', name: '宗', memberCharacterIds: ['char_12345678', 'char_missing'], members: ['旧名'],
    ownerCharacterId: 'char_12345678', controllerCharacterId: 'char_12345678',
    roleAssignments: [
      { characterId: 'char_12345678', characterName: '旧名', roleKind: 'owner', title: '所有者' },
      { characterId: 'char_12345678', characterName: '旧名', roleKind: 'controller', title: '掌控人' },
      { characterId: 'char_12345678', characterName: '旧名', roleKind: 'controller', title: '旧掌控人' },
    ],
  }] }] }], relationshipEdges: [],
});
assert.equal(factionDrift.status, 'CONFLICT');
assert.ok(factionDrift.diagnostics.some(row => row.code === 'FACTION_ROLE_ASSIGNMENT_DUPLICATE'));
assert.ok(factionDrift.diagnostics.some(row => row.code === 'FACTION_CHARACTER_REFERENCE_UNRESOLVED'));
assert.ok(factionDrift.diagnostics.some(row => row.code === 'FACTION_ROLE_NAME_STALE'));

const legacyLeaderConflict = inspectIdentityDrift({
  characters: [
    { characterId: 'char_12345678', name: '甲' },
    { characterId: 'char_abcdefgh', name: '乙' },
  ],
  countries: [{ id: 'c', name: '国', cities: [{ id: 's', name: '城', factions: [{
    id: 'f', name: '宗', memberCharacterIds: ['char_12345678', 'char_abcdefgh'], members: ['甲', '乙'],
    leader: '甲', leaderCharacterId: 'char_12345678', controllerCharacterId: 'char_abcdefgh',
    roleAssignments: [],
  }] }] }],
  relationshipEdges: [],
});
assert.equal(legacyLeaderConflict.status, 'INCOMPLETE');
assert.ok(legacyLeaderConflict.diagnostics.some(row => row.code === 'FACTION_LEGACY_LEADER_ID_MISMATCH'));
assert.ok(legacyLeaderConflict.diagnostics.some(row => row.code === 'FACTION_LEGACY_LEADER_MISMATCH'));

const locations = inspectIdentityDrift({
  characters: [
    { characterId: 'char_12345678', name: '甲', location: { countryName: '重名国', cityName: '同名城' } },
    { characterId: 'char_abcdefgh', name: '乙', location: { countryName: '不存在', cityName: '无城' } },
  ],
  countries: [
    { id: 'c1', name: '重名国', cities: [{ id: 's1', name: '同名城', factions: [] }] },
    { id: 'c2', name: '重名国', cities: [{ id: 's2', name: '同名城', factions: [] }] },
  ], relationshipEdges: [],
});
assert.equal(locations.status, 'INCOMPLETE');
assert.ok(locations.diagnostics.some(row => row.code === 'LOCATION_REFERENCE_AMBIGUOUS'));
assert.ok(locations.diagnostics.some(row => row.code === 'LOCATION_REFERENCE_UNRESOLVED'));

const relationshipDrift = inspectIdentityDrift({
  characters: [
    { characterId: 'char_12345678', name: '甲', affinities: [{ targetName: '乙', affinityValue: 30 }], relationships: [{ with: '乙', type: '朋友' }] },
    { characterId: 'char_abcdefgh', name: '乙', affinities: [{ targetName: '甲', affinityValue: 20 }], relationships: [{ with: '甲', type: '朋友' }] },
    { characterId: 'char_87654321', name: '丙', affinities: [{ targetName: '甲', affinityValue: 10 }] },
  ],
  countries: [],
  relationshipEdges: [
    // Reversed legacy endpoint order is valid; directional values are swapped
    // into canonical sorted order before comparison.
    { storeKey: '乙::甲', id: '乙::甲', a: '乙', b: '甲', tags: ['敌对'], aToB: 2, bToA: 20, met: true },
    { storeKey: '甲::乙', id: '甲::乙', a: '甲', b: '乙', tags: ['朋友'], aToB: 30, bToA: 20, met: true },
  ],
});
assert.equal(relationshipDrift.status, 'CONFLICT');
assert.ok(relationshipDrift.diagnostics.some(row => row.code === 'RELATIONSHIP_EDGE_DUPLICATE'));
assert.ok(relationshipDrift.diagnostics.some(row => row.code === 'RELATIONSHIP_AFFINITY_PROJECTION_DRIFT'));
assert.ok(relationshipDrift.diagnostics.some(row => row.code === 'RELATIONSHIP_TAG_PROJECTION_DRIFT'));
assert.ok(relationshipDrift.diagnostics.some(row => row.code === 'RELATIONSHIP_EDGE_MISSING'));

const reversedLegacyKey = inspectIdentityDrift({
  characters: [
    { characterId: 'char_12345678', name: '甲', affinities: [{ targetName: '乙', affinityValue: 12 }] },
    { characterId: 'char_abcdefgh', name: '乙', affinities: [{ targetName: '甲', affinityValue: 8 }] },
  ],
  countries: [],
  relationshipEdges: [{ storeKey: '乙::甲', id: '乙::甲', a: '乙', b: '甲', tags: [], aToB: 8, bToA: 12, met: true }],
});
assert.equal(reversedLegacyKey.status, 'VALID');

const badKey = inspectIdentityDrift({
  characters: [{ characterId: 'char_12345678', name: '甲' }, { characterId: 'char_abcdefgh', name: '乙' }],
  countries: [], relationshipEdges: [{ storeKey: 'bad-key', id: 'bad-key', a: '甲', b: '乙' }],
});
assert.equal(badKey.status, 'CONFLICT');
assert.ok(badKey.diagnostics.some(row => row.code === 'RELATIONSHIP_EDGE_KEY_MISMATCH'));

const partial = inspectIdentityDrift({ characters: [] });
assert.equal(partial.status, 'INCOMPLETE');
assert.equal(partial.diagnostics.filter(row => row.code === 'DRIFT_DOMAIN_NOT_PROVIDED').length, 2);

const immutableInput = {
  characters: [{ characterId: 'char_12345678', name: '甲', location: { countryName: '国', cityName: '城' } }],
  countries: [{ id: 'c', name: '国', cities: [{ id: 's', name: '城', factions: [] }] }],
  relationshipEdges: [],
};
const before = JSON.stringify(immutableInput);
inspectIdentityDrift(immutableInput);
assert.equal(JSON.stringify(immutableInput), before);

const factionRules = readFileSync(new URL('../domain/factionIdentityRules.ts', import.meta.url), 'utf8');
const locationConsumers = readFileSync(new URL('../domain/worldScheduler.ts', import.meta.url), 'utf8');
const relationshipService = readFileSync(new URL('../services/authoritativeRelationshipService.ts', import.meta.url), 'utf8');
const actionHandler = readFileSync(new URL('../services/actionHandler.ts', import.meta.url), 'utf8');
assert.match(factionRules, /normalizeLegacyFactionLeadership/);
assert.match(factionRules, /ownerCharacterId/);
assert.match(locationConsumers, /countryName/);
assert.match(locationConsumers, /cityName/);
assert.match(relationshipService, /buildRelationshipPairProjections/);
assert.match(relationshipService, /executeAuthoritativeMutation/);
assert.match(actionHandler, /await synchronizeChangedAffinityEdgesFromCharacters\(beforeAffinityProjection\)/);
assert.match(actionHandler, /world\.initialize[\s\S]*?synchronizeRelationEdgesFromCharacters\(\)/);

console.log('V20.54 Stage2C read-only identity drift audit passed');
