import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspectIdentitySnapshot, IDENTITY_CONTRACTS } from '../.test-build/domain/identityContracts.js';

const stable = inspectIdentitySnapshot({
  characters: [
    { characterId: 'char_12345678', name: '甲', location: { countryName: '天元', cityName: '青云' } },
    { characterId: 'char_abcdefgh', name: '乙', location: { countryName: '天元', cityName: '青云' } },
  ],
  items: [{ id: 'item-1' }, { id: 'item-2' }],
  itemOwnershipCheck: { ok: true },
  countries: [{ id: 'country-1', name: '天元', cities: [{ id: 'city-1', name: '青云', factions: [
    { id: 'faction-1', name: '青云宗', memberCharacterIds: ['char_12345678'], leaderCharacterId: 'char_abcdefgh' },
  ] }] }],
  relationshipEdges: [{ id: '乙::甲', a: '甲', b: '乙' }],
});
assert.equal(stable.status, 'VALID');
assert.equal(stable.counts.factions, 1);

const rootFactionIdentity = inspectIdentitySnapshot({
  characters: [{ characterId: 'char_root0001', name: '根节点成员' }],
  items: [], itemOwnershipCheck: { ok: true },
  countries: [{ id: 'root-world', name: '根世界', factions: [{ id: 'root-faction', name: '根级组织', memberCharacterIds: ['char_root0001'] }], cities: [] }],
  relationshipEdges: [],
});
assert.equal(rootFactionIdentity.counts.factions, 1, 'Country.factions participates in the authoritative identity census');
assert.equal(rootFactionIdentity.status, 'VALID', 'root faction member references are audited just like descendant factions');

const completeEmptySnapshot = inspectIdentitySnapshot({
  characters: [], items: [], itemOwnershipCheck: { ok: true }, countries: [], relationshipEdges: [],
});
assert.equal(completeEmptySnapshot.status, 'VALID');

// Missing source domains are missing evidence, never an implicit clean result.
const omittedDomains = inspectIdentitySnapshot({ characters: [] });
assert.equal(omittedDomains.status, 'INCOMPLETE');
assert.equal(omittedDomains.diagnostics.filter(row => row.code === 'SNAPSHOT_DOMAIN_NOT_PROVIDED').length, 3);
assert.ok(omittedDomains.diagnostics.some(row => row.code === 'ITEM_OWNERSHIP_NOT_CHECKED'));

const conflicts = inspectIdentitySnapshot({
  characters: [
    { characterId: 'char_12345678', name: '甲' },
    { characterId: 'char_12345678', name: '乙' },
  ],
  items: [{ id: 'item-dup' }, { id: 'item-dup' }],
  itemOwnershipCheck: { ok: false, error: '跨容器重复所有权' },
  countries: [{ id: 'country-1', name: '甲国', cities: [{ id: 'city-1', name: '城', factions: [] }] },
    { id: 'country-1', name: '乙国', cities: [] }],
});
assert.equal(conflicts.status, 'CONFLICT');
assert.ok(conflicts.diagnostics.some(row => row.code === 'CHARACTER_ID_DUPLICATE'));
assert.ok(conflicts.diagnostics.some(row => row.code === 'ITEM_OWNERSHIP_CONFLICT'));
assert.ok(conflicts.diagnostics.some(row => row.code === 'WORLD_ID_DUPLICATE'));

const incomplete = inspectIdentitySnapshot({
  characters: [
    { characterId: 'char_12345678', name: '甲', location: { countryName: '重名国', cityName: '同名城' } },
    { characterId: 'char_abcdefgh', name: '乙' },
  ],
  countries: [
    { id: 'country-1', name: '重名国', cities: [{ id: 'city-1', name: '同名城', factions: [] }] },
    { id: 'country-2', name: '重名国', cities: [{ id: 'city-2', name: '同名城', factions: [] }] },
  ],
  relationshipEdges: [{ id: '不存在的人物::甲', a: '甲', b: '不存在的人物' }],
});
assert.equal(incomplete.status, 'INCOMPLETE');
assert.ok(incomplete.diagnostics.some(row => row.code === 'LOCATION_REFERENCE_AMBIGUOUS'));
assert.ok(incomplete.diagnostics.some(row => row.code === 'RELATIONSHIP_ENDPOINT_UNRESOLVED'));
const malformedEdge = inspectIdentitySnapshot({ characters: [{ characterId: 'char_12345678', name: '甲' }], relationshipEdges: [{ id: '旧键', a: '甲', b: '乙' }] });
assert.equal(malformedEdge.status, 'CONFLICT');
assert.ok(malformedEdge.diagnostics.some(row => row.code === 'RELATIONSHIP_EDGE_KEY_MISMATCH'));

const legacy = inspectIdentitySnapshot({ characters: [{ name: '旧档人物' }] });
assert.equal(legacy.status, 'INCOMPLETE');
assert.ok(legacy.diagnostics.some(row => row.code === 'CHARACTER_ID_MISSING'));

// Inspection is strictly read-only: caller-owned snapshot rows are unchanged.
const source = { characters: [{ characterId: 'char_12345678', name: '甲' }], items: [{ id: 'item-1' }] };
const before = JSON.stringify(source);
inspectIdentitySnapshot(source);
assert.equal(JSON.stringify(source), before);

assert.equal(IDENTITY_CONTRACTS.character.rootField, 'characterId');
assert.match(IDENTITY_CONTRACTS.relationship.rootField, /display-name pair/);
assert.match(IDENTITY_CONTRACTS.location.compatibility, /does not yet persist a LocationId/);
// The catalog is architecture metadata, not mutable runtime state. Freeze nested
// arrays and objects too, otherwise a consumer could silently redefine identity
// authority for every later inspection in the same process.
assert.ok(Object.isFrozen(IDENTITY_CONTRACTS));
assert.ok(Object.isFrozen(IDENTITY_CONTRACTS.character));
assert.ok(Object.isFrozen(IDENTITY_CONTRACTS.character.mutableExamples));
assert.throws(() => IDENTITY_CONTRACTS.character.mutableExamples.push('characterId'), TypeError);
assert.throws(() => { IDENTITY_CONTRACTS.location.rootField = 'locationId'; }, TypeError);
assert.equal(IDENTITY_CONTRACTS.character.mutableExamples.includes('characterId'), false);

// The current save preflight accepts a reversed legacy endpoint key and swaps
// directional values; the read-only inspector must not reject that shape.
const reversedLegacyEdge = inspectIdentitySnapshot({
  characters: [{ characterId: 'char_12345678', name: '甲' }, { characterId: 'char_abcdefgh', name: '乙' }],
  items: [], itemOwnershipCheck: { ok: true }, countries: [],
  relationshipEdges: [{ id: '甲::乙', a: '甲', b: '乙' }],
});
assert.equal(reversedLegacyEdge.status, 'VALID');

const invalidCharacter = inspectIdentitySnapshot({ characters: [{ characterId: 'bad-id', name: '旧人物' }] });
assert.equal(invalidCharacter.status, 'CONFLICT');
assert.ok(invalidCharacter.diagnostics.some(row => row.code === 'CHARACTER_ID_INVALID'));
const missingItemId = inspectIdentitySnapshot({ characters: [], items: [{ name: '无 ID 物品' }] });
assert.equal(missingItemId.status, 'CONFLICT');
assert.ok(missingItemId.diagnostics.some(row => row.code === 'ITEM_ID_MISSING'));

const relationStore = readFileSync(new URL('../stores/useRelationStore.ts', import.meta.url), 'utf8');
const worldRules = readFileSync(new URL('../domain/worldGraphRules.ts', import.meta.url), 'utf8');
const itemOwnership = readFileSync(new URL('../domain/itemOwnership.ts', import.meta.url), 'utf8');
assert.match(relationStore, /return \[a, b\]\.sort\(\)\.join\('::'\)/);
assert.match(worldRules, /export function normalizeWorldGraphIds/);
assert.match(itemOwnership, /export function validateUniqueItemOwnership/);

console.log('V20.54 read-only identity contract inspection passed');
