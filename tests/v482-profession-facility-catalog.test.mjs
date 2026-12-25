import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require=createRequire(import.meta.url);
const facility=require('../.test-build/domain/professionFacilityCatalog.js');
const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const professionLibrary=require('../.test-build/domain/professionDefinitionLibrary.js');

const seed=professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
assert.ok(seed,'expected canonical profession seed');
const professionId='profession.custom.v482-education';
const facilityId='facility.life.v482-classroom';
const courseId='course.life.v482-foundation';
const duplicateFacilityId='facility.life.v482-classroom.copy';
const professionDefinition={
 ...seed,id:professionId,definitionVersion:1,
 facilityIds:[facilityId,duplicateFacilityId],courseIds:[courseId],
 provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1},
};
const professionState=professionLibrary.createProfessionDefinitionV1(
 professionLibrary.createEmptyProfessionDefinitionLibraryStateV1(),
 {definition:professionDefinition,source:'manual',createdAtWorldHours:12},
);
const profession=professionLibrary.resolveCurrentProfessionDefinitionCatalogV1(professionState)
 .find(row=>row.id===professionId);
assert.ok(profession);

const makeFacility=(id,patch={})=>({
 schemaVersion:1,definitionVersion:1,id,
 displayName:'法律服务教学设施蓝图',
 description:'用于职业法律理论学习、案例研讨与资格考核的教学设施定义。',
 lifecycle:'draft',professionDefinitionId:profession.id,
 professionDefinitionVersion:profession.definitionVersion,careerTrack:'life',
 facilityKind:'classroom',supportedSkillNodeIds:[profession.skillTree.nodes[0].nodeId],
 supportedCourseIds:[courseId],requiredQualificationIds:[],requiredBookIds:[],requiredToolIds:[],
 learnerCapacity:24,instructorCapacity:2,staffCapacity:4,maximumConcurrentCourses:2,
 operatingWorldHoursPerCycle:40,deliveryModes:['classroom','workshop'],
 accessPolicy:'enrollment',serviceCapabilities:['理论授课','案例研讨'],tags:['教学','职业教育'],
 lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','facilityKind',
  'supportedSkillNodeIds','supportedCourseIds','learnerCapacity','instructorCapacity',
  'staffCapacity','maximumConcurrentCourses','deliveryModes','accessPolicy'],
 provenance:{sourceKind:'player-authored',sourceId:id,catalogVersion:1},
 ...patch,
});
const valid=makeFacility(facilityId);
assert.deepEqual(facility.validateProfessionFacilityDefinitionV1(valid,profession),[]);
assert.ok(facility.validateProfessionFacilityDefinitionV1({...valid,careerTrack:'cultivation'},profession).includes('PROFESSION_FACILITY:CAREER_TRACK_MISMATCH'));
assert.ok(facility.validateProfessionFacilityDefinitionV1({...valid,learnerCapacity:0},profession).includes('PROFESSION_FACILITY:LEARNER_CAPACITY'));
assert.ok(facility.validateProfessionFacilityDefinitionV1({...valid,staffCapacity:1},profession).includes('PROFESSION_FACILITY:STAFF_CAPACITY'));
assert.ok(facility.validateProfessionFacilityDefinitionV1({...valid,supportedSkillNodeIds:['skill.node.missing']},profession).includes('PROFESSION_FACILITY:SKILL_NODE_NOT_IN_PROFESSION_TREE'));
assert.ok(facility.validateProfessionFacilityDefinitionV1({...valid,supportedCourseIds:['course.missing']},profession).includes('PROFESSION_FACILITY:COURSE_NOT_LINKED'));
assert.ok(facility.validateProfessionFacilityDefinitionV1({...valid,description:'动物训练场。'},profession).some(x=>x.includes('GLOBAL_CONTENT')));

const empty=facility.createEmptyProfessionFacilityLibraryStateV1();
assert.deepEqual(facility.validateProfessionFacilityLibraryStateV1(empty,professionState),[]);
const first=facility.createProfessionFacilityDefinitionV1(empty,professionState,{definition:valid,source:'manual',createdAtWorldHours:24});
assert.equal(first.revision,1);
assert.deepEqual(facility.validateProfessionFacilityLibraryStateV1(first,professionState),[]);
assert.equal(facility.resolveCurrentProfessionFacilityCatalogV1(first,professionState)[0].id,facilityId);
assert.equal(facility.filterProfessionFacilityCatalogV1(first,professionState,{facilityKind:'classroom'}).length,1);

const second=facility.updateProfessionFacilityDefinitionV1({
 state:first,professions:professionState,facilityId,expectedVersion:1,
 candidate:{...valid,definitionVersion:2,description:'修订版法律服务教学设施蓝图。'},
 source:'manual',updatedAtWorldHours:48,
});
assert.deepEqual(second.records.filter(row=>row.definition.id===facilityId).map(row=>row.definition.definitionVersion),[1,2]);
assert.throws(()=>facility.updateProfessionFacilityDefinitionV1({
 state:second,professions:professionState,facilityId,expectedVersion:1,
 candidate:{...valid,definitionVersion:3},source:'manual',updatedAtWorldHours:49,
}),/VERSION_CONFLICT/);
assert.throws(()=>facility.updateProfessionFacilityDefinitionV1({
 state:first,professions:professionState,facilityId,expectedVersion:1,
 candidate:{...valid,definitionVersion:2,lifecycle:'active'},source:'manual',updatedAtWorldHours:50,
}),/ACTIVATION_REQUIRES_WORLD_INSTANCE_GATE/);
const refs=facility.getProfessionFacilityReferencesV1(first,professionState,facilityId);
assert.equal(refs.length,1);
assert.deepEqual(refs[0].supportedCourseIds,[courseId]);

const aiCandidate={...valid,lifecycle:'proposed',provenance:{sourceKind:'ai-proposal',sourceId:facilityId,catalogVersion:1}};
const aiFirst=facility.createProfessionFacilityDefinitionV1(empty,professionState,{definition:aiCandidate,source:'ai',createdAtWorldHours:60});
const lockedCandidate={...aiCandidate,definitionVersion:2,learnerCapacity:48};
assert.throws(()=>facility.updateProfessionFacilityDefinitionV1({
 state:aiFirst,professions:professionState,facilityId,expectedVersion:1,
 candidate:lockedCandidate,source:'ai',updatedAtWorldHours:61,
}),/LOCKED_FIELD:learnerCapacity/);

const duplicate=facility.duplicateProfessionFacilityDefinitionV1({
 state:first,professions:professionState,sourceFacilityId:facilityId,
 newFacilityId:duplicateFacilityId,newDisplayName:'法律服务教学设施副本',createdAtWorldHours:70,
});
assert.ok(facility.resolveCurrentProfessionFacilityCatalogV1(duplicate,professionState)
 .some(row=>row.id===duplicateFacilityId));
const retired=facility.retireProfessionFacilityDefinitionV1({
 state:first,professions:professionState,facilityId,expectedVersion:1,retiredAtWorldHours:80,
});
assert.equal(facility.resolveCurrentProfessionFacilityCatalogV1(retired,professionState).length,0);
assert.equal(facility.resolveCurrentProfessionFacilityCatalogV1(retired,professionState,{includeRetired:true})[0].lifecycle,'retired');
assert.deepEqual(facility.validateProfessionFacilityLibraryStateV1(retired,professionState),[]);
console.log('V482 typed Profession Facility Blueprint catalog, profession snapshot binding, capacity/access rules and append-only lifecycle — PASS');
