import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/techniqueLibraryImportRules.js');

const seeds = [
  { index: 0, category: 'technique', subCategory: '主修心法', femaleOnly: false, dualCultivation: false },
  { index: 1, category: 'technique', subCategory: '辅助功法', effectKind: 'dualCultivation', femaleOnly: true, dualCultivation: true },
];
const candidates = [
  { index: 1, name: '同修共鸣篇', description: '仅在明确双修场景中生效，由本轮参与者与技能选择共同决定叙事用途。' },
  { index: 0, name: '清心归元诀', description: '通过稳定调息提升自身修炼效率，适用于日常闭关、讲解与突破前准备场景。' },
];
const ordered = rules.validateTechniqueDefinitionTextSuggestions(seeds, candidates);
assert.equal(ordered[0].index, 0);
assert.equal(ordered[0].name, '清心归元诀');
assert.equal(ordered[1].index, 1);
assert.equal(ordered[1].name, '同修共鸣篇');
assert.throws(() => rules.validateTechniqueDefinitionTextSuggestions(seeds, [
  candidates[0], { ...candidates[1], index: 1 },
]), /DUPLICATE_INDEX/);
assert.throws(() => rules.validateTechniqueDefinitionTextSuggestions(seeds, [
  candidates[0], { index: 3, name: '超界', description: '无效索引。' },
]), /SUGGESTION_INVALID/);
assert.throws(() => rules.validateTechniqueDefinitionTextSuggestions(seeds, [
  { ...candidates[0], effectProfile: { cultivationGrowthBonusBps: 999999 } }, candidates[1],
]), /EXTRA_FIELDS_REJECTED/);
assert.throws(() => rules.validateTechniqueDefinitionTextSuggestions(seeds, [
  { ...candidates[0], description: '动物主题功法说明' }, candidates[1],
]), error => error?.name === 'WorldContentPolicyError');
assert.throws(() => rules.validateTechniqueDefinitionTextSuggestions(seeds, candidates.slice(0, 1)),
  /BATCH_SIZE_INVALID/);
assert.throws(() => rules.validateTechniqueDefinitionTextSuggestions([], []), /BATCH_SIZE_INVALID/);

const aiSeedJson = JSON.stringify([{
  category: 'technique',
  subCategory: '主修心法',
  potentialTier: 7,
  qualityTier: 4,
}]);
const aiSeeds = rules.parseTechniqueDefinitionBatchJson(aiSeedJson, { nowWorldHours: 18, source: 'ai-assisted' });
assert.equal(aiSeeds[0].name, '');
assert.equal(aiSeeds[0].description, '');
assert.throws(() => rules.parseTechniqueDefinitionBatchJson(aiSeedJson, { nowWorldHours: 18, source: 'manual' }),
  /FIELD_NAME_INVALID/);

const provider = readFileSync(new URL('../services/IAiProvider.ts', import.meta.url), 'utf8');
const openai = readFileSync(new URL('../services/openAICompatibleProvider.ts', import.meta.url), 'utf8');
const gemini = readFileSync(new URL('../services/geminiProvider.ts', import.meta.url), 'utf8');
const aiService = readFileSync(new URL('../services/aiService.ts', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../components/TechniqueLibraryPanel.tsx', import.meta.url), 'utf8');
for (const source of [provider, openai, gemini, aiService, panel]) {
  assert.ok(source.includes('generateTechniqueDefinitionSuggestions'));
}
assert.ok(panel.includes('AI 完善当前批次文字（不写入）'));
assert.ok(panel.includes('setBulkJson(JSON.stringify(completed, null, 2))'));
assert.ok(panel.includes('source: bulkSource'));
assert.ok(aiService.includes('validateTechniqueDefinitionTextSuggestions'),
  'all provider candidates must be verified locally before returning to the editable JSON preview');

console.log('V394 bounded AI technique text suggestions and exact batch mapping — PASS');
