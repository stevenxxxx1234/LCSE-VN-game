import type { GoalVerdict } from '../goalContract';
import { assessMetaLogic, mergeMetaLogicVerdicts, validateMetaLogicContext, type MetaLogicContext, type MetaLogicObligation } from './metaLogic';
import { validateStructuralComputationScope, type StructuralComputationScope, type StructuralRelationInput } from './structuralComputation';

/**
 * V20.65.20 — pure ThinkGraph/Nmind contracts and deterministic planner.
 * This is a computation graph, not GoalContract's plan DAG, EventTask's
 * lifecycle/dependency graph, or SIR's executable-operation DAG.
 */
export const THINK_GRAPH_SCHEMA_VERSION = 1 as const;
export type NmindResultStatus = 'READY' | 'COMPLETED' | 'NEEDS_EVIDENCE' | 'CONFLICTED' | 'REJECTED' | 'FAILED' | 'CANCELLED' | 'SKIPPED';
export type ThinkGraphNodeKind = 'NMIND' | 'BRANCH' | 'MERGE' | 'ITERATION' | 'OUTPUT';
export type ThinkGraphEdgeKind = 'DATA' | 'CONTROL' | 'BRANCH_TRUE' | 'BRANCH_FALSE';
export type ThinkGraphFailurePolicy = 'FAIL_FAST' | 'BLOCK_DEPENDENTS' | 'COLLECT_INDEPENDENT_FAILURES';
export type ThinkGraphMergePolicy = 'ALL_REQUIRED' | 'DECLARED_BRANCHES' | 'EVIDENCE_JOIN';

export interface NmindStructureRef {
  ref: string;
  structureType: string;
  version: string;
  role: 'INPUT' | 'OUTPUT' | 'CONTEXT';
}

export interface NmindNodeContract {
  nodeId: string;
  kind: 'NMIND';
  evaluatorRef: string;
  evaluatorVersion: string;
  inputs: readonly NmindStructureRef[];
  outputs: readonly NmindStructureRef[];
  metaLogic: MetaLogicContext;
  computationScope: StructuralComputationScope;
  obligations: readonly MetaLogicObligation[];
  domainRuleRef: string;
  relationContext: readonly StructuralRelationInput[];
  constraintRefs: readonly string[];
  evidenceRefs: readonly string[];
  targetStructureTypes: readonly string[];
  deterministic: true;
  readOnly: true;
  budget: { maxSteps: number; maxDurationMs: number };
}

export interface ThinkGraphNode {
  nodeId: string;
  kind: ThinkGraphNodeKind;
  nmind?: NmindNodeContract;
  /** Branch nodes must declare a stable predicate reference; predicate evaluation is adapter-owned. */
  branch?: { predicateRef: string; predicateEvaluatorRef: string; evidenceRefs: readonly string[]; trueEdgeId: string; falseEdgeId: string; deterministic: true };
  /** Merge nodes name every branch result they expect; no implicit majority vote. */
  merge?: { policy: ThinkGraphMergePolicy; mergeEvaluatorRef: string; expectedInputNodeIds: readonly string[]; outputStructureTypes: readonly string[]; deterministic: true; readOnly: true; preserveUnknown: true; preserveConflict: true };
  /** Iteration is an explicit bounded control construct; the graph itself remains acyclic. */
  iteration?: { bodyNodeIds: readonly string[]; maxIterations: number; stopWhenRef: string; onBudgetExhaustion: 'FAIL' | 'RETURN_UNKNOWN' };
  outputTypes?: readonly string[];
}

export interface ThinkGraphEdge {
  edgeId: string;
  fromNodeId: string;
  toNodeId: string;
  kind: ThinkGraphEdgeKind;
  /** For DATA edges, the referenced output/input structure identifiers must correspond. */
  structureRefs?: readonly string[];
}

export interface ThinkGraphContract {
  schemaVersion: typeof THINK_GRAPH_SCHEMA_VERSION;
  graphId: string;
  graphVersion: number;
  scopeId: string;
  scopeVersion: string;
  nodes: readonly ThinkGraphNode[];
  edges: readonly ThinkGraphEdge[];
  failurePolicy: ThinkGraphFailurePolicy;
  budget: { maxNodeEvaluations: number; maxIterations: number; maxDurationMs: number };
  cancellation: { allowed: true; cancellationTokenRef: string; propagateToDescendants: true };
}

export interface ThinkGraphValidationReport {
  valid: boolean;
  errors: readonly string[];
  topologicalLayers: readonly (readonly string[])[];
  evaluationOrder: readonly string[];
  iterationBudget: number;
  parallelGroups: readonly (readonly string[])[];
}

export interface ThinkGraphNodeResult {
  nodeId: string;
  verdict: GoalVerdict;
  status: NmindResultStatus;
  outputRefs: readonly NmindStructureRef[];
  traceRef: string;
  iterationCount?: number;
  skipReason?: 'BRANCH_NOT_SELECTED' | 'DEPENDENCY_BLOCKED' | 'CANCELLED';
}

export interface ThinkGraphMergeResult {
  verdict: GoalVerdict;
  acceptedBranchNodeIds: readonly string[];
  unresolvedBranchNodeIds: readonly string[];
  conflictingBranchNodeIds: readonly string[];
  rejectedBranchNodeIds: readonly string[];
  outputRefs: readonly NmindStructureRef[];
  issues: readonly string[];
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/;
const uniq = (values: readonly string[]) => new Set(values).size === values.length;
const NODE_KINDS: readonly ThinkGraphNodeKind[] = ['NMIND', 'BRANCH', 'MERGE', 'ITERATION', 'OUTPUT'];

export function validateNmindNode(node: NmindNodeContract): string[] {
  const errors: string[] = [];
  if (!node || typeof node !== 'object') return ['NMIND_HEADER_INVALID'];
  if (!ID.test(node.nodeId) || node.kind !== 'NMIND' || !ID.test(node.evaluatorRef) || typeof node.evaluatorVersion !== 'string' || !node.evaluatorVersion.trim() || !ID.test(node.domainRuleRef)) errors.push('NMIND_HEADER_INVALID');
  errors.push(...validateMetaLogicContext(node.metaLogic).map(code => `NMIND_${code}`));
  errors.push(...validateStructuralComputationScope(node.computationScope).map(code => `NMIND_SCOPE_${code}`));
  if (node.metaLogic?.scopeId !== node.computationScope?.semanticScope?.scopeId || node.metaLogic?.scopeVersion !== node.computationScope?.semanticScope?.version) errors.push('NMIND_META_STRUCTURAL_SCOPE_MISMATCH');
  const safeInputs: readonly NmindStructureRef[] = Array.isArray(node.inputs) ? node.inputs : [];
  const safeOutputs: readonly NmindStructureRef[] = Array.isArray(node.outputs) ? node.outputs : [];
  const refs = [...safeInputs, ...safeOutputs];
  if (!Array.isArray(node.inputs) || !Array.isArray(node.outputs) || !safeOutputs.length || refs.some(row => !row || !ID.test(row.ref) || !ID.test(row.structureType) || !row.version?.trim() || !['INPUT', 'OUTPUT', 'CONTEXT'].includes(row.role))) errors.push('NMIND_STRUCTURE_REFS_INVALID');
  if (safeInputs.some(row => row.role !== 'INPUT' && row.role !== 'CONTEXT') || safeOutputs.some(row => row.role !== 'OUTPUT')) errors.push('NMIND_STRUCTURE_ROLE_MISMATCH');
  if (new Set(safeInputs.map(row => row.ref)).size !== safeInputs.length || new Set(safeOutputs.map(row => row.ref)).size !== safeOutputs.length) errors.push('NMIND_STRUCTURE_REF_DUPLICATE');
  if ((node.metaLogic?.inputVersions ?? []).length !== safeInputs.length || (node.metaLogic?.inputVersions ?? []).some(v => !safeInputs.some(i => i.ref === v.structureRef && i.version === v.version && i.structureType === v.structureType))) errors.push('NMIND_META_INPUT_BINDING_MISMATCH');
  if ((node.metaLogic?.requiredOutputTypes ?? []).some(type => !safeOutputs.some(row => row.structureType === type)) || safeOutputs.some(row => !(node.metaLogic?.requiredOutputTypes ?? []).includes(row.structureType))) errors.push('NMIND_META_OUTPUT_BINDING_MISMATCH');
  const relations: readonly StructuralRelationInput[] = Array.isArray(node.relationContext) ? node.relationContext : [];
  const relationIds = relations.map(row => row?.relationId);
  if (!Array.isArray(node.relationContext) || relationIds.some(id => !ID.test(id)) || !uniq(relationIds)
    || relations.some(row => !ID.test(row.relationType) || !ID.test(row.fromRef) || !ID.test(row.toRef) || row.fromRef === row.toRef
      || !ID.test(row.sourceRef) || !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(row.verdict)
      || !safeInputs.some(input => input.ref === row.fromRef) || !safeInputs.some(input => input.ref === row.toRef)
      || !(node.metaLogic?.evidenceRefs ?? []).includes(row.sourceRef))) errors.push('NMIND_RELATION_CONTEXT_INVALID');
  if (!Array.isArray(node.constraintRefs) || node.constraintRefs.some(v => !ID.test(v)) || !uniq(node.constraintRefs)) errors.push('NMIND_CONSTRAINT_REFS_INVALID');
  if (!Array.isArray(node.evidenceRefs) || node.evidenceRefs.some(v => !ID.test(v)) || !uniq(node.evidenceRefs) || node.evidenceRefs.some(v => !(node.metaLogic?.evidenceRefs ?? []).includes(v))) errors.push('NMIND_EVIDENCE_CONTEXT_INVALID');
  if (!Array.isArray(node.targetStructureTypes) || node.targetStructureTypes.some(v => !ID.test(v)) || !uniq(node.targetStructureTypes)) errors.push('NMIND_TARGET_TYPES_INVALID');
  if (node.deterministic !== true || node.readOnly !== true) errors.push('NMIND_MUST_BE_DETERMINISTIC_READ_ONLY');
  if (!node.budget || !Number.isSafeInteger(node.budget.maxSteps) || node.budget.maxSteps < 1 || !Number.isSafeInteger(node.budget.maxDurationMs) || node.budget.maxDurationMs < 1) errors.push('NMIND_BUDGET_INVALID');
  const meta = assessMetaLogic(node.metaLogic, node.obligations ?? []);
  if (meta.issues.length) errors.push(...meta.issues.map(code => `NMIND_${code}`));
  return [...new Set(errors)];
}

export function validateThinkGraph(graph: ThinkGraphContract): ThinkGraphValidationReport {
  const errors: string[] = [];
  if (!graph || typeof graph !== 'object') return invalid(['THINK_GRAPH_NOT_OBJECT']);
  if (graph.schemaVersion !== 1 || !ID.test(graph.graphId) || !Number.isSafeInteger(graph.graphVersion) || graph.graphVersion < 1 || !ID.test(graph.scopeId) || !graph.scopeVersion?.trim()) errors.push('THINK_GRAPH_HEADER_INVALID');
  if (!Array.isArray(graph.nodes) || graph.nodes.length === 0 || !Array.isArray(graph.edges)) return invalid([...errors, 'THINK_GRAPH_NODES_OR_EDGES_INVALID']);
  if (graph.nodes.some(node => !node || typeof node !== 'object')) return invalid([...errors, 'THINK_GRAPH_NODE_NOT_OBJECT']);
  if (graph.edges.some(edge => !edge || typeof edge !== 'object')) return invalid([...errors, 'THINK_GRAPH_EDGE_NOT_OBJECT']);
  const ids = graph.nodes.map(n => n?.nodeId);
  if (ids.some(id => !ID.test(id)) || !uniq(ids)) errors.push('THINK_GRAPH_NODE_IDS_INVALID');
  const byId = new Map(graph.nodes.map(n => [n.nodeId, n]));
  for (const node of graph.nodes) {
    if (!NODE_KINDS.includes(node.kind)) errors.push(`NODE_KIND_INVALID:${node.nodeId}`);
    if (node.kind === 'NMIND') {
      if (!node.nmind || node.nmind.nodeId !== node.nodeId) errors.push(`NMIND_CONTRACT_MISSING:${node.nodeId}`);
      else errors.push(...validateNmindNode(node.nmind).map(code => `${node.nodeId}:${code}`));
    } else if (node.kind === 'BRANCH') {
      if (!node.branch || !ID.test(node.branch.predicateRef) || !ID.test(node.branch.predicateEvaluatorRef) || !Array.isArray(node.branch.evidenceRefs) || node.branch.evidenceRefs.some((ref: string) => !ID.test(ref)) || node.branch.deterministic !== true || !ID.test(node.branch.trueEdgeId) || !ID.test(node.branch.falseEdgeId) || node.branch.trueEdgeId === node.branch.falseEdgeId) errors.push(`BRANCH_CONTRACT_INVALID:${node.nodeId}`);
    } else if (node.kind === 'MERGE') {
      if (!node.merge || !['ALL_REQUIRED', 'DECLARED_BRANCHES', 'EVIDENCE_JOIN'].includes(node.merge.policy) || !ID.test(node.merge.mergeEvaluatorRef) || node.merge.deterministic !== true || node.merge.readOnly !== true || node.merge.preserveUnknown !== true || node.merge.preserveConflict !== true || !Array.isArray(node.merge.outputStructureTypes) || !node.merge.outputStructureTypes.length || node.merge.outputStructureTypes.some((type: string) => !ID.test(type)) || !Array.isArray(node.merge.expectedInputNodeIds) || !node.merge.expectedInputNodeIds.length || !uniq(node.merge.expectedInputNodeIds)) errors.push(`MERGE_CONTRACT_INVALID:${node.nodeId}`);
    } else if (node.kind === 'ITERATION') {
      if (!node.iteration || !Array.isArray(node.iteration.bodyNodeIds) || !node.iteration.bodyNodeIds.length || !uniq(node.iteration.bodyNodeIds) || !Number.isSafeInteger(node.iteration.maxIterations) || node.iteration.maxIterations < 1 || !ID.test(node.iteration.stopWhenRef) || !['FAIL', 'RETURN_UNKNOWN'].includes(node.iteration.onBudgetExhaustion)) errors.push(`ITERATION_CONTRACT_INVALID:${node.nodeId}`);
    } else if (node.kind === 'OUTPUT') {
      const outputTypes: readonly string[] = node.outputTypes ?? [];
      if (!Array.isArray(outputTypes) || !outputTypes.length || outputTypes.some((value: string) => !ID.test(value))) errors.push(`OUTPUT_CONTRACT_INVALID:${node.nodeId}`);
    }
  }
  const edgeIds = graph.edges.map(e => e?.edgeId);
  if (edgeIds.some(id => !ID.test(id)) || !uniq(edgeIds)) errors.push('THINK_GRAPH_EDGE_IDS_INVALID');
  const incoming = new Map<string, string[]>();
  const outgoing = new Map<string, string[]>();
  const indegree = new Map<string, number>(graph.nodes.map(n => [n.nodeId, 0]));
  for (const edge of graph.edges) {
    if (!byId.has(edge.fromNodeId) || !byId.has(edge.toNodeId) || edge.fromNodeId === edge.toNodeId || !['DATA', 'CONTROL', 'BRANCH_TRUE', 'BRANCH_FALSE'].includes(edge.kind)) { errors.push(`EDGE_INVALID:${edge.edgeId}`); continue; }
    if (edge.kind === 'DATA') {
      const from = byId.get(edge.fromNodeId)!; const to = byId.get(edge.toNodeId)!;
      const outputRefs: readonly NmindStructureRef[] = from.kind === 'NMIND' ? from.nmind?.outputs ?? [] : [];
      const inputRefs: readonly NmindStructureRef[] = to.kind === 'NMIND' ? to.nmind?.inputs ?? [] : [];
      const edgeRefs: readonly string[] = Array.isArray(edge.structureRefs) ? edge.structureRefs as string[] : [];
      if (!edgeRefs.length || edgeRefs.some((ref: string) => !outputRefs.some((output: NmindStructureRef) => output.ref === ref) || !inputRefs.some((input: NmindStructureRef) => input.ref === ref && outputRefs.some((output: NmindStructureRef) => output.structureType === input.structureType && output.version === input.version)))) errors.push(`DATA_EDGE_TYPE_OR_IDENTITY_MISMATCH:${edge.edgeId}`);
    }
    if (edge.kind === 'BRANCH_TRUE' || edge.kind === 'BRANCH_FALSE') {
      const from = byId.get(edge.fromNodeId)!;
      if (from.kind !== 'BRANCH' || from.branch?.[edge.kind === 'BRANCH_TRUE' ? 'trueEdgeId' : 'falseEdgeId'] !== edge.edgeId) errors.push(`BRANCH_EDGE_NOT_DECLARED:${edge.edgeId}`);
    }
    incoming.set(edge.toNodeId, [...(incoming.get(edge.toNodeId) ?? []), edge.fromNodeId]);
    outgoing.set(edge.fromNodeId, [...(outgoing.get(edge.fromNodeId) ?? []), edge.toNodeId]);
    indegree.set(edge.toNodeId, (indegree.get(edge.toNodeId) ?? 0) + 1);
  }
  for (const node of graph.nodes.filter(n => n.kind === 'BRANCH')) {
    const branchEdges = graph.edges.filter(edge => edge.fromNodeId === node.nodeId);
    if (!branchEdges.some(edge => edge.edgeId === node.branch?.trueEdgeId && edge.kind === 'BRANCH_TRUE')
      || !branchEdges.some(edge => edge.edgeId === node.branch?.falseEdgeId && edge.kind === 'BRANCH_FALSE')) errors.push(`BRANCH_OUTGOING_EDGES_INCOMPLETE:${node.nodeId}`);
  }
  for (const node of graph.nodes.filter(n => n.kind === 'NMIND')) {
    if (node.nmind?.metaLogic.scopeId !== graph.scopeId || node.nmind?.metaLogic.scopeVersion !== graph.scopeVersion) errors.push(`NMIND_GRAPH_SCOPE_MISMATCH:${node.nodeId}`);
    if (node.nmind?.computationScope?.semanticScope?.scopeId !== graph.scopeId || node.nmind?.computationScope?.semanticScope?.version !== graph.scopeVersion) errors.push(`NMIND_COMPUTATION_SCOPE_MISMATCH:${node.nodeId}`);
  }
  for (const node of graph.nodes.filter(n => n.kind === 'MERGE')) {
    const actual = (incoming.get(node.nodeId) ?? []).sort();
    const expected = [...(node.merge?.expectedInputNodeIds ?? [])].sort();
    if (actual.length !== expected.length || actual.some((id, i) => id !== expected[i])) errors.push(`MERGE_INPUT_SET_MISMATCH:${node.nodeId}`);
  }
  for (const node of graph.nodes.filter(n => n.kind === 'ITERATION')) {
    for (const bodyId of node.iteration?.bodyNodeIds ?? []) if (!byId.has(bodyId) || bodyId === node.nodeId) errors.push(`ITERATION_BODY_NODE_UNKNOWN:${node.nodeId}:${bodyId}`);
    if ((node.iteration?.maxIterations ?? 0) > graph.budget.maxIterations) errors.push(`ITERATION_EXCEEDS_GRAPH_BUDGET:${node.nodeId}`);
  }
  if (!['FAIL_FAST', 'BLOCK_DEPENDENTS', 'COLLECT_INDEPENDENT_FAILURES'].includes(graph.failurePolicy)) errors.push('THINK_GRAPH_FAILURE_POLICY_INVALID');
  if (!graph.budget || !Number.isSafeInteger(graph.budget.maxNodeEvaluations) || graph.budget.maxNodeEvaluations < graph.nodes.length || !Number.isSafeInteger(graph.budget.maxIterations) || graph.budget.maxIterations < 1 || !Number.isSafeInteger(graph.budget.maxDurationMs) || graph.budget.maxDurationMs < 1) errors.push('THINK_GRAPH_BUDGET_INVALID');
  if (!graph.cancellation || graph.cancellation.allowed !== true || graph.cancellation.propagateToDescendants !== true || !ID.test(graph.cancellation.cancellationTokenRef)) errors.push('THINK_GRAPH_CANCELLATION_INVALID');
  const layers: string[][] = [];
  let frontier = graph.nodes.filter(n => indegree.get(n.nodeId) === 0).map(n => n.nodeId).sort();
  let visited = 0;
  while (frontier.length) {
    layers.push(frontier);
    visited += frontier.length;
    const next = new Set<string>();
    for (const id of frontier) for (const target of outgoing.get(id) ?? []) {
      indegree.set(target, indegree.get(target)! - 1);
      if (indegree.get(target) === 0) next.add(target);
    }
    frontier = [...next].sort();
  }
  if (visited !== graph.nodes.length) errors.push('THINK_GRAPH_CYCLE_OR_UNBOUNDED_FEEDBACK');
  const iterationBudget = graph.nodes.filter(n => n.kind === 'ITERATION').reduce((sum, n) => sum + (n.iteration?.maxIterations ?? 0), 0);
  if (iterationBudget > (graph.budget?.maxIterations ?? 0)) errors.push('THINK_GRAPH_TOTAL_ITERATION_BUDGET_EXCEEDED');
  const parallelGroups = layers.filter(layer => {
    if (layer.length < 2 || !layer.every(id => graph.nodes.find(n => n.nodeId === id)?.kind === 'NMIND')) return false;
    if (graph.edges.some(edge => layer.includes(edge.toNodeId) && (edge.kind === 'BRANCH_TRUE' || edge.kind === 'BRANCH_FALSE'))) return false;
    const layerNodes = layer.map(id => graph.nodes.find(n => n.nodeId === id)!);
    const outputRefs = layerNodes.flatMap(node => node.nmind!.outputs.map(row => row.ref));
    const inputRefs = layerNodes.flatMap(node => node.nmind!.inputs.map(row => row.ref));
    if (!uniq(outputRefs)) { errors.push(`PARALLEL_OUTPUT_COLLISION:${layer.join(',')}`); return false; }
    if (outputRefs.some(ref => inputRefs.includes(ref))) { errors.push(`PARALLEL_HIDDEN_DEPENDENCY:${layer.join(',')}`); return false; }
    return true;
  });
  return { valid: errors.length === 0, errors: [...new Set(errors)], topologicalLayers: layers, evaluationOrder: layers.flat(), iterationBudget, parallelGroups };
}

/** Merge branch evidence without majority voting or silent UNKNOWN/CONFLICT collapse. */
export function mergeThinkGraphBranches(input: {
  policy: ThinkGraphMergePolicy;
  expectedNodeIds: readonly string[];
  results: readonly ThinkGraphNodeResult[];
}): ThinkGraphMergeResult {
  const issues: string[] = [];
  if (!input || !['ALL_REQUIRED', 'DECLARED_BRANCHES', 'EVIDENCE_JOIN'].includes(input.policy) || !Array.isArray(input.expectedNodeIds) || !Array.isArray(input.results)) {
    return { verdict: 'UNKNOWN', acceptedBranchNodeIds: [], unresolvedBranchNodeIds: [], conflictingBranchNodeIds: [], rejectedBranchNodeIds: [], outputRefs: [], issues: ['BRANCH_MERGE_INPUT_INVALID'] };
  }
  const expected = [...input.expectedNodeIds].sort();
  const actual = input.results.map(r => r.nodeId).sort();
  if (!expected.length || !uniq(expected) || expected.length !== actual.length || expected.some((id, i) => id !== actual[i])) issues.push('BRANCH_RESULT_SET_MISMATCH');
  if (input.results.some(row => !ID.test(row.nodeId) || !ID.test(row.traceRef) || !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(row.verdict))) issues.push('BRANCH_RESULT_INVALID');
  const conflictIds = input.results.filter(r => r.verdict === 'CONFLICT' || r.status === 'CONFLICTED').map(r => r.nodeId).sort();
  const effectiveResults = input.results.filter(r => !(r.status === 'SKIPPED' && r.skipReason === 'BRANCH_NOT_SELECTED'));
  const unknownIds = effectiveResults.filter(r => r.verdict === 'UNKNOWN' || ['NEEDS_EVIDENCE', 'FAILED', 'CANCELLED', 'SKIPPED'].includes(r.status)).map(r => r.nodeId).sort();
  const rejectedIds = effectiveResults.filter(r => r.verdict === 'FALSE' || r.status === 'REJECTED').map(r => r.nodeId).sort();
  const acceptedIds = input.results.filter(r => r.verdict === 'TRUE' && r.status === 'COMPLETED').map(r => r.nodeId).sort();
  if (input.policy === 'ALL_REQUIRED' && (unknownIds.length || conflictIds.length || rejectedIds.length)) issues.push('ALL_REQUIRED_BRANCH_NOT_SATISFIED');
  const verdict: GoalVerdict = conflictIds.length ? 'CONFLICT'
    : unknownIds.length ? 'UNKNOWN'
    : (input.policy === 'ALL_REQUIRED' && rejectedIds.length) ? 'FALSE'
    : issues.length ? (unknownIds.length ? 'UNKNOWN' : rejectedIds.length ? 'FALSE' : 'UNKNOWN')
    : mergeMetaLogicVerdicts(effectiveResults.map(r => r.verdict));
  const outputs = effectiveResults.filter(r => acceptedIds.includes(r.nodeId)).flatMap(r => r.outputRefs);
  const seen = new Set<string>();
  for (const output of outputs) {
    if (seen.has(output.ref)) issues.push(`DUPLICATE_BRANCH_OUTPUT_REF:${output.ref}`);
    seen.add(output.ref);
  }
  return { verdict, acceptedBranchNodeIds: acceptedIds, unresolvedBranchNodeIds: unknownIds, conflictingBranchNodeIds: conflictIds, rejectedBranchNodeIds: rejectedIds, outputRefs: issues.length ? [] : outputs, issues };
}

function invalid(errors: string[]): ThinkGraphValidationReport {
  return { valid: false, errors, topologicalLayers: [], evaluationOrder: [], iterationBudget: 0, parallelGroups: [] };
}

export interface ThinkGraphExecutionPlan {
  terminal: boolean;
  state: 'READY' | 'CANCELLED' | 'FAILED' | 'BUDGET_EXCEEDED';
  dispositions: readonly { nodeId: string; disposition: 'READY' | 'WAITING' | 'BLOCKED' | 'SKIPPED' | 'CANCELLED'; skipReason?: 'BRANCH_NOT_SELECTED' | 'DEPENDENCY_BLOCKED' | 'CANCELLED' }[];
  executableLayers: readonly (readonly string[])[];
  blockedNodeIds: readonly string[];
  cancelledNodeIds: readonly string[];
  remainingBudget: { nodeEvaluations: number; durationMs: number; iterations: number };
}

/**
 * Produces a deterministic, side-effect-free execution plan from trusted prior
 * results. It does not execute evaluators or mutate game state.
 */
export function planThinkGraphExecution(input: {
  graph: ThinkGraphContract;
  completedResults: readonly ThinkGraphNodeResult[];
  cancellationRequested: boolean;
  consumedNodeEvaluations: number;
  consumedDurationMs: number;
  consumedIterations: number;
}): ThinkGraphExecutionPlan {
  if (!input || !input.graph || !Array.isArray(input.completedResults)
    || !Number.isSafeInteger(input.consumedNodeEvaluations) || input.consumedNodeEvaluations < 0
    || !Number.isFinite(input.consumedDurationMs) || input.consumedDurationMs < 0
    || !Number.isSafeInteger(input.consumedIterations) || input.consumedIterations < 0) {
    return { terminal: true, state: 'FAILED', dispositions: [], executableLayers: [], blockedNodeIds: [], cancelledNodeIds: [], remainingBudget: { nodeEvaluations: 0, durationMs: 0, iterations: 0 } };
  }
  const validation = validateThinkGraph(input.graph);
  if (!validation.valid || !input.graph.budget) return { terminal: true, state: 'FAILED', dispositions: [], executableLayers: [], blockedNodeIds: [], cancelledNodeIds: [], remainingBudget: { nodeEvaluations: 0, durationMs: 0, iterations: 0 } };
  const budget = input.graph.budget;
  const remainingBudget = {
    nodeEvaluations: Math.max(0, budget.maxNodeEvaluations - input.consumedNodeEvaluations),
    durationMs: Math.max(0, budget.maxDurationMs - input.consumedDurationMs),
    iterations: Math.max(0, budget.maxIterations - input.consumedIterations),
  };
  const resultIds = input.completedResults.map(result => result?.nodeId);
  if (resultIds.some(id => !ID.test(id)) || !uniq(resultIds) || input.completedResults.some(result =>
    !input.graph.nodes.some(node => node.nodeId === result.nodeId) || !ID.test(result.traceRef)
    || !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(result.verdict)
    || !['READY', 'COMPLETED', 'NEEDS_EVIDENCE', 'CONFLICTED', 'REJECTED', 'FAILED', 'CANCELLED', 'SKIPPED'].includes(result.status))) {
    return { terminal: true, state: 'FAILED', dispositions: [], executableLayers: [], blockedNodeIds: [], cancelledNodeIds: [], remainingBudget };
  }
  const resultById = new Map(input.completedResults.map(result => [result.nodeId, result]));
  const failedResults = input.completedResults.filter(result => !(result.status === 'SKIPPED' && result.skipReason === 'BRANCH_NOT_SELECTED')
    && ['FAILED', 'CANCELLED', 'SKIPPED', 'REJECTED', 'NEEDS_EVIDENCE', 'CONFLICTED'].includes(result.status));
  const failedIds = new Set(failedResults.map(result => result.nodeId));
  const blocked = new Set<string>();
  const skipped = new Set<string>();
  const cancelled = new Set<string>();
  const ready: string[][] = [];
  const dispositions: { nodeId: string; disposition: 'READY' | 'WAITING' | 'BLOCKED' | 'SKIPPED' | 'CANCELLED'; skipReason?: 'BRANCH_NOT_SELECTED' | 'DEPENDENCY_BLOCKED' | 'CANCELLED' }[] = [];
  const incoming = new Map<string, ThinkGraphEdge[]>();
  for (const edge of input.graph.edges) incoming.set(edge.toNodeId, [...(incoming.get(edge.toNodeId) ?? []), edge]);
  let budgetBlocked = false;
  const failFastTriggered = input.graph.failurePolicy === 'FAIL_FAST' && failedResults.length > 0;

  if (input.cancellationRequested) {
    const pending = input.graph.nodes.filter(node => !resultById.has(node.nodeId));
    for (const node of pending) { cancelled.add(node.nodeId); dispositions.push({ nodeId: node.nodeId, disposition: 'CANCELLED', skipReason: 'CANCELLED' }); }
  } else {
    for (const layer of validation.topologicalLayers) {
      const executable: string[] = [];
      for (const nodeId of layer) {
        if (resultById.has(nodeId)) continue;
        const node = input.graph.nodes.find(row => row.nodeId === nodeId)!;
        if (failFastTriggered) { blocked.add(nodeId); dispositions.push({ nodeId, disposition: 'SKIPPED', skipReason: 'DEPENDENCY_BLOCKED' }); continue; }
        const requiredIterations = node.iteration?.maxIterations ?? 0;
        if (remainingBudget.nodeEvaluations <= 0 || remainingBudget.durationMs <= 0 || remainingBudget.iterations < requiredIterations) {
          blocked.add(nodeId); budgetBlocked = true; dispositions.push({ nodeId, disposition: 'BLOCKED', skipReason: 'DEPENDENCY_BLOCKED' }); continue;
        }
        const predecessorEdges = incoming.get(nodeId) ?? [];
        const branchEdges = predecessorEdges.filter(edge => edge.kind === 'BRANCH_TRUE' || edge.kind === 'BRANCH_FALSE');
        const inactiveBranch = branchEdges.some(edge => {
          const branchResult = resultById.get(edge.fromNodeId);
          return !!branchResult && branchResult.status === 'COMPLETED'
            && ((edge.kind === 'BRANCH_TRUE' && branchResult.verdict === 'FALSE') || (edge.kind === 'BRANCH_FALSE' && branchResult.verdict === 'TRUE'));
        });
        if (inactiveBranch) { skipped.add(nodeId); dispositions.push({ nodeId, disposition: 'SKIPPED', skipReason: 'BRANCH_NOT_SELECTED' }); continue; }
        const skippedPredecessors = predecessorEdges.filter(edge => skipped.has(edge.fromNodeId));
        const hasOnlySkippedBranchPredecessors = skippedPredecessors.length > 0 && predecessorEdges.every(edge => skipped.has(edge.fromNodeId) || resultById.has(edge.fromNodeId));
        if (node.kind !== 'MERGE' && hasOnlySkippedBranchPredecessors) {
          skipped.add(nodeId); dispositions.push({ nodeId, disposition: 'SKIPPED', skipReason: 'BRANCH_NOT_SELECTED' }); continue;
        }
        const failedPredecessor = predecessorEdges.some(edge => failedIds.has(edge.fromNodeId) || blocked.has(edge.fromNodeId) || cancelled.has(edge.fromNodeId));
        if (failedPredecessor) { blocked.add(nodeId); dispositions.push({ nodeId, disposition: 'BLOCKED', skipReason: 'DEPENDENCY_BLOCKED' }); continue; }
        const unresolvedBranch = branchEdges.some(edge => {
          const branchResult = resultById.get(edge.fromNodeId);
          return !branchResult || branchResult.status !== 'COMPLETED' || branchResult.verdict === 'UNKNOWN' || branchResult.verdict === 'CONFLICT';
        });
        const pendingPredecessor = predecessorEdges.some(edge => !resultById.has(edge.fromNodeId) && !skipped.has(edge.fromNodeId) && !blocked.has(edge.fromNodeId) && !cancelled.has(edge.fromNodeId));
        if (unresolvedBranch || pendingPredecessor) { dispositions.push({ nodeId, disposition: 'WAITING' }); continue; }
        executable.push(nodeId);
        remainingBudget.nodeEvaluations -= 1;
        remainingBudget.iterations -= requiredIterations;
      }
      if (executable.length) { ready.push(executable.sort()); break; }
    }
  }
  const allAccounted = input.completedResults.length + dispositions.filter(row => row.disposition !== 'WAITING').length >= input.graph.nodes.length;
  const budgetExceeded = budgetBlocked && ready.length === 0 || input.consumedNodeEvaluations >= budget.maxNodeEvaluations && ready.length === 0 && !allAccounted
    || input.consumedDurationMs >= budget.maxDurationMs && ready.length === 0 && !allAccounted || input.consumedIterations > budget.maxIterations;
  const state = input.cancellationRequested ? 'CANCELLED' : budgetExceeded ? 'BUDGET_EXCEEDED'
    : allAccounted && failedResults.length ? 'FAILED' : 'READY';
  return { terminal: input.cancellationRequested || budgetExceeded || allAccounted, state, dispositions,
    executableLayers: ready, blockedNodeIds: [...blocked].sort(), cancelledNodeIds: [...cancelled].sort(), remainingBudget };
}

function nodeKind(graph: ThinkGraphContract, nodeId: string): ThinkGraphNodeKind | undefined {
  return graph.nodes.find(node => node.nodeId === nodeId)?.kind;
}
