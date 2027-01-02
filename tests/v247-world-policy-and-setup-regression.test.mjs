import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript'); // Resolve the repository-pinned devDependency; never depend on a runner-specific global Node path.
const policy = require('../.test-build/domain/worldContentPolicy.js');

// Global restrictions remain absolute and character-level. This patch must not
// weaken any of the user's animal/non-human exclusions.
for (const text of ['狐媚', '虎拳', '猛虎手套', '心猿意马', '龙蛇混杂', '蛛丝马迹', '尸体', '血腥', '肢解', '克苏鲁']) {
  assert.throws(() => policy.assertWorldTextAllowed(text), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', `global ban must remain active: ${text}`);
}
assert.equal(policy.assertWorldTextAllowed('花瓶是普通场景物品。'), '花瓶是普通场景物品。');
assert.equal(policy.assertWorldTextAllowed('庭院里摆放鲜花。'), '庭院里摆放鲜花。');

// Female comparisons remain zero-tolerance, including common metaphor forms.
for (const text of ['她的容貌如画。', '她如花似玉。', '她的身姿仿佛春风。', '她的气质好比月光。', '她的面容像瓷器。', '她的眉眼宛如星辰。']) {
  assert.throws(() => policy.assertFemaleDescriptionTextAllowed(text), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', `female metaphor must remain prohibited: ${text}`);
}
assert.throws(() => policy.assertFemaleDescriptionTextAllowed('她手持一束花，随后她如花般微笑。'), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION');
assert.doesNotThrow(() => policy.assertFemaleDescriptionTextAllowed('她手持一束花，站在庭院里。'), 'literal flowers in a scene are allowed');
assert.doesNotThrow(() => policy.assertFemaleDescriptionPayload({ description: '她如期完成工作。', equipment: { ornament: { description: '器物纹饰如花瓣排列。' } } }), 'ordinary item descriptions inside a female character payload must not inherit female-metaphor scope');
assert.throws(() => policy.assertFemaleDescriptionPayload({ description: '她的容貌如画。', equipment: { ornament: { description: '普通装饰物。' } } }), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', 'actual female-description metaphors must still fail');

// Non-comparative lexical uses are not metaphors and must not block a world.
for (const text of [
  '她如期完成工作安排。',
  '她如实说明了事件经过。',
  '例如，她负责学院日常事务。',
  '比如，她会在清晨整理书房。',
  '她似乎已经了解全部情况。',
  '她与同事的工作习惯相似。',
  '她的画像素描保存在档案室。',
  '她的肖像被收录在家族档案中。',
]) {
  assert.doesNotThrow(() => policy.assertFemaleDescriptionTextAllowed(text), `non-comparative use must not be rejected: ${text}`);
}

// Gender aliases must enter the female-description guard before authoritative
// character storage canonicalizes them to 女性.
for (const gender of ['女NPC', '女性角色', 'female NPC', 'woman']) {
  assert.throws(() => policy.assertGeneratedWorldPayload({ gender, description: '她的容貌如画。' }), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', `female alias must be recognized: ${gender}`);
  assert.doesNotThrow(() => policy.assertGeneratedWorldPayload({ gender, description: '她如期完成工作。' }), `non-comparative wording must pass for ${gender}`);
}
assert.doesNotThrow(() => policy.assertGeneratedWorldPayload({ gender: '男性', description: '他按期完成工作。' }));

// Source-level checks: preflight the confirmed draft before clearing undo state
// or invoking expensive AI generation; provide an explicit saved-template load.
const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const actions = read('services/actionHandler.ts');
const start = actions.slice(actions.indexOf('export async function startGame'), actions.indexOf('export async function restartGame'));
const preflight = start.indexOf("assertGeneratedWorldPayload(template, '玩家确认的初始世界模板')");
assert.ok(preflight >= 0, 'confirmed template must be validated before world generation');
assert.ok(preflight < start.indexOf('await clearTurnHistory()'), 'invalid template must not clear undo history');
assert.ok(preflight < start.indexOf('aiService.generateInitialGameData'), 'invalid template must be rejected before AI generation');
const setup = read('components/SetupScreen.tsx');
assert.match(setup, /function normalizeSavedInitialWorldTemplate\(/);
assert.match(setup, /const loadLocal = async \(\) =>/);
assert.match(setup, /idbStorage\.getItem\(SETTINGS_KEY\)/);
assert.match(setup, /if \(!hasSavedSettings\)[\s\S]*?vn_setup_template/u, 'session-only fallback must not overwrite an authoritative IndexedDB snapshot');
assert.match(setup, /setTemplate\(restored\)/);
assert.match(setup, /载入已保存模板/);
assert.match(setup, /sessionStorage\.setItem\('vn_setup_template'/);
// Execute the actual saved-template normalizer against legacy and malformed drafts.
const setupSourceFile = ts.createSourceFile('SetupScreen.tsx', setup, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let normalizerNode = null;
function findNormalizer(node) {
  if (ts.isFunctionDeclaration(node) && node.name?.text === 'normalizeSavedInitialWorldTemplate') normalizerNode = node;
  ts.forEachChild(node, findNormalizer);
}
findNormalizer(setupSourceFile);
assert.ok(normalizerNode, 'saved-template normalizer must exist as an executable pure helper');
// The actual normalizer intentionally reuses the same rank/body-type helpers as
// the live setup form. Evaluate those declarations together rather than replacing
// them with test-only behavior (the old harness omitted this lexical dependency).
const helperNames = new Set(['normalizeCultivationRankNames', 'validBodyType', 'normalizeCultivationSelection']);
const helperConstants = new Set(['SUB_TIER_LABELS', 'DEFAULT_CULTIVATION_RANKS']);
const helperNodes = [];
for (const statement of setupSourceFile.statements) {
  if (ts.isFunctionDeclaration(statement) && helperNames.has(statement.name?.text)) helperNodes.push(statement.getText(setupSourceFile));
  if (ts.isVariableStatement(statement)) {
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && helperConstants.has(declaration.name.text)) helperNodes.push(statement.getText(setupSourceFile));
    }
  }
}
for (const name of helperNames) assert.ok(helperNodes.some(source => source.includes(`function ${name}(`)), `normalizer helper ${name} must exist`);
const normalizerJs = ts.transpileModule(`${helperNodes.join('\n')}\n${normalizerNode.getText(setupSourceFile)}\nexports.normalize = normalizeSavedInitialWorldTemplate;`, {
  fileName: 'savedTemplateNormalizer.ts',
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const normalizerExports = {};
const typeConstants = require('../.test-build/types.js');
new Function('exports', 'MaleBodyTypeOptions', 'FemaleBodyTypeOptions', 'validateInitialFactionSnapshot', normalizerJs)(
  normalizerExports, typeConstants.MaleBodyTypeOptions, typeConstants.FemaleBodyTypeOptions,
  () => null,
);
const restoredTemplate = normalizerExports.normalize({
  worldTitle: '旧档世界', characters: [
    { name: '主角', gender: '男', age: 20, isProtagonist: true },
    { name: '女性NPC', gender: '女', isProtagonist: true },
    null,
  ], factions: [null, { name: '势力', tier: 99 }], cities: [{ name: '城市' }],
});
assert.equal(restoredTemplate.worldTitle, '旧档世界');
assert.equal(restoredTemplate.characters.length, 2);
assert.equal(restoredTemplate.characters.filter(character => character.isProtagonist).length, 1);
assert.equal(restoredTemplate.characters[0].isProtagonist, true);
assert.equal(restoredTemplate.factions.length, 1);
assert.equal(restoredTemplate.factions[0].tier, 12);
assert.equal(restoredTemplate.cultivationRankNames.length, 12, 'legacy templates missing rank names receive the standard twelve-rank fallback');
const prompt = read('domain/worldContentPolicy.ts');
assert.match(prompt, /女性描述专用规则[\s\S]*?像、如、似、仿佛、好比/u);
assert.match(prompt, /例如、比如、如期、如实、如果、似乎、相似/u);

console.log('V20.47 world policy, female-comparison scope, gender alias, early template preflight, and saved-template load regressions passed.');
