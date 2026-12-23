import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const items = require('../.test-build/domain/itemTransaction.js');
const ownership = require('../.test-build/domain/itemOwnership.js');
const attributeRules = require('../.test-build/domain/attributeRules.js');
const abilityCatalog = require('../.test-build/domain/abilityCatalog.js');
const abilityRules = require('../.test-build/domain/abilityRules.js');
const saveContract = require('../.test-build/domain/saveBundleContract.js');
const calculator = require('../.test-build/services/systemCalculator.js');
const { EquipmentSlot, ItemType, ItemCategory, SkillType } = require('../.test-build/types.js');
const { createGameCommand, validateGameCommand } = require('../.test-build/domain/gameCommand.js');

function item(id, type = ItemType.SINGLE_HANDED_WEAPON, extra = {}) {
  return {
    id, name: `物品-${id}`, description: '测试道具', category: ItemCategory.WEAPON, type,
    grade: { name: '三阶精良', tier: 3, rarityTier: 2 }, stats: {}, value: 100, ...extra,
  };
}
const hero = { characterId: 'char_hero_12345678', name: '主角', equipment: {} };
const npc = { characterId: 'char_npc_12345678', name: 'NPC', equipment: { [EquipmentSlot.LEFT_HAND]: item('old_sword') } };

// P1: a transfer moves one item instance between real containers.
const sword = item('new_sword');
const base = { inventory: [sword], characterInventories: {} };
const transfer = items.planTransferItem({ state: base, characters: [hero, npc], protagonistId: hero.characterId, itemId: sword.id, fromCharacterId: null, toCharacterId: npc.characterId });
assert.equal(transfer.ok, true);
assert.equal(transfer.inventory.length, 0);
assert.deepEqual(transfer.characterInventories[npc.characterId].map(entry => entry.id), ['new_sword']);
assert.equal(ownership.validateUniqueItemOwnership(transfer.inventory, [hero, npc], transfer.characterInventories).ok, true);
assert.equal(ownership.validateUniqueItemOwnership([], [hero], { 'char_orphan_12345678': [sword] }).ok, false, 'orphan personal containers must fail closed');

// Equip from a personal bag; replaced equipment returns to that same bag in one plan.
const equip = items.planEquipItem({ state: transfer, characters: [hero, npc], protagonistId: hero.characterId, targetCharacterId: npc.characterId, itemId: 'new_sword', slot: EquipmentSlot.LEFT_HAND });
assert.equal(equip.ok, true);
assert.equal(equip.targetEquipment[EquipmentSlot.LEFT_HAND].id, 'new_sword');
assert.deepEqual(equip.characterInventories[npc.characterId].map(entry => entry.id), ['old_sword']);
assert.equal(ownership.validateUniqueItemOwnership(equip.inventory, [{ ...npc, equipment: equip.targetEquipment }, hero], equip.characterInventories).ok, true);

// Unequip returns the item to its owner and preserves the single-owner invariant.
const unequip = items.planUnequipItem({ state: equip, characters: [{ ...npc, equipment: equip.targetEquipment }, hero], protagonistId: hero.characterId, targetCharacterId: npc.characterId, slot: EquipmentSlot.LEFT_HAND });
assert.equal(unequip.ok, true);
assert.equal(unequip.characterInventories[npc.characterId].length, 2);
assert.equal(ownership.validateUniqueItemOwnership(unequip.inventory, [{ ...npc, equipment: unequip.targetEquipment }, hero], unequip.characterInventories).ok, true);

// Transferring back to the protagonist's bag is canonicalized to the global inventory.
const transferBack = items.planTransferItem({ state: unequip, characters: [hero, { ...npc, equipment: unequip.targetEquipment }], protagonistId: hero.characterId, itemId: 'new_sword', fromCharacterId: npc.characterId, toCharacterId: hero.characterId });
assert.equal(transferBack.ok, true);
assert.deepEqual(transferBack.inventory.map(entry => entry.id), ['new_sword']);
assert.equal(ownership.validateUniqueItemOwnership(transferBack.inventory, [hero, { ...npc, equipment: unequip.targetEquipment }], transferBack.characterInventories).ok, true);

// Cross-container duplicates and book-as-equipment regressions fail closed.
const duplicateState = { inventory: [sword], characterInventories: { [npc.characterId]: [sword] } };
assert.equal(items.planTransferItem({ state: duplicateState, characters: [hero, npc], protagonistId: hero.characterId, itemId: sword.id, fromCharacterId: null, toCharacterId: npc.characterId }).ok, false);
const book = item('book_1', ItemType.SKILL_BOOK, { category: ItemCategory.BOOK });
const bookEquip = items.planEquipItem({ state: { inventory: [book], characterInventories: {} }, characters: [hero], protagonistId: hero.characterId, targetCharacterId: hero.characterId, itemId: book.id, slot: EquipmentSlot.SKILL_1 });
assert.equal(bookEquip.ok, false);
const protagonistOwnBag = { inventory: [], characterInventories: { [hero.characterId]: [sword] } };
assert.equal(items.planEquipItem({ state: protagonistOwnBag, characters: [hero], protagonistId: hero.characterId, targetCharacterId: hero.characterId, itemId: sword.id, slot: EquipmentSlot.LEFT_HAND }).ok, false, 'protagonist must equip only from the canonical global bag');

// P2: enlightenment EP keeps an explicit adjustment while derived sources change.
assert.equal(attributeRules.calculateEnlightenmentAdjustment(500, 100, 200), 200);
assert.equal(attributeRules.calculateEnlightenmentEP({ baseEP: 100, derivedEP: 200, adjustmentEP: 200 }), 500);
assert.equal(attributeRules.calculateEnlightenmentEP({ baseEP: 0, derivedEP: 1e20, adjustmentEP: 0 }), 195312500);
assert.equal(attributeRules.calculateEnlightenmentEP({ baseEP: -1, derivedEP: -1, adjustmentEP: -100 }), 0);

const reader = {
  combatStats: {
    cultivationLevel: { name: '七阶(初期)', tier: 7, subTier: 1 },
    enlightenment: { name: '七阶(初期)', tier: 7, subTier: 1 },
    cultivationEP: 10000, spiritEP: 1000, enlightenmentEP: 2000,
  },
};
assert.equal(calculator.calculateBookReadingTime(reader, 7, 1), 7);
assert.equal(calculator.calculateBookReadingTime(reader, 7, 5), 7, 'rarity affects quality, not study duration');
assert.throws(() => calculator.calculateBookReadingTime(reader, 8, 5), /悟性不足/);
assert.throws(() => calculator.calculateBookReadingTime(reader, 0, 1), /1 至 12/);
const expectedLifespanAtTier1 = 36500;
assert.equal(calculator.calculateLifespan({ combatStats: { cultivationLevel: { tier: 1 } } }), expectedLifespanAtTier1);
assert.equal(calculator.calculateLifespan({ combatStats: { cultivationLevel: { tier: 999 } } }), calculator.calculateLifespan({ combatStats: { cultivationLevel: { tier: 12 } } }));
assert.equal(Number.isFinite(calculator.calculateLifespan({ combatStats: { cultivationLevel: { tier: NaN } } })), true);
assert.equal(calculator.calculateLifespan({ combatStats: { cultivationLevel: { tier: 12 } } }), 149150 * 365, 'tier 12 bonus is 100,000 years, not 36.5 million years');

// P3: official book taxonomy, mastery, prerequisites, rank progression and activation rules.
const combatBook = item('manual_1', ItemType.SKILL_BOOK, {
  category: ItemCategory.BOOK,
  name: '破风剑诀秘籍',
  effects: { abilityDefinition: { id: 'combat:sword:wind', name: '破风剑诀', category: 'combat', subCategory: '兵器', resourceCost: 4, cooldownHours: 2, effectProfile: { damageMultiplier: 1.5 } } },
});
const definition = abilityCatalog.resolveBookAbility(combatBook);
assert.equal(definition.category, 'combat');
assert.equal(definition.resourceCost, 4);
const learned = abilityCatalog.toAbilityRecord({ book: combatBook, definition, gameTimeInHours: 10 });
assert.equal(learned.type, SkillType.CULTIVATION);
assert.deepEqual(learned.sourceBookIds, ['manual_1']);
assert.equal(abilityRules.validateAbilityLearning(learned, { enlightenmentTier: 3, cultivationTier: 0, learnedAbilityIds: [] }).ok, true, 'combat skill books need enlightenment; they do not silently require cultivation');
assert.equal(abilityRules.validateAbilityLearning(learned, { enlightenmentTier: 2, cultivationTier: 12, learnedAbilityIds: [] }).ok, false);
const training = abilityRules.addTrainingProficiency({ category: 'combat', tier: 2, proficiency: 99, requiresCultivation: false }, 1, 1);
assert.deepEqual(training, { tier: 3, proficiency: 0, tierUps: 1 });
const cappedLife = abilityRules.addTrainingProficiency({ category: 'life_profession', tier: 9, proficiency: 99, requiresCultivation: false }, 1, 0);
assert.deepEqual(cappedLife, { tier: 9, proficiency: 100, tierUps: 0 });
assert.equal(abilityRules.validateAbilitySlot([learned], learned.id, 1).ok, true);
assert.equal(abilityRules.validateAbilityUse({ ability: { ...learned, slotIndex: null }, currentEnergy: 100, nowHours: 10 }).ok, false);
assert.equal(abilityRules.validateAbilityUse({ ability: { ...learned, slotIndex: 1 }, currentEnergy: 3, nowHours: 10 }).ok, false);
assert.equal(abilityRules.validateAbilityUse({ ability: { ...learned, slotIndex: 1, lastUsedAtHours: 9 }, currentEnergy: 10, nowHours: 10 }).ok, false);
assert.equal(abilityRules.validateAbilityUse({ ability: { ...learned, slotIndex: 1, lastUsedAtHours: 1 }, currentEnergy: 10, nowHours: 10 }).ok, true);
const lifeBook = item('life_book', ItemType.PROFESSION_BOOK, { category: ItemCategory.BOOK, name: '高级烹饪技能书', grade: { name: '九阶稀有', tier: 9, rarityTier: 3 } });
assert.equal(abilityCatalog.resolveBookAbility(lifeBook).category, 'life_profession');
assert.equal(abilityCatalog.resolveBookAbility(lifeBook).bookTier, 9);
assert.equal(abilityCatalog.ABILITY_CATEGORY_CATALOG.find(entry => entry.id === 'life_profession').subCategories.length, 12);
assert.equal(abilityCatalog.ABILITY_CATEGORY_CATALOG.find(entry => entry.id === 'combat').subCategories.length, 9);
const betterLifeBook = { ...lifeBook, id: 'life_book_legendary', grade: { name: '九阶传说', tier: 9, rarityTier: 5 } };
const betterLifeDefinition = abilityCatalog.resolveBookAbility(betterLifeBook);
const upgradedLifeAbility = abilityCatalog.toAbilityRecord({ book: betterLifeBook, definition: betterLifeDefinition, existing: abilityCatalog.toAbilityRecord({ book: lifeBook, definition: abilityCatalog.resolveBookAbility(lifeBook), gameTimeInHours: 0 }), gameTimeInHours: 100 });
assert.equal(upgradedLifeAbility.qualityTier, 5, 'a higher-quality source book promotes the mastered ability quality without creating a second record');
assert.deepEqual(upgradedLifeAbility.sourceBookIds, ['life_book', 'life_book_legendary']);
const invalidLifeBook = item('bad_life_book', ItemType.PROFESSION_BOOK, { category: ItemCategory.BOOK, grade: { name: '十阶', tier: 10, rarityTier: 2 } });
assert.throws(() => abilityCatalog.resolveBookAbility(invalidLifeBook), /最高为九阶/);
assert.throws(() => abilityCatalog.resolveBookAbility(item('invalid_tier_book', ItemType.SKILL_BOOK, { grade: { name: '未知阶', tier: 13, rarityTier: 2 } })), /1 至 12 阶/);
assert.throws(() => abilityCatalog.resolveBookAbility(item('invalid_quality_book', ItemType.SKILL_BOOK, { grade: { name: '错误品质', tier: 1, rarityTier: 99 } })), /1 至 5 阶/);
assert.throws(() => abilityRules.addTrainingProficiency({ category: 'combat', tier: 2, proficiency: NaN, requiresCultivation: false }, 1, 1), /技能等级、熟练度/);
assert.equal(abilityRules.validateAbilityUse({ ability: { ...learned, slotIndex: 1, resourceCost: NaN }, currentEnergy: 10, nowHours: 10 }).ok, false, 'invalid resource values must not allow free skill use');

assert.equal(saveContract.CURRENT_GAME_SCHEMA_VERSION, 30);
assert.ok(saveContract.CURRENT_GAME_SAVE_KEYS.includes('visualNovelCharacterInventories_v1'), 'NPC personal containers are part of official save export/import');
const legacyCompatible = saveContract.createSaveBundle({ data: { visualNovelGameState_v9: null }, allowEmpty: true });
assert.equal(legacyCompatible.data.visualNovelCharacterInventories_v1, null, 'older saves can be imported without inventing NPC containers');

const command = createGameCommand({ commandType: 'ability.skill.learn', actorId: hero.characterId, targetId: hero.characterId, expectedWorldVersion: 0, expectedEntityVersion: 0, origin: 'test', parameters: { bookId: 'manual_1' } });
assert.equal(validateGameCommand(command).ok, true, 'new ability domain commands are registered in the authoritative command contract');

console.log('V20.12 domain contracts: compound inventory ownership, P2 EP/lifespan/study rules, and P3 book taxonomy/learning/training/activation/resource checks — all passed.');
