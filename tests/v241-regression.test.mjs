import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';

const root = process.cwd();
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const sha = relative => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, relative))).digest('hex');
const require = createRequire(import.meta.url);
const payloadModule = require(path.join(root, '.test-build/domain/initialGamePayload.js'));

// Initial generation must use the protagonist returned in this same AI payload;
// there is no pre-existing protagonist argument at the beginning of a new game.
const generatedCharacter = {
  name: '新主角', gender: '男', combatStats: { cultivationLevel: { name: '凡人', tier: 0, subTier: 0 } },
  preventDeath: true, protagonistExclusive: false, lifeSupportHistory: [], lifespanBonusDays: 0,
  // Provider-supplied follow state is untrusted and must never initialize as followed.
  isFollowed: true,
};
const initial = payloadModule.createInitialGamePayload({
  storySegment: { story: '开局场景', choices: [] },
  protagonist: generatedCharacter,
});
assert.equal(initial.protagonist.name, '新主角');
assert.equal(initial.protagonist.preventDeath, true);
assert.equal(Object.hasOwn(initial.protagonist, 'isFollowed'), true);
assert.equal(initial.protagonist.isFollowed, false);
assert.equal(initial.storySegment.story, '开局场景');
const grounded = payloadModule.createInitialGamePayload({
  storySegment: { story: '开局场景' }, protagonist: generatedCharacter,
}, [{ title: 'grounding' }]);
assert.equal(grounded.storySegment.groundingChunks[0].title, 'grounding');
assert.throws(() => payloadModule.createInitialGamePayload({ storySegment: { story: '缺主角' } }), /缺少 storySegment 或 protagonist/);
assert.throws(() => payloadModule.createInitialGamePayload({ protagonist: generatedCharacter }), /缺少 storySegment 或 protagonist/);

// Both providers use the shared initial-payload adapter. No initial method may
// dereference an out-of-scope `protagonist` variable (the V20.34 regression).
for (const file of ['services/openAICompatibleProvider.ts', 'services/geminiProvider.ts']) {
  const source = read(file);
  const start = source.indexOf('public async generateInitialGameData');
  const end = source.indexOf('public async generateNextGameData', start);
  assert.ok(start >= 0 && end > start, `${file}: initial method boundaries found`);
  const method = source.slice(start, end);
  assert.match(method, /createInitialGamePayload[\\s\\S]{0,160}\\bgameData\\b/, `${file}: shared adapter receives this call's generated payload`);
  assert.doesNotMatch(method, /\bprotagonist\.(?:preventDeath|protagonistExclusive|lifeSupportHistory|lifespanBonusDays)\b/);
  const continuationStart = source.indexOf('public async generateNextGameData');
  const cruiseStart = source.indexOf('public async generateStoryCruiseGameData', continuationStart);
  const continuation = source.slice(continuationStart, cruiseStart);
  // V20.72.5 continuation providers defer narrative policy repair to the action layer; pin the exact audited continuation behavior.
  const expectedContinuationHash = file.includes('openAI')
    ? '1fcbb9bfd5f0ba4d9d2d9670cdeeb668e9a64641553a73b40b30efe3969f3f09'
    : '1ddafe1d115697209df62cfd4c7559b08dfe48ecf83048c09fe7f1acfc4f6154';
  assert.equal(crypto.createHash('sha256').update(continuation).digest('hex'), expectedContinuationHash,
    `${file}: existing continuation-mode protagonist protection remains byte-identical`);
}

// Female status-card AI is a post-commit projection, not part of the narrative
// transaction. A slow or failed status-card call must not roll back a scene/audio.
const action = read('services/actionHandler.ts');
assert.doesNotMatch(action, /await\s+_refreshEroticStatusFromStory\s*\(/);
assert.match(action, /statusRefresh = \{ segmentId: segmentWithId\.id, storyText: segmentWithId\.story \|\| '', targets: femaleTargets \}/);
assert.match(action, /return \{ segmentId: segmentWithId\.id, storyText: segmentWithId\.story \|\| '', speechEligible: isInteraction, statusRefresh \}/);
const playerStart = action.indexOf('export async function processPlayerAction');
const cruiseStart = action.indexOf('export async function handleStoryCruiseAction', playerStart);
const playerBody = action.slice(playerStart, cruiseStart);
assert.ok(playerBody.indexOf('await commitTurnTransaction(transactionId!)') < playerBody.indexOf('turnCommitted = true'));
assert.match(playerBody, /schedulePostCommitEroticStatusRefresh\(narrativeOutcome\.statusRefresh\)/);
assert.match(action, /async function waitForGameTurnIdle\(\): Promise<void>\s*\{\s*while \(isTurnTransactionActive\(\) \|\| useGameStore\.getState\(\)\.isLoading\)/);
assert.match(action, /if \(!isLatestEroticScene\(segmentId\)\) return;/);
assert.match(action, /useEroticStatusStore\.getState\(\)\.upsertCard\(card as any\);/);
const refreshStart = action.indexOf('async function refreshEroticStatusForCommittedScene');
const refreshEnd = action.indexOf('function schedulePostCommitEroticStatusRefresh', refreshStart);
const refreshBody = action.slice(refreshStart, refreshEnd);
assert.doesNotMatch(refreshBody, /writeEroticStatusCardAuthoritatively/);
assert.match(refreshBody, /updatedAtSegmentId = segmentId/);

// TTS is now a post-commit presentation projection, so it cannot roll back the scene.
const narrativeStart = action.indexOf('async function processNarrativeAction');
const narrativeEnd = action.indexOf('async function processSimulationAction', narrativeStart);
const narrativeBody = action.slice(narrativeStart, narrativeEnd);
assert.doesNotMatch(narrativeBody, /generateSpeech\(/);
assert.ok(playerBody.indexOf('await commitTurnTransaction(transactionId!)') < playerBody.indexOf('schedulePostCommitEroticSpeech(narrativeOutcome)'));
assert.ok(playerBody.indexOf('schedulePostCommitEroticStatusRefresh(narrativeOutcome.statusRefresh)') < playerBody.indexOf('advanceWorldAfterCommittedNarrative('));
assert.match(playerBody, /mayRollbackTransaction && !turnCommitted/);
assert.doesNotMatch(playerBody, /await\s+generateSpeech\(/);
assert.doesNotMatch(playerBody, /attachAudioToStorySegment\(/);
assert.match(action, /function schedulePostCommitEroticSpeech\(outcome: NarrativeActionOutcome\)[\s\S]*?await generateSpeech\(outcome.storyText, speechConfig\)[\s\S]*?waitForGameTurnIdle\(\)[\s\S]*?attachAudioToStorySegment/);
assert.match(action, /async function runPostCommitInternalProjection[\s\S]*?beginTurnTransaction\(mode, \{[\s\S]*?internalCheckpoint: true[\s\S]*?\}\)[\s\S]*?rollbackTurnTransaction\(projectionTransactionId\)/);
assert.match(action, /async function advanceWorldAfterCommittedNarrative[\s\S]*?runPostCommitInternalProjection[\s\S]*?advanceTimeAndWorld\(hoursToAdvance\)/);
assert.match(action, /async function projectCommittedNarrativeRelationships[\s\S]*?interactionEngine\.updateAffinitiesFromStory[\s\S]*?synchronizeChangedAffinityEdgesFromCharacters/);
assert.doesNotMatch(narrativeBody, /interactionEngine\.updateAffinitiesFromStory|synchronizeChangedAffinityEdgesFromCharacters|synchronizeRelationEdgesFromCharacters/,
  'social projections must not remain in the scene transaction that commits text');

// Hard-locked story/erotic mode prompt rules remain byte-identical. The global world
// content policy is intentionally revised in V20.47 for contextual female-comparison checks.
const protectedHashes = {
  'services/dualModeValidator.ts': '29a41f938a99acc2c18625ada25275bb52947b5a110be121b66940523f794806',
  'prompts/storyInteractionRules.ts': '6029c05e32e0be9db476cd29597fa3a28a7d749b7fc9e150facc13359da78783',
  'prompts/eroticInteractionRules.ts': '9e7da4b2e8ce963130c06d709a5e2901cf1766366cf56886c40725cb41145680',
  'components/StoryInteractionPanel.tsx': '16cd1c02b797ed09d89d44fd7b8db465dac3536093dfdd8ae2f534a5af959ce6',
  'domain/sceneVideoMatcher.ts': 'e17808faf6847da6ad20daf01c84fc938777984e38fa5a55a76910527a05a5ef',
};
for (const [file, expected] of Object.entries(protectedHashes)) {
  assert.equal(sha(file), expected, `${file} must match its audited protected baseline (including the narrowly approved fixed-position repair)`);
}

console.log('V20.45.0 initial-world, parallel speech/status projections, durable narrative commit, and protected two-mode rules passed.');
