import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const attribute = require('../.test-build/domain/attributeRules.js');
const economy = require('../.test-build/domain/economy.js');
const factionRules = require('../.test-build/domain/factionAcademyRules.js');
const inheritance = require('../.test-build/domain/inheritanceRules.js');
const crafting = require('../.test-build/domain/craftingRules.js');
const npc = require('../.test-build/domain/npcAgentRules.js');
const combat = require('../.test-build/domain/combatRoundRules.js');
const commands = require('../.test-build/domain/gameCommand.js');
const saveContract = require('../.test-build/domain/saveBundleContract.js');
const { ItemCategory, ItemType, SkillType, DamageType } = require('../.test-build/types.js');

// P1: command identity is semantic; version preconditions may change on replay.
const commandA = commands.createGameCommand({ commandType: 'economy.asset.purchase', commandId: 'stable-buy-1',
  actorId: 'char_a', targetId: 'char_a', parameters: { assetId: 'asset_1', price: 250 },
  expectedWorldVersion: 3, expectedEntityVersion: 2, origin: 'test', eventId: 'event_a', createdAt: 100 });
const commandB = { ...commandA, expectedWorldVersion: 99, expectedEntityVersion: 8, eventId: 'event_b', createdAt: 999 };
assert.equal(commands.fingerprintGameCommand(commandA), commands.fingerprintGameCommand(commandB));
assert.notEqual(commands.fingerprintGameCommand(commandA), commands.fingerprintGameCommand({ ...commandB, parameters: { assetId: 'asset_2', price: 250 } }));
const executor = new commands.GameCommandExecutor();
let executions = 0;
const context = { getWorldVersion: () => 3, getEntityVersion: () => 2, incrementWorldVersion: () => { executions += 10; } };
const firstResult = executor.execute(commandA, context, () => { executions += 1; return { ok: true }; });
assert.deepEqual(firstResult, { ok: true });
const replay = executor.getCompletedResult(commandB);
assert.equal(replay.found, true);
assert.deepEqual(replay.result, { ok: true });
assert.equal(executions, 11, 'replay lookup does not run a side effect');
assert.throws(() => executor.getCompletedResult({ ...commandB, parameters: { assetId: 'tampered', price: 250 } }), /different payload/u);

// P2: equipment contributes only explicit, bounded EP bonuses.
assert.deepEqual(attribute.calculateEquipmentEPBonuses({
  左手: { id: 'sword', derivedEPBonuses: { strength: 20, agility: 5 } },
  戒指: { id: 'ring', derivedEPBonuses: { strength: 30 } },
  衣服: null,
}), { strength: 50, agility: 5 });
assert.throws(() => attribute.calculateEquipmentEPBonuses({ 左手: { id: 'x', derivedEPBonuses: { unknown: 2 } } }), /未知衍生 EP 属性/u);
assert.throws(() => attribute.calculateEquipmentEPBonuses({ 左手: { id: 'x', derivedEPBonuses: { strength: Number.NaN } } }), /有限的非负数/u);
assert.throws(() => attribute.calculateEquipmentEPBonuses({ 左手: { id: 'x', derivedEPBonuses: { strength: 195_312_500 } }, 右手: { id: 'y', derivedEPBonuses: { strength: 1 } } }), /总和超出/u);

// P5: salary settlement is independent of how time is divided and preserves fractions.
let cursor = 0; let remainder = 0; let totalPaid = 0;
for (const hours of [720, 720, 720]) {
  const row = economy.settleMonthlySalary({ annualSalary: 100, lastSettledAtHours: cursor, nowHours: cursor + hours, fractionalRemainder: remainder });
  cursor = row.nextSettledAtHours; remainder = row.fractionalRemainder; totalPaid += row.paid;
}
const lump = economy.settleMonthlySalary({ annualSalary: 100, lastSettledAtHours: 0, nowHours: 2160 });
assert.equal(totalPaid, lump.paid);
assert.equal(remainder, lump.fractionalRemainder);
assert.equal(totalPaid, 25);
assert.throws(() => economy.settleMonthlySalary({ annualSalary: 12_000, lastSettledAtHours: 720, nowHours: 600 }), /倒序发薪/u);
const ledgerBase = { currency: 100, ledger: [] };
const entry = { id: 'salary-1', kind: 'salary', occurredAtHours: 720, amount: 10, currencyBefore: 100, currencyAfter: 110, description: '工资' };
assert.equal(economy.appendEconomyLedger(ledgerBase, [entry]).ledger.length, 1);
assert.equal(economy.appendEconomyLedger(economy.appendEconomyLedger(ledgerBase, [entry]), [entry]).ledger.length, 1);
assert.throws(() => economy.appendEconomyLedger(economy.appendEconomyLedger(ledgerBase, [entry]), [{ ...entry, amount: 11 }]), /幂等 ID 冲突/u);
const academyLedger = economy.sanitizeEconomyLedger([
  { id: 'fee-out', kind: 'application_fee', occurredAtHours: 10, amount: -5, currencyBefore: 20, currencyAfter: 15, description: '申请费' },
  { id: 'fee-in', kind: 'tuition', occurredAtHours: 10, amount: 5, currencyBefore: 0, currencyAfter: 5, description: '学费' },
  { id: 'duplicate', kind: 'salary', occurredAtHours: 11, amount: 1, currencyBefore: 1, currencyAfter: 2, description: '重复账目' },
  { id: 'duplicate', kind: 'salary', occurredAtHours: 12, amount: 2, currencyBefore: 2, currencyAfter: 4, description: '篡改重复账目' },
]);
assert.deepEqual(academyLedger.map(row => row.kind), ['tuition', 'application_fee'], 'academy ledger kinds survive sanitization while conflicting duplicate IDs are removed');
const safeFaction = factionRules.sanitizeFactionWorldContent({ id: 'faction_1', name: '测试协会', description: '职业协会', tier: 1, members: [], assets: { currency: 5, ledger: [
  { id: 'course-ledger', kind: 'tuition', occurredAtHours: 20, amount: 5, currencyBefore: 0, currencyAfter: 5, description: '学费收入' },
] } });
assert.equal(safeFaction.assets.ledger[0].kind, 'tuition', 'faction wallet sanitizer retains academy ledger entries');

// P2: death estate snapshots and balanced distribution are deterministic.
const assets = { currency: 500, realEstate: [{ id: 'home', name: '住所', value: 400, annualIncome: 0, tier: 1, rarityTier: 1, description: '' }],
  businesses: [], stocks: [], vehicles: [], specialVehicles: [], ownedFactions: [], knowledgeReserve: [] };
const estate = inheritance.createInheritanceEstate({ owner: { characterId: 'char_dead', name: '甲', designatedHeirCharacterId: 'char_heir', assets }, deceasedAtHours: 200, itemIds: ['item_a', 'item_b'] });
assert.deepEqual(estate.assetIds, ['home']);
assert.deepEqual(estate.itemIds, ['item_a', 'item_b']);
assert.throws(() => inheritance.createInheritanceEstate({ owner: { characterId: 'char_dead', name: '甲', designatedHeirCharacterId: 'char_heir', assets }, deceasedAtHours: 200, itemIds: ['x', 'x'] }), /重复/u);
const heirAssets = { currency: 50, realEstate: [], businesses: [], stocks: [], vehicles: [], specialVehicles: [], ownedFactions: [], knowledgeReserve: [] };
const plan = inheritance.planInheritanceDistribution({ estate, deceasedAssets: assets, beneficiaryAssets: heirAssets,
  deceasedCharacterId: 'char_dead', beneficiaryCharacterId: 'char_heir', nowHours: 201 });
assert.equal(plan.deceasedAssets.currency, 0);
assert.equal(plan.beneficiaryAssets.currency, 550);
assert.deepEqual(plan.beneficiaryAssets.realEstate.map(row => row.id), ['home']);
assert.equal(plan.deceasedLedgerEntry.amount + plan.beneficiaryLedgerEntry.amount, 0);
assert.throws(() => inheritance.planInheritanceDistribution({ estate, deceasedAssets: { ...assets, currency: 499 }, beneficiaryAssets: heirAssets,
  deceasedCharacterId: 'char_dead', beneficiaryCharacterId: 'char_heir', nowHours: 201 }), /资金发生变化/u);

// P3: manufacturing removes exact materials, spends 10% fee and keeps its recipe book.
const book = { id: 'book_1', name: '基础设计图', description: '设计图', category: ItemCategory.BOOK, type: ItemType.PROFESSION_BOOK,
  grade: { name: '一阶普通级', tier: 1, rarityTier: 1 }, stats: {}, value: 10,
  effects: { craftingRecipe: { requirements: [{ count: 2, itemType: ItemType.PILL }], output: {
    name: '测试产品', description: '合法制造产品', category: ItemCategory.WEAPON, type: ItemType.SINGLE_HANDED_WEAPON,
    grade: { name: '二阶普通级', tier: 2, rarityTier: 1 }, stats: { physicalDamage: 12 }, value: 100,
    damageType: DamageType.PHYSICAL,
  } } } };
const material = (id) => ({ id, name: '材料', description: '', category: ItemCategory.CONSUMABLE, type: ItemType.PILL,
  grade: { name: '一阶普通级', tier: 1, rarityTier: 1 }, stats: {}, value: 1 });
const craft = crafting.readCraftingRecipe(book);
const craftPlan = crafting.planCrafting({ inventory: [book, material('m1'), material('m2')], allCharacters: [],
  assets: { currency: 100, realEstate: [], businesses: [], stocks: [], vehicles: [], specialVehicles: [], ownedFactions: [], knowledgeReserve: [] },
  recipe: craft, outputItemId: 'output_1' });
assert.deepEqual(craftPlan.consumedMaterialIds.sort(), ['m1', 'm2']);
assert.deepEqual(craftPlan.inventory.map(row => row.id).sort(), ['book_1', 'output_1']);
assert.equal(craftPlan.craftingFee, 10);
assert.equal(craftPlan.currencyAfter, 90);
assert.throws(() => crafting.planCrafting({ inventory: [book, material('m1')], allCharacters: [],
  assets: { currency: 100, realEstate: [], businesses: [], stocks: [], vehicles: [], specialVehicles: [], ownedFactions: [], knowledgeReserve: [] },
  recipe: craft, outputItemId: 'output_2' }), /材料不足/u);
assert.throws(() => crafting.readCraftingRecipe({ ...book, effects: { craftingRecipe: { ...book.effects.craftingRecipe,
  output: { ...book.effects.craftingRecipe.output, category: ItemCategory.EROTIC_ATTIRE } } } }), /数据字段无效/u);

// P6: NPC decisions are deterministic and memory records are idempotent.
const npcCharacter = { characterId: 'char_npc', name: '乙', lifeStatus: 'alive', professions: [], npcAgent: undefined };
const npcDecision = npc.decideNpcIntent(npcCharacter, 12);
assert.equal(npcDecision.action, 'search_job');
assert.equal(npcDecision.shouldExecute, true);
const memory = { id: 'memory_1', type: 'world', description: '观察到城市发生变化', occurredAtHours: 12, relatedCharacterIds: [], importance: 10 };
const withMemory = npc.addNpcMemory(npcDecision.profile, memory);
assert.equal(npc.addNpcMemory(withMemory, memory).memories.length, 1);
assert.throws(() => npc.addNpcMemory(withMemory, { ...memory, id: 'memory_2', description: '禁止动物出现' }), /禁止/u);
const exhaustedGoals = { ...npcDecision.profile, goals: npcDecision.profile.goals.map(row => ({ ...row, status: 'completed' })) };
const fallbackDecision = npc.decideNpcIntent({ ...npcCharacter, npcAgent: exhaustedGoals }, 24);
assert.ok(fallbackDecision.profile.goals.some(row => row.id === fallbackDecision.goal.id), 'fallback goal must be persisted before intent points to it');
assert.equal(npc.ensureNpcAgentProfile({ ...npcCharacter, npcAgent: fallbackDecision.profile }, 24).currentIntent.goalId, fallbackDecision.goal.id);

// P4: round combat is deterministic, status-aware, and applies damage/statuses.
const fighter = (id, damage = 20) => ({ characterId: id, name: id, lifeStatus: 'alive', combatStatus: 'active',
  combatStats: { totalExternalHealth: 100, totalInternalHealth: 100, totalDodgeRate: 0, totalHitRate: 95,
    totalPhysicalDamage: damage, totalEnergyDamage: damage, totalMentalDamage: damage,
    totalExternalDamageReduction: 0, totalInternalDamageReduction: 0 },
  combatResources: { currentExternalHealth: 100, currentInternalHealth: 100 } });
const roundInput = { commandId: 'round-1', attacker: fighter('attacker'), defender: fighter('defender'), defenderAction: 'counter', damageType: DamageType.PHYSICAL };
const roundA = combat.resolveCombatRound(roundInput);
const roundB = combat.resolveCombatRound(roundInput);
assert.deepEqual(roundA, roundB);
assert.ok(roundA.attack);
assert.ok(roundA.counterAttack);
assert.ok(roundA.defenderResources.currentExternalHealth < 100);
const unguardedRound = combat.resolveCombatRound({ ...roundInput, commandId: 'round-unguarded', defenderAction: 'none' });
const guardedRound = combat.resolveCombatRound({ ...roundInput, commandId: 'round-guard', defenderAction: 'guard' });
assert.ok(guardedRound.attack.damage < unguardedRound.attack.damage, 'guard must reduce incoming damage in the same round');
assert.ok(!guardedRound.defenderEffects.some(effect => effect.type === 'guarded'), 'one-round guard does not leak into the next round');
const stunnedRound = combat.resolveCombatRound({ ...roundInput, commandId: 'round-stun',
  defenderEffects: [{ id: 'stun-1', type: 'stunned', remainingTurns: 1, magnitude: 1 }] });
assert.equal(stunnedRound.counterAttack, null, 'a stunned defender cannot counter');
const bleedingRound = combat.resolveCombatRound({ ...roundInput, commandId: 'round-bleed',
  attackerEffects: [{ id: 'bleed-1', type: 'bleeding', remainingTurns: 1, magnitude: 150 }] });
assert.equal(bleedingRound.attack, null);
assert.equal(bleedingRound.winnerCharacterId, 'defender');
assert.throws(() => combat.resolveCombatRound({ ...roundInput, commandId: 'invalid-vitals', attacker: { ...fighter('invalid'), combatStats: { ...fighter('invalid').combatStats, totalExternalHealth: Number.NaN } } }), /生命上限/u);

assert.equal(commands.isGameCommandType('profession.hire'), true);
assert.equal(commands.isGameCommandType('profession.terminate'), true);
assert.equal(saveContract.CURRENT_GAME_SCHEMA_VERSION, 30, 'current game-save schema remains aligned with the migration chain');
console.log('V20.14 domain contract tests passed');
