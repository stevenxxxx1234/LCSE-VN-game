import type { DomainEvent } from './domainEvent';

/**
 * V20.70.1 world runtime queue. This is deliberately distinct from legacy
 * narrative WorldEvent, LCSE EventTask, NPC intent and DomainEvent journal rows.
 * Runtime events emitted here are scheduler signals, not automatically world facts.
 */
export const WORLD_TICK_RUNTIME_POLICY_V1 = Object.freeze({
  schemaVersion: 1 as const,
  maxEvents: 2_000,
  maxTasks: 2_000,
  maxTaskTombstones: 2_000,
  compactTaskThreshold: 1_500,
  compactTaskTarget: 1_200,
  maxTaskArchivesPerPass: 500,
  maxTasksPerTick: 32,
  maxWakePassesPerTick: 4,
  maxDependenciesPerTask: 64,
  maxEvidenceRefsPerTask: 128,
  maxPayloadBytes: 8_192,
  maxTaskTypeLength: 96,
  maxRetryCount: 5,
  defaultMaxRetries: 3,
  defaultRetryDelayHours: 1,
  maxPriority: 1_000,
});

export const WORLD_SIGNAL_PUBLISH_TASK = 'world.signal.publish' as const;
/** Explicit executor registry; unknown task types remain READY without side effects. */
export const WORLD_TICK_REGISTERED_EXECUTORS = Object.freeze([WORLD_SIGNAL_PUBLISH_TASK] as const);

export function isRegisteredWorldTaskExecutor(taskType: string): boolean {
  return (WORLD_TICK_REGISTERED_EXECUTORS as readonly string[]).includes(taskType);
}

export type WorldTaskReferenceVerdict = 'TRUE' | 'FALSE' | 'UNKNOWN';

export type WorldScheduledTaskStatus =
  | 'PENDING' | 'WAITING' | 'READY' | 'RUNNING' | 'RETRY_WAIT'
  | 'BLOCKED' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'EXPIRED';

export type WorldTaskDependency =
  | { kind: 'task'; taskId: string }
  | { kind: 'event'; eventId: string }
  | { kind: 'event_type'; eventType: string; afterSequence?: number };

export interface WorldRuntimeEvent {
  schemaVersion: 1;
  eventId: string;
  sequence: number;
  eventType: string;
  /** World time at which the runtime signal is considered to occur. */
  eventTimeHours: number;
  /** Real-system timestamp for audit only; never used for simulation ordering. */
  recordedAt: number;
  source: 'world_tick' | 'scheduled_task';
  sourceRef: string;
  actorId: string;
  correlationId: string;
  causationId?: string;
  evidenceRefs: readonly string[];
  /** Runtime signals are not claims that a narrative or external event became fact. */
  epistemicClass: 'runtime_signal';
  payload: Record<string, unknown>;
}

export interface WorldScheduledTask {
  schemaVersion: 1;
  taskId: string;
  taskVersion: number;
  idempotencyKey: string;
  requestFingerprint: string;
  actorId: string;
  taskType: string;
  payload: Record<string, unknown>;
  createdAtWorldHours: number;
  updatedAtWorldHours: number;
  dueAtWorldHours: number;
  deadlineAtWorldHours?: number;
  priority: number;
  dependencies: readonly WorldTaskDependency[];
  dependencyMode: 'ALL' | 'ANY';
  status: WorldScheduledTaskStatus;
  retryCount: number;
  maxRetries: number;
  retryDelayHours: number;
  nextRetryAtWorldHours?: number;
  lastEvaluatedQueueRevision: number;
  lastEvaluatedAtWorldHours?: number;
  lastDependencyVerdict?: 'TRUE' | 'FALSE' | 'UNKNOWN' | 'CONFLICT';
  lastActorResolution?: WorldTaskReferenceVerdict;
  lastEvidenceResolution?: WorldTaskReferenceVerdict;
  /** Fingerprint of dependency and external-reference evidence, so unrelated writes do not wake this task. */
  lastDependencyFingerprint?: string;
  lastAttemptAtWorldHours?: number;
  resultEventId?: string;
  errorCode?: string;
  terminalAtWorldHours?: number;
  cancellationReason?: string;
  evidenceRefs: readonly string[];
}

export interface WorldScheduledTaskTombstone {
  schemaVersion: 1;
  taskId: string;
  taskVersion: number;
  idempotencyKey: string;
  requestFingerprint: string;
  actorId: string;
  taskType: string;
  status: Extract<WorldScheduledTaskStatus, 'BLOCKED' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'EXPIRED'>;
  createdAtWorldHours: number;
  terminalAtWorldHours: number;
  archivedAtWorldHours: number;
  archiveSequence: number;
  dependencies: readonly WorldTaskDependency[];
  dependencyMode: 'ALL' | 'ANY';
  lastDependencyVerdict?: 'TRUE' | 'FALSE' | 'UNKNOWN' | 'CONFLICT';
  lastActorResolution?: WorldTaskReferenceVerdict;
  lastEvidenceResolution?: WorldTaskReferenceVerdict;
  resultEventId?: string;
  resultEventType?: string;
  resultEventSequence?: number;
  errorCode?: string;
  cancellationReason?: string;
  evidenceRefs: readonly string[];
}

export interface WorldTickRuntimeState {
  schemaVersion: 1;
  revision: number;
  nextEventSequence: number;
  droppedEventCount: number;
  droppedThroughSequence: number;
  events: WorldRuntimeEvent[];
  tasks: WorldScheduledTask[];
  /** Compact terminal receipts; never discarded in this schema version. */
  taskTombstones: WorldScheduledTaskTombstone[];
  nextTaskArchiveSequence: number;
  archivedTaskCount: number;
  archivedThroughSequence: number;
}

export interface CreateWorldScheduledTaskInput {
  taskId: string;
  idempotencyKey: string;
  actorId: string;
  taskType: string;
  payload: Record<string, unknown>;
  createdAtWorldHours: number;
  dueAtWorldHours: number;
  deadlineAtWorldHours?: number;
  priority?: number;
  dependencies?: readonly WorldTaskDependency[];
  dependencyMode?: 'ALL' | 'ANY';
  maxRetries?: number;
  retryDelayHours?: number;
  evidenceRefs?: readonly string[];
}

export interface WorldTickProcessSummary {
  tickId: string;
  fromWorldHours: number;
  toWorldHours: number;
  dueTaskIds: string[];
  processedTaskIds: string[];
  wokeTaskIds: string[];
  readyTaskIds: string[];
  executedTaskIds: string[];
  expiredTaskIds: string[];
  blockedTaskIds: string[];
  deferredTaskIds: string[];
  unhandledTaskIds: string[];
  eventIds: string[];
  eventSequence: number;
  resultClass: 'NOOP' | 'READY_PENDING_EXECUTOR' | 'PARTIAL_BUDGET' | 'SIGNALS_PUBLISHED';
}

export interface WorldTickRuntimeTransition {
  state: WorldTickRuntimeState;
  task: WorldScheduledTask | WorldScheduledTaskTombstone;
  idempotentReplay: boolean;
}

export interface WorldTickRuntimeProcessResult {
  state: WorldTickRuntimeState;
  summary: WorldTickProcessSummary;
}

export interface WorldTickJournalTaskOutcome {
  id: string;
  status: WorldScheduledTaskStatus | 'UNKNOWN';
  flags: string;
}

export interface WorldTickJournalEntry {
  tickId: string;
  attemptEventId: string;
  intervalCommandId: string;
  journalSequence: number | null;
  transactionId: string | null;
  startedAtReal: number;
  completedAtReal: number;
  status: 'PREPARED' | 'COMMITTED' | 'ROLLED_BACK';
  fromWorldHours: number;
  toWorldHours: number;
  worldVersionBefore: number;
  worldVersionAfter: number;
  dueTaskIds: string[];
  processedTaskIds: string[];
  wokeTaskIds: string[];
  readyTaskIds: string[];
  executedTaskIds: string[];
  expiredTaskIds: string[];
  blockedTaskIds: string[];
  deferredTaskIds: string[];
  unhandledTaskIds: string[];
  taskCounts: { due: number; processed: number; woke: number; ready: number; executed: number; expired: number; blocked: number; deferred: number; unhandled: number; events: number };
  taskOutcomes: WorldTickJournalTaskOutcome[];
  retention?: {
    retainedEvents: number;
    droppedThroughEventSequence: number;
    activeTasks: number;
    archivedTasks: number;
    archivedThroughTaskSequence: number;
  };
  resultClass: WorldTickProcessSummary['resultClass'] | 'LEGACY_OR_UNAVAILABLE';
  recordedAt: number;
}

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isSafeCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
}

function isEventType(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z][a-z0-9._-]{1,95}$/.test(value);
}

function isPlainJson(value: unknown, depth = 0, seen = new Set<object>()): boolean {
  if (depth > 12) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object' || seen.has(value)) return false;
  if (Array.isArray(value)) {
    const keys = Reflect.ownKeys(value);
    if (keys.length !== value.length + 1 || keys.some(key => key !== 'length'
      && (typeof key !== 'string' || !/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length))) return false;
    seen.add(value);
    for (let index = 0; index < value.length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor || !descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')
        || !isPlainJson(descriptor.value, depth + 1, seen)) {
        seen.delete(value);
        return false;
      }
    }
    seen.delete(value);
    return true;
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return false;
  const keys = Reflect.ownKeys(value);
  if (keys.some(key => typeof key !== 'string') || Object.keys(value).length !== keys.length) return false;
  seen.add(value);
  for (const key of keys as string[]) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')
      || !isPlainJson(descriptor.value, depth + 1, seen)) {
      seen.delete(value);
      return false;
    }
  }
  seen.delete(value);
  return true;
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) as string;
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`;
}

/** Non-cryptographic semantic fingerprint; exact command execution remains authoritative elsewhere. */
function fingerprint(value: unknown): string {
  const source = stableStringify(value);
  let left = 0x811c9dc5;
  let right = 0x9e3779b9;
  for (let index = 0; index < source.length; index += 1) {
    const code = source.charCodeAt(index);
    left = Math.imul(left ^ code, 0x01000193) >>> 0;
    right = Math.imul(right ^ (code + index), 0x85ebca6b) >>> 0;
  }
  return `${left.toString(16).padStart(8, '0')}${right.toString(16).padStart(8, '0')}`;
}

function sortedUnique(values: readonly string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

export function createEmptyWorldTickRuntimeState(): WorldTickRuntimeState {
  return {
    schemaVersion: 1,
    revision: 0,
    nextEventSequence: 1,
    droppedEventCount: 0,
    droppedThroughSequence: 0,
    events: [],
    tasks: [],
    taskTombstones: [],
    nextTaskArchiveSequence: 1,
    archivedTaskCount: 0,
    archivedThroughSequence: 0,
  };
}

/** Adds V20.70.2's additive archive fields to V20.70.1 persisted snapshots. */
export function normalizeWorldTickRuntimeState(value: unknown): WorldTickRuntimeState {
  if (!isRecord(value) || value.schemaVersion !== 1) return value as unknown as WorldTickRuntimeState;
  const hasArchiveFields = ['taskTombstones', 'nextTaskArchiveSequence', 'archivedTaskCount', 'archivedThroughSequence']
    .some(key => Object.prototype.hasOwnProperty.call(value, key));
  // A partially present or malformed archive envelope is corruption, not a
  // legacy save. Preserve it so validation fails closed instead of resetting it.
  if (hasArchiveFields) return value as unknown as WorldTickRuntimeState;
  return {
    ...value,
    taskTombstones: [],
    nextTaskArchiveSequence: 1,
    archivedTaskCount: 0,
    archivedThroughSequence: 0,
  } as unknown as WorldTickRuntimeState;
}

function validateDependency(dependency: unknown): boolean {
  if (!isRecord(dependency)) return false;
  if (dependency.kind === 'task') return isId(dependency.taskId);
  if (dependency.kind === 'event') return isId(dependency.eventId);
  if (dependency.kind === 'event_type') {
    return isEventType(dependency.eventType)
      && (dependency.afterSequence === undefined || (Number.isSafeInteger(dependency.afterSequence) && dependency.afterSequence >= 0));
  }
  return false;
}

function isBoundedJsonRecord(payload: unknown): payload is Record<string, unknown> {
  if (!isRecord(payload) || !isPlainJson(payload)) return false;
  try {
    return new TextEncoder().encode(JSON.stringify(payload)).byteLength <= WORLD_TICK_RUNTIME_POLICY_V1.maxPayloadBytes;
  } catch { return false; }
}

function validatePayloadForTask(taskType: string, payload: Record<string, unknown>): boolean {
  if (!isBoundedJsonRecord(payload)) return false;
  if (taskType === WORLD_SIGNAL_PUBLISH_TASK) {
    return isEventType(payload.signalType)
      && (payload.signalPayload === undefined || isRecord(payload.signalPayload));
  }
  return true;
}

export function validateWorldTickRuntimeState(value: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!isRecord(value) || value.schemaVersion !== 1) return { valid: false, errors: ['WORLD_TICK_RUNTIME_SCHEMA_INVALID'] };
  if (!isSafeCount(value.revision) || !isSafeCount(value.nextEventSequence) || value.nextEventSequence < 1
    || !isSafeCount(value.droppedEventCount) || !isSafeCount(value.droppedThroughSequence)
    || !Array.isArray(value.events) || value.events.length > WORLD_TICK_RUNTIME_POLICY_V1.maxEvents
    || !Array.isArray(value.tasks) || value.tasks.length > WORLD_TICK_RUNTIME_POLICY_V1.maxTasks) {
    errors.push('WORLD_TICK_RUNTIME_BOUNDS_INVALID');
  }
  const events = Array.isArray(value.events) ? value.events : [];
  if (isSafeCount(value.nextEventSequence) && isSafeCount(value.droppedThroughSequence)
    && isSafeCount(value.droppedEventCount)) {
    const expectedNextSequence = Number(value.droppedThroughSequence) + events.length + 1;
    if (Number(value.droppedEventCount) !== Number(value.droppedThroughSequence)
      || Number(value.nextEventSequence) !== expectedNextSequence) {
      errors.push('WORLD_RUNTIME_EVENT_WATERMARK_CONFLICT');
    }
  }
  const eventIds = new Set<string>();
  let previousSequence = 0;
  for (const event of events) {
    if (!isRecord(event) || event.schemaVersion !== 1 || !isId(event.eventId) || eventIds.has(event.eventId)
      || !isSafeCount(event.sequence) || event.sequence <= previousSequence || !isEventType(event.eventType)
      || !isFiniteNonNegative(event.eventTimeHours) || !isFiniteNonNegative(event.recordedAt)
      || !['world_tick', 'scheduled_task'].includes(String(event.source)) || !isId(event.sourceRef)
      || !isId(event.actorId) || !isId(event.correlationId) || !Array.isArray(event.evidenceRefs)
      || event.evidenceRefs.length > WORLD_TICK_RUNTIME_POLICY_V1.maxEvidenceRefsPerTask
      || !event.evidenceRefs.every(isId) || event.epistemicClass !== 'runtime_signal'
      || (event.causationId !== undefined && !isId(event.causationId))
      || !isBoundedJsonRecord(event.payload)) {
      errors.push('WORLD_RUNTIME_EVENT_INVALID');
      continue;
    }
    if (event.sequence !== Number(value.droppedThroughSequence) + eventIds.size + 1) {
      errors.push('WORLD_RUNTIME_EVENT_SEQUENCE_GAP');
    }
    eventIds.add(event.eventId);
    previousSequence = event.sequence;
  }
  if (isSafeCount(value.nextEventSequence) && previousSequence >= value.nextEventSequence) errors.push('WORLD_RUNTIME_EVENT_SEQUENCE_REGRESSION');

  const tasks = Array.isArray(value.tasks) ? value.tasks : [];
  const taskIds = new Set<string>();
  const idempotencyKeys = new Set<string>();
  for (const task of tasks) {
    if (!isRecord(task) || task.schemaVersion !== 1 || !isId(task.taskId) || taskIds.has(task.taskId)
      || !isId(task.idempotencyKey) || idempotencyKeys.has(task.idempotencyKey)
      || typeof task.requestFingerprint !== 'string' || !/^[a-f0-9]{16}$/.test(task.requestFingerprint)
      || !isId(task.actorId) || !isEventType(task.taskType) || !isRecord(task.payload)
      || !validatePayloadForTask(String(task.taskType), task.payload)
      || !isFiniteNonNegative(task.createdAtWorldHours) || !isFiniteNonNegative(task.updatedAtWorldHours)
      || task.updatedAtWorldHours < task.createdAtWorldHours
      || !isFiniteNonNegative(task.dueAtWorldHours)
      || (task.deadlineAtWorldHours !== undefined && !isFiniteNonNegative(task.deadlineAtWorldHours))
      || (task.deadlineAtWorldHours !== undefined && task.deadlineAtWorldHours < task.dueAtWorldHours)
      || !Number.isSafeInteger(task.priority) || Math.abs(task.priority) > WORLD_TICK_RUNTIME_POLICY_V1.maxPriority
      || !Array.isArray(task.dependencies) || task.dependencies.length > WORLD_TICK_RUNTIME_POLICY_V1.maxDependenciesPerTask
      || !task.dependencies.every(validateDependency) || !['ALL', 'ANY'].includes(String(task.dependencyMode))
      || !['PENDING', 'WAITING', 'READY', 'RUNNING', 'RETRY_WAIT', 'BLOCKED', 'COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(String(task.status))
      || !isSafeCount(task.taskVersion) || task.taskVersion < 1 || !isSafeCount(task.retryCount)
      || !isSafeCount(task.maxRetries) || task.maxRetries > WORLD_TICK_RUNTIME_POLICY_V1.maxRetryCount
      || !isFiniteNonNegative(task.retryDelayHours) || !isSafeCount(task.lastEvaluatedQueueRevision)
      || (task.lastDependencyFingerprint !== undefined && (typeof task.lastDependencyFingerprint !== 'string' || !/^[a-f0-9]{16}$/.test(task.lastDependencyFingerprint)))
      || (task.lastDependencyVerdict !== undefined && !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(String(task.lastDependencyVerdict)))
      || (task.lastActorResolution !== undefined && !['TRUE', 'FALSE', 'UNKNOWN'].includes(String(task.lastActorResolution)))
      || (task.lastEvidenceResolution !== undefined && !['TRUE', 'FALSE', 'UNKNOWN'].includes(String(task.lastEvidenceResolution)))
      || (task.lastEvaluatedAtWorldHours !== undefined && !isFiniteNonNegative(task.lastEvaluatedAtWorldHours))
      || (task.lastAttemptAtWorldHours !== undefined && !isFiniteNonNegative(task.lastAttemptAtWorldHours))
      || (task.nextRetryAtWorldHours !== undefined && !isFiniteNonNegative(task.nextRetryAtWorldHours))
      || (task.resultEventId !== undefined && !isId(task.resultEventId))
      || (task.errorCode !== undefined && (typeof task.errorCode !== 'string' || task.errorCode.length > 96))
      || (task.terminalAtWorldHours !== undefined && !isFiniteNonNegative(task.terminalAtWorldHours))
      || (task.cancellationReason !== undefined && (typeof task.cancellationReason !== 'string' || task.cancellationReason.length > 240))
      || !Array.isArray(task.evidenceRefs) || task.evidenceRefs.length > WORLD_TICK_RUNTIME_POLICY_V1.maxEvidenceRefsPerTask
      || !task.evidenceRefs.every(isId)) {
      errors.push('WORLD_SCHEDULED_TASK_INVALID');
      continue;
    }
    if (!['PENDING', 'CANCELLED'].includes(String(task.status)) && task.updatedAtWorldHours < task.dueAtWorldHours) {
      errors.push('WORLD_TASK_STATE_PRECEDES_DUE_TIME');
    }
    if (task.status === 'WAITING' && (task.lastDependencyVerdict !== 'UNKNOWN' || !task.lastDependencyFingerprint)) {
      errors.push('WORLD_TASK_WAITING_WITHOUT_DEPENDENCY_EVIDENCE');
    }
    if (task.status === 'RETRY_WAIT' && task.nextRetryAtWorldHours === undefined) errors.push('WORLD_TASK_RETRY_TRIGGER_MISSING');
    if (['COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED', 'BLOCKED'].includes(String(task.status)) && task.terminalAtWorldHours === undefined) errors.push('WORLD_TASK_TERMINAL_TIME_MISSING');
    if (!['COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED', 'BLOCKED'].includes(String(task.status)) && task.terminalAtWorldHours !== undefined) errors.push('WORLD_TASK_TERMINAL_TIME_OUTSIDE_TERMINAL');
    if (task.status === 'BLOCKED' && !['FALSE', 'CONFLICT'].includes(String(task.lastDependencyVerdict))) errors.push('WORLD_TASK_BLOCKED_WITHOUT_NEGATIVE_DEPENDENCY_VERDICT');
    if (task.status === 'READY' && task.lastDependencyVerdict !== 'TRUE') errors.push('WORLD_TASK_READY_WITHOUT_TRUE_DEPENDENCY_VERDICT');
    if (['READY', 'RUNNING', 'COMPLETED'].includes(String(task.status))
      && task.lastActorResolution !== undefined && task.lastActorResolution !== 'TRUE') errors.push('WORLD_TASK_EXECUTABLE_WITHOUT_RESOLVED_ACTOR');
    if (['READY', 'RUNNING', 'COMPLETED'].includes(String(task.status)) && task.evidenceRefs.length > 0
      && task.lastEvidenceResolution !== undefined && task.lastEvidenceResolution !== 'TRUE') errors.push('WORLD_TASK_EXECUTABLE_WITHOUT_RESOLVED_EVIDENCE');
    if (task.status === 'CANCELLED' && !task.cancellationReason) errors.push('WORLD_TASK_CANCEL_REASON_MISSING');
    if (task.status !== 'CANCELLED' && task.cancellationReason !== undefined) errors.push('WORLD_TASK_CANCEL_REASON_OUTSIDE_CANCELLED');
    if (task.status !== 'RETRY_WAIT' && task.nextRetryAtWorldHours !== undefined) errors.push('WORLD_TASK_RETRY_TRIGGER_OUTSIDE_RETRY_WAIT');
    if (task.status === 'COMPLETED' && !task.resultEventId && task.taskType === WORLD_SIGNAL_PUBLISH_TASK) errors.push('WORLD_SIGNAL_TASK_RESULT_MISSING');
    taskIds.add(task.taskId);
    idempotencyKeys.add(task.idempotencyKey);
  }

  const hasArchiveFields = ['taskTombstones', 'nextTaskArchiveSequence', 'archivedTaskCount', 'archivedThroughSequence']
    .some(key => Object.prototype.hasOwnProperty.call(value, key));
  const tombstones = Array.isArray(value.taskTombstones) ? value.taskTombstones : [];
  if (hasArchiveFields) {
    if (!Array.isArray(value.taskTombstones) || tombstones.length > WORLD_TICK_RUNTIME_POLICY_V1.maxTaskTombstones
      || !isSafeCount(value.nextTaskArchiveSequence) || !isSafeCount(value.archivedTaskCount)
      || !isSafeCount(value.archivedThroughSequence)
      || value.archivedTaskCount !== tombstones.length
      || value.archivedThroughSequence !== tombstones.length
      || value.nextTaskArchiveSequence !== tombstones.length + 1) {
      errors.push('WORLD_TASK_ARCHIVE_WATERMARK_INVALID');
    }
  }
  let previousArchiveSequence = 0;
  for (const tombstone of tombstones) {
    if (!isRecord(tombstone) || tombstone.schemaVersion !== 1 || !isId(tombstone.taskId) || taskIds.has(tombstone.taskId)
      || !isSafeCount(tombstone.taskVersion) || tombstone.taskVersion < 1
      || !isId(tombstone.idempotencyKey) || idempotencyKeys.has(tombstone.idempotencyKey)
      || typeof tombstone.requestFingerprint !== 'string' || !/^[a-f0-9]{16}$/.test(tombstone.requestFingerprint)
      || !isId(tombstone.actorId) || !isEventType(tombstone.taskType)
      || !['BLOCKED', 'COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(String(tombstone.status))
      || !isFiniteNonNegative(tombstone.createdAtWorldHours) || !isFiniteNonNegative(tombstone.terminalAtWorldHours)
      || !isFiniteNonNegative(tombstone.archivedAtWorldHours) || tombstone.archivedAtWorldHours < tombstone.terminalAtWorldHours
      || !isSafeCount(tombstone.archiveSequence) || tombstone.archiveSequence !== previousArchiveSequence + 1
      || !Array.isArray(tombstone.dependencies) || tombstone.dependencies.length > WORLD_TICK_RUNTIME_POLICY_V1.maxDependenciesPerTask
      || !tombstone.dependencies.every(validateDependency) || !['ALL', 'ANY'].includes(String(tombstone.dependencyMode))
      || (tombstone.lastDependencyVerdict !== undefined && !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(String(tombstone.lastDependencyVerdict)))
      || (tombstone.lastActorResolution !== undefined && !['TRUE', 'FALSE', 'UNKNOWN'].includes(String(tombstone.lastActorResolution)))
      || (tombstone.lastEvidenceResolution !== undefined && !['TRUE', 'FALSE', 'UNKNOWN'].includes(String(tombstone.lastEvidenceResolution)))
      || (tombstone.resultEventId !== undefined && !isId(tombstone.resultEventId))
      || (tombstone.resultEventType !== undefined && !isEventType(tombstone.resultEventType))
      || (tombstone.resultEventSequence !== undefined && (!isSafeCount(tombstone.resultEventSequence) || tombstone.resultEventSequence < 1))
      || (tombstone.errorCode !== undefined && (typeof tombstone.errorCode !== 'string' || tombstone.errorCode.length > 96))
      || (tombstone.cancellationReason !== undefined && (typeof tombstone.cancellationReason !== 'string' || tombstone.cancellationReason.length > 240))
      || !Array.isArray(tombstone.evidenceRefs) || tombstone.evidenceRefs.length > WORLD_TICK_RUNTIME_POLICY_V1.maxEvidenceRefsPerTask
      || !tombstone.evidenceRefs.every(isId)) {
      errors.push('WORLD_SCHEDULED_TASK_TOMBSTONE_INVALID');
      continue;
    }
    if (tombstone.status === 'CANCELLED' && !tombstone.cancellationReason) errors.push('WORLD_TASK_TOMBSTONE_CANCEL_REASON_MISSING');
    if (tombstone.status === 'COMPLETED' && tombstone.taskType === WORLD_SIGNAL_PUBLISH_TASK && !tombstone.resultEventId) errors.push('WORLD_TASK_TOMBSTONE_RESULT_MISSING');
    previousArchiveSequence = tombstone.archiveSequence;
    taskIds.add(tombstone.taskId);
    idempotencyKeys.add(tombstone.idempotencyKey);
  }
  if (hasArchiveFields && previousArchiveSequence !== Number(value.archivedThroughSequence)) errors.push('WORLD_TASK_ARCHIVE_SEQUENCE_GAP');

  // Known task dependencies remain acyclic across active rows and compact receipts.
  // Missing references are UNKNOWN prerequisites and may be satisfied later.
  const taskById = new Map([...tasks, ...tombstones].filter(isRecord).map(task => [String(task.taskId), task]));
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (taskId: string): void => {
    if (visiting.has(taskId)) { errors.push('WORLD_TASK_DEPENDENCY_CYCLE'); return; }
    if (visited.has(taskId)) return;
    visiting.add(taskId);
    const task = taskById.get(taskId);
    for (const dependency of Array.isArray(task?.dependencies) ? task.dependencies : []) {
      if (dependency?.kind === 'task' && taskById.has(dependency.taskId)) visit(dependency.taskId);
    }
    visiting.delete(taskId);
    visited.add(taskId);
  };
  for (const taskId of taskById.keys()) visit(taskId);
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}

function canonicalTaskInput(input: CreateWorldScheduledTaskInput): Record<string, unknown> {
  return {
    taskId: input.taskId, idempotencyKey: input.idempotencyKey, actorId: input.actorId,
    taskType: input.taskType, payload: input.payload, createdAtWorldHours: input.createdAtWorldHours,
    dueAtWorldHours: input.dueAtWorldHours, deadlineAtWorldHours: input.deadlineAtWorldHours ?? null,
    priority: input.priority ?? 0,
    dependencies: [...(input.dependencies || [])].map(row => ({ ...row })),
    dependencyMode: input.dependencyMode ?? 'ALL', maxRetries: input.maxRetries ?? WORLD_TICK_RUNTIME_POLICY_V1.defaultMaxRetries,
    retryDelayHours: input.retryDelayHours ?? WORLD_TICK_RUNTIME_POLICY_V1.defaultRetryDelayHours,
    evidenceRefs: sortedUnique(input.evidenceRefs || []),
  };
}

function validateCreateInput(input: CreateWorldScheduledTaskInput): void {
  if (!isRecord(input) || !isId(input.taskId) || !isId(input.idempotencyKey) || !isId(input.actorId)
    || !isEventType(input.taskType) || !isRecord(input.payload) || !validatePayloadForTask(input.taskType, input.payload)
    || !isFiniteNonNegative(input.createdAtWorldHours) || !isFiniteNonNegative(input.dueAtWorldHours)
    || input.dueAtWorldHours < input.createdAtWorldHours
    || (input.deadlineAtWorldHours !== undefined && (!isFiniteNonNegative(input.deadlineAtWorldHours) || input.deadlineAtWorldHours < input.dueAtWorldHours))
    || (input.priority !== undefined && (!Number.isSafeInteger(input.priority) || Math.abs(input.priority) > WORLD_TICK_RUNTIME_POLICY_V1.maxPriority))
    || (input.dependencyMode !== undefined && !['ALL', 'ANY'].includes(input.dependencyMode))
    || !Array.isArray(input.dependencies ?? []) || (input.dependencies || []).length > WORLD_TICK_RUNTIME_POLICY_V1.maxDependenciesPerTask
    || !(input.dependencies || []).every(validateDependency)
    || (input.maxRetries !== undefined && (!Number.isSafeInteger(input.maxRetries) || input.maxRetries < 0 || input.maxRetries > WORLD_TICK_RUNTIME_POLICY_V1.maxRetryCount))
    || (input.retryDelayHours !== undefined && (!isFiniteNonNegative(input.retryDelayHours) || input.retryDelayHours > 24 * 365))
    || !Array.isArray(input.evidenceRefs ?? []) || (input.evidenceRefs || []).length > WORLD_TICK_RUNTIME_POLICY_V1.maxEvidenceRefsPerTask
    || !(input.evidenceRefs || []).every(isId)) {
    throw new Error('WORLD_SCHEDULED_TASK_INPUT_INVALID');
  }
  if (input.taskType === WORLD_SIGNAL_PUBLISH_TASK && !isEventType(input.payload.signalType)) {
    throw new Error('WORLD_SIGNAL_TASK_PAYLOAD_INVALID');
  }
}

export function compactTerminalWorldScheduledTasks(
  inputState: WorldTickRuntimeState,
  atWorldHours: number,
  targetRemainingTasks = WORLD_TICK_RUNTIME_POLICY_V1.compactTaskTarget,
): WorldTickRuntimeState {
  const state = normalizeWorldTickRuntimeState(inputState);
  const validation = validateWorldTickRuntimeState(state);
  if (!validation.valid || !isFiniteNonNegative(atWorldHours)
    || !Number.isSafeInteger(targetRemainingTasks) || targetRemainingTasks < 0
    || targetRemainingTasks > WORLD_TICK_RUNTIME_POLICY_V1.maxTasks) {
    throw new Error('WORLD_TASK_COMPACTION_INPUT_INVALID');
  }
  if (state.tasks.length <= targetRemainingTasks
    || state.taskTombstones.length >= WORLD_TICK_RUNTIME_POLICY_V1.maxTaskTombstones) return state;

  const pinnedTaskIds = new Set<string>();
  for (const task of state.tasks) {
    if (isTerminal(task.status)) continue;
    for (const dependency of task.dependencies) if (dependency.kind === 'task') pinnedTaskIds.add(dependency.taskId);
    for (const reference of task.evidenceRefs) pinnedTaskIds.add(reference);
  }
  const candidates = state.tasks.filter(task => isTerminal(task.status) && !pinnedTaskIds.has(task.taskId))
    .sort((a, b) => (a.terminalAtWorldHours ?? a.updatedAtWorldHours) - (b.terminalAtWorldHours ?? b.updatedAtWorldHours)
      || a.createdAtWorldHours - b.createdAtWorldHours || a.taskId.localeCompare(b.taskId));
  const archiveCapacity = Math.min(
    WORLD_TICK_RUNTIME_POLICY_V1.maxTaskArchivesPerPass,
    WORLD_TICK_RUNTIME_POLICY_V1.maxTaskTombstones - state.taskTombstones.length,
  );
  const archiveCount = Math.min(candidates.length, state.tasks.length - targetRemainingTasks, archiveCapacity);
  if (archiveCount <= 0) return state;

  const archivedIds = new Set(candidates.slice(0, archiveCount).map(task => task.taskId));
  let nextSequence = state.nextTaskArchiveSequence;
  const tombstones = candidates.slice(0, archiveCount).map(task => {
    const resultEvent = task.resultEventId ? state.events.find(event => event.eventId === task.resultEventId) : undefined;
    const terminalAtWorldHours = task.terminalAtWorldHours ?? task.updatedAtWorldHours;
    const tombstone: WorldScheduledTaskTombstone = {
      schemaVersion: 1,
      taskId: task.taskId,
      taskVersion: task.taskVersion,
      idempotencyKey: task.idempotencyKey,
      requestFingerprint: task.requestFingerprint,
      actorId: task.actorId,
      taskType: task.taskType,
      status: task.status as WorldScheduledTaskTombstone['status'],
      createdAtWorldHours: task.createdAtWorldHours,
      terminalAtWorldHours,
      archivedAtWorldHours: Math.max(atWorldHours, terminalAtWorldHours),
      archiveSequence: nextSequence++,
      dependencies: task.dependencies.map(row => ({ ...row })),
      dependencyMode: task.dependencyMode,
      ...(task.lastDependencyVerdict ? { lastDependencyVerdict: task.lastDependencyVerdict } : {}),
      ...(task.lastActorResolution ? { lastActorResolution: task.lastActorResolution } : {}),
      ...(task.lastEvidenceResolution ? { lastEvidenceResolution: task.lastEvidenceResolution } : {}),
      ...(task.resultEventId ? { resultEventId: task.resultEventId } : {}),
      ...(resultEvent?.eventType ? { resultEventType: resultEvent.eventType }
        : typeof task.payload.signalType === 'string' ? { resultEventType: task.payload.signalType } : {}),
      ...(resultEvent?.sequence ? { resultEventSequence: resultEvent.sequence } : {}),
      ...(task.errorCode ? { errorCode: task.errorCode } : {}),
      ...(task.cancellationReason ? { cancellationReason: task.cancellationReason } : {}),
      evidenceRefs: [...task.evidenceRefs],
    };
    return tombstone;
  });
  const next: WorldTickRuntimeState = {
    ...state,
    revision: state.revision + 1,
    tasks: state.tasks.filter(task => !archivedIds.has(task.taskId)),
    taskTombstones: [...state.taskTombstones, ...tombstones],
    nextTaskArchiveSequence: nextSequence,
    archivedTaskCount: state.archivedTaskCount + tombstones.length,
    archivedThroughSequence: nextSequence - 1,
  };
  const nextValidation = validateWorldTickRuntimeState(next);
  if (!nextValidation.valid) throw new Error(`WORLD_TASK_COMPACTION_STATE_INVALID:${nextValidation.errors.join(',')}`);
  return next;
}

export function readWorldScheduledTask(stateInput: WorldTickRuntimeState, taskId: string): {
  verdict: 'TRUE' | 'UNKNOWN';
  task: WorldScheduledTask | WorldScheduledTaskTombstone | null;
  archived: boolean;
} {
  const state = normalizeWorldTickRuntimeState(stateInput);
  if (!isId(taskId) || !validateWorldTickRuntimeState(state).valid) return { verdict: 'UNKNOWN', task: null, archived: false };
  const task = state.tasks.find(row => row.taskId === taskId);
  if (task) return { verdict: 'TRUE', task, archived: false };
  const tombstone = state.taskTombstones.find(row => row.taskId === taskId);
  return tombstone
    ? { verdict: 'TRUE', task: tombstone, archived: true }
    : { verdict: 'UNKNOWN', task: null, archived: false };
}

export function enqueueWorldScheduledTask(stateInput: WorldTickRuntimeState, input: CreateWorldScheduledTaskInput): WorldTickRuntimeTransition {
  let state = normalizeWorldTickRuntimeState(stateInput);
  const currentValidation = validateWorldTickRuntimeState(state);
  if (!currentValidation.valid) throw new Error(`WORLD_TICK_RUNTIME_STATE_INVALID:${currentValidation.errors.join(',')}`);
  validateCreateInput(input);
  const requestFingerprint = fingerprint(canonicalTaskInput(input));
  const existingById = state.tasks.find(task => task.taskId === input.taskId)
    || state.taskTombstones.find(task => task.taskId === input.taskId);
  const existingByKey = state.tasks.find(task => task.idempotencyKey === input.idempotencyKey)
    || state.taskTombstones.find(task => task.idempotencyKey === input.idempotencyKey);
  const existing = existingById || existingByKey;
  if (existing) {
    if (existing.taskId !== input.taskId || existing.idempotencyKey !== input.idempotencyKey
      || existing.requestFingerprint !== requestFingerprint) {
      throw new Error('WORLD_SCHEDULED_TASK_IDEMPOTENCY_CONFLICT');
    }
    return { state, task: existing, idempotentReplay: true };
  }
  if (state.tasks.length >= WORLD_TICK_RUNTIME_POLICY_V1.compactTaskThreshold) {
    state = compactTerminalWorldScheduledTasks(state, input.createdAtWorldHours);
  }
  if (state.tasks.length >= WORLD_TICK_RUNTIME_POLICY_V1.maxTasks) throw new Error('WORLD_SCHEDULED_TASK_CAPACITY_EXCEEDED');
  const task: WorldScheduledTask = {
    schemaVersion: 1,
    taskId: input.taskId,
    taskVersion: 1,
    idempotencyKey: input.idempotencyKey,
    requestFingerprint,
    actorId: input.actorId,
    taskType: input.taskType,
    payload: JSON.parse(JSON.stringify(input.payload)) as Record<string, unknown>,
    createdAtWorldHours: input.createdAtWorldHours,
    updatedAtWorldHours: input.createdAtWorldHours,
    dueAtWorldHours: input.dueAtWorldHours,
    ...(input.deadlineAtWorldHours !== undefined ? { deadlineAtWorldHours: input.deadlineAtWorldHours } : {}),
    priority: input.priority ?? 0,
    dependencies: (input.dependencies || []).map(row => ({ ...row })),
    dependencyMode: input.dependencyMode ?? 'ALL',
    status: 'PENDING',
    retryCount: 0,
    maxRetries: input.maxRetries ?? WORLD_TICK_RUNTIME_POLICY_V1.defaultMaxRetries,
    retryDelayHours: input.retryDelayHours ?? WORLD_TICK_RUNTIME_POLICY_V1.defaultRetryDelayHours,
    lastEvaluatedQueueRevision: state.revision + 1,
    evidenceRefs: sortedUnique(input.evidenceRefs || []),
  };
  const next: WorldTickRuntimeState = { ...state, revision: state.revision + 1, tasks: [...state.tasks, task] };
  const validation = validateWorldTickRuntimeState(next);
  if (!validation.valid) throw new Error(`WORLD_SCHEDULED_TASK_GRAPH_INVALID:${validation.errors.join(',')}`);
  return { state: next, task, idempotentReplay: false };
}

export function cancelWorldScheduledTask(
  state: WorldTickRuntimeState,
  taskId: string,
  atWorldHours: number,
  reason: string,
): WorldTickRuntimeTransition | null {
  state = normalizeWorldTickRuntimeState(state);
  if (!validateWorldTickRuntimeState(state).valid || !isId(taskId) || !isFiniteNonNegative(atWorldHours) || typeof reason !== 'string' || !reason.trim() || reason.length > 240) {
    throw new Error('WORLD_SCHEDULED_TASK_CANCEL_INPUT_INVALID');
  }
  const current = state.tasks.find(task => task.taskId === taskId);
  if (!current) {
    const archived = state.taskTombstones.find(task => task.taskId === taskId);
    return archived ? { state, task: archived, idempotentReplay: true } : null;
  }
  if (atWorldHours < current.createdAtWorldHours) throw new Error('WORLD_SCHEDULED_TASK_CANCEL_PRECEDES_CREATION');
  if (['COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED', 'BLOCKED'].includes(current.status)) {
    return { state, task: current, idempotentReplay: true };
  }
  const task: WorldScheduledTask = {
    ...current, taskVersion: current.taskVersion + 1, updatedAtWorldHours: atWorldHours,
    status: 'CANCELLED', terminalAtWorldHours: atWorldHours, cancellationReason: reason.trim(),
    nextRetryAtWorldHours: undefined,
  };
  const next = { ...state, revision: state.revision + 1, tasks: state.tasks.map(row => row.taskId === taskId ? task : row) };
  const validation = validateWorldTickRuntimeState(next);
  if (!validation.valid) throw new Error(`WORLD_SCHEDULED_TASK_CANCEL_STATE_INVALID:${validation.errors.join(',')}`);
  return { state: next, task, idempotentReplay: false };
}

function appendRuntimeEvent(
  state: WorldTickRuntimeState,
  event: Omit<WorldRuntimeEvent, 'sequence' | 'recordedAt' | 'schemaVersion' | 'epistemicClass'>,
): { state: WorldTickRuntimeState; event: WorldRuntimeEvent; added: boolean } {
  const existing = state.events.find(row => row.eventId === event.eventId);
  if (existing) {
    const comparable = { ...event, sequence: existing.sequence, recordedAt: existing.recordedAt, schemaVersion: 1, epistemicClass: 'runtime_signal' as const };
    if (stableStringify(existing) !== stableStringify(comparable)) throw new Error('WORLD_RUNTIME_EVENT_IDEMPOTENCY_CONFLICT');
    return { state, event: existing, added: false };
  }
  let events = [...state.events];
  let droppedEventCount = state.droppedEventCount;
  let droppedThroughSequence = state.droppedThroughSequence;
  if (events.length >= WORLD_TICK_RUNTIME_POLICY_V1.maxEvents) {
    const activeTasks = state.tasks.filter(task => !isTerminal(task.status));
    const activeRefs = new Set(activeTasks.flatMap(task => [
      ...task.dependencies.filter((dep): dep is Extract<WorldTaskDependency, { kind: 'event' }> => dep.kind === 'event')
        .map(dep => dep.eventId),
      ...task.evidenceRefs,
    ]));
    for (const task of activeTasks) {
      for (const dependency of task.dependencies) {
        if (dependency.kind !== 'event_type') continue;
        const tombstoneMatch = state.taskTombstones
          .filter(row => row.resultEventType === dependency.eventType
            && (row.resultEventSequence ?? Number.MAX_SAFE_INTEGER) > (dependency.afterSequence ?? 0))
          .sort((a, b) => (a.resultEventSequence ?? Number.MAX_SAFE_INTEGER) - (b.resultEventSequence ?? Number.MAX_SAFE_INTEGER))[0];
        const firstMatch = events.filter(row => row.eventType === dependency.eventType
          && row.sequence > (dependency.afterSequence ?? 0)).sort((a, b) => a.sequence - b.sequence)[0];
        if (firstMatch && (!tombstoneMatch || firstMatch.sequence < (tombstoneMatch.resultEventSequence ?? Number.MAX_SAFE_INTEGER))) {
          activeRefs.add(firstMatch.eventId);
        }
      }
    }
    // Drop only the oldest contiguous event. This keeps droppedThroughSequence a
    // truthful watermark; never create holes by evicting later unpinned evidence.
    if (events.length === 0 || activeRefs.has(events[0].eventId)) {
      throw new Error('WORLD_RUNTIME_EVENT_RETENTION_BLOCKED_BY_ACTIVE_DEPENDENCIES');
    }
    const [removed] = events.splice(0, 1);
    droppedEventCount += 1;
    droppedThroughSequence = Math.max(droppedThroughSequence, removed.sequence);
  }
  const created: WorldRuntimeEvent = {
    schemaVersion: 1,
    ...event,
    sequence: state.nextEventSequence,
    recordedAt: Date.now(),
    epistemicClass: 'runtime_signal',
    evidenceRefs: sortedUnique(event.evidenceRefs),
    payload: JSON.parse(JSON.stringify(event.payload)) as Record<string, unknown>,
  };
  events.push(created);
  const next = {
    ...state, revision: state.revision + 1, nextEventSequence: state.nextEventSequence + 1,
    droppedEventCount, droppedThroughSequence, events,
  };
  return { state: next, event: created, added: true };
}

function findTaskRecord(
  state: WorldTickRuntimeState,
  taskId: string,
): WorldScheduledTask | WorldScheduledTaskTombstone | undefined {
  return state.tasks.find(row => row.taskId === taskId) || state.taskTombstones.find(row => row.taskId === taskId);
}

function hasEventEvidence(state: WorldTickRuntimeState, eventId: string): boolean {
  return state.events.some(row => row.eventId === eventId)
    || state.taskTombstones.some(row => row.resultEventId === eventId);
}

function hasEventTypeEvidence(state: WorldTickRuntimeState, eventType: string, afterSequence = 0): boolean {
  return state.events.some(row => row.eventType === eventType && row.sequence > afterSequence)
    || state.taskTombstones.some(row => row.resultEventType === eventType
      && row.resultEventSequence !== undefined && row.resultEventSequence > afterSequence);
}

function evaluateDependencies(
  state: WorldTickRuntimeState,
  task: WorldScheduledTask,
): 'TRUE' | 'FALSE' | 'UNKNOWN' | 'CONFLICT' {
  if (task.dependencies.length === 0) return 'TRUE';
  const verdicts: Array<'TRUE' | 'FALSE' | 'UNKNOWN' | 'CONFLICT'> = task.dependencies.map(dependency => {
    if (dependency.kind === 'task') {
      const prerequisite = findTaskRecord(state, dependency.taskId);
      if (!prerequisite) return 'UNKNOWN' as const;
      if (prerequisite.status === 'COMPLETED') return 'TRUE' as const;
      if (['FAILED', 'CANCELLED', 'EXPIRED', 'BLOCKED'].includes(prerequisite.status)) return 'FALSE' as const;
      return 'UNKNOWN' as const;
    }
    if (dependency.kind === 'event') {
      return hasEventEvidence(state, dependency.eventId) ? 'TRUE' as const : 'UNKNOWN' as const;
    }
    return hasEventTypeEvidence(state, dependency.eventType, dependency.afterSequence ?? 0)
      ? 'TRUE' as const : 'UNKNOWN' as const;
  });
  if (verdicts.includes('CONFLICT')) return 'CONFLICT';
  if (task.dependencyMode === 'ANY') {
    if (verdicts.includes('TRUE')) return 'TRUE';
    if (verdicts.every(verdict => verdict === 'FALSE')) return 'FALSE';
    return 'UNKNOWN';
  }
  if (verdicts.includes('FALSE')) return 'FALSE';
  if (verdicts.every(verdict => verdict === 'TRUE')) return 'TRUE';
  return 'UNKNOWN';
}

function isTerminal(status: WorldScheduledTaskStatus): boolean {
  return ['COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED', 'BLOCKED'].includes(status);
}

function dependencyFingerprint(
  state: WorldTickRuntimeState,
  task: WorldScheduledTask,
  actorResolution: WorldTaskReferenceVerdict,
  evidenceResolution: WorldTaskReferenceVerdict,
): string {
  const evidence = task.dependencies.map(dependency => {
    if (dependency.kind === 'task') {
      const prerequisite = findTaskRecord(state, dependency.taskId);
      return ['task', dependency.taskId, prerequisite?.status ?? 'MISSING', prerequisite?.taskVersion ?? 0,
        Boolean(prerequisite && 'archiveSequence' in prerequisite)];
    }
    if (dependency.kind === 'event') {
      const event = state.events.find(row => row.eventId === dependency.eventId);
      const tombstone = state.taskTombstones.find(row => row.resultEventId === dependency.eventId);
      return ['event', dependency.eventId, event?.sequence ?? tombstone?.resultEventSequence ?? 0,
        Boolean(tombstone)];
    }
    const event = state.events.filter(row => row.eventType === dependency.eventType && row.sequence > (dependency.afterSequence ?? 0))
      .sort((a, b) => a.sequence - b.sequence)[0];
    const tombstone = state.taskTombstones.filter(row => row.resultEventType === dependency.eventType
      && row.resultEventSequence !== undefined && row.resultEventSequence > (dependency.afterSequence ?? 0))
      .sort((a, b) => (a.resultEventSequence ?? 0) - (b.resultEventSequence ?? 0))[0];
    const eventSequence = event?.sequence ?? tombstone?.resultEventSequence ?? 0;
    return ['event_type', dependency.eventType, dependency.afterSequence ?? 0, eventSequence, Boolean(tombstone)];
  });
  return fingerprint({ mode: task.dependencyMode, evidence, actorResolution, evidenceResolution });
}

function updateTask(state: WorldTickRuntimeState, taskId: string, patch: Partial<WorldScheduledTask>, nowHours: number): WorldTickRuntimeState {
  return {
    ...state,
    revision: state.revision + 1,
    tasks: state.tasks.map(task => task.taskId === taskId
      ? { ...task, ...patch, taskVersion: task.taskVersion + 1, updatedAtWorldHours: nowHours }
      : task),
  };
}

export function transitionReadyWorldScheduledTask(
  inputState: WorldTickRuntimeState,
  input: {
    taskId: string;
    action: 'start' | 'complete' | 'block';
    atWorldHours: number;
    errorCode?: string;
    domainEventId?: string;
    resultPayload?: Record<string, unknown>;
  },
): { state: WorldTickRuntimeState; task: WorldScheduledTask; event?: WorldRuntimeEvent } {
  const state = normalizeWorldTickRuntimeState(inputState);
  if (!validateWorldTickRuntimeState(state).valid || !isId(input.taskId) || !isFiniteNonNegative(input.atWorldHours)) {
    throw new Error('WORLD_TASK_EXECUTION_TRANSITION_INVALID');
  }
  const current = state.tasks.find(task => task.taskId === input.taskId);
  if (!current) throw new Error('WORLD_TASK_EXECUTION_TARGET_UNKNOWN');
  if (input.action === 'start') {
    if (current.status !== 'READY' || current.taskType === WORLD_SIGNAL_PUBLISH_TASK) throw new Error('WORLD_TASK_NOT_READY_FOR_DOMAIN_EXECUTOR');
    const next = updateTask(state, current.taskId, {
      status: 'RUNNING', retryCount: current.retryCount + 1, lastAttemptAtWorldHours: input.atWorldHours,
      lastEvaluatedAtWorldHours: input.atWorldHours, lastEvaluatedQueueRevision: state.revision,
    }, input.atWorldHours);
    return { state: next, task: next.tasks.find(task => task.taskId === current.taskId)! };
  }
  if (input.action === 'block') {
    if (current.status !== 'READY') throw new Error('WORLD_TASK_NOT_READY_FOR_BLOCK');
    const errorCode = typeof input.errorCode === 'string' && /^[A-Z0-9_]{1,96}$/.test(input.errorCode)
      ? input.errorCode : 'WORLD_TASK_DOMAIN_PRECONDITION_FAILED';
    const next = updateTask(state, current.taskId, {
      status: 'BLOCKED', errorCode, terminalAtWorldHours: input.atWorldHours,
      lastDependencyVerdict: 'FALSE', nextRetryAtWorldHours: undefined,
    }, input.atWorldHours);
    return { state: next, task: next.tasks.find(task => task.taskId === current.taskId)! };
  }
  if (current.status !== 'RUNNING' || typeof input.domainEventId !== 'string' || !input.domainEventId.trim()) {
    throw new Error('WORLD_TASK_NOT_RUNNING_FOR_COMPLETION');
  }
  const eventId = `task.result:${fingerprint({ taskId: current.taskId, idempotencyKey: current.idempotencyKey, domainEventId: input.domainEventId })}`;
  const appended = appendRuntimeEvent(state, {
    eventId, eventType: `${current.taskType}.completed`, eventTimeHours: input.atWorldHours,
    source: 'scheduled_task', sourceRef: current.taskId, actorId: current.actorId,
    correlationId: current.idempotencyKey, causationId: input.domainEventId,
    evidenceRefs: [input.domainEventId],
    payload: { taskId: current.taskId, domainEventId: input.domainEventId,
      ...(input.resultPayload || {}) },
  });
  const next = updateTask(appended.state, current.taskId, {
    status: 'COMPLETED', resultEventId: appended.event.eventId, terminalAtWorldHours: input.atWorldHours,
    lastDependencyVerdict: 'TRUE', nextRetryAtWorldHours: undefined, errorCode: undefined,
  }, input.atWorldHours);
  return { state: next, task: next.tasks.find(task => task.taskId === current.taskId)!, event: appended.event };
}

export function processWorldTickRuntime(
  initial: WorldTickRuntimeState,
  input: {
    tickId: string;
    fromWorldHours: number;
    toWorldHours: number;
    resolveActor?: (actorId: string) => WorldTaskReferenceVerdict;
    resolveEvidence?: (evidenceRefs: readonly string[]) => WorldTaskReferenceVerdict;
  },
): WorldTickRuntimeProcessResult {
  const normalizedInitial = normalizeWorldTickRuntimeState(initial);
  const validation = validateWorldTickRuntimeState(normalizedInitial);
  if (!validation.valid) throw new Error(`WORLD_TICK_RUNTIME_STATE_INVALID:${validation.errors.join(',')}`);
  if (!isId(input.tickId) || !isFiniteNonNegative(input.fromWorldHours) || !isFiniteNonNegative(input.toWorldHours)
    || input.toWorldHours < input.fromWorldHours) throw new Error('WORLD_TICK_INTERVAL_INVALID');

  let state = normalizedInitial;
  const resolveActor = input.resolveActor || ((actorId: string): WorldTaskReferenceVerdict => actorId === 'system' ? 'TRUE' : 'UNKNOWN');
  const resolveEvidence = input.resolveEvidence || ((refs: readonly string[]): WorldTaskReferenceVerdict => refs.length === 0 ? 'TRUE' : 'UNKNOWN');
  const normalizeReferenceVerdict = (value: unknown): WorldTaskReferenceVerdict =>
    value === 'TRUE' || value === 'FALSE' || value === 'UNKNOWN' ? value : 'UNKNOWN';
  const actorVerdictFor = (task: WorldScheduledTask): WorldTaskReferenceVerdict => {
    try { return normalizeReferenceVerdict(resolveActor(task.actorId)); } catch { return 'UNKNOWN'; }
  };
  const evidenceVerdictFor = (task: WorldScheduledTask): WorldTaskReferenceVerdict => {
    if (task.evidenceRefs.length === 0) return 'TRUE';
    try { return normalizeReferenceVerdict(resolveEvidence(task.evidenceRefs)); } catch { return 'UNKNOWN'; }
  };
  const dependencyFingerprintFor = (current: WorldTickRuntimeState, task: WorldScheduledTask): string =>
    dependencyFingerprint(current, task, actorVerdictFor(task), evidenceVerdictFor(task));
  const timeEvent = appendRuntimeEvent(state, {
    eventId: `time:${input.tickId}`,
    eventType: 'world.time.advanced',
    eventTimeHours: input.toWorldHours,
    source: 'world_tick',
    sourceRef: input.tickId,
    actorId: 'system',
    correlationId: input.tickId,
    evidenceRefs: [],
    payload: { fromWorldHours: input.fromWorldHours, toWorldHours: input.toWorldHours, tickId: input.tickId },
  });
  state = timeEvent.state;
  const eventIds = timeEvent.added ? [timeEvent.event.eventId] : [];
  const processedTaskIds = new Set<string>();
  const wokeTaskIds = new Set<string>();
  const readyTaskIds = new Set<string>();
  const executedTaskIds = new Set<string>();
  const expiredTaskIds = new Set<string>();
  const blockedTaskIds = new Set<string>();
  const unhandledTaskIds = new Set<string>();
  const dueTaskIds = new Set<string>();
  const initialRevision = normalizedInitial.revision;
  let taskBudget = WORLD_TICK_RUNTIME_POLICY_V1.maxTasksPerTick;

  const isDueForEvaluation = (task: WorldScheduledTask, current: WorldTickRuntimeState): boolean => {
    if (isTerminal(task.status)) return false;
    if (task.status === 'PENDING') {
      return task.dueAtWorldHours <= input.toWorldHours
        || (task.deadlineAtWorldHours !== undefined && task.deadlineAtWorldHours <= input.toWorldHours);
    }
    if (task.status === 'WAITING') {
      return (task.deadlineAtWorldHours !== undefined && task.deadlineAtWorldHours <= input.toWorldHours)
        || dependencyFingerprintFor(current, task) !== task.lastDependencyFingerprint;
    }
    if (task.status === 'RETRY_WAIT') {
      return (task.deadlineAtWorldHours !== undefined && task.deadlineAtWorldHours <= input.toWorldHours)
        || (task.nextRetryAtWorldHours !== undefined && task.nextRetryAtWorldHours <= input.toWorldHours);
    }
    if (task.status === 'RUNNING') return true; // Recover a task left mid-attempt by an interrupted older runtime.
    return task.status === 'READY' && isRegisteredWorldTaskExecutor(task.taskType);
  };

  for (let pass = 0; pass < WORLD_TICK_RUNTIME_POLICY_V1.maxWakePassesPerTick && taskBudget > 0; pass += 1) {
    let progressed = false;
    const candidates = state.tasks
      .filter(task => isDueForEvaluation(task, state))
      .sort((a, b) => b.priority - a.priority || a.dueAtWorldHours - b.dueAtWorldHours
        || a.createdAtWorldHours - b.createdAtWorldHours || a.taskId.localeCompare(b.taskId));

    for (let index = 0; index < candidates.length; index += 1) {
      const candidate = candidates[index];
      if (taskBudget <= 0) break;
      const current = state.tasks.find(row => row.taskId === candidate.taskId);
      if (!current || isTerminal(current.status) || !isDueForEvaluation(current, state)) continue;
      taskBudget -= 1;
      if (current.dueAtWorldHours <= input.toWorldHours) dueTaskIds.add(current.taskId);

      if (current.deadlineAtWorldHours !== undefined && input.toWorldHours >= current.deadlineAtWorldHours) {
        state = updateTask(state, current.taskId, {
          status: 'EXPIRED', terminalAtWorldHours: input.toWorldHours, nextRetryAtWorldHours: undefined,
          lastEvaluatedAtWorldHours: input.toWorldHours, lastEvaluatedQueueRevision: state.revision,
          lastDependencyFingerprint: dependencyFingerprintFor(state, current),
        }, input.toWorldHours);
        expiredTaskIds.add(current.taskId);
        processedTaskIds.add(current.taskId);
        progressed = true;
        continue;
      }

      if (current.status === 'RUNNING') {
        // A RUNNING record should normally be rolled back with its parent tick. If
        // encountered after legacy recovery, never execute it blindly twice.
        state = updateTask(state, current.taskId, {
          status: 'RETRY_WAIT', nextRetryAtWorldHours: input.toWorldHours,
          errorCode: 'INTERRUPTED_ATTEMPT_RECOVERED',
          lastEvaluatedAtWorldHours: input.toWorldHours, lastEvaluatedQueueRevision: state.revision,
        }, input.toWorldHours);
        processedTaskIds.add(current.taskId);
        progressed = true;
        continue;
      }
      if (current.dueAtWorldHours > input.toWorldHours) continue;
      if (current.status === 'RETRY_WAIT' && (current.nextRetryAtWorldHours ?? Number.POSITIVE_INFINITY) > input.toWorldHours) continue;

      const actorResolution = actorVerdictFor(current);
      const evidenceResolution = evidenceVerdictFor(current);
      const dependencyStateFingerprint = dependencyFingerprintFor(state, current);
      const dependencyVerdict = evaluateDependencies(state, current);
      const hasFalseReference = actorResolution === 'FALSE' || evidenceResolution === 'FALSE';
      const hasUnknownReference = actorResolution === 'UNKNOWN' || evidenceResolution === 'UNKNOWN';
      if (dependencyVerdict === 'FALSE' || dependencyVerdict === 'CONFLICT' || hasFalseReference) {
        const referenceError = actorResolution === 'FALSE' ? 'WORLD_TASK_ACTOR_IDENTITY_NOT_FOUND'
          : evidenceResolution === 'FALSE' ? 'WORLD_TASK_EVIDENCE_REFERENCE_INVALID' : undefined;
        state = updateTask(state, current.taskId, {
          status: 'BLOCKED', lastDependencyVerdict: dependencyVerdict === 'CONFLICT' ? 'CONFLICT' : 'FALSE',
          lastActorResolution: actorResolution, lastEvidenceResolution: evidenceResolution,
          errorCode: referenceError,
          terminalAtWorldHours: input.toWorldHours,
          lastEvaluatedAtWorldHours: input.toWorldHours, lastEvaluatedQueueRevision: state.revision,
          lastDependencyFingerprint: dependencyStateFingerprint,
          nextRetryAtWorldHours: undefined,
        }, input.toWorldHours);
        blockedTaskIds.add(current.taskId);
        processedTaskIds.add(current.taskId);
        progressed = true;
        continue;
      }
      if (dependencyVerdict === 'UNKNOWN' || hasUnknownReference) {
        const referenceError = actorResolution === 'UNKNOWN' ? 'WORLD_TASK_ACTOR_IDENTITY_UNKNOWN'
          : evidenceResolution === 'UNKNOWN' ? 'WORLD_TASK_EVIDENCE_REFERENCE_UNKNOWN' : undefined;
        state = updateTask(state, current.taskId, {
          status: 'WAITING', lastDependencyVerdict: 'UNKNOWN',
          lastActorResolution: actorResolution, lastEvidenceResolution: evidenceResolution,
          errorCode: referenceError,
          lastEvaluatedAtWorldHours: input.toWorldHours, lastEvaluatedQueueRevision: state.revision,
          lastDependencyFingerprint: dependencyStateFingerprint,
          nextRetryAtWorldHours: undefined,
        }, input.toWorldHours);
        processedTaskIds.add(current.taskId);
        progressed = true;
        continue;
      }

      if (current.status !== 'READY') {
        state = updateTask(state, current.taskId, {
          status: 'READY', lastDependencyVerdict: 'TRUE',
          lastActorResolution: actorResolution, lastEvidenceResolution: evidenceResolution,
          errorCode: undefined,
          lastEvaluatedAtWorldHours: input.toWorldHours, lastEvaluatedQueueRevision: state.revision,
          lastDependencyFingerprint: dependencyStateFingerprint,
          nextRetryAtWorldHours: undefined,
        }, input.toWorldHours);
        readyTaskIds.add(current.taskId);
        processedTaskIds.add(current.taskId);
        if (current.status === 'WAITING') wokeTaskIds.add(current.taskId);
        progressed = true;
      } else {
        readyTaskIds.add(current.taskId);
      }

      const ready = state.tasks.find(row => row.taskId === current.taskId)!;
      if (!isRegisteredWorldTaskExecutor(ready.taskType)) {
        unhandledTaskIds.add(ready.taskId);
        continue; // READY is a proposal for a domain executor, never proof of execution.
      }

      const attempt = ready.retryCount + 1;
      state = updateTask(state, ready.taskId, {
        status: 'RUNNING', retryCount: attempt, lastAttemptAtWorldHours: input.toWorldHours,
        lastEvaluatedAtWorldHours: input.toWorldHours, lastEvaluatedQueueRevision: state.revision,
      }, input.toWorldHours);
      const running = state.tasks.find(row => row.taskId === ready.taskId)!;
      try {
        const signalType = String(running.payload.signalType);
        const signal = appendRuntimeEvent(state, {
          eventId: `signal.${fingerprint({ taskId: running.taskId, attempt })}`,
          eventType: signalType,
          eventTimeHours: input.toWorldHours,
          source: 'scheduled_task',
          sourceRef: running.taskId,
          actorId: running.actorId,
          correlationId: input.tickId,
          causationId: `time:${input.tickId}`,
          evidenceRefs: [...running.evidenceRefs],
          payload: isRecord(running.payload.signalPayload) ? running.payload.signalPayload : {},
        });
        state = signal.state;
        if (signal.added) eventIds.push(signal.event.eventId);
        state = updateTask(state, running.taskId, {
          status: 'COMPLETED', resultEventId: signal.event.eventId,
          terminalAtWorldHours: input.toWorldHours, lastDependencyVerdict: 'TRUE',
          nextRetryAtWorldHours: undefined, errorCode: undefined,
        }, input.toWorldHours);
        executedTaskIds.add(running.taskId);
        progressed = true;
      } catch (error) {
        const reason = error instanceof Error ? error.message.slice(0, 96) : 'WORLD_TASK_HANDLER_FAILED';
        const canRetry = attempt <= running.maxRetries;
        state = updateTask(state, running.taskId, canRetry ? {
          status: 'RETRY_WAIT', nextRetryAtWorldHours: input.toWorldHours + Math.max(1, running.retryDelayHours),
          errorCode: reason,
        } : {
          status: 'FAILED', terminalAtWorldHours: input.toWorldHours, errorCode: reason,
        }, input.toWorldHours);
        processedTaskIds.add(running.taskId);
        progressed = true;
      }
    }
    if (!progressed) break;
  }

  // Compact terminal receipts only under queue pressure. Active tasks and their
  // referenced prerequisites remain in the live task set; tombstones retain exact
  // identity, terminal status and evidence needed for later dependency resolution.
  if (state.tasks.length >= WORLD_TICK_RUNTIME_POLICY_V1.compactTaskThreshold) {
    state = compactTerminalWorldScheduledTasks(state, input.toWorldHours);
  }

  // Keep already-READY unregistered tasks visible without burning simulation budget
  // on every tick. They remain pending executor registration and have no side effects.
  for (const task of state.tasks) {
    if (task.status === 'READY' && task.dueAtWorldHours <= input.toWorldHours
      && !isRegisteredWorldTaskExecutor(task.taskType)) {
      readyTaskIds.add(task.taskId);
      unhandledTaskIds.add(task.taskId);
    }
  }

  const deferredTaskIds = state.tasks.filter(task => isDueForEvaluation(task, state)
    && !(task.status === 'READY' && !isRegisteredWorldTaskExecutor(task.taskType)))
    .map(task => task.taskId);
  const changed = state !== normalizedInitial;
  if (changed && state.revision <= initialRevision) state = { ...state, revision: initialRevision + 1 };
  const resultClass: WorldTickProcessSummary['resultClass'] = deferredTaskIds.length > 0
    ? 'PARTIAL_BUDGET'
    : executedTaskIds.size > 0 ? 'SIGNALS_PUBLISHED'
      : unhandledTaskIds.size > 0 || readyTaskIds.size > 0 ? 'READY_PENDING_EXECUTOR' : 'NOOP';
  return {
    state,
    summary: {
      tickId: input.tickId,
      fromWorldHours: input.fromWorldHours,
      toWorldHours: input.toWorldHours,
      dueTaskIds: sortedUnique([...dueTaskIds]),
      processedTaskIds: sortedUnique([...processedTaskIds]),
      wokeTaskIds: sortedUnique([...wokeTaskIds]),
      readyTaskIds: sortedUnique([...readyTaskIds]),
      executedTaskIds: sortedUnique([...executedTaskIds]),
      expiredTaskIds: sortedUnique([...expiredTaskIds]),
      blockedTaskIds: sortedUnique([...blockedTaskIds]),
      deferredTaskIds: sortedUnique(deferredTaskIds),
      unhandledTaskIds: sortedUnique([...unhandledTaskIds]),
      eventIds: sortedUnique(eventIds),
      eventSequence: state.nextEventSequence - 1,
      resultClass,
    },
  };
}

/** Compact per-tick evidence for the DomainEvent's 8 KB result-summary envelope. */
export function buildWorldTickJournalSummary(
  summary: WorldTickProcessSummary,
  stateInput: WorldTickRuntimeState,
): Record<string, unknown> {
  const state = normalizeWorldTickRuntimeState(stateInput);
  const sets = {
    due: new Set(summary.dueTaskIds), processed: new Set(summary.processedTaskIds),
    woke: new Set(summary.wokeTaskIds), ready: new Set(summary.readyTaskIds),
    executed: new Set(summary.executedTaskIds), expired: new Set(summary.expiredTaskIds),
    blocked: new Set(summary.blockedTaskIds), deferred: new Set(summary.deferredTaskIds),
    unhandled: new Set(summary.unhandledTaskIds),
  };
  // Processed IDs are authoritative and capped by the 32-task budget. Fill spare
  // room with a deterministic deferred sample; never dump the whole waiting queue.
  const processedSamples = sortedUnique(summary.processedTaskIds).slice(0, WORLD_TICK_RUNTIME_POLICY_V1.maxTasksPerTick);
  const deferredSamples = sortedUnique(summary.deferredTaskIds.filter(id => !sets.processed.has(id)))
    .slice(0, Math.max(0, WORLD_TICK_RUNTIME_POLICY_V1.maxTasksPerTick - processedSamples.length));
  const selectedIds = [...processedSamples, ...deferredSamples];
  const byId = new Map([...state.tasks, ...state.taskTombstones].map(task => [task.taskId, task]));
  const flagsFor = (id: string): string => [
    ['D', sets.due], ['P', sets.processed], ['W', sets.woke], ['R', sets.ready],
    ['X', sets.executed], ['E', sets.expired], ['B', sets.blocked],
    ['Q', sets.deferred], ['U', sets.unhandled],
  ].filter(([, values]) => (values as Set<string>).has(id)).map(([flag]) => flag).join('');
  return {
    resultClass: summary.resultClass,
    taskCounts: {
      due: summary.dueTaskIds.length, processed: summary.processedTaskIds.length,
      woke: summary.wokeTaskIds.length, ready: summary.readyTaskIds.length,
      executed: summary.executedTaskIds.length, expired: summary.expiredTaskIds.length,
      blocked: summary.blockedTaskIds.length, deferred: summary.deferredTaskIds.length,
      unhandled: summary.unhandledTaskIds.length, events: summary.eventIds.length,
    },
    taskOutcomes: selectedIds.map(id => ({
      id, status: byId.get(id)?.status ?? 'UNKNOWN', flags: flagsFor(id),
    })),
    retention: {
      retainedEvents: state.events.length,
      droppedThroughEventSequence: state.droppedThroughSequence,
      activeTasks: state.tasks.length,
      archivedTasks: state.taskTombstones.length,
      archivedThroughTaskSequence: state.archivedThroughSequence,
    },
  };
}

export function buildWorldTickJournal(events: readonly DomainEvent[], limit = 256): WorldTickJournalEntry[] {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 2_000) throw new Error('WORLD_TICK_JOURNAL_LIMIT_INVALID');
  return events.filter(event => event.commandType === 'world.advance')
    .map(event => {
      const parameters = isRecord(event.parametersSummary) ? event.parametersSummary : {};
      const result = isRecord(event.resultSummary) ? event.resultSummary : {};
      const summary = isRecord(result.tickRuntime) ? result.tickRuntime : {};
      const stringArray = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => isId(item)) : [];
      const outcomes: WorldTickJournalTaskOutcome[] = Array.isArray(summary.taskOutcomes)
        ? summary.taskOutcomes.flatMap((item: unknown) => isRecord(item) && isId(item.id)
          && typeof item.flags === 'string' && item.flags.length <= 9
          && ['PENDING', 'WAITING', 'READY', 'RUNNING', 'RETRY_WAIT', 'BLOCKED', 'COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED', 'UNKNOWN'].includes(String(item.status))
          ? [{ id: item.id, status: item.status as WorldTickJournalTaskOutcome['status'], flags: item.flags }] : [])
        : [];
      const idsFor = (legacyKey: string, flag: string): string[] => {
        const legacy = stringArray(summary[legacyKey]);
        return legacy.length > 0 ? legacy : outcomes.filter(item => item.flags.includes(flag)).map(item => item.id);
      };
      const countFor = (key: string, fallback: number): number => isRecord(summary.taskCounts)
        && isSafeCount(summary.taskCounts[key]) ? Number(summary.taskCounts[key]) : fallback;
      const fromWorldHours = isFiniteNonNegative(parameters.fromHours) ? parameters.fromHours : 0;
      const toWorldHours = isFiniteNonNegative(parameters.toHours) ? parameters.toHours
        : isFiniteNonNegative(result.toHours) ? result.toHours : fromWorldHours + (isFiniteNonNegative(parameters.elapsedHours) ? parameters.elapsedHours : 0);
      const status: WorldTickJournalEntry['status'] = event.status === 'committed' ? 'COMMITTED'
        : event.status === 'rolled_back' ? 'ROLLED_BACK' : 'PREPARED';
      const resultClass = ['NOOP', 'READY_PENDING_EXECUTOR', 'PARTIAL_BUDGET', 'SIGNALS_PUBLISHED'].includes(String(summary.resultClass))
        ? summary.resultClass as WorldTickProcessSummary['resultClass'] : 'LEGACY_OR_UNAVAILABLE';
      return {
        tickId: isId(parameters.tickId) ? parameters.tickId : event.commandId,
        attemptEventId: event.eventId,
        intervalCommandId: event.commandId,
        journalSequence: isSafeCount(event.journalSequence) && event.journalSequence > 0 ? event.journalSequence : null,
        transactionId: event.transactionId,
        startedAtReal: isFiniteNonNegative(parameters.tickStartedAtReal) ? parameters.tickStartedAtReal : event.occurredAt,
        completedAtReal: isFiniteNonNegative(result.tickCompletedAtReal) ? result.tickCompletedAtReal : event.occurredAt,
        status,
        fromWorldHours,
        toWorldHours,
        worldVersionBefore: event.worldVersionBefore,
        worldVersionAfter: event.worldVersionAfter,
        dueTaskIds: idsFor('dueTaskIds', 'D'),
        processedTaskIds: idsFor('processedTaskIds', 'P'),
        wokeTaskIds: idsFor('wokeTaskIds', 'W'),
        readyTaskIds: idsFor('readyTaskIds', 'R'),
        executedTaskIds: idsFor('executedTaskIds', 'X'),
        expiredTaskIds: idsFor('expiredTaskIds', 'E'),
        blockedTaskIds: idsFor('blockedTaskIds', 'B'),
        deferredTaskIds: idsFor('deferredTaskIds', 'Q'),
        unhandledTaskIds: idsFor('unhandledTaskIds', 'U'),
        taskCounts: {
          due: countFor('due', stringArray(summary.dueTaskIds).length),
          processed: countFor('processed', stringArray(summary.processedTaskIds).length),
          woke: countFor('woke', stringArray(summary.wokeTaskIds).length),
          ready: countFor('ready', stringArray(summary.readyTaskIds).length),
          executed: countFor('executed', stringArray(summary.executedTaskIds).length),
          expired: countFor('expired', stringArray(summary.expiredTaskIds).length),
          blocked: countFor('blocked', stringArray(summary.blockedTaskIds).length),
          deferred: countFor('deferred', stringArray(summary.deferredTaskIds).length),
          unhandled: countFor('unhandled', stringArray(summary.unhandledTaskIds).length),
          events: countFor('events', 0),
        },
        taskOutcomes: outcomes,
        ...(isRecord(summary.retention) && isSafeCount(summary.retention.retainedEvents)
          && isSafeCount(summary.retention.droppedThroughEventSequence)
          && isSafeCount(summary.retention.activeTasks) && isSafeCount(summary.retention.archivedTasks)
          && isSafeCount(summary.retention.archivedThroughTaskSequence) ? {
            retention: {
              retainedEvents: Number(summary.retention.retainedEvents),
              droppedThroughEventSequence: Number(summary.retention.droppedThroughEventSequence),
              activeTasks: Number(summary.retention.activeTasks),
              archivedTasks: Number(summary.retention.archivedTasks),
              archivedThroughTaskSequence: Number(summary.retention.archivedThroughTaskSequence),
            },
          } : {}),
        resultClass,
        recordedAt: event.occurredAt,
      } satisfies WorldTickJournalEntry;
    })
    .sort((a, b) => (a.journalSequence ?? Number.MAX_SAFE_INTEGER) - (b.journalSequence ?? Number.MAX_SAFE_INTEGER)
      || a.recordedAt - b.recordedAt || a.attemptEventId.localeCompare(b.attemptEventId))
    .slice(-limit);
}

export function readWorldTickJournal(events: readonly DomainEvent[], readiness: { ready: boolean; persistenceHealthy: boolean }): {
  verdict: 'TRUE' | 'UNKNOWN' | 'CONFLICT';
  entries: WorldTickJournalEntry[];
  reason: string;
} {
  const entries = buildWorldTickJournal(events);
  if (!readiness.ready || !readiness.persistenceHealthy) {
    return { verdict: 'UNKNOWN', entries, reason: 'DOMAIN_EVENT_JOURNAL_NOT_DURABLY_READY' };
  }
  const ids = new Set<string>();
  for (const entry of entries) {
    if (ids.has(entry.attemptEventId) || entry.toWorldHours < entry.fromWorldHours
      || !isFiniteNonNegative(entry.startedAtReal) || !isFiniteNonNegative(entry.completedAtReal)
      || !['COMMITTED', 'ROLLED_BACK', 'PREPARED'].includes(entry.status)) {
      return { verdict: 'CONFLICT', entries, reason: 'WORLD_TICK_JOURNAL_INVARIANT_CONFLICT' };
    }
    ids.add(entry.attemptEventId);
  }
  if (entries.some(entry => entry.status === 'PREPARED')) {
    return { verdict: 'UNKNOWN', entries, reason: 'WORLD_TICK_TRANSACTION_PENDING' };
  }
  return { verdict: 'TRUE', entries, reason: 'WORLD_TICK_JOURNAL_READBACK_MATCHED' };
}
