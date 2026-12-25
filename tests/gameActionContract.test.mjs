import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createGameActionRequest, selectTargetsForMode, validateGameActionRequest } = require('../.test-build/domain/gameActionContract.js');

const selection = {
  storyInteractionTargets: ['张三', ' 李四 ', '张三', '  '],
  interactionTargets: ['王五', '赵六', '王五'],
};

assert.deepEqual(selectTargetsForMode('story', selection), ['张三', '李四']);
assert.deepEqual(selectTargetsForMode('erotic', selection), ['王五', '赵六']);
assert.deepEqual(selection.storyInteractionTargets, ['张三', ' 李四 ', '张三', '  ']);
assert.deepEqual(selection.interactionTargets, ['王五', '赵六', '王五']);

const storyRequest = createGameActionRequest({
  mode: 'story',
  source: 'story-panel-action',
  prompt: '与当前剧情目标交谈',
  generateText: true,
  hoursToAdvance: 1,
  trackedGoal: null,
}, selection, 100, 'story-request-1', ['char_12345678', 'char_87654321']);
assert.equal(storyRequest.actionKind, 'standard');
assert.deepEqual(storyRequest.targetNames, ['张三', '李四']);
assert.deepEqual(storyRequest.targetCharacterIds, ['char_12345678', 'char_87654321']);
assert.equal(validateGameActionRequest(storyRequest).ok, true);

const eroticRequest = createGameActionRequest({
  mode: 'erotic',
  source: 'erotic-panel-action',
  prompt: '与已选情爱互动目标进行互动',
  generateText: true,
  hoursToAdvance: 1,
  trackedGoal: null,
}, selection, 101, 'erotic-request-1', ['char_12345678', 'char_87654321']);
assert.deepEqual(eroticRequest.targetNames, ['王五', '赵六']);
assert.equal(validateGameActionRequest(eroticRequest).ok, true);

// The interview panel can freeze its own request-scoped targets without mutating saved UI selections.
const interviewStory = createGameActionRequest({
  mode: 'story', source: 'faction-interview-panel',
  prompt: '开展组织岗位面试剧情', generateText: true, hoursToAdvance: 0, trackedGoal: null,
  targetNames: ['面试官甲', '面试官乙'],
}, selection, 103, 'interview-story-request', ['char_12345678', 'char_87654321']);
assert.deepEqual(interviewStory.targetNames, ['面试官甲', '面试官乙']);
assert.equal(validateGameActionRequest(interviewStory).ok, true);
const interviewErotic = createGameActionRequest({
  mode: 'erotic', source: 'faction-interview-panel',
  prompt: '开展面试情爱互动', generateText: true, hoursToAdvance: 0, trackedGoal: null,
  targetNames: ['女性面试官'],
}, selection, 104, 'interview-erotic-request', ['char_12345678']);
assert.deepEqual(interviewErotic.targetNames, ['女性面试官']);
assert.equal(validateGameActionRequest(interviewErotic).ok, true);
assert.deepEqual(selection.storyInteractionTargets, ['张三', ' 李四 ', '张三', '  ']);
assert.deepEqual(selection.interactionTargets, ['王五', '赵六', '王五']);
assert.throws(() => createGameActionRequest({
  mode: 'story', source: 'faction-interview-panel', prompt: 'bad', generateText: true,
  hoursToAdvance: 0, targetNames: [null],
}, selection), /行动目标覆盖必须是字符串数组/);

const cruiseRequest = createGameActionRequest({
  mode: 'story',
  actionKind: 'story-cruise',
  source: 'story-cruise',
  prompt: '沿当前剧情目标继续巡航',
  generateText: true,
  hoursToAdvance: 4,
  trackedGoal: null,
}, selection, 102, 'cruise-request-1', ['char_12345678', 'char_87654321']);
assert.deepEqual(cruiseRequest.targetNames, ['张三', '李四']);
assert.equal(validateGameActionRequest(cruiseRequest).ok, true);
assert.equal(validateGameActionRequest({ ...cruiseRequest, mode: 'erotic' }).ok, false);
assert.equal(validateGameActionRequest({ ...cruiseRequest, source: 'story-panel-action' }).ok, false);
assert.equal(validateGameActionRequest({ ...cruiseRequest, actionKind: 'standard' }).ok, false);
assert.equal(validateGameActionRequest({ ...cruiseRequest, generateText: false }).ok, false);

// Mode routing only chooses an existing UI target selector; it does not create
// a second character, affinity, relationship, or relationship-type data model.
for (const forbiddenField of ['affinities', 'relationships', 'relationshipType', 'normalRelations', 'eroticRelations']) {
  assert.equal(Object.hasOwn(storyRequest, forbiddenField), false);
  assert.equal(Object.hasOwn(eroticRequest, forbiddenField), false);
  assert.equal(Object.hasOwn(cruiseRequest, forbiddenField), false);
}

const crossWiredStory = { ...storyRequest, source: 'erotic-main-input' };
assert.equal(validateGameActionRequest(crossWiredStory).ok, false);
const crossWiredErotic = { ...eroticRequest, source: 'story-panel-action' };
assert.equal(validateGameActionRequest(crossWiredErotic).ok, false);
const ambiguousEroticSource = { ...eroticRequest, source: 'main-input' };
assert.equal(validateGameActionRequest(ambiguousEroticSource).ok, false);
const noEroticTarget = { ...eroticRequest, targetNames: [] };
assert.equal(validateGameActionRequest(noEroticTarget).ok, false);
const badTime = { ...storyRequest, hoursToAdvance: Number.NaN };
assert.equal(validateGameActionRequest(badTime).ok, false);
const badGoal = { ...storyRequest, trackedGoal: { id: 7, description: 'bad' } };
assert.equal(validateGameActionRequest(badGoal).ok, false);
const badTarget = { ...storyRequest, targetNames: ['有效', null] };
assert.equal(validateGameActionRequest(badTarget).ok, false);
const duplicateTargets = { ...storyRequest, targetNames: ['同一人物', '同一人物'] };
assert.equal(validateGameActionRequest(duplicateTargets).ok, false);

console.log('Game action contract: story, erotic and cruise routing, mode/source guards, and relationship-model non-interference — all passed.');
