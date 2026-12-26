import React, { useState } from 'react';
import { useInteractionStore } from '../stores/useInteractionStore';
import { useEroticVideoPlaybackStore } from '../stores/useEroticVideoPlaybackStore';
import InteractionInstructionDialog from './InteractionInstructionDialog';
import DualCultivationSceneDialog from './DualCultivationSceneDialog';

interface EroticShortcutPanelProps {
    isVisible: boolean;
}

const eroticActions = [
    { label: '情话', prompt: '对她说情话' },
    { label: '礼物', prompt: '送礼物给她' },
    { label: '双修', prompt: '与她进行双修' },
    { label: '约会', prompt: '邀请她约会' },
    { label: '做爱', prompt: '与她做爱' },
];

const EroticShortcutPanel: React.FC<EroticShortcutPanelProps> = ({ isVisible }) => {
    const interactionTargets = useInteractionStore(state => state.interactionTargets);
    const handleInteractionAction = useInteractionStore(state => state.handleInteractionAction);
    const eroticVideos = useInteractionStore(state => state.eroticVideos);
    const {
        triggerEroticVideoFromUi, isContinuousPlayEnabled, isVisionSyncEnabled,
        uploadedVideos, playbackContext, toggleContinuousPlay, playNextVideo,
    } = useEroticVideoPlaybackStore();
    const [selectedAction, setSelectedAction] = useState<typeof eroticActions[number] | null>(null);
    const [dualCultivationDialogOpen, setDualCultivationDialogOpen] = useState(false);

    if (!isVisible) return null;

    const confirmAction = (prompt: string): boolean => {
        if (useInteractionStore.getState().interactionTargets.length === 0) {
            throw new Error('请先在场景角色列表中选择情爱交互对象，再确认行动。');
        }
        // Start local playback synchronously. The dialog can now close immediately;
        // the independent story/AI action continues without holding the modal open.
        try {
            triggerEroticVideoFromUi(prompt, useInteractionStore.getState().interactionTargets, eroticVideos);
        } catch (videoError) {
            console.error('本地快捷情爱视频启动失败；AI 交互仍独立继续', videoError);
        }
        void handleInteractionAction(prompt, true, 1, 'erotic-panel-action').catch(error => {
            console.error('快捷情爱交互的剧情推进失败', error);
        });
        return true;
    };

    return (
        <>
            <div className="fixed bottom-16 left-4 z-30 bg-gray-800 bg-opacity-80 backdrop-blur-sm p-4 rounded-lg shadow-lg w-auto animate-fade-in-up flex flex-col gap-2">
                <h3 className="text-base font-bold text-pink-300 mb-1 text-center">情爱交互</h3>
                {interactionTargets.length === 0 && (
                    <p className="text-xs text-gray-400 text-center">请先在场景角色列表中选择情爱交互对象</p>
                )}
                <div className="grid grid-cols-3 gap-2">
                    {eroticActions.map(action => (
                        <button
                            key={action.label}
                            type="button"
                            onClick={() => { if (action.label === '双修') { setSelectedAction(null); setDualCultivationDialogOpen(true); } else { setSelectedAction(action); } }}
                            className="py-2 px-3 bg-pink-800/80 text-white rounded-md hover:bg-pink-700/80 text-sm transition-colors whitespace-nowrap"
                        >
                            {action.label}
                        </button>
                    ))}

                    {isVisionSyncEnabled && !!playbackContext && uploadedVideos.length > 0 && (
                        <button
                            type="button"
                            onClick={() => { playNextVideo(); }}
                            className="py-2 px-3 rounded-md transition-colors whitespace-nowrap text-sm col-span-3 bg-pink-400 text-white hover:bg-pink-500"
                            title="仅切换本地视频，不推进剧情"
                        >
                            切换
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={toggleContinuousPlay}
                        className="py-2 px-3 rounded-md transition-colors whitespace-nowrap text-sm col-span-3 bg-pink-500 text-white hover:bg-pink-600"
                        title={isContinuousPlayEnabled ? '结束连续播放（保留本地视频库）' : '连续播放'}
                    >
                        {isContinuousPlayEnabled ? '结束' : '情爱继续'}
                    </button>
                </div>
            </div>
            <DualCultivationSceneDialog isOpen={dualCultivationDialogOpen} onCancel={() => setDualCultivationDialogOpen(false)} />
            <InteractionInstructionDialog
                isOpen={!!selectedAction}
                modeLabel="情爱交互模式"
                actionLabel={selectedAction?.label || ''}
                basePrompt={selectedAction?.prompt || ''}
                accent="pink"
                onCancel={() => setSelectedAction(null)}
                onConfirm={confirmAction}
            />
        </>
    );
};

export default EroticShortcutPanel;
