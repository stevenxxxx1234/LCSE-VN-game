import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { buildCharacterLifecycleJournalEvidenceAudit } = require('../.test-build/domain/characterLifecycleJournalEvidence.js');

function event(overrides = {}) {
  return {
    schemaVersion: 1,
    eventId: 'evt_1', commandId: 'cmd_1', commandFingerprint: 'fp',
    commandType: 'character.create', actorId: 'system', targetId: 'char_abcdefgh',
    origin: 'test', transactionId: 'txn_1', occurredAt: 100,
    worldVersionBefore: 1, worldVersionAfter: 2, status: 'committed',
    journalSequence: 1, parametersSummary: { displayName: 'A' }, resultSummary: { ok: true },
    ...overrides,
  };
}

{
  const source = [
    event({ eventId: 'evt_create', commandId: 'cmd_create', journalSequence: 3, status: 'committed' }),
    event({ eventId: 'evt_rename', commandId: 'cmd_rename', commandType: 'character.rename', journalSequence: 4,
      parametersSummary: { oldName: 'A', newName: 'B' } }),
    event({ eventId: 'evt_update', commandId: 'cmd_update', commandType: 'character.update', journalSequence: 5,
      parametersSummary: { fields: ['lifeStatus', 'deceasedAtHours'] } }),
    event({ eventId: 'evt_remove', commandId: 'cmd_remove', commandType: 'character.remove', journalSequence: 6,
      targetId: 'Legacy Name' }),
    event({ eventId: 'evt_purge', commandId: 'cmd_purge', commandType: 'character.purge', journalSequence: 7,
      targetId: null, parametersSummary: { characterId: 'char_ijklmnop', characterName: 'C' } }),
    event({ eventId: 'evt_clear', commandId: 'cmd_clear', commandType: 'character.clear', journalSequence: 8,
      targetId: null, parametersSummary: { characterCount: 3 } }),
    event({ eventId: 'evt_reset', commandId: 'cmd_reset', commandType: 'world.reset', journalSequence: 9,
      targetId: null, parametersSummary: { reason: 'restart' } }),
    event({ eventId: 'evt_inherit', commandId: 'cmd_inherit', commandType: 'inheritance.distribute', journalSequence: 10,
      targetId: 'char_beneficiary', parametersSummary: { ownerId: 'char_abcdefgh', beneficiaryId: 'char_ijklmnop' } }),
  ];
  const before = JSON.stringify(source);
  const result = buildCharacterLifecycleJournalEvidenceAudit(source, 20);
  assert.equal(JSON.stringify(source), before, 'projection must not mutate caller records');
  assert.equal(result.coverage.completeness, 'NOT_ESTABLISHED');
  assert.equal(result.coverage.sequenceStartsAfterOne, true);
  assert.equal(result.coverage.oldestRetainedSequence, 3);
  assert.equal(result.coverage.interiorSequenceGapCount, 0);
  assert.equal(result.coverage.orderingBasis, 'JOURNAL_SEQUENCE');
  assert.deepEqual(result.records.map(row => row.evidenceKind), [
    'CHARACTER_CREATE_COMMAND', 'CHARACTER_RENAME_COMMAND', 'CHARACTER_UPDATE_COMMAND_UNSPECIFIED',
    'CHARACTER_REMOVE_COMMAND', 'CHARACTER_PURGE_COMMAND', 'CHARACTER_CLEAR_COMMAND',
    'WORLD_RESET_COMMAND', 'INHERITANCE_ASSET_DISTRIBUTION_COMMAND',
  ]);
  assert.equal(result.records[0].subjectCharacterId, 'char_abcdefgh');
  assert.equal(result.records[1].renameNamePairObserved, true);
  assert.equal(result.records[2].lifecycleFieldsMentioned.includes('lifeStatus'), true);
  assert.equal(result.records[2].evidenceKind, 'CHARACTER_UPDATE_COMMAND_UNSPECIFIED',
    'lifeStatus field names do not prove a death/revival transition or its value');
  assert.equal(result.records[3].subjectResolution, 'NON_CANONICAL_TARGET_KEY');
  assert.equal(result.records[3].subjectCharacterId, null, 'legacy name must not be correlated as a stable ID');
  assert.equal(result.records[4].subjectCharacterId, 'char_ijklmnop', 'purge identity is carried in parametersSummary.characterId');
  assert.equal(result.records[5].subjectResolution, 'WORLD_SCOPE_NO_SINGLE_CHARACTER');
  assert.equal(result.records[5].clearCharacterCountObserved, 3);
  assert.equal(result.records[6].evidenceKind, 'WORLD_RESET_COMMAND', 'world reset must not be merged into per-character purge');
  assert.equal(result.records[6].worldResetReasonObserved, 'restart');
  assert.deepEqual(result.records[7].relatedCharacterIds, ['char_abcdefgh', 'char_ijklmnop']);
  assert.equal(result.records[7].evidenceKind, 'INHERITANCE_ASSET_DISTRIBUTION_COMMAND',
    'inheritance asset distribution does not merge or replace Character identities');
}

{
  const result = buildCharacterLifecycleJournalEvidenceAudit([
    event({ eventId: 'pending', commandId: 'pending', status: 'pending', journalSequence: 1 }),
    event({ eventId: 'rolled', commandId: 'rolled', status: 'rolled_back', journalSequence: 2 }),
    event({ eventId: 'commit', commandId: 'commit', status: 'committed', journalSequence: 3 }),
  ], 3);
  assert.equal(result.coverage.retentionLimitReached, true);
  assert.equal(result.coverage.pendingRecordCount, 1);
  assert.equal(result.coverage.rolledBackRecordCount, 1);
  assert.equal(result.coverage.committedRecordCount, 1);
  assert.equal(result.records[0].disposition, 'PENDING_TRANSACTION_ATTEMPT');
  assert.equal(result.records[1].disposition, 'ROLLED_BACK_TRANSACTION_ATTEMPT');
  assert.equal(result.records[2].disposition, 'COMMITTED_COMMAND_RECORD');
  assert.ok(result.coverage.reasons.some(reason => reason.includes('may have been evicted')));
}

{
  const result = buildCharacterLifecycleJournalEvidenceAudit([
    event({ eventId: 'legacy-1', commandId: 'legacy-1', journalSequence: undefined }),
    event({ eventId: 'legacy-2', commandId: 'legacy-2', journalSequence: undefined, commandType: 'character.purge', targetId: null,
      parametersSummary: { omitted: true, reason: 'summary-too-large-or-not-serializable' } }),
    event({ eventId: 'legacy-3', commandId: 'legacy-3', journalSequence: undefined, commandType: 'character.rename', targetId: null }),
  ]);
  assert.equal(result.coverage.orderingBasis, 'INPUT_ORDER_FALLBACK');
  assert.equal(result.coverage.unsequencedRecordCount, 3);
  assert.equal(result.records[1].summaryAvailability, 'OMITTED');
  assert.equal(result.records[1].subjectResolution, 'UNRESOLVED');
  assert.equal(result.records[1].subjectCharacterId, null);
  assert.equal(result.records[2].renameNamePairObserved, false);
}

{
  const result = buildCharacterLifecycleJournalEvidenceAudit([
    event({ eventId: 'gap-1', commandId: 'gap-1', journalSequence: 1 }),
    event({ eventId: 'gap-2', commandId: 'gap-2', journalSequence: 4 }),
    event({ eventId: 'gap-3', commandId: 'gap-3', journalSequence: 4 }),
  ]);
  assert.equal(result.coverage.interiorSequenceGapCount, 2);
  assert.deepEqual(result.coverage.firstInteriorMissingSequences, [2, 3]);
  assert.deepEqual(result.coverage.duplicateSequenceValues, [4]);
  assert.ok(result.coverage.reasons.some(reason => reason.includes('Duplicate sequence values')));
}

{
  const result = buildCharacterLifecycleJournalEvidenceAudit([]);
  assert.equal(result.coverage.retainedRecordCount, 0);
  assert.equal(result.coverage.completeness, 'NOT_ESTABLISHED', 'an empty journal is not proof that no lifecycle activity happened');
  assert.equal(result.records.length, 0);
  assert.throws(() => buildCharacterLifecycleJournalEvidenceAudit([], 0), /positive safe integer/);
}


{
  const result = buildCharacterLifecycleJournalEvidenceAudit([
    event({ eventId: 'retry-rolled', commandId: 'same-semantic-command', status: 'rolled_back', transactionId: 'txn-retry', journalSequence: 1 }),
    event({ eventId: 'retry-committed', commandId: 'same-semantic-command', status: 'committed', transactionId: 'txn-retry-2', journalSequence: 2 }),
    event({ eventId: 'nested-remove', commandId: 'nested-remove', commandType: 'character.remove', targetId: 'char_abcdefgh', transactionId: 'txn-purge', journalSequence: 3 }),
    event({ eventId: 'outer-purge', commandId: 'outer-purge', commandType: 'character.purge', targetId: null,
      parametersSummary: { characterId: 'char_abcdefgh' }, transactionId: 'txn-purge', journalSequence: 4 }),
    event({ eventId: 'nested-clear', commandId: 'nested-clear', commandType: 'character.clear', targetId: null,
      parametersSummary: { characterCount: 2 }, transactionId: 'txn-reset', journalSequence: 5 }),
    event({ eventId: 'outer-reset', commandId: 'outer-reset', commandType: 'world.reset', targetId: null,
      parametersSummary: { reason: 'restart' }, transactionId: 'txn-reset', journalSequence: 6 }),
  ]);
  assert.equal(result.records.length, 6, 'distinct command attempts and nested commands must not be silently coalesced');
  assert.deepEqual(result.records.slice(0, 2).map(row => row.disposition), [
    'ROLLED_BACK_TRANSACTION_ATTEMPT', 'COMMITTED_COMMAND_RECORD',
  ], 'a rolled-back attempt and a later retry remain distinct records');
  assert.deepEqual(result.records.slice(2).map(row => row.transactionId), [
    'txn-purge', 'txn-purge', 'txn-reset', 'txn-reset',
  ], 'transactionId is retained to correlate nested operations without merging them');
  assert.deepEqual(result.records.slice(2, 4).map(row => row.evidenceKind), [
    'CHARACTER_REMOVE_COMMAND', 'CHARACTER_PURGE_COMMAND',
  ], 'the lower-level removal inside full purge remains distinct from the purge command');
  assert.deepEqual(result.records.slice(4, 6).map(row => row.evidenceKind), [
    'CHARACTER_CLEAR_COMMAND', 'WORLD_RESET_COMMAND',
  ], 'character clear and world reset remain distinct commands');
}

{
  const result = buildCharacterLifecycleJournalEvidenceAudit([
    event({ eventId: 'huge-gap-start', commandId: 'huge-gap-start', journalSequence: 1 }),
    event({ eventId: 'huge-gap-end', commandId: 'huge-gap-end', journalSequence: Number.MAX_SAFE_INTEGER }),
  ]);
  assert.equal(result.coverage.interiorSequenceGapCount, Number.MAX_SAFE_INTEGER - 2);
  assert.equal(result.coverage.firstInteriorMissingSequences.length, 32,
    'gap diagnostics must bound output/work even when the sequence gap is enormous');
}

console.log('V20.58.7 bounded command-level lifecycle journal evidence audit tests passed.');
