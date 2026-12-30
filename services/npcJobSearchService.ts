import { useCharacterStore } from '../stores/useCharacterStore';
import { useWorldStore } from '../stores/useWorldStore';
import { useGameStore } from '../stores/useGameStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { useSystemInventoryStore } from '../stores/useSystemInventoryStore';
import type { Item } from '../types';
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
  const characterState = useCharacterStore.getState();
  const characters = characterState.getAllCharacters();
  const inventory = useInventoryStore.getState().inventory;
  const characterInventories = useCharacterInventoryStore.getState().inventories;
  const systemInventory = useSystemInventoryStore.getState().inventory;
  const ownerBag = characterId === characterState.protagonistId
    ? inventory : (characterInventories[characterId] || []);
  const ownerEquipment = Object.values(matches[0].equipment || {}).filter((item): item is Item => !!item);
  const allItems = [
    ...inventory, ...Object.values(characterInventories).flat(), ...systemInventory,
    ...characters.flatMap(row => Object.values(row.equipment || {}).filter((item): item is Item => !!item)),
  ];
  return discoverNpcJobOpeningCandidates({
    character: matches[0], countries: world.countries, characters,
    professionJobProfileLibrary: world.professionJobProfileLibrary,
    professionDefinitionLibrary: world.professionDefinitionLibrary,
    professionToolLibrary: world.professionToolLibrary,
    professionToolItemBindingState: world.professionToolItemBindingState,
    ownedItems: [...ownerBag, ...ownerEquipment], allItems,
    nowWorldHours: useGameStore.getState().gameTimeInHours,
    protagonistCharacterId: characterState.protagonistId,
  });
}
