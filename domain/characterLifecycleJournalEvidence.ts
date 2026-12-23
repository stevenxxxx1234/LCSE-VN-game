import type { DomainEvent, DomainEventStatus } from './domainEvent';

/**
 * Read-only projection of the existing command journal for lifecycle research.
 * This is command-audit evidence, not an authoritative Character lifecycle log.
 */
export type CharacterLifecycleJournalEvidenceKind =
  | 'CHARACTER_CREATE_COMMAND'
  | 'CHARACTER_UPDATE_COMMAND_UNSPECIFIED'
  | 'CHARACTER_RENAME_COMMAND'
  | 'CHARACTER_REMOVE_COMMAND'
  | 'CHARACTER_PURGE_COMMAND'
  | 'CHARACTER_CLEAR_COMMAND'
  | 'WORLD_RESET_COMMAND'
  | 'INHERITANCE_ASSET_DISTRIBUTION_COMMAND';

export type CharacterLifecycleJournalDisposition =
  | 'COMMITTED_COMMAND_RECORD'
  | 'PENDING_TRANSACTION_ATTEMPT'
  | 'ROLLED_BACK_TRANSACTION_ATTEMPT';

export type CharacterLifecycleSubjectResolution =
  | 'STABLE_CHARACTER_ID'
  | 'NON_CANONICAL_TARGET_KEY'
  | 'WORLD_SCOPE_NO_SINGLE_CHARACTER'
  | 'UNRESOLVED';

export type CharacterLifecycleSummaryAvailability = 'AVAILABLE' | 'OMITTED' | 'MISSING';

export interface CharacterLifecycleJournalEvidenceRecord {
  sourceEventId: string;
  sourceCommandId: string;
  sourceJournalSequence: number | null;
  sourceOrder: number;
  occurredAt: number;
  commandType: DomainEvent['commandType'];
  actorId: string;
  origin: string;
  transactionId: string | null;
  journalStatus: DomainEventStatus;
  disposition: CharacterLifecycleJournalDisposition;
  evidenceKind: CharacterLifecycleJournalEvidenceKind;
  subjectResolution: CharacterLifecycleSubjectResolution;
  subjectCharacterId: string | null;
  relatedCharacterIds: string[];
  summaryAvailability: CharacterLifecycleSummaryAvailability;
  /** True only when both oldName/newName survived the bounded summary. Values are intentionally not copied. */
  renameNamePairObserved: boolean;
  /** For character.update this reports requested field names only, never before/after values. */
  lifecycleFieldsMentioned: string[];
  /** A count copied from character.clear summary; it is not an entity list. */
  clearCharacterCountObserved: number | null;
  /** The reset reason is metadata, not proof of which characters were recreated. */
  worldResetReasonObserved: string | null;
}

export interface CharacterLifecycleJournalCoverage {
  completeness: 'NOT_ESTABLISHED';
  retentionLimit: number;
  retainedRecordCount: number;
  retentionLimitReached: boolean;
  oldestRetainedSequence: number | null;
  newestRetainedSequence: number | null;
  sequencedRecordCount: number;
  unsequencedRecordCount: number;
  sequenceStartsAfterOne: boolean;
  interiorSequenceGapCount: number;
  firstInteriorMissingSequences: number[];
  duplicateSequenceValues: number[];
  orderingBasis: 'JOURNAL_SEQUENCE' | 'INPUT_ORDER_FALLBACK';
  pendingRecordCount: number;
  committedRecordCount: number;
  rolledBackRecordCount: number;
  reasons: string[];
}

export interface CharacterLifecycleJournalEvidenceAudit {
  coverage: CharacterLifecycleJournalCoverage;
  records: CharacterLifecycleJournalEvidenceRecord[];
}

const DEFAULT_RETENTION_LIMIT = 20_000;
const CHARACTER_ID_PATTERN = /^char_[A-Za-z0-9_-]{8,80}$/;
const MAX_REPORTED_SEQUENCE_GAPS = 32;
const LIFECYCLE_FIELD_NAMES = new Set([
  'lifeStatus', 'deceasedAtHours', 'inheritanceEstate', 'designatedHeirCharacterId',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function summaryAvailability(summary: unknown): CharacterLifecycleSummaryAvailability {
  if (!isRecord(summary)) return 'MISSING';
  return summary.omitted === true ? 'OMITTED' : 'AVAILABLE';
}

function readBoundedText(value: unknown, maxLength = 160): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength || normalized.endsWith('…')) return null;
  return normalized;
}

function stableCharacterId(value: unknown): string | null {
  return typeof value === 'string' && CHARACTER_ID_PATTERN.test(value) ? value : null;
}

function disposition(status: DomainEventStatus): CharacterLifecycleJournalDisposition {
  if (status === 'committed') return 'COMMITTED_COMMAND_RECORD';
  if (status === 'pending') return 'PENDING_TRANSACTION_ATTEMPT';
  return 'ROLLED_BACK_TRANSACTION_ATTEMPT';
}

function subjectResolution(
  candidate: unknown,
): { resolution: CharacterLifecycleSubjectResolution; characterId: string | null } {
  const id = stableCharacterId(candidate);
  if (id) return { resolution: 'STABLE_CHARACTER_ID', characterId: id };
  if (typeof candidate === 'string' && candidate.trim()) {
    return { resolution: 'NON_CANONICAL_TARGET_KEY', characterId: null };
  }
  return { resolution: 'UNRESOLVED', characterId: null };
}

function lifecycleFields(summary: unknown): string[] {
  if (!isRecord(summary) || !Array.isArray(summary.fields)) return [];
  return [...new Set(summary.fields.filter((value): value is string =>
    typeof value === 'string' && LIFECYCLE_FIELD_NAMES.has(value)))];
}

function evidenceRecord(event: DomainEvent, sourceOrder: number): CharacterLifecycleJournalEvidenceRecord | null {
  const summary = isRecord(event.parametersSummary) ? event.parametersSummary : null;
  const common = {
    sourceEventId: event.eventId,
    sourceCommandId: event.commandId,
    sourceJournalSequence: Number.isSafeInteger(event.journalSequence) ? event.journalSequence! : null,
    sourceOrder,
    occurredAt: event.occurredAt,
    commandType: event.commandType,
    actorId: event.actorId,
    origin: event.origin,
    transactionId: event.transactionId,
    journalStatus: event.status,
    disposition: disposition(event.status),
    summaryAvailability: summaryAvailability(event.parametersSummary),
    renameNamePairObserved: false,
    lifecycleFieldsMentioned: [] as string[],
    clearCharacterCountObserved: null as number | null,
    worldResetReasonObserved: null as string | null,
    relatedCharacterIds: [] as string[],
  };

  switch (event.commandType) {
    case 'character.create':
    case 'character.rename':
    case 'character.remove': {
      const subject = subjectResolution(event.targetId);
      return {
        ...common,
        evidenceKind: event.commandType === 'character.create' ? 'CHARACTER_CREATE_COMMAND'
          : event.commandType === 'character.rename' ? 'CHARACTER_RENAME_COMMAND' : 'CHARACTER_REMOVE_COMMAND',
        subjectResolution: subject.resolution,
        subjectCharacterId: subject.characterId,
        renameNamePairObserved: event.commandType === 'character.rename'
          && !!readBoundedText(summary?.oldName) && !!readBoundedText(summary?.newName),
      };
    }
    case 'character.update': {
      const subject = subjectResolution(event.targetId);
      return {
        ...common,
        evidenceKind: 'CHARACTER_UPDATE_COMMAND_UNSPECIFIED',
        subjectResolution: subject.resolution,
        subjectCharacterId: subject.characterId,
        lifecycleFieldsMentioned: lifecycleFields(summary),
      };
    }
    case 'character.purge': {
      // The purge service intentionally leaves targetId null because the ECS
      // entity is removed during beforeExecute. Its explicit characterId lives
      // in the sanitized parameters summary instead.
      const subject = subjectResolution(summary?.characterId);
      return {
        ...common,
        evidenceKind: 'CHARACTER_PURGE_COMMAND',
        subjectResolution: subject.resolution,
        subjectCharacterId: subject.characterId,
      };
    }
    case 'character.clear': {
      const count = summary?.characterCount;
      return {
        ...common,
        evidenceKind: 'CHARACTER_CLEAR_COMMAND',
        subjectResolution: 'WORLD_SCOPE_NO_SINGLE_CHARACTER',
        subjectCharacterId: null,
        clearCharacterCountObserved: Number.isSafeInteger(count) && Number(count) >= 0 ? Number(count) : null,
      };
    }
    case 'world.reset': {
      return {
        ...common,
        evidenceKind: 'WORLD_RESET_COMMAND',
        subjectResolution: 'WORLD_SCOPE_NO_SINGLE_CHARACTER',
        subjectCharacterId: null,
        worldResetReasonObserved: readBoundedText(summary?.reason, 80),
      };
    }
    case 'inheritance.distribute': {
      const ownerId = stableCharacterId(summary?.ownerId);
      const beneficiaryId = stableCharacterId(summary?.beneficiaryId) || stableCharacterId(event.targetId);
      const relatedCharacterIds = [...new Set([ownerId, beneficiaryId].filter((id): id is string => !!id))];
      return {
        ...common,
        evidenceKind: 'INHERITANCE_ASSET_DISTRIBUTION_COMMAND',
        subjectResolution: ownerId ? 'STABLE_CHARACTER_ID' : 'UNRESOLVED',
        subjectCharacterId: ownerId,
        relatedCharacterIds,
      };
    }
    default:
      return null;
  }
}

/**
 * Build a bounded, read-only audit projection from caller-supplied journal records.
 * It never hydrates, mutates, persists, or authorizes game state.
 */
export function buildCharacterLifecycleJournalEvidenceAudit(
  input: readonly DomainEvent[],
  retentionLimit = DEFAULT_RETENTION_LIMIT,
): CharacterLifecycleJournalEvidenceAudit {
  if (!Number.isSafeInteger(retentionLimit) || retentionLimit <= 0) {
    throw new Error('Domain event journal retention limit must be a positive safe integer');
  }

  const indexed = input.map((event, index) => ({ event, index }));
  const allSequenced = indexed.every(row => Number.isSafeInteger(row.event.journalSequence));
  const ordered = allSequenced
    ? [...indexed].sort((a, b) => a.event.journalSequence! - b.event.journalSequence! || a.index - b.index)
    : indexed;

  const sequences = indexed
    .map(row => row.event.journalSequence)
    .filter((sequence): sequence is number => Number.isSafeInteger(sequence))
    .sort((a, b) => a - b);
  const duplicateSequenceValues = [...new Set(sequences.filter((sequence, index) => index > 0 && sequence === sequences[index - 1]))];
  let interiorSequenceGapCount = 0;
  const firstInteriorMissingSequences: number[] = [];
  for (let index = 1; index < sequences.length; index += 1) {
    const previous = sequences[index - 1];
    const current = sequences[index];
    const gap = current - previous - 1;
    if (gap <= 0) continue;
    interiorSequenceGapCount += gap;
    const remainingSlots = MAX_REPORTED_SEQUENCE_GAPS - firstInteriorMissingSequences.length;
    const reportCount = Math.min(gap, remainingSlots);
    for (let offset = 1; offset <= reportCount; offset += 1) {
      firstInteriorMissingSequences.push(previous + offset);
    }
  }

  const statuses = input.reduce((count, event) => {
    count[event.status] += 1;
    return count;
  }, { pending: 0, committed: 0, rolled_back: 0 });
  const oldestRetainedSequence = sequences.length ? sequences[0] : null;
  const newestRetainedSequence = sequences.length ? sequences[sequences.length - 1] : null;
  const retentionLimitReached = input.length >= retentionLimit;
  const reasons = [
    `The persisted journal is bounded to the most recent ${retentionLimit} records.`,
    'The current journal envelope has no durable lifetime-start watermark or archive manifest.',
    'A caller-supplied in-memory snapshot does not include an independent persistence/flush-success receipt.',
    'Event parameter summaries are sanitized and bounded; missing/omitted values cannot be reconstructed.',
    'The commit observer records successful command-handler returns; rejected commands and thrown handlers are not represented as lifecycle attempts.',
  ];
  if (retentionLimitReached) reasons.push('The retained record count has reached the configured limit; earlier records may have been evicted.');
  if (oldestRetainedSequence !== null && oldestRetainedSequence > 1) {
    reasons.push('The retained sequence window starts after sequence 1; prior journal history is not present in this input.');
  }
  if (interiorSequenceGapCount > 0) reasons.push('One or more interior journal sequence values are absent from the retained input.');
  if (duplicateSequenceValues.length > 0) reasons.push('Duplicate sequence values were observed; sequence chronology is not uniquely established.');
  if (!allSequenced) reasons.push('At least one legacy record lacks journalSequence; input order is retained as a fallback.');

  return {
    coverage: {
      completeness: 'NOT_ESTABLISHED',
      retentionLimit,
      retainedRecordCount: input.length,
      retentionLimitReached,
      oldestRetainedSequence,
      newestRetainedSequence,
      sequencedRecordCount: sequences.length,
      unsequencedRecordCount: input.length - sequences.length,
      sequenceStartsAfterOne: oldestRetainedSequence !== null && oldestRetainedSequence > 1,
      interiorSequenceGapCount,
      firstInteriorMissingSequences,
      duplicateSequenceValues,
      orderingBasis: allSequenced ? 'JOURNAL_SEQUENCE' : 'INPUT_ORDER_FALLBACK',
      pendingRecordCount: statuses.pending,
      committedRecordCount: statuses.committed,
      rolledBackRecordCount: statuses.rolled_back,
      reasons,
    },
    records: ordered.flatMap(({ event, index }) => {
      const record = evidenceRecord(event, index);
      return record ? [record] : [];
    }),
  };
}
