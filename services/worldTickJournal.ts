import { getDomainEventJournalReadSnapshot, hydrateDomainEventJournal, flushDomainEventJournal } from './domainEventJournal';
import { readWorldTickJournal, type WorldTickJournalEntry } from '../domain/worldTickRuntime';

export interface WorldTickJournalReadback {
  verdict: 'TRUE' | 'UNKNOWN' | 'CONFLICT';
  entries: WorldTickJournalEntry[];
  reason: string;
}

/** Read-only snapshot: does not hydrate, flush or mutate either runtime. */
export function getWorldTickJournalReadback(): WorldTickJournalReadback {
  const snapshot = getDomainEventJournalReadSnapshot();
  return readWorldTickJournal(snapshot.journal.events, {
    ready: snapshot.readiness.ready,
    persistenceHealthy: snapshot.readiness.persistenceHealthy,
  });
}

/** Explicit maintenance/readback path for save validation and diagnostics. */
export async function hydrateAndReadWorldTickJournal(): Promise<WorldTickJournalReadback> {
  await hydrateDomainEventJournal();
  await flushDomainEventJournal();
  return getWorldTickJournalReadback();
}
