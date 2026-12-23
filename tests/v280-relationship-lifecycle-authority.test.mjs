import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = await import(path.join(root, '.test-build/domain/relationshipLifecycleAuthorityReadiness.js'));

const {
  RELATIONSHIP_LIFECYCLE_SOURCE_INVENTORY,
  RELATIONSHIP_IDENTITY_LINEAGE_DRAFT,
  RELATIONSHIP_LIFECYCLE_READBACK_GATES,
  RELATIONSHIP_LIFECYCLE_AUTHORITY_GUARANTEES,
  assessRelationshipIdentityTransition,
  remapDirectedAffinityByCharacterId,
  assessRelationshipReadbackProof,
} = mod;

// 1. The source-backed inventory is explicit, immutable and resolves to real source paths.
assert.ok(Object.isFrozen(RELATIONSHIP_LIFECYCLE_SOURCE_INVENTORY));
assert.ok(RELATIONSHIP_LIFECYCLE_SOURCE_INVENTORY.length >= 20);
for (const row of RELATIONSHIP_LIFECYCLE_SOURCE_INVENTORY) {
  assert.ok(fs.existsSync(path.join(root, row.path)), `missing source ${row.path}`);
  assert.ok(row.symbol.length > 0);
  assert.ok(row.proven.length > 0);
  assert.ok(row.notProven.length > 0);
  assert.ok(Object.isFrozen(row.protectedSemantics));
}
assert.throws(() => RELATIONSHIP_LIFECYCLE_SOURCE_INVENTORY.push({}), TypeError);
assert.throws(() => { RELATIONSHIP_LIFECYCLE_SOURCE_INVENTORY[0].scope = 'tampered'; }, TypeError);

// 2. Rename keeps endpoint identity when stable CharacterIds remain the same,
// even when display-name ordering changes. No RelationId is minted.
{
  const result = assessRelationshipIdentityTransition({
    operation: 'RENAME',
    previousEndpointCharacterIds: ['char_aaaaaaaa', 'char_bbbbbbbb'],
    nextEndpointCharacterIds: ['char_bbbbbbbb', 'char_aaaaaaaa'],
    previousDisplayNames: ['阿青', '周明'],
    nextDisplayNames: ['周明', '赵云'],
    identityEvidence: 'UNIQUE_STABLE_CHARACTER_IDS',
    worldEpochEvidence: 'SAME_EPOCH',
    relationTypeSemantics: 'SAME',
  });
  assert.equal(result.disposition, 'SAME_ENDPOINT_IDENTITY_CANDIDATE');
  assert.equal(result.relationIdMintAllowed, false);
  assert.equal(result.productionWriteAllowed, false);
  assert.ok(result.reasons.some(reason => reason.includes('aToB/bToA')));
}

// 2b. Directed values remain attached to CharacterId when sorted endpoint order flips.
{
  const mapped = remapDirectedAffinityByCharacterId({
    previousEndpointCharacterIds: ['char_aaaaaaaa', 'char_bbbbbbbb'],
    nextEndpointCharacterIds: ['char_bbbbbbbb', 'char_aaaaaaaa'],
    previousAToB: 37,
    previousBToA: -19,
  });
  assert.equal(mapped.disposition, 'REMAPPED_BY_ENDPOINT_ID');
  assert.equal(mapped.nextAToB, -19);
  assert.equal(mapped.nextBToA, 37);
  assert.equal(mapped.productionWriteAllowed, false);
  const differentIds = remapDirectedAffinityByCharacterId({
    previousEndpointCharacterIds: ['char_aaaaaaaa', 'char_bbbbbbbb'],
    nextEndpointCharacterIds: ['char_cccccccc', 'char_bbbbbbbb'],
    previousAToB: 37,
    previousBToA: -19,
  });
  assert.equal(differentIds.disposition, 'CONFLICT');
}

// 2c. Current localeCompare and default sort can order some display names differently.
// This is an audit regression test; production key/comparator behavior is not changed.
{
  const pair = ['ä', 'Z'];
  assert.deepEqual([...pair].sort(), ['Z', 'ä']);
  assert.deepEqual([...pair].sort((a, b) => a.localeCompare(b)), ['ä', 'Z']);
}

// 3. A name-only rename/reuse cannot establish identity continuity.
{
  const result = assessRelationshipIdentityTransition({
    operation: 'RENAME',
    previousDisplayNames: ['A', 'B'],
    nextDisplayNames: ['C', 'B'],
    identityEvidence: 'DISPLAY_NAMES_ONLY',
    worldEpochEvidence: 'SAME_EPOCH',
  });
  assert.equal(result.disposition, 'UNKNOWN');
}

// 4. Duplicate/ambiguous endpoint resolution is a conflict, not a name match.
{
  const result = assessRelationshipIdentityTransition({
    operation: 'RENAME',
    previousEndpointCharacterIds: ['char_aaaaaaaa', 'char_bbbbbbbb'],
    nextEndpointCharacterIds: ['char_aaaaaaaa', 'char_bbbbbbbb'],
    identityEvidence: 'AMBIGUOUS',
    worldEpochEvidence: 'SAME_EPOCH',
  });
  assert.equal(result.disposition, 'CONFLICT');
}

// 5. Purge ends the old lineage and requires a tombstone. It does not restore it.
{
  const result = assessRelationshipIdentityTransition({
    operation: 'PURGE',
    previousEndpointCharacterIds: ['char_aaaaaaaa', 'char_bbbbbbbb'],
    nextEndpointCharacterIds: ['char_aaaaaaaa', 'char_bbbbbbbb'],
    identityEvidence: 'UNIQUE_STABLE_CHARACTER_IDS',
    worldEpochEvidence: 'SAME_EPOCH',
  });
  assert.equal(result.disposition, 'END_EXISTING_LINEAGE_TOMBSTONE_REQUIRED');
  assert.equal(result.productionWriteAllowed, false);
}

// 6. Re-creating a purged person under the same display name but with a fresh
// CharacterId must create a new relation lineage candidate, never revive the old one.
{
  const result = assessRelationshipIdentityTransition({
    operation: 'RECREATE_AFTER_PURGE',
    previousEndpointCharacterIds: ['char_aaaaaaaa', 'char_bbbbbbbb'],
    nextEndpointCharacterIds: ['char_cccccccc', 'char_bbbbbbbb'],
    previousDisplayNames: ['小明', '阿青'],
    nextDisplayNames: ['小明', '阿青'],
    identityEvidence: 'UNIQUE_STABLE_CHARACTER_IDS',
    worldEpochEvidence: 'SAME_EPOCH',
  });
  assert.equal(result.disposition, 'NEW_LINEAGE_REQUIRED');
}

// 7. World reset needs a distinct epoch; protagonist new-round is not folded into reset.
{
  const resetUnknown = assessRelationshipIdentityTransition({
    operation: 'WORLD_RESET', identityEvidence: 'MISSING', worldEpochEvidence: 'UNKNOWN',
  });
  assert.equal(resetUnknown.disposition, 'UNKNOWN');
  const resetNewEpoch = assessRelationshipIdentityTransition({
    operation: 'WORLD_RESET', identityEvidence: 'UNIQUE_STABLE_CHARACTER_IDS',
    previousEndpointCharacterIds: ['char_aaaaaaaa', 'char_bbbbbbbb'],
    nextEndpointCharacterIds: ['char_cccccccc', 'char_dddddddd'],
    worldEpochEvidence: 'NEW_EPOCH',
  });
  assert.equal(resetNewEpoch.disposition, 'NEW_WORLD_EPOCH_SCOPE_REQUIRED');
  const resetNewEpochWithoutEndpoints = assessRelationshipIdentityTransition({
    operation: 'WORLD_RESET', identityEvidence: 'MISSING', worldEpochEvidence: 'NEW_EPOCH',
  });
  assert.equal(resetNewEpochWithoutEndpoints.disposition, 'NEW_WORLD_EPOCH_SCOPE_REQUIRED');
  const newRoundWithoutEndpoints = assessRelationshipIdentityTransition({
    operation: 'PROTAGONIST_NEW_ROUND', identityEvidence: 'MISSING', worldEpochEvidence: 'UNKNOWN',
  });
  assert.equal(newRoundWithoutEndpoints.disposition, 'UNKNOWN');
  const newRound = assessRelationshipIdentityTransition({
    operation: 'PROTAGONIST_NEW_ROUND', identityEvidence: 'UNIQUE_STABLE_CHARACTER_IDS',
    previousEndpointCharacterIds: ['char_aaaaaaaa', 'char_bbbbbbbb'],
    nextEndpointCharacterIds: ['char_cccccccc', 'char_bbbbbbbb'],
    worldEpochEvidence: 'UNKNOWN',
  });
  assert.equal(newRound.disposition, 'UNKNOWN');
}

// 8. A missing relation-kind proof cannot be silently treated as unchanged.
{
  const result = assessRelationshipIdentityTransition({
    operation: 'RENAME',
    previousEndpointCharacterIds: ['char_aaaaaaaa', 'char_bbbbbbbb'],
    nextEndpointCharacterIds: ['char_aaaaaaaa', 'char_bbbbbbbb'],
    identityEvidence: 'UNIQUE_STABLE_CHARACTER_IDS',
    worldEpochEvidence: 'SAME_EPOCH',
  });
  assert.equal(result.disposition, 'UNKNOWN');
}

// 9. A changed relation predicate is a domain review, not an ID-preserving rewrite.
{
  const result = assessRelationshipIdentityTransition({
    operation: 'RENAME',
    previousEndpointCharacterIds: ['char_aaaaaaaa', 'char_bbbbbbbb'],
    nextEndpointCharacterIds: ['char_aaaaaaaa', 'char_bbbbbbbb'],
    identityEvidence: 'UNIQUE_STABLE_CHARACTER_IDS',
    worldEpochEvidence: 'SAME_EPOCH',
    relationTypeSemantics: 'CHANGED',
  });
  assert.equal(result.disposition, 'MANUAL_RELATION_KIND_REVIEW');
}

// 9. Per-edge commit proof requires transaction marker, stable endpoint binding,
// before/after+tombstone, authoritative snapshot and independent projection Readback.
{
  const complete = assessRelationshipReadbackProof({
    transactionStatus: 'COMMITTED',
    endpointIdentity: 'UNIQUE_STABLE_CHARACTER_IDS',
    perEdgeEvidence: 'BEFORE_AFTER_AND_TOMBSTONE',
    authoritativeSnapshot: 'MATCH_TARGET',
    projectionReadback: 'MATCH',
  });
  assert.equal(complete.disposition, 'VERIFIED_COMMITTED_CANDIDATE');
  assert.equal(complete.commitClaimAllowed, false);
  assert.equal(complete.retryAllowed, false);

  const summaryOnly = assessRelationshipReadbackProof({
    transactionStatus: 'COMMITTED',
    endpointIdentity: 'UNIQUE_STABLE_CHARACTER_IDS',
    perEdgeEvidence: 'COMMAND_SUMMARY_ONLY',
    authoritativeSnapshot: 'MATCH_TARGET',
    projectionReadback: 'MATCH',
  });
  assert.equal(summaryOnly.disposition, 'NOT_ESTABLISHED');
}

// 10. Unknown transaction outcomes are not retried or marked committed.
{
  const unknown = assessRelationshipReadbackProof({
    transactionStatus: 'PENDING',
    endpointIdentity: 'UNIQUE_STABLE_CHARACTER_IDS',
    perEdgeEvidence: 'BEFORE_AFTER_AND_TOMBSTONE',
    authoritativeSnapshot: 'NOT_OBSERVED',
    projectionReadback: 'NOT_OBSERVED',
  });
  assert.equal(unknown.disposition, 'OUTCOME_UNKNOWN');
  assert.equal(unknown.retryAllowed, false);
  assert.equal(unknown.commitClaimAllowed, false);
}

// 11. A rolled-back mutation is only rollback-verified after source Readback.
{
  const rolledBack = assessRelationshipReadbackProof({
    transactionStatus: 'ROLLED_BACK',
    endpointIdentity: 'UNIQUE_STABLE_CHARACTER_IDS',
    perEdgeEvidence: 'BEFORE_AFTER_AND_TOMBSTONE',
    authoritativeSnapshot: 'MATCH_SOURCE',
    projectionReadback: 'MATCH',
  });
  assert.equal(rolledBack.disposition, 'ROLLBACK_VERIFIED_CANDIDATE');
  const unverified = assessRelationshipReadbackProof({
    transactionStatus: 'ROLLED_BACK',
    endpointIdentity: 'UNIQUE_STABLE_CHARACTER_IDS',
    perEdgeEvidence: 'BEFORE_AFTER_AND_TOMBSTONE',
    authoritativeSnapshot: 'MATCH_TARGET',
    projectionReadback: 'MATCH',
  });
  assert.equal(unverified.disposition, 'NOT_ESTABLISHED');
}

// 12. Incomplete or conflicting evidence fails closed.
{
  const conflict = assessRelationshipReadbackProof({
    transactionStatus: 'COMMITTED',
    endpointIdentity: 'AMBIGUOUS',
    perEdgeEvidence: 'BEFORE_AFTER_AND_TOMBSTONE',
    authoritativeSnapshot: 'MATCH_TARGET',
    projectionReadback: 'MATCH',
  });
  assert.equal(conflict.disposition, 'CONFLICT');
  const missing = assessRelationshipReadbackProof({
    transactionStatus: 'COMMITTED',
    endpointIdentity: 'NAME_ONLY',
    perEdgeEvidence: 'BEFORE_AFTER_AND_TOMBSTONE',
    authoritativeSnapshot: 'MATCH_TARGET',
    projectionReadback: 'MATCH',
  });
  assert.equal(missing.disposition, 'NOT_ESTABLISHED');
}

// 13. Draft and production-boundary declarations are immutable and prohibit execution.
assert.equal(RELATIONSHIP_IDENTITY_LINEAGE_DRAFT.status, 'DRAFT_NOT_EXECUTABLE');
assert.equal(RELATIONSHIP_IDENTITY_LINEAGE_DRAFT.migrationAuthorized, false);
assert.ok(RELATIONSHIP_IDENTITY_LINEAGE_DRAFT.unresolvedDesignDecisions.some(item => item.includes('pair aggregate')));
assert.equal(RELATIONSHIP_LIFECYCLE_READBACK_GATES.currentProductionReadback, 'NOT_ESTABLISHED_PER_EDGE');
assert.equal(RELATIONSHIP_LIFECYCLE_READBACK_GATES.noBlindRetryAfterUnknown, true);
assert.equal(RELATIONSHIP_LIFECYCLE_AUTHORITY_GUARANTEES.productionIntegration, 'NONE');
assert.equal(RELATIONSHIP_LIFECYCLE_AUTHORITY_GUARANTEES.mintsRelationIds, false);
assert.throws(() => { RELATIONSHIP_IDENTITY_LINEAGE_DRAFT.status = 'EXECUTABLE'; }, TypeError);

console.log('V20.61.6 synthetic relationship lifecycle readiness passed: ingress/lifecycle source inventory, rename identity continuity, purge tombstone, name reuse, reset/new-round separation, relation-kind review, per-edge Readback proof and OUTCOME_UNKNOWN fail-closed behavior.');
