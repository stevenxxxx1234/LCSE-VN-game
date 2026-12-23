import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  WORLD_SIGNAL_PUBLISH_TASK,
  WORLD_TICK_RUNTIME_POLICY_V1,
  isRegisteredWorldTaskExecutor,
  createEmptyWorldTickRuntimeState,
  enqueueWorldScheduledTask,
  cancelWorldScheduledTask,
  compactTerminalWorldScheduledTasks,
  readWorldScheduledTask,
  processWorldTickRuntime,
  validateWorldTickRuntimeState,
  buildWorldTickJournal,
  buildWorldTickJournalSummary,
  readWorldTickJournal,
} from '../.test-build/domain/worldTickRuntime.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function processWithResolvedReferences(state, input, overrides = {}) {
  return processWorldTickRuntime(state, {
    ...input,
    resolveActor: overrides.resolveActor || (actorId => actorId === 'system' || /^char_[A-Za-z0-9_-]{8,80}$/u.test(actorId) ? 'TRUE' : 'FALSE'),
    resolveEvidence: overrides.resolveEvidence || (refs => refs.every(ref =>
      state.events.some(event => event.eventId === ref)
      || (state.taskTombstones || []).some(task => task.resultEventId === ref)) ? 'TRUE' : 'UNKNOWN'),
  });
}

function publishInput(taskId, signalType, dueAt = 1, extras = {}) {
  return {
    taskId,
    idempotencyKey: `idem.${taskId}`,
    actorId: 'char_12345678',
    taskType: WORLD_SIGNAL_PUBLISH_TASK,
    payload: { signalType, signalPayload: { nested: [1, 'two', { ok: true }] } },
    createdAtWorldHours: 0,
    dueAtWorldHours: dueAt,
    ...extras,
  };
}

// Schema accepts plain JSON arrays/objects, but rejects unstable values.
let state = createEmptyWorldTickRuntimeState();
assert.equal(validateWorldTickRuntimeState(state).valid, true);
assert.equal(isRegisteredWorldTaskExecutor(WORLD_SIGNAL_PUBLISH_TASK), true);
assert.equal(isRegisteredWorldTaskExecutor('npc.move'), false);
const scheduled = enqueueWorldScheduledTask(state, publishInput('task.primary', 'test.signal.primary'));
state = scheduled.state;
assert.equal(scheduled.idempotentReplay, false);
assert.equal(validateWorldTickRuntimeState(state).valid, true, 'nested payload arrays must be valid stable JSON');
const prematureReady = structuredClone(state);
prematureReady.tasks[0] = { ...prematureReady.tasks[0], status: 'READY', lastDependencyVerdict: 'TRUE' };
assert.equal(validateWorldTickRuntimeState(prematureReady).valid, false, 'a scheduled task cannot become READY before its due time');
const replay = enqueueWorldScheduledTask(state, publishInput('task.primary', 'test.signal.primary'));
assert.equal(replay.idempotentReplay, true);
assert.equal(replay.state, state, 'duplicate enqueue must be a read-only replay');
assert.throws(() => enqueueWorldScheduledTask(state, publishInput('task.primary', 'test.signal.changed')), /IDEMPOTENCY_CONFLICT/);

const firstTick = processWithResolvedReferences(state, { tickId: 'tick.primary', fromWorldHours: 0, toWorldHours: 1 });
state = firstTick.state;
assert.equal(state.tasks.find(task => task.taskId === 'task.primary').status, 'COMPLETED');
assert.deepEqual(firstTick.summary.executedTaskIds, ['task.primary']);
assert.equal(state.events.length, 2, 'one time signal and one task signal should be recorded');
assert.equal(state.events.every(event => event.epistemicClass === 'runtime_signal'), true);
assert.equal(validateWorldTickRuntimeState(state).valid, true);
assert.equal(isRegisteredWorldTaskExecutor(WORLD_SIGNAL_PUBLISH_TASK), true);
assert.equal(isRegisteredWorldTaskExecutor('npc.move'), false);
const replayTick = processWithResolvedReferences(state, { tickId: 'tick.primary', fromWorldHours: 0, toWorldHours: 1 });
assert.equal(replayTick.state, state, 'replaying the same tick must not append a duplicate event or rerun a terminal task');
assert.equal(replayTick.summary.eventIds.length, 0);

let unknownActorState = enqueueWorldScheduledTask(createEmptyWorldTickRuntimeState(), publishInput('task.actor-unknown', 'test.signal.actor-known-later')).state;
const actorUnknownTick = processWithResolvedReferences(unknownActorState, {
  tickId: 'tick.actor-unknown', fromWorldHours: 0, toWorldHours: 1,
}, { resolveActor: () => 'UNKNOWN' });
assert.equal(actorUnknownTick.state.tasks.find(task => task.taskId === 'task.actor-unknown').status, 'WAITING');
assert.equal(actorUnknownTick.state.tasks.find(task => task.taskId === 'task.actor-unknown').lastActorResolution, 'UNKNOWN');
const actorResolvedTick = processWithResolvedReferences(actorUnknownTick.state, {
  tickId: 'tick.actor-resolved', fromWorldHours: 1, toWorldHours: 2,
}, { resolveActor: () => 'TRUE' });
assert.equal(actorResolvedTick.state.tasks.find(task => task.taskId === 'task.actor-unknown').status, 'COMPLETED');
let malformedActorVerdictState = enqueueWorldScheduledTask(createEmptyWorldTickRuntimeState(), publishInput('task.actor-malformed-verdict', 'test.signal.must-wait')).state;
const malformedActorVerdictTick = processWithResolvedReferences(malformedActorVerdictState, {
  tickId: 'tick.actor-malformed-verdict', fromWorldHours: 0, toWorldHours: 1,
}, { resolveActor: () => 'CONFLICT' });
assert.equal(malformedActorVerdictTick.state.tasks.find(task => task.taskId === 'task.actor-malformed-verdict').status, 'WAITING',
  'unsupported resolver labels fail closed to UNKNOWN');
let missingActorState = enqueueWorldScheduledTask(createEmptyWorldTickRuntimeState(), publishInput('task.actor-missing', 'test.signal.must-not-run')).state;
const missingActorTick = processWithResolvedReferences(missingActorState, {
  tickId: 'tick.actor-missing', fromWorldHours: 0, toWorldHours: 1,
}, { resolveActor: () => 'FALSE' });
assert.equal(missingActorTick.state.tasks.find(task => task.taskId === 'task.actor-missing').status, 'BLOCKED');
assert.equal(missingActorTick.state.tasks.find(task => task.taskId === 'task.actor-missing').errorCode, 'WORLD_TASK_ACTOR_IDENTITY_NOT_FOUND');

let unknownEvidenceState = enqueueWorldScheduledTask(createEmptyWorldTickRuntimeState(), publishInput('task.evidence-unknown', 'test.signal.evidence-known-later', 1, {
  evidenceRefs: ['domain.event.not-yet-readable'],
})).state;
const evidenceUnknownTick = processWithResolvedReferences(unknownEvidenceState, {
  tickId: 'tick.evidence-unknown', fromWorldHours: 0, toWorldHours: 1,
}, { resolveEvidence: () => 'UNKNOWN' });
assert.equal(evidenceUnknownTick.state.tasks.find(task => task.taskId === 'task.evidence-unknown').status, 'WAITING');
assert.equal(evidenceUnknownTick.state.tasks.find(task => task.taskId === 'task.evidence-unknown').lastEvidenceResolution, 'UNKNOWN');
const evidenceResolvedTick = processWithResolvedReferences(evidenceUnknownTick.state, {
  tickId: 'tick.evidence-resolved', fromWorldHours: 1, toWorldHours: 2,
}, { resolveEvidence: () => 'TRUE' });
assert.equal(evidenceResolvedTick.state.tasks.find(task => task.taskId === 'task.evidence-unknown').status, 'COMPLETED');
let invalidEvidenceState = enqueueWorldScheduledTask(createEmptyWorldTickRuntimeState(), publishInput('task.evidence-invalid', 'test.signal.must-not-run', 1, {
  evidenceRefs: ['domain.event.invalid'],
})).state;
const invalidEvidenceTick = processWithResolvedReferences(invalidEvidenceState, {
  tickId: 'tick.evidence-invalid', fromWorldHours: 0, toWorldHours: 1,
}, { resolveEvidence: () => 'FALSE' });
assert.equal(invalidEvidenceTick.state.tasks.find(task => task.taskId === 'task.evidence-invalid').status, 'BLOCKED');
assert.equal(invalidEvidenceTick.state.tasks.find(task => task.taskId === 'task.evidence-invalid').errorCode, 'WORLD_TASK_EVIDENCE_REFERENCE_INVALID');

// WAITING dependencies sleep through unrelated ticks and wake only when their
// referenced event type appears. A successful wake is identified explicitly.
let dependencyState = createEmptyWorldTickRuntimeState();
dependencyState = enqueueWorldScheduledTask(dependencyState, publishInput('task.waiter', 'test.signal.after-wakeup', 1, {
  dependencies: [{ kind: 'event_type', eventType: 'test.signal.ready', afterSequence: 0 }],
})).state;
const waitingTick = processWithResolvedReferences(dependencyState, { tickId: 'tick.wait-1', fromWorldHours: 0, toWorldHours: 1 });
dependencyState = waitingTick.state;
assert.equal(dependencyState.tasks.find(task => task.taskId === 'task.waiter').status, 'WAITING');
const lastEvaluationAt = dependencyState.tasks.find(task => task.taskId === 'task.waiter').lastEvaluatedAtWorldHours;
const unrelatedTick = processWithResolvedReferences(dependencyState, { tickId: 'tick.wait-2', fromWorldHours: 1, toWorldHours: 2 });
dependencyState = unrelatedTick.state;
assert.equal(unrelatedTick.summary.processedTaskIds.includes('task.waiter'), false, 'unrelated time signal must not wake a type-dependent waiter');
assert.equal(dependencyState.tasks.find(task => task.taskId === 'task.waiter').lastEvaluatedAtWorldHours, lastEvaluationAt);
dependencyState = enqueueWorldScheduledTask(dependencyState, publishInput('task.producer', 'test.signal.ready', 2, {
  createdAtWorldHours: 2,
})).state;
const wakeTick = processWithResolvedReferences(dependencyState, { tickId: 'tick.wait-3', fromWorldHours: 2, toWorldHours: 3 });
dependencyState = wakeTick.state;
assert.equal(dependencyState.tasks.find(task => task.taskId === 'task.waiter').status, 'COMPLETED');
assert.equal(wakeTick.summary.wokeTaskIds.includes('task.waiter'), true);
assert.equal(wakeTick.summary.executedTaskIds.includes('task.waiter'), true);
assert.equal(validateWorldTickRuntimeState(dependencyState).valid, true);

// Task dependencies wake when the referenced task changes state.
let chained = createEmptyWorldTickRuntimeState();
chained = enqueueWorldScheduledTask(chained, publishInput('task.parent', 'test.signal.parent', 1)).state;
chained = enqueueWorldScheduledTask(chained, publishInput('task.child', 'test.signal.child', 1, {
  dependencies: [{ kind: 'task', taskId: 'task.parent' }],
})).state;
const chainTick = processWithResolvedReferences(chained, { tickId: 'tick.chain', fromWorldHours: 0, toWorldHours: 1 });
assert.equal(chainTick.state.tasks.find(task => task.taskId === 'task.parent').status, 'COMPLETED');
assert.equal(chainTick.state.tasks.find(task => task.taskId === 'task.child').status, 'COMPLETED');
assert.equal(chainTick.summary.wokeTaskIds.includes('task.child'), true);

// Cancellation and expiry are distinct terminal outcomes and never execute.
let terminalState = createEmptyWorldTickRuntimeState();
terminalState = enqueueWorldScheduledTask(terminalState, publishInput('task.cancel-me', 'test.signal.never', 10, { createdAtWorldHours: 1 })).state;
const cancelled = cancelWorldScheduledTask(terminalState, 'task.cancel-me', 2, 'owner cancelled');
terminalState = cancelled.state;
assert.equal(cancelled.task.status, 'CANCELLED');
assert.equal(cancelWorldScheduledTask(terminalState, 'task.cancel-me', 3, 'repeat').idempotentReplay, true);
assert.throws(() => cancelWorldScheduledTask(terminalState, 'task.cancel-me', 0, 'too early'), /CANCEL_PRECEDES_CREATION/);
terminalState = enqueueWorldScheduledTask(terminalState, publishInput('task.expire-me', 'test.signal.expired', 5, {
  deadlineAtWorldHours: 5,
})).state;
const expireTick = processWithResolvedReferences(terminalState, { tickId: 'tick.expire', fromWorldHours: 3, toWorldHours: 5 });
assert.equal(expireTick.state.tasks.find(task => task.taskId === 'task.expire-me').status, 'EXPIRED');
assert.equal(expireTick.summary.expiredTaskIds.includes('task.expire-me'), true);
assert.deepEqual(expireTick.summary.executedTaskIds, []);

// A dependency that is terminally impossible moves to BLOCKED, which is terminal.
let blockedState = createEmptyWorldTickRuntimeState();
blockedState = enqueueWorldScheduledTask(blockedState, publishInput('task.prerequisite', 'test.signal.prerequisite', 10)).state;
blockedState = cancelWorldScheduledTask(blockedState, 'task.prerequisite', 0, 'cancel').state;
blockedState = enqueueWorldScheduledTask(blockedState, publishInput('task.blocked', 'test.signal.blocked', 1, {
  dependencies: [{ kind: 'task', taskId: 'task.prerequisite' }],
})).state;
const blockedTick = processWithResolvedReferences(blockedState, { tickId: 'tick.blocked', fromWorldHours: 0, toWorldHours: 1 });
assert.equal(blockedTick.state.tasks.find(task => task.taskId === 'task.blocked').status, 'BLOCKED');
assert.equal(blockedTick.state.tasks.find(task => task.taskId === 'task.blocked').terminalAtWorldHours, 1);
assert.equal(cancelWorldScheduledTask(blockedTick.state, 'task.blocked', 2, 'already blocked').idempotentReplay, true);

// V20.70.2: terminal rows compact into bounded idempotency tombstones. Active
// dependents pin their prerequisite rows; archived receipts continue to resolve.
const archivedChain = compactTerminalWorldScheduledTasks(chainTick.state, 2, 0);
assert.equal(archivedChain.tasks.length, 0);
assert.equal(archivedChain.taskTombstones.length, 2);
assert.equal(archivedChain.archivedTaskCount, 2);
assert.equal(archivedChain.archivedThroughSequence, 2);
assert.equal(archivedChain.nextTaskArchiveSequence, 3);
assert.equal(validateWorldTickRuntimeState(archivedChain).valid, true);
const archivedParentReadback = readWorldScheduledTask(archivedChain, 'task.parent');
assert.equal(archivedParentReadback.verdict, 'TRUE');
assert.equal(archivedParentReadback.archived, true);
assert.equal(archivedParentReadback.task.status, 'COMPLETED');
const archivedParentReplay = enqueueWorldScheduledTask(archivedChain, publishInput('task.parent', 'test.signal.parent', 1));
assert.equal(archivedParentReplay.idempotentReplay, true, 'archived task IDs retain exact idempotency receipts');
assert.equal(archivedParentReplay.task.status, 'COMPLETED');
assert.throws(() => enqueueWorldScheduledTask(archivedChain, publishInput('task.parent', 'test.signal.changed', 1)), /IDEMPOTENCY_CONFLICT/);
const archivedParentTombstone = archivedChain.taskTombstones.find(task => task.taskId === 'task.parent');
assert.equal(typeof archivedParentTombstone.resultEventId, 'string');
assert.equal(typeof archivedParentTombstone.resultEventSequence, 'number');
let archivedEventDependency = enqueueWorldScheduledTask(archivedChain, publishInput('task.after-archived-event', 'test.signal.after-archived-event', 2, {
  createdAtWorldHours: 1, dependencies: [{ kind: 'event', eventId: archivedParentTombstone.resultEventId }],
})).state;
const archivedEventDependencyTick = processWithResolvedReferences(archivedEventDependency, {
  tickId: 'tick.after-archived-event', fromWorldHours: 1, toWorldHours: 2,
});
assert.equal(archivedEventDependencyTick.state.tasks.find(task => task.taskId === 'task.after-archived-event').status, 'COMPLETED',
  'exact event evidence remains resolvable from a task tombstone');
let archivedDependency = enqueueWorldScheduledTask(archivedChain, publishInput('task.after-archive', 'test.signal.after-archive', 2, {
  createdAtWorldHours: 1, dependencies: [{ kind: 'task', taskId: 'task.parent' }],
})).state;
const archivedDependencyTick = processWithResolvedReferences(archivedDependency, { tickId: 'tick.after-archive', fromWorldHours: 1, toWorldHours: 2 });
assert.equal(archivedDependencyTick.state.tasks.find(task => task.taskId === 'task.after-archive').status, 'COMPLETED',
  'a completed tombstone remains valid dependency evidence');

const autoCompactTasks = Array.from({ length: WORLD_TICK_RUNTIME_POLICY_V1.compactTaskThreshold }, (_, index) => ({
  schemaVersion: 1, taskId: `task.auto.${index}`, taskVersion: 1,
  idempotencyKey: `idem.auto.${index}`, requestFingerprint: index.toString(16).padStart(16, '0'),
  actorId: 'system', taskType: 'test.unhandled', payload: {}, createdAtWorldHours: 0,
  updatedAtWorldHours: 1, dueAtWorldHours: 1, priority: 0, dependencies: [], dependencyMode: 'ALL',
  status: 'CANCELLED', retryCount: 0, maxRetries: 3, retryDelayHours: 1,
  lastEvaluatedQueueRevision: 0, terminalAtWorldHours: 1, cancellationReason: 'auto compact fixture', evidenceRefs: [],
}));
const autoCompactState = { ...createEmptyWorldTickRuntimeState(), tasks: autoCompactTasks };
assert.equal(validateWorldTickRuntimeState(autoCompactState).valid, true);
const autoCompactedEnqueue = enqueueWorldScheduledTask(autoCompactState, publishInput('task.auto.new', 'test.signal.auto-new', 2, {
  createdAtWorldHours: 2,
}));
assert.equal(autoCompactedEnqueue.state.taskTombstones.length, WORLD_TICK_RUNTIME_POLICY_V1.compactTaskThreshold - WORLD_TICK_RUNTIME_POLICY_V1.compactTaskTarget);
assert.equal(autoCompactedEnqueue.state.tasks.length, WORLD_TICK_RUNTIME_POLICY_V1.compactTaskTarget + 1);
assert.equal(validateWorldTickRuntimeState(autoCompactedEnqueue.state).valid, true);
const autoCompactedTick = processWithResolvedReferences(autoCompactState, {
  tickId: 'tick.auto-compact', fromWorldHours: 1, toWorldHours: 2,
});
assert.equal(autoCompactedTick.state.taskTombstones.length,
  WORLD_TICK_RUNTIME_POLICY_V1.compactTaskThreshold - WORLD_TICK_RUNTIME_POLICY_V1.compactTaskTarget,
  'world.advance maintenance compacts terminal rows when the queue is under pressure');
assert.equal(autoCompactedTick.state.tasks.length, WORLD_TICK_RUNTIME_POLICY_V1.compactTaskTarget);
const fullArchiveTombstones = Array.from({ length: WORLD_TICK_RUNTIME_POLICY_V1.maxTaskTombstones }, (_, index) => ({
  schemaVersion: 1, taskId: `task.archived-filler.${index}`, taskVersion: 2,
  idempotencyKey: `idem.archived-filler.${index}`, requestFingerprint: (index + 10000).toString(16).padStart(16, '0'),
  actorId: 'system', taskType: 'test.unhandled', status: 'CANCELLED', createdAtWorldHours: 0,
  terminalAtWorldHours: 1, archivedAtWorldHours: 1, archiveSequence: index + 1,
  dependencies: [], dependencyMode: 'ALL', cancellationReason: 'bounded tombstone fixture', evidenceRefs: [],
}));
const fullTaskQueue = Array.from({ length: WORLD_TICK_RUNTIME_POLICY_V1.maxTasks }, (_, index) => ({
  ...autoCompactTasks[index % autoCompactTasks.length],
  taskId: `task.full-queue.${index}`, idempotencyKey: `idem.full-queue.${index}`,
  requestFingerprint: (index + 20000).toString(16).padStart(16, '0'),
}));
const fullRetentionState = {
  ...createEmptyWorldTickRuntimeState(), tasks: fullTaskQueue, taskTombstones: fullArchiveTombstones,
  nextTaskArchiveSequence: WORLD_TICK_RUNTIME_POLICY_V1.maxTaskTombstones + 1,
  archivedTaskCount: WORLD_TICK_RUNTIME_POLICY_V1.maxTaskTombstones,
  archivedThroughSequence: WORLD_TICK_RUNTIME_POLICY_V1.maxTaskTombstones,
};
assert.equal(validateWorldTickRuntimeState(fullRetentionState).valid, true);
assert.equal(compactTerminalWorldScheduledTasks(fullRetentionState, 2), fullRetentionState,
  'a full tombstone window is retained rather than silently purged');
assert.throws(() => enqueueWorldScheduledTask(fullRetentionState, publishInput('task.full-queue.new', 'test.signal.no-room', 2, {
  createdAtWorldHours: 2,
})), /CAPACITY_EXCEEDED/, 'queue exhaustion fails closed when the replay tombstone window is full');

let pinnedTaskState = createEmptyWorldTickRuntimeState();
pinnedTaskState = enqueueWorldScheduledTask(pinnedTaskState, publishInput('task.pinned-terminal', 'test.signal.pinned-terminal', 10)).state;
pinnedTaskState = cancelWorldScheduledTask(pinnedTaskState, 'task.pinned-terminal', 1, 'terminal but referenced').state;
pinnedTaskState = enqueueWorldScheduledTask(pinnedTaskState, publishInput('task.active-dependent', 'test.signal.dependent', 2, {
  createdAtWorldHours: 1, dependencies: [{ kind: 'task', taskId: 'task.pinned-terminal' }],
})).state;
const pinnedCompaction = compactTerminalWorldScheduledTasks(pinnedTaskState, 1, 0);
assert.equal(pinnedCompaction.taskTombstones.length, 0, 'active task references prevent compaction of prerequisite task');
assert.equal(pinnedCompaction.tasks.some(task => task.taskId === 'task.pinned-terminal'), true);
const unpinnedAfterDependentTerminal = processWithResolvedReferences(pinnedCompaction, {
  tickId: 'tick.active-dependent', fromWorldHours: 1, toWorldHours: 2,
});
const compactedAfterTerminal = compactTerminalWorldScheduledTasks(unpinnedAfterDependentTerminal.state, 2, 0);
assert.equal(compactedAfterTerminal.tasks.length, 0);
assert.equal(compactedAfterTerminal.taskTombstones.length, 2);
const archivedBlockedState = compactTerminalWorldScheduledTasks(blockedTick.state, 2, 0);
let blockedTombstoneDependent = enqueueWorldScheduledTask(archivedBlockedState, publishInput('task.after-blocked-tombstone', 'test.signal.must-not-run', 2, {
  createdAtWorldHours: 1, dependencies: [{ kind: 'task', taskId: 'task.blocked' }],
})).state;
const blockedTombstoneTick = processWithResolvedReferences(blockedTombstoneDependent, {
  tickId: 'tick.after-blocked-tombstone', fromWorldHours: 1, toWorldHours: 2,
});
assert.equal(blockedTombstoneTick.state.tasks.find(task => task.taskId === 'task.after-blocked-tombstone').status, 'BLOCKED',
  'archived negative terminal evidence remains FALSE, not UNKNOWN or TRUE');

// A dropped event reference never becomes TRUE or FALSE by absence alone.
const oldEvents = Array.from({ length: WORLD_TICK_RUNTIME_POLICY_V1.maxEvents }, (_, index) => ({
  schemaVersion: 1, eventId: `event.old.${index + 1}`, sequence: index + 1,
  eventType: index === 0 ? 'test.signal.archived-evidence' : 'test.signal.unrelated',
  eventTimeHours: 1, recordedAt: 1, source: 'world_tick', sourceRef: 'tick.seed', actorId: 'system',
  correlationId: 'tick.seed', evidenceRefs: [], epistemicClass: 'runtime_signal', payload: {},
}));
const oldEventState = {
  ...createEmptyWorldTickRuntimeState(), nextEventSequence: oldEvents.length + 1, events: oldEvents,
};
const eventEvictionTick = processWithResolvedReferences(oldEventState, { tickId: 'tick.evict-oldest', fromWorldHours: 1, toWorldHours: 2 });
assert.equal(eventEvictionTick.state.droppedThroughSequence, 1);
let unknownEvidenceWaiter = enqueueWorldScheduledTask(eventEvictionTick.state, publishInput('task.unknown-old-event', 'test.signal.must-wait', 2, {
  createdAtWorldHours: 2, dependencies: [{ kind: 'event', eventId: 'event.old.1' }],
})).state;
const unknownEvidenceTick = processWithResolvedReferences(unknownEvidenceWaiter, { tickId: 'tick.unknown-old-event', fromWorldHours: 2, toWorldHours: 3 });
const unknownEvidenceTask = unknownEvidenceTick.state.tasks.find(task => task.taskId === 'task.unknown-old-event');
assert.equal(unknownEvidenceTask.status, 'WAITING');
assert.equal(unknownEvidenceTask.lastDependencyVerdict, 'UNKNOWN');
assert.equal(validateWorldTickRuntimeState(unknownEvidenceTick.state).valid, true);

// V20.70.1 saves without archive fields remain valid and normalize additively.
const legacyQueueState = createEmptyWorldTickRuntimeState();
delete legacyQueueState.taskTombstones;
delete legacyQueueState.nextTaskArchiveSequence;
delete legacyQueueState.archivedTaskCount;
delete legacyQueueState.archivedThroughSequence;
assert.equal(validateWorldTickRuntimeState(legacyQueueState).valid, true);
assert.equal(enqueueWorldScheduledTask(legacyQueueState, publishInput('task.legacy-migrated', 'test.signal.legacy-migrated')).state.taskTombstones.length, 0);

// Bounded simulation budget reports the exact still-eligible backlog.
let budgetState = createEmptyWorldTickRuntimeState();
for (let i = 0; i < WORLD_TICK_RUNTIME_POLICY_V1.maxTasksPerTick + 9; i += 1) {
  budgetState = enqueueWorldScheduledTask(budgetState, publishInput(`task.budget.${i}`, `test.signal.budget.${i}`, 1)).state;
}
const budgetTick = processWithResolvedReferences(budgetState, { tickId: 'tick.budget', fromWorldHours: 0, toWorldHours: 1 });
assert.equal(budgetTick.summary.executedTaskIds.length, WORLD_TICK_RUNTIME_POLICY_V1.maxTasksPerTick);
assert.equal(budgetTick.summary.deferredTaskIds.length, 9);
assert.equal(budgetTick.summary.resultClass, 'PARTIAL_BUDGET');

// Event-capacity exhaustion is fail-closed. When all retained events are pinned
// by live task dependencies, an executor failure enters bounded RETRY_WAIT.
const maxEvents = WORLD_TICK_RUNTIME_POLICY_V1.maxEvents;
const pinnedEvents = Array.from({ length: maxEvents }, (_, index) => ({
  schemaVersion: 1,
  eventId: index === 0 ? 'time:tick.full' : `event.${index}`,
  sequence: index + 1,
  eventType: index === 0 ? 'world.time.advanced' : 'test.event.pinned',
  eventTimeHours: 1,
  recordedAt: 1,
  source: 'world_tick',
  sourceRef: index === 0 ? 'tick.full' : 'source.tick',
  actorId: 'system',
  correlationId: index === 0 ? 'tick.full' : 'correlation.tick',
  ...(index === 0 ? {} : { causationId: 'causation.tick' }),
  evidenceRefs: [],
  epistemicClass: 'runtime_signal',
  payload: index === 0 ? { fromWorldHours: 0, toWorldHours: 1, tickId: 'tick.full' } : {},
}));
const pinnedTasks = Array.from({ length: maxEvents }, (_, index) => {
  const publisher = index === 0;
  return {
    schemaVersion: 1,
    taskId: `task.pinned.${index}`,
    taskVersion: 1,
    idempotencyKey: `idem.pinned.${index}`,
    requestFingerprint: '0123456789abcdef',
    actorId: 'system',
    taskType: publisher ? WORLD_SIGNAL_PUBLISH_TASK : 'test.unhandled.executor',
    payload: publisher ? { signalType: 'test.signal.capacity-fail' } : {},
    createdAtWorldHours: 0,
    updatedAtWorldHours: publisher ? 1 : 0,
    dueAtWorldHours: publisher ? 1 : 100,
    priority: 0,
    dependencies: [{ kind: 'event', eventId: pinnedEvents[index].eventId }],
    dependencyMode: 'ALL',
    status: publisher ? 'READY' : 'PENDING',
    ...(publisher ? { lastDependencyVerdict: 'TRUE' } : {}),
    retryCount: 0,
    maxRetries: 2,
    retryDelayHours: 1,
    lastEvaluatedQueueRevision: 0,
    evidenceRefs: [],
  };
});
const pinnedState = {
  schemaVersion: 1, revision: 0, nextEventSequence: maxEvents + 1,
  droppedEventCount: 0, droppedThroughSequence: 0, events: pinnedEvents, tasks: pinnedTasks,
};
assert.equal(validateWorldTickRuntimeState(pinnedState).valid, true);
const failedTick = processWithResolvedReferences(pinnedState, { tickId: 'tick.full', fromWorldHours: 0, toWorldHours: 1 });
const failedTask = failedTick.state.tasks.find(task => task.taskId === 'task.pinned.0');
assert.equal(failedTask.status, 'RETRY_WAIT');
assert.equal(failedTask.retryCount, 1);
assert.match(failedTask.errorCode, /RETENTION_BLOCKED/);
assert.equal(failedTick.state.events.length, maxEvents);
assert.equal(validateWorldTickRuntimeState(failedTick.state).valid, true);
const sequenceGap = structuredClone(failedTick.state);
sequenceGap.droppedThroughSequence = 1;
assert.equal(validateWorldTickRuntimeState(sequenceGap).valid, false, 'dropped event watermark must remain contiguous with retained sequence');
const oversizedEventPayload = structuredClone(failedTick.state);
oversizedEventPayload.events[0].payload = { text: 'x'.repeat(WORLD_TICK_RUNTIME_POLICY_V1.maxPayloadBytes + 1) };
assert.equal(validateWorldTickRuntimeState(oversizedEventPayload).valid, false, 'persisted event payloads must remain byte bounded');
assert.equal(pinnedState.tasks[0].status, 'READY', 'failed processing must not mutate the input snapshot');

// Evidence references pin exact runtime events just like explicit event dependencies.
const evidencePinnedTask = {
  ...pinnedTasks[0], taskId: 'task.evidence-pin', idempotencyKey: 'idem.evidence-pin',
  requestFingerprint: 'fedcba9876543210', dependencies: [], evidenceRefs: [pinnedEvents[0].eventId],
};
const evidencePinnedState = {
  ...createEmptyWorldTickRuntimeState(), nextEventSequence: maxEvents + 1, events: pinnedEvents, tasks: [evidencePinnedTask],
};
const evidencePinnedTick = processWithResolvedReferences(evidencePinnedState, {
  tickId: 'tick.full', fromWorldHours: 0, toWorldHours: 1,
});
assert.equal(evidencePinnedTick.state.events[0].eventId, pinnedEvents[0].eventId,
  'evidenceRefs prevent their referenced event from being evicted');
assert.equal(evidencePinnedTick.state.tasks.find(task => task.taskId === 'task.evidence-pin').status, 'RETRY_WAIT');

// Existing DomainEvent journal is the sole Tick Journal authority.
const domainEvent = {
  schemaVersion: 1, eventId: 'domain.event.tick.1', commandId: 'world.advance:1:0:1',
  commandFingerprint: 'semantic-fingerprint', commandType: 'world.advance', actorId: 'system',
  targetId: null, origin: 'test', transactionId: 'transaction.1', occurredAt: 1234,
  worldVersionBefore: 1, worldVersionAfter: 2, status: 'committed', journalSequence: 7,
  parametersSummary: { fromHours: 0, elapsedHours: 1, tickId: 'tick.1', tickStartedAtReal: 1200 },
  resultSummary: { fromHours: 0, toHours: 1, tickId: 'tick.1', tickCompletedAtReal: 1250, tickRuntime: {
    resultClass: 'SIGNALS_PUBLISHED', dueTaskIds: ['task.1'], processedTaskIds: ['task.1'],
    wokeTaskIds: [], readyTaskIds: ['task.1'], executedTaskIds: ['task.1'], expiredTaskIds: [],
    blockedTaskIds: [], deferredTaskIds: [], unhandledTaskIds: [],
  } },
};
const journal = buildWorldTickJournal([domainEvent]);
assert.equal(journal.length, 1);
assert.equal(journal[0].tickId, 'tick.1');
assert.equal(journal[0].status, 'COMMITTED');
assert.equal(journal[0].journalSequence, 7);
assert.equal(journal[0].startedAtReal, 1200);
assert.equal(journal[0].completedAtReal, 1250);
assert.equal(readWorldTickJournal([domainEvent], { ready: true, persistenceHealthy: true }).verdict, 'TRUE');
assert.equal(readWorldTickJournal([{ ...domainEvent, status: 'pending' }], { ready: true, persistenceHealthy: true }).verdict, 'UNKNOWN');
assert.equal(readWorldTickJournal([domainEvent], { ready: false, persistenceHealthy: true }).verdict, 'UNKNOWN');

// The compact journal summary must retain authoritative counts without exceeding
// the DomainEvent 8 KB result-summary envelope, even with maximum-length IDs.
const longIds = Array.from({ length: WORLD_TICK_RUNTIME_POLICY_V1.maxTasksPerTick }, (_, index) =>
  `t${String(index).padStart(2, '0')}${'x'.repeat(123)}`);
const longSummary = {
  tickId: 'tick.long-ids', fromWorldHours: 0, toWorldHours: 1,
  dueTaskIds: longIds, processedTaskIds: longIds, wokeTaskIds: longIds.slice(0, 4),
  readyTaskIds: longIds, executedTaskIds: longIds.slice(0, 8), expiredTaskIds: [],
  blockedTaskIds: [], deferredTaskIds: longIds.slice(8), unhandledTaskIds: longIds,
  eventIds: ['event.one'], resultClass: 'PARTIAL_BUDGET',
};
const longState = { ...createEmptyWorldTickRuntimeState(), tasks: longIds.map(id => ({ taskId: id, status: 'READY' })) };
const compact = buildWorldTickJournalSummary(longSummary, longState);
assert.equal(new TextEncoder().encode(JSON.stringify(compact)).byteLength <= 8_192, true);
assert.equal(compact.taskCounts.unhandled, longIds.length);
assert.equal(compact.taskOutcomes.length, WORLD_TICK_RUNTIME_POLICY_V1.maxTasksPerTick);
assert.equal(compact.retention.activeTasks, longState.tasks.length);
assert.equal(compact.retention.archivedTasks, 0);
const compactJournal = buildWorldTickJournal([{ ...domainEvent, resultSummary: {
  ...domainEvent.resultSummary, tickRuntime: compact,
} }]);
assert.equal(compactJournal[0].taskCounts.unhandled, longIds.length);
assert.equal(compactJournal[0].processedTaskIds.length, longIds.length);
assert.equal(compactJournal[0].taskOutcomes.length, WORLD_TICK_RUNTIME_POLICY_V1.maxTasksPerTick);
assert.equal(compactJournal[0].retention.activeTasks, longState.tasks.length);

// Source-level integration guards: world.advance remains the sole tick boundary;
// snapshots, save preflight and journal readback include the new optional state.
const actionHandler = read('services/actionHandler.ts');
const worldStore = read('stores/useWorldStore.ts');
const transaction = read('services/turnTransaction.ts');
const snapshotContract = read('services/turnSnapshotContract.ts');
const saveContract = read('domain/saveBundleContract.ts');
const savePreflight = read('domain/saveBundlePreflight.ts');
const journalService = read('services/worldTickJournal.ts');
const gameCommand = read('domain/gameCommand.ts');
assert.match(actionHandler, /_internal_processWorldTickRuntime\(\{[\s\S]*tickId[\s\S]*fromWorldHours[\s\S]*toWorldHours/u);
assert.match(actionHandler, /commandType: 'world\.advance'[\s\S]*beforeExecute: async \(\) => \{ tickRuntimeSummary = await advanceTimeAndWorldCore/u);
assert.match(actionHandler, /tickRuntime: buildWorldTickJournalSummary\(tickRuntimeSummary/u);
assert.match(worldStore, /world\.events\.add[\s\S]*worldEvents/u);
assert.match(worldStore, /world\.scheduled-task\.enqueue/u);
assert.match(worldStore, /world\.scheduled-task\.cancel/u);
assert.match(worldStore, /WORLD_TASK_ACTOR_IDENTITY_UNKNOWN/u);
assert.match(worldStore, /resolveActor: actorId => actorId === 'system'/u);
assert.match(worldStore, /validateWorldTickRuntimeState\(current\)/u);
assert.match(worldStore, /resolveEvidence: refs => refs.every/u);
assert.match(worldStore, /WORLD_TASK_EVIDENCE_REFERENCE_UNKNOWN/u);
assert.match(worldStore, /status === 'committed'/u);
assert.match(transaction, /worldTickRuntime: world\.worldTickRuntime/u);
assert.match(transaction, /worldTickRuntime: cloneSerializable\(snapshot\.world\.worldTickRuntime/u);
assert.match(snapshotContract, /validateWorldTickRuntimeState\(world\.worldTickRuntime\)/u);
assert.match(saveContract, /optionalShape\('worldTickRuntime'/u);
assert.match(savePreflight, /validateWorldTickRuntimeState\(worldEnvelope\.state\.worldTickRuntime\)/u);
assert.match(journalService, /getDomainEventJournalReadSnapshot/u);
assert.match(journalService, /readWorldTickJournal/u);
assert.match(gameCommand, /'world\.scheduled-task\.enqueue'/u);
assert.match(gameCommand, /'world\.scheduled-task\.cancel'/u);

console.log('V20.70.2 WorldTick retention: terminal tombstones, pinned references, replay identity, event-watermark UNKNOWN, actor/evidence resolver guards and V20.70.1 migration — PASS');
