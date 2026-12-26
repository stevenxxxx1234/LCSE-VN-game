import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const catalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const offeringRules=require('../.test-build/domain/professionCourseOfferingRuntime.js');
const careerRules=require('../.test-build/domain/professionCareerProgressionRules.js');
const completionLedger=require('../.test-build/domain/professionCourseCompletionLedger.js');
const closure=require('../.test-build/domain/professionCareerCourseReferenceClosure.js');
const seed=catalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
assert.ok(seed);
const professionId='profession.custom.v514-closure',courseId='course.custom.v514-closure';
const studentId='character.student.v514-closure',instructorId='character.instructor.v514-closure';
const profession={...structuredClone(seed),id:professionId,lifecycle:'active',courseIds:[courseId],
  provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1}};
const professionLibrary={schemaVersion:1,revision:1,records:[{schemaVersion:1,recordId:professionId+'@1',
  changeKind:'create',createdAtWorldHours:1,definition:profession}]};
const course={schemaVersion:1,definitionVersion:1,id:courseId,displayName:'课程证据闭合测试',
  description:'课程完成证据与职业等级精确版本引用验证。',lifecycle:'active',professionDefinitionId:professionId,
  professionDefinitionVersion:1,careerTrack:profession.careerTrack,courseKind:'foundation',minimumCareerGrade:1,
  skillNodeIds:[profession.skillTree.nodes[0].nodeId],requiredQualificationIds:[],prerequisiteCourseIds:[],
  requiredBookIds:[],requiredToolIds:[],requiredFacilityIds:[],durationWorldHours:10,enrollmentCapacity:10,
  minimumInstructorCount:1,deliveryModes:['classroom'],
  assessmentPolicy:{required:false,allowedAssessmentKinds:[],minimumScore:70,minimumReviewerCount:1},
  learningObjectives:['掌握课程内容'],tags:['V514'],lockedFields:['professionDefinitionId',
    'professionDefinitionVersion','careerTrack','skillNodeIds','durationWorldHours'],
  provenance:{sourceKind:'player-authored',sourceId:courseId,catalogVersion:1}};
const courseLibrary={schemaVersion:1,revision:1,records:[{schemaVersion:1,recordId:courseId+'@1',
  changeKind:'create',createdAtWorldHours:2,definition:course}]};
const offering=offeringRules.createProfessionCourseOfferingV1({offeringId:'offering.v514-closure',
  createdByCharacterId:instructorId,course,profession,deliveryMode:'classroom',
  enrollmentOpenAtWorldHours:2,enrollmentCloseAtWorldHours:4,instructorCharacterIds:[instructorId],
  facilityIds:[],sessions:[{sessionId:'session.v514-closure',scheduledStartWorldHours:5,
    scheduledEndWorldHours:15}],createdAtWorldHours:1});
let offeringState=offeringRules.appendProfessionCourseOfferingV1({
  state:offeringRules.createEmptyProfessionCourseOfferingStateV1(),offering,course,profession,nowWorldHours:1});
const enrolled=offeringRules.enrollProfessionCourseCandidateV1({state:offeringState,
  offeringId:offering.offeringId,course,profession,
  character:{characterId:studentId,lifeStatus:'alive',currentCareerGrade:1},
  evidence:{currentCareerGrade:1},nowWorldHours:3});
assert.equal(enrolled.eligibility.status,'ELIGIBLE');
offeringState=enrolled.state;
offeringState=offeringRules.startProfessionCourseSessionV1({state:offeringState,offeringId:offering.offeringId,
  sessionId:'session.v514-closure',nowWorldHours:5});
offeringState=offeringRules.completeProfessionCourseSessionV1({state:offeringState,offeringId:offering.offeringId,
  sessionId:'session.v514-closure',nowWorldHours:15});
offeringState=offeringRules.recordProfessionCourseAttendanceV1({state:offeringState,offeringId:offering.offeringId,
  sessionId:'session.v514-closure',attendance:{attendanceId:'attendance.v514-closure',characterId:studentId,
    recordedByCharacterId:instructorId,attendedStartWorldHours:5,attendedEndWorldHours:15,recordedAtWorldHours:15},
  nowWorldHours:15});
offeringState=offeringRules.completeProfessionCourseOfferingV1({state:offeringState,
  offeringId:offering.offeringId,nowWorldHours:15});
const receipt=offeringRules.createProfessionCourseOfferingCompletionReceiptV1({state:offeringState,
  offeringId:offering.offeringId,characterId:studentId,course,profession,issuedByCharacterId:instructorId,
  receiptId:'receipt.v514-closure',requestId:'request.v514-closure',nowWorldHours:15});
offeringState=offeringRules.markProfessionCourseEnrollmentCompletedV1({state:offeringState,
  offeringId:offering.offeringId,characterId:studentId,completionReceiptId:receipt.receiptId});
const progression=careerRules.createProfessionCareerProgressionV1({characterId:studentId,profession,
  startedAtWorldHours:1,entryEvidenceFingerprint:'1234abcd'});
const student={characterId:studentId,professionCareerProgressions:[progression],
  professionCourseCompletionReceipts:[receipt]};
const instructor={characterId:instructorId};
const input={characters:[student,instructor],professionDefinitionLibrary:professionLibrary,
  professionCourseLibrary:courseLibrary,offeringState,nowWorldHours:15};
const valid=closure.validateProfessionCareerCourseReferenceClosureV1(input);
assert.equal(valid.ok,true,valid.errors.join('|'));
const missingCareerDefinition=closure.validateProfessionCareerCourseReferenceClosureV1({
  ...input,professionDefinitionLibrary:{schemaVersion:1,revision:0,records:[]}});
assert.equal(missingCareerDefinition.ok,false);
assert.ok(missingCareerDefinition.errors.some(error=>error.includes('CAREER_DEFINITION_NOT_FOUND')
  ||error.includes('COURSE_PROFESSION_NOT_FOUND')));
const wrongCourseHistory=closure.validateProfessionCareerCourseReferenceClosureV1({
  ...input,professionCourseLibrary:{schemaVersion:1,revision:0,records:[]}});
assert.equal(wrongCourseHistory.ok,false);
assert.ok(wrongCourseHistory.errors.some(error=>error.includes('COURSE_DEFINITION_NOT_FOUND')));
const wrongFingerprint={...receipt,courseDefinitionFingerprint:'deadbeef'};
wrongFingerprint.evidenceFingerprint=completionLedger.fingerprintProfessionCourseCompletionReceiptPayloadV1(wrongFingerprint);
const fingerprintResult=closure.validateProfessionCareerCourseReferenceClosureV1({
  ...input,characters:[{...student,professionCourseCompletionReceipts:[wrongFingerprint]},instructor]});
assert.equal(fingerprintResult.ok,false);
assert.ok(fingerprintResult.errors.some(error=>error.includes('COURSE_FINGERPRINT_MISMATCH')));
const missingInstructor=closure.validateProfessionCareerCourseReferenceClosureV1({ ...input,characters:[student] });
assert.equal(missingInstructor.ok,false);
assert.ok(missingInstructor.errors.some(error=>error.includes('RECEIPT_CHARACTER_REFERENCE_MISSING')
  ||error.includes('OFFERING_STAFF_REFERENCE_MISSING')));
const incompleteEnrollment=structuredClone(offeringState);
incompleteEnrollment.offerings[0].enrollments[0].completionReceiptId='receipt.missing.v514';
const incomplete=closure.validateProfessionCareerCourseReferenceClosureV1({...input,offeringState:incompleteEnrollment});
assert.equal(incomplete.ok,false);
assert.ok(incomplete.errors.some(error=>error.includes('COMPLETED_ENROLLMENT_WITHOUT_RECEIPT')
  ||error.includes('ENROLLMENT_RECEIPT_MISMATCH')));
const malformed=closure.validateProfessionCareerCourseReferenceClosureV1({
  characters:[],professionDefinitionLibrary:{schemaVersion:1,revision:0,records:[]},
  professionCourseLibrary:{schemaVersion:1,revision:0,records:[]},
  offeringState:{schemaVersion:1,revision:1,offerings:[null]},nowWorldHours:0,
});
assert.equal(malformed.ok,false);
assert.ok(malformed.errors.some(error=>error.includes('OFFERING')));
const preflight=readFileSync('domain/saveBundlePreflight.ts','utf8');
const transaction=readFileSync('services/turnTransaction.ts','utf8');
assert.match(preflight,/validateProfessionCareerCourseReferenceClosureV1/);
assert.match(preflight,/完整存档职业生涯\/课程证据引用预检失败/);
assert.match(preflight,/回合快照.*职业生涯\/课程证据引用预检失败/);
assert.match(transaction,/validateProfessionCareerCourseReferenceClosureV1/);
assert.match(transaction,/回合快照职业生涯\/课程证据引用无效/);
console.log('V514-02 exact Profession/Course history, V511 receipt-to-Offering closure, V513 career-grade rule binding and SaveBundle/Undo preflight — PASS');
