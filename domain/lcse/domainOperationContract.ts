import { STRUCTURAL_COMPUTATION_SCHEMA_VERSION } from './structuralComputation';
import { META_LOGIC_SCHEMA_VERSION } from './metaLogic';
import { STRUCTURAL_OPERATOR_CATALOG_REF } from './structuralOperatorCatalog';

const STRUCTURAL_COMPUTATION_SCHEMA_REF = `domain/lcse/structuralComputation.ts#STRUCTURAL_COMPUTATION_SCHEMA_VERSION/${STRUCTURAL_COMPUTATION_SCHEMA_VERSION}` as const;
const META_LOGIC_SCHEMA_REF = `domain/lcse/metaLogic.ts#META_LOGIC_SCHEMA_VERSION/${META_LOGIC_SCHEMA_VERSION}` as const;

/**
 * V20.65.70 — canonical application-facing contract for every LCSE domain operation.
 * This is an orchestration/authority descriptor, not a second domain model and not
 * permission to write. Domain rules and authoritative services remain domain-owned.
 */
export const DOMAIN_OPERATION_CONTRACT_SCHEMA_VERSION = 1 as const;

export type DomainOperationAdmission = 'DRAFT' | 'SHADOW_ONLY' | 'EXECUTION_ELIGIBLE' | 'RETIRED';
export type DomainOperationPrecision = 'BASIC' | 'FUNCTIONAL' | 'HIGH_ASSURANCE';
export type DomainOperationScopeMode = 'FINITE_CLOSED' | 'LOCAL_OPEN' | 'OPEN_DOMAIN';
export type DomainAuthorityKind = 'AUTHORITATIVE_STORE' | 'AUTHORITATIVE_SERVICE' | 'DETERMINISTIC_DERIVED';
export type DomainRelationEndpointRole = 'SOURCE' | 'TARGET' | 'INPUT' | 'OUTPUT';
export type DomainOperationStructuralDimension = 'IDENTITY' | 'CORE_ELEMENTS' | 'ATTRIBUTES' | 'RELATIONS' | 'TEMPORAL' | 'ENVIRONMENT';
export type DomainOperationMetaLogicDimension = 'IDENTITY' | 'RELATION' | 'CONSTRAINT' | 'EVIDENCE' | 'TARGET' | 'RESULT_CORRESPONDENCE';
export type DomainOperationStructuralOperator = 'IDENTIFY' | 'DECOMPOSE' | 'COMPOSE' | 'RELATE' | 'CONSTRAIN' | 'PROPAGATE' | 'TRANSFORM' | 'EVOLVE' | 'VERIFY' | 'RECOVER';

export interface DomainOperationIdentityContractRef {
  readonly structureType: string;
  readonly identityContractRef: string;
  readonly identitySourceRef: string;
  readonly versionSourceRef: string;
  readonly owner: string;
  readonly status: 'IMPLEMENTED' | 'PARTIAL' | 'NOT_ESTABLISHED';
}

export interface DomainOperationObligation {
  readonly obligationRef: string;
  readonly sourceRef: string;
  readonly required: true;
}

export interface DomainOperationAuthorityBinding {
  /** Predicate/fact ref mapped to one authoritative source. */
  readonly factRef: string;
  readonly authorityRef: string;
  readonly sourceRef: string;
  readonly sourceKind: DomainAuthorityKind;
  readonly fieldPath: string;
  readonly versionSourceRef: string;
  readonly owner: string;
}

export interface DomainOperationRelationConstraint {
  readonly relationType: string;
  readonly sourceStructureType: string;
  readonly targetStructureType: string;
  readonly authorityRef: string;
  readonly identityPolicyRef: string;
  readonly cardinalityPolicyRef: string;
  readonly lifecyclePolicyRef: string;
}

export interface DomainOperationCommandContract {
  readonly commandType: string;
  readonly commandFactoryRef: string;
  readonly executorBoundaryRef: string;
  readonly idempotencyKeyRef: string;
  readonly expectedWorldVersionRef: string;
  readonly expectedEntityVersionRefs: readonly string[];
  readonly actorIdentityRef: string;
  readonly targetIdentityRefs: readonly string[];
  readonly writeEntryPointRef: string;
  readonly writesOnlyThroughExistingDomainService: true;
}

export interface DomainOperationTransactionContract {
  readonly strategy: 'ATOMIC' | 'SAGA' | 'COMPENSATION' | 'READ_ONLY';
  readonly transactionBoundaryRef: string;
  readonly transactionIdRequired: boolean;
  readonly affectedDomains: readonly string[];
  readonly affectedEntityRoles: readonly string[];
  readonly emittedEventTypes: readonly string[];
  readonly eventJournalRef: string;
}

export interface DomainOperationReadbackObservation {
  readonly expectedFactRef: string;
  readonly authorityRef: string;
  readonly sourceRef: string;
  readonly sourceKind: 'AUTHORITATIVE_STORE' | 'AUTHORITATIVE_SERVICE';
  readonly fieldPath: string;
  readonly versionSourceRef: string;
  readonly owner: string;
}

export interface DomainOperationResultContract {
  readonly expectedFacts: readonly string[];
  /** Must be one-to-one with expectedFacts; journal/receipt-only sources are forbidden. */
  readonly readbackObservations: readonly DomainOperationReadbackObservation[];
  readonly completionRequiresAllFacts: true;
}

export interface DomainOperationUnknownPolicy {
  readonly missing: 'UNRESOLVED_BLOCK';
  readonly unknown: 'UNRESOLVED_BLOCK';
  readonly conflict: 'CONFLICT_BLOCK';
  readonly stale: 'INVALIDATE_AND_RECOMPUTE';
  readonly unavailable: 'UNRESOLVED_BLOCK';
  readonly unknownIsNotFalse: true;
  readonly conflictIsNotTrue: true;
}

export interface DomainOperationCalculationContract {
  readonly logicLevel: 'OPERATION' | 'TASK' | 'WORLD';
  readonly structuralComputationSchemaRef: typeof STRUCTURAL_COMPUTATION_SCHEMA_REF;
  readonly structuralEvaluatorRef: 'domain/lcse/structuralComputation.ts#evaluateStructuralComputation';
  readonly metaLogicSchemaRef: typeof META_LOGIC_SCHEMA_REF;
  readonly metaLogicEvaluatorRef: 'domain/lcse/metaLogic.ts#assessMetaLogic';
  readonly operatorCatalogRef: typeof STRUCTURAL_OPERATOR_CATALOG_REF;
  readonly structuralDimensions: readonly DomainOperationStructuralDimension[];
  readonly metaLogicDimensions: readonly DomainOperationMetaLogicDimension[];
  readonly supportedOperators: readonly DomainOperationStructuralOperator[];
  readonly candidateReduction: 'NECESSITY_ALTERNATIVE_REDUNDANCY_GROUP_SUFFICIENCY_MINIMALITY';
  readonly evidenceVerdicts: readonly ['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'];
  readonly pIdPExecPTaskIndependent: true;
  readonly domainSemanticsRemainAdapterOwned: true;
}

export const DOMAIN_OPERATION_CALCULATION_PROFILE_V1: DomainOperationCalculationContract = Object.freeze({
  logicLevel: 'OPERATION',
  structuralComputationSchemaRef: STRUCTURAL_COMPUTATION_SCHEMA_REF,
  structuralEvaluatorRef: 'domain/lcse/structuralComputation.ts#evaluateStructuralComputation',
  metaLogicSchemaRef: META_LOGIC_SCHEMA_REF,
  metaLogicEvaluatorRef: 'domain/lcse/metaLogic.ts#assessMetaLogic',
  operatorCatalogRef: STRUCTURAL_OPERATOR_CATALOG_REF,
  structuralDimensions: Object.freeze(['IDENTITY', 'CORE_ELEMENTS', 'ATTRIBUTES', 'RELATIONS', 'TEMPORAL', 'ENVIRONMENT'] as const),
  metaLogicDimensions: Object.freeze(['IDENTITY', 'RELATION', 'CONSTRAINT', 'EVIDENCE', 'TARGET', 'RESULT_CORRESPONDENCE'] as const),
  supportedOperators: Object.freeze(['IDENTIFY', 'DECOMPOSE', 'COMPOSE', 'RELATE', 'CONSTRAIN', 'PROPAGATE', 'TRANSFORM', 'EVOLVE', 'VERIFY', 'RECOVER'] as const),
  candidateReduction: 'NECESSITY_ALTERNATIVE_REDUNDANCY_GROUP_SUFFICIENCY_MINIMALITY',
  evidenceVerdicts: Object.freeze(['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT']) as readonly ['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'],
  pIdPExecPTaskIndependent: true,
  domainSemanticsRemainAdapterOwned: true,
});

export interface DomainOperationContract {
  readonly schemaVersion: typeof DOMAIN_OPERATION_CONTRACT_SCHEMA_VERSION;
  readonly calculation: DomainOperationCalculationContract;
  readonly descriptorId: string;
  readonly descriptorVersion: string;
  readonly domainId: string;
  readonly operationType: string;
  readonly adapterVersion: string;
  readonly policyVersion: string;
  readonly admission: DomainOperationAdmission;
  readonly productionWriteEnabled: boolean;
  readonly scope: {
    readonly scopeId: string;
    readonly mode: DomainOperationScopeMode;
    readonly precision: DomainOperationPrecision;
    readonly includedStructureTypes: readonly string[];
    readonly excludedStructureTypes: readonly string[];
    readonly unknownBoundaryRefs: readonly string[];
    readonly invalidatedBy: readonly ('TARGET_VERSION' | 'RULE_VERSION' | 'EVIDENCE_VERSION' | 'SCOPE_CHANGE' | 'TIME_ADVANCE' | 'TOPOLOGY_CHANGE')[];
    readonly localResultNeverImpliesGlobalCompleteness: true;
  };
  readonly structures: {
    readonly inputTypes: readonly string[];
    readonly outputTypes: readonly string[];
    readonly identityContracts: readonly DomainOperationIdentityContractRef[];
  };
  readonly obligations: {
    readonly pId: readonly DomainOperationObligation[];
    readonly pExec: readonly DomainOperationObligation[];
    readonly pTask: readonly DomainOperationObligation[];
  };
  readonly authorities: readonly DomainOperationAuthorityBinding[];
  readonly relations: readonly DomainOperationRelationConstraint[];
  readonly command: DomainOperationCommandContract;
  readonly transaction: DomainOperationTransactionContract;
  readonly result: DomainOperationResultContract;
  readonly unknownPolicy: DomainOperationUnknownPolicy;
  readonly evaluator: {
    readonly deterministicRuleRefs: readonly string[];
    readonly rulesetVersion: string;
    readonly schemaVersionRef: string;
    readonly testSetRefs: readonly string[];
  };
  readonly lifecycle: {
    readonly status: 'ACTIVE' | 'RETIRED';
    readonly owner: string;
    readonly reviewedBy: string;
    readonly retiredByDescriptorVersion?: string;
    readonly retirementReason?: string;
  };
}

export interface DomainOperationContractValidation {
  readonly valid: boolean;
  readonly issues: readonly string[];
}

const ID = /^[a-z][a-z0-9._:-]{1,191}$/;
const REF = /^[A-Za-z][A-Za-z0-9._:@+\-]{1,191}$/;
const SEMVER = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
const unique = (rows: readonly string[]) => new Set(rows).size === rows.length;
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

/** Structural validation only. This does not assert that referenced source code is correct. */
function validateDomainOperationContractUnsafe(value: unknown): DomainOperationContractValidation {
  const issues: string[] = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { valid: false, issues: ['DOMAIN_OPERATION_NOT_OBJECT'] };
  const row = value as DomainOperationContract;
  if (row.schemaVersion !== DOMAIN_OPERATION_CONTRACT_SCHEMA_VERSION
    || !isText(row.descriptorId) || !ID.test(row.descriptorId)
    || !isText(row.descriptorVersion) || !SEMVER.test(row.descriptorVersion)
    || !isText(row.domainId) || !ID.test(row.domainId)
    || !isText(row.operationType) || !ID.test(row.operationType)
    || !row.operationType.startsWith(`${row.domainId}.`)
    || !isText(row.adapterVersion) || !SEMVER.test(row.adapterVersion)
    || !isText(row.policyVersion) || !SEMVER.test(row.policyVersion)) issues.push('DOMAIN_OPERATION_HEADER_INVALID');
  const calculation = row.calculation;
  const requiredStructural: readonly DomainOperationStructuralDimension[] = ['IDENTITY', 'CORE_ELEMENTS', 'ATTRIBUTES', 'RELATIONS', 'TEMPORAL', 'ENVIRONMENT'];
  const requiredMeta: readonly DomainOperationMetaLogicDimension[] = ['IDENTITY', 'RELATION', 'CONSTRAINT', 'EVIDENCE', 'TARGET', 'RESULT_CORRESPONDENCE'];
  const requiredOperators: readonly DomainOperationStructuralOperator[] = ['IDENTIFY', 'DECOMPOSE', 'COMPOSE', 'RELATE', 'CONSTRAIN', 'PROPAGATE', 'TRANSFORM', 'EVOLVE', 'VERIFY', 'RECOVER'];
  if (!calculation || !['OPERATION', 'TASK', 'WORLD'].includes(calculation.logicLevel)
    || calculation.structuralComputationSchemaRef !== STRUCTURAL_COMPUTATION_SCHEMA_REF
    || calculation.structuralEvaluatorRef !== 'domain/lcse/structuralComputation.ts#evaluateStructuralComputation'
    || calculation.metaLogicSchemaRef !== META_LOGIC_SCHEMA_REF
    || calculation.metaLogicEvaluatorRef !== 'domain/lcse/metaLogic.ts#assessMetaLogic'
    || calculation.operatorCatalogRef !== STRUCTURAL_OPERATOR_CATALOG_REF
    || !Array.isArray(calculation.structuralDimensions) || requiredStructural.some(d => !calculation.structuralDimensions.includes(d))
    || !Array.isArray(calculation.metaLogicDimensions) || requiredMeta.some(d => !calculation.metaLogicDimensions.includes(d))
    || !Array.isArray(calculation.supportedOperators) || requiredOperators.some(op => !calculation.supportedOperators.includes(op))
    || calculation.candidateReduction !== 'NECESSITY_ALTERNATIVE_REDUNDANCY_GROUP_SUFFICIENCY_MINIMALITY'
    || !Array.isArray(calculation.evidenceVerdicts) || (['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'] as const).some(v => !calculation.evidenceVerdicts.includes(v))
    || calculation.pIdPExecPTaskIndependent !== true || calculation.domainSemanticsRemainAdapterOwned !== true) {
    issues.push('DOMAIN_OPERATION_CALCULATION_PROFILE_INVALID');
  }
  if (!['DRAFT', 'SHADOW_ONLY', 'EXECUTION_ELIGIBLE', 'RETIRED'].includes(row.admission)) issues.push('DOMAIN_OPERATION_ADMISSION_INVALID');
  if (row.admission === 'SHADOW_ONLY' && row.productionWriteEnabled !== false) issues.push('SHADOW_ONLY_CANNOT_ENABLE_PRODUCTION_WRITES');
  if (row.admission !== 'EXECUTION_ELIGIBLE' && row.productionWriteEnabled !== false) issues.push('NON_EXECUTABLE_ADMISSION_CANNOT_ENABLE_PRODUCTION_WRITES');
  if (row.admission === 'EXECUTION_ELIGIBLE' && row.productionWriteEnabled !== true) issues.push('EXECUTION_ELIGIBLE_REQUIRES_EXPLICIT_WRITE_GATE');

  const scope = row.scope;
  if (!scope || !ID.test(scope.scopeId) || !['FINITE_CLOSED', 'LOCAL_OPEN', 'OPEN_DOMAIN'].includes(scope.mode)
    || !['BASIC', 'FUNCTIONAL', 'HIGH_ASSURANCE'].includes(scope.precision)
    || !Array.isArray(scope.includedStructureTypes) || !scope.includedStructureTypes.length
    || scope.includedStructureTypes.some(item => !ID.test(item)) || !unique(scope.includedStructureTypes)
    || !Array.isArray(scope.excludedStructureTypes) || scope.excludedStructureTypes.some(item => !ID.test(item))
    || !unique(scope.excludedStructureTypes) || scope.includedStructureTypes.some(item => scope.excludedStructureTypes.includes(item))
    || !Array.isArray(scope.unknownBoundaryRefs) || scope.unknownBoundaryRefs.some(item => !ID.test(item))
    || !Array.isArray(scope.invalidatedBy) || !scope.invalidatedBy.length
    || scope.localResultNeverImpliesGlobalCompleteness !== true) issues.push('DOMAIN_OPERATION_SCOPE_INVALID');
  if (scope && (scope.mode === 'LOCAL_OPEN' || scope.mode === 'OPEN_DOMAIN') && scope.unknownBoundaryRefs.length === 0) {
    issues.push('OPEN_DOMAIN_OPERATION_REQUIRES_UNKNOWN_BOUNDARY');
  }
  if (scope?.mode === 'FINITE_CLOSED' && scope.unknownBoundaryRefs.length > 0) issues.push('FINITE_OPERATION_CANNOT_CLAIM_UNKNOWN_FRONTIER');

  const structures = row.structures;
  if (!structures || !Array.isArray(structures.inputTypes) || !structures.inputTypes.length
    || structures.inputTypes.some(item => !ID.test(item)) || !unique(structures.inputTypes)
    || !Array.isArray(structures.outputTypes) || structures.outputTypes.some(item => !ID.test(item))
    || !unique(structures.outputTypes) || !Array.isArray(structures.identityContracts)
    || !structures.identityContracts.length) issues.push('DOMAIN_OPERATION_STRUCTURES_INVALID');
  if (structures?.identityContracts) {
    const identityTypes = new Set<string>();
    for (const item of structures.identityContracts) {
      if (!item || !ID.test(item.structureType) || !REF.test(item.identityContractRef)
        || !isText(item.identitySourceRef) || !isText(item.versionSourceRef) || !isText(item.owner)
        || !['IMPLEMENTED', 'PARTIAL', 'NOT_ESTABLISHED'].includes(item.status)) issues.push('DOMAIN_OPERATION_IDENTITY_CONTRACT_INVALID');
      if (item && identityTypes.has(item.structureType)) issues.push(`DOMAIN_OPERATION_IDENTITY_CONTRACT_DUPLICATE:${item.structureType}`);
      if (item) identityTypes.add(item.structureType);
    }
    for (const structureType of structures?.inputTypes || []) {
      if (!identityTypes.has(structureType)) issues.push(`DOMAIN_OPERATION_IDENTITY_CONTRACT_MISSING:${structureType}`);
    }
  }

  const obligations = row.obligations;
  for (const [key, group] of [['P_ID', obligations?.pId], ['P_EXEC', obligations?.pExec], ['P_TASK', obligations?.pTask]] as const) {
    if (!Array.isArray(group) || group.length === 0) issues.push(`DOMAIN_OPERATION_${key}_OBLIGATIONS_MISSING`);
    else {
      const refs = group.map(item => item?.obligationRef);
      if (refs.some(ref => !isText(ref) || !ID.test(ref)) || !unique(refs as string[])
        || group.some(item => item?.required !== true || !isText(item?.sourceRef))) issues.push(`DOMAIN_OPERATION_${key}_OBLIGATIONS_INVALID`);
    }
  }

  if (!Array.isArray(row.authorities) || row.authorities.length === 0) issues.push('DOMAIN_OPERATION_AUTHORITIES_MISSING');
  const authorityRefs = new Set<string>();
  const authorityFacts = new Set<string>();
  for (const binding of row.authorities || []) {
    if (!binding || !ID.test(binding.factRef) || !REF.test(binding.authorityRef) || !isText(binding.sourceRef)
      || !['AUTHORITATIVE_STORE', 'AUTHORITATIVE_SERVICE', 'DETERMINISTIC_DERIVED'].includes(binding.sourceKind)
      || !isText(binding.fieldPath) || !isText(binding.versionSourceRef) || !isText(binding.owner)) issues.push('DOMAIN_OPERATION_AUTHORITY_BINDING_INVALID');
    if (binding?.authorityRef && authorityRefs.has(binding.authorityRef)) issues.push(`DOMAIN_OPERATION_AUTHORITY_REF_DUPLICATE:${binding.authorityRef}`);
    if (binding?.factRef && authorityFacts.has(binding.factRef)) issues.push(`DOMAIN_OPERATION_AUTHORITY_FACT_DUPLICATE:${binding.factRef}`);
    if (binding?.authorityRef) authorityRefs.add(binding.authorityRef);
    if (binding?.factRef) authorityFacts.add(binding.factRef);
  }

  if (!Array.isArray(row.relations)) issues.push('DOMAIN_OPERATION_RELATIONS_INVALID');
  for (const relation of row.relations || []) {
    if (!relation || !ID.test(relation.relationType) || !ID.test(relation.sourceStructureType)
      || !ID.test(relation.targetStructureType) || !authorityRefs.has(relation.authorityRef)
      || !isText(relation.identityPolicyRef) || !isText(relation.cardinalityPolicyRef)
      || !isText(relation.lifecyclePolicyRef)) issues.push('DOMAIN_OPERATION_RELATION_CONSTRAINT_INVALID');
  }

  const command = row.command;
  if (!command || !isText(command.commandType) || !isText(command.commandFactoryRef)
    || !isText(command.executorBoundaryRef) || !isText(command.idempotencyKeyRef)
    || !isText(command.expectedWorldVersionRef) || !Array.isArray(command.expectedEntityVersionRefs)
    || command.expectedEntityVersionRefs.length === 0 || command.expectedEntityVersionRefs.some(ref => !isText(ref))
    || !isText(command.actorIdentityRef) || !Array.isArray(command.targetIdentityRefs) || command.targetIdentityRefs.length === 0
    || command.targetIdentityRefs.some(ref => !isText(ref)) || !isText(command.writeEntryPointRef)
    || command.writesOnlyThroughExistingDomainService !== true) issues.push('DOMAIN_OPERATION_COMMAND_BOUNDARY_INVALID');

  const transaction = row.transaction;
  if (!transaction || !['ATOMIC', 'SAGA', 'COMPENSATION', 'READ_ONLY'].includes(transaction.strategy)
    || !isText(transaction.transactionBoundaryRef) || typeof transaction.transactionIdRequired !== 'boolean'
    || !Array.isArray(transaction.affectedDomains) || !transaction.affectedDomains.includes(row.domainId)
    || !unique(transaction.affectedDomains) || transaction.affectedDomains.some(item => !ID.test(item))
    || !Array.isArray(transaction.affectedEntityRoles) || !transaction.affectedEntityRoles.length
    || transaction.affectedEntityRoles.some(item => !isText(item))
    || !Array.isArray(transaction.emittedEventTypes) || !transaction.emittedEventTypes.length
    || transaction.emittedEventTypes.some(item => !isText(item)) || !isText(transaction.eventJournalRef)) issues.push('DOMAIN_OPERATION_TRANSACTION_CONTRACT_INVALID');
  if (transaction?.strategy !== 'READ_ONLY' && transaction?.transactionIdRequired !== true) issues.push('MUTATING_OPERATION_REQUIRES_TRANSACTION_ID');

  const result = row.result;
  if (!result || !Array.isArray(result.expectedFacts) || result.expectedFacts.length === 0
    || result.expectedFacts.some(item => !ID.test(item)) || !unique(result.expectedFacts)
    || !Array.isArray(result.readbackObservations) || result.completionRequiresAllFacts !== true) {
    issues.push('DOMAIN_OPERATION_RESULT_CONTRACT_INVALID');
  } else {
    const observed = result.readbackObservations.map(item => item?.expectedFactRef);
    if (observed.length !== result.expectedFacts.length || !unique(observed as string[])
      || [...result.expectedFacts].sort().join('|') !== [...observed].sort().join('|')) issues.push('DOMAIN_OPERATION_READBACK_NOT_ONE_TO_ONE');
    for (const item of result.readbackObservations) {
      if (!item || !ID.test(item.expectedFactRef) || !authorityRefs.has(item.authorityRef)
        || !isText(item.sourceRef) || !['AUTHORITATIVE_STORE', 'AUTHORITATIVE_SERVICE'].includes(item.sourceKind)
        || !isText(item.fieldPath) || !isText(item.versionSourceRef) || !isText(item.owner)) issues.push('DOMAIN_OPERATION_READBACK_BINDING_INVALID');
    }
  }

  const unknown = row.unknownPolicy;
  if (!unknown || unknown.missing !== 'UNRESOLVED_BLOCK' || unknown.unknown !== 'UNRESOLVED_BLOCK'
    || unknown.conflict !== 'CONFLICT_BLOCK' || unknown.stale !== 'INVALIDATE_AND_RECOMPUTE'
    || unknown.unavailable !== 'UNRESOLVED_BLOCK' || unknown.unknownIsNotFalse !== true
    || unknown.conflictIsNotTrue !== true) issues.push('DOMAIN_OPERATION_UNKNOWN_POLICY_INVALID');

  const evaluator = row.evaluator;
  if (!evaluator || !Array.isArray(evaluator.deterministicRuleRefs) || evaluator.deterministicRuleRefs.length === 0
    || evaluator.deterministicRuleRefs.some(item => !isText(item)) || !isText(evaluator.rulesetVersion)
    || !isText(evaluator.schemaVersionRef) || !Array.isArray(evaluator.testSetRefs)
    || evaluator.testSetRefs.length === 0 || evaluator.testSetRefs.some(item => !isText(item))) issues.push('DOMAIN_OPERATION_EVALUATOR_BINDING_INVALID');
  if (!row.lifecycle || !['ACTIVE', 'RETIRED'].includes(row.lifecycle.status) || !isText(row.lifecycle.owner)
    || !isText(row.lifecycle.reviewedBy)) issues.push('DOMAIN_OPERATION_LIFECYCLE_INVALID');
  if (row.lifecycle?.status === 'RETIRED' && (!isText(row.lifecycle.retiredByDescriptorVersion)
    || !SEMVER.test(row.lifecycle.retiredByDescriptorVersion) || !isText(row.lifecycle.retirementReason))) issues.push('DOMAIN_OPERATION_RETIREMENT_METADATA_REQUIRED');

  return { valid: issues.length === 0, issues: Object.freeze(issues) };
}

/** Public validator is a total function: malformed or hostile input never throws. */
export function validateDomainOperationContract(value: unknown): DomainOperationContractValidation {
  try {
    return validateDomainOperationContractUnsafe(value);
  } catch {
    return { valid: false, issues: Object.freeze(['DOMAIN_OPERATION_MALFORMED_INPUT']) };
  }
}

export function deepFreezeDomainOperation<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value as Record<string, unknown>)) deepFreezeDomainOperation(child);
    Object.freeze(value);
  }
  return value;
}
