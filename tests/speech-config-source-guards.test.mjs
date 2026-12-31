import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const speechPanel = read('components/SpeechConfigPanel.tsx');
const aiPanel = read('components/AIConfigPanel.tsx');
const setup = read('components/SetupScreen.tsx');
const settings = read('components/SettingsModal.tsx');
const tts = read('services/ttsService.ts');
const reliability = read('services/speechRequestReliability.ts');
const adapter = read('services/speechProviderAdapter.ts');
const viteConfig = read('vite.config.ts');
const action = read('services/actionHandler.ts');
const gameScreen = read('components/GameScreen.tsx');
const speechStatus = read('services/speechGenerationStatus.ts');

// Both entry points continue using the same AI panel and therefore the same speech controls.
assert.match(setup, /<AIConfigPanel\s+aiConfig=\{aiConfig\}\s+onAiConfigChange=\{setAiConfig\}/);
assert.match(settings, /<AIConfigPanel[\s\S]*?aiConfig=\{aiConfig\}[\s\S]*?onAiConfigChange=\{setAiConfig\}/);
assert.match(settings, /setGlobalAiConfig\(aiConfig\)/);

// A single speechConfig is shared across every text provider transition/update.
assert.match(aiPanel, /const speechConfig: SiliconCloudConfig = aiConfig\.speechConfig \?\? DEFAULT_SPEECH_CONFIG/);
assert.doesNotMatch(aiPanel, /geminiSpeechConfig|openAISpeechConfig/);
assert.match(aiPanel, /speechConfig\s*\}\s*;/);
assert.match(aiPanel, /onAiConfigChange\(\{ \.\.\.aiConfig, speechConfig: newSpeechConfig \} as AIConfig\)/);
assert.equal((aiPanel.match(/<SpeechConfigPanel/g) || []).length, 1, 'one shared speech configuration panel is available independently of the selected text platform');

// The shared speech panel exposes independent custom model and provider/model-specific voice catalogs.
assert.match(speechPanel, /SPEECH_PREFERENCES_STORAGE_KEY/);
assert.match(speechPanel, /value=\{newSpeechModel\}/);
assert.match(speechPanel, /onClick=\{handleAddSpeechModel\}/);
assert.match(speechPanel, /value=\{newSpeechVoice\}/);
assert.match(speechPanel, /onClick=\{handleAddSpeechVoice\}/);
assert.match(speechPanel, /getAvailableSpeechModels\(preferences, config\.apiUrl, config\.model\)/);
assert.match(speechPanel, /getAvailableSpeechVoices\(preferences, config\.apiUrl, config\.model\)/);
assert.match(speechPanel, /addSpeechVoicePreference\(preferences, config\.apiUrl, config\.model, voiceId\)/);
assert.match(speechPanel, /刷新语音状态/);
assert.match(speechPanel, /onRefreshStatus\?\.\(\)/);
assert.match(speechPanel, /placeholder=\{speechProvider === 'fish-audio'/);

// The OpenAI-compatible contract remains the default, while Fish Audio receives
// its documented native endpoint, model header and text/reference_id body.
assert.match(tts, /buildSpeechProviderRequest\(\{/);
assert.match(tts, /getSpeechRequestTimeoutMs/);
assert.match(reliability, /FISH_SPEECH_REQUEST_TIMEOUT_MS = 1_700_000/);
assert.match(reliability, /getSpeechRequestTimeoutMs\(_text\?: string\): number/);
assert.doesNotMatch(reliability, /FISH_SPEECH_STANDARD_TIMEOUT_MS|FISH_SPEECH_LONG_TEXT_THRESHOLD_BYTES|300_000|TextEncoder/);
assert.match(reliability, /return FISH_SPEECH_REQUEST_TIMEOUT_MS/);
assert.match(tts, /request\.provider === 'fish-audio'[\s\S]*?getSpeechRequestTimeoutMs\(sourceText\)[\s\S]*?: OPENAI_COMPATIBLE_SPEECH_TIMEOUT_MS/);
assert.match(tts, /OPENAI_COMPATIBLE_SPEECH_TIMEOUT_MS = 120_000/);
assert.match(tts, /Fish Audio 所有请求统一使用 1700 秒时限，不按文本长度分档/);
assert.doesNotMatch(tts, /14,000 字节|300 秒/);
assert.match(tts, /当前 OpenAI 兼容服务商的原有请求时限保持不变/);
assert.match(tts, /generateSpeechFromRequest\(request, endpoint, text\)/);
assert.match(tts, /AbortController/);
assert.match(tts, /const timeoutId = setTimeout[\s\S]*?await fetch\([\s\S]*?const responseBlob = await response\.blob\(\)[\s\S]*?finally \{\s*clearTimeout\(timeoutId\)/, 'the deadline covers both the request and complete streamed audio body');
assert.match(tts, /Fish Audio 返回了 JSON 而不是音频数据/);
assert.match(tts, /getSpeechRequestUrl\(request, import\.meta\.env\.DEV\)/);
assert.match(adapter, /hostname === 'api\.fish\.audio'/);
assert.match(adapter, /pathname = `\$\{pathname\}\/v1\/tts`/);
assert.match(adapter, /pathname = `\$\{pathname\}\/tts`/);
assert.match(adapter, /model: config\.model/);
assert.match(adapter, /reference_id: config\.voice/);
assert.match(adapter, /JSON\.stringify\(\{\s*text,\s*reference_id: config\.voice,\s*format: 'mp3'/);
assert.match(adapter, /JSON\.stringify\(\{ model: config\.model, voice: config\.voice, input: text \}\)/);
assert.match(viteConfig, /'\/__fish-audio'/);
assert.match(viteConfig, /target: 'https:\/\/api\.fish\.audio'/);
assert.match(viteConfig, /new HttpsAgent\(\{ keepAlive: false, maxSockets: 1 \}\)/);
assert.match(viteConfig, /agent: fishAudioProxyAgent/);
assert.match(viteConfig, /proxyReq\.setHeader\('Connection', 'close'\)/);
assert.match(viteConfig, /proxy\.on\('error'/);
assert.match(viteConfig, /LOCAL_FISH_PROXY_/);
assert.match(tts, /LOCAL_FISH_PROXY_/);
assert.match(tts, /本地 Fish Audio 代理连接失败/);
assert.doesNotMatch(tts, /浏览器 CORS 预检被拒绝/);

// The original post-commit, interaction-only speech projection remains intact.
assert.match(action, /function schedulePostCommitEroticSpeech\(outcome: NarrativeActionOutcome\)[\s\S]*?if \(!outcome\.speechEligible\) return[\s\S]*?markSpeechGenerating\(outcome\.segmentId\)[\s\S]*?await generateSpeech\(outcome\.storyText, speechConfig\)[\s\S]*?waitForGameTurnIdle\(\)[\s\S]*?attachAudioToStorySegment/);
assert.match(action, /markSpeechFailed\(outcome\.segmentId, message\)/);
assert.doesNotMatch(action, /if \(!speechConfig\?\.apiKey\) return/);
assert.match(gameScreen, /useSyncExternalStore/);
assert.match(gameScreen, /语音生成中/);
assert.match(gameScreen, /语音生成失败/);
assert.match(speechStatus, /Transient UI-only state/);
assert.match(speechStatus, /Object\.freeze/);
assert.match(action, /speechEligible: isInteraction/);
assert.match(action, /turnCommitted = true;[\s\S]*?schedulePostCommitEroticSpeech\(narrativeOutcome\)/);
assert.match(gameScreen, /segment\.isInteractionSegment && segment\.audioUrl/);
assert.match(settings, /resetSpeechConfigurationFeedback\(\)/);
assert.match(aiPanel, /<SpeechConfigPanel[\s\S]*?onRefreshStatus=\{resetSpeechConfigurationFeedback\}/);

console.log('Speech configuration source guard tests passed.');


// Manual retry reuses the already-committed segment prose and current saved
// speech configuration; it must never dispatch a new narrative/text request.
assert.match(action, /export async function regenerateEroticSpeechForSegment\(segmentId: string\)[\s\S]*?segment\.id === segmentId && segment\.isInteractionSegment[\s\S]*?markSpeechGenerating\(segmentId\)[\s\S]*?useSettingsStore\.getState\(\)\.aiConfig[\s\S]*?await generateSpeech\(initialSegment\.story, speechConfig\)[\s\S]*?waitForGameTurnIdle\(\)[\s\S]*?attachAudioToStorySegment\(state\.storyHistory, segmentId, generatedAudioUrl!\)[\s\S]*?clearSpeechGeneration\(segmentId\)/);
assert.match(action, /manualEroticSpeechInFlight/);
const retryBody = action.slice(action.indexOf('export async function regenerateEroticSpeechForSegment'), action.indexOf('async function refreshEroticStatusForCommittedScene'));
assert.doesNotMatch(retryBody, /dispatchGameAction|handleInteractionAction|generateInitialWorldTemplate|generateNarrative/i, 'manual speech retry never regenerates story text or dispatches a game turn');
assert.match(gameScreen, /segment\.isInteractionSegment && \([\s\S]*?重新生成语音/);
assert.match(gameScreen, /actionHandler\.regenerateEroticSpeechForSegment\(segment\.id\)/);
assert.match(gameScreen, /title="使用当前已保存的语音服务商、模型和音色/);
console.log('Manual erotic speech regeneration source guards passed.');
