import { ABILITY_CATEGORY_CATALOG } from './abilityCatalog';
import {
  isFemaleOnlyProfessionV1,
  validateProfessionDefinitionTextV1,
  validateProfessionDefinitionV1,
  type ProfessionDefinitionV1,
  type ProfessionSkillCategoryV1,
} from './professionDefinitionCatalog';

export type ProfessionQualificationKindV1 =
  | 'entry'
  | 'career-grade'
  | 'specialization'
  | 'professional-license';

export type ProfessionQualificationLifecycleV1 = 'draft' | 'proposed' | 'active' | 'retired';
export type ProfessionQualificationIssuerKindV1 = 'school' | 'faction' | 'government' | 'independent-board';
export type ProfessionQualificationAssessmentKindV1 = 'written-exam' | 'practical-exam' | 'portfolio-review' | 'competency-review';

export interface ProfessionQualificationSkillRequirementV1 {
  skillCategory: ProfessionSkillCategoryV1;
  skillSubCategory: string;
  minimumSkillTier: number;
  skillNodeId?: string;
}

export interface ProfessionQualificationIssuerPolicyV1 {
  allowedIssuerKinds: ProfessionQualificationIssuerKindV1[];
  /** Empty means any issuer of an allowed kind; non-empty is an exact issuer allow-list. */
  authorizedIssuerIds: string[];
  requiresAccreditedIssuer: boolean;
}

export interface ProfessionQualificationAssessmentPolicyV1 {
  allowedAssessmentKinds: ProfessionQualificationAssessmentKindV1[];
  minimumScore: number;
  minimumReviewerCount: 1 | 2 | 3;
}

export type ProfessionQualificationValidityPolicyV1 =
  | { kind: 'permanent' }
  | { kind: 'duration'; durationWorldHours: number };

export interface ProfessionQualificationDefinitionV1 {
  schemaVersion: 1;
  definitionVersion: number;
  id: string;
  displayName: string;
  description: string;
  lifecycle: ProfessionQualificationLifecycleV1;
  professionDefinitionId: string;
  kind: ProfessionQualificationKindV1;
  minimumCareerTier?: number;
  skillRequirements: ProfessionQualificationSkillRequirementV1[];
  prerequisiteQualificationIds: string[];
  requiredCourseIds: string[];
  requiredBookIds: string[];
  minimumPracticeHours: number;
  assessmentPolicy: ProfessionQualificationAssessmentPolicyV1;
  issuerPolicy: ProfessionQualificationIssuerPolicyV1;
  validityPolicy: ProfessionQualificationValidityPolicyV1;
  renewalPolicy: {
    allowed: boolean;
    minimumAssessmentScore: number;
    requiredCourseIds: string[];
  };
  provenance: {
    sourceKind: 'system-seed' | 'player-authored' | 'world-evolution' | 'ai-proposal';
    sourceId: string;
    createdUnderSchemaVersion: 1;
  };
}

export interface ProfessionQualificationSkillEvidenceV1 {
  /** Stable Character skill ID when resolved from a live Character; legacy snapshots may store the node ID here. */
  skillId: string;
  /** Exact node in the pinned Profession skill tree; optional for backward compatibility. */
  skillNodeId?: string;
  skillCategory: ProfessionSkillCategoryV1;
  skillSubCategory: string;
  tier: number;
}

export interface ProfessionQualificationCourseEvidenceV1 {
  courseId: string;
  completionReceiptId: string;
  completedAtWorldHours: number;
  courseVersion: number;
}

export interface ProfessionQualificationBookEvidenceV1 {
  bookId: string;
  studyReceiptId: string;
  completedAtWorldHours: number;
  abilityId: string;
}

export interface ProfessionQualificationAssessmentEvidenceV1 {
  assessmentId: string;
  kind: ProfessionQualificationAssessmentKindV1;
  outcome: 'passed' | 'failed';
  score: number;
  assessedAtWorldHours: number;
  reviewerIds: string[];
}

export interface ProfessionQualificationEvidenceSnapshotV1 {
  skillEvidence: ProfessionQualificationSkillEvidenceV1[];
  completedCourses: ProfessionQualificationCourseEvidenceV1[];
  completedBooks: ProfessionQualificationBookEvidenceV1[];
  practiceHours: number;
  assessment: ProfessionQualificationAssessmentEvidenceV1;
  prerequisiteCredentialIds: string[];
}

export interface ProfessionQualificationIssuerSnapshotV1 {
  kind: ProfessionQualificationIssuerKindV1;
  issuerId: string;
  displayName: string;
  accredited: boolean;
}

export interface ProfessionQualificationCredentialV1 {
  schemaVersion: 1;
  credentialId: string;
  characterId: string;
  characterGenderAtIssue: string;
  careerTierAtIssue?: number;
  qualificationId: string;
  qualificationDefinitionVersion: number;
  professionDefinitionId: string;
  professionDefinitionVersion: number;
  issuer: ProfessionQualificationIssuerSnapshotV1;
  issuedAtWorldHours: number;
  expiresAtWorldHours?: number;
  status: 'active' | 'revoked';
  evidence: ProfessionQualificationEvidenceSnapshotV1;
  evidenceFingerprint: string;
  requestId: string;
  issuedByCharacterId: string;
  revokedAtWorldHours?: number;
  revokedByCharacterId?: string;
  revocationReason?: string;
  revocationRequestId?: string;
}

export interface EvaluateProfessionQualificationInputV1 {
  definition: ProfessionQualificationDefinitionV1;
  profession: ProfessionDefinitionV1;
  character: {
    characterId: string;
    gender: string;
    lifeStatus: string;
    currentCareerTier?: number;
  };
  issuer: ProfessionQualificationIssuerSnapshotV1;
  evidence: ProfessionQualificationEvidenceSnapshotV1;
  existingCredentials: readonly ProfessionQualificationCredentialV1[];
  nowWorldHours: number;
}

export interface ProfessionQualificationEvaluationV1 {
  ok: boolean;
  errors: string[];
  evidenceFingerprint?: string;
}

const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u;
const CREDENTIAL_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{5,159}$/u;
const REQUEST_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{5,159}$/u;
const ISSUER_KINDS = new Set<ProfessionQualificationIssuerKindV1>([
  'school', 'faction', 'government', 'independent-board',
]);
const ASSESSMENT_KINDS = new Set<ProfessionQualificationAssessmentKindV1>([
  'written-exam', 'practical-exam', 'portfolio-review', 'competency-review',
]);

function addError(errors: string[], condition: boolean, code: string): void {
  if (condition) errors.push(code);
}

function validateIdList(values: readonly string[], code: string, errors: string[]): void {
  addError(errors, !Array.isArray(values), code + ':NOT_ARRAY');
  if (!Array.isArray(values)) return;
  addError(errors, (values as unknown[]).some((value: unknown) => typeof value !== 'string' || !ID_PATTERN.test(value)),
    code + ':INVALID_ID');
  addError(errors, new Set(values as readonly string[]).size !== values.length, code + ':DUPLICATE_ID');
}

function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map((item: unknown) => stableSerialize(item)).join(',') + ']';
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return '{' + Object.keys(record).sort().map(key => JSON.stringify(key) + ':' + stableSerialize(record[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function fingerprint(value: unknown): string {
  const source = stableSerialize(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) {
    hash = Math.imul(hash ^ source.charCodeAt(index), 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function validateQualificationText(value: string, code: string, errors: string[]): void {
  for (const error of validateProfessionDefinitionTextV1(value)) errors.push(code + ':' + error);
}

export function validateProfessionQualificationDefinitionV1(
  definition: ProfessionQualificationDefinitionV1,
  profession: ProfessionDefinitionV1,
): string[] {
  const errors: string[] = [];
  if (!definition || typeof definition !== 'object' || Array.isArray(definition)) return ['PROFESSION_QUALIFICATION:INVALID'];
  if (!profession || typeof profession !== 'object' || Array.isArray(profession)) return ['PROFESSION_QUALIFICATION:PROFESSION_INVALID'];
  const professionErrors = validateProfessionDefinitionV1(profession);
  if (professionErrors.length) {
    return ['PROFESSION_QUALIFICATION:PROFESSION_SCHEMA_INVALID:' + professionErrors.join('|')];
  }
  addError(errors, definition.schemaVersion !== 1, 'PROFESSION_QUALIFICATION:SCHEMA_VERSION');
  addError(errors, !Number.isSafeInteger(definition.definitionVersion) || definition.definitionVersion < 1,
    'PROFESSION_QUALIFICATION:VERSION');
  addError(errors, !ID_PATTERN.test(definition.id || ''), 'PROFESSION_QUALIFICATION:ID');
  addError(errors, !['draft', 'proposed', 'active', 'retired'].includes(definition.lifecycle),
    'PROFESSION_QUALIFICATION:LIFECYCLE');
  addError(errors, definition.professionDefinitionId !== profession.id,
    'PROFESSION_QUALIFICATION:PROFESSION_BINDING');
  addError(errors, !['entry', 'career-grade', 'specialization', 'professional-license'].includes(definition.kind),
    'PROFESSION_QUALIFICATION:KIND');
  validateQualificationText(definition.displayName, 'PROFESSION_QUALIFICATION:NAME_POLICY', errors);
  validateQualificationText(definition.description, 'PROFESSION_QUALIFICATION:DESCRIPTION_POLICY', errors);
  addError(errors, typeof definition.displayName !== 'string' || !definition.displayName.trim(),
    'PROFESSION_QUALIFICATION:NAME');
  addError(errors, typeof definition.description !== 'string' || !definition.description.trim(),
    'PROFESSION_QUALIFICATION:DESCRIPTION');
  addError(errors, !profession.qualificationIds.includes(definition.id),
    'PROFESSION_QUALIFICATION:NOT_LINKED_FROM_PROFESSION');

  if (definition.minimumCareerTier !== undefined) {
    addError(errors, !Number.isInteger(definition.minimumCareerTier) || definition.minimumCareerTier < 1
      || definition.minimumCareerTier > profession.careerTierCap,
    'PROFESSION_QUALIFICATION:CAREER_TIER_RANGE');
  }
  addError(errors, !Array.isArray(definition.skillRequirements) || definition.skillRequirements.length > 20,
    'PROFESSION_QUALIFICATION:SKILL_REQUIREMENTS');
  if (Array.isArray(definition.skillRequirements)) {
    const categories = new Map(ABILITY_CATEGORY_CATALOG.map(row => [row.id, row]));
    const seen = new Set<string>();
    for (const requirement of definition.skillRequirements) {
      if (!requirement || typeof requirement !== 'object') {
        errors.push('PROFESSION_QUALIFICATION:SKILL_REQUIREMENT_INVALID');
        continue;
      }
      const key = requirement.skillCategory + '|' + requirement.skillSubCategory + '|' + (requirement.skillNodeId || '');
      addError(errors, seen.has(key), 'PROFESSION_QUALIFICATION:SKILL_REQUIREMENT_DUPLICATE');
      seen.add(key);
      const category = categories.get(requirement.skillCategory);
      addError(errors, !category || requirement.skillCategory !== (profession.careerTrack === 'life' ? 'life_profession' : 'cultivation_profession'),
        'PROFESSION_QUALIFICATION:SKILL_TRACK_MISMATCH');
      addError(errors, !category || !category.subCategories.includes(requirement.skillSubCategory),
        'PROFESSION_QUALIFICATION:SKILL_SUBCATEGORY');
      addError(errors, !Number.isInteger(requirement.minimumSkillTier) || requirement.minimumSkillTier < 1
        || requirement.minimumSkillTier > (category?.maxTier ?? 0),
      'PROFESSION_QUALIFICATION:SKILL_TIER_RANGE');
      const matchingNodes = profession.skillTree.nodes.filter(node => node.skillCategory === requirement.skillCategory
        && node.skillSubCategory === requirement.skillSubCategory
        && (!requirement.skillNodeId || node.nodeId === requirement.skillNodeId));
      addError(errors, matchingNodes.length === 0, 'PROFESSION_QUALIFICATION:SKILL_NODE_NOT_IN_PROFESSION_TREE');
      if (requirement.skillNodeId) {
        addError(errors, !ID_PATTERN.test(requirement.skillNodeId)
          || !profession.skillTree.nodes.some(node => node.nodeId === requirement.skillNodeId),
        'PROFESSION_QUALIFICATION:SKILL_NODE_REFERENCE');
      }
    }
  }

  validateIdList(definition.prerequisiteQualificationIds || [], 'PROFESSION_QUALIFICATION:PREREQUISITES', errors);
  validateIdList(definition.requiredCourseIds || [], 'PROFESSION_QUALIFICATION:COURSES', errors);
  validateIdList(definition.requiredBookIds || [], 'PROFESSION_QUALIFICATION:BOOKS', errors);
  addError(errors, (definition.prerequisiteQualificationIds || []).some(id =>
    !profession.qualificationIds.includes(id) || id === definition.id),
  'PROFESSION_QUALIFICATION:PREREQUISITE_NOT_LINKED');
  addError(errors, (definition.requiredCourseIds || []).some(id => !profession.courseIds.includes(id)),
    'PROFESSION_QUALIFICATION:COURSE_NOT_LINKED');
  addError(errors, (definition.requiredBookIds || []).some(id => !profession.bookIds.includes(id)),
    'PROFESSION_QUALIFICATION:BOOK_NOT_LINKED');
  addError(errors, !Number.isFinite(definition.minimumPracticeHours) || definition.minimumPracticeHours < 0
    || definition.minimumPracticeHours > 1_000_000,
  'PROFESSION_QUALIFICATION:PRACTICE_HOURS');

  const assessment = definition.assessmentPolicy;
  addError(errors, !assessment || !Array.isArray(assessment.allowedAssessmentKinds)
    || assessment.allowedAssessmentKinds.length < 1 || assessment.allowedAssessmentKinds.length > 4,
  'PROFESSION_QUALIFICATION:ASSESSMENT_POLICY');
  if (assessment) {
    addError(errors, !Array.isArray(assessment.allowedAssessmentKinds), 'PROFESSION_QUALIFICATION:ASSESSMENT_KINDS_NOT_ARRAY');
    addError(errors, Array.isArray(assessment.allowedAssessmentKinds)
      && assessment.allowedAssessmentKinds.some((kind: ProfessionQualificationAssessmentKindV1) => !ASSESSMENT_KINDS.has(kind)),
      'PROFESSION_QUALIFICATION:ASSESSMENT_KIND');
    addError(errors, new Set(assessment.allowedAssessmentKinds).size !== assessment.allowedAssessmentKinds.length,
      'PROFESSION_QUALIFICATION:ASSESSMENT_KIND_DUPLICATE');
    addError(errors, !Number.isFinite(assessment.minimumScore) || assessment.minimumScore < 0 || assessment.minimumScore > 100,
      'PROFESSION_QUALIFICATION:ASSESSMENT_SCORE');
    addError(errors, ![1, 2, 3].includes(assessment.minimumReviewerCount),
      'PROFESSION_QUALIFICATION:REVIEWER_COUNT');
  }

  const issuerPolicy = definition.issuerPolicy;
  addError(errors, !issuerPolicy || !Array.isArray(issuerPolicy.allowedIssuerKinds)
    || issuerPolicy.allowedIssuerKinds.length < 1 || issuerPolicy.allowedIssuerKinds.length > 4,
  'PROFESSION_QUALIFICATION:ISSUER_POLICY');
  if (issuerPolicy) {
    addError(errors, !Array.isArray(issuerPolicy.allowedIssuerKinds), 'PROFESSION_QUALIFICATION:ISSUER_KINDS_NOT_ARRAY');
    addError(errors, Array.isArray(issuerPolicy.allowedIssuerKinds)
      && issuerPolicy.allowedIssuerKinds.some((kind: ProfessionQualificationIssuerKindV1) => !ISSUER_KINDS.has(kind)),
      'PROFESSION_QUALIFICATION:ISSUER_KIND');
    addError(errors, new Set(issuerPolicy.allowedIssuerKinds).size !== issuerPolicy.allowedIssuerKinds.length,
      'PROFESSION_QUALIFICATION:ISSUER_KIND_DUPLICATE');
    validateIdList(issuerPolicy.authorizedIssuerIds || [], 'PROFESSION_QUALIFICATION:AUTHORIZED_ISSUERS', errors);
    addError(errors, typeof issuerPolicy.requiresAccreditedIssuer !== 'boolean',
      'PROFESSION_QUALIFICATION:ISSUER_ACCREDITATION_FLAG');
  }
  if (definition.validityPolicy?.kind === 'duration') {
    addError(errors, !Number.isSafeInteger(definition.validityPolicy.durationWorldHours)
      || definition.validityPolicy.durationWorldHours < 1
      || definition.validityPolicy.durationWorldHours > 10_000_000,
    'PROFESSION_QUALIFICATION:VALIDITY_DURATION');
  } else {
    addError(errors, definition.validityPolicy?.kind !== 'permanent', 'PROFESSION_QUALIFICATION:VALIDITY_POLICY');
  }
  const renewal = definition.renewalPolicy;
  addError(errors, !renewal || typeof renewal.allowed !== 'boolean'
    || !Number.isFinite(renewal.minimumAssessmentScore) || renewal.minimumAssessmentScore < 0
    || renewal.minimumAssessmentScore > 100,
  'PROFESSION_QUALIFICATION:RENEWAL_POLICY');
  validateIdList(renewal?.requiredCourseIds || [], 'PROFESSION_QUALIFICATION:RENEWAL_COURSES', errors);
  addError(errors, (renewal?.requiredCourseIds || []).some(id => !profession.courseIds.includes(id)),
    'PROFESSION_QUALIFICATION:RENEWAL_COURSE_NOT_LINKED');

  const provenance = definition.provenance;
  addError(errors, !provenance || !['system-seed', 'player-authored', 'world-evolution', 'ai-proposal'].includes(provenance.sourceKind),
    'PROFESSION_QUALIFICATION:PROVENANCE');
  addError(errors, !ID_PATTERN.test(provenance?.sourceId || '') || provenance?.createdUnderSchemaVersion !== 1,
    'PROFESSION_QUALIFICATION:PROVENANCE_REFERENCE');
  addError(errors, definition.lifecycle === 'active' && profession.lifecycle !== 'active',
    'PROFESSION_QUALIFICATION:ACTIVE_PROFESSION_REQUIRED');
  return [...new Set(errors)];
}

function validateCourseEvidence(
  rows: readonly ProfessionQualificationCourseEvidenceV1[],
  errors: string[],
): void {
  addError(errors, !Array.isArray(rows), 'PROFESSION_QUALIFICATION_EVIDENCE:COURSES_NOT_ARRAY');
  if (!Array.isArray(rows)) return;
  const ids = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || !ID_PATTERN.test(row.courseId || '')
      || !ID_PATTERN.test(row.completionReceiptId || '')
      || !Number.isFinite(row.completedAtWorldHours) || row.completedAtWorldHours < 0
      || !Number.isSafeInteger(row.courseVersion) || row.courseVersion < 1) {
      errors.push('PROFESSION_QUALIFICATION_EVIDENCE:COURSE_INVALID');
      continue;
    }
    if (ids.has(row.courseId)) errors.push('PROFESSION_QUALIFICATION_EVIDENCE:COURSE_DUPLICATE');
    ids.add(row.courseId);
  }
}

function validateBookEvidence(
  rows: readonly ProfessionQualificationBookEvidenceV1[],
  errors: string[],
): void {
  addError(errors, !Array.isArray(rows), 'PROFESSION_QUALIFICATION_EVIDENCE:BOOKS_NOT_ARRAY');
  if (!Array.isArray(rows)) return;
  const ids = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || !ID_PATTERN.test(row.bookId || '')
      || !ID_PATTERN.test(row.studyReceiptId || '') || !ID_PATTERN.test(row.abilityId || '')
      || !Number.isFinite(row.completedAtWorldHours) || row.completedAtWorldHours < 0) {
      errors.push('PROFESSION_QUALIFICATION_EVIDENCE:BOOK_INVALID');
      continue;
    }
    if (ids.has(row.bookId)) errors.push('PROFESSION_QUALIFICATION_EVIDENCE:BOOK_DUPLICATE');
    ids.add(row.bookId);
  }
}

export function evaluateProfessionQualificationEvidenceV1(input: EvaluateProfessionQualificationInputV1): ProfessionQualificationEvaluationV1 {
  const errors: string[] = [];
  const { definition, profession, character, issuer, evidence, existingCredentials, nowWorldHours } = input || ({} as EvaluateProfessionQualificationInputV1);
  if (!definition || !profession || typeof definition !== 'object' || typeof profession !== 'object') {
    return { ok: false, errors: ['PROFESSION_QUALIFICATION:DEFINITION_OR_PROFESSION_INVALID'] };
  }
  const definitionErrors = validateProfessionQualificationDefinitionV1(definition, profession);
  errors.push(...definitionErrors);
  if (definitionErrors.length || definition.lifecycle !== 'active'
    || profession.lifecycle !== 'active' || definition.professionDefinitionId !== profession.id) {
    if (definition.lifecycle !== 'active' || profession.lifecycle !== 'active'
      || definition.professionDefinitionId !== profession.id) {
      errors.push('PROFESSION_QUALIFICATION:NOT_ACTIVE_OR_PROFESSION_MISMATCH');
    }
    return { ok: false, errors: [...new Set(errors)] };
  }
  if (!Array.isArray(existingCredentials)) {
    return { ok: false, errors: [...new Set([...errors, 'PROFESSION_QUALIFICATION:EXISTING_CREDENTIALS_NOT_ARRAY'])] };
  }
  if (!Number.isFinite(nowWorldHours) || nowWorldHours < 0) errors.push('PROFESSION_QUALIFICATION:WORLD_HOUR_INVALID');
  if (definition.minimumCareerTier !== undefined
    && (!Number.isInteger(character?.currentCareerTier)
      || (character.currentCareerTier as number) < definition.minimumCareerTier
      || (character.currentCareerTier as number) > profession.careerTierCap)) {
    errors.push('PROFESSION_QUALIFICATION:CAREER_TIER_EVIDENCE_INSUFFICIENT');
  }
  if (!character || !ID_PATTERN.test(character.characterId || '') || character.lifeStatus !== 'alive') {
    errors.push('PROFESSION_QUALIFICATION:CHARACTER_INVALID_OR_NOT_ALIVE');
  }
  if (definition?.lifecycle !== 'active' || profession?.lifecycle !== 'active'
    || definition?.professionDefinitionId !== profession?.id) errors.push('PROFESSION_QUALIFICATION:NOT_ACTIVE_OR_PROFESSION_MISMATCH');
  if (!issuer || !ISSUER_KINDS.has(issuer.kind) || !ID_PATTERN.test(issuer.issuerId || '')
    || typeof issuer.displayName !== 'string' || !issuer.displayName.trim() || typeof issuer.accredited !== 'boolean') {
    errors.push('PROFESSION_QUALIFICATION:ISSUER_INVALID');
  } else {
    if (!definition.issuerPolicy.allowedIssuerKinds.includes(issuer.kind)) errors.push('PROFESSION_QUALIFICATION:ISSUER_KIND_NOT_ALLOWED');
    if (definition.issuerPolicy.authorizedIssuerIds.length > 0
      && !definition.issuerPolicy.authorizedIssuerIds.includes(issuer.issuerId)) {
      errors.push('PROFESSION_QUALIFICATION:ISSUER_NOT_AUTHORIZED');
    }
    if (definition.issuerPolicy.requiresAccreditedIssuer && !issuer.accredited) errors.push('PROFESSION_QUALIFICATION:ISSUER_NOT_ACCREDITED');
  }
  const now = Number.isFinite(nowWorldHours) ? nowWorldHours : 0;
  const ev = evidence;
  if (!ev || typeof ev !== 'object' || Array.isArray(ev)) {
    errors.push('PROFESSION_QUALIFICATION:EVIDENCE_INVALID');
    return { ok: false, errors: [...new Set(errors)] };
  }
  addError(errors, !Array.isArray(ev.skillEvidence), 'PROFESSION_QUALIFICATION:EVIDENCE_SKILLS_NOT_ARRAY');
  addError(errors, !Number.isFinite(ev.practiceHours) || ev.practiceHours < 0,
    'PROFESSION_QUALIFICATION:EVIDENCE_PRACTICE_HOURS_INVALID');
  if (Array.isArray(ev.skillEvidence)) {
    const skillIds = new Set<string>();
    for (const row of ev.skillEvidence) {
      if (!row || typeof row !== 'object' || !ID_PATTERN.test(row.skillId || '')
        || (row.skillNodeId !== undefined && !ID_PATTERN.test(row.skillNodeId || ''))
        || !Number.isInteger(row.tier) || row.tier < 0 || row.tier > 12) {
        errors.push('PROFESSION_QUALIFICATION:EVIDENCE_SKILL_INVALID');
        continue;
      }
      if (skillIds.has(row.skillId)) errors.push('PROFESSION_QUALIFICATION:EVIDENCE_SKILL_DUPLICATE');
      skillIds.add(row.skillId);
    }
    for (const requirement of definition.skillRequirements || []) {
      const matches = ev.skillEvidence.filter(row => row && row.skillCategory === requirement.skillCategory
        && row.skillSubCategory === requirement.skillSubCategory
        && (!requirement.skillNodeId
          || row.skillNodeId === requirement.skillNodeId
          || row.skillId === requirement.skillNodeId)
        && Number.isInteger(row.tier) && row.tier >= requirement.minimumSkillTier);
      if (!matches.length) errors.push('PROFESSION_QUALIFICATION:EVIDENCE_SKILL_REQUIREMENT_MISSING:' + requirement.skillSubCategory);
    }
  }
  if (Array.isArray(ev.completedCourses)) {
    validateCourseEvidence(ev.completedCourses, errors);
    for (const courseId of definition.requiredCourseIds) {
      if (!ev.completedCourses.some(row => row.courseId === courseId && row.completedAtWorldHours <= now)) {
        errors.push('PROFESSION_QUALIFICATION:EVIDENCE_COURSE_MISSING:' + courseId);
      }
    }
  } else if (definition.requiredCourseIds.length) errors.push('PROFESSION_QUALIFICATION:EVIDENCE_COURSES_NOT_ARRAY');
  if (Array.isArray(ev.completedBooks)) {
    validateBookEvidence(ev.completedBooks, errors);
    for (const bookId of definition.requiredBookIds) {
      if (!ev.completedBooks.some(row => row.bookId === bookId && row.completedAtWorldHours <= now)) {
        errors.push('PROFESSION_QUALIFICATION:EVIDENCE_BOOK_MISSING:' + bookId);
      }
    }
  } else if (definition.requiredBookIds.length) errors.push('PROFESSION_QUALIFICATION:EVIDENCE_BOOKS_NOT_ARRAY');
  if (Number.isFinite(ev.practiceHours) && ev.practiceHours < definition.minimumPracticeHours) {
    errors.push('PROFESSION_QUALIFICATION:EVIDENCE_PRACTICE_HOURS_INSUFFICIENT');
  }
  const assessment = ev.assessment;
  if (!assessment || typeof assessment !== 'object' || !ID_PATTERN.test(assessment.assessmentId || '')
    || !ASSESSMENT_KINDS.has(assessment.kind) || assessment.outcome !== 'passed'
    || !Number.isFinite(assessment.score) || assessment.score < definition.assessmentPolicy.minimumScore
    || assessment.score > 100 || !Number.isFinite(assessment.assessedAtWorldHours)
    || assessment.assessedAtWorldHours < 0 || assessment.assessedAtWorldHours > now
    || !Array.isArray(assessment.reviewerIds)
    || new Set(assessment.reviewerIds).size !== assessment.reviewerIds.length
    || assessment.reviewerIds.length < definition.assessmentPolicy.minimumReviewerCount
    || assessment.reviewerIds.some((id: unknown) => !ID_PATTERN.test(String(id)))) {
    errors.push('PROFESSION_QUALIFICATION:EVIDENCE_ASSESSMENT_INVALID_OR_FAILED');
  } else if (!definition.assessmentPolicy.allowedAssessmentKinds.includes(assessment.kind)) {
    errors.push('PROFESSION_QUALIFICATION:EVIDENCE_ASSESSMENT_KIND_NOT_ALLOWED');
  }
  const prerequisiteIds = ev.prerequisiteCredentialIds;
  if (!Array.isArray(prerequisiteIds) || prerequisiteIds.some((id: unknown) => !ID_PATTERN.test(String(id)))
    || new Set(prerequisiteIds).size !== prerequisiteIds.length) {
    errors.push('PROFESSION_QUALIFICATION:EVIDENCE_PREREQUISITES_INVALID');
  } else {
    for (const prerequisiteId of definition.prerequisiteQualificationIds) {
      const matches = existingCredentials.filter(credential => credential.qualificationId === prerequisiteId);
      const active = matches.filter(credential => resolveProfessionQualificationCredentialStatusV1(credential, now) === 'active');
      if (!active.length || !active.some(credential => prerequisiteIds.includes(credential.credentialId))) {
        errors.push('PROFESSION_QUALIFICATION:EVIDENCE_PREREQUISITE_MISSING:' + prerequisiteId);
      }
    }
  }
  if (profession?.femaleOnly && !isFemaleOnlyProfessionV1(profession)) errors.push('PROFESSION_QUALIFICATION:PROFESSION_GENDER_POLICY_INVALID');
  if (profession?.femaleOnly && !/女|female|woman/iu.test(character?.gender || '')) {
    errors.push('PROFESSION_QUALIFICATION:CHARACTER_GENDER_NOT_ELIGIBLE');
  }
  const existingActive = existingCredentials.filter(credential => credential.characterId === character?.characterId
    && credential.qualificationId === definition?.id
    && resolveProfessionQualificationCredentialStatusV1(credential, now) === 'active');
  if (existingActive.length) errors.push('PROFESSION_QUALIFICATION:CREDENTIAL_ALREADY_ACTIVE');
  if (errors.length) return { ok: false, errors: [...new Set(errors)] };
  return {
    ok: true,
    errors: [],
    evidenceFingerprint: fingerprint({
      characterId: character.characterId,
      characterGender: character.gender,
      careerTierAtIssue: character.currentCareerTier,
      qualificationId: definition.id,
      qualificationDefinitionVersion: definition.definitionVersion,
      professionDefinitionId: profession.id,
      professionDefinitionVersion: profession.definitionVersion,
      issuer,
      evidence,
    }),
  };
}

export function resolveProfessionQualificationCredentialStatusV1(
  credential: ProfessionQualificationCredentialV1,
  nowWorldHours: number,
): 'active' | 'expired' | 'revoked' | 'invalid' {
  if (!credential || typeof credential !== 'object' || credential.schemaVersion !== 1
    || validateProfessionQualificationCredentialV1(credential).length > 0
    || !CREDENTIAL_ID_PATTERN.test(credential.credentialId || '')
    || !ID_PATTERN.test(credential.characterId || '') || !ID_PATTERN.test(credential.qualificationId || '')
    || !Number.isSafeInteger(credential.qualificationDefinitionVersion) || credential.qualificationDefinitionVersion < 1
    || !ID_PATTERN.test(credential.professionDefinitionId || '')
    || !Number.isSafeInteger(credential.professionDefinitionVersion) || credential.professionDefinitionVersion < 1
    || !Number.isFinite(credential.issuedAtWorldHours) || credential.issuedAtWorldHours < 0
    || !Number.isFinite(nowWorldHours) || nowWorldHours < 0
    || !['active', 'revoked'].includes(credential.status)) return 'invalid';
  if (credential.status === 'revoked') return 'revoked';
  if (credential.expiresAtWorldHours !== undefined
    && (!Number.isFinite(credential.expiresAtWorldHours) || credential.expiresAtWorldHours <= credential.issuedAtWorldHours)) return 'invalid';
  if (credential.expiresAtWorldHours !== undefined && nowWorldHours >= credential.expiresAtWorldHours) return 'expired';
  return 'active';
}

export function createProfessionQualificationCredentialV1(input: {
  credentialId: string;
  requestId: string;
  issuedByCharacterId: string;
  definition: ProfessionQualificationDefinitionV1;
  profession: ProfessionDefinitionV1;
  character: { characterId: string; gender: string; lifeStatus: string; currentCareerTier?: number };
  issuer: ProfessionQualificationIssuerSnapshotV1;
  evidence: ProfessionQualificationEvidenceSnapshotV1;
  existingCredentials: readonly ProfessionQualificationCredentialV1[];
  issuedAtWorldHours: number;
}): ProfessionQualificationCredentialV1 {
  if (!input || !CREDENTIAL_ID_PATTERN.test(input.credentialId || '')
    || !REQUEST_ID_PATTERN.test(input.requestId || '')
    || !ID_PATTERN.test(input.issuedByCharacterId || '')
    || !Number.isFinite(input.issuedAtWorldHours) || input.issuedAtWorldHours < 0) {
    throw new Error('PROFESSION_QUALIFICATION:CREDENTIAL_INPUT_INVALID');
  }
  const evaluation = evaluateProfessionQualificationEvidenceV1({
    definition: input.definition,
    profession: input.profession,
    character: input.character,
    issuer: input.issuer,
    evidence: input.evidence,
    existingCredentials: input.existingCredentials,
    nowWorldHours: input.issuedAtWorldHours,
  });
  if (!evaluation.ok || !evaluation.evidenceFingerprint) {
    throw new Error('PROFESSION_QUALIFICATION:ISSUANCE_REJECTED:' + evaluation.errors.join('|'));
  }
  if (input.existingCredentials.some(row => row.credentialId === input.credentialId)) {
    throw new Error('PROFESSION_QUALIFICATION:CREDENTIAL_ID_EXISTS');
  }
  const expiresAtWorldHours = input.definition.validityPolicy.kind === 'duration'
    ? input.issuedAtWorldHours + input.definition.validityPolicy.durationWorldHours
    : undefined;
  if (expiresAtWorldHours !== undefined && !Number.isFinite(expiresAtWorldHours)) {
    throw new Error('PROFESSION_QUALIFICATION:EXPIRY_OVERFLOW');
  }
  return {
    schemaVersion: 1,
    credentialId: input.credentialId,
    requestId: input.requestId,
    issuedByCharacterId: input.issuedByCharacterId,
    characterId: input.character.characterId,
    characterGenderAtIssue: input.character.gender,
    ...(input.character.currentCareerTier !== undefined
      ? { careerTierAtIssue: input.character.currentCareerTier } : {}),
    qualificationId: input.definition.id,
    qualificationDefinitionVersion: input.definition.definitionVersion,
    professionDefinitionId: input.profession.id,
    professionDefinitionVersion: input.profession.definitionVersion,
    issuer: structuredClone(input.issuer),
    issuedAtWorldHours: input.issuedAtWorldHours,
    ...(expiresAtWorldHours !== undefined ? { expiresAtWorldHours } : {}),
    status: 'active',
    evidence: structuredClone(input.evidence),
    evidenceFingerprint: evaluation.evidenceFingerprint,
  };
}

export function revokeProfessionQualificationCredentialV1(input: {
  credential: ProfessionQualificationCredentialV1;
  revokedAtWorldHours: number;
  revokedByCharacterId: string;
  reason: string;
  requestId: string;
}): ProfessionQualificationCredentialV1 {
  const current = input.credential;
  if (resolveProfessionQualificationCredentialStatusV1(current, input.revokedAtWorldHours) === 'invalid'
    || !ID_PATTERN.test(input.revokedByCharacterId || '')
    || !REQUEST_ID_PATTERN.test(input.requestId || '')
    || !Number.isFinite(input.revokedAtWorldHours) || input.revokedAtWorldHours < current.issuedAtWorldHours
    || typeof input.reason !== 'string' || !input.reason.trim()) {
    throw new Error('PROFESSION_QUALIFICATION:REVOCATION_INPUT_INVALID');
  }
  if (current.status === 'revoked') {
    if (current.revocationRequestId === input.requestId && current.revokedByCharacterId === input.revokedByCharacterId) {
      return structuredClone(current);
    }
    throw new Error('PROFESSION_QUALIFICATION:CREDENTIAL_ALREADY_REVOKED');
  }
  const textErrors = validateProfessionDefinitionTextV1(input.reason);
  if (textErrors.length) throw new Error('PROFESSION_QUALIFICATION:REVOCATION_REASON_POLICY:' + textErrors.join('|'));
  return {
    ...structuredClone(current),
    status: 'revoked',
    revokedAtWorldHours: input.revokedAtWorldHours,
    revokedByCharacterId: input.revokedByCharacterId,
    revocationReason: input.reason.trim(),
    revocationRequestId: input.requestId,
  };
}

export function validateProfessionQualificationCredentialV1(
  credential: ProfessionQualificationCredentialV1,
): string[] {
  const errors: string[] = [];
  if (!credential || typeof credential !== 'object') return ['PROFESSION_QUALIFICATION_CREDENTIAL:INVALID'];
  addError(errors, credential.schemaVersion !== 1, 'PROFESSION_QUALIFICATION_CREDENTIAL:SCHEMA_VERSION');
  addError(errors, !CREDENTIAL_ID_PATTERN.test(credential.credentialId || ''), 'PROFESSION_QUALIFICATION_CREDENTIAL:ID');
  addError(errors, !REQUEST_ID_PATTERN.test(credential.requestId || '') || !REQUEST_ID_PATTERN.test(credential.revocationRequestId || credential.requestId || ''),
    'PROFESSION_QUALIFICATION_CREDENTIAL:REQUEST_ID');
  addError(errors, !ID_PATTERN.test(credential.characterId || '') || !ID_PATTERN.test(credential.qualificationId || '')
    || !ID_PATTERN.test(credential.professionDefinitionId || '')
    || typeof credential.characterGenderAtIssue !== 'string' || !credential.characterGenderAtIssue.trim(),
  'PROFESSION_QUALIFICATION_CREDENTIAL:REFERENCE');
  addError(errors, credential.careerTierAtIssue !== undefined
    && (!Number.isInteger(credential.careerTierAtIssue) || credential.careerTierAtIssue < 1 || credential.careerTierAtIssue > 12),
  'PROFESSION_QUALIFICATION_CREDENTIAL:CAREER_TIER');
  addError(errors, !Number.isSafeInteger(credential.qualificationDefinitionVersion) || credential.qualificationDefinitionVersion < 1
    || !Number.isSafeInteger(credential.professionDefinitionVersion) || credential.professionDefinitionVersion < 1,
  'PROFESSION_QUALIFICATION_CREDENTIAL:VERSION');
  addError(errors, !Number.isFinite(credential.issuedAtWorldHours) || credential.issuedAtWorldHours < 0,
    'PROFESSION_QUALIFICATION_CREDENTIAL:ISSUED_AT');
  addError(errors, credential.expiresAtWorldHours !== undefined
    && (!Number.isFinite(credential.expiresAtWorldHours) || credential.expiresAtWorldHours <= credential.issuedAtWorldHours),
  'PROFESSION_QUALIFICATION_CREDENTIAL:EXPIRY');
  addError(errors, !['active', 'revoked'].includes(credential.status), 'PROFESSION_QUALIFICATION_CREDENTIAL:STATUS');
  if (credential.status === 'revoked') {
    addError(errors, !Number.isFinite(credential.revokedAtWorldHours) || (credential.revokedAtWorldHours as number) < credential.issuedAtWorldHours,
      'PROFESSION_QUALIFICATION_CREDENTIAL:REVOKED_AT');
    addError(errors, !ID_PATTERN.test(credential.revokedByCharacterId || ''), 'PROFESSION_QUALIFICATION_CREDENTIAL:REVOKED_BY');
    validateQualificationText(credential.revocationReason || '', 'PROFESSION_QUALIFICATION_CREDENTIAL:REVOCATION_REASON', errors);
    addError(errors, !credential.revocationReason?.trim(), 'PROFESSION_QUALIFICATION_CREDENTIAL:REVOCATION_REASON_EMPTY');
  }
  addError(errors, !credential.evidence || typeof credential.evidence !== 'object'
    || !/^[0-9a-f]{8}$/.test(credential.evidenceFingerprint || ''), 'PROFESSION_QUALIFICATION_CREDENTIAL:EVIDENCE');
  if (credential.evidence && fingerprint({
    characterId: credential.characterId,
    characterGender: credential.characterGenderAtIssue,
    careerTierAtIssue: credential.careerTierAtIssue,
    qualificationId: credential.qualificationId,
    qualificationDefinitionVersion: credential.qualificationDefinitionVersion,
    professionDefinitionId: credential.professionDefinitionId,
    professionDefinitionVersion: credential.professionDefinitionVersion,
    issuer: credential.issuer,
    evidence: credential.evidence,
  }) !== credential.evidenceFingerprint) {
    errors.push('PROFESSION_QUALIFICATION_CREDENTIAL:EVIDENCE_FINGERPRINT_MISMATCH');
  }
  return [...new Set(errors)];
}

export function validateProfessionQualificationCatalogWithProfessionDefinitionsV1(input: {
  definitions: readonly ProfessionQualificationDefinitionV1[];
  professions: readonly ProfessionDefinitionV1[];
}): string[] {
  return validateProfessionQualificationCatalogV1(input.definitions, input.professions);
}

export function validateProfessionQualificationCatalogV1(
  definitions: readonly ProfessionQualificationDefinitionV1[],
  professions: readonly ProfessionDefinitionV1[],
): string[] {
  if (!Array.isArray(definitions) || !Array.isArray(professions)) return ['PROFESSION_QUALIFICATION_CATALOG:INPUT_INVALID'];
  const errors: string[] = [];
  const professionById = new Map(professions.map(row => [row.id, row]));
  const ids = definitions.map(row => row.id);
  addError(errors, new Set(ids).size !== ids.length, 'PROFESSION_QUALIFICATION_CATALOG:DUPLICATE_ID');
  const byId = new Map(definitions.map(row => [row.id, row]));
  const graph = new Map<string, readonly string[]>();
  for (const definition of definitions) {
    const profession = professionById.get(definition.professionDefinitionId);
    if (!profession) {
      errors.push(definition.id + ':PROFESSION_QUALIFICATION:PROFESSION_NOT_FOUND');
      continue;
    }
    errors.push(...validateProfessionQualificationDefinitionV1(definition, profession).map(error => definition.id + ':' + error));
    graph.set(definition.id, definition.prerequisiteQualificationIds || []);
    for (const prerequisite of definition.prerequisiteQualificationIds || []) {
      addError(errors, !byId.has(prerequisite), 'PROFESSION_QUALIFICATION_CATALOG:PREREQUISITE_NOT_FOUND:' + definition.id);
    }
  }
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string): boolean => {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id);
    for (const next of graph.get(id) || []) if (graph.has(next) && visit(next)) return true;
    visiting.delete(id);
    visited.add(id);
    return false;
  };
  for (const id of graph.keys()) if (visit(id)) {
    errors.push('PROFESSION_QUALIFICATION_CATALOG:PREREQUISITE_CYCLE');
    break;
  }
  return [...new Set(errors)];
}
