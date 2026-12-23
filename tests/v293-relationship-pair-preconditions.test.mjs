import assert from 'node:assert/strict';
import path from 'node:path';
const { assertRelationshipPairPreconditions } = await import(path.join(process.cwd(), '.test-build/domain/relationshipPairPreconditions.js'));
const { createGameCommand, GameCommandExecutor } = await import(path.join(process.cwd(), '.test-build/domain/gameCommand.js'));

const a = { characterId: 'char_aaaaaaaa', name: '甲', entityVersion: 4 };
const b = { characterId: 'char_bbbbbbbb', name: '乙', entityVersion: 7 };
const base = {
  expectedWorldVersion: 12, actualWorldVersion: 12,
  endpointA: a, endpointB: b, currentCharacters: [a, b],
};
assert.deepEqual(assertRelationshipPairPreconditions(base), { latestA: a, latestB: b });

// World changes after plan preparation: reject before any caller write.
assert.throws(() => assertRelationshipPairPreconditions({ ...base, actualWorldVersion: 13 }), /世界版本已变化/);
// Rename preserves CharacterId, but the prepared name-keyed edge plan is stale.
assert.throws(() => assertRelationshipPairPreconditions({ ...base, currentCharacters: [{ ...a, name: '甲改名' }, b] }), /显示名已变化/);
// A same-display-name replacement is a different entity and must never inherit the old plan.
assert.throws(() => assertRelationshipPairPreconditions({ ...base, currentCharacters: [{ ...a, characterId: 'char_cccccccc' }, b] }), /CharacterId 不存在或不唯一/);
// The same name cannot be recovered through a conflicting ID supplied as the other endpoint.
assert.throws(() => assertRelationshipPairPreconditions({ ...base, endpointA: { ...a, characterId: 'char_cccccccc' } }), /CharacterId 不存在或不唯一/);
// A changed endpoint entity version invalidates the prepared pair even if worldVersion is unchanged.
assert.throws(() => assertRelationshipPairPreconditions({ ...base, currentCharacters: [a, { ...b, entityVersion: 8 }] }), /entityVersion 已变化/);
// Duplicate IDs are ambiguous even when one row appears first.
assert.throws(() => assertRelationshipPairPreconditions({ ...base, currentCharacters: [a, b, { ...b, name: '乙的重复记录' }] }), /CharacterId 不存在或不唯一/);
// NFKC/whitespace collision is detected, but exact persisted display names are not rewritten.
assert.throws(() => assertRelationshipPairPreconditions({ ...base, currentCharacters: [a, b, { characterId: 'char_cccccccc', name: ' 甲 ', entityVersion: 0 }] }), /NFKC\/空白规范化碰撞/);
// No name-only identity fallback is permitted.
assert.throws(() => assertRelationshipPairPreconditions({ ...base, endpointA: { name: '甲', entityVersion: 4 } }), /缺少可验证的 CharacterId/);
// Exercise the real command executor's optimistic world/entity version gates.
const command = createGameCommand({
  commandType: 'relationship.set', actorId: a.characterId, targetId: b.characterId,
  expectedWorldVersion: 12, expectedEntityVersion: b.entityVersion,
  origin: 'relationship:sync-pair', parameters: { aCharacterId: a.characterId, bCharacterId: b.characterId },
  commandId: 'stale-plan-command', eventId: 'stale-plan-event', createdAt: 10,
});
const executor = new GameCommandExecutor();
let handlerCalls = 0;
const context = (worldVersion, entityVersion) => ({
  getWorldVersion: () => worldVersion,
  getEntityVersion: () => entityVersion,
  incrementWorldVersion: () => { worldVersion += 1; },
});
assert.throws(() => executor.execute(command, context(13, 7), () => { handlerCalls += 1; }), /World version conflict/);
assert.throws(() => executor.execute(command, context(12, 8), () => { handlerCalls += 1; }), /Entity version conflict/);
assert.equal(handlerCalls, 0, 'stale command preconditions must reject before mutation');
console.log('V20.61.19 relationship pair stale-plan, endpoint identity, entity-version and normalized-name differential tests passed.');
