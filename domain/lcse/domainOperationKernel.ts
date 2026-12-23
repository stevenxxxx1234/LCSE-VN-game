/**
 * V20.65.70 — shared orchestration boundary for game-wide LCSE operation analysis.
 * It composes the already-existing structural computation and meta-logic kernels;
 * it does not duplicate domain evaluators, authorize, execute, or write game state.
 */
import type { GoalVerdict } from '../goalContract';
import {
  validateDomainOperationContract,
  type DomainOperationContract,
} from './domainOperationContract';
import { resolveTrustedDomainOperationContract } from './domainOperationRegistry';
import {
  evaluateStructuralComputation,
  validateStructuralComputationScope,
  type StructuralComputationInput,
  type StructuralOperationContract,
  type StructuralOperatorKind,
} from './structuralComputation';
import { validateStructuralOperatorSet } from './structuralOperatorCatalog';
import {
  assessMetaLogic,
  type MetaLogicAssessment,
  type MetaLogicContext,
  type MetaLogicObligation,
} from './metaLogic';

export interface DomainOperationObligationEvidence {
  readonly obligationRef: string;
  readonly verdict: GoalVerdict;
  readonly evidenceRefs: readonly string[];
}

export interface DomainOperationShadowEvaluationInput {
  readonly operationType: string;
  readonly adapterVersion: string;
  readonly policyVersion: string;
  readonly descriptorVersion?: string;
  readonly structuralInput: StructuralComputationInput;
  readonly operatorContracts: readonly StructuralOperationContract[];
  readonly metaLogicContext: MetaLogicContext;
  readonly metaLogicObligations: readonly MetaLogicObligation[];
  readonly obligationEvidence: readonly DomainOperationObligationEvidence[];
}

export type DomainOperationShadowStatus =
  | 'SHADOW_CANDIDATE_VALIDATED'
  | 'LOCAL_SCOPE_ONLY'
  | 'BLOCKED_UNRESOLVED'
  | 'BLOCKED_CONFLICT'
  | 'BLOCKED_OUT_OF_SCOPE'
  | 'REJECTED'
  | 'INVALID_CONTRACT'
  | 'INVALID_SCOPE'
  | 'INVALID_INPUT'
  | 'OPERATION_NOT_SHADOW_ADMITTED'
  | 'OPERATION_NOT_REGISTERED';

export interface DomainOperationShadowReport {
  readonly status: DomainOperationShadowStatus;
  readonly trustSource: 'TRUSTED_APPLICATION_REGISTRY' | 'UNTRUSTED_PREVIEW_CONTRACT';
  readonly operationType?: string;
  readonly adapterVersion?: string;
  readonly policyVersion?: string;
  readonly descriptorVersion?: string;
  readonly pId: GoalVerdict;
  readonly pExec: GoalVerdict;
  readonly pTask: GoalVerdict;
  readonly structuralVerdict?: string;
  readonly metaLogicVerdict?: GoalVerdict;
  readonly structuralStages: readonly string[];
  readonly operatorKindsValidated: readonly StructuralOperatorKind[];
  readonly unresolvedObligationRefs: readonly string[];
  readonly conflictingObligationRefs: readonly string[];
  readonly failedObligationRefs: readonly string[];
  readonly blockers: readonly string[];
  readonly limitations: readonly string[];
  readonly globalCompleteness: false;
  readonly executionAuthorized: false;
  readonly productionWriteEnabled: false;
}

const VERDICTS: readonly GoalVerdict[] = ['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'];
const META_DIMENSIONS = ['IDENTITY', 'RELATION', 'CONSTRAINT', 'EVIDENCE', 'TARGET', 'RESULT_CORRESPONDENCE'] as const;

function conjunction(verdicts: readonly GoalVerdict[]): GoalVerdict {
  if (verdicts.includes('CONFLICT')) return 'CONFLICT';
  if (verdicts.includes('FALSE')) return 'FALSE';
  if (verdicts.includes('UNKNOWN')) return 'UNKNOWN';
  return 'TRUE';
}

function emptyReport(
  status: DomainOperationShadowStatus,
  trustSource: DomainOperationShadowReport['trustSource'],
  blockers: readonly string[],
  contract?: DomainOperationContract,
): DomainOperationShadowReport {
  return Object.freeze({
    status,
    trustSource,
    ...(contract ? {
      operationType: contract.operationType,
      adapterVersion: contract.adapterVersion,
      policyVersion: contract.policyVersion,
      descriptorVersion: contract.descriptorVersion,
    } : {}),
    pId: 'UNKNOWN', pExec: 'UNKNOWN', pTask: 'UNKNOWN',
    structuralStages: Object.freeze([]),
    operatorKindsValidated: Object.freeze([]),
    unresolvedObligationRefs: Object.freeze([]),
    conflictingObligationRefs: Object.freeze([]),
    failedObligationRefs: Object.freeze([]),
    blockers: Object.freeze([...blockers]),
    limitations: Object.freeze(['SHADOW_ONLY_NO_PERMIT_NO_EXECUTION_NO_WORLD_MUTATION', 'GLOBAL_COMPLETENESS_NOT_ESTABLISHED']),
    globalCompleteness: false,
    executionAuthorized: false,
    productionWriteEnabled: false,
  });
}

function evaluateAgainstContract(
  contract: DomainOperationContract,
  input: DomainOperationShadowEvaluationInput,
  trustSource: DomainOperationShadowReport['trustSource'],
): DomainOperationShadowReport {
  const contractValidation = validateDomainOperationContract(contract);
  if (!contractValidation.valid) return emptyReport('INVALID_CONTRACT', trustSource, contractValidation.issues, contract);
  if (contract.admission !== 'SHADOW_ONLY' || contract.productionWriteEnabled !== false) {
    return emptyReport('OPERATION_NOT_SHADOW_ADMITTED', trustSource, ['SHADOW_EVALUATOR_REQUIRES_SHADOW_ONLY_OPERATION_CONTRACT'], contract);
  }

  const operatorValidation = validateStructuralOperatorSet(input?.operatorContracts, contract.calculation.supportedOperators);
  if (!operatorValidation.valid) return emptyReport('INVALID_INPUT', trustSource, operatorValidation.issues, contract);
  const operatorKindsValidated = Object.freeze(input.operatorContracts.map(row => row.operator));
  const structuralScope = input?.structuralInput?.scope;
  const scopeIssues = validateStructuralComputationScope(structuralScope);
  const blockers: string[] = [...scopeIssues];
  if (structuralScope) {
    if (structuralScope.semanticScope?.scopeId !== contract.scope.scopeId) blockers.push('DOMAIN_OPERATION_SCOPE_ID_MISMATCH');
    if (structuralScope.mode !== contract.scope.mode) blockers.push('DOMAIN_OPERATION_SCOPE_MODE_MISMATCH');
    if (structuralScope.precision !== contract.scope.precision) blockers.push('DOMAIN_OPERATION_SCOPE_PRECISION_MISMATCH');
    if (structuralScope.logicLevel !== contract.calculation.logicLevel) blockers.push('DOMAIN_OPERATION_LOGIC_LEVEL_MISMATCH');
    if (contract.scope.unknownBoundaryRefs.slice().sort().join('|') !== (structuralScope.unknownBoundaryRefs || []).slice().sort().join('|')) blockers.push('DOMAIN_OPERATION_UNKNOWN_BOUNDARY_MISMATCH');
    for (const invalidation of contract.scope.invalidatedBy) {
      if (!structuralScope.invalidatedBy?.includes(invalidation)) blockers.push(`DOMAIN_OPERATION_INVALIDATION_POLICY_MISSING:${invalidation}`);
    }
    const allowedTypes = new Set(contract.scope.includedStructureTypes);
    const excludedTypes = new Set(contract.scope.excludedStructureTypes);
    for (const structure of input.structuralInput.snapshot?.structures || []) {
      if (!allowedTypes.has(structure.structureType)) blockers.push(`DOMAIN_OPERATION_STRUCTURE_TYPE_OUTSIDE_CONTRACT:${structure.structureType}`);
      if (excludedTypes.has(structure.structureType)) blockers.push(`DOMAIN_OPERATION_EXCLUDED_STRUCTURE_TYPE_PRESENT:${structure.structureType}`);
    }
    for (const dimension of contract.calculation.structuralDimensions) {
      if (!structuralScope.dimensions?.includes(dimension)) blockers.push(`DOMAIN_OPERATION_STRUCTURAL_DIMENSION_MISSING:${dimension}`);
    }
  } else blockers.push('STRUCTURAL_SCOPE_MISSING');
  if (blockers.length) return emptyReport('INVALID_SCOPE', trustSource, blockers, contract);

  const meta = input.metaLogicContext;
  const metaObligations = input.metaLogicObligations;
  const obligationEvidence = input.obligationEvidence;
  if (!meta || !Array.isArray(metaObligations) || !Array.isArray(obligationEvidence)) {
    return emptyReport('INVALID_INPUT', trustSource, ['DOMAIN_OPERATION_META_LOGIC_INPUT_MISSING'], contract);
  }
  if (meta.scopeId !== structuralScope.semanticScope.scopeId || meta.scopeVersion !== structuralScope.semanticScope.version
    || meta.logicLevel !== contract.calculation.logicLevel || meta.precision !== contract.scope.precision) {
    return emptyReport('INVALID_SCOPE', trustSource, ['DOMAIN_OPERATION_META_LOGIC_SCOPE_BINDING_MISMATCH'], contract);
  }
  for (const dimension of contract.calculation.metaLogicDimensions) {
    if (!meta.dimensions.includes(dimension as typeof META_DIMENSIONS[number])) {
      return emptyReport('INVALID_INPUT', trustSource, [`DOMAIN_OPERATION_META_LOGIC_DIMENSION_MISSING:${dimension}`], contract);
    }
  }
  for (const dimension of META_DIMENSIONS) {
    if (!contract.calculation.metaLogicDimensions.includes(dimension)) {
      return emptyReport('INVALID_CONTRACT', trustSource, [`DOMAIN_OPERATION_META_LOGIC_PROFILE_INCOMPLETE:${dimension}`], contract);
    }
  }

  const expected = [
    ...contract.obligations.pId,
    ...contract.obligations.pExec,
    ...contract.obligations.pTask,
  ].map(row => row.obligationRef);
  const actual = obligationEvidence.map(row => row?.obligationRef);
  if (actual.some(ref => typeof ref !== 'string') || new Set(actual).size !== actual.length
    || expected.length !== actual.length || expected.some(ref => !actual.includes(ref))) {
    return emptyReport('INVALID_INPUT', trustSource, ['DOMAIN_OPERATION_OBLIGATION_EVIDENCE_NOT_ONE_TO_ONE'], contract);
  }
  const evidenceSet = new Set(meta.evidenceRefs);
  for (const row of obligationEvidence) {
    if (!VERDICTS.includes(row.verdict) || !Array.isArray(row.evidenceRefs)
      || row.evidenceRefs.some((ref: string) => !evidenceSet.has(ref))) {
      return emptyReport('INVALID_INPUT', trustSource, [`DOMAIN_OPERATION_OBLIGATION_EVIDENCE_INVALID:${row.obligationRef}`], contract);
    }
  }
  const byRef = new Map(obligationEvidence.map(row => [row.obligationRef, row]));
  const pId = conjunction(contract.obligations.pId.map(row => byRef.get(row.obligationRef)!.verdict));
  const pExec = conjunction(contract.obligations.pExec.map(row => byRef.get(row.obligationRef)!.verdict));
  const pTask = conjunction(contract.obligations.pTask.map(row => byRef.get(row.obligationRef)!.verdict));
  if (meta.constraintVerdicts.pId !== pId || meta.constraintVerdicts.pExec !== pExec || meta.constraintVerdicts.pTask !== pTask) {
    return emptyReport('INVALID_INPUT', trustSource, ['DOMAIN_OPERATION_P_ID_P_EXEC_P_TASK_VERDICT_BINDING_MISMATCH'], contract);
  }

  const structuralReport = evaluateStructuralComputation(input.structuralInput);
  const metaAssessment: MetaLogicAssessment = assessMetaLogic(meta, metaObligations);
  const unresolvedObligationRefs = obligationEvidence.filter(row => row.verdict === 'UNKNOWN').map(row => row.obligationRef).sort();
  const conflictingObligationRefs = obligationEvidence.filter(row => row.verdict === 'CONFLICT').map(row => row.obligationRef).sort();
  const failedObligationRefs = obligationEvidence.filter(row => row.verdict === 'FALSE').map(row => row.obligationRef).sort();
  const common = {
    trustSource,
    operationType: contract.operationType,
    adapterVersion: contract.adapterVersion,
    policyVersion: contract.policyVersion,
    descriptorVersion: contract.descriptorVersion,
    pId, pExec, pTask,
    structuralVerdict: structuralReport.verdict,
    metaLogicVerdict: metaAssessment.verdict,
    structuralStages: Object.freeze([...structuralReport.stages]),
    operatorKindsValidated,
    unresolvedObligationRefs: Object.freeze(unresolvedObligationRefs),
    conflictingObligationRefs: Object.freeze(conflictingObligationRefs),
    failedObligationRefs: Object.freeze(failedObligationRefs),
    limitations: Object.freeze([...structuralReport.limitations, 'DOMAIN_SEMANTICS_AND_CANDIDATE_ASSESSMENTS_REMAIN_ADAPTER_OWNED', 'NO_EXECUTION_OR_PRODUCTION_AUTHORITY_GRANTED']),
    globalCompleteness: false as const,
    executionAuthorized: false as const,
    productionWriteEnabled: false as const,
  };
  if (metaAssessment.issues.length) return Object.freeze({ ...common, status: 'INVALID_INPUT', blockers: Object.freeze([...metaAssessment.issues]) });
  if (structuralReport.verdict === 'CONFLICTED' || metaAssessment.verdict === 'CONFLICT'
    || pId === 'CONFLICT' || pExec === 'CONFLICT' || pTask === 'CONFLICT') {
    return Object.freeze({ ...common, status: 'BLOCKED_CONFLICT', blockers: Object.freeze(['STRUCTURAL_OR_META_LOGIC_CONFLICT_PRESENT']) });
  }
  if (structuralReport.verdict === 'REJECTED' || metaAssessment.verdict === 'FALSE' || pId === 'FALSE' || pExec === 'FALSE' || pTask === 'FALSE') {
    return Object.freeze({ ...common, status: 'REJECTED', blockers: Object.freeze(['STRUCTURAL_OR_META_LOGIC_REQUIREMENT_FAILED']) });
  }
  if (structuralReport.verdict === 'OUT_OF_SCOPE' || structuralReport.verdict === 'BUDGET_EXCEEDED') {
    return Object.freeze({ ...common, status: 'BLOCKED_OUT_OF_SCOPE', blockers: Object.freeze([...structuralReport.limitations, `STRUCTURAL_${structuralReport.verdict}`]) });
  }
  if (structuralReport.verdict === 'NEEDS_MORE_EVIDENCE' || metaAssessment.verdict === 'UNKNOWN'
    || pId === 'UNKNOWN' || pExec === 'UNKNOWN' || pTask === 'UNKNOWN') {
    return Object.freeze({ ...common, status: 'BLOCKED_UNRESOLVED', blockers: Object.freeze(['STRUCTURAL_OR_META_LOGIC_EVIDENCE_INCOMPLETE']) });
  }
  if (structuralReport.verdict === 'LOCAL_SCOPE_ESTABLISHED') {
    return Object.freeze({ ...common, status: 'LOCAL_SCOPE_ONLY', blockers: Object.freeze(['LOCAL_RESULT_NEVER_IMPLIES_GLOBAL_COMPLETENESS']) });
  }
  if (structuralReport.verdict !== 'CLOSED_SCOPE_ESTABLISHED' || metaAssessment.verdict !== 'TRUE'
    || pId !== 'TRUE' || pExec !== 'TRUE' || pTask !== 'TRUE') {
    return Object.freeze({ ...common, status: 'BLOCKED_UNRESOLVED', blockers: Object.freeze(['DOMAIN_OPERATION_SHADOW_PROOF_CHAIN_INCOMPLETE']) });
  }
  return Object.freeze({ ...common, status: 'SHADOW_CANDIDATE_VALIDATED', blockers: Object.freeze([]) });
}

/** Trusted entrypoint: callers provide run versions and frozen evidence, never policy or proof bindings. */
export function evaluateTrustedDomainOperationShadow(input: DomainOperationShadowEvaluationInput): DomainOperationShadowReport {
  try {
    const resolution = resolveTrustedDomainOperationContract(input.operationType, input.adapterVersion, input.policyVersion, input.descriptorVersion);
    if (resolution.status !== 'FOUND' || !resolution.contract) {
      return emptyReport('OPERATION_NOT_REGISTERED', 'TRUSTED_APPLICATION_REGISTRY', resolution.blockers);
    }
    return evaluateAgainstContract(resolution.contract, input, 'TRUSTED_APPLICATION_REGISTRY');
  } catch {
    return emptyReport('INVALID_INPUT', 'TRUSTED_APPLICATION_REGISTRY', ['DOMAIN_OPERATION_KERNEL_REJECTED_MALFORMED_INPUT']);
  }
}

/** Preview/test hook for validating future descriptors without registering or authorizing them. */
export function previewDomainOperationShadow(contract: DomainOperationContract, input: DomainOperationShadowEvaluationInput): DomainOperationShadowReport {
  try {
    return evaluateAgainstContract(contract, input, 'UNTRUSTED_PREVIEW_CONTRACT');
  } catch {
    return emptyReport('INVALID_INPUT', 'UNTRUSTED_PREVIEW_CONTRACT', ['DOMAIN_OPERATION_KERNEL_REJECTED_MALFORMED_INPUT'], contract);
  }
}
