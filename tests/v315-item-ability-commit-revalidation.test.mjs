import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const itemService = readFileSync(new URL('../services/itemTransactionService.ts', import.meta.url), 'utf8');
const abilityService = readFileSync(new URL('../services/abilityService.ts', import.meta.url), 'utf8');
const actionHandler = readFileSync(new URL('../services/actionHandler.ts', import.meta.url), 'utf8');
const gameAction = readFileSync(new URL('../domain/gameActionContract.ts', import.meta.url), 'utf8');

// Item plans are preflight previews only; authoritative state is re-read and
// replanned after entering the existing GameCommand/transaction boundary.
assert.match(itemService, /handler:\s*\(\)\s*=>\s*\{\s*const latest = getItemState\(\);\s*const latestPlan = planPickupItems/s);
assert.match(itemService, /const latestPlan = planEquipItem\(\{ state: latest\.state, characters: latest\.characters/s);
assert.match(itemService, /const latestPlan = planUnequipItem\(\{ state: latest\.state, characters: latest\.characters/s);
assert.match(itemService, /const latestPlan = planTransferItem\(\{ state: latest\.state, characters: latest\.characters/s);
assert.match(itemService, /const latestPlan = planGrantSystemItem\(\{ state: latest\.state, characters: latest\.characters/s);
assert.match(itemService, /const latestPlan = planRecycleItem\(\{ state: latest\.state, characters: latest\.characters/s);
assert.match(itemService, /const latestPlan = planCleanupSystemItem\(\{ state: latest\.state, characters: latest\.characters/s);

// All generic item plans verify cross-container ownership and exact instance-ID
// readback before the enclosing transaction can commit.
assert.match(itemService, /validateUniqueItemOwnership\(\s*committed\.state\.inventory, committed\.characters/s);
assert.match(itemService, /sameItemIds\(committed\.state\.inventory, plan\.inventory\)/);
assert.match(itemService, /sameInventoryMap\(committed\.state\.characterInventories, plan\.characterInventories\)/);
assert.match(itemService, /sameItemIds\(committed\.state\.systemInventory \|\| \[\], plan\.systemInventory \|\| \[\]\)/);
assert.match(itemService, /sameEquipmentIds\(character\.equipment, characterPatch\.equipment\)/);

// Sale and crafting recompute their economic/material plans from latest
// authoritative state and verify committed facts, rather than applying a stale
// preflight snapshot.
assert.match(itemService, /const latestSettlement = calculateItemSaleSettlement\(latestMatches\[0\]\.value, current\.assets\.currency/);
assert.match(itemService, /出售提交后回读失败/);
assert.match(itemService, /const latestRecipe = readCraftingRecipe\(latestBooks\[0\]\)/);
assert.match(itemService, /const latestPlan = planCrafting\(\{ inventory: latestBag, allCharacters: latest\.characters/s);
assert.match(itemService, /制作提交后回读失败/);
assert.match(itemService, /return committedOutput/);

// Existing ability lifecycle is preserved; stale forget/slot plans are
// re-evaluated against the latest character state at commit time.
assert.match(abilityService, /const latestSkills = normalizedSkills\(current\);\s*if \(!latestSkills\.some\(skill => skill\.id === abilityId\)\)/s);
assert.match(abilityService, /const latestValidation = validateAbilitySlot\(latestSkills, abilityId, slotIndex\)/);

// Protect the existing dual-mode/action routing contract and story flow.
assert.match(gameAction, /mode/);
assert.match(actionHandler, /processNarrativeAction/);
assert.match(actionHandler, /processSimulationAction/);
assert.match(actionHandler, /processAdjudicationAction/);

console.log('V315 item/equipment/ability commit-time revalidation and authoritative readback source guards passed.');
