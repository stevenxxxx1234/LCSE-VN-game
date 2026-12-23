import assert from 'node:assert/strict';
import path from 'node:path';
const root = process.cwd();
const { createGameCommand, GameCommandExecutor, fingerprintGameCommand } = await import(path.join(root, '.test-build/domain/gameCommand.js'));
const { createDomainEvent, setTransactionEventsStatus, getCommittedCommandRecords, mergeDomainEventRecords, reconcileDomainEventStatuses } = await import(path.join(root, '.test-build/domain/domainEvent.js'));
const { buildRelationshipJournalEvidenceAudit } = await import(path.join(root, '.test-build/domain/relationshipJournalEvidence.js'));

const executor = new GameCommandExecutor();
const makeEvent = (command, tx, before, after, status = 'pending') => createDomainEvent({
  command, commandFingerprint: fingerprintGameCommand(command), transactionId: tx,
  worldVersionBefore: before, worldVersionAfter: after, status,
  result: { ok: true },
});
const childRelationship = createGameCommand({
  commandType: 'relationship.set', actorId: 'char_aaaaaaaa', targetId: 'char_bbbbbbbb',
  origin: 'relationship:sync-pair', expectedWorldVersion: 40,
  parameters: { aCharacterId: 'char_aaaaaaaa', bCharacterId: 'char_bbbbbbbb', tags: ['同伴'] },
  commandId: 'pair-command-1', eventId: 'pair-event-1', createdAt: 1,
});
const nestedA = createGameCommand({
  commandType: 'character.update', actorId: 'char_aaaaaaaa', targetId: 'char_aaaaaaaa',
  origin: 'relationship:pair-a', expectedWorldVersion: 41,
  parameters: { fields: ['relationships', 'affinities'] },
  commandId: 'pair-command-a', eventId: 'pair-event-a', createdAt: 2,
});
const nestedB = createGameCommand({
  commandType: 'character.update', actorId: 'char_bbbbbbbb', targetId: 'char_bbbbbbbb',
  origin: 'relationship:pair-b', expectedWorldVersion: 42,
  parameters: { fields: ['relationships', 'affinities'] },
  commandId: 'pair-command-b', eventId: 'pair-event-b', createdAt: 3,
});
const pending = [makeEvent(childRelationship, 'tx-rollback', 40, 41), makeEvent(nestedA, 'tx-rollback', 41, 42), makeEvent(nestedB, 'tx-rollback', 42, 43)];
const rolledBack = setTransactionEventsStatus(pending, 'tx-rollback', 'rolled_back');
assert.deepEqual(rolledBack.map(event => event.status), ['rolled_back', 'rolled_back', 'rolled_back']);
assert.deepEqual(getCommittedCommandRecords(rolledBack), [], 'rolled-back relationship.set and both Character updates must not restore idempotency cache');
executor.restoreCompleted(getCommittedCommandRecords(rolledBack));
assert.equal(executor.getCompletedResult(childRelationship).found, false);

// A retry after rollback is a distinct event attempt but the same semantic command.
const retry = createGameCommand({
  commandType: 'relationship.set', actorId: 'char_aaaaaaaa', targetId: 'char_bbbbbbbb',
  origin: 'relationship:sync-pair', expectedWorldVersion: 90,
  parameters: { aCharacterId: 'char_aaaaaaaa', bCharacterId: 'char_bbbbbbbb', tags: ['同伴'] },
  commandId: 'pair-command-1', eventId: 'pair-event-2', createdAt: 4,
});
assert.equal(fingerprintGameCommand(retry), fingerprintGameCommand(childRelationship));
const retryCommitted = setTransactionEventsStatus([makeEvent(retry, 'tx-retry', 90, 91)], 'tx-retry', 'committed');
const recovered = getCommittedCommandRecords([...rolledBack, ...retryCommitted]);
assert.equal(recovered.length, 1);
assert.equal(recovered[0].commandId, 'pair-command-1');
executor.restoreCompleted(recovered);
assert.equal(executor.getCompletedResult(retry).found, true);

// A commit-marker failure may need to demote a previously committed journal event
// after the snapshot is restored. The current status transition explicitly permits it.
const demoted = setTransactionEventsStatus(retryCommitted, 'tx-retry', 'rolled_back');
assert.equal(demoted[0].status, 'rolled_back');
assert.deepEqual(getCommittedCommandRecords(demoted), []);

// Crash recovery resolves pending events from the durable snapshot status.
assert.equal(reconcileDomainEventStatuses(pending, new Map([['tx-rollback', 'restoring']]))[0].status, 'rolled_back');
assert.equal(reconcileDomainEventStatuses(pending, new Map([['tx-rollback', 'committed']]))[0].status, 'committed');

// Duplicate delivery of the same attempt can advance pending -> rolled_back,
// while preserving distinct retry attempts under a reused commandId.
const merged = mergeDomainEventRecords([pending[0], rolledBack[0], ...retryCommitted]);
assert.deepEqual(merged.map(event => event.status), ['rolled_back', 'committed']);
const projectionEvent = createDomainEvent({
  command: createGameCommand({ commandType: 'relationship.set', actorId: 'char_aaaaaaaa', targetId: 'char_bbbbbbbb',
    origin: 'relationship:project-changed-affinity-directions', expectedWorldVersion: 100,
    parameters: { changedPairCount: 1, changes: [{ aToB: 12 }] }, commandId: 'projection-1', eventId: 'projection-event-1', createdAt: 5 }),
  commandFingerprint: 'projection-fingerprint', transactionId: 'tx-projection',
  worldVersionBefore: 100, worldVersionAfter: 101, status: 'committed',
});
const formalEvent = createDomainEvent({
  command: childRelationship, commandFingerprint: fingerprintGameCommand(childRelationship),
  transactionId: 'tx-formal', worldVersionBefore: 40, worldVersionAfter: 41, status: 'committed',
});
const crosswalk = buildRelationshipJournalEvidenceAudit([projectionEvent, formalEvent]);
assert.deepEqual(crosswalk.records.map(row => row.evidenceKind), ['RELATIONSHIP_AFFINITY_PROJECTION', 'FORMAL_RELATION_SET']);
assert.equal(crosswalk.coverage.hasPerEdgeBeforeAfterHistory, false);
assert.equal(crosswalk.coverage.hasPerEdgeDeletionTombstones, false);
console.log('V20.61.19 nested relationship event rollback, retry idempotency, recovery-status and reader/writer crosswalk tests passed.');
