import type { AtomicSaveReplacementAdapter } from './atomicSaveReplacement';

/**
 * Production IndexedDB adapter for atomic save-image replacement.
 * One adapter operation owns exactly one readwrite transaction. The returned
 * commit promise settles only at oncomplete/onabort; abort waits for that same
 * terminal event before releasing the caller.
 */
export function createIndexedDbSaveReplacementAdapter(
  db: IDBDatabase,
  storeName: string,
  tombstoneKey: (key: string) => string,
): AtomicSaveReplacementAdapter {
  return {
    begin() {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      let settled = false;
      const completion = new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => { settled = true; resolve(); };
        // Request errors bubble here before the transaction's terminal abort.
        // Do not settle/release the operation gate until onabort fires.
        tx.onerror = () => { /* terminal outcome is reported by onabort */ };
        tx.onabort = () => { settled = true; reject(tx.error || new Error('存档事务已中止')); };
      });
      return {
        put(key: string, value: string) {
          store.put(value, key);
          store.delete(tombstoneKey(key));
        },
        delete(key: string) {
          store.delete(key);
          store.put(true, tombstoneKey(key));
        },
        commit: () => completion,
        async abort() {
          if (settled) return;
          try { tx.abort(); } catch { /* transaction may already be inactive */ }
          await completion.then(() => undefined, () => undefined);
        },
      };
    },
  };
}
