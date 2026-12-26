import { createEmptyProfessionCourseLibraryStateV1, type ProfessionCourseLibraryStateV1 } from './professionCourseCatalog';
import { createEmptyProfessionDefinitionLibraryStateV1, type ProfessionDefinitionLibraryStateV1 } from './professionDefinitionLibrary';
import { createEmptyProfessionCourseOfferingStateV1, validateProfessionCourseOfferingStateV1, type ProfessionCourseOfferingStateV1 } from './professionCourseOfferingRuntime';
import { fingerprintProfessionCourseReferenceSnapshotV1, validateCharacterProfessionCourseCompletionLedgerV1, type ProfessionCourseCompletionReceiptV1 } from './professionCourseCompletionLedger';
import { validateCharacterProfessionCareerProgressionLedgerV1, validateProfessionCareerProgressionForDefinitionV1 } from './professionCareerProgressionRules';
import { resolveProfessionDefinitionSnapshotForJobProfileV1 } from './professionJobProfileRules';

export interface ProfessionCareerCourseReferenceCharacterV1 {
  characterId?: string;
  professionCareerProgressions?: unknown;
  professionCourseCompletionReceipts?: unknown;
}
export interface ProfessionCareerCourseReferenceClosureInputV1 {
  characters: readonly ProfessionCareerCourseReferenceCharacterV1[];
  professionDefinitionLibrary?: ProfessionDefinitionLibraryStateV1;
  professionCourseLibrary?: ProfessionCourseLibraryStateV1;
  offeringState?: ProfessionCourseOfferingStateV1;
  nowWorldHours: number;
}
export interface ProfessionCareerCourseReferenceClosureResultV1 { ok: boolean; errors: string[]; }

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

/**
 * PRE-09/V514 read-only cross-domain closure for V511 receipts, V512 course
 * Offerings/Enrollments and V513 career-grade ledgers. Missing evidence is
 * rejected; this function never repairs, synthesizes or promotes evidence.
 */
export function validateProfessionCareerCourseReferenceClosureV1(
  input: ProfessionCareerCourseReferenceClosureInputV1,
): ProfessionCareerCourseReferenceClosureResultV1 {
  const errors: string[] = [];
  if (!Number.isFinite(input.nowWorldHours) || input.nowWorldHours < 0 || !Array.isArray(input.characters)) {
    return { ok: false, errors: ['PROFESSION_CAREER_COURSE_REFERENCE:INPUT_INVALID'] };
  }
  const professions = input.professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
  const courses = input.professionCourseLibrary || createEmptyProfessionCourseLibraryStateV1();
  const offerings = input.offeringState || createEmptyProfessionCourseOfferingStateV1();
  const characterById = new Map<string, ProfessionCareerCourseReferenceCharacterV1 & { characterId: string }>();
  const validCharacters: Array<ProfessionCareerCourseReferenceCharacterV1 & { characterId: string }> = [];
  for (const character of input.characters) {
    if (!character || typeof character.characterId !== 'string' || !character.characterId.trim()) {
      errors.push('PROFESSION_CAREER_COURSE_REFERENCE:CHARACTER_ID_INVALID');
      continue;
    }
    if (characterById.has(character.characterId)) errors.push('PROFESSION_CAREER_COURSE_REFERENCE:CHARACTER_ID_DUPLICATE:' + character.characterId);
    const validCharacter = character as ProfessionCareerCourseReferenceCharacterV1 & { characterId: string };
    validCharacters.push(validCharacter);
    characterById.set(character.characterId, validCharacter);
  }
  const resolveProfession = (id: string, version: number) => {
    try {
      return Array.isArray(professions.records)
        ? resolveProfessionDefinitionSnapshotForJobProfileV1(professions, id, version) : null;
    } catch { return null; }
  };
  const courseRows = Array.isArray(courses.records) ? courses.records : [];
  const resolveCourse = (id: string, version: number) =>
    courseRows.find(row => row.definition?.id === id && row.definition.definitionVersion === version)?.definition || null;
  let offeringErrors: string[];
  try {
    offeringErrors = validateProfessionCourseOfferingStateV1({
      state: offerings, resolveCourse, resolveProfession, nowWorldHours: input.nowWorldHours,
    });
  } catch (error) {
    offeringErrors = ['OFFERING_VALIDATOR_FAILED:' + String(error)];
  }
  errors.push(...offeringErrors.map(error => 'PROFESSION_CAREER_COURSE_REFERENCE:OFFERING:' + error));
  const offeringRows = Array.isArray(offerings.offerings)
    ? offerings.offerings.filter(row => row && typeof row.offeringId === 'string') : [];
  const offeringById = new Map(offeringRows.map(row => [row.offeringId, row]));
  const receiptByCharacterAndId = new Map<string, ProfessionCourseCompletionReceiptV1>();

  for (const character of validCharacters) {
    if (character.professionCareerProgressions !== undefined) {
      const careerLedger = validateCharacterProfessionCareerProgressionLedgerV1({
        characterId: character.characterId, progressions: character.professionCareerProgressions,
        nowWorldHours: input.nowWorldHours,
      });
      if (!careerLedger.ok) {
        errors.push(...careerLedger.errors.map(error => 'PROFESSION_CAREER_COURSE_REFERENCE:CAREER_LEDGER:' + character.characterId + ':' + error));
      } else for (const progression of careerLedger.progressions) {
        const profession = resolveProfession(progression.professionDefinitionId, progression.professionDefinitionVersion);
        if (!profession) {
          errors.push('PROFESSION_CAREER_COURSE_REFERENCE:CAREER_DEFINITION_NOT_FOUND:' + progression.professionDefinitionId + '@' + progression.professionDefinitionVersion);
          continue;
        }
        errors.push(...validateProfessionCareerProgressionForDefinitionV1({
          progression, profession, nowWorldHours: input.nowWorldHours,
        }).map(error => 'PROFESSION_CAREER_COURSE_REFERENCE:CAREER_DEFINITION:' + character.characterId + ':' + error));
      }
    }
    if (character.professionCourseCompletionReceipts !== undefined) {
      const receiptLedger = validateCharacterProfessionCourseCompletionLedgerV1({
        characterId: character.characterId,
        receipts: character.professionCourseCompletionReceipts as ProfessionCourseCompletionReceiptV1[],
        nowWorldHours: input.nowWorldHours,
      });
      if (!receiptLedger.ok) {
        errors.push(...receiptLedger.errors.map(error => 'PROFESSION_CAREER_COURSE_REFERENCE:COURSE_LEDGER:' + character.characterId + ':' + error));
        continue;
      }
      for (const receipt of receiptLedger.receipts) {
        receiptByCharacterAndId.set(character.characterId + ':' + receipt.receiptId, receipt);
        const course = resolveCourse(receipt.courseId, receipt.courseDefinitionVersion);
        const profession = resolveProfession(receipt.professionDefinitionId, receipt.professionDefinitionVersion);
        if (!course) {
          errors.push('PROFESSION_CAREER_COURSE_REFERENCE:COURSE_DEFINITION_NOT_FOUND:' + receipt.courseId + '@' + receipt.courseDefinitionVersion);
          continue;
        }
        if (!profession) {
          errors.push('PROFESSION_CAREER_COURSE_REFERENCE:COURSE_PROFESSION_NOT_FOUND:' + receipt.professionDefinitionId + '@' + receipt.professionDefinitionVersion);
          continue;
        }
        if (course.professionDefinitionId !== profession.id
          || course.professionDefinitionVersion !== profession.definitionVersion
          || receipt.professionDefinitionId !== course.professionDefinitionId
          || receipt.professionDefinitionVersion !== course.professionDefinitionVersion) {
          errors.push('PROFESSION_CAREER_COURSE_REFERENCE:COURSE_PROFESSION_BINDING_MISMATCH:' + receipt.receiptId);
        }
        if (fingerprintProfessionCourseReferenceSnapshotV1(course) !== receipt.courseDefinitionFingerprint) {
          errors.push('PROFESSION_CAREER_COURSE_REFERENCE:COURSE_FINGERPRINT_MISMATCH:' + receipt.receiptId);
        }
        if (fingerprintProfessionCourseReferenceSnapshotV1(profession) !== receipt.professionDefinitionFingerprint) {
          errors.push('PROFESSION_CAREER_COURSE_REFERENCE:PROFESSION_FINGERPRINT_MISMATCH:' + receipt.receiptId);
        }
        const offering = offeringById.get(receipt.offeringId);
        if (!offering) {
          errors.push('PROFESSION_CAREER_COURSE_REFERENCE:OFFERING_NOT_FOUND:' + receipt.offeringId);
          continue;
        }
        if (offering.status !== 'completed'
          || offering.courseDefinitionId !== receipt.courseId
          || offering.courseDefinitionVersion !== receipt.courseDefinitionVersion
          || offering.professionDefinitionId !== receipt.professionDefinitionId
          || offering.professionDefinitionVersion !== receipt.professionDefinitionVersion
          || !sameIds(offering.instructorCharacterIds, receipt.instructorCharacterIds)
          || !sameIds(offering.facilityIds, receipt.facilityIds)
          || offering.startsAtWorldHours !== receipt.startedAtWorldHours
          || !offering.instructorCharacterIds.includes(receipt.issuedByCharacterId)) {
          errors.push('PROFESSION_CAREER_COURSE_REFERENCE:OFFERING_RECEIPT_MISMATCH:' + receipt.receiptId);
        }
        const enrollment = offering.enrollments.find(row => row.characterId === character.characterId);
        if (!enrollment || enrollment.status !== 'completed' || enrollment.completionReceiptId !== receipt.receiptId) {
          errors.push('PROFESSION_CAREER_COURSE_REFERENCE:ENROLLMENT_RECEIPT_MISMATCH:' + receipt.receiptId);
        }
        const assessmentRecord = offering.assessments.find(row => row.characterId === character.characterId);
        if (course.assessmentPolicy.required
          && (!receipt.assessment || !assessmentRecord || assessmentRecord.outcome !== 'passed')) {
          errors.push('PROFESSION_CAREER_COURSE_REFERENCE:REQUIRED_ASSESSMENT_MISSING:' + receipt.receiptId);
        }
        if (receipt.assessment && (!assessmentRecord
          || assessmentRecord.assessmentId !== receipt.assessment.assessmentId
          || assessmentRecord.kind !== receipt.assessment.kind
          || assessmentRecord.score !== receipt.assessment.score
          || assessmentRecord.outcome !== 'passed'
          || assessmentRecord.assessedAtWorldHours !== receipt.assessment.assessedAtWorldHours
          || !sameIds(assessmentRecord.reviewerCharacterIds, receipt.assessment.reviewerCharacterIds))) {
          errors.push('PROFESSION_CAREER_COURSE_REFERENCE:ASSESSMENT_RECEIPT_MISMATCH:' + receipt.receiptId);
        }
        const attendanceHours = offering.sessions.reduce((total, session) => {
          const record = session.attendanceRecords.find(row => row.characterId === character.characterId);
          return total + (record ? record.attendedEndWorldHours - record.attendedStartWorldHours : 0);
        }, 0);
        const completedAt = Math.max(...offering.sessions.map(session => session.actualEndWorldHours || 0),
          receipt.assessment?.assessedAtWorldHours || 0);
        if (Math.abs(attendanceHours - receipt.attendedHours) > 1e-9 || completedAt !== receipt.completedAtWorldHours) {
          errors.push('PROFESSION_CAREER_COURSE_REFERENCE:COMPLETION_EVIDENCE_MISMATCH:' + receipt.receiptId);
        }
        if (!characterById.has(receipt.issuedByCharacterId)
          || receipt.instructorCharacterIds.some(id => !characterById.has(id))
          || receipt.assessment?.reviewerCharacterIds.some(id => !characterById.has(id))) {
          errors.push('PROFESSION_CAREER_COURSE_REFERENCE:RECEIPT_CHARACTER_REFERENCE_MISSING:' + receipt.receiptId);
        }
      }
    }
  }

  for (const offering of offerings.offerings) {
    if (!characterById.has(offering.createdByCharacterId)
      || offering.instructorCharacterIds.some(id => !characterById.has(id))) {
      errors.push('PROFESSION_CAREER_COURSE_REFERENCE:OFFERING_STAFF_REFERENCE_MISSING:' + offering.offeringId);
    }
    for (const enrollment of offering.enrollments) {
      if (!characterById.has(enrollment.characterId)) errors.push('PROFESSION_CAREER_COURSE_REFERENCE:ENROLLMENT_CHARACTER_MISSING:' + offering.offeringId + ':' + enrollment.characterId);
      if (enrollment.status === 'completed') {
        const receipt = receiptByCharacterAndId.get(enrollment.characterId + ':' + String(enrollment.completionReceiptId || ''));
        if (!receipt || receipt.offeringId !== offering.offeringId) {
          errors.push('PROFESSION_CAREER_COURSE_REFERENCE:COMPLETED_ENROLLMENT_WITHOUT_RECEIPT:' + offering.offeringId + ':' + enrollment.characterId);
        }
      }
    }
    for (const session of offering.sessions) for (const attendance of session.attendanceRecords) {
      if (!characterById.has(attendance.characterId) || !characterById.has(attendance.recordedByCharacterId)) {
        errors.push('PROFESSION_CAREER_COURSE_REFERENCE:ATTENDANCE_CHARACTER_MISSING:' + offering.offeringId + ':' + attendance.attendanceId);
      }
    }
    for (const assessment of offering.assessments) {
      if (!characterById.has(assessment.characterId) || assessment.reviewerCharacterIds.some(id => !characterById.has(id))) {
        errors.push('PROFESSION_CAREER_COURSE_REFERENCE:ASSESSMENT_CHARACTER_MISSING:' + offering.offeringId + ':' + assessment.assessmentId);
      }
    }
  }
  const uniqueErrors = [...new Set(errors)];
  return { ok: uniqueErrors.length === 0, errors: uniqueErrors };
}
