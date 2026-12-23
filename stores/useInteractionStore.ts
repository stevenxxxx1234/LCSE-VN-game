

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { VideoFile, AudioFile, ImageFile } from '../types';
import * as videoService from '../services/videoService';
import { selectVideoForSceneAttempt } from '../domain/sceneVideoMatcher';
import * as audioService from '../services/audioService';
import * as imageService from '../services/imageService';
import * as actionHandler from '../services/actionHandler';
import { useGameStore } from './useGameStore';
import type { GameActionSource } from '../domain/gameActionContract';

const QUICK_INTERACT_BUTTONS_KEY = 'quickInteractButtons_v1';

interface InteractionState {
    interactionTargets: string[];
    storyInteractionTargets: string[]; // 法则归正: 新增，用于剧情互动
    quickInteractButtons: { text: string }[];
    eroticVideos: VideoFile[];
    eroticAudios: AudioFile[];
    eroticImages: ImageFile[];
    eroticBgUrl: string | null;
    isEroticCollectionVisible: boolean;
    lastInteractionPrompt: string;

    setInteractionTargets: (targets: string[]) => void;
    toggleInteractionTarget: (npcName: string) => void;
    removeInteractionTarget: (npcName: string) => void;
    renameInteractionTarget: (oldName: string, newName: string) => void;

    // 法则归正: 新增剧情互动目标管理方法
    toggleStoryInteractionTarget: (npcName: string) => void;
    removeStoryInteractionTarget: (npcName: string) => void;
    renameStoryInteractionTarget: (oldName: string, newName: string) => void;
    clearStoryInteractionTargets: () => void;
    
    updateQuickInteractButtons: (buttons: { text: string }[]) => void;
    
    toggleEroticCollection: () => void;
    
    handleInteractionAction: (prompt: string, generateText: boolean, hoursToAdvance: number, source?: GameActionSource) => Promise<boolean>;

    setRandomEroticBg: () => void;
    clearEroticBg: () => void;

    loadMedia: () => Promise<void>;
    uploadVideos: (files: FileList) => Promise<void>;
    deleteVideos: (ids: number[]) => Promise<void>;
    updateVideoName: (id: number, newName: string) => Promise<void>;

    uploadImages: (files: FileList) => Promise<void>;
    deleteImages: (ids: number[]) => Promise<void>;
    updateImageName: (id: number, newName: string) => Promise<void>;

    collectAudio: (audioUrl: string, defaultName: string) => Promise<void>;
    deleteAudios: (ids: number[]) => Promise<void>;
    updateAudioName: (id: number, newName: string) => Promise<void>;

    reset: () => void;
}

const initialState = {
    interactionTargets: [],
    storyInteractionTargets: [], // 法则归正: 初始化
    quickInteractButtons: [{ text: '' }, { text: '' }, { text: '' }, { text: '' }, { text: '' }],
    eroticVideos: [],
    eroticAudios: [],
    eroticImages: [],
    eroticBgUrl: null,
    isEroticCollectionVisible: false,
    lastInteractionPrompt: '',
};

export const useInteractionStore = create<InteractionState>()(
    persist(
        (set, get) => ({
            ...initialState,

            setInteractionTargets: (targets) => set({ interactionTargets: targets }),
            toggleInteractionTarget: (npcName) => {
                const currentTargets = get().interactionTargets;
                const isTargeted = currentTargets.includes(npcName);
                const newTargets = isTargeted
                    ? currentTargets.filter(name => name !== npcName)
                    : [...currentTargets, npcName];

                set({ interactionTargets: newTargets });
                
                if (newTargets.length === 0 && currentTargets.length > 0) {
                    get().clearEroticBg();
                }
            },
            removeInteractionTarget: (npcName) => {
                 const currentTargets = get().interactionTargets;
                const newTargets = currentTargets.filter(name => name !== npcName);
                set({ interactionTargets: newTargets });
                if (newTargets.length === 0 && currentTargets.length > 0) {
                    get().clearEroticBg();
                }
            },
            renameInteractionTarget: (oldName, newName) => set(state => ({
                interactionTargets: state.interactionTargets.map(name => name === oldName ? newName : name)
            })),
            
            // 法则归正: 实现剧情互动目标管理
            toggleStoryInteractionTarget: (npcName) => set(state => {
                const currentTargets = state.storyInteractionTargets;
                const isTargeted = currentTargets.includes(npcName);
                return {
                    storyInteractionTargets: isTargeted
                        ? currentTargets.filter(name => name !== npcName)
                        : [...currentTargets, npcName]
                };
            }),
            removeStoryInteractionTarget: (npcName) => set(state => ({
                storyInteractionTargets: state.storyInteractionTargets.filter(name => name !== npcName)
            })),
            renameStoryInteractionTarget: (oldName, newName) => set(state => ({
                storyInteractionTargets: state.storyInteractionTargets.map(name => name === oldName ? newName : name)
            })),
            clearStoryInteractionTargets: () => set({ storyInteractionTargets: [] }),

            updateQuickInteractButtons: (buttons) => set({ quickInteractButtons: buttons }),

            toggleEroticCollection: () => set(state => ({ isEroticCollectionVisible: !state.isEroticCollectionVisible })),

            handleInteractionAction: async (prompt, generateText, hoursToAdvance, source = 'erotic-main-input'): Promise<boolean> => {
                const { interactionTargets } = get();

                if (interactionTargets.length === 0) {
                    useGameStore.getState()._setError("请先从右侧选择一个或多个互动目标。");
                    return false;
                }
                // This dispatcher contains no media side effects. UI confirmation handlers
                // own the independent uploaded-video trigger before entering this function.
                
                return actionHandler.dispatchGameAction({ mode: 'erotic', source, prompt, generateText, hoursToAdvance, trackedGoal: null });
            },
            
            setRandomEroticBg: () => {
                const { eroticImages, eroticBgUrl } = get();
                if (eroticBgUrl) {
                    URL.revokeObjectURL(eroticBgUrl);
                }
                if (eroticImages.length > 0) {
                    const randomImage = eroticImages[Math.floor(Math.random() * eroticImages.length)];
                    const newUrl = URL.createObjectURL(randomImage.file);
                    set({ eroticBgUrl: newUrl });
                } else {
                    set({ eroticBgUrl: null });
                }
            },
        
            clearEroticBg: () => {
                const { eroticBgUrl } = get();
                if (eroticBgUrl) {
                    URL.revokeObjectURL(eroticBgUrl);
                }
                set({ eroticBgUrl: null });
            },

            loadMedia: async () => {
                try {
                    const videos = await videoService.getAllVideos();
                    const audios = await audioService.getAllAudios();
                    const images = await imageService.getAllImages();
                    set({ eroticVideos: videos, eroticAudios: audios, eroticImages: images });
                } catch (err) {
                    console.error("Failed to load media from IndexedDB.", err);
                    useGameStore.getState()._setError("无法加载情爱集。");
                }
            },

            uploadVideos: async (files) => {
                const { _setLoading, _setError } = useGameStore.getState();
                _setLoading(true, '正在上传视频...');
                try {
                    for (const file of Array.from(files)) {
                        await videoService.addVideo(file);
                    }
                    set({ eroticVideos: await videoService.getAllVideos() });
                } catch (err) { _setError('上传视频失败。'); } 
                finally { _setLoading(false); }
            },

            deleteVideos: async (ids) => {
                try {
                    await videoService.deleteVideos(ids);
                    set(state => ({ eroticVideos: state.eroticVideos.filter(v => !ids.includes(v.id)) }));
                } catch (err) { useGameStore.getState()._setError('删除视频失败。'); }
            },
            
            updateVideoName: async (id, newName) => {
                try {
                    await videoService.updateVideoName(id, newName);
                    set(state => ({ eroticVideos: state.eroticVideos.map(v => v.id === id ? { ...v, name: newName } : v) }));
                } catch (err) { useGameStore.getState()._setError('重命名视频失败。'); }
            },

            uploadImages: async (files) => {
                const { _setLoading, _setError } = useGameStore.getState();
                _setLoading(true, '正在上传图片...');
                try {
                    for (const file of Array.from(files)) {
                        await imageService.addImage(file);
                    }
                    set({ eroticImages: await imageService.getAllImages() });
                } catch (err) { _setError('上传图片失败。'); }
                finally { _setLoading(false); }
            },

            deleteImages: async (ids) => {
                try {
                    await imageService.deleteImages(ids);
                    set(state => ({ eroticImages: state.eroticImages.filter(v => !ids.includes(v.id)) }));
                } catch (err) { useGameStore.getState()._setError('删除图片失败。'); }
            },
            
            updateImageName: async (id, newName) => {
                try {
                    await imageService.updateImageName(id, newName);
                    set(state => ({ eroticImages: state.eroticImages.map(v => v.id === id ? { ...v, name: newName } : v) }));
                } catch (err) { useGameStore.getState()._setError('重命名图片失败。'); }
            },

            collectAudio: async (audioUrl, defaultName) => {
                try {
                    const response = await fetch(audioUrl);
                    const blob = await response.blob();
                    const newId = await audioService.addAudio(defaultName, blob);
                    const newAudioFile: AudioFile = { id: newId, name: defaultName, audioBlob: blob };
                    set(state => ({ eroticAudios: [...state.eroticAudios, newAudioFile] }));
                } catch (err) { useGameStore.getState()._setError('收藏语音失败。'); }
            },

            deleteAudios: async (ids) => {
                try {
                    await audioService.deleteAudios(ids);
                    set(state => ({ eroticAudios: state.eroticAudios.filter(a => !ids.includes(a.id)) }));
                } catch (err) { useGameStore.getState()._setError('删除语音失败。'); }
            },

            updateAudioName: async (id, newName) => {
                try {
                    await audioService.updateAudioName(id, newName);
                    set(state => ({ eroticAudios: state.eroticAudios.map(a => a.id === id ? { ...a, name: newName } : a) }));
                } catch (err) { useGameStore.getState()._setError('重命名语音失败。'); }
            },
            
            reset: () => {
                const current = get();
                get().clearEroticBg();
                // World reset clears per-world selections and playback, not the user's media library or preferences.
                set({
                    interactionTargets: [],
                    storyInteractionTargets: [],
                    quickInteractButtons: current.quickInteractButtons,
                    eroticVideos: current.eroticVideos,
                    eroticAudios: current.eroticAudios,
                    eroticImages: current.eroticImages,
                    eroticBgUrl: null,
                    isEroticCollectionVisible: false,
                                                                    lastInteractionPrompt: '',
                                                                                });
            },
        }),
        {
            name: QUICK_INTERACT_BUTTONS_KEY,
            partialize: (state) => ({
                quickInteractButtons: state.quickInteractButtons,
            }),
        }
    )
);

if (typeof window !== 'undefined') {
    if (!(window as any).stores) { (window as any).stores = {}; }
    (window as any).stores.useInteractionStore = useInteractionStore;
}