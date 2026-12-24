import type { City, Country, Faction } from '../types';
import './v213ModelExtensions';
import './v425ModelExtensions';
import { normalizeWorldGraphIds } from './worldGraphRules';
import { isValidCharacterId } from './characterIdentity';
import { normalizeLegacyFactionLeadership } from './factionIdentityRules';

export type TerritorialAffiliationIssuerKind = 'resident' | 'citizen' | 'military';

export interface TerritorialAffiliationIssuerResolution {
  affiliationKind: TerritorialAffiliationIssuerKind;
  territoryId: string;
  territoryKind: 'country' | 'city';
  issuerFactionId: string;
  militaryFactionId?: string;
}

export interface TerritorialAuthorityValidation {
  ok: boolean;
  errors: string[];
  normalizedCountryCount: number;
}

const STABLE_FACTION_ID = /^[a-zA-Z0-9:._-]{3,180}$/;
const COUNTRY_POLICY_KEYS = new Set([
  'schemaVersion',
  'citizenshipIssuerFactionId',
  'residencyIssuerFactionId',
  'militaryRecruitmentAuthorityFactionId',
  'militaryFactionIds',
]);
const CITY_POLICY_KEYS = new Set(['schemaVersion', 'residencyIssuerFactionId']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function addFactionIfPresent(
  errors: string[],
  factionIds: Set<string>,
  value: unknown,
  label: string,
): void {
  if (value === undefined) return;
  if (typeof value !== 'string' || !STABLE_FACTION_ID.test(value)) {
    errors.push(`TERRITORIAL_AUTHORITY_${label}_FACTION_ID_INVALID`);
    return;
  }
  if (!factionIds.has(value)) errors.push(`TERRITORIAL_AUTHORITY_${label}_FACTION_NOT_IN_JURISDICTION`);
}

function factionsWithinCountry(country: Country): Set<string> {
  return new Set([
    ...(country.factions || []).map(row => row.id),
    ...(country.cities || []).flatMap(city => (city.factions || []).map(row => row.id)),
  ].filter((value): value is string => typeof value === 'string' && !!value.trim()));
}

function validateCountryPolicy(policy: unknown, factionIds: Set<string>): string[] {
  if (policy === undefined) return [];
  if (!isRecord(policy) || policy.schemaVersion !== 1
    || Object.keys(policy).some(key => !COUNTRY_POLICY_KEYS.has(key))) {
    return ['TERRITORIAL_AUTHORITY_COUNTRY_POLICY_INVALID'];
  }
  const errors: string[] = [];
  addFactionIfPresent(errors, factionIds, policy.citizenshipIssuerFactionId, 'CITIZENSHIP_ISSUER');
  addFactionIfPresent(errors, factionIds, policy.residencyIssuerFactionId, 'RESIDENCY_ISSUER');
  addFactionIfPresent(errors, factionIds, policy.militaryRecruitmentAuthorityFactionId, 'MILITARY_ISSUER');

  const configuredIssuerCount = [
    policy.citizenshipIssuerFactionId,
    policy.residencyIssuerFactionId,
    policy.militaryRecruitmentAuthorityFactionId,
  ].filter(value => value !== undefined).length;
  if (configuredIssuerCount === 0) errors.push('TERRITORIAL_AUTHORITY_COUNTRY_POLICY_HAS_NO_ISSUER');

  if (policy.militaryFactionIds !== undefined) {
    if (!Array.isArray(policy.militaryFactionIds) || policy.militaryFactionIds.length === 0
      || policy.militaryFactionIds.some(id => typeof id !== 'string' || !STABLE_FACTION_ID.test(id))
      || new Set(policy.militaryFactionIds).size !== policy.militaryFactionIds.length) {
      errors.push('TERRITORIAL_AUTHORITY_MILITARY_FACTION_SET_INVALID');
    } else {
      for (const id of policy.militaryFactionIds as string[]) {
        if (!factionIds.has(id)) errors.push('TERRITORIAL_AUTHORITY_MILITARY_FACTION_NOT_IN_JURISDICTION');
      }
    }
  }
  const hasMilitaryIssuer = policy.militaryRecruitmentAuthorityFactionId !== undefined;
  const hasMilitaryForces = policy.militaryFactionIds !== undefined;
  if (hasMilitaryIssuer !== hasMilitaryForces) {
    errors.push('TERRITORIAL_AUTHORITY_MILITARY_POLICY_REQUIRES_ISSUER_AND_FORCE_SET');
  }
  return [...new Set(errors)];
}

function validateCityPolicy(policy: unknown, factionIds: Set<string>): string[] {
  if (policy === undefined) return [];
  if (!isRecord(policy) || policy.schemaVersion !== 1
    || Object.keys(policy).some(key => !CITY_POLICY_KEYS.has(key))) {
    return ['TERRITORIAL_AUTHORITY_CITY_POLICY_INVALID'];
  }
  const errors: string[] = [];
  addFactionIfPresent(errors, factionIds, policy.residencyIssuerFactionId, 'CITY_RESIDENCY_ISSUER');
  if (policy.residencyIssuerFactionId === undefined) {
    errors.push('TERRITORIAL_AUTHORITY_CITY_POLICY_HAS_NO_RESIDENCY_ISSUER');
  }
  return errors;
}

/**
 * Authority configuration is opt-in and jurisdiction-scoped. It never infers
 * sovereignty from the first Faction in a Country, the Faction's location,
 * owner/controller name, legacy leader string, members[] or Character.Location.
 */
export function validateTerritorialAuthorityWorldGraph(
  worldCountries: readonly Country[],
): TerritorialAuthorityValidation {
  let countries: Country[];
  try {
    countries = normalizeWorldGraphIds(worldCountries);
  } catch {
    return { ok: false, errors: ['TERRITORIAL_AUTHORITY_WORLD_GRAPH_INVALID'], normalizedCountryCount: 0 };
  }

  const errors: string[] = [];
  for (const country of countries) {
    const factionIds = factionsWithinCountry(country);
    errors.push(...validateCountryPolicy(country.territorialAuthority, factionIds));
    for (const city of country.cities || []) {
      errors.push(...validateCityPolicy(city.territorialAuthority, factionIds));
    }
  }
  const uniqueErrors = [...new Set(errors)];
  return { ok: uniqueErrors.length === 0, errors: uniqueErrors, normalizedCountryCount: countries.length };
}

export function resolveTerritorialAffiliationIssuer(
  worldCountries: readonly Country[],
  input: {
    territoryId: string;
    territoryKind: 'country' | 'city';
    affiliationKind: TerritorialAffiliationIssuerKind;
    militaryFactionId?: string;
  },
): TerritorialAffiliationIssuerResolution {
  if (!input || !['country', 'city'].includes(input.territoryKind)
    || !['resident', 'citizen', 'military'].includes(input.affiliationKind)
    || typeof input.territoryId !== 'string' || !STABLE_FACTION_ID.test(input.territoryId)) {
    throw new Error('TERRITORIAL_AUTHORITY_RESOLUTION_INPUT_INVALID');
  }
  if (input.militaryFactionId !== undefined
    && (typeof input.militaryFactionId !== 'string' || !STABLE_FACTION_ID.test(input.militaryFactionId))) {
    throw new Error('TERRITORIAL_AUTHORITY_MILITARY_FACTION_ID_INVALID');
  }
  const validation = validateTerritorialAuthorityWorldGraph(worldCountries);
  if (!validation.ok) throw new Error(`TERRITORIAL_AUTHORITY_CONFIGURATION_INVALID:${validation.errors.join(';')}`);
  const countries = normalizeWorldGraphIds(worldCountries);
  const countryHits = countries.filter(country => country.id === input.territoryId);
  const cityHits = countries.flatMap(country => (country.cities || []).map(city => ({ country, city })))
    .filter(row => row.city.id === input.territoryId);

  if (input.territoryKind === 'country') {
    if (countryHits.length !== 1) throw new Error(countryHits.length ? 'TERRITORIAL_AUTHORITY_TERRITORY_AMBIGUOUS' : 'TERRITORIAL_AUTHORITY_TERRITORY_NOT_FOUND');
  } else if (cityHits.length !== 1) {
    throw new Error(cityHits.length ? 'TERRITORIAL_AUTHORITY_TERRITORY_AMBIGUOUS' : 'TERRITORIAL_AUTHORITY_TERRITORY_NOT_FOUND');
  }

  let country: Country;
  let authorityFactionId: unknown;
  if (input.territoryKind === 'country') {
    country = countryHits[0];
    const policy = country.territorialAuthority;
    if (input.affiliationKind === 'citizen') authorityFactionId = policy?.citizenshipIssuerFactionId;
    else if (input.affiliationKind === 'resident') authorityFactionId = policy?.residencyIssuerFactionId;
    else {
      if (!STABLE_FACTION_ID.test(String(input.militaryFactionId || ''))
        || !(policy?.militaryFactionIds || []).includes(input.militaryFactionId!)) {
        throw new Error('TERRITORIAL_AUTHORITY_MILITARY_FACTION_NOT_AUTHORIZED');
      }
      authorityFactionId = policy?.militaryRecruitmentAuthorityFactionId;
    }
  } else {
    country = cityHits[0].country;
    if (input.affiliationKind !== 'resident') {
      throw new Error('TERRITORIAL_AUTHORITY_AFFILIATION_REQUIRES_ROOT_JURISDICTION');
    }
    // A city does not inherit a country registrar. Delegation must be explicit.
    authorityFactionId = cityHits[0].city.territorialAuthority?.residencyIssuerFactionId;
  }

  if (typeof authorityFactionId !== 'string' || !STABLE_FACTION_ID.test(authorityFactionId)) {
    throw new Error(`TERRITORIAL_AUTHORITY_${input.affiliationKind.toUpperCase()}_NOT_CONFIGURED`);
  }
  const authorityMatches: Faction[] = [
    ...(country.factions || []),
    ...(country.cities || []).flatMap(city => city.factions || []),
  ].filter(faction => faction.id === authorityFactionId);
  if (authorityMatches.length !== 1) {
    throw new Error(authorityMatches.length ? 'TERRITORIAL_AUTHORITY_ISSUER_AMBIGUOUS' : 'TERRITORIAL_AUTHORITY_ISSUER_NOT_FOUND');
  }

  return {
    affiliationKind: input.affiliationKind,
    territoryId: input.territoryId,
    territoryKind: input.territoryKind,
    issuerFactionId: authorityFactionId,
    ...(input.affiliationKind === 'military' ? { militaryFactionId: input.militaryFactionId } : {}),
  };
}

/** Only the current stable Controller can issue A-layer registry commands. */
export function assertTerritorialAuthorityController(
  authorityFaction: Faction,
  actorCharacterId: string,
): void {
  if (!isValidCharacterId(actorCharacterId)) throw new Error('TERRITORIAL_AUTHORITY_ACTOR_CHARACTER_ID_INVALID');
  const canonical = normalizeLegacyFactionLeadership(authorityFaction);
  const controllerIds = new Set<string>();
  if (canonical.controllerCharacterId) controllerIds.add(canonical.controllerCharacterId);
  for (const row of canonical.roleAssignments || []) {
    if (row.roleKind === 'controller') controllerIds.add(row.characterId);
  }
  if (controllerIds.size > 1) throw new Error('TERRITORIAL_AUTHORITY_CONTROLLER_AMBIGUOUS');
  const [controllerId] = [...controllerIds];
  if (!controllerId || !isValidCharacterId(controllerId)) throw new Error('TERRITORIAL_AUTHORITY_CONTROLLER_REQUIRED');
  if (controllerId !== actorCharacterId) throw new Error('TERRITORIAL_AUTHORITY_ACTOR_UNAUTHORIZED');
}
