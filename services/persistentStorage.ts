import { throwIfPendingWriteFailures } from '../domain/persistenceBarrier';
import { resolveStoredValue, resolveIdbOnlyStoredValue, serializeLegacyStoryArchiveStoredObject } from '../domain/storageReadPolicy';
import {
    ALLOWED_SAVE_KEYS,
    CURRENT_GAME_SAVE_KEYS,
    LEGACY_GAME_SAVE_KEYS,
    CURRENT_GAME_SCHEMA_VERSION,
    MAX_SAVE_BUNDLE_BYTES,
    calculateSaveBundleChecksum,
    createSaveBundle,
    createSaveReplacementData,
    validateSaveBundle,
} from '../domain/saveBundleContract';
import { createSaveManifest, validateSaveManifest } from '../domain/saveManifest';
import { executeAtomicSaveReplacement } from '../domain/atomicSaveReplacement';
import { createIndexedDbSaveReplacementAdapter } from '../domain/indexedDbSaveReplacementAdapter';
import { openPersistentDatabase as openDb, VN_SIMULATOR_PERSIST_DB_NAME, VN_SIMULATOR_PERSIST_OBJECT_STORE as STORE, VN_SIMULATOR_TOMBSTONE_PREFIX, persistentTombstoneKey as tombstoneKey } from './indexedDbCore';

/**
 * 游戏存档持久化：优先 IndexedDB（容量远大于 localStorage），
 * 并支持导出/导入本地文件，避免浏览器配额导致中途丢档。
 */

const pendingStorageWrites = new Set<Promise<void>>();
const pendingStorageWriteFailures: unknown[] = [];

const IDB_ONLY_KEY_PREFIXES = [
    'visualNovelStoryArchiveV2:',
    'visualNovelDomainEventJournal_corrupt_',
] as const;
const IDB_ONLY_EXACT_KEYS = new Set<string>([
    ...(ALLOWED_SAVE_KEYS as readonly string[]),
    'visualNovelStoryArchive_v1',
    'visualNovelDomainEventJournal_v1',
]);
function isIdbOnlyKey(key: string): boolean {
    return IDB_ONLY_EXACT_KEYS.has(key) || IDB_ONLY_KEY_PREFIXES.some(prefix => key.startsWith(prefix));
}

export async function flushPendingStorageWrites(): Promise<void> {
    // A settled/rejected write may already have left the pending Set before this
    // barrier runs. The adapter therefore records every failure independently.
    // Drain all in-flight writes first, then fail the barrier exactly once with
    // the collected errors so rollback can attempt a clean persistence pass.
    while (pendingStorageWrites.size > 0) {
        await Promise.allSettled([...pendingStorageWrites]);
    }
    const failures = pendingStorageWriteFailures.splice(0, pendingStorageWriteFailures.length);
    throwIfPendingWriteFailures(failures);
}

async function idbGet(key: string): Promise<{ value: unknown; tombstoned: boolean }> {
    // A failed read is never equivalent to a missing key. A tombstone is also
    // authoritative: it prevents a stale localStorage migration mirror from
    // resurrecting a key that was intentionally deleted from IndexedDB.
    const db = await openDb();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, 'readonly');
            const store = tx.objectStore(STORE);
            let value: unknown = null;
            let deleted = false;
            const valueRequest = store.get(key);
            const tombstoneRequest = store.get(tombstoneKey(key));
            valueRequest.onsuccess = () => { value = valueRequest.result ?? null; };
            valueRequest.onerror = () => reject(valueRequest.error || new Error(`IndexedDB 读取失败：${key}`));
            tombstoneRequest.onsuccess = () => { deleted = tombstoneRequest.result === true; };
            tombstoneRequest.onerror = () => reject(tombstoneRequest.error || new Error(`IndexedDB 删除标记读取失败：${key}`));
            tx.oncomplete = () => resolve({ value, tombstoned: deleted });
            tx.onerror = () => reject(tx.error || new Error(`IndexedDB 读取事务失败：${key}`));
            tx.onabort = () => reject(tx.error || new Error(`IndexedDB 读取事务中止：${key}`));
        });
    } finally {
        db.close();
    }
}

async function idbSet(key: string, value: string): Promise<void> {
    let db: IDBDatabase | undefined;
    try {
        db = await openDb();
        await new Promise<void>((resolve, reject) => {
            const tx = db!.transaction(STORE, 'readwrite');
            const store = tx.objectStore(STORE);
            store.put(value, key);
            store.delete(tombstoneKey(key));
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error || new Error(`IndexedDB 写入失败：${key}`));
            tx.onabort = () => reject(tx.error || new Error(`IndexedDB 写入事务中止：${key}`));
        });
    } catch (e) {
        // Never leak version-isolated authoritative records into the legacy
        // localStorage mirror: older builds could otherwise observe newer
        // journals/save snapshots even though they still open the v9 database.
        if (!isIdbOnlyKey(key)) {
            try { localStorage.setItem(key, value); } catch (e2) {
                console.error('localStorage mirror also failed', e2);
            }
        }
        throw new Error(`IndexedDB 写入失败，拒绝将非权威 localStorage 镜像视为已提交：${e instanceof Error ? e.message : String(e)}`);
    } finally {
        db?.close();
    }
    // 轻量镜像关键键到 localStorage，便于旧逻辑探测
    try {
        if (!isIdbOnlyKey(key) && value.length < 500_000) localStorage.setItem(key, value);
    } catch { /* ignore quota on mirror */ }
}

async function idbDel(key: string): Promise<void> {
    // A failed IndexedDB deletion may leave an older authoritative value that
    // would shadow a successful localStorage delete on the next read.
    const db = await openDb();
    try {
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(STORE, 'readwrite');
            const store = tx.objectStore(STORE);
            store.delete(key);
            store.put(true, tombstoneKey(key));
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error || new Error('IndexedDB 删除事务失败'));
            tx.onabort = () => reject(tx.error || new Error('IndexedDB 删除事务已中止'));
        });
    } finally {
        db.close();
    }
    if (!isIdbOnlyKey(key)) { try { localStorage.removeItem(key); } catch { /* mirror only */ } }
}

/** Write or delete multiple save keys in one IndexedDB transaction. Unlike the
 * single-key Zustand adapter, this operation is atomic across all supplied keys. */
export async function idbWriteManyAtomic(entries: Record<string, string | null>): Promise<void> {
    const db = await openDb();
    try {
        const adapter = createIndexedDbSaveReplacementAdapter(db, STORE, tombstoneKey);
        await executeAtomicSaveReplacement(entries, adapter);
    } finally {
        db.close();
    }
    // localStorage mirrors are best-effort only; IndexedDB is the save authority.
    for (const [key, value] of Object.entries(entries)) {
        try {
            // Append-only archive pages and secondary indexes are IndexedDB-only.
            // Mirroring hundreds of thousands of tiny index rows into localStorage
            // would exhaust quota and turn every turn commit into a storage failure.
            if (isIdbOnlyKey(key)) continue;
            if (value === null) localStorage.removeItem(key);
            else if (value.length < 500_000) localStorage.setItem(key, value);
        } catch { /* localStorage is a best-effort mirror only */ }
    }
}


/**
 * Physically remove a bounded group of IndexedDB-only internal keys. These
 * records have never been mirrored to localStorage, so deletion tombstones are
 * unnecessary; avoiding them also lets failed archive staging reclaim quota.
 */
export async function idbDeleteManyUnmirrored(keys: readonly string[]): Promise<void> {
    const uniqueKeys = [...new Set(keys)];
    if (uniqueKeys.length > 500) throw new Error('IndexedDB 内部批量清理超过 500 键安全上限。');
    if (uniqueKeys.some(key => typeof key !== 'string' || !key || !isIdbOnlyKey(key))) {
        throw new Error('批量清理只允许删除从未镜像到 localStorage 的 IndexedDB 内部键。');
    }
    if (!uniqueKeys.length) return;
    const db = await openDb();
    try {
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(STORE, 'readwrite');
            const store = tx.objectStore(STORE);
            for (const key of uniqueKeys) {
                store.delete(key);
                store.delete(tombstoneKey(key));
            }
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error || new Error('IndexedDB 内部批量清理失败。'));
            tx.onabort = () => reject(tx.error || new Error('IndexedDB 内部批量清理事务中止。'));
        });
    } finally {
        db.close();
    }
}

/** IndexedDB-only ordered range read for immutable time/sequence indexes. */
export async function idbListKeysInRange(
    lowerInclusive: string,
    upperInclusive: string,
    limit = 5000,
    direction: 'next' | 'prev' = 'next',
    afterKey?: string,
): Promise<string[]> {
    if (typeof lowerInclusive !== 'string' || typeof upperInclusive !== 'string' || lowerInclusive > upperInclusive
        || (afterKey !== undefined && (typeof afterKey !== 'string' || afterKey < lowerInclusive || afterKey > upperInclusive))) {
        throw new Error('IndexedDB 键范围无效。');
    }
    if (afterKey !== undefined && direction === 'prev' && afterKey === lowerInclusive) return [];
    if (afterKey !== undefined && direction === 'next' && afterKey === upperInclusive) return [];
    const safeLimit = Math.max(1, Math.min(100_000, Math.floor(limit)));
    const db = await openDb();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, 'readonly');
            const store = tx.objectStore(STORE);
            // Use an exclusive continuation bound instead of loading a large
            // range and slicing it in JS. This keeps history queries paged in IDB.
            const range = afterKey === undefined
                ? IDBKeyRange.bound(lowerInclusive, upperInclusive)
                : direction === 'next'
                    ? IDBKeyRange.bound(afterKey, upperInclusive, true, false)
                    : IDBKeyRange.bound(lowerInclusive, afterKey, false, true);
            const request = store.openKeyCursor(range, direction);
            const keys: string[] = [];
            request.onsuccess = () => {
                const cursor = request.result;
                if (!cursor || keys.length >= safeLimit) return;
                if (typeof cursor.key === 'string') keys.push(cursor.key);
                cursor.continue();
            };
            request.onerror = () => reject(request.error || new Error('IndexedDB 有序键范围读取失败。'));
            tx.oncomplete = () => resolve(keys);
            tx.onerror = () => reject(tx.error || new Error('IndexedDB 有序键范围事务失败。'));
            tx.onabort = () => reject(tx.error || new Error('IndexedDB 有序键范围事务中止。'));
        });
    } finally {
        db.close();
    }
}

/** IndexedDB-only bounded prefix scan for append-only repositories; never falls back to localStorage. */
export async function idbListKeysWithPrefix(prefix: string, limit = 100_000, direction: 'next' | 'prev' = 'next'): Promise<string[]> {
    const safeLimit = Math.max(1, Math.min(100_000, Math.floor(limit)));
    const db = await openDb();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, 'readonly');
            const store = tx.objectStore(STORE);
            const request = store.openKeyCursor(IDBKeyRange.bound(prefix, `${prefix}\uffff`), direction);
            const keys: string[] = [];
            request.onsuccess = () => {
                const cursor = request.result;
                if (!cursor || keys.length >= safeLimit) return;
                if (typeof cursor.key === 'string') keys.push(cursor.key);
                cursor.continue();
            };
            request.onerror = () => reject(request.error || new Error(`IndexedDB 前缀索引读取失败：${prefix}`));
            tx.oncomplete = () => resolve(keys);
            tx.onerror = () => reject(tx.error || new Error(`IndexedDB 前缀索引事务失败：${prefix}`));
            tx.onabort = () => reject(tx.error || new Error(`IndexedDB 前缀索引事务中止：${prefix}`));
        });
    } finally {
        db.close();
    }
}

/** Read a bounded group of authoritative keys in one IndexedDB transaction. */
export async function idbGetMany(keys: readonly string[]): Promise<Record<string, string | null>> {
    const uniqueKeys = [...new Set(keys)];
    if (uniqueKeys.length > 10_000) throw new Error('IndexedDB 批量读取超过安全键数量限制。');
    if (uniqueKeys.some(key => typeof key !== 'string' || !key)) throw new Error('IndexedDB 批量读取包含无效键。');
    if (!uniqueKeys.length) return {};
    const db = await openDb();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, 'readonly');
            const store = tx.objectStore(STORE);
            const values: Record<string, string | null> = {};
            let remaining = uniqueKeys.length;
            for (const key of uniqueKeys) {
                const request = store.get(key);
                request.onsuccess = () => {
                    values[key] = typeof request.result === 'string' ? request.result : null;
                    remaining -= 1;
                    if (remaining === 0) { /* transaction completion resolves after all requests */ }
                };
                request.onerror = () => reject(request.error || new Error(`IndexedDB 批量读取失败：${key}`));
            }
            tx.oncomplete = () => resolve(values);
            tx.onerror = () => reject(tx.error || new Error('IndexedDB 批量读取事务失败'));
            tx.onabort = () => reject(tx.error || new Error('IndexedDB 批量读取事务中止'));
        });
    } finally {
        db.close();
    }
}

/** Compare-and-swap variant used by append-only repositories. It prevents two
 * browser tabs from appending against the same manifest cursor and overwriting
 * each other's page/index writes. All expected reads and writes share one IDB
 * readwrite transaction. */
export async function idbCompareAndWriteManyAtomic(
    expectedValues: Record<string, string | null>,
    entries: Record<string, string | null>,
): Promise<void> {
    const db = await openDb();
    try {
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(STORE, 'readwrite');
            const store = tx.objectStore(STORE);
            const expected = Object.entries(expectedValues);
            let remaining = expected.length;
            let mismatch: string | null = null;
            const stageWrites = () => {
                if (mismatch) { try { tx.abort(); } catch { /* already completed */ } return; }
                for (const [key, value] of Object.entries(entries)) {
                    if (value === null) {
                        store.delete(key);
                        store.put(true, tombstoneKey(key));
                    } else {
                        store.put(value, key);
                        store.delete(tombstoneKey(key));
                    }
                }
            };
            if (!expected.length) stageWrites();
            for (const [key, expectedValue] of expected) {
                const request = store.get(key);
                request.onsuccess = () => {
                    const rawActual: unknown = request.result === undefined ? null : request.result;
                    const actual = typeof rawActual === 'string' ? rawActual
                        : key === 'visualNovelStoryArchive_v1'
                            ? (serializeLegacyStoryArchiveStoredObject(rawActual) ?? rawActual)
                            : rawActual;
                    if (actual !== expectedValue && !mismatch) mismatch = key;
                    remaining -= 1;
                    if (remaining === 0) stageWrites();
                };
                request.onerror = () => {
                    mismatch = key;
                    try { tx.abort(); } catch { /* already aborted */ }
                };
            }
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error || new Error('IndexedDB 比较并写入事务失败'));
            tx.onabort = () => reject(mismatch
                ? new Error(`持久化并发冲突：${mismatch} 已被其他写入者修改；本次追加未提交。`)
                : tx.error || new Error('IndexedDB 比较并写入事务已中止'));
        });
    } finally {
        db.close();
    }
    for (const [key, value] of Object.entries(entries)) {
        try {
            if (isIdbOnlyKey(key)) continue;
            if (value === null) localStorage.removeItem(key);
            else if (value.length < 500_000) localStorage.setItem(key, value);
        } catch { /* mirror is never authoritative */ }
    }
}

/** Zustand persist 兼容的异步 storage（zustand v4 支持 Promise） */
export const idbStorage = {
    getItem: async (name: string): Promise<string | null> => {
        const fromIdb = await idbGet(name);
        if (isIdbOnlyKey(name)) {
            // Do not resurrect IDB-only archive/journal keys from stale browser mirrors.
            return resolveIdbOnlyStoredValue(name, fromIdb.value, fromIdb.tombstoned);
        }
        if (fromIdb.tombstoned || fromIdb.value !== null) {
            if (fromIdb.value !== null && typeof fromIdb.value !== 'string') {
                throw new Error(`IndexedDB 存储记录类型无效：${name}；原始记录保持不变。`);
            }
            return resolveStoredValue(fromIdb.value as string | null, fromIdb.tombstoned, null);
        }
        let legacyMirror: string | null = null;
        try { legacyMirror = localStorage.getItem(name); } catch { legacyMirror = null; }
        return resolveStoredValue(null, fromIdb.tombstoned, legacyMirror);
    },
    setItem: async (name: string, value: string): Promise<void> => {
        const task = idbSet(name, value);
        pendingStorageWrites.add(task);
        try { await task; } catch (error) { pendingStorageWriteFailures.push(error); throw error; }
        finally { pendingStorageWrites.delete(task); }
    },
    removeItem: async (name: string): Promise<void> => {
        const task = idbDel(name);
        pendingStorageWrites.add(task);
        try { await task; } catch (error) { pendingStorageWriteFailures.push(error); throw error; }
        finally { pendingStorageWrites.delete(task); }
    },
};

/** Flush queued Zustand writes and audit events before exporting a consistent save image. */
export async function exportFullSave(): Promise<void> {
    const transactions = await import('./turnTransaction');
    const release = transactions.acquireSaveBarrier();
    try {
    const journal = await import('./domainEventJournal');
    await journal.flushDomainEventJournal();
    await flushPendingStorageWrites();

    const data: Record<string, string | null> = {};
    for (const key of CURRENT_GAME_SAVE_KEYS) data[key] = await idbStorage.getItem(key);
    const archiveRepository = await import('./storyArchiveRepository');
    const storyArchive = await archiveRepository.getStoryArchiveEmbeddedPayload();
    // The standalone file owns a flattened immutable generation, so its manifest
    // must point to that exported generation rather than the active local branch.
    data.visualNovelStoryArchive_v1 = JSON.stringify(storyArchive.manifest);
    const bundle = createSaveBundle({ data, storyArchive, gameSchemaVersion: CURRENT_GAME_SCHEMA_VERSION });
    const encoded = JSON.stringify(bundle, null, 2);
    const byteLength = new TextEncoder().encode(encoded).byteLength;
    if (byteLength > MAX_SAVE_BUNDLE_BYTES) {
        throw new Error(`完整存档包超过 ${Math.round(MAX_SAVE_BUNDLE_BYTES / 1024 / 1024)} MB，请先清理过长历史或分批备份`);
    }
    const blob = new Blob([encoded], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `vn-save-v${CURRENT_GAME_SCHEMA_VERSION}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.vnsave.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
    } finally { release(); }
}


const STARTUP_RECOVERY_ARCHIVE_FORMAT = 'vn-simulator-startup-recovery-archive';
const STARTUP_RECOVERY_EXTRA_KEYS = new Set(['visualNovelPreImportBackup_v2']);
const STARTUP_RECOVERY_QUARANTINE_PREFIXES = ['visualNovelDomainEventJournal_corrupt_'];

export interface StartupRecoveryArchive {
    fileName: string;
    content: string;
    checksum: string;
    recordCount: number;
}

function isStartupRecoveryKey(key: string): boolean {
    return (ALLOWED_SAVE_KEYS as readonly string[]).includes(key)
        || STARTUP_RECOVERY_EXTRA_KEYS.has(key)
        || key.startsWith('visualNovelStoryArchiveV2:')
        || STARTUP_RECOVERY_QUARANTINE_PREFIXES.some(prefix => key.startsWith(prefix));
}

function calculateRecoveryArchiveChecksum(value: string): string {
    let hash = 0x811c9dc5;
    for (let index = 0; index < value.length; index += 1) {
        hash ^= value.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Exports the raw persisted game keys without parsing or migrating them. This
 * emergency path intentionally works when a journal/save is malformed and the
 * normal validated-save exporter cannot run. API settings and media blobs are
 * excluded; IndexedDB is read-only throughout.
 */
export async function createStartupRecoveryArchive(): Promise<StartupRecoveryArchive> {
    // Ensure the current version-isolated database has completed its raw v9
    // copy before exporting. The migration does not parse or mutate source rows.
    const db = await openDb();
    let records: Record<string, unknown> = {};
    try {
        records = await new Promise<Record<string, unknown>>((resolve, reject) => {
            const tx = db.transaction(STORE, 'readonly');
            const store = tx.objectStore(STORE);
            let keys: IDBValidKey[] = [];
            let values: unknown[] = [];
            const keyRequest = store.getAllKeys();
            const valueRequest = store.getAll();
            keyRequest.onsuccess = () => { keys = keyRequest.result; };
            valueRequest.onsuccess = () => { values = valueRequest.result; };
            keyRequest.onerror = () => reject(keyRequest.error || new Error('读取存档键列表失败'));
            valueRequest.onerror = () => reject(valueRequest.error || new Error('读取存档数据失败'));
            tx.oncomplete = () => {
                const output: Record<string, unknown> = {};
                keys.forEach((rawKey, index) => {
                    if (typeof rawKey !== 'string') return;
                    const tombstoneTarget = rawKey.startsWith(VN_SIMULATOR_TOMBSTONE_PREFIX)
                        ? rawKey.slice(VN_SIMULATOR_TOMBSTONE_PREFIX.length) : '';
                    if (isStartupRecoveryKey(rawKey) || (tombstoneTarget && isStartupRecoveryKey(tombstoneTarget))) {
                        output[rawKey] = values[index];
                    }
                });
                resolve(output);
            };
            tx.onerror = () => reject(tx.error || new Error('读取存档恢复数据事务失败'));
            tx.onabort = () => reject(tx.error || new Error('读取存档恢复数据事务已中止'));
        });
    } finally {
        db.close();
    }

    const localStorageMirror: Record<string, string | null> = {};
    try {
        for (let index = 0; index < localStorage.length; index += 1) {
            const key = localStorage.key(index);
            if (key && isStartupRecoveryKey(key)) localStorageMirror[key] = localStorage.getItem(key);
        }
    } catch { /* IndexedDB remains the authoritative archive source. */ }

    const dataChecksum = calculateRecoveryArchiveChecksum(JSON.stringify({ records, localStorageMirror }));
    const unsigned = {
        format: STARTUP_RECOVERY_ARCHIVE_FORMAT,
        archiveVersion: 1,
        exportedAt: new Date().toISOString(),
        database: VN_SIMULATOR_PERSIST_DB_NAME,
        records,
        localStorageMirror,
        note: 'Raw recovery snapshot. It is not a validated importable save and may contain malformed event-journal data.',
    };
    const content = JSON.stringify({ ...unsigned, checksum: dataChecksum }, null, 2);
    if (new TextEncoder().encode(content).byteLength > MAX_SAVE_BUNDLE_BYTES) {
        throw new Error(`故障现场备份超过 ${Math.round(MAX_SAVE_BUNDLE_BYTES / 1024 / 1024)} MB，拒绝生成不完整备份。`);
    }
    return {
        fileName: `vn-startup-recovery-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`,
        content,
        checksum: dataChecksum,
        recordCount: Object.keys(records).length,
    };
}

/**
 * Restore from a separately validated save file while preserving the exact raw
 * startup-failure evidence. Unlike normal import, this recovery path must not
 * flush or parse the known-broken current event journal; it first re-reads and
 * verifies the exported archive, stores an immutable raw copy under a
 * checksum-addressed key, then atomically replaces the game-save keys.
 */
export async function importValidatedSaveFromRecovery(file: File, expectedArchiveChecksum: string): Promise<void> {
    if (!file || typeof file.text !== 'function') throw new Error('未提供有效存档文件');
    if (!/^[0-9a-f]{8}$/.test(expectedArchiveChecksum || '')) throw new Error('请先导出并保留故障现场备份，再执行恢复导入。');
    if (file.size > MAX_SAVE_BUNDLE_BYTES) throw new Error(`存档文件超过 ${Math.round(MAX_SAVE_BUNDLE_BYTES / 1024 / 1024)} MB 限制`);
    let parsed: unknown;
    try { parsed = JSON.parse(await file.text()); }
    catch { throw new Error('存档文件不是有效 JSON'); }
    const validation = validateSaveBundle(parsed);
    if (!validation.ok || !validation.bundle) throw new Error(validation.error || '存档格式验证失败');

    const transactions = await import('./turnTransaction');
    const release = transactions.acquireSaveBarrier();
    try {
        // Wait for any quarantine/mirror writes started by the failed startup
        // attempt to settle. A failed journal write is expected here and must not
        // prevent restoration from a separately validated backup.
        try { await flushPendingStorageWrites(); } catch { /* all in-flight writes have settled */ }
        const currentArchive = await createStartupRecoveryArchive();
        if (currentArchive.checksum !== expectedArchiveChecksum) {
            throw new Error('导出故障现场备份后，当前存档又发生了变化。请重新导出备份，再执行恢复；未覆盖任何存档。');
        }
        const rawBackupKey = `visualNovelPreRecoveryRawArchive_v1_${currentArchive.checksum}`;
        const existingRawBackup = await idbStorage.getItem(rawBackupKey);
        if (existingRawBackup !== null && existingRawBackup !== currentArchive.content) {
            throw new Error('已有同校验值的原始故障备份内容不一致，拒绝覆盖。');
        }
        const archiveRepository = await import('./storyArchiveRepository');
        const archiveExpectedManifestRaw = await archiveRepository.getStoryArchiveManifestRaw();
        const activation = validation.bundle.storyArchive
            ? await archiveRepository.prepareStoryArchivePayloadActivation(validation.bundle.storyArchive) : null;
        const replacement = createSaveReplacementData(validation.bundle);
        if (activation) replacement.visualNovelStoryArchive_v1 = JSON.stringify(activation.manifest);
        const writes: Record<string, string | null> = {
            ...replacement,
            ...(activation?.storageWrites || {}),
            [rawBackupKey]: currentArchive.content,
        };
        for (const key of LEGACY_GAME_SAVE_KEYS) writes[key] = null;
        await archiveRepository.commitStoryArchiveActivation(activation, archiveExpectedManifestRaw, writes);
        const archiveStore = await import('../stores/useStoryArchiveStore');
        await archiveStore.hydrateStoryArchiveStore(true);
    } finally { release(); }
}

/**
 * Clears only game-save keys after the UI has downloaded a matching raw
 * recovery archive and the user explicitly confirms. Every key receives an
 * IndexedDB tombstone so a stale localStorage mirror cannot resurrect it.
 * Settings, API credentials, and media-library stores are not touched.
 */
export async function resetGameSaveDataAfterRecoveryArchive(expectedChecksum: string): Promise<void> {
    if (typeof expectedChecksum !== 'string' || !/^[0-9a-f]{8}$/.test(expectedChecksum)) {
        throw new Error('缺少有效的故障现场备份校验值；未清理任何存档。');
    }
    // Drain writes even if one failed; all in-flight operations have settled
    // before the atomic tombstone replacement begins.
    try { await flushPendingStorageWrites(); } catch { /* settled failure is superseded by the explicit recovery reset */ }
    const currentArchive = await createStartupRecoveryArchive();
    if (currentArchive.checksum !== expectedChecksum) {
        throw new Error('存档在导出备份后发生变化，请重新导出故障现场备份；未清理任何存档。');
    }
    const quarantinedKeys = Object.keys(JSON.parse(currentArchive.content).records || {})
        .filter(key => !key.startsWith(VN_SIMULATOR_TOMBSTONE_PREFIX) && STARTUP_RECOVERY_QUARANTINE_PREFIXES.some(prefix => key.startsWith(prefix)));
    const archiveKeys = Object.keys(JSON.parse(currentArchive.content).records || {})
        .filter(key => key.startsWith('visualNovelStoryArchiveV2:'));
    const keys = [...new Set([...(ALLOWED_SAVE_KEYS as readonly string[]), ...STARTUP_RECOVERY_EXTRA_KEYS, ...quarantinedKeys, ...archiveKeys])];
    const writes: Record<string, string | null> = Object.fromEntries(keys.map(key => [key, null]));
    await idbWriteManyAtomic(writes);
}

const PRE_IMPORT_BACKUP_KEY = 'visualNovelPreImportBackup_v2';
const PRE_IMPORT_BACKUP_FORMAT = 'vn-simulator-pre-import-backup';

async function assertNoActiveTurnForSave(): Promise<void> {
    const transactions = await import('./turnTransaction');
    if (transactions.isTurnTransactionActive()) throw new Error('当前游戏行动尚未结束，请等待本轮提交或回退后再执行存档操作');
}

async function readAuthoritativeSaveKey(key: string): Promise<string | null> {
    // idbStorage checks IndexedDB first and falls back to pre-migration localStorage values.
    return idbStorage.getItem(key);
}

function createPreImportBackup(data: Record<string, string | null>): string {
    const createdAt = new Date().toISOString();
    const includedKeys = Object.keys(data).sort();
    const unsigned = {
        format: 'vn-simulator-save' as const,
        formatVersion: 2 as const,
        gameSchemaVersion: CURRENT_GAME_SCHEMA_VERSION,
        createdAt,
        includedKeys,
        data,
    };
    const candidate = { ...unsigned, checksum: calculateSaveBundleChecksum(unsigned) };
    // Never commit an import unless its rollback image can itself be restored.
    // This runs the same semantic migrations (identity, ownership, social graph,
    // and special status cards) before the live keys are replaced.
    const validation = validateSaveBundle(candidate, { allowEmpty: true });
    if (!validation.ok || !validation.bundle) {
        throw new Error(`无法创建可恢复的导入前备份，已取消导入：${validation.error || '未知存档错误'}`);
    }
    return JSON.stringify({
        format: PRE_IMPORT_BACKUP_FORMAT,
        backupVersion: 2,
        manifest: createSaveManifest(validation.bundle),
        bundle: validation.bundle,
    });
}

/** Validate the whole file before writes; then backup + key replacement commit atomically. */
export async function importFullSave(file: File): Promise<void> {
    if (!file || typeof file.text !== 'function') throw new Error('未提供有效存档文件');
    if (file.size > MAX_SAVE_BUNDLE_BYTES) throw new Error(`存档文件超过 ${Math.round(MAX_SAVE_BUNDLE_BYTES / 1024 / 1024)} MB 限制`);
    let parsed: unknown;
    try { parsed = JSON.parse(await file.text()); }
    catch { throw new Error('存档文件不是有效 JSON'); }
    const validation = validateSaveBundle(parsed);
    if (!validation.ok || !validation.bundle) throw new Error(validation.error || '存档格式验证失败');
    const transactions = await import('./turnTransaction');
    const release = transactions.acquireSaveBarrier();
    try {
    const journal = await import('./domainEventJournal');
    await journal.flushDomainEventJournal();
    await flushPendingStorageWrites();
    const previous: Record<string, string | null> = {};
    for (const key of ALLOWED_SAVE_KEYS) previous[key] = await readAuthoritativeSaveKey(key);
    const backup = createPreImportBackup(previous);
    if (new TextEncoder().encode(backup).byteLength > MAX_SAVE_BUNDLE_BYTES) {
        throw new Error(`当前存档的导入前备份超过 ${Math.round(MAX_SAVE_BUNDLE_BYTES / 1024 / 1024)} MB，已取消导入以避免覆盖后无法恢复`);
    }

    // Replace every current key, explicitly clearing keys absent from an older/partial save.
    // Legacy aliases are removed only after their data has been migrated to current keys.
    const archiveRepository = await import('./storyArchiveRepository');
    const archiveExpectedManifestRaw = await archiveRepository.getStoryArchiveManifestRaw();
    const activation = validation.bundle.storyArchive
        ? await archiveRepository.prepareStoryArchivePayloadActivation(validation.bundle.storyArchive) : null;
    const replacement = createSaveReplacementData(validation.bundle);
    if (activation) replacement.visualNovelStoryArchive_v1 = JSON.stringify(activation.manifest);
    const writes: Record<string, string | null> = { [PRE_IMPORT_BACKUP_KEY]: backup, ...replacement };
    Object.assign(writes, activation?.storageWrites || {});
    for (const key of LEGACY_GAME_SAVE_KEYS) writes[key] = null;
    await archiveRepository.commitStoryArchiveActivation(activation, archiveExpectedManifestRaw, writes);
    const archiveStore = await import('../stores/useStoryArchiveStore');
    await archiveStore.hydrateStoryArchiveStore(true);
    } finally { release(); }
}

/** Restore the last pre-import backup after verifying its checksum, atomically. */
export async function restoreLatestPreImportBackup(): Promise<void> {
    const transactions = await import('./turnTransaction');
    const release = transactions.acquireSaveBarrier();
    try {
    // Match import/export consistency: finish journal and Zustand persistence
    // writes before reading the rollback image or replacing the authoritative keys.
    const journal = await import('./domainEventJournal');
    await journal.flushDomainEventJournal();
    await flushPendingStorageWrites();
    const raw = await idbStorage.getItem(PRE_IMPORT_BACKUP_KEY);
    if (!raw) throw new Error('没有找到导入前的自动备份');
    if (new TextEncoder().encode(raw).byteLength > MAX_SAVE_BUNDLE_BYTES) throw new Error(`导入前自动备份超过 ${Math.round(MAX_SAVE_BUNDLE_BYTES / 1024 / 1024)} MB，已拒绝恢复`);
    let parsed: any;
    try { parsed = JSON.parse(raw); }
    catch { throw new Error('导入前自动备份已损坏'); }
    if (parsed?.format !== PRE_IMPORT_BACKUP_FORMAT || parsed?.backupVersion !== 2 || !parsed.bundle) {
        throw new Error('导入前自动备份格式无效');
    }
    const validation = validateSaveBundle(parsed.bundle, { allowEmpty: true });
    if (!validation.ok || !validation.bundle) throw new Error(`导入前自动备份校验失败：${validation.error || '未知错误'}`);
    // Older backupVersion=2 records remain restorable; new records additionally
    // bind the manifest inventory/byte length to the validated canonical bundle.
    if (parsed.manifest !== undefined) {
        const manifestValidation = validateSaveManifest(parsed.manifest, validation.bundle);
        if (!manifestValidation.ok) throw new Error(`导入前自动备份 Manifest 校验失败：${manifestValidation.error || '未知错误'}`);
    }
    const archiveRepository = await import('./storyArchiveRepository');
    const archiveExpectedManifestRaw = await archiveRepository.getStoryArchiveManifestRaw();
    const activation = validation.bundle.storyArchive
        ? await archiveRepository.prepareStoryArchivePayloadActivation(validation.bundle.storyArchive) : null;
    const replacement = createSaveReplacementData(validation.bundle);
    if (activation) replacement.visualNovelStoryArchive_v1 = JSON.stringify(activation.manifest);
    const writes: Record<string, string | null> = { [PRE_IMPORT_BACKUP_KEY]: raw, ...replacement };
    Object.assign(writes, activation?.storageWrites || {});
    for (const key of LEGACY_GAME_SAVE_KEYS) writes[key] = null;
    await archiveRepository.commitStoryArchiveActivation(activation, archiveExpectedManifestRaw, writes);
    const archiveStore = await import('../stores/useStoryArchiveStore');
    await archiveStore.hydrateStoryArchiveStore(true);
    } finally { release(); }
}
