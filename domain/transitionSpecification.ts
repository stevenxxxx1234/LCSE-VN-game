import { isGameCommandType, type GameCommandType } from './gameCommand';
import { validateEventTask, type EventTask } from './eventTask';
import { validateGoalContract, type GoalContract, type GoalTargetRef, type GoalVerdict } from './goalContract';

/**
 * V20.64 TransitionSpecification is a declarative contract for one domain
 * structure transformation. It is not an executor, SIR, Permit, transaction,
 * journal record, or proof that the declared effects occurred.
 */
export type TransitionPrecision = 'basic' | 'functional' | 'high_assurance';
export type TransitionImplementationStatus =
  | 'IMPLEMENTED'
  | 'IMPLEMENTED_IN_SERVICE'
  | 'PARTIALLY_IMPLEMENTED'
  | 'NOT_ESTABLISHED';
export type TransitionPredicateGroup = 'PRECONDITION' | 'P_ID' | 'P_EXEC' | 'P_TASK' | 'FORBIDDEN_OUTCOME' | 'POSTCONDITION';
export type TransitionOperationNodeKind = 'preflight' | 'command' | 'transaction_commit' | 'readback' | 'output';
export type TransitionSideEffect = 'NONE' | 'READ_ONLY' | 'ORCHESTRATION' | 'WORLD_WRITE' | 'CHARACTER_WRITE' | 'TRANSACTION_COMMIT';
export type TransitionReadbackStage = 'PRE_COMMIT' | 'POST_COMMIT';
export type TransitionReadbackStrength = 'STAGE_LOCAL' | 'AUTHORITATIVE_FINAL' | 'CORRELATION_ONLY';

export interface TransitionPredicate {
  predicateId: string;
  /** Optional direct link to a GoalContract condition/result predicate. */
  sourcePredicateRefId?: string;
  group: TransitionPredicateGroup;
  description: string;
  expectedVerdict: 'TRUE' | 'FALSE';
  evaluatorRef: string;
  implementationStatus: TransitionImplementationStatus;
}

export interface TransitionStructureIdentityRef {
  structureType: string;
  targetRef: GoalTargetRef;
  role: 'INPUT' | 'INPUT_OUTPUT';
  identityPolicy: 'PRESERVE';
  versionAnchor: 'CHARACTER_ENTITY_VERSION' | 'GLOBAL_WORLD_VERSION' | 'NOT_VERSIONED';
  versionStatus: TransitionImplementationStatus;
}

export interface TransitionOutputStructure {
  structureType: string;
  identitySource: string;
  storagePath: string;
  lifecycle: 'CREATE' | 'UPDATE' | 'RELATION_PROJECTION';
  implementationStatus: TransitionImplementationStatus;
}

export interface TransitionResourceRequirement {
  predicateRefId: string;
  resourceType: string;
  unit: string;
  /** CHECK_ONLY does not reserve or deduct the resource. */
  mode: 'AFFORDABILITY_CHECK' | 'RESERVE' | 'CONSUME';
  amountSource: string;
  declaredMinimumAmount: number;
  holderRef: GoalTargetRef;
  implementationStatus: TransitionImplementationStatus;
}

export interface TransitionResourceCost {
  resourceType: string;
  unit: string;
  amountSource: string;
  effect: 'RESERVE' | 'DEDUCT' | 'CONSUME';
  implementationStatus: TransitionImplementationStatus;
}

export interface TransitionPermissionRequirement {
  permission: string;
  actorRef: GoalTargetRef;
  scope: string;
  implementationStatus: TransitionImplementationStatus;
}

export interface TransitionOperationNode {
  nodeId: string;
  goalStepId: string;
  kind: TransitionOperationNodeKind;
  operationRef: string;
  sideEffect: TransitionSideEffect;
  implementationStatus: TransitionImplementationStatus;
  /** A primary command must match GoalContract.path.steps[].commandType. */
  commandRole?: 'PRIMARY' | 'NESTED';
  commandType?: GameCommandType;
  /** Predicate IDs observed by this readback node. Required for readback nodes. */
  predicateRefs?: readonly string[];
  readbackStage?: TransitionReadbackStage;
}

export interface TransitionDependencyEdge {
  fromNodeId: string;
  toNodeId: string;
}

export interface TransitionExpectedEvent {
  nodeId: string;
  commandType: GameCommandType;
  recordKind: 'DOMAIN_EVENT_JOURNAL_COMMAND_RECORD';
  semantics: 'COMMAND_EXECUTION_FACT_ONLY';
  transactionScoped: boolean;
  implementationStatus: TransitionImplementationStatus;
}

export interface TransitionReadbackRequirement {
  readbackId: string;
  predicateRefId: string;
  source: 'AUTHORITATIVE_STORE' | 'DOMAIN_EVENT_JOURNAL' | 'TRANSACTION_RECEIPT';
  stage: TransitionReadbackStage;
  strength: TransitionReadbackStrength;
  implementationStatus: TransitionImplementationStatus;
  /** Explains what the source actually proves; it is not itself evidence. */
  scope: string;
}

export interface TransitionInputParameter {
  name: string;
  valueType: 'string' | 'integer' | 'number' | 'boolean' | 'object';
  required: boolean;
  source: string;
  validationRef?: string;
}

export interface TransitionEvaluatorFunctionRef {
  functionRef: string;
  implementationStatus: TransitionImplementationStatus;
  deterministic: true;
}

export interface TransitionDeterministicEvaluator {
  kind: 'PROGRAM_FUNCTIONS';
  /** Existing deterministic rule functions; never an LLM prompt or model name. */
  ruleFunctions: readonly TransitionEvaluatorFunctionRef[];
  /** The current composition point; it is a service, not a pure standalone evaluator. */
  compositeServiceRef: string;
  compositeStatus: 'COMPOSED_IN_SERVICE' | 'PURE_EVALUATOR_REGISTERED' | 'NOT_ESTABLISHED';
}

export interface TransitionSnapshotBinding {
  worldVersionSource: string;
  worldVersionCapture: 'AFTER_BEFORE_EXECUTE' | 'BEFORE_EXECUTION' | 'NOT_ESTABLISHED';
  entityVersionRefs: readonly {
    targetRef: GoalTargetRef;
    versionSource: string;
    implementationStatus: TransitionImplementationStatus;
  }[];
  limitations: readonly string[];
}

export interface TransitionIdempotencyPolicy {
  commandIdTemplate: string;
  semanticFingerprintSource: string;
  replayBehavior: 'RETURN_PRIOR_RESULT_BEFORE_SIDE_EFFECTS' | 'NOT_ESTABLISHED';
  conflictingReuseBehavior: 'REJECT' | 'NOT_ESTABLISHED';
  nestedCommandIds: 'GENERATED_BY_COMMAND_FACTORY' | 'NOT_ESTABLISHED';
  implementationStatus: TransitionImplementationStatus;
}

export interface TransitionFailurePolicy {
  failureCode: string;
  when: string;
  outcome: 'REJECTED' | 'ROLLED_BACK' | 'OUTCOME_UNKNOWN' | 'COMPENSATION_REQUIRED';
  automaticRetry: 'NEVER' | 'AFTER_REVALIDATION' | 'NOT_ESTABLISHED';
  implementationStatus: TransitionImplementationStatus;
}

export interface TransitionCompensationPolicy {
  strategy: 'TURN_TRANSACTION_ROLLBACK' | 'FORWARD_COMPENSATION' | 'RECONCILIATION_ONLY';
  implementationStatus: TransitionImplementationStatus;
  externalSideEffectsDeclared: boolean;
  afterCommitMismatch: 'OUTCOME_UNKNOWN' | 'COMPENSATION_REQUIRED' | 'HUMAN_RECOVERY_REQUIRED';
  forwardCompensatorStatus: TransitionImplementationStatus;
  notes: readonly string[];
}

export interface TransitionSpecification {
  schemaVersion: 1;
  transitionId: string;
  transitionVersion: number;
  operationType: string;
  precision: TransitionPrecision;
  binding: {
    goalId: string;
    goalVersion: number;
    eventId: string;
    eventVersion: number;
    planId: string;
  };
  inputStructureTypes: readonly string[];
  outputStructureTypes: readonly string[];
  structureIdentityRefs: readonly TransitionStructureIdentityRef[];
  outputStructures: readonly TransitionOutputStructure[];
  preconditions: readonly TransitionPredicate[];
  identityInvariants: readonly TransitionPredicate[];
  executionConstraints: readonly TransitionPredicate[];
  taskConstraints: readonly TransitionPredicate[];
  forbiddenOutcomes: readonly TransitionPredicate[];
  resourceRequirements: readonly TransitionResourceRequirement[];
  /** Empty for profession.hire: the implementation checks affordability but does not deduct salary here. */
  resourceCosts: readonly TransitionResourceCost[];
  permissionRequirements: readonly TransitionPermissionRequirement[];
  authorizationAssessment: {
    status: 'IMPLEMENTED' | 'NOT_ESTABLISHED';
    permitGateRequiredBeforeAdapterExecution: boolean;
    notes: readonly string[];
  };
  deterministicEvaluator: TransitionDeterministicEvaluator;
  inputParameters: readonly TransitionInputParameter[];
  operationGraph: {
    nodes: readonly TransitionOperationNode[];
    edges: readonly TransitionDependencyEdge[];
  };
  expectedEvents: readonly TransitionExpectedEvent[];
  postconditions: readonly TransitionPredicate[];
  readbackRequirements: readonly TransitionReadbackRequirement[];
  snapshotBinding: TransitionSnapshotBinding;
  idempotencyPolicy: TransitionIdempotencyPolicy;
  failurePolicy: readonly TransitionFailurePolicy[];
  compensationPolicy: TransitionCompensationPolicy;
  readiness: {
    status: 'CANDIDATE_ONLY';
    executable: false;
    blockingIssues: readonly string[];
  };
}

export interface TransitionSpecificationIssue {
  code: string;
  message: string;
  severity: 'error' | 'missing' | 'conflict';
}

export interface TransitionSpecificationValidationReport {
  scope: 'TRANSITION_SPECIFICATION_STRUCTURE_AND_BINDING_ONLY';
  verdict: GoalVerdict;
  valid: boolean;
  executionReadiness: 'CANDIDATE_ONLY';
  issues: readonly TransitionSpecificationIssue[];
  blockers: readonly string[];
  warnings: readonly string[];
  topologicalNodeOrder: readonly string[];
}

export type TransitionOutcomeStatus =
  | 'REJECTED'
  | 'CANDIDATE'
  | 'APPLIED'
  | 'VERIFIED_COMMITTED'
  | 'OUTCOME_UNKNOWN'
  | 'COMPENSATION_REQUIRED'
  | 'ROLLED_BACK';

const ROOT_KEYS = [
  'schemaVersion', 'transitionId', 'transitionVersion', 'operationType', 'precision', 'binding',
  'inputStructureTypes', 'outputStructureTypes', 'structureIdentityRefs', 'outputStructures',
  'preconditions', 'identityInvariants', 'executionConstraints', 'taskConstraints', 'forbiddenOutcomes',
  'resourceRequirements', 'resourceCosts', 'permissionRequirements', 'authorizationAssessment',
  'deterministicEvaluator', 'inputParameters', 'operationGraph', 'expectedEvents', 'postconditions',
  'readbackRequirements', 'snapshotBinding', 'idempotencyPolicy', 'failurePolicy', 'compensationPolicy', 'readiness',
] as const;
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const MAX_ITEMS = 512;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmpty(value: unknown, max = 256): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value);
}

function isOneOf<const T extends readonly string[]>(value: unknown, values: T): value is T[number] {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isPlainJson(value: unknown, seen = new Set<object>(), depth = 0): boolean {
  if (depth > 40) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object') return false;
  if (seen.has(value)) return false;
  try {
    if (Array.isArray(value)) {
      const keys = Reflect.ownKeys(value);
      if (keys.length !== value.length + 1 || keys.some(key => key !== 'length'
        && (typeof key !== 'string' || !/^(0|[1-9]\d*)$/u.test(key) || Number(key) >= value.length))) return false;
      seen.add(value);
      for (let index = 0; index < value.length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
        if (!descriptor || !descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')
          || !isPlainJson(descriptor.value, seen, depth + 1)) {
          seen.delete(value);
          return false;
        }
      }
      seen.delete(value);
      return true;
    }
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return false;
    const ownKeys = Reflect.ownKeys(value);
    if (ownKeys.length > MAX_ITEMS || ownKeys.some(key => typeof key !== 'string')) return false;
    const keys = Object.keys(value);
    if (keys.length !== ownKeys.length) return false;
    seen.add(value);
    for (const key of keys) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')
        || !isPlainJson(descriptor.value, seen, depth + 1)) {
        seen.delete(value);
        return false;
      }
    }
    seen.delete(value);
    return true;
  } catch {
    return false;
  }
}

function exactKeys(value: Record<string, unknown>, allowed: readonly string[], required: readonly string[] = allowed): boolean {
  const keys = Object.keys(value);
  return keys.every(key => allowed.includes(key)) && required.every(key => Object.prototype.hasOwnProperty.call(value, key));
}

function uniqueIds(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

function topoSort(nodes: readonly TransitionOperationNode[], edges: readonly TransitionDependencyEdge[]): string[] | null {
  if (nodes.length === 0 || nodes.length > MAX_ITEMS || edges.length > MAX_ITEMS * 4) return null;
  if (nodes.some(node => !isRecord(node) || !isId(node.nodeId))) return null;
  if (edges.some(edge => !isRecord(edge) || !exactKeys(edge, ['fromNodeId', 'toNodeId']) || !isId(edge.fromNodeId) || !isId(edge.toNodeId))) return null;
  const nodeIds = nodes.map(node => node.nodeId);
  if (!uniqueIds(nodeIds)) return null;
  const known = new Set(nodeIds);
  const outgoing = new Map<string, string[]>();
  const indegree = new Map<string, number>(nodeIds.map(id => [id, 0]));
  const seenEdges = new Set<string>();
  for (const edge of edges) {
    if (!known.has(edge.fromNodeId) || !known.has(edge.toNodeId) || edge.fromNodeId === edge.toNodeId) return null;
    const key = `${edge.fromNodeId}\u0000${edge.toNodeId}`;
    if (seenEdges.has(key)) return null;
    seenEdges.add(key);
    outgoing.set(edge.fromNodeId, [...(outgoing.get(edge.fromNodeId) || []), edge.toNodeId]);
    indegree.set(edge.toNodeId, (indegree.get(edge.toNodeId) || 0) + 1);
  }
  const ready = nodeIds.filter(id => indegree.get(id) === 0).sort();
  const result: string[] = [];
  while (ready.length) {
    const current = ready.shift()!;
    result.push(current);
    for (const next of outgoing.get(current) || []) {
      const nextDegree = (indegree.get(next) || 0) - 1;
      indegree.set(next, nextDegree);
      if (nextDegree === 0) {
        ready.push(next);
        ready.sort();
      }
    }
  }
  return result.length === nodeIds.length ? result : null;
}

function goalPredicateIds(goal: GoalContract): Set<string> {
  return new Set([
    ...goal.conditions.preconditions.map(item => item.id),
    ...goal.conditions.environmentRequirements.map(item => item.id),
    ...goal.conditions.forbiddenOutcomes.map(item => item.id),
    ...goal.conditions.resourceRequirements.map(item => item.predicateRefId),
    ...goal.conditions.permissionRequirements.map(item => item.predicateRefId),
    ...goal.result.expectedFacts.map(item => item.id),
    goal.result.successPredicate.id,
    ...(goal.result.partialSuccessPredicate ? [goal.result.partialSuccessPredicate.id] : []),
    goal.result.failurePredicate.id,
  ]);
}

function addIssue(issues: TransitionSpecificationIssue[], code: string, message: string, severity: TransitionSpecificationIssue['severity'] = 'error'): void {
  issues.push({ code, message, severity });
}

function addBlocker(blockers: string[], code: string): void {
  if (!blockers.includes(code)) blockers.push(code);
}

function validatePredicateArray(
  value: unknown,
  expectedGroup: TransitionPredicateGroup,
  knownGoalPredicates: Set<string>,
  issues: TransitionSpecificationIssue[],
  blockers: string[],
): value is readonly TransitionPredicate[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_ITEMS) {
    addIssue(issues, `TRANSITION_${expectedGroup}_EMPTY_OR_INVALID`, `${expectedGroup} 必须是非空且有界数组。`);
    return false;
  }
  const ids = new Set<string>();
  for (const raw of value) {
    if (!isRecord(raw) || !exactKeys(raw, ['predicateId', 'sourcePredicateRefId', 'group', 'description', 'expectedVerdict', 'evaluatorRef', 'implementationStatus'], ['predicateId', 'group', 'description', 'expectedVerdict', 'evaluatorRef', 'implementationStatus'])) {
      addIssue(issues, `TRANSITION_${expectedGroup}_SCHEMA_INVALID`, `${expectedGroup} 谓词结构无效。`);
      continue;
    }
    if (!isId(raw.predicateId) || ids.has(String(raw.predicateId))) addIssue(issues, `TRANSITION_${expectedGroup}_ID_INVALID`, `${expectedGroup} 谓词 ID 无效或重复。`);
    ids.add(String(raw.predicateId));
    if (raw.group !== expectedGroup) addIssue(issues, `TRANSITION_${expectedGroup}_GROUP_MISMATCH`, `${String(raw.predicateId)} 的逻辑分组不匹配。`);
    if (!isNonEmpty(raw.description, 2000) || !isNonEmpty(raw.evaluatorRef, 256)) addIssue(issues, `TRANSITION_${expectedGroup}_TEXT_MISSING`, `${String(raw.predicateId)} 缺少说明或确定性评估器引用。`);
    if (raw.expectedVerdict !== 'TRUE' && raw.expectedVerdict !== 'FALSE') addIssue(issues, `TRANSITION_${expectedGroup}_EXPECTED_VERDICT_INVALID`, `${String(raw.predicateId)} 的期望判定无效。`);
    else if ((expectedGroup === 'FORBIDDEN_OUTCOME' && raw.expectedVerdict !== 'FALSE')
      || (expectedGroup !== 'FORBIDDEN_OUTCOME' && raw.expectedVerdict !== 'TRUE')) {
      addIssue(issues, `TRANSITION_${expectedGroup}_POLARITY_INVALID`, `${String(raw.predicateId)} 的期望判定极性与约束分组不一致。`);
    }
    if (raw.implementationStatus !== 'IMPLEMENTED' && raw.implementationStatus !== 'IMPLEMENTED_IN_SERVICE'
      && raw.implementationStatus !== 'PARTIALLY_IMPLEMENTED' && raw.implementationStatus !== 'NOT_ESTABLISHED') {
      addIssue(issues, `TRANSITION_${expectedGroup}_IMPLEMENTATION_STATUS_INVALID`, `${String(raw.predicateId)} 的实现状态无效。`);
    } else if (raw.implementationStatus === 'PARTIALLY_IMPLEMENTED' || raw.implementationStatus === 'NOT_ESTABLISHED') {
      addBlocker(blockers, `PREDICATE_NOT_PRODUCTION_COMPLETE:${String(raw.predicateId)}`);
    }
    if (raw.sourcePredicateRefId !== undefined && (!isId(raw.sourcePredicateRefId) || !knownGoalPredicates.has(String(raw.sourcePredicateRefId)))) {
      addIssue(issues, `TRANSITION_${expectedGroup}_GOAL_REFERENCE_UNKNOWN`, `${String(raw.predicateId)} 引用了未声明的 GoalContract 谓词。`);
    }
  }
  return issues.every(issue => issue.severity !== 'error' || !issue.code.startsWith(`TRANSITION_${expectedGroup}_`));
}

/**
 * Structural validation only. It never reads game Stores, resolves evidence,
 * grants permission, constructs a GameCommand, invokes an executor, or mutates a world.
 */
export function validateTransitionSpecification(
  value: unknown,
  context: { goalContract: GoalContract; eventTask: EventTask },
  options: { allowHistoricalTerminalEventTaskBinding?: boolean } = {},
): TransitionSpecificationValidationReport {
  const issues: TransitionSpecificationIssue[] = [];
  const blockers: string[] = [];
  const warnings: string[] = [];
  let topologicalNodeOrder: string[] = [];

  if (!isPlainJson(value) || !isRecord(value)) {
    addIssue(issues, 'TRANSITION_SPEC_NOT_PLAIN_JSON', 'TransitionSpecification 必须是无 getter、无循环、无额外属性的纯 JSON 对象。');
    return { scope: 'TRANSITION_SPECIFICATION_STRUCTURE_AND_BINDING_ONLY', verdict: 'FALSE', valid: false,
      executionReadiness: 'CANDIDATE_ONLY', issues, blockers, warnings, topologicalNodeOrder };
  }
  const spec = value as unknown as TransitionSpecification;
  if (!exactKeys(value, ROOT_KEYS)) addIssue(issues, 'TRANSITION_SPEC_ROOT_SCHEMA_INVALID', 'TransitionSpecification 含未知或遗漏字段。');
  if (spec.schemaVersion !== 1) addIssue(issues, 'TRANSITION_SPEC_VERSION_UNSUPPORTED', '不支持的 TransitionSpecification schemaVersion。');
  if (!isId(spec.transitionId) || !Number.isSafeInteger(spec.transitionVersion) || spec.transitionVersion < 1) {
    addIssue(issues, 'TRANSITION_SPEC_IDENTITY_INVALID', 'transitionId / transitionVersion 无效。');
  }
  if (!isNonEmpty(spec.operationType, 128) || !['basic', 'functional', 'high_assurance'].includes(spec.precision)) {
    addIssue(issues, 'TRANSITION_SPEC_OPERATION_OR_PRECISION_INVALID', 'operationType 或 precision 无效。');
  }

  if (!isPlainJson(context) || !isRecord(context) || !exactKeys(context, ['goalContract', 'eventTask'])) {
    addIssue(issues, 'TRANSITION_CONTEXT_NOT_PLAIN_JSON', 'Transition 上下文必须是无 getter、无循环的纯 JSON。');
    return { scope: 'TRANSITION_SPECIFICATION_STRUCTURE_AND_BINDING_ONLY', verdict: 'FALSE', valid: false,
      executionReadiness: 'CANDIDATE_ONLY', issues, blockers, warnings, topologicalNodeOrder };
  }
  const goalReport = validateGoalContract(context.goalContract);
  if (!goalReport.canMarkValidated || goalReport.verdict !== 'TRUE' || context.goalContract.status !== 'validated') {
    addIssue(issues, 'TRANSITION_BOUND_GOAL_NOT_VALIDATED', 'TransitionSpecification 必须绑定结构已验证的 GoalContract。', 'missing');
    return { scope: 'TRANSITION_SPECIFICATION_STRUCTURE_AND_BINDING_ONLY', verdict: 'FALSE', valid: false,
      executionReadiness: 'CANDIDATE_ONLY', issues, blockers, warnings, topologicalNodeOrder };
  }
  const taskReport = validateEventTask(context.eventTask, { goalContract: context.goalContract });
  const terminalTask = ['COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(context.eventTask.currentState);
  const historicalTerminalBinding = options.allowHistoricalTerminalEventTaskBinding === true && terminalTask
    && isRecord(spec.binding) && Number.isSafeInteger(spec.binding.eventVersion)
    && Number(spec.binding.eventVersion) < context.eventTask.eventVersion;
  if (!taskReport.valid || (terminalTask && !historicalTerminalBinding)) {
    addIssue(issues, terminalTask && !historicalTerminalBinding
      ? 'TRANSITION_TERMINAL_EVENT_TASK_REQUIRES_HISTORICAL_BINDING'
      : 'TRANSITION_BOUND_EVENT_TASK_INVALID',
    terminalTask
      ? '终态 EventTask 只能在持久化历史验证模式下，绑定一个早于终态版本的原始 TransitionSpecification。'
      : 'TransitionSpecification 必须绑定结构有效的 EventTask。');
    return { scope: 'TRANSITION_SPECIFICATION_STRUCTURE_AND_BINDING_ONLY', verdict: 'FALSE', valid: false,
      executionReadiness: 'CANDIDATE_ONLY', issues, blockers, warnings, topologicalNodeOrder };
  }
  if (!isRecord(spec.binding) || !exactKeys(spec.binding, ['goalId', 'goalVersion', 'eventId', 'eventVersion', 'planId'])
    || spec.binding.goalId !== context.goalContract.goalId || spec.binding.goalVersion !== context.goalContract.goalVersion
    || spec.binding.eventId !== context.eventTask.eventId
    || (spec.binding.eventVersion !== context.eventTask.eventVersion
      && !(options.allowHistoricalTerminalEventTaskBinding === true && terminalTask
        && Number.isSafeInteger(spec.binding.eventVersion) && spec.binding.eventVersion < context.eventTask.eventVersion))
    || spec.binding.planId !== context.goalContract.path.planId
    || context.eventTask.goalId !== context.goalContract.goalId || context.eventTask.goalVersion !== context.goalContract.goalVersion) {
    addIssue(issues, 'TRANSITION_GOAL_EVENT_BINDING_MISMATCH', 'GoalContract / EventTask / planId 绑定不一致。');
  }

  const knownPredicates = goalPredicateIds(context.goalContract);
  validatePredicateArray(spec.preconditions, 'PRECONDITION', knownPredicates, issues, blockers);
  validatePredicateArray(spec.identityInvariants, 'P_ID', knownPredicates, issues, blockers);
  validatePredicateArray(spec.executionConstraints, 'P_EXEC', knownPredicates, issues, blockers);
  validatePredicateArray(spec.taskConstraints, 'P_TASK', knownPredicates, issues, blockers);
  validatePredicateArray(spec.forbiddenOutcomes, 'FORBIDDEN_OUTCOME', knownPredicates, issues, blockers);
  validatePredicateArray(spec.postconditions, 'POSTCONDITION', knownPredicates, issues, blockers);

  if (!Array.isArray(spec.inputStructureTypes) || spec.inputStructureTypes.length === 0 || !uniqueIds(spec.inputStructureTypes)
    || spec.inputStructureTypes.some(item => !isNonEmpty(item, 128))) addIssue(issues, 'TRANSITION_INPUT_TYPES_INVALID', 'inputStructureTypes 必须是非空且不重复的类型列表。');
  if (!Array.isArray(spec.outputStructureTypes) || spec.outputStructureTypes.length === 0 || !uniqueIds(spec.outputStructureTypes)
    || spec.outputStructureTypes.some(item => !isNonEmpty(item, 128))) addIssue(issues, 'TRANSITION_OUTPUT_TYPES_INVALID', 'outputStructureTypes 必须是非空且不重复的类型列表。');
  if (!Array.isArray(spec.structureIdentityRefs) || spec.structureIdentityRefs.length === 0) addIssue(issues, 'TRANSITION_STRUCTURE_IDENTITY_REFS_MISSING', '至少需要一个输入结构身份引用。');
  else {
    const refKeys = new Set<string>();
    for (const item of spec.structureIdentityRefs) {
      if (!isRecord(item) || !exactKeys(item, ['structureType', 'targetRef', 'role', 'identityPolicy', 'versionAnchor', 'versionStatus'])
        || !isNonEmpty(item.structureType, 128) || !isRecord(item.targetRef) || !exactKeys(item.targetRef, ['kind', 'id']) || !isId(item.targetRef.id) || !isNonEmpty(item.targetRef.kind, 64)
        || !isOneOf(item.role, ['INPUT', 'INPUT_OUTPUT']) || item.identityPolicy !== 'PRESERVE'
        || !isOneOf(item.versionAnchor, ['CHARACTER_ENTITY_VERSION', 'GLOBAL_WORLD_VERSION', 'NOT_VERSIONED'])
        || !isOneOf(item.versionStatus, ['IMPLEMENTED', 'IMPLEMENTED_IN_SERVICE', 'PARTIALLY_IMPLEMENTED', 'NOT_ESTABLISHED'])) {
        addIssue(issues, 'TRANSITION_STRUCTURE_IDENTITY_REF_INVALID', '结构身份引用或版本锚点无效。');
        continue;
      }
      const identityTarget = item.targetRef as Record<string, unknown>;
      const key = `${String(identityTarget.kind)}:${String(identityTarget.id)}`;
      const goalTargetExists = context.goalContract.intent.targetRefs.some(ref => ref.kind === identityTarget.kind && ref.id === identityTarget.id);
      if (!goalTargetExists) addIssue(issues, 'TRANSITION_IDENTITY_TARGET_NOT_BOUND_TO_GOAL', `结构身份引用 ${key} 未绑定到 GoalContract.targetRefs。`);
      if (refKeys.has(key)) addIssue(issues, 'TRANSITION_STRUCTURE_IDENTITY_REF_DUPLICATE', `结构引用重复：${key}`);
      refKeys.add(key);
      if (item.versionStatus === 'NOT_ESTABLISHED' || item.versionStatus === 'PARTIALLY_IMPLEMENTED') addBlocker(blockers, `VERSION_ANCHOR_NOT_PRODUCTION_COMPLETE:${key}`);
    }
  }
  if (Array.isArray(spec.inputStructureTypes) && Array.isArray(spec.structureIdentityRefs)) {
    for (const identity of spec.structureIdentityRefs) if (isRecord(identity) && isNonEmpty(identity.structureType, 128)
      && !spec.inputStructureTypes.includes(identity.structureType)) {
      addIssue(issues, 'TRANSITION_INPUT_IDENTITY_TYPE_UNDECLARED', `身份引用类型 ${identity.structureType} 未列入 inputStructureTypes。`);
    }
  }
  if (!Array.isArray(spec.outputStructures) || spec.outputStructures.length === 0) addIssue(issues, 'TRANSITION_OUTPUT_STRUCTURES_MISSING', '必须声明结构变换的输出对象或关系投影。');
  else for (const output of spec.outputStructures) {
    if (!isRecord(output) || !exactKeys(output, ['structureType', 'identitySource', 'storagePath', 'lifecycle', 'implementationStatus'])
      || !isNonEmpty(output.structureType, 128) || !isNonEmpty(output.identitySource, 256) || !isNonEmpty(output.storagePath, 256)
      || !isOneOf(output.lifecycle, ['CREATE', 'UPDATE', 'RELATION_PROJECTION'])
      || !isOneOf(output.implementationStatus, ['IMPLEMENTED', 'IMPLEMENTED_IN_SERVICE', 'PARTIALLY_IMPLEMENTED', 'NOT_ESTABLISHED'])) {
      addIssue(issues, 'TRANSITION_OUTPUT_STRUCTURE_INVALID', '输出结构定义无效。');
    } else if (output.implementationStatus === 'NOT_ESTABLISHED' || output.implementationStatus === 'PARTIALLY_IMPLEMENTED') addBlocker(blockers, `OUTPUT_STRUCTURE_NOT_PRODUCTION_COMPLETE:${output.structureType}`);
  }
  if (Array.isArray(spec.outputStructureTypes) && Array.isArray(spec.outputStructures)) {
    const mappedOutputTypes = new Set(spec.outputStructures.filter(isRecord).map(output => output.structureType).filter((value): value is string => typeof value === 'string'));
    for (const outputType of spec.outputStructureTypes) if (!mappedOutputTypes.has(outputType)) {
      addIssue(issues, 'TRANSITION_OUTPUT_TYPE_UNMAPPED', `输出类型 ${outputType} 没有对应的 outputStructures 声明。`);
    }
  }

  const nodeList = spec.operationGraph?.nodes;
  const edgeList = spec.operationGraph?.edges;
  const safeNodeList: unknown[] = Array.isArray(nodeList) ? nodeList : [];
  if (!isRecord(spec.operationGraph) || !exactKeys(spec.operationGraph, ['nodes', 'edges']) || !Array.isArray(nodeList) || !Array.isArray(edgeList)) {
    addIssue(issues, 'TRANSITION_OPERATION_GRAPH_INVALID', 'operationGraph 结构无效。');
  } else {
    for (const node of nodeList) {
      if (!isRecord(node) || !exactKeys(node, ['nodeId', 'goalStepId', 'kind', 'operationRef', 'sideEffect', 'implementationStatus', 'commandRole', 'commandType', 'predicateRefs', 'readbackStage'], ['nodeId', 'goalStepId', 'kind', 'operationRef', 'sideEffect', 'implementationStatus'])
        || !isId(node.nodeId) || !isId(node.goalStepId) || !isNonEmpty(node.operationRef, 256)
        || !isOneOf(node.kind, ['preflight', 'command', 'transaction_commit', 'readback', 'output'])
        || !isOneOf(node.sideEffect, ['NONE', 'READ_ONLY', 'ORCHESTRATION', 'WORLD_WRITE', 'CHARACTER_WRITE', 'TRANSACTION_COMMIT'])
        || !isOneOf(node.implementationStatus, ['IMPLEMENTED', 'IMPLEMENTED_IN_SERVICE', 'PARTIALLY_IMPLEMENTED', 'NOT_ESTABLISHED'])) {
        addIssue(issues, 'TRANSITION_OPERATION_NODE_INVALID', 'operationGraph 中存在无效节点。');
        continue;
      }
      const step = context.goalContract.path.steps.find(item => item.stepId === node.goalStepId);
      if (!step) addIssue(issues, 'TRANSITION_OPERATION_NODE_STEP_UNKNOWN', `节点 ${node.nodeId} 绑定了不存在的 GoalPlanStep。`);
      if (node.kind === 'command') {
        if (!isGameCommandType(node.commandType) || !isOneOf(node.commandRole, ['PRIMARY', 'NESTED'])) {
          addIssue(issues, 'TRANSITION_COMMAND_NODE_INVALID', `命令节点 ${node.nodeId} 缺少 commandType / commandRole。`);
        } else if (!step || step.kind !== 'command') {
          addIssue(issues, 'TRANSITION_COMMAND_NODE_STEP_KIND_MISMATCH', `命令节点 ${node.nodeId} 未绑定 command 类型 GoalPlanStep。`);
        } else if (node.commandRole === 'PRIMARY' && node.commandType !== step.commandType) {
          addIssue(issues, 'TRANSITION_PRIMARY_COMMAND_MISMATCH', `主命令 ${node.nodeId} 与 GoalPlanStep.commandType 不一致。`);
        }
      } else if (node.commandRole !== undefined || node.commandType !== undefined) {
        addIssue(issues, 'TRANSITION_NON_COMMAND_NODE_HAS_COMMAND', `非命令节点 ${node.nodeId} 不得携带 commandType / commandRole。`);
      }
      if (node.kind === 'readback') {
        if (!isOneOf(node.readbackStage, ['PRE_COMMIT', 'POST_COMMIT']) || !Array.isArray(node.predicateRefs)
          || node.predicateRefs.length === 0 || !uniqueIds(node.predicateRefs) || node.predicateRefs.some(ref => !isId(ref) || !knownPredicates.has(ref))) {
          addIssue(issues, 'TRANSITION_READBACK_NODE_BINDING_INVALID', `Readback 节点 ${node.nodeId} 必须绑定明确阶段和已声明谓词。`);
        }
      } else if (node.readbackStage !== undefined || node.predicateRefs !== undefined) {
        addIssue(issues, 'TRANSITION_NON_READBACK_HAS_READBACK_BINDING', `非 Readback 节点 ${node.nodeId} 不得携带 Readback 谓词绑定。`);
      }
      if (node.implementationStatus === 'NOT_ESTABLISHED' || node.implementationStatus === 'PARTIALLY_IMPLEMENTED') {
        addBlocker(blockers, `OPERATION_NODE_NOT_PRODUCTION_COMPLETE:${node.nodeId}`);
      }
    }
    topologicalNodeOrder = topoSort(nodeList as TransitionOperationNode[], edgeList as TransitionDependencyEdge[]) || [];
    if (!topologicalNodeOrder.length) addIssue(issues, 'TRANSITION_OPERATION_GRAPH_NOT_DAG', 'operationGraph 必须是无环、有界、无重复边的有向无环图。');
    for (const step of context.goalContract.path.steps) {
      const bound = nodeList.filter(node => isRecord(node) && node.goalStepId === step.stepId);
      if (step.kind === 'precondition_check' && !bound.some(node => node.kind === 'preflight')) addIssue(issues, 'TRANSITION_GOAL_PREFLIGHT_UNMAPPED', `GoalPlanStep ${step.stepId} 没有 preflight 节点映射。`);
      if (step.kind === 'command') {
        const primary = bound.filter(node => node.kind === 'command' && node.commandRole === 'PRIMARY' && node.commandType === step.commandType);
        if (primary.length !== 1) addIssue(issues, 'TRANSITION_GOAL_PRIMARY_COMMAND_MAPPING_INVALID', `GoalPlanStep ${step.stepId} 必须且只能映射一个类型匹配的主命令。`);
      }
      if (step.kind === 'transaction_commit' && !bound.some(node => node.kind === 'transaction_commit')) addIssue(issues, 'TRANSITION_GOAL_COMMIT_UNMAPPED', `GoalPlanStep ${step.stepId} 没有事务提交节点映射。`);
      if (step.kind === 'readback' && !bound.some(node => node.kind === 'readback')) addIssue(issues, 'TRANSITION_GOAL_READBACK_UNMAPPED', `GoalPlanStep ${step.stepId} 没有回读节点映射。`);
      if (step.kind === 'output' && !bound.some(node => node.kind === 'output')) addIssue(issues, 'TRANSITION_GOAL_OUTPUT_UNMAPPED', `GoalPlanStep ${step.stepId} 没有 output 节点映射。`);
    }
    if (!nodeList.some(node => isRecord(node) && node.kind === 'command' && node.commandRole === 'PRIMARY' && node.commandType === spec.operationType)) {
      addIssue(issues, 'TRANSITION_OPERATION_TYPE_NOT_BOUND_TO_PRIMARY_COMMAND', 'operationType 必须映射到至少一个已注册的 PRIMARY GameCommand；它不必等于上位 GoalIntent 或 EventTask 的整体类型。');
    }
    const adjacency = new Map<string, string[]>();
    for (const edge of edgeList) if (isRecord(edge) && isId(edge.fromNodeId) && isId(edge.toNodeId)) {
      adjacency.set(edge.fromNodeId, [...(adjacency.get(edge.fromNodeId) || []), edge.toNodeId]);
    }
    const hasPath = (starts: Iterable<string>, targets: Set<string>): boolean => {
      const queue = [...starts]; const visited = new Set(queue);
      while (queue.length) {
        const current = queue.shift()!;
        if (targets.has(current)) return true;
        for (const next of adjacency.get(current) || []) if (!visited.has(next)) { visited.add(next); queue.push(next); }
      }
      return false;
    };
    const hasCrossStepPath = (starts: Set<string>, targets: Set<string>): boolean => hasPath(starts, targets);
    const validNodes = safeNodeList.filter((node): node is Record<string, unknown> => isRecord(node) && isId(node.nodeId));
    const commitNodeIds = new Set(validNodes.filter(node => node.kind === 'transaction_commit').map(node => String(node.nodeId)));
    const writeNodeIds = validNodes.filter(node => node.sideEffect === 'WORLD_WRITE' || node.sideEffect === 'CHARACTER_WRITE').map(node => String(node.nodeId));
    if (writeNodeIds.length > 0 && commitNodeIds.size === 0) addIssue(issues, 'TRANSITION_WRITE_WITHOUT_COMMIT', '存在权威写入节点，但没有事务提交节点。');
    for (const writeNodeId of writeNodeIds) {
      if (!hasPath([writeNodeId], commitNodeIds)) addIssue(issues, 'TRANSITION_WRITE_NOT_BEFORE_COMMIT', `写入节点 ${writeNodeId} 没有到达事务提交屏障的路径。`);
    }
    const readbackNodes = validNodes.filter(node => node.kind === 'readback');
    for (const node of readbackNodes) {
      if (node.readbackStage === 'POST_COMMIT' && !hasPath(commitNodeIds, new Set([String(node.nodeId)]))) {
        addIssue(issues, 'TRANSITION_POST_COMMIT_READBACK_BEFORE_COMMIT', `提交后 Readback 节点 ${String(node.nodeId)} 必须位于事务提交之后。`);
      }
      if (node.readbackStage === 'PRE_COMMIT' && commitNodeIds.size > 0 && !hasPath([String(node.nodeId)], commitNodeIds)) {
        addIssue(issues, 'TRANSITION_PRE_COMMIT_READBACK_AFTER_COMMIT', `提交前 Readback 节点 ${String(node.nodeId)} 必须先于事务提交。`);
      }
    }
    for (const dependency of context.goalContract.path.dependencyEdges) {
      const fromNodes = new Set(nodeList.filter(node => isRecord(node) && node.goalStepId === dependency.fromStepId).map(node => String(node.nodeId)));
      const toNodes = new Set(nodeList.filter(node => isRecord(node) && node.goalStepId === dependency.toStepId).map(node => String(node.nodeId)));
      if (fromNodes.size && toNodes.size && !hasCrossStepPath(fromNodes, toNodes)) {
        addIssue(issues, 'TRANSITION_PLAN_DEPENDENCY_NOT_PRESERVED', `GoalPlan 依赖 ${dependency.fromStepId} → ${dependency.toStepId} 没有映射为 Transition 操作路径。`);
      }
    }
  }

  if (!Array.isArray(spec.expectedEvents)) addIssue(issues, 'TRANSITION_EXPECTED_EVENTS_INVALID', 'expectedEvents 必须是数组。');
  else {
    const eventNodes = new Set<string>();
    for (const item of spec.expectedEvents) {
      if (!isRecord(item) || !exactKeys(item, ['nodeId', 'commandType', 'recordKind', 'semantics', 'transactionScoped', 'implementationStatus'])
        || !isId(item.nodeId) || !isGameCommandType(item.commandType) || item.recordKind !== 'DOMAIN_EVENT_JOURNAL_COMMAND_RECORD'
        || item.semantics !== 'COMMAND_EXECUTION_FACT_ONLY' || typeof item.transactionScoped !== 'boolean'
        || !isOneOf(item.implementationStatus, ['IMPLEMENTED', 'IMPLEMENTED_IN_SERVICE', 'PARTIALLY_IMPLEMENTED', 'NOT_ESTABLISHED'])) {
        addIssue(issues, 'TRANSITION_EXPECTED_EVENT_INVALID', 'expectedEvents 中存在无效记录。');
        continue;
      }
      const node = safeNodeList.find((candidate): candidate is Record<string, unknown> => isRecord(candidate) && candidate.nodeId === item.nodeId);
      if (!node || node.kind !== 'command' || node.commandType !== item.commandType) addIssue(issues, 'TRANSITION_EXPECTED_EVENT_NODE_MISMATCH', `事件 ${item.commandType} 与命令节点不匹配。`);
      if (eventNodes.has(item.nodeId)) addIssue(issues, 'TRANSITION_EXPECTED_EVENT_DUPLICATE', `命令节点 ${item.nodeId} 的事件声明重复。`);
      eventNodes.add(item.nodeId);
      if (item.implementationStatus === 'PARTIALLY_IMPLEMENTED' || item.implementationStatus === 'NOT_ESTABLISHED') {
        addBlocker(blockers, `EXPECTED_COMMAND_EVENT_NOT_PRODUCTION_COMPLETE:${item.nodeId}`);
      }
    }
    for (const node of safeNodeList) {
      if (isRecord(node) && node.kind === 'command' && !eventNodes.has(String(node.nodeId))) {
        addIssue(issues, 'TRANSITION_COMMAND_EVENT_MISSING', `命令节点 ${String(node.nodeId)} 缺少 DomainEventJournal 事件声明。`);
      }
    }
  }

  if (!Array.isArray(spec.readbackRequirements)) addIssue(issues, 'TRANSITION_READBACK_REQUIREMENTS_INVALID', 'readbackRequirements 必须是数组。');
  else {
    const readbackIds = new Set<string>();
    for (const readback of spec.readbackRequirements) {
      if (!isRecord(readback) || !exactKeys(readback, ['readbackId', 'predicateRefId', 'source', 'stage', 'strength', 'implementationStatus', 'scope'])
        || !isId(readback.readbackId) || readbackIds.has(String(readback.readbackId)) || !isId(readback.predicateRefId)
        || !isOneOf(readback.source, ['AUTHORITATIVE_STORE', 'DOMAIN_EVENT_JOURNAL', 'TRANSACTION_RECEIPT'])
        || !isOneOf(readback.stage, ['PRE_COMMIT', 'POST_COMMIT'])
        || !isOneOf(readback.strength, ['STAGE_LOCAL', 'AUTHORITATIVE_FINAL', 'CORRELATION_ONLY'])
        || !isOneOf(readback.implementationStatus, ['IMPLEMENTED', 'IMPLEMENTED_IN_SERVICE', 'PARTIALLY_IMPLEMENTED', 'NOT_ESTABLISHED'])
        || !isNonEmpty(readback.scope, 1000)) {
        addIssue(issues, 'TRANSITION_READBACK_REQUIREMENT_INVALID', '回读要求无效或重复。');
        continue;
      }
      readbackIds.add(String(readback.readbackId));
      if (!knownPredicates.has(readback.predicateRefId)) addIssue(issues, 'TRANSITION_READBACK_PREDICATE_UNKNOWN', `回读 ${readback.readbackId} 引用了未声明的 GoalContract 谓词。`);
      if (readback.implementationStatus === 'PARTIALLY_IMPLEMENTED' || readback.implementationStatus === 'NOT_ESTABLISHED') {
        addBlocker(blockers, `READBACK_NOT_PRODUCTION_COMPLETE:${readback.predicateRefId}:${readback.stage}`);
      }
      if (readback.source === 'DOMAIN_EVENT_JOURNAL' && readback.strength !== 'CORRELATION_ONLY') {
        addIssue(issues, 'TRANSITION_JOURNAL_CANNOT_PROVE_DOMAIN_STATE', 'DomainEventJournal 命令记录只能证明命令事实，不能替代结构状态回读。');
      }
      const mappedReadbackNode = safeNodeList.find((node): node is Record<string, unknown> => isRecord(node)
        && node.kind === 'readback' && node.readbackStage === readback.stage
        && Array.isArray(node.predicateRefs) && node.predicateRefs.includes(readback.predicateRefId));
      if (!mappedReadbackNode) addIssue(issues, 'TRANSITION_READBACK_REQUIREMENT_NODE_UNMAPPED', `Readback 要求 ${readback.readbackId} 未映射到相应阶段的操作图节点。`);
    }
    for (const postcondition of (Array.isArray(spec.postconditions) ? spec.postconditions : [])) {
      if (!isRecord(postcondition)) continue;
      const requiredFactId = postcondition.sourcePredicateRefId || postcondition.predicateId;
      const finalReadback = spec.readbackRequirements.find(item => isRecord(item) && item.predicateRefId === requiredFactId
        && item.stage === 'POST_COMMIT' && item.strength === 'AUTHORITATIVE_FINAL');
      if (!finalReadback) addIssue(issues, 'TRANSITION_POSTCONDITION_FINAL_READBACK_MISSING', `后置条件 ${postcondition.predicateId} 缺少提交后权威回读。`);
    }
    const mappedResultFacts = new Set((Array.isArray(spec.postconditions) ? spec.postconditions : [])
      .map(item => isRecord(item) ? item.sourcePredicateRefId : undefined)
      .filter((item): item is string => typeof item === 'string'));
    for (const expectedFact of context.goalContract.result.expectedFacts) {
      if (!mappedResultFacts.has(expectedFact.id)) {
        addIssue(issues, 'TRANSITION_GOAL_RESULT_FACT_UNMAPPED', `GoalContract 预期事实 ${expectedFact.id} 没有映射为 Transition 后置条件。`);
      }
    }
  }

  if (!Array.isArray(spec.resourceRequirements) || !Array.isArray(spec.resourceCosts) || !Array.isArray(spec.permissionRequirements)) {
    addIssue(issues, 'TRANSITION_RESOURCE_OR_PERMISSION_SCHEMA_INVALID', '资源和权限约束必须使用数组。');
  } else {
    for (const resource of spec.resourceRequirements) {
      if (!isRecord(resource) || !exactKeys(resource, ['predicateRefId', 'resourceType', 'unit', 'mode', 'amountSource', 'declaredMinimumAmount', 'holderRef', 'implementationStatus'])
        || !isId(resource.predicateRefId) || !isNonEmpty(resource.resourceType, 64) || !isNonEmpty(resource.unit, 64)
        || !isOneOf(resource.mode, ['AFFORDABILITY_CHECK', 'RESERVE', 'CONSUME']) || !isNonEmpty(resource.amountSource, 256)
        || !isFiniteNonNegative(resource.declaredMinimumAmount) || !isRecord(resource.holderRef) || !exactKeys(resource.holderRef, ['kind', 'id']) || !isId(resource.holderRef.id)
        || !isNonEmpty(resource.holderRef.kind, 64)) addIssue(issues, 'TRANSITION_RESOURCE_REQUIREMENT_INVALID', '资源要求无效。');
      else {
        const goalResource = context.goalContract.conditions.resourceRequirements.find(item => item.predicateRefId === resource.predicateRefId);
        if (!goalResource || goalResource.unit !== resource.unit || goalResource.resourceType !== resource.resourceType
          || goalResource.minimumAmount !== resource.declaredMinimumAmount || goalResource.holderRef.kind !== resource.holderRef.kind
          || goalResource.holderRef.id !== resource.holderRef.id) {
          addIssue(issues, 'TRANSITION_RESOURCE_GOAL_BINDING_MISMATCH', `资源要求 ${resource.predicateRefId} 与 GoalContract 的数额、持有人或单位不一致。`);
        }
      }
      if (isRecord(resource) && (resource.implementationStatus === 'PARTIALLY_IMPLEMENTED' || resource.implementationStatus === 'NOT_ESTABLISHED')) {
        addBlocker(blockers, `RESOURCE_REQUIREMENT_NOT_PRODUCTION_COMPLETE:${String(resource.predicateRefId)}`);
      }
    }
    if (spec.resourceCosts.some(cost => !isRecord(cost) || !exactKeys(cost, ['resourceType', 'unit', 'amountSource', 'effect', 'implementationStatus'])
      || !isNonEmpty(cost.resourceType, 64) || !isNonEmpty(cost.unit, 64) || !isNonEmpty(cost.amountSource, 256)
      || !isOneOf(cost.effect, ['RESERVE', 'DEDUCT', 'CONSUME'])
      || !isOneOf(cost.implementationStatus, ['IMPLEMENTED', 'IMPLEMENTED_IN_SERVICE', 'PARTIALLY_IMPLEMENTED', 'NOT_ESTABLISHED']))) addIssue(issues, 'TRANSITION_RESOURCE_COST_INVALID', '资源成本定义无效。');
    for (const cost of spec.resourceCosts) if (isRecord(cost) && (cost.implementationStatus === 'PARTIALLY_IMPLEMENTED' || cost.implementationStatus === 'NOT_ESTABLISHED')) addBlocker(blockers, `RESOURCE_COST_NOT_PRODUCTION_COMPLETE:${String(cost.resourceType)}`);
    for (const permission of spec.permissionRequirements) {
      if (!isRecord(permission) || !exactKeys(permission, ['permission', 'actorRef', 'scope', 'implementationStatus'])
        || !isNonEmpty(permission.permission, 128) || !isRecord(permission.actorRef) || !exactKeys(permission.actorRef, ['kind', 'id']) || !isId(permission.actorRef.id)
        || !isNonEmpty(permission.actorRef.kind, 64) || !isNonEmpty(permission.scope, 256)
        || !isOneOf(permission.implementationStatus, ['IMPLEMENTED', 'IMPLEMENTED_IN_SERVICE', 'PARTIALLY_IMPLEMENTED', 'NOT_ESTABLISHED'])) addIssue(issues, 'TRANSITION_PERMISSION_REQUIREMENT_INVALID', '权限要求无效。');
      else if (permission.implementationStatus === 'PARTIALLY_IMPLEMENTED' || permission.implementationStatus === 'NOT_ESTABLISHED') addBlocker(blockers, `PERMISSION_NOT_PRODUCTION_COMPLETE:${permission.permission}`);
    }
    for (const goalPermission of context.goalContract.conditions.permissionRequirements) {
      const mapping = spec.permissionRequirements.find(row => isRecord(row) && row.permission === goalPermission.permission
        && isRecord(row.actorRef) && row.actorRef.kind === goalPermission.actorRef.kind && row.actorRef.id === goalPermission.actorRef.id
        && row.scope === goalPermission.scope);
      if (!mapping) addIssue(issues, 'TRANSITION_GOAL_PERMISSION_UNMAPPED', `GoalContract 权限要求 ${goalPermission.predicateRefId} 没有映射到 Transition。`);
    }
    if (!isRecord(spec.authorizationAssessment) || !exactKeys(spec.authorizationAssessment, ['status', 'permitGateRequiredBeforeAdapterExecution', 'notes'])
      || !['IMPLEMENTED', 'NOT_ESTABLISHED'].includes(spec.authorizationAssessment.status)
      || typeof spec.authorizationAssessment.permitGateRequiredBeforeAdapterExecution !== 'boolean'
      || !Array.isArray(spec.authorizationAssessment.notes) || spec.authorizationAssessment.notes.some(item => !isNonEmpty(item, 2000))) addIssue(issues, 'TRANSITION_AUTHORIZATION_ASSESSMENT_INVALID', '授权评估结构无效。');
    else if (spec.authorizationAssessment.status === 'NOT_ESTABLISHED' || spec.authorizationAssessment.permitGateRequiredBeforeAdapterExecution) {
      addBlocker(blockers, 'AUTHORIZATION_PERMIT_GATE_NOT_ESTABLISHED');
    }
  }

  if (!isRecord(spec.deterministicEvaluator) || !exactKeys(spec.deterministicEvaluator, ['kind', 'ruleFunctions', 'compositeServiceRef', 'compositeStatus'])
    || spec.deterministicEvaluator.kind !== 'PROGRAM_FUNCTIONS' || !Array.isArray(spec.deterministicEvaluator.ruleFunctions)
    || !isNonEmpty(spec.deterministicEvaluator.compositeServiceRef, 256)
    || !['COMPOSED_IN_SERVICE', 'PURE_EVALUATOR_REGISTERED', 'NOT_ESTABLISHED'].includes(spec.deterministicEvaluator.compositeStatus)) {
    addIssue(issues, 'TRANSITION_DETERMINISTIC_EVALUATOR_INVALID', 'deterministicEvaluator 必须引用程序函数，不能使用 Prompt 或 LLM 名称。');
  } else {
    if (spec.deterministicEvaluator.ruleFunctions.length === 0) addIssue(issues, 'TRANSITION_RULE_FUNCTIONS_EMPTY', '必须引用至少一个确定性领域规则函数。');
    for (const item of spec.deterministicEvaluator.ruleFunctions) {
      if (!isRecord(item) || !exactKeys(item, ['functionRef', 'implementationStatus', 'deterministic'])
        || !isNonEmpty(item.functionRef, 256) || item.deterministic !== true
        || !isOneOf(item.implementationStatus, ['IMPLEMENTED', 'IMPLEMENTED_IN_SERVICE', 'PARTIALLY_IMPLEMENTED', 'NOT_ESTABLISHED'])) {
        addIssue(issues, 'TRANSITION_RULE_FUNCTION_REF_INVALID', '确定性规则函数引用无效。');
      } else if (item.implementationStatus === 'PARTIALLY_IMPLEMENTED' || item.implementationStatus === 'NOT_ESTABLISHED') {
        addBlocker(blockers, `DETERMINISTIC_RULE_NOT_COMPLETE:${item.functionRef}`);
      }
    }
    if (spec.deterministicEvaluator.compositeStatus !== 'PURE_EVALUATOR_REGISTERED') addBlocker(blockers, 'COMPOSITE_DETERMINISTIC_EVALUATOR_NOT_EXTRACTED');
  }

  if (!Array.isArray(spec.inputParameters) || spec.inputParameters.some(item => !isRecord(item) || !isNonEmpty(item.name, 64))
    || new Set(spec.inputParameters.map(item => isRecord(item) ? item.name : '')).size !== spec.inputParameters.length) addIssue(issues, 'TRANSITION_INPUT_PARAMETERS_INVALID', 'inputParameters 必须是字段名有效且唯一的数组。');
  else for (const parameter of spec.inputParameters) {
    if (!isRecord(parameter) || !exactKeys(parameter, ['name', 'valueType', 'required', 'source', 'validationRef'], ['name', 'valueType', 'required', 'source'])
      || !isNonEmpty(parameter.name, 64) || !isOneOf(parameter.valueType, ['string', 'integer', 'number', 'boolean', 'object'])
      || typeof parameter.required !== 'boolean' || !isNonEmpty(parameter.source, 256)) addIssue(issues, 'TRANSITION_INPUT_PARAMETER_INVALID', 'Transition 输入参数定义无效。');
  }

  if (!isRecord(spec.snapshotBinding) || !exactKeys(spec.snapshotBinding, ['worldVersionSource', 'worldVersionCapture', 'entityVersionRefs', 'limitations'])
    || !isNonEmpty(spec.snapshotBinding.worldVersionSource, 256)
    || !isOneOf(spec.snapshotBinding.worldVersionCapture, ['AFTER_BEFORE_EXECUTE', 'BEFORE_EXECUTION', 'NOT_ESTABLISHED'])
    || !Array.isArray(spec.snapshotBinding.entityVersionRefs) || !Array.isArray(spec.snapshotBinding.limitations)
    || spec.snapshotBinding.limitations.some(item => !isNonEmpty(item, 2000))) {
    addIssue(issues, 'TRANSITION_SNAPSHOT_BINDING_INVALID', '快照与版本绑定策略无效。');
  } else {
    if (spec.snapshotBinding.worldVersionCapture === 'NOT_ESTABLISHED') addBlocker(blockers, 'WORLD_VERSION_CAPTURE_NOT_ESTABLISHED');
    for (const versionRef of spec.snapshotBinding.entityVersionRefs) {
      if (!isRecord(versionRef) || !exactKeys(versionRef, ['targetRef', 'versionSource', 'implementationStatus'])
        || !isRecord(versionRef.targetRef) || !exactKeys(versionRef.targetRef, ['kind', 'id']) || !isId(versionRef.targetRef.id) || !isNonEmpty(versionRef.targetRef.kind, 64)
        || !isNonEmpty(versionRef.versionSource, 256)
        || !isOneOf(versionRef.implementationStatus, ['IMPLEMENTED', 'IMPLEMENTED_IN_SERVICE', 'PARTIALLY_IMPLEMENTED', 'NOT_ESTABLISHED'])) addIssue(issues, 'TRANSITION_ENTITY_VERSION_REF_INVALID', '实体版本引用无效。');
      else if (versionRef.implementationStatus === 'NOT_ESTABLISHED' || versionRef.implementationStatus === 'PARTIALLY_IMPLEMENTED') addBlocker(blockers, `ENTITY_VERSION_NOT_PRODUCTION_COMPLETE:${versionRef.targetRef.kind}:${versionRef.targetRef.id}`);
    }
  }

  if (!isRecord(spec.idempotencyPolicy) || !exactKeys(spec.idempotencyPolicy, ['commandIdTemplate', 'semanticFingerprintSource', 'replayBehavior', 'conflictingReuseBehavior', 'nestedCommandIds', 'implementationStatus'])
    || !isNonEmpty(spec.idempotencyPolicy.commandIdTemplate, 256) || !isNonEmpty(spec.idempotencyPolicy.semanticFingerprintSource, 256)
    || !isOneOf(spec.idempotencyPolicy.replayBehavior, ['RETURN_PRIOR_RESULT_BEFORE_SIDE_EFFECTS', 'NOT_ESTABLISHED'])
    || !isOneOf(spec.idempotencyPolicy.conflictingReuseBehavior, ['REJECT', 'NOT_ESTABLISHED'])
    || !isOneOf(spec.idempotencyPolicy.nestedCommandIds, ['GENERATED_BY_COMMAND_FACTORY', 'NOT_ESTABLISHED'])
    || !isOneOf(spec.idempotencyPolicy.implementationStatus, ['IMPLEMENTED', 'IMPLEMENTED_IN_SERVICE', 'PARTIALLY_IMPLEMENTED', 'NOT_ESTABLISHED'])) {
    addIssue(issues, 'TRANSITION_IDEMPOTENCY_POLICY_INVALID', '幂等策略定义无效。');
  } else if (spec.idempotencyPolicy.replayBehavior === 'NOT_ESTABLISHED' || spec.idempotencyPolicy.conflictingReuseBehavior === 'NOT_ESTABLISHED') {
    addBlocker(blockers, 'IDEMPOTENCY_BEHAVIOR_NOT_ESTABLISHED');
  }

  if (!Array.isArray(spec.failurePolicy) || spec.failurePolicy.length === 0) addIssue(issues, 'TRANSITION_FAILURE_POLICY_MISSING', '必须声明失败分类和处理方式。');
  else for (const failure of spec.failurePolicy) {
    if (!isRecord(failure) || !exactKeys(failure, ['failureCode', 'when', 'outcome', 'automaticRetry', 'implementationStatus'])
      || !isId(failure.failureCode) || !isNonEmpty(failure.when, 1000)
      || !isOneOf(failure.outcome, ['REJECTED', 'ROLLED_BACK', 'OUTCOME_UNKNOWN', 'COMPENSATION_REQUIRED'])
      || !isOneOf(failure.automaticRetry, ['NEVER', 'AFTER_REVALIDATION', 'NOT_ESTABLISHED'])
      || !isOneOf(failure.implementationStatus, ['IMPLEMENTED', 'IMPLEMENTED_IN_SERVICE', 'PARTIALLY_IMPLEMENTED', 'NOT_ESTABLISHED'])) addIssue(issues, 'TRANSITION_FAILURE_POLICY_INVALID', '失败策略定义无效。');
    else if (failure.implementationStatus === 'PARTIALLY_IMPLEMENTED' || failure.implementationStatus === 'NOT_ESTABLISHED') addBlocker(blockers, `FAILURE_POLICY_NOT_PRODUCTION_COMPLETE:${failure.failureCode}`);
  }
  if (!isRecord(spec.compensationPolicy) || !exactKeys(spec.compensationPolicy, ['strategy', 'implementationStatus', 'externalSideEffectsDeclared', 'afterCommitMismatch', 'forwardCompensatorStatus', 'notes'])
    || !isOneOf(spec.compensationPolicy.strategy, ['TURN_TRANSACTION_ROLLBACK', 'FORWARD_COMPENSATION', 'RECONCILIATION_ONLY'])
    || typeof spec.compensationPolicy.externalSideEffectsDeclared !== 'boolean'
    || !isOneOf(spec.compensationPolicy.afterCommitMismatch, ['OUTCOME_UNKNOWN', 'COMPENSATION_REQUIRED', 'HUMAN_RECOVERY_REQUIRED'])
    || !isOneOf(spec.compensationPolicy.implementationStatus, ['IMPLEMENTED', 'IMPLEMENTED_IN_SERVICE', 'PARTIALLY_IMPLEMENTED', 'NOT_ESTABLISHED'])
    || !isOneOf(spec.compensationPolicy.forwardCompensatorStatus, ['IMPLEMENTED', 'IMPLEMENTED_IN_SERVICE', 'PARTIALLY_IMPLEMENTED', 'NOT_ESTABLISHED'])
    || !Array.isArray(spec.compensationPolicy.notes) || spec.compensationPolicy.notes.some(item => !isNonEmpty(item, 2000))) addIssue(issues, 'TRANSITION_COMPENSATION_POLICY_INVALID', '补偿与恢复策略定义无效。');
  else {
    if (spec.compensationPolicy.implementationStatus === 'NOT_ESTABLISHED' || spec.compensationPolicy.implementationStatus === 'PARTIALLY_IMPLEMENTED') addBlocker(blockers, 'TRANSACTION_ROLLBACK_NOT_PRODUCTION_COMPLETE');
    if (spec.compensationPolicy.externalSideEffectsDeclared && spec.compensationPolicy.strategy === 'TURN_TRANSACTION_ROLLBACK') {
      addIssue(issues, 'TRANSITION_EXTERNAL_SIDE_EFFECT_WITH_LOCAL_ROLLBACK_ONLY', '存在外部副作用时不能只声明本地 TurnTransaction 回滚。');
    }
    if (spec.compensationPolicy.forwardCompensatorStatus === 'NOT_ESTABLISHED' || spec.compensationPolicy.forwardCompensatorStatus === 'PARTIALLY_IMPLEMENTED') addBlocker(blockers, 'FORWARD_COMPENSATOR_NOT_PRODUCTION_COMPLETE');
  }

  if (!isRecord(spec.readiness) || !exactKeys(spec.readiness, ['status', 'executable', 'blockingIssues'])
    || spec.readiness.status !== 'CANDIDATE_ONLY' || spec.readiness.executable !== false
    || !Array.isArray(spec.readiness.blockingIssues) || spec.readiness.blockingIssues.some(item => !isId(item))) {
    addIssue(issues, 'TRANSITION_READINESS_INVALID', 'Transition readiness 必须保持声明式且 executable=false。');
  }

  const valid = issues.every(issue => issue.severity !== 'error');
  if (Array.isArray(spec.readiness?.blockingIssues)) for (const code of spec.readiness.blockingIssues) {
    if (isId(code)) addBlocker(blockers, code);
  }
  if (spec.authorizationAssessment?.status === 'NOT_ESTABLISHED') addBlocker(blockers, 'AUTHORIZATION_PERMIT_GATE_NOT_ESTABLISHED');
  if (spec.readiness?.status === 'CANDIDATE_ONLY') addBlocker(blockers, 'SPECIFICATION_DECLARED_CANDIDATE_ONLY');
  const executionReadiness: 'CANDIDATE_ONLY' = 'CANDIDATE_ONLY';
  if (executionReadiness === 'CANDIDATE_ONLY') warnings.push('TransitionSpecification 只通过结构与绑定检查；尚未具备生产执行准入。');

  return {
    scope: 'TRANSITION_SPECIFICATION_STRUCTURE_AND_BINDING_ONLY',
    verdict: valid ? 'TRUE' : 'FALSE',
    valid,
    executionReadiness,
    issues,
    blockers: [...new Set(blockers)],
    warnings,
    topologicalNodeOrder,
  };
}

const ALLOWED_OUTCOME_TRANSITIONS: Readonly<Record<TransitionOutcomeStatus | 'NEW', readonly TransitionOutcomeStatus[]>> = {
  NEW: ['CANDIDATE', 'REJECTED'],
  CANDIDATE: ['REJECTED', 'APPLIED', 'OUTCOME_UNKNOWN'],
  APPLIED: ['VERIFIED_COMMITTED', 'OUTCOME_UNKNOWN', 'COMPENSATION_REQUIRED', 'ROLLED_BACK'],
  OUTCOME_UNKNOWN: ['VERIFIED_COMMITTED', 'COMPENSATION_REQUIRED', 'ROLLED_BACK'],
  COMPENSATION_REQUIRED: ['ROLLED_BACK'],
  REJECTED: [],
  VERIFIED_COMMITTED: [],
  ROLLED_BACK: [],
};

/** State-boundary check only; it does not perform execution, recovery, or readback. */
export function canTransitionOutcome(
  current: TransitionOutcomeStatus | null,
  next: TransitionOutcomeStatus,
): boolean {
  if (!['REJECTED', 'CANDIDATE', 'APPLIED', 'VERIFIED_COMMITTED', 'OUTCOME_UNKNOWN', 'COMPENSATION_REQUIRED', 'ROLLED_BACK'].includes(next)) return false;
  const validStatuses: readonly string[] = ['REJECTED', 'CANDIDATE', 'APPLIED', 'VERIFIED_COMMITTED', 'OUTCOME_UNKNOWN', 'COMPENSATION_REQUIRED', 'ROLLED_BACK'];
  if (current !== null && !validStatuses.includes(current)) return false;
  const from = current ?? 'NEW';
  return ALLOWED_OUTCOME_TRANSITIONS[from].includes(next);
}
