import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const mod = await import(path.join(root, '.test-build/domain/relationshipWorldIdentityReadiness.js'));

// 1. World identity, worldVersion and ResetEpoch are distinct evidence classes.
const byKey = new Map(mod.GAME_WORLD_IDENTITY_EVIDENCE.map(row => [row.key, row]));
assert.equal(byKey.get('game-world-id').status, 'NOT_ESTABLISHED');
assert.equal(byKey.get('world-version').status, 'PERSISTED_VERSION_NOT_NAMESPACE');
assert.equal(byKey.get('reset-epoch').status, 'NOT_ESTABLISHED');
assert.equal(byKey.get('character-id').status, 'ESTABLISHED_FOR_CHARACTER_ONLY');
assert.equal(byKey.get('country-city-faction-ids').status, 'ENTITY_ID_NOT_WORLD_ID');
assert.equal(byKey.get('world-reset').status, 'RESET_TRANSACTION_WITHOUT_EPOCH');
assert.equal(byKey.get('protagonist-new-round').status, 'NOT_LOCATED_IN_RUNTIME');
assert.ok(byKey.get('world-version').cannotInfer.some(value => value.includes('关系 ID 命名空间')));
assert.ok(byKey.get('country-city-faction-ids').cannotInfer.some(value => value.includes('WorldId')));
assert.ok(mod.WORLD_NAMESPACE_CANDIDATE_REQUIREMENTS.length >= 6);

// 2. A consistent pair-level set is not evidence for a count of TypedRelation instances.
{
  const input = {
    leftRows: [{ type: '配偶' }, { type: '恋人' }],
    rightRows: [{ type: '配偶' }, { type: '恋人' }],
    edgeTags: ['配偶', '恋人'],
  };
  const before = structuredClone(input);
  const report = mod.assessRelationshipLabelSet(input);
  assert.equal(report.status, 'CONSISTENT_ACTIVE_LABEL_SET');
  assert.deepEqual(report.projectedActiveTypes, ['配偶', '恋人']);
  assert.equal(report.canInferTypedRelationInstanceCount, false);
  assert.equal(report.canInferPerTagLifecycle, false);
  assert.deepEqual(input, before, 'read-only assessment must not mutate source arrays');
}

// 3. Duplicate Character rows are visible, but they do not prove repeated historical episodes.
{
  const report = mod.assessRelationshipLabelSet({
    leftRows: [{ type: '朋友' }, { type: '朋友' }],
    rightRows: [{ type: '朋友' }],
    edgeTags: ['朋友'],
  });
  assert.equal(report.status, 'CONSISTENT_ACTIVE_LABEL_SET');
  assert.equal(report.leftDuplicateCount, 1);
  assert.equal(report.rightDuplicateCount, 0);
  assert.equal(report.canInferTypedRelationInstanceCount, false);
}

// 4. Blank UI draft rows do not become active typed relationships.
{
  const report = mod.assessRelationshipLabelSet({
    leftRows: [{ type: '' }, { type: '朋友' }],
    rightRows: [{ type: '朋友' }],
    edgeTags: ['朋友'],
  });
  assert.equal(report.status, 'CONSISTENT_WITH_DRAFT_ROWS');
  assert.equal(report.blankDraftRowCount, 1);
  assert.equal(report.invalidCharacterTypeRowCount, 0);
  assert.deepEqual(report.projectedActiveTypes, ['朋友']);
}

// 5. Character-side asymmetry must remain visible and is not auto-mirrored.
{
  const report = mod.assessRelationshipLabelSet({
    leftRows: [{ type: '配偶' }],
    rightRows: [{ type: '亲属' }],
    edgeTags: ['配偶'],
  });
  assert.equal(report.status, 'MULTIPLE_CONFLICTS');
  assert.deepEqual(report.leftActiveTypes, ['配偶']);
  assert.deepEqual(report.rightActiveTypes, ['亲属']);
  assert.equal(report.canInferTypedRelationInstanceCount, false);
}

// 6. RelationEdge low-level setTags retains whitespace; don't silently trim it in the audit.
{
  const report = mod.assessRelationshipLabelSet({
    leftRows: [{ type: '朋友' }],
    rightRows: [{ type: '朋友' }],
    edgeTags: [' 朋友 '],
  });
  assert.equal(report.status, 'EDGE_PROJECTION_MISMATCH');
  assert.deepEqual(report.edgeActiveTypes, [' 朋友 ']);
}

// 7. Missing one source snapshot is UNKNOWN rather than an empty-set assumption.
{
  const report = mod.assessRelationshipLabelSet({ leftRows: [], rightRows: [] });
  assert.equal(report.status, 'UNKNOWN');
  assert.equal(report.canInferTypedRelationInstanceCount, false);
}

// 7a. Invalid non-string payloads are not silently reclassified as UI draft rows.
{
  const report = mod.assessRelationshipLabelSet({
    leftRows: [{ type: 42 }], rightRows: [{ type: '朋友' }], edgeTags: ['朋友', { malformed: true }],
  });
  assert.equal(report.status, 'INVALID_SOURCE_PAYLOAD');
  assert.equal(report.invalidCharacterTypeRowCount, 1);
  assert.equal(report.invalidEdgeTagCount, 1);
  assert.equal(report.canInferTypedRelationInstanceCount, false);
}

// 7b. met and row-presence evidence stay distinct; false + rows remains a conflict candidate.
{
  const falseWithRows = mod.assessRelationshipMetEvidence({
    edgeMet: false, leftAffinityRowPresent: true, rightAffinityRowPresent: false,
    leftRelationshipRowPresent: false, rightRelationshipRowPresent: false, anyProjectableCharacterRowPresent: true,
  });
  assert.equal(falseWithRows.status, 'EDGE_FALSE_WITH_CHARACTER_ROWS');
  assert.equal(falseWithRows.projectionWouldCreateMetTrue, true);
  assert.equal(falseWithRows.bothAffinityRowsPresent, false);
  assert.equal(falseWithRows.metCanBeInferredFromAffinityValue, false);

  const zeroAffinityRows = mod.assessRelationshipMetEvidence({
    edgeMet: true, leftAffinityRowPresent: true, rightAffinityRowPresent: true,
    leftRelationshipRowPresent: false, rightRelationshipRowPresent: false,
  });
  assert.equal(zeroAffinityRows.status, 'EDGE_TRUE_WITH_CHARACTER_ROWS');
  assert.equal(zeroAffinityRows.bothAffinityRowsPresent, true);

  const incomplete = mod.assessRelationshipMetEvidence({ edgeMet: false, leftAffinityRowPresent: true });
  assert.equal(incomplete.status, 'UNKNOWN');

  const rawRowsOnly = mod.assessRelationshipMetEvidence({
    edgeMet: false, leftAffinityRowPresent: true, rightAffinityRowPresent: false,
    leftRelationshipRowPresent: false, rightRelationshipRowPresent: false,
  });
  assert.equal(rawRowsOnly.status, 'EDGE_FALSE_WITH_CHARACTER_ROWS');
  assert.equal(rawRowsOnly.projectionWouldCreateMetTrue, null, 'raw row presence alone does not prove projection eligibility');
}
assert.equal(mod.RELATIONSHIP_MET_EVIDENCE.currentProductionFalseWritesFound, false);
assert.equal(mod.RELATIONSHIP_MET_EVIDENCE.persistedLegacyFalseStillPossible, true);

// 8. Mutation origins are classified only by exact known evidence; new origins fail closed.
{
  const report = mod.auditRelationshipMutationOrigins([
    'relationship:sync-pair',
    'relationship:characters-met',
    'brand-new-origin-without-source-audit',
  ]);
  assert.equal(report.status, 'UNREGISTERED_ORIGINS');
  assert.deepEqual(report.matchedEvidenceIds, ['mark-met', 'pair-sync']);
  assert.deepEqual(report.unregisteredOrigins, ['brand-new-origin-without-source-audit']);
  assert.ok(report.unobservedEvidenceIds.includes('world-reset'));
}

// 8a. Runtime affinity projection is classified separately from full world-initialize bootstrap.
{
  const report = mod.auditRelationshipMutationOrigins(['relationship:project-changed-affinity-directions']);
  assert.equal(report.status, 'COVERED');
  assert.deepEqual(report.matchedEvidenceIds, ['runtime-affinity-delta-projection']);
}

// 9. Dormant legacy routes remain labelled as such; they are not promoted to production.
assert.equal(mod.RELATIONSHIP_MUTATION_EVIDENCE.find(row => row.id === 'legacy-migrate-from-characters').evidenceClass, 'NO_PRODUCTION_CALLER_FOUND');
assert.equal(mod.RELATIONSHIP_MUTATION_EVIDENCE.find(row => row.id === 'legacy-relationship-sync-module').evidenceClass, 'NO_PRODUCTION_CALLER_FOUND');
assert.ok(mod.RELATIONSHIP_MUTATION_EVIDENCE.find(row => row.id === 'pair-sync').writes.some(value => value.includes('Replaces')));
assert.ok(mod.RELATIONSHIP_MUTATION_EVIDENCE.find(row => row.id === 'character-purge').readbackAndJournalLimits.some(value => value.includes('tombstone')));

// 10. Catalogs are deeply immutable and audit module remains standalone.
assert.ok(Object.isFrozen(mod.GAME_WORLD_IDENTITY_EVIDENCE));
assert.ok(Object.isFrozen(mod.GAME_WORLD_IDENTITY_EVIDENCE[0]));
assert.ok(Object.isFrozen(mod.RELATIONSHIP_MUTATION_EVIDENCE));
assert.ok(Object.isFrozen(mod.RELATIONSHIP_READER_EVIDENCE));
assert.ok(Object.isFrozen(mod.RELATIONSHIP_MET_EVIDENCE));
assert.throws(() => { mod.RELATIONSHIP_MUTATION_EVIDENCE[0].writes.push('tamper'); }, TypeError);
const source = fs.readFileSync(path.join(root, 'domain/relationshipWorldIdentityReadiness.ts'), 'utf8');
assert.doesNotMatch(source, /from\s+['"]\.\.\/(stores|services|components)\//);
assert.doesNotMatch(source, /createCharacterId\s*\(|crypto\.randomUUID\s*\(|setState\s*\(/);

console.log('V20.61.8 world identity, pair label cardinality, met evidence, mutation origins, and read-only contracts passed');
