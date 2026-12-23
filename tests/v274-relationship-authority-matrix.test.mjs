import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const {
  RELATIONSHIP_AUTHORITY_AUDIT,
  summarizeRelationshipAuthorityAudit,
} = await import('../.test-build/domain/relationshipAuthorityMatrix.js');

const audit = RELATIONSHIP_AUTHORITY_AUDIT;
assert.equal(audit.version, '20.61.0');
assert.equal(audit.kind, 'READ_ONLY_SOURCE_AUTHORITY_AUDIT');
assert.equal(audit.overallStatus, 'PARTIAL_DUAL_SOURCE_REMAINS');
assert.equal(audit.productionIntegration, 'NONE');
assert.equal(audit.rows.length, 8);
assert.equal(audit.mutationPaths.length, 12);

const expectedRows = [
  'pair-endpoints-and-store-key',
  'directed-affinity-values',
  'relationship-type-labels',
  'acquaintance-met-state',
  'edge-sources-metadata',
  'story-erotic-shared-affinity',
  'faction-membership-and-control',
  'relationship-temporal-lifecycle',
];
assert.deepEqual(audit.rows.map(row => row.id), expectedRows);

const expectedPaths = [
  'formal-pair-set',
  'formal-pair-remove',
  'meeting-mark',
  'story-erotic-interaction',
  'passive-affinity-drift',
  'story-cruise-aggregate',
  'quick-gift-goodwill',
  'protagonist-exclusive-cleanup',
  'character-rename',
  'character-purge',
  'world-initialize-reset',
  'legacy-orphan-api',
];
assert.deepEqual(audit.mutationPaths.map(row => row.id), expectedPaths);

for (const row of audit.rows) {
  assert.ok(row.fact.length > 0, `${row.id}: missing fact description`);
  assert.ok(row.currentRepresentation.length > 0, `${row.id}: missing representation`);
  assert.ok(row.activeEvidence.length > 0, `${row.id}: missing source evidence`);
  assert.ok(row.unresolved.length > 0, `${row.id}: missing uncertainty boundary`);
  for (const evidence of row.activeEvidence) {
    assert.ok(evidence.path.endsWith('.ts') || evidence.path.endsWith('.tsx') || evidence.path.endsWith('.mjs') || evidence.path.endsWith('.md'));
    assert.ok(fs.existsSync(path.join(root, evidence.path)), `${row.id}: evidence source missing: ${evidence.path}`);
    assert.ok(evidence.symbol.length > 0);
    assert.ok(evidence.detail.length > 0);
  }
}
for (const row of audit.mutationPaths) {
  assert.ok(row.operation.length > 0);
  assert.ok(row.transactionBoundary.length > 0);
  assert.ok(row.storesTouched.length > 0);
  assert.ok(row.domainEventCoverage.length > 0);
  assert.ok(row.caveat.length > 0);
}

const byId = Object.fromEntries(audit.rows.map(row => [row.id, row]));
assert.equal(byId['pair-endpoints-and-store-key'].resolution, 'CURRENT_EDGE_INDEX');
assert.equal(byId['directed-affinity-values'].resolution, 'DUAL_PERSISTED_UNRESOLVED');
assert.equal(byId['relationship-type-labels'].resolution, 'DUAL_PERSISTED_UNRESOLVED');
assert.equal(byId['acquaintance-met-state'].resolution, 'EDGE_FLAG_WITH_CHARACTER_COMPATIBILITY_SIGNAL');
assert.equal(byId['edge-sources-metadata'].resolution, 'EDGE_METADATA_NOT_EVENT_PROVENANCE');
assert.equal(byId['story-erotic-shared-affinity'].resolution, 'SHARED_ACROSS_INTERACTION_MODES');
assert.equal(byId['faction-membership-and-control'].resolution, 'SEPARATE_DOMAIN');
assert.equal(byId['relationship-temporal-lifecycle'].resolution, 'NOT_MODELLED');

// Preserve the current directed two-value contract and make the dual-source gap explicit.
assert.ok(byId['directed-affinity-values'].currentRepresentation.some(value => value.includes('RelationEdge.aToB / RelationEdge.bToA')));
assert.ok(byId['directed-affinity-values'].currentRepresentation.some(value => value.includes('Character.affinities')));
assert.ok(byId['relationship-type-labels'].currentRepresentation.some(value => value.includes('RelationEdge.tags')));
assert.ok(byId['relationship-type-labels'].currentRepresentation.some(value => value.includes('Character.relationships')));
assert.ok(byId['relationship-type-labels'].unresolved.some(value => value.includes('自由字符串')));
assert.ok(byId['directed-affinity-values'].unresolved.some(value => value.includes('投影失败')));
assert.ok(byId['relationship-temporal-lifecycle'].unresolved.some(value => value.includes('tombstone')));
assert.ok(byId['faction-membership-and-control'].unresolved.some(value => value.includes('不得把')));

// Faction political/organizational links and interpersonal social edges remain separate domains.
assert.equal(byId['faction-membership-and-control'].resolution, 'SEPARATE_DOMAIN');
assert.ok(byId['faction-membership-and-control'].currentRepresentation.some(value => value.includes('memberCharacterIds')));

// The legacy direct-sync API is catalogued, not revived or deleted.
const legacyPath = audit.mutationPaths.find(row => row.id === 'legacy-orphan-api');
assert.deepEqual(legacyPath.commandTypes, []);
assert.match(legacyPath.transactionBoundary, /未发现引用/);
assert.match(legacyPath.caveat, /不删除/);

// All static evidence metadata is deeply immutable.
assert.ok(Object.isFrozen(audit));
assert.ok(Object.isFrozen(audit.rows));
assert.ok(Object.isFrozen(audit.mutationPaths));
assert.ok(Object.isFrozen(audit.globalLimitations));
for (const row of audit.rows) {
  assert.ok(Object.isFrozen(row));
  assert.ok(Object.isFrozen(row.currentRepresentation));
  assert.ok(Object.isFrozen(row.activeEvidence));
  assert.ok(Object.isFrozen(row.unresolved));
  for (const evidence of row.activeEvidence) assert.ok(Object.isFrozen(evidence));
}
for (const pathRow of audit.mutationPaths) {
  assert.ok(Object.isFrozen(pathRow));
  assert.ok(Object.isFrozen(pathRow.commandTypes));
  assert.ok(Object.isFrozen(pathRow.storesTouched));
}
assert.throws(() => audit.rows.push({}), TypeError);
assert.throws(() => audit.rows[0].currentRepresentation.push('mutated'), TypeError);
assert.throws(() => audit.mutationPaths[0].storesTouched.push('mutated'), TypeError);

const summary = summarizeRelationshipAuthorityAudit();
assert.equal(summary.rowCount, 8);
assert.equal(summary.mutationPathCount, 12);
assert.equal(summary.hasUnresolvedDualSources, true);
assert.equal(summary.productionIntegrated, false);
assert.deepEqual(summary.resolutionCounts, {
  CURRENT_EDGE_INDEX: 1,
  DUAL_PERSISTED_UNRESOLVED: 2,
  EDGE_FLAG_WITH_CHARACTER_COMPATIBILITY_SIGNAL: 1,
  EDGE_METADATA_NOT_EVENT_PROVENANCE: 1,
  SHARED_ACROSS_INTERACTION_MODES: 1,
  SEPARATE_DOMAIN: 1,
  NOT_MODELLED: 1,
});

console.log('V20.61.0 relationship authority matrix: 8 evidence rows, 12 mutation paths, unresolved dual persistence, deep immutability, source references and non-runtime boundary passed.');
