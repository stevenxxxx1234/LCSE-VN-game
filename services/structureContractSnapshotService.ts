import type { Character, Item } from '../types';
import { collectStructureContractSnapshot } from '../domain/structureContractSnapshot';
import { ecsManager } from './ecsManager';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useRelationStore } from '../stores/useRelationStore';
import { useSystemInventoryStore } from '../stores/useSystemInventoryStore';
import { useWorldStore } from '../stores/useWorldStore';
import { isTurnTransactionActive } from './turnTransaction';

type PersistedStore = { persist?: { hasHydrated?: () => boolean } };
function hydrated(store: unknown): boolean {
  const persist = (store as PersistedStore | undefined)?.persist;
  return typeof persist?.hasHydrated === 'function' && persist.hasHydrated();
}

/**
 * Live read-only adapter. It captures all authoritative item containers and equipment together.
 * This inspection snapshot is diagnostic evidence only: it is not a gameplay command,
 * authorization decision, transaction permit, or substitute for domain-rule validation.
 */
export function captureLiveStructureContractSnapshot() {
  return collectStructureContractSnapshot({
    isTransactionBusy: isTurnTransactionActive,
    getWorldVersion: () => useGameStore.getState().worldVersion || 0,
    isHydrated: () => ({
      characters: hydrated(useCharacterStore),
      world: hydrated(useWorldStore),
      relationships: hydrated(useRelationStore),
      playerInventory: hydrated(useInventoryStore),
      characterInventories: hydrated(useCharacterInventoryStore),
      systemInventory: hydrated(useSystemInventoryStore),
    }),
    readCharacters: () => ecsManager.getAllEntitiesWithComponent('character').map((entity, index) => ({
      ...entity.components.character,
      runtimeEntityId: entity.id,
      sourcePath: `ecsManager.getAllEntitiesWithComponent('character')[${index}].components.character`,
    })) as (Character & { runtimeEntityId: string; sourcePath: string })[],
    readPlayerInventory: () => useInventoryStore.getState().inventory as Item[],
    readCharacterInventories: () => useCharacterInventoryStore.getState().inventories,
    readSystemInventory: () => useSystemInventoryStore.getState().inventory,
    readCountries: () => useWorldStore.getState().countries.map((country, countryIndex) => {
      const countryPath = `useWorldStore.countries[${countryIndex}]`;
      return {
        ...country, sourcePath: countryPath,
        factions: (country.factions || []).map((faction, factionIndex) => ({
          ...faction, sourcePath: `${countryPath}.factions[${factionIndex}]`,
        })),
        cities: (country.cities || []).map((city, cityIndex) => {
          const cityPath = `${countryPath}.cities[${cityIndex}]`;
          return {
            ...city, sourcePath: cityPath,
            factions: (city.factions || []).map((faction, factionIndex) => ({
              ...faction, sourcePath: `${cityPath}.factions[${factionIndex}]`,
            })),
          };
        }),
      };
    }),
    readRelationshipEdges: () => useRelationStore.getState().edges,
  });
}

