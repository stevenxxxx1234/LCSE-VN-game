import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const catalog = require('../.test-build/domain/professionDefinitionCatalog.js');
const position = require('../.test-build/domain/factionPositionRules.js');
const professionLibraryModule = require('../.test-build/domain/professionDefinitionLibrary.js');
const qualificationLibraryModule = require('../.test-build/domain/professionQualificationLibrary.js');
const issuerRules = require('../.test-build/domain/professionQualificationIssuerRegistry.js');
const ledger = require('../.test-build/domain/professionQualificationAssessmentLedger.js');

const issuerId = 'faction:v521:issuer';
const candidateId = 'char_v521candidate000';
const controllerId = 'char_v521controller000';
const managerId = 'char_v521manager000';
const otherId = 'char_v521otherreviewer00';
const qualificationId = 'qualification.v521.professional';
const professionSeed = catalog.getProfessionDefinitionByIdV1('profession.life.legal-services');
assert.ok(professionSeed);
const professionId = 'profession.custom.v521';
const professionDraft = {
  ...professionSeed, id: professionId, definitionVersion: 1, lifecycle: 'template',
  qualificationIds: [qualificationId], courseIds: [], bookIds: [],
  provenance: { sourceKind: 'player-authored', sourceId: professionId, createdUnderCatalogVersion: 1 },
};
let professionDefinitionLibrary = professionLibraryModule.createProfessionDefinitionV1(
  professionLibraryModule.createEmptyProfessionDefinitionLibraryStateV1(),
  { definition: professionDraft, source: 'manual', createdAtWorldHours: 0 },
);
professionDefinitionLibrary = {
  ...professionDefinitionLibrary,
  records: professionDefinitionLibrary.records.map(row => ({
    ...row, definition: { ...row.definition, lifecycle: 'active' },
  })),
};
const professions = professionLibraryModule.resolveCurrentProfessionDefinitionCatalogV1(professionDefinitionLibrary);
const profession = professions.find(row => row.id === professionId);
assert.ok(profession);
const qualificationDraft = {
  schemaVersion: 1, definitionVersion: 1, id: qualificationId,
  displayName: 'V521 Professional Qualification',
  description: 'A qualification used to verify authoritative assessment provenance.',
  lifecycle: 'draft', professionDefinitionId: profession.id, kind: 'professional-license',
  minimumCareerTier: 1, skillRequirements: [], prerequisiteQualificationIds: [],
  requiredCourseIds: [], requiredBookIds: [], minimumPracticeHours: 0,
  assessmentPolicy: {
    allowedAssessmentKinds: ['written-exam', 'practical-exam'],
    minimumScore: 80, minimumReviewerCount: 2,
  },
  issuerPolicy: {
    allowedIssuerKinds: ['school'], authorizedIssuerIds: [issuerId], requiresAccreditedIssuer: true,
  },
  validityPolicy: { kind: 'permanent' },
  renewalPolicy: { allowed: false, minimumAssessmentScore: 80, requiredCourseIds: [] },
  provenance: {
    sourceKind: 'player-authored', sourceId: qualificationId, createdUnderSchemaVersion: 1,
  },
};
let professionQualificationLibrary = qualificationLibraryModule.createProfessionQualificationDefinitionV1(
  qualificationLibraryModule.createEmptyProfessionQualificationLibraryStateV1(),
  professions,
  { definition: qualificationDraft, source: 'manual', createdAtWorldHours: 0 },
);
professionQualificationLibrary = qualificationLibraryModule.activateProfessionQualificationDefinitionV1({
  state: professionQualificationLibrary, professions, qualificationId, expectedVersion: 1,
  actorCharacterId: controllerId, activatedAtWorldHours: 3,
});
const qualification = qualificationLibraryModule.resolveCurrentProfessionQualificationCatalogV1(
  professionQualificationLibrary, professions,
).find(row => row.id === qualificationId);
assert.ok(qualification);
const faction = {
  id: issuerId,
  name: 'V521 Accredited Institute',
  tier: 1,
  description: '',
  leader: '',
  members: [],
  controllerCharacterId: controllerId,
  roleAssignments: [{
    characterId: managerId,
    characterName: 'V521 Manager',
    roleKind: 'manager',
    title: 'Assessment Director',
    organizationPositionTier: 3,
    highestOrganizationPositionTier: 3,
    organizationPositionPolicyVersion: 1,
    organizationPositionContributionPoints: 250,
    organizationPositionServiceHours: 100,
    organizationPositionAttendanceCount: 20,
  }],
  positionPolicy: position.createDefaultFactionPositionPolicy(),
  assets: { currency: 0 },
  diplomacy: [],
};
const countries = [{
  id: 'country:v521',
  name: 'V521 Region',
  description: '',
  factions: [faction],
  cities: [],
}];
const characters = [
  { characterId: candidateId, name: 'Candidate', lifeStatus: 'alive', professions: [] },
  { characterId: controllerId, name: 'Controller', lifeStatus: 'alive', professions: [] },
  { characterId: managerId, name: 'Manager', lifeStatus: 'alive', professions: [] },
  { characterId: otherId, name: 'Unauthorized', lifeStatus: 'alive', professions: [] },
];
let issuerRegistry = issuerRules.createEmptyProfessionQualificationIssuerRegistryStateV1();
issuerRegistry = issuerRules.appendProfessionQualificationIssuerRegistryEventV1(issuerRegistry, {
  action: 'register',
  issuerId,
  issuerKind: 'school',
  expectedRegistryRevision: 0,
  actorCharacterId: controllerId,
  atWorldHours: 1,
  reason: 'Register assessment issuer',
  requestId: 'req:v521:issuer-register',
}, countries);
issuerRegistry = issuerRules.appendProfessionQualificationIssuerRegistryEventV1(issuerRegistry, {
  action: 'accredit',
  issuerId,
  expectedRegistryRevision: 1,
  expectedIssuerVersion: 1,
  actorCharacterId: controllerId,
  atWorldHours: 2,
  reason: 'Accredit assessment issuer',
  requestId: 'req:v521:issuer-accredit',
}, countries);

const context = {
  countries,
  characters,
  professionDefinitionLibrary,
  professionQualificationLibrary,
  professionQualificationIssuerRegistry: issuerRegistry,
};
const reviewerOptions = ledger.resolveProfessionQualificationAssessmentReviewerOptionsV1(
  countries, characters, issuerId, candidateId,
);
assert.deepEqual(reviewerOptions.map(row => row.reviewerCharacterId), [controllerId, managerId]);
assert.ok(reviewerOptions.every(row => row.issuerFactionId === issuerId));

const empty = ledger.createEmptyProfessionQualificationAssessmentLedgerV1();
const input = {
  assessmentId: 'assessment:v521:001',
  candidateCharacterId: candidateId,
  qualificationId,
  expectedQualificationDefinitionVersion: 2,
  expectedProfessionDefinitionVersion: 1,
  issuerId,
  assessmentKind: 'written-exam',
  score: 91,
  assessedAtWorldHours: 10,
  nowWorldHours: 10,
  actorCharacterId: controllerId,
  reviewerCharacterIds: [controllerId, managerId],
  evidenceReferenceIds: ['assessment-paper:v521:001'],
  expectedRevision: 0,
  requestId: 'request:v521:assessment001',
};

const passed = ledger.appendProfessionQualificationAssessmentEventV1(empty, input, context);
assert.equal(passed.revision, 1);
assert.equal(passed.records[0].outcome, 'passed',
  'the result is derived from the immutable minimum-score policy, not accepted from the caller');
assert.equal(passed.records[0].minimumScore, 80);
assert.equal(passed.records[0].reviewerAuthority.length, 2);
assert.ok(passed.records[0].reviewerAuthority.every(row => row.issuerFactionId === issuerId));
assert.deepEqual(ledger.validateProfessionQualificationAssessmentLedgerV1(passed, context), []);
assert.deepEqual(ledger.appendProfessionQualificationAssessmentEventV1(passed, input, context), passed,
  'same request is idempotent');

const evidence = ledger.toProfessionQualificationAssessmentEvidenceV1(passed.records[0]);
assert.deepEqual(evidence, {
  assessmentId: input.assessmentId,
  kind: 'written-exam',
  outcome: 'passed',
  score: 91,
  assessedAtWorldHours: 10,
  reviewerIds: [controllerId, managerId],
});

const failed = ledger.appendProfessionQualificationAssessmentEventV1(empty, {
  ...input,
  assessmentId: 'assessment:v521:002',
  score: 79,
  requestId: 'request:v521:assessment002',
}, context);
assert.equal(failed.records[0].outcome, 'failed',
  'below-threshold results are retained as failed evidence rather than silently discarded');

assert.throws(() => ledger.appendProfessionQualificationAssessmentEventV1(empty, {
  ...input,
  actorCharacterId: otherId,
}, context), /REVIEWERS_INVALID/u, 'the acting reviewer must be in the reviewer set');
assert.throws(() => ledger.appendProfessionQualificationAssessmentEventV1(empty, {
  ...input,
  reviewerCharacterIds: [controllerId, candidateId],
}, context), /CANDIDATE_CANNOT_REVIEW/u);
assert.throws(() => ledger.appendProfessionQualificationAssessmentEventV1(empty, {
  ...input,
  reviewerCharacterIds: [controllerId, otherId],
}, context), /REVIEWER_NOT_AUTHORIZED/u);
const lowTierCountries = structuredClone(countries);
lowTierCountries[0].factions[0].roleAssignments[0].organizationPositionTier = 2;
assert.throws(() => ledger.appendProfessionQualificationAssessmentEventV1(empty, input, {
  ...context, countries: lowTierCountries,
}), /REVIEWER_(?:NOT_AUTHORIZED|ROLE_INSUFFICIENT)/u, 'manager reviewers need a currently enabled qualifying position tier');
assert.throws(() => ledger.appendProfessionQualificationAssessmentEventV1(empty, {
  ...input,
  reviewerCharacterIds: [controllerId],
}, context), /REVIEWER_COUNT_INSUFFICIENT/u);
assert.throws(() => ledger.appendProfessionQualificationAssessmentEventV1(empty, {
  ...input,
  assessmentKind: 'portfolio-review',
}, context), /KIND_NOT_ALLOWED/u);
assert.throws(() => ledger.appendProfessionQualificationAssessmentEventV1(empty, {
  ...input,
  expectedQualificationDefinitionVersion: 3,
}, context), /DEFINITION_VERSION_CONFLICT/u);
assert.throws(() => ledger.appendProfessionQualificationAssessmentEventV1(empty, {
  ...input,
  evidenceReferenceIds: [],
}, context), /INPUT_INVALID/u);
assert.throws(() => ledger.appendProfessionQualificationAssessmentEventV1(empty, {
  ...input,
  evidenceReferenceIds: [123],
}, context), /EVIDENCE_REFERENCES_INVALID/u, 'non-string references are not coerced into valid IDs');
assert.throws(() => ledger.appendProfessionQualificationAssessmentEventV1(empty, {
  ...input,
  evidenceReferenceIds: Array.from({ length: 33 }, (_, index) => `evidence:v521:${index}`),
}, context), /EVIDENCE_REFERENCES_INVALID/u, 'evidence reference payload is bounded');
assert.throws(() => ledger.appendProfessionQualificationAssessmentEventV1(empty, {
  ...input,
  assessmentId: 123,
}, context), /INPUT_INVALID/u, 'non-string assessment IDs fail closed');
assert.throws(() => ledger.appendProfessionQualificationAssessmentEventV1(empty, {
  ...input,
  evidenceReferenceIds: ['Cthulhu-paper:v521'],
}, context), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION',
'global content prohibitions also apply to assessment evidence reference strings');
assert.throws(() => ledger.appendProfessionQualificationAssessmentEventV1(empty, {
  ...input,
  reviewerCharacterIds: [managerId, managerId],
}, context), /REVIEWERS_INVALID/u);
assert.throws(() => ledger.appendProfessionQualificationAssessmentEventV1(empty, {
  ...input,
  reviewerCharacterIds: [controllerId, managerId, 'char_v521reviewer003', 'char_v521reviewer004',
    'char_v521reviewer005', 'char_v521reviewer006', 'char_v521reviewer007', 'char_v521reviewer008',
    'char_v521reviewer009'],
}, context), /REVIEWERS_INVALID/u, 'reviewer payload is bounded before identity resolution');

const tampered = structuredClone(passed);
tampered.records[0].outcome = 'failed';
assert.ok(ledger.validateProfessionQualificationAssessmentLedgerV1(tampered, context)
  .some(error => error.includes('RECORD_INVALID')));
const tamperedReviewerAuthority = structuredClone(passed);
tamperedReviewerAuthority.records[0].reviewerAuthority[1].positionTiers = [];
assert.ok(ledger.validateProfessionQualificationAssessmentLedgerV1(tamperedReviewerAuthority, context)
  .some(error => error.includes('REVIEWER_AUTHORITY_INVALID')),
'persisted reviewer authority cannot claim managerial authority without a qualifying position tier');

const conflict = { ...input, score: 90 };
assert.throws(() => ledger.appendProfessionQualificationAssessmentEventV1(passed, conflict, context),
  /REQUEST_ID_CONFLICT/u);

const suspended = issuerRules.appendProfessionQualificationIssuerRegistryEventV1(issuerRegistry, {
  action: 'suspend',
  issuerId,
  expectedRegistryRevision: 2,
  expectedIssuerVersion: 2,
  actorCharacterId: controllerId,
  atWorldHours: 11,
  reason: 'Suspend issuer for review',
  requestId: 'req:v521:issuer-suspend',
}, countries);
assert.throws(() => ledger.appendProfessionQualificationAssessmentEventV1(empty, input, {
  ...context,
  professionQualificationIssuerRegistry: suspended,
}), /ISSUER_POLICY_REJECTED/u);

console.log('PRE-09/V521-01 assessment ledger tests passed');
