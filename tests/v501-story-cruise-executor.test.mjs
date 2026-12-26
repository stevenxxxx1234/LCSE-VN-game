import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/storyCruiseRules.js');
const slices = rules.planStoryCruiseTickSlices(49);

const trace = [];
const first = await rules.executeStoryCruiseTickPlan(slices, 'v501-cruise-request', async (slice, commandId) => {
  trace.push({ index: slice.index, hours: slice.hours, emit: slice.emitNarrativeWorldEvents, commandId });
});
assert.equal(first.totalHours, 49);
assert.equal(first.completedSlices, 3);
assert.equal(first.worldEventsEmitted, true);
assert.deepEqual(trace, [
  { index: 0, hours: 24, emit: false, commandId: 'world.advance:cruise:v501-cruise-request:0' },
  { index: 1, hours: 24, emit: false, commandId: 'world.advance:cruise:v501-cruise-request:1' },
  { index: 2, hours: 1, emit: true, commandId: 'world.advance:cruise:v501-cruise-request:2' },
]);
assert.deepEqual(first.commandIds, trace.map(row => row.commandId));

// Replaying the same immutable plan with the same request ID yields identical keys.
const replayIds = [];
const replay = await rules.executeStoryCruiseTickPlan(slices, 'v501-cruise-request', async (_slice, commandId) => {
  replayIds.push(commandId);
});
assert.deepEqual(replay.commandIds, first.commandIds);
assert.deepEqual(replayIds, first.commandIds);

// A failed daily Tick stops the remaining slices and bubbles to the outer
// cruise TurnTransaction; the executor never reports an incomplete plan as success.
const attempted = [];
await assert.rejects(
  rules.executeStoryCruiseTickPlan(slices, 'v501-cruise-failure', async (slice) => {
    attempted.push(slice.index);
    if (slice.index === 1) throw new Error('injected-world-tick-failure');
  }),
  /injected-world-tick-failure/u,
);
assert.deepEqual(attempted, [0, 1]);

for (const bad of [
  { slices: [], requestId: 'valid' },
  { slices, requestId: '' },
  { slices, requestId: '../invalid' },
  { slices, requestId: 'x'.repeat(129) },
  { slices: [{ ...slices[0], index: 1 }, ...slices.slice(1)], requestId: 'valid' },
  { slices: [{ ...slices[0], emitNarrativeWorldEvents: true }, ...slices.slice(1)], requestId: 'valid' },
  { slices: [{ ...slices[0], hours: 25 }, ...slices.slice(1)], requestId: 'valid' },
]) {
  await assert.rejects(
    rules.executeStoryCruiseTickPlan(bad.slices, bad.requestId, async () => {}),
    /STORY_CRUISE_EXECUTION_(INPUT|PLAN)_INVALID/u,
  );
}

const action = fs.readFileSync('services/actionHandler.ts', 'utf8');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const workflow = fs.readFileSync('.github/workflows/verify-pre-01-02-technique.yml', 'utf8');
assert.match(action, /beginTurnTransaction\('cruise'\)[\s\S]*?executeStoryCruiseTickPlan\(cruiseTickSlices[\s\S]*?commitTurnTransaction\(transactionId\)[\s\S]*?rollbackTurnTransaction\(transactionId\)/u);
assert.match(action, /executeStoryCruiseTickPlan\(cruiseTickSlices, cruiseRequestId, async \(slice, commandId\)/u);
assert.match(action, /await advanceTimeAndWorld\(slice\.hours, \{\s*commandId,/u);
assert.ok(pkg.scripts['test:v501-story-cruise-sequential-executor']);
assert.match(workflow, /Run V501 PRE-11 sequential cruise execution and retry keys/u);
console.log('V501 PRE-11 sequential cruise execution, replay-key and fail-stop invariants — PASS');
