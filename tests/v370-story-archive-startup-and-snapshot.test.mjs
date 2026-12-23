import assert from 'node:assert/strict';
import fs from 'node:fs';
const app = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
const tx = fs.readFileSync(new URL('../services/turnTransaction.ts', import.meta.url), 'utf8');
const contract = fs.readFileSync(new URL('../services/turnSnapshotContract.ts', import.meta.url), 'utf8');
const save = fs.readFileSync(new URL('../services/generatedWorldSaveService.ts', import.meta.url), 'utf8');
const setup = fs.readFileSync(new URL('../components/SetupScreen.tsx', import.meta.url), 'utf8');
const settings = fs.readFileSync(new URL('../components/SettingsModal.tsx', import.meta.url), 'utf8');

assert.match(app, /waitForHydration\(useStoryArchiveStore\)/, 'archive cache must hydrate with all participating stores');
assert.match(app, /await hydrateStoryArchiveStore\(\)[\s\S]*?await hydrateDomainEventJournal\(\)[\s\S]*?await recoverInterruptedTurnTransaction\(\)/,
  'archive integrity must be checked before journal recovery and interrupted turn recovery');
assert.match(app, /_loadGame\(\)[\s\S]*?if \(useStoryArchiveStore\.getState\(\)\.cursor === 0 && useGameStore\.getState\(\)\.storyHistory\.length\)[\s\S]*?appendSegments/,
  'legacy archive seed must occur only after recovery and must never infer reset from SETUP or empty UI history');
assert.match(tx, /storyArchiveGenerationId:\s*archive\.generationId/);
assert.match(tx, /storyArchiveCursor:\s*archive\.cursor/);
assert.match(tx, /assertStoryArchiveCursor\(snapshot\.storyArchiveGenerationId, snapshot\.storyArchiveCursor\)/,
  'rollback target must be validated before any live Store mutation');
assert.match(tx, /restoreCursor\(snapshot\.storyArchiveGenerationId, snapshot\.storyArchiveCursor\)/,
  'rollback must fork the exact immutable generation+cursor rather than truncate/delete historical pages');
assert.match(tx, /getPendingCommitBatch\(\)[\s\S]*?appendSegments\(newlyCommittedSegments/,
  'commit must archive the explicit scene queue, not diff the bounded 80-row UI window');
assert.match(contract, /storyArchiveGenerationId\?: string/);
assert.match(contract, /storyArchiveCursor\?: number/);
assert.match(save, /prepareImmutableStoryArchiveSnapshot\(\)/,
  'world slots must store immutable archive generation references');
assert.match(save, /idbWriteManyAtomic\(\{ \.\.\.archiveSnapshot\.storageWrites/,
  'archive snapshot generation metadata and world slot catalog must commit atomically');
const saveContract = fs.readFileSync(new URL('../domain/saveBundleContract.ts', import.meta.url), 'utf8');
assert.match(saveContract, /'visualNovelStoryArchive_v1'/, 'world slot contract must include archive manifest pointer');
assert.match(save, /commitStoryArchiveActivation\(activation,[\s\S]*?writes\)/,
  'world load must publish the staged archive pointer with the complete save image through one CAS');
const archiveRepository = fs.readFileSync(new URL('../services/storyArchiveRepository.ts', import.meta.url), 'utf8');
assert.match(archiveRepository, /idbCompareAndWriteManyAtomic\(\{[\s\S]*?STORY_ARCHIVE_MANIFEST_KEY[\s\S]*?\}, writes\)/,
  'archive activation must use one IndexedDB CAS transaction for the world stores and active manifest pointer');
assert.match(setup, /<GeneratedWorldSlotsPanel compact \/>/, 'generated worlds must be loadable from setup flow');
assert.match(settings, /<GeneratedWorldSlotsPanel allowSave \/>/, 'world snapshot controls must exist in settings');
console.log('V370 story archive generation lifecycle: startup ordering/legacy seed, immutable generation+cursor rollback, explicit pending commit, world-slot snapshot and CAS-based atomic load source guards passed.');
