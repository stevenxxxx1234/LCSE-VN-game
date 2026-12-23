import { inspectIdentityDrift, type DriftCharacter, type DriftCountry, type DriftRelationshipEdge, type IdentityDriftAuditInput, type IdentityDriftAuditResult } from './identityDriftAudit';

export type IdentitySnapshotDomainStatus = 'SUCCESS' | 'FAILED' | 'BLOCKED';
export interface IdentityDriftSnapshotMetadata {
  collectedAt: string;
  worldVersion: number | null;
  worldVersionAfter: number | null;
  worldVersionError?: string;
  worldVersionAfterError?: string;
  consistency: 'CONSISTENT' | 'INCOMPLETE';
  transactionState: 'IDLE' | 'BUSY' | 'CHANGED_DURING_CAPTURE';
  domains: {
    characters: { status: IdentitySnapshotDomainStatus; error?: string };
    world: { status: IdentitySnapshotDomainStatus; error?: string };
    relationships: { status: IdentitySnapshotDomainStatus; error?: string };
  };
}
export interface IdentityDriftSnapshot {
  metadata: IdentityDriftSnapshotMetadata;
  audit: IdentityDriftAuditResult;
  /** Detached, read-only domain projection for downstream evidence comparison; excluded from the export report. */
  input: IdentityDriftAuditInput;
  report: string;
}
export interface IdentityDriftSnapshotReaders {
  isTransactionBusy: () => boolean;
  getWorldVersion: () => number;
  readCharacters: () => readonly DriftCharacter[];
  readCountries: () => readonly DriftCountry[];
  readRelationshipEdges: () => Readonly<Record<string, DriftRelationshipEdge>>;
  now?: () => Date;
}

function cloneDomain<T>(read: () => T, label: string): T {
  const value = read();
  const encoded = JSON.stringify(value);
  if (encoded === undefined) throw new Error(`${label} 快照不可序列化`);
  return JSON.parse(encoded) as T;
}
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Collects a same-turn, detached, read-only view. It never repairs or writes a Store.
 * The caller supplies transaction/version probes so this module remains framework-free.
 */
export function collectIdentityDriftSnapshot(readers: IdentityDriftSnapshotReaders): IdentityDriftSnapshot {
  const metadata: IdentityDriftSnapshotMetadata = {
    collectedAt: (readers.now || (() => new Date()))().toISOString(),
    worldVersion: null,
    worldVersionAfter: null,
    consistency: 'CONSISTENT',
    transactionState: 'IDLE',
    domains: {
      characters: { status: 'BLOCKED' },
      world: { status: 'BLOCKED' },
      relationships: { status: 'BLOCKED' },
    },
  };
  let characters: readonly DriftCharacter[] | undefined;
  let countries: readonly DriftCountry[] | undefined;
  let relationshipEdges: DriftRelationshipEdge[] | undefined;

  try { metadata.worldVersion = readers.getWorldVersion(); }
  catch (error) {
    metadata.worldVersionError = errorMessage(error);
    metadata.consistency = 'INCOMPLETE';
    metadata.domains.characters = { status: 'FAILED', error: `读取版本失败：${errorMessage(error)}` };
    metadata.domains.world = { status: 'FAILED', error: `读取版本失败：${errorMessage(error)}` };
    metadata.domains.relationships = { status: 'FAILED', error: `读取版本失败：${errorMessage(error)}` };
  }

  let busy = true;
  try { busy = readers.isTransactionBusy(); }
  catch (error) {
    metadata.transactionState = 'BUSY';
    metadata.consistency = 'INCOMPLETE';
    const message = `事务状态读取失败：${errorMessage(error)}`;
    metadata.domains.characters = { status: 'FAILED', error: message };
    metadata.domains.world = { status: 'FAILED', error: message };
    metadata.domains.relationships = { status: 'FAILED', error: message };
  }
  if (busy) {
    metadata.transactionState = 'BUSY';
    metadata.consistency = 'INCOMPLETE';
  } else {
    try { characters = cloneDomain(readers.readCharacters, 'Character'); metadata.domains.characters = { status: 'SUCCESS' }; }
    catch (error) { metadata.domains.characters = { status: 'FAILED', error: errorMessage(error) }; metadata.consistency = 'INCOMPLETE'; }
    try { countries = cloneDomain(readers.readCountries, 'World/Faction'); metadata.domains.world = { status: 'SUCCESS' }; }
    catch (error) { metadata.domains.world = { status: 'FAILED', error: errorMessage(error) }; metadata.consistency = 'INCOMPLETE'; }
    try {
      const edges = cloneDomain(readers.readRelationshipEdges, 'Relationship Edge');
      relationshipEdges = Object.entries(edges).map(([storeKey, edge]) => ({ ...edge, storeKey }));
      metadata.domains.relationships = { status: 'SUCCESS' };
    } catch (error) { metadata.domains.relationships = { status: 'FAILED', error: errorMessage(error) }; metadata.consistency = 'INCOMPLETE'; }
  }

  try { metadata.worldVersionAfter = readers.getWorldVersion(); }
  catch (error) { metadata.consistency = 'INCOMPLETE'; metadata.worldVersionAfter = null; metadata.worldVersionAfterError = errorMessage(error); }
  let busyAfter = false;
  try { busyAfter = readers.isTransactionBusy(); }
  catch { busyAfter = true; }
  if (busyAfter && metadata.transactionState !== 'BUSY') {
    metadata.transactionState = 'CHANGED_DURING_CAPTURE';
    metadata.consistency = 'INCOMPLETE';
  }
  if (metadata.worldVersion === null || metadata.worldVersionAfter === null || metadata.worldVersion !== metadata.worldVersionAfter) {
    metadata.consistency = 'INCOMPLETE';
  }

  const input: IdentityDriftAuditInput = { characters, countries, relationshipEdges };
  const audit = inspectIdentityDrift(input);
  if (metadata.consistency === 'INCOMPLETE' && audit.status === 'VALID') {
    audit.status = 'INCOMPLETE';
  }
  const report = JSON.stringify({ metadata, audit }, null, 2);
  return { metadata, audit, input, report };
}
