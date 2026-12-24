import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import Module from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const commandTypes = require('../.test-build/domain/gameCommand.js');
const authorityRules = require('../.test-build/domain/territorialAuthorityRules.js');
const originalLoad = Module._load;

const rootGovernmentId = 'faction:v437:north-government';
const rootOtherId = 'faction:v437:north-public-service';
const forceId = 'faction:v437:north-defence';
const cityRegistrarId = 'faction:v437:harbor-registrar';
const controllerId = 'char_v437_government_controller';
const nonControllerId = 'char_v437_non_controller';
const cityControllerId = 'char_v437_city_controller';
const otherRootControllerId = 'char_v437_other_root_controller';
const applicantId = 'char_v437_applicant';

const faction = (id, name, extra = {}) => ({
  id, name, tier: 2, description: '', leader: '', members: [], memberCharacterIds: [],
  roleAssignments: [], assets: {}, diplomacy: [], ...extra,
});
const buildWorld = () => [{
  id: 'country:v437:north',
  name: '北境共和国',
  description: '',
  factions: [
    faction(rootGovernmentId, '北境共和国政府', {
      organizationType: 'government',
      controllerCharacterId: controllerId,
      ownerCharacterId: nonControllerId,
    }),
    faction(rootOtherId, '北境公共服务机关', {
      organizationType: 'government',
      controllerCharacterId: otherRootControllerId,
    }),
  ],
  cities: [{
    id: 'city:v437:harbor',
    name: '海湾市',
    description: '',
    population: 50_000,
    parentRegionId: 'country:v437:north',
    factions: [
      faction(cityRegistrarId, '海湾市居民登记局', {
        organizationType: 'government',
        controllerCharacterId: cityControllerId,
      }),
      faction(forceId, '北境防务组织', { organizationType: 'association' }),
    ],
  }],
}];

let countries = buildWorld();
let worldVersion = 0;
let gameTimeInHours = 900;
let characters = [
  { characterId: controllerId, name: '政府掌控人', lifeStatus: 'alive', territorialAffiliations: [] },
  { characterId: nonControllerId, name: '政府所有者', lifeStatus: 'alive', territorialAffiliations: [] },
  { characterId: otherRootControllerId, name: '公共服务机关掌控人', lifeStatus: 'alive', territorialAffiliations: [] },
  { characterId: cityControllerId, name: '城市登记局掌控人', lifeStatus: 'alive', territorialAffiliations: [] },
  { characterId: applicantId, name: '居民申请者', lifeStatus: 'alive', territorialAffiliations: [] },
];
const commandReceipts = new Map();
const commandAttempts = [];

const useWorldStore = { getState: () => ({
  countries,
  async _internal_setCountries(next) {
    countries = next;
    worldVersion += 1;
  },
}) };
const useCharacterStore = { getState: () => ({
  getAllCharacters: () => characters,
}) };
const useGameStore = { getState: () => ({
  worldVersion,
  gameTimeInHours,
}) };

const executeAuthoritativeMutation = async input => {
  assert.equal(commandTypes.isGameCommandType(input.commandType), true,
    `unregistered command: ${input.commandType}`);
  const prior = commandReceipts.get(input.commandId);
  if (prior) return structuredClone(prior);
  const snapshot = structuredClone(countries);
  const versionSnapshot = worldVersion;
  try {
    await input.beforeExecute?.();
    const result = await input.mutate();
    const receipt = structuredClone(result);
    commandReceipts.set(input.commandId, receipt);
    commandAttempts.push({
      commandId: input.commandId,
      commandType: input.commandType,
      eventId: input.eventId,
      status: 'committed',
    });
    return structuredClone(receipt);
  } catch (error) {
    countries = snapshot;
    worldVersion = versionSnapshot;
    commandAttempts.push({
      commandId: input.commandId,
      commandType: input.commandType,
      eventId: input.eventId,
      status: 'rolled_back',
      error: String(error),
    });
    throw error;
  }
};

Module._load = function(request, parent, isMain) {
  if (request === '../stores/useWorldStore') return { useWorldStore };
  if (request === '../stores/useCharacterStore') return { useCharacterStore };
  if (request === '../stores/useGameStore') return { useGameStore };
  if (request === './authoritativeMutation') return { executeAuthoritativeMutation };
  return originalLoad.call(this, request, parent, isMain);
};

try {
  const servicePath = new URL('../services/territorialGovernanceService.ts', import.meta.url);
  const source = readFileSync(servicePath, 'utf8');
  const javascript = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const filename = path.resolve(new URL('../.test-build/services/territorialGovernanceService.js', import.meta.url).pathname);
  const serviceModule = new Module(filename);
  serviceModule.filename = filename;
  serviceModule.paths = Module._nodeModulePaths(path.dirname(filename));
  serviceModule._compile(javascript, filename);
  const service = serviceModule.exports;

  const commandNames = [
    'territory.governance.charter.establish',
    'territory.governance.authority.configure',
    'territory.governance.city.delegate',
    'territory.governance.city.revoke',
  ];
  for (const commandType of commandNames) {
    assert.equal(commandTypes.isGameCommandType(commandType), true);
  }

  const charter = await service.establishCountryTerritorialGovernanceCharter({
    countryId: 'country:v437:north',
    governingFactionId: rootGovernmentId,
    actorCharacterId: controllerId,
    requestId: 'request:v437:charter',
    expectedWorldVersion: 0,
  });
  assert.equal(charter.governingFactionId, rootGovernmentId);
  assert.equal(charter.establishedByCharacterId, controllerId);
  assert.equal(charter.establishedAtWorldHours, 900);
  assert.equal(charter.sourceEventId, commandAttempts.at(-1).eventId);
  assert.equal(countries[0].territorialGovernance.governingFactionId, rootGovernmentId);
  assert.equal(countries[0].territorialAuthority, undefined,
    'charter establishment does not silently turn on issuer permissions');

  const replayCharter = await service.establishCountryTerritorialGovernanceCharter({
    countryId: 'country:v437:north',
    governingFactionId: rootGovernmentId,
    actorCharacterId: controllerId,
    requestId: 'request:v437:charter',
  });
  assert.deepEqual(replayCharter, charter);
  assert.equal(commandAttempts.filter(row => row.commandId === 'cmd:territorial-governance:charter-establish:request:v437:charter').length, 1);

  await assert.rejects(service.establishCountryTerritorialGovernanceCharter({
    countryId: 'country:v437:north',
    governingFactionId: rootGovernmentId,
    actorCharacterId: nonControllerId,
    requestId: 'request:v437:wrong-controller',
  }), /TERRITORIAL_AUTHORITY_ACTOR_UNAUTHORIZED/);

  await assert.rejects(service.establishCountryTerritorialGovernanceCharter({
    countryId: 'country:v437:north',
    governingFactionId: cityRegistrarId,
    actorCharacterId: cityControllerId,
    requestId: 'request:v437:city-not-root',
  }), /TERRITORIAL_GOVERNANCE_GOVERNMENT_MUST_BE_ROOT_REGISTERED/);

  await assert.rejects(service.establishCountryTerritorialGovernanceCharter({
    countryId: 'country:v437:north',
    governingFactionId: rootOtherId,
    actorCharacterId: nonControllerId,
    requestId: 'request:v437:wrong-actor',
  }), /TERRITORIAL_AUTHORITY_ACTOR_UNAUTHORIZED/);

  const countryPolicy = await service.configureCountryTerritorialAuthority({
    countryId: 'country:v437:north',
    actorCharacterId: controllerId,
    requestId: 'request:v437:country-policy',
    selection: {
      citizenshipIssuerEnabled: true,
      residencyIssuerEnabled: true,
      militaryRecruitmentEnabled: true,
      militaryFactionIds: [forceId],
    },
  });
  assert.deepEqual(countryPolicy, {
    schemaVersion: 1,
    citizenshipIssuerFactionId: rootGovernmentId,
    residencyIssuerFactionId: rootGovernmentId,
    militaryRecruitmentAuthorityFactionId: rootGovernmentId,
    militaryFactionIds: [forceId],
  });
  assert.equal(authorityRules.resolveTerritorialAffiliationIssuer(countries, {
    territoryId: 'country:v437:north', territoryKind: 'country', affiliationKind: 'citizen',
  }).issuerFactionId, rootGovernmentId);
  assert.equal(authorityRules.resolveTerritorialAffiliationIssuer(countries, {
    territoryId: 'country:v437:north', territoryKind: 'country', affiliationKind: 'military',
    militaryFactionId: forceId,
  }).militaryFactionId, forceId);

  const cityPolicy = await service.delegateCityTerritorialResidencyRegistrar({
    countryId: 'country:v437:north',
    cityId: 'city:v437:harbor',
    registrarFactionId: cityRegistrarId,
    actorCharacterId: controllerId,
    requestId: 'request:v437:city-delegation',
  });
  assert.equal(cityPolicy.residencyIssuerFactionId, cityRegistrarId);
  assert.equal(cityPolicy.delegatedByFactionId, rootGovernmentId);
  assert.equal(cityPolicy.delegatedAtWorldHours, gameTimeInHours);
  assert.equal(cityPolicy.sourceEventId, commandAttempts.at(-1).eventId);
  assert.equal(authorityRules.resolveTerritorialAffiliationIssuer(countries, {
    territoryId: 'city:v437:harbor', territoryKind: 'city', affiliationKind: 'resident',
  }).issuerFactionId, cityRegistrarId);

  await assert.rejects(service.delegateCityTerritorialResidencyRegistrar({
    countryId: 'country:v437:north',
    cityId: 'city:v437:harbor',
    registrarFactionId: rootOtherId,
    actorCharacterId: controllerId,
    requestId: 'request:v437:wrong-city-registrar',
  }), /TERRITORIAL_GOVERNANCE_CITY_REGISTRAR_MUST_BE_REGISTERED_IN_CITY/);

  const activeResident = {
    schemaVersion: 1,
    affiliationId: 'territorial-affiliation:v437:active-city',
    territoryId: 'city:v437:harbor',
    territoryKind: 'city',
    territoryNameSnapshot: '海湾市',
    kind: 'resident',
    status: 'active',
    startedAtWorldHours: 850,
    sourceEventId: 'evt:v437:existing-resident',
  };
  characters = characters.map(row => row.characterId === applicantId
    ? { ...row, territorialAffiliations: [activeResident, {
      schemaVersion: 1,
      affiliationId: 'territorial-affiliation:v437:active-country-citizen',
      territoryId: 'country:v437:north',
      territoryKind: 'country',
      territoryNameSnapshot: '北境共和国',
      kind: 'citizen',
      status: 'active',
      startedAtWorldHours: 840,
      sourceEventId: 'evt:v437:existing-country-citizen',
    }] } : row);
  await assert.rejects(service.revokeCityTerritorialResidencyRegistrar({
    countryId: 'country:v437:north',
    cityId: 'city:v437:harbor',
    actorCharacterId: controllerId,
    requestId: 'request:v437:blocked-revocation',
  }), /CANNOT_REMOVE_ACTIVE_AFFILIATION_AUTHORITY/);
  await assert.rejects(service.configureCountryTerritorialAuthority({
    countryId: 'country:v437:north',
    actorCharacterId: controllerId,
    requestId: 'request:v437:blocked-country-issuer-removal',
    selection: {
      citizenshipIssuerEnabled: false,
      residencyIssuerEnabled: true,
      militaryRecruitmentEnabled: true,
      militaryFactionIds: [forceId],
    },
  }), /CANNOT_REMOVE_ACTIVE_AFFILIATION_AUTHORITY/,
  'an active root citizen cannot be left without its issuing authority');

  characters = characters.map(row => row.characterId === applicantId
    ? { ...row, territorialAffiliations: [] } : row);
  await service.revokeCityTerritorialResidencyRegistrar({
    countryId: 'country:v437:north',
    cityId: 'city:v437:harbor',
    actorCharacterId: controllerId,
    requestId: 'request:v437:city-revocation',
  });
  assert.equal(countries[0].cities[0].territorialAuthority, undefined);
  assert.equal(authorityRules.validateTerritorialAuthorityWorldGraph(countries).ok, true);

  await assert.rejects(service.configureCountryTerritorialAuthority({
    countryId: 'country:v437:north',
    actorCharacterId: nonControllerId,
    requestId: 'request:v437:wrong-configurer',
    selection: {
      citizenshipIssuerEnabled: true,
      residencyIssuerEnabled: true,
      militaryRecruitmentEnabled: false,
      militaryFactionIds: [],
    },
  }), /TERRITORIAL_AUTHORITY_ACTOR_UNAUTHORIZED/);

  await assert.rejects(service.configureCountryTerritorialAuthority({
    countryId: 'country:v437:north',
    actorCharacterId: controllerId,
    requestId: 'request:v437:duplicate-force-id',
    selection: {
      citizenshipIssuerEnabled: false,
      residencyIssuerEnabled: false,
      militaryRecruitmentEnabled: true,
      militaryFactionIds: [forceId, forceId],
    },
  }), /MILITARY_FORCE_SELECTION_INVALID/);

  const validation = authorityRules.validateTerritorialAuthorityWorldGraph([{
    ...countries[0],
    cities: [{
      ...countries[0].cities[0],
      territorialAuthority: {
        schemaVersion: 1,
        residencyIssuerFactionId: cityRegistrarId,
        delegatedByFactionId: rootOtherId,
        delegatedAtWorldHours: 700,
        sourceEventId: 'evt:v437:wrong-delegator',
      },
    }],
  }]);
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.includes('TERRITORIAL_AUTHORITY_CITY_DELEGATION_ISSUER_MISMATCH'));

  const legacyCityPolicy = authorityRules.validateTerritorialAuthorityWorldGraph([{
    ...countries[0],
    cities: [{
      ...countries[0].cities[0],
      territorialAuthority: { schemaVersion: 1, residencyIssuerFactionId: cityRegistrarId },
    }],
  }]);
  assert.equal(legacyCityPolicy.ok, true,
    'a pre-V437 city registrar policy without delegation provenance remains readable');

  const partialDelegation = authorityRules.validateTerritorialAuthorityWorldGraph([{
    ...countries[0],
    cities: [{
      ...countries[0].cities[0],
      territorialAuthority: {
        schemaVersion: 1,
        residencyIssuerFactionId: cityRegistrarId,
        delegatedByFactionId: rootGovernmentId,
      },
    }],
  }]);
  assert.equal(partialDelegation.ok, false,
    'new City delegation provenance must be complete, never partially inferred');

  const malformedCharter = authorityRules.validateTerritorialAuthorityWorldGraph([{
    ...countries[0],
    territorialGovernance: {
      ...charter,
      governingFactionId: cityRegistrarId,
    },
  }]);
  assert.equal(malformedCharter.ok, false);
  assert.ok(malformedCharter.errors.includes('TERRITORIAL_GOVERNANCE_CHARTER_GOVERNMENT_MUST_BE_ROOT_REGISTERED'));

  const panelSource = readFileSync(new URL('../components/TerritorialGovernancePanel.tsx', import.meta.url), 'utf8');
  const screenSource = readFileSync(new URL('../components/FactionScreen.tsx', import.meta.url), 'utf8');
  assert.ok(panelSource.includes('建立国家治理章程'));
  assert.ok(panelSource.includes('保存国家签发权限'));
  assert.ok(panelSource.includes('建立委托'));
  assert.ok(panelSource.includes('撤销委托'));
  assert.ok(panelSource.includes('旧版城市登记政策保持可读'));
  assert.ok(screenSource.includes('<TerritorialGovernancePanel'));
  assert.ok(screenSource.includes('!selectedFaction.cityId && selectedFaction.organizationType === \'government\''),
    'governance entry is available only for a directly registered root Government Faction');
  console.log('V437 Country governance charter, root government Controller authorization, scoped A issuers, City delegation provenance, active-identity safeguards and UI wiring — PASS');
} finally {
  Module._load = originalLoad;
}
