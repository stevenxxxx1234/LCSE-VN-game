import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { preserveCompliantNarrativeText, prepareSingleFieldTextRepair, applySingleFieldTextRepair, isNarrativeTextPath } = require('../.test-build/domain/incrementalTextRepair.js');

const compliant = value => !value.includes('神');
const base = '她抬眼看向窗外。她说神明已经离去。她收起信件。';
const candidate = '她抬眼看向远处。那句禁用称谓被改写。她将信件放回抽屉。';
const repaired = preserveCompliantNarrativeText(base, candidate,
  text => compliant(text), sentence => compliant(sentence));
assert.ok(repaired);
assert.equal(repaired.text, '她抬眼看向窗外。那句禁用称谓被改写。她收起信件。');
assert.deepEqual(repaired.replacedSentenceIndexes, [1]);
assert.equal(repaired.preservedSentenceCount, 2);

const alreadyCompliant = preserveCompliantNarrativeText('她走进房间。', '她突然跑向门外。', compliant, compliant);
assert.equal(alreadyCompliant.text, '她走进房间。', 'a retry cannot rewrite an already compliant sentence');
assert.equal(preserveCompliantNarrativeText(base, '整体改写且改变了句子结构。', compliant, compliant), null,
  'a candidate changing sentence count is rejected rather than replacing the whole scene');
assert.equal(preserveCompliantNarrativeText('违规神句。', '修正后的句子。', compliant, compliant).text, '修正后的句子。',
  'a completely non-compliant prior field can be repaired');

console.log('Incremental narrative repair preservation tests passed.');


// Structured world-policy violations repair exactly one reported string leaf.
const oldPayload = {
  protagonist: { name: '主角', description: '狐媚描述。其余简介保持。' },
  storySegment: { story: '她走进庭院。她看到一封信。', choices: ['继续前进', '暂时等待'] },
  worldEvents: [{ title: '学院日常', description: '普通事件描述。' }],
};
const candidatePayload = {
  protagonist: { name: '主角', description: '清晰描述。其他完全不同。' },
  storySegment: { story: '她走进院落。她发现一封信。', choices: ['继续探索', '暂时等待'] },
  worldEvents: [{ title: '完全重写的标题', description: '改写事件。' }],
};
const profileRepair = prepareSingleFieldTextRepair(
  oldPayload, candidatePayload,
  '剧情行动提交前完整响应.protagonist.description',
  '剧情行动提交前完整响应',
);
assert.ok(profileRepair);
assert.equal(profileRepair.replacement, '清晰描述。其他完全不同。');
assert.equal(profileRepair.value.protagonist.description, '清晰描述。其他完全不同。');
assert.equal(profileRepair.value.storySegment.story, oldPayload.storySegment.story);
assert.equal(profileRepair.value.worldEvents[0].title, oldPayload.worldEvents[0].title);
assert.equal(profileRepair.value.storySegment.choices[0], oldPayload.storySegment.choices[0]);
const mergedProfileRepair = applySingleFieldTextRepair(oldPayload, profileRepair);
assert.deepEqual(mergedProfileRepair, profileRepair.value);

const openingStoryRepair = prepareSingleFieldTextRepair(
  oldPayload, candidatePayload,
  '开局生成提交前完整响应.storySegment.story',
  '开局生成提交前完整响应',
);
assert.ok(openingStoryRepair);
assert.equal(isNarrativeTextPath(openingStoryRepair.path, false), true);
const cruiseRepair = prepareSingleFieldTextRepair(
  { storySegments: [{ story: '旧幕文本。', choices: ['旧选项'] }], protagonist: { description: '稳定。' } },
  { storySegments: [{ story: '新幕文本。', choices: ['新选项'] }], protagonist: { description: '变更。' } },
  '剧情巡航提交前完整响应.storySegments[0].story',
  '剧情巡航提交前完整响应',
);
assert.ok(cruiseRepair);
assert.equal(isNarrativeTextPath(cruiseRepair.path, true), true);

for (const invalidPath of [
  'response.[key]',
  'response.protagonist.[key]',
  'response.protagonist.missing',
  'response.protagonist.name.extra',
  'response',
]) {
  assert.equal(prepareSingleFieldTextRepair(oldPayload, candidatePayload, invalidPath, 'response'), null,
    `unsafe / non-leaf path must fail closed: ${invalidPath}`);
}
assert.equal(prepareSingleFieldTextRepair(oldPayload, oldPayload,
  'response.protagonist.description', 'response'), null,
  'unchanged leaf cannot be accepted as a repair');

console.log('Single-field incremental world-policy repair tests passed.');


// Integration guards: all three narrative entry points must bind a policy
// violation to its exact field path, then restore only that single leaf.
const actionHandlerSource = require('node:fs').readFileSync('services/actionHandler.ts', 'utf8');
assert.match(actionHandlerSource, /const repairFieldRoot = '开局生成提交前完整响应'/);
assert.match(actionHandlerSource, /const repairFieldRoot = '剧情行动提交前完整响应'/);
assert.match(actionHandlerSource, /const cruiseRepairFieldRoot = '剧情巡航提交前完整响应'/);
assert.equal((actionHandlerSource.match(/repairFieldPath = error\.fieldPath/g) || []).length, 2,
  'opening and story errors must capture exact paths');
assert.equal((actionHandlerSource.match(/cruiseRepairFieldPath = error\.fieldPath/g) || []).length, 1,
  'cruise errors must capture exact paths');
assert.equal((actionHandlerSource.match(/preserveTargetedNarrativeRepair\(/g) || []).length, 4,
  'one helper definition and three path-specific call sites are expected');
assert.match(actionHandlerSource, /function isNarrativeSentenceCompliant[\s\S]*assertWorldTextAllowed\(text, '剧情文本'\)/,
  'sentence preservation must treat global world-policy violations as non-compliant');
