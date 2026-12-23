import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../.test-build/domain/v213ModelExtensions.js');
const { resolveFactionStudy, validateFactionLearningOffer } = require('../.test-build/domain/factionAcademyRules.js');

const character = {
  characterId: 'npc_rank3_high_wisdom',
  name: '三阶修行者',
  age: 28,
  gender: '男性',
  lifeStatus: 'alive',
  skills: [],
  combatStats: {
    cultivationLevel: { tier: 3, subTier: 2 },
    spirit: { tier: 3, subTier: 2 },
    enlightenment: { tier: 7, subTier: 1 },
    cultivationAptitude: { tier: 3 },
    spiritAptitude: { tier: 3 },
    enlightenmentAptitude: { tier: 4 },
    strengthAptitude: { tier: 2 },
    agilityAptitude: { tier: 2 },
    constitutionAptitude: { tier: 2 },
    goldAffinityAptitude: { tier: 2 },
    woodAffinityAptitude: { tier: 1 },
    waterAffinityAptitude: { tier: 1 },
    fireAffinityAptitude: { tier: 1 },
    earthAffinityAptitude: { tier: 1 },
    windAffinityAptitude: { tier: 1 },
    thunderAffinityAptitude: { tier: 1 },
  },
};
const faction = {
  id: 'faction_technique_academy',
  name: '万法学宫',
  tier: 7,
  enrollments: [{
    characterId: character.characterId,
    joinedAtHours: 0,
    annualStudyYear: 0,
    annualStudyTierUsed: 0,
  }],
};
const offer = {
  id: 'offer_rank7_heart',
  abilityId: 'technique:rank7-heart',
  name: '七阶心法典籍',
  description: '用于测试潜力与学习门槛分离。',
  category: 'technique',
  subCategory: '主修心法',
  tier: 7,
  qualityTier: 3,
  tuition: 0,
  requiresCultivation: true,
};

const accepted = resolveFactionStudy({
  character, faction, offer, currentYear: 0, currentYearUsedTier: 0,
});
assert.equal(accepted.ok, true,
  'a rank-3 cultivator with sufficient explicit enlightenment and annual curriculum budget may study a rank-7 potential heart method');
assert.equal(accepted.studyDays, 7, 'course duration remains tied to the source offer potential tier');
assert.equal(accepted.annualStudyTierUsed, 7, 'annual academy study budget continues to account for curriculum tier');

const cultivationGate = resolveFactionStudy({
  character, faction, offer: { ...offer, minimumCultivationTier: 4 },
  currentYear: 0, currentYearUsedTier: 0,
});
assert.equal(cultivationGate.ok, false, 'an explicitly authored minimum cultivation gate remains authoritative');
assert.match(cultivationGate.reason, /修为不足/);

const enlightenmentGate = resolveFactionStudy({
  character, faction, offer: { ...offer, minimumEnlightenmentTier: 8 },
  currentYear: 0, currentYearUsedTier: 0,
});
assert.equal(enlightenmentGate.ok, false, 'an explicitly authored minimum enlightenment gate remains authoritative');
assert.match(enlightenmentGate.reason, /悟性不足/);

const exhaustedBudget = resolveFactionStudy({
  character, faction, offer, currentYear: 0, currentYearUsedTier: 8,
});
assert.equal(exhaustedBudget.ok, false, 'potential tier remains the deterministic curriculum duration and annual budget cost');
assert.match(exhaustedBudget.reason, /年度课程总等阶预算不足/);

const dualHeartOffer = {
  ...offer,
  id: 'offer_female_dual_heart',
  abilityId: 'technique:female-dual-heart',
  name: '女性专属合元心法',
  subCategory: '主修心法',
  femaleOnly: true,
  dualCultivation: true,
  femaleNpcOnly: true,
  effectMode: 'state',
  effectScope: 'cultivation',
};
assert.deepEqual(validateFactionLearningOffer(dualHeartOffer), [],
  'faction curriculum accepts a correctly declared dual-marked female main heart');
const maleDualHeartStudy = resolveFactionStudy({
  character, faction, offer: dualHeartOffer, currentYear: 0, currentYearUsedTier: 0, isNpc: true,
});
assert.equal(maleDualHeartStudy.ok, false,
  'male NPCs are blocked from female-exclusive dual-heart faction courses');
assert.match(maleDualHeartStudy.reason, /女性专属/);
const femaleNpcDualHeartStudy = resolveFactionStudy({
  character: { ...character, gender: '女性' },
  faction, offer: dualHeartOffer, currentYear: 0, currentYearUsedTier: 0, isNpc: true,
});
assert.equal(femaleNpcDualHeartStudy.ok, true,
  'female NPCs can study a potential-rank-seven dual heart at their current lower cultivation rank');
const femaleProtagonistDualHeartStudy = resolveFactionStudy({
  character: { ...character, gender: '女性' },
  faction, offer: dualHeartOffer, currentYear: 0, currentYearUsedTier: 0, isNpc: false,
});
assert.equal(femaleProtagonistDualHeartStudy.ok, false,
  'female-only dual-heart policy is stricter than the broad female-exclusive policy and allows NPCs only');

const unsupportedPerceptionOffer = validateFactionLearningOffer({
  ...offer,
  id: 'offer_perception_stub',
  abilityId: 'spirit_technique:perception-stub',
  category: 'spirit_technique',
  subCategory: '探查与屏蔽探查',
});
assert.ok(unsupportedPerceptionOffer.some(error => error.includes('尚无完整的确定性运行效果')),
  'faction curriculum cannot publish a perception/utility technique without a live runtime consumer');

console.log('V388 faction technique potential/eligibility separation — PASS');
