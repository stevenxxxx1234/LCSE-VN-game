import assert from 'node:assert/strict';
import Module from 'node:module';
import { createRequire } from 'node:module';
import { createProfessionCourseInstructorFixture } from './fixtures/profession-course-instructor-authority.mjs';
const require=createRequire(import.meta.url);
const commands=[];
let worldTime=1,failWorldWrite=false;
const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const professionLibrary=require('../.test-build/domain/professionDefinitionLibrary.js');
const courseLibraryModule=require('../.test-build/domain/professionCourseCatalog.js');
const offeringRules=require('../.test-build/domain/professionCourseOfferingRuntime.js');
const career=require('../.test-build/domain/professionCareerProgressionRules.js');
const ledger=require('../.test-build/domain/professionCourseCompletionLedger.js');
const closure=require('../.test-build/domain/professionCareerCourseReferenceClosure.js');
const seed=professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
assert.ok(seed);
const professionId='profession.custom.v515-01',courseId='course.custom.v515-01';
const studentId='character.student.v515-01',instructorId='char_instructor_v515_01',reviewerId='character.reviewer.v515-01';
const instructorFixture=createProfessionCourseInstructorFixture({teacherIds:[instructorId],professionId,factionId:'faction.school.v515_01',nowWorldHours:1});
const professionDefinition={...structuredClone(seed),id:professionId,lifecycle:'template',
  courseIds:[courseId],skillTree:{nodes:seed.skillTree.nodes.map(row=>({...row}))},
  provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1}};
let professionState=professionLibrary.createProfessionDefinitionV1(
  professionLibrary.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition:professionDefinition,source:'manual',createdAtWorldHours:1});
// Model an already-approved Profession snapshot; the activation evidence gate is outside this unit.
professionState={...professionState,records:professionState.records.map(row=>({...row,
  definition:{...row.definition,lifecycle:'active'}}))};
const profession=professionLibrary.resolveCurrentProfessionDefinitionCatalogV1(professionState)
  .find(row=>row.id===professionId);
assert.ok(profession);
const courseDefinition={schemaVersion:1,definitionVersion:1,id:courseId,displayName:'V515-01 completion evidence',
  description:'Authoritative completion receipt test',lifecycle:'draft',professionDefinitionId:professionId,
  professionDefinitionVersion:1,careerTrack:profession.careerTrack,courseKind:'foundation',minimumCareerGrade:1,
  skillNodeIds:[profession.skillTree.nodes[0].nodeId],requiredQualificationIds:[],prerequisiteCourseIds:[],
  requiredBookIds:[],requiredToolIds:[],requiredFacilityIds:[],durationWorldHours:10,enrollmentCapacity:10,
  minimumInstructorCount:1,deliveryModes:['classroom'],
  assessmentPolicy:{required:true,allowedAssessmentKinds:['written-exam'],minimumScore:70,minimumReviewerCount:1},
  learningObjectives:['完成课程学习'],tags:['V515-01'],
  lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','skillNodeIds','durationWorldHours'],
  provenance:{sourceKind:'player-authored',sourceId:courseId,catalogVersion:1}};
let courseState=courseLibraryModule.createEmptyProfessionCourseLibraryStateV1();
courseState=courseLibraryModule.createProfessionCourseDefinitionV1(courseState,professionState,
  {definition:courseDefinition,source:'manual',createdAtWorldHours:1});
courseState={...courseState,records:courseState.records.map(row=>({...row,
  definition:{...row.definition,lifecycle:'active'}}))};
const course=courseState.records[0].definition;
const student={characterId:studentId,lifeStatus:'alive',
  professionCareerProgressions:[career.createProfessionCareerProgressionV1({
    characterId:studentId,profession,startedAtWorldHours:1,entryEvidenceFingerprint:'5151aaaa'})],
  professionCourseCompletionReceipts:[],professionQualificationCredentials:[]};
const instructor={characterId:instructorId,lifeStatus:'alive',professionQualificationCredentials:[instructorFixture.credentials[instructorId]]};
const reviewer={characterId:reviewerId,lifeStatus:'alive'};
let characters=[student,instructor,reviewer];
const offeringId='offering.v515-01';
let offeringState=offeringRules.createEmptyProfessionCourseOfferingStateV1();
const offering=offeringRules.createProfessionCourseOfferingV1({
  offeringId,createdByCharacterId:instructorId,course,profession,deliveryMode:'classroom',
  enrollmentOpenAtWorldHours:1,enrollmentCloseAtWorldHours:2,
  instructorCharacterIds:[instructorId],facilityIds:[],
  sessions:[{sessionId:'session.v515-01',scheduledStartWorldHours:3,scheduledEndWorldHours:13}],
  createdAtWorldHours:1,
});
offeringState=offeringRules.appendProfessionCourseOfferingV1({
  state:offeringState,offering,course,profession,nowWorldHours:1});
offeringState=offeringRules.enrollProfessionCourseCandidateV1({
  state:offeringState,offeringId,course,profession,
  character:{characterId:studentId,lifeStatus:'alive',currentCareerGrade:1},
  evidence:{currentCareerGrade:1},nowWorldHours:2,
}).state;
offeringState=offeringRules.startProfessionCourseSessionV1({
  state:offeringState,offeringId,sessionId:'session.v515-01',nowWorldHours:3});
offeringState=offeringRules.completeProfessionCourseSessionV1({
  state:offeringState,offeringId,sessionId:'session.v515-01',nowWorldHours:13});
offeringState=offeringRules.recordProfessionCourseAttendanceV1({
  state:offeringState,offeringId,sessionId:'session.v515-01',
  attendance:{attendanceId:'attendance.v515-01',characterId:studentId,
    attendedStartWorldHours:3,attendedEndWorldHours:13,recordedAtWorldHours:13,recordedByCharacterId:instructorId},
  nowWorldHours:13});
offeringState=offeringRules.recordProfessionCourseAssessmentV1({
  state:offeringState,offeringId,course,
  assessment:{assessmentId:'assessment.v515-01',characterId:studentId,kind:'written-exam',
    score:88,outcome:'passed',assessedAtWorldHours:13,reviewerCharacterIds:[reviewerId]},
  nowWorldHours:13});
offeringState=offeringRules.completeProfessionCourseOfferingV1({
  state:offeringState,offeringId,nowWorldHours:13});
worldTime=13;
let worldState={countries:instructorFixture.countries,professionQualificationIssuerRegistry:instructorFixture.issuerRegistry,
  professionDefinitionLibrary:professionState,professionCourseLibrary:courseState,
  professionFacilityLibrary:require('../.test-build/domain/professionFacilityCatalog.js').createEmptyProfessionFacilityLibraryStateV1(),
  professionCourseOfferingState:offeringState};
const useWorldStore={
  getState:()=>worldState,
  setState:patch=>{if(failWorldWrite)throw new Error('INJECTED_WORLD_WRITE_FAILURE');worldState={...worldState,...patch};},
};
const useCharacterStore={getState:()=>({
  getAllCharacters:()=>characters,
  _internal_updateCharacter:(id,updates,meta)=>{
    assert.equal(meta.origin,'profession-course:completion-ledger:store');
    assert.equal(meta.commandType,'character.profession-course.completion.record');
    const index=characters.findIndex(row=>row.characterId===id);
    assert.notEqual(index,-1);
    characters[index]={...characters[index],...structuredClone(updates)};
  },
})};
const useGameStore={getState:()=>({gameTimeInHours:worldTime})};
const originalLoad=Module._load;
Module._load=function(request,parent,isMain){
  if(request==='./authoritativeMutation')return {executeAuthoritativeMutation:async input=>{
    commands.push(input);
    const previousWorld=structuredClone(worldState),previousCharacters=structuredClone(characters);
    try{await input.beforeExecute?.();return await input.mutate();}
    catch(error){worldState=previousWorld;characters=previousCharacters;throw error;}
  }};
  if(request==='../stores/useWorldStore')return {useWorldStore};
  if(request==='../stores/useCharacterStore')return {useCharacterStore};
  if(request==='../stores/useGameStore')return {useGameStore};
  return originalLoad.call(this,request,parent,isMain);
};
const service=require('../.test-build/services/professionCourseCompletionService.js');
Module._load=originalLoad;
const issue=input=>service.issueProfessionCourseCompletionReceiptAuthoritativelyV1(input);
const base={actorCharacterId:instructorId,characterId:studentId,offeringId};
failWorldWrite=true;
await assert.rejects(()=>issue({...base,requestId:'request.fail.v515-01'}),/INJECTED_WORLD_WRITE_FAILURE/);
assert.equal(characters.find(row=>row.characterId===studentId).professionCourseCompletionReceipts.length,0,
  'TurnTransaction rollback must restore the Character ledger after a later WorldStore write fails');
assert.equal(worldState.professionCourseOfferingState.offerings[0].enrollments[0].status,'enrolled',
  'failed cross-store receipt issue must leave enrollment open');
failWorldWrite=false;
const issued=await issue({...base,requestId:'request.complete.v515-01'});
assert.equal(issued.status,'ISSUED');assert.equal(issued.idempotent,false);
const committedStudent=characters.find(row=>row.characterId===studentId);
assert.equal(committedStudent.professionCourseCompletionReceipts.length,1);
assert.equal(committedStudent.professionCourseCompletionReceipts[0].receiptId,issued.receiptId);
const completedOffering=worldState.professionCourseOfferingState.offerings[0];
assert.equal(completedOffering.enrollments[0].status,'completed');
assert.equal(completedOffering.enrollments[0].completionReceiptId,issued.receiptId);
assert.equal(ledger.validateCharacterProfessionCourseCompletionLedgerV1({
  characterId:studentId,receipts:committedStudent.professionCourseCompletionReceipts,nowWorldHours:worldTime,
}).ok,true);
assert.equal(closure.validateProfessionCareerCourseReferenceClosureV1({
  characters,professionDefinitionLibrary:professionState,professionCourseLibrary:courseState,
  offeringState:worldState.professionCourseOfferingState,nowWorldHours:worldTime,
}).ok,true,'receipt, enrollment, assessment, attendance and pinned definition references must close together');
const commandCount=commands.length;
const replay=await issue({...base,requestId:'request.complete.v515-01'});
assert.equal(replay.status,'ALREADY_ISSUED');assert.equal(replay.idempotent,true);
assert.equal(replay.receiptId,issued.receiptId);
assert.equal(commands.length,commandCount,'idempotent readback must not execute a second mutation');
await assert.rejects(()=>issue({...base,actorCharacterId:reviewerId,requestId:'request.complete.v515-01'}),
  /ISSUER_NOT_ASSIGNED_INSTRUCTOR/,'idempotency must not bypass instructor authorization');
assert.ok(commands.every(row=>row.commandType==='character.profession-course.completion.record'
  &&row.mode==='interaction'&&row.origin==='profession-course:completion-ledger:store'));
console.log('V515-01 atomic course receipt issuance, enrollment closure, rollback, idempotency and instructor authorization — PASS');
