import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const {
  RELATIONSHIP_FIELD_AUTHORITY_READINESS,
  buildRelationshipFieldAuthorityReadinessReport,
  summarizeRelationshipFieldAuthorityReadiness,
} = require('../.test-build/domain/relationshipFieldAuthorityReadiness.js');
const { RELATIONSHIP_REVERSIBLE_MIGRATION_CONTRACT_DRAFT } = require('../.test-build/domain/relationshipReversibleMigrationContract.js');
const { RELATIONSHIP_AUTHORITY_AUDIT } = require('../.test-build/domain/relationshipAuthorityMatrix.js');

const FIXTURE_SCOPE = 'SYNTHETIC_ONLY_NOT_REAL_SAVE_OR_LIVE_JOURNAL';
assert.equal(FIXTURE_SCOPE, 'SYNTHETIC_ONLY_NOT_REAL_SAVE_OR_LIVE_JOURNAL');

const event = (overrides = {}) => ({
  schemaVersion: 1,
  eventId: 'evt_synthetic_field_001',
  commandId: 'cmd_synthetic_field_001',
  commandFingerprint: 'fingerprint-synthetic-field',
  commandType: 'relationship.set',
  actorId: 'system',
  targetId: null,
  origin: 'relationship:sync-pair',
  transactionId: 'tx_synthetic_field_001',
  occurredAt: 100,
  worldVersionBefore: 1,
  worldVersionAfter: 2,
  status: 'committed',
  journalSequence: 1,
  parametersSummary: { tags: ['朋友'] },
  resultSummary: { ok: true },
  ...overrides,
});

// 1. Field-level catalog covers edge directions, tags/met/sources and both Character projections.
const catalog = RELATIONSHIP_FIELD_AUTHORITY_READINESS;
assert.equal(catalog.version, '20.61.4');
assert.equal(catalog.kind, 'READ_ONLY_RELATIONSHIP_FIELD_AUTHORITY_READINESS');
assert.equal(catalog.sourceAuthorityStatus, 'PARTIAL_DUAL_SOURCE_REMAINS');
assert.equal(catalog.productionIntegration, 'NONE');
const expectedFields = [
  'edge-endpoint-key-and-id',
  'edge-a-to-b',
  'edge-b-to-a',
  'edge-tags',
  'edge-met',
  'edge-sources',
  'character-affinities',
  'character-relationships',
  'marriage-romance-compatibility',
  'story-interaction-shared-affinity',
];
assert.deepEqual(catalog.fieldRows.map(row => row.id), expectedFields);
for (const row of catalog.fieldRows) {
  assert.ok(row.field.length > 0);
  assert.ok(row.currentRepresentations.length > 0);
  assert.ok(row.sourceEvidence.length > 0);
  assert.ok(row.currentWriteSemantics.length > 0);
  assert.ok(row.readSemantics.length > 0);
  assert.ok(row.eventEvidenceLimits.length > 0);
  assert.ok(row.migrationRequirements.length > 0);
  for (const source of row.sourceEvidence) {
    assert.ok(fs.existsSync(path.join(root, source.path)), `${row.id}: source path missing: ${source.path}`);
    assert.ok(source.symbol.length > 0 && source.detail.length > 0);
  }
}
const byField = Object.fromEntries(catalog.fieldRows.map(row => [row.id, row]));
assert.equal(byField['edge-a-to-b'].status, 'DUAL_PERSISTED_UNRESOLVED');
assert.equal(byField['edge-b-to-a'].status, 'DUAL_PERSISTED_UNRESOLVED');
assert.equal(byField['edge-tags'].status, 'DUAL_PERSISTED_UNRESOLVED');
assert.equal(byField['edge-met'].status, 'EDGE_FLAG_WITH_CHARACTER_COMPATIBILITY_SIGNAL');
assert.equal(byField['edge-sources'].status, 'EDGE_METADATA_NOT_EVENT_PROVENANCE');
assert.equal(byField['marriage-romance-compatibility'].status, 'DERIVED_COMPATIBILITY_RULE_NOT_SEPARATE_FIELD');
assert.match(byField['edge-a-to-b'].migrationRequirements.join(' '), /missing direction/i);
assert.match(byField['edge-tags'].currentWriteSemantics.join(' '), /empty array/);
assert.match(byField['character-relationships'].sourceEvidence.map(row => row.detail).join(' '), /blank row/i);
assert.match(byField['marriage-romance-compatibility'].currentWriteSemantics.join(' '), /male-multiple-wives/i);

// 2. V278 crosswalk preserves the V274 12-path inventory; does not invent a 13th live writer.
assert.equal(catalog.mutationCrosswalk.length, RELATIONSHIP_AUTHORITY_AUDIT.mutationPaths.length);
assert.equal(catalog.possibleUndisclosedCharacterPayloadEntrances.length, 2);
assert.ok(catalog.possibleUndisclosedCharacterPayloadEntrances.every(row => row.sourcePath === 'stores/useCharacterStore.ts'));
assert.ok(catalog.possibleUndisclosedCharacterPayloadEntrances.every(row => row.eventSummaryFact.includes('displayName only')));
assert.deepEqual(
  catalog.mutationCrosswalk.map(row => row.mutationPathId),
  RELATIONSHIP_AUTHORITY_AUDIT.mutationPaths.map(row => row.id),
);
for (const row of catalog.mutationCrosswalk) {
  assert.ok(row.sourceCommandBoundary.length > 0);
  assert.ok(row.evidenceLimit.length > 0);
  assert.ok(Array.isArray(row.matchers));
  assert.ok(Array.isArray(row.directStoreWritesWithoutDedicatedEdgeEvent));
}
const quickGift = catalog.mutationCrosswalk.find(row => row.mutationPathId === 'quick-gift-goodwill');
assert.ok(quickGift.directStoreWritesWithoutDedicatedEdgeEvent.includes('useRelationStore.setAffinity'));
assert.match(quickGift.evidenceLimit, /item transaction/i);
const exclusiveCleanup = catalog.mutationCrosswalk.find(row => row.mutationPathId === 'protagonist-exclusive-cleanup');
assert.ok(exclusiveCleanup.directStoreWritesWithoutDedicatedEdgeEvent.includes('useRelationStore.removeEdge'));
const orphan = catalog.mutationCrosswalk.find(row => row.mutationPathId === 'legacy-orphan-api');
assert.equal(orphan.matchers.length, 0);

// 3. Real command evidence can be cross-checked by exact commandType/origin; absence stays scoped to input.
{
  const report = buildRelationshipFieldAuthorityReadinessReport([
    event(),
    event({
      eventId: 'evt_synthetic_field_002',
      commandId: 'cmd_synthetic_field_002',
      commandType: 'character.update',
      origin: 'relationship:pair-a',
      journalSequence: 2,
      parametersSummary: { fields: ['relationships', 'affinities'] },
    }),
    event({
      eventId: 'evt_synthetic_field_003',
      commandId: 'cmd_synthetic_field_003',
      commandType: 'character.create',
      origin: 'character-store:upsert',
      journalSequence: 3,
      parametersSummary: { displayName: 'Synthetic NPC' },
    }),
  ]);
  const observedSet = report.observations.find(row => row.mutationPathId === 'formal-pair-set');
  assert.equal(observedSet.observation, 'OBSERVED_IN_SUPPLIED_SNAPSHOT');
  assert.equal(observedSet.suppliedMatchingEventCount, 2);
  assert.deepEqual(observedSet.suppliedEvidenceKinds, ['CHARACTER_RELATION_FIELD_UPDATE', 'FORMAL_RELATION_SET']);
  const notObserved = report.observations.find(row => row.mutationPathId === 'passive-affinity-drift');
  assert.equal(notObserved.observation, 'NOT_OBSERVED_IN_SUPPLIED_SNAPSHOT');
  assert.equal(report.journalEvidence.completeness, 'NOT_ESTABLISHED');
  assert.equal(report.suppliedJournalCompleteness, 'NOT_ESTABLISHED');
  assert.equal(report.guarantees.absenceFromSuppliedJournalProvesNoEvent, false);
  assert.equal(report.guarantees.directEdgeWritesHavePerEdgeDomainEvent, false);
  assert.equal(report.journalEvidence.opaqueCharacterPayloadRecordCount, 1);
  const legacyObservation = report.observations.find(row => row.mutationPathId === 'legacy-orphan-api');
  assert.equal(legacyObservation.observation, 'NO_PRODUCTION_EVENT_PATH_KNOWN');
  assert.match(legacyObservation.limitation, /dormant|compatibility/i);
}

// 4. Malformed/unknown event snapshot never becomes an empty complete history.
{
  const report = buildRelationshipFieldAuthorityReadinessReport(null);
  assert.equal(report.journalEvidence.inputValid, false);
  assert.equal(report.suppliedJournalCompleteness, 'NOT_ESTABLISHED');
  assert.ok(report.journalEvidence.reasons.some(reason => reason.includes('不是 DomainEvent 数组')));
}

// 5. Migration plan is a data-only draft: every phase remains non-committing.
const contract = RELATIONSHIP_REVERSIBLE_MIGRATION_CONTRACT_DRAFT;
assert.equal(contract.version, '20.61.4');
assert.equal(contract.kind, 'DATA_ONLY_REVERSIBLE_MIGRATION_CONTRACT_DRAFT');
assert.equal(contract.status, 'DRAFT_NOT_EXECUTABLE');
assert.equal(contract.productionIntegration, 'NONE');
assert.equal(contract.saveSchemaChanged, false);
assert.equal(contract.storeWrites, false);
assert.equal(contract.commandRegistered, false);
assert.equal(contract.idsMinted, false);
assert.equal(contract.migrationExecuted, false);
assert.equal(contract.authoritySwitchApproved, false);
assert.ok(contract.gates.some(gate => gate.id === 'real-source-save-fixture' && gate.status === 'REQUIRED'));
assert.ok(contract.gates.some(gate => gate.id === 'relation-id-assignment-policy' && gate.status === 'DEFERRED'));
assert.equal(contract.phases.length, 6);
assert.ok(contract.phases.every(phase => phase.commitAllowed === false));
for (const field of ['aToB / bToA', 'tags / Character.relationships', 'met', 'sources']) {
  assert.ok(contract.preservedFields.some(row => row.field === field), `migration contract missing preservation rule: ${field}`);
}
assert.ok(contract.prohibitions.some(item => item.includes('NPC purge')));
assert.ok(contract.prohibitions.some(item => item.includes('Story / Interaction / Cruise')));
assert.ok(Object.isFrozen(contract));
assert.ok(Object.isFrozen(contract.gates));
assert.ok(Object.isFrozen(contract.preservedFields));
assert.ok(Object.isFrozen(contract.phases));
assert.throws(() => contract.phases.push({}), TypeError);
assert.throws(() => contract.preservedFields[0].sourcePaths.push('bad'), TypeError);

// 6. Catalog, crosswalk, observations and contract remain deeply immutable and deterministic.
assert.ok(Object.isFrozen(catalog));
assert.ok(Object.isFrozen(catalog.fieldRows));
assert.ok(Object.isFrozen(catalog.mutationCrosswalk));
assert.ok(Object.isFrozen(catalog.possibleUndisclosedCharacterPayloadEntrances));
assert.ok(Object.isFrozen(catalog.guarantees));
assert.throws(() => catalog.fieldRows.push({}), TypeError);
assert.throws(() => catalog.fieldRows[0].currentRepresentations.push('bad'), TypeError);
assert.throws(() => catalog.mutationCrosswalk[0].matchers.push({}), TypeError);
assert.throws(() => catalog.possibleUndisclosedCharacterPayloadEntrances.push({}), TypeError);
const one = buildRelationshipFieldAuthorityReadinessReport([event()]);
const two = buildRelationshipFieldAuthorityReadinessReport([event()]);
assert.deepEqual(one, two);
assert.ok(Object.isFrozen(one));
assert.ok(Object.isFrozen(one.observations));
const summary = summarizeRelationshipFieldAuthorityReadiness();
assert.equal(summary.fieldRowCount, 10);
assert.equal(summary.mutationPathCount, 12);
assert.equal(summary.hasRealSaveFixture, false);
assert.equal(summary.productionIntegrated, false);
assert.ok(summary.unresolvedDualPersistenceCount >= 4);

console.log('V20.61.4 synthetic-only relationship field authority tests passed: 10 field rows, 12 V274 mutation paths, event crosswalk, opaque Character payload warning, immutable non-executable migration contract and fail-closed history coverage.');
