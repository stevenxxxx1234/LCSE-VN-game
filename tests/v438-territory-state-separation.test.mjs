import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const territory = require('../.test-build/domain/territoryStateRules.js');

const ownerId = 'faction:v438:legal-owner';
const controllerId = 'faction:v438:actual-controller';
const sovereignId = 'faction:v438:sovereign';
const occupyingId = 'faction:v438:occupying-force';
const claimantId = 'faction:v438:claimant';
const taxCollectorId = 'faction:v438:tax-office';
const governorFactionId = 'faction:v438:governor-office';
const influenceFactionId = 'faction:v438:influence-network';
const governorCharacterId = 'char_v438_local_governor';
const actorCharacterId = 'char_v438_authorized_actor';

const faction = id => ({
  id, name: id, tier: 2, description: '', leader: '', members: [],
  memberCharacterIds: [], roleAssignments: [], assets: {}, diplomacy: [],
});
const factionRows = [
  ownerId, controllerId, sovereignId, occupyingId, claimantId, taxCollectorId,
  governorFactionId, influenceFactionId,
].map(faction);
const factionIds = new Set(factionRows.map(row => row.id));
const characterIds = new Set([governorCharacterId, actorCharacterId]);
const initialCountry = territory.createInitialTerritoryState({
  territoryId: 'country:v438:north',
  territoryKind: 'country',
  actorCharacterId,
  occurredAtWorldHours: 50,
  sourceEventId: 'evt:v438:country-init',
});
const initialCity = territory.createInitialTerritoryState({
  territoryId: 'city:v438:harbor',
  territoryKind: 'city',
  actorCharacterId,
  occurredAtWorldHours: 50,
  sourceEventId: 'evt:v438:city-init',
});

assert.equal(initialCountry.legalOwnerFactionId, undefined);
assert.equal(initialCountry.controllerFactionId, undefined);
assert.equal(initialCountry.sovereignFactionId, undefined);
assert.deepEqual(initialCountry.occupation, { status: 'none' });
assert.equal(initialCountry.supplyReach.status, 'unassessed');
assert.equal(initialCountry.revision, 1);
assert.equal(territory.validateTerritoryState(initialCountry, {
  territoryId: 'country:v438:north',
  territoryKind: 'country',
  factionIds,
  characterIds,
}).ok, true);

const governedCountry = territory.applyTerritoryStatePatch({
  current: initialCountry,
  transitionType: 'composite',
  actorCharacterId,
  occurredAtWorldHours: 72,
  sourceEventId: 'evt:v438:country-governance-composite',
  factionIds,
  characterIds,
  patch: {
    legalOwnerFactionId: ownerId,
    controllerFactionId: controllerId,
    sovereignFactionId: sovereignId,
    occupation: {
      status: 'occupied',
      occupyingFactionId: occupyingId,
      occupiedAtWorldHours: 60,
      sourceEventId: 'evt:v438:occupation-started',
    },
    claims: [{
      claimId: 'claim:v438:north:1',
      claimantFactionId: claimantId,
      status: 'recognized',
      claimedAtWorldHours: 62,
      sourceEventId: 'evt:v438:claim-recognized',
      reason: '基于既有历史协议提出的领地宣称。',
      reviewedByCharacterId: actorCharacterId,
      reviewedAtWorldHours: 70,
      reviewSourceEventId: 'evt:v438:claim-review-recognized',
    }],
    taxPolicy: {
      schemaVersion: 1,
      taxRateBasisPoints: 750,
      collectionIntervalWorldHours: 24,
      collectorFactionId: taxCollectorId,
      effectiveAtWorldHours: 72,
      sourceEventId: 'evt:v438:tax-policy',
    },
    localGovernor: {
      characterId: governorCharacterId,
      appointedByFactionId: governorFactionId,
      appointedAtWorldHours: 71,
      sourceEventId: 'evt:v438:governor-appointment',
    },
    factionReach: [{
      factionId: influenceFactionId,
      influenceScorePoints: 420,
      assessedAtWorldHours: 72,
      sourceEventId: 'evt:v438:influence-assessment',
    }],
    administrativeCapacityPoints: 650,
    supplyReach: {
      status: 'assessed',
      coverageBasisPoints: 4_200,
      assessedAtWorldHours: 72,
      sourceEventId: 'evt:v438:supply-assessment',
    },
    governanceCost: {
      estimatedDailyMaintenanceCost: 250,
      estimateModelVersion: 1,
      estimatedAtWorldHours: 72,
      sourceEventId: 'evt:v438:governance-cost-estimate',
    },
  },
});

assert.equal(governedCountry.revision, 2);
assert.equal(governedCountry.legalOwnerFactionId, ownerId);
assert.equal(governedCountry.controllerFactionId, controllerId);
assert.equal(governedCountry.sovereignFactionId, sovereignId);
assert.equal(governedCountry.occupation.occupyingFactionId, occupyingId);
assert.equal(governedCountry.claims[0].claimantFactionId, claimantId);
assert.equal(governedCountry.taxPolicy.collectorFactionId, taxCollectorId);
assert.equal(governedCountry.localGovernor.appointedByFactionId, governorFactionId);
assert.equal(governedCountry.factionReach[0].factionId, influenceFactionId);
assert.equal(governedCountry.administrativeCapacityPoints, 650);
assert.equal(governedCountry.supplyReach.coverageBasisPoints, 4_200);
assert.equal(governedCountry.governanceCost.estimatedDailyMaintenanceCost, 250);
assert.deepEqual(governedCountry.transitions.map(row => [row.fromRevision, row.toRevision]), [[0, 1], [1, 2]]);
assert.deepEqual(governedCountry.transitions[1].changedFacets.sort(), [
  'administrative-capacity', 'claims', 'controller', 'faction-reach', 'governance-cost',
  'legal-owner', 'local-governor', 'occupation', 'sovereignty', 'supply-reach', 'tax-policy',
].sort());
assert.equal(territory.validateTerritoryState(governedCountry, {
  territoryId: 'country:v438:north',
  territoryKind: 'country',
  factionIds,
  characterIds,
}).ok, true);

// The three political identities deliberately use three different Factions;
// occupation, claims and influence also remain separate facts and do not mutate
// ownership, sovereignty or command/control as a side effect.
assert.notEqual(governedCountry.legalOwnerFactionId, governedCountry.controllerFactionId);
assert.notEqual(governedCountry.controllerFactionId, governedCountry.sovereignFactionId);
assert.notEqual(governedCountry.sovereignFactionId, governedCountry.occupation.occupyingFactionId);
assert.notEqual(governedCountry.claims[0].claimantFactionId, governedCountry.legalOwnerFactionId);
assert.notEqual(governedCountry.factionReach[0].factionId, governedCountry.controllerFactionId);

const world = [{
  id: 'country:v438:north',
  name: '北境共和国',
  description: '',
  territorialState: governedCountry,
  factions: factionRows.slice(0, 4),
  cities: [{
    id: 'city:v438:harbor',
    name: '海湾市',
    description: '',
    population: 10_000,
    parentRegionId: 'country:v438:north',
    territorialState: initialCity,
    factions: factionRows.slice(4),
  }],
}];
const worldValidation = territory.validateTerritoryStateWorldGraph({
  worldCountries: world,
  characterIds,
});
assert.equal(worldValidation.ok, true, worldValidation.errors.join(';'));
assert.equal(worldValidation.territoryStateCount, 2);
const snapshot = territory.getTerritoryStateSnapshot({
  worldCountries: world,
  territoryId: 'country:v438:north',
  territoryKind: 'country',
});
assert.deepEqual(snapshot, governedCountry);
snapshot.claims[0].reason = 'changed in caller snapshot';
assert.notEqual(world[0].territorialState.claims[0].reason, snapshot.claims[0].reason,
  'territory readback is a detached snapshot, not a mutable WorldStore reference');

const legacyWorld = [{
  id: 'country:v438:legacy',
  name: '旧版区域',
  description: '',
  factions: [faction('faction:v438:legacy')],
  cities: [],
}];
assert.deepEqual(territory.validateTerritoryStateWorldGraph({ worldCountries: legacyWorld }), {
  ok: true, errors: [], countryCount: 1, cityCount: 0, territoryStateCount: 0,
}, 'legacy Country/City saves are not silently assigned ownership, control or sovereignty');

const noOpPatch = () => territory.applyTerritoryStatePatch({
  current: governedCountry,
  transitionType: 'ownership',
  actorCharacterId,
  occurredAtWorldHours: 73,
  sourceEventId: 'evt:v438:no-op',
  factionIds,
  characterIds,
  patch: { legalOwnerFactionId: ownerId },
});
assert.throws(noOpPatch, /TERRITORY_STATE_PATCH_FIELDS_INVALID/,
  'a no-op state update must not create a fake territory transition');

assert.ok(territory.validateTerritoryState({
  ...governedCountry, controllerFactionId: 'faction:v438:missing-controller',
}, {
  territoryId: 'country:v438:north',
  territoryKind: 'country',
  factionIds,
}).errors.includes('TERRITORY_STATE_CONTROLLER_FACTION_NOT_FOUND'));

assert.ok(territory.validateTerritoryState({
  ...governedCountry,
  territoryKind: 'city',
}, {
  territoryId: 'country:v438:north',
  territoryKind: 'country',
  factionIds,
}).errors.includes('TERRITORY_STATE_TARGET_ID_OR_KIND_MISMATCH'));

assert.ok(territory.validateTerritoryState({
  ...governedCountry,
  occupation: {
    status: 'none',
    occupyingFactionId: occupyingId,
  },
}, {
  territoryId: 'country:v438:north',
  territoryKind: 'country',
  factionIds,
}).errors.includes('TERRITORY_STATE_UNOCCUPIED_HAS_OCCUPATION_FACTS'));

assert.ok(territory.validateTerritoryState({
  ...governedCountry,
  taxPolicy: { ...governedCountry.taxPolicy, taxRateBasisPoints: 10_001 },
}, {
  territoryId: 'country:v438:north',
  territoryKind: 'country',
  factionIds,
}).errors.includes('TERRITORY_STATE_TAX_RATE_INVALID'));

assert.ok(territory.validateTerritoryState({
  ...governedCountry,
  supplyReach: { status: 'assessed', coverageBasisPoints: 10_001, assessedAtWorldHours: 80, sourceEventId: 'evt:v438:bad-supply' },
}, {
  territoryId: 'country:v438:north',
  territoryKind: 'country',
  factionIds,
}).errors.includes('TERRITORY_STATE_SUPPLY_REACH_ASSESSMENT_INVALID'));

assert.ok(territory.validateTerritoryState({
  ...governedCountry,
  claims: [
    governedCountry.claims[0],
    { ...governedCountry.claims[0], claimId: 'claim:v438:north:2' },
  ],
}, {
  territoryId: 'country:v438:north',
  territoryKind: 'country',
  factionIds,
}).errors.includes('TERRITORY_STATE_MULTIPLE_ACTIVE_CLAIMS_BY_FACTION'));

assert.ok(territory.validateTerritoryState({
  ...governedCountry,
  claims: [{ ...governedCountry.claims[0], reason: '克鲁苏从此统治此地' }],
}, {
  territoryId: 'country:v438:north',
  territoryKind: 'country',
  factionIds,
}).errors.includes('TERRITORY_STATE_CLAIM_REASON_FORBIDDEN'));

assert.ok(territory.validateTerritoryState({
  ...governedCountry,
  transitions: governedCountry.transitions.map((row, index) => index === 1
    ? { ...row, fromRevision: 0 } : row),
}, {
  territoryId: 'country:v438:north',
  territoryKind: 'country',
  factionIds,
}).errors.includes('TERRITORY_STATE_TRANSITION_REVISION_SEQUENCE_INVALID'));

const unknownReferenceWorld = [{
  ...world[0],
  territorialState: { ...governedCountry, legalOwnerFactionId: 'faction:v438:not-present' },
}];
assert.equal(territory.validateTerritoryStateWorldGraph({
  worldCountries: unknownReferenceWorld,
  characterIds,
}).ok, false);

console.log('V438 TerritoryState, independent legal owner/controller/sovereignty/occupation/claims/influence, tax/governor/administration/supply/governance cost, transition history and legacy read compatibility — PASS');
