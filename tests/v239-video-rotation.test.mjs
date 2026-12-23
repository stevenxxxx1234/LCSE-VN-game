import assert from 'node:assert/strict';
import {
  findSceneMatchingVideos,
  selectVideoForSceneAttempt,
  createSceneVideoLockKey,
} from '../.test-build/domain/sceneVideoMatcher.js';

const videos = [
  { id: 1, name: '办公室夜谈001.mp4' },
  { id: 2, name: '办公室亲密002.mp4' },
  { id: 3, name: '海边漫步003.mp4' },
  { id: 4, name: '森林小屋004.mp4' },
  { id: 5, name: '12345-ABCD.mp4' },
];

assert.deepEqual(findSceneMatchingVideos(videos, '她走进办公室，关上房门。').map(v => v.id), [1, 2],
  'at least two shared Han characters select a related filename without exact phrase matching');
assert.deepEqual(findSceneMatchingVideos([{ id: 8, name: '公司背景.mp4' }], '公园里的一段故事').map(v => v.id), [],
  'one shared Han character is insufficient');
assert.deepEqual(findSceneMatchingVideos([{ id: 8, name: '12345-ABCD.mp4' }], '12345 ABCD办公室').map(v => v.id), [],
  'digits and Latin characters do not count as Chinese matches');

// First and second selections can use related names and are randomized within that pool.
assert.equal(selectVideoForSceneAttempt(videos, '她走进办公室。', '', 0, [], () => 0).id, 1);
assert.equal(selectVideoForSceneAttempt(videos, '她走进办公室。', '', 0, [], () => 0.99).id, 2);
assert.equal(selectVideoForSceneAttempt(videos, '她走进办公室。', '', 1, [1], () => 0).id, 2,
  'the second similar-name lookup prefers another matched clip');
// The third selection stops searching by name and chooses from the whole collection.
assert.equal(selectVideoForSceneAttempt(videos, '她走进办公室。', '', 2, [1, 2], () => 0).id, 3,
  'third and later selections are random across the full collection');
// No related filename still plays a random collection clip rather than failing.
assert.equal(selectVideoForSceneAttempt(videos, '月光下的山谷。', '', 0, [], () => 0).id, 1);
assert.equal(selectVideoForSceneAttempt(videos, '月光下的山谷。', '', 0, [], () => 0.99).id, 5);
// A one-item media library can repeat instead of becoming unplayable.
assert.equal(selectVideoForSceneAttempt([{ id: 9, name: '唯一视频.mp4' }], '无关文本', '', 3, [9], () => 0).id, 9);

const sameA = createSceneVideoLockKey({ segmentId: 'a', sceneLocation: '云城公司办公室' });
const sameB = createSceneVideoLockKey({ segmentId: 'b', sceneLocation: '云城公司办公室' });
const other = createSceneVideoLockKey({ segmentId: 'c', sceneLocation: '云城海边' });
assert.equal(sameA, sameB, 'the same location stays a single scene session');
assert.notEqual(sameA, other, 'a location change starts a new scene session');
console.log('Erotic video matching, two-search cap, random fallback and rotation tests passed');
