import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { buildCombatRoundSnapshot } = require('../.test-build/domain/combatSnapshot.js');
const { resolveCombatRound } = require('../.test-build/domain/combatRoundRules.js');

const fighter = (id, overrides = {}) => ({
  characterId: id, name: id, lifeStatus: 'alive', combatStatus: 'active',
  combatStats: { totalExternalHealth: 100, totalInternalHealth: 100, totalHitRate: 95, totalDodgeRate: 0,
    totalPhysicalDamage: 40, totalEnergyDamage: 60, totalMentalDamage: 80,
    totalExternalDamageReduction: 0, totalInternalDamageReduction: 0 },
  combatResources: { currentExternalHealth: 100, currentInternalHealth: 100 },
  combatSession: { id: 'a::b', opponentCharacterId: id === 'a' ? 'b' : 'a', turn: 0, startedAtHours: 0, status: 'active' },
  ...overrides,
});
const a = fighter('a'); const b = fighter('b');
const snap = buildCombatRoundSnapshot({ attacker: a, defender: b });
const baseInput = { commandId: 'v318-basic', attacker: snap.attacker, defender: snap.defender,
  attackerEffects: [], defenderEffects: [], defenderAction: 'none' };
const basic = resolveCombatRound(baseInput);
assert.equal(basic.abilityId, undefined);
assert.equal(basic.attack.damageType, '物理伤害');
assert.equal(basic.attack.rawDamage, 40);
assert.equal(basic.defenderResources.currentExternalHealth, 60, 'legacy no-ability physical path remains intact');

const physicalAbility = { id: 'ability:physical', name: '拳法', category: 'combat', subCategory: '徒手', damageMode: 'physical', effectProfile: {}, elementalAffinity: [] };
const physical = resolveCombatRound({ ...baseInput, commandId: 'v318-skill-physical', ability: physicalAbility });
assert.equal(physical.abilityId, physicalAbility.id);
assert.equal(physical.abilityAttack.channel, 'physical');
assert.equal(physical.abilityAttack.damage, 40);
assert.equal(physical.defenderResources.currentExternalHealth, 60);

const energyAbility = { id: 'ability:energy', name: '火元斩', category: 'combat', subCategory: '元素攻防', damageMode: 'energy', effectProfile: {}, elementalAffinity: ['火'] };
const energy = resolveCombatRound({ ...baseInput, commandId: 'v318-skill-energy', ability: energyAbility });
assert.equal(energy.abilityAttack.channel, 'elemental_energy');
assert.equal(energy.defenderResources.currentInternalHealth, 40);
assert.equal(energy.defenderResources.currentExternalHealth, 100);

const hybridAbility = { id: 'ability:hybrid', name: '混元斩', category: 'technique', subCategory: '杀法', damageMode: 'dual', effectProfile: { physicalRatio: 0.25, energyRatio: 0.75 }, elementalAffinity: [] };
const hybrid = resolveCombatRound({ ...baseInput, commandId: 'v318-skill-hybrid', ability: hybridAbility });
assert.equal(hybrid.abilityAttack.channel, 'hybrid');
assert.equal(hybrid.abilityAttack.components.length, 2);
assert.equal(hybrid.abilityAttack.damage, 55);
assert.throws(() => resolveCombatRound({ ...baseInput, commandId: 'v318-utility', ability: { ...physicalAbility, subCategory: '身法', damageMode: undefined } }), /非攻击能力/u);

const source = readFileSync(new URL('../services/combatService.ts', import.meta.url), 'utf8');
assert.match(source, /executeAuthoritativeMutation/u, 'ability cost and round must share the existing authoritative transaction');
assert.doesNotMatch(source, /useAbility\s*\(/u, 'combat must not nest the independent ability-use transaction');
assert.match(source, /validateAbilityUse/u);
assert.match(source, /validateAbilityLearning/u);
assert.match(source, /validateAbilitySlot/u, 'combat revalidates the authoritative skill slot and uniqueness');
assert.match(source, /remainingSkillEnergy/u);
assert.match(source, /updatedAttackerSkills/u, 'skill uses/cooldown and energy are committed with the combat round');
assert.match(source, /readbackAbility\.uses/u);
assert.match(source, /currentExternalHealth !== expected\.resources\.currentExternalHealth/u, 'combat readback compares authoritative HP fields while preserving skill-energy projection');
assert.match(source, /同一 commandId 不得替换战斗能力/u);
console.log('V20.68 ability combat round: channel resolution, hybrid aggregation, utility fail-closed and legacy physical parity passed.');
