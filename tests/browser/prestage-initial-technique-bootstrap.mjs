import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:5175';
const server = spawn(process.execPath, [
  'node_modules/vite/bin/vite.js',
  '--host', '127.0.0.1',
  '--port', '5175',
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
  assert.equal(blocked, 0, 'browser startup must complete IndexedDB recovery before opening-world bootstrap');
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
  let protagonistFixture = null;
  let initialGameDataCalls = 0;
  let cultivationMapCalls = 0;

  await page.route('**/chat/completions', async route => {
    const body = JSON.parse(route.request().postData() || '{}');
    const userPrompt = body.messages?.find(message => message.role === 'user')?.content || '';
    let content;
    if (userPrompt.includes('**世界背景:**') && userPrompt.includes('**主角设定:**')) {
      initialGameDataCalls += 1;
      content = JSON.stringify({
        storySegment: {
          story: '测试主角在清晨的庭院中醒来，整理行装，准备开始修行。',
          choices: ['观察周围环境', '整理随身物品', '开始修行'],
          charactersInScene: [],
        },
        protagonist: protagonistFixture,
      });
    } else if (userPrompt.includes('**Background:**') && userPrompt.includes('**World Description:**')) {
      cultivationMapCalls += 1;
      content = '{}';
    } else {
      throw new Error('Unexpected AI request in V550 opening-world fixture: ' + userPrompt.slice(0, 160));
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ choices: [{ message: { content } }] }),
    });
  });

  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await waitForApplication(page);
  const prepared = await page.evaluate(async () => {
    const [{ useSettingsStore }, { useCharacterStore }] = await Promise.all([
      import('/stores/useSettingsStore.ts'),
      import('/stores/useCharacterStore.ts'),
    ]);
    useSettingsStore.setState({
      aiConfig: {
        platform: 'custom',
        config: {
          textApiUrl: 'http://v550-mock.local/v1',
          textApiKey: 'v550-test-key',
          textModel: 'v550-opening-fixture',
        },
      },
    });
    const seed = useCharacterStore.getState().sanitizeAndCalculateStats({
      name: 'V550测试主角',
      gender: '男性',
      age: 20,
      description: '用于验证初始功法库引导的测试角色。',
      skills: [],
    }, {});
    const rawSkill = {
      id: 'browser-opening-main-heart',
      name: '开局主修心法',
      description: '用于验证初始世界创建时功法定义与角色引用同步写入。',
      category: 'technique',
      subCategory: '主修心法',
      tier: 4,
      potentialTier: 4,
      qualityTier: 2,
      proficiency: 88,
      currentEP: 88,
      uses: 5,
      effectProfile: {
        techniqueEffectKind: 'amplification',
        cultivationGrowthBonusBps: 999999,
        spiritGrowthBonusBps: 999999,
      },
    };
    return { protagonist: { ...seed, name: 'V550测试主角', gender: '男性', skills: [rawSkill] } };
  });
  protagonistFixture = prepared.protagonist;

  const opening = await page.evaluate(async () => {
    const { startGame } = await import('/services/actionHandler.ts');
    await startGame(
      '主角姓名：V550测试主角，性别：男性，年龄：20岁。',
      '这是一个修行世界，境界分为练气、筑基。',
      null,
    );
    const [{ useCharacterStore }, { useWorldStore }, { useGameStore }] = await Promise.all([
      import('/stores/useCharacterStore.ts'),
      import('/stores/useWorldStore.ts'),
      import('/stores/useGameStore.ts'),
    ]);
    const protagonist = useCharacterStore.getState().getProtagonist();
    const library = useWorldStore.getState().techniqueLibrary;
    return {
      error: useGameStore.getState().error || null,
      protagonist: protagonist ? {
        name: protagonist.name,
        gender: protagonist.gender,
        skills: protagonist.skills,
      } : null,
      library: library.map(definition => ({
        definitionId: definition.definitionId,
        definitionVersion: definition.definitionVersion,
        source: definition.source,
        createdBy: definition.createdBy,
        potentialTier: definition.potentialTier,
        effectProfile: definition.effectProfile,
      })),
    };
  });

  assert.equal(initialGameDataCalls, 1, 'the opening AI fixture must be consumed once');
  assert.equal(cultivationMapCalls, 1, 'the cultivation map fixture must be consumed once');
  assert.equal(opening.error, null, 'the production world.initialize command must commit successfully');
  assert.ok(opening.protagonist, 'the production startGame path must create the protagonist');
  assert.equal(opening.protagonist.name, 'V550测试主角');
  assert.equal(opening.protagonist.skills.length, 1);
  assert.equal(opening.library.length, 1, 'the initial technique definition must enter the authoritative WorldStore library');
  const ability = opening.protagonist.skills[0];
  const definition = opening.library[0];
  assert.equal(ability.definitionId, definition.definitionId);
  assert.equal(ability.definitionVersion, definition.definitionVersion);
  assert.equal(definition.source, 'world');
  assert.equal(definition.createdBy, 'world.initialize:protagonist');
  assert.equal(ability.tier, 1, 'AI-provided runtime tier must be reset to the deterministic initial tier');
  assert.equal(ability.potentialTier, 4);
  assert.equal(ability.proficiency, 0);
  assert.equal(ability.currentEP, 0);
  assert.equal(ability.uses, 0);
  assert.equal(ability.creditedUseCount, 0);
  assert.equal(ability.masteryRealm, 1);
  assert.deepEqual(ability.effectProfile, definition.effectProfile);
  assert.notEqual(ability.effectProfile.cultivationGrowthBonusBps, 999999,
    'AI numeric effect payload must never survive canonical bootstrap');
  assert.deepEqual(pageErrors, [], 'opening-world bootstrap must not produce uncaught browser errors: ' + pageErrors.join('; '));

  console.log(JSON.stringify({
    status: 'PASS',
    browser: 'Chromium',
    database: 'vn_simulator_persist_v10',
    initialGameDataCalls,
    cultivationMapCalls,
    protagonistName: opening.protagonist.name,
    techniqueDefinitionCount: opening.library.length,
    techniqueDefinitionId: definition.definitionId,
    runtimeTier: ability.tier,
    potentialTier: ability.potentialTier,
    proficiency: ability.proficiency,
    definitionSource: definition.source,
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
