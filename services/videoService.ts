import { VideoFile } from '../types';
import { runMediaTransaction, VIDEO_STORE_NAME as STORE_NAME } from './dbService';

export const addVideo = async (file: File): Promise<number> => runMediaTransaction<number>(STORE_NAME, 'readwrite', (tx, complete, fail) => {
    const request = tx.objectStore(STORE_NAME).add({ name: file.name, file });
    request.onsuccess = () => { const id = Number(request.result); if (!Number.isSafeInteger(id) || id <= 0) return fail(new Error('视频存储返回了无效 ID')); complete(id); };
    request.onerror = () => fail(request.error || new Error('Could not add video to the store'));
});

export const getAllVideos = async (): Promise<VideoFile[]> => runMediaTransaction<VideoFile[]>(STORE_NAME, 'readonly', (tx, complete, fail) => {
    const request = tx.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => complete(request.result as VideoFile[]);
    request.onerror = () => fail(request.error || new Error('Could not retrieve videos from the store'));
});

export const updateVideoName = async (id: number, newName: string): Promise<void> => {
    const safeName = String(newName || '').trim();
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error('视频 ID 无效');
    if (!safeName) throw new Error('视频名称不能为空');
    await runMediaTransaction<void>(STORE_NAME, 'readwrite', (tx, complete, fail) => {
        const store = tx.objectStore(STORE_NAME);
        const request = store.get(id);
        request.onsuccess = () => {
            const record = request.result as VideoFile | undefined;
            if (!record) return fail(new Error('Video not found'));
            // Preserve unrelated legacy fields while changing only the filename.
            const put = store.put({ ...record, name: safeName });
            put.onsuccess = () => complete();
            put.onerror = () => fail(put.error || new Error('Could not update video name'));
        };
        request.onerror = () => fail(request.error || new Error('Could not retrieve video to update'));
    });
};

export const deleteVideos = async (ids: number[]): Promise<void> => {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.some(id => !Number.isSafeInteger(id) || id <= 0)) throw new Error('视频 ID 列表包含无效值');
    if (!uniqueIds.length) return;
    await runMediaTransaction<void>(STORE_NAME, 'readwrite', (tx, complete, fail) => {
        const store = tx.objectStore(STORE_NAME);
        for (const id of uniqueIds) { const request = store.delete(id); request.onerror = () => fail(request.error || new Error(`Could not delete video ${id}`)); }
        complete();
    });
};
export const deleteVideo = async (id: number): Promise<void> => deleteVideos([id]);
