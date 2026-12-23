import type { IdentityDriftAuditInput } from '../domain/identityDriftAudit';
import { projectRollbackSnapshotIdentityInput } from '../domain/identityRollbackProjection';
import {
  compareIdentityDriftEvidence,
  createIncompleteIdentityDriftComparison,
  type IdentityDriftEvidenceSnapshot,
  type RollbackCompletionEvidence,
} from '../domain/identityDriftComparison';
import { auditLiveIdentityDrift } from './identityDriftSnapshotService';
import { useTurnHistoryStore } from '../stores/useTurnHistoryStore';
import { isTurnTransactionActive } from './turnTransaction';
import { selectLatestCommittedSnapshot, validateTurnSnapshotShape, type GameTurnSnapshot } from './turnSnapshotContract';

function cloneSnapshot(snapshot: GameTurnSnapshot): GameTurnSnapshot {
  const encoded = JSON.stringify(snapshot);
  if (encoded === undefined) throw new Error('回滚快照不可序列化');
  return JSON.parse(encoded) as GameTurnSnapshot;
}

/**
 * Prefer the exact pending/restoring recovery point selected by startup recovery;
 * otherwise use the latest user-visible committed Undo point. Never returns an
 * internal checkpoint or reads while a transaction is active.
 */
export function captureLatestIdentityRollbackTarget(): GameTurnSnapshot | null {
  if (isTurnTransactionActive()) return null;
  const history = useTurnHistoryStore.getState().snapshots;
  const interrupted = [...history].reverse().find(item => item.status === 'pending' || item.status === 'restoring');
  const snapshot = interrupted || selectLatestCommittedSnapshot(history);
  if (!snapshot || snapshot.internalCheckpoint || !validateTurnSnapshotShape(snapshot)) return null;
  return cloneSnapshot(snapshot);
}

/**
 * Call only after the caller has awaited the matching rollback operation and created
 * an AWAITED_ROLLBACK_CALL completion receipt. A successful
 * completion receipt is supplied by that caller; this function itself is read-only.
 */
export function compareLiveIdentityAfterRollback(
  target: GameTurnSnapshot,
  completion: RollbackCompletionEvidence | null | undefined,
) {
  let rollbackInput: IdentityDriftAuditInput;
  try {
    if (!validateTurnSnapshotShape(target) || target.internalCheckpoint) throw new Error('回滚目标快照无效或属于内部检查点');
    rollbackInput = projectRollbackSnapshotIdentityInput(target);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return createIncompleteIdentityDriftComparison(target?.id || null, [`回滚目标快照无法安全投影：${message}`]);
  }
  if (!completion || completion.source !== 'AWAITED_ROLLBACK_CALL'
      || completion.outcome !== 'ROLLED_BACK' || completion.transactionId !== target.id) {
    return createIncompleteIdentityDriftComparison(target.id, ['缺少匹配的成功回滚完成凭证；不读取 live Store，也不比较。']);
  }

  let live;
  try { live = auditLiveIdentityDrift(); }
  catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return createIncompleteIdentityDriftComparison(target.id, [`Live Store 快照读取/审计失败：${message}`]);
  }
  const rollbackEvidence: IdentityDriftEvidenceSnapshot = {
    source: 'TURN_ROLLBACK_SNAPSHOT',
    phase: 'ROLLBACK_TARGET',
    transactionId: target.id,
    capturedAt: (() => { try { return Number.isFinite(target.createdAt) ? new Date(target.createdAt).toISOString() : ''; } catch { return ''; } })(),
    worldVersion: Number.isSafeInteger(target.game.worldVersion) ? target.game.worldVersion! : null,
    consistency: 'CONSISTENT',
    transactionState: 'CAPTURED_PRE_WRITE',
    input: rollbackInput,
  };
  const liveEvidence: IdentityDriftEvidenceSnapshot = {
    source: 'LIVE_STORE',
    phase: 'POST_ROLLBACK_STABLE',
    transactionId: completion.transactionId,
    capturedAt: live.metadata.collectedAt,
    worldVersion: live.metadata.worldVersionAfter,
    consistency: live.metadata.consistency,
    transactionState: live.metadata.transactionState,
    input: live.input,
  };
  return compareIdentityDriftEvidence(rollbackEvidence, liveEvidence, completion);
}
