import { ImageFile } from '../types';
import { runMediaTransaction, IMAGE_STORE_NAME as STORE_NAME } from './dbService';

export const addImage = async (file: File): Promise<number> => runMediaTransaction<number>(STORE_NAME, 'readwrite', (tx, complete, fail) => {
    const request = tx.objectStore(STORE_NAME).add({ name: file.name, file });
    request.onsuccess = () => { const id = Number(request.result); if (!Number.isSafeInteger(id) || id <= 0) return fail(new Error('图片存储返回了无效 ID')); complete(id); };
    request.onerror = () => fail(request.error || new Error('Could not add image to the store'));
});

export const getAllImages = async (): Promise<ImageFile[]> => runMediaTransaction<ImageFile[]>(STORE_NAME, 'readonly', (tx, complete, fail) => {
    const request = tx.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => complete(request.result as ImageFile[]);
    request.onerror = () => fail(request.error || new Error('Could not retrieve images from the store'));
});

export const updateImageName = async (id: number, newName: string): Promise<void> => {
    const safeName = String(newName || '').trim();
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error('图片 ID 无效');
    if (!safeName) throw new Error('图片名称不能为空');
    await runMediaTransaction<void>(STORE_NAME, 'readwrite', (tx, complete, fail) => {
        const store = tx.objectStore(STORE_NAME);
        const request = store.get(id);
        request.onsuccess = () => {
            const record = request.result as ImageFile | undefined;
            if (!record) return fail(new Error('Image not found'));
            const put = store.put({ ...record, name: safeName });
            put.onsuccess = () => complete();
            put.onerror = () => fail(put.error || new Error('Could not update image name'));
        };
        request.onerror = () => fail(request.error || new Error('Could not retrieve image to update'));
    });
};

export const deleteImages = async (ids: number[]): Promise<void> => {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.some(id => !Number.isSafeInteger(id) || id <= 0)) throw new Error('图片 ID 列表包含无效值');
    if (!uniqueIds.length) return;
    await runMediaTransaction<void>(STORE_NAME, 'readwrite', (tx, complete, fail) => {
        const store = tx.objectStore(STORE_NAME);
        for (const id of uniqueIds) { const request = store.delete(id); request.onerror = () => fail(request.error || new Error(`Could not delete image ${id}`)); }
        complete();
    });
};
export const deleteImage = async (id: number): Promise<void> => deleteImages([id]);
