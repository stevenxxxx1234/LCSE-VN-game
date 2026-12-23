import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { buildStructureContractView } = require('../.test-build/domain/structureContractView.js');
const { collectStructureContractSnapshot } = require('../.test-build/domain/structureContractSnapshot.js');

function input(overrides = {}) {
  return {
    characters: [{
      characterId: 'char_abcdefgh', runtimeEntityId: 'char_abcdefgh',
      sourcePath: "ecsManager.getAllEntitiesWithComponent('character')[0].components.character",
      name: 'Old NPC', lifeStatus: 'deceased', deceasedAtHours: 1200, entityVersion: 7,
      location: { countryName: 'North', cityName: 'Harbor' },
    }],
    items: [], itemOwnershipCheck: { ok: true },
    countries: [{ id: 'country-1', sourcePath: 'useWorldStore.countries[0]', name: 'North', cities: [{
      id: 'city-1', sourcePath: 'useWorldStore.countries[0].cities[0]', name: 'Harbor', factions: [{
        id: 'faction-1', sourcePath: 'useWorldStore.countries[0].cities[0].factions[0]', name: 'Guild',
      }],
    }] }],
    relationshipEdges: [],
    ...overrides,
  };
}

{
  const source = input();
  const view = buildStructureContractView(source);
  const character = view.records.find(row => row.kind === 'character');
  assert.equal(character.sourcePath, source.characters[0].sourcePath);
  assert.equal(character.references.find(row => row.role === 'runtime-entity-key')?.identityValue, 'char_abcdefgh');
  assert.equal(character.identityEvidence.registeredIdentity.sourceField, 'ECS Entity.id ↔ Character.characterId');
  assert.equal(character.identityEvidence.registeredIdentity.status, 'OBSERVED');
  assert.equal(character.lifecycleObservation.status, 'OBSERVED');
  assert.equal(character.lifecycleObservation.observedValue, 'deceased');
  assert.equal(character.lifecycleObservation.deceasedAtHours, 1200);
  assert.equal(character.identityEvidence.instanceContinuity.status, 'DEFERRED');
  assert.equal(character.entityVersionObservation.status, 'OBSERVED');
  assert.equal(character.entityVersionObservation.observedValue, 7);
  assert.ok(character.entityVersionObservation.reason.includes('不是 schemaVersion'));
  assert.ok(character.lifecycleObservation.reason.includes('不证明'));
  assert.equal(view.records.find(row => row.kind === 'country').sourcePath, 'useWorldStore.countries[0]');
  assert.equal(view.records.find(row => row.kind === 'city').sourcePath, 'useWorldStore.countries[0].cities[0]');
  assert.equal(view.records.find(row => row.kind === 'faction').sourcePath, 'useWorldStore.countries[0].cities[0].factions[0]');
  assert.ok(Object.isFrozen(character.lifecycleObservation));
  assert.equal(source.characters[0].characterId, 'char_abcdefgh', 'inspection must not mutate caller data');
}
{
  const view = buildStructureContractView(input({
    characters: [{ characterId: 'char_abcdefgh', runtimeEntityId: 'char_ijklmnop', name: 'Mismatch', lifeStatus: 'alive' }],
    countries: [],
  }));
  const character = view.records.find(row => row.kind === 'character');
  assert.equal(view.status, 'CONFLICT');
  assert.equal(character.status, 'CONFLICT');
  assert.equal(character.identityEvidence.registeredIdentity.status, 'CONFLICT');
  assert.ok(character.diagnostics.some(row => row.code === 'CHARACTER_RUNTIME_ID_MISMATCH'));
}
{
  const view = buildStructureContractView(input({
    characters: [{ characterId: 'char_abcdefgh', runtimeEntityId: 'char_abcdefgh', name: 'Legacy hydration', lifeStatus: 'suspended', entityVersion: -2 }],
    countries: [],
  }));
  const character = view.records.find(row => row.kind === 'character');
  assert.equal(character.status, 'INCOMPLETE');
  assert.equal(character.lifecycleObservation.status, 'DEFERRED');
  assert.equal(character.lifecycleObservation.observedValue, null);
  assert.ok(character.diagnostics.some(row => row.code === 'CHARACTER_LIFECYCLE_STATE_INVALID'));
  assert.equal(character.entityVersionObservation.status, 'DEFERRED');
  assert.ok(character.diagnostics.some(row => row.code === 'CHARACTER_ENTITY_VERSION_INVALID'));
}
{
  const view = buildStructureContractView(input({
    characters: [{ characterId: 'char_abcdefgh', name: 'Old persisted record' }], countries: [],
  }));
  const character = view.records.find(row => row.kind === 'character');
  assert.equal(character.identityEvidence.registeredIdentity.sourceField, 'characterId');
  assert.equal(character.lifecycleObservation.status, 'DEFERRED');
  assert.equal(character.lifecycleObservation.observedValue, null);
  assert.equal(character.entityVersionObservation.status, 'DEFERRED');
}
{
  const result = collectStructureContractSnapshot({
    isTransactionBusy: () => false,
    getWorldVersion: () => 5,
    isHydrated: () => ({ characters: true, world: true, relationships: true, playerInventory: true, characterInventories: true, systemInventory: true }),
    readCharacters: () => [{ characterId: 'char_abcdefgh', runtimeEntityId: 'char_abcdefgh', sourcePath: 'ecs[0].character', name: 'Deceased', lifeStatus: 'deceased', deceasedAtHours: 55, entityVersion: 3, equipment: {} }],
    readPlayerInventory: () => [], readCharacterInventories: () => ({}), readSystemInventory: () => [],
    readCountries: () => [{ id: 'country-x', sourcePath: 'world.countries[0]', name: 'X', cities: [{ id: 'city-x', sourcePath: 'world.countries[0].cities[0]', name: 'Y', factions: [] }] }],
    readRelationshipEdges: () => ({}),
    now: () => new Date('2026-12-12T00:00:00.000Z'),
  });
  const character = result.view.records.find(row => row.kind === 'character');
  assert.equal(character.sourcePath, 'ecs[0].character');
  assert.equal(character.lifecycleObservation.observedValue, 'deceased');
  assert.equal(character.entityVersionObservation.observedValue, 3);
  assert.equal(result.view.records.find(row => row.kind === 'country').sourcePath, 'world.countries[0]');
  assert.equal(result.metadata.itemOwnership.status, 'SUCCESS');
}
console.log('V20.58.6 Character runtime identity provenance and point-in-time lifecycle observations passed.');
