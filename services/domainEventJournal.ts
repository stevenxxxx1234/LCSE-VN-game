import { gameCommandExecutor } from '../domain/gameCommand';
import {
  createDomainEvent,
  getCommittedCommandRecords,
  normalizeDomainEventJournalOrder,
  reconcileDomainEventStatuses,
  setTransactionEventsStatus,
  validateDomainEventJournal,
  type DomainEvent,
  type DomainEventStatus,
} from '../domain/domainEvent';
import type { GameCommandCommitNotice } from '../domain/gameCommand';
import { parseAuthoritativeEventJournal } from '../domain/domainEventRecovery';
import { idbStorage } from './persistentStorage';

export const DOMAIN_EVENT_JOURNAL_STORAGE_KEY = 'visualNovelDomainEventJournal_v1';
export const MAX_DOMAIN_EVENT_RECORDS = 20_000;

let events: DomainEvent[] = [];
let pendingBeforeHydration: DomainEvent[] = [];
let hydrated = false;
let currentTransactionId: string | null = null;
let hydrationPromise: Promise<void> | null = null;
let writeQueue: Promise<void> = Promise.resolve();
let lastPersistenceError: unknown = null;
let pendingPersistenceWrites = 0;

function dedupeEvents(input: readonly DomainEvent[]): DomainEvent[] {
  // Normalize duplicate delivery and mixed legacy/new append order together.
  // Interleaved ambiguous logs fail closed instead of reversing historical facts.
  return normalizeDomainEventJournalOrder(input).slice(-MAX_DOMAIN_EVENT_RECORDS);
}

function enqueuePersistence(): Promise<void> {
  pendingPersistenceWrites += 1;
  const task = writeQueue.then(async () => {
    const envelope = { schemaVersion: 1, events };
    await idbStorage.setItem(DOMAIN_EVENT_JOURNAL_STORAGE_KEY, JSON.stringify(envelope));
    lastPersistenceError = null;
  });
  const tracked = task.finally(() => { pendingPersistenceWrites = Math.max(0, pendingPersistenceWrites - 1); });
  writeQueue = tracked.catch(error => { lastPersistenceError = error; });
  return tracked;
}

export async function hydrateDomainEventJournal(): Promise<void> {
  if (hydrated) return;
  if (hydrationPromise) return hydrationPromise;
  hydrationPromise = (async () => {
    const raw = await idbStorage.getItem(DOMAIN_EVENT_JOURNAL_STORAGE_KEY);
    let loaded: DomainEvent[];
    try {
      loaded = parseAuthoritativeEventJournal(raw);
    } catch (error) {
      // Preserve the original bytes under a separate key for manual recovery, but
      // never continue with an empty command cache: that could replay committed work.
      if (raw !== null) {
        const quarantineKey = `visualNovelDomainEventJournal_corrupt_${Date.now()}`;
        try {
          await idbStorage.setItem(quarantineKey, raw);
        } catch (quarantineError) {
          throw new AggregateError([error, quarantineError], '领域事件日志损坏，且隔离备份失败；已阻止游戏启动写入。');
        }
      }
      throw error;
    }
    events = dedupeEvents([...loaded, ...pendingBeforeHydration]);
    pendingBeforeHydration = [];
    hydrated = true;
    gameCommandExecutor.restoreCompleted(getCommittedCommandRecords(events));
    if (events.length > 0 || raw === null) await enqueuePersistence();
  })();
  try {
    await hydrationPromise;
  } finally {
    hydrationPromise = null;
  }
}

function recordCommit(notice: GameCommandCommitNotice): void {
  const event = createDomainEvent({
    command: notice.command,
    commandFingerprint: notice.fingerprint,
    transactionId: currentTransactionId,
    worldVersionBefore: notice.worldVersionBefore,
    worldVersionAfter: notice.worldVersionAfter,
    status: currentTransactionId ? 'pending' : 'committed',
    result: notice.result,
  });
  if (!hydrated) {
    pendingBeforeHydration = dedupeEvents([...pendingBeforeHydration, event]);
    void hydrateDomainEventJournal().catch(error => {
      lastPersistenceError = error;
      console.error('[domain-event-journal] hydration failed', error);
    });
    return;
  }
  events = dedupeEvents([...events, event]);
  void enqueuePersistence().catch(error => {
    lastPersistenceError = error;
    console.error('[domain-event-journal] persistence failed', error);
  });
}

gameCommandExecutor.setCommitObserver(recordCommit);

export function setDomainEventTransactionId(transactionId: string | null): void {
  currentTransactionId = transactionId;
}

export async function setDomainEventTransactionStatus(
  transactionId: string,
  status: 'committed' | 'rolled_back',
): Promise<void> {
  await hydrateDomainEventJournal();
  events = setTransactionEventsStatus(events, transactionId, status);
  await enqueuePersistence();
  gameCommandExecutor.restoreCompleted(getCommittedCommandRecords(events));
}

export async function reconcileDomainEventTransactions(
  snapshotStatuses: ReadonlyMap<string, 'pending' | 'committed' | 'restoring'>,
): Promise<void> {
  await hydrateDomainEventJournal();
  const reconciled = reconcileDomainEventStatuses(events, snapshotStatuses);
  const changed = reconciled.some((event, index) => event.status !== events[index]?.status);
  if (!changed) return;
  events = reconciled;
  await enqueuePersistence();
  gameCommandExecutor.restoreCompleted(getCommittedCommandRecords(events));
}

export async function flushDomainEventJournal(): Promise<void> {
  await hydrateDomainEventJournal();
  await writeQueue;
  if (lastPersistenceError) {
    const reason = lastPersistenceError instanceof Error ? lastPersistenceError.message : String(lastPersistenceError);
    throw new Error(`领域事件日志未能持久化：${reason}`);
  }
}

export function getDomainEventJournalSnapshot(): readonly DomainEvent[] {
  return events.slice();
}

export function validateDomainEventJournalStorage(): { ok: boolean; count: number; pending: number } {
  const envelope = { schemaVersion: 1, events };
  return {
    ok: validateDomainEventJournal(envelope),
    count: events.length,
    pending: events.filter(event => event.status === 'pending').length,
  };
}


export interface DomainEventJournalReadiness {
  hydrated: boolean;
  persistenceHealthy: boolean;
  pendingPersistenceWrites: number;
  pendingBeforeHydration: number;
  eventCount: number;
  pendingEventCount: number;
  ready: boolean;
}

/** Read-only readiness probe. It never hydrates, flushes, repairs or writes. */
export function getDomainEventJournalReadiness(): DomainEventJournalReadiness {
  const pendingEventCount = events.filter(event => event.status === 'pending').length;
  const persistenceHealthy = lastPersistenceError === null;
  return {
    hydrated,
    persistenceHealthy,
    pendingPersistenceWrites,
    pendingBeforeHydration: pendingBeforeHydration.length,
    eventCount: events.length,
    pendingEventCount,
    ready: hydrated && persistenceHealthy && pendingPersistenceWrites === 0 && pendingBeforeHydration.length === 0,
  };
}

/** Atomic in-memory read view paired with readiness; no storage side effects. */
export function getDomainEventJournalReadSnapshot(): {
  readiness: DomainEventJournalReadiness;
  journal: { schemaVersion: 1; events: readonly DomainEvent[] };
} {
  return { readiness: getDomainEventJournalReadiness(), journal: { schemaVersion: 1, events: events.slice() } };
}
