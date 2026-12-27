import {
  validateProfessionDefinitionCatalogV1,
  type ProfessionDefinitionV1,
} from './professionDefinitionCatalog';
import {
  validateProfessionQualificationCatalogV1,
  validateProfessionQualificationDefinitionV1,
  type ProfessionQualificationDefinitionV1,
} from './professionQualificationRules';

export const PROFESSION_QUALIFICATION_LIBRARY_SCHEMA_VERSION_V1 = 1 as const;
export const MAX_PROFESSION_QUALIFICATION_BULK_CREATE_V1 = 100;

export type ProfessionQualificationLibraryChangeKindV1 =
  | 'baseline'
  | 'create'
  | 'duplicate'
  | 'update'
  | 'activate'
  | 'retire';

export interface ProfessionQualificationLibraryVersionRecordV1 {
  schemaVersion: 1;
  recordId: string;
  changeKind: ProfessionQualificationLibraryChangeKindV1;
  createdAtWorldHours: number;
  definition: ProfessionQualificationDefinitionV1;
  activationEvidence?: { approvedByCharacterId: string; approvedAtWorldHours: number; sourceDefinitionVersion: number; };
}

export interface ProfessionQualificationLibraryStateV1 {
  schemaVersion: 1;
  revision: number;
  records: ProfessionQualificationLibraryVersionRecordV1[];
}

export interface ProfessionQualificationReferenceV1 {
  sourceQualificationId: string;
  sourceDisplayName: string;
  targetQualificationId: string;
  professionDefinitionId: string;
}

export interface ProfessionQualificationLibraryFilterV1 {
  professionDefinitionId?: string;
  kind?: ProfessionQualificationDefinitionV1['kind'];
  lifecycle?: ProfessionQualificationDefinitionV1['lifecycle'];
  includeRetired?: boolean;
}

export interface ProfessionQualificationCreateInputV1 {
  definition: ProfessionQualificationDefinitionV1;
  source: 'manual' | 'ai';
  createdAtWorldHours: number;
}

export interface ProfessionQualificationBulkCreateInputV1 {
  definitions: readonly ProfessionQualificationDefinitionV1[];
  source: 'manual' | 'ai';
  createdAtWorldHours: number;
}

const QUALIFICATION_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u;
const QUALIFICATION_RECORD_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}@[1-9]\d*$/u;

function clone<T>(value: T): T {
  return structuredClone(value);
}

function addError(errors: string[], condition: boolean, code: string): void {
  if (condition) errors.push(code);
}

export function createEmptyProfessionQualificationLibraryStateV1(): ProfessionQualificationLibraryStateV1 {
  return { schemaVersion: 1, revision: 0, records: [] };
}

function recordId(definition: ProfessionQualificationDefinitionV1): string {
  return definition.id + '@' + definition.definitionVersion;
}

function currentDefinitionsFromRows(
  rows: readonly ProfessionQualificationLibraryVersionRecordV1[],
): ProfessionQualificationDefinitionV1[] {
  const latest = new Map<string, ProfessionQualificationLibraryVersionRecordV1>();
  for (const row of rows) {
    const prior = latest.get(row.definition.id);
    if (!prior || row.definition.definitionVersion > prior.definition.definitionVersion) {
      latest.set(row.definition.id, row);
    }
  }
  return [...latest.values()]
    .map(row => clone(row.definition))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function validateProfessionQualificationLibraryStateV1(
  state: ProfessionQualificationLibraryStateV1,
  professions: readonly ProfessionDefinitionV1[],
): string[] {
  const errors: string[] = [];
  if (!state || typeof state !== 'object') return ['PROFESSION_QUALIFICATION_LIBRARY:STATE_INVALID'];
  addError(errors, state.schemaVersion !== PROFESSION_QUALIFICATION_LIBRARY_SCHEMA_VERSION_V1,
    'PROFESSION_QUALIFICATION_LIBRARY:SCHEMA_VERSION');
  addError(errors, !Number.isSafeInteger(state.revision) || state.revision < 0,
    'PROFESSION_QUALIFICATION_LIBRARY:REVISION');
  addError(errors, !Array.isArray(state.records), 'PROFESSION_QUALIFICATION_LIBRARY:RECORDS_NOT_ARRAY');
  if (!Array.isArray(state.records)) return [...new Set(errors)];
  if (!Array.isArray(professions)) return [...new Set([...errors, 'PROFESSION_QUALIFICATION_LIBRARY:PROFESSIONS_NOT_ARRAY'])];

  const professionErrors = validateProfessionDefinitionCatalogV1(professions);
  for (const error of professionErrors) errors.push('PROFESSIONS:' + error);

  const recordIds = new Set<string>();
  const grouped = new Map<string, ProfessionQualificationLibraryVersionRecordV1[]>();
  for (const row of state.records) {
    if (!row || typeof row !== 'object' || !row.definition || typeof row.definition !== 'object') {
      errors.push('PROFESSION_QUALIFICATION_LIBRARY:RECORD_INVALID');
      continue;
    }
    const definition = row.definition;
    const expectedRecordId = recordId(definition);
    addError(errors, row.schemaVersion !== 1, 'PROFESSION_QUALIFICATION_LIBRARY:RECORD_SCHEMA_VERSION');
    addError(errors, row.recordId !== expectedRecordId
      || !QUALIFICATION_RECORD_ID_PATTERN.test(row.recordId || ''),
    'PROFESSION_QUALIFICATION_LIBRARY:RECORD_ID');
    addError(errors, !['baseline', 'create', 'duplicate', 'update', 'activate', 'retire'].includes(row.changeKind),
      'PROFESSION_QUALIFICATION_LIBRARY:CHANGE_KIND');
    addError(errors, !Number.isFinite(row.createdAtWorldHours) || row.createdAtWorldHours < 0,
      'PROFESSION_QUALIFICATION_LIBRARY:CREATED_AT');
    if (row.changeKind === 'activate') {
      const evidence = row.activationEvidence;
      addError(errors, !evidence || typeof evidence !== 'object', 'PROFESSION_QUALIFICATION_LIBRARY:ACTIVATION_EVIDENCE_MISSING');
      if (evidence && typeof evidence === 'object') {
        addError(errors, !QUALIFICATION_ID_PATTERN.test(evidence.approvedByCharacterId || ''),
          'PROFESSION_QUALIFICATION_LIBRARY:ACTIVATION_APPROVER_INVALID');
        addError(errors, !Number.isFinite(evidence.approvedAtWorldHours)
          || evidence.approvedAtWorldHours !== row.createdAtWorldHours,
          'PROFESSION_QUALIFICATION_LIBRARY:ACTIVATION_TIME_INVALID');
        addError(errors, !Number.isSafeInteger(evidence.sourceDefinitionVersion)
          || evidence.sourceDefinitionVersion < 1
          || evidence.sourceDefinitionVersion !== definition.definitionVersion - 1,
          'PROFESSION_QUALIFICATION_LIBRARY:ACTIVATION_SOURCE_VERSION_INVALID');
      }
    } else addError(errors, row.activationEvidence !== undefined,
      'PROFESSION_QUALIFICATION_LIBRARY:UNEXPECTED_ACTIVATION_EVIDENCE');
    const profession = professions.find(item => item.id === definition.professionDefinitionId);
    if (!profession) {
      errors.push(definition.id + ':PROFESSION_QUALIFICATION_LIBRARY:PROFESSION_NOT_FOUND');
    } else {
      for (const validationError of validateProfessionQualificationDefinitionV1(definition, profession)) {
        errors.push(definition.id + '@' + definition.definitionVersion + ':' + validationError);
      }
    }
    if (recordIds.has(row.recordId)) errors.push('PROFESSION_QUALIFICATION_LIBRARY:DUPLICATE_RECORD_ID:' + row.recordId);
    recordIds.add(row.recordId);
    const versions = grouped.get(definition.id) || [];
    versions.push(row);
    grouped.set(definition.id, versions);
  }

  for (const [qualificationId, rows] of grouped) {
    const sorted = rows.slice().sort((a, b) =>
      a.definition.definitionVersion - b.definition.definitionVersion);
    addError(errors, sorted[0]?.definition.definitionVersion !== 1,
      'PROFESSION_QUALIFICATION_LIBRARY:HISTORY_MUST_START_AT_V1:' + qualificationId);
    for (let index = 0; index < sorted.length; index += 1) {
      const expectedVersion = index + 1;
      addError(errors, sorted[index].definition.definitionVersion !== expectedVersion,
        'PROFESSION_QUALIFICATION_LIBRARY:HISTORY_VERSION_GAP:' + qualificationId);
      if (index === 0) {
        addError(errors, !['baseline', 'create', 'duplicate'].includes(sorted[index].changeKind),
          'PROFESSION_QUALIFICATION_LIBRARY:INITIAL_CHANGE_KIND:' + qualificationId);
      } else {
        const row = sorted[index];
        addError(errors, !['update', 'activate', 'retire'].includes(row.changeKind),
          'PROFESSION_QUALIFICATION_LIBRARY:FOLLOWUP_CHANGE_KIND:' + qualificationId);
        if (row.changeKind === 'activate') {
          const previous = sorted[index - 1].definition;
          const previousContent = clone(previous) as Partial<ProfessionQualificationDefinitionV1>;
          const activatedContent = clone(row.definition) as Partial<ProfessionQualificationDefinitionV1>;
          delete previousContent.definitionVersion; delete previousContent.lifecycle;
          delete activatedContent.definitionVersion; delete activatedContent.lifecycle;
          addError(errors, !['draft', 'proposed'].includes(previous.lifecycle),
            'PROFESSION_QUALIFICATION_LIBRARY:ACTIVATION_SOURCE_LIFECYCLE:' + qualificationId);
          addError(errors, row.definition.lifecycle !== 'active',
            'PROFESSION_QUALIFICATION_LIBRARY:ACTIVATION_TARGET_LIFECYCLE:' + qualificationId);
          addError(errors, JSON.stringify(previousContent) !== JSON.stringify(activatedContent),
            'PROFESSION_QUALIFICATION_LIBRARY:ACTIVATION_MUTATES_CONTENT:' + qualificationId);
          addError(errors, row.activationEvidence?.sourceDefinitionVersion !== previous.definitionVersion,
            'PROFESSION_QUALIFICATION_LIBRARY:ACTIVATION_EVIDENCE_SOURCE:' + qualificationId);
        }
      }
    }
    addError(errors, sorted.some((row, index) =>
      row.definition.definitionVersion === index + 1 && row.recordId !== recordId(row.definition)),
    'PROFESSION_QUALIFICATION_LIBRARY:HISTORY_IDENTITY:' + qualificationId);
  }

  try {
    errors.push(...validateProfessionQualificationCatalogV1(
      currentDefinitionsFromRows(state.records),
      professions,
    ));
  } catch {
    errors.push('PROFESSION_QUALIFICATION_LIBRARY:CURRENT_CATALOG_INVALID');
  }
  return [...new Set(errors)];
}

function assertValidNextState(
  state: ProfessionQualificationLibraryStateV1,
  professions: readonly ProfessionDefinitionV1[],
): ProfessionQualificationLibraryStateV1 {
  const errors = validateProfessionQualificationLibraryStateV1(state, professions);
  if (errors.length) throw new Error('PROFESSION_QUALIFICATION_LIBRARY:MUTATION_REJECTED:' + errors.join('|'));
  return state;
}

function assertWorldHour(value: number): void {
  if (!Number.isFinite(value) || value < 0) throw new Error('PROFESSION_QUALIFICATION_LIBRARY:WORLD_HOUR_INVALID');
}

function assertNewDefinition(
  definition: ProfessionQualificationDefinitionV1,
  source: 'manual' | 'ai',
  professions: readonly ProfessionDefinitionV1[],
): void {
  if (!definition || definition.definitionVersion !== 1) {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:CREATE_VERSION_MUST_BE_ONE');
  }
  if (!['draft', 'proposed'].includes(definition.lifecycle)) {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:CREATE_CANNOT_ACTIVATE');
  }
  const expectedSource = source === 'ai' ? 'ai-proposal' : 'player-authored';
  if (definition.provenance.sourceKind !== expectedSource) {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:CREATE_PROVENANCE_MISMATCH');
  }
  if (source === 'ai' && definition.lifecycle !== 'proposed') {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:AI_CREATE_MUST_BE_PROPOSED');
  }
  const profession = professions.find(row => row.id === definition.professionDefinitionId);
  if (!profession) throw new Error('PROFESSION_QUALIFICATION_LIBRARY:PROFESSION_NOT_FOUND');
  const errors = validateProfessionQualificationDefinitionV1(definition, profession);
  if (errors.length) throw new Error('PROFESSION_QUALIFICATION_LIBRARY:DEFINITION_INVALID:' + errors.join('|'));
}

function makeVersionRecord(
  definition: ProfessionQualificationDefinitionV1,
  changeKind: ProfessionQualificationLibraryChangeKindV1,
  createdAtWorldHours: number,
  activationEvidence?: ProfessionQualificationLibraryVersionRecordV1['activationEvidence'],
): ProfessionQualificationLibraryVersionRecordV1 {
  return {
    schemaVersion: 1,
    recordId: recordId(definition),
    changeKind,
    createdAtWorldHours,
    definition: clone(definition),
    ...(activationEvidence ? { activationEvidence: clone(activationEvidence) } : {}),
  };
}

function appendRecords(
  state: ProfessionQualificationLibraryStateV1,
  additions: readonly ProfessionQualificationLibraryVersionRecordV1[],
  professions: readonly ProfessionDefinitionV1[],
): ProfessionQualificationLibraryStateV1 {
  return assertValidNextState({
    schemaVersion: 1,
    revision: state.revision + 1,
    records: [...state.records.map(clone), ...additions.map(clone)],
  }, professions);
}

export function resolveCurrentProfessionQualificationCatalogV1(
  state: ProfessionQualificationLibraryStateV1,
  professions: readonly ProfessionDefinitionV1[],
  options: { includeRetired?: boolean } = {},
): ProfessionQualificationDefinitionV1[] {
  const errors = validateProfessionQualificationLibraryStateV1(state, professions);
  if (errors.length) throw new Error('PROFESSION_QUALIFICATION_LIBRARY:STATE_INVALID:' + errors.join('|'));
  return currentDefinitionsFromRows(state.records)
    .filter(row => options.includeRetired === true || row.lifecycle !== 'retired')
    .map(clone);
}

export function createProfessionQualificationDefinitionV1(
  state: ProfessionQualificationLibraryStateV1,
  professions: readonly ProfessionDefinitionV1[],
  input: ProfessionQualificationCreateInputV1,
): ProfessionQualificationLibraryStateV1 {
  assertWorldHour(input.createdAtWorldHours);
  assertValidNextState(clone(state), professions);
  assertNewDefinition(input.definition, input.source, professions);
  if (currentDefinitionsFromRows(state.records).some(row => row.id === input.definition.id)) {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:DEFINITION_ID_EXISTS:' + input.definition.id);
  }
  const current = currentDefinitionsFromRows(state.records);
  if (current.some(row => row.id === input.definition.id)) {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:DEFINITION_ID_EXISTS:' + input.definition.id);
  }
  return appendRecords(state, [
    makeVersionRecord(input.definition, 'create', input.createdAtWorldHours),
  ], professions);
}

export function createProfessionQualificationDefinitionsBulkV1(
  state: ProfessionQualificationLibraryStateV1,
  professions: readonly ProfessionDefinitionV1[],
  input: ProfessionQualificationBulkCreateInputV1,
): ProfessionQualificationLibraryStateV1 {
  assertWorldHour(input.createdAtWorldHours);
  assertValidNextState(clone(state), professions);
  if (!Array.isArray(input.definitions) || input.definitions.length < 1
    || input.definitions.length > MAX_PROFESSION_QUALIFICATION_BULK_CREATE_V1) {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:BULK_SIZE_INVALID');
  }
  const currentIds = new Set(currentDefinitionsFromRows(state.records).map(row => row.id));
  const batchIds = new Set<string>();
  for (const definition of input.definitions) {
    assertNewDefinition(definition, input.source, professions);
    if (currentIds.has(definition.id) || batchIds.has(definition.id)) {
      throw new Error('PROFESSION_QUALIFICATION_LIBRARY:BULK_DUPLICATE_ID:' + definition.id);
    }
    batchIds.add(definition.id);
  }
  return appendRecords(state,
    input.definitions.map(definition => makeVersionRecord(
      definition, 'create', input.createdAtWorldHours,
    )), professions);
}

export function updateProfessionQualificationDefinitionV1(input: {
  state: ProfessionQualificationLibraryStateV1;
  professions: readonly ProfessionDefinitionV1[];
  qualificationId: string;
  expectedVersion: number;
  candidate: ProfessionQualificationDefinitionV1;
  source: 'manual' | 'ai';
  updatedAtWorldHours: number;
}): ProfessionQualificationLibraryStateV1 {
  assertWorldHour(input.updatedAtWorldHours);
  assertValidNextState(clone(input.state), input.professions);
  const current = currentDefinitionsFromRows(input.state.records)
    .find(row => row.id === input.qualificationId);
  if (!current || current.definitionVersion !== input.expectedVersion) {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:VERSION_CONFLICT');
  }
  if (input.candidate.id !== current.id
    || input.candidate.definitionVersion !== current.definitionVersion + 1) {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:IDENTITY_OR_VERSION_INVALID');
  }
  if (input.candidate.lifecycle === 'active' && current.lifecycle !== 'active') {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:ACTIVATION_REQUIRES_EVIDENCE_GATE');
  }
  if (input.source === 'ai') {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:AI_UPDATE_NOT_SUPPORTED');
  }
  const profession = input.professions.find(row => row.id === current.professionDefinitionId);
  if (!profession) throw new Error('PROFESSION_QUALIFICATION_LIBRARY:PROFESSION_NOT_FOUND');
  const errors = validateProfessionQualificationDefinitionV1(input.candidate, profession);
  if (errors.length) throw new Error('PROFESSION_QUALIFICATION_LIBRARY:DEFINITION_INVALID:' + errors.join('|'));
  return appendRecords(input.state, [
    makeVersionRecord(input.candidate, 'update', input.updatedAtWorldHours),
  ], input.professions);
}

/** Activate a validated qualification definition only after its Profession is active. */
export function activateProfessionQualificationDefinitionV1(input: {
  state: ProfessionQualificationLibraryStateV1;
  professions: readonly ProfessionDefinitionV1[];
  qualificationId: string;
  expectedVersion: number;
  actorCharacterId: string;
  activatedAtWorldHours: number;
}): ProfessionQualificationLibraryStateV1 {
  assertWorldHour(input.activatedAtWorldHours);
  assertValidNextState(clone(input.state), input.professions);
  if (!QUALIFICATION_ID_PATTERN.test(input.actorCharacterId || '')) {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:ACTIVATION_APPROVER_INVALID');
  }
  const current = currentDefinitionsFromRows(input.state.records).find(row => row.id === input.qualificationId);
  if (!current || current.definitionVersion !== input.expectedVersion) {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:VERSION_CONFLICT');
  }
  if (current.lifecycle === 'active') throw new Error('PROFESSION_QUALIFICATION_LIBRARY:ALREADY_ACTIVE');
  if (current.lifecycle === 'retired') throw new Error('PROFESSION_QUALIFICATION_LIBRARY:CANNOT_ACTIVATE_RETIRED');
  if (current.lifecycle !== 'draft' && current.lifecycle !== 'proposed') {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:ACTIVATION_LIFECYCLE_INVALID');
  }
  const profession = input.professions.find(row => row.id === current.professionDefinitionId);
  if (!profession) throw new Error('PROFESSION_QUALIFICATION_LIBRARY:PROFESSION_NOT_FOUND');
  if (profession.lifecycle !== 'active') {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:PROFESSION_NOT_ACTIVE');
  }
  const candidate: ProfessionQualificationDefinitionV1 = {
    ...clone(current), definitionVersion: current.definitionVersion + 1, lifecycle: 'active',
  };
  const errors = validateProfessionQualificationDefinitionV1(candidate, profession);
  if (errors.length) {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:ACTIVATION_DEFINITION_INVALID:' + errors.join('|'));
  }
  return appendRecords(input.state, [makeVersionRecord(candidate, 'activate', input.activatedAtWorldHours, {
    approvedByCharacterId: input.actorCharacterId,
    approvedAtWorldHours: input.activatedAtWorldHours,
    sourceDefinitionVersion: current.definitionVersion,
  })], input.professions);
}

export function duplicateProfessionQualificationDefinitionV1(input: {
  state: ProfessionQualificationLibraryStateV1;
  professions: readonly ProfessionDefinitionV1[];
  sourceQualificationId: string;
  newQualificationId: string;
  newDisplayName: string;
  createdAtWorldHours: number;
}): ProfessionQualificationLibraryStateV1 {
  assertWorldHour(input.createdAtWorldHours);
  assertValidNextState(clone(input.state), input.professions);
  if (!QUALIFICATION_ID_PATTERN.test(input.newQualificationId || '')) {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:DUPLICATE_ID_INVALID');
  }
  if (!input.newDisplayName?.trim()) throw new Error('PROFESSION_QUALIFICATION_LIBRARY:DUPLICATE_NAME_REQUIRED');
  const current = currentDefinitionsFromRows(input.state.records)
    .find(row => row.id === input.sourceQualificationId);
  if (!current) throw new Error('PROFESSION_QUALIFICATION_LIBRARY:DUPLICATE_SOURCE_NOT_FOUND');
  if (currentDefinitionsFromRows(input.state.records).some(row => row.id === input.newQualificationId)) {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:DEFINITION_ID_EXISTS:' + input.newQualificationId);
  }
  const candidate: ProfessionQualificationDefinitionV1 = {
    ...clone(current),
    id: input.newQualificationId,
    displayName: input.newDisplayName.trim(),
    definitionVersion: 1,
    lifecycle: 'draft',
    provenance: {
      sourceKind: 'player-authored',
      sourceId: input.newQualificationId,
      createdUnderSchemaVersion: 1,
    },
  };
  assertNewDefinition(candidate, 'manual', input.professions);
  return appendRecords(input.state, [
    makeVersionRecord(candidate, 'duplicate', input.createdAtWorldHours),
  ], input.professions);
}

export function retireProfessionQualificationDefinitionV1(input: {
  state: ProfessionQualificationLibraryStateV1;
  professions: readonly ProfessionDefinitionV1[];
  qualificationId: string;
  expectedVersion: number;
  retiredAtWorldHours: number;
}): ProfessionQualificationLibraryStateV1 {
  assertWorldHour(input.retiredAtWorldHours);
  assertValidNextState(clone(input.state), input.professions);
  const current = currentDefinitionsFromRows(input.state.records).find(row => row.id === input.qualificationId);
  if (!current || current.definitionVersion !== input.expectedVersion) {
    throw new Error('PROFESSION_QUALIFICATION_LIBRARY:VERSION_CONFLICT');
  }
  if (current.lifecycle === 'retired') throw new Error('PROFESSION_QUALIFICATION_LIBRARY:ALREADY_RETIRED');
  const candidate: ProfessionQualificationDefinitionV1 = {
    ...clone(current),
    definitionVersion: current.definitionVersion + 1,
    lifecycle: 'retired',
  };
  return appendRecords(input.state, [
    makeVersionRecord(candidate, 'retire', input.retiredAtWorldHours),
  ], input.professions);
}

export function getProfessionQualificationReferencesV1(
  state: ProfessionQualificationLibraryStateV1,
  professions: readonly ProfessionDefinitionV1[],
  targetQualificationId: string,
): ProfessionQualificationReferenceV1[] {
  const current = resolveCurrentProfessionQualificationCatalogV1(state, professions, { includeRetired: true });
  const references: ProfessionQualificationReferenceV1[] = [];
  for (const definition of current) {
    if (definition.prerequisiteQualificationIds.includes(targetQualificationId)) {
      references.push({
        sourceQualificationId: definition.id,
        sourceDisplayName: definition.displayName,
        targetQualificationId,
        professionDefinitionId: definition.professionDefinitionId,
      });
    }
  }
  return references;
}

export function filterProfessionQualificationCatalogV1(
  state: ProfessionQualificationLibraryStateV1,
  professions: readonly ProfessionDefinitionV1[],
  filter: ProfessionQualificationLibraryFilterV1 = {},
): ProfessionQualificationDefinitionV1[] {
  return resolveCurrentProfessionQualificationCatalogV1(state, professions, {
    includeRetired: filter.includeRetired,
  })
    .filter(row => !filter.professionDefinitionId || row.professionDefinitionId === filter.professionDefinitionId)
    .filter(row => !filter.kind || row.kind === filter.kind)
    .filter(row => !filter.lifecycle || row.lifecycle === filter.lifecycle);
}
