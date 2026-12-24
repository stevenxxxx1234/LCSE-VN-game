import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ts;
try {
  ts = require('typescript');
} catch {
  // This is only a container fallback; normal project installs resolve the declared
  // TypeScript devDependency above, including on Windows.
  ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js');
}
const Module = require('node:module');

// The application uses Zustand 4.5.x, but the container has no installed node_modules
// and registry access is unavailable. This narrow test shim provides the Store API
// contract only; application Store modules, Adapter and read-only entrypoint are the
// actual project source files loaded below. It does not emulate persistence or claim
// browser/Zustand package E2E coverage.
require.extensions['.ts'] = (mod, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      experimentalDecorators: true,
    },
  }).outputText;
  mod._compile(compiled, filename);
};

const createdStores = [];
function create() {
  return initializer => {
    let state;
    const listeners = new Set();
    const api = selector => selector ? selector(state) : state;
    api.getState = () => state;
    api.setState = (partial, replace = false) => {
      const patch = typeof partial === 'function' ? partial(state) : partial;
      state = replace ? patch : { ...state, ...patch };
      for (const listener of listeners) listener(state);
    };
    api.subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
    state = initializer(api.setState, api.getState, api);
    api.persist = { hasHydrated: () => true, rehydrate: async () => undefined };
    createdStores.push(api);
    return api;
  };
}
const middleware = {
  persist: initializer => initializer,
  createJSONStorage: factory => factory(),
};
const domainJournalStorage = JSON.stringify({ schemaVersion: 1, events: [] });
const idbStorageShim = {
  async getItem(key) { return key === 'visualNovelDomainEventJournal_v1' ? domainJournalStorage : null; },
  async setItem() { throw new Error('FORBIDDEN_RUNTIME_TEST_STORAGE_WRITE'); },
  async removeItem() { throw new Error('FORBIDDEN_RUNTIME_TEST_STORAGE_DELETE'); },
};
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === 'zustand') return { create };
  if (request === 'zustand/middleware') return middleware;
  if (request === '../services/persistentStorage' || request === './persistentStorage') return { idbStorage: idbStorageShim };
  return originalLoad.call(this, request, parent, isMain);
};

const runtime = require('../domain/lcse/professionHireShadowRuntime.ts');
const adapterModule = require('../domain/lcse/professionHireAdapter.ts');
const adapter = adapterModule.professionHireLcseAdapter;
const characterStoreModule = require('../stores/useCharacterStore.ts');
const worldStoreModule = require('../stores/useWorldStore.ts');
const gameStoreModule = require('../stores/useGameStore.ts');
const { useCharacterStore } = characterStoreModule;
const { useWorldStore } = worldStoreModule;
const { useGameStore } = gameStoreModule;
const { SkillType } = require('../types.ts');
const professionalService = require('../services/professionalService.ts');

const request = {
  operationType: 'profession.hire',
  idempotencyKey: 'shadow-runtime-isolation-001',
  principalId: 'player-main',
  activePrincipalId: 'player-main',
  principalKind: 'PLAYER',
  actorId: 'char-shadow-001',
  requestedAt: 100,
  input: {
    contractId: 'contract-shadow-001', characterId: 'char-shadow-001', factionId: 'faction-shadow-001',
    skillId: 'skill-shadow-001', jobOpeningId: 'opening-shadow-001', positionName: '财务分析师',
    description: '负责财务分析与投资风控', annualSalary: 12000, tier: 2,
    requiredSkillCategory: 'life_profession', requiredSkillSubCategory: '金融投资',
  },
};
const character = {
  characterId: 'char-shadow-001', name: '测试角色', lifeStatus: 'alive', entityVersion: 5,
  skills: [{ id: 'skill-shadow-001', name: '金融投资', description: '测试技能', type: SkillType.LIFE,
    tier: 2, subTier: 0, currentEP: 0, category: 'life_profession', subCategory: '金融投资' }],
  professions: [], combatStats: { cultivationLevel: { tier: 2 } },
};
const opening = {
  id: 'opening-shadow-001', title: '财务分析师', description: '负责财务分析与投资风控',
  requiredSkillCategory: 'life_profession', requiredSkillSubCategory: '金融投资',
  minimumSkillTier: 1, positionTier: 2, annualSalary: 12000, openingsRemaining: 1,
  active: true, source: 'manual', department: '财务部', businessDomain: '财务分析',
};
const faction = {
  id: 'faction-shadow-001', tier: 3, assets: { currency: 10000 }, memberCharacterIds: [], enrollments: [],
  jobOpenings: [opening],
};
const country = { cities: [{ factions: [faction] }] };
useCharacterStore.setState({
  getAllCharacters: () => [character],
  getProtagonist: () => character,
});
useWorldStore.setState({ countries: [country] });
useGameStore.setState({ worldVersion: 12, gameTimeInHours: 100 });

const originalAdapterMethods = {
  createContracts: adapter.createContracts,
  prepare: adapter.prepare,
  independentCheck: adapter.independentCheck,
  execute: adapter.execute,
  readback: adapter.readback,
  recoverOutcome: adapter.recoverOutcome,
};
const originalHire = professionalService.hireCharacterToFaction;
const callOrder = [];
const forbiddenCalls = { execute: 0, readback: 0, recoverOutcome: 0, hireWriter: 0 };
adapter.createContracts = async (...args) => { callOrder.push('createContracts'); return originalAdapterMethods.createContracts(...args); };
adapter.prepare = async (...args) => { callOrder.push('prepare'); return originalAdapterMethods.prepare(...args); };
adapter.independentCheck = async (...args) => { callOrder.push('independentCheck'); return originalAdapterMethods.independentCheck(...args); };
adapter.execute = async () => { forbiddenCalls.execute += 1; throw new Error('FORBIDDEN_EXECUTE_PATH'); };
adapter.readback = async () => { forbiddenCalls.readback += 1; throw new Error('FORBIDDEN_READBACK_PATH'); };
adapter.recoverOutcome = async () => { forbiddenCalls.recoverOutcome += 1; throw new Error('FORBIDDEN_RECOVERY_PATH'); };
professionalService.hireCharacterToFaction = async () => { forbiddenCalls.hireWriter += 1; throw new Error('FORBIDDEN_HIRE_WRITER'); };

let storeWrites = 0;
const unsubscribe = [useCharacterStore, useWorldStore, useGameStore].map(store => store.subscribe(() => { storeWrites += 1; }));
const beforeState = {
  character: { characterId: character.characterId, entityVersion: character.entityVersion, professions: structuredClone(character.professions) },
  countries: structuredClone(useWorldStore.getState().countries),
  world: { worldVersion: useGameStore.getState().worldVersion, gameTimeInHours: useGameStore.getState().gameTimeInHours },
};

const result = await runtime.runLiveProfessionHireShadow(request);
assert.deepEqual(callOrder, ['createContracts', 'prepare', 'independentCheck']);
assert.equal(result.capture.executionInvocations, 0);
assert.equal(result.capture.mutationInvocations, 0);
assert.equal(result.capture.adapterVersion, '2.0.0');
assert.equal(result.capture.prepared.snapshot.worldVersion, 12);
assert.equal(result.capture.prepared.snapshot.structures.find(row => row.structureId === character.characterId)?.entityVersion, 5);
assert.equal(result.evaluation.differential.status, 'MATCH', JSON.stringify(result.evaluation.differential));
assert.equal(result.evaluation.evidenceGraphCheck.status, 'PASS');
assert.equal(result.unifiedDomainOperation.noMutation, true);
assert.equal(result.unifiedDomainOperation.report.trustSource, 'TRUSTED_APPLICATION_REGISTRY');
assert.equal(result.unifiedDomainOperation.report.operationType, 'profession.hire');
assert.equal(result.unifiedDomainOperation.report.pId, 'TRUE');
assert.equal(result.unifiedDomainOperation.report.pExec, 'TRUE');
assert.equal(result.unifiedDomainOperation.report.pTask, 'UNKNOWN', 'post-commit task facts must remain unknown during read-only Shadow');
assert.equal(result.unifiedDomainOperation.report.executionAuthorized, false);
assert.equal(result.unifiedDomainOperation.report.productionWriteEnabled, false);
assert.equal(result.unifiedDomainOperation.report.globalCompleteness, false);
assert.equal(result.unifiedDomainOperation.mappedPId, 5);
assert.equal(result.unifiedDomainOperation.mappedPExec, 7);
assert.equal(result.unifiedDomainOperation.deferredPTask.length, 5);
assert.equal(result.unifiedDomainOperation.report.status, 'BLOCKED_UNRESOLVED', JSON.stringify(result.unifiedDomainOperation.report));
assert.equal(result.unifiedDomainOperation.report.operatorKindsValidated.join(','), 'IDENTIFY,RELATE,CONSTRAIN,TRANSFORM,VERIFY');
assert.ok(result.unifiedDomainOperation.relationEvidence.some(ref => ref.includes('world-store:job-opening:')));

const validScheduleResult = await runtime.runLiveProfessionHireShadow({ ...request, idempotencyKey: 'shadow-runtime-isolation-002',
  input: { ...request.input, schedule: { title: '可选排班', blocks: [{ daysOfWeek: [1, 2, 3], startHour: 9, endHour: 17 }] } } });
assert.equal(validScheduleResult.evaluation.differential.status, 'MATCH', JSON.stringify(validScheduleResult.evaluation.differential));
assert.equal(validScheduleResult.evaluation.evidenceGraphCheck.status, 'PASS');
await assert.rejects(() => runtime.runLiveProfessionHireShadow({ ...request, idempotencyKey: 'shadow-runtime-isolation-003',
  input: { ...request.input, schedule: { blocks: [{ daysOfWeek: [8], startHour: 17, endHour: 9 }] } } }), /排班时段|排班表/);
assert.deepEqual(forbiddenCalls, { execute: 0, readback: 0, recoverOutcome: 0, hireWriter: 0 });
assert.equal(storeWrites, 0, 'read-only adapter stages must not invoke Zustand setState');
assert.deepEqual({ character: { characterId: character.characterId, entityVersion: character.entityVersion, professions: character.professions },
  countries: useWorldStore.getState().countries, world: { worldVersion: useGameStore.getState().worldVersion,
    gameTimeInHours: useGameStore.getState().gameTimeInHours } }, beforeState);

// Exercise the production persisted-provenance wrapper against the actual LCSE and
// TurnHistory Store modules, actual DomainEventJournal readiness API, and actual
// IndexedDB readonly reader. Only the IndexedDB engine is an isolated deterministic
// test double; no live save, Store mutation or database write is possible.
const { useLcseRuntimeStore } = require('../stores/useLcseRuntimeStore.ts');
const { useTurnHistoryStore, TURN_HISTORY_STORAGE_KEY } = require('../stores/useTurnHistoryStore.ts');
const journalModule = require('../services/domainEventJournal.ts');
const { LCSE_RUNTIME_PERSIST_VERSION, LCSE_RUNTIME_STORAGE_KEY } = require('../domain/lcse/persistence.ts');
await journalModule.hydrateDomainEventJournal();
assert.equal(journalModule.getDomainEventJournalReadSnapshot().readiness.ready, true);
const runtimePersistedValues = new Map([
  [LCSE_RUNTIME_STORAGE_KEY, JSON.stringify({ state: { runs: [] }, version: LCSE_RUNTIME_PERSIST_VERSION })],
  [TURN_HISTORY_STORAGE_KEY, JSON.stringify({ state: { snapshots: [] }, version: 1 })],
  ['visualNovelDomainEventJournal_v1', domainJournalStorage],
]);
const runtimeIdbTransactions = [];
let runtimeDbCloseCount = 0;
let runtimeIdbMutationCalls = 0;
const runtimeFakeDb = {
  close() { runtimeDbCloseCount += 1; },
  transaction(storeName, mode) {
    runtimeIdbTransactions.push({ storeName, mode });
    assert.equal(storeName, 'kv');
    assert.equal(mode, 'readonly');
    const queued = [];
    const transaction = {
      objectStore(name) {
        assert.equal(name, 'kv');
        return {
          get(key) {
            const request = { result: undefined, onsuccess: null, onerror: null };
            queued.push(() => {
              request.result = key.startsWith('__vn_deleted__:') ? undefined : runtimePersistedValues.get(key);
              request.onsuccess?.();
            });
            return request;
          },
          put() { runtimeIdbMutationCalls += 1; throw new Error('FORBIDDEN_INDEXEDDB_WRITE'); },
          delete() { runtimeIdbMutationCalls += 1; throw new Error('FORBIDDEN_INDEXEDDB_DELETE'); },
        };
      },
    };
    queueMicrotask(() => { queued.forEach(run => run()); queueMicrotask(() => transaction.oncomplete?.()); });
    return transaction;
  },
};
const originalIndexedDB = globalThis.indexedDB;
globalThis.indexedDB = { open(name, version) {
  assert.equal(name, 'vn_simulator_persist_v9');
  assert.equal(version, undefined, 'the resolver may only open the already-existing database');
  const request = { result: runtimeFakeDb, onsuccess: null, onerror: null, onupgradeneeded: null };
  queueMicrotask(() => request.onsuccess?.());
  return request;
} };
const persistedResolver = require('../services/lcse/persistedProvenanceResolver.ts');
const wrapperReport = await persistedResolver.resolvePersistedLcseRunProvenance('absent-run-in-isolated-fixture');
assert.equal(wrapperReport.status, 'UNRESOLVED');
assert.ok(wrapperReport.blockers.includes('LCSE_RUN_NOT_FOUND'));
assert.deepEqual(runtimeIdbTransactions, [{ storeName: 'kv', mode: 'readonly' }]);
assert.equal(runtimeDbCloseCount, 1);
assert.equal(runtimeIdbMutationCalls, 0);
assert.equal(useLcseRuntimeStore.getState().runs.length, 0);
assert.equal(useTurnHistoryStore.getState().snapshots.length, 0);
assert.equal(journalModule.getDomainEventJournalReadSnapshot().readiness.pendingPersistenceWrites, 0);
globalThis.indexedDB = originalIndexedDB;

// Bad operation types are rejected before any read adapter stage.
await assert.rejects(() => runtime.runLiveProfessionHireShadow({ ...request, operationType: 'inventory.transfer' }), /PROFESSION_HIRE_SHADOW_OPERATION_MISMATCH/);
assert.deepEqual(callOrder, ['createContracts', 'prepare', 'independentCheck',
  'createContracts', 'prepare', 'independentCheck', 'createContracts']);
assert.deepEqual(forbiddenCalls, { execute: 0, readback: 0, recoverOutcome: 0, hireWriter: 0 });

for (const off of unsubscribe) off();
adapter.createContracts = originalAdapterMethods.createContracts;
adapter.prepare = originalAdapterMethods.prepare;
adapter.independentCheck = originalAdapterMethods.independentCheck;
adapter.execute = originalAdapterMethods.execute;
adapter.readback = originalAdapterMethods.readback;
adapter.recoverOutcome = originalAdapterMethods.recoverOutcome;
professionalService.hireCharacterToFaction = originalHire;
Module._load = originalLoad;

console.log(`V20.65.70 real Store modules + production profession.hire Adapter + unified LCSE kernel Shadow runtime isolation tests passed (${createdStores.length} isolated Store instances; Zustand API shim, not browser E2E).`);
