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

/** Minimal structural projection of the persisted PRE-10 progress; no store access. */
export interface SalaryBindingProgressV1 {
  status: string;
  currentRound: number;
  maximumRounds: number;
  rounds: Array<{ roundNumber: number; result?: {
    outcome: 'passed' | 'failed';
    threshold: { finalOutcome: true; roundOutcome: 'passed' | 'failed'; compositeScore: number };
    requestFingerprint: string;
    professionFit: { jobs: Array<{ jobOpeningId: string }> };
  } }>;
  decisions?: Array<{ roundNumber: number; decision: string; resultRequestFingerprint: string; requestFingerprint?: string }>;
}

export interface InterviewSalaryQuoteBoundV1 extends InterviewSalaryQuoteV1 {
  jobOpeningId: string;
  resultRequestFingerprint: string;
}

export interface InterviewSalaryAcceptanceV1 {
  schemaVersion: 1;
  policyVersion: 'pre10-salary-acceptance-v1';
  requestId: string;
  requestFingerprint: string;
  sourceFingerprint: string;
  acceptedByCharacterId: string;
  acceptedAtWorldHours: number;
  roundNumber: number;
  resultRequestFingerprint: string;
  decisionRequestFingerprint: string;
  quotes: InterviewSalaryQuoteBoundV1[];
}

export interface CreatePlayerInterviewSalaryAcceptanceInputV1 {
  requestId: string;
  sourceFingerprint: string;
  acceptedByCharacterId: string;
  acceptedAtWorldHours: number;
  progress: SalaryBindingProgressV1;
  selectedJobOpeningIds: readonly string[];
  openings: readonly { id: string; annualSalary: number }[];
}

function acceptanceFingerprint(value: unknown): string {
  const source = JSON.stringify(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) {
    hash = Math.imul(hash ^ source.charCodeAt(index), 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Build an immutable applicant acceptance for the finished interview. It binds
 * every selected job to the live public opening and exact final-round evidence.
 * It neither writes game state nor authorizes a hire.
 */
export function createPlayerInterviewSalaryAcceptanceV1(
  input: CreatePlayerInterviewSalaryAcceptanceInputV1,
): InterviewSalaryAcceptanceV1 {
  if (!input || !/^[a-zA-Z0-9:._-]{3,120}$/.test(input.requestId || '')
    || typeof input.sourceFingerprint !== 'string' || !input.sourceFingerprint.trim()
    || typeof input.acceptedByCharacterId !== 'string' || !input.acceptedByCharacterId.trim()
    || !Number.isFinite(input.acceptedAtWorldHours) || input.acceptedAtWorldHours < 0) {
    throw new Error('PLAYER_INTERVIEW_SALARY_ACCEPTANCE_INPUT_INVALID');
  }
  const progress = input.progress;
  if (!progress || progress.status !== 'passed' || progress.maximumRounds !== 7
    || !Number.isInteger(progress.currentRound) || progress.currentRound < 1 || progress.currentRound > 7
    || progress.rounds.length !== progress.currentRound) {
    throw new Error('PLAYER_INTERVIEW_SALARY_ACCEPTANCE_FINISH_REQUIRED');
  }
  const receipts = progress.rounds.filter(row => row.roundNumber === progress.currentRound);
  const decisions = (progress.decisions || []).filter(row => row.roundNumber === progress.currentRound);
  const result = receipts[0]?.result;
  if (receipts.length !== 1 || decisions.length !== 1 || decisions[0].decision !== 'finish-now'
    || !result?.requestFingerprint || !decisions[0].requestFingerprint
    || decisions[0].resultRequestFingerprint !== result.requestFingerprint) {
    throw new Error('PLAYER_INTERVIEW_SALARY_ACCEPTANCE_FINISH_REQUIRED');
  }
  if (result.outcome !== 'passed' || result.threshold?.finalOutcome !== true
    || result.threshold.roundOutcome !== 'passed') {
    throw new Error('PLAYER_INTERVIEW_SALARY_ACCEPTANCE_FINISH_REQUIRED');
  }

  const selectedIds = [...input.selectedJobOpeningIds];
  const openings = [...input.openings];
  if (selectedIds.length < 1 || selectedIds.some(id => typeof id !== 'string' || !id.trim())
    || new Set(selectedIds).size !== selectedIds.length
    || openings.length !== selectedIds.length
    || openings.some(row => !row || typeof row.id !== 'string' || !row.id.trim())
    || new Set(openings.map(row => row.id)).size !== openings.length
    || selectedIds.slice().sort().join('|') !== openings.map(row => row.id).sort().join('|')) {
    throw new Error('PLAYER_INTERVIEW_SALARY_ACCEPTANCE_JOB_SET_MISMATCH');
  }

  const quotes = openings.slice().sort((a, b) => a.id.localeCompare(b.id)).map(opening => ({
    ...bindPlayerInterviewSalaryQuoteV1({
      progress,
      selectedJobOpeningIds: selectedIds,
      opening,
    }),
  }));
  const roundNumber = receipts[0].roundNumber;
  const resultRequestFingerprint = result.requestFingerprint;
  const decisionRequestFingerprint = decisions[0].requestFingerprint;
  const fingerprintInput = {
    policyVersion: 'pre10-salary-acceptance-v1',
    requestId: input.requestId,
    sourceFingerprint: input.sourceFingerprint,
    acceptedByCharacterId: input.acceptedByCharacterId,
    acceptedAtWorldHours: input.acceptedAtWorldHours,
    roundNumber,
    resultRequestFingerprint,
    decisionRequestFingerprint,
    quotes,
  };
  return {
    schemaVersion: 1,
    policyVersion: 'pre10-salary-acceptance-v1',
    requestId: input.requestId,
    requestFingerprint: acceptanceFingerprint(fingerprintInput),
    sourceFingerprint: input.sourceFingerprint,
    acceptedByCharacterId: input.acceptedByCharacterId,
    acceptedAtWorldHours: input.acceptedAtWorldHours,
    roundNumber,
    resultRequestFingerprint,
    decisionRequestFingerprint,
    quotes,
  };
}

/**
 * Bind a quote to the explicitly finished round and the selected job.
 * Caller must resolve the opening from the authoritative faction and application;
 * this function does not authorize a contract or persist the quote.
 */
export function bindPlayerInterviewSalaryQuoteV1(input: {
  progress: SalaryBindingProgressV1;
  selectedJobOpeningIds: readonly string[];
  opening: { id: string; annualSalary: number };
}): InterviewSalaryQuoteV1 & { jobOpeningId: string; resultRequestFingerprint: string } {
  const { progress, opening, selectedJobOpeningIds } = input;
  if (!progress || progress.status !== 'passed' || progress.maximumRounds !== 7
    || !Number.isInteger(progress.currentRound) || progress.currentRound < 1 || progress.currentRound > 7
    || progress.rounds.length !== progress.currentRound) {
    throw new Error('PLAYER_INTERVIEW_SALARY_FINISH_REQUIRED');
  }
  const receipts = progress.rounds.filter(row => row.roundNumber === progress.currentRound);
  const decisions = (progress.decisions || []).filter(row => row.roundNumber === progress.currentRound);
  const result = receipts[0]?.result;
  if (receipts.length !== 1 || decisions.length !== 1 || decisions[0].decision !== 'finish-now'
    || !result?.requestFingerprint || decisions[0].resultRequestFingerprint !== result.requestFingerprint) {
    throw new Error('PLAYER_INTERVIEW_SALARY_FINISH_REQUIRED');
  }
  if (!opening?.id || selectedJobOpeningIds.filter(id => id === opening.id).length !== 1
    || result.professionFit?.jobs.filter(job => job.jobOpeningId === opening.id).length !== 1) {
    throw new Error('PLAYER_INTERVIEW_SALARY_JOB_MISMATCH');
  }
  // The round number comes from the receipt, not a caller-supplied score.
  return { ...quotePlayerInterviewSalaryV1(opening.annualSalary, { ...result, roundNumber: receipts[0].roundNumber }),
    jobOpeningId: opening.id, resultRequestFingerprint: result.requestFingerprint };
}
