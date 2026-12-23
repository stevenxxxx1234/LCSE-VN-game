import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { GamePhase, StorySegment } from '../types';
import { eventBus } from '../services/eventBus';
import { idbStorage } from '../services/persistentStorage';
import { assertAuthoritativeWriteContext } from '../domain/authoritativeWriteContext';
import { advanceGameClock, advanceNpcUpdateCursor, normalizeGameClockState } from '../domain/gameClockRules';

const SAVE_GAME_KEY = 'visualNovelGameState_v9';

interface GameState {
    gamePhase: GamePhase;
    storyHistory: StorySegment[];
    isLoading: boolean;
    loadingMessage: string;
    error: string | null;
    canGoBack: boolean;
    gameTimeInHours: number;
    startYear: number;
    lastNpcUpdateInHours: number;
    worldVersion: number;
    isStoryCruising: boolean;

    // Simplified public actions
    goBack: () => void;
    clearError: () => void;

    // Internal methods for actionHandler to call
    _loadGame: () => void;
    _setLoading: (isLoading: boolean, message?: string) => void;
    _setError: (error: string | null) => void;
    _addStorySegment: (segment: StorySegment) => void;
    _setStoryHistory: (history: StorySegment[]) => void;
    _setGamePhase: (phase: GamePhase) => void;
    _advanceTime: (hours: number) => void;
    _initializeGameClock: (startYear: number) => void;
    _setLastNpcUpdate: (hours: number) => void;
    _incrementWorldVersion: () => void;
    _setStoryCruising: (isCruising: boolean) => void;
}

// Event listener for character renames to update story history
eventBus.on('character:renamed', ({ oldName, newName }: { oldName: string, newName: string }) => {
    useGameStore.setState(state => {
        const replaceNameInText = (text: string) => text.replace(new RegExp(oldName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), newName);
        const newHistory = state.storyHistory.map(seg => ({
            ...seg,
            story: replaceNameInText(seg.story),
            choices: seg.choices.map(replaceNameInText),
            interactionChoices: seg.interactionChoices?.map(replaceNameInText),
            charactersInScene: seg.charactersInScene?.map(char => char.name === oldName ? { ...char, name: newName } : char),
        }));
        return { storyHistory: newHistory };
    });
});

// Event listener for item renames to update story history
eventBus.on('asset:renamed', ({ oldName, newName, type }) => {
    if (type === 'item') {
        useGameStore.getState()._setError(`物品 "${oldName}" 已重命名为 "${newName}"。`);
        setTimeout(() => useGameStore.getState().clearError(), 3000);
        useGameStore.setState(state => {
            const replaceNameInText = (text: string) => text.replace(new RegExp(oldName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), newName);
            const newHistory = state.storyHistory.map(seg => ({
                ...seg,
                story: replaceNameInText(seg.story),
                choices: seg.choices.map(replaceNameInText),
                interactionChoices: seg.interactionChoices?.map(replaceNameInText),
            }));
            return { storyHistory: newHistory };
        });
    }
});


export const useGameStore = create<GameState>()(
    persist(
        (set, get) => ({
            gamePhase: GamePhase.SETUP,
            storyHistory: [],
            isLoading: false,
            loadingMessage: '',
            error: null,
            canGoBack: false,
            gameTimeInHours: 0,
            startYear: 1,
            lastNpcUpdateInHours: 0,
            worldVersion: 0,
            isStoryCruising: false,
            
            // --- Simplified Public Actions ---
            clearError: () => set({ error: null }),
            
            goBack: () => {
                if (get().isLoading) {
                    get()._setError('当前行动尚未结束，暂时不能回退。');
                    return;
                }
                import('../services/turnTransaction').then(async mod => {
                    const result = await mod.restoreLatestTurnSnapshot();
                    get()._setError(result.message);
                    if (result.ok) setTimeout(() => get().clearError(), 3500);
                }).catch(error => {
                    const message = error instanceof Error ? error.message : '回退失败，当前状态未确认恢复。';
                    get()._setError(message);
                });
            },

            // --- Internal Methods for ActionHandler & Initialization ---
            _loadGame: () => {
                const state = get();
                if (state.gamePhase === GamePhase.PLAYING && state.storyHistory.length === 0) {
                    // Recover the UI phase without silently resetting canonical world time.
                    // Clock reset is only legal through _initializeGameClock in an authoritative reset.
                    set({ gamePhase: GamePhase.SETUP });
                }
            },
            _setLoading: (isLoading, message = 'AI 正在思考...') => set({ isLoading, loadingMessage: message }),
            _setError: (error) => set({ error }),
            _addStorySegment: (segment) => set(state => {
                // 本地存档有体积上限：过长历史会触发 localStorage quota，导致整份存档写入失败。
                // 保留最近 MAX_STORY_SEGMENTS 段完整正文；更早的段落压缩为摘要，避免玩到一半存档被清空。
                const MAX_STORY_SEGMENTS = 80;
                let history = [...state.storyHistory, segment];
                if (history.length > MAX_STORY_SEGMENTS) {
                    const overflow = history.length - MAX_STORY_SEGMENTS;
                    const keptHead = history.slice(0, overflow).map((s, i) =>
                        i === 0 || (s.story && s.story.length > 200)
                            ? { ...s, story: `【早期剧情摘要】${(s.story || '').slice(0, 120)}…`, choices: [], interactionChoices: undefined }
                            : s
                    );
                    history = [...keptHead.slice(-Math.min(10, overflow)), ...history.slice(overflow)];
                    // 再保险：硬截断到上限
                    if (history.length > MAX_STORY_SEGMENTS) history = history.slice(-MAX_STORY_SEGMENTS);
                }
                return { storyHistory: history, canGoBack: true };
            }),
            // Story history edits must never reset the world clock as an incidental side effect.
            _setStoryHistory: (history) => set({ storyHistory: history, canGoBack: false }),
            _setGamePhase: (phase) => set({ gamePhase: phase }),
            _advanceTime: (hours) => {
                assertAuthoritativeWriteContext('推进游戏世界时间');
                set(state => ({ gameTimeInHours: advanceGameClock(state.gameTimeInHours, hours) }));
            },
            _initializeGameClock: (year) => {
                assertAuthoritativeWriteContext('初始化游戏世界时间');
                if (!Number.isSafeInteger(year) || year < 1 || year > 1_000_000) throw new Error('世界起始年份无效');
                set({ gameTimeInHours: 0, startYear: year, lastNpcUpdateInHours: 0 });
            },
            _setLastNpcUpdate: (hours) => {
                assertAuthoritativeWriteContext('更新 NPC 世界时间游标');
                const current = get();
                set({ lastNpcUpdateInHours: advanceNpcUpdateCursor(current.lastNpcUpdateInHours, current.gameTimeInHours, hours) });
            },
            _incrementWorldVersion: () => set(state => ({ worldVersion: (state.worldVersion || 0) + 1 })),
            _setStoryCruising: (isCruising) => set({ isStoryCruising: isCruising }),
        }),
        {
            name: SAVE_GAME_KEY,
            partialize: (state) => ({
                gamePhase: state.gamePhase,
                // 再次限制持久化体积
                storyHistory: state.storyHistory.slice(-80),
                gameTimeInHours: state.gameTimeInHours,
                startYear: state.startYear,
                lastNpcUpdateInHours: state.lastNpcUpdateInHours,
                worldVersion: state.worldVersion || 0,
            }),
            storage: {
                getItem: async (name) => {
                    const str = await idbStorage.getItem(name);
                    if (!str) return null;
                    try {
                        const parsed = JSON.parse(str);
                        if (!parsed || typeof parsed !== 'object' || !parsed.state || typeof parsed.state !== 'object') {
                            throw new Error('游戏主存档缺少有效 state');
                        }
                        const normalizedClock = normalizeGameClockState(parsed.state);
                        return { ...parsed, state: { ...parsed.state, ...normalizedClock } };
                    } catch (e) { console.error('读取存档失败：JSON 损坏或世界时钟无效', e); throw e; }
                },
                setItem: async (name, value) => {
                    try {
                        let payload: any = value;
                        if (payload?.state?.storyHistory?.length > 80) {
                            payload = {
                                ...payload,
                                state: { ...payload.state, storyHistory: payload.state.storyHistory.slice(-80) },
                            };
                        }
                        // Never swallow an IndexedDB failure: the transaction commit barrier
                        // must see this rejection and restore the canonical pre-action snapshot.
                        await idbStorage.setItem(name, JSON.stringify(payload));
                    } catch (e) {
                        console.error('存档写入失败，请使用「导出存档」备份', e);
                        throw e;
                    }
                },
                removeItem: async (name) => { await idbStorage.removeItem(name); },
            },
        }
    )
);

// Expose stores to window for inter-store communication if needed, though eventBus is preferred
if (typeof window !== 'undefined') {
    if (!(window as any).stores) { (window as any).stores = {}; }
    (window as any).stores.useGameStore = useGameStore;
}