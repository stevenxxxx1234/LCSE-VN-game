import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import Module from 'node:module';
const require=createRequire(import.meta.url), original=Module._load;
Module._load=function(request,parent,isMain){
  if(request==='./saveBundlePreflight')return {preflightAndMigrateSaveOwnership:data=>data};
  if(request==='./lcse/persistence')return {normalizeLcseRuntimeSnapshot:value=>value,validateLcseRuntimeSnapshot:()=>({valid:true})};
  if(request==='./worldTickRuntime')return {validateWorldTickRuntimeState:()=>({valid:true})};
  return original.call(this,request,parent,isMain);
};
try {
 const contract=require('../.test-build/domain/saveBundleContract.js');
 const book=require('../.test-build/domain/professionBookCatalog.js');
 const tool=require('../.test-build/domain/professionToolCatalog.js');
 const b=book.createEmptyProfessionBookLibraryStateV1(),t=tool.createEmptyProfessionToolLibraryStateV1();
 const bundle=extra=>contract.createSaveBundle({data:{
  visualNovelWorldState_v2:JSON.stringify({state:{worldEvents:[],countries:[],cultivationSystemMap:{},...extra},version:0}),
  visualNovelGameState_v9:JSON.stringify({state:{storyHistory:[],gameTimeInHours:24,worldVersion:1},version:1}),
 },gameSchemaVersion:contract.CURRENT_GAME_SCHEMA_VERSION,createdAt:'2026-12-26T00:00:00.000Z'});
 const valid=contract.validateSaveBundle(bundle({professionBookLibrary:b,professionToolLibrary:t}));
 assert.equal(valid.ok,true,valid.error);
 const restored=JSON.parse(contract.createSaveReplacementData(valid.bundle).visualNovelWorldState_v2).state;
 assert.deepEqual(restored.professionBookLibrary,b);assert.deepEqual(restored.professionToolLibrary,t);
 const legacy=contract.validateSaveBundle(bundle({}));assert.equal(legacy.ok,true);
 const old=JSON.parse(contract.createSaveReplacementData(legacy.bundle).visualNovelWorldState_v2).state;
 assert.equal(old.professionBookLibrary,undefined);assert.equal(old.professionToolLibrary,undefined);
 for(const key of ['professionBookLibrary','professionToolLibrary']){
  assert.throws(()=>bundle({[key]:null}),new RegExp(key));
  assert.throws(()=>bundle({[key]:{schemaVersion:1,revision:-1,records:[]}}),new RegExp(key));
 }
 const store=readFileSync(new URL('../stores/useWorldStore.ts',import.meta.url),'utf8');
 const commands=readFileSync(new URL('../domain/gameCommand.ts',import.meta.url),'utf8');
 for(const kind of ['book','tool']){
  for(const op of ['create','update','duplicate','activate','retire']){
   const command='world.profession-'+kind+'-library.'+op;
   assert.ok(store.includes("'"+command+"'"),command);assert.ok(commands.includes("'"+command+"'"),command);
  }
  assert.ok(store.includes('PROFESSION_'+kind.toUpperCase()+'_LIBRARY_REVISION_CONFLICT'));
  assert.ok(store.includes('PROFESSION_'+kind.toUpperCase()+'_LIBRARY_READBACK_MISMATCH'));
 }
 console.log('PRE-09 RES-02 book/tool WorldStore command contracts, save roundtrip and legacy compatibility — PASS');
} finally {Module._load=original;}
