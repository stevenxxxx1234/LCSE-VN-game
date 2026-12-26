import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require=createRequire(import.meta.url);
const courseCatalog=require('../.test-build/domain/professionCourseCatalog.js');
const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const professionLibrary=require('../.test-build/domain/professionDefinitionLibrary.js');
const rules=require('../.test-build/domain/professionCourseCompletionLedger.js');

const seed=professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
assert.ok(seed);
const professionId='profession.custom.course-ledger.v511';
const courseAId='course.custom.course-ledger.v511.a';
const courseBId='course.custom.course-ledger.v511.b';
const professionDefinition={
  ...structuredClone(seed),id:professionId,definitionVersion:1,
  courseIds:[courseAId,courseBId],qualificationIds:['qualification.custom.v511'],
  bookIds:['book.custom.v511'],toolIds:['tool.custom.v511'],facilityIds:['facility.custom.v511'],
  provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1},
};
const professionState=professionLibrary.createProfessionDefinitionV1(
  professionLibrary.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition:professionDefinition,source:'manual',createdAtWorldHours:1},
);
const profession={
  ...professionLibrary.resolveCurrentProfessionDefinitionCatalogV1(professionState).find(row=>row.id===professionId),
  lifecycle:'active',
};
const makeCourse=(id,patch={})=>({
  schemaVersion:1,definitionVersion:1,id,displayName:'法律服务基础课程',
  description:'建立法律分析、规范理解与专业服务能力。',
  lifecycle:'active',professionDefinitionId:profession.id,
  professionDefinitionVersion:profession.definitionVersion,
  careerTrack:profession.careerTrack,courseKind:'foundation',minimumCareerGrade:1,
  skillNodeIds:[profession.skillTree.nodes[0].nodeId],
  requiredQualificationIds:[],prerequisiteCourseIds:[],
  requiredBookIds:[],requiredToolIds:[],requiredFacilityIds:[],
  durationWorldHours:10,enrollmentCapacity:12,minimumInstructorCount:1,
  deliveryModes:['classroom','workshop'],
  assessmentPolicy:{required:true,allowedAssessmentKinds:['written-exam'],minimumScore:80,minimumReviewerCount:2},
  learningObjectives:['理解职业规范','完成案例分析'],tags:['法律','基础课程'],
  lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','skillNodeIds',
    'requiredQualificationIds','durationWorldHours','assessmentPolicy'],
  provenance:{sourceKind:'player-authored',sourceId:id,catalogVersion:1},
  ...patch,
});
const courseA=makeCourse(courseAId);
const courseB=makeCourse(courseBId,{courseKind:'specialization',prerequisiteCourseIds:[courseAId]});
const character={characterId:'character.course.v511',lifeStatus:'alive',currentCareerGrade:1};
const noRequirements={currentCareerGrade:1};
const assessment={assessmentId:'assessment.course.v511',kind:'written-exam',outcome:'passed',
  score:91,assessedAtWorldHours:220,reviewerCharacterIds:['reviewer.course.one','reviewer.course.two']};
const makeReceipt=(course=courseA,patch={})=>rules.createProfessionCourseCompletionReceiptV1({
  receiptId:'receipt.course.v511.a',requestId:'request.course.v511.a',
  issuedByCharacterId:'character.instructor.v511',character,course,profession,
  evidence:noRequirements,nowWorldHours:220,offeringId:'offering.course.v511.a',
  deliveryMode:'classroom',startedAtWorldHours:210,completedAtWorldHours:220,
  attendedHours:10,instructorCharacterIds:['character.instructor.v511'],facilityIds:[],
  assessment,...patch,
});

const eligible=rules.evaluateProfessionCourseEnrollmentEligibilityV1({
  character,course:courseA,profession,evidence:noRequirements,nowWorldHours:210,
});
assert.deepEqual(eligible,{status:'ELIGIBLE',reasons:[]});
assert.equal(rules.evaluateProfessionCourseEnrollmentEligibilityV1({
  character:{...character,currentCareerGrade:undefined},course:courseA,profession,
  evidence:{},nowWorldHours:210,
}).status,'UNKNOWN','missing career-grade evidence must not be treated as a pass');
assert.equal(rules.evaluateProfessionCourseEnrollmentEligibilityV1({
  character,course:courseA,profession:{...profession,lifecycle:'template'},
  evidence:noRequirements,nowWorldHours:210,
}).status,'UNKNOWN','a non-active profession snapshot cannot authorize enrollment');

const receipt=makeReceipt();
assert.deepEqual(rules.validateProfessionCourseCompletionReceiptV1(receipt,220),[]);
assert.equal(receipt.courseDefinitionVersion,1);
assert.equal(receipt.professionDefinitionVersion,profession.definitionVersion);
assert.ok(receipt.courseDefinitionFingerprint);
assert.ok(receipt.professionDefinitionFingerprint);

const prerequisiteUnknown=rules.evaluateProfessionCourseEnrollmentEligibilityV1({
  character,course:courseB,profession,evidence:noRequirements,nowWorldHours:300,
});
assert.equal(prerequisiteUnknown.status,'UNKNOWN');
assert.ok(prerequisiteUnknown.reasons.includes('COURSE_PRIOR_COMPLETIONS_NOT_MATERIALIZED'));
const prerequisiteBlocked=rules.evaluateProfessionCourseEnrollmentEligibilityV1({
  character,course:courseB,profession,evidence:{...noRequirements,priorCourseReceipts:[]},nowWorldHours:300,
});
assert.equal(prerequisiteBlocked.status,'BLOCKED');
assert.ok(prerequisiteBlocked.reasons.includes('COURSE_PREREQUISITE_NOT_COMPLETED:'+courseAId));
const prerequisiteSatisfied=rules.evaluateProfessionCourseEnrollmentEligibilityV1({
  character,course:courseB,profession,
  evidence:{...noRequirements,priorCourseReceipts:[receipt]},nowWorldHours:300,
});
assert.equal(prerequisiteSatisfied.status,'ELIGIBLE','a valid prior completion receipt satisfies the pinned prerequisite');

const qualifiedCourse=makeCourse(courseAId,{requiredQualificationIds:['qualification.custom.v511']});
assert.equal(rules.evaluateProfessionCourseEnrollmentEligibilityV1({
  character,course:qualifiedCourse,profession,evidence:noRequirements,nowWorldHours:210,
}).status,'UNKNOWN','missing credential ledger remains UNKNOWN');
assert.equal(rules.evaluateProfessionCourseEnrollmentEligibilityV1({
  character,course:qualifiedCourse,profession,evidence:{...noRequirements,qualificationCredentials:[]},nowWorldHours:210,
}).status,'BLOCKED','materialized empty credential ledger blocks the requirement');

for (const [field,requiredId,reason] of [
  ['ownedBookIds','book.custom.v511','COURSE_REQUIRED_BOOK_NOT_OWNED:book.custom.v511'],
  ['ownedToolIds','tool.custom.v511','COURSE_REQUIRED_TOOL_NOT_OWNED:tool.custom.v511'],
  ['accessibleFacilityIds','facility.custom.v511','COURSE_REQUIRED_FACILITY_NOT_ACCESSIBLE:facility.custom.v511'],
]) {
  const resourceCourse=makeCourse(courseAId,{[field==='ownedBookIds'?'requiredBookIds':field==='ownedToolIds'?'requiredToolIds':'requiredFacilityIds']:[requiredId]});
  assert.equal(rules.evaluateProfessionCourseEnrollmentEligibilityV1({
    character,course:resourceCourse,profession,evidence:noRequirements,nowWorldHours:210,
  }).status,'UNKNOWN');
  const blocked=rules.evaluateProfessionCourseEnrollmentEligibilityV1({
    character,course:resourceCourse,profession,evidence:{...noRequirements,[field]:[]},nowWorldHours:210,
  });
  assert.equal(blocked.status,'BLOCKED');
  assert.ok(blocked.reasons.includes(reason));
}

assert.throws(()=>makeReceipt(courseA,{attendedHours:9}),/ATTENDANCE_INSUFFICIENT/);
assert.throws(()=>makeReceipt(courseA,{deliveryMode:'remote'}),/DELIVERY_MODE_NOT_ALLOWED/);
assert.throws(()=>makeReceipt(courseA,{instructorCharacterIds:[]}),/INSTRUCTOR_EVIDENCE_INVALID/);
assert.throws(()=>makeReceipt(courseA,{assessment:{...assessment,score:79}}),/ASSESSMENT_REQUIREMENT_NOT_MET/);
assert.throws(()=>makeReceipt(courseA,{assessment:{...assessment,reviewerCharacterIds:['reviewer.only']}}),/ASSESSMENT_REQUIREMENT_NOT_MET/);
const facilityCourse=makeCourse(courseAId,{requiredFacilityIds:['facility.custom.v511']});
assert.throws(()=>makeReceipt(facilityCourse,{
  facilityIds:['facility.other'],evidence:{...noRequirements,accessibleFacilityIds:['facility.custom.v511']},
}),/FACILITY_EVIDENCE_INVALID/);

const appended=rules.appendCharacterProfessionCourseCompletionReceiptV1({
  characterId:character.characterId,current:[],receipt,nowWorldHours:220,
});
assert.equal(appended.length,1);
assert.deepEqual(appended[0],receipt);
assert.deepEqual(rules.appendCharacterProfessionCourseCompletionReceiptV1({
  characterId:character.characterId,current:appended,receipt,nowWorldHours:220,
}),appended,'replaying the same receipt is idempotent');
assert.throws(()=>rules.appendCharacterProfessionCourseCompletionReceiptV1({
  characterId:'character.other',current:[],receipt,nowWorldHours:220,
}),/OWNER_MISMATCH/);
assert.throws(()=>rules.appendCharacterProfessionCourseCompletionReceiptV1({
  characterId:character.characterId,current:appended,
  receipt:{...receipt,requestId:'request.course.v511.other'},nowWorldHours:220,
}),/EVIDENCE_FINGERPRINT_MISMATCH/);
const conflictingSameId=makeReceipt(courseA,{offeringId:'offering.course.v511.changed'});
assert.throws(()=>rules.appendCharacterProfessionCourseCompletionReceiptV1({
  characterId:character.characterId,current:appended,receipt:conflictingSameId,nowWorldHours:220,
}),/RECEIPT_ID_CONFLICT/);
const differentRequest=makeReceipt(courseA,{receiptId:'receipt.course.v511.b',requestId:receipt.requestId});
assert.throws(()=>rules.appendCharacterProfessionCourseCompletionReceiptV1({
  characterId:character.characterId,current:appended,receipt:differentRequest,nowWorldHours:220,
}),/REQUEST_ALREADY_USED/);
assert.ok(rules.validateCharacterProfessionCourseCompletionLedgerV1({
  characterId:character.characterId,receipts:[receipt,{...receipt}],nowWorldHours:220,
}).errors.some(error=>error.includes('RECEIPT_ID_DUPLICATE')));
assert.ok(rules.validateProfessionCourseCompletionReceiptV1({
  ...receipt,attendedHours:1,
},220).includes('COURSE_RECEIPT:EVIDENCE_FINGERPRINT_MISMATCH'));

const store=readFileSync('stores/useCharacterStore.ts','utf8');
const command=readFileSync('domain/gameCommand.ts','utf8');
const extension=readFileSync('domain/v511ModelExtensions.ts','utf8');
assert.match(store,/professionCourseCompletionReceipts: safeProfessionCourseCompletionReceipts/);
assert.match(store,/profession-course:completion-ledger:store/);
assert.match(store,/不能通过通用 upsert 导入或覆盖/);
assert.match(store,/不能通过主角初始化注入/);
assert.match(command,/character\.profession-course\.completion\.record/);
assert.match(extension,/professionCourseCompletionReceipts\?: ProfessionCourseCompletionReceiptV1\[\]/);
console.log('PRE-09/V511 course enrollment evidence, exact-version completion receipt and protected Character ledger — PASS');
