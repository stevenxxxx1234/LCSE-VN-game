import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { assertGeneratedWorldPayload } = require('../../.test-build/domain/worldContentPolicy.js');
const { validateEroticTextCompliance } = require('../../.test-build/services/dualModeValidator.js');
const { validateAndSanitize } = require('../../.test-build/services/validatorService.js');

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

  const uiContext = await browser.newContext();
  try {
    const uiPage = await uiContext.newPage();
    const uiPageErrors = [];
    uiPage.on('pageerror', error => uiPageErrors.push(error.message));
    await uiPage.goto(origin, { waitUntil: 'domcontentloaded' });
    await waitForApplication(uiPage);
    const fixture = await uiPage.evaluate(async () => {
      const helper = await import('/tests/browser/mount-dual-cultivation-scene.tsx');
      return helper.mountDualCultivationSceneDialogFixture();
    });
    const dialog = uiPage.locator('#v537-dual-cultivation-dialog-root');
    await dialog.getByText('双修参与者、功法与持续时间', { exact: true }).waitFor();
    assert.equal(await dialog.locator('section').count(), 2,
      'both eligible female NPCs with their own female-only dual-cultivation abilities are offered as separate participants');
    assert.equal(await dialog.getByText(fixture.eligibleFemaleName, { exact: true }).count(), 1);
    assert.equal(await dialog.getByText(fixture.secondEligibleFemaleName, { exact: true }).count(), 1);
    assert.equal(await dialog.getByText(fixture.maleNpcName, { exact: true }).count(), 0,
      'male NPCs are never exposed as dual-cultivation participants');
    assert.equal(await dialog.getByText(fixture.ordinaryFemaleName, { exact: true }).count(), 0,
      'female NPCs without a dual-cultivation ability are not exposed as participants');
    const targetCheckbox = dialog.locator('section').first().locator('input[type="checkbox"]').first();
    assert.equal(await targetCheckbox.isChecked(), true, 'the first eligible female NPC is selected by default');
    const secondTargetCheckbox = dialog.locator('section').nth(1).locator('input[type="checkbox"]').first();
    assert.equal(await secondTargetCheckbox.isChecked(), true, 'the second eligible female NPC is selected independently by default');
    // Scope technique labels to each participant section. The second NPC's
    // technique names intentionally contain the first NPC's label as a substring,
    // so a dialog-global text locator is ambiguous under Playwright strict mode.
    const firstParticipant = dialog.locator('section').first();
    const secondParticipant = dialog.locator('section').nth(1);
    const heartCheckbox = firstParticipant.locator('label').filter({ hasText: fixture.femaleHeartName }).locator('input[type="checkbox"]');
    const auxCheckbox = firstParticipant.locator('label').filter({ hasText: fixture.femaleAuxName }).locator('input[type="checkbox"]');
    assert.equal(await heartCheckbox.isChecked(), true, 'the female NPC active main heart is preselected');
    assert.equal(await auxCheckbox.isChecked(), false, 'first participant auxiliary dual-cultivation ability requires explicit selection');
    const secondHeartCheckbox = secondParticipant.locator('label').filter({ hasText: fixture.secondFemaleHeartName }).locator('input[type="checkbox"]');
    const secondAuxCheckbox = secondParticipant.locator('label').filter({ hasText: fixture.secondFemaleAuxName }).locator('input[type="checkbox"]');
    assert.equal(await secondHeartCheckbox.isChecked(), true, 'second participant main heart is independently preselected');
    assert.equal(await secondAuxCheckbox.isChecked(), false, 'second participant auxiliary ability requires explicit selection');
    await dialog.locator('input[type="number"]').fill('11');
    await dialog.locator('select').selectOption('years');
    await dialog.getByRole('button', { name: '确认并开始双修' }).click();
    await dialog.getByText('持续时间必须是正整数，且不能超过十年。月份按 30 天、年份按 365 天换算。', { exact: true }).waitFor();
    const afterInvalidDuration = await uiPage.evaluate(async () => {
      const helper = await import('/tests/browser/mount-dual-cultivation-scene.tsx');
      return helper.readDualCultivationSceneDialogFixtureState();
    });
    assert.equal(afterInvalidDuration.gameTimeInHours, fixture.before.gameTimeInHours,
      'invalid duration cannot advance world time');
    assert.equal(afterInvalidDuration.worldVersion, fixture.before.worldVersion,
      'invalid duration cannot commit a world mutation');
    assert.deepEqual(afterInvalidDuration.interactionTargets, fixture.before.interactionTargets,
      'opening and validating the dialog does not rewrite interaction targets or switch interaction modes');
    await dialog.getByRole('button', { name: '取消' }).click();
    await uiPage.waitForFunction(() => window.__v537DialogCancelled === true);
    await uiPage.evaluate(async () => {
      const helper = await import('/tests/browser/mount-dual-cultivation-scene.tsx');
      helper.cleanupDualCultivationSceneDialogFixture();
    });
    const organizationOverviewFixture = await uiPage.evaluate(async () => {
      const helper = await import('/tests/browser/mount-faction-organization-overview.tsx');
      return helper.mountFactionOrganizationOverviewFixture();
    });
    const organizationOverview = uiPage.locator('#v547-faction-organization-overview-root [aria-label="组织上下级关系"]');
    await organizationOverview.getByText('组织上下级关系', { exact: true }).waitFor();
    const organizationOverviewText = await organizationOverview.innerText();
    assert.match(organizationOverviewText, /北境区域分公司/u,
      'Faction detail readback shows the direct branch under the selected headquarters');
    assert.match(organizationOverviewText, /星河物流子公司/u,
      'Faction detail readback shows the direct subsidiary under the selected headquarters');
    assert.match(organizationOverviewText, /被投资企业/u,
      'Faction detail readback shows a majority-owned subsidiary');
    assert.match(organizationOverviewText, /本组织显式控制（运营控制）/u,
      'explicit operational control is displayed separately from parent hierarchy');
    assert.match(organizationOverviewText, /仅层级隶属，未显式授予本组织控制权/u,
      'majority equity without explicit controller does not display as operational control');
    assert.match(organizationOverviewText, /60\.00%/u,
      'equity share is displayed as an explicit ownership fact');
    assert.match(organizationOverviewText, /70\.00%/u,
      'CharacterId equity holder is resolved to the canonical character label');
    await uiPage.evaluate(async () => {
      const helper = await import('/tests/browser/mount-faction-organization-overview.tsx');
      helper.cleanupFactionOrganizationOverviewFixture();
    });
    assert.deepEqual(uiPageErrors, [], 'V537 and V547 browser UI slices have no uncaught page errors');
    console.log('PRE-08/V547 Faction panel organization parent/children, explicit control/equity separation and CharacterId readback — PASS');
    console.log('PRE-04/V537 DualCultivationSceneDialog browser eligibility, ability defaults, duration fail-closed and mode/state preservation — PASS');
  } finally {
    await uiContext.close();
  }
  const cohortWriteGate = await page.evaluate(async () => {
    const [{ useWorldStore }, { useGameStore }] = await Promise.all([
      import('/stores/useWorldStore.ts'),
      import('/stores/useGameStore.ts'),
    ]);
    const beforeCountries = JSON.stringify(useWorldStore.getState().countries || []);
    const beforeVersion = useGameStore.getState().worldVersion;
    const invalidCountries = [{
      id: 'country:v535:write-gate', name: 'V535 验证地域', description: '', cities: [],
      factions: [{
        id: 'faction:v535:write-gate', name: 'V535 无效势力', description: '', leader: '', members: [],
        tier: 1, assets: {}, diplomacy: [], memberCohorts: null, unitTemplates: [], unitCohorts: [],
      }],
    }];
    let error = null;
    try { await useWorldStore.getState()._internal_setCountries(invalidCountries); }
    catch (caught) { error = caught instanceof Error ? caught.message : String(caught); }
    return {
      error,
      unchanged: JSON.stringify(useWorldStore.getState().countries || []) === beforeCountries,
      versionUnchanged: useGameStore.getState().worldVersion === beforeVersion,
    };
  });
  assert.ok(cohortWriteGate.error?.includes('FACTION_COHORT_WORLD_GRAPH_INVALID'),
    'the authoritative WorldStore country write must reject malformed Cohort data before commit');
  assert.equal(cohortWriteGate.unchanged, true, 'rejected Cohort graph must not replace the live world');
  assert.equal(cohortWriteGate.versionUnchanged, true, 'rejected Cohort graph must not advance the world version');
  const interrupted = await page.evaluate(async () => {
    const [
      { useGameStore },
      { useStoryArchiveStore },
      { beginTurnTransaction },
      { flushPendingStorageWrites },
      { resolveDualCultivationScenePlan },
      { createTechniqueEffectProfile },
    ] = await Promise.all([
      import('/stores/useGameStore.ts'),
      import('/stores/useStoryArchiveStore.ts'),
      import('/services/turnTransaction.ts'),
      import('/services/persistentStorage.ts'),
      import('/domain/dualCultivationSceneRules.ts'),
      import('/domain/techniqueRules.ts'),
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
    const maleHeart = {
      id: 'browser-v536-male-heart', name: '主角主修心法', category: 'technique', subCategory: '主修心法',
      tier: 2, qualityTier: 3, proficiency: 50,
      effectProfile: createTechniqueEffectProfile({ category: 'technique', subCategory: '主修心法', tier: 2, qualityTier: 3, proficiency: 50 }),
    };
    const femaleHeart = {
      id: 'browser-v536-female-heart', name: '女性双修主心法', category: 'technique', subCategory: '主修心法',
      tier: 2, qualityTier: 3, proficiency: 50, femaleOnly: true, femaleNpcOnly: true, dualCultivation: true,
      effectProfile: createTechniqueEffectProfile({ category: 'technique', subCategory: '主修心法', tier: 2, qualityTier: 3, proficiency: 50, dualCultivation: true }),
    };
    const femaleAux = {
      id: 'browser-v536-female-aux', name: '女性双修辅助功法', category: 'technique', subCategory: '辅助功法',
      tier: 2, qualityTier: 3, proficiency: 50, femaleOnly: true, femaleNpcOnly: true, dualCultivation: true,
      effectProfile: createTechniqueEffectProfile({ category: 'technique', subCategory: '辅助功法', tier: 2, qualityTier: 3, proficiency: 50, techniqueEffectKind: 'dualCultivation' }),
    };
    const makeCharacter = (characterId, name, gender, skills, cultivationEP, activeCultivationMethodId) => ({
      characterId, name, gender, age: 20, ageInDays: 20 * 365, lifespanDays: 100 * 365,
      description: '', height: '170', bodyType: '标准', location: { city: '测试城' },
      personalityTraitsText: '', motivation: '', charm: 50, stats: [], attributes: [],
      assets: { currency: 0 }, skills, professions: [],
      combatStats: {
        cultivationLevel: { tier: 1, subTier: 1 }, spirit: { tier: 1, subTier: 1 },
        enlightenment: { tier: 1, subTier: 1 }, cultivationEP, spiritEP: 0,
        cultivationAptitude: { tier: 3 }, spiritAptitude: { tier: 1 },
      },
      affinities: [], preferences: { text: '', isLocked: false }, relationships: [],
      equipment: {}, isFollowed: true, activeCultivationMethodId,
    });
    const protagonist = makeCharacter('char_browser_v536_male_0001', '主角', '男性', [maleHeart], 2, maleHeart.id);
    const femaleNpc = makeCharacter('char_browser_v536_female_0001', '女 NPC', '女性', [femaleHeart, femaleAux], 10, femaleHeart.id);
    const scenePlan = resolveDualCultivationScenePlan({
      protagonist,
      participants: [{ characterId: femaleNpc.characterId, abilityIds: [femaleAux.id] }],
      characters: [protagonist, femaleNpc],
      durationHours: 24,
      charmByCharacterId: { [protagonist.characterId]: 85, [femaleNpc.characterId]: 110 },
    });
    const dualCultivationScene = { schemaVersion: 1, ...scenePlan };
    useGameStore.setState({ gameTimeInHours: beforeTime + 24 });
    await useStoryArchiveStore.getState().appendSegments([{
      id: segmentId,
      story: 'PRE-STAGE browser interruption recovery fixture',
      charactersInScene: [{ name: protagonist.name, gender: protagonist.gender }, { name: femaleNpc.name, gender: femaleNpc.gender }],
      dualCultivationScene,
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
      sceneSnapshotPersisted: useStoryArchiveStore.getState().segments.some(segment => segment.id === segmentId && segment.dualCultivationScene?.rulesetId === 'dual-cultivation-scene-v1' && segment.dualCultivationScene?.participants?.length === 1),
      sceneSnapshot: dualCultivationScene,
    };
  });

  assert.equal(interrupted.afterTime, interrupted.beforeTime + 24,
    'the simulated uncommitted world-time mutation must be durable before reload');
  assert.equal(interrupted.afterCursor, interrupted.beforeCursor + 1,
    'the simulated archive append must be durable before reload');
  assert.equal(interrupted.sceneSnapshotPersisted, true,
    'the browser archive must durably store the server-authored PRE-04 scene snapshot before interruption');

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


  const committedScene = await page.evaluate(async sceneSnapshot => {
    const [
      { useGameStore },
      { useStoryArchiveStore },
      { beginTurnTransaction, commitTurnTransaction },
      { flushPendingStorageWrites },
    ] = await Promise.all([
      import('/stores/useGameStore.ts'),
      import('/stores/useStoryArchiveStore.ts'),
      import('/services/turnTransaction.ts'),
      import('/services/persistentStorage.ts'),
    ]);
    const transactionId = await beginTurnTransaction('story');
    const segmentId = 'browser-committed-scene-' + transactionId;
    const legacySegmentId = 'browser-legacy-story-' + transactionId;
    const worldTimeHours = useGameStore.getState().gameTimeInHours;
    const sceneSegment = {
      id: segmentId,
      story: 'PRE-04 committed scene snapshot readback fixture',
      charactersInScene: [{ name: '主角', gender: '男性' }, { name: '女 NPC', gender: '女性' }],
      dualCultivationScene: sceneSnapshot,
    };
    const legacySegment = {
      id: legacySegmentId,
      story: 'Legacy StorySegment without optional dual-cultivation metadata',
    };
    const participantIds = [
      sceneSnapshot.protagonist.characterId,
      ...sceneSnapshot.participants.map(row => row.characterId),
    ];
    useStoryArchiveStore.getState().queuePendingSegment(sceneSegment, participantIds, worldTimeHours);
    useStoryArchiveStore.getState().queuePendingSegment(legacySegment, [], worldTimeHours);
    await commitTurnTransaction(transactionId);
    await flushPendingStorageWrites();
    const archive = useStoryArchiveStore.getState();
    const scene = archive.segments.find(segment => segment.id === segmentId);
    const legacy = archive.segments.find(segment => segment.id === legacySegmentId);
    return {
      transactionId, segmentId, legacySegmentId, cursor: archive.cursor,
      sceneSnapshot: scene?.dualCultivationScene ?? null,
      sceneSnapshotPersisted: JSON.stringify(scene?.dualCultivationScene) === JSON.stringify(sceneSnapshot),
      legacySegmentPersisted: legacy?.story === 'Legacy StorySegment without optional dual-cultivation metadata' && !legacy.dualCultivationScene,
    };
  }, interrupted.sceneSnapshot);
  assert.equal(committedScene.sceneSnapshotPersisted, true,
    'a committed PRE-04 scene snapshot must be stored in the authoritative archive generation');
  assert.deepEqual(committedScene.sceneSnapshot, interrupted.sceneSnapshot,
    'the committed PRE-04 scene snapshot must preserve every participant, identity, technique, duration and ruleset field exactly');
  assert.equal(committedScene.legacySegmentPersisted, true,
    'legacy StorySegments without optional scene metadata remain readable');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForApplication(page);
  await page.waitForFunction(async expected => {
    const { useStoryArchiveStore } = await import('/stores/useStoryArchiveStore.ts');
    const archive = useStoryArchiveStore.getState();
    const scene = archive.segments.find(segment => segment.id === expected.segmentId);
    const legacy = archive.segments.find(segment => segment.id === expected.legacySegmentId);
    return archive.cursor === expected.cursor
      && JSON.stringify(scene?.dualCultivationScene) === JSON.stringify(expected.sceneSnapshot)
      && legacy?.story === 'Legacy StorySegment without optional dual-cultivation metadata'
      && !legacy.dualCultivationScene;
  }, committedScene, { timeout: 60_000 });

  // PRE-11/V539: exercise the real cruise plan and production daily world.advance
  // inside one pending cruise TurnTransaction, then simulate browser loss between
  // the first and second 24-hour slices.
  const cruiseInterrupted = await page.evaluate(async () => {
    const [
      { useGameStore },
      { useWorldStore },
      { useStoryArchiveStore },
      { useTurnHistoryStore },
      { beginTurnTransaction },
      { flushPendingStorageWrites },
      { advanceTimeAndWorld },
      { planStoryCruiseTickSlices, executeStoryCruiseTickPlan },
    ] = await Promise.all([
      import('/stores/useGameStore.ts'),
      import('/stores/useWorldStore.ts'),
      import('/stores/useStoryArchiveStore.ts'),
      import('/stores/useTurnHistoryStore.ts'),
      import('/services/turnTransaction.ts'),
      import('/services/persistentStorage.ts'),
      import('/services/actionHandler.ts'),
      import('/domain/storyCruiseRules.ts'),
    ]);

    const beforeGame = useGameStore.getState();
    const beforeTime = beforeGame.gameTimeInHours;
    const beforeWorldVersion = beforeGame.worldVersion || 0;
    const beforeWorldTickRuntime = JSON.stringify(useWorldStore.getState().worldTickRuntime);
    const beforeCursor = useStoryArchiveStore.getState().cursor;
    if (!Number.isFinite(beforeTime) || !Number.isSafeInteger(beforeCursor)) {
      throw new Error('V539 browser fixture did not hydrate authoritative time/archive state.');
    }

    const transactionId = await beginTurnTransaction('cruise');
    const requestId = 'browser-cruise-' + transactionId;
    const segmentId = 'browser-cruise-segment-' + transactionId;
    useGameStore.getState()._setStoryCruising(true);
    useStoryArchiveStore.getState().queuePendingSegment({
      id: segmentId,
      story: 'PRE-11 production cruise Tick interruption fixture',
      charactersInScene: [],
      choices: [],
      isInteractionSegment: false,
    }, [], beforeTime);

    const slices = planStoryCruiseTickSlices(48);
    const executedCommandIds = [];
    let interruptionMessage = null;
    try {
      await executeStoryCruiseTickPlan(slices, requestId, async (slice, commandId) => {
        if (slice.index === 1) {
          throw new Error('SIMULATED_BROWSER_CRASH_BETWEEN_CRUISE_SLICES');
        }
        await advanceTimeAndWorld(slice.hours, {
          commandId,
          emitNarrativeWorldEvents: slice.emitNarrativeWorldEvents,
        });
        executedCommandIds.push(commandId);
      });
    } catch (error) {
      interruptionMessage = error instanceof Error ? error.message : String(error);
    }
    await flushPendingStorageWrites();

    const afterGame = useGameStore.getState();
    const afterWorld = useWorldStore.getState();
    const archive = useStoryArchiveStore.getState();
    const history = useTurnHistoryStore.getState();
    return {
      transactionId, requestId, segmentId,
      beforeTime, beforeWorldVersion, beforeWorldTickRuntime, beforeCursor,
      afterTime: afterGame.gameTimeInHours,
      afterWorldVersion: afterGame.worldVersion || 0,
      afterWorldTickRuntime: JSON.stringify(afterWorld.worldTickRuntime),
      afterCursor: archive.cursor,
      pendingSegmentQueued: archive.pendingSegments.some(segment => segment.id === segmentId),
      pendingTransactionPresent: history.snapshots.some(snapshot => snapshot.id === transactionId),
      isStoryCruising: afterGame.isStoryCruising,
      interruptionMessage,
      executedCommandIds,
      expectedFirstCommandId: 'world.advance:cruise:' + requestId + ':0',
    };
  });

  assert.equal(cruiseInterrupted.interruptionMessage, 'SIMULATED_BROWSER_CRASH_BETWEEN_CRUISE_SLICES',
    'the browser interruption must occur only after the first real production cruise slice');
  assert.deepEqual(cruiseInterrupted.executedCommandIds, [cruiseInterrupted.expectedFirstCommandId],
    'the first stable cruise command must complete before interruption and the second slice must never execute');
  assert.equal(cruiseInterrupted.afterTime, cruiseInterrupted.beforeTime + 24,
    'the first production world.advance Tick must durably advance exactly one daily slice');
  assert.ok(cruiseInterrupted.afterWorldVersion > cruiseInterrupted.beforeWorldVersion,
    'the first production world.advance command must advance the authoritative world version');
  assert.notEqual(cruiseInterrupted.afterWorldTickRuntime, cruiseInterrupted.beforeWorldTickRuntime,
    'the first production Tick must update the authoritative WorldTickRuntime projection');
  assert.equal(cruiseInterrupted.afterCursor, cruiseInterrupted.beforeCursor,
    'queued cruise narrative remains pending and does not advance the append-only archive before outer commit');
  assert.equal(cruiseInterrupted.pendingSegmentQueued, true,
    'the cruise StorySegment must remain in the pending batch before outer transaction commit');
  assert.equal(cruiseInterrupted.pendingTransactionPresent, true,
    'the enclosing cruise TurnTransaction must remain pending at the simulated interruption boundary');
  assert.equal(cruiseInterrupted.isStoryCruising, true,
    'the in-flight cruise flag must be active immediately before simulated browser loss');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForApplication(page);
  await page.waitForFunction(async expected => {
    const [
      { useGameStore },
      { useWorldStore },
      { useStoryArchiveStore },
      { useTurnHistoryStore },
    ] = await Promise.all([
      import('/stores/useGameStore.ts'),
      import('/stores/useWorldStore.ts'),
      import('/stores/useStoryArchiveStore.ts'),
      import('/stores/useTurnHistoryStore.ts'),
    ]);
    const game = useGameStore.getState();
    const world = useWorldStore.getState();
    const archive = useStoryArchiveStore.getState();
    const history = useTurnHistoryStore.getState();
    return game.gameTimeInHours === expected.beforeTime
      && (game.worldVersion || 0) === expected.beforeWorldVersion
      && JSON.stringify(world.worldTickRuntime) === expected.beforeWorldTickRuntime
      && archive.cursor === expected.beforeCursor
      && !archive.pendingSegments.some(segment => segment.id === expected.segmentId)
      && !archive.segments.some(segment => segment.id === expected.segmentId)
      && !history.snapshots.some(snapshot => snapshot.id === expected.transactionId)
      && game.isStoryCruising === false;
  }, cruiseInterrupted, { timeout: 60_000 });

  console.log('PRE-11/V539 production cruise plan + daily WorldTick + Chromium/IndexedDB interruption rollback — PASS');


  // PRE-10/V540: accept a completed interview's exact salary quote through the
  // production applicant panel, without creating an employment contract.
  const interviewFixture = await page.evaluate(async () => {
    const fixture = await import('/tests/browser/mount-player-job-interview-panel.tsx');
    return fixture.mountPlayerJobInterviewSalaryAcceptanceFixture();
  });
  await page.getByRole('button', { name: '确认接受全部薪酬报价' }).click();
  await page.waitForTimeout(1_000);
  const interviewAcceptance = await page.evaluate(async () => {
    const fixture = await import('/tests/browser/mount-player-job-interview-panel.tsx');
    return {
      ...fixture.readPlayerJobInterviewSalaryAcceptanceFixtureState(),
      panelText: document.querySelector('#v540-player-job-interview-salary-root')?.textContent || '',
    };
  });
  console.log('V540 browser acceptance diagnostic:', JSON.stringify(interviewAcceptance));
  assert.ok(interviewAcceptance.salaryAcceptance, 'the applicant UI must persist a source-bound salary acceptance receipt; panel=' + interviewAcceptance.panelText);
  assert.equal(interviewAcceptance.salaryAcceptance.acceptedByCharacterId, interviewFixture.applicantCharacterId);
  assert.equal(interviewAcceptance.salaryAcceptance.quotes.length, 1);
  assert.equal(interviewAcceptance.salaryAcceptance.quotes[0].baseAnnualSalary, interviewFixture.baseSalary);
  assert.equal(interviewAcceptance.salaryAcceptance.quotes[0].quotedAnnualSalary, interviewFixture.expectedQuote);
  assert.equal(interviewAcceptance.applicationStatus, 'pending');
  assert.equal(interviewAcceptance.dimensionCStatus, 'pending',
    'salary acceptance must not approve the C-layer application');
  assert.equal(interviewAcceptance.factionMembers.includes(interviewFixture.applicantCharacterId), false,
    'salary acceptance must not create faction membership');
  assert.equal(interviewAcceptance.openingRemaining, 1,
    'salary acceptance must not consume a vacancy before authorized hire');
  assert.deepEqual(interviewAcceptance.applicantProfessions, [],
    'salary acceptance must not create an employment contract');
  assert.equal(interviewAcceptance.applicantCurrency, 100000,
    'salary acceptance must not transfer money to the applicant');
  assert.equal(interviewAcceptance.factionCurrency, 100000,
    'salary acceptance must not debit faction assets');
  assert.equal(interviewAcceptance.gameTimeInHours, interviewFixture.beforeTime,
    'salary acceptance must not advance world time');
  assert.ok(interviewAcceptance.worldVersion > interviewFixture.beforeWorldVersion,
    'the acceptance receipt must be committed through the authoritative world command');
  await page.evaluate(async () => {
    const fixture = await import('/tests/browser/mount-player-job-interview-panel.tsx');
    fixture.cleanupPlayerJobInterviewSalaryAcceptanceFixture();
  });
  console.log('PRE-10/V540 applicant salary acceptance, source-bound quote, no-auto-hire C-layer boundary — PASS');

  // PRE-04/V542: exercise valid production dialog confirmation through
  // dispatchGameAction, world.advance, authoritative settlement and archive reload.
  const sceneE2EContext = await browser.newContext();
  try {
    const scenePage = await sceneE2EContext.newPage();
    const scenePageErrors = [];
    scenePage.on('pageerror', error => scenePageErrors.push(error.message));
    scenePage.on('console', message => console.log('PRE-04/V542 browser console', message.type(), message.text()));
    scenePage.on('response', response => {
      if (response.url().includes('v542.mock')) console.log('PRE-04/V542 mock response status', response.status(), response.url());
    });
    scenePage.on('requestfailed', request => {
      if (request.url().includes('v542.mock')) console.log('PRE-04/V542 mock request failed', request.failure()?.errorText || 'unknown');
    });
    scenePage.on('framenavigated', frame => {
      if (frame === scenePage.mainFrame()) console.log('PRE-04/V542 main frame navigated', frame.url());
    });
    await scenePage.goto(origin, { waitUntil: 'domcontentloaded' });
    await waitForApplication(scenePage);
    await scenePage.waitForFunction(async () => {
      const { useStoryArchiveStore } = await import('/stores/useStoryArchiveStore.ts');
      return useStoryArchiveStore.getState().hydrated;
    }, null, { timeout: 30_000 });
    const sceneFixture = await scenePage.evaluate(async () => {
      const helper = await import('/tests/browser/mount-dual-cultivation-scene.tsx');
      return helper.mountDualCultivationSceneDispatchFixture();
    });
    let mockAiRequests = 0;
    const mockAiRequestDetails = [];
    await scenePage.route('https://v542.mock/**', async route => {
      const request = route.request();
      const corsHeaders = {
        'access-control-allow-origin': origin,
        'access-control-allow-methods': 'POST, OPTIONS',
        'access-control-allow-headers': 'authorization, content-type',
        'access-control-max-age': '600',
      };
      if (request.method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: corsHeaders });
        return;
      }
      mockAiRequests += 1;
      const requestPayload = request.postDataJSON();
      const requestMessages = Array.isArray(requestPayload.messages) ? requestPayload.messages : [];
      const lastUserPrompt = requestMessages.filter(message => message.role === 'user').at(-1)?.content || '';
      const isStatusCardRequest = String(lastUserPrompt).includes('【上一张状态卡JSON】');
      mockAiRequestDetails.push({
        method: request.method(),
        url: request.url(),
        bodyLength: request.postData()?.length || 0,
        roles: requestMessages.map(message => message.role),
        responseFormat: requestPayload.response_format || null,
        kind: isStatusCardRequest ? 'status-card' : 'narrative',
        lastUserPromptTail: String(lastUserPrompt).slice(-1800),
      });
      console.log('PRE-04/V542 mock provider request', mockAiRequestDetails[mockAiRequestDetails.length - 1]);
      const generated = {
        storySegment: {
          story: '主角与' + sceneFixture.eligibleFemaleName + '、' + sceneFixture.secondEligibleFemaleName + '在静室中按各自已选心法完成一天的双修修炼，三方保持专注与协调。',
          choices: ['继续按当前心法修炼', '暂停片刻检查灵力运行', '结束本轮修炼并休整'],
          interactionChoices: ['继续按当前心法调整呼吸节奏', '暂停片刻检查灵力运行', '结束本轮修炼并休整'],
          charactersInScene: [
            { name: sceneFixture.eligibleFemaleName, gender: '女性' },
            { name: sceneFixture.secondEligibleFemaleName, gender: '女性' },
          ],
          affinityChanges: [],
          relationshipChanges: [],
          itemsInScene: [],
        },
        protagonist: sceneFixture.protagonist,
      };
      const statusCardMock = {
        identity: '初识，关系未定义',
        appearance: '外貌资料保持中性记录。',
        attire: '日常衣着整洁。',
        personality: '沉稳、专注、谨慎。',
        fetishes: '暂无明确性癖',
        currentMood: '平静，专注于当前修炼。',
        currentThought: '继续按约定完成当前修炼。',
        desireValue: 20,
        bodyDetails: {
          lips: '未有特别变化',
          breasts: '未作具体描述',
          vagina: '未作具体描述',
          hips: '未作具体描述',
          anus: '未作具体描述',
          legs: '自然站立',
          pose: '静坐调息',
        },
      };
      const storyText = [generated.storySegment.story, ...(generated.storySegment.choices || []), ...(generated.storySegment.interactionChoices || [])].join('\\n');
      const mockPayloadValidation = { world: null, dualMode: null, legacyStory: null };
      try { assertGeneratedWorldPayload(generated, 'PRE-04/V542 mock fixture'); mockPayloadValidation.world = { ok: true }; }
      catch (error) { mockPayloadValidation.world = { ok: false, fieldPath: error.fieldPath, hits: error.hits, message: error.message }; }
      mockPayloadValidation.dualMode = validateEroticTextCompliance(storyText, [sceneFixture.eligibleFemaleName, sceneFixture.secondEligibleFemaleName]);
      mockPayloadValidation.legacyStory = validateAndSanitize(generated.storySegment.story);
      console.log('PRE-04/V542 mock payload preflight', mockPayloadValidation);
      assert.equal(mockPayloadValidation.world?.ok, true, `mock payload must pass canonical world policy: ${JSON.stringify(mockPayloadValidation.world)}`);
      assert.equal(mockPayloadValidation.dualMode?.ok, true, `mock narrative must pass the active erotic-mode validator: ${JSON.stringify(mockPayloadValidation.dualMode)}`);
      assert.equal(mockPayloadValidation.legacyStory?.isValid, true, `legacy text validator must preserve valid one-day narrative: ${JSON.stringify(mockPayloadValidation.legacyStory)}`);
      await route.fulfill({
        status: 200,
        headers: { ...corsHeaders, 'content-type': 'application/json' },
        body: JSON.stringify({ choices: [{ message: { content: JSON.stringify(isStatusCardRequest ? statusCardMock : generated) } }] }),
      });
      console.log('PRE-04/V542 mock response fulfilled');
    });
    const sceneDialog = scenePage.locator('#v537-dual-cultivation-dialog-root');
    await sceneDialog.getByText('双修参与者、功法与持续时间', { exact: true }).waitFor();
    const firstSceneParticipant = sceneDialog.locator('section').first();
    const secondSceneParticipant = sceneDialog.locator('section').nth(1);
    const firstAuxiliary = firstSceneParticipant.locator('label').filter({ hasText: sceneFixture.femaleAuxName }).locator('input[type="checkbox"]');
    const secondAuxiliary = secondSceneParticipant.locator('label').filter({ hasText: sceneFixture.secondFemaleAuxName }).locator('input[type="checkbox"]');
    assert.equal(await firstAuxiliary.isChecked(), false);
    assert.equal(await secondAuxiliary.isChecked(), false);
    await firstAuxiliary.check();
    await secondAuxiliary.check();
    await sceneDialog.locator('input[type="number"]').fill('1');
    await sceneDialog.locator('select').selectOption('days');
    await sceneDialog.getByRole('button', { name: '确认并开始双修' }).click();
    let dispatchStatus;
    const dispatchDeadline = Date.now() + 120_000;
    do {
      // Poll through page.evaluate so the test reads the app's main-world Zustand
      // store and fixture globals, not a separate waitForFunction execution realm.
      dispatchStatus = await scenePage.evaluate(async () => {
        const { useGameStore } = await import('/stores/useGameStore.ts');
        const error = useGameStore.getState().error;
        if (error) (window).__v542ErrorSeen = error;
        return {
          dialogCancelled: window.__v537DialogCancelled === true,
          dialogPresent: Boolean(document.querySelector('#v537-dual-cultivation-dialog-root')),
          gameError: useGameStore.getState().error || null,
          errorSeen: (window).__v542ErrorSeen || null,
          dialogText: document.querySelector('#v537-dual-cultivation-dialog-root')?.textContent || '',
          isLoading: useGameStore.getState().isLoading,
          loadingMessage: useGameStore.getState().loadingMessage,
          gameTimeInHours: useGameStore.getState().gameTimeInHours,
          worldVersion: useGameStore.getState().worldVersion,
          storyHistoryLength: useGameStore.getState().storyHistory.length,
          lastStorySegment: useGameStore.getState().storyHistory.at(-1) || null,
        };
      });
      // Optional post-commit voice configuration warnings are non-blocking; wait for
      // the production dialog's completion callback, not a presentation warning.
      if (dispatchStatus.dialogCancelled) break;
      await delay(250);
    } while (Date.now() < dispatchDeadline);
    const persistenceStatus = await scenePage.evaluate(async () => {
      const [{ useStoryArchiveStore }, { useCharacterStore }, { useWorldStore }] = await Promise.all([
        import('/stores/useStoryArchiveStore.ts'),
        import('/stores/useCharacterStore.ts'),
        import('/stores/useWorldStore.ts'),
      ]);
      const archive = useStoryArchiveStore.getState();
      return {
        archiveHydrated: archive.hydrated,
        archiveCursor: archive.cursor,
        archiveSegments: archive.segments.length,
        pendingArchiveSegments: archive.pendingSegments.length,
        characters: useCharacterStore.getState().getAllCharacters().map(character => ({
          name: character.name,
          cultivationEP: character.combatStats?.cultivationEP,
        })),
        countries: useWorldStore.getState().countries.length,
        worldTickTasks: useWorldStore.getState().worldTickRuntime.tasks.length,
      };
    });
    assert.equal(dispatchStatus.dialogCancelled, true,
      'valid dialog confirmation must complete production dispatch; diagnostic=' + JSON.stringify({ ...dispatchStatus, persistenceStatus, mockAiRequests, mockAiRequestDetails }));
    assert.ok(mockAiRequests >= 1, 'the production narrative provider must be invoked through the intercepted test endpoint');
    const sceneIds = {
      protagonistId: sceneFixture.protagonistId,
      eligibleFemaleCharacterId: sceneFixture.eligibleFemaleCharacterId,
      secondEligibleFemaleCharacterId: sceneFixture.secondEligibleFemaleCharacterId,
      maleNpcCharacterId: sceneFixture.maleNpcCharacterId,
      ordinaryFemaleCharacterId: sceneFixture.ordinaryFemaleCharacterId,
    };
    let committedStateReady = false;
    const commitDeadline = Date.now() + 120_000;
    do {
      committedStateReady = await scenePage.evaluate(async expected => {
        const [{ useGameStore }, { useStoryArchiveStore }] = await Promise.all([
          import('/stores/useGameStore.ts'),
          import('/stores/useStoryArchiveStore.ts'),
        ]);
        const game = useGameStore.getState();
        const archive = useStoryArchiveStore.getState();
        return archive.hydrated
          && game.gameTimeInHours === expected.beforeTime + 24
          && archive.cursor === expected.beforeCursor + 1
          && archive.pendingSegments.length === 0;
      }, { beforeTime: sceneFixture.before.gameTimeInHours, beforeCursor: sceneFixture.beforeArchiveCursor });
      if (committedStateReady) break;
      await delay(250);
    } while (Date.now() < commitDeadline);
    assert.equal(committedStateReady, true, 'production world advance and archive commit must finish before readback');
    const committedScene = await scenePage.evaluate(async ids => {
      const helper = await import('/tests/browser/mount-dual-cultivation-scene.tsx');
      return helper.readDualCultivationSceneDispatchFixtureState(ids);
    }, sceneIds);
    assert.equal(committedScene.gameTimeInHours, sceneFixture.before.gameTimeInHours + 24);
    assert.ok(committedScene.worldVersion > sceneFixture.before.worldVersion);
    assert.equal(committedScene.archiveCursor, sceneFixture.beforeArchiveCursor + 1);
    assert.equal(committedScene.pendingArchiveSegments, 0);
    assert.equal(committedScene.sceneSegment?.isInteractionSegment, true);
    assert.ok(committedScene.sceneSegment?.dualCultivationScene);
    assert.equal(committedScene.sceneSegment.dualCultivationScene.durationHours, 24);
    assert.equal(committedScene.sceneSegment.dualCultivationScene.participants.length, 2);
    assert.equal(committedScene.sceneSegment.dualCultivationScene.participants[0].characterId, sceneFixture.eligibleFemaleCharacterId);
    assert.deepEqual(committedScene.sceneSegment.dualCultivationScene.participants[0].selectedAbilityIds, [sceneFixture.femaleHeartId, sceneFixture.femaleAuxId]);
    assert.equal(committedScene.sceneSegment.dualCultivationScene.participants[1].characterId, sceneFixture.secondEligibleFemaleCharacterId);
    assert.deepEqual(committedScene.sceneSegment.dualCultivationScene.participants[1].selectedAbilityIds, [sceneFixture.secondFemaleHeartId, sceneFixture.secondFemaleAuxId]);
    assert.deepEqual(committedScene.archivedSegment?.dualCultivationScene, committedScene.sceneSegment.dualCultivationScene);
    assert.ok(committedScene.protagonistCultivationEP > sceneFixture.beforeProtagonistCultivationEP);
    assert.ok(committedScene.femaleCultivationEP > sceneFixture.beforeFemaleCultivationEP);
    assert.ok(committedScene.secondFemaleCultivationEP > sceneFixture.beforeSecondFemaleCultivationEP,
      'the second selected female NPC receives her own participant-specific dual-cultivation settlement');
    assert.ok(committedScene.protagonistCultivationEP - sceneFixture.beforeProtagonistCultivationEP
      > committedScene.maleNpcCultivationEP - sceneFixture.beforeMaleNpcCultivationEP,
      'the male NPC receives no dual-cultivation scene bonus beyond ordinary world progression');
    assert.ok(committedScene.femaleCultivationEP - sceneFixture.beforeFemaleCultivationEP
      > committedScene.ordinaryFemaleCultivationEP - sceneFixture.beforeOrdinaryFemaleCultivationEP,
      'an ordinary female NPC without a dual-cultivation ability receives no scene bonus');
    assert.deepEqual(committedScene.interactionTargets, sceneFixture.before.interactionTargets);

    await scenePage.reload({ waitUntil: 'domcontentloaded' });
    await waitForApplication(scenePage);
    let restoredStateReady = false;
    const restoreDeadline = Date.now() + 60_000;
    do {
      restoredStateReady = await scenePage.evaluate(async expected => {
        const [{ useGameStore }, { useStoryArchiveStore }] = await Promise.all([
          import('/stores/useGameStore.ts'),
          import('/stores/useStoryArchiveStore.ts'),
        ]);
        const game = useGameStore.getState();
        const archive = useStoryArchiveStore.getState();
        return archive.hydrated
          && game.gameTimeInHours === expected.gameTimeInHours
          && archive.cursor === expected.archiveCursor
          && archive.segments.some(segment => segment.dualCultivationScene);
      }, committedScene);
      if (restoredStateReady) break;
      await delay(250);
    } while (Date.now() < restoreDeadline);
    assert.equal(restoredStateReady, true, 'refreshed browser must restore the committed scene and archive cursor');
    const restoredScene = await scenePage.evaluate(async ids => {
      const helper = await import('/tests/browser/mount-dual-cultivation-scene.tsx');
      return helper.readDualCultivationSceneDispatchFixtureState(ids);
    }, sceneIds);
    assert.equal(restoredScene.gameTimeInHours, committedScene.gameTimeInHours);
    assert.equal(restoredScene.worldVersion, committedScene.worldVersion);
    assert.equal(restoredScene.archiveCursor, committedScene.archiveCursor);
    assert.deepEqual(restoredScene.sceneSegment?.dualCultivationScene, committedScene.sceneSegment.dualCultivationScene);
    assert.deepEqual(restoredScene.archivedSegment?.dualCultivationScene, committedScene.archivedSegment.dualCultivationScene);
    assert.equal(restoredScene.protagonistCultivationEP, committedScene.protagonistCultivationEP);
    assert.equal(restoredScene.femaleCultivationEP, committedScene.femaleCultivationEP);
    assert.equal(restoredScene.secondFemaleCultivationEP, committedScene.secondFemaleCultivationEP);
    assert.equal(restoredScene.pendingArchiveSegments, 0);
    assert.deepEqual(scenePageErrors, [], 'valid production scene dispatch/reload must not produce uncaught browser errors');
    console.log('PRE-04/V542 valid dialog confirmation -> production dispatchGameAction -> world.advance -> authoritative settlement -> archive commit/reload — PASS');
  } finally {
    await sceneE2EContext.close();
  }

  assert.deepEqual(pageErrors, [],
    'browser startup/recovery must not produce uncaught page errors: ' + pageErrors.join('; '));
  console.log(JSON.stringify({
    status: 'PASS', browser: 'Chromium', database: 'vn_simulator_persist_v10',
    recoveredGameTime: interrupted.beforeTime, restoredArchiveCursor: interrupted.beforeCursor,
    removedInterruptedTransaction: interrupted.transactionId, removedUncommittedArchiveSegment: interrupted.segmentId,
    committedSceneSegment: committedScene.segmentId, committedSceneCursor: committedScene.cursor,
    committedLegacySegment: committedScene.legacySegmentId,
  }));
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
