/** Version-isolated IndexedDB identity for the current VN Simulator persistence contract. */
export const VN_SIMULATOR_PERSIST_DB_NAME = 'vn_simulator_persist_v10';
export const VN_SIMULATOR_PERSIST_OBJECT_STORE = 'kv';
export const VN_SIMULATOR_PERSIST_DB_VERSION = 1;
export const VN_SIMULATOR_TOMBSTONE_PREFIX = '__vn_deleted__:';
export const VN_SIMULATOR_LEGACY_PERSIST_DB_NAMES = ['vn_simulator_persist_v9'] as const;
const DB_MIGRATION_MARKER_KEY = '__vn_db_meta__:copied_from_v9_v1';
const MAX_LEGACY_DB_KEYS = 100_000;
const MAX_LEGACY_DB_BYTES = 512 * 1024 * 1024;

export const persistentTombstoneKey = (key: string): string => `${VN_SIMULATOR_TOMBSTONE_PREFIX}${key}`;

let legacyMigrationPromise: Promise<void> | null = null;

function openDatabaseIfPresent(name: string): Promise<IDBDatabase | null> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onupgradeneeded = () => {
      // Opening a missing legacy database must not create a phantom database.
      try { request.transaction?.abort(); } catch { /* transaction already inactive */ }
    };
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(VN_SIMULATOR_PERSIST_OBJECT_STORE)) {
        db.close();
        resolve(null);
        return;
      }
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => {
      if (request.error?.name === 'AbortError' || request.error?.name === 'NotFoundError') resolve(null);
      else reject(request.error || new Error(`无法只读打开旧版数据库 ${name}`));
    };
  });
}

async function readLegacyDatabaseSnapshot(name: string): Promise<{ keys: IDBValidKey[]; values: unknown[] } | null> {
  const legacyDb = await openDatabaseIfPresent(name);
  if (!legacyDb) return null;
  try {
    return await new Promise((resolve, reject) => {
      const tx = legacyDb.transaction(VN_SIMULATOR_PERSIST_OBJECT_STORE, 'readonly');
      const store = tx.objectStore(VN_SIMULATOR_PERSIST_OBJECT_STORE);
      const keysRequest = store.getAllKeys();
      const valuesRequest = store.getAll();
      let keys: IDBValidKey[] | null = null;
      let values: unknown[] | null = null;
      keysRequest.onsuccess = () => { keys = keysRequest.result || []; };
      valuesRequest.onsuccess = () => { values = valuesRequest.result || []; };
      keysRequest.onerror = () => reject(keysRequest.error || new Error('旧版存档键读取失败。'));
      valuesRequest.onerror = () => reject(valuesRequest.error || new Error('旧版存档值读取失败。'));
      tx.oncomplete = () => {
        if (!keys || !values || keys.length !== values.length) {
          reject(new Error('旧版存档数据库返回的键和值数量不一致；原库保持不变。'));
          return;
        }
        if (keys.length > MAX_LEGACY_DB_KEYS) {
          reject(new Error(`旧版存档包含 ${keys.length} 个键，超过自动迁移上限；原库保持不变。`));
          return;
        }
        let byteCount = 0;
        for (let index = 0; index < keys.length; index += 1) {
          const key = keys[index];
          if (typeof key !== 'string') {
            reject(new Error('旧版存档包含非字符串持久化键；原库保持不变。'));
            return;
          }
          const value = values[index];
          if (typeof value === 'string') byteCount += new TextEncoder().encode(key).byteLength + new TextEncoder().encode(value).byteLength;
          else byteCount += new TextEncoder().encode(key).byteLength + 64;
          if (byteCount > MAX_LEGACY_DB_BYTES) {
            reject(new Error('旧版存档超过 512MB 自动迁移保护上限；原库保持不变。'));
            return;
          }
        }
        resolve({ keys, values });
      };
      tx.onerror = () => reject(tx.error || new Error('旧版存档快照读取事务失败。'));
      tx.onabort = () => reject(tx.error || new Error('旧版存档快照读取事务中止。'));
    });
  } finally {
    legacyDb.close();
  }
}

async function hasLegacyMigrationCompleted(targetDb: IDBDatabase): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const tx = targetDb.transaction(VN_SIMULATOR_PERSIST_OBJECT_STORE, 'readonly');
    const request = tx.objectStore(VN_SIMULATOR_PERSIST_OBJECT_STORE).get(DB_MIGRATION_MARKER_KEY);
    let complete = false;
    request.onsuccess = () => { complete = request.result?.status === 'complete'; };
    request.onerror = () => reject(request.error || new Error('持久化版本迁移标记读取失败。'));
    tx.oncomplete = () => resolve(complete);
    tx.onerror = () => reject(tx.error || new Error('持久化版本迁移标记事务失败。'));
    tx.onabort = () => reject(tx.error || new Error('持久化版本迁移标记事务中止。'));
  });
}

async function migrateLegacyDatabaseOnce(targetDb: IDBDatabase): Promise<void> {
  if (!legacyMigrationPromise) {
    legacyMigrationPromise = (async () => {
      // The common case after first launch must be O(1): never enumerate the
      // entire v9 source on every tab reload once the target marker is present.
      if (await hasLegacyMigrationCompleted(targetDb)) return;
      // Read legacy bytes without modifying, deleting, or upgrading the old DB.
      const snapshots: Array<{ name: string; keys: IDBValidKey[]; values: unknown[] }> = [];
      for (const name of VN_SIMULATOR_LEGACY_PERSIST_DB_NAMES) {
        const snapshot = await readLegacyDatabaseSnapshot(name);
        if (snapshot) snapshots.push({ name, ...snapshot });
      }

      await new Promise<void>((resolve, reject) => {
        const tx = targetDb.transaction(VN_SIMULATOR_PERSIST_OBJECT_STORE, 'readwrite');
        const store = tx.objectStore(VN_SIMULATOR_PERSIST_OBJECT_STORE);
        const markerRequest = store.get(DB_MIGRATION_MARKER_KEY);
        markerRequest.onsuccess = () => {
          if (markerRequest.result?.status === 'complete') return;
          const source = snapshots.find(item => item.name === 'vn_simulator_persist_v9');
          if (source) {
            // The v10 database is new and this transaction is atomic. A crash
            // cannot leave a partial migration marker or a half-copied save.
            for (let index = 0; index < source.keys.length; index += 1) {
              store.put(source.values[index], source.keys[index]);
            }
          }
          store.put({
            status: 'complete',
            sourceDatabase: source?.name || null,
            copiedKeyCount: source?.keys.length || 0,
            completedAt: new Date().toISOString(),
          }, DB_MIGRATION_MARKER_KEY);
        };
        markerRequest.onerror = () => reject(markerRequest.error || new Error('持久化版本迁移标记读取失败。'));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('持久化版本迁移事务失败；旧版数据库保持原样。'));
        tx.onabort = () => reject(tx.error || new Error('持久化版本迁移事务中止；旧版数据库保持原样。'));
      });
    })().catch(error => {
      legacyMigrationPromise = null;
      throw error;
    });
  }
  await legacyMigrationPromise;
}

/** Opens the current v10 database and performs a one-time, non-destructive v9 copy before exposing it. */
export function openPersistentDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(VN_SIMULATOR_PERSIST_DB_NAME, VN_SIMULATOR_PERSIST_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(VN_SIMULATOR_PERSIST_OBJECT_STORE)) {
        db.createObjectStore(VN_SIMULATOR_PERSIST_OBJECT_STORE);
      }
    };
    request.onsuccess = async () => {
      const db = request.result;
      try {
        await migrateLegacyDatabaseOnce(db);
        db.onversionchange = () => db.close();
        resolve(db);
      } catch (error) {
        db.close();
        reject(error);
      }
    };
    request.onerror = () => reject(request.error || new Error('无法打开 VN Simulator 持久化数据库。'));
  });
}

/** Opens the current database only if it already exists; it never creates/upgrades a DB. */
export function openExistingPersistentDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(VN_SIMULATOR_PERSIST_DB_NAME);
    request.onupgradeneeded = () => {
      request.transaction?.abort();
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error || new Error('现有 IndexedDB 不存在或无法只读打开'));
  });
}
