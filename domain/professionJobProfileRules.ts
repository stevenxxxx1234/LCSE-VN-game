import { ABILITY_CATEGORY_CATALOG } from './abilityCatalog';
import type { ProfessionDefinitionV1 } from './professionDefinitionCatalog';
import {
  PROFESSION_DEFINITION_CATALOG_V1,
  validateProfessionDefinitionTextV1,
  validateProfessionDefinitionV1,
} from './professionDefinitionCatalog';
import type { ProfessionDefinitionLibraryStateV1 } from './professionDefinitionLibrary';

export type ProfessionJobProfileLifecycleV1 = 'draft' | 'proposed' | 'active' | 'retired';
export type ProfessionJobProfileSourceKindV1 = 'player-authored' | 'ai-proposal' | 'world-evolution' | 'system-seed';

export interface ProfessionJobProfileSkillRequirementV1 {
  skillNodeId: string;
  /** Skill rank is independent from the Profession career grade (life 5 / cultivation 12). */
  minimumSkillTier: number;
  required: boolean;
}

export interface ProfessionJobProfileDefinitionV1 {
  schemaVersion: 1;
  definitionVersion: number;
  id: string;
  displayName: string;
  description: string;
  lifecycle: ProfessionJobProfileLifecycleV1;
  professionDefinitionId: string;
  professionDefinitionVersion: number;
  careerTrack: ProfessionDefinitionV1['careerTrack'];
  minimumCareerGrade: number;
  skillRequirements: ProfessionJobProfileSkillRequirementV1[];
  requiredQualificationIds: string[];
  requiredCourseIds: string[];
  requiredBookIds: string[];
  requiredToolIds: string[];
  requiredFacilityIds: string[];
  responsibilities: string[];
  tags: string[];
  lockedFields: Array<
    | 'professionDefinitionId'
    | 'professionDefinitionVersion'
    | 'careerTrack'
    | 'minimumCareerGrade'
    | 'skillRequirements'
    | 'requiredQualificationIds'
    | 'requiredCourseIds'
    | 'requiredBookIds'
    | 'requiredToolIds'
    | 'requiredFacilityIds'
  >;
  provenance: {
    sourceKind: ProfessionJobProfileSourceKindV1;
    sourceId: string;
    catalogVersion: 1;
  };
}

const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u;
const LOCKED_FIELDS = new Set<ProfessionJobProfileDefinitionV1['lockedFields'][number]>([
  'professionDefinitionId', 'professionDefinitionVersion', 'careerTrack', 'minimumCareerGrade',
  'skillRequirements', 'requiredQualificationIds', 'requiredCourseIds', 'requiredBookIds',
  'requiredToolIds', 'requiredFacilityIds',
]);
const LIFECYCLES = new Set<ProfessionJobProfileLifecycleV1>(['draft', 'proposed', 'active', 'retired']);
const SOURCES = new Set<ProfessionJobProfileSourceKindV1>([
  'player-authored', 'ai-proposal', 'world-evolution', 'system-seed',
]);

function addError(errors: string[], condition: boolean, code: string): void {
  if (condition) errors.push(code);
}
function validateIdList(values: readonly string[], code: string, errors: string[]): void {
  addError(errors, !Array.isArray(values), code + ':NOT_ARRAY');
  if (!Array.isArray(values)) return;
  addError(errors, values.some(value => typeof value !== 'string' || !ID_PATTERN.test(value)), code + ':INVALID_ID');
  addError(errors, new Set(values).size !== values.length, code + ':DUPLICATE');
}
function validateTextList(values: readonly string[], code: string, errors: string[]): void {
  addError(errors, !Array.isArray(values) || values.length === 0, code + ':EMPTY');
  if (!Array.isArray(values)) return;
  addError(errors, values.some(value => typeof value !== 'string' || !value.trim()), code + ':INVALID_TEXT');
  addError(errors, new Set(values).size !== values.length, code + ':DUPLICATE');
  values.forEach((value, index) => {
    if (typeof value === 'string') {
      for (const error of validateProfessionDefinitionTextV1(value)) errors.push(code + '[' + index + ']:' + error);
    }
  });
}
function validateText(value: string, code: string, errors: string[]): void {
  if (typeof value !== 'string' || !value.trim()) {
    errors.push(code + ':EMPTY');
    return;
  }
  for (const error of validateProfessionDefinitionTextV1(value)) errors.push(code + ':' + error);
}

export function resolveProfessionDefinitionSnapshotForJobProfileV1(
  professions: ProfessionDefinitionLibraryStateV1,
  professionDefinitionId: string,
  professionDefinitionVersion: number,
): ProfessionDefinitionV1 | null {
  if (!professions || !Array.isArray(professions.records)) return null;
  const historical = professions.records.find(row =>
    row?.definition?.id === professionDefinitionId
    && row.definition.definitionVersion === professionDefinitionVersion);
  if (historical) return structuredClone(historical.definition);
  if (professionDefinitionVersion === 1) {
    const seed = PROFESSION_DEFINITION_CATALOG_V1.find(row => row.id === professionDefinitionId);
    if (seed) return structuredClone(seed);
  }
  return null;
}

export function validateProfessionJobProfileDefinitionV1(
  definition: ProfessionJobProfileDefinitionV1,
  profession: ProfessionDefinitionV1,
): string[] {
  const errors: string[] = [];
  if (!definition || typeof definition !== 'object' || Array.isArray(definition)) {
    return ['PROFESSION_JOB_PROFILE:INVALID'];
  }
  if (!profession || typeof profession !== 'object' || Array.isArray(profession)) {
    return ['PROFESSION_JOB_PROFILE:PROFESSION_INVALID'];
  }
  const professionErrors = validateProfessionDefinitionV1(profession);
  if (professionErrors.length) {
    return ['PROFESSION_JOB_PROFILE:PROFESSION_SCHEMA_INVALID:' + professionErrors.join('|')];
  }

  addError(errors, definition.schemaVersion !== 1, 'PROFESSION_JOB_PROFILE:SCHEMA');
  addError(errors, !Number.isSafeInteger(definition.definitionVersion) || definition.definitionVersion < 1, 'PROFESSION_JOB_PROFILE:VERSION');
  addError(errors, !ID_PATTERN.test(definition.id || ''), 'PROFESSION_JOB_PROFILE:ID');
  validateText(definition.displayName, 'PROFESSION_JOB_PROFILE:NAME', errors);
  validateText(definition.description, 'PROFESSION_JOB_PROFILE:DESCRIPTION', errors);
  addError(errors, !LIFECYCLES.has(definition.lifecycle), 'PROFESSION_JOB_PROFILE:LIFECYCLE');

  addError(errors, definition.professionDefinitionId !== profession.id, 'PROFESSION_JOB_PROFILE:PROFESSION_BINDING');
  addError(errors, definition.professionDefinitionVersion !== profession.definitionVersion, 'PROFESSION_JOB_PROFILE:PROFESSION_VERSION_BINDING');
  addError(errors, !profession.jobProfileIds.includes(definition.id), 'PROFESSION_JOB_PROFILE:NOT_LINKED_FROM_PROFESSION');
  addError(errors, definition.careerTrack !== profession.careerTrack, 'PROFESSION_JOB_PROFILE:CAREER_TRACK_MISMATCH');
  addError(errors, !Number.isSafeInteger(definition.minimumCareerGrade)
    || definition.minimumCareerGrade < 1 || definition.minimumCareerGrade > profession.careerTierCap,
  'PROFESSION_JOB_PROFILE:MINIMUM_CAREER_GRADE');

  addError(errors, !Array.isArray(definition.skillRequirements), 'PROFESSION_JOB_PROFILE:SKILL_REQUIREMENTS');
  if (Array.isArray(definition.skillRequirements)) {
    const seen = new Set<string>();
    for (const requirement of definition.skillRequirements) {
      if (!requirement || typeof requirement !== 'object' || Array.isArray(requirement)) {
        errors.push('PROFESSION_JOB_PROFILE:SKILL_REQUIREMENT_INVALID');
        continue;
      }
      addError(errors, !ID_PATTERN.test(requirement.skillNodeId || ''), 'PROFESSION_JOB_PROFILE:SKILL_NODE_ID');
      addError(errors, seen.has(requirement.skillNodeId), 'PROFESSION_JOB_PROFILE:SKILL_NODE_DUPLICATE');
      seen.add(requirement.skillNodeId);
      const node = profession.skillTree.nodes.find(row => row.nodeId === requirement.skillNodeId);
      addError(errors, !node, 'PROFESSION_JOB_PROFILE:SKILL_NODE_NOT_IN_PROFESSION_TREE');
      const category = node && ABILITY_CATEGORY_CATALOG.find(row => row.id === node.skillCategory);
      addError(errors, !Number.isSafeInteger(requirement.minimumSkillTier)
        || requirement.minimumSkillTier < (node?.minimumSkillTier ?? 1)
        || requirement.minimumSkillTier > (category?.maxTier ?? 0),
      'PROFESSION_JOB_PROFILE:SKILL_TIER');
      addError(errors, typeof requirement.required !== 'boolean', 'PROFESSION_JOB_PROFILE:SKILL_REQUIRED_FLAG');
    }
  }

  validateIdList(definition.requiredQualificationIds || [], 'PROFESSION_JOB_PROFILE:QUALIFICATIONS', errors);
  validateIdList(definition.requiredCourseIds || [], 'PROFESSION_JOB_PROFILE:COURSES', errors);
  validateIdList(definition.requiredBookIds || [], 'PROFESSION_JOB_PROFILE:BOOKS', errors);
  validateIdList(definition.requiredToolIds || [], 'PROFESSION_JOB_PROFILE:TOOLS', errors);
  validateIdList(definition.requiredFacilityIds || [], 'PROFESSION_JOB_PROFILE:FACILITIES', errors);

  addError(errors, definition.requiredQualificationIds.some(id => !profession.qualificationIds.includes(id)),
    'PROFESSION_JOB_PROFILE:QUALIFICATION_NOT_LINKED');
  addError(errors, definition.requiredCourseIds.some(id => !profession.courseIds.includes(id)),
    'PROFESSION_JOB_PROFILE:COURSE_NOT_LINKED');
  addError(errors, definition.requiredBookIds.some(id => !profession.bookIds.includes(id)),
    'PROFESSION_JOB_PROFILE:BOOK_NOT_LINKED');
  addError(errors, definition.requiredToolIds.some(id => !profession.toolIds.includes(id)),
    'PROFESSION_JOB_PROFILE:TOOL_NOT_LINKED');
  addError(errors, definition.requiredFacilityIds.some(id => !profession.facilityIds.includes(id)),
    'PROFESSION_JOB_PROFILE:FACILITY_NOT_LINKED');

  validateTextList(definition.responsibilities, 'PROFESSION_JOB_PROFILE:RESPONSIBILITIES', errors);
  validateTextList(definition.tags, 'PROFESSION_JOB_PROFILE:TAGS', errors);
  addError(errors, !Array.isArray(definition.lockedFields)
    || definition.lockedFields.some(field => !LOCKED_FIELDS.has(field))
    || new Set(definition.lockedFields).size !== definition.lockedFields.length,
  'PROFESSION_JOB_PROFILE:LOCKED_FIELDS');
  addError(errors, !SOURCES.has(definition.provenance?.sourceKind)
    || !ID_PATTERN.test(definition.provenance?.sourceId || '')
    || definition.provenance?.catalogVersion !== 1,
  'PROFESSION_JOB_PROFILE:PROVENANCE');
  return [...new Set(errors)];
}

export function validateProfessionJobProfileAiProposalV1(input: {
  current: ProfessionJobProfileDefinitionV1;
  candidate: ProfessionJobProfileDefinitionV1;
}): string[] {
  const errors: string[] = [];
  if (input.candidate.id !== input.current.id) errors.push('PROFESSION_JOB_PROFILE_AI:IDENTITY');
  if (input.candidate.definitionVersion !== input.current.definitionVersion + 1) {
    errors.push('PROFESSION_JOB_PROFILE_AI:VERSION');
  }
  if (JSON.stringify(input.candidate.lockedFields) !== JSON.stringify(input.current.lockedFields)) {
    errors.push('PROFESSION_JOB_PROFILE_AI:LOCK_SET');
  }
  for (const field of input.current.lockedFields) {
    if (JSON.stringify(input.candidate[field]) !== JSON.stringify(input.current[field])) {
      errors.push('PROFESSION_JOB_PROFILE_AI:LOCKED_FIELD:' + field);
    }
  }
  if (input.candidate.lifecycle !== 'proposed' && input.candidate.lifecycle !== input.current.lifecycle) {
    errors.push('PROFESSION_JOB_PROFILE_AI:ACTIVATION');
  }
  return [...new Set(errors)];
}

export function assertProfessionJobProfileDraftOnlyV1(
  definition: ProfessionJobProfileDefinitionV1,
): void {
  if (!['draft', 'proposed'].includes(definition.lifecycle)) {
    throw new Error('PROFESSION_JOB_PROFILE:ACTIVATION_REQUIRES_FACTION_JOB_OPENING_BINDING_GATE');
  }
}
