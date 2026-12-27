import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const professions=require('../.test-build/domain/professionDefinitionLibrary.js');
const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const courses=require('../.test-build/domain/professionCourseCatalog.js');
const commands=require('../.test-build/domain/gameCommand.js');

const seed=professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
assert.ok(seed);
const professionId='profession.custom.v517-01';
const courseId='course.custom.v517-01';
const professionDraft={...structuredClone(seed),id:professionId,courseIds:[courseId],
  provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1}};
const professionCreated=professions.createProfessionDefinitionV1(professions.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition:professionDraft,source:'manual',createdAtWorldHours:1});
const professionActive=professions.activateProfessionDefinitionV1({state:professionCreated,definitionId:professionId,
  expectedVersion:1,actorCharacterId:'character.player.v517-01',activatedAtWorldHours:2});
const profession=professions.resolveCurrentProfessionDefinitionCatalogV1(professionActive)
  .find(row=>row.id===professionId);
assert.equal(profession.lifecycle,'active');
assert.equal(profession.definitionVersion,2);

const makeCourse=(id,patch={})=>({schemaVersion:1,definitionVersion:1,id,displayName:'专业基础课程',
  description:'学习专业规范、分析方法与实务能力。',lifecycle:'draft',
  professionDefinitionId:profession.id,professionDefinitionVersion:profession.definitionVersion,
  careerTrack:profession.careerTrack,courseKind:'foundation',minimumCareerGrade:1,
  skillNodeIds:[profession.skillTree.nodes[0].nodeId],requiredQualificationIds:[],prerequisiteCourseIds:[],
  requiredBookIds:[],requiredToolIds:[],requiredFacilityIds:[],durationWorldHours:24,enrollmentCapacity:12,
  minimumInstructorCount:1,deliveryModes:['classroom','remote'],
  assessmentPolicy:{required:true,allowedAssessmentKinds:['written-exam'],minimumScore:70,minimumReviewerCount:1},
  learningObjectives:['理解职业规范','完成基础分析'],tags:['职业教育'],
  lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','skillNodeIds','durationWorldHours'],
  provenance:{sourceKind:'player-authored',sourceId:id,catalogVersion:1},...patch});

let state=courses.createProfessionCourseDefinitionV1(courses.createEmptyProfessionCourseLibraryStateV1(),professionActive,
  {definition:makeCourse(courseId),source:'manual',createdAtWorldHours:3});
assert.equal(state.records[0].definition.lifecycle,'draft');
assert.throws(()=>courses.updateProfessionCourseDefinitionV1({state,professions:professionActive,courseId,
  expectedVersion:1,candidate:{...makeCourse(courseId),definitionVersion:2,lifecycle:'active'},
  source:'manual',updatedAtWorldHours:4}),/ACTIVATION_REQUIRES_DELIVERY_GATE/);

const activated=courses.activateProfessionCourseDefinitionV1({state,professions:professionActive,courseId,
  expectedVersion:1,actorCharacterId:'character.player.v517-01',activatedAtWorldHours:5});
assert.equal(activated.revision,2);
assert.equal(activated.records.length,2);
assert.equal(activated.records[0].changeKind,'create');
assert.equal(activated.records[0].definition.lifecycle,'draft');
assert.equal(activated.records[1].changeKind,'activate');
assert.equal(activated.records[1].definition.definitionVersion,2);
assert.equal(activated.records[1].definition.lifecycle,'active');
assert.deepEqual(activated.records[1].activationEvidence,{approvedByCharacterId:'character.player.v517-01',
  approvedAtWorldHours:5,sourceDefinitionVersion:1});
const activeCourse=courses.resolveCurrentProfessionCourseCatalogV1(activated,professionActive)[0];
assert.equal(activeCourse.lifecycle,'active');
assert.equal(activeCourse.professionDefinitionVersion,2);
assert.deepEqual(courses.validateProfessionCourseLibraryStateV1(activated,professionActive),[]);
assert.throws(()=>courses.activateProfessionCourseDefinitionV1({state:activated,professions:professionActive,
  courseId,expectedVersion:1,actorCharacterId:'character.player.v517-01',activatedAtWorldHours:6}),/VERSION_CONFLICT/);
assert.throws(()=>courses.activateProfessionCourseDefinitionV1({state,professions:professionActive,courseId,
  expectedVersion:2,actorCharacterId:'character.player.v517-01',activatedAtWorldHours:6}),/VERSION_CONFLICT/);
assert.throws(()=>courses.activateProfessionCourseDefinitionV1({state,professions:professionActive,courseId,
  expectedVersion:1,actorCharacterId:'bad id',activatedAtWorldHours:6}),/APPROVER_INVALID/);
assert.throws(()=>courses.activateProfessionCourseDefinitionV1({state,professions:professionActive,courseId,
  expectedVersion:1,actorCharacterId:'character.player.v517-01',activatedAtWorldHours:-1}),/WORLD_HOUR_INVALID/);

const retired=courses.retireProfessionCourseDefinitionV1({state,professions:professionActive,courseId,
  expectedVersion:1,retiredAtWorldHours:6});
assert.throws(()=>courses.activateProfessionCourseDefinitionV1({state:retired,professions:professionActive,
  courseId,expectedVersion:2,actorCharacterId:'character.player.v517-01',activatedAtWorldHours:7}),/CANNOT_ACTIVATE_RETIRED/);

const inactiveProfessionId='profession.custom.v517-inactive';
const inactiveCourseId='course.custom.v517-inactive';
const inactiveProfession=professions.createProfessionDefinitionV1(professions.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition:{...professionDraft,id:inactiveProfessionId,courseIds:[inactiveCourseId],
    provenance:{sourceKind:'player-authored',sourceId:inactiveProfessionId,createdUnderCatalogVersion:1}},
   source:'manual',createdAtWorldHours:1});
const inactiveDefinition={...makeCourse(inactiveCourseId),professionDefinitionId:inactiveProfessionId,
  professionDefinitionVersion:1,skillNodeIds:[seed.skillTree.nodes[0].nodeId],
  provenance:{sourceKind:'player-authored',sourceId:inactiveCourseId,catalogVersion:1}};
const inactiveState=courses.createProfessionCourseDefinitionV1(courses.createEmptyProfessionCourseLibraryStateV1(),
  inactiveProfession,{definition:inactiveDefinition,source:'manual',createdAtWorldHours:2});
assert.throws(()=>courses.activateProfessionCourseDefinitionV1({state:inactiveState,professions:inactiveProfession,
  courseId:inactiveCourseId,expectedVersion:1,actorCharacterId:'character.player.v517-01',activatedAtWorldHours:3}),
  /PINNED_PROFESSION_NOT_ACTIVE/);

const badEvidence=structuredClone(activated);
badEvidence.records[1].activationEvidence.approvedByCharacterId='bad id';
assert.ok(courses.validateProfessionCourseLibraryStateV1(badEvidence,professionActive)
  .some(error=>error.includes('ACTIVATION_APPROVER_INVALID')));
const badContent=structuredClone(activated);
badContent.records[1].definition.displayName='tampered after approval';
assert.ok(courses.validateProfessionCourseLibraryStateV1(badContent,professionActive)
  .some(error=>error.includes('ACTIVATION_MUTATES_CONTENT')));

const store=readFileSync(new URL('../stores/useWorldStore.ts',import.meta.url),'utf8');
const command=readFileSync(new URL('../domain/gameCommand.ts',import.meta.url),'utf8');
const panel=readFileSync(new URL('../components/ProfessionCourseLibraryPanel.tsx',import.meta.url),'utf8');
assert.ok(store.includes('activateProfessionCourseDefinition: async input =>'));
assert.ok(store.includes("'world.profession-course-library.activate'"));
assert.ok(store.includes('PROFESSION_COURSE_LIBRARY_ACTIVATION_APPROVER_NOT_PROTAGONIST'));
assert.ok(store.includes('PROFESSION_COURSE_LIBRARY_DEPENDENCY_REVISION_CONFLICT'));
assert.ok(store.includes('PROFESSION_COURSE_LIBRARY_ACTIVATION_READBACK_MISMATCH'));
assert.ok(command.includes("'world.profession-course-library.activate'"));
assert.equal(commands.isGameCommandType('world.profession-course-library.activate'),true);
assert.ok(panel.includes('主角审批激活'));
assert.ok(panel.includes('activateCourse({'));
assert.ok(panel.includes('actorCharacterId: protagonistId'));
assert.ok(!panel.includes('setProfessionCourseLibrary'));
console.log('V517-01 explicit Course Definition activation evidence, active pinned Profession, append-only history and guarded UI/store wiring — PASS');
