import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const {
  STRUCTURE_FIVE_DIMENSIONS,
  STRUCTURE_TASK_PROFILES,
  DEFERRED_STRUCTURE_TASK_PROFILES,
  inspectStructureProfileCompleteness,
} = await import('../.test-build/domain/structureProfileCompleteness.js');

const expectedDimensions = [
  ['subject-boundary', '主体完整逻辑边界'],
  ['internal-rules', '内在规则构成'],
  ['mutable-traits', '本身特质呈现'],
  ['role-permission', '位格'],
  ['facts-relations', '事实/事态关系'],
];
assert.deepEqual(STRUCTURE_FIVE_DIMENSIONS.map(({ id, label }) => [id, label]), expectedDimensions,
  'Five dimensions must retain the roadmap labels and order.');

const profileIds = ['character.create', 'character.hydrate', 'item.quick-gift-transfer'];
assert.deepEqual(Object.keys(STRUCTURE_TASK_PROFILES).sort(), [...profileIds].sort());
for (const profile of Object.values(STRUCTURE_TASK_PROFILES)) {
  assert.equal(profile.profileVersion, '0.1.0-draft');
  assert.deepEqual(profile.dimensions.map(row => row.id), expectedDimensions.map(row => row[0]));
  assert.ok(Object.isFrozen(profile));
  assert.ok(Object.isFrozen(profile.dimensions));
  for (const dimension of profile.dimensions) {
    assert.ok(Object.isFrozen(dimension));
    assert.ok(Object.isFrozen(dimension.fields));
    assert.ok(Object.isFrozen(dimension.rules));
  }
  for (const dimension of profile.dimensions) {
    for (const field of dimension.fields) {
      assert.ok(field.fieldPath.length > 0);
      assert.ok(field.source.file.length > 0);
      assert.ok(fs.existsSync(path.join(root, field.source.file)), `Source file missing: ${field.source.file}`);
    }
    for (const rule of dimension.rules) {
      assert.equal(rule.runtimeVerification, 'SOURCE_DEFINED_NOT_RUNTIME_VERIFIED');
      assert.ok(fs.existsSync(path.join(root, rule.source.file)), `Rule source missing: ${rule.source.file}`);
    }
  }
}

function requiredObservations(profileId) {
  const profile = STRUCTURE_TASK_PROFILES[profileId];
  return profile.dimensions.flatMap(dimension => dimension.fields
    .filter(field => field.requirement === 'REQUIRED')
    .map((field, index) => ({
      fieldPath: field.fieldPath,
      state: 'PRESENT',
      sourcePath: `snapshot.${profile.objectKind}.${profileId}.${index}`,
      evidenceRef: `${profileId}:fixture:${index}`,
    })));
}

for (const profileId of profileIds) {
  const result = inspectStructureProfileCompleteness({ profileId, evidence: requiredObservations(profileId) });
  assert.equal(result.status, 'SATISFIED_WITHIN_PROFILE', `${profileId} should be satisfied within its bounded profile.`);
  assert.deepEqual(result.unresolvedRequiredFields, []);
  assert.equal(result.dimensions.length, 5);
  assert.ok(Object.isFrozen(result));
  assert.ok(Object.isFrozen(result.dimensions));
  assert.match(result.warning, /不等于对象完整/);
}

// Character creation may generate CharacterId in addEntity; the input ID is optional,
// but post-write component identity and ECS runtime key remain required observations.
const createProfile = STRUCTURE_TASK_PROFILES['character.create'];
const createFields = createProfile.dimensions.flatMap(row => row.fields);
assert.equal(createFields.find(row => row.fieldPath === 'input.character.characterId').requirement, 'OPTIONAL');
assert.equal(createFields.find(row => row.fieldPath === 'observed.character.characterId').requirement, 'REQUIRED');
assert.equal(createFields.find(row => row.fieldPath === 'observed.ecsEntity.id').requirement, 'REQUIRED');
assert.ok(createProfile.explicitExclusions.some(row => row.includes('addEntity/updateComponent')));

// Hydration: serialized ID may be absent for deterministic legacy fallback;
// final ID and ECS map key must be observed after successful hydration.
const hydrateProfile = STRUCTURE_TASK_PROFILES['character.hydrate'];
const hydrateFields = hydrateProfile.dimensions.flatMap(row => row.fields);
assert.equal(hydrateFields.find(row => row.fieldPath === 'input.components.character.characterId').requirement, 'OPTIONAL');
assert.equal(hydrateFields.find(row => row.fieldPath === 'observed.character.characterId').requirement, 'REQUIRED');
assert.equal(hydrateFields.find(row => row.fieldPath === 'observed.ecsEntity.id').requirement, 'REQUIRED');

// Missing a required field remains DEFERRED/INCOMPLETE; nothing is invented.
const createEvidence = requiredObservations('character.create')
  .filter(row => row.fieldPath !== 'input.character.name');
const missingRequired = inspectStructureProfileCompleteness({ profileId: 'character.create', evidence: createEvidence });
assert.equal(missingRequired.status, 'INCOMPLETE');
assert.deepEqual(missingRequired.unresolvedRequiredFields, ['input.character.name']);
const subjectDim = missingRequired.dimensions.find(row => row.id === 'subject-boundary');
assert.equal(subjectDim.status, 'INCOMPLETE');
assert.equal(subjectDim.fields.find(row => row.fieldPath === 'input.character.name').status, 'DEFERRED');

// PRESENT without exact sourcePath is not accepted as evidence.
const noPathEvidence = requiredObservations('character.hydrate').map(row => ({ ...row }));
noPathEvidence[0].sourcePath = '   ';
const noPath = inspectStructureProfileCompleteness({ profileId: 'character.hydrate', evidence: noPathEvidence });
assert.equal(noPath.status, 'INCOMPLETE');
assert.equal(noPath.unresolvedRequiredFields[0], noPathEvidence[0].fieldPath);

// Duplicate independent observations of the same field are a conflict.
const duplicateEvidence = requiredObservations('character.create');
duplicateEvidence.push({ ...duplicateEvidence[0], sourcePath: 'snapshot.other-character.name' });
const duplicate = inspectStructureProfileCompleteness({ profileId: 'character.create', evidence: duplicateEvidence });
assert.equal(duplicate.status, 'CONFLICT');
assert.equal(duplicate.dimensions.find(row => row.id === 'subject-boundary').status, 'CONFLICT');

// Optional evidence may be absent without forcing unrelated five-dimension fields.
const hydrateOptionalAbsent = inspectStructureProfileCompleteness({
  profileId: 'character.hydrate', evidence: requiredObservations('character.hydrate'),
});
assert.equal(hydrateOptionalAbsent.status, 'SATISFIED_WITHIN_PROFILE');
assert.ok(hydrateOptionalAbsent.dimensions.some(row => row.fields.some(field => field.status === 'OPTIONAL_NOT_OBSERVED')));

// Out-of-profile fields (e.g. unrelated level/asset attributes) must not alter the
// actual task result or any five-dimension verdict.
const baseline = inspectStructureProfileCompleteness({
  profileId: 'character.create', evidence: requiredObservations('character.create'),
});
const withUnrelated = inspectStructureProfileCompleteness({
  profileId: 'character.create',
  evidence: [...requiredObservations('character.create'),
    { fieldPath: 'character.unrelated.level', state: 'CONFLICT', sourcePath: 'other.profile.level' },
    { fieldPath: 'world.unrelated.market', state: 'MISSING', sourcePath: 'world.market' }],
});
assert.equal(withUnrelated.status, baseline.status);
assert.deepEqual(withUnrelated.dimensions, baseline.dimensions);
assert.equal(withUnrelated.ignoredOutOfProfileEvidence, 2);

// The quick-gift transfer is explicitly different from market trade/sale and retains
// both ownership closure and mutual relationship gates as source-backed rule refs.
const itemProfile = STRUCTURE_TASK_PROFILES['item.quick-gift-transfer'];
assert.match(itemProfile.taskLabel, /不含市场出售/);
assert.ok(itemProfile.explicitExclusions.some(row => row.includes('sellItem/市场出售')));
const itemInternal = itemProfile.dimensions.find(row => row.id === 'internal-rules');
assert.ok(itemInternal.fields.some(row => row.fieldPath === 'snapshot.state.systemInventory' && row.requirement === 'REQUIRED'));
assert.ok(itemInternal.fields.some(row => row.fieldPath === 'snapshot.expectedWorldVersion' && row.requirement === 'REQUIRED'));
assert.ok(itemInternal.rules.some(row => row.ruleId === 'item-transfer-ownership-closure'));
const itemRole = itemProfile.dimensions.find(row => row.id === 'role-permission');
assert.ok(itemRole.rules.some(row => row.ruleId === 'quick-gift-relationship-gate'));
assert.ok(itemRole.fields.some(row => row.fieldPath === 'snapshot.recipient.lifeStatus' && row.requirement === 'OPTIONAL')); 
assert.ok(itemRole.fields.some(row => row.fieldPath === 'snapshot.characters[].name' && row.requirement === 'REQUIRED'));
const itemRelations = itemProfile.dimensions.find(row => row.id === 'facts-relations');
assert.ok(itemRelations.fields.some(row => row.fieldPath === 'snapshot.relationship.met'));
assert.ok(itemRelations.fields.some(row => row.fieldPath === 'snapshot.relationship.senderLinked'));
assert.ok(itemRelations.fields.some(row => row.fieldPath === 'snapshot.relationship.recipientLinked'));
assert.ok(itemRelations.rules.some(row => row.ruleId === 'quick-gift-goodwill-projection'));
assert.ok(itemProfile.dimensions.find(row => row.id === 'mutable-traits').fields.some(row => row.fieldPath === 'source.item.value' && row.requirement === 'OPTIONAL'));

// The production API types systemInventory as optional, but this profile requires an
// explicit snapshot observation to claim the entire ownership graph was supplied.
const itemEvidenceWithoutSystemPool = requiredObservations('item.quick-gift-transfer')
  .filter(row => row.fieldPath !== 'snapshot.state.systemInventory');
const missingSystemPool = inspectStructureProfileCompleteness({
  profileId: 'item.quick-gift-transfer', evidence: itemEvidenceWithoutSystemPool,
});
assert.equal(missingSystemPool.status, 'INCOMPLETE');
assert.ok(missingSystemPool.unresolvedRequiredFields.includes('snapshot.state.systemInventory'));

// Faction headquarters reassignment is not registered as an active profile while
// the complete authoritative writer/transaction/history path remains unknown.
assert.equal(DEFERRED_STRUCTURE_TASK_PROFILES.length, 1);
assert.equal(DEFERRED_STRUCTURE_TASK_PROFILES[0].profileId, 'faction.headquarters.reassign');
assert.equal(DEFERRED_STRUCTURE_TASK_PROFILES[0].status, 'DEFERRED');

assert.throws(() => inspectStructureProfileCompleteness({ profileId: 'faction.headquarters.reassign', evidence: [] }), /Unknown structure task profile/);

// Audit is pure: the evidence object passed by caller is not modified.
const immutableInput = requiredObservations('item.quick-gift-transfer');
const before = JSON.stringify(immutableInput);
inspectStructureProfileCompleteness({ profileId: 'item.quick-gift-transfer', evidence: immutableInput });
assert.equal(JSON.stringify(immutableInput), before);

console.log('V20.60.0 task-scoped five-dimension profiles, Character create/hydrate, item quick-gift transfer, unknown evidence and non-authority boundaries passed.');
