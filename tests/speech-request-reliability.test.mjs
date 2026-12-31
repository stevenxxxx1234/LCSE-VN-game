import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const reliability = require('../.test-build/services/speechRequestReliability.js');

assert.equal(reliability.isRetryableFishSpeechStatus(429), true);
assert.equal(reliability.isRetryableFishSpeechStatus(503), true);
assert.equal(reliability.isRetryableFishSpeechStatus(401), false);
assert.equal(reliability.isRetryableFishSpeechStatus(402), false);
assert.equal(reliability.isRetryableFishSpeechStatus(404), false);
assert.equal(reliability.getFishSpeechRetryDelayMs(1, null, Date.now(), () => 0), 1000);
assert.equal(reliability.getFishSpeechRetryDelayMs(2, '3', Date.now(), () => 0), 3000);
assert.equal(reliability.getFishSpeechRetryDelayMs(1, '99', Date.now(), () => 0), 8000);
const fixedTimeoutMs = 1_700_000;
assert.equal(reliability.getSpeechRequestTimeoutMs('short text'), fixedTimeoutMs, 'all Fish Audio requests receive exactly 1700 seconds');
assert.equal(reliability.getSpeechRequestTimeoutMs('a'.repeat(13_999)), fixedTimeoutMs, 'short text uses the same 1700-second tier');
assert.equal(reliability.getSpeechRequestTimeoutMs('a'.repeat(14_000)), fixedTimeoutMs, 'the former 14,000-byte threshold has no effect');
assert.equal(reliability.getSpeechRequestTimeoutMs('a'.repeat(14_001)), fixedTimeoutMs, 'long text also receives exactly 600 seconds');
assert.equal(reliability.getSpeechRequestTimeoutMs('中'.repeat(100_000)), fixedTimeoutMs, 'UTF-8 byte length does not affect the fixed Fish timeout');

const enqueue = reliability.createSerialPromiseQueue();
const order = [];
let releaseFirst;
const firstGate = new Promise(resolve => { releaseFirst = resolve; });
const first = enqueue(async () => {
    order.push('first-start');
    await firstGate;
    order.push('first-end');
    throw new Error('expected failure');
});
const second = enqueue(async () => {
    order.push('second-start');
    return 'second-result';
});
const third = enqueue(async () => {
    order.push('third-start');
    return 'third-result';
});
await Promise.resolve();
assert.deepEqual(order, ['first-start']);
releaseFirst();
await assert.rejects(first, /expected failure/);
assert.equal(await second, 'second-result');
assert.equal(await third, 'third-result');
assert.deepEqual(order, ['first-start', 'first-end', 'second-start', 'third-start']);

console.log('Speech request reliability tests passed.');
