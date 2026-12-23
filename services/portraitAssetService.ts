import type { PortraitAsset, PortraitAssetGender } from '../domain/portraitAssetTypes';
import { PORTRAIT_ASSET_STORE_NAME, runMediaTransaction } from './dbService';

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

// Serialize assignment and deletion in this application instance so a library
// asset cannot be deleted between an assignment's final validation and commit.
let portraitAssetMutationTail: Promise<void> = Promise.resolve();
type PortraitAssetReference = { id: number; name: string };
let readPortraitAssetReferences: (() => PortraitAssetReference[]) | null = null;

/** Registered by the character domain after its authoritative store is created. */
export function registerPortraitAssetReferenceReader(reader: () => PortraitAssetReference[]): void {
    readPortraitAssetReferences = reader;
}

export function withPortraitAssetMutationLock<T>(operation: () => Promise<T>): Promise<T> {
    const run = portraitAssetMutationTail.then(operation, operation);
    portraitAssetMutationTail = run.then(() => undefined, () => undefined);
    return run;
}

function assertImageFile(file: File, field: string): void {
    if (!file || typeof file.type !== 'string' || !file.type.startsWith('image/')) {
        throw new Error(`${field}必须是有效的图片文件`);
    }
    if (!Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
        throw new Error(`${field}大小必须大于 0 且不超过 25 MB`);
    }
}

function assertGender(gender: PortraitAssetGender): void {
    if (gender !== 'male' && gender !== 'female') throw new Error('立绘性别分类无效');
}

export interface CreatePortraitAssetInput {
    gender: PortraitAssetGender;
    name: string;
    portraitFile: File;
    fullBodyFile: File;
}

export interface UpdatePortraitAssetInput {
    name?: string;
    portraitFile?: File;
    fullBodyFile?: File;
}

export async function addPortraitAsset(input: CreatePortraitAssetInput): Promise<number> {
    assertGender(input.gender);
    const name = String(input.name || '').trim();
    if (!name) throw new Error('立绘组名称不能为空');
    assertImageFile(input.portraitFile, '上半身立绘');
    assertImageFile(input.fullBodyFile, '全身立绘');

    return runMediaTransaction<number>(PORTRAIT_ASSET_STORE_NAME, 'readwrite', (tx, complete, fail) => {
        const now = Date.now();
        const request = tx.objectStore(PORTRAIT_ASSET_STORE_NAME).add({
            gender: input.gender, name, portraitFile: input.portraitFile,
            fullBodyFile: input.fullBodyFile, createdAt: now, updatedAt: now,
        });
        request.onsuccess = () => {
            const id = Number(request.result);
            if (!Number.isSafeInteger(id) || id <= 0) return fail(new Error('立绘库未返回有效资源 ID'));
            complete(id);
        };
        request.onerror = () => fail(request.error || new Error('新增立绘组失败'));
    });
}

export async function getAllPortraitAssets(): Promise<PortraitAsset[]> {
    return runMediaTransaction<PortraitAsset[]>(PORTRAIT_ASSET_STORE_NAME, 'readonly', (tx, complete, fail) => {
        const request = tx.objectStore(PORTRAIT_ASSET_STORE_NAME).getAll();
        request.onsuccess = () => complete((request.result as PortraitAsset[]).sort((a, b) => a.id - b.id));
        request.onerror = () => fail(request.error || new Error('读取立绘库失败'));
    });
}

export async function getPortraitAsset(id: number): Promise<PortraitAsset | null> {
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error('立绘资源 ID 无效');
    return runMediaTransaction<PortraitAsset | null>(PORTRAIT_ASSET_STORE_NAME, 'readonly', (tx, complete, fail) => {
        const request = tx.objectStore(PORTRAIT_ASSET_STORE_NAME).get(id);
        request.onsuccess = () => complete((request.result as PortraitAsset | undefined) || null);
        request.onerror = () => fail(request.error || new Error('读取立绘资源失败'));
    });
}

export async function updatePortraitAsset(id: number, input: UpdatePortraitAssetInput): Promise<void> {
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error('立绘资源 ID 无效');
    const hasName = input.name !== undefined;
    const name = hasName ? String(input.name || '').trim() : undefined;
    if (hasName && !name) throw new Error('立绘组名称不能为空');
    if (input.portraitFile) assertImageFile(input.portraitFile, '上半身立绘');
    if (input.fullBodyFile) assertImageFile(input.fullBodyFile, '全身立绘');

    await runMediaTransaction<void>(PORTRAIT_ASSET_STORE_NAME, 'readwrite', (tx, complete, fail) => {
        const store = tx.objectStore(PORTRAIT_ASSET_STORE_NAME);
        const request = store.get(id);
        request.onsuccess = () => {
            const record = request.result as PortraitAsset | undefined;
            if (!record) return fail(new Error('立绘资源不存在'));
            const updated: PortraitAsset = {
                ...record,
                ...(hasName ? { name } : {}),
                ...(input.portraitFile ? { portraitFile: input.portraitFile } : {}),
                ...(input.fullBodyFile ? { fullBodyFile: input.fullBodyFile } : {}),
                updatedAt: Date.now(),
            };
            const put = store.put(updated);
            put.onsuccess = () => complete();
            put.onerror = () => fail(put.error || new Error('保存立绘组编辑失败'));
        };
        request.onerror = () => fail(request.error || new Error('读取待编辑立绘失败'));
    });
}

export async function deletePortraitAsset(id: number): Promise<void> {
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error('立绘资源 ID 无效');
    await withPortraitAssetMutationLock(async () => {
        // Service-layer guard: UI disabling is not an integrity boundary.
        // Fail closed until the authoritative character store has registered its reader.
        if (!readPortraitAssetReferences) throw new Error('角色引用检查尚未初始化，已拒绝删除立绘资源。');
        const references = readPortraitAssetReferences().filter(reference => reference.id === id).map(reference => reference.name);
        if (references.length) {
            throw new Error(`立绘组仍被角色引用：${references.join('、')}。请先解除或更换角色立绘。`);
        }
        await runMediaTransaction<void>(PORTRAIT_ASSET_STORE_NAME, 'readwrite', (tx, complete, fail) => {
            const request = tx.objectStore(PORTRAIT_ASSET_STORE_NAME).delete(id);
            request.onsuccess = () => complete();
            request.onerror = () => fail(request.error || new Error('删除立绘组失败'));
        });
    });
}
