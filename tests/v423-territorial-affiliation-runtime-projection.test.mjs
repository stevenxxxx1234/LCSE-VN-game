import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js');
const Module = require('node:module');
require.extensions['.ts'] = (mod, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  mod._compile(compiled, filename);
};
function create() {
  return init => {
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
    state = init(api.setState, api.getState, api);
    api.persist = { hasHydrated: () => true, rehydrate: async () => undefined };
    return api;
  };
}
const middleware = { persist: init => init, createJSONStorage: factory => factory() };
const idbStorage = { async getItem() { return null; }, async setItem() {}, async removeItem() {} };
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === 'zustand') return { create };
  if (request === 'zustand/middleware') return middleware;
  if (request === '../services/persistentStorage' || request === './persistentStorage') return { idbStorage };
  if (request === '../services/domainEventJournal') return {
    getDomainEventJournalReadSnapshot: () => ({ readiness: { ready: true }, journal: { schemaVersion: 1, events: [] } }),
  };
  return originalLoad.call(this, request, parent, isMain);
};

try {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const rules = require(path.join(root, 'domain/territorialAffiliationRules.ts'));
  const { useCharacterStore } = require(path.join(root, 'stores/useCharacterStore.ts'));
  const { useGameStore } = require(path.join(root, 'stores/useGameStore.ts'));
  const { ecsManager } = require(path.join(root, 'services/ecsManager.ts'));
  const { setAuthoritativeWriteContext } = require(path.join(root, 'domain/authoritativeWriteContext.ts'));

  const createInput = (overrides = {}) => ({
    affiliationId: 'territorial-affiliation:v423:001',
    territoryId: 'country:v423:aurora',
    territoryKind: 'country',
    territoryNameSnapshot: '曙光共和国',
    kind: 'citizen',
    startedAtWorldHours: 10,
    sourceEventId: 'event:territory-affiliation:v423:001',
    ...overrides,
  });
  const citizenA = rules.createTerritorialAffiliationRecord(createInput());
  const citizenB = rules.createTerritorialAffiliationRecord(createInput({
    affiliationId: 'territorial-affiliation:v423:002',
    territoryId: 'country:v423:meridian',
    territoryNameSnapshot: '子午联邦',
    sourceEventId: 'event:territory-affiliation:v423:002',
  }));
  assert.deepEqual(rules.validateTerritorialAffiliationRecords([citizenA, citizenB]), [],
    'multiple concurrent citizenship affiliations are valid; dual/multiple nationality is not collapsed into one string');
  const resident = rules.createTerritorialAffiliationRecord(createInput({
    affiliationId: 'territorial-affiliation:v423:003',
    territoryId: 'city:v423:harbor',
    territoryKind: 'city',
    territoryNameSnapshot: '海湾城',
    kind: 'resident',
    sourceEventId: 'event:territory-affiliation:v423:003',
  }));
  const military = rules.createTerritorialAffiliationRecord(createInput({
    affiliationId: 'territorial-affiliation:v423:004',
    territoryId: 'country:v423:aurora',
    territoryNameSnapshot: '曙光共和国',
    kind: 'military',
    militaryFactionId: 'faction:v423:armed-forces',
    sourceEventId: 'event:territorial-affiliation:v423:004',
  }));
  assert.deepEqual(rules.validateTerritorialAffiliationRecords([citizenA, citizenB, resident, military]), []);

  assert.throws(() => rules.createTerritorialAffiliationRecord(createInput({
    affiliationId: 'territorial-affiliation:v423:bad-military',
    kind: 'military',
  })), /MILITARY_AUTHORITY_REQUIRED/);
  assert.throws(() => rules.createTerritorialAffiliationRecord(createInput({
    affiliationId: 'territorial-affiliation:v423:bad-citizen',
    militaryFactionId: 'faction:v423:army',
  })), /MILITARY_AUTHORITY_NOT_APPLICABLE/);
  assert.throws(() => rules.appendTerritorialAffiliationRecord([citizenA], createInput({
    affiliationId: citizenA.affiliationId,
  })), /DUPLICATE_ID/);
  assert.throws(() => rules.appendTerritorialAffiliationRecord([citizenA], createInput({
    affiliationId: 'territorial-affiliation:v423:duplicate-active',
  })), /DUPLICATE_ACTIVE_IDENTITY/);
  assert.throws(() => rules.appendTerritorialAffiliationRecord([citizenA], createInput({
    affiliationId: 'territorial-affiliation:v423:another-country',
    territoryId: citizenB.territoryId,
    territoryNameSnapshot: citizenB.territoryNameSnapshot,
    sourceEventId: 'event:territorial-affiliation:v423:another-country',
  })), /DUPLICATE_ACTIVE_IDENTITY/);

  const ended = rules.endTerritorialAffiliation([citizenA, citizenB], citizenA.affiliationId, 30, 'event:territorial-affiliation-ended:v423:001');
  assert.equal(ended.changed, true);
  assert.equal(ended.records.length, 2, 'ending an affiliation preserves the historical row instead of deleting it');
  assert.equal(ended.updatedRecord.status, 'ended');
  assert.equal(ended.updatedRecord.endedAtWorldHours, 30);
  assert.equal(ended.updatedRecord.endedByEventId, 'event:territorial-affiliation-ended:v423:001');
  const replay = rules.endTerritorialAffiliation(ended.records, citizenA.affiliationId, 30, 'event:territorial-affiliation-ended:v423:001');
  assert.equal(replay.changed, false, 'the same end event is idempotent');
  assert.equal(replay.records.length, 2);
  assert.equal(replay.records[1].affiliationId, citizenB.affiliationId,
    'renouncing one nationality does not implicitly renounce other citizenships');
  assert.throws(() => rules.endTerritorialAffiliation(ended.records, citizenA.affiliationId, 31, 'event:territorial-affiliation-ended:v423:conflict'),
    /ALREADY_ENDED/);
  assert.throws(() => rules.endTerritorialAffiliation([citizenA], citizenA.affiliationId, 9, 'event:territorial-affiliation-ended:v423:before'),
    /END_BEFORE_START/);

  const appended = rules.appendTerritorialAffiliationRecord([citizenA], createInput({
    affiliationId: 'territorial-affiliation:v423:reacquired',
    sourceEventId: 'event:territorial-affiliation:v423:reacquired',
    startedAtWorldHours: 40,
  }).kind === 'unused' ? citizenB : {
    ...createInput({
      affiliationId: 'territorial-affiliation:v423:reacquired',
      sourceEventId: 'event:territorial-affiliation:v423:reacquired',
      startedAtWorldHours: 40,
    }),
    territoryId: 'country:v423:aurora',
    kind: 'resident',
  }));
  assert.equal(appended.length, 2);
  assert.equal(appended[0].status, 'active');
  assert.equal(appended[1].kind, 'resident',
    'different affiliation kinds remain independent even for the same territory');

  // CharacterStore explicitly reconstructs Character objects; this verifies the
  // new A-layer extension survives its real sanitizer/ECS write/readback path.
  useGameStore.setState({ gameTimeInHours: 50, worldVersion: 0 });
  const characterId = 'char_v423_territorial_identity';
  const initial = useCharacterStore.getState().sanitizeAndCalculateStats({
    characterId,
    name: '领地身份整链测试角色',
    gender: '男性',
    description: '测试简介',
    personalityTraitsText: '测试性格',
    skills: [],
    combatStats: {},
    location: { countryName: '异地共和国', cityName: '异地城市' },
    territorialAffiliations: [citizenA, citizenB, resident],
  }, {});
  assert.equal(initial.characterId, characterId);
  assert.deepEqual(initial.territorialAffiliations, [citizenA, citizenB, resident]);
  ecsManager.addEntity({ id: characterId, components: { character: { ...initial, entityVersion: 1 } } });
  const before = useCharacterStore.getState().getAllCharacters().find(row => row.characterId === characterId);
  assert.deepEqual(before.territorialAffiliations, [citizenA, citizenB, resident]);

  setAuthoritativeWriteContext('v423-test-unrelated-update');
  try {
    useCharacterStore.getState()._internal_updateCharacter(characterId, {
      description: '与领地身份无关的普通资料更新',
    }, { origin: 'test:v423-unrelated-character-update' });
  } finally {
    setAuthoritativeWriteContext(null);
  }
  const afterUnrelated = useCharacterStore.getState().getAllCharacters().find(row => row.characterId === characterId);
  assert.deepEqual(afterUnrelated.territorialAffiliations, [citizenA, citizenB, resident],
    'unrelated Character updates cannot erase A-layer affiliation history');

  setAuthoritativeWriteContext('v423-test-physical-location-update');
  try {
    useCharacterStore.getState()._internal_updateCharacter(characterId, {
      location: { countryName: '远方共和国', cityName: '远方城市' },
    }, { origin: 'test:v423-physical-location-update' });
  } finally {
    setAuthoritativeWriteContext(null);
  }
  const afterMove = useCharacterStore.getState().getAllCharacters().find(row => row.characterId === characterId);
  assert.equal(afterMove.location.countryName, '远方共和国');
  assert.deepEqual(afterMove.territorialAffiliations, [citizenA, citizenB, resident],
    'physical travel changes Location but does not create or erase citizenship/residency');

  const noAffiliation = useCharacterStore.getState().sanitizeAndCalculateStats({
    characterId: 'char_v423_no_auto_migration',
    name: '旧档身份兼容测试角色',
    gender: '男性',
    description: '测试简介',
    personalityTraitsText: '测试性格',
    skills: [],
    combatStats: {},
    location: { countryName: '原所在地', cityName: '原城市' },
  }, {});
  assert.equal(noAffiliation.territorialAffiliations, undefined,
    'legacy character Location alone is never auto-migrated into a nationality or resident affiliation');

  assert.throws(() => useCharacterStore.getState().sanitizeAndCalculateStats({
    characterId: 'char_v423_corrupt_affiliation',
    name: '畸形身份记录测试角色',
    gender: '男性',
    description: '测试简介',
    personalityTraitsText: '测试性格',
    skills: [],
    combatStats: {},
    location: { countryName: '测试国', cityName: '测试城' },
    territorialAffiliations: [{ ...citizenA, territoryId: '' }],
  }, {}), /CHARACTER_TERRITORIAL_AFFILIATIONS_INVALID/,
  'malformed identity evidence rejects the Character rebuild instead of silently dropping historical affiliation data');

  console.log('V423 A-layer territorial affiliation model, multi-nationality, append-only departure and CharacterStore runtime projection — PASS');
} finally {
  Module._load = originalLoad;
}
