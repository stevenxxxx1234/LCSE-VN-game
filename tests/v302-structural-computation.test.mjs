import assert from 'node:assert/strict';
import { buildCanonicalStructureSnapshot } from '../.test-build/domain/lcse/structureSnapshot.js';
import {
  evaluateStructuralComputation,
  validateStructuralComputationScope,
  validateSnapshotAgainstStructuralScope,
  classifyStructuralRecomputation,
  validateStructuralOperationContract,
} from '../.test-build/domain/lcse/structuralComputation.js';

const baseScope = (mode = 'LOCAL_OPEN') => ({
  schemaVersion: 1, computationId: 'calc-1', computationVersion: 1, logicLevel: 'TASK',
  semanticScope: { scopeId: 'scope-local', version: '1.0', description: 'one bounded task scope' },
  precision: 'FUNCTIONAL', mode,
  targetAnchors: [{ targetRef: 'character-A', structureType: 'character', anchorKind: 'KNOWN_SEMANTIC', sourceRef: 'identity-registry:A', semanticBaseRef: 'character-contract:v1', isProofPremise: false }],
  includedStructureRefs: ['character-A', 'faction-B'], excludedStructureRefs: ['region-outside'], unknownBoundaryRefs: mode === 'FINITE_CLOSED' ? [] : ['unobserved-region'],
  dimensions: ['IDENTITY', 'CORE_ELEMENTS', 'RELATIONS', 'TEMPORAL'],
  temporalBoundary: { from: 0, to: 10, timeModel: 'world-tick-v1' },
  spatialBoundary: { mode: 'LOCAL', regionRefs: ['region-1'] },
  invalidatedBy: ['TARGET_VERSION', 'RULE_VERSION', 'EVIDENCE_VERSION', 'SCOPE_CHANGE', 'TIME_ADVANCE', 'TOPOLOGY_CHANGE'],
  budget: { maxStructures: 10, maxRelations: 10, maxCandidateEvaluations: 10 },
  nonPromotionRule: 'LOCAL_RESULT_NEVER_IMPLIES_GLOBAL_COMPLETENESS',
});
const snapshot = (completeness = 'PARTIAL') => ({
  schemaVersion: 1, snapshotId: 'snap-1', canonicalizerId: 'canonicalizer', canonicalizerVersion: '1.0',
  capturedAt: 5, worldTime: 5, worldVersion: 1,
  structures: [
    { structureId: 'character-A', structureType: 'character', schemaVersion: 1, lifecycleStatus: 'ACTIVE', entityVersion: 1, versionScope: 'ENTITY', owner: 'character-domain', payload: {}, sourceRef: 'character-store:A' },
    { structureId: 'faction-B', structureType: 'faction', schemaVersion: 1, lifecycleStatus: 'ACTIVE', entityVersion: 2, versionScope: 'ENTITY', owner: 'faction-domain', payload: {}, sourceRef: 'faction-store:B' },
  ], completeness, missingStructureRefs: completeness === 'CLOSED_FOR_OPERATION_SCOPE' ? [] : ['unobserved-region'], limitations: ['scope-limited read'],
});
const candidate = (patch = {}) => ({
  candidateId: 'member-is-active', description: 'membership relation is active', dimension: 'RELATIONS', evidenceRefs: ['evidence-1'],
  applicability: 'TRUE', necessity: 'NECESSARY', alternativeCheck: 'NO_VALID_ALTERNATIVE',
  redundancy: 'NON_REDUNDANT', ...patch,
});
const input = (patch = {}) => ({
  scope: baseScope(), snapshot: snapshot(),
  relations: [{ relationId: 'edge-1', relationType: 'MEMBER_OF', fromRef: 'character-A', toRef: 'faction-B', sourceRef: 'membership-store', verdict: 'TRUE' }],
  candidates: [candidate()], targetIdentityChecked: true, categoryBoundaryChecked: true,
  resultCorrespondenceChecked: true, evidenceClosure: 'TRUE', candidateSetSufficiency: 'TRUE', minimalityChecked: true, ...patch,
});

assert.deepEqual(validateStructuralComputationScope(baseScope()), []);
assert.ok(validateStructuralComputationScope({}).length > 0, 'malformed untrusted scope must fail closed without throwing');
const local = evaluateStructuralComputation(input());
assert.equal(local.verdict, 'LOCAL_SCOPE_ESTABLISHED');
assert.equal(local.evidenceVerdict, 'TRUE');
assert.equal(local.globalCompleteness, false);
assert.ok(local.stages.includes('RESULT_CORRESPONDENCE'));
assert.ok(local.limitations.includes('UNOBSERVED_WORLD_REMAINS_OPEN'));

const finiteScope = baseScope('FINITE_CLOSED');
const finite = evaluateStructuralComputation(input({ scope: finiteScope, snapshot: snapshot('CLOSED_FOR_OPERATION_SCOPE') }));
assert.equal(finite.verdict, 'CLOSED_SCOPE_ESTABLISHED');
assert.equal(finite.globalCompleteness, false, 'finite operation closure must not be promoted to world closure');
assert.equal(evaluateStructuralComputation(input({ snapshot: snapshot('CLOSED_FOR_OPERATION_SCOPE') })).verdict, 'LOCAL_SCOPE_ESTABLISHED', 'a locally closed snapshot may still leave the wider world open');

assert.equal(evaluateStructuralComputation(input({ evidenceClosure: 'UNKNOWN' })).verdict, 'NEEDS_MORE_EVIDENCE');
assert.equal(evaluateStructuralComputation(input({ evidenceClosure: 'FALSE' })).verdict, 'REJECTED');
assert.equal(evaluateStructuralComputation(input({ relations: [{ ...input().relations[0], verdict: 'CONFLICT' }] })).verdict, 'CONFLICTED');
assert.equal(evaluateStructuralComputation(input({ relations: [{ ...input().relations[0], verdict: 'UNKNOWN' }] })).verdict, 'NEEDS_MORE_EVIDENCE');
assert.equal(evaluateStructuralComputation(input({ candidates: [candidate({ necessity: 'CONFLICT' })] })).verdict, 'CONFLICTED');
assert.equal(evaluateStructuralComputation(input({ targetIdentityChecked: false })).verdict, 'NEEDS_MORE_EVIDENCE');
assert.equal(evaluateStructuralComputation(input({ candidates: [candidate({ redundancy: 'REDUNDANT' })] })).verdict, 'REJECTED');
assert.equal(evaluateStructuralComputation(input({ scope: { ...baseScope(), budget: { maxStructures: 1, maxRelations: 10, maxCandidateEvaluations: 10 } } })).verdict, 'BUDGET_EXCEEDED');

const badScope = { ...baseScope(), excludedStructureRefs: ['character-A'] };
assert.ok(validateStructuralComputationScope(badScope).includes('SCOPE_INCLUDE_EXCLUDE_OVERLAP'));
assert.ok(validateStructuralComputationScope({ ...baseScope('FINITE_CLOSED'), unknownBoundaryRefs: ['unknown'] }).includes('FINITE_SCOPE_CANNOT_DECLARE_UNKNOWN_BOUNDARY'));
assert.ok(validateSnapshotAgainstStructuralScope(snapshot(), { ...baseScope(), temporalBoundary: { from: 8, to: 10, timeModel: 'world-tick-v1' } }).includes('SNAPSHOT_TIME_OUTSIDE_SCOPE'));
assert.ok(validateSnapshotAgainstStructuralScope(snapshot(), { ...baseScope(), includedStructureRefs: ['character-A'] }).some(issue => issue.startsWith('SNAPSHOT_CONTAINS_OUT_OF_SCOPE_STRUCTURES')));

const rawSnapshot = snapshot();
assert.doesNotThrow(() => buildCanonicalStructureSnapshot({ ...rawSnapshot, computationScope: baseScope() }));
assert.throws(() => buildCanonicalStructureSnapshot({ ...rawSnapshot, computationScope: { ...baseScope(), includedStructureRefs: ['character-A'] } }), /LCSE_SNAPSHOT_SCOPE_INVALID/);

const operation = {
  operationId: 'character.relate', operator: 'RELATE', operationVersion: '1.0', inputStructureTypes: ['character'], outputStructureTypes: ['relationship-edge'],
  preconditionRefs: ['identity-valid'], postconditionRefs: ['relation-created'], identityPolicy: 'PRESERVE', reversibility: 'COMPENSATABLE',
  sideEffect: 'DOMAIN_WRITE', domainEvaluatorRef: 'relationship-service', deterministic: true,
  resourceBudget: { maxSteps: 20, maxDurationMs: 1000 },
};
assert.deepEqual(validateStructuralOperationContract(operation), []);
assert.ok(validateStructuralOperationContract({ ...operation, deterministic: false }).includes('NON_DETERMINISTIC_DOMAIN_EVALUATOR_NOT_ADMISSIBLE'));
assert.ok(validateStructuralOperationContract({ ...operation, sideEffect: 'READ_ONLY' }).includes('READ_ONLY_REVERSIBILITY_MISMATCH'));

assert.deepEqual(classifyStructuralRecomputation({ changedRefs: ['faction-B'], dependencyRefsByCandidate: { a: ['character-A'], b: ['faction-B'] }, scopeChanged: false, ruleVersionChanged: false, semanticVersionChanged: false }),
  { mode: 'SCOPED', affectedCandidateIds: ['b'], reason: 'DEPENDENCY_SOURCE_CHANGED' });
assert.equal(classifyStructuralRecomputation({ changedRefs: [], dependencyRefsByCandidate: { a: ['x'] }, scopeChanged: true, ruleVersionChanged: false, semanticVersionChanged: false }).mode, 'FULL');
assert.equal(classifyStructuralRecomputation({ changedRefs: ['irrelevant'], dependencyRefsByCandidate: { a: ['x'] }, scopeChanged: false, ruleVersionChanged: false, semanticVersionChanged: false }).mode, 'NONE');

console.log('V20.65.10 structural computation tests passed: local/open scope, finite closure, evidence states, multi-structure boundaries, operator contracts, budgets and incremental invalidation.');
