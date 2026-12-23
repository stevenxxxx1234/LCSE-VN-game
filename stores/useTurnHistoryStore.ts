import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { idbStorage } from '../services/persistentStorage';
import { appendBoundedSnapshot, type GameTurnMode, type GameTurnSnapshot, type GameTurnSnapshotStatus } from '../services/turnSnapshotContract';

export const TURN_HISTORY_STORAGE_KEY = 'visualNovelTurnHistory_v1';
export const MAX_UNDO_TURNS = 10;

interface TurnHistoryState {
    snapshots: GameTurnSnapshot[];
    pushSnapshot: (snapshot: GameTurnSnapshot) => void;
    pushInternalSnapshot: (snapshot: GameTurnSnapshot) => void;
    updateSnapshotStatus: (id: string, status: GameTurnSnapshotStatus) => void;
    removeSnapshot: (id: string) => void;
    clearSnapshots: () => void;
}

export const useTurnHistoryStore = create<TurnHistoryState>()(
    persist(
        (set) => ({
            snapshots: [],
            pushSnapshot: (snapshot) => set(state => ({
                snapshots: appendBoundedSnapshot(state.snapshots.filter(item => item.id !== snapshot.id), snapshot, MAX_UNDO_TURNS),
            })),
            // Temporary nested checkpoints do not consume a user-visible undo slot.
            // They are removed after commit or by startup recovery before Undo is exposed.
            pushInternalSnapshot: (snapshot) => set(state => ({
                snapshots: [...state.snapshots.filter(item => item.id !== snapshot.id), snapshot],
            })),
            updateSnapshotStatus: (id, status) => set(state => ({
                snapshots: state.snapshots.map(item => item.id === id ? { ...item, status } : item),
            })),
            removeSnapshot: (id) => set(state => ({ snapshots: state.snapshots.filter(item => item.id !== id) })),
            clearSnapshots: () => set({ snapshots: [] }),
        }),
        {
            name: TURN_HISTORY_STORAGE_KEY,
            storage: {
                getItem: async (name) => {
                    // Recovery metadata is authoritative. A read failure must stop boot
                    // rather than silently treating an interrupted turn as if no snapshot existed.
                    const raw = await idbStorage.getItem(name);
                    return raw ? JSON.parse(raw) : null;
                },
                setItem: async (name, value) => {
                    await idbStorage.setItem(name, JSON.stringify(value));
                },
                removeItem: async (name) => { await idbStorage.removeItem(name); },
            },
            partialize: (state) => ({ snapshots: state.snapshots }) as TurnHistoryState,
            version: 1,
        }
    )
);
