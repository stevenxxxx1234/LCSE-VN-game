import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const professionLibrary=require('../.test-build/domain/professionDefinitionLibrary.js');
const offeringRules=require('../.test-build/domain/professionCourseOfferingRuntime.js');
const completionRules=require('../.test-build/domain/professionCourseCompletionLedger.js');

const seed=professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
assert.ok(seed);
const professionId='profession.custom.course-offering.v512';
const courseId='course.custom.course-offering.v512';
const professionDraft={
  ...structuredClone(seed),id:professionId,definitionVersion:1,
  courseIds:[courseId],qualificationIds:[],bookIds:[],toolIds:[],facilityIds:[],
  provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1},
};
const professionState=professionLibrary.createProfessionDefinitionV1(
  professionLibrary.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition:professionDraft,source:'manual',createdAtWorldHours:1},
);
const profession={
  ...professionLibrary.resolveCurrentProfessionDefinitionCatalogV1(professionState).find(row=>row.id===professionId),
  lifecycle:'active',
};
const course={
  schemaVersion:1,definitionVersion:1,id:courseId,displayName:'职业课程运行时基础',
  description:'课程开设、报名、排课、签到与考核。',
  lifecycle:'active',professionDefinitionId:profession.id,
  professionDefinitionVersion:profession.definitionVersion,careerTrack:profession.careerTrack,
  courseKind:'foundation',minimumCareerGrade:1,skillNodeIds:[profession.skillTree.nodes[0].nodeId],
  requiredQualificationIds:[],prerequisiteCourseIds:[],requiredBookIds:[],requiredToolIds:[],
  requiredFacilityIds:[],durationWorldHours:10,enrollmentCapacity:1,minimumInstructorCount:1,
  deliveryModes:['classroom','workshop'],
  assessmentPolicy:{required:true,allowedAssessmentKinds:['written-exam'],minimumScore:80,minimumReviewerCount:2},
  learningObjectives:['掌握课程基础'],tags:['基础'],lockedFields:['professionDefinitionId',
    'professionDefinitionVersion','careerTrack','skillNodeIds','requiredQualificationIds',
    'durationWorldHours','assessmentPolicy'],
  provenance:{sourceKind:'player-authored',sourceId:courseId,catalogVersion:1},
};
const instructor='character.instructor.v512';
const student='character.student.v512';
const evidence={currentCareerGrade:1};
const makeOffering=(patch={})=>offeringRules.createProfessionCourseOfferingV1({
  offeringId:'offering.course.v512',createdByCharacterId:instructor,course,profession,
  deliveryMode:'classroom',createdAtWorldHours:190,
  enrollmentOpenAtWorldHours:195,enrollmentCloseAtWorldHours:200,
  instructorCharacterIds:[instructor],facilityIds:[],
  sessions:[
    {sessionId:'session.course.v512.1',scheduledStartWorldHours:210,scheduledEndWorldHours:215},
    {sessionId:'session.course.v512.2',scheduledStartWorldHours:215,scheduledEndWorldHours:220},
  ],
  ...patch,
});
const offering=makeOffering();
assert.equal(offering.status,'open');
assert.equal(offering.startsAtWorldHours,210);
assert.equal(offering.endsAtWorldHours,220);
const freshState=offeringRules.appendProfessionCourseOfferingV1({
  state:offeringRules.createEmptyProfessionCourseOfferingStateV1(),
  offering,course,profession,nowWorldHours:190,
});
let state=freshState;
assert.equal(state.revision,1);
assert.deepEqual(offeringRules.validateProfessionCourseOfferingStateV1({
  state,resolveCourse:(id,version)=>id===course.id&&version===course.definitionVersion?course:null,
  resolveProfession:(id,version)=>id===profession.id&&version===profession.definitionVersion?profession:null,
  nowWorldHours:190,
}),[]);

const enrolled=offeringRules.enrollProfessionCourseCandidateV1({
  state,offeringId:offering.offeringId,course,profession,
  character:{characterId:student,lifeStatus:'alive',currentCareerGrade:1},
  evidence,nowWorldHours:198,
});
assert.equal(enrolled.eligibility.status,'ELIGIBLE');
state=enrolled.state;
assert.equal(state.offerings[0].enrollments.length,1);
assert.equal(state.offerings[0].enrollments[0].lifeStatusAtEnrollment,'alive');
assert.equal(state.offerings[0].enrollments[0].eligibilityEvidence.currentCareerGrade,1);

const unknown=offeringRules.enrollProfessionCourseCandidateV1({
  state:freshState,
  offeringId:offering.offeringId,course,profession,
  character:{characterId:'character.unknown.v512',lifeStatus:'alive'},
  evidence:{},nowWorldHours:198,
});
assert.equal(unknown.eligibility.status,'UNKNOWN');
assert.equal(unknown.state.offerings[0].enrollments.length,0);
const blocked=offeringRules.enrollProfessionCourseCandidateV1({
  state:offeringRules.createEmptyProfessionCourseOfferingStateV1(),
  offeringId:offering.offeringId,course,profession,
  character:{characterId:'character.blocked.v512',lifeStatus:'alive',currentCareerGrade:0},
  evidence:{currentCareerGrade:0},nowWorldHours:198,
});
assert.equal(blocked.eligibility.status,'BLOCKED');
assert.equal(blocked.state.offerings[0].enrollments.length,0);
const notAlive=offeringRules.enrollProfessionCourseCandidateV1({
  state:freshState,offeringId:offering.offeringId,course,profession,
  character:{characterId:'character.not-alive.v512',lifeStatus:'deceased',currentCareerGrade:1},
  evidence,nowWorldHours:198,
});
assert.equal(notAlive.eligibility.status,'BLOCKED');
assert.ok(notAlive.eligibility.reasons.includes('COURSE_CANDIDATE_CHARACTER_INVALID_OR_NOT_ALIVE'));
assert.equal(notAlive.state.offerings[0].enrollments.length,0);
assert.throws(()=>offeringRules.enrollProfessionCourseCandidateV1({
  state,offeringId:offering.offeringId,course,profession,
  character:{characterId:'character.second.v512',lifeStatus:'alive',currentCareerGrade:1},
  evidence,nowWorldHours:198,
}),/CAPACITY_FULL/);

const withdrawn=offeringRules.withdrawProfessionCourseEnrollmentV1({
  state,offeringId:offering.offeringId,characterId:student,nowWorldHours:199,
});
assert.equal(withdrawn.offerings[0].enrollments[0].status,'withdrawn');
assert.throws(()=>offeringRules.startProfessionCourseSessionV1({
  state,offeringId:offering.offeringId,sessionId:'session.course.v512.1',nowWorldHours:209,
}),/START_WINDOW_INVALID/);

state=offeringRules.startProfessionCourseSessionV1({
  state,offeringId:offering.offeringId,sessionId:'session.course.v512.1',nowWorldHours:210,
});
assert.equal(state.offerings[0].status,'in-progress');
state=offeringRules.completeProfessionCourseSessionV1({
  state,offeringId:offering.offeringId,sessionId:'session.course.v512.1',nowWorldHours:215,
});
const attendance1={
  attendanceId:'attendance.course.v512.1',characterId:student,
  attendedStartWorldHours:210,attendedEndWorldHours:215,
  recordedAtWorldHours:216,recordedByCharacterId:instructor,
};
assert.throws(()=>offeringRules.recordProfessionCourseAttendanceV1({
  state,offeringId:offering.offeringId,sessionId:'session.course.v512.1',
  attendance:{...attendance1,recordedByCharacterId:'character.stranger.v512'},nowWorldHours:216,
}),/NOT_INSTRUCTOR/);
state=offeringRules.recordProfessionCourseAttendanceV1({
  state,offeringId:offering.offeringId,sessionId:'session.course.v512.1',
  attendance:attendance1,nowWorldHours:216,
});
assert.throws(()=>offeringRules.recordProfessionCourseAttendanceV1({
  state,offeringId:offering.offeringId,sessionId:'session.course.v512.1',
  attendance:{...attendance1,attendanceId:'attendance.course.v512.duplicate'},nowWorldHours:216,
}),/ATTENDANCE_DUPLICATE/);

state=offeringRules.startProfessionCourseSessionV1({
  state,offeringId:offering.offeringId,sessionId:'session.course.v512.2',nowWorldHours:215,
});
state=offeringRules.completeProfessionCourseSessionV1({
  state,offeringId:offering.offeringId,sessionId:'session.course.v512.2',nowWorldHours:220,
});
state=offeringRules.recordProfessionCourseAttendanceV1({
  state,offeringId:offering.offeringId,sessionId:'session.course.v512.2',
  attendance:{attendanceId:'attendance.course.v512.2',characterId:student,
    attendedStartWorldHours:215,attendedEndWorldHours:220,recordedAtWorldHours:221,
    recordedByCharacterId:instructor},nowWorldHours:221,
});
assert.throws(()=>offeringRules.recordProfessionCourseAssessmentV1({
  state,offeringId:offering.offeringId,course,
  assessment:{assessmentId:'assessment.early.v512',characterId:student,kind:'written-exam',
    outcome:'passed',score:90,assessedAtWorldHours:219,
    reviewerCharacterIds:['reviewer.one.v512','reviewer.two.v512']},nowWorldHours:221,
}),/ASSESSMENT_BEFORE_OFFERING_END/);
state=offeringRules.recordProfessionCourseAssessmentV1({
  state,offeringId:offering.offeringId,course,
  assessment:{assessmentId:'assessment.course.v512',characterId:student,kind:'written-exam',
    outcome:'passed',score:91,assessedAtWorldHours:222,
    reviewerCharacterIds:['reviewer.one.v512','reviewer.two.v512']},nowWorldHours:222,
});
assert.throws(()=>offeringRules.recordProfessionCourseAssessmentV1({
  state,offeringId:offering.offeringId,course,
  assessment:{assessmentId:'assessment.low.v512',characterId:student,kind:'written-exam',
    outcome:'passed',score:79,assessedAtWorldHours:222,
    reviewerCharacterIds:['reviewer.one.v512','reviewer.two.v512']},nowWorldHours:222,
}),/ASSESSMENT_POLICY_NOT_MET/);
state=offeringRules.completeProfessionCourseOfferingV1({
  state,offeringId:offering.offeringId,nowWorldHours:222,
});
assert.equal(state.offerings[0].status,'completed');

const receipt=offeringRules.createProfessionCourseOfferingCompletionReceiptV1({
  state,offeringId:offering.offeringId,characterId:student,course,profession,
  issuedByCharacterId:instructor,receiptId:'receipt.course.v512',requestId:'request.course.v512',
  nowWorldHours:222,
});
assert.equal(receipt.courseId,course.id);
assert.equal(receipt.offeringId,offering.offeringId);
assert.equal(receipt.attendedHours,10);
assert.equal(receipt.assessment.score,91);
assert.deepEqual(completionRules.validateProfessionCourseCompletionReceiptV1(receipt,222),[]);
state=offeringRules.markProfessionCourseEnrollmentCompletedV1({
  state,offeringId:offering.offeringId,characterId:student,completionReceiptId:receipt.receiptId,
});
assert.equal(state.offerings[0].enrollments[0].status,'completed');
assert.deepEqual(offeringRules.validateProfessionCourseOfferingStateV1({
  state,resolveCourse:()=>course,resolveProfession:()=>profession,nowWorldHours:222,
}),[]);

assert.throws(()=>offeringRules.createProfessionCourseOfferingV1({
  ...{offeringId:'offering.overlap.v512',createdByCharacterId:instructor,course,profession,
    deliveryMode:'classroom',createdAtWorldHours:190,enrollmentOpenAtWorldHours:195,
    enrollmentCloseAtWorldHours:200,instructorCharacterIds:[instructor],facilityIds:[],
    sessions:[
      {sessionId:'session.overlap.one.v512',scheduledStartWorldHours:210,scheduledEndWorldHours:216},
      {sessionId:'session.overlap.two.v512',scheduledStartWorldHours:215,scheduledEndWorldHours:220},
    ]},
}),/SESSION_OVERLAP/);
assert.throws(()=>offeringRules.createProfessionCourseOfferingV1({
  offeringId:'offering.short.v512',createdByCharacterId:instructor,course,profession,
  deliveryMode:'classroom',createdAtWorldHours:190,enrollmentOpenAtWorldHours:195,
  enrollmentCloseAtWorldHours:200,instructorCharacterIds:[instructor],facilityIds:[],
  sessions:[{sessionId:'session.short.v512',scheduledStartWorldHours:210,scheduledEndWorldHours:215}],
}),/SCHEDULED_HOURS_INSUFFICIENT/);
assert.throws(()=>offeringRules.createProfessionCourseOfferingV1({
  offeringId:'offering.no-instructor.v512',createdByCharacterId:instructor,course,profession,
  deliveryMode:'classroom',createdAtWorldHours:190,enrollmentOpenAtWorldHours:195,
  enrollmentCloseAtWorldHours:200,instructorCharacterIds:[],facilityIds:[],
  sessions:[{sessionId:'session.no-instructor.v512',scheduledStartWorldHours:210,scheduledEndWorldHours:220}],
}),/INSTRUCTOR_COUNT_INVALID/);
assert.throws(()=>offeringRules.createProfessionCourseOfferingV1({
  offeringId:'offering.wrong-mode.v512',createdByCharacterId:instructor,course,profession,
  deliveryMode:'remote',createdAtWorldHours:190,enrollmentOpenAtWorldHours:195,
  enrollmentCloseAtWorldHours:200,instructorCharacterIds:[instructor],facilityIds:[],
  sessions:[{sessionId:'session.wrong-mode.v512',scheduledStartWorldHours:210,scheduledEndWorldHours:220}],
}),/DELIVERY_MODE_NOT_ALLOWED/);
assert.throws(()=>offeringRules.createProfessionCourseOfferingV1({
  offeringId:'offering.version.v512',createdByCharacterId:instructor,course:{...course,definitionVersion:2},profession,
  deliveryMode:'classroom',createdAtWorldHours:190,enrollmentOpenAtWorldHours:195,
  enrollmentCloseAtWorldHours:200,instructorCharacterIds:[instructor],facilityIds:[],
  sessions:[{sessionId:'session.version.v512',scheduledStartWorldHours:210,scheduledEndWorldHours:220}],
}),/DEFINITION_INVALID/);
assert.throws(()=>offeringRules.appendProfessionCourseOfferingV1({
  state,offering,course,profession,nowWorldHours:222,
}),/ID_ALREADY_EXISTS/);
console.log('PRE-09/V512 profession course offering, enrollment, session, attendance, assessment and completion receipt flow — PASS');
