import React, { useRef, useState } from 'react';
import * as actionHandler from '../services/actionHandler';
import { useInteractionStore } from '../stores/useInteractionStore';
import { useEroticVideoPlaybackStore } from '../stores/useEroticVideoPlaybackStore';

interface EroticPactPanelProps {
    isVisible: boolean;
}

const EroticPactPanel: React.FC<EroticPactPanelProps> = ({ isVisible }) => {
    const interactionTargets = useInteractionStore(state => state.interactionTargets);
    const eroticVideos = useInteractionStore(state => state.eroticVideos);
    const triggerEroticVideoFromUi = useEroticVideoPlaybackStore(state => state.triggerEroticVideoFromUi);
    const [selectedRelation, setSelectedRelation] = useState<string | null>(null);
    const [prompt, setPrompt] = useState('');
    const submittingRef = useRef(false);

    const target = interactionTargets.length > 0 ? interactionTargets[0] : null;

    const relations = [
        '夫妻', '情人', '性奴女', '性奴女学生', '性奴女老师', '性奴女秘书', '性奴贴身侍女'
    ];

    const handleSubmit = () => {
        if (!target || !selectedRelation) return;
        const confirmedInstruction = `[你与 ${target} 结为 ${selectedRelation} 关系。你对 ${target} ${prompt}]`;
        // The relationship Confirm click owns local video playback even while
        // another relationship AI request is still busy. The busy guard below
        // applies only to the authoritative relationship/AI dispatch.
        try {
            triggerEroticVideoFromUi(confirmedInstruction, [target], eroticVideos);
        } catch (videoError) {
            console.error('本地关系视频启动失败；关系调度仍独立继续', videoError);
        }
        if (submittingRef.current) return;
        submittingRef.current = true;
        void actionHandler.establishEroticRelationship(target, selectedRelation, prompt).catch(error => {
            console.error('情爱关系确认失败；本地视频播放保持独立', error);
        }).finally(() => {
            submittingRef.current = false;
        });
        setSelectedRelation(null);
        setPrompt('');
    };
    
    if (!isVisible || !target) {
        return null;
    }

    if (selectedRelation) {
        return (
            <div className="fixed bottom-16 left-4 z-30 bg-gray-800 bg-opacity-80 backdrop-blur-sm p-4 rounded-lg shadow-lg w-80 animate-fade-in-up">
                <h3 className="text-lg font-bold text-pink-300 mb-2">结为 <span className="text-white">{selectedRelation}</span> 关系</h3>
                <p className="text-xs text-gray-400 mb-3">对 <span className="font-semibold text-white">{target}</span> 说/做...</p>
                <textarea
                    rows={3}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="输入你的言语或举动..."
                    className="w-full bg-gray-900/70 border border-gray-700 rounded-md p-2 text-gray-200 text-sm focus:ring-2 focus:ring-pink-500 transition"
                />
                <div className="flex gap-2 mt-2">
                    <button onClick={() => setSelectedRelation(null)} className="flex-1 py-2 px-3 bg-gray-600 text-white rounded-md hover:bg-gray-500 text-sm">返回</button>
                    <button onClick={handleSubmit} className="flex-1 py-2 px-3 bg-pink-600 text-white rounded-md hover:bg-pink-700 text-sm">确认</button>
                </div>
            </div>
        );
    }

    return (
        <div className="fixed bottom-16 left-4 z-30 bg-gray-800 bg-opacity-80 backdrop-blur-sm p-4 rounded-lg shadow-lg w-80 animate-fade-in-up">
            <h3 className="text-lg font-bold text-pink-300 mb-2">缔结情爱关系</h3>
            <p className="text-xs text-gray-400 mb-3">当前目标: <span className="font-semibold text-white">{target}</span></p>
            <div className="grid grid-cols-2 gap-2">
                {relations.map(rel => (
                    <button 
                        key={rel}
                        onClick={() => setSelectedRelation(rel)}
                        className="py-2 px-2 bg-pink-800/80 text-white rounded-md hover:bg-pink-700/80 text-sm transition-colors"
                    >
                        {rel}
                    </button>
                ))}
            </div>
        </div>
    );
};

export default EroticPactPanel;