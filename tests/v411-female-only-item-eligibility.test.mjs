import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { EquipmentSlot, ItemCategory, ItemType } = require('../.test-build/types.js');
const policy = require('../.test-build/domain/femaleOnlyRules.js');
const equipment = require('../.test-build/domain/equipmentRules.js');
const transactions = require('../.test-build/domain/itemTransaction.js');

const femaleOnlyItem = {
  id: 'item:v411:female-only-clothes',
  name: '女性专属衣装',
  description: '明确标注女性专属的装备实例。',
  category: ItemCategory.ARMOR,
  type: ItemType.CLOTHES,
  grade: { name: '一阶普通', tier: 1, rarityTier: 1 },
  stats: {},
  value: 100,
  femaleOnly: true,
};
const { femaleOnly: _newFieldNotInLegacyJson, ...legacyItemBase } = femaleOnlyItem;
const legacyItem = {
  ...legacyItemBase,
  id: 'item:v411:legacy-unrestricted',
  name: '旧存档衣装',
};
const male = { characterId: 'char:v411:male', name: '男性角色', gender: '男性', equipment: {} };
const female = { characterId: 'char:v411:female', name: '女性角色', gender: '女性', equipment: {} };
const stateFor = (item, ownerCharacterId = null) => ({
  // The protagonist's inventory is the global inventory container. NPCs own
  // their own characterInventories container; equipping cannot cross ownership.
  inventory: ownerCharacterId === null ? [item] : [],
  characterInventories: ownerCharacterId === null ? {} : { [ownerCharacterId]: [item] },
  systemInventory: [],
});

assert.equal(policy.isFemaleOnlyItem(femaleOnlyItem), true);
assert.equal(policy.isFemaleOnlyItem(legacyItem), false);
assert.equal(policy.validateFemaleOnlyItemUse(femaleOnlyItem, male).ok, false);
assert.equal(policy.validateFemaleOnlyItemUse(femaleOnlyItem, female).ok, true);
assert.equal(policy.validateFemaleOnlyItemUse(legacyItem, male).ok, true,
  'a legacy item with no explicit flag keeps prior unrestricted semantics');
const malformedFlag = { ...legacyItem, femaleOnly: 'true' };
assert.equal(policy.isFemaleOnlyItem(malformedFlag), false,
  'only a strict boolean true activates female-only restriction');
const ownership = require('../.test-build/domain/itemOwnership.js');
assert.equal(ownership.normalizeInventoryItems([malformedFlag]).ok, false,
  'malformed explicit flags are rejected by inventory normalization rather than treated as unrestricted');

const maleEquip = transactions.planEquipItem({
  state: stateFor(femaleOnlyItem),
  characters: [male, female],
  protagonistId: male.characterId,
  targetCharacterId: male.characterId,
  itemId: femaleOnlyItem.id,
  slot: EquipmentSlot.CLOTHES,
});
assert.equal(maleEquip.ok, false);
assert.match(maleEquip.error, /女性专属/);
assert.equal(maleEquip.inventory.length, 1,
  'a failed equip plan leaves the source inventory unchanged');

const femaleEquip = transactions.planEquipItem({
  state: stateFor(femaleOnlyItem, female.characterId),
  characters: [male, female],
  protagonistId: male.characterId,
  targetCharacterId: female.characterId,
  itemId: femaleOnlyItem.id,
  slot: EquipmentSlot.CLOTHES,
});
assert.equal(femaleEquip.ok, true);
assert.equal(femaleEquip.targetEquipment[EquipmentSlot.CLOTHES].id, femaleOnlyItem.id);

const legacyMaleEquip = transactions.planEquipItem({
  state: stateFor(legacyItem),
  characters: [male, female],
  protagonistId: male.characterId,
  targetCharacterId: male.characterId,
  itemId: legacyItem.id,
  slot: EquipmentSlot.CLOTHES,
});
assert.equal(legacyMaleEquip.ok, true,
  'legacy clothes with missing femaleOnly do not become restricted during migration');

const validateRequestMale = equipment.validateEquipRequest({
  item: femaleOnlyItem,
  slot: EquipmentSlot.CLOTHES,
  inventory: [femaleOnlyItem],
  allCharacters: [male, female],
  targetCharacterName: male.name,
  targetCharacterId: male.characterId,
  protagonistId: male.characterId,
});
assert.equal(validateRequestMale.ok, false);
const validateRequestFemale = equipment.validateEquipRequest({
  item: femaleOnlyItem,
  slot: EquipmentSlot.CLOTHES,
  inventory: [femaleOnlyItem],
  allCharacters: [male, female],
  targetCharacterName: female.name,
  targetCharacterId: female.characterId,
  protagonistId: male.characterId,
});
assert.equal(validateRequestFemale.ok, true);

// Ownership operations intentionally do not consult use-eligibility.
// Male ownership does not imply male use; transfer and sale remain governed
// by their existing ownership/economic policies.
const transfer = transactions.planTransferItem({
  state: stateFor(femaleOnlyItem),
  characters: [male, female],
  protagonistId: male.characterId,
  itemId: femaleOnlyItem.id,
  fromCharacterId: male.characterId,
  toCharacterId: female.characterId,
});
assert.equal(transfer.ok, true);
assert.equal(transfer.characterInventories[female.characterId][0].femaleOnly, true);

const serviceSource = require('node:fs').readFileSync(
  new URL('../services/itemTransactionService.ts', import.meta.url), 'utf8',
);
assert.ok(serviceSource.includes('planEquipItem('),
  'the authorized equipment service must continue to use the domain planner');
assert.ok(serviceSource.includes('planTransferItem('),
  'the existing transfer path remains separate from use eligibility');
console.log('V411 female-only item use/equip gate preserves legacy ownership and transfer rules — PASS');
