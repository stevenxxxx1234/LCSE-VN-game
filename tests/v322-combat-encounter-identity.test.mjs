import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { resolveCombatEncounterId } = require('../.test-build/domain/combatSessionRules.js');
const activeA = { id:'legacy-pair-id', opponentCharacterId:'b', turn:8, status:'active' };
const activeB = { id:'legacy-pair-id', opponentCharacterId:'a', turn:8, status:'active' };
assert.equal(resolveCombatEncounterId({ attackerCharacterId:'a', defenderCharacterId:'b', attackerSession:activeA, defenderSession:activeB, newEncounterId:'new-1' }), 'legacy-pair-id');
for (const status of ['won','lost','draw','escaped']) {
  const id = resolveCombatEncounterId({ attackerCharacterId:'a', defenderCharacterId:'b', attackerSession:{...activeA,status}, defenderSession:{...activeB,status}, newEncounterId:`new-${status}` });
  assert.equal(id, `new-${status}`);
  assert.notEqual(id, activeA.id);
}
assert.equal(resolveCombatEncounterId({ attackerCharacterId:'a', defenderCharacterId:'b', newEncounterId:'first' }), 'first');
assert.throws(() => resolveCombatEncounterId({ attackerCharacterId:'a', defenderCharacterId:'b', attackerSession:activeA, newEncounterId:'half-active' }));
assert.throws(() => resolveCombatEncounterId({ attackerCharacterId:'a', defenderCharacterId:'b', attackerSession:activeA, defenderSession:{...activeB,id:'other'}, newEncounterId:'mismatch' }));
assert.throws(() => resolveCombatEncounterId({ attackerCharacterId:'a', defenderCharacterId:'b', attackerSession:{...activeA,id:''}, defenderSession:{...activeB,id:''}, newEncounterId:'empty-active-id' }));
assert.throws(() => resolveCombatEncounterId({ attackerCharacterId:'a', defenderCharacterId:'b', newEncounterId:'' }));
const service = readFileSync(new URL('../services/combatService.ts', import.meta.url), 'utf8');
assert.match(service, /resolveCombatEncounterId\(/u);
assert.match(service, /command executor handles replay before mutation/u);
assert.match(service, /terminal\/absent prior session is not the new encounter's turn clock/u);
console.log('V20.68.6 encounter identity: active encounter continuity, fresh identity after terminal state, legacy active compatibility and corrupt-pair fail-closed passed.');
