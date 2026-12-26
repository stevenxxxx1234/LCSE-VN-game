import assert from 'node:assert/strict';
import fs from 'node:fs';

const action = fs.readFileSync('services/actionHandler.ts', 'utf8');
const types = fs.readFileSync('types.ts', 'utf8');
const writer = fs.readFileSync('services/authoritativeCharacterService.ts', 'utf8');
const settlement = fs.readFileSync('services/dualCultivationSettlementService.ts', 'utf8');
const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const workflow = fs.readFileSync('.github/workflows/verify-pre-01-02-technique.yml', 'utf8');

assert.match(action, /resolveAuthoritativeDualCultivationPlan\(request\)/u,
  'the structured request is checked against live Character and charm authorities before AI');
assert.match(action, /segmentWithId = \{[\s\S]*?dualCultivationScene:[\s\S]*?schemaVersion: 1/u,
  'the accepted scene receives a server-authored immutable calculation snapshot');
assert.match(types, /dualCultivationScene\?: DualCultivationSceneSnapshot/u);
assert.match(types, /StorySegmentFromAI = Omit<StorySegment,[^;]*'dualCultivationScene'/u,
  'AI cannot author or overwrite the settlement snapshot');
assert.match(action, /advanceTimeAndWorldCore\(hoursToAdvance, tickId, \{[\s\S]*?\}\);[\s\S]*?settleCommittedDualCultivationScene/u,
  'ordinary world tick completes before scene-only EP additions');
assert.match(action, /world\.advance:dual-cultivation:\$\{options\.dualCultivationScene\.segmentId\}/u,
  'one scene uses a stable world-tick idempotency key');
assert.match(settlement, /dual-cultivation:scene:\$\{segmentId\}:\$\{contribution\.characterId\}/u,
  'each participant uses a stable CharacterId child command key');
assert.match(settlement, /updateCharacterByIdAuthoritatively\([\s\S]*?childCommandId/u,
  'EP changes use the Character authoritative write service');
assert.match(settlement, /DUAL_CULTIVATION_SETTLEMENT_EP_READBACK_MISMATCH/u,
  'EP settlement requires authoritative readback');
assert.match(writer, /commandId,/u,
  'authoritative Character write forwards the optional stable command ID');
assert.match(action, /settleCommittedDualCultivationScene\([\s\S]*?options\.dualCultivationScene\.segmentId/u,\n  'world Tick invokes the extracted PRE-04 settlement service');\nassert.match(action, /runPostCommitInternalProjection\(mode, '本轮世界时间推进'/u,
  'all scene additions remain within the existing hidden rollback checkpoint');
assert.match(settlement, /resolveAuthoritativeEP\([\s\S]*?cultivationEP/u,
  'EP is derived from the existing numeric authority');
assert.ok(packageJson.scripts['test:v497-dual-cultivation-authoritative-settlement']);
assert.match(workflow, /Run V497 PRE-04 committed scene authoritative EP settlement/u);
assert.match(action, /if \(request\.dualCultivationScene\) resolveAuthoritativeDualCultivationPlan\(request\)/u);
assert.match(action, /if \(sceneSnapshot\.durationHours !== hoursToAdvance/u);
console.log('V497 PRE-04 authoritative scene settlement wiring invariants — PASS');
