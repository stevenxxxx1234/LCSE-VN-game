import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:5178';
const server = spawn(process.execPath, [
  'node_modules/vite/bin/vite.js', 'preview',
  '--host', '127.0.0.1', '--port', '5178', '--strictPort',
], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: 'true' } });
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });

async function waitForServer() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error('Vite preview exited early: ' + serverOutput);
    try { if ((await fetch(origin)).ok) return; } catch { /* preview server starting */ }
    await delay(200);
  }
  throw new Error('Vite preview did not become ready: ' + serverOutput);
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  const pageErrors = [];
  const failedResponses = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('response', response => {
    if (response.url().startsWith(origin) && response.status() >= 400) {
      failedResponses.push({ url: response.url(), status: response.status() });
    }
  });
  await page.goto(origin, { waitUntil: 'networkidle', timeout: 30_000 });
  await page.getByText('灵感火花', { exact: true }).waitFor({ timeout: 20_000 });
  assert.equal(await page.getByRole('button', { name: 'AI 填写初始模板' }).isVisible(), true);
  assert.ok(await page.locator('textarea').count() > 0, 'the production setup screen must expose its world-creation input');
  assert.deepEqual(pageErrors, [], 'the production bundle must not throw uncaught browser exceptions');
  assert.deepEqual(failedResponses, [], 'the production bundle must load all same-origin assets successfully');
  console.log(JSON.stringify({
    status: 'PASS',
    browser: 'Chromium',
    mode: 'Vite production preview',
    origin,
    setupScreen: 'visible',
    worldCreationInput: 'visible',
    pageErrors: pageErrors.length,
    failedResponses: failedResponses.length,
  }));
  await page.close();
} finally {
  if (browser) await browser.close();
  if (server.exitCode === null) {
    server.kill('SIGTERM');
    await Promise.race([new Promise(resolve => server.once('exit', resolve)), delay(5_000)]);
    if (server.exitCode === null) server.kill('SIGKILL');
  }
}
