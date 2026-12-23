
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Item } from '../types';
import { idbStorage } from '../services/persistentStorage';
import { normalizeInventoryItems } from '../domain/itemOwnership';

const SAVE_GAME_KEY = 'visualNovelInventoryState_v1';

interface InventoryState {
    inventory: Item[];
    // Internal methods for actionHandler
    _internal_addItems: (items: Item[]) => Promise<void>;
    _internal_renameItem: (itemId: string, newName: string) => Promise<void>;
    _internal_removeItem: (itemId: string) => Promise<void>;
    _internal_addItem: (item: Item) => Promise<void>;
    reset: () => Promise<void>;
}

const initialState = {
    inventory: [] as Item[],
};

export const useInventoryStore = create<InventoryState>()(
    persist(
        (set, get) => ({
            ...initialState,

            _internal_addItems: async (items) => {
                if (!Array.isArray(items) || items.length === 0) return;
                // All pickups/grants must use the same cross-container transaction
                // service as equipment, sale and transfer. Dynamic import avoids
                // a static store/service initialization cycle.
                const { pickupItems } = await import('../services/itemTransactionService');
                await pickupItems(items);
            },

            _internal_renameItem: async (itemId, newName) => {
                if (typeof newName !== 'string' || !newName.trim()) return;
                const normalized = normalizeInventoryItems(get().inventory);
                if (!normalized.ok) throw new Error(normalized.error || '背包身份校验失败。');
                const matches = normalized.items.filter(item => item.id === itemId);
                if (matches.length !== 1) return;
                const renameChanged = matches[0].name !== newName.trim();
                if (!renameChanged && normalized.removedDuplicateIds.length === 0) return;
                const [{ executeAuthoritativeMutation }, { useCharacterStore }] = await Promise.all([
                    import('../services/authoritativeMutation'), import('./useCharacterStore'),
                ]);
                await executeAuthoritativeMutation({
                    mode: 'story', commandType: 'inventory.rename',
                    actorId: useCharacterStore.getState().getProtagonist()?.characterId || 'system',
                    targetId: null, origin: 'inventory-store:rename-item',
                    parameters: { itemId, newName: newName.trim(), repairedDuplicateIds: normalized.removedDuplicateIds },
                    mutate: () => {
                        const latest = normalizeInventoryItems(get().inventory);
                        if (!latest.ok) throw new Error(latest.error || '背包提交前身份校验失败。');
                        const currentMatches = latest.items.filter(item => item.id === itemId);
                        if (currentMatches.length !== 1) throw new Error('物品在改名提交前已变化，已拒绝过期写入。');
                        set({ inventory: latest.items.map(item => item.id === itemId ? { ...item, name: newName.trim() } : item) });
                    },
                });
            },

            _internal_removeItem: async (itemId) => {
                const normalized = normalizeInventoryItems(get().inventory);
                if (!normalized.ok) throw new Error(normalized.error || '背包身份校验失败。');
                if (!normalized.items.some(item => item.id === itemId)) return;
                const [{ executeAuthoritativeMutation }, { useCharacterStore }] = await Promise.all([
                    import('../services/authoritativeMutation'), import('./useCharacterStore'),
                ]);
                await executeAuthoritativeMutation({
                    mode: 'story', commandType: 'inventory.remove',
                    actorId: useCharacterStore.getState().getProtagonist()?.characterId || 'system',
                    targetId: null, origin: 'inventory-store:remove-item',
                    parameters: { itemId, repairedDuplicateIds: normalized.removedDuplicateIds },
                    mutate: () => {
                        const latest = normalizeInventoryItems(get().inventory);
                        if (!latest.ok) throw new Error(latest.error || '背包提交前身份校验失败。');
                        if (!latest.items.some(item => item.id === itemId)) throw new Error('物品在删除提交前已变化，已拒绝过期写入。');
                        set({ inventory: latest.items.filter(item => item.id !== itemId) });
                    },
                });
            },

            _internal_addItem: async (itemToAdd) => {
                await get()._internal_addItems([itemToAdd]);
            },

            reset: async () => {
                if (get().inventory.length === 0) return;
                const [{ executeAuthoritativeMutation }, { useCharacterStore }] = await Promise.all([
                    import('../services/authoritativeMutation'), import('./useCharacterStore'),
                ]);
                await executeAuthoritativeMutation({
                    mode: 'story', commandType: 'inventory.reset',
                    actorId: useCharacterStore.getState().getProtagonist()?.characterId || 'system',
                    targetId: null, origin: 'inventory-store:reset',
                    parameters: { itemCount: get().inventory.length },
                    mutate: () => set(initialState),
                });
            },
        }),
        {
            name: SAVE_GAME_KEY,
            storage: createJSONStorage(() => idbStorage),
            // Earlier batch insertion could persist the same exact item instance
            // more than once. Collapse byte-equivalent duplicates at hydration;
            // conflicting records remain untouched and all future writes fail closed.
            merge: (persistedState, currentState) => {
                const persisted = (persistedState || {}) as Partial<InventoryState>;
                const rawInventory = Array.isArray(persisted.inventory) ? persisted.inventory : currentState.inventory;
                const normalized = normalizeInventoryItems(rawInventory);
                if (!normalized.ok) {
                    console.error('[inventory] legacy inventory ownership could not be normalized:', normalized.error);
                    return { ...currentState, ...persisted, inventory: rawInventory } as InventoryState;
                }
                return { ...currentState, ...persisted, inventory: normalized.items } as InventoryState;
            },
        }
    )
);

if (typeof window !== 'undefined') {
    if (!(window as any).stores) { (window as any).stores = {}; }
    (window as any).stores.useInventoryStore = useInventoryStore;
}
