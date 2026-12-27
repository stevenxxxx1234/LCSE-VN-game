import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/professionQualificationIssuerRegistry.js');

const issuerId = 'faction:v520:school';
const actorId = 'character:v520:admin';
const countries = [{
  id: 'country:v520:one', name: 'Northland', description: '',
  factions: [{ id: issuerId, name: 'North Professional Institute', tier: 1, description: '', leader: '', members: [], roleAssignments: [], assets: { currency: 0 }, diplomacy: [] }],
  cities: [],
}];
const empty = rules.createEmptyProfessionQualificationIssuerRegistryStateV1();
assert.deepEqual(rules.validateProfessionQualificationIssuerRegistryStateV1(empty, countries), []);

const register = {
  action: 'register', issuerId, issuerKind: 'school', expectedRegistryRevision: 0,
  actorCharacterId: actorId, atWorldHours: 100, reason: 'Initial issuer registration',
  requestId: 'req:v520:register1',
};
const registered = rules.appendProfessionQualificationIssuerRegistryEventV1(empty, register, countries);
assert.equal(registered.revision, 1);
assert.equal(registered.records[0].status, 'registered');
assert.equal(rules.resolveProfessionQualificationIssuerSnapshotV1(registered, countries, issuerId, 'school').accredited, false);
assert.deepEqual(rules.validateProfessionQualificationIssuerRegistryStateV1(registered, countries), []);
assert.deepEqual(
  rules.appendProfessionQualificationIssuerRegistryEventV1(registered, register, countries),
  registered,
  'same request id and payload is idempotent even after the registry revision advances',
);
assert.throws(() => rules.appendProfessionQualificationIssuerRegistryEventV1(registered, {
  ...register, reason: 'Different payload',
}, countries), /REQUEST_ID_CONFLICT/u);

const accredited = rules.appendProfessionQualificationIssuerRegistryEventV1(registered, {
  action: 'accredit', issuerId, expectedRegistryRevision: 1, expectedIssuerVersion: 1,
  actorCharacterId: actorId, atWorldHours: 101, reason: 'Accreditation approved',
  requestId: 'req:v520:accredit1',
}, countries);
assert.equal(accredited.records.at(-1).status, 'accredited');
assert.equal(rules.resolveProfessionQualificationIssuerSnapshotV1(accredited, countries, issuerId, 'school').accredited, true);

const suspended = rules.appendProfessionQualificationIssuerRegistryEventV1(accredited, {
  action: 'suspend', issuerId, expectedRegistryRevision: 2, expectedIssuerVersion: 2,
  actorCharacterId: actorId, atWorldHours: 102, reason: 'Temporary review hold',
  requestId: 'req:v520:suspend1',
}, countries);
assert.throws(() => rules.resolveProfessionQualificationIssuerSnapshotV1(suspended, countries, issuerId, 'school'), /ISSUER_SUSPENDED/u,
  'suspended issuers cannot be used for new credential issuance even when a definition does not require accreditation');
assert.throws(() => rules.appendProfessionQualificationIssuerRegistryEventV1(suspended, {
  action: 'accredit', issuerId, expectedRegistryRevision: 3, expectedIssuerVersion: 3,
  actorCharacterId: actorId, atWorldHours: 103, reason: 'Invalid direct re-accreditation',
  requestId: 'req:v520:accredit2',
}, countries), /TRANSITION_NOT_ALLOWED/u);

const reinstated = rules.appendProfessionQualificationIssuerRegistryEventV1(suspended, {
  action: 'reinstate', issuerId, expectedRegistryRevision: 3, expectedIssuerVersion: 3,
  actorCharacterId: actorId, atWorldHours: 104, reason: 'Review completed',
  requestId: 'req:v520:reinstate1',
}, countries);
assert.equal(rules.resolveProfessionQualificationIssuerSnapshotV1(reinstated, countries, issuerId, 'school').accredited, true);

const revoked = rules.appendProfessionQualificationIssuerRegistryEventV1(reinstated, {
  action: 'revoke', issuerId, expectedRegistryRevision: 4, expectedIssuerVersion: 4,
  actorCharacterId: actorId, atWorldHours: 105, reason: 'Accreditation revoked',
  requestId: 'req:v520:revoke1',
}, countries);
assert.throws(() => rules.resolveProfessionQualificationIssuerSnapshotV1(revoked, countries, issuerId, 'school'), /ISSUER_REVOKED/u,
  'revoked issuers cannot be used for new credential issuance');
assert.throws(() => rules.appendProfessionQualificationIssuerRegistryEventV1(revoked, {
  action: 'reinstate', issuerId, expectedRegistryRevision: 5, expectedIssuerVersion: 5,
  actorCharacterId: actorId, atWorldHours: 106, reason: 'Cannot restore revoked issuer',
  requestId: 'req:v520:reinstate2',
}, countries), /NOT_ACTIVE/u);
assert.equal(revoked.records.length, 5);
assert.equal(rules.resolveCurrentProfessionQualificationIssuerRegistryV1(revoked, countries)[0].displayName,
  'North Professional Institute');
assert.equal(rules.findProfessionQualificationIssuerFactionReferenceBlockers(revoked, issuerId).length, 1,
  'revoked history still pins the issuer Faction identity');

assert.throws(() => rules.resolveProfessionQualificationIssuerSnapshotV1(revoked, countries, 'faction:v520:missing', 'school'),
  /NOT_REGISTERED/u);
assert.throws(() => rules.resolveProfessionQualificationIssuerSnapshotV1(revoked, countries, issuerId, 'government'),
  /KIND_MISMATCH/u);

assert.throws(() => rules.appendProfessionQualificationIssuerRegistryEventV1(empty, {
  ...register, issuerId: 'faction:v520:missing', requestId: 'req:v520:missing1',
}, countries), /FACTION_NOT_FOUND/u,
  'issuer registration must resolve exactly one existing stable FactionId');

const worldStoreSource = readFileSync(new URL('../stores/useWorldStore.ts', import.meta.url), 'utf8');
const serviceSource = readFileSync(new URL('../services/professionQualificationIssuerRegistryService.ts', import.meta.url), 'utf8');
const factionServiceSource = readFileSync(new URL('../services/factionIdentityService.ts', import.meta.url), 'utf8');
const qualificationPanelSource = readFileSync(new URL('../components/ProfessionQualificationLibraryPanel.tsx', import.meta.url), 'utf8');
const issuerPanelSource = readFileSync(new URL('../components/ProfessionQualificationIssuerRegistryPanel.tsx', import.meta.url), 'utf8');
assert.ok(worldStoreSource.includes('mutateProfessionQualificationIssuerRegistry'),
  'WorldStore must expose the single authoritative issuer registry mutation');
assert.ok(serviceSource.includes('PROFESSION_QUALIFICATION_ISSUER_ADMIN_NOT_PROTAGONIST')
  && serviceSource.includes('assertWorldTextAllowed')
  && serviceSource.includes('PROFESSION_QUALIFICATION_ISSUER_REGISTRY_READBACK_MISMATCH'),
  'issuer service must enforce protagonist authority, global content policy and authoritative readback');
assert.ok(factionServiceSource.includes('findProfessionQualificationIssuerFactionReferenceBlockers'),
  'issuer history, including revoked records, must pin its Faction identity against deletion');
assert.ok(qualificationPanelSource.includes('签发机构认证')
  && qualificationPanelSource.includes('ProfessionQualificationIssuerRegistryPanel'),
  'the issuer registry must be reachable from the existing Qualification Library, not a duplicate library');
assert.ok(issuerPanelSource.includes('批准认证')
  && issuerPanelSource.includes('吊销机构资格')
  && issuerPanelSource.includes('expectedIssuerVersion'),
  'issuer UI must expose explicit lifecycle actions with version-pinned mutations');

console.log('PRE-09/V520-01 issuer registry lifecycle, status transitions, identity pins, authoritative service and UI wiring — PASS');
