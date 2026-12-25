import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const catalog = require('../.test-build/domain/professionDefinitionCatalog.js');
const library = require('../.test-build/domain/professionDefinitionLibrary.js');
const {
  PROFESSION_DEFINITION_CATALOG_V1: seeds,
} = catalog;
const {
  createEmptyProfessionDefinitionLibraryStateV1: empty,
  validateProfessionDefinitionLibraryStateV1: validateState,
  resolveCurrentProfessionDefinitionCatalogV1: resolve,
  createProfessionDefinitionV1: create,
  createProfessionDefinitionsBulkV1: bulkCreate,
  updateProfessionDefinitionV1: update,
  duplicateProfessionDefinitionV1: duplicate,
  retireProfessionDefinitionV1: retire,
  getProfessionDefinitionReferencesV1: getReferences,
  filterProfessionDefinitionCatalogV1: filter,
} = library;

const seedState = empty();
assert.deepEqual(validateState(seedState), []);
assert.equal(resolve(seedState).length, seeds.length);
assert.equal(seedState.revision, 0);
assert.deepEqual(seedState.records, []);

const makeNew = (id, patch = {}, source = 'manual') => {
  const base = structuredClone(seeds.find(row => row.id === 'profession.life.legal-services'));
  return {
    ...base,
    ...patch,
    id,
    definitionVersion: 1,
    lifecycle: source === 'ai' ? 'proposed' : 'template',
    provenance: {
      sourceKind: source === 'ai' ? 'ai-proposal' : 'player-authored',
      sourceId: id,
      createdUnderCatalogVersion: 1,
    },
  };
};

const customA = makeNew('profession.custom.contracts');
const afterCreate = create(seedState, {
  definition: customA, source: 'manual', createdAtWorldHours: 24,
});
assert.equal(afterCreate.revision, 1);
assert.equal(afterCreate.records.length, 1);
assert.equal(afterCreate.records[0].changeKind, 'create');
assert.equal(resolve(afterCreate).length, seeds.length + 1);
assert.ok(resolve(afterCreate).some(row => row.id === customA.id));
assert.deepEqual(validateState(afterCreate), []);

assert.throws(() => create(afterCreate, {
  definition: customA, source: 'manual', createdAtWorldHours: 25,
}), /DEFINITION_ID_EXISTS/);
assert.throws(() => create(afterCreate, {
  definition: makeNew('profession.life.legal-services'), source:'manual', createdAtWorldHours:25,
}), /DEFINITION_ID_EXISTS/);
assert.throws(() => create(afterCreate, {
  definition: makeNew('profession.custom.ai.invalid',{},'ai'), source:'manual', createdAtWorldHours:25,
}), /PROVENANCE_MISMATCH/);

const aiProposal = makeNew('profession.custom.ai.contracts', {
  description:'提供合同审查、合规分析与争议预防服务。',
}, 'ai');
const afterAiCreate = create(afterCreate, {
  definition:aiProposal,source:'ai',createdAtWorldHours:26,
});
assert.equal(resolve(afterAiCreate).find(row=>row.id===aiProposal.id).lifecycle,'proposed');
assert.throws(() => create(afterCreate, {
  definition:{...aiProposal,lifecycle:'active'},source:'ai',createdAtWorldHours:26,
}), /AI_CREATE_MUST_BE_PROPOSED|CREATE_CANNOT_ACTIVATE/);

const currentSeed = resolve(afterCreate).find(row => row.id === 'profession.life.legal-services');
const aiUpdate = structuredClone(currentSeed);
aiUpdate.definitionVersion += 1;
aiUpdate.lifecycle = 'proposed';
aiUpdate.description = '更新后的法律咨询与合规分析服务。';
aiUpdate.provenance = {
  sourceKind:'ai-proposal',
  sourceId:'profession.life.legal-services',
  createdUnderCatalogVersion:1,
};
const afterUpdate = update({
  state:afterCreate,definitionId:currentSeed.id,expectedVersion:1,
  candidate:aiUpdate,source:'ai',updatedAtWorldHours:30,
});
assert.equal(afterUpdate.revision,2);
const history = afterUpdate.records.filter(row=>row.definition.id===currentSeed.id);
assert.deepEqual(history.map(row=>row.definition.definitionVersion),[1,2]);
assert.deepEqual(history.map(row=>row.changeKind),['baseline','update']);
assert.equal(resolve(afterUpdate).find(row=>row.id===currentSeed.id).description,aiUpdate.description);
assert.equal(resolve(afterUpdate).find(row=>row.id===currentSeed.id).definitionVersion,2);
assert.deepEqual(validateState(afterUpdate),[]);

assert.throws(() => update({
  state:afterUpdate,definitionId:currentSeed.id,expectedVersion:1,
  candidate:{...aiUpdate,definitionVersion:3},source:'ai',updatedAtWorldHours:31,
}),/VERSION_CONFLICT/);

const protectedSalary = structuredClone(aiUpdate);
protectedSalary.definitionVersion = 3;
protectedSalary.salaryPolicy = {kind:'fixed-range',currencyId:'world.credit',minimumAnnualSalary:1,referenceAnnualSalary:2,maximumAnnualSalary:3};
assert.throws(() => update({
  state:afterUpdate,definitionId:currentSeed.id,expectedVersion:2,
  candidate:protectedSalary,source:'ai',updatedAtWorldHours:32,
}),/AI_PROPOSAL_REJECTED/);

const manualSalaryEdit = structuredClone(resolve(afterUpdate).find(row=>row.id===currentSeed.id));
manualSalaryEdit.definitionVersion = 3;
manualSalaryEdit.salaryPolicy = {kind:'fixed-range',currencyId:'world.credit',minimumAnnualSalary:100,referenceAnnualSalary:200,maximumAnnualSalary:300};
manualSalaryEdit.lockedFields = ['careerTrack','careerTierCap','careerGrades','femaleOnly','templateClass','entryRequirements','qualificationIds','uniquenessPolicy','privateServicePolicy','salaryPolicy'];
manualSalaryEdit.provenance = {...manualSalaryEdit.provenance,sourceKind:'player-authored'};
const afterManualUpdate = update({
  state:afterUpdate,definitionId:currentSeed.id,expectedVersion:2,
  candidate:manualSalaryEdit,source:'manual',updatedAtWorldHours:36,
});
assert.equal(resolve(afterManualUpdate).find(row=>row.id===currentSeed.id).salaryPolicy.kind,'fixed-range');

assert.throws(() => update({
  state:afterUpdate,definitionId:currentSeed.id,expectedVersion:2,
  candidate:{...manualSalaryEdit,id:'profession.changed',definitionVersion:3},
  source:'manual',updatedAtWorldHours:36,
}),/IDENTITY_OR_VERSION_INVALID/);
assert.throws(() => update({
  state:afterUpdate,definitionId:currentSeed.id,expectedVersion:2,
  candidate:{...aiUpdate,definitionVersion:3,lifecycle:'active'},
  source:'ai',updatedAtWorldHours:36,
}),/ACTIVATION_REQUIRES_EVIDENCE_GATE|AI_PROPOSAL_REJECTED/);

const newSeedState = empty();
const copied = duplicate({
  state:newSeedState,
  sourceDefinitionId:'profession.life.female-personal-assistant',
  newDefinitionId:'profession.custom.female-office-assistant',
  newDisplayName:'女性行政协调助理',
  createdAtWorldHours:40,
});
const copiedDefinition = resolve(copied).find(row=>row.id==='profession.custom.female-office-assistant');
assert.ok(copiedDefinition);
assert.equal(copiedDefinition.definitionVersion,1);
assert.equal(copiedDefinition.femaleOnly,true);
assert.equal(copiedDefinition.entryRequirements.genderEligibility,'female-only');
assert.equal(copiedDefinition.uniquenessPolicy.scope,'repeatable');
assert.equal(copiedDefinition.skillTree.nodes[0].nodeId,'profession.custom.female-office-assistant.skill.1');
assert.ok(validateState(copied).length===0);

const sourceForRefs = structuredClone(copiedDefinition);
sourceForRefs.definitionVersion += 1;
sourceForRefs.entryRequirements.prerequisiteProfessionDefinitionIds = ['profession.life.legal-services'];
sourceForRefs.careerTransitions = [{
  targetProfessionDefinitionId:'profession.life.legal-services',
  requiredSkillNodeIds:[],
  requiredQualificationIds:[],
}];
const referencedState = update({
  state:copied,definitionId:copiedDefinition.id,expectedVersion:1,
  candidate:sourceForRefs,source:'manual',updatedAtWorldHours:42,
});
const references = getReferences(referencedState,'profession.life.legal-services');
assert.equal(references.length,2);
assert.deepEqual(references.map(row=>row.referenceKind).sort(),['career-transition','entry-prerequisite']);

const filteredFemale = filter(referencedState,{femaleOnly:true,includeRetired:true});
assert.ok(filteredFemale.some(row=>row.id==='profession.life.female-personal-assistant'));
assert.ok(filteredFemale.some(row=>row.id==='profession.custom.female-office-assistant'));
assert.ok(!filter(referencedState,{femaleOnly:false}).some(row=>row.femaleOnly));

const bulkInput = Array.from({length:12},(_,i)=>makeNew(
  'profession.custom.batch.'+(i+1),
  {displayName:'通用职业模板 '+(i+1)},
));
const afterBulk = bulkCreate(seedState,{
  definitions:bulkInput,source:'manual',createdAtWorldHours:50,
});
assert.equal(afterBulk.revision,1);
assert.equal(afterBulk.records.length,12);
assert.equal(resolve(afterBulk).length,seeds.length+12);
assert.deepEqual(validateState(afterBulk),[]);
assert.throws(()=>bulkCreate(seedState,{
  definitions:[bulkInput[0],bulkInput[0]],source:'manual',createdAtWorldHours:50,
}),/BULK_DUPLICATE_ID/);
assert.throws(()=>bulkCreate(seedState,{
  definitions:[],source:'manual',createdAtWorldHours:50,
}),/BULK_SIZE_INVALID/);
assert.throws(()=>bulkCreate(seedState,{
  definitions:Array.from({length:101},(_,i)=>makeNew('profession.custom.overflow.'+i)),
  source:'manual',createdAtWorldHours:50,
}),/BULK_SIZE_INVALID/);

const beforeRetire = create(seedState,{definition:makeNew('profession.custom.retire-me'),source:'manual',createdAtWorldHours:60});
const retired = retire({
  state:beforeRetire,definitionId:'profession.custom.retire-me',expectedVersion:1,retiredAtWorldHours:65,
});
assert.equal(resolve(retired).some(row=>row.id==='profession.custom.retire-me'),false);
assert.equal(resolve(retired,{includeRetired:true}).find(row=>row.id==='profession.custom.retire-me').lifecycle,'retired');
assert.deepEqual(validateState(retired),[]);
assert.throws(()=>retire({
  state:retired,definitionId:'profession.custom.retire-me',expectedVersion:2,retiredAtWorldHours:66,
}),/ALREADY_RETIRED/);

const badHistory = structuredClone(afterUpdate);
badHistory.records = badHistory.records.filter(row=>row.definition.definitionVersion!==1);
assert.ok(validateState(badHistory).some(row=>row.includes('HISTORY_MUST_START_AT_V1')));
const badRevision = {...afterCreate,revision:-1};
assert.ok(validateState(badRevision).includes('PROFESSION_LIBRARY:REVISION'));

const invalidCurrentCatalog = {
  schemaVersion:1,revision:1,records:[{
    schemaVersion:1,recordId:'profession.custom.invalid@1',changeKind:'create',
    createdAtWorldHours:0,definition:{...customA,id:'profession.custom.invalid',displayName:'动物训练职业'},
  }],
};
assert.ok(validateState(invalidCurrentCatalog).some(row=>row.includes('GLOBAL_CONTENT_POLICY')));

console.log('V468 append-only profession catalog history, immutable versions, manual/AI gates, bulk templates, references and retirement — PASS');
