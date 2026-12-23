import type { StorySegment } from '../types';

export const STORY_ARCHIVE_FORMAT = 'vn-simulator-story-archive';
export const STORY_ARCHIVE_SCHEMA_VERSION = 2 as const;
export const STORY_ARCHIVE_CHUNK_SIZE = 16;
export const STORY_ARCHIVE_CACHE_SEGMENTS = 80;
export const MAX_STORY_ARCHIVE_SEGMENTS = 2_000_000;
export const MAX_STORY_ARCHIVE_CHUNK_BYTES = 2 * 1024 * 1024;

export interface StoryArchiveGenerationRecord {
  format: typeof STORY_ARCHIVE_FORMAT;
  schemaVersion: typeof STORY_ARCHIVE_SCHEMA_VERSION;
  generationId: string;
  worldId: string;
  /** Number of scenes visible through this generation, including its immutable parent prefix. */
  cursor: number;
  /** Number of pages owned by this generation only. Parent pages are not copied. */
  pageCount: number;
  baseGenerationId: string | null;
  baseCursor: number;
  status: 'active' | 'sealed';
  createdAt: string;
  updatedAt: string;
}

export interface StoryArchiveManifest {
  format: typeof STORY_ARCHIVE_FORMAT;
  schemaVersion: typeof STORY_ARCHIVE_SCHEMA_VERSION;
  worldId: string;
  activeGenerationId: string;
  cursor: number;
  pageCount: number;
  updatedAt: string;
}

export type StoryArchiveSourceType = 'TRANSACTION' | 'DOMAIN_EVENT' | 'EXTERNAL_SOURCE' | 'AUTHORITATIVE_STATE' | 'PLAYER_INPUT' | 'WORLD_OBSERVATION' | 'NPC_REPORT' | 'AI_HYPOTHESIS' | 'DERIVED_FACT';

export interface StoryArchiveSourceReference {
  sourceType: StoryArchiveSourceType;
  ref: string;
  /** turn scope is causal/audit linkage, not a claim that every sentence is proven by the source. */
  scope: 'segment' | 'turn';
  title?: string;
}

export interface StoryArchiveEntryMetadata {
  generationId: string;
  worldId: string;
  sequence: number;
  pageIndex: number;
  offset: number;
  segmentId: string;
  contentHash: string;
  participantCharacterIds: string[];
  worldTimeHours: number | null;
  turnId: string | null;
  worldVersion: number | null;
  mode: 'story' | 'interaction' | 'cruise' | null;
  sourceTransactionId: string | null;
  /** Optional for v2 backward compatibility; newly written entries always include this field. */
  sourceRefs?: StoryArchiveSourceReference[];
}

export interface StoryArchiveChunkEntry {
  sequence: number;
  segment: StorySegment;
  metadata: StoryArchiveEntryMetadata;
}

export interface StoryArchiveChunk {
  format: typeof STORY_ARCHIVE_FORMAT;
  schemaVersion: typeof STORY_ARCHIVE_SCHEMA_VERSION;
  generationId: string;
  pageIndex: number;
  startSequence: number;
  endSequence: number;
  entries: StoryArchiveChunkEntry[];
  contentHash: string;
}

export interface StoryArchiveEmbeddedPayload {
  mode: 'embedded';
  manifest: StoryArchiveManifest;
  generation: StoryArchiveGenerationRecord;
  pages: StoryArchiveChunk[];
}

export interface StoryArchiveLocalReferencePayload {
  mode: 'local-reference';
  generationId: string;
  worldId: string;
  cursor: number;
  pageCount: number;
}

export type StoryArchiveSavePayload = StoryArchiveEmbeddedPayload | StoryArchiveLocalReferencePayload;

function isRecord(value: unknown): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function stableStoryArchiveStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStoryArchiveStringify).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stableStoryArchiveStringify(record[key])}`).join(',')}}`;
}

/** FNV-1a is an accidental-corruption checksum, not an authenticity signature. */
export function calculateStoryArchiveHash(value: unknown): string {
  const input = stableStoryArchiveStringify(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Minimal stable scene contract shared by storage, export, import and UI stores. */
export function isValidStoryArchiveSegments(value: unknown): value is StorySegment[] {
  if (!Array.isArray(value) || value.length > MAX_STORY_ARCHIVE_SEGMENTS) return false;
  const seenIds = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
    const segment = raw as Record<string, unknown>;
    if (typeof segment.id !== 'string' || !segment.id.trim() || segment.id.length > 256
      || seenIds.has(segment.id)
      || typeof segment.story !== 'string'
      || (segment.choices !== undefined && (!Array.isArray(segment.choices)
        || segment.choices.length > 500 || !segment.choices.every(item => typeof item === 'string')))
      || (segment.interactionChoices !== undefined
        && (!Array.isArray(segment.interactionChoices) || segment.interactionChoices.length > 500
          || !segment.interactionChoices.every(item => typeof item === 'string')))
      || (segment.isInteractionSegment !== undefined && typeof segment.isInteractionSegment !== 'boolean')) return false;
    seenIds.add(segment.id);
  }
  return true;
}

export function normalizeStoryArchiveSegments(value: unknown): StorySegment[] | null {
  if (!isValidStoryArchiveSegments(value)) return null;
  // Keep the exact story payload while excluding session-scoped media URLs.
  return value.map(segment => {
    const { audioUrl: _audioUrl, ...safe } = segment as StorySegment & { audioUrl?: string };
    return JSON.parse(JSON.stringify(safe)) as StorySegment;
  });
}

export function isValidStoryArchiveManifest(value: unknown): value is StoryArchiveManifest {
  if (!isRecord(value) || value.format !== STORY_ARCHIVE_FORMAT || value.schemaVersion !== STORY_ARCHIVE_SCHEMA_VERSION) return false;
  return typeof value.worldId === 'string' && !!value.worldId && value.worldId.length <= 256
    && typeof value.activeGenerationId === 'string' && !!value.activeGenerationId && value.activeGenerationId.length <= 256
    && Number.isSafeInteger(value.cursor) && value.cursor >= 0 && value.cursor <= MAX_STORY_ARCHIVE_SEGMENTS
    && Number.isSafeInteger(value.pageCount) && value.pageCount >= 0
    && typeof value.updatedAt === 'string' && Number.isFinite(Date.parse(value.updatedAt));
}

export function isValidStoryArchiveGeneration(value: unknown): value is StoryArchiveGenerationRecord {
  if (!isRecord(value) || value.format !== STORY_ARCHIVE_FORMAT || value.schemaVersion !== STORY_ARCHIVE_SCHEMA_VERSION) return false;
  return typeof value.generationId === 'string' && !!value.generationId && value.generationId.length <= 256
    && typeof value.worldId === 'string' && !!value.worldId && value.worldId.length <= 256
    && Number.isSafeInteger(value.cursor) && value.cursor >= 0 && value.cursor <= MAX_STORY_ARCHIVE_SEGMENTS
    && Number.isSafeInteger(value.pageCount) && value.pageCount >= 0
    && ((value.baseGenerationId === undefined && value.baseCursor === undefined)
      || ((value.baseGenerationId === null || (typeof value.baseGenerationId === 'string' && !!value.baseGenerationId))
        && Number.isSafeInteger(value.baseCursor) && value.baseCursor >= 0 && value.baseCursor <= value.cursor
        && (value.baseGenerationId === null ? value.baseCursor === 0 : value.baseCursor >= 0)))
    && (value.status === 'active' || value.status === 'sealed')
    && typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt))
    && typeof value.updatedAt === 'string' && Number.isFinite(Date.parse(value.updatedAt));
}

export function isValidStoryArchiveChunk(value: unknown): value is StoryArchiveChunk {
  if (!isRecord(value) || value.format !== STORY_ARCHIVE_FORMAT || value.schemaVersion !== STORY_ARCHIVE_SCHEMA_VERSION
    || typeof value.generationId !== 'string' || !value.generationId
    || !Number.isSafeInteger(value.pageIndex) || value.pageIndex < 0
    || !Number.isSafeInteger(value.startSequence) || value.startSequence < 0
    || !Number.isSafeInteger(value.endSequence) || value.endSequence < value.startSequence
    || !Array.isArray(value.entries) || value.entries.length < 1 || value.entries.length > STORY_ARCHIVE_CHUNK_SIZE
    || typeof value.contentHash !== 'string' || !/^[0-9a-f]{8}$/.test(value.contentHash)) return false;
  if (value.startSequence !== value.entries[0]?.sequence || value.endSequence !== value.entries[value.entries.length - 1]?.sequence) return false;
  for (let index = 0; index < value.entries.length; index += 1) {
    const entry = value.entries[index];
    if (!isRecord(entry) || entry.sequence !== value.startSequence + index || !isRecord(entry.segment)
      || typeof entry.segment.id !== 'string' || !entry.segment.id
      || !isRecord(entry.metadata) || entry.metadata.segmentId !== entry.segment.id
      || entry.metadata.sequence !== entry.sequence || entry.metadata.generationId !== value.generationId
      || entry.metadata.pageIndex !== value.pageIndex || entry.metadata.offset !== index
      || typeof entry.metadata.worldId !== 'string' || !entry.metadata.worldId
      || typeof entry.metadata.contentHash !== 'string' || !/^[0-9a-f]{8}$/.test(entry.metadata.contentHash)
      || calculateStoryArchiveHash(entry.segment) !== entry.metadata.contentHash
      || !Array.isArray(entry.metadata.participantCharacterIds)
      || !entry.metadata.participantCharacterIds.every((id: unknown) => typeof id === 'string' && !!id && id.length <= 256)
      || new Set(entry.metadata.participantCharacterIds).size !== entry.metadata.participantCharacterIds.length
      || !(entry.metadata.worldTimeHours === null || (typeof entry.metadata.worldTimeHours === 'number' && Number.isFinite(entry.metadata.worldTimeHours)))
      || !(entry.metadata.turnId === null || (typeof entry.metadata.turnId === 'string' && entry.metadata.turnId.length <= 256))
      || !(entry.metadata.sourceTransactionId === null || (typeof entry.metadata.sourceTransactionId === 'string' && entry.metadata.sourceTransactionId.length <= 256))
      || !(entry.metadata.worldVersion === null || (Number.isSafeInteger(entry.metadata.worldVersion) && entry.metadata.worldVersion >= 0))
      || !(entry.metadata.mode === null || ['story', 'interaction', 'cruise'].includes(entry.metadata.mode))
      || (entry.metadata.sourceRefs !== undefined && (!Array.isArray(entry.metadata.sourceRefs) || entry.metadata.sourceRefs.length > 64
        || !entry.metadata.sourceRefs.every((source: unknown) => isRecord(source)
          && ['TRANSACTION', 'DOMAIN_EVENT', 'EXTERNAL_SOURCE', 'AUTHORITATIVE_STATE', 'PLAYER_INPUT', 'WORLD_OBSERVATION', 'NPC_REPORT', 'AI_HYPOTHESIS', 'DERIVED_FACT'].includes(source.sourceType)
          && typeof source.ref === 'string' && !!source.ref.trim() && source.ref.length <= 2048
          && (source.scope === 'segment' || source.scope === 'turn')
          && (source.title === undefined || (typeof source.title === 'string' && source.title.length <= 256)))))) return false;
  }
  return calculateStoryArchiveHash(value.entries) === value.contentHash;
}

export function isValidStoryArchiveEmbeddedPayload(value: unknown): value is StoryArchiveEmbeddedPayload {
  if (!isRecord(value) || value.mode !== 'embedded' || !isValidStoryArchiveManifest(value.manifest)
    || !isValidStoryArchiveGeneration(value.generation) || !Array.isArray(value.pages)) return false;
  const manifest = value.manifest;
  const generation = value.generation;
  if (manifest.activeGenerationId !== generation.generationId || manifest.worldId !== generation.worldId
    || manifest.cursor !== generation.cursor || manifest.pageCount !== generation.pageCount
    || value.pages.length !== generation.pageCount
    || (generation.baseGenerationId !== undefined && generation.baseGenerationId !== null)
    || (generation.baseCursor !== undefined && generation.baseCursor !== 0)) return false;
  let expectedSequence = 0;
  const seenIds = new Set<string>();
  for (let pageIndex = 0; pageIndex < value.pages.length; pageIndex += 1) {
    const page = value.pages[pageIndex];
    if (!isValidStoryArchiveChunk(page) || page.generationId !== generation.generationId || page.pageIndex !== pageIndex
      || page.startSequence !== expectedSequence) return false;
    for (const entry of page.entries) {
      if (seenIds.has(entry.segment.id)) return false;
      seenIds.add(entry.segment.id);
    }
    expectedSequence = page.endSequence + 1;
  }
  return expectedSequence === generation.cursor;
}

export function isValidStoryArchiveLocalReference(value: unknown): value is StoryArchiveLocalReferencePayload {
  return isRecord(value) && value.mode === 'local-reference'
    && typeof value.generationId === 'string' && !!value.generationId
    && typeof value.worldId === 'string' && !!value.worldId
    && Number.isSafeInteger(value.cursor) && value.cursor >= 0 && value.cursor <= MAX_STORY_ARCHIVE_SEGMENTS
    && Number.isSafeInteger(value.pageCount) && value.pageCount >= 0;
}

export function createStoryArchiveLocalReference(manifest: StoryArchiveManifest): StoryArchiveLocalReferencePayload {
  return { mode: 'local-reference', generationId: manifest.activeGenerationId, worldId: manifest.worldId, cursor: manifest.cursor, pageCount: manifest.pageCount };
}
