import type { Character, Country } from '../types';
import './v493ModelExtensions';
import './v511ModelExtensions';
import './v213ModelExtensions';
import {
  resolveCurrentProfessionDefinitionCatalogV1,
  type ProfessionDefinitionLibraryStateV1,
} from './professionDefinitionLibrary';
import type { ProfessionDefinitionV1 } from './professionDefinitionCatalog';
import {
  resolveCurrentProfessionQualificationCatalogV1,
  type ProfessionQualificationLibraryStateV1,
} from './professionQualificationLibrary';
import {
  evaluateProfessionQualificationEvidenceV1,
  resolveProfessionQualificationCredentialStatusV1,
  type ProfessionQualificationDefinitionV1,
  type ProfessionQualificationEvidenceSnapshotV1,
  type ProfessionQualificationIssuerSnapshotV1,
  type ProfessionQualificationEvaluationV1,
} from './professionQualificationRules';
import {
  resolveCharacterProfessionCareerProgressionV1,
  resolveProfessionSkillNodeEvidenceV1,
} from './professionCareerProgressionRules';
import {
  validateCharacterProfessionCredentialLedgerV1,
} from './professionQualificationCharacterLedger';
import {
  resolveCurrentProfessionQualificationIssuerRegistryV1,
  resolveProfessionQualificationIssuerSnapshotV1,
  validateProfessionQualificationIssuerRegistryStateV1,
  type ProfessionQualificationIssuerRegistryStateV1,
} from './professionQualificationIssuerRegistry';
import {
  toProfessionQualificationAssessmentEvidenceV1,
  validateProfessionQualificationAssessmentLedgerV1,
  type ProfessionQualificationAssessmentLedgerContextV1,
  type ProfessionQualificationAssessmentLedgerStateV1,
} from './professionQualificationAssessmentLedger';
import {
  fingerprintProfessionCourseReferenceSnapshotV1,
  validateCharacterProfessionCourseCompletionLedgerV1,
  type ProfessionCourseCompletionReceiptV1,
} from './professionCourseCompletionLedger';
import {
  validateProfessionCourseLibraryStateV1,
  type ProfessionCourseLibraryStateV1,
} from './professionCourseCatalog';
import {
  validateProfessionCareerCourseReferenceClosureV1,
} from './professionCareerCourseReferenceClosure';
import type { ProfessionCourseOfferingStateV1 } from './professionCourseOfferingRuntime';
import {
  resolveProfessionBookStudyEvidenceV1,
  type ProfessionBookStudyReceiptContextV1,
  type ProfessionBookStudyReceiptLedgerStateV1,
} from './professionBookStudyReceiptLedger';
import type { ProfessionBookLibraryStateV1 } from './professionBookCatalog';
import type { ProfessionBookItemBindingStateV1 } from './professionBookItemBindingRules';

export type ProfessionQualificationEvidenceResolutionV1 =
  | {
      status: 'ELIGIBLE';
      characterId: string;
      profession: ProfessionDefinitionV1;
      qualification: ProfessionQualificationDefinitionV1;
      issuer: ProfessionQualificationIssuerSnapshotV1;
      evidence: ProfessionQualificationEvidenceSnapshotV1;
      existingCredentials: NonNullable<Character['professionQualificationCredentials']>;
      evaluation: ProfessionQualificationEvaluationV1;
      errors: [];
    }
  | {
      status: 'BLOCKED' | 'CONFLICT' | 'UNKNOWN';
      characterId: string;
      professionId: string;
      qualificationId: string;
      evidence?: ProfessionQualificationEvidenceSnapshotV1;
      issuer?: ProfessionQualificationIssuerSnapshotV1;
      evaluation?: ProfessionQualificationEvaluationV1;
      errors: string[];
    };

export interface ResolveProfessionQualificationEvidenceInputV1 {
  character: Character;
  characters: readonly Character[];
  countries: readonly Country[];
  professionDefinitionLibrary: ProfessionDefinitionLibraryStateV1;
  professionQualificationLibrary: ProfessionQualificationLibraryStateV1;
  professionCourseLibrary?: ProfessionCourseLibraryStateV1;
  professionCourseOfferingState?: ProfessionCourseOfferingStateV1;
  professionBookLibrary?: ProfessionBookLibraryStateV1;
  professionBookItemBindingState?: ProfessionBookItemBindingStateV1;
  professionBookStudyReceiptLedger?: ProfessionBookStudyReceiptLedgerStateV1;
  professionQualificationIssuerRegistry: ProfessionQualificationIssuerRegistryStateV1;
  professionQualificationAssessmentLedger?: ProfessionQualificationAssessmentLedgerStateV1;
  professionDefinitionId: string;
  qualificationId: string;
  issuerId: string;
  nowWorldHours: number;
}

type SourceFailure = { status: 'UNKNOWN' | 'CONFLICT' | 'BLOCKED'; errors: string[] };

function failure(
  status: SourceFailure['status'],
  characterId: string,
  professionId: string,
  qualificationId: string,
  errors: string[],
): ProfessionQualificationEvidenceResolutionV1 {
  return { status, characterId, professionId, qualificationId, errors: [...new Set(errors)] };
}

function validId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,159}$/u.test(value);
}

function resolveSkillEvidence(
  character: Character,
  profession: ProfessionDefinitionV1,
  qualification: ProfessionQualificationDefinitionV1,
): { evidence: ProfessionQualificationEvidenceSnapshotV1['skillEvidence']; failure?: SourceFailure } {
  const evidence: ProfessionQualificationEvidenceSnapshotV1['skillEvidence'] = [];
  if (!qualification.skillRequirements.length) return { evidence };
  if (!Array.isArray(character.skills)) {
    return { evidence, failure: { status: 'UNKNOWN', errors: ['PROFESSION_QUALIFICATION_SKILLS_NOT_MATERIALIZED'] } };
  }
  for (const requirement of qualification.skillRequirements) {
    const candidates = profession.skillTree.nodes.filter(node =>
      requirement.skillNodeId
        ? node.nodeId === requirement.skillNodeId
        : node.skillCategory === requirement.skillCategory
          && node.skillSubCategory === requirement.skillSubCategory);
    if (candidates.length !== 1) {
      return { evidence, failure: { status: candidates.length ? 'UNKNOWN' : 'CONFLICT',
        errors: [candidates.length
          ? 'PROFESSION_QUALIFICATION_SKILL_NODE_AMBIGUOUS:' + requirement.skillSubCategory
          : 'PROFESSION_QUALIFICATION_SKILL_NODE_NOT_IN_PROFESSION:' + requirement.skillSubCategory] } };
    }
    const node = candidates[0];
    if (node.skillCategory !== requirement.skillCategory
      || node.skillSubCategory !== requirement.skillSubCategory) {
      return { evidence, failure: { status: 'CONFLICT',
        errors: ['PROFESSION_QUALIFICATION_SKILL_NODE_BINDING_MISMATCH:' + requirement.skillSubCategory] } };
    }
    const resolution = resolveProfessionSkillNodeEvidenceV1(character, {
      ...node,
      minimumSkillTier: Math.max(node.minimumSkillTier, requirement.minimumSkillTier),
    });
    if (resolution.status !== 'ok') {
      return { evidence, failure: {
        status: resolution.status === 'unknown' ? 'UNKNOWN' : 'BLOCKED',
        errors: ['PROFESSION_QUALIFICATION_SKILL_EVIDENCE_' + resolution.status.toUpperCase() + ':' + node.nodeId],
      } };
    }
    evidence.push({
      skillId: resolution.evidence.skillId,
      skillNodeId: node.nodeId,
      skillCategory: node.skillCategory,
      skillSubCategory: node.skillSubCategory,
      tier: resolution.evidence.skillTier,
    });
  }
  return { evidence };
}

function resolveCourseEvidence(input: ResolveProfessionQualificationEvidenceInputV1 & {
  profession: ProfessionDefinitionV1;
  qualification: ProfessionQualificationDefinitionV1;
}): {
  completedCourses: ProfessionQualificationEvidenceSnapshotV1['completedCourses'];
  practiceHours: number;
  failure?: SourceFailure;
} {
  const raw = input.character.professionCourseCompletionReceipts;
  const needsCourseSource = input.qualification.requiredCourseIds.length > 0
    || input.qualification.minimumPracticeHours > 0;
  if (raw === undefined) {
    return needsCourseSource
      ? { completedCourses: [], practiceHours: 0, failure: {
          status: 'UNKNOWN', errors: ['PROFESSION_QUALIFICATION_COURSE_RECEIPTS_NOT_MATERIALIZED'],
        } }
      : { completedCourses: [], practiceHours: 0 };
  }
  if (!Array.isArray(raw)) {
    return { completedCourses: [], practiceHours: 0, failure: {
      status: 'CONFLICT', errors: ['PROFESSION_QUALIFICATION_COURSE_RECEIPTS_INVALID'],
    } };
  }
  const receipts = raw as ProfessionCourseCompletionReceiptV1[];
  const ledger = validateCharacterProfessionCourseCompletionLedgerV1({
    characterId: input.character.characterId || '',
    receipts,
    nowWorldHours: input.nowWorldHours,
  });
  if (!ledger.ok) {
    return { completedCourses: [], practiceHours: 0, failure: { status: 'CONFLICT', errors: ledger.errors } };
  }
  if (!receipts.length) return { completedCourses: [], practiceHours: 0 };
  if (!input.professionCourseLibrary || !input.professionCourseOfferingState) {
    return { completedCourses: [], practiceHours: 0, failure: {
      status: 'UNKNOWN', errors: ['PROFESSION_QUALIFICATION_COURSE_REFERENCE_STATE_NOT_MATERIALIZED'],
    } };
  }
  const courseErrors = validateProfessionCourseLibraryStateV1(
    input.professionCourseLibrary, input.professionDefinitionLibrary,
  );
  if (courseErrors.length) {
    return { completedCourses: [], practiceHours: 0, failure: { status: 'CONFLICT', errors: courseErrors } };
  }
  const closure = validateProfessionCareerCourseReferenceClosureV1({
    characters: input.characters,
    professionDefinitionLibrary: input.professionDefinitionLibrary,
    professionCourseLibrary: input.professionCourseLibrary,
    offeringState: input.professionCourseOfferingState,
    nowWorldHours: input.nowWorldHours,
  });
  if (!closure.ok) {
    return { completedCourses: [], practiceHours: 0, failure: {
      status: 'CONFLICT', errors: closure.errors,
    } };
  }

  const courseEvidence = new Map<string, ProfessionQualificationEvidenceSnapshotV1['completedCourses'][number]>();
  const practicalIntervals: Array<{ start: number; end: number; receiptId: string }> = [];
  let practiceHours = 0;
  for (const receipt of receipts) {
    if (receipt.professionDefinitionId !== input.profession.id) continue;
    const courseRecord = input.professionCourseLibrary.records.find(row =>
      row.definition.id === receipt.courseId
      && row.definition.definitionVersion === receipt.courseDefinitionVersion);
    const professionRecord = input.professionDefinitionLibrary.records.find(row =>
      row.definition.id === receipt.professionDefinitionId
      && row.definition.definitionVersion === receipt.professionDefinitionVersion);
    if (!courseRecord || !professionRecord
      || fingerprintProfessionCourseReferenceSnapshotV1(courseRecord.definition) !== receipt.courseDefinitionFingerprint
      || fingerprintProfessionCourseReferenceSnapshotV1(professionRecord.definition) !== receipt.professionDefinitionFingerprint
      || courseRecord.definition.professionDefinitionId !== receipt.professionDefinitionId
      || courseRecord.definition.professionDefinitionVersion !== receipt.professionDefinitionVersion
      || !courseRecord.definition.deliveryModes.includes(receipt.deliveryMode)) {
      return { completedCourses: [], practiceHours: 0, failure: {
        status: 'CONFLICT', errors: ['PROFESSION_QUALIFICATION_COURSE_PINNED_REFERENCE_MISMATCH:' + receipt.receiptId],
      } };
    }
    const existing = courseEvidence.get(receipt.courseId);
    if (!existing || receipt.completedAtWorldHours > existing.completedAtWorldHours) {
      courseEvidence.set(receipt.courseId, {
        courseId: receipt.courseId,
        completionReceiptId: receipt.receiptId,
        completedAtWorldHours: receipt.completedAtWorldHours,
        courseVersion: receipt.courseDefinitionVersion,
      });
    }
    // Only a course explicitly defined as practical and delivered in practical
    // mode contributes verified practice hours. Classroom/workshop/remote hours,
    // planned duration and point-in-time work-shift attendance are not practice.
    if (courseRecord.definition.courseKind !== 'practical' || receipt.deliveryMode !== 'practical') continue;
    const offering = input.professionCourseOfferingState.offerings.find(row => row.offeringId === receipt.offeringId);
    const enrollment = offering?.enrollments.find(row => row.characterId === input.character.characterId);
    if (!offering || !enrollment || enrollment.status !== 'completed'
      || enrollment.completionReceiptId !== receipt.receiptId) {
      return { completedCourses: [], practiceHours: 0, failure: {
        status: 'CONFLICT', errors: ['PROFESSION_QUALIFICATION_PRACTICAL_OFFERING_RECEIPT_MISMATCH:' + receipt.receiptId],
      } };
    }
    const intervals = offering.sessions.flatMap(session => session.attendanceRecords
      .filter(row => row.characterId === input.character.characterId)
      .map(row => ({ start: row.attendedStartWorldHours, end: row.attendedEndWorldHours })));
    const attendedHours = intervals.reduce((sum, row) => sum + row.end - row.start, 0);
    if (Math.abs(attendedHours - receipt.attendedHours) > 1e-8) {
      return { completedCourses: [], practiceHours: 0, failure: {
        status: 'CONFLICT', errors: ['PROFESSION_QUALIFICATION_PRACTICAL_HOURS_RECEIPT_MISMATCH:' + receipt.receiptId],
      } };
    }
    for (const interval of intervals) practicalIntervals.push({
      ...interval, receiptId: receipt.receiptId,
    });
    practiceHours += attendedHours;
  }
  practicalIntervals.sort((a, b) => a.start - b.start || a.end - b.end || a.receiptId.localeCompare(b.receiptId));
  for (let index = 1; index < practicalIntervals.length; index += 1) {
    if (practicalIntervals[index].start < practicalIntervals[index - 1].end) {
      return { completedCourses: [], practiceHours: 0, failure: {
        status: 'CONFLICT', errors: ['PROFESSION_QUALIFICATION_PRACTICAL_ATTENDANCE_OVERLAP'],
      } };
    }
  }
  return {
    completedCourses: [...courseEvidence.values()].sort((a, b) => a.courseId.localeCompare(b.courseId)),
    practiceHours,
  };
}

/**
 * Builds the only evidence snapshot accepted by the qualification issuance
 * service. Every field is derived from the authoritative Character/World
 * ledgers and exact catalog references; no caller-provided evidence is trusted.
 */
export function resolveProfessionQualificationEvidenceV1(
  input: ResolveProfessionQualificationEvidenceInputV1,
): ProfessionQualificationEvidenceResolutionV1 {
  const characterId = input?.character?.characterId || '';
  const professionId = input?.professionDefinitionId || '';
  const qualificationId = input?.qualificationId || '';
  const identity = { characterId, professionId, qualificationId };
  if (!validId(characterId) || !validId(professionId) || !validId(qualificationId)
    || !validId(input?.issuerId) || !Number.isFinite(input?.nowWorldHours) || input.nowWorldHours < 0
    || !Array.isArray(input?.characters) || !Array.isArray(input?.countries)) {
    return failure('CONFLICT', characterId, professionId, qualificationId, ['PROFESSION_QUALIFICATION_EVIDENCE_INPUT_INVALID']);
  }
  const characterMatches = input.characters.filter(row => row.characterId === characterId);
  if (characterMatches.length !== 1 || characterMatches[0] !== input.character) {
    return failure('CONFLICT', characterId, professionId, qualificationId, ['PROFESSION_QUALIFICATION_EVIDENCE_CHARACTER_SNAPSHOT_MISMATCH']);
  }

  let profession: ProfessionDefinitionV1;
  let qualification: ProfessionQualificationDefinitionV1;
  try {
    profession = resolveCurrentProfessionDefinitionCatalogV1(input.professionDefinitionLibrary)
      .find(row => row.id === professionId)!;
    if (!profession) return failure('BLOCKED', characterId, professionId, qualificationId, ['PROFESSION_QUALIFICATION_PROFESSION_NOT_FOUND']);
    qualification = resolveCurrentProfessionQualificationCatalogV1(
      input.professionQualificationLibrary,
      resolveCurrentProfessionDefinitionCatalogV1(input.professionDefinitionLibrary),
    ).find(row => row.id === qualificationId)!;
    if (!qualification) return failure('BLOCKED', characterId, professionId, qualificationId, ['PROFESSION_QUALIFICATION_DEFINITION_NOT_FOUND']);
  } catch (error) {
    return failure('CONFLICT', characterId, professionId, qualificationId, [
      'PROFESSION_QUALIFICATION_CATALOG_INVALID:' + String(error),
    ]);
  }
  if (profession.lifecycle !== 'active' || qualification.lifecycle !== 'active'
    || qualification.professionDefinitionId !== profession.id) {
    return failure('BLOCKED', characterId, professionId, qualificationId, ['PROFESSION_QUALIFICATION_CONTEXT_NOT_ACTIVE_OR_LINKED']);
  }

  // PRE-09 qualification issuance requires explicit living-person evidence.
  // Legacy Character records without lifeStatus remain UNKNOWN, not implicitly alive.
  if (input.character.lifeStatus === undefined) {
    return failure('UNKNOWN', characterId, professionId, qualificationId, [
      'PROFESSION_QUALIFICATION_CHARACTER_LIFE_STATUS_NOT_MATERIALIZED',
    ]);
  }
  if (input.character.lifeStatus !== 'alive') {
    return failure('BLOCKED', characterId, professionId, qualificationId, [
      'PROFESSION_QUALIFICATION_CHARACTER_NOT_ALIVE',
    ]);
  }
  // Career-tier eligibility is derived from the exact-version progression
  // record; a caller-supplied tier is not authoritative evidence.
  const careerProgression = resolveCharacterProfessionCareerProgressionV1(
    input.character, profession.id, profession.definitionVersion,
  );
  if (qualification.minimumCareerTier !== undefined && !careerProgression) {
    return failure('UNKNOWN', characterId, professionId, qualificationId, [
      'PROFESSION_QUALIFICATION_CAREER_PROGRESSION_NOT_MATERIALIZED',
    ]);
  }
  const evaluationCharacter = {
    characterId,
    gender: input.character.gender,
    lifeStatus: input.character.lifeStatus,
    ...(careerProgression ? { currentCareerTier: careerProgression.currentCareerGrade } : {}),
  };

  const issuerErrors = validateProfessionQualificationIssuerRegistryStateV1(
    input.professionQualificationIssuerRegistry, input.countries,
  );
  if (issuerErrors.length) return failure('CONFLICT', characterId, professionId, qualificationId, issuerErrors);
  const issuerProjection = resolveCurrentProfessionQualificationIssuerRegistryV1(
    input.professionQualificationIssuerRegistry, input.countries,
  ).find(row => row.issuerId === input.issuerId);
  if (!issuerProjection) return failure('BLOCKED', characterId, professionId, qualificationId, ['PROFESSION_QUALIFICATION_ISSUER_NOT_REGISTERED']);
  let issuer: ProfessionQualificationIssuerSnapshotV1;
  try {
    issuer = resolveProfessionQualificationIssuerSnapshotV1(
      input.professionQualificationIssuerRegistry, input.countries, input.issuerId, issuerProjection.issuerKind,
    );
  } catch (error) {
    return failure('BLOCKED', characterId, professionId, qualificationId, ['PROFESSION_QUALIFICATION_ISSUER_UNAVAILABLE:' + String(error)]);
  }

  if (!input.professionQualificationAssessmentLedger) {
    return failure('UNKNOWN', characterId, professionId, qualificationId, ['PROFESSION_QUALIFICATION_ASSESSMENT_LEDGER_NOT_MATERIALIZED']);
  }
  const assessmentContext: ProfessionQualificationAssessmentLedgerContextV1 = {
    countries: input.countries,
    characters: input.characters,
    professionDefinitionLibrary: input.professionDefinitionLibrary,
    professionQualificationLibrary: input.professionQualificationLibrary,
    professionQualificationIssuerRegistry: input.professionQualificationIssuerRegistry,
  };
  const assessmentErrors = validateProfessionQualificationAssessmentLedgerV1(
    input.professionQualificationAssessmentLedger, assessmentContext,
  );
  if (assessmentErrors.length) return failure('CONFLICT', characterId, professionId, qualificationId, assessmentErrors);
  const assessments = input.professionQualificationAssessmentLedger.records
    .filter(row => row.candidateCharacterId === characterId
      && row.qualificationId === qualificationId
      && row.qualificationDefinitionVersion === qualification.definitionVersion
      && row.professionDefinitionId === professionId
      && row.professionDefinitionVersion === profession.definitionVersion
      && row.issuerId === input.issuerId
      && row.issuerVersion === issuerProjection.version
      && row.issuerStatus === issuerProjection.status
      && row.assessedAtWorldHours <= input.nowWorldHours)
    .sort((a, b) => b.assessedAtWorldHours - a.assessedAtWorldHours || b.revision - a.revision);
  if (!assessments.length) {
    return failure('UNKNOWN', characterId, professionId, qualificationId, ['PROFESSION_QUALIFICATION_ASSESSMENT_EVIDENCE_NOT_FOUND']);
  }

  const skillResult = resolveSkillEvidence(input.character, profession, qualification);
  if (skillResult.failure) return failure(skillResult.failure.status, characterId, professionId, qualificationId, skillResult.failure.errors);

  const courseResult = resolveCourseEvidence({ ...input, profession, qualification });
  if (courseResult.failure) return failure(courseResult.failure.status, characterId, professionId, qualificationId, courseResult.failure.errors);

  let completedBooks: ProfessionQualificationEvidenceSnapshotV1['completedBooks'] = [];
  if (qualification.requiredBookIds.length) {
    if (!input.professionBookStudyReceiptLedger || !input.professionBookLibrary
      || !input.professionBookItemBindingState) {
      return failure('UNKNOWN', characterId, professionId, qualificationId, ['PROFESSION_QUALIFICATION_BOOK_STUDY_SOURCE_NOT_MATERIALIZED']);
    }
    const bookContext: ProfessionBookStudyReceiptContextV1 = {
      bookItemBindingState: input.professionBookItemBindingState,
      bookLibrary: input.professionBookLibrary,
      professionLibrary: input.professionDefinitionLibrary,
    };
    const bookResult = resolveProfessionBookStudyEvidenceV1({
      state: input.professionBookStudyReceiptLedger,
      context: bookContext,
      characterId,
      professionDefinitionId: professionId,
      requiredBookIds: qualification.requiredBookIds,
      nowWorldHours: input.nowWorldHours,
    });
    if (bookResult.status === 'CONFLICT') return failure('CONFLICT', characterId, professionId, qualificationId, bookResult.reasons);
    if (bookResult.status === 'UNKNOWN') return failure('UNKNOWN', characterId, professionId, qualificationId, bookResult.reasons);
    completedBooks = bookResult.evidence;
  }

  const rawCredentials = input.character.professionQualificationCredentials;
  if (rawCredentials === undefined && qualification.prerequisiteQualificationIds.length) {
    return failure('UNKNOWN', characterId, professionId, qualificationId, ['PROFESSION_QUALIFICATION_PREREQUISITE_LEDGER_NOT_MATERIALIZED']);
  }
  const existingCredentials = rawCredentials === undefined ? [] : rawCredentials;
  const credentialLedger = validateCharacterProfessionCredentialLedgerV1({
    characterId, credentials: existingCredentials, nowWorldHours: input.nowWorldHours,
  });
  if (!credentialLedger.ok) return failure('CONFLICT', characterId, professionId, qualificationId, credentialLedger.errors);
  const prerequisiteCredentialIds: string[] = [];
  for (const prerequisiteId of qualification.prerequisiteQualificationIds) {
    const active = credentialLedger.credentials.filter(row => row.qualificationId === prerequisiteId
      && resolveProfessionQualificationCredentialStatusV1(row, input.nowWorldHours) === 'active');
    if (active.length > 1) return failure('CONFLICT', characterId, professionId, qualificationId, ['PROFESSION_QUALIFICATION_PREREQUISITE_CREDENTIAL_AMBIGUOUS:' + prerequisiteId]);
    if (active.length === 1) prerequisiteCredentialIds.push(active[0].credentialId);
  }

  const evidence: ProfessionQualificationEvidenceSnapshotV1 = {
    skillEvidence: skillResult.evidence,
    completedCourses: courseResult.completedCourses,
    completedBooks,
    practiceHours: courseResult.practiceHours,
    assessment: toProfessionQualificationAssessmentEvidenceV1(assessments[0]),
    prerequisiteCredentialIds,
  };
  const evaluation = evaluateProfessionQualificationEvidenceV1({
    definition: qualification,
    profession,
    character: evaluationCharacter,
    issuer,
    evidence,
    existingCredentials: credentialLedger.credentials,
    nowWorldHours: input.nowWorldHours,
  });
  return evaluation.ok
    ? {
        status: 'ELIGIBLE', characterId, profession, qualification, issuer,
        evidence, existingCredentials: credentialLedger.credentials, evaluation, errors: [],
      }
    : {
        status: 'BLOCKED', ...identity, evidence, issuer, evaluation, errors: evaluation.errors,
      };
}
