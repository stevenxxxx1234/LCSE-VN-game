import type { GoalVerdict } from '../goalContract';
import { validateRuleProtocol, type LcseRuleEvaluation, type RuleProtocol } from '../lcseRuntime';

export interface LcseRuleObservationInput {
  ruleId: string;
  predicateRefId: string;
  layer: 0 | 1 | 2 | 3 | 4 | 5;
  ruleRef: string;
  description: string;
  expectedVerdict: 'TRUE' | 'FALSE';
  observedVerdict: GoalVerdict;
  evidenceRefs: readonly string[];
}

export interface BuildRuleProtocolInput {
  protocolId: string;
  protocolVersion: string;
  goalId: string;
  goalVersion: number;
  eventId: string;
  transitionId: string;
  snapshotId: string;
  rules: readonly LcseRuleObservationInput[];
}

/**
 * Builds a deterministic, version-bound RuleProtocol from already evaluated
 * domain rules. Priority layer 0 is strongest; adapters must not lower an
 * existing rule's layer to make a conflicting lower-priority rule win.
 */
export function buildRuleProtocol(input: BuildRuleProtocolInput): RuleProtocol {
  const seen = new Map<string, number>();
  const rules: LcseRuleEvaluation[] = input.rules.map(row => {
    const prior = seen.get(row.ruleId);
    if (prior !== undefined) throw new Error(`LCSE_DUPLICATE_RULE_ID:${row.ruleId}`);
    seen.set(row.ruleId, row.layer);
    return { ...row, evidenceRefs: [...new Set(row.evidenceRefs)].sort(), deterministic: true };
  });
  const conflicts = rules.filter(row => row.observedVerdict === 'CONFLICT').map(row => row.ruleId).sort();
  const unresolved = rules.filter(row => row.observedVerdict === 'UNKNOWN' || row.observedVerdict !== row.expectedVerdict).map(row => row.ruleId).sort();
  const verdict: GoalVerdict = conflicts.length ? 'CONFLICT'
    : rules.some(row => row.observedVerdict === 'UNKNOWN') ? 'UNKNOWN'
    : unresolved.length ? 'FALSE' : 'TRUE';
  const protocol: RuleProtocol = {
    schemaVersion: 1,
    protocolId: input.protocolId,
    protocolVersion: input.protocolVersion,
    goalId: input.goalId,
    goalVersion: input.goalVersion,
    eventId: input.eventId,
    transitionId: input.transitionId,
    snapshotId: input.snapshotId,
    rules,
    overallVerdict: verdict,
    unresolvedRuleIds: unresolved,
    conflictRuleIds: conflicts,
  };
  const report = validateRuleProtocol(protocol);
  if (!report.valid) throw new Error(`LCSE_RULE_PROTOCOL_INVALID:${report.issues.join(',')}`);
  return protocol;
}
