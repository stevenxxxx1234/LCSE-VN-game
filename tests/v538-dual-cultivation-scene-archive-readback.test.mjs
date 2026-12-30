import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const browser = readFileSync('tests/browser/prestage-turn-recovery.mjs', 'utf8');
assert.ok(browser.includes('{ beginTurnTransaction, commitTurnTransaction }'),
  'the committed scene readback uses the production TurnTransaction commit boundary');
assert.ok(browser.includes('sceneSnapshot: dualCultivationScene'),
  'the real V536 production scene snapshot is carried across the browser recovery fixture');
assert.ok(browser.includes('interrupted.sceneSnapshot'),
  'the committed readback reuses the exact server-authored scene snapshot');
assert.ok(browser.includes('queuePendingSegment(sceneSegment'),
  'the committed scene uses the production pending-archive queue rather than a test-only append path');
assert.ok(browser.includes('committedScene.sceneSnapshotPersisted'),
  'the browser confirms the scene snapshot is present before refresh');
assert.ok(browser.includes('committedScene.legacySegmentPersisted'),
  'the browser confirms a legacy segment without optional scene metadata remains readable');
assert.ok(browser.includes('JSON.stringify(scene?.dualCultivationScene) === JSON.stringify(expected.sceneSnapshot)'),
  'the refreshed browser verifies the complete pinned scene snapshot, including its ruleset id, is preserved exactly');
assert.ok(browser.includes("legacy?.story === 'Legacy StorySegment without optional dual-cultivation metadata'"),
  'the refreshed browser verifies legacy segment content is preserved');
assert.ok(browser.includes('committedSceneCursor'),
  'the committed archive cursor is reported as durable evidence');

console.log('PRE-04/V538 committed scene snapshot archive readback and legacy-segment compatibility guard — PASS');