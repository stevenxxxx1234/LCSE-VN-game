import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createGameCommand, fingerprintGameCommand, GameCommandExecutor } = require('../.test-build/domain/gameCommand.js');
const { createDomainEvent, mergeDomainEventRecords, validateDomainEventJournal, getCommittedCommandRecords } = require('../.test-build/domain/domainEvent.js');
const { runTransactionLifecycle } = require('../.test-build/domain/transactionBoundary.js');
const service = readFileSync(new URL('../services/abilityService.ts', import.meta.url), 'utf8');
const mutationBoundary = readFileSync(new URL('../services/authoritativeMutation.ts', import.meta.url), 'utf8');

const actorId = 'npc_attendance_tx_1';
const commandId = 'npc.work.command:npc.work.shift:contract-1:9';
const params = { taskId: 'npc.work.shift:contract-1:9', contractId: 'contract-1:9', professionId: 'contract-1',
  employerFactionId: 'faction-1', jobOpeningId: 'opening-1', linkedSkillId: 'skill-1',
  shiftStartWorldHours: 9, shiftEndWorldHours: 17, outcome: 'shift_attended',
  snapshotFingerprint: 'snapshot-1', location: { countryName: '东洲', cityName: '临江城' } };

async function attempt({ failParent, eventId, attendedAt }) {
  const executor = attempt.executor;
  const snapshot = structuredClone(attempt.state);
  const command = createGameCommand({ commandType: 'npc.work.execute', actorId, targetId: actorId,
    expectedWorldVersion: attempt.state.worldVersion, expectedEntityVersion: attempt.state.entityVersion,
    origin: 'npc:work-shift-attendance', commandId, eventId, parameters: params });
  try {
    return await runTransactionLifecycle({
      begin: async () => {},
      commit: async () => { attempt.state.events = attempt.state.events.map(row => row.status === 'pending' ? { ...row, status: 'committed' } : row); },
      rollback: async () => {
        const audit = attempt.state.events.map(row => ({ ...row, status: 'rolled_back' }));
        attempt.state = structuredClone(snapshot);
        attempt.state.events = [...attempt.state.events, ...audit];
        executor.clearProcessCache();
      },
    }, async () => {
      const versionBefore = attempt.state.worldVersion;
      const result = executor.execute(command, {
        getWorldVersion: () => attempt.state.worldVersion,
        getEntityVersion: id => id === actorId ? attempt.state.entityVersion : undefined,
        incrementWorldVersion: () => { attempt.state.worldVersion += 1; },
      }, () => {
        const key = `npc-work-shift:contract-1:9`;
        if (!attempt.state.timeline.some(row => row.sourceRef === key)) {
          attempt.state.timeline.push({ sourceRef: key, kind: 'recorded_event', occurredAtHours: attendedAt });
        }
        const entry = attempt.state.timeline.find(row => row.sourceRef === key);
        assert.equal(entry.occurredAtHours, attendedAt);
        // Memory follows authoritative timeline readback only.
        attempt.state.memories.push({ id: 'memory:npc-work-shift:contract-1:9' });
        attempt.state.entityVersion += 1;
        return { attendedAtWorldHours: attendedAt, outcome: 'shift_attended' };
      });
      attempt.state.events.push(createDomainEvent({ command, commandFingerprint: fingerprintGameCommand(command),
        transactionId: 'parent-world-advance', worldVersionBefore: versionBefore,
        worldVersionAfter: attempt.state.worldVersion, status: 'pending', result, occurredAt: attendedAt }));
      if (failParent) throw new Error('injected parent rollback');
      return result;
    });
  } catch (error) {
    if (!failParent) throw error;
    assert.match(error.message, /injected parent rollback/);
    return null;
  }
}
attempt.executor = new GameCommandExecutor();
attempt.state = { worldVersion: 0, entityVersion: 0, timeline: [], memories: [], events: [] };

const rolledBack = await attempt({ failParent: true, eventId: 'attendance-attempt-1', attendedAt: 10 });
assert.equal(rolledBack, null);
assert.equal(attempt.state.worldVersion, 0);
assert.equal(attempt.state.entityVersion, 0);
assert.deepEqual(attempt.state.timeline, [], 'parent rollback removes attendance fact');
assert.deepEqual(attempt.state.memories, [], 'parent rollback removes derived NPC memory');
assert.equal(attempt.state.events.length, 1);
assert.equal(attempt.state.events[0].status, 'rolled_back');

const committed = await attempt({ failParent: false, eventId: 'attendance-attempt-2', attendedAt: 11 });
assert.equal(committed.attendedAtWorldHours, 11);
assert.equal(attempt.state.timeline.length, 1);
assert.equal(attempt.state.memories.length, 1);
assert.equal(attempt.state.events.at(-1).status, 'committed');

// Later Tick in the same shift uses a different event-attempt ID and version
// preconditions, but stable semantic parameters; committed receipt is replayed.
const later = createGameCommand({ commandType: 'npc.work.execute', actorId, targetId: actorId,
  expectedWorldVersion: 99, expectedEntityVersion: 99, origin: 'npc:work-shift-attendance',
  commandId, eventId: 'attendance-later-tick', parameters: params });
const committedCommand = createGameCommand({ commandType: 'npc.work.execute', actorId, targetId: actorId,
  expectedWorldVersion: 0, expectedEntityVersion: 0, origin: 'npc:work-shift-attendance',
  commandId, eventId: 'attendance-attempt-2', parameters: params });
assert.equal(fingerprintGameCommand(later), fingerprintGameCommand(committedCommand));
assert.deepEqual(attempt.executor.getCompletedResult(later), { found: true, result: committed });
assert.equal(attempt.state.timeline[0].occurredAtHours, 11, 'replay does not rewrite the first attendance timestamp');
assert.equal(attempt.state.memories.length, 1, 'replay does not duplicate memory');

const journal = mergeDomainEventRecords(attempt.state.events);
assert.equal(validateDomainEventJournal({ schemaVersion: 1, events: journal }), true);
assert.deepEqual(journal.map(row => row.status).sort(), ['committed', 'rolled_back']);
assert.equal(getCommittedCommandRecords(journal).length, 1);
assert.match(mutationBoundary, /if \(hasActiveTurnTransaction\(\)\) return executeInside\(\)/,
  'NPC attendance command joins parent world.advance transaction rather than opening a nested parent');
console.log('V20.71 NPC attendance transaction: rollback, retry, committed journal, stable same-shift replay, no duplicate fact/memory — PASS (faithful in-memory adapter; not browser/IndexedDB E2E)');
