import type { EventTask } from '../eventTask';
import type { GoalVerdict, GoalContract } from '../goalContract';
import type { TransitionPredicateGroup, TransitionSpecification } from '../transitionSpecification';
import {
  fingerprintLcseJson,
  validateEvidenceGraph,
  validateGameSIRProgram,
  validateRuleProtocol,
  type CanonicalStructureSnapshot,
  type EvidenceGraph,
  type GameSIRProgram,
  type LcsePreparedOperation,
  type LcseRiskLevel,
  type RuleProtocol,
} from '../lcseRuntime';
import { compileGameSIRProgram } from './sirCompiler';
import { buildThinkGraphComputationEvidence, type ComputationBudgetUsage, type ComputationInvalidationCause, type ThinkGraphComputationEvidenceBundle } from './computationEvidence';
import { checkThinkGraphEvidenceBundle, type ThinkGraphIndependentCheckReport } from './thinkGraphChecker';
import type { ThinkGraphContract } from './thinkGraph';

/** Explicit semantic mapping from a verified Nmind obligation to one Transition predicate. */
export interface ThinkGraphTransitionPredicateBinding {
  nodeId: string;
  obligationId: string;
  predicateId: string;
  group: TransitionPredicateGroup;
  evidenceIds: readonly string[];
}

export interface BuildThinkGraphSirCandidateInput {
  graph: ThinkGraphContract;
  snapshot: CanonicalStructureSnapshot;
  goalContract: GoalContract;
  eventTask: EventTask;
  transitionSpecification: TransitionSpecification;
  evidenceBundle: ThinkGraphComputationEvidenceBundle;
  ruleProtocol: RuleProtocol;
  evidenceGraph: EvidenceGraph;
  predicateBindings: readonly ThinkGraphTransitionPredicateBinding[];
  requiredPredicateIds: readonly string[];
  programId: string;
  actorId: string;
  idempotencyKey: string;
  riskLevel: LcseRiskLevel;
}

export interface ThinkGraphSirCandidate {
  status: 'CANDIDATE_ONLY';
  executionAuthorized: false;
  candidateId: string;
  graphId: string;
  graphVersion: number;
  evidenceBundleId: string;
  evidenceBundleFingerprint: string;
  contractBindingFingerprint: string;
  independentCheckerRef: ThinkGraphIndependentCheckReport['checkerRef'];
  independentCheckerVerdict: GoalVerdict;
  transitionPredicateBindings: readonly ThinkGraphTransitionPredicateBinding[];
  coveredPredicateIds: readonly string[];
  uncoveredPredicateIds: readonly string[];
  predicateCoverage: 'COMPLETE' | 'PARTIAL';
  ruleProtocolFingerprint: string;
  evidenceGraphFingerprint: string;
  snapshotFingerprint: string;
  sirProgram: GameSIRProgram;
  blockers: readonly string[];
  limitations: readonly string[];
}

export interface BuildThinkGraphSirCandidateResult {
  valid: boolean;
  candidate?: ThinkGraphSirCandidate;
  checkerReport?: ThinkGraphIndependentCheckReport;
  issues: readonly string[];
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/;
const unique = (values: readonly string[]) => new Set(values).size === values.length;

function transitionPredicates(spec: TransitionSpecification): readonly { predicateId: string; group: TransitionPredicateGroup; expectedVerdict: 'TRUE' | 'FALSE' }[] {
  return [
    ...spec.preconditions, ...spec.identityInvariants, ...spec.executionConstraints,
    ...spec.taskConstraints, ...spec.forbiddenOutcomes, ...spec.postconditions,
  ];
}

function allowedGroups(dimension: string): readonly TransitionPredicateGroup[] {
  switch (dimension) {
    case 'IDENTITY': return ['P_ID'];
    case 'CONSTRAINT': return ['P_EXEC'];
    case 'TARGET': return ['P_TASK'];
    case 'RESULT_CORRESPONDENCE': return ['POSTCONDITION'];
    case 'RELATION': return ['PRECONDITION', 'P_TASK'];
    case 'EVIDENCE': return ['PRECONDITION', 'P_EXEC', 'P_TASK', 'POSTCONDITION'];
    default: return [];
  }
}

/**
 * Connects an independently checked ThinkGraph result to typed Transition predicates and
 * compiles the existing GameSIRProgram. It is intentionally a candidate compiler only:
 * no Permit, Store access, GameCommand, transaction or adapter execution is performed.
 */
function buildThinkGraphSirCandidateUnchecked(input: BuildThinkGraphSirCandidateInput): BuildThinkGraphSirCandidateResult {
  const issues: string[] = [];
  if (!input || !input.graph || !input.snapshot || !input.goalContract || !input.eventTask
    || !input.transitionSpecification || !input.evidenceBundle || !input.ruleProtocol || !input.evidenceGraph
    || !Array.isArray(input.predicateBindings) || input.predicateBindings.some(row => !row || typeof row !== 'object')
    || !Array.isArray(input.requiredPredicateIds)) {
    return { valid: false, issues: ['THINK_GRAPH_SIR_BRIDGE_INPUT_MISSING'] };
  }
  if (!ID.test(input.programId) || !ID.test(input.actorId) || !ID.test(input.idempotencyKey)) issues.push('SIR_CANDIDATE_IDENTITY_INVALID');

  const checkerReport = checkThinkGraphEvidenceBundle({ graph: input.graph, snapshot: input.snapshot,
    goalContract: input.goalContract, eventTask: input.eventTask,
    transitionSpecification: input.transitionSpecification, bundle: input.evidenceBundle });
  if (!checkerReport.valid) issues.push(...checkerReport.issues.map(code => `INDEPENDENT_CHECK:${code}`));
  if (checkerReport.verdict !== 'TRUE' || input.evidenceBundle.validityVerdict !== 'TRUE') issues.push('THINK_GRAPH_EVIDENCE_NOT_TRUE');

  const protocolReport = validateRuleProtocol(input.ruleProtocol);
  if (!protocolReport.valid) issues.push(...protocolReport.issues.map(code => `RULE_PROTOCOL:${code}`));
  const evidenceReport = validateEvidenceGraph(input.evidenceGraph, input.ruleProtocol);
  if (!evidenceReport.valid) issues.push(...evidenceReport.issues.map(code => `EVIDENCE_GRAPH:${code}`));

  if (input.ruleProtocol.goalId !== input.goalContract.goalId || input.ruleProtocol.goalVersion !== input.goalContract.goalVersion
    || input.ruleProtocol.eventId !== input.eventTask.eventId || input.ruleProtocol.transitionId !== input.transitionSpecification.transitionId
    || input.ruleProtocol.snapshotId !== input.snapshot.snapshotId) issues.push('RULE_PROTOCOL_CONTRACT_BINDING_MISMATCH');
  if (input.evidenceGraph.goalId !== input.goalContract.goalId || input.evidenceGraph.goalVersion !== input.goalContract.goalVersion
    || input.evidenceGraph.eventId !== input.eventTask.eventId || input.evidenceGraph.snapshotId !== input.snapshot.snapshotId) {
    issues.push('EVIDENCE_GRAPH_CONTRACT_BINDING_MISMATCH');
  }
  if (input.transitionSpecification.binding.goalId !== input.goalContract.goalId
    || input.transitionSpecification.binding.goalVersion !== input.goalContract.goalVersion
    || input.transitionSpecification.binding.eventId !== input.eventTask.eventId
    || input.transitionSpecification.binding.eventVersion !== input.eventTask.eventVersion) issues.push('TRANSITION_GOAL_EVENT_BINDING_MISMATCH');
  if (input.evidenceBundle.snapshotFingerprint !== fingerprintLcseJson(input.snapshot)
    || input.evidenceBundle.graphFingerprint !== fingerprintLcseJson(input.graph)) issues.push('THINK_GRAPH_EVIDENCE_SOURCE_DRIFT');

  // Do not traverse downstream contracts once any independent validation gate has failed.
  if (!checkerReport.valid || checkerReport.verdict !== 'TRUE' || input.evidenceBundle.validityVerdict !== 'TRUE'
    || !protocolReport.valid || !evidenceReport.valid || issues.length) {
    return { valid: false, checkerReport, issues: [...new Set(issues)].sort() };
  }

  const predicates = transitionPredicates(input.transitionSpecification);
  const predicateById = new Map(predicates.map(row => [row.predicateId, row]));
  if (!unique(input.requiredPredicateIds) || input.requiredPredicateIds.some(id => !ID.test(id) || !predicateById.has(id))) issues.push('REQUIRED_PREDICATE_SET_INVALID');
  if (predicateById.size !== predicates.length) issues.push('TRANSITION_PREDICATE_ID_NOT_GLOBALLY_UNIQUE');
  if (!unique(input.predicateBindings.map(row => row.predicateId)) || !unique(input.predicateBindings.map(row => `${row.nodeId}:${row.obligationId}`))) {
    issues.push('PREDICATE_BINDING_DUPLICATE');
  }
  const bindingIds = new Set(input.predicateBindings.map(row => row.predicateId));
  // Coverage is reported against every predicate declared by TransitionSpecification,
  // not merely the caller-provided required subset. A partial mapping must stay visible.
  const uncoveredPredicateIds = predicates.map(row => row.predicateId).filter(id => !bindingIds.has(id)).sort();
  const uncoveredRequiredPredicateIds = input.requiredPredicateIds.filter(id => !bindingIds.has(id)).sort();
  if (uncoveredRequiredPredicateIds.length) issues.push(...uncoveredRequiredPredicateIds.map(id => `TRANSITION_REQUIRED_PREDICATE_NOT_COVERED:${id}`));

  for (const binding of input.predicateBindings) {
    if (!binding || !ID.test(binding.nodeId) || !ID.test(binding.obligationId) || !ID.test(binding.predicateId)
      || !Array.isArray(binding.evidenceIds) || binding.evidenceIds.length === 0 || !unique(binding.evidenceIds)
      || binding.evidenceIds.some((id: string) => !ID.test(id))) {
      issues.push('PREDICATE_BINDING_SCHEMA_INVALID'); continue;
    }
    const node = input.graph.nodes.find(row => row.nodeId === binding.nodeId && row.kind === 'NMIND');
    const obligation = node?.nmind?.obligations.find(row => row.obligationId === binding.obligationId);
    const predicate = predicateById.get(binding.predicateId);
    if (!node || !obligation || !predicate) { issues.push(`PREDICATE_BINDING_REFERENCE_UNKNOWN:${binding.predicateId}`); continue; }
    if (obligation.verdict !== 'TRUE') issues.push(`PREDICATE_OBLIGATION_NOT_TRUE:${binding.obligationId}`);
    if (predicate.group !== binding.group || !allowedGroups(obligation.dimension).includes(binding.group)) {
      issues.push(`PREDICATE_GROUP_DIMENSION_MISMATCH:${binding.predicateId}`);
    }
    if (predicate.expectedVerdict !== 'TRUE') issues.push(`PREDICATE_EXPECTED_POLARITY_NOT_TRUE:${binding.predicateId}`);
    const obligationEvidence = [...obligation.evidenceRefs].sort();
    const boundEvidence = [...binding.evidenceIds].sort();
    if (fingerprintLcseJson(obligationEvidence) !== fingerprintLcseJson(boundEvidence)) {
      issues.push(`PREDICATE_OBLIGATION_EVIDENCE_BINDING_MISMATCH:${binding.predicateId}`);
    }
    const rule = input.ruleProtocol.rules.find(row => row.predicateRefId === binding.predicateId);
    if (!rule || rule.expectedVerdict !== 'TRUE' || rule.observedVerdict !== 'TRUE'
      || binding.evidenceIds.some((id: string) => !rule.evidenceRefs.includes(id))) issues.push(`PREDICATE_RULE_EVIDENCE_NOT_CONFIRMED:${binding.predicateId}`);
    for (const evidenceId of binding.evidenceIds) {
      const evidence = input.evidenceGraph.nodes.find(row => row.evidenceId === evidenceId);
      const hasEdge = input.evidenceGraph.edges.some(edge => edge.evidenceId === evidenceId && edge.predicateRefId === binding.predicateId);
      if (!evidence || !hasEdge || evidence.predicateRefId !== binding.predicateId || evidence.verdict !== 'TRUE'
        || evidence.resolvesPredicate !== true || !['AUTHORITATIVE', 'DETERMINISTIC_DERIVED'].includes(evidence.trust)
        || !['AUTHORITATIVE_STORE', 'AUTHORITATIVE_READBACK', 'DOMAIN_EVENT', 'TRANSACTION_RECEIPT', 'RULE_EVALUATOR'].includes(evidence.sourceKind)) {
        issues.push(`PREDICATE_EVIDENCE_NOT_TRUSTED_TRUE:${evidenceId}`);
      }
    }
  }
  if (issues.length) return { valid: false, checkerReport, issues: [...new Set(issues)].sort() };

  let sirProgram: GameSIRProgram;
  try {
    sirProgram = compileGameSIRProgram({
      programId: input.programId, actorId: input.actorId, idempotencyKey: input.idempotencyKey,
      riskLevel: input.riskLevel, goalContract: input.goalContract, eventTask: input.eventTask,
      transitionSpecification: input.transitionSpecification, snapshot: input.snapshot,
      ruleProtocol: input.ruleProtocol, evidenceGraph: input.evidenceGraph,
    });
  } catch (error) {
    return { valid: false, checkerReport, issues: [`SIR_COMPILATION_FAILED:${error instanceof Error ? error.message : 'UNKNOWN_ERROR'}`] };
  }
  const sirReport = validateGameSIRProgram(sirProgram, {
    goalContract: input.goalContract, eventTask: input.eventTask,
    transitionSpecification: input.transitionSpecification, snapshot: input.snapshot,
  });
  if (!sirReport.valid) return { valid: false, checkerReport, issues: sirReport.issues.map(code => `SIR:${code}`) };

  const blockers = [
    ...input.transitionSpecification.readiness.blockingIssues,
    ...(uncoveredPredicateIds.length ? [`TRANSITION_PREDICATE_COVERAGE_PARTIAL:${uncoveredPredicateIds.length}`] : []),
    'THINK_GRAPH_CANDIDATE_HAS_NO_EXECUTION_AUTHORITY',
    'LCSE_PERMIT_REQUIRED_BEFORE_ANY_REAL_EXECUTION',
    'AUTHORITATIVE_GAME_EXECUTOR_BOUNDARY_REQUIRED',
    'TRANSACTION_COMMIT_AND_RECOVERY_BOUNDARY_REQUIRED',
    'POST_COMMIT_AUTHORITATIVE_READBACK_REQUIRED',
  ];
  const core = {
    graphId: input.graph.graphId, graphVersion: input.graph.graphVersion,
    evidenceBundleId: input.evidenceBundle.bundleId, evidenceBundleFingerprint: input.evidenceBundle.bundleFingerprint,
    contractBindingFingerprint: fingerprintLcseJson(input.evidenceBundle.contractBinding),
    independentCheckerRef: checkerReport.checkerRef, independentCheckerVerdict: checkerReport.verdict,
    transitionPredicateBindings: input.predicateBindings.map(row => ({ ...row, evidenceIds: [...row.evidenceIds].sort() }))
      .sort((a, b) => a.predicateId.localeCompare(b.predicateId)),
    coveredPredicateIds: [...bindingIds].sort(), uncoveredPredicateIds,
    predicateCoverage: uncoveredPredicateIds.length ? 'PARTIAL' as const : 'COMPLETE' as const,
    ruleProtocolFingerprint: fingerprintLcseJson(input.ruleProtocol),
    evidenceGraphFingerprint: fingerprintLcseJson(input.evidenceGraph),
    snapshotFingerprint: fingerprintLcseJson(input.snapshot), sirProgram,
  };
  const candidateId = `think-graph-sir:${input.graph.graphId}:v${input.graph.graphVersion}:${fingerprintLcseJson(core)}`;
  const candidate: ThinkGraphSirCandidate = {
    status: 'CANDIDATE_ONLY', executionAuthorized: false, candidateId, ...core,
    blockers: [...new Set(blockers)].sort(),
    limitations: [
      'This bridge creates and validates a SIR candidate only; it does not mint or consume a Permit.',
      'No Store is read or mutated; no GameCommand, transaction, domain adapter or scheduler is invoked.',
      'A positive Nmind mapping is limited to the exact predicate, evidence, scope, snapshot and contract versions bound above.',
      'Independent checking re-derives graph/branch/merge consistency; GoalContract, EventTask and TransitionSpecification still use their established schema validators.',
      'Fingerprints use the existing FNV1A32 non-cryptographic algorithm and are not signatures or tamper-proof seals.',
    ],
  };
  return { valid: true, candidate, checkerReport, issues: [] };
}

export interface ThinkGraphShadowComparison {
  matched: boolean;
  dimensions: readonly string[];
  candidateStatus: 'CANDIDATE_ONLY';
  executionAuthorized: false;
  liveReadbackStatus: 'NOT_PERFORMED';
  limitations: readonly string[];
}

/** Read-only comparison with a prepared LCSE operation; never executes or reads live stores. */
function compareThinkGraphCandidateWithPreparedOperationUnchecked(
  candidate: ThinkGraphSirCandidate,
  prepared: Pick<LcsePreparedOperation, 'goalContract' | 'eventTask' | 'transitionSpecification' | 'snapshot' | 'ruleProtocol' | 'evidenceGraph' | 'sirProgram'>,
): ThinkGraphShadowComparison {
  const dimensions: string[] = [];
  if (!candidate || !prepared || !candidate.sirProgram || !prepared.sirProgram || !prepared.snapshot
    || !prepared.goalContract || !prepared.eventTask || !prepared.transitionSpecification || !prepared.ruleProtocol || !prepared.evidenceGraph) {
    return { matched: false, dimensions: ['CANDIDATE_OR_PREPARED_OPERATION_MISSING'], candidateStatus: 'CANDIDATE_ONLY',
      executionAuthorized: false, liveReadbackStatus: 'NOT_PERFORMED',
      limitations: ['Malformed or incomplete shadow input fails closed; no Store read or mutation is performed.'] };
  }
  if (candidate.status !== 'CANDIDATE_ONLY' || candidate.executionAuthorized !== false) dimensions.push('CANDIDATE_AUTHORITY');
  if (fingerprintLcseJson(candidate.sirProgram) !== fingerprintLcseJson(prepared.sirProgram)) dimensions.push('SIR_PROGRAM');
  if (candidate.snapshotFingerprint !== fingerprintLcseJson(prepared.snapshot)) dimensions.push('SNAPSHOT');
  if (candidate.ruleProtocolFingerprint !== fingerprintLcseJson(prepared.ruleProtocol)) dimensions.push('RULE_PROTOCOL');
  if (candidate.evidenceGraphFingerprint !== fingerprintLcseJson(prepared.evidenceGraph)) dimensions.push('EVIDENCE_GRAPH');
  const preparedContractBinding = {
    goalId: prepared.goalContract.goalId, goalVersion: prepared.goalContract.goalVersion, goalFingerprint: fingerprintLcseJson(prepared.goalContract),
    eventId: prepared.eventTask.eventId, eventVersion: prepared.eventTask.eventVersion, eventFingerprint: fingerprintLcseJson(prepared.eventTask),
    transitionId: prepared.transitionSpecification.transitionId, transitionVersion: prepared.transitionSpecification.transitionVersion,
    transitionFingerprint: fingerprintLcseJson(prepared.transitionSpecification),
  };
  if (typeof candidate.evidenceBundleFingerprint !== 'string' || candidate.evidenceBundleFingerprint.length === 0
    || candidate.contractBindingFingerprint !== fingerprintLcseJson(preparedContractBinding)
    || candidate.sirProgram.goalId !== prepared.goalContract.goalId || candidate.sirProgram.goalVersion !== prepared.goalContract.goalVersion) dimensions.push('GOAL_BINDING');
  if (candidate.sirProgram.eventId !== prepared.eventTask.eventId || candidate.sirProgram.eventVersion !== prepared.eventTask.eventVersion) dimensions.push('EVENT_BINDING');
  if (candidate.sirProgram.transitionId !== prepared.transitionSpecification.transitionId
    || candidate.sirProgram.transitionVersion !== prepared.transitionSpecification.transitionVersion) dimensions.push('TRANSITION_BINDING');
  return {
    matched: dimensions.length === 0, dimensions,
    candidateStatus: 'CANDIDATE_ONLY', executionAuthorized: false, liveReadbackStatus: 'NOT_PERFORMED',
    limitations: [
      'Shadow comparison is a pure comparison of already captured prepared contracts; it does not read live stores or execute a mutation.',
      'A match is not authorization, commit, or post-commit verification. Live authoritative readback remains NOT_PERFORMED.',
    ],
  };
}


/** Fail-closed public SIR candidate boundary. */
export function buildThinkGraphSirCandidate(input: BuildThinkGraphSirCandidateInput): BuildThinkGraphSirCandidateResult {
  try {
    return buildThinkGraphSirCandidateUnchecked(input);
  } catch {
    return { valid: false, issues: ['THINK_GRAPH_SIR_BRIDGE_MALFORMED_INPUT_OR_VALIDATION_FAILURE'] };
  }
}



/** Fail-closed public shadow comparator. */
export function compareThinkGraphCandidateWithPreparedOperation(
  candidate: ThinkGraphSirCandidate,
  prepared: Pick<LcsePreparedOperation, 'goalContract' | 'eventTask' | 'transitionSpecification' | 'snapshot' | 'ruleProtocol' | 'evidenceGraph' | 'sirProgram'>,
): ThinkGraphShadowComparison {
  try {
    return compareThinkGraphCandidateWithPreparedOperationUnchecked(candidate, prepared);
  } catch {
    return { matched: false, dimensions: ['SHADOW_VALIDATION_FAILURE'], candidateStatus: 'CANDIDATE_ONLY',
      executionAuthorized: false, liveReadbackStatus: 'NOT_PERFORMED',
      limitations: ['Unexpected or malformed shadow input failed closed; no Store read or mutation was performed.'] };
  }
}

export interface BuildThinkGraphPreparedShadowInput {
  graph: ThinkGraphContract;
  prepared: Pick<LcsePreparedOperation, 'goalContract' | 'eventTask' | 'transitionSpecification' | 'snapshot' | 'ruleProtocol' | 'evidenceGraph' | 'sirProgram'>;
  nodeResults: readonly import('./thinkGraph').ThinkGraphNodeResult[];
  budgetUsage: ComputationBudgetUsage;
  invalidationCauses?: readonly ComputationInvalidationCause[];
  predicateBindings: readonly ThinkGraphTransitionPredicateBinding[];
  requiredPredicateIds: readonly string[];
  programId: string;
  actorId: string;
  idempotencyKey: string;
  riskLevel: LcseRiskLevel;
}

export interface ThinkGraphPreparedShadowResult {
  status: 'SHADOW_MATCH' | 'SHADOW_DIVERGED' | 'CANDIDATE_REJECTED' | 'EVIDENCE_REJECTED';
  valid: boolean;
  executionAuthorized: false;
  liveReadbackStatus: 'NOT_PERFORMED';
  evidenceBundle?: ThinkGraphComputationEvidenceBundle;
  candidate?: ThinkGraphSirCandidate;
  shadowComparison?: ThinkGraphShadowComparison;
  issues: readonly string[];
  limitations: readonly string[];
}

/**
 * Fixed-order read-only bridge from a frozen LcsePreparedOperation to evidence,
 * independent checking, SIR candidate compilation and shadow comparison.
 * It does not call adapter.execute, mint/consume Permit, or perform live readback.
 */
function buildThinkGraphPreparedShadowUnchecked(input: BuildThinkGraphPreparedShadowInput): ThinkGraphPreparedShadowResult {
  if (!input || !input.graph || !input.prepared || !Array.isArray(input.nodeResults)
    || !Array.isArray(input.predicateBindings) || !Array.isArray(input.requiredPredicateIds)) {
    return { status: 'EVIDENCE_REJECTED', valid: false, executionAuthorized: false, liveReadbackStatus: 'NOT_PERFORMED',
      issues: ['PREPARED_SHADOW_INPUT_MISSING'], limitations: ['No game operation was invoked.'] };
  }
  const evidenceResult = buildThinkGraphComputationEvidence({ graph: input.graph, snapshot: input.prepared.snapshot,
    goalContract: input.prepared.goalContract, eventTask: input.prepared.eventTask,
    transitionSpecification: input.prepared.transitionSpecification, nodeResults: input.nodeResults,
    budgetUsage: input.budgetUsage, invalidationCauses: input.invalidationCauses });
  if (!evidenceResult.valid || !evidenceResult.bundle) {
    return { status: 'EVIDENCE_REJECTED', valid: false, executionAuthorized: false, liveReadbackStatus: 'NOT_PERFORMED',
      issues: evidenceResult.issues, limitations: ['Evidence assembly failed closed. No adapter execute or Store mutation was invoked.'] };
  }
  const candidateResult = buildThinkGraphSirCandidate({ graph: input.graph, snapshot: input.prepared.snapshot,
    goalContract: input.prepared.goalContract, eventTask: input.prepared.eventTask,
    transitionSpecification: input.prepared.transitionSpecification, evidenceBundle: evidenceResult.bundle,
    ruleProtocol: input.prepared.ruleProtocol, evidenceGraph: input.prepared.evidenceGraph,
    predicateBindings: input.predicateBindings, requiredPredicateIds: input.requiredPredicateIds,
    programId: input.programId, actorId: input.actorId, idempotencyKey: input.idempotencyKey, riskLevel: input.riskLevel });
  if (!candidateResult.valid || !candidateResult.candidate) {
    return { status: 'CANDIDATE_REJECTED', valid: false, executionAuthorized: false, liveReadbackStatus: 'NOT_PERFORMED',
      evidenceBundle: evidenceResult.bundle, issues: candidateResult.issues,
      limitations: ['SIR candidate compilation failed closed. No Permit, GameCommand, transaction or adapter execution was invoked.'] };
  }
  const shadowComparison = compareThinkGraphCandidateWithPreparedOperation(candidateResult.candidate, input.prepared);
  return { status: shadowComparison.matched ? 'SHADOW_MATCH' : 'SHADOW_DIVERGED', valid: shadowComparison.matched,
    executionAuthorized: false, liveReadbackStatus: 'NOT_PERFORMED', evidenceBundle: evidenceResult.bundle,
    candidate: candidateResult.candidate, shadowComparison, issues: shadowComparison.dimensions,
    limitations: [
      'SHADOW_MATCH compares frozen prepared contracts only; it does not mean the adapter was invoked or any real game mutation occurred.',
      'Live authoritative post-commit readback remains NOT_PERFORMED.',
      'Predicate coverage may remain PARTIAL; the candidate carries explicit uncovered predicate IDs and blocking issues.',
      'No Store is mutated, no Permit is issued or consumed, and no GameCommand or transaction is executed.',
    ] };
}

/** Fail-closed fixed-order shadow bridge. */
export function buildThinkGraphPreparedShadow(input: BuildThinkGraphPreparedShadowInput): ThinkGraphPreparedShadowResult {
  try {
    return buildThinkGraphPreparedShadowUnchecked(input);
  } catch {
    return { status: 'EVIDENCE_REJECTED', valid: false, executionAuthorized: false, liveReadbackStatus: 'NOT_PERFORMED',
      issues: ['PREPARED_SHADOW_MALFORMED_INPUT_OR_VALIDATION_FAILURE'],
      limitations: ['Malformed input failed closed. No game operation was invoked.'] };
  }
}
