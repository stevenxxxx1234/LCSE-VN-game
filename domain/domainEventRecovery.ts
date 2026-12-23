import {
  normalizeDomainEventJournalOrder,
  validateDomainEvent,
  validateDomainEventJournal,
  type DomainEvent,
} from './domainEvent';

/**
 * Parse an authoritative event journal without treating corruption as an empty log.
 * Returning an empty list is only valid when the authoritative key is genuinely absent.
 *
 * Historical duplicate deliveries are normalized only when they are provably the same
 * event attempt: eventId, command identity, immutable facts and append sequence agree.
 * Conflicting duplicates, unknown command types, invalid records and ambiguous ordering
 * remain fail-closed. The strict journal validator remains strict for persisted envelopes.
 */
export function parseAuthoritativeEventJournal(raw: string | null): DomainEvent[] {
  if (raw === null) return [];
  if (typeof raw !== 'string' || raw.length === 0) {
    throw new Error('领域事件日志内容为空或类型无效，无法安全恢复幂等记录。');
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('领域事件日志结构校验失败');
    }
    const envelope = parsed as Record<string, unknown>;
    if (envelope.schemaVersion !== 1 || !Array.isArray(envelope.events) || envelope.events.length > 50_000) {
      throw new Error('领域事件日志结构校验失败');
    }
    const rawEvents = envelope.events;
    if (!rawEvents.every(validateDomainEvent)) {
      throw new Error('领域事件日志包含无效记录或未知命令类型');
    }

    const normalizedEvents = normalizeDomainEventJournalOrder(rawEvents);
    const normalizedEnvelope = { schemaVersion: 1 as const, events: normalizedEvents };
    if (!validateDomainEventJournal(normalizedEnvelope)) {
      throw new Error('领域事件日志结构校验失败');
    }
    return normalizedEvents;
  } catch (error) {
    throw new Error(`领域事件日志损坏，已拒绝以空日志启动：${error instanceof Error ? error.message : String(error)}`);
  }
}
