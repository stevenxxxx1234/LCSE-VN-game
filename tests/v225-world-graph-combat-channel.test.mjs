import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const world = require('../.test-build/domain/worldGraphRules.js');
const combat = require('../.test-build/domain/combatAbilityRules.js');
const types = require('../.test-build/types.js');
const roundRules = require('../.test-build/domain/combatRoundRules.js');

const input = [{ id: '', name: '北境', description: '', cities: [
  { id: '', name: '霜港', description: '', population: 100, factions: [
    { id: '', name: '北境守备军', tier: 2, description: '', leader: '', members: [], assets: {}, diplomacy: [] },
  ] },
] }];
const first = world.normalizeWorldGraphIds(input);
const second = world.normalizeWorldGraphIds(input);
assert.deepEqual(first, second, 'legacy identity assignment must be deterministic for the same ordered graph');
assert.match(first[0].id, /^legacy-country-/);
assert.match(first[0].cities[0].id, /^legacy-city-/);
assert.match(first[0].cities[0].factions[0].id, /^legacy-faction-/);
assert.equal(input[0].id, '', 'normalization must not mutate source save object');

const duplicateNames = world.normalizeWorldGraphIds([
  { id: '', name: '联邦', description: '', cities: [] },
  { id: '', name: '联邦', description: '', cities: [] },
]);
assert.notEqual(duplicateNames[0].id, duplicateNames[1].id, 'duplicate display names are allowed but never share identity');
assert.throws(() => world.normalizeWorldGraphIds([
  { id: 'country_same', name: '甲国', description: '', cities: [] },
  { id: 'country_same', name: '乙国', description: '', cities: [] },
]), /重复的country ID/u);
assert.throws(() => world.normalizeWorldGraphIds([
  { id: 'country_1', name: '甲国', description: '', cities: [
    { id: 'city_1', name: '甲城', description: '', population: 1, factions: [
      { id: 'faction_1', name: '甲组织' },
      { id: 'faction_1', name: '乙组织' },
    ] },
  ] },
]), /重复的faction ID/u);
assert.throws(() => world.normalizeWorldGraphIds([
  { id: 'country_1', name: '甲国', description: '', cities: [{ id: 'city_1', name: ' ', description: '', population: 1, factions: [] }] },
]), /城市名称不能为空/u);
assert.throws(() => world.normalizeWorldGraphIds([
  { id: 'country_1', name: '甲国', description: '', cities: [{ id: 'city_1', name: '甲城', description: '', population: -1, factions: [] }] },
]), /人口数值无效/u);

const ability = (overrides = {}) => ({
  id: 'ability_1', name: '测试能力', category: 'combat', subCategory: '兵器',
  damageMode: 'physical', elementalAffinity: [], effectProfile: {}, ...overrides,
});
let profile = combat.resolveCombatAbilityProfile(ability());
assert.equal(profile.channel, 'physical');
assert.deepEqual(profile.damageTypes, [types.DamageType.PHYSICAL]);

profile = combat.resolveCombatAbilityProfile(ability({ subCategory: '元素攻防', damageMode: 'energy', elementalAffinity: ['火', '雷'] }));
assert.equal(profile.channel, 'elemental_energy');
assert.deepEqual(profile.damageTypes, [types.DamageType.ENERGY]);
assert.match(profile.explanation, /火、雷/u);

profile = combat.resolveCombatAbilityProfile(ability({ subCategory: '元素攻防', damageMode: 'energy', elementalAffinity: [] }));
assert.equal(profile.channel, 'unresolved', 'element attack without affinity must fail closed');
assert.equal(profile.requiresConfiguration, true);

profile = combat.resolveCombatAbilityProfile(ability({ subCategory: '精神攻防', damageMode: 'energy' }));
assert.equal(profile.channel, 'mental', 'mental subtype must not be classified as generic energy');
assert.deepEqual(profile.damageTypes, [types.DamageType.MENTAL]);

profile = combat.resolveCombatAbilityProfile(ability({ subCategory: '身法', damageMode: undefined }));
assert.equal(profile.channel, 'utility');
assert.equal(profile.isAttack, false);

profile = combat.resolveCombatAbilityProfile(ability({ category: 'spirit_technique', subCategory: '精神攻击', damageMode: undefined }));
assert.equal(profile.channel, 'mental');

profile = combat.resolveCombatAbilityProfile(ability({ category: 'technique', subCategory: '杀法', damageMode: 'energy', elementalAffinity: ['水'] }));
assert.equal(profile.channel, 'elemental_energy');
profile = combat.resolveCombatAbilityProfile(ability({ category: 'technique', subCategory: '杀法', damageMode: 'energy', elementalAffinity: [] }));
assert.equal(profile.channel, 'pure_energy');
profile = combat.resolveCombatAbilityProfile(ability({ category: 'technique', subCategory: '杀法', damageMode: 'dual', elementalAffinity: ['风'] }));
assert.equal(profile.channel, 'hybrid');

profile = combat.resolveCombatAbilityProfile(ability({ category: 'secret_art', subCategory: '爆发绝招', effectProfile: {} }));
assert.equal(profile.channel, 'unresolved', 'secret art without an explicit combat profile must not be guessed');
profile = combat.resolveCombatAbilityProfile(ability({ category: 'secret_art', subCategory: '爆发绝招', effectProfile: { combatChannel: 'mental' } }));
assert.equal(profile.channel, 'mental');

assert.equal(combat.formatCombatChannel(combat.resolveCombatAbilityProfile(ability({ subCategory: '元素攻防', damageMode: 'energy', elementalAffinity: ['火'] }))), '元素能量（火）');
assert.throws(() => combat.assertCombatAbilityConfigured(ability({ subCategory: '元素攻防', damageMode: 'energy', elementalAffinity: [] })), /尚未配置/u);

const fighter = (id, physical, energy, mental) => ({
  characterId: id, name: id, lifeStatus: 'alive', combatStatus: 'active',
  combatStats: { totalExternalHealth: 100, totalInternalHealth: 100, totalDodgeRate: 0, totalHitRate: 95,
    totalPhysicalDamage: physical, totalEnergyDamage: energy, totalMentalDamage: mental,
    totalExternalDamageReduction: 0, totalInternalDamageReduction: 0 },
  combatResources: { currentExternalHealth: 100, currentInternalHealth: 100 },
});
// Even a stale/untrusted legacy request that supplies MENTAL cannot override the
// current basic-attack endpoint; ability-driven channel selection is separate.
const basicRound = roundRules.resolveCombatRound({
  commandId: 'v225-basic-physical-only',
  attacker: fighter('attacker', 12, 80, 90),
  defender: fighter('defender', 20, 20, 20),
  defenderAction: 'counter',
  damageType: types.DamageType.MENTAL,
});
assert.equal(basicRound.attack.damageType, types.DamageType.PHYSICAL);
assert.equal(basicRound.counterAttack.damageType, types.DamageType.PHYSICAL);
assert.ok(basicRound.defenderResources.currentExternalHealth < 100);
assert.equal(basicRound.defenderResources.currentInternalHealth, 100);
assert.ok(basicRound.attackerResources.currentExternalHealth < 100);
assert.equal(basicRound.attackerResources.currentInternalHealth, 100);

console.log('V20.25 world graph identity and ability-driven combat channel tests passed');
