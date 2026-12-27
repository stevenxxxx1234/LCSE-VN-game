import assert from 'node:assert/strict';
import Module from 'node:module';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const originalLoad=Module._load;
const commands=[];
let worldState, gameState, inventoryState, characterInventoryState, systemInventoryState;
const protagonistId='character.player.res06service';
const npcId='character.npc.res06service';
const characters=[
  {characterId:protagonistId,name:'主角',lifeStatus:'alive',equipment:{}},
  {characterId:npcId,name:'学习者',lifeStatus:'alive',equipment:{}},
];
const worldStore={
  getState:()=>worldState,
  setState:patch=>{worldState={...worldState,...patch};},
};
const characterStore={
  getState:()=>({protagonistId,getAllCharacters:()=>characters,getProtagonist:()=>characters[0]}),
};
const gameStore={getState:()=>gameState};
const inventoryStore={getState:()=>inventoryState};
const characterInventoriesStore={getState:()=>characterInventoryState};
const systemInventoryStore={getState:()=>systemInventoryState};
Module._load=function(request,parent,isMain){
  if(request==='../stores/useWorldStore')return{useWorldStore:worldStore};
  if(request==='../stores/useCharacterStore')return{useCharacterStore:characterStore};
  if(request==='../stores/useGameStore')return{useGameStore:gameStore};
  if(request==='../stores/useInventoryStore')return{useInventoryStore:inventoryStore};
  if(request==='../stores/useCharacterInventoryStore')return{useCharacterInventoryStore:characterInventoriesStore};
  if(request==='../stores/useSystemInventoryStore')return{useSystemInventoryStore:systemInventoryStore};
  if(request==='./authoritativeMutation')return{executeAuthoritativeMutation:async input=>{
    commands.push({commandType:input.commandType,actorId:input.actorId,origin:input.origin,
      expectedWorldVersion:input.expectedWorldVersion,parameters:input.parameters});
    const result=await input.mutate();
    gameState={...gameState,worldVersion:gameState.worldVersion+1};
    return result;
  }};
  return originalLoad.call(this,request,parent,isMain);
};
const professions=require('../.test-build/domain/professionDefinitionLibrary.js');
const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const books=require('../.test-build/domain/professionBookCatalog.js');
const binding=require('../.test-build/domain/professionBookItemBindingRules.js');
const types=require('../.test-build/types.js');
const seed=professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
const professionId='profession.custom.res06service',bookId='book.custom.res06service';
const professionDraft={...structuredClone(seed),id:professionId,bookIds:[bookId],
  provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1}};
const professionCreated=professions.createProfessionDefinitionV1(
  professions.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition:professionDraft,source:'manual',createdAtWorldHours:1});
const professionActive=professions.activateProfessionDefinitionV1({state:professionCreated,
  definitionId:professionId,expectedVersion:1,actorCharacterId:protagonistId,activatedAtWorldHours:2});
const profession=professions.resolveCurrentProfessionDefinitionCatalogV1(professionActive)
  .find(row=>row.id===professionId);
const bookDraft={schemaVersion:1,definitionVersion:1,id:bookId,displayName:'专业教材',
  description:'服务层事务集成教材定义。',lifecycle:'draft',professionDefinitionId:professionId,
  professionDefinitionVersion:2,careerTrack:profession.careerTrack,minimumCareerGrade:1,
  supportedSkillNodeIds:[],requiredQualificationIds:[],requiredCourseIds:[],tags:[],lockedFields:[],
  bookKind:'textbook',contentSections:[{sectionId:'section.res06service',title:'章节',summary:'学习基础。'}],
  learningObjectives:['掌握专业基础'],readingWorldHours:8,
  provenance:{sourceKind:'player-authored',sourceId:bookId,catalogVersion:1}};
const bookDraftState=books.createProfessionBookDefinitionsBulkV1(
  books.createEmptyProfessionBookLibraryStateV1(),professionActive,
  {definitions:[bookDraft],source:'manual',createdAtWorldHours:3});
const bookActiveState=books.activateProfessionBookDefinitionV1({state:bookDraftState,
  professions:professionActive,definitionId:bookId,expectedVersion:1,activatedAtWorldHours:4});
const physicalBook={id:'item.physical.res06service',name:'专业教材',description:'实体书。',
  category:types.ItemCategory.BOOK,type:types.ItemType.PROFESSION_BOOK,
  grade:{name:'普通',tier:1,rarityTier:1},stats:{},value:100,effects:{professionBook:true}};
worldState={
  professionDefinitionLibrary:professionActive,professionBookLibrary:bookActiveState,
  professionBookItemBindingState:binding.createEmptyProfessionBookItemBindingStateV1(),
};
gameState={worldVersion:4,gameTimeInHours:5};
inventoryState={getState:undefined,inventory:[physicalBook]};
characterInventoryState={inventories:{[npcId]:[]}};
systemInventoryState={inventory:[]};

const service=require('../.test-build/services/professionBookItemBindingService.js');
const bound=await service.bindProfessionBookItem({actorCharacterId:protagonistId,itemId:physicalBook.id,
  bookDefinitionId:bookId,bookDefinitionVersion:2,expectedBindingRevision:0});
assert.equal(bound.revision,1);
assert.equal(worldState.professionBookItemBindingState.revision,1);
assert.equal(commands.length,1);
assert.equal(commands[0].commandType,'item.transaction');
assert.equal(commands[0].actorId,protagonistId);
assert.equal(commands[0].origin,'item-transaction:profession-book-bind');
assert.equal(commands[0].expectedWorldVersion,4);
assert.equal(commands[0].parameters.operation,'profession-book-bind');
assert.equal(gameState.worldVersion,5);

await assert.rejects(()=>service.bindProfessionBookItem({actorCharacterId:npcId,itemId:physicalBook.id,
  bookDefinitionId:bookId,bookDefinitionVersion:2,expectedBindingRevision:1}),
  /ACTOR_MUST_OWN_EXACTLY_ONE_ITEM/);
await assert.rejects(()=>service.unbindProfessionBookItem({actorCharacterId:npcId,itemId:physicalBook.id,
  expectedBindingVersion:1,expectedBindingRevision:1}),/ACTOR_MUST_OWN_EXACTLY_ONE_ITEM/);
assert.equal(worldState.professionBookItemBindingState.revision,1);
assert.equal(commands.length,1);

await assert.rejects(()=>service.unbindProfessionBookItem({actorCharacterId:protagonistId,itemId:physicalBook.id,
  expectedBindingVersion:1,expectedBindingRevision:0}),/REVISION_CONFLICT/);
assert.equal(commands.length,1);

const unbound=await service.unbindProfessionBookItem({actorCharacterId:protagonistId,itemId:physicalBook.id,
  expectedBindingVersion:1,expectedBindingRevision:1});
assert.equal(unbound.revision,2);
assert.equal(unbound.records[1].changeKind,'unbind');
assert.equal(commands.length,2);
assert.equal(commands[1].origin,'item-transaction:profession-book-unbind');
assert.equal(commands[1].expectedWorldVersion,5);
assert.equal(gameState.worldVersion,6);

// A duplicated physical item ID across containers blocks binding before any write.
worldState={...worldState,professionBookItemBindingState:binding.createEmptyProfessionBookItemBindingStateV1()};
characterInventoryState={inventories:{[npcId]:[physicalBook]}};
await assert.rejects(()=>service.bindProfessionBookItem({actorCharacterId:protagonistId,itemId:physicalBook.id,
  bookDefinitionId:bookId,bookDefinitionVersion:2,expectedBindingRevision:0}),/OWNERSHIP_STATE_INVALID/);
assert.equal(worldState.professionBookItemBindingState.revision,0);
assert.equal(commands.length,2);
characters[0].lifeStatus='deceased';
await assert.rejects(()=>service.bindProfessionBookItem({actorCharacterId:protagonistId,itemId:physicalBook.id,
  bookDefinitionId:bookId,bookDefinitionVersion:2,expectedBindingRevision:0}),/ACTOR_NOT_ALIVE/);
assert.equal(commands.length,2);

console.log('PRE-09/RES-06 inventory-authoritative binding service tests passed.');
