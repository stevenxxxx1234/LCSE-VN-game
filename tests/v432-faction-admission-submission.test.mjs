import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import Module from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const originalLoad = Module._load;

const membership = require('../.test-build/domain/factionMembershipRules.js');
const position = require('../.test-build/domain/factionPositionRules.js');
const admissionRules = require('../.test-build/domain/factionAdmissionRules.js');
const faction = (id, name, extra = {}) => ({
  id, name, tier: 3, description: '', leader: '', members: [], memberCharacterIds: [],
  roleAssignments: [], enrollments: [], assets: { currency: 1000 }, diplomacy: [], ...extra,
});
const makeWorld = () => {
  const government = faction('f:v432:government', '北境政务机关', {
    controllerCharacterId: 'char:v432:reviewer',
    membershipPolicy: membership.createDefaultFactionMembershipPolicy({
      organizationType: 'company',
      programKind: 'commercial-subscriber',
    }),
    positionPolicy: position.createDefaultFactionPositionPolicy(),
    jobOpenings: [{
      id: 'job:v432:operations', title: '行政运营专员', description: '行政运营岗位',
      active: true, openingsRemaining: 1, annualSalary: 1000,
      positionTier: 4, minimumSkillTier: 3,
      requiredSkillCategory: 'life_profession', requiredSkillSubCategory: '经营与管理',
      organizationPositionRoleKind: 'custom', organizationPositionTier: 1,
    }],
  });
  const armedForces = faction('f:v432:armed-forces', '北境防务组织');
  const memberOrganization = faction('f:v432:member-organization', '北境行业协会', {
    controllerCharacterId: 'char:v432:reviewer',
    membershipPolicy: membership.createDefaultFactionMembershipPolicy({ programKind: 'association-member' }),
    positionPolicy: position.createDefaultFactionPositionPolicy(),
    jobOpenings: [{ id: 'job:v432:association', title: '协会运营专员', description: '协会运营岗位', active: true,
      openingsRemaining: 1, annualSalary: 800, positionTier: 3, minimumSkillTier: 3,
      requiredSkillCategory: 'life_profession', requiredSkillSubCategory: '经营与管理',
      organizationPositionRoleKind: 'custom', organizationPositionTier: 1 }],
  });
  const barVenue = faction('f:v432:bar-venue', '青石酒馆', {
    organizationType: 'service', venueType: 'bar', positionPolicy: position.createDefaultFactionPositionPolicy(),
    jobOpenings: [{ id: 'job:v432:bar', title: '酒馆运营专员', description: '酒馆运营岗位', active: true,
      openingsRemaining: 1, annualSalary: 700, positionTier: 4, minimumSkillTier: 3,
      requiredSkillCategory: 'life_profession', requiredSkillSubCategory: '经营与管理',
      organizationPositionRoleKind: 'custom', organizationPositionTier: 1 }],
  });
  return [{
    id: 'country:v432:north', name: '北境共和国', description: '',
    territorialAuthority: {
      schemaVersion: 1,
      citizenshipIssuerFactionId: government.id,
      residencyIssuerFactionId: government.id,
      militaryRecruitmentAuthorityFactionId: government.id,
      militaryFactionIds: [armedForces.id],
    },
    factions: [government, armedForces, memberOrganization, barVenue],
    cities: [],
  }];
};

let countries = makeWorld();
let characters = [{
  characterId: 'char:v432:applicant',
  isProtagonist: true,
  name: '准入申请者',
  lifeStatus: 'alive',
  territorialAffiliations: [],
  professions: [],
  skills: [{
    id: 'skill:v432:operations',
    name: '行政运营',
    description: '行政运营与组织协调技能。',
    type: '生活',
    category: 'life_profession',
    subCategory: '经营与管理',
    tier: 4,
    subTier: 0,
    currentEP: 0,
  }],
}, {
  characterId: 'char:v432:reviewer',
  name: '准入审核负责人',
  lifeStatus: 'alive',
  territorialAffiliations: [],
  professions: [],
  skills: [],
}];
let worldVersion = 0;
let gameTimeInHours = 123;
let commandEvents = [];
let applicationSequence = 0;
let lastMutationInput = null;

const useWorldStore = { getState: () => ({
  countries,
  async _internal_setCountries(next) { countries = next; worldVersion += 1; },
}) };
const useCharacterStore = { getState: () => ({ getAllCharacters: () => characters, getProtagonist: () => characters.find(row => row.isProtagonist === true) }) };
const useGameStore = { getState: () => ({ worldVersion, gameTimeInHours }) };
const executeAuthoritativeMutation = async input => {
  lastMutationInput = input;
  const replay = commandEvents.find(row => row.commandId === input.commandId && row.status === 'committed');
  if (replay) return replay.result;
  const snapshot = countries;
  try {
    const result = await input.mutate();
    commandEvents.push({ commandId: input.commandId, eventId: input.eventId, status: 'committed', result });
    return result;
  } catch (error) {
    countries = snapshot;
    commandEvents.push({ commandId: input.commandId, eventId: input.eventId, status: 'rolled_back', error: String(error) });
    throw error;
  }
};

Module._load = function(request, parent, isMain) {
  const normalizedRequest = String(request).replace(/\\.js$/, '');
  if (normalizedRequest === '../stores/useWorldStore') return { useWorldStore };
  if (normalizedRequest === '../stores/useCharacterStore') return { useCharacterStore };
  if (normalizedRequest === '../stores/useGameStore') return { useGameStore };
  if (normalizedRequest === './authoritativeMutation') return { executeAuthoritativeMutation };
  // V432 tests submission/withdrawal only. The production service imports the
  // later approval executors eagerly; keep those unrelated production modules
  // outside this isolated service test's module graph.
  if (normalizedRequest.includes('factionAcademyService')) return { applyToFaction: async () => { throw new Error('UNEXPECTED_B_LAYER_APPROVAL_CALL'); } };
  if (normalizedRequest.includes('territorialAffiliationService')) return {
    grantTerritorialAffiliation: async () => { throw new Error('UNEXPECTED_A_LAYER_APPROVAL_CALL'); },
    endTerritorialAffiliation: async () => { throw new Error('UNEXPECTED_A_LAYER_TERMINATION_CALL'); },
  };
  if (normalizedRequest.includes('professionalService')) return { hireCharacterToFaction: async () => { throw new Error('UNEXPECTED_C_LAYER_HIRE_CALL'); } };
  return originalLoad.call(this, request, parent, isMain);
};

const governmentPlan = admissionRules.buildFactionAdmissionPlan({ worldCountries: countries, factionId: 'f:v432:government', character: characters[0] });
assert.ok(governmentPlan.territorial.length > 0 && governmentPlan.membership && governmentPlan.jobs.length > 0,
  'territorial faction exposes independent A/B/C dimensions');
const memberPlan = admissionRules.buildFactionAdmissionPlan({ worldCountries: countries, factionId: 'f:v432:member-organization', character: characters[0] });
assert.equal(memberPlan.territorial.length, 0, 'member organization has no fictitious territorial identity');
assert.ok(memberPlan.membership && memberPlan.jobs.length > 0, 'member organization exposes B and C only');
const barPlan = admissionRules.buildFactionAdmissionPlan({ worldCountries: countries, factionId: 'f:v432:bar-venue', character: characters[0] });
assert.equal(barPlan.territorial.length, 0, 'bar/venue employer has no territorial identity');
assert.ok(!barPlan.membership, 'employment-only venue has no fictitious B-layer membership');
assert.equal(barPlan.jobs.length, 1, 'bar/venue employer exposes its C-layer employment path');
assert.ok(barPlan.jobs[0].eligibleSkills.some(skill => skill.skillId === 'skill:v432:operations'),
  'venue C-layer job is eligible only when its position tier is not below the required skill tier');
const barSelection = { territorialOptionIds: [], requestMembership: false, jobOpeningIds: ['job:v432:bar'],
  jobSkillIdByOpeningId: { 'job:v432:bar': 'skill:v432:operations' },
  retainExistingTerritorialAffiliationIds: [], endExistingTerritorialAffiliationIds: [] };
assert.equal(admissionRules.validateFactionAdmissionSelection(barPlan, barSelection).ok, true,
  'eligible protagonist can apply directly to a venue C-layer job without a B-layer membership');

try {
  const root = new URL('../services/factionAdmissionService.ts', import.meta.url);
  const source = readFileSync(root, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const filename = new URL('../.test-build/services/factionAdmissionService.js', import.meta.url).pathname;
  const serviceModule = new Module(filename);
  serviceModule.filename = filename;
  serviceModule.paths = Module._nodeModulePaths(new URL('../.test-build/services', import.meta.url).pathname);
  serviceModule._compile(compiled, filename);
  const service = serviceModule.exports;

  const initialCharacter = structuredClone(characters[0]);
  const selection = {
    territorialOptionIds: ['A:citizen:country:country:v432:north:none'],
    requestMembership: true,
    jobOpeningIds: ['job:v432:operations'],
    jobSkillIdByOpeningId: { 'job:v432:operations': 'skill:v432:operations' },
    retainExistingTerritorialAffiliationIds: [],
    endExistingTerritorialAffiliationIds: [],
  };
  const application = await service.submitFactionAdmissionApplication({
    factionId: 'f:v432:government',
    applicantCharacterId: initialCharacter.characterId,
    requestId: 'request:v432:all-three',
    selection,
  });
  assert.equal(application.status, 'pending');
  assert.deepEqual(application.selectedDimensions, ['A', 'B', 'C']);
  assert.equal(application.selectedTerritorialOptions.length, 1);
  assert.equal(application.selectedMembershipOption.programKind, 'commercial-subscriber');
  assert.equal(application.selectedJobOptions[0].organizationPositionTier, 1);
  assert.equal(application.selection.jobSkillIdByOpeningId['job:v432:operations'], 'skill:v432:operations');
  assert.equal(application.sourceEventId, commandEvents.at(-1).eventId);
  assert.equal(countries[0].factions[0].factionAdmissionApplications.length, 1);
  assert.deepEqual(characters[0].territorialAffiliations, [],
    'submission creates one pending application only; it does not yet grant an A-layer identity');
  assert.equal(countries[0].factions[0].membershipRecords, undefined,
    'submission does not bypass B-layer membership approval');
  assert.equal(characters[0].professions.length, 0,
    'submission does not bypass the C-layer hiring contract');

  // The application was created by the protagonist, but the player may switch
  // protagonists before a reviewer acts. That must not downgrade this C approval
  // into an NPC/legacy path and bypass the mandatory interview.
  characters = characters.map(row => row.characterId === 'char:v432:applicant' ? { ...row, isProtagonist: false } : row);
  await assert.rejects(service.approveFactionAdmissionDimension({
    factionId: 'f:v432:government',
    applicationId: application.applicationId,
    dimension: 'C',
    reviewerCharacterId: 'char:v432:reviewer',
    requestId: 'request:v432:c-approval-without-interview',
  }), /PLAYER_JOB_INTERVIEW_REQUIRED_BEFORE_HIRING/);
  assert.equal(lastMutationInput.targetId, null,
    'admission approval targets a non-Character aggregate; applicant identity is validated separately to allow nested domain writes');
  assert.equal(lastMutationInput.expectedWorldVersion, undefined,
    'approval must let the authoritative boundary capture the current world version after its rollback snapshot is persisted');
  assert.equal(countries[0].factions[0].jobOpenings[0].openingsRemaining, 1,
    'C-layer approval without the protagonist interview must not consume a vacancy');
  assert.equal(characters[0].professions.length, 0,
    'C-layer approval without the protagonist interview must not create an employment contract');
  assert.equal(commandEvents.at(-1).status, 'rolled_back',
    'the missing-interview guard must fail inside the authoritative mutation boundary');
  characters = characters.map(row => row.characterId === 'char:v432:applicant' ? { ...row, isProtagonist: true } : row);

  const replay = await service.submitFactionAdmissionApplication({
    factionId: 'f:v432:government',
    applicantCharacterId: initialCharacter.characterId,
    requestId: 'request:v432:all-three',
    selection,
  });
  assert.equal(replay.applicationId, application.applicationId);
  assert.equal(countries[0].factions[0].factionAdmissionApplications.length, 1,
    'same durable request creates no duplicate A/B/C application record');

  await assert.rejects(service.submitFactionAdmissionApplication({
    factionId: 'f:v432:government',
    applicantCharacterId: initialCharacter.characterId,
    requestId: 'request:v432:second-pending',
    selection: {
      territorialOptionIds: [],
      requestMembership: true,
      jobOpeningIds: [],
      jobSkillIdByOpeningId: {},
      retainExistingTerritorialAffiliationIds: [],
      endExistingTerritorialAffiliationIds: [],
    },
  }), /PENDING_APPLICATION_ALREADY_EXISTS/);

  const commandCountBeforeNpcAttempt = commandEvents.length;
  characters = [...characters, { characterId: 'char:v432:npc', name: '世界 NPC', lifeStatus: 'alive', territorialAffiliations: [], professions: [], skills: [] }];
  await assert.rejects(service.submitFactionAdmissionApplication({
    factionId: 'f:v432:government', applicantCharacterId: 'char:v432:npc',
    requestId: 'request:v432:npc-application', selection,
  }), /FACTION_ADMISSION_PLAYER_ONLY/);
  assert.equal(commandEvents.length, commandCountBeforeNpcAttempt,
    'NPC cannot create an application command through the player-only admission path');

  const withdrawn = await service.withdrawFactionAdmissionApplication({
    factionId: 'f:v432:government',
    applicantCharacterId: initialCharacter.characterId,
    requestId: 'request:v432:withdraw',
    applicationId: application.applicationId,
  });
  assert.equal(withdrawn.status, 'withdrawn');
  assert.equal(countries[0].factions[0].factionAdmissionApplications[0].status, 'withdrawn');

  await assert.rejects(service.withdrawFactionAdmissionApplication({
    factionId: 'f:v432:government',
    applicantCharacterId: 'char:v432:outsider',
    requestId: 'request:v432:outsider-withdraw',
    applicationId: application.applicationId,
  }), /FACTION_ADMISSION_CHARACTER_NOT_FOUND/);

  const rejectionApplication = await service.submitFactionAdmissionApplication({
    factionId: 'f:v432:member-organization',
    applicantCharacterId: initialCharacter.characterId,
    requestId: 'request:v432:reject-target',
    selection: {
      territorialOptionIds: [], requestMembership: true, jobOpeningIds: [], jobSkillIdByOpeningId: {},
      retainExistingTerritorialAffiliationIds: [], endExistingTerritorialAffiliationIds: [],
    },
  });
  await service.rejectFactionAdmissionDimension({
    factionId: 'f:v432:member-organization', applicationId: rejectionApplication.applicationId,
    dimension: 'B', reviewerCharacterId: 'char:v432:reviewer', requestId: 'request:v432:reject-dimension',
  });
  assert.equal(lastMutationInput.targetId, null,
    'admission rejection targets a non-Character aggregate rather than passing the application ID as a Character target');
  assert.equal(lastMutationInput.expectedWorldVersion, undefined,
    'rejection must let the authoritative boundary capture the current world version after its rollback snapshot is persisted');

  characters = [{ ...characters[0], lifeStatus: 'deceased' }];
  await assert.rejects(service.submitFactionAdmissionApplication({
    factionId: 'f:v432:government',
    applicantCharacterId: initialCharacter.characterId,
    requestId: 'request:v432:deceased',
    selection,
  }), /DECEASED_APPLICANT/);

  const serviceSource = readFileSync(new URL('../services/factionAdmissionService.ts', import.meta.url), 'utf8');
  const panelSource = readFileSync(new URL('../components/FactionAdmissionPanel.tsx', import.meta.url), 'utf8');
  const screenSource = readFileSync(new URL('../components/FactionScreen.tsx', import.meta.url), 'utf8');
  const hireSource = readFileSync(new URL('../services/lcse/professionHireEntry.ts', import.meta.url), 'utf8');
  assert.ok(panelSource.includes('统一 A / B / C 准入申请'));
  assert.ok(panelSource.includes('主角专属直接应聘'));
  assert.ok(serviceSource.includes('FACTION_ADMISSION_PLAYER_ONLY'));
  assert.equal((serviceSource.match(/targetId: null/g) || []).length, 3,
    'single-dimension approval, atomic direct-entry approval and rejection all target a non-Character aggregate');
  const directEntrySource = serviceSource.slice(
    serviceSource.indexOf('export async function approveFactionAdmissionDirectEntry'),
    serviceSource.indexOf('export async function rejectFactionAdmissionDimension'),
  );
  assert.ok(directEntrySource.includes("origin: 'faction-admission:direct-entry-atomic-approval'"));
  assert.ok(directEntrySource.includes('approveFactionAdmissionDimension({')
    && directEntrySource.includes('createDirectEntryRequestId(requestId, dimension)'),
    'direct entry must nest the existing per-dimension authority checks under stable child command IDs');
  assert.equal((serviceSource.match(/resolveAdmissionApplicationApplicantCharacterId\(/g) || []).length, 4,
    'single-dimension approval, direct-entry approval and rejection each preflight the application-to-applicant Character reference in addition to the helper declaration');
  const approvalSource = serviceSource.slice(
    serviceSource.indexOf('export async function approveFactionAdmissionDimension'),
    serviceSource.indexOf('export async function rejectFactionAdmissionDimension'),
  );
  assert.doesNotMatch(approvalSource, /expectedWorldVersion:\\s*useGameStore\\.getState\\(\\)\\.worldVersion/,
    'nested A/B/C approvals must late-bind their world version after the parent transaction snapshot');
  assert.ok(hireSource.includes('input.characterId !== protagonist.characterId'), 'exceptional/direct hire entry remains protagonist-only');
  assert.ok(panelSource.includes('提交只创建待审批申请'));
  assert.ok(panelSource.includes('jobSkillIdByOpeningId'));
  assert.ok(panelSource.includes('retainExistingTerritorialAffiliationIds'));
  assert.ok(screenSource.includes('<FactionAdmissionPanel factionId={selectedFaction.id} applicantCharacterId={protagonist?.characterId} />'),
    'the explicit multi-dimensional application panel is reachable from the faction screen');
  assert.ok(serviceSource.includes("commandType: 'faction.admission.apply'"));
  assert.ok(serviceSource.includes("commandType: 'faction.admission.withdraw'"));
  assert.ok(serviceSource.includes('buildFactionAdmissionPlan'));
  assert.ok(serviceSource.includes('validateFactionAdmissionSelection'));
  assert.ok(serviceSource.includes('FACTION_ADMISSION_APPLICATION_READBACK_MISMATCH'));
  assert.ok(serviceSource.includes('FACTION_ADMISSION_WITHDRAW_READBACK_MISMATCH'));
  console.log('V432 explicit A/B/C pending admission submission, skill selection, idempotency and withdrawal — PASS');
} finally {
  Module._load = originalLoad;
}
