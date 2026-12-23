import type { GoalVerdict } from '../goalContract';
import { validateEvidenceGraph, type EvidenceGraph, type LcseEvidenceNode, type RuleProtocol } from '../lcseRuntime';

export interface BuildEvidenceGraphInput {
  graphId: string;
  goalId: string;
  goalVersion: number;
  eventId: string;
  snapshotId: string;
  nodes: readonly LcseEvidenceNode[];
}

/**
 * An evidence node resolves a predicate only when its trusted source class and
 * provenance are explicit. AI/NPC/player assertions may be retained as context
 * but cannot close a predicate.
 */
export function buildEvidenceGraph(input: BuildEvidenceGraphInput, protocol: RuleProtocol): EvidenceGraph {
  const nodes = input.nodes.map(row => ({ ...row }));
  const edges = nodes.map(row => ({ evidenceId: row.evidenceId, predicateRefId: row.predicateRefId }));
  const unresolved = new Set<string>();
  const falseChecks = new Set<string>();
  const conflicting = new Set<string>();
  for (const rule of protocol.rules) {
    const trusted = nodes.filter(row => row.predicateRefId === rule.predicateRefId && row.resolvesPredicate
      && (row.trust === 'AUTHORITATIVE' || row.trust === 'DETERMINISTIC_DERIVED'));
    const values = new Set(trusted.map(row => row.verdict).filter(v => v !== 'UNKNOWN'));
    if (values.has('CONFLICT') || (values.has('TRUE') && values.has('FALSE'))) conflicting.add(rule.predicateRefId);
    else if (values.size === 0) unresolved.add(rule.predicateRefId);
    else if (![...values].every(v => v === rule.expectedVerdict)) falseChecks.add(rule.predicateRefId);
  }
  const verdict: GoalVerdict = conflicting.size ? 'CONFLICT' : unresolved.size ? 'UNKNOWN' : falseChecks.size ? 'FALSE' : 'TRUE';
  const graph: EvidenceGraph = {
    schemaVersion: 1,
    graphId: input.graphId,
    goalId: input.goalId,
    goalVersion: input.goalVersion,
    eventId: input.eventId,
    snapshotId: input.snapshotId,
    nodes,
    edges,
    closureVerdict: verdict,
    unresolvedPredicateRefs: [...unresolved, ...falseChecks].sort(),
    conflictingPredicateRefs: [...conflicting].sort(),
  };
  const report = validateEvidenceGraph(graph, protocol);
  if (!report.valid) throw new Error(`LCSE_EVIDENCE_GRAPH_INVALID:${report.issues.join(',')}`);
  return graph;
}
