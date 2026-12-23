import type { GoalVerdict, GoalContract } from '../goalContract';
import { validateGoalContract } from '../goalContract';
import type { EventTask } from '../eventTask';
import { validateEventTask } from '../eventTask';
import type { TransitionSpecification } from '../transitionSpecification';
import { validateTransitionSpecification } from '../transitionSpecification';
import type { CanonicalStructureSnapshot } from '../lcseRuntime';
import { fingerprintLcseJson, validateCanonicalStructureSnapshot } from '../lcseRuntime';
import type { NmindStructureRef, ThinkGraphContract, ThinkGraphNodeResult } from './thinkGraph';
import type { ThinkGraphComputationEvidenceBundle } from './computationEvidence';
import { validateSnapshotAgainstStructuralScope, validateStructuralComputationScope } from './structuralComputation';

/**
 * V20.65.30 independent structural checker.
 * It deliberately re-derives graph topology, references, merge outcomes and result correspondence;
 * it does not call validateThinkGraph, validateNmindNode, assessMetaLogic, or planner merge helpers.
 */
export interface CheckThinkGraphEvidenceInput {
  graph: ThinkGraphContract;
  snapshot: CanonicalStructureSnapshot;
  goalContract: GoalContract;
  eventTask: EventTask;
  transitionSpecification: TransitionSpecification;
  bundle: ThinkGraphComputationEvidenceBundle;
}

export interface ThinkGraphIndependentCheckReport {
  checkerRef: 'lcse.think-graph-independent-checker.v1';
  independentOfPlanner: true;
  valid: boolean;
  verdict: GoalVerdict;
  resultVerdict: GoalVerdict;
  issues: readonly string[];
  checkedNodeIds: readonly string[];
  checkedPredicateRefs: readonly string[];
  recomputedBundleFingerprint: string;
  limitations: readonly string[];
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/;
const VERDICTS: readonly GoalVerdict[] = ['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'];
const DIMENSIONS: readonly import('./metaLogic').MetaLogicDimension[] = ['IDENTITY', 'RELATION', 'CONSTRAINT', 'EVIDENCE', 'TARGET', 'RESULT_CORRESPONDENCE'];
const NODE_KINDS = ['NMIND', 'BRANCH', 'MERGE', 'ITERATION', 'OUTPUT'];
const unique = (rows: readonly string[]) => new Set(rows).size === rows.length;
const strictAnd = (rows: readonly GoalVerdict[]): GoalVerdict => rows.includes('CONFLICT') ? 'CONFLICT'
  : rows.includes('FALSE') ? 'FALSE' : rows.includes('UNKNOWN') ? 'UNKNOWN' : 'TRUE';
const evidenceJoin = (rows: readonly GoalVerdict[]): GoalVerdict => {
  const t = rows.some(row => row === 'TRUE' || row === 'CONFLICT');
  const f = rows.some(row => row === 'FALSE' || row === 'CONFLICT');
  return t && f ? 'CONFLICT' : t ? 'TRUE' : f ? 'FALSE' : 'UNKNOWN';
};

function versionToken(snapshot: CanonicalStructureSnapshot, structureId: string): string | null {
  const entry = snapshot.structures.find(row => row.structureId === structureId);
  if (!entry) return null;
  switch (entry.versionScope) {
    case 'ENTITY': return entry.entityVersion === null ? null : `entity:${entry.entityVersion}`;
    case 'WORLD': return `world:${snapshot.worldVersion}`;
    case 'NONE': return `schema:${entry.schemaVersion}`;
    default: return null;
  }
}

function finalOutputVerdict(graph: ThinkGraphContract, byId: ReadonlyMap<string, ThinkGraphNodeResult>): GoalVerdict {
  const outputs = graph.nodes.filter(node => node.kind === 'OUTPUT').map(node => byId.get(node.nodeId));
  if (!outputs.length || outputs.some(row => !row)) return 'UNKNOWN';
  const rows = outputs as ThinkGraphNodeResult[];
  if (rows.some(row => row.verdict === 'CONFLICT' || row.status === 'CONFLICTED')) return 'CONFLICT';
  if (rows.some(row => !['COMPLETED', 'REJECTED'].includes(row.status))) return 'UNKNOWN';
  if (rows.some(row => row.verdict === 'FALSE' || row.status === 'REJECTED')) return 'FALSE';
  if (rows.some(row => row.verdict === 'UNKNOWN')) return 'UNKNOWN';
  return 'TRUE';
}

function checkGraphIndependently(graph: ThinkGraphContract, snapshot: CanonicalStructureSnapshot, results: readonly ThinkGraphNodeResult[], issues: string[]): void {
  if (!graph || typeof graph !== 'object' || graph.schemaVersion !== 1 || !ID.test(graph.graphId)
    || !Number.isSafeInteger(graph.graphVersion) || graph.graphVersion < 1 || !ID.test(graph.scopeId) || typeof graph.scopeVersion !== 'string' || !graph.scopeVersion.trim()
    || !graph.budget || !graph.cancellation || !snapshot || !Array.isArray(snapshot.structures)) {
    issues.push('CHECKER_GRAPH_HEADER_INVALID'); return;
  }
  if (!Array.isArray(graph.nodes) || graph.nodes.length === 0 || !Array.isArray(graph.edges)
    || graph.nodes.some(node => !node || typeof node !== 'object') || graph.edges.some(edge => !edge || typeof edge !== 'object')) { issues.push('CHECKER_GRAPH_COLLECTIONS_INVALID'); return; }
  const nodeIds = graph.nodes.map(node => node?.nodeId);
  if (nodeIds.some(id => typeof id !== 'string' || !ID.test(id)) || !unique(nodeIds)) issues.push('CHECKER_NODE_IDS_INVALID');
  const nodes = new Map(graph.nodes.map(node => [node.nodeId, node]));
  const incoming = new Map<string, typeof graph.edges>();
  const outgoing = new Map<string, typeof graph.edges>();
  const indegree = new Map<string, number>(graph.nodes.map(node => [node.nodeId, 0]));
  const edgeIds = graph.edges.map(edge => edge?.edgeId);
  if (edgeIds.some(id => typeof id !== 'string' || !ID.test(id)) || !unique(edgeIds)) issues.push('CHECKER_EDGE_IDS_INVALID');

  for (const node of graph.nodes) {
    if (!node || !NODE_KINDS.includes(node.kind)) { issues.push(`CHECKER_NODE_KIND_INVALID:${node?.nodeId ?? 'unknown'}`); continue; }
    if (node.kind === 'NMIND') {
      const n = node.nmind;
      if (!n || n.nodeId !== node.nodeId || n.kind !== 'NMIND' || !ID.test(n.evaluatorRef) || !n.evaluatorVersion?.trim() || !ID.test(n.domainRuleRef)) {
        issues.push(`CHECKER_NMIND_HEADER_INVALID:${node.nodeId}`); continue;
      }
      if (n.deterministic !== true || n.readOnly !== true || !Number.isSafeInteger(n.budget?.maxSteps) || n.budget.maxSteps < 1
        || !Number.isSafeInteger(n.budget?.maxDurationMs) || n.budget.maxDurationMs < 1) issues.push(`CHECKER_NMIND_POLICY_INVALID:${node.nodeId}`);
      const dims: readonly import('./metaLogic').MetaLogicDimension[] = n.metaLogic?.dimensions ?? [];
      if (dims.length !== DIMENSIONS.length || !unique(dims) || dims.some(dim => !DIMENSIONS.includes(dim))) issues.push(`CHECKER_META_DIMENSIONS_INCOMPLETE:${node.nodeId}`);
      const cv = n.metaLogic?.constraintVerdicts;
      if (!cv || !VERDICTS.includes(cv.pId) || !VERDICTS.includes(cv.pExec) || !VERDICTS.includes(cv.pTask)) issues.push(`CHECKER_META_CONSTRAINTS_INVALID:${node.nodeId}`);
      if (n.metaLogic?.scopeId !== graph.scopeId || n.metaLogic?.scopeVersion !== graph.scopeVersion
        || n.computationScope?.semanticScope?.scopeId !== graph.scopeId || n.computationScope?.semanticScope?.version !== graph.scopeVersion) issues.push(`CHECKER_NMIND_SCOPE_MISMATCH:${node.nodeId}`);
      const scopeIssues = validateStructuralComputationScope(n.computationScope);
      if (scopeIssues.length) issues.push(...scopeIssues.map(code => `CHECKER_SCOPE:${node.nodeId}:${code}`));
      const snapshotIssues = validateSnapshotAgainstStructuralScope(snapshot, n.computationScope);
      if (snapshotIssues.length) issues.push(...snapshotIssues.map(code => `CHECKER_SCOPE_SNAPSHOT:${node.nodeId}:${code}`));
      if (!Array.isArray(n.inputs) || !Array.isArray(n.outputs) || n.outputs.length === 0) issues.push(`CHECKER_NMIND_IO_MISSING:${node.nodeId}`);
      const allInputs: readonly import('./thinkGraph').NmindStructureRef[] = n.inputs ?? [];
      const outRefs = (n.outputs ?? []).map((row: import('./thinkGraph').NmindStructureRef) => row.ref);
      if (!unique(allInputs.map(row => row.ref)) || !unique(outRefs)) issues.push(`CHECKER_NMIND_IO_DUPLICATE:${node.nodeId}`);
      for (const input of allInputs) {
        const snap = snapshot.structures.find(row => row.structureId === input.ref);
        const token = versionToken(snapshot, input.ref);
        if (!snap || snap.structureType !== input.structureType || token !== input.version) issues.push(`CHECKER_INPUT_SNAPSHOT_VERSION_MISMATCH:${node.nodeId}:${input.ref}`);
      }
      for (const output of n.outputs ?? []) if (output.role !== 'OUTPUT' || !ID.test(output.ref) || !ID.test(output.structureType) || !output.version?.trim()) {
        issues.push(`CHECKER_NMIND_OUTPUT_INVALID:${node.nodeId}`);
      }
      const obligationRows: readonly import('./metaLogic').MetaLogicObligation[] = n.obligations ?? [];
      const obligationDimensions = new Set(obligationRows.map(row => row.dimension));
      for (const dim of dims) if (!obligationDimensions.has(dim)) issues.push(`CHECKER_META_OBLIGATION_MISSING:${node.nodeId}:${dim}`);
      const expectedMetaInputs = [...allInputs].map(row => ({ structureRef: row.ref, structureType: row.structureType, version: row.version }))
        .sort((a, b) => a.structureRef.localeCompare(b.structureRef));
      const observedMetaInputs = [...(n.metaLogic?.inputVersions ?? [])].map(row => ({ structureRef: row.structureRef, structureType: row.structureType, version: row.version }))
        .sort((a, b) => a.structureRef.localeCompare(b.structureRef));
      if (fingerprintLcseJson(expectedMetaInputs) !== fingerprintLcseJson(observedMetaInputs)) issues.push(`CHECKER_META_INPUT_VERSION_BINDING_MISMATCH:${node.nodeId}`);
      const expectedOutputTypes = [...new Set((n.outputs ?? []).map((row: import('./thinkGraph').NmindStructureRef) => row.structureType))].sort();
      const observedOutputTypes = [...(n.metaLogic?.requiredOutputTypes ?? [])].sort();
      if (fingerprintLcseJson(expectedOutputTypes) !== fingerprintLcseJson(observedOutputTypes)) issues.push(`CHECKER_META_OUTPUT_TYPE_BINDING_MISMATCH:${node.nodeId}`);
      for (const obligation of obligationRows) {
        if (!ID.test(obligation.obligationId) || !dims.includes(obligation.dimension) || !VERDICTS.includes(obligation.verdict)
          || !obligation.description?.trim() || !Array.isArray(obligation.evidenceRefs)
          || obligation.evidenceRefs.some(ref => !(n.metaLogic.evidenceRefs ?? []).includes(ref))) issues.push(`CHECKER_META_OBLIGATION_INVALID:${node.nodeId}`);
      }
      const obligationEvidence = new Set(obligationRows.flatMap((row: import('./metaLogic').MetaLogicObligation) => row.evidenceRefs));
      if ([...obligationEvidence].some(ref => !(n.metaLogic?.evidenceRefs ?? []).includes(ref))) issues.push(`CHECKER_META_EVIDENCE_CONTEXT_INCOMPLETE:${node.nodeId}`);
      for (const relation of (n.relationContext ?? []) as readonly import('./structuralComputation').StructuralRelationInput[]) {
        if (!ID.test(relation.relationId) || !ID.test(relation.fromRef) || !ID.test(relation.toRef) || relation.fromRef === relation.toRef
          || !allInputs.some(row => row.ref === relation.fromRef) || !allInputs.some(row => row.ref === relation.toRef)
          || !VERDICTS.includes(relation.verdict) || !(n.metaLogic.evidenceRefs ?? []).includes(relation.sourceRef)) issues.push(`CHECKER_RELATION_ENDPOINT_INVALID:${node.nodeId}`);
      }
    }
    if (node.kind === 'BRANCH' && (!node.branch || !ID.test(node.branch.predicateRef) || !ID.test(node.branch.predicateEvaluatorRef)
      || node.branch.deterministic !== true || !ID.test(node.branch.trueEdgeId) || !ID.test(node.branch.falseEdgeId) || node.branch.trueEdgeId === node.branch.falseEdgeId)) {
      issues.push(`CHECKER_BRANCH_CONTRACT_INVALID:${node.nodeId}`);
    }
    if (node.kind === 'MERGE' && (!node.merge || !['ALL_REQUIRED', 'DECLARED_BRANCHES', 'EVIDENCE_JOIN'].includes(node.merge.policy)
      || node.merge.deterministic !== true || node.merge.readOnly !== true || node.merge.preserveUnknown !== true || node.merge.preserveConflict !== true
      || !Array.isArray(node.merge.expectedInputNodeIds) || !node.merge.expectedInputNodeIds.length || !unique(node.merge.expectedInputNodeIds))) {
      issues.push(`CHECKER_MERGE_CONTRACT_INVALID:${node.nodeId}`);
    }
    if (node.kind === 'ITERATION' && (!node.iteration || !Array.isArray(node.iteration.bodyNodeIds) || !node.iteration.bodyNodeIds.length
      || !unique(node.iteration.bodyNodeIds) || !Number.isSafeInteger(node.iteration.maxIterations) || node.iteration.maxIterations < 1)) {
      issues.push(`CHECKER_ITERATION_CONTRACT_INVALID:${node.nodeId}`);
    }
    if (node.kind === 'OUTPUT' && (!Array.isArray(node.outputTypes) || !node.outputTypes.length || node.outputTypes.some((value: string) => !ID.test(value)))) {
      issues.push(`CHECKER_OUTPUT_CONTRACT_INVALID:${node.nodeId}`);
    }
  }

  for (const edge of graph.edges) {
    const from = nodes.get(edge.fromNodeId); const to = nodes.get(edge.toNodeId);
    if (!from || !to || edge.fromNodeId === edge.toNodeId || !['DATA', 'CONTROL', 'BRANCH_TRUE', 'BRANCH_FALSE'].includes(edge.kind)) {
      issues.push(`CHECKER_EDGE_ENDPOINT_INVALID:${edge.edgeId}`); continue;
    }
    if (edge.kind === 'DATA') {
      const outs = from.kind === 'NMIND' ? from.nmind?.outputs ?? [] : [];
      const ins = to.kind === 'NMIND' ? to.nmind?.inputs ?? [] : [];
      if (!Array.isArray(edge.structureRefs) || !edge.structureRefs.length || !unique(edge.structureRefs)
        || edge.structureRefs.some((ref: string) => !outs.some((row: import('./thinkGraph').NmindStructureRef) => row.ref === ref && ins.some((input: import('./thinkGraph').NmindStructureRef) => input.ref === ref && input.structureType === row.structureType && input.version === row.version)))) {
        issues.push(`CHECKER_DATA_TYPE_OR_VERSION_MISMATCH:${edge.edgeId}`);
      }
    }
    if (edge.kind === 'BRANCH_TRUE' || edge.kind === 'BRANCH_FALSE') {
      const expectedId = edge.kind === 'BRANCH_TRUE' ? from.branch?.trueEdgeId : from.branch?.falseEdgeId;
      if (from.kind !== 'BRANCH' || expectedId !== edge.edgeId) issues.push(`CHECKER_BRANCH_EDGE_UNDECLARED:${edge.edgeId}`);
    }
    incoming.set(edge.toNodeId, [...(incoming.get(edge.toNodeId) ?? []), edge]);
    outgoing.set(edge.fromNodeId, [...(outgoing.get(edge.fromNodeId) ?? []), edge]);
    indegree.set(edge.toNodeId, (indegree.get(edge.toNodeId) ?? 0) + 1);
  }
  for (const node of graph.nodes) {
    if (node.kind === 'BRANCH') {
      const rows = outgoing.get(node.nodeId) ?? [];
      if (!rows.some(row => row.edgeId === node.branch?.trueEdgeId && row.kind === 'BRANCH_TRUE')
        || !rows.some(row => row.edgeId === node.branch?.falseEdgeId && row.kind === 'BRANCH_FALSE')) issues.push(`CHECKER_BRANCH_ROUTES_INCOMPLETE:${node.nodeId}`);
    }
    if (node.kind === 'MERGE') {
      const actual = (incoming.get(node.nodeId) ?? []).map(row => row.fromNodeId).sort();
      const expected = [...(node.merge?.expectedInputNodeIds ?? [])].sort();
      if (actual.length !== expected.length || actual.some((id, i) => id !== expected[i])) issues.push(`CHECKER_MERGE_INPUT_MISMATCH:${node.nodeId}`);
    }
    if (node.kind === 'ITERATION') {
      for (const body of node.iteration?.bodyNodeIds ?? []) if (!nodes.has(body) || body === node.nodeId) issues.push(`CHECKER_ITERATION_BODY_UNKNOWN:${node.nodeId}:${body}`);
      if ((node.iteration?.maxIterations ?? 0) > graph.budget.maxIterations) issues.push(`CHECKER_ITERATION_LIMIT_EXCEEDS_GRAPH:${node.nodeId}`);
    }
    if (node.kind === 'OUTPUT') {
      const parents = incoming.get(node.nodeId) ?? [];
      const hasTypedProducer = parents.some(edge => {
        const parent = nodes.get(edge.fromNodeId);
        const types = parent?.kind === 'NMIND' ? parent.nmind?.outputs.map((ref: import('./thinkGraph').NmindStructureRef) => ref.structureType) ?? []
          : parent?.kind === 'MERGE' ? parent.merge?.outputStructureTypes ?? [] : [];
        return (node.outputTypes ?? []).some((type: string) => types.includes(type));
      });
      if (!hasTypedProducer) issues.push(`CHECKER_OUTPUT_WITHOUT_TYPED_PRODUCER:${node.nodeId}`);
    }
  }
  if (!['FAIL_FAST', 'BLOCK_DEPENDENTS', 'COLLECT_INDEPENDENT_FAILURES'].includes(graph.failurePolicy)) issues.push('CHECKER_FAILURE_POLICY_INVALID');
  if (!graph.budget || !Number.isSafeInteger(graph.budget.maxNodeEvaluations) || graph.budget.maxNodeEvaluations < graph.nodes.length
    || !Number.isSafeInteger(graph.budget.maxIterations) || graph.budget.maxIterations < 1
    || !Number.isFinite(graph.budget.maxDurationMs) || graph.budget.maxDurationMs < 1) issues.push('CHECKER_GRAPH_BUDGET_INVALID');
  if (!graph.cancellation || graph.cancellation.allowed !== true || graph.cancellation.propagateToDescendants !== true || !ID.test(graph.cancellation.cancellationTokenRef)) issues.push('CHECKER_CANCELLATION_POLICY_INVALID');

  // Independent Kahn traversal; the order is deterministic but is not an execution authorization.
  const degree = new Map(indegree);
  let frontier = [...degree.entries()].filter(([, count]) => count === 0).map(([id]) => id).sort();
  let visited = 0;
  const layers: string[][] = [];
  while (frontier.length) {
    layers.push(frontier); visited += frontier.length;
    const next = new Set<string>();
    for (const id of frontier) for (const edge of outgoing.get(id) ?? []) {
      const count = (degree.get(edge.toNodeId) ?? 0) - 1; degree.set(edge.toNodeId, count);
      if (count === 0) next.add(edge.toNodeId);
    }
    frontier = [...next].sort();
  }
  if (visited !== graph.nodes.length) issues.push('CHECKER_GRAPH_CYCLE');
  const iterationTotal = graph.nodes.filter(row => row.kind === 'ITERATION').reduce((sum, row) => sum + (row.iteration?.maxIterations ?? 0), 0);
  if (iterationTotal > (graph.budget?.maxIterations ?? 0)) issues.push('CHECKER_GRAPH_TOTAL_ITERATION_BUDGET_EXCEEDED');
  for (const layer of layers.filter((row: string[]) => row.length > 1 && row.every((id: string) => nodes.get(id)?.kind === 'NMIND'))) {
    const ins = layer.flatMap((id: string) => nodes.get(id)!.nmind!.inputs.map((row: import('./thinkGraph').NmindStructureRef) => row.ref));
    const outs = layer.flatMap((id: string) => nodes.get(id)!.nmind!.outputs.map((row: import('./thinkGraph').NmindStructureRef) => row.ref));
    if (!unique(outs)) issues.push(`CHECKER_PARALLEL_OUTPUT_COLLISION:${layer.join(',')}`);
    if (outs.some(ref => ins.includes(ref))) issues.push(`CHECKER_PARALLEL_HIDDEN_DEPENDENCY:${layer.join(',')}`);
  }

  if (!Array.isArray(results) || results.some(row => !row || typeof row !== 'object')) { issues.push('CHECKER_NODE_RESULTS_INVALID'); return; }
  const byId = new Map(results.map((row: ThinkGraphNodeResult) => [row.nodeId, row]));
  const expectedNodeIds = graph.nodes.map((row: import('./thinkGraph').ThinkGraphNode) => row.nodeId).sort();
  const observedNodeIds = results.map((row: ThinkGraphNodeResult) => row.nodeId).sort();
  if (results.length !== graph.nodes.length || !unique(observedNodeIds) || expectedNodeIds.some((id, i) => id !== observedNodeIds[i])) issues.push('CHECKER_NODE_RESULT_SET_MISMATCH');
  for (const result of results) {
    const node = nodes.get(result.nodeId);
    if (!node || !ID.test(result.traceRef) || !VERDICTS.includes(result.verdict)
      || !['READY', 'COMPLETED', 'NEEDS_EVIDENCE', 'CONFLICTED', 'REJECTED', 'FAILED', 'CANCELLED', 'SKIPPED'].includes(result.status)
      || !Array.isArray(result.outputRefs) || (result.status === 'SKIPPED' && !['BRANCH_NOT_SELECTED', 'DEPENDENCY_BLOCKED', 'CANCELLED'].includes(String(result.skipReason)))) {
      issues.push(`CHECKER_NODE_RESULT_INVALID:${result.nodeId}`); continue;
    }
    const allowed: readonly string[] = node.kind === 'NMIND' ? node.nmind?.outputs.map((row: import('./thinkGraph').NmindStructureRef) => row.structureType) ?? []
      : node.kind === 'MERGE' ? node.merge?.outputStructureTypes ?? [] : node.kind === 'OUTPUT' ? node.outputTypes ?? [] : [];
    if (result.outputRefs.some((ref: NmindStructureRef) => !ref || ref.role !== 'OUTPUT' || !allowed.includes(ref.structureType) || !ID.test(ref.ref) || !ref.version?.trim())) issues.push(`CHECKER_RESULT_OUTPUT_INVALID:${result.nodeId}`);
    if (!unique(result.outputRefs.filter((ref: NmindStructureRef) => ref && typeof ref.ref === 'string').map((ref: NmindStructureRef) => ref.ref))) issues.push(`CHECKER_RESULT_OUTPUT_DUPLICATE:${result.nodeId}`);
    if (result.status !== 'COMPLETED' && result.outputRefs.length > 0) issues.push(`CHECKER_NONCOMPLETED_NODE_PUBLISHED_OUTPUT:${result.nodeId}`);
    const preds = incoming.get(result.nodeId) ?? [];
    if (result.status === 'COMPLETED') {
      for (const edge of preds) {
        const prior = byId.get(edge.fromNodeId);
        if (!prior) { issues.push(`CHECKER_COMPLETED_NODE_HAS_MISSING_DEPENDENCY:${result.nodeId}`); continue; }
        if (edge.kind === 'BRANCH_TRUE' || edge.kind === 'BRANCH_FALSE') {
          const selected = edge.kind === 'BRANCH_TRUE' ? prior.verdict === 'TRUE' : prior.verdict === 'FALSE';
          if (prior.status !== 'COMPLETED' || !selected) issues.push(`CHECKER_COMPLETED_NODE_ON_UNSELECTED_BRANCH:${result.nodeId}`);
        } else if (prior.status !== 'COMPLETED') issues.push(`CHECKER_COMPLETED_NODE_WITH_INCOMPLETE_DEPENDENCY:${result.nodeId}`);
      }
    }
    if (node.kind === 'BRANCH' && result.status === 'COMPLETED' && !['TRUE', 'FALSE'].includes(result.verdict)) issues.push(`CHECKER_BRANCH_RESULT_NOT_DECISIVE:${node.nodeId}`);
    if (node.kind === 'OUTPUT' && result.status === 'COMPLETED') {
      const parentResults = (incoming.get(node.nodeId) ?? []).map(edge => byId.get(edge.fromNodeId)).filter((row): row is ThinkGraphNodeResult => !!row);
      const effectiveParents = parentResults.filter(row => !(row.status === 'SKIPPED' && row.skipReason === 'BRANCH_NOT_SELECTED'));
      const produced = parentResults.flatMap(row => row.outputRefs);
      const expectedVerdict = effectiveParents.length ? strictAnd(effectiveParents.map(row => row.verdict)) : 'UNKNOWN';
      if (!result.outputRefs.length || result.outputRefs.some((ref: NmindStructureRef) => !produced.some((source: NmindStructureRef) => source.ref === ref.ref && source.structureType === ref.structureType && source.version === ref.version))) {
        issues.push(`CHECKER_OUTPUT_RESULT_NOT_BOUND_TO_UPSTREAM:${node.nodeId}`);
      }
      if (result.verdict !== expectedVerdict) issues.push(`CHECKER_OUTPUT_VERDICT_NOT_BOUND_TO_UPSTREAM:${node.nodeId}`);
    }
    if (node.kind === 'NMIND' && result.status === 'COMPLETED' && node.nmind) {
      const dimensionVerdicts = node.nmind.metaLogic.dimensions.map((dimension: import('./metaLogic').MetaLogicDimension) => evidenceJoin(
        node.nmind!.obligations.filter((obligation: import('./metaLogic').MetaLogicObligation) => obligation.dimension === dimension).map((obligation: import('./metaLogic').MetaLogicObligation) => obligation.verdict)));
      const metaVerdict = strictAnd([...dimensionVerdicts, node.nmind.metaLogic.constraintVerdicts.pId,
        node.nmind.metaLogic.constraintVerdicts.pExec, node.nmind.metaLogic.constraintVerdicts.pTask]);
      if (result.verdict !== metaVerdict || metaVerdict !== 'TRUE') issues.push(`CHECKER_NMIND_RESULT_META_LOGIC_MISMATCH:${node.nodeId}`);
    }
    if (node.kind === 'ITERATION') {
      const count = result.iterationCount ?? 0;
      if (!Number.isSafeInteger(count) || count < 0 || count > (node.iteration?.maxIterations ?? 0)) issues.push(`CHECKER_ITERATION_RESULT_OUT_OF_RANGE:${node.nodeId}`);
    } else if (result.iterationCount !== undefined && result.iterationCount !== 0) issues.push(`CHECKER_ITERATION_COUNT_ON_NON_ITERATION:${node.nodeId}`);
  }

  // A skipped branch must correspond to a branch node whose opposite edge was selected.
  for (const result of results.filter((row: ThinkGraphNodeResult) => row.status === 'SKIPPED' && row.skipReason === 'BRANCH_NOT_SELECTED')) {
    const branchParents = (incoming.get(result.nodeId) ?? []).filter(edge => edge.kind === 'BRANCH_TRUE' || edge.kind === 'BRANCH_FALSE');
    if (!branchParents.some(edge => {
      const branchResult = byId.get(edge.fromNodeId);
      return !!branchResult && branchResult.status === 'COMPLETED'
        && ((edge.kind === 'BRANCH_TRUE' && branchResult.verdict === 'FALSE') || (edge.kind === 'BRANCH_FALSE' && branchResult.verdict === 'TRUE'));
    })) issues.push(`CHECKER_SKIPPED_BRANCH_WITHOUT_OPPOSITE_DECISION:${result.nodeId}`);
  }

  // Re-derive merge outcomes from declared inputs; no planner-produced merge verdict is trusted.
  for (const node of graph.nodes.filter((row: import('./thinkGraph').ThinkGraphNode) => row.kind === 'MERGE')) {
    const rows = (node.merge?.expectedInputNodeIds ?? []).map((id: string) => byId.get(id));
    if (rows.some((row: ThinkGraphNodeResult | undefined) => !row)) { issues.push(`CHECKER_MERGE_RESULT_INPUT_MISSING:${node.nodeId}`); continue; }
    const effective = (rows as ThinkGraphNodeResult[]).filter(row => !(row.status === 'SKIPPED' && row.skipReason === 'BRANCH_NOT_SELECTED'));
    const derived = node.merge!.policy === 'EVIDENCE_JOIN' ? evidenceJoin(effective.map(row => row.verdict))
      : effective.length ? strictAnd(effective.map(row => row.verdict)) : 'UNKNOWN';
    const mergeResult = byId.get(node.nodeId);
    if (!mergeResult || mergeResult.verdict !== derived) issues.push(`CHECKER_MERGE_VERDICT_MISMATCH:${node.nodeId}`);
  }
}

function checkThinkGraphEvidenceBundleUnchecked(input: CheckThinkGraphEvidenceInput): ThinkGraphIndependentCheckReport {
  const issues: string[] = [];
  if (!input || !input.bundle || !input.graph || !input.snapshot || !input.goalContract || !input.eventTask || !input.transitionSpecification
    || !Array.isArray(input.bundle.nodeResults) || !Array.isArray(input.bundle.invalidationCauses)
    || !Array.isArray(input.bundle.evaluatorVersions) || !Array.isArray(input.bundle.inputVersions)
    || !Array.isArray(input.bundle.scopeBindings) || !Array.isArray(input.bundle.obligations)
    || !Array.isArray(input.bundle.branchDecisions) || !Array.isArray(input.bundle.iterationCounts)
    || !Array.isArray(input.bundle.traceRefs) || !Array.isArray(input.bundle.outputBindings)
    || !input.bundle.budgetUsage || !input.bundle.contractBinding || typeof input.bundle.bundleFingerprint !== 'string'
    || typeof input.bundle.bundleId !== 'string'
    || !input.graph.budget || !Array.isArray(input.graph.nodes) || !Array.isArray(input.graph.edges)) {
    return report(['CHECKER_INPUT_MISSING'], 'UNKNOWN', 'UNKNOWN', '', []);
  }
  const { bundle } = input;
  const snapshotReport = validateCanonicalStructureSnapshot(input.snapshot);
  if (!snapshotReport.valid) issues.push(...snapshotReport.issues.map(code => `CHECKER_SNAPSHOT:${code}`));
  checkGraphIndependently(input.graph, input.snapshot, bundle.nodeResults, issues);

  const goal = validateGoalContract(input.goalContract);
  if (goal.verdict !== 'TRUE' || !goal.canMarkValidated || input.goalContract.status !== 'validated') issues.push('CHECKER_GOAL_CONTRACT_INVALID');
  const task = validateEventTask(input.eventTask, { goalContract: input.goalContract });
  if (!task.valid) issues.push(...task.issues.map(row => `CHECKER_EVENT_TASK:${row.code}`));
  const transition = validateTransitionSpecification(input.transitionSpecification, { goalContract: input.goalContract, eventTask: input.eventTask });
  if (!transition.valid || transition.executionReadiness !== 'CANDIDATE_ONLY' || input.transitionSpecification.readiness.executable !== false) issues.push('CHECKER_TRANSITION_INVALID_OR_NOT_CANDIDATE_ONLY');

  const expectedContractBinding = {
    goalId: input.goalContract.goalId, goalVersion: input.goalContract.goalVersion, goalFingerprint: fingerprintLcseJson(input.goalContract),
    eventId: input.eventTask.eventId, eventVersion: input.eventTask.eventVersion, eventFingerprint: fingerprintLcseJson(input.eventTask),
    transitionId: input.transitionSpecification.transitionId, transitionVersion: input.transitionSpecification.transitionVersion,
    transitionFingerprint: fingerprintLcseJson(input.transitionSpecification),
  };
  if (fingerprintLcseJson(bundle.contractBinding) !== fingerprintLcseJson(expectedContractBinding)) issues.push('CHECKER_CONTRACT_BINDING_DRIFT');
  if (bundle.schemaVersion !== 1 || bundle.graphId !== input.graph.graphId || bundle.graphVersion !== input.graph.graphVersion
    || bundle.graphFingerprint !== fingerprintLcseJson(input.graph)) issues.push('CHECKER_GRAPH_FINGERPRINT_DRIFT');
  if (bundle.scopeId !== input.graph.scopeId || bundle.scopeVersion !== input.graph.scopeVersion) issues.push('CHECKER_GRAPH_SCOPE_BINDING_DRIFT');
  if (bundle.snapshotId !== input.snapshot.snapshotId || bundle.snapshotWorldVersion !== input.snapshot.worldVersion
    || bundle.snapshotFingerprint !== fingerprintLcseJson(input.snapshot)) issues.push('CHECKER_SNAPSHOT_FINGERPRINT_DRIFT');

  const expectedEvaluators = input.graph.nodes.filter(row => row.kind === 'NMIND').map(row => ({
    nodeId: row.nodeId, evaluatorRef: row.nmind!.evaluatorRef, evaluatorVersion: row.nmind!.evaluatorVersion,
  }));
  if (fingerprintLcseJson(bundle.evaluatorVersions) !== fingerprintLcseJson(expectedEvaluators)) issues.push('CHECKER_EVALUATOR_VERSION_BINDING_DRIFT');
  const expectedInputs = input.graph.nodes.filter((row: import('./thinkGraph').ThinkGraphNode) => row.kind === 'NMIND').flatMap(row => row.nmind!.inputs.map((ref: import('./thinkGraph').NmindStructureRef) => ({
    nodeId: row.nodeId, structureRef: ref.ref, structureType: ref.structureType, declaredVersion: ref.version,
    snapshotVersionToken: versionToken(input.snapshot, ref.ref) ?? 'UNRESOLVED',
  })));
  if (fingerprintLcseJson(bundle.inputVersions) !== fingerprintLcseJson(expectedInputs)) issues.push('CHECKER_INPUT_VERSION_BINDING_DRIFT');
  const expectedScopes = input.graph.nodes.filter(row => row.kind === 'NMIND').map(row => ({
    nodeId: row.nodeId, computationId: row.nmind!.computationScope.computationId,
    computationVersion: row.nmind!.computationScope.computationVersion, scopeId: row.nmind!.computationScope.semanticScope.scopeId,
    scopeVersion: row.nmind!.computationScope.semanticScope.version, scopeFingerprint: fingerprintLcseJson(row.nmind!.computationScope),
  }));
  if (fingerprintLcseJson(bundle.scopeBindings) !== fingerprintLcseJson(expectedScopes)) issues.push('CHECKER_SCOPE_BINDING_DRIFT');
  const expectedObligations = input.graph.nodes.filter((row: import('./thinkGraph').ThinkGraphNode) => row.kind === 'NMIND').flatMap(row => row.nmind!.obligations.map((ob: import('./metaLogic').MetaLogicObligation) => ({
    nodeId: row.nodeId, obligationId: ob.obligationId, dimension: ob.dimension, verdict: ob.verdict, evidenceRefs: [...ob.evidenceRefs].sort(),
  })));
  if (fingerprintLcseJson(bundle.obligations) !== fingerprintLcseJson(expectedObligations)) issues.push('CHECKER_OBLIGATION_BINDING_DRIFT');

  const expectedBranches = input.graph.nodes.filter((row: import('./thinkGraph').ThinkGraphNode) => row.kind === 'BRANCH').map(node => {
    const result = bundle.nodeResults.find(row => row.nodeId === node.nodeId);
    return { nodeId: node.nodeId, predicateRef: node.branch!.predicateRef, verdict: result?.verdict ?? 'UNKNOWN',
      selectedEdgeId: result?.status === 'COMPLETED' && result.verdict === 'TRUE' ? node.branch!.trueEdgeId
        : result?.status === 'COMPLETED' && result.verdict === 'FALSE' ? node.branch!.falseEdgeId : null,
      evidenceRefs: [...node.branch!.evidenceRefs].sort() };
  });
  if (fingerprintLcseJson(bundle.branchDecisions) !== fingerprintLcseJson(expectedBranches)) issues.push('CHECKER_BRANCH_DECISION_DRIFT');
  const outputNodeIds = new Set(input.graph.nodes.filter((node: import('./thinkGraph').ThinkGraphNode) => node.kind === 'OUTPUT').map(node => node.nodeId));
  const expectedOutputs = bundle.nodeResults.filter((row: ThinkGraphNodeResult) => outputNodeIds.has(row.nodeId)).flatMap((row: ThinkGraphNodeResult) => row.outputRefs.map((ref: import('./thinkGraph').NmindStructureRef) => ({ nodeId: row.nodeId, ref: ref.ref, structureType: ref.structureType, version: ref.version })))
    .sort((a, b) => `${a.nodeId}:${a.ref}`.localeCompare(`${b.nodeId}:${b.ref}`));
  if (fingerprintLcseJson(bundle.outputBindings) !== fingerprintLcseJson(expectedOutputs)) issues.push('CHECKER_OUTPUT_BINDING_DRIFT');
  const expectedTraces = [...new Set(bundle.nodeResults.map((row: ThinkGraphNodeResult) => row.traceRef))].sort();
  if (fingerprintLcseJson(bundle.traceRefs) !== fingerprintLcseJson(expectedTraces)) issues.push('CHECKER_TRACE_REFERENCE_DRIFT');
  const expectedIterations = input.graph.nodes.filter((row: import('./thinkGraph').ThinkGraphNode) => row.kind === 'ITERATION').map(node => ({ nodeId: node.nodeId,
    iterationCount: bundle.nodeResults.find(row => row.nodeId === node.nodeId)?.iterationCount ?? 0, maximum: node.iteration!.maxIterations }));
  if (fingerprintLcseJson(bundle.iterationCounts) !== fingerprintLcseJson(expectedIterations)) issues.push('CHECKER_ITERATION_TRACE_DRIFT');
  if (!bundle.budgetUsage || !Number.isSafeInteger(bundle.budgetUsage.nodeEvaluations) || bundle.budgetUsage.nodeEvaluations < 0
    || bundle.budgetUsage.nodeEvaluations > input.graph.budget.maxNodeEvaluations
    || !Number.isFinite(bundle.budgetUsage.durationMs) || bundle.budgetUsage.durationMs < 0
    || bundle.budgetUsage.durationMs > input.graph.budget.maxDurationMs
    || !Number.isSafeInteger(bundle.budgetUsage.iterations)
    || bundle.budgetUsage.iterations !== expectedIterations.reduce((sum, row) => sum + row.iterationCount, 0)
    || bundle.budgetUsage.iterations > input.graph.budget.maxIterations) issues.push('CHECKER_BUDGET_USAGE_INVALID');

  const resultVerdict = finalOutputVerdict(input.graph, new Map(bundle.nodeResults.map((row: ThinkGraphNodeResult) => [row.nodeId, row])));
  const validityVerdict: GoalVerdict = bundle.invalidationCauses.length ? 'UNKNOWN' : resultVerdict;
  if (bundle.resultVerdict !== resultVerdict || bundle.validityVerdict !== validityVerdict) issues.push('CHECKER_COMPUTATION_VERDICT_DRIFT');
  const { bundleId: _bundleId, bundleFingerprint, ...core } = bundle;
  const recomputed = fingerprintLcseJson(core);
  if (bundle.fingerprintAlgorithm !== 'FNV1A32_NON_CRYPTOGRAPHIC' || recomputed !== bundleFingerprint) issues.push('CHECKER_BUNDLE_FINGERPRINT_INVALID');
  if (bundle.bundleId !== `computation:${input.graph.graphId}:v${input.graph.graphVersion}:${bundleFingerprint.slice(-8)}`) issues.push('CHECKER_BUNDLE_ID_INVALID');
  if (bundle.globalCompleteness !== false) issues.push('CHECKER_GLOBAL_COMPLETENESS_OVERCLAIM');
  const allowedInvalidations = ['TARGET_VERSION_CHANGED', 'RULE_VERSION_CHANGED', 'EVIDENCE_VERSION_CHANGED', 'SCOPE_CHANGED', 'WORLD_TIME_ADVANCED', 'TOPOLOGY_CHANGED', 'EVALUATOR_VERSION_CHANGED', 'INPUT_VERSION_CHANGED', 'EXPLICIT_INVALIDATION'];
  if (!Array.isArray(bundle.invalidationCauses) || !unique(bundle.invalidationCauses)
    || bundle.invalidationCauses.some(cause => !allowedInvalidations.includes(cause))) issues.push('CHECKER_INVALIDATION_CAUSES_INVALID');

  const verdict: GoalVerdict = issues.length ? 'UNKNOWN' : validityVerdict;
  return report([...new Set(issues)].sort(), verdict, resultVerdict, recomputed,
    input.graph.nodes.map(row => row.nodeId).sort(), bundle.nodeResults.flatMap(row => {
      const node = input.graph.nodes.find(n => n.nodeId === row.nodeId);
      return node?.kind === 'NMIND' ? node.nmind!.obligations.map(ob => ob.obligationId) : [];
    }).sort());

  function report(codes: string[], decision: GoalVerdict, result: GoalVerdict, digest: string, nodeIds: string[], refs: string[] = []): ThinkGraphIndependentCheckReport {
    return {
      checkerRef: 'lcse.think-graph-independent-checker.v1', independentOfPlanner: true,
      valid: codes.length === 0, verdict: decision, resultVerdict: result, issues: codes,
      checkedNodeIds: nodeIds, checkedPredicateRefs: refs, recomputedBundleFingerprint: digest,
      limitations: [
        'This checker independently validates the frozen graph, typed references, dependency semantics, branch/merge outcomes, versions, budgets and result correspondence.',
        'It does not re-run domain evaluator implementations or prove that their source facts are true; those require independently trusted evaluators and authoritative evidence.',
        'FNV1A32 is a deterministic non-cryptographic fingerprint, not a signature, tamper-proof seal or authorization token.',
      ],
    };
  }
}


/** Fail-closed public boundary: malformed runtime payloads produce an invalid report, never an uncaught exception. */
export function checkThinkGraphEvidenceBundle(input: CheckThinkGraphEvidenceInput): ThinkGraphIndependentCheckReport {
  try {
    return checkThinkGraphEvidenceBundleUnchecked(input);
  } catch {
    return {
      checkerRef: 'lcse.think-graph-independent-checker.v1', independentOfPlanner: true,
      valid: false, verdict: 'UNKNOWN', resultVerdict: 'UNKNOWN', issues: ['CHECKER_MALFORMED_INPUT_OR_INTERNAL_VALIDATION_FAILURE'],
      checkedNodeIds: [], checkedPredicateRefs: [], recomputedBundleFingerprint: '',
      limitations: ['Fail-closed fallback: malformed input or an unexpected validator failure prevented independent checking.',
        'No domain evaluator was executed and no authorization was produced.'],
    };
  }
}
