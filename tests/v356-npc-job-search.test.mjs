import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const { discoverNpcJobOpeningCandidates } = require('../.test-build/domain/npcJobSearchRules.js');
const service = await readFile(new URL('../services/npcJobSearchService.ts', import.meta.url), 'utf8');
const actionHandler = await readFile(new URL('../services/actionHandler.ts', import.meta.url), 'utf8');
const { SkillType } = require('../.test-build/types.js');

const skill = { id: 'skill_it_2', name: '信息技术', description: '专业技能', type: SkillType.LIFE,
  tier: 3, subTier: 1, currentEP: 0, category: 'life_profession', subCategory: '计算机与信息技术' };
const character = { characterId: 'npc_job_01', name: '求职 NPC', lifeStatus: 'alive', skills: [skill], professions: [],
  combatStats: { cultivationLevel: { tier: 1 } } };
const opening = { id: 'opening_it', title: '信息技术工程师', description: '负责系统研发与维护',
  requiredSkillCategory: 'life_profession', requiredSkillSubCategory: '计算机与信息技术',
  minimumSkillTier: 2, positionTier: 2, annualSalary: 48000, openingsRemaining: 2, active: true };
const faction = { id: 'company_job', name: '技术公司', tier: 2, assets: { currency: 100000 }, jobOpenings: [opening] };
const countries = [{ id: 'country_1', cities: [{ id: 'city_1', factions: [faction] }] }];
const rootFaction = { ...faction, id: 'root_company_job', name: '根级技术公司' };
const rootCountries = [{ id: 'country_root', name: '根地域', factions: [rootFaction], cities: [] }];

const characters = [character];
const found = discoverNpcJobOpeningCandidates({ character, countries, characters });
assert.equal(found.verdict, 'ELIGIBLE');
assert.equal(found.candidates.length, 1);
assert.equal(found.candidates[0].skillId, skill.id);
assert.equal(found.candidates[0].factionId, faction.id);
assert.equal(found.candidates[0].openingId, opening.id);
const rootFound = discoverNpcJobOpeningCandidates({ character, countries: rootCountries, characters });
assert.equal(rootFound.verdict, 'ELIGIBLE', 'root-registered factions are included in NPC job discovery');
assert.equal(rootFound.candidates[0].factionId, rootFaction.id);

assert.equal(discoverNpcJobOpeningCandidates({ character: { ...character, lifeStatus: 'deceased' }, countries, characters }).verdict, 'NO_MATCH');
assert.equal(discoverNpcJobOpeningCandidates({ character: { ...character, professions: [{ id: 'active_job', contractStatus: 'active' }] }, countries, characters }).reason, 'NPC_ALREADY_EMPLOYED');
assert.equal(discoverNpcJobOpeningCandidates({ character: { ...character, skills: [{ ...skill, tier: 1 }] }, countries, characters }).verdict, 'NO_MATCH');
assert.equal(discoverNpcJobOpeningCandidates({ character, countries: [{ ...countries[0], cities: [{ id: 'city_1', factions: [{ ...faction, jobOpenings: [{ ...opening, openingsRemaining: 0 }] }] }] }], characters }).verdict, 'NO_MATCH');
assert.equal(discoverNpcJobOpeningCandidates({ character, countries: [{ ...countries[0], cities: [{ id: 'city_1', factions: [{ ...faction, jobOpenings: [{ ...opening, active: false }] }] }] }], characters }).verdict, 'NO_MATCH');
assert.equal(discoverNpcJobOpeningCandidates({ character, countries: [{ ...countries[0], cities: [{ id: 'city_1', factions: [faction, faction] }] }], characters }).verdict, 'NO_MATCH', 'duplicate faction identity fails closed');
assert.equal(discoverNpcJobOpeningCandidates({ character, countries: [{ id: 'c', cities: [{ id: 'city', factions: [{ ...faction, assets: { currency: 0 } }] }] }], characters }).verdict, 'NO_MATCH', 'employer must cover the same one-month payroll commitment required by hiring');
assert.equal(discoverNpcJobOpeningCandidates({ character, countries: [{ id: 'c', cities: [{ id: 'city', factions: [{ ...faction, jobOpenings: [{ ...opening, positionTier: 4, minimumSkillTier: 2 }] }] }] }], characters }).verdict, 'NO_MATCH', 'skill must meet the hired contract tier, not only the advertised minimum');
assert.equal(discoverNpcJobOpeningCandidates({ character: undefined, countries, characters }).verdict, 'UNKNOWN');

const lowAndHigh = [{ ...opening, id: 'opening_low', annualSalary: 20000 }, { ...opening, id: 'opening_high', annualSalary: 80000 }];
const ranked = discoverNpcJobOpeningCandidates({ character, countries: [{ id: 'c', cities: [{ id: 'city', factions: [{ ...faction, jobOpenings: lowAndHigh, assets: { currency: 100000 } }] }] }], characters });
assert.deepEqual(ranked.candidates.map(row => row.openingId), ['opening_high', 'opening_low']);

assert.match(service, /discoverNpcJobOpeningCandidates/);
assert.match(service, /getAllCharacters\(\)\.filter\(row => row\.characterId === characterId\)/);
assert.match(actionHandler, /discoverNpcJobOpenings\(update\.characterId\)/, 'the NPC search_job schedule projection must invoke deterministic discovery');
assert.match(actionHandler, /发现\$\{jobSearch\.candidates\.length\}个符合条件的岗位/);
assert.doesNotMatch(service, /_internal_updateCharacter|_internal_setCountries|hireCharacterToFaction|setState\(/,
  'discovery adapter is read-only and must not fabricate an application or hire');
console.log('V20.72 NPC job-opening discovery: stable identity, active employment, skill qualification, vacancies, duplicate rejection, deterministic ranking and read-only adapter — PASS');
