
import React, { useEffect, useState } from 'react';
import { GamePhase } from './types';
import SetupScreen from './components/SetupScreen';
import GameScreen from './components/GameScreen';
import LoadingIndicator from './components/LoadingIndicator';
import ErrorMessage from './components/ErrorMessage';
import EroticCollectionModal from './components/EroticCollectionModal';
import VideoPlayer from './components/VideoPlayer';
import GameTimeDisplay from './components/GameTimeDisplay'; // 引入新组件

import { useGameStore } from './stores/useGameStore';
import { useInteractionStore } from './stores/useInteractionStore';
import { useEroticVideoPlaybackStore } from './stores/useEroticVideoPlaybackStore';
import { useCharacterStore } from './stores/useCharacterStore';
import { useInventoryStore } from './stores/useInventoryStore';
import { useCharacterInventoryStore } from './stores/useCharacterInventoryStore';
import { useSystemInventoryStore } from './stores/useSystemInventoryStore';
import { useWorldStore } from './stores/useWorldStore';
import { useRelationStore } from './stores/useRelationStore';
import { useJournalStore } from './stores/useJournalStore';
import { useEroticStatusStore } from './stores/useEroticStatusStore';
import { useSettingsStore } from './stores/useSettingsStore';
import { useTurnHistoryStore } from './stores/useTurnHistoryStore';
import { useLcseRuntimeStore } from './stores/useLcseRuntimeStore';
import { useStoryArchiveStore, hydrateStoryArchiveStore } from './stores/useStoryArchiveStore';
import { ensureProfessionHireAdapterRegistered } from './domain/lcse/professionHireAdapter';
import { reconcileLcseRuntimeRuns } from './services/lcse/kernel';
import { recoverInterruptedTurnTransaction } from './services/turnTransaction';
import { recoverCharacterImageOperations, reconcileCharacterImageOwnership } from './services/characterImageService';
import { hydrateDomainEventJournal } from './services/domainEventJournal';
import { createStartupRecoveryArchive, importValidatedSaveFromRecovery, resetGameSaveDataAfterRecoveryArchive } from './services/persistentStorage';
import { migrateLegacyCharacterInventoryOwnership } from './services/characterIdentityMigrationService';
import { createSingleFlightInitialization } from './services/startupInitializationGate';

// Startup recovery mutates/reconciles durable journals and snapshots. App is
// rendered under React.StrictMode, so its mount effect must be single-flight.
// Keep a rejected promise until reload: retrying a partially failed recovery
// in the same page could race the original recovery writes.
const runStartupInitializationOnce = createSingleFlightInitialization<void>();

const App: React.FC = () => {
    const [startupReady, setStartupReady] = useState(false);
    const [startupRecoveryBlocked, setStartupRecoveryBlocked] = useState(false);
    const [recoveryActionBusy, setRecoveryActionBusy] = useState(false);
    const [recoveryArchiveChecksum, setRecoveryArchiveChecksum] = useState<string | null>(null);
    const [recoveryActionError, setRecoveryActionError] = useState<string | null>(null);
    const { 
        gamePhase, 
        storyHistory, 
        isLoading, 
        loadingMessage, 
        error, 
        clearError, 
        _loadGame, // Renamed to internal
    } = useGameStore();

    const {
        eroticVideos,
        eroticAudios,
        eroticImages,
        isEroticCollectionVisible,
        toggleEroticCollection,
        loadMedia,
        eroticBgUrl,
    } = useInteractionStore();

    const { isVideoPlayerVisible, currentVideoUrl, handleVideoEnded, closeVideoPlayer } = useEroticVideoPlaybackStore();

    const { _loadCharacterPortraits } = useCharacterStore();
    
    useEffect(() => {
        const waitForHydration = (store: any): Promise<void> => {
            const persistApi = store?.persist;
            if (!persistApi?.hasHydrated || persistApi.hasHydrated()) return Promise.resolve();
            return new Promise(resolve => {
                let unsubscribe: (() => void) | undefined;
                const onFinish = () => {
                    unsubscribe?.();
                    resolve();
                };
                unsubscribe = persistApi.onFinishHydration(onFinish);
                // Handle stores that finish hydration between the initial check and subscription.
                if (persistApi.hasHydrated()) onFinish();
            });
        };
        const initializeApp = async () => {
            // Recover one interrupted or partially restored turn only after every participating store is hydrated.
            await Promise.all([
                waitForHydration(useGameStore),
                waitForHydration(useCharacterStore),
                waitForHydration(useInventoryStore),
                waitForHydration(useCharacterInventoryStore),
                waitForHydration(useSystemInventoryStore),
                waitForHydration(useWorldStore),
                waitForHydration(useRelationStore),
                waitForHydration(useJournalStore),
                waitForHydration(useEroticStatusStore),
                waitForHydration(useSettingsStore),
                waitForHydration(useInteractionStore),
                waitForHydration(useTurnHistoryStore),
                waitForHydration(useLcseRuntimeStore),
                waitForHydration(useStoryArchiveStore),
            ]);
            const lcseHydrationError = useLcseRuntimeStore.getState().hydrationError;
            if (lcseHydrationError) throw new Error(lcseHydrationError);
            await hydrateStoryArchiveStore();
            const storyArchiveHydrationError = useStoryArchiveStore.getState().hydrationError;
            if (storyArchiveHydrationError) throw new Error(storyArchiveHydrationError);
            await hydrateDomainEventJournal();
            await recoverInterruptedTurnTransaction();
            ensureProfessionHireAdapterRegistered();
            await reconcileLcseRuntimeRuns();
            const identityMigration = await migrateLegacyCharacterInventoryOwnership();
            if (identityMigration.migratedKeys > 0) console.info('[startup] migrated legacy character inventory owner keys', identityMigration);
            const mediaRecovery = await recoverCharacterImageOperations(useCharacterStore.getState().getAllCharacters());
            if (mediaRecovery.pending > 0) {
                // Do not hydrate portraits from an unresolved journal: a staged but
                // uncommitted same-name image could otherwise become visible.
                throw new Error(`${mediaRecovery.pending} 条角色图片恢复日志无法根据稳定身份与实体版本安全判定；已阻止启动，避免展示或继承未提交图片。`);
            }
            const mediaOwnership = await reconcileCharacterImageOwnership(useCharacterStore.getState().getAllCharacters());
            if (mediaOwnership.removed || mediaOwnership.migrated) {
                console.info('[startup] character-image ownership reconciled', mediaOwnership);
            }
            try { await loadMedia(); } catch (error) { console.warn('[startup] media library failed to load; authoritative game state remains available', error); }
            _loadGame();
            // One-time compatibility seed only when the active generation is truly empty.
            // A SETUP phase or an empty 80-scene GameStore window is not authority to erase
            // an independent historical transcript. World resets switch generations inside
            // their own recoverable transaction instead.
            if (useStoryArchiveStore.getState().cursor === 0 && useGameStore.getState().storyHistory.length) {
                await useStoryArchiveStore.getState().appendSegments(useGameStore.getState().storyHistory, {
                    worldTimeHours: useGameStore.getState().gameTimeInHours,
                    worldVersion: useGameStore.getState().worldVersion || 0,
                    mode: 'story',
                    sourceTransactionId: 'legacy-retained-story-history-seed',
                });
            }
            try { await _loadCharacterPortraits(); } catch (error) { console.warn('[startup] character portraits failed to reload; authoritative character data remains available', error); }
        };
        runStartupInitializationOnce(initializeApp).then(() => {
            setStartupReady(true);
        }).catch(error => {
            const message = error instanceof Error ? error.message : String(error);
            setStartupRecoveryBlocked(true);
            useGameStore.getState()._setLoading(false);
            useGameStore.getState()._setError(`启动恢复检查失败，已锁定游戏写入，避免覆盖或重复执行存档数据。请先恢复有效存档/事件日志后再继续。\n${message}`);
            console.error('[startup-recovery] initialization blocked to protect canonical state', error);
        });
    }, [loadMedia, _loadGame, _loadCharacterPortraits]);


    const exportStartupRecoveryArchive = async () => {
        if (recoveryActionBusy) return;
        setRecoveryActionBusy(true);
        setRecoveryActionError(null);
        try {
            const archive = await createStartupRecoveryArchive();
            const blob = new Blob([archive.content], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = archive.fileName;
            anchor.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
            setRecoveryArchiveChecksum(archive.checksum);
        } catch (error) {
            setRecoveryActionError(error instanceof Error ? error.message : String(error));
            setRecoveryArchiveChecksum(null);
        } finally { setRecoveryActionBusy(false); }
    };

    const importSaveAfterRecoveryArchive = async (file: File) => {
        if (recoveryActionBusy || !recoveryArchiveChecksum) return;
        const confirmed = window.confirm('将使用你选择的有效存档恢复游戏，并替换当前故障状态。原始故障现场 JSON 会先按导出校验值独立保留在 IndexedDB 中；不会执行 V20.51 模板重置。确认继续？');
        if (!confirmed) return;
        setRecoveryActionBusy(true);
        setRecoveryActionError(null);
        try {
            await importValidatedSaveFromRecovery(file, recoveryArchiveChecksum);
            window.location.reload();
        } catch (error) {
            setRecoveryActionError(error instanceof Error ? error.message : String(error));
            setRecoveryActionBusy(false);
        }
    };

    const resetGameAfterRecoveryArchive = async () => {
        if (recoveryActionBusy || !recoveryArchiveChecksum) return;
        const confirmed = window.confirm('这将只清理游戏存档键和损坏事件日志隔离副本，并保留刚刚导出的故障现场备份、游戏设置/API 配置和独立媒体库。此操作会建立 IndexedDB 删除标记，旧 localStorage 镜像不会复活。确定继续？');
        if (!confirmed) return;
        setRecoveryActionBusy(true);
        setRecoveryActionError(null);
        try {
            await resetGameSaveDataAfterRecoveryArchive(recoveryArchiveChecksum);
            window.location.reload();
        } catch (error) {
            setRecoveryActionError(error instanceof Error ? error.message : String(error));
            setRecoveryArchiveChecksum(null);
            setRecoveryActionBusy(false);
        }
    };


    const renderContent = () => {
        if (startupRecoveryBlocked) {
            return (
                <div className="w-full max-w-3xl mx-auto rounded-lg border border-red-700 bg-red-950/60 p-6 text-red-100 space-y-3" role="alert">
                    <h2 className="text-xl font-bold">存档恢复检查未通过，游戏已锁定</h2>
                    <p className="text-sm leading-6">检测到权威事件日志或存档恢复过程异常。为避免命令重复执行、资金或关系状态错乱，当前不会继续生成世界或接受游戏操作。请先保留原始存档与隔离日志副本，再从有效备份恢复。</p>
                    <p className="text-xs text-red-200">详细原因已显示在上方错误信息中。不要直接删除浏览器数据库或覆盖原始存档。先导出故障现场备份；只有确认备份已下载后，才可选择清理游戏存档并重新开局。</p>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" disabled={recoveryActionBusy} onClick={() => void exportStartupRecoveryArchive()} className="rounded bg-amber-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
                            {recoveryActionBusy ? '处理中…' : '导出故障现场备份'}
                        </button>
                        <label className={`rounded border border-emerald-400 px-3 py-2 text-sm text-emerald-100 ${recoveryActionBusy || !recoveryArchiveChecksum ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}>
                            使用有效存档恢复（保留故障现场）
                            <input type="file" accept=".json,.vnsave.json,application/json" className="hidden" disabled={recoveryActionBusy || !recoveryArchiveChecksum} onChange={event => {
                                const file = event.target.files?.[0];
                                event.target.value = '';
                                if (file) void importSaveAfterRecoveryArchive(file);
                            }} />
                        </label>
                        <button type="button" disabled={recoveryActionBusy || !recoveryArchiveChecksum} onClick={() => void resetGameAfterRecoveryArchive()} className="rounded border border-red-300 px-3 py-2 text-sm text-red-100 disabled:opacity-40">
                            仅在没有有效存档时清理并重新开局
                        </button>
                    </div>
                    {recoveryArchiveChecksum && <p className="text-xs text-emerald-200">故障现场备份已生成并触发下载。校验值：{recoveryArchiveChecksum}</p>}
                    {recoveryActionError && <p className="text-xs text-red-200 whitespace-pre-wrap">备份/恢复操作失败：{recoveryActionError}</p>}
                    <p className="text-xs text-gray-300">此操作不删除独立媒体库；如果启动错误来自未完成的角色图片事务，清理游戏存档不会抹除该事务日志，仍需先解决其身份归属冲突。</p>
                </div>
            );
        }
        // Do not render a hydrated PLAYING/empty-history state until journal,
        // turn, identity and media recovery have all completed. This prevents
        // early UI fallbacks from racing startup recovery or clearing saves.
        if (!startupReady) {
            return <LoadingIndicator message="正在检查存档并恢复未完成的游戏操作..." />;
        }
        // 开局 SETUP 阶段绝不能因 isLoading 卸载 SetupScreen，
        // 否则 AI 填模板后组件重挂载，step/template 本地状态全部丢失，表现为反复退回火花页。
        if (isLoading && storyHistory.length === 0 && gamePhase !== GamePhase.SETUP) {
            return <LoadingIndicator message={loadingMessage} />;
        }

        switch (gamePhase) {
            case GamePhase.SETUP:
                return (
                    <>
                        <SetupScreen />
                        {isLoading && <LoadingIndicator message={loadingMessage} />}
                    </>
                );
            case GamePhase.PLAYING:
                if (storyHistory.length > 0) {
                    return (
                        <>
                            <GameScreen />
                            {isEroticCollectionVisible && (
                                <EroticCollectionModal
                                    videos={eroticVideos}
                                    audios={eroticAudios}
                                    images={eroticImages}
                                    onClose={toggleEroticCollection}
                                />
                            )}
                             <VideoPlayer
                                url={currentVideoUrl}
                                isVisible={isVideoPlayerVisible}
                                onEnded={handleVideoEnded}
                                onClose={closeVideoPlayer}
                             />
                        </>
                    );
                }
                // _loadGame() normalizes this UI-only inconsistency after the
                // startup recovery barrier. Never reset canonical world data as
                // a render side effect; leave it intact for explicit user action.
                return <SetupScreen />;
            default:
                return <SetupScreen />;
        }
    };

    return (
        <>
            {/* Erotic Background Layer */}
            <div 
                className={`fixed inset-0 z-0 transition-opacity duration-1000 ${eroticBgUrl ? 'opacity-100' : 'opacity-0'}`}
                style={{
                    backgroundImage: eroticBgUrl ? `url(${eroticBgUrl})` : 'none',
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                }}
            />
            {/* World Clock Display */}
            <GameTimeDisplay />
            <main className="min-h-screen text-gray-100 flex flex-col items-center p-4 font-sans relative z-10">
                <h1 className="text-4xl md:text-5xl font-bold text-center mb-2 bg-clip-text text-transparent bg-gradient-to-r from-purple-400 to-indigo-600 mt-4">
                    动态视觉小说生成器
                </h1>
                <p className="text-gray-400 mb-8 text-center">由 AI 驱动</p>
                <div className="w-full max-w-5xl mx-auto">
                    {error && <ErrorMessage message={error} onClose={clearError} />}
                    {renderContent()}
                </div>
            </main>
        </>
    );
};

export default App;