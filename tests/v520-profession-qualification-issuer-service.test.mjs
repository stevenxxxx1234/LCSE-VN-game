import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const service = require('../.test-build/services/professionQualificationIssuerRegistryService.js');
const rules = require('../.test-build/domain/professionQualificationIssuerRegistry.js');

const issuerId = 'faction:v520:service';
const actorId = 'character:v520:admin';
const countries = [{
  id: 'country:v520:service', name: 'Northland', description: '',
  factions: [{ id: issuerId, name: 'North Professional Institute', tier: 1, description: '', leader: '', members: [], roleAssignments: [], assets: { currency: 0 }, diplomacy: [] }],
  cities: [],
}];
let world = { countries, professionQualificationIssuerRegistry: rules.createEmptyProfessionQualificationIssuerRegistryStateV1() };
let actor = { characterId: actorId, lifeStatus: 'alive' };
const commands = [];
const dependencies = {
  getWorldState: () => world,
  setWorldState: patch => { world = { ...world, ...patch }; },
  getCharacterState: () => ({ protagonistId: actorId, getAllCharacters: () => [actor] }),
  commitWorldCommand: async (commandType, origin, parameters, mutation) => {
    commands.push({ commandType, origin, parameters });
    return mutation();
  },
};
const register = {
  action: 'register', issuerId, issuerKind: 'school', expectedRegistryRevision: 0,
  actorCharacterId: actorId, atWorldHours: 10, reason: 'Issuer registration approved',
  requestId: 'req:v520:service-register',
};
const registered = await service.mutateProfessionQualificationIssuerRegistryV1(register, dependencies);
assert.equal(registered.revision, 1);
assert.equal(registered.records[0].status, 'registered');
assert.equal(commands[0].commandType, 'world.profession-qualification-issuer-registry.mutate');
assert.equal(commands[0].parameters.action, 'register');
assert.equal('accredited' in commands[0].parameters, false,
  'callers cannot pass a trusted accredited boolean into the authoritative mutation');

const accredited = await service.mutateProfessionQualificationIssuerRegistryV1({
  action: 'accredit', issuerId, expectedRegistryRevision: 1, expectedIssuerVersion: 1,
  actorCharacterId: actorId, atWorldHours: 11, reason: 'Accreditation reviewed and approved',
  requestId: 'req:v520:service-accredit',
}, dependencies);
assert.equal(accredited.revision, 2);
assert.equal(rules.resolveProfessionQualificationIssuerSnapshotV1(accredited, countries, issuerId, 'school').accredited, true);

await assert.rejects(() => service.mutateProfessionQualificationIssuerRegistryV1({
  ...register, actorCharacterId: 'character:v520:other', requestId: 'req:v520:other',
}, dependencies), /ADMIN_NOT_PROTAGONIST/u);
actor = { characterId: actorId, lifeStatus: 'dead' };
await assert.rejects(() => service.mutateProfessionQualificationIssuerRegistryV1({
  action: 'suspend', issuerId, expectedRegistryRevision: 2, expectedIssuerVersion: 2,
  actorCharacterId: actorId, atWorldHours: 12, reason: 'Suspension attempt by dead actor',
  requestId: 'req:v520:dead',
}, dependencies), /ADMIN_NOT_ALIVE/u);
actor = { characterId: actorId, lifeStatus: 'alive' };

await assert.rejects(() => service.mutateProfessionQualificationIssuerRegistryV1({
  action: 'suspend', issuerId, expectedRegistryRevision: 0, expectedIssuerVersion: 2,
  actorCharacterId: actorId, atWorldHours: 12, reason: 'Stale registry mutation',
  requestId: 'req:v520:stale',
}, dependencies), /REVISION_CONFLICT/u);
assert.equal(world.professionQualificationIssuerRegistry.revision, 2,
  'failed authorization and stale revision checks do not mutate registry state');

const beforeFailure = structuredClone(world);
const failingCommitDependencies = {
  ...dependencies,
  commitWorldCommand: async () => { throw new Error('injected command journal failure'); },
};
await assert.rejects(() => service.mutateProfessionQualificationIssuerRegistryV1({
  action: 'suspend', issuerId, expectedRegistryRevision: 2, expectedIssuerVersion: 2,
  actorCharacterId: actorId, atWorldHours: 12, reason: 'Injected failure',
  requestId: 'req:v520:commit-failure',
}, failingCommitDependencies), /injected command journal failure/u);
assert.deepEqual(world, beforeFailure, 'command failure leaves registry unchanged');

const readbackDependencies = {
  ...dependencies,
  setWorldState: () => {},
};
await assert.rejects(() => service.mutateProfessionQualificationIssuerRegistryV1({
  action: 'suspend', issuerId, expectedRegistryRevision: 2, expectedIssuerVersion: 2,
  actorCharacterId: actorId, atWorldHours: 12, reason: 'Readback mismatch injection',
  requestId: 'req:v520:readback-failure',
}, readbackDependencies), /READBACK_MISMATCH/u);
assert.deepEqual(world, beforeFailure, 'readback mismatch is surfaced instead of claiming a successful mutation');

console.log('PRE-09/V520-01 authoritative issuer registry service: protagonist authorization, alive actor, command journal, expected revisions, readback and failure atomicity — PASS');
