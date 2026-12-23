import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const store = read('../stores/useInteractionStore.ts');
const playback = read('../stores/useEroticVideoPlaybackStore.ts');
const action = read('../services/actionHandler.ts');
const screen = read('../components/GameScreen.tsx');
const shortcut = read('../components/EroticShortcutPanel.tsx');
const pact = read('../components/EroticPactPanel.tsx');
const legacyPanel = read('../components/EroticInteractionPanel.tsx');
const app = read('../App.tsx');
const player = read('../components/VideoPlayer.tsx');

// Video playback is triggered only by explicit UI confirmations; there is no
// segment watcher, AI dispatch hook, TTS callback or status-card callback.
assert.match(playback, /triggerEroticVideoFromUi: \(instruction, selectedTargets, videos\) => \{/);
const triggerStart = playback.indexOf('triggerEroticVideoFromUi: (instruction, selectedTargets, videos) => {');
const triggerEnd = playback.indexOf('\n    playNextVideo:', triggerStart);
const trigger = playback.slice(triggerStart, triggerEnd);
assert.match(trigger, /const safeTargets = \(selectedTargets \|\| \[\]\)/);
assert.match(trigger, /const context = \[\.\.\.safeTargets, confirmedInstruction\]/);
assert.match(trigger, /selectVideoForSceneAttempt\(library, context, '', 0, \[\]\)/, 'a newly confirmed UI instruction begins a fresh matching/rotation session');
assert.match(trigger, /playCount: 1,[\s\S]*?playedVideoIds: \[selected\.id\]/);
assert.doesNotMatch(trigger, /aiService|dispatchGameAction|processPlayerAction|storyHistory|isInteractionSegment|generateSpeech|EroticStatus/);
for (const stale of ['beginSceneVideoForAction', 'bindSceneVideoToSegment', 'syncVideoForScene', 'lockedSceneVideoKey', 'sceneVideoSegmentId']) {
  assert.doesNotMatch(playback, new RegExp(stale), `${stale} must be removed from the video state machine`);
  assert.doesNotMatch(store, new RegExp(stale), `${stale} must be removed from the interaction store`);
}
assert.doesNotMatch(screen, /createSceneVideoLockKey|bindSceneVideoToSegment|syncVideoForScene|lastSegment\.isInteractionSegment[\s\S]{0,240}Video/);
assert.doesNotMatch(screen, /useEffect\([\s\S]{0,500}isInteractionSegment[\s\S]{0,300}(?:triggerEroticVideoFromUi|stopSceneVideoSession)/,
  'AI-created story segments must never start or stop uploaded videos');

// Main input, all quick choices, the shortcut confirm dialog, the relationship
// confirm button, and the legacy panel each trigger media before AI/action dispatch.
const uiAction = screen.slice(screen.indexOf('const runEroticAction'), screen.indexOf('const getHoursFromInput'));
assert.ok(uiAction.indexOf('triggerEroticVideoFromUi') >= 0);
assert.ok(uiAction.indexOf('triggerEroticVideoFromUi') < uiAction.indexOf('handleInteractionAction('));
assert.doesNotMatch(uiAction, /if\s*\(generateText\)/, 'video must not depend on the text-generation checkbox');
assert.doesNotMatch(uiAction, /\.then\(succeeded[\s\S]*stopSceneVideoSession/);
assert.match(shortcut, /triggerEroticVideoFromUi\(prompt, useInteractionStore\.getState\(\)\.interactionTargets, eroticVideos\)/);
assert.ok(shortcut.indexOf('triggerEroticVideoFromUi(prompt') < shortcut.indexOf('void handleInteractionAction('));
assert.match(shortcut, /void handleInteractionAction\([\s\S]*?\.catch\([\s\S]*?return true;/, 'shortcut modal confirmation must not await AI/story completion');
assert.doesNotMatch(shortcut, /stopSceneVideoSession/);
assert.match(pact, /triggerEroticVideoFromUi\(confirmedInstruction, \[target\], eroticVideos\)/);
assert.ok(pact.indexOf('triggerEroticVideoFromUi(confirmedInstruction') < pact.indexOf('actionHandler.establishEroticRelationship('));
assert.match(legacyPanel, /triggerEroticVideoFromUi\(prompt, interactionTargets, eroticVideos\)/);
assert.ok(legacyPanel.indexOf('triggerEroticVideoFromUi(prompt') < legacyPanel.indexOf('handleInteractionAction(prompt'));

// Dispatch/AI/world pipeline contains no video actions, even on failure.
const dispatchStart = action.indexOf('export async function dispatchGameAction');
const processStart = action.indexOf('return processPlayerAction(request.prompt', dispatchStart);
const dispatchEnd = action.indexOf('\n\n/** OPT-PLAN-V2.0', processStart);
const dispatch = action.slice(dispatchStart, dispatchEnd);
assert.doesNotMatch(dispatch, /triggerEroticVideoFromUi|beginSceneVideoForAction|stopSceneVideoSession|VideoPlayer/);
const playerActionBody = action.slice(action.indexOf('export async function processPlayerAction'), action.indexOf('export async function handleStoryCruiseAction'));
assert.doesNotMatch(playerActionBody, /Video|stopSceneVideoSession|triggerEroticVideoFromUi/);

// Closing/ending is solely a media-player operation; neither App nor player
// reattaches to a story segment or dispatches an action.
assert.match(app, /closeVideoPlayer/);
assert.match(player, /onClose: \(\) => void/);
assert.match(player, /onClick=\{onClose\}/);
assert.match(playback, /closeVideoPlayer: \(\) => \{[\s\S]*?set\(\{ isVideoPlayerVisible: false, currentVideoUrl: null \}\)/);
assert.match(playback, /handleVideoEnded: \(\) => \{[\s\S]*?get\(\)\.playNextVideo\(\)/);
assert.doesNotMatch(playback, /useGameStore|useInteractionStore|actionHandler|aiService|generateSpeech|useEroticStatusStore/);
assert.doesNotMatch(store, /isVideoPlayerVisible|currentVideoUrl|playNextVideo|closeVideoPlayer|triggerEroticVideoFromUi/);

console.log('V20.45 video/UI isolation passed: all erotic confirm buttons start local uploads; AI, text, TTS, status cards, story segments and world simulation cannot start, replay or close them.');
