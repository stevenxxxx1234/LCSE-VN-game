import { validateDomainEvent, type DomainEvent, type DomainEventStatus } from './domainEvent';

export type RelationshipJournalEvidenceKind =
  | 'FORMAL_RELATION_SET'
  | 'UNCLASSIFIED_RELATIONSHIP_COMMAND'
  | 'RELATIONSHIP_REMOVE'
  | 'CHARACTER_RELATION_FIELD_UPDATE'
  | 'RELATIONSHIP_RECONCILIATION'
  | 'RELATIONSHIP_AFFINITY_PROJECTION'
  | 'POSSIBLE_ITEM_TRANSACTION_RELATION_SIDE_EFFECT'
  | 'POSSIBLE_CHARACTER_CREATE_OR_UPSERT_WITH_UNDISCLOSED_RELATION_FIELDS'
  | 'CHARACTER_OR_WORLD_LIFECYCLE_SIGNAL';

export type RelationshipJournalSummaryAvailability = 'AVAILABLE' | 'OMITTED' | 'MISSING';

export interface RelationshipJournalEvidenceRecord {
  sourceEventId: string;
  sourceCommandId: string;
  sourceJournalSequence: number | null;
  sourceOrder: number;
  occurredAt: number;
  commandType: DomainEvent['commandType'];
  origin: string;
  transactionId: string | null;
  journalStatus: DomainEventStatus;
  evidenceKind: RelationshipJournalEvidenceKind;
  summaryAvailability: RelationshipJournalSummaryAvailability;
  /** Counts/shape observations only; character names, IDs and relation labels are not copied out. */
  endpointReferenceFieldCount: number;
  pairCountObserved: number | null;
  projectionCountObserved: number | null;
  projectionArrayMayBeBounded: boolean;
  relationTagsCountObserved: number | null;
  relationFieldsMentioned: string[];
  /** True when a known Character creation/upsert writer hides the full payload behind a displayName-only event summary. */
  characterPayloadFieldsUndisclosed: boolean;
  clearRelationshipsFlagObserved: boolean | null;
  metValueObserved: boolean;
  directionalValuesObserved: boolean;
  beforeAfterEdgeValuesObserved: false;
  edgeTombstoneObserved: false;
  summaryMayBeTruncated: boolean;
}

export interface RelationshipJournalEvidenceCoverage {
  completeness: 'NOT_ESTABLISHED';
  inputValid: boolean;
  inputRecordCount: number;
  validRecordCount: number;
  invalidRecordCount: number;
  retentionLimit: number;
  retentionLimitReached: boolean;
  oldestRetainedSequence: number | null;
  newestRetainedSequence: number | null;
  sequencedRecordCount: number;
  unsequencedRecordCount: number;
  sequenceStartsAfterOne: boolean;
  interiorSequenceGapCount: number;
  firstInteriorMissingSequences: number[];
  duplicateSequenceValues: number[];
  duplicateEventIdCount: number;
  duplicateCommandIdCount: number;
  orderingBasis: 'JOURNAL_SEQUENCE' | 'INPUT_ORDER_FALLBACK';
  pendingRecordCount: number;
  committedRecordCount: number;
  rolledBackRecordCount: number;
  relationshipCommandRecordCount: number;
  relationshipEvidenceRecordCount: number;
  opaqueCharacterPayloadRecordCount: number;
  eventIdIsRelationEdgeSource: false;
  hasPerEdgeBeforeAfterHistory: false;
  hasPerEdgeDeletionTombstones: false;
  hasIndependentPersistenceReceipt: false;
  reasons: string[];
}

export interface RelationshipJournalEvidenceAudit {
  coverage: RelationshipJournalEvidenceCoverage;
  records: RelationshipJournalEvidenceRecord[];
}

const DEFAULT_RETENTION_LIMIT = 20_000;
const MAX_REPORTED_SEQUENCE_GAPS = 32;
const RELATION_FIELDS = new Set(['affinities', 'relationships']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function summaryAvailability(summary: unknown): RelationshipJournalSummaryAvailability {
  if (!isRecord(summary)) return 'MISSING';
  return summary.omitted === true ? 'OMITTED' : 'AVAILABLE';
}

function safeFields(summary: unknown): string[] {
  if (!isRecord(summary) || !Array.isArray(summary.fields)) return [];
  return [...new Set(summary.fields.filter((item): item is string =>
    typeof item === 'string' && RELATION_FIELDS.has(item)))].sort();
}

function isBoundedString(value: unknown): boolean {
  return typeof value === 'string' && value.length > 0 && value.length <= 500 && !value.endsWith('…');
}

function classify(event: DomainEvent, sourceOrder: number): RelationshipJournalEvidenceRecord | null {
  const summary = isRecord(event.parametersSummary) ? event.parametersSummary : null;
  const availability = summaryAvailability(event.parametersSummary);
  const fields = safeFields(summary);
  const projectionRows = Array.isArray(summary?.projections) ? summary!.projections as unknown[] : [];
  const projectionRecords = projectionRows.filter(isRecord);
  const observedTagCount = Array.isArray(summary?.tags)
    ? summary!.tags.length
    : projectionRecords.reduce((count, row) => count + (Array.isArray(row.tags) ? row.tags.length : 0), 0);
  const common = {
    sourceEventId: event.eventId,
    sourceCommandId: event.commandId,
    sourceJournalSequence: Number.isSafeInteger(event.journalSequence) ? event.journalSequence! : null,
    sourceOrder,
    occurredAt: event.occurredAt,
    commandType: event.commandType,
    origin: event.origin,
    transactionId: event.transactionId,
    journalStatus: event.status,
    summaryAvailability: availability,
    endpointReferenceFieldCount: [
      summary?.aCharacterId, summary?.bCharacterId, summary?.characterId,
      summary?.aName, summary?.bName,
    ].filter(value => isBoundedString(value)).length,
    pairCountObserved: null as number | null,
    projectionCountObserved: null as number | null,
    projectionArrayMayBeBounded: false,
    relationTagsCountObserved: Array.isArray(summary?.tags) || projectionRecords.some(row => Array.isArray(row.tags)) ? observedTagCount : null,
    relationFieldsMentioned: fields,
    characterPayloadFieldsUndisclosed: false,
    clearRelationshipsFlagObserved: typeof summary?.clearRelationships === 'boolean' ? summary.clearRelationships : null,
    metValueObserved: typeof summary?.met === 'boolean' || projectionRecords.some(row => typeof row.met === 'boolean'),
    directionalValuesObserved: typeof summary?.aToB === 'number' || typeof summary?.bToA === 'number'
      || projectionRecords.some(row => typeof row.aToB === 'number' || typeof row.bToA === 'number'),
    beforeAfterEdgeValuesObserved: false as const,
    edgeTombstoneObserved: false as const,
    summaryMayBeTruncated: true,
  };

  // These two Character Store producers persist a complete Character payload,
  // but the command summary intentionally carries only displayName. The audit
  // therefore records a possible relation-bearing payload without asserting
  // that affinities/relationships were actually present in this command.
  if ((event.commandType === 'character.create' || event.commandType === 'character.update')
    && (event.origin === 'character-store:upsert' || event.origin === 'character-store:set-protagonist')) {
    return {
      ...common,
      evidenceKind: 'POSSIBLE_CHARACTER_CREATE_OR_UPSERT_WITH_UNDISCLOSED_RELATION_FIELDS',
      characterPayloadFieldsUndisclosed: true,
      summaryMayBeTruncated: true,
    };
  }

  if (event.commandType === 'relationship.set') {
    if (event.origin === 'relationship:sync-pair') {
      return { ...common, evidenceKind: 'FORMAL_RELATION_SET' };
    }
    if (event.origin === 'relationship:characters-met') {
      const pairs = Array.isArray(summary?.pairs) ? summary!.pairs as unknown[] : null;
      return {
        ...common,
        evidenceKind: 'FORMAL_RELATION_SET',
        pairCountObserved: pairs ? pairs.length : null,
        summaryMayBeTruncated: availability !== 'AVAILABLE' || !!pairs && pairs.length >= 50,
      };
    }
    if (event.origin === 'relationship:reconcile-character-projections') {
      const projections = Array.isArray(summary?.projections) ? summary!.projections as unknown[] : null;
      return {
        ...common,
        evidenceKind: 'RELATIONSHIP_RECONCILIATION',
        projectionCountObserved: projections ? projections.length : null,
        projectionArrayMayBeBounded: !!projections && projections.length >= 50,
        summaryMayBeTruncated: availability !== 'AVAILABLE' || !!projections && projections.length >= 50,
      };
    }
    if (event.origin === 'relationship:project-changed-affinity-directions') {
      const changes = Array.isArray(summary?.changes) ? summary!.changes as unknown[] : null;
      return {
        ...common,
        evidenceKind: 'RELATIONSHIP_AFFINITY_PROJECTION',
        projectionCountObserved: changes ? changes.length : (typeof summary?.changedPairCount === 'number' ? summary.changedPairCount : null),
        directionalValuesObserved: !!changes && changes.some(row => !!row && typeof row === 'object'
          && (typeof (row as Record<string, unknown>).aToB === 'number' || typeof (row as Record<string, unknown>).bToA === 'number')),
        projectionArrayMayBeBounded: !!changes && changes.length >= 50,
        summaryMayBeTruncated: availability !== 'AVAILABLE' || !!changes && changes.length >= 50,
      };
    }
    return { ...common, evidenceKind: 'UNCLASSIFIED_RELATIONSHIP_COMMAND' };
  }

  if (event.commandType === 'relationship.remove') {
    return { ...common, evidenceKind: 'RELATIONSHIP_REMOVE' };
  }

  if (event.commandType === 'character.update'
    && (fields.length > 0 || event.origin.startsWith('relationship:')
      || event.origin === 'item-gift:recipient-goodwill' || /affinity|relationship/i.test(event.origin))) {
    return { ...common, evidenceKind: 'CHARACTER_RELATION_FIELD_UPDATE' };
  }

  if (event.commandType === 'item.transaction'
    && event.origin === 'item-transaction:transfer'
    && (summary?.operation === 'transfer' || availability !== 'AVAILABLE')) {
    return { ...common, evidenceKind: 'POSSIBLE_ITEM_TRANSACTION_RELATION_SIDE_EFFECT' };
  }

  if (['character.rename', 'character.purge', 'character.clear', 'character.remove', 'world.reset', 'world.initialize'].includes(event.commandType)) {
    return { ...common, evidenceKind: 'CHARACTER_OR_WORLD_LIFECYCLE_SIGNAL' };
  }

  return null;
}

/**
 * Build a read-only evidence inventory from caller-supplied DomainEvent records.
 * This describes what the retained command journal can and cannot show; it is
 * not a replay engine, edge history, authority resolver, or runtime validator.
 */
export function buildRelationshipJournalEvidenceAudit(input: unknown, retentionLimit = DEFAULT_RETENTION_LIMIT): RelationshipJournalEvidenceAudit {
  if (!Number.isSafeInteger(retentionLimit) || retentionLimit <= 0) {
    throw new Error('Domain event journal retention limit must be a positive safe integer');
  }

  const inputValid = Array.isArray(input);
  const rawRows: unknown[] = inputValid ? input : [];
  const validRows = rawRows.flatMap((value, index) => validateDomainEvent(value) ? [{ event: value, index }] : []);
  const events = validRows.map(row => row.event);
  const allSequenced = events.length > 0 && events.every(event => Number.isSafeInteger(event.journalSequence));
  const ordered = allSequenced
    ? [...validRows].sort((a, b) => a.event.journalSequence! - b.event.journalSequence! || a.index - b.index)
    : validRows;

  const sequences = events
    .map(event => event.journalSequence)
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
    const remaining = MAX_REPORTED_SEQUENCE_GAPS - firstInteriorMissingSequences.length;
    for (let offset = 1; offset <= Math.min(gap, remaining); offset += 1) firstInteriorMissingSequences.push(previous + offset);
  }

  const duplicateEventIds = new Set<string>();
  const duplicateCommandIds = new Set<string>();
  const eventIds = new Set<string>();
  const commandIds = new Set<string>();
  for (const event of events) {
    if (eventIds.has(event.eventId)) duplicateEventIds.add(event.eventId);
    eventIds.add(event.eventId);
    if (commandIds.has(event.commandId)) duplicateCommandIds.add(event.commandId);
    commandIds.add(event.commandId);
  }
  const statusCounts = events.reduce((counts, event) => {
    counts[event.status] += 1;
    return counts;
  }, { pending: 0, committed: 0, rolled_back: 0 } satisfies Record<DomainEventStatus, number>);

  const records = ordered.flatMap(({ event, index }) => {
    const record = classify(event, index);
    return record ? [record] : [];
  });
  const relationshipCommandRecordCount = events.filter(event =>
    event.commandType === 'relationship.set' || event.commandType === 'relationship.remove').length;
  const oldestRetainedSequence = sequences.length ? sequences[0] : null;
  const newestRetainedSequence = sequences.length ? sequences[sequences.length - 1] : null;
  const retentionLimitReached = rawRows.length >= retentionLimit;
  const reasons = [
    'DomainEventJournal 仅保留最近有限数量的记录；达到保留上限时更早历史可能已被淘汰。',
    '调用方提供的内存快照没有独立的持久化成功回执或全生命周期起始水位。',
    '事件参数摘要经过脱敏、深度/数组/字符串/字节数限制；摘要缺失或被省略的数据无法从事件中恢复。',
    'DomainEvent 记录命令尝试及事务状态，不包含每条 RelationEdge 的完整 before/after 值或独立删除 tombstone。',
    'relationship.set/remove 的通用事件不能证明所有关系写入均有独立事件；例如赠礼关系副作用可能只体现为 item.transaction 与嵌套 character.update。',
    '当前关系边 sources 是说明标签，不是 DomainEvent.eventId；本审计不将两者建立伪造映射。',
    '命令提交观察器只记录成功返回的命令处理结果；被拒绝或抛错的尝试不能视为完整历史。',
    'Character Store 的 upsert/set-protagonist 命令摘要只记录 displayName；底层 Character payload 可能包含 affinities/relationships，但事件摘要未披露字段，因此只记为可能的不透明 payload，不断言字段实际存在。',
    '本审计只统计事件证据，不做关系值回放、唯一权威判定、迁移许可或写入。',
  ];
  if (!inputValid) reasons.push('输入不是 DomainEvent 数组，未将其解释为空的完整事件历史。');
  if (rawRows.length !== events.length) reasons.push('输入中含有无效/不可识别事件记录，已计入 invalidRecordCount 并从证据明细剔除。');
  if (retentionLimitReached) reasons.push('输入记录数已达到配置保留上限；更早的关系历史可能缺失。');
  if (oldestRetainedSequence !== null && oldestRetainedSequence > 1) reasons.push('当前保留序列从 1 之后开始；此前历史未包含在输入中。');
  if (interiorSequenceGapCount > 0) reasons.push('事件序列中存在缺口，无法证明关系命令历史连续。');
  if (duplicateSequenceValues.length > 0) reasons.push('发现重复 journalSequence，无法建立唯一事件顺序。');
  if (duplicateEventIds.size > 0) reasons.push('发现重复 eventId，事件记录唯一性不足。');
  if (events.some(event => !Number.isSafeInteger(event.journalSequence))) reasons.push('至少一条旧事件缺少 journalSequence，排序只能回退到输入顺序。');

  return {
    coverage: {
      completeness: 'NOT_ESTABLISHED',
      inputValid,
      inputRecordCount: rawRows.length,
      validRecordCount: events.length,
      invalidRecordCount: rawRows.length - events.length,
      retentionLimit,
      retentionLimitReached,
      oldestRetainedSequence,
      newestRetainedSequence,
      sequencedRecordCount: sequences.length,
      unsequencedRecordCount: events.length - sequences.length,
      sequenceStartsAfterOne: oldestRetainedSequence !== null && oldestRetainedSequence > 1,
      interiorSequenceGapCount,
      firstInteriorMissingSequences,
      duplicateSequenceValues,
      duplicateEventIdCount: duplicateEventIds.size,
      duplicateCommandIdCount: duplicateCommandIds.size,
      orderingBasis: allSequenced ? 'JOURNAL_SEQUENCE' : 'INPUT_ORDER_FALLBACK',
      pendingRecordCount: statusCounts.pending,
      committedRecordCount: statusCounts.committed,
      rolledBackRecordCount: statusCounts.rolled_back,
      relationshipCommandRecordCount,
      relationshipEvidenceRecordCount: records.length,
      opaqueCharacterPayloadRecordCount: records.filter(record => record.characterPayloadFieldsUndisclosed).length,
      eventIdIsRelationEdgeSource: false,
      hasPerEdgeBeforeAfterHistory: false,
      hasPerEdgeDeletionTombstones: false,
      hasIndependentPersistenceReceipt: false,
      reasons,
    },
    records,
  };
}
