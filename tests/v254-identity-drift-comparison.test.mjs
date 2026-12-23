import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareIdentityDriftEvidence } from '../.test-build/domain/identityDriftComparison.js';
import { projectRollbackSnapshotIdentityInput } from '../.test-build/domain/identityRollbackProjection.js';
import { createLegacyCharacterId } from '../.test-build/domain/characterIdentity.js';

const characters = [
  { characterId: 'char_aaaaaaaa', name: '甲', location: { countryName: '国', cityName: '城' }, affinities: [{ targetName: '乙', affinityValue: 12 }], relationships: [{ with: '乙', type: 'friend' }] },
  { characterId: 'char_bbbbbbbb', name: '乙', location: { countryName: '国', cityName: '城' }, affinities: [{ targetName: '甲', affinityValue: 4 }], relationships: [{ with: '甲', type: 'friend' }] },
];
const countries = [{
  id: 'country-1', name: '国', cities: [{ id: 'city-1', name: '城', factions: [{
    id: 'faction-1', name: '势力', memberCharacterIds: ['char_aaaaaaaa', 'char_bbbbbbbb'], members: ['甲', '乙'],
    ownerCharacterId: 'char_aaaaaaaa', controllerCharacterId: 'char_bbbbbbbb',
    leaderCharacterId: 'char_bbbbbbbb', leader: '乙',
    roleAssignments: [
      { characterId: 'char_aaaaaaaa', characterName: '甲', roleKind: 'owner', title: '所有者' },
      { characterId: 'char_bbbbbbbb', characterName: '乙', roleKind: 'controller', title: '控制者' },
    ],
  }] }],
}];
// Deliberately retain a reversed legacy Store key. Endpoint order and directional values are authoritative evidence.
const relationshipEdges = [{ storeKey: '乙::甲', id: '甲::乙', a: '甲', b: '乙', tags: ['friend'], aToB: 12, bToA: 4, met: true }];
const input = { characters, countries, relationshipEdges };
const rollback = {
  source: 'TURN_ROLLBACK_SNAPSHOT', phase: 'ROLLBACK_TARGET', transactionId: 'txn-1',
  capturedAt: '2026-12-12T10:00:00.000Z', worldVersion: 17, consistency: 'CONSISTENT',
  transactionState: 'CAPTURED_PRE_WRITE', input,
};
const live = {
  source: 'LIVE_STORE', phase: 'POST_ROLLBACK_STABLE', transactionId: 'txn-1',
  capturedAt: '2026-12-12T10:02:00.000Z', worldVersion: 17, consistency: 'CONSISTENT',
  transactionState: 'IDLE', input: structuredClone(input),
};
const completion = { source: 'AWAITED_ROLLBACK_CALL', transactionId: 'txn-1', outcome: 'ROLLED_BACK', completedAt: '2026-12-12T10:01:00.000Z' };


// Snapshot conversion must mirror the exact legacy-ID algorithm used by restore, without mutating the saved payload.
const legacySnapshot = {
  characters: { ecsState: { 'legacy-entity-key': { id: 'legacy-entity-key', components: { character: { name: '旧角色', location: { countryName: '国', cityName: '城' }, affinities: [], relationships: [] } } } } },
  world: { countries },
  relations: { edges: { '旧::角色': { id: '旧::角色', a: '旧', b: '角色', aToB: 7, bToA: 2, tags: [], met: true } } },
};
const legacyInput = projectRollbackSnapshotIdentityInput(legacySnapshot);
assert.equal(legacyInput.characters[0].characterId, createLegacyCharacterId('legacy-entity-key', '旧角色'));
assert.equal(legacySnapshot.characters.ecsState['legacy-entity-key'].components.character.characterId, undefined);
assert.equal(legacyInput.relationshipEdges[0].aToB, 7);
assert.equal(legacyInput.relationshipEdges[0].bToA, 2);
assert.throws(() => projectRollbackSnapshotIdentityInput({ ...legacySnapshot, characters: { ecsState: {
  a: { components: { character: { name: '重名' } } }, b: { components: { character: { name: '重名' } } },
} } }), /同名角色/);
assert.throws(() => projectRollbackSnapshotIdentityInput({ ...legacySnapshot, characters: { ecsState: {
  a: { components: { character: { name: '甲', affinities: [{ targetName: '乙', affinityValue: 'bad' }] } } },
} } }), /Affinity/);
assert.throws(() => projectRollbackSnapshotIdentityInput({ ...legacySnapshot, world: { countries: [{ id: 'country-1', name: '国', cities: 'bad' }] } }), /cities/);

const matched = compareIdentityDriftEvidence(rollback, live, completion);
assert.equal(matched.status, 'MATCH');
assert.deepEqual(matched.domains, { characters: 'MATCH', factions: 'MATCH', locations: 'MATCH', relationships: 'MATCH' });
assert.equal(matched.transactionId, 'txn-1');
assert.equal(matched.rollbackAudit.status, 'VALID');
assert.equal(matched.liveAudit.status, 'VALID');

// A successful commit is not a rollback comparison: the pre-action Undo point is expected to differ.
assert.equal(compareIdentityDriftEvidence(rollback, { ...live, phase: 'POST_COMMIT_STABLE' }, { ...completion, outcome: 'COMMITTED' }).status, 'INCOMPLETE');
assert.equal(compareIdentityDriftEvidence(rollback, { ...live, phase: 'ROLLBACK_FAILED' }, { ...completion, outcome: 'ROLLBACK_FAILED' }).status, 'INCOMPLETE');
assert.equal(compareIdentityDriftEvidence(rollback, { ...live, phase: 'TRANSACTION_INTERMEDIATE', transactionState: 'BUSY' }, completion).status, 'INCOMPLETE');
assert.equal(compareIdentityDriftEvidence(rollback, { ...live, transactionId: 'txn-other' }, completion).status, 'INCOMPLETE');
assert.equal(compareIdentityDriftEvidence(rollback, { ...live, worldVersion: 18 }, completion).status, 'INCOMPLETE');
assert.equal(compareIdentityDriftEvidence(rollback, { ...live, consistency: 'INCOMPLETE' }, completion).status, 'INCOMPLETE');
assert.equal(compareIdentityDriftEvidence(rollback, { ...live, input: { characters, countries } }, completion).status, 'INCOMPLETE');
assert.equal(compareIdentityDriftEvidence({ ...rollback, input: {} }, live, completion).status, 'INCOMPLETE');
assert.equal(compareIdentityDriftEvidence({ ...rollback, phase: 'POST_ROLLBACK_STABLE' }, live, completion).status, 'INCOMPLETE');
assert.equal(compareIdentityDriftEvidence(rollback, { ...live, capturedAt: '2026-12-12T09:59:00.000Z' }, completion).status, 'INCOMPLETE');
assert.equal(compareIdentityDriftEvidence(rollback, live, { ...completion, source: 'UNTRUSTED' }).status, 'INCOMPLETE');

// Root-level factions and geographic parent/depth changes are authoritative identity evidence too.
const rootFactionInput = structuredClone(input);
rootFactionInput.countries[0].factions = [{ ...rootFactionInput.countries[0].cities[0].factions[0], id: 'root-faction-1', name: '根级势力' }];
const rootFactionMatched = compareIdentityDriftEvidence(
  { ...rollback, input: rootFactionInput },
  { ...live, input: structuredClone(rootFactionInput) },
  completion,
);
assert.equal(rootFactionMatched.status, 'MATCH', 'root faction registry must be included in rollback comparison');
const rootFactionChanged = structuredClone(rootFactionInput);
rootFactionChanged.countries[0].factions[0].memberCharacterIds = ['char_aaaaaaaa'];
const rootFactionDifference = compareIdentityDriftEvidence(
  { ...rollback, input: rootFactionInput },
  { ...live, input: rootFactionChanged },
  completion,
);
assert.equal(rootFactionDifference.domains.factions, 'DIFFERENT', 'root faction membership drift must be detected');
const geographicParentChanged = structuredClone(input);
geographicParentChanged.countries[0].cities[0].parentRegionId = 'another-root-branch';
const geographicDifference = compareIdentityDriftEvidence(
  rollback,
  { ...live, input: geographicParentChanged },
  completion,
);
assert.equal(geographicDifference.domains.locations, 'DIFFERENT', 'geographic parent movement must be detected');

// A genuine field difference is reported, not repaired or normalized.
const changedAffinity = structuredClone(input);
changedAffinity.characters[0].affinities[0].affinityValue = 13;
const different = compareIdentityDriftEvidence(rollback, { ...live, input: changedAffinity }, completion);
assert.equal(different.status, 'DIFFERENT');
assert.equal(different.domains.characters, 'DIFFERENT');
assert.equal(different.domains.factions, 'MATCH');
assert.equal(different.domains.locations, 'MATCH');
assert.equal(different.domains.relationships, 'MATCH');

// Direction is not canonicalized: swapping aToB/bToA must remain visible as a difference.
const swappedDirection = structuredClone(input);
[swappedDirection.relationshipEdges[0].aToB, swappedDirection.relationshipEdges[0].bToA] = [
  swappedDirection.relationshipEdges[0].bToA, swappedDirection.relationshipEdges[0].aToB,
];
const directionResult = compareIdentityDriftEvidence(rollback, { ...live, input: swappedDirection }, completion);
assert.equal(directionResult.status, 'DIFFERENT');
assert.equal(directionResult.domains.relationships, 'DIFFERENT');

// Owner/controller and legacy leader/controller projections remain distinct and compared independently.
const mergedRoles = structuredClone(input);
mergedRoles.countries[0].cities[0].factions[0].ownerCharacterId = 'char_bbbbbbbb';
const factionResult = compareIdentityDriftEvidence(rollback, { ...live, input: mergedRoles }, completion);
assert.equal(factionResult.status, 'DIFFERENT');
assert.equal(factionResult.domains.factions, 'DIFFERENT');
assert.equal(factionResult.domains.locations, 'MATCH');

const before = JSON.stringify({ rollback, live });
compareIdentityDriftEvidence(rollback, live, completion);
assert.equal(JSON.stringify({ rollback, live }), before, 'comparison must not mutate caller evidence');

// Service adapter must remain read-only and may only label a stable post-rollback capture when given a matching completion receipt.
const service = readFileSync(new URL('../services/identityDriftComparisonService.ts', import.meta.url), 'utf8');
assert.match(service, /captureLatestIdentityRollbackTarget/);
assert.match(service, /selectLatestCommittedSnapshot/);
assert.match(service, /auditLiveIdentityDrift/);
assert.match(service, /completion\.outcome !== 'ROLLED_BACK'/);
assert.match(service, /createIncompleteIdentityDriftComparison/);
assert.doesNotMatch(service, /\.setState\(|rollbackTurnTransaction\(|commitTurnTransaction\(/);
const transaction = readFileSync(new URL('../services/turnTransaction.ts', import.meta.url), 'utf8');
assert.match(transaction, /export async function rollbackTurnTransaction/);
assert.match(transaction, /setDomainEventTransactionStatus\(id, 'rolled_back'\)/);
assert.match(transaction, /useTurnHistoryStore\.getState\(\)\.removeSnapshot\(id\)/);
console.log('V20.54 Stage2E live/rollback evidence comparison passed');
