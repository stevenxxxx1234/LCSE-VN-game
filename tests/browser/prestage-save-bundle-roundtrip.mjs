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

  const before = await page.evaluate(async () => {
    const { useGameStore } = await import('/stores/useGameStore.ts');
    const { useStoryArchiveStore } = await import('/stores/useStoryArchiveStore.ts');
    return {
      gameTimeInHours: useGameStore.getState().gameTimeInHours,
      archiveCursor: useStoryArchiveStore.getState().cursor,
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

  const validation = await page.evaluate(async text => {
    const { validateSaveBundle } = await import('/domain/saveBundleContract.ts');
    const result = validateSaveBundle(JSON.parse(text));
    return { ok: result.ok, error: result.error || null, legacy: result.legacy || false };
  }, bundleText);
  assert.equal(validation.ok, true, validation.error || 'exported SaveBundle must pass the production validator');
  assert.equal(validation.legacy, false, 'current browser export must remain a current-format SaveBundle');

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

  assert.deepEqual(pageErrors, [],
    'browser SaveBundle export/import must not produce uncaught page errors: ' + pageErrors.join('; '));
  console.log(JSON.stringify({
    status: 'PASS',
    browser: 'Chromium',
    database: 'vn_simulator_persist_v10',
    bundleFormat: bundle.format,
    gameSchemaVersion: bundle.gameSchemaVersion,
    archiveMode: bundle.storyArchive.mode,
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
