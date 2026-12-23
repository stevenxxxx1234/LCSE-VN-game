import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const practice = require('../.test-build/domain/npcPracticeRules.js');
const npc = require('../.test-build/domain/npcAgentRules.js');
const technique = require('../.test-build/domain/techniqueRules.js');

const heart = {
  id: 'heart_method_01', name: '青木主修心诀', category: 'technique', subCategory: '主修心法',
  tier: 1, qualityTier: 2, proficiency: 0, requiresCultivation: true,
  effectProfile: technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '主修心法', tier: 1, qualityTier: 2, proficiency: 0 }),
};
const spirit = {
  id: 'spirit_method_01', name: '静识修习篇', category: 'spirit_technique', subCategory: '精神修炼',
  tier: 1, qualityTier: 1, proficiency: 0, requiresCultivation: true,
  effectProfile: technique.createTechniqueEffectProfile({ category: 'spirit_technique', subCategory: '精神修炼', tier: 1, qualityTier: 1, proficiency: 0 }),
};
const base = {
  characterId: 'char_npc_practice_0001', name: '修炼测试 NPC', gender: '男性', age: 25, ageInDays: 9000, lifespanDays: 30000,
  description: '重视修行的角色', personalityTraitsText: '勤奋修炼', preferences: { text: '专注修行', isLocked: false },
  professions: [{ id: 'job_1', name: '研究员', contractStatus: 'active' }], assets: {}, skills: [heart, spirit], stats: [], attributes: [],
  affinities: [], relationships: [], equipment: {}, isFollowed: false, lifeStatus: 'alive',
  activeCultivationMethodId: heart.id, activeSpiritMethodId: spirit.id,
  combatStats: {
    cultivationLevel: { tier: 1, subTier: 1 }, spirit: { tier: 1, subTier: 1 },
    cultivationAptitude: { tier: 3 }, spiritAptitude: { tier: 4 }, enlightenmentAptitude: { tier: 2 },
    cultivationEP: 1000, spiritEP: 500,
  },
};

const femaleDualHeart = {
  ...heart, id: 'female_dual_heart_practice',
  femaleOnly: true, dualCultivation: true, femaleNpcOnly: true,
  effectMode: 'state', effectScope: 'cultivation',
  effectProfile: technique.createTechniqueEffectProfile({
    category: 'technique', subCategory: '主修心法', tier: 1, qualityTier: 2, proficiency: 0, dualCultivation: true,
  }),
};
const femalePracticeActor = {
  ...base, gender: '女性', skills: [femaleDualHeart, spirit],
  activeCultivationMethodId: femaleDualHeart.id,
  npcAgent: { schemaVersion: 1, goals: [{ id: 'goal_female_dual_heart', type: 'cultivate',
    description: '修炼女性双修主修心法', priority: 68, status: 'active', createdAtHours: 0,
    targetId: femaleDualHeart.id }], memories: [], lastDecisionAtHours: 6 },
};
assert.equal(practice.resolveNpcPracticeCandidate(femalePracticeActor).ability.id, femaleDualHeart.id,
  'female NPCs may autonomously practice their dual-marked main heart as ordinary self-cultivation');
const femalePracticeContract = practice.createNpcPracticeGoalContract(
  femalePracticeActor, 'goal_female_dual_heart', 12, femaleDualHeart.id,
);
assert.ok(femalePracticeContract);
assert.equal(practice.validateNpcPracticeGoalContract(
  femalePracticeActor, femalePracticeContract, 12,
).ok, true);
const maleDualHeartActor = {
  ...femalePracticeActor, gender: '男性',
};
assert.equal(practice.resolveNpcPracticeCandidate(maleDualHeartActor).ability.id, spirit.id,
  'male NPC practice selection skips female-only dual-heart records');
assert.equal(practice.validateNpcPracticeGoalContract(
  maleDualHeartActor, femalePracticeContract, 12,
).reason, 'NPC_PRACTICE_FEMALE_ONLY_METHOD_REQUIRED',
'male NPCs cannot replay a previously valid female-only dual-heart practice contract');

const taskIdentity = practice.createNpcPracticeTaskIdentity('actor'.repeat(50), 'goal'.repeat(50), 'tick'.repeat(50));
assert.ok(taskIdentity.taskId.length <= 128 && taskIdentity.idempotencyKey.length <= 128);
assert.deepEqual(taskIdentity, practice.createNpcPracticeTaskIdentity('actor'.repeat(50), 'goal'.repeat(50), 'tick'.repeat(50)));
assert.throws(() => practice.createNpcPracticeTaskIdentity('', 'goal', 'tick'), /IDENTITY_INVALID/);

const candidate = practice.resolveNpcPracticeCandidate(base);
assert.equal(candidate.slot, 'cultivation', 'mandatory heart method has priority over the additional spirit method');
assert.equal(candidate.ability.id, heart.id);
const afterHeartPractice = { ...base, skills: [{ ...heart, proficiency: 1 }, spirit] };
assert.equal(practice.resolveNpcPracticeCandidate(afterHeartPractice).slot, 'spirit', 'spirit method receives autonomous practice once it is less mastered than the heart method');
const goalCharacter = { ...base, npcAgent: { schemaVersion: 1, goals: [{ id: 'goal_cultivate_1', type: 'cultivate', description: '修炼青木主修心诀', priority: 68, status: 'active', createdAtHours: 0, targetId: heart.id }], memories: [], lastDecisionAtHours: 6 } };
const contract = practice.createNpcPracticeGoalContract(goalCharacter, 'goal_cultivate_1', 12);
assert.ok(contract);
assert.equal(contract.schemaVersion, 2);
assert.equal(contract.ruleId, 'npc-practice-v2');
assert.equal(contract.practiceHours, 1);
assert.equal(contract.expectedTierAfter, 1);
assert.equal(contract.expectedPotentialTierAfter, 1);
assert.equal(contract.expectedMasteryRealmAfter, 1);
assert.equal(contract.expectedCreditedUseCountAfter, 0);
assert.equal(contract.expectedProficiencyAfter, 1);
assert.equal(practice.validateNpcPracticeGoalContract(goalCharacter, contract, 12).ok, true);
assert.equal(practice.validateNpcPracticeGoalContract({ ...goalCharacter, lifeStatus: 'deceased' }, contract, 12).ok, false);
assert.equal(practice.validateNpcPracticeGoalContract({ ...goalCharacter, activeCultivationMethodId: null }, contract, 12).ok, false);
assert.equal(practice.validateNpcPracticeGoalContract({ ...goalCharacter, skills: [{ ...heart, proficiency: 2 }, spirit] }, contract, 12).ok, false,
  'stale proficiency snapshot must fail closed');
assert.equal(practice.validateNpcPracticeGoalContract(goalCharacter, contract, 11).ok, false, 'task cannot execute before its planned world time');

const sourcedHeart = { ...heart, sourceFactionId: 'faction_source_1', taughtByCharacterId: 'char_teacher_1',
  sourceBookIds: ['book_source_1'], learningSources: [{ id: 'learn_source_1', kind: 'faction_technique', sourceId: 'offer_1', acquiredAtHours: 2, organizationId: 'faction_source_1' }] };
const sourcedCharacter = { ...base, skills: [sourcedHeart, spirit] };
const sourcedGoalCharacter = { ...sourcedCharacter, npcAgent: { schemaVersion: 1, goals: [{ id: 'goal_source', type: 'cultivate', description: '修炼青木主修心诀', priority: 68, status: 'active', createdAtHours: 0, targetId: sourcedHeart.id }], memories: [], lastDecisionAtHours: 6 } };
const sourcedContract = practice.createNpcPracticeGoalContract(sourcedGoalCharacter, 'goal_source', 12);
assert.equal(practice.validateNpcPracticeGoalContract(sourcedGoalCharacter, sourcedContract, 12).ok, true);
assert.equal(practice.validateNpcPracticeGoalContract({ ...sourcedGoalCharacter, skills: [{ ...sourcedHeart, sourceFactionId: 'faction_source_2' }, spirit] }, sourcedContract, 12).ok, false,
  'source provenance changes invalidate a stale P_id contract');

const inactiveMethods = { ...base, activeCultivationMethodId: undefined, activeSpiritMethodId: undefined };
const inactiveCandidate = practice.resolveNpcPracticeCandidate(inactiveMethods);
assert.equal(inactiveCandidate.activationRequired, true, 'NPC may select a known method, but cannot invent or learn one');
const inactiveGoalCharacter = { ...inactiveMethods, npcAgent: { schemaVersion: 1, goals: [{ id: 'goal_inactive', type: 'cultivate', description: '修炼青木主修心诀', priority: 68, status: 'active', createdAtHours: 0, targetId: inactiveCandidate.ability.id }], memories: [], lastDecisionAtHours: 6 } };
const inactiveContract = practice.createNpcPracticeGoalContract(inactiveGoalCharacter, 'goal_inactive', 12);
assert.equal(practice.validateNpcPracticeGoalContract(inactiveGoalCharacter, inactiveContract, 12).ok, true);
assert.equal(practice.validateNpcPracticeGoalContract({ ...inactiveGoalCharacter, activeCultivationMethodId: 'different_method' }, inactiveContract, 12).ok, false);
const spiritOnly = { ...base, skills: [spirit], activeCultivationMethodId: undefined };
assert.equal(practice.resolveNpcPracticeCandidate(spiritOnly).slot, 'spirit', 'spirit method remains independently trainable when no heart method is selected');
const spiritPracticeCharacter = {
  ...afterHeartPractice,
  activeCultivationMethodId: heart.id,
  activeSpiritMethodId: spirit.id,
  npcAgent: { schemaVersion: 1, goals: [{ id: 'goal_spirit_practice', type: 'cultivate', description: '修炼精神功法', priority: 68, status: 'active', createdAtHours: 0, targetId: spirit.id }], memories: [], lastDecisionAtHours: 6 },
};
const spiritPracticeContract = practice.createNpcPracticeGoalContract(spiritPracticeCharacter, 'goal_spirit_practice', 12, spirit.id);
assert.ok(spiritPracticeContract);
assert.equal(spiritPracticeContract.slot, 'spirit');
assert.equal(spiritPracticeContract.spiritTierAtPlanning, 1,
  'spirit-practice contracts snapshot the separate spirit rank');
assert.match(spiritPracticeContract.contractId, /:s1$/);
assert.equal(practice.validateNpcPracticeGoalContract(spiritPracticeCharacter, spiritPracticeContract, 12).ok, true);
const staleSpiritPracticeCharacter = {
  ...spiritPracticeCharacter,
  combatStats: { ...spiritPracticeCharacter.combatStats, spirit: { tier: 2, subTier: 1 } },
};
assert.equal(practice.validateNpcPracticeGoalContract(staleSpiritPracticeCharacter, spiritPracticeContract, 12).reason,
  'NPC_PRACTICE_SPIRIT_CAPABILITY_SNAPSHOT_STALE',
  'spirit practice cannot commit against a stale capability snapshot');
const legacySpiritContract = { ...spiritPracticeContract, schemaVersion: 1, ruleId: 'npc-practice-v1', spiritTierAtPlanning: undefined };
legacySpiritContract.contractId = `npc.practice.goal:${spiritPracticeCharacter.characterId}:goal_spirit_practice:12`;
assert.equal(practice.validateNpcPracticeGoalContract(spiritPracticeCharacter, legacySpiritContract, 12).ok, false,
  'legacy pending spirit practice without an independent spirit snapshot is rejected and must be replanned');

const auxiliary = { id: 'aux_method_01', name: '青木辅助篇', category: 'technique', subCategory: '辅助功法', tier: 1, qualityTier: 1, proficiency: 0, requiresCultivation: true, effectProfile: technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '辅助功法', tier: 1, qualityTier: 1, proficiency: 0 }) };
const cappedHeart = { ...base, activeCultivationMethodId: undefined, skills: [{ ...heart, proficiency: 100 }, auxiliary, spirit] };
assert.equal(practice.resolveNpcPracticeCandidate(cappedHeart).ability.id, spirit.id, 'an auxiliary technique is not treated as a substitute cultivation heart method; the independent spirit path remains available');

const decision = npc.decideNpcIntent(base, 6);
assert.equal(decision.action, 'cultivate');
assert.equal(decision.goal.type, 'cultivate');
assert.equal(decision.goal.targetId, heart.id);
assert.equal(decision.shouldExecute, true);
const fullGoalProfile = { ...base, npcAgent: { schemaVersion: 1, goals: Array.from({ length: 32 }, (_, i) => ({
  id: `goal_existing_${i}`, type: 'socialize', description: '维持人际关系', priority: 30, status: 'active', createdAtHours: 0,
})), memories: [], lastDecisionAtHours: 6 } };
const fullGoalResult = npc.ensureNpcAgentProfile(fullGoalProfile, 6);
assert.equal(fullGoalResult.goals.length, 32);
assert.ok(!fullGoalResult.goals.some(row => row.type === 'cultivate'), 'adding a cultivation goal must not evict existing active goals when the bounded goal list is full');
const withMemory = npc.addNpcMemory(decision.profile, {
  id: 'memory_learning_1', type: 'learning', description: '完成心法修炼', occurredAtHours: 6,
  relatedCharacterIds: [], importance: 20,
});
assert.equal(withMemory.memories[0].type, 'learning');

const actionHandler = fs.readFileSync('services/actionHandler.ts', 'utf8');
const abilityService = fs.readFileSync('services/abilityService.ts', 'utf8');
assert.match(abilityService, /dualCultivation: currentAbility\.dualCultivation === true/,
  'player and NPC practice profile regeneration preserves the separate dual-heart scene modifier');
assert.match(abilityService, /if \(slotIndex !== null && ability\) assertDualCultivationAccess/,
  'female-exclusive combat abilities cannot be placed in an active combat slot by a male actor');
assert.match(abilityService, /if \(slotIndex !== null && latestAbility\) assertDualCultivationAccess/,
  'combat-slot gender permissions are revalidated inside the authoritative mutation');
const executorStart = abilityService.indexOf('export async function executeNpcPracticeDuringWorldTick');
const executorEnd = abilityService.indexOf('export async function setActivePracticeMethod', executorStart);
const executorBody = abilityService.slice(executorStart, executorEnd);
assert.ok(executorStart >= 0 && executorEnd > executorStart);
assert.doesNotMatch(executorBody, /advanceWorldTime\s*\(/, 'NPC executor must not recursively advance world time');
assert.ok(executorBody.indexOf('skillReadback') < executorBody.indexOf('addNpcMemory'), 'memory write must occur only after authoritative skill readback');
assert.match(executorBody, /activeMethodPatch[\s\S]*activeMethodReadback/, 'first NPC practice atomically selects an already-known method and reads it back');
assert.match(executorBody, /cultivationEPBefore[\s\S]*cultivationEP !== cultivationEPBefore/, 'practice must not directly alter cultivation EP');
assert.match(executorBody, /spiritEPBefore[\s\S]*spiritEP !== spiritEPBefore/, 'practice must not directly alter spirit EP');
assert.match(actionHandler, /scheduleWorldTask\([\s\S]*NPC_PRACTICE_TASK_TYPE/);
assert.match(actionHandler, /executeReadyNpcPracticeTasks/);
assert.match(actionHandler, /_internal_transitionReadyWorldTask\([\s\S]*action: 'complete'/);
assert.match(actionHandler, /cultivationEPBefore:[\s\S]*spiritEPAfter:/, 'terminal task evidence records both unchanged EP channels');
assert.match(actionHandler, /lastDecisionAtHours - b\.lastDecisionAtHours/, 'oldest due NPCs receive the bounded action budget first');
assert.match(actionHandler, /tickIntervalHours < NPC_PRACTICE_RULESET_V1\.practiceHoursPerAction/, 'sub-hour ticks must not execute a one-hour practice action');
assert.match(actionHandler, /remainingTaskBudget/, 'custom execution respects the existing WorldTick task budget');
assert.match(actionHandler, /pendingPracticeTasks[\s\S]*newPracticeBudget/, 'active practice queue is bounded so scheduler overload cannot grow an unbounded backlog');
console.log('V20.72 NPC practice rules: P_id/P_exec/P_task, heart/spirit separation, mastery progression, stale-contract rejection, intent and readback-before-memory guards — PASS');
