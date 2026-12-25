import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import Module from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const commands = require('../.test-build/domain/gameCommand.js');
const originalLoad = Module._load;

const governmentId = 'faction:v442:government';
const governmentActor = 'char_v442_government_controller';
const nonController = 'char_v442_unprivileged_actor';
const actorIds = [governmentActor, nonController];
const faction = {
  id: governmentId,
  name: '北境共和国政府',
  tier: 2,
  description: '',
  leader: '',
  members: [],
  memberCharacterIds: [],
  roleAssignments: [],
  controllerCharacterId: governmentActor,
  assets: {},
  diplomacy: [],
  organizationType: 'government',
};
let countries = [{
  id: 'country:v442:north',
  name: '北境共和国',
  description: '',
  factions: [faction],
  territorialGovernance: {
    schemaVersion: 1,
    governingFactionId: governmentId,
    establishedAtWorldHours: 1,
    establishedByCharacterId: governmentActor,
    sourceEventId: 'evt:v442:charter',
  },
  cities: [{
    id: 'city:v442:harbor',
    name: '海湾市',
    description: '',
    population: 50,
    factions: [],
  }],
}];
let worldVersion = 0;
let gameTimeInHours = 100;
const characters = actorIds.map(characterId => ({ characterId, name: characterId, lifeStatus: 'alive' }));
const receipts = new Map();
const attempts = [];

const useWorldStore = { getState: () => ({
  countries,
  async _internal_setCountries(next) {
    countries = next;
    worldVersion += 1;
  },
}) };
const useCharacterStore = { getState: () => ({ getAllCharacters: () => characters }) };
const useGameStore = { getState: () => ({ worldVersion, gameTimeInHours }) };
const executeAuthoritativeMutation = async input => {
  assert.equal(commands.isGameCommandType(input.commandType), true, `unregistered command ${input.commandType}`);
  const prior = receipts.get(input.commandId);
  if (prior) return structuredClone(prior);
  if (input.expectedWorldVersion !== worldVersion) throw new Error('MOCK_WORLD_VERSION_CONFLICT');
  const beforeCountries = structuredClone(countries);
  const beforeVersion = worldVersion;
  try {
    const result = await input.mutate();
    const stored = structuredClone(result);
    receipts.set(input.commandId, stored);
    attempts.push({ commandType: input.commandType, commandId: input.commandId, eventId: input.eventId, status: 'committed' });
    return structuredClone(stored);
  } catch (error) {
    countries = beforeCountries;
    worldVersion = beforeVersion;
    attempts.push({ commandType: input.commandType, commandId: input.commandId, eventId: input.eventId, status: 'rolled_back', error: String(error) });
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
  const source = readFileSync(new URL('../services/territoryPopulationService.ts', import.meta.url), 'utf8');
  const javascript = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const filename = path.resolve(new URL('../.test-build/services/territoryPopulationService.js', import.meta.url).pathname);
  const serviceModule = new Module(filename);
  serviceModule.filename = filename;
  serviceModule.paths = Module._nodeModulePaths(path.dirname(filename));
  serviceModule._compile(javascript, filename);
  const service = serviceModule.exports;

  for (const commandType of [
    'territory.population.initialize',
    'territory.population.census-adjust',
    'territory.population.profile-update',
  ]) assert.equal(commands.isGameCommandType(commandType), true);

  await assert.rejects(service.initializeTerritoryPopulation({
    territoryId: 'country:v442:north',
    territoryKind: 'country',
    actorCharacterId: governmentActor,
    requestId: 'request:v442:country-missing-total',
  }), /TERRITORY_POPULATION_INITIAL_COUNT_REQUIRED/);

  await assert.rejects(service.initializeTerritoryPopulation({
    territoryId: 'country:v442:north',
    territoryKind: 'country',
    actorCharacterId: nonController,
    requestId: 'request:v442:country-outsider',
    totalPopulationCount: 100,
  }), /TERRITORIAL_AUTHORITY_ACTOR_UNAUTHORIZED/);

  const initializedCountry = await service.initializeTerritoryPopulation({
    territoryId: 'country:v442:north',
    territoryKind: 'country',
    actorCharacterId: governmentActor,
    requestId: 'request:v442:country-init',
    totalPopulationCount: 100,
    expectedWorldVersion: 0,
  });
  assert.equal(initializedCountry.totalPopulationCount, 100);
  assert.equal(initializedCountry.unassessedAgeCount, 100);
  assert.equal(initializedCountry.unassessedCharmCount, 100);
  assert.equal(countries[0].territoryPopulation.revision, 1);
  assert.equal(Object.prototype.hasOwnProperty.call(countries[0], 'population'), false,
    'Country has no legacy scalar population field; no synthetic field may be added');

  const initReplay = await service.initializeTerritoryPopulation({
    territoryId: 'country:v442:north',
    territoryKind: 'country',
    actorCharacterId: governmentActor,
    requestId: 'request:v442:country-init',
    totalPopulationCount: 100,
    expectedWorldVersion: 0,
  });
  assert.deepEqual(initReplay, initializedCountry);
  assert.equal(attempts.filter(row => row.commandId === 'cmd:territory-population:initialize:request:v442:country-init').length, 1);

  const profileOnly = await service.updateTerritoryPopulationProfiles({
    territoryId: 'country:v442:north',
    territoryKind: 'country',
    actorCharacterId: governmentActor,
    requestId: 'request:v442:profile-update',
    reason: '经登记的人口年龄画像普查。',
    expectedWorldVersion: worldVersion,
    patch: {
      ageInDaysDistribution: { '7200': 60 },
      unassessedAgeCount: 40,
    },
  });
  assert.equal(profileOnly.totalPopulationCount, 100,
    'a profile-only update cannot change the population total');
  assert.deepEqual(profileOnly.ageInDaysDistribution, { '7200': 60 });
  assert.equal(profileOnly.unassessedAgeCount, 40);

  const maliciousProfile = await service.updateTerritoryPopulationProfiles({
    territoryId: 'country:v442:north',
    territoryKind: 'country',
    actorCharacterId: governmentActor,
    requestId: 'request:v442:profile-count-override',
    reason: '再次校验年龄画像。',
    patch: {
      totalPopulationCount: 999,
      ageInDaysDistribution: { '3600': 20 },
      unassessedAgeCount: 80,
    },
  });
  assert.equal(maliciousProfile.totalPopulationCount, 100,
    'runtime callers cannot smuggle a totalPopulationCount into the profile-only command');

  const censusPatch = {
    totalPopulationCount: 101,
    genderDistribution: { 男性: 0, 女性: 0, 未知: 101 },
    ageInDaysDistribution: { '3600': 20 },
    unassessedAgeCount: 81,
    charmValueDistribution: { '50': 10 },
    unassessedCharmCount: 91,
    cultivationTierDistribution: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [String(i), i === 0 ? 91 : i === 3 ? 10 : 0])),
    spiritTierDistribution: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [String(i), i === 0 ? 91 : i === 2 ? 10 : 0])),
    combatStatDistribution: Object.fromEntries(Object.keys(profileOnly.combatStatDistribution).map(key => [
      key,
      { ...profileOnly.combatStatDistribution[key], '0:0': 101 },
    ])),
    aptitudeTierDistribution: Object.fromEntries(Object.keys(profileOnly.aptitudeTierDistribution).map(key => [
      key,
      { ...profileOnly.aptitudeTierDistribution[key], '0': 101 },
    ])),
    skillProfileDistribution: [],
    unassessedSkillProfileCount: 101,
  };
  const census = await service.recordTerritoryPopulationCensus({
    territoryId: 'country:v442:north',
    territoryKind: 'country',
    actorCharacterId: governmentActor,
    requestId: 'request:v442:census-increase',
    reason: '经核验的年度人口普查与新增人口入册。',
    expectedWorldVersion: worldVersion,
    patch: censusPatch,
  });
  assert.equal(census.totalPopulationCount, 101);
  assert.equal(census.transitions.at(-1).transitionType, 'census-adjustment');
  assert.equal(census.sourceEventId, attempts.at(-1).eventId);

  await assert.rejects(service.recordTerritoryPopulationCensus({
    territoryId: 'country:v442:north',
    territoryKind: 'country',
    actorCharacterId: governmentActor,
    requestId: 'request:v442:incomplete-census',
    reason: '不完整人口统计。',
    patch: { totalPopulationCount: 102 },
  }), /TERRITORY_POPULATION_PATCH_INVALID|TERRITORY_POPULATION_CENSUS_TOTAL_REQUIRED/);

  const initializedCity = await service.initializeTerritoryPopulation({
    territoryId: 'city:v442:harbor',
    territoryKind: 'city',
    actorCharacterId: governmentActor,
    requestId: 'request:v442:city-init',
  });
  assert.equal(initializedCity.totalPopulationCount, 50);
  assert.equal(countries[0].cities[0].population, 50);

  const cityProfile = await service.updateTerritoryPopulationProfiles({
    territoryId: 'city:v442:harbor',
    territoryKind: 'city',
    actorCharacterId: governmentActor,
    requestId: 'request:v442:city-profile',
    reason: '海湾市居民画像补录。',
    patch: {
      charmValueDistribution: { '30': 20, '40': 10 },
      unassessedCharmCount: 20,
    },
  });
  assert.equal(cityProfile.totalPopulationCount, 50);
  assert.deepEqual(cityProfile.charmValueDistribution, { '30': 20, '40': 10 });

  const cityCensusPatch = {
    totalPopulationCount: 49,
    genderDistribution: { 男性: 0, 女性: 0, 未知: 49 },
    ageInDaysDistribution: {},
    unassessedAgeCount: 49,
    charmValueDistribution: { '30': 20, '40': 10 },
    unassessedCharmCount: 19,
    cultivationTierDistribution: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [String(i), i === 0 ? 49 : 0])),
    spiritTierDistribution: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [String(i), i === 0 ? 49 : 0])),
    combatStatDistribution: Object.fromEntries(Object.keys(cityProfile.combatStatDistribution).map(key => [
      key, { ...cityProfile.combatStatDistribution[key], '0:0': 49 },
    ])),
    aptitudeTierDistribution: Object.fromEntries(Object.keys(cityProfile.aptitudeTierDistribution).map(key => [
      key, { ...cityProfile.aptitudeTierDistribution[key], '0': 49 },
    ])),
    skillProfileDistribution: [],
    unassessedSkillProfileCount: 49,
  };
  const cityCensus = await service.recordTerritoryPopulationCensus({
    territoryId: 'city:v442:harbor',
    territoryKind: 'city',
    actorCharacterId: governmentActor,
    requestId: 'request:v442:city-census',
    reason: '经核验的海湾市迁出人口普查。',
    expectedWorldVersion: worldVersion,
    patch: cityCensusPatch,
  });
  assert.equal(cityCensus.totalPopulationCount, 49);
  assert.equal(countries[0].cities[0].population, 49,
    'City scalar population and the authoritative TerritoryPopulation count update together');
  assert.equal(cityCensus.transitions.at(-1).transitionType, 'census-adjustment');

  await assert.rejects(service.updateTerritoryPopulationProfiles({
    territoryId: 'city:v442:harbor',
    territoryKind: 'city',
    actorCharacterId: nonController,
    requestId: 'request:v442:unauthorized-profile',
    reason: '未授权的城市画像修改。',
    patch: { unassessedAgeCount: 49 },
  }), /TERRITORIAL_AUTHORITY_ACTOR_UNAUTHORIZED/);

  const populationServiceSource = readFileSync(new URL('../services/territoryPopulationService.ts', import.meta.url), 'utf8');
  assert.ok(populationServiceSource.includes('export interface TerritoryPopulationCensusInput'));
  assert.ok(populationServiceSource.includes('export interface TerritoryPopulationProfileUpdateInput'));
  assert.ok(populationServiceSource.includes('TERRITORY_POPULATION_CENSUS_TOTAL_REQUIRED'));
  assert.ok(populationServiceSource.includes('TERRITORY_POPULATION_COMMIT_READBACK_MISMATCH'));
  const panelSource = readFileSync(new URL('../components/TerritorialGovernancePanel.tsx', import.meta.url), 'utf8');
  const factionScreenSource = readFileSync(new URL('../components/FactionScreen.tsx', import.meta.url), 'utf8');
  assert.ok(panelSource.includes('建立人口普查基线'));
  assert.ok(panelSource.includes('从现有 City.population 建立人口画像'));
  assert.ok(panelSource.includes('initializeTerritoryPopulation'));
  assert.ok(factionScreenSource.includes('<TerritorialGovernancePanel'));

  console.log('V442 authoritative Country/City population initialization, Controller authorization, profile-only count immutability, census replacement, idempotency, City scalar readback and governance UI — PASS');
} finally {
  Module._load = originalLoad;
}
