import type { GoalVerdict } from '../goalContract';
import type { CanonicalStructureSnapshot } from '../lcseRuntime';

/**
 * V20.65.10: task-scoped structural computation contract.
 * This is an orchestration/validation boundary, not an open-world theorem solver.
 * Domain adapters provide semantic evaluations; this module checks their scope,
 * dependency and closure claims without inventing domain facts.
 */
export const STRUCTURAL_COMPUTATION_SCHEMA_VERSION = 1 as const;

export type StructuralAnchorKind = 'KNOWN_SEMANTIC' | 'OBSERVED_PHENOMENON';
export type StructuralScopeMode = 'FINITE_CLOSED' | 'LOCAL_OPEN' | 'OPEN_DOMAIN';
export type StructuralLogicLevel = 'TYPE' | 'INSTANCE' | 'RELATION' | 'OPERATION' | 'TASK' | 'WORLD';
export type StructuralDimension = 'IDENTITY' | 'CORE_ELEMENTS' | 'ATTRIBUTES' | 'RELATIONS' | 'TEMPORAL' | 'ENVIRONMENT';
export type StructuralReductionVerdict =
  | 'CLOSED_SCOPE_ESTABLISHED'
  | 'LOCAL_SCOPE_ESTABLISHED'
  | 'NEEDS_MORE_EVIDENCE'
  | 'REJECTED'
  | 'CONFLICTED'
  | 'OUT_OF_SCOPE'
  | 'BUDGET_EXCEEDED'
  | 'INVALID';

export interface StructuralTargetAnchor {
  targetRef: string;
  structureType: string;
  anchorKind: StructuralAnchorKind;
  sourceRef: string;
  semanticBaseRef: string;
  /** A phenomenon is an entry point, not proof of the target's essence. */
  isProofPremise: false;
}

export interface StructuralComputationScope {
  schemaVersion: typeof STRUCTURAL_COMPUTATION_SCHEMA_VERSION;
  computationId: string;
  computationVersion: number;
  logicLevel: StructuralLogicLevel;
  semanticScope: { scopeId: string; version: string; description: string };
  precision: 'BASIC' | 'FUNCTIONAL' | 'HIGH_ASSURANCE';
  mode: StructuralScopeMode;
  targetAnchors: readonly StructuralTargetAnchor[];
  includedStructureRefs: readonly string[];
  excludedStructureRefs: readonly string[];
  unknownBoundaryRefs: readonly string[];
  dimensions: readonly StructuralDimension[];
  temporalBoundary: { from: number; to: number; timeModel: string };
  spatialBoundary: { mode: 'GLOBAL' | 'REGION_SET' | 'LOCAL'; regionRefs: readonly string[] };
  invalidatedBy: readonly ('TARGET_VERSION' | 'RULE_VERSION' | 'EVIDENCE_VERSION' | 'SCOPE_CHANGE' | 'TIME_ADVANCE' | 'TOPOLOGY_CHANGE')[];
  budget: { maxStructures: number; maxRelations: number; maxCandidateEvaluations: number };
  /** Local proofs are never promoted to global completeness. */
  nonPromotionRule: 'LOCAL_RESULT_NEVER_IMPLIES_GLOBAL_COMPLETENESS';
}

export type StructuralOperatorKind = 'IDENTIFY' | 'DECOMPOSE' | 'COMPOSE' | 'RELATE' | 'CONSTRAIN' | 'PROPAGATE' | 'TRANSFORM' | 'EVOLVE' | 'VERIFY' | 'RECOVER';
export type StructuralIdentityPolicy = 'PRESERVE' | 'NEW_INSTANCE' | 'NEW_IDENTITY_VERSION' | 'NOT_APPLICABLE';
export type StructuralReversibility = 'REVERSIBLE' | 'COMPENSATABLE' | 'IRREVERSIBLE' | 'READ_ONLY';

/** Domain-owned operator semantics; the shared kernel validates the contract only. */
export interface StructuralOperationContract {
  operationId: string;
  operator: StructuralOperatorKind;
  operationVersion: string;
  inputStructureTypes: readonly string[];
  outputStructureTypes: readonly string[];
  preconditionRefs: readonly string[];
  postconditionRefs: readonly string[];
  identityPolicy: StructuralIdentityPolicy;
  reversibility: StructuralReversibility;
  sideEffect: 'NONE' | 'READ_ONLY' | 'DOMAIN_WRITE' | 'EXTERNAL_SIDE_EFFECT';
  domainEvaluatorRef: string;
  deterministic: boolean;
  resourceBudget: { maxSteps: number; maxDurationMs: number };
}

export function validateStructuralOperationContract(operation: StructuralOperationContract): string[] {
  const issues: string[] = [];
  if (!operation || !ID.test(operation.operationId) || typeof operation.operationVersion !== 'string' || !operation.operationVersion.trim() || !ID.test(operation.domainEvaluatorRef)) issues.push('OPERATION_HEADER_INVALID');
  if (!['IDENTIFY', 'DECOMPOSE', 'COMPOSE', 'RELATE', 'CONSTRAIN', 'PROPAGATE', 'TRANSFORM', 'EVOLVE', 'VERIFY', 'RECOVER'].includes(operation.operator)) issues.push('OPERATOR_KIND_INVALID');
  if (!Array.isArray(operation.inputStructureTypes) || operation.inputStructureTypes.length === 0 || operation.inputStructureTypes.some(v => !ID.test(v))
    || !Array.isArray(operation.outputStructureTypes) || operation.outputStructureTypes.some(v => !ID.test(v))) issues.push('OPERATION_STRUCTURE_TYPES_INVALID');
  if (!Array.isArray(operation.preconditionRefs) || !Array.isArray(operation.postconditionRefs)
    || [...operation.preconditionRefs, ...operation.postconditionRefs].some(v => !ID.test(v))) issues.push('OPERATION_PREDICATES_INVALID');
  if (!['PRESERVE', 'NEW_INSTANCE', 'NEW_IDENTITY_VERSION', 'NOT_APPLICABLE'].includes(operation.identityPolicy)) issues.push('OPERATION_IDENTITY_POLICY_INVALID');
  if (!['REVERSIBLE', 'COMPENSATABLE', 'IRREVERSIBLE', 'READ_ONLY'].includes(operation.reversibility)) issues.push('OPERATION_REVERSIBILITY_INVALID');
  if (!['NONE', 'READ_ONLY', 'DOMAIN_WRITE', 'EXTERNAL_SIDE_EFFECT'].includes(operation.sideEffect)) issues.push('OPERATION_SIDE_EFFECT_INVALID');
  if (operation.sideEffect === 'READ_ONLY' && operation.reversibility !== 'READ_ONLY') issues.push('READ_ONLY_REVERSIBILITY_MISMATCH');
  if (operation.deterministic !== true) issues.push('NON_DETERMINISTIC_DOMAIN_EVALUATOR_NOT_ADMISSIBLE');
  if (!operation.resourceBudget || !Number.isSafeInteger(operation.resourceBudget.maxSteps) || operation.resourceBudget.maxSteps < 1
    || !Number.isSafeInteger(operation.resourceBudget.maxDurationMs) || operation.resourceBudget.maxDurationMs < 1) issues.push('OPERATION_RESOURCE_BUDGET_INVALID');
  return issues;
}

export interface StructuralRelationInput {
  relationId: string;
  relationType: string;
  fromRef: string;
  toRef: string;
  sourceRef: string;
  verdict: GoalVerdict;
}

export interface StructuralCandidateAssessment {
  candidateId: string;
  description: string;
  dimension: StructuralDimension;
  evidenceRefs: readonly string[];
  applicability: GoalVerdict;
  necessity: 'NECESSARY' | 'NOT_NECESSARY' | 'UNRESOLVED' | 'CONFLICT';
  alternativeCheck: 'NO_VALID_ALTERNATIVE' | 'ALTERNATIVE_EXISTS' | 'UNRESOLVED' | 'CONFLICT';
  redundancy: 'NON_REDUNDANT' | 'REDUNDANT' | 'UNRESOLVED' | 'CONFLICT';
}

export interface StructuralComputationInput {
  scope: StructuralComputationScope;
  snapshot: CanonicalStructureSnapshot;
  relations: readonly StructuralRelationInput[];
  candidates: readonly StructuralCandidateAssessment[];
  candidateSetSufficiency: GoalVerdict;
  minimalityChecked: boolean;
  /** These flags are asserted by the domain adapter after its own checks. */
  targetIdentityChecked: boolean;
  categoryBoundaryChecked: boolean;
  resultCorrespondenceChecked: boolean;
  evidenceClosure: GoalVerdict;
}

export interface StructuralComputationReport {
  computationId: string;
  scopeId: string;
  verdict: StructuralReductionVerdict;
  evidenceVerdict: GoalVerdict;
  stages: readonly string[];
  selectedCandidateIds: readonly string[];
  unresolvedCandidateIds: readonly string[];
  conflictingCandidateIds: readonly string[];
  outOfScopeRefs: readonly string[];
  limitations: readonly string[];
  globalCompleteness: false;
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._:@+\-]{0,255}$/;
const unique = (items: readonly string[]) => new Set(items).size === items.length;

export function validateStructuralComputationScope(scope: StructuralComputationScope): string[] {
  const issues: string[] = [];
  if (!scope || typeof scope !== 'object') return ['SCOPE_NOT_OBJECT'];
  if (scope.schemaVersion !== 1 || !ID.test(scope.computationId) || !Number.isSafeInteger(scope.computationVersion) || scope.computationVersion < 1) issues.push('SCOPE_HEADER_INVALID');
  const semantic = scope.semanticScope as StructuralComputationScope['semanticScope'] | undefined;
  if (!semantic || !ID.test(semantic.scopeId) || typeof semantic.version !== 'string' || !semantic.version.trim()
    || typeof semantic.description !== 'string' || !semantic.description.trim()) issues.push('SEMANTIC_SCOPE_INVALID');
  if (!['TYPE', 'INSTANCE', 'RELATION', 'OPERATION', 'TASK', 'WORLD'].includes(scope.logicLevel)) issues.push('LOGIC_LEVEL_INVALID');
  if (!['FINITE_CLOSED', 'LOCAL_OPEN', 'OPEN_DOMAIN'].includes(scope.mode)) issues.push('SCOPE_MODE_INVALID');
  const anchors = Array.isArray(scope.targetAnchors) ? scope.targetAnchors : [];
  if (!anchors.length || anchors.some(anchor => !anchor || !ID.test(anchor.targetRef) || !ID.test(anchor.structureType)
    || !['KNOWN_SEMANTIC', 'OBSERVED_PHENOMENON'].includes(anchor.anchorKind)
    || !ID.test(anchor.sourceRef) || !ID.test(anchor.semanticBaseRef) || anchor.isProofPremise !== false)) issues.push('TARGET_ANCHOR_INVALID');
  if (new Set(anchors.map(anchor => anchor.targetRef)).size !== anchors.length) issues.push('TARGET_ANCHOR_DUPLICATE');
  const included = Array.isArray(scope.includedStructureRefs) ? scope.includedStructureRefs : [];
  const excluded = Array.isArray(scope.excludedStructureRefs) ? scope.excludedStructureRefs : [];
  const unknown = Array.isArray(scope.unknownBoundaryRefs) ? scope.unknownBoundaryRefs : [];
  const regions = Array.isArray(scope.spatialBoundary?.regionRefs) ? scope.spatialBoundary.regionRefs : [];
  for (const [key, refs] of Object.entries({ included, excluded, unknown, regions })) {
    if (refs.some(ref => !ID.test(ref)) || !unique(refs)) issues.push(`SCOPE_${key.toUpperCase()}_REFS_INVALID`);
  }
  if (included.some(ref => excluded.includes(ref))) issues.push('SCOPE_INCLUDE_EXCLUDE_OVERLAP');
  if (!Array.isArray(scope.dimensions) || scope.dimensions.length === 0 || scope.dimensions.some(d => !['IDENTITY', 'CORE_ELEMENTS', 'ATTRIBUTES', 'RELATIONS', 'TEMPORAL', 'ENVIRONMENT'].includes(d)) || !unique(scope.dimensions)) issues.push('STRUCTURAL_DIMENSIONS_INVALID');
  const temporal = scope.temporalBoundary;
  if (!temporal || !Number.isFinite(temporal.from) || !Number.isFinite(temporal.to)
    || temporal.from > temporal.to || typeof temporal.timeModel !== 'string' || !temporal.timeModel.trim()) issues.push('TEMPORAL_BOUNDARY_INVALID');
  if (!scope.spatialBoundary || !['GLOBAL', 'REGION_SET', 'LOCAL'].includes(scope.spatialBoundary.mode)) issues.push('SPATIAL_BOUNDARY_INVALID');
  if (!scope.budget || !Number.isSafeInteger(scope.budget.maxStructures) || scope.budget.maxStructures < 1
    || !Number.isSafeInteger(scope.budget.maxRelations) || scope.budget.maxRelations < 0
    || !Number.isSafeInteger(scope.budget.maxCandidateEvaluations) || scope.budget.maxCandidateEvaluations < 1) issues.push('COMPUTATION_BUDGET_INVALID');
  if (scope.nonPromotionRule !== 'LOCAL_RESULT_NEVER_IMPLIES_GLOBAL_COMPLETENESS') issues.push('LOCAL_RESULT_PROMOTION_POLICY_INVALID');
  if (scope.mode === 'FINITE_CLOSED' && unknown.length > 0) issues.push('FINITE_SCOPE_CANNOT_DECLARE_UNKNOWN_BOUNDARY');
  if (!Array.isArray(scope.invalidatedBy) || scope.invalidatedBy.length === 0 || scope.invalidatedBy.some(value => !['TARGET_VERSION', 'RULE_VERSION', 'EVIDENCE_VERSION', 'SCOPE_CHANGE', 'TIME_ADVANCE', 'TOPOLOGY_CHANGE'].includes(value))) issues.push('INVALIDATION_POLICY_INVALID');
  if (scope.mode === 'LOCAL_OPEN' && unknown.length === 0) issues.push('LOCAL_OPEN_SCOPE_REQUIRES_UNKNOWN_BOUNDARY');
  if (scope.mode === 'OPEN_DOMAIN' && unknown.length === 0) issues.push('OPEN_DOMAIN_REQUIRES_UNKNOWN_BOUNDARY');
  return issues;
}

/** Ensure a snapshot is a subset of the declared operation scope; never infer that unseen structures do not exist. */
export function validateSnapshotAgainstStructuralScope(snapshot: CanonicalStructureSnapshot, scope: StructuralComputationScope): string[] {
  const issues = validateStructuralComputationScope(scope);
  const included = new Set(Array.isArray(scope.includedStructureRefs) ? scope.includedStructureRefs : []);
  const targets = new Set(Array.isArray(scope.targetAnchors) ? scope.targetAnchors.map(anchor => anchor.targetRef) : []);
  const excluded = new Set(Array.isArray(scope.excludedStructureRefs) ? scope.excludedStructureRefs : []);
  const outOfScope = snapshot.structures.filter(row => excluded.has(row.structureId)
    || (included.size > 0 && !included.has(row.structureId) && !targets.has(row.structureId)));
  if (outOfScope.length) issues.push(`SNAPSHOT_CONTAINS_OUT_OF_SCOPE_STRUCTURES:${outOfScope.map(row => row.structureId).sort().join(',')}`);
  for (const target of targets) if (!snapshot.structures.some(row => row.structureId === target)) issues.push(`TARGET_NOT_IN_SNAPSHOT:${target}`);
  if (snapshot.structures.length > scope.budget.maxStructures) issues.push('STRUCTURE_BUDGET_EXCEEDED');
  if (scope.mode === 'FINITE_CLOSED' && snapshot.completeness !== 'CLOSED_FOR_OPERATION_SCOPE') issues.push('FINITE_SCOPE_REQUIRES_CLOSED_OPERATION_SNAPSHOT');
  if (snapshot.worldTime < scope.temporalBoundary.from || snapshot.worldTime > scope.temporalBoundary.to) issues.push('SNAPSHOT_TIME_OUTSIDE_SCOPE');
  return issues;
}

/**
 * Reduce adapter-supplied structural assessments into a scope-honest result.
 * It does not derive candidate semantics or claim global P(S) completeness.
 */
export function evaluateStructuralComputation(input: StructuralComputationInput): StructuralComputationReport {
  const scope = input.scope;
  const stages = ['TARGET_ANCHOR', 'SEMANTIC_SCOPE', 'CATEGORY_BOUNDARY', 'STRUCTURE_RELATIONS', 'CANDIDATE_REDUCTION', 'RESULT_CORRESPONDENCE'];
  const scopeIssues = validateSnapshotAgainstStructuralScope(input.snapshot, scope);
  const snapshotRefs = new Set(input.snapshot.structures.map(row => row.structureId));
  const outOfScopeRefs = input.relations.filter(row => !snapshotRefs.has(row.fromRef) || !snapshotRefs.has(row.toRef)
    || (!scope.includedStructureRefs.includes(row.fromRef) && !scope.targetAnchors.some(a => a.targetRef === row.fromRef))
    || (!scope.includedStructureRefs.includes(row.toRef) && !scope.targetAnchors.some(a => a.targetRef === row.toRef))).map(row => row.relationId).sort();
  if (input.relations.length > scope.budget.maxRelations || input.candidates.length > scope.budget.maxCandidateEvaluations) {
    return report('BUDGET_EXCEEDED', 'UNKNOWN', [], input.candidates.map(row => row.candidateId), [], outOfScopeRefs, [...scopeIssues, 'COMPUTATION_BUDGET_EXCEEDED'], input);
  }
  if (scopeIssues.includes('STRUCTURE_BUDGET_EXCEEDED')) return report('BUDGET_EXCEEDED', 'UNKNOWN', [], input.candidates.map(row => row.candidateId), [], outOfScopeRefs, scopeIssues, input);
  if (scopeIssues.length || outOfScopeRefs.length) return report('OUT_OF_SCOPE', 'UNKNOWN', [], input.candidates.map(row => row.candidateId), [], outOfScopeRefs, scopeIssues, input);
  if (!input.targetIdentityChecked || !input.categoryBoundaryChecked || !input.resultCorrespondenceChecked) {
    return report('NEEDS_MORE_EVIDENCE', input.evidenceClosure, [], input.candidates.map(row => row.candidateId), [], [], ['REQUIRED_REDUCTION_STAGE_NOT_CONFIRMED'], input);
  }
  if (input.evidenceClosure === 'CONFLICT' || input.relations.some(row => row.verdict === 'CONFLICT') || input.candidates.some(row => row.applicability === 'CONFLICT'
    || row.necessity === 'CONFLICT' || row.alternativeCheck === 'CONFLICT' || row.redundancy === 'CONFLICT') || input.candidateSetSufficiency === 'CONFLICT') {
    return report('CONFLICTED', 'CONFLICT', [], [], input.candidates.filter(isConflicted).map(row => row.candidateId).sort(), [], [], input);
  }
  const unresolved = input.candidates.filter(row => row.applicability === 'UNKNOWN' || row.necessity === 'UNRESOLVED'
    || row.alternativeCheck === 'UNRESOLVED' || row.redundancy === 'UNRESOLVED').map(row => row.candidateId).sort();
  if (unresolved.length || input.relations.some(row => row.verdict === 'UNKNOWN') || input.evidenceClosure === 'UNKNOWN' || input.candidateSetSufficiency === 'UNKNOWN' || !input.minimalityChecked) return report('NEEDS_MORE_EVIDENCE', 'UNKNOWN', [], unresolved, [], [], [], input);
  if (input.evidenceClosure === 'FALSE' || input.candidateSetSufficiency === 'FALSE') return report('REJECTED', 'FALSE', [], [], [], [], ['EVIDENCE_OR_CANDIDATE_SET_DOES_NOT_SATISFY_SCOPE'], input);
  const selected = input.candidates.filter(row => row.applicability === 'TRUE' && row.necessity === 'NECESSARY'
    && row.alternativeCheck === 'NO_VALID_ALTERNATIVE' && row.redundancy === 'NON_REDUNDANT')
    .map(row => row.candidateId).sort();
  if (!selected.length) return report('REJECTED', 'FALSE', [], [], [], [], ['NO_MINIMAL_NON_REDUNDANT_CORE_CANDIDATE_SET'], input);
  if (scope.mode === 'LOCAL_OPEN' || scope.mode === 'OPEN_DOMAIN') {
    return report('LOCAL_SCOPE_ESTABLISHED', 'TRUE', selected, [], [], [], ['RESULT_IS_CONDITIONAL_ON_DECLARED_LOCAL_SCOPE', 'UNOBSERVED_WORLD_REMAINS_OPEN'], input);
  }
  if (input.snapshot.completeness !== 'CLOSED_FOR_OPERATION_SCOPE') return report('NEEDS_MORE_EVIDENCE', 'UNKNOWN', selected, [], [], [], ['CLOSED_SCOPE_EVIDENCE_NOT_ESTABLISHED'], input);
  return report('CLOSED_SCOPE_ESTABLISHED', 'TRUE', selected, [], [], [], ['FINITE_SCOPE_ONLY_NOT_GLOBAL_WORLD_COMPLETENESS'], input);
}

function isConflicted(row: StructuralCandidateAssessment): boolean {
  return row.applicability === 'CONFLICT' || row.necessity === 'CONFLICT' || row.alternativeCheck === 'CONFLICT'
    || row.redundancy === 'CONFLICT';
}
function report(verdict: StructuralReductionVerdict, evidenceVerdict: GoalVerdict, selectedCandidateIds: string[], unresolvedCandidateIds: string[], conflictingCandidateIds: string[], outOfScopeRefs: string[], limitations: string[], input: StructuralComputationInput): StructuralComputationReport {
  const stages = ['TARGET_ANCHOR', 'SEMANTIC_SCOPE'];
  if (input.targetIdentityChecked) stages.push('P_ID_IDENTITY');
  if (input.categoryBoundaryChecked) stages.push('CATEGORY_BOUNDARY');
  if (outOfScopeRefs.length === 0) stages.push('MULTI_STRUCTURE_RELATIONS');
  if (input.candidates.length > 0) stages.push('CANDIDATE_NECESSITY_ALTERNATIVE_REDUNDANCY');
  if (input.candidateSetSufficiency === 'TRUE') stages.push('GROUP_SUFFICIENCY');
  if (input.minimalityChecked) stages.push('MINIMALITY');
  if (input.resultCorrespondenceChecked) stages.push('RESULT_CORRESPONDENCE');
  return { computationId: input.scope.computationId, scopeId: input.scope.semanticScope.scopeId, verdict, evidenceVerdict,
    stages, selectedCandidateIds, unresolvedCandidateIds, conflictingCandidateIds, outOfScopeRefs, limitations, globalCompleteness: false };
}

/** Incremental invalidation is conservative: a changed semantic scope forces a full recomputation. */
export function classifyStructuralRecomputation(input: {
  changedRefs: readonly string[];
  dependencyRefsByCandidate: Readonly<Record<string, readonly string[]>>;
  scopeChanged: boolean;
  ruleVersionChanged: boolean;
  semanticVersionChanged: boolean;
}): { mode: 'FULL' | 'SCOPED' | 'NONE'; affectedCandidateIds: string[]; reason: string } {
  if (input.scopeChanged || input.ruleVersionChanged || input.semanticVersionChanged) return { mode: 'FULL', affectedCandidateIds: Object.keys(input.dependencyRefsByCandidate).sort(), reason: 'SCOPE_OR_SEMANTIC_VERSION_CHANGED' };
  const changed = new Set(input.changedRefs);
  const affectedCandidateIds = Object.entries(input.dependencyRefsByCandidate).filter(([, refs]) => refs.some(ref => changed.has(ref))).map(([id]) => id).sort();
  return affectedCandidateIds.length ? { mode: 'SCOPED', affectedCandidateIds, reason: 'DEPENDENCY_SOURCE_CHANGED' } : { mode: 'NONE', affectedCandidateIds: [], reason: 'NO_DECLARED_DEPENDENCY_CHANGED' };
}
