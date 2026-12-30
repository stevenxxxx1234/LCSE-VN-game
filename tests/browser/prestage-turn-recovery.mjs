import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:5173';
const server = spawn(process.execPath, [
  'node_modules/vite/bin/vite.js',
  '--host', '127.0.0.1',
  '--port', '5173',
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
  assert.equal(blocked, 0, 'browser startup must complete recovery rather than render the fail-closed recovery screen');
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const context = await browser.newContext();
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await waitForApplication(page);
  await page.waitForFunction(async () => {
    const databases = await indexedDB.databases();
    return databases.some(database => database.name === 'vn_simulator_persist_v10');
  }, null, { timeout: 30_000 });

  const interrupted = await page.evaluate(async () => {
    const [
      { useGameStore },
      { useStoryArchiveStore },
      { beginTurnTransaction },
      { flushPendingStorageWrites },
    ] = await Promise.all([
      import('/stores/useGameStore.ts'),
      import('/stores/useStoryArchiveStore.ts'),
      import('/services/turnTransaction.ts'),
      import('/services/persistentStorage.ts'),
    ]);

    const beforeTime = useGameStore.getState().gameTimeInHours;
    const beforeCursor = useStoryArchiveStore.getState().cursor;
    if (!Number.isFinite(beforeTime) || !Number.isSafeInteger(beforeCursor)) {
      throw new Error('Browser fixture did not hydrate authoritative GameStore/StoryArchive state.');
    }

    // Persist a real production TurnTransaction rollback point, then simulate a
    // browser crash after world-time and append-only archive writes but before commit.
    const transactionId = await beginTurnTransaction('story');
    const segmentId = 'browser-recovery-scene-' + transactionId;
    useGameStore.setState({ gameTimeInHours: beforeTime + 24 });
    await useStoryArchiveStore.getState().appendSegments([{
      id: segmentId,
      story: 'PRE-STAGE browser interruption recovery fixture',
    }], {
      mode: 'story',
      worldTimeHours: beforeTime + 24,
      worldVersion: useGameStore.getState().worldVersion || 0,
      turnId: transactionId,
      sourceTransactionId: transactionId,
    });
    await flushPendingStorageWrites();

    return {
      beforeTime,
      beforeCursor,
      afterTime: useGameStore.getState().gameTimeInHours,
      afterCursor: useStoryArchiveStore.getState().cursor,
      transactionId,
      segmentId,
    };
  });

  assert.equal(interrupted.afterTime, interrupted.beforeTime + 24,
    'the simulated uncommitted world-time mutation must be durable before reload');
  assert.equal(interrupted.afterCursor, interrupted.beforeCursor + 1,
    'the simulated archive append must be durable before reload');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForApplication(page);
  await page.waitForFunction(async expected => {
    const [
      { useGameStore },
      { useStoryArchiveStore },
      { useTurnHistoryStore },
    ] = await Promise.all([
      import('/stores/useGameStore.ts'),
      import('/stores/useStoryArchiveStore.ts'),
      import('/stores/useTurnHistoryStore.ts'),
    ]);
    const game = useGameStore.getState();
    const archive = useStoryArchiveStore.getState();
    const history = useTurnHistoryStore.getState();
    return game.gameTimeInHours === expected.beforeTime
      && archive.cursor === expected.beforeCursor
      && !archive.segments.some(segment => segment.id === expected.segmentId)
      && !history.snapshots.some(snapshot => snapshot.id === expected.transactionId);
  }, interrupted, { timeout: 60_000 });

  assert.deepEqual(pageErrors, [],
    'browser startup/recovery must not produce uncaught page errors: ' + pageErrors.join('; '));
  console.log(JSON.stringify({
    status: 'PASS',
    browser: 'Chromium',
    database: 'vn_simulator_persist_v10',
    recoveredGameTime: interrupted.beforeTime,
    restoredArchiveCursor: interrupted.beforeCursor,
    removedInterruptedTransaction: interrupted.transactionId,
    removedUncommittedArchiveSegment: interrupted.segmentId,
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
