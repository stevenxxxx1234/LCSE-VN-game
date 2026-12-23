import assert from 'node:assert/strict';
import { parseAuthoritativeEventJournal } from '../.test-build/domain/domainEventRecovery.js';
import { createGameCommand, fingerprintGameCommand } from '../.test-build/domain/gameCommand.js';
import { createDomainEvent } from '../.test-build/domain/domainEvent.js';
import { resolveStoredValue, resolveIdbOnlyStoredValue } from '../.test-build/domain/storageReadPolicy.js';

assert.deepEqual(parseAuthoritativeEventJournal(null), [], 'Only a genuinely absent authoritative key may produce an empty journal');

const command = createGameCommand({
  commandType: 'world.advance', actorId: 'system', origin: 'test:restart-recovery',
  parameters: { from: 12, hours: 3 }, expectedWorldVersion: 1, commandId: 'restart-recovery-command', eventId: 'restart-recovery-event', createdAt: 100,
});
const validEvent = createDomainEvent({
  command, commandFingerprint: fingerprintGameCommand(command), transactionId: null,
  worldVersionBefore: 1, worldVersionAfter: 2, status: 'committed', occurredAt: 101,
  result: { from: 12, to: 15 },
});
const encoded = JSON.stringify({ schemaVersion: 1, events: [validEvent] });
assert.deepEqual(parseAuthoritativeEventJournal(encoded), [{ ...validEvent, journalSequence: 1 }], 'Valid committed command records must be restored with a canonical append sequence');
assert.throws(() => parseAuthoritativeEventJournal('{broken'), /领域事件日志损坏/, 'Malformed JSON must not become an empty journal');
assert.throws(() => parseAuthoritativeEventJournal(JSON.stringify({ schemaVersion: 2, events: [] })), /领域事件日志损坏/, 'Invalid envelope must fail closed');
assert.throws(() => parseAuthoritativeEventJournal(''), /内容为空或类型无效/, 'An empty but present storage value is corruption, not absence');
console.log('V20.16 authoritative event-journal recovery tests passed');

assert.equal(resolveStoredValue('canonical', false, 'stale'), 'canonical', 'IndexedDB value must outrank legacy mirror');
assert.equal(resolveStoredValue(null, false, 'legacy'), 'legacy', 'Legacy mirror may migrate only when no authoritative key or tombstone exists');
assert.equal(resolveStoredValue(null, true, 'stale'), null, 'Tombstone must suppress stale localStorage value');

assert.equal(resolveIdbOnlyStoredValue('visualNovelStoryArchive_v1', null, false), null, 'a missing IndexedDB-only archive must remain absent even if an old localStorage mirror exists');
assert.equal(resolveIdbOnlyStoredValue('visualNovelStoryArchive_v1', 'canonical-v2', false), 'canonical-v2', 'the IndexedDB-only key must use the v10 authority');
assert.equal(resolveIdbOnlyStoredValue('visualNovelStoryArchive_v1', 'stale', true), null, 'an IndexedDB tombstone must suppress the value');
