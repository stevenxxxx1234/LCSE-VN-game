import { openExistingPersistentDatabase, VN_SIMULATOR_PERSIST_OBJECT_STORE, persistentTombstoneKey } from './indexedDbCore';

export interface IndexedDbAuthoritativeItem {
  status: 'FOUND' | 'MISSING' | 'TOMBSTONED';
  value: string | null;
}

/**
 * Read multiple IndexedDB values in one readonly transaction. This intentionally
 * does not fall back to the best-effort localStorage mirror and never mutates data.
 */
export async function readIndexedDbAuthoritativeItems(keys: readonly string[]): Promise<Record<string, IndexedDbAuthoritativeItem>> {
  if (!Array.isArray(keys) || keys.length === 0 || keys.some(key => typeof key !== 'string' || !key.trim())
    || new Set(keys).size !== keys.length) throw new Error('IndexedDB 只读批量读取键无效');
  const db = await openExistingPersistentDatabase();
  try {
    return await new Promise<Record<string, IndexedDbAuthoritativeItem>>((resolve, reject) => {
      const transaction = db.transaction(VN_SIMULATOR_PERSIST_OBJECT_STORE, 'readonly');
      const store = transaction.objectStore(VN_SIMULATOR_PERSIST_OBJECT_STORE);
      const values = new Map<string, string | null>();
      const tombstones = new Map<string, boolean>();
      let settled = false;
      const fail = (error: unknown) => {
        if (settled) return;
        settled = true;
        reject(error);
      };
      for (const key of keys) {
        const valueRequest = store.get(key);
        const tombstoneRequest = store.get(persistentTombstoneKey(key));
        valueRequest.onsuccess = () => { values.set(key, (valueRequest.result as string) ?? null); };
        valueRequest.onerror = () => fail(valueRequest.error || new Error(`IndexedDB 只读读取失败：${key}`));
        tombstoneRequest.onsuccess = () => { tombstones.set(key, tombstoneRequest.result === true); };
        tombstoneRequest.onerror = () => fail(tombstoneRequest.error || new Error(`IndexedDB 删除标记读取失败：${key}`));
      }
      transaction.oncomplete = () => {
        if (settled) return;
        settled = true;
        const result: Record<string, IndexedDbAuthoritativeItem> = {};
        for (const key of keys) {
          const value = values.get(key) ?? null;
          const tombstoned = tombstones.get(key) === true;
          result[key] = tombstoned ? { status: 'TOMBSTONED', value: null }
            : value === null ? { status: 'MISSING', value: null } : { status: 'FOUND', value };
        }
        resolve(result);
      };
      transaction.onerror = () => fail(transaction.error || new Error('IndexedDB 只读事务失败'));
      transaction.onabort = () => fail(transaction.error || new Error('IndexedDB 只读事务中止'));
    });
  } finally {
    db.close();
  }
}
