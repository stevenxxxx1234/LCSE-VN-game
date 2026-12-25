import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const catalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const profession=require('../.test-build/domain/professionDefinitionLibrary.js');
const lib=require('../.test-build/domain/professionJobProfileLibrary.js');
const seed=catalog.PROFESSION_DEFINITION_CATALOG_V1.find(x=>x.id==='profession.life.legal-services');
assert.ok(seed);
const pid='profession.custom.v485-library';
const ids={main:'job-profile.life.v485-senior',copy:'job-profile.life.v485-copy',second:'job-profile.life.v485-compliance',ai:'job-profile.life.v485-ai'};
const base={...seed,id:pid,definitionVersion:1,jobProfileIds:Object.values(ids),
 provenance:{sourceKind:'player-authored',sourceId:pid,createdUnderCatalogVersion:1}};
const p1=profession.createProfessionDefinitionV1(profession.createEmptyProfessionDefinitionLibraryStateV1(),{definition:base,source:'manual',createdAtWorldHours:1});
const pSnap=profession.resolveCurrentProfessionDefinitionCatalogV1(p1).find(row=>row.id===pid);
const make=(id,name)=>({schemaVersion:1,definitionVersion:1,id,displayName:name,description:'负责专业法律分析、研究与合规审查。',
 lifecycle:'draft',professionDefinitionId:pid,professionDefinitionVersion:1,careerTrack:'life',minimumCareerGrade:3,
 skillRequirements:[{skillNodeId:pSnap.skillTree.nodes[0].nodeId,minimumSkillTier:pSnap.skillTree.nodes[0].minimumSkillTier,required:true}],
 requiredQualificationIds:[],requiredCourseIds:[],requiredBookIds:[],requiredToolIds:[],requiredFacilityIds:[],
 responsibilities:['分析专业资料','维护合规记录'],tags:['法律服务','岗位标准'],
 lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','minimumCareerGrade','skillRequirements',
 'requiredQualificationIds','requiredCourseIds','requiredBookIds','requiredToolIds','requiredFacilityIds'],
 provenance:{sourceKind:'player-authored',sourceId:id,catalogVersion:1}});
const d=make(ids.main,'高级法律服务岗位标准'),empty=lib.createEmptyProfessionJobProfileLibraryStateV1();
assert.deepEqual(lib.validateProfessionJobProfileLibraryStateV1(empty,p1),[]);
const first=lib.createProfessionJobProfileDefinitionV1(empty,p1,{definition:d,source:'manual',createdAtWorldHours:2});
assert.equal(first.revision,1);
assert.deepEqual(lib.validateProfessionJobProfileLibraryStateV1(first,p1),[]);
assert.equal(lib.resolveCurrentProfessionJobProfileCatalogV1(first,p1)[0].id,ids.main);
assert.equal(lib.filterProfessionJobProfileCatalogV1(first,p1,{careerTrack:'life',minimumCareerGrade:2}).length,1);
const updated=lib.updateProfessionJobProfileDefinitionV1({state:first,professions:p1,profileId:ids.main,expectedVersion:1,
 candidate:{...d,definitionVersion:2,displayName:'高级法律服务岗位标准修订'},source:'manual',updatedAtWorldHours:3});
assert.deepEqual(updated.records.map(x=>x.definition.definitionVersion),[1,2]);
assert.throws(()=>lib.updateProfessionJobProfileDefinitionV1({state:updated,professions:p1,profileId:ids.main,expectedVersion:1,
 candidate:{...d,definitionVersion:3},source:'manual',updatedAtWorldHours:4}),/VERSION_CONFLICT/);
assert.throws(()=>lib.updateProfessionJobProfileDefinitionV1({state:first,professions:p1,profileId:ids.main,expectedVersion:1,
 candidate:{...d,definitionVersion:2,lifecycle:'active'},source:'manual',updatedAtWorldHours:4}),/LIFECYCLE_CHANGE_REQUIRES_EXPLICIT_TRANSITION/);
const dup=lib.duplicateProfessionJobProfileDefinitionV1({state:first,professions:p1,sourceProfileId:ids.main,newProfileId:ids.copy,
 newDisplayName:'岗位标准副本',createdAtWorldHours:5});
assert.ok(lib.resolveCurrentProfessionJobProfileCatalogV1(dup,p1).some(x=>x.id===ids.copy));
const batch=lib.createProfessionJobProfileDefinitionsBulkV1(empty,p1,{definitions:[d,make(ids.second,'合规审查岗位标准')],
 source:'manual',createdAtWorldHours:6});
assert.equal(batch.records.length,2);
assert.throws(()=>lib.createProfessionJobProfileDefinitionsBulkV1(empty,p1,{definitions:[d,{...d,displayName:'重复'}],
 source:'manual',createdAtWorldHours:7}),/BULK_DUPLICATE_ID/);
const p2=profession.updateProfessionDefinitionV1({state:p1,definitionId:pid,expectedVersion:1,
 candidate:{...base,definitionVersion:2},source:'manual',updatedAtWorldHours:8});
const aiDef={...make(ids.ai,'AI 岗位提案'),professionDefinitionVersion:2,lifecycle:'proposed',
 provenance:{sourceKind:'ai-proposal',sourceId:ids.ai,catalogVersion:1}};
const aiFirst=lib.createProfessionJobProfileDefinitionV1(empty,p2,{definition:aiDef,source:'ai',createdAtWorldHours:9});
const aiNext={...aiDef,definitionVersion:2,displayName:'AI 岗位提案修订'};
const aiUpdated=lib.updateProfessionJobProfileDefinitionV1({state:aiFirst,professions:p2,profileId:ids.ai,expectedVersion:1,
 candidate:aiNext,source:'ai',updatedAtWorldHours:10});
assert.equal(aiUpdated.records.length,2);
assert.throws(()=>lib.updateProfessionJobProfileDefinitionV1({state:aiFirst,professions:p2,profileId:ids.ai,expectedVersion:1,
 candidate:{...aiNext,minimumCareerGrade:4},source:'ai',updatedAtWorldHours:11}),/AI_PROPOSAL_REJECTED/);
const retired=lib.retireProfessionJobProfileDefinitionV1({state:first,professions:p1,profileId:ids.main,expectedVersion:1,retiredAtWorldHours:12});
assert.equal(lib.resolveCurrentProfessionJobProfileCatalogV1(retired,p1).length,0);
assert.equal(lib.resolveCurrentProfessionJobProfileCatalogV1(retired,p1,{includeRetired:true})[0].lifecycle,'retired');
assert.deepEqual(lib.validateProfessionJobProfileLibraryStateV1(retired,p1),[]);
assert.throws(()=>lib.createProfessionJobProfileDefinitionV1(empty,p1,{definition:{...d,professionDefinitionVersion:2},
 source:'manual',createdAtWorldHours:13}),/PROFESSION_NOT_FOUND/);
console.log('V485 versioned Profession Job Profile library, atomic bulk, exact profession snapshots, AI locks and vacancy activation gate — PASS');
