import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/techniqueLibraryImportRules.js');
const eligible = [
 { category:'technique',subCategory:'主修心法',femaleOnly:true,dualCultivation:true },
 { category:'technique',subCategory:'辅助功法',effectKind:'dualCultivation',femaleOnly:true,dualCultivation:true },
 { category:'secret_art',subCategory:'双修',effectKind:'dualCultivation',femaleOnly:true,dualCultivation:true },
];
for (const seed of eligible) { assert.equal(rules.isEroticTechniqueDefinitionSuggestionEligible(seed),true); rules.assertTechniqueDefinitionSuggestionSeeds([{index:0,...seed,completionMode:'erotic'}]); }
const femaleMainHeartWithoutDual = {category:'technique',subCategory:'主修心法',femaleOnly:true,dualCultivation:false};
assert.equal(rules.isEroticTechniqueDefinitionSuggestionEligible(femaleMainHeartWithoutDual),true);
rules.assertTechniqueDefinitionSuggestionSeeds([{index:0,...femaleMainHeartWithoutDual,completionMode:'erotic'}]);
const ineligible = [
 {category:'technique',subCategory:'杀法',femaleOnly:true,dualCultivation:false},
 {category:'technique',subCategory:'辅助功法',effectKind:'amplification',femaleOnly:true,dualCultivation:false},
 {category:'secret_art',subCategory:'爆发绝招',effectKind:'burst',femaleOnly:true,dualCultivation:false},
 {category:'technique',subCategory:'主修心法',femaleOnly:false,dualCultivation:false},
];
for (const seed of ineligible) { assert.equal(rules.isEroticTechniqueDefinitionSuggestionEligible(seed),false); assert.throws(()=>rules.assertTechniqueDefinitionSuggestionSeeds([{index:0,...seed,completionMode:'erotic'}]),/TECHNIQUE_AI_EROTIC_COMPLETION_NOT_ALLOWED/u); }
assert.doesNotThrow(()=>rules.assertTechniqueDefinitionSuggestionSeeds([{index:0,category:'technique',subCategory:'主修心法',femaleOnly:true,dualCultivation:false,completionMode:'erotic'}]), 'female-only main cultivation remains eligible for erotic text completion without implying the narrower dual-cultivation marker');
assert.throws(()=>rules.assertTechniqueDefinitionSuggestionSeeds([{index:0,category:'technique',subCategory:'主修心法',femaleOnly:true,dualCultivation:true,completionMode:'unknown'}]),/TECHNIQUE_AI_COMPLETION_MODE_INVALID/u);
rules.assertTechniqueDefinitionSuggestionSeeds([{index:0,category:'technique',subCategory:'杀法',femaleOnly:true,dualCultivation:false,completionMode:'story'}]);
const domain=readFileSync(new URL('../domain/techniqueLibraryImportRules.ts',import.meta.url),'utf8');
const service=readFileSync(new URL('../services/aiService.ts',import.meta.url),'utf8');
const openai=readFileSync(new URL('../services/openAICompatibleProvider.ts',import.meta.url),'utf8');
const gemini=readFileSync(new URL('../services/geminiProvider.ts',import.meta.url),'utf8');
const panel=readFileSync(new URL('../components/TechniqueLibraryPanel.tsx',import.meta.url),'utf8');
assert.ok(domain.includes('completionMode?: TechniqueDefinitionCompletionMode'));
assert.ok(domain.includes('assertTechniqueDefinitionSuggestionSeeds(seeds)'));
assert.ok(service.includes('assertTechniqueDefinitionSuggestionSeeds(seeds)'));
for(const provider of [openai,gemini]){assert.ok(provider.includes('completionMode'));assert.ok(provider.includes('story 为剧情互动普通描述'));assert.ok(provider.includes('erotic 为情爱交互描述'));assert.ok(provider.includes('绝不改变数值'))}
assert.ok(gemini.includes('WORLD_CONTENT_POLICY_PROMPT'));
assert.ok(openai.includes('情爱描述路径本身不得自动写入或推断双修标记'));
assert.ok(gemini.includes('情爱描述路径本身不得自动写入或推断双修标记'));
assert.ok(panel.includes('generateTechniqueDefinitionSuggestions(['));assert.ok(panel.includes('setName(suggestions[0].name)'));assert.ok(panel.includes('setDescription(suggestions[0].description)'));
assert.ok(panel.includes("if (completionMode === 'erotic') setFemaleOnly(true);"));
assert.ok(panel.includes('if (dual) setDualCultivation(true);'));
assert.ok(panel.includes("const dual = dualCultivation || activeEffectKind === 'dualCultivation' || subCategory === '双修';"));
assert.ok(panel.includes('femaleOnly: femaleOnly || dualCultivation || activeEffectKind === \'dualCultivation\' || subCategory === \'双修\''));
assert.ok(panel.includes('const normalizedSeed = { ...item, femaleOnly: female, dualCultivation: dual }'));
assert.ok(panel.includes('femaleOnly: erotic || dual || item.femaleOnly === true'));assert.ok(panel.includes("improveBulkDefinitionsWithAi('auto')"));assert.ok(panel.includes('femaleNpcOnly: dual'));
assert.ok(panel.includes('AI 未写入功法库或数值规则'));
console.log('PRE-03/V555 single-item and batch technique AI completion routes; eligibility and global content-policy guards — PASS');
