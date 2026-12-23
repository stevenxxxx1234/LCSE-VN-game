import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { Item } from '../types';
import { idbStorage } from '../services/persistentStorage';
import { normalizeInventoryItems } from '../domain/itemOwnership';

export const SYSTEM_INVENTORY_STORAGE_KEY = 'visualNovelSystemInventory_v1';

interface SystemInventoryState {
  inventory: Item[];
}

export const useSystemInventoryStore = create<SystemInventoryState>()(
  persist<SystemInventoryState>(
    () => ({ inventory: [] as Item[] }),
    {
      name: SYSTEM_INVENTORY_STORAGE_KEY,
      storage: createJSONStorage(() => idbStorage),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState || {}) as Partial<SystemInventoryState>;
        const raw = Array.isArray(persisted.inventory) ? persisted.inventory : currentState.inventory;
        const normalized = normalizeInventoryItems(raw);
        if (!normalized.ok) {
          console.error('[system-inventory] invalid persisted system pool; preserving data and blocking ownership transactions:', normalized.error || 'duplicate item IDs');
          return { ...currentState, inventory: raw } as SystemInventoryState;
        }
        return { ...currentState, inventory: normalized.items };
      },
    },
  ),
);

if (typeof window !== 'undefined') {
  if (!(window as any).stores) (window as any).stores = {};
  (window as any).stores.useSystemInventoryStore = useSystemInventoryStore;
}
