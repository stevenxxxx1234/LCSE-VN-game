import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const economy = require('../.test-build/domain/economy.js');
const commands = require('../.test-build/domain/gameCommand.js');

const assets = {
  currency: 100,
  realEstate: [{ annualIncome: 3650 }],
  businesses: [{ annualIncome: 1825 }],
  knowledgeReserve: [],
  vehicles: [],
  specialVehicles: [],
  stocks: [],
  ownedFactions: [],
};

// Splitting the same elapsed time into different-sized advances cannot change total income.
const oneDay = economy.settlePassiveIncome(assets, 24);
let incremental = { ...assets, currency: assets.currency, incomeAccrualRemainder: 0 };
let incrementalTotal = 0;
for (let i = 0; i < 24; i += 1) {
  const settlement = economy.settlePassiveIncome(incremental, 1);
  incrementalTotal += settlement.credited;
  incremental = {
    ...incremental,
    currency: incremental.currency + settlement.credited,
    incomeAccrualRemainder: settlement.remainder,
  };
}
assert.equal(incrementalTotal, oneDay.credited);
assert.ok(Math.abs(incremental.incomeAccrualRemainder - oneDay.remainder) < 1e-9);
let irregular = { ...assets, incomeAccrualRemainder: 0 };
let irregularTotal = 0;
for (const hours of [0.25, 2.75, 5.5, 0.1, 9.4, 6]) {
  const settlement = economy.settlePassiveIncome(irregular, hours);
  irregularTotal += settlement.credited;
  irregular = { ...irregular, incomeAccrualRemainder: settlement.remainder };
}
assert.equal(irregularTotal, oneDay.credited, 'irregular time slices preserve the same total income');
assert.ok(Math.abs(irregular.incomeAccrualRemainder - oneDay.remainder) < 1e-9);

let annualState = { ...assets, incomeAccrualRemainder: 0 };
let annualCredited = 0;
for (let i = 0; i < 365; i += 1) {
  const settlement = economy.settlePassiveIncome(annualState, 24);
  annualCredited += settlement.credited;
  annualState = { ...annualState, incomeAccrualRemainder: settlement.remainder };
}
assert.equal(annualCredited, 5475, 'annual income equals 3650 + 1825 exactly');
assert.ok(annualState.incomeAccrualRemainder < 1e-8);

// Invalid data must fail closed before any mutation could be committed.
assert.throws(() => economy.settlePassiveIncome({ ...assets, realEstate: [{ annualIncome: -1 }] }, 24), /非负数/);
assert.throws(() => economy.settlePassiveIncome(assets, Number.NaN), /非负数/);
assert.throws(() => economy.settlePassiveIncome({ ...assets, incomeAccrualRemainder: 1 }, 1), /结余/);
assert.throws(() => economy.settlePassiveIncome({ ...assets, currency: Number.POSITIVE_INFINITY }, 1), /非负数/);
const legacyAssetsWithoutCurrency = { ...assets }; delete legacyAssetsWithoutCurrency.currency;
assert.equal(economy.settlePassiveIncome(legacyAssetsWithoutCurrency, 24).credited, oneDay.credited, 'legacy asset objects without an explicit balance hydrate from zero');

// Item ownership must be unique to the inventory and absent from all equipment slots.
economy.assertItemAvailableForSale('item-1', ['item-1'], []);
assert.throws(() => economy.assertItemAvailableForSale('item-1', [], []), /不在背包/);
assert.throws(() => economy.assertItemAvailableForSale('item-1', ['item-1', 'item-1'], []), /重复/);
assert.throws(() => economy.assertItemAvailableForSale('item-1', ['item-1'], ['item-1']), /装备栏/);

// Keep the established 75% sale policy and prevent malformed/overflowing currency changes.
assert.deepEqual(economy.calculateItemSaleSettlement(100, 25), {
  saleValue: 75, currencyBefore: 25, currencyAfter: 100,
});
assert.equal(economy.calculateItemSaleSettlement(1, 0).saleValue, 1);
assert.equal(economy.calculateItemSaleSettlement(100, 10.5).currencyAfter, 85.5, 'legacy fractional balances remain compatible');
assert.throws(() => economy.calculateItemSaleSettlement(-1, 0), /非负数/);
assert.throws(() => economy.calculateItemSaleSettlement(Number.NaN, 0), /非负数/);
assert.throws(() => economy.calculateItemSaleSettlement(100, Number.MAX_SAFE_INTEGER), /安全数值范围/);

// New economy mutations are part of the validated GameCommand vocabulary.
for (const commandType of ['economy.item.sell', 'economy.income.settle']) {
  const command = commands.createGameCommand({
    commandType,
    expectedWorldVersion: 0,
    origin: 'v205-test',
  });
  assert.equal(commands.validateGameCommand(command).ok, true);
}

console.log('V20.5 economy tests: income accrual is time-slice invariant, legacy sale rate preserved, invalid currency/assets rejected, and economy commands validated — all passed.');
