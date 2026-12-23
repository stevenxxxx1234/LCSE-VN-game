import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { idbStorage } from '../services/persistentStorage';
import {
  emptyLcseRuntimeSnapshot,
  normalizeLcseRuntimeSnapshot,
  LCSE_RUNTIME_MAX_RUNS,
  LCSE_RUNTIME_PERSIST_VERSION,
  LCSE_RUNTIME_STORAGE_KEY,
  validateLcseOperationRun,
  validateLcseRuntimeSnapshot,
  type LcseOperationRun,
  type LcseRuntimeSnapshot,
} from '../domain/lcse/persistence';

interface LcseRuntimeState {
  runs: LcseOperationRun[];
  hydrationError?: string;
  upsertRun: (run: LcseOperationRun) => void;
  removeRun: (runId: string) => void;
  replaceSnapshot: (snapshot: LcseRuntimeSnapshot) => void;
  clearRuns: () => void;
  getRunByIdempotency: (operationType: string, idempotencyKey: string) => LcseOperationRun | undefined;
}

type PersistedLcseRuntimeState = { runs: LcseOperationRun[]; hydrationError?: string };

export const useLcseRuntimeStore = create<LcseRuntimeState>()(
  persist<LcseRuntimeState, [], [], PersistedLcseRuntimeState>(
    (set, get) => ({
      runs: [] as LcseOperationRun[],
      hydrationError: undefined,
      upsertRun: run => {
        if (get().hydrationError) throw new Error('LCSE 运行存档校验失败；在恢复有效存档前禁止覆盖原始记录。');
        const report = validateLcseOperationRun(run);
        if (!report.valid) throw new Error(`LCSE 运行记录无效：${report.issues.join(', ')}`);
        const current = get().runs;
        const existingById = current.find(row => row.runId === run.runId);
        const duplicateKey = current.find(row => row.operationType === run.operationType && row.idempotencyKey === run.idempotencyKey && row.runId !== run.runId);
        if (duplicateKey) throw new Error('LCSE 操作幂等键已被其他运行记录占用。');
        const next = [...current.filter(row => row.runId !== run.runId), run];
        if (next.length > LCSE_RUNTIME_MAX_RUNS) {
          const removable = next.filter(row => ['VERIFIED_COMMITTED', 'REJECTED', 'ROLLED_BACK'].includes(row.phase)).sort((a, b) => a.updatedAt - b.updatedAt);
          while (next.length > LCSE_RUNTIME_MAX_RUNS && removable.length) {
            const old = removable.shift()!;
            const index = next.findIndex(row => row.runId === old.runId);
            if (index >= 0) next.splice(index, 1);
          }
        }
        if (next.length > LCSE_RUNTIME_MAX_RUNS) throw new Error('LCSE 运行记录达到容量上限；存在未结案操作，拒绝覆盖审计记录。');
        set({ runs: next });
      },
      removeRun: runId => set(state => ({ runs: state.runs.filter(row => row.runId !== runId) })),
      replaceSnapshot: snapshot => {
        const report = validateLcseRuntimeSnapshot(snapshot);
        if (!report.valid) throw new Error(`LCSE 运行快照无效：${report.issues.join(', ')}`);
        set({ runs: snapshot.runs.map(row => structuredClone(row)) });
      },
      clearRuns: () => set({ runs: [] }),
      getRunByIdempotency: (operationType, idempotencyKey) => get().runs.find(row => row.operationType === operationType && row.idempotencyKey === idempotencyKey),
    }),
    {
      name: LCSE_RUNTIME_STORAGE_KEY,
      storage: {
        getItem: async name => {
          const raw = await idbStorage.getItem(name);
          if (!raw) return null;
          let parsed: unknown;
          try { parsed = JSON.parse(raw); } catch {
            return { state: { runs: [], hydrationError: 'LCSE 运行存档 JSON 损坏；原始数据已保留，启动被阻止以避免静默清空。' }, version: LCSE_RUNTIME_PERSIST_VERSION };
          }
          const candidate = (parsed as any)?.state ? (parsed as any).state : parsed;
          const normalized = normalizeLcseRuntimeSnapshot({ schemaVersion: 1, runs: candidate?.runs });
          if (!normalized) {
            return { state: { runs: [], hydrationError: 'LCSE 运行存档结构无效或版本迁移失败；原始数据已保留，启动被阻止以避免静默清空。' }, version: LCSE_RUNTIME_PERSIST_VERSION };
          }
          return { state: { runs: normalized.runs }, version: LCSE_RUNTIME_PERSIST_VERSION };
        },
        setItem: async (name, value) => {
          if ((value.state as any)?.hydrationError) throw new Error('LCSE 运行存档损坏；拒绝覆盖原始数据。');
          const snapshot = normalizeLcseRuntimeSnapshot({ schemaVersion: 1, runs: value.state.runs });
          if (!snapshot) throw new Error('LCSE 运行存档写入被拒绝：结构或迁移验证失败');
          await idbStorage.setItem(name, JSON.stringify({ state: { runs: snapshot.runs }, version: LCSE_RUNTIME_PERSIST_VERSION }));
        },
        removeItem: async name => { await idbStorage.removeItem(name); },
      },
      partialize: state => ({ runs: state.runs }),
      version: LCSE_RUNTIME_PERSIST_VERSION,
    },
  ),
);

export function getLcseRuntimeSnapshot(): LcseRuntimeSnapshot {
  return { schemaVersion: 1, runs: useLcseRuntimeStore.getState().runs.map(row => structuredClone(row)) };
}

export function restoreLcseRuntimeSnapshot(snapshot: LcseRuntimeSnapshot | undefined): void {
  useLcseRuntimeStore.getState().replaceSnapshot(snapshot || emptyLcseRuntimeSnapshot());
}
