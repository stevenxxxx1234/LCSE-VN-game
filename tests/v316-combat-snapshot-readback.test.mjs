import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { buildCombatRoundSnapshot } = require('../.test-build/domain/combatSnapshot.js');
const { resolveCombatRound } = require('../.test-build/domain/combatRoundRules.js');

const fighter = (id, overrides = {}) => ({
  characterId: id, name: id, lifeStatus: 'alive', combatStatus: 'active',
  combatStats: {
    totalExternalHealth: 100, totalInternalHealth: 100, totalHitRate: 90, totalDodgeRate: 5,
    totalPhysicalDamage: 25, totalEnergyDamage: 60, totalMentalDamage: 70,
    totalExternalDamageReduction: 25, totalInternalDamageReduction: 40,
  },
  combatResources: { currentExternalHealth: 100, currentInternalHealth: 80 },
  combatSession: { id: 'a::b', opponentCharacterId: 'other', turn: 3, startedAtHours: 12, status: 'active' },
  ...overrides,
});

const attacker = fighter('a');
const defender = fighter('b', { combatSession: { id: 'a::b', opponentCharacterId: 'a', turn: 3, startedAtHours: 12, status: 'active' } });
const snapshot = buildCombatRoundSnapshot({ attacker, defender });
attacker.combatStats.totalPhysicalDamage = 999;
attacker.combatResources.currentExternalHealth = 1;
assert.equal(snapshot.attacker.combatStats.totalPhysicalDamage, 25, 'snapshot must detach the rule inputs from live Store objects');
assert.equal(snapshot.attacker.combatResources.currentExternalHealth, 100);

const roundInput = {
  commandId: 'golden:combat:round:4', attacker: snapshot.attacker, defender: snapshot.defender,
  attackerEffects: snapshot.attackerEffects, defenderEffects: snapshot.defenderEffects, defenderAction: 'none',
};
const first = resolveCombatRound(roundInput);
const second = resolveCombatRound(roundInput);
assert.deepEqual(first, second, 'identical immutable snapshots and command IDs must produce identical results');
assert.equal(first.turn, 4);
assert.equal(first.attack.damageType, '物理伤害');
assert.equal(first.attack.hitChance, 85);
assert.equal(first.attack.rawDamage, 25);
assert.equal(first.attack.damage, 20, 'existing diminishing-return defense formula must remain unchanged');
assert.equal(first.defenderResources.currentExternalHealth, 80);
assert.equal(first.defenderResources.currentInternalHealth, 80, 'basic physical attacks must not drain internal health');

assert.throws(() => buildCombatRoundSnapshot({ attacker: fighter('same'), defender: fighter('same') }), /不同的稳定角色 ID/u);
assert.throws(() => buildCombatRoundSnapshot({ attacker: fighter('bad', { combatStats: { ...fighter('bad').combatStats, totalHitRate: Number.NaN } }), defender: fighter('ok') }), /totalHitRate/u);
assert.throws(() => buildCombatRoundSnapshot({ attacker: fighter(''), defender: fighter('ok') }), /CharacterId/u);

const service = readFileSync(new URL('../services/combatService.ts', import.meta.url), 'utf8');
assert.match(service, /buildCombatRoundSnapshot/u, 'service must resolve from a detached authoritative snapshot');
assert.match(service, /Independent authoritative readback/u, 'service must independently read back both combatants');
assert.match(service, /JSON\.stringify\(character\.combatSession\)/u, 'session and replay evidence must be included in postcondition verification');
const authority = readFileSync(new URL('../services/authoritativeMutation.ts', import.meta.url), 'utf8');
assert.match(authority, /getCompletedResult/u, 'authoritative command idempotency preflight must remain present');

console.log('V20.68 combat snapshot, deterministic golden vector and authoritative readback guards passed.');
