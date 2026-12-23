import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const commands = require('../.test-build/domain/gameCommand.js');
const events = require('../.test-build/domain/domainEvent.js');
const saves = require('../.test-build/domain/saveBundleContract.js');

// DomainEvent journal entries are immutable command facts with a transaction lifecycle.
const command = commands.createGameCommand({
  commandType: 'journal.goals.replace',
  commandId: 'cmd-v204-1', eventId: 'evt-v204-1', actorId: 'system',
  expectedWorldVersion: 3, origin: 'journal-store:test',
  parameters: { goalCount: 2, apiKey: 'must-not-leak', note: 'test' }, createdAt: 100,
});
const fingerprint = commands.fingerprintGameCommand(command);
const event = events.createDomainEvent({
  command, commandFingerprint: fingerprint, transactionId: 'turn-1',
  worldVersionBefore: 3, worldVersionAfter: 4, status: 'pending', occurredAt: 101,
  result: { updated: true, accessToken: 'must-not-leak' },
});
assert.equal(event.status, 'pending');
assert.equal(Object.hasOwn(event.parametersSummary, 'apiKey'), false, 'command parameter secrets must be redacted');
assert.equal(Object.hasOwn(event.resultSummary, 'accessToken'), false, 'result secrets must be redacted');
assert.equal(events.validateDomainEvent(event), true);
assert.equal(events.validateDomainEventJournal({ schemaVersion: 1, events: [event] }), true);
assert.equal(events.validateDomainEventJournal({ schemaVersion: 1, events: [event, event] }), false, 'duplicate command/event IDs must fail closed');
assert.equal(events.validateDomainEvent({ ...event, commandType: 'state.write-anything' }), false, 'journal must reject unknown command types');

const reconciled = events.reconcileDomainEventStatuses([event], new Map([['turn-1', 'committed']]));
assert.equal(reconciled[0].status, 'committed');
const explicitlyUndone = events.setTransactionEventsStatus(reconciled, 'turn-1', 'rolled_back');
assert.equal(explicitlyUndone[0].status, 'rolled_back', 'undo must mark previously committed turn events as rolled back');
const rolledBack = events.reconcileDomainEventStatuses([event], new Map());
assert.equal(rolledBack[0].status, 'rolled_back');
assert.equal(events.getCommittedCommandRecords([event]).length, 0);
assert.equal(events.getCommittedCommandRecords(reconciled).length, 1);

// Persisted committed commands rehydrate the executor's idempotency cache.
const executor = new commands.GameCommandExecutor();
let applied = 0;
const context = {
  getWorldVersion: () => 3,
  getEntityVersion: () => undefined,
  incrementWorldVersion: () => {},
};
executor.execute(command, context, () => { applied += 1; return { saved: true }; });
assert.equal(applied, 1);
executor.restoreCompleted([{ commandId: command.commandId, fingerprint, result: { saved: true } }]);
const duplicateResult = executor.execute(command, context, () => { applied += 1; });
assert.deepEqual(duplicateResult, { saved: true });
assert.equal(applied, 1, 'a committed command retry after restart must not repeat its mutation');
assert.throws(() => executor.execute({ ...command, parameters: { different: true } }, context, () => { applied += 1; }), commands.GameCommandConflictError);

// Complete save export/import contract. API credentials/settings are intentionally outside the allowlist.
const gameData = Object.fromEntries(saves.ALLOWED_SAVE_KEYS.map(key => [key, null]));
gameData.visualNovelGameState_v9 = JSON.stringify({ state: { gamePhase: 'PLAYING' }, version: 0 });
gameData.visualNovelCharacterState_v10 = JSON.stringify({ state: { protagonistId: 'char_12345678', ecsState: { Hero: { id: 'Hero', components: { character: { name: 'Hero', characterId: 'char_12345678', equipment: {} } } } } }, version: 0 });
gameData.visualNovelDomainEventJournal_v1 = JSON.stringify({ schemaVersion: 1, events: [reconciled[0]] });
gameData.visualNovelSetupSettings_v3 = JSON.stringify({ sparkText: 'test world', storyDirectives: 'keep', template: { worldTitle: 'Test', characters: [{ name: 'Hero', gender: '男', age: 20, charm: 40, isProtagonist: true }] } });
const bundle = saves.createSaveBundle({ data: gameData, createdAt: '2026-12-06T00:00:00.000Z' });
const validation = saves.validateSaveBundle(bundle);
assert.equal(validation.ok, true);
assert.deepEqual(validation.bundle.includedKeys, [...saves.CURRENT_GAME_SAVE_KEYS].sort(), 'export must use the complete current key set only');
const replacement = saves.createSaveReplacementData(validation.bundle);
assert.equal(replacement.visualNovelWorldState_v2, null, 'missing current keys must be explicitly cleared during import');
assert.equal(Object.hasOwn(replacement, 'visualNovelGameState_v8'), false, 'legacy aliases must not remain authoritative');
const tampered = structuredClone(bundle);
tampered.data.visualNovelGameState_v9 = JSON.stringify({ tampered: true });
assert.equal(saves.validateSaveBundle(tampered).ok, false, 'tampered save must fail checksum validation');
const unknownKey = structuredClone(bundle);
unknownKey.data.localStoragePassword = 'bad';
unknownKey.includedKeys = Object.keys(unknownKey.data).sort();
unknownKey.checksum = saves.calculateSaveBundleChecksum({
  format: unknownKey.format, formatVersion: unknownKey.formatVersion,
  gameSchemaVersion: unknownKey.gameSchemaVersion, createdAt: unknownKey.createdAt,
  includedKeys: unknownKey.includedKeys, data: unknownKey.data,
});
assert.equal(saves.validateSaveBundle(unknownKey).ok, false, 'unknown keys must not be imported even with a matching checksum');
const invalidJson = structuredClone(bundle);
invalidJson.data.visualNovelGameState_v9 = '{bad-json';
invalidJson.checksum = saves.calculateSaveBundleChecksum({
  format: invalidJson.format, formatVersion: invalidJson.formatVersion,
  gameSchemaVersion: invalidJson.gameSchemaVersion, createdAt: invalidJson.createdAt,
  includedKeys: invalidJson.includedKeys, data: invalidJson.data,
});
assert.equal(saves.validateSaveBundle(invalidJson).ok, false, 'malformed nested Zustand state must be rejected');
const legacy = saves.validateSaveBundle({
  version: 9, exportedAt: '2026-12-05T20:00:00.000Z',
  data: {
    visualNovelGameState_v8: JSON.stringify({ gamePhase: 'PLAYING', storyHistory: [] }),
    visualNovelCharacterState_v8: JSON.stringify({ protagonistId: 'Legacy Hero', ecsState: { 'Legacy Hero': { id: 'Legacy Hero', components: { character: { name: 'Legacy Hero', equipment: {} } } } } }),
    visualNovelSetupSettings_v2: JSON.stringify({ sparkText: '旧世界设定', storyDirectives: '保留' }),
    visualNovelSettings_v8: JSON.stringify({ apiKey: 'private-secret' }),
  },
});
assert.equal(legacy.ok, true, 'previous official save format must still import');
assert.equal(Object.hasOwn(legacy.bundle.data, 'visualNovelSettings_v8'), false, 'legacy API settings must be excluded');
assert.equal(legacy.bundle.data.visualNovelGameState_v9 !== null, true, 'v8 game data must migrate to the current game key');
assert.equal(legacy.bundle.data.visualNovelCharacterState_v10 !== null, true, 'v8 character data must migrate to stable-ID store key');
assert.equal(JSON.parse(legacy.bundle.data.visualNovelSetupSettings_v3).sparkText, '旧世界设定', 'old setup data must migrate to the current setup key');
assert.equal(legacy.bundle.data.visualNovelGameState_v8, undefined, 'legacy keys must not remain in the canonical bundle');
const legacyFallback = saves.validateSaveBundle({ version: 9, data: { visualNovelGameState_v8: JSON.stringify({ gamePhase: 'PLAYING' }), visualNovelGameState_v9: null } });
assert.equal(legacyFallback.ok, true);
assert.notEqual(legacyFallback.bundle.data.visualNovelGameState_v9, null, 'a null current alias must not shadow a valid older save key');
assert.throws(() => saves.createSaveBundle({ data: { ...Object.fromEntries(saves.CURRENT_GAME_SAVE_KEYS.map(key => [key, null])), visualNovelSetupSettings_v3: JSON.stringify({ sparkText: 'x', template: { apiKey: 'secret' } }) } }), /凭据字段/, 'setup data must reject nested credential fields');
const futureSchema = structuredClone(bundle);
futureSchema.gameSchemaVersion = saves.CURRENT_GAME_SCHEMA_VERSION + 1;
futureSchema.checksum = saves.calculateSaveBundleChecksum({ format: futureSchema.format, formatVersion: futureSchema.formatVersion, gameSchemaVersion: futureSchema.gameSchemaVersion, createdAt: futureSchema.createdAt, includedKeys: futureSchema.includedKeys, data: futureSchema.data });
assert.equal(saves.validateSaveBundle(futureSchema).ok, false, 'newer game schemas must be rejected safely');
assert.equal(saves.validateSaveBundle({ data: { arbitrary: 'bad' } }).ok, false);

console.log('V20.4 domain contracts: immutable event records, secret redaction, durable idempotency rehydration, transaction reconciliation, complete save validation, legacy import and checksum tamper rejection — all passed.');
