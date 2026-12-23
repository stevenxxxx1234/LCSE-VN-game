/**
 * V20.65.70 — shared operator contract catalog for LCSE structure computation.
 * These entries define cross-domain operator boundaries only. They do not supply
 * profession/combat/economy/etc. semantics; those remain domain-owned evaluators.
 */
import {
  validateStructuralOperationContract,
  type StructuralIdentityPolicy,
  type StructuralOperationContract,
  type StructuralOperatorKind,
} from './structuralComputation';

export const STRUCTURAL_OPERATOR_CATALOG_VERSION = '1.0.0' as const;
export const STRUCTURAL_OPERATOR_CATALOG_REF = 'domain/lcse/structuralOperatorCatalog.ts#STRUCTURAL_OPERATOR_CATALOG_VERSION/1.0.0' as const;

export interface StructuralOperatorDefinition {
  readonly operator: StructuralOperatorKind;
  readonly intent: string;
  readonly minimumInputTypes: number;
  readonly minimumOutputTypes: number;
  readonly allowedIdentityPolicies: readonly StructuralIdentityPolicy[];
  readonly allowedSideEffects: readonly StructuralOperationContract['sideEffect'][];
  readonly requiresPreconditions: boolean;
  readonly requiresPostconditions: boolean;
  readonly requiresDeterministicEvaluator: true;
}

const CATALOG_ROWS: StructuralOperatorDefinition[] = [
  { operator: 'IDENTIFY', intent: 'resolve stable identity under an explicit identity contract', minimumInputTypes: 1, minimumOutputTypes: 0, allowedIdentityPolicies: ['PRESERVE', 'NEW_IDENTITY_VERSION'], allowedSideEffects: ['NONE', 'READ_ONLY'], requiresPreconditions: false, requiresPostconditions: true, requiresDeterministicEvaluator: true },
  { operator: 'DECOMPOSE', intent: 'derive typed component structures without silently changing source identity', minimumInputTypes: 1, minimumOutputTypes: 2, allowedIdentityPolicies: ['NOT_APPLICABLE', 'PRESERVE'], allowedSideEffects: ['NONE', 'READ_ONLY'], requiresPreconditions: false, requiresPostconditions: true, requiresDeterministicEvaluator: true },
  { operator: 'COMPOSE', intent: 'compose multiple typed structures into an explicitly identified result', minimumInputTypes: 2, minimumOutputTypes: 1, allowedIdentityPolicies: ['NEW_INSTANCE', 'NEW_IDENTITY_VERSION'], allowedSideEffects: ['NONE', 'READ_ONLY'], requiresPreconditions: true, requiresPostconditions: true, requiresDeterministicEvaluator: true },
  { operator: 'RELATE', intent: 'evaluate or propose a typed relation with endpoint identity and lifecycle constraints', minimumInputTypes: 2, minimumOutputTypes: 0, allowedIdentityPolicies: ['NOT_APPLICABLE', 'PRESERVE'], allowedSideEffects: ['NONE', 'READ_ONLY'], requiresPreconditions: false, requiresPostconditions: true, requiresDeterministicEvaluator: true },
  { operator: 'CONSTRAIN', intent: 'evaluate P_id, P_exec, P_task and typed rule constraints without conflating their verdicts', minimumInputTypes: 1, minimumOutputTypes: 0, allowedIdentityPolicies: ['NOT_APPLICABLE', 'PRESERVE'], allowedSideEffects: ['NONE', 'READ_ONLY'], requiresPreconditions: false, requiresPostconditions: true, requiresDeterministicEvaluator: true },
  { operator: 'PROPAGATE', intent: 'propagate only declared, typed dependencies and preserve unknown/conflict states', minimumInputTypes: 1, minimumOutputTypes: 0, allowedIdentityPolicies: ['NOT_APPLICABLE', 'PRESERVE'], allowedSideEffects: ['NONE', 'READ_ONLY'], requiresPreconditions: true, requiresPostconditions: true, requiresDeterministicEvaluator: true },
  { operator: 'TRANSFORM', intent: 'describe a candidate structural transformation with explicit input, preconditions, identity and postconditions', minimumInputTypes: 1, minimumOutputTypes: 1, allowedIdentityPolicies: ['PRESERVE', 'NEW_INSTANCE', 'NEW_IDENTITY_VERSION'], allowedSideEffects: ['DOMAIN_WRITE'], requiresPreconditions: true, requiresPostconditions: true, requiresDeterministicEvaluator: true },
  { operator: 'EVOLVE', intent: 'describe a versioned temporal/state evolution with explicit invalidation and postconditions', minimumInputTypes: 1, minimumOutputTypes: 1, allowedIdentityPolicies: ['PRESERVE', 'NEW_IDENTITY_VERSION'], allowedSideEffects: ['DOMAIN_WRITE'], requiresPreconditions: true, requiresPostconditions: true, requiresDeterministicEvaluator: true },
  { operator: 'VERIFY', intent: 'verify candidate/effect correspondence from independent evidence without writing', minimumInputTypes: 1, minimumOutputTypes: 0, allowedIdentityPolicies: ['NOT_APPLICABLE', 'PRESERVE'], allowedSideEffects: ['NONE', 'READ_ONLY'], requiresPreconditions: false, requiresPostconditions: true, requiresDeterministicEvaluator: true },
  { operator: 'RECOVER', intent: 'describe bounded rollback/compensation/recovery with explicit cause and recovery postconditions', minimumInputTypes: 1, minimumOutputTypes: 1, allowedIdentityPolicies: ['PRESERVE', 'NEW_IDENTITY_VERSION'], allowedSideEffects: ['DOMAIN_WRITE'], requiresPreconditions: true, requiresPostconditions: true, requiresDeterministicEvaluator: true },
];

export const LCSE_STRUCTURAL_OPERATOR_CATALOG: readonly StructuralOperatorDefinition[] = Object.freeze(CATALOG_ROWS.map(row => Object.freeze({ ...row, allowedIdentityPolicies: Object.freeze([...row.allowedIdentityPolicies]), allowedSideEffects: Object.freeze([...row.allowedSideEffects]) })));

const BY_OPERATOR = new Map(LCSE_STRUCTURAL_OPERATOR_CATALOG.map(row => [row.operator, row]));

export interface StructuralOperatorValidation {
  readonly valid: boolean;
  readonly issues: readonly string[];
}

export function validateStructuralOperatorContract(value: unknown): StructuralOperatorValidation {
  try {
    const operation = value as StructuralOperationContract;
    const baseIssues = validateStructuralOperationContract(operation);
    if (!operation || typeof operation !== 'object') return { valid: false, issues: Object.freeze(['STRUCTURAL_OPERATOR_NOT_OBJECT']) };
    const definition = BY_OPERATOR.get(operation.operator);
    const issues = [...baseIssues];
    if (!definition) issues.push('STRUCTURAL_OPERATOR_NOT_REGISTERED');
    else {
      if (operation.inputStructureTypes.length < definition.minimumInputTypes) issues.push('STRUCTURAL_OPERATOR_INPUT_TYPE_CARDINALITY_INVALID');
      if (operation.outputStructureTypes.length < definition.minimumOutputTypes) issues.push('STRUCTURAL_OPERATOR_OUTPUT_TYPE_CARDINALITY_INVALID');
      if (!definition.allowedIdentityPolicies.includes(operation.identityPolicy)) issues.push('STRUCTURAL_OPERATOR_IDENTITY_POLICY_INVALID');
      if (!definition.allowedSideEffects.includes(operation.sideEffect)) issues.push('STRUCTURAL_OPERATOR_SIDE_EFFECT_INVALID');
      if (definition.requiresPreconditions && operation.preconditionRefs.length === 0) issues.push('STRUCTURAL_OPERATOR_PRECONDITION_REQUIRED');
      if (definition.requiresPostconditions && operation.postconditionRefs.length === 0) issues.push('STRUCTURAL_OPERATOR_POSTCONDITION_REQUIRED');
      if (definition.requiresDeterministicEvaluator && operation.deterministic !== true) issues.push('STRUCTURAL_OPERATOR_DETERMINISM_REQUIRED');
    }
    return { valid: issues.length === 0, issues: Object.freeze(issues) };
  } catch {
    return { valid: false, issues: Object.freeze(['STRUCTURAL_OPERATOR_MALFORMED_INPUT']) };
  }
}

export function validateStructuralOperatorSet(values: unknown, supportedOperators?: readonly StructuralOperatorKind[]): StructuralOperatorValidation {
  try {
    if (!Array.isArray(values) || values.length === 0) return { valid: false, issues: Object.freeze(['STRUCTURAL_OPERATOR_SET_EMPTY_OR_INVALID']) };
    const issues: string[] = [];
    const ids = new Set<string>();
    for (const value of values) {
      const result = validateStructuralOperatorContract(value);
      issues.push(...result.issues);
      const operation = value as StructuralOperationContract;
      if (operation && typeof operation.operationId === 'string') {
        if (ids.has(operation.operationId)) issues.push(`STRUCTURAL_OPERATOR_OPERATION_ID_DUPLICATE:${operation.operationId}`);
        ids.add(operation.operationId);
      }
      if (supportedOperators && operation && !supportedOperators.includes(operation.operator)) {
        issues.push(`STRUCTURAL_OPERATOR_NOT_ALLOWED_BY_CALCULATION_PROFILE:${operation.operator}`);
      }
    }
    return { valid: issues.length === 0, issues: Object.freeze(issues) };
  } catch {
    return { valid: false, issues: Object.freeze(['STRUCTURAL_OPERATOR_SET_MALFORMED_INPUT']) };
  }
}

export function getStructuralOperatorDefinition(operator: StructuralOperatorKind): StructuralOperatorDefinition | undefined {
  return BY_OPERATOR.get(operator);
}
