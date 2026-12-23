import type { LcseOperationRun } from './persistence';
import type { PersistedProvenanceBinding } from './persistedProvenance';
import { createProfessionHireProvenanceBinding } from './professionHireProvenance';
import { PROFESSION_HIRE_ADAPTER_VERSION } from './professionHireAdapterVersion';
import { LCSE_DOMAIN_CAPABILITY_CATALOG } from './capabilityCatalog';
import { TRUSTED_DOMAIN_OPERATION_REGISTRY } from './domainOperationRegistry';

export type PersistedProvenancePolicyLifecycle = 'ACTIVE' | 'RETIRED';

export interface PersistedProvenancePolicyDefinition {
  readonly policyRef: string;
  readonly policyVersion: string;
  readonly operationType: string;
  readonly runSchemaVersion: 1;
  readonly compatibleAdapterVersions: readonly string[];
  readonly lifecycle: PersistedProvenancePolicyLifecycle;
  readonly retiredByPolicyVersion?: string;
  readonly retirementReason?: string;
  readonly createBinding: (run: LcseOperationRun) => PersistedProvenanceBinding | null;
}

export type PersistedProvenancePolicyResolution =
  | { status: 'FOUND'; definition: PersistedProvenancePolicyDefinition; binding: PersistedProvenanceBinding }
  | { status: 'UNREGISTERED_OPERATION' | 'ADAPTER_VERSION_UNSUPPORTED' | 'POLICY_VERSION_NOT_REGISTERED' | 'POLICY_RETIRED' | 'POLICY_MATCH_AMBIGUOUS' | 'DOMAIN_OPERATION_CONTRACT_NOT_REGISTERED' | 'REGISTRY_INVALID' | 'RUN_BINDING_INVALID'; blockers: readonly string[] };

export interface PersistedProvenancePolicyRegistry {
  readonly valid: boolean;
  readonly issues: readonly string[];
  readonly definitions: readonly PersistedProvenancePolicyDefinition[];
  resolve(run: LcseOperationRun, requestedPolicyVersion?: string): PersistedProvenancePolicyResolution;
}

const ID_PATTERN = /^[a-z][a-z0-9._-]{1,127}$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

function isNonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Constructs a policy registry from trusted application definitions. The registry
 * validates key uniqueness and adapter compatibility once; runtime callers cannot
 * submit policy definitions or arbitrary bindings.
 */
export function createPersistedProvenancePolicyRegistry(
  definitions: readonly PersistedProvenancePolicyDefinition[],
): PersistedProvenancePolicyRegistry {
  const issues: string[] = [];
  if (!Array.isArray(definitions)) {
    issues.push('POLICY_REGISTRY_DEFINITIONS_NOT_ARRAY');
  }
  const rows = Array.isArray(definitions) ? [...definitions] : [];
  const keys = new Set<string>();
  const refs = new Set<string>();
  const adapterMatches = new Set<string>();

  rows.forEach((row, index) => {
    if (!row || typeof row !== 'object') {
      issues.push(`POLICY_DEFINITION_INVALID:${index}`);
      return;
    }
    if (!isNonEmpty(row.policyRef) || !ID_PATTERN.test(row.policyRef)
      || !isNonEmpty(row.operationType) || !ID_PATTERN.test(row.operationType)
      || !isNonEmpty(row.policyVersion) || !VERSION_PATTERN.test(row.policyVersion)
      || row.runSchemaVersion !== 1 || !Array.isArray(row.compatibleAdapterVersions)
      || row.compatibleAdapterVersions.length === 0
      || row.compatibleAdapterVersions.some((version: string) => !isNonEmpty(version) || !VERSION_PATTERN.test(version))
      || new Set(row.compatibleAdapterVersions).size !== row.compatibleAdapterVersions.length
      || !['ACTIVE', 'RETIRED'].includes(row.lifecycle)
      || typeof row.createBinding !== 'function') {
      issues.push(`POLICY_DEFINITION_INVALID:${index}`);
      return;
    }
    const key = `${row.operationType}::${row.policyVersion}`;
    if (keys.has(key)) issues.push(`POLICY_KEY_DUPLICATE:${key}`);
    keys.add(key);
    const refKey = `${row.policyRef}::${row.policyVersion}`;
    if (refs.has(refKey)) issues.push(`POLICY_REF_VERSION_DUPLICATE:${refKey}`);
    refs.add(refKey);
    if (row.lifecycle === 'RETIRED' && (!isNonEmpty(row.retiredByPolicyVersion)
      || !VERSION_PATTERN.test(row.retiredByPolicyVersion) || !isNonEmpty(row.retirementReason))) {
      issues.push(`RETIRED_POLICY_REQUIRES_EXPLICIT_SUCCESSOR_AND_REASON:${key}`);
    }
    if (row.lifecycle === 'ACTIVE' && (row.retiredByPolicyVersion !== undefined || row.retirementReason !== undefined)) {
      issues.push(`ACTIVE_POLICY_HAS_RETIREMENT_METADATA:${key}`);
    }
    if (row.lifecycle === 'ACTIVE') {
      for (const adapterVersion of row.compatibleAdapterVersions) {
        const matchKey = `${row.operationType}::${adapterVersion}`;
        if (adapterMatches.has(matchKey)) issues.push(`ACTIVE_POLICY_ADAPTER_MATCH_AMBIGUOUS:${matchKey}`);
        adapterMatches.add(matchKey);
      }
    }
  });
  for (const row of rows) {
    if (row?.lifecycle !== 'RETIRED') continue;
    const successor = rows.find(candidate => candidate.operationType === row.operationType
      && candidate.policyVersion === row.retiredByPolicyVersion && candidate.lifecycle === 'ACTIVE');
    if (!successor) issues.push(`RETIRED_POLICY_SUCCESSOR_NOT_REGISTERED:${row.operationType}:${row.policyVersion}->${row.retiredByPolicyVersion}`);
  }

  // Malformed entries are retained as registry errors, never allowed to crash
  // registry construction while freezing an untrusted/incompatible row.
  const frozenRows = Object.freeze(rows.filter((row): row is PersistedProvenancePolicyDefinition =>
    Boolean(row) && typeof row === 'object' && Array.isArray((row as PersistedProvenancePolicyDefinition).compatibleAdapterVersions),
  ).map(row => Object.freeze({
    ...row,
    compatibleAdapterVersions: Object.freeze([...row.compatibleAdapterVersions]),
  })));
  const registry: PersistedProvenancePolicyRegistry = {
    valid: issues.length === 0,
    issues: Object.freeze([...issues]),
    definitions: frozenRows,
    resolve(run, requestedPolicyVersion) {
      if (issues.length) return { status: 'REGISTRY_INVALID', blockers: Object.freeze([...issues]) };
      if (!run || typeof run !== 'object' || run.schemaVersion !== 1 || !isNonEmpty(run.operationType) || !isNonEmpty(run.adapterVersion)) {
        return { status: 'RUN_BINDING_INVALID', blockers: ['POLICY_RUN_DESCRIPTOR_INVALID'] };
      }
      const forOperation = frozenRows.filter(row => row.operationType === run.operationType);
      if (!forOperation.length) return { status: 'UNREGISTERED_OPERATION', blockers: [`POLICY_OPERATION_NOT_REGISTERED:${run.operationType}`] };
      const versioned = requestedPolicyVersion === undefined
        ? forOperation
        : forOperation.filter(row => row.policyVersion === requestedPolicyVersion);
      if (!versioned.length) return { status: 'POLICY_VERSION_NOT_REGISTERED', blockers: [`POLICY_VERSION_NOT_REGISTERED:${run.operationType}:${requestedPolicyVersion}`] };
      const adapterCompatible = versioned.filter(row => row.compatibleAdapterVersions.includes(run.adapterVersion));
      if (!adapterCompatible.length) return { status: 'ADAPTER_VERSION_UNSUPPORTED', blockers: [`POLICY_ADAPTER_VERSION_UNSUPPORTED:${run.operationType}:${run.adapterVersion}`] };
      const active = adapterCompatible.filter(row => row.lifecycle === 'ACTIVE');
      if (active.length > 1) return { status: 'POLICY_MATCH_AMBIGUOUS', blockers: [`POLICY_MATCH_AMBIGUOUS:${run.operationType}:${run.adapterVersion}`] };
      if (!active.length) return { status: 'POLICY_RETIRED', blockers: adapterCompatible.map(row => `POLICY_RETIRED:${row.policyRef}@${row.policyVersion}:REQUIRES_EXPLICIT_MIGRATION`) };
      const definition = active[0];
      let binding: PersistedProvenanceBinding | null;
      try { binding = definition.createBinding(run); }
      catch { binding = null; }
      if (!binding || binding.operationType !== run.operationType || binding.policyRef !== definition.policyRef
        || binding.policyVersion !== definition.policyVersion) {
        return { status: 'RUN_BINDING_INVALID', blockers: [`POLICY_BINDING_FACTORY_REJECTED:${definition.policyRef}@${definition.policyVersion}`] };
      }
      return { status: 'FOUND', definition, binding };
    },
  };
  return Object.freeze(registry);
}

/** Trusted built-ins are application-owned and deliberately not caller-extensible. */
export const TRUSTED_PERSISTED_PROVENANCE_POLICY_REGISTRY = createPersistedProvenancePolicyRegistry([
  {
    policyRef: 'profession.hire.persisted-provenance',
    policyVersion: '1.0.0',
    operationType: 'profession.hire',
    runSchemaVersion: 1,
    compatibleAdapterVersions: [PROFESSION_HIRE_ADAPTER_VERSION],
    lifecycle: 'ACTIVE',
    createBinding: createProfessionHireProvenanceBinding,
  },
]);

export interface LcseCapabilityPolicyReadiness {
  readonly domainId: string;
  readonly adapterStatus: 'PARTIALLY_IMPLEMENTED' | 'ADAPTER_NOT_REGISTERED';
  readonly registeredOperationTypes: readonly string[];
  readonly unregisteredOperationFamilies: readonly string[];
  readonly policyCoverage: 'PARTIAL' | 'NONE';
}

/**
 * Reporting projection only: capability catalog entries never create or imply an
 * Adapter. Only the operation explicitly present in the trusted registry is counted.
 */
export function getLcseCapabilityPolicyReadiness(): readonly LcseCapabilityPolicyReadiness[] {
  const registered = TRUSTED_PERSISTED_PROVENANCE_POLICY_REGISTRY.valid
    ? TRUSTED_PERSISTED_PROVENANCE_POLICY_REGISTRY.definitions.filter(row => row.lifecycle === 'ACTIVE')
    : [];
  return Object.freeze(LCSE_DOMAIN_CAPABILITY_CATALOG.map(capability => {
    const operations = registered.filter(policy => policy.operationType.startsWith(`${capability.domainId}.`));
    const registeredFamilies = new Set(operations.map(policy => policy.operationType.slice(capability.domainId.length + 1)));
    return Object.freeze({
      domainId: capability.domainId,
      adapterStatus: capability.adapterStatus,
      registeredOperationTypes: Object.freeze(operations.map(row => row.operationType).sort()),
      unregisteredOperationFamilies: Object.freeze(capability.operationFamilies.filter(family => !registeredFamilies.has(family)).slice().sort()),
      policyCoverage: operations.length ? 'PARTIAL' as const : 'NONE' as const,
    });
  }));
}

export function resolveTrustedPersistedProvenancePolicy(
  run: LcseOperationRun,
  requestedPolicyVersion?: string,
): PersistedProvenancePolicyResolution {
  const policy = TRUSTED_PERSISTED_PROVENANCE_POLICY_REGISTRY.resolve(run, requestedPolicyVersion);
  if (policy.status !== 'FOUND') return policy;
  const operationContract = TRUSTED_DOMAIN_OPERATION_REGISTRY.resolve(
    run.operationType,
    run.adapterVersion,
    policy.definition.policyVersion,
  );
  if (operationContract.status !== 'FOUND') {
    return {
      status: 'DOMAIN_OPERATION_CONTRACT_NOT_REGISTERED',
      blockers: Object.freeze(operationContract.blockers.map(item => `DOMAIN_OPERATION_CONTRACT:${item}`)),
    };
  }
  return policy;
}
