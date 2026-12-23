import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { LCSE_DOMAIN_CAPABILITY_CATALOG } = require('../.test-build/domain/lcse/capabilityCatalog.js');
const { getLcseCrossDomainSourceReadiness, validateLcseCrossDomainSourceReadiness } = require('../.test-build/domain/lcse/domainOperationReadiness.js');
const { TRUSTED_DOMAIN_OPERATION_REGISTRY } = require('../.test-build/domain/lcse/domainOperationRegistry.js');

const rows = getLcseCrossDomainSourceReadiness();
assert.equal(LCSE_DOMAIN_CAPABILITY_CATALOG.length, 17);
assert.equal(rows.length, 17);
assert.equal(new Set(rows.map(row => row.domainId)).size, 17);
assert.deepEqual(validateLcseCrossDomainSourceReadiness(), []);
assert.deepEqual(rows.filter(row => row.admission === 'SHADOW_ONLY_REGISTERED').map(row => row.domainId), ['profession']);
assert.deepEqual(rows.filter(row => row.admission === 'UNREGISTERED').map(row => row.domainId).sort(),
  LCSE_DOMAIN_CAPABILITY_CATALOG.map(row => row.domainId).filter(id => id !== 'profession').sort());
assert.deepEqual(TRUSTED_DOMAIN_OPERATION_REGISTRY.contracts.map(row => row.operationType), ['profession.hire']);
for (const row of rows) {
  assert.ok(row.sourceEvidence.length > 0, `${row.domainId} source map missing`);
  for (const source of row.sourceEvidence) assert.ok(fs.existsSync(path.join(root, source)), `${row.domainId} missing source evidence ${source}`);
  assert.ok(row.blockers.length > 0, `${row.domainId} readiness needs explicit residual blockers`);
  if (row.domainId !== 'profession') {
    assert.equal(row.admission, 'UNREGISTERED');
    assert.equal(row.registeredOperationTypes.length, 0);
  }
}
const map = Object.fromEntries(rows.map(row => [row.domainId, row]));
assert.equal(map['territory-map'].authorityStatus, 'NOT_ESTABLISHED', 'administrative hierarchy must not be misrepresented as spatial topology');
assert.equal(map.transport.readbackStatus, 'NOT_ESTABLISHED', 'route/travel/arrival authority must not be invented');
assert.ok(map['social-relationship'].blockers.some(item => /existing relationship authority/.test(item)));
assert.ok(map['quest-narrative'].blockers.some(item => /Narrative text/.test(item)));
console.log('V310 17-domain LCSE source-readiness crosswalk tests passed (1 operation shadow-registered; 16 explicitly unregistered).');
