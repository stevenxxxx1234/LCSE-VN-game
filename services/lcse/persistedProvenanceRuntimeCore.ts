import {
  GAME_LCSE_RUNTIME_SCHEMA_VERSION,
} from '../../domain/lcseRuntime';
import {
  LCSE_RUNTIME_PERSIST_VERSION,
  normalizeLcseRuntimeSnapshot,
  type LcseOperationRun,
} from '../../domain/lcse/persistence';
import {
  resolvePersistedLcseRunProvenance,
  unresolvedPersistedProvenance,
  type PersistedProvenanceReport,
} from '../../domain/lcse/persistedProvenance';
import { resolveTrustedPersistedProvenancePolicy } from '../../domain/lcse/persistedProvenancePolicyRegistry';
import { validateDomainEventJournal } from '../../domain/domainEvent';
import { validateTurnSnapshotShape, type GameTurnSnapshot } from '../turnSnapshotContract';
import type { DomainEventJournalEnvelope } from '../../domain/domainEvent';
import type { LcseRuntimeSnapshot } from '../../domain/lcse/persistence';

export interface PersistedRuntimeStoreState {
  readonly runs?: readonly LcseOperationRun[];
  readonly snapshots?: readonly GameTurnSnapshot[];
  readonly hydrationError?: string;
}

export interface PersistedRuntimeJournalSnapshot {
  readonly journal: unknown;
  readonly readiness: {
    readonly ready: boolean;
    readonly hydrated: boolean;
    readonly persistenceHealthy: boolean;
    readonly pendingPersistenceWrites: number;
    readonly pendingBeforeHydration: number;
  };
}

export interface PersistedProvenanceRuntimeKeys {
  readonly lcseRuntime: string;
  readonly turnHistory: string;
  readonly domainEventJournal: string;
}

export interface PersistedProvenanceRuntimeSources {
  readonly keys: PersistedProvenanceRuntimeKeys;
  isLcseStoreHydrated(): boolean;
  getLcseStoreState(): PersistedRuntimeStoreState;
  isTurnHistoryStoreHydrated(): boolean;
  getTurnHistoryStoreState(): PersistedRuntimeStoreState;
  getJournalSnapshot(): PersistedRuntimeJournalSnapshot;
  readPersistedItems(keys: readonly string[]): Promise<Record<string, { status: 'FOUND' | 'MISSING' | 'TOMBSTONED'; value: string | null }>>;
}

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function canonicalJson(value: unknown): string {
  const encoded = JSON.stringify(value, (_key, current: unknown) => {
    if (current && typeof current === 'object' && !Array.isArray(current)) {
      const record = current as Record<string, unknown>;
      return Object.fromEntries(Object.keys(record).sort().map(key => [key, record[key]]));
    }
    return current;
  });
  return encoded ?? '__undefined__';
}

function sameCanonicalValue(left: unknown, right: unknown): boolean {
  try { return canonicalJson(left) === canonicalJson(right); } catch { return false; }
}

function parsePersistedJson(raw: string): unknown | null {
  try { return JSON.parse(raw); } catch { return null; }
}

function rejected(runId: string, blockers: readonly string[], operationType?: string): PersistedProvenanceReport {
  return {
    schemaVersion: 1, runId, status: 'REJECTED', trust: 'NONE', integrityAssurance: 'NONE',
    cryptographicAuthentication: 'NOT_PROVIDED', ...(operationType ? { operationType } : {}),
    matchedTransactionSnapshot: false, transactionSnapshotRetained: false,
    blockers: [...blockers], warnings: [], evidenceRefs: [],
  };
}

interface ReadyState {
  runs: readonly LcseOperationRun[];
  turnSnapshots: readonly GameTurnSnapshot[];
  journal: DomainEventJournalEnvelope;
}

async function readReadyState(runId: string, sources: PersistedProvenanceRuntimeSources): Promise<ReadyState | PersistedProvenanceReport> {
  let lcseHydrated = false;
  let turnHydrated = false;
  try {
    lcseHydrated = sources.isLcseStoreHydrated();
    turnHydrated = sources.isTurnHistoryStoreHydrated();
  } catch {
    return unresolvedPersistedProvenance(runId, ['PERSISTED_STORE_HYDRATION_STATE_READ_FAILED']);
  }
  if (!lcseHydrated) return unresolvedPersistedProvenance(runId, ['LCSE_RUNTIME_STORE_NOT_HYDRATED']);
  if (!turnHydrated) return unresolvedPersistedProvenance(runId, ['TURN_HISTORY_STORE_NOT_HYDRATED']);

  let lcseState: PersistedRuntimeStoreState;
  let turnState: PersistedRuntimeStoreState;
  let journalRead: PersistedRuntimeJournalSnapshot;
  try {
    lcseState = sources.getLcseStoreState();
    turnState = sources.getTurnHistoryStoreState();
    journalRead = sources.getJournalSnapshot();
  } catch {
    return unresolvedPersistedProvenance(runId, ['PERSISTED_RUNTIME_SNAPSHOT_READ_FAILED']);
  }
  if (lcseState.hydrationError) return unresolvedPersistedProvenance(runId, ['LCSE_RUNTIME_STORE_HYDRATION_ERROR']);
  if (!Array.isArray(lcseState.runs) || !Array.isArray(turnState.snapshots)) {
    return unresolvedPersistedProvenance(runId, ['PERSISTED_RUNTIME_STORE_SHAPE_INVALID']);
  }
  if (!journalRead.readiness.ready) {
    const blockers: string[] = [];
    if (!journalRead.readiness.hydrated) blockers.push('DOMAIN_EVENT_JOURNAL_NOT_HYDRATED');
    if (!journalRead.readiness.persistenceHealthy) blockers.push('DOMAIN_EVENT_JOURNAL_PERSISTENCE_ERROR');
    if (journalRead.readiness.pendingPersistenceWrites > 0) blockers.push('DOMAIN_EVENT_JOURNAL_WRITE_PENDING');
    if (journalRead.readiness.pendingBeforeHydration > 0) blockers.push('DOMAIN_EVENT_JOURNAL_PREHYDRATION_EVENTS_PENDING');
    return unresolvedPersistedProvenance(runId, blockers.length ? blockers : ['DOMAIN_EVENT_JOURNAL_NOT_READY']);
  }

  let persisted: Awaited<ReturnType<PersistedProvenanceRuntimeSources['readPersistedItems']>>;
  try {
    persisted = await sources.readPersistedItems([
      sources.keys.lcseRuntime, sources.keys.turnHistory, sources.keys.domainEventJournal,
    ]);
  } catch {
    return unresolvedPersistedProvenance(runId, ['AUTHORITATIVE_INDEXEDDB_READ_FAILED']);
  }
  const lcseRaw = persisted[sources.keys.lcseRuntime];
  const turnRaw = persisted[sources.keys.turnHistory];
  const journalRaw = persisted[sources.keys.domainEventJournal];
  for (const [name, item] of [['LCSE_RUNTIME', lcseRaw], ['TURN_HISTORY', turnRaw], ['DOMAIN_EVENT_JOURNAL', journalRaw]] as const) {
    if (!item || item.status !== 'FOUND' || item.value === null) return unresolvedPersistedProvenance(runId, [`PERSISTED_${name}_${item?.status || 'MISSING'}`]);
  }

  const lcseEnvelope = parsePersistedJson(lcseRaw!.value!);
  const turnEnvelope = parsePersistedJson(turnRaw!.value!);
  const persistedJournal = parsePersistedJson(journalRaw!.value!);
  if (!isRecord(lcseEnvelope) || lcseEnvelope.version !== LCSE_RUNTIME_PERSIST_VERSION || !isRecord(lcseEnvelope.state)
    || !Array.isArray(lcseEnvelope.state.runs)) return unresolvedPersistedProvenance(runId, ['PERSISTED_LCSE_RUNTIME_ENVELOPE_INVALID']);
  if (!isRecord(turnEnvelope) || turnEnvelope.version !== 1 || !isRecord(turnEnvelope.state)
    || !Array.isArray(turnEnvelope.state.snapshots) || !turnEnvelope.state.snapshots.every(validateTurnSnapshotShape)) {
    return unresolvedPersistedProvenance(runId, ['PERSISTED_TURN_HISTORY_ENVELOPE_INVALID']);
  }
  if (!validateDomainEventJournal(persistedJournal)) return unresolvedPersistedProvenance(runId, ['PERSISTED_DOMAIN_EVENT_JOURNAL_INVALID']);

  const normalizedRuntime = normalizeLcseRuntimeSnapshot({
    schemaVersion: GAME_LCSE_RUNTIME_SCHEMA_VERSION,
    runs: lcseEnvelope.state.runs,
  } as LcseRuntimeSnapshot);
  if (!normalizedRuntime) return unresolvedPersistedProvenance(runId, ['PERSISTED_LCSE_RUNTIME_SNAPSHOT_INVALID']);
  if (!sameCanonicalValue(normalizedRuntime.runs, lcseState.runs)) return unresolvedPersistedProvenance(runId, ['LCSE_RUNTIME_MEMORY_PERSISTENCE_DIVERGED']);
  if (!sameCanonicalValue(turnEnvelope.state.snapshots, turnState.snapshots)) return unresolvedPersistedProvenance(runId, ['TURN_HISTORY_MEMORY_PERSISTENCE_DIVERGED']);
  if (!sameCanonicalValue(persistedJournal, journalRead.journal)) return unresolvedPersistedProvenance(runId, ['DOMAIN_EVENT_JOURNAL_MEMORY_PERSISTENCE_DIVERGED']);

  // Re-read all memory sources after the asynchronous IndexedDB read to reject mixed epochs.
  try {
    const lcseAfter = sources.getLcseStoreState();
    const turnAfter = sources.getTurnHistoryStoreState();
    const journalAfter = sources.getJournalSnapshot();
    if (lcseAfter.hydrationError || !sources.isLcseStoreHydrated() || !sources.isTurnHistoryStoreHydrated()
      || !sameCanonicalValue(lcseAfter.runs, lcseState.runs)
      || !sameCanonicalValue(turnAfter.snapshots, turnState.snapshots)
      || !journalAfter.readiness.ready || !sameCanonicalValue(journalAfter.journal, journalRead.journal)) {
      return unresolvedPersistedProvenance(runId, ['RUNTIME_STATE_CHANGED_DURING_PROVENANCE_READ']);
    }
  } catch {
    return unresolvedPersistedProvenance(runId, ['RUNTIME_STATE_RECHECK_FAILED']);
  }
  return { runs: normalizedRuntime.runs, turnSnapshots: turnEnvelope.state.snapshots, journal: persistedJournal };
}

/**
 * Shared runtime resolver. All persistence access is injected through read-only
 * ports; this function itself cannot hydrate, write, execute or issue permissions.
 */
export async function resolvePersistedProvenanceFromRuntimeSources(
  runId: string,
  sources: PersistedProvenanceRuntimeSources,
  requestedPolicyVersion?: string,
): Promise<PersistedProvenanceReport> {
  if (!isNonEmptyRunId(runId)) return rejected(String(runId || 'unknown'), ['PROVENANCE_RUN_ID_INVALID']);
  const ready = await readReadyState(runId, sources);
  if ('status' in ready) return ready;
  const matches = ready.runs.filter(row => row.runId === runId);
  if (!matches.length) return unresolvedPersistedProvenance(runId, ['LCSE_RUN_NOT_FOUND']);
  if (matches.length > 1) return {
    schemaVersion: 1, runId, status: 'CONFLICT', trust: 'NONE', integrityAssurance: 'NONE', cryptographicAuthentication: 'NOT_PROVIDED',
    matchedTransactionSnapshot: false, transactionSnapshotRetained: false, blockers: ['LCSE_RUN_ID_NOT_UNIQUE'], warnings: [], evidenceRefs: [],
  };
  const run = matches[0];
  const policy = resolveTrustedPersistedProvenancePolicy(run, requestedPolicyVersion);
  if (policy.status !== 'FOUND') return rejected(runId, policy.blockers, run.operationType);
  return resolvePersistedLcseRunProvenance({
    runId, runs: ready.runs, journal: ready.journal, turnSnapshots: ready.turnSnapshots, binding: policy.binding,
  });
}

function isNonEmptyRunId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}
