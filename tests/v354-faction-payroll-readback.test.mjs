import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chargeFactionPayroll, assertFactionPayrollReadback } = require('../.test-build/domain/factionPayroll.js');

const base = (currency = 100) => [{ id: 'country-1', name: '国家', description: '', cities: [{
  id: 'city-1', name: '城市', description: '', population: 10, factions: [{
    id: 'faction-employer', name: '雇主势力', tier: 1, description: '', leader: '', members: [],
    assets: { currency, ledger: [] }, diplomacy: [],
  }],
}] }];
const before = base();
const debit = chargeFactionPayroll(before, 'faction-employer', 25, 'npc-employee-1', 'profession-1', 1440);
assert.equal(debit.paid, true);
const expected = debit.countries;
const expectation = [{ factionId: 'faction-employer', ledgerId: 'payroll:npc-employee-1:profession-1:1440:employer' }];
assert.doesNotThrow(() => assertFactionPayrollReadback(structuredClone(expected), expected, expectation));

const missing = structuredClone(expected);
missing[0].cities[0].factions[0].assets.ledger = [];
assert.throws(() => assertFactionPayrollReadback(missing, expected, expectation), /不存在或不唯一/u);
const duplicate = structuredClone(expected);
duplicate[0].cities[0].factions[0].assets.ledger.push({ ...duplicate[0].cities[0].factions[0].assets.ledger[0] });
assert.throws(() => assertFactionPayrollReadback(duplicate, expected, expectation), /不存在或不唯一/u);
const wrongAmount = structuredClone(expected);
wrongAmount[0].cities[0].factions[0].assets.ledger[0].amount = -24;
assert.throws(() => assertFactionPayrollReadback(wrongAmount, expected, expectation), /内容不一致/u);
const wrongBalance = structuredClone(expected);
wrongBalance[0].cities[0].factions[0].assets.currency += 1;
assert.throws(() => assertFactionPayrollReadback(wrongBalance, expected, expectation), /余额不一致/u);
const ambiguous = structuredClone(expected);
ambiguous[0].cities[0].factions.push(structuredClone(ambiguous[0].cities[0].factions[0]));
assert.throws(() => assertFactionPayrollReadback(ambiguous, expected, expectation), /不存在或不唯一/u);

const actionHandler = (await import('node:fs')).readFileSync(new URL('../services/actionHandler.ts', import.meta.url), 'utf8');
assert.match(actionHandler, /assertFactionPayrollReadback\(useWorldStore\.getState\(\)\.countries, payrollCountries, payrollDebitExpectations\)/u);
console.log('V20.71 NPC faction payroll: employer debit identity, amount, balance and canonical Store readback — PASS');
