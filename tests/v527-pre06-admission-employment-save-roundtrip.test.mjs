import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const contract = require('../.test-build/domain/saveBundleContract.js');

const factionId = 'faction_pre06_separation';
const applicantMembership = 'char_pre06_member01';
const applicantEmployment = 'char_pre06_employee01';
const openingId = 'opening_pre06_employment_only';

const application = (applicantCharacterId, dimensionStatuses, selection, selectedDimensions) => ({
  schemaVersion: 1,
  applicationId: `application_${applicantCharacterId}`,
  requestId: `request_${applicantCharacterId}`,
  factionId,
  factionNameSnapshot: '独立审计宗门',
  applicantCharacterId,
  submittedAtWorldHours: 120,
  sourceEventId: `event_${applicantCharacterId}`,
  status: 'partially-approved',
  selectedDimensions,
  selection,
  dimensionStatuses,
  decisionHistory: [],
  selectedTerritorialOptions: [],
  ...(selection.requestMembership ? {
    selectedMembershipOption: {
      dimension: 'B',
      programKind: 'standard',
      programLabel: '正式成员申请',
      policyVersion: 1,
    },
  } : {}),
  selectedJobOptions: selection.jobOpeningIds.map(jobOpeningId => ({
    optionId: `option_${jobOpeningId}`,
    dimension: 'C',
    jobOpeningId,
    title: '正式职业岗位',
    skillTier: 1,
    gradeMode: 'legacy-ungraded',
    openingsRemaining: 1,
    eligibleSkills: [{ skillId: 'skill_pre06', skillName: '基础技能', tier: 1 }],
  })),
});

const memberOnlyApplication = application(applicantMembership,
  { A: 'pending', B: 'approved', C: 'pending' },
  {
    territorialOptionIds: [], requestMembership: true, jobOpeningIds: [],
    jobSkillIdByOpeningId: {}, retainExistingTerritorialAffiliationIds: [],
    endExistingTerritorialAffiliationIds: [],
  }, ['B']);

const employmentOnlyApplication = application(applicantEmployment,
  { A: 'pending', B: 'pending', C: 'approved' },
  {
    territorialOptionIds: [], requestMembership: false, jobOpeningIds: [openingId],
    jobSkillIdByOpeningId: { [openingId]: 'skill_pre06' },
    retainExistingTerritorialAffiliationIds: [], endExistingTerritorialAffiliationIds: [],
  }, ['C']);

const faction = {
  id: factionId,
  name: '独立审计宗门',
  tier: 1,
  description: 'PRE-06 persistence fixture',
  leader: '宗主',
  members: ['成员甲'],
  assets: {},
  diplomacy: [],
  jobOpenings: [{
    id: openingId, title: '正式职业岗位', active: true, openingsRemaining: 1,
    skillTier: 1, eligibleSkillIds: ['skill_pre06'],
  }],
  factionAdmissionApplications: [memberOnlyApplication, employmentOnlyApplication],
};

const characterEntity = (characterId, name, professions = []) => ({
  id: characterId,
  components: { character: {
    characterId, name, gender: '男性', equipment: {}, professions,
  } },
});

const activeEmploymentContract = {
  id: 'contract_pre06_employment_only',
  factionId,
  factionName: '独立审计宗门',
  jobOpeningId: openingId,
  title: '正式职业岗位',
  contractStatus: 'active',
  startDate: 120,
  salary: 100,
};

const modernData = {
  visualNovelWorldState_v2: JSON.stringify({
    state: { countries: [{
      id: 'country_pre06', name: '测试国', description: '',
      cities: [{ id: 'city_pre06', name: '测试城', description: '', population: 100,
        factions: [faction] }],
    }] },
    version: 1,
  }),
  visualNovelCharacterState_v10: JSON.stringify({
    state: {
      protagonistId: applicantMembership,
      ecsState: {
        [applicantMembership]: characterEntity(applicantMembership, '成员甲'),
        [applicantEmployment]: characterEntity(applicantEmployment, '雇员乙', [activeEmploymentContract]),
      },
    },
    version: 1,
  }),
};

const bundle = contract.createSaveBundle({
  data: modernData,
  gameSchemaVersion: contract.CURRENT_GAME_SCHEMA_VERSION,
});
const validated = contract.validateSaveBundle(bundle);
assert.equal(validated.ok, true, validated.error || 'PRE-06 combined admission/employment SaveBundle should validate');

const replacement = contract.createSaveReplacementData(validated.bundle);
const worldState = JSON.parse(replacement.visualNovelWorldState_v2).state;
const characterState = JSON.parse(replacement.visualNovelCharacterState_v10).state;
const restoredFaction = worldState.countries[0].cities[0].factions[0];
const restoredMemberApplication = restoredFaction.factionAdmissionApplications.find(row => row.applicantCharacterId === applicantMembership);
const restoredEmploymentApplication = restoredFaction.factionAdmissionApplications.find(row => row.applicantCharacterId === applicantEmployment);
const restoredMember = characterState.ecsState[applicantMembership].components.character;
const restoredEmployee = characterState.ecsState[applicantEmployment].components.character;

assert.deepEqual(restoredFaction.members, ['成员甲'],
  'B-layer membership remains represented by the faction membership roster');
assert.equal(restoredMemberApplication.dimensionStatuses.B, 'approved');
assert.equal(restoredMemberApplication.dimensionStatuses.C, 'pending');
assert.deepEqual(restoredMember.professions, [],
  'membership approval alone must not synthesize a profession/employment contract');

assert.equal(restoredEmploymentApplication.dimensionStatuses.B, 'pending');
assert.equal(restoredEmploymentApplication.dimensionStatuses.C, 'approved');
assert.equal(restoredFaction.members.includes('雇员乙'), false,
  'C-layer employment approval must not silently add the applicant to faction membership');
assert.equal(restoredEmployee.professions.length, 1);
assert.equal(restoredEmployee.professions[0].contractStatus, 'active');
assert.equal(restoredEmployee.professions[0].factionId, factionId);
assert.equal(restoredEmployee.professions[0].jobOpeningId, openingId);

const legacyWorldEnvelope = JSON.parse(modernData.visualNovelWorldState_v2);
const legacyFaction = legacyWorldEnvelope.state.countries[0].cities[0].factions[0];
delete legacyFaction.factionAdmissionApplications;
const legacyBundle = contract.createSaveBundle({
  data: {
    ...modernData,
    visualNovelWorldState_v2: JSON.stringify(legacyWorldEnvelope),
  },
  gameSchemaVersion: contract.CURRENT_GAME_SCHEMA_VERSION,
});
const legacyValidated = contract.validateSaveBundle(legacyBundle);
assert.equal(legacyValidated.ok, true,
  legacyValidated.error || 'legacy faction save without the new admission application ledger must remain importable');
const legacyReplacement = contract.createSaveReplacementData(legacyValidated.bundle);
const legacyRestoredFaction = JSON.parse(legacyReplacement.visualNovelWorldState_v2)
  .state.countries[0].cities[0].factions[0];
const legacyRestoredCharacters = JSON.parse(legacyReplacement.visualNovelCharacterState_v10).state.ecsState;
assert.equal(Object.prototype.hasOwnProperty.call(legacyRestoredFaction, 'factionAdmissionApplications'), false,
  'legacy save without the newer application ledger must not receive fabricated application records');
assert.deepEqual(legacyRestoredFaction.members, ['成员甲'],
  'legacy membership roster remains intact');
assert.equal(legacyRestoredCharacters[applicantEmployment].components.character.professions[0].factionId, factionId,
  'legacy employment contract remains intact and separate from the membership roster');

console.log('PRE-06/V527-01 admission vs employment legacy SaveBundle round-trip separation — PASS');
