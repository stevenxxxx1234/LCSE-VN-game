import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const game = read('components/GameScreen.tsx');
const app = read('App.tsx');
const shortcut = read('components/EroticShortcutPanel.tsx');
const playback = read('stores/useEroticVideoPlaybackStore.ts');
const setup = read('components/SetupScreen.tsx');
const action = read('services/actionHandler.ts');
const templateApplier = read('services/templateApplier.ts');
const pkg = JSON.parse(read('package.json'));

// (1) Correct panel: only the upper/middle-left target panel tracks the story
// column edge; the bottom shortcut retains its V20.47 layout.
const panelStart = game.indexOf('const InteractionTargetPanel');
assert.ok(panelStart >= 0);
const panelEnd = game.indexOf('\nconst ', panelStart + 20);
const targetPanel = game.slice(panelStart, panelEnd > panelStart ? panelEnd : panelStart + 12000);
assert.match(targetPanel, /fixed top-\[40%\].*left-2/);
assert.match(targetPanel, /width: 'max\(8px, calc\(\(100vw - 64rem\) \/ 2 - 8px\)\)'/);
assert.doesNotMatch(targetPanel, /\bw-48\b/);
assert.match(app, /<main className="[^"]*p-4/);
assert.match(app, /<div className="w-full max-w-5xl mx-auto">/);
assert.match(shortcut, /fixed bottom-16 left-4[^\"]*w-auto/);
assert.doesNotMatch(shortcut, /style=\{\{\s*width|\bmax-w-5xl\b/);

// Assert the CSS geometry against the responsive max-w-5xl container at common
// desktop widths: x=8 + panel width equals the main content's left border.
for (const viewport of [1056, 1280, 1366, 1440, 1600, 1920, 2560]) {
  const mainLeft = Math.max(16, (viewport - 1024) / 2);
  const panelWidth = Math.max(8, (viewport - 1024) / 2 - 8);
  assert.equal(8 + panelWidth, mainLeft, `target panel must touch content edge at ${viewport}px`);
}

// (2) Switch is distinct from Continue/End, remains visible after End or natural
// completion whenever the local session still exists, and has no action/AI path.
const switchStart = shortcut.indexOf('title="仅切换本地视频，不推进剧情"');
assert.ok(switchStart > 0, 'a separate Switch control must exist');
const switchButtonStart = shortcut.lastIndexOf('<button', switchStart);
const switchButtonEnd = shortcut.indexOf('</button>', switchStart) + '</button>'.length;
const switchButton = shortcut.slice(switchButtonStart, switchButtonEnd);
assert.match(switchButton, /onClick=\{\(\) => \{ playNextVideo\(\); \}\}/);
assert.doesNotMatch(switchButton, /handleInteractionAction|triggerEroticVideoFromUi|dispatchGameAction|actionHandler/);
assert.match(switchButton, /切换/);
assert.match(shortcut, /isVisionSyncEnabled && !!playbackContext && uploadedVideos\.length > 0/);
assert.doesNotMatch(shortcut.slice(0, switchButtonStart), /isContinuousPlayEnabled\s*\?/ ,
  'Switch must not be nested behind a continuous-play visibility branch');
assert.match(shortcut, /\{isContinuousPlayEnabled \? '结束' : '情爱继续'\}/);

// The video state machine must be independent of gameplay/AI stores and retain
// the local library/context/rotation after natural end or explicit End.
assert.match(playback, /playNextVideo: \(\) => boolean/);
assert.match(playback, /handleVideoEnded: \(\) => \{[\s\S]*?if \(get\(\)\.isContinuousPlayEnabled && get\(\)\.playNextVideo\(\)\) return;[\s\S]*?get\(\)\.closeVideoPlayer\(\);/);
assert.match(playback, /if \(!enabled\) get\(\)\.closeVideoPlayer\(\);/);
assert.doesNotMatch(playback, /if \(!enabled\) get\(\)\.resetPlayback\(\)/);
assert.match(playback, /closeVideoPlayer: \(\) => \{[\s\S]*?set\(\{ isVideoPlayerVisible: false, currentVideoUrl: null \}\)/);
assert.match(playback, /resetPlayback: \(\) => \{[\s\S]*?uploadedVideos: \[\],[\s\S]*?playbackContext: ''/);
assert.doesNotMatch(playback, /useGameStore|useInteractionStore|actionHandler|aiService|generateSpeech|useEroticStatusStore/);

// Execute the playback state machine against a deterministic local matcher and
// a minimal Zustand-compatible harness. This checks the actual reducer/actions,
// not merely source-string presence.
const require = createRequire(import.meta.url);
const policyModule = require('../.test-build/domain/worldContentPolicy.js');
const genderModule = require('../.test-build/services/genderUtils.js');
const ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js');
let js = ts.transpileModule(playback, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
const mockIds = [];
const mockUrl = {
  createObjectURL(file) { const value = `blob:test-${file.name}-${mockIds.length}`; mockIds.push(value); return value; },
  revokeObjectURL(value) { mockIds.push(`revoked:${value}`); },
};
const selectedMatcher = (videos, _context, _unused, playCount, playedIds) => {
  if (!videos.length) return null;
  const next = videos.find(v => !playedIds.includes(v.id));
  return next || videos[playCount % videos.length];
};
const zustand = {
  create(initializer) {
    let state;
    const get = () => state;
    const set = update => { state = { ...state, ...(typeof update === 'function' ? update(state) : update) }; };
    const hook = selector => selector ? selector(state) : state;
    hook.getState = get;
    hook.setState = set;
    state = initializer(set, get, {});
    return hook;
  },
};
js = js.replace('const zustand_1 = require("zustand");', 'const zustand_1 = __zustand;');
js = js.replace('const sceneVideoMatcher_1 = require("../domain/sceneVideoMatcher");', 'const sceneVideoMatcher_1 = { selectVideoForSceneAttempt: __matcher };');
const exports = {};
runInNewContext(js, { exports, require: name => {
  if (name === 'zustand') return zustand;
  if (name === '../domain/sceneVideoMatcher') return { selectVideoForSceneAttempt: selectedMatcher };
  throw new Error(`Unexpected module: ${name}`);
}, URL: mockUrl, console, __zustand: zustand, __matcher: selectedMatcher });
const videoStore = exports.useEroticVideoPlaybackStore;
const clips = [{ id: 1, file: { name: 'one.mp4' } }, { id: 2, file: { name: 'two.mp4' } }, { id: 3, file: { name: 'three.mp4' } }];
videoStore.getState().triggerEroticVideoFromUi('情话', ['角色甲'], clips);
let state = videoStore.getState();
assert.equal(state.isVideoPlayerVisible, true);
assert.equal(state.uploadedVideos.length, 3);
assert.equal(state.playbackContext, '角色甲\n情话');
assert.equal(state.playCount, 1);
state.handleVideoEnded();
state = videoStore.getState();
assert.equal(state.isVideoPlayerVisible, false, 'natural end closes only the player when continuous mode is off');
assert.equal(state.uploadedVideos.length, 3, 'natural end must retain the library');
assert.equal(state.playbackContext, '角色甲\n情话', 'natural end must retain matching context');
assert.equal(state.playCount, 1, 'natural end must retain rotation count');
assert.deepEqual(Array.from(state.playedVideoIds), [1]);
assert.equal(state.playNextVideo(), true, 'Switch can open another clip after natural end');
assert.equal(videoStore.getState().isVideoPlayerVisible, true);
videoStore.getState().toggleContinuousPlay(); // start continuous mode; current player stays open
videoStore.getState().toggleContinuousPlay(); // End: close only, preserve session
state = videoStore.getState();
assert.equal(state.isContinuousPlayEnabled, false);
assert.equal(state.isVideoPlayerVisible, false);
assert.equal(state.uploadedVideos.length, 3);
assert.equal(state.playbackContext, '角色甲\n情话');
assert.equal(state.playNextVideo(), true, 'Switch can still open another clip after End');
state = videoStore.getState();
// A different explicit UI confirmation starts a fresh matcher context/history;
// old playCount must not disable filename matching for the next scene.
state.triggerEroticVideoFromUi('新的交互指令', ['角色乙'], clips);
state = videoStore.getState();
assert.equal(state.playCount, 1, 'new UI round begins a new local rotation session');
assert.equal(state.playbackContext, '角色乙\n新的交互指令');
assert.equal(state.playedVideoIds.length, 1);
state.toggleContinuousPlay(); // enable while playing
state.handleVideoEnded(); // natural end auto-advances only while enabled
assert.equal(videoStore.getState().isVideoPlayerVisible, true);
assert.equal(videoStore.getState().isContinuousPlayEnabled, true);
videoStore.getState().toggleVisionSync();
state = videoStore.getState();
assert.equal(state.isVisionSyncEnabled, false);
assert.equal(state.uploadedVideos.length, 0, 'explicitly disabling local visual sync still clears session');
assert.equal(state.playbackContext, '');

// (3) Named template library can be managed at the spark phase and the full
// editor; legacy single-slot saves migrate; loaded templates skip spark AI.
assert.match(setup, /INITIAL_WORLD_TEMPLATE_LIBRARY_KEY/);
assert.match(setup, /const TEMPLATE_LIBRARY_KEY = INITIAL_WORLD_TEMPLATE_LIBRARY_KEY/);
assert.match(setup, /legacy-current-template/);
assert.match(setup, /管理\/载入已存世界/);
assert.match(setup, /另存为模板/);
assert.match(setup, /管理已存世界/);
assert.match(setup, /savedTemplates\.map\(record/);
assert.match(setup, /onClick=\{\(\) => void loadSavedTemplate\(record\)\}/);
assert.match(setup, /onClick=\{\(\) => void deleteSavedTemplate\(record\)\}/);
const loadSavedStart = setup.indexOf('const loadSavedTemplate = async');
const loadSavedEnd = setup.indexOf('const deleteSavedTemplate', loadSavedStart);
const loadSaved = setup.slice(loadSavedStart, loadSavedEnd);
assert.match(loadSaved, /setTemplate\(restored\)/);
assert.match(loadSaved, /setStep\('template'\)/);
assert.doesNotMatch(loadSaved, /generateInitialWorldTemplate|handleAiFillTemplate|aiService/);
assert.match(setup, /const hasAuthoritativeSnapshot = raw !== null/);
assert.match(setup, /if \(!hasAuthoritativeSnapshot\) \{/,
  'old sessionStorage draft can only be used when no IndexedDB snapshot exists');
assert.match(setup, /writeSessionDraft\(template\)/);
assert.match(setup, /templateLibraryRecordId/);
assert.match(setup, /stableTemplateSnapshot/);
assert.match(setup, /sameRecentSnapshot/);
assert.match(setup, /if \(sameLatestRecord \|\| sameRecentSnapshot\)/, 'deleting a named record must also clear an identical recent single-slot copy');
assert.match(setup, /当前正在编辑的模板/);
assert.match(setup, /删除失败/);
// Loading an invalid old draft is non-destructive; strict policy remains at the
// final confirmation boundary before AI and any initialization transaction.
assert.doesNotMatch(loadSaved, /assertGeneratedWorldPayload|sanitizeAndCalculateStats/);
assert.match(action, /if \(template\) assertGeneratedWorldPayload\(template, '玩家确认的初始世界模板'\)/);
const startGame = action.slice(action.indexOf('export async function startGame'), action.indexOf('export async function restartGame'));
assert.ok(startGame.indexOf('assertGeneratedWorldPayload(template') < startGame.indexOf('await clearTurnHistory()'));
assert.ok(startGame.indexOf('assertGeneratedWorldPayload(template') < startGame.indexOf('aiService.generateInitialGameData'));
assert.ok(startGame.indexOf('assertGeneratedWorldPayload(template') < startGame.indexOf('executeAuthoritativeMutation'));
assert.match(templateApplier, /sanitizeAndCalculateStats\(heroPartial, \{\}\)/);
assert.match(templateApplier, /sanitizeAndCalculateStats\(partial, \{\}\)/);

// A confirmed root cause for the old “角色权威数据.description” late failure:
// the setup policy had a shorter female-label list than canonicalizeGender().
// Labels such as 姑姑/小姐 therefore passed template preflight as non-female,
// then became 女性 during authoritative character writes and failed there.
// Both stages now share one classifier and reject the same description early.
for (const gender of ['姑姑', '小姐', 'female', 'woman', '姑妈', '女']) {
  assert.equal(genderModule.canonicalizeGender(gender), '女性', `canonical gender for ${gender}`);
  const draft = { gender, description: '她的容貌如画。' };
  assert.throws(
    () => policyModule.assertGeneratedWorldPayload(draft, '玩家确认的初始世界模板'),
    error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION' && /description/.test(error.fieldPath),
    `template preflight must apply female-description rules for ${gender}`,
  );
  assert.throws(
    () => policyModule.assertGeneratedWorldPayload({ ...draft, gender: genderModule.canonicalizeGender(gender) }, '角色权威数据'),
    error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION' && /description/.test(error.fieldPath),
    `authoritative record validation must agree for ${gender}`,
  );
}
assert.doesNotThrow(() => policyModule.assertGeneratedWorldPayload({ gender: '男', description: '她的容貌如画。' }, '男性角色测试'));

assert.match(pkg.version, /^20\.\d+\.\d+$/, 'project package must retain a valid semver version');
console.log('V20.49 regression passed: correct middle-left panel geometry, persistent local-only Switch, independent playback state machine, saved-template management and strict pre-AI world preflight.');
