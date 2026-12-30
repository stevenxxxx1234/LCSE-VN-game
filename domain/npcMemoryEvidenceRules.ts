import type { NpcMemoryRecord } from './v214ModelExtensions';

export type NpcMemoryEvidenceStatusV1 =
  | 'LEGACY_UNLINKED'
  | 'ARCHIVE_LINKED'
  | 'TRANSACTION_ONLY'
  | 'SOURCE_PENDING'
  | 'SOURCE_ROLLED_BACK'
  | 'SOURCE_NOT_FOUND'
  | 'SOURCE_INTEGRITY_CONFLICT';

export interface NpcMemoryArchiveEntryRefV1 {
  segmentId: string;
  sequence: number;
  contentHash: string;
  worldTimeHours: number | null;
  participantCharacterIds: string[];
}

export interface NpcMemoryEvidenceResolutionV1 {
  schemaVersion: 1;
  status: NpcMemoryEvidenceStatusV1;
  characterId: string;
  memoryId: string;
  sourceTransactionId: string | null;
  archiveGenerationId: string | null;
  archiveCursor: number | null;
  archiveEntries: NpcMemoryArchiveEntryRefV1[];
  domainEventIds: string[];
  turnSnapshotStatus: string | null;
}

export function resolveNpcMemoryEvidenceV1(input: {
  characterId: string;
  memory: Pick<NpcMemoryRecord, 'id' | 'sourceTransactionId'>;
  archiveGenerationId?: string | null;
  archiveCursor?: number | null;
  archiveEntries?: readonly NpcMemoryArchiveEntryRefV1[];
  domainEventIds?: readonly string[];
  turnSnapshotStatus?: string | null;
}): NpcMemoryEvidenceResolutionV1 {
  if (!input || typeof input.characterId !== 'string' || !input.characterId.trim()
    || !input.memory || typeof input.memory.id !== 'string' || !input.memory.id.trim()) {
    throw new Error('NPC 记忆证据查询身份无效。');
  }
  const sourceTransactionId = input.memory.sourceTransactionId ?? null;
  if (sourceTransactionId !== null && (typeof sourceTransactionId !== 'string'
    || !sourceTransactionId.trim() || sourceTransactionId.length > 256
    || sourceTransactionId.trim() !== sourceTransactionId || /[\\s\\u0000-\\u001f\\u007f]/u.test(sourceTransactionId))) {
    throw new Error('NPC 记忆来源事务引用无效。');
  }
  const archiveEntries = [...(input.archiveEntries || [])];
  const domainEventIds = [...new Set((input.domainEventIds || []).filter(id => typeof id === 'string' && id.trim()))];
  for (const entry of archiveEntries) {
    if (!entry || typeof entry.segmentId !== 'string' || !entry.segmentId.trim()
      || !Number.isSafeInteger(entry.sequence) || entry.sequence < 0
      || typeof entry.contentHash !== 'string' || !entry.contentHash.trim()
      || (entry.worldTimeHours !== null && !Number.isFinite(entry.worldTimeHours))
      || !Array.isArray(entry.participantCharacterIds)) {
      throw new Error('NPC 记忆归档证据索引无效。');
    }
  }
  const turnSnapshotStatus = input.turnSnapshotStatus ?? null;
  let status: NpcMemoryEvidenceStatusV1;
  if (!sourceTransactionId) status = 'LEGACY_UNLINKED';
  else if (turnSnapshotStatus === 'rolled_back') status = archiveEntries.length ? 'SOURCE_INTEGRITY_CONFLICT' : 'SOURCE_ROLLED_BACK';
  else if (turnSnapshotStatus === 'pending' || turnSnapshotStatus === 'restoring') status = 'SOURCE_PENDING';
  else if (archiveEntries.length > 0) status = 'ARCHIVE_LINKED';
  else if (turnSnapshotStatus === 'committed' || domainEventIds.length > 0) status = 'TRANSACTION_ONLY';
  else status = 'SOURCE_NOT_FOUND';
  return {
    schemaVersion: 1, status, characterId: input.characterId, memoryId: input.memory.id,
    sourceTransactionId, archiveGenerationId: input.archiveGenerationId ?? null,
    archiveCursor: Number.isSafeInteger(input.archiveCursor) ? Number(input.archiveCursor) : null,
    archiveEntries, domainEventIds, turnSnapshotStatus,
  };
}
