/**
 * Process-local exclusive gate for user-initiated save operations.
 * It prevents overlapping import/export/restore workflows from racing over
 * the same IndexedDB save image. It is not a cross-tab lock or a DB mutex.
 */
export interface SaveOperationGate {
  runExclusive<T>(operation: string, task: () => Promise<T>): Promise<T>;
  isBusy(): boolean;
  currentOperation(): string | null;
}

export function createSaveOperationGate(): SaveOperationGate {
  let activeOperation: string | null = null;

  return {
    async runExclusive<T>(operation: string, task: () => Promise<T>): Promise<T> {
      if (activeOperation !== null) {
        throw new Error(`存档操作“${activeOperation}”尚未完成，不能并发执行“${operation}”`);
      }
      activeOperation = operation;
      try {
        return await task();
      } finally {
        activeOperation = null;
      }
    },
    isBusy: () => activeOperation !== null,
    currentOperation: () => activeOperation,
  };
}
