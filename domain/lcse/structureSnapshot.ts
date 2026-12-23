import { validateCanonicalStructureSnapshot, type CanonicalStructureEntry, type CanonicalStructureSnapshot } from '../lcseRuntime';
import { validateSnapshotAgainstStructuralScope, type StructuralComputationScope } from './structuralComputation';

export interface CanonicalStructureSnapshotInput {
  snapshotId: string;
  capturedAt: number;
  worldTime: number;
  worldVersion: number;
  canonicalizerId: string;
  canonicalizerVersion: string;
  structures: readonly CanonicalStructureEntry[];
  completeness: CanonicalStructureSnapshot['completeness'];
  missingStructureRefs?: readonly string[];
  limitations?: readonly string[];
  /** Optional explicit scope guard for open-domain/local structural calculations. */
  computationScope?: StructuralComputationScope;
}

/**
 * Shared canonical snapshot constructor. Domain adapters supply only explicitly
 * whitelisted records from authoritative stores; this function never scans the
 * full open world and never invents per-entity versions.
 */
export function buildCanonicalStructureSnapshot(input: CanonicalStructureSnapshotInput): CanonicalStructureSnapshot {
  const snapshot: CanonicalStructureSnapshot = {
    schemaVersion: 1,
    snapshotId: input.snapshotId,
    canonicalizerId: input.canonicalizerId,
    canonicalizerVersion: input.canonicalizerVersion,
    capturedAt: input.capturedAt,
    worldTime: input.worldTime,
    worldVersion: input.worldVersion,
    structures: input.structures.map(row => ({
      ...row,
      payload: structuredClone(row.payload),
    })),
    completeness: input.completeness,
    missingStructureRefs: [...(input.missingStructureRefs || [])],
    limitations: [...(input.limitations || [])],
  };
  const report = validateCanonicalStructureSnapshot(snapshot);
  if (!report.valid) throw new Error(`LCSE_CANONICAL_SNAPSHOT_INVALID:${report.issues.join(',')}`);
  if (input.computationScope) {
    const scopeIssues = validateSnapshotAgainstStructuralScope(snapshot, input.computationScope);
    if (scopeIssues.length) throw new Error(`LCSE_SNAPSHOT_SCOPE_INVALID:${scopeIssues.join(',')}`);
  }
  return snapshot;
}
