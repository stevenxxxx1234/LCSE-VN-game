/** Canonical provenance shared by every way a character learns an ability. */
export type LearningSourceKind = 'book' | 'faction_course' | 'faction_technique' | 'initial_grant' | 'mentor' | 'enlightenment' | 'ruin' | 'trade';

export interface LearningSourceRecord {
  id: string;
  kind: LearningSourceKind;
  sourceId: string;
  acquiredAtHours: number;
  actorCharacterId?: string;
  organizationId?: string;
}

const ALLOWED_KINDS = new Set<LearningSourceKind>(['book', 'faction_course', 'faction_technique', 'initial_grant', 'mentor', 'enlightenment', 'ruin', 'trade']);

export function createLearningSourceRecord(input: Omit<LearningSourceRecord, 'id'> & { id?: string }): LearningSourceRecord {
  if (!ALLOWED_KINDS.has(input.kind)) throw new Error('未知学习来源类型。');
  const sourceId = typeof input.sourceId === 'string' ? input.sourceId.trim() : '';
  if (!sourceId || sourceId.length > 160) throw new Error('学习来源 ID 无效。');
  if (!Number.isSafeInteger(input.acquiredAtHours) || input.acquiredAtHours < 0) throw new Error('学习来源时间必须为非负安全整数。');
  for (const [label, value] of [['授予者 ID', input.actorCharacterId], ['组织 ID', input.organizationId]] as const) {
    if (value !== undefined && (typeof value !== 'string' || !value.trim() || value.length > 160)) throw new Error(`${label}无效。`);
  }
  const identity = [input.kind, sourceId, input.actorCharacterId || '', input.organizationId || ''].join(':');
  return { id: input.id?.trim() || identity, kind: input.kind, sourceId, acquiredAtHours: input.acquiredAtHours,
    ...(input.actorCharacterId ? { actorCharacterId: input.actorCharacterId } : {}),
    ...(input.organizationId ? { organizationId: input.organizationId } : {}) };
}

export function normalizeLearningSources(value: unknown): LearningSourceRecord[] {
  if (!Array.isArray(value)) return [];
  const byId = new Map<string, LearningSourceRecord>();
  for (const raw of value.slice(-100)) {
    if (!raw || typeof raw !== 'object') continue;
    try {
      const record = createLearningSourceRecord(raw as Omit<LearningSourceRecord, 'id'> & { id?: string });
      const previous = byId.get(record.id);
      if (!previous) byId.set(record.id, record);
      else if (JSON.stringify(previous) !== JSON.stringify(record)) continue;
    } catch { /* malformed historical provenance is omitted, never trusted */ }
  }
  return [...byId.values()].sort((a, b) => a.acquiredAtHours - b.acquiredAtHours || a.id.localeCompare(b.id)).slice(-50);
}

export function appendLearningSource(
  existing: readonly LearningSourceRecord[] | undefined,
  next: LearningSourceRecord,
): LearningSourceRecord[] {
  const current = normalizeLearningSources(existing);
  const previous = current.find(row => row.id === next.id);
  if (previous) {
    if (JSON.stringify(previous) !== JSON.stringify(next)) throw new Error(`学习来源幂等 ID 冲突：${next.id}`);
    return current;
  }
  return [...current, next].sort((a, b) => a.acquiredAtHours - b.acquiredAtHours || a.id.localeCompare(b.id)).slice(-50);
}

export function compareAbilityMastery(
  current: { tier?: number; potentialTier?: number; qualityTier?: number } | undefined,
  candidate: { tier: number; potentialTier?: number; qualityTier: number },
): number {
  if (!current) return 1;
  // V2 technique books compare their potential rank. Other abilities and all
  // legacy saves retain the original tier comparison.
  const currentTierValue = current.potentialTier ?? current.tier;
  const candidateTierValue = candidate.potentialTier ?? candidate.tier;
  const currentTier = Number.isInteger(currentTierValue) ? currentTierValue! : 0;
  const candidateTier = Number.isInteger(candidateTierValue) ? candidateTierValue! : 0;
  const currentQuality = Number.isInteger(current.qualityTier) ? current.qualityTier! : 0;
  if (candidateTier !== currentTier) return candidateTier > currentTier ? 1 : -1;
  if (candidate.qualityTier !== currentQuality) return candidate.qualityTier > currentQuality ? 1 : -1;
  return 0;
}
