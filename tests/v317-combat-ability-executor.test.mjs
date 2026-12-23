import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { resolveCombatAbilityAttack } = require('../.test-build/domain/combatAbilityExecutor.js');

const fighter = (id, overrides = {}) => ({
  characterId: id, name: id, lifeStatus: 'alive', combatStatus: 'active',
  combatStats: { totalExternalHealth: 100, totalInternalHealth: 100, totalHitRate: 95, totalDodgeRate: 0,
    totalPhysicalDamage: 40, totalEnergyDamage: 60, totalMentalDamage: 80,
    totalExternalDamageReduction: 0, totalInternalDamageReduction: 0 },
  combatResources: { currentExternalHealth: 100, currentInternalHealth: 100 }, ...overrides,
});
const attacker = fighter('actor');
const defender = fighter('target');
const ability = (overrides = {}) => ({ id: 'ability:1', name: '测试战技', category: 'combat', subCategory: '兵器',
  damageMode: 'physical', elementalAffinity: [], effectProfile: {}, ...overrides });

const physical = resolveCombatAbilityAttack({ commandId: 'p1', ability: ability(), attacker, defender });
assert.equal(physical.channel, 'physical');
assert.equal(physical.components[0].damageType, '物理伤害');
assert.equal(physical.resources.currentExternalHealth, 60);

const elemental = resolveCombatAbilityAttack({ commandId: 'e1', ability: ability({ subCategory: '元素攻防', damageMode: 'energy', elementalAffinity: ['火'] }), attacker, defender });
assert.equal(elemental.channel, 'elemental_energy');
assert.equal(elemental.components[0].damageType, '能量伤害');
assert.equal(elemental.resources.currentInternalHealth, 40);

const pure = resolveCombatAbilityAttack({ commandId: 'e2', ability: ability({ category: 'technique', subCategory: '杀法', damageMode: 'energy' }), attacker, defender });
assert.equal(pure.channel, 'pure_energy');
assert.equal(pure.damage, 60);

const mental = resolveCombatAbilityAttack({ commandId: 'mental0', ability: ability({ category: 'combat', subCategory: '精神攻防', damageMode: 'energy' }), attacker, defender });
assert.equal(mental.channel, 'mental');
assert.equal(mental.components[0].damageType, '精神伤害');
assert.equal(mental.damage, 80);

const utility = resolveCombatAbilityAttack({ commandId: 'u1', ability: ability({ subCategory: '身法', damageMode: undefined }), attacker, defender });
assert.equal(utility.outcome, 'non_attack');
assert.equal(utility.damage, 0);
assert.equal(utility.components.length, 0);

const hybridAbility = ability({ category: 'technique', subCategory: '杀法', damageMode: 'dual',
  effectProfile: { physicalRatio: 0.25, energyRatio: 0.75 } });
const hybrid = resolveCombatAbilityAttack({ commandId: 'hybrid2', ability: hybridAbility, attacker, defender });
assert.equal(hybrid.channel, 'hybrid');
assert.equal(hybrid.components.length, 2);
assert.equal(hybrid.damage, 55, 'hybrid damage uses both existing channel-specific defense paths');
assert.throws(() => resolveCombatAbilityAttack({ commandId: 'h2', ability: ability({ category: 'technique', subCategory: '杀法', damageMode: 'dual' }), attacker, defender }), /physicalRatio/u);
assert.throws(() => resolveCombatAbilityAttack({ commandId: 'h3', ability: ability({ category: 'technique', subCategory: '杀法', damageMode: 'dual', effectProfile: { physicalRatio: 0.8, energyRatio: 0.8 } }), attacker, defender }), /总和为 1/u);
assert.throws(() => resolveCombatAbilityAttack({ commandId: 'x1', ability: ability({ category: 'secret_art', subCategory: '爆发绝招' }), attacker, defender }), /尚未配置/u);
assert.throws(() => resolveCombatAbilityAttack({ commandId: 'x2', ability: ability(), attacker, defender: attacker }), /自己/u);
assert.throws(() => resolveCombatAbilityAttack({ commandId: 'x3', ability: ability(), attacker: fighter('deceased', { lifeStatus: 'deceased' }), defender }), /已故/u);

console.log('V20.68 deterministic ability channel executor: physical, elemental, pure-energy, mental, utility, hybrid and fail-closed tests passed.');
