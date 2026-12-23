import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';
import ts from 'typescript';

const sourcePath = path.resolve('services/generatedWorldSaveService.ts');
const keys = [
  'visualNovelSetupSettings_v3', 'visualNovelGameState_v9', 'visualNovelCharacterState_v10',
  'visualNovelInventoryState_v1', 'visualNovelCharacterInventories_v1', 'visualNovelSystemInventory_v1',
  'visualNovelWorldState_v2', 'visualNovelRelationEdges_v18', 'visualNovelJournalState_v1',
  'visualNovelEroticStatus_v9', 'visualNovelTurnHistory_v1', 'visualNovelDomainEventJournal_v1',
  'visualNovelLcseRuntime_v1', 'visualNovelStoryArchive_v1',
];
const stored = new Map();
const atomics = [];
let barrierCount = 0;
let flushJournalCount = 0;
let pendingFlushCount = 0;
const currentGame = {
  gamePhase: 'PLAYING', storyHistory: [{ id: 'scene-1', story: '当前窗口剧情1' }, { id: 'scene-2', story: '当前窗口剧情2' }],
  gameTimeInHours: 123.5, startYear: 10, worldVersion: 17, isLoading: false, isStoryCruising: false,
};
const protagonist = { characterId: 'char_12345678', name: '主角' };
const archive = { cursor: 5, segments: Array.from({ length: 5 }, (_, i) => ({ id: `scene-${i + 1}`, story: `完整历史${i + 1}` })) };
let archiveGenerationCounter = 0;
let activeArchiveManifest = { format: 'vn-simulator-story-archive', schemaVersion: 2, worldId: 'world-live', activeGenerationId: 'archive-live', cursor: 5, pageCount: 5, updatedAt: new Date().toISOString() };
const immutableSnapshot = () => {
  const generationId = `archive-sealed-${++archiveGenerationCounter}`;
  const manifest = { ...activeArchiveManifest, activeGenerationId: generationId, updatedAt: new Date().toISOString() };
  return { reference: { mode: 'local-reference', generationId, worldId: manifest.worldId, cursor: manifest.cursor, pageCount: manifest.pageCount }, manifest, storageWrites: { [`visualNovelStoryArchiveV2:generation:${generationId}`]: JSON.stringify({ generationId, status: 'sealed' }) } };
};
const initialWorld = { gamePhase: 'PLAYING', countries: [{ id: 'country-1' }] };
for (const [index, key] of keys.entries()) stored.set(key, key === 'visualNovelSetupSettings_v3'
  ? JSON.stringify({ sparkText: 'draft template', template: { worldTitle: '当前模板草稿' } })
  : JSON.stringify({ state: { marker: `old-${index}`, key } , version: 1 }));
stored.set('visualNovelStoryArchive_v1', JSON.stringify(activeArchiveManifest));

const saveBundle = (data, storyArchive = undefined) => ({ format: 'test-save', data: structuredClone(data), ...(storyArchive ? { storyArchive: structuredClone(storyArchive) } : {}), checksum: 'test' });
const stubs = {
  '../domain/saveBundleContract': {
    CURRENT_GAME_SAVE_KEYS: keys,
    CURRENT_GAME_SCHEMA_VERSION: 30,
    MAX_SAVE_BUNDLE_BYTES: 50 * 1024 * 1024,
    createSaveBundle: ({ data, storyArchive }) => saveBundle(data, storyArchive),
    createSaveReplacementData: bundle => Object.fromEntries(keys.map(key => [key, bundle.data[key] ?? null])),
    validateSaveBundle: value => value?.data ? ({ ok: true, bundle: value }) : ({ ok: false, error: 'invalid fake bundle' }),
  },
  './persistentStorage': {
    idbStorage: { getItem: async key => stored.get(key) ?? null },
    flushPendingStorageWrites: async () => { pendingFlushCount += 1; },
    idbWriteManyAtomic: async writes => { atomics.push(structuredClone(writes)); for (const [key, value] of Object.entries(writes)) { if (value === null) stored.delete(key); else stored.set(key, value); } },
    idbCompareAndWriteManyAtomic: async (expected, writes) => {
      for (const [key, value] of Object.entries(expected)) {
        if ((stored.get(key) ?? null) !== value) throw new Error(`CAS conflict for ${key}`);
      }
      atomics.push(structuredClone(writes));
      for (const [key, value] of Object.entries(writes)) { if (value === null) stored.delete(key); else stored.set(key, value); }
    },
  },
  './turnTransaction': { acquireSaveBarrier: () => { barrierCount += 1; let released = false; return () => { if (!released) { released = true; barrierCount -= 1; } }; } },
  './domainEventJournal': { flushDomainEventJournal: async () => { flushJournalCount += 1; } },
  '../stores/useGameStore': { useGameStore: { getState: () => currentGame } },
  '../stores/useCharacterStore': { useCharacterStore: { getState: () => ({ getProtagonist: () => protagonist, getAllCharacters: () => [protagonist] }) } },
  '../stores/useWorldStore': { useWorldStore: { getState: () => ({ countries: initialWorld.countries }) } },
  '../stores/useStoryArchiveStore': { useStoryArchiveStore: { getState: () => archive }, hydrateStoryArchiveStore: async () => {} },
  './storyArchiveRepository': {
    STORY_ARCHIVE_MANIFEST_KEY: 'visualNovelStoryArchive_v1',
    prepareImmutableStoryArchiveSnapshot: async () => immutableSnapshot(),
    getStoryArchiveManifestRaw: async () => stored.get('visualNovelStoryArchive_v1') ?? null,
    prepareStoryArchivePayloadActivation: async reference => {
      if (reference?.mode !== 'local-reference') return null;
      const expectedManifestRaw = stored.get('visualNovelStoryArchive_v1') ?? null;
      const generationId = `archive-active-${++archiveGenerationCounter}`;
      const manifest = { ...JSON.parse(expectedManifestRaw), activeGenerationId: generationId, worldId: reference.worldId, cursor: reference.cursor, pageCount: 0, updatedAt: new Date().toISOString() };
      return {
        manifest,
        expectedManifestRaw,
        storageWrites: {
          [`visualNovelStoryArchiveV2:generation:${generationId}`]: JSON.stringify({ generationId, status: 'active', baseGenerationId: reference.generationId, baseCursor: reference.cursor }),
          visualNovelStoryArchive_v1: JSON.stringify(manifest),
        },
      };
    },
    commitStoryArchiveActivation: async (activation, expectedManifestRaw, writes) => {
      await stubs['./persistentStorage'].idbCompareAndWriteManyAtomic({
        visualNovelStoryArchive_v1: activation ? activation.expectedManifestRaw : expectedManifestRaw,
      }, writes);
    },
  },
  '../types': { GamePhase: { PLAYING: 'PLAYING', SETUP: 'SETUP' } },
};
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (Object.prototype.hasOwnProperty.call(stubs, request)) return stubs[request];
  return originalLoad.call(this, request, parent, isMain);
};
try {
  const source = fs.readFileSync(sourcePath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const serviceModule = new Module(sourcePath);
  serviceModule.filename = sourcePath;
  serviceModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
  serviceModule._compile(compiled, sourcePath);
  const { saveGeneratedWorld, listGeneratedWorldSaves, loadGeneratedWorldSave, restorePreviousGeneratedWorldLoadBackup, hasPreviousGeneratedWorldLoadBackup } = serviceModule.exports;

  const saved = await saveGeneratedWorld('第123小时存档');
  assert.equal(saved.sceneCount, 5, 'saved scene count comes from the archive cursor, not the bounded UI history');
  assert.equal(saved.gameTimeInHours, 123.5);
  assert.equal(saved.worldVersion, 17);
  assert.equal(JSON.parse(saved.bundle.data.visualNovelStoryArchive_v1).activeGenerationId, saved.bundle.storyArchive.generationId, 'slot manifest points to the immutable sealed generation');
  assert.equal(saved.bundle.storyArchive.mode, 'local-reference', 'world slot stores a local immutable archive reference, not full scene bodies');
  assert.equal(saved.bundle.data.visualNovelSetupSettings_v3, null, 'generated-world slot must not overwrite independent initial-template draft');
  assert.equal(barrierCount, 0, 'save barrier always releases after snapshot creation');
  assert.equal(flushJournalCount, 1);
  assert.equal(pendingFlushCount, 1);
  assert.equal(atomics.length, 1, 'slot catalog is committed atomically');
  assert.equal((await listGeneratedWorldSaves()).length, 1);

  // Replace the live world with distinguishable values, then load the saved point-in-time image.
  for (const key of keys) stored.set(key, JSON.stringify({ state: { marker: `new-${key}` }, version: 1 }));
  const currentTemplate = JSON.stringify({ sparkText: 'new template draft', templateLibraryRecordId: 'template-current' });
  stored.set('visualNovelSetupSettings_v3', currentTemplate);
  await loadGeneratedWorldSave(saved.id);
  assert.notEqual(stored.get('visualNovelStoryArchive_v1'), saved.bundle.data.visualNovelStoryArchive_v1, 'load activates a fresh writable branch from the immutable slot cursor');
  assert.equal(JSON.parse(stored.get('visualNovelStoryArchive_v1')).cursor, saved.bundle.storyArchive.cursor, 'activated branch preserves the saved historical cursor');
  assert.equal(stored.get('visualNovelGameState_v9'), saved.bundle.data.visualNovelGameState_v9, 'load restores captured game state');
  assert.equal(stored.get('visualNovelSetupSettings_v3'), currentTemplate, 'load preserves current initial-world template draft');
  assert.equal(await hasPreviousGeneratedWorldLoadBackup(), true, 'load retains pre-load world backup');
  assert.ok(atomics.length >= 2, 'world load is one atomic replacement operation');

  await restorePreviousGeneratedWorldLoadBackup();
  assert.equal(stored.get('visualNovelSetupSettings_v3'), currentTemplate, 'restoring pre-load world also retains current template draft');
  assert.equal(JSON.parse(stored.get('visualNovelGameState_v9')).state.marker, 'new-visualNovelGameState_v9', 'pre-load backup restores exact prior game state');
  assert.equal(await hasPreviousGeneratedWorldLoadBackup(), false, 'successful previous-world restore consumes only its one-shot backup');
  assert.equal(barrierCount, 0, 'all world operations release save barrier');
  console.log('V373 generated-world service integration: complete archive capture, named slot persistence, point-in-time world restore, template preservation and pre-load rollback passed.');
} finally {
  Module._load = originalLoad;
}
