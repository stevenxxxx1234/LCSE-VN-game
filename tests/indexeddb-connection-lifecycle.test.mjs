import assert from 'node:assert/strict';
import fs from 'node:fs';

const core = fs.readFileSync('services/indexedDbCore.ts', 'utf8');
const storage = fs.readFileSync('services/persistentStorage.ts', 'utf8');
for (const openFunction of ['openPersistentDatabase', 'openExistingPersistentDatabase']) {
  const start = core.indexOf(`export function ${openFunction}`);
  assert.notEqual(start, -1, `${openFunction} exists`);
  const end = core.indexOf('\n}', start) + 2;
  assert.match(core.slice(start, end), /db\.onversionchange\s*=\s*\(\)\s*=>\s*db\.close\(\)/,
    `${openFunction} closes stale connections during version change or deletion`);
}
for (const [fn, next] of [
  ['async function idbGet(', 'async function idbSet('],
  ['async function idbSet(', 'async function idbDel('],
  ['async function idbDel(', 'async function idbWriteManyAtomic('],
  ['async function idbWriteManyAtomic(', '/** Zustand persist'],
]) {
  const start = storage.indexOf(fn);
  const end = storage.indexOf(next, start + fn.length);
  assert.ok(start >= 0 && end > start, `${fn} region exists`);
  const body = storage.slice(start, end);
  assert.match(body, /finally\s*\{[\s\S]*?db\??\.close\(\)/,
    `${fn} closes its database handle after the transaction settles`);
}
assert.match(storage, /拒绝将非权威 localStorage 镜像视为已提交/,
  'Connection cleanup must not weaken authoritative IndexedDB commit semantics');
console.log('IndexedDB connection lifecycle guards passed');
