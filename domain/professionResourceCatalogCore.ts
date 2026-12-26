import {
  PROFESSION_DEFINITION_CATALOG_V1, validateProfessionDefinitionTextV1,
  validateProfessionDefinitionV1, type ProfessionDefinitionV1,
} from './professionDefinitionCatalog';
import { resolveCurrentProfessionDefinitionCatalogV1 } from './professionDefinitionLibrary';
import type { ProfessionDefinitionLibraryStateV1 } from './professionDefinitionLibrary';

export type ProfessionResourceRegistrationFieldV1 = 'bookIds' | 'toolIds';
export type ProfessionResourceLifecycleV1 = 'draft' | 'proposed' | 'active' | 'retired';
export type ProfessionResourceSourceV1 = 'manual' | 'ai';
export interface ProfessionResourceDefinitionBaseV1 {
  schemaVersion: 1; definitionVersion: number; id: string; displayName: string; description: string;
  lifecycle: ProfessionResourceLifecycleV1; professionDefinitionId: string; professionDefinitionVersion: number;
  careerTrack: ProfessionDefinitionV1['careerTrack']; minimumCareerGrade: number;
  supportedSkillNodeIds: string[]; requiredQualificationIds: string[]; requiredCourseIds: string[];
  tags: string[]; lockedFields: string[];
  provenance: { sourceKind: 'player-authored' | 'ai-proposal' | 'world-evolution'; sourceId: string; catalogVersion: 1; };
}
export interface ProfessionResourceLibraryVersionRecordV1<D extends ProfessionResourceDefinitionBaseV1> {
  schemaVersion: 1; recordId: string; changeKind: 'create' | 'duplicate' | 'update' | 'activate' | 'retire';
  createdAtWorldHours: number; definition: D;
}
export interface ProfessionResourceLibraryStateV1<D extends ProfessionResourceDefinitionBaseV1> {
  schemaVersion: 1; revision: number; records: ProfessionResourceLibraryVersionRecordV1<D>[];
}
export type ProfessionResourceDefinitionValidatorV1<D extends ProfessionResourceDefinitionBaseV1> =
  (definition: D, profession: ProfessionDefinitionV1) => string[];
const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u;
const RESOURCE_KINDS = new Set(['create', 'duplicate', 'update', 'activate', 'retire']);
function clone<T>(value: T): T { return structuredClone(value); }
function addError(errors: string[], condition: boolean, code: string): void { if (condition) errors.push(code); }
function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
export function assertProfessionResourceWorldHourV1(value: number, prefix: string): void {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(prefix + ':WORLD_HOUR_INVALID');
}
export function resolveProfessionResourceProfessionSnapshotV1(
  library: ProfessionDefinitionLibraryStateV1, id: string, version: number,
): ProfessionDefinitionV1 | null {
  const exact = (library.records || []).find(row => row.definition?.id === id && row.definition?.definitionVersion === version);
  if (exact) return clone(exact.definition);
  if (version === 1) {
    const seed = PROFESSION_DEFINITION_CATALOG_V1.find(row => row.id === id);
    if (seed) return clone(seed);
  }
  return null;
}
function validateIdList(value: unknown, code: string, errors: string[]): void {
  addError(errors, !Array.isArray(value), code + ':NOT_ARRAY');
  if (!Array.isArray(value)) return;
  addError(errors, value.some(item => typeof item !== 'string' || !ID_PATTERN.test(item)), code + ':INVALID_ID');
  addError(errors, new Set(value).size !== value.length, code + ':DUPLICATE');
}
function collectTextErrors(value: unknown, path: string, errors: string[]): void {
  if (typeof value === 'string') {
    for (const issue of validateProfessionDefinitionTextV1(value)) errors.push(path + ':' + issue);
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => collectTextErrors(item, path + '[' + index + ']', errors));
  } else if (isObject(value)) {
    Object.entries(value).forEach(([key, item]) => collectTextErrors(item, path + '.' + key, errors));
  }
}
export function validateProfessionResourceDefinitionBaseV1(
  definition: ProfessionResourceDefinitionBaseV1, profession: ProfessionDefinitionV1,
  registrationField: ProfessionResourceRegistrationFieldV1, prefix: string, allowedLockedFields: readonly string[],
): string[] {
  const errors: string[] = [];
  if (!isObject(definition)) return [prefix + ':INVALID'];
  if (!isObject(profession)) return [prefix + ':PROFESSION_INVALID'];
  const professionErrors = validateProfessionDefinitionV1(profession);
  if (professionErrors.length) return [prefix + ':PROFESSION_SCHEMA_INVALID:' + professionErrors.join('|')];
  addError(errors, definition.schemaVersion !== 1, prefix + ':SCHEMA_VERSION');
  addError(errors, !Number.isSafeInteger(definition.definitionVersion) || definition.definitionVersion < 1, prefix + ':VERSION');
  addError(errors, typeof definition.id !== 'string' || !ID_PATTERN.test(definition.id), prefix + ':ID');
  addError(errors, typeof definition.displayName !== 'string' || !definition.displayName.trim(), prefix + ':NAME');
  addError(errors, typeof definition.description !== 'string' || !definition.description.trim(), prefix + ':DESCRIPTION');
  collectTextErrors(definition, prefix, errors);
  addError(errors, !['draft', 'proposed', 'active', 'retired'].includes(definition.lifecycle), prefix + ':LIFECYCLE');
  addError(errors, definition.professionDefinitionId !== profession.id, prefix + ':PROFESSION_BINDING');
  addError(errors, definition.professionDefinitionVersion !== profession.definitionVersion, prefix + ':PROFESSION_VERSION_BINDING');
  addError(errors, definition.careerTrack !== profession.careerTrack, prefix + ':CAREER_TRACK');
  const registered = profession[registrationField];
  addError(errors, !Array.isArray(registered) || !registered.includes(definition.id), prefix + ':NOT_REGISTERED_BY_PROFESSION');
  addError(errors, !Number.isSafeInteger(definition.minimumCareerGrade)
    || definition.minimumCareerGrade < 1 || definition.minimumCareerGrade > profession.careerTierCap, prefix + ':MINIMUM_CAREER_GRADE');
  validateIdList(definition.supportedSkillNodeIds, prefix + ':SKILL_NODES', errors);
  addError(errors, Array.isArray(definition.supportedSkillNodeIds)
    && definition.supportedSkillNodeIds.some(id => !profession.skillTree.nodes.some(node => node.nodeId === id)),
    prefix + ':SKILL_NODE_NOT_IN_PROFESSION');
  validateIdList(definition.requiredQualificationIds, prefix + ':QUALIFICATIONS', errors);
  addError(errors, Array.isArray(definition.requiredQualificationIds)
    && definition.requiredQualificationIds.some(id => !profession.qualificationIds.includes(id)),
    prefix + ':QUALIFICATION_NOT_IN_PROFESSION');
  validateIdList(definition.requiredCourseIds, prefix + ':COURSES', errors);
  addError(errors, Array.isArray(definition.requiredCourseIds)
    && definition.requiredCourseIds.some(id => !profession.courseIds.includes(id)),
    prefix + ':COURSE_NOT_IN_PROFESSION');
  addError(errors, !Array.isArray(definition.tags) || definition.tags.length > 40
    || definition.tags.some(value => typeof value !== 'string' || !value.trim())
    || new Set(definition.tags).size !== definition.tags.length, prefix + ':TAGS');
  addError(errors, !Array.isArray(definition.lockedFields)
    || definition.lockedFields.some(value => !allowedLockedFields.includes(value))
    || new Set(definition.lockedFields).size !== definition.lockedFields.length, prefix + ':LOCKED_FIELDS');
  addError(errors, !['player-authored', 'ai-proposal', 'world-evolution'].includes(definition.provenance?.sourceKind)
    || !ID_PATTERN.test(definition.provenance?.sourceId || '') || definition.provenance?.catalogVersion !== 1, prefix + ':PROVENANCE');
  return [...new Set(errors)];
}
function currentDefinitions<D extends ProfessionResourceDefinitionBaseV1>(
  records: readonly ProfessionResourceLibraryVersionRecordV1<D>[],
): D[] {
  const latest = new Map<string, ProfessionResourceLibraryVersionRecordV1<D>>();
  for (const row of records) {
    const old = latest.get(row.definition.id);
    if (!old || old.definition.definitionVersion < row.definition.definitionVersion) latest.set(row.definition.id, row);
  }
  return [...latest.values()].map(row => clone(row.definition)).sort((a, b) => a.id.localeCompare(b.id));
}
export function validateProfessionResourceLibraryStateV1<D extends ProfessionResourceDefinitionBaseV1>(
  state: ProfessionResourceLibraryStateV1<D>, professionLibrary: ProfessionDefinitionLibraryStateV1,
  registrationField: ProfessionResourceRegistrationFieldV1, prefix: string,
  validateDefinition: ProfessionResourceDefinitionValidatorV1<D>,
): string[] {
  const errors: string[] = [];
  if (!isObject(state)) return [prefix + '_LIBRARY:STATE_INVALID'];
  addError(errors, state.schemaVersion !== 1, prefix + '_LIBRARY:SCHEMA_VERSION');
  addError(errors, !Number.isSafeInteger(state.revision) || state.revision < 0, prefix + '_LIBRARY:REVISION');
  addError(errors, !Array.isArray(state.records), prefix + '_LIBRARY:RECORDS_NOT_ARRAY');
  if (!Array.isArray(state.records)) return [...new Set(errors)];
  const recordIds = new Set<string>();
  const grouped = new Map<string, ProfessionResourceLibraryVersionRecordV1<D>[]>();
  for (const row of state.records) {
    if (!isObject(row) || !isObject(row.definition)) { errors.push(prefix + '_LIBRARY:RECORD_INVALID'); continue; }
    const definition = row.definition as unknown as D;
    const expected = definition.id + '@' + definition.definitionVersion;
    addError(errors, row.schemaVersion !== 1, prefix + '_LIBRARY:RECORD_SCHEMA_VERSION');
    addError(errors, row.recordId !== expected || recordIds.has(String(row.recordId)), prefix + '_LIBRARY:RECORD_ID');
    recordIds.add(String(row.recordId));
    addError(errors, !RESOURCE_KINDS.has(String(row.changeKind)), prefix + '_LIBRARY:CHANGE_KIND');
    addError(errors, !Number.isSafeInteger(row.createdAtWorldHours) || row.createdAtWorldHours < 0, prefix + '_LIBRARY:CREATED_AT');
    const owner = resolveProfessionResourceProfessionSnapshotV1(
      professionLibrary, definition.professionDefinitionId, definition.professionDefinitionVersion,
    );
    if (!owner) errors.push(prefix + '_LIBRARY:PROFESSION_SNAPSHOT_NOT_FOUND:' + definition.id);
    else for (const issue of validateDefinition(definition, owner)) errors.push(prefix + '_LIBRARY:' + issue);
    const group = grouped.get(definition.id) || [];
    group.push(row as unknown as ProfessionResourceLibraryVersionRecordV1<D>);
    grouped.set(definition.id, group);
  }
  for (const [id, rows] of grouped) {
    rows.sort((a, b) => a.definition.definitionVersion - b.definition.definitionVersion);
    if (rows[0].definition.definitionVersion !== 1) { errors.push(prefix + '_LIBRARY:HISTORY_MUST_START_AT_ONE:' + id); continue; }
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i], previous = rows[i - 1];
      if (row.definition.definitionVersion !== i + 1) { errors.push(prefix + '_LIBRARY:HISTORY_VERSION_GAP:' + id); continue; }
      if (!previous) {
        if (row.changeKind !== 'create' && row.changeKind !== 'duplicate') errors.push(prefix + '_LIBRARY:INITIAL_CHANGE_KIND:' + id);
        if (row.definition.lifecycle === 'retired' || row.definition.lifecycle === 'active') errors.push(prefix + '_LIBRARY:INITIAL_LIFECYCLE:' + id);
        continue;
      }
      if (row.changeKind === 'update' && row.definition.lifecycle !== previous.definition.lifecycle) errors.push(prefix + '_LIBRARY:UPDATE_LIFECYCLE_CHANGE:' + id);
      if (row.changeKind === 'activate' && (!['draft', 'proposed'].includes(previous.definition.lifecycle) || row.definition.lifecycle !== 'active')) errors.push(prefix + '_LIBRARY:INVALID_ACTIVATION_HISTORY:' + id);
      if (row.changeKind === 'retire' && (previous.definition.lifecycle === 'retired' || row.definition.lifecycle !== 'retired')) errors.push(prefix + '_LIBRARY:INVALID_RETIRE_HISTORY:' + id);
      if (row.changeKind === 'duplicate') errors.push(prefix + '_LIBRARY:DUPLICATE_AFTER_INITIAL:' + id);
    }
  }
  return [...new Set(errors)];
}
export function resolveCurrentProfessionResourceCatalogV1<D extends ProfessionResourceDefinitionBaseV1>(
  state: ProfessionResourceLibraryStateV1<D>, professionLibrary: ProfessionDefinitionLibraryStateV1,
  registrationField: ProfessionResourceRegistrationFieldV1, prefix: string,
  validateDefinition: ProfessionResourceDefinitionValidatorV1<D>, options: { includeRetired?: boolean } = {},
): D[] {
  const issues = validateProfessionResourceLibraryStateV1(state, professionLibrary, registrationField, prefix, validateDefinition);
  if (issues.length) throw new Error(prefix + '_LIBRARY:STATE_INVALID:' + issues.join('|'));
  return currentDefinitions(state.records).filter(row => options.includeRetired === true || row.lifecycle !== 'retired');
}
function appendRecords<D extends ProfessionResourceDefinitionBaseV1>(
  state: ProfessionResourceLibraryStateV1<D>, additions: readonly ProfessionResourceLibraryVersionRecordV1<D>[],
  professions: ProfessionDefinitionLibraryStateV1, registration: ProfessionResourceRegistrationFieldV1,
  prefix: string, validator: ProfessionResourceDefinitionValidatorV1<D>,
): ProfessionResourceLibraryStateV1<D> {
  const next = { schemaVersion: 1 as const, revision: state.revision + 1, records: [...state.records.map(clone), ...additions.map(clone)] };
  const issues = validateProfessionResourceLibraryStateV1(next, professions, registration, prefix, validator);
  if (issues.length) throw new Error(prefix + '_LIBRARY:MUTATION_REJECTED:' + issues.join('|'));
  return next;
}
export function createProfessionResourceDefinitionsV1<D extends ProfessionResourceDefinitionBaseV1>(
  state: ProfessionResourceLibraryStateV1<D>, professions: ProfessionDefinitionLibraryStateV1,
  input: { definitions: readonly D[]; source: ProfessionResourceSourceV1; createdAtWorldHours: number },
  registration: ProfessionResourceRegistrationFieldV1, prefix: string, validator: ProfessionResourceDefinitionValidatorV1<D>,
): ProfessionResourceLibraryStateV1<D> {
  assertProfessionResourceWorldHourV1(input.createdAtWorldHours, prefix);
  const oldErrors = validateProfessionResourceLibraryStateV1(state, professions, registration, prefix, validator);
  if (oldErrors.length) throw new Error(prefix + '_LIBRARY:STATE_INVALID:' + oldErrors.join('|'));
  if (!Array.isArray(input.definitions) || input.definitions.length < 1 || input.definitions.length > 100) throw new Error(prefix + '_LIBRARY:BULK_SIZE_INVALID');
  const existing = new Set(currentDefinitions(state.records).map(row => row.id)), batch = new Set<string>();
  const additions: ProfessionResourceLibraryVersionRecordV1<D>[] = [];
  for (const definition of input.definitions) {
    if (existing.has(definition.id) || batch.has(definition.id)) throw new Error(prefix + '_LIBRARY:ID_EXISTS:' + definition.id);
    if (definition.definitionVersion !== 1 || !['draft', 'proposed'].includes(definition.lifecycle)) throw new Error(prefix + '_LIBRARY:CREATE_VERSION_OR_LIFECYCLE');
    if (definition.provenance.sourceKind !== (input.source === 'ai' ? 'ai-proposal' : 'player-authored')) throw new Error(prefix + '_LIBRARY:CREATE_PROVENANCE_MISMATCH');
    if (input.source === 'ai' && definition.lifecycle !== 'proposed') throw new Error(prefix + '_LIBRARY:AI_CREATE_MUST_BE_PROPOSED');
    const owner = resolveProfessionResourceProfessionSnapshotV1(professions, definition.professionDefinitionId, definition.professionDefinitionVersion);
    if (!owner) throw new Error(prefix + '_LIBRARY:PROFESSION_NOT_FOUND');
    const issues = validator(definition, owner);
    if (issues.length) throw new Error(prefix + '_LIBRARY:DEFINITION_INVALID:' + issues.join('|'));
    batch.add(definition.id);
    additions.push({ schemaVersion: 1, recordId: definition.id + '@1', changeKind: 'create', createdAtWorldHours: input.createdAtWorldHours, definition: clone(definition) });
  }
  return appendRecords(state, additions, professions, registration, prefix, validator);
}
export function updateProfessionResourceDefinitionV1<D extends ProfessionResourceDefinitionBaseV1>(input: {
  state: ProfessionResourceLibraryStateV1<D>; professions: ProfessionDefinitionLibraryStateV1;
  definitionId: string; expectedVersion: number; candidate: D; source: ProfessionResourceSourceV1; updatedAtWorldHours: number;
  registrationField: ProfessionResourceRegistrationFieldV1; prefix: string; validateDefinition: ProfessionResourceDefinitionValidatorV1<D>;
}): ProfessionResourceLibraryStateV1<D> {
  assertProfessionResourceWorldHourV1(input.updatedAtWorldHours, input.prefix);
  const errors = validateProfessionResourceLibraryStateV1(input.state, input.professions, input.registrationField, input.prefix, input.validateDefinition);
  if (errors.length) throw new Error(input.prefix + '_LIBRARY:STATE_INVALID:' + errors.join('|'));
  const current = currentDefinitions(input.state.records).find(row => row.id === input.definitionId);
  if (!current || current.definitionVersion !== input.expectedVersion) throw new Error(input.prefix + '_LIBRARY:VERSION_CONFLICT');
  if (current.lifecycle === 'retired' || current.lifecycle === 'active') throw new Error(input.prefix + '_LIBRARY:IMMUTABLE_LIFECYCLE');
  if (input.candidate.id !== current.id || input.candidate.definitionVersion !== current.definitionVersion + 1) throw new Error(input.prefix + '_LIBRARY:UPDATE_ID_OR_VERSION');
  if (input.candidate.professionDefinitionId !== current.professionDefinitionId || input.candidate.professionDefinitionVersion !== current.professionDefinitionVersion) throw new Error(input.prefix + '_LIBRARY:UPDATE_CANNOT_REBIND_PROFESSION');
  if (input.candidate.lifecycle !== current.lifecycle) throw new Error(input.prefix + '_LIBRARY:UPDATE_CANNOT_CHANGE_LIFECYCLE');
  if (input.candidate.provenance.sourceKind !== (input.source === 'ai' ? 'ai-proposal' : 'player-authored')) throw new Error(input.prefix + '_LIBRARY:UPDATE_PROVENANCE_MISMATCH');
  if (input.source === 'ai') {
    if (JSON.stringify(input.candidate.lockedFields) !== JSON.stringify(current.lockedFields)) throw new Error(input.prefix + '_LIBRARY:AI_LOCK_SET_CHANGED');
    for (const field of current.lockedFields) {
      const proposed = (input.candidate as unknown as Record<string, unknown>)[field];
      const original = (current as unknown as Record<string, unknown>)[field];
      if (JSON.stringify(proposed) !== JSON.stringify(original)) throw new Error(input.prefix + '_LIBRARY:AI_LOCKED_FIELD_CHANGED:' + field);
    }
    if (input.candidate.lifecycle !== 'proposed') throw new Error(input.prefix + '_LIBRARY:AI_UPDATE_NOT_PROPOSED');
  }
  const owner = resolveProfessionResourceProfessionSnapshotV1(input.professions, current.professionDefinitionId, current.professionDefinitionVersion);
  if (!owner) throw new Error(input.prefix + '_LIBRARY:PROFESSION_NOT_FOUND');
  const issues = input.validateDefinition(input.candidate, owner);
  if (issues.length) throw new Error(input.prefix + '_LIBRARY:DEFINITION_INVALID:' + issues.join('|'));
  return appendRecords(input.state, [{ schemaVersion: 1, recordId: input.candidate.id + '@' + input.candidate.definitionVersion, changeKind: 'update', createdAtWorldHours: input.updatedAtWorldHours, definition: clone(input.candidate) }],
    input.professions, input.registrationField, input.prefix, input.validateDefinition);
}
export function duplicateProfessionResourceDefinitionV1<D extends ProfessionResourceDefinitionBaseV1>(input: {
  state: ProfessionResourceLibraryStateV1<D>; professions: ProfessionDefinitionLibraryStateV1;
  sourceDefinitionId: string; candidate: D; source: ProfessionResourceSourceV1; createdAtWorldHours: number;
  registrationField: ProfessionResourceRegistrationFieldV1; prefix: string; validateDefinition: ProfessionResourceDefinitionValidatorV1<D>;
}): ProfessionResourceLibraryStateV1<D> {
  assertProfessionResourceWorldHourV1(input.createdAtWorldHours, input.prefix);
  const errors = validateProfessionResourceLibraryStateV1(input.state, input.professions, input.registrationField, input.prefix, input.validateDefinition);
  if (errors.length) throw new Error(input.prefix + '_LIBRARY:STATE_INVALID:' + errors.join('|'));
  const source = currentDefinitions(input.state.records).find(row => row.id === input.sourceDefinitionId);
  if (!source || source.lifecycle === 'retired') throw new Error(input.prefix + '_LIBRARY:SOURCE_NOT_FOUND');
  if (input.candidate.id === source.id || input.candidate.definitionVersion !== 1
    || input.candidate.professionDefinitionId !== source.professionDefinitionId
    || input.candidate.professionDefinitionVersion !== source.professionDefinitionVersion) throw new Error(input.prefix + '_LIBRARY:DUPLICATE_ID_OR_PROFESSION_BINDING');
  if (currentDefinitions(input.state.records).some(row => row.id === input.candidate.id)) throw new Error(input.prefix + '_LIBRARY:ID_EXISTS');
  if (input.candidate.provenance.sourceKind !== (input.source === 'ai' ? 'ai-proposal' : 'player-authored')) throw new Error(input.prefix + '_LIBRARY:CREATE_PROVENANCE_MISMATCH');
  if (input.source === 'ai' && input.candidate.lifecycle !== 'proposed') throw new Error(input.prefix + '_LIBRARY:AI_CREATE_MUST_BE_PROPOSED');
  const owner = resolveProfessionResourceProfessionSnapshotV1(input.professions, input.candidate.professionDefinitionId, input.candidate.professionDefinitionVersion);
  if (!owner) throw new Error(input.prefix + '_LIBRARY:PROFESSION_NOT_FOUND');
  const issues = input.validateDefinition(input.candidate, owner);
  if (issues.length) throw new Error(input.prefix + '_LIBRARY:DEFINITION_INVALID:' + issues.join('|'));
  return appendRecords(input.state, [{ schemaVersion: 1, recordId: input.candidate.id + '@1', changeKind: 'duplicate', createdAtWorldHours: input.createdAtWorldHours, definition: clone(input.candidate) }],
    input.professions, input.registrationField, input.prefix, input.validateDefinition);
}
export function activateProfessionResourceDefinitionV1<D extends ProfessionResourceDefinitionBaseV1>(input: {
  state: ProfessionResourceLibraryStateV1<D>; professions: ProfessionDefinitionLibraryStateV1;
  definitionId: string; expectedVersion: number; activatedAtWorldHours: number;
  registrationField: ProfessionResourceRegistrationFieldV1; prefix: string; validateDefinition: ProfessionResourceDefinitionValidatorV1<D>;
}): ProfessionResourceLibraryStateV1<D> {
  assertProfessionResourceWorldHourV1(input.activatedAtWorldHours, input.prefix);
  const errors = validateProfessionResourceLibraryStateV1(input.state, input.professions, input.registrationField, input.prefix, input.validateDefinition);
  if (errors.length) throw new Error(input.prefix + '_LIBRARY:STATE_INVALID:' + errors.join('|'));
  const current = currentDefinitions(input.state.records).find(row => row.id === input.definitionId);
  if (!current || current.definitionVersion !== input.expectedVersion) throw new Error(input.prefix + '_LIBRARY:VERSION_CONFLICT');
  if (!['draft', 'proposed'].includes(current.lifecycle)) throw new Error(input.prefix + '_LIBRARY:ACTIVATION_REQUIRES_DRAFT_OR_PROPOSED');
  const owner = resolveProfessionResourceProfessionSnapshotV1(input.professions, current.professionDefinitionId, current.professionDefinitionVersion);
  const currentOwner = resolveCurrentProfessionDefinitionCatalogV1(input.professions, { includeRetired: true }).find(row => row.id === current.professionDefinitionId);
  if (!owner || !currentOwner || currentOwner.lifecycle === 'retired' || currentOwner.definitionVersion !== current.professionDefinitionVersion) throw new Error(input.prefix + '_LIBRARY:PROFESSION_SNAPSHOT_NOT_CURRENT');
  const registered = owner[input.registrationField];
  if (!Array.isArray(registered) || !registered.includes(current.id)) throw new Error(input.prefix + '_LIBRARY:NOT_REGISTERED_BY_PROFESSION');
  const candidate = { ...clone(current), definitionVersion: current.definitionVersion + 1, lifecycle: 'active' as const };
  const issues = input.validateDefinition(candidate as D, owner);
  if (issues.length) throw new Error(input.prefix + '_LIBRARY:DEFINITION_INVALID:' + issues.join('|'));
  return appendRecords(input.state, [{ schemaVersion: 1, recordId: candidate.id + '@' + candidate.definitionVersion, changeKind: 'activate', createdAtWorldHours: input.activatedAtWorldHours, definition: candidate as D }],
    input.professions, input.registrationField, input.prefix, input.validateDefinition);
}
export function retireProfessionResourceDefinitionV1<D extends ProfessionResourceDefinitionBaseV1>(input: {
  state: ProfessionResourceLibraryStateV1<D>; professions: ProfessionDefinitionLibraryStateV1;
  definitionId: string; expectedVersion: number; retiredAtWorldHours: number;
  registrationField: ProfessionResourceRegistrationFieldV1; prefix: string; validateDefinition: ProfessionResourceDefinitionValidatorV1<D>;
}): ProfessionResourceLibraryStateV1<D> {
  assertProfessionResourceWorldHourV1(input.retiredAtWorldHours, input.prefix);
  const errors = validateProfessionResourceLibraryStateV1(input.state, input.professions, input.registrationField, input.prefix, input.validateDefinition);
  if (errors.length) throw new Error(input.prefix + '_LIBRARY:STATE_INVALID:' + errors.join('|'));
  const current = currentDefinitions(input.state.records).find(row => row.id === input.definitionId);
  if (!current || current.definitionVersion !== input.expectedVersion) throw new Error(input.prefix + '_LIBRARY:VERSION_CONFLICT');
  if (current.lifecycle === 'retired') throw new Error(input.prefix + '_LIBRARY:ALREADY_RETIRED');
  const candidate = { ...clone(current), definitionVersion: current.definitionVersion + 1, lifecycle: 'retired' as const };
  return appendRecords(input.state, [{ schemaVersion: 1, recordId: candidate.id + '@' + candidate.definitionVersion, changeKind: 'retire', createdAtWorldHours: input.retiredAtWorldHours, definition: candidate as D }],
    input.professions, input.registrationField, input.prefix, input.validateDefinition);
}
export function filterProfessionResourceCatalogV1<D extends ProfessionResourceDefinitionBaseV1>(
  rows: readonly D[], filter: { professionDefinitionId?: string; lifecycle?: ProfessionResourceLifecycleV1; tag?: string } = {},
): D[] {
  return rows.filter(row => !filter.professionDefinitionId || row.professionDefinitionId === filter.professionDefinitionId)
    .filter(row => !filter.lifecycle || row.lifecycle === filter.lifecycle)
    .filter(row => !filter.tag || row.tags.includes(filter.tag)).map(clone);
}
