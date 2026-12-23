import { isGameCommandType, type GameCommandType } from './gameCommand';

/**
 * V20.62 GoalContract is a declarative task contract only.
 * It does not represent an EventTask, runtime execution state, a GameCommand,
 * a Permit, or an observed world result. Those boundaries remain separate.
 */
export type GoalVerdict = 'TRUE' | 'FALSE' | 'UNKNOWN' | 'CONFLICT';
export type GoalPrecision = 'basic' | 'functional' | 'high_assurance';
export type GoalContractStatus = 'draft' | 'validated';
export type GoalTargetKind =
  | 'character' | 'faction' | 'organization' | 'item' | 'ability' | 'location'
  | 'job-opening' | 'market' | 'resource-node' | 'quest' | 'world-event' | 'custom';

export interface GoalTargetRef {
  kind: GoalTargetKind;
  id: string;
}

export interface PredicateRef {
  id: string;
  description: string;
}

export interface GoalIntent {
  goalType: string;
  description: string;
  /** Explanatory context; deliberately excluded from coreIntentHash. */
  motivation?: string;
  /** Stable domain identities, never display names. */
  targetRefs: readonly GoalTargetRef[];
  /** Human-readable success semantics used when locking the core intent. */
  successCriteria: readonly string[];
  /** Deterministic, non-cryptographic fingerprint; not evidence or identity proof. */
  coreIntentHash: string;
}

export interface ResourceRequirement {
  predicateRefId: string;
  resourceType: string;
  minimumAmount: number;
  unit: string;
  holderRef: GoalTargetRef;
}

export interface PermissionRequirement {
  predicateRefId: string;
  permission: string;
  actorRef: GoalTargetRef;
  /** Scope is descriptive; this requirement does not grant a Permit. */
  scope: string;
}

export interface GoalConditions {
  /** Every referenced precondition must be proven TRUE before execution. */
  preconditions: readonly PredicateRef[];
  resourceRequirements: readonly ResourceRequirement[];
  permissionRequirements: readonly PermissionRequirement[];
  environmentRequirements: readonly PredicateRef[];
  /** Every forbidden outcome must be proven FALSE before execution. */
  forbiddenOutcomes: readonly PredicateRef[];
}

export type GoalPlanStepKind = 'precondition_check' | 'command' | 'readback' | 'transaction_commit' | 'output';
export type GoalFailurePolicy = 'stop' | 'request_clarification' | 'replan_required' | 'compensate';

export interface GoalPlanStep {
  stepId: string;
  kind: GoalPlanStepKind;
  operationId: string;
  description: string;
  /** Required for command steps and checked against the existing GameCommand registry. */
  commandType?: GameCommandType;
  targetRefs?: readonly GoalTargetRef[];
}

export interface GoalDependencyEdge {
  fromStepId: string;
  toStepId: string;
}

export interface GoalRetryPolicy {
  /** Maximum retry attempts after the initial run; zero disables retries. V20.63 enforces the count, while scheduling remains adapter-owned. */
  maxAttempts: number;
  retryableFailureCodes: readonly string[];
}

export interface ExecutionPlan {
  planId: string;
  steps: readonly GoalPlanStep[];
  dependencyEdges: readonly GoalDependencyEdge[];
  failurePolicy: GoalFailurePolicy;
  retryPolicy: GoalRetryPolicy;
}

export type GoalEvidenceSource = 'domain_event' | 'authoritative_readback' | 'transaction_receipt' | 'validated_output';
export type GoalEvidenceOutcome = 'success' | 'partial_success' | 'failure';

export interface EvidenceRequirement {
  evidenceId: string;
  predicateRefId: string;
  source: GoalEvidenceSource;
  outcome: GoalEvidenceOutcome;
  required: boolean;
}

export interface ResultContract {
  /** Facts which must be observable after the corresponding execution. */
  expectedFacts: readonly PredicateRef[];
  successPredicate: PredicateRef;
  partialSuccessPredicate?: PredicateRef;
  failurePredicate: PredicateRef;
  completionEvidence: readonly EvidenceRequirement[];
}

export interface GoalContract {
  schemaVersion: 1;
  goalId: string;
  goalVersion: number;
  intent: GoalIntent;
  conditions: GoalConditions;
  path: ExecutionPlan;
  result: ResultContract;
  precision: GoalPrecision;
  /** Only describes the contract artifact's validation state, never runtime execution. */
  status: GoalContractStatus;
}

export interface GoalIntentInput {
  goalType: string;
  description: string;
  motivation?: string;
  targetRefs: readonly GoalTargetRef[];
  successCriteria: readonly string[];
}

export interface GoalContractDraftInput {
  goalId: string;
  goalVersion: number;
  intent: GoalIntentInput;
  conditions: GoalConditions;
  path: ExecutionPlan;
  result: ResultContract;
  precision?: GoalPrecision;
}

export interface GoalContractIssue {
  code: string;
  message: string;
  severity: 'error' | 'missing' | 'conflict';
}

export interface GoalContractValidationReport {
  /** This report validates the GoalContract artifact only, not live conditions, authorization, or execution. */
  scope: 'CONTRACT_STRUCTURE_ONLY';
  verdict: GoalVerdict;
  canMarkValidated: boolean;
  issues: readonly GoalContractIssue[];
  warnings: readonly string[];
  topologicalStepOrder: readonly string[];
}

export type GoalConditionEvidenceSource = 'authoritative_snapshot' | 'authoritative_readback' | 'domain_event' | 'resource_ledger' | 'identity_registry' | 'policy_registry' | 'rule_engine';

/**
 * Evidence references and source labels must come from a trusted application adapter.
 * This pure module validates the declared shape/source class but does not resolve or
 * cryptographically authenticate evidenceRef. Never feed untrusted AI assertions here.
 */
export interface GoalConditionEvidence {
  predicateRefId: string;
  verdict: GoalVerdict;
  evidenceRef: string;
  source: GoalConditionEvidenceSource;
}

export interface GoalConditionCheck {
  predicateRefId: string;
  expected: 'TRUE' | 'FALSE';
  observed: GoalVerdict;
  evidenceRefs: readonly string[];
}

export interface GoalConditionEvaluation {
  verdict: GoalVerdict;
  checks: readonly GoalConditionCheck[];
  unresolvedPredicateRefs: readonly string[];
  failedPredicateRefs: readonly string[];
  conflictingPredicateRefs: readonly string[];
}

/** The caller must resolve this reference against an authoritative evidence registry. */
export interface GoalResultObservation {
  predicateRefId: string;
  verdict: GoalVerdict;
  source: GoalEvidenceSource;
  evidenceRef: string;
}

export interface GoalResultVerification {
  verdict: GoalVerdict;
  classification: 'SUCCESS' | 'PARTIAL_SUCCESS' | 'FAILURE' | 'UNRESOLVED' | 'NOT_MET';
  missingEvidenceIds: readonly string[];
  contradictoryPredicateRefs: readonly string[];
  evidenceRefs: readonly string[];
}

export interface GoalRevisionDecision {
  accepted: boolean;
  action: 'SAME_GOAL_NEW_VERSION' | 'NEW_GOAL_REQUIRED' | 'REJECT';
  requiresRevalidation: boolean;
  reasons: readonly string[];
}

const HASH_OFFSET_BASIS_64 = 0xcbf29ce484222325n;
const HASH_PRIME_64 = 0x100000001b3n;
const HASH_MASK_64 = 0xffffffffffffffffn;

function normalizeText(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
}

function compareCodeUnits(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function stableTargetRefs(refs: readonly GoalTargetRef[]): GoalTargetRef[] {
  return refs.map(ref => ({ kind: normalizeText(ref.kind) as GoalTargetKind, id: ref.id.trim() }))
    .sort((left, right) => compareCodeUnits(left.kind, right.kind) || compareCodeUnits(left.id, right.id));
}

function canonicalCoreIntent(intent: GoalIntentInput | GoalIntent): string {
  const criteria = intent.successCriteria.map(normalizeText).sort(compareCodeUnits);
  return JSON.stringify({
    goalType: normalizeText(intent.goalType),
    description: normalizeText(intent.description),
    targetRefs: stableTargetRefs(intent.targetRefs),
    successCriteria: criteria,
  });
}

/**
 * FNV-1a 64 over UTF-16 code units. This is a stable change detector only;
 * it is not a cryptographic digest, signature, proof, or source-authenticity claim.
 */
export function fingerprintGoalCoreIntent(intent: GoalIntentInput | GoalIntent): string {
  const canonical = canonicalCoreIntent(intent);
  let hash = HASH_OFFSET_BASIS_64;
  for (let index = 0; index < canonical.length; index += 1) {
    hash ^= BigInt(canonical.charCodeAt(index));
    hash = (hash * HASH_PRIME_64) & HASH_MASK_64;
  }
  return `fnv1a64-utf16-v1:${hash.toString(16).padStart(16, '0')}`;
}

export function createGoalIntent(input: GoalIntentInput): GoalIntent {
  return {
    goalType: input.goalType.trim(),
    description: input.description.trim(),
    ...(input.motivation !== undefined ? { motivation: input.motivation.trim() } : {}),
    targetRefs: input.targetRefs.map(ref => ({ ...ref })),
    successCriteria: input.successCriteria.map(value => value.trim()),
    coreIntentHash: fingerprintGoalCoreIntent(input),
  };
}

export function createGoalContractDraft(input: GoalContractDraftInput): GoalContract {
  return {
    schemaVersion: 1,
    goalId: input.goalId,
    goalVersion: input.goalVersion,
    intent: createGoalIntent(input.intent),
    conditions: {
      preconditions: input.conditions.preconditions.map(ref => ({ ...ref })),
      resourceRequirements: input.conditions.resourceRequirements.map(row => ({ ...row, holderRef: { ...row.holderRef } })),
      permissionRequirements: input.conditions.permissionRequirements.map(row => ({ ...row, actorRef: { ...row.actorRef } })),
      environmentRequirements: input.conditions.environmentRequirements.map(ref => ({ ...ref })),
      forbiddenOutcomes: input.conditions.forbiddenOutcomes.map(ref => ({ ...ref })),
    },
    path: {
      planId: input.path.planId,
      steps: input.path.steps.map(step => ({ ...step, ...(step.targetRefs ? { targetRefs: step.targetRefs.map(ref => ({ ...ref })) } : {}) })),
      dependencyEdges: input.path.dependencyEdges.map(edge => ({ ...edge })),
      failurePolicy: input.path.failurePolicy,
      retryPolicy: { maxAttempts: input.path.retryPolicy.maxAttempts, retryableFailureCodes: [...input.path.retryPolicy.retryableFailureCodes] },
    },
    result: {
      expectedFacts: input.result.expectedFacts.map(ref => ({ ...ref })),
      successPredicate: { ...input.result.successPredicate },
      ...(input.result.partialSuccessPredicate ? { partialSuccessPredicate: { ...input.result.partialSuccessPredicate } } : {}),
      failurePredicate: { ...input.result.failurePredicate },
      completionEvidence: input.result.completionEvidence.map(row => ({ ...row })),
    },
    precision: input.precision || 'functional',
    status: 'draft',
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isPlainJsonValue(value: unknown, seen: Set<object>, depth = 0): boolean {
  if (depth > 40) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object') return false;
  if (seen.has(value)) return false;
  if (Array.isArray(value)) {
    const ownKeys = Reflect.ownKeys(value);
    if (ownKeys.length !== value.length + 1 || ownKeys.some(key => key !== 'length'
      && (typeof key !== 'string' || !/^(0|[1-9]\d*)$/u.test(key) || Number(key) >= value.length))) return false;
    seen.add(value);
    for (let index = 0; index < value.length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor || !descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')
        || !isPlainJsonValue(descriptor.value, seen, depth + 1)) {
        seen.delete(value);
        return false;
      }
    }
    seen.delete(value);
    return true;
  }
  if (!isRecord(value)) return false;
  const ownKeys = Reflect.ownKeys(value);
  const enumerableKeys = Object.keys(value);
  if (ownKeys.length !== enumerableKeys.length || ownKeys.some(key => typeof key !== 'string')) return false;
  seen.add(value);
  for (const key of enumerableKeys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')
      || !isPlainJsonValue(descriptor.value, seen, depth + 1)) {
      seen.delete(value);
      return false;
    }
  }
  seen.delete(value);
  return true;
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  const allowedSet = new Set(allowed);
  return Object.keys(value).every(key => allowedSet.has(key));
}

function addUnknownFieldIssues(value: Record<string, unknown>, allowed: readonly string[], location: string, issues: GoalContractIssue[]): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) if (!allowedSet.has(key)) {
    addIssue(issues, 'SCHEMA_UNKNOWN_FIELD', `${location} 含当前 schema 未声明字段：${key}`, 'error');
  }
}

function validateTargetRef(value: unknown): value is GoalTargetRef {
  return isRecord(value) && hasOnlyKeys(value, ['kind', 'id']) && nonEmpty(value.kind) && value.kind === value.kind.trim()
    && nonEmpty(value.id) && value.id === value.id.trim()
    && (['character', 'faction', 'organization', 'item', 'ability', 'location', 'job-opening', 'market', 'resource-node', 'quest', 'world-event', 'custom'] as string[]).includes(value.kind);
}

function validatePredicateRef(value: unknown): value is PredicateRef {
  return isRecord(value) && hasOnlyKeys(value, ['id', 'description']) && nonEmpty(value.id) && value.id === value.id.trim() && nonEmpty(value.description);
}

function addIssue(issues: GoalContractIssue[], code: string, message: string, severity: GoalContractIssue['severity']): void {
  issues.push({ code, message, severity });
}

function buildTopologicalOrder(steps: readonly GoalPlanStep[], edges: readonly GoalDependencyEdge[], issues: GoalContractIssue[]): string[] {
  const stepIds = new Set<string>();
  for (const rawStep of steps as readonly unknown[]) {
    if (!isRecord(rawStep) || !nonEmpty(rawStep.stepId)) {
      addIssue(issues, 'PLAN_STEP_ID_MISSING', '执行步骤缺少稳定 stepId。', 'missing');
      continue;
    }
    const stepId = rawStep.stepId;
    if (stepIds.has(stepId)) addIssue(issues, 'PLAN_STEP_ID_DUPLICATE', `执行步骤 ID 重复：${stepId}`, 'error');
    else stepIds.add(stepId);
  }

  const outgoing = new Map<string, string[]>();
  const indegree = new Map<string, number>();
  for (const id of stepIds) { outgoing.set(id, []); indegree.set(id, 0); }
  const edgeKeys = new Set<string>();
  for (const rawEdge of edges as readonly unknown[]) {
    if (!isRecord(rawEdge) || !hasOnlyKeys(rawEdge, ['fromStepId', 'toStepId']) || !nonEmpty(rawEdge.fromStepId) || rawEdge.fromStepId !== rawEdge.fromStepId.trim() || !nonEmpty(rawEdge.toStepId) || rawEdge.toStepId !== rawEdge.toStepId.trim()) {
      addIssue(issues, 'PLAN_DEPENDENCY_INVALID', '依赖边必须包含 fromStepId 与 toStepId。', 'error');
      continue;
    }
    const fromStepId = rawEdge.fromStepId;
    const toStepId = rawEdge.toStepId;
    if (!stepIds.has(fromStepId) || !stepIds.has(toStepId)) {
      addIssue(issues, 'PLAN_DEPENDENCY_DANGLING', `依赖边引用不存在的步骤：${fromStepId} → ${toStepId}`, 'error');
      continue;
    }
    if (fromStepId === toStepId) {
      addIssue(issues, 'PLAN_DEPENDENCY_SELF_CYCLE', `步骤不能依赖自身：${fromStepId}`, 'error');
      continue;
    }
    const key = `${fromStepId}\u0000${toStepId}`;
    if (edgeKeys.has(key)) {
      addIssue(issues, 'PLAN_DEPENDENCY_DUPLICATE', `重复依赖边：${fromStepId} → ${toStepId}`, 'error');
      continue;
    }
    edgeKeys.add(key);
    outgoing.get(fromStepId)!.push(toStepId);
    indegree.set(toStepId, (indegree.get(toStepId) || 0) + 1);
  }

  const ready = [...stepIds].filter(id => indegree.get(id) === 0).sort();
  const ordered: string[] = [];
  while (ready.length) {
    const current = ready.shift()!;
    ordered.push(current);
    for (const next of outgoing.get(current) || []) {
      const remaining = (indegree.get(next) || 0) - 1;
      indegree.set(next, remaining);
      if (remaining === 0) { ready.push(next); ready.sort(); }
    }
  }
  if (ordered.length !== stepIds.size) addIssue(issues, 'PLAN_DEPENDENCY_CYCLE', 'ExecutionPlan 依赖图存在循环，不能形成可执行顺序。', 'error');
  return ordered;
}

/** Structural/semantic contract validation only; it does not inspect live game state. */
export function validateGoalContract(value: unknown): GoalContractValidationReport {
  const issues: GoalContractIssue[] = [];
  const warnings: string[] = [];
  let safePlainData = false;
  try { safePlainData = isPlainJsonValue(value, new Set()) && isRecord(value); } catch { safePlainData = false; }
  if (!safePlainData || !isRecord(value)) {
    return { scope: 'CONTRACT_STRUCTURE_ONLY', verdict: 'FALSE', canMarkValidated: false,
      issues: [{ code: 'CONTRACT_NOT_PLAIN_JSON', message: 'GoalContract 必须是无 getter、无循环引用的普通 JSON 数据对象。', severity: 'error' }],
      warnings: [], topologicalStepOrder: [] };
  }
  const contract = value as unknown as GoalContract;
  addUnknownFieldIssues(value, ['schemaVersion', 'goalId', 'goalVersion', 'intent', 'conditions', 'path', 'result', 'precision', 'status'], 'GoalContract', issues);

  if (contract.schemaVersion !== 1) addIssue(issues, 'SCHEMA_VERSION_UNSUPPORTED', '不支持的 GoalContract schemaVersion。', 'error');
  if (!nonEmpty(contract.goalId)) addIssue(issues, 'GOAL_ID_MISSING', 'GoalContract 缺少 goalId。', 'missing');
  else if (contract.goalId !== contract.goalId.trim()) addIssue(issues, 'GOAL_ID_NOT_CANONICAL', 'goalId 不允许包含前后空格。', 'error');
  if (!Number.isSafeInteger(contract.goalVersion) || contract.goalVersion < 1) addIssue(issues, 'GOAL_VERSION_INVALID', 'goalVersion 必须是正安全整数。', 'error');
  if (!['draft', 'validated'].includes(contract.status)) addIssue(issues, 'GOAL_STATUS_INVALID', 'GoalContract status 仅允许 draft 或 validated；运行状态属于后续事态层。', 'error');
  if (!['basic', 'functional', 'high_assurance'].includes(contract.precision)) addIssue(issues, 'GOAL_PRECISION_INVALID', 'GoalContract precision 无效。', 'error');

  if (!isRecord(contract.intent)) {
    addIssue(issues, 'GOAL_INTENT_MISSING', '缺少 S_intent / GoalIntent。', 'missing');
  } else {
    const intent = contract.intent;
    addUnknownFieldIssues(intent, ['goalType', 'description', 'motivation', 'targetRefs', 'successCriteria', 'coreIntentHash'], 'GoalIntent', issues);
    if (!nonEmpty(intent.goalType)) addIssue(issues, 'GOAL_TYPE_MISSING', 'GoalIntent.goalType 不能为空。', 'missing');
    if (!nonEmpty(intent.description)) addIssue(issues, 'GOAL_DESCRIPTION_MISSING', 'GoalIntent.description 不能为空。', 'missing');
    if (!Array.isArray(intent.targetRefs) || intent.targetRefs.length === 0) addIssue(issues, 'GOAL_TARGET_REFS_MISSING', 'GoalIntent 至少需要一个稳定目标引用，不能以显示名称代替身份。', 'missing');
    else if (intent.targetRefs.some(ref => !validateTargetRef(ref))) addIssue(issues, 'GOAL_TARGET_REF_INVALID', 'GoalIntent.targetRefs 包含无效的类型或空 ID。', 'error');
    if (Array.isArray(intent.targetRefs) && intent.targetRefs.filter(validateTargetRef).length !== new Set(intent.targetRefs.filter(validateTargetRef).map(ref => `${ref.kind}\u0000${ref.id.trim()}`)).size) {
      addIssue(issues, 'GOAL_TARGET_REF_DUPLICATE', 'GoalIntent.targetRefs 存在重复身份引用。', 'error');
    }
    if (!Array.isArray(intent.successCriteria) || intent.successCriteria.length === 0 || intent.successCriteria.some(item => !nonEmpty(item))) {
      addIssue(issues, 'GOAL_SUCCESS_CRITERIA_MISSING', 'GoalIntent.successCriteria 必须包含至少一条明确成功标准。', 'missing');
    }
    else if (new Set(intent.successCriteria.map(normalizeText)).size !== intent.successCriteria.length) {
      addIssue(issues, 'GOAL_SUCCESS_CRITERIA_DUPLICATE', 'GoalIntent.successCriteria 存在规范化后重复的成功标准。', 'error');
    }
    if (!nonEmpty(intent.coreIntentHash)) addIssue(issues, 'CORE_INTENT_HASH_MISSING', '缺少 coreIntentHash；必须由规范化的核心意图生成。', 'missing');
    else if (Array.isArray(intent.targetRefs) && intent.targetRefs.every(validateTargetRef)
      && Array.isArray(intent.successCriteria) && intent.successCriteria.every(nonEmpty)
      && nonEmpty(intent.goalType) && nonEmpty(intent.description)) {
      const expectedHash = fingerprintGoalCoreIntent(intent as unknown as GoalIntent);
      if (intent.coreIntentHash !== expectedHash) addIssue(issues, 'CORE_INTENT_HASH_MISMATCH', 'coreIntentHash 与当前核心意图不一致，需重新锁定目标版本。', 'conflict');
    }
  }

  if (!isRecord(contract.conditions)) {
    addIssue(issues, 'GOAL_CONDITIONS_MISSING', '缺少 S_cond / GoalConditions。', 'missing');
  } else {
    addUnknownFieldIssues(contract.conditions, ['preconditions', 'resourceRequirements', 'permissionRequirements', 'environmentRequirements', 'forbiddenOutcomes'], 'GoalConditions', issues);
    const conditionArrays: Array<[string, unknown]> = [
      ['preconditions', contract.conditions.preconditions], ['resourceRequirements', contract.conditions.resourceRequirements],
      ['permissionRequirements', contract.conditions.permissionRequirements], ['environmentRequirements', contract.conditions.environmentRequirements],
      ['forbiddenOutcomes', contract.conditions.forbiddenOutcomes],
    ];
    for (const [name, rows] of conditionArrays) if (!Array.isArray(rows)) addIssue(issues, `CONDITION_${name.toUpperCase()}_MISSING`, `GoalConditions.${name} 必须是数组（没有要求时使用空数组）。`, 'missing');
    for (const [name, rows] of [['preconditions', contract.conditions.preconditions], ['environmentRequirements', contract.conditions.environmentRequirements], ['forbiddenOutcomes', contract.conditions.forbiddenOutcomes]] as const) {
      if (Array.isArray(rows) && rows.some(row => !validatePredicateRef(row))) addIssue(issues, `CONDITION_${name.toUpperCase()}_INVALID`, `GoalConditions.${name} 含无效 PredicateRef。`, 'error');
    }
    if (Array.isArray(contract.conditions.resourceRequirements)) {
      for (const row of contract.conditions.resourceRequirements) {
        if (!isRecord(row) || !hasOnlyKeys(row, ['predicateRefId', 'resourceType', 'minimumAmount', 'unit', 'holderRef']) || !nonEmpty(row.predicateRefId) || !nonEmpty(row.resourceType) || !nonEmpty(row.unit)
          || !Number.isFinite(row.minimumAmount) || (row.minimumAmount as number) < 0 || !validateTargetRef(row.holderRef)) {
          addIssue(issues, 'RESOURCE_REQUIREMENT_INVALID', 'ResourceRequirement 必须明确资源类型、非负门槛、单位、持有者和 predicateRefId。', 'error');
        }
      }
    }
    if (Array.isArray(contract.conditions.permissionRequirements)) {
      for (const row of contract.conditions.permissionRequirements) {
        if (!isRecord(row) || !hasOnlyKeys(row, ['predicateRefId', 'permission', 'actorRef', 'scope']) || !nonEmpty(row.predicateRefId) || !nonEmpty(row.permission) || !nonEmpty(row.scope) || !validateTargetRef(row.actorRef)) {
          addIssue(issues, 'PERMISSION_REQUIREMENT_INVALID', 'PermissionRequirement 必须明确主体、权限、范围和 predicateRefId；它本身不授予 Permit。', 'error');
        }
      }
    }
    const positiveIds = new Set<string>();
    for (const rows of [contract.conditions.preconditions, contract.conditions.environmentRequirements]) {
      if (Array.isArray(rows)) for (const row of rows) if (validatePredicateRef(row)) positiveIds.add(row.id);
    }
    if (Array.isArray(contract.conditions.forbiddenOutcomes)) {
      for (const row of contract.conditions.forbiddenOutcomes) if (validatePredicateRef(row) && positiveIds.has(row.id)) {
        addIssue(issues, 'CONDITION_POLARITY_CONFLICT', `谓词 ${row.id} 同时被要求成立和禁止出现。`, 'conflict');
      }
    }
  }

  let topologicalStepOrder: string[] = [];
  if (!isRecord(contract.path)) {
    addIssue(issues, 'GOAL_PATH_MISSING', '缺少 S_path / ExecutionPlan。', 'missing');
  } else {
    addUnknownFieldIssues(contract.path, ['planId', 'steps', 'dependencyEdges', 'failurePolicy', 'retryPolicy'], 'ExecutionPlan', issues);
    if (!nonEmpty(contract.path.planId)) addIssue(issues, 'PLAN_ID_MISSING', 'ExecutionPlan.planId 不能为空。', 'missing');
    else if (contract.path.planId !== contract.path.planId.trim()) addIssue(issues, 'PLAN_ID_NOT_CANONICAL', 'planId 不允许包含前后空格。', 'error');
    if (!Array.isArray(contract.path.steps) || contract.path.steps.length === 0) addIssue(issues, 'PLAN_STEPS_MISSING', 'ExecutionPlan.steps 必须包含至少一个方法步骤。', 'missing');
    if (!Array.isArray(contract.path.dependencyEdges)) addIssue(issues, 'PLAN_EDGES_MISSING', 'ExecutionPlan.dependencyEdges 必须是数组（无依赖时使用空数组）。', 'missing');
    if (!['stop', 'request_clarification', 'replan_required', 'compensate'].includes(contract.path.failurePolicy)) addIssue(issues, 'PLAN_FAILURE_POLICY_INVALID', 'ExecutionPlan.failurePolicy 无效。', 'error');
    if (!isRecord(contract.path.retryPolicy) || !hasOnlyKeys(contract.path.retryPolicy, ['maxAttempts', 'retryableFailureCodes']) || !Number.isSafeInteger(contract.path.retryPolicy.maxAttempts)
      || contract.path.retryPolicy.maxAttempts < 0 || contract.path.retryPolicy.maxAttempts > 20
      || !Array.isArray(contract.path.retryPolicy.retryableFailureCodes)
      || contract.path.retryPolicy.retryableFailureCodes.some(code => !nonEmpty(code))) {
      addIssue(issues, 'PLAN_RETRY_POLICY_INVALID', 'retryPolicy 必须明确 0–20 次重试上限（不含首次执行）及错误代码；EventTask 限制重试次数，但不负责自动调度。', 'error');
    }
    if (Array.isArray(contract.path.steps)) {
      for (const step of contract.path.steps) {
        if (!isRecord(step) || !hasOnlyKeys(step, ['stepId', 'kind', 'operationId', 'description', 'commandType', 'targetRefs']) || !nonEmpty(step.stepId) || step.stepId !== step.stepId.trim() || !nonEmpty(step.operationId) || step.operationId !== step.operationId.trim() || !nonEmpty(step.description)
          || !['precondition_check', 'command', 'readback', 'transaction_commit', 'output'].includes(step.kind as string)) {
          addIssue(issues, 'PLAN_STEP_INVALID', 'PlanStep 必须包含 stepId、operationId、description 和已注册步骤类型。', 'error');
          continue;
        }
        if (step.kind === 'command') {
          if (!nonEmpty(step.commandType) || !isGameCommandType(step.commandType)) addIssue(issues, 'PLAN_COMMAND_UNREGISTERED', `步骤 ${step.stepId} 引用了未注册的 GameCommandType。`, 'error');
        } else if (step.commandType !== undefined) {
          addIssue(issues, 'PLAN_NON_COMMAND_HAS_COMMAND_TYPE', `非命令步骤 ${step.stepId} 不能声明 commandType。`, 'error');
        }
        if (step.targetRefs !== undefined && (!Array.isArray(step.targetRefs) || step.targetRefs.some(ref => !validateTargetRef(ref)))) {
          addIssue(issues, 'PLAN_STEP_TARGET_REF_INVALID', `步骤 ${step.stepId} 含无效 targetRefs。`, 'error');
        }
      }
    }
    if (Array.isArray(contract.path.steps) && Array.isArray(contract.path.dependencyEdges)) {
      topologicalStepOrder = buildTopologicalOrder(contract.path.steps as GoalPlanStep[], contract.path.dependencyEdges as GoalDependencyEdge[], issues);
    }
  }

  if (!isRecord(contract.result)) {
    addIssue(issues, 'GOAL_RESULT_MISSING', '缺少 S_result / ResultContract。', 'missing');
  } else {
    addUnknownFieldIssues(contract.result, ['expectedFacts', 'successPredicate', 'partialSuccessPredicate', 'failurePredicate', 'completionEvidence'], 'ResultContract', issues);
    if (!Array.isArray(contract.result.expectedFacts) || contract.result.expectedFacts.length === 0 || contract.result.expectedFacts.some(row => !validatePredicateRef(row))) {
      addIssue(issues, 'RESULT_EXPECTED_FACTS_MISSING', 'ResultContract.expectedFacts 必须包含预期可观测事实。', 'missing');
    }
    if (Array.isArray(contract.result.expectedFacts)) {
      const factIds = contract.result.expectedFacts.filter(validatePredicateRef).map(row => row.id);
      if (factIds.length !== new Set(factIds).size) addIssue(issues, 'RESULT_EXPECTED_FACT_DUPLICATE', 'ResultContract.expectedFacts 存在重复谓词引用。', 'error');
    }
    if (!validatePredicateRef(contract.result.successPredicate)) addIssue(issues, 'RESULT_SUCCESS_PREDICATE_MISSING', 'ResultContract.successPredicate 无效。', 'missing');
    if (contract.result.partialSuccessPredicate !== undefined && !validatePredicateRef(contract.result.partialSuccessPredicate)) addIssue(issues, 'RESULT_PARTIAL_PREDICATE_INVALID', 'ResultContract.partialSuccessPredicate 无效。', 'error');
    if (!validatePredicateRef(contract.result.failurePredicate)) addIssue(issues, 'RESULT_FAILURE_PREDICATE_MISSING', 'ResultContract.failurePredicate 无效。', 'missing');
    if (validatePredicateRef(contract.result.successPredicate) && validatePredicateRef(contract.result.failurePredicate)
      && contract.result.successPredicate.id === contract.result.failurePredicate.id) {
      addIssue(issues, 'RESULT_SUCCESS_FAILURE_CONFLICT', '成功谓词与失败谓词不能指向同一判定。', 'conflict');
    }
    const outcomePredicateIds = [contract.result.successPredicate, contract.result.partialSuccessPredicate, contract.result.failurePredicate]
      .filter(validatePredicateRef).map(row => row.id);
    if (outcomePredicateIds.length !== new Set(outcomePredicateIds).size) addIssue(issues, 'RESULT_OUTCOME_PREDICATE_COLLISION', '成功、部分成功和失败谓词必须具有不同 ID。', 'conflict');
    if (!Array.isArray(contract.result.completionEvidence) || contract.result.completionEvidence.length === 0) {
      addIssue(issues, 'RESULT_EVIDENCE_MISSING', 'ResultContract.completionEvidence 不能为空；不能仅以生成文本表示完成。', 'missing');
    } else {
      const evidenceIds = new Set<string>();
      const factIds = new Set<string>(Array.isArray(contract.result.expectedFacts)
        ? contract.result.expectedFacts.filter(validatePredicateRef).map(row => row.id) : []);
      if (validatePredicateRef(contract.result.successPredicate)) factIds.add(contract.result.successPredicate.id);
      if (validatePredicateRef(contract.result.partialSuccessPredicate)) factIds.add(contract.result.partialSuccessPredicate.id);
      if (validatePredicateRef(contract.result.failurePredicate)) factIds.add(contract.result.failurePredicate.id);
      let requiredEvidenceCount = 0;
      for (const row of contract.result.completionEvidence) {
        if (!isRecord(row) || !hasOnlyKeys(row, ['evidenceId', 'predicateRefId', 'source', 'outcome', 'required']) || !nonEmpty(row.evidenceId) || !nonEmpty(row.predicateRefId)
          || !['domain_event', 'authoritative_readback', 'transaction_receipt', 'validated_output'].includes(row.source as string)
          || !['success', 'partial_success', 'failure'].includes(row.outcome as string)
          || typeof row.required !== 'boolean') {
          addIssue(issues, 'RESULT_EVIDENCE_REQUIREMENT_INVALID', 'EvidenceRequirement 必须明确来源、结果类别、必需性和谓词引用。', 'error');
          continue;
        }
        if (evidenceIds.has(row.evidenceId)) addIssue(issues, 'RESULT_EVIDENCE_ID_DUPLICATE', `重复 evidenceId：${row.evidenceId}`, 'error');
        evidenceIds.add(row.evidenceId);
        if (row.required) requiredEvidenceCount += 1;
        if (!factIds.has(row.predicateRefId)) addIssue(issues, 'RESULT_EVIDENCE_PREDICATE_UNKNOWN', `证据要求引用了 ResultContract 中未声明的谓词：${row.predicateRefId}`, 'error');
        if (row.outcome === 'partial_success' && !contract.result.partialSuccessPredicate) addIssue(issues, 'RESULT_PARTIAL_EVIDENCE_WITHOUT_PREDICATE', '部分成功证据必须有 partialSuccessPredicate。', 'error');
      }
      if (requiredEvidenceCount === 0) addIssue(issues, 'RESULT_REQUIRED_EVIDENCE_MISSING', '至少需要一项 required=true 的完成证据。', 'missing');
      for (const fact of Array.isArray(contract.result.expectedFacts) ? contract.result.expectedFacts.filter(validatePredicateRef) : []) {
        if (!contract.result.completionEvidence.some(row => isRecord(row) && row.required === true && row.outcome === 'success' && row.predicateRefId === fact.id)) {
          addIssue(issues, 'RESULT_EXPECTED_FACT_WITHOUT_EVIDENCE', `预期事实 ${fact.id} 没有必需的成功证据要求。`, 'missing');
        }
      }
      if (validatePredicateRef(contract.result.successPredicate)
        && !contract.result.completionEvidence.some(row => isRecord(row) && row.required === true && row.outcome === 'success' && row.predicateRefId === contract.result.successPredicate.id)) {
        addIssue(issues, 'RESULT_SUCCESS_WITHOUT_EVIDENCE', '整体 successPredicate 必须绑定至少一项必需成功证据。', 'missing');
      }
      if (validatePredicateRef(contract.result.failurePredicate)
        && !contract.result.completionEvidence.some(row => isRecord(row) && row.required === true && row.outcome === 'failure' && row.predicateRefId === contract.result.failurePredicate.id)) {
        addIssue(issues, 'RESULT_FAILURE_WITHOUT_EVIDENCE', '整体 failurePredicate 必须绑定至少一项必需失败证据，不能仅凭失败标签完成分类。', 'missing');
      }
      if (validatePredicateRef(contract.result.partialSuccessPredicate)
        && !contract.result.completionEvidence.some(row => isRecord(row) && row.required === true && row.outcome === 'partial_success' && row.predicateRefId === contract.result.partialSuccessPredicate!.id)) {
        addIssue(issues, 'RESULT_PARTIAL_WITHOUT_EVIDENCE', 'partialSuccessPredicate 必须绑定必需的部分成功证据。', 'missing');
      }
    }
  }

  const conflict = issues.some(issue => issue.severity === 'conflict');
  const error = issues.some(issue => issue.severity === 'error');
  const missing = issues.some(issue => issue.severity === 'missing');
  const verdict: GoalVerdict = conflict ? 'CONFLICT' : error ? 'FALSE' : missing ? 'UNKNOWN' : 'TRUE';
  if (contract.status === 'validated' && verdict !== 'TRUE') warnings.push('合同标记为 validated，但当前结构验证未通过；该标记不应被信任。');
  if (contract.status === 'draft' && verdict === 'TRUE') warnings.push('结构验证通过；如需将契约标记为 validated，仍须由调用方保存验证报告并显式完成状态提升。');
  return { scope: 'CONTRACT_STRUCTURE_ONLY', verdict, canMarkValidated: verdict === 'TRUE', issues, warnings, topologicalStepOrder };
}

function groupEvidence(evidence: readonly GoalConditionEvidence[]): { grouped: Map<string, GoalConditionEvidence[]>; invalidCount: number } {
  const grouped = new Map<string, GoalConditionEvidence[]>();
  let invalidCount = 0;
  for (const raw of evidence as readonly unknown[]) {
    if (!isRecord(raw) || !hasOnlyKeys(raw, ['predicateRefId', 'verdict', 'evidenceRef', 'source']) || !nonEmpty(raw.predicateRefId) || raw.predicateRefId !== raw.predicateRefId.trim() || !nonEmpty(raw.evidenceRef)
      || !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(raw.verdict as string)
      || !['authoritative_snapshot', 'authoritative_readback', 'domain_event', 'resource_ledger', 'identity_registry', 'policy_registry', 'rule_engine'].includes(raw.source as string)) {
      invalidCount += 1;
      continue;
    }
    const row = raw as unknown as GoalConditionEvidence;
    const list = grouped.get(row.predicateRefId) || [];
    list.push(row);
    grouped.set(row.predicateRefId, list);
  }
  return { grouped, invalidCount };
}

function resolveEvidence(rows: readonly GoalConditionEvidence[] | undefined): { verdict: GoalVerdict; refs: string[] } {
  if (!rows || rows.length === 0) return { verdict: 'UNKNOWN', refs: [] };
  const allowedSources: readonly string[] = ['authoritative_snapshot', 'authoritative_readback', 'domain_event', 'resource_ledger', 'identity_registry', 'policy_registry', 'rule_engine'];
  const usable = rows.filter(row => nonEmpty(row.evidenceRef) && allowedSources.includes(row.source)
    && ['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(row.verdict));
  if (!usable.length) return { verdict: 'UNKNOWN', refs: [] };
  const verdicts = new Set(usable.map(row => row.verdict));
  if (verdicts.has('CONFLICT') || (verdicts.has('TRUE') && verdicts.has('FALSE'))) return { verdict: 'CONFLICT', refs: usable.map(row => row.evidenceRef) };
  if (verdicts.has('UNKNOWN') || verdicts.size !== 1) return { verdict: 'UNKNOWN', refs: usable.map(row => row.evidenceRef) };
  return { verdict: usable[0].verdict, refs: usable.map(row => row.evidenceRef) };
}

/** Evaluates live condition evidence without collapsing UNKNOWN/CONFLICT into FALSE. */
export function evaluateGoalConditions(contract: GoalContract, evidence: readonly GoalConditionEvidence[]): GoalConditionEvaluation {
  const validation = validateGoalContract(contract);
  if (validation.verdict !== 'TRUE') return {
    verdict: validation.verdict, checks: [],
    unresolvedPredicateRefs: validation.verdict === 'UNKNOWN' ? ['GOAL_CONTRACT_INCOMPLETE'] : [],
    failedPredicateRefs: validation.verdict === 'FALSE' ? ['GOAL_CONTRACT_INVALID'] : [],
    conflictingPredicateRefs: validation.verdict === 'CONFLICT' ? ['GOAL_CONTRACT_CONFLICT'] : [],
  };
  let safeEvidence = false;
  try { safeEvidence = Array.isArray(evidence) && isPlainJsonValue(evidence, new Set()); } catch { safeEvidence = false; }
  if (!safeEvidence) return {
    verdict: 'UNKNOWN', checks: [], unresolvedPredicateRefs: ['INVALID_OR_UNTRUSTED_EVIDENCE_COLLECTION'],
    failedPredicateRefs: [], conflictingPredicateRefs: [],
  };
  const evidenceGroup = groupEvidence(evidence);
  if (evidenceGroup.invalidCount > 0) return { verdict: 'UNKNOWN', checks: [], unresolvedPredicateRefs: ['INVALID_OR_UNTRUSTED_EVIDENCE_RECORD'], failedPredicateRefs: [], conflictingPredicateRefs: [] };
  const grouped = evidenceGroup.grouped;
  const requirements: Array<{ predicateRefId: string; expected: 'TRUE' | 'FALSE' }> = [];
  for (const row of contract.conditions.preconditions) requirements.push({ predicateRefId: row.id, expected: 'TRUE' });
  for (const row of contract.conditions.environmentRequirements) requirements.push({ predicateRefId: row.id, expected: 'TRUE' });
  for (const row of contract.conditions.resourceRequirements) requirements.push({ predicateRefId: row.predicateRefId, expected: 'TRUE' });
  for (const row of contract.conditions.permissionRequirements) requirements.push({ predicateRefId: row.predicateRefId, expected: 'TRUE' });
  for (const row of contract.conditions.forbiddenOutcomes) requirements.push({ predicateRefId: row.id, expected: 'FALSE' });

  const checks: GoalConditionCheck[] = [];
  const unresolved: string[] = [];
  const failed: string[] = [];
  const conflicting: string[] = [];
  for (const requirement of requirements) {
    const observed = resolveEvidence(grouped.get(requirement.predicateRefId));
    checks.push({ predicateRefId: requirement.predicateRefId, expected: requirement.expected, observed: observed.verdict, evidenceRefs: observed.refs });
    if (observed.verdict === 'CONFLICT') conflicting.push(requirement.predicateRefId);
    else if (observed.verdict === 'UNKNOWN') unresolved.push(requirement.predicateRefId);
    else if (observed.verdict !== requirement.expected) failed.push(requirement.predicateRefId);
  }
  const verdict: GoalVerdict = conflicting.length ? 'CONFLICT' : failed.length ? 'FALSE' : unresolved.length ? 'UNKNOWN' : 'TRUE';
  return { verdict, checks, unresolvedPredicateRefs: unresolved, failedPredicateRefs: failed, conflictingPredicateRefs: conflicting };
}

function groupResultObservations(observations: readonly GoalResultObservation[]): { grouped: Map<string, GoalResultObservation[]>; invalidCount: number } {
  const grouped = new Map<string, GoalResultObservation[]>();
  let invalidCount = 0;
  for (const raw of observations as readonly unknown[]) {
    if (!isRecord(raw) || !hasOnlyKeys(raw, ['predicateRefId', 'verdict', 'source', 'evidenceRef']) || !nonEmpty(raw.predicateRefId) || raw.predicateRefId !== raw.predicateRefId.trim() || !nonEmpty(raw.evidenceRef)
      || !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(raw.verdict as string)
      || !['domain_event', 'authoritative_readback', 'transaction_receipt', 'validated_output'].includes(raw.source as string)) {
      invalidCount += 1;
      continue;
    }
    const row = raw as unknown as GoalResultObservation;
    const list = grouped.get(row.predicateRefId) || [];
    list.push(row);
    grouped.set(row.predicateRefId, list);
  }
  return { grouped, invalidCount };
}

function resolveResultObservations(rows: readonly GoalResultObservation[] | undefined): { verdict: GoalVerdict; refs: string[] } {
  if (!rows || rows.length === 0) return { verdict: 'UNKNOWN', refs: [] };
  const allowedSources: readonly string[] = ['domain_event', 'authoritative_readback', 'transaction_receipt', 'validated_output'];
  const usable = rows.filter(row => nonEmpty(row.evidenceRef) && allowedSources.includes(row.source)
    && ['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(row.verdict));
  if (!usable.length) return { verdict: 'UNKNOWN', refs: [] };
  const verdicts = new Set(usable.map(row => row.verdict));
  if (verdicts.has('CONFLICT') || (verdicts.has('TRUE') && verdicts.has('FALSE'))) return { verdict: 'CONFLICT', refs: usable.map(row => row.evidenceRef) };
  if (verdicts.has('UNKNOWN') || verdicts.size !== 1) return { verdict: 'UNKNOWN', refs: usable.map(row => row.evidenceRef) };
  return { verdict: usable[0].verdict, refs: usable.map(row => row.evidenceRef) };
}

/**
 * Verifies a declared result against explicit evidence requirements. This is a
 * read-only assessment; it never writes a Goal status, Store, Event, or narrative.
 */
export function verifyGoalResult(contract: GoalContract, observations: readonly GoalResultObservation[]): GoalResultVerification {
  const validation = validateGoalContract(contract);
  if (validation.verdict !== 'TRUE') return {
    verdict: validation.verdict, classification: 'UNRESOLVED', missingEvidenceIds: [],
    contradictoryPredicateRefs: validation.verdict === 'CONFLICT' ? ['GOAL_CONTRACT_CONFLICT'] : [], evidenceRefs: [],
  };
  let safeObservations = false;
  try { safeObservations = Array.isArray(observations) && isPlainJsonValue(observations, new Set()); } catch { safeObservations = false; }
  if (!safeObservations) return {
    verdict: 'UNKNOWN', classification: 'UNRESOLVED', missingEvidenceIds: [],
    contradictoryPredicateRefs: ['INVALID_OR_UNTRUSTED_RESULT_EVIDENCE_COLLECTION'], evidenceRefs: [],
  };
  const observationGroup = groupResultObservations(observations);
  if (observationGroup.invalidCount > 0) return { verdict: 'UNKNOWN', classification: 'UNRESOLVED', missingEvidenceIds: [], contradictoryPredicateRefs: ['INVALID_OR_UNTRUSTED_RESULT_EVIDENCE'], evidenceRefs: [] };
  const grouped = observationGroup.grouped;
  const evidenceRefs = new Set<string>();
  const contradictoryPredicateRefs: string[] = [];
  const predicateResult = (predicate: PredicateRef): GoalVerdict => {
    const resolved = resolveResultObservations(grouped.get(predicate.id));
    resolved.refs.forEach(ref => evidenceRefs.add(ref));
    if (resolved.verdict === 'CONFLICT') contradictoryPredicateRefs.push(predicate.id);
    return resolved.verdict;
  };
  const verifyRequiredEvidence = (outcome: GoalEvidenceOutcome): { verdict: GoalVerdict; missing: string[] } => {
    const missing: string[] = [];
    const requirements = contract.result.completionEvidence.filter(row => row.required && row.outcome === outcome);
    for (const requirement of requirements) {
      const matching = (grouped.get(requirement.predicateRefId) || []).filter(row => row.source === requirement.source && nonEmpty(row.evidenceRef));
      if (!matching.length) { missing.push(requirement.evidenceId); continue; }
      const resolved = resolveResultObservations(matching);
      resolved.refs.forEach(ref => evidenceRefs.add(ref));
      if (resolved.verdict === 'CONFLICT') contradictoryPredicateRefs.push(requirement.predicateRefId);
      if (resolved.verdict === 'CONFLICT') return { verdict: 'CONFLICT', missing };
      if (resolved.verdict === 'UNKNOWN') return { verdict: 'UNKNOWN', missing };
      if (resolved.verdict !== 'TRUE') return { verdict: 'FALSE', missing };
    }
    return missing.length ? { verdict: 'UNKNOWN', missing } : { verdict: 'TRUE', missing };
  };

  // Outcome predicates are mutually exclusive. A positive outcome is not
  // sufficient while another outcome remains UNKNOWN or is also TRUE.
  const outcomes: Array<{ outcome: GoalEvidenceOutcome; predicate: PredicateRef; classification: GoalResultVerification['classification'] }> = [
    { outcome: 'failure', predicate: contract.result.failurePredicate, classification: 'FAILURE' },
    { outcome: 'success', predicate: contract.result.successPredicate, classification: 'SUCCESS' },
    ...(contract.result.partialSuccessPredicate
      ? [{ outcome: 'partial_success' as const, predicate: contract.result.partialSuccessPredicate, classification: 'PARTIAL_SUCCESS' as const }]
      : []),
  ];
  const outcomeVerdicts = outcomes.map(row => ({ ...row, verdict: predicateResult(row.predicate) }));
  const conflicted = outcomeVerdicts.filter(row => row.verdict === 'CONFLICT').map(row => row.predicate.id);
  if (conflicted.length > 0) return {
    verdict: 'CONFLICT', classification: 'UNRESOLVED', missingEvidenceIds: [],
    contradictoryPredicateRefs: [...new Set([...contradictoryPredicateRefs, ...conflicted])], evidenceRefs: [...evidenceRefs],
  };
  const positive = outcomeVerdicts.filter(row => row.verdict === 'TRUE');
  if (positive.length > 1) return {
    verdict: 'CONFLICT', classification: 'UNRESOLVED', missingEvidenceIds: [],
    contradictoryPredicateRefs: [...new Set(positive.map(row => row.predicate.id))], evidenceRefs: [...evidenceRefs],
  };
  if (positive.length === 1) {
    const unresolvedOther = outcomeVerdicts.some(row => row !== positive[0] && row.verdict !== 'FALSE');
    if (unresolvedOther) return {
      verdict: 'UNKNOWN', classification: 'UNRESOLVED', missingEvidenceIds: [],
      contradictoryPredicateRefs, evidenceRefs: [...evidenceRefs],
    };
    const proof = verifyRequiredEvidence(positive[0].outcome);
    return {
      verdict: proof.verdict,
      classification: proof.verdict === 'TRUE' ? positive[0].classification : 'UNRESOLVED',
      missingEvidenceIds: proof.missing,
      contradictoryPredicateRefs,
      evidenceRefs: [...evidenceRefs],
    };
  }
  if (outcomeVerdicts.some(row => row.verdict === 'UNKNOWN')) return {
    verdict: 'UNKNOWN', classification: 'UNRESOLVED', missingEvidenceIds: [],
    contradictoryPredicateRefs, evidenceRefs: [...evidenceRefs],
  };
  return { verdict: 'FALSE', classification: 'NOT_MET', missingEvidenceIds: [], contradictoryPredicateRefs, evidenceRefs: [...evidenceRefs] };
}

function canonicalComparable(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) as string;
  if (Array.isArray(value)) return `[${value.map(canonicalComparable).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalComparable(record[key])}`).join(',')}}`;
}

/** Enforces stable goal identity and explicit versioning for intent changes. */
export function validateGoalContractRevision(previous: GoalContract, next: GoalContract): GoalRevisionDecision {
  const previousValidation = validateGoalContract(previous);
  const nextValidation = validateGoalContract(next);
  if (previousValidation.verdict !== 'TRUE' || nextValidation.verdict !== 'TRUE') {
    return { accepted: false, action: 'REJECT', requiresRevalidation: false, reasons: ['前后 GoalContract 必须先通过结构验证。'] };
  }
  // Compare the canonical semantic content, not only the non-cryptographic hash.
  // A hash collision must never preserve goal identity across a changed intent.
  const sameCoreIntent = canonicalCoreIntent(previous.intent) === canonicalCoreIntent(next.intent);
  const previousContent = canonicalComparable({ ...previous, goalVersion: 0, status: 'draft' });
  const nextContent = canonicalComparable({ ...next, goalVersion: 0, status: 'draft' });
  if (previousContent === nextContent) return {
    accepted: false, action: 'REJECT', requiresRevalidation: false,
    reasons: ['契约内容没有实际变化，不允许仅递增版本制造空变更。'],
  };
  if (sameCoreIntent) {
    if (next.goalId !== previous.goalId) return {
      accepted: false, action: 'REJECT', requiresRevalidation: false,
      reasons: ['核心意图未变化时不得通过更换 goalId 绕开目标版本规则。'],
    };
    if (next.goalVersion !== previous.goalVersion + 1) return {
      accepted: false, action: 'REJECT', requiresRevalidation: false,
      reasons: ['同一目标的下一版本必须严格递增 1。'],
    };
  } else {
    if (next.goalId === previous.goalId) return {
      accepted: false, action: 'REJECT', requiresRevalidation: false,
      reasons: ['核心意图已变化；旧 goalId 必须终止，新目标必须使用新 goalId。'],
    };
    if (next.goalVersion !== 1) return {
      accepted: false, action: 'REJECT', requiresRevalidation: false,
      reasons: ['核心意图变化后的新 goalId 必须从 goalVersion 1 开始。'],
    };
  }
  const reasons = sameCoreIntent
    ? ['核心意图保持不变；保留 goalId 并创建新 goalVersion。', '新版本的条件、路径与结果契约仍须重新验证。']
    : ['核心意图发生变化；旧目标应结束，新目标使用独立 goalId。', '新目标的四要件必须从头验证。'];
  const oldSuccess = canonicalComparable({ criteria: previous.intent.successCriteria, predicate: previous.result.successPredicate, partial: previous.result.partialSuccessPredicate ?? null });
  const newSuccess = canonicalComparable({ criteria: next.intent.successCriteria, predicate: next.result.successPredicate, partial: next.result.partialSuccessPredicate ?? null });
  if (oldSuccess !== newSuccess) reasons.push('成功标准发生变化，必须重新审核 S_intent 与 S_result 的一致性。');
  return { accepted: true, action: sameCoreIntent ? 'SAME_GOAL_NEW_VERSION' : 'NEW_GOAL_REQUIRED', requiresRevalidation: true, reasons };
}

