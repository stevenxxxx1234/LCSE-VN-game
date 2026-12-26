import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require=createRequire(import.meta.url);
const catalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const rules=require('../.test-build/domain/professionQualificationRules.js');
const ledger=require('../.test-build/domain/professionQualificationCharacterLedger.js');
const professionSeed=catalog.getProfessionDefinitionByIdV1('profession.life.legal-services');
assert.ok(professionSeed);
const characterId='character.legal.candidate',issuerId='school.legal.accredited';
const profession={...professionSeed,definitionVersion:2,lifecycle:'active',
 qualificationIds:['qualification.life.legal-services.license'],
 courseIds:['course.life.legal-services.foundation'],bookIds:['book.life.legal-services.practice']};
const definition={schemaVersion:1,definitionVersion:1,id:'qualification.life.legal-services.license',
 displayName:'法律服务专业资格',description:'证明持有人已经完成法律服务基础课程、实务研修和能力考核，具备相应专业服务知识。',
 lifecycle:'active',professionDefinitionId:profession.id,kind:'professional-license',minimumCareerTier:1,
 skillRequirements:[{skillCategory:'life_profession',skillSubCategory:'法律服务',minimumSkillTier:5,skillNodeId:profession.skillTree.nodes[0].nodeId}],
 prerequisiteQualificationIds:[],requiredCourseIds:['course.life.legal-services.foundation'],
 requiredBookIds:['book.life.legal-services.practice'],minimumPracticeHours:120,
 assessmentPolicy:{allowedAssessmentKinds:['written-exam','portfolio-review'],minimumScore:80,minimumReviewerCount:2},
 issuerPolicy:{allowedIssuerKinds:['school','government'],authorizedIssuerIds:[issuerId],requiresAccreditedIssuer:true},
 validityPolicy:{kind:'duration',durationWorldHours:8760},
 renewalPolicy:{allowed:true,minimumAssessmentScore:85,requiredCourseIds:['course.life.legal-services.foundation']},
 provenance:{sourceKind:'player-authored',sourceId:'qualification.life.legal-services.license',createdUnderSchemaVersion:1}};
const evidence={skillEvidence:[{skillId:profession.skillTree.nodes[0].nodeId,skillCategory:'life_profession',
 skillSubCategory:'法律服务',tier:5}],
 completedCourses:[{courseId:'course.life.legal-services.foundation',completionReceiptId:'receipt.course.legal.001',completedAtWorldHours:400,courseVersion:1}],
 completedBooks:[{bookId:'book.life.legal-services.practice',studyReceiptId:'receipt.book.legal.001',completedAtWorldHours:410,abilityId:'ability.life.legal-services'}],
 practiceHours:160,assessment:{assessmentId:'assessment.legal.001',kind:'written-exam',outcome:'passed',score:91,
 assessedAtWorldHours:420,reviewerIds:['reviewer.legal.one','reviewer.legal.two']},prerequisiteCredentialIds:[]};
const issuer={kind:'school',issuerId,displayName:'法律专业学院',accredited:true};
const person={characterId,gender:'女性',lifeStatus:'alive',currentCareerTier:1};
const now=500;
const credential=rules.createProfessionQualificationCredentialV1({
 credentialId:'credential:legal:001',requestId:'request:legal:issue001',issuedByCharacterId:'character.issuer.registry',
 definition,profession,character:person,issuer,evidence,existingCredentials:[],issuedAtWorldHours:now});
assert.deepEqual(rules.validateProfessionQualificationCredentialV1(credential),[]);
const validate=(credentials,owner=characterId)=>ledger.validateCharacterProfessionCredentialLedgerV1({
 characterId:owner,credentials,nowWorldHours:now});
assert.equal(validate([]).ok,true);
assert.equal(validate([credential]).ok,true);
assert.ok(validate([credential],'character.other').errors.includes('CHARACTER_CREDENTIAL_LEDGER:OWNER_MISMATCH:credential:legal:001'));
assert.ok(validate([credential,credential]).errors.some(x=>x.includes('CREDENTIAL_ID_DUPLICATE')));
assert.equal(validate([{...credential,evidence:{...credential.evidence,practiceHours:1}}]).ok,false);
assert.ok(validate([credential,{...credential,credentialId:'credential:legal:002'}]).errors
 .some(x=>x.startsWith('CHARACTER_CREDENTIAL_LEDGER:ACTIVE_QUALIFICATION_DUPLICATE:')));
const appended=ledger.appendCharacterProfessionQualificationCredentialV1({characterId,current:[],credential,nowWorldHours:now});
assert.equal(appended.length,1);assert.deepEqual(appended[0],credential);
assert.throws(()=>ledger.appendCharacterProfessionQualificationCredentialV1({characterId,current:appended,credential,nowWorldHours:now}),
 /CREDENTIAL_ALREADY_EXISTS/);
assert.throws(()=>ledger.appendCharacterProfessionQualificationCredentialV1({
 characterId,current:[],credential:{...credential,characterId:'character.other'},nowWorldHours:now}),/OWNER_MISMATCH/);
const revoked=ledger.revokeCharacterProfessionQualificationCredentialV1({characterId,current:appended,
 credentialId:credential.credentialId,revokedAtWorldHours:600,revokedByCharacterId:'character.issuer.registry',
 reason:'经复核发现原始考核记录不完整，撤销该资格证明。',requestId:'request:legal:revoke001'});
assert.equal(revoked[0].status,'revoked');
assert.equal(rules.resolveProfessionQualificationCredentialStatusV1(revoked[0],601),'revoked');
const retry=ledger.revokeCharacterProfessionQualificationCredentialV1({characterId,current:revoked,
 credentialId:credential.credentialId,revokedAtWorldHours:600,revokedByCharacterId:'character.issuer.registry',
 reason:'经复核发现原始考核记录不完整，撤销该资格证明。',requestId:'request:legal:revoke001'});
assert.deepEqual(retry,revoked);
assert.throws(()=>ledger.revokeCharacterProfessionQualificationCredentialV1({characterId,current:revoked,
 credentialId:credential.credentialId,revokedAtWorldHours:601,revokedByCharacterId:'character.issuer.registry',
 reason:'第二次撤销。',requestId:'request:legal:revoke002'}),/CREDENTIAL_ALREADY_REVOKED/);
const store=readFileSync('stores/useCharacterStore.ts','utf8');
const command=readFileSync('domain/gameCommand.ts','utf8');
const extension=readFileSync('domain/v493ModelExtensions.ts','utf8');
assert.match(store,/professionQualificationCredentials: safeProfessionQualificationCredentials/);
assert.match(store,/profession-qualification:credential-ledger:store/);
assert.match(store,/不能通过通用 upsert 导入或覆盖/);
assert.match(store,/不能通过主角初始化注入/);
assert.match(command,/character\.profession-qualification\.credential\.issue/);
assert.match(command,/character\.profession-qualification\.credential\.revoke/);
assert.match(extension,/professionQualificationCredentials\?: ProfessionQualificationCredentialV1\[\]/);
console.log('PRE-09/V493 Character-owned credential ledger, evidence integrity and protected persistence — PASS');
