import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildNpcJobEmployerReview,
  isValidNpcJobEmployerReview,
  isValidNpcJobInterviewInvitation,
  NPC_JOB_EMPLOYER_REVIEW_RULESET_V1,
} from '../.test-build/domain/npcJobEmployerReviewRules.js';

const evidence = (overrides = {}) => ({
  application: {
    applicationId: 'app-001', characterId: 'npc-001', factionId: 'faction-001', jobOpeningId: 'opening-001',
    status: 'pending', submittedAtHours: 72, skillId: 'skill-001', skillTier: 3,
    requiredSkillCategory: 'life_profession', requiredSkillSubCategory: 'financial_analysis',
    positionTier: 2, annualSalarySnapshot: 12000,
  },
  applicant: {
    lifeStatus: 'alive', activeEmploymentCount: 0, entityVersion: 4, skillId: 'skill-001', skillTier: 3,
    skillCategory: 'life_profession', skillSubCategory: 'financial_analysis', qualificationVerdict: 'TRUE',
  },
  employer: { factionId: 'faction-001', factionTier: 3, balance: 5000, payrollCommitment: 1000 },
  opening: {
    id: 'opening-001', title: '分析岗位', description: '岗位职责', active: true, openingsRemaining: 2,
    positionTier: 2, minimumSkillTier: 2, annualSalary: 12000,
    requiredSkillCategory: 'life_profession', requiredSkillSubCategory: 'financial_analysis', structurallyValid: true,
  },
  worldTimeHours: 100,
  worldVersion: 28,
  ...overrides,
});

assert.equal(NPC_JOB_EMPLOYER_REVIEW_RULESET_V1.maxReviewsPerWorldTick, 4);
assert.equal(NPC_JOB_EMPLOYER_REVIEW_RULESET_V1.interviewLeadHours, 24);
const result = buildNpcJobEmployerReview(evidence());
assert.equal(result.review.verdict, 'invite_interview');
assert.equal(result.review.reasonCode, 'ELIGIBLE_FOR_INTERVIEW');
assert.equal(result.interviewInvitation.scheduledAtHours, 124);
assert.equal(result.interviewInvitation.status, 'scheduled');
assert.equal(isValidNpcJobEmployerReview(result.review), true);
assert.equal(isValidNpcJobInterviewInvitation(result.interviewInvitation), true);
assert.deepEqual(buildNpcJobEmployerReview(evidence()), result, 'frozen evidence yields deterministic review and interview identity');

const noVacancy = buildNpcJobEmployerReview(evidence({ opening: { ...evidence().opening, openingsRemaining: 0 } }));
assert.equal(noVacancy.review.verdict, 'deferred', 'full opening is deferred, not silently accepted');
assert.equal(noVacancy.review.reasonCode, 'OPENING_UNAVAILABLE_OR_EMPLOYER_TIER_INSUFFICIENT');
assert.equal(noVacancy.interviewInvitation, undefined);
assert.equal(noVacancy.review.sourceFingerprint, buildNpcJobEmployerReview(evidence({ worldTimeHours: 101, worldVersion: 29, opening: { ...evidence().opening, openingsRemaining: 0 } })).review.sourceFingerprint, 'time/version changes alone do not force a duplicate deferred review');

const unfunded = buildNpcJobEmployerReview(evidence({ employer: { ...evidence().employer, balance: 0 } }));
assert.equal(unfunded.review.verdict, 'deferred');
assert.equal(unfunded.review.reasonCode, 'EMPLOYER_PAYROLL_COMMITMENT_UNFUNDED');

const staleApplication = buildNpcJobEmployerReview(evidence({ application: { ...evidence().application, annualSalarySnapshot: 10000 } }));
assert.equal(staleApplication.review.verdict, 'deferred');
assert.equal(staleApplication.review.reasonCode, 'APPLICATION_OPENING_SNAPSHOT_STALE');

const lostQualification = buildNpcJobEmployerReview(evidence({ applicant: { ...evidence().applicant, qualificationVerdict: 'FALSE' } }));
assert.equal(lostQualification.review.verdict, 'rejected');
assert.equal(lostQualification.review.reasonCode, 'APPLICANT_SKILL_QUALIFICATION_FAILED');

const unknownQualification = buildNpcJobEmployerReview(evidence({ applicant: { ...evidence().applicant, qualificationVerdict: 'UNKNOWN' } }));
assert.equal(unknownQualification.review.verdict, 'deferred');
assert.equal(unknownQualification.review.reasonCode, 'REQUIRED_EVIDENCE_UNKNOWN');
const invalidOpeningEvidence = buildNpcJobEmployerReview(evidence({
  opening: { ...evidence().opening, structurallyValid: false },
  applicant: { ...evidence().applicant, qualificationVerdict: 'FALSE' },
}));
assert.equal(invalidOpeningEvidence.review.verdict, 'deferred', 'invalid employer opening evidence cannot be used to reject an applicant');
assert.equal(invalidOpeningEvidence.review.reasonCode, 'OPENING_EVIDENCE_INVALID');

const activeEmployee = buildNpcJobEmployerReview(evidence({ applicant: { ...evidence().applicant, activeEmploymentCount: 1 } }));
assert.equal(activeEmployee.review.verdict, 'rejected');
assert.equal(activeEmployee.interviewInvitation, undefined);

assert.throws(() => buildNpcJobEmployerReview(evidence({ application: { ...evidence().application, status: 'accepted' } })));
assert.throws(() => buildNpcJobEmployerReview(evidence({ worldVersion: -1 })));
assert.equal(isValidNpcJobEmployerReview({ ...result.review, sourceFingerprint: 'not-a-hash' }), false);
assert.equal(isValidNpcJobInterviewInvitation({ ...result.interviewInvitation, scheduledAtHours: 99 }), false);

const service = fs.readFileSync('services/npcJobEmployerReviewService.ts', 'utf8');
const handler = fs.readFileSync('services/actionHandler.ts', 'utf8');
const command = fs.readFileSync('domain/gameCommand.ts', 'utf8');
const normalize = fs.readFileSync('domain/factionAcademyRules.ts', 'utf8');
const hire = fs.readFileSync('services/professionalService.ts', 'utf8');
const snapshot = fs.readFileSync('domain/factionSnapshotRules.ts', 'utf8');
assert.match(service, /executeAuthoritativeMutation/);
assert.doesNotMatch(service, /aiService|generateStory|generateText/, 'AI dialogue cannot determine employer review or hiring outcomes');
assert.match(service, /eventId: `event:\$\{prepared\.review\.reviewId\}`/);
assert.match(service, /commandType: 'npc\.job\.review'/);
assert.match(service, /expectedWorldVersion: worldVersion/);
assert.match(service, /NPC_JOB_REVIEW_EVIDENCE_CHANGED_REQUIRES_RETRY/);
assert.match(service, /NPC_JOB_REVIEW_AUTHORITATIVE_READBACK_MISMATCH/);
assert.match(service, /NPC_JOB_REVIEW_POST_COMMAND_READBACK_MISMATCH/);
assert.match(service, /previousReview\.sourceFingerprint === prepared\.review\.sourceFingerprint/, 'unchanged deferred evidence is not repeatedly emitted');
assert.match(service, /status: 'rejected' as const, decidedAtHours: worldTimeHours/, 'hard ineligibility is persisted as an actual rejection');
assert.doesNotMatch(service, /openingsRemaining\s*[-=]/, 'interview invitation does not reserve vacancies');
assert.doesNotMatch(service, /memberCharacterIds\s*:/, 'review does not create faction membership');
assert.doesNotMatch(service, /professions\s*:/, 'review does not create employment');
assert.match(handler, /NPC_JOB_EMPLOYER_REVIEW_RULESET_V1\.maxReviewsPerWorldTick/);
assert.match(handler, /application\.employerReview\.verdict === 'deferred'/, 'deferred applications can be reconsidered when decision evidence changes');
assert.match(handler, /employerReviewsProcessed \+= 1/, 'every attempted review consumes the bounded per-tick budget');
assert.match(handler, /deferredRotation/, 'deferred retries rotate to prevent starvation');
assert.match(handler, /reviewNpcJobApplicationDuringWorldTick/);
assert.match(command, /'npc\.job\.review'/);
assert.match(normalize, /isValidNpcJobEmployerReview/);
assert.match(normalize, /isValidNpcJobInterviewInvitation/);
assert.match(snapshot, /employerReview: undefined, interviewInvitation: undefined/, 'copied world templates cannot inherit stale employer review evidence');
assert.match(hire, /export async function hireCharacterToFaction/);
assert.match(hire, /validateFactionJobOpening/);
assert.match(hire, /calculateOneMonthPayrollCommitment/);
console.log('V365 NPC employer review/interview rules and source guards passed');
