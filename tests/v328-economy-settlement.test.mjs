import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const economy = require('../.test-build/domain/economy.js');

const makeAssets = (annualIncome, remainder = 0) => ({
  currency: 25,
  realEstate: [{ annualIncome }],
  businesses: [], knowledgeReserve: [], vehicles: [], specialVehicles: [],
  incomeAccrualRemainder: remainder,
  ledger: [],
});

// Differential: the same ten-year accrual must not lose a unit when divided into
// seven uneven floating-point intervals (the prior fixed epsilon did lose one).
{
  const initial = makeAssets(1_000_000);
  const single = economy.settlePassiveIncome(initial, 87_600);
  assert.equal(single.credited, 10_000_000);
  let split = { ...initial };
  let credited = 0;
  for (let index = 0; index < 7; index += 1) {
    const settlement = economy.settlePassiveIncome(split, 87_600 / 7);
    credited += settlement.credited;
    split = { ...split, incomeAccrualRemainder: settlement.remainder };
  }
  assert.equal(credited, single.credited, 'split and single ten-year settlements conserve credited currency');
  assert.ok(Math.abs(split.incomeAccrualRemainder - single.remainder) < 1e-7);
}

// Additional split patterns, boundary rounding, and large-but-representable values.
for (const annualIncome of [1, 3, 1_825, 1_000_000, 1_000_000_000, 1_000_000_000_000]) {
  for (const totalHours of [24, 8_760, 87_600]) {
    const initial = makeAssets(annualIncome);
    const single = economy.settlePassiveIncome(initial, totalHours);
    for (const slices of [2, 3, 7, 24, 100]) {
      let remainder = 0;
      let credited = 0;
      for (let index = 0; index < slices; index += 1) {
        const result = economy.settlePassiveIncome({ ...initial, incomeAccrualRemainder: remainder }, totalHours / slices);
        credited += result.credited;
        remainder = result.remainder;
      }
      assert.equal(credited, single.credited, `credited mismatch: income=${annualIncome}, hours=${totalHours}, slices=${slices}`);
      assert.ok(Math.abs(remainder - single.remainder) < 1e-5, `remainder mismatch: income=${annualIncome}, hours=${totalHours}, slices=${slices}`);
    }
  }
}

// Old saves without the additive remainder field start at zero and become stable.
{
  const legacy = makeAssets(3_650);
  delete legacy.incomeAccrualRemainder;
  const first = economy.settlePassiveIncome(legacy, 12);
  const next = economy.settlePassiveIncome({ ...legacy, incomeAccrualRemainder: first.remainder }, 12);
  const combined = economy.settlePassiveIncome(legacy, 24);
  assert.equal(first.credited + next.credited, combined.credited);
  assert.ok(Math.abs(next.remainder - combined.remainder) < 1e-9);
}

// Settlement ledger IDs are single-use even when appendEconomyLedger's generic
// projection semantics would accept an identical duplicate row.
{
  const existing = { ...makeAssets(0), ledger: [{
    id: 'salary:character-1:job-1:720:employee', kind: 'salary', occurredAtHours: 720,
    amount: 100, currencyBefore: 0, currencyAfter: 100, description: '工资',
    referenceId: 'job-1:1',
  }] };
  const duplicateSalary = { ...existing.ledger[0] };
  assert.throws(() => economy.appendEconomySettlementLedger(existing, [duplicateSalary]), /拒绝重复结算/u);
  assert.throws(() => economy.appendEconomySettlementLedger(existing, [
    { ...duplicateSalary, id: 'new-entry' }, { ...duplicateSalary, id: 'new-entry' },
  ]), /本次经济结算包含重复账本 ID/u);
  const passive = { ...duplicateSalary, id: 'passive:character-1:0:8760', kind: 'passive_income' };
  assert.equal(economy.appendEconomySettlementLedger(existing, [passive]).ledger.length, 2);
}

// Canonical readback verifies wallet, fractional carry and exactly one matching entry.
{
  const entry = {
    id: 'passive:character-1:0:24', kind: 'passive_income', occurredAtHours: 24,
    amount: 10, currencyBefore: 25, currencyAfter: 35, description: '被动收益',
  };
  const expected = { ...makeAssets(3_650, 0.25), currency: 35, ledger: [entry] };
  economy.assertEconomySettlementReadback(expected, expected, [entry]);
  assert.throws(() => economy.assertEconomySettlementReadback({ ...expected, currency: 34 }, expected, [entry]), /钱包余额/u);
  assert.throws(() => economy.assertEconomySettlementReadback({ ...expected, incomeAccrualRemainder: 0.5 }, expected, [entry]), /小数结余/u);
  assert.throws(() => economy.assertEconomySettlementReadback({ ...expected, ledger: [] }, expected, [entry]), /不存在或不唯一/u);
  assert.throws(() => economy.assertEconomySettlementReadback({ ...expected, ledger: [entry, entry] }, expected, [entry]), /不存在或不唯一/u);
}

// The production world-advance path must use the settlement-only append guard and
// perform canonical wallet/ledger/cursor readback before the outer mutation returns.
{
  const source = readFileSync(new URL('../services/actionHandler.ts', import.meta.url), 'utf8');
  assert.match(source, /appendEconomySettlementLedger/u);
  assert.match(source, /assertEconomySettlementReadback/u);
  assert.match(source, /工资结算回读失败/u);
}

// If floating-point uncertainty becomes too large to decide a whole currency unit,
// settlement fails closed rather than silently rounding an untrustworthy amount.
assert.throws(() => economy.settlePassiveIncome(makeAssets(4_000_000_000_000_000), 8_760), /精度不足/u);

console.log('V20.69.1 economy settlement: split-time differential, precision boundary, legacy remainder, single-use ledger IDs and canonical readback — PASS');
