import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const catalog = require('../.test-build/domain/professionDefinitionCatalog.js');
const position = require('../.test-build/domain/factionPositionRules.js');
const issuerRules = require('../.test-build/domain/professionQualificationIssuerRegistry.js');
const service = require('../.test-build/services/professionQualificationAssessmentService.js');

const issuerId = 'faction:v521:service';
const candidateId = 'char_v521svcCandidate000';
const controllerId = 'char_v521svcController000';
const managerId = 'char_v521svcManager000';
const qualificationId = 'qualification.v521.service';
const professionSeed = catalog.getProfessionDefinitionByIdV1('profession.life.legal-services');
const profession = { ...professionSeed, definitionVersion: 1, lifecycle: 'active', qualificationIds: [qualificationId], courseIds: [], bookIds: [] };
const qualification = {
  schemaVersion: 1, definitionVersion: 1, id: qualificationId, displayName: 'Service qualification',
  description: 'Qualification for authoritative service test.', lifecycle: 'active',
  professionDefinitionId: profession.id, kind: 'professional-license', minimumCareerTier: 1,
  skillRequirements: [], prerequisiteQualificationIds: [], requiredCourseIds: [], requiredBookIds: [],
  minimumPracticeHours: 0,
  assessmentPolicy: { allowedAssessmentKinds: ['written-exam'], minimumScore: 75, minimumReviewerCount: 2 },
  issuerPolicy: { allowedIssuerKinds: ['school'], authorizedIssuerIds: [issuerId], requiresAccreditedIssuer: true },
  validityPolicy: { kind: 'permanent' },
  renewalPolicy: { allowed: false, minimumAssessmentScore: 75, requiredCourseIds: [] },
  provenance: { sourceKind: 'player-authored', sourceId: qualificationId, createdUnderSchemaVersion: 1 },
};
const professionDefinitionLibrary = { schemaVersion: 1, revision: 1, records: [{
  schemaVersion: 1, recordId: profession.id + '@1', changeKind: 'baseline', createdAtWorldHours: 0, definition: profession,
}] };
const professionQualificationLibrary = { schemaVersion: 1, revision: 1, records: [{
  schemaVersion: 1, recordId: qualificationId + '@1', changeKind: 'baseline', createdAtWorldHours: 0, definition: qualification,
}] };
const faction = {
  id: issuerId, name: 'Service Institute', tier: 1, description: '', leader: '', members: [],
  controllerCharacterId: controllerId,
  roleAssignments: [{
    characterId: managerId, characterName: 'Manager', roleKind: 'manager', title: 'Exam Director',
    organizationPositionTier: 3, highestOrganizationPositionTier: 3, organizationPositionPolicyVersion: 1,
    organizationPositionContributionPoints: 250, organizationPositionServiceHours: 100,
    organizationPositionAttendanceCount: 20,
  }],
  positionPolicy: position.createDefaultFactionPositionPolicy(),
  assets: { currency: 0 }, diplomacy: [],
};
const countries = [{ id: 'country:v521:service', name: 'Service Region', description: '', factions: [faction], cities: [] }];
const characters = [
  { characterId: candidateId, name: 'Candidate', lifeStatus: 'alive', professions: [] },
  { characterId: controllerId, name: 'Controller', lifeStatus: 'alive', professions: [] },
  { characterId: managerId, name: 'Manager', lifeStatus: 'alive', professions: [] },
];
let issuerRegistry = issuerRules.createEmptyProfessionQualificationIssuerRegistryStateV1();
issuerRegistry = issuerRules.appendProfessionQualificationIssuerRegistryEventV1(issuerRegistry, {
  action: 'register', issuerId, issuerKind: 'school', expectedRegistryRevision: 0,
  actorCharacterId: controllerId, atWorldHours: 1, reason: 'Register issuer', requestId: 'req:v521svc:register',
}, countries);
issuerRegistry = issuerRules.appendProfessionQualificationIssuerRegistryEventV1(issuerRegistry, {
  action: 'accredit', issuerId, expectedRegistryRevision: 1, expectedIssuerVersion: 1,
  actorCharacterId: controllerId, atWorldHours: 2, reason: 'Accredit issuer', requestId: 'req:v521svc:accredit',
}, countries);
let world = {
  countries, professionDefinitionLibrary, professionQualificationLibrary, professionQualificationIssuerRegistry: issuerRegistry,
  professionQualificationAssessmentLedger: { schemaVersion: 1, revision: 0, records: [] },
};
const commands = [];
const dependencies = {
  getWorldState: () => world,
  setWorldState: patch => { world = { ...world, ...patch }; },
  getCharacterState: () => ({ getAllCharacters: () => characters }),
  getWorldHours: () => 20,
  commitWorldCommand: async (commandType, origin, parameters, mutation) => {
    commands.push({ commandType, origin, parameters });
    return mutation();
  },
};
const input = {
  assessmentId: 'assessment:v521:service001', candidateCharacterId: candidateId,
  qualificationId, expectedQualificationDefinitionVersion: 1, expectedProfessionDefinitionVersion: 1,
  issuerId, assessmentKind: 'written-exam', score: 88, assessedAtWorldHours: 20,
  actorCharacterId: controllerId, reviewerCharacterIds: [controllerId, managerId],
  evidenceReferenceIds: ['paper:v521:service001'], expectedRevision: 0,
  requestId: 'request:v521:service001',
};
const saved = await service.recordProfessionQualificationAssessmentV1(input, dependencies);
assert.equal(saved.revision, 1);
assert.equal(world.professionQualificationAssessmentLedger.records[0].outcome, 'passed');
assert.equal(commands[0].commandType, 'world.profession-qualification-assessment.record');
assert.equal(commands[0].origin, 'world-store:profession-qualification-assessment');
assert.equal(commands[0].parameters.actorCharacterId, controllerId);
assert.equal('outcome' in commands[0].parameters, false, 'callers cannot submit a trusted pass/fail result');

const before = structuredClone(world.professionQualificationAssessmentLedger);
await assert.rejects(service.recordProfessionQualificationAssessmentV1({
  ...input, assessmentId: 'assessment:v521:service002', requestId: 'request:v521:service002',
}, {
  ...dependencies,
  commitWorldCommand: async () => { throw new Error('journal unavailable'); },
}), /journal unavailable/u);
assert.deepEqual(world.professionQualificationAssessmentLedger, before,
  'failed authoritative command leaves assessment ledger unchanged');

await assert.rejects(service.recordProfessionQualificationAssessmentV1({
  ...input, assessmentId: 'assessment:v521:service-readback', requestId: 'request:v521:service-readback',
}, {
  ...dependencies,
  setWorldState: () => {},
}), /WRITE_READBACK_MISMATCH/u);
assert.deepEqual(world.professionQualificationAssessmentLedger, before,
  'a missing authoritative write is rejected before the command boundary can commit');

await assert.rejects(service.recordProfessionQualificationAssessmentV1({
  ...input, assessmentId: 'assessment:v521:service003', requestId: 'request:v521:service003',
}, {
  ...dependencies,
  commitWorldCommand: async (_type, _origin, _parameters, mutation) => {
    world = { ...world, professionQualificationIssuerRegistry: {
      ...world.professionQualificationIssuerRegistry,
      revision: world.professionQualificationIssuerRegistry.revision + 1,
    } };
    return mutation();
  },
}), /CONTEXT_REVISION_CONFLICT/u);

console.log('PRE-09/V521-02 assessment service tests passed');
