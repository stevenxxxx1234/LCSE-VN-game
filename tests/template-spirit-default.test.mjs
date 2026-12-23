import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveDefaultTemplateSpiritLevelName } from '../.test-build/domain/templateSpiritDefaults.js';

const ranks = ['凡人','炼体','开光','融合','心动','金丹','元婴','出窍','分神','合体','大乘','渡劫'];
const cultivationMap = Object.fromEntries(ranks.map((name, index) => [name, index + 1]));

// When the template omitted an explicit spirit realm, the initial dropdown
// follows cultivation EP × spirit aptitude instead of becoming 未入阶.
assert.equal(resolveDefaultTemplateSpiritLevelName('金丹 (初期)', 5, cultivationMap), '金丹 (初期)');
assert.equal(resolveDefaultTemplateSpiritLevelName('金丹 (初期)', 2, cultivationMap), '心动 (后期)');
assert.equal(resolveDefaultTemplateSpiritLevelName('金丹 (初期)', 1, cultivationMap), '心动 (初期)');
assert.equal(resolveDefaultTemplateSpiritLevelName('未入阶', 5, cultivationMap), '未入阶');

const setup = fs.readFileSync('components/SetupScreen.tsx', 'utf8');
const applier = fs.readFileSync('services/templateApplier.ts', 'utf8');
const openAi = fs.readFileSync('services/openAICompatibleProvider.ts', 'utf8');
const gemini = fs.readFileSync('services/geminiProvider.ts', 'utf8');
assert.match(setup, /spiritLevelName: typeof entry\.spiritLevelName === 'string'.*?undefined/s,
  'Missing spiritLevelName must remain unset when restoring a saved draft.');
assert.match(setup, /c\.spiritLevelName \|\| resolveDefaultTemplateSpiritLevelName/,
  'The spirit dropdown must display the live cultivation/aptitude-derived default.');
assert.match(applier, /tc\.spiritLevelName[\s\S]*?resolveDefaultTemplateSpiritLevelName/,
  'Template application must derive the spirit default only when no explicit choice exists.');
assert.match(openAi, /七系元素亲和等级[\s\S]*?spiritLevelName 仅当玩家灵感明确指定/);
assert.match(gemini, /spiritLevelName\(仅灵感明确指定时提供，否则省略\)[\s\S]*?由开局面板按修为与精神资质联动计算默认值/);
assert.match(openAi, /优先生成 mapRegions:[\s\S]*?允许任意多层分支[\s\S]*?parentName 必须精确引用其直接上级/);
assert.match(gemini, /优先生成 mapRegions[\s\S]*?支持任意多层分支[\s\S]*?parentName 精确填写其直接上级/);
assert.match(openAi, /cities:[\s\S]*?旧版兼容字段/);
assert.match(gemini, /旧版兼容 cities/);
console.log('Initial template spirit-rank linkage and explicit-selection preservation passed');
