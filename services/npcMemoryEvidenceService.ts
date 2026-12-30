import { resolveNpcMemoryEvidenceV1 } from '../domain/npcMemoryEvidenceRules';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useTurnHistoryStore } from '../stores/useTurnHistoryStore';
import { getDomainEventJournalSnapshot, hydrateDomainEventJournal } from './domainEventJournal';
import * as storyArchiveRepository from './storyArchiveRepository';

/** Read-only, on-demand resolver. NPC cognition stores only the bounded reference, never the full archive. */
export async function resolveNpcMemoryEvidence(characterId: string, memoryId: string, limit = 100) {
  if (typeof characterId !== 'string' || !characterId.trim() || characterId.length > 256
    || typeof memoryId !== 'string' || !memoryId.trim() || memoryId.length > 256) {
    throw new Error('NPC 记忆证据查询身份无效。');
  }
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(500, Math.floor(limit))) : 100;
  if (!useCharacterStore.persist.hasHydrated()) await useCharacterStore.persist.rehydrate();
  const characters = useCharacterStore.getState().getAllCharacters()
    .filter(character => character.characterId === characterId);
  if (characters.length !== 1) throw new Error('NPC 记忆证据查询角色身份不存在或不唯一。');
  const memories = (characters[0].npcAgent?.memories || []).filter(memory => memory.id === memoryId);
  if (memories.length !== 1) throw new Error('NPC 记忆记录不存在或身份不唯一。');
  const memory = memories[0];
  if (!memory.sourceTransactionId) {
    return resolveNpcMemoryEvidenceV1({ characterId, memory, archiveEntries: [], domainEventIds: [] });
  }
  await hydrateDomainEventJournal();
  if (!useTurnHistoryStore.persist.hasHydrated()) await useTurnHistoryStore.persist.rehydrate();
  const manifest = await storyArchiveRepository.getActiveStoryArchiveManifest();
  const entries = await storyArchiveRepository.getStoryArchiveEntriesBySourceReference(
    manifest.activeGenerationId, 'TRANSACTION', memory.sourceTransactionId, safeLimit,
  );
  const relatedEvents = getDomainEventJournalSnapshot()
    .filter(event => event.transactionId === memory.sourceTransactionId);
  const domainEventIds = relatedEvents
    .filter(event => event.status === 'committed')
    .map(event => event.eventId);
  const snapshot = useTurnHistoryStore.getState().snapshots
    .find(row => row.id === memory.sourceTransactionId);
  const turnSnapshotStatus = snapshot?.status ?? (
    relatedEvents.some(event => event.status === 'rolled_back') ? 'rolled_back' :
      relatedEvents.some(event => event.status === 'pending') ? 'pending' :
        domainEventIds.length > 0 ? 'committed' : null
  );
  return resolveNpcMemoryEvidenceV1({
    characterId, memory, archiveGenerationId: manifest.activeGenerationId, archiveCursor: manifest.cursor,
    archiveEntries: entries.map(entry => ({
      segmentId: entry.segment.id, sequence: entry.metadata.sequence, contentHash: entry.metadata.contentHash,
      worldTimeHours: entry.metadata.worldTimeHours,
      participantCharacterIds: entry.metadata.participantCharacterIds,
    })),
    domainEventIds, turnSnapshotStatus,
  });
}
