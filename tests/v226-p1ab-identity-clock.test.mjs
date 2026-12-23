import assert from 'node:assert/strict';
import { migrateCharacterIdentityRows, migrateCharacterInventoryOwnerKeys } from '../.test-build/domain/characterSaveMigration.js';
import { normalizeGameClockState, advanceGameClock, advanceNpcUpdateCursor } from '../.test-build/domain/gameClockRules.js';
import { assertAuthoritativeWriteContext, hasAuthoritativeWriteContext, setAuthoritativeWriteContext } from '../.test-build/domain/authoritativeWriteContext.js';
import { ecsManager } from '../.test-build/services/ecsManager.js';

const legacyRows = [
  { name: '旧档角色甲', combatStats: { cultivationEP: 10 } },
  { name: '旧档角色乙', combatStats: { cultivationEP: 20 } },
];
const migratedA = migrateCharacterIdentityRows(legacyRows, ['old-key-a', 'old-key-b']);
const migratedB = migrateCharacterIdentityRows(legacyRows, ['old-key-a', 'old-key-b']);
assert.equal(migratedA.migratedCount, 2);
assert.deepEqual(migratedA.characters.map(x => x.characterId), migratedB.characters.map(x => x.characterId), 'legacy CharacterId must be deterministic');
assert.equal(migratedA.byLegacyName.get('旧档角色甲'), migratedA.characters[0].characterId);
const existingId = 'char_12345678-legacy';
assert.equal(migrateCharacterIdentityRows([{ name: '已有角色', characterId: existingId }]).characters[0].characterId, existingId);
assert.throws(() => migrateCharacterIdentityRows([{ name: '同名' }, { name: '同名' }]), /同名/);
assert.throws(() => migrateCharacterIdentityRows([{ name: 'Alice' }, { name: ' ＡＬＩＣＥ ' }]), /规范化后同名/, 'legacy identity migration must reject Unicode-normalized full-name duplicates');
assert.throws(() => migrateCharacterIdentityRows([{ name: '甲', characterId: existingId }, { name: '乙', characterId: existingId }]), /重复 CharacterId/);

const inventoryMigration = migrateCharacterInventoryOwnerKeys(
  { '旧档角色甲': [{ id: 'item-a', name: 'A' }], [migratedA.characters[1].characterId]: [{ id: 'item-b', name: 'B' }] },
  migratedA.characters,
);
assert.equal(inventoryMigration.migratedKeys, 1);
assert.deepEqual(Object.keys(inventoryMigration.inventories).sort(), migratedA.characters.map(x => x.characterId).sort());
assert.throws(() => migrateCharacterInventoryOwnerKeys({ '幽灵角色': [{ id: 'x' }] }, migratedA.characters), /无法唯一对应/);
assert.throws(() => migrateCharacterInventoryOwnerKeys({ '旧档角色甲': [], [migratedA.characters[0].characterId]: [] }, migratedA.characters), /键冲突/);
assert.throws(() => migrateCharacterInventoryOwnerKeys({ [existingId]: [] }, migratedA.characters), /不存在/);
assert.throws(() => migrateCharacterInventoryOwnerKeys({ '旧档角色甲': [] }, migratedA.characters, { protagonistCharacterId: migratedA.characters[0].characterId }), /主角全局背包/);

const clock = normalizeGameClockState({ gameTimeInHours: 120, startYear: 2025, lastNpcUpdateInHours: 150, worldVersion: 7 });
assert.deepEqual(clock, { gameTimeInHours: 120, startYear: 2025, lastNpcUpdateInHours: 120, worldVersion: 7 });
assert.deepEqual(normalizeGameClockState({}), { gameTimeInHours: 0, startYear: 1, lastNpcUpdateInHours: 0, worldVersion: 0 });
assert.equal(advanceGameClock(10, 2.5), 12.5);
assert.equal(advanceNpcUpdateCursor(24, 48, 48), 48);
assert.throws(() => advanceNpcUpdateCursor(48, 48, 24), /单调前进/);
assert.throws(() => advanceNpcUpdateCursor(48, 24, 48), /单调前进/);
assert.throws(() => normalizeGameClockState({ gameTimeInHours: -1 }), /游戏世界时间无效/);
assert.throws(() => normalizeGameClockState({ startYear: 0 }), /起始年份无效/);
assert.throws(() => advanceGameClock(10, -1), /推进参数无效/);

setAuthoritativeWriteContext(null);
assert.equal(hasAuthoritativeWriteContext(), false);
assert.throws(() => assertAuthoritativeWriteContext('角色更新'), /父事务快照内执行/);
setAuthoritativeWriteContext('turn-test-1');
assert.equal(hasAuthoritativeWriteContext(), true);
assert.doesNotThrow(() => assertAuthoritativeWriteContext('角色更新'));
setAuthoritativeWriteContext(null);

// ECS legacy hydration must be deterministic and atomic: a malformed next save
// cannot wipe the currently loaded canonical world.
ecsManager.clear();
ecsManager.fromJSON({
  '旧档角色甲': { id: '旧档角色甲', components: { character: { name: '旧档角色甲' } } },
  '旧档角色乙': { id: '旧档角色乙', components: { character: { name: '旧档角色乙' } } },
});
const firstIdentity = ecsManager.getComponent('旧档角色甲', 'character').characterId;
ecsManager.clear();
ecsManager.fromJSON({
  '旧档角色甲': { id: '旧档角色甲', components: { character: { name: '旧档角色甲' } } },
  '旧档角色乙': { id: '旧档角色乙', components: { character: { name: '旧档角色乙' } } },
});
assert.equal(ecsManager.getComponent('旧档角色甲', 'character').characterId, firstIdentity);
ecsManager.clear();
ecsManager.fromJSON({ legacy: { id: 'legacy', components: { character: { name: '__proto__' } } } });
assert.ok(Object.hasOwn(ecsManager.toJSON(), '__proto__'), 'ECS serialization must preserve a literal __proto__ display name as data');
const before = ecsManager.toJSON();
assert.throws(() => ecsManager.fromJSON({
  'a': { id: 'a', components: { character: { name: '重复' , characterId: firstIdentity } } },
  'b': { id: 'b', components: { character: { name: '另一个', characterId: firstIdentity } } },
}), /重复 characterId/);
assert.deepEqual(ecsManager.toJSON(), before, 'failed legacy migration must preserve previous ECS state');

console.log('V20.26 P1-A legacy identity/inventory migration and P1-B CharacterId/GameClock guards passed');
