import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
const domain = readFileSync(new URL('../domain/structureContractSnapshot.ts', import.meta.url), 'utf8');
const view = readFileSync(new URL('../domain/structureContractView.ts', import.meta.url), 'utf8');
const identity = readFileSync(new URL('../domain/identityContracts.ts', import.meta.url), 'utf8');
const service = readFileSync(new URL('../services/structureContractSnapshotService.ts', import.meta.url), 'utf8');
const sourceRoot = new URL('..', import.meta.url).pathname;
function walk(dir) { return readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]); }
const liveConsumers = walk(sourceRoot).filter(file => /\.tsx?$/.test(file) && !file.endsWith('structureContractSnapshotService.ts'))
  .filter(file => /captureLiveStructureContractSnapshot/.test(readFileSync(file, 'utf8')));
assert.deepEqual(liveConsumers, [], 'live diagnostic snapshot must not be wired into gameplay or authorization');
assert.match(domain, /map\(\(\[storeKey, edge\]\) => \(\{ \.\.\.edge, storeKey \}\)\)/, 'capture must retain the map key as a separate field');
assert.doesNotMatch(domain, /id:\s*edge\.id\s*\|\|\s*storeKey/, 'capture must not fill absent payload id from store key');
assert.match(identity, /RELATIONSHIP_STORE_KEY_MISMATCH/);
assert.match(identity, /RELATIONSHIP_EDGE_ID_MISSING/);
assert.match(view, /registeredIdentity/);
assert.match(view, /schemaConformity/);
assert.match(view, /instanceContinuity/);
assert.match(view, /schemaVersion\/entityVersion/);
assert.match(view, /lifecycle\/provenance history/);
assert.match(service, /diagnostic evidence only/);
assert.doesNotMatch(service, /executeAuthoritativeMutation|dispatchGameAction|setState\s*\(/, 'live snapshot service must remain read-only and disconnected from gameplay authorization');
console.log('V20.58.5 identity evidence source guards passed (separate relation key/payload ID; deferred unsupported evidence; no gameplay wiring/callers).');
