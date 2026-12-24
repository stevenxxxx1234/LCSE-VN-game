import type { Character, City, Country, Faction } from '../types';
import '../domain/v213ModelExtensions';
import '../domain/v423ModelExtensions';
import '../domain/v425ModelExtensions';
import '../domain/v437ModelExtensions';
import type { CountryTerritorialAuthorityPolicyV1, CityTerritorialAuthorityPolicyV1 } from '../domain/v425ModelExtensions';
import type { CountryTerritorialGovernanceCharterV1 } from '../domain/v437ModelExtensions';
import { isValidCharacterId } from '../domain/characterIdentity';
import { assertTerritorialAuthorityController, validateTerritorialAuthorityWorldGraph } from '../domain/territorialAuthorityRules';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useWorldStore } from '../stores/useWorldStore';
import { executeAuthoritativeMutation } from './authoritativeMutation';

const STABLE_ID = /^[a-zA-Z0-9:._-]{3,180}$/;
const REQUEST_ID = /^[a-zA-Z0-9:._-]{3,160}$/;

export interface CountryTerritorialAuthoritySelection {
  citizenshipIssuerEnabled: boolean;
  residencyIssuerEnabled: boolean;
  militaryRecruitmentEnabled: boolean;
  militaryFactionIds: string[];
}

function requireRequestId(value: unknown): string {
  if (typeof value !== 'string' || !REQUEST_ID.test(value)) {
    throw new Error('TERRITORIAL_GOVERNANCE_REQUEST_ID_INVALID');
  }
  return value;
}

function makeAttemptEventId(kind: string, requestId: string): string {
  const cryptoApi = globalThis.crypto;
  const attempt = cryptoApi && typeof cryptoApi.randomUUID === 'function'
    ? cryptoApi.randomUUID()
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  return `evt:territorial-governance:${kind}:${requestId}:${attempt}`;
}

function readCountries(): Country[] {
  return useWorldStore.getState().countries || [];
}

function findCountry(countries: readonly Country[], countryId: string): Country {
  if (typeof countryId !== 'string' || !STABLE_ID.test(countryId)) {
    throw new Error('TERRITORIAL_GOVERNANCE_COUNTRY_ID_INVALID');
  }
  const matches = countries.filter(row => row.id === countryId);
  if (matches.length !== 1) {
    throw new Error(matches.length ? 'TERRITORIAL_GOVERNANCE_COUNTRY_AMBIGUOUS' : 'TERRITORIAL_GOVERNANCE_COUNTRY_NOT_FOUND');
  }
  return matches[0];
}

function findRootGovernmentFaction(country: Country, factionId: string): Faction {
  if (typeof factionId !== 'string' || !STABLE_ID.test(factionId)) {
    throw new Error('TERRITORIAL_GOVERNANCE_GOVERNMENT_FACTION_ID_INVALID');
  }
  const matches = (country.factions || []).filter(row => row.id === factionId);
  if (matches.length !== 1) {
    throw new Error(matches.length
      ? 'TERRITORIAL_GOVERNANCE_GOVERNMENT_MUST_BE_UNIQUE_ROOT_FACTION'
      : 'TERRITORIAL_GOVERNANCE_GOVERNMENT_MUST_BE_ROOT_REGISTERED');
  }
  if (matches[0].organizationType !== 'government') {
    throw new Error('TERRITORIAL_GOVERNANCE_FACTION_MUST_HAVE_GOVERNMENT_TYPE');
  }
  return matches[0];
}

function findActor(characterId: string): Character {
  if (!isValidCharacterId(characterId)) throw new Error('TERRITORIAL_GOVERNANCE_ACTOR_CHARACTER_ID_INVALID');
  const matches = useCharacterStore.getState().getAllCharacters()
    .filter(row => row.characterId === characterId);
  if (matches.length !== 1) {
    throw new Error(matches.length ? 'TERRITORIAL_GOVERNANCE_ACTOR_CHARACTER_AMBIGUOUS' : 'TERRITORIAL_GOVERNANCE_ACTOR_CHARACTER_NOT_FOUND');
  }
  if ((matches[0] as Character & { lifeStatus?: string }).lifeStatus === 'deceased') {
    throw new Error('TERRITORIAL_GOVERNANCE_DECEASED_ACTOR');
  }
  return matches[0];
}

function assertExpectedWorldVersion(expected?: number): void {
  if (expected !== undefined && expected !== (useGameStore.getState().worldVersion || 0)) {
    throw new Error('TERRITORIAL_GOVERNANCE_WORLD_VERSION_CONFLICT');
  }
}

function updateCountry(
  countries: Country[],
  countryId: string,
  updater: (country: Country) => Country,
): Country[] {
  let matches = 0;
  const next = countries.map(country => {
    if (country.id !== countryId) return country;
    matches += 1;
    return updater(country);
  });
  if (matches !== 1) throw new Error('TERRITORIAL_GOVERNANCE_COUNTRY_NOT_UNIQUE_ON_WRITE');
  return next;
}

function updateCity(
  countries: Country[],
  countryId: string,
  cityId: string,
  updater: (city: City) => City,
): Country[] {
  let countryMatches = 0;
  let cityMatches = 0;
  const next = countries.map(country => {
    if (country.id !== countryId) return country;
    countryMatches += 1;
    return {
      ...country,
      cities: (country.cities || []).map(city => {
        if (city.id !== cityId) return city;
        cityMatches += 1;
        return updater(city);
      }),
    };
  });
  if (countryMatches !== 1) throw new Error('TERRITORIAL_GOVERNANCE_COUNTRY_NOT_UNIQUE_ON_WRITE');
  if (cityMatches !== 1) throw new Error(cityMatches ? 'TERRITORIAL_GOVERNANCE_CITY_AMBIGUOUS' : 'TERRITORIAL_GOVERNANCE_CITY_NOT_FOUND');
  return next;
}

function assertActiveAffiliationChangeSafe(input: {
  territoryId: string;
  territoryKind: 'country' | 'city';
  kind: 'resident' | 'citizen' | 'military';
  disable?: boolean;
  allowedMilitaryFactionIds?: string[];
}): void {
  if (!input.disable && input.allowedMilitaryFactionIds === undefined) return;
  const allowed = new Set(input.allowedMilitaryFactionIds || []);
  const active = useCharacterStore.getState().getAllCharacters().flatMap(character =>
    ((character as Character & { territorialAffiliations?: Array<{
      territoryId: string; territoryKind: string; kind: string; status: string; militaryFactionId?: string;
    }> }).territorialAffiliations || [])
      .filter(row => row.status === 'active'
        && row.territoryId === input.territoryId
        && row.territoryKind === input.territoryKind
        && row.kind === input.kind
        && (input.kind !== 'military' || input.allowedMilitaryFactionIds === undefined
          || allowed.has(row.militaryFactionId || '')))
      .map(row => ({ characterId: character.characterId, affiliation: row })));
  if (active.length) {
    throw new Error(`TERRITORIAL_GOVERNANCE_CANNOT_REMOVE_ACTIVE_AFFILIATION_AUTHORITY:${input.territoryId}:${input.kind}`);
  }
}

function validateWorld(countries: Country[]): void {
  const validation = validateTerritorialAuthorityWorldGraph(countries);
  if (!validation.ok) {
    throw new Error(`TERRITORIAL_GOVERNANCE_WORLD_GRAPH_INVALID:${validation.errors.join(';')}`);
  }
}

async function executeGovernanceCommand<T>(input: {
  commandType: 'territory.governance.charter.establish'
    | 'territory.governance.authority.configure'
    | 'territory.governance.city.delegate'
    | 'territory.governance.city.revoke';
  action: string;
  actorCharacterId: string;
  requestId: string;
  parameters: Record<string, unknown>;
  expectedWorldVersion?: number;
  prepare: (eventId: string) => Promise<T>;
}): Promise<T> {
  const requestId = requireRequestId(input.requestId);
  if (!isValidCharacterId(input.actorCharacterId)) throw new Error('TERRITORIAL_GOVERNANCE_ACTOR_CHARACTER_ID_INVALID');
  const eventId = makeAttemptEventId(input.action, requestId);
  let prepared = false;
  let result!: T;
  return executeAuthoritativeMutation<T>({
    mode: 'story',
    commandType: input.commandType,
    actorId: input.actorCharacterId,
    targetId: null,
    origin: `territorial-governance:${input.action}`,
    parameters: { ...input.parameters, requestId },
    commandId: `cmd:territorial-governance:${input.action}:${requestId}`,
    eventId,
    beforeExecute: async () => {
      assertExpectedWorldVersion(input.expectedWorldVersion);
      result = await input.prepare(eventId);
      prepared = true;
    },
    mutate: () => {
      if (!prepared) throw new Error('TERRITORIAL_GOVERNANCE_PREPARE_NOT_COMPLETED');
      return result;
    },
  });
}

/**
 * Establishes the single explicit Country-level governing charter.
 * The selected Faction must be root-registered, marked as government, and
 * controlled by the acting Character's stable Controller identity.
 * A legacy Country issuer may be chartered only when it already points to
 * the selected Faction; this command never silently transfers registry power.
 */
export async function establishCountryTerritorialGovernanceCharter(input: {
  countryId: string;
  governingFactionId: string;
  actorCharacterId: string;
  requestId: string;
  expectedWorldVersion?: number;
}): Promise<CountryTerritorialGovernanceCharterV1> {
  if (!input?.countryId || !input.governingFactionId) {
    throw new Error('TERRITORIAL_GOVERNANCE_CHARTER_INPUT_INVALID');
  }
  return executeGovernanceCommand({
    commandType: 'territory.governance.charter.establish',
    action: 'charter-establish',
    actorCharacterId: input.actorCharacterId,
    requestId: input.requestId,
    expectedWorldVersion: input.expectedWorldVersion,
    parameters: { countryId: input.countryId, governingFactionId: input.governingFactionId },
    prepare: async eventId => {
      const countries = readCountries();
      const country = findCountry(countries, input.countryId);
      const government = findRootGovernmentFaction(country, input.governingFactionId);
      assertTerritorialAuthorityController(government, input.actorCharacterId);
      const actor = findActor(input.actorCharacterId);
      // Authenticate the root Government Controller before revealing whether
      // a one-time charter already exists on this Country.
      if (country.territorialGovernance) throw new Error('TERRITORIAL_GOVERNANCE_CHARTER_ALREADY_EXISTS');
      const currentAuthority = country.territorialAuthority;
      const currentIssuers = [
        currentAuthority?.citizenshipIssuerFactionId,
        currentAuthority?.residencyIssuerFactionId,
        currentAuthority?.militaryRecruitmentAuthorityFactionId,
      ].filter((value): value is string => typeof value === 'string');
      if (currentIssuers.some(id => id !== government.id)) {
        throw new Error('TERRITORIAL_GOVERNANCE_LEGACY_ISSUER_CONFLICT_REQUIRES_EXPLICIT_TRANSFER');
      }
      const charter: CountryTerritorialGovernanceCharterV1 = {
        schemaVersion: 1,
        governingFactionId: government.id,
        establishedAtWorldHours: useGameStore.getState().gameTimeInHours,
        establishedByCharacterId: actor.characterId!,
        sourceEventId: eventId,
      };
      const nextCountries = updateCountry(countries, country.id, current => ({
        ...current,
        territorialGovernance: charter,
      }));
      validateWorld(nextCountries);
      await useWorldStore.getState()._internal_setCountries(nextCountries);
      const committed = findCountry(readCountries(), country.id).territorialGovernance;
      if (!committed || JSON.stringify(committed) !== JSON.stringify(charter)) {
        throw new Error('TERRITORIAL_GOVERNANCE_CHARTER_READBACK_MISMATCH');
      }
      return charter;
    },
  });
}

/** Configure only the chartered government as Country-level A-layer issuer. */
export async function configureCountryTerritorialAuthority(input: {
  countryId: string;
  actorCharacterId: string;
  requestId: string;
  selection: CountryTerritorialAuthoritySelection;
  expectedWorldVersion?: number;
}): Promise<CountryTerritorialAuthorityPolicyV1 | undefined> {
  if (!input?.countryId || !input.selection
    || typeof input.selection.citizenshipIssuerEnabled !== 'boolean'
    || typeof input.selection.residencyIssuerEnabled !== 'boolean'
    || typeof input.selection.militaryRecruitmentEnabled !== 'boolean'
    || !Array.isArray(input.selection.militaryFactionIds)) {
    throw new Error('TERRITORIAL_GOVERNANCE_AUTHORITY_INPUT_INVALID');
  }
  const selection = {
    ...input.selection,
    militaryFactionIds: [...input.selection.militaryFactionIds],
  };
  if (new Set(selection.militaryFactionIds).size !== selection.militaryFactionIds.length
    || selection.militaryFactionIds.some(id => typeof id !== 'string' || !STABLE_ID.test(id))) {
    throw new Error('TERRITORIAL_GOVERNANCE_MILITARY_FORCE_SELECTION_INVALID');
  }
  if (!selection.militaryRecruitmentEnabled && selection.militaryFactionIds.length) {
    throw new Error('TERRITORIAL_GOVERNANCE_MILITARY_FORCE_SET_WITHOUT_RECRUITMENT');
  }
  if (selection.militaryRecruitmentEnabled && !selection.militaryFactionIds.length) {
    throw new Error('TERRITORIAL_GOVERNANCE_MILITARY_REQUIRES_EXPLICIT_FORCE_SET');
  }
  return executeGovernanceCommand({
    commandType: 'territory.governance.authority.configure',
    action: 'authority-configure',
    actorCharacterId: input.actorCharacterId,
    requestId: input.requestId,
    expectedWorldVersion: input.expectedWorldVersion,
    parameters: { countryId: input.countryId, selection },
    prepare: async () => {
      const countries = readCountries();
      const country = findCountry(countries, input.countryId);
      const charter = country.territorialGovernance;
      if (!charter) throw new Error('TERRITORIAL_GOVERNANCE_CHARTER_REQUIRED');
      const government = findRootGovernmentFaction(country, charter.governingFactionId);
      assertTerritorialAuthorityController(government, input.actorCharacterId);
      const configured = selection.citizenshipIssuerEnabled || selection.residencyIssuerEnabled || selection.militaryRecruitmentEnabled;
      const policy: CountryTerritorialAuthorityPolicyV1 | undefined = configured ? {
        schemaVersion: 1,
        ...(selection.citizenshipIssuerEnabled ? { citizenshipIssuerFactionId: government.id } : {}),
        ...(selection.residencyIssuerEnabled ? { residencyIssuerFactionId: government.id } : {}),
        ...(selection.militaryRecruitmentEnabled ? {
          militaryRecruitmentAuthorityFactionId: government.id,
          militaryFactionIds: selection.militaryFactionIds,
        } : {}),
      } : undefined;
      if (!configured) {
        for (const kind of ['citizen', 'resident', 'military'] as const) {
          assertActiveAffiliationChangeSafe({
            territoryId: country.id, territoryKind: 'country', kind, disable: true,
          });
        }
      } else {
        if (!selection.citizenshipIssuerEnabled) assertActiveAffiliationChangeSafe({
          territoryId: country.id, territoryKind: 'country', kind: 'citizen', disable: true,
        });
        if (!selection.residencyIssuerEnabled) assertActiveAffiliationChangeSafe({
          territoryId: country.id, territoryKind: 'country', kind: 'resident', disable: true,
        });
        if (!selection.militaryRecruitmentEnabled) assertActiveAffiliationChangeSafe({
          territoryId: country.id, territoryKind: 'country', kind: 'military', disable: true,
        });
        else assertActiveAffiliationChangeSafe({
          territoryId: country.id, territoryKind: 'country', kind: 'military',
          allowedMilitaryFactionIds: selection.militaryFactionIds,
        });
      }
      const nextCountries = updateCountry(countries, country.id, current => {
        const next = { ...current };
        if (policy) next.territorialAuthority = policy;
        else delete (next as Country & { territorialAuthority?: CountryTerritorialAuthorityPolicyV1 }).territorialAuthority;
        return next;
      });
      validateWorld(nextCountries);
      await useWorldStore.getState()._internal_setCountries(nextCountries);
      const committed = findCountry(readCountries(), country.id).territorialAuthority;
      if (JSON.stringify(committed ?? null) !== JSON.stringify(policy ?? null)) {
        throw new Error('TERRITORIAL_GOVERNANCE_COUNTRY_AUTHORITY_READBACK_MISMATCH');
      }
      return policy;
    },
  });
}

/** Delegates one City's local residency registrar from the current Country charter. */
export async function delegateCityTerritorialResidencyRegistrar(input: {
  countryId: string;
  cityId: string;
  registrarFactionId: string;
  actorCharacterId: string;
  requestId: string;
  expectedWorldVersion?: number;
}): Promise<CityTerritorialAuthorityPolicyV1> {
  if (!input?.countryId || !input.cityId || !input.registrarFactionId) {
    throw new Error('TERRITORIAL_GOVERNANCE_CITY_DELEGATION_INPUT_INVALID');
  }
  return executeGovernanceCommand({
    commandType: 'territory.governance.city.delegate',
    action: 'city-delegate',
    actorCharacterId: input.actorCharacterId,
    requestId: input.requestId,
    expectedWorldVersion: input.expectedWorldVersion,
    parameters: {
      countryId: input.countryId, cityId: input.cityId, registrarFactionId: input.registrarFactionId,
    },
    prepare: async eventId => {
      const countries = readCountries();
      const country = findCountry(countries, input.countryId);
      const charter = country.territorialGovernance;
      if (!charter) throw new Error('TERRITORIAL_GOVERNANCE_CHARTER_REQUIRED');
      const government = findRootGovernmentFaction(country, charter.governingFactionId);
      assertTerritorialAuthorityController(government, input.actorCharacterId);
      const cityMatches = (country.cities || []).filter(row => row.id === input.cityId);
      if (cityMatches.length !== 1) throw new Error(cityMatches.length
        ? 'TERRITORIAL_GOVERNANCE_CITY_AMBIGUOUS' : 'TERRITORIAL_GOVERNANCE_CITY_NOT_FOUND');
      const city = cityMatches[0];
      const registrarMatches = (city.factions || []).filter(row => row.id === input.registrarFactionId);
      if (registrarMatches.length !== 1) throw new Error(registrarMatches.length
        ? 'TERRITORIAL_GOVERNANCE_CITY_REGISTRAR_AMBIGUOUS'
        : 'TERRITORIAL_GOVERNANCE_CITY_REGISTRAR_MUST_BE_REGISTERED_IN_CITY');
      if (registrarMatches[0].organizationType !== 'government') {
        throw new Error('TERRITORIAL_GOVERNANCE_CITY_REGISTRAR_MUST_BE_GOVERNMENT');
      }
      const priorIssuer = city.territorialAuthority?.residencyIssuerFactionId;
      if (priorIssuer && priorIssuer !== input.registrarFactionId) {
        assertActiveAffiliationChangeSafe({
          territoryId: city.id, territoryKind: 'city', kind: 'resident', disable: true,
        });
      }
      const policy: CityTerritorialAuthorityPolicyV1 = {
        schemaVersion: 1,
        residencyIssuerFactionId: registrarMatches[0].id,
        delegatedByFactionId: government.id,
        delegatedAtWorldHours: useGameStore.getState().gameTimeInHours,
        sourceEventId: eventId,
      };
      const nextCountries = updateCity(countries, country.id, city.id, current => ({
        ...current, territorialAuthority: policy,
      }));
      validateWorld(nextCountries);
      await useWorldStore.getState()._internal_setCountries(nextCountries);
      const committedCity = findCountry(readCountries(), country.id).cities.find(row => row.id === city.id);
      if (!committedCity || JSON.stringify(committedCity.territorialAuthority ?? null) !== JSON.stringify(policy)) {
        throw new Error('TERRITORIAL_GOVERNANCE_CITY_DELEGATION_READBACK_MISMATCH');
      }
      return policy;
    },
  });
}

/** Revocation stops new local registrations; existing identities must be explicitly ended first. */
export async function revokeCityTerritorialResidencyRegistrar(input: {
  countryId: string;
  cityId: string;
  actorCharacterId: string;
  requestId: string;
  expectedWorldVersion?: number;
}): Promise<void> {
  return executeGovernanceCommand({
    commandType: 'territory.governance.city.revoke',
    action: 'city-revoke',
    actorCharacterId: input.actorCharacterId,
    requestId: input.requestId,
    expectedWorldVersion: input.expectedWorldVersion,
    parameters: { countryId: input.countryId, cityId: input.cityId },
    prepare: async () => {
      const countries = readCountries();
      const country = findCountry(countries, input.countryId);
      const charter = country.territorialGovernance;
      if (!charter) throw new Error('TERRITORIAL_GOVERNANCE_CHARTER_REQUIRED');
      const government = findRootGovernmentFaction(country, charter.governingFactionId);
      assertTerritorialAuthorityController(government, input.actorCharacterId);
      const cityMatches = (country.cities || []).filter(row => row.id === input.cityId);
      if (cityMatches.length !== 1) throw new Error(cityMatches.length
        ? 'TERRITORIAL_GOVERNANCE_CITY_AMBIGUOUS' : 'TERRITORIAL_GOVERNANCE_CITY_NOT_FOUND');
      const city = cityMatches[0];
      if (!city.territorialAuthority?.delegatedByFactionId
        || city.territorialAuthority.delegatedByFactionId !== government.id) {
        throw new Error('TERRITORIAL_GOVERNANCE_CITY_DELEGATION_NOT_FOUND');
      }
      assertActiveAffiliationChangeSafe({
        territoryId: city.id, territoryKind: 'city', kind: 'resident', disable: true,
      });
      const nextCountries = updateCity(countries, country.id, city.id, current => {
        const { territorialAuthority: _removed, ...preserved } = current;
        return preserved as City;
      });
      validateWorld(nextCountries);
      await useWorldStore.getState()._internal_setCountries(nextCountries);
      const committedCity = findCountry(readCountries(), country.id).cities.find(row => row.id === city.id);
      if (!committedCity || committedCity.territorialAuthority !== undefined) {
        throw new Error('TERRITORIAL_GOVERNANCE_CITY_REVOCATION_READBACK_MISMATCH');
      }
      return undefined;
    },
  });
}
