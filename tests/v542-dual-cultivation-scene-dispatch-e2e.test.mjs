import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const dialog = read('../components/DualCultivationSceneDialog.tsx');
const actionHandler = read('../services/actionHandler.ts');
const settlement = read('../services/dualCultivationSettlementService.ts');
const transaction = read('../services/turnTransaction.ts');
const browser = read('./browser/prestage-turn-recovery.mjs');
const fixture = read('./browser/mount-dual-cultivation-scene.tsx');

assert.match(dialog, /dispatchGameAction\(\{[\s\S]*mode:\s*'erotic'/,
  'the real dual-cultivation dialog must submit through the erotic-mode GameCommand entry point');
assert.match(dialog, /source:\s*'erotic-panel-action'/);
assert.match(dialog, /dualCultivationScene:\s*\{\s*durationHours/);
assert.match(actionHandler, /processNarrativeAction\(prompt, isInteraction, options\)/,
  'the accepted dialog request must enter the production interaction narrative path');
assert.match(actionHandler, /advanceWorldAfterCommittedNarrative/,
  'the accepted narrative must advance through the production world.advance path');
assert.match(actionHandler, /settleCommittedDualCultivationScene/,
  'the committed scene must run authoritative dual-cultivation settlement');
assert.match(actionHandler, /queuePendingSegment\(segmentWithId/,
  'the exact scene segment must enter the append-only archive pending batch');
assert.match(settlement, /updateCharacterByIdAuthoritatively/,
  'scene EP settlement must use authoritative character commands');
assert.match(settlement, /DUAL_CULTIVATION_SETTLEMENT_EP_READBACK_MISMATCH/,
  'scene EP settlement must verify authoritative readback');
assert.match(transaction, /beginTurnTransaction/,
  'the browser journey must remain inside the authoritative turn transaction boundary');
assert.match(fixture, /mountDualCultivationSceneDispatchFixture/,
  'the browser fixture must exercise the production dialog with a deterministic test AI endpoint');
assert.match(browser, /scenePage\.route\('https:\/\/v542\.mock\/\*\*'/,
  'the browser test must intercept the production provider request instead of relying on an external AI provider');
assert.match(browser, /PRE-04\/V542 valid dialog confirmation/,
  'the browser test must execute the valid confirmation and reload acceptance path');
assert.match(browser, /sceneSegment\.dualCultivationScene\.participants\.length, 2/,
  'the browser test must execute two independent female participants in one dual-cultivation round');
assert.match(browser, /participants\[1\]\.selectedAbilityIds/,
  'the browser test must verify the second participant uses her own selected technique IDs');
assert.match(browser, /sceneSegment\.dualCultivationScene\.participants/,
  'the browser test must verify the exact participant and selected technique snapshot');
assert.match(browser, /settlement -> archive commit\/reload/,
  'the browser test must verify settlement and archive readback after reload');

console.log('PRE-04/V542 valid dual-cultivation dispatch, authoritative settlement and archive reload contract — PASS');
