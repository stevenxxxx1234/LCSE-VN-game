import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createGameCommand, fingerprintGameCommand, GameCommandExecutor } = require('../.test-build/domain/gameCommand.js');
const { createEmptyWorldTickRuntimeState, enqueueWorldScheduledTask, processWorldTickRuntime, transitionReadyWorldScheduledTask } = require('../.test-build/domain/worldTickRuntime.js');
const { createDomainEvent, mergeDomainEventRecords, validateDomainEventJournal, getCommittedCommandRecords } = require('../.test-build/domain/domainEvent.js');
const { runTransactionLifecycle } = require('../.test-build/domain/transactionBoundary.js');

function makeInitialState() {
  let runtime = createEmptyWorldTickRuntimeState();
  runtime = enqueueWorldScheduledTask(runtime, {
    taskId: 'npc.book-study:rollback-case', idempotencyKey: 'npc.book-study:rollback-case',
    actorId: 'npc_rollback_001', taskType: 'npc.book-study.execute',
    payload: { actorCharacterId: 'npc_rollback_001', bookId: 'book_001', abilityId: 'technique:book_001' },
    createdAtWorldHours: 0, dueAtWorldHours: 2, priority: 66, maxRetries: 0,
  }).state;
  return {
    gameTimeInHours: 0, worldVersion: 0,
    character: { characterId: 'npc_rollback_001', skills: [], npcAgent: { memories: [] }, entityVersion: 0 },
    worldTickRuntime: runtime,
    domainEvents: [],
  };
}

async function runScenario({ failAfterCompletion }) {
  const executor = new GameCommandExecutor();
  let state = makeInitialState();
  let snapshot;
  let committed = false;
  const transactionCalls = [];
  const result = await (async () => {
    try {
      return await runTransactionLifecycle({
        begin: async () => {
          transactionCalls.push('begin');
          snapshot = structuredClone(state);
          return 'world-advance-parent';
        },
        commit: async () => {
          transactionCalls.push('commit');
          state.domainEvents = state.domainEvents.map(event => ({ ...event, status: 'committed' }));
          committed = true;
        },
        rollback: async () => {
          transactionCalls.push('rollback');
          const rolledBackJournal = state.domainEvents.map(event => ({ ...event, status: 'rolled_back' }));
          state = structuredClone(snapshot);
          state.domainEvents = rolledBackJournal;
          executor.clearProcessCache();
        },
      }, async () => {
        state.gameTimeInHours = 2;
        const processed = processWorldTickRuntime(state.worldTickRuntime, {
          tickId: 'world.advance:rollback-case', fromWorldHours: 0, toWorldHours: 2,
          resolveActor: id => id === 'npc_rollback_001' ? 'TRUE' : 'UNKNOWN',
          resolveEvidence: () => 'TRUE',
        });
        state.worldTickRuntime = processed.state;
        assert.ok(processed.summary.readyTaskIds.includes('npc.book-study:rollback-case'));
        state.worldTickRuntime = transitionReadyWorldScheduledTask(state.worldTickRuntime, {
          taskId: 'npc.book-study:rollback-case', action: 'start', atWorldHours: 2,
        }).state;

        const command = createGameCommand({
          commandType: 'ability.skill.learn', actorId: 'npc_rollback_001', targetId: 'npc_rollback_001',
          expectedWorldVersion: state.worldVersion, expectedEntityVersion: state.character.entityVersion,
          origin: 'npc:book-study', commandId: 'npc.book-study.command:rollback-case',
          eventId: 'npc.book-study.domain:rollback-case:attempt-1',
          parameters: { bookId: 'book_001', abilityId: 'technique:book_001', sourceBookConsumed: false },
        });
        const versionBefore = state.worldVersion;
        const learned = executor.execute(command, {
          getWorldVersion: () => state.worldVersion,
          getEntityVersion: id => id === state.character.characterId ? state.character.entityVersion : undefined,
          incrementWorldVersion: () => { state.worldVersion += 1; },
        }, () => {
          state.character = {
            ...state.character,
            skills: [{ id: 'technique:book_001', category: 'technique', subCategory: '主修心法', sourceBookIds: ['book_001'] }],
            entityVersion: state.character.entityVersion + 1,
          };
          return { abilityId: 'technique:book_001', bookId: 'book_001' };
        });
        assert.equal(learned.abilityId, 'technique:book_001');
        const event = createDomainEvent({
          command, commandFingerprint: fingerprintGameCommand(command), transactionId: 'world-advance-parent',
          worldVersionBefore: versionBefore, worldVersionAfter: state.worldVersion,
          status: 'pending', result: learned, occurredAt: 2,
        });
        state.domainEvents.push(event);
        // NPC memory is projected only after the authoritative skill/provenance readback.
        assert.ok(state.character.skills.some(skill => skill.sourceBookIds.includes('book_001')));
        state.character.npcAgent.memories.push({ id: 'memory:npc-book-study:rollback-case', type: 'learning' });
        state.worldTickRuntime = transitionReadyWorldScheduledTask(state.worldTickRuntime, {
          taskId: 'npc.book-study:rollback-case', action: 'complete', atWorldHours: 2,
          domainEventId: command.eventId, resultPayload: { abilityId: learned.abilityId, bookId: learned.bookId },
        }).state;
        if (failAfterCompletion) throw new Error('injected parent world.advance failure after NPC task completion');
        return { learned, commandId: command.commandId };
      });
    } catch (error) {
      if (!failAfterCompletion) throw error;
      assert.match(error.message, /injected parent world.advance failure/);
      return null;
    }
  })();
  return { state, executor, snapshot, committed, transactionCalls, result };
}

const failed = await runScenario({ failAfterCompletion: true });
assert.deepEqual(failed.transactionCalls, ['begin', 'rollback']);
assert.equal(failed.committed, false);
assert.equal(failed.state.gameTimeInHours, 0, 'parent rollback restores world clock');
assert.equal(failed.state.worldVersion, 0, 'parent rollback restores command world version');
assert.deepEqual(failed.state.character.skills, [], 'parent rollback removes learned ability');
assert.deepEqual(failed.state.character.npcAgent.memories, [], 'parent rollback removes NPC learning memory');
assert.equal(failed.state.domainEvents.length, 1, 'journal keeps the failed command attempt for audit');
assert.equal(failed.state.domainEvents[0].status, 'rolled_back', 'parent rollback marks the DomainEvent attempt rolled back');
const retry = createGameCommand({
  commandType: 'ability.skill.learn', actorId: 'npc_rollback_001', targetId: 'npc_rollback_001',
  expectedWorldVersion: 0, expectedEntityVersion: 0, origin: 'npc:book-study',
  commandId: 'npc.book-study.command:rollback-case', eventId: 'npc.book-study.domain:rollback-case:attempt-2',
  parameters: { bookId: 'book_001', abilityId: 'technique:book_001', sourceBookConsumed: false },
});
const firstAttemptCommand = createGameCommand({
  commandType: 'ability.skill.learn', actorId: 'npc_rollback_001', targetId: 'npc_rollback_001',
  expectedWorldVersion: 0, expectedEntityVersion: 0, origin: 'npc:book-study',
  commandId: 'npc.book-study.command:rollback-case', eventId: 'npc.book-study.domain:rollback-case:attempt-1',
  parameters: { bookId: 'book_001', abilityId: 'technique:book_001', sourceBookConsumed: false },
});
assert.equal(fingerprintGameCommand(retry), fingerprintGameCommand(firstAttemptCommand),
  'event attempt ID changes without changing the semantic command fingerprint');
assert.deepEqual(failed.executor.getCompletedResult(retry), { found: false }, 'rollback clears the process idempotency cache so the command can be retried');
const retriedEvent = createDomainEvent({
  command: { ...retry, eventId: 'npc.book-study.domain:rollback-case:attempt-2' },
  commandFingerprint: fingerprintGameCommand(retry), transactionId: 'world-advance-parent-retry',
  worldVersionBefore: 0, worldVersionAfter: 1, status: 'committed', result: { abilityId: 'technique:book_001', bookId: 'book_001' }, occurredAt: 2,
});
const attemptHistory = mergeDomainEventRecords([...failed.state.domainEvents, retriedEvent]);
assert.equal(validateDomainEventJournal({ schemaVersion: 1, events: attemptHistory }), true);
assert.equal(attemptHistory.length, 2, 'the same command may retain a rolled-back attempt and a later committed attempt');
assert.deepEqual(attemptHistory.map(event => event.status).sort(), ['committed', 'rolled_back']);
const durableReplay = getCommittedCommandRecords(attemptHistory);
assert.equal(durableReplay.length, 1, 'restart idempotency restores only the committed attempt for the stable command ID');
assert.equal(durableReplay[0].commandId, retry.commandId);
assert.equal(failed.state.worldTickRuntime.tasks[0].status, 'PENDING', 'parent rollback restores WorldTick task state');

const succeeded = await runScenario({ failAfterCompletion: false });
assert.deepEqual(succeeded.transactionCalls, ['begin', 'commit']);
assert.equal(succeeded.committed, true);
assert.equal(succeeded.state.gameTimeInHours, 2);
assert.equal(succeeded.state.character.skills.length, 1);
assert.equal(succeeded.state.character.npcAgent.memories.length, 1);
assert.equal(succeeded.state.worldTickRuntime.tasks[0].status, 'COMPLETED');
assert.equal(succeeded.state.domainEvents[0].status, 'committed');
const replay = createGameCommand({
  commandType: 'ability.skill.learn', actorId: 'npc_rollback_001', targetId: 'npc_rollback_001',
  expectedWorldVersion: 0, expectedEntityVersion: 0, origin: 'npc:book-study',
  commandId: 'npc.book-study.command:rollback-case', eventId: 'npc.book-study.domain:rollback-case:attempt-1',
  parameters: { bookId: 'book_001', abilityId: 'technique:book_001', sourceBookConsumed: false },
});
assert.equal(succeeded.executor.getCompletedResult(replay).found, true, 'committed command retains idempotent replay receipt');
console.log('V20.71 composed NPC learning transaction integration: task wake/start/complete, nested authoritative command, DomainEvent and memory commit; forced parent rollback restores all modeled state — PASS');
