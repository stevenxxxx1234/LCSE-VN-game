import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ownership = require('../.test-build/domain/itemOwnership.js');
const equipment = require('../.test-build/domain/equipmentRules.js');
const { EquipmentSlot, ItemType } = require('../.test-build/types.js');

function item(id, overrides = {}) {
  return {
    id,
    name: `物品-${id}`,
    description: '测试物品',
    category: '武器',
    type: ItemType.SINGLE_HANDED_WEAPON,
    grade: { name: '一阶普通', tier: 1, rarityTier: 1 },
    stats: { physicalDamage: 1 },
    value: 10,
    ...overrides,
  };
}

const blade = item('item_blade_001');
const duplicateBlade = { ...blade, grade: { ...blade.grade } };

// Legacy snapshots with exact duplicate instances can be safely collapsed.
const normalized = ownership.normalizeInventoryItems([blade, duplicateBlade]);
assert.equal(normalized.ok, true);
assert.equal(normalized.items.length, 1);
assert.deepEqual(normalized.removedDuplicateIds, [blade.id]);
const optionalUndefined = { ...blade, damageType: undefined };
assert.equal(ownership.normalizeInventoryItems([optionalUndefined, { ...blade, damageType: undefined }]).ok, true,
  'runtime optional undefined fields should match their persisted JSON representation');

// Same ID with materially different item data is ambiguous and must not be guessed.
const conflict = ownership.normalizeInventoryItems([blade, item(blade.id, { name: '另一个物品' })]);
assert.equal(conflict.ok, false);
assert.match(conflict.error, /不同数据/);
assert.equal(ownership.normalizeInventoryItems([item('')]).ok, false);

// A batch cannot introduce duplicate IDs. The entire batch is rejected atomically.
const batchDuplicate = ownership.planInventoryAdditions([], [item('item_001'), item('item_001')]);
assert.equal(batchDuplicate.ok, false);
assert.equal(batchDuplicate.additions.length, 0);
assert.match(batchDuplicate.error, /重复物品 ID/);

// Re-adding the exact same instance is idempotent; new instances are appended once.
const idempotent = ownership.planInventoryAdditions([blade], [{ ...blade }, item('item_002')]);
assert.equal(idempotent.ok, true);
assert.deepEqual(idempotent.additions.map(x => x.id), ['item_002']);

// Hydration repair is surfaced in the next authoritative write plan.
const repairPlan = ownership.planInventoryAdditions([blade, duplicateBlade], []);
assert.equal(repairPlan.ok, true);
assert.equal(repairPlan.items.length, 1);
assert.equal(repairPlan.removedDuplicateIds.length, 1);

const hero = { characterId: 'char_hero_12345678', name: '主角', equipment: {} };
assert.equal(ownership.validateUniqueItemOwnership([blade], [hero]).ok, true);
assert.equal(ownership.validateUniqueItemOwnership([blade, duplicateBlade], [hero]).ok, false);

// One item instance cannot exist in the bag and an equipment slot simultaneously.
const sharedOwnership = ownership.validateUniqueItemOwnership(
  [blade],
  [{ ...hero, equipment: { [EquipmentSlot.LEFT_HAND]: blade } }],
);
assert.equal(sharedOwnership.ok, false);
assert.match(sharedOwnership.error, /同时存在于背包和装备槽/);

// One item cannot be equipped into two slots/characters.
const doubleEquipped = ownership.validateUniqueItemOwnership([], [
  { ...hero, equipment: { [EquipmentSlot.LEFT_HAND]: blade } },
  { characterId: 'char_npc_12345678', name: 'NPC', equipment: { [EquipmentSlot.RIGHT_HAND]: blade } },
]);
assert.equal(doubleEquipped.ok, false);
assert.match(doubleEquipped.error, /多个装备槽/);

// Equipment resolves by stable ID even when legacy names are ambiguous.
const sameNameA = { characterId: 'char_a_12345678', name: '同名 NPC', equipment: {} };
const sameNameB = { characterId: 'char_b_12345678', name: '同名 NPC', equipment: {} };
assert.equal(equipment.validateEquipRequest({
  item: blade, slot: EquipmentSlot.LEFT_HAND, inventory: [blade],
  allCharacters: [sameNameA, sameNameB], targetCharacterName: '同名 NPC', targetCharacterId: sameNameB.characterId,
}).ok, true);
const ambiguous = equipment.validateEquipRequest({
  item: blade, slot: EquipmentSlot.LEFT_HAND, inventory: [blade],
  allCharacters: [sameNameA, sameNameB], targetCharacterName: '同名 NPC',
});
assert.equal(ambiguous.ok, false);
assert.match(ambiguous.error, /不唯一/);

// Legacy compatibility is preserved when a single character is addressed by name.
assert.equal(equipment.validateEquipRequest({
  item: blade, slot: EquipmentSlot.LEFT_HAND, inventory: [blade],
  allCharacters: [hero], targetCharacterName: hero.name,
}).ok, true);

console.log('V20.10 item ownership: duplicate batch rejection, legacy duplicate repair, item-instance uniqueness across bag/equipment, stable CharacterId targeting and legacy name fallback — all passed.');
