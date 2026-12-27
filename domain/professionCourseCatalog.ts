import {
  PROFESSION_DEFINITION_CATALOG_V1,
  validateProfessionDefinitionV1,
  type ProfessionDefinitionV1,
  type ProfessionTrackV1,
} from './professionDefinitionCatalog';
import {
  validateProfessionDefinitionTextV1,
} from './professionDefinitionCatalog';
import type { ProfessionQualificationAssessmentKindV1 } from './professionQualificationRules';

export type ProfessionCourseLifecycleV1 = 'draft' | 'proposed' | 'active' | 'retired';
export type ProfessionCourseKindV1 =
  | 'foundation'
  | 'core'
  | 'specialization'
  | 'practical'
  | 'continuing'
  | 'qualification-preparation';
export type ProfessionCourseDeliveryModeV1 =
  | 'classroom'
  | 'workshop'
  | 'practical'
  | 'mentorship'
  | 'remote';
export type ProfessionCourseAssessmentPolicyV1 = {
  required: boolean;
  allowedAssessmentKinds: ProfessionQualificationAssessmentKindV1[];
  minimumScore: number;
  minimumReviewerCount: 1 | 2 | 3;
};

export interface ProfessionCourseDefinitionV1 {
  schemaVersion: 1;
  definitionVersion: number;
  id: string;
  displayName: string;
  description: string;
  lifecycle: ProfessionCourseLifecycleV1;
  professionDefinitionId: string;
  professionDefinitionVersion: number;
  careerTrack: ProfessionTrackV1;
  courseKind: ProfessionCourseKindV1;
  minimumCareerGrade: number;
  /** Curriculum references only; course completion never directly grants an Ability. */
  skillNodeIds: string[];
  requiredQualificationIds: string[];
  prerequisiteCourseIds: string[];
  requiredBookIds: string[];
  requiredToolIds: string[];
  requiredFacilityIds: string[];
  durationWorldHours: number;
  enrollmentCapacity: number;
  minimumInstructorCount: number;
  deliveryModes: ProfessionCourseDeliveryModeV1[];
  assessmentPolicy: ProfessionCourseAssessmentPolicyV1;
  learningObjectives: string[];
  tags: string[];
  lockedFields: Array<
    | 'professionDefinitionId'
    | 'professionDefinitionVersion'
    | 'careerTrack'
    | 'courseKind'
    | 'minimumCareerGrade'
    | 'skillNodeIds'
    | 'requiredQualificationIds'
    | 'prerequisiteCourseIds'
    | 'requiredBookIds'
    | 'requiredToolIds'
    | 'requiredFacilityIds'
    | 'durationWorldHours'
    | 'assessmentPolicy'
  >;
  provenance: {
    sourceKind: 'player-authored' | 'ai-proposal' | 'world-evolution';
    sourceId: string;
    catalogVersion: 1;
  };
}

export interface ProfessionCourseLibraryVersionRecordV1 {
  schemaVersion: 1;
  recordId: string;
  changeKind: 'create' | 'baseline' | 'duplicate' | 'update' | 'activate' | 'retire';
  createdAtWorldHours: number;
  definition: ProfessionCourseDefinitionV1;
  activationEvidence?: { approvedByCharacterId: string; approvedAtWorldHours: number; sourceDefinitionVersion: number; };
}

export interface ProfessionCourseLibraryStateV1 {
  schemaVersion: 1;
  revision: number;
  records: ProfessionCourseLibraryVersionRecordV1[];
}

export interface ProfessionCourseLibraryFilterV1 {
  professionDefinitionId?: string;
  courseKind?: ProfessionCourseKindV1;
  lifecycle?: ProfessionCourseLifecycleV1;
  includeRetired?: boolean;
}

export interface ProfessionCourseCreateInputV1 {
  definition: ProfessionCourseDefinitionV1;
  source: 'manual' | 'ai';
  createdAtWorldHours: number;
}

export interface ProfessionCourseBulkCreateInputV1 {
  definitions: readonly ProfessionCourseDefinitionV1[];
  source: 'manual' | 'ai';
  createdAtWorldHours: number;
}

export interface ProfessionCourseReferenceV1 {
  sourceCourseId: string;
  sourceDisplayName: string;
  targetCourseId: string;
  professionDefinitionId: string;
}

export const PROFESSION_COURSE_LIBRARY_SCHEMA_VERSION_V1 = 1 as const;
export const MAX_PROFESSION_COURSE_BULK_CREATE_V1 = 100;

const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u;
const RECORD_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}@[1-9]\d*$/u;
const DELIVERY_MODES = new Set<ProfessionCourseDeliveryModeV1>([
  'classroom', 'workshop', 'practical', 'mentorship', 'remote',
]);
const COURSE_KINDS = new Set<ProfessionCourseKindV1>([
  'foundation', 'core', 'specialization', 'practical', 'continuing', 'qualification-preparation',
]);
const ASSESSMENTS = new Set<ProfessionQualificationAssessmentKindV1>([
  'written-exam', 'practical-exam', 'portfolio-review', 'competency-review',
]);
const LOCKED_FIELDS = new Set<ProfessionCourseDefinitionV1['lockedFields'][number]>([
  'professionDefinitionId', 'professionDefinitionVersion', 'careerTrack', 'courseKind',
  'minimumCareerGrade', 'skillNodeIds', 'requiredQualificationIds', 'prerequisiteCourseIds',
  'requiredBookIds', 'requiredToolIds', 'requiredFacilityIds', 'durationWorldHours',
  'assessmentPolicy',
]);

function clone<T>(value: T): T { return structuredClone(value); }
function addError(errors: string[], condition: boolean, code: string): void { if (condition) errors.push(code); }

export function createEmptyProfessionCourseLibraryStateV1(): ProfessionCourseLibraryStateV1 {
  return { schemaVersion: 1, revision: 0, records: [] };
}

function recordId(definition: ProfessionCourseDefinitionV1): string {
  return definition.id + '@' + definition.definitionVersion;
}

function getProfessionSnapshot(
  library: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
  professionDefinitionId: string,
  definitionVersion: number,
): ProfessionDefinitionV1 | null {
  const exact = (library.records || []).find(row =>
    row.definition?.id === professionDefinitionId
    && row.definition?.definitionVersion === definitionVersion);
  if (exact) return clone(exact.definition);
  if (definitionVersion === 1) {
    const seed = PROFESSION_DEFINITION_CATALOG_V1.find(row => row.id === professionDefinitionId);
    if (seed) return clone(seed);
  }
  return null;
}

function ids(values: readonly string[], code: string, errors: string[]): void {
  addError(errors, !Array.isArray(values), code + ':NOT_ARRAY');
  if (!Array.isArray(values)) return;
  addError(errors, (values as unknown[]).some(value => typeof value !== 'string' || !ID_PATTERN.test(value)),
    code + ':INVALID_ID');
  addError(errors, new Set(values as readonly string[]).size !== values.length, code + ':DUPLICATE');
}

function validateText(value: unknown, path: string, errors: string[]): void {
  if (typeof value === 'string') {
    for (const error of validateProfessionDefinitionTextV1(value)) errors.push(path + ':' + error);
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => validateText(item, path + '[' + index + ']', errors));
  } else if (value && typeof value === 'object') {
    Object.entries(value as Record<string, unknown>).forEach(([key, item]) =>
      validateText(item, path + '.' + key, errors));
  }
}

export function validateProfessionCourseDefinitionV1(
  definition: ProfessionCourseDefinitionV1,
  profession: ProfessionDefinitionV1,
): string[] {
  const errors: string[] = [];
  if (!definition || typeof definition !== 'object' || Array.isArray(definition)) {
    return ['PROFESSION_COURSE:INVALID'];
  }
  if (!profession || typeof profession !== 'object' || Array.isArray(profession)) {
    return ['PROFESSION_COURSE:PROFESSION_INVALID'];
  }
  const professionErrors = validateProfessionDefinitionV1(profession);
  if (professionErrors.length) return ['PROFESSION_COURSE:PROFESSION_SCHEMA_INVALID:' + professionErrors.join('|')];

  addError(errors, definition.schemaVersion !== 1, 'PROFESSION_COURSE:SCHEMA_VERSION');
  addError(errors, !Number.isSafeInteger(definition.definitionVersion) || definition.definitionVersion < 1,
    'PROFESSION_COURSE:VERSION');
  addError(errors, !ID_PATTERN.test(definition.id || ''), 'PROFESSION_COURSE:ID');
  addError(errors, typeof definition.displayName !== 'string' || !definition.displayName.trim(), 'PROFESSION_COURSE:NAME');
  addError(errors, typeof definition.description !== 'string' || !definition.description.trim(), 'PROFESSION_COURSE:DESCRIPTION');
  validateText(definition, 'professionCourse', errors);

  addError(errors, !['draft', 'proposed', 'active', 'retired'].includes(definition.lifecycle),
    'PROFESSION_COURSE:LIFECYCLE');
  addError(errors, definition.professionDefinitionId !== profession.id,
    'PROFESSION_COURSE:PROFESSION_BINDING');
  addError(errors, definition.professionDefinitionVersion !== profession.definitionVersion,
    'PROFESSION_COURSE:PROFESSION_VERSION_BINDING');
  addError(errors, !profession.courseIds.includes(definition.id),
    'PROFESSION_COURSE:NOT_LINKED_FROM_PROFESSION');
  addError(errors, definition.careerTrack !== profession.careerTrack,
    'PROFESSION_COURSE:CAREER_TRACK_MISMATCH');
  addError(errors, !COURSE_KINDS.has(definition.courseKind), 'PROFESSION_COURSE:KIND');
  addError(errors, !Number.isInteger(definition.minimumCareerGrade) || definition.minimumCareerGrade < 1
    || definition.minimumCareerGrade > profession.careerTierCap, 'PROFESSION_COURSE:CAREER_GRADE');

  ids(definition.skillNodeIds || [], 'PROFESSION_COURSE:SKILL_NODES', errors);
  addError(errors, (definition.skillNodeIds || []).some(id =>
    !profession.skillTree.nodes.some(node => node.nodeId === id)),
  'PROFESSION_COURSE:SKILL_NODE_NOT_IN_PROFESSION_TREE');
  ids(definition.requiredQualificationIds || [], 'PROFESSION_COURSE:QUALIFICATIONS', errors);
  addError(errors, (definition.requiredQualificationIds || []).some(id => !profession.qualificationIds.includes(id)),
    'PROFESSION_COURSE:QUALIFICATION_NOT_LINKED');
  ids(definition.prerequisiteCourseIds || [], 'PROFESSION_COURSE:PREREQUISITES', errors);
  addError(errors, (definition.prerequisiteCourseIds || []).includes(definition.id),
    'PROFESSION_COURSE:SELF_PREREQUISITE');
  addError(errors, (definition.prerequisiteCourseIds || []).some(id => !profession.courseIds.includes(id)),
    'PROFESSION_COURSE:PREREQUISITE_NOT_LINKED');
  ids(definition.requiredBookIds || [], 'PROFESSION_COURSE:BOOKS', errors);
  addError(errors, (definition.requiredBookIds || []).some(id => !profession.bookIds.includes(id)),
    'PROFESSION_COURSE:BOOK_NOT_LINKED');
  ids(definition.requiredToolIds || [], 'PROFESSION_COURSE:TOOLS', errors);
  addError(errors, (definition.requiredToolIds || []).some(id => !profession.toolIds.includes(id)),
    'PROFESSION_COURSE:TOOL_NOT_LINKED');
  ids(definition.requiredFacilityIds || [], 'PROFESSION_COURSE:FACILITIES', errors);
  addError(errors, (definition.requiredFacilityIds || []).some(id => !profession.facilityIds.includes(id)),
    'PROFESSION_COURSE:FACILITY_NOT_LINKED');

  addError(errors, !Number.isSafeInteger(definition.durationWorldHours)
    || definition.durationWorldHours < 1 || definition.durationWorldHours > 1_000_000,
  'PROFESSION_COURSE:DURATION');
  addError(errors, !Number.isSafeInteger(definition.enrollmentCapacity)
    || definition.enrollmentCapacity < 1 || definition.enrollmentCapacity > 100_000,
  'PROFESSION_COURSE:CAPACITY');
  addError(errors, !Number.isInteger(definition.minimumInstructorCount)
    || definition.minimumInstructorCount < 1 || definition.minimumInstructorCount > 1_000,
  'PROFESSION_COURSE:INSTRUCTOR_COUNT');
  addError(errors, !Array.isArray(definition.deliveryModes) || definition.deliveryModes.length < 1
    || definition.deliveryModes.some(mode => !DELIVERY_MODES.has(mode)),
  'PROFESSION_COURSE:DELIVERY_MODES');
  addError(errors, Array.isArray(definition.deliveryModes)
    && new Set(definition.deliveryModes).size !== definition.deliveryModes.length,
  'PROFESSION_COURSE:DELIVERY_MODES_DUPLICATE');

  const assessment = definition.assessmentPolicy;
  addError(errors, !assessment || typeof assessment.required !== 'boolean',
    'PROFESSION_COURSE:ASSESSMENT_REQUIRED');
  if (assessment) {
    addError(errors, !Array.isArray(assessment.allowedAssessmentKinds)
      || assessment.allowedAssessmentKinds.some(kind => !ASSESSMENTS.has(kind)),
    'PROFESSION_COURSE:ASSESSMENT_KINDS');
    addError(errors, new Set(assessment.allowedAssessmentKinds || []).size !== (assessment.allowedAssessmentKinds || []).length,
      'PROFESSION_COURSE:ASSESSMENT_DUPLICATE');
    addError(errors, !Number.isFinite(assessment.minimumScore)
      || assessment.minimumScore < 0 || assessment.minimumScore > 100,
    'PROFESSION_COURSE:ASSESSMENT_SCORE');
    addError(errors, ![1, 2, 3].includes(assessment.minimumReviewerCount),
      'PROFESSION_COURSE:ASSESSMENT_REVIEWERS');
    if (assessment.required) {
      addError(errors, !assessment.allowedAssessmentKinds.length,
        'PROFESSION_COURSE:ASSESSMENT_KIND_REQUIRED');
    }
  }

  addError(errors, !Array.isArray(definition.learningObjectives) || definition.learningObjectives.length < 1
    || definition.learningObjectives.length > 30
    || definition.learningObjectives.some(value => typeof value !== 'string' || !value.trim()),
  'PROFESSION_COURSE:LEARNING_OBJECTIVES');
  addError(errors, !Array.isArray(definition.tags)
    || definition.tags.some(value => typeof value !== 'string' || !value.trim())
    || new Set(definition.tags).size !== definition.tags.length,
  'PROFESSION_COURSE:TAGS');
  const allowedLocks = new Set(LOCKED_FIELDS);
  addError(errors, !Array.isArray(definition.lockedFields)
    || definition.lockedFields.some(field => !allowedLocks.has(field))
    || new Set(definition.lockedFields).size !== definition.lockedFields.length,
  'PROFESSION_COURSE:LOCKED_FIELDS');
  addError(errors, !['player-authored', 'ai-proposal', 'world-evolution'].includes(definition.provenance?.sourceKind)
    || !ID_PATTERN.test(definition.provenance?.sourceId || '') || definition.provenance?.catalogVersion !== 1,
  'PROFESSION_COURSE:PROVENANCE');
  return [...new Set(errors)];
}

function validateProposal(input: {
  current: ProfessionCourseDefinitionV1;
  candidate: ProfessionCourseDefinitionV1;
  source: 'manual' | 'ai';
}): string[] {
  const errors: string[] = [];
  const { current, candidate, source } = input;
  addError(errors, candidate.id !== current.id, 'PROFESSION_COURSE_PROPOSAL:IDENTITY');
  addError(errors, candidate.definitionVersion !== current.definitionVersion + 1,
    'PROFESSION_COURSE_PROPOSAL:VERSION');
  if (source === 'ai') {
    addError(errors, JSON.stringify(candidate.lockedFields) !== JSON.stringify(current.lockedFields),
      'PROFESSION_COURSE_PROPOSAL:LOCK_SET');
    for (const field of current.lockedFields) {
      addError(errors, JSON.stringify(candidate[field]) !== JSON.stringify(current[field]),
        'PROFESSION_COURSE_PROPOSAL:LOCKED_FIELD:' + field);
    }
    addError(errors, candidate.lifecycle !== 'proposed' && candidate.lifecycle !== current.lifecycle,
      'PROFESSION_COURSE_PROPOSAL:AI_ACTIVATION');
  }
  return [...new Set(errors)];
}

function currentDefinitionsFromRows(
  rows: readonly ProfessionCourseLibraryVersionRecordV1[],
): ProfessionCourseDefinitionV1[] {
  const latest = new Map<string, ProfessionCourseLibraryVersionRecordV1>();
  for (const row of rows) {
    const prior = latest.get(row.definition.id);
    if (!prior || prior.definition.definitionVersion < row.definition.definitionVersion) latest.set(row.definition.id, row);
  }
  return [...latest.values()].map(row => clone(row.definition)).sort((a, b) => a.id.localeCompare(b.id));
}

function hasCourseCycle(definitions: readonly ProfessionCourseDefinitionV1[]): boolean {
  const byId = new Map(definitions.map(row => [row.id, row]));
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string): boolean => {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id);
    const current = byId.get(id);
    for (const dependency of current?.prerequisiteCourseIds || []) {
      if (byId.has(dependency) && visit(dependency)) return true;
    }
    visiting.delete(id);
    visited.add(id);
    return false;
  };
  for (const row of definitions) if (visit(row.id)) return true;
  return false;
}

export function validateProfessionCourseLibraryStateV1(
  state: ProfessionCourseLibraryStateV1,
  professionLibrary: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
): string[] {
  const errors: string[] = [];
  if (!state || typeof state !== 'object' || Array.isArray(state)) return ['PROFESSION_COURSE_LIBRARY:STATE_INVALID'];
  addError(errors, state.schemaVersion !== PROFESSION_COURSE_LIBRARY_SCHEMA_VERSION_V1,
    'PROFESSION_COURSE_LIBRARY:SCHEMA_VERSION');
  addError(errors, !Number.isSafeInteger(state.revision) || state.revision < 0,
    'PROFESSION_COURSE_LIBRARY:REVISION');
  addError(errors, !Array.isArray(state.records), 'PROFESSION_COURSE_LIBRARY:RECORDS_NOT_ARRAY');
  if (!Array.isArray(state.records)) return [...new Set(errors)];

  const seen = new Set<string>();
  const grouped = new Map<string, ProfessionCourseLibraryVersionRecordV1[]>();
  for (const row of state.records) {
    if (!row || typeof row !== 'object' || !row.definition || typeof row.definition !== 'object') {
      errors.push('PROFESSION_COURSE_LIBRARY:RECORD_INVALID');
      continue;
    }
    const definition = row.definition;
    addError(errors, row.schemaVersion !== 1, 'PROFESSION_COURSE_LIBRARY:RECORD_SCHEMA');
    addError(errors, row.recordId !== recordId(definition) || !RECORD_ID_PATTERN.test(row.recordId || ''),
      'PROFESSION_COURSE_LIBRARY:RECORD_ID');
    addError(errors, !['create', 'baseline', 'duplicate', 'update', 'activate', 'retire'].includes(row.changeKind),
      'PROFESSION_COURSE_LIBRARY:CHANGE_KIND');
    addError(errors, !Number.isFinite(row.createdAtWorldHours) || row.createdAtWorldHours < 0,
      'PROFESSION_COURSE_LIBRARY:CREATED_AT');
    if (row.changeKind === 'activate') {
      const evidence = row.activationEvidence;
      addError(errors, !evidence || typeof evidence !== 'object', 'PROFESSION_COURSE_LIBRARY:ACTIVATION_EVIDENCE_MISSING');
      if (evidence && typeof evidence === 'object') {
        addError(errors, !ID_PATTERN.test(evidence.approvedByCharacterId || ''), 'PROFESSION_COURSE_LIBRARY:ACTIVATION_APPROVER_INVALID');
        addError(errors, !Number.isFinite(evidence.approvedAtWorldHours) || evidence.approvedAtWorldHours !== row.createdAtWorldHours,
          'PROFESSION_COURSE_LIBRARY:ACTIVATION_TIME_INVALID');
        addError(errors, !Number.isSafeInteger(evidence.sourceDefinitionVersion) || evidence.sourceDefinitionVersion < 1
          || evidence.sourceDefinitionVersion !== definition.definitionVersion - 1,
          'PROFESSION_COURSE_LIBRARY:ACTIVATION_SOURCE_VERSION_INVALID');
      }
    } else addError(errors, row.activationEvidence !== undefined, 'PROFESSION_COURSE_LIBRARY:UNEXPECTED_ACTIVATION_EVIDENCE');
    if (seen.has(row.recordId)) errors.push('PROFESSION_COURSE_LIBRARY:DUPLICATE_RECORD:' + row.recordId);
    seen.add(row.recordId);
    const profession = getProfessionSnapshot(professionLibrary, definition.professionDefinitionId, definition.professionDefinitionVersion);
    if (!profession) {
      errors.push('PROFESSION_COURSE_LIBRARY:PROFESSION_SNAPSHOT_MISSING:' + definition.id);
    } else {
      errors.push(...validateProfessionCourseDefinitionV1(definition, profession)
        .map(error => definition.id + '@' + definition.definitionVersion + ':' + error));
    }
    const rows = grouped.get(definition.id) || [];
    rows.push(row);
    grouped.set(definition.id, rows);
  }

  for (const [courseId, records] of grouped) {
    const sorted = records.slice().sort((a, b) => a.definition.definitionVersion - b.definition.definitionVersion);
    addError(errors, sorted[0]?.definition.definitionVersion !== 1,
      'PROFESSION_COURSE_LIBRARY:HISTORY_START:' + courseId);
    sorted.forEach((row, index) => {
      addError(errors, row.definition.definitionVersion !== index + 1,
        'PROFESSION_COURSE_LIBRARY:HISTORY_GAP:' + courseId);
      if (index === 0) addError(errors, !['create', 'baseline', 'duplicate'].includes(row.changeKind),
        'PROFESSION_COURSE_LIBRARY:INITIAL_CHANGE:' + courseId);
      else {
        addError(errors, !['update', 'activate', 'retire'].includes(row.changeKind),
          'PROFESSION_COURSE_LIBRARY:FOLLOWUP_CHANGE:' + courseId);
        if (row.changeKind === 'activate') {
          const previous = sorted[index - 1].definition;
          const previousContent = clone(previous) as Partial<ProfessionCourseDefinitionV1>;
          const activatedContent = clone(row.definition) as Partial<ProfessionCourseDefinitionV1>;
          delete previousContent.definitionVersion; delete previousContent.lifecycle;
          delete activatedContent.definitionVersion; delete activatedContent.lifecycle;
          addError(errors, !['draft', 'proposed'].includes(previous.lifecycle),
            'PROFESSION_COURSE_LIBRARY:ACTIVATION_SOURCE_LIFECYCLE:' + courseId);
          addError(errors, row.definition.lifecycle !== 'active',
            'PROFESSION_COURSE_LIBRARY:ACTIVATION_TARGET_LIFECYCLE:' + courseId);
          addError(errors, JSON.stringify(previousContent) !== JSON.stringify(activatedContent),
            'PROFESSION_COURSE_LIBRARY:ACTIVATION_MUTATES_CONTENT:' + courseId);
          addError(errors, row.activationEvidence?.sourceDefinitionVersion !== previous.definitionVersion,
            'PROFESSION_COURSE_LIBRARY:ACTIVATION_EVIDENCE_SOURCE:' + courseId);
        }
      }
    });
  }

  const current = currentDefinitionsFromRows(state.records);
  addError(errors, hasCourseCycle(current.filter(row => row.lifecycle !== 'retired')),
    'PROFESSION_COURSE_LIBRARY:PREREQUISITE_CYCLE');
  const currentById = new Map(current.map(row => [row.id, row]));
  for (const row of current.filter(item => item.lifecycle !== 'retired')) {
    for (const prerequisiteId of row.prerequisiteCourseIds) {
      const prerequisite = currentById.get(prerequisiteId);
      if (!prerequisite || prerequisite.lifecycle === 'retired') {
        errors.push('PROFESSION_COURSE_LIBRARY:PREREQUISITE_MISSING_OR_RETIRED:' + row.id + ':' + prerequisiteId);
      } else if (prerequisite.professionDefinitionId !== row.professionDefinitionId) {
        errors.push('PROFESSION_COURSE_LIBRARY:PREREQUISITE_PROFESSION_MISMATCH:' + row.id + ':' + prerequisiteId);
      }
    }
  }
  return [...new Set(errors)];
}

function assertValidState(
  state: ProfessionCourseLibraryStateV1,
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
): ProfessionCourseLibraryStateV1 {
  const errors = validateProfessionCourseLibraryStateV1(state, professions);
  if (errors.length) throw new Error('PROFESSION_COURSE_LIBRARY:MUTATION_REJECTED:' + errors.join('|'));
  return state;
}
function assertWorldHour(value: number): void {
  if (!Number.isFinite(value) || value < 0) throw new Error('PROFESSION_COURSE_LIBRARY:WORLD_HOUR_INVALID');
}
function makeRecord(
  definition: ProfessionCourseDefinitionV1,
  changeKind: ProfessionCourseLibraryVersionRecordV1['changeKind'],
  worldHours: number,
  activationEvidence?: ProfessionCourseLibraryVersionRecordV1['activationEvidence'],
): ProfessionCourseLibraryVersionRecordV1 {
  return { schemaVersion: 1, recordId: recordId(definition), changeKind, createdAtWorldHours: worldHours,
    definition: clone(definition), ...(activationEvidence ? { activationEvidence: clone(activationEvidence) } : {}) };
}
function appendRecords(
  state: ProfessionCourseLibraryStateV1,
  additions: readonly ProfessionCourseLibraryVersionRecordV1[],
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
): ProfessionCourseLibraryStateV1 {
  return assertValidState({
    schemaVersion: 1, revision: state.revision + 1,
    records: [...state.records.map(clone), ...additions.map(clone)],
  }, professions);
}

function assertNewDefinition(
  definition: ProfessionCourseDefinitionV1,
  source: 'manual' | 'ai',
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
): void {
  if (!definition || definition.definitionVersion !== 1) throw new Error('PROFESSION_COURSE_LIBRARY:CREATE_VERSION_MUST_BE_ONE');
  if (!['draft', 'proposed'].includes(definition.lifecycle)) throw new Error('PROFESSION_COURSE_LIBRARY:CREATE_CANNOT_ACTIVATE');
  if (definition.provenance.sourceKind !== (source === 'ai' ? 'ai-proposal' : 'player-authored')) {
    throw new Error('PROFESSION_COURSE_LIBRARY:CREATE_PROVENANCE_MISMATCH');
  }
  if (source === 'ai' && definition.lifecycle !== 'proposed') throw new Error('PROFESSION_COURSE_LIBRARY:AI_CREATE_MUST_BE_PROPOSED');
  const profession = getProfessionSnapshot(professions, definition.professionDefinitionId, definition.professionDefinitionVersion);
  if (!profession) throw new Error('PROFESSION_COURSE_LIBRARY:PROFESSION_NOT_FOUND');
  const errors = validateProfessionCourseDefinitionV1(definition, profession);
  if (errors.length) throw new Error('PROFESSION_COURSE_LIBRARY:DEFINITION_INVALID:' + errors.join('|'));
}

export function resolveCurrentProfessionCourseCatalogV1(
  state: ProfessionCourseLibraryStateV1,
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
  options: { includeRetired?: boolean } = {},
): ProfessionCourseDefinitionV1[] {
  const errors = validateProfessionCourseLibraryStateV1(state, professions);
  if (errors.length) throw new Error('PROFESSION_COURSE_LIBRARY:STATE_INVALID:' + errors.join('|'));
  return currentDefinitionsFromRows(state.records)
    .filter(row => options.includeRetired === true || row.lifecycle !== 'retired')
    .map(clone);
}

export function createProfessionCourseDefinitionV1(
  state: ProfessionCourseLibraryStateV1,
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
  input: ProfessionCourseCreateInputV1,
): ProfessionCourseLibraryStateV1 {
  assertWorldHour(input.createdAtWorldHours);
  assertValidState(clone(state), professions);
  assertNewDefinition(input.definition, input.source, professions);
  if (currentDefinitionsFromRows(state.records).some(row => row.id === input.definition.id)) {
    throw new Error('PROFESSION_COURSE_LIBRARY:DEFINITION_ID_EXISTS:' + input.definition.id);
  }
  return appendRecords(state, [makeRecord(input.definition, 'create', input.createdAtWorldHours)], professions);
}

export function createProfessionCourseDefinitionsBulkV1(
  state: ProfessionCourseLibraryStateV1,
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
  input: ProfessionCourseBulkCreateInputV1,
): ProfessionCourseLibraryStateV1 {
  assertWorldHour(input.createdAtWorldHours);
  assertValidState(clone(state), professions);
  if (!Array.isArray(input.definitions) || input.definitions.length < 1
    || input.definitions.length > MAX_PROFESSION_COURSE_BULK_CREATE_V1) {
    throw new Error('PROFESSION_COURSE_LIBRARY:BULK_SIZE_INVALID');
  }
  const existing = new Set(currentDefinitionsFromRows(state.records).map(row => row.id));
  const batch = new Set<string>();
  for (const definition of input.definitions) {
    assertNewDefinition(definition, input.source, professions);
    if (existing.has(definition.id) || batch.has(definition.id)) {
      throw new Error('PROFESSION_COURSE_LIBRARY:BULK_DUPLICATE_ID:' + definition.id);
    }
    batch.add(definition.id);
  }
  return appendRecords(state, input.definitions.map(definition =>
    makeRecord(definition, 'create', input.createdAtWorldHours)), professions);
}

export function updateProfessionCourseDefinitionV1(input: {
  state: ProfessionCourseLibraryStateV1;
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1;
  courseId: string;
  expectedVersion: number;
  candidate: ProfessionCourseDefinitionV1;
  source: 'manual' | 'ai';
  updatedAtWorldHours: number;
}): ProfessionCourseLibraryStateV1 {
  assertWorldHour(input.updatedAtWorldHours);
  assertValidState(clone(input.state), input.professions);
  const current = currentDefinitionsFromRows(input.state.records).find(row => row.id === input.courseId);
  if (!current || current.definitionVersion !== input.expectedVersion) {
    throw new Error('PROFESSION_COURSE_LIBRARY:VERSION_CONFLICT');
  }
  if (input.candidate.id !== current.id || input.candidate.definitionVersion !== current.definitionVersion + 1) {
    throw new Error('PROFESSION_COURSE_LIBRARY:IDENTITY_OR_VERSION_INVALID');
  }
  if (input.candidate.lifecycle === 'active' && current.lifecycle !== 'active') {
    throw new Error('PROFESSION_COURSE_LIBRARY:ACTIVATION_REQUIRES_DELIVERY_GATE');
  }
  const profession = getProfessionSnapshot(input.professions, current.professionDefinitionId, current.professionDefinitionVersion);
  if (!profession) throw new Error('PROFESSION_COURSE_LIBRARY:PROFESSION_NOT_FOUND');
  const errors = validateProfessionCourseDefinitionV1(input.candidate, profession);
  if (errors.length) throw new Error('PROFESSION_COURSE_LIBRARY:DEFINITION_INVALID:' + errors.join('|'));
  if (input.source === 'ai') {
    const proposalErrors = validateProposal({ current, candidate: input.candidate, source: 'ai' });
    if (proposalErrors.length) throw new Error('PROFESSION_COURSE_LIBRARY:PROPOSAL_REJECTED:' + proposalErrors.join('|'));
  }
  return appendRecords(input.state, [makeRecord(input.candidate, 'update', input.updatedAtWorldHours)], input.professions);
}

/** Append an explicitly approved active version; the pinned Profession snapshot must already be active. */
export function activateProfessionCourseDefinitionV1(input: {
  state: ProfessionCourseLibraryStateV1;
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1;
  courseId: string;
  expectedVersion: number;
  actorCharacterId: string;
  activatedAtWorldHours: number;
}): ProfessionCourseLibraryStateV1 {
  assertWorldHour(input.activatedAtWorldHours);
  assertValidState(clone(input.state), input.professions);
  if (!ID_PATTERN.test(input.actorCharacterId || '')) throw new Error('PROFESSION_COURSE_LIBRARY:ACTIVATION_APPROVER_INVALID');
  const current = currentDefinitionsFromRows(input.state.records).find(row => row.id === input.courseId);
  if (!current || current.definitionVersion !== input.expectedVersion) {
    throw new Error('PROFESSION_COURSE_LIBRARY:VERSION_CONFLICT');
  }
  if (current.lifecycle === 'active') throw new Error('PROFESSION_COURSE_LIBRARY:ALREADY_ACTIVE');
  if (current.lifecycle === 'retired') throw new Error('PROFESSION_COURSE_LIBRARY:CANNOT_ACTIVATE_RETIRED');
  if (current.lifecycle !== 'draft' && current.lifecycle !== 'proposed') {
    throw new Error('PROFESSION_COURSE_LIBRARY:ACTIVATION_LIFECYCLE_INVALID');
  }
  const profession = getProfessionSnapshot(input.professions, current.professionDefinitionId, current.professionDefinitionVersion);
  if (!profession) throw new Error('PROFESSION_COURSE_LIBRARY:PROFESSION_NOT_FOUND');
  if (profession.lifecycle !== 'active') throw new Error('PROFESSION_COURSE_LIBRARY:PINNED_PROFESSION_NOT_ACTIVE');
  const candidate: ProfessionCourseDefinitionV1 = {
    ...clone(current), definitionVersion: current.definitionVersion + 1, lifecycle: 'active',
  };
  const errors = validateProfessionCourseDefinitionV1(candidate, profession);
  if (errors.length) throw new Error('PROFESSION_COURSE_LIBRARY:ACTIVATION_DEFINITION_INVALID:' + errors.join('|'));
  return appendRecords(input.state, [makeRecord(candidate, 'activate', input.activatedAtWorldHours, {
    approvedByCharacterId: input.actorCharacterId,
    approvedAtWorldHours: input.activatedAtWorldHours,
    sourceDefinitionVersion: current.definitionVersion,
  })], input.professions);
}

export function duplicateProfessionCourseDefinitionV1(input: {
  state: ProfessionCourseLibraryStateV1;
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1;
  sourceCourseId: string;
  newCourseId: string;
  newDisplayName: string;
  createdAtWorldHours: number;
}): ProfessionCourseLibraryStateV1 {
  assertWorldHour(input.createdAtWorldHours);
  assertValidState(clone(input.state), input.professions);
  if (!ID_PATTERN.test(input.newCourseId || '')) throw new Error('PROFESSION_COURSE_LIBRARY:DUPLICATE_ID_INVALID');
  if (!input.newDisplayName?.trim()) throw new Error('PROFESSION_COURSE_LIBRARY:DUPLICATE_NAME_REQUIRED');
  const current = currentDefinitionsFromRows(input.state.records).find(row => row.id === input.sourceCourseId);
  if (!current) throw new Error('PROFESSION_COURSE_LIBRARY:DUPLICATE_SOURCE_NOT_FOUND');
  if (currentDefinitionsFromRows(input.state.records).some(row => row.id === input.newCourseId)) {
    throw new Error('PROFESSION_COURSE_LIBRARY:DEFINITION_ID_EXISTS:' + input.newCourseId);
  }
  const candidate: ProfessionCourseDefinitionV1 = {
    ...clone(current), id: input.newCourseId, displayName: input.newDisplayName.trim(),
    definitionVersion: 1, lifecycle: 'draft',
    provenance: { sourceKind: 'player-authored', sourceId: input.newCourseId, catalogVersion: 1 },
  };
  assertNewDefinition(candidate, 'manual', input.professions);
  return appendRecords(input.state, [makeRecord(candidate, 'duplicate', input.createdAtWorldHours)], input.professions);
}

export function retireProfessionCourseDefinitionV1(input: {
  state: ProfessionCourseLibraryStateV1;
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1;
  courseId: string;
  expectedVersion: number;
  retiredAtWorldHours: number;
}): ProfessionCourseLibraryStateV1 {
  assertWorldHour(input.retiredAtWorldHours);
  assertValidState(clone(input.state), input.professions);
  const current = currentDefinitionsFromRows(input.state.records).find(row => row.id === input.courseId);
  if (!current || current.definitionVersion !== input.expectedVersion) {
    throw new Error('PROFESSION_COURSE_LIBRARY:VERSION_CONFLICT');
  }
  if (current.lifecycle === 'retired') throw new Error('PROFESSION_COURSE_LIBRARY:ALREADY_RETIRED');
  if (currentDefinitionsFromRows(input.state.records).some(row =>
    row.lifecycle !== 'retired' && row.prerequisiteCourseIds.includes(input.courseId))) {
    throw new Error('PROFESSION_COURSE_LIBRARY:COURSE_HAS_DEPENDENTS');
  }
  const retired = { ...clone(current), definitionVersion: current.definitionVersion + 1, lifecycle: 'retired' as const };
  return appendRecords(input.state, [makeRecord(retired, 'retire', input.retiredAtWorldHours)], input.professions);
}

export function getProfessionCourseReferencesV1(
  state: ProfessionCourseLibraryStateV1,
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
  targetCourseId: string,
): ProfessionCourseReferenceV1[] {
  const current = resolveCurrentProfessionCourseCatalogV1(state, professions, { includeRetired: true });
  return current.filter(row => row.prerequisiteCourseIds.includes(targetCourseId)).map(row => ({
    sourceCourseId: row.id,
    sourceDisplayName: row.displayName,
    targetCourseId,
    professionDefinitionId: row.professionDefinitionId,
  }));
}

export function filterProfessionCourseCatalogV1(
  state: ProfessionCourseLibraryStateV1,
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
  filter: ProfessionCourseLibraryFilterV1 = {},
): ProfessionCourseDefinitionV1[] {
  return resolveCurrentProfessionCourseCatalogV1(state, professions, {
    includeRetired: filter.includeRetired,
  })
    .filter(row => !filter.professionDefinitionId || row.professionDefinitionId === filter.professionDefinitionId)
    .filter(row => !filter.courseKind || row.courseKind === filter.courseKind)
    .filter(row => !filter.lifecycle || row.lifecycle === filter.lifecycle);
}
