import type { Character, Country, Faction } from '../types';
import type { TerritorialAffiliationKind, TerritorialRegionKind, TerritorialAffiliationRecord } from '../domain/territorialAffiliationRules';
import {
  appendTerritorialAffiliationRecord,
  assertTerritorialAffiliationWorldReferences,
  endTerritorialAffiliation as endTerritorialAffiliationRecord,
} from '../domain/territorialAffiliationRules';
import {
  assertTerritorialAuthorityController,
  resolveTerritorialAffiliationIssuer,
} from '../domain/territorialAuthorityRules';
import { findWorldFactionLocations } from '../domain/worldTerritory';
import { isValidCharacterId } from '../domain/characterIdentity';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useWorldStore } from '../stores/useWorldStore';
import { executeAuthoritativeMutation } from './authoritativeMutation';

export type TerritorialAffiliationEndMode = 'voluntary' | 'administrative';

export interface GrantTerritorialAffiliationInput {
  actorCharacterId: string;
  characterId: string;
  /** Caller-stable request identity; reusing it replays the original committed command. */
  requestId: string;
  territoryId: string;
  territoryKind: TerritorialRegionKind;
  kind: TerritorialAffiliationKind;
  militaryFactionId?: string;
  expectedWorldVersion?: number;
  /** Optional per-attempt event identity; a retry reuses requestId but gets a new eventId. */
  eventId?: string;
}

export interface EndTerritorialAffiliationInput {
  actorCharacterId: string;
  characterId: string;
  affiliationId: string;
  requestId: string;
  mode: TerritorialAffiliationEndMode;
  expectedWorldVersion?: number;
  /** Optional per-attempt event identity; a retry reuses requestId but gets a new eventId. */
  eventId?: string;
}

const REQUEST_ID_PATTERN = /^[a-zA-Z0-9:._-]{8,96}$/;

function requireRequestId(value: unknown): string {
  if (typeof value !== 'string' || !REQUEST_ID_PATTERN.test(value)) {
    throw new Error('TERRITORIAL_AFFILIATION_REQUEST_ID_INVALID');
  }
  return value;
}

function makeAttemptEventId(prefix: 'granted' | 'ended', requestId: string): string {
  const cryptoApi = globalThis.crypto;
  const attemptId = cryptoApi && typeof cryptoApi.randomUUID === 'function'
    ? cryptoApi.randomUUID()
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  return `evt:territorial-affiliation:${prefix}:${requestId}:${attemptId}`;
}

function resolveAttemptEventId(value: unknown, prefix: 'granted' | 'ended', requestId: string): string {
  if (value === undefined) return makeAttemptEventId(prefix, requestId);
  if (typeof value !== 'string' || !/^[a-zA-Z0-9:._-]{3,180}$/.test(value)) {
    throw new Error('TERRITORIAL_AFFILIATION_EVENT_ID_INVALID');
  }
  return value;
}

function requireCharacterId(value: unknown, label: string): string {
  if (!isValidCharacterId(value)) throw new Error(`TERRITORIAL_AFFILIATION_${label.toUpperCase()}_CHARACTER_ID_INVALID`);
  return value;
}

function getUniqueCharacter(characterId: string): Character {
  const matches = useCharacterStore.getState().getAllCharacters()
    .filter(row => row.characterId === characterId);
  if (matches.length !== 1) {
    throw new Error(matches.length
      ? 'TERRITORIAL_AFFILIATION_CHARACTER_ID_AMBIGUOUS'
      : 'TERRITORIAL_AFFILIATION_CHARACTER_NOT_FOUND');
  }
  return matches[0];
}

function requireLivingActor(character: Character): void {
  if (character.lifeStatus === 'deceased') throw new Error('TERRITORIAL_AFFILIATION_ACTOR_DECEASED');
}

function findUniqueIssuerFaction(countries: readonly Country[], factionId: string): Faction {
  const matches = findWorldFactionLocations(countries, factionId);
  if (matches.length !== 1) {
    throw new Error(matches.length
      ? 'TERRITORIAL_AFFILIATION_ISSUER_FACTION_AMBIGUOUS'
      : 'TERRITORIAL_AFFILIATION_ISSUER_FACTION_NOT_FOUND');
  }
  return matches[0].faction;
}

function resolveTerritoryName(
  countries: readonly Country[],
  territoryId: string,
  territoryKind: TerritorialRegionKind,
): string {
  const matches = territoryKind === 'country'
    ? countries.filter(country => country.id === territoryId).map(country => country.name)
    : countries.flatMap(country => (country.cities || [])
      .filter(city => city.id === territoryId).map(city => city.name));
  if (matches.length !== 1) {
    throw new Error(matches.length
      ? 'TERRITORIAL_AFFILIATION_TERRITORY_AMBIGUOUS'
      : 'TERRITORIAL_AFFILIATION_TERRITORY_NOT_FOUND');
  }
  const name = matches[0];
  if (typeof name !== 'string' || !name.trim()) throw new Error('TERRITORIAL_AFFILIATION_TERRITORY_NAME_INVALID');
  return name.trim();
}

function protectedCharacterProjection(character: Character): string {
  return JSON.stringify({
    location: character.location,
    relationships: character.relationships,
    affinities: character.affinities,
    professions: character.professions,
    skills: character.skills,
    assets: character.assets,
    combatStats: character.combatStats,
    combatResources: character.combatResources,
    combatStatus: character.combatStatus,
    isFollowed: character.isFollowed,
  });
}

function assertCharacterProjectionPreserved(before: Character, after: Character): void {
  if (protectedCharacterProjection(before) !== protectedCharacterProjection(after)) {
    throw new Error('TERRITORIAL_AFFILIATION_CHANGED_UNRELATED_CHARACTER_STATE');
  }
}

/**
 * Grants one A-layer resident/citizen/military record through the explicit
 * jurisdiction issuer and its unique stable Controller. B-layer membership,
 * C-layer employment/positions and physical Location are not changed.
 */
export async function grantTerritorialAffiliation(
  input: GrantTerritorialAffiliationInput,
): Promise<TerritorialAffiliationRecord> {
  const actorCharacterId = requireCharacterId(input?.actorCharacterId, 'actor');
  const characterId = requireCharacterId(input?.characterId, 'subject');
  const requestId = requireRequestId(input?.requestId);
  if (!input || !['country', 'city'].includes(input.territoryKind)
    || !['resident', 'citizen', 'military'].includes(input.kind)
    || typeof input.territoryId !== 'string' || !/^[a-zA-Z0-9:._-]{3,180}$/.test(input.territoryId)) {
    throw new Error('TERRITORIAL_AFFILIATION_GRANT_INPUT_INVALID');
  }
  if (input.kind === 'military'
    ? typeof input.militaryFactionId !== 'string' || !/^[a-zA-Z0-9:._-]{3,180}$/.test(input.militaryFactionId)
    : input.militaryFactionId !== undefined) {
    throw new Error('TERRITORIAL_AFFILIATION_GRANT_MILITARY_REFERENCE_INVALID');
  }

  const affiliationId = `territorial-affiliation:${requestId}`;
  const commandId = `cmd:territorial-affiliation:grant:${requestId}`;
  const eventId = resolveAttemptEventId(input.eventId, 'granted', requestId);
  const parameters = {
    requestId,
    affiliationId,
    actorCharacterId,
    characterId,
    territoryId: input.territoryId,
    territoryKind: input.territoryKind,
    kind: input.kind,
    ...(input.militaryFactionId ? { militaryFactionId: input.militaryFactionId } : {}),
  };

  return executeAuthoritativeMutation<TerritorialAffiliationRecord>({
    mode: 'story',
    commandType: 'territory.affiliation.grant',
    actorId: actorCharacterId,
    targetId: characterId,
    origin: 'territorial-affiliation:grant',
    commandId,
    eventId,
    ...(input.expectedWorldVersion === undefined ? {} : { expectedWorldVersion: input.expectedWorldVersion }),
    parameters,
    mutate: () => {
      const countries = useWorldStore.getState().countries || [];
      const issuerResolution = resolveTerritorialAffiliationIssuer(countries, {
        territoryId: input.territoryId,
        territoryKind: input.territoryKind,
        affiliationKind: input.kind,
        ...(input.militaryFactionId ? { militaryFactionId: input.militaryFactionId } : {}),
      });
      const issuerFaction = findUniqueIssuerFaction(countries, issuerResolution.issuerFactionId);
      const actor = getUniqueCharacter(actorCharacterId);
      const subject = getUniqueCharacter(characterId);
      requireLivingActor(actor);
      requireLivingActor(subject);
      assertTerritorialAuthorityController(issuerFaction, actorCharacterId);

      const priorRecords = subject.territorialAffiliations || [];
      assertTerritorialAffiliationWorldReferences(priorRecords, countries);
      const now = useGameStore.getState().gameTimeInHours;
      const record: TerritorialAffiliationRecord = {
        schemaVersion: 1,
        affiliationId,
        territoryId: input.territoryId,
        territoryKind: input.territoryKind,
        territoryNameSnapshot: resolveTerritoryName(countries, input.territoryId, input.territoryKind),
        kind: input.kind,
        status: 'active',
        startedAtWorldHours: now,
        ...(input.kind === 'military' ? { militaryFactionId: input.militaryFactionId } : {}),
        sourceEventId: eventId,
      };
      const nextRecords = appendTerritorialAffiliationRecord(priorRecords, record);
      assertTerritorialAffiliationWorldReferences(nextRecords, countries);

      const protectedBefore = protectedCharacterProjection(subject);
      useCharacterStore.getState()._internal_updateCharacter(characterId, {
        territorialAffiliations: nextRecords,
      }, {
        commandType: 'character.update',
        origin: 'territorial-affiliation:grant:character-projection',
        parameters: { affiliationId, sourceEventId: eventId, issuerFactionId: issuerResolution.issuerFactionId },
      });

      const committed = getUniqueCharacter(characterId);
      assertTerritorialAffiliationWorldReferences(committed.territorialAffiliations || [], useWorldStore.getState().countries || []);
      const committedRows = (committed.territorialAffiliations || []).filter(row => row.affiliationId === affiliationId);
      if (committedRows.length !== 1 || JSON.stringify(committedRows[0]) !== JSON.stringify(record)
        || protectedCharacterProjection(committed) !== protectedBefore) {
        throw new Error('TERRITORIAL_AFFILIATION_GRANT_READBACK_MISMATCH');
      }
      return committedRows[0];
    },
  });
}

/**
 * Ends exactly one A-layer record. Administrative termination needs the
 * configured issuer's Controller; voluntary renunciation is self-only and is
 * limited to resident/citizen records. Military discharge always requires the
 * configured authority. Ending one nationality never ends another.
 */
export async function endTerritorialAffiliation(
  input: EndTerritorialAffiliationInput,
): Promise<TerritorialAffiliationRecord> {
  const actorCharacterId = requireCharacterId(input?.actorCharacterId, 'actor');
  const characterId = requireCharacterId(input?.characterId, 'subject');
  const requestId = requireRequestId(input?.requestId);
  if (!input || !/^[a-zA-Z0-9:._-]{3,180}$/.test(input.affiliationId)
    || !['voluntary', 'administrative'].includes(input.mode)) {
    throw new Error('TERRITORIAL_AFFILIATION_END_INPUT_INVALID');
  }

  const commandId = `cmd:territorial-affiliation:end:${requestId}`;
  const eventId = resolveAttemptEventId(input.eventId, 'ended', requestId);
  const parameters = {
    requestId,
    affiliationId: input.affiliationId,
    actorCharacterId,
    characterId,
    mode: input.mode,
  };

  return executeAuthoritativeMutation<TerritorialAffiliationRecord>({
    mode: 'story',
    commandType: 'territory.affiliation.end',
    actorId: actorCharacterId,
    targetId: characterId,
    origin: `territorial-affiliation:end:${input.mode}`,
    commandId,
    eventId,
    ...(input.expectedWorldVersion === undefined ? {} : { expectedWorldVersion: input.expectedWorldVersion }),
    parameters,
    mutate: () => {
      const countries = useWorldStore.getState().countries || [];
      const actor = getUniqueCharacter(actorCharacterId);
      const subject = getUniqueCharacter(characterId);
      requireLivingActor(actor);
      const priorRecords = subject.territorialAffiliations || [];
      assertTerritorialAffiliationWorldReferences(priorRecords, countries);
      const matches = priorRecords.filter(row => row.affiliationId === input.affiliationId);
      if (matches.length !== 1) throw new Error('TERRITORIAL_AFFILIATION_TARGET_NOT_UNIQUE');
      const target = matches[0];

      if (input.mode === 'voluntary') {
        if (actorCharacterId !== characterId) throw new Error('TERRITORIAL_AFFILIATION_VOLUNTARY_RENUNCIATION_SELF_ONLY');
        if (target.kind === 'military') throw new Error('TERRITORIAL_AFFILIATION_MILITARY_DISCHARGE_REQUIRES_AUTHORITY');
      } else {
        const issuerResolution = resolveTerritorialAffiliationIssuer(countries, {
          territoryId: target.territoryId,
          territoryKind: target.territoryKind,
          affiliationKind: target.kind,
          ...(target.militaryFactionId ? { militaryFactionId: target.militaryFactionId } : {}),
        });
        const issuerFaction = findUniqueIssuerFaction(countries, issuerResolution.issuerFactionId);
        assertTerritorialAuthorityController(issuerFaction, actorCharacterId);
      }

      const now = useGameStore.getState().gameTimeInHours;
      const departure = endTerritorialAffiliationRecord(priorRecords, input.affiliationId, now, eventId);
      if (!departure.changed) return departure.updatedRecord;
      const protectedBefore = protectedCharacterProjection(subject);
      useCharacterStore.getState()._internal_updateCharacter(characterId, {
        territorialAffiliations: departure.records,
      }, {
        commandType: 'character.update',
        origin: 'territorial-affiliation:end:character-projection',
        parameters: { affiliationId: input.affiliationId, endedByEventId: eventId, mode: input.mode },
      });

      const committed = getUniqueCharacter(characterId);
      assertTerritorialAffiliationWorldReferences(committed.territorialAffiliations || [], useWorldStore.getState().countries || []);
      const committedRows = (committed.territorialAffiliations || []).filter(row => row.affiliationId === input.affiliationId);
      if (committedRows.length !== 1 || JSON.stringify(committedRows[0]) !== JSON.stringify(departure.updatedRecord)
        || protectedCharacterProjection(committed) !== protectedBefore) {
        throw new Error('TERRITORIAL_AFFILIATION_END_READBACK_MISMATCH');
      }
      return committedRows[0];
    },
  });
}
