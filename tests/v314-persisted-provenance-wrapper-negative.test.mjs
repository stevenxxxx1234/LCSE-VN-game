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
  const readyJournalSnapshot = {
    readiness: { ready: true, hydrated: true, persistenceHealthy: true, pendingPersistenceWrites: 0, pendingBeforeHydration: 0 },
    journal,
  };
  journalModule.getDomainEventJournalReadSnapshot = () => readyJournalSnapshot;

  const values = new Map();
  const setEnvelope = (runs = [run], snapshots = [turnSnapshot], journalValue = journal) => {
    useLcseRuntimeStore.setState({ runs });
    useTurnHistoryStore.setState({ snapshots });
    readyJournalSnapshot.journal = journalValue;
    values.set(LCSE_RUNTIME_STORAGE_KEY, JSON.stringify({ state: { runs }, version: LCSE_RUNTIME_PERSIST_VERSION }));
    values.set(TURN_HISTORY_STORAGE_KEY, JSON.stringify({ state: { snapshots }, version: 1 }));
    values.set('visualNovelDomainEventJournal_v1', JSON.stringify(journalValue));
  };
  setEnvelope();

  let writes = 0;
  let closes = 0;
  let transactionCount = 0;
  let mutateAfterRead = false;
  const db = {
    close() { closes += 1; },
    transaction(storeName, mode) {
      transactionCount += 1;
      assert.equal(storeName, 'kv'); assert.equal(mode, 'readonly');
      const queue = [];
      const tx = {
        objectStore(name) {
          assert.equal(name, 'kv');
          return {
            get(key) {
              const request = { result: undefined, onsuccess: null, onerror: null };
              queue.push(() => {
                request.result = values.get(key);
                request.onsuccess?.();
              });
              return request;
            },
            put() { writes += 1; throw new Error('FORBIDDEN_INDEXEDDB_PUT'); },
            delete() { writes += 1; throw new Error('FORBIDDEN_INDEXEDDB_DELETE'); },
          };
        },
      };
      queueMicrotask(() => {
        queue.forEach(task => task());
        if (mutateAfterRead) {
          mutateAfterRead = false;
          useLcseRuntimeStore.setState({ runs: [] });
        }
        queueMicrotask(() => tx.oncomplete?.());
      });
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

    // Missing Run is unresolved, never interpreted as a successful empty result.
    setEnvelope([], [turnSnapshot], journal);
    let report = await resolvePersistedLcseRunProvenance(run.runId);
    assert.equal(report.status, 'UNRESOLVED');
    assert.ok(report.blockers.includes('LCSE_RUN_NOT_FOUND'));

    // Duplicate Run identity is a conflict and cannot select an arbitrary row.
    setEnvelope([run, run], [turnSnapshot], journal);
    report = await resolvePersistedLcseRunProvenance(run.runId);
    assert.equal(report.status, 'UNRESOLVED');
    assert.ok(report.blockers.includes('PERSISTED_LCSE_RUNTIME_SNAPSHOT_INVALID'), 'duplicate Run identity must fail closed during persisted snapshot normalization');

    // A persisted tombstone takes precedence over an otherwise valid in-memory Run.
    setEnvelope();
    values.set(`__vn_deleted__:${LCSE_RUNTIME_STORAGE_KEY}`, true);
    report = await resolvePersistedLcseRunProvenance(run.runId);
    assert.equal(report.status, 'UNRESOLVED');
    assert.ok(report.blockers.includes('PERSISTED_LCSE_RUNTIME_TOMBSTONED'));
    values.delete(`__vn_deleted__:${LCSE_RUNTIME_STORAGE_KEY}`);

    // Corrupt persisted Journal is rejected before any domain interpretation.
    values.set('visualNovelDomainEventJournal_v1', JSON.stringify({ schemaVersion: 1, events: [{ broken: true }] }));
    report = await resolvePersistedLcseRunProvenance(run.runId);
    assert.equal(report.status, 'UNRESOLVED');
    assert.ok(report.blockers.includes('PERSISTED_DOMAIN_EVENT_JOURNAL_INVALID'));
    setEnvelope();

    // An unfinished Journal write blocks before IndexedDB is read.
    const priorSnapshot = journalModule.getDomainEventJournalReadSnapshot;
    journalModule.getDomainEventJournalReadSnapshot = () => ({
      readiness: { ready: false, hydrated: true, persistenceHealthy: true, pendingPersistenceWrites: 1, pendingBeforeHydration: 0 },
      journal,
    });
    const beforePending = transactionCount;
    report = await resolvePersistedLcseRunProvenance(run.runId);
    assert.equal(report.status, 'UNRESOLVED');
    assert.ok(report.blockers.includes('DOMAIN_EVENT_JOURNAL_WRITE_PENDING'));
    assert.equal(transactionCount, beforePending, 'pending Journal writes block before any IndexedDB read');
    journalModule.getDomainEventJournalReadSnapshot = priorSnapshot;

    // The resolver must reject a mixed memory epoch that changes while IndexedDB is being read.
    setEnvelope();
    mutateAfterRead = true;
    report = await resolvePersistedLcseRunProvenance(run.runId);
    assert.equal(report.status, 'UNRESOLVED');
    assert.ok(report.blockers.includes('RUNTIME_STATE_CHANGED_DURING_PROVENANCE_READ'));
    setEnvelope();

    // Unsupported policy versions are rejected; callers cannot provide custom proof bindings.
    report = await resolvePersistedLcseRunProvenance(run.runId, '9.9.9');
    assert.equal(report.status, 'REJECTED');

    // Database-open failure remains unresolved and does not fall back to localStorage.
    globalThis.indexedDB = { open() {
      const request = { result: undefined, error: new Error('DATABASE_OPEN_DENIED'), onsuccess: null, onerror: null, onupgradeneeded: null };
      queueMicrotask(() => request.onerror?.());
      return request;
    } };
    report = await resolvePersistedLcseRunProvenance(run.runId);
    assert.equal(report.status, 'UNRESOLVED');
    assert.ok(report.blockers.includes('AUTHORITATIVE_INDEXEDDB_READ_FAILED'));

    assert.equal(writes, 0, 'production wrapper must never write IndexedDB');
    assert.equal(useLcseRuntimeStore.getState().runs[0]?.runId, run.runId, 'test fixture restored to valid state');
  } finally {
    globalThis.indexedDB = priorIndexedDb;
  }
} finally {
  Module._load = oldLoad;
}
console.log('V314 production persisted-provenance Wrapper negative fault injection passed: missing/duplicate Run, tombstone, corrupt/pending Journal, concurrent mutation, unsupported policy, DB-open failure, and zero writes.');
