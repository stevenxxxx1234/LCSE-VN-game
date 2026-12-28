import assert from 'node:assert/strict';
import Module from 'node:module';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const originalLoad=Module._load;
const commands=[];
let worldState,gameState,inventoryState,characterInventoryState,systemInventoryState;
const protagonistId='character.player.res07service';
const npcId='character.npc.res07service';
const characters=[
 {characterId:protagonistId,name:'主角',lifeStatus:'alive',equipment:{}},
 {characterId:npcId,name:'使用者',lifeStatus:'alive',equipment:{}},
];
const worldStore={getState:()=>worldState,setState:patch=>{worldState={...worldState,...patch};}};
const characterStore={getState:()=>({protagonistId,getAllCharacters:()=>characters,getProtagonist:()=>characters[0]})};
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
  const result=await input.mutate();gameState={...gameState,worldVersion:gameState.worldVersion+1};return result;
 }};
 return originalLoad.call(this,request,parent,isMain);
};
const professions=require('../.test-build/domain/professionDefinitionLibrary.js');
const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const tools=require('../.test-build/domain/professionToolCatalog.js');
const binding=require('../.test-build/domain/professionToolItemBindingRules.js');
const types=require('../.test-build/types.js');
const seed=professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
const professionId='profession.custom.res07service',toolId='tool.custom.res07service';
const professionDraft={...structuredClone(seed),id:professionId,toolIds:[toolId],
 provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1}};
const professionCreated=professions.createProfessionDefinitionV1(
 professions.createEmptyProfessionDefinitionLibraryStateV1(),
 {definition:professionDraft,source:'manual',createdAtWorldHours:1});
const professionActive=professions.activateProfessionDefinitionV1({state:professionCreated,
 definitionId:professionId,expectedVersion:1,actorCharacterId:protagonistId,activatedAtWorldHours:2});
const profession=professions.resolveCurrentProfessionDefinitionCatalogV1(professionActive).find(row=>row.id===professionId);
const toolDraft={schemaVersion:1,definitionVersion:1,id:toolId,displayName:'专业测量工具',
 description:'服务层事务集成实体工具定义。',lifecycle:'draft',professionDefinitionId:professionId,
 professionDefinitionVersion:2,careerTrack:profession.careerTrack,minimumCareerGrade:1,
 supportedSkillNodeIds:[],requiredQualificationIds:[],requiredCourseIds:[],tags:[],lockedFields:[],
 toolKind:'instrument',operatingModes:['manual'],capabilities:['精密测量'],useCases:['职业实务操作'],
 safetyConstraints:['遵守专业规范'],
 provenance:{sourceKind:'player-authored',sourceId:toolId,catalogVersion:1}};
const toolDraftState=tools.createProfessionToolDefinitionsBulkV1(tools.createEmptyProfessionToolLibraryStateV1(),
 professionActive,{definitions:[toolDraft],source:'manual',createdAtWorldHours:3});
const toolActiveState=tools.activateProfessionToolDefinitionV1({state:toolDraftState,professions:professionActive,
 definitionId:toolId,expectedVersion:1,activatedAtWorldHours:4});
const physicalTool={id:'item.physical.res07service',name:'专业测量工具',description:'实体工具。',
 category:types.ItemCategory.SPECIAL,type:types.ItemType.SPECIAL_EQUIPMENT,
 grade:{name:'普通',tier:1,rarityTier:1},stats:{},value:100,effects:{professionTool:true}};
worldState={professionDefinitionLibrary:professionActive,professionToolLibrary:toolActiveState,
 professionToolItemBindingState:binding.createEmptyProfessionToolItemBindingStateV1()};
gameState={worldVersion:4,gameTimeInHours:5};
inventoryState={inventory:[physicalTool]};
characterInventoryState={inventories:{[npcId]:[]}};
systemInventoryState={inventory:[]};
const service=require('../.test-build/services/professionToolItemBindingService.js');
const bound=await service.bindProfessionToolItem({actorCharacterId:protagonistId,itemId:physicalTool.id,
 toolDefinitionId:toolId,toolDefinitionVersion:2,expectedBindingRevision:0});
assert.equal(bound.revision,1);
assert.equal(worldState.professionToolItemBindingState.revision,1);
assert.equal(commands.length,1);
assert.equal(commands[0].commandType,'item.transaction');
assert.equal(commands[0].actorId,protagonistId);
assert.equal(commands[0].origin,'item-transaction:profession-tool-bind');
assert.equal(commands[0].expectedWorldVersion,4);
assert.equal(commands[0].parameters.operation,'profession-tool-bind');
assert.equal(gameState.worldVersion,5);
await assert.rejects(()=>service.bindProfessionToolItem({actorCharacterId:npcId,itemId:physicalTool.id,
 toolDefinitionId:toolId,toolDefinitionVersion:2,expectedBindingRevision:1}),/ACTOR_MUST_OWN_EXACTLY_ONE_ITEM/);
await assert.rejects(()=>service.unbindProfessionToolItem({actorCharacterId:npcId,itemId:physicalTool.id,
 expectedBindingVersion:1,expectedBindingRevision:1}),/ACTOR_MUST_OWN_EXACTLY_ONE_ITEM/);
assert.equal(worldState.professionToolItemBindingState.revision,1);
assert.equal(commands.length,1);
await assert.rejects(()=>service.unbindProfessionToolItem({actorCharacterId:protagonistId,itemId:physicalTool.id,
 expectedBindingVersion:1,expectedBindingRevision:0}),/REVISION_CONFLICT/);
assert.equal(commands.length,1);
const unbound=await service.unbindProfessionToolItem({actorCharacterId:protagonistId,itemId:physicalTool.id,
 expectedBindingVersion:1,expectedBindingRevision:1});
assert.equal(unbound.revision,2);
assert.equal(unbound.records[1].changeKind,'unbind');
assert.equal(commands.length,2);
assert.equal(commands[1].origin,'item-transaction:profession-tool-unbind');
assert.equal(commands[1].expectedWorldVersion,5);
assert.equal(gameState.worldVersion,6);
worldState={...worldState,professionToolItemBindingState:binding.createEmptyProfessionToolItemBindingStateV1()};
characterInventoryState={inventories:{[npcId]:[physicalTool]}};
await assert.rejects(()=>service.bindProfessionToolItem({actorCharacterId:protagonistId,itemId:physicalTool.id,
 toolDefinitionId:toolId,toolDefinitionVersion:2,expectedBindingRevision:0}),/OWNERSHIP_STATE_INVALID/);
assert.equal(worldState.professionToolItemBindingState.revision,0);
assert.equal(commands.length,2);
characters[0].lifeStatus='deceased';
await assert.rejects(()=>service.bindProfessionToolItem({actorCharacterId:protagonistId,itemId:physicalTool.id,
 toolDefinitionId:toolId,toolDefinitionVersion:2,expectedBindingRevision:0}),/ACTOR_NOT_ALIVE/);
assert.equal(commands.length,2);
console.log('PRE-09/RES-07-C inventory-authoritative physical Tool binding service tests passed.');
