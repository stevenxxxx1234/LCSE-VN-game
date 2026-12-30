import '../domain/mediaModelExtensions';
import { buildCharacterBehaviorProfile } from '../domain/characterProfileRules';
import '../domain/v216ModelExtensions';
import { isFemaleSex } from '../services/genderUtils';
import React, { useState, useEffect, useRef, useMemo, useSyncExternalStore } from 'react';
import { StorySegment, Character, Item } from '../types';
import LoadingIndicator from './LoadingIndicator';
import CharacterScreen from './CharacterScreen';
import SettingsModal from './SettingsModal';
import EditableNameButton from './EditableNameButton';
import InventoryScreen from './InventoryScreen';
import QuickInteractPanel from './QuickInteractPanel';
import StreamingText from './StreamingText';
import ChronicleScreen from './ChronicleScreen';
import JournalScreen from './JournalScreen';
import FactionScreen from './FactionScreen';
import TechniqueLibraryPanel from './TechniqueLibraryPanel';
import EroticPactPanel from './EroticPactPanel';
import SocialGraphScreen from './SocialGraphScreen';
import EroticShortcutPanel from './EroticShortcutPanel';
import EroticStatusModal from './EroticStatusModal';
import { useEroticStatusStore, createEmptyEroticCard } from '../stores/useEroticStatusStore';
import StoryInteractionPanel from './StoryInteractionPanel';
import * as actionHandler from '../services/actionHandler';
import { getSpeechGenerationSnapshot, subscribeSpeechGeneration } from '../services/speechGenerationStatus';
// refreshEroticStatusCard via actionHandler

import { useGameStore } from '../stores/useGameStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useInteractionStore } from '../stores/useInteractionStore';
import { useEroticVideoPlaybackStore } from '../stores/useEroticVideoPlaybackStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useJournalStore } from '../stores/useJournalStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useWorldStore } from '../stores/useWorldStore';
import { STORY_CRUISE_RULESET_V1 } from '../domain/storyCruiseRules';
import { GAME_CALENDAR_RULESET_V1 } from '../domain/gameClockRules';

type SortKey = 'affinity' | 'charm' | 'cultivation' | 'age';
type SortOrder = 'asc' | 'desc';
type TimeUnit = 'hour' | 'day' | 'month' | 'year';

interface OnScreenNpcPanelProps {
    onToggleInteractionTarget: (name: string) => void;
    onToggleStoryInteractionTarget: (name: string) => void; // 法则归正
}

const OnScreenNpcPanel: React.FC<OnScreenNpcPanelProps> = ({ onToggleInteractionTarget, onToggleStoryInteractionTarget }) => {
    const { storyHistory, isLoading, _setError } = useGameStore();
    
    useCharacterStore(state => state.version);
    const { getProtagonist, getAllCharacters, sanitizeAndCalculateStats } = useCharacterStore.getState();
    const protagonist = getProtagonist();
    const allCharacters = getAllCharacters();

    const storyInteractionTargets = useInteractionStore(state => state.storyInteractionTargets);

    const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female'>('all');
    const [sortConfig, setSortConfig] = useState<{ key: SortKey; order: SortOrder }>({ key: 'affinity', order: 'desc' });
    const [isSortPanelVisible, setIsSortPanelVisible] = useState(false);

    const onScreenNpcs = useMemo(() => {
        if (!storyHistory || storyHistory.length === 0) return [];
        const currentSegment = storyHistory[storyHistory.length - 1];
        const onScreen = currentSegment.charactersInScene || [];
        
        const characterMap = new Map(allCharacters.map(c => [c.name, c]));
        
        return onScreen
            .filter(npcInfo => npcInfo.name !== protagonist?.name)
            .map(npcInfo => {
                let fullChar = characterMap.get(npcInfo.name);
                if (!fullChar) {
                     // 对于场景中新出现的、尚未被追踪的NPC，创建一个临时的、可显示的角色对象
                    fullChar = sanitizeAndCalculateStats({ name: npcInfo.name, gender: npcInfo.gender }, {});
                }
                return fullChar;
            })
            .filter((c): c is Character => !!c);

    }, [storyHistory, protagonist, allCharacters, sanitizeAndCalculateStats]);
    
    const sortedAndFilteredNpcs = useMemo(() => {
        let npcs = [...onScreenNpcs];

        if (genderFilter !== 'all') {
            npcs = npcs.filter(npc => (genderFilter === 'female' && isFemaleSex(npc.gender)) || (genderFilter === 'male' && npc.gender.includes('男')));
        }
        
        npcs.sort((a, b) => {
            let compareA: number | string = 0;
            let compareB: number | string = 0;

            switch (sortConfig.key) {
                case 'affinity':
                    compareA = protagonist?.affinities.find(aff => aff.targetName === a.name)?.affinityValue ?? -101;
                    compareB = protagonist?.affinities.find(aff => aff.targetName === b.name)?.affinityValue ?? -101;
                    break;
                case 'charm':
                    compareA = a.charm;
                    compareB = b.charm;
                    break;
                case 'cultivation':
                    compareA = a.combatStats.cultivationEP;
                    compareB = b.combatStats.cultivationEP;
                    break;
                case 'age':
                    compareA = a.age;
                    compareB = b.age;
                    break;
            }
            if (compareA < compareB) return sortConfig.order === 'asc' ? -1 : 1;
            if (compareA > compareB) return sortConfig.order === 'asc' ? 1 : -1;
            return 0;
        });

        return npcs;
    }, [onScreenNpcs, genderFilter, sortConfig, protagonist]);
    
    const handleInteractClick = (npc: Character) => {
        // Selecting a visible female NPC is a local mode/target action. It must not
        // start an unrelated follow/profile transaction that can race the erotic turn.
        onToggleInteractionTarget(npc.name);
    };
    
    const handleFollowClick = async (npc: Character) => {
        if (npc.isFollowed) {
            await actionHandler.unfollowNpc(npc.name);
        } else {
            await actionHandler.followNewNpc(npc.name, npc.gender);
        }
    }
    
    const getInteractButtonStyle = () => 'bg-pink-300 hover:bg-pink-400 text-white';

    const sortOptions: { key: SortKey; label: string }[] = [ { key: 'affinity', label: '主角好感度' }, { key: 'charm', label: '魅力值' }, { key: 'cultivation', label: '修为等阶' }, { key: 'age', label: '年龄' }, ];

    return (
        <div className="fixed top-[36%] -translate-y-1/2 right-2 z-20 bg-gray-800 bg-opacity-70 backdrop-blur-sm p-3 rounded-lg shadow-lg w-44 max-h-[56vh] overflow-y-auto hide-scrollbar animate-fade-in">
            <h3 className="text-lg font-bold text-indigo-300 mb-3 border-b border-gray-700 pb-2">在场角色</h3>
            
            <div className="flex gap-1 mb-3 relative">
                <button onClick={() => setGenderFilter('all')} className={`flex-1 text-xs py-1 rounded ${genderFilter === 'all' ? 'bg-indigo-500 text-white' : 'bg-gray-600'}`}>全部</button>
                <button onClick={() => setGenderFilter('female')} className={`flex-1 text-xs py-1 rounded ${genderFilter === 'female' ? 'bg-pink-500 text-white' : 'bg-gray-600'}`}>♀</button>
                <button onClick={() => setGenderFilter('male')} className={`flex-1 text-xs py-1 rounded ${genderFilter === 'male' ? 'bg-sky-500 text-white' : 'bg-gray-600'}`}>♂</button>
                <button onClick={() => setIsSortPanelVisible(!isSortPanelVisible)} className="p-1 rounded bg-gray-600">⚙️</button>
                {isSortPanelVisible && (
                    <div className="absolute top-full right-0 mt-1 bg-gray-900 p-2 rounded-md shadow-lg z-10 w-40">
                        <div className="flex justify-around mb-2">
                            <button onClick={() => setSortConfig(c => ({...c, order: 'asc'}))} className={`px-2 py-1 text-xs rounded ${sortConfig.order === 'asc' ? 'bg-indigo-500' : 'bg-gray-700'}`}>升序</button>
                            <button onClick={() => setSortConfig(c => ({...c, order: 'desc'}))} className={`px-2 py-1 text-xs rounded ${sortConfig.order === 'desc' ? 'bg-indigo-500' : 'bg-gray-700'}`}>降序</button>
                        </div>
                        <ul className="space-y-1">
                        {sortOptions.map(opt => ( <li key={opt.key}><button onClick={() => setSortConfig(c => ({...c, key: opt.key}))} className={`w-full text-left px-2 py-1 text-xs rounded ${sortConfig.key === opt.key ? 'bg-indigo-600' : 'hover:bg-gray-700'}`}>{opt.label}</button></li> ))}
                        </ul>
                    </div>
                )}
            </div>

            {sortedAndFilteredNpcs.length === 0 && <p className="text-xs text-gray-500 text-center">当前场景无其他角色。</p>}

            <ul className="space-y-3">
                {sortedAndFilteredNpcs.map(npc => {
                    const isStoryTarget = storyInteractionTargets.includes(npc.name);
                    return (
                        <li key={npc.name} className="flex flex-col items-stretch gap-1 text-sm p-2 bg-gray-900/50 rounded-md">
                            <EditableNameButton initialName={npc.name} gender={npc.gender} onSave={(newName) => actionHandler.renameCharacter(npc.name, newName)} />
                            <div className="grid grid-cols-2 gap-1 mt-1">
                                {isFemaleSex(npc.gender) && <button onClick={() => handleInteractClick(npc)} className={`px-2 py-1 text-white text-xs rounded transition-colors whitespace-nowrap ${getInteractButtonStyle()}`}>情爱交互</button>}
                                <button onClick={() => handleFollowClick(npc)} disabled={isLoading} className={`px-2 py-1 text-white text-xs rounded transition-colors ${npc.isFollowed ? 'bg-gray-600 hover:bg-gray-500' : 'bg-indigo-500 hover:bg-indigo-400'}`}>{npc.isFollowed ? '已关注' : '关注'}</button>
                                <button onClick={() => onToggleStoryInteractionTarget(npc.name)} disabled={useInteractionStore.getState().interactionTargets.length > 0} className={`col-span-2 disabled:opacity-30 disabled:cursor-not-allowed px-2 py-1 text-white text-xs rounded transition-colors whitespace-nowrap ${isStoryTarget ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-gray-700 hover:bg-gray-600'}`}>{isStoryTarget ? '结束互动' : '剧情互动'}</button>
                            </div>
                        </li>
                    )
                })}
            </ul>
        </div>
    );
};

interface InteractionTargetPanelProps {
    onToggleInteractionTarget: (name: string) => void;
}

const InteractionTargetPanel: React.FC<InteractionTargetPanelProps> = ({ onToggleInteractionTarget }) => {
    useCharacterStore(state => state.version);
    const { getAllCharacters } = useCharacterStore.getState();
    const allCharacters = getAllCharacters();

    const interactionTargets = useInteractionStore(state => state.interactionTargets);
    const getCard = useEroticStatusStore(state => state.getCard);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [statusOpen, setStatusOpen] = useState(false);
    
    const targets = useMemo(() => {
        return allCharacters.filter(npc => interactionTargets.includes(npc.name) && isFemaleSex(npc.gender));
    }, [allCharacters, interactionTargets]);

    useEffect(() => {
        setCurrentIndex(0);
        setStatusOpen(false);
    }, [targets.length]);

    if (targets.length === 0) {
        return null;
    }

    const handlePrev = () => setCurrentIndex(prev => (prev === 0 ? targets.length - 1 : prev - 1));
    const handleNext = () => setCurrentIndex(prev => (prev === targets.length - 1 ? 0 : prev + 1));
    
    const currentNpc = targets[currentIndex];
    if (!currentNpc) return null;

    const getInteractButtonStyle = () => 'bg-pink-500 hover:bg-pink-600 text-white';
    const behaviorProfile = buildCharacterBehaviorProfile(currentNpc);
    const card = getCard(currentNpc.name) || createEmptyEroticCard(currentNpc.name, {
        appearance: behaviorProfile.description,
        personality: behaviorProfile.personalityTraitsText,
    });

    return (
        <>
        <div
            className="fixed top-[40%] -translate-y-1/2 left-2 z-20 bg-gray-800 bg-opacity-70 backdrop-blur-sm p-3 rounded-lg shadow-lg max-h-[56vh] overflow-y-auto hide-scrollbar animate-fade-in"
            style={{ width: 'max(8px, calc((100vw - 64rem) / 2 - 8px))' }}
        >
            <div className="flex justify-between items-center mb-3 border-b border-gray-700 pb-2">
                <h3 className="text-lg font-bold text-purple-300">情爱交互目标</h3>
                {targets.length > 1 && (
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-mono bg-white text-pink-500 px-2 py-0.5 rounded-sm">{currentIndex + 1} / {targets.length}</span>
                        <button onClick={handlePrev} className="bg-white/80 hover:bg-white text-black rounded-full w-5 h-5 flex items-center justify-center p-0">&lt;</button>
                        <button onClick={handleNext} className="bg-white/80 hover:bg-white text-black rounded-full w-5 h-5 flex items-center justify-center p-0">&gt;</button>
                    </div>
                )}
            </div>
            <ul className="space-y-3">
                <li key={currentNpc.name} className="flex flex-col items-stretch gap-2 text-sm">
                    {currentNpc.fullBodyPortraitUrl && ( <div className="w-full aspect-[9/16] bg-gray-900 rounded-md overflow-hidden"> <img src={currentNpc.fullBodyPortraitUrl} alt={currentNpc.name} className="w-full h-full object-cover" /> </div> )}
                    <EditableNameButton initialName={currentNpc.name} gender={currentNpc.gender} onSave={(newName) => actionHandler.renameCharacter(currentNpc.name, newName)} />
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={() => setStatusOpen(true)}
                            className="flex-1 px-2 py-1 text-xs rounded transition-colors whitespace-nowrap bg-pink-800/90 text-white hover:bg-pink-700"
                        >
                            性爱状态
                        </button>
                        <button
                            type="button"
                            onClick={async () => {
                                await actionHandler.refreshEroticStatusCard(currentNpc.name);
                                setStatusOpen(true);
                            }}
                            className="flex-1 px-2 py-1 text-xs rounded transition-colors whitespace-nowrap bg-pink-900/90 text-white hover:bg-pink-800"
                            title="根据人物面板与当前剧情刷新"
                        >
                            更新
                        </button>
                    </div>
                    <button onClick={() => onToggleInteractionTarget(currentNpc.name)} className={`w-full px-2 py-1 text-xs rounded transition-colors whitespace-nowrap ${getInteractButtonStyle()}`}>结束互动</button>
                </li>
            </ul>
        </div>
        {statusOpen && (
            <EroticStatusModal
                card={card}
                age={currentNpc.age}
                gender={currentNpc.gender}
                onClose={() => setStatusOpen(false)}
            />
        )}
        </>
    );
}

const GameScreen: React.FC = () => {
    const speechGenerationBySegment = useSyncExternalStore(
        subscribeSpeechGeneration,
        getSpeechGenerationSnapshot,
        getSpeechGenerationSnapshot,
    );
    const { storyHistory, isLoading, loadingMessage, goBack, canGoBack, isStoryCruising, _setStoryCruising } = useGameStore();
    const protagonist = useCharacterStore(state => { state.version; return state.getProtagonist(); });
    const { interactionTargets, toggleInteractionTarget, storyInteractionTargets, toggleStoryInteractionTarget, quickInteractButtons, updateQuickInteractButtons, eroticVideos, handleInteractionAction, toggleEroticCollection, collectAudio, setRandomEroticBg } = useInteractionStore();
    const { isCharacterScreenVisible, toggleCharacterScreen, isSocialGraphVisible, toggleSocialGraph, socialGraphSubjectCharacterId, socialGraphSubjectName, characterScreenInitialCharacterId, characterScreenInitialName, setCharacterScreenInitialTarget, setSocialGraphSubject, clearCharacterScreenInitialTarget } = useSettingsStore();
    const { getTrackedGoal } = useJournalStore();
    const { worldEvents } = useWorldStore();

    const [storyPrompt, setStoryPrompt] = useState('');
    const [interactionPrompt, setInteractionPrompt] = useState('');
    const [storyGenerateText, setStoryGenerateText] = useState(true);
    const [interactionGenerateText, setInteractionGenerateText] = useState(true);
    const [timeValue, setTimeValue] = useState(1);
    const [timeUnit, setTimeUnit] = useState<TimeUnit>('day');
    const [isHalted, setIsHalted] = useState(false);

    const [isSettingsModalVisible, setIsSettingsModalVisible] = useState(false);
    const [isTechniqueLibraryVisible, setIsTechniqueLibraryVisible] = useState(false);
    const [isInventoryVisible, setIsInventoryVisible] = useState(false);
    const [isChronicleVisible, setIsChronicleVisible] = useState(false);
    const [isJournalVisible, setIsJournalVisible] = useState(false);
    const [isFactionVisible, setIsFactionVisible] = useState(false);
    const [isEroticPactVisible, setIsEroticPactVisible] = useState(false);
    const [isEroticInteractPanelVisible, setIsEroticInteractPanelVisible] = useState(false);
    const [isStoryInteractPanelVisible, setIsStoryInteractPanelVisible] = useState(true); // Default to visible

    const endOfHistoryRef = useRef<HTMLDivElement>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    
    const { isVisionSyncEnabled, toggleVisionSync } = useEroticVideoPlaybackStore();

    const isInteracting = interactionTargets.length > 0;
    const lastSegment = storyHistory[storyHistory.length - 1];
    const prevLastSegmentId = useRef<string | null>(null);

    useEffect(() => {
        endOfHistoryRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [storyHistory.length]);

    useEffect(() => {
        // Selecting a female NPC's erotic action button enters erotic mode immediately.
        // Multiple targets remain additive; removing the last target exits the mode.
        setIsEroticInteractPanelVisible(interactionTargets.length > 0);
    }, [interactionTargets.length]);

    useEffect(() => {
        if (isInteracting && lastSegment?.isInteractionSegment && lastSegment.id !== prevLastSegmentId.current) {
            setRandomEroticBg();
            prevLastSegmentId.current = lastSegment.id;
        }
    }, [isInteracting, lastSegment?.id, lastSegment?.isInteractionSegment, setRandomEroticBg]);


    const eroticActionInFlightRef = useRef(false);
    const runEroticAction = (
        prompt: string,
        generateText: boolean,
        hoursToAdvance: number,
        source: 'erotic-main-input' | 'erotic-quick-choice' = 'erotic-main-input',
    ) => {
        const targets = useInteractionStore.getState().interactionTargets;
        if (targets.length === 0) {
            useGameStore.getState()._setError('请先选择女性 NPC 情爱交互目标。');
            return Promise.resolve(false);
        }
        // Every explicit UI confirmation owns its video trigger. This happens
        // before checking AI-dispatch availability, so an older pending AI turn
        // can never suppress, delay, or decide local video playback.
        try {
            useEroticVideoPlaybackStore.getState().triggerEroticVideoFromUi(
                prompt, targets, useInteractionStore.getState().eroticVideos,
            );
        } catch (videoError) {
            console.error('本地情爱视频启动失败；AI 交互仍独立继续', videoError);
            useGameStore.getState()._setError('本地情爱视频启动失败；文本交互仍将继续。');
        }
        // The AI/game side still permits only one authoritative turn at a time.
        // This guard intentionally applies only to dispatch, never to the video.
        if (eroticActionInFlightRef.current) return Promise.resolve(false);
        eroticActionInFlightRef.current = true;
        try {
            return handleInteractionAction(prompt, generateText, hoursToAdvance, source)
                .finally(() => { eroticActionInFlightRef.current = false; });
        } catch (error) {
            eroticActionInFlightRef.current = false;
            throw error;
        }
    };

    const getHoursFromInput = (): number => {
        if (isHalted) return 0;
        const val = timeValue > 0 ? timeValue : 1;
        switch (timeUnit) {
            case 'hour': return val;
            case 'day': return val * 24;
            case 'month': return val * GAME_CALENDAR_RULESET_V1.hoursPerMonth; // Simplified
            case 'year': return val * GAME_CALENDAR_RULESET_V1.hoursPerYear; // Simplified
            default: return 0;
        }
    };

    const handleStoryAction = (prompt: string, hoursToAdvance: number, source: 'main-input' | 'story-quick-choice' = 'main-input') => {
        const trackedGoal = getTrackedGoal();
        actionHandler.dispatchGameAction({ mode: 'story', source, prompt, generateText: storyGenerateText, hoursToAdvance, trackedGoal });
    };

    const handleStorySubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (storyPrompt.trim()) {
            handleStoryAction(storyPrompt.trim(), getHoursFromInput());
            setStoryPrompt('');
        }
    };
    
    const handleInteractionSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (interactionPrompt.trim()) {
            runEroticAction(interactionPrompt.trim(), interactionGenerateText, getHoursFromInput());
            setInteractionPrompt('');
        }
    };

    const handleCruiseClick = () => {
        if (isStoryCruising) {
            _setStoryCruising(false); // Preserve the existing cruise interrupt control.
            return;
        }
        if (!storyPrompt.trim()) return;
        const cruiseHours = getHoursFromInput();
        if (!Number.isSafeInteger(cruiseHours) || cruiseHours <= 0
            || cruiseHours > STORY_CRUISE_RULESET_V1.maxDurationHours) {
            useGameStore.getState()._setError(
                `巡航需要正整数时间，范围为 1 小时至 ${STORY_CRUISE_RULESET_V1.maxDurationYears} 个游戏年；“驻足”时请先恢复时间流动。`,
            );
            return;
        }
        actionHandler.dispatchGameAction({
            mode: 'story',
            actionKind: 'story-cruise',
            source: 'story-cruise',
            prompt: storyPrompt.trim(),
            generateText: true,
            hoursToAdvance: cruiseHours,
            trackedGoal: getTrackedGoal(),
        });
        setStoryPrompt('');
    };

    const playAudio = (audioUrl: string) => {
        if (audioRef.current) { audioRef.current.pause(); }
        const audio = new Audio(audioUrl);
        audioRef.current = audio;
        audio.play().catch(e => console.error("Audio playback failed:", e));
    };

    const hasStoryChoices = (lastSegment?.choices || []).length > 0;
    const hasEroticChoices = !!lastSegment?.isInteractionSegment && (lastSegment?.interactionChoices || []).length > 0;
    const hasChoices = hasStoryChoices || hasEroticChoices;

    return (
        <>
            <div className="fixed top-4 left-4 z-30 flex gap-2 flex-wrap">
                 <button onClick={toggleCharacterScreen} className="bg-gray-800 bg-opacity-70 backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-purple-600 transition-colors text-sm">人物</button>
                <button onClick={() => setIsInventoryVisible(true)} className="bg-gray-800 bg-opacity-70 backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-yellow-600 transition-colors text-sm">物品</button>
                 <button onClick={() => setIsFactionVisible(true)} className="bg-gray-800 bg-opacity-70 backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-green-600 transition-colors text-sm">势力</button>
                <button onClick={() => setIsTechniqueLibraryVisible(true)} className="bg-gray-800 bg-opacity-70 backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-amber-600 transition-colors text-sm">功法库</button>
                 <button onClick={() => setIsJournalVisible(true)} className="bg-gray-800 bg-opacity-70 backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-blue-600 transition-colors text-sm">日志</button>
                <button onClick={() => setIsChronicleVisible(true)} className="bg-gray-800 bg-opacity-70 backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-teal-600 transition-colors text-sm">大事记</button>
                <button onClick={toggleEroticCollection} className="bg-gray-800 bg-opacity-70 backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-pink-600 transition-colors text-sm">情爱集</button>
                <button onClick={() => setIsSettingsModalVisible(true)} className="bg-gray-800 bg-opacity-70 backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-gray-600 transition-colors text-sm">设置</button>
                 <button onClick={goBack} disabled={!canGoBack || isLoading} className="bg-gray-800 bg-opacity-70 backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-indigo-600 transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed">返回上一步</button>
                 <button onClick={() => { useEroticVideoPlaybackStore.getState().resetPlayback(); void actionHandler.restartGame(); }} className="bg-gray-800 bg-opacity-70 backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-red-600 transition-colors text-sm">重新开始</button>
            </div>

            <div className="fixed bottom-4 right-4 z-30 flex gap-2 flex-wrap">
                 <button onClick={() => { setSocialGraphSubject(null, null); toggleSocialGraph(); }} className="bg-gray-800 bg-opacity-70 backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-cyan-600 transition-colors text-sm">人际交际</button>
                 <button onClick={() => setIsStoryInteractPanelVisible(v => !v)} disabled={isInteracting} className={`backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-gray-600 transition-colors text-sm disabled:opacity-40 disabled:cursor-not-allowed ${isStoryInteractPanelVisible ? 'bg-indigo-700' : 'bg-gray-700'}`}>剧情互动</button>
            </div>
            
            <div className="fixed bottom-4 left-4 z-30 flex gap-2 flex-wrap">
                 <button onClick={() => setIsEroticPactVisible(v => !v)} className="bg-pink-900/70 backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-pink-700 transition-colors text-sm">情爱关系</button>
                 <button onClick={() => setIsEroticInteractPanelVisible(v => !v)} className="bg-pink-900/70 backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-pink-700 transition-colors text-sm">情爱交互</button>
            </div>

            <InteractionTargetPanel onToggleInteractionTarget={toggleInteractionTarget} />
            <OnScreenNpcPanel onToggleInteractionTarget={toggleInteractionTarget} onToggleStoryInteractionTarget={toggleStoryInteractionTarget} />
            <EroticPactPanel isVisible={isEroticPactVisible} />
            <EroticShortcutPanel isVisible={isEroticInteractPanelVisible} />
            <StoryInteractionPanel isVisible={isStoryInteractPanelVisible} isEroticMode={isInteracting} />

            <div className="w-full">
                <div className="space-y-12 mb-8">
                    {storyHistory.map((segment, index) => (
                        <div key={segment.id} ref={index === storyHistory.length - 1 ? endOfHistoryRef : null} className="animate-fade-in">
                            <div className="w-full flex justify-end pr-1"> <span className="text-sm text-gray-400">{index + 1} / {storyHistory.length}</span> </div>
                            <div className={`w-full p-6 rounded-lg shadow-xl relative z-10 mt-2 transition-colors duration-500 ${segment.isInteractionSegment ? 'bg-black/60 backdrop-blur-sm' : 'bg-gray-800/70 backdrop-blur-sm'}`}>
                                <div className="flex items-start gap-4">
                                    {segment.isInteractionSegment && segment.audioUrl && (
                                        <div className="flex-shrink-0 flex flex-col items-center gap-2">
                                            <button onClick={() => playAudio(segment.audioUrl!)} className="text-indigo-400 hover:text-indigo-300 transition-colors" title="播放语音"> <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7" viewBox="0 0 20 20" fill="currentColor"> <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" /> </svg> </button>
                                            <button onClick={() => collectAudio(segment.audioUrl!, segment.story.substring(0, 20))} className="text-gray-400 hover:text-pink-400 transition-colors" title="收藏语音"> <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor"> <path d="M5 4a2 2 0 012-2h6a2 2 0 012 2v14l-5-2.5L5 18V4z" /> </svg> </button>
                                        </div>
                                    )}
                                    <StreamingText text={segment.story} isStreaming={index === storyHistory.length - 1 && !isLoading} className={segment.isInteractionSegment ? 'text-pink-100' : 'text-gray-200'} />
                                </div>
                                {segment.groundingChunks && segment.groundingChunks.length > 0 && (
                                    <div className="pt-4 mt-4 border-t border-gray-700">
                                        <h4 className="text-sm font-semibold text-gray-400 mb-2">参考来源:</h4>
                                        <ul className="list-disc list-inside space-y-1"> {segment.groundingChunks.map((chunk, chunkIndex) => ( chunk.web && ( <li key={chunkIndex} className="text-xs"> <a href={chunk.web.uri} target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline"> {chunk.web.title || chunk.web.uri} </a> </li> ) ))} </ul>
                                    </div>
                                )}
                                {segment.isInteractionSegment && (
                                    <div className="mt-3 flex flex-wrap items-center gap-3">
                                        {speechGenerationBySegment[segment.id]?.status === 'generating' && (
                                            <div className="inline-flex items-center gap-2 text-xs text-amber-300" role="status" aria-live="polite">
                                                <span className="inline-block h-3.5 w-3.5 rounded-full border-2 border-amber-300 border-t-transparent animate-spin" />
                                                <span>语音生成中…</span>
                                            </div>
                                        )}
                                        {speechGenerationBySegment[segment.id]?.status === 'failed' && (
                                            <span className="max-w-full break-words text-xs text-red-300" role="alert">
                                                {segment.audioUrl ? '重新生成失败，原语音已保留：' : '语音生成失败：'}{speechGenerationBySegment[segment.id]?.message}
                                            </span>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (audioRef.current && segment.audioUrl && audioRef.current.src === segment.audioUrl) {
                                                    audioRef.current.pause();
                                                }
                                                void actionHandler.regenerateEroticSpeechForSegment(segment.id);
                                            }}
                                            disabled={speechGenerationBySegment[segment.id]?.status === 'generating'}
                                            className="inline-flex items-center gap-1 rounded-md border border-pink-500/50 bg-pink-950/40 px-2 py-1 text-xs text-pink-200 hover:bg-pink-900/70 hover:text-white transition-colors disabled:cursor-wait disabled:opacity-60"
                                            title="使用当前已保存的语音服务商、模型和音色重新生成本段语音；不会重新生成剧情文本"
                                            aria-label="重新生成这段情爱互动文本的语音"
                                        >
                                            {speechGenerationBySegment[segment.id]?.status === 'generating' ? '正在生成语音…' : '重新生成语音'}
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
            
            <div className="w-full mt-4">
                {isLoading && !isStoryCruising ? ( <LoadingIndicator message={loadingMessage} soft={isInteracting} /> ) : (
                    <div className="space-y-4">
                        {hasChoices && !isStoryCruising && (
                             <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
                                 <div aria-hidden="true" />
                                 <div className={`flex flex-col gap-2 ${isInteracting ? 'opacity-35 pointer-events-none' : ''}`}> {(lastSegment?.choices || []).map((choice, choiceIndex) => ( <button key={choiceIndex} onClick={() => handleStoryAction(choice, 1, 'story-quick-choice')} disabled={isInteracting} className={`w-full text-left p-3 bg-gray-900/50 border border-gray-700 rounded-md hover:bg-indigo-500 hover:border-indigo-500 transition-colors text-sm animate-fade-in-up delay-${(choiceIndex + 1) * 100}`}> {choice} </button> ))} </div>
                             </div>
                        )}
                       
                        {isInteracting && lastSegment?.isInteractionSegment && (lastSegment.interactionChoices || []).length > 0 && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2" aria-label="情爱场景 AI 推荐选项">
                                <div className="md:col-span-1 flex flex-col gap-2">
                                    <div className="text-xs text-pink-300/90 font-semibold">本轮情爱场景推荐</div>
                                    {(lastSegment.interactionChoices || []).slice(0, 3).map((choice, idx) => (
                                        <button key={`erotic-recommendation-${lastSegment.id}-${idx}`} type="button"
                                            onClick={() => runEroticAction(choice, true, 1, 'erotic-quick-choice')}
                                            disabled={isLoading}
                                            className="w-full text-left p-2 bg-pink-950/50 border border-pink-800/70 rounded-md hover:bg-pink-800/70 transition-colors text-sm disabled:opacity-50">
                                            {choice}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 items-end">
                            <div className="flex flex-col gap-2">
                                <div className="flex gap-4 items-end">
                                    <div className="flex flex-col gap-2 items-center flex-shrink-0" style={{ marginLeft: '25px' }}>
                                        <label className="flex items-center space-x-2 cursor-pointer text-sm text-gray-300 whitespace-nowrap">
                                            <input type="checkbox" checked={isVisionSyncEnabled} onChange={toggleVisionSync} className="form-checkbox h-4 w-4 text-pink-500 bg-gray-800 border-gray-600 rounded focus:ring-pink-500" />
                                            <span>情爱视觉同步</span>
                                        </label>
                                    </div>
                                    <QuickInteractPanel buttons={quickInteractButtons} onUpdate={updateQuickInteractButtons} onInteract={(prompt) => runEroticAction(prompt, interactionGenerateText, 1, 'erotic-quick-choice')} isInteracting={isInteracting} />
                                    <form onSubmit={handleInteractionSubmit} className="flex-grow"> <textarea rows={2} value={interactionPrompt} onChange={(e) => setInteractionPrompt(e.target.value)} placeholder={isInteracting ? "输入你的互动行为..." : "请先选择互动目标"} disabled={!isInteracting} className="w-full bg-gray-900/70 border border-gray-700 rounded-md p-3 text-gray-200 focus:ring-2 focus:ring-purple-500 transition disabled:bg-gray-800 disabled:cursor-not-allowed" /> </form>
                                </div>
                                <div className="flex items-center justify-between gap-4">
                                     <label className="flex items-center space-x-2 cursor-pointer text-sm text-gray-300 whitespace-nowrap"> <input type="checkbox" checked={interactionGenerateText} onChange={(e) => setInteractionGenerateText(e.target.checked)} className="form-checkbox h-4 w-4 text-purple-500 bg-gray-800 border-gray-600 rounded focus:ring-purple-500" /> <span>生成文本</span> </label>
                                    <button type="submit" onClick={handleInteractionSubmit} disabled={!interactionPrompt.trim() || !isInteracting} className="w-full text-center py-2 px-4 bg-purple-600 text-white rounded-md hover:bg-purple-700 disabled:opacity-50 transition-colors text-sm"> 执行互动 </button>
                                </div>
                            </div>

                             <form onSubmit={handleStorySubmit} className={`flex flex-col gap-2 relative ${isInteracting ? 'opacity-50 pointer-events-none select-none' : ''}`}>
                                {isInteracting && <div aria-hidden="true" className="absolute inset-0 z-20 rounded-md bg-white/25 pointer-events-auto" />}
                                {isStoryCruising && (
                                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm z-10 flex items-center justify-center rounded-md cursor-not-allowed">
                                        <p className="text-white text-lg animate-pulse">{loadingMessage}</p>
                                    </div>
                                )}
                                <textarea rows={3} value={storyPrompt} onChange={(e) => setStoryPrompt(e.target.value)} disabled={isStoryCruising || isInteracting} placeholder={storyGenerateText ? (storyInteractionTargets.length > 0 ? `对 ${storyInteractionTargets.join(', ')} ...` : "输入你想让剧情发生的事...") : "输入系统指令 (如: 前往新的国度 '云垂')"} className="w-full bg-gray-900/70 border border-gray-700 rounded-md p-3 text-gray-200 focus:ring-2 focus:ring-indigo-500 transition disabled:bg-gray-800 disabled:cursor-not-allowed" />
                                <div className="flex items-center justify-between gap-2">
                                     <label className="flex items-center space-x-2 cursor-pointer text-sm text-gray-300 whitespace-nowrap"> <input type="checkbox" checked={storyGenerateText} onChange={(e) => setStoryGenerateText(e.target.checked)} disabled={isStoryCruising || isInteracting} className="form-checkbox h-4 w-4 text-indigo-500 bg-gray-800 border-gray-600 rounded focus:ring-indigo-500" /> <span>生成文本</span> </label>
                                    <div className="flex items-center gap-2 text-sm text-gray-300">
                                        <label>时间流速:</label>
                                        <label className="flex items-center gap-1 cursor-pointer"> <input type="checkbox" checked={isHalted} onChange={(e) => setIsHalted(e.target.checked)} disabled={isStoryCruising || isInteracting} className="form-checkbox h-4 w-4 text-indigo-500 bg-gray-800 border-gray-600 rounded" /> 驻足 </label>
                                        <input type="number" value={timeValue} onChange={(e) => setTimeValue(Math.max(1, parseInt(e.target.value, 10) || 1))} disabled={isHalted || isStoryCruising || isInteracting} className="w-16 bg-gray-700 border border-gray-600 rounded-md py-1 px-2 text-sm text-white focus:ring-1 focus:ring-indigo-500 disabled:opacity-50" />
                                        <select value={timeUnit} onChange={(e) => setTimeUnit(e.target.value as TimeUnit)} disabled={isHalted || isStoryCruising || isInteracting} className="bg-gray-700 border border-gray-600 rounded-md py-1 px-2 text-sm text-white focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"> <option value="hour">小时</option> <option value="day">日</option> <option value="month">月</option> <option value="year">年</option> </select>
                                    </div>
                                    <button type="submit" disabled={!storyPrompt.trim() || isStoryCruising || isInteracting} className="flex-grow text-center py-2 px-4 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50 transition-colors text-sm"> 执行 </button>
                                    <button type="button" onClick={handleCruiseClick} disabled={isInteracting || isHalted || (!isStoryCruising && !storyPrompt.trim())} className={`py-2 px-4 text-white rounded-md transition-colors text-sm ${isStoryCruising ? 'bg-red-600 hover:bg-red-700' : 'bg-teal-600 hover:bg-teal-700 disabled:opacity-50'}`}>
                                        {isStoryCruising ? '❚❚ 暂停' : '▶ 巡航'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>

            {isCharacterScreenVisible && protagonist && (
                <CharacterScreen
                    onClose={() => { clearCharacterScreenInitialTarget(); toggleCharacterScreen(); }}
                    initialSelectedCharacterId={characterScreenInitialCharacterId}
                    initialSelectedName={characterScreenInitialName}
                />
            )}
            {isInventoryVisible && ( <InventoryScreen onClose={() => setIsInventoryVisible(false)} /> )}
            {isChronicleVisible && ( <ChronicleScreen events={worldEvents} onClose={() => setIsChronicleVisible(false)} /> )}
            {isJournalVisible && ( <JournalScreen onClose={() => setIsJournalVisible(false)} /> )}
            {isFactionVisible && ( <FactionScreen onClose={() => setIsFactionVisible(false)} /> )}
            {isSettingsModalVisible && ( <SettingsModal onClose={() => setIsSettingsModalVisible(false)} /> )}
            {isTechniqueLibraryVisible && <TechniqueLibraryPanel onClose={() => setIsTechniqueLibraryVisible(false)} />}
            {isSocialGraphVisible && (
                <SocialGraphScreen
                    onClose={() => { setSocialGraphSubject(null, null); toggleSocialGraph(); }}
                    subjectCharacterId={socialGraphSubjectCharacterId}
                    subjectName={socialGraphSubjectName}
                    onSelectCharacter={(characterId, characterName) => {
                        setCharacterScreenInitialTarget(characterId, characterName);
                        setSocialGraphSubject(null, null);
                        toggleSocialGraph();
                        toggleCharacterScreen();
                    }}
                />
            )}
        </>
    );
};

export default GameScreen;