import { CharacterImage, Character } from '../types';
import { decideCharacterMediaOwnership, decideCharacterMediaRecovery, isValidCharacterMediaJournalEntry } from '../domain/characterMediaRecovery';
import {
    initDB,
    runMediaTransaction,
    CHARACTER_IMAGE_STORE_NAME as STORE_NAME,
    CHARACTER_IMAGE_JOURNAL_STORE_NAME as JOURNAL_STORE,
} from './dbService';

type CharacterImageType = 'portrait' | 'fullBody';
interface StoredCharacterImage extends CharacterImage { characterId?: string }
type CharacterImageOperationKind = 'rename' | 'delete' | 'replace';

interface CharacterImageOperation {
    id: string;
    kind: CharacterImageOperationKind;
    characterId: string;
    characterName: string;
    newName?: string;
    imageTypes: CharacterImageType[];
    beforeImages: Partial<Record<CharacterImageType, StoredCharacterImage>>;
    entityVersionBefore?: number;
    entityVersionAfter?: number;
    createdAt: number;
}

const IMAGE_TYPES: readonly CharacterImageType[] = ['portrait', 'fullBody'];
const getID = (characterName: string, imageType: CharacterImageType) => `${characterName}_${imageType}`;
const newOperationId = () => crypto.randomUUID();

function readRequest<T>(request: IDBRequest<T>, onValue: (value: T) => void, fail: (error: unknown) => void): void {
    request.onsuccess = () => onValue(request.result);
    request.onerror = () => fail(request.error || new Error('角色图片数据库请求失败'));
}

export const upsertCharacterImage = async (characterName: string, imageType: CharacterImageType, file: File, characterId: string): Promise<void> => {
    const name = String(characterName || '').trim();
    const ownerId = String(characterId || '').trim();
    if (!name || !ownerId) throw new Error('角色姓名和稳定身份 ID 均不能为空，无法保存角色图片');
    await runMediaTransaction<void>(STORE_NAME, 'readwrite', (tx, complete, fail) => {
        const store = tx.objectStore(STORE_NAME);
        const key = getID(name, imageType);
        const existingRequest = store.get(key);
        existingRequest.onsuccess = () => {
            const existing = existingRequest.result as StoredCharacterImage | undefined;
            if (existing && existing.characterId !== ownerId) {
                return fail(new Error('该姓名的图片键已属于另一个人物身份，拒绝覆盖。'));
            }
            const request = store.put({ id: key, file, characterId: ownerId } satisfies StoredCharacterImage);
            request.onsuccess = () => complete();
            request.onerror = () => fail(request.error || new Error('Could not save character image'));
        };
        existingRequest.onerror = () => fail(existingRequest.error || new Error('读取现有角色图片失败'));
    });
};

export const getCharacterImage = async (characterName: string, imageType: CharacterImageType, characterId?: string): Promise<File | null> => {
    const name = String(characterName || '').trim();
    if (!name) return null;
    return runMediaTransaction<File | null>(STORE_NAME, 'readonly', (tx, complete, fail) => {
        const request = tx.objectStore(STORE_NAME).get(getID(name, imageType));
        request.onsuccess = () => {
            const record = request.result as StoredCharacterImage | undefined;
            // Never fall back to display-name equality: same-name new identities must not inherit old media.
            if (!characterId || record?.characterId !== characterId) return complete(null);
            complete(record?.file || null);
        };
        request.onerror = () => fail(request.error || new Error('Could not retrieve character image'));
    });
};

export const deleteCharacterImage = async (characterName: string, imageType: CharacterImageType, characterId: string): Promise<void> => {
    const name = String(characterName || '').trim();
    const ownerId = String(characterId || '').trim();
    if (!name || !ownerId) throw new Error('删除角色图片必须提供稳定身份 ID');
    await runMediaTransaction<void>(STORE_NAME, 'readwrite', (tx, complete, fail) => {
        const store = tx.objectStore(STORE_NAME);
        const request = store.get(getID(name, imageType));
        request.onsuccess = () => {
            const record = request.result as StoredCharacterImage | undefined;
            if (record?.characterId === ownerId) store.delete(getID(name, imageType));
            request.onsuccess = null;
            complete();
        };
        request.onerror = () => fail(request.error || new Error('Could not delete character image'));
    });
};

/** Stage a rename by copying files to the new keys while preserving old keys. */
export const stageCharacterImageRename = async (characterId: string, oldName: string, newName: string): Promise<string | null> => {
    const id = String(characterId || '').trim();
    const from = String(oldName || '').trim();
    const to = String(newName || '').trim();
    if (!id || !from || !to || from === to) return null;

    return runMediaTransaction<string | null>([STORE_NAME, JOURNAL_STORE], 'readwrite', (tx, complete, fail) => {
        const images = tx.objectStore(STORE_NAME);
        const journal = tx.objectStore(JOURNAL_STORE);
        const sourceRecords: Partial<Record<CharacterImageType, CharacterImage>> = {};
        const targetExists: Partial<Record<CharacterImageType, boolean>> = {};
        let remaining = IMAGE_TYPES.length * 2;
        let stopped = false;
        const finishReads = () => {
            if (--remaining !== 0 || stopped) return;
            const imageTypes = IMAGE_TYPES.filter(type => !!sourceRecords[type]);
            if (!imageTypes.length) return complete(null);
            if (imageTypes.some(type => targetExists[type])) return fail(new Error('目标姓名已经存在角色图片，拒绝覆盖其他身份的媒体资源。'));
            const operationId = newOperationId();
            const operation: CharacterImageOperation = {
                id: operationId, kind: 'rename', characterId: id, characterName: from, newName: to,
                imageTypes, beforeImages: sourceRecords, createdAt: Date.now(),
            };
            for (const type of imageTypes) images.put({ ...sourceRecords[type]!, id: getID(to, type), characterId: id });
            journal.add(operation);
            complete(operationId);
        };
        for (const type of IMAGE_TYPES) {
            readRequest(images.get(getID(from, type)), value => { if (value) {
                const record = value as StoredCharacterImage;
                if (record.characterId === id) sourceRecords[type] = record;
            } finishReads(); }, error => { stopped = true; fail(error); });
            readRequest(images.get(getID(to, type)), value => { targetExists[type] = !!value; finishReads(); }, error => { stopped = true; fail(error); });
        }
    });
};

/** Stage deletion by saving the files in a journal before removing their visible keys. */
export const stageCharacterImageDeletion = async (characterId: string, characterName: string): Promise<string | null> => {
    const id = String(characterId || '').trim();
    const name = String(characterName || '').trim();
    if (!id || !name) return null;
    return runMediaTransaction<string | null>([STORE_NAME, JOURNAL_STORE], 'readwrite', (tx, complete, fail) => {
        const images = tx.objectStore(STORE_NAME);
        const journal = tx.objectStore(JOURNAL_STORE);
        const beforeImages: Partial<Record<CharacterImageType, StoredCharacterImage>> = {};
        let remaining = IMAGE_TYPES.length;
        let stopped = false;
        for (const type of IMAGE_TYPES) {
            readRequest(images.get(getID(name, type)), value => {
                if (value) {
                    const record = value as StoredCharacterImage;
                    if (record.characterId === id) beforeImages[type] = record;
                }
                if (--remaining !== 0 || stopped) return;
                const imageTypes = IMAGE_TYPES.filter(candidate => !!beforeImages[candidate]);
                if (!imageTypes.length) return complete(null);
                const operationId = newOperationId();
                const operation: CharacterImageOperation = {
                    id: operationId, kind: 'delete', characterId: id, characterName: name,
                    imageTypes, beforeImages, createdAt: Date.now(),
                };
                for (const imageType of imageTypes) images.delete(getID(name, imageType));
                journal.add(operation);
                complete(operationId);
            }, error => { stopped = true; fail(error); });
        }
    });
};

/** Stage image replacement so a failed character command can restore the prior file. */
export const stageCharacterImageReplacement = async (
    characterId: string, characterName: string, imageType: CharacterImageType, file: File, expectedEntityVersion: number,
): Promise<string> => {
    const id = String(characterId || '').trim();
    const name = String(characterName || '').trim();
    if (!id || !name || !Number.isInteger(expectedEntityVersion) || expectedEntityVersion < 0) throw new Error('角色身份或实体版本不完整，无法安全替换角色图片');
    return runMediaTransaction<string>([STORE_NAME, JOURNAL_STORE], 'readwrite', (tx, complete, fail) => {
        const images = tx.objectStore(STORE_NAME);
        const journal = tx.objectStore(JOURNAL_STORE);
        const request = images.get(getID(name, imageType));
        request.onsuccess = () => {
            const rawBefore = request.result as StoredCharacterImage | undefined;
            if (rawBefore && rawBefore.characterId !== id) {
                return fail(new Error('该姓名的图片键已属于另一个人物身份，拒绝替换。'));
            }
            const before = rawBefore;
            const operationId = newOperationId();
            const operation: CharacterImageOperation = {
                id: operationId, kind: 'replace', characterId: id, characterName: name,
                imageTypes: [imageType], beforeImages: before ? { [imageType]: before } : {},
                entityVersionBefore: expectedEntityVersion, entityVersionAfter: expectedEntityVersion + 1, createdAt: Date.now(),
            };
            images.put({ id: getID(name, imageType), file, characterId: id } satisfies StoredCharacterImage);
            journal.add(operation);
            complete(operationId);
        };
        request.onerror = () => fail(request.error || new Error('读取旧角色图片失败'));
    });
};

/** Finalize or compensate a staged operation. Both operations are idempotent. */
async function settleCharacterImageOperation(operationId: string, disposition: 'commit' | 'rollback' | 'discard'): Promise<void> {
    if (!operationId) return;
    await runMediaTransaction<void>([STORE_NAME, JOURNAL_STORE], 'readwrite', (tx, complete, fail) => {
        const images = tx.objectStore(STORE_NAME);
        const journal = tx.objectStore(JOURNAL_STORE);
        const deleteIfOwned = (key: string, characterId: string) => {
            const currentRequest = images.get(key);
            currentRequest.onsuccess = () => {
                const current = currentRequest.result as StoredCharacterImage | undefined;
                if (current?.characterId === characterId) images.delete(key);
            };
            currentRequest.onerror = () => fail(currentRequest.error || new Error('校验角色图片所有权失败'));
        };
        const restoreIfUnowned = (key: string, characterId: string, before: StoredCharacterImage) => {
            const currentRequest = images.get(key);
            currentRequest.onsuccess = () => {
                const current = currentRequest.result as StoredCharacterImage | undefined;
                // A different CharacterId may now own this display-name key.
                // Keep the journal and abort so startup fails closed instead of losing the backup.
                if (current && current.characterId !== characterId) {
                    return fail(new Error('恢复角色图片时发现同名键已属于另一个身份；恢复日志已保留，拒绝覆盖。'));
                }
                images.put(before);
            };
            currentRequest.onerror = () => fail(currentRequest.error || new Error('校验角色图片恢复目标失败'));
        };
        const request = journal.get(operationId);
        request.onsuccess = () => {
            const operation = request.result as CharacterImageOperation | undefined;
            if (!operation) return complete();
            if (operation.kind === 'rename') {
                for (const type of operation.imageTypes) {
                    const oldKey = getID(operation.characterName, type);
                    const newKey = getID(operation.newName || '', type);
                    if (disposition === 'commit') deleteIfOwned(oldKey, operation.characterId);
                    else if (disposition === 'rollback') deleteIfOwned(newKey, operation.characterId);
                    else {
                        deleteIfOwned(oldKey, operation.characterId);
                        deleteIfOwned(newKey, operation.characterId);
                    }
                }
            } else if (operation.kind === 'replace') {
                const type = operation.imageTypes[0];
                const key = getID(operation.characterName, type);
                if (disposition === 'rollback') {
                    const before = operation.beforeImages[type];
                    if (before) restoreIfUnowned(key, operation.characterId, before);
                    else deleteIfOwned(key, operation.characterId);
                } else if (disposition === 'discard') {
                    deleteIfOwned(key, operation.characterId);
                }
                // Commit only removes the journal: the staged image remains owned by this ID.
            } else if (operation.kind === 'delete' && disposition === 'rollback') {
                for (const type of operation.imageTypes) {
                    const before = operation.beforeImages[type];
                    if (before) restoreIfUnowned(getID(operation.characterName, type), operation.characterId, before);
                }
                // Commit/discard never writes to the name key, which may already belong to a new identity.
            }
            journal.delete(operationId);
            complete();
        };
        request.onerror = () => fail(request.error || new Error('读取角色图片事务日志失败'));
    });
}

export const commitCharacterImageOperation = async (operationId: string | null): Promise<void> => {
    if (operationId) await settleCharacterImageOperation(operationId, 'commit');
};
export const rollbackCharacterImageOperation = async (operationId: string | null): Promise<void> => {
    if (operationId) await settleCharacterImageOperation(operationId, 'rollback');
};

/**
 * Recover staged media operations after canonical ECS hydration and interrupted-turn
 * recovery. The CharacterId, not display-name equality alone, decides ownership.
 */
export const recoverCharacterImageOperations = async (characters: Character[]): Promise<{ committed: number; rolledBack: number; pending: number }> => {
    const operations = await runMediaTransaction<unknown[]>(JOURNAL_STORE, 'readonly', (tx, complete, fail) => {
        const request = tx.objectStore(JOURNAL_STORE).getAll();
        request.onsuccess = () => complete((request.result || []) as unknown[]);
        request.onerror = () => fail(request.error || new Error('读取角色图片恢复日志失败'));
    });
    let committed = 0;
    let rolledBack = 0;
    let pending = 0;
    for (const raw of operations.sort((a: any, b: any) => (Number(a?.createdAt) || 0) - (Number(b?.createdAt) || 0))) {
        if (!isValidCharacterMediaJournalEntry(raw)) { pending++; continue; }
        const operation = raw as CharacterImageOperation;
        const disposition = decideCharacterMediaRecovery(operation, characters);
        if (disposition === 'preserve') { pending++; continue; }
        await settleCharacterImageOperation(operation.id, disposition);
        if (disposition === 'commit' || disposition === 'discard') committed++; else rolledBack++;
    }
    return { committed, rolledBack, pending };
};

/** Compatibility API; callers must provide the stable owner ID. */
export const renameCharacterImages = async (oldName: string, newName: string, characterId: string): Promise<void> => {
    const operationId = await stageCharacterImageRename(characterId, oldName, newName);
    await commitCharacterImageOperation(operationId);
};

/**
 * Remove orphaned and pre-CharacterId rows after journal recovery. Legacy rows
 * are deliberately not migrated by display name: the name may have been reused
 * by a new person after the former identity was deleted. General media stores
 * (images/audios/videos) are not touched.
 */
export const reconcileCharacterImageOwnership = async (characters: Character[]): Promise<{ removed: number; migrated: number }> => {
    return runMediaTransaction<{ removed: number; migrated: number }>(STORE_NAME, 'readwrite', (tx, complete, fail) => {
        const store = tx.objectStore(STORE_NAME);
        const request = store.getAll();
        request.onsuccess = () => {
            let removed = 0;
            for (const raw of (request.result || []) as StoredCharacterImage[]) {
                const record = raw;
                const suffix = record.id.endsWith('_portrait') ? '_portrait' : record.id.endsWith('_fullBody') ? '_fullBody' : null;
                if (!suffix) { store.delete(record.id); removed++; continue; }
                const displayName = record.id.slice(0, -suffix.length);
                if (decideCharacterMediaOwnership({ characterId: record.characterId, displayName }, characters) === 'remove') {
                    store.delete(record.id);
                    removed++;
                }
            }
            complete({ removed, migrated: 0 });
        };
        request.onerror = () => fail(request.error || new Error('角色图片身份校验失败'));
    });
};

export const ensureCharacterImageDatabase = async (): Promise<void> => { await initDB(); };
