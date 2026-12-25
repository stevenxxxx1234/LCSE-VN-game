/**
 * PRE-10 V464: pure salary quotation policy. No contract, payroll or world mutation.
 * The caller supplies the authoritative job's annual salary; this policy never
 * invents a job or pays money. Bounds are relative to that salary.
 */
export interface InterviewSalaryEvidenceV1 {
  roundNumber: number;
  outcome: 'passed' | 'failed';
  threshold: { finalOutcome: true; roundOutcome: 'passed' | 'failed'; compositeScore: number };
}

export interface InterviewSalaryQuoteV1 {
  policyVersion: 'pre10-salary-quote-v1';
  baseAnnualSalary: number;
  minimumAnnualSalary: number;
  maximumAnnualSalary: number;
  quotedAnnualSalary: number;
  score: number;
  roundNumber: number;
}

/**
 * V1 design: the job's existing annual salary is the midpoint of a +/-20%
 * negotiable band. The completed round's composite score (0..100) selects a
 * point in that band. Integer currency units; no quote for a failed round.
 * Bounds saturate at the safe integer limit rather than overflowing.
 */
export function quotePlayerInterviewSalaryV1(
  baseAnnualSalary: number, evidence: InterviewSalaryEvidenceV1,
): InterviewSalaryQuoteV1 {
  if (!Number.isSafeInteger(baseAnnualSalary) || baseAnnualSalary < 0) {
    throw new Error('PLAYER_INTERVIEW_SALARY_BASE_INVALID');
  }
  if (!evidence || !Number.isInteger(evidence.roundNumber) || evidence.roundNumber < 1 || evidence.roundNumber > 7
    || evidence.outcome !== 'passed' || evidence.threshold?.finalOutcome !== true
    || evidence.threshold.roundOutcome !== 'passed') {
    throw new Error('PLAYER_INTERVIEW_SALARY_REQUIRES_PASSED_ROUND');
  }
  const score = evidence.threshold.compositeScore;
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    throw new Error('PLAYER_INTERVIEW_SALARY_SCORE_INVALID');
  }
  // BigInt keeps the bounds exact even near Number.MAX_SAFE_INTEGER.
  const base = BigInt(baseAnnualSalary);
  const min = base * 80n / 100n;
  const max = base * 120n / 100n;
  const safeMax = BigInt(Number.MAX_SAFE_INTEGER);
  const minimumAnnualSalary = Number(min);
  const maximumAnnualSalary = Number(max > safeMax ? safeMax : max);
  const quotedAnnualSalary = Math.min(maximumAnnualSalary, Math.max(minimumAnnualSalary,
    minimumAnnualSalary + Math.round((maximumAnnualSalary - minimumAnnualSalary) * (score / 100))));
  return { policyVersion: 'pre10-salary-quote-v1', baseAnnualSalary, minimumAnnualSalary,
    maximumAnnualSalary, quotedAnnualSalary, score, roundNumber: evidence.roundNumber };
}
