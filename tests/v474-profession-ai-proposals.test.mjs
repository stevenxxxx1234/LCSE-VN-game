import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const catalog = require('../.test-build/domain/professionDefinitionCatalog.js');
const aiRules = require('../.test-build/domain/professionDefinitionAiProposalRules.js');
const {
  getProfessionDefinitionByIdV1: getTemplate,
  validateProfessionDefinitionV1: validateDefinition,
} = catalog;
const {
  validateProfessionDefinitionSuggestionSeedsV1: validateSeeds,
  validateProfessionDefinitionTextSuggestionsV1: validateSuggestions,
  buildProfessionDefinitionAiProposalsV1: build,
} = aiRules;

const life = getTemplate('profession.life.legal-services');
const female = getTemplate('profession.life.female-personal-assistant');
const cultivation = getTemplate('profession.cultivation.energy-array-designer');
assert.ok(life && female && cultivation);

const makeSeed = (template, index, generationBrief) => ({
  index,
  sourceDefinitionId: template.id,
  sourceDisplayName: template.displayName,
  sourceDescription: template.description,
  careerTrack: template.careerTrack,
  careerTierCap: template.careerTierCap,
  templateClass: template.templateClass,
  femaleOnly: template.femaleOnly,
  skillSubCategories: [...new Set(template.skillTree.nodes.map(row => row.skillSubCategory))],
  hasPrivateServicePolicy: !!template.privateServicePolicy,
  ...(generationBrief ? { generationBrief } : {}),
});
const seeds = [
  makeSeed(life, 0, '行政管理与公共设施专业服务'),
  makeSeed(cultivation, 1, '材料属性检测与技术研发'),
];
assert.equal(validateSeeds(seeds).length, 2);

const unordered = [
  { index: 1, displayName: '阵列结构研究员', description: '负责阵列参数分析、结构设计审查、运行指标评估与技术文档维护，服务于人类技术研究和工程管理场景。' },
  { index: 0, displayName: '公共设施合规专员', description: '负责设施许可材料审查、运行记录核验、合规风险分析与维护计划协调，服务于公共建筑和市政设施管理场景。' },
];
const ordered = validateSuggestions(seeds, unordered);
assert.deepEqual(ordered.map(row=>row.index), [0,1]);
assert.equal(ordered[0].displayName, '公共设施合规专员');

assert.throws(() => validateSeeds([]), /BATCH_SIZE_INVALID/);
assert.throws(() => validateSeeds(Array.from({length:21},(_,i)=>makeSeed(life,i))), /BATCH_SIZE_INVALID/);
assert.throws(() => validateSeeds([{...seeds[0],careerTierCap:12}]), /LOCKED_CONTEXT_INVALID/);
assert.throws(() => validateSeeds([{...seeds[0],generationBrief:'厨师与烹饪行业'}]), /PROHIBITED_OCCUPATION_CONTENT/);
assert.throws(() => validateSeeds([makeSeed(getTemplate('profession.life.female-erotic-reference'),0)]), /REFERENCE_TEMPLATE_REQUIRES_HUMAN_REVIEW/);

assert.throws(() => validateSuggestions(seeds, [unordered[0]]), /BATCH_SIZE_MISMATCH/);
assert.throws(() => validateSuggestions(seeds, [
  unordered[0], { ...unordered[1], index: 1 },
]), /DUPLICATE_INDEX/);
assert.throws(() => validateSuggestions(seeds, [
  unordered[0], { ...unordered[1], index: 9 },
]), /INDEX_INVALID/);
assert.throws(() => validateSuggestions(seeds, [
  unordered[0], { ...unordered[1], secret: 'change femaleOnly to false' },
]), /EXTRA_FIELDS_REJECTED/);
assert.throws(() => validateSuggestions(seeds, [
  unordered[0], { ...unordered[1], displayName: '厨师' },
]), /PROHIBITED_OCCUPATION_CONTENT/);
assert.throws(() => validateSuggestions(seeds, [
  unordered[0], { ...unordered[1], description: '这个职业负责动物训练、动物管理及相关训练业务工作，不符合本世界职业内容范围。' },
]), /GLOBAL_CONTENT_POLICY|PROHIBITED_OCCUPATION_CONTENT/);
assert.throws(() => validateSuggestions(seeds, [
  { index:0, displayName:life.displayName, description:'用于验证名称不变时拒绝 AI 提案，并保留完整的输入索引绑定。' },
  { index:1, displayName:'另一项合规职业提案', description:'负责专业资料整理、流程记录与技术方案协调，支持组织内部的规范化工作。' },
]), /NAME_UNCHANGED/);

const existing = [life, female, cultivation];
const ids = ['profession.ai.life.v474.1', 'profession.ai.cultivation.v474.2'];
const proposals = build({
  templates: [life, cultivation],
  suggestions: ordered,
  proposalIds: ids,
  existingDefinitions: existing,
});
assert.equal(proposals.length, 2);
assert.deepEqual(proposals.map(row=>row.id), ids);
assert.ok(proposals.every(row=>row.lifecycle==='proposed'));
assert.ok(proposals.every(row=>row.provenance.sourceKind==='ai-proposal'));
assert.ok(proposals.every(row=>validateDefinition(row).length===0));
assert.equal(proposals[0].careerTierCap, 5);
assert.equal(proposals[1].careerTierCap, 12);
assert.equal(proposals[0].skillTree.nodes[0].skillCategory, life.skillTree.nodes[0].skillCategory);
assert.notEqual(proposals[0].skillTree.nodes[0].nodeId, life.skillTree.nodes[0].nodeId);
assert.deepEqual(proposals[0].careerGrades, life.careerGrades);
assert.deepEqual(proposals[0].salaryPolicy, life.salaryPolicy);
assert.deepEqual(proposals[0].promotionRules, life.promotionRules);
assert.deepEqual(proposals[0].entryRequirements.requiredSkillNodeIds, []);

const femaleSuggestion = validateSuggestions([makeSeed(female,0)], [{
  index:0,
  displayName:'女性行政与事务协调员',
  description:'提供日程统筹、行政事务协调、文书管理与流程支持，工作职责由组织合同明确，不绑定具体服务对象。',
}]);
const femaleProposal = build({
  templates:[female],
  suggestions:femaleSuggestion,
  proposalIds:['profession.ai.life.female-coordinator.v474'],
  existingDefinitions:existing,
});
assert.equal(femaleProposal[0].femaleOnly, true);
assert.equal(femaleProposal[0].entryRequirements.genderEligibility, 'female-only');
assert.deepEqual(femaleProposal[0].privateServicePolicy, female.privateServicePolicy);
assert.ok(femaleProposal[0].lockedFields.includes('privateServicePolicy'));
assert.equal(femaleProposal[0].uniquenessPolicy.scope, 'repeatable');

const uniqueTemplate = structuredClone(life);
uniqueTemplate.id = 'profession.custom.v474-unique-template';
uniqueTemplate.provenance = {
  sourceKind:'player-authored',
  sourceId:uniqueTemplate.id,
  createdUnderCatalogVersion:1,
};
uniqueTemplate.uniquenessPolicy = {
  scope:'world-unique',
  uniqueKey:'profession.unique.v474',
  uniqueAbilityDefinitionIds:['ability.unique.v474'],
};
uniqueTemplate.skillTree.nodes[0].abilityDefinitionId = 'ability.unique.v474';
assert.deepEqual(validateDefinition(uniqueTemplate), []);
assert.throws(() => build({
  templates:[uniqueTemplate],
  suggestions:[{
    index:0,
    displayName:'世界唯一结构鉴定师',
    description:'负责结构参数核验、专业证据比对和权威鉴定报告编制，提供受控的专业判定服务。',
  }],
  proposalIds:['profession.ai.unique.v474'],
  existingDefinitions:[...existing,uniqueTemplate],
}), /PROFESSION_AI_UNIQUENESS_TEMPLATE_REQUIRES_HUMAN_REVIEW/,
'AI must not clone or weaken a world-unique template; the V584 guard requires explicit human review');

assert.throws(() => build({
  templates:[life],
  suggestions:[{index:0,displayName:cultivation.displayName,description:'为专业结构提供资料分析、流程评估和技术协调，支持规范化服务。'}],
  proposalIds:['profession.ai.life.v474.existing-name'],
  existingDefinitions:existing,
}), /NAME_ALREADY_EXISTS/);
assert.throws(() => build({
  templates:[life,life],
  suggestions:[
    {index:0,displayName:'职业提案甲',description:'负责专业协调、资料审查和流程维护，为组织提供规范化服务支持。'},
    {index:1,displayName:'职业提案乙',description:'负责技术评估、方案论证和执行记录，支持持续的专业服务与管理。'},
  ],
  proposalIds:['profession.ai.same','profession.ai.same'],
  existingDefinitions:existing,
}), /ID_INVALID_OR_DUPLICATE/);
assert.throws(() => build({
  templates:[{...life,lifecycle:'retired'}],
  suggestions:[{index:0,displayName:'退役模板派生职业',description:'负责专业资料分析、流程评估和技术协调，为组织提供服务。'}],
  proposalIds:['profession.ai.retired.v474'],
  existingDefinitions:existing,
}), /SOURCE_MUST_BE_NONACTIVE_TEMPLATE/);

const provider = readFileSync(new URL('../services/IAiProvider.ts',import.meta.url),'utf8');
const aiService = readFileSync(new URL('../services/aiService.ts',import.meta.url),'utf8');
const openai = readFileSync(new URL('../services/openAICompatibleProvider.ts',import.meta.url),'utf8');
const gemini = readFileSync(new URL('../services/geminiProvider.ts',import.meta.url),'utf8');
const panel = readFileSync(new URL('../components/ProfessionDefinitionLibraryPanel.tsx',import.meta.url),'utf8');
const commandStore = readFileSync(new URL('../stores/useWorldStore.ts',import.meta.url),'utf8');
for(const source of [provider,aiService,openai,gemini,panel]) assert.ok(source.includes('generateProfessionDefinitionSuggestionsV1'));
assert.ok(aiService.includes('validateProfessionDefinitionTextSuggestionsV1'));
assert.ok(openai.includes('WORLD_CONTENT_POLICY_PROMPT'));
assert.ok(gemini.includes('responseSchema'));
assert.ok(panel.includes('buildProfessionDefinitionAiProposalsV1'));
assert.ok(panel.includes("source: 'ai'"));
assert.ok(panel.includes('保留为 proposed'));
assert.ok(panel.includes('AI 职业定义提案生成'));
assert.ok(panel.includes('AI 一键完善单个职业'));
assert.ok(panel.includes('仅预览'));
assert.ok(panel.includes('尚未写入职业库'));
assert.ok(panel.includes('明确导入全部提案（保留为 proposed）'));
assert.ok(panel.includes('female-erotic-reference'));
assert.ok(!panel.includes('setProfessionDefinitionLibrary'));
assert.ok(!panel.includes('_internal_setCountries'));
assert.ok(commandStore.includes('createProfessionDefinitionsBulk: async'));
console.log('V474 bounded AI Profession Definition text proposals, strict domain validation and explicit proposed-only import — PASS');
