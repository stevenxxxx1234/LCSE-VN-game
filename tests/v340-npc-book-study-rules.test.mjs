import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/npcBookStudyRules.js');
const npcAgent = require('../.test-build/domain/npcAgentRules.js');
const { ItemCategory, ItemType } = require('../.test-build/types.js');

const base = {
  characterId: 'char_npc_bookstudy_0001', name: '藏书 NPC', gender: '男性', age: 30,
  ageInDays: 10000, lifespanDays: 30000, description: '勤学好问', personalityTraitsText: '勤奋修炼',
  preferences: { text: '研习技艺', isLocked: false }, professions: [], assets: {}, skills: [], stats: [],
  attributes: [], affinities: [], relationships: [], equipment: {}, isFollowed: false, lifeStatus: 'alive',
  combatStats: {
    cultivationLevel: { tier: 3, subTier: 1 }, spirit: { tier: 3, subTier: 1 }, enlightenment: { tier: 3, subTier: 1 },
    cultivationAptitude: { tier: 3 }, spiritAptitude: { tier: 3 }, enlightenmentAptitude: { tier: 4 },
    strengthAptitude: { tier: 2 }, agilityAptitude: { tier: 2 }, constitutionAptitude: { tier: 2 },
    goldAffinityAptitude: { tier: 2 }, woodAffinityAptitude: { tier: 1 }, waterAffinityAptitude: { tier: 1 },
    fireAffinityAptitude: { tier: 1 }, earthAffinityAptitude: { tier: 1 }, windAffinityAptitude: { tier: 1 }, thunderAffinityAptitude: { tier: 1 },
    cultivationEP: 1000, spiritEP: 800, enlightenmentEP: 500,
  },
};
const book = {
  id: 'npc_book_heart_001', name: '青木心诀功法书', description: '一本修炼书籍', category: ItemCategory.BOOK,
  type: ItemType.TECHNIQUE_BOOK, grade: { name: '七阶精品', tier: 7, rarityTier: 2 }, stats: {}, value: 100,
  effects: { abilityDefinition: { id: 'technique:book-heart-001', name: '青木主修心诀', description: '主修心法', category: 'technique', subCategory: '主修心法' } },
};
const candidate = rules.resolveNpcBookStudyCandidate(base, [book], 120);
assert.ok(candidate);
assert.equal(candidate.book.id, book.id);
assert.equal(candidate.ability.id, 'technique:book-heart-001');
assert.equal(candidate.durationHours, 168, 'uses existing one-day-per-potential-tier reading rule');
assert.equal(candidate.bookTier, 7);
assert.equal(candidate.ability.tier, 1, 'a rank-7 potential manual starts at runtime rank one');
assert.equal(candidate.ability.potentialTier, 7);
assert.equal(candidate.qualityTier, 2);
assert.equal(rules.resolveNpcBookStudyCandidate(base, [], 120), null, 'NPC cannot invent or borrow an unowned book');
assert.equal(rules.resolveNpcBookStudyCandidate(base, [{ ...book, id: undefined }], 120), null, 'malformed inventory entries are ignored without crashing candidate ordering');
assert.ok(rules.resolveNpcBookStudyCandidate({
  ...base, combatStats: { ...base.combatStats, cultivationLevel: { tier: 1, subTier: 1 } },
}, [book], 120), 'book potential alone does not gate learning when the character has the minimum cultivation rank');
assert.equal(rules.resolveNpcBookStudyCandidate(base, [{
  ...book, effects: { abilityDefinition: { ...book.effects.abilityDefinition, minimumCultivationTier: 4 } },
}], 120), null, 'an explicit minimum cultivation requirement remains authoritative');
assert.equal(rules.resolveNpcBookStudyCandidate(base, [{
  ...book, effects: { abilityDefinition: { ...book.effects.abilityDefinition, minimumEnlightenmentTier: 4 } },
}], 120), null, 'an explicit minimum enlightenment requirement remains authoritative');
assert.equal(rules.resolveNpcBookStudyCandidate({ ...base, ageInDays: base.lifespanDays - 1 }, [book], 120), null,
  'existing timed-action lifespan boundary is preserved');
assert.equal(rules.resolveNpcBookStudyCandidate({ ...base, skills: [{ ...candidate.ability, sourceBookIds: [book.id] }] }, [book], 120), null,
  'same source book cannot be learned twice');
assert.equal(rules.resolveNpcBookStudyCandidate({ ...base, skills: [{ ...candidate.ability, sourceBookIds: [], learningSources: [{ id: 'source-book', kind: 'book', sourceId: book.id }] }] }, [book], 120), null,
  'existing book provenance cannot be appended a second time through a legacy sourceBookIds gap');
assert.equal(rules.resolveNpcBookStudyCandidate({ ...base, skills: [{ ...candidate.ability, tier: 4, qualityTier: 4, sourceBookIds: [] }] }, [book], 120), null,
  'a book that does not improve existing mastery is not scheduled');

const profile = { schemaVersion: 1, goals: [], memories: [], lastDecisionAtHours: 0 };
const withGoal = rules.reconcileNpcBookStudyGoal(profile, candidate, 120);
assert.equal(withGoal.goals.length, 1);
assert.equal(withGoal.goals[0].type, 'improve_ability');
assert.equal(withGoal.goals[0].targetId, book.id);
const integratedProfile = npcAgent.ensureNpcAgentProfile(base, 120, [book]);
assert.ok(integratedProfile.goals.some(goal => goal.id === candidate.goalId && goal.targetId === book.id && goal.status === 'active'),
  'NPC agent profile binds an improve_ability goal to the exact owned book instance');
const decisionProfile = { schemaVersion: 1, goals: [{ id: 'goal:income', type: 'earn_income', description: '寻找收入', priority: 70, status: 'active', createdAtHours: 0 }], memories: [], lastDecisionAtHours: 0 };
const existingHeartMethod = { ...candidate.ability, id: 'technique:existing-heart', name: '已有主修心法', sourceBookIds: [], learningSources: [], proficiency: 100 };
const bookDecision = npcAgent.decideNpcIntent({ ...base, skills: [existingHeartMethod], activeCultivationMethodId: 'not-owned', activeSpiritMethodId: 'not-owned', npcAgent: decisionProfile }, 120, [book]);
assert.equal(bookDecision.action, 'study', 'an owned eligible book is an actionable goal; it outranks job-search fallback but remains below high-priority insight');
assert.equal(bookDecision.goal.id, candidate.goalId);
const actor = { ...base, npcAgent: withGoal };
const contract = rules.createNpcBookStudyGoalContract(actor, candidate.goalId, book, 120);
assert.ok(contract);
assert.equal(contract.dueAtWorldHours, 288);
assert.equal(rules.validateNpcBookStudyGoalContract(actor, contract, [book], 287).state, 'UNKNOWN');
assert.equal(rules.validateNpcBookStudyGoalContract(actor, contract, [book], 288).ok, true);
assert.equal(rules.validateNpcBookStudyGoalContract(actor, contract, [], 288).state, 'FALSE');
assert.equal(rules.validateNpcBookStudyGoalContract(actor, contract, [book, book], 288).state, 'CONFLICT');
const changedBook = { ...book, effects: { abilityDefinition: { ...book.effects.abilityDefinition, name: '篡改后的心诀' } } };
assert.equal(rules.validateNpcBookStudyGoalContract(actor, contract, [changedBook], 288).state, 'CONFLICT');
assert.equal(rules.validateNpcBookStudyGoalContract({ ...actor, lifeStatus: 'deceased' }, contract, [book], 288).ok, false);
const emptyGoal = { ...contract, goalId: '' };
assert.equal(rules.validateNpcBookStudyGoalContract(actor, emptyGoal, [book], 288).state, 'FALSE');
const tampered = { ...contract, bookId: 'other_book' };
assert.equal(rules.validateNpcBookStudyGoalContract(actor, tampered, [book], 288).state, 'CONFLICT');
const spiritBook = {
  ...book,
  id: 'npc_book_spirit_001',
  name: '七阶精神修炼篇',
  type: ItemType.SPIRIT_BOOK,
  effects: { abilityDefinition: { id: 'spirit_technique:book-spirit-001', name: '静识修习篇', description: '精神修炼', category: 'spirit_technique', subCategory: '精神修炼' } },
};
const spiritCandidate = rules.resolveNpcBookStudyCandidate(base, [spiritBook], 120);
assert.ok(spiritCandidate, 'spirit manual is an eligible potential-tier book');
const spiritGoalProfile = rules.reconcileNpcBookStudyGoal(profile, spiritCandidate, 120);
const spiritActor = { ...base, npcAgent: spiritGoalProfile };
const spiritContract = rules.createNpcBookStudyGoalContract(spiritActor, spiritCandidate.goalId, spiritBook, 120);
assert.ok(spiritContract);
assert.equal(spiritContract.spiritTierAtPlanning, 3,
  'spirit-book study contracts capture the distinct spirit rank');
assert.equal(rules.validateNpcBookStudyGoalContract(spiritActor, spiritContract, [spiritBook], spiritContract.dueAtWorldHours).ok, true);
const changedSpirit = {
  ...spiritActor,
  combatStats: { ...spiritActor.combatStats, spirit: { tier: 2, subTier: 1 } },
};
assert.equal(rules.validateNpcBookStudyGoalContract(changedSpirit, spiritContract, [spiritBook], spiritContract.dueAtWorldHours).reason,
  'NPC_BOOK_STUDY_ACTOR_QUALIFICATION_SNAPSHOT_STALE',
  'pending spirit-book study must be replanned after the character spirit rank changes');
const ordinaryBookContract = rules.createNpcBookStudyGoalContract(actor, candidate.goalId, book, 120);
assert.equal(ordinaryBookContract.spiritTierAtPlanning, undefined,
  'ordinary manuals do not bind unrelated spirit-rank changes');

const taskA = rules.createNpcBookStudyTaskIdentity(base.characterId, candidate.goalId, 'tick-120');
const taskB = rules.createNpcBookStudyTaskIdentity(base.characterId, candidate.goalId, 'tick-120');
assert.deepEqual(taskA, taskB, 'task identity is stable for replay');
const abandoned = rules.reconcileNpcBookStudyGoal(withGoal, null, 180);
assert.equal(abandoned.goals[0].status, 'abandoned', 'lost/consumed ownership invalidates the active book goal');
console.log('V20.71 NPC owned-book study rules: ownership, eligibility, existing mastery, elapsed reading time, contract identity, stale-book and duplicate guards — PASS');
