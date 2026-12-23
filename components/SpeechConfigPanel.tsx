import React, { useState } from 'react';
import { SiliconCloudConfig } from '../types';
import {
    addSpeechModelPreference,
    addSpeechVoicePreference,
    getAvailableSpeechModels,
    getAvailableSpeechVoices,
    getPreferredSpeechVoice,
    parseSpeechPreferences,
    selectSpeechVoicePreference,
    SPEECH_PREFERENCES_STORAGE_KEY,
    SpeechConfigPreferences,
} from './speechConfigPreferences';
import { detectSpeechProvider } from '../services/speechProviderAdapter';

interface SpeechConfigPanelProps {
    config: SiliconCloudConfig;
    onConfigChange: (newConfig: SiliconCloudConfig) => void;
    onTestConnection: (config: SiliconCloudConfig) => Promise<{ success: boolean, message: string }>;
    onPlayTestVoice: (config: SiliconCloudConfig) => Promise<void>;
    onRefreshStatus?: () => void;
}

type ConnectionStatus = 'idle' | 'testing' | 'success' | 'error';

const SpeechConfigPanel: React.FC<SpeechConfigPanelProps> = ({ config, onConfigChange, onTestConnection, onPlayTestVoice, onRefreshStatus }) => {
    const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('idle');
    const [connectionMessage, setConnectionMessage] = useState('');
    const [isTestingVoice, setIsTestingVoice] = useState(false);
    const [testVoiceError, setTestVoiceError] = useState('');
    const [newSpeechModel, setNewSpeechModel] = useState('');
    const [newSpeechVoice, setNewSpeechVoice] = useState('');
    const [preferences, setPreferences] = useState<SpeechConfigPreferences>(() => {
        try {
            return parseSpeechPreferences(localStorage.getItem(SPEECH_PREFERENCES_STORAGE_KEY));
        } catch (error) {
            console.error('Failed to read speech model/voice preferences from localStorage', error);
            return parseSpeechPreferences(null);
        }
    });

    const persistPreferences = (nextPreferences: SpeechConfigPreferences) => {
        setPreferences(nextPreferences);
        try {
            localStorage.setItem(SPEECH_PREFERENCES_STORAGE_KEY, JSON.stringify(nextPreferences));
        } catch (error) {
            console.error('Failed to save speech model/voice preferences to localStorage', error);
        }
    };

    const speechProvider = detectSpeechProvider(config.apiUrl);
    const speechModels = getAvailableSpeechModels(preferences, config.apiUrl, config.model);
    const speechVoices = getAvailableSpeechVoices(preferences, config.apiUrl, config.model);
    // Keep legacy/current values visible even when they have not yet been added to this provider/model catalog.
    const displayedSpeechVoices = config.voice && !speechVoices.includes(config.voice)
        ? [...speechVoices, config.voice]
        : speechVoices;

    const refreshLocalFeedback = () => {
        setConnectionStatus('idle');
        setConnectionMessage('');
        setTestVoiceError('');
        onRefreshStatus?.();
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        let nextConfig: SiliconCloudConfig = { ...config, [name]: value };

        if (name === 'model') {
            nextConfig.voice = getPreferredSpeechVoice(preferences, config.apiUrl, value);
        } else if (name === 'voice') {
            persistPreferences(selectSpeechVoicePreference(preferences, config.apiUrl, config.model, value));
        }

        onConfigChange(nextConfig);
        refreshLocalFeedback();
    };

    const handleAddSpeechModel = () => {
        const modelId = newSpeechModel.trim();
        if (!modelId) return;

        const nextPreferences = addSpeechModelPreference(preferences, config.apiUrl, modelId);
        persistPreferences(nextPreferences);
        onConfigChange({
            ...config,
            model: modelId,
            voice: getPreferredSpeechVoice(nextPreferences, config.apiUrl, modelId),
        });
        setNewSpeechModel('');
        refreshLocalFeedback();
    };

    const handleAddSpeechVoice = () => {
        const voiceId = newSpeechVoice.trim();
        if (!voiceId || !config.model.trim()) return;

        const nextPreferences = addSpeechVoicePreference(preferences, config.apiUrl, config.model, voiceId);
        persistPreferences(nextPreferences);
        onConfigChange({ ...config, voice: voiceId });
        setNewSpeechVoice('');
        refreshLocalFeedback();
    };

    const handleTestConnection = async () => {
        setConnectionStatus('testing');
        setConnectionMessage('');
        try {
            const result = await onTestConnection(config);
            setConnectionStatus(result.success ? 'success' : 'error');
            setConnectionMessage(result.message);
            if (result.success) onRefreshStatus?.();
        } catch (error) {
            setConnectionStatus('error');
            setConnectionMessage(error instanceof Error ? `连接失败：${error.message}` : '连接失败：未知语音错误');
        }
    };

    const handleTestVoice = async () => {
        setIsTestingVoice(true);
        setTestVoiceError('');
        try {
            await onPlayTestVoice(config);
        } catch (err) {
            setTestVoiceError(err instanceof Error ? err.message : '未知错误');
        } finally {
            setIsTestingVoice(false);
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
        <div className="space-y-4 p-4 border border-gray-600 rounded-lg">
            <h4 className="text-lg font-semibold text-indigo-300 mb-2">语音模型配置</h4>
            <p className="text-xs text-gray-400 -mt-2">仅用于情爱交互文本的语音生成。SiliconFlow 等服务使用 OpenAI 兼容协议；api.fish.audio 自动使用 Fish Audio 原生协议。</p>
            <div>
                <label htmlFor="speech-apiUrl" className="block text-sm font-medium text-gray-300 mb-1">语音 API 地址</label>
                <input
                    type="text"
                    id="speech-apiUrl"
                    name="apiUrl"
                    value={config.apiUrl}
                    onChange={handleChange}
                    placeholder={speechProvider === 'fish-audio' ? "例如: https://api.fish.audio" : "例如: https://api.siliconflow.cn/v1"}
                    className="w-full bg-gray-900 border border-gray-700 rounded-md p-2 text-gray-200 focus:ring-1 focus:ring-indigo-500"
                />
                <p className="text-xs text-gray-500 mt-1">{speechProvider === 'fish-audio' ? "已识别 Fish Audio：填写 https://api.fish.audio（也兼容 /v1 或完整 /v1/tts 地址），程序将按 Fish 原生协议发送 model 请求头、text 和 reference_id。" : "填写 OpenAI 兼容 TTS API 基础地址，程序会自动请求其下的 /audio/speech。"}</p>
            </div>
            <div>
                <label htmlFor="speech-apiKey" className="block text-sm font-medium text-gray-300 mb-1">语音 API 密钥</label>
                <div className="flex gap-2">
                    <input
                        type="password"
                        id="speech-apiKey"
                        name="apiKey"
                        value={config.apiKey}
                        onChange={handleChange}
                        autoComplete="off"
                        className="w-full bg-gray-900 border border-gray-700 rounded-md p-2 text-gray-200 focus:ring-1 focus:ring-indigo-500"
                    />
                    <button
                        type="button"
                        onClick={handleTestConnection}
                        disabled={connectionStatus === 'testing'}
                        className={`px-4 py-2 text-white rounded-md transition-colors text-sm whitespace-nowrap ${getTestButtonClass(connectionStatus)}`}
                    >
                        {connectionStatus === 'testing' ? '测试中...' : '检测连接'}
                    </button>
                </div>
                {connectionMessage && <p className={`text-xs mt-1 ${connectionStatus === 'success' ? 'text-green-400' : 'text-red-400'}`}>{connectionMessage}</p>}
                <div className="mt-2 flex justify-end">
                    <button
                        type="button"
                        onClick={refreshLocalFeedback}
                        disabled={connectionStatus === 'testing' || isTestingVoice}
                        className="px-3 py-1.5 border border-gray-600 text-gray-300 rounded-md hover:bg-gray-700 text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                        title="清除旧的语音失败提示，不会删除已保存配置、模型、音色或游戏存档"
                    >刷新语音状态</button>
                </div>
                <p className="text-xs text-gray-500 mt-1">刷新只清除界面反馈；本版本同时修复本地 Fish 代理的 TLS 连接复用。刷新后请重新点击“检测连接”。</p>
            </div>
            <div>
                <label htmlFor="speech-model" className="block text-sm font-medium text-gray-300 mb-1">语音模型 ID</label>
                <select
                    id="speech-model"
                    name="model"
                    value={config.model}
                    onChange={handleChange}
                    className="w-full bg-gray-900 border border-gray-700 rounded-md p-2 text-gray-200 focus:ring-1 focus:ring-indigo-500 mb-2"
                >
                    {speechModels.map(modelId => <option key={modelId} value={modelId}>{modelId}</option>)}
                </select>
                <div className="flex gap-2">
                    <input
                        type="text"
                        value={newSpeechModel}
                        onChange={e => setNewSpeechModel(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddSpeechModel(); } }}
                        placeholder={speechProvider === 'fish-audio' ? "例如: s3-pro-free" : "输入供应商支持的语音模型 ID 并添加"}
                        aria-label="添加自定义语音模型 ID"
                        className="w-full bg-gray-900 border border-gray-700 rounded-md p-2 text-gray-200 focus:ring-1 focus:ring-indigo-500 text-sm"
                    />
                    <button
                        type="button"
                        onClick={handleAddSpeechModel}
                        disabled={!newSpeechModel.trim()}
                        className="px-3 py-2 bg-gray-700 text-white rounded-md hover:bg-gray-600 transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                        aria-label="添加语音模型"
                    >+</button>
                </div>
                <p className="text-xs text-gray-500 mt-1">模型列表按 API 地址分别保存；添加后会立即选中该模型。</p>
            </div>
            <div>
                <label htmlFor="speech-voice" className="block text-sm font-medium text-gray-300 mb-1">预设音色</label>
                <div className="flex gap-2">
                    <select
                        id="speech-voice"
                        name="voice"
                        value={config.voice}
                        onChange={handleChange}
                        className="w-full bg-gray-900 border border-gray-700 rounded-md p-2 text-gray-200 focus:ring-1 focus:ring-indigo-500"
                    >
                        {displayedSpeechVoices.length === 0 && <option value="">请先添加该模型支持的音色 ID</option>}
                        {displayedSpeechVoices.map(voiceId => (
                            <option key={voiceId} value={voiceId}>
                                {speechVoices.includes(voiceId) ? voiceId : `${voiceId}（当前配置，尚未加入此服务商列表）`}
                            </option>
                        ))}
                    </select>
                    <button
                        type="button"
                        onClick={handleTestVoice}
                        disabled={isTestingVoice || !config.apiKey || !config.voice}
                        className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors text-sm whitespace-nowrap disabled:bg-gray-600 disabled:cursor-not-allowed"
                        title={!config.apiKey ? '请输入API密钥后测试' : (!config.voice ? '请先选择或添加音色' : '测试音色')}
                    >
                        {isTestingVoice ? '播放中...' : '检测音色'}
                    </button>
                </div>
                <div className="flex gap-2 mt-2">
                    <input
                        type="text"
                        value={newSpeechVoice}
                        onChange={e => setNewSpeechVoice(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddSpeechVoice(); } }}
                        placeholder={speechProvider === 'fish-audio' ? "输入 Fish Audio reference_id（声音模型 ID）" : "输入该供应商/模型已预设的音色 ID 并添加"}
                        aria-label="添加预设音色 ID"
                        className="w-full bg-gray-900 border border-gray-700 rounded-md p-2 text-gray-200 focus:ring-1 focus:ring-indigo-500 text-sm"
                    />
                    <button
                        type="button"
                        onClick={handleAddSpeechVoice}
                        disabled={!newSpeechVoice.trim() || !config.model.trim()}
                        className="px-3 py-2 bg-gray-700 text-white rounded-md hover:bg-gray-600 transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                        aria-label="添加预设音色"
                    >+</button>
                </div>
                <p className="text-xs text-gray-500 mt-1">音色列表按 API 地址和模型分别保存。Fish Audio 请填写声音模型的 reference_id；其他服务商请填写对应 voice ID。不同服务商/模型的音色不会混用。</p>
                {testVoiceError && <p className="text-xs mt-1 text-red-400">{testVoiceError}</p>}
            </div>
        </div>
    );
};

export default SpeechConfigPanel;
