import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { buildRelationshipEndpointIdentityAudit } = require('../.test-build/domain/relationshipEndpointIdentityAudit.js');

const SYNTHETIC_FIXTURE_SCOPE = 'SYNTHETIC_ONLY_NOT_REAL_SAVE_OR_LIVE_JOURNAL';
assert.equal(SYNTHETIC_FIXTURE_SCOPE, 'SYNTHETIC_ONLY_NOT_REAL_SAVE_OR_LIVE_JOURNAL');

const idA = 'char_aaaaaaaa';
const idB = 'char_zzzzzzzz';
const row = (name, characterId, extras = {}) => ({ name, characterId, ...extras });
const edge = (a, b, values = {}) => ({
  [`${a}::${b}`]: { id: `${a}::${b}`, a, b, aToB: 12, bToA: -9, tags: ['朋友'], met: true, sources: ['synthetic'], ...values },
});
const event = (commandType, eventId, parametersSummary, overrides = {}) => ({
  schemaVersion: 1,
  eventId,
  commandId: `cmd_${eventId}`,
  commandFingerprint: `fp_${eventId}`,
  commandType,
  actorId: 'system',
  targetId: null,
  origin: commandType === 'character.rename' ? 'character:rename-authoritative'
    : commandType === 'character.purge' ? 'character-lifecycle:purge-completely' : 'synthetic-test',
  transactionId: null,
  occurredAt: 10,
  worldVersionBefore: 1,
  worldVersionAfter: 2,
  status: 'committed',
  journalSequence: 1,
  parametersSummary,
  resultSummary: { ok: true },
  ...overrides,
});
const audit = (input = {}) => buildRelationshipEndpointIdentityAudit({
  characters: [], relationEdges: {}, domainEvents: [],
  snapshotCoverage: { characters: 'COMPLETE', relationEdges: 'COMPLETE', domainEvents: 'UNVERIFIED' },
  ...input,
});
const mapping = (report, endpoint) => report.endpointMappings.find(item => item.edgeEndpoint === endpoint);

// 1. Exact current names map to valid stable CharacterIds, including deceased entities.
{
  const report = audit({
    characters: [row('Alice', idB), row('Bob', idA, { lifeStatus: 'deceased' })],
    relationEdges: edge('Alice', 'Bob'),
  });
  assert.equal(report.summary.deceasedCharacterCount, 1);
  assert.equal(mapping(report, 'Alice').status, 'EXACT_CURRENT_NAME_TO_CHARACTER_ID_CANDIDATE');
  assert.equal(mapping(report, 'Bob').status, 'EXACT_CURRENT_NAME_TO_CHARACTER_ID_CANDIDATE');
  assert.equal(report.stableIdPairCandidates.length, 1);
  const candidate = report.stableIdPairCandidates[0];
  assert.equal(candidate.directionWouldSwap, true);
  assert.equal(candidate.proposedA, idA);
  assert.equal(candidate.proposedB, idB);
  assert.equal(candidate.proposedAToB, -9);
  assert.equal(candidate.proposedBToA, 12);
  assert.equal(candidate.status, 'CANDIDATE_ONLY');
}

// 2. A partial Character snapshot gives only a partial match and cannot authorize a candidate.
{
  const report = audit({
    characters: [row('Alice', idA), row('Bob', idB)],
    relationEdges: edge('Alice', 'Bob'),
    snapshotCoverage: { characters: 'PARTIAL', relationEdges: 'COMPLETE', domainEvents: 'UNVERIFIED' },
  });
  assert.equal(mapping(report, 'Alice').status, 'CURRENT_NAME_MATCH_PARTIAL_SNAPSHOT');
  assert.equal(report.stableIdPairCandidates[0].status, 'MANUAL_REVIEW');
  assert.equal(report.summary.stableIdPairManualReviewCount, 1);
  assert.equal(report.summary.stableIdPairCollisionCount, 0);
}

// 3. An unverified edge snapshot cannot produce a migration-ready pair candidate.
{
  const report = audit({
    characters: [row('Alice', idA), row('Bob', idB)],
    relationEdges: edge('Alice', 'Bob'),
    snapshotCoverage: { characters: 'COMPLETE', relationEdges: 'UNVERIFIED', domainEvents: 'UNVERIFIED' },
  });
  assert.equal(report.stableIdPairCandidates[0].status, 'MANUAL_REVIEW');
}

// 4. CharacterId shape is not runtime-key proof; an explicitly mismatched key blocks mapping.
{
  const report = audit({
    characters: [row('Alice', idA, { runtimeEntityId: idB }), row('Bob', idB)],
    relationEdges: edge('Alice', 'Bob'),
  });
  assert.equal(report.characters[0].evidence, 'RUNTIME_ENTITY_KEY_MISMATCH');
  assert.equal(mapping(report, 'Alice').status, 'UNKNOWN_ENDPOINT_DEFERRED');
  assert.equal(mapping(report, 'Bob').status, 'EXACT_CURRENT_NAME_TO_CHARACTER_ID_CANDIDATE');
}

// 5. Runtime key equality is explicitly distinguished from shape-only identity.
{
  const report = audit({
    characters: [row('Alice', idA, { runtimeEntityId: idA }), row('Bob', idB)],
    relationEdges: edge('Alice', 'Bob'),
  });
  assert.equal(report.characters[0].evidence, 'RUNTIME_ENTITY_KEY_MATCHED');
  assert.equal(report.characters[1].evidence, 'CHARACTER_ID_SHAPE_ONLY');
}

// 6. Duplicate stable IDs and malformed IDs fail closed.
{
  const report = audit({
    characters: [row('Alice', idA), row('Alicia', idA), row('Bob', 'not-a-character-id')],
    relationEdges: edge('Alice', 'Bob'),
  });
  assert.equal(report.summary.duplicateCharacterIdCount, 1);
  assert.equal(report.summary.invalidCharacterIdCount, 1);
  assert.equal(mapping(report, 'Alice').status, 'UNKNOWN_ENDPOINT_DEFERRED');
  assert.equal(report.diagnostics.some(item => item.code === 'DUPLICATE_CHARACTER_ID'), true);
}

// 7. Name collisions use the current NFKC/whitespace/case normalizer but never map normalized-only endpoints.
{
  const report = audit({
    characters: [row('Bob', idA), row('Ｂob', idB)],
    relationEdges: edge('bob', 'Other'),
  });
  assert.equal(report.summary.normalizedNameCollisionCount, 1);
  assert.equal(report.endpointMappings.some(item => item.status === 'NORMALIZED_NAME_ONLY_NOT_MAPPED'), false);
  assert.equal(mapping(report, 'bob').status, 'UNKNOWN_ENDPOINT_DEFERRED');
  assert.equal(report.summary.blockingDiagnostics > 0, true);
}

// 8. A single normalized-only match is a diagnostic, not a mapping.
{
  const report = audit({
    characters: [row('Bob', idA)],
    relationEdges: edge('bob', 'Other'),
  });
  assert.equal(mapping(report, 'bob').status, 'NORMALIZED_NAME_ONLY_NOT_MAPPED');
  assert.equal(report.stableIdPairCandidates.length, 0);
}

// 9. A committed, identity-bound rename event supplies an alias clue only.
{
  const rename = event('character.rename', 'evt_rename', { characterId: idA, oldName: 'OldAlice', newName: 'Alice' }, { targetId: idA });
  const report = audit({
    characters: [row('Alice', idA), row('Bob', idB)],
    relationEdges: edge('OldAlice', 'Bob'),
    domainEvents: [rename],
  });
  assert.equal(mapping(report, 'OldAlice').status, 'RENAME_ALIAS_REQUIRES_REVIEW');
  assert.equal(mapping(report, 'OldAlice').aliasCharacterId, idA);
  assert.equal(report.renameAliases.length, 1);
  assert.equal(report.renameAliases[0].status, 'COMMITTED_OBSERVED_REQUIRES_REVIEW');
}

// 10. Pending and rolled-back rename events never create aliases.
{
  const pending = event('character.rename', 'evt_pending', { characterId: idA, oldName: 'OldAlice', newName: 'Alice' }, { targetId: idA, status: 'pending' });
  const rolledBack = event('character.rename', 'evt_rolled_back', { characterId: idA, oldName: 'OldAlice', newName: 'Alice' }, { targetId: idA, status: 'rolled_back', journalSequence: 2 });
  const report = audit({
    characters: [row('Alice', idA), row('Bob', idB)],
    relationEdges: edge('OldAlice', 'Bob'),
    domainEvents: [pending, rolledBack],
  });
  assert.equal(report.renameAliases.length, 0);
  assert.equal(mapping(report, 'OldAlice').status, 'UNKNOWN_ENDPOINT_DEFERRED');
}

// 11. A committed rename summary with missing/mismatched identity cannot create an alias.
{
  const rename = event('character.rename', 'evt_bad_rename', { characterId: idB, oldName: 'OldAlice', newName: 'Alice' }, { targetId: idA });
  const report = audit({
    characters: [row('Alice', idA), row('Bob', idB)],
    relationEdges: edge('OldAlice', 'Bob'),
    domainEvents: [rename],
  });
  assert.equal(report.renameAliases.length, 0);
  assert.equal(report.diagnostics.some(item => item.code === 'RENAME_EVENT_INSUFFICIENT_IDENTITY_EVIDENCE'), true);
}

// 11a. A similarly named event from an unrecognized write path is not trusted as a rename alias.
{
  const rename = event('character.rename', 'evt_untrusted_origin', { characterId: idA, oldName: 'OldAlice', newName: 'Alice' }, { targetId: idA, origin: 'legacy:unreviewed-rename' });
  const report = audit({
    characters: [row('Alice', idA), row('Bob', idB)],
    relationEdges: edge('OldAlice', 'Bob'),
    domainEvents: [rename],
  });
  assert.equal(report.renameAliases.length, 0);
  assert.equal(mapping(report, 'OldAlice').status, 'UNKNOWN_ENDPOINT_DEFERRED');
}

// 11b. Identical committed rename retries for the same identity are deduplicated, not treated as an ID conflict.
{
  const first = event('character.rename', 'evt_rename_attempt_1', { characterId: idA, oldName: 'OldAlice', newName: 'Alice' }, { targetId: idA, journalSequence: 1 });
  const retry = event('character.rename', 'evt_rename_attempt_2', { characterId: idA, oldName: 'OldAlice', newName: 'Alice' }, { targetId: idA, journalSequence: 2 });
  const report = audit({
    characters: [row('Alice', idA), row('Bob', idB)],
    relationEdges: edge('OldAlice', 'Bob'),
    domainEvents: [first, retry],
  });
  assert.equal(report.renameAliases.length, 1);
  assert.equal(mapping(report, 'OldAlice').status, 'RENAME_ALIAS_REQUIRES_REVIEW');
}

// 11c. A committed purge signal blocks an otherwise exact current-name endpoint mapping.
{
  const purge = event('character.purge', 'evt_current_name_purged', { characterId: idA, characterName: 'Alice' });
  const report = audit({
    characters: [row('Alice', idA), row('Bob', idB)],
    relationEdges: edge('Alice', 'Bob'),
    domainEvents: [purge],
  });
  assert.equal(mapping(report, 'Alice').status, 'PURGED_IDENTITY_REQUIRES_REVIEW');
  assert.equal(report.stableIdPairCandidates.length, 0);
}

// 12. Reused historical names are conflict, never silently attached to another identity.
{
  const rename = event('character.rename', 'evt_rename_reuse', { characterId: idA, oldName: 'Alice', newName: 'AliceNew' }, { targetId: idA });
  const report = audit({
    characters: [row('Alice', idB), row('AliceNew', idA), row('Bob', 'char_bbbbbbbb')],
    relationEdges: edge('Alice', 'Bob'),
    domainEvents: [rename],
  });
  assert.equal(mapping(report, 'Alice').status, 'NAME_REUSE_CONFLICT');
}

// 12b. A later purge of a renamed identity blocks old-name alias mapping as well.
{
  const rename = event('character.rename', 'evt_rename_then_purge', { characterId: idA, oldName: 'OldAlice', newName: 'Alice' }, { targetId: idA, journalSequence: 1 });
  const purge = event('character.purge', 'evt_purge_after_rename', { characterId: idA, characterName: 'Alice' }, { targetId: null, journalSequence: 2 });
  const report = audit({
    characters: [row('Bob', idB)],
    relationEdges: edge('OldAlice', 'Bob'),
    domainEvents: [rename, purge],
  });
  assert.equal(mapping(report, 'OldAlice').status, 'PURGED_IDENTITY_REQUIRES_REVIEW');
}

// 13. Purge is an observed lifecycle signal, not an edge tombstone or delete instruction.
{
  const purge = event('character.purge', 'evt_purge', { characterId: idA, characterName: 'PurgedAlice' }, { targetId: null });
  const report = audit({
    characters: [row('Bob', idB)],
    relationEdges: edge('PurgedAlice', 'Bob'),
    domainEvents: [purge],
  });
  assert.equal(mapping(report, 'PurgedAlice').status, 'PURGED_IDENTITY_REQUIRES_REVIEW');
  assert.equal(report.purgeSignals.length, 1);
  assert.equal(report.guarantees.deletesOrRestoresEdges, false);
}

// 14. Reset/clear/init records remain aggregate signals without per-edge conclusions.
{
  const report = audit({
    domainEvents: [
      event('world.reset', 'evt_reset', { reason: 'synthetic' }),
      event('character.clear', 'evt_clear', { reason: 'synthetic' }, { journalSequence: 2 }),
      event('world.initialize', 'evt_init', { reason: 'synthetic' }, { journalSequence: 3 }),
    ],
  });
  assert.deepEqual(report.lifecycleSignals.map(item => item.commandType), ['world.reset', 'character.clear', 'world.initialize']);
  assert.equal(report.journalCoverage.hasPerEdgeDeletionTombstones, false);
}

// 15. Unknown endpoints stay deferred even when current snapshots are declared complete.
{
  const report = audit({
    characters: [row('Alice', idA), row('Bob', idB)],
    relationEdges: edge('Alice', 'ArchivedName'),
  });
  assert.equal(mapping(report, 'ArchivedName').status, 'UNKNOWN_ENDPOINT_DEFERRED');
  assert.equal(report.coverage.negativeAbsenceInferenceAllowed, false);
}

// 16. Duplicate edges that normalize to the same display-name pair block both candidates.
{
  const report = audit({
    characters: [row('Alice', idA), row('Bob', idB)],
    relationEdges: {
      'Alice::Bob': { a: 'Alice', b: 'Bob', aToB: 1, bToA: 2 },
      'Bob::Alice': { a: 'Bob', b: 'Alice', aToB: 2, bToA: 1 },
    },
  });
  assert.equal(report.summary.validEdgeCount, 2);
  assert.equal(report.diagnostics.some(item => item.code === 'DUPLICATE_NORMALIZED_DISPLAY_PAIR'), true);
  assert.equal(report.stableIdPairCandidates.length, 2);
  assert.ok(report.stableIdPairCandidates.every(item => item.status === 'MANUAL_REVIEW'));
  assert.equal(report.summary.stableIdPairCollisionCount, 2);
}

// 17. Multiple legacy/display pairs resolving to one stable ID pair are not merged.
{
  const report = audit({
    characters: [row('Alice', idA), row('Bob', idB)],
    relationEdges: {
      'Alice::Bob': { a: 'Alice', b: 'Bob', aToB: 1, bToA: 2 },
    },
  });
  assert.equal(report.stableIdPairCandidates[0].status, 'CANDIDATE_ONLY');
  assert.equal(report.guarantees.rekeysRelationEdges, false);
}

// 18. Invalid edge rows are rejected by the existing save-preflight normalizer.
{
  const report = audit({
    characters: [row('Alice', idA), row('Bob', idB)],
    relationEdges: { 'Alice::Bob': { a: 'Alice', b: 'Bob', aToB: 101, bToA: 0 } },
  });
  assert.equal(report.summary.invalidEdgeCount, 1);
  assert.equal(report.summary.validEdgeCount, 0);
  assert.equal(report.diagnostics.some(item => item.code === 'RELATION_EDGE_INVALID'), true);
}

// 19. Incomplete/invalid source arrays are not silently treated as complete emptiness.
{
  const report = buildRelationshipEndpointIdentityAudit({ characters: null, relationEdges: [], domainEvents: null });
  assert.equal(report.coverage.characters, 'UNVERIFIED');
  assert.equal(report.coverage.relationEdges, 'UNVERIFIED');
  assert.equal(report.coverage.domainEvents, 'UNVERIFIED');
  assert.equal(report.journalCoverage.inputValid, false);
  assert.equal(report.summary.blockingDiagnostics > 0, true);
}

// 19b. Any invalid row in a caller-declared complete Character snapshot blocks pair candidates globally.
{
  const report = audit({
    characters: [row('Alice', idA), row('Bob', idB), { name: 'MalformedWithoutId' }],
    relationEdges: edge('Alice', 'Bob'),
  });
  assert.equal(report.coverage.characterSnapshotIdentityValid, false);
  assert.equal(report.coverage.exactCurrentNameMappingAllowed, false);
  assert.equal(report.stableIdPairCandidates[0].status, 'MANUAL_REVIEW');
}

// 19c. An invalid unrelated edge row prevents the entire caller-declared edge snapshot from being migration-ready.
{
  const report = audit({
    characters: [row('Alice', idA), row('Bob', idB), row('Carol', 'char_cccccccc'), row('Dave', 'char_dddddddd')],
    relationEdges: {
      ...edge('Alice', 'Bob'),
      'Carol::Dave': { a: 'Carol', b: 'Dave', aToB: 999, bToA: 0 },
    },
  });
  assert.equal(report.coverage.relationEdgeSnapshotValid, false);
  assert.equal(report.stableIdPairCandidates[0].status, 'MANUAL_REVIEW');
}

// 20. Invalid journal retention configuration is reported and safely bounded.
{
  const report = buildRelationshipEndpointIdentityAudit({
    characters: [], relationEdges: {}, domainEvents: [],
    snapshotCoverage: { characters: 'COMPLETE', relationEdges: 'COMPLETE', domainEvents: 'UNVERIFIED' },
    eventRetentionLimit: 0,
  });
  assert.equal(report.journalCoverage.retentionLimit, 20_000);
  assert.equal(report.diagnostics.some(item => item.code === 'EVENT_RETENTION_LIMIT_INVALID'), true);
}

// 21. The audit is deterministic, immutable, input-preserving and isolated from runtime state.
{
  const input = {
    characters: [row('Alice', idA), row('Bob', idB, { lifeStatus: 'deceased' })],
    relationEdges: edge('Alice', 'Bob'),
    domainEvents: [],
    snapshotCoverage: { characters: 'COMPLETE', relationEdges: 'COMPLETE', domainEvents: 'COMPLETE' },
  };
  const before = JSON.stringify(input);
  const first = buildRelationshipEndpointIdentityAudit(input);
  const second = buildRelationshipEndpointIdentityAudit(input);
  assert.equal(JSON.stringify(input), before);
  assert.deepEqual(first, second);
  assert.equal(Object.isFrozen(first), true);
  assert.equal(Object.isFrozen(first.stableIdPairCandidates), true);
  assert.equal(first.guarantees.writesStores, false);
  assert.equal(first.guarantees.authorizesMigration, false);
}

console.log('V20.61.3 synthetic-only relationship endpoint identity audit tests passed: current/deceased identity mapping, runtime key evidence, rename/purge/reset clues, name reuse/collisions, direction-preserving stable-ID candidate mapping, duplicate/invalid edges and immutable fail-closed behavior.');
