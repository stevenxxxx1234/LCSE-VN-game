import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import Module from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const originalLoad = Module._load;

const faction = (id, name, extra = {}) => ({
  id, name, tier: 3, description: '', leader: '', members: [], memberCharacterIds: [],
  roleAssignments: [], enrollments: [], assets: { currency: 1000 }, diplomacy: [], ...extra,
});
const makeWorld = () => {
  const government = faction('f:v432:government', '北境政务机关', {
    membershipPolicy: {
      schemaVersion: 1, rulesetId: 'faction-membership-v1', enabled: true,
      organizationType: 'company', programKind: 'commercial-subscriber',
      tierRetention: 'highest-attained', attendanceSources: [],
      tiers: [
        { tier: 1, label: '会员一阶', description: '基础会员', allOf: {} },
        { tier: 2, label: '会员二阶', description: '消费会员', allOf: { lifetimeSpend: 100 } },
        { tier: 3, label: '会员三阶', description: '进阶会员', allOf: { lifetimeSpend: 500 } },
        { tier: 4, label: '会员四阶', description: '高级会员', allOf: { lifetimeSpend: 1000 } },
        { tier: 5, label: '会员五阶', description: '尊享会员', allOf: { lifetimeSpend: 2000 } },
      ],
    },
    positionPolicy: {
      schemaVersion: 1, rulesetId: 'faction-position-tier-v1', enabled: true,
      tierRetention: 'current-eligibility',
      initialTierByRoleKind: { leader: 3, owner: 3, controller: 3, manager: 3, supervisor: 3, executive: 3, custom: 1 },
      tiers: [
        { tier: 1, label: '初任', description: '基础', allOf: {} },
        { tier: 2, label: '熟练', description: '熟练', allOf: { contributionPoints: 100 } },
        { tier: 3, label: '资深', description: '资深', allOf: { contributionPoints: 300 } },
        { tier: 4, label: '核心', description: '核心', allOf: { contributionPoints: 600 } },
        { tier: 5, label: '领袖', description: '领袖', allOf: { contributionPoints: 1000 } },
      ],
    },
    jobOpenings: [{
      id: 'job:v432:operations', title: '行政运营专员', description: '行政运营岗位',
      active: true, openingsRemaining: 1, annualSalary: 1000,
      positionTier: 4, minimumSkillTier: 3,
      requiredSkillCategory: 'life_profession', requiredSkillSubCategory: 'operations',
      organizationPositionRoleKind: 'custom', organizationPositionTier: 1,
    }],
  });
  const armedForces = faction('f:v432:armed-forces', '北境防务组织');
  return [{
    id: 'country:v432:north', name: '北境共和国', description: '',
    territorialAuthority: {
      schemaVersion: 1,
      citizenshipIssuerFactionId: government.id,
      residencyIssuerFactionId: government.id,
      militaryRecruitmentAuthorityFactionId: government.id,
      militaryFactionIds: [armedForces.id],
    },
    factions: [government, armedForces],
    cities: [],
  }];
};

let countries = makeWorld();
let characters = [{
  characterId: 'char:v432:applicant',
  name: '准入申请者',
  lifeStatus: 'alive',
  territorialAffiliations: [],
  professions: [],
  skills: [{
    id: 'skill:v432:operations',
    name: '行政运营',
    category: 'life_profession',
    subCategory: 'operations',
    tier: 4,
  }],
}];
let worldVersion = 0;
let gameTimeInHours = 123;
let commandEvents = [];
let applicationSequence = 0;

const useWorldStore = { getState: () => ({
  countries,
  async _internal_setCountries(next) { countries = next; worldVersion += 1; },
}) };
const useCharacterStore = { getState: () => ({ getAllCharacters: () => characters }) };
const useGameStore = { getState: () => ({ worldVersion, gameTimeInHours }) };
const executeAuthoritativeMutation = async input => {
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
  if (request === '../stores/useWorldStore') return { useWorldStore };
  if (request === '../stores/useCharacterStore') return { useCharacterStore };
  if (request === '../stores/useGameStore') return { useGameStore };
  if (request === './authoritativeMutation') return { executeAuthoritativeMutation };
  return originalLoad.call(this, request, parent, isMain);
};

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
  }), /APPLICATION_NOT_FOUND/);

  characters = [{ ...characters[0], lifeStatus: 'deceased' }];
  await assert.rejects(service.submitFactionAdmissionApplication({
    factionId: 'f:v432:government',
    applicantCharacterId: initialCharacter.characterId,
    requestId: 'request:v432:deceased',
    selection,
  }), /DECEASED_APPLICANT/);

  const serviceSource = readFileSync(new URL('../services/factionAdmissionService.ts', import.meta.url), 'utf8');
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
