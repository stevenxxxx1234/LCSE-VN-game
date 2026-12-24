import type { Character, Country, Faction } from '../types';
import { isValidCharacterId } from '../domain/characterIdentity';
import { assertWorldTextAllowed } from '../domain/worldContentPolicy';
import { assertTerritorialAuthorityController } from '../domain/territorialAuthorityRules';
import { useWorldStore } from '../stores/useWorldStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { allWorldFactions } from '../domain/worldTerritory';
import {
  createInitialTerritoryPopulationState,
  applyTerritoryPopulationPatch,
  getTerritoryPopulationSnapshot,
  validateTerritoryPopulationWorldGraph,
  type TerritoryPopulationPatchV1,
  type TerritoryPopulationStateV1,
  type PopulationTerritoryKind,
} from '../domain/territoryPopulationRules';
import '../domain/v442ModelExtensions';

type PopulationCommand =
  | 'territory.population.initialize'
  | 'territory.population.census-adjust'
  | 'territory.population.profile-update';
const ID = /^[a-zA-Z0-9:._-]{3,180}$/;
const REQUEST = /^[a-zA-Z0-9:._-]{3,96}$/;

function readCountries(): Country[] {
  return useWorldStore.getState().countries || [];
}
function requireRequest(value: unknown): string {
  if (typeof value !== 'string' || !REQUEST.test(value)) throw new Error('TERRITORY_POPULATION_REQUEST_ID_INVALID');
  return value;
}
function attemptEventId(action: string, requestId: string): string {
  const cryptoApi = globalThis.crypto;
  const attempt = cryptoApi && typeof cryptoApi.randomUUID === 'function'
    ? cryptoApi.randomUUID()
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  return `evt:territory-population:${action}:${requestId}:${attempt}`;
}
function findTerritory(countries: readonly Country[], territoryId: string, kind: PopulationTerritoryKind): Country {
  const matches = countries.filter(country => kind === 'country'
    ? country.id === territoryId
    : (country.cities || []).some(city => city.id === territoryId));
  if (matches.length !== 1) throw new Error(matches.length
    ? 'TERRITORY_POPULATION_TARGET_AMBIGUOUS' : 'TERRITORY_POPULATION_TARGET_NOT_FOUND');
  return matches[0];
}
function findFaction(countries: readonly Country[], factionId: string): Faction {
  const matches = allWorldFactions(countries).filter(row => row.id === factionId);
  if (matches.length !== 1) throw new Error(matches.length
    ? 'TERRITORY_POPULATION_FACTION_AMBIGUOUS' : 'TERRITORY_POPULATION_FACTION_NOT_FOUND');
  return matches[0];
}
function findCountryCharterGovernment(countries: readonly Country[], country: Country): Faction {
  const charter = country.territorialGovernance;
  if (!charter) throw new Error('TERRITORY_POPULATION_COUNTRY_CHARTER_REQUIRED');
  const local = (country.factions || []).filter(row => row.id === charter.governingFactionId);
  const global = allWorldFactions(countries).filter(row => row.id === charter.governingFactionId);
  if (local.length !== 1 || global.length !== 1 || local[0].organizationType !== 'government') {
    throw new Error('TERRITORY_POPULATION_COUNTRY_CHARTER_GOVERNMENT_INVALID');
  }
  return local[0];
}
function findActor(characterId: string): Character {
  if (!isValidCharacterId(characterId)) throw new Error('TERRITORY_POPULATION_ACTOR_ID_INVALID');
  const matches = useCharacterStore.getState().getAllCharacters()
    .filter(row => row.characterId === characterId);
  if (matches.length !== 1) throw new Error(matches.length
    ? 'TERRITORY_POPULATION_ACTOR_AMBIGUOUS' : 'TERRITORY_POPULATION_ACTOR_NOT_FOUND');
  if ((matches[0] as Character & { lifeStatus?: string }).lifeStatus === 'deceased') {
    throw new Error('TERRITORY_POPULATION_DECEASED_ACTOR');
  }
  return matches[0];
}
function getLegacyPopulation(countries: readonly Country[], territoryId: string, kind: PopulationTerritoryKind): number | undefined {
  const country = findTerritory(countries, territoryId, kind);
  if (kind === 'country') return undefined; // Country has no legacy population scalar; its census total must be explicit.
  const cities = (country.cities || []).filter(row => row.id === territoryId);
  if (cities.length !== 1) throw new Error('TERRITORY_POPULATION_CITY_TARGET_AMBIGUOUS');
  return typeof cities[0].population === 'number' ? cities[0].population : undefined;
}
function updatePopulationWorld(
  countries: Country[],
  territoryId: string,
  kind: PopulationTerritoryKind,
  state: TerritoryPopulationStateV1,
): Country[] {
  let matches = 0;
  const next = countries.map(country => {
    if (kind === 'country' && country.id === territoryId) {
      matches += 1;
      return {
        ...country,
        territoryPopulation: state,
      };
    }
    if (kind === 'city') {
      let localMatches = 0;
      const cities = (country.cities || []).map(city => {
        if (city.id !== territoryId) return city;
        localMatches += 1;
        matches += 1;
        return {
          ...city,
          population: state.totalPopulationCount,
          territoryPopulation: state,
        };
      });
      return localMatches ? { ...country, cities } : country;
    }
    return country;
  });
  if (matches !== 1) throw new Error(matches
    ? 'TERRITORY_POPULATION_WRITE_TARGET_AMBIGUOUS' : 'TERRITORY_POPULATION_WRITE_TARGET_NOT_FOUND');
  return next;
}
async function validateWriteReadback(
  countries: Country[],
  territoryId: string,
  kind: PopulationTerritoryKind,
  state: TerritoryPopulationStateV1,
): Promise<TerritoryPopulationStateV1> {
  const nextCountries = updatePopulationWorld(countries, territoryId, kind, state);
  const validation = validateTerritoryPopulationWorldGraph(nextCountries);
  if (!validation.ok) throw new Error(`TERRITORY_POPULATION_WORLD_VALIDATION_FAILED:${validation.errors.join(';')}`);
  await useWorldStore.getState()._internal_setCountries(nextCountries);
  const committed = getTerritoryPopulationSnapshot({
    worldCountries: readCountries(),
    territoryId,
    territoryKind: kind,
  });
  if (!committed || JSON.stringify(committed) !== JSON.stringify(state)) {
    throw new Error('TERRITORY_POPULATION_COMMIT_READBACK_MISMATCH');
  }
  const committedCount = getLegacyPopulation(readCountries(), territoryId, kind);
  if (committedCount !== undefined && committedCount !== state.totalPopulationCount) {
    throw new Error('TERRITORY_POPULATION_LEGACY_COUNT_READBACK_MISMATCH');
  }
  return committed;
}
function executePopulationCommand<T>(input: {
  commandType: PopulationCommand;
  action: string;
  territoryId: string;
  territoryKind: PopulationTerritoryKind;
  actorCharacterId: string;
  requestId: string;
  parameters: Record<string, unknown>;
  expectedWorldVersion?: number;
  mutate: (eventId: string) => Promise<T>;
}): Promise<T> {
  const requestId = requireRequest(input.requestId);
  if (!ID.test(input.territoryId) || !['country', 'city'].includes(input.territoryKind)
    || !isValidCharacterId(input.actorCharacterId)) {
    throw new Error('TERRITORY_POPULATION_COMMAND_INPUT_INVALID');
  }
  const eventId = attemptEventId(input.action, requestId);
  return executeAuthoritativeMutation<T>({
    mode: 'story',
    commandType: input.commandType,
    actorId: input.actorCharacterId,
    targetId: null,
    expectedWorldVersion: input.expectedWorldVersion ?? (useGameStore.getState().worldVersion || 0),
    origin: `territory-population:${input.action}`,
    parameters: { ...input.parameters, requestId },
    commandId: `cmd:territory-population:${input.action}:${requestId}`,
    eventId,
    mutate: () => input.mutate(eventId),
  });
}

/**
 * Creates an aggregate census snapshot from the current legacy population scalar
 * (or an explicit census count when that scalar is absent). Unknown demographics
 * remain unknown. The operation never creates individual Characters.
 */
export async function initializeTerritoryPopulation(input: {
  territoryId: string;
  territoryKind: PopulationTerritoryKind;
  actorCharacterId: string;
  requestId: string;
  totalPopulationCount?: number;
  expectedWorldVersion?: number;
}): Promise<TerritoryPopulationStateV1> {
  return executePopulationCommand({
    commandType: 'territory.population.initialize',
    action: 'initialize',
    territoryId: input.territoryId,
    territoryKind: input.territoryKind,
    actorCharacterId: input.actorCharacterId,
    requestId: input.requestId,
    expectedWorldVersion: input.expectedWorldVersion,
    parameters: { totalPopulationCount: input.totalPopulationCount ?? null },
    mutate: async eventId => {
      const countries = readCountries();
      const country = findTerritory(countries, input.territoryId, input.territoryKind);
      const government = findCountryCharterGovernment(countries, country);
      assertTerritorialAuthorityController(government, input.actorCharacterId);
      findActor(input.actorCharacterId);
      if (getTerritoryPopulationSnapshot({
        worldCountries: countries,
        territoryId: input.territoryId,
        territoryKind: input.territoryKind,
      })) throw new Error('TERRITORY_POPULATION_ALREADY_INITIALIZED');
      const currentScalar = getLegacyPopulation(countries, input.territoryId, input.territoryKind);
      const explicit = input.totalPopulationCount;
      if (explicit !== undefined && (!Number.isSafeInteger(explicit) || explicit < 0)) {
        throw new Error('TERRITORY_POPULATION_EXPLICIT_COUNT_INVALID');
      }
      if (currentScalar !== undefined && explicit !== undefined && currentScalar !== explicit) {
        throw new Error('TERRITORY_POPULATION_COUNT_MUST_MATCH_EXISTING_WORLD_PROJECTION');
      }
      const count = currentScalar ?? explicit;
      if (count === undefined) throw new Error('TERRITORY_POPULATION_INITIAL_COUNT_REQUIRED');
      const state = createInitialTerritoryPopulationState({
        territoryId: input.territoryId,
        territoryKind: input.territoryKind,
        totalPopulationCount: count,
        actorCharacterId: input.actorCharacterId,
        occurredAtWorldHours: useGameStore.getState().gameTimeInHours,
        sourceEventId: eventId,
      });
      return validateWriteReadback(countries, input.territoryId, input.territoryKind, state);
    },
  });
}

interface TerritoryPopulationUpdateBaseInput {
  territoryId: string;
  territoryKind: PopulationTerritoryKind;
  actorCharacterId: string;
  requestId: string;
  reason: string;
  expectedWorldVersion?: number;
}
export interface TerritoryPopulationCensusInput extends TerritoryPopulationUpdateBaseInput {
  /** A census adjustment must provide a complete, internally reconciled replacement including totalPopulationCount. */
  patch: TerritoryPopulationPatchV1;
}
export interface TerritoryPopulationProfileUpdateInput extends TerritoryPopulationUpdateBaseInput {
  /** A profile update may not alter the population total; count is inherited from the committed state. */
  patch: Partial<Omit<TerritoryPopulationPatchV1, 'totalPopulationCount'>>;
}

type TerritoryPopulationInternalUpdateInput = TerritoryPopulationUpdateBaseInput & {
  patch: Partial<TerritoryPopulationPatchV1>;
  transitionType: 'census-adjustment' | 'profile-update';
};

async function updateTerritoryPopulation(input: TerritoryPopulationInternalUpdateInput): Promise<TerritoryPopulationStateV1> {
  if (typeof input.reason !== 'string' || !input.reason.trim() || input.reason.length > 300) {
    throw new Error('TERRITORY_POPULATION_CHANGE_REASON_INVALID');
  }
  try { assertWorldTextAllowed(input.reason, '区域人口普查/画像调整说明'); }
  catch { throw new Error('TERRITORY_POPULATION_CHANGE_REASON_FORBIDDEN'); }
  const commandType: PopulationCommand = input.transitionType === 'census-adjustment'
    ? 'territory.population.census-adjust' : 'territory.population.profile-update';
  return executePopulationCommand({
    commandType,
    action: input.transitionType,
    territoryId: input.territoryId,
    territoryKind: input.territoryKind,
    actorCharacterId: input.actorCharacterId,
    requestId: input.requestId,
    expectedWorldVersion: input.expectedWorldVersion,
    parameters: {
      reason: input.reason,
      totalPopulationCount: input.transitionType === 'census-adjustment'
        ? input.patch.totalPopulationCount ?? null : null,
    },
    mutate: async eventId => {
      const countries = readCountries();
      const country = findTerritory(countries, input.territoryId, input.territoryKind);
      const government = findCountryCharterGovernment(countries, country);
      assertTerritorialAuthorityController(government, input.actorCharacterId);
      findActor(input.actorCharacterId);
      const current = getTerritoryPopulationSnapshot({
        worldCountries: countries,
        territoryId: input.territoryId,
        territoryKind: input.territoryKind,
      });
      if (!current) throw new Error('TERRITORY_POPULATION_NOT_INITIALIZED');
      const legacyCount = getLegacyPopulation(countries, input.territoryId, input.territoryKind);
      if (legacyCount !== undefined && current.totalPopulationCount !== legacyCount) {
        throw new Error('TERRITORY_POPULATION_LEGACY_COUNT_CONFLICT');
      }
      const effectivePatch: TerritoryPopulationPatchV1 = input.transitionType === 'census-adjustment'
        ? input.patch as TerritoryPopulationPatchV1
        : {
          ...input.patch,
          totalPopulationCount: current.totalPopulationCount,
        } as TerritoryPopulationPatchV1;
      if (input.transitionType === 'census-adjustment'
        && !Number.isSafeInteger(effectivePatch.totalPopulationCount)) {
        throw new Error('TERRITORY_POPULATION_CENSUS_TOTAL_REQUIRED');
      }
      const next = applyTerritoryPopulationPatch({
        current,
        patch: effectivePatch,
        transitionType: input.transitionType,
        actorCharacterId: input.actorCharacterId,
        occurredAtWorldHours: useGameStore.getState().gameTimeInHours,
        sourceEventId: eventId,
      });
      return validateWriteReadback(countries, input.territoryId, input.territoryKind, next);
    },
  });
}

export function recordTerritoryPopulationCensus(input: TerritoryPopulationCensusInput) {
  return updateTerritoryPopulation({ ...input, transitionType: 'census-adjustment' });
}
export function updateTerritoryPopulationProfiles(input: TerritoryPopulationProfileUpdateInput) {
  return updateTerritoryPopulation({ ...input, transitionType: 'profile-update' });
}
