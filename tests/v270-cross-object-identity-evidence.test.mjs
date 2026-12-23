import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { buildStructureContractView } = require('../.test-build/domain/structureContractView.js');
const { collectStructureContractSnapshot } = require('../.test-build/domain/structureContractSnapshot.js');
const { normalizeWorldGraphIds } = require('../.test-build/domain/worldGraphRules.js');

function base(overrides = {}) {
  return {
    characters: [
      {
        characterId: 'char_abcdefgh', runtimeEntityId: 'char_abcdefgh', name: 'Alice',
        location: { countryName: 'North', cityName: 'Harbor' }, equipment: {},
        professions: [{ name: 'Guild clerk', employerName: 'Guild', employerFactionId: 'faction-main' }],
        affinities: [], relationships: [],
      },
      {
        characterId: 'char_ijklmnop', runtimeEntityId: 'char_ijklmnop', name: 'Bob',
        location: { countryName: 'North', cityName: 'Harbor' }, equipment: {},
        professions: [], affinities: [], relationships: [],
      },
    ],
    items: [
      { id: 'item-player', name: 'Player Item', sourcePath: 'playerInventory[0]', ownerKind: 'player-inventory' },
      { id: 'item-npc', name: 'NPC Item', sourcePath: 'characterInventories["char_abcdefgh"][0]', ownerKind: 'character-inventory', ownerCharacterId: 'char_abcdefgh' },
      { id: 'item-system', name: 'System Item', sourcePath: 'systemInventory[0]', ownerKind: 'system-pool' },
      { id: 'item-equip', name: 'Equipped Item', sourcePath: 'ecs[0].equipment.weapon', ownerKind: 'equipment', ownerCharacterId: 'char_ijklmnop' },
    ],
    itemOwnershipCheck: { ok: true },
    countries: [{ id: 'country-north', sourcePath: 'useWorldStore.countries[0]', name: 'North', cities: [{
      id: 'city-harbor', sourcePath: 'useWorldStore.countries[0].cities[0]', name: 'Harbor', factions: [
        {
          id: 'faction-main', sourcePath: 'world.countries[0].cities[0].factions[0]', name: 'Guild',
          leader: 'Alice', members: ['Alice', 'Bob'], memberCharacterIds: ['char_abcdefgh', 'char_ijklmnop'],
          leaderCharacterId: 'char_abcdefgh', ownerCharacterId: 'char_ijklmnop', controllerCharacterId: 'char_abcdefgh',
          roleAssignments: [
            { characterId: 'char_abcdefgh', characterName: 'Alice', roleKind: 'controller', title: 'Leader' },
            { characterId: 'char_ijklmnop', characterName: 'Bob', roleKind: 'owner', title: 'Owner' },
          ],
          diplomacy: [{ targetFactionId: 'faction-branch' }],
        },
        {
          id: 'faction-branch', sourcePath: 'world.countries[0].cities[0].factions[1]', name: 'Guild Branch',
          leader: 'Bob', members: ['Bob'], memberCharacterIds: ['char_ijklmnop'],
          leaderCharacterId: 'char_ijklmnop', controllerCharacterId: 'char_ijklmnop',
          headquartersFactionId: 'faction-main', roleAssignments: [], diplomacy: [],
        },
      ],
    }] }],
    relationshipEdges: [{ storeKey: 'Alice::Bob', id: 'Alice::Bob', a: 'Alice', b: 'Bob', aToB: 45, bToA: -20, tags: [], met: true }],
    ...overrides,
  };
}

{
  const source = base();
  const before = JSON.stringify(source);
  const view = buildStructureContractView(source);
  assert.equal(JSON.stringify(source), before, 'view construction must not mutate caller data');
  assert.ok(Object.isFrozen(view) && Object.isFrozen(view.records));

  const character = view.records.find(row => row.kind === 'character' && row.identityValue === 'char_abcdefgh');
  assert.equal(character.references.find(row => row.role === 'profession-employer-faction-0')?.identityValue, 'faction-main');
  assert.equal(character.references.find(row => row.role === 'profession-legacy-employer-name-0')?.identityValue, 'Guild');

  const faction = view.records.find(row => row.kind === 'faction' && row.identityValue === 'faction-main');
  assert.equal(faction.references.find(row => row.role === 'owner')?.identityValue, 'char_ijklmnop');
  assert.equal(faction.references.find(row => row.role === 'controller')?.identityValue, 'char_abcdefgh');
  assert.equal(faction.references.find(row => row.role === 'leader-character')?.identityValue, 'char_abcdefgh');
  assert.equal(faction.references.find(row => row.role === 'diplomacy-target-0')?.identityValue, 'faction-branch');
  assert.equal(faction.references.find(row => row.role === 'legacy-leader-display-name')?.identityValue, 'Alice');
  const branch = view.records.find(row => row.kind === 'faction' && row.identityValue === 'faction-branch');
  assert.equal(branch.references.find(row => row.role === 'headquarters-faction')?.identityValue, 'faction-main');
  assert.equal(branch.identityEvidence.instanceContinuity.status, 'DEFERRED');
  assert.ok(view.compatibilityAudit, 'existing Faction/relationship compatibility auditor must be reused');
  assert.ok(['VALID', 'INCOMPLETE'].includes(view.compatibilityAudit.status));

  const relationship = view.records.find(row => row.kind === 'relationship');
  assert.equal(relationship.identityValue, 'Alice::Bob');
  assert.deepEqual(relationship.relationshipDirectionObservation, {
    status: 'OBSERVED', endpointA: 'Alice', endpointB: 'Bob', aToB: 45, bToA: -20,
    reason: '原样保留 RelationEdge.aToB / bToA；数值始终相对于本条 edge 当前存储的 a/b 端点，不因排序或展示重映射而互换。',
  });
}

{
  const view = buildStructureContractView(base({
    characters: [{ characterId: 'char_abcdefgh', name: 'Alice', professions: [{ employerFactionId: 'faction-does-not-exist' }] }],
    countries: [{ id: 'country-1', name: 'North', cities: [{ id: 'city-1', name: 'Harbor', factions: [{
      id: 'faction-1', name: 'Guild', headquartersFactionId: 'missing-hq', diplomacy: [{ targetFactionId: 'missing-target' }],
    }] }] }],
    relationshipEdges: [], items: [], itemOwnershipCheck: { ok: true },
  }));
  assert.ok(view.diagnostics.some(row => row.code === 'CHARACTER_EMPLOYER_FACTION_REFERENCE_UNRESOLVED'));
  assert.ok(view.diagnostics.some(row => row.code === 'FACTION_HEADQUARTERS_REFERENCE_UNRESOLVED'));
  assert.ok(view.diagnostics.some(row => row.code === 'FACTION_TARGET_REFERENCE_UNRESOLVED'));
}

{
  // Identical display names are legal; name-pair Location references stay unresolved when ambiguous.
  const view = buildStructureContractView(base({
    characters: [{ characterId: 'char_abcdefgh', name: 'Alice', location: { countryName: 'North', cityName: 'Harbor' } }],
    countries: [
      { id: 'country-one', name: 'North', cities: [{ id: 'city-one', name: 'Harbor', factions: [] }] },
      { id: 'country-two', name: 'North', cities: [{ id: 'city-two', name: 'Harbor', factions: [] }] },
    ],
    items: [], itemOwnershipCheck: { ok: true }, relationshipEdges: [],
  }));
  assert.ok(!view.diagnostics.some(row => row.code === 'WORLD_ID_DUPLICATE'));
  const location = view.records.find(row => row.kind === 'location');
  assert.equal(location.identityValue, null, 'do not invent a LocationId');
  assert.equal(location.identityField, 'countryName/cityName (legacy compatibility; no LocationId)');
  assert.equal(location.status, 'INCOMPLETE');
  assert.equal(location.references.filter(row => row.role.startsWith('ambiguous-city-candidate-')).length, 2);
  assert.ok(view.diagnostics.some(row => row.code === 'LOCATION_REFERENCE_AMBIGUOUS'));
}

{
  // Keep raw direction attached to the stored endpoints even if sorted display identity differs.
  const view = buildStructureContractView(base({
    characters: [
      { characterId: 'char_abcdefgh', name: 'Zed', affinities: [], relationships: [] },
      { characterId: 'char_ijklmnop', name: 'Amy', affinities: [], relationships: [] },
    ],
    countries: [], items: [], itemOwnershipCheck: { ok: true },
    relationshipEdges: [{ storeKey: 'Amy::Zed', id: 'Amy::Zed', a: 'Zed', b: 'Amy', aToB: 12, bToA: -3 }],
  }));
  const edge = view.records.find(row => row.kind === 'relationship');
  assert.equal(edge.identityValue, 'Amy::Zed');
  assert.equal(edge.relationshipDirectionObservation.endpointA, 'Zed');
  assert.equal(edge.relationshipDirectionObservation.endpointB, 'Amy');
  assert.equal(edge.relationshipDirectionObservation.aToB, 12);
  assert.equal(edge.relationshipDirectionObservation.bToA, -3);
}

{
  const view = buildStructureContractView(base({
    relationshipEdges: [{ storeKey: 'Alice::Bob', id: 'Alice::Bob', a: 'Alice', b: 'Bob', aToB: 150, bToA: -20 }],
  }));
  const edge = view.records.find(row => row.kind === 'relationship');
  assert.equal(edge.relationshipDirectionObservation.status, 'CONFLICT');
  assert.equal(edge.relationshipDirectionObservation.aToB, 150, 'invalid raw evidence must be preserved, not clamped');
}

{
  const graph = normalizeWorldGraphIds([
    { name: 'Same Country', description: 'A', cities: [{ name: 'Same City', description: 'A', population: 1, factions: [{ name: 'Same Faction', tier: 1 }] }] },
    { name: 'Same Country', description: 'B', cities: [{ name: 'Same City', description: 'B', population: 2, factions: [{ name: 'Same Faction', tier: 2 }] }] },
  ]);
  assert.notEqual(graph[0].id, graph[1].id, 'same display names remain legal and receive distinct deterministic path IDs');
  assert.notEqual(graph[0].cities[0].id, graph[1].cities[0].id);
  assert.notEqual(graph[0].cities[0].factions[0].id, graph[1].cities[0].factions[0].id);
  assert.match(graph[0].id, /^legacy-country-[0-9a-f]{8}$/);
  const explicit = normalizeWorldGraphIds([{ id: 'provided-country-id', name: 'Explicit', description: '', cities: [] }]);
  assert.equal(explicit[0].id, 'provided-country-id', 'explicit ID is preserved');
  assert.throws(() => normalizeWorldGraphIds([
    { id: 'same-id', name: 'A', description: '', cities: [] },
    { id: 'same-id', name: 'B', description: '', cities: [] },
  ]), /重复的country ID/);
}

{
  const view = buildStructureContractView(base({
    relationshipEdges: [
      { storeKey: 'Alice::Bob', id: 'Alice::Bob', a: 'Alice', b: 'Bob', aToB: 1, bToA: 2, tags: [] },
      { storeKey: 'Alice::Bob-copy', id: 'Alice::Bob', a: 'Alice', b: 'Bob', aToB: 3, bToA: 4, tags: [] },
      { storeKey: 'Alice::Alice', id: 'Alice::Alice', a: 'Alice', b: 'Alice', aToB: 0, bToA: 0, tags: [] },
    ],
  }));
  assert.ok(view.compatibilityAudit.diagnostics.some(row => row.code === 'RELATIONSHIP_EDGE_DUPLICATE'));
  assert.ok(view.compatibilityAudit.diagnostics.some(row => row.code === 'RELATIONSHIP_SELF_EDGE'));
}

{
  const result = collectStructureContractSnapshot({
    isTransactionBusy: () => false,
    getWorldVersion: () => 5,
    isHydrated: () => ({ characters: true, world: true, relationships: true, playerInventory: true, characterInventories: true, systemInventory: true }),
    readCharacters: () => [{
      characterId: 'char_abcdefgh', runtimeEntityId: 'char_abcdefgh', sourcePath: 'ecs[0].character', name: 'Alice',
      equipment: { weapon: { id: 'item-equipped', name: 'Sword' } }, professions: [{ employerFactionId: 'faction-1', employerName: 'Guild' }],
      affinities: [], relationships: [],
    }],
    readPlayerInventory: () => [{ id: 'item-player', name: 'Potion' }],
    readCharacterInventories: () => ({ char_abcdefgh: [{ id: 'item-npc', name: 'Book' }] }),
    readSystemInventory: () => [{ id: 'item-system', name: 'Drop' }],
    readCountries: () => [{ id: 'country-1', name: 'North', cities: [{ id: 'city-1', name: 'Harbor', factions: [{ id: 'faction-1', name: 'Guild' }] }] }],
    readRelationshipEdges: () => ({ 'Alice::Bob': { id: 'Alice::Bob', a: 'Alice', b: 'Bob', aToB: 30, bToA: -5, tags: [], met: true } }),
    now: () => new Date('2026-12-13T00:00:00.000Z'),
  });
  assert.equal(result.metadata.itemOwnership.status, 'SUCCESS');
  const items = result.view.records.filter(row => row.kind === 'item');
  assert.equal(items.length, 4);
  assert.equal(items.find(row => row.identityValue === 'item-player').references.find(row => row.role === 'owner-container')?.identityValue, 'player-inventory');
  assert.equal(items.find(row => row.identityValue === 'item-npc').references.find(row => row.role === 'owner-character')?.identityValue, 'char_abcdefgh');
  assert.equal(items.find(row => row.identityValue === 'item-system').references.find(row => row.role === 'owner-container')?.identityValue, 'system-pool');
  assert.equal(items.find(row => row.identityValue === 'item-equipped').sourcePath, 'ecs[0].character.equipment.weapon');
  assert.equal(items.find(row => row.identityValue === 'item-equipped').references.find(row => row.role === 'owner-character')?.identityValue, 'char_abcdefgh');
}

console.log('V20.58.8 cross-object identity evidence tests passed.');
