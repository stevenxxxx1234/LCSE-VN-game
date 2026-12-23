import type { Character, Country } from '../types';
import { isRelationshipBlockedByProtagonistExclusive } from './characterPolicyRules';
import { resolveAdministrativeLocationRef } from './spatialBindingRules';

export const NPC_SOCIAL_RULESET_V1 = Object.freeze({
  id: 'npc-social-encounter-v1',
  version: 1,
  maxActionsPerTick: 8,
  maxEncountersPerPairPerDay: 1,
} as const);

export interface NpcSocialEncounterCandidate {
  actorCharacterId: string;
  targetCharacterId: string;
  worldDay: number;
  countryId: string;
  cityId: string;
  commandId: string;
}

/** Deterministic same-city target selection. Missing/ambiguous place identity is UNKNOWN and fails closed. */
export function resolveNpcSocialEncounterCandidate(input: {
  actor: Character;
  candidates: readonly Character[];
  countries: readonly Country[];
  protagonistId: string | null;
  worldTimeHours: number;
}): NpcSocialEncounterCandidate | null {
  const { actor } = input;
  if (!actor.characterId || actor.lifeStatus !== 'alive' || !Number.isFinite(input.worldTimeHours) || input.worldTimeHours < 0) return null;
  const actorLocation = resolveAdministrativeLocationRef(actor.location, input.countries);
  if (!actorLocation) return null;
  const partners = input.candidates.filter(target => target.characterId && target.characterId !== actor.characterId
    && target.characterId !== input.protagonistId && target.lifeStatus === 'alive'
    && !isRelationshipBlockedByProtagonistExclusive(actor, target, input.protagonistId))
    .filter(target => {
      const location = resolveAdministrativeLocationRef(target.location, input.countries);
      return !!location && location.countryId === actorLocation.countryId && location.cityId === actorLocation.cityId;
    })
    .sort((a, b) => String(a.characterId).localeCompare(String(b.characterId)));
  if (!partners.length) return null;
  const worldDay = Math.floor(input.worldTimeHours / 24);
  const target = partners[worldDay % partners.length];
  const identity = `${actor.characterId}|${target.characterId}|${worldDay}`;
  return {
    actorCharacterId: actor.characterId,
    targetCharacterId: target.characterId!,
    worldDay,
    countryId: actorLocation.countryId,
    cityId: actorLocation.cityId,
    commandId: `npc.social.encounter:${identity}`,
  };
}
