import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collectIdentityDriftSnapshot } from '../.test-build/domain/identityDriftSnapshot.js';

const characters = [{ characterId: 'char_12345678', name: '甲', location: { countryName: '国', cityName: '城' } }];
const countries = [{ id: 'country-1', name: '国', cities: [{ id: 'city-1', name: '城', factions: [] }] }];
const edges = {};
let version = 17;
let busy = false;
const readers = {
  isTransactionBusy: () => busy,
  getWorldVersion: () => version,
  readCharacters: () => characters,
  readCountries: () => countries,
  readRelationshipEdges: () => edges,
  now: () => new Date('2026-12-12T12:00:00.000Z'),
};

const valid = collectIdentityDriftSnapshot(readers);
assert.equal(valid.metadata.consistency, 'CONSISTENT');
assert.equal(valid.metadata.transactionState, 'IDLE');
assert.equal(valid.metadata.worldVersion, 17);
assert.equal(valid.metadata.worldVersionAfter, 17);
assert.deepEqual(valid.metadata.domains, {
  characters: { status: 'SUCCESS' }, world: { status: 'SUCCESS' }, relationships: { status: 'SUCCESS' },
});
assert.equal(valid.audit.status, 'VALID');
assert.deepEqual(valid.input.characters, characters);
assert.equal(valid.report.includes('char_12345678'), false, 'export report must not embed raw character snapshot data');
assert.match(valid.report, /"collectedAt": "2026-12-12T12:00:00.000Z"/);

// A transaction reservation/active transaction blocks every domain read.
let reads = 0;
busy = true;
const blocked = collectIdentityDriftSnapshot({ ...readers,
  readCharacters: () => { reads++; return characters; },
  readCountries: () => { reads++; return countries; },
  readRelationshipEdges: () => { reads++; return edges; },
});
assert.equal(reads, 0);
assert.equal(blocked.metadata.consistency, 'INCOMPLETE');
assert.equal(blocked.metadata.transactionState, 'BUSY');
assert.equal(blocked.audit.status, 'INCOMPLETE');
busy = false;

// A domain read failure is isolated and cannot be reported as a complete audit.
const failed = collectIdentityDriftSnapshot({ ...readers, readCountries: () => { throw new Error('world read failed'); } });
assert.equal(failed.metadata.domains.characters.status, 'SUCCESS');
assert.equal(failed.metadata.domains.world.status, 'FAILED');
assert.equal(failed.metadata.domains.relationships.status, 'SUCCESS');
assert.equal(failed.metadata.consistency, 'INCOMPLETE');
assert.equal(failed.audit.status, 'INCOMPLETE');
assert.ok(failed.audit.diagnostics.some(row => row.code === 'DRIFT_DOMAIN_NOT_PROVIDED' && row.domain === 'snapshot'));

// Version drift during collection invalidates the snapshot even if all reads succeed.
let versionReads = 0;
const mismatched = collectIdentityDriftSnapshot({ ...readers, getWorldVersion: () => ++versionReads === 1 ? 17 : 18 });
assert.equal(mismatched.metadata.worldVersion, 17);
assert.equal(mismatched.metadata.worldVersionAfter, 18);
assert.equal(mismatched.metadata.consistency, 'INCOMPLETE');
assert.equal(mismatched.audit.status, 'INCOMPLETE');

// Relationship read failures and lifecycle/version probe failures are explicit evidence gaps.
const relationshipFailed = collectIdentityDriftSnapshot({ ...readers, readRelationshipEdges: () => { throw new Error('relation read failed'); } });
assert.equal(relationshipFailed.metadata.domains.relationships.status, 'FAILED');
assert.equal(relationshipFailed.metadata.consistency, 'INCOMPLETE');
assert.equal(relationshipFailed.audit.status, 'INCOMPLETE');
const versionProbeFailed = collectIdentityDriftSnapshot({ ...readers, getWorldVersion: () => { throw new Error('version unavailable'); } });
assert.equal(versionProbeFailed.metadata.consistency, 'INCOMPLETE');
assert.match(versionProbeFailed.metadata.worldVersionError, /version unavailable/);
assert.match(versionProbeFailed.metadata.worldVersionAfterError, /version unavailable/);
const lifecycleProbeFailed = collectIdentityDriftSnapshot({ ...readers, isTransactionBusy: () => { throw new Error('transaction state unavailable'); } });
assert.equal(lifecycleProbeFailed.metadata.consistency, 'INCOMPLETE');
assert.equal(lifecycleProbeFailed.metadata.transactionState, 'BUSY');
assert.equal(lifecycleProbeFailed.metadata.domains.characters.status, 'FAILED');

// Returned audit data is detached from Store-owned arrays/objects.
const before = JSON.stringify({ characters, countries, edges });
const detached = collectIdentityDriftSnapshot(readers);
detached.audit.diagnostics.push({ severity: 'warning', code: 'DRIFT_DOMAIN_NOT_PROVIDED', domain: 'snapshot', message: 'test-only' });
detached.input.characters[0].name = '本地测试副本';
assert.equal(JSON.stringify({ characters, countries, edges }), before);

// Adapter is a read-only bridge; no Store setState or mutating Store action is allowed.
const service = readFileSync(new URL('../services/identityDriftSnapshotService.ts', import.meta.url), 'utf8');
assert.match(service, /useCharacterStore\.getState\(\)\.getAllCharacters\(\)/);
assert.match(service, /useWorldStore\.getState\(\)\.countries/);
assert.match(service, /useRelationStore\.getState\(\)\.edges/);
assert.match(service, /isTurnTransactionActive/);
assert.doesNotMatch(service, /\.setState\(|\._internal_|\.reset\(/);
const transaction = readFileSync(new URL('../services/turnTransaction.ts', import.meta.url), 'utf8');
assert.match(transaction, /export function isTurnTransactionActive\(\): boolean/);
console.log('V20.54 Stage2D read-only snapshot adapter passed');
