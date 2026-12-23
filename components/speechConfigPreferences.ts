/**
 * Browser-local catalog for speech models and provider/model-specific voices.
 * The active API key and selected model/voice remain in the existing AI settings.
 */
export const SPEECH_PREFERENCES_STORAGE_KEY = 'customSpeechPreferences_v1';

export const DEFAULT_SPEECH_MODEL = 'FunAudioLLM/CosyVoice2-0.5B';

export const DEFAULT_SPEECH_VOICES = [
    'FunAudioLLM/CosyVoice2-0.5B:anna',
    'FunAudioLLM/CosyVoice2-0.5B:claire',
    'FunAudioLLM/CosyVoice2-0.5B:diana',
];

export interface SpeechConfigPreferences {
    modelsByProvider: Record<string, string[]>;
    voicesByProviderModel: Record<string, string[]>;
    selectedVoiceByProviderModel: Record<string, string>;
}

export const createEmptySpeechPreferences = (): SpeechConfigPreferences => ({
    modelsByProvider: {},
    voicesByProviderModel: {},
    selectedVoiceByProviderModel: {},
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const uniqueNonEmptyStrings = (values: unknown[]): string[] => [
    ...new Set(values.filter((value): value is string => typeof value === 'string').map(value => value.trim()).filter(Boolean)),
];

const parseStringListMap = (value: unknown): Record<string, string[]> => {
    if (!isRecord(value)) return {};
    return Object.fromEntries(
        Object.entries(value).map(([key, entry]) => [key, Array.isArray(entry) ? uniqueNonEmptyStrings(entry) : []]),
    );
};

const parseStringMap = (value: unknown): Record<string, string> => {
    if (!isRecord(value)) return {};
    return Object.fromEntries(
        Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && !!entry[1].trim()),
    );
};

export function parseSpeechPreferences(raw: string | null): SpeechConfigPreferences {
    if (!raw) return createEmptySpeechPreferences();
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!isRecord(parsed)) return createEmptySpeechPreferences();
        return {
            modelsByProvider: parseStringListMap(parsed.modelsByProvider),
            voicesByProviderModel: parseStringListMap(parsed.voicesByProviderModel),
            selectedVoiceByProviderModel: parseStringMap(parsed.selectedVoiceByProviderModel),
        };
    } catch {
        return createEmptySpeechPreferences();
    }
}

/** Normalize only the API base URL identity; query/hash values are intentionally excluded. */
export function getSpeechProviderKey(apiUrl: string): string {
    const value = (apiUrl || '').trim();
    if (!value) return 'default-provider';
    try {
        const url = new URL(value);
        const path = url.pathname.replace(/\/+$/, '');
        return `${url.protocol.toLowerCase()}//${url.host.toLowerCase()}${path}`;
    } catch {
        return value.replace(/\/+$/, '').toLowerCase();
    }
}

export function getSpeechProviderModelKey(apiUrl: string, model: string): string {
    return JSON.stringify([getSpeechProviderKey(apiUrl), (model || '').trim()]);
}

const isSiliconFlowProvider = (apiUrl: string): boolean => {
    try {
        return new URL((apiUrl || '').trim()).hostname.toLowerCase() === 'api.siliconflow.cn';
    } catch {
        return false;
    }
};

export function getAvailableSpeechModels(
    preferences: SpeechConfigPreferences,
    apiUrl: string,
    currentModel = '',
): string[] {
    const defaults = isSiliconFlowProvider(apiUrl) ? [DEFAULT_SPEECH_MODEL] : [];
    const providerModels = preferences.modelsByProvider[getSpeechProviderKey(apiUrl)] || [];
    return uniqueNonEmptyStrings([...defaults, ...providerModels, currentModel]);
}

export function getAvailableSpeechVoices(
    preferences: SpeechConfigPreferences,
    apiUrl: string,
    model: string,
): string[] {
    const defaults = isSiliconFlowProvider(apiUrl) && model.trim() === DEFAULT_SPEECH_MODEL
        ? DEFAULT_SPEECH_VOICES
        : [];
    const key = getSpeechProviderModelKey(apiUrl, model);
    const customVoices = preferences.voicesByProviderModel[key] || [];
    return uniqueNonEmptyStrings([...defaults, ...customVoices]);
}

export function addSpeechModelPreference(
    preferences: SpeechConfigPreferences,
    apiUrl: string,
    model: string,
): SpeechConfigPreferences {
    const modelId = model.trim();
    if (!modelId) return preferences;
    const key = getSpeechProviderKey(apiUrl);
    const existing = preferences.modelsByProvider[key] || [];
    if (existing.includes(modelId)) return preferences;
    return {
        ...preferences,
        modelsByProvider: {
            ...preferences.modelsByProvider,
            [key]: [...existing, modelId],
        },
    };
}

export function selectSpeechVoicePreference(
    preferences: SpeechConfigPreferences,
    apiUrl: string,
    model: string,
    voice: string,
): SpeechConfigPreferences {
    const voiceId = voice.trim();
    if (!voiceId || !model.trim()) return preferences;
    const key = getSpeechProviderModelKey(apiUrl, model);
    return {
        ...preferences,
        selectedVoiceByProviderModel: {
            ...preferences.selectedVoiceByProviderModel,
            [key]: voiceId,
        },
    };
}

export function addSpeechVoicePreference(
    preferences: SpeechConfigPreferences,
    apiUrl: string,
    model: string,
    voice: string,
): SpeechConfigPreferences {
    const voiceId = voice.trim();
    if (!voiceId || !model.trim()) return preferences;
    const key = getSpeechProviderModelKey(apiUrl, model);
    const existing = preferences.voicesByProviderModel[key] || [];
    return {
        ...preferences,
        voicesByProviderModel: {
            ...preferences.voicesByProviderModel,
            [key]: existing.includes(voiceId) ? existing : [...existing, voiceId],
        },
        selectedVoiceByProviderModel: {
            ...preferences.selectedVoiceByProviderModel,
            [key]: voiceId,
        },
    };
}

export function getPreferredSpeechVoice(
    preferences: SpeechConfigPreferences,
    apiUrl: string,
    model: string,
): string {
    const key = getSpeechProviderModelKey(apiUrl, model);
    const available = getAvailableSpeechVoices(preferences, apiUrl, model);
    const selected = preferences.selectedVoiceByProviderModel[key];
    if (selected && available.includes(selected)) return selected;
    return available[0] || '';
}
