import assert from 'node:assert/strict';
import { getRansomWillingnessPercent, planRansomContributions, allocateRansomPayment, shouldAttemptRescue, planCombatLootContainerTransfer, COMBAT_DISPOSITION_DEFAULTS_V1 } from '../.test-build/domain/combatDispositionRules.js';

assert.equal(COMBAT_DISPOSITION_DEFAULTS_V1.schemaVersion, 1);
assert.equal(COMBAT_DISPOSITION_DEFAULTS_V1.ruleId, 'combat-disposition-v1');
assert.equal(getRansomWillingnessPercent(-100), 5);
assert.equal(getRansomWillingnessPercent(0), 30);
assert.equal(getRansomWillingnessPercent(100), 55);
const contributions = planRansomContributions([
  { payerId: 'payer-a', availableCurrency: 1000, captiveToPayerAffinity: -100 },
  { payerId: 'payer-b', availableCurrency: 1000, captiveToPayerAffinity: 100 },
]);
assert.deepEqual(contributions.map(x => x.maximumContribution), [50, 550]);
const allocation = allocateRansomPayment(contributions, 300);
assert.equal(allocation.reduce((s, x) => s + x.amount, 0), 300);
assert.ok(allocation[0].amount <= 50);
assert.ok(allocation[1].amount <= 550);
assert.throws(() => allocateRansomPayment(contributions, 601), /超过/);
assert.throws(() => planRansomContributions([{ payerId: 'x', availableCurrency: -1, captiveToPayerAffinity: 0 }]), /非负/);
assert.equal(shouldAttemptRescue(64), false);
assert.equal(shouldAttemptRescue(65), true);
assert.equal(shouldAttemptRescue(100, 20), false);
console.log('V326 combat disposition rules: PASS');

const bagItem = { id: 'bag-1', name: 'Bag item' };
const equippedItem = { id: 'equip-1', name: 'Equipped item' };
const npcItem = { id: 'npc-keep', name: 'Keep item' };
const playerVictim = planCombatLootContainerTransfer({ playerInventory: [bagItem], characterInventories: { 'npc-killer': [npcItem] },
  victimCharacterId: 'player', killerCharacterId: 'npc-killer', protagonistId: 'player', victimEquipment: { weapon: equippedItem, armor: null } });
assert.deepEqual(playerVictim.nextPlayerInventory, []);
assert.deepEqual(playerVictim.nextCharacterInventories['npc-killer'].map(x => x.id), ['npc-keep', 'bag-1', 'equip-1']);
assert.deepEqual(playerVictim.itemIds, ['bag-1', 'equip-1']);
assert.equal(playerVictim.victimEquipment.weapon, null);
const npcVictim = planCombatLootContainerTransfer({ playerInventory: [npcItem], characterInventories: { victim: [bagItem], killer: [] },
  victimCharacterId: 'victim', killerCharacterId: 'player', protagonistId: 'player', victimEquipment: { weapon: equippedItem } });
assert.deepEqual(npcVictim.nextPlayerInventory.map(x => x.id), ['npc-keep', 'bag-1', 'equip-1']);
assert.deepEqual(npcVictim.nextCharacterInventories.victim, []);
const npcToNpc = planCombatLootContainerTransfer({ playerInventory: [], characterInventories: { victim: [bagItem], killer: [npcItem] },
  victimCharacterId: 'victim', killerCharacterId: 'killer', protagonistId: 'player', victimEquipment: { weapon: equippedItem } });
assert.deepEqual(npcToNpc.nextCharacterInventories.killer.map(x => x.id), ['npc-keep', 'bag-1', 'equip-1']);
assert.deepEqual(npcToNpc.nextCharacterInventories.victim, []);
assert.throws(() => planCombatLootContainerTransfer({ playerInventory: [bagItem], characterInventories: {},
  victimCharacterId: 'player', killerCharacterId: 'npc-killer', protagonistId: 'player', victimEquipment: { duplicate: bagItem } }), /重复/);
import { sanitizeEconomyLedger } from '../.test-build/domain/economy.js';
import { createInheritanceEstate, planInheritanceDistribution } from '../.test-build/domain/inheritanceRules.js';
const deceasedOwner = { characterId: 'deceased', name: 'Deceased', designatedHeirCharacterId: 'heir', assets: {
  currency: 0, realEstate: [{ id: 'estate-house', name: 'House' }], businesses: [], stocks: [], vehicles: [], specialVehicles: [], ownedFactions: [], knowledgeReserve: [],
} };
const combatEstate = createInheritanceEstate({ owner: deceasedOwner, deceasedAtHours: 100, itemIds: [] });
assert.equal(combatEstate.currencyAtDeath, 0);
assert.deepEqual(combatEstate.itemIds, []);
const naturalDeathEstate = createInheritanceEstate({ owner: { ...deceasedOwner, assets: { ...deceasedOwner.assets, currency: 77 } }, deceasedAtHours: 101, itemIds: ['natural-carried-item'] });
assert.equal(naturalDeathEstate.currencyAtDeath, 77);
assert.deepEqual(naturalDeathEstate.itemIds, ['natural-carried-item']);
const inherited = planInheritanceDistribution({ estate: combatEstate, deceasedAssets: deceasedOwner.assets,
  beneficiaryAssets: { currency: 12, realEstate: [], businesses: [], stocks: [], vehicles: [], specialVehicles: [], ownedFactions: [], knowledgeReserve: [] },
  deceasedCharacterId: 'deceased', beneficiaryCharacterId: 'heir', nowHours: 102 });
assert.equal(inherited.beneficiaryAssets.currency, 12);
assert.deepEqual(inherited.beneficiaryAssets.realEstate.map(x => x.id), ['estate-house']);
assert.deepEqual(inherited.deceasedAssets.realEstate, []);

const ledgerRows = sanitizeEconomyLedger([
  { id: 'loot-ledger', kind: 'combat_loot', occurredAtHours: 10, amount: 25, currencyBefore: 0, currencyAfter: 25, description: 'loot' },
  { id: 'ransom-ledger', kind: 'ransom', occurredAtHours: 11, amount: -10, currencyBefore: 20, currencyAfter: 10, description: 'ransom' },
]);
assert.deepEqual(ledgerRows.map(row => row.kind), ['combat_loot', 'ransom']);

const mixedPayers = planRansomContributions([
  { payerId: 'character:family-1', availableCurrency: 500, captiveToPayerAffinity: 80 },
  { payerId: 'faction:faction-1', availableCurrency: 2000, captiveToPayerAffinity: -20 },
]);
const mixedAllocation = allocateRansomPayment(mixedPayers, 400);
assert.equal(mixedAllocation.reduce((sum, row) => sum + row.amount, 0), 400);
assert.deepEqual(mixedAllocation.map(row => row.payerId), ['character:family-1', 'faction:faction-1']);
import { readFileSync } from 'node:fs';
const dispositionServiceSource = readFileSync(new URL('../services/combatDispositionService.ts', import.meta.url), 'utf8');
const characterScreenSource = readFileSync(new URL('../components/CharacterScreen.tsx', import.meta.url), 'utf8');
assert.match(dispositionServiceSource, /validateUniqueItemOwnership/);
assert.match(dispositionServiceSource, /createInheritanceEstate\([\s\S]*?itemIds: \[\]/);
assert.match(dispositionServiceSource, /useWorldStore\.setState\(\{ countries: nextCountries \}\)/);
assert.match(dispositionServiceSource, /getVerifiedDirectedAffinity/);
assert.match(dispositionServiceSource, /getDirectedAffinity/);
assert.match(dispositionServiceSource, /currentAllocation/);
assert.match(dispositionServiceSource, /combat_loot/);
assert.match(dispositionServiceSource, /kind: 'ransom'/);
assert.doesNotMatch(dispositionServiceSource, /transferItem\(/);
assert.match(characterScreenSource, /杀死并收缴随身战利品/);
assert.match(characterScreenSource, /俘虏/);
assert.match(characterScreenSource, /自愿释放/);
assert.match(characterScreenSource, /收取赎金并释放/);
