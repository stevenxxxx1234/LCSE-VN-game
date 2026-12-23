import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js');
const Module = require('node:module');
require.extensions['.ts'] = (mod, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  mod._compile(compiled, filename);
};

const { createGameCommand, fingerprintGameCommand } = require('../domain/gameCommand.ts');
const { createDomainEvent, normalizeDomainEventJournalOrder } = require('../domain/domainEvent.ts');
const command = createGameCommand({
  commandType: 'world.advance', actorId: 'system', origin: 'test:journal-duplicate-hydration',
  parameters: { fromHours: 12, elapsedHours: 3, worldVersion: 4 }, expectedWorldVersion: 4,
  commandId: 'journal-duplicate-hydration-command', eventId: 'journal-duplicate-hydration-event', createdAt: 100,
});
const fingerprint = fingerprintGameCommand(command);
const base = createDomainEvent({ command, commandFingerprint: fingerprint, transactionId: 'journal-hydration-tx',
  worldVersionBefore: 4, worldVersionAfter: 5, status: 'pending', occurredAt: 101,
  result: { fromHours: 12, toHours: 15 },
});
const committedDuplicate = { ...base, status: 'committed', journalSequence: 1 };
const raw = JSON.stringify({ schemaVersion: 1, events: [base, committedDuplicate] });

const makeEvent = (id, occurredAt, journalSequence) => ({
  ...base,
  eventId: `${id}-event`,
  commandId: `${id}-command`,
  commandFingerprint: `${id}-fingerprint`,
  occurredAt,
  ...(journalSequence === undefined ? {} : { journalSequence }),
});

// Legacy prefix followed by numbered suffix: the numbered sequence controls
// the new suffix; timestamps are deliberately skewed to ensure persisted append order, not
// wall-clock time, controls the legacy prefix and sequence controls the suffix.
const legacyPrefix = makeEvent('legacy-prefix', 900, undefined);
const legacyPrefixEarlierClock = makeEvent('legacy-prefix-earlier-clock', 10, undefined);
const numberedSuffixA = makeEvent('numbered-suffix-a', 10, 8);
const numberedSuffixB = makeEvent('numbered-suffix-b', 5, 12);
const normalizedLegacyPrefix = normalizeDomainEventJournalOrder([
  legacyPrefix, legacyPrefixEarlierClock, numberedSuffixA, numberedSuffixB,
]);
assert.deepEqual(normalizedLegacyPrefix.map(event => event.eventId), [
  'legacy-prefix-event', 'legacy-prefix-earlier-clock-event', 'numbered-suffix-a-event', 'numbered-suffix-b-event',
], 'legacy stored array order outranks wall-clock time when timestamps move backwards');
assert.deepEqual(normalizedLegacyPrefix.map(event => event.journalSequence), [1, 2, 3, 4]);

// Numbered prefix followed by unnumbered tail: this is a normal append during
// a recovery window. Keep prior positions and place the tail after max(seq).
const numberedPrefix = makeEvent('numbered-prefix', 500, 5);
const unnumberedTail = makeEvent('unnumbered-tail', 1, undefined);
const normalizedNumberedPrefix = normalizeDomainEventJournalOrder([
  numberedPrefix, unnumberedTail,
]);
assert.deepEqual(normalizedNumberedPrefix.map(event => event.eventId), [
  'numbered-prefix-event', 'unnumbered-tail-event',
]);
assert.deepEqual(normalizedNumberedPrefix.map(event => event.journalSequence), [5, 6]);

// A sequence/unsequenced/sequence interleave has no reliable append order.
assert.throws(() => normalizeDomainEventJournalOrder([
  makeEvent('interleave-a', 1, 1),
  makeEvent('interleave-b', 2, undefined),
  makeEvent('interleave-c', 3, 2),
]), /混合序号记录交错/);

// Duplicate delivery where only one copy has a sequence should retain that
// authoritative sequence instead of generating a new position.
const duplicateWithoutSequence = makeEvent('duplicate-sequence', 1, undefined);
const duplicateWithSequence = { ...duplicateWithoutSequence, journalSequence: 9, status: 'committed' };
const normalizedDuplicateSequence = normalizeDomainEventJournalOrder([
  duplicateWithoutSequence, duplicateWithSequence,
]);
assert.equal(normalizedDuplicateSequence.length, 1);
assert.equal(normalizedDuplicateSequence[0].journalSequence, 9);
assert.equal(normalizedDuplicateSequence[0].status, 'committed');

let persisted = null;
const idbStorage = {
  async getItem(key) {
    assert.equal(key, 'visualNovelDomainEventJournal_v1');
    return raw;
  },
  async setItem(key, value) {
    assert.equal(key, 'visualNovelDomainEventJournal_v1');
    persisted = value;
  },
  async removeItem() { throw new Error('unexpected journal delete'); },
};
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === './persistentStorage' || request === '../services/persistentStorage') return { idbStorage };
  return originalLoad.call(this, request, parent, isMain);
};

const journal = require('../services/domainEventJournal.ts');
await journal.hydrateDomainEventJournal();
await journal.flushDomainEventJournal();
const snapshot = journal.getDomainEventJournalReadSnapshot();
assert.equal(snapshot.readiness.ready, true);
assert.equal(snapshot.journal.events.length, 1, 'hydration must deduplicate identical persisted event delivery');
assert.equal(snapshot.journal.events[0].status, 'committed', 'committed lifecycle status must survive duplicate merge');
assert.equal(snapshot.journal.events[0].journalSequence, 1, 'merge-before-sequence-allocation must preserve an existing sequence on a duplicate delivery');
assert.ok(persisted, 'successful normalization should persist the canonical journal');
const persistedEnvelope = JSON.parse(persisted);
assert.equal(persistedEnvelope.events.length, 1);
assert.equal(persistedEnvelope.events[0].status, 'committed');
console.log('V368 production DomainEventJournal hydration: duplicate-delivery merge, mixed legacy/numbered sequence preservation, committed idempotency restore, canonical persistence and readiness passed.');
Module._load = originalLoad;
