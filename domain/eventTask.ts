import {
  validateGoalContract,
  validateGoalContractRevision,
  type GoalContract,
  type GoalResultObservation,
  type GoalResultVerification,
  type GoalVerdict,
  verifyGoalResult,
} from './goalContract';

/**
 * V20.63 EventTask is a persistent-workflow domain contract, not a narrative
 * WorldEvent, NPC currentIntent, GameCommand, DomainEvent or Store record.
 * This module is deliberately pure: callers own persistence, trusted evidence
 * resolution, scheduling and command execution.
 */
export type EventTaskState =
  | 'DRAFT'
  | 'VALIDATING'
  | 'READY'
  | 'RUNNING'
  | 'WAITING'
  | 'BLOCKED'
  | 'REPLANNING'
  | 'COMPLETING'
  | 'COMPLETED'
  | 'PARTIALLY_COMPLETED'
  | 'FAILED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'SUSPENDED';

export type EventTaskTerminalState =
  | 'COMPLETED' | 'PARTIALLY_COMPLETED' | 'FAILED' | 'CANCELLED' | 'EXPIRED';

export type EventTaskDependencyEdge = {
  /** The source task is a prerequisite of the target task: fromEventId -> toEventId. */
  fromEventId: string;
  toEventId: string;
};

export interface EventTaskDependencyGraph {
  /** Includes this EventTask and every EventTask referenced by an edge. */
  nodeEventIds: readonly string[];
  edges: readonly EventTaskDependencyEdge[];
}

export type EventTaskWakeCondition =
  | { conditionId: string; kind: 'world_time'; atWorldTime: number }
  | { conditionId: string; kind: 'predicate'; predicateRefId: string }
  | { conditionId: string; kind: 'event_state'; eventId: string; acceptedStates: readonly EventTaskState[] };

export type EventTaskWakeMode = 'ALL' | 'ANY';
export type EventTaskResultClassification = 'SUCCESS' | 'PARTIAL_SUCCESS' | 'FAILURE';
export type EventTaskWakeEvidenceSource =
  | 'authoritative_snapshot'
  | 'authoritative_readback'
  | 'domain_event'
  | 'world_clock';

/**
 * An observation is an assertion from a trusted game adapter. This module checks
 * its declared shape and scope, but cannot authenticate the referenced record.
 */
export interface EventTaskWakeObservation {
  conditionId: string;
  verdict: GoalVerdict;
  observedAtWorldTime: number;
  evidenceRef: string;
  source: EventTaskWakeEvidenceSource;
  /** Required for predicate conditions; must match the declared predicateRefId. */
  predicateRefId?: string;
  /** Required for event_state conditions; must match the declared eventId. */
  observedEventId?: string;
  observedEventState?: EventTaskState;
}

export interface EventTaskResourceBudgetEntry {
  resourceKey: string;
  unit: string;
  maxAmount: number;
}

export interface EventTaskResultContractRef {
  goalId: string;
  goalVersion: number;
  contractPart: 'result';
}

export interface EventTask {
  schemaVersion: 1;
  eventId: string;
  /** Monotonic lifecycle revision; it is not a world or entity version. */
  eventVersion: number;
  goalId: string;
  goalVersion: number;
  parentEventId?: string;
  relatedEventIds: readonly string[];
  subjectStructureIds: readonly string[];
  targetStructureIds: readonly string[];
  eventType: string;
  currentState: EventTaskState;
  currentStepId?: string;
  completedStepIds: readonly string[];
  dependencyGraph: EventTaskDependencyGraph;
  createdAtWorldTime: number;
  updatedAtWorldTime: number;
  nextWakeupWorldTime?: number;
  wakeConditions: readonly EventTaskWakeCondition[];
  wakeConditionMode: EventTaskWakeMode;
  priority: number;
  resourceBudget: readonly EventTaskResourceBudgetEntry[];
  maxStepsPerTick: number;
  retryAfterWorldTime?: number;
  /** Number of retry starts already consumed; initial start is not counted. */
  retryCount: number;
  /** Set only while an approved retry is waiting to be revalidated and started. */
  retryPending?: boolean;
  retryReasonCode?: string;
  deadlineWorldTime?: number;
  resultContractRef: EventTaskResultContractRef;
  evidenceRefs: readonly string[];
  /** Present only while READY/RUNNING; staleness forces another validation pass. */
  validatedWorldVersion?: number;
  /** Present only while BLOCKED. */
  blockerRefs?: readonly string[];
  /** Preserves the epistemic reason for BLOCKED: FALSE, UNKNOWN or CONFLICT. */
  blockerVerdict?: Exclude<GoalVerdict, 'TRUE'>;
  /** Present only while SUSPENDED; resume always returns through VALIDATING. */
  suspendedFromState?: EventTaskState;
  /** Present for result-verified terminal states; cancel/expire have no result classification. */
  resultClassification?: EventTaskResultClassification;
  /** Present only for terminal states. */
  terminalAtWorldTime?: number;
}

export interface EventTaskDraftInput {
  eventId: string;
  goalContract: GoalContract;
  eventType: string;
  subjectStructureIds: readonly string[];
  targetStructureIds: readonly string[];
  parentEventId?: string;
  relatedEventIds?: readonly string[];
  dependencyGraph?: EventTaskDependencyGraph;
  createdAtWorldTime: number;
  priority: number;
  resourceBudget: readonly EventTaskResourceBudgetEntry[];
  maxStepsPerTick: number;
  deadlineWorldTime?: number;
  transitionId: string;
  idempotencyKey: string;
  actorRef: string;
}

export interface EventTaskValidationIssue {
  code: string;
  message: string;
  severity: 'error' | 'missing' | 'conflict';
}

export interface EventTaskValidationReport {
  scope: 'EVENT_TASK_STRUCTURE_ONLY';
  verdict: GoalVerdict;
  valid: boolean;
  issues: readonly EventTaskValidationIssue[];
  warnings: readonly string[];
}

export interface EventTaskTransitionRecord {
  schemaVersion: 1;
  transitionId: string;
  idempotencyKey: string;
  requestFingerprint: string;
  eventId: string;
  eventVersion: number;
  actionType: string;
  fromState: EventTaskState | null;
  toState: EventTaskState;
  occurredAtWorldTime: number;
  actorRef: string;
  reasonCode: string;
  evidenceRefs: readonly string[];
  resultClassification?: EventTaskResultClassification;
}

export interface EventTaskTransitionHistoryReport {
  valid: boolean;
  errors: readonly string[];
  latestEventVersion: number;
  latestState: EventTaskState | null;
}

export interface EventTaskValidationAttestation {
  /** Values must be produced by trusted domain/evidence adapters, never AI prose. */
  conditionsVerdict: GoalVerdict;
  dependenciesVerdict: GoalVerdict;
  validatedWorldVersion: number;
  evidenceRefs: readonly string[];
}

export type EventTaskAction =
  | { type: 'begin_validation' }
  | { type: 'validation_passed'; attestation: EventTaskValidationAttestation }
  | { type: 'validation_blocked'; verdict: Exclude<GoalVerdict, 'TRUE'>; blockerRefs: readonly string[] }
  | { type: 'start'; currentWorldVersion: number }
  | { type: 'advance_step'; completedStepId: string; nextStepId?: string; observedWorldVersion: number }
  | { type: 'wait'; wakeConditions: readonly EventTaskWakeCondition[]; wakeConditionMode: EventTaskWakeMode; nextWakeupWorldTime?: number; retryAfterWorldTime?: number; retryReasonCode?: string }
  | { type: 'wake'; observations: readonly EventTaskWakeObservation[] }
  | { type: 'block'; verdict: Exclude<GoalVerdict, 'TRUE'>; blockerRefs: readonly string[] }
  | { type: 'replan'; replacementGoalContract: GoalContract }
  | { type: 'begin_completion' }
  | { type: 'verify_result'; observations: readonly GoalResultObservation[] }
  | { type: 'cancel' }
  | { type: 'expire' }
  | { type: 'suspend' }
  | { type: 'resume' };

export interface EventTaskTransitionRequest {
  transitionId: string;
  idempotencyKey: string;
  occurredAtWorldTime: number;
  actorRef: string;
  reasonCode: string;
  evidenceRefs?: readonly string[];
  action: EventTaskAction;
}

export interface EventTaskTransitionContext {
  goalContract: GoalContract;
  /** Required when the task declares dependencies or parent/related references. */
  eventTasks?: readonly EventTask[];
}

export interface EventTaskTransitionResult {
  task: EventTask;
  transition: EventTaskTransitionRecord;
  idempotentReplay: boolean;
}

export interface EventTaskWakeEvaluation {
  verdict: GoalVerdict;
  satisfiedConditionIds: readonly string[];
  unresolvedConditionIds: readonly string[];
  conflictingConditionIds: readonly string[];
  evidenceRefs: readonly string[];
}

export interface EventTaskRegistryValidationReport {
  valid: boolean;
  errors: readonly string[];
  warnings: readonly string[];
  topologicalEventOrder: readonly string[];
}

export interface EventTaskTickBudgetCheck {
  allowed: boolean;
  requestedSteps: number;
  maxStepsPerTick: number;
  reason: 'WITHIN_BUDGET' | 'INVALID_REQUEST' | 'BUDGET_EXCEEDED';
}

const EVENT_TASK_STATES: readonly EventTaskState[] = [
  'DRAFT', 'VALIDATING', 'READY', 'RUNNING', 'WAITING', 'BLOCKED', 'REPLANNING',
  'COMPLETING', 'COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED', 'SUSPENDED',
];
const TERMINAL_STATES: readonly EventTaskTerminalState[] = [
  'COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED',
];
const MAX_REFS = 512;
const MAX_WAKE_CONDITIONS = 64;
const MAX_DEPENDENCY_NODES = 512;
const MAX_DEPENDENCY_EDGES = 2048;
const MAX_BUDGET_ENTRIES = 128;
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const REASON_PATTERN = /^[a-z][a-z0-9._-]{1,95}$/;
const RETRY_CODE_PATTERN = /^[A-Za-z][A-Za-z0-9._-]{1,95}$/;
const ACTION_ALLOWED_FROM: Readonly<Record<EventTaskAction['type'], readonly EventTaskState[]>> = {
  begin_validation: ['DRAFT', 'BLOCKED', 'REPLANNING'],
  validation_passed: ['VALIDATING'],
  validation_blocked: ['VALIDATING'],
  start: ['READY'],
  advance_step: ['RUNNING'],
  wait: ['READY', 'RUNNING'],
  wake: ['WAITING'],
  block: ['READY', 'RUNNING'],
  replan: ['READY', 'RUNNING', 'WAITING', 'BLOCKED', 'COMPLETING'],
  begin_completion: ['RUNNING'],
  verify_result: ['VALIDATING', 'RUNNING', 'REPLANNING', 'COMPLETING'],
  cancel: EVENT_TASK_STATES.filter(state => !TERMINAL_STATES.includes(state as EventTaskTerminalState)),
  expire: EVENT_TASK_STATES.filter(state => !TERMINAL_STATES.includes(state as EventTaskTerminalState)),
  suspend: EVENT_TASK_STATES.filter(state => !TERMINAL_STATES.includes(state as EventTaskTerminalState) && state !== 'SUSPENDED'),
  resume: ['SUSPENDED'],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const allowed = new Set(keys);
  return Reflect.ownKeys(value).every(key => typeof key === 'string' && allowed.has(key));
}

function isPlainJsonData(value: unknown, seen = new Set<object>(), depth = 0): boolean {
  if (depth > 32) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object' || seen.has(value)) return false;
  if (Array.isArray(value)) {
    if (value.length > 20_000) return false;
    const ownKeys = Reflect.ownKeys(value);
    if (ownKeys.length !== value.length + 1 || ownKeys.some(key => key !== 'length'
      && (typeof key !== 'string' || !/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length))) return false;
    seen.add(value);
    for (let index = 0; index < value.length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor || !descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')
        || !isPlainJsonData(descriptor.value, seen, depth + 1)) {
        seen.delete(value);
        return false;
      }
    }
    seen.delete(value);
    return true;
  }
  if (!isRecord(value)) return false;
  const keys = Reflect.ownKeys(value);
  if (keys.length > 20_000 || keys.some(key => typeof key !== 'string') || Object.keys(value).length !== keys.length) return false;
  seen.add(value);
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')
      || !isPlainJsonData(descriptor.value, seen, depth + 1)) {
      seen.delete(value);
      return false;
    }
  }
  seen.delete(value);
  return true;
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value) && value === value.trim();
}

function isNonEmptyText(value: unknown, maxLength = 256): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim() === value && value.length <= maxLength;
}

function isWorldTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
}

function isWorldVersion(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isGoalVerdict(value: unknown): value is GoalVerdict {
  return value === 'TRUE' || value === 'FALSE' || value === 'UNKNOWN' || value === 'CONFLICT';
}

function isTerminalState(state: EventTaskState): state is EventTaskTerminalState {
  return (TERMINAL_STATES as readonly string[]).includes(state);
}

function sortIds(values: readonly string[]): string[] {
  return [...values].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
}

function mergeIds(values: readonly string[]): string[] {
  return sortIds([...new Set(values)]);
}

function uniqueIdArray(value: unknown, label: string, issues: EventTaskValidationIssue[], max = MAX_REFS): value is readonly string[] {
  if (!Array.isArray(value) || value.length > max) {
    issues.push({ code: `${label}_INVALID`, message: `${label} 必须是长度不超过 ${max} 的数组。`, severity: 'error' });
    return false;
  }
  const initialIssueCount = issues.length;
  const seen = new Set<string>();
  for (const entry of value) {
    if (!isId(entry)) issues.push({ code: `${label}_ID_INVALID`, message: `${label} 含有无效稳定 ID。`, severity: 'error' });
    else if (seen.has(entry)) issues.push({ code: `${label}_DUPLICATE`, message: `${label} 含有重复 ID：${entry}`, severity: 'error' });
    else seen.add(entry);
  }
  return issues.length === initialIssueCount;
}

function addIssue(issues: EventTaskValidationIssue[], code: string, message: string, severity: EventTaskValidationIssue['severity'] = 'error'): void {
  issues.push({ code, message, severity });
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) as string;
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(',')}}`;
}

/** Non-cryptographic request fingerprint: idempotency comparison only, never proof/authentication. */
function fingerprintRequest(request: EventTaskTransitionRequest): string {
  const canonical = canonicalJson(request);
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let index = 0; index < canonical.length; index += 1) {
    hash ^= BigInt(canonical.charCodeAt(index));
    hash = (hash * prime) & mask;
  }
  return `fnv1a64-event-task-v1:${hash.toString(16).padStart(16, '0')}`;
}

function validateDependencyGraph(graph: unknown, eventId: string, issues: EventTaskValidationIssue[]): graph is EventTaskDependencyGraph {
  if (!isRecord(graph) || !hasOnlyKeys(graph, ['nodeEventIds', 'edges'])
    || !Array.isArray(graph.nodeEventIds) || !Array.isArray(graph.edges)
    || graph.nodeEventIds.length === 0 || graph.nodeEventIds.length > MAX_DEPENDENCY_NODES
    || graph.edges.length > MAX_DEPENDENCY_EDGES) {
    addIssue(issues, 'DEPENDENCY_GRAPH_INVALID', 'dependencyGraph 结构无效或超过上限。');
    return false;
  }
  const nodes = new Set<string>();
  for (const node of graph.nodeEventIds) {
    if (!isId(node)) addIssue(issues, 'DEPENDENCY_NODE_ID_INVALID', 'dependencyGraph 包含无效 eventId。');
    else if (nodes.has(node)) addIssue(issues, 'DEPENDENCY_NODE_DUPLICATE', `dependencyGraph 节点重复：${node}`);
    else nodes.add(node);
  }
  if (!nodes.has(eventId)) addIssue(issues, 'DEPENDENCY_SELF_NODE_MISSING', 'dependencyGraph 必须包含自身 eventId。');

  const seenEdges = new Set<string>();
  const adjacency = new Map<string, string[]>();
  for (const raw of graph.edges) {
    if (!isRecord(raw) || !hasOnlyKeys(raw, ['fromEventId', 'toEventId'])
      || !isId(raw.fromEventId) || !isId(raw.toEventId)) {
      addIssue(issues, 'DEPENDENCY_EDGE_INVALID', 'dependencyGraph 存在无效依赖边。');
      continue;
    }
    const from = raw.fromEventId as string;
    const to = raw.toEventId as string;
    const edgeKey = `${from}\u0000${to}`;
    if (!nodes.has(from) || !nodes.has(to)) addIssue(issues, 'DEPENDENCY_EDGE_DANGLING', `依赖边 ${from} -> ${to} 引用了未声明节点。`);
    if (from === to) addIssue(issues, 'DEPENDENCY_SELF_EDGE', `依赖图不能包含自环：${from}`);
    if (seenEdges.has(edgeKey)) addIssue(issues, 'DEPENDENCY_EDGE_DUPLICATE', `依赖边重复：${from} -> ${to}`);
    seenEdges.add(edgeKey);
    adjacency.set(from, [...(adjacency.get(from) || []), to]);
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (node: string): boolean => {
    if (visiting.has(node)) return false;
    if (visited.has(node)) return true;
    visiting.add(node);
    for (const next of adjacency.get(node) || []) if (!visit(next)) return false;
    visiting.delete(node);
    visited.add(node);
    return true;
  };
  for (const node of nodes) {
    if (!visit(node)) {
      addIssue(issues, 'DEPENDENCY_CYCLE', 'dependencyGraph 存在循环依赖。');
      break;
    }
  }
  return true;
}

function validateWakeConditions(value: unknown, issues: EventTaskValidationIssue[]): value is readonly EventTaskWakeCondition[] {
  if (!Array.isArray(value) || value.length > MAX_WAKE_CONDITIONS) {
    addIssue(issues, 'WAKE_CONDITIONS_INVALID', `wakeConditions 必须是长度不超过 ${MAX_WAKE_CONDITIONS} 的数组。`);
    return false;
  }
  const seen = new Set<string>();
  for (const raw of value) {
    if (!isRecord(raw) || !isId(raw.conditionId)) {
      addIssue(issues, 'WAKE_CONDITION_INVALID', 'wakeConditions 包含无效条件。');
      continue;
    }
    if (seen.has(raw.conditionId)) addIssue(issues, 'WAKE_CONDITION_DUPLICATE', `唤醒条件 ID 重复：${raw.conditionId}`);
    seen.add(raw.conditionId);
    if (raw.kind === 'world_time') {
      if (!hasOnlyKeys(raw, ['conditionId', 'kind', 'atWorldTime']) || !isWorldTime(raw.atWorldTime)) {
        addIssue(issues, 'WAKE_WORLD_TIME_INVALID', `世界时间唤醒条件 ${raw.conditionId} 无效。`);
      }
    } else if (raw.kind === 'predicate') {
      if (!hasOnlyKeys(raw, ['conditionId', 'kind', 'predicateRefId']) || !isId(raw.predicateRefId)) {
        addIssue(issues, 'WAKE_PREDICATE_INVALID', `谓词唤醒条件 ${raw.conditionId} 无效。`);
      }
    } else if (raw.kind === 'event_state') {
      if (!hasOnlyKeys(raw, ['conditionId', 'kind', 'eventId', 'acceptedStates']) || !isId(raw.eventId)
        || raw.eventId === raw.conditionId || !Array.isArray(raw.acceptedStates) || raw.acceptedStates.length === 0
        || raw.acceptedStates.some(state => !(EVENT_TASK_STATES as readonly unknown[]).includes(state))) {
        addIssue(issues, 'WAKE_EVENT_STATE_INVALID', `事件状态唤醒条件 ${raw.conditionId} 无效。`);
      } else if (new Set(raw.acceptedStates).size !== raw.acceptedStates.length) {
        addIssue(issues, 'WAKE_EVENT_STATE_DUPLICATE', `事件状态唤醒条件 ${raw.conditionId} 包含重复状态。`);
      }
    } else {
      addIssue(issues, 'WAKE_CONDITION_KIND_UNKNOWN', `唤醒条件 ${raw.conditionId} 的 kind 未注册。`);
    }
  }
  return true;
}

function validateResourceBudget(value: unknown, issues: EventTaskValidationIssue[]): value is readonly EventTaskResourceBudgetEntry[] {
  if (!Array.isArray(value) || value.length > MAX_BUDGET_ENTRIES) {
    addIssue(issues, 'RESOURCE_BUDGET_INVALID', `resourceBudget 必须是长度不超过 ${MAX_BUDGET_ENTRIES} 的数组。`);
    return false;
  }
  const keys = new Set<string>();
  for (const raw of value) {
    if (!isRecord(raw) || !hasOnlyKeys(raw, ['resourceKey', 'unit', 'maxAmount'])
      || !isId(raw.resourceKey) || !isNonEmptyText(raw.unit, 64)
      || typeof raw.maxAmount !== 'number' || !Number.isFinite(raw.maxAmount) || raw.maxAmount < 0) {
      addIssue(issues, 'RESOURCE_BUDGET_ENTRY_INVALID', 'resourceBudget 存在无效资源额度。');
      continue;
    }
    if (keys.has(raw.resourceKey)) addIssue(issues, 'RESOURCE_BUDGET_DUPLICATE', `资源额度重复：${raw.resourceKey}`);
    keys.add(raw.resourceKey);
  }
  return true;
}

function validateGoalReference(task: EventTask, goalContract: GoalContract, issues: EventTaskValidationIssue[]): void {
  if (goalContract.goalId !== task.goalId || goalContract.goalVersion !== task.goalVersion) {
    addIssue(issues, 'GOAL_CONTRACT_REFERENCE_MISMATCH', 'EventTask 必须绑定相同 goalId 和精确 goalVersion 的 GoalContract。', 'conflict');
    return;
  }
  const goalValidation = validateGoalContract(goalContract);
  if (goalValidation.verdict !== 'TRUE') {
    addIssue(issues, 'GOAL_CONTRACT_NOT_STRUCTURALLY_VALID', '绑定的 GoalContract 结构验证未通过，EventTask 不能进入可执行阶段。',
      goalValidation.verdict === 'CONFLICT' ? 'conflict' : goalValidation.verdict === 'UNKNOWN' ? 'missing' : 'error');
  }
  if (!Array.isArray(task.completedStepIds)) {
    addIssue(issues, 'COMPLETED_STEP_IDS_INVALID', 'completedStepIds 必须是数组。');
    return;
  }
  const planStepIds = new Set(goalContract.path.steps.map(step => step.stepId));
  for (const completedStepId of task.completedStepIds) {
    if (!planStepIds.has(completedStepId)) addIssue(issues, 'COMPLETED_STEP_NOT_IN_GOAL_PLAN', `completedStepId 不属于绑定 GoalContract 的执行计划：${completedStepId}`);
  }
  if (task.currentStepId && !planStepIds.has(task.currentStepId)) {
    addIssue(issues, 'CURRENT_STEP_NOT_IN_GOAL_PLAN', `currentStepId 不属于绑定 GoalContract 的执行计划：${task.currentStepId}`);
  }
  const isRunnable = task.currentState === 'READY' || task.currentState === 'RUNNING';
  if (isRunnable && task.completedStepIds.length < goalContract.path.steps.length && task.currentStepId === undefined) {
    addIssue(issues, 'RUNNABLE_WITHOUT_CURRENT_STEP', '可运行事态尚有计划步骤未完成，必须指明当前步骤。');
  }
  if (task.currentStepId && task.completedStepIds.includes(task.currentStepId)) {
    addIssue(issues, 'CURRENT_STEP_ALREADY_COMPLETED', 'currentStepId 不能同时出现在 completedStepIds。');
  }
  const completed = new Set(task.completedStepIds);
  for (const stepId of completed) {
    const prerequisites = goalContract.path.dependencyEdges.filter(edge => edge.toStepId === stepId).map(edge => edge.fromStepId);
    if (prerequisites.some(id => !completed.has(id))) addIssue(issues, 'COMPLETED_STEP_PREREQUISITE_MISSING', `已完成步骤 ${stepId} 缺少前置步骤记录。`);
  }
  if (Number.isSafeInteger(task.retryCount) && task.retryCount > goalContract.path.retryPolicy.maxAttempts) {
    addIssue(issues, 'RETRY_BUDGET_EXCEEDED', '已消耗重试次数超过绑定 GoalContract 的 retryPolicy.maxAttempts。');
  }
  if (task.retryPending === true && Number.isSafeInteger(task.retryCount)) {
    if (task.retryCount >= goalContract.path.retryPolicy.maxAttempts) addIssue(issues, 'RETRY_PENDING_BUDGET_EXCEEDED', '已无剩余重试预算，不能保留待重试项。');
    if (typeof task.retryReasonCode === 'string' && !goalContract.path.retryPolicy.retryableFailureCodes.includes(task.retryReasonCode)) {
      addIssue(issues, 'RETRY_PENDING_REASON_NOT_ALLOWED', '待重试错误代码不在 GoalContract 的 retryableFailureCodes 白名单内。');
    }
  }
  if (task.currentStepId) {
    const prerequisites = goalContract.path.dependencyEdges.filter(edge => edge.toStepId === task.currentStepId).map(edge => edge.fromStepId);
    if (prerequisites.some(id => !completed.has(id))) addIssue(issues, 'CURRENT_STEP_PREREQUISITE_MISSING', `当前步骤 ${task.currentStepId} 的前置步骤尚未完成。`);
  }
}

/** Strict structural validator. It does not resolve references or authenticate evidence. */
export function validateEventTask(value: unknown, options: { goalContract?: GoalContract } = {}): EventTaskValidationReport {
  const issues: EventTaskValidationIssue[] = [];
  const warnings: string[] = [];
  if (!isPlainJsonData(value) || !isRecord(value)) {
    return {
      scope: 'EVENT_TASK_STRUCTURE_ONLY', verdict: 'UNKNOWN', valid: false,
      issues: [{ code: 'EVENT_TASK_NOT_PLAIN_JSON', message: 'EventTask 必须是无 getter、无原型副作用的普通 JSON 数据。', severity: 'missing' }],
      warnings,
    };
  }
  const task = value as unknown as Record<string, unknown>;
  const allowedKeys = [
    'schemaVersion', 'eventId', 'eventVersion', 'goalId', 'goalVersion', 'parentEventId', 'relatedEventIds',
    'subjectStructureIds', 'targetStructureIds', 'eventType', 'currentState', 'currentStepId', 'dependencyGraph',
    'completedStepIds', 'createdAtWorldTime', 'updatedAtWorldTime', 'nextWakeupWorldTime', 'wakeConditions', 'wakeConditionMode',
    'priority', 'resourceBudget', 'maxStepsPerTick', 'retryAfterWorldTime', 'deadlineWorldTime', 'resultContractRef',
    'evidenceRefs', 'validatedWorldVersion', 'blockerRefs', 'blockerVerdict', 'suspendedFromState', 'retryCount', 'retryPending', 'retryReasonCode',
    'resultClassification', 'terminalAtWorldTime',
  ];
  if (!hasOnlyKeys(task, allowedKeys)) addIssue(issues, 'EVENT_TASK_UNKNOWN_FIELD', 'EventTask 存在未声明字段。');
  if (task.schemaVersion !== 1) addIssue(issues, 'EVENT_TASK_SCHEMA_UNSUPPORTED', 'EventTask schemaVersion 必须为 1。');
  if (!isId(task.eventId)) addIssue(issues, 'EVENT_TASK_ID_INVALID', 'eventId 必须是规范稳定 ID。');
  if (!Number.isSafeInteger(task.eventVersion) || Number(task.eventVersion) < 1) addIssue(issues, 'EVENT_TASK_VERSION_INVALID', 'eventVersion 必须是正安全整数。');
  if (!isId(task.goalId)) addIssue(issues, 'EVENT_TASK_GOAL_ID_INVALID', 'goalId 必须是规范稳定 ID。');
  if (!Number.isSafeInteger(task.goalVersion) || Number(task.goalVersion) < 1) addIssue(issues, 'EVENT_TASK_GOAL_VERSION_INVALID', 'goalVersion 必须是正安全整数。');
  if (task.parentEventId !== undefined && (!isId(task.parentEventId) || task.parentEventId === task.eventId)) {
    addIssue(issues, 'EVENT_TASK_PARENT_INVALID', 'parentEventId 无效或不能指向自身。');
  }
  uniqueIdArray(task.relatedEventIds, 'RELATED_EVENT_IDS', issues);
  uniqueIdArray(task.subjectStructureIds, 'SUBJECT_STRUCTURE_IDS', issues);
  uniqueIdArray(task.targetStructureIds, 'TARGET_STRUCTURE_IDS', issues);
  uniqueIdArray(task.evidenceRefs, 'EVIDENCE_REFS', issues);
  uniqueIdArray(task.completedStepIds, 'COMPLETED_STEP_IDS', issues, 2048);
  if (!isNonEmptyText(task.eventType, 96) || !/^[a-z][a-z0-9._-]{1,95}$/.test(String(task.eventType))) {
    addIssue(issues, 'EVENT_TYPE_INVALID', 'eventType 必须是规范的小写领域事件类型标识。');
  }
  if (!(EVENT_TASK_STATES as readonly unknown[]).includes(task.currentState)) addIssue(issues, 'EVENT_TASK_STATE_INVALID', 'currentState 不属于注册的 EventTask 状态。');
  if (task.currentStepId !== undefined && !isId(task.currentStepId)) addIssue(issues, 'EVENT_TASK_STEP_ID_INVALID', 'currentStepId 无效。');
  validateDependencyGraph(task.dependencyGraph, isId(task.eventId) ? task.eventId : 'invalid-event-id', issues);
  if (!isWorldTime(task.createdAtWorldTime) || !isWorldTime(task.updatedAtWorldTime)
    || (isWorldTime(task.createdAtWorldTime) && isWorldTime(task.updatedAtWorldTime) && task.updatedAtWorldTime < task.createdAtWorldTime)) {
    addIssue(issues, 'EVENT_TASK_TIME_INVALID', 'createdAtWorldTime / updatedAtWorldTime 必须是有效且不倒退的游戏世界时间。');
  }
  if (task.nextWakeupWorldTime !== undefined && (!isWorldTime(task.nextWakeupWorldTime)
    || (isWorldTime(task.updatedAtWorldTime) && task.nextWakeupWorldTime < task.updatedAtWorldTime))) {
    addIssue(issues, 'NEXT_WAKEUP_TIME_INVALID', 'nextWakeupWorldTime 不能早于最近一次状态更新时间。');
  }
  if (!validateWakeConditions(task.wakeConditions, issues)) { /* issue already recorded */ }
  if (Array.isArray(task.wakeConditions) && task.wakeConditions.some(condition => isRecord(condition)
    && condition.kind === 'event_state' && condition.eventId === task.eventId)) {
    addIssue(issues, 'WAKE_EVENT_STATE_SELF_REFERENCE', 'EventTask 不能以自身状态作为自己的唤醒条件。');
  }
  if (task.wakeConditionMode !== 'ALL' && task.wakeConditionMode !== 'ANY') addIssue(issues, 'WAKE_MODE_INVALID', 'wakeConditionMode 必须是 ALL 或 ANY。');
  if (typeof task.priority !== 'number' || !Number.isFinite(task.priority) || task.priority < 0 || task.priority > 100) {
    addIssue(issues, 'EVENT_TASK_PRIORITY_INVALID', 'priority 必须在 0—100 之间。');
  }
  validateResourceBudget(task.resourceBudget, issues);
  if (!Number.isSafeInteger(task.maxStepsPerTick) || Number(task.maxStepsPerTick) < 1 || Number(task.maxStepsPerTick) > 10_000) {
    addIssue(issues, 'MAX_STEPS_PER_TICK_INVALID', 'maxStepsPerTick 必须是 1—10000 的正安全整数。');
  }
  if (!Number.isSafeInteger(task.retryCount) || Number(task.retryCount) < 0) {
    addIssue(issues, 'RETRY_COUNT_INVALID', 'retryCount 必须是非负安全整数。');
  }
  if (task.retryPending !== undefined && typeof task.retryPending !== 'boolean') addIssue(issues, 'RETRY_PENDING_INVALID', 'retryPending 必须是布尔值。');
  if (task.retryReasonCode !== undefined && !RETRY_CODE_PATTERN.test(String(task.retryReasonCode))) addIssue(issues, 'RETRY_REASON_CODE_INVALID', 'retryReasonCode 必须是规范错误代码。');
  if (task.retryPending === true && (!task.retryReasonCode || !['WAITING', 'VALIDATING', 'READY', 'SUSPENDED'].includes(String(task.currentState)))) {
    addIssue(issues, 'RETRY_PENDING_STATE_INVALID', 'retryPending 必须保留在等待、重新验证、待启动或暂停状态，并记录错误代码。');
  }
  if (task.retryPending !== true && task.retryReasonCode !== undefined) addIssue(issues, 'RETRY_REASON_WITHOUT_PENDING_RETRY', '未挂起重试时不能保留 retryReasonCode。');
  if (task.retryAfterWorldTime !== undefined && task.retryPending !== true) addIssue(issues, 'RETRY_AFTER_WITHOUT_PENDING_RETRY', 'retryAfterWorldTime 必须绑定一个已声明的待重试项。');
  if (task.retryAfterWorldTime !== undefined && (!isWorldTime(task.retryAfterWorldTime)
    || (isWorldTime(task.updatedAtWorldTime) && task.retryAfterWorldTime < task.updatedAtWorldTime))) {
    addIssue(issues, 'RETRY_AFTER_INVALID', 'retryAfterWorldTime 不能早于最近一次状态更新时间。');
  }
  if (task.deadlineWorldTime !== undefined && (!isWorldTime(task.deadlineWorldTime)
    || (isWorldTime(task.createdAtWorldTime) && task.deadlineWorldTime < task.createdAtWorldTime))) {
    addIssue(issues, 'DEADLINE_INVALID', 'deadlineWorldTime 不能早于事态创建时间。');
  }
  if (!isRecord(task.resultContractRef) || !hasOnlyKeys(task.resultContractRef, ['goalId', 'goalVersion', 'contractPart'])
    || task.resultContractRef.goalId !== task.goalId || task.resultContractRef.goalVersion !== task.goalVersion
    || task.resultContractRef.contractPart !== 'result') {
    addIssue(issues, 'RESULT_CONTRACT_REFERENCE_INVALID', 'resultContractRef 必须精确指向本 EventTask 绑定的 GoalContract.result。', 'conflict');
  }
  if (task.validatedWorldVersion !== undefined && !isWorldVersion(task.validatedWorldVersion)) {
    addIssue(issues, 'VALIDATED_WORLD_VERSION_INVALID', 'validatedWorldVersion 必须是非负安全整数。');
  }
  if (task.blockerRefs !== undefined) uniqueIdArray(task.blockerRefs, 'BLOCKER_REFS', issues);
  if (task.suspendedFromState !== undefined && !(EVENT_TASK_STATES as readonly unknown[]).includes(task.suspendedFromState)) {
    addIssue(issues, 'SUSPENDED_FROM_STATE_INVALID', 'suspendedFromState 不是有效 EventTask 状态。');
  }
  if (task.resultClassification !== undefined && !['SUCCESS', 'PARTIAL_SUCCESS', 'FAILURE'].includes(String(task.resultClassification))) {
    addIssue(issues, 'RESULT_CLASSIFICATION_INVALID', 'resultClassification 只允许 SUCCESS/PARTIAL_SUCCESS/FAILURE。');
  }
  if (task.terminalAtWorldTime !== undefined && !isWorldTime(task.terminalAtWorldTime)) {
    addIssue(issues, 'TERMINAL_TIME_INVALID', 'terminalAtWorldTime 必须是有效世界时间。');
  }

  const state = task.currentState as EventTaskState;
  if (EVENT_TASK_STATES.includes(state)) {
    const isWaiting = state === 'WAITING';
    const isBlocked = state === 'BLOCKED';
    const isSuspended = state === 'SUSPENDED';
    const isTerminal = isTerminalState(state);
    const isRunnable = state === 'READY' || state === 'RUNNING';
    if (isWaiting && (!Array.isArray(task.wakeConditions) || task.wakeConditions.length === 0)
      && task.nextWakeupWorldTime === undefined && task.retryAfterWorldTime === undefined) {
      addIssue(issues, 'WAITING_WITHOUT_WAKE_TRIGGER', 'WAITING 必须声明 wakeConditions 或 nextWakeupWorldTime，不能形成永久沉默等待。');
    }
    if (!isWaiting && (Array.isArray(task.wakeConditions) && task.wakeConditions.length > 0 || task.nextWakeupWorldTime !== undefined || task.retryAfterWorldTime !== undefined)) {
      addIssue(issues, 'WAKE_FIELDS_OUTSIDE_WAITING', '唤醒时间、条件和 retryAfter 只能存在于 WAITING 状态。');
    }
    if (isBlocked && (!Array.isArray(task.blockerRefs) || task.blockerRefs.length === 0)) {
      addIssue(issues, 'BLOCKED_WITHOUT_BLOCKERS', 'BLOCKED 必须记录至少一个稳定 blockerRef。');
    }
    if (isBlocked && !['FALSE', 'UNKNOWN', 'CONFLICT'].includes(String(task.blockerVerdict))) {
      addIssue(issues, 'BLOCKED_VERDICT_MISSING', 'BLOCKED 必须保留 FALSE/UNKNOWN/CONFLICT 之一，不得折叠为布尔状态。');
    }
    if (!isBlocked && task.blockerRefs !== undefined) addIssue(issues, 'BLOCKER_REFS_OUTSIDE_BLOCKED', 'blockerRefs 只能存在于 BLOCKED 状态。');
    if (!isBlocked && task.blockerVerdict !== undefined) addIssue(issues, 'BLOCKER_VERDICT_OUTSIDE_BLOCKED', 'blockerVerdict 只能存在于 BLOCKED 状态。');
    if (isSuspended && (!task.suspendedFromState || !(EVENT_TASK_STATES as readonly unknown[]).includes(task.suspendedFromState) || task.suspendedFromState === 'SUSPENDED' || isTerminalState(task.suspendedFromState as EventTaskState))) {
      addIssue(issues, 'SUSPENDED_ORIGIN_MISSING', 'SUSPENDED 必须保留暂停前的非终态。');
    }
    if (!isSuspended && task.suspendedFromState !== undefined) addIssue(issues, 'SUSPENDED_ORIGIN_OUTSIDE_SUSPENDED', 'suspendedFromState 只能存在于 SUSPENDED 状态。');
    if (isRunnable && !isWorldVersion(task.validatedWorldVersion)) addIssue(issues, 'RUNNABLE_WITHOUT_VALIDATION_VERSION', 'READY/RUNNING 必须绑定通过验证时的 worldVersion。');
    if (!isRunnable && task.validatedWorldVersion !== undefined) addIssue(issues, 'STALE_VALIDATION_VERSION_RETAINED', '离开 READY/RUNNING 后必须清除 validatedWorldVersion。');
    if (isTerminal && task.terminalAtWorldTime === undefined) addIssue(issues, 'TERMINAL_TIME_MISSING', '终态必须记录 terminalAtWorldTime。');
    if (!isTerminal && task.terminalAtWorldTime !== undefined) addIssue(issues, 'TERMINAL_TIME_ON_NONTERMINAL', '非终态不能带有 terminalAtWorldTime。');
    const expectedClassification = state === 'COMPLETED' ? 'SUCCESS'
      : state === 'PARTIALLY_COMPLETED' ? 'PARTIAL_SUCCESS'
      : state === 'FAILED' ? 'FAILURE' : undefined;
    if (expectedClassification && task.resultClassification !== expectedClassification) addIssue(issues, 'TERMINAL_RESULT_CLASSIFICATION_MISMATCH', 'SUCCESS/PARTIAL_SUCCESS/FAILED 终态必须保留对应 ResultContract 验收分类。');
    if (expectedClassification && (!Array.isArray(task.evidenceRefs) || task.evidenceRefs.length === 0)) {
      addIssue(issues, 'TERMINAL_RESULT_EVIDENCE_MISSING', '结果验收终态必须保留非空证据引用。');
    }
    if (!expectedClassification && task.resultClassification !== undefined) addIssue(issues, 'RESULT_CLASSIFICATION_ON_NON_RESULT_TERMINAL', '取消/过期/非终态不能伪造结果验收分类。');
  }

  if (options.goalContract) {
    if (isId(task.eventId) && isId(task.goalId) && Number.isSafeInteger(task.goalVersion)) {
      validateGoalReference(value as unknown as EventTask, options.goalContract, issues);
    }
  } else {
    warnings.push('未提供 GoalContract 解析上下文；本报告只覆盖 EventTask 自身结构，不代表目标契约已解析。');
  }

  const conflict = issues.some(issue => issue.severity === 'conflict');
  const error = issues.some(issue => issue.severity === 'error');
  const missing = issues.some(issue => issue.severity === 'missing');
  const verdict: GoalVerdict = conflict ? 'CONFLICT' : error ? 'FALSE' : missing ? 'UNKNOWN' : 'TRUE';
  return { scope: 'EVENT_TASK_STRUCTURE_ONLY', verdict, valid: verdict === 'TRUE', issues, warnings };
}

/**
 * Returns an immutable GoalContract copy carrying the V20.62 structural-validation marker.
 * This does not validate live conditions, permissions, evidence provenance or execution readiness.
 */
export function markGoalContractStructurallyValidated(contract: GoalContract): GoalContract {
  const report = validateGoalContract(contract);
  if (report.verdict !== 'TRUE') throw new Error(`GOAL_CONTRACT_STRUCTURE_NOT_VALID:${report.verdict}`);
  return { ...contract, status: 'validated' };
}

function makeTransitionRecord(input: {
  transitionId: string;
  idempotencyKey: string;
  requestFingerprint: string;
  eventId: string;
  eventVersion: number;
  actionType: string;
  fromState: EventTaskState | null;
  toState: EventTaskState;
  occurredAtWorldTime: number;
  actorRef: string;
  reasonCode: string;
  evidenceRefs: readonly string[];
  resultClassification?: EventTaskResultClassification;
}): EventTaskTransitionRecord {
  return {
    schemaVersion: 1,
    ...input,
    evidenceRefs: sortIds(input.evidenceRefs),
  };
}

/**
 * Creates only the EventTask draft plus its initial lifecycle record. It does not
 * create a GameCommand, mutate a Store, reserve resources or change WorldEvent.
 */
export function createEventTaskDraft(input: EventTaskDraftInput): { task: EventTask; transition: EventTaskTransitionRecord } {
  if (!isPlainJsonData(input)) throw new Error('EventTask draft input 必须是普通 JSON 数据，禁止 getter/accessor。');
  const allowedInputKeys = ['eventId', 'goalContract', 'eventType', 'subjectStructureIds', 'targetStructureIds', 'parentEventId',
    'relatedEventIds', 'dependencyGraph', 'createdAtWorldTime', 'priority', 'resourceBudget', 'maxStepsPerTick',
    'deadlineWorldTime', 'transitionId', 'idempotencyKey', 'actorRef'];
  if (!hasOnlyKeys(input as unknown as Record<string, unknown>, allowedInputKeys)
    || !isId(input.eventId) || !isId(input.transitionId) || !isId(input.idempotencyKey) || !isId(input.actorRef)
    || !isNonEmptyText(input.eventType, 96)
    || !isWorldTime(input.createdAtWorldTime)) {
    throw new Error('EventTask draft input 缺少有效身份、时间、类型或 GoalContract。');
  }
  const goalReport = validateGoalContract(input.goalContract);
  if (goalReport.verdict !== 'TRUE') throw new Error('不能为结构验证未通过的 GoalContract 建立 EventTask。');
  if (!Number.isSafeInteger(input.goalContract.goalVersion) || input.goalContract.goalVersion < 1) throw new Error('GoalContract goalVersion 无效。');
  if (input.parentEventId !== undefined && (!isId(input.parentEventId) || input.parentEventId === input.eventId)) throw new Error('EventTask parentEventId 无效。');
  if (!Array.isArray(input.subjectStructureIds) || !Array.isArray(input.targetStructureIds)
    || !Array.isArray(input.resourceBudget)
    || (input.relatedEventIds !== undefined && !Array.isArray(input.relatedEventIds))) {
    throw new Error('EventTask 结构对象引用、关联事件和资源预算必须是数组。');
  }
  const graph = input.dependencyGraph === undefined
    ? { nodeEventIds: [input.eventId], edges: [] }
    : input.dependencyGraph;
  const graphIssues: EventTaskValidationIssue[] = [];
  if (!validateDependencyGraph(graph, input.eventId, graphIssues) || graphIssues.length > 0) {
    throw new Error(`EventTask dependencyGraph 无效：${graphIssues.map(issue => issue.code).join(',')}`);
  }
  const budgetIssues: EventTaskValidationIssue[] = [];
  validateResourceBudget(input.resourceBudget, budgetIssues);
  if (budgetIssues.length > 0) throw new Error(`EventTask resourceBudget 无效：${budgetIssues.map(issue => issue.code).join(',')}`);
  const goalStructure = validateGoalContract(input.goalContract);
  const firstStepId = goalStructure.topologicalStepOrder[0];
  const task: EventTask = {
    schemaVersion: 1,
    eventId: input.eventId,
    eventVersion: 1,
    goalId: input.goalContract.goalId,
    goalVersion: input.goalContract.goalVersion,
    ...(input.parentEventId ? { parentEventId: input.parentEventId } : {}),
    relatedEventIds: sortIds(input.relatedEventIds || []),
    subjectStructureIds: sortIds(input.subjectStructureIds),
    targetStructureIds: sortIds(input.targetStructureIds),
    eventType: input.eventType.trim(),
    currentState: 'DRAFT',
    ...(firstStepId ? { currentStepId: firstStepId } : {}),
    completedStepIds: [],
    dependencyGraph: {
      nodeEventIds: sortIds(graph.nodeEventIds),
      edges: graph.edges.map(edge => ({ fromEventId: edge.fromEventId, toEventId: edge.toEventId }))
        .sort((a, b) => a.fromEventId.localeCompare(b.fromEventId) || a.toEventId.localeCompare(b.toEventId)),
    },
    createdAtWorldTime: input.createdAtWorldTime,
    updatedAtWorldTime: input.createdAtWorldTime,
    wakeConditions: [],
    wakeConditionMode: 'ANY',
    priority: input.priority,
    resourceBudget: input.resourceBudget.map(row => ({ ...row })).sort((a, b) => a.resourceKey.localeCompare(b.resourceKey)),
    maxStepsPerTick: input.maxStepsPerTick,
    retryCount: 0,
    ...(input.deadlineWorldTime !== undefined ? { deadlineWorldTime: input.deadlineWorldTime } : {}),
    resultContractRef: { goalId: input.goalContract.goalId, goalVersion: input.goalContract.goalVersion, contractPart: 'result' },
    evidenceRefs: [],
  };
  const report = validateEventTask(task, { goalContract: input.goalContract });
  if (!report.valid) throw new Error(`EventTask draft 无效：${report.issues.map(issue => issue.code).join(', ')}`);
  const transition = makeTransitionRecord({
    transitionId: input.transitionId,
    idempotencyKey: input.idempotencyKey,
    requestFingerprint: `event-task-create-v1:${input.eventId}:${input.goalContract.goalId}:${input.goalContract.goalVersion}:${input.createdAtWorldTime}`,
    eventId: task.eventId,
    eventVersion: 1,
    actionType: 'create',
    fromState: null,
    toState: 'DRAFT',
    occurredAtWorldTime: input.createdAtWorldTime,
    actorRef: input.actorRef,
    reasonCode: 'event_task.created',
    evidenceRefs: [],
  });
  return { task, transition };
}

/** Checks a bounded world-tick allowance; actual step execution remains a later scheduler responsibility. */
export function checkEventTaskTickBudget(task: Pick<EventTask, 'maxStepsPerTick'>, requestedSteps: number): EventTaskTickBudgetCheck {
  const validTask = isPlainJsonData(task) && isRecord(task)
    && Number.isSafeInteger(task.maxStepsPerTick) && Number(task.maxStepsPerTick) >= 1 && Number(task.maxStepsPerTick) <= 10_000;
  const maxStepsPerTick = validTask ? Number(task.maxStepsPerTick) : 0;
  if (!validTask || !Number.isSafeInteger(requestedSteps) || requestedSteps < 0) {
    return { allowed: false, requestedSteps: Number.isSafeInteger(requestedSteps) ? requestedSteps : 0,
      maxStepsPerTick, reason: 'INVALID_REQUEST' };
  }
  if (requestedSteps > maxStepsPerTick) {
    return { allowed: false, requestedSteps, maxStepsPerTick, reason: 'BUDGET_EXCEEDED' };
  }
  return { allowed: true, requestedSteps, maxStepsPerTick, reason: 'WITHIN_BUDGET' };
}

function evaluateSingleWakeCondition(
  condition: EventTaskWakeCondition,
  nowWorldTime: number,
  observation?: EventTaskWakeObservation,
): { verdict: GoalVerdict; evidenceRef?: string } {
  if (condition.kind === 'world_time') {
    return { verdict: nowWorldTime >= condition.atWorldTime ? 'TRUE' : 'FALSE' };
  }
  if (!observation || observation.conditionId !== condition.conditionId
    || !isWorldTime(observation.observedAtWorldTime) || observation.observedAtWorldTime > nowWorldTime
    || !isNonEmptyText(observation.evidenceRef, 512)
    || !['authoritative_snapshot', 'authoritative_readback', 'domain_event', 'world_clock'].includes(observation.source)
    || !isGoalVerdict(observation.verdict)
    || (observation.observedEventState !== undefined && !EVENT_TASK_STATES.includes(observation.observedEventState))) return { verdict: 'UNKNOWN' };
  if (condition.kind === 'event_state') {
    if (observation.observedEventId !== condition.eventId
      || (observation.source !== 'domain_event' && observation.source !== 'authoritative_readback')
      || !observation.observedEventState || !EVENT_TASK_STATES.includes(observation.observedEventState)) {
      return { verdict: 'UNKNOWN' };
    }
    const matches = condition.acceptedStates.includes(observation.observedEventState);
    if ((matches && observation.verdict === 'FALSE') || (!matches && observation.verdict === 'TRUE')) {
      return { verdict: 'CONFLICT', evidenceRef: observation.evidenceRef };
    }
    if (observation.verdict !== 'TRUE' && observation.verdict !== 'FALSE') {
      return { verdict: observation.verdict, evidenceRef: observation.evidenceRef };
    }
    return { verdict: matches ? 'TRUE' : 'FALSE', evidenceRef: observation.evidenceRef };
  }
  if (condition.kind === 'predicate' && (observation.source === 'world_clock'
    || observation.predicateRefId !== condition.predicateRefId || observation.observedEventState !== undefined
    || observation.observedEventId !== undefined)) return { verdict: 'UNKNOWN' };
  return { verdict: observation.verdict, evidenceRef: observation.evidenceRef };
}

/** Evaluates only declared wake conditions; missing/conflicting evidence never wakes a task. */
export function evaluateEventTaskWake(
  task: Pick<EventTask, 'wakeConditions' | 'wakeConditionMode' | 'retryAfterWorldTime' | 'nextWakeupWorldTime'>,
  nowWorldTime: number,
  observations: readonly EventTaskWakeObservation[],
): EventTaskWakeEvaluation {
  const validTask = isPlainJsonData(task) && isRecord(task)
    && Array.isArray(task.wakeConditions)
    && (task.wakeConditionMode === 'ALL' || task.wakeConditionMode === 'ANY')
    && (task.retryAfterWorldTime === undefined || isWorldTime(task.retryAfterWorldTime))
    && (task.nextWakeupWorldTime === undefined || isWorldTime(task.nextWakeupWorldTime));
  const wakeIssues: EventTaskValidationIssue[] = [];
  if (validTask) validateWakeConditions(task.wakeConditions, wakeIssues);
  if (!validTask || wakeIssues.length > 0 || !isWorldTime(nowWorldTime)
    || !Array.isArray(observations) || observations.length > MAX_WAKE_CONDITIONS || !isPlainJsonData(observations)) {
    return { verdict: 'UNKNOWN', satisfiedConditionIds: [], unresolvedConditionIds: ['INVALID_WAKE_INPUT'], conflictingConditionIds: [], evidenceRefs: [] };
  }
  if (task.retryAfterWorldTime !== undefined && nowWorldTime < task.retryAfterWorldTime) {
    return { verdict: 'FALSE', satisfiedConditionIds: [], unresolvedConditionIds: [], conflictingConditionIds: [], evidenceRefs: [] };
  }
  const observationMap = new Map<string, EventTaskWakeObservation>();
  const declaredConditionIds = new Set(task.wakeConditions.map(condition => condition.conditionId));
  for (const row of observations) {
    if (!isRecord(row) || !isId(row.conditionId) || observationMap.has(row.conditionId)
      || !hasOnlyKeys(row, ['conditionId', 'verdict', 'observedAtWorldTime', 'evidenceRef', 'source', 'predicateRefId', 'observedEventId', 'observedEventState'])) {
      return { verdict: 'UNKNOWN', satisfiedConditionIds: [], unresolvedConditionIds: ['DUPLICATE_OR_INVALID_WAKE_OBSERVATION'], conflictingConditionIds: [], evidenceRefs: [] };
    }
    if (!declaredConditionIds.has(row.conditionId)) {
      return { verdict: 'UNKNOWN', satisfiedConditionIds: [], unresolvedConditionIds: ['UNDECLARED_WAKE_OBSERVATION'], conflictingConditionIds: [], evidenceRefs: [] };
    }
    observationMap.set(row.conditionId, row as unknown as EventTaskWakeObservation);
  }
  if (task.wakeConditions.length === 0) {
    const dueTimes = [task.nextWakeupWorldTime, task.retryAfterWorldTime].filter((value): value is number => value !== undefined);
    const due = dueTimes.length > 0 && dueTimes.every(value => nowWorldTime >= value);
    return { verdict: due ? 'TRUE' : 'FALSE', satisfiedConditionIds: due ? ['WORLD_TIME_WAKE'] : [], unresolvedConditionIds: [], conflictingConditionIds: [], evidenceRefs: [] };
  }
  const worldTimeConditionObserved = task.wakeConditions.some(condition => condition.kind === 'world_time'
    && observationMap.has(condition.conditionId));
  if (worldTimeConditionObserved) return { verdict: 'UNKNOWN', satisfiedConditionIds: [],
    unresolvedConditionIds: ['WORLD_TIME_CONDITION_MUST_USE_WORLD_CLOCK'], conflictingConditionIds: [], evidenceRefs: [] };
  const evaluated = task.wakeConditions.map(condition => ({
    conditionId: condition.conditionId,
    ...evaluateSingleWakeCondition(condition, nowWorldTime, observationMap.get(condition.conditionId)),
  }));
  const satisfied = evaluated.filter(row => row.verdict === 'TRUE');
  const unresolved = evaluated.filter(row => row.verdict === 'UNKNOWN');
  const conflicting = evaluated.filter(row => row.verdict === 'CONFLICT');
  let verdict: GoalVerdict;
  if (task.wakeConditionMode === 'ALL') {
    verdict = conflicting.length ? 'CONFLICT'
      : satisfied.length === evaluated.length ? 'TRUE'
      : unresolved.length ? 'UNKNOWN' : 'FALSE';
  } else {
    verdict = conflicting.length ? 'CONFLICT'
      : satisfied.length ? 'TRUE'
      : unresolved.length ? 'UNKNOWN' : 'FALSE';
  }
  return {
    verdict,
    satisfiedConditionIds: satisfied.map(row => row.conditionId),
    unresolvedConditionIds: unresolved.map(row => row.conditionId),
    conflictingConditionIds: conflicting.map(row => row.conditionId),
    evidenceRefs: mergeIds(evaluated.flatMap(row => row.evidenceRef ? [row.evidenceRef] : [])),
  };
}

/** Validates a whole in-memory EventTask registry, including parent, dependency and resource-budget boundaries. */
export function validateEventTaskRegistry(tasks: readonly EventTask[]): EventTaskRegistryValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const byId = new Map<string, EventTask>();
  if (!Array.isArray(tasks) || !isPlainJsonData(tasks) || tasks.length > 20_000) {
    return { valid: false, errors: ['EVENT_TASK_REGISTRY_INVALID'], warnings, topologicalEventOrder: [] };
  }
  if (tasks.length > 0) warnings.push('注册表校验只覆盖 EventTask 自身结构、父子/依赖关系和预算；未解析各任务 GoalContract，也不认证证据来源。');
  for (const rawTask of tasks as readonly unknown[]) {
    const report = validateEventTask(rawTask);
    if (!report.valid) {
      const safeId = isRecord(rawTask) && isId(rawTask.eventId) ? rawTask.eventId : 'unknown';
      errors.push(...report.issues.map(issue => `${safeId}:${issue.code}`));
      continue;
    }
    const task = rawTask as EventTask;
    if (byId.has(task.eventId)) errors.push(`DUPLICATE_EVENT_ID:${task.eventId}`);
    else byId.set(task.eventId, task);
  }
  const parents = new Map<string, string>();
  const adjacency = new Map<string, string[]>();
  const inDegree = new Map<string, number>([...byId.keys()].map(id => [id, 0]));
  for (const task of byId.values()) {
    if (task.parentEventId) {
      if (!byId.has(task.parentEventId)) errors.push(`PARENT_EVENT_MISSING:${task.eventId}:${task.parentEventId}`);
      else parents.set(task.eventId, task.parentEventId);
    }
    for (const relatedId of task.relatedEventIds) if (!byId.has(relatedId)) errors.push(`RELATED_EVENT_MISSING:${task.eventId}:${relatedId}`);
    for (const nodeId of task.dependencyGraph.nodeEventIds) if (!byId.has(nodeId)) errors.push(`DEPENDENCY_NODE_MISSING:${task.eventId}:${nodeId}`);
    for (const edge of task.dependencyGraph.edges) {
      if (!byId.has(edge.fromEventId) || !byId.has(edge.toEventId)) {
        errors.push(`DEPENDENCY_EVENT_MISSING:${task.eventId}:${edge.fromEventId}:${edge.toEventId}`);
        continue;
      }
      adjacency.set(edge.fromEventId, [...(adjacency.get(edge.fromEventId) || []), edge.toEventId]);
      inDegree.set(edge.toEventId, (inDegree.get(edge.toEventId) || 0) + 1);
    }
  }

  // Parent links and dependency edges are separate graphs; validate both iteratively
  // so a long but valid registry cannot overflow the JavaScript call stack.
  const parentVisit = new Map<string, 0 | 1 | 2>();
  for (const startId of byId.keys()) {
    if (parentVisit.get(startId) === 2) continue;
    const path: string[] = [];
    let cursor: string | undefined = startId;
    while (cursor && parentVisit.get(cursor) === undefined) {
      parentVisit.set(cursor, 1);
      path.push(cursor);
      cursor = parents.get(cursor);
    }
    if (cursor && parentVisit.get(cursor) === 1) errors.push(`PARENT_CYCLE:${startId}`);
    for (const id of path) parentVisit.set(id, 2);
  }

  // Kahn's algorithm provides a bounded, non-recursive topological ordering.
  const ready = [...byId.keys()].filter(id => (inDegree.get(id) || 0) === 0).sort();
  const topologicalEventOrder: string[] = [];
  for (let index = 0; index < ready.length; index += 1) {
    const id = ready[index];
    topologicalEventOrder.push(id);
    for (const next of (adjacency.get(id) || []).slice().sort()) {
      const degree = (inDegree.get(next) || 0) - 1;
      inDegree.set(next, degree);
      if (degree === 0) ready.push(next);
    }
  }
  if (topologicalEventOrder.length !== byId.size) errors.push('EVENT_TASK_REGISTRY_DEPENDENCY_CYCLE');

  // A terminal parent cannot leave an active child EventTask orphaned.
  for (const task of byId.values()) if (isTerminalState(task.currentState)) {
    const activeChildren = [...byId.values()].filter(child => child.parentEventId === task.eventId && !isTerminalState(child.currentState));
    if (activeChildren.length) errors.push(`PARENT_TERMINAL_WITH_ACTIVE_CHILD:${task.eventId}:${activeChildren.map(child => child.eventId).sort().join(',')}`);
  }

  // Sibling child allocations must fit inside the parent's total envelope.
  const childrenByParent = new Map<string, EventTask[]>();
  for (const task of byId.values()) if (task.parentEventId && byId.has(task.parentEventId)) {
    childrenByParent.set(task.parentEventId, [...(childrenByParent.get(task.parentEventId) || []), task]);
  }
  for (const [parentId, children] of childrenByParent) {
    const parentBudget = new Map(byId.get(parentId)!.resourceBudget.map(row => [row.resourceKey, row]));
    const totals = new Map<string, { amount: number; unit: string }>();
    for (const child of children) for (const row of child.resourceBudget) {
      const parentRow = parentBudget.get(row.resourceKey);
      if (!parentRow) {
        if (row.maxAmount > 0) errors.push(`CHILD_RESOURCE_NOT_BUDGETED:${parentId}:${child.eventId}:${row.resourceKey}`);
        continue;
      }
      if (parentRow.unit !== row.unit) errors.push(`CHILD_RESOURCE_UNIT_MISMATCH:${parentId}:${child.eventId}:${row.resourceKey}`);
      const total = totals.get(row.resourceKey) || { amount: 0, unit: row.unit };
      total.amount += row.maxAmount;
      totals.set(row.resourceKey, total);
      if (!Number.isFinite(total.amount)) errors.push(`CHILD_RESOURCE_TOTAL_OVERFLOW:${parentId}:${row.resourceKey}`);
    }
    for (const [resourceKey, total] of totals) {
      const cap = parentBudget.get(resourceKey);
      if (cap && total.amount > cap.maxAmount) errors.push(`CHILD_RESOURCE_BUDGET_EXCEEDED:${parentId}:${resourceKey}`);
    }
  }

  return { valid: errors.length === 0, errors, warnings, topologicalEventOrder };
}

function verifyResultForTerminalState(
  contract: GoalContract,
  observations: readonly GoalResultObservation[],
): { terminalState: EventTaskTerminalState; classification: EventTaskResultClassification; verification: GoalResultVerification } {
  // The caller supplies evidence observations, not a pre-labelled SUCCESS/FAILURE verdict.
  // V20.62's ResultContract evaluator determines the classification; source authenticity
  // remains the responsibility of the trusted adapter added in V20.65.
  const verification = verifyGoalResult(contract, observations);
  if (verification.verdict !== 'TRUE' || verification.missingEvidenceIds.length > 0
    || verification.contradictoryPredicateRefs.length > 0 || verification.evidenceRefs.length === 0) {
    throw new Error(`RESULT_EVIDENCE_NOT_CLOSED:${verification.verdict}:${verification.classification}`);
  }
  if (verification.classification === 'SUCCESS') return { terminalState: 'COMPLETED', classification: 'SUCCESS', verification };
  if (verification.classification === 'PARTIAL_SUCCESS') return { terminalState: 'PARTIALLY_COMPLETED', classification: 'PARTIAL_SUCCESS', verification };
  if (verification.classification === 'FAILURE') return { terminalState: 'FAILED', classification: 'FAILURE', verification };
  throw new Error('RESULT_NOT_TERMINAL');
}

function assertCurrentTaskInRegistry(task: EventTask, registry: readonly EventTask[]): Map<string, EventTask> {
  const report = validateEventTaskRegistry(registry);
  if (!report.valid) throw new Error(`EVENT_TASK_REGISTRY_INVALID:${report.errors.join(',')}`);
  const byId = new Map(registry.map(row => [row.eventId, row]));
  const registered = byId.get(task.eventId);
  if (!registered || registered.eventVersion !== task.eventVersion || canonicalJson(registered) !== canonicalJson(task)) {
    throw new Error('EVENT_TASK_REGISTRY_SNAPSHOT_STALE');
  }
  return byId;
}

function assertNoActiveChildren(task: EventTask, registry: readonly EventTask[]): void {
  const byId = assertCurrentTaskInRegistry(task, registry);
  const activeChildren = [...byId.values()].filter(child => child.parentEventId === task.eventId && !isTerminalState(child.currentState));
  if (activeChildren.length) throw new Error(`EVENT_TASK_CHILDREN_ACTIVE:${activeChildren.map(child => child.eventId).sort().join(',')}`);
}

function assertRequiredDependenciesCompleted(task: EventTask, registry: readonly EventTask[]): void {
  if (task.dependencyGraph.edges.length === 0) return;
  const byId = assertCurrentTaskInRegistry(task, registry);
  const prerequisites = task.dependencyGraph.edges.filter(edge => edge.toEventId === task.eventId).map(edge => edge.fromEventId);
  const incomplete = prerequisites.filter(id => byId.get(id)?.currentState !== 'COMPLETED');
  if (incomplete.length) throw new Error(`EVENT_TASK_DEPENDENCIES_INCOMPLETE:${incomplete.join(',')}`);
}

/**
 * Deterministic lifecycle transition. The caller must persist the returned task
 * and append the returned transition in one future authoritative transaction.
 * No game state or external service is mutated here.
 */
export function transitionEventTask(
  task: EventTask,
  request: EventTaskTransitionRequest,
  history: readonly EventTaskTransitionRecord[],
  context: EventTaskTransitionContext,
): EventTaskTransitionResult {
  if (!isPlainJsonData(task) || !isPlainJsonData(request) || !isPlainJsonData(history)
    || !isPlainJsonData(context) || !isRecord(context) || !hasOnlyKeys(context, ['goalContract', 'eventTasks'])
    || !isRecord(request) || !hasOnlyKeys(request, ['transitionId', 'idempotencyKey', 'occurredAtWorldTime', 'actorRef', 'reasonCode', 'evidenceRefs', 'action'])
    || !isRecord(request.action) || !context.goalContract) throw new Error('EVENT_TASK_TRANSITION_NON_JSON_INPUT');
  const actionKeySets: Record<EventTaskAction['type'], readonly string[]> = {
    begin_validation: ['type'],
    validation_passed: ['type', 'attestation'],
    validation_blocked: ['type', 'verdict', 'blockerRefs'],
    start: ['type', 'currentWorldVersion'],
    advance_step: ['type', 'completedStepId', 'nextStepId', 'observedWorldVersion'],
    wait: ['type', 'wakeConditions', 'wakeConditionMode', 'nextWakeupWorldTime', 'retryAfterWorldTime', 'retryReasonCode'],
    wake: ['type', 'observations'],
    block: ['type', 'verdict', 'blockerRefs'],
    replan: ['type', 'replacementGoalContract'],
    begin_completion: ['type'],
    verify_result: ['type', 'observations'],
    cancel: ['type'],
    expire: ['type'],
    suspend: ['type'],
    resume: ['type'],
  };
  const declaredActionType = request.action.type as EventTaskAction['type'];
  if (!Object.prototype.hasOwnProperty.call(actionKeySets, declaredActionType)
    || !hasOnlyKeys(request.action, actionKeySets[declaredActionType])) throw new Error('EVENT_TASK_ACTION_SCHEMA_INVALID');
  const taskReport = validateEventTask(task, { goalContract: context.goalContract });
  if (!taskReport.valid) throw new Error(`EVENT_TASK_INVALID:${taskReport.issues.map(issue => issue.code).join(',')}`);
  const historyReport = validateEventTaskTransitionHistory(history, task.eventId);
  if (!historyReport.valid) throw new Error(`EVENT_TASK_HISTORY_INVALID:${historyReport.errors.join(',')}`);

  const actionType = request.action?.type;
  if (!actionType || !Object.prototype.hasOwnProperty.call(ACTION_ALLOWED_FROM, actionType)) throw new Error('EVENT_TASK_ACTION_UNKNOWN');
  if (historyReport.latestEventVersion !== task.eventVersion || historyReport.latestState !== task.currentState) {
    throw new Error('EVENT_TASK_HISTORY_STALE');
  }
  if (history[0].occurredAtWorldTime !== task.createdAtWorldTime) throw new Error('EVENT_TASK_HISTORY_CREATION_TIME_MISMATCH');
  const requestFingerprint = fingerprintRequest(request);
  const sameKey = history.find(record => record.idempotencyKey === request.idempotencyKey);
  if (sameKey) {
    if (sameKey.transitionId === request.transitionId && sameKey.requestFingerprint === requestFingerprint) {
      return { task, transition: sameKey, idempotentReplay: true };
    }
    throw new Error('EVENT_TASK_IDEMPOTENCY_KEY_CONFLICT');
  }
  if (history.some(record => record.transitionId === request.transitionId)) throw new Error('EVENT_TASK_TRANSITION_ID_CONFLICT');
  if (!isId(request.transitionId) || !isId(request.idempotencyKey) || !isId(request.actorRef)
    || !REASON_PATTERN.test(request.reasonCode) || !isWorldTime(request.occurredAtWorldTime)) throw new Error('EVENT_TASK_TRANSITION_REQUEST_INVALID');
  if (request.occurredAtWorldTime < task.updatedAtWorldTime) throw new Error('EVENT_TASK_WORLD_TIME_REGRESSION');
  if (request.evidenceRefs !== undefined && (!Array.isArray(request.evidenceRefs) || request.evidenceRefs.length > MAX_REFS
    || request.evidenceRefs.some(ref => !isId(ref)) || new Set(request.evidenceRefs).size !== request.evidenceRefs.length)) {
    throw new Error('EVENT_TASK_TRANSITION_EVIDENCE_INVALID');
  }
  if (isTerminalState(task.currentState)) throw new Error('EVENT_TASK_TERMINAL_IMMUTABLE');
  if (task.deadlineWorldTime !== undefined && request.occurredAtWorldTime >= task.deadlineWorldTime
    && actionType !== 'expire' && actionType !== 'cancel') throw new Error('EVENT_TASK_DEADLINE_REACHED');
  if (!ACTION_ALLOWED_FROM[actionType].includes(task.currentState)) {
    throw new Error(`EVENT_TASK_ILLEGAL_TRANSITION:${task.currentState}:${actionType}`);
  }
  if (actionType === 'verify_result' || actionType === 'cancel' || actionType === 'expire') {
    if (!context.eventTasks) throw new Error('EVENT_TASK_REGISTRY_CONTEXT_REQUIRED_FOR_TERMINAL');
    assertNoActiveChildren(task, context.eventTasks);
  }

  let nextState: EventTaskState = task.currentState;
  let nextGoalContract = context.goalContract;
  let patch: Partial<EventTask> = {};
  let transitionEvidenceRefs = [...(request.evidenceRefs || [])];
  switch (request.action.type) {
    case 'begin_validation':
      nextState = 'VALIDATING';
      patch = { validatedWorldVersion: undefined, blockerRefs: undefined, blockerVerdict: undefined, suspendedFromState: undefined,
        wakeConditions: [], nextWakeupWorldTime: undefined, retryAfterWorldTime: undefined, terminalAtWorldTime: undefined };
      break;
    case 'validation_passed': {
      const attestation = request.action.attestation;
      if (context.goalContract.status !== 'validated' || validateGoalContract(context.goalContract).verdict !== 'TRUE') {
        throw new Error('EVENT_TASK_GOAL_CONTRACT_NOT_STRUCTURALLY_VALIDATED');
      }
      if (!isRecord(attestation) || !hasOnlyKeys(attestation, ['conditionsVerdict', 'dependenciesVerdict', 'validatedWorldVersion', 'evidenceRefs'])
        || !isGoalVerdict(attestation.conditionsVerdict) || !isGoalVerdict(attestation.dependenciesVerdict)
        || !isWorldVersion(attestation.validatedWorldVersion) || !Array.isArray(attestation.evidenceRefs)
        || attestation.evidenceRefs.length === 0 || attestation.evidenceRefs.some(ref => !isId(ref))
        || new Set(attestation.evidenceRefs).size !== attestation.evidenceRefs.length) {
        throw new Error('EVENT_TASK_VALIDATION_ATTESTATION_INVALID');
      }
      if (attestation.conditionsVerdict !== 'TRUE' || attestation.dependenciesVerdict !== 'TRUE') {
        throw new Error('EVENT_TASK_VALIDATION_NOT_TRUE');
      }
      nextState = 'READY';
      transitionEvidenceRefs = [...transitionEvidenceRefs, ...attestation.evidenceRefs];
      patch = { validatedWorldVersion: attestation.validatedWorldVersion, blockerRefs: undefined, blockerVerdict: undefined, suspendedFromState: undefined,
        evidenceRefs: mergeIds([...task.evidenceRefs, ...attestation.evidenceRefs]) };
      break;
    }
    case 'validation_blocked':
      if (!['FALSE', 'UNKNOWN', 'CONFLICT'].includes(String(request.action.verdict))
        || !Array.isArray(request.action.blockerRefs) || request.action.blockerRefs.length === 0
        || request.action.blockerRefs.some(ref => !isId(ref))) throw new Error('EVENT_TASK_BLOCKER_EVIDENCE_INVALID');
      nextState = 'BLOCKED';
      patch = { blockerRefs: sortIds(request.action.blockerRefs), blockerVerdict: request.action.verdict, validatedWorldVersion: undefined, retryPending: undefined, retryReasonCode: undefined,
        wakeConditions: [], nextWakeupWorldTime: undefined, retryAfterWorldTime: undefined };
      break;
    case 'start': {
      const allStepsComplete = context.goalContract.path.steps.every(step => task.completedStepIds.includes(step.stepId));
      if (context.goalContract.path.steps.length > 0 && !allStepsComplete
        && (!task.currentStepId || task.completedStepIds.includes(task.currentStepId))) {
        throw new Error('EVENT_TASK_START_WITHOUT_CURRENT_STEP');
      }
      if (!isWorldVersion(request.action.currentWorldVersion) || request.action.currentWorldVersion !== task.validatedWorldVersion) {
        throw new Error('EVENT_TASK_VALIDATION_SNAPSHOT_STALE');
      }
      if (task.dependencyGraph.edges.length) {
        if (!context.eventTasks) throw new Error('EVENT_TASK_DEPENDENCY_CONTEXT_REQUIRED');
        assertRequiredDependenciesCompleted(task, context.eventTasks);
      }
      if (task.retryPending === true) {
        if (task.retryCount >= context.goalContract.path.retryPolicy.maxAttempts) throw new Error('EVENT_TASK_RETRY_BUDGET_EXHAUSTED');
        patch = { retryCount: task.retryCount + 1, retryPending: undefined, retryReasonCode: undefined };
      }
      nextState = 'RUNNING';
      break;
    }
    case 'advance_step': {
      const completedStepId = request.action.completedStepId;
      const planSteps = context.goalContract.path.steps;
      const stepIds = new Set(planSteps.map(step => step.stepId));
      if (!isId(completedStepId) || !stepIds.has(completedStepId) || task.currentStepId !== completedStepId
        || task.completedStepIds.includes(completedStepId)) throw new Error('EVENT_TASK_CURRENT_STEP_MISMATCH');
      if (!isWorldVersion(request.action.observedWorldVersion) || task.validatedWorldVersion === undefined
        || request.action.observedWorldVersion < task.validatedWorldVersion) throw new Error('EVENT_TASK_STEP_WORLD_VERSION_INVALID');
      const completed = new Set([...task.completedStepIds, completedStepId]);
      const incoming = context.goalContract.path.dependencyEdges
        .filter(edge => edge.toStepId === completedStepId).map(edge => edge.fromStepId);
      if (incoming.some(prerequisiteId => !task.completedStepIds.includes(prerequisiteId))) {
        throw new Error('EVENT_TASK_STEP_DEPENDENCIES_INCOMPLETE');
      }
      const candidates = planSteps.filter(step => !completed.has(step.stepId)
        && context.goalContract.path.dependencyEdges.filter(edge => edge.toStepId === step.stepId)
          .every(edge => completed.has(edge.fromStepId)));
      let nextStepId = request.action.nextStepId;
      if (nextStepId === undefined) {
        if (candidates.length > 1) throw new Error('EVENT_TASK_NEXT_STEP_SELECTION_REQUIRED');
        nextStepId = candidates[0]?.stepId;
      }
      if (nextStepId !== undefined && (!isId(nextStepId) || !candidates.some(step => step.stepId === nextStepId))) {
        throw new Error('EVENT_TASK_NEXT_STEP_NOT_READY');
      }
      if (transitionEvidenceRefs.length === 0) throw new Error('EVENT_TASK_STEP_EVIDENCE_REQUIRED');
      const requiresRevalidation = request.action.observedWorldVersion > task.validatedWorldVersion;
      nextState = requiresRevalidation ? 'VALIDATING' : 'RUNNING';
      patch = {
        completedStepIds: sortIds([...completed]),
        currentStepId: nextStepId,
        ...(requiresRevalidation ? { validatedWorldVersion: undefined } : {}),
      };
      break;
    }
    case 'wait': {
      if (!Array.isArray(request.action.wakeConditions) || request.action.wakeConditions.length > MAX_WAKE_CONDITIONS
        || (request.action.wakeConditionMode !== 'ALL' && request.action.wakeConditionMode !== 'ANY')) throw new Error('EVENT_TASK_WAIT_POLICY_INVALID');
      if (request.action.nextWakeupWorldTime !== undefined
        && (!isWorldTime(request.action.nextWakeupWorldTime) || request.action.nextWakeupWorldTime <= request.occurredAtWorldTime)) {
        throw new Error('EVENT_TASK_NEXT_WAKEUP_MUST_BE_FUTURE');
      }
      if (request.action.retryAfterWorldTime !== undefined) {
        if (!isWorldTime(request.action.retryAfterWorldTime) || request.action.retryAfterWorldTime <= request.occurredAtWorldTime
          || !isNonEmptyText(request.action.retryReasonCode, 96) || !RETRY_CODE_PATTERN.test(request.action.retryReasonCode)) {
          throw new Error('EVENT_TASK_RETRY_AFTER_INVALID');
        }
        if (!context.goalContract.path.retryPolicy.retryableFailureCodes.includes(request.action.retryReasonCode)) {
          throw new Error('EVENT_TASK_RETRY_REASON_NOT_ALLOWED');
        }
        if (task.retryCount >= context.goalContract.path.retryPolicy.maxAttempts) throw new Error('EVENT_TASK_RETRY_BUDGET_EXHAUSTED');
      } else if (request.action.retryReasonCode !== undefined) {
        throw new Error('EVENT_TASK_RETRY_REASON_WITHOUT_RETRY_AFTER');
      }
      if (request.action.wakeConditions.length === 0 && request.action.nextWakeupWorldTime === undefined
        && request.action.retryAfterWorldTime === undefined) {
        throw new Error('EVENT_TASK_WAIT_WITHOUT_TRIGGER');
      }
      if (request.action.wakeConditions.some(condition => isRecord(condition) && condition.kind === 'world_time'
        && typeof condition.atWorldTime === 'number' && condition.atWorldTime <= request.occurredAtWorldTime)) {
        throw new Error('EVENT_TASK_WAKE_TIME_NOT_FUTURE');
      }
      nextState = 'WAITING';
      patch = {
        wakeConditions: request.action.wakeConditions.map(condition => ({ ...condition })),
        wakeConditionMode: request.action.wakeConditionMode,
        nextWakeupWorldTime: request.action.nextWakeupWorldTime,
        retryAfterWorldTime: request.action.retryAfterWorldTime,
        ...(request.action.retryAfterWorldTime !== undefined
          ? { retryPending: true, retryReasonCode: request.action.retryReasonCode }
          : { retryPending: undefined, retryReasonCode: undefined }),
        validatedWorldVersion: undefined,
      };
      break;
    }
    case 'wake': {
      const evaluation = evaluateEventTaskWake(task, request.occurredAtWorldTime, request.action.observations);
      if (evaluation.verdict !== 'TRUE') throw new Error(`EVENT_TASK_WAKE_NOT_SATISFIED:${evaluation.verdict}`);
      nextState = 'VALIDATING';
      transitionEvidenceRefs = [...transitionEvidenceRefs, ...evaluation.evidenceRefs];
      patch = { wakeConditions: [], nextWakeupWorldTime: undefined, retryAfterWorldTime: undefined,
        validatedWorldVersion: undefined, evidenceRefs: mergeIds([...task.evidenceRefs, ...evaluation.evidenceRefs]) };
      break;
    }
    case 'block':
      if (!['FALSE', 'UNKNOWN', 'CONFLICT'].includes(String(request.action.verdict))
        || !Array.isArray(request.action.blockerRefs) || request.action.blockerRefs.length === 0
        || request.action.blockerRefs.some(ref => !isId(ref))) throw new Error('EVENT_TASK_BLOCKER_REFS_INVALID');
      nextState = 'BLOCKED';
      patch = { blockerRefs: sortIds(request.action.blockerRefs), blockerVerdict: request.action.verdict, validatedWorldVersion: undefined, retryPending: undefined, retryReasonCode: undefined,
        wakeConditions: [], nextWakeupWorldTime: undefined, retryAfterWorldTime: undefined };
      break;
    case 'replan': {
      const replacement = request.action.replacementGoalContract;
      const decision = validateGoalContractRevision(context.goalContract, replacement);
      if (!decision.accepted || decision.action !== 'SAME_GOAL_NEW_VERSION'
        || replacement.status !== 'validated') throw new Error(`EVENT_TASK_REPLAN_CONTRACT_INVALID:${decision.reasons.join('|')}`);
      const replacementReport = validateGoalContract(replacement);
      if (replacementReport.verdict !== 'TRUE') throw new Error('EVENT_TASK_REPLAN_CONTRACT_NOT_VALIDATED');
      nextGoalContract = replacement;
      nextState = 'REPLANNING';
      patch = { goalId: replacement.goalId, goalVersion: replacement.goalVersion,
        resultContractRef: { goalId: replacement.goalId, goalVersion: replacement.goalVersion, contractPart: 'result' },
        completedStepIds: [], ...(replacementReport.topologicalStepOrder[0] ? { currentStepId: replacementReport.topologicalStepOrder[0] } : { currentStepId: undefined }),
        blockerRefs: undefined, blockerVerdict: undefined, validatedWorldVersion: undefined, retryPending: undefined, retryReasonCode: undefined,
        wakeConditions: [], nextWakeupWorldTime: undefined, retryAfterWorldTime: undefined };
      break;
    }
    case 'begin_completion': {
      const plannedStepIds = context.goalContract.path.steps.map(step => step.stepId);
      if (plannedStepIds.some(stepId => !task.completedStepIds.includes(stepId)) || task.currentStepId !== undefined) {
        throw new Error('EVENT_TASK_PLAN_STEPS_INCOMPLETE');
      }
      nextState = 'COMPLETING';
      patch = { validatedWorldVersion: undefined };
      break;
    }
    case 'verify_result': {
      const result = verifyResultForTerminalState(context.goalContract, request.action.observations);
      if (result.terminalState === 'COMPLETED' && task.currentState !== 'COMPLETING') {
        throw new Error('EVENT_TASK_SUCCESS_REQUIRES_COMPLETING_STATE');
      }
      if (result.terminalState === 'PARTIALLY_COMPLETED' && !['RUNNING', 'COMPLETING', 'REPLANNING'].includes(task.currentState)) {
        throw new Error('EVENT_TASK_PARTIAL_RESULT_STATE_INVALID');
      }
      if (result.terminalState !== 'FAILED' && task.dependencyGraph.edges.length) {
        if (!context.eventTasks) throw new Error('EVENT_TASK_DEPENDENCY_CONTEXT_REQUIRED');
        assertRequiredDependenciesCompleted(task, context.eventTasks);
      }
      nextState = result.terminalState;
      transitionEvidenceRefs = [...transitionEvidenceRefs, ...result.verification.evidenceRefs];
      patch = { terminalAtWorldTime: request.occurredAtWorldTime, resultClassification: result.classification,
        validatedWorldVersion: undefined, retryPending: undefined, retryReasonCode: undefined, wakeConditions: [],
        nextWakeupWorldTime: undefined, retryAfterWorldTime: undefined, evidenceRefs: mergeIds([...task.evidenceRefs, ...result.verification.evidenceRefs]) };
      break;
    }
    case 'cancel':
      nextState = 'CANCELLED';
      patch = { terminalAtWorldTime: request.occurredAtWorldTime, validatedWorldVersion: undefined, retryPending: undefined, retryReasonCode: undefined,
        blockerRefs: undefined, blockerVerdict: undefined, suspendedFromState: undefined, wakeConditions: [], nextWakeupWorldTime: undefined, retryAfterWorldTime: undefined };
      break;
    case 'expire':
      if (task.deadlineWorldTime === undefined || request.occurredAtWorldTime < task.deadlineWorldTime) throw new Error('EVENT_TASK_DEADLINE_NOT_REACHED');
      nextState = 'EXPIRED';
      patch = { terminalAtWorldTime: request.occurredAtWorldTime, validatedWorldVersion: undefined, retryPending: undefined, retryReasonCode: undefined,
        blockerRefs: undefined, blockerVerdict: undefined, suspendedFromState: undefined, wakeConditions: [], nextWakeupWorldTime: undefined, retryAfterWorldTime: undefined };
      break;
    case 'suspend':
      nextState = 'SUSPENDED';
      patch = { suspendedFromState: task.currentState, validatedWorldVersion: undefined,
        blockerRefs: undefined, blockerVerdict: undefined, wakeConditions: [], nextWakeupWorldTime: undefined, retryAfterWorldTime: undefined };
      break;
    case 'resume':
      nextState = 'VALIDATING';
      patch = { suspendedFromState: undefined, validatedWorldVersion: undefined, blockerRefs: undefined, blockerVerdict: undefined,
        wakeConditions: [], nextWakeupWorldTime: undefined, retryAfterWorldTime: undefined };
      break;
  }

  const nextTaskDraft: Record<string, unknown> = { ...task };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) delete nextTaskDraft[key];
    else nextTaskDraft[key] = value;
  }
  Object.assign(nextTaskDraft, {
    currentState: nextState,
    eventVersion: task.eventVersion + 1,
    updatedAtWorldTime: request.occurredAtWorldTime,
    evidenceRefs: mergeIds([...task.evidenceRefs, ...transitionEvidenceRefs]),
  });
  const nextTask = nextTaskDraft as unknown as EventTask;
  const nextReport = validateEventTask(nextTask, { goalContract: nextGoalContract });
  if (!nextReport.valid) throw new Error(`EVENT_TASK_TRANSITION_PRODUCED_INVALID_STATE:${nextReport.issues.map(issue => issue.code).join(',')}`);
  const transition = makeTransitionRecord({
    transitionId: request.transitionId,
    idempotencyKey: request.idempotencyKey,
    requestFingerprint,
    eventId: task.eventId,
    eventVersion: nextTask.eventVersion,
    actionType,
    fromState: task.currentState,
    toState: nextState,
    occurredAtWorldTime: request.occurredAtWorldTime,
    actorRef: request.actorRef,
    reasonCode: request.reasonCode,
    evidenceRefs: mergeIds(transitionEvidenceRefs),
    ...(nextTask.resultClassification ? { resultClassification: nextTask.resultClassification } : {}),
  });
  return { task: nextTask, transition, idempotentReplay: false };
}

/** Verifies append-only lifecycle continuity before a transition can be applied. */
export function validateEventTaskTransitionHistory(
  history: readonly EventTaskTransitionRecord[],
  expectedEventId?: string,
): EventTaskTransitionHistoryReport {
  const errors: string[] = [];
  if (!Array.isArray(history) || !isPlainJsonData(history) || history.length === 0 || history.length > 100_000) {
    return { valid: false, errors: ['TRANSITION_HISTORY_INVALID'], latestEventVersion: 0, latestState: null };
  }
  const transitionIds = new Set<string>();
  const idempotencyKeys = new Set<string>();
  let latestVersion = 0;
  let latestState: EventTaskState | null = null;
  let latestTime = 0;
  let eventId: string | null = null;
  for (let index = 0; index < history.length; index += 1) {
    const row = history[index] as unknown;
    if (!isRecord(row) || !hasOnlyKeys(row, ['schemaVersion', 'transitionId', 'idempotencyKey', 'requestFingerprint', 'eventId',
      'eventVersion', 'actionType', 'fromState', 'toState', 'occurredAtWorldTime', 'actorRef', 'reasonCode', 'evidenceRefs', 'resultClassification'])
      || row.schemaVersion !== 1 || !isId(row.transitionId) || !isId(row.idempotencyKey)
      || !isNonEmptyText(row.requestFingerprint, 256) || !isId(row.eventId)
      || !Number.isSafeInteger(row.eventVersion) || Number(row.eventVersion) < 1
      || !isNonEmptyText(row.actionType, 64) || !(row.fromState === null || (EVENT_TASK_STATES as readonly unknown[]).includes(row.fromState))
      || !(EVENT_TASK_STATES as readonly unknown[]).includes(row.toState) || !isWorldTime(row.occurredAtWorldTime)
      || !isId(row.actorRef) || !REASON_PATTERN.test(String(row.reasonCode)) || !Array.isArray(row.evidenceRefs)
      || row.evidenceRefs.some(ref => !isId(ref)) || new Set(row.evidenceRefs).size !== row.evidenceRefs.length
      || (row.resultClassification !== undefined && !['SUCCESS', 'PARTIAL_SUCCESS', 'FAILURE'].includes(String(row.resultClassification)))
      || (row.resultClassification !== undefined && row.actionType !== 'verify_result')
      || (row.toState === 'COMPLETED' && row.resultClassification !== 'SUCCESS')
      || (row.toState === 'PARTIALLY_COMPLETED' && row.resultClassification !== 'PARTIAL_SUCCESS')
      || (row.toState === 'FAILED' && row.actionType === 'verify_result' && row.resultClassification !== 'FAILURE')
      || (row.resultClassification !== undefined && !['COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED'].includes(String(row.toState)))) {
      errors.push(`INVALID_TRANSITION_RECORD:${index}`);
      continue;
    }
    if (eventId === null) eventId = row.eventId as string;
    if (row.eventId !== eventId || (expectedEventId && row.eventId !== expectedEventId)) errors.push(`TRANSITION_EVENT_ID_MISMATCH:${index}`);
    if (transitionIds.has(row.transitionId as string)) errors.push(`TRANSITION_ID_DUPLICATE:${row.transitionId}`);
    if (idempotencyKeys.has(row.idempotencyKey as string)) errors.push(`TRANSITION_IDEMPOTENCY_KEY_DUPLICATE:${row.idempotencyKey}`);
    transitionIds.add(row.transitionId as string);
    idempotencyKeys.add(row.idempotencyKey as string);
    if (row.eventVersion !== latestVersion + 1) errors.push(`TRANSITION_VERSION_GAP:${index}`);
    if (index === 0) {
      if (row.fromState !== null || row.toState !== 'DRAFT' || row.eventVersion !== 1 || row.actionType !== 'create') {
        errors.push('TRANSITION_HISTORY_MUST_BEGIN_WITH_DRAFT');
      }
    } else {
      if (row.fromState !== latestState) errors.push(`TRANSITION_STATE_CHAIN_BREAK:${index}`);
      if (latestState && isTerminalState(latestState)) errors.push(`TRANSITION_AFTER_TERMINAL:${index}`);
      if (row.occurredAtWorldTime < latestTime) errors.push(`TRANSITION_TIME_REGRESSION:${index}`);
    }
    latestVersion = Number(row.eventVersion);
    latestState = row.toState as EventTaskState;
    latestTime = Number(row.occurredAtWorldTime);
  }
  return { valid: errors.length === 0, errors, latestEventVersion: latestVersion, latestState };
}
