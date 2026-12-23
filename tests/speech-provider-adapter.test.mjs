import assert from 'node:assert/strict';
import {
    buildFishAudioTtsEndpoint,
    buildSpeechProviderRequest,
    detectSpeechProvider,
    getSpeechRequestUrl,
} from '../.test-build/services/speechProviderAdapter.js';

const fishConfig = {
    apiUrl: 'https://api.fish.audio',
    apiKey: 'test-key-never-used-for-network',
    model: 's3-pro-free',
    voice: 'test-reference-id',
};

assert.equal(detectSpeechProvider(fishConfig.apiUrl), 'fish-audio');
assert.equal(detectSpeechProvider('https://api.fish.audio/v1'), 'fish-audio');
assert.equal(detectSpeechProvider('https://api.siliconflow.cn/v1'), 'openai-compatible');
assert.equal(buildFishAudioTtsEndpoint('https://api.fish.audio'), 'https://api.fish.audio/v1/tts');
assert.equal(buildFishAudioTtsEndpoint('https://api.fish.audio/v1'), 'https://api.fish.audio/v1/tts');
assert.equal(buildFishAudioTtsEndpoint('https://api.fish.audio/v1/tts/'), 'https://api.fish.audio/v1/tts');

const fishRequest = buildSpeechProviderRequest(fishConfig, '[excited] 你好');
assert.equal(fishRequest.provider, 'fish-audio');
assert.equal(fishRequest.endpoint, 'https://api.fish.audio/v1/tts');
assert.equal(fishRequest.headers.Authorization, 'Bearer test-key-never-used-for-network');
assert.equal(fishRequest.headers.model, 's3-pro-free');
assert.equal(fishRequest.headers['Content-Type'], 'application/json');
assert.equal(fishRequest.headers.Accept, undefined, 'Fish native request does not add a browser-specific Accept header');
assert.deepEqual(JSON.parse(fishRequest.body), {
    text: '[excited] 你好',
    reference_id: 'test-reference-id',
    format: 'mp3',
});
assert.equal(getSpeechRequestUrl(fishRequest, true), '/__fish-audio/v1/tts');
assert.equal(getSpeechRequestUrl(fishRequest, false), 'https://api.fish.audio/v1/tts');

// Existing SiliconFlow/OpenAI-compatible providers retain their original route and payload.
const siliconFlowRequest = buildSpeechProviderRequest({
    apiUrl: 'https://api.siliconflow.cn/v1',
    apiKey: 'siliconflow-test-key',
    model: 'FunAudioLLM/CosyVoice2-0.5B',
    voice: 'FunAudioLLM/CosyVoice2-0.5B:anna',
}, '测试');
assert.equal(siliconFlowRequest.provider, 'openai-compatible');
assert.equal(siliconFlowRequest.endpoint, 'https://api.siliconflow.cn/v1/audio/speech');
assert.equal(siliconFlowRequest.headers.model, undefined);
assert.equal(siliconFlowRequest.headers.Accept, 'audio/mpeg', 'OpenAI-compatible/SiliconFlow headers remain unchanged');
assert.deepEqual(JSON.parse(siliconFlowRequest.body), {
    model: 'FunAudioLLM/CosyVoice2-0.5B',
    voice: 'FunAudioLLM/CosyVoice2-0.5B:anna',
    input: '测试',
});
assert.equal(getSpeechRequestUrl(siliconFlowRequest, true), siliconFlowRequest.endpoint);

console.log('Speech provider adapter tests passed.');
