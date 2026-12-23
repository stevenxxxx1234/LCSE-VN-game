import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stores = new Map();
const writesLog = [];
const archiveKey = 'visualNovelStoryArchive_v1';
const persistentStub = {
  idbStorage: { async getItem(key) {
    const raw = stores.has(key) ? stores.get(key) : null;
    return policy.resolveIdbOnlyStoredValue(key, raw, false);
  } },
  async idbWriteManyAtomic(entries) {
    writesLog.push(structuredClone(entries));
    for (const [key, value] of Object.entries(entries)) value === null ? stores.delete(key) : stores.set(key, value);
  },
  async idbCompareAndWriteManyAtomic(expected, entries) {
    for (const [key, value] of Object.entries(expected)) {
      const raw = stores.has(key) ? stores.get(key) : null;
      const actual = typeof raw === 'string' ? raw
        : key === archiveKey ? (policy.serializeLegacyStoryArchiveStoredObject(raw) ?? raw) : raw;
      assert.equal(actual, value, `CAS expected value ${key}`);
    }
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
const policy = require(path.join(root, 'domain/storageReadPolicy.ts'));
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === './persistentStorage' && parent?.filename?.endsWith('/services/storyArchiveRepository.ts')) return persistentStub;
  return originalLoad.call(this, request, parent, isMain);
};
const repo = require(path.join(root, 'services/storyArchiveRepository.ts'));
const segment = (id, story, extra = {}) => ({ id, story, choices: [], charactersInScene: [], ...extra });

async function main() {
  const legacyEnvelope = {
    state: { segments: [segment('legacy-1', 'opening story'), segment('legacy-2', 'second story', { isInteractionSegment: true })] },
    version: 1,
  };
  // This reproduces the incident: IndexedDB has the structured-clone object,
  // while localStorage has its JSON string mirror. The IndexedDB object is the authority.
  stores.clear(); writesLog.length = 0;
  stores.set(archiveKey, structuredClone(legacyEnvelope));
  const normalized = policy.resolveIdbOnlyStoredValue(archiveKey, stores.get(archiveKey), false);
  assert.equal(normalized, JSON.stringify(legacyEnvelope));
  const migrated = await repo.hydrateStoryArchiveRepository();
  assert.equal(migrated.manifest.cursor, 2);
  assert.deepEqual(migrated.recentSegments.map(row => row.story), ['opening story', 'second story']);
  assert.equal(stores.get(archiveKey), JSON.stringify(migrated.manifest), 'the legacy object is replaced only by the fully staged v2 manifest');
  assert.ok([...stores.keys()].some(key => key.startsWith(repo.STORY_ARCHIVE_PAGE_PREFIX)), 'legacy segments must be durably paged before manifest activation');

  // Tombstones and missing keys remain authoritative.
  assert.equal(policy.resolveIdbOnlyStoredValue(archiveKey, legacyEnvelope, true), null);
  assert.equal(policy.resolveIdbOnlyStoredValue(archiveKey, null, false), null);

  // Only the known v1 envelope is serializable. Future/malformed object values
  // and object-valued journals remain fail-closed and are never coerced.
  assert.throws(() => policy.resolveIdbOnlyStoredValue(archiveKey, { version: 999, state: { segments: [] } }, false), /记录类型无效/);
  assert.throws(() => policy.resolveIdbOnlyStoredValue('visualNovelDomainEventJournal_v1', { events: [] }, false), /记录类型无效/);
  assert.equal(policy.serializeLegacyStoryArchiveStoredObject({ version: 1, state: { segments: [] } }), JSON.stringify({ version: 1, state: { segments: [] } }));

  const storageSource = fs.readFileSync(path.join(root, 'services/persistentStorage.ts'), 'utf8');
  assert.match(storageSource, /async function idbGet\(key: string\): Promise<\{ value: unknown; tombstoned: boolean \}>/);
  assert.match(storageSource, /resolveIdbOnlyStoredValue\(name, fromIdb\.value, fromIdb\.tombstoned\)/);
  assert.match(storageSource, /serializeLegacyStoryArchiveStoredObject\(rawActual\)/, 'manifest CAS must compare the exact normalized legacy object, not mistake every object for an absent key');
  console.log('PASS V382: actual legacy IndexedDB Zustand object envelope hydrates and migrates losslessly; invalid object values remain fail-closed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => { Module._load = originalLoad; });
