import { GamePhase } from '../types';
import {
  CURRENT_GAME_SAVE_KEYS,
  CURRENT_GAME_SCHEMA_VERSION,
  MAX_SAVE_BUNDLE_BYTES,
  createSaveBundle,
  createSaveReplacementData,
  validateSaveBundle,
  type SaveBundleV2,
} from '../domain/saveBundleContract';
import { idbStorage, flushPendingStorageWrites, idbWriteManyAtomic } from './persistentStorage';
import { acquireSaveBarrier } from './turnTransaction';
import { flushDomainEventJournal } from './domainEventJournal';
import { useGameStore } from '../stores/useGameStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useWorldStore } from '../stores/useWorldStore';
import { useStoryArchiveStore, hydrateStoryArchiveStore } from '../stores/useStoryArchiveStore';
import { prepareImmutableStoryArchiveSnapshot, prepareStoryArchivePayloadActivation, getStoryArchiveManifestRaw, commitStoryArchiveActivation } from './storyArchiveRepository';

export const GENERATED_WORLD_CATALOG_KEY = 'visualNovelGeneratedWorldSlots_v1';
const CATALOG_FORMAT = 'vn-generated-world-library';
const CATALOG_VERSION = 1;
const MAX_SLOTS = 24;
const MAX_LIBRARY_BYTES = 180 * 1024 * 1024;
const PREVIOUS_WORLD_BACKUP_KEY = 'visualNovelPreGeneratedWorldLoadBackup_v1';

export interface GeneratedWorldSaveSlot {
  id: string;
  name: string;
  createdAt: string;
  gameTimeInHours: number;
  startYear: number;
  sceneCount: number;
  worldVersion: number;
  worldTitle: string;
  protagonistName: string;
  bundle: SaveBundleV2;
}

interface GeneratedWorldCatalog {
  format: typeof CATALOG_FORMAT;
  version: typeof CATALOG_VERSION;
  slots: GeneratedWorldSaveSlot[];
}

function parseCatalog(raw: string | null): GeneratedWorldCatalog {
  if (!raw) return { format: CATALOG_FORMAT, version: CATALOG_VERSION, slots: [] };
  let parsed: any;
  try { parsed = JSON.parse(raw); } catch { throw new Error('已生成世界存档目录损坏；为保护已有槽位，未覆盖目录。'); }
  if (parsed?.format !== CATALOG_FORMAT || parsed?.version !== CATALOG_VERSION || !Array.isArray(parsed.slots)) {
    throw new Error('已生成世界存档目录版本或结构无效；未覆盖目录。');
  }
  const seen = new Set<string>();
  const slots: GeneratedWorldSaveSlot[] = [];
  for (const row of parsed.slots) {
    if (!row || typeof row.id !== 'string' || !row.id || seen.has(row.id)
      || typeof row.name !== 'string' || !row.name.trim()
      || typeof row.createdAt !== 'string' || !Number.isFinite(Date.parse(row.createdAt))
      || !Number.isFinite(row.gameTimeInHours) || !Number.isSafeInteger(row.startYear)
      || !Number.isSafeInteger(row.sceneCount) || !Number.isSafeInteger(row.worldVersion) || typeof row.worldTitle !== 'string'
      || typeof row.protagonistName !== 'string' || !row.bundle) {
      throw new Error('已生成世界存档目录包含无效槽位，未执行覆盖。');
    }
    const validation = validateSaveBundle(row.bundle);
    if (!validation.ok || !validation.bundle) throw new Error(`世界存档「${row.name}」校验失败：${validation.error || '未知原因'}`);
    seen.add(row.id);
    slots.push({ ...row, bundle: validation.bundle });
  }
  return { format: CATALOG_FORMAT, version: CATALOG_VERSION, slots };
}

async function readCatalog(): Promise<GeneratedWorldCatalog> {
  return parseCatalog(await idbStorage.getItem(GENERATED_WORLD_CATALOG_KEY));
}

function encodedBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

function getWorldTitle(setupSettingsRaw: string | null, fallback: string): string {
  try {
    const parsed = setupSettingsRaw ? JSON.parse(setupSettingsRaw) : null;
    const title = parsed?.template?.worldTitle;
    if (typeof title === 'string' && title.trim()) return title.trim();
  } catch { /* optional display metadata only */ }
  return fallback || '未命名生成世界';
}

/** Persist a named point-in-time image of all gameplay stores without consuming Undo slots. */
export async function saveGeneratedWorld(name: string): Promise<GeneratedWorldSaveSlot> {
  const normalizedName = String(name || '').trim().slice(0, 60);
  if (!normalizedName) throw new Error('请输入生成世界存档名称。');
  const release = acquireSaveBarrier();
  try {
    const game = useGameStore.getState();
    const protagonist = useCharacterStore.getState().getProtagonist();
    const characters = useCharacterStore.getState().getAllCharacters();
    const countries = useWorldStore.getState().countries || [];
    if (game.gamePhase !== GamePhase.PLAYING || !game.storyHistory.length || !protagonist?.characterId || !characters.length) {
      throw new Error('只有已经完整生成并进入游戏的世界才能锁定；请先完成开局生成。');
    }
    if (game.isLoading || game.isStoryCruising) throw new Error('当前生成/巡航尚未结束，请等待本轮完整提交后再锁定。');
    if (!countries.length) throw new Error('当前世界地域数据为空，拒绝创建不完整世界存档。');

    await flushDomainEventJournal();
    await flushPendingStorageWrites();
    const data: Record<string, string | null> = {};
    for (const key of CURRENT_GAME_SAVE_KEYS) data[key] = await idbStorage.getItem(key);
    // The initial-template working document is intentionally not part of a generated-world slot.
    // Loading a world will preserve the user's current template/settings instead of replacing them.
    data.visualNovelSetupSettings_v3 = null;
    const archiveSnapshot = await prepareImmutableStoryArchiveSnapshot();
    data.visualNovelStoryArchive_v1 = JSON.stringify(archiveSnapshot.manifest);
    const bundle = createSaveBundle({ data, storyArchive: archiveSnapshot.reference, gameSchemaVersion: CURRENT_GAME_SCHEMA_VERSION });
    const bundleBytes = encodedBytes(bundle);
    if (bundleBytes > MAX_SAVE_BUNDLE_BYTES) throw new Error(`当前生成世界存档超过 ${Math.round(MAX_SAVE_BUNDLE_BYTES / 1024 / 1024)} MB 限制。`);

    const setupRaw = await idbStorage.getItem('visualNovelSetupSettings_v3');
    const slot: GeneratedWorldSaveSlot = {
      id: globalThis.crypto?.randomUUID?.() || `world_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`,
      name: normalizedName,
      createdAt: new Date().toISOString(),
      gameTimeInHours: game.gameTimeInHours,
      startYear: game.startYear,
      sceneCount: useStoryArchiveStore.getState().cursor,
      worldVersion: Math.max(0, game.worldVersion || 0),
      worldTitle: getWorldTitle(setupRaw, countries[0]?.name || ''),
      protagonistName: protagonist.name,
      bundle,
    };
    const catalog = await readCatalog();
    const slots = [...catalog.slots.filter(row => row.id !== slot.id), slot].slice(-MAX_SLOTS);
    const nextCatalog: GeneratedWorldCatalog = { format: CATALOG_FORMAT, version: CATALOG_VERSION, slots };
    if (encodedBytes(nextCatalog) > MAX_LIBRARY_BYTES) throw new Error('已生成世界存档库总容量达到安全上限，请先删除不再需要的槽位。');
    await idbWriteManyAtomic({ ...archiveSnapshot.storageWrites, [GENERATED_WORLD_CATALOG_KEY]: JSON.stringify(nextCatalog) });
    return { ...slot, bundle: slot.bundle };
  } finally { release(); }
}

export async function listGeneratedWorldSaves(): Promise<GeneratedWorldSaveSlot[]> {
  const catalog = await readCatalog();
  return [...catalog.slots].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function renameGeneratedWorldSave(id: string, name: string): Promise<void> {
  const normalizedName = String(name || '').trim().slice(0, 60);
  if (!normalizedName) throw new Error('存档名称不能为空。');
  const catalog = await readCatalog();
  const slot = catalog.slots.find(row => row.id === id);
  if (!slot) throw new Error('目标世界存档不存在。');
  const next = { ...catalog, slots: catalog.slots.map(row => row.id === id ? { ...row, name: normalizedName } : row) };
  await idbWriteManyAtomic({ [GENERATED_WORLD_CATALOG_KEY]: JSON.stringify(next) });
}

export async function deleteGeneratedWorldSave(id: string): Promise<void> {
  const catalog = await readCatalog();
  if (!catalog.slots.some(row => row.id === id)) throw new Error('目标世界存档不存在。');
  await idbWriteManyAtomic({ [GENERATED_WORLD_CATALOG_KEY]: JSON.stringify({ ...catalog, slots: catalog.slots.filter(row => row.id !== id) }) });
}

/** Whether a pre-load world backup is available for an explicit recovery action. */
export async function hasPreviousGeneratedWorldLoadBackup(): Promise<boolean> {
  return !!(await idbStorage.getItem(PREVIOUS_WORLD_BACKUP_KEY));
}

/** Restore the world that was active immediately before the most recent generated-world load. */
export async function restorePreviousGeneratedWorldLoadBackup(): Promise<void> {
  const release = acquireSaveBarrier();
  try {
    const raw = await idbStorage.getItem(PREVIOUS_WORLD_BACKUP_KEY);
    if (!raw) throw new Error('没有可恢复的载入前世界备份。');
    if (new TextEncoder().encode(raw).byteLength > MAX_SAVE_BUNDLE_BYTES) throw new Error(`载入前世界备份超过 ${Math.round(MAX_SAVE_BUNDLE_BYTES / 1024 / 1024)} MB，已拒绝恢复。`);
    let parsed: any;
    try { parsed = JSON.parse(raw); } catch { throw new Error('载入前世界备份已损坏。'); }
    if (parsed?.format !== 'vn-generated-world-load-backup' || parsed?.version !== 1 || !parsed.bundle) {
      throw new Error('载入前世界备份格式无效。');
    }
    const validation = validateSaveBundle(parsed.bundle, { allowEmpty: true });
    if (!validation.ok || !validation.bundle) throw new Error(`载入前世界备份校验失败：${validation.error || '未知原因'}`);
    const validatedBackupBundle = validation.bundle;
    await flushDomainEventJournal();
    await flushPendingStorageWrites();
    const templateSettings = await idbStorage.getItem('visualNovelSetupSettings_v3');
    const archiveExpectedManifestRaw = await getStoryArchiveManifestRaw();
    const activation = validatedBackupBundle.storyArchive
      ? await prepareStoryArchivePayloadActivation(validatedBackupBundle.storyArchive) : null;
    const replacement = createSaveReplacementData(validatedBackupBundle);
    replacement.visualNovelSetupSettings_v3 = templateSettings;
    if (activation) replacement.visualNovelStoryArchive_v1 = JSON.stringify(activation.manifest);
    await commitStoryArchiveActivation(activation, archiveExpectedManifestRaw, {
      ...replacement,
      ...(activation?.storageWrites || {}),
      [PREVIOUS_WORLD_BACKUP_KEY]: null,
    });
    await hydrateStoryArchiveStore(true);
  } finally { release(); }
}

/** Restore the selected generated world atomically, preserving template drafts and local settings. */
export async function loadGeneratedWorldSave(id: string): Promise<void> {
  const release = acquireSaveBarrier();
  try {
    const catalog = await readCatalog();
    const slot = catalog.slots.find(row => row.id === id);
    if (!slot) throw new Error('目标世界存档不存在。');
    const validation = validateSaveBundle(slot.bundle);
    if (!validation.ok || !validation.bundle) throw new Error(`世界存档校验失败：${validation.error || '未知原因'}`);
    const validatedBundle = validation.bundle;
    const journal = await import('./domainEventJournal');
    await journal.flushDomainEventJournal();
    await flushPendingStorageWrites();

    const currentData: Record<string, string | null> = {};
    for (const key of CURRENT_GAME_SAVE_KEYS) currentData[key] = await idbStorage.getItem(key);
    const backup = createSaveBundle({ data: currentData, gameSchemaVersion: CURRENT_GAME_SCHEMA_VERSION, allowEmpty: true });
    const backupRaw = JSON.stringify({ format: 'vn-generated-world-load-backup', version: 1, bundle: backup });
    if (encodedBytes(backupRaw) > MAX_SAVE_BUNDLE_BYTES) throw new Error('当前世界自动备份超过安全容量；已取消载入，原世界未改变。');

    const archiveExpectedManifestRaw = await getStoryArchiveManifestRaw();
    const activation = validatedBundle.storyArchive
      ? await prepareStoryArchivePayloadActivation(validatedBundle.storyArchive) : null;
    const replacement = createSaveReplacementData(validatedBundle);
    // Generated-world saves do not overwrite a user's separate initial template draft.
    replacement.visualNovelSetupSettings_v3 = currentData.visualNovelSetupSettings_v3;
    if (activation) replacement.visualNovelStoryArchive_v1 = JSON.stringify(activation.manifest);
    const writes: Record<string, string | null> = {
      ...replacement,
      ...(activation?.storageWrites || {}),
      [PREVIOUS_WORLD_BACKUP_KEY]: backupRaw,
    };
    await commitStoryArchiveActivation(activation, archiveExpectedManifestRaw, writes);
    await hydrateStoryArchiveStore(true);
  } finally { release(); }
}
