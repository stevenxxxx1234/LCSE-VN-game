/** Resolve an IndexedDB key and its optional legacy localStorage mirror safely. */
export function resolveStoredValue(
  indexedValue: string | null,
  tombstoned: boolean,
  legacyMirrorValue: string | null,
): string | null {
  if (tombstoned) return null;
  return indexedValue !== null ? indexedValue : legacyMirrorValue;
}

const LEGACY_STORY_ARCHIVE_KEY = 'visualNovelStoryArchive_v1';

/**
 * Older IndexedDB snapshots can contain the pre-v2 Zustand archive envelope as
 * a structured-clone object, even though the current async storage contract is
 * string-based. Serialize only this explicitly supported v1 shape; never coerce
 * arbitrary objects (or journals/save bundles) into JSON strings.
 */
export function serializeLegacyStoryArchiveStoredObject(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const envelope = value as Record<string, unknown>;
  if (envelope.format !== undefined || envelope.schemaVersion !== undefined
    || (envelope.version !== undefined && envelope.version !== 1)) return null;
  const state = envelope.state && typeof envelope.state === 'object' && !Array.isArray(envelope.state)
    ? envelope.state as Record<string, unknown> : envelope;
  if (!Array.isArray(state.segments)) return null;
  try { return JSON.stringify(value); }
  catch { return null; }
}

/** IDB-only records never fall back to a legacy localStorage mirror. */
export function resolveIdbOnlyStoredValue(
  key: string,
  indexedValue: unknown,
  tombstoned: boolean,
): string | null {
  if (tombstoned) return null;
  if (indexedValue === null || indexedValue === undefined) return null;
  if (typeof indexedValue === 'string') return indexedValue;
  if (key === LEGACY_STORY_ARCHIVE_KEY) {
    const legacyArchive = serializeLegacyStoryArchiveStoredObject(indexedValue);
    if (legacyArchive !== null) return legacyArchive;
  }
  throw new Error(`IndexedDB 权威记录类型无效：${key}；原始记录保持不变，启动被阻止。`);
}
