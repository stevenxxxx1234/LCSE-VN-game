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
  let professionProposalCalls = 0;
  const professionProposalRequests = [];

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
    } else if (userPrompt.includes('请为以下模板生成差异化职业文本候选')) {
      const payloadStart = userPrompt.lastIndexOf('{"proposals":');
      assert.ok(payloadStart >= 0, 'profession AI prompt must include structured proposal seeds');
      const payload = JSON.parse(userPrompt.slice(payloadStart));
      professionProposalCalls += 1;
      professionProposalRequests.push(payload.proposals);
      content = JSON.stringify({
        suggestions: payload.proposals.map(seed => ({
          index: seed.index,
          displayName: 'V565-' + seed.completionMode + '-职业候选-' + professionProposalCalls + '-' + (seed.index + 1),
          description: seed.completionMode === 'erotic'
            ? '负责女性专属情爱互动活动的场景协调、参与者边界维护与场所运营流程管理。'
            : '负责专业领域的服务执行、技能应用、流程管理与质量记录。',
        })),
      });
    } else {
      throw new Error('Unexpected AI request in V550/V565 opening-world fixture: ' + userPrompt.slice(0, 160));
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

  const professionLibraryProbe = await page.evaluate(async () => {
    const [{ useWorldStore }, { resolveCurrentProfessionDefinitionCatalogV1 }] = await Promise.all([
      import('/stores/useWorldStore.ts'),
      import('/domain/professionDefinitionLibrary.ts'),
    ]);
    const state = useWorldStore.getState();
    const library = state.professionDefinitionLibrary;
    try {
      const catalog = resolveCurrentProfessionDefinitionCatalogV1(library, { includeRetired: true });
      return {
        hasLibrary: Boolean(library),
        libraryType: typeof library,
        hasRecords: Array.isArray(library?.records),
        recordCount: Array.isArray(library?.records) ? library.records.length : null,
        catalogIsArray: Array.isArray(catalog),
        catalogCount: Array.isArray(catalog) ? catalog.length : null,
        libraryKeys: library && typeof library === 'object' ? Object.keys(library) : [],
      };
    } catch (error) {
      return { hasLibrary: Boolean(library), libraryType: typeof library, hasRecords: Array.isArray(library?.records),
        recordCount: Array.isArray(library?.records) ? library.records.length : null,
        error: error instanceof Error ? error.message : String(error) };
    }
  });
  assert.equal(professionLibraryProbe.catalogIsArray, true,
    'opening-world profession library must expose a valid catalog array: ' + JSON.stringify(professionLibraryProbe));
  const professionLibraryBaseline = professionLibraryProbe.catalogCount;
  await page.evaluate(async () => {
    const fixture = await import('/tests/browser/mount-profession-definition-library.tsx');
    fixture.mountProfessionDefinitionLibraryPanel();
  });
  const femaleOnlyCheckbox = page.getByLabel(/女性专属职业/);
  await femaleOnlyCheckbox.check();
  await page.getByRole('button', { name: /AI 一键完善单个职业（女性专属普通路径/ }).click();
  await page.getByText(/女性专属普通文本路径生成 1 个文本提案预览/).waitFor({ timeout: 30_000 });
  assert.equal(professionProposalRequests[0][0].completionMode, 'story');
  assert.equal(professionProposalRequests[0][0].femaleOnly, true);
  const afterStoryPreview = await page.evaluate(async () => {
    const [{ useWorldStore }, { resolveCurrentProfessionDefinitionCatalogV1 }] = await Promise.all([
      import('/stores/useWorldStore.ts'), import('/domain/professionDefinitionLibrary.ts'),
    ]);
    return resolveCurrentProfessionDefinitionCatalogV1(useWorldStore.getState().professionDefinitionLibrary, { includeRetired: true }).length;
  });
  assert.equal(afterStoryPreview, professionLibraryBaseline, 'single-item AI completion must remain preview-only until explicit import');
  await page.getByRole('button', { name: 'AI 一键完善单个职业（情爱模式，仅预览）' }).click();
  await page.getByText(/女性专属情爱文本路径生成 1 个文本提案预览/).waitFor({ timeout: 30_000 });
  assert.equal(professionProposalRequests[1][0].completionMode, 'erotic');
  assert.equal(professionProposalRequests[1][0].femaleOnly, true);
  assert.equal(professionProposalRequests[1][0].referenceExamples.length, 1,
    'erotic completion must use the human-reviewed female erotic reference template');
  await page.getByRole('button', { name: '明确导入全部提案（保留为 proposed）' }).click();
  await page.getByText('AI 职业提案已导入为 proposed 候选；尚未激活职业、授予资格或创建雇佣合同。').waitFor({ timeout: 30_000 });
  const importedErotic = await page.evaluate(async () => {
    const [{ useWorldStore }, { resolveCurrentProfessionDefinitionCatalogV1 }] = await Promise.all([
      import('/stores/useWorldStore.ts'), import('/domain/professionDefinitionLibrary.ts'),
    ]);
    return resolveCurrentProfessionDefinitionCatalogV1(useWorldStore.getState().professionDefinitionLibrary, { includeRetired: true })
      .filter(row => row.id.startsWith('profession.ai.life.'))
      .map(row => ({ id: row.id, femaleOnly: row.femaleOnly, templateClass: row.templateClass,
        lifecycle: row.lifecycle, genderEligibility: row.entryRequirements.genderEligibility }));
  });
  const eroticImported = importedErotic.find(row => row.lifecycle === 'proposed' && row.templateClass === 'female-exclusive');
  assert.ok(eroticImported, 'explicit import must persist a proposed female-exclusive career');
  assert.equal(eroticImported.femaleOnly, true);
  assert.equal(eroticImported.genderEligibility, 'female-only');

  await page.getByLabel(/每批候选数量/).fill('2');
  await page.getByRole('button', { name: /AI 批量同步完善（情爱模式，2 项）/ }).click();
  await page.getByText(/女性专属情爱文本路径生成 2 个文本提案预览/).waitFor({ timeout: 30_000 });
  assert.equal(professionProposalRequests[2].length, 2);
  assert.ok(professionProposalRequests[2].every(seed => seed.completionMode === 'erotic' && seed.femaleOnly === true));
  await page.getByRole('button', { name: '明确导入全部提案（保留为 proposed）' }).click();
  await page.getByText('AI 职业提案已导入为 proposed 候选；尚未激活职业、授予资格或创建雇佣合同。').waitFor({ timeout: 30_000 });

  await femaleOnlyCheckbox.uncheck();
  await page.getByRole('button', { name: /AI 一键完善单个职业（普通职业路径/ }).click();
  await page.getByText(/普通职业文本路径生成 1 个文本提案预览/).waitFor({ timeout: 30_000 });
  assert.equal(professionProposalRequests[3][0].completionMode, 'story');
  assert.equal(professionProposalRequests[3][0].femaleOnly, false);
  const afterNormalPreview = await page.evaluate(async () => {
    const [{ useWorldStore }, { resolveCurrentProfessionDefinitionCatalogV1 }] = await Promise.all([
      import('/stores/useWorldStore.ts'), import('/domain/professionDefinitionLibrary.ts'),
    ]);
    return resolveCurrentProfessionDefinitionCatalogV1(useWorldStore.getState().professionDefinitionLibrary, { includeRetired: true }).length;
  });
  assert.ok(afterNormalPreview > professionLibraryBaseline, 'only explicitly imported proposals may increase the library');
  assert.equal(professionProposalCalls, 4);
  assert.deepEqual(pageErrors, [], 'profession definition UI completion must not produce uncaught browser errors: ' + pageErrors.join('; '));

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
