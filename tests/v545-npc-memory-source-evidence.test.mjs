import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addNpcMemory, ensureNpcAgentProfile } from '../.test-build/domain/npcAgentRules.js';
import { resolveNpcMemoryEvidenceV1 } from '../.test-build/domain/npcMemoryEvidenceRules.js';

const profile = {
  schemaVersion: 1, goals: [], memories: [], lastDecisionAtHours: 0,
  behaviorPolicyId: 'npc-behavior-profile-policy', behaviorPolicyVersion: 2,
};
const memory = {
  id: 'memory:salary:turn-001', type: 'economy', description: '工资结算已完成',
  occurredAtHours: 24, relatedCharacterIds: [], importance: 20, sourceTransactionId: 'turn:source-001',
};
const recorded = addNpcMemory(profile, memory);
assert.equal(recorded.memories[0].sourceTransactionId, 'turn:source-001',
  'new deterministic NPC memories must retain the exact active TurnTransaction reference');
assert.throws(() => addNpcMemory(profile, { ...memory, sourceTransactionId: '  ' }), /NPC 记忆记录无效/u,
  'malformed transaction references must fail closed');
assert.throws(() => addNpcMemory(recorded, { ...memory, sourceTransactionId: 'turn:other' }), /幂等 ID 冲突/u,
  'a stable memory ID cannot be rebound to a different source transaction');

const character = {
  characterId: 'char_v545_memory_owner', name: '记忆归属 NPC', gender: '男性', age: 28, ageInDays: 10220,
  lifespanDays: 30000, description: '有独立生活经历的角色', personalityTraitsText: '谨慎',
  preferences: { text: '重视可靠记录', isLocked: false }, professions: [], assets: {}, skills: [], stats: [], attributes: [],
  affinities: [], relationships: [], equipment: {}, isFollowed: false, lifeStatus: 'alive', npcAgent: recorded,
};
const ensured = ensureNpcAgentProfile(character, 24);
assert.equal(ensured.memories.find(row => row.id === memory.id)?.sourceTransactionId, 'turn:source-001',
  'NPC profile normalization must preserve source references while retaining the bounded memory list');

const archiveEntry = {
  segmentId: 'story-segment:v545:001', sequence: 12, contentHash: 'a1b2c3d4',
  worldTimeHours: 24, participantCharacterIds: ['char_v545_memory_owner'],
};
const resolve = input => resolveNpcMemoryEvidenceV1({ characterId: character.characterId, memory, ...input });
assert.equal(resolve({}).status, 'SOURCE_NOT_FOUND', 'an unresolvable transaction must not be presented as evidence');
assert.equal(resolve({ turnSnapshotStatus: 'committed' }).status, 'TRANSACTION_ONLY',
  'a committed transaction remains a usable evidence pointer even when it has no narrative scene');
assert.equal(resolve({ archiveEntries: [archiveEntry], turnSnapshotStatus: 'committed' }).status, 'ARCHIVE_LINKED',
  'a source transaction with archive entries must resolve to the append-only scene index');
assert.equal(resolve({ turnSnapshotStatus: 'pending' }).status, 'SOURCE_PENDING');
assert.equal(resolve({ turnSnapshotStatus: 'rolled_back' }).status, 'SOURCE_ROLLED_BACK');
assert.equal(resolve({ archiveEntries: [archiveEntry], turnSnapshotStatus: 'rolled_back' }).status, 'SOURCE_INTEGRITY_CONFLICT',
  'a rolled-back source transaction cannot silently claim committed archive evidence');
assert.equal(resolve({ domainEventIds: ['event:v545:001', 'event:v545:001'] }).domainEventIds.length, 1,
  'domain event references are de-duplicated');
const legacy = resolveNpcMemoryEvidenceV1({
  characterId: character.characterId, memory: { id: 'memory:legacy:001' }, archiveEntries: [], domainEventIds: [],
});
assert.equal(legacy.status, 'LEGACY_UNLINKED', 'legacy memories remain readable without fabricated provenance');

const actionHandler = readFileSync('services/actionHandler.ts', 'utf8');
const worldTickStart = actionHandler.indexOf('async function advanceTimeAndWorldCore(');
const worldTickEnd = actionHandler.indexOf('export async function advanceTimeAndWorld(', worldTickStart);
assert.ok(worldTickStart >= 0 && worldTickEnd > worldTickStart, 'production WorldTick core must remain identifiable');
const worldTickCore = actionHandler.slice(worldTickStart, worldTickEnd);
assert.match(worldTickCore, /getActiveTurnTransactionId\(\)/u);
assert.equal((worldTickCore.match(/sourceTransactionId:\s*memorySourceTransactionId/gu) || []).length, 3,
  'economy, life-support and death memories must all bind to the same active transaction');
const transactionSource = readFileSync('services/turnTransaction.ts', 'utf8');
assert.match(transactionSource, /export function getActiveTurnTransactionId\(\): string \| null\s*\{\s*return activeTransactionId;/u);
const evidenceService = readFileSync('services/npcMemoryEvidenceService.ts', 'utf8');
assert.match(evidenceService, /getStoryArchiveEntriesBySourceReference\(\s*manifest\.activeGenerationId,\s*'TRANSACTION',\s*memory\.sourceTransactionId/u,
  'memory retrieval must reuse the existing transaction source-reference index');
assert.match(evidenceService, /getDomainEventJournalSnapshot\(\)/u);
assert.match(evidenceService, /useTurnHistoryStore\.getState\(\)\.snapshots/u);

console.log('PRE-12/V545 NPC memory transaction provenance, legacy compatibility, bounded evidence resolution and archive-index wiring — PASS');
