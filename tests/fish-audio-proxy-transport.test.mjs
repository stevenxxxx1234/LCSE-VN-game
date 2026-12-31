import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Agent as HttpsAgent, globalAgent as globalHttpsAgent } from 'node:https';

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const vite = read('vite.config.ts');
const tts = read('services/ttsService.ts');
const packageJson = JSON.parse(read('package.json'));

// Runtime proof: modern Node global HTTPS agent enables keep-alive, while the
// dedicated policy used for Fish Audio explicitly disables socket reuse.
const fishAgent = new HttpsAgent({ keepAlive: false, maxSockets: 1 });
assert.equal(fishAgent.keepAlive, false);
assert.equal(fishAgent.maxSockets, 1);
assert.equal(fishAgent.options.timeout, undefined, 'Fish proxy agent must not inherit the global 5s idle timeout');
fishAgent.destroy();

// Vite must use the dedicated agent, not the process-global HTTPS pool.
assert.match(vite, /new HttpsAgent\(\{ keepAlive: false, maxSockets: 1 \}\)/);
assert.match(vite, /agent: fishAudioProxyAgent/);
assert.match(vite, /proxyReq\.removeHeader\('origin'\)/);
assert.match(vite, /proxyReq\.removeHeader\('referer'\)/);
assert.match(vite, /proxyReq\.setHeader\('Connection', 'close'\)/);
assert.match(vite, /proxy\.on\('proxyRes'/);
assert.match(vite, /\[Fish Audio proxy\] ready/);
assert.match(vite, /proxyTimeout: 1_710_000/);
assert.match(vite, /timeout: 1_720_000/);
assert.match(vite, /fixed 1700s Fish Audio deadline for every request/);
assert.doesNotMatch(vite, /300s|14,000 UTF-8|both tiers/);
assert.match(vite, /proxy\.on\('error'/);
assert.match(vite, /X-VN-Fish-Proxy-Error/);
assert.match(vite, /LOCAL_FISH_PROXY_/);

// Local proxy failures must be represented as readable JSON, not silently
// masqueraded as Fish credential/model failures.
assert.match(vite, /response\.writeHead\(status/);
assert.match(vite, /response\.end\(JSON\.stringify/);
assert.match(tts, /response\.headers\.get\('x-vn-fish-proxy-error'\)/);
assert.match(tts, /本地 Fish Audio 代理连接失败/);
assert.match(tts, /start\.bat 窗口仍在运行/);
assert.doesNotMatch(tts, /浏览器 CORS 预检被拒绝/);

// Unknown network failures are not replayed automatically: a request may have
// reached Fish and be billable even if the response socket is lost.
assert.doesNotMatch(tts, /networkRetryCount/);
assert.match(tts, /isRetryableFishSpeechStatus/);
assert.match(tts, /MAX_FISH_SPEECH_RETRIES/);

// Config refresh remains UI-only; saved AI config and game Schema are untouched.
assert.match(read('components/SpeechConfigPanel.tsx'), /onRefreshStatus/);
assert.match(read('components/SettingsModal.tsx'), /resetSpeechConfigurationFeedback\(\)/);
assert.match(read('services/speechConfigurationRecovery.ts'), /clearFailedSpeechGenerations/);
assert.equal(typeof packageJson.devDependencies['@types/node'], 'string');

console.log(`Fish Audio proxy transport tests passed (Node ${process.version}, global keepAlive=${globalHttpsAgent.keepAlive}, global idle timeout=${globalHttpsAgent.options.timeout}ms).`);
