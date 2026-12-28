import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const professions=require('../.test-build/domain/professionDefinitionLibrary.js');
const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const tools=require('../.test-build/domain/professionToolCatalog.js');
const binding=require('../.test-build/domain/professionToolItemBindingRules.js');
const types=require('../.test-build/types.js');

const seed=professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
assert.ok(seed);
const professionId='profession.custom.res07';
const toolId='tool.custom.res07';
const workstationToolId='tool.workstation.res07';
const actorId='character.player.res07';
const professionDraft={...structuredClone(seed),id:professionId,toolIds:[toolId,workstationToolId],
  provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1}};
const professionCreated=professions.createProfessionDefinitionV1(
  professions.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition:professionDraft,source:'manual',createdAtWorldHours:1});
const professionActive=professions.activateProfessionDefinitionV1({state:professionCreated,
  definitionId:professionId,expectedVersion:1,actorCharacterId:actorId,activatedAtWorldHours:2});
const profession=professions.resolveCurrentProfessionDefinitionCatalogV1(professionActive)
  .find(row=>row.id===professionId);
assert.equal(profession.lifecycle,'active');
assert.equal(profession.definitionVersion,2);

const makeTool=(id,toolKind,displayName)=>({
  schemaVersion:1,definitionVersion:1,id,displayName,
  description:'用于核验职业所需实物工具与非实物设施资源边界的工具定义。',
  lifecycle:'draft',professionDefinitionId:professionId,professionDefinitionVersion:2,
  careerTrack:profession.careerTrack,minimumCareerGrade:1,supportedSkillNodeIds:[],
  requiredQualificationIds:[],requiredCourseIds:[],tags:['RES-07'],lockedFields:[],
  toolKind,operatingModes:['manual'],capabilities:['精密测量'],useCases:['职业实务操作'],
  safetyConstraints:['遵守专业操作规范'],
  provenance:{sourceKind:'player-authored',sourceId:id,catalogVersion:1},
});
const toolDraftState=tools.createProfessionToolDefinitionsBulkV1(
  tools.createEmptyProfessionToolLibraryStateV1(),professionActive,
  {definitions:[makeTool(toolId,'instrument','职业测量仪器'),
    makeTool(workstationToolId,'workstation','职业工作站')],source:'manual',createdAtWorldHours:3});
let toolActiveState=tools.activateProfessionToolDefinitionV1({state:toolDraftState,
  professions:professionActive,definitionId:toolId,expectedVersion:1,activatedAtWorldHours:4});
toolActiveState=tools.activateProfessionToolDefinitionV1({state:toolActiveState,
  professions:professionActive,definitionId:workstationToolId,expectedVersion:1,activatedAtWorldHours:4});
const activeTool=tools.resolveCurrentProfessionToolCatalogV1(toolActiveState,professionActive)
  .find(row=>row.id===toolId);
assert.equal(activeTool.lifecycle,'active');
assert.equal(activeTool.definitionVersion,2);
assert.equal(binding.isProfessionToolKindPortableV1('instrument'),true);
assert.equal(binding.isProfessionToolKindPortableV1('workstation'),false);
assert.equal(binding.isProfessionToolKindPortableV1('software-tool'),false);

const physicalTool={id:'item.physical.res07',name:'职业测量仪器（实体）',description:'可携带的职业测量仪器。',
  category:types.ItemCategory.SPECIAL,type:types.ItemType.SPECIAL_EQUIPMENT,
  grade:{name:'普通',tier:1,rarityTier:1},stats:{},value:120,effects:{professionTool:true}};
const fingerprint=binding.fingerprintProfessionToolPhysicalItemV1(physicalTool);
assert.match(fingerprint,/^[a-f0-9]{16}$/u);
assert.throws(()=>binding.fingerprintProfessionToolPhysicalItemV1({
  ...physicalTool,type:types.ItemType.TECHNIQUE_BOOK}),/PHYSICAL_PROFESSION_TOOL_REQUIRED/);

let state=binding.createEmptyProfessionToolItemBindingStateV1();
assert.deepEqual(binding.validateProfessionToolItemBindingStateV1(state,toolActiveState,professionActive),[]);
const missing=binding.resolveProfessionToolEnrollmentEvidenceV1({state,toolLibrary:toolActiveState,
  professionLibrary:professionActive,requiredToolIds:[toolId],ownedItems:[],allItems:[]});
assert.equal(missing.status,'UNKNOWN');
assert.ok(missing.reasons.includes('PROFESSION_TOOL_ITEM_BINDING_NOT_MATERIALIZED:'+toolId));

state=binding.bindProfessionToolItemV1({state,toolLibrary:toolActiveState,professionLibrary:professionActive,
  item:physicalTool,itemId:physicalTool.id,toolDefinitionId:toolId,toolDefinitionVersion:2,
  actorCharacterId:actorId,boundAtWorldHours:5});
assert.equal(state.revision,1);
assert.equal(state.records[0].changeKind,'bind');
assert.equal(state.records[0].itemFingerprint,fingerprint);
assert.equal(state.records[0].toolLifecycleAtBinding,'active');
assert.equal(state.records[0].toolKindAtBinding,'instrument');
assert.equal(state.records[0].professionLifecycleAtBinding,'active');
assert.deepEqual(binding.validateProfessionToolItemBindingStateV1(state,toolActiveState,professionActive),[]);
assert.equal(binding.resolveCurrentProfessionToolItemBindingsV1(state).length,1);
assert.throws(()=>binding.bindProfessionToolItemV1({state,toolLibrary:toolActiveState,professionLibrary:professionActive,
  item:physicalTool,itemId:physicalTool.id,toolDefinitionId:toolId,toolDefinitionVersion:2,
  actorCharacterId:actorId,boundAtWorldHours:6}),/ITEM_ALREADY_BOUND/);
assert.throws(()=>binding.bindProfessionToolItemV1({state,toolLibrary:toolActiveState,professionLibrary:professionActive,
  item:physicalTool,itemId:physicalTool.id,toolDefinitionId:workstationToolId,toolDefinitionVersion:2,
  actorCharacterId:actorId,boundAtWorldHours:6}),/NON_PORTABLE_TOOL_KIND/);

const owned=binding.resolveProfessionToolEnrollmentEvidenceV1({state,toolLibrary:toolActiveState,
  professionLibrary:professionActive,requiredToolIds:[toolId],ownedItems:[physicalTool],allItems:[physicalTool]});
assert.equal(owned.status,'RESOLVED');
assert.deepEqual(owned.ownedToolIds,[toolId]);
const notOwned=binding.resolveProfessionToolEnrollmentEvidenceV1({state,toolLibrary:toolActiveState,
  professionLibrary:professionActive,requiredToolIds:[toolId],ownedItems:[],allItems:[physicalTool]});
assert.equal(notOwned.status,'RESOLVED');
assert.deepEqual(notOwned.ownedToolIds,[]);
const missingInstance=binding.resolveProfessionToolEnrollmentEvidenceV1({state,toolLibrary:toolActiveState,
  professionLibrary:professionActive,requiredToolIds:[toolId],ownedItems:[],allItems:[]});
assert.equal(missingInstance.status,'UNKNOWN');
const nonPortable=binding.resolveProfessionToolEnrollmentEvidenceV1({state,toolLibrary:toolActiveState,
  professionLibrary:professionActive,requiredToolIds:[workstationToolId],ownedItems:[],allItems:[]});
assert.equal(nonPortable.status,'UNKNOWN');
assert.ok(nonPortable.reasons.includes('PROFESSION_TOOL_KIND_REQUIRES_FACILITY_OR_LICENSE_EVIDENCE:'+workstationToolId));
const duplicateGlobal=binding.resolveProfessionToolEnrollmentEvidenceV1({state,toolLibrary:toolActiveState,
  professionLibrary:professionActive,requiredToolIds:[toolId],ownedItems:[],allItems:[physicalTool,physicalTool]});
assert.equal(duplicateGlobal.status,'CONFLICT');
assert.ok(duplicateGlobal.reasons.includes('PROFESSION_TOOL_ITEM_IDENTITY_AMBIGUOUS:'+physicalTool.id));
const duplicateOwned=binding.resolveProfessionToolEnrollmentEvidenceV1({state,toolLibrary:toolActiveState,
  professionLibrary:professionActive,requiredToolIds:[toolId],ownedItems:[physicalTool,physicalTool],allItems:[physicalTool]});
assert.equal(duplicateOwned.status,'CONFLICT');
const mutated={...physicalTool,value:999,effects:{professionTool:false}};
const fingerprintConflict=binding.resolveProfessionToolEnrollmentEvidenceV1({state,toolLibrary:toolActiveState,
  professionLibrary:professionActive,requiredToolIds:[toolId],ownedItems:[mutated],allItems:[mutated]});
assert.equal(fingerprintConflict.status,'CONFLICT');
assert.ok(fingerprintConflict.reasons.some(reason=>reason.startsWith('PROFESSION_TOOL_ITEM_FINGERPRINT_CONFLICT:')));
const ownershipSnapshotConflict=binding.resolveProfessionToolEnrollmentEvidenceV1({state,toolLibrary:toolActiveState,
  professionLibrary:professionActive,requiredToolIds:[toolId],ownedItems:[mutated],allItems:[physicalTool]});
assert.equal(ownershipSnapshotConflict.status,'CONFLICT');
assert.ok(ownershipSnapshotConflict.reasons.some(reason=>reason.startsWith('PROFESSION_TOOL_OWNERSHIP_ITEM_FINGERPRINT_CONFLICT:')));
assert.equal(binding.resolveProfessionToolEnrollmentEvidenceV1({state,toolLibrary:toolActiveState,
  professionLibrary:professionActive,requiredToolIds:[toolId,toolId],ownedItems:[physicalTool],allItems:[physicalTool]}).status,'CONFLICT');

const unbound=binding.unbindProfessionToolItemV1({state,toolLibrary:toolActiveState,professionLibrary:professionActive,
  itemId:physicalTool.id,expectedBindingVersion:1,actorCharacterId:actorId,unboundAtWorldHours:7});
assert.equal(unbound.revision,2);
assert.equal(unbound.records[1].changeKind,'unbind');
assert.equal(binding.resolveCurrentProfessionToolItemBindingsV1(unbound).length,0);
assert.deepEqual(binding.validateProfessionToolItemBindingStateV1(unbound,toolActiveState,professionActive),[]);
assert.throws(()=>binding.unbindProfessionToolItemV1({state:unbound,toolLibrary:toolActiveState,
  professionLibrary:professionActive,itemId:physicalTool.id,expectedBindingVersion:1,
  actorCharacterId:actorId,unboundAtWorldHours:8}),/VERSION_CONFLICT/);
const rebound=binding.bindProfessionToolItemV1({state:unbound,toolLibrary:toolActiveState,
  professionLibrary:professionActive,item:physicalTool,itemId:physicalTool.id,
  toolDefinitionId:toolId,toolDefinitionVersion:2,actorCharacterId:actorId,boundAtWorldHours:9});
assert.equal(rebound.records.at(-1).bindingVersion,3);
assert.equal(binding.resolveCurrentProfessionToolItemBindingsV1(rebound).length,1);
assert.deepEqual(binding.validateProfessionToolItemBindingStateV1(rebound,toolActiveState,professionActive),[]);
const retiredToolLibrary=tools.retireProfessionToolDefinitionV1({state:toolActiveState,professions:professionActive,
  definitionId:toolId,expectedVersion:2,retiredAtWorldHours:10});
assert.deepEqual(binding.validateProfessionToolItemBindingStateV1(rebound,retiredToolLibrary,professionActive),[],
  'later catalog retirement must not invalidate the lifecycle facts captured when the physical tool was bound');
const unboundAfterToolRevision=binding.unbindProfessionToolItemV1({state:rebound,toolLibrary:retiredToolLibrary,
  professionLibrary:professionActive,itemId:physicalTool.id,expectedBindingVersion:3,
  actorCharacterId:actorId,unboundAtWorldHours:11});
assert.equal(unboundAfterToolRevision.records.at(-1).changeKind,'unbind');
assert.deepEqual(binding.validateProfessionToolItemBindingStateV1(unboundAfterToolRevision,retiredToolLibrary,professionActive),[]);
const retiredDefinitionEvidence=binding.resolveProfessionToolEnrollmentEvidenceV1({state:rebound,
  toolLibrary:retiredToolLibrary,professionLibrary:professionActive,requiredToolIds:[toolId],
  ownedItems:[physicalTool],allItems:[physicalTool]});
assert.equal(retiredDefinitionEvidence.status,'CONFLICT',
  'a retired current Tool Definition cannot satisfy a requirement even when an older bound instance exists');
const timeRegression=structuredClone(rebound);
timeRegression.records[1].createdAtWorldHours=4;
assert.ok(binding.validateProfessionToolItemBindingStateV1(timeRegression,toolActiveState,professionActive)
  .includes('PROFESSION_TOOL_ITEM_BINDING:WORLD_TIME_REGRESSION:'+physicalTool.id));
const wrongToolKind=structuredClone(rebound);
wrongToolKind.records[0].toolKindAtBinding='workstation';
assert.ok(binding.validateProfessionToolItemBindingStateV1(wrongToolKind,toolActiveState,professionActive)
  .includes('PROFESSION_TOOL_ITEM_BINDING:RECORD_INVALID'));

assert.throws(()=>binding.bindProfessionToolItemV1({state:rebound,toolLibrary:toolActiveState,
  professionLibrary:professionActive,item:physicalTool,itemId:physicalTool.id,
  toolDefinitionId:toolId,toolDefinitionVersion:1,actorCharacterId:actorId,boundAtWorldHours:10}),
  /ACTIVE_TOOL_DEFINITION_REQUIRED/);
assert.throws(()=>binding.bindProfessionToolItemV1({state:rebound,toolLibrary:toolActiveState,
  professionLibrary:professionActive,item:physicalTool,itemId:physicalTool.id,
  toolDefinitionId:toolId,toolDefinitionVersion:2,actorCharacterId:'bad actor',boundAtWorldHours:10}),
  /ACTOR_INVALID/);
assert.throws(()=>binding.bindProfessionToolItemV1({state:rebound,toolLibrary:toolActiveState,
  professionLibrary:professionActive,item:physicalTool,itemId:physicalTool.id,
  toolDefinitionId:toolId,toolDefinitionVersion:2,actorCharacterId:actorId,boundAtWorldHours:-1}),
  /WORLD_HOUR_INVALID/);
assert.deepEqual(binding.validateProfessionToolItemBindingStateV1({
  ...rebound,revision:rebound.revision+1},toolActiveState,professionActive),
  ['PROFESSION_TOOL_ITEM_BINDING:STATE_INVALID']);

console.log('PRE-09/RES-07-A physical Profession Tool binding ledger rules passed.');
