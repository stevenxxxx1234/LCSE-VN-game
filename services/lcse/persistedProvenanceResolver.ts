import {
  LCSE_RUNTIME_STORAGE_KEY,
} from '../../domain/lcse/persistence';
import { DOMAIN_EVENT_JOURNAL_STORAGE_KEY, getDomainEventJournalReadSnapshot } from '../domainEventJournal';
import { TURN_HISTORY_STORAGE_KEY, useTurnHistoryStore } from '../../stores/useTurnHistoryStore';
import { useLcseRuntimeStore } from '../../stores/useLcseRuntimeStore';
import { readIndexedDbAuthoritativeItems } from '../indexedDbProvenanceReader';
import { resolvePersistedProvenanceFromRuntimeSources } from './persistedProvenanceRuntimeCore';
import type { PersistedProvenanceReport } from '../../domain/lcse/persistedProvenance';

function isPersistHydrated(store: unknown): boolean {
  const api = (store as { persist?: { hasHydrated?: () => boolean } } | null)?.persist;
  try { return typeof api?.hasHydrated === 'function' && api.hasHydrated() === true; }
  catch { return false; }
}

const runtimeSources = {
  keys: {
    lcseRuntime: LCSE_RUNTIME_STORAGE_KEY,
    turnHistory: TURN_HISTORY_STORAGE_KEY,
    domainEventJournal: DOMAIN_EVENT_JOURNAL_STORAGE_KEY,
  },
  isLcseStoreHydrated: () => isPersistHydrated(useLcseRuntimeStore),
  getLcseStoreState: () => useLcseRuntimeStore.getState(),
  isTurnHistoryStoreHydrated: () => isPersistHydrated(useTurnHistoryStore),
  getTurnHistoryStoreState: () => useTurnHistoryStore.getState(),
  getJournalSnapshot: () => getDomainEventJournalReadSnapshot(),
  readPersistedItems: (keys: readonly string[]) => readIndexedDbAuthoritativeItems(keys),
};

/**
 * Trusted runtime-facing resolver. The caller may select a registered policy version,
 * but cannot submit a custom binding or proof policy. All actual reads are readonly.
 */
export async function resolvePersistedLcseRunProvenance(
  runId: string,
  policyVersion?: string,
): Promise<PersistedProvenanceReport> {
  return resolvePersistedProvenanceFromRuntimeSources(runId, runtimeSources, policyVersion);
}

/** Backwards-named profession helper retained while the first domain slice is migrated to the generic registry. */
export async function resolveProfessionHirePersistedProvenance(runId: string): Promise<PersistedProvenanceReport> {
  return resolvePersistedProvenanceFromRuntimeSources(runId, runtimeSources, '1.0.0');
}
