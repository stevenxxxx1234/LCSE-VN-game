import assert from 'node:assert/strict';
import Module from 'node:module';
import { createRequire } from 'node:module';
import { createProfessionCourseInstructorFixture } from './fixtures/profession-course-instructor-authority.mjs';
const require=createRequire(import.meta.url);
const commands=[];let worldTime=1;
const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const professionLibrary=require('../.test-build/domain/professionDefinitionLibrary.js');
const courseLibraryModule=require('../.test-build/domain/professionCourseCatalog.js');
const bookCatalog=require('../.test-build/domain/professionBookCatalog.js');
const bookBinding=require('../.test-build/domain/professionBookItemBindingRules.js');
const types=require('../.test-build/types.js');
const seed=professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
assert.ok(seed);
const professionId='profession.custom.v514-03',courseId='course.custom.v514-03',bookCourseId='course.custom.v514-03.book-required',toolCourseId='course.custom.v514-03.tool-required';
const professionDefinition={...structuredClone(seed),id:professionId,lifecycle:'template',
  courseIds:[courseId,bookCourseId,toolCourseId],bookIds:['book.required'],toolIds:['tool.required'],
  skillTree:{nodes:seed.skillTree.nodes.map(row=>({...row}))},
  provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1}};
let professionState=professionLibrary.createProfessionDefinitionV1(
  professionLibrary.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition:professionDefinition,source:'manual',createdAtWorldHours:1});
// This fixture represents an already-approved active Profession. Activation
// itself remains governed by the separate evidence gate and is not under test here.
professionState={...professionState,records:professionState.records.map(row=>({...row,
  definition:{...row.definition,lifecycle:'active'}}))};
const profession=professionLibrary.resolveCurrentProfessionDefinitionCatalogV1(professionState)
  .find(row=>row.id===professionId);
assert.ok(profession);
const bookDefinitionId='book.required';
const bookDefinition={schemaVersion:1,definitionVersion:1,id:bookDefinitionId,displayName:'专业课程教材',
  description:'课程报名所需的实体教材。',lifecycle:'draft',professionDefinitionId:professionId,
  professionDefinitionVersion:1,careerTrack:profession.careerTrack,minimumCareerGrade:1,
  supportedSkillNodeIds:[],requiredQualificationIds:[],requiredCourseIds:[],tags:[],lockedFields:[],
  bookKind:'textbook',contentSections:[{sectionId:'section.v514',title:'教材章节',summary:'专业基础。'}],
  learningObjectives:['掌握课程所需知识'],readingWorldHours:10,
  provenance:{sourceKind:'player-authored',sourceId:bookDefinitionId,catalogVersion:1}};
const bookDraftState=bookCatalog.createProfessionBookDefinitionsBulkV1(
  bookCatalog.createEmptyProfessionBookLibraryStateV1(),professionState,
  {definitions:[bookDefinition],source:'manual',createdAtWorldHours:1});
const bookState=bookCatalog.activateProfessionBookDefinitionV1({state:bookDraftState,
  professions:professionState,definitionId:bookDefinitionId,expectedVersion:1,activatedAtWorldHours:2});
const physicalBook={id:'item.physical.v514',name:'专业课程教材',description:'实体教材。',
  category:types.ItemCategory.BOOK,type:types.ItemType.PROFESSION_BOOK,
  grade:{name:'普通',tier:1,rarityTier:1},stats:{},value:100,effects:{professionBook:true}};
const physicalBookBindingState=bookBinding.bindProfessionBookItemV1({
  state:bookBinding.createEmptyProfessionBookItemBindingStateV1(),bookLibrary:bookState,
  professionLibrary:professionState,item:physicalBook,itemId:physicalBook.id,
  bookDefinitionId,bookDefinitionVersion:2,actorCharacterId:'character.student.v514-03',boundAtWorldHours:3});
const toolCatalog=require('../.test-build/domain/professionToolCatalog.js');
const toolBinding=require('../.test-build/domain/professionToolItemBindingRules.js');
const toolDefinitionId='tool.required';
const toolDefinition={schemaVersion:1,definitionVersion:1,id:toolDefinitionId,displayName:'课程测量工具',
  description:'课程报名所需的实体工具。',lifecycle:'draft',professionDefinitionId:professionId,
  professionDefinitionVersion:1,careerTrack:profession.careerTrack,minimumCareerGrade:1,
  supportedSkillNodeIds:[],requiredQualificationIds:[],requiredCourseIds:[],tags:[],lockedFields:[],
  toolKind:'instrument',operatingModes:['manual'],capabilities:['精密测量'],useCases:['课程实作'],
  safetyConstraints:['遵守专业规范'],provenance:{sourceKind:'player-authored',sourceId:toolDefinitionId,catalogVersion:1}};
const toolDraftState=toolCatalog.createProfessionToolDefinitionsBulkV1(
  toolCatalog.createEmptyProfessionToolLibraryStateV1(),professionState,
  {definitions:[toolDefinition],source:'manual',createdAtWorldHours:1});
const toolState=toolCatalog.activateProfessionToolDefinitionV1({state:toolDraftState,professions:professionState,
  definitionId:toolDefinitionId,expectedVersion:1,activatedAtWorldHours:2});
const physicalTool={id:'item.physical.v514.tool',name:'课程测量工具',description:'实体工具。',
  category:types.ItemCategory.SPECIAL,type:types.ItemType.SPECIAL_EQUIPMENT,
  grade:{name:'普通',tier:1,rarityTier:1},stats:{},value:100,effects:{professionTool:true}};
const physicalToolBindingState=toolBinding.bindProfessionToolItemV1({
  state:toolBinding.createEmptyProfessionToolItemBindingStateV1(),toolLibrary:toolState,
  professionLibrary:professionState,item:physicalTool,itemId:physicalTool.id,
  toolDefinitionId,toolDefinitionVersion:2,actorCharacterId:'character.student2.v514-03',boundAtWorldHours:3});
const makeCourse=(id,requiredBookIds=[],requiredToolIds=[])=>({schemaVersion:1,definitionVersion:1,id,displayName:id,
  description:'V514-03 offering service test',lifecycle:'draft',professionDefinitionId:professionId,
  professionDefinitionVersion:1,careerTrack:profession.careerTrack,courseKind:'foundation',minimumCareerGrade:1,
  skillNodeIds:[profession.skillTree.nodes[0].nodeId],requiredQualificationIds:[],prerequisiteCourseIds:[],
  requiredBookIds,requiredToolIds,requiredFacilityIds:[],durationWorldHours:10,enrollmentCapacity:10,
  minimumInstructorCount:1,deliveryModes:['classroom','workshop'],
  assessmentPolicy:{required:true,allowedAssessmentKinds:['written-exam'],minimumScore:70,minimumReviewerCount:1},
  learningObjectives:['完成课程学习'],tags:['V514-03'],
  lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','skillNodeIds','durationWorldHours'],
  provenance:{sourceKind:'player-authored',sourceId:id,catalogVersion:1}});
let courseState=courseLibraryModule.createEmptyProfessionCourseLibraryStateV1();
courseState=courseLibraryModule.createProfessionCourseDefinitionV1(courseState,professionState,
  {definition:makeCourse(courseId),source:'manual',createdAtWorldHours:1});
courseState=courseLibraryModule.createProfessionCourseDefinitionV1(courseState,professionState,
  {definition:makeCourse(bookCourseId,['book.required']),source:'manual',createdAtWorldHours:1});
courseState=courseLibraryModule.createProfessionCourseDefinitionV1(courseState,professionState,
  {definition:makeCourse(toolCourseId,[],[toolDefinitionId]),source:'manual',createdAtWorldHours:1});
courseState={...courseState,records:courseState.records.map(row=>({...row,definition:{...row.definition,lifecycle:'active'}}))};
const career=require('../.test-build/domain/professionCareerProgressionRules.js');
const studentId='character.student.v514-03',student2Id='character.student2.v514-03';
const instructorId='char_instructor_v514_03',reviewerId='char_reviewer_v514_03';
const instructorFixture=createProfessionCourseInstructorFixture({teacherIds:[instructorId,reviewerId],professionId,factionId:'faction.school.v514_03',nowWorldHours:1});
const student={characterId:studentId,lifeStatus:'alive',professionCareerProgressions:[
  career.createProfessionCareerProgressionV1({characterId:studentId,profession,startedAtWorldHours:1,entryEvidenceFingerprint:'1111aaaa'})],
  professionCourseCompletionReceipts:[],professionQualificationCredentials:[]};
const student2={characterId:student2Id,lifeStatus:'alive',professionCareerProgressions:[
  career.createProfessionCareerProgressionV1({characterId:student2Id,profession,startedAtWorldHours:1,entryEvidenceFingerprint:'2222bbbb'})],
  professionCourseCompletionReceipts:[],professionQualificationCredentials:[]};
const characters=[student,student2,
  {characterId:instructorId,lifeStatus:'alive',professionQualificationCredentials:[instructorFixture.credentials[instructorId]]},
  {characterId:reviewerId,lifeStatus:'alive',professionQualificationCredentials:[instructorFixture.credentials[reviewerId]]}];
const offeringRules=require('../.test-build/domain/professionCourseOfferingRuntime.js');
let worldState={countries:instructorFixture.countries,professionQualificationIssuerRegistry:instructorFixture.issuerRegistry,
  professionDefinitionLibrary:professionState,professionCourseLibrary:courseState,
  professionBookLibrary:bookState,professionBookItemBindingState:physicalBookBindingState,
  professionToolLibrary:toolState,professionToolItemBindingState:physicalToolBindingState,
  professionFacilityLibrary:require('../.test-build/domain/professionFacilityCatalog.js').createEmptyProfessionFacilityLibraryStateV1(),
  professionCourseOfferingState:offeringRules.createEmptyProfessionCourseOfferingStateV1()};
let inventoryState={inventory:[]};
let characterInventoryState={inventories:{[studentId]:[],[student2Id]:[]}};
let systemInventoryState={inventory:[]};
const useInventoryStore={getState:()=>inventoryState};
const useCharacterInventoryStore={getState:()=>characterInventoryState};
const useSystemInventoryStore={getState:()=>systemInventoryState};
const useWorldStore={getState:()=>worldState,setState:patch=>{worldState={...worldState,...patch};}};
const useCharacterStore={getState:()=>({protagonistId:instructorId,getAllCharacters:()=>characters})};
const useGameStore={getState:()=>({gameTimeInHours:worldTime})};
const originalLoad=Module._load;
Module._load=function(request,parent,isMain){
  if(request==='./authoritativeMutation')return {executeAuthoritativeMutation:async input=>{
    commands.push(input);await input.beforeExecute?.();return input.mutate();
  }};
  if(request==='../stores/useWorldStore')return {useWorldStore};
  if(request==='../stores/useCharacterStore')return {useCharacterStore};
  if(request==='../stores/useGameStore')return {useGameStore};
  if(request==='../stores/useInventoryStore')return {useInventoryStore};
  if(request==='../stores/useCharacterInventoryStore')return {useCharacterInventoryStore};
  if(request==='../stores/useSystemInventoryStore')return {useSystemInventoryStore};
  return originalLoad.call(this,request,parent,isMain);
};
const service=require('../.test-build/services/professionCourseOfferingService.js');
Module._load=originalLoad;
const createInput={requestId:'request.create.v514-03',actorCharacterId:instructorId,
  offeringId:'offering.v514-03',courseId,courseDefinitionVersion:1,
  professionDefinitionId:professionId,professionDefinitionVersion:1,deliveryMode:'classroom',
  enrollmentOpenAtWorldHours:2,enrollmentCloseAtWorldHours:4,instructorCharacterIds:[instructorId],
  facilityIds:[],sessions:[{sessionId:'session.v514-03',scheduledStartWorldHours:5,scheduledEndWorldHours:15}]};
assert.equal((await service.createProfessionCourseOfferingAuthoritativelyV1(createInput)).status,'CREATED');
// A Facility Blueprint ID in a persisted Offering is not a physical Facility instance,
// and cannot be used as a Character access entitlement.
const facilityBaselineState=worldState.professionCourseOfferingState;
worldState={...worldState,professionCourseOfferingState:{...facilityBaselineState,
  offerings:facilityBaselineState.offerings.map(row=>row.offeringId==='offering.v514-03'
    ?{...row,facilityIds:['facility.blueprint.without-instance.v514-03']} : row)}};
const beforeFacilityAttempt=commands.length;
const facilityUnknown=await service.enrollCharacterInProfessionCourseOfferingV1({
  requestId:'request.enroll.facility-unknown.v514-03',characterId:student2Id,offeringId:'offering.v514-03'});
assert.equal(facilityUnknown.status,'UNKNOWN');
assert.ok(facilityUnknown.reasons.includes('FACILITY_ACCESS_EVIDENCE_NOT_MATERIALIZED'));
assert.equal(commands.length,beforeFacilityAttempt,'blueprint-only Facility references cannot commit enrollment');
worldState={...worldState,professionCourseOfferingState:facilityBaselineState};
const unqualifiedInstructorId='char_unqualified_v514_03';
characters.push({characterId:unqualifiedInstructorId,lifeStatus:'alive',professionQualificationCredentials:[]});
const offeringCountBeforeRejectedInstructor=worldState.professionCourseOfferingState.offerings.length;
await assert.rejects(()=>service.createProfessionCourseOfferingAuthoritativelyV1({
  ...createInput,requestId:'request.create.unqualified.v514-03',offeringId:'offering.unqualified.v514-03',
  instructorCharacterIds:[unqualifiedInstructorId],
}),/PROFESSION_COURSE_INSTRUCTOR_AUTHORITY_BLOCKED/);
assert.equal(worldState.professionCourseOfferingState.offerings.length,offeringCountBeforeRejectedInstructor,
  'an alive but unqualified Character cannot be assigned as a course instructor');
worldTime=3;
assert.equal((await service.enrollCharacterInProfessionCourseOfferingV1({
  requestId:'request.enroll.v514-03',characterId:studentId,offeringId:'offering.v514-03'})).status,'ENROLLED');
assert.equal((await service.enrollCharacterInProfessionCourseOfferingV1({
  requestId:'request.enroll2.v514-03',characterId:student2Id,offeringId:'offering.v514-03'})).status,'ENROLLED');
worldTime=4;
assert.equal((await service.withdrawCharacterFromProfessionCourseOfferingV1({
  requestId:'request.withdraw.v514-03',characterId:student2Id,offeringId:'offering.v514-03'})).status,'WITHDRAWN');
worldTime=5;
assert.equal((await service.startProfessionCourseSessionAuthoritativelyV1({
  requestId:'request.start.v514-03',actorCharacterId:instructorId,offeringId:'offering.v514-03',sessionId:'session.v514-03'})).status,'SESSION_STARTED');
worldTime=15;
assert.equal((await service.completeProfessionCourseSessionAuthoritativelyV1({
  requestId:'request.complete-session.v514-03',actorCharacterId:instructorId,offeringId:'offering.v514-03',sessionId:'session.v514-03'})).status,'SESSION_COMPLETED');
assert.equal((await service.recordProfessionCourseAttendanceAuthoritativelyV1({
  requestId:'request.attendance.v514-03',actorCharacterId:instructorId,offeringId:'offering.v514-03',
  sessionId:'session.v514-03',attendanceId:'attendance.v514-03',characterId:studentId,
  attendedStartWorldHours:5,attendedEndWorldHours:15})).status,'ATTENDANCE_RECORDED');
const assessment=await service.recordProfessionCourseAssessmentAuthoritativelyV1({
  requestId:'request.assessment.v514-03',actorCharacterId:reviewerId,offeringId:'offering.v514-03',
  assessmentId:'assessment.v514-03',characterId:studentId,kind:'written-exam',score:88,reviewerCharacterIds:[reviewerId]});
assert.equal(assessment.status,'ASSESSMENT_RECORDED');assert.equal(assessment.outcome,'passed');
assert.equal((await service.completeProfessionCourseOfferingAuthoritativelyV1({
  requestId:'request.complete-offering.v514-03',actorCharacterId:instructorId,offeringId:'offering.v514-03'})).status,'OFFERING_COMPLETED');
const finalOffering=worldState.professionCourseOfferingState.offerings[0];
assert.equal(finalOffering.status,'completed');
assert.equal(finalOffering.sessions[0].attendanceRecords[0].recordedByCharacterId,instructorId);
assert.equal(finalOffering.assessments[0].outcome,'passed');
assert.equal(student.professionCourseCompletionReceipts.length,0,'Offering completion alone must not mint a Character receipt');
assert.ok(commands.every(row=>row.commandType==='world.profession-course.offering.mutate'
  &&row.mode==='interaction'&&row.origin==='profession-course:offering:runtime'));
assert.equal(commands.length,10,'rejected instructor creation is audited but commits no offering state');
worldTime=16;
assert.equal((await service.createProfessionCourseOfferingAuthoritativelyV1({
  ...createInput,requestId:'request.create.book.v514-03',offeringId:'offering.book.v514-03',
  courseId:bookCourseId,enrollmentOpenAtWorldHours:17,enrollmentCloseAtWorldHours:18,
  sessions:[{sessionId:'session.book.v514-03',scheduledStartWorldHours:20,scheduledEndWorldHours:30}]})).status,'CREATED');
worldTime=17;const commandCount=commands.length;
const unknown=await service.enrollCharacterInProfessionCourseOfferingV1({
  requestId:'request.enroll.book.v514-03',characterId:studentId,offeringId:'offering.book.v514-03'});
assert.equal(unknown.status,'UNKNOWN','Missing authoritative book ownership must remain UNKNOWN');
assert.equal(commands.length,commandCount,'UNKNOWN eligibility must not execute a mutation command');
characterInventoryState={inventories:{[studentId]:[physicalBook],[student2Id]:[]}};
const enrolledWithBook=await service.enrollCharacterInProfessionCourseOfferingV1({
  requestId:'request.enroll.book-owned.v514-03',characterId:studentId,offeringId:'offering.book.v514-03'});
assert.equal(enrolledWithBook.status,'ENROLLED','exact bound physical book ownership must satisfy the course requirement');
const bookEnrollment=worldState.professionCourseOfferingState.offerings
  .find(row=>row.offeringId==='offering.book.v514-03').enrollments.find(row=>row.characterId===studentId);
assert.deepEqual(bookEnrollment.eligibilityEvidence.ownedBookIds,[bookDefinitionId]);

worldTime=18;
assert.equal((await service.createProfessionCourseOfferingAuthoritativelyV1({
  ...createInput,requestId:'request.create.tool.v514-03',offeringId:'offering.tool.v514-03',
  courseId:toolCourseId,enrollmentOpenAtWorldHours:18,enrollmentCloseAtWorldHours:19,
  sessions:[{sessionId:'session.tool.v514-03',scheduledStartWorldHours:20,scheduledEndWorldHours:30}]})).status,'CREATED');
const beforeToolAttempts=commands.length;
const missingTool=await service.enrollCharacterInProfessionCourseOfferingV1({
  requestId:'request.enroll.tool-missing.v514-03',characterId:studentId,offeringId:'offering.tool.v514-03'});
assert.equal(missingTool.status,'UNKNOWN','missing physical Tool instance must remain UNKNOWN');
assert.equal(commands.length,beforeToolAttempts,'UNKNOWN Tool evidence cannot commit enrollment');
characterInventoryState={inventories:{[studentId]:[],[student2Id]:[physicalTool]}};
const otherOwnerTool=await service.enrollCharacterInProfessionCourseOfferingV1({
  requestId:'request.enroll.tool-other-owner.v514-03',characterId:studentId,offeringId:'offering.tool.v514-03'});
assert.equal(otherOwnerTool.status,'BLOCKED','a bound Tool owned by another Character is not the applicant\'s possession');
assert.equal(commands.length,beforeToolAttempts,'BLOCKED ownership cannot commit enrollment');
characterInventoryState={inventories:{[studentId]:[physicalTool],[student2Id]:[]}};
const enrolledWithTool=await service.enrollCharacterInProfessionCourseOfferingV1({
  requestId:'request.enroll.tool-owned.v514-03',characterId:studentId,offeringId:'offering.tool.v514-03'});
assert.equal(enrolledWithTool.status,'ENROLLED','exact bound physical Tool ownership satisfies the course requirement');
const toolEnrollment=worldState.professionCourseOfferingState.offerings
  .find(row=>row.offeringId==='offering.tool.v514-03').enrollments.find(row=>row.characterId===studentId);
assert.deepEqual(toolEnrollment.eligibilityEvidence.ownedToolIds,[toolDefinitionId]);
console.log('V514-03 authoritative Offering mutation, physical Book and Tool evidence, assessment and completion — PASS');
