import type { GoalVerdict, GoalContract } from '../goalContract';
import { validateGoalContract } from '../goalContract';
import type { EventTask } from '../eventTask';
import { validateEventTask } from '../eventTask';
import type { TransitionSpecification } from '../transitionSpecification';
import { validateTransitionSpecification } from '../transitionSpecification';
import type { CanonicalStructureSnapshot } from '../lcseRuntime';
import { fingerprintLcseJson, validateCanonicalStructureSnapshot } from '../lcseRuntime';
import type { ThinkGraphContract, ThinkGraphNodeResult } from './thinkGraph';
import { validateThinkGraph } from './thinkGraph';
import { validateSnapshotAgainstStructuralScope, validateStructuralComputationScope } from './structuralComputation';
import { checkThinkGraphEvidenceBundle } from './thinkGraphChecker';

/**
 * V20.65.30 frozen computation evidence manifest.
 * This is a replay/audit artifact, not a formal proof, signature, or execution permit.
 */
export const THINK_GRAPH_EVIDENCE_SCHEMA_VERSION = 1 as const;
export type ComputationInvalidationCause =
  | 'TARGET_VERSION_CHANGED'
  | 'RULE_VERSION_CHANGED'
  | 'EVIDENCE_VERSION_CHANGED'
  | 'SCOPE_CHANGED'
  | 'WORLD_TIME_ADVANCED'
  | 'TOPOLOGY_CHANGED'
  | 'EVALUATOR_VERSION_CHANGED'
  | 'INPUT_VERSION_CHANGED'
  | 'EXPLICIT_INVALIDATION';

export interface ComputationContractBinding {
  goalId: string;
  goalVersion: number;
  goalFingerprint: string;
  eventId: string;
  eventVersion: number;
  eventFingerprint: string;
  transitionId: string;
  transitionVersion: number;
  transitionFingerprint: string;
}

export interface ComputationInputVersionBinding {
  nodeId: string;
  structureRef: string;
  structureType: string;
  declaredVersion: string;
  snapshotVersionToken: string;
}

export interface ComputationScopeBinding {
  nodeId: string;
  computationId: string;
  computationVersion: number;
  scopeId: string;
  scopeVersion: string;
  scopeFingerprint: string;
}

export interface ComputationEvaluatorBinding {
  nodeId: string;
  evaluatorRef: string;
  evaluatorVersion: string;
}

export interface ComputationObligationBinding {
  nodeId: string;
  obligationId: string;
  dimension: string;
  verdict: GoalVerdict;
  evidenceRefs: readonly string[];
}

export interface ComputationBranchDecision {
  nodeId: string;
  predicateRef: string;
  verdict: GoalVerdict;
  selectedEdgeId: string | null;
  evidenceRefs: readonly string[];
}

export interface ComputationIterationCount {
  nodeId: string;
  iterationCount: number;
  maximum: number;
}

export interface ComputationBudgetUsage {
  nodeEvaluations: number;
  durationMs: number;
  iterations: number;
}

export interface ComputationOutputBinding {
  nodeId: string;
  ref: string;
  structureType: string;
  version: string;
}

export interface ThinkGraphComputationEvidenceBundle {
  schemaVersion: typeof THINK_GRAPH_EVIDENCE_SCHEMA_VERSION;
  bundleId: string;
  graphId: string;
  graphVersion: number;
  graphFingerprint: string;
  scopeId: string;
  scopeVersion: string;
  snapshotId: string;
  snapshotWorldVersion: number;
  snapshotFingerprint: string;
  contractBinding: ComputationContractBinding;
  evaluatorVersions: readonly ComputationEvaluatorBinding[];
  inputVersions: readonly ComputationInputVersionBinding[];
  scopeBindings: readonly ComputationScopeBinding[];
  obligations: readonly ComputationObligationBinding[];
  branchDecisions: readonly ComputationBranchDecision[];
  iterationCounts: readonly ComputationIterationCount[];
  budgetUsage: ComputationBudgetUsage;
  invalidationCauses: readonly ComputationInvalidationCause[];
  nodeResults: readonly ThinkGraphNodeResult[];
  traceRefs: readonly string[];
  outputBindings: readonly ComputationOutputBinding[];
  resultVerdict: GoalVerdict;
  validityVerdict: GoalVerdict;
  globalCompleteness: false;
  fingerprintAlgorithm: 'FNV1A32_NON_CRYPTOGRAPHIC';
  bundleFingerprint: string;
}

export interface BuildThinkGraphEvidenceInput {
  graph: ThinkGraphContract;
  snapshot: CanonicalStructureSnapshot;
  goalContract: GoalContract;
  eventTask: EventTask;
  transitionSpecification: TransitionSpecification;
  nodeResults: readonly ThinkGraphNodeResult[];
  budgetUsage: ComputationBudgetUsage;
  invalidationCauses?: readonly ComputationInvalidationCause[];
}

export interface BuildThinkGraphEvidenceResult {
  valid: boolean;
  bundle?: ThinkGraphComputationEvidenceBundle;
  issues: readonly string[];
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/;
const VERDICTS: readonly GoalVerdict[] = ['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'];
const INVALIDATION_CAUSES: readonly ComputationInvalidationCause[] = [
  'TARGET_VERSION_CHANGED', 'RULE_VERSION_CHANGED', 'EVIDENCE_VERSION_CHANGED', 'SCOPE_CHANGED',
  'WORLD_TIME_ADVANCED', 'TOPOLOGY_CHANGED', 'EVALUATOR_VERSION_CHANGED', 'INPUT_VERSION_CHANGED', 'EXPLICIT_INVALIDATION',
];
const unique = (items: readonly string[]) => new Set(items).size === items.length;

export function canonicalSnapshotVersionToken(snapshot: CanonicalStructureSnapshot, structureId: string): string | null {
  const row = snapshot.structures.find(item => item.structureId === structureId);
  if (!row) return null;
  if (row.versionScope === 'ENTITY') return row.entityVersion === null ? null : `entity:${row.entityVersion}`;
  if (row.versionScope === 'WORLD') return `world:${snapshot.worldVersion}`;
  return `schema:${row.schemaVersion}`;
}

function aggregateOutputVerdict(graph: ThinkGraphContract, results: readonly ThinkGraphNodeResult[]): GoalVerdict {
  const byId = new Map(results.map(result => [result.nodeId, result]));
  const outputs = graph.nodes.filter(node => node.kind === 'OUTPUT');
  if (!outputs.length) return 'UNKNOWN';
  const rows = outputs.map(node => byId.get(node.nodeId));
  if (rows.some(row => !row)) return 'UNKNOWN';
  const present = rows as ThinkGraphNodeResult[];
  if (present.some(row => row.verdict === 'CONFLICT' || row.status === 'CONFLICTED')) return 'CONFLICT';
  if (present.some(row => !['COMPLETED', 'REJECTED'].includes(row.status))) return 'UNKNOWN';
  if (present.some(row => row.verdict === 'FALSE' || row.status === 'REJECTED')) return 'FALSE';
  if (present.some(row => row.verdict === 'UNKNOWN')) return 'UNKNOWN';
  return 'TRUE';
}

function expectedOutputTypes(graph: ThinkGraphContract, nodeId: string): readonly string[] {
  const node = graph.nodes.find(row => row.nodeId === nodeId);
  if (!node) return [];
  if (node.kind === 'NMIND') return node.nmind?.outputs.map(row => row.structureType) ?? [];
  if (node.kind === 'MERGE') return node.merge?.outputStructureTypes ?? [];
  if (node.kind === 'OUTPUT') return node.outputTypes ?? [];
  return [];
}

function buildThinkGraphComputationEvidenceUnchecked(input: BuildThinkGraphEvidenceInput): BuildThinkGraphEvidenceResult {
  const issues: string[] = [];
  if (!input || !input.graph || !input.snapshot || !input.goalContract || !input.eventTask || !input.transitionSpecification) {
    return { valid: false, issues: ['COMPUTATION_EVIDENCE_INPUT_MISSING'] };
  }
  if (!Array.isArray(input.graph.nodes) || !Array.isArray(input.graph.edges) || !input.graph.budget
    || !Array.isArray(input.snapshot.structures)) return { valid: false, issues: ['COMPUTATION_EVIDENCE_STRUCTURE_INVALID'] };
  const graphReport = validateThinkGraph(input.graph);
  if (!graphReport.valid) issues.push(...graphReport.errors.map(code => `GRAPH:${code}`));
  const snapshotReport = validateCanonicalStructureSnapshot(input.snapshot);
  if (!snapshotReport.valid) issues.push(...snapshotReport.issues.map(code => `SNAPSHOT:${code}`));
  const goalReport = validateGoalContract(input.goalContract);
  if (!goalReport.canMarkValidated || goalReport.verdict !== 'TRUE' || input.goalContract.status !== 'validated') issues.push('GOAL_CONTRACT_NOT_STRUCTURALLY_VALIDATED');
  const eventReport = validateEventTask(input.eventTask, { goalContract: input.goalContract });
  if (!eventReport.valid) issues.push(...eventReport.issues.map(row => `EVENT_TASK:${row.code}`));
  if (input.eventTask.goalId !== input.goalContract.goalId || input.eventTask.goalVersion !== input.goalContract.goalVersion) issues.push('EVENT_TASK_GOAL_BINDING_MISMATCH');
  const transitionReport = validateTransitionSpecification(input.transitionSpecification, { goalContract: input.goalContract, eventTask: input.eventTask });
  if (!transitionReport.valid) issues.push(...transitionReport.issues.map(row => `TRANSITION:${row.code}`));
  if (transitionReport.executionReadiness !== 'CANDIDATE_ONLY' || input.transitionSpecification.readiness.executable !== false) issues.push('TRANSITION_MUST_REMAIN_CANDIDATE_ONLY');
  if (input.graph.scopeId.length === 0 || !input.graph.scopeVersion.trim()) issues.push('GRAPH_SCOPE_BINDING_INVALID');

  const nmindNodes = input.graph.nodes.filter(node => node.kind === 'NMIND' && node.nmind);
  const inputVersions: ComputationInputVersionBinding[] = [];
  const scopeBindings: ComputationScopeBinding[] = [];
  const evaluatorVersions: ComputationEvaluatorBinding[] = [];
  const obligations: ComputationObligationBinding[] = [];
  for (const node of nmindNodes) {
    const nmind = node.nmind!;
    if (nmind.computationScope.semanticScope.scopeId !== input.graph.scopeId || nmind.computationScope.semanticScope.version !== input.graph.scopeVersion) {
      issues.push(`NODE_GRAPH_SCOPE_MISMATCH:${node.nodeId}`);
    }
    const scopeIssues = validateStructuralComputationScope(nmind.computationScope);
    if (scopeIssues.length) issues.push(...scopeIssues.map(code => `SCOPE:${node.nodeId}:${code}`));
    const snapshotScopeIssues = validateSnapshotAgainstStructuralScope(input.snapshot, nmind.computationScope);
    if (snapshotScopeIssues.length) issues.push(...snapshotScopeIssues.map(code => `SNAPSHOT_SCOPE:${node.nodeId}:${code}`));
    scopeBindings.push({ nodeId: node.nodeId, computationId: nmind.computationScope.computationId,
      computationVersion: nmind.computationScope.computationVersion, scopeId: nmind.computationScope.semanticScope.scopeId,
      scopeVersion: nmind.computationScope.semanticScope.version, scopeFingerprint: fingerprintLcseJson(nmind.computationScope) });
    evaluatorVersions.push({ nodeId: node.nodeId, evaluatorRef: nmind.evaluatorRef, evaluatorVersion: nmind.evaluatorVersion });
    for (const ref of nmind.inputs) {
      const snapshotRow = input.snapshot.structures.find(row => row.structureId === ref.ref);
      const token = canonicalSnapshotVersionToken(input.snapshot, ref.ref);
      if (!snapshotRow || !token || snapshotRow.structureType !== ref.structureType || token !== ref.version) {
        issues.push(`INPUT_VERSION_NOT_BOUND_TO_SNAPSHOT:${node.nodeId}:${ref.ref}`);
      }
      inputVersions.push({ nodeId: node.nodeId, structureRef: ref.ref, structureType: ref.structureType,
        declaredVersion: ref.version, snapshotVersionToken: token ?? 'UNRESOLVED' });
    }
    for (const obligation of nmind.obligations) obligations.push({ nodeId: node.nodeId, obligationId: obligation.obligationId,
      dimension: obligation.dimension, verdict: obligation.verdict, evidenceRefs: [...obligation.evidenceRefs].sort() });
  }

  const results = Array.isArray(input.nodeResults) ? input.nodeResults : [];
  const graphNodeIds = input.graph.nodes.map(node => node.nodeId).sort();
  const resultNodeIds = results.map(row => row?.nodeId).sort();
  if (results.length !== input.graph.nodes.length || !unique(resultNodeIds) || graphNodeIds.some((id, index) => id !== resultNodeIds[index])) issues.push('NODE_RESULT_SET_MUST_MATCH_GRAPH');
  const outputBindings: ComputationOutputBinding[] = [];
  for (const result of results) {
    if (!result || !ID.test(result.nodeId) || !VERDICTS.includes(result.verdict) || !ID.test(result.traceRef)
      || !Array.isArray(result.outputRefs) || !['READY', 'COMPLETED', 'NEEDS_EVIDENCE', 'CONFLICTED', 'REJECTED', 'FAILED', 'CANCELLED', 'SKIPPED'].includes(result.status)) {
      issues.push('NODE_RESULT_INVALID'); continue;
    }
    const allowedTypes = expectedOutputTypes(input.graph, result.nodeId);
    const safeOutputRefs = result.outputRefs as readonly import('./thinkGraph').NmindStructureRef[];
    if (safeOutputRefs.some((ref: import('./thinkGraph').NmindStructureRef) => ref.role !== 'OUTPUT' || !ID.test(ref.ref) || !ID.test(ref.structureType) || !ref.version.trim() || !allowedTypes.includes(ref.structureType))) {
      issues.push(`NODE_RESULT_OUTPUT_TYPE_MISMATCH:${result.nodeId}`);
    }
    if (safeOutputRefs.some((ref: import('./thinkGraph').NmindStructureRef, index: number) => safeOutputRefs.findIndex((other: import('./thinkGraph').NmindStructureRef) => other.ref === ref.ref) !== index)) issues.push(`NODE_RESULT_OUTPUT_DUPLICATE:${result.nodeId}`);
    const graphNode = input.graph.nodes.find(node => node.nodeId === result.nodeId);
    // Only OUTPUT nodes publish graph-level outputs; upstream Nmind outputs are intermediate values.
    if (graphNode?.kind === 'OUTPUT') for (const ref of safeOutputRefs) outputBindings.push({ nodeId: result.nodeId, ref: ref.ref, structureType: ref.structureType, version: ref.version });
    if (graphNode?.kind === 'BRANCH' && result.status === 'COMPLETED' && !['TRUE', 'FALSE'].includes(result.verdict)) issues.push(`BRANCH_RESULT_NOT_DECISIVE:${result.nodeId}`);
    if (graphNode?.kind !== 'ITERATION' && result.iterationCount !== undefined && result.iterationCount !== 0) issues.push(`UNDECLARED_ITERATION_COUNT:${result.nodeId}`);
    if (graphNode?.kind === 'ITERATION' && (!Number.isSafeInteger(result.iterationCount ?? 0) || (result.iterationCount ?? 0) < 0 || (result.iterationCount ?? 0) > (graphNode.iteration?.maxIterations ?? 0))) issues.push(`ITERATION_COUNT_OUT_OF_RANGE:${result.nodeId}`);
    if (result.status === 'SKIPPED' && !result.skipReason) issues.push(`SKIPPED_RESULT_REASON_MISSING:${result.nodeId}`);
  }
  if (!unique(outputBindings.map(row => row.ref))) issues.push('OUTPUT_REF_DUPLICATE_ACROSS_GRAPH');

  const budget = input.budgetUsage;
  if (!budget || !Number.isSafeInteger(budget.nodeEvaluations) || budget.nodeEvaluations < 0 || budget.nodeEvaluations > input.graph.budget.maxNodeEvaluations
    || !Number.isFinite(budget.durationMs) || budget.durationMs < 0 || budget.durationMs > input.graph.budget.maxDurationMs
    || !Number.isSafeInteger(budget.iterations) || budget.iterations < 0 || budget.iterations > input.graph.budget.maxIterations) issues.push('COMPUTATION_BUDGET_USAGE_INVALID');
  const iterationCounts = input.graph.nodes.filter(node => node.kind === 'ITERATION').map(node => ({ nodeId: node.nodeId,
    iterationCount: results.find(row => row.nodeId === node.nodeId)?.iterationCount ?? 0, maximum: node.iteration!.maxIterations }));
  const iterationSum = iterationCounts.reduce((sum, row) => sum + row.iterationCount, 0);
  if (budget && iterationSum !== budget.iterations) issues.push('ITERATION_BUDGET_USAGE_MISMATCH');

  const invalidationCauses = [...(input.invalidationCauses ?? [])];
  if (!unique(invalidationCauses) || invalidationCauses.some(cause => !INVALIDATION_CAUSES.includes(cause))) issues.push('INVALIDATION_CAUSE_INVALID');
  if (issues.length) return { valid: false, issues: [...new Set(issues)].sort() };

  const branchDecisions: ComputationBranchDecision[] = input.graph.nodes.filter(node => node.kind === 'BRANCH').map(node => {
    const result = results.find(row => row.nodeId === node.nodeId)!;
    const selectedEdgeId = result.status === 'COMPLETED' && result.verdict === 'TRUE' ? node.branch!.trueEdgeId
      : result.status === 'COMPLETED' && result.verdict === 'FALSE' ? node.branch!.falseEdgeId : null;
    return { nodeId: node.nodeId, predicateRef: node.branch!.predicateRef, verdict: result.verdict, selectedEdgeId,
      evidenceRefs: [...node.branch!.evidenceRefs].sort() };
  });
  const contractBinding: ComputationContractBinding = {
    goalId: input.goalContract.goalId, goalVersion: input.goalContract.goalVersion, goalFingerprint: fingerprintLcseJson(input.goalContract),
    eventId: input.eventTask.eventId, eventVersion: input.eventTask.eventVersion, eventFingerprint: fingerprintLcseJson(input.eventTask),
    transitionId: input.transitionSpecification.transitionId, transitionVersion: input.transitionSpecification.transitionVersion,
    transitionFingerprint: fingerprintLcseJson(input.transitionSpecification),
  };
  const resultVerdict = aggregateOutputVerdict(input.graph, results);
  const validityVerdict: GoalVerdict = invalidationCauses.length ? 'UNKNOWN' : resultVerdict;
  const core = {
    schemaVersion: THINK_GRAPH_EVIDENCE_SCHEMA_VERSION,
    graphId: input.graph.graphId, graphVersion: input.graph.graphVersion, graphFingerprint: fingerprintLcseJson(input.graph),
    scopeId: input.graph.scopeId, scopeVersion: input.graph.scopeVersion,
    snapshotId: input.snapshot.snapshotId, snapshotWorldVersion: input.snapshot.worldVersion, snapshotFingerprint: fingerprintLcseJson(input.snapshot),
    contractBinding, evaluatorVersions, inputVersions, scopeBindings, obligations, branchDecisions, iterationCounts,
    budgetUsage: { ...budget! }, invalidationCauses, nodeResults: results.map(row => ({ ...row, outputRefs: row.outputRefs.map((ref: import('./thinkGraph').NmindStructureRef) => ({ ...ref })) })),
    traceRefs: [...new Set(results.map(row => row.traceRef))].sort(), outputBindings: outputBindings.sort((a, b) => `${a.nodeId}:${a.ref}`.localeCompare(`${b.nodeId}:${b.ref}`)),
    resultVerdict, validityVerdict, globalCompleteness: false as const, fingerprintAlgorithm: 'FNV1A32_NON_CRYPTOGRAPHIC' as const,
  };
  const bundleFingerprint = fingerprintLcseJson(core);
  const bundle: ThinkGraphComputationEvidenceBundle = { ...core, bundleId: `computation:${input.graph.graphId}:v${input.graph.graphVersion}:${bundleFingerprint.slice(-8)}`, bundleFingerprint };
  return { valid: true, bundle, issues: [] };
}


/** Fail-closed public builder for untrusted runtime data. */
export function buildThinkGraphComputationEvidence(input: BuildThinkGraphEvidenceInput): BuildThinkGraphEvidenceResult {
  try {
    return buildThinkGraphComputationEvidenceUnchecked(input);
  } catch {
    return { valid: false, issues: ['COMPUTATION_EVIDENCE_MALFORMED_INPUT_OR_VALIDATION_FAILURE'] };
  }
}

export interface ThinkGraphReplayFixture {
  schemaVersion: 1;
  fixtureId: string;
  graph: ThinkGraphContract;
  snapshot: CanonicalStructureSnapshot;
  goalContract: GoalContract;
  eventTask: EventTask;
  transitionSpecification: TransitionSpecification;
  bundle: ThinkGraphComputationEvidenceBundle;
  /** Optional results from an external replay runner; this module never invokes an evaluator itself. */
  replayedNodeResults?: readonly ThinkGraphNodeResult[];
  replayedBudgetUsage?: ComputationBudgetUsage;
  replayedInvalidationCauses?: readonly ComputationInvalidationCause[];
}

export interface ThinkGraphReplayReport {
  status: 'REPLAY_MATCH' | 'REPLAY_DIVERGED' | 'REPLAY_INVALID';
  verdict: GoalVerdict;
  fixtureId: string;
  expectedFingerprint: string;
  observedFingerprint: string | null;
  divergentDimensions: readonly string[];
  replayedEvaluator: false;
  limitations: readonly string[];
}

export function compareThinkGraphEvidenceBundles(before: ThinkGraphComputationEvidenceBundle, after: ThinkGraphComputationEvidenceBundle): {
  sameOutcome: boolean; divergentDimensions: readonly string[];
} {
  const dimensions: string[] = [];
  if (before.resultVerdict !== after.resultVerdict || before.validityVerdict !== after.validityVerdict) dimensions.push('RESULT_VERDICT');
  if (fingerprintLcseJson(before.outputBindings) !== fingerprintLcseJson(after.outputBindings)) dimensions.push('OUTPUT_BINDINGS');
  if (fingerprintLcseJson(before.branchDecisions) !== fingerprintLcseJson(after.branchDecisions)) dimensions.push('BRANCH_DECISIONS');
  if (fingerprintLcseJson(before.inputVersions) !== fingerprintLcseJson(after.inputVersions)) dimensions.push('INPUT_VERSIONS');
  if (fingerprintLcseJson(before.evaluatorVersions) !== fingerprintLcseJson(after.evaluatorVersions)) dimensions.push('EVALUATOR_VERSIONS');
  if (fingerprintLcseJson(before.scopeBindings) !== fingerprintLcseJson(after.scopeBindings)) dimensions.push('SCOPES');
  if (before.snapshotFingerprint !== after.snapshotFingerprint) dimensions.push('SNAPSHOT');
  if (fingerprintLcseJson(before.contractBinding) !== fingerprintLcseJson(after.contractBinding)) dimensions.push('CONTRACT_BINDINGS');
  if (fingerprintLcseJson(before.invalidationCauses) !== fingerprintLcseJson(after.invalidationCauses)) dimensions.push('INVALIDATION');
  if (fingerprintLcseJson(before.traceRefs) !== fingerprintLcseJson(after.traceRefs)) dimensions.push('TRACE_REFERENCES');
  if (fingerprintLcseJson(before.iterationCounts) !== fingerprintLcseJson(after.iterationCounts)) dimensions.push('ITERATION_COUNTS');
  if (fingerprintLcseJson(before.budgetUsage) !== fingerprintLcseJson(after.budgetUsage)) dimensions.push('BUDGET_USAGE');
  if (fingerprintLcseJson(before.nodeResults) !== fingerprintLcseJson(after.nodeResults)) dimensions.push('NODE_RESULTS');
  return { sameOutcome: dimensions.length === 0, divergentDimensions: dimensions };
}


/**
 * Rebuilds the frozen evidence assembly and independently checks graph consistency.
 * The evaluator implementation is intentionally not invoked: this is deterministic
 * evidence/contract replay, not a claim that domain computation was rerun.
 */
function verifyThinkGraphReplayFixtureUnchecked(fixture: ThinkGraphReplayFixture): ThinkGraphReplayReport {
  const invalid = (codes: readonly string[]): ThinkGraphReplayReport => ({
    status: 'REPLAY_INVALID', verdict: 'UNKNOWN', fixtureId: fixture?.fixtureId ?? 'invalid-fixture',
    expectedFingerprint: fixture?.bundle?.bundleFingerprint ?? '', observedFingerprint: null,
    divergentDimensions: [...codes], replayedEvaluator: false,
    limitations: ['Replay verifies the frozen structural evidence bundle and contract bindings; it does not re-execute domain evaluators.',
      'The bundle digest uses FNV1A32 and is not cryptographic tamper protection or an execution permit.'],
  });
  if (!fixture || fixture.schemaVersion !== 1 || !ID.test(fixture.fixtureId) || !fixture.graph || !fixture.snapshot
    || !fixture.goalContract || !fixture.eventTask || !fixture.transitionSpecification || !fixture.bundle) {
    return invalid(['REPLAY_FIXTURE_INVALID']);
  }
  // Checker imports this module's bundle type only, so this runtime call creates no module cycle.
  const checker = checkThinkGraphEvidenceBundle({ graph: fixture.graph, snapshot: fixture.snapshot,
    goalContract: fixture.goalContract, eventTask: fixture.eventTask,
    transitionSpecification: fixture.transitionSpecification, bundle: fixture.bundle });
  if (!checker.valid) return invalid(checker.issues);
  const rebuilt = buildThinkGraphComputationEvidence({ graph: fixture.graph, snapshot: fixture.snapshot,
    goalContract: fixture.goalContract, eventTask: fixture.eventTask,
    transitionSpecification: fixture.transitionSpecification,
    nodeResults: fixture.replayedNodeResults ?? fixture.bundle.nodeResults,
    budgetUsage: fixture.replayedBudgetUsage ?? fixture.bundle.budgetUsage,
    invalidationCauses: fixture.replayedInvalidationCauses ?? fixture.bundle.invalidationCauses });
  if (!rebuilt.valid || !rebuilt.bundle) return invalid(rebuilt.issues.length ? rebuilt.issues : ['REPLAY_REBUILD_FAILED']);
  const replayChecker = checkThinkGraphEvidenceBundle({ graph: fixture.graph, snapshot: fixture.snapshot,
    goalContract: fixture.goalContract, eventTask: fixture.eventTask,
    transitionSpecification: fixture.transitionSpecification, bundle: rebuilt.bundle });
  if (!replayChecker.valid) return invalid(replayChecker.issues);
  const comparison = compareThinkGraphEvidenceBundles(fixture.bundle, rebuilt.bundle);
  const fingerprintMatches = fixture.bundle.bundleFingerprint === rebuilt.bundle.bundleFingerprint;
  const divergentDimensions = [...comparison.divergentDimensions, ...(fingerprintMatches ? [] : ['BUNDLE_FINGERPRINT'])];
  return { status: divergentDimensions.length ? 'REPLAY_DIVERGED' : 'REPLAY_MATCH',
    verdict: divergentDimensions.length ? 'UNKNOWN' : rebuilt.bundle.validityVerdict, fixtureId: fixture.fixtureId,
    expectedFingerprint: fixture.bundle.bundleFingerprint, observedFingerprint: rebuilt.bundle.bundleFingerprint,
    divergentDimensions, replayedEvaluator: false, limitations: [
      'This replay deterministically rebuilds and checks the frozen evidence manifest. Optional replay results must be supplied by an external runner; this module does not invoke evaluators.',
      'The independent checker validates the graph algorithm separately but reuses existing GoalContract, EventTask and TransitionSpecification schema validators.',
      'FNV1A32 is a non-cryptographic fingerprint, not a signature, tamper-proof seal or authorization token.',
    ] };
}


/** Fail-closed public replay boundary. */
export function verifyThinkGraphReplayFixture(fixture: ThinkGraphReplayFixture): ThinkGraphReplayReport {
  try {
    return verifyThinkGraphReplayFixtureUnchecked(fixture);
  } catch {
    return { status: 'REPLAY_INVALID', verdict: 'UNKNOWN', fixtureId: fixture?.fixtureId ?? 'invalid-fixture',
      expectedFingerprint: fixture?.bundle?.bundleFingerprint ?? '', observedFingerprint: null,
      divergentDimensions: ['REPLAY_MALFORMED_INPUT_OR_VALIDATION_FAILURE'], replayedEvaluator: false,
      limitations: ['Malformed replay input failed closed. No evaluator was invoked and no execution authorization was produced.'] };
  }
}
