import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { collectStructureContractSnapshot } = require('../.test-build/domain/structureContractSnapshot.js');
const { buildStructureContractView } = require('../.test-build/domain/structureContractView.js');

function base(overrides = {}) {
  return {
    isTransactionBusy: () => false,
    getWorldVersion: () => 12,
    isHydrated: () => ({ characters: true, world: true, relationships: true, playerInventory: true, characterInventories: true, systemInventory: true }),
    readCharacters: () => [
      { characterId: 'char_abcdefgh', name: 'Alice', equipment: {}, location: { countryName: 'North', cityName: 'Harbor' } },
      { characterId: 'char_ijklmnop', name: 'Bob', equipment: {}, location: { countryName: 'North', cityName: 'Harbor' } },
    ],
    readPlayerInventory: () => [],
    readCharacterInventories: () => ({}),
    readSystemInventory: () => [],
    readCountries: () => [{ id: 'country-1', name: 'North', cities: [{ id: 'city-1', name: 'Harbor', factions: [] }] }],
    readRelationshipEdges: () => ({ 'Alice::Bob': { id: 'Alice::Bob', a: 'Alice', b: 'Bob', aToB: 30, bToA: -5, tags: [], met: true, sources: [] } }),
    now: () => new Date('2026-12-12T00:00:00.000Z'),
    ...overrides,
  };
}

{
  const result = collectStructureContractSnapshot(base());
  const edge = result.view.records.find(row => row.kind === 'relationship');
  assert.equal(edge.identityValue, 'Alice::Bob');
  assert.equal(edge.references.find(row => row.role === 'store-map-key').identityValue, 'Alice::Bob');
  assert.equal(edge.references.find(row => row.role === 'payload-edge-id').identityValue, 'Alice::Bob');
  assert.equal(edge.identityEvidence.registeredIdentity.status, 'OBSERVED');
  assert.equal(edge.identityEvidence.schemaConformity.status, 'DEFERRED');
  assert.equal(edge.identityEvidence.instanceContinuity.status, 'DEFERRED');
  assert.equal(edge.identityEvidence.schemaConformity.observedValue, null);
}
{
  const result = collectStructureContractSnapshot(base({ readRelationshipEdges: () => ({
    'Alice::Bob': { id: 'payload-id-does-not-match', a: 'Alice', b: 'Bob', aToB: 30, bToA: -5, tags: [], met: true, sources: [] },
  }) }));
  const edge = result.view.records.find(row => row.kind === 'relationship');
  assert.equal(edge.status, 'CONFLICT', 'payload id mismatch must be visible independently from the valid Store key');
  assert.equal(edge.references.find(row => row.role === 'store-map-key').identityValue, 'Alice::Bob');
  assert.equal(edge.references.find(row => row.role === 'payload-edge-id').identityValue, 'payload-id-does-not-match');
}
{
  const result = collectStructureContractSnapshot(base({ readRelationshipEdges: () => ({
    'Bob::Alice': { id: 'Alice::Bob', a: 'Alice', b: 'Bob', aToB: 30, bToA: -5, tags: [], met: true, sources: [] },
  }) }));
  const edge = result.view.records.find(row => row.kind === 'relationship');
  assert.equal(result.status, 'CONFLICT');
  assert.ok(edge.diagnostics.some(row => row.code === 'RELATIONSHIP_STORE_KEY_MISMATCH'));
  assert.equal(edge.references.find(row => row.role === 'store-map-key').identityValue, 'Bob::Alice');
  assert.equal(edge.references.find(row => row.role === 'payload-edge-id').identityValue, 'Alice::Bob');
}
{
  const result = collectStructureContractSnapshot(base({ readRelationshipEdges: () => ({
    'Alice::Bob': { a: 'Alice', b: 'Bob', aToB: 30, bToA: -5, tags: [], met: true, sources: [] },
  }) }));
  const edge = result.view.records.find(row => row.kind === 'relationship');
  assert.ok(edge.diagnostics.some(row => row.code === 'RELATIONSHIP_EDGE_ID_MISSING'));
  assert.equal(edge.references.find(row => row.role === 'payload-edge-id').identityValue, null, 'store key must not be substituted for absent payload id');
}
{
  const view = buildStructureContractView({
    characters: [{ characterId: 'char_abcdefgh', name: 'Alice' }], items: [], itemOwnershipCheck: { ok: true }, countries: [],
    relationshipEdges: [{ storeKey: 'Alice::Bob', id: 'Alice::Bob', a: 'Alice', b: 'Bob' }],
  });
  const character = view.records.find(row => row.kind === 'character');
  assert.equal(character.identityEvidence.registeredIdentity.status, 'OBSERVED');
  assert.equal(character.identityEvidence.schemaConformity.status, 'DEFERRED');
  assert.equal(character.identityEvidence.instanceContinuity.status, 'DEFERRED');
  assert.ok(Object.isFrozen(character.identityEvidence));
}
console.log('V20.58.5 identity evidence levels and relationship key provenance tests passed.');
