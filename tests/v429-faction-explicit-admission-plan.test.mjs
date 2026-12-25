import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const admission = require('../.test-build/domain/factionAdmissionRules.js');
const membership = require('../.test-build/domain/factionMembershipRules.js');
const position = require('../.test-build/domain/factionPositionRules.js');

const characterId = 'char_v429_applicant';
const faction = (id, name, extra = {}) => ({
  id, name, tier: 3, description: '', leader: '', members: [], memberCharacterIds: [],
  roleAssignments: [], enrollments: [], assets: { currency: 10_000 }, diplomacy: [],
  ...extra,
});
const government = faction('faction:v429:north-government', '北境公共政务机关', {
  organizationType: 'government',
  membershipPolicy: membership.createDefaultFactionMembershipPolicy({
    organizationType: 'company',
    programKind: 'commercial-subscriber',
  }),
  positionPolicy: position.createDefaultFactionPositionPolicy(),
});
const armedForces = faction('faction:v429:north-forces', '北境防务组织', { organizationType: 'association' });
const registrar = faction('faction:v429:harbor-registrar', '海湾城居民登记处', { organizationType: 'government' });
const gradedOpening = {
  id: 'job:v429:government:custom',
  title: '行政运营专员',
  description: '负责日常行政运营',
  active: true,
  openingsRemaining: 1,
  annualSalary: 1_000,
  positionTier: 4,
  minimumSkillTier: 3,
  requiredSkillCategory: 'life_profession',
  requiredSkillSubCategory: '经营与管理',
  organizationPositionRoleKind: 'custom',
  organizationPositionTier: 1,
};
government.jobOpenings = [gradedOpening];

const world = [{
  id: 'country:v429:north',
  name: '北境共和国',
  description: '',
  territorialAuthority: {
    schemaVersion: 1,
    citizenshipIssuerFactionId: government.id,
    residencyIssuerFactionId: government.id,
    militaryRecruitmentAuthorityFactionId: government.id,
    militaryFactionIds: [armedForces.id],
  },
  factions: [government, armedForces],
  cities: [{
    id: 'city:v429:harbor',
    name: '海湾城',
    description: '',
    population: 50_000,
    parentRegionId: 'country:v429:north',
    territorialAuthority: {
      schemaVersion: 1,
      residencyIssuerFactionId: registrar.id,
    },
    factions: [registrar],
  }],
}, {
  id: 'country:v429:south',
  name: '南境联邦',
  description: '',
  factions: [faction('faction:v429:south-government', '南境政务机关')],
  cities: [],
}];

const priorSouth = {
  schemaVersion: 1,
  affiliationId: 'territorial-affiliation:v429:prior-south',
  territoryId: 'country:v429:south',
  territoryKind: 'country',
  territoryNameSnapshot: '南境联邦',
  kind: 'citizen',
  status: 'active',
  startedAtWorldHours: 10,
  sourceEventId: 'event:v429:prior-south',
};
const character = {
  characterId,
  name: '三层准入候选人',
  territorialAffiliations: [priorSouth],
  professions: [],
  skills: [{ id: 'skill:v429:operations', name: '行政运营', category: 'life_profession', subCategory: '经营与管理', tier: 4 }],
};

const plan = admission.buildFactionAdmissionPlan({
  worldCountries: world,
  factionId: government.id,
  character,
});
assert.equal(plan.errors.length, 0);
assert.equal(plan.factionName, government.name);
assert.ok(plan.territorial.some(row => row.kind === 'citizen' && row.territoryId === 'country:v429:north'));
assert.ok(plan.territorial.some(row => row.kind === 'resident' && row.territoryId === 'country:v429:north'));
assert.ok(plan.territorial.some(row => row.kind === 'military'
  && row.territoryId === 'country:v429:north' && row.militaryFactionId === armedForces.id));
assert.ok(!plan.territorial.some(row => row.kind === 'citizen' && row.territoryId === 'city:v429:harbor'),
  'citizenship is only available through a root Country jurisdiction');
assert.ok(!plan.territorial.some(row => row.kind === 'resident' && row.territoryId === 'city:v429:harbor'),
  'the Country government cannot offer a City residency registration delegated to another Faction');
const cityRegistrarPlan = admission.buildFactionAdmissionPlan({
  worldCountries: world,
  factionId: registrar.id,
  character,
});
assert.equal(cityRegistrarPlan.errors.length, 0);
assert.ok(cityRegistrarPlan.territorial.some(row => row.kind === 'resident'
  && row.territoryId === 'city:v429:harbor' && row.issuerFactionId === registrar.id),
  'city residency is available only in the explicit local registrar faction admission plan');
assert.equal(plan.membership.programKind, 'commercial-subscriber');
assert.equal(plan.membership.programLabel, '商业会员');
assert.equal(plan.jobs.length, 1);
assert.equal(plan.jobs[0].gradeMode, 'five-tier');
assert.equal(plan.jobs[0].organizationPositionTier, 1);
assert.equal(plan.existingActiveTerritorialAffiliations[0].affiliationId, priorSouth.affiliationId);

// Selecting all three dimensions is one explicit application contract, not an
// inference that every organization automatically offers all identity layers.
const allThree = admission.validateFactionAdmissionSelection(plan, {
  territorialOptionIds: [plan.territorial.find(row => row.kind === 'citizen') .optionId],
  requestMembership: true,
  jobOpeningIds: [gradedOpening.id],
  jobSkillIdByOpeningId: { [gradedOpening.id]: 'skill:v429:operations' },
  retainExistingTerritorialAffiliationIds: [priorSouth.affiliationId],
  endExistingTerritorialAffiliationIds: [],
  interviewerPreferenceText: '希望面试官熟悉运营流程与成本控制。',
});
assert.equal(allThree.ok, true);
assert.deepEqual(allThree.selectedDimensions, ['A', 'B', 'C']);
assert.deepEqual(allThree.retainedAffiliationIds, [priorSouth.affiliationId]);

// When an A-layer change is selected, the applicant must explicitly decide
// whether to retain or renounce every existing territorial identity.
const missingRetention = admission.validateFactionAdmissionSelection(plan, {
  territorialOptionIds: [plan.territorial.find(row => row.kind === 'citizen').optionId],
  requestMembership: false,
  jobOpeningIds: [],
  retainExistingTerritorialAffiliationIds: [],
  endExistingTerritorialAffiliationIds: [],
});
assert.equal(missingRetention.ok, false);
assert.ok(missingRetention.errors.includes('FACTION_ADMISSION_EXISTING_AFFILIATION_DECISION_REQUIRED'));

const explicitRenunciation = admission.validateFactionAdmissionSelection(plan, {
  territorialOptionIds: [plan.territorial.find(row => row.kind === 'citizen').optionId],
  requestMembership: false,
  jobOpeningIds: [],
  retainExistingTerritorialAffiliationIds: [],
  endExistingTerritorialAffiliationIds: [priorSouth.affiliationId],
});
assert.equal(explicitRenunciation.ok, true);
assert.deepEqual(explicitRenunciation.endedAffiliationIds, [priorSouth.affiliationId]);

// B/C-only applications leave all existing A-layer affiliations untouched and
// do not require unnecessary nationality-retention prompts.
const bAndCOnly = admission.validateFactionAdmissionSelection(plan, {
  territorialOptionIds: [],
  requestMembership: true,
  jobOpeningIds: [gradedOpening.id],
  jobSkillIdByOpeningId: { [gradedOpening.id]: 'skill:v429:operations' },
  retainExistingTerritorialAffiliationIds: [],
  endExistingTerritorialAffiliationIds: [],
});
assert.equal(bAndCOnly.ok, true);
assert.deepEqual(bAndCOnly.selectedDimensions, ['B', 'C']);

// Military discharge is never treated as voluntary renunciation.
const activeMilitary = {
  ...priorSouth,
  affiliationId: 'territorial-affiliation:v429:prior-military',
  kind: 'military',
  militaryFactionId: armedForces.id,
  sourceEventId: 'event:v429:prior-military',
};
const militaryPlan = admission.buildFactionAdmissionPlan({
  worldCountries: world,
  factionId: government.id,
  character: { ...character, territorialAffiliations: [activeMilitary] },
});
const militaryEnd = admission.validateFactionAdmissionSelection(militaryPlan, {
  territorialOptionIds: [militaryPlan.territorial.find(row => row.kind === 'citizen').optionId],
  requestMembership: false,
  jobOpeningIds: [],
  retainExistingTerritorialAffiliationIds: [],
  endExistingTerritorialAffiliationIds: [activeMilitary.affiliationId],
});
assert.ok(militaryEnd.errors.includes('FACTION_ADMISSION_MILITARY_DISCHARGE_REQUIRES_AUTHORITY'));

// A non-territorial collective may expose B/C but never A unless a real explicit
// territory issuer policy points to that exact FactionId.
const association = faction('faction:v429:association', '星河协会', {
  organizationType: 'association',
  membershipPolicy: membership.createDefaultFactionMembershipPolicy({
    organizationType: 'association',
    programKind: 'generic-member',
  }),
  positionPolicy: position.createDefaultFactionPositionPolicy(),
});
const associationOpening = {
  ...gradedOpening,
  id: 'job:v429:association:custom',
  title: '会员活动运营专员',
};
association.jobOpenings = [associationOpening];
const associationWorld = [{
  id: 'country:v429:association-region',
  name: '星河辖区',
  description: '',
  factions: [association],
  cities: [],
}];
const associationPlan = admission.buildFactionAdmissionPlan({
  worldCountries: associationWorld,
  factionId: association.id,
  character: { characterId, professions: [], skills: [{ id: 'skill:v429:operations', name: '行政运营', category: 'life_profession', subCategory: '经营与管理', tier: 4 }] },
});
assert.equal(associationPlan.territorial.length, 0);
assert.ok(associationPlan.membership);
assert.equal(associationPlan.jobs.length, 1);
assert.deepEqual(admission.validateFactionAdmissionSelection(associationPlan, {
  territorialOptionIds: [],
  requestMembership: true,
  jobOpeningIds: [associationOpening.id],
  jobSkillIdByOpeningId: { [associationOpening.id]: 'skill:v429:operations' },
  retainExistingTerritorialAffiliationIds: [],
  endExistingTerritorialAffiliationIds: [],
}).selectedDimensions, ['B', 'C']);

// A company that has not opted into the B-layer membership program retains
// C-only admission; a legacy members[] name list is not converted into B.
const company = faction('faction:v429:company', '明辉贸易公司', {
  organizationType: 'company',
  members: ['旧档姓名会员'],
  jobOpenings: [{
    ...gradedOpening,
    id: 'job:v429:company:legacy',
    title: '销售专员',
    organizationPositionRoleKind: undefined,
    organizationPositionTier: undefined,
  }],
});
const companyWorld = [{
  id: 'country:v429:company-region',
  name: '商贸辖区',
  description: '',
  factions: [company],
  cities: [],
}];
const companyPlan = admission.buildFactionAdmissionPlan({
  worldCountries: companyWorld,
  factionId: company.id,
  character: { characterId, professions: [], skills: [{ id: 'skill:v429:operations', name: '行政运营', category: 'life_profession', subCategory: '经营与管理', tier: 4 }] },
});
assert.equal(companyPlan.territorial.length, 0);
assert.equal(companyPlan.membership, undefined);
assert.equal(companyPlan.jobs.length, 1);
assert.equal(companyPlan.jobs[0].gradeMode, 'legacy-ungraded');
assert.ok(companyPlan.warnings.some(row => row.includes('旧版 C 层招聘岗位')));
const companySelection = admission.validateFactionAdmissionSelection(companyPlan, {
  territorialOptionIds: [],
  requestMembership: false,
  jobOpeningIds: [companyPlan.jobs[0].jobOpeningId],
  jobSkillIdByOpeningId: { [companyPlan.jobs[0].jobOpeningId]: 'skill:v429:operations' },
  retainExistingTerritorialAffiliationIds: [],
  endExistingTerritorialAffiliationIds: [],
});
assert.equal(companySelection.ok, true);
assert.deepEqual(companySelection.selectedDimensions, ['C']);
// The C dimension remains independently valid when the combined plan carries
// unrelated A-layer territorial or B-layer membership-policy errors.
const isolatedC = admission.validateFactionAdmissionCSelection({
  ...companyPlan,
  errors: ['A_LAYER_TERRITORIAL_REFERENCE_UNRESOLVED', 'B_LAYER_MEMBERSHIP_POLICY_INVALID'],
}, {
  jobOpeningIds: [companyPlan.jobs[0].jobOpeningId],
  jobSkillIdByOpeningId: { [companyPlan.jobs[0].jobOpeningId]: 'skill:v429:operations' },
  interviewerPreferenceText: '希望面试官熟悉企业运营流程。',
});
assert.equal(isolatedC.ok, true);
assert.equal(isolatedC.selectedJobs.length, 1);
assert.deepEqual(isolatedC.errors, []);
// Admission diagnostics are scoped by A/B/C. An error in one layer must not
// make otherwise-valid independent dimensions unavailable.
const dimensionScopedCompanyPlan = {
  ...companyPlan,
  errors: ['A_LAYER_REFERENCE_INVALID', 'B_LAYER_POLICY_INVALID'],
  dimensionErrors: {
    A: ['A_LAYER_REFERENCE_INVALID'],
    B: ['B_LAYER_POLICY_INVALID'],
    C: [],
  },
};
const cOnlyWithAbErrors = admission.validateFactionAdmissionSelection(dimensionScopedCompanyPlan, {
  territorialOptionIds: [],
  requestMembership: false,
  jobOpeningIds: [companyPlan.jobs[0].jobOpeningId],
  jobSkillIdByOpeningId: { [companyPlan.jobs[0].jobOpeningId]: 'skill:v429:operations' },
  retainExistingTerritorialAffiliationIds: [],
  endExistingTerritorialAffiliationIds: [],
});
assert.equal(cOnlyWithAbErrors.ok, true);
assert.deepEqual(cOnlyWithAbErrors.selectedDimensions, ['C']);
assert.deepEqual(cOnlyWithAbErrors.errors, []);
const bAndCWithAError = admission.validateFactionAdmissionSelection({
  ...associationPlan,
  errors: ['A_LAYER_REFERENCE_INVALID'],
  dimensionErrors: { A: ['A_LAYER_REFERENCE_INVALID'], B: [], C: [] },
}, {
  territorialOptionIds: [],
  requestMembership: true,
  jobOpeningIds: [associationOpening.id],
  jobSkillIdByOpeningId: { [associationOpening.id]: 'skill:v429:operations' },
  retainExistingTerritorialAffiliationIds: [],
  endExistingTerritorialAffiliationIds: [],
});
assert.equal(bAndCWithAError.ok, true);
assert.deepEqual(bAndCWithAError.selectedDimensions, ['B', 'C']);
const aSelectionWithAError = admission.validateFactionAdmissionSelection({
  ...plan,
  errors: ['A_LAYER_REFERENCE_INVALID'],
  dimensionErrors: { A: ['A_LAYER_REFERENCE_INVALID'], B: [], C: [] },
}, {
  territorialOptionIds: [plan.territorial.find(row => row.kind === 'citizen').optionId],
  requestMembership: false,
  jobOpeningIds: [],
  retainExistingTerritorialAffiliationIds: [priorSouth.affiliationId],
  endExistingTerritorialAffiliationIds: [],
});
assert.equal(aSelectionWithAError.ok, false);
assert.ok(aSelectionWithAError.errors.includes('A_LAYER_REFERENCE_INVALID'));
const cSelectionWithCError = admission.validateFactionAdmissionCSelection({
  ...companyPlan,
  errors: ['C_LAYER_OPENING_INVALID'],
  dimensionErrors: { A: [], B: [], C: ['C_LAYER_OPENING_INVALID'] },
}, {
  jobOpeningIds: [companyPlan.jobs[0].jobOpeningId],
  jobSkillIdByOpeningId: { [companyPlan.jobs[0].jobOpeningId]: 'skill:v429:operations' },
});
assert.equal(cSelectionWithCError.ok, false);
assert.ok(cSelectionWithCError.errors.includes('C_LAYER_OPENING_INVALID'));


// Existing membership, contract and already-active A identity cannot be
// duplicated by the plan. It must leave the relevant dimension unchanged.
const existingCompanyMember = {
  ...association,
  memberCharacterIds: [characterId],
};
const existingPlan = admission.buildFactionAdmissionPlan({
  worldCountries: [{ ...associationWorld[0], factions: [existingCompanyMember] }],
  factionId: association.id,
  character: { characterId, professions: [{ id: 'profession:v429:existing', employerFactionId: association.id, contractStatus: 'active', jobOpeningId: associationOpening.id }], skills: [] },
});
assert.equal(existingPlan.existingActiveMembership, true);
assert.ok(admission.validateFactionAdmissionSelection(existingPlan, {
  territorialOptionIds: [],
  requestMembership: true,
  jobOpeningIds: [associationOpening.id],
  retainExistingTerritorialAffiliationIds: [],
  endExistingTerritorialAffiliationIds: [],
}).errors.includes('FACTION_ADMISSION_MEMBERSHIP_ALREADY_ACTIVE'));
assert.ok(admission.validateFactionAdmissionSelection(existingPlan, {
  territorialOptionIds: [],
  requestMembership: false,
  jobOpeningIds: [associationOpening.id],
  jobSkillIdByOpeningId: { [associationOpening.id]: 'skill:v429:operations' },
  retainExistingTerritorialAffiliationIds: [],
  endExistingTerritorialAffiliationIds: [],
}).errors.includes('FACTION_ADMISSION_JOB_CONTRACT_ALREADY_ACTIVE'));

assert.ok(admission.validateFactionAdmissionSelection(plan, {
  territorialOptionIds: [plan.territorial.find(row => row.kind === 'citizen').optionId],
  requestMembership: 'yes',
  jobOpeningIds: [],
  retainExistingTerritorialAffiliationIds: [],
  endExistingTerritorialAffiliationIds: [],
}).errors.includes('FACTION_ADMISSION_MEMBERSHIP_SELECTION_INVALID'));

assert.ok(admission.validateFactionAdmissionSelection(plan, {
  territorialOptionIds: [], requestMembership: false, jobOpeningIds: [gradedOpening.id],
  jobSkillIdByOpeningId: { [gradedOpening.id]: 'skill:v429:operations' },
  retainExistingTerritorialAffiliationIds: [], endExistingTerritorialAffiliationIds: [],
  interviewerPreferenceText: 'x'.repeat(1201),
}).errors.includes('FACTION_ADMISSION_INTERVIEW_PREFERENCE_INVALID'));

assert.ok(admission.validateFactionAdmissionSelection(plan, {
  territorialOptionIds: [], requestMembership: true, jobOpeningIds: [],
  retainExistingTerritorialAffiliationIds: [], endExistingTerritorialAffiliationIds: [],
  interviewerPreferenceText: '希望面试官熟悉运营。',
}).errors.includes('FACTION_ADMISSION_INTERVIEW_PREFERENCE_WITHOUT_C_APPLICATION'));

assert.ok(admission.validateFactionAdmissionSelection(plan, {
  territorialOptionIds: [], requestMembership: false, jobOpeningIds: [gradedOpening.id],
  jobSkillIdByOpeningId: { [gradedOpening.id]: 'skill:v429:operations' },
  retainExistingTerritorialAffiliationIds: [], endExistingTerritorialAffiliationIds: [],
  interviewerPreferenceText: '妖兽背景面试官',
}).errors.includes('FACTION_ADMISSION_INTERVIEW_PREFERENCE_CONTENT_FORBIDDEN'));

console.log('V429 explicit A/B/C admission plan, territorial issuer scoping, B policy, C openings, nationality retention and no automatic migration — PASS');
