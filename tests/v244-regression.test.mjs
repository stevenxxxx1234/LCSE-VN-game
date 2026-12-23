import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const commands = require('../.test-build/domain/gameCommand.js');
const metadata = require('../.test-build/domain/worldAdvanceCommandParameters.js');

// Reproduce the V20.43 world-time command payload that used to contain two
// explicit undefined properties and reject an otherwise valid erotic turn.
const ordinaryAdvance = metadata.buildWorldAdvanceCharacterCommandParameters({
  elapsedHours: 24, billableHours: 24, fields: ['ageInDays', 'age'], salaryPayments: 0,
});
assert.deepEqual(ordinaryAdvance, {
  elapsedHours: 24, billableHours: 24, fields: ['ageInDays', 'age'], salaryPayments: 0,
});
const validCommand = commands.createGameCommand({
  commandType: 'character.update', actorId: 'hero_1', targetId: 'npc_1',
  expectedWorldVersion: 4, expectedEntityVersion: 2,
  origin: 'world:time-advance', parameters: ordinaryAdvance,
});
assert.equal(commands.validateGameCommand(validCommand).ok, true,
  'ordinary time advancement must not serialize absent lifecycle/inheritance values as undefined');
const deathAdvance = metadata.buildWorldAdvanceCharacterCommandParameters({
  elapsedHours: 24, billableHours: 24, fields: ['lifeStatus'], salaryPayments: 0,
  lifecycleEvent: 'character.death', inheritanceEventId: 'estate_1',
});
assert.equal(deathAdvance.lifecycleEvent, 'character.death');
assert.equal(deathAdvance.inheritanceEventId, 'estate_1');
assert.equal(commands.validateGameCommand({ ...validCommand, parameters: deathAdvance }).ok, true);

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const interaction = read('stores/useInteractionStore.ts');
const playback = read('stores/useEroticVideoPlaybackStore.ts');
const game = read('components/GameScreen.tsx');
const action = read('services/actionHandler.ts');

assert.match(playback, /triggerEroticVideoFromUi: \(instruction, selectedTargets, videos\) => \{/);
assert.doesNotMatch(interaction, /triggerEroticVideoFromUi|isVideoPlayerVisible|currentVideoUrl/);
assert.doesNotMatch(playback, /bindSceneVideoToSegment|syncVideoForScene|beginSceneVideoForAction|lockedSceneVideoKey|sceneVideoSegmentId/);
assert.doesNotMatch(game, /bindSceneVideoToSegment|syncVideoForScene|createSceneVideoLockKey/);
assert.match(game, /triggerEroticVideoFromUi\([\s\S]*?prompt, targets, useInteractionStore\.getState\(\)\.eroticVideos/);
assert.doesNotMatch(action, /triggerEroticVideoFromUi|beginSceneVideoForAction|stopSceneVideoSession/);
assert.match(action, /discardCommittedTurnSnapshot\(projectionTransactionId\)/,
  'each hidden post-commit projection is folded into the same user-visible undo record');
assert.match(action, /await commitTurnTransaction\(transactionId!\)[\s\S]*?turnCommitted = true[\s\S\S]*?schedulePostCommitEroticSpeech/);

console.log('V20.45 regression passed: JSON-safe world command, UI-only one-shot video, no segment replay path, and a single undo record per narrative action.');
