import React from 'react';
import { useInteractionStore } from '../stores/useInteractionStore';
import { useEroticVideoPlaybackStore } from '../stores/useEroticVideoPlaybackStore';

interface EroticInteractionPanelProps {
    isVisible: boolean;
}

const EroticInteractionPanel: React.FC<EroticInteractionPanelProps> = ({ isVisible }) => {
    const { handleInteractionAction, interactionTargets, eroticVideos } = useInteractionStore();
    const { triggerEroticVideoFromUi, isContinuousPlayEnabled, toggleContinuousPlay, playNextVideo } = useEroticVideoPlaybackStore();

    if (!isVisible) {
        return null;
    }

    const eroticActions = [
        { label: '情话', prompt: '对她说情话' },
        { label: '礼物', prompt: '送礼物给她' },
        { label: '双修', prompt: '与她进行双修' },
        { label: '约会', prompt: '邀请她约会' },
        { label: '做爱', prompt: '与她做爱' },
    ];
    
    const handleActionClick = (prompt: string) => {
        // These are significant interactions, so we assume they generate text and advance time slightly.
        if (interactionTargets.length === 0) return;
        try {
            triggerEroticVideoFromUi(prompt, interactionTargets, eroticVideos);
        } catch (videoError) {
            console.error('本地情爱视频启动失败；AI 交互仍独立继续', videoError);
        }
        void handleInteractionAction(prompt, true, 1);
    };

    return (
        <div className="fixed bottom-16 left-4 z-30 bg-gray-800 bg-opacity-80 backdrop-blur-sm p-4 rounded-lg shadow-lg w-auto animate-fade-in-up flex flex-col gap-2">
             <h3 className="text-base font-bold text-pink-300 mb-1 text-center">情爱交互</h3>
             <div className="grid grid-cols-3 gap-2">
                {eroticActions.map(action => (
                    <button 
                        key={action.label}
                        onClick={() => handleActionClick(action.prompt)}
                        className="py-2 px-3 bg-pink-800/80 text-white rounded-md hover:bg-pink-700/80 text-sm transition-colors whitespace-nowrap"
                    >
                        {action.label}
                    </button>
                ))}
                
                {isContinuousPlayEnabled ? (
                    <div className="col-span-3 flex gap-2">
                        <button
                            onClick={playNextVideo}
                            className="flex-1 py-2 px-3 rounded-md transition-colors whitespace-nowrap text-sm bg-pink-400 text-white hover:bg-pink-500"
                            title="切换视频"
                        >
                            切换
                        </button>
                        <button
                            onClick={toggleContinuousPlay}
                            className="flex-1 py-2 px-3 rounded-md transition-colors whitespace-nowrap text-sm bg-pink-400 text-white hover:bg-pink-500"
                            title="结束播放"
                        >
                            结束
                        </button>
                    </div>
                ) : (
                    <button
                        onClick={toggleContinuousPlay}
                        className="py-2 px-3 rounded-md transition-colors whitespace-nowrap text-sm col-span-3 bg-pink-500 text-white hover:bg-pink-600"
                        title="连续播放"
                    >
                        情爱继续
                    </button>
                )}
            </div>
        </div>
    );
};

export default EroticInteractionPanel;