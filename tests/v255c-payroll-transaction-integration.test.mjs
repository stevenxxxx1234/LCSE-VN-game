import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chargeFactionPayroll } = require('../.test-build/domain/factionPayroll.js');
const { settleMonthlySalary, appendEconomyLedger } = require('../.test-build/domain/economy.js');
const { createGameCommand, GameCommandExecutor } = require('../.test-build/domain/gameCommand.js');
const { runTransactionLifecycle } = require('../.test-build/domain/transactionBoundary.js');

const HOURS_PER_PAY_PERIOD = 30 * 24;
const executors = new WeakMap();
const submittedCommands = new WeakMap();
const snapshots = new WeakMap();
const clone = value => structuredClone(value);

function fixture({ employerBalance = 500, employeeBalance = 0, cursor = 0, remainder = 0 } = {}) {
  const employer = {
    id: 'faction-employer', name: '雇主势力', assets: { currency: employerBalance, ledger: [] },
  };
  const state = {
    worldVersion: 0,
    gameTimeInHours: 0,
    countries: [{ id: 'country-1', name: '国家', description: '', cities: [{
      id: 'city-1', name: '城市', description: '', population: 1, factions: [employer],
    }] }],
    employee: {
      characterId: 'character-1', name: '员工', assets: { currency: employeeBalance, ledger: [] },
      professions: [{ id: 'profession-1', name: '职员', annualSalary: 1200,
        employerFactionId: 'faction-employer', employerName: '雇主势力',
        salaryLastSettledAtHours: cursor, salaryFractionalRemainder: remainder }],
    },
    committedTransactions: 0,
  };
  executors.set(state, new GameCommandExecutor());
  return state;
}

function factionOf(state) { return state.countries[0].cities[0].factions[0]; }
function command(executor, state, commandType, commandId, parameters, handler) {
  const cmd = createGameCommand({ commandType, actorId: 'system', commandId,
    expectedWorldVersion: state.worldVersion, origin: 'v255c-payroll-integration',
    eventId: `event:${commandId}`, createdAt: 1, parameters });
  if (commandType === 'world.advance') submittedCommands.set(state, cmd);
  return executor.execute(cmd, {
    getWorldVersion: () => state.worldVersion,
    getEntityVersion: () => undefined,
    incrementWorldVersion: () => { state.worldVersion += 1; },
  }, handler);
}

/** Deterministic integration contract harness: real Domain + GameCommandExecutor + transaction lifecycle,
 * with an in-memory Store adapter. It deliberately does not claim to boot Zustand/IndexedDB stores. */
async function advancePayroll(state, hours, { failAfterEmployeeWrite = false, commandId = `world.advance:${state.worldVersion}:${state.gameTimeInHours}:${hours}` } = {}) {
  const executor = executors.get(state);
  const submittedCommand = createGameCommand({
    commandType: 'world.advance', actorId: 'system', commandId,
    expectedWorldVersion: state.worldVersion, origin: 'v255c-payroll-integration',
    parameters: { fromHours: state.gameTimeInHours, elapsedHours: hours, worldVersion: state.worldVersion },
    eventId: `event:${commandId}`, createdAt: 1,
  });
  submittedCommands.set(state, submittedCommand);
  const priorResult = executor.getCompletedResult(submittedCommand);
  if (priorResult.found) return priorResult.result;

  return runTransactionLifecycle({
    begin: async () => {
      snapshots.set(state, clone(state));
      return `tx:${commandId}`;
    },
    commit: async () => { state.committedTransactions += 1; snapshots.delete(state); },
    rollback: async () => {
      const restored = snapshots.get(state);
      for (const key of Object.keys(state)) delete state[key];
      Object.assign(state, clone(restored));
      snapshots.delete(state);
      executor.clearProcessCache();
    },
  }, async () => {
    const fromHours = state.gameTimeInHours;
    const toHours = fromHours + hours;
    const profession = state.employee.professions[0];
    const settlement = settleMonthlySalary({ annualSalary: profession.annualSalary,
      lastSettledAtHours: profession.salaryLastSettledAtHours,
      nowHours: toHours, fractionalRemainder: profession.salaryFractionalRemainder });

    let nextCountries = state.countries;
    let nextEmployee = state.employee;
    let didPay = false;
    if (settlement.paid > 0) {
      const debit = chargeFactionPayroll(nextCountries, profession.employerFactionId, settlement.paid,
        state.employee.characterId, profession.id, settlement.nextSettledAtHours);
      if (debit.paid) {
        nextCountries = debit.countries;
        const before = state.employee.assets.currency;
        const after = before + settlement.paid;
        const employeeEntry = {
          id: `salary:${state.employee.characterId}:${profession.id}:${settlement.nextSettledAtHours}:employee`,
          kind: 'salary', occurredAtHours: settlement.nextSettledAtHours, amount: settlement.paid,
          currencyBefore: before, currencyAfter: after,
          description: `${profession.employerName}支付${profession.name}工资（${settlement.periodsPaid} 个完整月度周期）`,
          referenceId: `${profession.id}:${Math.floor(settlement.nextSettledAtHours / HOURS_PER_PAY_PERIOD)}`,
          counterpartyFactionId: profession.employerFactionId,
        };
        nextEmployee = {
          ...state.employee,
          assets: appendEconomyLedger({ ...state.employee.assets, currency: after }, [employeeEntry]),
          professions: [{ ...profession, salaryLastSettledAtHours: settlement.nextSettledAtHours,
            salaryFractionalRemainder: settlement.fractionalRemainder }],
        };
        didPay = true;
      }
      // Existing rule: missing/underfunded employer leaves employee and cursor untouched.
    }

    state.gameTimeInHours = toHours;
    if (didPay) {
      command(executor, state, 'character.update', `character.payroll:${commandId}`,
        { characterId: state.employee.characterId, salaryPayment: settlement.paid }, () => { state.employee = nextEmployee; });
      if (failAfterEmployeeWrite) throw new Error('injected failure before faction Store write');
      command(executor, state, 'world.countries.set', `world.payroll:${commandId}`,
        { factionId: profession.employerFactionId, debit: settlement.paid }, () => { state.countries = nextCountries; });
    }
    return command(executor, state, 'world.advance', commandId,
      { fromHours, elapsedHours: hours, worldVersion: submittedCommand.parameters.worldVersion },
      () => ({ fromHours, toHours, paid: didPay ? settlement.paid : 0 }));
  });
}


// Funded payment: paired employer/employee ledgers and cursor advancement.
{
  const state = fixture();
  const result = await advancePayroll(state, HOURS_PER_PAY_PERIOD);
  assert.equal(result.paid, 100);
  assert.equal(factionOf(state).assets.currency, 400);
  assert.equal(state.employee.assets.currency, 100);
  assert.equal(factionOf(state).assets.ledger[0].amount, -100);
  assert.equal(state.employee.assets.ledger[0].amount, 100);
  assert.equal(state.employee.professions[0].salaryLastSettledAtHours, HOURS_PER_PAY_PERIOD);
  assert.equal(state.worldVersion, 3, 'employee, faction graph and parent world command remain separately versioned');
  assert.equal(state.committedTransactions, 1);
}

// Underfunded and missing employers retain arrears without employee credit or cursor movement.
for (const options of [{ employerBalance: 99 }, { employerBalance: 500 }]) {
  const state = fixture(options);
  if (options.employerBalance === 500) state.countries[0].cities[0].factions = [];
  await advancePayroll(state, HOURS_PER_PAY_PERIOD);
  assert.equal(state.employee.assets.currency, 0);
  assert.equal(state.employee.assets.ledger.length, 0);
  assert.equal(state.employee.professions[0].salaryLastSettledAtHours, 0);
  assert.equal(state.committedTransactions, 1, 'world time still commits even when payroll is deferred');
}

// Arrears are retried from the old cursor and settle all complete periods once funds exist.
{
  const state = fixture({ employerBalance: 50 });
  await advancePayroll(state, 2 * HOURS_PER_PAY_PERIOD);
  assert.equal(state.employee.professions[0].salaryLastSettledAtHours, 0);
  assert.equal(state.employee.assets.currency, 0);
  state.countries[0].cities[0].factions[0].assets.currency = 500;
  await advancePayroll(state, HOURS_PER_PAY_PERIOD);
  assert.equal(state.employee.assets.currency, 300);
  assert.equal(factionOf(state).assets.currency, 200);
  assert.equal(state.employee.professions[0].salaryLastSettledAtHours, 3 * HOURS_PER_PAY_PERIOD);
}

// Fractional annual salary is conserved across separate monthly ticks; no rounding drift is introduced.
{
  const state = fixture({ employerBalance: 1000 });
  state.employee.professions[0].annualSalary = 1000;
  await advancePayroll(state, HOURS_PER_PAY_PERIOD);
  assert.equal(state.employee.assets.currency, 83);
  assert.ok(Math.abs(state.employee.professions[0].salaryFractionalRemainder - (1 / 3)) < 1e-9);
  await advancePayroll(state, HOURS_PER_PAY_PERIOD);
  await advancePayroll(state, HOURS_PER_PAY_PERIOD);
  assert.equal(state.employee.assets.currency, 250);
  assert.equal(factionOf(state).assets.currency, 750);
  assert.equal(state.employee.professions[0].salaryLastSettledAtHours, 3 * HOURS_PER_PAY_PERIOD);
  assert.equal(state.employee.professions[0].salaryFractionalRemainder, 0);
}

// Same world.advance command replay is resolved before any nested writes.
{
  const state = fixture();
  const id = 'world.advance:0:0:720';
  await advancePayroll(state, 720, { commandId: id });
  const afterFirst = clone(state);
  const replay = executors.get(state).getCompletedResult(submittedCommands.get(state));
  assert.equal(replay.found, true);
  assert.deepEqual(replay.result, { fromHours: 0, toHours: 720, paid: 100 });
  assert.deepEqual(state, afterFirst, 'exact command replay must not execute nested payroll writes again');
}

// Failure after employee command but before faction Store write rolls back all stores and idempotency cache;
// retry then pays once and commits the paired debit/credit.
{
  const state = fixture();
  const id = 'world.advance:0:0:720';
  await assert.rejects(advancePayroll(state, 720, { commandId: id, failAfterEmployeeWrite: true }), /injected failure/u);
  assert.equal(state.gameTimeInHours, 0);
  assert.equal(state.worldVersion, 0);
  assert.equal(state.employee.assets.currency, 0);
  assert.equal(factionOf(state).assets.currency, 500);
  assert.equal(state.committedTransactions, 0);
  await advancePayroll(state, 720, { commandId: id });
  assert.equal(state.employee.assets.currency, 100);
  assert.equal(factionOf(state).assets.currency, 400);
  assert.equal(state.committedTransactions, 1);
}

// Duplicate Faction IDs fail closed and parent transaction restores time/state.
{
  const state = fixture();
  state.countries.push({ id: 'country-2', name: '国家2', description: '', cities: [{
    id: 'city-2', name: '城市2', description: '', population: 1,
    factions: [clone(factionOf(state))],
  }] });
  await assert.rejects(advancePayroll(state, 720), /不唯一/u);
  assert.equal(state.gameTimeInHours, 0);
  assert.equal(state.worldVersion, 0);
  assert.equal(state.employee.assets.currency, 0);
}

// Source contracts bind this harness to the actual use-case/transaction wiring.
const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const actionHandler = read('services/actionHandler.ts');
const mutation = read('services/authoritativeMutation.ts');
const transaction = read('services/turnTransaction.ts');
const worldStore = read('stores/useWorldStore.ts');
assert.match(actionHandler, /const commandId = options\.dualCultivationScene/u, 'dual-cultivation scenes use a segment-scoped world.advance idempotency key');
assert.match(actionHandler, /`world\.advance:dual-cultivation:\$\{options\.dualCultivationScene\.segmentId\}`/u);
assert.match(actionHandler, /options\.commandId \|\| `world\.advance:\$\{worldVersion\}:\$\{fromHours\}:\$\{hoursToAdvance\}`/u, 'ordinary world advances retain the original deterministic fallback id');
assert.match(actionHandler, /let tickRuntimeSummary: WorldTickProcessSummary \| null = null;[\s\S]*?beforeExecute: async \(\) => \{\s*tickRuntimeSummary = await advanceTimeAndWorldCore\(hoursToAdvance, tickId, \{/u, 'world tick execution remains inside the same authoritative beforeExecute transaction hook');
assert.match(actionHandler, /if \(!tickRuntimeSummary\) throw new Error\('WORLD_TICK_RUNTIME_SUMMARY_MISSING'\);[\s\S]*?tickRuntime: buildWorldTickJournalSummary\(tickRuntimeSummary/u);
assert.match(actionHandler, /if \(!debit\.paid\) \{[\s\S]*?return profession;/u);
assert.match(actionHandler, /payrollDebitExpectations\.push\([\s\S]*?assertFactionPayrollReadback\(useWorldStore\.getState\(\)\.countries, payrollCountries, payrollDebitExpectations\)/u);
assert.match(actionHandler, /_internal_updateCharacter\(characterId, updates,[\s\S]*?if \(payrollWorldChanged\) \{[\s\S]*?_internal_setCountries\(payrollCountries\)/u);
assert.match(mutation, /const replay = gameCommandExecutor\.getCompletedResult<T>\(preliminaryCommand\);[\s\S]*?if \(replay\.found\) return replay\.result;[\s\S]*?await input\.beforeExecute\?\.\(\)/u);
assert.match(mutation, /if \(hasActiveTurnTransaction\(\)\) return executeInside\(\);[\s\S]*?runTransactionLifecycle/u);
assert.match(transaction, /await flushPendingStorageWrites\(\);[\s\S]*?await flushDomainEventJournal\(\);[\s\S]*?setDomainEventTransactionStatus\(id, 'committed'\)/u);
assert.match(transaction, /gameCommandExecutor\.clearProcessCache\(\)/u);
assert.match(worldStore, /_internal_setCountries: async countries => \{[\s\S]*?commitWorldCommand\('world\.countries\.set'/u);
console.log('V20.55-C payroll transaction integration contract tests passed (deterministic in-memory adapter; real Zustand/IndexedDB E2E not claimed)');
