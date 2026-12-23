import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { executeAtomicSaveReplacement } = require('../.test-build/domain/atomicSaveReplacement.js');

function createMemoryAdapter(initial, { failAt = null, failCommit = false } = {}) {
  const state = new Map(Object.entries(initial));
  let aborted = false;
  return {
    state,
    wasAborted: () => aborted,
    begin() {
      const staged = new Map(state);
      return {
        put(key, value) {
          if (failAt === key) throw new Error(`injected staging failure: ${key}`);
          staged.set(key, value);
        },
        delete(key) {
          if (failAt === key) throw new Error(`injected staging failure: ${key}`);
          staged.delete(key);
        },
        async commit() {
          if (failCommit) throw new Error('injected transaction abort');
          state.clear();
          for (const [key, value] of staged) state.set(key, value);
        },
        async abort() { await Promise.resolve(); aborted = true; },
      };
    },
  };
}

const original = { characters: 'before-character', inventory: 'before-inventory', obsolete: 'before-obsolete' };
const success = createMemoryAdapter(original);
await executeAtomicSaveReplacement({ characters: 'after-character', inventory: null, obsolete: null, added: 'new' }, success);
assert.deepEqual(Object.fromEntries(success.state), { characters: 'after-character', added: 'new' });
assert.equal(success.wasAborted(), false);

const commitFailure = createMemoryAdapter(original, { failCommit: true });
await assert.rejects(
  executeAtomicSaveReplacement({ characters: 'after-character', inventory: null }, commitFailure),
  /injected transaction abort/,
);
assert.deepEqual(Object.fromEntries(commitFailure.state), original, 'failed commit must leave the authoritative image byte-for-byte unchanged');
assert.equal(commitFailure.wasAborted(), true);

const stagingFailure = createMemoryAdapter(original, { failAt: 'inventory' });
await assert.rejects(
  executeAtomicSaveReplacement({ characters: 'after-character', inventory: null }, stagingFailure),
  /injected staging failure/,
);
assert.deepEqual(Object.fromEntries(stagingFailure.state), original, 'staging failure must not publish partial keys');
assert.equal(stagingFailure.wasAborted(), true);

const source = fs.readFileSync(path.join(import.meta.dirname, '../services/persistentStorage.ts'), 'utf8');
const atomicBlock = source.slice(source.indexOf('async function idbWriteManyAtomic'), source.indexOf('/** Zustand persist'));
assert.match(atomicBlock, /createIndexedDbSaveReplacementAdapter\(db, STORE, tombstoneKey\)/);
assert.match(atomicBlock, /executeAtomicSaveReplacement\(entries, adapter\)/);
assert.ok(atomicBlock.indexOf('await executeAtomicSaveReplacement') < atomicBlock.indexOf('localStorage.setItem'), 'non-authoritative mirrors must happen only after IndexedDB commit');
assert.doesNotMatch(atomicBlock, /localStorage\.setItem\([^\n]*\);\s*throw/, 'no localStorage fallback may be treated as a successful commit');
const adapterSource = fs.readFileSync(path.join(import.meta.dirname, '../domain/indexedDbSaveReplacementAdapter.ts'), 'utf8');
assert.match(adapterSource, /await completion\.then\(\(\) => undefined, \(\) => undefined\)/, 'IndexedDB abort must await its terminal transaction event');
assert.match(adapterSource, /tx\.onabort = \(\) => \{ settled = true;/);
console.log('V20.57.2 atomic save replacement failure-injection tests passed');
