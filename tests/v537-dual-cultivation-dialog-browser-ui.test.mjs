import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const fixture = readFileSync('tests/browser/mount-dual-cultivation-scene.tsx', 'utf8');
const browser = readFileSync('tests/browser/prestage-turn-recovery.mjs', 'utf8');
const component = readFileSync('components/DualCultivationSceneDialog.tsx', 'utf8');
assert.ok(fixture.includes("import DualCultivationSceneDialog from '../../components/DualCultivationSceneDialog';"));
assert.ok(fixture.includes('ecsManager.addEntity('), 'browser fixture uses the real Character ECS');
assert.ok(fixture.includes("femaleOnly: true, femaleNpcOnly: true, dualCultivation: true"),
  'the eligible female NPC fixture uses the canonical female-only dual-cultivation flags');
assert.ok(fixture.includes("makeCharacter('V537 第二位合规女性 NPC', '女性'"));
assert.ok(fixture.includes("makeCharacter('V537 男性 NPC', '男性'"));
assert.ok(fixture.includes("makeCharacter('V537 普通女性 NPC', '女性'"));
assert.ok(browser.includes('mountDualCultivationSceneDialogFixture()'));
assert.ok(browser.includes('fixture.secondEligibleFemaleName'), 'browser test checks a second independently eligible female participant');
assert.ok(browser.includes('fixture.maleNpcName'), 'browser test checks male NPC exclusion');
assert.ok(browser.includes('fixture.ordinaryFemaleName'), 'browser test checks ordinary female NPC exclusion');
assert.ok(browser.includes('fixture.femaleHeartName') && browser.includes('fixture.femaleAuxName'),
  'browser test checks the active main-heart default and explicit auxiliary selection');
assert.ok(browser.includes('持续时间必须是正整数，且不能超过十年。月份按 30 天、年份按 365 天换算。'),
  'browser test exercises duration validation through the real dialog controls');
assert.ok(browser.includes('interactionTargets'), 'browser test verifies interaction targets are not rewritten');
assert.ok(browser.includes('cleanupDualCultivationSceneDialogFixture()'));
assert.ok(component.includes('isEligibleDualAbility'), 'the mounted dialog still uses the production eligibility predicate');
assert.ok(component.includes('await dispatchGameAction({'), 'the dialog submits through the existing authoritative action dispatcher');
assert.ok(component.includes("mode: 'erotic'"), 'dual-cultivation scene submission remains in erotic interaction mode');
assert.ok(component.includes("source: 'erotic-panel-action'"), 'the existing erotic panel action source is preserved');
assert.ok(component.includes('hoursToAdvance: durationHours'), 'the validated scene duration is passed to the authoritative world-time command');
assert.ok(component.includes('targetNames,'), 'the selected target identities are passed without rewriting the interaction target list');
assert.ok(component.includes('dualCultivationScene: { durationHours, participants }'), 'the exact participant/ability selection is passed as the authoritative scene payload');
assert.ok(component.includes('generateText: true'), 'the scene still uses the existing narrative generation path');

console.log('PRE-04/V537 real dialog fixture and browser interaction coverage guard — PASS');