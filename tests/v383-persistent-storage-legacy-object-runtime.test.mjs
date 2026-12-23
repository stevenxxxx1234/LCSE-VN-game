import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js');
require.extensions['.ts'] = (mod, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  mod._compile(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);
};

class FakeTransaction {
  constructor(db, mode) { this.db = db; this.mode = mode; this.pending = 0; this.overlay = new Map(); this.doneScheduled = false; this.aborted = false; }
  objectStore(name) {
    const base = this.db.stores.get(name);
    return {
      get: key => this.request(() => this.overlay.has(key) ? this.overlay.get(key) : base.get(key)),
      put: (value, key) => { assert.equal(this.mode, 'readwrite'); this.pending++; this.overlay.set(key, value); setTimeout(() => this.completeOne(), 0); },
      delete: key => { assert.equal(this.mode, 'readwrite'); this.pending++; this.overlay.set(key, undefined); setTimeout(() => this.completeOne(), 0); },
    };
  }
  request(read) {
    const request = { result: undefined, error: null, onsuccess: null, onerror: null };
    this.pending++;
    setTimeout(() => {
      if (this.aborted) return;
      try { request.result = read(); request.onsuccess?.({ target: request }); }
      catch (error) { request.error = error; request.onerror?.({ target: request }); }
      this.completeOne();
    }, 0);
    return request;
  }
  completeOne() {
    this.pending = Math.max(0, this.pending - 1);
    if (this.pending || this.doneScheduled || this.aborted) return;
    this.doneScheduled = true;
    setTimeout(() => {
      if (this.aborted) return;
      for (const [key, value] of this.overlay) value === undefined ? this.db.stores.get('kv').delete(key) : this.db.stores.get('kv').set(key, value);
      this.oncomplete?.({ target: this });
    }, 0);
  }
  abort() {
    this.aborted = true;
    this.error = new Error('aborted');
    this.onabort?.({ target: this });
  }
}
class FakeDatabase {
  constructor() { this.stores = new Map([['kv', new Map()]]); }
  transaction(_name, mode) { return new FakeTransaction(this, mode); }
  close() {}
}
const db = new FakeDatabase();
const legacyArchive = { state: { segments: [{ id: 's1', story: 'opening', choices: [], charactersInScene: [] }] }, version: 1 };
db.stores.get('kv').set('visualNovelStoryArchive_v1', structuredClone(legacyArchive));
db.stores.get('kv').set('visualNovelDomainEventJournal_v1', '{"schemaVersion":1,"events":[]}');

const stubs = {
  '../domain/persistenceBarrier': { throwIfPendingWriteFailures() {} },
  '../domain/saveBundleContract': {
    ALLOWED_SAVE_KEYS: ['visualNovelGameState_v9'], CURRENT_GAME_SAVE_KEYS: [], LEGACY_GAME_SAVE_KEYS: [],
    CURRENT_GAME_SCHEMA_VERSION: 1, MAX_SAVE_BUNDLE_BYTES: 50_000_000,
    calculateSaveBundleChecksum() {}, createSaveBundle() {}, createSaveReplacementData() {}, validateSaveBundle() {},
  },
  '../domain/saveManifest': { createSaveManifest() {}, validateSaveManifest() {} },
  '../domain/atomicSaveReplacement': { executeAtomicSaveReplacement() {} },
  '../domain/indexedDbSaveReplacementAdapter': { createIndexedDbSaveReplacementAdapter() {} },
  './indexedDbCore': {
    openPersistentDatabase: async () => db,
    VN_SIMULATOR_PERSIST_DB_NAME: 'vn_simulator_persist_v10',
    VN_SIMULATOR_PERSIST_OBJECT_STORE: 'kv',
    VN_SIMULATOR_TOMBSTONE_PREFIX: '__vn_deleted__:',
    persistentTombstoneKey: key => `__vn_deleted__:${key}`,
  },
};
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (parent?.filename?.endsWith('/services/persistentStorage.ts') && stubs[request]) return stubs[request];
  return originalLoad.call(this, request, parent, isMain);
};
try {
  const storage = require(path.join(root, 'services/persistentStorage.ts'));
  const expectedRaw = JSON.stringify(legacyArchive);
  assert.equal(await storage.idbStorage.getItem('visualNovelStoryArchive_v1'), expectedRaw,
    'IDB object must be normalized to JSON only for the known v1 archive envelope');
  assert.equal(await storage.idbStorage.getItem('visualNovelDomainEventJournal_v1'), '{"schemaVersion":1,"events":[]}');

  db.stores.get('kv').set('__vn_deleted__:visualNovelStoryArchive_v1', true);
  assert.equal(await storage.idbStorage.getItem('visualNovelStoryArchive_v1'), null, 'tombstone must suppress even a valid object-valued legacy archive');
  db.stores.get('kv').delete('__vn_deleted__:visualNovelStoryArchive_v1');

  await assert.rejects(storage.idbCompareAndWriteManyAtomic({ visualNovelStoryArchive_v1: null }, { visualNovelStoryArchive_v1: 'should-not-win' }), /并发冲突/,
    'a present object must not be mistaken for a missing key by compare-and-write');
  assert.deepEqual(db.stores.get('kv').get('visualNovelStoryArchive_v1'), legacyArchive, 'failed CAS must preserve exact original structured-clone object');

  await storage.idbCompareAndWriteManyAtomic({ visualNovelStoryArchive_v1: expectedRaw }, { visualNovelStoryArchive_v1: '{"format":"v2-manifest"}' });
  assert.equal(db.stores.get('kv').get('visualNovelStoryArchive_v1'), '{"format":"v2-manifest"}', 'normalized legacy object may be replaced only after exact-content CAS');
  console.log('PASS V383: real idbStorage adapter normalizes only the known legacy object and CAS preserves authority/concurrency boundaries.');
} finally {
  Module._load = originalLoad;
}
