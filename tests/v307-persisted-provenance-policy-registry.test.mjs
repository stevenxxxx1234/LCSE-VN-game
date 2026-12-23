import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { PROFESSION_HIRE_ADAPTER_VERSION } = require('../.test-build/domain/lcse/professionHireAdapterVersion.js');
const {
  createPersistedProvenancePolicyRegistry,
  TRUSTED_PERSISTED_PROVENANCE_POLICY_REGISTRY,
  resolveTrustedPersistedProvenancePolicy,
  getLcseCapabilityPolicyReadiness,
} = require('../.test-build/domain/lcse/persistedProvenancePolicyRegistry.js');

const run = {
  schemaVersion: 1,
  operationType: 'profession.hire',
  adapterVersion: PROFESSION_HIRE_ADAPTER_VERSION,
  domainId: 'profession',
  actorId: 'char-hire-001',
  requestInput: {
    contractId: 'contract-hire-001', characterId: 'char-hire-001', factionId: 'faction-hire-001',
    skillId: 'skill-hire-001', positionName: '财务分析师', description: '负责财务分析与投资风控',
    requiredSkillCategory: 'life_profession', requiredSkillSubCategory: '金融投资',
    annualSalary: 12000, tier: 2, jobOpeningId: 'opening-hire-001',
  },
};

assert.equal(TRUSTED_PERSISTED_PROVENANCE_POLICY_REGISTRY.valid, true, TRUSTED_PERSISTED_PROVENANCE_POLICY_REGISTRY.issues.join('|'));
assert.equal(TRUSTED_PERSISTED_PROVENANCE_POLICY_REGISTRY.definitions.length, 1);
assert.deepEqual(TRUSTED_PERSISTED_PROVENANCE_POLICY_REGISTRY.definitions[0].compatibleAdapterVersions, [PROFESSION_HIRE_ADAPTER_VERSION]);
assert.equal(PROFESSION_HIRE_ADAPTER_VERSION, '1.0.0', 'the registry and production Adapter share the actual adapter version constant');
const found = resolveTrustedPersistedProvenancePolicy(run);
assert.equal(found.status, 'FOUND');
assert.equal(found.definition.policyRef, 'profession.hire.persisted-provenance');
assert.equal(found.binding.policyVersion, '1.0.0');
assert.equal(found.binding.operationType, 'profession.hire');
assert.equal(resolveTrustedPersistedProvenancePolicy({ ...run, operationType: 'inventory.transfer' }).status, 'UNREGISTERED_OPERATION');
assert.equal(resolveTrustedPersistedProvenancePolicy({ ...run, adapterVersion: '2.0.0' }).status, 'ADAPTER_VERSION_UNSUPPORTED');
assert.equal(resolveTrustedPersistedProvenancePolicy(run, '9.9.9').status, 'POLICY_VERSION_NOT_REGISTERED');
assert.equal(resolveTrustedPersistedProvenancePolicy({ ...run, requestInput: { ...run.requestInput, annualSalary: -1 } }).status, 'RUN_BINDING_INVALID');

const definition = TRUSTED_PERSISTED_PROVENANCE_POLICY_REGISTRY.definitions[0];
const malformedNullRegistry = createPersistedProvenancePolicyRegistry([null]);
assert.equal(malformedNullRegistry.valid, false);
assert.equal(malformedNullRegistry.resolve(run).status, 'REGISTRY_INVALID');
const malformedAdapterListRegistry = createPersistedProvenancePolicyRegistry([{ ...definition, compatibleAdapterVersions: undefined }]);
assert.equal(malformedAdapterListRegistry.valid, false);
assert.equal(malformedAdapterListRegistry.resolve(run).status, 'REGISTRY_INVALID');

const duplicateRegistry = createPersistedProvenancePolicyRegistry([definition, definition]);
assert.equal(duplicateRegistry.valid, false);
assert.ok(duplicateRegistry.issues.some(row => row.startsWith('POLICY_KEY_DUPLICATE:')));
assert.equal(duplicateRegistry.resolve(run).status, 'REGISTRY_INVALID');

const alternative = {
  ...definition,
  policyVersion: '2.0.0',
  compatibleAdapterVersions: [PROFESSION_HIRE_ADAPTER_VERSION],
  createBinding: () => ({ ...found.binding, policyVersion: '2.0.0' }),
};
const ambiguousRegistry = createPersistedProvenancePolicyRegistry([definition, alternative]);
assert.equal(ambiguousRegistry.valid, false);
assert.ok(ambiguousRegistry.issues.some(row => row.startsWith('ACTIVE_POLICY_ADAPTER_MATCH_AMBIGUOUS:')));

const retired = {
  ...definition,
  lifecycle: 'RETIRED',
  retiredByPolicyVersion: '2.0.0',
  retirementReason: 'Explicit test retirement; historical rows require an owner-approved migration.',
};
const successor = {
  ...definition,
  policyVersion: '2.0.0',
  compatibleAdapterVersions: ['2.0.0'],
  createBinding: () => ({ ...found.binding, policyVersion: '2.0.0' }),
};
const retiredRegistry = createPersistedProvenancePolicyRegistry([retired, successor]);
assert.equal(retiredRegistry.valid, true, retiredRegistry.issues.join('|'));
assert.equal(retiredRegistry.resolve(run).status, 'POLICY_RETIRED');
assert.equal(retiredRegistry.resolve({ ...run, adapterVersion: '2.0.0' }).status, 'FOUND');

const missingRetirement = createPersistedProvenancePolicyRegistry([{ ...retired, retirementReason: undefined }, successor]);
assert.equal(missingRetirement.valid, false);
assert.ok(missingRetirement.issues.some(row => row.startsWith('RETIRED_POLICY_REQUIRES_EXPLICIT_SUCCESSOR_AND_REASON:')));
const missingSuccessor = createPersistedProvenancePolicyRegistry([retired]);
assert.equal(missingSuccessor.valid, false);
assert.ok(missingSuccessor.issues.some(row => row.startsWith('RETIRED_POLICY_SUCCESSOR_NOT_REGISTERED:')));

const readiness = getLcseCapabilityPolicyReadiness();
assert.equal(readiness.length, 17, 'the architecture report must cover all 17 existing capability families');
const profession = readiness.find(row => row.domainId === 'profession');
assert.deepEqual(profession.registeredOperationTypes, ['profession.hire']);
assert.equal(profession.policyCoverage, 'PARTIAL');
assert.ok(profession.unregisteredOperationFamilies.includes('terminate'));
assert.ok(profession.unregisteredOperationFamilies.includes('service-delivery'));
assert.equal(readiness.filter(row => row.policyCoverage === 'NONE').length, 16);
assert.ok(readiness.filter(row => row.domainId !== 'profession').every(row => row.registeredOperationTypes.length === 0
  && row.unregisteredOperationFamilies.length > 0));

console.log('V20.65.60 trusted provenance policy registry and 17-domain readiness tests passed.');
