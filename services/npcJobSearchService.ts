import { useCharacterStore } from '../stores/useCharacterStore';
import { useWorldStore } from '../stores/useWorldStore';
import { useGameStore } from '../stores/useGameStore';
import { discoverNpcJobOpeningCandidates } from '../domain/npcJobSearchRules';
import type { NpcJobSearchResult } from '../domain/npcJobSearchRules';

/** Read-only application-facing adapter for an NPC's current job opportunities. */
export function discoverNpcJobOpenings(characterId: string): NpcJobSearchResult {
  if (typeof characterId !== 'string' || !characterId.trim()) {
    return { verdict: 'UNKNOWN', candidates: [], rejectedCount: 0, reason: 'NPC_JOB_SEARCH_CHARACTER_ID_INVALID' };
  }
  const matches = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === characterId);
  if (matches.length !== 1) {
    return { verdict: 'UNKNOWN', candidates: [], rejectedCount: 0,
      reason: matches.length ? 'NPC_JOB_SEARCH_CHARACTER_ID_AMBIGUOUS' : 'NPC_JOB_SEARCH_CHARACTER_NOT_FOUND' };
  }
  const world = useWorldStore.getState();
  return discoverNpcJobOpeningCandidates({
    character: matches[0], countries: world.countries,
    characters: useCharacterStore.getState().getAllCharacters(),
    professionJobProfileLibrary: world.professionJobProfileLibrary,
    professionDefinitionLibrary: world.professionDefinitionLibrary,
    nowWorldHours: useGameStore.getState().gameTimeInHours,
  });
}
