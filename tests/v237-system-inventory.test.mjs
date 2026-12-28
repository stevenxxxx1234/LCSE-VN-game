import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { planRecycleItem, planGrantSystemItem, planCleanupSystemItem, planPickupItems } = await import('../.test-build/domain/itemTransaction.js');
const { validateUniqueItemOwnership } = await import('../.test-build/domain/itemOwnership.js');
const { preflightAndMigrateSaveOwnership } = await import('../.test-build/domain/saveBundlePreflight.js');
const { validateTurnSnapshotShape } = await import('../.test-build/services/turnSnapshotContract.js');
const { CURRENT_GAME_SAVE_KEYS, CURRENT_GAME_SCHEMA_VERSION } = await import('../.test-build/domain/saveBundleContract.js');

const item = (id, name = id) => ({ id, name, description: '', category: 'ordinary', type: 'ordinary', grade: { name: '一阶普通级', tier: 1, rarityTier: 1 }, stats: {}, value: 10 });
const protagonist = { characterId: 'char_player0001', name: '主角', equipment: {} };
const npc = { characterId: 'char_npc000001', name: 'NPC', equipment: {} };
const sword = item('item_sword0001', '长剑');

let state = { inventory: [sword], characterInventories: { [npc.characterId]: [] }, systemInventory: [] };
let plan = planRecycleItem({ state, characters: [protagonist, npc], protagonistId: protagonist.characterId, itemId: sword.id, fromCharacterId: null });
assert.equal(plan.ok, true);
assert.equal(plan.inventory.length, 0);
assert.equal(plan.systemInventory.length, 1);
assert.equal(plan.systemInventory[0].id, sword.id);
state = { inventory: plan.inventory, characterInventories: plan.characterInventories, systemInventory: plan.systemInventory };

plan = planGrantSystemItem({ state, characters: [protagonist, npc], protagonistId: protagonist.characterId, itemId: sword.id, toCharacterId: npc.characterId });
assert.equal(plan.ok, true);
assert.equal(plan.systemInventory.length, 0);
assert.equal(plan.characterInventories[npc.characterId][0].id, sword.id);
state = { inventory: plan.inventory, characterInventories: plan.characterInventories, systemInventory: plan.systemInventory };

plan = planRecycleItem({ state, characters: [protagonist, npc], protagonistId: protagonist.characterId, itemId: sword.id, fromCharacterId: npc.characterId });
assert.equal(plan.ok, true);
state = { inventory: plan.inventory, characterInventories: plan.characterInventories, systemInventory: plan.systemInventory };
plan = planCleanupSystemItem({ state, characters: [protagonist, npc], itemId: sword.id });
assert.equal(plan.ok, true);
assert.equal(plan.systemInventory.length, 0);
assert.equal(plan.inventory.length + Object.values(plan.characterInventories).flat().length, 0);

// A system-pool item ID cannot be picked up/duplicated into a character bag.
state = { inventory: [], characterInventories: { [npc.characterId]: [] }, systemInventory: [sword] };
plan = planPickupItems(state, [sword], [protagonist, npc]);
assert.equal(plan.ok, false);
assert.match(plan.error, /所有权冲突/);

// A deceased character cannot receive system-owned items.
plan = planGrantSystemItem({ state: { inventory: [], characterInventories: {}, systemInventory: [sword] },
  characters: [protagonist, { ...npc, lifeStatus: 'deceased' }], protagonistId: protagonist.characterId,
  itemId: sword.id, toCharacterId: npc.characterId });
assert.equal(plan.ok, false);
assert.match(plan.error, /未死亡/);

// Duplicate item ownership across pool and equipment is rejected.
const equippedNpc = { ...npc, equipment: { weapon: sword } };
const ownership = validateUniqueItemOwnership([], [protagonist, equippedNpc], {}, [sword]);
assert.equal(ownership.ok, false);
assert.match(ownership.error, /所有权冲突/);

// Destructive cleanup cannot target a character-owned bag or equipped item.
plan = planCleanupSystemItem({ state: { inventory: [sword], characterInventories: {}, systemInventory: [] }, characters: [protagonist], itemId: sword.id });
assert.equal(plan.ok, false);
plan = planCleanupSystemItem({ state: { inventory: [], characterInventories: {}, systemInventory: [] }, characters: [{ ...protagonist, equipment: { weapon: sword } }], itemId: sword.id });
assert.equal(plan.ok, false);

// Complete-save preflight must reject cross-container duplicates before import writes.
const characterEnvelope = JSON.stringify({ state: { protagonistId: protagonist.characterId, ecsState: {
  hero: { id: 'hero', components: { character: { name: protagonist.name, characterId: protagonist.characterId, equipment: {} } } },
} }, version: 0 });
const emptyEnvelope = (state) => JSON.stringify({ state, version: 0 });
const saveData = {
  visualNovelCharacterState_v10: characterEnvelope,
  visualNovelInventoryState_v1: emptyEnvelope({ inventory: [sword] }),
  visualNovelCharacterInventories_v1: emptyEnvelope({ inventories: {} }),
  visualNovelSystemInventory_v1: emptyEnvelope({ inventory: [] }),
};
assert.doesNotThrow(() => preflightAndMigrateSaveOwnership({ ...saveData }));
assert.throws(() => preflightAndMigrateSaveOwnership({ ...saveData,
  visualNovelSystemInventory_v1: emptyEnvelope({ inventory: [sword] }),
}), /物品所有权预检失败/);

const snapshotFixture = {
  id: 'snapshot-system-pool', mode: 'story', createdAt: 1, status: 'committed',
  game: { gamePhase: 'PLAYING', storyHistory: [], gameTimeInHours: 1, startYear: 1, lastNpcUpdateInHours: 0, isStoryCruising: false },
  characters: { protagonistId: protagonist.characterId, ecsState: { hero: { id: 'hero', components: { character: { name: protagonist.name, characterId: protagonist.characterId } } } } },
  inventory: { inventory: [] }, characterInventories: { inventories: {} }, systemInventory: { inventory: [sword] },
  world: { worldEvents: [], countries: [], cultivationSystemMap: {} }, relations: { edges: {} },
  journal: { goals: [], rumors: [], trackedGoalId: null }, eroticStatus: { cards: {} },
  interaction: { interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' },
};
assert.equal(validateTurnSnapshotShape(snapshotFixture), true);
snapshotFixture.systemInventory = { inventory: null };
assert.equal(validateTurnSnapshotShape(snapshotFixture), false);

assert.equal(CURRENT_GAME_SCHEMA_VERSION, 30);
assert.ok(CURRENT_GAME_SAVE_KEYS.includes('visualNovelSystemInventory_v1'));

// Source guards: save export/import and undo must carry the system-owned container.
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
assert.match(read('domain/saveBundleContract.ts'), /visualNovelSystemInventory_v1/);
assert.match(read('domain/saveBundlePreflight.ts'), /systemInventoryEnvelope/);
assert.match(read('services/turnSnapshotContract.ts'), /systemInventory\?: \{ inventory: Item\[\] \}/);
assert.match(read('services/turnTransaction.ts'), /useSystemInventoryStore\.setState/);
assert.match(read('App.tsx'), /waitForHydration\(useSystemInventoryStore\)/);
assert.match(read('services/characterIdentityMigrationService.ts'), /validateUniqueItemOwnership\([\s\S]*?useSystemInventoryStore\.getState\(\)\.inventory/);
assert.match(read('services/actionHandler.ts'), /useSystemInventoryStore\.setState\(\{ inventory: \[\] \}\)/);
assert.match(read('services/itemTransactionService.ts'), /permanent-system-cleanup/);
assert.match(read('components/InventoryScreen.tsx'), /回收到系统池/);
assert.match(read('components/InventoryScreen.tsx'), /永久清理/);
assert.match(read('components/InventoryScreen.tsx'), /onRename=\{ownerCharacterId \|\| isSystemPool \? undefined/);

// RES-06 identity links follow transfers/recycling, but physical-book instances
// cannot be silently destroyed while a binding still points at them.
const itemTransactions=read('services/itemTransactionService.ts');
const section=(start,end)=>{const from=itemTransactions.indexOf(start);const to=itemTransactions.indexOf(end,from+start.length);return itemTransactions.slice(from,to<0?itemTransactions.length:to);};
const cleanup=section('export async function cleanupSystemItem','export async function sellItem');
const sale=section('export async function sellItem','export async function craftItem');
const crafting=section('export async function craftItem','export async function');
const recycle=section('export async function recycleItem','export async function grantSystemItem');
const transfer=section('export async function transferItem','export async function recycleItem');
assert.equal((cleanup.match(/assertNoBoundProfessionBookItems/g)||[]).length,2);
assert.equal((sale.match(/assertNoBoundProfessionBookItems/g)||[]).length,2);
assert.ok(crafting.includes('assertNoBoundProfessionBookItems(plan.consumedMaterialIds)'));
assert.ok(crafting.includes('assertNoBoundProfessionBookItems(latestPlan.consumedMaterialIds)'));
assert.ok(!recycle.includes('assertNoBoundProfessionBookItems'),'recycling moves the same item into the system pool; it does not destroy it');
assert.ok(!transfer.includes('assertNoBoundProfessionBookItems'),'transfer preserves the physical item and its binding');
assert.equal((cleanup.match(/assertNoBoundProfessionToolItems/g)||[]).length,2);
assert.equal((sale.match(/assertNoBoundProfessionToolItems/g)||[]).length,2);
assert.ok(crafting.includes('assertNoBoundProfessionToolItems(plan.consumedMaterialIds)'));
assert.ok(crafting.includes('assertNoBoundProfessionToolItems(latestPlan.consumedMaterialIds)'));
assert.ok(!recycle.includes('assertNoBoundProfessionToolItems'),'recycling moves the same item into the system pool; it does not destroy it');
assert.ok(!transfer.includes('assertNoBoundProfessionToolItems'),'transfer preserves the physical item and its binding');

console.log('V20.37 system inventory ownership, RES-06 destructive-operation protection, recycle, grant, permanent cleanup, duplicate prevention, save/undo wiring and UI source guards passed.');
