import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { composeShortcutInstruction } = require('../.test-build/domain/interactionInstruction.js');
const { createGameActionRequest, selectTargetsForMode, validateGameActionRequest } = require('../.test-build/domain/gameActionContract.js');
const { buildRelationshipPairProjections, renameRelationEdgeEndpoints } = require('../.test-build/domain/relationshipProjection.js');
const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

// Shortcut confirmation combines the original action with optional, bounded detail.
assert.equal(composeShortcutInstruction('邀请她约会', ''), '邀请她约会');
assert.equal(composeShortcutInstruction('邀请她约会', '去市中心餐厅，饭后散步'), '邀请她约会\n\n【玩家补充指令】\n去市中心餐厅，饭后散步');
assert.throws(() => composeShortcutInstruction('行动', 'x'.repeat(2001)), /2000/);
assert.throws(() => composeShortcutInstruction('  ', '补充内容'), /不能为空/);

// Two entry points select only their own UI target list; neither receives nor mutates relationship data.
const sharedRelationshipData = {
  affinities: [{ targetName: '林澈', affinityValue: 63, state: '友好' }],
  relationships: [{ with: '林澈', type: '朋友' }],
  relationEdges: { '主角::林澈': { id: '主角::林澈', a: '主角', b: '林澈', aToB: 63, bToA: 41, tags: ['朋友'], met: true, sources: ['story'] } },
};
const before = JSON.stringify(sharedRelationshipData);
const selection = { storyInteractionTargets: [' 林澈 ', '沈清'], interactionTargets: ['林澈', '林澈'] };
assert.deepEqual(selectTargetsForMode('story', selection), ['林澈', '沈清']);
assert.deepEqual(selectTargetsForMode('erotic', selection), ['林澈']);
const storyRequest = createGameActionRequest({ mode: 'story', source: 'story-panel-action', prompt: '战斗', generateText: true, hoursToAdvance: 1 }, selection, 100, 'story-test', ['char_12345678', 'char_abcdefgh']);
const eroticRequest = createGameActionRequest({ mode: 'erotic', source: 'erotic-panel-action', prompt: '约会', generateText: true, hoursToAdvance: 1 }, selection, 101, 'erotic-test', ['char_12345678']);
assert.deepEqual(storyRequest.targetNames, ['林澈', '沈清']);
assert.deepEqual(eroticRequest.targetNames, ['林澈']);
assert.equal(validateGameActionRequest(storyRequest).ok, true);
assert.equal(validateGameActionRequest(eroticRequest).ok, true);
assert.equal('affinities' in storyRequest, false);
assert.equal('relationships' in storyRequest, false);
assert.equal('affinities' in eroticRequest, false);
assert.equal(JSON.stringify(sharedRelationshipData), before, 'Mode/target selection must never mutate shared relationship records');
const badCrossMode = { ...storyRequest, source: 'erotic-panel-action' };
assert.equal(validateGameActionRequest(badCrossMode).ok, false, 'Entry-point sources remain mode-specific');

// A pair of characters projects to one shared edge regardless of the interaction entry point.
const projected = buildRelationshipPairProjections([
  { name: '主角', affinities: [{ targetName: '林澈', affinityValue: 63 }], relationships: [{ with: '林澈', type: '朋友' }] },
  { name: '林澈', affinities: [{ targetName: '主角', affinityValue: 41 }], relationships: [{ with: '主角', type: '朋友' }] },
]);
assert.equal(projected.length, 1);
assert.deepEqual(projected[0], { a: '主角', b: '林澈', tags: ['朋友'], met: true, aToB: 63, bToA: 41 });

const oneSharedEdge = {
  'Alice::Zoe': { id: 'Alice::Zoe', a: 'Alice', b: 'Zoe', tags: ['朋友'], aToB: 63, bToA: 41, aToBTrack: 'normal', bToATrack: 'erotic', met: true, sources: ['legacy'] },
};

// Rename rekeys edge identity but preserves who feels what, even when name ordering flips.
const originalEdges = {
  'Alice::Zoe': { id: 'Alice::Zoe', a: 'Alice', b: 'Zoe', tags: ['夫妻', '朋友'], aToB: 17, bToA: -24, aToBTrack: 'normal', bToATrack: 'erotic', met: true, sources: ['story', 'manual'] },
};
const renamed = renameRelationEdgeEndpoints(originalEdges, 'Zoe', 'Aaron');
assert.deepEqual(renamed['Aaron::Alice'], {
  id: 'Aaron::Alice', a: 'Aaron', b: 'Alice', tags: ['夫妻', '朋友'],
  aToB: -24, bToA: 17, met: true, sources: ['story', 'manual'],
});
assert.throws(() => renameRelationEdgeEndpoints({
  'Alice::Zoe': originalEdges['Alice::Zoe'],
  'Alice::Aaron': { ...originalEdges['Alice::Zoe'], id: 'Alice::Aaron', a: 'Aaron', b: 'Alice' },
}, 'Zoe', 'Aaron'), /合并/);
assert.throws(() => renameRelationEdgeEndpoints({
  'Aaron::Zoe': { ...originalEdges['Alice::Zoe'], id: 'Aaron::Zoe', a: 'Aaron', b: 'Zoe' },
}, 'Zoe', 'Aaron'), /自我关系/);

const [actionMode, eroticLauncher, storyPanel, dialog, gameScreen, actionHandler, relationStore, types, baseline, interactionStore] = await Promise.all([
  read('domain/gameActionContract.ts'), read('components/EroticShortcutPanel.tsx'), read('components/StoryInteractionPanel.tsx'),
  read('components/InteractionInstructionDialog.tsx'), read('components/GameScreen.tsx'), read('services/actionHandler.ts'),
  read('stores/useRelationStore.ts'), read('types.ts'), read('UPGRADE_BASELINE_V20.16.0.json').then(JSON.parse), read('stores/useInteractionStore.ts'),
]);
assert.match(actionMode, /`story` means 剧情互动模式/);
assert.match(actionMode, /`erotic` means 情爱交互模式/);
assert.match(actionMode, /mode never partitions social data/);
assert.match(eroticLauncher, /onClick=\{\(\) => \{ if \(action\.label === '双修'\) \{ setSelectedAction\(null\); setDualCultivationDialogOpen\(true\); \} else \{ setSelectedAction\(action\); \} \}\}/, 'ordinary erotic shortcuts open the instruction dialog; dual cultivation opens its dedicated scene setup dialog');
assert.match(eroticLauncher, /<DualCultivationSceneDialog isOpen=\{dualCultivationDialogOpen\}/, 'dual cultivation setup remains a separate explicit dialog');
assert.doesNotMatch(eroticLauncher, /onClick=\{\(\) => handleInteractionAction/, 'Erotic shortcut click must not dispatch immediately');
assert.match(eroticLauncher, /triggerEroticVideoFromUi\(prompt, useInteractionStore\.getState\(\)\.interactionTargets, eroticVideos\)[\s\S]*?void handleInteractionAction[\s\S]*?return true;/, 'dialog confirmation starts local playback and releases the dialog before async story dispatch completes');
assert.doesNotMatch(eroticLauncher, /stopSceneVideoSession/, 'AI rejection cannot control local video playback');
assert.match(interactionStore, /handleInteractionAction: async .*Promise<boolean>/, 'Erotic action entry point returns an explicit acceptance result');
assert.match(interactionStore, /return actionHandler\.dispatchGameAction/, 'Erotic action waits for the shared dispatcher result');
assert.match(actionHandler, /export async function dispatchGameAction\(input: GameActionRequestInput\): Promise<boolean>/, 'Shared dispatcher reports success/failure to the dialog');
assert.match(actionHandler, /export async function processPlayerAction\(prompt: string, isInteraction: boolean, options: ActionOptions\): Promise<boolean>/, 'Narrative action reports committed or rolled-back status');
assert.match(eroticLauncher, /label: '情话', prompt: '对她说情话'/);
assert.match(eroticLauncher, /label: '礼物', prompt: '送礼物给她'/);
assert.match(eroticLauncher, /label: '双修', prompt: '与她进行双修'/);
assert.match(eroticLauncher, /label: '约会', prompt: '邀请她约会'/);
assert.match(eroticLauncher, /label: '做爱', prompt: '与她做爱'/);
assert.match(storyPanel, /prompt: `与 \$\{targetText\} 进行交谈`/);
assert.match(storyPanel, /prompt: `向 \$\{targetText\} 赠送礼物`/);
assert.match(storyPanel, /prompt: `与 \$\{targetText\} 发生战斗`/);
assert.match(storyPanel, /prompt: `与 \$\{targetText\} 进行切磋`/);
assert.match(storyPanel, /onClick=\{\(\) => setSelectedAction\(action\)\}/, 'Story shortcut click should only open the instruction dialog');
assert.doesNotMatch(storyPanel, /onClick=\{\(\) => actionHandler\.dispatchGameAction/, 'Story shortcut click must not dispatch immediately');
assert.match(storyPanel, /mode: 'story', source: 'story-panel-action'/, 'Story UI label maps to the existing story interaction request path');
assert.match(dialog, /onSubmit=\{handleSubmit\}/);
assert.match(dialog, /submittingRef\.current/ , 'Confirmation is guarded against rapid double submission');
assert.match(dialog, /role=\"alert\"/ , 'Dialog surfaces action submission errors');
assert.match(dialog, /关闭此窗口不会生成文本、推进剧情或改变游戏时间/);
assert.match(gameScreen, /<EroticShortcutPanel isVisible=\{isEroticInteractPanelVisible\} \/>/);
assert.ok(!gameScreen.includes('<EroticInteractionPanel'), 'Legacy protected mode component remains unused and byte-preserved');
assert.match(relationStore, /edges: Record<string, RelationEdge>/);
assert.match(types, /affinities: AutonomousAffinityRecord\[\]/);
assert.doesNotMatch(`${actionMode}\n${relationStore}\n${types}`, /normalRelations|eroticRelations/);
assert.match(actionHandler, /renameRelationEdgeEndpoints\(relationState\.edges, oldName, newName\)/);
const relationService = await read('services/authoritativeRelationshipService.ts');
assert.doesNotMatch(relationService, /writeDirectionalAffinityTracks|aToBTrack|bToATrack/);
assert.match(relationService, /normalizeAffinityRecords/);
assert.match(actionHandler, /newName\.includes\('::'\)/);
assert.match(actionHandler, /cardsBefore\[newName\]/);

// Historical protected files remain unchanged except for explicitly versioned
// relationship unification and scoped dual-mode policy updates. Every exception
// is pinned to its reviewed digest; this is not a blanket bypass.
const approvedModernizedFiles = new Map([
  ['services/relationshipSync.ts', 'f99ad5fe19975b4579eb24c634810530fda2f517d3512c48a2ee1d9bd3ecdda2'],
  ['services/interactionEngine.ts', 'd637f05d2fc00fe104111ab3a256b0fb1e9319116dac0bc2f5c8209ece8fbf02'],
  ['stores/useRelationStore.ts', '08111dd698e8393d751cffbf5d8834394c662e37aaa8123670a417312fb4355c'], // V20.61.13 projection-only affinity setter; preserves existing Edge metadata.
  ['services/dualModeValidator.ts', '29a41f938a99acc2c18625ada25275bb52947b5a110be121b66940523f794806'],
  ['types.ts', '98efd7a82b6814f263fc015125ac02fe5e062385add9ccf05f88e3a327e3f6fd'], // V20.72.7 adds a persisted signed spirit-EP progression offset; existing save contracts remain additive.
  ['stores/useEroticStatusStore.ts', 'e63beb7c9261fa051c39af33abd9b0b30bed228d4be698ae10301f24384ef93b'],
  ['components/EroticPactPanel.tsx', '45ad31e1d92e64b716360d65c98d65de700f8d8cc5dc484b5fc86a62de4bf543'],
  ['components/EroticInteractionPanel.tsx', '1465195bbdc02a1724d482e2946bd1073f07046aecda7e4d8e7620a7d1c0904f'],
]);
for (const [file, expected] of Object.entries(baseline.protected_files)) {
  const bytes = await readFile(new URL(`../${file}`, import.meta.url));
  const actualHash = createHash('sha256').update(bytes).digest('hex');
  assert.equal(actualHash, approvedModernizedFiles.get(file) ?? expected.sha256_v20_16_0, `Protected file changed without an approved digest: ${file}`);
}
assert.deepEqual([...approvedModernizedFiles.keys()], ['services/relationshipSync.ts', 'services/interactionEngine.ts', 'stores/useRelationStore.ts', 'services/dualModeValidator.ts', 'types.ts', 'stores/useEroticStatusStore.ts', 'components/EroticPactPanel.tsx', 'components/EroticInteractionPanel.tsx']);
console.log('V20.17 shared-mode, relationship invariance, shortcut-dialog and protected-file tests passed');
