import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import Module from 'node:module';

const require=createRequire(import.meta.url);
const originalLoad=Module._load;
Module._load=function(request,parent,isMain){
  if(request==='./saveBundlePreflight')return{preflightAndMigrateSaveOwnership:data=>data};
  if(request==='./lcse/persistence')return{
    normalizeLcseRuntimeSnapshot:value=>value,
    validateLcseRuntimeSnapshot:()=>({valid:true}),
  };
  if(request==='../../domain/worldTickRuntime'||request==='./worldTickRuntime')return{validateWorldTickRuntimeState:()=>({valid:true})};
  return originalLoad.call(this,request,parent,isMain);
};

try{
  const contract=require('../.test-build/domain/saveBundleContract.js');
  const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
  const professionLibrary=require('../.test-build/domain/professionDefinitionLibrary.js');
  const course=require('../.test-build/domain/professionCourseCatalog.js');

  const seed=professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
  assert.ok(seed);
  const professionId='profession.custom.v480-course';
  const courseId='course.life.v480-foundation';
  const professionDefinition={
    ...seed,id:professionId,definitionVersion:1,courseIds:[courseId],
    provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1},
  };
  const professionState=professionLibrary.createProfessionDefinitionV1(
    professionLibrary.createEmptyProfessionDefinitionLibraryStateV1(),
    {definition:professionDefinition,source:'manual',createdAtWorldHours:12},
  );

  const definition={
    schemaVersion:1,definitionVersion:1,id:courseId,
    displayName:'职业基础课程',description:'建立职业基础规范与实践方法。',
    lifecycle:'draft',professionDefinitionId:professionId,professionDefinitionVersion:1,
    careerTrack:'life',courseKind:'foundation',minimumCareerGrade:1,
    skillNodeIds:[professionDefinition.skillTree.nodes[0].nodeId],
    requiredQualificationIds:[],prerequisiteCourseIds:[],
    requiredBookIds:[],requiredToolIds:[],requiredFacilityIds:[],
    durationWorldHours:60,enrollmentCapacity:20,minimumInstructorCount:1,
    deliveryModes:['classroom','workshop'],
    assessmentPolicy:{required:true,allowedAssessmentKinds:['written-exam'],minimumScore:70,minimumReviewerCount:1},
    learningObjectives:['掌握职业基础规范','完成案例分析'],tags:['基础课程'],
    lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','skillNodeIds','durationWorldHours'],
    provenance:{sourceKind:'player-authored',sourceId:courseId,catalogVersion:1},
  };
  const state=course.createProfessionCourseDefinitionV1(
    course.createEmptyProfessionCourseLibraryStateV1(),
    professionState,
    {definition,source:'manual',createdAtWorldHours:24},
  );
  assert.deepEqual(course.validateProfessionCourseLibraryStateV1(state,professionState),[]);
  assert.equal(state.revision,1);

  const world=extra=>JSON.stringify({
    state:{worldEvents:[],countries:[],cultivationSystemMap:{},professionDefinitionLibrary:professionState,...(extra||{})},
    version:0,
  });
  const bundle=extra=>contract.createSaveBundle({
    data:{
      visualNovelWorldState_v2:world(extra),
      visualNovelGameState_v9:JSON.stringify({state:{storyHistory:[],gameTimeInHours:24,worldVersion:1},version:1}),
    },
    gameSchemaVersion:contract.CURRENT_GAME_SCHEMA_VERSION,
    createdAt:'2026-12-26T00:00:00.000Z',
  });

  const valid=contract.validateSaveBundle(bundle({professionCourseLibrary:state}));
  assert.equal(valid.ok,true,valid.error||'profession course library should save');
  const replacement=contract.createSaveReplacementData(valid.bundle);
  const restored=JSON.parse(replacement.visualNovelWorldState_v2).state;
  assert.deepEqual(restored.professionCourseLibrary,state);
  assert.deepEqual(course.validateProfessionCourseLibraryStateV1(restored.professionCourseLibrary,professionState),[]);

  const legacy=contract.validateSaveBundle(bundle({}));
  assert.equal(legacy.ok,true,'legacy world saves without the optional course catalog remain valid');
  assert.equal(JSON.parse(contract.createSaveReplacementData(legacy.bundle).visualNovelWorldState_v2)
    .state.professionCourseLibrary,undefined);
  assert.throws(()=>bundle({professionCourseLibrary:null}),/professionCourseLibrary/);

  const corrupt={...state,revision:-1};
  assert.throws(()=>bundle({professionCourseLibrary:corrupt}),/职业课程定义库存档无效|professionCourseLibrary/);

  const store=readFileSync(new URL('../stores/useWorldStore.ts',import.meta.url),'utf8');
  const commands=readFileSync(new URL('../domain/gameCommand.ts',import.meta.url),'utf8');
  const save=readFileSync(new URL('../domain/saveBundleContract.ts',import.meta.url),'utf8');
  for(const method of [
    'professionCourseLibrary: createEmptyProfessionCourseLibraryStateV1()',
    'createProfessionCourseDefinition:','createProfessionCourseDefinitionsBulk:',
    'updateProfessionCourseDefinition:','duplicateProfessionCourseDefinition:','retireProfessionCourseDefinition:',
  ])assert.ok(store.includes(method),method);
  for(const command of [
    'world.profession-course-library.create','world.profession-course-library.bulk-create',
    'world.profession-course-library.update','world.profession-course-library.duplicate',
    'world.profession-course-library.retire',
  ]){
    assert.ok(store.includes(command),command);
    assert.ok(commands.includes("'"+command+"'"),command);
  }
  assert.ok(store.includes('commitProfessionCourseLibraryMutation'));
  assert.ok(store.includes('PROFESSION_COURSE_LIBRARY_REVISION_CONFLICT'));
  assert.ok(store.includes('PROFESSION_COURSE_LIBRARY_READBACK_MISMATCH'));
  assert.ok(save.includes("optionalShape('professionCourseLibrary'"));
  assert.ok(save.includes('validateProfessionCourseLibraryStateV1'));
  console.log('V480 course library authoritative WorldStore commands, optimistic revisions, readback, SaveBundle roundtrip and legacy compatibility — PASS');
}finally{
  Module._load=originalLoad;
}
