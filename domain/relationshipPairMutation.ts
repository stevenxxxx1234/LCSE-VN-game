/**
 * Ordered write boundary for the existing dual Character projections and
 * RelationEdge projection. The caller owns the surrounding authoritative
 * transaction; this helper deliberately never starts or commits one.
 */
export type RelationshipPairProjectionPhase =
  | 'character-a'
  | 'character-b'
  | 'relation-edge'
  | 'readback';

export class RelationshipPairProjectionWriteError extends Error {
  readonly phase: RelationshipPairProjectionPhase;
  readonly originalError: unknown;

  constructor(phase: RelationshipPairProjectionPhase, originalError: unknown) {
    const detail = originalError instanceof Error ? originalError.message : String(originalError);
    super(`Relationship pair projection failed during ${phase}: ${detail}`);
    this.name = 'RelationshipPairProjectionWriteError';
    this.phase = phase;
    this.originalError = originalError;
  }
}

export interface RelationshipPairProjectionWriteSteps {
  writeCharacterA: () => void;
  writeCharacterB: () => void;
  writeRelationEdge: () => void;
  readbackAndAssert: () => void;
}

/**
 * Executes the production pair-write order and tags failures that may have
 * occurred after a partial projection. A parent transaction must not swallow
 * such an error and commit the remaining parent work.
 */
export function executeRelationshipPairProjectionWrites(
  steps: RelationshipPairProjectionWriteSteps,
): void {
  const ordered: readonly [RelationshipPairProjectionPhase, () => void][] = [
    ['character-a', steps.writeCharacterA],
    ['character-b', steps.writeCharacterB],
    ['relation-edge', steps.writeRelationEdge],
    ['readback', steps.readbackAndAssert],
  ];
  for (const [phase, execute] of ordered) {
    try {
      execute();
    } catch (error) {
      throw new RelationshipPairProjectionWriteError(phase, error);
    }
  }
}

/**
 * Pair-level failures before any projection write may be isolated by a caller.
 * Once the write sequence starts, a nested parent has no child savepoint; it
 * must abort so the parent's existing rollback restores all projections.
 */
export function mustAbortParentForRelationshipPairFailure(
  error: unknown,
  hasActiveParentTransaction: boolean,
): boolean {
  return hasActiveParentTransaction && error instanceof RelationshipPairProjectionWriteError;
}
