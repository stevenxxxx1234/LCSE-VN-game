import type { Country } from '../types';
import type { CharacterId } from './characterIdentity';
import { isValidCharacterId } from './characterIdentity';
import './v438ModelExtensions';
import { assertWorldTextAllowed } from './worldContentPolicy';
import { normalizeWorldGraphIds } from './worldGraphRules';
import { allWorldFactions } from './worldTerritory';

export const TERRITORY_STATE_RULESET_V1 = Object.freeze({
  id: 'territory-state-v1',
  version: 1,
  maximumTransitions: 10_000,
  maximumClaims: 5_000,
  maximumFactionReachRows: 5_000,
  maximumAdministrativeCapacityPoints: 1_000_000,
  maximumFactionReachPoints: 1_000_000,
  maximumGovernanceCostPerWorldDay: Number.MAX_SAFE_INTEGER,
  maximumTaxRateBasisPoints: 10_000,
} as const);

export type TerritoryKind = 'country' | 'city';
export type TerritoryOccupationStatus = 'none' | 'occupied';
export type TerritoryClaimStatus = 'asserted' | 'recognized' | 'disputed' | 'rejected' | 'withdrawn';
export type TerritoryTransitionType =
  | 'initialized'
  | 'administration'
  | 'ownership'
  | 'control'
  | 'sovereignty'
  | 'occupation'
  | 'claim'
  | 'tax-policy'
  | 'local-governor'
  | 'influence'
  | 'logistics'
  | 'maintenance'
  | 'composite';

export type TerritoryStateFacet =
  | 'initialized'
  | 'legal-owner'
  | 'controller'
  | 'sovereignty'
  | 'occupation'
  | 'claims'
  | 'tax-policy'
  | 'local-governor'
  | 'faction-reach'
  | 'administrative-capacity'
  | 'supply-reach'
  | 'governance-cost';

export interface TerritoryClaimRecordV1 {
  claimId: string;
  claimantFactionId: string;
  status: TerritoryClaimStatus;
  claimedAtWorldHours: number;
  sourceEventId: string;
  reason?: string;
  reviewedByCharacterId?: CharacterId;
  reviewedAtWorldHours?: number;
  reviewSourceEventId?: string;
}

export interface TerritoryTaxPolicyV1 {
  schemaVersion: 1;
  /** 1 basis point = 0.01%; this policy is not itself a tax ledger debit. */
  taxRateBasisPoints: number;
  collectionIntervalWorldHours: number;
  collectorFactionId: string;
  effectiveAtWorldHours: number;
  sourceEventId: string;
}

export interface TerritoryLocalGovernorV1 {
  characterId: CharacterId;
  appointedByFactionId: string;
  appointedAtWorldHours: number;
  expiresAtWorldHours?: number;
  sourceEventId: string;
}

export interface TerritoryFactionReachRecordV1 {
  factionId: string;
  /** Independent influence score, not a share of ownership, sovereignty or command. */
  influenceScorePoints: number;
  assessedAtWorldHours: number;
  sourceEventId: string;
}

export type TerritorySupplyReachV1 =
  | { status: 'unassessed' }
  | {
      status: 'assessed';
      coverageBasisPoints: number;
      assessedAtWorldHours: number;
      sourceEventId: string;
    };

export interface TerritoryGovernanceCostEstimateV1 {
  /** Estimated maintenance amount only; no currency is debited by this model. */
  estimatedDailyMaintenanceCost: number;
  estimateModelVersion: 1;
  estimatedAtWorldHours: number;
  sourceEventId: string;
}

export interface TerritoryOccupationV1 {
  status: TerritoryOccupationStatus;
  occupyingFactionId?: string;
  occupiedAtWorldHours?: number;
  sourceEventId?: string;
}

export interface TerritoryTransitionRecordV1 {
  transitionId: string;
  transitionType: TerritoryTransitionType;
  changedFacets: TerritoryStateFacet[];
  fromRevision: number;
  toRevision: number;
  actorCharacterId: CharacterId;
  occurredAtWorldHours: number;
  sourceEventId: string;
}

export interface TerritoryStateV1 {
  schemaVersion: 1;
  rulesetId: typeof TERRITORY_STATE_RULESET_V1.id;
  territoryId: string;
  territoryKind: TerritoryKind;
  revision: number;
  /** These identities are independent and are never derived from one another. */
  legalOwnerFactionId?: string;
  controllerFactionId?: string;
  sovereignFactionId?: string;
  occupation: TerritoryOccupationV1;
  claims: TerritoryClaimRecordV1[];
  taxPolicy?: TerritoryTaxPolicyV1;
  localGovernor?: TerritoryLocalGovernorV1;
  factionReach: TerritoryFactionReachRecordV1[];
  administrativeCapacityPoints: number;
  supplyReach: TerritorySupplyReachV1;
  governanceCost: TerritoryGovernanceCostEstimateV1;
  updatedAtWorldHours: number;
  updatedByCharacterId: CharacterId;
  sourceEventId: string;
  transitions: TerritoryTransitionRecordV1[];
}

export type TerritoryStatePatchV1 = Partial<Pick<TerritoryStateV1,
  | 'legalOwnerFactionId'
  | 'controllerFactionId'
  | 'sovereignFactionId'
  | 'occupation'
  | 'claims'
  | 'taxPolicy'
  | 'localGovernor'
  | 'factionReach'
  | 'administrativeCapacityPoints'
  | 'supplyReach'
  | 'governanceCost'
>>;

export interface TerritoryStateValidationContext {
  territoryId: string;
  territoryKind: TerritoryKind;
  factionIds?: ReadonlySet<string>;
  characterIds?: ReadonlySet<string>;
}

export interface TerritoryStateValidation {
  ok: boolean;
  errors: string[];
}

const STABLE_ID = /^[a-zA-Z0-9:._-]{3,180}$/;
const TRANSITION_TYPES: readonly TerritoryTransitionType[] = [
  'initialized', 'administration', 'ownership', 'control', 'sovereignty', 'occupation',
  'claim', 'tax-policy', 'local-governor', 'influence', 'logistics', 'maintenance', 'composite',
];
const STATE_FACETS: readonly TerritoryStateFacet[] = [
  'initialized', 'legal-owner', 'controller', 'sovereignty', 'occupation', 'claims',
  'tax-policy', 'local-governor', 'faction-reach', 'administrative-capacity',
  'supply-reach', 'governance-cost',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isNonNegativeSafeInteger(value: unknown, maximum = Number.MAX_SAFE_INTEGER): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= maximum;
}

function isWorldHour(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isStableId(value: unknown): value is string {
  return typeof value === 'string' && STABLE_ID.test(value);
}

function checkFactionReference(
  errors: string[],
  value: unknown,
  field: string,
  factionIds?: ReadonlySet<string>,
): void {
  if (value === undefined) return;
  if (!isStableId(value)) {
    errors.push(`TERRITORY_STATE_${field}_ID_INVALID`);
    return;
  }
  if (factionIds && !factionIds.has(value)) errors.push(`TERRITORY_STATE_${field}_NOT_FOUND`);
}

function validateOccupation(
  value: unknown,
  errors: string[],
  factionIds?: ReadonlySet<string>,
): void {
  if (!isRecord(value)
    || Object.keys(value).some(key => !['status', 'occupyingFactionId', 'occupiedAtWorldHours', 'sourceEventId'].includes(key))
    || !('status' in value)) {
    errors.push('TERRITORY_STATE_OCCUPATION_INVALID');
    return;
  }
  if (value.status === 'none') {
    if (value.occupyingFactionId !== undefined || value.occupiedAtWorldHours !== undefined || value.sourceEventId !== undefined) {
      errors.push('TERRITORY_STATE_UNOCCUPIED_HAS_OCCUPATION_FACTS');
    }
  } else if (value.status === 'occupied') {
    checkFactionReference(errors, value.occupyingFactionId, 'OCCUPYING_FACTION', factionIds);
    if (!isWorldHour(value.occupiedAtWorldHours) || !isStableId(value.sourceEventId)) {
      errors.push('TERRITORY_STATE_OCCUPATION_PROVENANCE_INVALID');
    }
  } else {
    errors.push('TERRITORY_STATE_OCCUPATION_STATUS_INVALID');
  }
}

function validateClaims(value: unknown, errors: string[], factionIds?: ReadonlySet<string>): void {
  if (!Array.isArray(value) || value.length > TERRITORY_STATE_RULESET_V1.maximumClaims) {
    errors.push('TERRITORY_STATE_CLAIMS_INVALID');
    return;
  }
  const claimIds = new Set<string>();
  const activeClaimants = new Set<string>();
  for (const raw of value) {
    if (!isRecord(raw) || Object.keys(raw).some(key => ![
      'claimId', 'claimantFactionId', 'status', 'claimedAtWorldHours', 'sourceEventId', 'reason',
      'reviewedByCharacterId', 'reviewedAtWorldHours', 'reviewSourceEventId',
    ].includes(key))) {
      errors.push('TERRITORY_STATE_CLAIM_RECORD_INVALID');
      continue;
    }
    if (!isStableId(raw.claimId) || claimIds.has(raw.claimId)) errors.push('TERRITORY_STATE_CLAIM_ID_INVALID_OR_DUPLICATE');
    if (isStableId(raw.claimId)) claimIds.add(raw.claimId);
    checkFactionReference(errors, raw.claimantFactionId, 'CLAIMANT_FACTION', factionIds);
    if (!['asserted', 'recognized', 'disputed', 'rejected', 'withdrawn'].includes(String(raw.status))) {
      errors.push('TERRITORY_STATE_CLAIM_STATUS_INVALID');
    }
    if (!isWorldHour(raw.claimedAtWorldHours) || !isStableId(raw.sourceEventId)) {
      errors.push('TERRITORY_STATE_CLAIM_PROVENANCE_INVALID');
    }
    if (raw.reason !== undefined) {
      if (typeof raw.reason !== 'string' || raw.reason.length > 300) errors.push('TERRITORY_STATE_CLAIM_REASON_INVALID');
      else {
        try { assertWorldTextAllowed(raw.reason, '领地宣称说明'); }
        catch { errors.push('TERRITORY_STATE_CLAIM_REASON_FORBIDDEN'); }
      }
    }
    if (raw.status === 'asserted' && (raw.reviewedByCharacterId !== undefined || raw.reviewedAtWorldHours !== undefined || raw.reviewSourceEventId !== undefined)) {
      errors.push('TERRITORY_STATE_UNREVIEWED_CLAIM_HAS_REVIEW_FACTS');
    }
    if (['recognized', 'disputed', 'rejected', 'withdrawn'].includes(String(raw.status))) {
      if (!isValidCharacterId(raw.reviewedByCharacterId) || !isWorldHour(raw.reviewedAtWorldHours)
        || !isStableId(raw.reviewSourceEventId)) {
        errors.push('TERRITORY_STATE_CLAIM_REVIEW_PROVENANCE_INVALID');
      }
    }
    if (['asserted', 'recognized', 'disputed'].includes(String(raw.status)) && isStableId(raw.claimantFactionId)) {
      if (activeClaimants.has(raw.claimantFactionId)) errors.push('TERRITORY_STATE_MULTIPLE_ACTIVE_CLAIMS_BY_FACTION');
      activeClaimants.add(raw.claimantFactionId);
    }
  }
}

function validateTaxPolicy(value: unknown, errors: string[], factionIds?: ReadonlySet<string>): void {
  if (value === undefined) return;
  if (!isRecord(value) || value.schemaVersion !== 1
    || Object.keys(value).some(key => ![
      'schemaVersion', 'taxRateBasisPoints', 'collectionIntervalWorldHours',
      'collectorFactionId', 'effectiveAtWorldHours', 'sourceEventId',
    ].includes(key))) {
    errors.push('TERRITORY_STATE_TAX_POLICY_INVALID');
    return;
  }
  if (!isNonNegativeSafeInteger(value.taxRateBasisPoints, TERRITORY_STATE_RULESET_V1.maximumTaxRateBasisPoints)) {
    errors.push('TERRITORY_STATE_TAX_RATE_INVALID');
  }
  if (!isNonNegativeSafeInteger(value.collectionIntervalWorldHours) || Number(value.collectionIntervalWorldHours) < 1) {
    errors.push('TERRITORY_STATE_TAX_INTERVAL_INVALID');
  }
  checkFactionReference(errors, value.collectorFactionId, 'TAX_COLLECTOR_FACTION', factionIds);
  if (!isWorldHour(value.effectiveAtWorldHours) || !isStableId(value.sourceEventId)) {
    errors.push('TERRITORY_STATE_TAX_PROVENANCE_INVALID');
  }
}

function validateGovernor(value: unknown, errors: string[], factionIds?: ReadonlySet<string>, characterIds?: ReadonlySet<string>): void {
  if (value === undefined) return;
  if (!isRecord(value) || Object.keys(value).some(key => ![
    'characterId', 'appointedByFactionId', 'appointedAtWorldHours', 'expiresAtWorldHours', 'sourceEventId',
  ].includes(key))) {
    errors.push('TERRITORY_STATE_LOCAL_GOVERNOR_INVALID');
    return;
  }
  if (!isValidCharacterId(value.characterId)) errors.push('TERRITORY_STATE_GOVERNOR_CHARACTER_ID_INVALID');
  else if (characterIds && !characterIds.has(value.characterId)) errors.push('TERRITORY_STATE_GOVERNOR_CHARACTER_NOT_FOUND');
  checkFactionReference(errors, value.appointedByFactionId, 'GOVERNOR_APPOINTING_FACTION', factionIds);
  if (!isWorldHour(value.appointedAtWorldHours) || !isStableId(value.sourceEventId)) {
    errors.push('TERRITORY_STATE_GOVERNOR_PROVENANCE_INVALID');
  }
  if (value.expiresAtWorldHours !== undefined
    && (!isWorldHour(value.expiresAtWorldHours) || Number(value.expiresAtWorldHours) <= Number(value.appointedAtWorldHours))) {
    errors.push('TERRITORY_STATE_GOVERNOR_EXPIRY_INVALID');
  }
}

function validateFactionReach(value: unknown, errors: string[], factionIds?: ReadonlySet<string>): void {
  if (!Array.isArray(value) || value.length > TERRITORY_STATE_RULESET_V1.maximumFactionReachRows) {
    errors.push('TERRITORY_STATE_FACTION_REACH_INVALID');
    return;
  }
  const seen = new Set<string>();
  for (const raw of value) {
    if (!isRecord(raw) || Object.keys(raw).some(key => ![
      'factionId', 'influenceScorePoints', 'assessedAtWorldHours', 'sourceEventId',
    ].includes(key))) {
      errors.push('TERRITORY_STATE_FACTION_REACH_RECORD_INVALID');
      continue;
    }
    checkFactionReference(errors, raw.factionId, 'REACH_FACTION', factionIds);
    if (isStableId(raw.factionId)) {
      if (seen.has(raw.factionId)) errors.push('TERRITORY_STATE_FACTION_REACH_DUPLICATE_FACTION');
      seen.add(raw.factionId);
    }
    if (!isNonNegativeSafeInteger(raw.influenceScorePoints, TERRITORY_STATE_RULESET_V1.maximumFactionReachPoints)) {
      errors.push('TERRITORY_STATE_FACTION_REACH_SCORE_INVALID');
    }
    if (!isWorldHour(raw.assessedAtWorldHours) || !isStableId(raw.sourceEventId)) {
      errors.push('TERRITORY_STATE_FACTION_REACH_PROVENANCE_INVALID');
    }
  }
}

function validateSupplyReach(value: unknown, errors: string[]): void {
  if (!isRecord(value) || Object.keys(value).some(key => ![
    'status', 'coverageBasisPoints', 'assessedAtWorldHours', 'sourceEventId',
  ].includes(key))) {
    errors.push('TERRITORY_STATE_SUPPLY_REACH_INVALID');
    return;
  }
  if (value.status === 'unassessed') {
    if (value.coverageBasisPoints !== undefined || value.assessedAtWorldHours !== undefined || value.sourceEventId !== undefined) {
      errors.push('TERRITORY_STATE_UNASSESSED_SUPPLY_HAS_ASSESSMENT_FACTS');
    }
    return;
  }
  if (value.status !== 'assessed'
    || !isNonNegativeSafeInteger(value.coverageBasisPoints, 10_000)
    || !isWorldHour(value.assessedAtWorldHours)
    || !isStableId(value.sourceEventId)) {
    errors.push('TERRITORY_STATE_SUPPLY_REACH_ASSESSMENT_INVALID');
  }
}

function validateGovernanceCost(value: unknown, errors: string[]): void {
  if (!isRecord(value) || value.estimateModelVersion !== 1
    || Object.keys(value).some(key => ![
      'estimatedDailyMaintenanceCost', 'estimateModelVersion', 'estimatedAtWorldHours', 'sourceEventId',
    ].includes(key))) {
    errors.push('TERRITORY_STATE_GOVERNANCE_COST_INVALID');
    return;
  }
  if (!isNonNegativeSafeInteger(value.estimatedDailyMaintenanceCost,
    TERRITORY_STATE_RULESET_V1.maximumGovernanceCostPerWorldDay)
    || !isWorldHour(value.estimatedAtWorldHours)
    || !isStableId(value.sourceEventId)) {
    errors.push('TERRITORY_STATE_GOVERNANCE_COST_VALUE_INVALID');
  }
}

function validateTransitions(value: unknown, state: TerritoryStateV1, errors: string[]): void {
  if (!Array.isArray(value) || value.length > TERRITORY_STATE_RULESET_V1.maximumTransitions) {
    errors.push('TERRITORY_STATE_TRANSITIONS_INVALID');
    return;
  }
  const transitionIds = new Set<string>();
  const eventIds = new Set<string>();
  let expectedRevision = 0;
  let previousTime = 0;
  if (value.length === 0) errors.push('TERRITORY_STATE_TRANSITION_HISTORY_REQUIRED');
  for (const raw of value) {
    if (!isRecord(raw) || Object.keys(raw).some(key => ![
      'transitionId', 'transitionType', 'changedFacets', 'fromRevision', 'toRevision',
      'actorCharacterId', 'occurredAtWorldHours', 'sourceEventId',
    ].includes(key))) {
      errors.push('TERRITORY_STATE_TRANSITION_RECORD_INVALID');
      continue;
    }
    if (!isStableId(raw.transitionId) || transitionIds.has(raw.transitionId)) {
      errors.push('TERRITORY_STATE_TRANSITION_ID_INVALID_OR_DUPLICATE');
    }
    if (isStableId(raw.transitionId)) transitionIds.add(raw.transitionId);
    if (!TRANSITION_TYPES.includes(raw.transitionType as TerritoryTransitionType)) {
      errors.push('TERRITORY_STATE_TRANSITION_TYPE_INVALID');
    }
    if (!Array.isArray(raw.changedFacets) || !raw.changedFacets.length
      || raw.changedFacets.some(facet => !STATE_FACETS.includes(facet as TerritoryStateFacet))
      || new Set(raw.changedFacets).size !== raw.changedFacets.length) {
      errors.push('TERRITORY_STATE_TRANSITION_FACETS_INVALID');
    }
    if (raw.fromRevision !== expectedRevision || raw.toRevision !== expectedRevision + 1) {
      errors.push('TERRITORY_STATE_TRANSITION_REVISION_SEQUENCE_INVALID');
    }
    if (typeof raw.toRevision === 'number' && Number.isSafeInteger(raw.toRevision) && raw.toRevision > 0) expectedRevision = raw.toRevision;
    if (!isValidCharacterId(raw.actorCharacterId)) errors.push('TERRITORY_STATE_TRANSITION_ACTOR_INVALID');
    if (!isWorldHour(raw.occurredAtWorldHours) || raw.occurredAtWorldHours < previousTime || !isStableId(raw.sourceEventId)) {
      errors.push('TERRITORY_STATE_TRANSITION_TIME_OR_SOURCE_INVALID');
    }
    if (isWorldHour(raw.occurredAtWorldHours)) previousTime = raw.occurredAtWorldHours;
    if (isStableId(raw.sourceEventId)) {
      if (eventIds.has(raw.sourceEventId)) errors.push('TERRITORY_STATE_TRANSITION_EVENT_DUPLICATE');
      eventIds.add(raw.sourceEventId);
    }
  }
  if (value.length > 0 && expectedRevision !== state.revision) {
    errors.push('TERRITORY_STATE_REVISION_DOES_NOT_MATCH_TRANSITION_HISTORY');
  }
  if (value.length > 0 && previousTime !== state.updatedAtWorldHours) {
    errors.push('TERRITORY_STATE_UPDATED_TIME_DOES_NOT_MATCH_LAST_TRANSITION');
  }
}

export function validateTerritoryState(
  value: unknown,
  context: TerritoryStateValidationContext,
): TerritoryStateValidation {
  const errors: string[] = [];
  if (!isRecord(value) || Object.keys(value).some(key => ![
    'schemaVersion', 'rulesetId', 'territoryId', 'territoryKind', 'revision',
    'legalOwnerFactionId', 'controllerFactionId', 'sovereignFactionId', 'occupation',
    'claims', 'taxPolicy', 'localGovernor', 'factionReach', 'administrativeCapacityPoints',
    'supplyReach', 'governanceCost', 'updatedAtWorldHours', 'updatedByCharacterId',
    'sourceEventId', 'transitions',
  ].includes(key))) {
    return { ok: false, errors: ['TERRITORY_STATE_OBJECT_INVALID'] };
  }
  const state = value as unknown as TerritoryStateV1;
  if (state.schemaVersion !== 1 || state.rulesetId !== TERRITORY_STATE_RULESET_V1.id) {
    errors.push('TERRITORY_STATE_SCHEMA_OR_RULESET_INVALID');
  }
  if (state.territoryId !== context.territoryId || !isStableId(state.territoryId)
    || state.territoryKind !== context.territoryKind) {
    errors.push('TERRITORY_STATE_TARGET_ID_OR_KIND_MISMATCH');
  }
  if (!Number.isSafeInteger(state.revision) || state.revision < 1) errors.push('TERRITORY_STATE_REVISION_INVALID');
  checkFactionReference(errors, state.legalOwnerFactionId, 'LEGAL_OWNER_FACTION', context.factionIds);
  checkFactionReference(errors, state.controllerFactionId, 'CONTROLLER_FACTION', context.factionIds);
  checkFactionReference(errors, state.sovereignFactionId, 'SOVEREIGN_FACTION', context.factionIds);
  validateOccupation(state.occupation, errors, context.factionIds);
  validateClaims(state.claims, errors, context.factionIds);
  validateTaxPolicy(state.taxPolicy, errors, context.factionIds);
  validateGovernor(state.localGovernor, errors, context.factionIds, context.characterIds);
  validateFactionReach(state.factionReach, errors, context.factionIds);
  if (!isNonNegativeSafeInteger(state.administrativeCapacityPoints,
    TERRITORY_STATE_RULESET_V1.maximumAdministrativeCapacityPoints)) {
    errors.push('TERRITORY_STATE_ADMINISTRATIVE_CAPACITY_INVALID');
  }
  validateSupplyReach(state.supplyReach, errors);
  validateGovernanceCost(state.governanceCost, errors);
  if (!isWorldHour(state.updatedAtWorldHours)
    || !isValidCharacterId(state.updatedByCharacterId)
    || !isStableId(state.sourceEventId)) {
    errors.push('TERRITORY_STATE_UPDATE_PROVENANCE_INVALID');
  }
  validateTransitions(state.transitions, state, errors);
  return { ok: errors.length === 0, errors: [...new Set(errors)] };
}

export function createInitialTerritoryState(input: {
  territoryId: string;
  territoryKind: TerritoryKind;
  actorCharacterId: CharacterId;
  occurredAtWorldHours: number;
  sourceEventId: string;
}): TerritoryStateV1 {
  if (!isStableId(input.territoryId) || !isValidCharacterId(input.actorCharacterId)
    || !isWorldHour(input.occurredAtWorldHours) || !isStableId(input.sourceEventId)) {
    throw new Error('TERRITORY_STATE_INITIALIZATION_INPUT_INVALID');
  }
  const transition: TerritoryTransitionRecordV1 = {
    transitionId: input.sourceEventId,
    transitionType: 'initialized',
    changedFacets: ['initialized'],
    fromRevision: 0,
    toRevision: 1,
    actorCharacterId: input.actorCharacterId,
    occurredAtWorldHours: input.occurredAtWorldHours,
    sourceEventId: input.sourceEventId,
  };
  return {
    schemaVersion: 1,
    rulesetId: TERRITORY_STATE_RULESET_V1.id,
    territoryId: input.territoryId,
    territoryKind: input.territoryKind,
    revision: 1,
    occupation: { status: 'none' },
    claims: [],
    factionReach: [],
    administrativeCapacityPoints: 0,
    supplyReach: { status: 'unassessed' },
    governanceCost: {
      estimatedDailyMaintenanceCost: 0,
      estimateModelVersion: 1,
      estimatedAtWorldHours: input.occurredAtWorldHours,
      sourceEventId: input.sourceEventId,
    },
    updatedAtWorldHours: input.occurredAtWorldHours,
    updatedByCharacterId: input.actorCharacterId,
    sourceEventId: input.sourceEventId,
    transitions: [transition],
  };
}

function facetForPatchKey(key: keyof TerritoryStatePatchV1): TerritoryStateFacet {
  switch (key) {
    case 'legalOwnerFactionId': return 'legal-owner';
    case 'controllerFactionId': return 'controller';
    case 'sovereignFactionId': return 'sovereignty';
    case 'occupation': return 'occupation';
    case 'claims': return 'claims';
    case 'taxPolicy': return 'tax-policy';
    case 'localGovernor': return 'local-governor';
    case 'factionReach': return 'faction-reach';
    case 'administrativeCapacityPoints': return 'administrative-capacity';
    case 'supplyReach': return 'supply-reach';
    case 'governanceCost': return 'governance-cost';
  }
}

export function applyTerritoryStatePatch(input: {
  current: TerritoryStateV1;
  patch: TerritoryStatePatchV1;
  transitionType: Exclude<TerritoryTransitionType, 'initialized'>;
  actorCharacterId: CharacterId;
  occurredAtWorldHours: number;
  sourceEventId: string;
  factionIds: ReadonlySet<string>;
  characterIds?: ReadonlySet<string>;
}): TerritoryStateV1 {
  const currentValidation = validateTerritoryState(input.current, {
    territoryId: input.current.territoryId,
    territoryKind: input.current.territoryKind,
    factionIds: input.factionIds,
    characterIds: input.characterIds,
  });
  if (!currentValidation.ok) throw new Error(`TERRITORY_STATE_CURRENT_INVALID:${currentValidation.errors.join(';')}`);
  if (!isValidCharacterId(input.actorCharacterId) || !isWorldHour(input.occurredAtWorldHours)
    || !isStableId(input.sourceEventId) || input.occurredAtWorldHours < input.current.updatedAtWorldHours) {
    throw new Error('TERRITORY_STATE_PATCH_PROVENANCE_INVALID');
  }
  const patchKeys = (Object.keys(input.patch) as Array<keyof TerritoryStatePatchV1>)
    .filter(key => JSON.stringify(input.current[key] ?? null) !== JSON.stringify(input.patch[key] ?? null));
  if (!patchKeys.length || patchKeys.some(key => ![
    'legalOwnerFactionId', 'controllerFactionId', 'sovereignFactionId', 'occupation',
    'claims', 'taxPolicy', 'localGovernor', 'factionReach', 'administrativeCapacityPoints',
    'supplyReach', 'governanceCost',
  ].includes(key))) {
    throw new Error('TERRITORY_STATE_PATCH_FIELDS_INVALID');
  }
  const changedFacets = [...new Set(patchKeys.map(facetForPatchKey))];
  const nextRevision = input.current.revision + 1;
  const transition: TerritoryTransitionRecordV1 = {
    transitionId: input.sourceEventId,
    transitionType: input.transitionType,
    changedFacets,
    fromRevision: input.current.revision,
    toRevision: nextRevision,
    actorCharacterId: input.actorCharacterId,
    occurredAtWorldHours: input.occurredAtWorldHours,
    sourceEventId: input.sourceEventId,
  };
  const next: TerritoryStateV1 = {
    ...input.current,
    ...input.patch,
    revision: nextRevision,
    updatedAtWorldHours: input.occurredAtWorldHours,
    updatedByCharacterId: input.actorCharacterId,
    sourceEventId: input.sourceEventId,
    transitions: [...input.current.transitions, transition],
  };
  if (next.transitions.length > TERRITORY_STATE_RULESET_V1.maximumTransitions) {
    throw new Error('TERRITORY_STATE_TRANSITION_LIMIT_EXCEEDED');
  }
  const validation = validateTerritoryState(next, {
    territoryId: next.territoryId,
    territoryKind: next.territoryKind,
    factionIds: input.factionIds,
    characterIds: input.characterIds,
  });
  if (!validation.ok) throw new Error(`TERRITORY_STATE_PATCH_INVALID:${validation.errors.join(';')}`);
  return next;
}

export interface TerritoryStateWorldValidation extends TerritoryStateValidation {
  countryCount: number;
  cityCount: number;
  territoryStateCount: number;
}

export function validateTerritoryStateWorldGraph(input: {
  worldCountries: readonly Country[];
  characterIds?: ReadonlySet<string>;
}): TerritoryStateWorldValidation {
  let countries: Country[];
  try {
    countries = normalizeWorldGraphIds([...input.worldCountries]);
  } catch {
    return {
      ok: false, errors: ['TERRITORY_STATE_WORLD_GRAPH_INVALID'],
      countryCount: 0, cityCount: 0, territoryStateCount: 0,
    };
  }
  let factionIds: Set<string>;
  try {
    const allFactions = allWorldFactions(countries);
    factionIds = new Set(allFactions.map(row => row.id));
    if (factionIds.size !== allFactions.length) {
      return {
        ok: false, errors: ['TERRITORY_STATE_FACTION_ID_AMBIGUOUS'],
        countryCount: countries.length,
        cityCount: countries.reduce((sum, row) => sum + (row.cities || []).length, 0),
        territoryStateCount: 0,
      };
    }
  } catch {
    return {
      ok: false, errors: ['TERRITORY_STATE_FACTION_GRAPH_INVALID'],
      countryCount: countries.length, cityCount: 0, territoryStateCount: 0,
    };
  }
  const errors: string[] = [];
  let cityCount = 0;
  let territoryStateCount = 0;
  for (const country of countries) {
    if (country.territorialState !== undefined) {
      territoryStateCount += 1;
      errors.push(...validateTerritoryState(country.territorialState, {
        territoryId: country.id,
        territoryKind: 'country',
        factionIds,
        characterIds: input.characterIds,
      }).errors);
    }
    for (const city of country.cities || []) {
      cityCount += 1;
      if (city.territorialState !== undefined) {
        territoryStateCount += 1;
        errors.push(...validateTerritoryState(city.territorialState, {
          territoryId: city.id,
          territoryKind: 'city',
          factionIds,
          characterIds: input.characterIds,
        }).errors);
      }
    }
  }
  const uniqueErrors = [...new Set(errors)];
  return {
    ok: uniqueErrors.length === 0,
    errors: uniqueErrors,
    countryCount: countries.length,
    cityCount,
    territoryStateCount,
  };
}

export function getTerritoryStateSnapshot(input: {
  worldCountries: readonly Country[];
  territoryId: string;
  territoryKind: TerritoryKind;
}): TerritoryStateV1 | undefined {
  let targetCount = 0;
  const matches: TerritoryStateV1[] = [];
  for (const country of input.worldCountries) {
    if (input.territoryKind === 'country' && country.id === input.territoryId) {
      targetCount += 1;
      if (country.territorialState) matches.push(country.territorialState);
    }
    if (input.territoryKind === 'city') {
      for (const city of country.cities || []) {
        if (city.id === input.territoryId) {
          targetCount += 1;
          if (city.territorialState) matches.push(city.territorialState);
        }
      }
    }
  }
  if (targetCount > 1 || matches.length > 1) throw new Error('TERRITORY_STATE_TARGET_AMBIGUOUS');
  return matches.length ? structuredClone(matches[0]) : undefined;
}
