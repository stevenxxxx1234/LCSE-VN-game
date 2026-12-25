import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import Module from 'node:module';
const require=createRequire(import.meta.url),originalLoad=Module._load;
Module._load=function(request,parent,isMain){
 if(request==='./saveBundlePreflight')return{preflightAndMigrateSaveOwnership:data=>data};
 if(request==='./lcse/persistence')return{normalizeLcseRuntimeSnapshot:value=>value,validateLcseRuntimeSnapshot:()=>({valid:true})};
 if(request==='../../domain/worldTickRuntime'||request==='./worldTickRuntime')return{validateWorldTickRuntimeState:()=>({valid:true})};
 return originalLoad.call(this,request,parent,isMain);
};
try{
 const contract=require('../.test-build/domain/saveBundleContract.js');
 const catalog=require('../.test-build/domain/professionDefinitionCatalog.js');
 const profession=require('../.test-build/domain/professionDefinitionLibrary.js');
 const library=require('../.test-build/domain/professionJobProfileLibrary.js');
 const seed=catalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
 const professionId='profession.custom.v486-worldstore',profileId='job-profile.life.v486-contracts';
 const professionDefinition={...seed,id:professionId,definitionVersion:1,jobProfileIds:[profileId],
  provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1}};
 const professionState=profession.createProfessionDefinitionV1(profession.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition:professionDefinition,source:'manual',createdAtWorldHours:12});
 const owner=profession.resolveCurrentProfessionDefinitionCatalogV1(professionState).find(row=>row.id===professionId);
 const definition={schemaVersion:1,definitionVersion:1,id:profileId,displayName:'法律服务高级岗位标准',
  description:'负责专业法律服务分析与合规审查。',lifecycle:'draft',professionDefinitionId:professionId,
  professionDefinitionVersion:1,careerTrack:'life',minimumCareerGrade:3,
  skillRequirements:[{skillNodeId:owner.skillTree.nodes[0].nodeId,minimumSkillTier:owner.skillTree.nodes[0].minimumSkillTier,required:true}],
  requiredQualificationIds:[],requiredCourseIds:[],requiredBookIds:[],requiredToolIds:[],requiredFacilityIds:[],
  responsibilities:['分析专业要求','审核法律服务材料'],tags:['法律服务'],
  lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','minimumCareerGrade','skillRequirements',
   'requiredQualificationIds','requiredCourseIds','requiredBookIds','requiredToolIds','requiredFacilityIds'],
  provenance:{sourceKind:'player-authored',sourceId:profileId,catalogVersion:1}};
 const state=library.createProfessionJobProfileDefinitionV1(library.createEmptyProfessionJobProfileLibraryStateV1(),professionState,
  {definition,source:'manual',createdAtWorldHours:24});
 const world=extra=>JSON.stringify({state:{worldEvents:[],countries:[],cultivationSystemMap:{},professionDefinitionLibrary:professionState,...(extra||{})},version:0});
 const bundle=extra=>contract.createSaveBundle({data:{
  visualNovelWorldState_v2:world(extra),
  visualNovelGameState_v9:JSON.stringify({state:{storyHistory:[],gameTimeInHours:24,worldVersion:1},version:1})
 },gameSchemaVersion:contract.CURRENT_GAME_SCHEMA_VERSION,createdAt:'2026-12-26T00:00:00.000Z'});
 const valid=contract.validateSaveBundle(bundle({professionJobProfileLibrary:state}));
 assert.equal(valid.ok,true,valid.error||'Job Profile catalog should validate with exact Profession snapshot');
 const restored=JSON.parse(contract.createSaveReplacementData(valid.bundle).visualNovelWorldState_v2).state;
 assert.deepEqual(restored.professionJobProfileLibrary,state);
 assert.deepEqual(library.validateProfessionJobProfileLibraryStateV1(restored.professionJobProfileLibrary,professionState),[]);
 assert.equal(contract.validateSaveBundle(bundle({})).ok,true,'legacy saves without Job Profile catalog remain valid');
 assert.equal(JSON.parse(contract.createSaveReplacementData(bundle({})).visualNovelWorldState_v2).state.professionJobProfileLibrary,undefined);
 assert.throws(()=>bundle({professionJobProfileLibrary:null}),/professionJobProfileLibrary/);
 assert.throws(()=>bundle({professionJobProfileLibrary:{...state,revision:-1}}),/职业岗位定义库存档无效|professionJobProfileLibrary/);
 const store=readFileSync(new URL('../stores/useWorldStore.ts',import.meta.url),'utf8');
 const commands=readFileSync(new URL('../domain/gameCommand.ts',import.meta.url),'utf8');
 const save=readFileSync(new URL('../domain/saveBundleContract.ts',import.meta.url),'utf8');
 for(const entry of ['professionJobProfileLibrary: createEmptyProfessionJobProfileLibraryStateV1()','createProfessionJobProfileDefinition:',
  'createProfessionJobProfileDefinitionsBulk:','updateProfessionJobProfileDefinition:','duplicateProfessionJobProfileDefinition:',
  'retireProfessionJobProfileDefinition:','commitProfessionJobProfileLibraryMutation'])assert.ok(store.includes(entry),entry);
 for(const command of ['world.profession-job-profile-library.create','world.profession-job-profile-library.bulk-create',
  'world.profession-job-profile-library.update','world.profession-job-profile-library.duplicate','world.profession-job-profile-library.retire']){
  assert.ok(store.includes(command),command);assert.ok(commands.includes("'"+command+"'"),command);
 }
 assert.ok(store.includes('PROFESSION_JOB_PROFILE_LIBRARY_REVISION_CONFLICT'));
 assert.ok(store.includes('PROFESSION_JOB_PROFILE_LIBRARY_READBACK_MISMATCH'));
 assert.ok(save.includes("optionalShape('professionJobProfileLibrary'"));
 assert.ok(save.includes('validateProfessionJobProfileLibraryStateV1'));
 console.log('V486 Job Profile WorldStore commands, optimistic revisions, persisted readback, SaveBundle roundtrip and legacy compatibility — PASS');
}finally{Module._load=originalLoad;}
