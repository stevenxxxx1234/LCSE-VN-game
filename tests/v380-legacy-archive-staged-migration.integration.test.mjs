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
const persistent = {
  idbStorage: { async getItem(key) { return stores.has(key) ? stores.get(key) : null; } },
  async idbWriteManyAtomic(entries) {
    writeCount += 1;
    batchSizes.push(Object.keys(entries).length);
    if (writeCount === failWriteAt) throw new Error('injected legacy migration write failure');
    for (const [key, value] of Object.entries(entries)) {
      if (value === null) stores.delete(key);
      else stores.set(key, value);
    }
  },
  async idbDeleteManyUnmirrored(keys) { for (const key of keys) stores.delete(key); },
  async idbCompareAndWriteManyAtomic(expected, entries) {
    for (const [key, value] of Object.entries(expected)) {
      if ((stores.get(key) ?? null) !== value) throw new Error(`CAS conflict for ${key}`);
    }
    await persistent.idbWriteManyAtomic(entries);
  },
  async idbGetMany(keys) { return Object.fromEntries(keys.map(key => [key, stores.get(key) ?? null])); },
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
const legacyScenes = Array.from({ length: 35 }, (_, index) => ({
  id: `legacy-scene-${String(index + 1).padStart(3, '0')}`,
  story: `旧版完整历史正文 ${index + 1}`,
  choices: [],
}));
const legacyRaw = JSON.stringify({ version: 1, state: { segments: legacyScenes } });
const prefixCount = prefix => [...stores.keys()].filter(key => key.startsWith(prefix)).length;

async function main() {
  stores.set(repo.STORY_ARCHIVE_MANIFEST_KEY, legacyRaw);
  const priorGenerationCount = prefixCount(repo.STORY_ARCHIVE_GENERATION_PREFIX);
  const priorPageCount = prefixCount(repo.STORY_ARCHIVE_PAGE_PREFIX);

  // A partial page/index write must not replace the only legacy history copy.
  writeCount = 0;
  failWriteAt = 3; // generation metadata, page 0, then index batch
  await assert.rejects(repo.hydrateStoryArchiveRepository(), /injected legacy migration write failure/);
  failWriteAt = null;
  assert.equal(stores.get(repo.STORY_ARCHIVE_MANIFEST_KEY), legacyRaw, 'legacy manifest bytes remain authoritative after migration failure');
  assert.equal(prefixCount(repo.STORY_ARCHIVE_GENERATION_PREFIX), priorGenerationCount, 'failed migration removes its private generation');
  assert.equal(prefixCount(repo.STORY_ARCHIVE_PAGE_PREFIX), priorPageCount, 'failed migration removes already written pages');

  batchSizes.length = 0;
  const migrated = await repo.hydrateStoryArchiveRepository();
  assert.equal(migrated.manifest.cursor, 35);
  assert.equal(migrated.manifest.pageCount, 3);
  assert.equal(migrated.recentSegments.length, 35);
  assert.ok(batchSizes.every(size => size <= 500), 'legacy pages and index sets are written in bounded transactions');
  const page = await repo.getStoryArchivePage(migrated.manifest.activeGenerationId, 0, 64);
  assert.deepEqual(page.map(row => row.id), legacyScenes.map(row => row.id));
  assert.equal(page[34].story, '旧版完整历史正文 35');
  const manifestRaw = stores.get(repo.STORY_ARCHIVE_MANIFEST_KEY);
  assert.notEqual(manifestRaw, legacyRaw, 'only complete staged migration swaps the active pointer to schema v2');
  const again = await repo.hydrateStoryArchiveRepository();
  assert.equal(again.manifest.activeGenerationId, migrated.manifest.activeGenerationId, 'relaunch does not repeat a completed legacy migration');
  console.log('PASS v380 legacy archive migration: bounded page/index staging, readback, failure cleanup, legacy-pointer preservation and atomic v2 activation passed.');
}

try {
  await main();
} finally {
  Module._load = originalLoad;
}
