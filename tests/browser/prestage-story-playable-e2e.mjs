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
    const [{ useGameStore }, { useStoryArchiveStore }, { isTurnTransactionActive }] = await Promise.all([
      import('/stores/useGameStore.ts'), import('/stores/useStoryArchiveStore.ts'), import('/services/turnTransaction.ts'),
    ]);
    const game = useGameStore.getState(), archive = useStoryArchiveStore.getState();
    return !game.isLoading && !isTurnTransactionActive() && game.storyHistory.length === 2 && game.gameTimeInHours > before
      && archive.hydrated && archive.pendingSegments.length === 0
      && archive.segments.some(segment => segment.story === expectedStory);
  }, { before: start.time, expectedStory: actionProbe.lastStory }, { timeout: 120_000 });

  let settled = false;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    await page.waitForTimeout(500);
    const probe = await page.evaluate(async () => {
      const [{ useGameStore }, { useStoryArchiveStore }, { isTurnTransactionActive }] = await Promise.all([
        import('/stores/useGameStore.ts'), import('/stores/useStoryArchiveStore.ts'), import('/services/turnTransaction.ts'),
      ]);
      const game = useGameStore.getState(), archive = useStoryArchiveStore.getState();
      return { loading: game.isLoading, transactionActive: isTurnTransactionActive(), count: game.storyHistory.length, time: game.gameTimeInHours,
        version: game.worldVersion, pending: archive.pendingSegments.length, cursor: archive.cursor };
    });
    if (!probe.loading && !probe.transactionActive && probe.count === 2 && probe.time > start.time && probe.version > start.version && probe.pending === 0) {
      await page.waitForTimeout(500);
      const confirmation = await page.evaluate(async () => {
        const [{ useGameStore }, { useStoryArchiveStore }, { isTurnTransactionActive }] = await Promise.all([
          import('/stores/useGameStore.ts'), import('/stores/useStoryArchiveStore.ts'), import('/services/turnTransaction.ts'),
        ]);
        const game = useGameStore.getState(), archive = useStoryArchiveStore.getState();
        return { loading: game.isLoading, transactionActive: isTurnTransactionActive(), count: game.storyHistory.length, time: game.gameTimeInHours,
          version: game.worldVersion, pending: archive.pendingSegments.length };
      });
      if (!confirmation.loading && !confirmation.transactionActive && confirmation.count === 2 && confirmation.time > start.time
          && confirmation.version > start.version && confirmation.pending === 0) {
        settled = true;
        break;
      }
    }
  }
  if (!settled) {
    const diagnostic = await page.evaluate(async () => {
      const [{ useGameStore }, { useStoryArchiveStore }, { isTurnTransactionActive }] = await Promise.all([
        import('/stores/useGameStore.ts'), import('/stores/useStoryArchiveStore.ts'), import('/services/turnTransaction.ts'),
      ]);
      const game = useGameStore.getState(), archive = useStoryArchiveStore.getState();
      return { loading: game.isLoading, transactionActive: isTurnTransactionActive(), error: game.error || null, count: game.storyHistory.length,
        time: game.gameTimeInHours, version: game.worldVersion, pending: archive.pendingSegments.length,
        cursor: archive.cursor };
    });
    throw new Error('Story turn did not reach a stable quiescent state: ' + JSON.stringify(diagnostic));
  }

  const end = await page.evaluate(async () => {
    const [{ useGameStore }, { useStoryArchiveStore }, { isTurnTransactionActive }] = await Promise.all([
      import('/stores/useGameStore.ts'), import('/stores/useStoryArchiveStore.ts'), import('/services/turnTransaction.ts'),
    ]);
    const game = useGameStore.getState(), archive = useStoryArchiveStore.getState();
    return { loading: game.isLoading, transactionActive: isTurnTransactionActive(), error: game.error || null, count: game.storyHistory.length,
      time: game.gameTimeInHours, version: game.worldVersion, cursor: archive.cursor,
      pending: archive.pendingSegments.length };
  });
  assert.equal(end.loading, false);
  assert.equal(end.transactionActive, false, 'the turn transaction must be fully idle before the next UI workflow');
  assert.equal(end.error, null);
  assert.equal(end.count, 2);
  assert.ok(end.time > start.time);
  assert.ok(end.version > start.version);
  assert.equal(end.pending, 0);

  // PRE-04/V580: real FactionScreen -> unified technique picker -> shared definition edit -> remove.
  await page.waitForFunction(async () => {
    const [{ useGameStore }, { isTurnTransactionActive }] = await Promise.all([
      import('/stores/useGameStore.ts'), import('/services/turnTransaction.ts'),
    ]);
    return !useGameStore.getState().isLoading && !isTurnTransactionActive();
  }, null, { timeout: 60_000 });

  const factionSeed = await page.evaluate(async () => {
    const [{ useWorldStore }, { createDefaultFactionTechniqueOffers, validateFactionLearningOffer }] = await Promise.all([
      import('/stores/useWorldStore.ts'), import('/domain/factionAcademyRules.ts'),
    ]);
    const factionAId = 'pre04-ui-faction-a', factionBId = 'pre04-ui-faction-b';
    const makeOffers = (id, factionName, suffix = '') => createDefaultFactionTechniqueOffers({
      idPrefix: id, organizationType: 'sect', factionName,
      factionDescription: factionName + ' 的传承组织。', factionTier: 4, forceCultivation: true,
    }).map(offer => suffix ? { ...offer, name: offer.name + suffix, description: offer.description + ' ' + factionName + ' 传承。' } : offer);
    const factionADefaultOffers = makeOffers(factionAId, '青云宗');
    const factionBDefaultOffers = makeOffers(factionBId, '赤焰门', '（赤焰门）');
    const sharedTechniqueTemplate = factionBDefaultOffers.find(row => row.category === 'spirit_technique') || factionBDefaultOffers[0];
    const { damageMode: _damageMode, elementalAffinity: _elementalAffinity,
      templateId: _templateId, templateVersion: _templateVersion, ...sharedTechniqueBase } = sharedTechniqueTemplate;
    const sharedTechniqueOffer = {
      ...sharedTechniqueBase,
      id: `${factionBId}:technique:shared-spirit-growth`,
      abilityId: `${factionBId}:ability:shared-spirit-growth`,
      name: '赤焰门·神识修炼法',
      description: '通过稳定的神识修炼提升精神成长效率。',
      category: 'spirit_technique',
      subCategory: '精神修炼',
      // PRE-04 spirit cultivation is a pure-state technique; keep the
      // fixture aligned with its registered template rather than weakening
      // the production validator to accept an invalid passive/self payload.
      effectMode: 'state',
      effectScope: 'spirit_cultivation',
      femaleOnly: false,
      dualCultivation: false,
      femaleNpcOnly: false,
      // Retain the deterministic profile generated for this exact tier/quality.
      // The catalog deliberately rejects hand-authored numeric payload drift.
    };
    const sharedOfferErrors = validateFactionLearningOffer(sharedTechniqueOffer);
    if (sharedOfferErrors.length) throw new Error('PRE04 shared technique fixture invalid: ' + sharedOfferErrors.join('|'));
    const country = {
      id: 'pre04-ui-country', name: 'PRE-04测试地域', description: '真实浏览器势力功法目录验证。',
      cities: [], factions: [
        { id: factionAId, name: '青云宗', description: '青云宗传承组织。', tier: 4, organizationType: 'sect', members: [], learningOffers: [], techniqueOffers: factionADefaultOffers, libraryOffers: [], jobOpenings: [] },
        { id: factionBId, name: '赤焰门', description: '赤焰门传承组织。', tier: 4, organizationType: 'sect', members: [], learningOffers: [], techniqueOffers: [...factionBDefaultOffers, sharedTechniqueOffer], libraryOffers: [], jobOpenings: [] },
      ],
    };
    const current = useWorldStore.getState().countries || [];
    await useWorldStore.getState()._internal_setCountries([...current.filter(row => row.id !== country.id), country]);
    return { factionAId, factionBId, countryId: country.id };
  });
  await page.getByRole('button', { name: '势力', exact: true }).click();
  await page.waitForFunction(async () => {
    const [{ useGameStore }, { isTurnTransactionActive }] = await Promise.all([
      import('/stores/useGameStore.ts'), import('/services/turnTransaction.ts'),
    ]);
    const game = useGameStore.getState();
    return !game.isLoading && !isTurnTransactionActive() && !game.error;
  }, null, { timeout: 60_000 });
  await page.getByRole('button', { name: /青云宗/ }).waitFor({ timeout: 30_000 });
  await page.getByRole('button', { name: /青云宗/ }).click();
  await page.waitForFunction(async ids => {
    const [{ useWorldStore }, { useGameStore }, { isTurnTransactionActive }] = await Promise.all([
      import('/stores/useWorldStore.ts'), import('/stores/useGameStore.ts'), import('/services/turnTransaction.ts'),
    ]);
    const state = useWorldStore.getState();
    const game = useGameStore.getState();
    const factions = (state.countries || []).flatMap(country => [
      ...(country.factions || []), ...(country.cities || []).flatMap(city => city.factions || []),
    ]);
    const faction = factions.find(row => row.id === ids.factionAId);
    const source = factions.find(row => row.id === ids.factionBId);
    return faction?.techniqueOffers?.length > 0 && source?.techniqueOffers?.length > 0
      && faction.techniqueOffers.every(row => row.definitionId && row.definitionVersion)
      && source.techniqueOffers.every(row => row.definitionId && row.definitionVersion)
      && !game.isLoading && !isTurnTransactionActive() && !game.error;
  }, factionSeed, { timeout: 60_000 });
  const migrationSnapshot = await page.evaluate(async ids => {
    const [{ useWorldStore }, { useGameStore }] = await Promise.all([
      import('/stores/useWorldStore.ts'), import('/stores/useGameStore.ts'),
    ]);
    const state = useWorldStore.getState(), game = useGameStore.getState();
    const factions = (state.countries || []).flatMap(country => [
      ...(country.factions || []), ...(country.cities || []).flatMap(city => city.factions || []),
    ]);
    const faction = factions.find(row => row.id === ids.factionAId);
    const source = factions.find(row => row.id === ids.factionBId);
    return {
      worldVersion: game.worldVersion,
      targetOffers: (faction?.techniqueOffers || []).map(row => ({ id: row.id, definitionId: row.definitionId, definitionVersion: row.definitionVersion })),
      sourceOffers: (source?.techniqueOffers || []).map(row => ({ id: row.id, name: row.name, definitionId: row.definitionId, definitionVersion: row.definitionVersion })),
      libraryCount: (state.techniqueLibrary || []).length,
      loading: game.isLoading,
      error: game.error || null,
    };
  }, factionSeed);
  const candidateLookup = await page.evaluate(async ids => {
    const { useWorldStore } = await import('/stores/useWorldStore.ts');
    const state = useWorldStore.getState();
    const factions = (state.countries || []).flatMap(country => [
      ...(country.factions || []), ...(country.cities || []).flatMap(city => city.factions || []),
    ]);
    const target = factions.find(row => row.id === ids.factionAId);
    const source = factions.find(row => row.id === ids.factionBId);
    const sourceOffer = source?.techniqueOffers?.find(row => row.name === '赤焰门·神识修炼法');
    const definition = sourceOffer?.definitionId
      ? state.techniqueLibrary.find(row => row.definitionId === sourceOffer.definitionId
        && row.definitionVersion === sourceOffer.definitionVersion) || null
      : null;
    return {
      definition,
      diagnostics: {
        sourceOffer: sourceOffer ? { id: sourceOffer.id, name: sourceOffer.name,
          definitionId: sourceOffer.definitionId, definitionVersion: sourceOffer.definitionVersion } : null,
        sourceTechniqueOffers: (source?.techniqueOffers || []).map(row => ({
          name: row.name, definitionId: row.definitionId, definitionVersion: row.definitionVersion,
        })),
        targetDefinitionIds: (target?.techniqueOffers || []).map(row => row.definitionId),
        libraryDefinitions: (state.techniqueLibrary || []).map(row => ({
          name: row.name, category: row.category, subCategory: row.subCategory,
          definitionId: row.definitionId, definitionVersion: row.definitionVersion, status: row.status,
        })),
      },
    };
  }, factionSeed);
  const candidateDefinition = candidateLookup.definition;
  assert.ok(candidateDefinition && candidateDefinition.status === 'active',
    'the other faction offer must resolve to an active exact-version definition: ' + JSON.stringify({ migrationSnapshot, current: candidateLookup.diagnostics }));
  assert.equal(candidateDefinition.category, 'spirit_technique');
  assert.equal(candidateDefinition.subCategory, '精神修炼');
  assert.ok(!candidateLookup.diagnostics.targetDefinitionIds.includes(candidateDefinition.definitionId),
    'the target faction must not already own the other faction definition');
  const organizationSection = page.getByText('组织申请、功法传承与职业课程', { exact: true })
    .locator('xpath=ancestor::div[contains(@class,"space-y-2")][1]');
  await organizationSection.waitFor({ state: 'visible', timeout: 15_000 });
  const addTechniqueButton = organizationSection.getByRole('button', { name: '从统一功法库添加', exact: true });
  await addTechniqueButton.waitFor({ state: 'visible', timeout: 15_000 });
  await page.waitForFunction(() => {
    const buttons = [...document.querySelectorAll('button')].filter(button =>
      button.textContent?.trim() === '从统一功法库添加');
    const button = buttons.at(-1);
    return !!button && !button.disabled;
  }, null, { timeout: 30_000 });
  const addButtonProbe = await addTechniqueButton.evaluate(button => ({
    text: button.textContent || '', disabled: button.disabled, className: button.className,
    parentText: button.parentElement?.parentElement?.innerText || '',
  }));
  assert.equal(addButtonProbe.disabled, false, 'faction technique picker entry must be enabled after faction initialization');
  await addTechniqueButton.click();
  const techniquePicker = page.locator('div.fixed.inset-0').filter({ hasText: '统一功法库' }).last();
  try {
    await techniquePicker.waitFor({ state: 'visible', timeout: 10_000 });
  } catch (error) {
    const uiState = await page.evaluate(() => ({
      body: (document.body?.innerText || '').slice(-5000),
      fixedDialogs: [...document.querySelectorAll('div.fixed.inset-0')].map(node => node.innerText.slice(0, 600)),
      addButtons: [...document.querySelectorAll('button')].filter(button => button.textContent?.includes('从统一功法库添加'))
        .map(button => ({ text: button.textContent, disabled: button.disabled, className: button.className })),
    }));
    throw new Error('Faction technique picker did not open from the selected faction section: ' + JSON.stringify({ addButtonProbe, uiState, error: String(error) }));
  }
  const pickerSearch = techniquePicker.getByPlaceholder('搜索名称、类别、说明或定义 ID');
  await pickerSearch.fill(candidateDefinition.name);
  const candidateText = techniquePicker.getByText(candidateDefinition.name, { exact: true }).last();
  await candidateText.waitFor({ state: 'visible', timeout: 15_000 });
  const candidateRowButton = candidateText.locator('xpath=ancestor::button[1]');
  const targetProbe = await candidateRowButton.evaluate(button => ({
    text: button.textContent || '', className: button.className, disabled: button.disabled,
    matchesDisabled: button.matches(':disabled'), pointerEvents: getComputedStyle(button).pointerEvents,
    parentPointerEvents: getComputedStyle(button.parentElement).pointerEvents,
  }));
  assert.equal(targetProbe.disabled, false, 'the canonical definition row must be enabled');
  assert.equal(targetProbe.matchesDisabled, false, 'the canonical definition row must not inherit disabled fieldset state');
  assert.equal(targetProbe.pointerEvents, 'auto', 'the canonical definition row must receive pointer events');
  await candidateRowButton.click();
  try {
    await page.waitForFunction(name => [...document.querySelectorAll('button')].some(button =>
      button.textContent?.includes(name) && button.className.includes('border-indigo-400')), candidateDefinition.name, { timeout: 15_000 });
  } catch (error) {
    const state = await page.evaluate(name => ({
      bodyTail: (document.body?.innerText || '').slice(-5000),
      fixedDialogs: [...document.querySelectorAll('div.fixed.inset-0')].map(root => ({
        className: root.className, text: (root.innerText || '').slice(0, 2500),
      })),
      matchingRows: [...document.querySelectorAll('button')].filter(button => button.textContent?.includes(name))
        .map(button => ({ text: button.textContent, className: button.className, disabled: button.disabled })),
      selectedButtons: [...document.querySelectorAll('button')].filter(button => button.className.includes('border-indigo-400'))
        .map(button => ({ text: button.textContent, className: button.className })),
    }), candidateDefinition.name);
    throw new Error('Technique picker row did not become selected after the game turn became idle: ' + JSON.stringify({ targetProbe, state, error: String(error) }));
  }
  const chooseDefinitionButton = page.getByRole('button', { name: '选择此定义', exact: true });
  await chooseDefinitionButton.waitFor({ state: 'visible', timeout: 15_000 });
  await chooseDefinitionButton.click();
  try {
    await page.getByText(/已添加统一功法/).waitFor({ timeout: 30_000 });
  } catch (error) {
    const addState = await page.evaluate(async ({ ids, definitionId }) => {
      const { useWorldStore } = await import('/stores/useWorldStore.ts');
      const state = useWorldStore.getState();
      const factions = (state.countries || []).flatMap(country => [
        ...(country.factions || []), ...(country.cities || []).flatMap(city => city.factions || []),
      ]);
      const target = factions.find(row => row.id === ids.factionAId);
      const source = factions.find(row => row.id === ids.factionBId);
      return {
        bodyTail: (document.body?.innerText || '').slice(-3500),
        targetOffers: (target?.techniqueOffers || []).map(row => ({
          id: row.id, name: row.name, category: row.category, subCategory: row.subCategory,
          definitionId: row.definitionId, definitionVersion: row.definitionVersion,
        })),
        sourceOffers: (source?.techniqueOffers || []).filter(row => row.definitionId === definitionId)
          .map(row => ({ id: row.id, name: row.name, definitionId: row.definitionId, definitionVersion: row.definitionVersion })),
        targetReferencesCandidate: (target?.techniqueOffers || []).filter(row => row.definitionId === definitionId)
          .map(row => ({ id: row.id, name: row.name, definitionId: row.definitionId })),
        candidate: state.techniqueLibrary.find(row => row.definitionId === definitionId) || null,
      };
    }, { ids: factionSeed, definitionId: candidateDefinition.definitionId });
    throw new Error('Faction technique add did not produce the expected new-association message: ' + JSON.stringify({ addState, error: String(error) }));
  }
  await page.waitForFunction(async ({ ids, definitionId }) => {
    const { useWorldStore } = await import('/stores/useWorldStore.ts');
    const state = useWorldStore.getState();
    const target = (state.countries || []).flatMap(country => [
      ...(country.factions || []), ...(country.cities || []).flatMap(city => city.factions || []),
    ]).find(row => row.id === ids.factionAId);
    const offer = target?.techniqueOffers?.find(row => row.definitionId === definitionId);
    return !!offer && target.libraryOffers?.some(book => book.sourceOfferId === offer.id && book.definitionId === definitionId);
  }, { ids: factionSeed, definitionId: candidateDefinition.definitionId }, { timeout: 30_000 });

  await page.getByRole('button', { name: '管理统一功法库（编辑/删除）', exact: true }).click();
  await page.getByPlaceholder('搜索名称、类别、说明或定义 ID').last().fill(candidateDefinition.name);
  await page.getByText(candidateDefinition.name, { exact: true }).last().click();
  const revisedName = candidateDefinition.name + '·PRE同步修订';
  await page.getByLabel('名称').fill(revisedName);
  await page.getByLabel('说明').fill(candidateDefinition.description + ' 本次修订通过真实浏览器统一同步。');
  await page.getByRole('button', { name: '保存为新版本', exact: true }).click();
  await page.getByText(/已创建版本/).waitFor({ timeout: 30_000 });
  await page.waitForFunction(async ({ ids, definitionId, revisedName }) => {
    const { useWorldStore } = await import('/stores/useWorldStore.ts');
    const state = useWorldStore.getState();
    const factions = (state.countries || []).flatMap(country => [
      ...(country.factions || []), ...(country.cities || []).flatMap(city => city.factions || []),
    ]);
    const active = state.techniqueLibrary.find(row => row.definitionId === definitionId && row.status === 'active');
    const a = factions.find(row => row.id === ids.factionAId), b = factions.find(row => row.id === ids.factionBId);
    const offerA = a?.techniqueOffers?.find(row => row.definitionId === definitionId);
    const offerB = b?.techniqueOffers?.find(row => row.definitionId === definitionId);
    const bookA = a?.libraryOffers?.find(row => row.sourceOfferId === offerA?.id);
    const bookB = b?.libraryOffers?.find(row => row.sourceOfferId === offerB?.id);
    return active?.name === revisedName && offerA?.name === revisedName && offerB?.name === revisedName
      && offerA.definitionVersion === active.definitionVersion && offerB.definitionVersion === active.definitionVersion
      && bookA?.name === revisedName && bookB?.name === revisedName
      && bookA.definitionVersion === active.definitionVersion && bookB.definitionVersion === active.definitionVersion;
  }, { ids: factionSeed, definitionId: candidateDefinition.definitionId, revisedName }, { timeout: 60_000 });
  const gameClockOverlay = page.locator('div.fixed.top-4.right-4.z-30').first();
  assert.equal(await gameClockOverlay.evaluate(element => getComputedStyle(element).pointerEvents), 'none',
    'the informational game-clock overlay must not intercept modal controls');
  await page.getByRole('button', { name: '关闭', exact: true }).last().click();
  page.on('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: '从势力目录移除', exact: true }).last().click();
  await page.getByText(/统一定义仍被其他势力\/目录引用/).waitFor({ timeout: 30_000 });
  const factionRemoval = await page.evaluate(async ids => {
    const { useWorldStore } = await import('/stores/useWorldStore.ts');
    const state = useWorldStore.getState();
    const factions = (state.countries || []).flatMap(country => [
      ...(country.factions || []), ...(country.cities || []).flatMap(city => city.factions || []),
    ]);
    const a = factions.find(row => row.id === ids.factionAId), b = factions.find(row => row.id === ids.factionBId);
    const candidate = state.techniqueLibrary.find(row => row.name.endsWith('·PRE同步修订') && row.status === 'active');
    return {
      removedFromTarget: !a?.techniqueOffers?.some(row => row.definitionId === candidate?.definitionId)
        && !a?.libraryOffers?.some(row => row.definitionId === candidate?.definitionId),
      retainedBySource: !!b?.techniqueOffers?.some(row => row.definitionId === candidate?.definitionId),
      definitionStillActive: !!candidate,
    };
  }, factionSeed);
  assert.equal(factionRemoval.removedFromTarget, true);
  assert.equal(factionRemoval.retainedBySource, true);
  assert.equal(factionRemoval.definitionStillActive, true);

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
