import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import Module from 'node:module';

const require=createRequire(import.meta.url);
const originalLoad=Module._load;
Module._load=function(request,parent,isMain){
  if(request==='./saveBundlePreflight')return{preflightAndMigrateSaveOwnership:data=>data};
  if(request==='./lcse/persistence')return{normalizeLcseRuntimeSnapshot:value=>value,validateLcseRuntimeSnapshot:()=>({valid:true})};
  if(request==='../../domain/worldTickRuntime'||request==='./worldTickRuntime')return{validateWorldTickRuntimeState:()=>({valid:true})};
  return originalLoad.call(this,request,parent,isMain);
};
try{
  const contract=require('../.test-build/domain/saveBundleContract.js');
  const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
  const professionLibrary=require('../.test-build/domain/professionDefinitionLibrary.js');
  const facility=require('../.test-build/domain/professionFacilityCatalog.js');
  const seed=professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
  assert.ok(seed);
  const professionId='profession.custom.v483-facility';
  const facilityId='facility.life.v483-classroom';
  const professionDefinition={...seed,id:professionId,definitionVersion:1,facilityIds:[facilityId],
    provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1}};
  const professionState=professionLibrary.createProfessionDefinitionV1(
    professionLibrary.createEmptyProfessionDefinitionLibraryStateV1(),
    {definition:professionDefinition,source:'manual',createdAtWorldHours:10});
  const definition={
    schemaVersion:1,definitionVersion:1,id:facilityId,displayName:'职业教学设施蓝图',
    description:'用于职业理论教学与考核的设施定义。',lifecycle:'draft',
    professionDefinitionId:professionId,professionDefinitionVersion:1,careerTrack:'life',facilityKind:'classroom',
    supportedSkillNodeIds:[professionDefinition.skillTree.nodes[0].nodeId],supportedCourseIds:[],
    requiredQualificationIds:[],requiredBookIds:[],requiredToolIds:[],learnerCapacity:20,
    instructorCapacity:2,staffCapacity:3,maximumConcurrentCourses:2,operatingWorldHoursPerCycle:40,
    deliveryModes:['classroom'],accessPolicy:'enrollment',serviceCapabilities:['理论授课'],tags:['职业教育'],
    lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','facilityKind',
      'supportedSkillNodeIds','supportedCourseIds','learnerCapacity','instructorCapacity','staffCapacity',
      'maximumConcurrentCourses','deliveryModes','accessPolicy'],
    provenance:{sourceKind:'player-authored',sourceId:facilityId,catalogVersion:1},
  };
  const state=facility.createProfessionFacilityDefinitionV1(facility.createEmptyProfessionFacilityLibraryStateV1(),
    professionState,{definition,source:'manual',createdAtWorldHours:24});
  assert.equal(state.revision,1);
  assert.deepEqual(facility.validateProfessionFacilityLibraryStateV1(state,professionState),[]);
  const world=extra=>JSON.stringify({state:{worldEvents:[],countries:[],cultivationSystemMap:{},
    professionDefinitionLibrary:professionState,...(extra||{})},version:0});
  const bundle=extra=>contract.createSaveBundle({data:{
    visualNovelWorldState_v2:world(extra),
    visualNovelGameState_v9:JSON.stringify({state:{storyHistory:[],gameTimeInHours:24,worldVersion:1},version:1}),
  },gameSchemaVersion:contract.CURRENT_GAME_SCHEMA_VERSION,createdAt:'2026-12-26T00:00:00.000Z'});
  const valid=contract.validateSaveBundle(bundle({professionFacilityLibrary:state}));
  assert.equal(valid.ok,true,valid.error||'facility blueprint should save');
  const restored=JSON.parse(contract.createSaveReplacementData(valid.bundle).visualNovelWorldState_v2).state;
  assert.deepEqual(restored.professionFacilityLibrary,state);
  assert.deepEqual(facility.validateProfessionFacilityLibraryStateV1(restored.professionFacilityLibrary,professionState),[]);
  const legacy=contract.validateSaveBundle(bundle({}));
  assert.equal(legacy.ok,true,'legacy saves without the optional facility catalog remain valid');
  assert.equal(JSON.parse(contract.createSaveReplacementData(legacy.bundle).visualNovelWorldState_v2)
    .state.professionFacilityLibrary,undefined);
  assert.throws(()=>bundle({professionFacilityLibrary:null}),/professionFacilityLibrary/);
  assert.throws(()=>bundle({professionFacilityLibrary:{...state,revision:-1}}),/职业设施蓝图库存档无效|professionFacilityLibrary/);
  const store=readFileSync(new URL('../stores/useWorldStore.ts',import.meta.url),'utf8');
  const commands=readFileSync(new URL('../domain/gameCommand.ts',import.meta.url),'utf8');
  const save=readFileSync(new URL('../domain/saveBundleContract.ts',import.meta.url),'utf8');
  for(const method of ['professionFacilityLibrary: createEmptyProfessionFacilityLibraryStateV1()',
    'createProfessionFacilityDefinition:','createProfessionFacilityDefinitionsBulk:',
    'updateProfessionFacilityDefinition:','duplicateProfessionFacilityDefinition:','retireProfessionFacilityDefinition:'])assert.ok(store.includes(method),method);
  for(const command of ['world.profession-facility-library.create','world.profession-facility-library.bulk-create',
    'world.profession-facility-library.update','world.profession-facility-library.duplicate',
    'world.profession-facility-library.retire']){
    assert.ok(store.includes(command),command);assert.ok(commands.includes("'"+command+"'"),command);
  }
  assert.ok(store.includes('commitProfessionFacilityLibraryMutation'));
  assert.ok(store.includes('PROFESSION_FACILITY_LIBRARY_REVISION_CONFLICT'));
  assert.ok(store.includes('PROFESSION_FACILITY_LIBRARY_READBACK_MISMATCH'));
  assert.ok(save.includes("optionalShape('professionFacilityLibrary'"));
  assert.ok(save.includes('validateProfessionFacilityLibraryStateV1'));
  console.log('V483 facility blueprint WorldStore commands, revisions, readback, SaveBundle roundtrip and legacy compatibility — PASS');
}finally{Module._load=originalLoad;}
