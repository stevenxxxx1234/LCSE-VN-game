import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ownership = require('../.test-build/domain/itemOwnership.js');
const aptitude = require('../.test-build/domain/aptitudeRules.js');
const { EquipmentSlot, ItemType } = require('../.test-build/types.js');

function item(id, overrides = {}) {
  return {
    id,
    name: `物品-${id}`,
    description: '唯一实例测试物品',
    category: '武器',
    type: ItemType.SINGLE_HANDED_WEAPON,
    grade: { name: '一阶普通', tier: 1, rarityTier: 1 },
    stats: { physicalDamage: 1 },
    value: 10,
    ...overrides,
  };
}

// P1/P3: an equipped instance must not be re-added to the inventory by a later AI grant.
const equippedBlade = item('item_equipped_01');
const character = {
  characterId: 'char_player_12345678',
  name: '主角',
  equipment: { [EquipmentSlot.LEFT_HAND]: equippedBlade },
};
const reAddEquipped = ownership.planInventoryAdditions([], [equippedBlade], [character]);
assert.equal(reAddEquipped.ok, false);
assert.equal(reAddEquipped.additions.length, 0);
assert.match(reAddEquipped.error, /同时存在于背包和装备槽/);

// An ordinary new instance is accepted when no other owner exists.
const normalAdd = ownership.planInventoryAdditions([], [item('item_new_02')], [character]);
assert.equal(normalAdd.ok, true);
assert.deepEqual(normalAdd.additions.map(value => value.id), ['item_new_02']);

// A corrupted pre-existing bag/equipment overlap is fail-closed even for an unrelated add.
const corruptedState = ownership.planInventoryAdditions(
  [equippedBlade],
  [item('item_new_03')],
  [character],
);
assert.equal(corruptedState.ok, false);
assert.equal(corruptedState.additions.length, 0);

// Exact old duplicate records may be normalized only when they do not conflict with equipment ownership.
const oldDuplicate = { ...item('item_legacy_dup'), grade: { name: '一阶普通', tier: 1, rarityTier: 1 } };
const repaired = ownership.planInventoryAdditions([oldDuplicate, { ...oldDuplicate }], [], []);
assert.equal(repaired.ok, true);
assert.equal(repaired.items.length, 1);
assert.deepEqual(repaired.removedDuplicateIds, ['item_legacy_dup']);

// P2: every derived attribute uses the same authoritative aptitude efficiency function.
const expectedFactors = [0, 0.2, 0.4, 0.6, 0.8, 1];
for (let tier = 1; tier <= 5; tier += 1) {
  assert.equal(aptitude.aptitudeGrowthFactor(tier), expectedFactors[tier]);
  assert.equal(aptitude.calculateAptitudeDerivedEP(1000, tier), 1000 * expectedFactors[tier]);
}
assert.equal(aptitude.calculateAptitudeDerivedEP(1000, 999), 200,
  'invalid aptitude must safely fall back to ordinary aptitude');
assert.equal(aptitude.calculateAptitudeDerivedEP(Number.NaN, 5), 0);
assert.equal(aptitude.calculateAptitudeDerivedEP(-100, 5), 0);
assert.equal(aptitude.calculateAptitudeDerivedEP(Number.MAX_VALUE, 5), Number.MAX_VALUE);
assert.equal(aptitude.calculateAptitudeDerivedEP(Number.MAX_VALUE, 1), Number.MAX_VALUE * 0.2);

console.log('V20.11 authoritative foundation: inventory writes cannot duplicate equipped ownership; aptitude-derived EP uses one deterministic five-grade rule — all passed.');
