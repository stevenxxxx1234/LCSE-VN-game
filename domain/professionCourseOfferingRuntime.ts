import type { ProfessionDefinitionV1 } from './professionDefinitionCatalog';
import {
  validateProfessionCourseDefinitionV1,
  type ProfessionCourseDefinitionV1,
  type ProfessionCourseDeliveryModeV1,
} from './professionCourseCatalog';
import {
  createProfessionCourseCompletionReceiptV1,
  evaluateProfessionCourseEnrollmentEligibilityV1,
  type ProfessionCourseCompletionAssessmentV1,
  type ProfessionCourseCompletionReceiptV1,
  type ProfessionCourseEvidenceMaterializationV1,
} from './professionCourseCompletionLedger';

export const MAX_PROFESSION_COURSE_OFFERINGS_V1 = 2_000 as const;
export const MAX_PROFESSION_COURSE_SESSIONS_V1 = 100 as const;
export const MAX_PROFESSION_COURSE_ENROLLMENTS_V1 = 500 as const;

export type ProfessionCourseOfferingStatusV1 = 'open' | 'in-progress' | 'completed' | 'cancelled';
export type ProfessionCourseSessionStatusV1 = 'scheduled' | 'in-progress' | 'completed' | 'cancelled';
export type ProfessionCourseEnrollmentStatusV1 = 'enrolled' | 'withdrawn' | 'completed' | 'failed';

export interface ProfessionCourseSessionPlanV1 {
  sessionId: string;
  scheduledStartWorldHours: number;
  scheduledEndWorldHours: number;
}

export interface ProfessionCourseAttendanceRecordV1 {
  attendanceId: string;
  characterId: string;
  attendedStartWorldHours: number;
  attendedEndWorldHours: number;
  recordedAtWorldHours: number;
  recordedByCharacterId: string;
}

export interface ProfessionCourseSessionV1 extends ProfessionCourseSessionPlanV1 {
  status: ProfessionCourseSessionStatusV1;
  actualStartWorldHours?: number;
  actualEndWorldHours?: number;
  attendanceRecords: ProfessionCourseAttendanceRecordV1[];
}

export interface ProfessionCourseAssessmentRecordV1 {
  assessmentId: string;
  characterId: string;
  kind: 'written-exam' | 'practical-exam' | 'portfolio-review' | 'competency-review';
  outcome: 'passed' | 'failed';
  score: number;
  assessedAtWorldHours: number;
  reviewerCharacterIds: string[];
}

export interface ProfessionCourseEnrollmentV1 {
  characterId: string;
  lifeStatusAtEnrollment: 'alive';
  enrolledAtWorldHours: number;
  status: ProfessionCourseEnrollmentStatusV1;
  /** Snapshot used for the enrollment decision; missing evidence is never synthesized. */
  eligibilityEvidence: ProfessionCourseEvidenceMaterializationV1;
  completionReceiptId?: string;
}

export interface ProfessionCourseOfferingV1 {
  schemaVersion: 1;
  offeringId: string;
  courseDefinitionId: string;
  courseDefinitionVersion: number;
  professionDefinitionId: string;
  professionDefinitionVersion: number;
  deliveryMode: ProfessionCourseDeliveryModeV1;
  status: ProfessionCourseOfferingStatusV1;
  createdAtWorldHours: number;
  createdByCharacterId: string;
  enrollmentOpenAtWorldHours: number;
  enrollmentCloseAtWorldHours: number;
  startsAtWorldHours: number;
  endsAtWorldHours: number;
  instructorCharacterIds: string[];
  facilityIds: string[];
  sessions: ProfessionCourseSessionV1[];
  enrollments: ProfessionCourseEnrollmentV1[];
  assessments: ProfessionCourseAssessmentRecordV1[];
}

export interface ProfessionCourseOfferingStateV1 {
  schemaVersion: 1;
  revision: number;
  offerings: ProfessionCourseOfferingV1[];
}

export type ProfessionCourseRuntimeEligibilityV1 =
  | { status: 'ELIGIBLE'; reasons: []; }
  | { status: 'BLOCKED'; reasons: string[]; }
  | { status: 'UNKNOWN'; reasons: string[]; };

const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,159}$/u;
const DELIVERY_MODES = new Set<ProfessionCourseDeliveryModeV1>([
  'classroom', 'workshop', 'practical', 'mentorship', 'remote',
]);
const ASSESSMENT_KINDS = new Set<ProfessionCourseAssessmentRecordV1['kind']>([
  'written-exam', 'practical-exam', 'portfolio-review', 'competency-review',
]);

function clone<T>(value: T): T { return structuredClone(value); }
function validId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value);
}
function validWorldHour(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
function uniqueIds(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(validId) && new Set(value).size === value.length;
}
function addError(errors: string[], condition: boolean, code: string): void {
  if (condition) errors.push(code);
}
function findOffering(state: ProfessionCourseOfferingStateV1, offeringId: string): ProfessionCourseOfferingV1 {
  const offering = state.offerings.find(row => row.offeringId === offeringId);
  if (!offering) throw new Error('PROFESSION_COURSE_OFFERING_NOT_FOUND');
  return offering;
}
function findEnrollment(offering: ProfessionCourseOfferingV1, characterId: string): ProfessionCourseEnrollmentV1 {
  const enrollment = offering.enrollments.find(row => row.characterId === characterId);
  if (!enrollment) throw new Error('PROFESSION_COURSE_ENROLLMENT_NOT_FOUND');
  return enrollment;
}
function allSessionsCompleted(offering: ProfessionCourseOfferingV1): boolean {
  return Array.isArray(offering.sessions) && offering.sessions.length > 0
    && offering.sessions.every(row => row.status === 'completed');
}
function replaceOffering(
  state: ProfessionCourseOfferingStateV1,
  offering: ProfessionCourseOfferingV1,
): ProfessionCourseOfferingStateV1 {
  return {
    schemaVersion: 1,
    revision: state.revision + 1,
    offerings: state.offerings.map(row => row.offeringId === offering.offeringId ? clone(offering) : row),
  };
}

export function createEmptyProfessionCourseOfferingStateV1(): ProfessionCourseOfferingStateV1 {
  return { schemaVersion: 1, revision: 0, offerings: [] };
}

export function validateProfessionCourseOfferingV1(input: {
  offering: ProfessionCourseOfferingV1;
  course: ProfessionCourseDefinitionV1;
  profession: ProfessionDefinitionV1;
  nowWorldHours: number;
}): string[] {
  const { offering, course, profession, nowWorldHours } = input;
  const errors: string[] = [];
  if (!offering || typeof offering !== 'object' || Array.isArray(offering)) return ['COURSE_OFFERING:NOT_OBJECT'];
  if (offering.schemaVersion !== 1) errors.push('COURSE_OFFERING:SCHEMA_VERSION');
  for (const [field, value] of [
    ['offeringId', offering.offeringId], ['courseDefinitionId', offering.courseDefinitionId],
    ['professionDefinitionId', offering.professionDefinitionId], ['createdByCharacterId', offering.createdByCharacterId],
  ] as const) if (!validId(value)) errors.push('COURSE_OFFERING:ID_INVALID:' + field);
  if (!course || course.id !== offering.courseDefinitionId
    || course.definitionVersion !== offering.courseDefinitionVersion
    || !profession || profession.id !== offering.professionDefinitionId
    || profession.definitionVersion !== offering.professionDefinitionVersion) {
    errors.push('COURSE_OFFERING:EXACT_DEFINITION_SNAPSHOT_MISMATCH');
  } else {
    errors.push(...validateProfessionCourseDefinitionV1(course, profession));
  }
  if (!validWorldHour(nowWorldHours) || !validWorldHour(offering.createdAtWorldHours)
    || offering.createdAtWorldHours > nowWorldHours
    || !validWorldHour(offering.enrollmentOpenAtWorldHours)
    || !validWorldHour(offering.enrollmentCloseAtWorldHours)
    || !validWorldHour(offering.startsAtWorldHours)
    || !validWorldHour(offering.endsAtWorldHours)
    || offering.createdAtWorldHours > offering.enrollmentOpenAtWorldHours
    || offering.enrollmentOpenAtWorldHours > offering.enrollmentCloseAtWorldHours
    || offering.enrollmentCloseAtWorldHours > offering.startsAtWorldHours
    || offering.startsAtWorldHours >= offering.endsAtWorldHours) {
    errors.push('COURSE_OFFERING:TIME_WINDOW_INVALID');
  }
  if (!DELIVERY_MODES.has(offering.deliveryMode)
    || (course && !course.deliveryModes.includes(offering.deliveryMode))) errors.push('COURSE_OFFERING:DELIVERY_MODE_INVALID');
  if (!['open', 'in-progress', 'completed', 'cancelled'].includes(offering.status)) errors.push('COURSE_OFFERING:STATUS_INVALID');
  if (!uniqueIds(offering.instructorCharacterIds)
    || (course && offering.instructorCharacterIds.length < course.minimumInstructorCount)) {
    errors.push('COURSE_OFFERING:INSTRUCTORS_INVALID');
  }
  if (!uniqueIds(offering.facilityIds)
    || (course && course.requiredFacilityIds.some(id => !offering.facilityIds.includes(id)))) {
    errors.push('COURSE_OFFERING:FACILITIES_INVALID');
  }
  const enrollments = Array.isArray(offering.enrollments) ? offering.enrollments : [];
  if (!Array.isArray(offering.sessions) || offering.sessions.length < 1
    || offering.sessions.length > MAX_PROFESSION_COURSE_SESSIONS_V1) {
    errors.push('COURSE_OFFERING:SESSION_COUNT_INVALID');
  } else {
    const sessionIds = new Set<string>();
    let totalScheduledHours = 0;
    const sorted = [...offering.sessions].sort((a, b) => a.scheduledStartWorldHours - b.scheduledStartWorldHours);
    for (let index = 0; index < sorted.length; index += 1) {
      const session = sorted[index];
      if (!validId(session.sessionId) || sessionIds.has(session.sessionId)) errors.push('COURSE_OFFERING:SESSION_ID_INVALID_OR_DUPLICATE');
      sessionIds.add(session.sessionId);
      if (!validWorldHour(session.scheduledStartWorldHours) || !validWorldHour(session.scheduledEndWorldHours)
        || session.scheduledStartWorldHours < offering.startsAtWorldHours
        || session.scheduledEndWorldHours > offering.endsAtWorldHours
        || session.scheduledStartWorldHours >= session.scheduledEndWorldHours) {
        errors.push('COURSE_OFFERING:SESSION_TIME_INVALID:' + session.sessionId);
      } else {
        totalScheduledHours += session.scheduledEndWorldHours - session.scheduledStartWorldHours;
      }
      if (index > 0 && sorted[index - 1].scheduledEndWorldHours > session.scheduledStartWorldHours) {
        errors.push('COURSE_OFFERING:SESSION_OVERLAP:' + session.sessionId);
      }
      if (!['scheduled', 'in-progress', 'completed', 'cancelled'].includes(session.status)
        || !Array.isArray(session.attendanceRecords)) errors.push('COURSE_OFFERING:SESSION_STATE_INVALID:' + session.sessionId);
      if (session.status === 'in-progress' && (!validWorldHour(session.actualStartWorldHours)
        || session.actualStartWorldHours < session.scheduledStartWorldHours
        || session.actualStartWorldHours >= session.scheduledEndWorldHours)) {
        errors.push('COURSE_OFFERING:SESSION_ACTUAL_START_INVALID:' + session.sessionId);
      }
      if (session.status === 'completed' && (!validWorldHour(session.actualStartWorldHours)
        || !validWorldHour(session.actualEndWorldHours)
        || session.actualStartWorldHours >= session.actualEndWorldHours
        || session.actualStartWorldHours < session.scheduledStartWorldHours
        || session.actualEndWorldHours > session.scheduledEndWorldHours)) {
        errors.push('COURSE_OFFERING:SESSION_ACTUAL_WINDOW_INVALID:' + session.sessionId);
      }
      const attendanceIds = new Set<string>();
      const attendedCharacters = new Set<string>();
      for (const attendance of session.attendanceRecords || []) {
        if (!validId(attendance.attendanceId) || attendanceIds.has(attendance.attendanceId)
          || !validId(attendance.characterId) || attendedCharacters.has(attendance.characterId)
          || !validId(attendance.recordedByCharacterId)
          || !offering.instructorCharacterIds.includes(attendance.recordedByCharacterId)
          || !validWorldHour(attendance.attendedStartWorldHours) || !validWorldHour(attendance.attendedEndWorldHours)
          || !validWorldHour(attendance.recordedAtWorldHours)
          || attendance.attendedStartWorldHours >= attendance.attendedEndWorldHours
          || !validWorldHour(session.actualStartWorldHours) || !validWorldHour(session.actualEndWorldHours)
          || attendance.attendedStartWorldHours < session.actualStartWorldHours
          || attendance.attendedEndWorldHours > session.actualEndWorldHours
          || attendance.recordedAtWorldHours < session.actualEndWorldHours || attendance.recordedAtWorldHours > nowWorldHours
          || !enrollments.some(row => row.characterId === attendance.characterId
            && row.status !== 'withdrawn')) {
          errors.push('COURSE_OFFERING:ATTENDANCE_INVALID:' + attendance.attendanceId);
        }
        attendanceIds.add(attendance.attendanceId);
        attendedCharacters.add(attendance.characterId);
      }
    }
    if (course && totalScheduledHours < course.durationWorldHours) errors.push('COURSE_OFFERING:SCHEDULED_HOURS_BELOW_COURSE_DURATION');
  }
  if (!Array.isArray(offering.enrollments) || offering.enrollments.length > MAX_PROFESSION_COURSE_ENROLLMENTS_V1) {
    errors.push('COURSE_OFFERING:ENROLLMENT_COUNT_INVALID');
  } else {
    const enrolledIds = new Set<string>();
    const activeCount = offering.enrollments.filter(row => row.status !== 'withdrawn').length;
    if (course && activeCount > course.enrollmentCapacity) errors.push('COURSE_OFFERING:CAPACITY_EXCEEDED');
    for (const enrollment of offering.enrollments) {
      if (!validId(enrollment.characterId) || enrolledIds.has(enrollment.characterId)
        || enrollment.lifeStatusAtEnrollment !== 'alive'
        || !validWorldHour(enrollment.enrolledAtWorldHours)
        || enrollment.enrolledAtWorldHours < offering.enrollmentOpenAtWorldHours
        || enrollment.enrolledAtWorldHours > offering.enrollmentCloseAtWorldHours
        || !['enrolled', 'withdrawn', 'completed', 'failed'].includes(enrollment.status)
        || !enrollment.eligibilityEvidence || typeof enrollment.eligibilityEvidence !== 'object') {
        errors.push('COURSE_OFFERING:ENROLLMENT_INVALID:' + enrollment.characterId);
      }
      enrolledIds.add(enrollment.characterId);
      if (enrollment.status === 'completed' && !validId(enrollment.completionReceiptId)) {
        errors.push('COURSE_OFFERING:COMPLETION_RECEIPT_REFERENCE_MISSING:' + enrollment.characterId);
      }
      if (enrollment.status !== 'completed' && enrollment.completionReceiptId !== undefined) {
        errors.push('COURSE_OFFERING:UNEXPECTED_COMPLETION_RECEIPT_REFERENCE:' + enrollment.characterId);
      }
    }
  }
  if (offering.status === 'completed' && !allSessionsCompleted(offering)) errors.push('COURSE_OFFERING:COMPLETED_WITH_OPEN_SESSIONS');
  if (!Array.isArray(offering.assessments)) errors.push('COURSE_OFFERING:ASSESSMENTS_NOT_ARRAY');
  else {
    const assessmentIds = new Set<string>();
    const assessmentCharacters = new Set<string>();
    for (const assessment of offering.assessments) {
      if (!validId(assessment.assessmentId) || assessmentIds.has(assessment.assessmentId)
        || !validId(assessment.characterId) || assessmentCharacters.has(assessment.characterId)
        || !ASSESSMENT_KINDS.has(assessment.kind)
        || !['passed', 'failed'].includes(assessment.outcome)
        || !Number.isFinite(assessment.score) || assessment.score < 0 || assessment.score > 100
        || !validWorldHour(assessment.assessedAtWorldHours) || assessment.assessedAtWorldHours < offering.endsAtWorldHours
        || assessment.assessedAtWorldHours > nowWorldHours
        || !uniqueIds(assessment.reviewerCharacterIds)
        || !enrollments.some(row => row.characterId === assessment.characterId && row.status !== 'withdrawn')) {
        errors.push('COURSE_OFFERING:ASSESSMENT_INVALID:' + assessment.assessmentId);
      }
      if (course?.assessmentPolicy.required
        && (!course.assessmentPolicy.allowedAssessmentKinds.includes(assessment.kind)
          || assessment.reviewerCharacterIds.length < course.assessmentPolicy.minimumReviewerCount
          || (assessment.outcome === 'passed' && assessment.score < course.assessmentPolicy.minimumScore))) {
        errors.push('COURSE_OFFERING:ASSESSMENT_POLICY_NOT_MET:' + assessment.assessmentId);
      }
      assessmentIds.add(assessment.assessmentId);
      assessmentCharacters.add(assessment.characterId);
    }
  }
  return [...new Set(errors)];
}

export function validateProfessionCourseOfferingStateV1(input: {
  state: ProfessionCourseOfferingStateV1;
  resolveCourse: (courseId: string, version: number) => ProfessionCourseDefinitionV1 | null;
  resolveProfession: (professionId: string, version: number) => ProfessionDefinitionV1 | null;
  nowWorldHours: number;
}): string[] {
  const { state } = input;
  if (!state || state.schemaVersion !== 1 || !Number.isSafeInteger(state.revision) || state.revision < 0
    || !Array.isArray(state.offerings) || state.offerings.length > MAX_PROFESSION_COURSE_OFFERINGS_V1) {
    return ['COURSE_OFFERING_STATE:INVALID'];
  }
  const ids = new Set<string>();
  const errors: string[] = [];
  for (const offering of state.offerings) {
    if (ids.has(offering.offeringId)) errors.push('COURSE_OFFERING_STATE:OFFERING_ID_DUPLICATE:' + offering.offeringId);
    ids.add(offering.offeringId);
    const course = input.resolveCourse(offering.courseDefinitionId, offering.courseDefinitionVersion);
    const profession = input.resolveProfession(offering.professionDefinitionId, offering.professionDefinitionVersion);
    if (!course || !profession) errors.push('COURSE_OFFERING_STATE:EXACT_DEFINITION_NOT_FOUND:' + offering.offeringId);
    else errors.push(...validateProfessionCourseOfferingV1({ offering, course, profession, nowWorldHours: input.nowWorldHours }));
  }
  return [...new Set(errors)];
}

export function createProfessionCourseOfferingV1(input: {
  offeringId: string;
  createdByCharacterId: string;
  course: ProfessionCourseDefinitionV1;
  profession: ProfessionDefinitionV1;
  deliveryMode: ProfessionCourseDeliveryModeV1;
  enrollmentOpenAtWorldHours: number;
  enrollmentCloseAtWorldHours: number;
  instructorCharacterIds: string[];
  facilityIds: string[];
  sessions: readonly ProfessionCourseSessionPlanV1[];
  createdAtWorldHours: number;
}): ProfessionCourseOfferingV1 {
  const errors = validateProfessionCourseDefinitionV1(input.course, input.profession);
  if (errors.length || input.course.lifecycle !== 'active' || input.profession.lifecycle !== 'active') {
    throw new Error('COURSE_OFFERING_DEFINITION_INVALID:' + errors.join('|'));
  }
  if (!validId(input.offeringId) || !validId(input.createdByCharacterId)) throw new Error('COURSE_OFFERING_ID_INVALID');
  if (!validWorldHour(input.createdAtWorldHours) || !validWorldHour(input.enrollmentOpenAtWorldHours)
    || !validWorldHour(input.enrollmentCloseAtWorldHours)
    || input.createdAtWorldHours > input.enrollmentOpenAtWorldHours
    || input.enrollmentOpenAtWorldHours > input.enrollmentCloseAtWorldHours) {
    throw new Error('COURSE_OFFERING_ENROLLMENT_WINDOW_INVALID');
  }
  if (!input.course.deliveryModes.includes(input.deliveryMode)) throw new Error('COURSE_OFFERING_DELIVERY_MODE_NOT_ALLOWED');
  if (!uniqueIds(input.instructorCharacterIds)
    || input.instructorCharacterIds.length < input.course.minimumInstructorCount) throw new Error('COURSE_OFFERING_INSTRUCTOR_COUNT_INVALID');
  if (!uniqueIds(input.facilityIds)
    || input.course.requiredFacilityIds.some(id => !input.facilityIds.includes(id))) throw new Error('COURSE_OFFERING_REQUIRED_FACILITY_MISSING');
  if (!Array.isArray(input.sessions) || input.sessions.length < 1
    || input.sessions.length > MAX_PROFESSION_COURSE_SESSIONS_V1) throw new Error('COURSE_OFFERING_SESSION_COUNT_INVALID');
  const sessions = input.sessions.map(row => ({
    ...clone(row), status: 'scheduled' as const, attendanceRecords: [],
  })).sort((a, b) => a.scheduledStartWorldHours - b.scheduledStartWorldHours);
  const seen = new Set<string>();
  let scheduledHours = 0;
  for (let index = 0; index < sessions.length; index += 1) {
    const session = sessions[index];
    if (!validId(session.sessionId) || seen.has(session.sessionId)
      || !validWorldHour(session.scheduledStartWorldHours) || !validWorldHour(session.scheduledEndWorldHours)
      || session.scheduledStartWorldHours < input.enrollmentCloseAtWorldHours
      || session.scheduledStartWorldHours >= session.scheduledEndWorldHours) {
      throw new Error('COURSE_OFFERING_SESSION_PLAN_INVALID');
    }
    if (index > 0 && sessions[index - 1].scheduledEndWorldHours > session.scheduledStartWorldHours) {
      throw new Error('COURSE_OFFERING_SESSION_OVERLAP');
    }
    seen.add(session.sessionId);
    scheduledHours += session.scheduledEndWorldHours - session.scheduledStartWorldHours;
  }
  if (scheduledHours < input.course.durationWorldHours) throw new Error('COURSE_OFFERING_SCHEDULED_HOURS_INSUFFICIENT');
  const startsAtWorldHours = sessions[0].scheduledStartWorldHours;
  const endsAtWorldHours = sessions[sessions.length - 1].scheduledEndWorldHours;
  if (input.enrollmentCloseAtWorldHours > startsAtWorldHours) throw new Error('COURSE_OFFERING_ENROLLMENT_CLOSE_AFTER_START');
  return {
    schemaVersion: 1, offeringId: input.offeringId,
    courseDefinitionId: input.course.id, courseDefinitionVersion: input.course.definitionVersion,
    professionDefinitionId: input.profession.id, professionDefinitionVersion: input.profession.definitionVersion,
    deliveryMode: input.deliveryMode, status: 'open', createdAtWorldHours: input.createdAtWorldHours,
    createdByCharacterId: input.createdByCharacterId,
    enrollmentOpenAtWorldHours: input.enrollmentOpenAtWorldHours,
    enrollmentCloseAtWorldHours: input.enrollmentCloseAtWorldHours,
    startsAtWorldHours, endsAtWorldHours,
    instructorCharacterIds: [...input.instructorCharacterIds].sort(),
    facilityIds: [...input.facilityIds].sort(),
    sessions, enrollments: [], assessments: [],
  };
}

export function appendProfessionCourseOfferingV1(input: {
  state: ProfessionCourseOfferingStateV1;
  offering: ProfessionCourseOfferingV1;
  course: ProfessionCourseDefinitionV1;
  profession: ProfessionDefinitionV1;
  nowWorldHours: number;
}): ProfessionCourseOfferingStateV1 {
  if (!input.state || input.state.schemaVersion !== 1 || !Number.isSafeInteger(input.state.revision)
    || input.state.revision < 0 || !Array.isArray(input.state.offerings)) throw new Error('COURSE_OFFERING_STATE_INVALID');
  const errors = validateProfessionCourseOfferingV1({
    offering: input.offering, course: input.course, profession: input.profession, nowWorldHours: input.nowWorldHours,
  });
  if (errors.length) throw new Error('COURSE_OFFERING_INVALID:' + errors.join('|'));
  if (input.state.offerings.some(row => row.offeringId === input.offering.offeringId)) {
    throw new Error('COURSE_OFFERING_ID_ALREADY_EXISTS');
  }
  if (input.state.offerings.length >= MAX_PROFESSION_COURSE_OFFERINGS_V1) throw new Error('COURSE_OFFERING_CAPACITY_EXCEEDED');
  return { schemaVersion: 1, revision: input.state.revision + 1, offerings: [...input.state.offerings, clone(input.offering)] };
}

export function enrollProfessionCourseCandidateV1(input: {
  state: ProfessionCourseOfferingStateV1;
  offeringId: string;
  course: ProfessionCourseDefinitionV1;
  profession: ProfessionDefinitionV1;
  character: { characterId: string; lifeStatus: string; currentCareerGrade?: number | null };
  evidence: ProfessionCourseEvidenceMaterializationV1;
  nowWorldHours: number;
}): { state: ProfessionCourseOfferingStateV1; eligibility: ProfessionCourseRuntimeEligibilityV1 } {
  const offering = findOffering(input.state, input.offeringId);
  if (!validWorldHour(input.nowWorldHours)) throw new Error('COURSE_OFFERING_WORLD_HOUR_INVALID');
  if (offering.status !== 'open' || input.nowWorldHours < offering.enrollmentOpenAtWorldHours
    || input.nowWorldHours > offering.enrollmentCloseAtWorldHours) {
    throw new Error('COURSE_OFFERING_ENROLLMENT_CLOSED');
  }
  if (offering.courseDefinitionId !== input.course.id || offering.courseDefinitionVersion !== input.course.definitionVersion
    || offering.professionDefinitionId !== input.profession.id
    || offering.professionDefinitionVersion !== input.profession.definitionVersion) {
    throw new Error('COURSE_OFFERING_EXACT_DEFINITION_MISMATCH');
  }
  if (offering.enrollments.some(row => row.characterId === input.character.characterId)) {
    throw new Error('COURSE_OFFERING_CANDIDATE_ALREADY_ENROLLED');
  }
  if (offering.enrollments.filter(row => row.status !== 'withdrawn').length >= input.course.enrollmentCapacity) {
    throw new Error('COURSE_OFFERING_CAPACITY_FULL');
  }
  const eligibility = evaluateProfessionCourseEnrollmentEligibilityV1({
    character: {
      characterId: input.character.characterId,
      lifeStatus: input.character.lifeStatus,
      currentCareerGrade: input.evidence.currentCareerGrade ?? input.character.currentCareerGrade,
    }, course: input.course, profession: input.profession,
    evidence: input.evidence, nowWorldHours: input.nowWorldHours,
    courseStartAtWorldHours: offering.startsAtWorldHours,
  });
  if (eligibility.status !== 'ELIGIBLE') return { state: input.state, eligibility };
  const nextOffering = {
    ...offering,
    enrollments: [...offering.enrollments, {
      characterId: input.character.characterId,
      lifeStatusAtEnrollment: 'alive' as const,
      enrolledAtWorldHours: input.nowWorldHours,
      status: 'enrolled' as const,
      eligibilityEvidence: {
        ...clone(input.evidence),
        currentCareerGrade: input.evidence.currentCareerGrade ?? input.character.currentCareerGrade,
      },
    }],
  };
  return { state: replaceOffering(input.state, nextOffering), eligibility };
}

export function withdrawProfessionCourseEnrollmentV1(input: {
  state: ProfessionCourseOfferingStateV1; offeringId: string; characterId: string; nowWorldHours: number;
}): ProfessionCourseOfferingStateV1 {
  const offering = findOffering(input.state, input.offeringId);
  if (!validWorldHour(input.nowWorldHours)) throw new Error('COURSE_OFFERING_WORLD_HOUR_INVALID');
  if (input.nowWorldHours >= offering.startsAtWorldHours || offering.status !== 'open') {
    throw new Error('COURSE_OFFERING_WITHDRAWAL_CLOSED');
  }
  const enrollment = findEnrollment(offering, input.characterId);
  if (enrollment.status !== 'enrolled') throw new Error('COURSE_ENROLLMENT_NOT_ACTIVE');
  const next = { ...offering, enrollments: offering.enrollments.map(row =>
    row.characterId === input.characterId ? { ...row, status: 'withdrawn' as const } : row) };
  return replaceOffering(input.state, next);
}

export function startProfessionCourseSessionV1(input: {
  state: ProfessionCourseOfferingStateV1; offeringId: string; sessionId: string; nowWorldHours: number;
}): ProfessionCourseOfferingStateV1 {
  const offering = findOffering(input.state, input.offeringId);
  if (!validWorldHour(input.nowWorldHours)) throw new Error('COURSE_SESSION_WORLD_HOUR_INVALID');
  if (offering.status === 'completed' || offering.status === 'cancelled') throw new Error('COURSE_OFFERING_NOT_ACTIVE');
  const session = offering.sessions.find(row => row.sessionId === input.sessionId);
  if (!session) throw new Error('COURSE_SESSION_NOT_FOUND');
  if (session.status !== 'scheduled' || input.nowWorldHours < session.scheduledStartWorldHours
    || input.nowWorldHours >= session.scheduledEndWorldHours) throw new Error('COURSE_SESSION_START_WINDOW_INVALID');
  const next = {
    ...offering, status: 'in-progress' as const,
    sessions: offering.sessions.map(row => row.sessionId === input.sessionId
      ? { ...row, status: 'in-progress' as const, actualStartWorldHours: input.nowWorldHours } : row),
  };
  return replaceOffering(input.state, next);
}

export function completeProfessionCourseSessionV1(input: {
  state: ProfessionCourseOfferingStateV1; offeringId: string; sessionId: string; nowWorldHours: number;
}): ProfessionCourseOfferingStateV1 {
  const offering = findOffering(input.state, input.offeringId);
  if (!validWorldHour(input.nowWorldHours)) throw new Error('COURSE_SESSION_WORLD_HOUR_INVALID');
  const session = offering.sessions.find(row => row.sessionId === input.sessionId);
  if (!session || session.status !== 'in-progress' || !validWorldHour(session.actualStartWorldHours)
    || input.nowWorldHours <= session.actualStartWorldHours
    || input.nowWorldHours > session.scheduledEndWorldHours) throw new Error('COURSE_SESSION_COMPLETION_WINDOW_INVALID');
  const next = {
    ...offering,
    sessions: offering.sessions.map(row => row.sessionId === input.sessionId
      ? { ...row, status: 'completed' as const, actualEndWorldHours: input.nowWorldHours } : row),
  };
  return replaceOffering(input.state, next);
}

export function recordProfessionCourseAttendanceV1(input: {
  state: ProfessionCourseOfferingStateV1;
  offeringId: string;
  sessionId: string;
  attendance: ProfessionCourseAttendanceRecordV1;
  nowWorldHours: number;
}): ProfessionCourseOfferingStateV1 {
  const offering = findOffering(input.state, input.offeringId);
  if (!validWorldHour(input.nowWorldHours)) throw new Error('COURSE_ATTENDANCE_WORLD_HOUR_INVALID');
  const session = offering.sessions.find(row => row.sessionId === input.sessionId);
  if (!session || session.status !== 'completed' || !validWorldHour(session.actualStartWorldHours)
    || !validWorldHour(session.actualEndWorldHours) || input.nowWorldHours < session.actualEndWorldHours) {
    throw new Error('COURSE_ATTENDANCE_SESSION_NOT_COMPLETED');
  }
  const enrollment = findEnrollment(offering, input.attendance.characterId);
  if (enrollment.status !== 'enrolled') throw new Error('COURSE_ATTENDANCE_STUDENT_NOT_ACTIVE');
  if (!validId(input.attendance.recordedByCharacterId)
    || !offering.instructorCharacterIds.includes(input.attendance.recordedByCharacterId)) {
    throw new Error('COURSE_ATTENDANCE_RECORDED_BY_NOT_INSTRUCTOR');
  }
  if (!validId(input.attendance.attendanceId) || !validWorldHour(input.attendance.attendedStartWorldHours)
    || !validWorldHour(input.attendance.attendedEndWorldHours) || !validWorldHour(input.attendance.recordedAtWorldHours)
    || input.attendance.attendedStartWorldHours < session.actualStartWorldHours
    || input.attendance.attendedEndWorldHours > session.actualEndWorldHours
    || input.attendance.attendedStartWorldHours >= input.attendance.attendedEndWorldHours
    || input.attendance.recordedAtWorldHours < session.actualEndWorldHours
    || input.attendance.recordedAtWorldHours > input.nowWorldHours) {
    throw new Error('COURSE_ATTENDANCE_RECORD_INVALID');
  }
  if (offering.sessions.some(row => row.attendanceRecords.some(record => record.attendanceId === input.attendance.attendanceId))
    || session.attendanceRecords.some(row => row.characterId === input.attendance.characterId)) throw new Error('COURSE_ATTENDANCE_DUPLICATE');
  const next = {
    ...offering, sessions: offering.sessions.map(row => row.sessionId === input.sessionId
      ? { ...row, attendanceRecords: [...row.attendanceRecords, clone(input.attendance)] } : row),
  };
  return replaceOffering(input.state, next);
}

export function recordProfessionCourseAssessmentV1(input: {
  state: ProfessionCourseOfferingStateV1;
  offeringId: string;
  course: ProfessionCourseDefinitionV1;
  assessment: ProfessionCourseAssessmentRecordV1;
  nowWorldHours: number;
}): ProfessionCourseOfferingStateV1 {
  const offering = findOffering(input.state, input.offeringId);
  if (offering.courseDefinitionId !== input.course.id || offering.courseDefinitionVersion !== input.course.definitionVersion) {
    throw new Error('COURSE_OFFERING_EXACT_DEFINITION_MISMATCH');
  }
  if (!validWorldHour(input.nowWorldHours) || !allSessionsCompleted(offering) || input.nowWorldHours < offering.endsAtWorldHours) {
    throw new Error('COURSE_ASSESSMENT_BEFORE_OFFERING_END');
  }
  const enrollment = findEnrollment(offering, input.assessment.characterId);
  if (enrollment.status !== 'enrolled') throw new Error('COURSE_ASSESSMENT_STUDENT_NOT_ACTIVE');
  if (!validId(input.assessment.assessmentId) || !ASSESSMENT_KINDS.has(input.assessment.kind)
    || !['passed', 'failed'].includes(input.assessment.outcome)
    || !Number.isFinite(input.assessment.score) || input.assessment.score < 0 || input.assessment.score > 100
    || !validWorldHour(input.assessment.assessedAtWorldHours)
    || input.assessment.assessedAtWorldHours > input.nowWorldHours
    || !uniqueIds(input.assessment.reviewerCharacterIds)) throw new Error('COURSE_ASSESSMENT_RECORD_INVALID');
  if (input.assessment.assessedAtWorldHours < offering.endsAtWorldHours) {
    throw new Error('COURSE_ASSESSMENT_BEFORE_OFFERING_END');
  }
  if (input.course.assessmentPolicy.required) {
    if (!input.course.assessmentPolicy.allowedAssessmentKinds.includes(input.assessment.kind)
      || input.assessment.reviewerCharacterIds.length < input.course.assessmentPolicy.minimumReviewerCount
      || (input.assessment.outcome === 'passed' && input.assessment.score < input.course.assessmentPolicy.minimumScore)) {
      throw new Error('COURSE_ASSESSMENT_POLICY_NOT_MET');
    }
  }
  if (offering.assessments.some(row => row.characterId === input.assessment.characterId
    || row.assessmentId === input.assessment.assessmentId)) throw new Error('COURSE_ASSESSMENT_DUPLICATE');
  return replaceOffering(input.state, {
    ...offering, assessments: [...offering.assessments, clone(input.assessment)],
  });
}

export function completeProfessionCourseOfferingV1(input: {
  state: ProfessionCourseOfferingStateV1; offeringId: string; nowWorldHours: number;
}): ProfessionCourseOfferingStateV1 {
  const offering = findOffering(input.state, input.offeringId);
  if (!validWorldHour(input.nowWorldHours) || offering.status !== 'in-progress' || !allSessionsCompleted(offering)
    || input.nowWorldHours < offering.endsAtWorldHours) throw new Error('COURSE_OFFERING_NOT_READY_TO_COMPLETE');
  return replaceOffering(input.state, { ...offering, status: 'completed' });
}

export function createProfessionCourseOfferingCompletionReceiptV1(input: {
  state: ProfessionCourseOfferingStateV1;
  offeringId: string;
  characterId: string;
  course: ProfessionCourseDefinitionV1;
  profession: ProfessionDefinitionV1;
  issuedByCharacterId: string;
  receiptId: string;
  requestId: string;
  nowWorldHours: number;
}): ProfessionCourseCompletionReceiptV1 {
  const offering = findOffering(input.state, input.offeringId);
  if (!validWorldHour(input.nowWorldHours) || offering.status !== 'completed' || !allSessionsCompleted(offering)
    || input.nowWorldHours < offering.endsAtWorldHours) throw new Error('COURSE_OFFERING_NOT_COMPLETED');
  if (offering.courseDefinitionId !== input.course.id || offering.courseDefinitionVersion !== input.course.definitionVersion
    || offering.professionDefinitionId !== input.profession.id
    || offering.professionDefinitionVersion !== input.profession.definitionVersion) {
    throw new Error('COURSE_OFFERING_EXACT_DEFINITION_MISMATCH');
  }
  if (!validId(input.characterId)) throw new Error('COURSE_COMPLETION_CHARACTER_ID_INVALID');
  const enrollment = findEnrollment(offering, input.characterId);
  if (enrollment.status !== 'enrolled') throw new Error('COURSE_ENROLLMENT_NOT_ACTIVE');
  if (!offering.instructorCharacterIds.includes(input.issuedByCharacterId)) {
    throw new Error('COURSE_COMPLETION_ISSUER_NOT_INSTRUCTOR');
  }
  const attendedHours = offering.sessions.reduce((total, session) => {
    const attendance = session.attendanceRecords.find(row => row.characterId === input.characterId);
    return total + (attendance ? attendance.attendedEndWorldHours - attendance.attendedStartWorldHours : 0);
  }, 0);
  if (attendedHours < input.course.durationWorldHours) throw new Error('COURSE_COMPLETION_ATTENDANCE_INSUFFICIENT');
  const assessmentRecord = offering.assessments.find(row => row.characterId === input.characterId);
  if (input.course.assessmentPolicy.required && (!assessmentRecord || assessmentRecord.outcome !== 'passed')) {
    throw new Error('COURSE_COMPLETION_ASSESSMENT_NOT_PASSED');
  }
  const assessment: ProfessionCourseCompletionAssessmentV1 | undefined = assessmentRecord?.outcome === 'passed'
    ? {
      assessmentId: assessmentRecord.assessmentId, kind: assessmentRecord.kind, outcome: 'passed',
      score: assessmentRecord.score, assessedAtWorldHours: assessmentRecord.assessedAtWorldHours,
      reviewerCharacterIds: [...assessmentRecord.reviewerCharacterIds],
    } : undefined;
  const completedAtWorldHours = Math.max(...offering.sessions.map(session => session.actualEndWorldHours || 0), assessment?.assessedAtWorldHours || 0);
  return createProfessionCourseCompletionReceiptV1({
    receiptId: input.receiptId, requestId: input.requestId,
    issuedByCharacterId: input.issuedByCharacterId,
    character: {
      characterId: enrollment.characterId,
      lifeStatus: enrollment.lifeStatusAtEnrollment,
      currentCareerGrade: enrollment.eligibilityEvidence.currentCareerGrade,
    },
    course: input.course, profession: input.profession, evidence: enrollment.eligibilityEvidence,
    nowWorldHours: input.nowWorldHours, offeringId: offering.offeringId,
    deliveryMode: offering.deliveryMode, startedAtWorldHours: offering.startsAtWorldHours,
    completedAtWorldHours, attendedHours, instructorCharacterIds: offering.instructorCharacterIds,
    facilityIds: offering.facilityIds, assessment,
  });
}

export function markProfessionCourseEnrollmentCompletedV1(input: {
  state: ProfessionCourseOfferingStateV1;
  offeringId: string;
  characterId: string;
  completionReceiptId: string;
}): ProfessionCourseOfferingStateV1 {
  if (!validId(input.completionReceiptId)) throw new Error('COURSE_COMPLETION_RECEIPT_ID_INVALID');
  const offering = findOffering(input.state, input.offeringId);
  const enrollment = findEnrollment(offering, input.characterId);
  if (offering.status !== 'completed' || enrollment.status !== 'enrolled') {
    throw new Error('COURSE_ENROLLMENT_NOT_READY_TO_CLOSE');
  }
  return replaceOffering(input.state, {
    ...offering, enrollments: offering.enrollments.map(row => row.characterId === input.characterId
      ? { ...row, status: 'completed' as const, completionReceiptId: input.completionReceiptId } : row),
  });
}
