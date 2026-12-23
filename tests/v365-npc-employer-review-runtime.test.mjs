import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Module, { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
import ts from 'typescript';

let worldTimeHours = 100;
let worldVersion = 1;
let payrollCommitment = 1000;
let qualificationOk = true;
const applicant = {
  characterId: 'npc-001', name: 'NPC甲', lifeStatus: 'alive', entityVersion: 4,
  professions: [], combatStats: { cultivationLevel: { tier: 0 } },
  skills: [{ id: 'skill-001', tier: 3, category: 'life_profession', subCategory: 'financial_analysis' }],
};
const player = { characterId: 'player-001', name: '玩家', lifeStatus: 'alive', professions: [], skills: [] };
const application = {
  schemaVersion: 1, applicationId: 'app-001', characterId: applicant.characterId,
  factionId: 'faction-001', jobOpeningId: 'opening-001', characterName: applicant.name,
  status: 'pending', submittedAtHours: 72, skillId: 'skill-001', skillTier: 3,
  requiredSkillCategory: 'life_profession', requiredSkillSubCategory: 'financial_analysis',
  positionTier: 2, annualSalarySnapshot: 12000,
};
const opening = {
  id: 'opening-001', title: '分析岗位', description: '岗位职责', requiredSkillCategory: 'life_profession',
  requiredSkillSubCategory: 'financial_analysis', minimumSkillTier: 2, positionTier: 2,
  annualSalary: 12000, openingsRemaining: 2, active: true,
};
const faction = {
  id: 'faction-001', name: '雇主组织', tier: 3, leader: '负责人', members: [], assets: { currency: 5000 },
  diplomacy: [], jobOpenings: [opening], jobApplications: [application], memberCharacterIds: [], enrollments: [],
};
let countries = [{ id: 'country-001', name: '国家', description: '', cities: [{ id: 'city-001', name: '城市', description: '', population: 1, factions: [faction] }] }];

const allWorldFactions = rows => rows.flatMap(country => [
  ...(country.factions || []), ...(country.cities || []).flatMap(city => city.factions || []),
]);
const mapWorldFactions = (rows, mapper) => rows.map(country => ({
  ...country,
  ...(country.factions ? { factions: country.factions.map(mapper) } : {}),
  cities: (country.cities || []).map(city => ({ ...city, factions: (city.factions || []).map(mapper) })),
}));
const useCharacterStore = { getState: () => ({
  getAllCharacters: () => [applicant, player],
  getProtagonist: () => player,
}) };
const useWorldStore = { getState: () => ({
  get countries() { return countries; },
  _internal_setCountries: async next => { countries = next; },
}) };
const useGameStore = { getState: () => ({ gameTimeInHours: worldTimeHours, worldVersion }) };
const stubs = {
  '../domain/v213ModelExtensions': {},
  '../domain/v215ModelExtensions': {},
  '../domain/npcJobEmployerReviewRules': require('../.test-build/domain/npcJobEmployerReviewRules.js'),
  '../domain/worldTerritory': { allWorldFactions, mapWorldFactions },
  '../domain/professionRules': {
    calculateOneMonthPayrollCommitment: () => payrollCommitment,
    validateFactionJobOpening: row => row?.id ? [] : ['invalid'],
    validateProfessionRoleSkill: () => ({ ok: qualificationOk }),
  },
  './authoritativeMutation': {
    executeAuthoritativeMutation: async input => {
      await input.beforeExecute?.();
      const result = input.mutate();
      worldVersion += 1;
      return result;
    },
  },
  '../stores/useCharacterStore': { useCharacterStore },
  '../stores/useWorldStore': { useWorldStore },
  '../stores/useGameStore': { useGameStore },
};
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (Object.prototype.hasOwnProperty.call(stubs, request)) return stubs[request];
  return originalLoad.call(this, request, parent, isMain);
};
try {
  const sourcePath = path.resolve('services/npcJobEmployerReviewService.ts');
  const source = fs.readFileSync(sourcePath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const serviceModule = new Module(sourcePath);
  serviceModule.filename = sourcePath;
  serviceModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
  serviceModule._compile(compiled, sourcePath);
  const { reviewNpcJobApplicationDuringWorldTick } = serviceModule.exports;

  const reviewed = await reviewNpcJobApplicationDuringWorldTick({ factionId: faction.id, applicationId: application.applicationId });
  assert.equal(reviewed.status, 'reviewed');
  assert.equal(reviewed.review.verdict, 'invite_interview');
  assert.equal(reviewed.interviewInvitation.scheduledAtHours, 124);
  const persisted = allWorldFactions(countries)[0].jobApplications[0];
  assert.equal(persisted.status, 'pending', 'interview invitation does not decide employment');
  assert.equal(persisted.employerReview.reviewId, reviewed.review.reviewId);
  assert.equal(persisted.interviewInvitation.interviewId, reviewed.interviewInvitation.interviewId);
  assert.equal(allWorldFactions(countries)[0].jobOpenings[0].openingsRemaining, 2, 'interview invitation does not reserve vacancy');
  assert.deepEqual(allWorldFactions(countries)[0].memberCharacterIds, [], 'interview invitation does not create membership');
  assert.deepEqual(applicant.professions, [], 'interview invitation does not create employment');
  const replay = await reviewNpcJobApplicationDuringWorldTick({ factionId: faction.id, applicationId: application.applicationId });
  assert.equal(replay.status, 'already_reviewed', 'same review does not duplicate invitations');

  // A deferred application is retried only when decision-relevant evidence changes.
  const deferredApp = { ...application, applicationId: 'app-002', employerReview: undefined, interviewInvitation: undefined };
  const deferredFaction = { ...allWorldFactions(countries)[0], assets: { currency: 0 }, jobApplications: [deferredApp] };
  countries = mapWorldFactions(countries, row => row.id === faction.id ? deferredFaction : row);
  payrollCommitment = 1000;
  const deferred = await reviewNpcJobApplicationDuringWorldTick({ factionId: faction.id, applicationId: deferredApp.applicationId });
  assert.equal(deferred.review.verdict, 'deferred');
  assert.equal(deferred.interviewInvitation, undefined);
  const beforeRetryVersion = worldVersion;
  const deferredReplay = await reviewNpcJobApplicationDuringWorldTick({ factionId: faction.id, applicationId: deferredApp.applicationId });
  assert.equal(deferredReplay.status, 'already_reviewed', 'unchanged deferred evidence does not spam events');
  assert.equal(worldVersion, beforeRetryVersion);
  countries = mapWorldFactions(countries, row => row.id === faction.id ? { ...row, assets: { currency: 5000 } } : row);
  worldVersion += 1;
  const reconsidered = await reviewNpcJobApplicationDuringWorldTick({ factionId: faction.id, applicationId: deferredApp.applicationId });
  assert.equal(reconsidered.review.verdict, 'invite_interview', 'changed employer funds trigger deterministic re-evaluation');
  assert.equal(reconsidered.interviewInvitation.status, 'scheduled');

  // A hard qualification failure is an employer rejection, not an invitation.
  const rejectedApp = { ...application, applicationId: 'app-003', employerReview: undefined, interviewInvitation: undefined };
  countries = mapWorldFactions(countries, row => row.id === faction.id
    ? { ...row, jobApplications: [...row.jobApplications, rejectedApp] } : row);
  qualificationOk = false;
  worldVersion += 1;
  const rejected = await reviewNpcJobApplicationDuringWorldTick({ factionId: faction.id, applicationId: rejectedApp.applicationId });
  assert.equal(rejected.review.verdict, 'rejected');
  const rejectedStored = allWorldFactions(countries)[0].jobApplications.find(row => row.applicationId === rejectedApp.applicationId);
  assert.equal(rejectedStored.status, 'rejected');
  assert.equal(rejectedStored.decidedAtHours, worldTimeHours);
  assert.equal(rejectedStored.interviewInvitation, undefined);
} finally {
  Module._load = originalLoad;
}
console.log('V365 NPC employer review runtime adapter: commit/readback, no vacancy or membership mutation, idempotency and deferred re-evaluation passed');
