import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { Item } from '../types';
import { idbStorage } from '../services/persistentStorage';
import { normalizeInventoryItems } from '../domain/itemOwnership';

export const CHARACTER_INVENTORIES_STORAGE_KEY = 'visualNovelCharacterInventories_v1';

export interface CharacterInventoryState {
  /** NPC-owned containers. Legacy display-name owner keys are accepted only until startup identity migration commits. */
  inventories: Record<string, Item[]>;
  reset: () => void;
}

function normalizeContainerMap(value: unknown): Record<string, Item[]> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result: Record<string, Item[]> = {};
  for (const [characterId, items] of Object.entries(value as Record<string, unknown>)) {
    if (typeof characterId !== 'string' || !characterId.trim() || characterId.length > 256 || !Array.isArray(items)) {
      throw new Error(`角色物品容器“${characterId}”结构无效`);
    }
    const normalized = normalizeInventoryItems(items as Item[]);
    if (!normalized.ok || normalized.removedDuplicateIds.length > 0) {
      throw new Error(normalized.error || `角色物品容器“${characterId}”存在重复物品实例`);
    }
    result[characterId] = normalized.items;
  }
  return result;
}

export const useCharacterInventoryStore = create<CharacterInventoryState>()(
  persist(
    (set, get) => ({
      inventories: {},
      reset: () => {
        if (Object.keys(get().inventories).length === 0) return;
        set({ inventories: {} });
      },
    }),
    {
      name: CHARACTER_INVENTORIES_STORAGE_KEY,
      storage: createJSONStorage(() => idbStorage),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState || {}) as Partial<CharacterInventoryState>;
        try {
          return { ...currentState, inventories: normalizeContainerMap(persisted.inventories ?? {}) };
        } catch (error) {
          // Preserve the malformed bytes in memory for explicit recovery; all future
          // ownership-changing commands fail closed until the data is repaired.
          console.error('[character-inventory] invalid persisted containers:', error);
          return { ...currentState, inventories: persisted.inventories as Record<string, Item[]> || {} };
        }
      },
    },
  ),
);

if (typeof window !== 'undefined') {
  if (!(window as any).stores) (window as any).stores = {};
  (window as any).stores.useCharacterInventoryStore = useCharacterInventoryStore;
}
