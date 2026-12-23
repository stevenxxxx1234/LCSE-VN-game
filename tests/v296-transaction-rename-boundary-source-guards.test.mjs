import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const journal = read('services/domainEventJournal.ts');
const storage = read('services/persistentStorage.ts');
const transaction = read('services/turnTransaction.ts');
const action = read('services/actionHandler.ts');
const characterStore = read('stores/useCharacterStore.ts');
const projection = read('domain/relationshipProjection.ts');

// Event journal: serialized full-snapshot writes, retained failure state, explicit flush barrier.
assert.match(journal, /let writeQueue: Promise<void> = Promise\.resolve\(\)/);
assert.match(journal, /const task = writeQueue\.then\(async \(\) =>/);
assert.match(journal, /const envelope = \{ schemaVersion: 1, events \}/);
assert.match(journal, /pendingPersistenceWrites \+= 1/,
  'Every queued journal persistence write must be visible to read-only readiness checks');
assert.match(journal, /const tracked = task\.finally\(\(\) => \{ pendingPersistenceWrites = Math\.max\(0, pendingPersistenceWrites - 1\); \}\)/,
  'Pending write accounting must settle on both success and failure');
assert.match(journal, /writeQueue = tracked\.catch\(error => \{ lastPersistenceError = error; \}\)/,
  'The serialized queue must retain persistence failures after tracked settlement');
assert.match(journal, /pendingPersistenceWrites === 0/,
  'Journal readiness must remain false while a persistence write is outstanding');
assert.match(journal, /await writeQueue;[\s\S]*?if \(lastPersistenceError\)/);
assert.match(journal, /await idbStorage\.setItem\(DOMAIN_EVENT_JOURNAL_STORAGE_KEY/);
assert.match(storage, /IndexedDB set failed; a localStorage mirror will be attempted/);
assert.match(storage, /拒绝将非权威 localStorage 镜像视为已提交/);

// Commit ordering: domain writes and pending journal are flushed before snapshot commit;
// journal's committed status is the final commit marker.
const commitStart = transaction.indexOf('export async function commitTurnTransaction');
const commitEnd = transaction.indexOf('export async function discardCommittedTurnSnapshot', commitStart);
assert.ok(commitStart >= 0 && commitEnd > commitStart);
const commit = transaction.slice(commitStart, commitEnd);
const commitTokens = [
  'await flushPendingStorageWrites()',
  'await flushDomainEventJournal()',
  "updateSnapshotStatus(id, 'committed')",
  'await persistTurnHistoryNow()',
  "setDomainEventTransactionStatus(id, 'committed')",
  'await flushDomainEventJournal()',
];
const order = [];
let cursor = 0;
for (const token of commitTokens) {
  const index = commit.indexOf(token, cursor);
  assert.ok(index >= 0, `missing or reordered commit step: ${token}`);
  order.push(index);
  cursor = index + token.length;
}
assert.deepEqual(order, [...order].sort((a, b) => a - b), 'commit barrier and marker order must remain stable');

// Rollback/restart: restore authoritative snapshot before event demotion; keep recovery point
// until persistence completes; boot reconciliation distinguishes committed vs restoring.
const rollbackStart = transaction.indexOf('export async function rollbackTurnTransaction');
const rollbackEnd = transaction.indexOf('export async function restoreLatestTurnSnapshot', rollbackStart);
const rollback = transaction.slice(rollbackStart, rollbackEnd);
assert.match(rollback, /await applySnapshot\(snapshot\)[\s\S]*?setDomainEventTransactionStatus\(id, 'rolled_back'\)/);
assert.match(rollback, /if \(!useTurnHistoryStore\.getState\(\)\.snapshots\.some\(item => item\.id === id\)\)[\s\S]*?setAuthoritativeWriteContext\(null\)/);
const recoveryStart = transaction.indexOf('export async function recoverInterruptedTurnTransaction');
const recovery = transaction.slice(recoveryStart);
assert.match(recovery, /status === 'pending' \|\| item\.status === 'restoring'/);
assert.match(recovery, /setDomainEventTransactionStatus\(interrupted\.id, 'rolled_back'\)/);
assert.match(recovery, /reconcileDomainEventTransactions\(statuses\)/);

// Rename lifecycle: resolve by stable ID, recheck stale display name, update projections,
// re-key edges in the same parent mutation, and never globally reconcile away Edge-only facts.
const renameStart = action.indexOf('export async function renameCharacter');
const renameEnd = action.indexOf('export async function renameItem', renameStart);
assert.ok(renameStart >= 0 && renameEnd > renameStart);
const rename = action.slice(renameStart, renameEnd);
assert.match(rename, /commandType: 'character\.rename'/);
assert.match(rename, /find\(character => \(character\.characterId \|\| character\.name\) === \(initial\.characterId \|\| initial\.name\)\)/);
assert.match(rename, /liveTarget\.name !== oldName/);
assert.match(rename, /character\.affinities\.map\(record => record\.targetName === oldName[\s\S]*?targetName: newName/);
assert.match(rename, /character\.relationships\.map\(record => record\.with === oldName[\s\S]*?with: newName/);
assert.match(rename, /renameRelationEdgeEndpoints\(relationState\.edges, oldName, newName\)/);
assert.match(rename, /current\._internal_renameCharacter\(oldName, newName\)/);
assert.match(rename, /Rename is an endpoint re-key, not a relationship-source adjudication/);
assert.doesNotMatch(rename, /synchronizeRelationEdgesFromCharacters\s*\(/);
assert.match(characterStore, /const targetId = charData\.characterId \|\| oldName/);
assert.match(characterStore, /name: canonicalNewName, entityVersion: \(charData\.entityVersion \|\| 0\) \+ 1/);
assert.match(projection, /const \[a, b\] = \[renamedA, renamedB\]\.sort\(\)/);
assert.match(projection, /aToB: directionUnchanged \? edge\.aToB : edge\.bToA/);
assert.match(projection, /bToA: directionUnchanged \? edge\.bToA : edge\.aToB/);

console.log('V20.61.21 transaction/journal/rename source-boundary guards passed (static contracts only; no IndexedDB E2E)');
