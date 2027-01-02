import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const store = read('../stores/useInteractionStore.ts');
const playback = read('../stores/useEroticVideoPlaybackStore.ts');
const game = read('../components/GameScreen.tsx');
const shortcut = read('../components/EroticShortcutPanel.tsx');
const pact = read('../components/EroticPactPanel.tsx');
const legacyPanel = read('../components/EroticInteractionPanel.tsx');
const action = read('../services/actionHandler.ts');
const transaction = read('../services/turnTransaction.ts');
const app = read('../App.tsx');
const player = read('../components/VideoPlayer.tsx');
const dualCultivationDialog = read('../components/DualCultivationSceneDialog.tsx');

// No gameplay/service/domain/provider code may import or access the playback store.
const fs = await import('node:fs');
const path = await import('node:path');
const { fileURLToPath } = await import('node:url');
const root = fileURLToPath(new URL('../', import.meta.url));
const scanDirectories = ['services', 'domain', 'prompts', 'rules', 'execution'];
for (const directory of scanDirectories) {
    const absolute = path.join(root, directory);
    if (!fs.existsSync(absolute)) continue;
    const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return walk(full);
        if (/\.(ts|tsx|js|jsx)$/i.test(entry.name)) return [full];
        return [];
    });
    for (const file of walk(absolute)) {
        const source = fs.readFileSync(file, 'utf8');
        assert.doesNotMatch(source, /useEroticVideoPlaybackStore|triggerEroticVideoFromUi|closeVideoPlayer|playNextVideo/, `AI/world service boundary violation in ${file}`);
    }
}
const allowedTriggerCallers = new Set([
    'components/GameScreen.tsx',
    'components/EroticShortcutPanel.tsx',
    'components/EroticPactPanel.tsx',
    'components/EroticInteractionPanel.tsx',
    'components/DualCultivationSceneDialog.tsx',
    'stores/useEroticVideoPlaybackStore.ts',
]);
const componentRoot = path.join(root, 'components');
const walkSources = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walkSources(full);
    return /\.(ts|tsx|js|jsx)$/i.test(entry.name) ? [full] : [];
});
for (const file of walkSources(componentRoot)) {
    const source = fs.readFileSync(file, 'utf8');
    if (source.includes('triggerEroticVideoFromUi')) {
        assert.ok(allowedTriggerCallers.has(path.relative(root, file)), `Unexpected video trigger caller: ${path.relative(root, file)}`);
    }
}

// Only confirmed UI actions start locally uploaded videos. Target selection alone
// and every AI/world operation are deliberately absent from this call graph.
const triggerStart = playback.indexOf('triggerEroticVideoFromUi: (instruction, selectedTargets, videos) => {');
const triggerEnd = playback.indexOf('\n    playNextVideo:', triggerStart);
assert.ok(triggerStart >= 0 && triggerEnd > triggerStart);
const trigger = playback.slice(triggerStart, triggerEnd);
assert.match(trigger, /selectVideoForSceneAttempt\(library, context, '', 0, \[\]\)/, 'a newly confirmed UI instruction begins a fresh matching/rotation session');
assert.match(trigger, /playCount: 1,[\s\S]*?playedVideoIds: \[selected\.id\]/);
assert.doesNotMatch(trigger, /useGameStore|useInteractionStore|aiService|dispatchGameAction|processPlayerAction|storyHistory|isInteractionSegment|generateSpeech|EroticStatus|gameTimeInHours/);
assert.doesNotMatch(playback, /bindSceneVideoToSegment|syncVideoForScene|beginSceneVideoForAction|lockedSceneVideoKey|sceneVideoSegmentId/);
assert.doesNotMatch(store, /isVideoPlayerVisible|currentVideoUrl|playNextVideo|closeVideoPlayer|triggerEroticVideoFromUi/);
assert.doesNotMatch(game, /bindSceneVideoToSegment|syncVideoForScene|createSceneVideoLockKey/);
const targetSelection = game.slice(game.indexOf('const handleInteractClick'), game.indexOf('const handleFollowClick'));
assert.match(targetSelection, /onToggleInteractionTarget\(npc\.name\)/, 'selecting an on-screen female NPC only changes the selected target');
assert.doesNotMatch(targetSelection, /triggerEroticVideoFromUi|dispatchGameAction|handleInteractionAction/, 'target selection alone never triggers video or AI dispatch');
const mainAction = game.slice(game.indexOf('const runEroticAction'), game.indexOf('const getHoursFromInput'));
assert.ok(mainAction.indexOf('triggerEroticVideoFromUi') < mainAction.indexOf('if (eroticActionInFlightRef.current)'), 'video trigger must precede the AI in-flight guard');
assert.ok(mainAction.indexOf('triggerEroticVideoFromUi') < mainAction.indexOf('handleInteractionAction('));
assert.doesNotMatch(mainAction, /if\s*\(generateText\)/);
assert.match(shortcut, /try \{[\s\S]*?triggerEroticVideoFromUi\(prompt,[\s\S]*?catch \(videoError\)[\s\S]*?void handleInteractionAction[\s\S]*?\.catch\(/);
assert.ok(pact.indexOf('triggerEroticVideoFromUi(confirmedInstruction') < pact.indexOf('if (submittingRef.current)'), 'relationship video trigger must precede AI busy guard');
assert.match(pact, /triggerEroticVideoFromUi\(confirmedInstruction,[\s\S]*?establishEroticRelationship/);
assert.match(legacyPanel, /try \{[\s\S]*?triggerEroticVideoFromUi\(prompt,[\s\S]*?catch \(videoError\)[\s\S]*?handleInteractionAction/);
const dualCultivationSubmit = dualCultivationDialog.slice(
    dualCultivationDialog.indexOf('const handleSubmit'),
    dualCultivationDialog.indexOf('return (', dualCultivationDialog.indexOf('const handleSubmit')),
);
assert.ok(dualCultivationSubmit.indexOf('participants.some') < dualCultivationSubmit.indexOf('triggerEroticVideoFromUi'),
    'dual-cultivation video is only started after every selected female participant has a valid owned technique');
assert.ok(dualCultivationSubmit.indexOf('composeShortcutInstruction') < dualCultivationSubmit.indexOf('triggerEroticVideoFromUi'),
    'dual-cultivation video starts only after the complete confirmed instruction is composed');
assert.ok(dualCultivationSubmit.indexOf('triggerEroticVideoFromUi') < dualCultivationSubmit.indexOf('dispatchGameAction'),
    'dual-cultivation video is UI-owned and starts on explicit submit, independently of AI dispatch');
assert.match(dualCultivationSubmit, /triggerEroticVideoFromUi\(prompt, targetNames, eroticVideos\)/);

assert.doesNotMatch(action, /triggerEroticVideoFromUi|beginSceneVideoForAction|stopSceneVideoSession/);
assert.match(app, /closeVideoPlayer/);
assert.doesNotMatch(transaction, /useEroticVideoPlaybackStore|isVideoPlayerVisible|currentVideoUrl|isContinuousPlayEnabled/, 'rollback must not stop or hide local video');
assert.match(player, /onClick=\{onClose\}/);
assert.match(playback, /closeVideoPlayer: \(\) => \{[\s\S]*?set\(\{ isVideoPlayerVisible: false, currentVideoUrl: null \}\)/);

// Once accepted, the narrative is committed before the independently-running
// TTS/status projections and before a separately recoverable world advancement.
const narrativeStart = action.indexOf('export async function processPlayerAction');
const narrativeEnd = action.indexOf('export async function handleStoryCruiseAction', narrativeStart);
const narrativeTurn = action.slice(narrativeStart, narrativeEnd);
assert.ok(narrativeTurn.indexOf('await commitTurnTransaction(transactionId!)') < narrativeTurn.indexOf('schedulePostCommitEroticSpeech(narrativeOutcome)'));
assert.ok(narrativeTurn.indexOf('schedulePostCommitEroticSpeech(narrativeOutcome)') < narrativeTurn.indexOf('advanceWorldAfterCommittedNarrative('));
assert.ok(narrativeTurn.indexOf('schedulePostCommitEroticStatusRefresh(narrativeOutcome.statusRefresh)') < narrativeTurn.indexOf('advanceWorldAfterCommittedNarrative('));
assert.match(narrativeTurn, /mayRollbackTransaction && !turnCommitted/);
assert.doesNotMatch(narrativeTurn, /await\s+generateSpeech\(/);
assert.match(action, /function schedulePostCommitEroticSpeech[\s\S]*?await generateSpeech\(outcome\.storyText, speechConfig\)[\s\S]*?attachAudioToStorySegment/);
assert.match(action, /async function refreshEroticStatusForCommittedScene[\s\S]*?aiService\.updateEroticStatusCard[\s\S]*?upsertCard/);
assert.match(action, /async function projectCommittedNarrativeRelationships[\s\S]*?interactionEngine\.updateAffinitiesFromStory[\s\S]*?synchronizeChangedAffinityEdgesFromCharacters/);
assert.ok(narrativeTurn.indexOf('schedulePostCommitEroticStatusRefresh') < narrativeTurn.indexOf('projectCommittedNarrativeRelationships'));
assert.match(action, /async function runPostCommitInternalProjection[\s\S]*?beginTurnTransaction\(mode, \{[\s\S]*?allowWhileLoading: true,[\s\S]*?internalCheckpoint: true,[\s\S]*?\}\)[\s\S]*?rollbackTurnTransaction\(projectionTransactionId\)/);
assert.match(action, /async function advanceWorldAfterCommittedNarrative[\s\S]*?runPostCommitInternalProjection[\s\S]*?advanceTimeAndWorld\(hoursToAdvance\)/);
assert.match(transaction, /export async function discardCommittedTurnSnapshot[\s\S]*?snapshot\.status !== 'committed'[\s\S]*?before\[before\.length - 1\]\?\.id !== id[\s\S]*?transactionReservation = true[\s\S]*?finally \{\s*transactionReservation = false/);
assert.match(action, /while \(isTurnTransactionActive\(\) \|\| useGameStore\.getState\(\)\.isLoading\)/);
assert.match(transaction, /内部回退快照合并失败/);
assert.match(transaction, /pushInternalSnapshot/);
assert.match(transaction, /filter\(snapshot => snapshot\.internalCheckpoint && snapshot\.status === 'committed'\)/);
const historyStore = read('../stores/useTurnHistoryStore.ts');
assert.match(historyStore, /pushInternalSnapshot: \(snapshot\) => set\(state => \(\{[\s\S]*?snapshots: \[\.\.\.state\.snapshots\.filter\(item => item\.id !== snapshot\.id\), snapshot\]/);
assert.match(transaction, /committed' && !item\.internalCheckpoint/);

// Mode lock: all right-side story controls/targets are inert, while scene NPC
// selector remains outside the lock so more female targets can be added.
assert.match(game, /disabled=\{isInteracting\}/);
assert.match(game, /bg-white\/25 pointer-events-auto/);
assert.match(game, /disabled=\{isStoryCruising \|\| isInteracting\}/);
assert.match(game, /isEroticMode=\{isInteracting\}/);
assert.match(read('../components/StoryInteractionPanel.tsx'), /bg-white\/25 pointer-events-auto/);
assert.match(game, /handleInteractClick[\s\S]*?onToggleInteractionTarget\(npc\.name\)/);

const pkg = JSON.parse(read('../package.json'));
assert.match(pkg.version, /^20\.73\./, 'package version remains in the V20.72 release line');
console.log('V20.45.0 isolation contract (carried forward in V20.47.0) passed: video is UI-owned only; narrative commit, TTS, status-card refresh, world simulation and single-step undo are separated and guarded.');
