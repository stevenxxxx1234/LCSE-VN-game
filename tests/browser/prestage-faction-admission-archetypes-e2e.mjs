import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:5179';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5179', '--strictPort'], {
  stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: 'true' },
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
async function waitForServer() {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error('Vite server exited early:\n' + serverOutput);
    try { if ((await fetch(origin)).ok) return; } catch { /* starting */ }
    await delay(250);
  }
  throw new Error('Vite server did not become ready:\n' + serverOutput);
}

let browser;
let page;
try {
  await waitForServer();
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const text = document.body?.innerText || '';
    return text.trim().length > 0 && !text.includes('正在检查存档并恢复未完成的游戏操作...');
  }, null, { timeout: 60_000 });

  const fixture = await page.evaluate(async () => {
    const module = await import('/tests/browser/mount-faction-admission-archetypes.tsx');
    return module.mountFactionAdmissionArchetypeFixture();
  });

  const archetypes = [
    { id: fixture.governmentId, title: '政务运营专员', dimensions: ['A', 'B', 'C'], territorial: true, membership: true },
    { id: fixture.memberId, title: '协会运营专员', dimensions: ['B', 'C'], territorial: false, membership: true },
    { id: fixture.venueId, title: '酒馆运营专员', dimensions: ['C'], territorial: false, membership: false },
  ];

  for (const archetype of archetypes) {
    const territorialAffiliationsBeforeSubmission = await page.evaluate(async id => {
      const module = await import('/tests/browser/mount-faction-admission-archetypes.tsx');
      return module.readFactionAdmissionArchetypeState(id).territorialAffiliations;
    }, archetype.id);
    await page.evaluate(async id => {
      const module = await import('/tests/browser/mount-faction-admission-archetypes.tsx');
      module.mountFactionAdmissionPanel(id);
    }, archetype.id);

    if (archetype.territorial) await page.getByLabel(/申请居民身份/).check();
    if (archetype.membership) await page.getByLabel(/申请加入为/).check();
    await page.getByLabel(new RegExp(archetype.title)).check();
    await page.getByLabel(/选择本次应聘使用的技能/).selectOption(fixture.skillId);
    await page.getByRole('button', { name: '提交所选维度的统一准入申请' }).click();

    await page.waitForFunction(async id => {
      const module = await import('/tests/browser/mount-faction-admission-archetypes.tsx');
      return !!module.readFactionAdmissionArchetypeState(id).application;
    }, archetype.id, { timeout: 30_000 });

    let state = await page.evaluate(async id => {
      const module = await import('/tests/browser/mount-faction-admission-archetypes.tsx');
      return module.readFactionAdmissionArchetypeState(id);
    }, archetype.id);
    assert.equal(state.application.status, 'pending');
    assert.deepEqual(state.application.selectedDimensions, archetype.dimensions,
      archetype.id + ' must expose exactly the correct A/B/C dimensions');
    assert.equal(state.jobOpenings[0].openingsRemaining, 1, 'submission must not consume a vacancy');
    assert.equal(state.professions.filter(row => row.employerFactionId === archetype.id).length, 0,
      'submission must not create an employment contract');
    if (archetype.territorial) assert.equal(state.territorialAffiliations.length, 0,
      'A-layer submission must not immediately grant residency');
    else assert.deepEqual(state.territorialAffiliations, territorialAffiliationsBeforeSubmission,
      'non-territorial archetypes must preserve prior applicant territorial identity without inventing another affiliation');
    if (!archetype.membership) assert.equal(state.membershipRecords.length, 0,
      'employment-only venue must not invent a B-layer membership');

    const applicationId = state.application.applicationId;
    await page.evaluate(async ({ factionId, applicationId }) => {
      const module = await import('/tests/browser/mount-faction-admission-archetypes.tsx');
      module.mountFactionAdmissionPanel(factionId);
      module.seedPassedSevenRoundInterview(applicationId);
    }, { factionId: archetype.id, applicationId });
    await page.getByText('PRE-10 · 薪酬报价与应聘者确认').waitFor({ timeout: 30_000 });
    await page.getByRole('button', { name: '确认接受全部薪酬报价' }).click();
    await page.getByText(/已接受本轮面试对应的全部岗位薪酬报价/u).waitFor({ timeout: 30_000 });

    state = await page.evaluate(async id => {
      const module = await import('/tests/browser/mount-faction-admission-archetypes.tsx');
      return module.readFactionAdmissionArchetypeState(id);
    }, archetype.id);
    assert.ok(state.application.playerInterview.salaryAcceptance,
      'salary acceptance must be persisted before C approval');
    assert.equal(state.jobOpenings[0].openingsRemaining, 1,
      'salary acceptance alone must not consume the vacancy');


    await page.evaluate(async id => {
      const module = await import('/tests/browser/mount-faction-admission-archetypes.tsx');
      module.mountFactionAdmissionReviewPanel(id);
    }, archetype.id);
    const cDimension = page.getByText('运营职位招聘', { exact: true }).locator('xpath=../..');

    if (archetype.territorial || archetype.membership) {
      const directButton = page.getByRole('button', { name: '直接任职：原子批准所选层级' });
      if (archetype.territorial) {
        await page.evaluate(async ({ factionId, openingId }) => {
          const module = await import('/tests/browser/mount-faction-admission-archetypes.tsx');
          module.setFactionAdmissionArchetypeOpeningActive(factionId, openingId, false);
        }, { factionId: archetype.id, openingId: fixture.openingIds[archetype.id] });
        await directButton.click();
        await page.waitForFunction(() => {
          const text = document.querySelector('[data-testid="u06e-direct-entry-status"]')?.textContent?.trim() || '';
          return text.length > 0;
        }, null, { timeout: 30_000 });
        const failureMessage = await page.getByTestId('u06e-direct-entry-status').innerText();
        assert.notEqual(failureMessage.trim(), '直接任职：所选层级已在同一事务中批准。',
          'stale C opening must reject the composite direct-entry transaction');
        state = await page.evaluate(async id => {
          const module = await import('/tests/browser/mount-faction-admission-archetypes.tsx');
          return module.readFactionAdmissionArchetypeState(id);
        }, archetype.id);
        assert.equal(state.application.status, 'pending',
          'failed C layer must roll back the earlier nested A/B decisions');
        for (const dimension of archetype.dimensions) {
          assert.equal(state.application.dimensionStatuses[dimension], 'pending',
            'failed direct entry must roll back dimension ' + dimension);
        }
        assert.equal(state.territorialAffiliations.filter(row => row.status === 'active').length, 0,
          'failed direct entry must not retain a partial A-layer affiliation');
        assert.equal(state.membershipRecords.filter(row => row.status === 'active').length, 0,
          'failed direct entry must not retain a partial B-layer membership');
        assert.equal(state.memberCharacterIds.includes(fixture.applicantCharacterId), false,
          'failed direct entry must not retain a partial legacy member-ID projection');
        assert.equal(state.enrollments.length, 0,
          'failed direct entry must not retain a partial course Enrollment projection');
        assert.equal(state.factionAssets.currency, 2_000_000,
          'failed direct entry must roll back the B-layer application fee ledger and organization balance');
        assert.equal(state.professions.filter(row => row.employerFactionId === archetype.id && row.contractStatus === 'active').length, 0,
          'failed direct entry must not retain a partial C-layer employment contract');
        assert.equal(state.jobOpenings[0].openingsRemaining, 1,
          'failed direct entry must not consume a C-layer vacancy');
        const diagnostics = await page.evaluate(async id => {
          const module = await import('/tests/browser/mount-faction-admission-archetypes.tsx');
          return module.readFactionAdmissionExecutionDiagnostics(id);
        }, archetype.id);
        assert.equal(diagnostics.activeTurnTransaction, false, 'failed direct entry must close its parent transaction');
        assert.deepEqual(diagnostics.inFlightCommandIds, [], 'failed direct entry must release nested command locks');
        await page.evaluate(async ({ factionId, openingId }) => {
          const module = await import('/tests/browser/mount-faction-admission-archetypes.tsx');
          module.setFactionAdmissionArchetypeOpeningActive(factionId, openingId, true);
        }, { factionId: archetype.id, openingId: fixture.openingIds[archetype.id] });
      }

      await directButton.click();
      await page.waitForFunction(() =>
        document.querySelector('[data-testid="u06e-direct-entry-status"]')?.textContent?.trim()
          === '直接任职：所选层级已在同一事务中批准。',
      null, { timeout: 30_000 });
      assert.equal((await page.getByTestId('u06e-direct-entry-status').innerText()).trim(),
        '直接任职：所选层级已在同一事务中批准。');
    } else {
      await cDimension.getByRole('button', { name: '批准该维度' }).click();
      const cDecisionStatus = cDimension.getByRole('status');
      try {
        await cDecisionStatus.waitFor({ timeout: 30_000 });
      } catch (error) {
        const diagnostics = await page.evaluate(async id => {
          const module = await import('/tests/browser/mount-faction-admission-archetypes.tsx');
          return module.readFactionAdmissionExecutionDiagnostics(id);
        }, archetype.id);
        const visiblePanel = await page.locator('#u06d-faction-admission-root').innerText().catch(() => '');
        const cButton = await cDimension.getByRole('button', { name: /批准该维度|处理中/u }).innerText().catch(() => '<missing>');
        throw new Error('C-layer approval did not settle within 30s; diagnostics='
          + JSON.stringify(diagnostics) + '; button=' + cButton + '; panel=' + visiblePanel
          + '; cause=' + String(error));
      }
      assert.equal((await cDecisionStatus.innerText()).trim(), '运营职位招聘已批准。',
        'C-layer reviewer command must finish successfully before readback: ' + await page.locator('#u06d-faction-admission-root').innerText());
    }
    await page.getByText('全部所选维度已批准', { exact: true }).waitFor({ timeout: 5_000 });
    assert.equal(await cDimension.getByRole('button').count(), 0,
      'completed admission history must remain visible but must not offer another decision');

    state = await page.evaluate(async id => {
      const module = await import('/tests/browser/mount-faction-admission-archetypes.tsx');
      return module.readFactionAdmissionArchetypeState(id);
    }, archetype.id);
    assert.equal(state.application.status, 'approved',
      'all selected dimensions must close the application: ' + JSON.stringify({
        selectedDimensions: state.application.selectedDimensions,
        dimensionStatuses: state.application.dimensionStatuses,
        decisionHistory: state.application.decisionHistory,
        reviewPanel: await page.locator('#u06d-faction-admission-root').innerText().catch(() => ''),
      }));
    assert.equal(state.application.dimensionStatuses.C, 'approved');
    assert.equal(state.jobOpenings[0].openingsRemaining, 0, 'approved one-off employment consumes exactly one vacancy');
    assert.equal(state.professions.filter(row => row.employerFactionId === archetype.id && row.contractStatus === 'active').length, 1,
      'C-layer approval must read back one active employment contract');
    if (!archetype.membership) assert.equal(state.membershipRecords.length, 0,
      'employment-only venue remains without a fictitious membership after hire');
    console.log(JSON.stringify({
      status: 'PASS', archetype: archetype.id, selectedDimensions: state.application.selectedDimensions,
      approvedDimensions: Object.entries(state.application.dimensionStatuses).filter(([key, value]) =>
        state.application.selectedDimensions.includes(key) && value === 'approved').map(([key]) => key),
      activeContracts: state.professions.filter(row => row.employerFactionId === archetype.id && row.contractStatus === 'active').length,
      activeMemberships: state.membershipRecords.filter(row => row.characterId === fixture.applicantCharacterId && row.status === 'active').length,
    }));
  }

  assert.equal((await page.evaluate(async () => {
    const module = await import('/tests/browser/mount-faction-admission-archetypes.tsx');
    return module.readFactionAdmissionArchetypeState('faction:u06d:government').territorialAffiliations
      .filter(row => row.status === 'active' && row.kind === 'resident').length;
  })), 1);
  assert.deepEqual(pageErrors, [], 'browser runtime errors: ' + pageErrors.join(' | '));
  console.log('PRE-FIX-U06D/U06E three archetypes — atomic territorial A/B/C and member-organization B/C direct entry with rollback, employment-only venue C independent approval, salary acceptance, hire, vacancy and readback: PASS');
} finally {
  if (page) {
    try {
      await page.evaluate(async () => {
        const module = await import('/tests/browser/mount-faction-admission-archetypes.tsx');
        module.cleanupFactionAdmissionArchetypeFixture();
      });
    } catch { /* browser may already be closing */ }
  }
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
