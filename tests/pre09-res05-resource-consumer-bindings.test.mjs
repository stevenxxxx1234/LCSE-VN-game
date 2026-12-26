import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Module from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url),originalLoad=Module._load;
Module._load=function(request,parent,isMain){
 if(request==='./saveBundlePreflight')return{preflightAndMigrateSaveOwnership:data=>data};
 if(request==='./lcse/persistence')return{normalizeLcseRuntimeSnapshot:value=>value,validateLcseRuntimeSnapshot:()=>({valid:true})};
 if(request==='../../domain/worldTickRuntime'||request==='./worldTickRuntime')return{validateWorldTickRuntimeState:()=>({valid:true})};
 return originalLoad.call(this,request,parent,isMain);
};
try{
 const binding=require('../.test-build/domain/professionJobProfileReferenceBindings.js');
 const save=require('../.test-build/domain/saveBundleContract.js');
 const p=require('../.test-build/domain/professionDefinitionLibrary.js');
 const q=require('../.test-build/domain/professionQualificationLibrary.js');
 const c=require('../.test-build/domain/professionCourseCatalog.js');
 const f=require('../.test-build/domain/professionFacilityCatalog.js');
 const j=require('../.test-build/domain/professionJobProfileLibrary.js');
 const defs=require('../.test-build/domain/professionDefinitionCatalog.js').PROFESSION_DEFINITION_CATALOG_V1;
 const seed=defs.find(x=>x.id==='profession.life.legal-services'),otherSeed=defs.find(x=>x.id==='profession.life.educator');
 assert.ok(seed&&otherSeed);
 const pid='profession.custom.v488',jid='job-profile.life.v488',qid='qualification.life.v488',cid='course.life.v488',fid='facility.life.v488';
 const pdef={...seed,id:pid,definitionVersion:1,jobProfileIds:[jid],qualificationIds:[qid],courseIds:[cid],
  bookIds:['book.life.v488'],toolIds:['tool.life.v488'],facilityIds:[fid],
  provenance:{sourceKind:'player-authored',sourceId:pid,createdUnderCatalogVersion:1}};
 const ps=p.createProfessionDefinitionV1(p.createEmptyProfessionDefinitionLibraryStateV1(),{definition:pdef,source:'manual',createdAtWorldHours:1});
 const jd={schemaVersion:1,definitionVersion:1,id:jid,displayName:'岗位标准',description:'职业岗位能力标准。',lifecycle:'draft',
  professionDefinitionId:pid,professionDefinitionVersion:1,careerTrack:'life',minimumCareerGrade:1,skillRequirements:[],
  requiredQualificationIds:[qid],requiredCourseIds:[cid],requiredBookIds:['book.life.v488'],requiredToolIds:['tool.life.v488'],
  requiredFacilityIds:[fid],responsibilities:['完成专业职责'],tags:['岗位'],
  lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','minimumCareerGrade','skillRequirements',
   'requiredQualificationIds','requiredCourseIds','requiredBookIds','requiredToolIds','requiredFacilityIds'],
  provenance:{sourceKind:'player-authored',sourceId:jid,catalogVersion:1}};
 const js=j.createProfessionJobProfileDefinitionV1(j.createEmptyProfessionJobProfileLibraryStateV1(),ps,{definition:jd,source:'manual',createdAtWorldHours:2});
 const base={professionDefinitionLibrary:ps,professionJobProfileLibrary:js,
  professionQualificationLibrary:q.createEmptyProfessionQualificationLibraryStateV1(),
  professionCourseLibrary:c.createEmptyProfessionCourseLibraryStateV1(),
  professionFacilityLibrary:f.createEmptyProfessionFacilityLibraryStateV1()};
 const books=require('../.test-build/domain/professionBookCatalog.js');
 const tools=require('../.test-build/domain/professionToolCatalog.js');
 const bookId='book.life.v488',toolId='tool.life.v488';
 const common={schemaVersion:1,definitionVersion:1,displayName:'专业资源',description:'职业资源定义。',
  lifecycle:'draft',professionDefinitionId:pid,professionDefinitionVersion:1,careerTrack:'life',
  minimumCareerGrade:1,supportedSkillNodeIds:[],requiredQualificationIds:[],requiredCourseIds:[],tags:[],lockedFields:[]};
 const bookDef={...common,id:bookId,bookKind:'reference-work',contentSections:[{sectionId:'section.one',title:'案例',summary:'案例分析'}],
  learningObjectives:['学习案例'],readingWorldHours:4,provenance:{sourceKind:'player-authored',sourceId:bookId,catalogVersion:1}};
 const toolDef={...common,id:toolId,toolKind:'instrument',operatingModes:['manual'],capabilities:['检索'],useCases:['检索资料'],
  safetyConstraints:['授权使用'],provenance:{sourceKind:'player-authored',sourceId:toolId,catalogVersion:1}};
 const bs=books.createProfessionBookDefinitionsBulkV1(books.createEmptyProfessionBookLibraryStateV1(),ps,{definitions:[bookDef],source:'manual',createdAtWorldHours:2});
 const ts=tools.createProfessionToolDefinitionsBulkV1(tools.createEmptyProfessionToolLibraryStateV1(),ps,{definitions:[toolDef],source:'manual',createdAtWorldHours:2});
 const resolved={...base,professionBookLibrary:bs,professionToolLibrary:ts};
 const resolvedLinks=binding.inspectProfessionJobProfileReferencesV1(resolved);
 for(const kind of ['book','tool'])assert.equal(resolvedLinks.find(x=>x.targetKind===kind).resolution,'RESOLVED');
 const retiredBook=books.retireProfessionBookDefinitionV1({state:bs,professions:ps,definitionId:bookId,expectedVersion:1,retiredAtWorldHours:3});
 assert.ok(binding.validateProfessionJobProfileReferencesV1({...resolved,professionBookLibrary:retiredBook}).some(x=>x.includes('TARGET_DEFINITION_RETIRED')));
 const courseDef={schemaVersion:1,definitionVersion:1,id:cid,displayName:'专业课程',description:'职业课程定义。',
  lifecycle:'draft',professionDefinitionId:pid,professionDefinitionVersion:1,careerTrack:'life',courseKind:'foundation',
  minimumCareerGrade:1,skillNodeIds:[pdef.skillTree.nodes[0].nodeId],requiredQualificationIds:[],prerequisiteCourseIds:[],
  requiredBookIds:[bookId],requiredToolIds:[toolId],requiredFacilityIds:[],durationWorldHours:40,enrollmentCapacity:20,
  minimumInstructorCount:1,deliveryModes:['classroom'],assessmentPolicy:{required:true,allowedAssessmentKinds:['written-exam'],minimumScore:70,minimumReviewerCount:1},
  learningObjectives:['理解专业知识'],tags:[],lockedFields:[],provenance:{sourceKind:'player-authored',sourceId:cid,catalogVersion:1}};
 const facilityDef={schemaVersion:1,definitionVersion:1,id:fid,displayName:'教学设施',description:'职业教学设施蓝图。',
  lifecycle:'draft',professionDefinitionId:pid,professionDefinitionVersion:1,careerTrack:'life',facilityKind:'classroom',
  supportedSkillNodeIds:[],supportedCourseIds:[],requiredQualificationIds:[],requiredBookIds:[bookId],requiredToolIds:[toolId],
  learnerCapacity:20,instructorCapacity:1,staffCapacity:1,maximumConcurrentCourses:1,operatingWorldHoursPerCycle:40,
  deliveryModes:['classroom'],accessPolicy:'enrollment',serviceCapabilities:['教学'],tags:[],lockedFields:[],
  provenance:{sourceKind:'player-authored',sourceId:fid,catalogVersion:1}};
 const cs=c.createProfessionCourseDefinitionV1(base.professionCourseLibrary,ps,{definition:courseDef,source:'manual',createdAtWorldHours:2});
 const fs=f.createProfessionFacilityDefinitionV1(base.professionFacilityLibrary,ps,{definition:facilityDef,source:'manual',createdAtWorldHours:2});
 const consumerState={...resolved,professionCourseLibrary:cs,professionFacilityLibrary:fs};
 const consumerLinks=binding.inspectProfessionJobProfileReferencesV1(consumerState);
 for(const source of ['course','facility'])for(const kind of ['book','tool']){
  assert.equal(consumerLinks.find(x=>x.sourceKind===source&&x.targetKind===kind).resolution,'RESOLVED');
 }
 assert.ok(binding.validateProfessionJobProfileReferencesV1({...consumerState,professionBookLibrary:retiredBook}).some(x=>x.includes('TARGET_DEFINITION_RETIRED')));
 const links=binding.inspectProfessionJobProfileReferencesV1(base);
 const find=(kind,id)=>links.find(x=>x.targetKind===kind&&x.targetId===id);
 assert.equal(find('job-profile',jid).resolution,'RESOLVED');
 for(const [kind,id] of [['qualification',qid],['course',cid],['facility',fid],['book','book.life.v488'],['tool','tool.life.v488']])
  assert.equal(find(kind,id).resolution,'UNKNOWN',kind+' absent target is UNKNOWN');
 assert.deepEqual(binding.validateProfessionJobProfileReferencesV1(base),[]);
 const p2=p.updateProfessionDefinitionV1({state:ps,definitionId:pid,expectedVersion:1,
  candidate:{...pdef,definitionVersion:2,description:'新版本职业定义。'},source:'manual',updatedAtWorldHours:3});
 const stale=binding.inspectProfessionJobProfileReferencesV1({...base,professionDefinitionLibrary:p2});
 assert.equal(stale.find(x=>x.targetKind==='job-profile'&&x.targetId===jid).resolution,'UNKNOWN');
 assert.deepEqual(binding.validateProfessionJobProfileReferencesV1({...base,professionDefinitionLibrary:p2}),[]);
 const otherId='profession.custom.v488-other';
 const otherDef={...otherSeed,id:otherId,definitionVersion:1,jobProfileIds:[jid],
  provenance:{sourceKind:'player-authored',sourceId:otherId,createdUnderCatalogVersion:1}};
 const other=p.createProfessionDefinitionV1(p.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition:otherDef,source:'manual',createdAtWorldHours:4});
 const combined={schemaVersion:1,revision:2,records:[...ps.records,...other.records]};
 assert.ok(binding.validateProfessionJobProfileReferencesV1({...base,professionDefinitionLibrary:combined})
  .some(x=>x.includes('TARGET_OWNED_BY_DIFFERENT_PROFESSION')));
 const retired=j.retireProfessionJobProfileDefinitionV1({state:js,professions:ps,profileId:jid,expectedVersion:1,retiredAtWorldHours:5});
 assert.ok(binding.validateProfessionJobProfileReferencesV1({...base,professionJobProfileLibrary:retired})
  .some(x=>x.includes('TARGET_DEFINITION_RETIRED')));
 const world=extra=>JSON.stringify({state:{worldEvents:[],countries:[],cultivationSystemMap:{},...extra},version:0});
 const bundle=extra=>save.createSaveBundle({data:{
  visualNovelWorldState_v2:world({...base,...extra}),
  visualNovelGameState_v9:JSON.stringify({state:{storyHistory:[],gameTimeInHours:5,worldVersion:1},version:1})
 },gameSchemaVersion:save.CURRENT_GAME_SCHEMA_VERSION,createdAt:'2026-12-26T00:00:00.000Z'});
 const valid=save.validateSaveBundle(bundle({}));
 assert.equal(valid.ok,true,valid.error||'Unknown required resources remain saveable');
 assert.throws(()=>bundle({professionJobProfileLibrary:retired}),/职业岗位标准引用冲突/);
 const roundtrip=save.validateSaveBundle(bundle({professionBookLibrary:bs,professionToolLibrary:ts}));
 assert.equal(roundtrip.ok,true,roundtrip.error);
 assert.throws(()=>bundle({professionBookLibrary:retiredBook,professionToolLibrary:ts}),/职业岗位标准引用冲突/);
 const store=readFileSync(new URL('../stores/useWorldStore.ts',import.meta.url),'utf8');
 for(const helper of ['commitProfessionQualificationLibraryMutation','commitProfessionCourseLibraryMutation',
  'commitProfessionFacilityLibraryMutation','commitProfessionJobProfileLibraryMutation']){
  const start=store.indexOf('function '+helper+'('),end=store.indexOf('\n}\n',start);
  assert.ok(start>=0&&end>start,helper);
  const body=store.slice(start,end);
  assert.ok(body.includes("'PREVIEW'")&&body.includes("'COMMIT'")&&body.includes("'READBACK'"),helper);
 }
 const normalizedStore = store.replace(/\s+/g, ' ');
  assert.ok(normalizedStore.includes("assertProfessionJobProfileReferences(get, { professionDefinitionLibrary: preview }, 'PREVIEW')"),
    'Profession Definition preview must validate the Job Profile cross-catalog references');
  assert.ok(store.includes('PROFESSION_LIBRARY_JOB_PROFILE_REVISION_CONFLICT'));
 console.log('PRE-09 RES-05 course/facility book/tool references — PASS');
}finally{Module._load=originalLoad;}
