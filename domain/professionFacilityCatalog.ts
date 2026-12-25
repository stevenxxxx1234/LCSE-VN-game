import {
  PROFESSION_DEFINITION_CATALOG_V1,
  validateProfessionDefinitionV1,
  validateProfessionDefinitionTextV1,
  type ProfessionDefinitionV1,
  type ProfessionTrackV1,
} from './professionDefinitionCatalog';

export type ProfessionFacilityLifecycleV1 = 'draft' | 'proposed' | 'active' | 'retired';
export type ProfessionFacilityKindV1 =
  | 'school'
  | 'classroom'
  | 'workshop'
  | 'practice-center'
  | 'testing-center'
  | 'library';
export type ProfessionFacilityDeliveryModeV1 =
  | 'classroom'
  | 'workshop'
  | 'practical'
  | 'mentorship'
  | 'remote';
export type ProfessionFacilityAccessPolicyV1 =
  | 'open'
  | 'enrollment'
  | 'qualification-required'
  | 'organization-approval';

export interface ProfessionFacilityDefinitionV1 {
  schemaVersion: 1;
  definitionVersion: number;
  id: string;
  displayName: string;
  description: string;
  lifecycle: ProfessionFacilityLifecycleV1;
  /** The exact profession definition version whose skill/curriculum rules this blueprint serves. */
  professionDefinitionId: string;
  professionDefinitionVersion: number;
  careerTrack: ProfessionTrackV1;
  facilityKind: ProfessionFacilityKindV1;
  supportedSkillNodeIds: string[];
  supportedCourseIds: string[];
  requiredQualificationIds: string[];
  requiredBookIds: string[];
  requiredToolIds: string[];
  learnerCapacity: number;
  instructorCapacity: number;
  staffCapacity: number;
  maximumConcurrentCourses: number;
  operatingWorldHoursPerCycle: number;
  deliveryModes: ProfessionFacilityDeliveryModeV1[];
  accessPolicy: ProfessionFacilityAccessPolicyV1;
  serviceCapabilities: string[];
  tags: string[];
  lockedFields: Array<
    | 'professionDefinitionId'
    | 'professionDefinitionVersion'
    | 'careerTrack'
    | 'facilityKind'
    | 'supportedSkillNodeIds'
    | 'supportedCourseIds'
    | 'requiredQualificationIds'
    | 'requiredBookIds'
    | 'requiredToolIds'
    | 'learnerCapacity'
    | 'instructorCapacity'
    | 'staffCapacity'
    | 'maximumConcurrentCourses'
    | 'deliveryModes'
    | 'accessPolicy'
  >;
  provenance: {
    sourceKind: 'player-authored' | 'ai-proposal' | 'world-evolution';
    sourceId: string;
    catalogVersion: 1;
  };
}

export interface ProfessionFacilityLibraryVersionRecordV1 {
  schemaVersion: 1;
  recordId: string;
  changeKind: 'create' | 'baseline' | 'duplicate' | 'update' | 'retire';
  createdAtWorldHours: number;
  definition: ProfessionFacilityDefinitionV1;
}

export interface ProfessionFacilityLibraryStateV1 {
  schemaVersion: 1;
  revision: number;
  records: ProfessionFacilityLibraryVersionRecordV1[];
}

export interface ProfessionFacilityLibraryFilterV1 {
  professionDefinitionId?: string;
  facilityKind?: ProfessionFacilityKindV1;
  lifecycle?: ProfessionFacilityLifecycleV1;
  includeRetired?: boolean;
}

export interface ProfessionFacilityCreateInputV1 {
  definition: ProfessionFacilityDefinitionV1;
  source: 'manual' | 'ai';
  createdAtWorldHours: number;
}

export interface ProfessionFacilityBulkCreateInputV1 {
  definitions: readonly ProfessionFacilityDefinitionV1[];
  source: 'manual' | 'ai';
  createdAtWorldHours: number;
}

export interface ProfessionFacilityReferenceV1 {
  facilityId: string;
  facilityDisplayName: string;
  professionDefinitionId: string;
  supportedCourseIds: string[];
}

export const PROFESSION_FACILITY_LIBRARY_SCHEMA_VERSION_V1 = 1 as const;
export const MAX_PROFESSION_FACILITY_BULK_CREATE_V1 = 100;

const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u;
const RECORD_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}@[1-9]\d*$/u;
const FACILITY_KINDS = new Set<ProfessionFacilityKindV1>([
  'school', 'classroom', 'workshop', 'practice-center', 'testing-center', 'library',
]);
const DELIVERY_MODES = new Set<ProfessionFacilityDeliveryModeV1>([
  'classroom', 'workshop', 'practical', 'mentorship', 'remote',
]);
const ACCESS_POLICIES = new Set<ProfessionFacilityAccessPolicyV1>([
  'open', 'enrollment', 'qualification-required', 'organization-approval',
]);
const LOCKED_FIELDS = new Set<ProfessionFacilityDefinitionV1['lockedFields'][number]>([
  'professionDefinitionId', 'professionDefinitionVersion', 'careerTrack', 'facilityKind',
  'supportedSkillNodeIds', 'supportedCourseIds', 'requiredQualificationIds', 'requiredBookIds',
  'requiredToolIds', 'learnerCapacity', 'instructorCapacity', 'staffCapacity',
  'maximumConcurrentCourses', 'deliveryModes', 'accessPolicy',
]);

function clone<T>(value: T): T { return structuredClone(value); }
function addError(errors: string[], condition: boolean, code: string): void {
  if (condition) errors.push(code);
}

export function createEmptyProfessionFacilityLibraryStateV1(): ProfessionFacilityLibraryStateV1 {
  return { schemaVersion: 1, revision: 0, records: [] };
}

function recordId(definition: ProfessionFacilityDefinitionV1): string {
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

function validateIds(values: readonly string[], code: string, errors: string[]): void {
  addError(errors, !Array.isArray(values), code + ':NOT_ARRAY');
  if (!Array.isArray(values)) return;
  addError(errors, (values as unknown[]).some(value =>
    typeof value !== 'string' || !ID_PATTERN.test(value)), code + ':INVALID_ID');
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

export function validateProfessionFacilityDefinitionV1(
  definition: ProfessionFacilityDefinitionV1,
  profession: ProfessionDefinitionV1,
): string[] {
  const errors: string[] = [];
  if (!definition || typeof definition !== 'object' || Array.isArray(definition)) {
    return ['PROFESSION_FACILITY:INVALID'];
  }
  if (!profession || typeof profession !== 'object' || Array.isArray(profession)) {
    return ['PROFESSION_FACILITY:PROFESSION_INVALID'];
  }
  const professionErrors = validateProfessionDefinitionV1(profession);
  if (professionErrors.length) {
    return ['PROFESSION_FACILITY:PROFESSION_SCHEMA_INVALID:' + professionErrors.join('|')];
  }

  addError(errors, definition.schemaVersion !== 1, 'PROFESSION_FACILITY:SCHEMA_VERSION');
  addError(errors, !Number.isSafeInteger(definition.definitionVersion) || definition.definitionVersion < 1,
    'PROFESSION_FACILITY:VERSION');
  addError(errors, !ID_PATTERN.test(definition.id || ''), 'PROFESSION_FACILITY:ID');
  addError(errors, typeof definition.displayName !== 'string' || !definition.displayName.trim(),
    'PROFESSION_FACILITY:NAME');
  addError(errors, typeof definition.description !== 'string' || !definition.description.trim(),
    'PROFESSION_FACILITY:DESCRIPTION');
  validateText(definition, 'professionFacility', errors);

  addError(errors, !['draft', 'proposed', 'active', 'retired'].includes(definition.lifecycle),
    'PROFESSION_FACILITY:LIFECYCLE');
  addError(errors, definition.professionDefinitionId !== profession.id,
    'PROFESSION_FACILITY:PROFESSION_BINDING');
  addError(errors, definition.professionDefinitionVersion !== profession.definitionVersion,
    'PROFESSION_FACILITY:PROFESSION_VERSION_BINDING');
  addError(errors, !profession.facilityIds.includes(definition.id),
    'PROFESSION_FACILITY:NOT_LINKED_FROM_PROFESSION');
  addError(errors, definition.careerTrack !== profession.careerTrack,
    'PROFESSION_FACILITY:CAREER_TRACK_MISMATCH');
  addError(errors, !FACILITY_KINDS.has(definition.facilityKind), 'PROFESSION_FACILITY:KIND');

  validateIds(definition.supportedSkillNodeIds || [], 'PROFESSION_FACILITY:SKILL_NODES', errors);
  addError(errors, (definition.supportedSkillNodeIds || []).some(id =>
    !profession.skillTree.nodes.some(node => node.nodeId === id)),
  'PROFESSION_FACILITY:SKILL_NODE_NOT_IN_PROFESSION_TREE');
  validateIds(definition.supportedCourseIds || [], 'PROFESSION_FACILITY:COURSES', errors);
  addError(errors, (definition.supportedCourseIds || []).some(id => !profession.courseIds.includes(id)),
    'PROFESSION_FACILITY:COURSE_NOT_LINKED');
  validateIds(definition.requiredQualificationIds || [], 'PROFESSION_FACILITY:QUALIFICATIONS', errors);
  addError(errors, (definition.requiredQualificationIds || []).some(id => !profession.qualificationIds.includes(id)),
    'PROFESSION_FACILITY:QUALIFICATION_NOT_LINKED');
  validateIds(definition.requiredBookIds || [], 'PROFESSION_FACILITY:BOOKS', errors);
  addError(errors, (definition.requiredBookIds || []).some(id => !profession.bookIds.includes(id)),
    'PROFESSION_FACILITY:BOOK_NOT_LINKED');
  validateIds(definition.requiredToolIds || [], 'PROFESSION_FACILITY:TOOLS', errors);
  addError(errors, (definition.requiredToolIds || []).some(id => !profession.toolIds.includes(id)),
    'PROFESSION_FACILITY:TOOL_NOT_LINKED');

  addError(errors, !Number.isSafeInteger(definition.learnerCapacity)
    || definition.learnerCapacity < 1 || definition.learnerCapacity > 100_000,
  'PROFESSION_FACILITY:LEARNER_CAPACITY');
  addError(errors, !Number.isSafeInteger(definition.instructorCapacity)
    || definition.instructorCapacity < 1 || definition.instructorCapacity > 10_000,
  'PROFESSION_FACILITY:INSTRUCTOR_CAPACITY');
  addError(errors, !Number.isSafeInteger(definition.staffCapacity)
    || definition.staffCapacity < definition.instructorCapacity || definition.staffCapacity > 100_000,
  'PROFESSION_FACILITY:STAFF_CAPACITY');
  addError(errors, !Number.isSafeInteger(definition.maximumConcurrentCourses)
    || definition.maximumConcurrentCourses < 1 || definition.maximumConcurrentCourses > 10_000,
  'PROFESSION_FACILITY:CONCURRENT_COURSE_CAPACITY');
  addError(errors, !Number.isSafeInteger(definition.operatingWorldHoursPerCycle)
    || definition.operatingWorldHoursPerCycle < 1 || definition.operatingWorldHoursPerCycle > 8_760,
  'PROFESSION_FACILITY:OPERATING_CYCLE');
  addError(errors, !Array.isArray(definition.deliveryModes) || definition.deliveryModes.length < 1
    || definition.deliveryModes.some(mode => !DELIVERY_MODES.has(mode)),
  'PROFESSION_FACILITY:DELIVERY_MODES');
  addError(errors, Array.isArray(definition.deliveryModes)
    && new Set(definition.deliveryModes).size !== definition.deliveryModes.length,
  'PROFESSION_FACILITY:DELIVERY_MODES_DUPLICATE');
  addError(errors, !ACCESS_POLICIES.has(definition.accessPolicy),
    'PROFESSION_FACILITY:ACCESS_POLICY');
  addError(errors, !Array.isArray(definition.serviceCapabilities)
    || definition.serviceCapabilities.length > 40
    || definition.serviceCapabilities.some(value => typeof value !== 'string' || !value.trim()),
  'PROFESSION_FACILITY:SERVICE_CAPABILITIES');
  addError(errors, !Array.isArray(definition.tags)
    || definition.tags.some(value => typeof value !== 'string' || !value.trim())
    || new Set(definition.tags).size !== definition.tags.length,
  'PROFESSION_FACILITY:TAGS');
  addError(errors, !Array.isArray(definition.lockedFields)
    || definition.lockedFields.some(field => !LOCKED_FIELDS.has(field))
    || new Set(definition.lockedFields).size !== definition.lockedFields.length,
  'PROFESSION_FACILITY:LOCKED_FIELDS');
  addError(errors, !['player-authored', 'ai-proposal', 'world-evolution'].includes(definition.provenance?.sourceKind)
    || !ID_PATTERN.test(definition.provenance?.sourceId || '') || definition.provenance?.catalogVersion !== 1,
  'PROFESSION_FACILITY:PROVENANCE');
  return [...new Set(errors)];
}

function validateProposal(input: {
  current: ProfessionFacilityDefinitionV1;
  candidate: ProfessionFacilityDefinitionV1;
  source: 'manual' | 'ai';
}): string[] {
  const errors: string[] = [];
  const { current, candidate, source } = input;
  addError(errors, candidate.id !== current.id, 'PROFESSION_FACILITY_PROPOSAL:IDENTITY');
  addError(errors, candidate.definitionVersion !== current.definitionVersion + 1,
    'PROFESSION_FACILITY_PROPOSAL:VERSION');
  if (source === 'ai') {
    addError(errors, JSON.stringify(candidate.lockedFields) !== JSON.stringify(current.lockedFields),
      'PROFESSION_FACILITY_PROPOSAL:LOCK_SET');
    for (const field of current.lockedFields) {
      addError(errors, JSON.stringify(candidate[field]) !== JSON.stringify(current[field]),
        'PROFESSION_FACILITY_PROPOSAL:LOCKED_FIELD:' + field);
    }
    addError(errors, candidate.lifecycle !== 'proposed' && candidate.lifecycle !== current.lifecycle,
      'PROFESSION_FACILITY_PROPOSAL:AI_ACTIVATION');
  }
  return [...new Set(errors)];
}

function currentDefinitionsFromRows(
  rows: readonly ProfessionFacilityLibraryVersionRecordV1[],
): ProfessionFacilityDefinitionV1[] {
  const latest = new Map<string, ProfessionFacilityLibraryVersionRecordV1>();
  for (const row of rows) {
    const previous = latest.get(row.definition.id);
    if (!previous || previous.definition.definitionVersion < row.definition.definitionVersion) {
      latest.set(row.definition.id, row);
    }
  }
  return [...latest.values()].map(row => clone(row.definition)).sort((a, b) => a.id.localeCompare(b.id));
}

function assertWorldHour(value: number): void {
  if (!Number.isFinite(value) || value < 0) throw new Error('PROFESSION_FACILITY_LIBRARY:WORLD_HOUR_INVALID');
}

function makeRecord(
  definition: ProfessionFacilityDefinitionV1,
  changeKind: ProfessionFacilityLibraryVersionRecordV1['changeKind'],
  worldHours: number,
): ProfessionFacilityLibraryVersionRecordV1 {
  return {
    schemaVersion: 1,
    recordId: recordId(definition),
    changeKind,
    createdAtWorldHours: worldHours,
    definition: clone(definition),
  };
}

function appendRecords(
  state: ProfessionFacilityLibraryStateV1,
  additions: readonly ProfessionFacilityLibraryVersionRecordV1[],
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
): ProfessionFacilityLibraryStateV1 {
  return assertValidState({
    schemaVersion: 1,
    revision: state.revision + 1,
    records: [...state.records.map(clone), ...additions.map(clone)],
  }, professions);
}

function assertValidState(
  state: ProfessionFacilityLibraryStateV1,
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
): ProfessionFacilityLibraryStateV1 {
  const errors = validateProfessionFacilityLibraryStateV1(state, professions);
  if (errors.length) throw new Error('PROFESSION_FACILITY_LIBRARY:MUTATION_REJECTED:' + errors.join('|'));
  return state;
}

function assertNewDefinition(
  definition: ProfessionFacilityDefinitionV1,
  source: 'manual' | 'ai',
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
): void {
  if (!definition || definition.definitionVersion !== 1) {
    throw new Error('PROFESSION_FACILITY_LIBRARY:CREATE_VERSION_MUST_BE_ONE');
  }
  if (!['draft', 'proposed'].includes(definition.lifecycle)) {
    throw new Error('PROFESSION_FACILITY_LIBRARY:CREATE_CANNOT_ACTIVATE');
  }
  if (definition.provenance.sourceKind !== (source === 'ai' ? 'ai-proposal' : 'player-authored')) {
    throw new Error('PROFESSION_FACILITY_LIBRARY:CREATE_PROVENANCE_MISMATCH');
  }
  if (source === 'ai' && definition.lifecycle !== 'proposed') {
    throw new Error('PROFESSION_FACILITY_LIBRARY:AI_CREATE_MUST_BE_PROPOSED');
  }
  const profession = getProfessionSnapshot(
    professions, definition.professionDefinitionId, definition.professionDefinitionVersion,
  );
  if (!profession) throw new Error('PROFESSION_FACILITY_LIBRARY:PROFESSION_NOT_FOUND');
  const errors = validateProfessionFacilityDefinitionV1(definition, profession);
  if (errors.length) {
    throw new Error('PROFESSION_FACILITY_LIBRARY:DEFINITION_INVALID:' + errors.join('|'));
  }
}

export function validateProfessionFacilityLibraryStateV1(
  state: ProfessionFacilityLibraryStateV1,
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
): string[] {
  const errors: string[] = [];
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    return ['PROFESSION_FACILITY_LIBRARY:STATE_INVALID'];
  }
  addError(errors, state.schemaVersion !== PROFESSION_FACILITY_LIBRARY_SCHEMA_VERSION_V1,
    'PROFESSION_FACILITY_LIBRARY:SCHEMA_VERSION');
  addError(errors, !Number.isSafeInteger(state.revision) || state.revision < 0,
    'PROFESSION_FACILITY_LIBRARY:REVISION');
  addError(errors, !Array.isArray(state.records), 'PROFESSION_FACILITY_LIBRARY:RECORDS_NOT_ARRAY');
  if (!Array.isArray(state.records)) return [...new Set(errors)];

  const seen = new Set<string>();
  const grouped = new Map<string, ProfessionFacilityLibraryVersionRecordV1[]>();
  for (const row of state.records) {
    if (!row || typeof row !== 'object' || !row.definition || typeof row.definition !== 'object') {
      errors.push('PROFESSION_FACILITY_LIBRARY:RECORD_INVALID');
      continue;
    }
    const definition = row.definition;
    addError(errors, row.schemaVersion !== 1, 'PROFESSION_FACILITY_LIBRARY:RECORD_SCHEMA');
    addError(errors, row.recordId !== recordId(definition) || !RECORD_ID_PATTERN.test(row.recordId || ''),
      'PROFESSION_FACILITY_LIBRARY:RECORD_ID');
    addError(errors, !['create', 'baseline', 'duplicate', 'update', 'retire'].includes(row.changeKind),
      'PROFESSION_FACILITY_LIBRARY:CHANGE_KIND');
    addError(errors, !Number.isFinite(row.createdAtWorldHours) || row.createdAtWorldHours < 0,
      'PROFESSION_FACILITY_LIBRARY:CREATED_AT');
    if (seen.has(row.recordId)) errors.push('PROFESSION_FACILITY_LIBRARY:DUPLICATE_RECORD:' + row.recordId);
    seen.add(row.recordId);

    const profession = getProfessionSnapshot(
      professions, definition.professionDefinitionId, definition.professionDefinitionVersion,
    );
    if (!profession) {
      errors.push('PROFESSION_FACILITY_LIBRARY:PROFESSION_SNAPSHOT_MISSING:' + definition.id);
    } else {
      errors.push(...validateProfessionFacilityDefinitionV1(definition, profession)
        .map(error => definition.id + '@' + definition.definitionVersion + ':' + error));
    }

    const rows = grouped.get(definition.id) || [];
    rows.push(row);
    grouped.set(definition.id, rows);
  }

  for (const [facilityId, records] of grouped) {
    const sorted = records.slice().sort((a, b) =>
      a.definition.definitionVersion - b.definition.definitionVersion);
    addError(errors, sorted[0]?.definition.definitionVersion !== 1,
      'PROFESSION_FACILITY_LIBRARY:HISTORY_START:' + facilityId);
    sorted.forEach((row, index) => {
      addError(errors, row.definition.definitionVersion !== index + 1,
        'PROFESSION_FACILITY_LIBRARY:HISTORY_GAP:' + facilityId);
      if (index === 0) addError(errors, !['create', 'baseline', 'duplicate'].includes(row.changeKind),
        'PROFESSION_FACILITY_LIBRARY:INITIAL_CHANGE:' + facilityId);
      else addError(errors, !['update', 'retire'].includes(row.changeKind),
        'PROFESSION_FACILITY_LIBRARY:FOLLOWUP_CHANGE:' + facilityId);
    });
  }
  return [...new Set(errors)];
}

function assertExistingState(
  state: ProfessionFacilityLibraryStateV1,
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
): void {
  const errors = validateProfessionFacilityLibraryStateV1(state, professions);
  if (errors.length) throw new Error('PROFESSION_FACILITY_LIBRARY:STATE_INVALID:' + errors.join('|'));
}

export function resolveCurrentProfessionFacilityCatalogV1(
  state: ProfessionFacilityLibraryStateV1,
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
  options: { includeRetired?: boolean } = {},
): ProfessionFacilityDefinitionV1[] {
  const errors = validateProfessionFacilityLibraryStateV1(state, professions);
  if (errors.length) {
    throw new Error('PROFESSION_FACILITY_LIBRARY:STATE_INVALID:' + errors.join('|'));
  }
  return currentDefinitionsFromRows(state.records)
    .filter(row => options.includeRetired === true || row.lifecycle !== 'retired')
    .map(clone);
}

export function createProfessionFacilityDefinitionV1(
  state: ProfessionFacilityLibraryStateV1,
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
  input: ProfessionFacilityCreateInputV1,
): ProfessionFacilityLibraryStateV1 {
  assertWorldHour(input.createdAtWorldHours);
  assertExistingState(clone(state), professions);
  assertNewDefinition(input.definition, input.source, professions);
  if (currentDefinitionsFromRows(state.records).some(row => row.id === input.definition.id)) {
    throw new Error('PROFESSION_FACILITY_LIBRARY:DEFINITION_ID_EXISTS:' + input.definition.id);
  }
  return appendRecords(state, [makeRecord(input.definition, 'create', input.createdAtWorldHours)], professions);
}

export function createProfessionFacilityDefinitionsBulkV1(
  state: ProfessionFacilityLibraryStateV1,
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
  input: ProfessionFacilityBulkCreateInputV1,
): ProfessionFacilityLibraryStateV1 {
  assertWorldHour(input.createdAtWorldHours);
  assertExistingState(clone(state), professions);
  if (!Array.isArray(input.definitions) || input.definitions.length < 1
    || input.definitions.length > MAX_PROFESSION_FACILITY_BULK_CREATE_V1) {
    throw new Error('PROFESSION_FACILITY_LIBRARY:BULK_SIZE_INVALID');
  }
  const existing = new Set(currentDefinitionsFromRows(state.records).map(row => row.id));
  const batch = new Set<string>();
  for (const definition of input.definitions) {
    assertNewDefinition(definition, input.source, professions);
    if (existing.has(definition.id) || batch.has(definition.id)) {
      throw new Error('PROFESSION_FACILITY_LIBRARY:BULK_DUPLICATE_ID:' + definition.id);
    }
    batch.add(definition.id);
  }
  return appendRecords(state, input.definitions.map(definition =>
    makeRecord(definition, 'create', input.createdAtWorldHours)), professions);
}

export function updateProfessionFacilityDefinitionV1(input: {
  state: ProfessionFacilityLibraryStateV1;
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1;
  facilityId: string;
  expectedVersion: number;
  candidate: ProfessionFacilityDefinitionV1;
  source: 'manual' | 'ai';
  updatedAtWorldHours: number;
}): ProfessionFacilityLibraryStateV1 {
  assertWorldHour(input.updatedAtWorldHours);
  assertExistingState(clone(input.state), input.professions);
  const current = currentDefinitionsFromRows(input.state.records).find(row => row.id === input.facilityId);
  if (!current || current.definitionVersion !== input.expectedVersion) {
    throw new Error('PROFESSION_FACILITY_LIBRARY:VERSION_CONFLICT');
  }
  if (input.candidate.id !== current.id || input.candidate.definitionVersion !== current.definitionVersion + 1) {
    throw new Error('PROFESSION_FACILITY_LIBRARY:IDENTITY_OR_VERSION_INVALID');
  }
  if (input.candidate.lifecycle === 'active' && current.lifecycle !== 'active') {
    throw new Error('PROFESSION_FACILITY_LIBRARY:ACTIVATION_REQUIRES_WORLD_INSTANCE_GATE');
  }
  const profession = getProfessionSnapshot(
    input.professions, current.professionDefinitionId, current.professionDefinitionVersion,
  );
  if (!profession) throw new Error('PROFESSION_FACILITY_LIBRARY:PROFESSION_NOT_FOUND');
  const errors = validateProfessionFacilityDefinitionV1(input.candidate, profession);
  if (errors.length) {
    throw new Error('PROFESSION_FACILITY_LIBRARY:DEFINITION_INVALID:' + errors.join('|'));
  }
  if (input.source === 'ai') {
    const proposalErrors = validateProposal({ current, candidate: input.candidate, source: 'ai' });
    if (proposalErrors.length) {
      throw new Error('PROFESSION_FACILITY_LIBRARY:PROPOSAL_REJECTED:' + proposalErrors.join('|'));
    }
  }
  return appendRecords(input.state, [makeRecord(input.candidate, 'update', input.updatedAtWorldHours)], input.professions);
}

export function duplicateProfessionFacilityDefinitionV1(input: {
  state: ProfessionFacilityLibraryStateV1;
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1;
  sourceFacilityId: string;
  newFacilityId: string;
  newDisplayName: string;
  createdAtWorldHours: number;
}): ProfessionFacilityLibraryStateV1 {
  assertWorldHour(input.createdAtWorldHours);
  assertExistingState(clone(input.state), input.professions);
  if (!ID_PATTERN.test(input.newFacilityId || '')) {
    throw new Error('PROFESSION_FACILITY_LIBRARY:DUPLICATE_ID_INVALID');
  }
  if (!input.newDisplayName?.trim()) throw new Error('PROFESSION_FACILITY_LIBRARY:DUPLICATE_NAME_REQUIRED');
  const current = currentDefinitionsFromRows(input.state.records).find(row => row.id === input.sourceFacilityId);
  if (!current) throw new Error('PROFESSION_FACILITY_LIBRARY:DUPLICATE_SOURCE_NOT_FOUND');
  if (currentDefinitionsFromRows(input.state.records).some(row => row.id === input.newFacilityId)) {
    throw new Error('PROFESSION_FACILITY_LIBRARY:DEFINITION_ID_EXISTS:' + input.newFacilityId);
  }
  const candidate: ProfessionFacilityDefinitionV1 = {
    ...clone(current),
    id: input.newFacilityId,
    displayName: input.newDisplayName.trim(),
    definitionVersion: 1,
    lifecycle: 'draft',
    provenance: { sourceKind: 'player-authored', sourceId: input.newFacilityId, catalogVersion: 1 },
  };
  assertNewDefinition(candidate, 'manual', input.professions);
  return appendRecords(input.state, [makeRecord(candidate, 'duplicate', input.createdAtWorldHours)], input.professions);
}

export function retireProfessionFacilityDefinitionV1(input: {
  state: ProfessionFacilityLibraryStateV1;
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1;
  facilityId: string;
  expectedVersion: number;
  retiredAtWorldHours: number;
}): ProfessionFacilityLibraryStateV1 {
  assertWorldHour(input.retiredAtWorldHours);
  assertExistingState(clone(input.state), input.professions);
  const current = currentDefinitionsFromRows(input.state.records).find(row => row.id === input.facilityId);
  if (!current || current.definitionVersion !== input.expectedVersion) {
    throw new Error('PROFESSION_FACILITY_LIBRARY:VERSION_CONFLICT');
  }
  if (current.lifecycle === 'retired') {
    throw new Error('PROFESSION_FACILITY_LIBRARY:ALREADY_RETIRED');
  }
  const retired = {
    ...clone(current),
    definitionVersion: current.definitionVersion + 1,
    lifecycle: 'retired' as const,
  };
  return appendRecords(input.state, [makeRecord(retired, 'retire', input.retiredAtWorldHours)], input.professions);
}

export function getProfessionFacilityReferencesV1(
  state: ProfessionFacilityLibraryStateV1,
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
  targetFacilityId: string,
): ProfessionFacilityReferenceV1[] {
  const current = resolveCurrentProfessionFacilityCatalogV1(state, professions, { includeRetired: true });
  return current.filter(row => row.id === targetFacilityId).map(row => ({
    facilityId: row.id,
    facilityDisplayName: row.displayName,
    professionDefinitionId: row.professionDefinitionId,
    supportedCourseIds: [...row.supportedCourseIds],
  }));
}

export function filterProfessionFacilityCatalogV1(
  state: ProfessionFacilityLibraryStateV1,
  professions: import('./professionDefinitionLibrary').ProfessionDefinitionLibraryStateV1,
  filter: ProfessionFacilityLibraryFilterV1 = {},
): ProfessionFacilityDefinitionV1[] {
  return resolveCurrentProfessionFacilityCatalogV1(state, professions, {
    includeRetired: filter.includeRetired,
  })
    .filter(row => !filter.professionDefinitionId || row.professionDefinitionId === filter.professionDefinitionId)
    .filter(row => !filter.facilityKind || row.facilityKind === filter.facilityKind)
    .filter(row => !filter.lifecycle || row.lifecycle === filter.lifecycle);
}
