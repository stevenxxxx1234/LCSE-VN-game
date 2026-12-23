import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js');
const stores = new Map();
const writesLog = [];
const persistentStub = {
  idbStorage: { async getItem(key) { return stores.has(key) ? stores.get(key) : null; } },
  async idbWriteManyAtomic(entries) { writesLog.push(structuredClone(entries)); for (const [key, value] of Object.entries(entries)) value === null ? stores.delete(key) : stores.set(key, value); },
  async idbCompareAndWriteManyAtomic(expected, entries) {
    for (const [key, value] of Object.entries(expected)) assert.equal(stores.has(key) ? stores.get(key) : null, value, `CAS expected value ${key}`);
    writesLog.push(structuredClone(entries));
    for (const [key, value] of Object.entries(entries)) value === null ? stores.delete(key) : stores.set(key, value);
  },
  async idbListKeysWithPrefix(prefix, limit = 100_000, direction = 'next') {
    const keys = [...stores.keys()].filter(key => key.startsWith(prefix)).sort();
    if (direction === 'prev') keys.reverse();
    return keys.slice(0, limit);
  },
  async idbGetMany(keys) { return Object.fromEntries(keys.map(key => [key, stores.has(key) ? stores.get(key) : null])); },
  async idbListKeysInRange(lower, upper, limit = 5000) { return [...stores.keys()].filter(key => key >= lower && key <= upper).sort().slice(0, limit); },
};
require.extensions['.ts'] = (mod, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  mod._compile(compiled, filename);
};
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === './persistentStorage' && parent?.filename?.endsWith('/services/storyArchiveRepository.ts')) return persistentStub;
  return originalLoad.call(this, request, parent, isMain);
};
const repo = require(path.resolve('services/storyArchiveRepository.ts'));
const scene = (id, story) => ({ id, story, choices: [], charactersInScene: [] });

async function main() {
  // Malformed manifest: startup refuses and preserves exact bytes.
  stores.clear(); writesLog.length = 0;
  stores.set(repo.STORY_ARCHIVE_MANIFEST_KEY, '{broken');
  const malformedBytes = stores.get(repo.STORY_ARCHIVE_MANIFEST_KEY);
  await assert.rejects(repo.hydrateStoryArchiveRepository(), /JSON 损坏/);
  assert.equal(stores.get(repo.STORY_ARCHIVE_MANIFEST_KEY), malformedBytes);
  assert.equal(writesLog.length, 0, 'bad manifest must not be replaced by an empty root');

  // Unknown future archive contract version also fails closed without rewriting.
  stores.clear(); writesLog.length = 0;
  stores.set(repo.STORY_ARCHIVE_MANIFEST_KEY, JSON.stringify({ format: 'vn-simulator-story-archive', schemaVersion: 999, generationId: 'future', state: { segments: [] } }));
  const futureBytes = stores.get(repo.STORY_ARCHIVE_MANIFEST_KEY);
  await assert.rejects(repo.hydrateStoryArchiveRepository(), /版本高于当前版本|结构无效/);
  assert.equal(stores.get(repo.STORY_ARCHIVE_MANIFEST_KEY), futureBytes);
  assert.equal(writesLog.length, 0);

  // Duplicate IDs in legacy format are not collapsed into one scene.
  stores.clear(); writesLog.length = 0;
  stores.set(repo.STORY_ARCHIVE_MANIFEST_KEY, JSON.stringify({ version: 1, state: { segments: [scene('dup', 'A'), scene('dup', 'B')] } }));
  const duplicateBytes = stores.get(repo.STORY_ARCHIVE_MANIFEST_KEY);
  await assert.rejects(repo.hydrateStoryArchiveRepository(), /版本高于当前版本或结构无效/);
  assert.equal(stores.get(repo.STORY_ARCHIVE_MANIFEST_KEY), duplicateBytes);
  assert.equal(writesLog.length, 0);

  // A tampered tail page blocks hydration and remains untouched.
  stores.clear(); writesLog.length = 0;
  const initial = await repo.hydrateStoryArchiveRepository();
  const committed = await repo.appendStoryArchiveSegments([scene('scene-1', 'full text')]);
  const pageKey = `${repo.STORY_ARCHIVE_PAGE_PREFIX}${committed.activeGenerationId}:000000000000`;
  const page = JSON.parse(stores.get(pageKey));
  page.entries[0].segment.story = 'tampered';
  stores.set(pageKey, JSON.stringify(page));
  const tamperedBytes = stores.get(pageKey);
  await assert.rejects(repo.hydrateStoryArchiveRepository(), /校验失败|不匹配/);
  assert.equal(stores.get(pageKey), tamperedBytes);

  // Valid legacy archive migrates losslessly in one compare-and-swap, then runtime holds only the recent window.
  stores.clear(); writesLog.length = 0;
  const legacySegments = Array.from({ length: 3 }, (_, i) => scene(`legacy-${i}`, `legacy full ${i}`));
  const legacyRaw = JSON.stringify({ version: 1, state: { segments: legacySegments } });
  stores.set(repo.STORY_ARCHIVE_MANIFEST_KEY, legacyRaw);
  const migrated = await repo.hydrateStoryArchiveRepository();
  assert.equal(migrated.manifest.cursor, 3);
  assert.deepEqual(migrated.recentSegments.map(row => row.story), legacySegments.map(row => row.story));
  assert.notEqual(stores.get(repo.STORY_ARCHIVE_MANIFEST_KEY), legacyRaw);
  assert.ok(writesLog.length >= 1, 'valid legacy archive migrates atomically');

  const app = fs.readFileSync('App.tsx', 'utf8');
  assert.match(app, /storyArchiveHydrationError[\s\S]*?throw new Error\(storyArchiveHydrationError\)/,
    'startup blocks before journal/turn recovery when transcript archive is invalid');
  console.log('V374 archive repository fail-closed: malformed/future/duplicate/tampered archives preserve raw bytes; valid legacy history migrates losslessly to immutable pages.');
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => { Module._load = originalLoad; });
