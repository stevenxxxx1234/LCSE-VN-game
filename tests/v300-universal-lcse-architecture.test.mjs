import assert from 'node:assert/strict';
import { LCSE_DOMAIN_CAPABILITY_CATALOG, getLcseDomainCapability } from '../.test-build/domain/lcse/capabilityCatalog.js';
import { registerLcseDomainAdapter, getLcseDomainAdapter, listLcseAdapterDescriptors, clearLcseDomainAdaptersForTests } from '../.test-build/domain/lcse/adapterRegistry.js';
import { buildCanonicalStructureSnapshot } from '../.test-build/domain/lcse/structureSnapshot.js';
import { buildRuleProtocol } from '../.test-build/domain/lcse/ruleProtocol.js';
import { buildEvidenceGraph } from '../.test-build/domain/lcse/evidenceGraph.js';
import { canonicalizeLcseJson, validateCanonicalStructureSnapshot } from '../.test-build/domain/lcseRuntime.js';
import { normalizeLcseRuntimeSnapshot, validateLcseRuntimeSnapshot } from '../.test-build/domain/lcse/persistence.js';

assert.equal(LCSE_DOMAIN_CAPABILITY_CATALOG.length, 17);
assert.equal(new Set(LCSE_DOMAIN_CAPABILITY_CATALOG.map(x => x.domainId)).size, 17);
assert.equal(getLcseDomainCapability('profession').adapterStatus, 'PARTIALLY_IMPLEMENTED');
for (const row of LCSE_DOMAIN_CAPABILITY_CATALOG.filter(x => x.domainId !== 'profession')) {
  assert.equal(row.adapterStatus, 'ADAPTER_NOT_REGISTERED', `${row.domainId} must not be advertised as implemented`);
}
assert.equal(getLcseDomainCapability('commerce').operationFamilies.includes('buy'), true);
assert.equal(getLcseDomainCapability('production').operationFamilies.includes('manufacture'), true);
assert.equal(getLcseDomainCapability('npc-autonomy').operationFamilies.includes('work'), true);
assert.equal(canonicalizeLcseJson({ b: 2, a: 1 }), canonicalizeLcseJson({ a: 1, b: 2 }), 'canonical request comparison must not rely on the non-cryptographic 32-bit hash alone');

clearLcseDomainAdaptersForTests();
const adapter = { domainId: 'test-domain', operationType: 'test.operation', adapterVersion: '1.0.0', supportedStructureTypes: ['test-structure'], riskLevel: 'LOW', getOperationScope: () => 'scope.test' };
const unregister = registerLcseDomainAdapter(adapter);
assert.equal(getLcseDomainAdapter('test.operation'), adapter);
assert.equal(listLcseAdapterDescriptors().length, 1);
assert.throws(() => registerLcseDomainAdapter({ ...adapter, adapterVersion: '2.0.0' }), /ALREADY_REGISTERED/);
unregister();
assert.equal(getLcseDomainAdapter('test.operation'), undefined);
clearLcseDomainAdaptersForTests();

const snapshot = buildCanonicalStructureSnapshot({
  snapshotId: 'snapshot.test.1', capturedAt: 100, worldTime: 42, worldVersion: 9,
  canonicalizerId: 'game.canonicalizer', canonicalizerVersion: '1.0.0',
  structures: [{ structureId: 'faction.1', structureType: 'faction', schemaVersion: 1,
    lifecycleStatus: 'active', entityVersion: null, versionScope: 'WORLD', owner: 'game',
    payload: { name: 'Faction' }, sourceRef: 'world-store:faction.1' }],
  completeness: 'CLOSED_FOR_OPERATION_SCOPE', missingStructureRefs: [], limitations: ['Faction has no independent entity version; guarded by worldVersion.'],
});
assert.equal(snapshot.structures[0].entityVersion, null);
assert.equal(snapshot.structures[0].versionScope, 'WORLD');
assert.equal(validateCanonicalStructureSnapshot({ ...snapshot, structures: [{ ...snapshot.structures[0], entityVersion: 4 }] }).valid, false,
  'WORLD-scoped objects must not receive fabricated entity versions');

const protocol = buildRuleProtocol({ protocolId: 'rp.test', protocolVersion: '1.0.0', goalId: 'goal.test', goalVersion: 1,
  eventId: 'event.test', transitionId: 'transition.test', snapshotId: snapshot.snapshotId,
  rules: [{ ruleId: 'rule.test', predicateRefId: 'predicate.test', layer: 1, ruleRef: 'domain.rule.v1',
    description: 'The scoped precondition is true', expectedVerdict: 'TRUE', observedVerdict: 'TRUE', evidenceRefs: ['evidence.test'] }] });
const graph = buildEvidenceGraph({ graphId: 'graph.test', goalId: 'goal.test', goalVersion: 1, eventId: 'event.test', snapshotId: snapshot.snapshotId,
  nodes: [{ evidenceId: 'evidence.test', predicateRefId: 'predicate.test', sourceKind: 'AUTHORITATIVE_STORE',
    sourceRef: 'store:test', sourceVersion: 'world:9', scope: 'test.operation', observedAt: 100, owner: 'game',
    trust: 'AUTHORITATIVE', verdict: 'TRUE', resolvesPredicate: true }] }, protocol);
assert.equal(graph.closureVerdict, 'TRUE');
assert.throws(() => buildEvidenceGraph({ graphId: 'graph.untrusted', goalId: 'goal.test', goalVersion: 1, eventId: 'event.test', snapshotId: snapshot.snapshotId,
  nodes: [{ evidenceId: 'evidence.ai', predicateRefId: 'predicate.test', sourceKind: 'AI_PROPOSAL', sourceRef: 'model:proposal',
    sourceVersion: 'prompt:1', scope: 'test.operation', observedAt: 100, owner: 'ai', trust: 'UNVERIFIED', verdict: 'TRUE', resolvesPredicate: true }] }, protocol), /UNTRUSTED_EVIDENCE_CANNOT_RESOLVE/);

const empty = normalizeLcseRuntimeSnapshot({ schemaVersion: 1, runs: [] });
assert.deepEqual(empty, { schemaVersion: 1, runs: [] });
assert.equal(validateLcseRuntimeSnapshot(empty).valid, true);
assert.equal(normalizeLcseRuntimeSnapshot({ schemaVersion: 1, runs: [{ phase: 'VERIFIED_COMMITTED' }] }), null,
  'invalid persisted operations must fail closed, not be silently discarded');

console.log('V20.65 universal LCSE architecture and cross-domain contract tests passed');
