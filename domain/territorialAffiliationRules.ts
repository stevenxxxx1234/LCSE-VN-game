import type { Country } from '../types';
import { normalizeWorldGraphIds } from './worldGraphRules';

/** 
 * V20.72 PRE-07 A-layer territorial identity records.
 * These are independent from physical Location, B-layer membership and C-layer work/positions.
 */
export const TERRITORIAL_AFFILIATION_RULESET_V1 = Object.freeze({
  schemaVersion: 1 as const,
  ruleId: 'territorial-affiliation-history-v1',
  maximumRecordsPerCharacter: 2_000,
});

export type TerritorialRegionKind = 'country' | 'city';
export type TerritorialAffiliationKind = 'resident' | 'citizen' | 'military';
export type TerritorialAffiliationStatus = 'active' | 'ended';

export interface TerritorialAffiliationRecord {
  schemaVersion: 1;
  affiliationId: string;
  territoryId: string;
  territoryKind: TerritorialRegionKind;
  /** Display-only historical snapshot; territory identity is always the stable ID above. */
  territoryNameSnapshot: string;
  kind: TerritorialAffiliationKind;
  status: TerritorialAffiliationStatus;
  startedAtWorldHours: number;
  endedAtWorldHours?: number;
  /** Required only for military service; never interpreted as B-layer membership. */
  militaryFactionId?: string;
  /** Authoritative event that granted this affiliation. */
  sourceEventId: string;
  /** Authoritative event that ended this affiliation. */
  endedByEventId?: string;
}

export interface CreateTerritorialAffiliationInput {
  affiliationId: string;
  territoryId: string;
  territoryKind: TerritorialRegionKind;
  territoryNameSnapshot: string;
  kind: TerritorialAffiliationKind;
  startedAtWorldHours: number;
  sourceEventId: string;
  militaryFactionId?: string;
}

export interface EndTerritorialAffiliationResult {
  records: TerritorialAffiliationRecord[];
  updatedRecord: TerritorialAffiliationRecord;
  changed: boolean;
}

function stableId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9:._-]{3,180}$/.test(value);
}

function validWorldTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function identityKey(record: Pick<TerritorialAffiliationRecord,
  'territoryId' | 'territoryKind' | 'kind' | 'militaryFactionId'>): string {
  return [record.territoryKind, record.territoryId, record.kind, record.militaryFactionId || ''].join(':');
}

export function validateTerritorialAffiliationRecords(value: unknown): string[] {
  if (!Array.isArray(value)) return ['TERRITORIAL_AFFILIATION_RECORDS_NOT_ARRAY'];
  if (value.length > TERRITORIAL_AFFILIATION_RULESET_V1.maximumRecordsPerCharacter) {
    return ['TERRITORIAL_AFFILIATION_RECORDS_LIMIT_EXCEEDED'];
  }
  const errors: string[] = [];
  const ids = new Set<string>();
  const activeKeys = new Set<string>();

  for (const raw of value as unknown[]) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      errors.push('TERRITORIAL_AFFILIATION_RECORD_INVALID');
      continue;
    }
    const row = raw as Partial<TerritorialAffiliationRecord>;
    if (row.schemaVersion !== TERRITORIAL_AFFILIATION_RULESET_V1.schemaVersion
      || !stableId(row.affiliationId)
      || !stableId(row.territoryId)
      || !['country', 'city'].includes(String(row.territoryKind))
      || typeof row.territoryNameSnapshot !== 'string'
      || !row.territoryNameSnapshot.trim()
      || row.territoryNameSnapshot.length > 200
      || !['resident', 'citizen', 'military'].includes(String(row.kind))
      || !['active', 'ended'].includes(String(row.status))
      || !validWorldTime(row.startedAtWorldHours)
      || !stableId(row.sourceEventId)) {
      errors.push('TERRITORIAL_AFFILIATION_RECORD_INVALID');
      continue;
    }
    if (ids.has(row.affiliationId)) {
      errors.push('TERRITORIAL_AFFILIATION_DUPLICATE_ID');
      continue;
    }
    ids.add(row.affiliationId);

    if (row.kind === 'military') {
      if (!stableId(row.militaryFactionId)) errors.push('TERRITORIAL_AFFILIATION_MILITARY_AUTHORITY_REQUIRED');
    } else if (row.militaryFactionId !== undefined) {
      errors.push('TERRITORIAL_AFFILIATION_MILITARY_AUTHORITY_NOT_APPLICABLE');
    }

    if (row.status === 'active') {
      if (row.endedAtWorldHours !== undefined || row.endedByEventId !== undefined) {
        errors.push('TERRITORIAL_AFFILIATION_ACTIVE_HAS_END_MARKERS');
      }
      const key = identityKey(row as TerritorialAffiliationRecord);
      if (activeKeys.has(key)) errors.push('TERRITORIAL_AFFILIATION_DUPLICATE_ACTIVE_IDENTITY');
      activeKeys.add(key);
    } else {
      if (!validWorldTime(row.endedAtWorldHours)
        || row.endedAtWorldHours < row.startedAtWorldHours
        || !stableId(row.endedByEventId)) {
        errors.push('TERRITORIAL_AFFILIATION_END_EVIDENCE_INVALID');
      }
    }
  }
  return [...new Set(errors)];
}

export function createTerritorialAffiliationRecord(
  input: CreateTerritorialAffiliationInput,
): TerritorialAffiliationRecord {
  if (!input || !stableId(input.affiliationId) || !stableId(input.territoryId)
    || !['country', 'city'].includes(input.territoryKind)
    || typeof input.territoryNameSnapshot !== 'string'
    || !input.territoryNameSnapshot.trim() || input.territoryNameSnapshot.length > 200
    || !['resident', 'citizen', 'military'].includes(input.kind)
    || !validWorldTime(input.startedAtWorldHours) || !stableId(input.sourceEventId)) {
    throw new Error('TERRITORIAL_AFFILIATION_INPUT_INVALID');
  }
  if (input.kind === 'military' && !stableId(input.militaryFactionId)) {
    throw new Error('TERRITORIAL_AFFILIATION_MILITARY_AUTHORITY_REQUIRED');
  }
  if (input.kind !== 'military' && input.militaryFactionId !== undefined) {
    throw new Error('TERRITORIAL_AFFILIATION_MILITARY_AUTHORITY_NOT_APPLICABLE');
  }
  return {
    schemaVersion: 1,
    affiliationId: input.affiliationId,
    territoryId: input.territoryId,
    territoryKind: input.territoryKind,
    territoryNameSnapshot: input.territoryNameSnapshot.trim(),
    kind: input.kind,
    status: 'active',
    startedAtWorldHours: input.startedAtWorldHours,
    ...(input.kind === 'military' ? { militaryFactionId: input.militaryFactionId } : {}),
    sourceEventId: input.sourceEventId,
  };
}

/** Additive event application; no current-location inference and no implicit migration. */
export function appendTerritorialAffiliationRecord(
  existing: readonly TerritorialAffiliationRecord[] | undefined,
  input: CreateTerritorialAffiliationInput,
): TerritorialAffiliationRecord[] {
  const prior = existing === undefined ? [] : existing;
  const priorErrors = validateTerritorialAffiliationRecords(prior);
  if (priorErrors.length) throw new Error(`TERRITORIAL_AFFILIATION_EXISTING_INVALID:${priorErrors.join(';')}`);
  const created = createTerritorialAffiliationRecord(input);
  if (prior.some(row => row.affiliationId === created.affiliationId)) {
    throw new Error('TERRITORIAL_AFFILIATION_DUPLICATE_ID');
  }
  const next = [...prior, created];
  const errors = validateTerritorialAffiliationRecords(next);
  if (errors.length) throw new Error(`TERRITORIAL_AFFILIATION_APPEND_INVALID:${errors.join(';')}`);
  return next;
}

/** Ends exactly one selected record; history is retained rather than deleted. */
export function endTerritorialAffiliation(
  existing: readonly TerritorialAffiliationRecord[],
  affiliationId: string,
  endedAtWorldHours: number,
  endedByEventId: string,
): EndTerritorialAffiliationResult {
  const errors = validateTerritorialAffiliationRecords(existing);
  if (errors.length) throw new Error(`TERRITORIAL_AFFILIATION_EXISTING_INVALID:${errors.join(';')}`);
  if (!stableId(affiliationId) || !validWorldTime(endedAtWorldHours) || !stableId(endedByEventId)) {
    throw new Error('TERRITORIAL_AFFILIATION_END_INPUT_INVALID');
  }
  const matches = existing.filter(row => row.affiliationId === affiliationId);
  if (matches.length !== 1) throw new Error('TERRITORIAL_AFFILIATION_TARGET_NOT_UNIQUE');
  const target = matches[0];
  if (target.status === 'ended') {
    if (target.endedAtWorldHours === endedAtWorldHours && target.endedByEventId === endedByEventId) {
      return { records: existing as TerritorialAffiliationRecord[], updatedRecord: target, changed: false };
    }
    throw new Error('TERRITORIAL_AFFILIATION_ALREADY_ENDED');
  }
  if (endedAtWorldHours < target.startedAtWorldHours) {
    throw new Error('TERRITORIAL_AFFILIATION_END_BEFORE_START');
  }
  const updatedRecord: TerritorialAffiliationRecord = {
    ...target, status: 'ended', endedAtWorldHours, endedByEventId,
  };
  const records = existing.map(row => row.affiliationId === affiliationId ? updatedRecord : row);
  const finalErrors = validateTerritorialAffiliationRecords(records);
  if (finalErrors.length) throw new Error(`TERRITORIAL_AFFILIATION_END_INVALID:${finalErrors.join(';')}`);
  return { records, updatedRecord, changed: true };
}


export interface TerritorialAffiliationWorldReference {
  affiliationId: string;
  territoryId: string;
  territoryKind: TerritorialRegionKind;
  kind: TerritorialAffiliationKind;
  militaryFactionId?: string;
}

export interface TerritorialAffiliationReferenceValidation {
  ok: boolean;
  errors: string[];
  normalizedWorldCountryCount: number;
  referencedTerritoryCount: number;
}

/**
 * Cross-validates append-only A-layer identity evidence against the actual
 * Country/City/Faction graph. Names remain historical display snapshots and
 * are never used to bind identities.
 *
 * Country is the root regional node in the current R1 graph; City is any
 * descendant geographic node. "Citizen" is restricted to a root jurisdiction,
 * while residency may refer to either root or descendant. Military service
 * keeps a separate FactionId reference and does not imply organization membership.
 */
export function validateTerritorialAffiliationWorldReferences(
  records: unknown,
  worldCountries: readonly Country[],
): TerritorialAffiliationReferenceValidation {
  const errors = validateTerritorialAffiliationRecords(records);
  let normalized: Country[];
  try {
    normalized = normalizeWorldGraphIds(worldCountries);
  } catch {
    return {
      ok: false,
      errors: [...errors, 'TERRITORIAL_AFFILIATION_WORLD_GRAPH_INVALID'],
      normalizedWorldCountryCount: 0,
      referencedTerritoryCount: 0,
    };
  }

  const territories = new Map<string, { kind: TerritorialRegionKind; countryId: string; currentName: string }>();
  const territoryIds = new Set<string>();
  const factionIds = new Set<string>();
  for (const country of normalized) {
    territories.set(`country:${country.id}`, { kind: 'country', countryId: country.id, currentName: country.name });
    territoryIds.add(country.id);
    for (const faction of country.factions || []) factionIds.add(faction.id);
    for (const city of country.cities || []) {
      territories.set(`city:${city.id}`, { kind: 'city', countryId: country.id, currentName: city.name });
      territoryIds.add(city.id);
      for (const faction of city.factions || []) factionIds.add(faction.id);
    }
  }

  if (Array.isArray(records)) {
    for (const raw of records as unknown[]) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
      const row = raw as Partial<TerritorialAffiliationRecord>;
      if (typeof row.affiliationId !== 'string' || typeof row.territoryId !== 'string') continue;
      const territory = territories.get(`${row.territoryKind}:${row.territoryId}`);
      if (!territory) {
        errors.push(territoryIds.has(row.territoryId)
          ? `TERRITORIAL_AFFILIATION_TERRITORY_KIND_MISMATCH:${row.affiliationId}`
          : `TERRITORIAL_AFFILIATION_TERRITORY_NOT_FOUND:${row.affiliationId}`);
        continue;
      }
      if (territory.kind !== row.territoryKind) {
        errors.push(`TERRITORIAL_AFFILIATION_TERRITORY_KIND_MISMATCH:${row.affiliationId}`);
      }
      if (row.kind === 'citizen' && territory.kind !== 'country') {
        errors.push(`TERRITORIAL_AFFILIATION_CITIZENSHIP_REQUIRES_ROOT_JURISDICTION:${row.affiliationId}`);
      }
      if (row.kind === 'military'
        && (typeof row.militaryFactionId !== 'string' || !factionIds.has(row.militaryFactionId))) {
        errors.push(`TERRITORIAL_AFFILIATION_MILITARY_FACTION_NOT_FOUND:${row.affiliationId}`);
      }
    }
  }

  const uniqueErrors = [...new Set(errors)];
  const validRecords = Array.isArray(records) ? records as TerritorialAffiliationRecord[] : [];
  return {
    ok: uniqueErrors.length === 0,
    errors: uniqueErrors,
    normalizedWorldCountryCount: normalized.length,
    referencedTerritoryCount: new Set(validRecords.map(row => row?.territoryId).filter(value => typeof value === 'string')).size,
  };
}

/** Throwing adapter for authoritative command preconditions and snapshot gates. */
export function assertTerritorialAffiliationWorldReferences(
  records: unknown,
  worldCountries: readonly Country[],
): void {
  const result = validateTerritorialAffiliationWorldReferences(records, worldCountries);
  if (!result.ok) throw new Error(`TERRITORIAL_AFFILIATION_WORLD_REFERENCE_INVALID:${result.errors.join(';')}`);
}
