import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { executeAtomicSaveReplacement } = require('../.test-build/domain/atomicSaveReplacement.js');

let releaseAbort;
let abortStarted = false;
let operationSettled = false;
const adapter = {
  begin() {
    return {
      put() { throw new Error('injected synchronous request failure'); },
      delete() {},
      async commit() {},
      async abort() {
        abortStarted = true;
        await new Promise(resolve => { releaseAbort = resolve; });
      },
    };
  },
};
const operation = executeAtomicSaveReplacement({ key: 'new' }, adapter)
  .catch(error => { operationSettled = true; throw error; });
await Promise.resolve();
await Promise.resolve();
assert.equal(abortStarted, true, 'abort must begin after staging failure');
assert.equal(operationSettled, false, 'operation must remain pending while abort is unresolved');
releaseAbort();
await assert.rejects(operation, /injected synchronous request failure/);
assert.equal(operationSettled, true, 'operation may settle after abort completion');
console.log('V20.57.3 abort terminal-wait ordering tests passed');
