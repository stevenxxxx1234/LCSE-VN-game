import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { Goal, Rumor } from '../types';
import { createGameCommand, gameCommandExecutor } from '../domain/gameCommand';
import { useGameStore } from './useGameStore';
import { idbStorage } from '../services/persistentStorage';

const SAVE_GAME_KEY = 'visualNovelJournalState_v1';

interface JournalState {
    goals: Goal[];
    rumors: Rumor[];
    trackedGoalId: string | null;
    setGoalsAndRumors: (goals: string[], rumors: string[]) => void;
    trackGoal: (goalId: string) => void;
    getTrackedGoal: () => Goal | null;
    reset: () => void;
}

const initialState = { goals: [] as Goal[], rumors: [] as Rumor[], trackedGoalId: null as string | null };

function newId(prefix: string): string {
    const cryptoApi = globalThis.crypto;
    return cryptoApi && typeof cryptoApi.randomUUID === 'function'
        ? `${prefix}_${cryptoApi.randomUUID()}`
        : `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function commitJournalCommand<T>(commandType: 'journal.goals.replace' | 'journal.goal.toggle-track' | 'journal.reset', origin: string, parameters: Record<string, unknown>, handler: () => T): T {
    const command = createGameCommand({ commandType, expectedWorldVersion: useGameStore.getState().worldVersion || 0, origin, parameters });
    return gameCommandExecutor.execute(command, {
        getWorldVersion: () => useGameStore.getState().worldVersion || 0,
        getEntityVersion: () => undefined,
        incrementWorldVersion: () => useGameStore.getState()._incrementWorldVersion(),
    }, handler);
}

export const useJournalStore = create<JournalState>()(
    persist(
        (set, get) => ({
            ...initialState,
            setGoalsAndRumors: (goalDescriptions, rumorDescriptions) => {
                const goals: Goal[] = (Array.isArray(goalDescriptions) ? goalDescriptions : [])
                    .filter(description => typeof description === 'string' && description.trim())
                    .map(description => ({ id: newId('goal'), description: description.trim() }));
                const rumors: Rumor[] = (Array.isArray(rumorDescriptions) ? rumorDescriptions : [])
                    .filter(description => typeof description === 'string' && description.trim())
                    .map(description => ({ id: newId('rumor'), description: description.trim() }));
                commitJournalCommand('journal.goals.replace', 'journal-store:replace-goals-and-rumors', { goalCount: goals.length, rumorCount: rumors.length }, () => {
                    set({ goals, rumors, trackedGoalId: null });
                });
            },
            trackGoal: goalId => {
                const exists = get().goals.some(goal => goal.id === goalId);
                const nextId = exists && get().trackedGoalId !== goalId ? goalId : null;
                if (get().trackedGoalId === nextId) return;
                commitJournalCommand('journal.goal.toggle-track', 'journal-store:track-goal', { goalId: nextId }, () => set({ trackedGoalId: nextId }));
            },
            getTrackedGoal: () => {
                const { goals, trackedGoalId } = get();
                return trackedGoalId ? goals.find(goal => goal.id === trackedGoalId) || null : null;
            },
            reset: () => {
                if (get().goals.length === 0 && get().rumors.length === 0 && get().trackedGoalId === null) return;
                commitJournalCommand('journal.reset', 'journal-store:reset', { goalCount: get().goals.length, rumorCount: get().rumors.length }, () => set({ ...initialState }));
            },
        }),
        { name: SAVE_GAME_KEY, storage: createJSONStorage(() => idbStorage) },
    ),
);
