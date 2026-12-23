import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { planCharacterCurrencyTransfer, CURRENCY_TRANSFER_DEFAULTS_V1 } = require('../.test-build/domain/currencyTransferRules.js');
const { appendEconomyLedger, sanitizeEconomyLedger } = require('../.test-build/domain/economy.js');
const { createGameCommand, GameCommandExecutor, GameCommandConflictError } = require('../.test-build/domain/gameCommand.js');
const { runTransactionLifecycle } = require('../.test-build/domain/transactionBoundary.js');

assert.equal(CURRENCY_TRANSFER_DEFAULTS_V1.schemaVersion, 1);
assert.equal(CURRENCY_TRANSFER_DEFAULTS_V1.ruleId, 'currency-transfer-v1');
const plan = planCharacterCurrencyTransfer({ transactionId: 'tx-1', payerCharacterId: 'npc-a', payeeCharacterId: 'npc-b',
  amount: 125, payerBalance: 500, payeeBalance: 25, occurredAtHours: 72, description: '偿还借款' });
assert.equal(plan.payerBalanceAfter, 375);
assert.equal(plan.payeeBalanceAfter, 150);
assert.equal(plan.payerBalanceAfter + plan.payeeBalanceAfter, 525);
assert.equal(plan.payerLedgerEntry.amount + plan.payeeLedgerEntry.amount, 0);
assert.equal(plan.payerLedgerEntry.counterpartyCharacterId, 'npc-b');
assert.equal(plan.payeeLedgerEntry.counterpartyCharacterId, 'npc-a');
assert.equal(sanitizeEconomyLedger([plan.payerLedgerEntry, plan.payeeLedgerEntry]).length, 2);
assert.throws(() => planCharacterCurrencyTransfer({ ...{
  transactionId: 'tx-self', payerCharacterId: 'npc-a', payeeCharacterId: 'npc-a', amount: 1,
  payerBalance: 10, payeeBalance: 10, occurredAtHours: 0, description: 'self',
} }), /自身/u);
assert.throws(() => planCharacterCurrencyTransfer({ transactionId: 'tx-low', payerCharacterId: 'npc-a', payeeCharacterId: 'npc-b',
  amount: 11, payerBalance: 10, payeeBalance: 0, occurredAtHours: 0, description: 'low' }), /不足/u);
assert.throws(() => planCharacterCurrencyTransfer({ transactionId: 'tx-overflow', payerCharacterId: 'npc-a', payeeCharacterId: 'npc-b',
  amount: 1, payerBalance: 1, payeeBalance: Number.MAX_SAFE_INTEGER, occurredAtHours: 0, description: 'overflow' }), /安全整数/u);
assert.throws(() => planCharacterCurrencyTransfer({ transactionId: 'tx-zero', payerCharacterId: 'npc-a', payeeCharacterId: 'npc-b',
  amount: 0, payerBalance: 10, payeeBalance: 0, occurredAtHours: 0, description: 'zero' }), /正安全整数/u);

// Deterministic command + rollback harness for the same paired-wallet plan.
function fixture() {
  const state = { worldVersion: 0, payer: { id: 'npc-a', currency: 500, ledger: [] },
    payee: { id: 'npc-b', currency: 25, ledger: [] }, commits: 0 };
  return { state, executor: new GameCommandExecutor() };
}
async function executeTransfer(f, { transactionId = 'tx-1', amount = 125, failAfterPayer = false } = {}) {
  const { state, executor } = f;
  const commandId = `currency-transfer:${transactionId}`;
  const command = createGameCommand({ commandType: 'economy.currency.transfer', actorId: 'npc-a', targetId: 'npc-b',
    commandId, expectedWorldVersion: state.worldVersion, origin: 'v327-test',
    parameters: { transactionId, payerCharacterId: 'npc-a', payeeCharacterId: 'npc-b', amount, description: '偿还借款', ruleId: 'currency-transfer-v1' },
    eventId: `event:${commandId}`, createdAt: 1 });
  const prior = executor.getCompletedResult(command);
  if (prior.found) return prior.result;
  return runTransactionLifecycle({
    begin: async () => structuredClone(state),
    commit: async () => { state.commits += 1; },
    rollback: async snapshot => { Object.assign(state, structuredClone(snapshot)); executor.clearProcessCache(); },
  }, async () => executor.execute(command, {
    getWorldVersion: () => state.worldVersion, getEntityVersion: () => undefined,
    incrementWorldVersion: () => { state.worldVersion += 1; },
  }, () => {
    const current = planCharacterCurrencyTransfer({ transactionId, payerCharacterId: state.payer.id, payeeCharacterId: state.payee.id,
      amount, payerBalance: state.payer.currency, payeeBalance: state.payee.currency, occurredAtHours: 72, description: '偿还借款' });
    state.payer = { ...state.payer, currency: current.payerBalanceAfter,
      ledger: appendEconomyLedger({ ledger: state.payer.ledger }, [current.payerLedgerEntry]).ledger };
    if (failAfterPayer) throw new Error('injected failure after payer write');
    state.payee = { ...state.payee, currency: current.payeeBalanceAfter,
      ledger: appendEconomyLedger({ ledger: state.payee.ledger }, [current.payeeLedgerEntry]).ledger };
    assert.equal(state.payer.currency, current.payerBalanceAfter);
    assert.equal(state.payee.currency, current.payeeBalanceAfter);
    return { transactionId, amount, payerBalanceAfter: state.payer.currency, payeeBalanceAfter: state.payee.currency };
  }));
}
{
  const f = fixture();
  const receipt = await executeTransfer(f);
  assert.deepEqual(receipt, { transactionId: 'tx-1', amount: 125, payerBalanceAfter: 375, payeeBalanceAfter: 150 });
  assert.equal(f.state.payer.currency + f.state.payee.currency, 525);
  const snapshot = structuredClone(f.state);
  const replay = await executeTransfer(f);
  assert.deepEqual(replay, receipt);
  assert.deepEqual(f.state, snapshot, 'same transaction replay must not double debit or credit');
  await assert.rejects(executeTransfer(f, { transactionId: 'tx-1', amount: 126 }), GameCommandConflictError);
}
{
  const f = fixture();
  await assert.rejects(executeTransfer(f, { failAfterPayer: true }), /injected failure/u);
  assert.equal(f.state.payer.currency, 500);
  assert.equal(f.state.payee.currency, 25);
  assert.equal(f.state.payer.ledger.length, 0);
  assert.equal(f.state.payee.ledger.length, 0);
  assert.equal(f.state.worldVersion, 0);
  assert.equal(f.state.commits, 0);
  await executeTransfer(f);
  assert.equal(f.state.payer.currency, 375);
  assert.equal(f.state.payee.currency, 150);
}

const service = readFileSync(new URL('../services/currencyTransferService.ts', import.meta.url), 'utf8');
const commandSource = readFileSync(new URL('../domain/gameCommand.ts', import.meta.url), 'utf8');
const extensionSource = readFileSync(new URL('../domain/v214ModelExtensions.ts', import.meta.url), 'utf8');
const economySource = readFileSync(new URL('../domain/economy.ts', import.meta.url), 'utf8');
assert.match(service, /commandType: 'economy\.currency\.transfer'/u);
assert.match(service, /executeAuthoritativeMutation/u);
assert.match(service, /_internal_updateCharacter\(input\.payerCharacterId/u);
assert.match(service, /_internal_updateCharacter\(input\.payeeCharacterId/u);
assert.match(service, /Independent post-write readback/u);
assert.match(service, /counterpartyCharacterId/u);
assert.match(commandSource, /'economy\.currency\.transfer'/u);
assert.match(extensionSource, /'transfer'/u);
assert.match(economySource, /'transfer'/u);
assert.doesNotMatch(service, /useCharacterStore\.setState/u);
console.log('V20.69 character currency transfer rules, conservation, idempotency, rollback and service guards: PASS');
