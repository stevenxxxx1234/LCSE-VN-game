import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { idbStorage } from '../services/persistentStorage';
import { getInitialAffinityBonusFromRelationTypes } from '../domain/relationshipBonusRules';

/** OPT-PLAN-V2.0 §D2 RelationEdge SSOT */
export type RelationEdge = {
  id: string;
  a: string;
  b: string;
  tags: string[];
  aToB: number;
  bToA: number;
  met: boolean;
  sources: string[];
};

function edgeId(a: string, b: string) {
  return [a, b].sort().join('::');
}

function stripLegacyTrackMetadata(edge: any): RelationEdge {
  const { aToBTrack: _legacyA, bToATrack: _legacyB, ...shared } = edge || {};
  return shared as RelationEdge;
}

function migrateRelationState(persistedState: unknown): RelationState {
  const state = (persistedState && typeof persistedState === 'object' ? persistedState : {}) as Partial<RelationState>;
  const sourceEdges = state.edges && typeof state.edges === 'object' ? state.edges : {};
  const edges: Record<string, RelationEdge> = {};
  for (const [key, edge] of Object.entries(sourceEdges)) edges[key] = stripLegacyTrackMetadata(edge);
  return { ...state, edges } as RelationState;
}

function bonusFromTags(tags: string[]): number {
  return getInitialAffinityBonusFromRelationTypes(tags);
}

interface RelationState {
  edges: Record<string, RelationEdge>;
  upsertEdge: (a: string, b: string, partial?: Partial<RelationEdge>) => RelationEdge;
  setTags: (a: string, b: string, tags: string[]) => void;
  setAffinity: (from: string, to: string, value: number) => void;
  /** Update one projected affinity direction without upgrading an existing met=false edge. */
  setAffinityProjection: (from: string, to: string, value: number) => void;
  removeEdge: (a: string, b: string) => void;
  getEdge: (a: string, b: string) => RelationEdge | undefined;
  listFor: (name: string) => RelationEdge[];
  /** 从角色 affinities/relationships 重建（旧档迁移） */
  migrateFromCharacters: (chars: { name: string; affinities?: { targetName: string; affinityValue: number }[]; relationships?: { with: string; type: string }[] }[]) => void;
  reset: () => void;
}

export const useRelationStore = create<RelationState>()(
  persist(
    (set, get) => ({
      edges: {},

      upsertEdge: (a, b, partial) => {
        if (!a || !b || a === b) throw new Error('invalid edge');
        const id = edgeId(a, b);
        const prev = get().edges[id];
        const tags = partial?.tags ?? prev?.tags ?? [];
        const bonus = bonusFromTags(tags);
        const next: RelationEdge = {
          id,
          a: id.startsWith(a + '::') || a < b ? a : a,
          b: a === (id.split('::')[0]) ? b : b,
          tags,
          aToB: partial?.aToB ?? prev?.aToB ?? bonus,
          bToA: partial?.bToA ?? prev?.bToA ?? bonus,
          met: partial?.met ?? prev?.met ?? true,
          sources: partial?.sources ?? prev?.sources ?? ['manual'],
        };
        // normalize a/b as sorted for stable id but keep directed values by name
        const [x, y] = [a, b].sort();
        const ordered: RelationEdge = {
          ...next,
          a: x,
          b: y,
          aToB: a === x ? (partial?.aToB ?? prev?.aToB ?? (a === x ? bonus : prev?.bToA) ?? bonus) : (partial?.bToA ?? prev?.bToA ?? bonus),
          bToA: b === y && a === x ? (partial?.bToA ?? prev?.bToA ?? bonus) : (a === y ? (partial?.aToB ?? prev?.aToB ?? bonus) : (partial?.bToA ?? prev?.bToA ?? bonus)),
        };
        // simpler directed store by sorted endpoints:
        const aToB = a === x ? (partial && 'aToB' in (partial as any) ? partial.aToB! : (prev?.aToB ?? bonus)) : (partial && 'aToB' in (partial as any) ? partial.aToB! : (prev?.bToA ?? bonus));
        // Actually keep explicit from/to API in setAffinity; here just merge tags/met
        const edge: RelationEdge = {
          id,
          a: x,
          b: y,
          tags: [...new Set(tags.filter(Boolean))],
          aToB: prev?.aToB ?? 0,
          bToA: prev?.bToA ?? 0,
          met: partial?.met ?? prev?.met ?? true,
          sources: [...new Set([...(prev?.sources || []), ...(partial?.sources || ['manual'])])],
        };
        if (partial?.aToB !== undefined && a === x) edge.aToB = partial.aToB;
        if (partial?.aToB !== undefined && a === y) edge.bToA = partial.aToB;
        if (partial?.bToA !== undefined && b === y && a === x) edge.bToA = partial.bToA;
        if (tags.length && !prev) {
          const bon = bonusFromTags(tags);
          edge.aToB = Math.max(edge.aToB, bon);
          edge.bToA = Math.max(edge.bToA, bon);
        }
        set(s => ({ edges: { ...s.edges, [id]: edge } }));
        return edge;
      },

      setTags: (a, b, tags) => {
        get().upsertEdge(a, b, { tags, met: true, sources: ['tags'] });
        const id = edgeId(a, b);
        const e = get().edges[id];
        const bon = bonusFromTags(tags);
        if (e) {
          set(s => ({
            edges: {
              ...s.edges,
              [id]: {
                ...e,
                tags: [...new Set(tags.filter(Boolean))],
                aToB: Math.max(e.aToB, bon),
                bToA: Math.max(e.bToA, bon),
                met: true,
              },
            },
          }));
        }
      },

      setAffinity: (from, to, value) => {
        const id = edgeId(from, to);
        const [x, y] = [from, to].sort();
        const prev = get().edges[id] || {
          id, a: x, b: y, tags: [], aToB: 0, bToA: 0, met: true, sources: ['affinity'],
        };
        const v = Math.max(-100, Math.min(100, value));
        const next = {
          ...stripLegacyTrackMetadata(prev),
          met: true,
          aToB: from === x ? v : prev.aToB,
          bToA: from === y ? v : prev.bToA,
        };
        // if from is x, aToB = v; if from is y, bToA = v
        if (from === next.a) next.aToB = v;
        else next.bToA = v;
        set(s => ({ edges: { ...s.edges, [id]: next } }));
      },

      setAffinityProjection: (from, to, value) => {
        if (!from || !to || from === to || !Number.isFinite(value)) throw new Error('invalid affinity projection');
        const id = edgeId(from, to);
        const [x, y] = [from, to].sort();
        const prev = get().edges[id] || {
          id, a: x, b: y, tags: [], aToB: 0, bToA: 0, met: true, sources: ['affinity-projection'],
        };
        const v = Math.max(-100, Math.min(100, value));
        const next: RelationEdge = {
          ...stripLegacyTrackMetadata(prev),
          id, a: x, b: y,
          aToB: from === x ? v : prev.aToB,
          bToA: from === y ? v : prev.bToA,
        };
        // Unlike setAffinity (an explicit relationship action), a projection
        // updates only its numeric direction and preserves an existing met flag.
        set(s => ({ edges: { ...s.edges, [id]: next } }));
      },

      removeEdge: (a, b) => {
        const id = edgeId(a, b);
        set(s => {
          const { [id]: _, ...rest } = s.edges;
          return { edges: rest };
        });
      },

      getEdge: (a, b) => get().edges[edgeId(a, b)],

      listFor: (name) => Object.values(get().edges).filter(e => e.met && (e.a === name || e.b === name)),

      migrateFromCharacters: (chars) => {
        const edges: Record<string, RelationEdge> = Object.fromEntries(Object.entries(get().edges).map(([key, edge]) => [key, stripLegacyTrackMetadata(edge)]));
        for (const c of chars) {
          for (const aff of c.affinities || []) {
            if (!aff.targetName || aff.targetName === c.name) continue;
            const id = edgeId(c.name, aff.targetName);
            const [x, y] = [c.name, aff.targetName].sort();
            const prev = edges[id] || { id, a: x, b: y, tags: [], aToB: 0, bToA: 0, met: true, sources: ['migrate'] };
            if (c.name === x) prev.aToB = aff.affinityValue;
            else prev.bToA = aff.affinityValue;
            prev.met = true;
            edges[id] = prev;
          }
          for (const rel of c.relationships || []) {
            if (!rel.with) continue;
            const id = edgeId(c.name, rel.with);
            const [x, y] = [c.name, rel.with].sort();
            const prev = edges[id] || { id, a: x, b: y, tags: [], aToB: 0, bToA: 0, met: true, sources: ['migrate'] };
            if (rel.type && !prev.tags.includes(rel.type)) prev.tags.push(rel.type);
            prev.met = true;
            edges[id] = prev;
          }
        }
        set({ edges });
      },

      reset: () => set({ edges: {} }),
    }),
    { name: 'visualNovelRelationEdges_v18', version: 1, migrate: migrateRelationState, storage: createJSONStorage(() => idbStorage) }
  )
);

/** 读取 from→to 好感 */
export function getDirectedAffinity(from: string, to: string): number {
  const e = useRelationStore.getState().getEdge(from, to);
  if (!e) return 0;
  return from === e.a ? e.aToB : e.bToA;
}
