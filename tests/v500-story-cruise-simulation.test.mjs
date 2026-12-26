import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/storyCruiseRules.js');
const planner = rules.planStoryCruiseTickSlices;
const policy = rules.STORY_CRUISE_RULESET_V1;

const check = (hours, expected) => assert.deepEqual(
  planner(hours).map(row => [row.index, row.hours, row.emitNarrativeWorldEvents]),
  expected,
);
check(1, [[0, 1, false]]);
check(23, [[0, 23, false]]);
check(24, [[0, 24, true]]);
check(25, [[0, 24, false], [1, 1, true]]);
check(48, [[0, 24, false], [1, 24, true]]);
check(49, [[0, 24, false], [1, 24, false], [2, 1, true]]);
check(24 * 360 * 15, [
  ...Array.from({ length: 15 * 360 - 1 }, (_, index) => [index, 24, false]),
  [15 * 360 - 1, 24, true],
]);
const maxPlan = planner(policy.maxDurationHours);
assert.equal(maxPlan.length, 20 * 360);
assert.ok(maxPlan.every(slice => Number.isSafeInteger(slice.hours) && slice.hours > 0 && slice.hours <= 24));
assert.equal(maxPlan.reduce((sum, slice) => sum + slice.hours, 0), policy.maxDurationHours);
assert.equal(maxPlan.filter(slice => slice.emitNarrativeWorldEvents).length, 1);
assert.equal(maxPlan.at(-1).emitNarrativeWorldEvents, true);
for (const invalid of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, policy.maxDurationHours + 1, Number.MAX_SAFE_INTEGER]) {
  assert.throws(() => planner(invalid), /STORY_CRUISE_DURATION_INVALID/u);
}

const screen = fs.readFileSync('components/GameScreen.tsx', 'utf8');
const actionSource = fs.readFileSync('services/actionHandler.ts', 'utf8');
const contractSource = fs.readFileSync('domain/gameActionContract.ts', 'utf8');
const workflowSource = fs.readFileSync('.github/workflows/verify-pre-01-02-technique.yml', 'utf8');
const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
assert.match(screen, /hoursToAdvance: cruiseHours/u,
  'the cruise request uses the existing user-selected time control, not a hard-coded four hours');
assert.match(screen, /const cruiseHours = getHoursFromInput\(\)/u);
assert.match(screen, /if \(isHalted\) return 0/u, '驻足模式的时间输入仍然返回零');
assert.match(screen, /maxDurationHours/u);
assert.match(screen, /disabled=\{isInteracting \|\| isHalted/u);
assert.match(actionSource, /planStoryCruiseTickSlices\(hoursToAdvance\)/u);
assert.match(actionSource, /executeStoryCruiseTickPlan\(cruiseTickSlices, cruiseRequestId[\s\S]*?advanceTimeAndWorld\(slice\.hours/u);
assert.match(actionSource, /executeStoryCruiseTickPlan\(cruiseTickSlices, cruiseRequestId/u,
  'the handler delegates ordered daily slices to the V501 executor');
assert.match(actionSource, /await advanceTimeAndWorld\(slice\.hours,\s*\{\s*commandId,/u,
  'each slice passes the executor-issued stable command ID into the authoritative world Tick');
assert.match(actionSource, /emitNarrativeWorldEvents: slice\.emitNarrativeWorldEvents/u);
assert.match(actionSource, /shouldEmitNarrativeWorldEvents = options\.emitNarrativeWorldEvents \?\? \(daysToAdvance > 0\)/u,
  'ordinary world advances keep the previous narrative world-event cadence by default');
assert.match(contractSource, /request\.actionKind === 'story-cruise'[\s\S]*?STORY_CRUISE_RULESET_V1\.maxDurationHours/u);
assert.match(workflowSource, /Run V500 PRE-11 long-span cruise planning and daily Tick orchestration/u);
assert.ok(packageJson.scripts['test:v500-story-cruise-simulation']);
console.log('V500 PRE-11 long-span cruise planning and daily Tick orchestration — PASS');
