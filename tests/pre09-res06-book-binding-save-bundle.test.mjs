import assert from 'node:assert/strict';
import Module from 'node:module';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const originalLoad=Module._load;
Module._load=function(request,parent,isMain){
  if(request==='./saveBundlePreflight')return{preflightAndMigrateSaveOwnership:data=>data};
  if(request==='./lcse/persistence')return{normalizeLcseRuntimeSnapshot:value=>value,validateLcseRuntimeSnapshot:()=>({valid:true})};
  if(request==='./worldTickRuntime')return{validateWorldTickRuntimeState:()=>({valid:true})};
  return originalLoad.call(this,request,parent,isMain);
};
try{
  const save=require('../.test-build/domain/saveBundleContract.js');
  const professions=require('../.test-build/domain/professionDefinitionLibrary.js');
  const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
  const books=require('../.test-build/domain/professionBookCatalog.js');
  const binding=require('../.test-build/domain/professionBookItemBindingRules.js');
  const types=require('../.test-build/types.js');
  const seed=professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
  const professionId='profession.custom.res06save',bookId='book.custom.res06save';
  const actorId='character.player.res06save';
  const professionDraft={...structuredClone(seed),id:professionId,bookIds:[bookId],
    provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1}};
  const created=professions.createProfessionDefinitionV1(professions.createEmptyProfessionDefinitionLibraryStateV1(),
    {definition:professionDraft,source:'manual',createdAtWorldHours:1});
  const professionState=professions.activateProfessionDefinitionV1({state:created,definitionId:professionId,
    expectedVersion:1,actorCharacterId:actorId,activatedAtWorldHours:2});
  const profession=professions.resolveCurrentProfessionDefinitionCatalogV1(professionState).find(row=>row.id===professionId);
  const bookDraft={schemaVersion:1,definitionVersion:1,id:bookId,displayName:'存档教材',
    description:'验证实体教材绑定状态的存档闭合。',lifecycle:'draft',professionDefinitionId:professionId,
    professionDefinitionVersion:2,careerTrack:profession.careerTrack,minimumCareerGrade:1,
    supportedSkillNodeIds:[],requiredQualificationIds:[],requiredCourseIds:[],tags:[],lockedFields:[],
    bookKind:'textbook',contentSections:[{sectionId:'section.res06save',title:'章节',summary:'基础知识。'}],
    learningObjectives:['理解基础知识'],readingWorldHours:6,
    provenance:{sourceKind:'player-authored',sourceId:bookId,catalogVersion:1}};
  const bookDraftState=books.createProfessionBookDefinitionsBulkV1(books.createEmptyProfessionBookLibraryStateV1(),
    professionState,{definitions:[bookDraft],source:'manual',createdAtWorldHours:3});
  const bookState=books.activateProfessionBookDefinitionV1({state:bookDraftState,professions:professionState,
    definitionId:bookId,expectedVersion:1,activatedAtWorldHours:4});
  const item={id:'item.physical.res06save',name:'实体教材',description:'存档测试教材。',
    category:types.ItemCategory.BOOK,type:types.ItemType.PROFESSION_BOOK,
    grade:{name:'普通',tier:1,rarityTier:1},stats:{},value:80,effects:{professionBook:true}};
  const bound=binding.bindProfessionBookItemV1({state:binding.createEmptyProfessionBookItemBindingStateV1(),
    bookLibrary:bookState,professionLibrary:professionState,item,itemId:item.id,
    bookDefinitionId:bookId,bookDefinitionVersion:2,actorCharacterId:actorId,boundAtWorldHours:5});
  const world=extra=>JSON.stringify({state:{worldEvents:[],countries:[],cultivationSystemMap:{},
    professionDefinitionLibrary:professionState,professionBookLibrary:bookState,...extra},version:0});
  const makeBundle=extra=>save.createSaveBundle({data:{
    visualNovelWorldState_v2:world(extra),
    visualNovelGameState_v9:JSON.stringify({state:{storyHistory:[],gameTimeInHours:5,worldVersion:1},version:1}),
  },gameSchemaVersion:save.CURRENT_GAME_SCHEMA_VERSION,createdAt:'2026-12-27T00:00:00.000Z'});
  const valid=save.validateSaveBundle(makeBundle({professionBookItemBindingState:bound}));
  assert.equal(valid.ok,true,valid.error||'Bound physical Book ledger should survive SaveBundle validation');
  const legacy=save.validateSaveBundle(makeBundle({}));
  assert.equal(legacy.ok,true,legacy.error||'Legacy WorldState without RES-06 field remains backward compatible');
  assert.throws(()=>makeBundle({professionBookItemBindingState:{...bound,revision:bound.revision+1}}),
    /professionBookItemBindingState invalid/);
  const corrupted=structuredClone(bound);
  corrupted.records[0].itemFingerprint='not-a-fingerprint';
  assert.throws(()=>makeBundle({professionBookItemBindingState:corrupted}),
    /professionBookItemBindingState invalid/);
  const store=require('node:fs').readFileSync(new URL('../stores/useWorldStore.ts',import.meta.url),'utf8');
  assert.ok(store.includes('professionBookItemBindingState: createEmptyProfessionBookItemBindingStateV1()'),
    'WorldStore must initialize an empty ledger for new worlds and legacy hydration defaults');
  console.log('PRE-09/RES-06 WorldState and SaveBundle binding ledger persistence — PASS');
}finally{Module._load=originalLoad;}
