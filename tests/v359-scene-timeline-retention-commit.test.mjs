import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ensureCharacterActivityTimeline,
  appendRecordedCharacterEvent,
  appendCharacterSceneEntry,
  appendCharacterSceneEntryWithResult,
  isCharacterSceneTimelineReadbackConsistent,
} from '../.test-build/domain/characterTimelineRules.js';

const character = {
  characterId: 'char_53134af2-4daa-4de4-828c-2664c0fb70ca',
  name: '时间线边界测试角色', gender: '男性', age: 30, ageInDays: 10950, lifespanDays: 30000,
  description: '', personalityTraitsText: '', preferences: { text: '', isLocked: false },
  location: { countryName: '测试国', cityName: '测试城' }, professions: [], assets: {}, skills: [], stats: [], attributes: [],
  affinities: [], relationships: [], equipment: {}, isFollowed: false,
};

const baseTimeline = ensureCharacterActivityTimeline(character, 20000);
const sceneInput = {
  characterId: character.characterId, worldHour: 5000, segmentId: 'scene-overflow-1',
  mode: 'story', story: '这是一段已经通过校验、等待提交的剧情正文。',
};

// Ordinary append below capacity must retain the new scene.
let belowCapacity = baseTimeline;
for (let i = 0; i < 239; i++) {
  belowCapacity = appendRecordedCharacterEvent(belowCapacity, {
    characterId: character.characterId, worldHour: 100 + i, title: `事件${i}`,
    description: `已确认事件${i}`, sourceRef: `below-capacity-${i}`,
  });
}
const retained = appendCharacterSceneEntryWithResult(belowCapacity, { ...sceneInput, segmentId: 'scene-retained' });
assert.equal(retained.status, 'retained');
assert.equal(retained.timeline.entries.length, 240);
assert.ok(retained.timeline.entries.some(row => row.id === retained.entryId));
assert.equal(retained.timeline.droppedEvidenceCount, 0);
assert.equal(isCharacterSceneTimelineReadbackConsistent(retained, structuredClone(retained.timeline)), true);
assert.equal(isCharacterSceneTimelineReadbackConsistent(retained, belowCapacity), false, 'a missing in-memory update remains a real failure');

// All three existing scene-flow entry points retain their own mode metadata.
for (const mode of ['story', 'interaction', 'cruise']) {
  const modeResult = appendCharacterSceneEntryWithResult(baseTimeline, {
    ...sceneInput, segmentId: `mode-${mode}`, mode,
  });
  assert.equal(modeResult.status, 'retained');
  const row = modeResult.timeline.entries.find(entry => entry.id === modeResult.entryId);
  assert.ok(row);
  assert.equal(row.title, mode === 'interaction' ? '已提交互动场景'
    : mode === 'cruise' ? '已提交巡航剧情场景' : '已提交剧情场景');
}

// Critical reproduction: 240 higher-priority recorded events + one scene.
// The existing evidence policy correctly drops the lower-priority new scene.
let fullWithEvents = baseTimeline;
for (let i = 0; i < 240; i++) {
  fullWithEvents = appendRecordedCharacterEvent(fullWithEvents, {
    characterId: character.characterId, worldHour: 100 + i, title: `重要事件${i}`,
    description: `已确认世界事件${i}`, sourceRef: `full-capacity-${i}`,
  });
}
assert.equal(fullWithEvents.entries.length, 240);
const evicted = appendCharacterSceneEntryWithResult(fullWithEvents, sceneInput);
assert.equal(evicted.status, 'dropped_by_retention');
assert.equal(evicted.timeline.entries.length, 240);
assert.equal(evicted.timeline.droppedEvidenceCount, fullWithEvents.droppedEvidenceCount + 1);
assert.equal(evicted.timeline.entries.some(row => row.id === evicted.entryId), false);
assert.equal(evicted.timeline.entries.every(row => row.kind === 'recorded_event'), true,
  'the established evidence-priority policy must remain unchanged');
assert.equal(isCharacterSceneTimelineReadbackConsistent(evicted, structuredClone(evicted.timeline)), true,
  'a policy-approved eviction is a successful timeline update, not a failed scene commit');
assert.equal(isCharacterSceneTimelineReadbackConsistent(evicted, fullWithEvents), false,
  'if the character store did not receive the expected dropped-evidence counter/update, fail closed');

// The scene remains in the authoritative story-history path; timeline eviction
// only affects the bounded character evidence projection.
const gameStore = readFileSync('stores/useGameStore.ts', 'utf8');
assert.match(gameStore, /const MAX_STORY_SEGMENTS = 80/);
assert.match(gameStore, /state\.storyHistory, segment/);

// The legacy API remains compatible for all other callers.
const legacy = appendCharacterSceneEntry(belowCapacity, { ...sceneInput, segmentId: 'legacy-api' });
assert.ok(legacy.entries.some(row => row.id === `scene:${character.characterId}:legacy-api`));

// Stable duplicate submission is idempotent.
const duplicate = appendCharacterSceneEntryWithResult(retained.timeline, { ...sceneInput, segmentId: 'scene-retained' });
assert.equal(duplicate.status, 'already_present');
assert.equal(duplicate.timeline, retained.timeline);
assert.equal(isCharacterSceneTimelineReadbackConsistent(duplicate, structuredClone(duplicate.timeline)), true);
const duplicateLegacyReadback = { ...structuredClone(duplicate.timeline), legacyUnknownField: 'keep-existing-compatible' };
assert.equal(isCharacterSceneTimelineReadbackConsistent(duplicate, duplicateLegacyReadback), true,
  'idempotent no-op must not fail because raw legacy state has unrelated extension fields');

// Invalid data is not mistaken for policy eviction.
const invalid = appendCharacterSceneEntryWithResult(baseTimeline, { ...sceneInput, worldHour: Number.NaN });
assert.equal(invalid.status, 'invalid_input');
assert.equal(isCharacterSceneTimelineReadbackConsistent(invalid, baseTimeline), false);

// Detect unexpected extra/missing rows, changed evidence and counter drift.
const corrupt = structuredClone(retained.timeline);
corrupt.entries[0].description = '意外被改写';
assert.equal(isCharacterSceneTimelineReadbackConsistent(retained, corrupt), false);
const counterDrift = structuredClone(evicted.timeline);
counterDrift.droppedEvidenceCount += 1;
assert.equal(isCharacterSceneTimelineReadbackConsistent(evicted, counterDrift), false);

// Integration guards: commit path distinguishes retention outcomes; actual store
// readback is still mandatory; transaction/persistence files remain untouched.
const actionHandler = readFileSync('services/actionHandler.ts', 'utf8');
assert.match(actionHandler, /appendCharacterSceneEntryWithResult/);
assert.match(actionHandler, /isCharacterSceneTimelineReadbackConsistent/);
assert.match(actionHandler, /剧情场景时间线内存回读失败/);
assert.doesNotMatch(actionHandler, /剧情场景时间线回读失败：角色 .*未持久化/);
const functionStart = actionHandler.indexOf('function recordCommittedSceneTimeline(');
const functionEnd = actionHandler.indexOf('\nasync function processNarrativeAction', functionStart);
assert.ok(functionStart >= 0 && functionEnd > functionStart);
const recorder = actionHandler.slice(functionStart, functionEnd);
assert.match(recorder, /\): string\[\]/);
assert.match(recorder, /result\.status === 'invalid_input'/);
assert.match(recorder, /retentionOutcome: result\.status/);
assert.match(recorder, /isCharacterSceneTimelineReadbackConsistent\(result, readback\?\.activityTimeline\)/);
assert.ok(recorder.indexOf('_internal_updateCharacter') < recorder.indexOf('isCharacterSceneTimelineReadbackConsistent'));
assert.ok(actionHandler.indexOf('recordCommittedSceneTimeline(segmentWithId') < actionHandler.indexOf('_addStorySegment(segmentWithId)', actionHandler.indexOf('recordCommittedSceneTimeline(segmentWithId')),
  'the accepted scene is still appended only after character timeline update/readback');

console.log('V359 scene timeline retention/commit tests passed.');
