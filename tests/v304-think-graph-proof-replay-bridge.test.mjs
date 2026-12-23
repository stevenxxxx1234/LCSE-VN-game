import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { createProfessionHireEventTaskDraft } = require('../.test-build/domain/eventTaskExamples.js');
const { createProfessionHireTransitionSpecification } = require('../.test-build/domain/transitionSpecificationExamples.js');
const { buildThinkGraphComputationEvidence, verifyThinkGraphReplayFixture } = require('../.test-build/domain/lcse/computationEvidence.js');
const { checkThinkGraphEvidenceBundle } = require('../.test-build/domain/lcse/thinkGraphChecker.js');
const { buildThinkGraphSirCandidate, compareThinkGraphCandidateWithPreparedOperation, buildThinkGraphPreparedShadow } = require('../.test-build/domain/lcse/thinkGraphBridge.js');
const { compileGameSIRProgram } = require('../.test-build/domain/lcse/sirCompiler.js');
const { validateRuleProtocol, validateEvidenceGraph, validateGameSIRProgram } = require('../.test-build/domain/lcseRuntime.js');

const draft = createProfessionHireEventTaskDraft({
  goalId: 'goal_hire_001', eventId: 'event_hire_001', contractId: 'contract_hire_001',
  characterId: 'char_hire_001', factionId: 'faction_hire_001', jobOpeningId: 'opening_hire_001',
  skillId: 'skill_hire_001', positionName: '守备教习', description: '负责新成员基础训练',
  annualSalary: 12000, positionTier: 2, requiredSkillCategory: 'combat',
  requiredSkillSubCategory: 'sword', oneMonthPayrollCommitment: 1000,
  createdAtWorldTime: 100, actorRef: 'player:main',
});
draft.goalContract.status = 'validated';
const transitionSpecification = createProfessionHireTransitionSpecification(draft.goalContract, draft.task);
const snapshot = {
  schemaVersion: 1, snapshotId: 'snapshot-hire-001', canonicalizerId: 'game-canonicalizer', canonicalizerVersion: '1.0',
  capturedAt: 100, worldTime: 100, worldVersion: 10,
  structures: [
    { structureId: 'char_hire_001', structureType: 'character', schemaVersion: 1, lifecycleStatus: 'active', entityVersion: 2, versionScope: 'ENTITY', owner: 'game', payload: { characterId: 'char_hire_001' }, sourceRef: 'character-store:char_hire_001' },
    { structureId: 'faction_hire_001', structureType: 'faction', schemaVersion: 1, lifecycleStatus: 'active', entityVersion: null, versionScope: 'WORLD', owner: 'game', payload: { factionId: 'faction_hire_001' }, sourceRef: 'world-store:faction_hire_001' },
    { structureId: 'opening_hire_001', structureType: 'job-opening', schemaVersion: 1, lifecycleStatus: 'active', entityVersion: null, versionScope: 'WORLD', owner: 'game', payload: { openingId: 'opening_hire_001' }, sourceRef: 'world-store:opening_hire_001' },
    { structureId: 'skill_hire_001', structureType: 'ability', schemaVersion: 1, lifecycleStatus: 'active', entityVersion: 2, versionScope: 'ENTITY', owner: 'game', payload: { skillId: 'skill_hire_001' }, sourceRef: 'character-store:skill_hire_001' },
  ],
  completeness: 'PARTIAL', missingStructureRefs: ['region-unobserved'], limitations: ['Only the declared profession hire local scope is represented.'],
};
const computationScope = {
  schemaVersion: 1, computationId: 'hire-computation-001', computationVersion: 1, logicLevel: 'TASK',
  semanticScope: { scopeId: 'hire-local-scope', version: 'v1', description: 'profession.hire preflight assessment scope' },
  precision: 'FUNCTIONAL', mode: 'LOCAL_OPEN',
  targetAnchors: [{ targetRef: 'char_hire_001', structureType: 'character', anchorKind: 'KNOWN_SEMANTIC', sourceRef: 'character-store:char_hire_001', semanticBaseRef: 'character-identity:v1', isProofPremise: false }],
  includedStructureRefs: ['faction_hire_001', 'opening_hire_001', 'skill_hire_001'], excludedStructureRefs: [], unknownBoundaryRefs: ['region-unobserved'],
  dimensions: ['IDENTITY', 'RELATIONS'], temporalBoundary: { from: 90, to: 110, timeModel: 'game-world-time' },
  spatialBoundary: { mode: 'LOCAL', regionRefs: ['hire-region'] },
  invalidatedBy: ['TARGET_VERSION', 'RULE_VERSION', 'EVIDENCE_VERSION', 'SCOPE_CHANGE', 'TIME_ADVANCE'],
  budget: { maxStructures: 10, maxRelations: 10, maxCandidateEvaluations: 10 },
  nonPromotionRule: 'LOCAL_RESULT_NEVER_IMPLIES_GLOBAL_COMPLETENESS',
};
const evidenceId = 'evidence-hire-employee-alive';
const dimensions = ['IDENTITY', 'RELATION', 'CONSTRAINT', 'EVIDENCE', 'TARGET', 'RESULT_CORRESPONDENCE'];
const metaLogic = {
  schemaVersion: 1, contextId: 'hire-meta-context', contextVersion: 1, ruleSetRef: 'profession-hire-rules', ruleSetVersion: 'v1',
  scopeId: 'hire-local-scope', scopeVersion: 'v1', logicLevel: 'TASK', precision: 'FUNCTIONAL',
  dimensions, identityPolicy: 'PRESERVE', constraintVerdicts: { pId: 'TRUE', pExec: 'TRUE', pTask: 'TRUE' },
  inputVersions: [
    { structureRef: 'char_hire_001', structureType: 'character', version: 'entity:2' },
    { structureRef: 'faction_hire_001', structureType: 'faction', version: 'world:10' },
    { structureRef: 'opening_hire_001', structureType: 'job-opening', version: 'world:10' },
    { structureRef: 'skill_hire_001', structureType: 'ability', version: 'entity:2' },
  ], requiredOutputTypes: ['HireAssessment'], evidenceRefs: [evidenceId],
  nonPromotionRule: 'LOCAL_RESULT_NEVER_IMPLIES_GLOBAL_COMPLETENESS',
};
const obligations = dimensions.map(dimension => ({
  obligationId: `hire-obligation-${dimension.toLowerCase()}`, dimension,
  description: `${dimension} obligation for profession hire`, verdict: 'TRUE', evidenceRefs: [evidenceId],
}));
const outputRef = { ref: 'hire-assessment-001', structureType: 'HireAssessment', version: 'derived:1', role: 'OUTPUT' };
const nmindNode = {
  nodeId: 'hire-nmind', kind: 'NMIND',
  nmind: {
    nodeId: 'hire-nmind', kind: 'NMIND', evaluatorRef: 'profession.hire.assessment', evaluatorVersion: '1.0',
    inputs: [
      { ref: 'char_hire_001', structureType: 'character', version: 'entity:2', role: 'INPUT' },
      { ref: 'faction_hire_001', structureType: 'faction', version: 'world:10', role: 'CONTEXT' },
      { ref: 'opening_hire_001', structureType: 'job-opening', version: 'world:10', role: 'CONTEXT' },
      { ref: 'skill_hire_001', structureType: 'ability', version: 'entity:2', role: 'CONTEXT' },
    ], outputs: [outputRef], metaLogic, computationScope, obligations,
    domainRuleRef: 'profession.hire.rules.v1', relationContext: [], constraintRefs: ['hire-constraints'],
    evidenceRefs: [evidenceId], targetStructureTypes: ['HireAssessment'], deterministic: true, readOnly: true,
    budget: { maxSteps: 100, maxDurationMs: 1000 },
  },
};
const graph = {
  schemaVersion: 1, graphId: 'graph-hire-001', graphVersion: 1,
  scopeId: 'hire-local-scope', scopeVersion: 'v1',
  nodes: [nmindNode, { nodeId: 'hire-output', kind: 'OUTPUT', outputTypes: ['HireAssessment'] }],
  edges: [{ edgeId: 'hire-output-edge', fromNodeId: 'hire-nmind', toNodeId: 'hire-output', kind: 'CONTROL' }],
  failurePolicy: 'BLOCK_DEPENDENTS', budget: { maxNodeEvaluations: 2, maxIterations: 1, maxDurationMs: 5000 },
  cancellation: { allowed: true, cancellationTokenRef: 'cancel-hire-001', propagateToDescendants: true },
};
const nodeResults = [
  { nodeId: 'hire-nmind', verdict: 'TRUE', status: 'COMPLETED', outputRefs: [outputRef], traceRef: 'trace-hire-nmind' },
  { nodeId: 'hire-output', verdict: 'TRUE', status: 'COMPLETED', outputRefs: [outputRef], traceRef: 'trace-hire-output' },
];
const evidenceBuild = buildThinkGraphComputationEvidence({
  graph, snapshot, goalContract: draft.goalContract, eventTask: draft.task, transitionSpecification,
  nodeResults, budgetUsage: { nodeEvaluations: 2, durationMs: 20, iterations: 0 },
});
assert.equal(evidenceBuild.valid, true, evidenceBuild.issues.join(','));
const evidenceBundle = evidenceBuild.bundle;
assert.equal(evidenceBundle.globalCompleteness, false);
assert.equal(evidenceBundle.validityVerdict, 'TRUE');
assert.equal(evidenceBundle.outputBindings.length, 1, 'only terminal OUTPUT refs are published; Nmind refs remain intermediate');

const independent = checkThinkGraphEvidenceBundle({ graph, snapshot, goalContract: draft.goalContract, eventTask: draft.task, transitionSpecification, bundle: evidenceBundle });
assert.equal(independent.valid, true, independent.issues.join(','));
assert.equal(independent.verdict, 'TRUE');
assert.equal(independent.independentOfPlanner, true);
const invalidPolicyCheck = checkThinkGraphEvidenceBundle({ graph: { ...graph, failurePolicy: 'IGNORE_FAILURES' }, snapshot,
  goalContract: draft.goalContract, eventTask: draft.task, transitionSpecification, bundle: evidenceBundle });
assert.equal(invalidPolicyCheck.valid, false);
assert.ok(invalidPolicyCheck.issues.includes('CHECKER_FAILURE_POLICY_INVALID'));
const malformedRuntimeCheck = checkThinkGraphEvidenceBundle({ graph, snapshot, goalContract: draft.goalContract,
  eventTask: draft.task, transitionSpecification,
  bundle: { ...evidenceBundle, nodeResults: [{ ...nodeResults[0], outputRefs: [null] }, nodeResults[1] ] } });
assert.equal(malformedRuntimeCheck.valid, false, 'malformed runtime results fail closed without throwing');

const replay = verifyThinkGraphReplayFixture({ schemaVersion: 1, fixtureId: 'fixture-hire-replay', graph, snapshot,
  goalContract: draft.goalContract, eventTask: draft.task, transitionSpecification, bundle: evidenceBundle });
assert.equal(replay.status, 'REPLAY_MATCH');
assert.equal(replay.replayedEvaluator, false);
const replayDiverged = verifyThinkGraphReplayFixture({ schemaVersion: 1, fixtureId: 'fixture-hire-replay', graph, snapshot,
  goalContract: draft.goalContract, eventTask: draft.task, transitionSpecification, bundle: evidenceBundle,
  replayedBudgetUsage: { nodeEvaluations: 2, durationMs: 25, iterations: 0 } });
assert.equal(replayDiverged.status, 'REPLAY_DIVERGED');
assert.ok(replayDiverged.divergentDimensions.includes('BUDGET_USAGE'));
const replayTampered = verifyThinkGraphReplayFixture({ schemaVersion: 1, fixtureId: 'fixture-hire-replay', graph, snapshot,
  goalContract: draft.goalContract, eventTask: draft.task, transitionSpecification,
  bundle: { ...evidenceBundle, resultVerdict: 'FALSE' } });
assert.equal(replayTampered.status, 'REPLAY_INVALID');

const predicateId = 'hire.pexec.employee.alive';
const ruleProtocol = {
  schemaVersion: 1, protocolId: 'hire-rule-protocol', protocolVersion: 'v1',
  goalId: draft.goalContract.goalId, goalVersion: draft.goalContract.goalVersion,
  eventId: draft.task.eventId, transitionId: transitionSpecification.transitionId, snapshotId: snapshot.snapshotId,
  rules: [{ ruleId: 'hire-rule-employee-alive', predicateRefId: predicateId, layer: 2,
    ruleRef: 'profession.hire.alive-rule', description: 'Employee must be alive before the hire operation.',
    expectedVerdict: 'TRUE', observedVerdict: 'TRUE', evidenceRefs: [evidenceId], deterministic: true }],
  overallVerdict: 'TRUE', unresolvedRuleIds: [], conflictRuleIds: [],
};
const evidenceGraph = {
  schemaVersion: 1, graphId: 'hire-evidence-graph', goalId: draft.goalContract.goalId,
  goalVersion: draft.goalContract.goalVersion, eventId: draft.task.eventId, snapshotId: snapshot.snapshotId,
  nodes: [{ evidenceId, predicateRefId: predicateId, sourceKind: 'RULE_EVALUATOR', sourceRef: 'profession-hire-evaluator',
    sourceVersion: 'v1', scope: 'hire-local-scope', observedAt: 100, owner: 'game', trust: 'DETERMINISTIC_DERIVED',
    verdict: 'TRUE', resolvesPredicate: true }],
  edges: [{ evidenceId, predicateRefId: predicateId }], closureVerdict: 'TRUE', unresolvedPredicateRefs: [], conflictingPredicateRefs: [],
};
assert.equal(validateRuleProtocol(ruleProtocol).valid, true);
assert.equal(validateEvidenceGraph(evidenceGraph, ruleProtocol).valid, true);
const binding = [{ nodeId: 'hire-nmind', obligationId: 'hire-obligation-constraint', predicateId,
  group: 'P_EXEC', evidenceIds: [evidenceId] }];
const bridgeResult = buildThinkGraphSirCandidate({
  graph, snapshot, goalContract: draft.goalContract, eventTask: draft.task, transitionSpecification,
  evidenceBundle, ruleProtocol, evidenceGraph, predicateBindings: binding, requiredPredicateIds: [predicateId],
  programId: 'hire-sir-candidate', actorId: 'player-main', idempotencyKey: 'hire-shadow-001', riskLevel: 'LOW',
});
assert.equal(bridgeResult.valid, true, bridgeResult.issues.join(','));
const candidate = bridgeResult.candidate;
assert.equal(candidate.status, 'CANDIDATE_ONLY');
assert.equal(candidate.executionAuthorized, false);
assert.equal(candidate.predicateCoverage, 'PARTIAL', 'candidate coverage is reported against every Transition predicate, not caller-selected subset');
assert.ok(candidate.uncoveredPredicateIds.length > 0);
assert.ok(candidate.blockers.some(row => row.startsWith('TRANSITION_PREDICATE_COVERAGE_PARTIAL:')));
assert.equal(candidate.sirProgram.transitionId, transitionSpecification.transitionId);
const preparedShadowBase = {
  goalContract: draft.goalContract, eventTask: draft.task, transitionSpecification, snapshot, ruleProtocol, evidenceGraph,
  sirProgram: compileGameSIRProgram({ programId: 'hire-sir-candidate', actorId: 'player-main', idempotencyKey: 'hire-shadow-001',
    riskLevel: 'LOW', goalContract: draft.goalContract, eventTask: draft.task, transitionSpecification, snapshot, ruleProtocol, evidenceGraph }),
};
const preparedShadow = buildThinkGraphPreparedShadow({ graph, prepared: preparedShadowBase, nodeResults,
  budgetUsage: { nodeEvaluations: 2, durationMs: 20, iterations: 0 }, predicateBindings: binding,
  requiredPredicateIds: [predicateId], programId: 'hire-sir-candidate', actorId: 'player-main',
  idempotencyKey: 'hire-shadow-001', riskLevel: 'LOW' });
assert.equal(preparedShadow.status, 'SHADOW_MATCH', preparedShadow.issues.join(','));
assert.equal(preparedShadow.executionAuthorized, false);
assert.equal(preparedShadow.liveReadbackStatus, 'NOT_PERFORMED');
assert.equal(preparedShadow.candidate.predicateCoverage, 'PARTIAL');
const preparedShadowDrift = buildThinkGraphPreparedShadow({ graph, prepared: { ...preparedShadowBase, snapshot: { ...snapshot, worldVersion: 11 } },
  nodeResults, budgetUsage: { nodeEvaluations: 2, durationMs: 20, iterations: 0 }, predicateBindings: binding,
  requiredPredicateIds: [predicateId], programId: 'hire-sir-candidate', actorId: 'player-main',
  idempotencyKey: 'hire-shadow-001', riskLevel: 'LOW' });
assert.equal(preparedShadowDrift.status, 'EVIDENCE_REJECTED', 'stale frozen snapshot fails before candidate compilation');
assert.equal(validateGameSIRProgram(candidate.sirProgram, { goalContract: draft.goalContract, eventTask: draft.task,
  transitionSpecification, snapshot }).valid, true);
assert.ok(candidate.blockers.includes('LCSE_PERMIT_REQUIRED_BEFORE_ANY_REAL_EXECUTION'));
assert.ok(candidate.blockers.includes('POST_COMMIT_AUTHORITATIVE_READBACK_REQUIRED'));

const shadow = compareThinkGraphCandidateWithPreparedOperation(candidate, {
  goalContract: draft.goalContract, eventTask: draft.task, transitionSpecification, snapshot,
  ruleProtocol, evidenceGraph, sirProgram: candidate.sirProgram,
});
assert.equal(shadow.matched, true);
assert.equal(shadow.liveReadbackStatus, 'NOT_PERFORMED');
assert.equal(shadow.executionAuthorized, false);
const shadowContractDrift = compareThinkGraphCandidateWithPreparedOperation(candidate, {
  goalContract: draft.goalContract, eventTask: draft.task,
  transitionSpecification: { ...transitionSpecification, description: `${transitionSpecification.description} drift` },
  snapshot, ruleProtocol, evidenceGraph, sirProgram: candidate.sirProgram,
});
assert.equal(shadowContractDrift.matched, false);
assert.ok(shadowContractDrift.dimensions.includes('GOAL_BINDING'));
const malformedShadow = compareThinkGraphCandidateWithPreparedOperation(null, {});
assert.equal(malformedShadow.matched, false);
const shadowDrift = compareThinkGraphCandidateWithPreparedOperation(candidate, {
  goalContract: draft.goalContract, eventTask: draft.task, transitionSpecification, snapshot: { ...snapshot, worldVersion: 11 },
  ruleProtocol, evidenceGraph, sirProgram: candidate.sirProgram,
});
assert.equal(shadowDrift.matched, false);
assert.ok(shadowDrift.dimensions.includes('SNAPSHOT'));

const untrustedEvidence = { ...evidenceGraph, nodes: evidenceGraph.nodes.map(row => ({ ...row, trust: 'UNVERIFIED' })) };
const untrustedBridge = buildThinkGraphSirCandidate({ graph, snapshot, goalContract: draft.goalContract, eventTask: draft.task,
  transitionSpecification, evidenceBundle, ruleProtocol, evidenceGraph: untrustedEvidence,
  predicateBindings: binding, requiredPredicateIds: [predicateId], programId: 'hire-sir-candidate', actorId: 'player-main',
  idempotencyKey: 'hire-shadow-001', riskLevel: 'LOW' });
assert.equal(untrustedBridge.valid, false);
assert.ok(untrustedBridge.issues.some(row => row.includes('UNTRUSTED_EVIDENCE_CANNOT_RESOLVE') || row.includes('PREDICATE_EVIDENCE_NOT_TRUSTED_TRUE')));

const wrongGroup = buildThinkGraphSirCandidate({ graph, snapshot, goalContract: draft.goalContract, eventTask: draft.task,
  transitionSpecification, evidenceBundle, ruleProtocol, evidenceGraph,
  predicateBindings: [{ ...binding[0], group: 'P_ID' }], requiredPredicateIds: [predicateId],
  programId: 'hire-sir-candidate', actorId: 'player-main', idempotencyKey: 'hire-shadow-001', riskLevel: 'LOW' });
assert.equal(wrongGroup.valid, false);
assert.ok(wrongGroup.issues.includes(`PREDICATE_GROUP_DIMENSION_MISMATCH:${predicateId}`));

// These modules must remain pure: they may not gain a direct game-store or mutation path.
for (const file of ['domain/lcse/computationEvidence.ts', 'domain/lcse/thinkGraphChecker.ts', 'domain/lcse/thinkGraphBridge.ts']) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  assert.doesNotMatch(source, /useWorldStore|useCharacterStore|executeAuthoritativeMutation|executeLcseOperation|runTransactionLifecycle|useGameStore/);
}

console.log('V304 computation evidence, independent checker, deterministic replay, predicate-to-SIR candidate bridge and read-only shadow tests passed.');
