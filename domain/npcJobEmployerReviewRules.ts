import type { FactionJobApplication, NpcJobApplicationEmployerReview, NpcJobInterviewInvitation } from './v213ModelExtensions';

export const NPC_JOB_EMPLOYER_REVIEW_RULESET_V1 = Object.freeze({
  id: 'npc-job-employer-review-v1',
  version: 1,
  maxReviewsPerWorldTick: 4,
  interviewLeadHours: 24,
} as const);

export interface NpcJobEmployerReviewEvidence {
  application: Pick<FactionJobApplication, 'applicationId' | 'characterId' | 'factionId' | 'jobOpeningId' | 'status'
    | 'submittedAtHours' | 'skillId' | 'skillTier' | 'requiredSkillCategory' | 'requiredSkillSubCategory'
    | 'positionTier' | 'annualSalarySnapshot'>;
  applicant: {
    lifeStatus: string;
    activeEmploymentCount: number;
    entityVersion: number;
    skillId: string;
    skillTier: number;
    skillCategory: string;
    skillSubCategory: string;
    qualificationVerdict: 'TRUE' | 'FALSE' | 'UNKNOWN';
  };
  employer: {
    factionId: string;
    factionTier: number;
    balance: number;
    payrollCommitment: number | null;
  };
  opening: {
    id: string;
    title: string;
    description: string;
    active: boolean;
    openingsRemaining: number;
    positionTier: number;
    minimumSkillTier: number;
    annualSalary: number;
    requiredSkillCategory: string;
    requiredSkillSubCategory: string;
    structurallyValid: boolean;
  };
  worldTimeHours: number;
  worldVersion: number;
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stableJson(record[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function fingerprint(value: unknown): string {
  const source = stableJson(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) hash = Math.imul(hash ^ source.charCodeAt(index), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, '0');
}

function safeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

export function buildNpcJobEmployerReview(evidence: NpcJobEmployerReviewEvidence): {
  review: NpcJobApplicationEmployerReview;
  interviewInvitation?: NpcJobInterviewInvitation;
} {
  const { application, applicant, employer, opening } = evidence;
  if (!application.applicationId?.trim() || !application.characterId?.trim() || !application.factionId?.trim()
    || !application.jobOpeningId?.trim() || application.factionId !== employer.factionId
    || application.jobOpeningId !== opening.id || application.status !== 'pending'
    || !safeInteger(application.submittedAtHours) || !safeInteger(evidence.worldTimeHours)
    || !safeInteger(evidence.worldVersion) || !safeInteger(applicant.entityVersion)
    || !safeInteger(applicant.activeEmploymentCount) || !safeInteger(applicant.skillTier)
    || !safeInteger(application.skillTier) || !safeInteger(application.positionTier)
    || !safeInteger(application.annualSalarySnapshot)
    || !safeInteger(opening.openingsRemaining) || !safeInteger(opening.positionTier)
    || !safeInteger(opening.minimumSkillTier) || !safeInteger(opening.annualSalary)
    || !safeInteger(employer.factionTier) || !safeInteger(employer.balance)
    || (employer.payrollCommitment !== null && !safeInteger(employer.payrollCommitment))) {
    throw new Error('NPC_JOB_EMPLOYER_REVIEW_EVIDENCE_INVALID');
  }

  // Fingerprint only decision-relevant evidence. World time/version are stored
  // separately so an unchanged DEFERRED review is not re-emitted every Tick.
  const snapshot = {
    application: { ...application }, applicant: { ...applicant }, employer: { ...employer }, opening: { ...opening },
  };
  const sourceFingerprint = fingerprint(snapshot);
  let verdict: NpcJobApplicationEmployerReview['verdict'] = 'deferred';
  let reasonCode = 'REVIEW_EVIDENCE_INCOMPLETE';

  if (applicant.lifeStatus === 'deceased') {
    verdict = 'rejected'; reasonCode = 'APPLICANT_NOT_ALIVE';
  } else if (applicant.lifeStatus !== 'alive') {
    verdict = 'deferred'; reasonCode = 'APPLICANT_LIFE_STATUS_UNKNOWN';
  } else if (applicant.activeEmploymentCount > 0) {
    verdict = 'rejected'; reasonCode = 'APPLICANT_ALREADY_EMPLOYED';
  } else if (!opening.structurallyValid) {
    verdict = 'deferred'; reasonCode = 'OPENING_EVIDENCE_INVALID';
  } else if (applicant.qualificationVerdict === 'FALSE') {
    verdict = 'rejected'; reasonCode = 'APPLICANT_SKILL_QUALIFICATION_FAILED';
  } else if (applicant.qualificationVerdict === 'UNKNOWN' || employer.payrollCommitment === null) {
    verdict = 'deferred'; reasonCode = 'REQUIRED_EVIDENCE_UNKNOWN';
  } else if (!opening.active || opening.openingsRemaining <= 0
    || employer.factionTier < opening.positionTier) {
    verdict = 'deferred'; reasonCode = 'OPENING_UNAVAILABLE_OR_EMPLOYER_TIER_INSUFFICIENT';
  } else if (application.skillId !== applicant.skillId
    || application.requiredSkillCategory !== opening.requiredSkillCategory
    || application.requiredSkillSubCategory !== opening.requiredSkillSubCategory
    || application.positionTier !== opening.positionTier
    || application.annualSalarySnapshot !== opening.annualSalary) {
    verdict = 'deferred'; reasonCode = 'APPLICATION_OPENING_SNAPSHOT_STALE';
  } else if (applicant.skillCategory !== opening.requiredSkillCategory
    || applicant.skillSubCategory !== opening.requiredSkillSubCategory
    || applicant.skillTier < opening.minimumSkillTier) {
    verdict = 'rejected'; reasonCode = 'APPLICANT_SKILL_NO_LONGER_MEETS_OPENING';
  } else if (employer.balance < employer.payrollCommitment) {
    verdict = 'deferred'; reasonCode = 'EMPLOYER_PAYROLL_COMMITMENT_UNFUNDED';
  } else {
    verdict = 'invite_interview'; reasonCode = 'ELIGIBLE_FOR_INTERVIEW';
  }

  const review: NpcJobApplicationEmployerReview = {
    schemaVersion: 1,
    reviewId: `npc-job-review:${application.applicationId}:${evidence.worldVersion}:${sourceFingerprint}`,
    verdict,
    reasonCode,
    reviewedAtHours: evidence.worldTimeHours,
    sourceWorldVersion: evidence.worldVersion,
    sourceFingerprint,
    applicantEntityVersion: applicant.entityVersion,
    skillId: applicant.skillId,
    skillTier: applicant.skillTier,
    openingId: opening.id,
    openingsRemaining: opening.openingsRemaining,
    employerPayrollCommitment: employer.payrollCommitment ?? 0,
    employerBalance: employer.balance,
  };

  if (verdict !== 'invite_interview') return { review };
  const scheduledAtHours = evidence.worldTimeHours + NPC_JOB_EMPLOYER_REVIEW_RULESET_V1.interviewLeadHours;
  if (!Number.isSafeInteger(scheduledAtHours)) throw new Error('NPC_JOB_INTERVIEW_SCHEDULE_TIME_INVALID');
  return {
    review,
    interviewInvitation: {
      schemaVersion: 1,
      interviewId: `npc-job-interview:${application.applicationId}:${review.reviewId}`,
      reviewId: review.reviewId,
      invitedAtHours: evidence.worldTimeHours,
      scheduledAtHours,
      status: 'scheduled',
    },
  };
}

export function isValidNpcJobEmployerReview(value: unknown): value is NpcJobApplicationEmployerReview {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as NpcJobApplicationEmployerReview;
  return row.schemaVersion === 1 && typeof row.reviewId === 'string' && !!row.reviewId.trim()
    && ['invite_interview', 'deferred', 'rejected'].includes(row.verdict)
    && typeof row.reasonCode === 'string' && !!row.reasonCode.trim()
    && safeInteger(row.reviewedAtHours) && safeInteger(row.sourceWorldVersion)
    && /^[a-f0-9]{8}$/u.test(row.sourceFingerprint)
    && safeInteger(row.applicantEntityVersion) && typeof row.skillId === 'string' && !!row.skillId.trim()
    && safeInteger(row.skillTier) && typeof row.openingId === 'string' && !!row.openingId.trim()
    && safeInteger(row.openingsRemaining) && safeInteger(row.employerPayrollCommitment) && safeInteger(row.employerBalance);
}

export function isValidNpcJobInterviewInvitation(value: unknown): value is NpcJobInterviewInvitation {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as NpcJobInterviewInvitation;
  return row.schemaVersion === 1 && typeof row.interviewId === 'string' && !!row.interviewId.trim()
    && typeof row.reviewId === 'string' && !!row.reviewId.trim()
    && safeInteger(row.invitedAtHours) && safeInteger(row.scheduledAtHours)
    && row.scheduledAtHours >= row.invitedAtHours && ['scheduled', 'cancelled'].includes(row.status);
}
