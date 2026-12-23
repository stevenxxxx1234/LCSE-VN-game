import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AIConfig, AIPlatform } from '../types';

const SAVE_GAME_KEY = 'visualNovelSettingsState_v5';

interface SettingsState {
    isNsfw: boolean;
    storyDirectives: string;
    webSearchEnabled: boolean;
    isCharacterScreenVisible: boolean;
    isSocialGraphVisible: boolean; // Added for global control
    socialGraphSubjectCharacterId: string | null;
    socialGraphSubjectName: string | null;
    characterScreenInitialCharacterId: string | null;
    characterScreenInitialName: string | null;
    aiConfig: AIConfig;
    autoAssignMalePortraits: boolean;
    autoAssignFemalePortraits: boolean;

    setIsNsfw: (enabled: boolean) => void;
    setStoryDirectives: (directives: string) => void;
    setWebSearchEnabled: (enabled: boolean) => void;
    toggleCharacterScreen: () => void;
    toggleSocialGraph: () => void; // Added for global control
    setSocialGraphSubject: (characterId: string | null, characterName: string | null) => void;
    setCharacterScreenInitialTarget: (characterId: string | null, characterName: string | null) => void;
    clearCharacterScreenInitialTarget: () => void;
    setAiConfig: (config: AIConfig) => void;
    setAutoAssignMalePortraits: (enabled: boolean) => void;
    setAutoAssignFemalePortraits: (enabled: boolean) => void;
    reset: () => void;
}

const initialState = {
    isNsfw: false,
    storyDirectives: '',
    webSearchEnabled: false,
    isCharacterScreenVisible: false,
    isSocialGraphVisible: false,
    socialGraphSubjectCharacterId: null,
    socialGraphSubjectName: null,
    characterScreenInitialCharacterId: null,
    characterScreenInitialName: null,
    aiConfig: { platform: AIPlatform.GEMINI } as AIConfig,
    autoAssignMalePortraits: false,
    autoAssignFemalePortraits: false,
};

export const useSettingsStore = create<SettingsState>()(
    persist(
        (set) => ({
            ...initialState,
            setIsNsfw: (enabled) => set({ isNsfw: enabled }),
            setStoryDirectives: (directives) => set({ storyDirectives: directives }),
            setWebSearchEnabled: (enabled) => set({ webSearchEnabled: enabled }),
            toggleCharacterScreen: () => set(state => ({ isCharacterScreenVisible: !state.isCharacterScreenVisible })),
            toggleSocialGraph: () => set(state => ({ isSocialGraphVisible: !state.isSocialGraphVisible })),
            setSocialGraphSubject: (characterId, characterName) => set({ socialGraphSubjectCharacterId: characterId, socialGraphSubjectName: characterName }),
            setCharacterScreenInitialTarget: (characterId, characterName) => set({ characterScreenInitialCharacterId: characterId, characterScreenInitialName: characterName }),
            clearCharacterScreenInitialTarget: () => set({ characterScreenInitialCharacterId: null, characterScreenInitialName: null }),
            setAiConfig: (config) => set({ aiConfig: config }),
            setAutoAssignMalePortraits: (enabled) => set({ autoAssignMalePortraits: !!enabled }),
            setAutoAssignFemalePortraits: (enabled) => set({ autoAssignFemalePortraits: !!enabled }),
            reset: () => set(initialState),
        }),
        {
            name: SAVE_GAME_KEY,
            partialize: (state) => ({
                // Persist AI/story preferences and the two explicit opt-in portrait auto-assignment switches.
                aiConfig: state.aiConfig,
                storyDirectives: state.storyDirectives,
                autoAssignMalePortraits: state.autoAssignMalePortraits,
                autoAssignFemalePortraits: state.autoAssignFemalePortraits,
            }),
        }
    )
);
