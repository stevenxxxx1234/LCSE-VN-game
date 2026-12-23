import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const runtime = require('../.test-build/domain/worldTickRuntime.js');

const actorId = 'char_npc_practice_0002';
const contract = {
  schemaVersion: 1, ruleId: 'npc-practice-v1', contractId: 'npc.practice.goal:actor:goal:6',
  actorCharacterId: actorId, goalId: 'goal_1', abilityId: 'heart_1', slot: 'cultivation',
  abilityCategory: 'technique', abilitySubCategory: '主修心法', sourceBookIds: [], learningSourceIds: [], abilityTierBefore: 1,
  abilityProficiencyBefore: 0, qualityTier: 2, activationRequired: false, cultivationTierAtPlanning: 1,
  practiceHours: 1, createdAtWorldHours: 6, expectedTierAfter: 1, expectedProficiencyAfter: 1,
};
const input = {
  taskId: 'npc.practice:actor:tick_1', idempotencyKey: 'npc.practice:actor:goal:tick_1', actorId,
  taskType: 'npc.practice.execute', payload: contract,
  createdAtWorldHours: 6, dueAtWorldHours: 6, priority: 68, maxRetries: 0,
};
let state = runtime.enqueueWorldScheduledTask(runtime.createEmptyWorldTickRuntimeState(), input).state;
const tick = runtime.processWorldTickRuntime(state, {
  tickId: 'tick_1', fromWorldHours: 0, toWorldHours: 6,
  resolveActor: id => id === actorId ? 'TRUE' : 'FALSE', resolveEvidence: () => 'TRUE',
});
state = tick.state;
assert.equal(state.tasks[0].status, 'READY', 'domain task remains READY until its explicit executor runs');
assert.deepEqual(tick.summary.unhandledTaskIds, [input.taskId]);
const started = runtime.transitionReadyWorldScheduledTask(state, { taskId: input.taskId, action: 'start', atWorldHours: 6 });
state = started.state;
assert.equal(state.tasks[0].status, 'RUNNING');
assert.equal(state.tasks[0].retryCount, 1);
const completed = runtime.transitionReadyWorldScheduledTask(state, {
  taskId: input.taskId, action: 'complete', atWorldHours: 6,
  domainEventId: 'npc.practice.domain:contract_1', resultPayload: { abilityId: 'heart_1', proficiencyAfter: 1, cultivationEPBefore: 100, cultivationEPAfter: 100, spiritEPBefore: 50, spiritEPAfter: 50 },
});
state = completed.state;
assert.equal(completed.task.status, 'COMPLETED');
assert.equal(completed.task.resultEventId, completed.event.eventId);
assert.deepEqual(completed.event.evidenceRefs, ['npc.practice.domain:contract_1']);
assert.equal(completed.event.eventType, 'npc.practice.execute.completed');
assert.equal(completed.event.payload.cultivationEPBefore, completed.event.payload.cultivationEPAfter);
assert.equal(completed.event.payload.spiritEPBefore, completed.event.payload.spiritEPAfter);
assert.equal(runtime.validateWorldTickRuntimeState(state).valid, true);
assert.throws(() => runtime.transitionReadyWorldScheduledTask(state, { taskId: input.taskId, action: 'start', atWorldHours: 7 }), /NOT_READY/);

let blockedState = runtime.enqueueWorldScheduledTask(runtime.createEmptyWorldTickRuntimeState(), { ...input, taskId: 'npc.practice:blocked', idempotencyKey: 'npc.practice:blocked' }).state;
blockedState = runtime.processWorldTickRuntime(blockedState, {
  tickId: 'tick_blocked', fromWorldHours: 0, toWorldHours: 6,
  resolveActor: () => 'TRUE', resolveEvidence: () => 'TRUE',
}).state;
const blocked = runtime.transitionReadyWorldScheduledTask(blockedState, {
  taskId: 'npc.practice:blocked', action: 'block', atWorldHours: 6, errorCode: 'NPC_PRACTICE_SELECTED_METHOD_CHANGED',
});
assert.equal(blocked.task.status, 'BLOCKED');
assert.equal(blocked.task.errorCode, 'NPC_PRACTICE_SELECTED_METHOD_CHANGED');
console.log('V20.72 WorldTick NPC practice executor lifecycle: READY → RUNNING → COMPLETED, result evidence, blocked precondition and replay safety — PASS');
