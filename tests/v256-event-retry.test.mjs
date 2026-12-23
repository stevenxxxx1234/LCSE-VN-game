import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  assignDomainEventJournalSequences,
  createDomainEvent,
  getCommittedCommandRecords,
  mergeDomainEventRecords,
  setTransactionEventsStatus,
  validateDomainEventJournal,
} from '../.test-build/domain/domainEvent.js';
import { parseAuthoritativeEventJournal } from '../.test-build/domain/domainEventRecovery.js';
import {
  createGameCommand,
  fingerprintGameCommand,
  GameCommandExecutor,
} from '../.test-build/domain/gameCommand.js';

const journalSource = fs.readFileSync(fileURLToPath(new URL('../services/domainEventJournal.ts', import.meta.url)), 'utf8');
assert.match(journalSource, /normalizeDomainEventJournalOrder\(input\)/,
  'the production journal path must merge exact deliveries and normalize mixed sequence order before persistence');

const makeCommand = (eventId) => createGameCommand({
  commandType: 'world.advance',
  actorId: 'system',
  origin: 'world-clock:advance-and-simulate',
  parameters: { fromHours: 12, elapsedHours: 3, worldVersion: 4 },
  expectedWorldVersion: 4,
  commandId: 'world.advance:4:12:3',
  eventId,
  createdAt: 100,
});

const firstCommand = makeCommand('event-attempt-1');
const retryCommand = makeCommand('event-attempt-2');
const fingerprint = fingerprintGameCommand(firstCommand);
assert.equal(fingerprintGameCommand(retryCommand), fingerprint, 'retry event identity does not alter semantic command fingerprint');

const rolledBackAttempt = createDomainEvent({
  command: firstCommand,
  commandFingerprint: fingerprint,
  transactionId: 'tx-rolled-back',
  worldVersionBefore: 4,
  worldVersionAfter: 5,
  status: 'rolled_back',
  occurredAt: 101,
  result: { fromHours: 12, toHours: 15, attempt: 1 },
});
const pendingRetry = createDomainEvent({
  command: retryCommand,
  commandFingerprint: fingerprint,
  transactionId: 'tx-retry',
  worldVersionBefore: 4,
  worldVersionAfter: 5,
  status: 'pending',
  occurredAt: 102,
  result: { fromHours: 12, toHours: 15, attempt: 2 },
});

const attempts = mergeDomainEventRecords([rolledBackAttempt, pendingRetry]);
assert.equal(attempts.length, 2, 'same commandId retains distinct attempt eventIds');
assert.deepEqual(attempts.map(event => event.status), ['rolled_back', 'pending']);
assert.equal(validateDomainEventJournal({ schemaVersion: 1, events: attempts }), true, 'journal accepts same commandId only when semantic fingerprint is stable');
assert.equal(parseAuthoritativeEventJournal(JSON.stringify({ schemaVersion: 1, events: attempts })).length, 2,
  'startup journal parser retains both rollback and retry attempts');
assert.deepEqual(getCommittedCommandRecords(attempts), [], 'rolled back and pending attempts do not restore idempotency cache');

const committedRetry = setTransactionEventsStatus(attempts, 'tx-retry', 'committed');
assert.deepEqual(committedRetry.map(event => event.status), ['rolled_back', 'committed']);
const committedRecords = getCommittedCommandRecords(committedRetry);
assert.equal(committedRecords.length, 1, 'only the committed retry restores one command cache entry');
assert.equal(committedRecords[0].commandId, firstCommand.commandId);
assert.deepEqual(committedRecords[0].result, { fromHours: 12, toHours: 15, attempt: 2 });

const executor = new GameCommandExecutor();
executor.restoreCompleted(committedRecords);
assert.deepEqual(executor.getCompletedResult(retryCommand), {
  found: true,
  result: { fromHours: 12, toHours: 15, attempt: 2 },
}, 'restart hydration restores the committed retry result');

const duplicateDelivery = mergeDomainEventRecords([
  { ...pendingRetry, status: 'pending' },
  { ...pendingRetry, status: 'committed' },
]);
assert.equal(duplicateDelivery.length, 1, 'duplicate delivery of the same event attempt is merged');
assert.equal(duplicateDelivery[0].status, 'committed', 'duplicate delivery preserves the advanced lifecycle marker');
const hydratedDuplicateDelivery = parseAuthoritativeEventJournal(JSON.stringify({
  schemaVersion: 1,
  events: [
    { ...pendingRetry, status: 'pending' },
    { ...pendingRetry, status: 'committed' },
  ],
}));
assert.equal(hydratedDuplicateDelivery.length, 1,
  'startup hydration must merge exact duplicate event deliveries before strict envelope validation');
assert.equal(hydratedDuplicateDelivery[0].status, 'committed',
  'startup hydration must preserve the most advanced safe lifecycle status');
assert.throws(() => parseAuthoritativeEventJournal(JSON.stringify({
  schemaVersion: 1,
  events: [pendingRetry, { ...pendingRetry, resultSummary: { fromHours: 12, toHours: 77 } }],
})), /事实内容冲突/,
  'startup hydration must still fail closed for same eventId with conflicting immutable facts');
assert.throws(() => parseAuthoritativeEventJournal(JSON.stringify({
  schemaVersion: 1,
  events: [
    { ...pendingRetry, journalSequence: 4 },
    { ...pendingRetry, journalSequence: 5 },
  ],
})), /journalSequence 冲突/,
  'startup hydration must reject one event attempt with contradictory append positions');
const rollbackWinsStaleCommit = mergeDomainEventRecords([
  { ...pendingRetry, status: 'committed' },
  { ...pendingRetry, status: 'rolled_back' },
]);
assert.equal(rollbackWinsStaleCommit[0].status, 'rolled_back', 'rollback marker wins over a stale committed duplicate for the same attempt');
assert.throws(() => mergeDomainEventRecords([
  pendingRetry,
  { ...pendingRetry, resultSummary: { fromHours: 12, toHours: 99 } },
]), /事实内容冲突/, 'same eventId cannot silently carry different result facts');



const legacySequenced = assignDomainEventJournalSequences([
  { ...rolledBackAttempt },
  { ...pendingRetry },
]);
assert.deepEqual(legacySequenced.map(event => event.journalSequence), [1, 2],
  'legacy journal records receive sequence values in their persisted order');
const appendedSequence = assignDomainEventJournalSequences([
  { ...legacySequenced[0], journalSequence: 8 },
  { ...legacySequenced[1], journalSequence: 9 },
  { ...pendingRetry, eventId: 'event-attempt-3' },
]);
assert.deepEqual(appendedSequence.map(event => event.journalSequence), [8, 9, 10],
  'new journal records append above the existing sequence watermark');

// Same-millisecond records must retain append order; random event IDs are not a clock.
const sameTimeEarlier = { ...pendingRetry, eventId: 'z-event-id', occurredAt: 500, journalSequence: 41 };
const sameTimeLater = { ...pendingRetry, eventId: 'a-event-id', occurredAt: 500, journalSequence: 42,
  resultSummary: { fromHours: 12, toHours: 15, attempt: 3 } };
const orderedAttempts = mergeDomainEventRecords([sameTimeLater, sameTimeEarlier]);
assert.deepEqual(orderedAttempts.map(event => event.eventId), ['z-event-id', 'a-event-id'],
  'journal sequence, not lexical eventId, defines event order');
const committedSameTime = mergeDomainEventRecords([
  { ...sameTimeEarlier, status: 'committed' },
  { ...sameTimeLater, status: 'committed' },
]);
assert.deepEqual(getCommittedCommandRecords(committedSameTime)[0].result,
  { fromHours: 12, toHours: 15, attempt: 3 },
  'latest committed attempt is selected by journal order even when timestamps tie');
assert.equal(validateDomainEventJournal({ schemaVersion: 1, events: [
  { ...rolledBackAttempt }, { ...pendingRetry },
] }), true, 'legacy schema-1 events without journalSequence remain valid');
assert.equal(validateDomainEventJournal({ schemaVersion: 1, events: [
  { ...sameTimeEarlier, journalSequence: 7 },
  { ...sameTimeLater, journalSequence: 7 },
] }), false, 'journal sequence values must be unique across distinct events');
assert.throws(() => mergeDomainEventRecords([
  { ...sameTimeEarlier, journalSequence: 7 },
  { ...sameTimeLater, journalSequence: 7 },
]), /重复 journalSequence/, 'ambiguous event order is rejected');
assert.match(journalSource, /normalizeDomainEventJournalOrder\(input\)/,
  'journal uses a single canonicalizer to merge duplicate deliveries and assign safe monotonic append positions');

const conflictingCommand = createDomainEvent({
  command: createGameCommand({
    commandType: 'world.advance', actorId: 'system', origin: 'world-clock:advance-and-simulate',
    parameters: { fromHours: 12, elapsedHours: 4, worldVersion: 4 }, expectedWorldVersion: 4,
    commandId: firstCommand.commandId, eventId: 'event-conflicting-command', createdAt: 103,
  }),
  commandFingerprint: 'different-semantic-command', transactionId: 'tx-conflict',
  worldVersionBefore: 4, worldVersionAfter: 5, status: 'pending', occurredAt: 103,
});
assert.equal(validateDomainEventJournal({ schemaVersion: 1, events: [rolledBackAttempt, conflictingCommand] }), false,
  'same commandId with a different semantic fingerprint is invalid');
assert.throws(() => mergeDomainEventRecords([rolledBackAttempt, conflictingCommand]), /冲突 commandId/);

const collidingEventId = createDomainEvent({
  command: createGameCommand({
    commandType: 'world.advance', actorId: 'system', origin: 'test:event-id-collision',
    parameters: { fromHours: 20, elapsedHours: 1 }, expectedWorldVersion: 9,
    commandId: 'another-command', eventId: firstCommand.eventId, createdAt: 104,
  }),
  commandFingerprint: 'another-command-fingerprint', transactionId: 'tx-other',
  worldVersionBefore: 9, worldVersionAfter: 10, status: 'pending', occurredAt: 104,
});
assert.equal(validateDomainEventJournal({ schemaVersion: 1, events: [rolledBackAttempt, collidingEventId] }), false,
  'eventId remains globally unique across attempts and commands');
assert.throws(() => mergeDomainEventRecords([rolledBackAttempt, collidingEventId]), /冲突 eventId/);

console.log('V20.56 DomainEvent retry-attempt retention, lifecycle merge, conflict rejection, and restart idempotency tests passed.');
