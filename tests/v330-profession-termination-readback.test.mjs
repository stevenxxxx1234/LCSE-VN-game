import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(import.meta.url);
const { GameCommandExecutor, createGameCommand } = require('../.test-build/domain/gameCommand.js');
const economy = require('../.test-build/domain/economy.js');
const compiledPath = path.join(root, '.test-build/services/professionalService.js');
assert.ok(fs.existsSync(compiledPath), 'focused transpilation must produce professionalService');

let fixture;
let ignoreEmployeeWrites = false;
let corruptEmployeeLedger = false;
let corruptEmployerLedger = false;
const characterStore = { getState: () => ({
  getAllCharacters: () => [fixture.employee],
  _internal_updateCharacter: (_id, updates) => {
    if (ignoreEmployeeWrites) return;
    const nextUpdates = { ...updates };
    if (corruptEmployeeLedger && nextUpdates.assets?.ledger?.length) {
      const ledger = [...nextUpdates.assets.ledger]; ledger[ledger.length - 1] = { ...ledger[ledger.length - 1], amount: ledger[ledger.length - 1].amount + 1 };
      nextUpdates.assets = { ...nextUpdates.assets, ledger };
    }
    fixture.employee = { ...fixture.employee, ...nextUpdates, entityVersion: (fixture.employee.entityVersion || 0) + 1 };
  },
}) };
const worldStore = { getState: () => ({
  countries: fixture.countries,
  _internal_setCountries: async countries => {
    if (corruptEmployerLedger) countries = countries.map(country => ({ ...country, cities: country.cities.map(city => ({ ...city, factions: city.factions.map(row => ({
      ...row, assets: row.assets?.ledger?.length ? { ...row.assets, ledger: row.assets.ledger.map(entry => ({ ...entry, counterpartyCharacterId: 'wrong-counterparty' })) } : row.assets,
    })) })) }));
    fixture.countries = countries; fixture.worldVersion += 1;
  },
}) };
const gameStore = { getState: () => ({ gameTimeInHours: fixture.now }) };

const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (parent?.filename === compiledPath) {
    if (request === '../domain/numericRulePack') return { MAX_PROGRESSION_TIER: 12, MIN_PROGRESSION_TIER: 1 };
    if (request === '../types') return { SkillType: { LIFE: 'life_profession' } };
    if (request === '../domain/v214ModelExtensions') return {};
    if (request === '../domain/economy') return economy;
    if (request === '../domain/worldContentPolicy') return { assertWorldTextAllowed: value => value };
    if (request === '../domain/professionRules') return {
      isProfessionLinkedToSkill: () => true,
      validateProfessionRoleSkill: () => ({ ok: true }),
      validateFactionJobOpening: () => [],
      calculateOneMonthPayrollCommitment: () => 0,
    };
    if (request === './authoritativeMutation') return { executeAuthoritativeMutation: async input => {
      const preliminary = createGameCommand({ commandType: input.commandType, actorId: input.actorId,
        targetId: input.targetId, commandId: input.commandId, origin: input.origin,
        parameters: input.parameters, expectedWorldVersion: fixture.worldVersion,
        expectedEntityVersion: fixture.employee.entityVersion || 0, eventId: `event:${input.commandId}`, createdAt: 1 });
      const replay = fixture.executor.getCompletedResult(preliminary);
      if (replay.found) return replay.result;
      const snapshot = structuredClone({ employee: fixture.employee, countries: fixture.countries, worldVersion: fixture.worldVersion });
      try {
        await input.beforeExecute?.();
        const command = createGameCommand({ commandType: input.commandType, actorId: input.actorId,
          targetId: input.targetId, commandId: input.commandId, origin: input.origin,
          parameters: input.parameters, expectedWorldVersion: fixture.worldVersion,
          expectedEntityVersion: fixture.employee.entityVersion || 0,
          eventId: `event:${input.commandId}`, createdAt: 1 });
        return fixture.executor.execute(command, {
          getWorldVersion: () => fixture.worldVersion,
          getEntityVersion: () => fixture.employee.entityVersion || 0,
          incrementWorldVersion: () => { fixture.worldVersion += 1; },
        }, input.mutate);
      } catch (error) {
        fixture.employee = snapshot.employee;
        fixture.countries = snapshot.countries;
        fixture.worldVersion = snapshot.worldVersion;
        fixture.executor.clearProcessCache();
        throw error;
      }
    } };
    if (request === '../stores/useCharacterStore') return { useCharacterStore: characterStore };
    if (request === '../stores/useGameStore') return { useGameStore: gameStore };
    if (request === '../stores/useWorldStore') return { useWorldStore: worldStore };
  }
  return originalLoad.call(this, request, parent, isMain);
};

const service = require(compiledPath);
function makeFixture({ employerBalance = 1_000, now = 720, employerFactionId = 'faction-employer' } = {}) {
  fixture = {
    now, worldVersion: 0, executor: new GameCommandExecutor(),
    countries: [{ id: 'country-1', name: '国家', description: '', cities: [{ id: 'city-1', name: '城市', description: '', population: 1,
      factions: [{ id: 'faction-employer', name: '雇主组织', tier: 1, description: '', leader: '', members: [],
        assets: { currency: employerBalance, ledger: [] }, diplomacy: [] }] }] }],
    employee: { characterId: 'character-1', name: '员工', entityVersion: 0, lifeStatus: 'alive',
      assets: { currency: 10, realEstate: [], businesses: [], stocks: [], vehicles: [], specialVehicles: [], ownedFactions: [], knowledgeReserve: [], ledger: [] },
      professions: [{ id: 'contract-1', name: '雇员', annualSalary: 1_200, employerName: '雇主组织', employerFactionId,
        salaryLastSettledAtHours: 0, salaryFractionalRemainder: 0, contractStatus: 'active' }] },
  };
  ignoreEmployeeWrites = false;
  corruptEmployeeLedger = false;
  corruptEmployerLedger = false;
  return fixture;
}
function faction() { return fixture.countries[0].cities[0].factions[0]; }

// Successful termination settles only fully accrued salary periods and verifies both sides.
{
  makeFixture();
  await service.terminateProfessionContract('character-1', 'contract-1');
  assert.equal(faction().assets.currency, 900);
  assert.equal(fixture.employee.assets.currency, 110);
  assert.equal(faction().assets.ledger.length, 1);
  assert.equal(faction().assets.ledger[0].amount, -100);
  assert.equal(fixture.employee.assets.ledger.length, 1);
  assert.equal(fixture.employee.assets.ledger[0].amount, 100);
  assert.equal(fixture.employee.professions[0].contractStatus, 'terminated');
  assert.equal(fixture.employee.professions[0].salaryLastSettledAtHours, 720);
}

// A silently ignored employee write must fail independent readback and roll back the earlier faction debit.
{
  makeFixture();
  ignoreEmployeeWrites = true;
  await assert.rejects(service.terminateProfessionContract('character-1', 'contract-1'), /员工合同终止或工资余额回读失败/u);
  assert.equal(faction().assets.currency, 1_000);
  assert.equal(faction().assets.ledger.length, 0);
  assert.equal(fixture.employee.assets.currency, 10);
  assert.equal(fixture.employee.professions[0].contractStatus, 'active');
  assert.equal(fixture.worldVersion, 0);
}

// A mismatched employer-side counterparty ledger cannot be accepted as a paired salary settlement.
{
  makeFixture();
  corruptEmployerLedger = true;
  await assert.rejects(service.terminateProfessionContract('character-1', 'contract-1'), /雇主工资扣款记录未能完整写入/u);
  assert.equal(faction().assets.currency, 1_000);
  assert.equal(fixture.employee.assets.currency, 10);
  assert.equal(fixture.employee.professions[0].contractStatus, 'active');
}

// A mismatched employee-side credit row also rolls back the already-written faction debit.
{
  makeFixture();
  corruptEmployeeLedger = true;
  await assert.rejects(service.terminateProfessionContract('character-1', 'contract-1'), /员工工资结算账本回读失败/u);
  assert.equal(faction().assets.currency, 1_000);
  assert.equal(faction().assets.ledger.length, 0);
  assert.equal(fixture.employee.assets.currency, 10);
  assert.equal(fixture.employee.professions[0].contractStatus, 'active');
}

// Underfunded employers fail closed: neither employee credit nor termination is committed.
{
  makeFixture({ employerBalance: 99 });
  await assert.rejects(service.terminateProfessionContract('character-1', 'contract-1'), /资金不足以结清/u);
  assert.equal(faction().assets.currency, 99);
  assert.equal(fixture.employee.assets.currency, 10);
  assert.equal(fixture.employee.professions[0].contractStatus, 'active');
}

// Partial, not-yet-due salary is not minted at termination; the contract is still terminal.
{
  makeFixture({ now: 719 });
  await service.terminateProfessionContract('character-1', 'contract-1');
  assert.equal(faction().assets.currency, 1_000);
  assert.equal(fixture.employee.assets.currency, 10);
  assert.equal(fixture.employee.assets.ledger.length, 0);
  assert.equal(fixture.employee.professions[0].contractStatus, 'terminated');
}

// Legacy external-payroll contracts retain their prior compatibility behavior.
{
  makeFixture({ employerFactionId: null });
  await service.terminateProfessionContract('character-1', 'contract-1');
  assert.equal(fixture.employee.assets.currency, 110);
  assert.equal(fixture.employee.assets.ledger[0].amount, 100);
  assert.equal(faction().assets.currency, 1_000);
}

// Future world ticks explicitly skip terminated contracts; the employment end does not affect other contracts.
const actionHandler = fs.readFileSync(path.join(root, 'services/actionHandler.ts'), 'utf8');
assert.match(actionHandler, /if \(profession\.contractStatus === 'terminated'\) return profession;/u);
const source = fs.readFileSync(path.join(root, 'services/professionalService.ts'), 'utf8');
assert.match(source, /员工合同终止或工资余额回读失败/u);
assert.match(source, /员工工资结算账本回读失败/u);
assert.match(source, /executeAuthoritativeMutation/u);

Module._load = originalLoad;
console.log('V20.69.3 profession termination: paired settlement, employee readback, rollback, arrears boundary, legacy compatibility and future payroll stop — PASS');
