import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const catalog = require('../.test-build/domain/professionDefinitionCatalog.js');
const rules = require('../.test-build/domain/professionQualificationRules.js');
const profession = catalog.getProfessionDefinitionByIdV1('profession.life.legal-services');
assert.ok(profession);

const activeProfession = {
  ...profession,
  definitionVersion: 2,
  lifecycle: 'active',
  qualificationIds: ['qualification.life.legal-services.license'],
  courseIds: ['course.life.legal-services.foundation'],
  bookIds: ['book.life.legal-services.practice'],
};
const definition = {
  schemaVersion: 1,
  definitionVersion: 1,
  id: 'qualification.life.legal-services.license',
  displayName: '法律服务专业资格',
  description: '证明持有人已经完成法律服务基础课程、专业实务研修和能力考核，具备相应的专业服务知识。',
  lifecycle: 'active',
  professionDefinitionId: activeProfession.id,
  kind: 'professional-license',
  minimumCareerTier: 1,
  skillRequirements: [{
    skillCategory: 'life_profession',
    skillSubCategory: '法律服务',
    minimumSkillTier: 5,
    skillNodeId: activeProfession.skillTree.nodes[0].nodeId,
  }],
  prerequisiteQualificationIds: [],
  requiredCourseIds: ['course.life.legal-services.foundation'],
  requiredBookIds: ['book.life.legal-services.practice'],
  minimumPracticeHours: 120,
  assessmentPolicy: {
    allowedAssessmentKinds: ['written-exam', 'portfolio-review'],
    minimumScore: 80,
    minimumReviewerCount: 2,
  },
  issuerPolicy: {
    allowedIssuerKinds: ['school', 'government'],
    authorizedIssuerIds: ['school.legal.accredited'],
    requiresAccreditedIssuer: true,
  },
  validityPolicy: {kind:'duration',durationWorldHours:8760},
  renewalPolicy: {allowed:true,minimumAssessmentScore:85,requiredCourseIds:['course.life.legal-services.foundation']},
  provenance: {
    sourceKind:'player-authored',
    sourceId:'qualification.life.legal-services.license',
    createdUnderSchemaVersion:1,
  },
};
assert.deepEqual(rules.validateProfessionQualificationDefinitionV1(definition,activeProfession),[]);
assert.deepEqual(rules.validateProfessionQualificationCatalogV1([definition],[activeProfession]),[]);

const makeEvidence = (patch={}) => ({
  skillEvidence:[{
    skillId:activeProfession.skillTree.nodes[0].nodeId,
    skillCategory:'life_profession',
    skillSubCategory:'法律服务',
    tier:5,
  }],
  completedCourses:[{
    courseId:'course.life.legal-services.foundation',
    completionReceiptId:'receipt.course.legal.001',
    completedAtWorldHours:400,
    courseVersion:1,
  }],
  completedBooks:[{
    bookId:'book.life.legal-services.practice',
    studyReceiptId:'receipt.book.legal.001',
    completedAtWorldHours:410,
    abilityId:'ability.life.legal-services',
  }],
  practiceHours:160,
  assessment:{
    assessmentId:'assessment.legal.001',
    kind:'written-exam',
    outcome:'passed',
    score:91,
    assessedAtWorldHours:420,
    reviewerIds:['reviewer.legal.one','reviewer.legal.two'],
  },
  prerequisiteCredentialIds:[],
  ...patch,
});
const issuer={
  kind:'school',
  issuerId:'school.legal.accredited',
  displayName:'法律专业学院',
  accredited:true,
};
const character={characterId:'character.legal.candidate',gender:'女性',lifeStatus:'alive',currentCareerTier:1};
const evaluate=(patch={})=>rules.evaluateProfessionQualificationEvidenceV1({
  definition,profession:activeProfession,character,issuer,evidence:makeEvidence(patch),
  existingCredentials:[],nowWorldHours:500,
});
const result=evaluate();
assert.equal(result.ok,true,result.errors.join('|'));
assert.match(result.evidenceFingerprint,/^[0-9a-f]{8}$/);

const credential=rules.createProfessionQualificationCredentialV1({
  credentialId:'credential:legal:001',
  requestId:'request:legal:issue001',
  issuedByCharacterId:'character.issuer.registry',
  definition,
  profession:activeProfession,
  character,
  issuer,
  evidence:makeEvidence(),
  existingCredentials:[],
  issuedAtWorldHours:500,
});
assert.equal(credential.status,'active');
assert.equal(credential.characterGenderAtIssue,'女性');
assert.equal(credential.careerTierAtIssue,1);
assert.equal(credential.expiresAtWorldHours,9260);
assert.equal(rules.resolveProfessionQualificationCredentialStatusV1(credential,501),'active');
assert.equal(rules.resolveProfessionQualificationCredentialStatusV1(credential,9260),'expired');
assert.deepEqual(rules.validateProfessionQualificationCredentialV1(credential),[]);
assert.equal(rules.resolveProfessionQualificationCredentialStatusV1({
  ...credential,evidence:{...credential.evidence,practiceHours:1},
},501),'invalid');
assert.equal(rules.resolveProfessionQualificationCredentialStatusV1({
  ...credential,careerTierAtIssue:5,
},501),'invalid','the issued career-grade snapshot is fingerprint-bound');

assert.equal(evaluate({completedCourses:[]}).ok,false);
assert.ok(evaluate({completedCourses:[]}).errors.includes('PROFESSION_QUALIFICATION:EVIDENCE_COURSE_MISSING:course.life.legal-services.foundation'));
assert.ok(evaluate({skillEvidence:[]}).errors.includes('PROFESSION_QUALIFICATION:EVIDENCE_SKILL_REQUIREMENT_MISSING:法律服务'));
assert.ok(rules.evaluateProfessionQualificationEvidenceV1({
  definition:{...definition,minimumCareerTier:2},profession:activeProfession,
  character:{...character,currentCareerTier:1},issuer,evidence:makeEvidence(),
  existingCredentials:[],nowWorldHours:500,
}).errors.includes('PROFESSION_QUALIFICATION:CAREER_TIER_EVIDENCE_INSUFFICIENT'));
assert.ok(evaluate({practiceHours:20}).errors.includes('PROFESSION_QUALIFICATION:EVIDENCE_PRACTICE_HOURS_INSUFFICIENT'));
assert.ok(evaluate({assessment:{...makeEvidence().assessment,score:79}}).errors.includes('PROFESSION_QUALIFICATION:EVIDENCE_ASSESSMENT_INVALID_OR_FAILED'));
assert.ok(rules.evaluateProfessionQualificationEvidenceV1({
  definition,profession:activeProfession,character,issuer:{...issuer,accredited:false},
  evidence:makeEvidence(),existingCredentials:[],nowWorldHours:500,
}).errors.includes('PROFESSION_QUALIFICATION:ISSUER_NOT_ACCREDITED'));
assert.ok(rules.evaluateProfessionQualificationEvidenceV1({
  definition,profession:activeProfession,character,issuer:{...issuer,issuerId:'school.other'},
  evidence:makeEvidence(),existingCredentials:[],nowWorldHours:500,
}).errors.includes('PROFESSION_QUALIFICATION:ISSUER_NOT_AUTHORIZED'));

const revoked=rules.revokeProfessionQualificationCredentialV1({
  credential,revokedAtWorldHours:600,revokedByCharacterId:'character.issuer.registry',
  reason:'经复核发现原始考核记录不完整，暂停该资格证明。',
  requestId:'request:legal:revoke001',
});
assert.equal(revoked.status,'revoked');
assert.equal(rules.resolveProfessionQualificationCredentialStatusV1(revoked,601),'revoked');
assert.deepEqual(rules.revokeProfessionQualificationCredentialV1({
  credential:revoked,revokedAtWorldHours:600,revokedByCharacterId:'character.issuer.registry',
  reason:'经复核发现原始考核记录不完整，暂停该资格证明。',
  requestId:'request:legal:revoke001',
}),revoked);
assert.throws(()=>rules.revokeProfessionQualificationCredentialV1({
  credential:revoked,revokedAtWorldHours:601,revokedByCharacterId:'character.issuer.registry',
  reason:'第二次撤销',requestId:'request:legal:revoke002',
}),/CREDENTIAL_ALREADY_REVOKED/);

const prerequisite = {...definition,id:'qualification.life.legal-services.advanced',definitionVersion:1,
  prerequisiteQualificationIds:['qualification.life.legal-services.license']};
const advancedProfession={...activeProfession,qualificationIds:[...activeProfession.qualificationIds,prerequisite.id]};
const catalogErrors=rules.validateProfessionQualificationCatalogV1([definition,prerequisite],[advancedProfession]);
assert.deepEqual(catalogErrors,[]);
const cycleA={...definition,id:'qualification.life.legal-services.a',prerequisiteQualificationIds:['qualification.life.legal-services.b']};
const cycleB={...definition,id:'qualification.life.legal-services.b',prerequisiteQualificationIds:['qualification.life.legal-services.a']};
const cycleProfession={...activeProfession,qualificationIds:[cycleA.id,cycleB.id]};
assert.ok(rules.validateProfessionQualificationCatalogV1([cycleA,cycleB],[cycleProfession])
  .includes('PROFESSION_QUALIFICATION_CATALOG:PREREQUISITE_CYCLE'));

const missingCourse={...definition,requiredCourseIds:['course.unknown']};
assert.ok(rules.validateProfessionQualificationDefinitionV1(missingCourse,activeProfession)
  .includes('PROFESSION_QUALIFICATION:COURSE_NOT_LINKED'));
const wrongTrack={...definition,skillRequirements:[{...definition.skillRequirements[0],skillCategory:'cultivation_profession'}]};
assert.ok(rules.validateProfessionQualificationDefinitionV1(wrongTrack,activeProfession)
  .includes('PROFESSION_QUALIFICATION:SKILL_TRACK_MISMATCH'));
const femaleProfession={...activeProfession,femaleOnly:true,entryRequirements:{...activeProfession.entryRequirements,genderEligibility:'female-only'}};
assert.ok(rules.evaluateProfessionQualificationEvidenceV1({
  definition,profession:femaleProfession,character:{...character,gender:'男性'},
  issuer,evidence:makeEvidence(),existingCredentials:[],nowWorldHours:500,
}).errors.includes('PROFESSION_QUALIFICATION:CHARACTER_GENDER_NOT_ELIGIBLE'));
assert.ok(rules.evaluateProfessionQualificationEvidenceV1({
  definition,profession:activeProfession,character,issuer,evidence:makeEvidence(),
  existingCredentials:[credential],nowWorldHours:501,
}).errors.includes('PROFESSION_QUALIFICATION:CREDENTIAL_ALREADY_ACTIVE'));
assert.ok(rules.evaluateProfessionQualificationEvidenceV1({
  definition,profession:{...activeProfession,lifecycle:'template'},character,issuer,evidence:makeEvidence(),
  existingCredentials:[],nowWorldHours:500,
}).errors.includes('PROFESSION_QUALIFICATION:NOT_ACTIVE_OR_PROFESSION_MISMATCH'));

const source=readFileSync(new URL('../domain/professionQualificationRules.ts',import.meta.url),'utf8');
assert.ok(source.includes('evaluateProfessionQualificationEvidenceV1'));
assert.ok(source.includes('createProfessionQualificationCredentialV1'));
assert.ok(source.includes('revokeProfessionQualificationCredentialV1'));
assert.ok(source.includes('validateProfessionQualificationCatalogV1'));
console.log('V475 profession qualification definitions, linked course/book/skill evidence, accredited issuer, issuance, expiry, prerequisite, revocation and catalog validation — PASS');
