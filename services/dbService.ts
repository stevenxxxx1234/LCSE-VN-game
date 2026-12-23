const DB_NAME = 'EroticCollectionDB';
const DB_VERSION = 6; // Add an independent reusable portrait-pair library.
export const VIDEO_STORE_NAME = 'videos';
export const AUDIO_STORE_NAME = 'audios';
export const IMAGE_STORE_NAME = 'images';
export const CHARACTER_IMAGE_STORE_NAME = 'character_images';
export const CHARACTER_IMAGE_JOURNAL_STORE_NAME = 'character_image_journal';
export const PORTRAIT_ASSET_STORE_NAME = 'portrait_assets';

let db: IDBDatabase | null = null;
let dbPromise: Promise<IDBDatabase> | null = null;

export const initDB = (): Promise<IDBDatabase> => {
    if (db) return Promise.resolve(db);
    if (dbPromise) return dbPromise;
    if (typeof indexedDB === 'undefined') return Promise.reject(new Error('当前环境不支持 IndexedDB，无法访问本地媒体库。'));

    dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        let settled = false;
        let blockedTimer: ReturnType<typeof setTimeout> | null = null;
        request.onerror = () => {
            if (blockedTimer) clearTimeout(blockedTimer);
            if (settled) return;
            settled = true;
            console.error('IndexedDB error:', request.error);
            dbPromise = null;
            reject(request.error || new Error('打开媒体数据库失败'));
        };
        request.onblocked = () => {
            console.warn('[media-db] database upgrade is blocked by another open tab');
            if (blockedTimer) return;
            // Older application tabs may not implement versionchange handling.
            // Reject visibly rather than leaving the whole startup promise pending.
            blockedTimer = setTimeout(() => {
                if (settled) return;
                settled = true;
                dbPromise = null;
                reject(new Error('媒体数据库升级被其他游戏窗口阻止。请关闭所有其他 VN Simulator 标签页，再重新打开游戏。'));
            }, 8000);
        };
        request.onsuccess = () => {
            if (blockedTimer) clearTimeout(blockedTimer);
            const opened = request.result;
            if (settled) {
                // The blocked request eventually completed after we had already
                // surfaced the timeout; close it so a later explicit retry can open.
                opened.close();
                return;
            }
            settled = true;
            opened.onversionchange = () => {
                opened.close();
                if (db === opened) db = null;
                dbPromise = null;
            };
            db = opened;
            resolve(opened);
        };
        request.onupgradeneeded = event => {
            const upgrading = (event.target as IDBOpenDBRequest).result;
            if (!upgrading.objectStoreNames.contains(VIDEO_STORE_NAME)) {
                upgrading.createObjectStore(VIDEO_STORE_NAME, { keyPath: 'id', autoIncrement: true });
            }
            if (!upgrading.objectStoreNames.contains(AUDIO_STORE_NAME)) {
                upgrading.createObjectStore(AUDIO_STORE_NAME, { keyPath: 'id', autoIncrement: true });
            }
            if (!upgrading.objectStoreNames.contains(IMAGE_STORE_NAME)) {
                upgrading.createObjectStore(IMAGE_STORE_NAME, { keyPath: 'id', autoIncrement: true });
            }
            if (!upgrading.objectStoreNames.contains(CHARACTER_IMAGE_STORE_NAME)) {
                upgrading.createObjectStore(CHARACTER_IMAGE_STORE_NAME, { keyPath: 'id' });
            }
            if (!upgrading.objectStoreNames.contains(CHARACTER_IMAGE_JOURNAL_STORE_NAME)) {
                upgrading.createObjectStore(CHARACTER_IMAGE_JOURNAL_STORE_NAME, { keyPath: 'id' });
            }
            if (!upgrading.objectStoreNames.contains(PORTRAIT_ASSET_STORE_NAME)) {
                upgrading.createObjectStore(PORTRAIT_ASSET_STORE_NAME, { keyPath: 'id', autoIncrement: true });
            }
        };
    });

    return dbPromise;
};

/**
 * Resolve only after the IndexedDB transaction commits, not merely after an
 * individual request succeeds. Request success can still be followed by tx abort.
 */
export function runMediaTransaction<T>(
    storeNames: string | string[],
    mode: IDBTransactionMode,
    schedule: (transaction: IDBTransaction, complete: (value: T) => void, fail: (error: unknown) => void) => void,
): Promise<T> {
    return initDB().then(database => new Promise<T>((resolve, reject) => {
        let hasResult = false;
        let result!: T;
        let failure: unknown = null;
        let settled = false;
        let transaction: IDBTransaction;

        const rejectOnce = (error: unknown) => {
            if (settled) return;
            settled = true;
            reject(error instanceof Error ? error : new Error(String(error || 'IndexedDB 事务失败')));
        };

        try {
            transaction = database.transaction(storeNames, mode);
        } catch (error) {
            rejectOnce(error);
            return;
        }

        transaction.oncomplete = () => {
            if (settled) return;
            if (!hasResult) {
                rejectOnce(new Error('IndexedDB 事务完成，但没有产生预期结果。'));
                return;
            }
            settled = true;
            resolve(result);
        };
        transaction.onerror = () => {
            // onabort is the final failure signal; do not resolve on request success.
            failure = failure || transaction.error || new Error('IndexedDB 事务发生错误');
        };
        transaction.onabort = () => rejectOnce(failure || transaction.error || new Error('IndexedDB 事务已中止'));

        const complete = (value: T) => {
            hasResult = true;
            result = value;
        };
        const fail = (error: unknown) => {
            failure = error || new Error('IndexedDB 请求失败');
            try { transaction.abort(); }
            catch { rejectOnce(failure); }
        };

        try { schedule(transaction, complete, fail); }
        catch (error) { fail(error); }
    }));
}
