import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createSingleFlightInitialization } from '../.test-build/services/startupInitializationGate.js';

const runOnce = createSingleFlightInitialization();
let runs = 0;
let release;
const delayed = new Promise(resolve => { release = resolve; });
const task = async () => {
  runs += 1;
  await delayed;
  return 'recovered';
};
const first = runOnce(task);
const second = runOnce(task);
assert.equal(first, second, 'concurrent startup callers must join the exact same promise');
assert.equal(runs, 0, 'initializer is scheduled once in the microtask queue');
await Promise.resolve();
assert.equal(runs, 1, 'initializer must execute exactly once');
release();
assert.equal(await first, 'recovered');
assert.equal(await second, 'recovered');
assert.equal(runs, 1);

const failedRunOnce = createSingleFlightInitialization();
let failedRuns = 0;
const failingTask = async () => {
  failedRuns += 1;
  throw new Error('recovery failed');
};
const failedFirst = failedRunOnce(failingTask);
const failedSecond = failedRunOnce(async () => { failedRuns += 1; return 'unsafe retry'; });
assert.equal(failedFirst, failedSecond, 'failed recovery callers must share one rejected promise');
await assert.rejects(failedFirst, /recovery failed/);
await assert.rejects(failedSecond, /recovery failed/);
assert.equal(failedRuns, 1, 'a failed recovery must not be retried concurrently in the same page');

const app = fs.readFileSync('App.tsx', 'utf8');
const entry = fs.readFileSync('index.tsx', 'utf8');
assert.match(entry, /<React\.StrictMode>/, 'the runtime is mounted under StrictMode');
assert.match(app, /runStartupInitializationOnce\(initializeApp\)/, 'startup recovery must use the process-wide single-flight gate');
assert.match(app, /if \(!startupReady\)/, 'game UI must remain gated until recovery finishes');
assert.doesNotMatch(app, /actionHandler\.restartGame\(\)/, 'render must never invoke a destructive world reset');
console.log('V20.73.0 startup single-flight and recovery-render-gate tests passed');
