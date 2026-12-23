import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const insight = require('../.test-build/domain/npcInsightRules.js');
const npc = require('../.test-build/domain/npcAgentRules.js');
const technique = require('../.test-build/domain/techniqueRules.js');
const { runTransactionLifecycle } = require('../.test-build/domain/transactionBoundary.js');

const heart = { id: 'heart_known_1', name: '青木主修心诀', category: 'technique', subCategory: '主修心法', tier: 1, qualityTier: 2, proficiency: 10, requiresCultivation: true, source: '书籍', sourceBookIds: [], learningSources: [], effectProfile: technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '主修心法', tier: 1, qualityTier: 2 }) };
const spirit = { id: 'spirit_known_1', name: '静识修习篇', category: 'spirit_technique', subCategory: '精神修炼', tier: 1, qualityTier: 2, proficiency: 10, requiresCultivation: true, source: '书籍', sourceBookIds: [], learningSources: [], effectProfile: technique.createTechniqueEffectProfile({ category: 'spirit_technique', subCategory: '精神修炼', tier: 1, qualityTier: 2 }) };
const base = {
  characterId: 'char_npc_insight_0001', name: '悟道测试 NPC', gender: '男性', age: 30, ageInDays: 10000, lifespanDays: 30000,
  description: '勤奋修炼，善于领悟', personalityTraitsText: '勤奋修炼', preferences: { text: '追求突破', isLocked: false },
  professions: [], assets: {}, skills: [], stats: [], attributes: [], affinities: [], relationships: [], equipment: {}, isFollowed: false, lifeStatus: 'alive',
  combatStats: { cultivationLevel: { tier: 2, subTier: 1 }, spirit: { tier: 2, subTier: 1 }, enlightenment: { tier: 3, subTier: 1 },
    cultivationAptitude: { tier: 3 }, spiritAptitude: { tier: 3 }, enlightenmentAptitude: { tier: 4 },
    goldAffinityAptitude: { tier: 1 }, woodAffinityAptitude: { tier: 1 }, waterAffinityAptitude: { tier: 1 },
    fireAffinityAptitude: { tier: 3 }, earthAffinityAptitude: { tier: 1 }, windAffinityAptitude: { tier: 1 }, thunderAffinityAptitude: { tier: 1 },
    cultivationEP: 2000, spiritEP: 1500, enlightenmentEP: 1800 },
};

const first = insight.resolveNpcInsightCandidate(base);
const femaleHeartActor = { ...base, gender: '女性' };
const femaleHeartCandidate = insight.resolveNpcInsightCandidate(femaleHeartActor);
assert.equal(femaleHeartCandidate.category, 'technique');
assert.equal(femaleHeartCandidate.subCategory, '主修心法');
assert.equal(femaleHeartCandidate.effectMode, 'state');
assert.equal(femaleHeartCandidate.effectScope, 'cultivation');
assert.equal(femaleHeartCandidate.femaleOnly, true);
assert.equal(femaleHeartCandidate.dualCultivation, true,
  'female NPC main-heart insight uses the dedicated female dual-heart template');
assert.equal(femaleHeartCandidate.femaleNpcOnly, true);
assert.notEqual(
  insight.npcInsightGoalId(base.characterId, first),
  insight.npcInsightGoalId(femaleHeartActor.characterId, femaleHeartCandidate),
  'female dual-heart and ordinary main-heart goals have distinct stable identities',
);
const femaleHeartProfile = npc.ensureNpcAgentProfile(femaleHeartActor, 0);
const femaleHeartGoal = femaleHeartProfile.goals.find(row => row.type === 'insight');
const femaleHeartContract = insight.createNpcInsightGoalContract(
  { ...femaleHeartActor, npcAgent: femaleHeartProfile }, femaleHeartGoal.id, 0,
);
assert.ok(femaleHeartContract);
assert.equal(femaleHeartContract.dualCultivation, true);
assert.equal(femaleHeartContract.effectMode, 'state');
assert.equal(femaleHeartContract.effectScope, 'cultivation');
assert.equal(insight.validateNpcInsightGoalContract(
  { ...femaleHeartActor, npcAgent: femaleHeartProfile },
  femaleHeartContract, femaleHeartContract.dueAtWorldHours,
).ok, true);
assert.equal(insight.validateNpcInsightGoalContract(
  { ...femaleHeartActor, gender: '男性', npcAgent: femaleHeartProfile },
  femaleHeartContract, femaleHeartContract.dueAtWorldHours,
).state, 'FALSE',
  'a pending female-exclusive dual-heart insight contract cannot be replayed by a male character');
assert.deepEqual({ category: first.category, subCategory: first.subCategory, tier: first.tier, qualityTier: first.qualityTier, durationHours: first.durationHours },
  { category: 'technique', subCategory: '主修心法', tier: 2, qualityTier: 1, durationHours: 48 });
assert.equal(insight.resolveNpcInsightCandidate({ ...base, skills: [heart] }).subCategory, '精神修炼');
const firstKillingCandidate = insight.resolveNpcInsightCandidate({ ...base, skills: [heart, spirit] });
assert.equal(firstKillingCandidate.subCategory, '杀法', 'NPC insight continues beyond the two core cultivation methods into attack techniques');
assert.equal(firstKillingCandidate.damageMode, 'physical', 'NPC insight can create a physical active killing technique');
const withPhysicalKilling = { ...base, skills: [heart, spirit, { id: 'kill-physical', category: 'technique', subCategory: '杀法', damageMode: 'physical', elementalAffinity: [] }] };
const elementalKillingCandidate = insight.resolveNpcInsightCandidate(withPhysicalKilling);
assert.equal(elementalKillingCandidate.subCategory, '杀法');
assert.equal(elementalKillingCandidate.damageMode, 'energy', 'NPC insight also offers energy active killing techniques');
assert.deepEqual(elementalKillingCandidate.elementalAffinity, ['火'], 'NPC elemental killing insight uses the strongest qualified elemental affinity');
const withElementalKilling = { ...withPhysicalKilling, skills: [...withPhysicalKilling.skills, { id: 'kill-elemental', category: 'technique', subCategory: '杀法', damageMode: 'energy', elementalAffinity: ['火'] }] };
const pureEnergyKillingCandidate = insight.resolveNpcInsightCandidate(withElementalKilling);
assert.equal(pureEnergyKillingCandidate.damageMode, 'energy');
assert.equal(pureEnergyKillingCandidate.elementalAffinity, undefined, 'NPC insight can separately create pure-energy killing techniques without an elemental affinity requirement');
assert.equal(insight.resolveNpcInsightCandidate({ ...base, combatStats: { ...base.combatStats, cultivationLevel: { tier: 0 } } }), null);
assert.equal(insight.resolveNpcInsightCandidate({ ...base, lifeStatus: 'deceased' }), null);
assert.equal(insight.resolveNpcInsightCandidate({ ...base, ageInDays: base.lifespanDays - 2 }), null, 'existing player timed-action lifespan gate is preserved');

const profile = npc.ensureNpcAgentProfile(base, 0);
const goal = profile.goals.find(row => row.type === 'insight');
assert.ok(goal, 'NPC profile creates an explicit insight goal for a missing heart method');
assert.equal(goal.priority, 75, 'missing mandatory heart method is prioritized above optional cultivation practice');
const goalCharacter = { ...base, npcAgent: profile };
const decision = npc.decideNpcIntent(goalCharacter, 6);
assert.equal(decision.action, 'insight');
assert.equal(decision.goal.id, goal.id);
const contract = insight.createNpcInsightGoalContract(goalCharacter, goal.id, 6);
assert.ok(contract);
assert.equal(contract.dueAtWorldHours, 54);
assert.equal(insight.validateNpcInsightGoalContract(goalCharacter, contract, 53).ok, false, 'insight cannot complete before its tier-based elapsed time');
assert.equal(insight.validateNpcInsightGoalContract(goalCharacter, contract, 53).state, 'UNKNOWN', 'not-yet-due remains unknown rather than false');
assert.equal(insight.validateNpcInsightGoalContract(undefined, contract, 54).state, 'UNKNOWN', 'missing actor evidence remains unknown');
assert.equal(insight.validateNpcInsightGoalContract(goalCharacter, contract, 54).ok, true);
const nearEndAtStart = { ...base, lifespanDays: base.ageInDays + 2.5 };
const nearEndCandidate = insight.resolveNpcInsightCandidate(nearEndAtStart);
assert.ok(nearEndCandidate, 'existing timed-action gate permits actions that finish before death');
const nearEndProfile = npc.ensureNpcAgentProfile(nearEndAtStart, 0);
const nearEndGoal = nearEndProfile.goals.find(row => row.type === 'insight');
const nearEndContract = insight.createNpcInsightGoalContract({ ...nearEndAtStart, npcAgent: nearEndProfile }, nearEndGoal.id, 0);
const nearEndAfterDuration = { ...nearEndAtStart, ageInDays: nearEndAtStart.ageInDays + 2, npcAgent: nearEndProfile };
assert.equal(insight.resolveNpcInsightCandidate(nearEndAfterDuration), null, 'fresh candidates respect the remaining-lifespan gate');
assert.equal(insight.validateNpcInsightGoalContract(nearEndAfterDuration, nearEndContract, nearEndContract.dueAtWorldHours).ok, true, 'a previously eligible insight is not invalidated by its own elapsed time');
assert.equal(insight.validateNpcInsightGoalContract({ ...goalCharacter, lifeStatus: 'deceased' }, contract, 54).ok, false);
assert.equal(insight.validateNpcInsightGoalContract({ ...goalCharacter, skills: [heart] }, contract, 54).ok, false, 'stale target category is rejected');
assert.equal(insight.validateNpcInsightGoalContract({ ...goalCharacter, characterId: 'char_other' }, contract, 54).ok, false, 'identity substitution is rejected');
assert.equal(insight.createNpcInsightTaskIdentity(base.characterId, goal.id, 'tick-1').taskId,
  insight.createNpcInsightTaskIdentity(base.characterId, goal.id, 'tick-1').taskId, 'task identity is stable');
const tampered = { ...contract, abilityId: 'technique:npc-insight-0000000000000000' };
assert.equal(insight.validateNpcInsightGoalContract(goalCharacter, tampered, 54).reason, 'NPC_INSIGHT_STABLE_IDENTITY_MISMATCH');
assert.equal(insight.validateNpcInsightGoalContract(goalCharacter, tampered, 54).state, 'CONFLICT');

const abandonedInsightProfile = { ...profile, goals: profile.goals.map(row => row.type === 'insight' ? { ...row, status: 'abandoned' } : row) };
const reactivated = npc.ensureNpcAgentProfile({ ...base, npcAgent: abandonedInsightProfile }, 12);
assert.ok(reactivated.goals.some(row => row.id === goal.id && row.type === 'insight' && row.status === 'active'), 'an eligible insight goal can be safely reactivated after a prior stale/abandoned attempt');

const afterHeart = { ...base, skills: [heart] };
const spiritInsightProfile = npc.ensureNpcAgentProfile(afterHeart, 6);
const spiritInsightGoal = spiritInsightProfile.goals.find(row => row.type === 'insight');
const spiritInsightActor = { ...afterHeart, npcAgent: spiritInsightProfile };
const spiritCandidate = insight.resolveNpcInsightCandidate(afterHeart);
assert.equal(spiritCandidate.category, 'spirit_technique');
assert.equal(spiritCandidate.tier, 2,
  'NPC insight spirit potential is bounded by the lower of cultivation, spirit and enlightenment ranks');
const spiritOneActor = {
  ...afterHeart,
  combatStats: { ...afterHeart.combatStats, spirit: { tier: 1, subTier: 1 } },
};
assert.equal(insight.resolveNpcInsightCandidate(spiritOneActor).tier, 1,
  'low spirit rank cannot generate a spirit method above the separate spirit capability');
const spiritInsightContract = insight.createNpcInsightGoalContract(spiritInsightActor, spiritInsightGoal.id, 6);
assert.ok(spiritInsightContract);
assert.equal(spiritInsightContract.category, 'spirit_technique');
assert.equal(spiritInsightContract.spiritTierAtPlanning, 2,
  'spirit-method insight contracts snapshot the distinct spirit rank');
assert.equal(insight.validateNpcInsightGoalContract(spiritInsightActor, spiritInsightContract, spiritInsightContract.dueAtWorldHours).ok, true);
const spiritRankChanged = {
  ...spiritInsightActor,
  combatStats: { ...spiritInsightActor.combatStats, spirit: { tier: 1, subTier: 1 } },
};
assert.equal(insight.validateNpcInsightGoalContract(spiritRankChanged, spiritInsightContract, spiritInsightContract.dueAtWorldHours).state, 'CONFLICT',
  'a pending spirit-method insight is stale when the spirit capability changes');

const afterHeartProfile = npc.ensureNpcAgentProfile(afterHeart, 6);
assert.ok(afterHeartProfile.goals.some(row => row.type === 'insight' && row.targetId === 'spirit_technique:精神修炼'));
const withBoth = npc.ensureNpcAgentProfile({ ...base, skills: [heart, spirit], npcAgent: profile }, 12);
assert.ok(withBoth.goals.some(row => row.type === 'insight' && row.status === 'active' && row.targetId === 'technique:杀法'), 'NPC insight continues to the next missing supported skill instead of stopping after heart and spirit methods');

const coreAndFirstAux = [
  heart, spirit,
  { id: 'kill-physical', category: 'technique', subCategory: '杀法', damageMode: 'physical', elementalAffinity: [] },
  { id: 'kill-elemental', category: 'technique', subCategory: '杀法', damageMode: 'energy', elementalAffinity: ['火'] },
  { id: 'kill-pure-energy', category: 'technique', subCategory: '杀法', damageMode: 'energy', elementalAffinity: [] },
  { id: 'spirit_attack', category: 'spirit_technique', subCategory: '精神攻击' },
  { id: 'move', category: 'technique', subCategory: '身法' },
  { id: 'defense', category: 'technique', subCategory: '防御' },
  { id: 'spirit_defense', category: 'spirit_technique', subCategory: '精神防御' },
  { id: 'energy_defense', category: 'spirit_technique', subCategory: '元素能量防御' },
  ...['amplification', 'escape', 'longevity'].map((kind, index) => ({ id: `aux_${index}`, category: 'technique', subCategory: '辅助功法', effectProfile: { techniqueEffectKind: kind } })),
];
const femaleNpc = { ...base, gender: '女性', skills: coreAndFirstAux };
const femaleDualCandidate = insight.resolveNpcInsightCandidate(femaleNpc);
assert.equal(femaleDualCandidate.subCategory, '辅助功法');
assert.equal(femaleDualCandidate.techniqueEffectKind, 'dualCultivation', 'female NPC can insight the female-only auxiliary dual-cultivation method');
const maleAfterCommonAux = insight.resolveNpcInsightCandidate({ ...base, skills: coreAndFirstAux });
assert.equal(maleAfterCommonAux.subCategory, '辅助功法');
assert.equal(maleAfterCommonAux.techniqueEffectKind, 'enlightenment', 'male NPC never receives a dual-cultivation insight candidate');
const lowTierRare = insight.resolveNpcInsightCandidate({ ...base, skills: [heart, spirit, ...coreAndFirstAux.slice(2)] });
assert.notEqual(lowTierRare.subCategory, '增强资质', 'below tier seven no rare aptitude secret art is offered');

let simulatedState = 'before';
const rollbackLog = [];
await assert.rejects(runTransactionLifecycle({
  begin: async () => { rollbackLog.push('begin'); return 'parent-world-advance'; },
  commit: async () => { rollbackLog.push('commit'); },
  rollback: async id => { rollbackLog.push(`rollback:${id}`); simulatedState = 'before'; },
}, async () => { simulatedState = 'mutated'; throw new Error('nested insight readback failure'); }), /nested insight readback failure/);
assert.equal(simulatedState, 'before', 'failed nested work restores the parent transaction state');
assert.deepEqual(rollbackLog, ['begin', 'rollback:parent-world-advance'], 'failed nested work never reaches commit');

console.log('V20.73 NPC insight rules: supported category selection, tier/aptitude gates, explicit goal, elapsed-time contract, stable identity, stale-target and duplicate guards — PASS');
