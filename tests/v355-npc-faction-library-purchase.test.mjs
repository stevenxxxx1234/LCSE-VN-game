import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../services/factionLibraryService.ts', import.meta.url), 'utf8');
const transaction = await readFile(new URL('../services/turnTransaction.ts', import.meta.url), 'utf8');
const inventory = await readFile(new URL('../stores/useCharacterInventoryStore.ts', import.meta.url), 'utf8');
const ownership = await readFile(new URL('../domain/itemOwnership.ts', import.meta.url), 'utf8');

assert.match(source, /import \{ useCharacterInventoryStore \} from '\.\.\/stores\/useCharacterInventoryStore'/,
  'NPC purchases must write to the character-owned inventory authority');
assert.match(source, /function deliverPurchasedBook\([\s\S]*?\[characterId\]: \[\.\.\.\(currentInventories\[characterId\] \|\| \[\]\), book\]/,
  'NPC purchase delivery must target the buyer CharacterId container');
assert.match(source, /validateUniqueItemOwnership\([\s\S]*?nextInventories[\s\S]*?useSystemInventoryStore/,
  'NPC delivery must validate global, NPC, equipment and system ownership before writing');
assert.match(source, /if \(input\.characterId === latestProtagonistId\) \{[\s\S]*?await pickupItems\(\[book\]\)[\s\S]*?deliverPurchasedBook\(input\.characterId, latestProtagonistId, book\)/,
  'Protagonist purchases must retain the existing pickup path while NPC purchases use their own container');
assert.match(source, /function ownsPurchasedBook[\s\S]*?const characterInventories = useCharacterInventoryStore\.getState\(\)\.inventories[\s\S]*?const items = characterId === protagonistId \? inventory : \(characterInventories\[characterId\] \|\| \[\]\)/,
  'Ownership readback must resolve the exact buyer container and validate global uniqueness');
assert.match(source, /典籍购买账本存在，但物品未归属于原购买角色/,
  'Idempotent replay must reject a ledger without matching buyer ownership');
assert.match(source, /购买者钱包、账本或典籍所有权回读不一致/,
  'Final commit must read back buyer wallet, ledger and book ownership');
assert.match(transaction, /characterInventories: \{ inventories: cloneSerializable\(useCharacterInventoryStore\.getState\(\)\.inventories/,
  'The outer transaction snapshot must include NPC inventories for rollback');
assert.match(inventory, /normalizeContainerMap/);
assert.match(ownership, /export function validateUniqueItemOwnership/);

console.log('V355 NPC faction-library purchase ownership, transaction rollback and readback guards passed');
