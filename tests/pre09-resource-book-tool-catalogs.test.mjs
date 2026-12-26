import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const defs=require('../.test-build/domain/professionDefinitionCatalog.js');
const profession=require('../.test-build/domain/professionDefinitionLibrary.js');
const book=require('../.test-build/domain/professionBookCatalog.js');
const tool=require('../.test-build/domain/professionToolCatalog.js');
const seed=defs.PROFESSION_DEFINITION_CATALOG_V1.find(x=>x.id==='profession.life.legal-services');
assert.ok(seed,'canonical profession seed');
const pid='profession.custom.resource-catalog',bookId='profession-book.legal-reference';
const aiBookId='profession-book.ai-reference',toolId='profession-tool.legal-instrument';
const toolCopyId='profession-tool.legal-instrument-copy',qualificationId='qualification.resource-catalog';
const pdef={...seed,id:pid,definitionVersion:1,qualificationIds:[qualificationId],bookIds:[bookId,aiBookId],toolIds:[toolId,toolCopyId],
 provenance:{sourceKind:'player-authored',sourceId:pid,createdUnderCatalogVersion:1}};
const ps=profession.createProfessionDefinitionV1(profession.createEmptyProfessionDefinitionLibraryStateV1(),
 {definition:pdef,source:'manual',createdAtWorldHours:1});
const nodeId=pdef.skillTree.nodes[0]?.nodeId;assert.ok(nodeId,'profession skill node');
const base={
 schemaVersion:1,definitionVersion:1,displayName:'专业定义',description:'可审计的专业资源定义。',
 lifecycle:'draft',professionDefinitionId:pid,professionDefinitionVersion:1,careerTrack:'life',
 minimumCareerGrade:1,supportedSkillNodeIds:[nodeId],requiredQualificationIds:[qualificationId],
 requiredCourseIds:[],tags:['专业'],provenance:{sourceKind:'player-authored',sourceId:bookId,catalogVersion:1},
};
const bookDef={...base,id:bookId,lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack',
 'bookKind','minimumCareerGrade','supportedSkillNodeIds','requiredQualificationIds','requiredCourseIds'],
 bookKind:'reference-work',contentSections:[{sectionId:'section.case.review',title:'案例分析',summary:'分析专业案例。'}],
 learningObjectives:['理解专业原则','完成案例分析'],readingWorldHours:24};
let bs=book.createEmptyProfessionBookLibraryStateV1();
bs=book.createProfessionBookDefinitionsBulkV1(bs,ps,{definitions:[bookDef],source:'manual',createdAtWorldHours:2});
assert.deepEqual(book.validateProfessionBookLibraryStateV1(bs,ps),[]);
assert.equal(book.resolveCurrentProfessionBookCatalogV1(bs,ps).length,1);
assert.throws(()=>book.createProfessionBookDefinitionsBulkV1(book.createEmptyProfessionBookLibraryStateV1(),ps,{
 definitions:[{...bookDef,displayName:'厨师烹饪手册'}],source:'manual',createdAtWorldHours:2,
}),/PROHIBITED_OCCUPATION_CONTENT|GLOBAL_CONTENT_POLICY|PROFESSION_DEFINITION_TEXT|FORBIDDEN|DOMAIN_TERM/i);
bs=book.updateProfessionBookDefinitionV1({state:bs,professions:ps,definitionId:bookId,expectedVersion:1,
 candidate:{...bookDef,definitionVersion:2,description:'补充专业案例与规范索引。'},source:'manual',updatedAtWorldHours:3});
const aiBook={...bookDef,id:aiBookId,lifecycle:'proposed',
 provenance:{sourceKind:'ai-proposal',sourceId:aiBookId,catalogVersion:1}};
bs=book.createProfessionBookDefinitionsBulkV1(bs,ps,{definitions:[aiBook],source:'ai',createdAtWorldHours:4});
assert.throws(()=>book.updateProfessionBookDefinitionV1({state:bs,professions:ps,definitionId:aiBook.id,expectedVersion:1,
 candidate:{...aiBook,definitionVersion:2,requiredQualificationIds:[]},source:'ai',updatedAtWorldHours:5}),/AI_LOCKED_FIELD_CHANGED/);
bs=book.activateProfessionBookDefinitionV1({state:bs,professions:ps,definitionId:bookId,expectedVersion:2,activatedAtWorldHours:6});
assert.equal(book.resolveCurrentProfessionBookCatalogV1(bs,ps).find(x=>x.id===bookId).lifecycle,'active');
bs=book.retireProfessionBookDefinitionV1({state:bs,professions:ps,definitionId:bookId,expectedVersion:3,retiredAtWorldHours:7});
assert.equal(book.resolveCurrentProfessionBookCatalogV1(bs,ps).some(x=>x.id===bookId),false);
assert.equal(book.resolveCurrentProfessionBookCatalogV1(bs,ps,{includeRetired:true}).find(x=>x.id===bookId).lifecycle,'retired');
assert.deepEqual(book.validateProfessionBookLibraryStateV1(bs,ps),[]);

const toolDef={...base,id:toolId,displayName:'专业资料检索仪',
 provenance:{sourceKind:'player-authored',sourceId:toolId,catalogVersion:1},
 lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','toolKind','minimumCareerGrade',
 'supportedSkillNodeIds','requiredQualificationIds','requiredCourseIds'],
 toolKind:'instrument',operatingModes:['manual','assisted'],capabilities:['资料检索','内容比对'],
 useCases:['检索专业案例','核对资料来源'],safetyConstraints:['遵循授权访问范围']};
let ts=tool.createEmptyProfessionToolLibraryStateV1();
ts=tool.createProfessionToolDefinitionsBulkV1(ts,ps,{definitions:[toolDef],source:'manual',createdAtWorldHours:8});
assert.deepEqual(tool.validateProfessionToolLibraryStateV1(ts,ps),[]);
const copy={...toolDef,id:toolCopyId,
 provenance:{sourceKind:'player-authored',sourceId:toolCopyId,catalogVersion:1}};
ts=tool.duplicateProfessionToolDefinitionV1({state:ts,professions:ps,sourceDefinitionId:toolId,
 candidate:copy,source:'manual',createdAtWorldHours:9});
assert.equal(tool.resolveCurrentProfessionToolCatalogV1(ts,ps).length,2);
ts=tool.retireProfessionToolDefinitionV1({state:ts,professions:ps,definitionId:toolId,expectedVersion:1,retiredAtWorldHours:10});
assert.equal(tool.resolveCurrentProfessionToolCatalogV1(ts,ps).length,1);
assert.deepEqual(tool.validateProfessionToolLibraryStateV1(ts,ps),[]);
const forged={...ts,records:[...ts.records,{...ts.records[0],recordId:'forged',definition:{...ts.records[0].definition,definitionVersion:4}}]};
assert.ok(tool.validateProfessionToolLibraryStateV1(forged,ps).some(x=>x.includes('HISTORY_VERSION_GAP')));
console.log('PRE-09 RES-01 Book/Tool metadata catalogs: exact profession pins, atomic CRUD, AI locks, content policy, history and retirement — PASS');
