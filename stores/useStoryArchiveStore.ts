import { create } from 'zustand';
import type { StorySegment } from '../types';
import {
  hydrateStoryArchiveRepository,
  appendStoryArchiveSegments,
  switchStoryArchiveGeneration,
  restoreStoryArchiveCursor,
  getStoryArchiveStateSnapshot,
  type StoryArchiveAppendContext,
} from '../services/storyArchiveRepository';

export { STORY_ARCHIVE_STORAGE_KEY } from '../services/storyArchiveRepository';

interface StoryArchiveState {
  /** Bounded UI/cache window only; never the complete transcript corpus. */
  segments: StorySegment[];
  generationId: string | null;
  worldId: string | null;
  cursor: number;
  pageCount: number;
  /** Only scenes produced by the currently open turn; emptied on commit/rollback. */
  pendingSegments: StorySegment[];
  pendingParticipantsBySegmentId: Record<string, string[]>;
  pendingWorldTimeHoursBySegmentId: Record<string, number | null>;
  hydrated: boolean;
  hydrationError?: string;
  hydrate: (force?: boolean) => Promise<void>;
  appendSegments: (segments: StorySegment[], context?: StoryArchiveAppendContext) => Promise<void>;
  queuePendingSegment: (segment: StorySegment, participantCharacterIds: string[], worldTimeHours?: number | null) => void;
  getPendingCommitBatch: () => { segments: StorySegment[]; participantCharacterIdsBySegmentId: Record<string, string[]>; worldTimeHoursBySegmentId: Record<string, number | null> };
  clearPendingSegments: () => void;
  replaceSegments: (segments: StorySegment[]) => Promise<void>;
  truncateSegments: (length: number) => Promise<void>;
  restoreCursor: (generationId: string, cursor: number) => Promise<void>;
  switchToNewGeneration: (worldId?: string) => Promise<void>;
  clear: () => Promise<void>;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function refreshStateFromRepository(set: (partial: Partial<StoryArchiveState>) => void): Promise<void> {
  const snapshot = await getStoryArchiveStateSnapshot();
  set({
    segments: snapshot.recentSegments,
    generationId: snapshot.manifest.activeGenerationId,
    worldId: snapshot.manifest.worldId,
    cursor: snapshot.manifest.cursor,
    pageCount: snapshot.manifest.pageCount,
    hydrated: true,
    hydrationError: undefined,
  });
}

export const useStoryArchiveStore = create<StoryArchiveState>((set, get) => ({
  segments: [],
  generationId: null,
  worldId: null,
  cursor: 0,
  pageCount: 0,
  pendingSegments: [],
  pendingParticipantsBySegmentId: {},
  pendingWorldTimeHoursBySegmentId: {},
  hydrated: false,
  hydrationError: undefined,
  hydrate: async (force = false) => {
    if (!force && get().hydrated && !get().hydrationError) return;
    try {
      const snapshot = await hydrateStoryArchiveRepository();
      set({
        segments: snapshot.recentSegments,
        generationId: snapshot.manifest.activeGenerationId,
        worldId: snapshot.manifest.worldId,
        cursor: snapshot.manifest.cursor,
        pageCount: snapshot.manifest.pageCount,
        hydrated: true,
        hydrationError: undefined,
      });
    } catch (error) {
      set({ hydrated: true, hydrationError: errorMessage(error) });
      throw error;
    }
  },
  appendSegments: async (rows, context = {}) => {
    if (get().hydrationError) throw new Error('完整剧情归档校验失败；原始档案保持不变，禁止追加。');
    if (!get().hydrated) await get().hydrate();
    const manifest = await appendStoryArchiveSegments(rows, context);
    const snapshot = await getStoryArchiveStateSnapshot();
    set({
      segments: snapshot.recentSegments,
      generationId: manifest.activeGenerationId,
      worldId: manifest.worldId,
      cursor: manifest.cursor,
      pageCount: manifest.pageCount,
    });
  },
  queuePendingSegment: (segment, participantCharacterIds, worldTimeHours = null) => {
    const current = get();
    const existing = current.pendingSegments.find(row => row.id === segment.id);
    if (existing) {
      if (JSON.stringify(existing) !== JSON.stringify(segment)) throw new Error(`当前回合重复提交场景 ${segment.id}，正文不一致。`);
      return;
    }
    set({
      pendingSegments: [...current.pendingSegments, segment],
      pendingParticipantsBySegmentId: {
        ...current.pendingParticipantsBySegmentId,
        [segment.id]: [...new Set(participantCharacterIds.filter(id => typeof id === 'string' && id.trim()))],
      },
      pendingWorldTimeHoursBySegmentId: {
        ...current.pendingWorldTimeHoursBySegmentId,
        [segment.id]: Number.isFinite(worldTimeHours) ? Number(worldTimeHours) : null,
      },
    });
  },
  getPendingCommitBatch: () => ({
    segments: [...get().pendingSegments],
    participantCharacterIdsBySegmentId: { ...get().pendingParticipantsBySegmentId },
    worldTimeHoursBySegmentId: { ...get().pendingWorldTimeHoursBySegmentId },
  }),
  clearPendingSegments: () => set({ pendingSegments: [], pendingParticipantsBySegmentId: {}, pendingWorldTimeHoursBySegmentId: {} }),
  replaceSegments: async rows => {
    if (get().hydrationError) throw new Error('完整剧情归档校验失败；禁止替换原始档案。');
    if (!get().hydrated) await get().hydrate();
    await switchStoryArchiveGeneration();
    if (rows.length) await appendStoryArchiveSegments(rows);
    await refreshStateFromRepository(set);
  },
  truncateSegments: async length => {
    const current = get();
    if (!current.generationId) throw new Error('完整剧情归档尚未初始化。');
    await get().restoreCursor(current.generationId, length);
  },
  restoreCursor: async (generationId, cursor) => {
    if (get().hydrationError) throw new Error('完整剧情归档校验失败；禁止回滚到未经验证的游标。');
    const manifest = await restoreStoryArchiveCursor(generationId, cursor);
    const snapshot = await getStoryArchiveStateSnapshot();
    set({
      segments: snapshot.recentSegments,
      generationId: manifest.activeGenerationId,
      worldId: manifest.worldId,
      cursor: manifest.cursor,
      pageCount: manifest.pageCount,
      hydrated: true,
    });
  },
  switchToNewGeneration: async worldId => {
    if (get().hydrationError) throw new Error('完整剧情归档校验失败；禁止切换世界归档。');
    if (!get().hydrated) await get().hydrate();
    const manifest = await switchStoryArchiveGeneration(worldId);
    set({ pendingSegments: [], pendingParticipantsBySegmentId: {}, pendingWorldTimeHoursBySegmentId: {} });
    set({
      segments: [], generationId: manifest.activeGenerationId, worldId: manifest.worldId,
      cursor: 0, pageCount: 0, hydrated: true,
    });
  },
  clear: async () => get().switchToNewGeneration(),
}));

export async function hydrateStoryArchiveStore(force = false): Promise<void> {
  await useStoryArchiveStore.getState().hydrate(force);
}
