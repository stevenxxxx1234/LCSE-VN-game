import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { buildRelationshipJournalEvidenceAudit } = require('../.test-build/domain/relationshipJournalEvidence.js');

// Synthetic command-journal records only. This does not use a real save or live journal.
const SYNTHETIC_FIXTURE_SCOPE = 'SYNTHETIC_ONLY_NOT_REAL_SAVE_OR_JOURNAL';
assert.equal(SYNTHETIC_FIXTURE_SCOPE, 'SYNTHETIC_ONLY_NOT_REAL_SAVE_OR_JOURNAL');

const event = (overrides = {}) => ({
  schemaVersion: 1,
  eventId: 'evt_synthetic_0001',
  commandId: 'cmd_synthetic_0001',
  commandFingerprint: 'fingerprint-synthetic',
  commandType: 'relationship.set',
  actorId: 'system',
  targetId: null,
  origin: 'relationship:sync-pair',
  transactionId: 'tx_synthetic_0001',
  occurredAt: 100,
  worldVersionBefore: 1,
  worldVersionAfter: 2,
  status: 'committed',
  journalSequence: 1,
  parametersSummary: { aCharacterId: 'char_AAAAAAAA', bCharacterId: 'char_BBBBBBBB', aName: 'PrivateNameA', bName: 'PrivateNameB', tags: ['朋友'] },
  resultSummary: { ok: true },
  ...overrides,
});

// 1. Formal pair set is recorded as a command, not as a before/after edge event.
{
  const report = buildRelationshipJournalEvidenceAudit([event()]);
  assert.equal(report.coverage.completeness, 'NOT_ESTABLISHED');
  assert.equal(report.records.length, 1);
  assert.equal(report.records[0].evidenceKind, 'FORMAL_RELATION_SET');
  assert.equal(report.records[0].endpointReferenceFieldCount, 4);
  assert.equal(report.records[0].beforeAfterEdgeValuesObserved, false);
  assert.equal(report.records[0].summaryMayBeTruncated, true);
  assert.equal(report.records[0].edgeTombstoneObserved, false);
  assert.equal(report.coverage.eventIdIsRelationEdgeSource, false);
  const serialized = JSON.stringify(report);
  assert.ok(!serialized.includes('PrivateNameA'));
  assert.ok(!serialized.includes('char_AAAAAAAA'));
}

// 2. The mark-met path records pair count but does not prove labels or before-state.
{
  const report = buildRelationshipJournalEvidenceAudit([event({
    origin: 'relationship:characters-met',
    parametersSummary: { pairs: [{ a: 'A', b: 'B' }, { a: 'B', b: 'C' }] },
  })]);
  assert.equal(report.records[0].pairCountObserved, 2);
  assert.equal(report.records[0].relationTagsCountObserved, null);
  assert.equal(report.records[0].directionalValuesObserved, false);
}

// 3. Reconciliation summaries can expose a projection count, but 50 rows may be bounded.
{
  const report = buildRelationshipJournalEvidenceAudit([event({
    origin: 'relationship:reconcile-character-projections',
    parametersSummary: { projections: Array.from({ length: 50 }, () => ({ a: 'A', b: 'B', aToB: 2, bToA: 3, met: true, tags: ['朋友'] })), activeCharacterCount: 100 },
  })]);
  assert.equal(report.records[0].evidenceKind, 'RELATIONSHIP_RECONCILIATION');
  assert.equal(report.records[0].projectionCountObserved, 50);
  assert.equal(report.records[0].projectionArrayMayBeBounded, true);
  assert.equal(report.records[0].beforeAfterEdgeValuesObserved, false);
  assert.equal(report.records[0].summaryMayBeTruncated, true);
}

// 3a. Runtime affinity delta projections are distinct from full initial graph bootstrap.
{
  const report = buildRelationshipJournalEvidenceAudit([event({
    origin: 'relationship:project-changed-affinity-directions',
    parametersSummary: { changedPairCount: 2, changes: [{ aToB: 4 }, { bToA: -3 }] },
  })]);
  assert.equal(report.records[0].evidenceKind, 'RELATIONSHIP_AFFINITY_PROJECTION');
  assert.equal(report.records[0].projectionCountObserved, 2);
  assert.equal(report.records[0].directionalValuesObserved, true);
  assert.equal(report.records[0].beforeAfterEdgeValuesObserved, false);
}

// 4. Relationship removal records requested intent, not deleted-edge content/tombstone.
{
  const report = buildRelationshipJournalEvidenceAudit([event({
    commandType: 'relationship.remove',
    origin: 'relationship:remove-pair',
    parametersSummary: { aCharacterId: 'char_AAAAAAAA', bCharacterId: 'char_BBBBBBBB', clearRelationships: false },
  })]);
  assert.equal(report.records[0].evidenceKind, 'RELATIONSHIP_REMOVE');
  assert.equal(report.records[0].clearRelationshipsFlagObserved, false);
  assert.equal(report.records[0].edgeTombstoneObserved, false);
}

// 5. Character field updates and possible gift side-effects remain separate evidence classes.
{
  const report = buildRelationshipJournalEvidenceAudit([
    event({ commandType: 'character.update', origin: 'relationship:pair-a', parametersSummary: { fields: ['affinities', 'relationships'] } }),
    event({ eventId: 'evt_synthetic_gift_projection', commandId: 'cmd_synthetic_gift_projection', commandType: 'character.update', origin: 'item-gift:recipient-goodwill', parametersSummary: {} }),
    event({ eventId: 'evt_synthetic_0002', commandId: 'cmd_synthetic_0002', commandType: 'item.transaction', origin: 'item-transaction:transfer', parametersSummary: { operation: 'transfer', giftAffinityBonus: 4 }, journalSequence: 2 }),
  ]);
  assert.equal(report.records[0].evidenceKind, 'CHARACTER_RELATION_FIELD_UPDATE');
  assert.deepEqual(report.records[0].relationFieldsMentioned, ['affinities', 'relationships']);
  assert.equal(report.records[1].evidenceKind, 'CHARACTER_RELATION_FIELD_UPDATE');
  assert.equal(report.records[2].evidenceKind, 'POSSIBLE_ITEM_TRANSACTION_RELATION_SIDE_EFFECT');
}

// 6. Unknown relationship.set origins stay visible without being mislabelled as a known use case.
{
  const report = buildRelationshipJournalEvidenceAudit([event({ origin: 'relationship:unmapped-legacy-path' })]);
  assert.equal(report.records[0].evidenceKind, 'UNCLASSIFIED_RELATIONSHIP_COMMAND');
  assert.equal(report.coverage.relationshipCommandRecordCount, 1);
}

// 7. Lifecycle/reset signals are not expanded into per-edge deletion records.
{
  const report = buildRelationshipJournalEvidenceAudit([
    event({ eventId: 'evt_synthetic_0003', commandId: 'cmd_synthetic_0003', commandType: 'character.purge', origin: 'character:purge', parametersSummary: { characterId: 'char_AAAAAAAA' } }),
    event({ eventId: 'evt_synthetic_0004', commandId: 'cmd_synthetic_0004', commandType: 'world.reset', origin: 'world:reset', parametersSummary: { reason: 'new-world' }, journalSequence: 2 }),
  ]);
  assert.equal(report.records.length, 2);
  assert.ok(report.records.every(row => row.evidenceKind === 'CHARACTER_OR_WORLD_LIFECYCLE_SIGNAL'));
  assert.ok(report.records.every(row => row.edgeTombstoneObserved === false));
}

// 8. Coverage reports sequence gaps, duplicates, transaction dispositions and invalid rows.
{
  const records = [
    event({ eventId: 'evt_dup', commandId: 'cmd_one', journalSequence: 2, status: 'committed' }),
    event({ eventId: 'evt_dup', commandId: 'cmd_two', journalSequence: 2, status: 'pending' }),
    event({ eventId: 'evt_three', commandId: 'cmd_one', journalSequence: 4, status: 'rolled_back' }),
    { invalid: true },
  ];
  const report = buildRelationshipJournalEvidenceAudit(records);
  assert.equal(report.coverage.inputRecordCount, 4);
  assert.equal(report.coverage.validRecordCount, 3);
  assert.equal(report.coverage.invalidRecordCount, 1);
  assert.deepEqual(report.coverage.duplicateSequenceValues, [2]);
  assert.equal(report.coverage.interiorSequenceGapCount, 1);
  assert.equal(report.coverage.duplicateEventIdCount, 1);
  assert.equal(report.coverage.duplicateCommandIdCount, 1);
  assert.equal(report.coverage.pendingRecordCount, 1);
  assert.equal(report.coverage.committedRecordCount, 1);
  assert.equal(report.coverage.rolledBackRecordCount, 1);
  assert.equal(report.coverage.completeness, 'NOT_ESTABLISHED');
}

// 9. Legacy sequence omissions and retention limits make chronology/history incomplete.
{
  const report = buildRelationshipJournalEvidenceAudit([
    event({ eventId: 'evt_legacy', journalSequence: undefined }),
    event({ eventId: 'evt_new', commandId: 'cmd_new', journalSequence: 8 }),
  ], 2);
  assert.equal(report.coverage.unsequencedRecordCount, 1);
  assert.equal(report.coverage.orderingBasis, 'INPUT_ORDER_FALLBACK');
  assert.equal(report.coverage.retentionLimitReached, true);
  assert.equal(report.coverage.sequenceStartsAfterOne, true);
  assert.ok(report.coverage.reasons.some(reason => reason.includes('保留上限')));
}

// 10. Invalid input is not interpreted as an empty, complete event history.
{
  const report = buildRelationshipJournalEvidenceAudit(null);
  assert.equal(report.coverage.inputValid, false);
  assert.equal(report.coverage.inputRecordCount, 0);
  assert.equal(report.coverage.completeness, 'NOT_ESTABLISHED');
  assert.ok(report.coverage.reasons.some(reason => reason.includes('不是 DomainEvent 数组')));
}

// 12. Character create/upsert events hide the persisted payload behind displayName-only summaries.
{
  const report = buildRelationshipJournalEvidenceAudit([
    event({
      commandType: 'character.create',
      origin: 'character-store:upsert',
      parametersSummary: { displayName: 'Synthetic NPC' },
    }),
    event({
      eventId: 'evt_synthetic_protagonist_create',
      commandId: 'cmd_synthetic_protagonist_create',
      commandType: 'character.create',
      origin: 'character-store:set-protagonist',
      parametersSummary: { displayName: 'Synthetic Protagonist' },
      journalSequence: 2,
    }),
  ]);
  assert.equal(report.records.length, 2);
  assert.ok(report.records.every(row => row.evidenceKind === 'POSSIBLE_CHARACTER_CREATE_OR_UPSERT_WITH_UNDISCLOSED_RELATION_FIELDS'));
  assert.ok(report.records.every(row => row.characterPayloadFieldsUndisclosed === true));
  assert.ok(report.records.every(row => row.relationFieldsMentioned.length === 0));
  assert.equal(report.coverage.opaqueCharacterPayloadRecordCount, 2);
  assert.equal(report.coverage.completeness, 'NOT_ESTABLISHED');
}

// 13. Similar command types from unrelated origins are not promoted to opaque relationship evidence.
{
  const report = buildRelationshipJournalEvidenceAudit([event({
    commandType: 'character.create',
    origin: 'npc-generator:unrelated',
    parametersSummary: { displayName: 'Synthetic Unrelated' },
  })]);
  assert.equal(report.records.length, 0);
  assert.equal(report.coverage.opaqueCharacterPayloadRecordCount, 0);
}

// 14. Retention configuration rejects unsafe bounds rather than silently coercing them.
assert.throws(() => buildRelationshipJournalEvidenceAudit([], 0), /positive safe integer/);

console.log('V20.61.2+V20.61.4 synthetic-only relationship journal evidence tests passed: command classification, bounded summaries, opaque create/upsert payload warnings, reset/purge limits, sequence coverage, duplicate attempts, status accounting and fail-closed input.');
