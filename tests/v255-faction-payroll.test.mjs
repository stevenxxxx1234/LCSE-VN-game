import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chargeFactionPayroll } = require('../.test-build/domain/factionPayroll.js');
const { appendEconomyLedger } = require('../.test-build/domain/economy.js');

const base = (currency = 100, id = 'faction-employer') => [{
  id: 'country-1', name: '国家', description: '', cities: [{
    id: 'city-1', name: '城市', description: '', population: 10,
    factions: [{ id, name: '雇主势力', tier: 1, description: '', leader: '', members: [], assets: { currency, ledger: [] }, diplomacy: [] },
      { id: 'faction-other', name: '其他势力', tier: 1, description: '', leader: '', members: [], assets: { currency: 500, ledger: [] }, diplomacy: [] }],
  }],
}];
const args = { factionId: 'faction-employer', amount: 25, employeeCharacterId: 'char-1', professionId: 'profession-1', occurredAtHours: 1440 };
const wallet = countries => countries[0].cities[0].factions[0];

// Frozen pre-extraction implementation used as a differential oracle.
function legacyChargeFactionPayroll(countries, factionId, amount, employeeCharacterId, professionId, occurredAtHours) {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('工资支付金额无效');
  if (amount === 0) return { countries, paid: true };
  const matches = countries.flatMap(country => (country.cities || []).flatMap(city => (city.factions || []).filter(faction => faction.id === factionId)));
  if (matches.length !== 1) {
    if (matches.length > 1) throw new Error(`雇主势力 ID ${factionId} 不唯一，已拒绝工资结算`);
    return { countries, paid: false };
  }
  let paid = false;
  const nextCountries = countries.map(country => ({
    ...country,
    cities: (country.cities || []).map(city => ({
      ...city,
      factions: (city.factions || []).map(faction => {
        if (faction.id !== factionId) return faction;
        const balance = Number.isSafeInteger(faction.assets?.currency) ? faction.assets.currency : 0;
        if (balance < amount) return faction;
        const after = balance - amount;
        const entry = {
          id: `payroll:${employeeCharacterId}:${professionId}:${occurredAtHours}:employer`,
          kind: 'salary', occurredAtHours, amount: -amount,
          currencyBefore: balance, currencyAfter: after,
          description: `向角色 ${employeeCharacterId} 支付职业工资`,
          referenceId: `${professionId}:${occurredAtHours}`,
          counterpartyCharacterId: employeeCharacterId,
          counterpartyFactionId: factionId,
        };
        const assets = appendEconomyLedger({ ...(faction.assets || {}), currency: after }, [entry]);
        paid = true;
        return { ...faction, assets };
      }),
    })),
  }));
  return { countries: nextCountries, paid };
}
function outcome(fn, input, callArgs) {
  try { return { kind: 'return', value: fn(input, ...callArgs) }; }
  catch (error) { return { kind: 'throw', name: error?.name, message: error?.message }; }
}
function assertDifferential(input, callArgs, label) {
  const before = structuredClone(input);
  const oldResult = outcome(legacyChargeFactionPayroll, structuredClone(input), callArgs);
  const newResult = outcome(chargeFactionPayroll, structuredClone(input), callArgs);
  assert.deepEqual(newResult, oldResult, `legacy/new differential mismatch: ${label}`);
  assert.deepEqual(input, before, `input mutation detected: ${label}`);
}

// Exact legacy behavior: invalid amount rejects before any lookup or data traversal.
for (const amount of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
  assert.throws(() => chargeFactionPayroll(base(), args.factionId, amount, args.employeeCharacterId, args.professionId, args.occurredAtHours), /工资支付金额无效/u);
}

// Zero amount is a no-op success before faction identity lookup.
const zeroInput = base();
const zero = chargeFactionPayroll(zeroInput, 'missing-faction', 0, args.employeeCharacterId, args.professionId, args.occurredAtHours);
assert.equal(zero.paid, true);
assert.equal(zero.countries, zeroInput);

// Missing employer is fail-closed and preserves the original input reference.
const missingInput = base();
const missing = chargeFactionPayroll(missingInput, 'missing-faction', 10, args.employeeCharacterId, args.professionId, args.occurredAtHours);
assert.equal(missing.paid, false);
assert.equal(missing.countries, missingInput);

// Duplicate faction IDs across the nested world graph are rejected, not first-match selected.
const duplicate = base();
duplicate.push({ id: 'country-2', name: '国家2', description: '', cities: [{
  id: 'city-2', name: '城市2', description: '', population: 1,
  factions: [{ ...duplicate[0].cities[0].factions[0] }],
}] });
assert.throws(() => chargeFactionPayroll(duplicate, args.factionId, args.amount, args.employeeCharacterId, args.professionId, args.occurredAtHours), /不唯一/u);

// Insufficient funds (including malformed balances normalized to zero) do not debit or pay.
for (const currency of [0, 24, -1, 1.25, Number.NaN, Number.MAX_SAFE_INTEGER + 1, '100']) {
  const input = base(currency);
  const before = structuredClone(input);
  const result = chargeFactionPayroll(input, args.factionId, 25, args.employeeCharacterId, args.professionId, args.occurredAtHours);
  assert.equal(result.paid, false);
  assert.deepEqual(result.countries, before);
  assert.deepEqual(input, before, 'pure transformation must not mutate its input');
}

// Successful debit preserves exact ledger identity/metadata and immutable source state.
const successInput = base(100);
const sourceBefore = structuredClone(successInput);
const result = chargeFactionPayroll(successInput, args.factionId, args.amount, args.employeeCharacterId, args.professionId, args.occurredAtHours);
assert.equal(result.paid, true);
assert.equal(wallet(result.countries).assets.currency, 75);
assert.deepEqual(wallet(result.countries).assets.ledger, [{
  id: 'payroll:char-1:profession-1:1440:employer', kind: 'salary', occurredAtHours: 1440,
  amount: -25, currencyBefore: 100, currencyAfter: 75,
  description: '向角色 char-1 支付职业工资', referenceId: 'profession-1:1440',
  counterpartyCharacterId: 'char-1', counterpartyFactionId: 'faction-employer',
}]);
assert.deepEqual(successInput, sourceBefore, 'successful debit must not mutate the source graph');
assert.equal(result.countries[0].cities[0].factions[1], successInput[0].cities[0].factions[1], 'unrelated faction object identity remains stable');

// Reapplying the same stable payroll identity to the already-debited state must not double-pay.
assert.throws(() => chargeFactionPayroll(result.countries, args.factionId, args.amount, args.employeeCharacterId, args.professionId, args.occurredAtHours), /工资结算账本已存在/u);
assert.equal(wallet(result.countries).assets.currency, 75, 'the failed retry must leave committed output unchanged');

// Even an exact pre-existing ledger entry must fail closed if the wallet still shows the old balance.
const exactReplayInput = base(75);
wallet(exactReplayInput).assets.ledger.push({
  id: 'payroll:char-1:profession-1:1440:employer', kind: 'salary', occurredAtHours: 1440,
  amount: -25, currencyBefore: 100, currencyAfter: 75,
  description: '向角色 char-1 支付职业工资', referenceId: 'profession-1:1440',
  counterpartyCharacterId: 'char-1', counterpartyFactionId: 'faction-employer',
});
assert.throws(() => chargeFactionPayroll(exactReplayInput, args.factionId, args.amount, args.employeeCharacterId, args.professionId, args.occurredAtHours), /工资结算账本已存在/u);
assert.equal(wallet(exactReplayInput).assets.currency, 75, 'duplicate ledger guard must not mutate the wallet');
const ledgerOnlyReplayInput = base(100);
wallet(ledgerOnlyReplayInput).assets.ledger.push({
  id: 'payroll:char-1:profession-1:1440:employer', kind: 'salary', occurredAtHours: 1440,
  amount: -25, currencyBefore: 100, currencyAfter: 75,
  description: '向角色 char-1 支付职业工资', referenceId: 'profession-1:1440',
  counterpartyCharacterId: 'char-1', counterpartyFactionId: 'faction-employer',
});
assert.throws(() => chargeFactionPayroll(ledgerOnlyReplayInput, args.factionId, args.amount, args.employeeCharacterId, args.professionId, args.occurredAtHours), /工资结算账本已存在/u);
assert.equal(wallet(ledgerOnlyReplayInput).assets.currency, 100, 'ledger-only inconsistency must fail closed without a second debit');

// Invalid timestamp/identity values are rejected only on the same successful-ledger path as before.
assert.equal(chargeFactionPayroll(base(0), args.factionId, 25, '', '', Number.NaN).paid, false);
assert.throws(() => chargeFactionPayroll(base(100), args.factionId, 25, '', '', Number.NaN), /无效金额或时间/u);

// Integration source guards: only the pure helper moved; World Advance retains salary order and cursor gate.
const actionHandler = readFileSync(new URL('../services/actionHandler.ts', import.meta.url), 'utf8');
assert.match(actionHandler, /import \{[^}]*chargeFactionPayroll[^}]*\} from '\.\.\/domain\/factionPayroll';/u);
assert.match(actionHandler, /const debit = chargeFactionPayroll\(payrollCountries, profession\.employerFactionId, settlement\.paid,/u);
assert.match(actionHandler, /if \(!debit\.paid\) \{[\s\S]*?return profession;/u);
assert.match(actionHandler, /payrollCountries = debit\.countries;[\s\S]*?payrollWorldChanged = true;/u);
const salarySettlementIndex = actionHandler.indexOf('const settlement = settleMonthlySalary');
const factionDebitIndex = actionHandler.indexOf('const debit = chargeFactionPayroll');
const unpaidReturnIndex = actionHandler.indexOf('return profession;', factionDebitIndex);
const employeeLedgerIndex = actionHandler.indexOf('ledgerEntries.push({', factionDebitIndex);
const cursorAdvanceIndex = actionHandler.indexOf('salaryLastSettledAtHours: settlement.nextSettledAtHours', factionDebitIndex);
assert.ok(salarySettlementIndex < factionDebitIndex && factionDebitIndex < unpaidReturnIndex && unpaidReturnIndex < employeeLedgerIndex && employeeLedgerIndex < cursorAdvanceIndex,
  'salary calculation, employer debit, unpaid stop, employee credit, and cursor advancement order must remain unchanged');
assert.match(actionHandler, /if \(payrollWorldChanged\) \{[\s\S]*?_internal_setCountries\(payrollCountries\)/u);
assert.doesNotMatch(actionHandler, /function chargeFactionPayroll\s*\(/u, 'the old inline implementation must not remain');


// Broad legacy/new differential matrix across nested graph shapes and boundary cases.
const differentialCases = [
  { label: 'zero-before-lookup', world: base(), args: ['missing', 0, 'c', 'p', 0] },
  { label: 'missing-employer', world: base(), args: ['missing', 10, 'c', 'p', 1] },
  { label: 'funded-employer', world: base(500), args: ['faction-employer', 250, 'c', 'p', 720] },
  { label: 'underfunded-employer', world: base(249), args: ['faction-employer', 250, 'c', 'p', 720] },
  { label: 'invalid-wallet-balance', world: base(Number.NaN), args: ['faction-employer', 1, 'c', 'p', 720] },
  { label: 'unsafe-wallet-balance', world: base(Number.MAX_SAFE_INTEGER + 1), args: ['faction-employer', 1, 'c', 'p', 720] },
  { label: 'duplicate-faction-id', world: duplicate, args: ['faction-employer', 1, 'c', 'p', 720] },
  { label: 'invalid-amount', world: base(), args: ['faction-employer', 1.2, 'c', 'p', 720] },
  { label: 'invalid-time-underfunded', world: base(0), args: ['faction-employer', 1, '', '', Number.NaN] },
  { label: 'invalid-time-funded', world: base(100), args: ['faction-employer', 1, '', '', Number.NaN] },
];
for (const row of differentialCases) assertDifferential(row.world, row.args, row.label);

console.log('V20.55-B faction payroll pure-domain extraction and legacy differential tests passed');
