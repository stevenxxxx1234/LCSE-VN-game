import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require=createRequire(import.meta.url);
const evaluator=require('../.test-build/domain/professionJobProfileCandidateEligibility.js');
const vacancyBinding=require('../.test-build/domain/professionJobProfileVacancyBinding.js');
const catalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const dl=require('../.test-build/domain/professionDefinitionLibrary.js');
const pl=require('../.test-build/domain/professionJobProfileLibrary.js');
const toolCatalog=require('../.test-build/domain/professionToolCatalog.js');
const toolBinding=require('../.test-build/domain/professionToolItemBindingRules.js');
const careerRules=require('../.test-build/domain/professionCareerProgressionRules.js');
const npcJobSearch=require('../.test-build/domain/npcJobSearchRules.js');
const {SkillType,ItemCategory,ItemType}=require('../.test-build/types.js');
const seed=catalog.PROFESSION_DEFINITION_CATALOG_V1.find(x=>x.id==='profession.life.legal-services');
assert.ok(seed);
const pid='profession.custom.v492', jid='job-profile.custom.v492';
const node=seed.skillTree.nodes.find(x=>x.skillCategory==='life_profession'&&x.minimumSkillTier<=8);
assert.ok(node);
function owner(options={}) {
 const definition={...structuredClone(seed),id:pid,definitionVersion:1,lifecycle:'template',jobProfileIds:[jid],
  qualificationIds:options.qualificationIds||[],courseIds:options.courseIds||[],bookIds:[],toolIds:options.toolIds||[],facilityIds:[],
  femaleOnly:options.femaleOnly??false,templateClass:options.femaleOnly?'female-exclusive':'standard',
  entryRequirements:{...structuredClone(seed.entryRequirements),genderEligibility:options.femaleOnly?'female-only':'any',
   requiredSkillNodeIds:[],requiredQualificationIds:options.entryQualifications||[],prerequisiteProfessionDefinitionIds:[],
   minimumAptitudeTier:options.minimumAptitudeTier,minimumCultivationTier:options.minimumCultivationTier},
  promotionRules:options.promotionRules||[],
  provenance:{sourceKind:'player-authored',sourceId:pid,createdUnderCatalogVersion:1}};
 return dl.createProfessionDefinitionV1(dl.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition,source:'manual',createdAtWorldHours:1});
}
function draft(professions,options={}) {
 const definition={schemaVersion:1,definitionVersion:1,id:jid,displayName:'法律服务岗位标准',
  description:'要求具备指定专业能力。',lifecycle:'draft',professionDefinitionId:pid,professionDefinitionVersion:1,
  careerTrack:'life',minimumCareerGrade:options.minimumCareerGrade||1,
  skillRequirements:options.skillRequirements===undefined?[{skillNodeId:node.nodeId,
   minimumSkillTier:Math.max(2,node.minimumSkillTier),required:true}]:options.skillRequirements,
  requiredQualificationIds:options.requiredQualificationIds||[],requiredCourseIds:options.requiredCourseIds||[],
  requiredBookIds:[],requiredToolIds:options.requiredToolIds||[],requiredFacilityIds:[],responsibilities:['执行专业岗位职责'],tags:['法律服务'],
  lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','minimumCareerGrade','skillRequirements',
   'requiredQualificationIds','requiredCourseIds','requiredBookIds','requiredToolIds','requiredFacilityIds'],
  provenance:{sourceKind:'player-authored',sourceId:jid,catalogVersion:1}};
 return pl.createProfessionJobProfileDefinitionV1(pl.createEmptyProfessionJobProfileLibraryStateV1(),professions,
  {definition,source:'manual',createdAtWorldHours:2});
}
const opening0={id:'opening.v492',title:'法律顾问',description:'提供专业法律服务。',
 requiredSkillCategory:node.skillCategory,requiredSkillSubCategory:node.skillSubCategory,
 minimumSkillTier:1,positionTier:1,annualSalary:10000,openingsRemaining:1,active:true,
 professionJobProfileId:jid,professionJobProfileVersion:1};
function activate(professions,profiles){return pl.activateProfessionJobProfileForVacancyV1(profiles,professions,{
 profileId:jid,expectedVersion:1,factionId:'faction.v492',openingId:opening0.id,opening:opening0,
 openingSnapshotFingerprint:pl.fingerprintProfessionJobOpeningSnapshotV1(opening0),
 activatedByCharacterId:'character.v492-admin',activatedAtWorldHours:3});}
const defs=owner(), profiles=activate(defs,draft(defs)), opening={...opening0,professionJobProfileVersion:2};
const skill={id:'skill.v492.legal',name:'法律服务',description:'专业技能。',type:SkillType.LIFE,
 tier:Math.max(3,node.minimumSkillTier+1),subTier:1,currentEP:0,category:node.skillCategory,subCategory:node.skillSubCategory};
const actor={characterId:'character.v492-applicant',name:'申请人',gender:'女性',lifeStatus:'alive',skills:[skill],
 professions:[],combatStats:{cultivationLevel:{tier:1}}};
const run=(character=actor,vacancy=opening,jobProfiles=profiles,professionDefs=defs)=>evaluator.inspectProfessionJobProfileCandidateEligibilityV1({
 character,opening:vacancy,professionJobProfileLibrary:jobProfiles,professionDefinitionLibrary:professionDefs,nowWorldHours:3});
assert.equal(run().status,'ELIGIBLE');
assert.equal(run(null).status,'UNKNOWN');
assert.equal(run(actor,{...opening0,professionJobProfileVersion:undefined}).status,'BLOCKED');
const unavailableBinding=vacancyBinding.inspectProfessionJobProfileVacancyBindingV1({
 opening,professionDefinitionLibrary:defs,
});
assert.equal(unavailableBinding.status,'UNKNOWN');
assert.equal(unavailableBinding.reason,'JOB_PROFILE_LIBRARY_NOT_AVAILABLE');
assert.equal(evaluator.inspectProfessionJobProfileCandidateEligibilityV1({
 character:actor,opening,professionDefinitionLibrary:defs,
}).status,'UNKNOWN');
assert.equal(run(actor,{...opening,professionJobProfileVersion:1}).status,'BLOCKED');
assert.equal(run(actor,{...opening0,professionJobProfileId:undefined,professionJobProfileVersion:undefined}).status,'NOT_REQUIRED');
assert.equal(run({...actor,skills:[{...skill,tier:1}]}).status,'BLOCKED');
assert.ok(run({...actor,skills:[{...skill,tier:1}]}).reasons.some(x=>x.startsWith('REQUIRED_SKILL_NODE_NOT_SATISFIED:')));
const femaleDefs=owner({femaleOnly:true}),femaleProfiles=activate(femaleDefs,draft(femaleDefs,{skillRequirements:[]}));
const femaleResult=evaluator.inspectProfessionJobProfileCandidateEligibilityV1({character:{...actor,gender:'男性'},opening,
 professionJobProfileLibrary:femaleProfiles,professionDefinitionLibrary:femaleDefs});
assert.equal(femaleResult.status,'BLOCKED');assert.ok(femaleResult.reasons.includes('CANDIDATE_GENDER_NOT_ELIGIBLE'));
const careerDefs=owner({promotionRules:[{fromTier:1,toTier:2,requiredSkillNodeIds:[],requiredQualificationIds:[]}]}),
 careerProfiles=activate(careerDefs,draft(careerDefs,{minimumCareerGrade:2,skillRequirements:[]}));
const careerRun=(character)=>evaluator.inspectProfessionJobProfileCandidateEligibilityV1({character,opening,
 professionJobProfileLibrary:careerProfiles,professionDefinitionLibrary:careerDefs,nowWorldHours:3});
assert.equal(careerRun(actor).status,'UNKNOWN','a higher career grade is not inferred from skill or contract tier');
const careerRecord={
 schemaVersion:1,progressionId:'career.v492',characterId:actor.characterId,professionDefinitionId:pid,
 professionDefinitionVersion:1,careerTrack:'life',initialCareerGrade:1,currentCareerGrade:1,
 startedAtWorldHours:1,updatedAtWorldHours:1,entryEvidenceFingerprint:'a1b2c3d4',promotionReceipts:[],
};
assert.equal(careerRun({...actor,professionCareerProgressions:[careerRecord]}).status,'BLOCKED');
const promotedCareerRecord={...careerRecord,currentCareerGrade:2,updatedAtWorldHours:2,promotionReceipts:[{
 schemaVersion:1,receiptId:'receipt.v492',requestId:'request.v492',sourceEventId:'event.v492',
 characterId:actor.characterId,professionDefinitionId:pid,professionDefinitionVersion:1,
 fromGrade:1,toGrade:2,promotedAtWorldHours:2,skillEvidence:[],qualificationCredentialIds:[],
 evidenceFingerprint:careerRules.fingerprintProfessionCareerEvidenceV1({skillEvidence:[],qualificationCredentialIds:[]}),
}]};
assert.equal(careerRun({...actor,professionCareerProgressions:[promotedCareerRecord]}).status,'ELIGIBLE');
assert.equal(careerRun({...actor,professionCareerProgressions:[{...promotedCareerRecord,professionDefinitionVersion:2}]}).status,'UNKNOWN',
 'career progression is pinned to the exact Profession Definition version');
const qualDefs=owner({qualificationIds:['qualification.v492']}),qualProfiles=activate(qualDefs,draft(qualDefs,{
 requiredQualificationIds:['qualification.v492'],skillRequirements:[]}));
const qualGate=evaluator.inspectProfessionJobProfileCandidateEligibilityV1({character:actor,opening,
 professionJobProfileLibrary:qualProfiles,professionDefinitionLibrary:qualDefs});
assert.equal(qualGate.status,'UNKNOWN');assert.ok(qualGate.reasons.includes('CHARACTER_CREDENTIAL_LEDGER_NOT_MATERIALIZED'));
const courseDefs=owner({courseIds:['course.v492']}),courseProfiles=activate(courseDefs,draft(courseDefs,{
 requiredCourseIds:['course.v492'],skillRequirements:[]}));
assert.equal(evaluator.inspectProfessionJobProfileCandidateEligibilityV1({character:actor,opening,
 professionJobProfileLibrary:courseProfiles,professionDefinitionLibrary:courseDefs}).status,'UNKNOWN');
const toolId='tool.required.v492';
const toolDefsDraft=owner({toolIds:[toolId]});
const toolDefs={...toolDefsDraft,records:toolDefsDraft.records.map(row=>({...row,definition:{...row.definition,lifecycle:'active'}}))};
const toolProfession=dl.resolveCurrentProfessionDefinitionCatalogV1(toolDefs).find(row=>row.id===pid);
assert.ok(toolProfession);
const toolDefinition={schemaVersion:1,definitionVersion:1,id:toolId,displayName:'岗位测量工具',
 description:'岗位要求的可携带实物工具。',lifecycle:'draft',professionDefinitionId:pid,
 professionDefinitionVersion:1,careerTrack:toolProfession.careerTrack,minimumCareerGrade:1,
 supportedSkillNodeIds:[],requiredQualificationIds:[],requiredCourseIds:[],tags:[],lockedFields:[],
 toolKind:'instrument',operatingModes:['manual'],capabilities:['精密测量'],useCases:['岗位实务'],
 safetyConstraints:['遵守岗位安全规范'],
 provenance:{sourceKind:'player-authored',sourceId:toolId,catalogVersion:1}};
const toolDraftLibrary=toolCatalog.createProfessionToolDefinitionsBulkV1(
 toolCatalog.createEmptyProfessionToolLibraryStateV1(),toolDefs,
 {definitions:[toolDefinition],source:'manual',createdAtWorldHours:1});
const toolLibrary=toolCatalog.activateProfessionToolDefinitionV1({state:toolDraftLibrary,professions:toolDefs,
 definitionId:toolId,expectedVersion:1,activatedAtWorldHours:2});
const toolProfiles=activate(toolDefs,draft(toolDefs,{requiredToolIds:[toolId],skillRequirements:[]}));
const physicalTool={id:'item.physical.v492.tool',name:'岗位测量工具',description:'实体岗位工具。',
 category:ItemCategory.SPECIAL,type:ItemType.SPECIAL_EQUIPMENT,
 grade:{name:'普通',tier:1,rarityTier:1},stats:{},value:100,effects:{professionTool:true}};
const toolBindingState=toolBinding.bindProfessionToolItemV1({
 state:toolBinding.createEmptyProfessionToolItemBindingStateV1(),toolLibrary,professionLibrary:toolDefs,
 item:physicalTool,itemId:physicalTool.id,toolDefinitionId:toolId,toolDefinitionVersion:2,
 actorCharacterId:'character.other.v492',boundAtWorldHours:3});
const toolCandidate=(ownedItems,allItems,bindingState=toolBindingState)=>evaluator.inspectProfessionJobProfileCandidateEligibilityV1({
 character:actor,opening,professionJobProfileLibrary:toolProfiles,professionDefinitionLibrary:toolDefs,
 professionToolLibrary:toolLibrary,professionToolItemBindingState:bindingState,
 ownedItems,allItems,nowWorldHours:3});
assert.equal(toolCandidate([],[],toolBinding.createEmptyProfessionToolItemBindingStateV1()).status,'UNKNOWN',
 'a Tool definition without a bound physical item cannot satisfy a Job Profile');
const otherOwnerTool=toolCandidate([],[physicalTool]);
assert.equal(otherOwnerTool.status,'BLOCKED');
assert.ok(otherOwnerTool.reasons.includes('REQUIRED_TOOL_NOT_OWNED:'+toolId));
assert.equal(toolCandidate([physicalTool],[physicalTool]).status,'ELIGIBLE',
 'only an exact bound physical Tool owned by the applicant satisfies the Job Profile');
const mutatedTool={...physicalTool,effects:{professionTool:false}};
assert.equal(toolCandidate([mutatedTool],[mutatedTool]).status,'UNKNOWN',
 'a physical Tool fingerprint conflict cannot satisfy the Job Profile');
// NPC discovery must use the same physical Tool evidence as player hiring.
const npcEmployer={id:'faction.v492-tool-employer',name:'岗位雇主',tier:1,
 assets:{currency:100000},jobOpenings:[opening]};
const npcCountry={id:'country.v492-tool-employer',factions:[npcEmployer],cities:[]};
const discoverNpc=(patch={})=>npcJobSearch.discoverNpcJobOpeningCandidates({
 character:actor,countries:[npcCountry],characters:[actor],
 professionJobProfileLibrary:toolProfiles,professionDefinitionLibrary:toolDefs,
 nowWorldHours:3,...patch,
});
assert.equal(discoverNpc().verdict,'UNKNOWN',
 'NPC job discovery cannot infer possession from a Tool definition alone');
assert.equal(discoverNpc({professionToolLibrary:toolLibrary,
 professionToolItemBindingState:toolBindingState,ownedItems:[],allItems:[physicalTool]}).verdict,'NO_MATCH',
 'a Tool owned by another Character cannot satisfy NPC candidate eligibility');
const npcOwnedTool=discoverNpc({professionToolLibrary:toolLibrary,
 professionToolItemBindingState:toolBindingState,ownedItems:[physicalTool],allItems:[physicalTool]});
assert.equal(npcOwnedTool.verdict,'ELIGIBLE',
 'NPC discovery accepts only the exact bound physical Tool in the applicant ownership snapshot');
assert.equal(npcOwnedTool.candidates[0].skillId,skill.id);
const search=readFileSync('domain/npcJobSearchRules.ts','utf8');
const searchSvc=readFileSync('services/npcJobSearchService.ts','utf8');
const appSvc=readFileSync('services/npcJobApplicationService.ts','utf8');
const hireSvc=readFileSync('services/professionalService.ts','utf8');
assert.match(search,/inspectProfessionJobProfileCandidateEligibilityV1/);assert.match(search,/unknownProfileCount/);
assert.match(searchSvc,/professionJobProfileLibrary: world\.professionJobProfileLibrary/);
assert.match(searchSvc,/professionToolLibrary: world\.professionToolLibrary/);
assert.match(searchSvc,/professionToolItemBindingState: world\.professionToolItemBindingState/);
assert.match(searchSvc,/ownedItems: \[\.\.\.ownerBag, \.\.\.ownerEquipment\]/);
assert.match(appSvc,/NPC_JOB_APPLICATION_JOB_PROFILE_UNKNOWN/);
assert.match(appSvc,/const latestDiscovery = discoverNpcJobOpenings\(input\.characterId\)/);
assert.match(appSvc,/NPC_JOB_APPLICATION_CANDIDATE_CHANGED_REDISCOVERY_REQUIRED/);
assert.doesNotMatch(appSvc,/inspectProfessionJobProfileCandidateEligibilityV1/);
assert.match(hireSvc,/PROFESSION_JOB_PROFILE_CANDIDATE_BLOCKED/);
assert.ok(hireSvc.includes('professionToolLibrary: world.professionToolLibrary'));
assert.ok(hireSvc.includes('professionToolItemBindingState: world.professionToolItemBindingState'));
assert.ok(hireSvc.includes('ownedItems: [...ownerBag, ...ownerEquipment]'));
assert.match(hireSvc,/const latestProfileEligibility\s*=\s*latestOpening\s*\?\s*assertProfessionJobProfileCandidateEligible\(latestEmployee,\s*latestOpening\)\s*:\s*undefined/);
assert.match(hireSvc,/professionJobProfileId:\s*latestProfileEligibility\.profileId/);
assert.match(hireSvc,/professionDefinitionVersion:\s*latestProfileEligibility\.professionDefinitionVersion/);
console.log('PRE-09/V492 bound Job Profile candidate gate and C-layer hire boundary — PASS');
