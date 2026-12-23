import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { validateDomainOperationContract } = require('../.test-build/domain/lcse/domainOperationContract.js');
const {
  PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT,
  TRUSTED_DOMAIN_OPERATION_REGISTRY,
  createDomainOperationRegistry,
  resolveTrustedDomainOperationContract,
} = require('../.test-build/domain/lcse/domainOperationRegistry.js');

assert.equal(validateDomainOperationContract(PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT).valid, true);
assert.equal(TRUSTED_DOMAIN_OPERATION_REGISTRY.valid, true, TRUSTED_DOMAIN_OPERATION_REGISTRY.issues.join('|'));
const resolved = resolveTrustedDomainOperationContract('profession.hire', '1.0.0', '1.0.0');
assert.equal(resolved.status, 'FOUND');
assert.equal(resolved.contract.admission, 'SHADOW_ONLY');
assert.equal(resolved.contract.productionWriteEnabled, false);
assert.notEqual(resolved.contract.obligations.pId, resolved.contract.obligations.pExec);
assert.notEqual(resolved.contract.obligations.pExec, resolved.contract.obligations.pTask);
assert.equal(resolved.contract.scope.localResultNeverImpliesGlobalCompleteness, true);
assert.equal(resolved.contract.unknownPolicy.unknownIsNotFalse, true);
assert.equal(resolved.contract.unknownPolicy.conflictIsNotTrue, true);
assert.equal(resolved.contract.result.expectedFacts.length, resolved.contract.result.readbackObservations.length);
assert.equal(new Set(resolved.contract.result.readbackObservations.map(row => row.expectedFactRef)).size, resolved.contract.result.expectedFacts.length);
assert.equal(resolveTrustedDomainOperationContract('inventory.transfer', '1.0.0', '1.0.0').status, 'OPERATION_NOT_REGISTERED');
assert.equal(resolveTrustedDomainOperationContract('profession.hire', '2.0.0', '1.0.0').status, 'ADAPTER_VERSION_UNSUPPORTED');
assert.equal(resolveTrustedDomainOperationContract('profession.hire', '1.0.0', '2.0.0').status, 'POLICY_VERSION_MISMATCH');
assert.equal(resolveTrustedDomainOperationContract('profession.hire', '1.0.0', '1.0.0', '2.0.0').status, 'OPERATION_VERSION_MISMATCH');

const copy = structuredClone(PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT);
copy.admission = 'EXECUTION_ELIGIBLE';
copy.productionWriteEnabled = false;
assert.ok(validateDomainOperationContract(copy).issues.includes('EXECUTION_ELIGIBLE_REQUIRES_EXPLICIT_WRITE_GATE'));
const openWithoutBoundary = structuredClone(PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT);
openWithoutBoundary.scope.mode = 'OPEN_DOMAIN';
openWithoutBoundary.scope.unknownBoundaryRefs = [];
assert.ok(validateDomainOperationContract(openWithoutBoundary).issues.includes('OPEN_DOMAIN_OPERATION_REQUIRES_UNKNOWN_BOUNDARY'));
const finiteWithFrontier = structuredClone(PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT);
finiteWithFrontier.scope.unknownBoundaryRefs = ['unknown.frontier'];
assert.ok(validateDomainOperationContract(finiteWithFrontier).issues.includes('FINITE_OPERATION_CANNOT_CLAIM_UNKNOWN_FRONTIER'));
const nonAuthoritativeReadback = structuredClone(PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT);
nonAuthoritativeReadback.result.readbackObservations[0].sourceKind = 'AUTHORITATIVE_STORE';
nonAuthoritativeReadback.result.readbackObservations[0].authorityRef = 'narrativeProjection';
assert.ok(validateDomainOperationContract(nonAuthoritativeReadback).issues.includes('DOMAIN_OPERATION_READBACK_BINDING_INVALID'));
const duplicateFacts = structuredClone(PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT);
duplicateFacts.result.readbackObservations[1].expectedFactRef = duplicateFacts.result.readbackObservations[0].expectedFactRef;
assert.ok(validateDomainOperationContract(duplicateFacts).issues.includes('DOMAIN_OPERATION_READBACK_NOT_ONE_TO_ONE'));
for (const malformed of [null, [], {}, { scope: null }, { ...copy, scope: null }, { ...copy, authorities: [null] }]) {
  const report = validateDomainOperationContract(malformed);
  assert.equal(report.valid, false);
  assert.ok(Array.isArray(report.issues));
}
assert.equal(createDomainOperationRegistry([PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT, PROFESSION_HIRE_DOMAIN_OPERATION_CONTRACT]).valid, false,
  'duplicate operation descriptors must fail closed');
assert.equal(createDomainOperationRegistry([null]).valid, false, 'malformed registry rows must not throw or register');
console.log('V309 generic domain-operation contract and trusted registry tests passed');
