import type { Character, Country, Faction } from '../types';
import { isValidCharacterId } from '../domain/characterIdentity';
import { assertTerritorialAuthorityController } from '../domain/territorialAuthorityRules';
import { useWorldStore } from '../stores/useWorldStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { allWorldFactions } from '../domain/worldTerritory';
import {
  applyTerritoryStatePatch,
  createInitialTerritoryState,
  getTerritoryStateSnapshot,
  validateTerritoryStateWorldGraph,
  type TerritoryClaimRecordV1,
  type TerritoryKind,
  type TerritoryStateV1,
} from '../domain/territoryStateRules';
import '../domain/v438ModelExtensions';

const STABLE_ID = /^[a-zA-Z0-9:._-]{3,180}$/;
const REQUEST_ID = /^[a-zA-Z0-9:._-]{3,96}$/;

type TerritoryStateCommandType =
  | 'territory.state.initialize'
  | 'territory.claim.submit'
  | 'territory.claim.review'
  | 'territory.claim.withdraw';

function requireRequestId(value: unknown): string {
  if (typeof value !== 'string' || !REQUEST_ID.test(value)) {
    throw new Error('TERRITORY_STATE_REQUEST_ID_INVALID');
  }
  return value;
}

function stableTerritoryClaimSuffix(territoryId: string, requestId: string): string {
  const source = `${territoryId}|${requestId}`;
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < source.length; index += 1) {
    first = Math.imul(first ^ source.charCodeAt(index), 0x01000193);
    second = Math.imul(second ^ source.charCodeAt(index), 0x85ebca6b);
  }
  return `${(first >>> 0).toString(16).padStart(8, '0')}${(second >>> 0).toString(16).padStart(8, '0')}`;
}

function makeAttemptEventId(action: string, requestId: string): string {
  const cryptoApi = globalThis.crypto;
  const attempt = cryptoApi && typeof cryptoApi.randomUUID === 'function'
    ? cryptoApi.randomUUID()
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  return `evt:territory-state:${action}:${requestId}:${attempt}`;
}

function readCountries(): Country[] {
  return useWorldStore.getState().countries || [];
}

function findTerritoryCountry(countries: readonly Country[], territoryId: string, kind: TerritoryKind): Country {
  const matches = countries.filter(country => kind === 'country'
    ? country.id === territoryId
    : (country.cities || []).some(city => city.id === territoryId));
  if (matches.length !== 1) {
    throw new Error(matches.length ? 'TERRITORY_STATE_TARGET_AMBIGUOUS' : 'TERRITORY_STATE_TARGET_NOT_FOUND');
  }
  return matches[0];
}

function findTerritoryState(countries: readonly Country[], territoryId: string, kind: TerritoryKind): TerritoryStateV1 {
  const matches: TerritoryStateV1[] = [];
  for (const country of countries) {
    if (kind === 'country' && country.id === territoryId && country.territorialState) {
      matches.push(country.territorialState);
    }
    if (kind === 'city') {
      for (const city of country.cities || []) {
        if (city.id === territoryId && city.territorialState) matches.push(city.territorialState);
      }
    }
  }
  if (matches.length !== 1) {
    throw new Error(matches.length ? 'TERRITORY_STATE_DUPLICATE_STATE' : 'TERRITORY_STATE_NOT_INITIALIZED');
  }
  return matches[0];
}

function findFaction(countries: readonly Country[], factionId: string): Faction {
  const matches = allWorldFactions(countries).filter(row => row.id === factionId);
  if (matches.length !== 1) {
    throw new Error(matches.length ? 'TERRITORY_STATE_FACTION_AMBIGUOUS' : 'TERRITORY_STATE_FACTION_NOT_FOUND');
  }
  return matches[0];
}

function findActor(characterId: string): Character {
  if (!isValidCharacterId(characterId)) throw new Error('TERRITORY_STATE_ACTOR_ID_INVALID');
  const matches = useCharacterStore.getState().getAllCharacters()
    .filter(row => row.characterId === characterId);
  if (matches.length !== 1) {
    throw new Error(matches.length ? 'TERRITORY_STATE_ACTOR_AMBIGUOUS' : 'TERRITORY_STATE_ACTOR_NOT_FOUND');
  }
  if ((matches[0] as Character & { lifeStatus?: string }).lifeStatus === 'deceased') {
    throw new Error('TERRITORY_STATE_DECEASED_ACTOR');
  }
  return matches[0];
}

function findCountryCharterGovernment(countries: readonly Country[], country: Country): Faction {
  const charter = country.territorialGovernance;
  if (!charter) throw new Error('TERRITORY_STATE_COUNTRY_GOVERNANCE_CHARTER_REQUIRED');
  const matches = (country.factions || []).filter(row => row.id === charter.governingFactionId);
  if (matches.length !== 1 || matches[0].organizationType !== 'government') {
    throw new Error('TERRITORY_STATE_COUNTRY_CHARTER_GOVERNMENT_INVALID');
  }
  // Verify the charter faction remains unique in the complete WorldStore graph.
  const global = allWorldFactions(countries).filter(row => row.id === charter.governingFactionId);
  if (global.length !== 1) throw new Error('TERRITORY_STATE_COUNTRY_GOVERNMENT_NOT_UNIQUE_WORLDWIDE');
  return matches[0];
}

function updateTerritoryState(
  countries: Country[],
  territoryId: string,
  kind: TerritoryKind,
  nextState: TerritoryStateV1,
): Country[] {
  let matches = 0;
  const nextCountries = countries.map(country => {
    if (kind === 'country' && country.id === territoryId) {
      matches += 1;
      return { ...country, territorialState: nextState };
    }
    if (kind === 'city') {
      let cityMatches = 0;
      const cities = (country.cities || []).map(city => {
        if (city.id !== territoryId) return city;
        cityMatches += 1;
        matches += 1;
        return { ...city, territorialState: nextState };
      });
      return cityMatches ? { ...country, cities } : country;
    }
    return country;
  });
  if (matches !== 1) throw new Error(matches ? 'TERRITORY_STATE_WRITE_TARGET_AMBIGUOUS' : 'TERRITORY_STATE_WRITE_TARGET_NOT_FOUND');
  return nextCountries;
}

function validateAndCommitState(
  countries: Country[],
  territoryId: string,
  kind: TerritoryKind,
  nextState: TerritoryStateV1,
): Promise<TerritoryStateV1> {
  const nextCountries = updateTerritoryState(countries, territoryId, kind, nextState);
  const characterIds = new Set(useCharacterStore.getState().getAllCharacters()
    .map(row => row.characterId)
    .filter((id): id is string => typeof id === 'string' && !!id));
  const validation = validateTerritoryStateWorldGraph({
    worldCountries: nextCountries,
    characterIds,
  });
  if (!validation.ok) {
    throw new Error(`TERRITORY_STATE_WORLD_VALIDATION_FAILED:${validation.errors.join(';')}`);
  }
  return useWorldStore.getState()._internal_setCountries(nextCountries).then(() => {
    const committed = getTerritoryStateSnapshot({
      worldCountries: readCountries(),
      territoryId,
      territoryKind: kind,
    });
    if (!committed || JSON.stringify(committed) !== JSON.stringify(nextState)) {
      throw new Error('TERRITORY_STATE_COMMIT_READBACK_MISMATCH');
    }
    return committed;
  });
}

async function executeTerritoryStateCommand<T>(input: {
  commandType: TerritoryStateCommandType;
  action: string;
  actorCharacterId: string;
  requestId: string;
  parameters: Record<string, unknown>;
  expectedWorldVersion?: number;
  mutate: (eventId: string) => Promise<T>;
}): Promise<T> {
  const requestId = requireRequestId(input.requestId);
  if (!isValidCharacterId(input.actorCharacterId)) throw new Error('TERRITORY_STATE_ACTOR_ID_INVALID');
  const eventId = makeAttemptEventId(input.action, requestId);
  return executeAuthoritativeMutation<T>({
    mode: 'story',
    commandType: input.commandType,
    actorId: input.actorCharacterId,
    targetId: null,
    expectedWorldVersion: input.expectedWorldVersion ?? (useGameStore.getState().worldVersion || 0),
    origin: `territory-state:${input.action}`,
    parameters: { ...input.parameters, requestId },
    commandId: `cmd:territory-state:${input.action}:${requestId}`,
    eventId,
    mutate: () => input.mutate(eventId),
  });
}

/**
 * Initializes one Country or City TerritoryState only after the current Country
 * charter government Controller explicitly requests it. It does not seed owner,
 * controller or sovereign from geography, membership, issuer policy or names.
 */
export async function initializeTerritoryState(input: {
  territoryId: string;
  territoryKind: TerritoryKind;
  actorCharacterId: string;
  requestId: string;
  expectedWorldVersion?: number;
}): Promise<TerritoryStateV1> {
  if (!input?.territoryId || !STABLE_ID.test(input.territoryId)
    || !['country', 'city'].includes(input.territoryKind)) {
    throw new Error('TERRITORY_STATE_INITIALIZATION_INPUT_INVALID');
  }
  const result = await executeTerritoryStateCommand({
    commandType: 'territory.state.initialize',
    action: 'initialize',
    actorCharacterId: input.actorCharacterId,
    requestId: input.requestId,
    expectedWorldVersion: input.expectedWorldVersion,
    parameters: { territoryId: input.territoryId, territoryKind: input.territoryKind },
    mutate: async eventId => {
      const countries = readCountries();
      const country = findTerritoryCountry(countries, input.territoryId, input.territoryKind);
      const government = findCountryCharterGovernment(countries, country);
      assertTerritorialAuthorityController(government, input.actorCharacterId);
      findActor(input.actorCharacterId);
      if (getTerritoryStateSnapshot({
        worldCountries: countries,
        territoryId: input.territoryId,
        territoryKind: input.territoryKind,
      })) {
        throw new Error('TERRITORY_STATE_ALREADY_INITIALIZED');
      }
      const state = createInitialTerritoryState({
        territoryId: input.territoryId,
        territoryKind: input.territoryKind,
        actorCharacterId: input.actorCharacterId,
        occurredAtWorldHours: useGameStore.getState().gameTimeInHours,
        sourceEventId: eventId,
      });
      return validateAndCommitState(countries, input.territoryId, input.territoryKind, state);
    },
  });
  return result as TerritoryStateV1;
}

/** A claimant must use its own Controller identity; no geography grants claim rights. */
export async function submitTerritoryClaim(input: {
  territoryId: string;
  territoryKind: TerritoryKind;
  claimantFactionId: string;
  actorCharacterId: string;
  requestId: string;
  reason?: string;
  expectedWorldVersion?: number;
}): Promise<TerritoryClaimRecordV1> {
  if (!input?.territoryId || !input.claimantFactionId
    || !['country', 'city'].includes(input.territoryKind)
    || (input.reason !== undefined && (typeof input.reason !== 'string' || input.reason.length > 300))) {
    throw new Error('TERRITORY_CLAIM_INPUT_INVALID');
  }
  const result = await executeTerritoryStateCommand({
    commandType: 'territory.claim.submit',
    action: 'claim-submit',
    actorCharacterId: input.actorCharacterId,
    requestId: input.requestId,
    expectedWorldVersion: input.expectedWorldVersion,
    parameters: {
      territoryId: input.territoryId,
      territoryKind: input.territoryKind,
      claimantFactionId: input.claimantFactionId,
      reason: input.reason || '',
    },
    mutate: async eventId => {
      const countries = readCountries();
      findTerritoryCountry(countries, input.territoryId, input.territoryKind);
      const claimant = findFaction(countries, input.claimantFactionId);
      assertTerritorialAuthorityController(claimant, input.actorCharacterId);
      findActor(input.actorCharacterId);
      const current = findTerritoryState(countries, input.territoryId, input.territoryKind);
      if ((current.claims || []).some(row => row.claimantFactionId === claimant.id
        && ['asserted', 'recognized', 'disputed'].includes(row.status))) {
        throw new Error('TERRITORY_CLAIM_ALREADY_ACTIVE_FOR_FACTION');
      }
      const now = useGameStore.getState().gameTimeInHours;
      const claim: TerritoryClaimRecordV1 = {
        claimId: `claim:${stableTerritoryClaimSuffix(input.territoryId, input.requestId)}`,
        claimantFactionId: claimant.id,
        status: 'asserted',
        claimedAtWorldHours: now,
        sourceEventId: eventId,
        ...(input.reason ? { reason: input.reason } : {}),
      };
      const next = applyTerritoryStatePatch({
        current,
        patch: { claims: [...current.claims, claim] },
        transitionType: 'claim',
        actorCharacterId: input.actorCharacterId,
        occurredAtWorldHours: now,
        sourceEventId: eventId,
        factionIds: new Set(allWorldFactions(countries).map(row => row.id)),
        characterIds: new Set(useCharacterStore.getState().getAllCharacters()
          .map(row => row.characterId)
          .filter((id): id is string => typeof id === 'string' && !!id)),
      });
      const committed = await validateAndCommitState(countries, input.territoryId, input.territoryKind, next);
      const matches = committed.claims.filter(row => row.claimId === claim.claimId);
      if (matches.length !== 1 || JSON.stringify(matches[0]) !== JSON.stringify(claim)) {
        throw new Error('TERRITORY_CLAIM_SUBMIT_READBACK_MISMATCH');
      }
      return matches[0];
    },
  });
  return result as TerritoryClaimRecordV1;
}

/**
 * Only the configured Sovereign faction Controller can adjudicate claims.
 * A Country governance charter, owner, occupier or current controller does not
 * silently substitute for the distinct sovereign identity.
 */
export async function reviewTerritoryClaim(input: {
  territoryId: string;
  territoryKind: TerritoryKind;
  claimId: string;
  decision: 'recognized' | 'disputed' | 'rejected';
  actorCharacterId: string;
  requestId: string;
  expectedWorldVersion?: number;
}): Promise<TerritoryClaimRecordV1> {
  if (!input?.territoryId || !input.claimId
    || !['country', 'city'].includes(input.territoryKind)
    || !['recognized', 'disputed', 'rejected'].includes(input.decision)) {
    throw new Error('TERRITORY_CLAIM_REVIEW_INPUT_INVALID');
  }
  const result = await executeTerritoryStateCommand({
    commandType: 'territory.claim.review',
    action: 'claim-review',
    actorCharacterId: input.actorCharacterId,
    requestId: input.requestId,
    expectedWorldVersion: input.expectedWorldVersion,
    parameters: {
      territoryId: input.territoryId,
      territoryKind: input.territoryKind,
      claimId: input.claimId,
      decision: input.decision,
    },
    mutate: async eventId => {
      const countries = readCountries();
      findTerritoryCountry(countries, input.territoryId, input.territoryKind);
      const current = findTerritoryState(countries, input.territoryId, input.territoryKind);
      if (!current.sovereignFactionId) throw new Error('TERRITORY_CLAIM_SOVEREIGN_NOT_CONFIGURED');
      const sovereign = findFaction(countries, current.sovereignFactionId);
      assertTerritorialAuthorityController(sovereign, input.actorCharacterId);
      findActor(input.actorCharacterId);
      const claims = current.claims.map(row => row.claimId === input.claimId
        ? {
          ...row,
          ...(row.status === 'asserted' ? {
            status: input.decision,
            reviewedByCharacterId: input.actorCharacterId,
            reviewedAtWorldHours: useGameStore.getState().gameTimeInHours,
            reviewSourceEventId: eventId,
          } : {}),
        }
        : row);
      const matching = claims.filter(row => row.claimId === input.claimId);
      if (matching.length !== 1) throw new Error('TERRITORY_CLAIM_NOT_FOUND');
      const prior = current.claims.find(row => row.claimId === input.claimId);
      if (!prior || prior.status !== 'asserted') throw new Error('TERRITORY_CLAIM_NOT_REVIEWABLE');
      const reviewed = matching[0];
      const next = applyTerritoryStatePatch({
        current,
        patch: { claims },
        transitionType: 'claim',
        actorCharacterId: input.actorCharacterId,
        occurredAtWorldHours: useGameStore.getState().gameTimeInHours,
        sourceEventId: eventId,
        factionIds: new Set(allWorldFactions(countries).map(row => row.id)),
        characterIds: new Set(useCharacterStore.getState().getAllCharacters()
          .map(row => row.characterId)
          .filter((id): id is string => typeof id === 'string' && !!id)),
      });
      const committed = await validateAndCommitState(countries, input.territoryId, input.territoryKind, next);
      const readback = committed.claims.filter(row => row.claimId === input.claimId);
      if (readback.length !== 1 || JSON.stringify(readback[0]) !== JSON.stringify(reviewed)) {
        throw new Error('TERRITORY_CLAIM_REVIEW_READBACK_MISMATCH');
      }
      return readback[0];
    },
  });
  return result as TerritoryClaimRecordV1;
}

/** Only the original claimant Controller can voluntarily withdraw an unresolved claim. */
export async function withdrawTerritoryClaim(input: {
  territoryId: string;
  territoryKind: TerritoryKind;
  claimId: string;
  actorCharacterId: string;
  requestId: string;
  expectedWorldVersion?: number;
}): Promise<TerritoryClaimRecordV1> {
  if (!input?.territoryId || !input.claimId || !['country', 'city'].includes(input.territoryKind)) {
    throw new Error('TERRITORY_CLAIM_WITHDRAW_INPUT_INVALID');
  }
  const result = await executeTerritoryStateCommand({
    commandType: 'territory.claim.withdraw',
    action: 'claim-withdraw',
    actorCharacterId: input.actorCharacterId,
    requestId: input.requestId,
    expectedWorldVersion: input.expectedWorldVersion,
    parameters: {
      territoryId: input.territoryId,
      territoryKind: input.territoryKind,
      claimId: input.claimId,
    },
    mutate: async eventId => {
      const countries = readCountries();
      findTerritoryCountry(countries, input.territoryId, input.territoryKind);
      const current = findTerritoryState(countries, input.territoryId, input.territoryKind);
      const matches = current.claims.filter(row => row.claimId === input.claimId);
      if (matches.length !== 1) throw new Error('TERRITORY_CLAIM_NOT_FOUND');
      const prior = matches[0];
      const claimant = findFaction(countries, prior.claimantFactionId);
      assertTerritorialAuthorityController(claimant, input.actorCharacterId);
      findActor(input.actorCharacterId);
      if (!['asserted', 'disputed'].includes(prior.status)) {
        throw new Error('TERRITORY_CLAIM_NOT_WITHDRAWABLE');
      }
      const now = useGameStore.getState().gameTimeInHours;
      const withdrawn = {
        ...prior,
        status: 'withdrawn' as const,
        reviewedByCharacterId: input.actorCharacterId,
        reviewedAtWorldHours: now,
        reviewSourceEventId: eventId,
      };
      const claims = current.claims.map(row => row.claimId === prior.claimId ? withdrawn : row);
      const next = applyTerritoryStatePatch({
        current,
        patch: { claims },
        transitionType: 'claim',
        actorCharacterId: input.actorCharacterId,
        occurredAtWorldHours: now,
        sourceEventId: eventId,
        factionIds: new Set(allWorldFactions(countries).map(row => row.id)),
        characterIds: new Set(useCharacterStore.getState().getAllCharacters()
          .map(row => row.characterId)
          .filter((id): id is string => typeof id === 'string' && !!id)),
      });
      const committed = await validateAndCommitState(countries, input.territoryId, input.territoryKind, next);
      const readback = committed.claims.filter(row => row.claimId === prior.claimId);
      if (readback.length !== 1 || JSON.stringify(readback[0]) !== JSON.stringify(withdrawn)) {
        throw new Error('TERRITORY_CLAIM_WITHDRAW_READBACK_MISMATCH');
      }
      return readback[0];
    },
  });
  return result as TerritoryClaimRecordV1;
}
