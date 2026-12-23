import { isGameCommandType, type GameCommand, type GameCommandType } from './gameCommand';

export type DomainEventStatus = 'pending' | 'committed' | 'rolled_back';

export interface DomainEvent {
  schemaVersion: 1;
  eventId: string;
  commandId: string;
  commandFingerprint: string;
  commandType: GameCommandType;
  actorId: string;
  targetId: string | null;
  origin: string;
  transactionId: string | null;
  occurredAt: number;
  worldVersionBefore: number;
  worldVersionAfter: number;
  status: DomainEventStatus;
  /** Monotonic append order assigned by the journal; absent in legacy schema-1 records. */
  journalSequence?: number;
  parametersSummary?: Record<string, unknown>;
  resultSummary?: unknown;
}

export interface DomainEventJournalEnvelope {
  schemaVersion: 1;
  events: DomainEvent[];
}

const REDACT_KEY = /api.?key|token|secret|password|credential|authorization/i;
const MAX_TEXT = 500;
const MAX_JSON_BYTES = 8_192;

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 5) return '[depth-limited]';
  if (value === null || typeof value === 'boolean' || typeof value === 'number') {
    return typeof value === 'number' && !Number.isFinite(value) ? null : value;
  }
  if (typeof value === 'string') return value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}…` : value;
  if (Array.isArray(value)) return value.slice(0, 50).map(item => sanitizeValue(item, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>).slice(0, 80)) {
      if (REDACT_KEY.test(key)) continue;
      out[key] = sanitizeValue(child, depth + 1);
    }
    return out;
  }
  return String(value).slice(0, MAX_TEXT);
}

function boundedSummary(value: unknown): unknown {
  const sanitized = sanitizeValue(value);
  try {
    const encoded = JSON.stringify(sanitized);
    if (encoded && new TextEncoder().encode(encoded).byteLength <= MAX_JSON_BYTES) return sanitized;
  } catch { /* omit non-serializable summaries */ }
  return { omitted: true, reason: 'summary-too-large-or-not-serializable' };
}

export function createDomainEvent(input: {
  command: GameCommand;
  commandFingerprint: string;
  transactionId?: string | null;
  worldVersionBefore: number;
  worldVersionAfter: number;
  status: DomainEventStatus;
  occurredAt?: number;
  result?: unknown;
}): DomainEvent {
  return {
    schemaVersion: 1,
    eventId: input.command.eventId,
    commandId: input.command.commandId,
    commandFingerprint: input.commandFingerprint,
    commandType: input.command.commandType,
    actorId: input.command.actorId,
    targetId: input.command.targetId,
    origin: input.command.origin,
    transactionId: input.transactionId ?? null,
    occurredAt: input.occurredAt ?? Date.now(),
    worldVersionBefore: input.worldVersionBefore,
    worldVersionAfter: input.worldVersionAfter,
    status: input.status,
    parametersSummary: boundedSummary(input.command.parameters) as Record<string, unknown>,
    resultSummary: boundedSummary(input.result),
  };
}

export function validateDomainEvent(value: unknown): value is DomainEvent {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const event = value as Record<string, unknown>;
  return event.schemaVersion === 1
    && typeof event.eventId === 'string' && !!event.eventId.trim()
    && typeof event.commandId === 'string' && !!event.commandId.trim()
    && typeof event.commandFingerprint === 'string' && !!event.commandFingerprint
    && isGameCommandType(event.commandType)
    && typeof event.actorId === 'string' && !!event.actorId.trim()
    && (event.targetId === null || typeof event.targetId === 'string')
    && typeof event.origin === 'string' && !!event.origin.trim()
    && (event.transactionId === null || typeof event.transactionId === 'string')
    && typeof event.occurredAt === 'number' && Number.isFinite(event.occurredAt) && event.occurredAt >= 0
    && Number.isSafeInteger(event.worldVersionBefore) && Number(event.worldVersionBefore) >= 0
    && Number.isSafeInteger(event.worldVersionAfter) && Number(event.worldVersionAfter) >= Number(event.worldVersionBefore)
    && ['pending', 'committed', 'rolled_back'].includes(String(event.status))
    && (event.journalSequence === undefined || (Number.isSafeInteger(event.journalSequence) && Number(event.journalSequence) > 0))
    && (event.parametersSummary === undefined || (typeof event.parametersSummary === 'object' && event.parametersSummary !== null && !Array.isArray(event.parametersSummary)));
}

export function validateDomainEventJournal(value: unknown): value is DomainEventJournalEnvelope {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const envelope = value as Record<string, unknown>;
  if (envelope.schemaVersion !== 1 || !Array.isArray(envelope.events) || envelope.events.length > 50_000) return false;
  const commandFingerprints = new Map<string, string>();
  const eventIds = new Set<string>();
  const journalSequences = new Set<number>();
  for (const event of envelope.events) {
    if (!validateDomainEvent(event) || eventIds.has(event.eventId)) return false;
    const priorFingerprint = commandFingerprints.get(event.commandId);
    // A command may have multiple execution attempts after rollback. The semantic
    // command identity must remain stable across attempts; each attempt has its own eventId.
    if (priorFingerprint !== undefined && priorFingerprint !== event.commandFingerprint) return false;
    commandFingerprints.set(event.commandId, event.commandFingerprint);
    if (event.journalSequence !== undefined) {
      if (journalSequences.has(event.journalSequence)) return false;
      journalSequences.add(event.journalSequence);
    }
    eventIds.add(event.eventId);
  }
  return true;
}

/**
 * Assign append-order sequence values to legacy or newly appended journal records.
 * Existing sequence values are retained; missing values are allocated above the
 * current maximum so a retry cannot collide with an already persisted sequence.
 */
export function assignDomainEventJournalSequences(input: readonly DomainEvent[]): DomainEvent[] {
  let sequence = input.reduce((maximum, event) => Math.max(maximum, event.journalSequence ?? 0), 0);
  return input.map(event => event.journalSequence !== undefined
    ? event
    : { ...event, journalSequence: ++sequence });
}

/**
 * Merge duplicate deliveries of the same event attempt while retaining distinct
 * attempts that reuse a commandId after rollback. This is deliberately fail-closed:
 * an eventId collision or a commandId reused with different semantics is corruption.
 */
export function mergeDomainEventRecords(input: readonly DomainEvent[]): DomainEvent[] {
  const byEventId = new Map<string, DomainEvent>();
  const commandFingerprints = new Map<string, string>();
  const sequenceOwners = new Map<number, string>();
  const statusRank: Record<DomainEventStatus, number> = { pending: 0, committed: 1, rolled_back: 2 };

  for (const event of input) {
    if (!validateDomainEvent(event)) {
      throw new Error(`领域事件日志包含无效记录：${String((event as { eventId?: unknown } | null)?.eventId ?? 'unknown')}`);
    }
    const knownFingerprint = commandFingerprints.get(event.commandId);
    if (knownFingerprint !== undefined && knownFingerprint !== event.commandFingerprint) {
      throw new Error(`领域事件日志包含冲突 commandId：${event.commandId}`);
    }
    commandFingerprints.set(event.commandId, event.commandFingerprint);
    if (event.journalSequence !== undefined) {
      const sequenceOwner = sequenceOwners.get(event.journalSequence);
      if (sequenceOwner !== undefined && sequenceOwner !== event.eventId) {
        throw new Error(`领域事件日志包含重复 journalSequence：${event.journalSequence}`);
      }
      sequenceOwners.set(event.journalSequence, event.eventId);
    }

    const previous = byEventId.get(event.eventId);
    if (!previous) {
      byEventId.set(event.eventId, event);
      continue;
    }
    if (previous.commandId !== event.commandId || previous.commandFingerprint !== event.commandFingerprint) {
      throw new Error(`领域事件日志包含冲突 eventId：${event.eventId}`);
    }
    // One eventId identifies one transaction attempt. A repeated delivery must
    // preserve its append position; two different sequence values would make the
    // same attempt occupy two contradictory positions in the authoritative log.
    if (previous.journalSequence !== undefined && event.journalSequence !== undefined
      && previous.journalSequence !== event.journalSequence) {
      throw new Error(`领域事件日志同一 eventId 的 journalSequence 冲突：${event.eventId}`);
    }
    // Immutable facts must agree; only lifecycle status may advance during
    // duplicate hydration/flush delivery.
    const sameAttempt = previous.commandType === event.commandType
      && previous.actorId === event.actorId
      && previous.targetId === event.targetId
      && previous.origin === event.origin
      && previous.transactionId === event.transactionId
      && previous.occurredAt === event.occurredAt
      && previous.worldVersionBefore === event.worldVersionBefore
      && previous.worldVersionAfter === event.worldVersionAfter
      && JSON.stringify(previous.parametersSummary) === JSON.stringify(event.parametersSummary)
      && JSON.stringify(previous.resultSummary) === JSON.stringify(event.resultSummary);
    if (!sameAttempt) throw new Error(`领域事件日志同一 eventId 的事实内容冲突：${event.eventId}`);
    const mergedDuplicate: DomainEvent = {
      ...previous,
      ...(previous.journalSequence === undefined && event.journalSequence !== undefined
        ? { journalSequence: event.journalSequence }
        : {}),
      ...(statusRank[event.status] > statusRank[previous.status] ? { status: event.status } : {}),
    };
    byEventId.set(event.eventId, mergedDuplicate);
  }

  // Array insertion order is meaningful for legacy records. New journal records
  // carry an explicit monotonic sequence, which takes precedence over wall-clock
  // timestamps (Date.now may be identical for several events in one millisecond).
  const records = [...byEventId.values()];
  if (records.every(event => event.journalSequence !== undefined)) {
    return records.sort((a, b) => a.journalSequence! - b.journalSequence!);
  }
  // Legacy/mixed input: persisted array order is authoritative where sequence
  // metadata is absent. Sorting by occurredAt would rewrite history after clock
  // corrections or multiple events sharing the same millisecond.
  return records;
}

/**
 * Canonicalize legacy/new mixed journals without silently reversing history.
 * A mixed sequence is recoverable only when the legacy rows form one prefix
 * followed by numbered rows, or numbered rows form a prefix followed by newly
 * appended unnumbered rows. Interleaved ambiguity is rejected instead of guessed.
 */
export function normalizeDomainEventJournalOrder(input: readonly DomainEvent[]): DomainEvent[] {
  const records = mergeDomainEventRecords(input);
  if (!records.length) return [];
  const firstSequenced = records.findIndex(event => event.journalSequence !== undefined);
  if (firstSequenced < 0) {
    // For legacy rows, the persisted array order is the only append-order
    // evidence. Wall-clock timestamps may tie or move backwards, so never sort
    // the authoritative journal by occurredAt.
    return assignDomainEventJournalSequences(records);
  }
  const allSequenced = records.every(event => event.journalSequence !== undefined);
  if (allSequenced) return [...records].sort((a, b) => a.journalSequence! - b.journalSequence!);

  const hasUnsequencedAfterFirstSequence = records.slice(firstSequenced).some(event => event.journalSequence === undefined);
  if (!hasUnsequencedAfterFirstSequence) {
    // Legacy rows precede all numbered rows. Sequence values in the numbered
    // suffix define its internal order; rebase after the legacy prefix so the
    // final stream is monotonic and unambiguous.
    // Keep legacy append order from the persisted array. Only the explicit
    // sequence-bearing suffix may be sorted by its authoritative sequence.
    const legacyPrefix = records.slice(0, firstSequenced);
    const numberedSuffix = records.slice(firstSequenced).sort((a, b) => a.journalSequence! - b.journalSequence!);
    return [...legacyPrefix, ...numberedSuffix].map((event, index) => ({ ...event, journalSequence: index + 1 }));
  }

  // Numbered rows may also form a prefix followed by newly appended legacy
  // rows (for example an event appended during recovery before flush assigns a
  // sequence). Accept only this unambiguous contiguous shape. Any interleaving
  // is rejected rather than ordering facts by wall-clock time.
  const firstUnsequenced = records.findIndex(event => event.journalSequence === undefined);
  const numberedPrefix = records.slice(0, firstUnsequenced);
  const unnumberedTail = records.slice(firstUnsequenced);
  const isNumberedPrefix = numberedPrefix.length > 0
    && numberedPrefix.every(event => event.journalSequence !== undefined)
    && unnumberedTail.every(event => event.journalSequence === undefined);
  if (!isNumberedPrefix) {
    throw new Error('领域事件日志混合序号记录交错，无法可靠重建追加顺序。');
  }
  const orderedPrefix = [...numberedPrefix].sort((a, b) => a.journalSequence! - b.journalSequence!);
  const maxSequence = orderedPrefix.reduce((maximum, event) => Math.max(maximum, event.journalSequence || 0), 0);
  return [...orderedPrefix, ...unnumberedTail.map((event, index) => ({ ...event, journalSequence: maxSequence + index + 1 }))];
}

export function setTransactionEventsStatus(
  events: readonly DomainEvent[],
  transactionId: string,
  status: 'committed' | 'rolled_back',
): DomainEvent[] {
  return events.map(event => event.transactionId === transactionId
    && (event.status === 'pending' || (status === 'rolled_back' && event.status === 'committed'))
    ? { ...event, status }
    : event);
}

export function reconcileDomainEventStatuses(
  events: readonly DomainEvent[],
  snapshotStatuses: ReadonlyMap<string, 'pending' | 'committed' | 'restoring'>,
): DomainEvent[] {
  return events.map(event => {
    if (event.status !== 'pending' || !event.transactionId) return event;
    return {
      ...event,
      status: snapshotStatuses.get(event.transactionId) === 'committed' ? 'committed' : 'rolled_back',
    };
  });
}

export function getCommittedCommandRecords(events: readonly DomainEvent[]): Array<{
  commandId: string;
  fingerprint: string;
  result: unknown;
}> {
  // Keep one durable idempotency projection per semantic command. If a prior
  // attempt rolled back and a later attempt committed, only the committed attempt
  // restores the executor cache after restart.
  const committed = new Map<string, { commandId: string; fingerprint: string; result: unknown; occurredAt: number }>();
  for (const event of events) {
    if (event.status !== 'committed') continue;
    const previous = committed.get(event.commandId);
    if (previous && previous.fingerprint !== event.commandFingerprint) {
      throw new Error(`已提交领域事件包含冲突 commandId：${event.commandId}`);
    }
    // The journal supplies events in append order. Do not use occurredAt as an
    // ordering key: millisecond timestamp ties and clock adjustments are valid.
    committed.set(event.commandId, {
      commandId: event.commandId,
      fingerprint: event.commandFingerprint,
      result: event.resultSummary,
      occurredAt: event.occurredAt,
    });
  }
  return [...committed.values()].map(({ commandId, fingerprint, result }) => ({ commandId, fingerprint, result }));
}
