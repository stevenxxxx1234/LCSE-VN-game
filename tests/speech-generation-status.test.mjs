import assert from 'node:assert/strict';
import {
    clearSpeechGeneration,
    getSpeechGenerationSnapshot,
    markSpeechFailed,
    markSpeechGenerating,
    subscribeSpeechGeneration,
} from '../.test-build/services/speechGenerationStatus.js';

let notifications = 0;
const unsubscribe = subscribeSpeechGeneration(() => { notifications += 1; });

markSpeechGenerating('segment-1');
assert.equal(getSpeechGenerationSnapshot()['segment-1'].status, 'generating');
assert.equal(getSpeechGenerationSnapshot()['segment-1'].message, undefined);

markSpeechFailed('segment-1', 'Fish Audio HTTP 402');
assert.equal(getSpeechGenerationSnapshot()['segment-1'].status, 'failed');
assert.equal(getSpeechGenerationSnapshot()['segment-1'].message, 'Fish Audio HTTP 402');

markSpeechGenerating('segment-1');
assert.equal(getSpeechGenerationSnapshot()['segment-1'].status, 'generating', 'retry/new generation clears prior failure');

clearSpeechGeneration('segment-1');
assert.equal(getSpeechGenerationSnapshot()['segment-1'], undefined);
assert.equal(notifications, 4);

unsubscribe();
console.log('Speech generation status tests passed.');
