import type { StorySegment } from '../types';
import { collectTechniqueDefinitionReferences, type TechniqueDefinitionReference } from '../domain/techniqueLibraryRules';
import { idbStorage, idbWriteManyAtomic, idbDeleteManyUnmirrored, idbCompareAndWriteManyAtomic, idbListKeysWithPrefix, idbListKeysInRange, idbGetMany } from './persistentStorage';
import {
  STORY_ARCHIVE_CACHE_SEGMENTS,
  STORY_ARCHIVE_CHUNK_SIZE,
  STORY_ARCHIVE_FORMAT,
  STORY_ARCHIVE_SCHEMA_VERSION,
  MAX_STORY_ARCHIVE_CHUNK_BYTES,
  MAX_STORY_ARCHIVE_SEGMENTS,
  calculateStoryArchiveHash,
  normalizeStoryArchiveSegments,
  isValidStoryArchiveChunk,
  isValidStoryArchiveEmbeddedPayload,
  isValidStoryArchiveGeneration,
  isValidStoryArchiveManifest,
  type StoryArchiveChunk,
  type StoryArchiveChunkEntry,
  type StoryArchiveEmbeddedPayload,
  type StoryArchiveEntryMetadata,
  type StoryArchiveGenerationRecord,
  type StoryArchiveManifest,
  type StoryArchiveSavePayload,
  type StoryArchiveLocalReferencePayload,
  type StoryArchiveSourceReference,
  type StoryArchiveSourceType,
} from '../domain/storyArchiveRules';

export const STORY_ARCHIVE_STORAGE_KEY = 'visualNovelStoryArchive_v1';
export const STORY_ARCHIVE_V2_PREFIX = 'visualNovelStoryArchiveV2';
export const STORY_ARCHIVE_MANIFEST_KEY = STORY_ARCHIVE_STORAGE_KEY;
export const STORY_ARCHIVE_GENERATION_PREFIX = `${STORY_ARCHIVE_V2_PREFIX}:generation:`;
export const STORY_ARCHIVE_PAGE_PREFIX = `${STORY_ARCHIVE_V2_PREFIX}:page:`;
export const STORY_ARCHIVE_SEGMENT_INDEX_PREFIX = `${STORY_ARCHIVE_V2_PREFIX}:segment:`;
export const STORY_ARCHIVE_SEQUENCE_INDEX_PREFIX = `${STORY_ARCHIVE_V2_PREFIX}:sequence:`;
export const STORY_ARCHIVE_PARTICIPANT_INDEX_PREFIX = `${STORY_ARCHIVE_V2_PREFIX}:participant:`;
export const STORY_ARCHIVE_TIME_INDEX_PREFIX = `${STORY_ARCHIVE_V2_PREFIX}:time:`;
export const STORY_ARCHIVE_SOURCE_INDEX_PREFIX = `${STORY_ARCHIVE_V2_PREFIX}:source:`;

const MAX_GENERATION_ANCESTRY = 256;
const COMPACT_GENERATION_ANCESTRY_AT = 128;

export interface StoryArchiveAppendContext {
  participantCharacterIds?: string[];
  participantCharacterIdsBySegmentId?: Record<string, string[]>;
  worldTimeHours?: number;
  worldTimeHoursBySegmentId?: Record<string, number | null>;
  sourceRefs?: StoryArchiveSourceReference[];
  sourceRefsBySegmentId?: Record<string, StoryArchiveSourceReference[]>;
  turnId?: string;
  worldVersion?: number;
  mode?: 'story' | 'interaction' | 'cruise';
  sourceTransactionId?: string;
}

export interface StoryArchiveStateSnapshot {
  manifest: StoryArchiveManifest;
  recentSegments: StorySegment[];
}

export interface PreparedStoryArchiveSnapshot {
  reference: StoryArchiveLocalReferencePayload;
  manifest: StoryArchiveManifest;
  storageWrites: Record<string, string | null>;
}

export interface PreparedStoryArchiveActivation {
  manifest: StoryArchiveManifest;
  /** Raw active pointer observed before preparation; final commit must CAS against it. */
  expectedManifestRaw: string | null;
  storageWrites: Record<string, string | null>;
}

export interface StoryArchiveEvidenceEntry {
  segment: StorySegment;
  metadata: StoryArchiveEntryMetadata;
}

function createId(prefix: string): string {
  return `${prefix}_${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`}`;
}

function encodeKeyPart(value: string): string {
  return encodeURIComponent(value);
}

function padded(value: number): string {
  return String(value).padStart(12, '0');
}

function generationKey(generationId: string): string { return `${STORY_ARCHIVE_GENERATION_PREFIX}${generationId}`; }
function pageKey(generationId: string, pageIndex: number): string { return `${STORY_ARCHIVE_PAGE_PREFIX}${generationId}:${padded(pageIndex)}`; }
function pageKeyPrefix(generationId: string): string { return `${STORY_ARCHIVE_PAGE_PREFIX}${generationId}:`; }
function segmentIndexPrefix(generationId: string): string { return `${STORY_ARCHIVE_SEGMENT_INDEX_PREFIX}${generationId}:`; }
function segmentIndexKey(generationId: string, segmentId: string): string { return `${segmentIndexPrefix(generationId)}${encodeKeyPart(segmentId)}`; }
function sequenceIndexPrefix(generationId: string): string { return `${STORY_ARCHIVE_SEQUENCE_INDEX_PREFIX}${generationId}:`; }
function sequenceIndexKey(generationId: string, sequence: number): string { return `${sequenceIndexPrefix(generationId)}${padded(sequence)}`; }
function participantIndexPrefix(generationId: string, characterId: string): string { return `${STORY_ARCHIVE_PARTICIPANT_INDEX_PREFIX}${generationId}:${encodeKeyPart(characterId)}:`; }
function participantIndexKey(generationId: string, characterId: string, sequence: number): string { return `${participantIndexPrefix(generationId, characterId)}${padded(sequence)}`; }
function participantGenerationPrefix(generationId: string): string { return `${STORY_ARCHIVE_PARTICIPANT_INDEX_PREFIX}${generationId}:`; }
function timeIndexPrefix(generationId: string): string { return `${STORY_ARCHIVE_TIME_INDEX_PREFIX}${generationId}:`; }
function timeIndexKey(generationId: string, worldTime: number, sequence: number): string {
  const sortableTime = Math.max(0, Math.floor((worldTime + 1_000_000_000) * 1_000_000));
  return `${timeIndexPrefix(generationId)}${padded(sortableTime)}:${padded(sequence)}`;
}
function timeIndexGenerationPrefix(generationId: string): string { return timeIndexPrefix(generationId); }
function sourceIndexPrefix(generationId: string, sourceType: StoryArchiveSourceType, ref: string): string {
  return `${STORY_ARCHIVE_SOURCE_INDEX_PREFIX}${generationId}:${encodeURIComponent(sourceType)}:${encodeURIComponent(ref)}:`;
}
function sourceIndexKey(generationId: string, source: StoryArchiveSourceReference, sequence: number): string {
  return `${sourceIndexPrefix(generationId, source.sourceType, source.ref)}${padded(sequence)}`;
}

function serializeManifest(manifest: StoryArchiveManifest): string { return JSON.stringify(manifest); }

function createManifest(generation: StoryArchiveGenerationRecord): StoryArchiveManifest {
  return {
    format: STORY_ARCHIVE_FORMAT,
    schemaVersion: STORY_ARCHIVE_SCHEMA_VERSION,
    worldId: generation.worldId,
    activeGenerationId: generation.generationId,
    cursor: generation.cursor,
    pageCount: generation.pageCount,
    updatedAt: new Date().toISOString(),
  };
}

function createGeneration(
  worldId = createId('world'),
  base?: { generationId: string; cursor: number },
  status: 'active' | 'sealed' = 'active',
): StoryArchiveGenerationRecord {
  const now = new Date().toISOString();
  const baseCursor = base?.cursor ?? 0;
  return {
    format: STORY_ARCHIVE_FORMAT,
    schemaVersion: STORY_ARCHIVE_SCHEMA_VERSION,
    generationId: createId('archive'),
    worldId,
    cursor: baseCursor,
    pageCount: 0,
    baseGenerationId: base?.generationId ?? null,
    baseCursor,
    status,
    createdAt: now,
    updatedAt: now,
  };
}

async function readRaw(key: string): Promise<string | null> {
  return idbStorage.getItem(key);
}

async function readJson<T>(key: string): Promise<T | null> {
  const raw = await readRaw(key);
  if (raw === null) return null;
  try { return JSON.parse(raw) as T; }
  catch { throw new Error(`完整剧情归档索引损坏：${key} 不是有效 JSON。`); }
}

function normalizeLegacyArchive(raw: unknown): StorySegment[] | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const envelope = raw as Record<string, any>;
  // Only migrate the explicitly known v1 Zustand envelope (or the original
  // unversioned {segments:[...]} form). A failed v2 manifest must never fall
  // through here: treating a future schema as legacy could silently seed a
  // partial/empty transcript and replace the only authoritative manifest.
  if (envelope.format !== undefined || envelope.schemaVersion !== undefined) return null;
  if (envelope.version !== undefined && envelope.version !== 1) return null;
  const state = envelope.state && typeof envelope.state === 'object' && !Array.isArray(envelope.state)
    ? envelope.state : envelope;
  if (!Object.prototype.hasOwnProperty.call(state, 'segments')) return null;
  return normalizeStoryArchiveSegments(state.segments);
}

function createEntry(
  segment: StorySegment,
  generation: StoryArchiveGenerationRecord,
  sequence: number,
  pageIndex: number,
  offset: number,
  context: StoryArchiveAppendContext,
): StoryArchiveChunkEntry {
  const participantIds = context.participantCharacterIdsBySegmentId?.[segment.id]
    || context.participantCharacterIds || [];
  const uniqueParticipants = [...new Set(participantIds.filter(id => typeof id === 'string' && id.trim()))].sort();
  const sceneTime = context.worldTimeHoursBySegmentId?.[segment.id];
  const worldTimeHours = Number.isFinite(sceneTime) ? Number(sceneTime)
    : Number.isFinite(context.worldTimeHours) ? Number(context.worldTimeHours) : null;
  const providedSources = [
    ...(context.sourceRefs || []),
    ...(context.sourceRefsBySegmentId?.[segment.id] || []),
  ];
  const externalSources: StoryArchiveSourceReference[] = (segment.groundingChunks || []).flatMap(chunk => {
    const uri = chunk?.web?.uri;
    if (typeof uri !== 'string' || !uri.trim() || uri.length > 4096) return [];
    try {
      const parsed = new URL(uri);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return [];
      parsed.username = '';
      parsed.password = '';
      parsed.hash = '';
      for (const key of [...parsed.searchParams.keys()]) {
        if (/token|key|secret|auth|password|credential/i.test(key)) parsed.searchParams.delete(key);
      }
      return [{ sourceType: 'EXTERNAL_SOURCE' as const, ref: parsed.toString().slice(0, 2048), scope: 'segment' as const,
        ...(typeof chunk?.web?.title === 'string' ? { title: chunk.web.title.slice(0, 256) } : {}) }];
    } catch { return []; }
  });
  const sourceMap = new Map<string, StoryArchiveSourceReference>();
  for (const source of [...providedSources, ...externalSources]) {
    if (!source || typeof source.ref !== 'string' || !source.ref.trim() || source.ref.length > 2048
      || !['TRANSACTION', 'DOMAIN_EVENT', 'EXTERNAL_SOURCE', 'AUTHORITATIVE_STATE', 'PLAYER_INPUT', 'WORLD_OBSERVATION', 'NPC_REPORT', 'AI_HYPOTHESIS', 'DERIVED_FACT'].includes(source.sourceType)
      || (source.scope !== 'segment' && source.scope !== 'turn')) continue;
    const normalized: StoryArchiveSourceReference = {
      sourceType: source.sourceType, ref: source.ref.trim(), scope: source.scope,
      ...(typeof source.title === 'string' ? { title: source.title.slice(0, 256) } : {}),
    };
    sourceMap.set(`${normalized.sourceType}:${normalized.scope}:${normalized.ref}`, normalized);
    if (sourceMap.size >= 64) break;
  }
  const sourceRefs = [...sourceMap.values()];
  const metadata: StoryArchiveEntryMetadata = {
    generationId: generation.generationId,
    worldId: generation.worldId,
    sequence,
    pageIndex,
    offset,
    segmentId: segment.id,
    contentHash: calculateStoryArchiveHash(segment),
    participantCharacterIds: uniqueParticipants,
    worldTimeHours,
    turnId: context.turnId || null,
    worldVersion: Number.isSafeInteger(context.worldVersion) ? Number(context.worldVersion) : null,
    mode: context.mode || null,
    sourceTransactionId: context.sourceTransactionId || context.turnId || null,
    sourceRefs,
  };
  return { sequence, segment, metadata };
}

function createChunk(generationId: string, pageIndex: number, entries: StoryArchiveChunkEntry[]): StoryArchiveChunk {
  const chunkBase: Omit<StoryArchiveChunk, 'contentHash'> = {
    format: STORY_ARCHIVE_FORMAT,
    schemaVersion: STORY_ARCHIVE_SCHEMA_VERSION,
    generationId,
    pageIndex,
    startSequence: entries[0].sequence,
    endSequence: entries[entries.length - 1].sequence,
    entries,
  };
  return { ...chunkBase, contentHash: calculateStoryArchiveHash(entries) };
}

function addEntryIndexWrites(writes: Record<string, string | null>, entry: StoryArchiveChunkEntry): void {
  const { metadata, segment } = entry;
  writes[segmentIndexKey(metadata.generationId, segment.id)] = JSON.stringify(metadata);
  writes[sequenceIndexKey(metadata.generationId, entry.sequence)] = `${metadata.pageIndex}:${metadata.offset}`;
  for (const participantId of metadata.participantCharacterIds) {
    writes[participantIndexKey(metadata.generationId, participantId, entry.sequence)] = segment.id;
  }
  if (metadata.worldTimeHours !== null) {
    writes[timeIndexKey(metadata.generationId, metadata.worldTimeHours, entry.sequence)] = segment.id;
  }
  for (const source of metadata.sourceRefs || []) {
    writes[sourceIndexKey(metadata.generationId, source, entry.sequence)] = segment.id;
  }
}

async function loadGeneration(generationId: string): Promise<StoryArchiveGenerationRecord> {
  const raw = await readJson<unknown>(generationKey(generationId));
  if (!isValidStoryArchiveGeneration(raw) || raw.generationId !== generationId) throw new Error(`完整剧情归档 generation ${generationId} 缺失或结构损坏。`);
  const legacy = (raw as any).baseGenerationId === undefined && (raw as any).baseCursor === undefined;
  if (!legacy) return raw;
  // Compatibility migration for archive v2 records produced by the previous
  // candidate: those generations were roots, but did not persist explicit ancestry.
  const upgraded: StoryArchiveGenerationRecord = { ...raw, baseGenerationId: null, baseCursor: 0 };
  const writes: Record<string, string | null> = { [generationKey(generationId)]: JSON.stringify(upgraded) };
  for (let pageIndex = 0; pageIndex < upgraded.pageCount; pageIndex += 1) {
    const page = await loadChunk(generationId, pageIndex);
    for (const entry of page.entries) writes[sequenceIndexKey(generationId, entry.sequence)] = `${pageIndex}:${entry.metadata.offset}`;
  }
  await idbWriteManyAtomic(writes);
  return upgraded;
}

async function loadChunk(generationId: string, pageIndex: number): Promise<StoryArchiveChunk> {
  const raw = await readJson<unknown>(pageKey(generationId, pageIndex));
  if (!isValidStoryArchiveChunk(raw) || raw.generationId !== generationId || raw.pageIndex !== pageIndex) {
    throw new Error(`完整剧情归档第 ${pageIndex + 1} 页缺失、校验失败或与 generation 不匹配。`);
  }
  return raw;
}

async function getGenerationAncestry(generationId: string): Promise<StoryArchiveGenerationRecord[]> {
  const result: StoryArchiveGenerationRecord[] = [];
  const seen = new Set<string>();
  let currentId: string | null = generationId;
  while (currentId) {
    if (seen.has(currentId)) throw new Error('完整剧情归档 generation 继承关系存在循环，启动已阻止。');
    if (result.length >= MAX_GENERATION_ANCESTRY) throw new Error('完整剧情归档 generation 继承链过深，需先执行归档压缩恢复。');
    seen.add(currentId);
    const current = await loadGeneration(currentId);
    result.push(current);
    currentId = current.baseGenerationId;
  }
  return result;
}

async function verifyGenerationIndex(manifest: StoryArchiveManifest, generation: StoryArchiveGenerationRecord): Promise<void> {
  const localCount = generation.cursor - generation.baseCursor;
  if (manifest.activeGenerationId !== generation.generationId || manifest.worldId !== generation.worldId
    || manifest.cursor !== generation.cursor || manifest.pageCount !== generation.pageCount
    || generation.status !== 'active'
    || localCount < 0 || (localCount === 0) !== (generation.pageCount === 0)
    // Appends are immutable: each append batch creates a new page rather than
    // rewriting a partially filled tail. Therefore pageCount is between the
    // minimum possible number of full pages and the number of appended scenes.
    || generation.pageCount < Math.ceil(localCount / STORY_ARCHIVE_CHUNK_SIZE)
    || generation.pageCount > localCount) {
    throw new Error('完整剧情归档 manifest 与 generation 游标不一致；启动已阻止，避免覆盖历史。');
  }
  // Do not scan every historical page/index during each turn or startup. Validate
  // the current tail in O(1); older immutable pages are fully hashed when paged in.
  if (localCount > 0) {
    const lastPageIndex = generation.pageCount - 1;
    const lastPage = await loadChunk(generation.generationId, lastPageIndex);
    if (lastPage.endSequence !== generation.cursor - 1
      || lastPage.startSequence < generation.baseCursor
      || lastPage.entries.length < 1
      || lastPage.entries.length > STORY_ARCHIVE_CHUNK_SIZE) {
      throw new Error('完整剧情归档末页序列与 Generation 游标不一致。');
    }
    const firstPointer = await readRaw(sequenceIndexKey(generation.generationId, lastPage.startSequence));
    const finalPointer = await readRaw(sequenceIndexKey(generation.generationId, lastPage.endSequence));
    if (firstPointer !== `${lastPageIndex}:0`
      || finalPointer !== `${lastPageIndex}:${lastPage.entries.length - 1}`) {
      throw new Error('完整剧情归档末页序号索引不匹配。');
    }
  }
  const ancestry = await getGenerationAncestry(generation.generationId);
  for (let index = 0; index < ancestry.length - 1; index += 1) {
    const child = ancestry[index];
    const parent = ancestry[index + 1];
    if (child.worldId !== parent.worldId || child.baseCursor > parent.cursor || child.cursor < child.baseCursor) {
      throw new Error(`完整剧情归档 generation ${child.generationId} 的父代游标或世界身份无效。`);
    }
  }
}

/** Write one immutable page and its secondary indexes in bounded transactions. */
async function stageArchivePage(
  generationId: string,
  pageIndex: number,
  entries: StoryArchiveChunkEntry[],
  purpose: string,
): Promise<void> {
  const chunk = createChunk(generationId, pageIndex, entries);
  const encoded = JSON.stringify(chunk);
  if (new TextEncoder().encode(encoded).byteLength > MAX_STORY_ARCHIVE_CHUNK_BYTES) {
    throw new Error(`${purpose}第 ${pageIndex + 1} 页超过安全页容量。`);
  }
  await idbWriteManyAtomic({ [pageKey(generationId, pageIndex)]: encoded });
  const indexWrites: Record<string, string | null> = {};
  for (const entry of entries) addEntryIndexWrites(indexWrites, entry);
  const indexRows = Object.entries(indexWrites);
  for (let offset = 0; offset < indexRows.length; offset += 500) {
    await idbWriteManyAtomic(Object.fromEntries(indexRows.slice(offset, offset + 500)));
  }

  // Prove the persisted page and sequence/scene indexes are readable before
  // allowing a final manifest CAS to make this generation active.
  const readback = await getStoryArchivePageEntries(generationId, entries[0].sequence, entries.length);
  if (readback.length !== entries.length || readback.some((row, index) =>
    row.segment.id !== entries[index].segment.id || row.metadata.contentHash !== entries[index].metadata.contentHash)) {
    throw new Error(`${purpose}第 ${pageIndex + 1} 页落盘回读不一致。`);
  }
}

async function migrateLegacyArchiveInStages(currentRaw: string, segments: StorySegment[]): Promise<StoryArchiveManifest> {
  const generation = createGeneration();
  generation.cursor = segments.length;
  generation.pageCount = Math.ceil(segments.length / STORY_ARCHIVE_CHUNK_SIZE);
  generation.status = 'sealed';
  generation.updatedAt = new Date().toISOString();
  try {
    // The legacy single-array manifest remains the active pointer until every
    // page and index has been durably staged and read back.
    await idbWriteManyAtomic({ [generationKey(generation.generationId)]: JSON.stringify(generation) });
    for (let offset = 0, pageIndex = 0; offset < segments.length; offset += STORY_ARCHIVE_CHUNK_SIZE, pageIndex += 1) {
      const batch = segments.slice(offset, offset + STORY_ARCHIVE_CHUNK_SIZE);
      const entries = batch.map((segment, localOffset) => createEntry(segment, generation, offset + localOffset, pageIndex, localOffset, {}));
      await stageArchivePage(generation.generationId, pageIndex, entries, '旧版历史迁移');
    }
    const activeGeneration: StoryArchiveGenerationRecord = { ...generation, status: 'active', updatedAt: new Date().toISOString() };
    const manifest = createManifest(activeGeneration);
    await idbCompareAndWriteManyAtomic({ [STORY_ARCHIVE_MANIFEST_KEY]: currentRaw }, {
      [generationKey(activeGeneration.generationId)]: JSON.stringify(activeGeneration),
      [STORY_ARCHIVE_MANIFEST_KEY]: serializeManifest(manifest),
    });
    return manifest;
  } catch (error) {
    try { await discardUnpublishedGeneration(generation.generationId); }
    catch (cleanupError) {
      const primary = error instanceof Error ? error.message : String(error);
      const cleanup = cleanupError instanceof Error ? cleanupError.message : String(cleanupError);
      throw new Error(`${primary}；旧版历史迁移暂存清理失败：${cleanup}。原始历史记录保持不变。`);
    }
    throw error;
  }
}


/** Hydrate only manifest, generation lineage, and the last bounded cache. Full transcripts stay in IndexedDB pages. */
export async function hydrateStoryArchiveRepository(): Promise<StoryArchiveStateSnapshot> {
  const currentRaw = await readRaw(STORY_ARCHIVE_MANIFEST_KEY);
  if (currentRaw === null) {
    const generation = createGeneration();
    const manifest = createManifest(generation);
    await idbCompareAndWriteManyAtomic({ [STORY_ARCHIVE_MANIFEST_KEY]: null }, {
      [generationKey(generation.generationId)]: JSON.stringify(generation),
      [STORY_ARCHIVE_MANIFEST_KEY]: serializeManifest(manifest),
    });
    return { manifest, recentSegments: [] };
  }

  let parsed: unknown;
  try { parsed = JSON.parse(currentRaw); }
  catch { throw new Error('完整剧情归档 JSON 损坏；原始记录保持不变，启动被阻止。'); }

  if (isValidStoryArchiveManifest(parsed)) {
    const generation = await loadGeneration(parsed.activeGenerationId);
    await verifyGenerationIndex(parsed, generation);
    const recentSegments = parsed.cursor > 0
      ? await readGenerationRange(parsed.activeGenerationId, Math.max(0, parsed.cursor - STORY_ARCHIVE_CACHE_SEGMENTS), parsed.cursor)
      : [];
    return { manifest: parsed, recentSegments };
  }

  const legacySegments = normalizeLegacyArchive(parsed);
  if (!legacySegments) throw new Error('完整剧情归档版本高于当前版本或结构无效；原始记录保持不变，启动被阻止。');
  // Lossless one-time migration. The old single-array value remains authoritative
  // until all immutable pages/indexes are written and the manifest CAS succeeds.
  const manifest = await migrateLegacyArchiveInStages(currentRaw, legacySegments);
  return { manifest, recentSegments: legacySegments.slice(-STORY_ARCHIVE_CACHE_SEGMENTS) };
}

async function readGenerationRange(generationId: string, start: number, endExclusive: number, depth = 0): Promise<StorySegment[]> {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(endExclusive) || start < 0 || endExclusive < start) throw new Error('完整剧情归档分页游标无效。');
  if (start === endExclusive) return [];
  if (depth >= MAX_GENERATION_ANCESTRY) throw new Error('完整剧情归档继承层级过深。');
  const generation = await loadGeneration(generationId);
  if (endExclusive > generation.cursor) throw new Error('完整剧情归档分页请求超出当前 generation 游标。');
  const result: StorySegment[] = [];

  if (start < generation.baseCursor) {
    if (!generation.baseGenerationId) throw new Error('完整剧情归档缺少父代记录。');
    const parentEnd = Math.min(endExclusive, generation.baseCursor);
    result.push(...await readGenerationRange(generation.baseGenerationId, start, parentEnd, depth + 1));
  }

  const ownStart = Math.max(start, generation.baseCursor);
  if (endExclusive > ownStart) {
    const sequences = Array.from({ length: endExclusive - ownStart }, (_, index) => ownStart + index);
    const pointerKeys = sequences.map(sequence => sequenceIndexKey(generationId, sequence));
    const pointerValues = await idbGetMany(pointerKeys);
    const pointers = sequences.map((sequence, index) => {
      const raw = pointerValues[pointerKeys[index]];
      if (typeof raw !== 'string') throw new Error(`完整剧情归档缺少 sequence=${sequence} 的分页索引。`);
      const [pageIndexRaw, offsetRaw] = raw.split(':');
      const pageIndex = Number(pageIndexRaw);
      const offset = Number(offsetRaw);
      if (!Number.isSafeInteger(pageIndex) || pageIndex < 0 || !Number.isSafeInteger(offset) || offset < 0 || offset >= STORY_ARCHIVE_CHUNK_SIZE) {
        throw new Error(`完整剧情归档 sequence=${sequence} 的分页索引无效。`);
      }
      return { sequence, pageIndex, offset };
    });
    const uniquePages = [...new Set(pointers.map(pointer => pointer.pageIndex))];
    const pageKeys = uniquePages.map(pageIndex => pageKey(generationId, pageIndex));
    const rawPages = await idbGetMany(pageKeys);
    const pages = new Map<number, StoryArchiveChunk>();
    uniquePages.forEach((pageIndex, index) => {
      let parsed: unknown;
      try { parsed = rawPages[pageKeys[index]] === null ? null : JSON.parse(rawPages[pageKeys[index]] as string); }
      catch { throw new Error(`完整剧情归档第 ${pageIndex + 1} 页 JSON 损坏。`); }
      if (!isValidStoryArchiveChunk(parsed) || parsed.generationId !== generationId || parsed.pageIndex !== pageIndex) {
        throw new Error(`完整剧情归档第 ${pageIndex + 1} 页缺失、校验失败或与 generation 不匹配。`);
      }
      pages.set(pageIndex, parsed);
    });
    for (const pointer of pointers) {
      const page = pages.get(pointer.pageIndex);
      const entry = page?.entries[pointer.offset];
      if (!entry || entry.sequence !== pointer.sequence || entry.metadata.offset !== pointer.offset
        || entry.metadata.pageIndex !== pointer.pageIndex || calculateStoryArchiveHash(entry.segment) !== entry.metadata.contentHash) {
        throw new Error(`完整剧情归档 sequence=${pointer.sequence} 的正文与索引不匹配。`);
      }
      result.push(entry.segment);
    }
  }
  if (result.length !== endExclusive - start) throw new Error('完整剧情归档分页不连续；拒绝返回不完整历史。');
  return result;
}

export async function getStoryArchivePageEntries(generationId: string, offset: number, limit = 32): Promise<StoryArchiveEvidenceEntry[]> {
  const generation = await loadGeneration(generationId);
  const safeOffset = Math.max(0, Math.min(generation.cursor, Math.floor(offset)));
  const safeLimit = Math.max(1, Math.min(128, Math.floor(limit)));
  const segments = await readGenerationRange(generationId, safeOffset, Math.min(generation.cursor, safeOffset + safeLimit));
  const result: StoryArchiveEvidenceEntry[] = [];
  for (const segment of segments) {
    const metadata = await findSceneMetadata(generationId, segment.id);
    if (!metadata) throw new Error(`完整剧情归档分页缺少场景 ${segment.id} 的证据元数据。`);
    result.push({ segment, metadata });
  }
  return result;
}

export async function getStoryArchivePage(generationId: string, offset: number, limit = 32): Promise<StorySegment[]> {
  return (await getStoryArchivePageEntries(generationId, offset, limit)).map(entry => entry.segment);
}

async function findSceneMetadata(
  generationId: string,
  segmentId: string,
  maximumVisibleSequence = Number.POSITIVE_INFINITY,
  depth = 0,
): Promise<StoryArchiveEntryMetadata | null> {
  if (depth >= MAX_GENERATION_ANCESTRY) throw new Error('完整剧情归档场景索引继承层级过深。');
  const metadata = await readJson<StoryArchiveEntryMetadata>(segmentIndexKey(generationId, segmentId));
  if (metadata) {
    if (metadata.segmentId !== segmentId || metadata.generationId !== generationId) throw new Error('完整剧情归档场景索引损坏。');
    return metadata.sequence < maximumVisibleSequence ? metadata : null;
  }
  const generation = await loadGeneration(generationId);
  if (!generation.baseGenerationId) return null;
  return findSceneMetadata(generation.baseGenerationId, segmentId, Math.min(maximumVisibleSequence, generation.baseCursor), depth + 1);
}

export async function getStoryArchiveEntryById(generationId: string, segmentId: string): Promise<StoryArchiveEvidenceEntry | null> {
  const metadata = await findSceneMetadata(generationId, segmentId);
  if (!metadata) return null;
  const page = await loadChunk(metadata.generationId, metadata.pageIndex);
  const entry = page.entries[metadata.offset];
  if (!entry || entry.segment.id !== segmentId || entry.metadata.contentHash !== metadata.contentHash
    || calculateStoryArchiveHash(entry.segment) !== metadata.contentHash
    || entry.sequence !== metadata.sequence || entry.metadata.worldId !== metadata.worldId) {
    throw new Error('完整剧情归档场景索引与正文不匹配。');
  }
  return { segment: entry.segment, metadata: entry.metadata };
}

export async function getStoryArchiveSceneById(generationId: string, segmentId: string): Promise<StorySegment | null> {
  return (await getStoryArchiveEntryById(generationId, segmentId))?.segment ?? null;
}

async function getVisibleGenerationWindows(generationId: string): Promise<Array<{ generation: StoryArchiveGenerationRecord; from: number; to: number }>> {
  const windows: Array<{ generation: StoryArchiveGenerationRecord; from: number; to: number }> = [];
  let current = await loadGeneration(generationId);
  let visibleEnd = current.cursor;
  for (let depth = 0; depth < MAX_GENERATION_ANCESTRY; depth += 1) {
    windows.push({ generation: current, from: current.baseCursor, to: Math.min(current.cursor, visibleEnd) });
    if (!current.baseGenerationId) return windows;
    visibleEnd = Math.min(visibleEnd, current.baseCursor);
    current = await loadGeneration(current.baseGenerationId);
  }
  throw new Error('完整剧情归档继承层级超限。');
}

export async function getStoryArchiveEntriesByCharacter(generationId: string, characterId: string, limit = 100): Promise<StoryArchiveEvidenceEntry[]> {
  const windows = await getVisibleGenerationWindows(generationId);
  const indexed: Array<{ sequence: number; id: string; generationId: string }> = [];
  const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
  for (const window of windows) {
    // Fetch only the newest bounded keys for this character, never every scene
    // in a long-lived world. Sequence keys are zero-padded and lexically sortable.
    if (window.to <= window.from) continue;
    const prefix = participantIndexPrefix(window.generation.generationId, characterId);
    // Bound the key range by the immutable visible sequence window before taking
    // the newest N rows. Filtering after a reverse-prefix LIMIT is incorrect:
    // post-snapshot parent appends could occupy every returned row and hide all
    // earlier evidence that is still visible to the saved-world generation.
    const lowerKey = `${prefix}${padded(window.from)}`;
    const upperKey = `${prefix}${padded(window.to - 1)}`;
    const keys = await idbListKeysInRange(lowerKey, upperKey, safeLimit, 'prev');
    const values = await idbGetMany(keys);
    for (const key of keys) {
      const sequence = Number(key.slice(key.lastIndexOf(':') + 1));
      if (!Number.isSafeInteger(sequence) || sequence < window.from || sequence >= window.to) continue;
      const id = values[key];
      if (id) indexed.push({ sequence, id, generationId: window.generation.generationId });
    }
  }
  indexed.sort((a, b) => a.sequence - b.sequence);
  const selected = indexed.slice(-safeLimit);
  const result: StoryArchiveEvidenceEntry[] = [];
  for (const item of selected) {
    const entry = await getStoryArchiveEntryById(generationId, item.id);
    if (!entry) continue;
    if (entry.metadata.sequence !== item.sequence || !entry.metadata.participantCharacterIds.includes(characterId)) {
      throw new Error(`角色 ${characterId} 的历史索引与场景证据不一致。`);
    }
    result.push(entry);
  }
  return result;
}

export async function getStoryArchiveScenesByCharacter(generationId: string, characterId: string, limit = 100): Promise<StorySegment[]> {
  return (await getStoryArchiveEntriesByCharacter(generationId, characterId, limit)).map(entry => entry.segment);
}

/** Retrieve scenes linked to an explicit evidence/source reference without loading the archive corpus. */
export async function getStoryArchiveEntriesBySourceReference(
  generationId: string,
  sourceType: StoryArchiveSourceType,
  reference: string,
  limit = 100,
): Promise<StoryArchiveEvidenceEntry[]> {
  if (!['TRANSACTION', 'DOMAIN_EVENT', 'EXTERNAL_SOURCE', 'AUTHORITATIVE_STATE', 'PLAYER_INPUT', 'WORLD_OBSERVATION', 'NPC_REPORT', 'AI_HYPOTHESIS', 'DERIVED_FACT'].includes(sourceType)
    || typeof reference !== 'string' || !reference.trim() || reference.length > 2048) {
    throw new Error('完整剧情归档证据引用无效。');
  }
  const windows = await getVisibleGenerationWindows(generationId);
  const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
  const indexed: Array<{ sequence: number; id: string }> = [];
  for (const window of windows) {
    if (window.to <= window.from) continue;
    const prefix = sourceIndexPrefix(window.generation.generationId, sourceType, reference.trim());
    const lowerKey = `${prefix}${padded(window.from)}`;
    const upperKey = `${prefix}${padded(window.to - 1)}`;
    const keys = await idbListKeysInRange(lowerKey, upperKey, safeLimit, 'prev');
    const values = await idbGetMany(keys);
    for (const key of keys) {
      const sequence = Number(key.slice(key.lastIndexOf(':') + 1));
      if (!Number.isSafeInteger(sequence) || sequence < window.from || sequence >= window.to) continue;
      const id = values[key];
      if (!id) throw new Error(`证据引用索引 ${key} 缺少场景 ID。`);
      indexed.push({ sequence, id });
    }
  }
  indexed.sort((a, b) => a.sequence - b.sequence);
  const result: StoryArchiveEvidenceEntry[] = [];
  for (const item of indexed.slice(-safeLimit)) {
    const entry = await getStoryArchiveEntryById(generationId, item.id);
    if (!entry) continue;
    if (entry.metadata.sequence !== item.sequence || !(entry.metadata.sourceRefs || []).some(source => source.sourceType === sourceType && source.ref === reference.trim())) {
      throw new Error(`场景 ${item.id} 的证据来源索引与元数据不一致。`);
    }
    result.push(entry);
  }
  return result;
}

export async function getStoryArchiveEntriesByWorldTime(
  generationId: string,
  startHours: number,
  endHours: number,
  limit = 500,
): Promise<StoryArchiveEvidenceEntry[]> {
  if (!Number.isFinite(startHours) || !Number.isFinite(endHours) || endHours < startHours) throw new Error('世界时间检索范围无效。');
  const windows = await getVisibleGenerationWindows(generationId);
  const safeLimit = Math.max(1, Math.min(2_000, Math.floor(limit)));
  const indexed: Array<{ worldTimeBucket: number; sequence: number; id: string }> = [];
  const maxScannedPerWindow = 100_000;
  const pageSize = 1_000;
  const lowerTime = Math.max(0, Math.floor((startHours + 1_000_000_000) * 1_000_000));
  const upperTime = Math.max(0, Math.floor((endHours + 1_000_000_000) * 1_000_000));

  for (const window of windows) {
    if (window.to <= window.from) continue;
    const prefix = timeIndexGenerationPrefix(window.generation.generationId);
    const lowerKey = `${prefix}${padded(lowerTime)}:`;
    const upperKey = `${prefix}${padded(upperTime)}:999999999999`;
    let afterKey: string | undefined;
    let scanned = 0;
    let visibleMatches = 0;

    while (scanned < maxScannedPerWindow && visibleMatches < safeLimit) {
      const keys = await idbListKeysInRange(lowerKey, upperKey, pageSize, 'next', afterKey);
      if (!keys.length) break;
      const indexedValues = await idbGetMany(keys);
      scanned += keys.length;
      afterKey = keys[keys.length - 1];

      for (const key of keys) {
        const tail = key.slice(prefix.length).split(':');
        const worldTimeBucket = Number(tail[0]);
        const sequence = Number(tail[1]);
        if (!Number.isSafeInteger(worldTimeBucket) || !Number.isSafeInteger(sequence)) {
          throw new Error('世界时间索引存在无法解析的时间桶或序号；拒绝返回不完整历史。');
        }
        // A saved-world generation can see only a prefix of its parent. Keep
        // scanning past post-snapshot rows rather than allowing them to consume
        // the retrieval limit and hide older evidence in the same time range.
        if (sequence < window.from || sequence >= window.to) continue;
        const id = indexedValues[key];
        if (!id) throw new Error(`世界时间索引 ${key} 缺少对应场景 ID。`);
        indexed.push({ worldTimeBucket, sequence, id });
        visibleMatches += 1;
        if (visibleMatches >= safeLimit) break;
      }
      if (keys.length < pageSize) break;
    }
    if (scanned >= maxScannedPerWindow && visibleMatches < safeLimit) {
      // Never silently return an incomplete result set after paging through a
      // pathological number of hidden/future branch entries.
      const probe = await idbListKeysInRange(lowerKey, upperKey, 1, 'next', afterKey);
      if (probe.length) throw new Error('世界时间检索超过安全扫描上限；请缩小时间范围后重试，未返回不完整结果。');
    }
  }

  indexed.sort((a, b) => a.worldTimeBucket - b.worldTimeBucket || a.sequence - b.sequence);
  const selected = indexed.slice(0, safeLimit);
  const result: StoryArchiveEvidenceEntry[] = [];
  for (const item of selected) {
    const entry = await getStoryArchiveEntryById(generationId, item.id);
    if (!entry) continue;
    const expectedBucket = Math.max(0, Math.floor(((entry.metadata.worldTimeHours ?? Number.NaN) + 1_000_000_000) * 1_000_000));
    if (entry.metadata.sequence !== item.sequence || entry.metadata.worldTimeHours === null || expectedBucket !== item.worldTimeBucket) {
      throw new Error(`世界时间索引与场景 ${item.id} 的证据元数据不一致。`);
    }
    if (entry.metadata.worldTimeHours >= startHours && entry.metadata.worldTimeHours <= endHours) result.push(entry);
  }
  return result;
}

export async function getStoryArchiveScenesByWorldTime(
  generationId: string,
  startHours: number,
  endHours: number,
  limit = 500,
): Promise<StorySegment[]> {
  return (await getStoryArchiveEntriesByWorldTime(generationId, startHours, endHours, limit)).map(entry => entry.segment);
}

async function findSceneMetadataById(generationId: string, segmentId: string): Promise<StoryArchiveEntryMetadata | null> {
  return findSceneMetadata(generationId, segmentId);
}

async function createFlattenedGenerationPrefix(sourceGenerationId: string, cursor: number): Promise<StoryArchiveGenerationRecord> {
  const source = await loadGeneration(sourceGenerationId);
  if (!Number.isSafeInteger(cursor) || cursor < 0 || cursor > source.cursor) throw new Error('完整剧情归档压缩游标无效。');
  const flattened = createGeneration(source.worldId);
  // Write immutable pages/indexes under an unreferenced generation first. The
  // active manifest is switched later in one CAS, so an interrupted compaction
  // leaves only unreachable bytes and never a half-visible archive.
  for (let offset = 0, pageIndex = 0; offset < cursor; offset += STORY_ARCHIVE_CHUNK_SIZE, pageIndex += 1) {
    const batch = await readGenerationRange(sourceGenerationId, offset, Math.min(cursor, offset + STORY_ARCHIVE_CHUNK_SIZE));
    const entries: StoryArchiveChunkEntry[] = [];
    for (let localOffset = 0; localOffset < batch.length; localOffset += 1) {
      const segment = batch[localOffset];
      const oldMetadata = await findSceneMetadata(sourceGenerationId, segment.id);
      if (!oldMetadata) throw new Error(`压缩完整历史时缺少场景 ${segment.id} 的来源元数据。`);
      entries.push({
        sequence: offset + localOffset,
        segment,
        metadata: { ...oldMetadata, generationId: flattened.generationId, worldId: flattened.worldId,
          sequence: offset + localOffset, pageIndex, offset: localOffset },
      });
    }
    const page = createChunk(flattened.generationId, pageIndex, entries);
    const encoded = JSON.stringify(page);
    if (new TextEncoder().encode(encoded).byteLength > MAX_STORY_ARCHIVE_CHUNK_BYTES) throw new Error(`完整历史压缩页 ${pageIndex + 1} 超过安全容量。`);
    const writes: Record<string, string | null> = { [pageKey(flattened.generationId, pageIndex)]: encoded };
    for (const entry of entries) addEntryIndexWrites(writes, entry);
    await idbWriteManyAtomic(writes);
  }
  flattened.cursor = cursor;
  flattened.pageCount = Math.ceil(cursor / STORY_ARCHIVE_CHUNK_SIZE);
  flattened.status = 'active';
  flattened.updatedAt = new Date().toISOString();
  return flattened;
}

async function compactActiveGenerationIfNeeded(rawManifest: string, manifest: StoryArchiveManifest): Promise<{ rawManifest: string; manifest: StoryArchiveManifest }> {
  const ancestry = await getGenerationAncestry(manifest.activeGenerationId);
  if (ancestry.length < COMPACT_GENERATION_ANCESTRY_AT) return { rawManifest, manifest };

  // Stream immutable history into a new root in bounded pages. The active
  // manifest is switched only after every page/index is durable; old generations
  // remain addressable by saved-world references and turn snapshots.
  const source = await loadGeneration(manifest.activeGenerationId);
  const compacted = createGeneration(source.worldId);
  for (let offset = 0, pageIndex = 0; offset < manifest.cursor; offset += STORY_ARCHIVE_CHUNK_SIZE, pageIndex += 1) {
    const batch = await readGenerationRange(manifest.activeGenerationId, offset, Math.min(manifest.cursor, offset + STORY_ARCHIVE_CHUNK_SIZE));
    const entries: StoryArchiveChunkEntry[] = [];
    for (let localOffset = 0; localOffset < batch.length; localOffset += 1) {
      const segment = batch[localOffset];
      const oldMetadata = await findSceneMetadata(manifest.activeGenerationId, segment.id);
      if (!oldMetadata) throw new Error(`压缩完整历史时缺少场景 ${segment.id} 的来源元数据。`);
      entries.push({
        sequence: offset + localOffset,
        segment,
        metadata: { ...oldMetadata, generationId: compacted.generationId, worldId: compacted.worldId,
          sequence: offset + localOffset, pageIndex, offset: localOffset },
      });
    }
    const page = createChunk(compacted.generationId, pageIndex, entries);
    const encoded = JSON.stringify(page);
    if (new TextEncoder().encode(encoded).byteLength > MAX_STORY_ARCHIVE_CHUNK_BYTES) throw new Error(`完整历史压缩页 ${pageIndex + 1} 超过安全容量。`);
    const writes: Record<string, string | null> = { [pageKey(compacted.generationId, pageIndex)]: encoded };
    for (const entry of entries) {
      addEntryIndexWrites(writes, entry);
    }
    await idbWriteManyAtomic(writes);
  }
  compacted.cursor = manifest.cursor;
  compacted.pageCount = Math.ceil(manifest.cursor / STORY_ARCHIVE_CHUNK_SIZE);
  compacted.status = 'active';
  compacted.updatedAt = new Date().toISOString();
  const compactManifest = createManifest(compacted);
  await idbCompareAndWriteManyAtomic({ [STORY_ARCHIVE_MANIFEST_KEY]: rawManifest }, {
    [generationKey(compacted.generationId)]: JSON.stringify(compacted),
    [STORY_ARCHIVE_MANIFEST_KEY]: serializeManifest(compactManifest),
  });
  return { rawManifest: serializeManifest(compactManifest), manifest: compactManifest };
}

export async function appendStoryArchiveSegments(
  segments: StorySegment[],
  context: StoryArchiveAppendContext = {},
): Promise<StoryArchiveManifest> {
  const normalized = normalizeStoryArchiveSegments(segments);
  if (!normalized) throw new Error('新增完整剧情包含无效场景或重复 ID。');
  if (!normalized.length) return getActiveStoryArchiveManifest();

  const rawManifest = await readRaw(STORY_ARCHIVE_MANIFEST_KEY);
  if (!rawManifest) throw new Error('完整剧情归档 manifest 缺失，拒绝追加。');
  let manifest = JSON.parse(rawManifest);
  if (!isValidStoryArchiveManifest(manifest)) throw new Error('完整剧情归档 manifest 损坏，拒绝追加。');
  const originalGeneration = await loadGeneration(manifest.activeGenerationId);
  await verifyGenerationIndex(manifest, originalGeneration);
  if (originalGeneration.status !== 'active') throw new Error('当前完整剧情归档 generation 已封存，必须先创建活动分支再追加。');

  const additions: StorySegment[] = [];
  const pendingHashes = new Map<string, string>();
  for (const segment of normalized) {
    const hash = calculateStoryArchiveHash(segment);
    const priorPending = pendingHashes.get(segment.id);
    if (priorPending) {
      if (priorPending !== hash) throw new Error(`场景 ID 冲突：${segment.id} 在同一批次携带不同正文，拒绝吞并事实。`);
      continue;
    }
    pendingHashes.set(segment.id, hash);
    const existing = await findSceneMetadataById(originalGeneration.generationId, segment.id);
    if (existing) {
      if (existing.contentHash !== hash) throw new Error(`场景 ID 冲突：${segment.id} 已存在，但正文校验值不同。`);
      continue;
    }
    additions.push(segment);
  }
  if (!additions.length) return manifest;
  if (originalGeneration.cursor + additions.length > MAX_STORY_ARCHIVE_SEGMENTS) throw new Error('完整剧情归档超过最大场景数量，拒绝追加。');

  // Validate duplicate IDs/content before any compaction or manifest switch. A
  // rejected append must not even change the active generation pointer.
  const compacted = await compactActiveGenerationIfNeeded(rawManifest, manifest);
  const committedManifestRaw = compacted.rawManifest;
  manifest = compacted.manifest;
  const generation = await loadGeneration(manifest.activeGenerationId);
  await verifyGenerationIndex(manifest, generation);
  const writes: Record<string, string | null> = {};
  let nextCursor = generation.cursor;
  let nextPageIndex = generation.pageCount;
  for (let offset = 0; offset < additions.length; offset += STORY_ARCHIVE_CHUNK_SIZE) {
    const batch = additions.slice(offset, offset + STORY_ARCHIVE_CHUNK_SIZE);
    const entries = batch.map((segment, localOffset) => createEntry(segment, generation, nextCursor + localOffset, nextPageIndex, localOffset, context));
    const chunk = createChunk(generation.generationId, nextPageIndex, entries);
    const encoded = JSON.stringify(chunk);
    if (new TextEncoder().encode(encoded).byteLength > MAX_STORY_ARCHIVE_CHUNK_BYTES) throw new Error(`完整剧情第 ${nextPageIndex + 1} 页超过安全容量。`);
    writes[pageKey(generation.generationId, nextPageIndex)] = encoded;
    for (const entry of entries) {
      addEntryIndexWrites(writes, entry);
    }
    nextCursor += entries.length;
    nextPageIndex += 1;
  }
  const nextGeneration: StoryArchiveGenerationRecord = {
    ...generation,
    cursor: nextCursor,
    pageCount: nextPageIndex,
    updatedAt: new Date().toISOString(),
  };
  const nextManifest = createManifest(nextGeneration);
  writes[generationKey(generation.generationId)] = JSON.stringify(nextGeneration);
  writes[STORY_ARCHIVE_MANIFEST_KEY] = serializeManifest(nextManifest);
  await idbCompareAndWriteManyAtomic({ [STORY_ARCHIVE_MANIFEST_KEY]: committedManifestRaw }, writes);
  return nextManifest;
}

async function prepareForkGeneration(
  parentGenerationId: string,
  cursor: number,
  status: 'active' | 'sealed' = 'active',
): Promise<{ generation: StoryArchiveGenerationRecord; manifest: StoryArchiveManifest }> {
  const parent = await loadGeneration(parentGenerationId);
  if (!Number.isSafeInteger(cursor) || cursor < 0 || cursor > parent.cursor) throw new Error('完整剧情归档分支游标无效。');
  const generation = createGeneration(parent.worldId, { generationId: parentGenerationId, cursor }, status);
  const manifest = createManifest(generation);
  return { generation, manifest };
}

export async function assertStoryArchiveCursor(generationId: string, cursor: number): Promise<void> {
  const generation = await loadGeneration(generationId);
  if (!Number.isSafeInteger(cursor) || cursor < 0 || cursor > generation.cursor) throw new Error('回合快照中的完整剧情归档 generation/cursor 不存在。');
  const ancestry = await getGenerationAncestry(generationId);
  for (let index = 0; index < ancestry.length - 1; index += 1) {
    const child = ancestry[index];
    const parent = ancestry[index + 1];
    if (child.worldId !== parent.worldId || child.baseCursor > parent.cursor) throw new Error('回合快照中的完整剧情归档父代关系无效。');
  }
  if (cursor > 0) {
    // Validate the page containing the final committed scene even when the
    // cursor lies wholly inside an inherited parent prefix.
    const tail = await readGenerationRange(generationId, cursor - 1, cursor);
    if (tail.length !== 1) throw new Error('回合快照中的完整剧情归档末端场景无法回读。');
  }
}

/** Fork the exact committed prefix; never delete immutable pages, because older world slots may reference them. */
export async function restoreStoryArchiveCursor(generationId: string, cursor: number): Promise<StoryArchiveManifest> {
  const rawManifest = await readRaw(STORY_ARCHIVE_MANIFEST_KEY);
  if (!rawManifest) throw new Error('无法恢复：完整剧情归档 manifest 缺失。');
  const current = JSON.parse(rawManifest);
  if (!isValidStoryArchiveManifest(current)) throw new Error('无法恢复：完整剧情归档 manifest 损坏。');
  // The repository owns its safety boundary: direct callers cannot fork to a
  // cursor whose final inherited/page evidence was never validated.
  await assertStoryArchiveCursor(generationId, cursor);
  const ancestry = await getGenerationAncestry(generationId);
  if (ancestry.length >= COMPACT_GENERATION_ANCESTRY_AT - 1) {
    // Repeated failed turns/undo operations can create forks without appending
    // a scene. Flatten the selected committed prefix before the chain reaches
    // its hard read limit. Pages are staged under an unreachable ID, then the
    // active pointer swaps atomically; old generations remain readable.
    const flattened = await createFlattenedGenerationPrefix(generationId, cursor);
    const manifest = createManifest(flattened);
    await idbCompareAndWriteManyAtomic({ [STORY_ARCHIVE_MANIFEST_KEY]: rawManifest }, {
      [generationKey(flattened.generationId)]: JSON.stringify(flattened),
      [STORY_ARCHIVE_MANIFEST_KEY]: serializeManifest(manifest),
    });
    return manifest;
  }
  const { generation, manifest } = await prepareForkGeneration(generationId, cursor, 'active');
  await idbCompareAndWriteManyAtomic({ [STORY_ARCHIVE_MANIFEST_KEY]: rawManifest }, {
    [generationKey(generation.generationId)]: JSON.stringify(generation),
    [STORY_ARCHIVE_MANIFEST_KEY]: serializeManifest(manifest),
  });
  return manifest;
}

/** A new world receives a root generation; old generations remain immutable for snapshots/audit. */
export async function switchStoryArchiveGeneration(worldId?: string): Promise<StoryArchiveManifest> {
  const rawManifest = await readRaw(STORY_ARCHIVE_MANIFEST_KEY);
  if (!rawManifest) throw new Error('完整剧情归档 manifest 尚未初始化。');
  const current = JSON.parse(rawManifest);
  if (!isValidStoryArchiveManifest(current)) throw new Error('完整剧情归档 manifest 损坏，拒绝切换世界 generation。');
  const previous = await loadGeneration(current.activeGenerationId);
  await verifyGenerationIndex(current, previous);
  const sealedPrevious: StoryArchiveGenerationRecord = { ...previous, status: 'sealed', updatedAt: new Date().toISOString() };
  const nextGeneration = createGeneration(worldId || createId('world'));
  const nextManifest = createManifest(nextGeneration);
  await idbCompareAndWriteManyAtomic({ [STORY_ARCHIVE_MANIFEST_KEY]: rawManifest }, {
    [generationKey(previous.generationId)]: JSON.stringify(sealedPrevious),
    [generationKey(nextGeneration.generationId)]: JSON.stringify(nextGeneration),
    [STORY_ARCHIVE_MANIFEST_KEY]: serializeManifest(nextManifest),
  });
  return nextManifest;
}

/**
 * History is append-only and may be the only remaining owner of an old
 * technique-definition version. Hard-delete checks scan the active generation's
 * complete visible cursor (including inherited generation prefixes), not only
 * the recent in-memory story window.
 *
 * This is intentionally a rare delete-path scan. Ordinary reads and world ticks
 * do not pay this cost. Any archive integrity/read failure propagates so a
 * definition cannot be deleted while historical references are unknown.
 */
export async function getStoryArchiveTechniqueDefinitionReferences(
  definitionId: string,
): Promise<TechniqueDefinitionReference[]> {
  if (typeof definitionId !== 'string' || !definitionId.trim()) {
    throw new Error('TECHNIQUE_DEFINITION_REFERENCE_ID_INVALID');
  }
  const manifest = await getActiveStoryArchiveManifest();
  const references: TechniqueDefinitionReference[] = [];
  const pageSize = 128;
  for (let offset = 0; offset < manifest.cursor; offset += pageSize) {
    const entries = await getStoryArchivePageEntries(
      manifest.activeGenerationId,
      offset,
      Math.min(pageSize, manifest.cursor - offset),
    );
    for (const entry of entries) {
      references.push(...collectTechniqueDefinitionReferences([{
        ownerType: 'story-archive',
        ownerId: entry.segment.id,
        value: entry.segment,
        description: `历史场景 ${entry.segment.id}`,
      }]).filter(reference => reference.definitionId === definitionId));
    }
  }
  return references;
}

export async function getActiveStoryArchiveManifest(): Promise<StoryArchiveManifest> {
  const raw = await readRaw(STORY_ARCHIVE_MANIFEST_KEY);
  if (!raw) throw new Error('完整剧情归档 manifest 尚未初始化。');
  const parsed = JSON.parse(raw);
  if (!isValidStoryArchiveManifest(parsed)) throw new Error('完整剧情归档 manifest 无效。');
  const generation = await loadGeneration(parsed.activeGenerationId);
  await verifyGenerationIndex(parsed, generation);
  return parsed;
}

/** Create a tiny immutable point-in-time reference. The full pages remain shared by generation lineage. */
export async function prepareImmutableStoryArchiveSnapshot(): Promise<PreparedStoryArchiveSnapshot> {
  const activeManifest = await getActiveStoryArchiveManifest();
  const { generation, manifest } = await prepareForkGeneration(activeManifest.activeGenerationId, activeManifest.cursor, 'sealed');
  const reference: StoryArchiveLocalReferencePayload = {
    mode: 'local-reference', generationId: generation.generationId,
    worldId: generation.worldId, cursor: generation.cursor, pageCount: generation.pageCount,
  };
  return { reference, manifest, storageWrites: { [generationKey(generation.generationId)]: JSON.stringify(generation) } };
}

export async function assertLocalStoryArchiveReference(reference: StoryArchiveSavePayload): Promise<void> {
  if (reference.mode === 'embedded') return;
  const generation = await loadGeneration(reference.generationId);
  if (generation.worldId !== reference.worldId) throw new Error('生成世界槽位引用的完整剧情归档世界身份不匹配。');
  if (generation.baseGenerationId) {
    // New immutable slot snapshots have no local pages; they point at a fixed
    // cursor in an append-only parent generation. The parent may grow later.
    if (generation.cursor !== reference.cursor || generation.pageCount !== 0
      || generation.status !== 'sealed' || generation.baseCursor !== reference.cursor) {
      throw new Error('生成世界槽位的不可变归档快照已损坏；拒绝载入不完整世界。');
    }
    const parent = await loadGeneration(generation.baseGenerationId);
    if (parent.worldId !== generation.worldId || parent.cursor < generation.baseCursor) {
      throw new Error('生成世界槽位的归档父代引用无效；拒绝载入。');
    }
  } else {
    // Backward compatibility for local references written by the first ABCF
    // archive candidate. They remain usable only when their original cursor is
    // still exact; otherwise the old mutable tail cannot be reconstructed safely.
    if (generation.cursor !== reference.cursor || generation.pageCount !== reference.pageCount) {
      throw new Error('旧版世界槽位引用指向的归档尾页已变化，无法证明其历史内容完整；拒绝载入。');
    }
  }
  await getGenerationAncestry(generation.generationId);
  // A structurally valid pointer is not enough: prove its final visible scene
  // and page/index chain can actually be read before replacing the live world.
  await assertStoryArchiveCursor(reference.generationId, reference.cursor);
}

/** Prepare an active branch from a world-slot snapshot; the caller commits this with the game stores atomically. */
export async function prepareStoryArchiveReferenceActivation(reference: StoryArchiveSavePayload): Promise<PreparedStoryArchiveActivation | null> {
  if (reference.mode !== 'local-reference') return null;
  const expectedManifestRaw = await readRaw(STORY_ARCHIVE_MANIFEST_KEY);
  await assertLocalStoryArchiveReference(reference);
  const { generation, manifest } = await prepareForkGeneration(reference.generationId, reference.cursor, 'active');
  return {
    manifest,
    expectedManifestRaw,
    storageWrites: {
      [generationKey(generation.generationId)]: JSON.stringify(generation),
      [STORY_ARCHIVE_MANIFEST_KEY]: serializeManifest(manifest),
    },
  };
}

/**
 * Stage a standalone embedded archive under a fresh, unreachable generation.
 * Each immutable page and its indexes is committed in bounded transactions;
 * only the caller's final world-state CAS publishes the generation pointer.
 * A crash during staging can leave only unreferenced pages, never a half-live
 * world or a manifest that points at missing history.
 */
export async function prepareEmbeddedStoryArchiveActivation(payload: StoryArchiveSavePayload): Promise<PreparedStoryArchiveActivation> {
  if (payload.mode !== 'embedded' || !isValidStoryArchiveEmbeddedPayload(payload)) {
    throw new Error('独立导入的完整剧情归档无效，拒绝开始暂存。');
  }
  const expectedManifestRaw = await readRaw(STORY_ARCHIVE_MANIFEST_KEY);
  const generation = createGeneration(payload.generation.worldId);
  generation.cursor = payload.generation.cursor;
  generation.pageCount = payload.generation.pageCount;
  generation.status = 'sealed';
  generation.updatedAt = new Date().toISOString();
  try {
    await idbWriteManyAtomic({ [generationKey(generation.generationId)]: JSON.stringify(generation) });

    for (const sourcePage of payload.pages) {
    const entries: StoryArchiveChunkEntry[] = sourcePage.entries.map((entry, offset) => ({
      sequence: entry.sequence,
      segment: entry.segment,
      metadata: {
        ...entry.metadata,
        generationId: generation.generationId,
        worldId: generation.worldId,
        pageIndex: sourcePage.pageIndex,
        offset,
      },
    }));
    // Re-write one page at a time and verify the stored bytes/indexes before the
    // generation is eligible for final publication.
    await stageArchivePage(generation.generationId, sourcePage.pageIndex, entries, '独立导入历史');
  }

    const activeGeneration: StoryArchiveGenerationRecord = {
      ...generation,
      status: 'active',
      updatedAt: new Date().toISOString(),
    };
    const manifest = createManifest(activeGeneration);
    return {
      manifest,
      expectedManifestRaw,
      storageWrites: {
        [generationKey(activeGeneration.generationId)]: JSON.stringify(activeGeneration),
        [STORY_ARCHIVE_MANIFEST_KEY]: serializeManifest(manifest),
      },
    };
  } catch (error) {
    try {
      await discardUnpublishedGeneration(generation.generationId);
    } catch (cleanupError) {
      const primary = error instanceof Error ? error.message : String(error);
      const cleanup = cleanupError instanceof Error ? cleanupError.message : String(cleanupError);
      throw new Error(`${primary}；失败导入的暂存归档清理失败：${cleanup}。旧世界活动指针保持不变。`);
    }
    throw error;
  }
}

/** Prepare either a local immutable slot reference or a streamed standalone import. */
export async function prepareStoryArchivePayloadActivation(payload: StoryArchiveSavePayload | undefined): Promise<PreparedStoryArchiveActivation | null> {
  if (!payload) return null;
  if (payload.mode === 'local-reference') return prepareStoryArchiveReferenceActivation(payload);
  if (payload.mode === 'embedded') return prepareEmbeddedStoryArchiveActivation(payload);
  throw new Error('完整剧情归档引用模式无效。');
}

/** Read the manifest CAS token when importing a legacy save with no archive payload. */
export async function getStoryArchiveManifestRaw(): Promise<string | null> {
  return readRaw(STORY_ARCHIVE_MANIFEST_KEY);
}

/**
 * Remove only an unpublished generation created by the current activation attempt.
 * The generation ID is fresh and has never been exposed through a committed
 * manifest, slot reference or snapshot, so deleting its own pages/indexes is safe.
 * This is deliberately not a general archive GC: historical generations can be
 * retained by turn snapshots and saved-world references that require reachability
 * analysis before any future reclamation policy is allowed.
 */
async function discardUnpublishedGeneration(generationId: string): Promise<void> {
  const prefixes = [
    pageKeyPrefix(generationId),
    segmentIndexPrefix(generationId),
    sequenceIndexPrefix(generationId),
    participantGenerationPrefix(generationId),
    timeIndexGenerationPrefix(generationId),
    `${STORY_ARCHIVE_SOURCE_INDEX_PREFIX}${generationId}:`,
  ];
  for (const prefix of prefixes) {
    let afterKey: string | undefined;
    while (true) {
      const keys = await idbListKeysInRange(prefix, `${prefix}\uffff`, 500, 'next', afterKey);
      if (!keys.length) break;
      await idbDeleteManyUnmirrored(keys);
      afterKey = keys[keys.length - 1];
      if (keys.length < 500) break;
    }
  }
  await idbDeleteManyUnmirrored([generationKey(generationId)]);
}

/**
 * Atomically publish a prepared archive branch together with its game-state
 * replacement. If CAS/commit fails, discard only the unpublished branch so a
 * failed import does not leave a large orphan generation behind.
 */
export async function commitStoryArchiveActivation(
  activation: PreparedStoryArchiveActivation | null,
  expectedManifestRaw: string | null,
  writes: Record<string, string | null>,
): Promise<void> {
  try {
    await idbCompareAndWriteManyAtomic({
      [STORY_ARCHIVE_MANIFEST_KEY]: activation ? activation.expectedManifestRaw : expectedManifestRaw,
    }, writes);
  } catch (error) {
    if (activation) {
      try {
        await discardUnpublishedGeneration(activation.manifest.activeGenerationId);
      } catch (cleanupError) {
        const primary = error instanceof Error ? error.message : String(error);
        const cleanup = cleanupError instanceof Error ? cleanupError.message : String(cleanupError);
        throw new Error(`${primary}；未发布归档分支清理失败：${cleanup}。当前世界指针未提交，请保留现场并重试。`);
      }
    }
    throw error;
  }
}

/** Export is intentionally expensive: it materializes the visible history into a standalone, flattened archive. */
export async function getStoryArchiveEmbeddedPayload(): Promise<StoryArchiveEmbeddedPayload> {
  const manifest = await getActiveStoryArchiveManifest();
  const sourceGeneration = await loadGeneration(manifest.activeGenerationId);
  const flatGeneration = createGeneration(sourceGeneration.worldId);
  flatGeneration.cursor = manifest.cursor;
  const pages: StoryArchiveChunk[] = [];
  // Explicit export is the only operation that creates a full embedded corpus.
  // Still process it page-by-page so repository reads never materialize the
  // entire source archive plus a second full list of StorySegments at once.
  for (let offset = 0, pageIndex = 0; offset < manifest.cursor; offset += STORY_ARCHIVE_CHUNK_SIZE, pageIndex += 1) {
    const batch = await getStoryArchivePageEntries(manifest.activeGenerationId, offset, STORY_ARCHIVE_CHUNK_SIZE);
    const entries: StoryArchiveChunkEntry[] = [];
    for (let localOffset = 0; localOffset < batch.length; localOffset += 1) {
      const { segment, metadata: oldMetadata } = batch[localOffset];
      entries.push({
        sequence: offset + localOffset,
        segment,
        metadata: {
          ...oldMetadata,
          generationId: flatGeneration.generationId,
          worldId: flatGeneration.worldId,
          sequence: offset + localOffset,
          pageIndex,
          offset: localOffset,
        },
      });
    }
    const page = createChunk(flatGeneration.generationId, pageIndex, entries);
    if (new TextEncoder().encode(JSON.stringify(page)).byteLength > MAX_STORY_ARCHIVE_CHUNK_BYTES) throw new Error(`导出完整历史第 ${pageIndex + 1} 页超过安全容量。`);
    pages.push(page);
  }
  flatGeneration.pageCount = pages.length;
  flatGeneration.status = 'sealed';
  flatGeneration.updatedAt = new Date().toISOString();
  const flatManifest = createManifest(flatGeneration);
  const payload: StoryArchiveEmbeddedPayload = { mode: 'embedded', manifest: flatManifest, generation: flatGeneration, pages };
  if (!isValidStoryArchiveEmbeddedPayload(payload)) throw new Error('完整剧情归档在导出前完整性校验失败。');
  return payload;
}

export async function getStoryArchiveLocalReference(): Promise<StoryArchiveSavePayload> {
  return (await prepareImmutableStoryArchiveSnapshot()).reference;
}

export async function seedStoryArchiveFromRetainedHistory(segments: StorySegment[]): Promise<StoryArchiveManifest> {
  const manifest = await getActiveStoryArchiveManifest();
  if (manifest.cursor > 0 || !segments.length) return manifest;
  return appendStoryArchiveSegments(segments, {});
}

export async function getStoryArchiveStateSnapshot(): Promise<StoryArchiveStateSnapshot> {
  const manifest = await getActiveStoryArchiveManifest();
  const recentSegments = manifest.cursor > 0
    ? await readGenerationRange(manifest.activeGenerationId, Math.max(0, manifest.cursor - STORY_ARCHIVE_CACHE_SEGMENTS), manifest.cursor)
    : [];
  return { manifest, recentSegments };
}
