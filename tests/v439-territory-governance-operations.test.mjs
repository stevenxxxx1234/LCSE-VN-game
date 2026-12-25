import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import Module from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const commandTypes = require('../.test-build/domain/gameCommand.js');
const territoryRules = require('../.test-build/domain/territoryStateRules.js');
const originalLoad = Module._load;

const rootGovernmentId = 'faction:v439:north-government';
const claimantId = 'faction:v439:claimant';
const otherClaimantId = 'faction:v439:other-claimant';
const sovereignId = 'faction:v439:sovereign';
const legalOwnerId = 'faction:v439:legal-owner';
const controllerId = 'faction:v439:controller';
const governmentActorId = 'char_v439_government_controller';
const claimantActorId = 'char_v439_claimant_controller';
const otherClaimantActorId = 'char_v439_other_claimant_controller';
const sovereignActorId = 'char_v439_sovereign_controller';
const outsiderActorId = 'char_v439_outsider';

const faction = (id, name, extra = {}) => ({
  id, name, tier: 2, description: '', leader: '', members: [], memberCharacterIds: [],
  roleAssignments: [], assets: {}, diplomacy: [], ...extra,
});
const initialWorld = () => [{
  id: 'country:v439:north',
  name: '北境共和国',
  description: '',
  territorialGovernance: {
    schemaVersion: 1,
    governingFactionId: rootGovernmentId,
    establishedAtWorldHours: 10,
    establishedByCharacterId: governmentActorId,
    sourceEventId: 'evt:v439:country-charter',
  },
  factions: [
    faction(rootGovernmentId, '北境政府', {
      organizationType: 'government', controllerCharacterId: governmentActorId,
    }),
    faction(claimantId, '北境土地宣称方', { controllerCharacterId: claimantActorId }),
    faction(otherClaimantId, '另一宣称方', { controllerCharacterId: otherClaimantActorId }),
    faction(sovereignId, '北境主权机关', { controllerCharacterId: sovereignActorId }),
    faction(legalOwnerId, '登记法理所有者', { controllerCharacterId: outsiderActorId }),
    faction(controllerId, '实际控制组织', { controllerCharacterId: outsiderActorId }),
  ],
  cities: [{
    id: 'city:v439:harbor',
    name: '海湾市',
    description: '',
    population: 10_000,
    parentRegionId: 'country:v439:north',
    factions: [],
  }],
}];

let countries = initialWorld();
let worldVersion = 0;
let gameTimeInHours = 200;
let characters = [
  governmentActorId, claimantActorId, otherClaimantActorId, sovereignActorId, outsiderActorId,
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
  if (input.expectedWorldVersion !== worldVersion) {
    throw new Error('MOCK_WORLD_VERSION_CONFLICT');
  }
  const snapshot = structuredClone(countries);
  const version = worldVersion;
  try {
    const result = await input.mutate();
    const saved = structuredClone(result);
    receipts.set(input.commandId, saved);
    attempts.push({
      commandId: input.commandId, commandType: input.commandType,
      eventId: input.eventId, status: 'committed',
    });
    return structuredClone(saved);
  } catch (error) {
    countries = snapshot;
    worldVersion = version;
    attempts.push({
      commandId: input.commandId, commandType: input.commandType,
      eventId: input.eventId, status: 'rolled_back', error: String(error),
    });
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
  const sourcePath = new URL('../services/territoryGovernanceOperationsService.ts', import.meta.url);
  const source = readFileSync(sourcePath, 'utf8');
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
    'territory.state.initialize', 'territory.claim.submit',
    'territory.claim.review', 'territory.claim.withdraw',
  ]) assert.equal(commandTypes.isGameCommandType(commandType), true);

  const initialized = await service.initializeTerritoryState({
    territoryId: 'country:v439:north',
    territoryKind: 'country',
    actorCharacterId: governmentActorId,
    requestId: 'request:v439:init-country',
    expectedWorldVersion: 0,
  });
  assert.equal(initialized.revision, 1);
  assert.equal(initialized.sourceEventId, attempts.at(-1).eventId);
  assert.equal(initialized.legalOwnerFactionId, undefined);
  assert.equal(initialized.controllerFactionId, undefined);
  assert.equal(initialized.sovereignFactionId, undefined);

  const initReplay = await service.initializeTerritoryState({
    territoryId: 'country:v439:north',
    territoryKind: 'country',
    actorCharacterId: governmentActorId,
    requestId: 'request:v439:init-country',
    expectedWorldVersion: 0,
  });
  assert.deepEqual(initReplay, initialized);
  assert.equal(attempts.filter(row => row.commandId === 'cmd:territory-state:initialize:request:v439:init-country').length, 1);

  await assert.rejects(service.initializeTerritoryState({
    territoryId: 'country:v439:north',
    territoryKind: 'country',
    actorCharacterId: outsiderActorId,
    requestId: 'request:v439:unauthorized-init',
  }), /TERRITORIAL_AUTHORITY_ACTOR_UNAUTHORIZED/);

  await assert.rejects(service.initializeTerritoryState({
    territoryId: 'city:v439:harbor',
    territoryKind: 'city',
    actorCharacterId: claimantActorId,
    requestId: 'request:v439:unauthorized-city-init',
  }), /TERRITORIAL_AUTHORITY_ACTOR_UNAUTHORIZED/);

  const cityState = await service.initializeTerritoryState({
    territoryId: 'city:v439:harbor',
    territoryKind: 'city',
    actorCharacterId: governmentActorId,
    requestId: 'request:v439:init-city',
  });
  assert.equal(cityState.territoryKind, 'city');
  assert.equal(countries[0].cities[0].territorialState.revision, 1);

  const factionIds = new Set(countries[0].factions.map(row => row.id));
  const characterIds = new Set(characters.map(row => row.characterId));
  const sovereignBaseline = territoryRules.applyTerritoryStatePatch({
    current: initialized,
    patch: {
      legalOwnerFactionId: legalOwnerId,
      controllerFactionId: controllerId,
      sovereignFactionId: sovereignId,
    },
    transitionType: 'composite',
    actorCharacterId: governmentActorId,
    occurredAtWorldHours: gameTimeInHours,
    sourceEventId: 'evt:v439:seed-distinct-political-identities',
    factionIds,
    characterIds,
  });
  await useWorldStore.getState()._internal_setCountries(countries.map(country =>
    country.id === 'country:v439:north'
      ? { ...country, territorialState: sovereignBaseline }
      : country));

  const claim = await service.submitTerritoryClaim({
    territoryId: 'country:v439:north',
    territoryKind: 'country',
    claimantFactionId: claimantId,
    actorCharacterId: claimantActorId,
    requestId: 'request:v439:claim-one',
    reason: '依据历史档案提出领地宣称。',
  });
  assert.equal(claim.status, 'asserted');
  assert.equal(claim.claimantFactionId, claimantId);
  assert.equal(claim.sourceEventId, attempts.at(-1).eventId);
  const afterClaim = countries[0].territorialState;
  assert.equal(afterClaim.legalOwnerFactionId, legalOwnerId);
  assert.equal(afterClaim.controllerFactionId, controllerId);
  assert.equal(afterClaim.sovereignFactionId, sovereignId);

  await assert.rejects(service.submitTerritoryClaim({
    territoryId: 'country:v439:north',
    territoryKind: 'country',
    claimantFactionId: claimantId,
    actorCharacterId: outsiderActorId,
    requestId: 'request:v439:non-controller-claim',
  }), /TERRITORIAL_AUTHORITY_ACTOR_UNAUTHORIZED/);

  await assert.rejects(service.submitTerritoryClaim({
    territoryId: 'country:v439:north',
    territoryKind: 'country',
    claimantFactionId: claimantId,
    actorCharacterId: claimantActorId,
    requestId: 'request:v439:duplicate-active-claim',
  }), /TERRITORY_CLAIM_ALREADY_ACTIVE_FOR_FACTION/);

  await assert.rejects(service.reviewTerritoryClaim({
    territoryId: 'country:v439:north',
    territoryKind: 'country',
    claimId: claim.claimId,
    decision: 'recognized',
    actorCharacterId: governmentActorId,
    requestId: 'request:v439:government-cannot-adjudicate',
  }), /TERRITORIAL_AUTHORITY_ACTOR_UNAUTHORIZED/,
  'root governance charter is not a substitute for the separate Sovereign faction');

  const recognized = await service.reviewTerritoryClaim({
    territoryId: 'country:v439:north',
    territoryKind: 'country',
    claimId: claim.claimId,
    decision: 'recognized',
    actorCharacterId: sovereignActorId,
    requestId: 'request:v439:claim-recognize',
  });
  assert.equal(recognized.status, 'recognized');
  assert.equal(recognized.reviewedByCharacterId, sovereignActorId);
  assert.equal(recognized.sourceEventId, claim.sourceEventId);
  assert.equal(recognized.reviewedAtWorldHours, gameTimeInHours);
  assert.equal(recognized.reviewSourceEventId, attempts.at(-1).eventId);
  assert.equal(countries[0].territorialState.legalOwnerFactionId, legalOwnerId);
  assert.equal(countries[0].territorialState.controllerFactionId, controllerId);
  assert.equal(countries[0].territorialState.sovereignFactionId, sovereignId);

  await assert.rejects(service.reviewTerritoryClaim({
    territoryId: 'country:v439:north',
    territoryKind: 'country',
    claimId: claim.claimId,
    decision: 'rejected',
    actorCharacterId: sovereignActorId,
    requestId: 'request:v439:duplicate-review',
  }), /TERRITORY_CLAIM_NOT_REVIEWABLE/);

  const secondClaim = await service.submitTerritoryClaim({
    territoryId: 'country:v439:north',
    territoryKind: 'country',
    claimantFactionId: otherClaimantId,
    actorCharacterId: otherClaimantActorId,
    requestId: 'request:v439:claim-two',
  });
  const disputed = await service.reviewTerritoryClaim({
    territoryId: 'country:v439:north',
    territoryKind: 'country',
    claimId: secondClaim.claimId,
    decision: 'disputed',
    actorCharacterId: sovereignActorId,
    requestId: 'request:v439:claim-dispute',
  });
  assert.equal(disputed.status, 'disputed');

  const withdrawn = await service.withdrawTerritoryClaim({
    territoryId: 'country:v439:north',
    territoryKind: 'country',
    claimId: secondClaim.claimId,
    actorCharacterId: otherClaimantActorId,
    requestId: 'request:v439:claim-withdraw',
  });
  assert.equal(withdrawn.status, 'withdrawn');
  assert.equal(withdrawn.reviewedByCharacterId, otherClaimantActorId);
  assert.equal(withdrawn.sourceEventId, secondClaim.sourceEventId);
  assert.equal(withdrawn.reviewSourceEventId, attempts.at(-1).eventId);

  await assert.rejects(service.withdrawTerritoryClaim({
    territoryId: 'country:v439:north',
    territoryKind: 'country',
    claimId: claim.claimId,
    actorCharacterId: claimantActorId,
    requestId: 'request:v439:recognized-withdraw',
  }), /TERRITORY_CLAIM_NOT_WITHDRAWABLE/);

  const absentSovereign = territoryRules.applyTerritoryStatePatch({
    current: countries[0].territorialState,
    patch: { sovereignFactionId: undefined },
    transitionType: 'sovereignty',
    actorCharacterId: governmentActorId,
    occurredAtWorldHours: gameTimeInHours + 1,
    sourceEventId: 'evt:v439:remove-sovereign-test',
    factionIds,
    characterIds,
  });
  await useWorldStore.getState()._internal_setCountries(countries.map(country =>
    country.id === 'country:v439:north'
      ? { ...country, territorialState: absentSovereign }
      : country));
  await assert.rejects(service.reviewTerritoryClaim({
    territoryId: 'country:v439:north',
    territoryKind: 'country',
    claimId: withdrawn.claimId,
    decision: 'recognized',
    actorCharacterId: sovereignActorId,
    requestId: 'request:v439:no-sovereign',
  }), /TERRITORY_CLAIM_SOVEREIGN_NOT_CONFIGURED/);

  const serviceSource = readFileSync(new URL('../services/territoryGovernanceOperationsService.ts', import.meta.url), 'utf8');
  assert.ok(serviceSource.includes('findCountryCharterGovernment'));
  assert.ok(serviceSource.includes('assertTerritorialAuthorityController'));
  assert.ok(serviceSource.includes('TERRITORY_CLAIM_SOVEREIGN_NOT_CONFIGURED'));
  assert.ok(serviceSource.includes('TERRITORY_STATE_COMMIT_READBACK_MISMATCH'));

  console.log('V439 authorized TerritoryState initialization and claimant/Sovereign Controller claim lifecycle with readback and distinct political identities — PASS');
} finally {
  Module._load = originalLoad;
}
