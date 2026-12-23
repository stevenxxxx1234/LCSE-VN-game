import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const ai = read('services/aiService.ts');
const openai = read('services/openAICompatibleProvider.ts');
const gemini = read('services/geminiProvider.ts');
const characters = read('stores/useCharacterStore.ts');
const ecs = read('services/ecsManager.ts');
const actions = read('services/actionHandler.ts');

assert.match(ai, /function validateAiResponse[\s\S]*assertGeneratedWorldPayload/u);
for (const marker of [
  "'AI 初始世界模板完整响应'",
  "'AI 世界模拟完整响应'", "'AI 互动裁定完整响应'", "'AI 人物资料更新完整响应'",
  "'AI 人物生成完整响应'", "'AI 世界事件完整响应'", "'AI 目标与传闻完整响应'",
  "'AI 修炼地图完整响应'", "'AI 情爱状态卡完整响应'",
]) assert.ok(ai.includes(marker), `application-layer guard missing: ${marker}`);
assert.match(openai, /assertGeneratedWorldPayload\(parsed, 'OpenAI 兼容模型完整输出'\)/u);
assert.match(openai, /const baseMessages = \[\s*\{ role: 'system', content: `\$\{WORLD_CONTENT_POLICY_PROMPT\}/u, 'global world policy must be the first system instruction');
assert.match(openai, /attempt < 3/u, 'OpenAI-compatible generation must retry at most three times before failing closed');
assert.match(gemini, /assertGeneratedWorldPayload\(parsed, 'Gemini 完整输出'\)/u);
assert.match(gemini, /attempt < \(deferContentValidationToCaller \? 1 : 3\)/u, 'Gemini must defer narrative policy repair to the caller while retaining bounded retries for non-narrative calls');
assert.match(gemini, /attempt < 2/u, 'Gemini provider-local retries are capped at three total attempts');
assert.match(read('services/dualModeValidator.ts'), /狐虎豹/u, 'dual-mode character filter must also block the fox character');
assert.match(characters, /assertGeneratedWorldPayload\(merged, '角色权威数据'\)/u);
assert.match(characters, /assertFemaleDescriptionPayload\(merged/u);
assert.match(ecs, /sanitizeLegacyWorldPayload\(sourceCharacter/u);
assert.match(ecs, /assertGeneratedWorldPayload\(character, 'ECS 角色创建权威写入'\)/u);
assert.match(ecs, /assertGeneratedWorldPayload\(updated, 'ECS 角色更新权威写入'\)/u);
assert.match(ecs, /assertWorldTextAllowed\(sourceCharacter\.name/u);
assert.match(actions, /assertGeneratedWorldPayload\(candidate, '剧情行动提交前完整响应'\)/u);
assert.match(actions, /assertGeneratedWorldPayload\(candidate, '开局生成提交前完整响应'\)/u);
assert.match(actions, /assertGeneratedWorldPayload\(candidate, '剧情巡航提交前完整响应'\)/u);
assert.match(actions, /assertGeneratedWorldPayload\(creativeDetails/u);
assert.match(actions, /getStorySegmentDualModeReport\(candidate\.storySegment, false\)/u);
assert.match(actions, /getStorySegmentDualModeReport\(candidate\.storySegment, isInteraction\)/u);
assert.match(actions, /segments\.findIndex\(segment => !getStorySegmentDualModeReport\(segment, false\)\.result\.ok\)/u);
assert.doesNotMatch(actions, /当前记录审计，文本仍经 sanitize 后入史/u, 'legacy warn-and-continue behavior must be removed');
assert.match(actions, /assertGeneratedWorldPayload\(forgedCharacter/u);
assert.match(ai, /assertFemaleDescriptionPayload\(details/u);
assert.match(ai, /assertFemaleDescriptionPayload\(spark/u);
assert.match(ai, /validateAiResponse\(fallback\(\), 'AI 世界模板本地回退'\)/u);
assert.match(ai, /assertFemaleContentPayload\(validated, `AI 女性角色 \$\{character\.name\} 状态卡`\)/u);
assert.match(actions, /assertFemaleContentPayload\(card, `女性角色 \$\{characterName\} 状态卡事务提交前校验`\)/u);
assert.match(ecs, /assertGeneratedWorldPayload\(updated, 'ECS 角色更新权威写入'\)/u);
const eroticStore = read('stores/useEroticStatusStore.ts');
assert.match(eroticStore, /assertFemaleContentPayload\(card, `女性状态卡 \$\{card\.characterName\} Store 写入`\)/u);
assert.match(eroticStore, /sanitizeLegacyFemaleContentPayload\(card/u);
assert.match(eroticStore, /女性状态卡 \$\{key\} 持久化校验/u);
assert.match(eroticStore, /safe\.characterName !== key/u);
console.log('V20.35 global policy source guards passed');
