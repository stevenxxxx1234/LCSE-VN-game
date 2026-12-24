import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import Module from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const {
  createGameCommand,
  fingerprintGameCommand,
  GameCommandExecutor,
  isGameCommandType,
} = require('../.test-build/domain/gameCommand.js');
const { createDomainEvent } = require('../.test-build/domain/domainEvent.js');
const { runTransactionLifecycle } = require('../.test-build/domain/transactionBoundary.js');
const affiliationRules = require('../.test-build/domain/territorialAffiliationRules.js');

const controllerNorth = 'char_v426_north_controller';
const controllerCity = 'char_v426_city_controller';
const controllerSouth = 'char_v426_south_controller';
const ownerNorth = 'char_v426_owner_north';
const subjectId = 'char_v426_subject';
const outsiderId = 'char_v426_outsider';

const faction = (id, name, extra = {}) => ({
  id, name, tier: 1, description: '', leader: '', members: [],
  memberCharacterIds: [], roleAssignments: [], assets: {}, diplomacy: [], ...extra,
});
const buildWorld = () => [{
  id: 'country:v426:north',
  name: '北境共和国',
  description: '',
  territorialAuthority: {
    schemaVersion: 1,
    citizenshipIssuerFactionId: 'faction:v426:north-government',
    residencyIssuerFactionId: 'faction:v426:north-government',
    militaryRecruitmentAuthorityFactionId: 'faction:v426:north-government',
    militaryFactionIds: ['faction:v426:north-armed-forces'],
  },
  factions: [faction('faction:v426:north-government', '北境政务机关', {
    ownerCharacterId: ownerNorth,
    controllerCharacterId: controllerNorth,
  })],
  cities: [{
    id: 'city:v426:harbor',
    name: '海湾城',
    description: '',
    population: 20_000,
    parentRegionId: 'country:v426:north',
    territorialAuthority: {
      schemaVersion: 1,
      residencyIssuerFactionId: 'faction:v426:harbor-registrar',
    },
    factions: [
      faction('faction:v426:harbor-registrar', '海湾城居民登记处', {
        controllerCharacterId: controllerCity,
      }),
      faction('faction:v426:north-armed-forces', '北境防务组织'),
    ],
  }],
}, {
  id: 'country:v426:south',
  name: '南境联邦',
  description: '',
  territorialAuthority: {
    schemaVersion: 1,
    citizenshipIssuerFactionId: 'faction:v426:south-government',
    residencyIssuerFactionId: 'faction:v426:south-government',
  },
  factions: [faction('faction:v426:south-government', '南境政务机关', {
    controllerCharacterId: controllerSouth,
  })],
  cities: [],
}];

const priorSouthCitizenship = {
  schemaVersion: 1,
  affiliationId: 'territorial-affiliation:v426:legacy-south',
  territoryId: 'country:v426:south',
  territoryKind: 'country',
  territoryNameSnapshot: '南境联邦',
  kind: 'citizen',
  status: 'active',
  startedAtWorldHours: 5,
  sourceEventId: 'evt:legacy:v426:south-citizenship',
};
const makeCharacter = (characterId, extra = {}) => ({
  characterId,
  entityVersion: 0,
  name: characterId,
  gender: '男性',
  lifeStatus: 'alive',
  location: { countryName: '南境联邦', cityName: '南境旧城' },
  relationships: [{ targetCharacterId: outsiderId, relationType: 'friend', affinity: 55 }],
  affinities: [],
  professions: [{ id: 'profession:v426:worker', name: '工匠', employerFactionId: 'faction:v426:north-government', contractStatus: 'active' }],
  skills: [{ id: 'skill:v426:craft', category: 'life_profession', tier: 2 }],
  assets: { currency: 50, items: [] },
  combatStats: { cultivationEP: 2, spiritEP: 3, enlightenmentEP: 4 },
  combatResources: { currentExternalHealth: 10, currentInternalHealth: 10 },
  combatStatus: 'active',
  isFollowed: false,
  ...extra,
});

let state;
let executor;
let activeTransactionId = null;
let transactionSequence = 0;
let failAfterCharacterWrite = false;

function clone(value) { return structuredClone(value); }
function readState() { return state; }
function getCharacter(characterId) {
  return state.characters.find(row => row.characterId === characterId);
}
const commandContext = {
  getWorldVersion: () => state.worldVersion,
  getEntityVersion: id => getCharacter(id)?.entityVersion,
  incrementWorldVersion: () => { state.worldVersion += 1; },
};

function resetState() {
  state = {
    countries: buildWorld(),
    characters: [
      makeCharacter(controllerNorth),
      makeCharacter(controllerCity),
      makeCharacter(controllerSouth),
      makeCharacter(ownerNorth),
      makeCharacter(subjectId, { territorialAffiliations: [priorSouthCitizenship] }),
      makeCharacter(outsiderId),
    ],
    gameTimeInHours: 125,
    worldVersion: 0,
    events: [],
  };
  executor = new GameCommandExecutor();
  activeTransactionId = null;
  transactionSequence = 0;
  failAfterCharacterWrite = false;
}

async function executeAuthoritativeMutation(input) {
  const targetId = input.targetId ?? null;
  const preliminary = createGameCommand({
    commandType: input.commandType,
    actorId: input.actorId,
    targetId,
    expectedWorldVersion: input.expectedWorldVersion ?? state.worldVersion,
    expectedEntityVersion: null,
    origin: input.origin,
    parameters: input.parameters,
    commandId: input.commandId,
    eventId: input.eventId,
  });
  const replay = executor.getCompletedResult(preliminary);
  if (replay.found) return replay.result;
  if (targetId && !getCharacter(targetId)) throw new Error('MOCK_TARGET_CHARACTER_NOT_FOUND');

  const snapshot = clone(state);
  return runTransactionLifecycle({
    begin: async () => {
      activeTransactionId = `txn:v426:${++transactionSequence}`;
      return activeTransactionId;
    },
    commit: async () => {
      state.events = state.events.map(row => row.transactionId === activeTransactionId && row.status === 'pending'
        ? { ...row, status: 'committed' } : row);
      activeTransactionId = null;
    },
    rollback: async () => {
      const attempted = state.events
        .filter(row => row.transactionId === activeTransactionId && row.status === 'pending')
        .map(row => ({ ...row, status: 'rolled_back' }));
      state = clone(snapshot);
      state.events.push(...attempted);
      executor.clearProcessCache();
      activeTransactionId = null;
    },
  }, async () => {
    const target = targetId ? getCharacter(targetId) : undefined;
    const command = createGameCommand({
      commandType: input.commandType,
      actorId: input.actorId,
      targetId,
      expectedWorldVersion: input.expectedWorldVersion ?? state.worldVersion,
      expectedEntityVersion: target?.entityVersion ?? null,
      origin: input.origin,
      parameters: input.parameters,
      commandId: input.commandId,
      eventId: input.eventId,
    });
    const eventIndex = state.events.push({
      eventId: command.eventId,
      commandId: command.commandId,
      commandType: command.commandType,
      actorId: command.actorId,
      targetId: command.targetId,
      transactionId: activeTransactionId,
      status: 'pending',
    }) - 1;
    // Keep the attempted command visible to rollback even when its mutation
    // handler throws after a nested CharacterStore write but before execute()
    // can produce its normal completion receipt.
    const result = executor.execute(command, commandContext, input.mutate);
    state.events[eventIndex] = createDomainEvent({
      command,
      commandFingerprint: fingerprintGameCommand(command),
      transactionId: activeTransactionId,
      worldVersionBefore: command.expectedWorldVersion,
      worldVersionAfter: state.worldVersion,
      status: 'pending',
      result,
      occurredAt: state.gameTimeInHours,
    });
    return result;
  });
}

const useCharacterStore = {
  getState() {
    return {
      getAllCharacters: () => state.characters,
      _internal_updateCharacter(characterId, updates, metadata = {}) {
        if (!activeTransactionId) throw new Error('MOCK_CHARACTER_UPDATE_OUTSIDE_TRANSACTION');
        const current = getCharacter(characterId);
        if (!current) throw new Error('MOCK_CHARACTER_NOT_FOUND');
        const command = createGameCommand({
          commandType: metadata.commandType || 'character.update',
          actorId: metadata.actorId || 'system',
          targetId: characterId,
          expectedWorldVersion: state.worldVersion,
          expectedEntityVersion: current.entityVersion,
          origin: metadata.origin || 'v426-mock-character-update',
          parameters: { fields: Object.keys(updates), ...(metadata.parameters || {}) },
        });
        executor.execute(command, commandContext, () => {
          state.characters = state.characters.map(row => row.characterId === characterId
            ? { ...row, ...updates, entityVersion: (row.entityVersion || 0) + 1 }
            : row);
        });
        if (failAfterCharacterWrite) throw new Error('injected failure after CharacterStore update');
      },
    };
  },
};
const useGameStore = { getState: () => ({ gameTimeInHours: state.gameTimeInHours, worldVersion: state.worldVersion }) };
const useWorldStore = { getState: () => ({ countries: state.countries }) };

const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === '../stores/useCharacterStore') return { useCharacterStore };
  if (request === '../stores/useGameStore') return { useGameStore };
  if (request === '../stores/useWorldStore') return { useWorldStore };
  if (request === './authoritativeMutation') return { executeAuthoritativeMutation };
  return originalLoad.call(this, request, parent, isMain);
};

try {
  const serviceFilename = path.resolve(process.cwd(), '.test-build/services/territorialAffiliationService.js');
  const serviceModule = new Module(serviceFilename, module);
  serviceModule.filename = serviceFilename;
  serviceModule.paths = Module._nodeModulePaths(path.dirname(serviceFilename));
  const serviceSourceText = readFileSync(new URL('../services/territorialAffiliationService.ts', import.meta.url), 'utf8');
  const serviceJavascript = ts.transpileModule(serviceSourceText, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  serviceModule._compile(serviceJavascript, serviceFilename);
  const service = serviceModule.exports;
  const serviceSource = readFileSync(new URL('../services/territorialAffiliationService.ts', import.meta.url), 'utf8');
  const mutationSource = readFileSync(new URL('../services/authoritativeMutation.ts', import.meta.url), 'utf8');
  const charactersSource = readFileSync(new URL('../stores/useCharacterStore.ts', import.meta.url), 'utf8');

  assert.equal(isGameCommandType('territory.affiliation.grant'), true);
  assert.equal(isGameCommandType('territory.affiliation.end'), true);
  assert.ok(mutationSource.includes('if (hasActiveTurnTransaction()) return executeInside()'));
  assert.ok(charactersSource.includes('_internal_updateCharacter'));

  resetState();
  const priorWorld = JSON.stringify(state.countries);
  const priorProtected = JSON.stringify({
    location: getCharacter(subjectId).location,
    relationships: getCharacter(subjectId).relationships,
    affinities: getCharacter(subjectId).affinities,
    professions: getCharacter(subjectId).professions,
    skills: getCharacter(subjectId).skills,
    assets: getCharacter(subjectId).assets,
  });

  const grantedNorth = await service.grantTerritorialAffiliation({
    actorCharacterId: controllerNorth,
    characterId: subjectId,
    requestId: 'request:v426:north-citizen',
    territoryId: 'country:v426:north',
    territoryKind: 'country',
    kind: 'citizen',
  });
  assert.equal(grantedNorth.territoryId, 'country:v426:north');
  assert.equal(grantedNorth.territoryNameSnapshot, '北境共和国');
  assert.equal(grantedNorth.sourceEventId, state.events.at(-1).eventId);
  assert.equal(state.events.at(-1).commandType, 'territory.affiliation.grant');
  assert.equal(state.events.at(-1).status, 'committed');
  assert.equal(state.events.at(-1).actorId, controllerNorth);
  assert.equal(state.events.at(-1).targetId, subjectId);
  assert.equal(getCharacter(subjectId).territorialAffiliations.length, 2,
    'new citizenship appends beside the prior active nationality; it never silently replaces it');
  assert.equal(getCharacter(subjectId).territorialAffiliations.filter(row => row.kind === 'citizen' && row.status === 'active').length, 2);
  assert.equal(JSON.stringify(state.countries), priorWorld, 'A-layer grant cannot change B/C faction records or territory state');
  assert.equal(JSON.stringify({
    location: getCharacter(subjectId).location,
    relationships: getCharacter(subjectId).relationships,
    affinities: getCharacter(subjectId).affinities,
    professions: getCharacter(subjectId).professions,
    skills: getCharacter(subjectId).skills,
    assets: getCharacter(subjectId).assets,
  }), priorProtected, 'grant preserves physical Location, relationships, professions, skills and assets');

  const eventCount = state.events.length;
  const replayedNorth = await service.grantTerritorialAffiliation({
    actorCharacterId: controllerNorth,
    characterId: subjectId,
    requestId: 'request:v426:north-citizen',
    territoryId: 'country:v426:north',
    territoryKind: 'country',
    kind: 'citizen',
  });
  assert.deepEqual(replayedNorth, grantedNorth);
  assert.equal(state.events.length, eventCount, 'committed request replay must not create another event or record');

  await assert.rejects(service.grantTerritorialAffiliation({
    actorCharacterId: ownerNorth,
    characterId: subjectId,
    requestId: 'request:v426:owner-denied',
    territoryId: 'country:v426:north',
    territoryKind: 'country',
    kind: 'citizen',
  }), /ACTOR_UNAUTHORIZED/);
  assert.equal(getCharacter(subjectId).territorialAffiliations.length, 2);

  await assert.rejects(service.grantTerritorialAffiliation({
    actorCharacterId: outsiderId,
    characterId: subjectId,
    requestId: 'request:v426:outsider-denied',
    territoryId: 'country:v426:north',
    territoryKind: 'country',
    kind: 'citizen',
  }), /ACTOR_UNAUTHORIZED/);

  const cityResident = await service.grantTerritorialAffiliation({
    actorCharacterId: controllerCity,
    characterId: subjectId,
    requestId: 'request:v426:city-resident',
    territoryId: 'city:v426:harbor',
    territoryKind: 'city',
    kind: 'resident',
  });
  assert.equal(cityResident.territoryNameSnapshot, '海湾城');
  assert.equal(getCharacter(subjectId).location.cityName, '南境旧城',
    'registering city residency does not teleport or rewrite physical Location');

  const military = await service.grantTerritorialAffiliation({
    actorCharacterId: controllerNorth,
    characterId: subjectId,
    requestId: 'request:v426:military',
    territoryId: 'country:v426:north',
    territoryKind: 'country',
    kind: 'military',
    militaryFactionId: 'faction:v426:north-armed-forces',
  });
  assert.equal(military.militaryFactionId, 'faction:v426:north-armed-forces');
  assert.equal(military.kind, 'military');

  await assert.rejects(service.grantTerritorialAffiliation({
    actorCharacterId: controllerNorth,
    characterId: subjectId,
    requestId: 'request:v426:unapproved-army',
    territoryId: 'country:v426:north',
    territoryKind: 'country',
    kind: 'military',
    militaryFactionId: 'faction:v426:harbor-registrar',
  }), /MILITARY_FACTION_NOT_AUTHORIZED/);

  await assert.rejects(service.grantTerritorialAffiliation({
    actorCharacterId: controllerNorth,
    characterId: subjectId,
    requestId: 'request:v426:duplicate-citizen',
    territoryId: 'country:v426:north',
    territoryKind: 'country',
    kind: 'citizen',
  }), /DUPLICATE_ACTIVE_IDENTITY/);

  const beforeWorld = JSON.stringify(state.countries);
  const voluntaryRenunciation = await service.endTerritorialAffiliation({
    actorCharacterId: subjectId,
    characterId: subjectId,
    affiliationId: grantedNorth.affiliationId,
    requestId: 'request:v426:renounce-north',
    mode: 'voluntary',
  });
  assert.equal(voluntaryRenunciation.status, 'ended');
  assert.equal(voluntaryRenunciation.endedByEventId, state.events.at(-1).eventId);
  assert.equal(getCharacter(subjectId).territorialAffiliations.find(row => row.affiliationId === priorSouthCitizenship.affiliationId).status, 'active',
    'renouncing one nationality never renounces another citizenship');
  assert.equal(state.countries.length, 2);
  assert.equal(JSON.stringify(state.countries), beforeWorld, 'renunciation changes only the selected A-layer record');

  await assert.rejects(service.endTerritorialAffiliation({
    actorCharacterId: outsiderId,
    characterId: subjectId,
    affiliationId: cityResident.affiliationId,
    requestId: 'request:v426:outsider-end',
    mode: 'administrative',
  }), /ACTOR_UNAUTHORIZED/);

  const administrativeEnd = await service.endTerritorialAffiliation({
    actorCharacterId: controllerCity,
    characterId: subjectId,
    affiliationId: cityResident.affiliationId,
    requestId: 'request:v426:admin-city-end',
    mode: 'administrative',
  });
  assert.equal(administrativeEnd.status, 'ended');
  assert.equal(administrativeEnd.endedByEventId, state.events.at(-1).eventId);

  await assert.rejects(service.endTerritorialAffiliation({
    actorCharacterId: subjectId,
    characterId: subjectId,
    affiliationId: military.affiliationId,
    requestId: 'request:v426:self-discharge-denied',
    mode: 'voluntary',
  }), /MILITARY_DISCHARGE_REQUIRES_AUTHORITY/);
  const militaryDischarge = await service.endTerritorialAffiliation({
    actorCharacterId: controllerNorth,
    characterId: subjectId,
    affiliationId: military.affiliationId,
    requestId: 'request:v426:admin-military-discharge',
    mode: 'administrative',
  });
  assert.equal(militaryDischarge.status, 'ended');

  // A failed CharacterStore projection rolls back the Character, world version,
  // GameCommand idempotency cache and the pending DomainEvent. A retry uses the
  // same semantic requestId/commandId but a fresh event attempt ID.
  const beforeRollback = clone(state);
  failAfterCharacterWrite = true;
  await assert.rejects(service.grantTerritorialAffiliation({
    actorCharacterId: controllerNorth,
    characterId: subjectId,
    requestId: 'request:v426:rollback-retry',
    territoryId: 'country:v426:north',
    territoryKind: 'country',
    kind: 'resident',
  }), /injected failure after CharacterStore update/);
  failAfterCharacterWrite = false;
  assert.deepEqual(state.characters, beforeRollback.characters);
  assert.equal(state.worldVersion, beforeRollback.worldVersion);
  const rolledBackEvent = state.events.at(-1);
  assert.equal(rolledBackEvent.status, 'rolled_back');
  const retryRecord = await service.grantTerritorialAffiliation({
    actorCharacterId: controllerNorth,
    characterId: subjectId,
    requestId: 'request:v426:rollback-retry',
    eventId: 'evt:territorial-affiliation:retry:v426:001',
    territoryId: 'country:v426:north',
    territoryKind: 'country',
    kind: 'resident',
  });
  assert.equal(retryRecord.sourceEventId, 'evt:territorial-affiliation:retry:v426:001');
  const retryEvents = state.events.filter(row => row.commandId === rolledBackEvent.commandId);
  assert.deepEqual(retryEvents.map(row => row.status).sort(), ['committed', 'rolled_back']);
  assert.equal(new Set(retryEvents.map(row => row.eventId)).size, 2,
    'a rolled-back command attempt and its successful retry retain distinct event IDs');

  // Legacy worlds with no territorial issuer policy remain playable but fail closed
  // for administrative grants; no first faction or leader-name inference is allowed.
  const savedCountries = state.countries;
  state.countries = savedCountries.map(country => country.id === 'country:v426:north'
    ? { ...country, territorialAuthority: undefined }
    : country);
  await assert.rejects(service.grantTerritorialAffiliation({
    actorCharacterId: controllerNorth,
    characterId: subjectId,
    requestId: 'request:v426:legacy-no-issuer',
    territoryId: 'country:v426:north',
    territoryKind: 'country',
    kind: 'citizen',
  }), /CITIZEN_NOT_CONFIGURED/);

  assert.ok(serviceSource.includes("commandType: 'territory.affiliation.grant'"));
  assert.ok(serviceSource.includes("commandType: 'territory.affiliation.end'"));
  assert.ok(serviceSource.includes('resolveTerritorialAffiliationIssuer'));
  assert.ok(serviceSource.includes('assertTerritorialAuthorityController'));
  assert.ok(serviceSource.includes('assertTerritorialAffiliationWorldReferences'));
  assert.ok(serviceSource.includes('useCharacterStore.getState()._internal_updateCharacter'));
  assert.ok(serviceSource.includes('TERRITORIAL_AFFILIATION_GRANT_READBACK_MISMATCH'));
  assert.ok(serviceSource.includes('TERRITORIAL_AFFILIATION_END_READBACK_MISMATCH'));
  assert.ok(serviceSource.includes('getCompletedResult') === false,
    'durable command idempotency stays centralized inside executeAuthoritativeMutation');
  console.log('V426 A-layer territorial grant/renunciation/administrative termination: issuer Controller authorization, multi-nationality retention, distinct DomainEvent attempts, transaction rollback/retry and unchanged B/C/Location — PASS');
} finally {
  Module._load = originalLoad;
}
