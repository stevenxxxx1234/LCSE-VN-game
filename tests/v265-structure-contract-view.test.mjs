import assert from 'node:assert/strict';
import { buildStructureContractView } from '../.test-build/domain/structureContractView.js';

const complete = {
  characters: [
    { characterId: 'char_abcdefgh', name: 'Alice', location: { countryName: 'North', cityName: 'Harbor' } },
    { characterId: 'char_ijklmnop', name: 'Bob', location: { countryName: 'North', cityName: 'Harbor' } },
  ],
  items: [{ id: 'item-1', name: 'Sword' }],
  itemOwnershipCheck: { ok: true },
  countries: [{ id: 'country-1', name: 'North', cities: [{ id: 'city-1', name: 'Harbor', factions: [{ id: 'faction-1', name: 'Guild', ownerCharacterId: 'char_abcdefgh', controllerCharacterId: 'char_ijklmnop' }] }] }],
  relationshipEdges: [{ id: 'Alice::Bob', a: 'Alice', b: 'Bob' }],
};
const before = JSON.stringify(complete);
const view = buildStructureContractView(complete);
assert.equal(JSON.stringify(complete), before, 'projection must not mutate caller-owned authoritative snapshot');
assert.equal(view.schemaVersion, 1);
assert.equal(view.status, 'INCOMPLETE', 'name-pair Location has no persisted LocationId and must remain incomplete');
assert.equal(view.counts.characters, 2);
assert.equal(view.counts.items, 1);
assert.equal(view.counts.countries, 1);
assert.equal(view.counts.cities, 1);
assert.equal(view.counts.factions, 1);

const rootView = buildStructureContractView({
  characters: [{ characterId: 'char_root0001', name: '根级成员' }],
  items: [], itemOwnershipCheck: { ok: true },
  countries: [{ id: 'root-world', name: '根世界', factions: [{ id: 'root-faction', name: '根级组织', memberCharacterIds: ['char_root0001'] }], cities: [] }],
  relationshipEdges: [],
});
assert.equal(rootView.counts.factions, 1, 'root organizations must be included in structure contract evidence');
assert.ok(rootView.records.some(row => row.kind === 'faction' && row.identityValue === 'root-faction'));
assert.equal(view.counts.locations, 2);
assert.equal(view.counts.relationships, 1);
const faction = view.records.find(row => row.kind === 'faction');
assert.equal(faction.references.find(row => row.role === 'owner').identityValue, 'char_abcdefgh');
assert.equal(faction.references.find(row => row.role === 'controller').identityValue, 'char_ijklmnop');
assert.equal(view.records.find(row => row.kind === 'relationship').identityValue, 'Alice::Bob');
assert.ok(Array.isArray(view.records.find(row => row.kind === 'character').diagnostics));
assert.equal(view.records.find(row => row.kind === 'character').diagnostics.length, 0);
assert.ok(Object.isFrozen(view) && Object.isFrozen(view.records) && Object.isFrozen(faction.references));
assert.throws(() => view.records.push({}), TypeError);
assert.throws(() => { faction.references[0].identityValue = 'changed'; }, TypeError);
assert.deepEqual(buildStructureContractView(complete), view, 'same snapshot must produce deterministic output');

const partial = buildStructureContractView({ characters: [{ name: 'Legacy', location: { countryName: 'North', cityName: 'Harbor' } }] });
assert.equal(partial.status, 'INCOMPLETE', 'missing domains and legacy identity are not treated as valid');
assert.ok(partial.diagnostics.some(row => row.code === 'SNAPSHOT_DOMAIN_NOT_PROVIDED'));

const conflict = buildStructureContractView({
  characters: [{ characterId: 'char_abcdefgh', name: 'Alice' }],
  items: [{ id: 'same' }, { id: 'same' }],
  itemOwnershipCheck: { ok: false, error: 'duplicate owner' },
  countries: [], relationshipEdges: [],
});
assert.equal(conflict.status, 'CONFLICT', 'duplicate item identity / ownership conflict must remain conflict');
const missingItem = buildStructureContractView({ characters: [], items: [{ name: 'No ID' }], itemOwnershipCheck: { ok: true }, countries: [], relationshipEdges: [] });
assert.equal(missingItem.records.find(row => row.kind === 'item').status, 'CONFLICT', 'item instance without identity is a conflict');
const missingWorldId = buildStructureContractView({ characters: [], items: [], itemOwnershipCheck: { ok: true }, countries: [{ name: 'Legacy', cities: [] }], relationshipEdges: [] });
assert.equal(missingWorldId.records.find(row => row.kind === 'country').status, 'INCOMPLETE', 'legacy world ID absence is incomplete, not a fabricated conflict');

const ownershipUnknown = buildStructureContractView({
  characters: [], items: [{ id: 'item-a' }, { id: 'item-b' }],
  itemOwnershipCheck: { ok: false, error: 'a graph-wide conflict with no item attribution' },
  countries: [], relationshipEdges: [],
});
assert.equal(ownershipUnknown.status, 'CONFLICT', 'the overall view must preserve a graph-wide ownership conflict');
assert.deepEqual(ownershipUnknown.records.filter(row => row.kind === 'item').map(row => row.status), ['INCOMPLETE', 'INCOMPLETE'],
  'a graph-wide ownership failure must not falsely accuse every item instance');
assert.ok(ownershipUnknown.records.filter(row => row.kind === 'item').every(row => row.diagnostics.some(d => d.code === 'ITEM_OWNERSHIP_NOT_CHECKED')));

const duplicateItem = buildStructureContractView({
  characters: [], items: [{ id: 'duplicate' }, { id: 'duplicate' }], itemOwnershipCheck: { ok: true }, countries: [], relationshipEdges: [],
});
assert.deepEqual(duplicateItem.records.filter(row => row.kind === 'item').map(row => row.status), ['CONFLICT', 'CONFLICT'],
  'identity conflicts must be attributed to each conflicting duplicate row');

const unresolvedRelation = buildStructureContractView({
  characters: [{ characterId: 'char_abcdefgh', name: 'Alice' }], items: [], itemOwnershipCheck: { ok: true }, countries: [],
  relationshipEdges: [{ id: 'Alice::Ghost', a: 'Alice', b: 'Ghost' }],
});
const relationRecord = unresolvedRelation.records.find(row => row.kind === 'relationship');
assert.equal(relationRecord.status, 'INCOMPLETE');
assert.ok(relationRecord.diagnostics.some(d => d.code === 'RELATIONSHIP_ENDPOINT_UNRESOLVED'));
assert.equal(relationRecord.identityValue, 'Alice::Ghost', 'relationship identity remains the sorted legacy endpoint pair');
console.log('V20.58.3 read-only Structure Contract View tests passed.');
