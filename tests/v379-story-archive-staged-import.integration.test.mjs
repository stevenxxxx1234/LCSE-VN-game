import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const root = path.resolve(new URL('..', import.meta.url).pathname);
let ts;
try { ts = require('typescript'); }
catch { ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js'); }
const originalLoad = Module._load;
const stores = new Map();
let writeCount = 0;
let failWriteAt = null;
const batchSizes = [];
const idbStorage = { async getItem(key) { return stores.has(key) ? stores.get(key) : null; } };
async function applyWrites(entries) {
  for (const [key, value] of Object.entries(entries)) {
    if (value === null) stores.delete(key);
    else stores.set(key, value);
  }
}
const persistent = {
  idbStorage,
  async idbWriteManyAtomic(entries) {
    writeCount += 1;
    batchSizes.push(Object.keys(entries).length);
    if (writeCount === failWriteAt) throw new Error('injected IndexedDB staging write failure');
    await applyWrites(entries);
  },
  async idbDeleteManyUnmirrored(keys) {
    for (const key of keys) stores.delete(key);
  },
  async idbCompareAndWriteManyAtomic(expected, entries) {
    for (const [key, value] of Object.entries(expected)) {
      const actual = stores.has(key) ? stores.get(key) : null;
      if (actual !== value) throw new Error(`CAS conflict for ${key}`);
    }
    await persistent.idbWriteManyAtomic(entries);
  },
  async idbGetMany(keys) {
    return Object.fromEntries(keys.map(key => [key, stores.has(key) ? stores.get(key) : null]));
  },
  async idbListKeysInRange(lower, upper, limit = 5_000, direction = 'next', afterKey) {
    const keys = [...stores.keys()].filter(key => key >= lower && key <= upper
      && (afterKey === undefined || (direction === 'next' ? key > afterKey : key < afterKey))).sort();
    if (direction === 'prev') keys.reverse();
    return keys.slice(0, limit);
  },
  async idbListKeysWithPrefix(prefix, limit = 100_000, direction = 'next') {
    const keys = [...stores.keys()].filter(key => key.startsWith(prefix)).sort();
    if (direction === 'prev') keys.reverse();
    return keys.slice(0, limit);
  },
};
require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    fileName: filename,
  }).outputText;
  module._compile(compiled, filename);
};
Module._load = function(request, parent, isMain) {
  if (request === './persistentStorage' && parent?.filename?.endsWith('/services/storyArchiveRepository.ts')) return persistent;
  return originalLoad.call(this, request, parent, isMain);
};

const repo = require(path.join(root, 'services/storyArchiveRepository.ts'));
const manifestKey = repo.STORY_ARCHIVE_MANIFEST_KEY;
function makeScene(index) {
  return {
    id: `archive-scene-${String(index).padStart(4, '0')}`,
    story: `完整正文 ${index}：这是必须保留且可按需追溯的场景正文。`,
    charactersInScene: [{ name: 'Lin' }],
    ...(index === 1 ? { groundingChunks: [{ web: { uri: 'https://user:pass@example.test/source?access_token=secret&chapter=1#fragment', title: '外部事实来源' } }] } : {}),
  };
}
const countPrefix = prefix => [...stores.keys()].filter(key => key.startsWith(prefix)).length;

async function main() {
  const first = await repo.hydrateStoryArchiveRepository();
  const originalWorldId = first.manifest.worldId;
  const initialGeneration = first.manifest.activeGenerationId;

  await repo.appendStoryArchiveSegments([makeScene(1), makeScene(2), makeScene(3)], {
    worldTimeHoursBySegmentId: { 'archive-scene-0001': 10, 'archive-scene-0002': 11, 'archive-scene-0003': 12 },
    participantCharacterIdsBySegmentId: { 'archive-scene-0001': ['char-lin'], 'archive-scene-0002': ['char-lin'], 'archive-scene-0003': ['char-zhou'] },
    sourceRefs: [{ sourceType: 'TRANSACTION', ref: 'turn:batch-1', scope: 'turn' }],
    turnId: 'turn-1', worldVersion: 1, mode: 'story',
  });
  await repo.appendStoryArchiveSegments(Array.from({ length: 17 }, (_, index) => makeScene(index + 4)), {
    participantCharacterIds: ['char-lin'], worldTimeHours: 20,
    sourceRefs: [{ sourceType: 'TRANSACTION', ref: 'turn:batch-2', scope: 'turn' }, { sourceType: 'DOMAIN_EVENT', ref: 'event:salary-paid', scope: 'turn' }],
    turnId: 'turn-2', worldVersion: 2, mode: 'cruise',
  });
  await repo.appendStoryArchiveSegments(Array.from({ length: 17 }, (_, index) => makeScene(index + 21)), {
    participantCharacterIds: ['char-zhou'], worldTimeHours: 30,
    sourceRefs: [{ sourceType: 'TRANSACTION', ref: 'turn:batch-3', scope: 'turn' }],
    turnId: 'turn-3', worldVersion: 3, mode: 'interaction',
  });

  let liveManifest = await repo.getActiveStoryArchiveManifest();
  assert.equal(liveManifest.cursor, 37);
  const timeEntry = await repo.getStoryArchiveEntryById(liveManifest.activeGenerationId, 'archive-scene-0001');
  assert.equal(timeEntry.metadata.worldTimeHours, 10, 'per-scene time survives archive append');
  const txEntries = await repo.getStoryArchiveEntriesBySourceReference(liveManifest.activeGenerationId, 'TRANSACTION', 'turn:batch-2', 30);
  assert.equal(txEntries.length, 17, 'turn-level source reference is indexed for bounded retrieval');
  const eventEntries = await repo.getStoryArchiveEntriesBySourceReference(liveManifest.activeGenerationId, 'DOMAIN_EVENT', 'event:salary-paid', 30);
  assert.equal(eventEntries.length, 17);
  const external = await repo.getStoryArchiveEntriesBySourceReference(liveManifest.activeGenerationId, 'EXTERNAL_SOURCE', 'https://example.test/source?chapter=1', 5);
  assert.equal(external.length, 1, 'external grounding source is indexed without credentials, tokens or fragment');

  const embedded = await repo.getStoryArchiveEmbeddedPayload();
  assert.equal(embedded.pages.length, 3, 'standalone export flattens immutable append pages into fixed-size chunks');
  assert.equal(embedded.generation.cursor, 37);
  const oldRaw = await repo.getStoryArchiveManifestRaw();
  const oldGenerationCount = countPrefix(repo.STORY_ARCHIVE_GENERATION_PREFIX);
  const oldPageCount = countPrefix(repo.STORY_ARCHIVE_PAGE_PREFIX);

  // Fail after generation and first page have been staged. The import path must
  // clean its unpublished generation and must never switch the live pointer.
  writeCount = 0;
  failWriteAt = 3; // generation, page 0, then its first index batch
  await assert.rejects(repo.prepareEmbeddedStoryArchiveActivation(embedded), /injected IndexedDB staging write failure/);
  failWriteAt = null;
  assert.equal(await repo.getStoryArchiveManifestRaw(), oldRaw, 'failed staging leaves the live manifest byte-for-byte unchanged');
  assert.equal(countPrefix(repo.STORY_ARCHIVE_GENERATION_PREFIX), oldGenerationCount, 'failed staging removes its unreferenced generation record');
  assert.equal(countPrefix(repo.STORY_ARCHIVE_PAGE_PREFIX), oldPageCount, 'failed staging removes pages already written for that import');
  assert.equal((await repo.getActiveStoryArchiveManifest()).activeGenerationId, liveManifest.activeGenerationId);

  // Successful staging commits each page and a bounded batch of its indexes.
  // The new generation remains unreachable until the final CAS with game stores.
  batchSizes.length = 0;
  const prepared = await repo.prepareEmbeddedStoryArchiveActivation(embedded);
  assert.equal(prepared.expectedManifestRaw, oldRaw);
  assert.equal(Object.keys(prepared.storageWrites).length, 2, 'final publication writes only generation metadata and manifest pointer');
  assert.equal(await repo.getStoryArchiveManifestRaw(), oldRaw, 'staged archive is not visible before final commit');
  assert.ok(batchSizes.every(size => size <= 500), 'each staging IDB write stays within the bounded transaction size');
  await repo.commitStoryArchiveActivation(prepared, oldRaw, prepared.storageWrites);
  liveManifest = await repo.getActiveStoryArchiveManifest();
  assert.equal(liveManifest.worldId, originalWorldId, 'standalone import preserves the exported world identity');
  assert.notEqual(liveManifest.activeGenerationId, initialGeneration, 'standalone import always creates a fresh independent archive generation');
  assert.equal(liveManifest.cursor, 37);
  assert.equal(liveManifest.pageCount, 3);
  assert.equal((await repo.getStoryArchivePage(liveManifest.activeGenerationId, 0, 64)).length, 37);
  assert.equal((await repo.getStoryArchiveEntriesBySourceReference(liveManifest.activeGenerationId, 'TRANSACTION', 'turn:batch-2', 30)).length, 17);
  assert.equal((await repo.getStoryArchiveEntriesByWorldTime(liveManifest.activeGenerationId, 10, 10, 10)).length, 1);

  // Simulate another tab changing the active manifest after preparation. CAS
  // must reject the stale activation, clean the never-published branch, and
  // preserve the winner's active generation.
  const racedRaw = await repo.getStoryArchiveManifestRaw();
  const stale = await repo.prepareEmbeddedStoryArchiveActivation(embedded);
  const changedManifest = { ...JSON.parse(racedRaw), updatedAt: new Date(Date.now() + 5_000).toISOString() };
  await persistent.idbCompareAndWriteManyAtomic({ [manifestKey]: racedRaw }, { [manifestKey]: JSON.stringify(changedManifest) });
  const generationCountBeforeStaleCommit = countPrefix(repo.STORY_ARCHIVE_GENERATION_PREFIX);
  await assert.rejects(repo.commitStoryArchiveActivation(stale, stale.expectedManifestRaw, stale.storageWrites), /CAS conflict/);
  assert.equal((await repo.getActiveStoryArchiveManifest()).activeGenerationId, liveManifest.activeGenerationId, 'CAS loser cannot overwrite the committed world pointer');
  assert.equal(countPrefix(repo.STORY_ARCHIVE_GENERATION_PREFIX), generationCountBeforeStaleCommit - 1, 'CAS loser branch is removed without touching retained generations');
  assert.equal((await repo.getStoryArchivePage(liveManifest.activeGenerationId, 0, 64)).length, 37);

  // Existing historical save references remain untouched; no eager GC is allowed.
  assert.ok(countPrefix(repo.STORY_ARCHIVE_PAGE_PREFIX) >= oldPageCount + 3);
  console.log('PASS v379 staged archive import: per-page staging, readback, crash/failure isolation, bounded index batches, final CAS publication, stale-writer cleanup and evidence retrieval passed.');
}

try {
  await main();
} finally {
  Module._load = originalLoad;
}
