import assert from 'node:assert/strict';
import { selectBestVideoForScene, scoreVideoForScene, createSceneVideoLockKey } from '../.test-build/domain/sceneVideoMatcher.js';
import { selectPortraitForNpc } from '../.test-build/domain/portraitAssignmentRules.js';

const videos = [
  { id: 8, name: '随机素材.mp4' },
  { id: 3, name: '公司办公室.mp4' },
  { id: 6, name: '大学教室.mp4' },
  { id: 9, name: '城市档案馆旧址.mp4' },
];
assert.equal(selectBestVideoForScene(videos, '她深夜走进办公室，关上门。')?.id, 3,
  'the scene text should match the uploaded filename without tags');
assert.equal(selectBestVideoForScene(videos, '正在大学教室里上课。')?.id, 6,
  'filename matching should work with Chinese scene names');
assert.equal(selectBestVideoForScene(videos, '她站在海边远眺。'), null,
  'no unrelated random fallback is allowed');
assert.ok(scoreVideoForScene({ name: '城市档案馆旧址.mp4' }, '准备进入市政档案馆旧址。') > 0);
assert.equal(selectBestVideoForScene([{ id: 1, name: '办公室.mp4', tags: ['雪山'] }], '办公室')?.id, 1,
  'legacy tag metadata must have no effect on selection');

const sameByLocationA = createSceneVideoLockKey({ segmentId: 'a', sceneLocation: '云城公司办公室' });
const sameByLocationB = createSceneVideoLockKey({ segmentId: 'b', sceneLocation: '云城公司办公室' });
const differentLocation = createSceneVideoLockKey({ segmentId: 'c', sceneLocation: '云城大学教室' });
assert.equal(sameByLocationA, sameByLocationB, 'the video remains locked through narration changes in one scene');
assert.notEqual(sameByLocationA, differentLocation, 'a true scene/location change unlocks the old clip');
const legacySceneA = createSceneVideoLockKey({ segmentId: 'a' });
const legacySceneB = createSceneVideoLockKey({ segmentId: 'b' });
assert.notEqual(legacySceneA, legacySceneB, 'without a stable location, different story segments must not inherit a previous scene lock');

const portraitAssets = [
  { id: 1, gender: 'male' }, { id: 2, gender: 'female' },
  { id: 3, gender: 'female' }, { id: 4, gender: 'male' },
];
const chosenA = selectPortraitForNpc('character-A', 'female', portraitAssets);
const chosenB = selectPortraitForNpc('character-A', 'female', portraitAssets);
assert.deepEqual(chosenA, chosenB, 'auto-selection must be deterministic for a stable CharacterId');
assert.equal(chosenA.gender, 'female', 'female NPCs must never receive male portrait pairs');
assert.equal(selectPortraitForNpc('character-A', 'male', portraitAssets).gender, 'male');
assert.equal(selectPortraitForNpc('character-A', 'female', []), null, 'an empty library must not fabricate assets');
assert.equal(selectPortraitForNpc('', 'male', portraitAssets), null, 'empty identity must not be assigned');
console.log('Video scene+filename locking and portrait library tests passed');
