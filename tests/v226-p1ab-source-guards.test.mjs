import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => fs.readFileSync(path, 'utf8');
const characterStore = read('stores/useCharacterStore.ts');
for (const marker of [
  "assertAuthoritativeWriteContext('设置主角')",
  "assertAuthoritativeWriteContext('创建或更新角色')",
  "assertAuthoritativeWriteContext('删除角色')",
  "assertAuthoritativeWriteContext('修改角色')",
  "assertAuthoritativeWriteContext('重命名角色')",
  "assertAuthoritativeWriteContext('清空角色')",
  "assertAuthoritativeWriteContext('更新角色图片')",
]) assert.ok(characterStore.includes(marker), `missing low-level write guard: ${marker}`);
const addOrUpdateBody = characterStore.slice(characterStore.indexOf('_internal_addOrUpdateCharacter:'), characterStore.indexOf('_internal_removeCharacter:'));
assert.ok(!addOrUpdateBody.includes("ecsManager.getComponent<Character>(char.name"), 'name-only upsert must not silently inherit an existing CharacterId');

const gameStore = read('stores/useGameStore.ts');
assert.ok(gameStore.includes("assertAuthoritativeWriteContext('推进游戏世界时间')"));
assert.ok(gameStore.includes("assertAuthoritativeWriteContext('初始化游戏世界时间')"));
assert.ok(gameStore.includes('advanceGameClock(state.gameTimeInHours, hours)'));
assert.ok(gameStore.includes('advanceNpcUpdateCursor(current.lastNpcUpdateInHours, current.gameTimeInHours, hours)'));
assert.ok(!gameStore.includes('gameTimeInHours: 0, startYear: 1, lastNpcUpdateInHours: 0 } : {})'), 'story history clearing must not reset GameClock as a side effect');

const clockCalls = [];
for (const file of ['services/actionHandler.ts', 'services/abilityService.ts', 'services/professionalService.ts']) {
  const source = read(file);
  if (source.includes('._advanceTime(')) clockCalls.push(file);
}
assert.deepEqual(clockCalls, ['services/actionHandler.ts'], 'GameClock may only advance through the authoritative world.advance core');
const actionHandler = read('services/actionHandler.ts');
assert.ok(actionHandler.includes('origin: \'world-clock:advance-and-simulate\''));
assert.match(actionHandler, /beforeExecute:\\s*async\\s*\\(\\)\\s*=>\\s*\\{[\\s\\S]*?tickRuntimeSummary\\s*=\\s*await\\s+advanceTimeAndWorldCore\\(hoursToAdvance,\\s*tickId,\\s*\\{[\\s\\S]*?\\}\\);[\\s\\S]*?\\},\\s*mutate:\\s*\\(\\)\\s*=>/); 
assert.ok(actionHandler.includes('const byId = allCharacters.find(character => character.characterId === characterIdentifier)'), 'AI character refresh must resolve CharacterId before unique-name compatibility');
assert.ok(actionHandler.includes('await updateCharacterInfo(npc.characterId || npc.name)'), 'monthly refresh must use stable CharacterId');
assert.ok(actionHandler.includes('_setLastNpcUpdate(gameTimeInHours);'), 'monthly NPC cursor must advance even when no followed NPCs exist');

const app = read('App.tsx');
assert.ok(app.includes('waitForHydration(useCharacterInventoryStore)'));
assert.ok(app.includes('await migrateLegacyCharacterInventoryOwnership()'));
const migration = read('services/characterIdentityMigrationService.ts');
assert.ok(migration.includes('validateUniqueItemOwnership'));
assert.ok(migration.includes('flushPendingStorageWrites'));
assert.ok(migration.includes('protagonistCharacterId'), 'protagonist must not receive an NPC personal inventory container');
const turnTransaction = read('services/turnTransaction.ts');
const applySnapshotBody = turnTransaction.slice(turnTransaction.indexOf('async function applySnapshot'), turnTransaction.indexOf('export async function beginTurnTransaction'));
assert.ok(applySnapshotBody.indexOf('validateUniqueItemOwnership') < applySnapshotBody.indexOf('ecsManager.fromJSON'), 'snapshot inventory ownership must be preflighted before mutating live ECS');
assert.ok(applySnapshotBody.indexOf('migrateCharacterInventoryOwnerKeys') < applySnapshotBody.indexOf('ecsManager.fromJSON'), 'legacy bag owner migration must complete before live snapshot restoration');
assert.ok(applySnapshotBody.includes('createLegacyCharacterId(legacyKey, sourceCharacter.name)'), 'snapshot preflight must use the exact same legacy ID derivation as ECS hydration');
assert.ok(turnTransaction.includes('setAuthoritativeWriteContext(null);\n        setDomainEventTransactionId(null);\n        throw new Error(`无法安全保存回退点'), 'failed snapshot preparation must clear the process-local write context');

console.log('V20.26 P1-A/P1-B source guards passed');
