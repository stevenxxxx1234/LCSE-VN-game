import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createIndexedDbSaveReplacementAdapter } = require('../.test-build/domain/indexedDbSaveReplacementAdapter.js');

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function createFakeIndexedDb({ abortBehavior } = {}) {
  const operations = [];
  const store = {
    put(value, key) { operations.push({ type: 'put', key, value }); },
    delete(key) { operations.push({ type: 'delete', key }); },
  };
  const tx = {
    oncomplete: null,
    onerror: null,
    onabort: null,
    error: null,
    abortCalls: 0,
    objectStore(name) { assert.equal(name, 'kv'); return store; },
    abort() {
      this.abortCalls += 1;
      if (abortBehavior) return abortBehavior(this);
      queueMicrotask(() => this.onabort?.());
    },
  };
  const db = {
    transactionCalls: [],
    transaction(name, mode) {
      this.transactionCalls.push({ name, mode });
      return tx;
    },
  };
  return { db, tx, operations };
}

// The adapter must bind exactly one readwrite transaction and preserve the
// existing value/tombstone pair semantics for put and delete operations.
{
  const fake = createFakeIndexedDb();
  const adapter = createIndexedDbSaveReplacementAdapter(fake.db, 'kv', key => `__deleted__:${key}`);
  const transaction = adapter.begin();
  transaction.put('characters', 'serialized-character');
  transaction.delete('inventory');
  assert.deepEqual(fake.db.transactionCalls, [{ name: 'kv', mode: 'readwrite' }]);
  assert.deepEqual(fake.operations, [
    { type: 'put', key: 'characters', value: 'serialized-character' },
    { type: 'delete', key: '__deleted__:characters' },
    { type: 'delete', key: 'inventory' },
    { type: 'put', key: '__deleted__:inventory', value: true },
  ]);
  let committed = false;
  const commit = transaction.commit().then(() => { committed = true; });
  await Promise.resolve();
  assert.equal(committed, false, 'commit must remain pending until IndexedDB oncomplete');
  fake.tx.oncomplete();
  await commit;
  assert.equal(committed, true);
}

// A request/transaction error is not treated as final until the terminal abort.
{
  const fake = createFakeIndexedDb();
  const adapter = createIndexedDbSaveReplacementAdapter(fake.db, 'kv', key => `__deleted__:${key}`);
  const transaction = adapter.begin();
  const commit = transaction.commit();
  let settled = false;
  const observed = commit.catch(error => { settled = true; throw error; });
  fake.tx.onerror();
  await Promise.resolve();
  assert.equal(settled, false, 'onerror alone must not settle the transaction result');
  fake.tx.error = new Error('injected IDB abort');
  fake.tx.onabort();
  await assert.rejects(observed, /injected IDB abort/);
  assert.equal(settled, true);
}

// abort() must wait for the terminal event even when the browser dispatches it later.
{
  const terminal = deferred();
  const fake = createFakeIndexedDb({ abortBehavior: tx => terminal.promise.then(() => tx.onabort?.()) });
  const adapter = createIndexedDbSaveReplacementAdapter(fake.db, 'kv', key => `__deleted__:${key}`);
  const transaction = adapter.begin();
  let abortSettled = false;
  const abort = transaction.abort().then(() => { abortSettled = true; });
  await Promise.resolve();
  assert.equal(fake.tx.abortCalls, 1);
  assert.equal(abortSettled, false, 'abort must not resolve before the terminal transaction event');
  terminal.resolve();
  await abort;
  assert.equal(abortSettled, true);
}

// If the transaction already completed, abort is a no-op and must not call IDB abort.
{
  const fake = createFakeIndexedDb();
  const adapter = createIndexedDbSaveReplacementAdapter(fake.db, 'kv', key => `__deleted__:${key}`);
  const transaction = adapter.begin();
  fake.tx.oncomplete();
  await transaction.commit();
  await transaction.abort();
  assert.equal(fake.tx.abortCalls, 0);
}

console.log('V20.57.4 production IndexedDB adapter contract tests passed (deterministic fake transaction; not browser E2E)');
