import assert from 'node:assert/strict';
import * as identity from '../.test-build/domain/characterIdentityRules.js';
import * as policy from '../.test-build/domain/characterPolicyRules.js';
import * as lifecycle from '../.test-build/domain/lifeCycleRules.js';
import * as policyRules from '../.test-build/domain/characterPolicyRules.js';
import { scrubCharacterPurgeReferences } from '../.test-build/domain/characterPurgeRules.js';
import { ecsManager } from '../.test-build/services/ecsManager.js';

const living = [
  { characterId: 'char_alice0001', name: 'Alice', description: '一名剑修', gender: '女性', lifeStatus: 'alive', relationships: [{ with: 'Bob', type: '师生' }], affinities: [] },
  { characterId: 'char_bob000001', name: 'Bob', description: '讲师', gender: '男性', lifeStatus: 'alive', relationships: [], affinities: [{ targetName: 'Alice', affinityValue: 5 }] },
  { characterId: 'char_dead00001', name: '陈旧名', description: '', gender: '男性', lifeStatus: 'deceased', relationships: [], affinities: [] },
];

assert.equal(identity.normalizeCharacterDisplayName('  ＡＬＩＣＥ　'), 'alice');
assert.throws(() => identity.assertUniqueCharacterDisplayName(living, 'Ａlice'), /已被使用/,
  'Unicode compatibility forms and case variants cannot create duplicate full names');
assert.throws(() => identity.assertUniqueCharacterDisplayName(living, '陈旧名'), /已被使用/,
  'normal death keeps the original display name reserved');
assert.equal(identity.assertUniqueCharacterDisplayName(living.filter(row => row.name !== '陈旧名'), '陈旧名'), '陈旧名',
  'a fully purged identity is absent from the live identity index and its name can be reused');
assert.deepEqual(identity.findLegacyDuplicateCharacterNames([
  { characterId: 'char_A0000001', name: 'Alice' }, { characterId: 'char_B0000001', name: ' ＡＬＩＣＥ ' },
]).map(row => row.characterIds.length), [2]);
assert.equal(identity.matchesCharacterRegistrySearch(living[0], 'Bob'), true,
  'registry name search also matches names appearing in relationship records');
assert.equal(identity.matchesCharacterRegistrySearch(living[0], '剑修'), true);
assert.equal(identity.isLivingCharacter(living[2]), false);

const survivor = {
  characterId: 'char_survivor001', name: '幸存者', currentActivity: '等待Alice返回',
  npcAgent: {
    schemaVersion: 1, lastDecisionAtHours: 10,
    goals: [
      { id: 'goal_keep', description: '修炼功法', targetId: 'another_character' },
      { id: 'goal_remove_id', description: '寻找线索', targetId: 'char_erased001' },
      { id: 'goal_remove_name', description: '等待Alice回来', targetId: undefined },
    ],
    memories: [
      { id: 'memory_keep', description: '学会炼丹', relatedCharacterIds: [] },
      { id: 'memory_remove', description: '与Alice共同探险', relatedCharacterIds: ['char_erased001'] },
    ],
    currentIntent: { goalId: 'goal_remove_id', action: '前往Alice所在地点', decidedAtHours: 9 },
  },
  serviceHistory: [
    { id: 'receipt_keep', providerCharacterId: 'char_survivor001', clientCharacterId: 'other', description: '普通服务' },
    { id: 'receipt_remove', providerCharacterId: 'char_erased001', clientCharacterId: 'char_survivor001', description: '普通服务' },
  ],
  assets: { currency: 50, ledger: [
    { id: 'ledger_keep', counterpartyCharacterId: 'other', description: '材料收入' },
    { id: 'ledger_remove', counterpartyCharacterId: 'char_erased001', description: '服务费用' },
  ] },
  designatedHeirCharacterId: 'char_erased001',
  inheritanceEstate: { eventId: 'estate', ownerCharacterId: 'char_survivor001', beneficiaryCharacterId: 'char_erased001', status: 'pending' },
  combatEffects: [{ id: 'effect_remove', type: 'bleeding', sourceCharacterId: 'char_erased001' }],
  combatSession: { id: 'combat', opponentCharacterId: 'char_erased001', status: 'active' },
};
const scrubResult = scrubCharacterPurgeReferences(survivor, { characterId: 'char_erased001', displayName: 'Alice' });
assert.equal(scrubResult.changed, true);
assert.deepEqual(scrubResult.patch.npcAgent.goals.map(row => row.id), ['goal_keep']);
assert.deepEqual(scrubResult.patch.npcAgent.memories.map(row => row.id), ['memory_keep']);
assert.equal(scrubResult.patch.npcAgent.currentIntent, undefined);
assert.deepEqual(scrubResult.patch.serviceHistory.map(row => row.id), ['receipt_keep']);
assert.deepEqual(scrubResult.patch.assets.ledger.map(row => row.id), ['ledger_keep']);
assert.equal(scrubResult.patch.designatedHeirCharacterId, null);
assert.equal(scrubResult.patch.inheritanceEstate.beneficiaryCharacterId, null);
assert.deepEqual(scrubResult.patch.combatEffects, []);
assert.equal(scrubResult.patch.combatSession, undefined);
assert.equal(scrubResult.patch.currentActivity, '');
assert.equal(scrubResult.removedGoalIds.length, 2);

const exclusiveFemale = { characterId: 'char_female01', name: '女性甲', gender: '女性', protagonistExclusive: true };
const otherMale = { characterId: 'char_male0001', name: '男性乙', gender: '男性' };
const protagonistMale = { characterId: 'char_protagonist1', name: '主角', gender: '男性' };
const otherFemale = { characterId: 'char_female02', name: '女性丙', gender: '女性' };
assert.equal(policy.isRelationshipBlockedByProtagonistExclusive(exclusiveFemale, otherMale, protagonistMale.characterId), true);
assert.equal(policy.isRelationshipBlockedByProtagonistExclusive(otherMale, exclusiveFemale, protagonistMale.characterId), true,
  'the policy applies in either direction');
assert.equal(policy.isRelationshipBlockedByProtagonistExclusive(exclusiveFemale, protagonistMale, protagonistMale.characterId), false,
  'the protagonist remains the sole permitted male relationship target');
assert.equal(policy.isRelationshipBlockedByProtagonistExclusive(exclusiveFemale, otherFemale, protagonistMale.characterId), false,
  'female-to-female social relationships are not blocked by this male-exclusivity rule');
assert.equal(policy.isRelationshipBlockedByProtagonistExclusive({ ...exclusiveFemale, protagonistExclusive: false }, otherMale, protagonistMale.characterId), false);
assert.equal(policy.canUseEroticInteractionTarget(otherFemale), true);
assert.equal(policy.canUseEroticInteractionTarget(otherMale), false);
const proposedChanges = [
  { source: exclusiveFemale.name, target: otherMale.name, change: 10 },
  { source: exclusiveFemale.name, target: protagonistMale.name, change: 10 },
  { source: exclusiveFemale.name, target: otherFemale.name, change: 5 },
];
assert.deepEqual(policyRules.filterAllowedAffinityChanges(proposedChanges,
  [exclusiveFemale, otherMale, protagonistMale, otherFemale], protagonistMale.characterId),
  [proposedChanges[1], proposedChanges[2]], 'AI-proposed affinity changes cannot bypass exclusive policy');
assert.throws(() => policyRules.assertCharacterPolicyMutationAllowed(
  { name: '受保护角色', preventDeath: false, protagonistExclusive: false }, { preventDeath: true }, 'ai:story-update'), /只能通过人物政策管理操作/);
assert.throws(() => policyRules.assertCharacterPolicyMutationAllowed(
  { name: '女性甲', preventDeath: false, protagonistExclusive: false }, { protagonistExclusive: true }, 'ai:story-update'), /只能通过人物政策管理操作/);
assert.doesNotThrow(() => policyRules.assertCharacterPolicyMutationAllowed(
  { name: '受保护角色', preventDeath: false, protagonistExclusive: false }, { preventDeath: true }, 'character-policy:prevent-death:store'));
assert.doesNotThrow(() => policyRules.assertCharacterPolicyMutationAllowed(
  { name: '女性甲', preventDeath: false, protagonistExclusive: false }, { protagonistExclusive: true }, 'character-policy:exclusive-memory'));
assert.throws(() => policyRules.assertCharacterDeathTransitionAllowed(
  { name: '受保护角色', lifeStatus: 'alive', preventDeath: true }, { lifeStatus: 'deceased' },
), /禁止死亡/);
assert.doesNotThrow(() => policyRules.assertCharacterDeathTransitionAllowed(
  { name: '普通角色', lifeStatus: 'alive', preventDeath: false }, { lifeStatus: 'deceased' },
));
assert.throws(() => policyRules.assertCharacterRelationshipProjectionAllowed(
  { ...exclusiveFemale, relationships: [], affinities: [] },
  [otherMale], protagonistMale.characterId,
  { relationships: [{ with: otherMale.name, type: '朋友' }], affinities: [] },
), /主角专属/);

// ECS name index enforces NFKC/case/whitespace uniqueness and releases the key on full purge.
ecsManager.clear();
const makeEntity = (id, name) => ({ id, components: { character: {
  characterId: id, name, gender: '男性', relationships: [], affinities: [],
} } });
ecsManager.addEntity(makeEntity('char_ecs001', 'Alice'));
assert.equal(ecsManager.getStableIdByName('  ＡＬＩＣＥ  '), 'char_ecs001');
assert.throws(() => ecsManager.addEntity(makeEntity('char_ecs002', ' alice ')), /已被其他角色使用/);
ecsManager.removeEntity('char_ecs001');
ecsManager.addEntity(makeEntity('char_ecs002', ' alice '));
assert.equal(ecsManager.getStableIdByName('ALICE'), 'char_ecs002');
ecsManager.clear();
ecsManager.addEntity(makeEntity('char_survive001', '存档回滚基线'));
assert.throws(() => ecsManager.fromJSON({
  one: { id: 'one', components: { character: { characterId: 'char_json0001', name: 'Alice' } } },
  two: { id: 'two', components: { character: { characterId: 'char_json0002', name: ' ＡＬＩＣＥ ' } } },
}), /规范化后同名/);
assert.deepEqual(ecsManager.getAllEntitiesWithComponent('character').map(row => row.id), ['char_survive001'],
  'failed legacy hydration leaves the prior ECS state unchanged');
ecsManager.clear();

const protectedTransition = lifecycle.resolveLifeCycle({
  ageInDays: 36_499, lifespanDays: 36_500, elapsedHours: 48,
  worldTimeAfterAdvanceHours: 900_000, currentStatus: 'alive', preventDeath: true,
});
assert.equal(protectedTransition.status, 'alive');
assert.equal(protectedTransition.newlyDeceased, false);
assert.equal(protectedTransition.protectedBoundaryCrossed, true);
assert.equal(protectedTransition.ageInDays, 36_501);
const normalTransition = lifecycle.resolveLifeCycle({
  ageInDays: 36_499, lifespanDays: 36_500, elapsedHours: 48,
  worldTimeAfterAdvanceHours: 900_000, currentStatus: 'alive', preventDeath: false,
});
assert.equal(normalTransition.status, 'deceased', 'unprotected characters retain normal lifespan death');
assert.equal(normalTransition.newlyDeceased, true);
const alreadyDead = lifecycle.resolveLifeCycle({
  ageInDays: 36_500, lifespanDays: 36_500, elapsedHours: 24,
  worldTimeAfterAdvanceHours: 900_024, currentStatus: 'deceased', preventDeath: true,
});
assert.equal(alreadyDead.status, 'deceased', 'no-death cannot revive a normally deceased character');

console.log('V20.32 character identity, ECS name index, registry search, exclusive relationship and protected lifespan rules passed');
