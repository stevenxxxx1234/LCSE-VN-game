import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const projectRoot = path.resolve(new URL('..', import.meta.url).pathname);
let ts;
try { ts = require('typescript'); }
catch { ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js'); }
const originalLoad = Module._load;
const stores = new Map();
const idbStorage = {
  async getItem(key) { return stores.has(key) ? stores.get(key) : null; },
};
async function applyWrites(entries) {
  for (const [key, value] of Object.entries(entries)) {
    if (value === null) stores.delete(key);
    else stores.set(key, value);
  }
}
const persistentStub = {
  idbStorage,
  async idbWriteManyAtomic(entries) { await applyWrites(entries); },
  async idbCompareAndWriteManyAtomic(expected, entries) {
    for (const [key, value] of Object.entries(expected)) {
      const actual = stores.has(key) ? stores.get(key) : null;
      if (actual !== value) throw new Error(`CAS conflict for ${key}`);
    }
    await applyWrites(entries);
  },
  async idbListKeysWithPrefix(prefix, limit = 100_000, direction = 'next') {
    const rows = [...stores.keys()].filter(key => key.startsWith(prefix)).sort();
    if (direction === 'prev') rows.reverse();
    return rows.slice(0, limit);
  },
  async idbGetMany(keys) {
    return Object.fromEntries(keys.map(key => [key, stores.has(key) ? stores.get(key) : null]));
  },
  async idbListKeysInRange(lower, upper, limit = 5000, direction = 'next', afterKey) {
    const keys = [...stores.keys()].filter(key => key >= lower && key <= upper
      && (afterKey === undefined || (direction === 'next' ? key > afterKey : key < afterKey))).sort();
    if (direction === 'prev') keys.reverse();
    return keys.slice(0, limit);
  },
};

require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
      importsNotUsedAsValues: ts.ImportsNotUsedAsValues.Remove,
    },
    fileName: filename,
  }).outputText;
  module._compile(compiled, filename);
};
Module._load = function(request, parent, isMain) {
  if (request === './persistentStorage' && parent?.filename?.endsWith('/services/storyArchiveRepository.ts')) return persistentStub;
  return originalLoad.call(this, request, parent, isMain);
};

const repo = require(path.join(projectRoot, 'services/storyArchiveRepository.ts'));

function scene(id, story, choices = []) {
  return { id, story, choices, charactersInScene: [{ name: 'Lin' }] };
}

async function main() {
  // Initial hydration creates an empty root; runtime cache contains no transcript corpus.
  const initial = await repo.hydrateStoryArchiveRepository();
  assert.equal(initial.manifest.cursor, 0);
  assert.deepEqual(initial.recentSegments, []);

  const firstBatch = [scene('scene-001', 'first full scene'), scene('scene-002', 'second full scene'), scene('scene-003', 'third full scene')];
  const committed = await repo.appendStoryArchiveSegments(firstBatch, {
    participantCharacterIdsBySegmentId: {
      'scene-001': ['char-lin'], 'scene-002': ['char-lin'], 'scene-003': ['char-zhou'],
    },
    worldTimeHours: 10,
    turnId: 'turn-1',
    worldVersion: 1,
    mode: 'story',
    sourceTransactionId: 'tx-1',
  });
  assert.equal(committed.cursor, 3);
  assert.equal(committed.pageCount, 1);
  const originalPageKey = `${repo.STORY_ARCHIVE_PAGE_PREFIX}${committed.activeGenerationId}:000000000000`;
  const originalPageRaw = stores.get(originalPageKey);
  assert.ok(originalPageRaw);

  // Same ID + same content is idempotent. Same ID + different facts must fail closed.
  const same = await repo.appendStoryArchiveSegments([scene('scene-002', 'second full scene')]);
  assert.equal(same.cursor, 3);
  await assert.rejects(
    repo.appendStoryArchiveSegments([scene('scene-002', 'different fact under existing ID')]),
    /场景 ID 冲突/,
  );
  assert.equal(stores.get(originalPageKey), originalPageRaw, 'a conflicting duplicate must not rewrite immutable page bytes');

  // Page reads are bounded; evidence lookup uses participant and world-time indexes.
  const page = await repo.getStoryArchivePageEntries(committed.activeGenerationId, 1, 2);
  assert.deepEqual(page.map(row => row.segment.id), ['scene-002', 'scene-003']);
  assert.equal(page[0].metadata.turnId, 'turn-1');
  const byCharacter = await repo.getStoryArchiveEntriesByCharacter(committed.activeGenerationId, 'char-lin', 20);
  assert.deepEqual(byCharacter.map(row => row.segment.id), ['scene-001', 'scene-002']);
  const byTime = await repo.getStoryArchiveEntriesByWorldTime(committed.activeGenerationId, 9, 11, 20);
  assert.equal(byTime.length, 3);

  // A saved-world slot stores an immutable point-in-time reference, not a copy of all pages.
  const preparedSlot = await repo.prepareImmutableStoryArchiveSnapshot();
  assert.equal(preparedSlot.reference.mode, 'local-reference');
  assert.equal(preparedSlot.reference.cursor, 3);
  assert.equal(preparedSlot.reference.pageCount, 0);
  await applyWrites(preparedSlot.storageWrites);
  await repo.assertLocalStoryArchiveReference(preparedSlot.reference);

  // Appending later scenes must not change the saved-world reference or its visible history.
  const afterSlot = await repo.appendStoryArchiveSegments([scene('scene-004', 'fourth full scene')], {
    participantCharacterIds: ['char-lin'], worldTimeHours: 12, turnId: 'turn-2', worldVersion: 2, mode: 'story',
  });
  assert.equal(afterSlot.cursor, 4);
  await repo.assertLocalStoryArchiveReference(preparedSlot.reference);
  const slotScene = await repo.getStoryArchiveSceneById(preparedSlot.reference.generationId, 'scene-004');
  assert.equal(slotScene, null, 'later append must not leak into the frozen slot reference');
  assert.deepEqual((await repo.getStoryArchivePage(preparedSlot.reference.generationId, 0, 20)).map(x => x.id), ['scene-001', 'scene-002', 'scene-003']);
  assert.deepEqual(
    (await repo.getStoryArchiveEntriesByCharacter(preparedSlot.reference.generationId, 'char-lin', 2)).map(row => row.segment.id),
    ['scene-001', 'scene-002'],
    'post-snapshot parent indexes must not hide the latest evidence visible to this immutable slot',
  );
  assert.equal(stores.get(originalPageKey), originalPageRaw, 'append must not rewrite the old immutable page');

  // More than one page of post-snapshot, backdated entries must not consume the
  // bounded time-index query and hide the snapshot's actually visible scenes.
  const hiddenAfterSnapshot = Array.from({ length: 1_050 }, (_, index) => scene(`hidden-future-${index}`, `future parent scene ${index}`));
  await repo.appendStoryArchiveSegments(hiddenAfterSnapshot, {
    participantCharacterIds: ['char-lin'], worldTimeHours: 5, turnId: 'turn-future', worldVersion: 3, mode: 'story',
  });
  const frozenTimeEvidence = await repo.getStoryArchiveEntriesByWorldTime(preparedSlot.reference.generationId, 0, 11, 3);
  assert.deepEqual(frozenTimeEvidence.map(row => row.segment.id), ['scene-001', 'scene-002', 'scene-003'],
    'time index pagination must continue past post-snapshot hidden rows');

  // Loading a slot creates a new active branch, preserving parent pages and the old slot.
  const activated = await repo.prepareStoryArchiveReferenceActivation(preparedSlot.reference);
  assert.ok(activated);
  await applyWrites(activated.storageWrites);
  const activeAfterLoad = await repo.getActiveStoryArchiveManifest();
  assert.equal(activeAfterLoad.cursor, 3);
  assert.deepEqual((await repo.getStoryArchivePage(activeAfterLoad.activeGenerationId, 0, 20)).map(x => x.id), ['scene-001', 'scene-002', 'scene-003']);
  await repo.appendStoryArchiveSegments([scene('scene-005', 'branch-only scene')], { participantCharacterIds: ['char-zhou'] });
  await repo.assertLocalStoryArchiveReference(preparedSlot.reference);
  assert.equal(await repo.getStoryArchiveSceneById(preparedSlot.reference.generationId, 'scene-005'), null);

  // Rollback forks the previous committed cursor; it does not delete pages or mutate the abandoned branch.
  const beforeFailure = await repo.getActiveStoryArchiveManifest();
  await repo.appendStoryArchiveSegments([scene('scene-006', 'will be rolled back')]);
  const abandonedGenerationId = beforeFailure.activeGenerationId;
  const rolledBack = await repo.restoreStoryArchiveCursor(beforeFailure.activeGenerationId, beforeFailure.cursor);
  assert.equal(rolledBack.cursor, beforeFailure.cursor);
  assert.equal(await repo.getStoryArchiveSceneById(rolledBack.activeGenerationId, 'scene-006'), null);
  assert.equal((await repo.getStoryArchiveSceneById(abandonedGenerationId, 'scene-006'))?.story, 'will be rolled back');

  // A new world uses an empty root generation; old saved worlds remain readable.
  const oldGeneration = rolledBack.activeGenerationId;
  const newWorld = await repo.switchStoryArchiveGeneration('world-next');
  assert.equal(newWorld.cursor, 0);
  assert.equal(newWorld.worldId, 'world-next');
  assert.equal(await repo.getStoryArchiveSceneById(newWorld.activeGenerationId, 'scene-001'), null);
  await repo.assertLocalStoryArchiveReference(preparedSlot.reference);
  assert.equal((await repo.getStoryArchivePage(preparedSlot.reference.generationId, 0, 10)).length, 3);
  assert.notEqual(oldGeneration, newWorld.activeGenerationId);

  // Repeated rollback forks without appending must compact before the ancestry
  // reader limit. The active root is flattened, while older references remain.
  let repeatedRollback = newWorld;
  for (let index = 0; index < 127; index += 1) {
    repeatedRollback = await repo.restoreStoryArchiveCursor(repeatedRollback.activeGenerationId, repeatedRollback.cursor);
  }
  const compactedActiveGeneration = JSON.parse(stores.get(`${repo.STORY_ARCHIVE_GENERATION_PREFIX}${repeatedRollback.activeGenerationId}`));
  assert.equal(compactedActiveGeneration.baseGenerationId, null, 'rollback-only generation growth must flatten before the hard ancestry limit');
  await repo.assertLocalStoryArchiveReference(preparedSlot.reference);
  assert.equal((await repo.getStoryArchivePage(preparedSlot.reference.generationId, 0, 10)).length, 3);

  // Standalone export is the only operation that materializes the full transcript payload.
  await repo.appendStoryArchiveSegments([scene('scene-new-1', 'new world first scene')], {
    participantCharacterIds: ['char-new'],
    worldTimeHours: 1,
    sourceRefs: [{ sourceType: 'TRANSACTION', ref: 'turn-new-world', scope: 'turn', title: 'Committed turn' }],
    sourceRefsBySegmentId: {
      'scene-new-1': [
        { sourceType: 'NPC_REPORT', ref: 'npc-memory-001', scope: 'segment', title: 'Bounded NPC memory' },
        { sourceType: 'AI_HYPOTHESIS', ref: 'hypothesis-001', scope: 'segment', title: 'Unverified narrative hypothesis' },
        { sourceType: 'DOMAIN_EVENT', ref: 'evt-new-1', scope: 'turn', title: 'Authoritative world event' },
      ],
    },
  });
  const embedded = await repo.getStoryArchiveEmbeddedPayload();
  assert.equal(embedded.mode, 'embedded');
  assert.equal(embedded.generation.cursor, 1);
  // Import into a distinct IndexedDB map through the same staged publication
  // path used by real save/recovery flows; no single giant write-map is built.
  const saved = new Map(stores);
  stores.clear();
  const stagedImport = await repo.prepareStoryArchivePayloadActivation(embedded);
  assert.equal(Object.keys(stagedImport.storageWrites).length, 2);
  await repo.commitStoryArchiveActivation(stagedImport, stagedImport.expectedManifestRaw, stagedImport.storageWrites);
  const imported = await repo.hydrateStoryArchiveRepository();
  assert.equal(imported.manifest.cursor, 1);
  assert.equal((await repo.getStoryArchiveSceneById(imported.manifest.activeGenerationId, 'scene-new-1'))?.story, 'new world first scene');

  // Source-reference indexes survive embedded export/import and support
  // evidence lookup by transaction, authoritative event, NPC memory and AI
  // hypothesis without treating the hypothesis as an authoritative fact.
  for (const [sourceType, reference] of [
    ['TRANSACTION', 'turn-new-world'],
    ['DOMAIN_EVENT', 'evt-new-1'],
    ['NPC_REPORT', 'npc-memory-001'],
    ['AI_HYPOTHESIS', 'hypothesis-001'],
  ]) {
    const evidence = await repo.getStoryArchiveEntriesBySourceReference(
      imported.manifest.activeGenerationId, sourceType, reference, 10,
    );
    assert.deepEqual(evidence.map(entry => entry.segment.id), ['scene-new-1'], `source index lookup failed for ${sourceType}:${reference}`);
  }
  const sourceIndexedEntry = await repo.getStoryArchiveEntryById(imported.manifest.activeGenerationId, 'scene-new-1');
  assert.equal(sourceIndexedEntry.metadata.sourceRefs.find(source => source.sourceType === 'NPC_REPORT')?.scope, 'segment');
  assert.equal(sourceIndexedEntry.metadata.sourceRefs.find(source => source.sourceType === 'TRANSACTION')?.scope, 'turn');
  assert.equal(sourceIndexedEntry.metadata.sourceRefs.find(source => source.sourceType === 'NPC_REPORT')?.title, 'Bounded NPC memory');
  assert.deepEqual(await repo.getStoryArchiveEntriesBySourceReference(imported.manifest.activeGenerationId, 'NPC_REPORT', 'missing-memory-ref', 10), []);

  // A local world slot must prove its referenced parent page exists and hashes
  // correctly before activation; a valid-looking cursor cannot hide a corrupt page.
  const localReferenceBeforeTamper = await repo.prepareImmutableStoryArchiveSnapshot();
  await applyWrites(localReferenceBeforeTamper.storageWrites);

  // A corrupted page hash is detected on demand; it is not converted to an empty archive.
  const importedManifest = imported.manifest;
  const pageKey = `${repo.STORY_ARCHIVE_PAGE_PREFIX}${importedManifest.activeGenerationId}:000000000000`;
  const tampered = JSON.parse(stores.get(pageKey));
  tampered.entries[0].segment.story = 'tampered text';
  stores.set(pageKey, JSON.stringify(tampered));
  await assert.rejects(repo.getStoryArchivePage(importedManifest.activeGenerationId, 0, 1), /校验失败|不匹配/);
  await assert.rejects(repo.switchStoryArchiveGeneration('must-not-abandon-corrupt-world'), /校验失败|损坏/,
    'a corrupt active archive cannot be hidden by switching to a fresh world generation');
  await assert.rejects(repo.assertLocalStoryArchiveReference(localReferenceBeforeTamper.reference), /校验失败|不匹配/,
    'a world slot cannot activate when an inherited archive page has been tampered');
  // Keep the variable referenced so static tooling also validates the saved pre-import map path.
  assert.ok(saved.size > 0);
  console.log('PASS v375 append-only story archive generation integration');
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => { Module._load = originalLoad; });
