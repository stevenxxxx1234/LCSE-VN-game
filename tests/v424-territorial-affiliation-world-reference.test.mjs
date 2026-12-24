import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/territorialAffiliationRules.js');
const graphRules = require('../.test-build/domain/worldGraphRules.js');

const faction = (id, name) => ({
  id, name, tier: 1, description: '', leader: '', members: [], assets: {}, diplomacy: [],
});
const world = [{
  id: 'country:v424:north',
  name: '北境联合政区',
  description: '',
  factions: [faction('faction:v424:government', '北境公共政务机构')],
  cities: [{
    id: 'city:v424:harbor',
    name: '海湾城',
    description: '',
    population: 20_000,
    parentRegionId: 'country:v424:north',
    factions: [faction('faction:v424:armed-forces', '北境防务组织')],
  }],
}];
const normalized = graphRules.normalizeWorldGraphIds(world);
const country = normalized[0];
const city = country.cities[0];

const record = (overrides = {}) => rules.createTerritorialAffiliationRecord({
  affiliationId: 'territorial-affiliation:v424:001',
  territoryId: country.id,
  territoryKind: 'country',
  territoryNameSnapshot: '北境联合政区',
  kind: 'citizen',
  startedAtWorldHours: 5,
  sourceEventId: 'event:territorial-affiliation:v424:001',
  ...overrides,
});
const citizen = record();
const resident = record({
  affiliationId: 'territorial-affiliation:v424:002',
  territoryId: city.id,
  territoryKind: 'city',
  territoryNameSnapshot: '海湾城',
  kind: 'resident',
  sourceEventId: 'event:territorial-affiliation:v424:002',
});
const military = record({
  affiliationId: 'territorial-affiliation:v424:003',
  territoryId: city.id,
  territoryKind: 'city',
  territoryNameSnapshot: '海湾城',
  kind: 'military',
  militaryFactionId: 'faction:v424:armed-forces',
  sourceEventId: 'event:territorial-affiliation:v424:003',
});
const valid = rules.validateTerritorialAffiliationWorldReferences([citizen, resident, military], world);
assert.deepEqual(valid, {
  ok: true,
  errors: [],
  normalizedWorldCountryCount: 1,
  referencedTerritoryCount: 2,
});
assert.doesNotThrow(() => rules.assertTerritorialAffiliationWorldReferences([citizen, resident, military], world));

// Names are historical snapshots, not authority keys: renaming a region does not
// erase or detach a prior citizenship/residency record.
const renamedWorld = [{ ...world[0], name: '北境联邦新名称' }];
const afterRename = rules.validateTerritorialAffiliationWorldReferences([citizen], renamedWorld);
assert.equal(afterRename.ok, true);
assert.equal(citizen.territoryNameSnapshot, '北境联合政区');

// Citizenship is a root-jurisdiction identity in the current Country -> City
// graph. Residence can refer to either level.
const cityCitizen = record({
  affiliationId: 'territorial-affiliation:v424:city-citizen',
  territoryId: city.id,
  territoryKind: 'city',
  territoryNameSnapshot: '海湾城',
  sourceEventId: 'event:territorial-affiliation:v424:city-citizen',
});
assert.ok(rules.validateTerritorialAffiliationWorldReferences([cityCitizen], world).errors
  .some(x => x.startsWith('TERRITORIAL_AFFILIATION_CITIZENSHIP_REQUIRES_ROOT_JURISDICTION')));

// Stable ID exists but the declared entity kind is wrong: diagnose the mismatch
// separately from a genuinely missing region.
const wrongKind = {
  ...citizen,
  territoryKind: 'city',
};
assert.ok(rules.validateTerritorialAffiliationWorldReferences([wrongKind], world).errors
  .some(x => x.startsWith('TERRITORIAL_AFFILIATION_TERRITORY_KIND_MISMATCH')));

const missingTerritory = {
  ...citizen,
  territoryId: 'country:v424:missing',
};
assert.ok(rules.validateTerritorialAffiliationWorldReferences([missingTerritory], world).errors
  .some(x => x.startsWith('TERRITORIAL_AFFILIATION_TERRITORY_NOT_FOUND')));

const missingMilitaryFaction = {
  ...military,
  militaryFactionId: 'faction:v424:not-registered',
};
assert.ok(rules.validateTerritorialAffiliationWorldReferences([missingMilitaryFaction], world).errors
  .some(x => x.startsWith('TERRITORIAL_AFFILIATION_MILITARY_FACTION_NOT_FOUND')));

// A valid FactionId is resolved against the real Country/City/Faction graph,
// never against a name or a legacy members[] string.
const factionWithNameOnly = [{
  ...world[0],
  cities: [{
    ...world[0].cities[0],
    factions: [{ ...world[0].cities[0].factions[0], id: undefined }],
  }],
}];
assert.ok(rules.validateTerritorialAffiliationWorldReferences([military], factionWithNameOnly).errors
  .some(x => x.startsWith('TERRITORIAL_AFFILIATION_MILITARY_FACTION_NOT_FOUND')));

const missingCountryWorld = [{
  ...world[0],
  cities: [],
}];
const danglingAfterRegionRemoval = rules.validateTerritorialAffiliationWorldReferences([resident], missingCountryWorld);
assert.equal(danglingAfterRegionRemoval.ok, false);
assert.ok(danglingAfterRegionRemoval.errors.some(x => x.startsWith('TERRITORIAL_AFFILIATION_TERRITORY_NOT_FOUND')),
  'a deleted CityId becomes an explicit dangling reference instead of falling back to its historical name');

// IDs are typed by entity kind. If an old graph happens to reuse the same string
// for CountryId and CityId, a record's (territoryKind, territoryId) pair remains
// unambiguous, rather than whichever row happened to be visited last.
const crossKindCollisionWorld = [{
  id: 'region:v424:shared-id',
  name: '根地域',
  description: '',
  factions: [],
  cities: [{
    id: 'region:v424:shared-id',
    name: '下级地域',
    description: '',
    population: 1,
    factions: [],
    parentRegionId: 'region:v424:shared-id',
  }],
}];
const rootRecord = record({
  affiliationId: 'territorial-affiliation:v424:collision-root',
  territoryId: 'region:v424:shared-id',
  territoryKind: 'country',
  territoryNameSnapshot: '根地域',
  sourceEventId: 'event:territorial-affiliation:v424:collision-root',
});
const cityRecord = record({
  affiliationId: 'territorial-affiliation:v424:collision-city',
  territoryId: 'region:v424:shared-id',
  territoryKind: 'city',
  territoryNameSnapshot: '下级地域',
  kind: 'resident',
  sourceEventId: 'event:territorial-affiliation:v424:collision-city',
});
assert.equal(rules.validateTerritorialAffiliationWorldReferences([rootRecord, cityRecord], crossKindCollisionWorld).ok, true);

assert.equal(rules.validateTerritorialAffiliationWorldReferences([citizen], []).ok, false,
  'territorial identity references cannot be considered valid when the target world graph is empty');
assert.throws(() => rules.assertTerritorialAffiliationWorldReferences([citizen], []),
  /TERRITORIAL_AFFILIATION_WORLD_REFERENCE_INVALID/);
assert.ok(rules.validateTerritorialAffiliationWorldReferences([citizen], [
  { ...world[0], id: 'country:v424:duplicate' },
  { ...world[0], id: 'country:v424:duplicate' },
]).errors.includes('TERRITORIAL_AFFILIATION_WORLD_GRAPH_INVALID'));

console.log('V424 validates A-layer Country/City/Faction references against the live world graph — PASS');
