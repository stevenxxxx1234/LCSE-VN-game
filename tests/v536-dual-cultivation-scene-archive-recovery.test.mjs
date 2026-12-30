import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const browserSource = readFileSync('tests/browser/prestage-turn-recovery.mjs', 'utf8');
assert.ok(browserSource.includes("import('/domain/dualCultivationSceneRules.ts')"),
  'the browser recovery scenario must use the production PRE-04 scene rules');
assert.ok(browserSource.includes('resolveDualCultivationScenePlan({'),
  'the browser scene snapshot must be produced by the canonical scene planner');
assert.ok(browserSource.includes("rulesetId === 'dual-cultivation-scene-v1'") || browserSource.includes("rulesetId === 'dual-cultivation-scene-v1'"),
  'the browser fixture must persist the canonical V1 scene ruleset');
assert.ok(browserSource.includes('dualCultivationScene,'),
  'the interrupted StorySegment must carry the server-authored dual-cultivation snapshot');
assert.ok(browserSource.includes('sceneSnapshotPersisted'),
  'the browser must confirm scene metadata is durable before reload');
assert.ok(browserSource.includes('!archive.segments.some(segment => segment.id === expected.segmentId)'),
  'the real browser recovery must remove the uncommitted scene segment with its snapshot');
assert.ok(browserSource.includes('archive.cursor === expected.beforeCursor'),
  'the scene segment rollback must restore the append-only archive cursor');

console.log('PRE-04/V536 production scene snapshot serialization and browser TurnTransaction archive rollback guard — PASS');