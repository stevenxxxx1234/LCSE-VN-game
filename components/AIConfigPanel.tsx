
import React, { useState } from 'react';
import { AIPlatform, AIConfig, OpenAICompatibleConfig, SiliconCloudConfig } from '../types';
import { testAIHubMixTextConnection } from '../services/aiService';
import { testSiliconCloudConnection, playTestVoice } from '../services/ttsService';
import SpeechConfigPanel from './SpeechConfigPanel';
import { resetSpeechConfigurationFeedback } from '../services/speechConfigurationRecovery';

interface AIConfigPanelProps {
    aiConfig: AIConfig;
    onAiConfigChange: (newConfig: AIConfig) => void;
    isModalContext?: boolean;
}

type ConnectionStatus = 'idle' | 'testing' | 'success' | 'error';

const DEFAULT_SPEECH_CONFIG: SiliconCloudConfig = {
    apiUrl: 'https://api.siliconflow.cn/v1',
    apiKey: '',
    model: 'FunAudioLLM/CosyVoice2-0.5B',
    voice: 'FunAudioLLM/CosyVoice2-0.5B:anna',
};

const useLocalStorageList = (key: string, defaults: string[]): [string[], (newItem: string) => void] => {
    const [items, setItems] = useState<string[]>(() => {
        try {
            const stored = localStorage.getItem(key);
            if (stored) {
                const parsed = JSON.parse(stored);
                return [...new Set([...defaults, ...parsed])];
            }
        } catch (e) {
            console.error(`Failed to parse ${key} from localStorage`, e);
        }
        return defaults;
    });

    const addItem = (newItem: string) => {
        if (newItem && !items.includes(newItem)) {
            const newItems = [...items, newItem];
            setItems(newItems);
            localStorage.setItem(key, JSON.stringify(newItems));
        }
    };

    return [items, addItem];
};

const AIConfigPanel: React.FC<AIConfigPanelProps> = ({ aiConfig, onAiConfigChange, isModalContext = false }) => {
    const [textConnectionStatus, setTextConnectionStatus] = useState<ConnectionStatus>('idle');
    const [textConnectionMessage, setTextConnectionMessage] = useState('');
    const [textModels, addTextModel] = useLocalStorageList('customTextModels', ['gemini-2.5-flash', 'gpt-4o', 'gpt-4-turbo', 'claude-3-opus-20240229']);
    const [newTextModel, setNewTextModel] = useState('');

    const idPrefix = isModalContext ? 'settings-' : 'setup-';

    // --- Deriving state from props ---
    const platform = aiConfig.platform;
    const aihubmixConfig: OpenAICompatibleConfig = (aiConfig.platform === AIPlatform.AIHUBMIX) ? aiConfig.config : { textApiUrl: 'https://aihubmix.com/v1', textApiKey: '', textModel: 'gemini-2.5-flash', temperature: 0.7, topP: 0.9, contextWindow: 40 };
    const tokenfluxConfig: OpenAICompatibleConfig = (aiConfig.platform === AIPlatform.TOKENFLUX) ? aiConfig.config : { textApiUrl: 'https://tokenflux.ai/v1', textApiKey: '', textModel: 'gemini-2.5-flash', temperature: 0.7, topP: 0.9, contextWindow: 40 };
    const customConfig: OpenAICompatibleConfig = (aiConfig.platform === AIPlatform.CUSTOM) ? aiConfig.config : { textApiUrl: 'https://api.openai.com/v1', textApiKey: '', textModel: 'gpt-4o-mini', temperature: 0.7, topP: 0.9, contextWindow: 40 };
    // Speech provider/model/voice are independent from the selected text provider.
    // Switching Gemini/AIHubMix/TokenFlux/custom text models must not reset TTS.
    const speechConfig: SiliconCloudConfig = aiConfig.speechConfig ?? DEFAULT_SPEECH_CONFIG;
    
    const geminiApiKey: string = (aiConfig.platform === AIPlatform.GEMINI && aiConfig.apiKey) ? aiConfig.apiKey : '';

    const currentOpenAIConfig = platform === AIPlatform.AIHUBMIX ? aihubmixConfig : platform === AIPlatform.TOKENFLUX ? tokenfluxConfig : customConfig;

    // --- Handlers ---
    const handlePlatformChange = (newPlatform: AIPlatform) => {
        setTextConnectionStatus('idle');
        setTextConnectionMessage('');
        let newConfig: AIConfig;
        switch (newPlatform) {
            case AIPlatform.GEMINI:
                newConfig = { platform: AIPlatform.GEMINI, apiKey: geminiApiKey, speechConfig };
                break;
            case AIPlatform.AIHUBMIX:
                newConfig = { platform: AIPlatform.AIHUBMIX, config: aihubmixConfig, speechConfig };
                break;
            case AIPlatform.TOKENFLUX:
                newConfig = { platform: AIPlatform.TOKENFLUX, config: tokenfluxConfig, speechConfig };
                break;
            case AIPlatform.CUSTOM:
                newConfig = { platform: AIPlatform.CUSTOM, config: customConfig, speechConfig };
                break;
            default:
                newConfig = { platform: AIPlatform.CUSTOM, config: customConfig, speechConfig };
                break;
        }
        onAiConfigChange(newConfig);
    };
    
    const handleOpenAIConfigChange = (updatedPart: Partial<OpenAICompatibleConfig>) => {
        const newOpenAIConfig = { ...currentOpenAIConfig, ...updatedPart };
        let newConfig: AIConfig;
        if (platform === AIPlatform.AIHUBMIX) {
            newConfig = { platform: AIPlatform.AIHUBMIX, config: newOpenAIConfig, speechConfig };
        } else if (platform === AIPlatform.TOKENFLUX) {
            newConfig = { platform: AIPlatform.TOKENFLUX, config: newOpenAIConfig, speechConfig };
        } else if (platform === AIPlatform.CUSTOM) {
            newConfig = { platform: AIPlatform.CUSTOM, config: newOpenAIConfig, speechConfig };
        } else {
            return;
        }
        setTextConnectionStatus('idle');
        onAiConfigChange(newConfig);
    };

    const handleSpeechConfigChange = (newSpeechConfig: SiliconCloudConfig) => {
        onAiConfigChange({ ...aiConfig, speechConfig: newSpeechConfig } as AIConfig);
    };
    
    const handleFormValueChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value, type } = e.target;
        const isNumeric = type === 'number' || type === 'range';
        
        let finalValue: string | number | undefined = value;
        if (type === 'checkbox') {
             const isUnlimited = (e.target as HTMLInputElement).checked;
             finalValue = isUnlimited ? undefined : 10;
        } else if (isNumeric) {
            if (name === 'contextWindow' && value.trim() === '') {
                 finalValue = 1; 
            } else {
                const parsed = parseFloat(value);
                finalValue = isNaN(parsed) ? (name === 'contextWindow' ? 1 : 0) : parsed;
            }
        }
        handleOpenAIConfigChange({ [name]: finalValue });
    };

    const handleTestTextConnection = async () => {
        setTextConnectionStatus('testing');
        setTextConnectionMessage('');
        const { textApiUrl, textApiKey, textModel } = currentOpenAIConfig;
        const result = await testAIHubMixTextConnection({ apiUrl: textApiUrl, apiKey: textApiKey, model: textModel });
        setTextConnectionStatus(result.success ? 'success' : 'error');
        setTextConnectionMessage(result.message);
    };

    const handleAddTextModel = () => {
        const modelId = newTextModel.trim();
        if (modelId) {
            addTextModel(modelId);
            handleOpenAIConfigChange({ textModel: modelId });
            setNewTextModel('');
        }
    };

    const getTestButtonClass = (status: ConnectionStatus) => {
        switch (status) {
            case 'testing': return 'bg-yellow-600';
            case 'success': return 'bg-green-600';
            case 'error': return 'bg-red-600';
            default: return 'bg-indigo-600 hover:bg-indigo-700';
        }
    };

    return (
        <div className="space-y-6">
            <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">AI 平台</label>
                <div className="flex items-center space-x-6">
                    <label className="flex items-center space-x-2 cursor-pointer">
                        <input type="radio" value={AIPlatform.GEMINI} checked={platform === AIPlatform.GEMINI} onChange={() => handlePlatformChange(AIPlatform.GEMINI)} className="form-radio h-4 w-4 text-indigo-600 bg-gray-800 border-gray-600"/>
                        <span>Google Gemini (纯文本)</span>
                    </label>
                    <label className="flex items-center space-x-2 cursor-pointer">
                        <input type="radio" value={AIPlatform.AIHUBMIX} checked={platform === AIPlatform.AIHUBMIX} onChange={() => handlePlatformChange(AIPlatform.AIHUBMIX)} className="form-radio h-4 w-4 text-indigo-600 bg-gray-800 border-gray-600"/>
                        <span>AIHubMix (纯文本)</span>
                    </label>
                    <label className="flex items-center space-x-2 cursor-pointer">
                        <input type="radio" value={AIPlatform.TOKENFLUX} checked={platform === AIPlatform.TOKENFLUX} onChange={() => handlePlatformChange(AIPlatform.TOKENFLUX)} className="form-radio h-4 w-4 text-indigo-600 bg-gray-800 border-gray-600"/>
                        <span>TokenFlux (纯文本)</span>
                    </label>
                    <label className="flex items-center space-x-2 cursor-pointer">
                        <input type="radio" value={AIPlatform.CUSTOM} checked={platform === AIPlatform.CUSTOM} onChange={() => handlePlatformChange(AIPlatform.CUSTOM)} className="form-radio h-4 w-4 text-indigo-600 bg-gray-800 border-gray-600"/>
                        <span className="text-gray-300">自定义 API（任意 OpenAI 兼容）</span>
                    </label>
                </div>
                <p className="text-xs text-gray-400 mt-2">游戏为纯文本模式，您可以在游戏开始后手动为角色上传立绘。</p>
            </div>

            {platform === AIPlatform.GEMINI && (
                <div className="animate-fade-in space-y-6">
                    <div className="space-y-2 p-4 border border-gray-600 rounded-lg">
                        <h4 className="text-lg font-semibold text-indigo-300">Gemini API 密钥</h4>
                        <input
                            type="password"
                            id={`${idPrefix}geminiApiKey`}
                            value={geminiApiKey}
                            onChange={(e) => onAiConfigChange({ platform: AIPlatform.GEMINI, apiKey: e.target.value, speechConfig })}
                            placeholder="粘贴你的 Google AI Studio API Key"
                            autoComplete="off"
                            className="w-full bg-gray-900 border border-gray-700 rounded-md p-2 text-gray-200 focus:ring-1 focus:ring-indigo-500"
                        />
                        <p className="text-xs text-gray-500">密钥仅保存在本机浏览器（localStorage），不会上传到任何服务器。可在 aistudio.google.com 免费申请。</p>
                    </div>
                </div>
            )}

            {(platform === AIPlatform.AIHUBMIX || platform === AIPlatform.TOKENFLUX || platform === AIPlatform.CUSTOM) && (
                <div className="space-y-6 p-4 border border-gray-700 rounded-lg animate-fade-in">
                    <div className="space-y-4 p-4 border border-gray-600 rounded-lg">
                        <h4 className="text-lg font-semibold text-indigo-300 mb-2">文本模型配置</h4>
                        <div>
                            <label htmlFor={`${idPrefix}textApiUrl`} className="block text-sm font-medium text-gray-300 mb-1">API 地址</label>
                            <input type="text" id={`${idPrefix}textApiUrl`} name="textApiUrl" value={currentOpenAIConfig.textApiUrl} onChange={handleFormValueChange} placeholder="例如: https://api.aihubmix.com/v1" className="w-full bg-gray-900 border border-gray-700 rounded-md p-2 text-gray-200 focus:ring-1 focus:ring-indigo-500" />
                        </div>
                        <div>
                            <label htmlFor={`${idPrefix}textApiKey`} className="block text-sm font-medium text-gray-300 mb-1">API 密钥</label>
                            <div className="flex gap-2">
                                <input type="password" id={`${idPrefix}textApiKey`} name="textApiKey" value={currentOpenAIConfig.textApiKey} onChange={handleFormValueChange} className="w-full bg-gray-900 border border-gray-700 rounded-md p-2 text-gray-200 focus:ring-1 focus:ring-indigo-500" />
                                <button type="button" onClick={handleTestTextConnection} disabled={textConnectionStatus === 'testing'} className={`px-4 py-2 text-white rounded-md transition-colors text-sm whitespace-nowrap ${getTestButtonClass(textConnectionStatus)}`}>
                                    {textConnectionStatus === 'testing' ? '测试中...' : '检测连接'}
                                </button>
                            </div>
                            {textConnectionMessage && <p className={`text-xs mt-1 ${textConnectionStatus === 'success' ? 'text-green-400' : 'text-red-400'}`}>{textConnectionMessage}</p>}
                        </div>
                        <div>
                            <label htmlFor={`${idPrefix}textModel`} className="block text-sm font-medium text-gray-300 mb-1">文本模型 ID</label>
                            <select id={`${idPrefix}textModel`} name="textModel" value={currentOpenAIConfig.textModel} onChange={handleFormValueChange} className="w-full bg-gray-900 border border-gray-700 rounded-md p-2 text-gray-200 focus:ring-1 focus:ring-indigo-500 mb-2">
                                {textModels.map(m => <option key={m} value={m}>{m}</option>)}
                            </select>
                            <div className="flex gap-2">
                                <input type="text" value={newTextModel} onChange={(e) => setNewTextModel(e.target.value)} placeholder="输入模型ID并添加" className="w-full bg-gray-900 border border-gray-700 rounded-md p-2 text-gray-200 focus:ring-1 focus:ring-indigo-500 text-sm" />
                                <button type="button" onClick={handleAddTextModel} className="px-3 py-2 bg-gray-700 text-white rounded-md hover:bg-gray-600 transition-colors text-sm">+</button>
                            </div>
                        </div>
                    </div>
                    <div className="space-y-4 p-4 border border-gray-600 rounded-lg">
                        <h4 className="text-lg font-semibold text-indigo-300 mb-2">生成参数配置</h4>
                        <div>
                            <label htmlFor={`${idPrefix}temperature`} className="block text-sm font-medium text-gray-300 mb-1">
                                创造性 (Temperature): <span className="font-mono text-indigo-300">{currentOpenAIConfig.temperature?.toFixed(2)}</span>
                            </label>
                            <input type="range" id={`${idPrefix}temperature`} name="temperature" min="0" max="1" step="0.01" value={currentOpenAIConfig.temperature || 0.7} onChange={handleFormValueChange} className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer" />
                            <p className="text-xs text-gray-500 mt-1">值越高，AI的回答越随机和有创造性；值越低，回答越稳定和一致。</p>
                        </div>
                        <div>
                            <label htmlFor={`${idPrefix}topP`} className="block text-sm font-medium text-gray-300 mb-1">
                                多样性 (Top P): <span className="font-mono text-indigo-300">{currentOpenAIConfig.topP?.toFixed(2)}</span>
                            </label>
                            <input type="range" id={`${idPrefix}topP`} name="topP" min="0" max="1" step="0.01" value={currentOpenAIConfig.topP || 0.9} onChange={handleFormValueChange} className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer" />
                            <p className="text-xs text-gray-500 mt-1">控制AI生成文本时词汇选择的多样性。值越高，词汇选择范围越广。</p>
                        </div>
                        <div>
                            <div className="flex justify-between items-center mb-1">
                                <label htmlFor={`${idPrefix}contextWindow`} className="block text-sm font-medium text-gray-300">
                                    上下文消息数量
                                </label>
                                <label className="flex items-center space-x-2 cursor-pointer text-sm text-gray-400">
                                    <input type="checkbox" name="contextWindow" checked={currentOpenAIConfig.contextWindow === undefined} onChange={handleFormValueChange} className="form-checkbox h-4 w-4 text-indigo-600 bg-gray-800 border-gray-600 rounded focus:ring-indigo-500" />
                                    <span>无限制</span>
                                </label>
                            </div>
                            <input type="number" id={`${idPrefix}contextWindow`} name="contextWindow" min="1" value={currentOpenAIConfig.contextWindow ?? ''} onChange={handleFormValueChange} disabled={currentOpenAIConfig.contextWindow === undefined} className="w-full bg-gray-900 border border-gray-700 rounded-md p-2 text-gray-200 focus:ring-1 focus:ring-indigo-500 disabled:bg-gray-700 disabled:text-gray-400 disabled:cursor-not-allowed" />
                            <p className="text-xs text-gray-500 mt-1">每次请求时，发送给AI的最近历史消息数量。勾选“无限制”将发送全部历史记录。</p>
                        </div>
                    </div>
                </div>
            )}

            <SpeechConfigPanel
                config={speechConfig}
                onConfigChange={handleSpeechConfigChange}
                onTestConnection={testSiliconCloudConnection}
                onPlayTestVoice={playTestVoice}
                onRefreshStatus={resetSpeechConfigurationFeedback}
            />
        </div>
    );
};

export default AIConfigPanel;
