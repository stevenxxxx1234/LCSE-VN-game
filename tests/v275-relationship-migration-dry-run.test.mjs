import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { buildRelationshipMigrationDryRun } = require('../.test-build/domain/relationshipMigrationDryRun.js');

// Existing behavioral cases deliberately declare complete caller snapshots.
// Separate cases below exercise the fail-closed behavior for unknown coverage.
const completeDryRun = input => buildRelationshipMigrationDryRun({
  ...input,
  snapshotCoverage: { characters: 'COMPLETE', relationEdges: 'COMPLETE' },
});

// All data below is synthetic test input. No real user save fixture is present
// in this repository or used by this test.
const SYNTHETIC_FIXTURE_SCOPE = 'SYNTHETIC_ONLY_NOT_REAL_SAVE';
assert.equal(SYNTHETIC_FIXTURE_SCOPE, 'SYNTHETIC_ONLY_NOT_REAL_SAVE');

const edge = (a, b, values = {}) => {
  const [left, right] = [a, b].sort();
  return {
    id: `${left}::${right}`, a: left, b: right,
    tags: [], aToB: 0, bToA: 0, met: true, sources: ['fixture'], ...values,
  };
};
const charactersAligned = () => [
  { name: 'Alice', affinities: [{ targetName: 'Bob', affinityValue: 63 }], relationships: [{ with: 'Bob', type: '朋友' }] },
  { name: 'Bob', affinities: [{ targetName: 'Alice', affinityValue: 41 }], relationships: [{ with: 'Alice', type: '朋友' }] },
];
const alignedEdges = () => ({
  'Alice::Bob': edge('Alice', 'Bob', { aToB: 63, bToA: 41, tags: ['朋友'] }),
});
const actionFor = report => report.pairDecisions[0]?.action;

// 1. Projection-only pair: dry-run proposes creation but never applies it.
{
  const report = completeDryRun({ characters: charactersAligned(), relationEdges: {} });
  assert.equal(actionFor(report), 'CREATE_FROM_CHARACTER_PROJECTION');
  assert.equal(report.summary.createCandidates, 1);
  assert.equal(report.guarantees.writesStores, false);
  assert.equal(report.guarantees.appliesMigration, false);
  assert.equal(report.pairDecisions[0].projection.aToB, 63);
  assert.equal(report.pairDecisions[0].projection.bToA, 41);
}

// 2. Both stores agree: keep the edge.
{
  const report = completeDryRun({ characters: charactersAligned(), relationEdges: alignedEdges() });
  assert.equal(actionFor(report), 'KEEP_MATCHED_EDGE');
  assert.equal(report.summary.keepMatched, 1);
}

// 3. Legacy reversed endpoints are normalized with the directed values swapped.
{
  const report = completeDryRun({
    characters: charactersAligned(),
    relationEdges: {
      'Bob::Alice': { id: 'Bob::Alice', a: 'Bob', b: 'Alice', tags: ['朋友'], aToB: 41, bToA: 63, met: true, sources: ['legacy'] },
    },
  });
  assert.equal(actionFor(report), 'KEEP_MATCHED_EDGE');
  assert.equal(report.pairDecisions[0].existingEdge.aToB, 63);
  assert.equal(report.pairDecisions[0].existingEdge.bToA, 41);
  assert.equal(report.edgeDecisions[0].normalizedEdge.id, 'Alice::Bob');
}

// 4. A full legacy projection would clear Edge-only tags; this remains a manual-review conflict, not an automatic reconciliation rule.
{
  const chars = [
    { name: 'Alice', affinities: [{ targetName: 'Bob', affinityValue: 10 }] },
    { name: 'Bob', affinities: [] },
  ];
  const report = completeDryRun({
    characters: chars,
    relationEdges: { 'Alice::Bob': edge('Alice', 'Bob', { aToB: 10, tags: ['夫妻'] }) },
  });
  assert.equal(actionFor(report), 'MANUAL_REVIEW');
  assert.match(report.pairDecisions[0].reasons.join('\n'), /覆盖边标签/);
}

// 5. met=false conflicts with an existing character-side relationship link.
{
  const report = completeDryRun({
    characters: charactersAligned(),
    relationEdges: { 'Alice::Bob': edge('Alice', 'Bob', { aToB: 63, bToA: 41, tags: ['朋友'], met: false }) },
  });
  assert.equal(actionFor(report), 'MANUAL_REVIEW');
  assert.match(report.pairDecisions[0].reasons.join('\n'), /met/);
}

// 6. One missing character-side direction does not overwrite the other edge direction.
{
  const report = completeDryRun({
    characters: [
      { name: 'Alice', affinities: [{ targetName: 'Bob', affinityValue: 15 }] },
      { name: 'Bob', affinities: [] },
    ],
    relationEdges: { 'Alice::Bob': edge('Alice', 'Bob', { aToB: 15, bToA: 37 }) },
  });
  assert.equal(actionFor(report), 'KEEP_EDGE_WITH_PARTIAL_CHARACTER_PROJECTION');
  assert.equal(report.pairDecisions[0].existingEdge.bToA, 37);
}

// 7. An edge with two present endpoints and no character-side projection is retained for review.
{
  const report = completeDryRun({
    characters: [{ name: 'Alice' }, { name: 'Bob' }],
    relationEdges: { 'Alice::Bob': edge('Alice', 'Bob', { tags: ['朋友'] }) },
  });
  assert.equal(actionFor(report), 'KEEP_EDGE_PENDING_REVIEW');
}

// 8. Orphan edges are reported as prune candidates only; the helper does not delete them.
{
  const report = completeDryRun({
    characters: [{ name: 'Alice' }],
    relationEdges: { 'Alice::Missing': edge('Alice', 'Missing') },
  });
  assert.equal(actionFor(report), 'PRUNE_ORPHAN_EDGE_CANDIDATE');
  assert.equal(report.edgeDecisions[0].action, 'PRUNE_ORPHAN_EDGE_CANDIDATE');
  assert.equal(report.guarantees.writesStores, false);
}

// 9. Conflicting duplicate affinity rows are never silently resolved by last-row-wins.
{
  const report = completeDryRun({
    characters: [
      { name: 'Alice', affinities: [{ targetName: 'Bob', affinityValue: 10 }, { targetName: 'Bob', affinityValue: 20 }] },
      { name: 'Bob' },
    ],
    relationEdges: {},
  });
  assert.equal(actionFor(report), 'MANUAL_REVIEW');
  assert.ok(report.diagnostics.some(item => item.code === 'AFFINITY_DUPLICATE_VALUE_CONFLICT'));
}

// 10. Identical duplicate affinity rows follow the existing deterministic normalization, with a warning.
{
  const report = completeDryRun({
    characters: [
      { name: 'Alice', affinities: [{ targetName: 'Bob', affinityValue: 10 }, { targetName: 'Bob', affinityValue: 10 }] },
      { name: 'Bob' },
    ],
    relationEdges: {},
  });
  assert.equal(actionFor(report), 'CREATE_FROM_CHARACTER_PROJECTION');
  assert.ok(report.diagnostics.some(item => item.code === 'AFFINITY_DUPLICATE_IDENTICAL_ROWS'));
}

// 11. Duplicate canonical edge pairs are rejected, even when the raw endpoints are reversed.
{
  const report = completeDryRun({
    characters: [{ name: 'Alice' }, { name: 'Bob' }],
    relationEdges: {
      'Alice::Bob': edge('Alice', 'Bob'),
      'Bob::Alice': { id: 'Bob::Alice', a: 'Bob', b: 'Alice', tags: [], aToB: 0, bToA: 0, met: true, sources: ['fixture'] },
    },
  });
  assert.equal(actionFor(report), 'REJECT_DUPLICATE_EDGE_PAIR');
  assert.equal(report.summary.rejectedDuplicatePairs, 1);
  assert.equal(report.edgeDecisions.filter(item => item.action === 'REJECT_DUPLICATE_EDGE_PAIR').length, 2);
}

// 12. Preflight-invalid edge values or identity keys are surfaced, not repaired.
{
  const report = completeDryRun({
    characters: [{ name: 'Alice' }, { name: 'Bob' }],
    relationEdges: { 'Alice::Bob': { ...edge('Alice', 'Bob'), id: 'wrong', aToB: 120 } },
  });
  assert.equal(report.edgeDecisions[0].action, 'REJECT_INVALID_EDGE');
  assert.ok(report.diagnostics.some(item => item.code === 'EDGE_NORMALIZATION_REJECTED'));
}

// 13. Reserved separator collisions are rejected at both edge and character projection boundaries.
{
  const edgeReport = completeDryRun({
    characters: [{ name: 'A::B' }, { name: 'C' }],
    relationEdges: { 'A::B::C': { id: 'A::B::C', a: 'A::B', b: 'C', tags: [], aToB: 0, bToA: 0, met: true, sources: [] } },
  });
  assert.equal(edgeReport.edgeDecisions[0].action, 'REJECT_INVALID_EDGE');
  assert.ok(edgeReport.diagnostics.some(item => item.code === 'CHARACTER_NAME_RESERVED_SEPARATOR'));
}

// 14. Non-finite values and dangling character-side targets remain explicit blockers/review items.
{
  const invalidValue = completeDryRun({
    characters: [
      { name: 'Alice', affinities: [{ targetName: 'Bob', affinityValue: Number.NaN }] },
      { name: 'Bob' },
    ],
    relationEdges: {},
  });
  assert.equal(actionFor(invalidValue), 'MANUAL_REVIEW');
  assert.ok(invalidValue.diagnostics.some(item => item.code === 'AFFINITY_VALUE_INVALID'));

  const dangling = completeDryRun({
    characters: [{ name: 'Alice', affinities: [{ targetName: 'Missing', affinityValue: 5 }] }],
    relationEdges: {},
  });
  assert.equal(actionFor(dangling), 'MANUAL_REVIEW');
  assert.ok(dangling.diagnostics.some(item => item.code === 'DANGLING_AFFINITY_TARGET'));
}

// 15. Duplicate character display names prevent automatic decisions for that name pair.
{
  const report = completeDryRun({
    characters: [{ name: 'Alice' }, { name: 'Alice' }, { name: 'Bob', affinities: [{ targetName: 'Alice', affinityValue: 2 }] }],
    relationEdges: {},
  });
  assert.equal(actionFor(report), 'MANUAL_REVIEW');
  assert.ok(report.diagnostics.some(item => item.code === 'DUPLICATE_CHARACTER_DISPLAY_NAME'));
}

// 16. The output is deterministic, deeply frozen, and the input snapshot is not mutated.
{
  const input = { characters: charactersAligned(), relationEdges: alignedEdges() };
  const before = JSON.stringify(input);
  const first = buildRelationshipMigrationDryRun(input);
  const second = buildRelationshipMigrationDryRun(input);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  assert.equal(JSON.stringify(input), before);
  assert.ok(Object.isFrozen(first));
  assert.ok(Object.isFrozen(first.pairDecisions));
  assert.ok(Object.isFrozen(first.pairDecisions[0]));
  assert.ok(Object.isFrozen(first.pairDecisions[0].reasons));
  assert.ok(Object.isFrozen(first.edgeDecisions));
  assert.ok(Object.isFrozen(first.diagnostics));
  assert.throws(() => first.pairDecisions.push({}), TypeError);
}

// 17. Missing edge snapshot is not interpreted as an empty graph.
{
  const report = completeDryRun({ characters: charactersAligned(), relationEdges: null });
  assert.equal(report.input.edgeSnapshotValid, false);
  assert.equal(actionFor(report), 'MANUAL_REVIEW');
  assert.ok(report.diagnostics.some(item => item.code === 'EDGE_SNAPSHOT_INVALID'));
}


// 18. Store key sorting and relationship projection locale sorting may differ; directed values still map by endpoint identity.
{
  const report = completeDryRun({
    characters: [
      { name: 'A', affinities: [{ targetName: 'a', affinityValue: 11 }] },
      { name: 'a', affinities: [{ targetName: 'A', affinityValue: 22 }] },
    ],
    relationEdges: { 'A::a': edge('A', 'a', { aToB: 11, bToA: 22 }) },
  });
  assert.equal(actionFor(report), 'KEEP_MATCHED_EDGE');
  assert.equal(report.pairDecisions[0].existingEdge.aToB, 11);
  assert.equal(report.pairDecisions[0].existingEdge.bToA, 22);
}

// 19. Preflight's duplicate tag/source cleanup is reused rather than recreated.
{
  const report = completeDryRun({
    characters: charactersAligned(),
    relationEdges: {
      'Alice::Bob': edge('Alice', 'Bob', { aToB: 63, bToA: 41, tags: ['朋友', '朋友'], sources: ['story', 'story'] }),
    },
  });
  assert.equal(actionFor(report), 'KEEP_MATCHED_EDGE');
  assert.deepEqual(report.pairDecisions[0].existingEdge.tags, ['朋友']);
  assert.deepEqual(report.pairDecisions[0].existingEdge.sources, ['story']);
}

// 20. A malformed Character row prevents false orphan pruning or edge creation.
{
  const report = completeDryRun({
    characters: [{ name: 'Alice' }, { invalid: true }],
    relationEdges: { 'Alice::Bob': edge('Alice', 'Bob') },
  });
  assert.equal(report.input.characterSnapshotValid, false);
  assert.equal(actionFor(report), 'MANUAL_REVIEW');
  assert.match(report.pairDecisions[0].reasons.join('\n'), /无法识别的行/);
}

// 21. Missing/partial Character coverage cannot turn an absent endpoint into an orphan-prune candidate.
{
  const report = buildRelationshipMigrationDryRun({
    characters: [{ name: 'Alice' }],
    relationEdges: { 'Alice::Missing': edge('Alice', 'Missing') },
  });
  assert.equal(report.input.characterSnapshotCoverage, 'UNVERIFIED');
  assert.equal(report.input.absenceInferenceAllowed, false);
  assert.equal(actionFor(report), 'MANUAL_REVIEW');
  assert.equal(report.edgeDecisions[0].action, 'NORMALIZE_CANDIDATE');
  assert.ok(!report.edgeDecisions.some(item => item.action === 'PRUNE_ORPHAN_EDGE_CANDIDATE'));
  assert.ok(report.diagnostics.some(item => item.code === 'CHARACTER_SNAPSHOT_COMPLETENESS_UNVERIFIED'));
}

// 22. Missing/partial edge coverage cannot turn a projected pair into a create candidate.
{
  const report = buildRelationshipMigrationDryRun({
    characters: charactersAligned(),
    relationEdges: {},
    snapshotCoverage: { characters: 'COMPLETE', relationEdges: 'PARTIAL' },
  });
  assert.equal(report.input.edgeSnapshotCoverage, 'PARTIAL');
  assert.equal(report.input.absenceInferenceAllowed, false);
  assert.equal(actionFor(report), 'MANUAL_REVIEW');
  assert.ok(report.diagnostics.some(item => item.code === 'EDGE_SNAPSHOT_PARTIAL'));
}

// 23. An explicitly complete empty edge graph still permits a projection-only candidate.
{
  const report = completeDryRun({ characters: charactersAligned(), relationEdges: {} });
  assert.equal(actionFor(report), 'CREATE_FROM_CHARACTER_PROJECTION');
  assert.equal(report.input.absenceInferenceAllowed, true);
}

// 24. Unicode and Chinese endpoint strings retain code-unit key ordering and directed values.
{
  const report = completeDryRun({
    characters: [
      { name: '张三', affinities: [{ targetName: 'alice', affinityValue: 17 }] },
      { name: 'alice', affinities: [{ targetName: '张三', affinityValue: 29 }] },
    ],
    relationEdges: { 'alice::张三': edge('alice', '张三', { aToB: 29, bToA: 17 }) },
  });
  assert.equal(actionFor(report), 'KEEP_MATCHED_EDGE');
  assert.equal(report.pairDecisions[0].a, 'alice');
  assert.equal(report.pairDecisions[0].b, '张三');
  assert.equal(report.pairDecisions[0].existingEdge.aToB, 29);
  assert.equal(report.pairDecisions[0].existingEdge.bToA, 17);
}

// 25. A malformed row invalidates a caller's COMPLETE Character claim.
{
  const report = buildRelationshipMigrationDryRun({
    characters: [{ name: 'Alice' }, { invalid: true }],
    relationEdges: { 'Alice::Missing': edge('Alice', 'Missing') },
    snapshotCoverage: { characters: 'COMPLETE', relationEdges: 'COMPLETE' },
  });
  assert.equal(report.input.characterSnapshotValid, false);
  assert.equal(report.input.absenceInferenceAllowed, false);
  assert.equal(actionFor(report), 'MANUAL_REVIEW');
  assert.ok(report.diagnostics.some(item => item.code === 'CHARACTER_ROW_INVALID'));
}

// 26. An unidentifiable invalid edge row blocks creation candidates from the entire edge snapshot.
{
  const report = completeDryRun({
    characters: charactersAligned(),
    relationEdges: {
      'bad-row': { id: 'wrong', a: 'x::y', b: 'z', tags: [], aToB: 0, bToA: 0, met: true, sources: [] },
    },
  });
  assert.equal(report.input.edgeSnapshotValid, true);
  assert.equal(report.input.absenceInferenceAllowed, false);
  assert.equal(actionFor(report), 'MANUAL_REVIEW');
  assert.ok(report.diagnostics.some(item => item.code === 'EDGE_SNAPSHOT_CONTAINS_INVALID_ROWS'));
  assert.equal(report.summary.createCandidates, 0);
}

// 27. Ambiguous duplicate display names invalidate the snapshot for absence inference.
{
  const report = buildRelationshipMigrationDryRun({
    characters: [{ name: 'Alice' }, { name: 'Alice' }],
    relationEdges: { 'Alice::Missing': edge('Alice', 'Missing') },
    snapshotCoverage: { characters: 'COMPLETE', relationEdges: 'COMPLETE' },
  });
  assert.equal(report.input.characterSnapshotValid, false);
  assert.equal(report.input.absenceInferenceAllowed, false);
  assert.equal(actionFor(report), 'MANUAL_REVIEW');
}

// 28. A near-match name with surrounding whitespace cannot prove a canonical endpoint is absent.
{
  const report = buildRelationshipMigrationDryRun({
    characters: [{ name: 'Alice' }, { name: ' Missing ' }],
    relationEdges: { 'Alice::Missing': edge('Alice', 'Missing') },
    snapshotCoverage: { characters: 'COMPLETE', relationEdges: 'COMPLETE' },
  });
  assert.equal(report.input.characterSnapshotValid, false);
  assert.equal(report.input.absenceInferenceAllowed, false);
  assert.equal(actionFor(report), 'MANUAL_REVIEW');
}

// 29. An orphan-looking edge is not a prune candidate unless both snapshots are complete.
{
  const report = buildRelationshipMigrationDryRun({
    characters: [{ name: 'Alice' }],
    relationEdges: { 'Alice::Missing': edge('Alice', 'Missing') },
    snapshotCoverage: { characters: 'COMPLETE', relationEdges: 'PARTIAL' },
  });
  assert.equal(report.input.absenceInferenceAllowed, false);
  assert.equal(actionFor(report), 'MANUAL_REVIEW');
  assert.equal(report.summary.orphanPruneCandidates, 0);
}

// 30. A partial Character set cannot support a create candidate even with complete edge coverage.
{
  const report = buildRelationshipMigrationDryRun({
    characters: charactersAligned(),
    relationEdges: {},
    snapshotCoverage: { characters: 'PARTIAL', relationEdges: 'COMPLETE' },
  });
  assert.equal(report.input.absenceInferenceAllowed, false);
  assert.equal(actionFor(report), 'MANUAL_REVIEW');
  assert.equal(report.summary.createCandidates, 0);
}

// 31. Canonically equivalent NFC/NFD strings can collide when localeCompare and code-unit key ordering disagree.
{
  const composed = '\u00e9';
  const decomposed = 'e\u0301';
  const report = completeDryRun({
    characters: [
      { name: composed, affinities: [{ targetName: decomposed, affinityValue: 11 }] },
      { name: decomposed, affinities: [{ targetName: composed, affinityValue: 22 }] },
    ],
    relationEdges: { [`${decomposed}::${composed}`]: edge(decomposed, composed, { aToB: 22, bToA: 11 }) },
  });
  assert.equal(actionFor(report), 'MANUAL_REVIEW');
  assert.ok(report.diagnostics.some(item => item.code === 'LOCALE_SORT_PROJECTION_KEY_COLLISION'));
  assert.equal(report.summary.createCandidates, 0);
}

console.log('V20.61.2 synthetic-only relationship dry-run tests passed: create/keep/manual/reject/orphan candidates, direction reversal, affinity/tag/met conflicts, duplicates, dangling references, separator collisions, immutability and deterministic output.');
