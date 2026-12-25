import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require=createRequire(import.meta.url);
const course=require('../.test-build/domain/professionCourseCatalog.js');
const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const professionLibrary=require('../.test-build/domain/professionDefinitionLibrary.js');
const {
  createEmptyProfessionCourseLibraryStateV1: empty,
  validateProfessionCourseDefinitionV1: validateDefinition,
  validateProfessionCourseLibraryStateV1: validateState,
  resolveCurrentProfessionCourseCatalogV1: resolve,
  createProfessionCourseDefinitionV1: create,
  createProfessionCourseDefinitionsBulkV1: bulkCreate,
  updateProfessionCourseDefinitionV1: update,
  duplicateProfessionCourseDefinitionV1: duplicate,
  retireProfessionCourseDefinitionV1: retire,
  getProfessionCourseReferencesV1: references,
  filterProfessionCourseCatalogV1: filter,
}=course;

const seed=professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
assert.ok(seed,'expected canonical life-profession seed');
const courseAId='course.life.legal-foundation';
const courseBId='course.life.legal-research';
const courseCId='course.life.legal-compliance';
const professionId='profession.custom.legal-academy.v479';
const professionDefinition={
  ...seed,
  id:professionId,
  definitionVersion:1,
  courseIds:[courseAId,courseBId,courseCId,'course.life.legal-foundation.copy'],
  skillTree:{nodes:seed.skillTree.nodes.map(row=>({...row}))},
  provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1},
};
const professionState=professionLibrary.createProfessionDefinitionV1(
  professionLibrary.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition:professionDefinition,source:'manual',createdAtWorldHours:1},
);
const profession=professionLibrary.resolveCurrentProfessionDefinitionCatalogV1(professionState)
  .find(row=>row.id===professionId);
assert.ok(profession,'profession snapshot must be persisted in its authoritative versioned library');

const makeCourse=(id,patch={})=>({
  schemaVersion:1,definitionVersion:1,id,displayName:'法律服务基础课程',
  description:'建立法律分析、规范理解与专业服务能力。',
  lifecycle:'draft',professionDefinitionId:profession.id,
  professionDefinitionVersion:profession.definitionVersion,
  careerTrack:'life',courseKind:'foundation',minimumCareerGrade:1,
  skillNodeIds:[profession.skillTree.nodes[0].nodeId],
  requiredQualificationIds:[],prerequisiteCourseIds:[],
  requiredBookIds:[],requiredToolIds:[],requiredFacilityIds:[],
  durationWorldHours:120,enrollmentCapacity:24,minimumInstructorCount:1,
  deliveryModes:['classroom','workshop'],
  assessmentPolicy:{required:true,allowedAssessmentKinds:['written-exam','practical-exam'],minimumScore:70,minimumReviewerCount:1},
  learningObjectives:['理解职业规范','完成案例分析'],tags:['法律','基础课程'],
  lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','skillNodeIds','requiredQualificationIds','durationWorldHours','assessmentPolicy'],
  provenance:{sourceKind:'player-authored',sourceId:id,catalogVersion:1},
  ...patch,
});

const a=makeCourse(courseAId);
assert.deepEqual(validateDefinition(a,profession),[]);
assert.ok(validateDefinition({...a,careerTrack:'cultivation'},profession).includes('PROFESSION_COURSE:CAREER_TRACK_MISMATCH'));
assert.ok(validateDefinition({...a,minimumCareerGrade:6},profession).includes('PROFESSION_COURSE:CAREER_GRADE'));
assert.ok(validateDefinition({...a,skillNodeIds:['skill.node.missing']},profession).includes('PROFESSION_COURSE:SKILL_NODE_NOT_IN_PROFESSION_TREE'));
assert.ok(validateDefinition({...a,description:'动物训练课程。'},profession).some(x=>x.includes('GLOBAL_CONTENT')));
assert.ok(validateDefinition({...a,durationWorldHours:0},profession).includes('PROFESSION_COURSE:DURATION'));
assert.ok(validateDefinition({...a,enrollmentCapacity:0},profession).includes('PROFESSION_COURSE:CAPACITY'));

let state=empty();
assert.deepEqual(validateState(state,professionState),[]);
state=create(state,professionState,{definition:a,source:'manual',createdAtWorldHours:10});
assert.equal(state.revision,1);
assert.equal(resolve(state,professionState)[0].id,courseAId);
assert.deepEqual(validateState(state,professionState),[]);

const b=makeCourse(courseBId,{courseKind:'specialization',prerequisiteCourseIds:[courseAId]});
state=bulkCreate(state,professionState,{definitions:[b],source:'manual',createdAtWorldHours:20});
assert.equal(state.revision,2);
assert.equal(references(state,professionState,courseAId).length,1);
assert.equal(filter(state,professionState,{courseKind:'specialization'})[0].id,courseBId);
assert.throws(()=>retire({state,professions:professionState,courseId:courseAId,expectedVersion:1,retiredAtWorldHours:21}),/COURSE_HAS_DEPENDENTS/);

const currentA=resolve(state,professionState,{includeRetired:true}).find(row=>row.id===courseAId);
const updatedA={...currentA,definitionVersion:2,description:'修订后的法律基础课程。'};
const stateAfterUpdate=update({state,professions:professionState,courseId:courseAId,expectedVersion:1,candidate:updatedA,source:'manual',updatedAtWorldHours:30});
assert.deepEqual(stateAfterUpdate.records.filter(row=>row.definition.id===courseAId).map(row=>row.definition.definitionVersion),[1,2]);
assert.throws(()=>update({state:stateAfterUpdate,professions:professionState,courseId:courseAId,expectedVersion:1,candidate:{...updatedA,definitionVersion:3},source:'manual',updatedAtWorldHours:31}),/VERSION_CONFLICT/);

const candidateB=resolve(stateAfterUpdate,professionState).find(row=>row.id===courseBId);
const cycleA={...resolve(stateAfterUpdate,professionState).find(row=>row.id===courseAId),definitionVersion:3,prerequisiteCourseIds:[courseBId]};
assert.throws(()=>update({state:stateAfterUpdate,professions:professionState,courseId:courseAId,expectedVersion:2,candidate:cycleA,source:'manual',updatedAtWorldHours:32}),/PREREQUISITE_CYCLE/);

const aiId=courseCId;
const aiProposal=makeCourse(aiId,{
 lifecycle:'proposed',
 provenance:{sourceKind:'ai-proposal',sourceId:aiId,catalogVersion:1},
});
const aiState=create(stateAfterUpdate,professionState,{definition:aiProposal,source:'ai',createdAtWorldHours:40});
assert.equal(resolve(aiState,professionState,{includeRetired:true}).find(row=>row.id===aiId).lifecycle,'proposed');
const aiUpdate={...aiProposal,definitionVersion:2,professionDefinitionVersion:999};
assert.throws(()=>update({state:aiState,professions:professionState,courseId:aiId,expectedVersion:1,candidate:aiUpdate,source:'ai',updatedAtWorldHours:41}),/DEFINITION_INVALID|LOCKED_FIELD/);

const duplicated=duplicate({state:aiState,professions:professionState,sourceCourseId:courseAId,newCourseId:'course.life.legal-foundation.copy',newDisplayName:'法律基础课程副本',createdAtWorldHours:50});
assert.ok(resolve(duplicated,professionState).some(row=>row.id==='course.life.legal-foundation.copy'));
const retired=retire({state:duplicated,professions:professionState,courseId:courseCId,expectedVersion:1,retiredAtWorldHours:60});
assert.ok(!resolve(retired,professionState).some(row=>row.id===courseCId));
assert.ok(resolve(retired,professionState,{includeRetired:true}).some(row=>row.id===courseCId&&row.lifecycle==='retired'));
assert.deepEqual(validateState(retired,professionState),[]);
console.log('V479 typed Profession Course Definition catalog, profession snapshot binding, curriculum constraints and append-only lifecycle — PASS');
