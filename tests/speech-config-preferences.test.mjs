import assert from 'node:assert/strict';
import {
    addSpeechModelPreference,
    addSpeechVoicePreference,
    createEmptySpeechPreferences,
    DEFAULT_SPEECH_MODEL,
    DEFAULT_SPEECH_VOICES,
    getAvailableSpeechModels,
    getAvailableSpeechVoices,
    getPreferredSpeechVoice,
    getSpeechProviderKey,
    getSpeechProviderModelKey,
    parseSpeechPreferences,
    selectSpeechVoicePreference,
} from '../.test-build/components/speechConfigPreferences.js';

const siliconFlow = 'https://api.siliconflow.cn/v1';
const providerA = 'https://tts.example.com/v1';
const providerB = 'https://other-tts.example.com/v1';

let preferences = createEmptySpeechPreferences();

// The original SiliconFlow/CosyVoice defaults remain available.
assert.deepEqual(getAvailableSpeechModels(preferences, siliconFlow), [DEFAULT_SPEECH_MODEL]);
assert.deepEqual(getAvailableSpeechVoices(preferences, siliconFlow, DEFAULT_SPEECH_MODEL), DEFAULT_SPEECH_VOICES);
assert.equal(getPreferredSpeechVoice(preferences, siliconFlow, DEFAULT_SPEECH_MODEL), DEFAULT_SPEECH_VOICES[0]);

// Model IDs are trimmed, de-duplicated, selected by the UI, and isolated per API base URL.
preferences = addSpeechModelPreference(preferences, providerA, '  vendor/tts-model-a  ');
preferences = addSpeechModelPreference(preferences, providerA, 'vendor/tts-model-a');
assert.deepEqual(getAvailableSpeechModels(preferences, providerA), ['vendor/tts-model-a']);
assert.deepEqual(getAvailableSpeechModels(preferences, providerB), []);
assert.deepEqual(getAvailableSpeechModels(preferences, providerA, 'legacy/current-model'), ['vendor/tts-model-a', 'legacy/current-model']);
assert.equal(getAvailableSpeechModels(preferences, providerA).length, 1, 'duplicate model IDs must not be added twice');

// Voice IDs are isolated by both provider and model, and adding one selects it immediately.
const modelA = 'vendor/tts-model-a';
const modelB = 'vendor/tts-model-b';
preferences = addSpeechVoicePreference(preferences, providerA, modelA, '  voice-professional-01  ');
assert.deepEqual(getAvailableSpeechVoices(preferences, providerA, modelA), ['voice-professional-01']);
assert.equal(getPreferredSpeechVoice(preferences, providerA, modelA), 'voice-professional-01');
assert.deepEqual(getAvailableSpeechVoices(preferences, providerA, modelB), []);
assert.deepEqual(getAvailableSpeechVoices(preferences, providerB, modelA), []);

// Selecting a voice remembers it per provider/model without changing another model's choice.
preferences = addSpeechVoicePreference(preferences, providerA, modelA, 'voice-calm-02');
preferences = selectSpeechVoicePreference(preferences, providerA, modelA, 'voice-professional-01');
assert.equal(getPreferredSpeechVoice(preferences, providerA, modelA), 'voice-professional-01');
assert.deepEqual(getAvailableSpeechVoices(preferences, providerA, modelA), ['voice-professional-01', 'voice-calm-02']);

// API URL normalization avoids duplicate catalogs caused only by case/trailing slashes.
assert.equal(getSpeechProviderKey('HTTPS://TTS.EXAMPLE.COM/v1/'), getSpeechProviderKey(providerA));
assert.notEqual(getSpeechProviderModelKey(providerA, modelA), getSpeechProviderModelKey(providerA, modelB));
assert.notEqual(getSpeechProviderModelKey(providerA, modelA), getSpeechProviderModelKey(providerB, modelA));

// Stored preferences survive serialization and malformed storage safely falls back to an empty catalog.
const roundTrip = parseSpeechPreferences(JSON.stringify(preferences));
assert.deepEqual(roundTrip, preferences);
assert.deepEqual(parseSpeechPreferences('{not valid json'), createEmptySpeechPreferences());
assert.deepEqual(parseSpeechPreferences('null'), createEmptySpeechPreferences());
assert.equal(
    getPreferredSpeechVoice(roundTrip, providerA, modelA),
    'voice-professional-01',
    'selected model-specific voice must survive persistence',
);

console.log('Speech configuration preference tests passed.');
