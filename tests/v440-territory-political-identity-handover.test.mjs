import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import Module from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const commandTypes = require('../.test-build/domain/gameCommand.js');
const originalLoad = Module._load;

const governmentId = 'faction:v440:government';
const legalOwnerOneId = 'faction:v440:owner-one';
const legalOwnerTwoId = 'faction:v440:owner-two';
const controllerOneId = 'faction:v440:controller-one';
const controllerTwoId = 'faction:v440:controller-two';
const sovereignOneId = 'faction:v440:sovereign-one';
const sovereignTwoId = 'faction:v440:sovereign-two';
const governmentActor = 'char_v440_government_controller';
const ownerOneActor = 'char_v440_owner_one_controller';
const ownerTwoActor = 'char_v440_owner_two_controller';
const controllerOneActor = 'char_v440_control_one_controller';
const controllerTwoActor = 'char_v440_control_two_controller';
const sovereignOneActor = 'char_v440_sovereign_one_controller';
const sovereignTwoActor = 'char_v440_sovereign_two_controller';
const outsiderActor = 'char_v440_outsider';

const faction = (id, name, controllerCharacterId) => ({
  id, name, tier: 2, description: '', leader: '', members: [], memberCharacterIds: [],
  roleAssignments: [], assets: {}, diplomacy: [],
  organizationType: id === governmentId ? 'government' : 'association',
  controllerCharacterId,
});
let countries = [{
  id: 'country:v440:north',
  name: '北境共和国',
  description: '',
  territorialGovernance: {
    schemaVersion: 1,
    governingFactionId: governmentId,
    establishedAtWorldHours: 1,
    establishedByCharacterId: governmentActor,
    sourceEventId: 'evt:v440:country-charter',
  },
  factions: [
    faction(governmentId, '北境政府', governmentActor),
    faction(legalOwnerOneId, '第一法理所有者', ownerOneActor),
    faction(legalOwnerTwoId, '第二法理所有者', ownerTwoActor),
    faction(controllerOneId, '第一实际控制方', controllerOneActor),
    faction(controllerTwoId, '第二实际控制方', controllerTwoActor),
    faction(sovereignOneId, '第一主权方', sovereignOneActor),
    faction(sovereignTwoId, '第二主权方', sovereignTwoActor),
  ],
  cities: [],
}];
let worldVersion = 0;
let gameTimeInHours = 400;
const characters = [
  governmentActor, ownerOneActor, ownerTwoActor,
  controllerOneActor, controllerTwoActor,
  sovereignOneActor, sovereignTwoActor, outsiderActor,
].map(characterId => ({ characterId, name: characterId, lifeStatus: 'alive' }));
const receipts = new Map();
const attempts = [];

const useWorldStore = { getState: () => ({
  countries,
  async _internal_setCountries(next) {
    countries = next;
    worldVersion += 1;
  },
}) };
const useCharacterStore = { getState: () => ({ getAllCharacters: () => characters }) };
const useGameStore = { getState: () => ({ worldVersion, gameTimeInHours }) };
const executeAuthoritativeMutation = async input => {
  assert.equal(commandTypes.isGameCommandType(input.commandType), true,
    `unregistered command type: ${input.commandType}`);
  const prior = receipts.get(input.commandId);
  if (prior) return structuredClone(prior);
  if (input.expectedWorldVersion !== worldVersion) throw new Error('MOCK_WORLD_VERSION_CONFLICT');
  const snapshot = structuredClone(countries);
  const version = worldVersion;
  try {
    const result = await input.mutate();
    const saved = structuredClone(result);
    receipts.set(input.commandId, saved);
    attempts.push({ commandId: input.commandId, commandType: input.commandType, eventId: input.eventId, status: 'committed' });
    return structuredClone(saved);
  } catch (error) {
    countries = snapshot;
    worldVersion = version;
    attempts.push({ commandId: input.commandId, commandType: input.commandType, eventId: input.eventId, status: 'rolled_back', error: String(error) });
    throw error;
  }
};

Module._load = function(request, parent, isMain) {
  if (request === '../stores/useWorldStore') return { useWorldStore };
  if (request === '../stores/useCharacterStore') return { useCharacterStore };
  if (request === '../stores/useGameStore') return { useGameStore };
  if (request === './authoritativeMutation') return { executeAuthoritativeMutation };
  return originalLoad.call(this, request, parent, isMain);
};

try {
  const source = readFileSync(new URL('../services/territoryGovernanceOperationsService.ts', import.meta.url), 'utf8');
  const javascript = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const filename = path.resolve(new URL('../.test-build/services/territoryGovernanceOperationsService.js', import.meta.url).pathname);
  const serviceModule = new Module(filename);
  serviceModule.filename = filename;
  serviceModule.paths = Module._nodeModulePaths(path.dirname(filename));
  serviceModule._compile(javascript, filename);
  const service = serviceModule.exports;

  for (const commandType of [
    'territory.state.legal-owner.change',
    'territory.state.controller.change',
    'territory.state.sovereignty.change',
  ]) assert.equal(commandTypes.isGameCommandType(commandType), true);

  await service.initializeTerritoryState({
    territoryId: 'country:v440:north', territoryKind: 'country',
    actorCharacterId: governmentActor, requestId: 'request:v440:init',
  });

  let state = countries[0].territorialState;
  const initial = await service.changeTerritoryLegalOwner({
    territoryId: 'country:v440:north', territoryKind: 'country',
    nextFactionId: legalOwnerOneId, actorCharacterId: governmentActor,
    requestId: 'request:v440:owner-initial', reason: '登记初始法理所有权。',
  });
  assert.equal(initial.legalOwnerFactionId, legalOwnerOneId);

  const afterOwner = await service.changeTerritoryController({
    territoryId: 'country:v440:north', territoryKind: 'country',
    nextFactionId: controllerOneId, actorCharacterId: governmentActor,
    requestId: 'request:v440:controller-initial', reason: '明确登记当前实际控制方。',
  });
  assert.equal(afterOwner.controllerFactionId, controllerOneId);
  assert.equal(afterOwner.legalOwnerFactionId, legalOwnerOneId);

  const afterController = await service.changeTerritorySovereignty({
    territoryId: 'country:v440:north', territoryKind: 'country',
    nextFactionId: sovereignOneId, actorCharacterId: governmentActor,
    requestId: 'request:v440:sovereign-initial', reason: '明确登记当前主权主体。',
  });
  assert.equal(afterController.sovereignFactionId, sovereignOneId);
  assert.equal(afterController.legalOwnerFactionId, legalOwnerOneId);
  assert.equal(afterController.controllerFactionId, controllerOneId);

  await assert.rejects(service.changeTerritoryLegalOwner({
    territoryId: 'country:v440:north', territoryKind: 'country',
    nextFactionId: legalOwnerTwoId, actorCharacterId: governmentActor,
    requestId: 'request:v440:gov-cannot-transfer-owner', reason: '试图越过现所有者。',
  }), /TERRITORIAL_AUTHORITY_ACTOR_UNAUTHORIZED/);
  await assert.rejects(service.changeTerritoryLegalOwner({
    territoryId: 'country:v440:north', territoryKind: 'country',
    nextFactionId: legalOwnerTwoId, actorCharacterId: outsiderActor,
    requestId: 'request:v440:outsider-owner', reason: '外部角色无权转移。',
  }), /TERRITORIAL_AUTHORITY_ACTOR_UNAUTHORIZED/);

  const transferredOwner = await service.changeTerritoryLegalOwner({
    territoryId: 'country:v440:north', territoryKind: 'country',
    nextFactionId: legalOwnerTwoId, actorCharacterId: ownerOneActor,
    requestId: 'request:v440:owner-transfer', reason: '法理所有者 Controller 明确签署转移。',
  });
  assert.equal(transferredOwner.legalOwnerFactionId, legalOwnerTwoId);
  assert.equal(transferredOwner.controllerFactionId, controllerOneId);
  assert.equal(transferredOwner.sovereignFactionId, sovereignOneId);

  await assert.rejects(service.changeTerritoryController({
    territoryId: 'country:v440:north', territoryKind: 'country',
    nextFactionId: controllerTwoId, actorCharacterId: ownerTwoActor,
    requestId: 'request:v440:owner-cannot-transfer-control', reason: '所有权不等于实际控制权。',
  }), /TERRITORIAL_AUTHORITY_ACTOR_UNAUTHORIZED/);

  const transferredController = await service.changeTerritoryController({
    territoryId: 'country:v440:north', territoryKind: 'country',
    nextFactionId: controllerTwoId, actorCharacterId: controllerOneActor,
    requestId: 'request:v440:control-transfer', reason: '现控制方 Controller 明确交接控制权。',
  });
  assert.equal(transferredController.controllerFactionId, controllerTwoId);
  assert.equal(transferredController.legalOwnerFactionId, legalOwnerTwoId);
  assert.equal(transferredController.sovereignFactionId, sovereignOneId);

  await assert.rejects(service.changeTerritorySovereignty({
    territoryId: 'country:v440:north', territoryKind: 'country',
    nextFactionId: sovereignTwoId, actorCharacterId: controllerTwoActor,
    requestId: 'request:v440:controller-cannot-transfer-sovereignty', reason: '实际控制不等于主权。',
  }), /TERRITORIAL_AUTHORITY_ACTOR_UNAUTHORIZED/);

  const transferredSovereignty = await service.changeTerritorySovereignty({
    territoryId: 'country:v440:north', territoryKind: 'country',
    nextFactionId: sovereignTwoId, actorCharacterId: sovereignOneActor,
    requestId: 'request:v440:sovereignty-transfer', reason: '现主权方 Controller 明确移交主权。',
  });
  assert.equal(transferredSovereignty.sovereignFactionId, sovereignTwoId);
  assert.equal(transferredSovereignty.legalOwnerFactionId, legalOwnerTwoId);
  assert.equal(transferredSovereignty.controllerFactionId, controllerTwoId);

  const releaseOwner = await service.changeTerritoryLegalOwner({
    territoryId: 'country:v440:north', territoryKind: 'country',
    nextFactionId: null, actorCharacterId: ownerTwoActor,
    requestId: 'request:v440:owner-release', reason: '法理所有者依法放弃该项登记。',
  });
  assert.equal(releaseOwner.legalOwnerFactionId, undefined);
  assert.equal(releaseOwner.controllerFactionId, controllerTwoId);
  assert.equal(releaseOwner.sovereignFactionId, sovereignTwoId);

  await assert.rejects(service.changeTerritoryLegalOwner({
    territoryId: 'country:v440:north', territoryKind: 'country',
    nextFactionId: null, actorCharacterId: governmentActor,
    requestId: 'request:v440:owner-already-unset', reason: '不能对空所有权重复释放。',
  }), /TERRITORY_POLITICAL_IDENTITY_NO_CHANGE|TERRITORY_POLITICAL_IDENTITY_NOT_CONFIGURED/);

  await assert.rejects(service.changeTerritorySovereignty({
    territoryId: 'country:v440:north', territoryKind: 'country',
    nextFactionId: 'faction:v440:missing', actorCharacterId: sovereignTwoActor,
    requestId: 'request:v440:missing-sovereign', reason: '目标 Faction 不存在。',
  }), /TERRITORY_STATE_FACTION_NOT_FOUND/);

  await assert.rejects(service.changeTerritorySovereignty({
    territoryId: 'country:v440:north', territoryKind: 'country',
    nextFactionId: sovereignOneId, actorCharacterId: sovereignTwoActor,
    requestId: 'request:v440:forbidden-reason', reason: '克鲁苏的力量统治一切。',
  }), /TERRITORY_POLITICAL_IDENTITY_CHANGE_REASON_FORBIDDEN/);

  state = countries[0].territorialState;
  assert.equal(state.legalOwnerFactionId, undefined);
  assert.equal(state.controllerFactionId, controllerTwoId);
  assert.equal(state.sovereignFactionId, sovereignTwoId);
  assert.ok(state.transitions.slice(1).every(row => row.changedFacets.length === 1));
  assert.ok(attempts.every(row => ['committed', 'rolled_back'].includes(row.status)),
    'every attempted command is explicitly committed or rolled back in the transaction adapter');

  console.log('V440 legal owner, actual controller and sovereignty initialization/transfer/release use distinct current-holder Controller authorization with no cross-facet side effects — PASS');
} finally {
  Module._load = originalLoad;
}
