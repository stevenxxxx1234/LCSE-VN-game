import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { persistedProvenanceFixture } from './v306-persisted-provenance-resolver.test.mjs';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ts;
try { ts = require('typescript'); }
catch { ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js'); }
const Module = require('node:module');
require.extensions['.ts'] = (mod, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } }).outputText;
  mod._compile(compiled, filename);
};
function create() {
  return initializer => {
    let state;
    const listeners = new Set();
    const api = selector => selector ? selector(state) : state;
    api.getState = () => state;
    api.setState = (partial, replace = false) => {
      const patch = typeof partial === 'function' ? partial(state) : partial;
      state = replace ? patch : { ...state, ...patch };
      for (const listener of listeners) listener(state);
    };
    api.subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
    state = initializer(api.setState, api.getState, api);
    api.persist = { hasHydrated: () => true, rehydrate: async () => undefined };
    return api;
  };
}
const middleware = { persist: initializer => initializer, createJSONStorage: factory => factory() };
const emptyJournal = JSON.stringify({ schemaVersion: 1, events: [] });
const storage = {
  async getItem(key) { return key === 'visualNovelDomainEventJournal_v1' ? emptyJournal : null; },
  async setItem() { throw new Error('FORBIDDEN_STORE_STORAGE_WRITE'); },
  async removeItem() { throw new Error('FORBIDDEN_STORE_STORAGE_DELETE'); },
};
const oldLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === 'zustand') return { create };
  if (request === 'zustand/middleware') return middleware;
  if (request === '../services/persistentStorage' || request === './persistentStorage') return { idbStorage: storage };
  return oldLoad.call(this, request, parent, isMain);
};

try {
  const { run, journal, turnSnapshot } = persistedProvenanceFixture;
  const { useLcseRuntimeStore, LCSE_RUNTIME_STORAGE_KEY, LCSE_RUNTIME_PERSIST_VERSION } = {
    ...require('../stores/useLcseRuntimeStore.ts'),
    ...require('../domain/lcse/persistence.ts'),
  };
  const { useTurnHistoryStore, TURN_HISTORY_STORAGE_KEY } = require('../stores/useTurnHistoryStore.ts');
  const journalModule = require('../services/domainEventJournal.ts');
  await journalModule.hydrateDomainEventJournal();
  assert.equal(journalModule.getDomainEventJournalReadSnapshot().readiness.ready, true);
  journalModule.getDomainEventJournalReadSnapshot = () => ({
    readiness: { ready: true, hydrated: true, persistenceHealthy: true, pendingPersistenceWrites: 0, pendingBeforeHydration: 0 },
    journal,
  });
  useLcseRuntimeStore.setState({ runs: [run] });
  useTurnHistoryStore.setState({ snapshots: [turnSnapshot] });

  const values = new Map([
    [LCSE_RUNTIME_STORAGE_KEY, JSON.stringify({ state: { runs: [run] }, version: LCSE_RUNTIME_PERSIST_VERSION })],
    [TURN_HISTORY_STORAGE_KEY, JSON.stringify({ state: { snapshots: [turnSnapshot] }, version: 1 })],
    ['visualNovelDomainEventJournal_v1', JSON.stringify(journal)],
  ]);
  const transactions = [];
  let writes = 0;
  let closes = 0;
  const db = {
    close() { closes += 1; },
    transaction(storeName, mode) {
      transactions.push({ storeName, mode });
      assert.equal(storeName, 'kv'); assert.equal(mode, 'readonly');
      const queue = [];
      const tx = {
        objectStore(name) {
          assert.equal(name, 'kv');
          return {
            get(key) {
              const request = { result: undefined, onsuccess: null, onerror: null };
              queue.push(() => {
                request.result = key.startsWith('__vn_deleted__:') ? undefined : values.get(key);
                request.onsuccess?.();
              });
              return request;
            },
            put() { writes += 1; throw new Error('FORBIDDEN_INDEXEDDB_PUT'); },
            delete() { writes += 1; throw new Error('FORBIDDEN_INDEXEDDB_DELETE'); },
          };
        },
      };
      queueMicrotask(() => { queue.forEach(task => task()); queueMicrotask(() => tx.oncomplete?.()); });
      return tx;
    },
  };
  const priorIndexedDb = globalThis.indexedDB;
  globalThis.indexedDB = { open(name, version) {
    assert.equal(name, 'vn_simulator_persist_v9');
    assert.equal(version, undefined);
    const request = { result: db, onsuccess: null, onerror: null, onupgradeneeded: null };
    queueMicrotask(() => request.onsuccess?.());
    return request;
  } };
  try {
    const { resolvePersistedLcseRunProvenance } = require('../services/lcse/persistedProvenanceResolver.ts');
    const report = await resolvePersistedLcseRunProvenance(run.runId);
    assert.equal(report.status, 'VERIFIED_PERSISTED_CROSS_LINKED', report.blockers?.join('|'));
    assert.equal(report.cryptographicAuthentication, 'NOT_PROVIDED');
    assert.deepEqual(transactions, [{ storeName: 'kv', mode: 'readonly' }], 'all persisted source keys must be read in one readonly transaction');
    assert.equal(closes, 1, 'database connection closes after read');
    assert.equal(writes, 0, 'no database writes may happen in provenance resolution');
    assert.equal(useLcseRuntimeStore.getState().runs[0].runId, run.runId);
    assert.equal(useTurnHistoryStore.getState().snapshots[0].id, turnSnapshot.id);
  } finally {
    globalThis.indexedDB = priorIndexedDb;
  }
} finally {
  Module._load = oldLoad;
}
console.log('V311 actual production persisted-provenance wrapper positive-read integration passed (actual Stores/Journal/Reader; deterministic IndexedDB shim; readonly only).');
