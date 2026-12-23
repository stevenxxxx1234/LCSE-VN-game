import type { GoalContract, GoalVerdict } from '../goalContract';
import type { LcseExecutionReceipt, LcseReadbackReport } from '../lcseRuntime';

export interface ReadbackValidation {
  valid: boolean;
  verdict: GoalVerdict;
  blockers: string[];
}

/** Requires every ResultContract expected fact to be independently read after commit. */
export function validateCommittedReadback(
  report: LcseReadbackReport,
  contract: GoalContract,
  receipt: LcseExecutionReceipt,
): ReadbackValidation {
  const blockers: string[] = [];
  if (!report || !receipt || !contract || typeof report.snapshotId !== 'string' || !report.snapshotId.trim()
    || report.operationType !== receipt.operationType || report.goalId !== contract.goalId
    || report.goalVersion !== contract.goalVersion || report.receiptId !== receipt.receiptId
    || report.commandEventId !== receipt.commandEventId || report.transactionId !== receipt.transactionId
    || !Number.isSafeInteger(report.worldVersion) || report.worldVersion < receipt.worldVersionAfter || receipt.status !== 'COMMITTED'
    || !Array.isArray(report.observations)) return { valid: false, verdict: 'UNKNOWN', blockers: ['READBACK_COMMIT_OR_BINDING_MISMATCH'] };
  const byPredicate = new Map<string, typeof report.observations[number][]>();
  for (const observation of report?.observations || []) {
    const list = byPredicate.get(observation.predicateRefId) || [];
    list.push(observation);
    byPredicate.set(observation.predicateRefId, list);
  }
  for (const expected of contract.result.expectedFacts) {
    const rows = byPredicate.get(expected.id) || [];
    const authoritative = rows.filter(row => row.sourceKind === 'AUTHORITATIVE_READBACK');
    if (authoritative.length !== 1) blockers.push(`EXPECTED_FACT_READBACK_CARDINALITY:${expected.id}:${authoritative.length}`);
    if (authoritative.some(row => row.verdict !== 'TRUE')) blockers.push(`EXPECTED_FACT_NOT_TRUE:${expected.id}`);
  }
  const verdicts = [...byPredicate.values()].flat().map(row => row.verdict);
  const verdict: GoalVerdict = verdicts.includes('CONFLICT') ? 'CONFLICT'
    : blockers.length ? (verdicts.includes('UNKNOWN') ? 'UNKNOWN' : 'FALSE')
    : verdicts.includes('UNKNOWN') ? 'UNKNOWN'
    : verdicts.includes('FALSE') ? 'FALSE' : 'TRUE';
  return { valid: blockers.length === 0 && verdict === 'TRUE', verdict, blockers };
}
