import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const {
  buildRelationshipConflictReview,
  fingerprintRelationshipConflictSnapshot,
  classifySyntheticMigrationProofEvidence,
  RELATIONSHIP_CONFLICT_READER_INVENTORY,
  RELATIONSHIP_CONFLICT_REVIEW_GUARANTEES,
} = require('../.test-build/domain/relationshipConflictAdjudication.js');

const baseSnapshot = () => ({
  edge: { id: 'A::B', a: 'A', b: 'B', aToB: 23, bToA: -11, tags: ['朋友'], met: true, sources: ['meet'] },
  characters: [
    { name: 'A', affinities: [{ targetName: 'B', affinityValue: 23 }], relationships: [{ with: 'B', type: '朋友' }] },
    { name: 'B', affinities: [{ targetName: 'A', affinityValue: -11 }], relationships: [] },
  ],
});

// 1. A clean synthetic snapshot is compared direction-by-direction without treating the two values as symmetric.
{
  const input = baseSnapshot();
  const report = buildRelationshipConflictReview(input);
  assert.equal(report.version, '20.61.5');
  assert.equal(report.status, 'DRAFT_ONLY');
  assert.deepEqual(report.directedAffinityComparisons.map(row => [row.sourceName, row.targetName, row.edgeField, row.edgeValue, row.characterValue, row.alignment]), [
    ['A', 'B', 'aToB', 23, 23, 'AGREES'],
    ['B', 'A', 'bToA', -11, -11, 'AGREES'],
  ]);
  assert.equal(report.tagComparison.alignment, 'AGREES');
  assert.equal(report.guarantees.resolvesNoConflictsAutomatically, true);
  assert.equal(report.guarantees.authorizesNoMigration, true);
  assert.ok(Object.isFrozen(report) && Object.isFrozen(report.directedAffinityComparisons));
}

// 2. Reversing canonical endpoint orientation must map direction fields, not swap/average values heuristically.
{
  const normal = baseSnapshot();
  const reversed = {
    edge: { ...normal.edge, a: 'B', b: 'A', id: 'B::A', aToB: -11, bToA: 23 },
    characters: normal.characters,
  };
  const report = buildRelationshipConflictReview(reversed);
  assert.deepEqual(report.directedAffinityComparisons.map(row => [row.sourceName, row.targetName, row.edgeField, row.edgeValue, row.characterValue, row.alignment]), [
    ['B', 'A', 'aToB', -11, -11, 'AGREES'],
    ['A', 'B', 'bToA', 23, 23, 'AGREES'],
  ]);
}

// 3. Asymmetric values remain independent; a disagreement is a conflict, not a symmetric repair opportunity.
{
  const input = baseSnapshot();
  input.edge.aToB = 40;
  const report = buildRelationshipConflictReview(input);
  assert.equal(report.directedAffinityComparisons[0].alignment, 'CONFLICT');
  assert.equal(report.directedAffinityComparisons[0].edgeValue, 40);
  assert.equal(report.directedAffinityComparisons[0].characterValue, 23);
  assert.equal(report.directedAffinityComparisons[1].alignment, 'AGREES');
}

// 4. Missing direction, explicit zero, and repeated records are three different evidence states.
{
  const missing = baseSnapshot();
  delete missing.edge.aToB;
  const missingReport = buildRelationshipConflictReview(missing);
  assert.equal(missingReport.directedAffinityComparisons[0].alignment, 'UNKNOWN');
  assert.equal(missingReport.directedAffinityComparisons[0].edgeValuePresent, false);
  assert.equal(missingReport.directedAffinityComparisons[0].characterValue, 23);

  const explicitZero = baseSnapshot();
  explicitZero.edge.aToB = 0;
  explicitZero.characters[0].affinities[0].affinityValue = 0;
  const zeroReport = buildRelationshipConflictReview(explicitZero);
  assert.equal(zeroReport.directedAffinityComparisons[0].alignment, 'AGREES');
  assert.equal(zeroReport.directedAffinityComparisons[0].edgeValuePresent, true);
  assert.equal(zeroReport.directedAffinityComparisons[0].edgeValue, 0);

  const duplicate = baseSnapshot();
  duplicate.characters[0].affinities.push({ targetName: 'B', affinityValue: 23 });
  const duplicateReport = buildRelationshipConflictReview(duplicate);
  assert.equal(duplicateReport.directedAffinityComparisons[0].alignment, 'CONFLICT');
  assert.equal(duplicateReport.directedAffinityComparisons[0].characterRowCount, 2);
}

// 5. Unknown endpoints/omitted arrays are never treated as empty or as a zero-valued record.
{
  const report = buildRelationshipConflictReview({ edge: null, characters: [] });
  assert.deepEqual(report.directedAffinityComparisons, []);
  assert.equal(report.tagComparison.alignment, 'UNKNOWN');
  assert.equal(report.semanticSeparations[0].alignment, 'NOT_COMPARABLE');
}


// 5b. A repeated display name is an unresolved P_id anchor, never a first-match winner.
{
  const input = baseSnapshot();
  input.characters.push({ name: 'A', affinities: [{ targetName: 'B', affinityValue: 999 }], relationships: [] });
  const report = buildRelationshipConflictReview(input);
  assert.equal(report.directedAffinityComparisons[0].alignment, 'UNKNOWN');
  assert.match(report.directedAffinityComparisons[0].reason, /P_id/);
  assert.equal(report.tagComparison.alignment, 'UNKNOWN');
  assert.match(report.tagComparison.reason, /P_id/);
  assert.equal(report.semanticSeparations[0].rightValue.aCandidateCount, 2);
}


// 5c. A missing or ambiguous target endpoint also prevents a value-only name match from claiming P_id closure.
{
  const missingTarget = baseSnapshot();
  missingTarget.characters = missingTarget.characters.filter(character => character.name !== 'B');
  const missingReport = buildRelationshipConflictReview(missingTarget);
  assert.equal(missingReport.directedAffinityComparisons[0].alignment, 'UNKNOWN');
  assert.match(missingReport.directedAffinityComparisons[0].reason, /P_id/);

  const duplicateTarget = baseSnapshot();
  duplicateTarget.characters.push({ name: 'B', affinities: [{ targetName: 'A', affinityValue: -11 }], relationships: [] });
  const duplicateReport = buildRelationshipConflictReview(duplicateTarget);
  assert.equal(duplicateReport.directedAffinityComparisons[0].alignment, 'UNKNOWN');
  assert.match(duplicateReport.directedAffinityComparisons[0].reason, /P_id/);
  assert.equal(duplicateReport.directedAffinityComparisons[1].alignment, 'UNKNOWN');
}

// 6. Tag comparison preserves duplicates and raw strings; blank UI rows remain draft-only UNKNOWN.
{
  const duplicate = baseSnapshot();
  duplicate.edge.tags = ['朋友', '朋友'];
  duplicate.characters[0].relationships = [{ with: 'B', type: '朋友' }, { with: 'B', type: '朋友' }];
  assert.equal(buildRelationshipConflictReview(duplicate).tagComparison.alignment, 'AGREES');
  assert.equal(buildRelationshipConflictReview(duplicate).tagComparison.characterRawValues.length, 2);

  const caseDiff = baseSnapshot();
  caseDiff.edge.tags = ['Friend'];
  caseDiff.characters[0].relationships = [{ with: 'B', type: 'friend' }];
  assert.equal(buildRelationshipConflictReview(caseDiff).tagComparison.alignment, 'CONFLICT');

  const whitespaceDiff = baseSnapshot();
  whitespaceDiff.edge.tags = ['朋友'];
  whitespaceDiff.characters[0].relationships = [{ with: 'B', type: ' 朋友 ' }];
  assert.equal(buildRelationshipConflictReview(whitespaceDiff).tagComparison.alignment, 'CONFLICT');

  const blankDraft = baseSnapshot();
  blankDraft.characters[0].relationships.push({ with: 'B', type: '  ' });
  const blankReport = buildRelationshipConflictReview(blankDraft);
  assert.equal(blankReport.tagComparison.alignment, 'UNKNOWN');
  assert.equal(blankReport.tagComparison.emptyDraftRowCount, 1);
  assert.deepEqual(blankReport.tagComparison.characterRawValues, ['朋友']);
  assert.match(blankReport.tagComparison.reason, /草稿输入/);
}

// 7. met vs row presence and sources vs event provenance are semantic separation cases, never inferred matches.
{
  const input = baseSnapshot();
  input.edge.met = false;
  input.edge.sources = ['meet', 'character-projection'];
  const report = buildRelationshipConflictReview(input);
  assert.deepEqual(report.semanticSeparations.map(row => row.alignment), ['NOT_COMPARABLE', 'NOT_COMPARABLE']);
  assert.deepEqual(report.semanticSeparations[0].leftValue, false);
  assert.deepEqual(report.semanticSeparations[1].leftValue, ['meet', 'character-projection']);
  assert.equal(report.semanticSeparations[1].rightValue, 'NO_EVENT_SNAPSHOT_BOUND_TO_THIS_REVIEW');
}

// 8. Snapshot fingerprint is stable for object key ordering, changes when source evidence changes, and does not mutate input.
{
  const one = baseSnapshot();
  const before = JSON.stringify(one);
  const reordered = {
    characters: one.characters,
    edge: { sources: ['meet'], met: true, tags: ['朋友'], bToA: -11, aToB: 23, b: 'B', a: 'A', id: 'A::B' },
  };
  assert.equal(fingerprintRelationshipConflictSnapshot(one), fingerprintRelationshipConflictSnapshot(reordered));
  const changed = baseSnapshot();
  changed.edge.sources = ['manual'];
  assert.notEqual(fingerprintRelationshipConflictSnapshot(one), fingerprintRelationshipConflictSnapshot(changed));
  buildRelationshipConflictReview(one);
  assert.equal(JSON.stringify(one), before);
  assert.equal(buildRelationshipConflictReview(one).sourceSnapshotFingerprint, buildRelationshipConflictReview(one).sourceSnapshotFingerprint);
}

// 9. Synthetic migration proof states remain non-executable and never permit a commit claim.
{
  const cases = [
    [{ executionAttempted: false, readback: 'NOT_OBSERVED' }, 'NOT_EXECUTED'],
    [{ executionAttempted: true, readback: 'NOT_OBSERVED' }, 'OUTCOME_UNKNOWN'],
    [{ executionAttempted: true, readback: 'MATCH_TARGET' }, 'APPLIED_CANDIDATE_NOT_COMMITTED'],
    [{ executionAttempted: true, readback: 'MATCH_SOURCE' }, 'SOURCE_STATE_STILL_OBSERVED'],
    [{ executionAttempted: true, readback: 'MISMATCH' }, 'READBACK_MISMATCH'],
    [{ executionAttempted: true, rollbackAttempted: true, readback: 'MATCH_SOURCE' }, 'ROLLBACK_STATE_READBACK_MATCHES_SOURCE'],
    [{ executionAttempted: true, rollbackAttempted: true, readback: 'MISMATCH' }, 'ROLLBACK_UNVERIFIED'],
    [{ executionAttempted: true, rollbackAttempted: true, readback: 'NOT_OBSERVED' }, 'OUTCOME_UNKNOWN'],
  ];
  for (const [input, expected] of cases) {
    const result = classifySyntheticMigrationProofEvidence(input);
    assert.equal(result.disposition, expected);
    assert.equal(result.commitClaimAllowed, false);
    assert.equal(result.executionPermitted, false);
  }
}

// 10. Source-backed reader inventory and package guarantees are explicit and immutable.
{
  assert.equal(RELATIONSHIP_CONFLICT_REVIEW_GUARANTEES.version, '20.61.5');
  assert.equal(RELATIONSHIP_CONFLICT_REVIEW_GUARANTEES.productionIntegration, 'NONE');
  assert.equal(RELATIONSHIP_CONFLICT_REVIEW_GUARANTEES.commitAllowed, false);
  assert.ok(Object.isFrozen(RELATIONSHIP_CONFLICT_READER_INVENTORY));
  for (const item of RELATIONSHIP_CONFLICT_READER_INVENTORY) {
    assert.ok(fs.existsSync(path.join(root, item.path)), `missing reader source ${item.path}`);
    const source = fs.readFileSync(path.join(root, item.path), 'utf8');
    assert.ok(source.includes(item.symbol), `source does not contain expected symbol ${item.symbol} in ${item.path}`);
  }
  assert.throws(() => RELATIONSHIP_CONFLICT_READER_INVENTORY.push({}), TypeError);
  assert.throws(() => RELATIONSHIP_CONFLICT_READER_INVENTORY[0].detail = 'tampered', TypeError);
}

console.log('V20.61.5 synthetic relationship conflict review passed: directed affinity, missing-vs-zero, duplicate evidence, draft blank rows, semantic non-comparability, stable fingerprints, rollback/OUTCOME_UNKNOWN proof boundary and source-backed reader inventory.');
