/**
 * Provider-specific TTS request adapter.
 * The default path deliberately preserves the existing OpenAI-compatible
 * contract used by SiliconFlow and other compatible services.
 */
export interface SpeechProviderConfig {
    apiUrl: string;
    apiKey: string;
    model: string;
    voice: string;
}

export type SpeechProviderKind = 'openai-compatible' | 'fish-audio';

export interface SpeechProviderRequest {
    provider: SpeechProviderKind;
    endpoint: string;
    headers: Record<string, string>;
    body: string;
}

export function detectSpeechProvider(apiUrl: string): SpeechProviderKind {
    try {
        const hostname = new URL((apiUrl || '').trim()).hostname.toLowerCase();
        return hostname === 'api.fish.audio' || hostname.endsWith('.api.fish.audio')
            ? 'fish-audio'
            : 'openai-compatible';
    } catch {
        return 'openai-compatible';
    }
}

export function buildFishAudioTtsEndpoint(apiUrl: string): string {
    const url = new URL((apiUrl || '').trim());
    let pathname = url.pathname.replace(/\/+$/, '');

    if (/\/v1\/tts$/i.test(pathname)) {
        // The user entered the complete Fish Audio endpoint.
    } else if (/\/v1$/i.test(pathname)) {
        pathname = `${pathname}/tts`;
    } else {
        pathname = `${pathname}/v1/tts`;
    }

    url.pathname = pathname || '/v1/tts';
    url.search = '';
    url.hash = '';
    return url.toString();
}

export function buildSpeechProviderRequest(
    config: SpeechProviderConfig,
    text: string,
): SpeechProviderRequest {
    const provider = detectSpeechProvider(config.apiUrl);

    if (provider === 'fish-audio') {
        return {
            provider,
            endpoint: buildFishAudioTtsEndpoint(config.apiUrl),
            headers: {
                Authorization: `Bearer ${config.apiKey}`,
                'Content-Type': 'application/json',
                // Fish Audio selects its synthesis backend via this HTTP header.
                model: config.model,
            },
            body: JSON.stringify({
                text,
                reference_id: config.voice,
                format: 'mp3',
            }),
        };
    }

    // Keep the previous OpenAI-compatible request contract unchanged.
    return {
        provider,
        endpoint: `${config.apiUrl.replace(/\/$/, '')}/audio/speech`,
        headers: {
            Authorization: `Bearer ${config.apiKey}`,
            'Content-Type': 'application/json',
            Accept: 'audio/mpeg',
        },
        body: JSON.stringify({ model: config.model, voice: config.voice, input: text }),
    };
}

/**
 * The Windows source launcher runs Vite on localhost. Route Fish requests
 * through its same-origin development proxy so browser CORS does not block
 * the native Fish API request. Production/static hosting needs its own proxy.
 */
export function getSpeechRequestUrl(request: SpeechProviderRequest, isViteDev: boolean): string {
    if (request.provider !== 'fish-audio' || !isViteDev) return request.endpoint;

    const endpoint = new URL(request.endpoint);
    return `/__fish-audio${endpoint.pathname}${endpoint.search}`;
}
