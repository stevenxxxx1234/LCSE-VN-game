import type { ProfessionDefinitionV1 } from './professionDefinitionCatalog';
import {
  validateProfessionCourseDefinitionV1,
  type ProfessionCourseDefinitionV1,
  type ProfessionCourseDeliveryModeV1,
} from './professionCourseCatalog';
import {
  resolveProfessionQualificationCredentialStatusV1,
  type ProfessionQualificationCredentialV1,
  type ProfessionQualificationAssessmentKindV1,
} from './professionQualificationRules';
import { validateCharacterProfessionCredentialLedgerV1 } from './professionQualificationCharacterLedger';

export const MAX_CHARACTER_PROFESSION_COURSE_COMPLETION_RECEIPTS_V1 = 512 as const;

export interface ProfessionCourseCompletionAssessmentV1 {
  assessmentId: string;
  kind: ProfessionQualificationAssessmentKindV1;
  outcome: 'passed';
  score: number;
  assessedAtWorldHours: number;
  reviewerCharacterIds: string[];
}

export interface ProfessionCourseCompletionReceiptV1 {
  schemaVersion: 1;
  receiptId: string;
  requestId: string;
  characterId: string;
  courseId: string;
  courseDefinitionVersion: number;
  courseDefinitionFingerprint: string;
  professionDefinitionId: string;
  professionDefinitionVersion: number;
  professionDefinitionFingerprint: string;
  offeringId: string;
  deliveryMode: ProfessionCourseDeliveryModeV1;
  startedAtWorldHours: number;
  completedAtWorldHours: number;
  issuedAtWorldHours: number;
  attendedHours: number;
  instructorCharacterIds: string[];
  facilityIds: string[];
  assessment?: ProfessionCourseCompletionAssessmentV1;
  issuedByCharacterId: string;
  evidenceFingerprint: string;
}

export interface ProfessionCourseEvidenceMaterializationV1 {
  priorCourseReceipts?: readonly ProfessionCourseCompletionReceiptV1[] | null;
  qualificationCredentials?: readonly ProfessionQualificationCredentialV1[] | null;
  ownedBookIds?: readonly string[] | null;
  ownedToolIds?: readonly string[] | null;
  accessibleFacilityIds?: readonly string[] | null;
  currentCareerGrade?: number | null;
}

export type ProfessionCourseEligibilityV1 =
  | { status: 'ELIGIBLE'; reasons: []; }
  | { status: 'BLOCKED'; reasons: string[]; }
  | { status: 'UNKNOWN'; reasons: string[]; };

const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,159}$/u;
const FINGERPRINT_PATTERN = /^[a-f0-9]{8}$/u;
const DELIVERY_MODES = new Set<ProfessionCourseDeliveryModeV1>([
  'classroom', 'workshop', 'practical', 'mentorship', 'remote',
]);
const ASSESSMENT_KINDS = new Set<ProfessionQualificationAssessmentKindV1>([
  'written-exam', 'practical-exam', 'portfolio-review', 'competency-review',
]);

function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(item => stableSerialize(item)).join(',') + ']';
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return '{' + Object.keys(record).sort().map(key =>
      JSON.stringify(key) + ':' + stableSerialize(record[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

/** Deterministic integrity fingerprint, not a cryptographic signature. */
function fingerprint(value: unknown): string {
  const source = stableSerialize(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) {
    hash = Math.imul(hash ^ source.charCodeAt(index), 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Shared deterministic fingerprint for the exact immutable Course/Profession snapshots pinned by receipts. */
export function fingerprintProfessionCourseReferenceSnapshotV1(value: unknown): string {
  return fingerprint(value);
}

/** Recompute a receipt payload fingerprint without trusting its stored fingerprint field. */
export function fingerprintProfessionCourseCompletionReceiptPayloadV1(
  receipt: ProfessionCourseCompletionReceiptV1,
): string {
  return fingerprint(receiptPayload(receipt));
}

function uniqueIdList(value: unknown): value is string[] {
  return Array.isArray(value)
    && value.every(id => typeof id === 'string' && ID_PATTERN.test(id))
    && new Set(value).size === value.length;
}

function validWorldHour(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function validateAssessment(value: unknown, nowWorldHours: number): string[] {
  if (value === undefined) return [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['COURSE_RECEIPT:ASSESSMENT_INVALID'];
  const row = value as ProfessionCourseCompletionAssessmentV1;
  const errors: string[] = [];
  if (!ID_PATTERN.test(row.assessmentId || '') || !ASSESSMENT_KINDS.has(row.kind)
    || row.outcome !== 'passed' || !Number.isFinite(row.score) || row.score < 0 || row.score > 100
    || !validWorldHour(row.assessedAtWorldHours) || row.assessedAtWorldHours > nowWorldHours
    || !uniqueIdList(row.reviewerCharacterIds) || row.reviewerCharacterIds.length < 1) {
    errors.push('COURSE_RECEIPT:ASSESSMENT_INVALID');
  }
  return errors;
}

function receiptPayload(receipt: ProfessionCourseCompletionReceiptV1): Omit<ProfessionCourseCompletionReceiptV1, 'evidenceFingerprint'> {
  const { evidenceFingerprint: _fingerprint, ...payload } = receipt;
  return payload;
}

export function validateProfessionCourseCompletionReceiptV1(
  value: unknown,
  nowWorldHours: number,
): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['COURSE_RECEIPT:NOT_OBJECT'];
  const row = value as ProfessionCourseCompletionReceiptV1;
  const errors: string[] = [];
  if (row.schemaVersion !== 1) errors.push('COURSE_RECEIPT:SCHEMA_VERSION');
  for (const [field, fieldValue] of [
    ['receiptId', row.receiptId], ['requestId', row.requestId], ['characterId', row.characterId],
    ['courseId', row.courseId], ['professionDefinitionId', row.professionDefinitionId],
    ['offeringId', row.offeringId], ['issuedByCharacterId', row.issuedByCharacterId],
  ] as const) {
    if (typeof fieldValue !== 'string' || !ID_PATTERN.test(fieldValue)) errors.push('COURSE_RECEIPT:ID_INVALID:' + field);
  }
  if (!Number.isSafeInteger(row.courseDefinitionVersion) || row.courseDefinitionVersion < 1
    || !Number.isSafeInteger(row.professionDefinitionVersion) || row.professionDefinitionVersion < 1) {
    errors.push('COURSE_RECEIPT:DEFINITION_VERSION_INVALID');
  }
  if (!FINGERPRINT_PATTERN.test(row.courseDefinitionFingerprint || '')
    || !FINGERPRINT_PATTERN.test(row.professionDefinitionFingerprint || '')
    || !FINGERPRINT_PATTERN.test(row.evidenceFingerprint || '')) {
    errors.push('COURSE_RECEIPT:FINGERPRINT_INVALID');
  }
  if (!DELIVERY_MODES.has(row.deliveryMode)) errors.push('COURSE_RECEIPT:DELIVERY_MODE_INVALID');
  if (!validWorldHour(row.startedAtWorldHours) || !validWorldHour(row.completedAtWorldHours)
    || !validWorldHour(row.issuedAtWorldHours) || row.startedAtWorldHours > row.completedAtWorldHours
    || row.completedAtWorldHours > row.issuedAtWorldHours || row.issuedAtWorldHours > nowWorldHours) {
    errors.push('COURSE_RECEIPT:TIME_INVALID');
  }
  if (!Number.isFinite(row.attendedHours) || row.attendedHours <= 0
    || row.attendedHours > row.completedAtWorldHours - row.startedAtWorldHours) {
    errors.push('COURSE_RECEIPT:ATTENDANCE_HOURS_INVALID');
  }
  if (!uniqueIdList(row.instructorCharacterIds) || row.instructorCharacterIds.length < 1) {
    errors.push('COURSE_RECEIPT:INSTRUCTORS_INVALID');
  }
  if (!uniqueIdList(row.facilityIds)) errors.push('COURSE_RECEIPT:FACILITIES_INVALID');
  errors.push(...validateAssessment(row.assessment, nowWorldHours));
  if (FINGERPRINT_PATTERN.test(row.evidenceFingerprint || '')
    && fingerprintProfessionCourseCompletionReceiptPayloadV1(row) !== row.evidenceFingerprint) {
    errors.push('COURSE_RECEIPT:EVIDENCE_FINGERPRINT_MISMATCH');
  }
  return [...new Set(errors)];
}

export interface ValidateProfessionCourseLedgerResultV1 {
  ok: boolean;
  receipts: ProfessionCourseCompletionReceiptV1[];
  errors: string[];
}

/** Validates one Character's immutable course-completion receipt history. */
export function validateCharacterProfessionCourseCompletionLedgerV1(input: {
  characterId: string;
  receipts: readonly ProfessionCourseCompletionReceiptV1[];
  nowWorldHours: number;
}): ValidateProfessionCourseLedgerResultV1 {
  const errors: string[] = [];
  if (typeof input?.characterId !== 'string' || !input.characterId.trim()) errors.push('CHARACTER_COURSE_LEDGER:OWNER_ID_INVALID');
  if (!Array.isArray(input?.receipts)) errors.push('CHARACTER_COURSE_LEDGER:NOT_ARRAY');
  if (!validWorldHour(input?.nowWorldHours)) errors.push('CHARACTER_COURSE_LEDGER:WORLD_HOUR_INVALID');
  if (!Array.isArray(input?.receipts)) return { ok: false, receipts: [], errors: [...new Set(errors)] };
  if (input.receipts.length > MAX_CHARACTER_PROFESSION_COURSE_COMPLETION_RECEIPTS_V1) {
    errors.push('CHARACTER_COURSE_LEDGER:CAPACITY_EXCEEDED');
  }
  const receiptIds = new Set<string>();
  const requestIds = new Set<string>();
  for (const receipt of input.receipts) {
    if (!receipt || typeof receipt !== 'object') {
      errors.push('CHARACTER_COURSE_LEDGER:RECEIPT_INVALID');
      continue;
    }
    if (receipt.characterId !== input.characterId) {
      errors.push('CHARACTER_COURSE_LEDGER:OWNER_MISMATCH:' + String(receipt.receiptId || '*'));
    }
    errors.push(...validateProfessionCourseCompletionReceiptV1(receipt, validWorldHour(input.nowWorldHours) ? input.nowWorldHours : 0));
    if (typeof receipt.receiptId === 'string') {
      if (receiptIds.has(receipt.receiptId)) errors.push('CHARACTER_COURSE_LEDGER:RECEIPT_ID_DUPLICATE:' + receipt.receiptId);
      receiptIds.add(receipt.receiptId);
    }
    if (typeof receipt.requestId === 'string') {
      if (requestIds.has(receipt.requestId)) errors.push('CHARACTER_COURSE_LEDGER:REQUEST_ID_DUPLICATE:' + receipt.requestId);
      requestIds.add(receipt.requestId);
    }
  }
  const uniqueErrors = [...new Set(errors)];
  return uniqueErrors.length
    ? { ok: false, receipts: [], errors: uniqueErrors }
    : { ok: true, receipts: structuredClone(input.receipts) as ProfessionCourseCompletionReceiptV1[], errors: [] };
}

export function evaluateProfessionCourseEnrollmentEligibilityV1(input: {
  character: { characterId: string; lifeStatus: string; currentCareerGrade?: number | null };
  course: ProfessionCourseDefinitionV1;
  profession: ProfessionDefinitionV1;
  evidence: ProfessionCourseEvidenceMaterializationV1;
  nowWorldHours: number;
  courseStartAtWorldHours?: number;
}): ProfessionCourseEligibilityV1 {
  const blocked: string[] = [];
  const unknown: string[] = [];
  const { character, course, profession, evidence, nowWorldHours } = input || ({} as typeof input);
  const evidenceBoundary = validWorldHour(input?.courseStartAtWorldHours)
    ? input.courseStartAtWorldHours : nowWorldHours;
  if (!character || !ID_PATTERN.test(character.characterId || '') || character.lifeStatus !== 'alive') {
    blocked.push('COURSE_CANDIDATE_CHARACTER_INVALID_OR_NOT_ALIVE');
  }
  if (!course || !profession || typeof course !== 'object' || typeof profession !== 'object') {
    unknown.push('COURSE_DEFINITION_OR_PROFESSION_UNKNOWN');
  } else {
    const definitionErrors = validateProfessionCourseDefinitionV1(course, profession);
    if (definitionErrors.length || course.lifecycle !== 'active' || profession.lifecycle !== 'active') {
      unknown.push('COURSE_DEFINITION_NOT_VALID_ACTIVE_SNAPSHOT:' + definitionErrors.join('|'));
    }
  }
  if (!validWorldHour(nowWorldHours)) unknown.push('COURSE_WORLD_HOUR_UNKNOWN');
  if (!course || !profession || !evidence || typeof evidence !== 'object') {
    unknown.push('COURSE_EVIDENCE_NOT_MATERIALIZED');
  } else {
    if (course.minimumCareerGrade > 0) {
      const grade = evidence.currentCareerGrade ?? character?.currentCareerGrade;
      if (!Number.isInteger(grade)) unknown.push('COURSE_CAREER_GRADE_NOT_MATERIALIZED');
      else if ((grade as number) < course.minimumCareerGrade) blocked.push('COURSE_CAREER_GRADE_INSUFFICIENT');
    }
    if (course.prerequisiteCourseIds.length) {
      if (!Array.isArray(evidence.priorCourseReceipts)) unknown.push('COURSE_PRIOR_COMPLETIONS_NOT_MATERIALIZED');
      else {
        const prior = validateCharacterProfessionCourseCompletionLedgerV1({
          characterId: character.characterId, receipts: evidence.priorCourseReceipts,
          nowWorldHours: validWorldHour(nowWorldHours) ? nowWorldHours : 0,
        });
        if (!prior.ok) unknown.push('COURSE_PRIOR_COMPLETION_LEDGER_INVALID:' + prior.errors.join('|'));
        else for (const requiredId of course.prerequisiteCourseIds) {
          if (!prior.receipts.some(row => row.courseId === requiredId
            && row.completedAtWorldHours <= evidenceBoundary)) {
            blocked.push('COURSE_PREREQUISITE_NOT_COMPLETED:' + requiredId);
          }
        }
      }
    }
    if (course.requiredQualificationIds.length) {
      if (!Array.isArray(evidence.qualificationCredentials)) unknown.push('COURSE_QUALIFICATION_LEDGER_NOT_MATERIALIZED');
      else {
        const ledger = validateCharacterProfessionCredentialLedgerV1({
          characterId: character.characterId, credentials: evidence.qualificationCredentials,
          nowWorldHours: validWorldHour(nowWorldHours) ? nowWorldHours : 0,
        });
        if (!ledger.ok) unknown.push('COURSE_QUALIFICATION_LEDGER_INVALID:' + ledger.errors.join('|'));
        else for (const requiredId of course.requiredQualificationIds) {
          const active = ledger.credentials.filter(row => row.qualificationId === requiredId
            && row.professionDefinitionId === course.professionDefinitionId
            && resolveProfessionQualificationCredentialStatusV1(row, evidenceBoundary) === 'active');
          if (active.length === 0) blocked.push('COURSE_REQUIRED_QUALIFICATION_NOT_HELD:' + requiredId);
          else if (active.length > 1) blocked.push('COURSE_REQUIRED_QUALIFICATION_NOT_UNIQUE:' + requiredId);
        }
      }
    }
    const resourceChecks: Array<[keyof ProfessionCourseEvidenceMaterializationV1, string[], string]> = [
      ['ownedBookIds', course.requiredBookIds, 'COURSE_REQUIRED_BOOK_NOT_OWNED:'],
      ['ownedToolIds', course.requiredToolIds, 'COURSE_REQUIRED_TOOL_NOT_OWNED:'],
      ['accessibleFacilityIds', course.requiredFacilityIds, 'COURSE_REQUIRED_FACILITY_NOT_ACCESSIBLE:'],
    ];
    for (const [field, requiredIds, code] of resourceChecks) {
      if (!requiredIds.length) continue;
      const materialized = evidence[field];
      if (!Array.isArray(materialized)) {
        unknown.push(code.replace(/:$/u, '') + '_EVIDENCE_NOT_MATERIALIZED');
      } else {
        for (const id of requiredIds) if (!(materialized as readonly string[]).includes(id)) blocked.push(code + id);
      }
    }
  }
  if (blocked.length) return { status: 'BLOCKED', reasons: [...new Set(blocked)] };
  if (unknown.length) return { status: 'UNKNOWN', reasons: [...new Set(unknown)] };
  return { status: 'ELIGIBLE', reasons: [] };
}

export interface CreateProfessionCourseCompletionReceiptInputV1 {
  receiptId: string;
  requestId: string;
  issuedByCharacterId: string;
  character: { characterId: string; lifeStatus: string; currentCareerGrade?: number | null };
  course: ProfessionCourseDefinitionV1;
  profession: ProfessionDefinitionV1;
  evidence: ProfessionCourseEvidenceMaterializationV1;
  nowWorldHours: number;
  offeringId: string;
  deliveryMode: ProfessionCourseDeliveryModeV1;
  startedAtWorldHours: number;
  completedAtWorldHours: number;
  attendedHours: number;
  instructorCharacterIds: string[];
  facilityIds: string[];
  assessment?: ProfessionCourseCompletionAssessmentV1;
}

export function createProfessionCourseCompletionReceiptV1(
  input: CreateProfessionCourseCompletionReceiptInputV1,
): ProfessionCourseCompletionReceiptV1 {
  const eligibility = evaluateProfessionCourseEnrollmentEligibilityV1({
    character: input.character, course: input.course, profession: input.profession,
    evidence: input.evidence, nowWorldHours: input.nowWorldHours,
    courseStartAtWorldHours: input.startedAtWorldHours,
  });
  if (eligibility.status !== 'ELIGIBLE') {
    throw new Error('COURSE_COMPLETION_CANDIDATE_' + eligibility.status + ':' + eligibility.reasons.join('|'));
  }
  if (!input.course.deliveryModes.includes(input.deliveryMode)) throw new Error('COURSE_COMPLETION_DELIVERY_MODE_NOT_ALLOWED');
  if (!validWorldHour(input.startedAtWorldHours) || !validWorldHour(input.completedAtWorldHours)
    || !validWorldHour(input.nowWorldHours) || input.startedAtWorldHours > input.completedAtWorldHours
    || input.completedAtWorldHours > input.nowWorldHours) throw new Error('COURSE_COMPLETION_TIME_INVALID');
  if (!Number.isFinite(input.attendedHours) || input.attendedHours < input.course.durationWorldHours
    || input.attendedHours > input.completedAtWorldHours - input.startedAtWorldHours) {
    throw new Error('COURSE_COMPLETION_ATTENDANCE_INSUFFICIENT');
  }
  if (!uniqueIdList(input.instructorCharacterIds)
    || input.instructorCharacterIds.length < input.course.minimumInstructorCount) {
    throw new Error('COURSE_COMPLETION_INSTRUCTOR_EVIDENCE_INVALID');
  }
  if (!uniqueIdList(input.facilityIds)
    || input.course.requiredFacilityIds.some(id => !input.facilityIds.includes(id))) {
    throw new Error('COURSE_COMPLETION_FACILITY_EVIDENCE_INVALID');
  }
  if (input.course.assessmentPolicy.required) {
    const assessment = input.assessment;
    if (!assessment || assessment.outcome !== 'passed'
      || !input.course.assessmentPolicy.allowedAssessmentKinds.includes(assessment.kind)
      || assessment.score < input.course.assessmentPolicy.minimumScore
      || !uniqueIdList(assessment.reviewerCharacterIds)
      || assessment.reviewerCharacterIds.length < input.course.assessmentPolicy.minimumReviewerCount) {
      throw new Error('COURSE_COMPLETION_ASSESSMENT_REQUIREMENT_NOT_MET');
    }
  }
  const payload: Omit<ProfessionCourseCompletionReceiptV1, 'evidenceFingerprint'> = {
    schemaVersion: 1, receiptId: input.receiptId, requestId: input.requestId,
    characterId: input.character.characterId, courseId: input.course.id,
    courseDefinitionVersion: input.course.definitionVersion,
    courseDefinitionFingerprint: fingerprintProfessionCourseReferenceSnapshotV1(input.course),
    professionDefinitionId: input.course.professionDefinitionId,
    professionDefinitionVersion: input.course.professionDefinitionVersion,
    professionDefinitionFingerprint: fingerprintProfessionCourseReferenceSnapshotV1(input.profession),
    offeringId: input.offeringId, deliveryMode: input.deliveryMode,
    startedAtWorldHours: input.startedAtWorldHours, completedAtWorldHours: input.completedAtWorldHours,
    issuedAtWorldHours: input.nowWorldHours, attendedHours: input.attendedHours,
    instructorCharacterIds: [...input.instructorCharacterIds].sort(),
    facilityIds: [...input.facilityIds].sort(),
    ...(input.assessment ? { assessment: structuredClone(input.assessment) } : {}),
    issuedByCharacterId: input.issuedByCharacterId,
  };
  const receipt = { ...payload, evidenceFingerprint: fingerprint(payload) };
  const errors = validateProfessionCourseCompletionReceiptV1(receipt, input.nowWorldHours);
  if (errors.length) throw new Error('COURSE_COMPLETION_RECEIPT_INVALID:' + errors.join('|'));
  return receipt;
}

export function appendCharacterProfessionCourseCompletionReceiptV1(input: {
  characterId: string;
  current: readonly ProfessionCourseCompletionReceiptV1[];
  receipt: ProfessionCourseCompletionReceiptV1;
  nowWorldHours: number;
}): ProfessionCourseCompletionReceiptV1[] {
  const current = validateCharacterProfessionCourseCompletionLedgerV1({
    characterId: input.characterId, receipts: input.current, nowWorldHours: input.nowWorldHours,
  });
  if (!current.ok) throw new Error('CHARACTER_COURSE_LEDGER_CURRENT_INVALID:' + current.errors.join('|'));
  if (input.receipt.characterId !== input.characterId) throw new Error('CHARACTER_COURSE_LEDGER_OWNER_MISMATCH');
  const errors = validateProfessionCourseCompletionReceiptV1(input.receipt, input.nowWorldHours);
  if (errors.length) throw new Error('CHARACTER_COURSE_LEDGER_NEW_RECEIPT_INVALID:' + errors.join('|'));
  const existingById = current.receipts.find(row => row.receiptId === input.receipt.receiptId);
  if (existingById) {
    if (stableSerialize(existingById) === stableSerialize(input.receipt)) return current.receipts;
    throw new Error('CHARACTER_COURSE_LEDGER_RECEIPT_ID_CONFLICT');
  }
  if (current.receipts.some(row => row.requestId === input.receipt.requestId)) {
    throw new Error('CHARACTER_COURSE_LEDGER_REQUEST_ALREADY_USED');
  }
  const next = [...current.receipts, structuredClone(input.receipt)];
  const result = validateCharacterProfessionCourseCompletionLedgerV1({
    characterId: input.characterId, receipts: next, nowWorldHours: input.nowWorldHours,
  });
  if (!result.ok) throw new Error('CHARACTER_COURSE_LEDGER_APPEND_INVALID:' + result.errors.join('|'));
  return result.receipts;
}
