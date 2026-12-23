import React, { useState, useEffect } from 'react';
import { AIConfig } from '../types';
import AIConfigPanel from './AIConfigPanel'; // 引入新组件
import { useSettingsStore } from '../stores/useSettingsStore';
import { saveManager } from '../services/saveManager';
import { resetSpeechConfigurationFeedback } from '../services/speechConfigurationRecovery';
import GeneratedWorldSlotsPanel from './GeneratedWorldSlotsPanel';

interface SettingsModalProps {
    onClose: () => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ onClose }) => {
    const {
        storyDirectives: currentStoryDirectives,
        aiConfig: currentAiConfig,
        setStoryDirectives: setGlobalStoryDirectives,
        setAiConfig: setGlobalAiConfig
    } = useSettingsStore();

    // Local state to manage changes before saving
    const [aiConfig, setAiConfig] = useState<AIConfig>(currentAiConfig);
    const [storyDirectives, setStoryDirectives] = useState(currentStoryDirectives);

    useEffect(() => {
        // Sync local state if global state changes while modal is open
        setAiConfig(currentAiConfig);
        setStoryDirectives(currentStoryDirectives);
    }, [currentAiConfig, currentStoryDirectives]);

    const handleSave = () => {
        setGlobalAiConfig(aiConfig);
        resetSpeechConfigurationFeedback();
        setGlobalStoryDirectives(storyDirectives);
        onClose();
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-70 z-40 flex items-center justify-center animate-fade-in" onClick={onClose}>
            <div className="bg-gray-800 rounded-lg shadow-2xl w-full max-w-2xl h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-between items-center p-4 border-b border-gray-700 flex-shrink-0">
                    <h2 className="text-2xl font-bold text-indigo-300">游戏设置</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
                        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>
                
                <div className="p-6 space-y-6 overflow-y-auto">
                    <GeneratedWorldSlotsPanel allowSave />

                    {/* Reusable AI Configuration Panel */}
                    <AIConfigPanel 
                        aiConfig={aiConfig}
                        onAiConfigChange={setAiConfig}
                        isModalContext={true}
                    />
                    
                    <div>
                        <label htmlFor="storyDirectives" className="block text-sm font-medium text-gray-300 mb-2">AI 文本输出内容要点及注意事项</label>
                        <textarea id="storyDirectives" rows={4} className="w-full bg-gray-900 border border-gray-700 rounded-md p-3 text-gray-200 focus:ring-2 focus:ring-indigo-500" value={storyDirectives} onChange={(e) => setStoryDirectives(e.target.value)} />
                    </div>
                </div>

                <div className="p-4 bg-gray-900/50 border-t border-gray-700 flex-shrink-0">
                     
                <div className="mt-4 p-3 border border-gray-700 rounded-lg space-y-2">
                    <p className="text-sm text-gray-300 font-medium">本地存档（IndexedDB + 文件）</p>
                    <p className="text-xs text-gray-500">导出包含开局设定、角色、背包、世界、关系、任务、模式状态、回退历史和领域事件日志。AI/API 密钥及媒体库文件不会打包；导入前会自动备份当前存档，并在单个 IndexedDB 事务中替换游戏数据。</p>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => saveManager.exportSave().catch(err => alert('导出失败：' + (err instanceof Error ? err.message : String(err))))} className="px-3 py-2 bg-indigo-700 text-white text-sm rounded hover:bg-indigo-600">导出存档</button>
                        <button type="button" onClick={async () => { if (!confirm('将恢复最近一次导入前自动备份，覆盖当前游戏存档。确定继续吗？')) return; try { await saveManager.restoreLatestPreImportBackup(); alert('已恢复导入前备份，页面即将重新加载。'); location.reload(); } catch (err) { alert('恢复失败：' + (err instanceof Error ? err.message : String(err))); } }} className="px-3 py-2 bg-gray-700 text-white text-sm rounded hover:bg-gray-600">恢复导入前备份</button>
                        <label className="px-3 py-2 bg-gray-700 text-white text-sm rounded hover:bg-gray-600 cursor-pointer">
                            导入存档
                            <input type="file" accept=".json,.vnsave.json,application/json" className="hidden" onChange={async (e) => {
                                const f = e.target.files?.[0];
                                if (!f) return;
                                try {
                                    await saveManager.importSave(f);
                                    alert('导入成功，请刷新页面以加载存档');
                                    location.reload();
                                } catch (err) {
                                    alert('导入失败：' + (err instanceof Error ? err.message : String(err)));
                                }
                            }} />
                        </label>
                    </div>
                </div>
<button
                        onClick={handleSave}
                        className="w-full text-center py-3 px-4 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-md hover:opacity-90 transition-opacity font-semibold"
                    >
                        保存并关闭
                    </button>
                </div>
            </div>
        </div>
    );
};

export default SettingsModal;
