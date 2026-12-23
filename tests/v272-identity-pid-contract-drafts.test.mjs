import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { IDENTITY_CONTRACT_READINESS, IDENTITY_REFERENCE_READINESS } from '../.test-build/domain/identityContractReadiness.js';
import {
  IDENTITY_P_ID_DRAFT_VERSION,
  IDENTITY_P_ID_CONTRACT_DRAFTS,
  IDENTITY_REFERENCE_CONTRACT_DRAFTS,
  getIdentityPIdContractDraft,
  getIdentityPIdContractDraftSummary,
} from '../.test-build/domain/identityContractDefinitions.js';

const expectedKinds = ['character', 'city', 'country', 'faction', 'item', 'location', 'relationship'];
assert.deepEqual(Object.keys(IDENTITY_P_ID_CONTRACT_DRAFTS).sort(), expectedKinds);
assert.equal(IDENTITY_P_ID_DRAFT_VERSION, '0.1.0-draft');

const summary = getIdentityPIdContractDraftSummary();
assert.deepEqual(summary, {
  contractCount: 7,
  partialCount: 6,
  deferredCount: 1,
  predicateCount: 8,
  referenceContractCount: 4,
  deferredPolicyCount: 49,
});

for (const [kind, contract] of Object.entries(IDENTITY_P_ID_CONTRACT_DRAFTS)) {
  assert.equal(contract.objectKind, kind);
  assert.equal(contract.contractVersion, IDENTITY_P_ID_DRAFT_VERSION);
  assert.ok(contract.contractId && contract.identityType);
  assert.ok(contract.scopeAndLimits.length > 0, `${kind} must state its scope`);
  for (const predicate of contract.predicates) {
    assert.ok(predicate.predicateId && predicate.sourceReadinessFragmentId);
    assert.ok(predicate.statement && predicate.scope && predicate.limitations.length > 0);
    const sourceFragment = IDENTITY_CONTRACT_READINESS[kind].fragments.find(row => row.predicateId === predicate.sourceReadinessFragmentId);
    assert.ok(sourceFragment, `${kind}.${predicate.predicateId} must resolve to its readiness evidence`);
    for (const evidence of sourceFragment.evidence) {
      assert.ok(existsSync(join(process.cwd(), evidence.file)), `missing ${kind} evidence source ${evidence.file}`);
    }
  }
  for (const [policyName, policy] of Object.entries(contract.policies)) {
    assert.equal(policy.status, 'DEFERRED', `${kind}.${policyName} must not invent an unsupported lifecycle policy`);
    assert.ok(policy.reason.length > 0, `${kind}.${policyName} needs a reason`);
  }
}

const character = getIdentityPIdContractDraft('character');
assert.equal(character.status, 'PARTIAL');
assert.ok(character.identityFields.some(field => field.fieldPath === 'Character.characterId' && field.role === 'primary-identity-key'));
assert.ok(character.identityFields.some(field => field.fieldPath === 'ECS Entity.id / ECS map key' && field.role === 'runtime-key-consistency-reference'));
assert.equal(character.immutableFieldAssessment.status, 'NOT_GLOBALLY_ENFORCED');
assert.match(character.predicates[0].statement, /successfully inspected loaded ECS snapshot/);
assert.match(character.predicates[0].limitations.join('\n'), /addEntity accepts a truthy caller-supplied/);
assert.match(character.predicates[0].limitations.join('\n'), /updateComponent/);
assert.match(character.scopeAndLimits.join('\n'), /not historical non-reuse/);
assert.match(character.protectedSemantics.join('\n'), /NPC permanent death\/purge/);

const item = getIdentityPIdContractDraft('item');
assert.ok(item.identityFields.some(field => field.fieldPath === 'Item.id' && field.role === 'primary-identity-key'));
assert.ok(!item.identityFields.some(field => /owner|container|equipment/i.test(field.fieldPath)), 'owner/container must not become an Item identity field');
assert.equal(item.immutableFieldAssessment.status, 'PATH_SPECIFIC_ONLY');
assert.match(item.scopeAndLimits.join('\n'), /validateUniqueItemOwnership/);
assert.match(item.scopeAndLimits.join('\n'), /owner\/container\/equipment location is a separate mutable relation/);
assert.match(item.protectedSemantics.join('\n'), /material consumption is not reinterpreted/);

for (const kind of ['country', 'city', 'faction']) {
  const record = getIdentityPIdContractDraft(kind);
  assert.equal(record.identityFields[0].stabilityScope, 'after-successful-normalized-world-write');
  assert.match(record.predicates[0].scope, /Normalized/);
  assert.match(record.predicates[0].limitations.join('\n'), /hydrate|provenance|normaliz/i);
}

const location = getIdentityPIdContractDraft('location');
assert.equal(location.status, 'DEFERRED');
assert.deepEqual(location.identityFields, []);
assert.equal(location.predicates.length, 0);

const relationship = getIdentityPIdContractDraft('relationship');
assert.equal(relationship.identityFields[0].role, 'composite-compatibility-key');
assert.equal(relationship.identityFields[1].role, 'derived-payload-key');
assert.match(relationship.identityFields[0].note, /not a CharacterId-based stable identity root/);
assert.match(relationship.predicates[0].limitations.join('\n'), /rename/i);
assert.match(relationship.protectedSemantics.join('\n'), /aToB\/bToA/);

assert.deepEqual(Object.keys(IDENTITY_REFERENCE_CONTRACT_DRAFTS).sort(), [
  'diplomacyReference', 'employment', 'factionMembershipAndRoles', 'headquartersReference',
]);
assert.equal(IDENTITY_REFERENCE_CONTRACT_DRAFTS.employment.status, 'PARTIAL');
assert.match(IDENTITY_REFERENCE_CONTRACT_DRAFTS.employment.observedLifecycle, /preserves employerFactionId/);
assert.equal(IDENTITY_REFERENCE_CONTRACT_DRAFTS.diplomacyReference.status, 'DEFERRED');
for (const [key, ref] of Object.entries(IDENTITY_REFERENCE_CONTRACT_DRAFTS)) {
  assert.ok(ref.fields.length > 0 && ref.unresolvedGuarantees.length > 0 && ref.boundary.length > 0);
  const sourceRef = IDENTITY_REFERENCE_READINESS[key];
  assert.ok(sourceRef, `missing reference readiness record ${key}`);
  for (const evidence of sourceRef.evidence) {
    assert.ok(existsSync(join(process.cwd(), evidence.file)), `missing reference evidence source ${evidence.file}`);
  }
}

function assertDeepFrozen(value, label) {
  if (!value || typeof value !== 'object') return;
  assert.ok(Object.isFrozen(value), `${label} is not frozen`);
  for (const [key, child] of Object.entries(value)) assertDeepFrozen(child, `${label}.${key}`);
}
assertDeepFrozen(IDENTITY_P_ID_CONTRACT_DRAFTS, 'IDENTITY_P_ID_CONTRACT_DRAFTS');
assertDeepFrozen(IDENTITY_REFERENCE_CONTRACT_DRAFTS, 'IDENTITY_REFERENCE_CONTRACT_DRAFTS');
assert.throws(() => { character.identityFields[0].fieldPath = 'tampered'; }, TypeError);

console.log('V20.59.0 source-backed P_id contract draft catalog passed.');
