import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { assertCombatSessionPairConsistency } = require('../.test-build/domain/combatSessionRules.js');
const result = { commandId: 'cmd-1', turn: 3, attackerDefeated: false, defenderDefeated: true, winnerCharacterId: 'fighter-a' };
const a = { id: 'fighter-a::fighter-b', opponentCharacterId: 'fighter-b', turn: 3, status: 'won', lastCommandId: 'cmd-1', lastRoundResult: result };
const d = { id: 'fighter-a::fighter-b', opponentCharacterId: 'fighter-a', turn: 3, status: 'lost', lastCommandId: 'cmd-1', lastRoundResult: result };
assert.doesNotThrow(() => assertCombatSessionPairConsistency({ attackerCharacterId: 'fighter-a', defenderCharacterId: 'fighter-b', attackerSession: a, defenderSession: d }));
const validPairs = [['active','active'],['won','lost'],['lost','won'],['draw','draw'],['escaped','won'],['won','escaped']];
for (const [as, ds] of validPairs) assert.doesNotThrow(() => assertCombatSessionPairConsistency({ attackerCharacterId:'fighter-a', defenderCharacterId:'fighter-b', attackerSession:{...a,status:as}, defenderSession:{...d,status:ds} }));
const rejects = [
  [{...a,id:'other'}, d],
  [a, {...d,opponentCharacterId:'fighter-c'}],
  [{...a,turn:4}, d],
  [{...a,lastCommandId:'cmd-2'}, d],
  [{...a,lastRoundResult:{...result,turn:99}}, d],
  [{...a,status:'draw'}, {...d,status:'lost'}],
  [{...a,status:'active'}, {...d,status:'won'}],
  [{...a,intent:'sparring'}, {...d,intent:'standard'}],
];
for (const [attackerSession, defenderSession] of rejects) assert.throws(() => assertCombatSessionPairConsistency({ attackerCharacterId:'fighter-a', defenderCharacterId:'fighter-b', attackerSession, defenderSession }));
const service = readFileSync(new URL('../services/combatService.ts', import.meta.url), 'utf8');
assert.match(service, /assertCombatSessionPairConsistency\(/u);
assert.match(service, /Cross-entity invariant[\s\S]*paired encounter[\s\S]*transaction/u);
console.log('V20.68.5 combat paired-session consistency: identity, turn, command, result, symmetric and complementary terminal statuses passed.');
