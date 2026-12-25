import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const catalog = require('../.test-build/domain/professionDefinitionCatalog.js');
const rules = require('../.test-build/domain/professionQualificationRules.js');
const library = require('../.test-build/domain/professionQualificationLibrary.js');
const {
  getProfessionDefinitionByIdV1,
} = catalog;
const {
  createEmptyProfessionQualificationLibraryStateV1: empty,
  validateProfessionQualificationLibraryStateV1: validateState,
  resolveCurrentProfessionQualificationCatalogV1: resolve,
  createProfessionQualificationDefinitionV1: create,
  createProfessionQualificationDefinitionsBulkV1: bulkCreate,
  updateProfessionQualificationDefinitionV1: update,
  duplicateProfessionQualificationDefinitionV1: duplicate,
  retireProfessionQualificationDefinitionV1: retire,
  getProfessionQualificationReferencesV1: getReferences,
  filterProfessionQualificationCatalogV1: filter,
} = library;

const baseProfession = getProfessionDefinitionByIdV1('profession.life.legal-services');
assert.ok(baseProfession);
const qualificationId = 'qualification.life.legal-services.license';
const courseId = 'course.life.legal-services.foundation';
const bookId = 'book.life.legal-services.practice';
const profession = {
  ...baseProfession,
  qualificationIds:[qualificationId],
  courseIds:[courseId],
  bookIds:[bookId],
};
const state = empty();
assert.deepEqual(validateState(state,[profession]),[]);
assert.equal(state.revision,0);
assert.equal(resolve(state,[profession]).length,0);

const makeQualification = (id, patch={}) => ({
  schemaVersion:1,
  definitionVersion:1,
  id,
  displayName:'法律服务专业资格',
  description:'证明持有人完成基础课程、专业实务研修和能力考核，具备相应专业服务知识。',
  lifecycle:'draft',
  professionDefinitionId:profession.id,
  kind:'professional-license',
  minimumCareerTier:1,
  skillRequirements:[{
    skillCategory:'life_profession',
    skillSubCategory:'法律服务',
    minimumSkillTier:5,
    skillNodeId:profession.skillTree.nodes[0].nodeId,
  }],
  prerequisiteQualificationIds:[],
  requiredCourseIds:[courseId],
  requiredBookIds:[bookId],
  minimumPracticeHours:120,
  assessmentPolicy:{
    allowedAssessmentKinds:['written-exam','portfolio-review'],
    minimumScore:80,
    minimumReviewerCount:2,
  },
  issuerPolicy:{
    allowedIssuerKinds:['school','government'],
    authorizedIssuerIds:['school.legal.accredited'],
    requiresAccreditedIssuer:true,
  },
  validityPolicy:{kind:'duration',durationWorldHours:8760},
  renewalPolicy:{allowed:true,minimumAssessmentScore:85,requiredCourseIds:[courseId]},
  provenance:{
    sourceKind:'player-authored',
    sourceId:id,
    createdUnderSchemaVersion:1,
  },
  ...patch,
});
const first=makeQualification(qualificationId);
const afterCreate=create(state,[profession],{
  definition:first,source:'manual',createdAtWorldHours:100,
});
assert.equal(afterCreate.revision,1);
assert.equal(afterCreate.records.length,1);
assert.equal(afterCreate.records[0].recordId,qualificationId+'@1');
assert.equal(resolve(afterCreate,[profession])[0].id,qualificationId);
assert.deepEqual(validateState(afterCreate,[profession]),[]);

assert.throws(()=>create(afterCreate,[profession],{
  definition:first,source:'manual',createdAtWorldHours:101,
}),/DEFINITION_ID_EXISTS/);
assert.throws(()=>create(state,[],{
  definition:first,source:'manual',createdAtWorldHours:101,
}),/PROFESSION_NOT_FOUND/);
assert.throws(()=>create(state,[profession],{
  definition:{...first,lifecycle:'active'},source:'manual',createdAtWorldHours:101,
}),/CREATE_CANNOT_ACTIVATE/);

const aiDraft=makeQualification('qualification.ai.legal-proposal',{
  lifecycle:'proposed',
  provenance:{sourceKind:'ai-proposal',sourceId:'qualification.ai.legal-proposal',createdUnderSchemaVersion:1},
});
const professionWithAI={...profession,qualificationIds:[...profession.qualificationIds,aiDraft.id]};
const afterAiDraft=create(afterCreate,[professionWithAI],{
  definition:aiDraft,source:'ai',createdAtWorldHours:110,
});
assert.equal(resolve(afterAiDraft,[professionWithAI]).find(row=>row.id===aiDraft.id).lifecycle,'proposed');

const current=resolve(afterAiDraft,[professionWithAI]).find(row=>row.id===qualificationId);
const next={...current,definitionVersion:2,displayName:'高级法律服务专业资格'};
const afterUpdate=update({
  state:afterAiDraft,professions:[professionWithAI],qualificationId,expectedVersion:1,
  candidate:next,source:'manual',updatedAtWorldHours:120,
});
assert.equal(afterUpdate.revision,3);
const history=afterUpdate.records.filter(row=>row.definition.id===qualificationId);
assert.deepEqual(history.map(row=>row.definition.definitionVersion),[1,2]);
assert.deepEqual(history.map(row=>row.changeKind),['create','update']);
assert.deepEqual(validateState(afterUpdate,[professionWithAI]),[]);
assert.throws(()=>update({
  state:afterUpdate,professions:[professionWithAI],qualificationId,expectedVersion:1,
  candidate:{...next,definitionVersion:3},source:'manual',updatedAtWorldHours:121,
}),/VERSION_CONFLICT/);
assert.throws(()=>update({
  state:afterUpdate,professions:[professionWithAI],qualificationId,expectedVersion:2,
  candidate:{...next,definitionVersion:3,lifecycle:'active'},source:'manual',updatedAtWorldHours:122,
}),/ACTIVATION_REQUIRES_EVIDENCE_GATE/);
assert.throws(()=>update({
  state:afterUpdate,professions:[professionWithAI],qualificationId,expectedVersion:2,
  candidate:{...next,definitionVersion:3},source:'ai',updatedAtWorldHours:123,
}),/AI_UPDATE_NOT_SUPPORTED/);

const duplicateId='qualification.life.legal-services.advanced';
const professionWithDuplicate={...professionWithAI,qualificationIds:[...professionWithAI.qualificationIds,duplicateId]};
const afterDuplicate=duplicate({
  state:afterUpdate,professions:[professionWithDuplicate],sourceQualificationId:qualificationId,
  newQualificationId:duplicateId,newDisplayName:'高级法律服务执业资格',createdAtWorldHours:130,
});
assert.ok(resolve(afterDuplicate,[professionWithDuplicate]).some(row=>row.id===duplicateId));
assert.equal(resolve(afterDuplicate,[professionWithDuplicate]).find(row=>row.id===duplicateId).lifecycle,'draft');
assert.deepEqual(validateState(afterDuplicate,[professionWithDuplicate]),[]);

const prerequisiteId='qualification.life.legal-services.specialization';
const professionWithThree={...professionWithDuplicate,qualificationIds:[...professionWithDuplicate.qualificationIds,prerequisiteId]};
const specialization=makeQualification(prerequisiteId,{
  displayName:'法律争议解决专精资格',
  kind:'specialization',
  prerequisiteQualificationIds:[qualificationId],
});
const afterPrerequisite=bulkCreate(afterDuplicate,[professionWithThree],{
  definitions:[specialization],source:'manual',createdAtWorldHours:140,
});
assert.equal(afterPrerequisite.revision,5);
assert.deepEqual(validateState(afterPrerequisite,[professionWithThree]),[]);
assert.equal(getReferences(afterPrerequisite,[professionWithThree],qualificationId).length,1);

const batchIds=[
  'qualification.life.legal-services.compliance',
  'qualification.life.legal-services.research',
  'qualification.life.legal-services.audit',
];
const professionWithBatch={...professionWithThree,qualificationIds:[...professionWithThree.qualificationIds,...batchIds]};
const batch=bulkCreate(afterPrerequisite,[professionWithBatch],{
  definitions:batchIds.map((id,index)=>makeQualification(id,{
    displayName:'法律专业拓展资格'+index,
    ...(index===2 ? {prerequisiteQualificationIds:[qualificationId]} : {}),
  })),
  source:'manual',createdAtWorldHours:150,
});
assert.equal(batch.revision,6);
assert.equal(batch.records.length,8,
  'the atomic batch appends three independent immutable qualification-definition snapshots');
assert.deepEqual(validateState(batch,[professionWithBatch]),[]);
assert.equal(getReferences(batch,[professionWithBatch],qualificationId).length,2,
  'two distinct qualification definitions may reference the same prerequisite');
const overflowId='qualification.life.legal-services.overflow';
const professionWithOverflow={...professionWithBatch,qualificationIds:[...professionWithBatch.qualificationIds,overflowId]};
assert.throws(()=>bulkCreate(batch,[professionWithOverflow],{
  definitions:[makeQualification(overflowId),makeQualification(overflowId)],
  source:'manual',createdAtWorldHours:151,
}),/BULK_DUPLICATE_ID/);
assert.throws(()=>bulkCreate(batch,[professionWithBatch],{
  definitions:[],source:'manual',createdAtWorldHours:151,
}),/BULK_SIZE_INVALID/);

const filtered=filter(batch,[professionWithBatch],{kind:'professional-license'});
assert.ok(filtered.some(row=>row.id===qualificationId));
assert.ok(!filter(batch,[professionWithBatch],{lifecycle:'retired'}).length);

const retired=retire({
  state:batch,professions:[professionWithBatch],qualificationId,expectedVersion:2,retiredAtWorldHours:160,
});
assert.equal(resolve(retired,[professionWithBatch]).some(row=>row.id===qualificationId),false);
assert.equal(resolve(retired,[professionWithBatch],{includeRetired:true}).find(row=>row.id===qualificationId).lifecycle,'retired');
assert.deepEqual(validateState(retired,[professionWithBatch]),[]);

const brokenHistory=structuredClone(afterUpdate);
brokenHistory.records=brokenHistory.records.filter(row=>row.definition.definitionVersion!==1);
assert.ok(validateState(brokenHistory,[profession]).some(error=>error.includes('HISTORY_MUST_START_AT_V1')));
const wrongLink=structuredClone(first);
wrongLink.id='qualification.life.legal-services.unlinked';
wrongLink.provenance.sourceId=wrongLink.id;
assert.throws(()=>create(state,[profession],{
  definition:wrongLink,source:'manual',createdAtWorldHours:170,
}),/NOT_LINKED_FROM_PROFESSION/);

const source=readFileSync(new URL('../domain/professionQualificationLibrary.ts',import.meta.url),'utf8');
assert.ok(source.includes('appendRecords'));
assert.ok(source.includes('expectedVersion'));
assert.ok(source.includes('ACTIVATION_REQUIRES_EVIDENCE_GATE'));
assert.ok(source.includes('validateProfessionQualificationCatalogV1'));
console.log('V476 append-only profession qualification definition library, version history, lifecycle gates, reference integrity and bulk operations — PASS');
