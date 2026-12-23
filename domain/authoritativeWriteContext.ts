/** Process-local marker for the durable parent turn snapshot.
 * Store projections may only mutate canonical game state while this marker is active.
 * Kept in the domain layer to avoid circular imports between Zustand stores and services.
 */
let activeSnapshotId: string | null = null;

export function setAuthoritativeWriteContext(snapshotId: string | null): void {
  activeSnapshotId = snapshotId;
}

export function getAuthoritativeWriteContext(): string | null {
  return activeSnapshotId;
}

export function hasAuthoritativeWriteContext(): boolean {
  return activeSnapshotId !== null;
}

export function assertAuthoritativeWriteContext(operation: string): void {
  if (!activeSnapshotId) {
    throw new Error(`${operation} 必须在已持久化的父事务快照内执行；已拒绝直接修改权威状态。`);
  }
}
