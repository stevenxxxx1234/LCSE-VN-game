/**
 * Injectable transaction boundary for replacing the complete authoritative save image.
 * The adapter owns the actual storage transaction; this coordinator only stages
 * the requested key set and awaits its commit. It never performs per-key fallback writes.
 */
export interface AtomicSaveReplacementTransaction {
  put(key: string, value: string): void;
  delete(key: string): void;
  commit(): Promise<void>;
  abort(): Promise<void>;
}

export interface AtomicSaveReplacementAdapter {
  begin(): AtomicSaveReplacementTransaction;
}

export async function executeAtomicSaveReplacement(
  entries: Record<string, string | null>,
  adapter: AtomicSaveReplacementAdapter,
): Promise<void> {
  const transaction = adapter.begin();
  try {
    for (const [key, value] of Object.entries(entries)) {
      if (value === null) transaction.delete(key);
      else transaction.put(key, value);
    }
    await transaction.commit();
  } catch (error) {
    try {
      await transaction.abort();
    } catch {
      // Preserve the original staging/commit failure. The storage adapter is
      // responsible for making an aborted transaction non-committing.
    }
    throw error;
  }
}
