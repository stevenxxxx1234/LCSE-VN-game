import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const population = require('../.test-build/domain/territoryPopulationRules.js');
const cohorts = require('../.test-build/domain/factionCohortRules.js');
const { SkillType } = require('../.test-build/types.js');
const skillTypeValues = Object.values(SkillType).filter(value =>
  typeof value !== 'string' || !Object.prototype.hasOwnProperty.call(SkillType, value));
assert.ok(skillTypeValues.length > 0);

const actor = 'char_v442_census_controller';
const factionId = 'faction:v442:north-government';
const attributeKeys = [
  'enlightenment', 'strength', 'agility', 'constitution',
  'goldControl', 'woodControl', 'waterControl', 'fireControl', 'earthControl', 'windControl', 'thunderControl',
];
const aptitudeKeys = [
  'cultivation', 'spirit', 'enlightenment', 'strength', 'agility', 'constitution', 'charm',
  'goldAffinity', 'woodAffinity', 'waterAffinity', 'fireAffinity', 'earthAffinity', 'windAffinity', 'thunderAffinity',
];
const combatDistribution = (unknown, assessed) => Object.fromEntries(attributeKeys.map(key => [
  key, { '0:0': unknown, '3:2': assessed },
]));
const aptitudeDistribution = (unknown, second, third) => Object.fromEntries(aptitudeKeys.map(key => [
  key, { '0': unknown, '2': second, '3': third, '1': 0, '4': 0, '5': 0 },
]));
const skills = [{
  id: 'skill:v442:operations',
  name: '行政运营',
  description: '行政运营与组织协调技能。',
  type: skillTypeValues[0],
  category: 'life_profession',
  subCategory: '经营与管理',
  tier: 3,
  subTier: 1,
  currentEP: 65,
  qualityTier: 3,
  proficiency: 45,
}];

const initial = population.createInitialTerritoryPopulationState({
  territoryId: 'country:v442:north',
  territoryKind: 'country',
  totalPopulationCount: 100,
  actorCharacterId: actor,
  occurredAtWorldHours: 10,
  sourceEventId: 'evt:v442:population-init',
});
assert.equal(initial.revision, 1);
assert.equal(initial.totalPopulationCount, 100);
assert.deepEqual(initial.genderDistribution, { 男性: 0, 女性: 0, 未知: 100 });
assert.equal(initial.unassessedAgeCount, 100);
assert.equal(initial.unassessedCharmCount, 100);
assert.equal(initial.unassessedSkillProfileCount, 100);
assert.equal(population.validateTerritoryPopulationState(initial, {
  territoryId: 'country:v442:north', territoryKind: 'country',
}).ok, true);

// One coherent census/profile import updates all independent demographic
// distributions while keeping the aggregate total exactly conserved.
const surveyed = population.applyTerritoryPopulationPatch({
  current: initial,
  transitionType: 'profile-update',
  actorCharacterId: actor,
  occurredAtWorldHours: 24,
  sourceEventId: 'evt:v442:population-survey-001',
  patch: {
    genderDistribution: { 男性: 55, 女性: 40, 未知: 5 },
    ageInDaysDistribution: { '7200': 30, '14400': 50 },
    unassessedAgeCount: 20,
    charmValueDistribution: { '25': 10, '50': 80 },
    unassessedCharmCount: 10,
    cultivationTierDistribution: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [String(i), i === 0 ? 10 : i === 3 ? 50 : i === 4 ? 40 : 0])),
    spiritTierDistribution: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [String(i), i === 0 ? 20 : i === 2 ? 50 : i === 3 ? 30 : 0])),
    combatStatDistribution: combatDistribution(10, 90),
    aptitudeTierDistribution: aptitudeDistribution(10, 40, 50),
    skillProfileDistribution: [{
      profileId: 'population-skill-profile:v442:operations',
      count: 60,
      skills,
    }],
    unassessedSkillProfileCount: 40,
  },
});
assert.equal(surveyed.revision, 2);
assert.equal(surveyed.totalPopulationCount, 100);
assert.equal(surveyed.genderDistribution.男性 + surveyed.genderDistribution.女性 + surveyed.genderDistribution.未知, 100);
assert.equal(surveyed.ageInDaysDistribution['7200'] + surveyed.ageInDaysDistribution['14400'] + surveyed.unassessedAgeCount, 100);
assert.equal(surveyed.charmValueDistribution['25'] + surveyed.charmValueDistribution['50'] + surveyed.unassessedCharmCount, 100);
assert.equal(surveyed.skillProfileDistribution[0].count + surveyed.unassessedSkillProfileCount, 100);
assert.equal(surveyed.combatStatDistribution.goldControl['3:2'], 90);
assert.equal(surveyed.aptitudeTierDistribution.thunderAffinity['3'], 50);
assert.equal(population.validateTerritoryPopulationState(surveyed, {
  territoryId: 'country:v442:north', territoryKind: 'country',
}).ok, true);

const ownerFaction = {
  id: factionId, name: '北境政府', tier: 2, description: '', leader: '',
  members: [], memberCharacterIds: [], assets: {}, diplomacy: [],
};
const countryWorld = [{
  id: 'country:v442:north',
  name: '北境共和国',
  description: '',
  factions: [ownerFaction],
  territorialState: undefined,
  territoryPopulation: surveyed,
  cities: [{
    id: 'city:v442:harbor',
    name: '海湾市',
    description: '',
    population: 30,
    territoryPopulation: population.createInitialTerritoryPopulationState({
      territoryId: 'city:v442:harbor',
      territoryKind: 'city',
      totalPopulationCount: 30,
      actorCharacterId: actor,
      occurredAtWorldHours: 10,
      sourceEventId: 'evt:v442:city-population-init',
    }),
    factions: [],
  }],
}];
const validWorld = population.validateTerritoryPopulationWorldGraph(countryWorld);
assert.equal(validWorld.ok, true, validWorld.errors.join(';'));
const snapshot = population.getTerritoryPopulationSnapshot({
  worldCountries: countryWorld,
  territoryId: 'country:v442:north',
  territoryKind: 'country',
});
assert.deepEqual(snapshot, surveyed);
snapshot.genderDistribution.男性 = 0;
assert.equal(countryWorld[0].territoryPopulation.genderDistribution.男性, 55,
  'read models must return detached snapshots');
assert.equal(population.getTerritoryPopulationCount(surveyed), 100);

// The old scalar population view is checked when available. A new aggregate
// cannot silently disagree with the existing Country/City population snapshot.
assert.ok(population.validateTerritoryPopulationWorldGraph([{
  ...countryWorld[0],
  cities: [{
    ...countryWorld[0].cities[0],
    territoryPopulation: {
      ...countryWorld[0].cities[0].territoryPopulation,
      totalPopulationCount: 29,
    },
  }],
}]).errors.includes('TERRITORY_POPULATION_CITY_COUNT_READMODEL_MISMATCH'),
'City Population must reconcile to the existing City.population scalar');

assert.ok(population.validateTerritoryPopulationState({
  ...surveyed,
  ageInDaysDistribution: { '999999999': 100 },
  unassessedAgeCount: 0,
}, {
  territoryId: 'country:v442:north', territoryKind: 'country',
}).errors.includes('TERRITORY_POPULATION_AGE_IN_DAYS_BUCKET_INVALID'));

assert.ok(population.validateTerritoryPopulationState({
  ...surveyed,
  charmValueDistribution: { '1000001': 100 },
  unassessedCharmCount: 0,
}, {
  territoryId: 'country:v442:north', territoryKind: 'country',
}).errors.includes('TERRITORY_POPULATION_CHARM_BUCKET_INVALID'));

assert.ok(population.validateTerritoryPopulationState({
  ...surveyed,
  aptitudeTierDistribution: {
    ...surveyed.aptitudeTierDistribution,
    charm: { '0': 0, '1': 0, '2': 0, '3': 0, '4': 0, '5': 100 },
  },
}, {
  territoryId: 'country:v442:north', territoryKind: 'country',
}).ok);

assert.ok(population.validateTerritoryPopulationState({
  ...surveyed,
  combatStatDistribution: {
    ...surveyed.combatStatDistribution,
    thunderControl: { '0:0': 1, '13:0': 99 },
  },
}, {
  territoryId: 'country:v442:north', territoryKind: 'country',
}).errors.includes('TERRITORY_POPULATION_COMBAT_THUNDERCONTROL_BUCKET_INVALID'));

assert.ok(population.validateTerritoryPopulationState({
  ...surveyed,
  skillProfileDistribution: [{
    ...surveyed.skillProfileDistribution[0],
    skills: [{ ...surveyed.skillProfileDistribution[0].skills[0], subCategory: '克鲁苏禁用内容' }],
  }],
}, {
  territoryId: 'country:v442:north', territoryKind: 'country',
}).errors.includes('TERRITORY_POPULATION_SKILL_PROFILE_SKILL_TEXT_FORBIDDEN'));
assert.ok(population.validateTerritoryPopulationState({
  ...surveyed,
  skillProfileDistribution: [{
    ...surveyed.skillProfileDistribution[0],
    skills: [{ ...surveyed.skillProfileDistribution[0].skills[0], type: 'not-a-game-skill-type' }],
  }],
}, {
  territoryId: 'country:v442:north', territoryKind: 'country',
}).errors.includes('TERRITORY_POPULATION_SKILL_PROFILE_SKILL_INVALID'));

assert.throws(() => population.applyTerritoryPopulationPatch({
  current: surveyed,
  transitionType: 'census-adjustment',
  actorCharacterId: actor,
  occurredAtWorldHours: 25,
  sourceEventId: 'evt:v442:bad-census',
  patch: { totalPopulationCount: 101 },
}), /TERRITORY_POPULATION_PATCH_INVALID/);

assert.throws(() => population.applyTerritoryPopulationPatch({
  current: surveyed,
  transitionType: 'profile-update',
  actorCharacterId: actor,
  occurredAtWorldHours: 25,
  sourceEventId: 'evt:v442:no-op',
  patch: { totalPopulationCount: 100 },
}), /TERRITORY_POPULATION_PATCH_NO_CHANGE/);

const legacyWorld = [{
  id: 'country:v442:legacy',
  name: '旧版辖区',
  description: '',
  population: 1234,
  factions: [ownerFaction],
  cities: [{ id: 'city:v442:legacy', name: '旧版城市', description: '', population: 234, factions: [] }],
}];
assert.deepEqual(population.validateTerritoryPopulationWorldGraph(legacyWorld), { ok: true, errors: [] });
assert.equal(population.getTerritoryPopulationSnapshot({
  worldCountries: legacyWorld,
  territoryId: 'country:v442:legacy',
  territoryKind: 'country',
}), undefined, 'legacy population counts are not converted into synthetic demographic profiles');

const cohortRulesSource = readFileSync(new URL('../domain/factionCohortRules.ts', import.meta.url), 'utf8');
const populationSource = readFileSync(new URL('../domain/territoryPopulationRules.ts', import.meta.url), 'utf8');
assert.ok(cohortRulesSource.includes('export function getFactionMemberCohortCount'));
assert.ok(cohortRulesSource.includes('export function getFactionMilitaryCohortCount'));
assert.ok(populationSource.includes('territoryPopulation'));
assert.ok(!populationSource.includes('useCharacterStore'),
  'population profile model must not auto-create or mutate individual Characters');

console.log('V442 independent TerritoryPopulation demographics, age/charm/aptitude/combat/skill profiles, exact census reconciliation and legacy non-migration — PASS');
