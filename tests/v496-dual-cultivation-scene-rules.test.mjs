import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/dualCultivationSceneRules.js');
const techniques = require('../.test-build/domain/techniqueRules.js');
const contract = require('../.test-build/domain/gameActionContract.js');

assert.equal(rules.resolveDualCultivationCharmBonusBps(69, true), 0);
assert.equal(rules.resolveDualCultivationCharmBonusBps(70, true), 2_000);
assert.equal(rules.resolveDualCultivationCharmBonusBps(80, true), 3_000);
assert.equal(rules.resolveDualCultivationCharmBonusBps(90, true), 4_000);
assert.equal(rules.resolveDualCultivationCharmBonusBps(100, true), 5_000);
assert.equal(rules.resolveDualCultivationCharmBonusBps(109, true), 5_000);
assert.equal(rules.resolveDualCultivationCharmBonusBps(110, true), 7_000);
assert.equal(rules.resolveDualCultivationCharmBonusBps(100, false), 5_000);
assert.equal(rules.resolveDualCultivationCharmBonusBps(110, false), 5_000,
  'the existing male charm cap prevents a female-only 110+ band');

const maleHeart = {
  id: 'dual-test-male-heart', name: '主角主修心法', category: 'technique', subCategory: '主修心法',
  tier: 2, qualityTier: 3, proficiency: 50,
  effectProfile: techniques.createTechniqueEffectProfile({
    category: 'technique', subCategory: '主修心法', tier: 2, qualityTier: 3, proficiency: 50,
  }),
};
const femaleHeart = {
  id: 'dual-test-female-heart', name: '女性双修主心法', category: 'technique', subCategory: '主修心法',
  tier: 2, qualityTier: 3, proficiency: 50, femaleOnly: true, femaleNpcOnly: true, dualCultivation: true,
  effectProfile: techniques.createTechniqueEffectProfile({
    category: 'technique', subCategory: '主修心法', tier: 2, qualityTier: 3, proficiency: 50, dualCultivation: true,
  }),
};
const femaleAux = {
  id: 'dual-test-female-aux', name: '女性双修辅助功法', category: 'technique', subCategory: '辅助功法',
  tier: 2, qualityTier: 3, proficiency: 50, femaleOnly: true, femaleNpcOnly: true, dualCultivation: true,
  effectProfile: techniques.createTechniqueEffectProfile({
    category: 'technique', subCategory: '辅助功法', tier: 2, qualityTier: 3, proficiency: 50,
    techniqueEffectKind: 'dualCultivation',
  }),
};
const makeCharacter = (id, name, gender, skills, cultivationEP, activeCultivationMethodId) => ({
  characterId: id, name, gender, age: 20, ageInDays: 20 * 365, lifespanDays: 100 * 365,
  description: '', height: '170', bodyType: '标准', location: { city: '测试城' },
  personalityTraitsText: '', motivation: '', charm: 50, stats: [], attributes: [],
  assets: { currency: 0 }, skills, professions: [],
  combatStats: {
    cultivationLevel: { tier: 1, subTier: 1 }, spirit: { tier: 1, subTier: 1 },
    enlightenment: { tier: 1, subTier: 1 }, cultivationEP, spiritEP: 0,
    cultivationAptitude: { tier: 3 }, spiritAptitude: { tier: 1 },
  },
  affinities: [], preferences: { text: '', isLocked: false }, relationships: [],
  equipment: {}, isFollowed: true, activeCultivationMethodId,
});
const male = makeCharacter('char_dual_male_0001', '主角', '男性', [maleHeart], 2, maleHeart.id);
const female = makeCharacter('char_dual_female_0001', '女NPC', '女性', [femaleHeart, femaleAux], 10, femaleHeart.id);
const sceneInput = {
  durationHours: 24,
  participants: [{ characterId: female.characterId, abilityIds: [femaleAux.id] }],
};
const plan = rules.resolveDualCultivationScenePlan({
  protagonist: male,
  participants: sceneInput.participants,
  characters: [male, female],
  durationHours: 24,
  charmByCharacterId: { [male.characterId]: 85, [female.characterId]: 110 },
});
assert.equal(plan.rulesetId, 'dual-cultivation-scene-v1');
assert.doesNotThrow(() => rules.resolveDualCultivationScenePlan({ protagonist: male, participants: sceneInput.participants, characters: [male, female], durationHours: 24, charmByCharacterId: { [male.characterId]: 85, [female.characterId]: 110 } }));
assert.equal(plan.femaleAverageCharm, 110);
assert.equal(plan.protagonist.charmBonusBps, 7_000);
assert.equal(plan.participants[0].charmBonusBps, 3_000);
assert.ok(plan.participants[0].selectedAbilityIds.includes(femaleHeart.id),
  'an active female dual main heart joins its own scene contribution');
assert.ok(plan.participants[0].selectedAbilityIds.includes(femaleAux.id));
assert.ok(plan.protagonist.dualCultivationGrowthBonusBps > 0);
assert.ok(plan.participants[0].dualCultivationGrowthBonusBps > 0);
assert.equal(plan.protagonist.baseCultivationEpPerHour, 0.01);
assert.equal(plan.participants[0].baseCultivationEpPerHour, 0.04,
  'Tier 2 uses its 16 EP interval relative to Tier 1 interval 4');
assert.deepEqual({ ...rules.DUAL_CULTIVATION_SCENE_RULESET_V1.cultivationEpPerHourByTier }, {
  1: 0.01, 2: 0.04, 3: 0.2, 4: 1, 5: 5, 6: 25,
  7: 125, 8: 625, 9: 3_125, 10: 15_625, 11: 78_125, 12: 390_625,
}, 'V1 cultivation rates remain pinned across all twelve stages');
assert.ok(plan.protagonist.baselinePassiveCultivationEpPerHour > 0);
assert.ok(plan.participants[0].baselinePassiveCultivationEpPerHour > 0);
for (const contribution of [plan.protagonist, ...plan.participants]) {
  const targetTotal = rules.calculateDualCultivationSceneEpGain(contribution, plan.durationHours);
  const ordinaryPassiveAlreadyBooked = contribution.baselinePassiveCultivationEpPerHour * plan.durationHours;
  const sceneOnlyRemainder = rules.calculateDualCultivationSceneAdditionalEpGain(contribution, plan.durationHours);
  assert.ok(sceneOnlyRemainder >= 0);
  assert.ok(Math.abs(sceneOnlyRemainder + ordinaryPassiveAlreadyBooked
    - Math.max(targetTotal, ordinaryPassiveAlreadyBooked)) < 1e-8,
    'world Tick passive EP is counted once; scene target is not added twice');
}
const tierThree = makeCharacter('char_dual_tier3_0001', '三阶角色', '男性', [maleHeart], 21, maleHeart.id);
const tierTwelve = makeCharacter('char_dual_tier12_0001', '十二阶角色', '男性', [maleHeart], 39_062_501, maleHeart.id);
const rateFor = character => rules.resolveDualCultivationScenePlan({
  protagonist: character, participants: sceneInput.participants, characters: [character, female],
  durationHours: 1,
  charmByCharacterId: { [character.characterId]: 85, [female.characterId]: 110 },
}).protagonist.baseCultivationEpPerHour;
assert.equal(rateFor(tierThree), 0.2);
assert.equal(rateFor(tierTwelve), 390_625);
assert.throws(() => rules.calculateDualCultivationSceneAdditionalEpGain({
  ...plan.protagonist, baselinePassiveCultivationEpPerHour: -1,
}, 24), /DUAL_CULTIVATION_PASSIVE_OFFSET_INPUT_INVALID/);

assert.ok(plan.protagonist.mainHeartGrowthBonusBps > 0,
  'protagonist ordinary main-heart bonus remains an independent factor');
assert.ok(rules.calculateDualCultivationSceneEpGain(plan.protagonist, 24) > 0);
assert.equal(rules.addDualCultivationSceneEp(2, 1.5), 3.5);
assert.throws(() => rules.addDualCultivationSceneEp(-1, 2), /DUAL_CULTIVATION_EP_INPUT_INVALID/);
assert.throws(() => rules.calculateDualCultivationSceneEpGain(plan.protagonist, 24.5),
  /DUAL_CULTIVATION_GROWTH_INPUT_INVALID/);
assert.throws(() => rules.resolveDualCultivationScenePlan({
  protagonist: female, participants: sceneInput.participants, characters: [male, female],
  durationHours: 24, charmByCharacterId: { [male.characterId]: 85, [female.characterId]: 110 },
}), /DUAL_CULTIVATION_PROTAGONIST_MUST_BE_LIVING_MALE/);
assert.throws(() => rules.resolveDualCultivationScenePlan({
  protagonist: male, participants: [{ characterId: male.characterId, abilityIds: [maleHeart.id] }],
  characters: [male], durationHours: 24, charmByCharacterId: { [male.characterId]: 85 },
}), /DUAL_CULTIVATION_TARGET_MUST_BE_FEMALE_NPC/);
assert.throws(() => rules.resolveDualCultivationScenePlan({
  protagonist: male, participants: sceneInput.participants, characters: [male, female],
  durationHours: 24.5, charmByCharacterId: { [male.characterId]: 85, [female.characterId]: 110 },
}), /DUAL_CULTIVATION_DURATION_INVALID/);

const goodInput = {
  mode: 'erotic', source: 'erotic-panel-action', prompt: '与女NPC双修',
  generateText: true, hoursToAdvance: 24, targetNames: ['女NPC'],
  dualCultivationScene: sceneInput,
};
const request = contract.createGameActionRequest(goodInput, {
  storyInteractionTargets: [], interactionTargets: ['女NPC'],
}, 100, 'v496-request', [female.characterId]);
assert.equal(contract.validateGameActionRequest(request).ok, true);
assert.equal(contract.validateGameActionRequest({
  ...request, dualCultivationScene: { ...sceneInput, durationHours: 12 },
}).ok, false, 'scene duration and world-clock duration must match');
assert.equal(contract.validateGameActionRequest({
  ...request, targetCharacterIds: [male.characterId],
}).ok, false, 'scene participant IDs and frozen target IDs must match');
assert.equal(contract.validateGameActionRequest({
  ...request, mode: 'story', source: 'story-panel-action',
}).ok, false, 'scene payload cannot cross into story mode');
assert.equal(contract.validateGameActionRequest({
  ...request, source: 'erotic-quick-choice',
}).ok, false, 'scene payload is restricted to the dedicated existing shortcut');
const ordinary = contract.createGameActionRequest({
  mode: 'erotic', source: 'erotic-quick-choice', prompt: '邀请她约会',
  generateText: true, hoursToAdvance: 1,
}, { storyInteractionTargets: [], interactionTargets: ['女NPC'] }, 101, 'v496-ordinary', [female.characterId]);
assert.equal(contract.validateGameActionRequest(ordinary).ok, true,
  'ordinary erotic interactions retain the existing contract without scene data');

const packageSource = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
assert.ok(packageSource.scripts['test:v496-dual-cultivation-scene-rules']);
const workflowSource = fs.readFileSync(path.resolve('.github/workflows/verify-pre-01-02-technique.yml'), 'utf8');
assert.match(workflowSource, /Run V496 PRE-04 dual-cultivation scene rules/u);
console.log('V496 PRE-04 dual-cultivation scene rules and request contract tests passed.');
