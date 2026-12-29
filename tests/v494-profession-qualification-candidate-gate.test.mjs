import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require=createRequire(import.meta.url);
const evaluator=require('../.test-build/domain/professionJobProfileCandidateEligibility.js');
const catalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const defs=require('../.test-build/domain/professionDefinitionLibrary.js');
const profiles=require('../.test-build/domain/professionJobProfileLibrary.js');
const qualificationRules=require('../.test-build/domain/professionQualificationRules.js');
const {SkillType}=require('../.test-build/types.js');
const seed=catalog.PROFESSION_DEFINITION_CATALOG_V1.find(x=>x.id==='profession.life.legal-services');
assert.ok(seed);
const professionId='profession.custom.v494',profileId='job-profile.custom.v494';
const qualificationId='qualification.custom.v494',issuerId='school.custom.v494';
const node=seed.skillTree.nodes.find(x=>x.skillCategory==='life_profession');
assert.ok(node);
const ownerDefinition={...structuredClone(seed),id:professionId,definitionVersion:1,lifecycle:'template',
 provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1},
 jobProfileIds:[profileId],qualificationIds:[qualificationId],courseIds:['course.custom.v494'],
 bookIds:['book.custom.v494'],toolIds:[],facilityIds:[],entryRequirements:{
  ...structuredClone(seed.entryRequirements),genderEligibility:'any',requiredSkillNodeIds:[],
  requiredQualificationIds:[qualificationId],prerequisiteProfessionDefinitionIds:[],
  minimumAptitudeTier:undefined,minimumCultivationTier:undefined
 },skillTree:{nodes:[{...structuredClone(node),prerequisiteNodeIds:[]}]}};
const ownerState=defs.createProfessionDefinitionV1(defs.createEmptyProfessionDefinitionLibraryStateV1(),{
 definition:ownerDefinition,source:'manual',createdAtWorldHours:100
});
const activeProfession={...ownerDefinition,lifecycle:'active'};
const qualification={
 schemaVersion:1,definitionVersion:1,id:qualificationId,displayName:'法律专业资格证',
 description:'完成法律知识课程、实务研修和考核后颁发的专业资格证明。',
 lifecycle:'active',professionDefinitionId:professionId,kind:'professional-license',minimumCareerTier:1,
 skillRequirements:[{skillCategory:'life_profession',skillSubCategory:'法律服务',minimumSkillTier:5,skillNodeId:node.nodeId}],
 prerequisiteQualificationIds:[],requiredCourseIds:['course.custom.v494'],requiredBookIds:['book.custom.v494'],
 minimumPracticeHours:120,assessmentPolicy:{allowedAssessmentKinds:['written-exam'],minimumScore:80,minimumReviewerCount:2},
 issuerPolicy:{allowedIssuerKinds:['school'],authorizedIssuerIds:[issuerId],requiresAccreditedIssuer:true},
 validityPolicy:{kind:'duration',durationWorldHours:8760},
 renewalPolicy:{allowed:true,minimumAssessmentScore:85,requiredCourseIds:['course.custom.v494']},
 provenance:{sourceKind:'player-authored',sourceId:qualificationId,createdUnderSchemaVersion:1}
};
const evidence={
 skillEvidence:[{skillId:node.nodeId,skillCategory:'life_profession',skillSubCategory:'法律服务',tier:5}],
 completedCourses:[{courseId:'course.custom.v494',completionReceiptId:'receipt.course.v494',completedAtWorldHours:300,courseVersion:1}],
 completedBooks:[{bookId:'book.custom.v494',studyReceiptId:'receipt.book.v494',completedAtWorldHours:310,abilityId:'ability.custom.v494'}],
 practiceHours:150,
 assessment:{assessmentId:'assessment.v494',kind:'written-exam',outcome:'passed',score:90,assessedAtWorldHours:320,
  reviewerIds:['reviewer.v494.1','reviewer.v494.2']},prerequisiteCredentialIds:[]
};
const credential=qualificationRules.createProfessionQualificationCredentialV1({
 credentialId:'credential:custom:v494',requestId:'request:custom:issue494',
 issuedByCharacterId:'character.registry.v494',definition:qualification,profession:activeProfession,
 character:{characterId:'character.candidate.v494',gender:'女性',lifeStatus:'alive',currentCareerTier:1},
 issuer:{kind:'school',issuerId,displayName:'职业学院',accredited:true},evidence,
 existingCredentials:[],issuedAtWorldHours:350
});
assert.deepEqual(qualificationRules.validateProfessionQualificationCredentialV1(credential),[]);
const profileDefinition={
 schemaVersion:1,definitionVersion:1,id:profileId,displayName:'法律岗位资格标准',
 description:'要求持有本职业颁发的有效资格证书。',lifecycle:'draft',
 professionDefinitionId:professionId,professionDefinitionVersion:1,careerTrack:'life',minimumCareerGrade:1,
 skillRequirements:[],requiredQualificationIds:[qualificationId],requiredCourseIds:[],requiredBookIds:[],
 requiredToolIds:[],requiredFacilityIds:[],responsibilities:['提供法律专业服务'],tags:['法律'],
 lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','minimumCareerGrade',
  'skillRequirements','requiredQualificationIds','requiredCourseIds','requiredBookIds','requiredToolIds','requiredFacilityIds'],
 provenance:{sourceKind:'player-authored',sourceId:profileId,catalogVersion:1}
};
let profileState=profiles.createProfessionJobProfileDefinitionV1(
 profiles.createEmptyProfessionJobProfileLibraryStateV1(),ownerState,
 {definition:profileDefinition,source:'manual',createdAtWorldHours:200}
);
const opening0={id:'opening.v494',title:'法律顾问',description:'提供法律服务',
 requiredSkillCategory:node.skillCategory,requiredSkillSubCategory:node.skillSubCategory,
 minimumSkillTier:1,positionTier:1,annualSalary:10000,openingsRemaining:1,active:true,
 professionJobProfileId:profileId,professionJobProfileVersion:1};
profileState=profiles.activateProfessionJobProfileForVacancyV1(profileState,ownerState,{
 profileId,expectedVersion:1,factionId:'faction.v494',openingId:opening0.id,opening:opening0,
 openingSnapshotFingerprint:profiles.fingerprintProfessionJobOpeningSnapshotV1(opening0),
 activatedByCharacterId:'character.approver.v494',activatedAtWorldHours:250
});
const opening={...opening0,professionJobProfileVersion:2};
const candidate={characterId:'character.candidate.v494',name:'候选人',gender:'女性',lifeStatus:'alive',
 skills:[],professions:[],professionQualificationCredentials:[credential],combatStats:{cultivationLevel:{tier:1}}};
const inspect=(character=candidate,now=500)=>evaluator.inspectProfessionJobProfileCandidateEligibilityV1({
 character,opening,professionJobProfileLibrary:profileState,professionDefinitionLibrary:ownerState,nowWorldHours:now
});
assert.equal(inspect().status,'ELIGIBLE','active credential for pinned profession satisfies the entry gate');
assert.equal(inspect({...candidate,professionQualificationCredentials:[]}).status,'BLOCKED');
assert.ok(inspect({...candidate,professionQualificationCredentials:[]}).reasons
 .includes('REQUIRED_PROFESSION_QUALIFICATION_NOT_HELD:'+qualificationId));
assert.equal(inspect({...candidate,professionQualificationCredentials:undefined}).status,'UNKNOWN');
assert.equal(inspect(candidate,null).status,'UNKNOWN');
assert.equal(inspect({...candidate,professionQualificationCredentials:[{...credential,evidenceFingerprint:'00000000'}]}).status,'UNKNOWN');

const otherProfessionCredential=qualificationRules.createProfessionQualificationCredentialV1({
 credentialId:'credential:other:v494',requestId:'request:other:issue494',
 issuedByCharacterId:'character.registry.v494',definition:{...qualification,professionDefinitionId:'profession.other.v494'},
 profession:{...activeProfession,id:'profession.other.v494'},
 character:{characterId:candidate.characterId,gender:'女性',lifeStatus:'alive',currentCareerTier:1},
 issuer:{kind:'school',issuerId,displayName:'职业学院',accredited:true},evidence,
 existingCredentials:[],issuedAtWorldHours:350
});
assert.equal(inspect({...candidate,professionQualificationCredentials:[otherProfessionCredential]}).status,'BLOCKED');
const expiredCredential={...credential,expiresAtWorldHours:490};
const expiredCandidate={...candidate,professionQualificationCredentials:[expiredCredential]};
assert.equal(inspect(expiredCandidate,489).status,'ELIGIBLE','credential is active immediately before expiry');
assert.equal(inspect(expiredCandidate,490).status,'BLOCKED','credential is expired at its exact expiry hour');
const revoked=qualificationRules.revokeProfessionQualificationCredentialV1({
 credential,revokedAtWorldHours:450,revokedByCharacterId:'character.registry.v494',
 reason:'复核后确认原考核不符合要求，撤销资格证明。',requestId:'request:custom:revoke494'
});
assert.equal(inspect({...candidate,professionQualificationCredentials:[revoked]}).status,'BLOCKED');
const search=readFileSync('domain/npcJobSearchRules.ts','utf8');
const adapter=readFileSync('services/npcJobSearchService.ts','utf8');
const app=readFileSync('services/npcJobApplicationService.ts','utf8');
const hire=readFileSync('services/professionalService.ts','utf8');
assert.match(search,/nowWorldHours: input\.nowWorldHours/);
assert.match(adapter,/nowWorldHours: useGameStore\.getState\(\)\.gameTimeInHours/);
assert.match(app,/const latestDiscovery = discoverNpcJobOpenings\\(input\\.characterId\\)/);
assert.match(app,/NPC_JOB_APPLICATION_JOB_PROFILE_UNKNOWN/);
assert.match(hire,/nowWorldHours: useGameStore\.getState\(\)\.gameTimeInHours/);
console.log('PRE-09/V494 qualification credential candidate gate — PASS');
