import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const {
  createEventTaskDraft,
  validateEventTask,
  validateEventTaskRegistry,
  validateEventTaskTransitionHistory,
  transitionEventTask,
  evaluateEventTaskWake,
  checkEventTaskTickBudget,
  markGoalContractStructurallyValidated,
} = require('../.test-build/domain/eventTask.js');
const {
  createGoalContractDraft,
  verifyGoalResult,
} = require('../.test-build/domain/goalContract.js');
const {
  createProfessionHireEventTaskDraft,
  PROFESSION_HIRE_EVENT_TASK_MAPPING_EVIDENCE,
} = require('../.test-build/domain/eventTaskExamples.js');

function createGoal({ goalId = 'goal_event_lifecycle_1', goalVersion = 1, includePartial = true, description = '完成一项具有明确前置条件、执行步骤和验收证据的领域操作。' } = {}) {
  const draft = createGoalContractDraft({
    goalId,
    goalVersion,
    intent: {
      goalType: 'test.domain.operation',
      description,
      motivation: '验证 EventTask 生命周期。',
      targetRefs: [{ kind: 'character', id: 'character_target_1' }],
      successCriteria: ['目标结构事实满足 ResultContract。'],
    },
    conditions: {
      preconditions: [{ id: 'condition.actor.exists', description: '行动主体存在。' }],
      resourceRequirements: [],
      permissionRequirements: [],
      environmentRequirements: [],
      forbiddenOutcomes: [],
    },
    path: {
      planId: 'plan_event_lifecycle_1',
      steps: [
        { stepId: 'inspect', kind: 'precondition_check', operationId: 'test.inspect', description: '读取和检查目标结构。' },
        { stepId: 'mutate', kind: 'command', operationId: 'test.mutate', commandType: 'profession.hire', description: '执行领域操作。' },
        { stepId: 'readback', kind: 'readback', operationId: 'test.readback', description: '独立回读权威状态。' },
      ],
      dependencyEdges: [
        { fromStepId: 'inspect', toStepId: 'mutate' },
        { fromStepId: 'mutate', toStepId: 'readback' },
      ],
      failurePolicy: 'stop',
      retryPolicy: { maxAttempts: 1, retryableFailureCodes: ['TRANSIENT_READ_FAILURE'] },
    },
    result: {
      expectedFacts: [
        { id: 'result.fact.owner', description: '目标对象具有预期所有者。' },
        { id: 'result.fact.ledger', description: '账本具有对应记录。' },
      ],
      successPredicate: { id: 'result.operation.success', description: '所有预期事实均成立。' },
      ...(includePartial ? { partialSuccessPredicate: { id: 'result.operation.partial', description: '部分事实成立并满足部分成功定义。' } } : {}),
      failurePredicate: { id: 'result.operation.failure', description: '操作失败且由权威证据确认。' },
      completionEvidence: [
        { evidenceId: 'evidence.owner', predicateRefId: 'result.fact.owner', source: 'authoritative_readback', outcome: 'success', required: true },
        { evidenceId: 'evidence.ledger', predicateRefId: 'result.fact.ledger', source: 'authoritative_readback', outcome: 'success', required: true },
        { evidenceId: 'evidence.success', predicateRefId: 'result.operation.success', source: 'domain_event', outcome: 'success', required: true },
        ...(includePartial ? [{ evidenceId: 'evidence.partial', predicateRefId: 'result.operation.partial', source: 'domain_event', outcome: 'partial_success', required: true }] : []),
        { evidenceId: 'evidence.failure', predicateRefId: 'result.operation.failure', source: 'domain_event', outcome: 'failure', required: true },
      ],
    },
    precision: 'functional',
  });
  return markGoalContractStructurallyValidated(draft);
}

function createTask(eventId = 'event_task_1', options = {}) {
  const goal = options.goalContract || createGoal();
  return createEventTaskDraft({
    eventId,
    goalContract: goal,
    eventType: options.eventType || 'test.domain.operation',
    subjectStructureIds: options.subjectStructureIds || ['character_actor_1'],
    targetStructureIds: options.targetStructureIds || ['character_target_1'],
    ...(options.parentEventId ? { parentEventId: options.parentEventId } : {}),
    ...(options.relatedEventIds ? { relatedEventIds: options.relatedEventIds } : {}),
    ...(options.dependencyGraph ? { dependencyGraph: options.dependencyGraph } : {}),
    createdAtWorldTime: options.createdAtWorldTime ?? 0,
    priority: options.priority ?? 50,
    resourceBudget: options.resourceBudget || [],
    maxStepsPerTick: options.maxStepsPerTick ?? 2,
    ...(options.deadlineWorldTime !== undefined ? { deadlineWorldTime: options.deadlineWorldTime } : {}),
    transitionId: `${eventId}:created`,
    idempotencyKey: `${eventId}:create:v1`,
    actorRef: 'player:1',
  });
}

function apply(task, history, goalContract, action, occurredAtWorldTime, suffix, extra = {}) {
  const { eventTasks, ...requestExtra } = extra;
  const request = {
    transitionId: `${task.eventId}:${suffix}`,
    idempotencyKey: `${task.eventId}:${suffix}:once`,
    occurredAtWorldTime,
    actorRef: 'player:1',
    reasonCode: 'event_task.test',
    action,
    ...requestExtra,
  };
  const result = transitionEventTask(task, request, history, { goalContract, eventTasks: eventTasks || [task] });
  return { task: result.task, history: [...history, result.transition], transition: result.transition, request, result };
}

function successfulObservations() {
  return [
    { predicateRefId: 'result.fact.owner', verdict: 'TRUE', source: 'authoritative_readback', evidenceRef: 'readback:owner:1' },
    { predicateRefId: 'result.fact.ledger', verdict: 'TRUE', source: 'authoritative_readback', evidenceRef: 'readback:ledger:1' },
    { predicateRefId: 'result.operation.success', verdict: 'TRUE', source: 'domain_event', evidenceRef: 'domain-event:success:1' },
    { predicateRefId: 'result.operation.partial', verdict: 'FALSE', source: 'domain_event', evidenceRef: 'domain-event:partial:1' },
    { predicateRefId: 'result.operation.failure', verdict: 'FALSE', source: 'domain_event', evidenceRef: 'domain-event:failure:1' },
  ];
}

function runToRunning(eventId = 'event_task_success') {
  const goal = createGoal({ goalId: `${eventId}:goal` });
  const created = createTask(eventId, { goalContract: goal });
  let task = created.task;
  let history = [created.transition];
  let next = apply(task, history, goal, { type: 'begin_validation' }, 1, 'validate');
  ({ task, history } = next);
  next = apply(task, history, goal, {
    type: 'validation_passed',
    attestation: {
      conditionsVerdict: 'TRUE',
      dependenciesVerdict: 'TRUE',
      validatedWorldVersion: 9,
      evidenceRefs: ['condition-check:1', 'dependency-check:1'],
    },
  }, 2, 'validated');
  ({ task, history } = next);
  next = apply(task, history, goal, { type: 'start', currentWorldVersion: 9 }, 3, 'start');
  ({ task, history } = next);
  return { goal, task, history };
}

// 1. DRAFT is a separate EventTask bound to one exact GoalContract revision and the first planned step.
{
  const goal = createGoal();
  const created = createTask('event_draft_1', { goalContract: goal });
  assert.equal(created.task.currentState, 'DRAFT');
  assert.equal(created.task.goalId, goal.goalId);
  assert.equal(created.task.goalVersion, goal.goalVersion);
  assert.equal(created.task.resultContractRef.contractPart, 'result');
  assert.equal(created.task.currentStepId, 'inspect');
  assert.deepEqual(created.task.completedStepIds, []);
  assert.equal(created.transition.eventVersion, 1);
  assert.equal(validateEventTask(created.task, { goalContract: goal }).verdict, 'TRUE');
  assert.equal(validateEventTaskTransitionHistory([created.transition], created.task.eventId).valid, true);
  const wrongVersion = { ...goal, goalVersion: 2 };
  assert.ok(validateEventTask(created.task, { goalContract: wrongVersion }).issues.some(issue => issue.code === 'GOAL_CONTRACT_REFERENCE_MISMATCH'));
  const validDraftInput = {
    eventId: 'event_unknown_field', goalContract: goal, eventType: 'test.domain.operation',
    subjectStructureIds: [], targetStructureIds: [], createdAtWorldTime: 0, priority: 50,
    resourceBudget: [], maxStepsPerTick: 1, transitionId: 'event_unknown_field:created',
    idempotencyKey: 'event_unknown_field:create', actorRef: 'player:1',
  };
  assert.throws(() => createEventTaskDraft({ ...validDraftInput, arbitrary: 'not-declared' }), /draft input/);
  assert.throws(() => createEventTaskDraft({ ...validDraftInput, relatedEventIds: 'not-an-array' }), /必须是数组/);
  assert.throws(() => createEventTaskDraft({ ...validDraftInput, dependencyGraph: null }), /dependencyGraph 无效/);
  assert.throws(() => createEventTaskDraft({ ...validDraftInput, resourceBudget: [null] }), /resourceBudget 无效/);
}

// 2. Plain JSON, accessor, unknown schema and malformed registry inputs fail closed without throwing.
{
  const { task } = createTask('event_schema_1');
  assert.equal(validateEventTask({ ...task, unregisteredField: 1 }).verdict, 'FALSE');
  const getter = { ...task };
  Object.defineProperty(getter, 'priority', { enumerable: true, get() { throw new Error('getter executed'); } });
  assert.equal(validateEventTask(getter).valid, false);
  const sparse = { ...task, completedStepIds: new Array(1) };
  assert.equal(validateEventTask(sparse).valid, false);
  assert.equal(validateEventTaskRegistry([null]).valid, false);
  assert.equal(validateEventTaskRegistry([{}]).valid, false);
  assert.equal(evaluateEventTaskWake(null, 1, []).verdict, 'UNKNOWN');
  assert.equal(evaluateEventTaskWake({ wakeConditions: [], wakeConditionMode: 'BAD' }, 1, []).verdict, 'UNKNOWN');
  assert.equal(checkEventTaskTickBudget(null, 1).reason, 'INVALID_REQUEST');
  const { task: contextTask, transition: contextCreated } = createTask('event_context_accessor');
  const hostileContext = {};
  Object.defineProperty(hostileContext, 'goalContract', { enumerable: true, get() { throw new Error('context getter executed'); } });
  assert.throws(() => transitionEventTask(contextTask, {
    transitionId: 'event_context_accessor:validate', idempotencyKey: 'event_context_accessor:validate:once',
    occurredAtWorldTime: 1, actorRef: 'player:1', reasonCode: 'event_task.test', action: { type: 'begin_validation' },
  }, [contextCreated], hostileContext), /NON_JSON_INPUT/);
}

// 3. Full path progression honors GoalContract step dependencies and cannot close before all steps complete.
{
  const { goal, task: initial, history: initialHistory } = runToRunning('event_step_run');
  let { task, history } = { task: initial, history: initialHistory };
  assert.equal(task.currentStepId, 'inspect');
  let result = apply(task, history, goal, { type: 'advance_step', completedStepId: 'inspect', nextStepId: 'mutate', observedWorldVersion: 9 }, 4, 'step-1', { evidenceRefs: ['step-evidence:inspect'] });
  ({ task, history } = result);
  assert.deepEqual(task.completedStepIds, ['inspect']);
  assert.equal(task.currentStepId, 'mutate');
  assert.throws(() => apply(task, history, goal, { type: 'advance_step', completedStepId: 'mutate', nextStepId: 'inspect', observedWorldVersion: 9 }, 5, 'bad-step'), /NEXT_STEP_NOT_READY/);
  result = apply(task, history, goal, { type: 'advance_step', completedStepId: 'mutate', nextStepId: 'readback', observedWorldVersion: 9 }, 5, 'step-2', { evidenceRefs: ['step-evidence:mutate'] });
  ({ task, history } = result);
  result = apply(task, history, goal, { type: 'advance_step', completedStepId: 'readback', observedWorldVersion: 9 }, 6, 'step-3', { evidenceRefs: ['step-evidence:readback'] });
  ({ task, history } = result);
  assert.equal(task.currentStepId, undefined);
  assert.deepEqual(task.completedStepIds, ['inspect', 'mutate', 'readback']);
  const closing = apply(task, history, goal, { type: 'begin_completion' }, 7, 'close');
  assert.equal(closing.task.currentState, 'COMPLETING');
}

// 4. READY requires explicit goal structural validation + true live-condition/dependency attestation and evidence references.
{
  const draftGoal = { ...createGoal(), status: 'draft' };
  const created = createTask('event_validation_1', { goalContract: draftGoal });
  let state = apply(created.task, [created.transition], draftGoal, { type: 'begin_validation' }, 1, 'validate');
  assert.throws(() => apply(state.task, state.history, draftGoal, {
    type: 'validation_passed', attestation: { conditionsVerdict: 'TRUE', dependenciesVerdict: 'TRUE', validatedWorldVersion: 1, evidenceRefs: ['condition:1'] },
  }, 2, 'invalid-validation'), /EVENT_TASK_GOAL_CONTRACT_NOT_STRUCTURALLY_VALIDATED/);
  const notEnough = createGoal({ goalId: 'goal_no_refs' });
  const otherCreated = createTask('event_validation_2', { goalContract: notEnough });
  state = apply(otherCreated.task, [otherCreated.transition], notEnough, { type: 'begin_validation' }, 1, 'validate');
  assert.throws(() => apply(state.task, state.history, notEnough, {
    type: 'validation_passed', attestation: { conditionsVerdict: 'TRUE', dependenciesVerdict: 'TRUE', validatedWorldVersion: 1, evidenceRefs: [] },
  }, 2, 'missing-evidence'), /EVENT_TASK_VALIDATION_ATTESTATION_INVALID/);
  assert.throws(() => apply(state.task, state.history, notEnough, {
    type: 'validation_passed', attestation: { conditionsVerdict: 'UNKNOWN', dependenciesVerdict: 'TRUE', validatedWorldVersion: 1, evidenceRefs: ['condition:1'] },
  }, 2, 'unknown-conditions'), /EVENT_TASK_VALIDATION_NOT_TRUE/);
}

// 5. A successful close is computed by GoalContract ResultContract from evidence observations, not an asserted SUCCESS label.
{
  const { goal, task: running, history } = runToRunning('event_result_success');
  let next = apply(running, history, goal, { type: 'advance_step', completedStepId: 'inspect', nextStepId: 'mutate', observedWorldVersion: 9 }, 4, 'step-1', { evidenceRefs: ['step-evidence:inspect'] });
  next = apply(next.task, next.history, goal, { type: 'advance_step', completedStepId: 'mutate', nextStepId: 'readback', observedWorldVersion: 9 }, 5, 'step-2', { evidenceRefs: ['step-evidence:mutate'] });
  next = apply(next.task, next.history, goal, { type: 'advance_step', completedStepId: 'readback', observedWorldVersion: 9 }, 6, 'step-3', { evidenceRefs: ['step-evidence:readback'] });
  next = apply(next.task, next.history, goal, { type: 'begin_completion' }, 7, 'completing');
  const observations = successfulObservations();
  const resultReport = verifyGoalResult(goal, observations);
  assert.equal(resultReport.classification, 'SUCCESS');
  const terminal = apply(next.task, next.history, goal, { type: 'verify_result', observations }, 8, 'result');
  assert.equal(terminal.task.currentState, 'COMPLETED');
  assert.equal(terminal.task.resultClassification, 'SUCCESS');
  assert.ok(terminal.task.evidenceRefs.includes('readback:owner:1'));
  assert.equal(terminal.transition.resultClassification, 'SUCCESS');
  assert.equal(validateEventTaskTransitionHistory(terminal.history, terminal.task.eventId).valid, true);
  const replay = transitionEventTask(terminal.task, terminal.request, terminal.history, { goalContract: goal });
  assert.equal(replay.idempotentReplay, true);
  assert.throws(() => apply(terminal.task, terminal.history, goal, { type: 'cancel' }, 9, 'after-terminal'), /terminal/i);
}

// 5b. A step observing a newer world version forces validation before another step can run.
{
  const { goal, task, history } = runToRunning('event_step_world_changed');
  assert.throws(() => apply(task, history, goal, { type: 'advance_step', completedStepId: 'inspect', nextStepId: 'mutate', observedWorldVersion: 8 }, 4,
    'step-stale', { evidenceRefs: ['step-evidence:stale'] }), /EVENT_TASK_STEP_WORLD_VERSION_INVALID/);
  const changed = apply(task, history, goal, { type: 'advance_step', completedStepId: 'inspect', nextStepId: 'mutate', observedWorldVersion: 10 }, 4,
    'step-world-changed', { evidenceRefs: ['step-evidence:inspect:world-10'] });
  assert.equal(changed.task.currentState, 'VALIDATING');
  assert.equal(changed.task.validatedWorldVersion, undefined);
  const checked = apply(changed.task, changed.history, goal, { type: 'validation_passed', attestation: {
    conditionsVerdict: 'TRUE', dependenciesVerdict: 'TRUE', validatedWorldVersion: 10, evidenceRefs: ['condition:world-10'],
  } }, 5, 'world-revalidated');
  const runningAgain = apply(checked.task, checked.history, goal, { type: 'start', currentWorldVersion: 10 }, 6, 'resume-step');
  assert.equal(runningAgain.task.currentState, 'RUNNING');
  assert.equal(runningAgain.task.currentStepId, 'mutate');
  assert.throws(() => apply(runningAgain.task, runningAgain.history, goal, { type: 'advance_step', completedStepId: 'mutate', nextStepId: 'readback', observedWorldVersion: 10 },
    7, 'step-no-evidence'), /EVENT_TASK_STEP_EVIDENCE_REQUIRED/);
}

// 6. Incomplete or untrusted result evidence cannot be turned into successful completion.
{
  const { goal, task, history } = runToRunning('event_result_incomplete');
  const noResult = { ...goal, result: { ...goal.result, completionEvidence: goal.result.completionEvidence.filter(row => row.evidenceId !== 'evidence.owner') } };
  const incompleteObservations = successfulObservations().filter(row => row.predicateRefId !== 'result.fact.owner');
  assert.throws(() => apply(task, history, goal, { type: 'verify_result', observations: incompleteObservations }, 4, 'premature-result'), /evidence_not_closed/i);
  assert.throws(() => apply(task, history, goal, { type: 'verify_result', observations: [
    ...successfulObservations(), { predicateRefId: 'unknown.predicate', verdict: 'TRUE', source: 'ai_text', evidenceRef: 'ai:claim' },
  ] }, 4, 'ai-evidence'), /evidence_not_closed/i);
  assert.equal(validateEventTask(task, { goalContract: noResult }).valid, false, 'goal version/content changes cannot be silently substituted');
}

// 7. Partial-success and failure are separate terminal classifications; failure does not require all path steps to finish.
{
  const partialGoal = createGoal({ goalId: 'goal_partial_1' });
  const partialCreated = createTask('event_partial_1', { goalContract: partialGoal });
  let partial = apply(partialCreated.task, [partialCreated.transition], partialGoal, { type: 'begin_validation' }, 1, 'validate');
  partial = apply(partial.task, partial.history, partialGoal, {
    type: 'validation_passed', attestation: { conditionsVerdict: 'TRUE', dependenciesVerdict: 'TRUE', validatedWorldVersion: 3, evidenceRefs: ['condition:partial'] },
  }, 2, 'ready');
  partial = apply(partial.task, partial.history, partialGoal, { type: 'start', currentWorldVersion: 3 }, 3, 'start');
  const partialResult = [
    { predicateRefId: 'result.operation.success', verdict: 'FALSE', source: 'domain_event', evidenceRef: 'domain:success:false' },
    { predicateRefId: 'result.operation.partial', verdict: 'TRUE', source: 'domain_event', evidenceRef: 'domain:partial:true' },
    { predicateRefId: 'result.operation.failure', verdict: 'FALSE', source: 'domain_event', evidenceRef: 'domain:failure:false' },
  ];
  const partialDone = apply(partial.task, partial.history, partialGoal, { type: 'verify_result', observations: partialResult }, 4, 'partial-result');
  assert.equal(partialDone.task.currentState, 'PARTIALLY_COMPLETED');
  assert.equal(partialDone.task.resultClassification, 'PARTIAL_SUCCESS');

  const failedGoal = createGoal({ goalId: 'goal_failure_1' });
  const failedCreated = createTask('event_failure_1', { goalContract: failedGoal });
  let failed = apply(failedCreated.task, [failedCreated.transition], failedGoal, { type: 'begin_validation' }, 1, 'validate');
  failed = apply(failed.task, failed.history, failedGoal, {
    type: 'validation_passed', attestation: { conditionsVerdict: 'TRUE', dependenciesVerdict: 'TRUE', validatedWorldVersion: 3, evidenceRefs: ['condition:failure'] },
  }, 2, 'ready');
  failed = apply(failed.task, failed.history, failedGoal, { type: 'start', currentWorldVersion: 3 }, 3, 'start');
  const failureObservations = [
    { predicateRefId: 'result.operation.success', verdict: 'FALSE', source: 'domain_event', evidenceRef: 'domain:success:false' },
    { predicateRefId: 'result.operation.partial', verdict: 'FALSE', source: 'domain_event', evidenceRef: 'domain:partial:false' },
    { predicateRefId: 'result.operation.failure', verdict: 'TRUE', source: 'domain_event', evidenceRef: 'domain:failure:true' },
  ];
  const failedDone = apply(failed.task, failed.history, failedGoal, { type: 'verify_result', observations: failureObservations }, 4, 'failed-result');
  assert.equal(failedDone.task.currentState, 'FAILED');
  assert.equal(failedDone.task.resultClassification, 'FAILURE');
}

// 8. WAITING is explicit and wake evidence is scoped, time-bounded, conflict-aware, and one-shot.
{
  const { goal, task: running, history } = runToRunning('event_wait_1');
  let waiting = apply(running, history, goal, {
    type: 'wait', wakeConditions: [{ conditionId: 'wake.time', kind: 'world_time', atWorldTime: 8 }],
    wakeConditionMode: 'ANY', nextWakeupWorldTime: 7, retryAfterWorldTime: 6, retryReasonCode: 'TRANSIENT_READ_FAILURE',
  }, 4, 'wait');
  assert.equal(waiting.task.currentState, 'WAITING');
  assert.equal(evaluateEventTaskWake(waiting.task, 5, []).verdict, 'FALSE');
  assert.equal(evaluateEventTaskWake(waiting.task, 7, []).verdict, 'FALSE', 'nextWakeupWorldTime is a scheduler poll time, not a substitute for the declared condition');
  assert.equal(evaluateEventTaskWake(waiting.task, 8, []).verdict, 'TRUE');
  const woken = apply(waiting.task, waiting.history, goal, { type: 'wake', observations: [] }, 8, 'wake');
  assert.equal(woken.task.currentState, 'VALIDATING');
  assert.deepEqual(woken.task.wakeConditions, []);
  assert.throws(() => apply(woken.task, woken.history, goal, { type: 'wake', observations: [] }, 9, 'wake-again'), /EVENT_TASK_ILLEGAL_TRANSITION/);

  const stateWake = {
    wakeConditions: [{ conditionId: 'wake.other', kind: 'event_state', eventId: 'event_other', acceptedStates: ['COMPLETED'] }],
    wakeConditionMode: 'ANY',
  };
  assert.equal(evaluateEventTaskWake(stateWake, 8, [{ conditionId: 'wake.other', verdict: 'TRUE', observedAtWorldTime: 8,
    evidenceRef: 'domain:other:1', source: 'domain_event', observedEventId: 'event_other', observedEventState: 'RUNNING' }]).verdict, 'CONFLICT');
  assert.equal(evaluateEventTaskWake(stateWake, 8, [{ conditionId: 'wake.other', verdict: 'TRUE', observedAtWorldTime: 8,
    evidenceRef: 'domain:other:2', source: 'domain_event', observedEventId: 'event_other', observedEventState: 'COMPLETED' }]).verdict, 'TRUE');
  assert.equal(evaluateEventTaskWake(stateWake, 8, [{ conditionId: 'not-declared', verdict: 'TRUE', observedAtWorldTime: 8,
    evidenceRef: 'domain:other:3', source: 'domain_event', observedEventId: 'event_other', observedEventState: 'COMPLETED' }]).verdict, 'UNKNOWN');
}

// 9. BLOCKED, REPLANNING, SUSPENDED and resume each return through fresh validation; terminal states cannot be revived.
{
  const goal = createGoal({ goalId: 'goal_recovery_1' });
  const created = createTask('event_recovery_1', { goalContract: goal });
  let state = apply(created.task, [created.transition], goal, { type: 'begin_validation' }, 1, 'validate');
  state = apply(state.task, state.history, goal, { type: 'validation_blocked', verdict: 'UNKNOWN', blockerRefs: ['evidence.missing'] }, 2, 'blocked');
  assert.equal(state.task.currentState, 'BLOCKED');
  assert.deepEqual(state.task.blockerRefs, ['evidence.missing']);
  assert.equal(state.task.blockerVerdict, 'UNKNOWN');
  const forgedCreated = createTask('event_forged_block', { goalContract: goal });
  const forgedValidating = apply(forgedCreated.task, [forgedCreated.transition], goal, { type: 'begin_validation' }, 1, 'validate');
  assert.throws(() => apply(forgedValidating.task, forgedValidating.history, goal,
    { type: 'validation_blocked', verdict: 'TRUE', blockerRefs: ['evidence.invalid'] }, 2, 'forged-true-block'), /BLOCKER_EVIDENCE_INVALID/);
  state = apply(state.task, state.history, goal, { type: 'begin_validation' }, 3, 'revalidate');
  assert.equal(state.task.currentState, 'VALIDATING');
  assert.equal(state.task.blockerVerdict, undefined);
  state = apply(state.task, state.history, goal, { type: 'validation_passed', attestation: {
    conditionsVerdict: 'TRUE', dependenciesVerdict: 'TRUE', validatedWorldVersion: 4, evidenceRefs: ['condition:rechecked'],
  } }, 4, 'validated');
  state = apply(state.task, state.history, goal, { type: 'suspend' }, 5, 'suspend');
  assert.equal(state.task.currentState, 'SUSPENDED');
  state = apply(state.task, state.history, goal, { type: 'resume' }, 6, 'resume');
  assert.equal(state.task.currentState, 'VALIDATING');
  assert.equal(state.task.validatedWorldVersion, undefined);
}

// 9b. A real replan requires a non-noop next GoalContract version with the same core intent, and resets old plan progress.
{
  const { goal, task, history } = runToRunning('event_replan_version');
  const replacement = markGoalContractStructurallyValidated({
    ...goal,
    goalVersion: goal.goalVersion + 1,
    path: {
      ...goal.path,
      planId: 'plan_event_lifecycle_v2',
      steps: [...goal.path.steps, { stepId: 'archive', kind: 'output', operationId: 'test.archive', description: '记录事态执行结果。' }],
      dependencyEdges: [...goal.path.dependencyEdges, { fromStepId: 'readback', toStepId: 'archive' }],
    },
  });
  const replanned = apply(task, history, goal, { type: 'replan', replacementGoalContract: replacement }, 4, 'replan',
    { evidenceRefs: ['replan:review:1'] });
  assert.equal(replanned.task.currentState, 'REPLANNING');
  assert.equal(replanned.task.goalId, goal.goalId);
  assert.equal(replanned.task.goalVersion, goal.goalVersion + 1);
  assert.deepEqual(replanned.task.completedStepIds, []);
  assert.equal(replanned.task.currentStepId, 'inspect');
  assert.equal(validateEventTask(replanned.task, { goalContract: replacement }).valid, true);
  const noopRevision = markGoalContractStructurallyValidated({ ...goal, goalVersion: goal.goalVersion + 1 });
  assert.throws(() => apply(task, history, goal, { type: 'replan', replacementGoalContract: noopRevision }, 4, 'replan-noop'), /EVENT_TASK_REPLAN_CONTRACT_INVALID/);
  const changedIntent = createGoal({ goalId: `${goal.goalId}:new`, goalVersion: 1,
    description: '这是一个核心意图已经改变的新目标。' });
  assert.throws(() => apply(task, history, goal, { type: 'replan', replacementGoalContract: changedIntent }, 4, 'replan-intent'), /EVENT_TASK_REPLAN_CONTRACT_INVALID/);
}

// 10. Deadline, retry, stale world version, and per-tick limits are bounded.
{
  const goal = createGoal({ goalId: 'goal_limits_1' });
  const created = createTask('event_limits_1', { goalContract: goal, deadlineWorldTime: 5, maxStepsPerTick: 2 });
  assert.throws(() => apply(created.task, [created.transition], goal, { type: 'expire' }, 4, 'expire-early'), /EVENT_TASK_DEADLINE_NOT_REACHED/);
  const expired = apply(created.task, [created.transition], goal, { type: 'expire' }, 5, 'expire');
  assert.equal(expired.task.currentState, 'EXPIRED');
  assert.equal(checkEventTaskTickBudget(created.task, 2).allowed, true);
  assert.equal(checkEventTaskTickBudget(created.task, 3).reason, 'BUDGET_EXCEEDED');
  assert.equal(checkEventTaskTickBudget(created.task, -1).reason, 'INVALID_REQUEST');
  const { goal: startGoal, task: started, history } = runToRunning('event_stale_world');
  const waiting = apply(started, history, startGoal, {
    type: 'wait', wakeConditions: [{ conditionId: 'wake.p', kind: 'predicate', predicateRefId: 'predicate.ready' }], wakeConditionMode: 'ANY',
  }, 4, 'wait');
  const awake = apply(waiting.task, waiting.history, startGoal, { type: 'wake', observations: [{ conditionId: 'wake.p', verdict: 'TRUE',
    observedAtWorldTime: 5, evidenceRef: 'readback:predicate:1', source: 'authoritative_readback', predicateRefId: 'predicate.ready' }] }, 5, 'wake');
  assert.equal(awake.task.currentState, 'VALIDATING');
  const revalidated = apply(awake.task, awake.history, startGoal, { type: 'validation_passed', attestation: {
    conditionsVerdict: 'TRUE', dependenciesVerdict: 'TRUE', validatedWorldVersion: 10, evidenceRefs: ['condition:after-wake'],
  } }, 6, 'revalidated');
  assert.throws(() => apply(revalidated.task, revalidated.history, startGoal, { type: 'start', currentWorldVersion: 9 }, 7, 'stale-start'), /EVENT_TASK_VALIDATION_SNAPSHOT_STALE/);
}

// 10b. Retry is explicit, whitelisted, delayed, bounded by GoalContract, and counted only after the initial run.
{
  const { goal, task, history } = runToRunning('event_retry_budget');
  const invalidReason = { type: 'wait', wakeConditions: [], wakeConditionMode: 'ANY', retryAfterWorldTime: 5,
    retryReasonCode: 'UNDECLARED_FAILURE' };
  assert.throws(() => apply(task, history, goal, invalidReason, 4, 'retry-not-allowed'), /EVENT_TASK_RETRY_REASON_NOT_ALLOWED/);
  const scheduled = apply(task, history, goal, { type: 'wait', wakeConditions: [], wakeConditionMode: 'ANY',
    retryAfterWorldTime: 6, retryReasonCode: 'TRANSIENT_READ_FAILURE' }, 4, 'retry-scheduled');
  assert.equal(scheduled.task.currentState, 'WAITING');
  assert.equal(scheduled.task.retryPending, true);
  assert.equal(evaluateEventTaskWake(scheduled.task, 5, []).verdict, 'FALSE');
  assert.equal(evaluateEventTaskWake(scheduled.task, 6, []).verdict, 'TRUE');
  const woken = apply(scheduled.task, scheduled.history, goal, { type: 'wake', observations: [] }, 6, 'retry-wake');
  assert.equal(woken.task.currentState, 'VALIDATING');
  assert.equal(woken.task.retryPending, true);
  const validated = apply(woken.task, woken.history, goal, { type: 'validation_passed', attestation: {
    conditionsVerdict: 'TRUE', dependenciesVerdict: 'TRUE', validatedWorldVersion: 11, evidenceRefs: ['retry:conditions:1'],
  } }, 7, 'retry-validated');
  const retried = apply(validated.task, validated.history, goal, { type: 'start', currentWorldVersion: 11 }, 8, 'retry-start');
  assert.equal(retried.task.retryCount, 1);
  assert.equal(retried.task.retryPending, undefined);
  assert.throws(() => apply(retried.task, retried.history, goal, { type: 'wait', wakeConditions: [], wakeConditionMode: 'ANY',
    retryAfterWorldTime: 10, retryReasonCode: 'TRANSIENT_READ_FAILURE' }, 9, 'retry-budget-exhausted'), /EVENT_TASK_RETRY_BUDGET_EXHAUSTED/);
}

// 11. Parent/child budgets, task dependencies, and relationship references are checked as graphs, not inferred from names.
{
  const goal = createGoal({ goalId: 'goal_registry_1' });
  const parent = createTask('event_parent_1', { goalContract: goal, resourceBudget: [{ resourceKey: 'currency', unit: 'game-currency', maxAmount: 100 }] }).task;
  const childA = createTask('event_child_a', { goalContract: goal, parentEventId: parent.eventId,
    resourceBudget: [{ resourceKey: 'currency', unit: 'game-currency', maxAmount: 40 }] }).task;
  const childB = createTask('event_child_b', { goalContract: goal, parentEventId: parent.eventId,
    resourceBudget: [{ resourceKey: 'currency', unit: 'game-currency', maxAmount: 60 }] }).task;
  assert.equal(validateEventTaskRegistry([parent, childA, childB]).valid, true);
  const over = createTask('event_child_over', { goalContract: goal, parentEventId: parent.eventId,
    resourceBudget: [{ resourceKey: 'currency', unit: 'game-currency', maxAmount: 61 }] }).task;
  assert.ok(validateEventTaskRegistry([parent, childA, childB, over]).errors.some(error => error.includes('CHILD_RESOURCE_BUDGET_EXCEEDED')));
  const missingParent = { ...childA, parentEventId: 'event_missing_parent' };
  assert.ok(validateEventTaskRegistry([parent, missingParent]).errors.some(error => error.includes('PARENT_EVENT_MISSING')));
  assert.ok(validateEventTaskRegistry([parent, { ...childA, parentEventId: parent.eventId, resourceBudget: [{ resourceKey: 'currency', unit: 'USD', maxAmount: 1 }] }]).errors.some(error => error.includes('UNIT_MISMATCH')));

  const prerequisiteDraft = createTask('event_prerequisite', { goalContract: goal });
  const { currentStepId: _ignoredCurrentStepId, ...prerequisiteDraftFields } = prerequisiteDraft.task;
  const prerequisite = { ...prerequisiteDraftFields, currentState: 'COMPLETED', completedStepIds: ['inspect', 'mutate', 'readback'],
    resultClassification: 'SUCCESS', terminalAtWorldTime: 1, evidenceRefs: ['readback:verified'] };
  const dependent = createTask('event_dependent', { goalContract: goal, dependencyGraph: {
    nodeEventIds: ['event_prerequisite', 'event_dependent'], edges: [{ fromEventId: 'event_prerequisite', toEventId: 'event_dependent' }],
  } });
  const graphReport = validateEventTaskRegistry([prerequisite, dependent.task]);
  assert.equal(graphReport.valid, true);
  assert.deepEqual(graphReport.topologicalEventOrder, ['event_prerequisite', 'event_dependent']);
  let dependentState = apply(dependent.task, [dependent.transition], goal, { type: 'begin_validation' }, 1, 'validate');
  dependentState = apply(dependentState.task, dependentState.history, goal, { type: 'validation_passed', attestation: {
    conditionsVerdict: 'TRUE', dependenciesVerdict: 'TRUE', validatedWorldVersion: 7, evidenceRefs: ['dependency:confirmed'],
  } }, 2, 'validated');
  const staleRegistryTask = { ...dependentState.task, priority: dependentState.task.priority + 1 };
  assert.throws(() => apply(dependentState.task, dependentState.history, goal,
    { type: 'start', currentWorldVersion: 7 }, 3, 'stale-registry', { eventTasks: [prerequisite, staleRegistryTask] }), /EVENT_TASK_REGISTRY_SNAPSHOT_STALE/);
  const started = apply(dependentState.task, dependentState.history, goal, { type: 'start', currentWorldVersion: 7 }, 3, 'start', { eventTasks: [prerequisite, dependentState.task] });
  assert.equal(started.task.currentState, 'RUNNING');
}

// 11b. A parent cannot close while child EventTasks remain active.
{
  const goal = createGoal({ goalId: 'goal_parent_close_1' });
  const parentCreated = createTask('event_parent_close', { goalContract: goal });
  const childCreated = createTask('event_child_close', { goalContract: goal, parentEventId: parentCreated.task.eventId });
  const initialRegistry = [parentCreated.task, childCreated.task];
  assert.equal(validateEventTaskRegistry(initialRegistry).valid, true);
  assert.throws(() => apply(parentCreated.task, [parentCreated.transition], goal, { type: 'cancel' }, 1, 'cancel-parent',
    { eventTasks: initialRegistry }), /EVENT_TASK_CHILDREN_ACTIVE/);
  const childCancelled = apply(childCreated.task, [childCreated.transition], goal, { type: 'cancel' }, 1, 'cancel-child',
    { eventTasks: initialRegistry });
  const parentCancelled = apply(parentCreated.task, [parentCreated.transition], goal, { type: 'cancel' }, 2, 'cancel-parent-after-child',
    { eventTasks: [parentCreated.task, childCancelled.task] });
  assert.equal(parentCancelled.task.currentState, 'CANCELLED');
  const invalidOrphanRegistry = [{ ...parentCreated.task, currentState: 'CANCELLED', terminalAtWorldTime: 2 }, childCreated.task];
  assert.ok(validateEventTaskRegistry(invalidOrphanRegistry).errors.some(error => error.includes('PARENT_TERMINAL_WITH_ACTIVE_CHILD')));
}

// 12. Exact transition schemas, idempotency conflicts and world-time monotonicity are enforced.
{
  const goal = createGoal({ goalId: 'goal_integrity_1' });
  const created = createTask('event_integrity_1', { goalContract: goal });
  const request = { transitionId: 'event_integrity_1:validate', idempotencyKey: 'event_integrity_1:validate:once',
    occurredAtWorldTime: 1, actorRef: 'player:1', reasonCode: 'event_task.test', action: { type: 'begin_validation' } };
  assert.throws(() => transitionEventTask(created.task, { ...request, action: { ...request.action, extra: 'nope' } }, [created.transition], { goalContract: goal }), /EVENT_TASK_ACTION_SCHEMA_INVALID/);
  const applied = transitionEventTask(created.task, request, [created.transition], { goalContract: goal });
  const replay = transitionEventTask(applied.task, request, [created.transition, applied.transition], { goalContract: goal });
  assert.equal(replay.idempotentReplay, true);
  assert.throws(() => transitionEventTask(applied.task, { ...request, reasonCode: 'event_task.changed' }, [created.transition, applied.transition], { goalContract: goal }), /EVENT_TASK_IDEMPOTENCY_KEY_CONFLICT/);
  const regressed = { ...request, transitionId: 'event_integrity_1:time', idempotencyKey: 'event_integrity_1:time:once', occurredAtWorldTime: 0 };
  assert.throws(() => transitionEventTask(applied.task, regressed, [created.transition, applied.transition], { goalContract: goal }), /EVENT_TASK_WORLD_TIME_REGRESSION/);
  const tamperedHistory = [created.transition, { ...applied.transition, eventVersion: 4 }];
  assert.equal(validateEventTaskTransitionHistory(tamperedHistory, created.task.eventId).valid, false);
}

// 13. The profession.hire mapping binds the V20.62 GoalContract to a V20.63 draft without changing the existing service path.
{
  const fixture = createProfessionHireEventTaskDraft({
    goalId: 'goal_profession_hire_1', contractId: 'contract_hire_1', eventId: 'event_profession_hire_1',
    characterId: 'character_hire_1', factionId: 'faction_hire_1', jobOpeningId: 'opening_hire_1', skillId: 'skill_hire_1',
    positionName: 'Administrative Officer', description: 'Validated professional role', annualSalary: 1200,
    positionTier: 1, requiredSkillCategory: 'management', requiredSkillSubCategory: 'administration',
    oneMonthPayrollCommitment: 100, createdAtWorldTime: 0, actorRef: 'player:1',
  });
  assert.equal(fixture.task.currentState, 'DRAFT');
  assert.equal(fixture.task.eventType, 'profession.hire');
  assert.equal(fixture.task.currentStepId, 'hire-preflight');
  assert.equal(fixture.goalContract.goalId, fixture.task.goalId);
  assert.equal(PROFESSION_HIRE_EVENT_TASK_MAPPING_EVIDENCE.productionIntegration, 'NONE');
  assert.equal(PROFESSION_HIRE_EVENT_TASK_MAPPING_EVIDENCE.commandExecuted, false);
  assert.equal(PROFESSION_HIRE_EVENT_TASK_MAPPING_EVIDENCE.storeWrites, false);
}

// 14. EventTask and V20.62 GoalContract remain separate artifacts and do not wire the legacy UI/store/scheduler.
{
  const eventTaskSource = (await import('node:fs')).readFileSync(path.join(root, 'domain/eventTask.ts'), 'utf8');
  const examplesSource = (await import('node:fs')).readFileSync(path.join(root, 'domain/eventTaskExamples.ts'), 'utf8');
  assert.doesNotMatch(eventTaskSource, /useWorldStore|useJournalStore|executeAuthoritativeMutation|worldScheduler|actionHandler/);
  assert.doesNotMatch(examplesSource, /useWorldStore|useJournalStore|executeAuthoritativeMutation|professionalService/);
}

console.log('V298_EVENT_TASK_LIFECYCLE_TESTS_PASSED');
