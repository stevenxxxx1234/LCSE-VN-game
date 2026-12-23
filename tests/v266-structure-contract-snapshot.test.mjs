import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { collectStructureContractSnapshot } = require('../.test-build/domain/structureContractSnapshot.js');

const item = (id, name = id) => ({ id, name });
function readers(overrides = {}) {
  let version = 7;
  let busy = false;
  const base = {
    isTransactionBusy: () => busy,
    getWorldVersion: () => version,
    isHydrated: () => ({ characters: true, world: true, relationships: true, playerInventory: true, characterInventories: true, systemInventory: true }),
    readCharacters: () => [{ characterId: 'char_abcdefgh', name: '主角', equipment: {}, location: { countryName: '甲国', cityName: '甲城' } }],
    readPlayerInventory: () => [item('bag-item')],
    readCharacterInventories: () => ({ 'char_abcdefgh': [item('npc-item')] }),
    readSystemInventory: () => [item('system-item')],
    readCountries: () => [{ id: 'country-1', name: '甲国', cities: [{ id: 'city-1', name: '甲城', factions: [] }] }],
    readRelationshipEdges: () => ({}),
    now: () => new Date('2026-12-12T00:00:00.000Z'),
  };
  return {
    ...base,
    ...overrides,
    setBusy(value) { busy = value; },
    setVersion(value) { version = value; },
  };
}

{
  const source = readers();
  const result = collectStructureContractSnapshot(source);
  assert.equal(result.status, 'INCOMPLETE'); // Existing Character.location has no persisted LocationId.
  assert.equal(result.metadata.consistency, 'CONSISTENT');
  assert.equal(result.metadata.itemOwnership.status, 'SUCCESS');
  assert.equal(result.view.counts.items, 3);
  assert.equal(result.metadata.domains.equipment.status, 'SUCCESS');
  assert.deepEqual(result.view.records.filter(row => row.kind === 'item').map(row => row.identityValue), ['bag-item', 'npc-item', 'system-item']);
  assert.deepEqual(result.view.records.filter(row => row.kind === 'item').map(row => row.sourcePath), ['playerInventory[0]', 'characterInventories["char_abcdefgh"][0]', 'systemInventory[0]']);
}
{
  const source = readers({ readSystemInventory: () => { throw new Error('system pool read failed'); } });
  const result = collectStructureContractSnapshot(source);
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.metadata.itemOwnership.status, 'FAILED');
  assert.equal(result.view.counts.items, 0);
}
{
  const source = readers({ isHydrated: () => ({ characters: true, world: true, relationships: true, playerInventory: true, characterInventories: false, systemInventory: true }) });
  const result = collectStructureContractSnapshot(source);
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.metadata.itemOwnership.status, 'BLOCKED');
}
{
  let reads = 0;
  const source = readers({ readCharacters: () => { reads++; return []; }, readPlayerInventory: () => { reads++; return []; } }); source.setBusy(true);
  const result = collectStructureContractSnapshot(source);
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.metadata.transactionState, 'BUSY');
  assert.equal(result.metadata.itemOwnership.status, 'BLOCKED');
  assert.equal(reads, 0, 'busy transaction must prevent every domain read');
}
{
  let calls = 0;
  const source = readers({ getWorldVersion: () => (++calls === 1 ? 7 : 8) });
  const result = collectStructureContractSnapshot(source);
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.metadata.consistency, 'INCOMPLETE');
}

{
  let calls = 0;
  const source = readers({
    getWorldVersion: () => (++calls === 1 ? 7 : 8),
    readPlayerInventory: () => [item('unstable-duplicate')],
    readCharacterInventories: () => ({ 'char_abcdefgh': [item('unstable-duplicate')] }),
  });
  const result = collectStructureContractSnapshot(source);
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.view.status, 'CONFLICT');
}
{
  const source = readers({
    readPlayerInventory: () => [item('shared')],
    readCharacterInventories: () => ({ 'char_abcdefgh': [item('shared')] }),
  });
  const result = collectStructureContractSnapshot(source);
  assert.equal(result.status, 'CONFLICT');
  assert.equal(result.metadata.itemOwnership.status, 'FAILED');
  assert.ok(result.view.diagnostics.some(row => row.code === 'ITEM_OWNERSHIP_CONFLICT'));
  const shared = result.view.records.filter(row => row.kind === 'item' && row.identityValue === 'shared');
  assert.equal(shared.length, 2);
  assert.deepEqual(shared.map(row => row.sourcePath), ['playerInventory[0]', 'characterInventories["char_abcdefgh"][0]']);
}

{
  const source = readers({ readCharacters: () => [{ characterId: 'char_abcdefgh', name: '主角', equipment: { weapon: item('equipped-item') } }] });
  const result = collectStructureContractSnapshot(source);
  assert.equal(result.metadata.itemOwnership.status, 'SUCCESS');
  assert.equal(result.view.counts.items, 4);
  assert.ok(result.view.records.some(row => row.kind === 'item' && row.identityValue === 'equipped-item' && row.sourcePath === 'characters[0].equipment.weapon'));
}
{
  const source = readers({
    readCharacters: () => [{ characterId: 'char_abcdefgh', name: '主角', equipment: { weapon: item('bag-item') } }],
  });
  const result = collectStructureContractSnapshot(source);
  assert.equal(result.status, 'CONFLICT');
  assert.equal(result.metadata.itemOwnership.status, 'FAILED');
}
{
  const character = { characterId: 'char_abcdefgh', name: '主角', equipment: {}, location: { countryName: '甲国', cityName: '甲城' } };
  const source = readers({ readCharacters: () => [character] });
  collectStructureContractSnapshot(source);
  assert.deepEqual(character.equipment, {});
  assert.equal(character.characterId, 'char_abcdefgh');
}
console.log('V20.58.4 structure contract snapshot capture tests passed.');
