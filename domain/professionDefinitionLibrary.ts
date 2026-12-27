import {
  PROFESSION_DEFINITION_CATALOG_V1,
  PROFESSION_DEFINITION_CATALOG_VERSION_V1,
  validateProfessionDefinitionCatalogV1,
  validateProfessionDefinitionProposalV1,
  validateProfessionDefinitionV1,
  type ProfessionDefinitionV1,
} from './professionDefinitionCatalog';

export const PROFESSION_DEFINITION_LIBRARY_SCHEMA_VERSION_V1 = 1 as const;
export const MAX_PROFESSION_DEFINITION_BULK_CREATE_V1 = 100;

export type ProfessionDefinitionLibraryChangeKindV1 =
  | 'baseline'
  | 'create'
  | 'duplicate'
  | 'update'
  | 'activate'
  | 'retire';

/** Immutable version row. Current state is derived from the highest version per definition ID. */
export interface ProfessionDefinitionLibraryVersionRecordV1 {
  schemaVersion: 1;
  recordId: string;
  changeKind: ProfessionDefinitionLibraryChangeKindV1;
  createdAtWorldHours: number;
  definition: ProfessionDefinitionV1;
  activationEvidence?: { approvedByCharacterId: string; approvedAtWorldHours: number; sourceDefinitionVersion: number; };
}

export interface ProfessionDefinitionLibraryStateV1 {
  schemaVersion: 1;
  revision: number;
  records: ProfessionDefinitionLibraryVersionRecordV1[];
}

export interface ProfessionDefinitionReferenceV1 {
  sourceDefinitionId: string;
  sourceDisplayName: string;
  targetDefinitionId: string;
  referenceKind: 'entry-prerequisite' | 'career-transition';
}

export interface ProfessionDefinitionCatalogFilterV1 {
  careerTrack?: ProfessionDefinitionV1['careerTrack'];
  lifecycle?: ProfessionDefinitionV1['lifecycle'];
  femaleOnly?: boolean;
  templateClass?: ProfessionDefinitionV1['templateClass'];
  tag?: string;
  includeRetired?: boolean;
}

export type ProfessionDefinitionCreateInputV1 = {
  definition: ProfessionDefinitionV1;
  source: 'manual' | 'ai';
  createdAtWorldHours: number;
};

export type ProfessionDefinitionBulkCreateInputV1 = {
  definitions: readonly ProfessionDefinitionV1[];
  source: 'manual' | 'ai';
  createdAtWorldHours: number;
};

const DEFINITION_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u;
const DEFINITION_RECORD_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}@[1-9]\d*$/u;

export function createEmptyProfessionDefinitionLibraryStateV1(): ProfessionDefinitionLibraryStateV1 {
  return { schemaVersion: 1, revision: 0, records: [] };
}

function recordId(definition: ProfessionDefinitionV1): string {
  return definition.id + '@' + definition.definitionVersion;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function addError(errors: string[], condition: boolean, code: string): void {
  if (condition) errors.push(code);
}

function currentDefinitionsFromRows(
  rows: readonly ProfessionDefinitionLibraryVersionRecordV1[],
): ProfessionDefinitionV1[] {
  const latest = new Map<string, ProfessionDefinitionLibraryVersionRecordV1>();
  for (const row of rows) {
    const prior = latest.get(row.definition.id);
    if (!prior || row.definition.definitionVersion > prior.definition.definitionVersion) {
      latest.set(row.definition.id, row);
    }
  }
  const seedIds = new Set(PROFESSION_DEFINITION_CATALOG_V1.map(row => row.id));
  const definitions = PROFESSION_DEFINITION_CATALOG_V1
    .filter(seed => !latest.has(seed.id))
    .map(seed => clone(seed));
  for (const [id, row] of latest) {
    if (!seedIds.has(id) || row.definition.definitionVersion > 1) definitions.push(clone(row.definition));
  }
  return definitions.sort((a, b) => a.id.localeCompare(b.id));
}

export function resolveCurrentProfessionDefinitionCatalogV1(
  state: ProfessionDefinitionLibraryStateV1 = createEmptyProfessionDefinitionLibraryStateV1(),
  options: { includeRetired?: boolean } = {},
): ProfessionDefinitionV1[] {
  const errors = validateProfessionDefinitionLibraryStateV1(state);
  if (errors.length) throw new Error('PROFESSION_LIBRARY_STATE_INVALID:' + errors.join('|'));
  const rows = currentDefinitionsFromRows(state.records);
  return rows
    .filter(row => options.includeRetired === true || row.lifecycle !== 'retired')
    .map(clone);
}

export function validateProfessionDefinitionLibraryStateV1(
  state: ProfessionDefinitionLibraryStateV1,
): string[] {
  const errors: string[] = [];
  if (!state || typeof state !== 'object') return ['PROFESSION_LIBRARY:STATE_INVALID'];
  addError(errors, state.schemaVersion !== PROFESSION_DEFINITION_LIBRARY_SCHEMA_VERSION_V1, 'PROFESSION_LIBRARY:SCHEMA_VERSION');
  addError(errors, !Number.isSafeInteger(state.revision) || state.revision < 0, 'PROFESSION_LIBRARY:REVISION');
  addError(errors, !Array.isArray(state.records), 'PROFESSION_LIBRARY:RECORDS_NOT_ARRAY');
  if (!Array.isArray(state.records)) return [...new Set(errors)];

  const recordIds = new Set<string>();
  const grouped = new Map<string, ProfessionDefinitionLibraryVersionRecordV1[]>();
  for (const row of state.records) {
    if (!row || typeof row !== 'object' || !row.definition || typeof row.definition !== 'object') {
      errors.push('PROFESSION_LIBRARY:RECORD_INVALID');
      continue;
    }
    const definition = row.definition;
    const expectedId = recordId(definition);
    addError(errors, row.schemaVersion !== 1, 'PROFESSION_LIBRARY:RECORD_SCHEMA_VERSION');
    addError(errors, row.recordId !== expectedId || !DEFINITION_RECORD_ID_PATTERN.test(row.recordId || ''),
      'PROFESSION_LIBRARY:RECORD_ID');
    addError(errors, !['baseline', 'create', 'duplicate', 'update', 'activate', 'retire'].includes(row.changeKind),
      'PROFESSION_LIBRARY:CHANGE_KIND');
    addError(errors, !Number.isFinite(row.createdAtWorldHours) || row.createdAtWorldHours < 0,
      'PROFESSION_LIBRARY:CREATED_AT');
    if (row.changeKind === 'activate') {
      const evidence = row.activationEvidence;
      addError(errors, !evidence || typeof evidence !== 'object', 'PROFESSION_LIBRARY:ACTIVATION_EVIDENCE_MISSING');
      if (evidence && typeof evidence === 'object') {
        addError(errors, !DEFINITION_ID_PATTERN.test(evidence.approvedByCharacterId || ''), 'PROFESSION_LIBRARY:ACTIVATION_APPROVER_INVALID');
        addError(errors, !Number.isFinite(evidence.approvedAtWorldHours) || evidence.approvedAtWorldHours !== row.createdAtWorldHours, 'PROFESSION_LIBRARY:ACTIVATION_TIME_INVALID');
        addError(errors, !Number.isSafeInteger(evidence.sourceDefinitionVersion) || evidence.sourceDefinitionVersion < 1 || evidence.sourceDefinitionVersion !== definition.definitionVersion - 1, 'PROFESSION_LIBRARY:ACTIVATION_SOURCE_VERSION_INVALID');
      }
    } else addError(errors, row.activationEvidence !== undefined, 'PROFESSION_LIBRARY:UNEXPECTED_ACTIVATION_EVIDENCE');
    for (const validationError of validateProfessionDefinitionV1(definition)) {
      errors.push(definition.id + '@' + definition.definitionVersion + ':' + validationError);
    }
    if (recordIds.has(row.recordId)) errors.push('PROFESSION_LIBRARY:DUPLICATE_RECORD_ID:' + row.recordId);
    recordIds.add(row.recordId);
    const versions = grouped.get(definition.id) || [];
    versions.push(row);
    grouped.set(definition.id, versions);
  }

  for (const [definitionId, rows] of grouped) {
    const sorted = rows.slice().sort((a, b) => a.definition.definitionVersion - b.definition.definitionVersion);
    addError(errors, sorted[0]?.definition.definitionVersion !== 1, 'PROFESSION_LIBRARY:HISTORY_MUST_START_AT_V1:' + definitionId);
    for (let index = 0; index < sorted.length; index += 1) {
      const expectedVersion = index + 1;
      addError(errors, sorted[index].definition.definitionVersion !== expectedVersion,
        'PROFESSION_LIBRARY:HISTORY_VERSION_GAP:' + definitionId);
      if (index === 0) {
        addError(errors, !['baseline', 'create', 'duplicate'].includes(sorted[index].changeKind),
          'PROFESSION_LIBRARY:INITIAL_CHANGE_KIND:' + definitionId);
      } else {
        const row = sorted[index];
        addError(errors, !['update', 'activate', 'retire'].includes(row.changeKind), 'PROFESSION_LIBRARY:FOLLOWUP_CHANGE_KIND:' + definitionId);
        if (row.changeKind === 'activate') {
          const previous = sorted[index - 1].definition;
          const previousContent = clone(previous) as Partial<ProfessionDefinitionV1>;
          const activatedContent = clone(row.definition) as Partial<ProfessionDefinitionV1>;
          delete previousContent.definitionVersion; delete previousContent.lifecycle;
          delete activatedContent.definitionVersion; delete activatedContent.lifecycle;
          addError(errors, !['template', 'proposed'].includes(previous.lifecycle), 'PROFESSION_LIBRARY:ACTIVATION_SOURCE_LIFECYCLE_INVALID:' + definitionId);
          addError(errors, row.definition.lifecycle !== 'active', 'PROFESSION_LIBRARY:ACTIVATION_TARGET_LIFECYCLE_INVALID:' + definitionId);
          addError(errors, JSON.stringify(previousContent) !== JSON.stringify(activatedContent), 'PROFESSION_LIBRARY:ACTIVATION_MUTATES_DEFINITION_CONTENT:' + definitionId);
          addError(errors, row.activationEvidence?.sourceDefinitionVersion !== previous.definitionVersion, 'PROFESSION_LIBRARY:ACTIVATION_EVIDENCE_SOURCE_MISMATCH:' + definitionId);
        }
      }
    }
    addError(errors, sorted.some((row, index) =>
      row.definition.definitionVersion === index + 1 && row.recordId !== recordId(row.definition)),
    'PROFESSION_LIBRARY:HISTORY_IDENTITY:' + definitionId);
  }

  try {
    const currentRows = currentDefinitionsFromRows(state.records);
    errors.push(...validateProfessionDefinitionCatalogV1(currentRows));
  } catch {
    errors.push('PROFESSION_LIBRARY:CURRENT_CATALOG_INVALID');
  }
  return [...new Set(errors)];
}

function assertValidNextState(state: ProfessionDefinitionLibraryStateV1): ProfessionDefinitionLibraryStateV1 {
  const errors = validateProfessionDefinitionLibraryStateV1(state);
  if (errors.length) throw new Error('PROFESSION_LIBRARY_MUTATION_REJECTED:' + errors.join('|'));
  return state;
}

function assertWorldHour(value: number): void {
  if (!Number.isFinite(value) || value < 0) throw new Error('PROFESSION_LIBRARY_WORLD_HOUR_INVALID');
}

function assertNewDefinition(
  definition: ProfessionDefinitionV1,
  source: 'manual' | 'ai',
): void {
  if (definition.definitionVersion !== 1) throw new Error('PROFESSION_LIBRARY_CREATE_VERSION_MUST_BE_ONE');
  if (!['template', 'proposed'].includes(definition.lifecycle)) {
    throw new Error('PROFESSION_LIBRARY_CREATE_CANNOT_ACTIVATE');
  }
  const expectedSource = source === 'ai' ? 'ai-proposal' : 'player-authored';
  if (definition.provenance.sourceKind !== expectedSource) {
    throw new Error('PROFESSION_LIBRARY_CREATE_PROVENANCE_MISMATCH');
  }
  if (source === 'ai' && definition.lifecycle !== 'proposed') {
    throw new Error('PROFESSION_LIBRARY_AI_CREATE_MUST_BE_PROPOSED');
  }
  const errors = validateProfessionDefinitionV1(definition);
  if (errors.length) throw new Error('PROFESSION_LIBRARY_DEFINITION_INVALID:' + errors.join('|'));
}

function makeVersionRecord(definition: ProfessionDefinitionV1, changeKind: ProfessionDefinitionLibraryChangeKindV1,
  createdAtWorldHours: number, activationEvidence?: ProfessionDefinitionLibraryVersionRecordV1['activationEvidence']): ProfessionDefinitionLibraryVersionRecordV1 {
  return { schemaVersion: 1, recordId: recordId(definition), changeKind, createdAtWorldHours, definition: clone(definition),
    ...(activationEvidence ? { activationEvidence: clone(activationEvidence) } : {}) };
}

function ensureSeedBaseline(
  state: ProfessionDefinitionLibraryStateV1,
  definition: ProfessionDefinitionV1,
  createdAtWorldHours: number,
): ProfessionDefinitionLibraryVersionRecordV1[] {
  const hasHistory = state.records.some(row => row.definition.id === definition.id);
  if (hasHistory || definition.provenance.sourceKind !== 'system-seed' || definition.definitionVersion !== 1) return [];
  return [makeVersionRecord(definition, 'baseline', Math.min(createdAtWorldHours, 0))];
}

function appendRecords(
  state: ProfessionDefinitionLibraryStateV1,
  additions: readonly ProfessionDefinitionLibraryVersionRecordV1[],
): ProfessionDefinitionLibraryStateV1 {
  return assertValidNextState({
    schemaVersion: 1,
    revision: state.revision + 1,
    records: [...state.records.map(clone), ...additions.map(clone)],
  });
}

export function createProfessionDefinitionV1(
  state: ProfessionDefinitionLibraryStateV1,
  input: ProfessionDefinitionCreateInputV1,
): ProfessionDefinitionLibraryStateV1 {
  assertWorldHour(input.createdAtWorldHours);
  assertValidNextState(clone(state));
  assertNewDefinition(input.definition, input.source);
  const current = currentDefinitionsFromRows(state.records);
  if (current.some(row => row.id === input.definition.id)) {
    throw new Error('PROFESSION_LIBRARY_DEFINITION_ID_EXISTS:' + input.definition.id);
  }
  const candidate = makeVersionRecord(input.definition, input.source === 'ai' ? 'create' : 'create', input.createdAtWorldHours);
  return appendRecords(state, [candidate]);
}

export function createProfessionDefinitionsBulkV1(
  state: ProfessionDefinitionLibraryStateV1,
  input: ProfessionDefinitionBulkCreateInputV1,
): ProfessionDefinitionLibraryStateV1 {
  assertWorldHour(input.createdAtWorldHours);
  assertValidNextState(clone(state));
  if (!Array.isArray(input.definitions) || input.definitions.length < 1
    || input.definitions.length > MAX_PROFESSION_DEFINITION_BULK_CREATE_V1) {
    throw new Error('PROFESSION_LIBRARY_BULK_SIZE_INVALID');
  }
  const currentIds = new Set(currentDefinitionsFromRows(state.records).map(row => row.id));
  const batchIds = new Set<string>();
  for (const definition of input.definitions) {
    assertNewDefinition(definition, input.source);
    if (currentIds.has(definition.id) || batchIds.has(definition.id)) {
      throw new Error('PROFESSION_LIBRARY_BULK_DUPLICATE_ID:' + definition.id);
    }
    batchIds.add(definition.id);
  }
  const candidates = input.definitions.map(definition =>
    makeVersionRecord(definition, input.source === 'ai' ? 'create' : 'create', input.createdAtWorldHours));
  return appendRecords(state, candidates);
}

export function updateProfessionDefinitionV1(input: {
  state: ProfessionDefinitionLibraryStateV1;
  definitionId: string;
  expectedVersion: number;
  candidate: ProfessionDefinitionV1;
  source: 'manual' | 'ai';
  updatedAtWorldHours: number;
}): ProfessionDefinitionLibraryStateV1 {
  assertWorldHour(input.updatedAtWorldHours);
  assertValidNextState(clone(input.state));
  const current = currentDefinitionsFromRows(input.state.records)
    .find(row => row.id === input.definitionId);
  if (!current || current.definitionVersion !== input.expectedVersion) {
    throw new Error('PROFESSION_LIBRARY_VERSION_CONFLICT');
  }
  if (input.candidate.id !== current.id || input.candidate.definitionVersion !== current.definitionVersion + 1) {
    throw new Error('PROFESSION_LIBRARY_IDENTITY_OR_VERSION_INVALID');
  }
  if (input.candidate.lifecycle === 'active' && current.lifecycle !== 'active') {
    throw new Error('PROFESSION_LIBRARY_ACTIVATION_REQUIRES_EVIDENCE_GATE');
  }
  if (input.source === 'ai') {
    const proposalErrors = validateProfessionDefinitionProposalV1({
      current, candidate: input.candidate, source: 'ai',
    });
    if (proposalErrors.length) throw new Error('PROFESSION_LIBRARY_AI_PROPOSAL_REJECTED:' + proposalErrors.join('|'));
  } else {
    const errors = validateProfessionDefinitionV1(input.candidate);
    if (errors.length) throw new Error('PROFESSION_LIBRARY_DEFINITION_INVALID:' + errors.join('|'));
  }
  const history = input.state.records.some(row => row.definition.id === current.id)
    ? [] : ensureSeedBaseline(input.state, current, input.updatedAtWorldHours);
  return appendRecords(input.state, [
    ...history,
    makeVersionRecord(input.candidate, 'update', input.updatedAtWorldHours),
  ]);
}

export function activateProfessionDefinitionV1(input: { state: ProfessionDefinitionLibraryStateV1; definitionId: string; expectedVersion: number; actorCharacterId: string; activatedAtWorldHours: number; }): ProfessionDefinitionLibraryStateV1 {
  assertWorldHour(input.activatedAtWorldHours); assertValidNextState(clone(input.state));
  if (!DEFINITION_ID_PATTERN.test(input.actorCharacterId || '')) throw new Error('PROFESSION_LIBRARY_ACTIVATION_APPROVER_INVALID');
  const current = currentDefinitionsFromRows(input.state.records).find(row => row.id === input.definitionId);
  if (!current || current.definitionVersion !== input.expectedVersion) throw new Error('PROFESSION_LIBRARY_VERSION_CONFLICT');
  if (current.lifecycle === 'active') throw new Error('PROFESSION_LIBRARY_ALREADY_ACTIVE');
  if (current.lifecycle === 'retired') throw new Error('PROFESSION_LIBRARY_CANNOT_ACTIVATE_RETIRED');
  if (current.lifecycle !== 'template' && current.lifecycle !== 'proposed') throw new Error('PROFESSION_LIBRARY_ACTIVATION_LIFECYCLE_INVALID');
  const candidate: ProfessionDefinitionV1 = { ...clone(current), definitionVersion: current.definitionVersion + 1, lifecycle: 'active' };
  const errors = validateProfessionDefinitionV1(candidate);
  if (errors.length) throw new Error('PROFESSION_LIBRARY_ACTIVATION_DEFINITION_INVALID:' + errors.join('|'));
  const baseline = ensureSeedBaseline(input.state, current, input.activatedAtWorldHours);
  const activation = makeVersionRecord(candidate, 'activate', input.activatedAtWorldHours, {
    approvedByCharacterId: input.actorCharacterId, approvedAtWorldHours: input.activatedAtWorldHours, sourceDefinitionVersion: current.definitionVersion,
  });
  return appendRecords(input.state, [...baseline, activation]);
}

export function duplicateProfessionDefinitionV1(input: {
  state: ProfessionDefinitionLibraryStateV1;
  sourceDefinitionId: string;
  newDefinitionId: string;
  newDisplayName: string;
  createdAtWorldHours: number;
}): ProfessionDefinitionLibraryStateV1 {
  assertWorldHour(input.createdAtWorldHours);
  assertValidNextState(clone(input.state));
  if (!DEFINITION_ID_PATTERN.test(input.newDefinitionId || '')) {
    throw new Error('PROFESSION_LIBRARY_DUPLICATE_ID_INVALID');
  }
  if (!input.newDisplayName?.trim()) throw new Error('PROFESSION_LIBRARY_DUPLICATE_NAME_REQUIRED');
  const current = currentDefinitionsFromRows(input.state.records)
    .find(row => row.id === input.sourceDefinitionId);
  if (!current) throw new Error('PROFESSION_LIBRARY_DUPLICATE_SOURCE_NOT_FOUND');
  if (currentDefinitionsFromRows(input.state.records).some(row => row.id === input.newDefinitionId)) {
    throw new Error('PROFESSION_LIBRARY_DEFINITION_ID_EXISTS:' + input.newDefinitionId);
  }
  const nodeMap = new Map(current.skillTree.nodes.map((node, index) =>
    [node.nodeId, input.newDefinitionId + '.skill.' + (index + 1)] as const));
  const remapNodes = (ids: readonly string[]) => ids.map(id => nodeMap.get(id) || id);
  const candidate: ProfessionDefinitionV1 = {
    ...clone(current),
    definitionVersion: 1,
    id: input.newDefinitionId,
    displayName: input.newDisplayName.trim(),
    lifecycle: 'template',
    skillTree: {
      nodes: current.skillTree.nodes.map(node => ({
        ...clone(node),
        nodeId: nodeMap.get(node.nodeId)!,
        prerequisiteNodeIds: remapNodes(node.prerequisiteNodeIds),
      })),
    },
    entryRequirements: {
      ...clone(current.entryRequirements),
      requiredSkillNodeIds: remapNodes(current.entryRequirements.requiredSkillNodeIds),
      prerequisiteProfessionDefinitionIds: [...current.entryRequirements.prerequisiteProfessionDefinitionIds],
      requiredQualificationIds: [...current.entryRequirements.requiredQualificationIds],
    },
    promotionRules: current.promotionRules.map(rule => ({
      ...clone(rule), requiredSkillNodeIds: remapNodes(rule.requiredSkillNodeIds),
    })),
    careerTransitions: current.careerTransitions.map(rule => ({
      ...clone(rule), requiredSkillNodeIds: remapNodes(rule.requiredSkillNodeIds),
    })),
    uniquenessPolicy: { scope: 'repeatable', uniqueAbilityDefinitionIds: [] },
    provenance: {
      sourceKind: 'player-authored',
      sourceId: input.newDefinitionId,
      createdUnderCatalogVersion: PROFESSION_DEFINITION_CATALOG_VERSION_V1,
    },
  };
  assertNewDefinition(candidate, 'manual');
  return appendRecords(input.state, [
    makeVersionRecord(candidate, 'duplicate', input.createdAtWorldHours),
  ]);
}

export function retireProfessionDefinitionV1(input: {
  state: ProfessionDefinitionLibraryStateV1;
  definitionId: string;
  expectedVersion: number;
  retiredAtWorldHours: number;
}): ProfessionDefinitionLibraryStateV1 {
  assertWorldHour(input.retiredAtWorldHours);
  assertValidNextState(clone(input.state));
  const current = currentDefinitionsFromRows(input.state.records).find(row => row.id === input.definitionId);
  if (!current || current.definitionVersion !== input.expectedVersion) {
    throw new Error('PROFESSION_LIBRARY_VERSION_CONFLICT');
  }
  if (current.lifecycle === 'retired') throw new Error('PROFESSION_LIBRARY_ALREADY_RETIRED');
  const candidate: ProfessionDefinitionV1 = {
    ...clone(current),
    definitionVersion: current.definitionVersion + 1,
    lifecycle: 'retired',
    provenance: {
      ...current.provenance,
      sourceId: current.provenance.sourceId,
    },
  };
  const history = input.state.records.some(row => row.definition.id === current.id)
    ? [] : ensureSeedBaseline(input.state, current, input.retiredAtWorldHours);
  return appendRecords(input.state, [
    ...history,
    makeVersionRecord(candidate, 'retire', input.retiredAtWorldHours),
  ]);
}

export function getProfessionDefinitionReferencesV1(
  state: ProfessionDefinitionLibraryStateV1,
  targetDefinitionId: string,
): ProfessionDefinitionReferenceV1[] {
  const current = resolveCurrentProfessionDefinitionCatalogV1(state, { includeRetired: true });
  const references: ProfessionDefinitionReferenceV1[] = [];
  for (const definition of current) {
    for (const prerequisiteId of definition.entryRequirements.prerequisiteProfessionDefinitionIds) {
      if (prerequisiteId === targetDefinitionId) references.push({
        sourceDefinitionId: definition.id,
        sourceDisplayName: definition.displayName,
        targetDefinitionId,
        referenceKind: 'entry-prerequisite',
      });
    }
    for (const transition of definition.careerTransitions) {
      if (transition.targetProfessionDefinitionId === targetDefinitionId) references.push({
        sourceDefinitionId: definition.id,
        sourceDisplayName: definition.displayName,
        targetDefinitionId,
        referenceKind: 'career-transition',
      });
    }
  }
  return references;
}

export function filterProfessionDefinitionCatalogV1(
  state: ProfessionDefinitionLibraryStateV1,
  filter: ProfessionDefinitionCatalogFilterV1 = {},
): ProfessionDefinitionV1[] {
  return resolveCurrentProfessionDefinitionCatalogV1(state, { includeRetired: filter.includeRetired })
    .filter(definition => !filter.careerTrack || definition.careerTrack === filter.careerTrack)
    .filter(definition => !filter.lifecycle || definition.lifecycle === filter.lifecycle)
    .filter(definition => filter.femaleOnly === undefined || definition.femaleOnly === filter.femaleOnly)
    .filter(definition => !filter.templateClass || definition.templateClass === filter.templateClass)
    .filter(definition => !filter.tag || definition.tags.includes(filter.tag));
}
