import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/territorialAuthorityRules.js');
const graph = require('../.test-build/domain/worldGraphRules.js');

const characterId = suffix => `char_v425_${suffix.padEnd(12, 'x').slice(0, 12)}`;
const faction = (id, name, extra = {}) => ({
  id, name, tier: 1, description: '', leader: '', members: [], assets: {}, diplomacy: [], ...extra,
});
const sourceWorld = [{
  id: 'country:v425:north',
  name: '北境共和国',
  description: '',
  factions: [
    faction('faction:v425:government', '北境公共政务机构', {
      ownerCharacterId: characterId('owner'),
      controllerCharacterId: characterId('controller'),
    }),
  ],
  cities: [{
    id: 'city:v425:harbor',
    name: '海湾市',
    description: '',
    population: 50_000,
    parentRegionId: 'country:v425:north',
    factions: [
      faction('faction:v425:city-office', '海湾市行政登记处'),
      faction('faction:v425:army', '北境防务组织'),
    ],
  }],
}];
const countryPolicy = {
  schemaVersion: 1,
  citizenshipIssuerFactionId: 'faction:v425:government',
  residencyIssuerFactionId: 'faction:v425:government',
  militaryRecruitmentAuthorityFactionId: 'faction:v425:government',
  militaryFactionIds: ['faction:v425:army'],
};
const configuredWorld = [{
  ...sourceWorld[0],
  territorialAuthority: countryPolicy,
  cities: [{
    ...sourceWorld[0].cities[0],
    territorialAuthority: {
      schemaVersion: 1,
      residencyIssuerFactionId: 'faction:v425:city-office',
    },
  }],
}];

const valid = rules.validateTerritorialAuthorityWorldGraph(configuredWorld);
assert.deepEqual(valid, { ok: true, errors: [], normalizedCountryCount: 1 });

assert.deepEqual(rules.resolveTerritorialAffiliationIssuer(configuredWorld, {
  territoryId: 'country:v425:north',
  territoryKind: 'country',
  affiliationKind: 'citizen',
}), {
  affiliationKind: 'citizen',
  territoryId: 'country:v425:north',
  territoryKind: 'country',
  issuerFactionId: 'faction:v425:government',
});
assert.equal(rules.resolveTerritorialAffiliationIssuer(configuredWorld, {
  territoryId: 'country:v425:north',
  territoryKind: 'country',
  affiliationKind: 'resident',
}).issuerFactionId, 'faction:v425:government');
assert.equal(rules.resolveTerritorialAffiliationIssuer(configuredWorld, {
  territoryId: 'city:v425:harbor',
  territoryKind: 'city',
  affiliationKind: 'resident',
}).issuerFactionId, 'faction:v425:city-office',
'city residency uses only its explicitly configured local registrar, not an implicit country fallback');

assert.deepEqual(rules.resolveTerritorialAffiliationIssuer(configuredWorld, {
  territoryId: 'country:v425:north',
  territoryKind: 'country',
  affiliationKind: 'military',
  militaryFactionId: 'faction:v425:army',
}), {
  affiliationKind: 'military',
  territoryId: 'country:v425:north',
  territoryKind: 'country',
  issuerFactionId: 'faction:v425:government',
  militaryFactionId: 'faction:v425:army',
});
assert.throws(() => rules.resolveTerritorialAffiliationIssuer(configuredWorld, {
  territoryId: 'country:v425:north',
  territoryKind: 'country',
  affiliationKind: 'military',
  militaryFactionId: 'faction:v425:city-office',
}), /MILITARY_FACTION_NOT_AUTHORIZED/);
assert.throws(() => rules.resolveTerritorialAffiliationIssuer(configuredWorld, {
  territoryId: 'city:v425:harbor',
  territoryKind: 'city',
  affiliationKind: 'citizen',
}), /AFFILIATION_REQUIRES_ROOT_JURISDICTION/);
assert.throws(() => rules.resolveTerritorialAffiliationIssuer(configuredWorld, {
  territoryId: 'city:v425:harbor',
  territoryKind: 'city',
  affiliationKind: 'military',
  militaryFactionId: 'faction:v425:army',
}), /AFFILIATION_REQUIRES_ROOT_JURISDICTION/);

// Legacy worlds with no policy remain valid, but no grant issuer is inferred
// from the first faction, legacy leader name, owner, members[] or Location.
assert.equal(rules.validateTerritorialAuthorityWorldGraph(sourceWorld).ok, true);
assert.throws(() => rules.resolveTerritorialAffiliationIssuer(sourceWorld, {
  territoryId: 'country:v425:north',
  territoryKind: 'country',
  affiliationKind: 'citizen',
}), /CITIZEN_NOT_CONFIGURED/);
assert.throws(() => rules.resolveTerritorialAffiliationIssuer(sourceWorld, {
  territoryId: 'city:v425:harbor',
  territoryKind: 'city',
  affiliationKind: 'resident',
}), /RESIDENT_NOT_CONFIGURED/);

const emptyCountryPolicy = [{ ...sourceWorld[0], territorialAuthority: { schemaVersion: 1 } }];
assert.ok(rules.validateTerritorialAuthorityWorldGraph(emptyCountryPolicy).errors
  .includes('TERRITORIAL_AUTHORITY_COUNTRY_POLICY_HAS_NO_ISSUER'));
const emptyCityPolicy = [{
  ...sourceWorld[0],
  cities: [{ ...sourceWorld[0].cities[0], territorialAuthority: { schemaVersion: 1 } }],
}];
assert.ok(rules.validateTerritorialAuthorityWorldGraph(emptyCityPolicy).errors
  .includes('TERRITORIAL_AUTHORITY_CITY_POLICY_HAS_NO_RESIDENCY_ISSUER'));

const malformedPolicies = [
  [{ ...sourceWorld[0], territorialAuthority: { schemaVersion: 2, citizenshipIssuerFactionId: 'faction:v425:government' } }],
  [{ ...sourceWorld[0], territorialAuthority: { schemaVersion: 1, unexpected: true, citizenshipIssuerFactionId: 'faction:v425:government' } }],
  [{ ...sourceWorld[0], territorialAuthority: { schemaVersion: 1, citizenshipIssuerFactionId: 'faction:v425:missing' } }],
  [{ ...sourceWorld[0], territorialAuthority: {
    schemaVersion: 1,
    militaryRecruitmentAuthorityFactionId: 'faction:v425:government',
  } }],
  [{ ...sourceWorld[0], territorialAuthority: {
    schemaVersion: 1,
    militaryFactionIds: ['faction:v425:army'],
  } }],
  [{ ...sourceWorld[0], territorialAuthority: {
    schemaVersion: 1,
    militaryRecruitmentAuthorityFactionId: 'faction:v425:government',
    militaryFactionIds: ['faction:v425:army', 'faction:v425:army'],
  } }],
];
for (const world of malformedPolicies) {
  assert.equal(rules.validateTerritorialAuthorityWorldGraph(world).ok, false);
}
assert.equal(rules.validateTerritorialAuthorityWorldGraph([
  { ...sourceWorld[0], territorialAuthority: { schemaVersion: 1, citizenshipIssuerFactionId: 'faction:v425:government' } },
  { ...sourceWorld[0], id: 'country:v425:other', territorialAuthority: { schemaVersion: 1, citizenshipIssuerFactionId: 'faction:v425:government' } },
]).ok, false, 'invalid or duplicated world graph identities prevent authority configuration validation');

// A configured issuer must be a real Faction in the same root jurisdiction.
// It cannot be a faction in another Country or a free-text faction name.
const secondCountry = {
  id: 'country:v425:south',
  name: '南境共和国',
  description: '',
  factions: [faction('faction:v425:south-government', '南境政务机构')],
  cities: [],
};
const wrongJurisdiction = [
  { ...sourceWorld[0], territorialAuthority: {
    schemaVersion: 1, citizenshipIssuerFactionId: 'faction:v425:south-government',
  } },
  secondCountry,
];
assert.ok(rules.validateTerritorialAuthorityWorldGraph(wrongJurisdiction).errors
  .includes('TERRITORIAL_AUTHORITY_CITIZENSHIP_ISSUER_FACTION_NOT_IN_JURISDICTION'));

// Only the configured faction's unique stable Controller may execute A-layer
// registry operations. Ownership and legacy display-name leadership do not grant it.
const issuer = configuredWorld[0].factions[0];
assert.doesNotThrow(() => rules.assertTerritorialAuthorityController(issuer, characterId('controller')));
assert.throws(() => rules.assertTerritorialAuthorityController(issuer, characterId('owner')),
  /ACTOR_UNAUTHORIZED/);
assert.throws(() => rules.assertTerritorialAuthorityController(issuer, characterId('outsider')),
  /ACTOR_UNAUTHORIZED/);
assert.throws(() => rules.assertTerritorialAuthorityController({
  ...issuer,
  controllerCharacterId: characterId('controller'),
  roleAssignments: [{
    characterId: characterId('other-controller'),
    characterName: '另一个掌控人',
    roleKind: 'controller',
    title: '掌控人',
  }],
}, characterId('controller')), /CONTROLLER_AMBIGUOUS/);
assert.throws(() => rules.assertTerritorialAuthorityController({
  ...issuer,
  controllerCharacterId: undefined,
  roleAssignments: [],
  leader: '仅有姓名的旧领袖',
}, characterId('controller')), /CONTROLLER_REQUIRED/);
assert.throws(() => rules.assertTerritorialAuthorityController(issuer, 'not-a-character-id'),
  /ACTOR_CHARACTER_ID_INVALID/);
assert.throws(() => rules.resolveTerritorialAffiliationIssuer(configuredWorld, {
  territoryId: 'country:v425:north',
  territoryKind: 'planet',
  affiliationKind: 'citizen',
}), /RESOLUTION_INPUT_INVALID/);
assert.throws(() => rules.resolveTerritorialAffiliationIssuer(configuredWorld, {
  territoryId: 'country:v425:north',
  territoryKind: 'country',
  affiliationKind: 'citizen',
  militaryFactionId: '',
}), /MILITARY_FACTION_ID_INVALID/);

console.log('V425 explicit territorial issuer policy, jurisdiction scope and stable Controller authorization — PASS');
