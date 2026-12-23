/** Persistence failures must survive beyond a rejected promise's settlement.
 * The storage adapter records failures while the caller drains all pending work. */
export function throwIfPendingWriteFailures(failures: readonly unknown[]): void {
  if (failures.length === 0) return;
  const details = failures.map((reason, index) => `#${index + 1}: ${reason instanceof Error ? reason.message : String(reason)}`).join('; ');
  throw new AggregateError([...failures], `持久化提交屏障检测到 ${failures.length} 项写入失败：${details}`);
}

/** Small deterministic contract helper for direct batch tests. */
export async function assertPendingWritesSucceeded(writes: readonly Promise<void>[]): Promise<void> {
  const results = await Promise.allSettled(writes);
  throwIfPendingWriteFailures(results.flatMap(result => result.status === 'rejected' ? [result.reason] : []));
}
