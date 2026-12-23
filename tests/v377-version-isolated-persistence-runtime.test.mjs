import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const root = path.resolve(new URL('..', import.meta.url).pathname);
const ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js');
require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  module._compile(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true }, fileName: filename }).outputText, filename);
};

class FakeTransaction {
  constructor(db, mode) { this.db = db; this.mode = mode; this.pending = 0; this.aborted = false; this.doneScheduled = false; this.overlay = new Map(); }
  objectStore(name) {
    if (!this.db.stores.has(name)) throw new Error(`missing store ${name}`);
    const base = this.db.stores.get(name);
    return {
      get: key => this.request(() => this.overlay.has(key) ? this.overlay.get(key) : base.get(key)),
      getAllKeys: () => this.request(() => { this.db.getAllKeysCount += 1; return [...base.keys()]; }),
      getAll: () => this.request(() => { this.db.getAllCount += 1; return [...base.values()]; }),
      put: (value, key) => { if (this.mode !== 'readwrite') throw new Error('readonly write'); this.pending += 1; this.overlay.set(key, value); setTimeout(() => this.completeOne(), 0); },
      delete: key => { if (this.mode !== 'readwrite') throw new Error('readonly delete'); this.pending += 1; this.overlay.set(key, undefined); setTimeout(() => this.completeOne(), 0); },
    };
  }
  request(read) {
    const request = { result: undefined, error: null, onsuccess: null, onerror: null };
    this.pending += 1;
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
    if (this.pending !== 0 || this.doneScheduled || this.aborted) return;
    this.doneScheduled = true;
    setTimeout(() => {
      if (this.aborted) return;
      for (const [key, value] of this.overlay) {
        if (value === undefined) this.db.stores.get('kv').delete(key);
        else this.db.stores.get('kv').set(key, value);
      }
      this.oncomplete?.({ target: this });
    }, 0);
  }
  abort() { this.aborted = true; const error = new Error('aborted'); error.name = 'AbortError'; this.error = error; this.onabort?.({ target: this }); }
}
class FakeDatabase {
  constructor(name) { this.name = name; this.stores = new Map(); this.objectStoreNames = { contains: name => this.stores.has(name) }; this.getAllKeysCount = 0; this.getAllCount = 0; }
  createObjectStore(name) { this.stores.set(name, new Map()); }
  transaction(name, mode) { return new FakeTransaction(this, mode); }
  close() {}
}
class FakeIndexedDB {
  constructor() { this.databases = new Map(); }
  open(name, version) {
    const request = { result: undefined, error: null, transaction: null, onsuccess: null, onerror: null, onupgradeneeded: null };
    setTimeout(() => {
      let db = this.databases.get(name);
      if (!db) {
        db = new FakeDatabase(name);
        request.result = db;
        const tx = { aborted: false, abort() { this.aborted = true; } };
        request.transaction = tx;
        request.onupgradeneeded?.({ target: request });
        if (tx.aborted) {
          const error = new Error('upgrade aborted'); error.name = 'AbortError'; request.error = error; request.onerror?.({ target: request });
          return;
        }
        this.databases.set(name, db);
      } else request.result = db;
      request.onsuccess?.({ target: request });
    }, 0);
    return request;
  }
}

const indexedDB = new FakeIndexedDB();
const legacy = new FakeDatabase('vn_simulator_persist_v9');
legacy.createObjectStore('kv');
legacy.stores.get('kv').set('visualNovelDomainEventJournal_v1', '{"legacy":true}');
legacy.stores.get('kv').set('visualNovelGameState_v9', '{"turn":7}');
legacy.stores.get('kv').set('__vn_deleted__:old-key', true);
indexedDB.databases.set(legacy.name, legacy);
globalThis.indexedDB = indexedDB;

const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  return originalLoad.call(this, request, parent, isMain);
};
const corePath = path.join(root, 'services/indexedDbCore.ts');
let core = require(corePath);
const first = await core.openPersistentDatabase();
assert.equal(core.VN_SIMULATOR_PERSIST_DB_NAME, 'vn_simulator_persist_v10');
assert.equal(first.stores.get('kv').get('visualNovelDomainEventJournal_v1'), '{"legacy":true}');
assert.equal(first.stores.get('kv').get('visualNovelGameState_v9'), '{"turn":7}');
assert.equal(first.stores.get('kv').get('__vn_deleted__:old-key'), true);
assert.equal(legacy.stores.get('kv').get('visualNovelDomainEventJournal_v1'), '{"legacy":true}', 'legacy source journal must stay untouched');
assert.equal(first.stores.get('kv').get('__vn_db_meta__:copied_from_v9_v1').status, 'complete');
first.stores.get('kv').set('visualNovelDomainEventJournal_v1', '{"new":true}');

// A fresh app context must consult only the O(1) migration marker and never enumerate v9 again.
legacy.getAllKeysCount = 0; legacy.getAllCount = 0;
delete require.cache[require.resolve(corePath)];
core = require(corePath);
const second = await core.openPersistentDatabase();
assert.equal(legacy.getAllKeysCount, 0);
assert.equal(legacy.getAllCount, 0);
assert.equal(second.stores.get('kv').get('visualNovelDomainEventJournal_v1'), '{"new":true}');
assert.equal(legacy.stores.get('kv').get('visualNovelDomainEventJournal_v1'), '{"legacy":true}');
console.log('PASS v377 IndexedDB v9 -> v10 non-destructive one-time migration and version isolation');
