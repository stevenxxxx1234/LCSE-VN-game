import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:5174';
const server = spawn(process.execPath, [
  'node_modules/vite/bin/vite.js',
  '--host', '127.0.0.1',
  '--port', '5174',
  '--strictPort',
], {
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, CI: 'true' },
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });

async function waitForServer() {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error('Vite server exited early:\n' + serverOutput);
    try {
      const response = await fetch(origin);
      if (response.ok) return;
    } catch { /* server is still starting */ }
    await delay(250);
  }
  throw new Error('Vite server did not become ready:\n' + serverOutput);
}

async function waitForApplication(page) {
  await page.waitForFunction(() => {
    const text = document.body?.innerText || '';
    return text.trim().length > 0 && !text.includes('正在检查存档并恢复未完成的游戏操作...');
  }, null, { timeout: 60_000 });
  const blocked = await page.getByRole('alert').filter({ hasText: '存档恢复检查未通过，游戏已锁定' }).count();
  assert.equal(blocked, 0, 'browser startup must complete recovery before SaveBundle operations');
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await waitForApplication(page);
  await page.waitForFunction(async () => {
    const databases = await indexedDB.databases();
    return databases.some(database => database.name === 'vn_simulator_persist_v10');
  }, null, { timeout: 30_000 });

  // PRE-12/V548: seed ten game-calendar years of daily immutable scene history
  // through the production archive repository before exporting the SaveBundle.
  const archiveScale = await page.evaluate(async () => {
    const { appendStoryArchiveSegments, getActiveStoryArchiveManifest } =
      await import('/services/storyArchiveRepository.ts');
    const initial = await getActiveStoryArchiveManifest();
    if (initial.cursor !== 0) throw new Error('PRE-12/V548 requires a fresh empty archive fixture');
    for (let year = 0; year < 10; year += 1) {
      const segments = [];
      const worldTimeHoursBySegmentId = {};
      for (let day = 0; day < 360; day += 1) {
        const ordinal = year * 360 + day + 1;
        const id = `pre12-archive-day-${String(ordinal).padStart(4, '0')}`;
        segments.push({
          id,
          story: `PRE-12 ten-year archive fixture: committed game day ${ordinal}.`,
          choices: [],
          charactersInScene: [],
        });
        worldTimeHoursBySegmentId[id] = ordinal * 24;
      }
      await appendStoryArchiveSegments(segments, {
        participantCharacterIds: ['pre12-archive-character'],
        worldTimeHoursBySegmentId,
        turnId: `pre12-archive-game-year-${year + 1}`,
        worldVersion: year + 1,
        mode: 'cruise',
      });
    }
    const manifest = await getActiveStoryArchiveManifest();
    return { cursor: manifest.cursor, pageCount: manifest.pageCount };
  });
  assert.equal(archiveScale.cursor, 3_600, 'ten 360-day game years must persist 3,600 daily scenes');
  assert.ok(archiveScale.pageCount > 0, 'the live archive must contain immutable chunks');

  // PRE-04/V580: include canonical faction technique and book references in the SaveBundle.
  const factionCatalogSeed = await page.evaluate(async () => {
    const [{ useWorldStore }, { createDefaultFactionTechniqueOffers }, { canonicalizeFactionTechniqueCatalogs }] = await Promise.all([
      import('/stores/useWorldStore.ts'), import('/domain/factionAcademyRules.ts'), import('/domain/factionTechniqueCatalogRules.ts'),
    ]);
    const current = useWorldStore.getState(), factionId = 'pre12-save-faction-technique';
    const offers = createDefaultFactionTechniqueOffers({
      idPrefix: factionId, organizationType: 'sect', factionName: '存档验证宗门',
      factionDescription: '验证统一功法定义与典籍目录的存档闭合。', factionTier: 4, forceCultivation: true,
    }).slice(0, 2);
    const country = {
      id: 'pre12-save-faction-country', name: '存档验证地域', description: 'PRE-04 SaveBundle fixture。',
      cities: [], factions: [{
        id: factionId, name: '存档验证宗门', description: '验证统一功法定义与典籍目录的存档闭合。',
        tier: 4, organizationType: 'sect', members: [], learningOffers: [], techniqueOffers: offers,
        libraryOffers: [], jobOpenings: [],
      }],
    };
    const plan = canonicalizeFactionTechniqueCatalogs([...(current.countries || []), country], current.techniqueLibrary || [], 0);
    useWorldStore.setState({ countries: plan.countries, techniqueLibrary: [...(current.techniqueLibrary || []), ...plan.definitionsToCreate] });
    const faction = plan.countries.flatMap(row => row.factions || []).find(row => row.id === factionId);
    const offer = faction.techniqueOffers[0], book = faction.libraryOffers.find(row => row.sourceOfferId === offer.id);
    return { factionId, offerId: offer.id, definitionId: offer.definitionId, definitionVersion: offer.definitionVersion,
      bookId: book.id, bookDefinitionId: book.definitionId, bookDefinitionVersion: book.definitionVersion,
      libraryDefinitionPresent: [...(current.techniqueLibrary || []), ...plan.definitionsToCreate].some(row =>
        row.definitionId === offer.definitionId && row.definitionVersion === offer.definitionVersion) };
  });
  await page.evaluate(async () => {
    const { flushPendingStorageWrites } = await import('/services/persistentStorage.ts');
    await flushPendingStorageWrites();
  });

  const before = await page.evaluate(async () => {
    const { useGameStore } = await import('/stores/useGameStore.ts');
    const { getActiveStoryArchiveManifest } = await import('/services/storyArchiveRepository.ts');
    const manifest = await getActiveStoryArchiveManifest();
    const { useWorldStore } = await import('/stores/useWorldStore.ts');
    const world = useWorldStore.getState();
    const faction = world.countries.flatMap(row => row.factions || []).find(row => row.id === 'pre12-save-faction-technique');
    const offer = faction?.techniqueOffers?.[0], book = faction?.libraryOffers?.find(row => row.sourceOfferId === offer?.id);
    return {
      gameTimeInHours: useGameStore.getState().gameTimeInHours,
      archiveCursor: manifest.cursor,
      factionCatalog: { factionId: faction?.id, offerId: offer?.id, definitionId: offer?.definitionId,
        definitionVersion: offer?.definitionVersion, bookId: book?.id, bookDefinitionId: book?.definitionId,
        bookDefinitionVersion: book?.definitionVersion, libraryDefinitionPresent: world.techniqueLibrary.some(row =>
          row.definitionId === offer?.definitionId && row.definitionVersion === offer?.definitionVersion) },
    };
  });

  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
  await page.evaluate(async () => {
    const { exportFullSave } = await import('/services/persistentStorage.ts');
    await exportFullSave();
  });
  const download = await downloadPromise;
  const downloadPath = await download.path();
  assert.ok(downloadPath, 'SaveBundle export must produce a real browser download');
  const bundleText = await readFile(downloadPath, 'utf8');
  const bundle = JSON.parse(bundleText);
  assert.equal(typeof bundle.checksum, 'string');
  assert.ok(bundle.data && typeof bundle.data === 'object');
  assert.equal(bundle.storyArchive?.mode, 'embedded',
    'standalone browser export must embed the complete immutable StoryArchive payload');
  assert.equal(bundle.storyArchive.manifest.cursor, 3_600,
    'standalone export must retain all ten years of daily history');
  assert.equal(bundle.storyArchive.pages.length, 225,
    '3,600 scenes must flatten into 225 fixed-size 16-scene archive chunks');
  assert.equal(bundle.storyArchive.pages.at(-1).entries.at(-1).segment.id, 'pre12-archive-day-3600',
    'the final day must survive the complete archive export');

  const validation = await page.evaluate(async text => {
    const { validateSaveBundle } = await import('/domain/saveBundleContract.ts');
    const result = validateSaveBundle(JSON.parse(text));
    return { ok: result.ok, error: result.error || null, legacy: result.legacy || false };
  }, bundleText);
  assert.equal(validation.ok, true, validation.error || 'exported SaveBundle must pass the production validator');
  assert.equal(validation.legacy, false, 'current browser export must remain a current-format SaveBundle');

  // A modified final chunk must be rejected before any live world/archive write.
  const corruptedBundleText = await page.evaluate(text => {
    const value = JSON.parse(text);
    value.storyArchive.pages.at(-1).entries.at(-1).segment.story += ' tampered';
    return JSON.stringify(value);
  }, bundleText);
  const corruptedImport = await page.evaluate(async text => {
    const { importFullSave } = await import('/services/persistentStorage.ts');
    try {
      await importFullSave(new File([text], 'tampered-ten-year.vnsave.json', { type: 'application/json' }));
      return { rejected: false, message: null };
    } catch (error) {
      return { rejected: true, message: error instanceof Error ? error.message : String(error) };
    }
  }, corruptedBundleText);
  assert.equal(corruptedImport.rejected, true, 'tampered embedded archive must fail closed');
  const unchangedAfterRejectedImport = await page.evaluate(async () => {
    const { useGameStore } = await import('/stores/useGameStore.ts');
    const { getActiveStoryArchiveManifest } = await import('/services/storyArchiveRepository.ts');
    const manifest = await getActiveStoryArchiveManifest();
    const { useWorldStore } = await import('/stores/useWorldStore.ts');
    const world = useWorldStore.getState();
    const faction = world.countries.flatMap(row => row.factions || []).find(row => row.id === 'pre12-save-faction-technique');
    const offer = faction?.techniqueOffers?.[0], book = faction?.libraryOffers?.find(row => row.sourceOfferId === offer?.id);
    return { gameTimeInHours: useGameStore.getState().gameTimeInHours, archiveCursor: manifest.cursor,
      factionCatalog: { definitionId: offer?.definitionId, definitionVersion: offer?.definitionVersion,
        bookDefinitionId: book?.definitionId, bookDefinitionVersion: book?.definitionVersion } };
  });
  assert.equal(unchangedAfterRejectedImport.gameTimeInHours, before.gameTimeInHours);
  assert.equal(unchangedAfterRejectedImport.archiveCursor, 3_600,
    'rejected archive import must preserve the ten-year live manifest and cursor');
  assert.deepEqual(unchangedAfterRejectedImport.factionCatalog, { definitionId: before.factionCatalog.definitionId, definitionVersion: before.factionCatalog.definitionVersion, bookDefinitionId: before.factionCatalog.bookDefinitionId, bookDefinitionVersion: before.factionCatalog.bookDefinitionVersion }, 'rejected import must preserve faction technique references');

  await page.evaluate(async expected => {
    const [
      { useGameStore },
      { flushPendingStorageWrites },
    ] = await Promise.all([
      import('/stores/useGameStore.ts'),
      import('/services/persistentStorage.ts'),
    ]);
    useGameStore.setState({ gameTimeInHours: expected.gameTimeInHours + 48 });
    await flushPendingStorageWrites();
  }, before);

  const mutated = await page.evaluate(async () => {
    const { useGameStore } = await import('/stores/useGameStore.ts');
    return useGameStore.getState().gameTimeInHours;
  });
  assert.equal(mutated, before.gameTimeInHours + 48,
    'the deliberately mutated state must be durable before import');

  await page.evaluate(async text => {
    const { importFullSave } = await import('/services/persistentStorage.ts');
    const file = new File([text], 'browser-roundtrip.vnsave.json', { type: 'application/json' });
    await importFullSave(file);
  }, bundleText);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForApplication(page);
  await page.waitForFunction(async expected => {
    const [
      { useGameStore },
      { useStoryArchiveStore },
    ] = await Promise.all([
      import('/stores/useGameStore.ts'),
      import('/stores/useStoryArchiveStore.ts'),
    ]);
    return useGameStore.getState().gameTimeInHours === expected.gameTimeInHours
      && useStoryArchiveStore.getState().cursor === expected.archiveCursor;
  }, before, { timeout: 60_000 });

  const restoredArchive = await page.evaluate(async () => {
    const { useStoryArchiveStore } = await import('/stores/useStoryArchiveStore.ts');
    const { getActiveStoryArchiveManifest, getStoryArchivePage } =
      await import('/services/storyArchiveRepository.ts');
    const manifest = await getActiveStoryArchiveManifest();
    const finalPage = await getStoryArchivePage(manifest.activeGenerationId, 3_584, 16);
    const { useWorldStore } = await import('/stores/useWorldStore.ts');
    const world = useWorldStore.getState();
    const faction = world.countries.flatMap(row => row.factions || []).find(row => row.id === 'pre12-save-faction-technique');
    const offer = faction?.techniqueOffers?.[0], book = faction?.libraryOffers?.find(row => row.sourceOfferId === offer?.id);
    return {
      storeCursor: useStoryArchiveStore.getState().cursor, manifestCursor: manifest.cursor,
      finalSceneId: finalPage.at(-1)?.id || null, finalSceneStory: finalPage.at(-1)?.story || null,
      factionCatalog: { factionId: faction?.id, offerId: offer?.id, definitionId: offer?.definitionId,
        definitionVersion: offer?.definitionVersion, bookId: book?.id, bookDefinitionId: book?.definitionId,
        bookDefinitionVersion: book?.definitionVersion, libraryDefinitionPresent: world.techniqueLibrary.some(row =>
          row.definitionId === offer?.definitionId && row.definitionVersion === offer?.definitionVersion) },
    };
  });
  assert.equal(restoredArchive.storeCursor, 3_600);
  assert.equal(restoredArchive.manifestCursor, 3_600);
  assert.equal(restoredArchive.finalSceneId, 'pre12-archive-day-3600');
  assert.equal(restoredArchive.finalSceneStory, 'PRE-12 ten-year archive fixture: committed game day 3600.');
  assert.deepEqual(restoredArchive.factionCatalog, factionCatalogSeed, 'SaveBundle import must restore exact faction offer, book and canonical definition references');

  // PRE-12/V549: restore the automatically captured pre-import backup. The
  // backup must recover the exact pre-import world time and archive reference.
  await page.evaluate(async () => {
    const { restoreLatestPreImportBackup } = await import('/services/persistentStorage.ts');
    await restoreLatestPreImportBackup();
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForApplication(page);
  await page.waitForFunction(async expected => {
    const [
      { useGameStore },
      { useStoryArchiveStore },
    ] = await Promise.all([
      import('/stores/useGameStore.ts'),
      import('/stores/useStoryArchiveStore.ts'),
    ]);
    return useGameStore.getState().gameTimeInHours === expected.gameTimeInHours + 48
      && useStoryArchiveStore.getState().cursor === expected.archiveCursor;
  }, before, { timeout: 60_000 });
  const restoredPreImportBackup = await page.evaluate(async () => {
    const { useGameStore } = await import('/stores/useGameStore.ts');
    const { getActiveStoryArchiveManifest, getStoryArchivePage } =
      await import('/services/storyArchiveRepository.ts');
    const manifest = await getActiveStoryArchiveManifest();
    const finalPage = await getStoryArchivePage(manifest.activeGenerationId, 3_584, 16);
    const { useWorldStore } = await import('/stores/useWorldStore.ts');
    const world = useWorldStore.getState();
    const faction = world.countries.flatMap(row => row.factions || []).find(row => row.id === 'pre12-save-faction-technique');
    const offer = faction?.techniqueOffers?.[0], book = faction?.libraryOffers?.find(row => row.sourceOfferId === offer?.id);
    return {
      gameTimeInHours: useGameStore.getState().gameTimeInHours, archiveCursor: manifest.cursor,
      finalSceneId: finalPage.at(-1)?.id || null, finalSceneStory: finalPage.at(-1)?.story || null,
      factionCatalog: { factionId: faction?.id, offerId: offer?.id, definitionId: offer?.definitionId,
        definitionVersion: offer?.definitionVersion, bookId: book?.id, bookDefinitionId: book?.definitionId,
        bookDefinitionVersion: book?.definitionVersion, libraryDefinitionPresent: world.techniqueLibrary.some(row =>
          row.definitionId === offer?.definitionId && row.definitionVersion === offer?.definitionVersion) },
    };
  });
  assert.equal(restoredPreImportBackup.gameTimeInHours, before.gameTimeInHours + 48,
    'pre-import backup must restore the exact prior GameStore time');
  assert.equal(restoredPreImportBackup.archiveCursor, 3_600,
    'pre-import backup must restore the prior ten-year archive cursor');
  assert.equal(restoredPreImportBackup.finalSceneId, 'pre12-archive-day-3600');
  assert.equal(restoredPreImportBackup.finalSceneStory, 'PRE-12 ten-year archive fixture: committed game day 3600.');
  assert.deepEqual(restoredPreImportBackup.factionCatalog, factionCatalogSeed, 'pre-import backup must restore faction technique catalog and library references');

  assert.deepEqual(pageErrors, [],
    'browser SaveBundle export/import must not produce uncaught page errors: ' + pageErrors.join('; '));
  console.log(JSON.stringify({
    status: 'PASS',
    browser: 'Chromium',
    database: 'vn_simulator_persist_v10',
    bundleFormat: bundle.format,
    gameSchemaVersion: bundle.gameSchemaVersion,
    archiveMode: bundle.storyArchive.mode,
    archiveScenes: bundle.storyArchive.manifest.cursor,
    archiveChunks: bundle.storyArchive.pages.length,
    rejectedTamperedArchive: corruptedImport.rejected,
    restoredFinalSceneId: restoredArchive.finalSceneId,
    restoredPreImportBackupGameTime: restoredPreImportBackup.gameTimeInHours,
    restoredPreImportBackupCursor: restoredPreImportBackup.archiveCursor,
    restoredPreImportBackupFinalSceneId: restoredPreImportBackup.finalSceneId,
    restoredGameTime: before.gameTimeInHours,
    restoredArchiveCursor: before.archiveCursor,
  }));
  await context.close();
} finally {
  if (browser) await browser.close();
  if (server.exitCode === null) {
    server.kill('SIGTERM');
    await Promise.race([
      new Promise(resolve => server.once('exit', resolve)),
      delay(5_000),
    ]);
    if (server.exitCode === null) server.kill('SIGKILL');
  }
}
