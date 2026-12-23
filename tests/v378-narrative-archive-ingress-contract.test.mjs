import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const actionHandler = fs.readFileSync(path.join(root, 'services/actionHandler.ts'), 'utf8');
const turnTransaction = fs.readFileSync(path.join(root, 'services/turnTransaction.ts'), 'utf8');
const archiveStore = fs.readFileSync(path.join(root, 'stores/useStoryArchiveStore.ts'), 'utf8');

// Every accepted narrative ingress must record the same participant evidence,
// queue the exact scene, and only then append to the bounded UI window.
const addStoryCalls = [...actionHandler.matchAll(/_addStorySegment\(segmentWithId\)/g)];
assert.equal(addStoryCalls.length, 2, 'Expected only the normal narrative and cruise ingress paths');
for (const match of addStoryCalls) {
  const before = actionHandler.slice(Math.max(0, match.index - 1200), match.index);
  assert.match(before, /const archivedParticipantIds\s*=\s*recordCommittedSceneTimeline\(/,
    'Each scene must pass the authoritative character timeline writer first');
  assert.match(before, /queuePendingSegment\(segmentWithId, archivedParticipantIds, useGameStore\.getState\(\)\.gameTimeInHours\)/,
    'Each scene must enter the same-turn append-only archive queue before the UI-window append');
}
assert.match(actionHandler, /const archivedParticipantIds = recordCommittedSceneTimeline\(\s*segmentWithId,\s*isInteraction \? 'interaction' : 'story',\s*selectedTargetNames,\s*\);\s*useStoryArchiveStore\.getState\(\)\.queuePendingSegment\(segmentWithId, archivedParticipantIds, useGameStore\.getState\(\)\.gameTimeInHours\);\s*\/\/ Commit the narrative/s,
  'Normal story/interaction scenes must be queued before GameStore truncation');
assert.match(turnTransaction, /const pendingArchiveBatch = useStoryArchiveStore\.getState\(\)\.getPendingCommitBatch\(\);/);
assert.match(turnTransaction, /pendingArchiveBatch\.segments\.length\s*\?\s*pendingArchiveBatch\.segments\s*:/,
  'Commit must prefer the explicit queue over the bounded 80-scene history diff');
assert.match(archiveStore, /queuePendingSegment:\s*\(segment, participantCharacterIds, worldTimeHours = null\)\s*=>/);
assert.match(archiveStore, /if \(JSON\.stringify\(existing\) !== JSON\.stringify\(segment\)\) throw new Error/,
  'Duplicate scene IDs with different content must fail closed');

console.log('V378 narrative archive ingress: ordinary story/interaction and cruise both queue exact scene bodies, participant IDs and enqueue-time world timestamps before the 80-scene GameStore window; turn commit prefers pending append queue.');
