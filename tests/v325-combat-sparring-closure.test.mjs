import assert from 'node:assert/strict';
import fs from 'node:fs';

const service = fs.readFileSync('services/combatService.ts', 'utf8');
const model = fs.readFileSync('domain/v214ModelExtensions.ts', 'utf8');
import * as policy from '../.test-build/domain/combatEncounterPolicy.js';

// Regression: sparring terminal state is the effective paired session state,
// not the ordinary lethal-defeat projection (which intentionally remains active).
assert.match(service, /const encounterFinished = effectiveStatusA !== 'active' && effectiveStatusD !== 'active'/);
assert.match(service, /const xpOutcomeA = effectiveStatusA/);
assert.match(service, /const xpOutcomeD = effectiveStatusD/);
assert.match(service, /ruleId: COMBAT_POLICY_DEFAULTS_V1\.battleSkill\.ruleId/);

// Admission must read the shared RelationEdge authority, not Character projection rows.
assert.match(service, /getDirectedAffinity\(attacker\.name, defender\.name\)/);
assert.match(service, /getDirectedAffinity\(defender\.name, attacker\.name\)/);
assert.doesNotMatch(service, /const affinityA = \(attacker\.affinities/);

// Sparring gains are committed in the same command and both projections are read back.
assert.match(service, /relations\.setAffinity\(attacker\.name, defender\.name, sparringAffinityPlan\.aToB\)/);
assert.match(service, /relations\.setAffinity\(defender\.name, attacker\.name, sparringAffinityPlan\.bToA\)/);
assert.match(service, /切磋双方好感权威边及角色投影读回不一致/);
assert.match(model, /sparringInterest\?: number/);

// At zero XP the progression has one-based tier/realm semantics, matching the first threshold of 0.
assert.deepEqual(policy.getBattleSkillTierProjection(0), { tier: 1, masteryRealm: 1 });
assert.deepEqual(policy.getBattleSkillTierProjection(99), { tier: 1, masteryRealm: 1 });
assert.deepEqual(policy.getBattleSkillTierProjection(100), { tier: 2, masteryRealm: 1 });
assert.deepEqual(policy.getBattleSkillTierProjection(1000), { tier: 6, masteryRealm: 2 });
assert.throws(() => policy.getBattleSkillTierProjection(-1));

const ransomTotal = policy.validateRansomContributions({
  requiredValue: 100,
  allowedPayers: [{ kind: 'character', id: 'loser-1' }, { kind: 'faction', id: 'faction-1' }],
  contributions: [
    { payer: { kind: 'character', id: 'loser-1' }, currency: 40, assets: [] },
    { payer: { kind: 'faction', id: 'faction-1' }, currency: 60, assets: [] },
  ],
});
assert.equal(ransomTotal, 100);
assert.throws(() => policy.validateRansomContributions({
  requiredValue: 1, allowedPayers: [{ kind: 'faction', id: 'faction-1' }],
  contributions: [{ payer: { kind: 'faction', id: 'faction-1' }, currency: 0, assets: [{ assetId: 'asset-1', owner: { kind: 'character', id: 'loser-1' }, verifiedValue: 1 }] }],
}));
assert.throws(() => policy.validateRansomContributions({
  requiredValue: 1, allowedPayers: [{ kind: 'character', id: 'loser-1' }],
  contributions: [{ payer: { kind: 'character', id: 'loser-1' }, currency: 1, assets: [] }, { payer: { kind: 'character', id: 'loser-1' }, currency: 1, assets: [] }],
}));

const ransomDecision = policy.resolveRansomAcceptance({ demandedValue: 100, payerLiquidCurrency: 300, payerAssetValue: 100, factionAvailableValue: 0, deterministicRollBasisPoints: 0 });
assert.equal(ransomDecision.willingnessCeiling, 100);
assert.equal(ransomDecision.accepted, false); // At the willingness ceiling, acceptance chance is zero.

const gains = policy.resolveSparringAffinityGain({ actorInterest: 100, recipientInterest: 0 });
assert.deepEqual(gains, { actorGain: 6, recipientGain: 2 });
console.log('V20.68.9 sparring terminal XP, RelationEdge admission/gain, affinity readback and one-based progression regression guards passed.');
