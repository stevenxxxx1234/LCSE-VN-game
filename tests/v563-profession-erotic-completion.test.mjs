import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const catalog = require('../.test-build/domain/professionDefinitionCatalog.js');
const rules = require('../.test-build/domain/professionDefinitionAiProposalRules.js');
const getTemplate = catalog.getProfessionDefinitionByIdV1;
const validateDefinition = catalog.validateProfessionDefinitionV1;
const validateSeeds = rules.validateProfessionDefinitionSuggestionSeedsV1;
const build = rules.buildProfessionDefinitionAiProposalsV1;
const life = getTemplate('profession.life.legal-services');
const female = getTemplate('profession.life.female-personal-assistant');
const reference = getTemplate('profession.life.female-erotic-reference');
const cultivation = getTemplate('profession.cultivation.energy-array-designer');
assert.ok(life && female && reference && cultivation);
const makeSeed = (template,index,extra={}) => ({ index, sourceDefinitionId:template.id, sourceDisplayName:template.displayName,
  sourceDescription:template.description, careerTrack:template.careerTrack, careerTierCap:template.careerTierCap,
  templateClass:template.templateClass, femaleOnly:template.femaleOnly,
  skillSubCategories:[...new Set(template.skillTree.nodes.map(row=>row.skillSubCategory))],
  hasPrivateServicePolicy:!!template.privateServicePolicy, ...extra });
const referenceExamples=[{displayName:reference.displayName,description:reference.description}];
assert.equal(validateSeeds([makeSeed(life,0)]).length,1);
assert.equal(validateSeeds([makeSeed(female,0,{completionMode:'story'})]).length,1);
assert.equal(validateSeeds([makeSeed(female,0,{completionMode:'erotic',referenceExamples})]).length,1);
assert.throws(()=>validateSeeds([makeSeed(life,0,{completionMode:'erotic',referenceExamples})]),/PROFESSION_AI_EROTIC_COMPLETION_NOT_ALLOWED/u);
assert.throws(()=>validateSeeds([makeSeed(female,0,{completionMode:'erotic'})]),/PROFESSION_AI_EROTIC_REFERENCE_EXAMPLES_REQUIRED/u);
assert.throws(()=>validateSeeds([makeSeed(female,0,{completionMode:'story',referenceExamples})]),/PROFESSION_AI_REFERENCE_EXAMPLES_REQUIRE_EROTIC_MODE/u);
assert.throws(()=>validateSeeds([makeSeed(female,0,{completionMode:'unknown'})]),/PROFESSION_AI_COMPLETION_MODE_INVALID/u);
assert.throws(()=>validateSeeds([makeSeed(reference,0,{completionMode:'erotic',referenceExamples})]),/PROFESSION_AI_REFERENCE_TEMPLATE_REQUIRES_HUMAN_REVIEW/u);
assert.throws(()=>validateSeeds([makeSeed(female,0,{completionMode:'erotic',referenceExamples:[{displayName:'安全范例',description:'动物训练和狩猎捕鱼服务'}]})]),/PROHIBITED_OCCUPATION_CONTENT|GLOBAL_CONTENT_POLICY/u);
const femaleOverride={...structuredClone(life),femaleOnly:true,templateClass:'female-exclusive',
  entryRequirements:{...structuredClone(life.entryRequirements),genderEligibility:'female-only'}};
const proposals=build({templates:[femaleOverride],suggestions:[{index:0,displayName:'女性专属设施合规顾问',
  description:'负责女性专业人员的设施合规审查、运营记录核验、风险评估与服务流程协调。'}],
  proposalIds:['profession.ai.life.female.v563'],existingDefinitions:[life,female,cultivation],
  completionMode:'erotic',referenceExamples});
assert.equal(proposals.length,1);
assert.equal(proposals[0].femaleOnly,true);
assert.equal(proposals[0].templateClass,'female-exclusive');
assert.equal(proposals[0].entryRequirements.genderEligibility,'female-only');
assert.equal(proposals[0].lifecycle,'proposed');
assert.equal(validateDefinition(proposals[0]).length,0);
assert.throws(()=>build({templates:[femaleOverride],suggestions:[{index:0,displayName:'女性专属顾问乙',
  description:'负责专业资料整理、服务流程协调与设施记录管理。'}],proposalIds:['profession.ai.life.female.v563.no-ref'],
  existingDefinitions:[life,female,cultivation],completionMode:'erotic'}),/PROFESSION_AI_EROTIC_REFERENCE_EXAMPLES_REQUIRED/u);
const openai=readFileSync(new URL('../services/openAICompatibleProvider.ts',import.meta.url),'utf8');
const gemini=readFileSync(new URL('../services/geminiProvider.ts',import.meta.url),'utf8');
for(const provider of [openai,gemini]){
 assert.ok(provider.includes('completionMode') && provider.includes('只读'), 'completionMode must be explicitly described as a read-only route in each provider prompt');
 assert.ok(provider.includes('referenceExamples'));
 assert.ok(provider.includes('不切换游戏故事/情爱模式'));
 assert.ok(provider.includes('femaleOnly=true'));
}
console.log('PRE-U05/V563 female-only profession story/erotic routes, reference-template guard, and proposal lock preservation — PASS');
