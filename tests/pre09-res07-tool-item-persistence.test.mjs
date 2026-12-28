import assert from 'node:assert/strict';
import Module from 'node:module';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const originalLoad=Module._load;
Module._load=function(request,parent,isMain){
  if(request==='./saveBundlePreflight')return {preflightAndMigrateSaveOwnership:data=>data};
  if(request==='./lcse/persistence')return {normalizeLcseRuntimeSnapshot:value=>value,validateLcseRuntimeSnapshot:()=>({valid:true})};
  if(request==='./worldTickRuntime')return {validateWorldTickRuntimeState:()=>({valid:true})};
  return originalLoad.call(this,request,parent,isMain);
};
try{
 const save=require('../.test-build/domain/saveBundleContract.js');
 const snapshotContract=require('../.test-build/services/turnSnapshotContract.js');
 const professions=require('../.test-build/domain/professionDefinitionLibrary.js');
 const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
 const tools=require('../.test-build/domain/professionToolCatalog.js');
 const binding=require('../.test-build/domain/professionToolItemBindingRules.js');
 const qualifications=require('../.test-build/domain/professionQualificationLibrary.js');
 const courses=require('../.test-build/domain/professionCourseCatalog.js');
 const books=require('../.test-build/domain/professionBookCatalog.js');
 const facilities=require('../.test-build/domain/professionFacilityCatalog.js');
 const profiles=require('../.test-build/domain/professionJobProfileLibrary.js');
 const issuer=require('../.test-build/domain/professionQualificationIssuerRegistry.js');
 const types=require('../.test-build/types.js');
 const actorId='character.player.res07persist';
 const professionId='profession.custom.res07persist';
 const toolId='tool.custom.res07persist';
 const seed=professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
 assert.ok(seed);
 const professionDraft={...structuredClone(seed),id:professionId,toolIds:[toolId],
  provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1}};
 const professionCreated=professions.createProfessionDefinitionV1(
  professions.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition:professionDraft,source:'manual',createdAtWorldHours:1});
 const professionLibrary=professions.activateProfessionDefinitionV1({state:professionCreated,
  definitionId:professionId,expectedVersion:1,actorCharacterId:actorId,activatedAtWorldHours:2});
 const profession=professions.resolveCurrentProfessionDefinitionCatalogV1(professionLibrary).find(row=>row.id===professionId);
 const toolDraft={schemaVersion:1,definitionVersion:1,id:toolId,displayName:'实体测量工具',
  description:'用于职业实践的可携带工具。',lifecycle:'draft',professionDefinitionId:professionId,
  professionDefinitionVersion:2,careerTrack:profession.careerTrack,minimumCareerGrade:1,
  supportedSkillNodeIds:[],requiredQualificationIds:[],requiredCourseIds:[],tags:['RES-07-B'],
  lockedFields:[],toolKind:'instrument',operatingModes:['manual'],capabilities:['精密测量'],
  useCases:['职业实务操作'],safetyConstraints:['遵守专业规范'],
  provenance:{sourceKind:'player-authored',sourceId:toolId,catalogVersion:1}};
 const toolDraftLibrary=tools.createProfessionToolDefinitionsBulkV1(
  tools.createEmptyProfessionToolLibraryStateV1(),professionLibrary,
  {definitions:[toolDraft],source:'manual',createdAtWorldHours:3});
 const toolLibrary=tools.activateProfessionToolDefinitionV1({state:toolDraftLibrary,professions:professionLibrary,
  definitionId:toolId,expectedVersion:1,activatedAtWorldHours:4});
 const item={id:'item.physical.res07persist',name:'实体测量工具',description:'可携带工具实例。',
  category:types.ItemCategory.SPECIAL,type:types.ItemType.SPECIAL_EQUIPMENT,
  grade:{name:'普通',tier:1,rarityTier:1},stats:{},value:100,effects:{professionTool:true}};
 const professionToolItemBindingState=binding.bindProfessionToolItemV1({
  state:binding.createEmptyProfessionToolItemBindingStateV1(),toolLibrary,professionLibrary,
  item,itemId:item.id,toolDefinitionId:toolId,toolDefinitionVersion:2,
  actorCharacterId:actorId,boundAtWorldHours:5});
 assert.deepEqual(binding.validateProfessionToolItemBindingStateV1(
  professionToolItemBindingState,toolLibrary,professionLibrary),[]);
 const world={
  worldEvents:[],countries:[],cultivationSystemMap:{},
  professionDefinitionLibrary:professionLibrary,
  professionQualificationLibrary:qualifications.createEmptyProfessionQualificationLibraryStateV1(),
  professionCourseLibrary:courses.createEmptyProfessionCourseLibraryStateV1(),
  professionBookLibrary:books.createEmptyProfessionBookLibraryStateV1(),
  professionToolLibrary:toolLibrary,professionToolItemBindingState,
  professionFacilityLibrary:facilities.createEmptyProfessionFacilityLibraryStateV1(),
  professionJobProfileLibrary:profiles.createEmptyProfessionJobProfileLibraryStateV1(),
  professionQualificationIssuerRegistry:issuer.createEmptyProfessionQualificationIssuerRegistryStateV1(),
 };
 const snapshot=()=>({id:'res07-persist',mode:'story',createdAt:1,status:'pending',
  game:{gamePhase:'PLAYING',storyHistory:[],gameTimeInHours:5,startYear:1,lastNpcUpdateInHours:0,isStoryCruising:false},
  characters:{protagonistId:actorId,ecsState:{[actorId]:{id:actorId,components:{character:{name:'工匠'}}}}},
  inventory:{inventory:[item]},world:structuredClone(world),relations:{edges:{}},
  journal:{goals:[],rumors:[],trackedGoalId:null},eroticStatus:{cards:{}},
  interaction:{interactionTargets:[],storyInteractionTargets:[],lastInteractionPrompt:''}});
 assert.equal(snapshotContract.validateTurnSnapshotShape(snapshot()),true,
  'TurnSnapshot preserves physical Tool binding and exact catalog pins');
 const tampered=snapshot();tampered.world.professionToolItemBindingState.records[0].toolKindAtBinding='workstation';
 assert.equal(snapshotContract.validateTurnSnapshotShape(tampered),false,
  'TurnSnapshot rejects Tool-kind provenance tampering');
 const missingCatalog=snapshot();delete missingCatalog.world.professionToolLibrary;
 assert.equal(snapshotContract.validateTurnSnapshotShape(missingCatalog),false,
  'binding ledger cannot be restored without its exact Tool catalog');
 const nullLedger=snapshot();nullLedger.world.professionToolItemBindingState=null;
 assert.equal(snapshotContract.validateTurnSnapshotShape(nullLedger),false,
  'null binding ledger fails closed');
 const legacy=snapshot();delete legacy.world.professionToolItemBindingState;
 assert.equal(snapshotContract.validateTurnSnapshotShape(legacy),true,
  'legacy snapshots without the optional Tool binding ledger remain readable');
 const makeBundle=state=>save.createSaveBundle({data:{
  visualNovelWorldState_v2:JSON.stringify({state,version:0}),
  visualNovelGameState_v9:JSON.stringify({state:{storyHistory:[],gameTimeInHours:5,worldVersion:1},version:1}),
 },gameSchemaVersion:save.CURRENT_GAME_SCHEMA_VERSION,createdAt:'2026-12-29T00:00:00.000Z'});
 assert.equal(save.validateSaveBundle(makeBundle(world)).ok,true,
  'SaveBundle preserves physical Tool binding and exact catalog pins');
 const legacyWorld={...world};delete legacyWorld.professionToolItemBindingState;
 assert.equal(save.validateSaveBundle(makeBundle(legacyWorld)).ok,true,
  'legacy SaveBundles without optional Tool binding state remain compatible');
 assert.throws(()=>makeBundle({...world,professionToolItemBindingState:null}),
  /professionToolItemBindingState/u,'SaveBundle rejects null binding state');
 const missingToolCatalog={...world};delete missingToolCatalog.professionToolLibrary;
 assert.throws(()=>makeBundle(missingToolCatalog),
  /professionToolItemBindingState/u,'SaveBundle rejects binding state without its catalog dependency');
 console.log('PRE-09/RES-07-B physical Profession Tool binding WorldState snapshot and SaveBundle persistence: PASS');
}finally{Module._load=originalLoad;}
