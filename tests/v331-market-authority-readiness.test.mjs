import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const assetTrading = read('services/assetTradingService.ts');
const factionType = read('types.ts');
const factionExtensions = read('domain/v213ModelExtensions.ts') + read('domain/v215ModelExtensions.ts') + read('domain/factionIdentityRules.ts');
const itemOwnership = read('domain/itemOwnership.ts');
const factionLibrary = read('services/factionLibraryService.ts');
const worldArchitecture = fs.readFileSync(path.join(root, 'V20.69.2-ECONOMY-MARKET-AUTHORITY-AUDIT.md'), 'utf8');

// The asset service remains an owner-portfolio primitive, not a buyer/seller marketplace.
assert.match(assetTrading, /export async function purchaseAsset/u);
assert.match(assetTrading, /export async function sellOwnedAsset/u);
assert.doesNotMatch(assetTrading, /sellerCharacterId|buyerCharacterId|listingId|marketId|inventoryLotId/u);

// No active application caller wires those owner-only primitives into a market UI/flow.
const codeFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!['.test-build', 'node_modules'].includes(entry.name)) walk(rel);
    } else if (/\.(ts|tsx)$/.test(entry.name) && rel !== 'services/assetTradingService.ts') codeFiles.push(rel);
  }
}
walk('services'); walk('components'); walk('domain');
const refs = codeFiles.flatMap(file => {
  const source = read(file);
  return ['purchaseAsset', 'sellOwnedAsset'].filter(name => new RegExp(`\\b${name}\\b`).test(source)).map(name => ({ file, name, source }));
});
assert.deepEqual(refs.map(row => [row.file, row.name]), [
  ['services/actionHandler.ts', 'purchaseAsset'],
  ['services/actionHandler.ts', 'sellOwnedAsset'],
], 'only the legacy actionHandler re-export remains; no active market caller is present');

// Faction.assets is a legacy Partial<PlayerAssets> aggregate. It has no typed treasury account,
// stock-lot ownership or general spend permission; stable faction roles are identity, not finance authorization.
assert.match(factionType, /assets:\s*Partial<PlayerAssets>/u);
assert.doesNotMatch(factionType + factionExtensions, /treasuryAccountId|marketAccountId|spendingPolicy|treasuryPermission/u);
assert.match(itemOwnership, /validateUniqueItemOwnership/u);
assert.doesNotMatch(itemOwnership, /Faction|faction/u);

// The faction library is a valid, narrowly-scoped precedent (offer stock + paired buyer/seller ledgers + generated book).
// NPC buyers now receive the book in their own character container; this still does not create a generic marketplace.
assert.match(factionLibrary, /deliverPurchasedBook\(input\.characterId, latestProtagonistId, book\)/u);
assert.match(factionLibrary, /useCharacterInventoryStore/u);
assert.match(factionLibrary, /validateUniqueItemOwnership/u);
assert.match(factionLibrary, /libraryOffers/u);
assert.match(factionLibrary, /stockRemaining/u);
assert.match(factionLibrary, /:buyer/u);
assert.match(factionLibrary, /:seller/u);
assert.match(factionLibrary, /buildFactionLibraryBook/u);
assert.match(worldArchitecture, /No market pricing algorithm/u);

console.log('V20.69.3 market authority readiness: owner-only asset service, no general counterparty/listing/treasury authority, specialized faction-library with NPC-owned delivery boundary — PASS');
