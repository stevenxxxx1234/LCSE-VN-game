import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { resolveCombatSessionOutcome, isCombatSessionTerminal } = require('../.test-build/domain/combatSessionRules.js');
const { resolveCombatRound } = require('../.test-build/domain/combatRoundRules.js');
const ids = { attackerCharacterId: 'fighter-a', defenderCharacterId: 'fighter-b' };

assert.deepEqual(resolveCombatSessionOutcome({ ...ids, attackerDefeated: false, defenderDefeated: false, winnerCharacterId: null }),
  { attackerStatus: 'active', defenderStatus: 'active', terminal: false, outcome: 'ongoing' });
assert.deepEqual(resolveCombatSessionOutcome({ ...ids, attackerDefeated: false, defenderDefeated: true, winnerCharacterId: 'fighter-a' }),
  { attackerStatus: 'won', defenderStatus: 'lost', terminal: true, outcome: 'attacker_won' });
assert.deepEqual(resolveCombatSessionOutcome({ ...ids, attackerDefeated: true, defenderDefeated: false, winnerCharacterId: 'fighter-b' }),
  { attackerStatus: 'lost', defenderStatus: 'won', terminal: true, outcome: 'defender_won' });
assert.deepEqual(resolveCombatSessionOutcome({ ...ids, attackerDefeated: true, defenderDefeated: true, winnerCharacterId: null }),
  { attackerStatus: 'draw', defenderStatus: 'draw', terminal: true, outcome: 'mutual_defeat' });
assert.equal(isCombatSessionTerminal('draw'), true);
assert.equal(isCombatSessionTerminal('escaped'), true);
assert.equal(isCombatSessionTerminal('active'), false);

// End-to-end domain fixture: both combatants are defeated by opening bleed ticks.
const fighter = id => ({ characterId: id, name: id, lifeStatus: 'alive', combatStatus: 'active',
  combatStats: { totalExternalHealth: 10, totalInternalHealth: 10, totalHitRate: 95, totalDodgeRate: 0,
    totalPhysicalDamage: 1, totalEnergyDamage: 1, totalMentalDamage: 1,
    totalExternalDamageReduction: 0, totalInternalDamageReduction: 0 },
  combatResources: { currentExternalHealth: 1, currentInternalHealth: 10 },
  combatSession: { turn: 0 }, });
const mutualRound = resolveCombatRound({ commandId: 'v320-mutual-opening-defeat', attacker: fighter('fighter-a'), defender: fighter('fighter-b'),
  attackerEffects: [{ id: 'bleed-a', type: 'bleeding', remainingTurns: 1, magnitude: 2 }],
  defenderEffects: [{ id: 'bleed-b', type: 'bleeding', remainingTurns: 1, magnitude: 2 }], defenderAction: 'none' });
assert.equal(mutualRound.attackerDefeated, true);
assert.equal(mutualRound.defenderDefeated, true);
assert.equal(mutualRound.winnerCharacterId, null);
assert.equal(resolveCombatSessionOutcome({ ...ids, attackerDefeated: mutualRound.attackerDefeated,
  defenderDefeated: mutualRound.defenderDefeated, winnerCharacterId: mutualRound.winnerCharacterId }).outcome, 'mutual_defeat');
assert.throws(() => resolveCombatSessionOutcome({ ...ids, attackerDefeated: true, defenderDefeated: true, winnerCharacterId: 'fighter-a' }), /不得指定单方胜者/u);
assert.throws(() => resolveCombatSessionOutcome({ ...ids, attackerDefeated: true, defenderDefeated: false, winnerCharacterId: 'fighter-a' }), /胜者必须是防守方/u);
assert.throws(() => resolveCombatSessionOutcome({ ...ids, attackerDefeated: false, defenderDefeated: false, winnerCharacterId: 'fighter-a' }), /不得提前指定胜者/u);
assert.throws(() => resolveCombatSessionOutcome({ ...ids, defenderCharacterId: 'fighter-a', attackerDefeated: false, defenderDefeated: false, winnerCharacterId: null }), /两个不同的稳定角色 ID/u);

const service = readFileSync(new URL('../services/combatService.ts', import.meta.url), 'utf8');
const store = readFileSync(new URL('../stores/useCharacterStore.ts', import.meta.url), 'utf8');
const ui = readFileSync(new URL('../components/CharacterScreen.tsx', import.meta.url), 'utf8');
assert.match(service, /resolveCombatSessionOutcome\(/u, 'combat service must derive session terminal status from authoritative round facts');
assert.match(service, /const statusA = lifecycle\.attackerStatus/u);
assert.match(service, /const statusD = lifecycle\.defenderStatus/u);
assert.match(store, /'active', 'won', 'lost', 'draw', 'escaped'/u, 'save sanitizer must preserve the explicit draw terminal status');
assert.match(ui, /双方同时失去战斗能力，战斗以平局结束/u, 'player-facing result must distinguish mutual defeat from ongoing combat');
console.log('V20.68.4 combat session lifecycle: ongoing, victory, defeat, mutual-draw, invalid terminal facts, save compatibility and UI projection passed.');
