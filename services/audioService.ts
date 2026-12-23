import { AudioFile } from '../types';
import { runMediaTransaction, AUDIO_STORE_NAME as STORE_NAME } from './dbService';

export const addAudio = async (name: string, audioBlob: Blob): Promise<number> => {
    const safeName = String(name || '').trim();
    if (!safeName) throw new Error('音频名称不能为空');
    return runMediaTransaction<number>(STORE_NAME, 'readwrite', (tx, complete, fail) => {
        const request = tx.objectStore(STORE_NAME).add({ name: safeName, audioBlob });
        request.onsuccess = () => { const id = Number(request.result); if (!Number.isSafeInteger(id) || id <= 0) return fail(new Error('音频存储返回了无效 ID')); complete(id); };
        request.onerror = () => fail(request.error || new Error('Could not add audio to the store'));
    });
};

export const getAllAudios = async (): Promise<AudioFile[]> => runMediaTransaction<AudioFile[]>(STORE_NAME, 'readonly', (tx, complete, fail) => {
    const request = tx.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => complete(request.result as AudioFile[]);
    request.onerror = () => fail(request.error || new Error('Could not retrieve audios from the store'));
});

export const updateAudioName = async (id: number, newName: string): Promise<void> => {
    const safeName = String(newName || '').trim();
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error('音频 ID 无效');
    if (!safeName) throw new Error('音频名称不能为空');
    await runMediaTransaction<void>(STORE_NAME, 'readwrite', (tx, complete, fail) => {
        const store = tx.objectStore(STORE_NAME);
        const request = store.get(id);
        request.onsuccess = () => {
            const record = request.result as AudioFile | undefined;
            if (!record) return fail(new Error('Audio not found'));
            const put = store.put({ ...record, name: safeName });
            put.onsuccess = () => complete();
            put.onerror = () => fail(put.error || new Error('Could not update audio name'));
        };
        request.onerror = () => fail(request.error || new Error('Could not retrieve audio to update'));
    });
};

export const deleteAudios = async (ids: number[]): Promise<void> => {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.some(id => !Number.isSafeInteger(id) || id <= 0)) throw new Error('音频 ID 列表包含无效值');
    if (!uniqueIds.length) return;
    await runMediaTransaction<void>(STORE_NAME, 'readwrite', (tx, complete, fail) => {
        const store = tx.objectStore(STORE_NAME);
        for (const id of uniqueIds) { const request = store.delete(id); request.onerror = () => fail(request.error || new Error(`Could not delete audio ${id}`)); }
        complete();
    });
};
export const deleteAudio = async (id: number): Promise<void> => deleteAudios([id]);
