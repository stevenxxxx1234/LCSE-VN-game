import type { Country, Faction } from '../types';
import { findWorldFactionLocations } from './worldTerritory';
import { assertWorldTextAllowed } from './worldContentPolicy';
import { isValidCharacterId } from './characterIdentity';
import type { ProfessionQualificationIssuerKindV1, ProfessionQualificationIssuerSnapshotV1 } from './professionQualificationRules';

export type ProfessionQualificationIssuerRegistryStatusV1 =
  | 'registered'
  | 'accredited'
  | 'suspended'
  | 'revoked';

export type ProfessionQualificationIssuerRegistryActionV1 =
  | 'register'
  | 'accredit'
  | 'suspend'
  | 'reinstate'
  | 'revoke';

export interface ProfessionQualificationIssuerRegistryEventV1 {
  schemaVersion: 1;
  issuerId: string;
  issuerKind: ProfessionQualificationIssuerKindV1;
  version: number;
  registryRevision: number;
  action: ProfessionQualificationIssuerRegistryActionV1;
  status: ProfessionQualificationIssuerRegistryStatusV1;
  changedAtWorldHours: number;
  changedByCharacterId: string;
  reason: string;
  requestId: string;
}

export interface ProfessionQualificationIssuerRegistryStateV1 {
  schemaVersion: 1;
  revision: number;
  records: ProfessionQualificationIssuerRegistryEventV1[];
}

export type ProfessionQualificationIssuerRegistryMutationV1 =
  | {
      action: 'register';
      issuerId: string;
      issuerKind: ProfessionQualificationIssuerKindV1;
      expectedRegistryRevision: number;
      actorCharacterId: string;
      atWorldHours: number;
      reason: string;
      requestId: string;
    }
  | {
      action: 'accredit' | 'suspend' | 'reinstate' | 'revoke';
      issuerId: string;
      expectedRegistryRevision: number;
      expectedIssuerVersion: number;
      actorCharacterId: string;
      atWorldHours: number;
      reason: string;
      requestId: string;
    };

export interface ProfessionQualificationIssuerRegistryProjectionV1 {
  issuerId: string;
  issuerKind: ProfessionQualificationIssuerKindV1;
  displayName: string;
  status: ProfessionQualificationIssuerRegistryStatusV1;
  version: number;
  accredited: boolean;
}

const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u;
const REQUEST_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{5,159}$/u;
const ISSUER_KINDS = new Set<ProfessionQualificationIssuerKindV1>([
  'school', 'faction', 'government', 'independent-board',
]);

export function createEmptyProfessionQualificationIssuerRegistryStateV1(): ProfessionQualificationIssuerRegistryStateV1 {
  return { schemaVersion: 1, revision: 0, records: [] };
}

function isRecord(value: unknown): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function sameRequestPayload(
  event: ProfessionQualificationIssuerRegistryEventV1,
  input: ProfessionQualificationIssuerRegistryMutationV1,
): boolean {
  return event.action === input.action
    && event.issuerId === input.issuerId
    && (input.action !== 'register' || event.issuerKind === input.issuerKind)
    && event.changedByCharacterId === input.actorCharacterId
    && event.changedAtWorldHours === input.atWorldHours
    && event.reason === input.reason
    && event.requestId === input.requestId
    && (input.action === 'register' || event.version === input.expectedIssuerVersion + 1);
}

export function validateProfessionQualificationIssuerRegistryStateV1(
  value: unknown,
  countries: readonly Country[],
): string[] {
  const errors: string[] = [];
  if (!isRecord(value) || value.schemaVersion !== 1
    || !Number.isSafeInteger(value.revision) || value.revision < 0
    || !Array.isArray(value.records) || value.records.length > 20_000) {
    return ['PROFESSION_QUALIFICATION_ISSUER_REGISTRY_STATE_INVALID'];
  }
  if (value.revision !== value.records.length) errors.push('PROFESSION_QUALIFICATION_ISSUER_REGISTRY_REVISION_MISMATCH');
  const histories = new Map<string, ProfessionQualificationIssuerRegistryEventV1[]>();
  const requestIds = new Set<string>();
  let previousGlobalTime = -1;
  for (let index = 0; index < value.records.length; index += 1) {
    const row = value.records[index] as ProfessionQualificationIssuerRegistryEventV1;
    if (!isRecord(row) || row.schemaVersion !== 1 || !ID_PATTERN.test(row.issuerId || '')
      || !ISSUER_KINDS.has(row.issuerKind) || !Number.isSafeInteger(row.version) || row.version < 1
      || !Number.isSafeInteger(row.registryRevision) || row.registryRevision !== index + 1
      || !['register', 'accredit', 'suspend', 'reinstate', 'revoke'].includes(row.action)
      || !['registered', 'accredited', 'suspended', 'revoked'].includes(row.status)
      || !Number.isFinite(row.changedAtWorldHours) || row.changedAtWorldHours < 0
      || row.changedAtWorldHours < previousGlobalTime
      || !isValidCharacterId(row.changedByCharacterId)
      || typeof row.reason !== 'string' || !row.reason.trim() || row.reason.length > 500
      || !REQUEST_ID_PATTERN.test(row.requestId || '')) {
      errors.push(`PROFESSION_QUALIFICATION_ISSUER_REGISTRY_RECORD_INVALID:${index}`);
      continue;
    }
    previousGlobalTime = row.changedAtWorldHours;
    try { assertWorldTextAllowed(row.reason, '职业资格签发机构管理原因'); }
    catch { errors.push(`PROFESSION_QUALIFICATION_ISSUER_REGISTRY_CONTENT_POLICY:${row.issuerId}@${row.version}`); }
    if (requestIds.has(row.requestId)) errors.push(`PROFESSION_QUALIFICATION_ISSUER_REGISTRY_REQUEST_DUPLICATE:${row.requestId}`);
    requestIds.add(row.requestId);
    const history = histories.get(row.issuerId) || [];
    const previous = history[history.length - 1];
    if (row.version !== history.length + 1) errors.push(`PROFESSION_QUALIFICATION_ISSUER_REGISTRY_VERSION_GAP:${row.issuerId}`);
    if (previous && previous.issuerKind !== row.issuerKind) errors.push(`PROFESSION_QUALIFICATION_ISSUER_REGISTRY_KIND_IMMUTABLE:${row.issuerId}`);
    if (previous && row.changedAtWorldHours < previous.changedAtWorldHours) errors.push(`PROFESSION_QUALIFICATION_ISSUER_REGISTRY_TIME_REVERSAL:${row.issuerId}`);
    const expectedStatus = row.action === 'register'
      ? (!previous ? 'registered' : null)
      : row.action === 'accredit'
        ? (previous?.status === 'registered' ? 'accredited' : null)
        : row.action === 'suspend'
          ? (previous?.status === 'accredited' ? 'suspended' : null)
          : row.action === 'reinstate'
            ? (previous?.status === 'suspended' ? 'accredited' : null)
            : (previous && previous.status !== 'revoked' ? 'revoked' : null);
    if (!expectedStatus || row.status !== expectedStatus) errors.push(`PROFESSION_QUALIFICATION_ISSUER_REGISTRY_TRANSITION_INVALID:${row.issuerId}@${row.version}`);
    if (row.action === 'register' && row.version !== 1) errors.push(`PROFESSION_QUALIFICATION_ISSUER_REGISTRY_REGISTER_NOT_FIRST:${row.issuerId}`);
    if (row.action !== 'register' && !previous) errors.push(`PROFESSION_QUALIFICATION_ISSUER_REGISTRY_NOT_REGISTERED:${row.issuerId}`);
    history.push(row);
    histories.set(row.issuerId, history);
  }
  for (const issuerId of histories.keys()) {
    const locations = findWorldFactionLocations(countries, issuerId);
    if (locations.length !== 1) {
      errors.push(locations.length === 0
        ? `PROFESSION_QUALIFICATION_ISSUER_FACTION_NOT_FOUND:${issuerId}`
        : `PROFESSION_QUALIFICATION_ISSUER_FACTION_AMBIGUOUS:${issuerId}`);
    }
  }
  return [...new Set(errors)];
}

export function appendProfessionQualificationIssuerRegistryEventV1(
  state: ProfessionQualificationIssuerRegistryStateV1,
  input: ProfessionQualificationIssuerRegistryMutationV1,
  countries: readonly Country[],
): ProfessionQualificationIssuerRegistryStateV1 {
  const currentErrors = validateProfessionQualificationIssuerRegistryStateV1(state, countries);
  if (currentErrors.length) throw new Error('PROFESSION_QUALIFICATION_ISSUER_REGISTRY_INVALID:' + currentErrors.join('|'));
  if (!ID_PATTERN.test(input.issuerId || '') || !isValidCharacterId(input.actorCharacterId)
    || !REQUEST_ID_PATTERN.test(input.requestId || '') || !Number.isFinite(input.atWorldHours) || input.atWorldHours < 0
    || typeof input.reason !== 'string' || !input.reason.trim() || input.reason.length > 500
    || !Number.isSafeInteger(input.expectedRegistryRevision) || input.expectedRegistryRevision < 0) {
    throw new Error('PROFESSION_QUALIFICATION_ISSUER_REGISTRY_INPUT_INVALID');
  }
  const priorRequest = state.records.find(row => row.requestId === input.requestId);
  if (priorRequest) {
    if (sameRequestPayload(priorRequest, input)) return JSON.parse(JSON.stringify(state)) as ProfessionQualificationIssuerRegistryStateV1;
    throw new Error('PROFESSION_QUALIFICATION_ISSUER_REGISTRY_REQUEST_ID_CONFLICT');
  }
  if (state.revision !== input.expectedRegistryRevision) throw new Error('PROFESSION_QUALIFICATION_ISSUER_REGISTRY_REVISION_CONFLICT');
  const locations = findWorldFactionLocations(countries, input.issuerId);
  if (locations.length !== 1) throw new Error(locations.length ? 'PROFESSION_QUALIFICATION_ISSUER_FACTION_AMBIGUOUS' : 'PROFESSION_QUALIFICATION_ISSUER_FACTION_NOT_FOUND');
  const history = state.records.filter(row => row.issuerId === input.issuerId);
  const previous = history[history.length - 1];
  let issuerKind: ProfessionQualificationIssuerKindV1;
  if (input.action === 'register') {
    if (!ISSUER_KINDS.has(input.issuerKind) || previous) throw new Error('PROFESSION_QUALIFICATION_ISSUER_ALREADY_REGISTERED');
    issuerKind = input.issuerKind;
  } else {
    if (!previous || previous.status === 'revoked') throw new Error('PROFESSION_QUALIFICATION_ISSUER_NOT_ACTIVE');
    if (previous.version !== input.expectedIssuerVersion) throw new Error('PROFESSION_QUALIFICATION_ISSUER_VERSION_CONFLICT');
    issuerKind = previous.issuerKind;
  }
  const expectedStatus = input.action === 'register'
    ? 'registered'
    : input.action === 'accredit'
      ? (previous?.status === 'registered' ? 'accredited' : null)
      : input.action === 'suspend'
        ? (previous?.status === 'accredited' ? 'suspended' : null)
        : input.action === 'reinstate'
          ? (previous?.status === 'suspended' ? 'accredited' : null)
          : (previous && previous.status !== 'revoked' ? 'revoked' : null);
  if (!expectedStatus) throw new Error('PROFESSION_QUALIFICATION_ISSUER_TRANSITION_NOT_ALLOWED');
  const event: ProfessionQualificationIssuerRegistryEventV1 = {
    schemaVersion: 1,
    issuerId: input.issuerId,
    issuerKind,
    version: (previous?.version || 0) + 1,
    registryRevision: state.revision + 1,
    action: input.action,
    status: expectedStatus,
    changedAtWorldHours: input.atWorldHours,
    changedByCharacterId: input.actorCharacterId,
    reason: input.reason.trim(),
    requestId: input.requestId,
  };
  const next: ProfessionQualificationIssuerRegistryStateV1 = {
    schemaVersion: 1,
    revision: state.revision + 1,
    records: [...state.records, event],
  };
  const errors = validateProfessionQualificationIssuerRegistryStateV1(next, countries);
  if (errors.length) throw new Error('PROFESSION_QUALIFICATION_ISSUER_REGISTRY_NEXT_STATE_INVALID:' + errors.join('|'));
  return next;
}

export function resolveCurrentProfessionQualificationIssuerRegistryV1(
  state: ProfessionQualificationIssuerRegistryStateV1,
  countries: readonly Country[],
): ProfessionQualificationIssuerRegistryProjectionV1[] {
  const errors = validateProfessionQualificationIssuerRegistryStateV1(state, countries);
  if (errors.length) throw new Error('PROFESSION_QUALIFICATION_ISSUER_REGISTRY_INVALID:' + errors.join('|'));
  const latest = new Map<string, ProfessionQualificationIssuerRegistryEventV1>();
  for (const row of state.records) latest.set(row.issuerId, row);
  return [...latest.values()].map(row => {
    const faction = findWorldFactionLocations(countries, row.issuerId)[0].faction as Faction;
    return {
      issuerId: row.issuerId,
      issuerKind: row.issuerKind,
      displayName: faction.name,
      status: row.status,
      version: row.version,
      accredited: row.status === 'accredited',
    };
  }).sort((a, b) => a.issuerId.localeCompare(b.issuerId));
}

export function resolveProfessionQualificationIssuerSnapshotV1(
  state: ProfessionQualificationIssuerRegistryStateV1,
  countries: readonly Country[],
  issuerId: string,
  expectedKind: ProfessionQualificationIssuerKindV1,
): ProfessionQualificationIssuerSnapshotV1 {
  const current = resolveCurrentProfessionQualificationIssuerRegistryV1(state, countries)
    .find(row => row.issuerId === issuerId);
  if (!current) throw new Error('PROFESSION_QUALIFICATION_ISSUER_NOT_REGISTERED');
  if (current.issuerKind !== expectedKind) throw new Error('PROFESSION_QUALIFICATION_ISSUER_KIND_MISMATCH');
  if (current.status === 'suspended') throw new Error('PROFESSION_QUALIFICATION_ISSUER_SUSPENDED');
  if (current.status === 'revoked') throw new Error('PROFESSION_QUALIFICATION_ISSUER_REVOKED');
  return {
    kind: current.issuerKind,
    issuerId: current.issuerId,
    displayName: current.displayName,
    accredited: current.accredited,
  };
}

/** Any historical issuer record pins the Faction identity, including after revocation. */
export function findProfessionQualificationIssuerFactionReferenceBlockers(
  state: ProfessionQualificationIssuerRegistryStateV1,
  targetFactionId: string,
): ProfessionQualificationIssuerRegistryEventV1[] {
  if (typeof targetFactionId !== 'string' || !targetFactionId.trim()) {
    throw new Error('PROFESSION_QUALIFICATION_ISSUER_REFERENCE_TARGET_INVALID');
  }
  const latestByIssuer = new Map<string, ProfessionQualificationIssuerRegistryEventV1>();
  for (const row of state.records) latestByIssuer.set(row.issuerId, row);
  return [...latestByIssuer.values()].filter(row => row.issuerId === targetFactionId);
}
