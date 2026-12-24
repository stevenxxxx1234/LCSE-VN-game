import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import Module from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const originalLoad = Module._load;
const membership = require('../.test-build/domain/factionMembershipRules.js');
const position = require('../.test-build/domain/factionPositionRules.js');
const professionRules = require('../.test-build/domain/professionRules.js');

const factionId = 'f:v433:government';
const armedId = 'f:v433:armed-forces';
const applicantId = 'char_v433_applicant';
const reviewerId = 'char_v433_controller';
const managerId = 'char_v433_manager';
const opening = {
  ...professionRules.createDefaultFactionJobOpenings({
    idPrefix: 'v433:government',
    organizationType: 'company',
    factionName: '北境政务机关',
    factionDescription: '负责公共事务与行政运营',
    factionTier: 3,
  })[0],
  id: 'job:v433:operations',
  title: '行政运营专员',
  organizationPositionRoleKind: 'custom',
  organizationPositionTier: 1,
};
const memberPolicy = membership.createDefaultFactionMembershipPolicy({
  organizationType: 'company', programKind: 'commercial-subscriber',
});
const positionPolicy = position.createDefaultFactionPositionPolicy();
const faction = {
  id: factionId, name: '北境政务机关', tier: 3, description: '', leader: '',
  controllerCharacterId: reviewerId,
  members: [], memberCharacterIds: [],
  roleAssignments: [{ characterId: managerId, characterName: '部门经理', roleKind: 'manager', title: '部门经理' }],
  membershipPolicy: memberPolicy, positionPolicy,
  jobOpenings: [opening], membershipRecords: [], factionAdmissionApplications: [],
  enrollments: [], assets: { currency: 10_000 }, diplomacy: [],
};
const armedForces = {
  id: armedId, name: '北境防务组织', tier: 3, description: '', leader: '',
  members: [], memberCharacterIds: [], roleAssignments: [], enrollments: [], assets: {}, diplomacy: [],
};
let countries = [{
  id: 'country:v433:north', name: '北境共和国', description: '',
  territorialAuthority: {
    schemaVersion: 1, citizenshipIssuerFactionId: factionId,
    residencyIssuerFactionId: factionId,
    militaryRecruitmentAuthorityFactionId: factionId,
    militaryFactionIds: [armedId],
  },
  factions: [faction, armedForces], cities: [],
}, {
  id: 'country:v433:south', name: '南境联邦', description: '',
  factions: [], cities: [],
}];
const applicant = {
  characterId: applicantId, name: '申请者', lifeStatus: 'alive',
  territorialAffiliations: [{
    schemaVersion: 1, affiliationId: 'territorial-affiliation:v433:prior',
    territoryId: 'country:v433:south', territoryKind: 'country', territoryNameSnapshot: '南境联邦',
    kind: 'citizen', status: 'active', startedAtWorldHours: 20,
    sourceEventId: 'event:v433:prior-citizenship',
  }],
  professions: [],
  skills: [{ id: 'skill:v433:operations', name: '行政运营', category: opening.requiredSkillCategory, subCategory: opening.requiredSkillSubCategory, tier: 4 }],
};
let characters = [applicant, {
  characterId: reviewerId,
  name: '北境政府授权审批人',
  lifeStatus: 'alive',
  territorialAffiliations: [],
  professions: [],
  skills: [],
}, {
  characterId: managerId,
  name: '组织部门经理',
  lifeStatus: 'alive',
  territorialAffiliations: [],
  professions: [],
  skills: [],
}];
let worldVersion = 0;
let gameTimeInHours = 144;
const useWorldStore = { getState: () => ({
  countries,
  async _internal_setCountries(next) { countries = next; worldVersion += 1; },
}) };
const useCharacterStore = { getState: () => ({ getAllCharacters: () => characters }) };
const useGameStore = { getState: () => ({ worldVersion, gameTimeInHours }) };
const calls = { grant: [], end: [], hire: [], memberApply: [] };
const executeAuthoritativeMutation = async input => {
  const result = await input.mutate();
  return result;
};
const grantTerritorialAffiliation = async input => {
  calls.grant.push(input);
  const record = {
    schemaVersion: 1,
    affiliationId: `territorial-affiliation:v433:${calls.grant.length}`,
    territoryId: input.territoryId, territoryKind: input.territoryKind,
    territoryNameSnapshot: '北境共和国', kind: input.kind, status: 'active',
    startedAtWorldHours: gameTimeInHours,
    sourceEventId: `event:v433:grant:${calls.grant.length}`,
    ...(input.kind === 'military' ? { militaryFactionId: input.militaryFactionId } : {}),
  };
  characters = characters.map(row => row.characterId === input.characterId
    ? { ...row, territorialAffiliations: [...(row.territorialAffiliations || []), record] }
    : row);
  return record;
};
const endTerritorialAffiliation = async input => {
  calls.end.push(input);
  characters = characters.map(row => row.characterId === input.characterId
    ? { ...row, territorialAffiliations: (row.territorialAffiliations || []).map(affiliation =>
      affiliation.affiliationId === input.affiliationId
        ? { ...affiliation, status: 'ended', endedAtWorldHours: gameTimeInHours }
        : affiliation) }
    : row);
  return { changed: true };
};
const applyToFaction = async (characterIdentifier, targetFactionId) => {
  calls.memberApply.push({ characterIdentifier, factionId: targetFactionId });
  const applicantRow = characters.find(row => row.characterId === characterIdentifier);
  const currentFaction = countries.flatMap(country => country.factions || [])
    .find(row => row.id === targetFactionId);
  const record = membership.createFactionMembershipRecord({
    membershipId: `membership:v433:${calls.memberApply.length}`,
    factionId: targetFactionId,
    characterId: characterIdentifier,
    programKind: currentFaction.membershipPolicy.programKind,
    joinedAtHours: gameTimeInHours,
    policy: currentFaction.membershipPolicy,
  });
  const enrollment = (currentFaction.enrollments || []).find(row => row.characterId === characterIdentifier)
    || { characterId: characterIdentifier, joinedAtHours: gameTimeInHours,
      annualStudyYear: 0, annualStudyTierUsed: 0 };
  countries = countries.map(country => ({
    ...country,
    factions: (country.factions || []).map(row => row.id === targetFactionId ? {
      ...row,
      applications: [...(row.applications || []), {
        characterId: characterIdentifier, characterName: applicantRow.name,
        status: 'approved', appliedAtHours: gameTimeInHours,
        decidedAtHours: gameTimeInHours, reason: 'qualifications satisfied',
      }],
      memberCharacterIds: [...new Set([...(row.memberCharacterIds || []), characterIdentifier])],
      members: [...new Set([...(row.members || []), applicantRow.name])],
      enrollments: [...(row.enrollments || []).filter(item => item.characterId !== characterIdentifier), enrollment],
      membershipRecords: [...(row.membershipRecords || []), record],
    } : row),
  }));
  return { accepted: true, reason: 'qualifications satisfied', feePaid: 0,
    membershipId: record.membershipId, membershipTier: record.currentTier };
};
const hireCharacterToFaction = async input => {
  calls.hire.push(input);
  const profession = {
    id: input.contractId, employerFactionId: input.factionId, name: input.positionName,
    tier: input.tier, contractStatus: 'active',
  };
  characters = characters.map(row => row.characterId === input.characterId
    ? { ...row, professions: [...(row.professions || []), profession] }
    : row);
  const current = countries[0].factions.find(row => row.id === input.factionId);
  countries = [{
    ...countries[0],
    factions: countries[0].factions.map(row => row.id === input.factionId
      ? { ...row, jobOpenings: row.jobOpenings.map(job => job.id === input.jobOpeningId
        ? { ...job, openingsRemaining: job.openingsRemaining - 1 } : job) }
      : row),
  }];
  return profession;
};

Module._load = function(request, parent, isMain) {
  if (request === '../stores/useWorldStore') return { useWorldStore };
  if (request === '../stores/useCharacterStore') return { useCharacterStore };
  if (request === '../stores/useGameStore') return { useGameStore };
  if (request === './authoritativeMutation') return { executeAuthoritativeMutation };
  if (request === './territorialAffiliationService') return { grantTerritorialAffiliation, endTerritorialAffiliation };
  if (request === './professionalService') return { hireCharacterToFaction };
  if (request === './factionAcademyService') return { applyToFaction };
  return originalLoad.call(this, request, parent, isMain);
};

try {
  const source = readFileSync(new URL('../services/factionAdmissionService.ts', import.meta.url), 'utf8');
  const javascript = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const filename = new URL('../.test-build/services/factionAdmissionService.js', import.meta.url).pathname;
  const mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(new URL('../.test-build/services', import.meta.url).pathname);
  mod._compile(javascript, filename);
  const service = mod.exports;

  const application = {
    schemaVersion: 1,
    applicationId: 'faction-admission:request:v433:001',
    requestId: 'request:v433:001',
    factionId,
    factionNameSnapshot: faction.name,
    applicantCharacterId: applicantId,
    submittedAtWorldHours: 100,
    sourceEventId: 'event:v433:application:001',
    status: 'pending',
    selectedDimensions: ['A', 'B', 'C'],
    selection: {
      territorialOptionIds: ['A:citizen:country:country:v433:north:none'],
      requestMembership: true,
      jobOpeningIds: [opening.id],
      jobSkillIdByOpeningId: { [opening.id]: 'skill:v433:operations' },
      retainExistingTerritorialAffiliationIds: [],
      endExistingTerritorialAffiliationIds: ['territorial-affiliation:v433:prior'],
    },
    dimensionStatuses: { A: 'pending', B: 'pending', C: 'pending' },
    decisionHistory: [],
    selectedTerritorialOptions: [{
      optionId: 'A:citizen:country:country:v433:north:none',
      dimension: 'A', kind: 'citizen', territoryId: 'country:v433:north',
      territoryKind: 'country', territoryName: '北境共和国',
      issuerFactionId: factionId, alreadyActive: false,
    }],
    selectedMembershipOption: { dimension: 'B', programKind: 'commercial-subscriber', programLabel: '商业会员', policyVersion: 1 },
    selectedJobOptions: [{
      optionId: `C:${opening.id}`, dimension: 'C', jobOpeningId: opening.id,
      title: opening.title, skillTier: opening.positionTier,
      organizationPositionRoleKind: 'custom', organizationPositionTier: 1,
      gradeMode: 'five-tier', openingsRemaining: 1,
      eligibleSkills: [{ skillId: 'skill:v433:operations', skillName: '行政运营', tier: 4 }],
    }],
  };
  countries = [{
    ...countries[0],
    factions: countries[0].factions.map(row => row.id === factionId
      ? { ...row, factionAdmissionApplications: [application] } : row),
  }];

  const approvedA = await service.approveFactionAdmissionDimension({
    factionId, applicationId: application.applicationId, dimension: 'A',
    reviewerCharacterId: reviewerId, requestId: 'review:v433:A',
  });
  assert.equal(approvedA.dimensionStatuses.A, 'approved');
  assert.equal(approvedA.status, 'partially-approved');
  assert.equal(calls.grant.length, 1);
  assert.equal(calls.grant[0].actorCharacterId, reviewerId);
  assert.equal(calls.grant[0].characterId, applicantId);
  assert.equal(calls.grant[0].issuerFactionId, undefined);
  assert.equal(calls.end.length, 1);
  assert.equal(calls.end[0].actorCharacterId, applicantId);
  assert.equal(calls.end[0].mode, 'voluntary');
  assert.equal(calls.end[0].affiliationId, 'territorial-affiliation:v433:prior');
  assert.equal(characters[0].territorialAffiliations.find(row => row.affiliationId === 'territorial-affiliation:v433:prior').status, 'ended');
  assert.equal(characters[0].territorialAffiliations.length, 2);
  assert.equal(characters[0].territorialAffiliations.filter(row => row.status === 'active').length, 1);
  assert.ok(characters[0].territorialAffiliations.some(row =>
    row.affiliationId === 'territorial-affiliation:v433:1'
      && row.kind === 'citizen' && row.status === 'active'));
  assert.equal(characters[0].professions.length, 0);

  const approvedB = await service.approveFactionAdmissionDimension({
    factionId, applicationId: application.applicationId, dimension: 'B',
    reviewerCharacterId: reviewerId, requestId: 'review:v433:B',
  });
  assert.equal(approvedB.dimensionStatuses.B, 'approved');
  assert.equal(approvedB.status, 'partially-approved');
  const currentFaction = countries[0].factions.find(row => row.id === factionId);
  assert.equal(currentFaction.membershipRecords.length, 1);
  assert.equal(currentFaction.membershipRecords[0].characterId, applicantId);
  assert.ok(currentFaction.memberCharacterIds.includes(applicantId));
  assert.ok(currentFaction.enrollments.some(row => row.characterId === applicantId));
  assert.ok(currentFaction.applications.some(row => row.characterId === applicantId && row.status === 'approved'));
  assert.equal(calls.memberApply.length, 1);
  assert.deepEqual(calls.memberApply[0], { characterIdentifier: applicantId, factionId });
  assert.equal(characters[0].professions.length, 0);

  const approvedC = await service.approveFactionAdmissionDimension({
    factionId, applicationId: application.applicationId, dimension: 'C',
    reviewerCharacterId: reviewerId, requestId: 'review:v433:C',
  });
  assert.equal(approvedC.dimensionStatuses.C, 'approved');
  assert.equal(approvedC.status, 'approved');
  assert.equal(approvedC.decisionHistory.length, 3);
  assert.equal(calls.hire.length, 1);
  assert.equal(calls.hire[0].skillId, 'skill:v433:operations');
  assert.equal(calls.hire[0].positionName, opening.title);
  assert.equal(calls.hire[0].organizationPositionTier, 1);
  assert.equal(calls.hire[0].name, undefined);
  assert.equal(characters[0].professions.length, 1);

  await assert.rejects(service.approveFactionAdmissionDimension({
    factionId, applicationId: application.applicationId, dimension: 'B',
    reviewerCharacterId: reviewerId, requestId: 'review:v433:B-again',
  }), /APPLICATION_ALREADY_FINAL|DIMENSION_ALREADY_REVIEWED/);

  const rejectedApplication = {
    ...application,
    applicationId: 'faction-admission:request:v433:002',
    requestId: 'request:v433:002',
    selectedDimensions: ['C'],
    selection: { ...application.selection, territorialOptionIds: [], requestMembership: false },
    selectedTerritorialOptions: [],
    selectedMembershipOption: undefined,
    dimensionStatuses: { A: 'pending', B: 'pending', C: 'pending' },
    decisionHistory: [],
    selectedJobOptions: application.selectedJobOptions,
    status: 'pending',
  };
  countries = [{
    ...countries[0],
    factions: countries[0].factions.map(row => row.id === factionId
      ? { ...row, factionAdmissionApplications: [...row.factionAdmissionApplications, rejectedApplication] } : row),
  }];
  const rejected = await service.rejectFactionAdmissionDimension({
    factionId, applicationId: rejectedApplication.applicationId, dimension: 'C',
    reviewerCharacterId: reviewerId, requestId: 'review:v433:C-reject', note: '岗位已满编。',
  });
  assert.equal(rejected.dimensionStatuses.C, 'rejected');
  assert.equal(rejected.status, 'rejected');
  assert.equal(characters[0].professions.length, 1,
    'rejecting a pending C request does not create an employment contract');

  const unauthorizedFaction = { ...countries[0].factions.find(row => row.id === factionId), controllerCharacterId: 'char:v433:other' };
  countries = [{
    ...countries[0],
    factions: countries[0].factions.map(row => row.id === factionId ? unauthorizedFaction : row),
  }];
  await assert.rejects(service.rejectFactionAdmissionDimension({
    factionId, applicationId: rejectedApplication.applicationId, dimension: 'C',
    reviewerCharacterId: reviewerId, requestId: 'review:v433:unauthorized',
  }), /REVIEW_PERMISSION_DENIED/);
  // Restore the real root Controller after the deliberate unauthorized-controller fixture.
  countries = [{
    ...countries[0],
    factions: countries[0].factions.map(row => row.id === factionId ? faction : row),
  }, ...countries.slice(1)];

  // A-layer sign-off belongs to the actual territorial Controller. A target
  // organization's manager may review B/C but cannot substitute for the issuer.
  const secondApplicantId = 'char_v433_second_applicant';
  characters = [...characters, {
    characterId: secondApplicantId,
    name: '第二位申请者',
    lifeStatus: 'alive',
    territorialAffiliations: [],
    professions: [],
    skills: [],
  }];
  const northBeforeSecondApplication = countries[0];
  const secondApplication = {
    ...application,
    applicationId: 'faction-admission:request:v433:issuer-review',
    requestId: 'request:v433:issuer-review',
    applicantCharacterId: secondApplicantId,
    selectedDimensions: ['A'],
    selection: {
      territorialOptionIds: ['A:citizen:country:country:v433:north:none'],
      requestMembership: false,
      jobOpeningIds: [],
      jobSkillIdByOpeningId: {},
      retainExistingTerritorialAffiliationIds: [],
      endExistingTerritorialAffiliationIds: [],
    },
    dimensionStatuses: { A: 'pending', B: 'pending', C: 'pending' },
    decisionHistory: [],
    selectedMembershipOption: undefined,
    selectedJobOptions: [],
    selectedTerritorialOptions: [{
      optionId: 'A:citizen:country:country:v433:north:none',
      dimension: 'A',
      kind: 'citizen',
      territoryId: 'country:v433:north',
      territoryKind: 'country',
      territoryName: '北境共和国',
      issuerFactionId: factionId,
      alreadyActive: false,
    }],
    status: 'pending',
  };
  countries = [{
    ...northBeforeSecondApplication,
    factions: northBeforeSecondApplication.factions.map(row => row.id === factionId
      ? { ...row, factionAdmissionApplications: [...(row.factionAdmissionApplications || []), secondApplication] }
      : row),
  }, ...countries.slice(1)];
  await assert.rejects(service.approveFactionAdmissionDimension({
    factionId,
    applicationId: secondApplication.applicationId,
    dimension: 'A',
    reviewerCharacterId: managerId,
    requestId: 'review:v433:wrong-a-reviewer',
  }), /TERRITORIAL_AUTHORITY_ACTOR_UNAUTHORIZED/);
  const approvedByTerritorialController = await service.approveFactionAdmissionDimension({
    factionId,
    applicationId: secondApplication.applicationId,
    dimension: 'A',
    reviewerCharacterId: reviewerId,
    requestId: 'review:v433:correct-a-reviewer',
  });
  assert.equal(approvedByTerritorialController.dimensionStatuses.A, 'approved');
  assert.equal(calls.grant.at(-1).actorCharacterId, reviewerId);
  assert.equal(calls.grant.at(-1).characterId, secondApplicantId);

  const serviceSource = readFileSync(new URL('../services/factionAdmissionService.ts', import.meta.url), 'utf8');
  assert.ok(serviceSource.includes('grantTerritorialAffiliation'));
  assert.ok(serviceSource.includes('applyToFaction(applicant.characterId!, faction.id)'));
  assert.ok(!serviceSource.includes('createFactionMembershipRecord({'));
  assert.ok(serviceSource.includes('assertTerritorialAuthorityController'));
  assert.ok(serviceSource.includes('hireCharacterToFaction'));
  assert.ok(serviceSource.includes('assertAdmissionReviewer'));
  console.log('V433 A/B/C dimension approval and rejection, issuer/controller routing, member record and Profession integration — PASS');
} finally {
  Module._load = originalLoad;
}
