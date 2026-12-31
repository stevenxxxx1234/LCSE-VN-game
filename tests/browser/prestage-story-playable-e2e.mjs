import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:5177';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5177', '--strictPort'], {
  stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: 'true' },
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });

async function waitForServer() {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error('Vite exited early: ' + serverOutput);
    try { if ((await fetch(origin)).ok) return; } catch { /* starting */ }
    await delay(250);
  }
  throw new Error('Vite did not become ready: ' + serverOutput);
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const context = await browser.newContext();
  const page = await context.newPage();
  const pageErrors = [];
  const browserConsoleErrors = [];
  const unexpectedRequests = [];
  let nextPromptContainsChoice = false;
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') browserConsoleErrors.push(message.text()); });
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => (document.body?.innerText || '').trim().length > 0
    && !document.body.innerText.includes('正在检查存档并恢复未完成的游戏操作...'), null, { timeout: 60_000 });

  const protagonistName = 'PRE真实开局主角';
  const fixture = await page.evaluate(async name => {
    const [{ useSettingsStore }, { useCharacterStore }] = await Promise.all([
      import('/stores/useSettingsStore.ts'), import('/stores/useCharacterStore.ts'),
    ]);
    useSettingsStore.setState({ aiConfig: { platform: 'custom', config: {
      textApiUrl: 'http://prestage-story.mock/v1', textApiKey: 'prestage-test', textModel: 'prestage-e2e',
    } } });
    const seed = useCharacterStore.getState().sanitizeAndCalculateStats({
      name, gender: '男性', age: 20, description: '用于验证实际开局与普通剧情推进。', skills: [],
    }, {});
    return { protagonist: { ...seed, name, gender: '男性', skills: [] } };
  }, protagonistName);

  const opening = '清晨，主角在安静的庭院中醒来，整理行装，确认今日的修行安排。';
  const next = '主角依照自己的选择检查庭院与随身物品，确认环境安全后开始今天的修行。';
  const choices = ['观察周围环境', '整理随身物品', '开始修行'];
  let templateCalls = 0, openingCalls = 0, mapCalls = 0, nextCalls = 0;
  await page.route('**/chat/completions', async route => {
    const body = route.request().postDataJSON();
    const prompt = String(body.messages?.filter(m => m.role === 'user').at(-1)?.content || '');
    let content;
    if (prompt.includes('请输出完整 InitialWorldTemplate JSON')) {
      templateCalls += 1;
      content = JSON.stringify({
        worldTitle: 'PRE真实流程验证世界', era: '当代', powerSystemName: '修炼体系',
        cultivationRankNames: ['凡人','炼体','开光','融合','心动','金丹','元婴','出窍','分神','合体','大乘','渡劫'],
        worldRules: '用于验证开局与剧情推进的合规测试世界。', openingHint: '从日常庭院场景开场。',
        characters: [{ name: protagonistName, gender: '男', age: 20, height: '175cm', bodyType: '普通', charm: 50,
          cultivationLevelName: '未入阶', preferencesText: '', goldAffinityTier: 1, woodAffinityTier: 1,
          waterAffinityTier: 1, fireAffinityTier: 1, earthAffinityTier: 1, windAffinityTier: 1, thunderAffinityTier: 1,
          cultivationAptitudeTier: 1, spiritAptitudeTier: 1, enlightenmentAptitueTier: 1, strengthAptitudeTier: 1,
          agilityAptitudeTier: 1, constitutionAptitudeTier: 1, charmAptitudeTier: 1,
          description: '一名与住步情回的并位主角。',  personalityTraitsText: '沉稳、谨慎。',
          motivation: '逐步了解世界并提升能力。', isProtagonist: true, identity: '主角', relationships: [] }],
        factions: [], mapRegions: [], cities: [],
      });
    } else if (prompt.includes('**世界背景:**') && prompt.includes('**主角设定:**')) {
      openingCalls += 1;
      content = JSON.stringify({ storySegment: { story: opening, choices, charactersInScene: [], affinityChanges: [], relationshipChanges: [], itemsInScene: [] }, protagonist: fixture.protagonist });
    } else if (prompt.includes('**Background:**') && prompt.includes('**World Description:**')) {
      mapCalls += 1; content = '{}';
    } else if (openingCalls > 0 && mapCalls > 0 && nextCalls === 0) {
      nextCalls += 1;
      nextPromptContainsChoice = prompt.includes(choices[0]);
      content = JSON.stringify({ storySegment: { story: next, choices: ['前往附近的修炼场','查看当前功法状态','与熟悉的人交谈'], charactersInScene: [], affinityChanges: [], relationshipChanges: [], itemsInScene: [] }, protagonist: fixture.protagonist });
    } else {
      unexpectedRequests.push(prompt.slice(0, 200));
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Unexpected request' }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { content } }] }) });
  });

  // Real SetupScreen controls: template generation, world creation and opening.
  await page.getByText('灵感火花', { exact: true }).waitFor();
  await page.locator('textarea').first().fill('一个平和的修炼世界，主角从日常生活开始逐步成长。');
  await page.getByRole('button', { name: 'AI 填写初始模板' }).click();
  await page.getByText('初始世界与人物模板', { exact: true }).waitFor({ timeout: 30_000 });
  await page.getByRole('button', { name: '确认最终生成' }).click();
  await page.getByText(opening, { exact: true }).waitFor({ timeout: 120_000 });
  await page.getByRole('button', { name: choices[0], exact: true }).waitFor();

  const start = await page.evaluate(async () => {
    const [{ useGameStore }, { useCharacterStore }, { useStoryArchiveStore }] = await Promise.all([
      import('/stores/useGameStore.ts'), import('/stores/useCharacterStore.ts'), import('/stores/useStoryArchiveStore.ts'),
    ]);
    const game = useGameStore.getState();
    return { phase: game.gamePhase, loading: game.isLoading, error: game.error || null,
      count: game.storyHistory.length, time: game.gameTimeInHours, version: game.worldVersion,
      protagonist: useCharacterStore.getState().getProtagonist()?.name || null,
      archiveHydrated: useStoryArchiveStore.getState().hydrated };
  });
  assert.equal(start.phase, 'PLAYING');
  assert.equal(start.loading, false);
  assert.equal(start.error, null);
  assert.equal(start.count, 1);
  assert.equal(start.protagonist, protagonistName);
  assert.equal(start.archiveHydrated, true);

  await page.getByRole('button', { name: choices[0], exact: true }).click();
  await page.waitForFunction(async () => {
    const { useGameStore } = await import('/stores/useGameStore.ts');
    return useGameStore.getState().isLoading;
  }, null, { timeout: 15_000 });
  await page.waitForFunction(async () => {
    const { useGameStore } = await import('/stores/useGameStore.ts');
    return !useGameStore.getState().isLoading;
  }, null, { timeout: 120_000 });
  const actionProbe = await page.evaluate(async () => {
    const { useGameStore } = await import('/stores/useGameStore.ts');
    const game = useGameStore.getState();
    return { storyCount: game.storyHistory.length, loading: game.isLoading, error: game.error || null,
      lastStory: game.storyHistory.at(-1)?.story || null };
  });
  if (actionProbe.storyCount !== 2 || actionProbe.error) {
    throw new Error('Ordinary story action failed before committing its second scene: ' + JSON.stringify({ actionProbe, nextCalls, nextPromptContainsChoice, unexpectedRequests, browserConsoleErrors, pageErrors }));
  }
  assert.equal(nextPromptContainsChoice, true, 'the selected UI choice must reach the narrative provider');
  assert.ok(actionProbe.lastStory, 'the second scene must contain committed narrative text');
  await page.waitForFunction(expectedStory => (document.body?.innerText || '').includes(expectedStory), actionProbe.lastStory, { timeout: 20_000 });
  await page.waitForFunction(async ({ before, expectedStory }) => {
    const [{ useGameStore }, { useStoryArchiveStore }] = await Promise.all([
      import('/stores/useGameStore.ts'), import('/stores/useStoryArchiveStore.ts'),
    ]);
    const game = useGameStore.getState(), archive = useStoryArchiveStore.getState();
    return !game.isLoading && game.storyHistory.length === 2 && game.gameTimeInHours > before
      && archive.hydrated && archive.pendingSegments.length === 0
      && archive.segments.some(segment => segment.story === expectedStory);
  }, { before: start.time, expectedStory: actionProbe.lastStory }, { timeout: 120_000 });

  let settled = false;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    await page.waitForTimeout(500);
    const probe = await page.evaluate(async () => {
      const [{ useGameStore }, { useStoryArchiveStore }] = await Promise.all([
        import('/stores/useGameStore.ts'), import('/stores/useStoryArchiveStore.ts'),
      ]);
      const game = useGameStore.getState(), archive = useStoryArchiveStore.getState();
      return { loading: game.isLoading, count: game.storyHistory.length, time: game.gameTimeInHours,
        version: game.worldVersion, pending: archive.pendingSegments.length, cursor: archive.cursor };
    });
    if (!probe.loading && probe.count === 2 && probe.time > start.time && probe.version > start.version && probe.pending === 0) {
      await page.waitForTimeout(500);
      const confirmation = await page.evaluate(async () => {
        const [{ useGameStore }, { useStoryArchiveStore }] = await Promise.all([
          import('/stores/useGameStore.ts'), import('/stores/useStoryArchiveStore.ts'),
        ]);
        const game = useGameStore.getState(), archive = useStoryArchiveStore.getState();
        return { loading: game.isLoading, count: game.storyHistory.length, time: game.gameTimeInHours,
          version: game.worldVersion, pending: archive.pendingSegments.length };
      });
      if (!confirmation.loading && confirmation.count === 2 && confirmation.time > start.time
          && confirmation.version > start.version && confirmation.pending === 0) {
        settled = true;
        break;
      }
    }
  }
  if (!settled) {
    const diagnostic = await page.evaluate(async () => {
      const [{ useGameStore }, { useStoryArchiveStore }] = await Promise.all([
        import('/stores/useGameStore.ts'), import('/stores/useStoryArchiveStore.ts'),
      ]);
      const game = useGameStore.getState(), archive = useStoryArchiveStore.getState();
      return { loading: game.isLoading, error: game.error || null, count: game.storyHistory.length,
        time: game.gameTimeInHours, version: game.worldVersion, pending: archive.pendingSegments.length,
        cursor: archive.cursor };
    });
    throw new Error('Story turn did not reach a stable quiescent state: ' + JSON.stringify(diagnostic));
  }

  const end = await page.evaluate(async () => {
    const [{ useGameStore }, { useStoryArchiveStore }] = await Promise.all([
      import('/stores/useGameStore.ts'), import('/stores/useStoryArchiveStore.ts'),
    ]);
    const game = useGameStore.getState(), archive = useStoryArchiveStore.getState();
    return { loading: game.isLoading, error: game.error || null, count: game.storyHistory.length,
      time: game.gameTimeInHours, version: game.worldVersion, cursor: archive.cursor,
      pending: archive.pendingSegments.length };
  });
  assert.equal(end.loading, false);
  assert.equal(end.error, null);
  assert.equal(end.count, 2);
  assert.ok(end.time > start.time);
  assert.ok(end.version > start.version);
  assert.equal(end.pending, 0);
  assert.deepEqual([templateCalls, openingCalls, mapCalls, nextCalls], [1, 1, 1, 1]);
  assert.deepEqual(unexpectedRequests, []);
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(browserConsoleErrors, []);
  console.log(JSON.stringify({ status: 'PASS', browser: 'Chromium', flow: 'SetupScreen -> world.initialize -> opening scene -> selected story choice -> second scene -> world tick -> archive commit', startTime: start.time, endTime: end.time, startVersion: start.version, endVersion: end.version, archiveCursor: end.cursor }));
  await context.close();
} finally {
  if (browser) await browser.close();
  if (server.exitCode === null) {
    server.kill('SIGTERM');
    await Promise.race([new Promise(resolve => server.once('exit', resolve)), delay(5_000)]);
    if (server.exitCode === null) server.kill('SIGKILL');
  }
}
