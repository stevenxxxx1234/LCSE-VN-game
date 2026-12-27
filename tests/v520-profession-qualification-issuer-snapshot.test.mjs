import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const contract = require('../.test-build/services/turnSnapshotContract.js');
const registryRules = require('../.test-build/domain/professionQualificationIssuerRegistry.js');
const issuerId = 'faction:v520:snapshot';
const countries = [{
  id: 'country:v520:snapshot', name: 'Northland', description: '',
  factions: [{ id: issuerId, name: 'North Professional Institute', tier: 1, description: '', leader: '', members: [], roleAssignments: [], assets: { currency: 0 }, diplomacy: [] }],
  cities: [],
}];
const base = () => ({
  id: 'v520-issuer-snapshot', mode: 'story', createdAt: 1, status: 'pending',
  game: { gamePhase: 'PLAYING', storyHistory: [], gameTimeInHours: 10, startYear: 1, lastNpcUpdateInHours: 0, isStoryCruising: false },
  characters: { protagonistId: 'hero', ecsState: { hero: { id: 'hero', components: { character: { name: 'Hero' } } } } },
  inventory: { inventory: [] },
  world: { worldEvents: [], countries, cultivationSystemMap: {} },
  relations: { edges: {} }, journal: { goals: [], rumors: [], trackedGoalId: null },
  eroticStatus: { cards: {} },
  interaction: { interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' },
});
const legacy = base();
assert.equal(contract.validateTurnSnapshotShape(legacy), true,
  'legacy snapshots without issuer registry remain compatible');

const empty = base();
empty.world.professionQualificationIssuerRegistry = registryRules.createEmptyProfessionQualificationIssuerRegistryStateV1();
assert.equal(contract.validateTurnSnapshotShape(empty), true, 'new snapshots accept an empty issuer registry');

const registered = registryRules.appendProfessionQualificationIssuerRegistryEventV1(
  empty.world.professionQualificationIssuerRegistry,
  { action: 'register', issuerId, issuerKind: 'school', expectedRegistryRevision: 0,
    actorCharacterId: 'character:v520:admin', atWorldHours: 1, reason: 'Snapshot test issuer',
    requestId: 'req:v520:snapshot1' },
  countries,
);
const withIssuer = base();
withIssuer.world.professionQualificationIssuerRegistry = registered;
assert.equal(contract.validateTurnSnapshotShape(withIssuer), true,
  'snapshot validation resolves issuer identity against its own country/Faction graph');

const missingFaction = structuredClone(withIssuer);
missingFaction.world.countries = [];
assert.equal(contract.validateTurnSnapshotShape(missingFaction), false,
  'snapshot cannot restore an issuer registry whose stable FactionId is absent');

const nullRegistry = structuredClone(empty);
nullRegistry.world.professionQualificationIssuerRegistry = null;
assert.equal(contract.validateTurnSnapshotShape(nullRegistry), false,
  'null issuer registry is corruption, not a legacy omission');

console.log('PRE-09/V520-01 issuer registry TurnSnapshot persistence, legacy compatibility and Faction reference closure — PASS');
