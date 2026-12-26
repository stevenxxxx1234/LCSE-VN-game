import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import Module from 'node:module';

const require=createRequire(import.meta.url);
const originalLoad=Module._load;
Module._load=function(request,parent,isMain){
  if(request==='../../domain/worldTickRuntime'||request==='./worldTickRuntime')return{validateWorldTickRuntimeState:()=>({valid:true})};
  if(request==='./saveBundlePreflight')return{preflightAndMigrateSaveOwnership:data=>data};
  if(request==='./lcse/persistence')return{normalizeLcseRuntimeSnapshot:value=>value,validateLcseRuntimeSnapshot:()=>({valid:true})};
  return originalLoad.call(this,request,parent,isMain);
};
try{
  const contract=require('../.test-build/domain/saveBundleContract.js');
  const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
  const professionLibrary=require('../.test-build/domain/professionDefinitionLibrary.js');
  const courseCatalog=require('../.test-build/domain/professionCourseCatalog.js');
  const offeringRules=require('../.test-build/domain/professionCourseOfferingRuntime.js');
  const seed=professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
  assert.ok(seed);
  const professionId='profession.custom.v514.persistence';
  const courseId='course.custom.v514.persistence';
  const professionDefinition={...structuredClone(seed),id:professionId,lifecycle:'active',courseIds:[courseId],
    provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1}};
  const professionState=professionLibrary.createProfessionDefinitionV1(
    professionLibrary.createEmptyProfessionDefinitionLibraryStateV1(),
    {definition:professionDefinition,source:'manual',createdAtWorldHours:1});
  const profession={...professionState.records[0].definition,lifecycle:'active'};
  const courseDefinition={schemaVersion:1,definitionVersion:1,id:courseId,displayName:'职业实践基础',
    description:'课程 Offering 持久化验证。',lifecycle:'active',professionDefinitionId:professionId,
    professionDefinitionVersion:1,careerTrack:profession.careerTrack,courseKind:'foundation',minimumCareerGrade:1,
    skillNodeIds:[profession.skillTree.nodes[0].nodeId],requiredQualificationIds:[],prerequisiteCourseIds:[],
    requiredBookIds:[],requiredToolIds:[],requiredFacilityIds:[],durationWorldHours:10,enrollmentCapacity:10,
    minimumInstructorCount:1,deliveryModes:['classroom'],assessmentPolicy:{required:false,allowedAssessmentKinds:[],
      minimumScore:0,minimumReviewerCount:0},learningObjectives:['掌握课程内容'],tags:['基础'],
    lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','skillNodeIds','durationWorldHours'],
    provenance:{sourceKind:'player-authored',sourceId:courseId,catalogVersion:1}};
  const courseState=courseCatalog.createProfessionCourseDefinitionV1(
    courseCatalog.createEmptyProfessionCourseLibraryStateV1(),professionState,
    {definition:courseDefinition,source:'manual',createdAtWorldHours:2});
  const course=courseState.records[0].definition;
  const offering=offeringRules.createProfessionCourseOfferingV1({offeringId:'offering.v514.persistence',
    createdByCharacterId:'character.instructor.v514',course,profession,deliveryMode:'classroom',
    enrollmentOpenAtWorldHours:3,enrollmentCloseAtWorldHours:4,instructorCharacterIds:['character.instructor.v514'],
    facilityIds:[],sessions:[{sessionId:'session.v514.persistence',scheduledStartWorldHours:5,
      scheduledEndWorldHours:15}],createdAtWorldHours:2});
  const offeringState=offeringRules.appendProfessionCourseOfferingV1({
    state:offeringRules.createEmptyProfessionCourseOfferingStateV1(),offering,course,profession,nowWorldHours:2});
  assert.deepEqual(offeringRules.validateProfessionCourseOfferingStateV1({state:offeringState,
    resolveCourse:(id,version)=>id===courseId&&version===1?course:null,
    resolveProfession:(id,version)=>id===professionId&&version===1?profession:null,nowWorldHours:2}),[]);

  const worldEnvelope=extra=>JSON.stringify({state:{worldEvents:[],countries:[],cultivationSystemMap:{},
    professionDefinitionLibrary:professionState,professionCourseLibrary:courseState,...extra},version:0});
  const makeBundle=extra=>contract.createSaveBundle({data:{
    visualNovelWorldState_v2:worldEnvelope(extra),
    visualNovelGameState_v9:JSON.stringify({state:{storyHistory:[],gameTimeInHours:2,worldVersion:1},version:1})},
    gameSchemaVersion:contract.CURRENT_GAME_SCHEMA_VERSION,createdAt:'2026-12-27T00:00:00.000Z'});
  const valid=contract.validateSaveBundle(makeBundle({professionCourseOfferingState:offeringState}));
  assert.equal(valid.ok,true,valid.error||'valid course Offering world state should roundtrip');
  const restored=JSON.parse(contract.createSaveReplacementData(valid.bundle).visualNovelWorldState_v2).state;
  assert.deepEqual(restored.professionCourseOfferingState,offeringState);
  assert.deepEqual(offeringRules.validateProfessionCourseOfferingStateV1({state:restored.professionCourseOfferingState,
    resolveCourse:(id,version)=>id===courseId&&version===1?course:null,
    resolveProfession:(id,version)=>id===professionId&&version===1?profession:null,nowWorldHours:2}),[]);
  assert.equal(contract.validateSaveBundle(makeBundle({})).ok,true,'legacy saves without V514 state remain valid');
  assert.throws(()=>makeBundle({professionCourseOfferingState:{schemaVersion:1,revision:-1,offerings:[]}}),
    /职业课程 Offering\/Session 存档无效|professionCourseOfferingState/);

  const worldStore=readFileSync('stores/useWorldStore.ts','utf8');
  const snapshotContract=readFileSync('services/turnSnapshotContract.ts','utf8');
  const transaction=readFileSync('services/turnTransaction.ts','utf8');
  const save=readFileSync('domain/saveBundleContract.ts','utf8');
  const workflow=readFileSync('.github/workflows/verify-pre-01-02-technique.yml','utf8');
  assert.match(worldStore,/professionCourseOfferingState: createEmptyProfessionCourseOfferingStateV1\(\)/);
  assert.match(snapshotContract,/professionCourseOfferingState\?: ProfessionCourseOfferingStateV1/);
  assert.match(transaction,/professionCourseOfferingState: cloneSerializable\(world\.professionCourseOfferingState/);
  assert.match(transaction,/职业课程 Offering 引用无效/);
  assert.match(save,/validateProfessionCourseOfferingStateV1/);
  assert.match(workflow,/test:v514-profession-course-world-persistence/);
  console.log('V514-01 Profession Course Offering world persistence, SaveBundle roundtrip, legacy compatibility and undo capture/restore guards — PASS');
}finally{Module._load=originalLoad;}
