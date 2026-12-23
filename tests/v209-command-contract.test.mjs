import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const commands = require('../.test-build/domain/gameCommand.js');

function makeCommand(parameters) {
  return commands.createGameCommand({
    commandType: 'character.update',
    commandId: 'cmd-v209-stable-fingerprint',
    eventId: 'evt-v209-stable-fingerprint',
    actorId: 'player',
    targetId: 'char_target_12345678',
    expectedWorldVersion: 7,
    expectedEntityVersion: 3,
    origin: 'v209-command-test',
    createdAt: 100,
    parameters,
  });
}

// Object property insertion order must not change the semantic command identity.
const orderedA = makeCommand({ fields: ['description', 'motivation'], patch: { a: 1, b: { x: true, y: 'text' } } });
const orderedB = makeCommand({ patch: { b: { y: 'text', x: true }, a: 1 }, fields: ['description', 'motivation'] });
assert.equal(commands.fingerprintGameCommand(orderedA), commands.fingerprintGameCommand(orderedB));
assert.equal(commands.validateGameCommand(orderedA).ok, true);
assert.equal(commands.validateGameCommand(orderedB).ok, true);

// Replaying a committed command with reordered but equivalent keys is idempotent.
const executor = new commands.GameCommandExecutor();
let applied = 0;
const context = {
  getWorldVersion: () => 7,
  getEntityVersion: () => 3,
  incrementWorldVersion: () => {},
};
const first = executor.execute(orderedA, context, () => { applied += 1; return { changed: true }; });
const replay = executor.execute(orderedB, context, () => { applied += 1; return { changed: true }; });
assert.deepEqual(replay, first);
assert.equal(applied, 1, 'canonical fingerprint must prevent duplicate execution');

// Reuse with a materially different value must still fail closed.
assert.throws(
  () => executor.execute(makeCommand({ fields: ['description'], patch: { a: 2 } }), context, () => { applied += 1; }),
  commands.GameCommandConflictError,
);
assert.equal(applied, 1);

// Unsupported JS values cannot enter commands that must be journaled and replayed.
const cyclic = {}; cyclic.self = cyclic;
for (const parameters of [
  cyclic,
  { value: Number.NaN },
  { value: Number.POSITIVE_INFINITY },
  { value: undefined },
  { value: new Date(0) },
  { value: 1n },
  { values: [, 'sparse'] },
]) {
  assert.equal(commands.validateGameCommand(makeCommand(parameters)).ok, false);
}
const getterPayload = {};
Object.defineProperty(getterPayload, 'danger', { enumerable: true, get() { throw new Error('getter must not execute'); } });
const hostileProxy = new Proxy({}, { getPrototypeOf() { throw new Error('proxy must be rejected'); } });
const hiddenProperty = {};
Object.defineProperty(hiddenProperty, 'hidden', { enumerable: false, value: 'not in JSON' });
const arrayGetter = [];
const arrayWithExtra = ['value'];
arrayWithExtra.extra = 'not part of JSON array semantics';
Object.defineProperty(arrayGetter, '0', { enumerable: true, get() { throw new Error('array getter must not execute'); } });
arrayGetter.length = 1;
assert.equal(commands.validateGameCommand(makeCommand(getterPayload)).ok, false);
assert.equal(commands.validateGameCommand(makeCommand(hostileProxy)).ok, false);
assert.equal(commands.validateGameCommand(makeCommand(hiddenProperty)).ok, false);
assert.equal(commands.validateGameCommand(makeCommand({ values: arrayGetter })).ok, false);
assert.equal(commands.validateGameCommand(makeCommand({ values: arrayWithExtra })).ok, false);

const deeplyNested = { value: {} };
let cursor = deeplyNested;
for (let i = 0; i < 35; i += 1) { cursor.next = {}; cursor = cursor.next; }
assert.equal(commands.validateGameCommand(makeCommand(deeplyNested)).ok, false);
assert.throws(() => commands.fingerprintGameCommand(makeCommand(cyclic)), TypeError);

// Failed preconditions must not run mutation-side effects (e.g. releasing media URLs).
let mutationEffects = 0;
const staleExecutor = new commands.GameCommandExecutor();
assert.throws(() => staleExecutor.execute(orderedA, {
  ...context,
  getWorldVersion: () => 8,
}, () => { mutationEffects += 1; }), commands.GameCommandConflictError);
assert.equal(mutationEffects, 0, 'stale command must not run mutation or post-commit cleanup');

console.log('V20.9 GameCommand contract: canonical fingerprints, JSON-safe payloads, deterministic idempotency, conflict rejection, and precondition side-effect isolation — all passed.');
