import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const commands = require('../.test-build/domain/gameCommand.js');

function makeCommand(commandId, expectedWorldVersion, parameters = { operation: 'async-test' }) {
  return commands.createGameCommand({
    commandType: 'character.update',
    commandId,
    eventId: `evt:${commandId}`,
    actorId: 'player',
    targetId: null,
    expectedWorldVersion,
    expectedEntityVersion: null,
    origin: 'v434-async-command-test',
    createdAt: 100,
    parameters,
  });
}

let worldVersion = 7;
let observerCount = 0;
let observerResult;
const executor = new commands.GameCommandExecutor();
executor.setCommitObserver(notice => {
  observerCount += 1;
  observerResult = notice.result;
});
const context = {
  getWorldVersion: () => worldVersion,
  getEntityVersion: () => undefined,
  incrementWorldVersion: () => { worldVersion += 1; },
};

let releaseFirst;
const firstGate = new Promise(resolve => { releaseFirst = resolve; });
let handlerCalls = 0;
const command = makeCommand('cmd:v434:async-single-flight', 7);
const firstPromise = executor.executeAsync(command, context, async () => {
  handlerCalls += 1;
  await firstGate;
  return { changed: true, committedValue: 42 };
});

// The handler is pending. No world-version increment, completion record or
// commit-observer notification may be published before its awaited writes end.
await Promise.resolve();
assert.equal(handlerCalls, 1);
assert.equal(worldVersion, 7);
assert.equal(observerCount, 0);
assert.equal(executor.getCompletedResult(command).found, false);

const concurrentReplay = executor.executeAsync(command, context, async () => {
  handlerCalls += 1;
  return { changed: false };
});
await assert.rejects(
  executor.executeAsync(makeCommand('cmd:v434:async-single-flight', 7, { operation: 'conflicting-payload' }), context, async () => {
    handlerCalls += 1;
    return {};
  }),
  commands.GameCommandConflictError,
);
assert.equal(handlerCalls, 1, 'same-ID conflicting payload must fail before running another handler');

releaseFirst();
const [firstResult, concurrentResult] = await Promise.all([firstPromise, concurrentReplay]);
assert.deepEqual(firstResult, { changed: true, committedValue: 42 });
assert.deepEqual(concurrentResult, firstResult);
assert.equal(worldVersion, 8);
assert.equal(observerCount, 1);
assert.deepEqual(observerResult, firstResult);
assert.equal(executor.getCompletedResult(command).found, true);
assert.deepEqual(await executor.executeAsync(command, context, async () => {
  handlerCalls += 1;
  return { changed: false };
}), firstResult);
assert.equal(handlerCalls, 1, 'committed async replay does not re-run the handler');

// Failed awaited work never becomes a completed command and never increments
// the version. The same stable command may be retried after rollback.
const failingCommand = makeCommand('cmd:v434:async-failure-retry', 8);
await assert.rejects(executor.executeAsync(failingCommand, context, async () => {
  throw new Error('simulated async transaction failure');
}), /simulated async transaction failure/);
assert.equal(worldVersion, 8);
assert.equal(executor.getCompletedResult(failingCommand).found, false);
assert.equal(observerCount, 1);

const retryResult = await executor.executeAsync(failingCommand, context, async () => ({
  changed: true,
  retried: true,
}));
assert.deepEqual(retryResult, { changed: true, retried: true });
assert.equal(worldVersion, 9);
assert.equal(observerCount, 2);
assert.deepEqual(observerResult, retryResult);

// A stale expected version is rejected before the asynchronous handler is invoked.
let staleHandlerCalls = 0;
await assert.rejects(executor.executeAsync(
  makeCommand('cmd:v434:stale', 8),
  context,
  async () => { staleHandlerCalls += 1; return {}; },
), commands.GameCommandConflictError);
assert.equal(staleHandlerCalls, 0);

// The established synchronous execution contract remains intact.
const syncCommand = makeCommand('cmd:v434:sync-compat', 9);
assert.deepEqual(executor.execute(syncCommand, context, () => ({ changed: true, sync: true })), {
  changed: true, sync: true,
});
assert.equal(worldVersion, 10);

console.log('V434 async GameCommand waits for authoritative work, single-flights identical retries, journals only resolved results, and preserves synchronous compatibility — PASS');
