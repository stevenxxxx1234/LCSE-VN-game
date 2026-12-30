import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const technique = require('../.test-build/domain/techniqueRules.js');
const numeric = require('../.test-build/domain/numericCalculationRules.js');
const academy = require('../.test-build/domain/factionAcademyRules.js');
const library = require('../.test-build/domain/factionLibraryRules.js');
const combat = require('../.test-build/domain/combatAbilityRules.js');
const combatExecutor = require('../.test-build/domain/combatAbilityExecutor.js');
const abilityRules = require('../.test-build/domain/abilityRules.js');
const abilityCatalog = require('../.test-build/domain/abilityCatalog.js');
const { ItemType, DamageType } = require('../.test-build/types.js');
const basicCombat = require('../.test-build/services/combatCalculator.js');
const snapshots = require('../.test-build/domain/factionSnapshotRules.js');

const v2Context = { cultivationTier: 3, spiritTier: 2, enlightenmentTier: 1 };
const v2Heart = {
  id: 'v2-heart', name: '高潜力心法', category: 'technique', subCategory: '主修心法',
  tier: 1, potentialTier: 7, progressionModelVersion: 2, masteryRealm: 1,
  proficiency: 20, qualityTier: 3,
  effectProfile: technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '主修心法', tier: 1, qualityTier: 3, proficiency: 20 }),
};
const v2RuntimeProfile = technique.resolveTechniqueEffectProfileAtRuntime(v2Heart, v2Context);
const v2RankOneProfile = technique.createTechniqueEffectProfile({
  category: 'technique', subCategory: '主修心法', tier: 1, qualityTier: 3, proficiency: 20,
});
assert.deepEqual(v2RuntimeProfile, v2RankOneProfile,
  'a Tier-7 potential manual at runtime rank one must not gain Tier-7 effects');
const v2HeartCharacter = {
  combatStats: {
    cultivationLevel: { tier: 3 }, spirit: { tier: 2 }, enlightenment: { tier: 1 },
  },
  skills: [v2Heart], activeCultivationMethodId: 'v2-heart',
};
assert.equal(
  technique.resolveTechniqueRuntimeBonuses(v2HeartCharacter).cultivationGrowthBonusBps,
  v2RankOneProfile.cultivationGrowthBonusBps,
  'selected V2 passive methods project their bonuses from runtime rank, not book potential',
);
const v2Spirit = {
  ...v2Heart, id: 'v2-spirit', category: 'spirit_technique', subCategory: '精神修炼',
  tier: 4, potentialTier: 7,
  effectProfile: technique.createTechniqueEffectProfile({ category: 'spirit_technique', subCategory: '精神修炼', tier: 4, qualityTier: 3 }),
};
const v2SpiritProfile = technique.resolveTechniqueEffectProfileAtRuntime(v2Spirit, {
  cultivationTier: 6, spiritTier: 2, enlightenmentTier: 3,
});
const spiritAtTwo = technique.createTechniqueEffectProfile({
  category: 'spirit_technique', subCategory: '精神修炼', tier: 2, qualityTier: 3, proficiency: 20,
});
assert.deepEqual(v2SpiritProfile, spiritAtTwo,
  'spirit techniques are capped by the lower of cultivation tier and spirit tier');
const malformedV2 = technique.resolveTechniqueEffectProfileAtRuntime(
  { ...v2Heart, tier: 0 }, v2Context,
);
assert.deepEqual(malformedV2, {}, 'invalid V2 records fail closed instead of falling back to saved potential effects');

const legacyHighHeartProfile = technique.createTechniqueEffectProfile({
  category: 'technique', subCategory: '主修心法', tier: 7, qualityTier: 3, proficiency: 20,
});
const legacyHighHeart = {
  id: 'legacy-high-heart', category: 'technique', subCategory: '主修心法',
  tier: 7, qualityTier: 3, proficiency: 20, effectProfile: legacyHighHeartProfile,
};
const legacyProjectedHeart = technique.resolveTechniqueEffectProfileAtRuntime(legacyHighHeart, v2Context);
const legacyExpectedHeart = technique.createTechniqueEffectProfile({
  category: 'technique', subCategory: '主修心法', tier: 3, qualityTier: 3, proficiency: 20,
});
assert.deepEqual(legacyProjectedHeart, legacyExpectedHeart,
  'legacy V1 profiles are projected at current capability without rewriting saved profile/tier');
assert.equal(legacyHighHeart.tier, 7);
assert.equal(legacyHighHeart.effectProfile.cultivationGrowthBonusBps, legacyHighHeartProfile.cultivationGrowthBonusBps,
  'legacy saved tier and effect payload remain byte-for-byte unchanged by read-only projection');

const legacyHighSpirit = {
  id: 'legacy-high-spirit', category: 'spirit_technique', subCategory: '精神修炼',
  tier: 7, qualityTier: 3, proficiency: 20,
  effectProfile: technique.createTechniqueEffectProfile({
    category: 'spirit_technique', subCategory: '精神修炼', tier: 7, qualityTier: 3, proficiency: 20,
  }),
};
assert.deepEqual(
  technique.resolveTechniqueEffectProfileAtRuntime(legacyHighSpirit, { cultivationTier: 6, spiritTier: 2, enlightenmentTier: 3 }),
  technique.createTechniqueEffectProfile({ category: 'spirit_technique', subCategory: '精神修炼', tier: 2, qualityTier: 3, proficiency: 20 }),
  'legacy spirit-method effects are capped by the lesser of cultivation and spirit capability',
);
const legacyLongevity = {
  id: 'legacy-high-longevity', category: 'secret_art', subCategory: '延寿',
  tier: 8, qualityTier: 4, proficiency: 0,
  effectProfile: technique.createTechniqueEffectProfile({ category: 'secret_art', subCategory: '延寿', tier: 8, qualityTier: 4 }),
};
assert.equal(technique.resolveTechniqueEffectProfileAtRuntime(legacyLongevity, v2Context).lifespanBonusDays, 3 * 365,
  'a saved high-tier one-time lifespan grant is capped at the effective runtime rank without mutating the save');
assert.equal(legacyLongevity.effectProfile.lifespanBonusDays, 8 * 365);


const heartProfile = technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '主修心法', tier: 1, qualityTier: 1 });
const spiritProfile = technique.createTechniqueEffectProfile({ category: 'spirit_technique', subCategory: '精神修炼', tier: 1, qualityTier: 1 });
assert.equal(heartProfile.techniqueRulesetVersion, 1);
assert.equal(heartProfile.techniqueEffectSchemaVersion, 2,
  'the typed effect schema has its own version independent of numeric balance version');
const elementalDefenseProfile = technique.createTechniqueEffectProfile({
  category: 'spirit_technique', subCategory: '元素能量防御', tier: 3, qualityTier: 3,
});
assert.ok(elementalDefenseProfile.elementalDefenseBonusBps > 0);
assert.equal(elementalDefenseProfile.externalDefenseBonusBps, undefined,
  'energy-specific defense must not enter the physical/external defense channel');
assert.deepEqual(technique.validateTechniqueEffectProfile('spirit_technique', '元素能量防御', elementalDefenseProfile), []);
assert.ok(technique.validateTechniqueEffectProfile('technique', '主修心法', {
  ...elementalDefenseProfile,
}).some(error => error.includes('只允许出现在精神元素能量防御')),
'elemental defense cannot be attached to an unrelated technique category');

const legacyElementalDefense = {
  id: 'legacy-element-defense', category: 'spirit_technique', subCategory: '元素能量防御',
  tier: 3, qualityTier: 3, proficiency: 0,
  effectProfile: { techniqueRulesetVersion: 1, externalDefenseBonusBps: 450 },
};
const projectedLegacyElemental = technique.resolveTechniqueEffectProfileAtRuntime(legacyElementalDefense, v2Context);
assert.equal(projectedLegacyElemental.externalDefenseBonusBps, undefined,
  'legacy V1 element-defense field is not retained as physical defense');
assert.equal(projectedLegacyElemental.elementalDefenseBonusBps, technique.createTechniqueEffectProfile({
  category: 'spirit_technique', subCategory: '元素能量防御', tier: 2, qualityTier: 3,
}).elementalDefenseBonusBps,
  'legacy V1 element-defense value is mapped into the energy channel and capped at runtime rank');
assert.equal(legacyElementalDefense.effectProfile.externalDefenseBonusBps, 450,
  'legacy save remains immutable after effect projection');

assert.ok(heartProfile.cultivationGrowthBonusBps > 0);
assert.ok(spiritProfile.spiritGrowthBonusBps > 0);
assert.equal(technique.validateTechniqueEffectProfile('technique', '主修心法', { ...heartProfile, cultivationGrowthBonusBps: 5001 }).length > 0, true);
assert.equal(technique.techniqueRuntimeSlotForAbility({ category: 'technique', subCategory: '辅助功法' }), 'auxiliary', 'auxiliary methods have their own loadout slot and never replace the main heart method');
assert.equal(technique.techniqueRuntimeSlotForAbility({ category: 'technique', subCategory: '主修心法' }), 'cultivation');
assert.equal(technique.isTechniqueRuntimeSupported('secret_art', '增强资质'), true);
assert.equal(technique.isTechniqueRuntimeSupported('secret_art', '爆发绝招'), true);
const defaultLongevityArt = technique.createTechniqueEffectProfile({ category: 'secret_art', subCategory: '延寿', tier: 8, qualityTier: 4 });
assert.equal(defaultLongevityArt.lifespanBonusDays, 2920, 'book/NPC-generated longevity arts receive a deterministic tier-based one-time grant');
assert.equal(technique.validateTechniqueEffectProfile('secret_art', '延寿', defaultLongevityArt).length, 0);
assert.ok(technique.validateTechniqueEffectProfile('secret_art', '悟性秘术', { lifespanBonusDays: 365 }).length > 0,
  'one-time lifespan grants cannot be smuggled into unrelated techniques');
for (const kind of ['amplification', 'escape', 'longevity', 'dualCultivation', 'enlightenment']) {
  const profile = technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '辅助功法', tier: 3, qualityTier: 3, techniqueEffectKind: kind });
  assert.equal(profile.techniqueEffectKind, kind, `auxiliary effect ${kind} is generated from the explicit kind`);
  assert.equal(technique.validateTechniqueEffectProfile('technique', '辅助功法', profile).length, 0,
    `auxiliary effect ${kind} must pass the same formal validator used by books and insight`);
}
assert.ok(technique.validateTechniqueEffectProfile('technique', '辅助功法', { techniqueEffectKind: 'aptitude' }).length > 0,
  'aptitude enhancement is secret-art-only and cannot be smuggled into common auxiliary techniques');
assert.ok(technique.validateTechniqueEffectProfile('technique', '辅助功法', { techniqueEffectKind: 'burst' }).length > 0,
  'burst absolute moves are secret-art-only and cannot be smuggled into common auxiliary techniques');
assert.ok(technique.validateTechniqueEffectProfile('secret_art', '悟性秘术', { techniqueEffectKind: 'burst' }).length > 0,
  'secret-art effect kind cannot contradict the formal subcategory');
assert.ok(technique.validateTechniqueEffectProfile('secret_art', '爆发绝招', { techniqueEffectKind: 'burst', combatChannel: 'hybrid' }).length > 0,
  'hybrid secret arts require a complete physical/energy ratio contract');
const femaleDualHeartBookItem = {
  id: 'book_female_dual_heart_v1', name: '九转合元女心经', description: '女性 NPC 专属的主修心法，兼有双修特性。',
  category: '书籍', type: ItemType.TECHNIQUE_BOOK,
  grade: { name: '七阶紫色', tier: 7, rarityTier: 4 }, stats: {}, value: 100,
  effects: { abilityDefinition: {
    id: 'technique:female-dual-heart', category: 'technique', subCategory: '主修心法',
    femaleOnly: true, dualCultivation: true, femaleNpcOnly: true,
    effectMode: 'state', effectScope: 'cultivation',
  } },
};
const femaleDualHeartDefinition = abilityCatalog.resolveBookAbility(femaleDualHeartBookItem);
assert.equal(femaleDualHeartDefinition.femaleOnly, true);
assert.equal(femaleDualHeartDefinition.dualCultivation, true);
assert.equal(femaleDualHeartDefinition.femaleNpcOnly, true);
assert.equal(femaleDualHeartDefinition.effectMode, 'state');
assert.equal(femaleDualHeartDefinition.effectScope, 'cultivation');
const femaleDualHeartRecord = abilityCatalog.toAbilityRecord({
  book: femaleDualHeartBookItem,
  definition: femaleDualHeartDefinition,
  gameTimeInHours: 10,
  capabilityContext: { cultivationTier: 3, spiritTier: 3, enlightenmentTier: 2 },
});
assert.equal(femaleDualHeartRecord.tier, 1);
assert.equal(femaleDualHeartRecord.potentialTier, 7);
assert.equal(femaleDualHeartRecord.dualCultivation, true);
assert.equal(femaleDualHeartRecord.femaleOnly, true);
assert.equal(femaleDualHeartRecord.femaleNpcOnly, true);
assert.equal(femaleDualHeartRecord.effectMode, 'state');
assert.equal(femaleDualHeartRecord.effectProfile.dualCultivationGrowthBonusBps,
  femaleDualHeartRecord.effectProfile.cultivationGrowthBonusBps,
  'female dual-heart records retain ordinary self-cultivation and a separate scene-only modifier generated from the same frozen growth rule');
assert.equal(abilityRules.validateAbilityLearning(femaleDualHeartRecord, {
  enlightenmentTier: 2, cultivationTier: 3, spiritTier: 3, learnedAbilityIds: [],
  aptitudeTiers: [5], elementalAffinities: [], professionQualifications: [],
  isNpc: true, gender: '女性',
}).ok, true, 'female NPCs may learn the dual-marked main heart');
assert.equal(abilityRules.validateAbilityLearning(femaleDualHeartRecord, {
  enlightenmentTier: 2, cultivationTier: 3, spiritTier: 3, learnedAbilityIds: [],
  aptitudeTiers: [5], elementalAffinities: [], professionQualifications: [],
  isNpc: false, gender: '女性',
}).ok, false, 'a female protagonist cannot acquire a female-NPC-only dual heart');
assert.equal(abilityRules.validateAbilityLearning(femaleDualHeartRecord, {
  enlightenmentTier: 2, cultivationTier: 3, spiritTier: 3, learnedAbilityIds: [],
  aptitudeTiers: [5], elementalAffinities: [], professionQualifications: [],
  isNpc: true, gender: '男性',
}).ok, false, 'male NPCs cannot acquire a female-only dual heart');

const auxiliaryBook = (effectKind) => abilityCatalog.resolveBookAbility({
  id: `book_aux_${effectKind}`, name: `${effectKind}辅修功法书`, description: '测试用', category: '书籍', type: ItemType.TECHNIQUE_BOOK,
  grade: { name: '三阶紫色', tier: 3, rarityTier: 4 }, stats: {}, value: 10,
  effects: { abilityDefinition: { id: `ability_aux_${effectKind}`, category: 'technique', subCategory: '辅助功法',
    effectProfile: { techniqueEffectKind: effectKind } } },
});
for (const kind of ['amplification', 'escape', 'longevity', 'dualCultivation', 'enlightenment']) {
  assert.equal(auxiliaryBook(kind).effectProfile.techniqueEffectKind, kind,
    `a legitimate auxiliary-method book can resolve ${kind} into a learnable ability record`);
}
const longevityBook = abilityCatalog.resolveBookAbility({
  id: 'book_secret_longevity', name: '延寿密术', description: '测试用', category: '书籍', type: ItemType.ULTIMATE_SKILL_BOOK,
  grade: { name: '八阶紫色', tier: 8, rarityTier: 4 }, stats: {}, value: 10,
  effects: { abilityDefinition: { id: 'ability_secret_longevity', category: 'secret_art', subCategory: '延寿' } },
});
assert.equal(longevityBook.effectProfile.lifespanBonusDays, 2920, 'secret longevity books receive the versioned tier-based lifespan grant');
const rareSecretBook = abilityCatalog.resolveBookAbility({
  id: 'book_secret_aptitude', name: '增强资质秘术', description: '测试用', category: '书籍', type: ItemType.ULTIMATE_SKILL_BOOK,
  grade: { name: '七阶紫色', tier: 7, rarityTier: 4 }, stats: {}, value: 10,
  effects: { abilityDefinition: { id: 'ability_secret_aptitude', category: 'secret_art', subCategory: '增强资质' } },
});
assert.equal(rareSecretBook.subCategory, '增强资质');
const v2RareSecret = {
  ...rareSecretBook,
  id: 'ability_secret_aptitude_v2',
  tier: 1,
  potentialTier: 7,
  progressionModelVersion: 2,
  masteryRealm: 1,
  proficiency: 0,
  effectProfile: technique.createTechniqueEffectProfile({
    category: 'secret_art', subCategory: '增强资质', tier: 1, qualityTier: 4,
  }),
};
assert.equal(technique.techniqueLoadoutSlotForAbility(v2RareSecret), null,
  'the canonical aptitude-enhancement secret art is a pure state effect, not an equipable passive skill');
const rareSecretStateBonus = technique.resolveTechniqueRuntimeBonuses({
  characterId: 'rare-secret-state-character',
  combatStats: { cultivationLevel: { tier: 3, subTier: 1 }, spirit: { tier: 2, subTier: 1 }, enlightenment: { tier: 2, subTier: 1 } },
  skills: [v2RareSecret],
  activeTechniqueLoadout: technique.emptyTechniqueLoadout(),
});
assert.ok(rareSecretStateBonus.aptitudeGrowthBonusBps > 0,
  'a qualifying high-potential aptitude secret art applies its state modifier without a loadout');
assert.ok(technique.validateTechniqueLoadout({
  schemaVersion: 1, killing: [], movement: [], defense: [], auxiliary: [], secretArt: [v2RareSecret.id],
}, [v2RareSecret], 1).some(error => error.includes('类别不匹配')),
  'state-only secret arts are rejected from passive/active skill slots; their potential and rarity gates remain in learning rules');

const lowRareSecretBook = abilityCatalog.resolveBookAbility({
  id: 'book_secret_aptitude_low', name: '低阶增强资质秘术', description: '测试用', category: '书籍', type: ItemType.ULTIMATE_SKILL_BOOK,
  grade: { name: '六阶蓝色', tier: 6, rarityTier: 3 }, stats: {}, value: 10,
  effects: { abilityDefinition: { id: 'ability_secret_aptitude_low', category: 'secret_art', subCategory: '增强资质' } },
});
assert.equal(abilityRules.validateAbilityLearning({ ...lowRareSecretBook, tier: lowRareSecretBook.bookTier,
  qualityTier: lowRareSecretBook.qualityTier, prerequisiteAbilityIds: [] },
  { enlightenmentTier: 12, cultivationTier: 12, learnedAbilityIds: [], aptitudeTiers: [5], elementalAffinities: [], professionQualifications: [], isNpc: false }).ok, false,
  'book-study learning gate rejects rare aptitude secret arts below seven tiers and purple quality');
assert.equal(technique.isTechniqueRuntimeSupported('spirit_technique', '探查与屏蔽探查'), false,
  'unsupported perception subcategories must not be emitted as fake executable techniques');
assert.equal(abilityRules.validateAbilityLearning({
  id: 'unsupported-perception-method', category: 'spirit_technique', subCategory: '探查与屏蔽探查',
  tier: 1, requiresCultivation: true, prerequisiteAbilityIds: [],
}, {
  enlightenmentTier: 12, cultivationTier: 12, spiritTier: 12,
  learnedAbilityIds: [], aptitudeTiers: [5], elementalAffinities: [],
  professionQualifications: [], isNpc: false,
}).ok, false,
  'book/learning paths cannot create a perception technique without a deterministic runtime consumer');

const baseCharacter = {
  characterId: 'char_technique_test_001', name: '测试修行者', skills: [],
  combatStats: {
    cultivationLevel: { tier: 1, subTier: 1 }, spirit: { tier: 1, subTier: 1 },
    cultivationEP: 100, spiritEP: 100,
    cultivationAptitude: { tier: 1 }, spiritAptitude: { tier: 1 },
  },
};
const baseGain = numeric.calculatePassiveEpGains(baseCharacter, 24);
assert.equal(baseGain.spiritEP, undefined, 'without a selected spirit-cultivation method there is no independent spirit passive gain');
const heart = { id: 'heart_1', category: 'technique', subCategory: '主修心法', tier: 1, qualityTier: 1, proficiency: 0, effectProfile: heartProfile };
const spirit = { id: 'spirit_1', category: 'spirit_technique', subCategory: '精神修炼', tier: 1, qualityTier: 1, proficiency: 0, effectProfile: spiritProfile };
const auxiliaryProfile = technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '辅助功法', tier: 3, qualityTier: 3, techniqueEffectKind: 'amplification' });
const aux = { id: 'aux_1', category: 'technique', subCategory: '辅助功法', tier: 3, qualityTier: 3, proficiency: 0, effectProfile: auxiliaryProfile };
const activeGain = numeric.calculatePassiveEpGains({ ...baseCharacter, skills: [heart, spirit], activeCultivationMethodId: 'heart_1', activeSpiritMethodId: 'spirit_1' }, 24);
assert.ok(activeGain.cultivationEP > baseGain.cultivationEP, 'active heart method increases cultivation EP growth');
assert.ok(activeGain.spiritEP > baseCharacter.combatStats.spiritEP, 'active spirit method enables independent spirit EP growth');
assert.ok(Math.abs(activeGain.spiritEP - (baseCharacter.combatStats.spiritEP + 24 * 0.005 * 1.03)) < 1e-10, 'selected method uses the existing spirit passive rate plus its versioned method bonus');
const inactiveGain = numeric.calculatePassiveEpGains({ ...baseCharacter, skills: [heart, spirit] }, 24);
assert.equal(inactiveGain.cultivationEP, baseGain.cultivationEP, 'unselected techniques do not apply passive bonuses');
assert.equal(inactiveGain.spiritEP, undefined, 'unselected spirit techniques do not enable independent spirit growth');
const explicitStateAuxiliary = {
  ...aux,
  effectMode: 'state', techniqueModeOrigin: 'explicit-template',
  templateId: 'technique.auxiliary.amplification.v1', templateVersion: 1,
};
const stateAuxBonuses = technique.resolveTechniqueRuntimeBonuses({
  ...baseCharacter, skills: [explicitStateAuxiliary],
  activeTechniqueLoadout: { schemaVersion: 1, killing: [], movement: [], defense: [], auxiliary: [], secretArt: [] },
});
assert.ok(stateAuxBonuses.physicalDamageBonusBps > 0,
  'explicit pure-state auxiliary techniques apply automatically without occupying a skill/loadout slot');
assert.equal(technique.techniqueLoadoutSlotForAbility(explicitStateAuxiliary), null,
  'pure-state techniques cannot be placed in an active/passive skill loadout');
const passiveMovement = {
  id: 'explicit-passive-movement', category: 'technique', subCategory: '身法',
  tier: 3, potentialTier: 3, progressionModelVersion: 2, masteryRealm: 1,
  proficiency: 0, qualityTier: 3, effectMode: 'passive', techniqueModeOrigin: 'explicit-template',
  templateId: 'technique.movement.v1', templateVersion: 1,
  effectProfile: technique.createTechniqueEffectProfile({
    category: 'technique', subCategory: '身法', tier: 3, qualityTier: 3,
  }),
};
const passiveWithoutLoadout = technique.resolveTechniqueRuntimeBonuses({
  ...baseCharacter, skills: [passiveMovement],
  activeTechniqueLoadout: { schemaVersion: 1, killing: [], movement: [], defense: [], auxiliary: [], secretArt: [] },
});
const passiveWithLoadout = technique.resolveTechniqueRuntimeBonuses({
  ...baseCharacter, skills: [passiveMovement],
  activeTechniqueLoadout: { schemaVersion: 1, killing: [], movement: [passiveMovement.id], defense: [], auxiliary: [], secretArt: [] },
});
assert.equal(passiveWithoutLoadout.movementSpeedBonusBps, 0,
  'explicit passive techniques do not apply until equipped');
assert.ok(passiveWithLoadout.movementSpeedBonusBps > 0,
  'explicit passive techniques apply only through their matching loadout slot');
const femaleHeartRuntimeBonuses = technique.resolveTechniqueRuntimeBonuses({
  ...baseCharacter, gender: '女性',
  skills: [femaleDualHeartRecord],
  activeCultivationMethodId: femaleDualHeartRecord.id,
});
assert.ok(femaleHeartRuntimeBonuses.cultivationGrowthBonusBps > 0,
  'a female dual-marked main heart retains ordinary self-cultivation growth');
assert.equal(femaleHeartRuntimeBonuses.dualCultivationGrowthBonusBps, 0,
  'the female dual-heart scene bonus never enters general passive EP or combat-stat projection');
assert.equal(technique.resolveDualCultivationSceneBonusBps(
  [femaleDualHeartRecord], true,
  { cultivationTier: 3, spiritTier: 3, enlightenmentTier: 2 },
), femaleDualHeartRecord.effectProfile.dualCultivationGrowthBonusBps,
'female dual-marked main hearts contribute the separate growth multiplier only in the dual-scene resolver');
assert.equal(technique.resolveDualCultivationSceneBonusBps(
  [femaleDualHeartRecord], false,
  { cultivationTier: 3, spiritTier: 3, enlightenmentTier: 2 },
), 0, 'female dual-heart scene effect fails closed when female-NPC participation is not established');
assert.equal(technique.techniqueLoadoutSlotForAbility(femaleDualHeartRecord), null,
  'a dual-marked main heart is a cultivation state method, never a general combat/passive loadout skill');
const maleFemaleHeartBonuses = technique.resolveTechniqueRuntimeBonuses({
  ...baseCharacter, gender: '男性',
  skills: [femaleDualHeartRecord],
  activeCultivationMethodId: femaleDualHeartRecord.id,
});
assert.equal(maleFemaleHeartBonuses.cultivationGrowthBonusBps, 0,
  'female-only dual-heart state cannot be used as a male character passive');
const ordinaryFemaleHeart = {
  ...femaleDualHeartRecord,
  id: 'technique:ordinary-female-heart',
  dualCultivation: false,
  femaleNpcOnly: false,
  effectProfile: technique.createTechniqueEffectProfile({
    category: 'technique', subCategory: '主修心法', tier: 1, qualityTier: 4,
  }),
};
assert.equal(technique.resolveTechniqueRuntimeBonuses({
  ...baseCharacter, gender: '男性', skills: [ordinaryFemaleHeart],
  activeCultivationMethodId: ordinaryFemaleHeart.id,
}).cultivationGrowthBonusBps, 0,
  'non-dual female-exclusive main hearts are also blocked from male selected-method projection');
assert.ok(technique.resolveTechniqueRuntimeBonuses({
  ...baseCharacter, gender: '女性', skills: [ordinaryFemaleHeart],
  activeCultivationMethodId: ordinaryFemaleHeart.id,
}).cultivationGrowthBonusBps > 0,
  'female-exclusive non-dual main hearts retain ordinary self-cultivation for female characters');

const dualGrowthProfile = technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '辅助功法', tier: 3, qualityTier: 3, techniqueEffectKind: 'dualCultivation' });
const dualGrowthAbility = { id: 'aux_dual_growth', category: 'technique', subCategory: '辅助功法', tier: 3, qualityTier: 3, proficiency: 0, effectProfile: dualGrowthProfile };
const dualGrowthGain = numeric.calculatePassiveEpGains({ ...baseCharacter, gender: '女性', skills: [dualGrowthAbility],
  activeTechniqueLoadout: { schemaVersion: 1, killing: [], movement: [], defense: [], auxiliary: ['aux_dual_growth'], secretArt: [] } }, 24);
assert.equal(dualGrowthGain.cultivationEP, baseGain.cultivationEP,
  'dual-cultivation bonuses never leak into ordinary passive cultivation');
assert.equal(technique.resolveDualCultivationSceneBonusBps([dualGrowthAbility], true,
  { cultivationTier: 3, spiritTier: 3, enlightenmentTier: 1 }),
  dualGrowthProfile.dualCultivationGrowthBonusBps,
  'an explicitly selected female-only auxiliary contributes only through the dual-scene resolver');
assert.equal(technique.resolveDualCultivationSceneBonusBps([dualGrowthAbility], false,
  { cultivationTier: 3, spiritTier: 3, enlightenmentTier: 1 }), 0,
  'dual-scene bonus is zero when the authoritative female-NPC eligibility gate fails');
const dualSecretProfile = technique.createTechniqueEffectProfile({
  category: 'secret_art', subCategory: '双修', tier: 4, qualityTier: 3,
});
const dualSecretAbility = {
  id: 'secret_dual_growth', category: 'secret_art', subCategory: '双修',
  tier: 4, qualityTier: 3, proficiency: 0, effectProfile: dualSecretProfile,
};
assert.ok(technique.resolveDualCultivationSceneBonusBps([dualGrowthAbility, dualSecretAbility], true,
  { cultivationTier: 4, spiritTier: 4, enlightenmentTier: 1 })
  > dualGrowthProfile.dualCultivationGrowthBonusBps,
  'selected dual auxiliary and dual secret art compose only within the capped scene bonus');
assert.ok(technique.validateTechniqueEffectProfile('secret_art', '双修',
  { ...dualSecretProfile, lifespanBonusDays: 365 }).some(error => error.includes('其他场景')),
  'dual secret art cannot carry unrelated one-time effects');
assert.equal(technique.resolveDualCultivationSceneBonusBps([
  { ...dualGrowthAbility, effectProfile: { ...dualGrowthProfile, techniqueRulesetVersion: 99 } },
], true, { cultivationTier: 3, spiritTier: 3, enlightenmentTier: 1 }), 0, 'unsupported future effect versions fail closed in dual-scene resolution');
const maleDualBonuses = technique.resolveTechniqueRuntimeBonuses({ ...baseCharacter, gender: '男性', skills: [dualGrowthAbility],
  activeTechniqueLoadout: { schemaVersion: 1, killing: [], movement: [], defense: [], auxiliary: ['aux_dual_growth'], secretArt: [] } });
assert.equal(maleDualBonuses.dualCultivationGrowthBonusBps, 0,
  'legacy or imported dual-cultivation loadouts cannot grant the female-only growth effect to male characters');
const combatBonuses = technique.resolveTechniqueRuntimeBonuses({ ...baseCharacter,
  combatStats: { ...baseCharacter.combatStats, enlightenment: { tier: 1, subTier: 1 } },
  skills: [
    { id: 'def_1', category: 'technique', subCategory: '防御', tier: 3, qualityTier: 2, proficiency: 50, effectProfile: technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '防御', tier: 3, qualityTier: 2, proficiency: 50 }) },
    { id: 'mental_def_1', category: 'spirit_technique', subCategory: '精神防御', tier: 3, qualityTier: 2, proficiency: 50, effectProfile: technique.createTechniqueEffectProfile({ category: 'spirit_technique', subCategory: '精神防御', tier: 3, qualityTier: 2, proficiency: 50 }) },
    { id: 'move_1', category: 'technique', subCategory: '身法', tier: 2, qualityTier: 2, proficiency: 50, effectProfile: technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '身法', tier: 2, qualityTier: 2, proficiency: 50 }) },
  ], activeTechniqueLoadout: { schemaVersion: 1, killing: [], movement: ['move_1'], defense: ['def_1', 'mental_def_1'], auxiliary: [], secretArt: [] } });
assert.ok(combatBonuses.externalDefenseBonusBps > 0 && combatBonuses.internalDefenseBonusBps > 0 && combatBonuses.dodgeBonusBps > 0,
  'active defense and movement methods feed deterministic combat-stat modifiers');
const budgetSkills = [
  { id: 'kill_base', category: 'technique', subCategory: '杀法', tier: 1, qualityTier: 1, proficiency: 0,
    effectProfile: technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '杀法', tier: 1, qualityTier: 1 }) },
  { id: 'kill_extra', category: 'technique', subCategory: '杀法', tier: 8, qualityTier: 5, proficiency: 100,
    effectProfile: technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '杀法', tier: 8, qualityTier: 5, proficiency: 100 }) },
  { id: 'move_base', category: 'technique', subCategory: '身法', tier: 1, qualityTier: 1, proficiency: 0,
    effectProfile: technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '身法', tier: 1, qualityTier: 1 }) },
  { id: 'move_extra', category: 'technique', subCategory: '身法', tier: 8, qualityTier: 5, proficiency: 100,
    effectProfile: technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '身法', tier: 8, qualityTier: 5, proficiency: 100 }) },
];
const overBudgetBonuses = technique.resolveTechniqueRuntimeBonuses({ ...baseCharacter,
  combatStats: { ...baseCharacter.combatStats, enlightenment: { tier: 1, subTier: 1 } }, skills: budgetSkills,
  activeTechniqueLoadout: { schemaVersion: 1, killing: ['kill_base', 'kill_extra'], movement: ['move_base', 'move_extra'], defense: [], auxiliary: [], secretArt: [] } });
assert.equal(overBudgetBonuses.combatDamageBonusBps, 0,
  'killing techniques are active abilities and never contribute passive character-wide damage, even when multiple killing loadout slots are equipped');
assert.ok(overBudgetBonuses.movementSpeedBonusBps > 0,
  'only one shared extra loadout slot is effective at enlightenment tier one; killing is accepted first as an equipped active skill and movement extra remains dormant');
const fullCombatStats = { ...baseCharacter.combatStats,
  strength: { tier: 1, subTier: 1 }, agility: { tier: 1, subTier: 1 }, constitution: { tier: 1, subTier: 1 }, enlightenment: { tier: 1, subTier: 1 },
  cultivationEP: 100, spiritEP: 100, strengthEP: 100, agilityEP: 100, constitutionEP: 100, enlightenmentEP: 100,
};
const defenseAndMovementSkills = [
  { id: 'def_1', category: 'technique', subCategory: '防御', tier: 3, qualityTier: 2, proficiency: 50, effectProfile: technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '防御', tier: 3, qualityTier: 2, proficiency: 50 }) },
  { id: 'mental_def_1', category: 'spirit_technique', subCategory: '精神防御', tier: 3, qualityTier: 2, proficiency: 50, effectProfile: technique.createTechniqueEffectProfile({ category: 'spirit_technique', subCategory: '精神防御', tier: 3, qualityTier: 2, proficiency: 50 }) },
  { id: 'move_1', category: 'technique', subCategory: '身法', tier: 2, qualityTier: 2, proficiency: 50, effectProfile: technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '身法', tier: 2, qualityTier: 2, proficiency: 50 }) },
];
const untrainedCombatStats = numeric.calculateCombatStats({ ...baseCharacter, combatStats: fullCombatStats, skills: defenseAndMovementSkills });
const trainedCombatStats = numeric.calculateCombatStats({ ...baseCharacter, combatStats: fullCombatStats, skills: defenseAndMovementSkills, activeTechniqueLoadout: { schemaVersion: 1, killing: [], movement: ['move_1'], defense: ['def_1', 'mental_def_1'], auxiliary: [], secretArt: [] } });
assert.ok(trainedCombatStats.totalExternalDamageReduction > untrainedCombatStats.totalExternalDamageReduction);
assert.ok(trainedCombatStats.totalInternalDamageReduction > untrainedCombatStats.totalInternalDamageReduction);
assert.ok(trainedCombatStats.totalDodgeRate > untrainedCombatStats.totalDodgeRate);
const energyDefenseSkill = {
  id: 'elemental-defense-1', category: 'spirit_technique', subCategory: '元素能量防御',
  tier: 3, qualityTier: 3, proficiency: 50,
  effectProfile: technique.createTechniqueEffectProfile({
    category: 'spirit_technique', subCategory: '元素能量防御', tier: 3, qualityTier: 3, proficiency: 50,
  }),
};
const noElementalDefenseStats = numeric.calculateCombatStats({
  ...baseCharacter, combatStats: fullCombatStats, skills: [],
});
const elementalDefenseStats = numeric.calculateCombatStats({
  ...baseCharacter, combatStats: fullCombatStats, skills: [energyDefenseSkill],
  activeTechniqueLoadout: { schemaVersion: 1, killing: [], movement: [], defense: ['elemental-defense-1'], auxiliary: [], secretArt: [] },
});
assert.ok(elementalDefenseStats.totalEnergyDamageReduction > noElementalDefenseStats.totalEnergyDamageReduction,
  '元素能量防御 contributes to the distinct total energy-resistance channel');
assert.equal(elementalDefenseStats.totalExternalDamageReduction, noElementalDefenseStats.totalExternalDamageReduction,
  '元素能量防御 does not increase physical/external resistance');
assert.ok(elementalDefenseStats.totalInternalDamageReduction === noElementalDefenseStats.totalInternalDamageReduction,
  '元素能量防御 does not alter mental/internal resistance');


const amplifiedLoadout = numeric.calculateCombatStats({ ...baseCharacter, combatStats: fullCombatStats, skills: [aux], activeTechniqueLoadout: { schemaVersion: 1, killing: [], movement: [], defense: [], auxiliary: ['aux_1'], secretArt: [] } });
const unamplifiedLoadout = numeric.calculateCombatStats({ ...baseCharacter, combatStats: fullCombatStats, skills: [aux] });
assert.ok(amplifiedLoadout.totalPhysicalDamage > unamplifiedLoadout.totalPhysicalDamage);
assert.ok(amplifiedLoadout.totalEnergyDamage > unamplifiedLoadout.totalEnergyDamage);
assert.ok(amplifiedLoadout.totalMentalDamage > unamplifiedLoadout.totalMentalDamage);
assert.ok(amplifiedLoadout.totalHitRate > unamplifiedLoadout.totalHitRate);
assert.ok(amplifiedLoadout.totalExternalHealth > unamplifiedLoadout.totalExternalHealth);
assert.ok(amplifiedLoadout.totalInternalHealth > unamplifiedLoadout.totalInternalHealth);
const killingSkill = budgetSkills[0];
const unloadedKillingStats = numeric.calculateCombatStats({ ...baseCharacter, combatStats: fullCombatStats, skills: [killingSkill] });
const equippedKillingStats = numeric.calculateCombatStats({ ...baseCharacter, combatStats: fullCombatStats, skills: [killingSkill],
  activeTechniqueLoadout: { schemaVersion: 1, killing: ['kill_base'], movement: [], defense: [], auxiliary: [], secretArt: [] } });
assert.equal(equippedKillingStats.totalPhysicalDamage, unloadedKillingStats.totalPhysicalDamage,
  'equipping a killing technique does not passively change the character-wide physical damage baseline');
assert.equal(equippedKillingStats.totalEnergyDamage, unloadedKillingStats.totalEnergyDamage,
  'equipping a killing technique does not passively change the character-wide energy damage baseline');
assert.equal(equippedKillingStats.totalMentalDamage, unloadedKillingStats.totalMentalDamage,
  'equipping a killing technique does not passively change the character-wide mental damage baseline');
const extraLoadout = technique.emptyTechniqueLoadout();
extraLoadout.killing.push('k2', 'k3'); extraLoadout.movement.push('m2', 'm3');
assert.equal(technique.countTechniqueExtraSlots(extraLoadout), 2, 'only equipment beyond the five category base slots consumes shared extra slots');
assert.equal(technique.getTechniqueExtraSlotCapacity(12), 12);
assert.equal(technique.getTechniqueExtraSlotCapacity(13), 12);
assert.equal(technique.validateTechniqueLoadout({ ...extraLoadout, killing: ['k2', 'k3'] }, [
  { id: 'k2', category: 'technique', subCategory: '杀法' }, { id: 'k3', category: 'technique', subCategory: '杀法' }, { id: 'm2', category: 'technique', subCategory: '身法' }, { id: 'm3', category: 'technique', subCategory: '身法' },
], 1).some(error => error.includes('悟性不足')), true, 'shared extra slots are gated by enlightenment tier');
assert.equal(technique.validateTechniqueLoadout({ ...extraLoadout, killing: ['k2', 'k3'] }, [
  { id: 'k2', category: 'technique', subCategory: '杀法' }, { id: 'k3', category: 'technique', subCategory: '杀法' }, { id: 'm2', category: 'technique', subCategory: '身法' }, { id: 'm3', category: 'technique', subCategory: '身法' },
], 1, false).some(error => error.includes('悟性不足')), false, 'un-equipping remains possible even when a legacy loadout currently exceeds the new cap');
const longevityProfile = technique.createTechniqueEffectProfile({ category: 'secret_art', subCategory: '延寿', tier: 7, qualityTier: 4 });
const longevitySkill = { id: 'life_secret', category: 'secret_art', subCategory: '延寿', tier: 7, qualityTier: 4, effectProfile: longevityProfile };
assert.ok(numeric.calculateLifespanDays({ ...baseCharacter, skills: [longevitySkill], activeTechniqueLoadout: { schemaVersion: 1, killing: [], movement: [], defense: [], auxiliary: [], secretArt: ['life_secret'] } })
  > numeric.calculateLifespanDays({ ...baseCharacter, skills: [longevitySkill] }), 'equipped longevity secret arts apply their versioned lifespan multiplier');

const offers = academy.createDefaultFactionTechniqueOffers({ idPrefix: 'sect_test', organizationType: 'sect', factionName: '青云剑宗', factionDescription: '以火元素修行为主' });
assert.equal(offers.length, 8, 'faction template produces a complete starter set of operational technique categories');
const defaultAuxOffer = offers.find(row => row.subCategory === '辅助功法');
assert.equal(defaultAuxOffer?.effectProfile?.techniqueEffectKind, 'amplification', 'the common starter auxiliary method is an explicit amplification effect');
assert.match(defaultAuxOffer?.description || '', /与主修心法.*并行装备/u, 'faction starter auxiliary method no longer describes itself as an alternate cultivation heart');
const invalidAptitudeSecretOffer = { ...offers[0], id: 'rare-offer-low-tier', abilityId: 'rare-ability-low-tier', category: 'secret_art', subCategory: '增强资质', tier: 6, qualityTier: 5,
  effectProfile: technique.createTechniqueEffectProfile({ category: 'secret_art', subCategory: '增强资质', tier: 6, qualityTier: 5 }) };
assert.ok(academy.validateFactionLearningOffer(invalidAptitudeSecretOffer).some(error => error.includes('七阶及以上')),
  'faction technique curricula reject aptitude-boost secret arts below tier seven even if quality is high');
const invalidBurstLibraryOffer = { id: 'rare-library-low-tier', sourceOfferId: 'rare-source', abilityId: 'rare-ability-burst', name: '低阶爆发秘术', description: '测试',
  category: 'secret_art', subCategory: '爆发绝招', tier: 6, qualityTier: 5, price: 100, stockRemaining: null, requiresCultivation: true,
  effectProfile: technique.createTechniqueEffectProfile({ category: 'secret_art', subCategory: '爆发绝招', tier: 6, qualityTier: 5, combatChannel: 'physical' }) };
assert.ok(library.validateFactionLibraryOffer(invalidBurstLibraryOffer).some(error => error.includes('七阶及以上')),
  'faction library listings reject burst secret arts below tier seven before books are generated');
const factionEditorSource = fs.readFileSync(path.join(root, 'components/FactionOrganizationEditor.tsx'), 'utf8');
assert.match(factionEditorSource, /辅修功法效果类型/u, 'faction editor exposes auxiliary effect configuration');
for (const label of ['增幅类', '遁法类', '延寿类（稀有）', '双修类（女性专属）', '悟性类']) {
  assert.ok(factionEditorSource.includes(label), `faction editor exposes the ${label} auxiliary effect`);
}
assert.equal(academy.isCultivationWorldContext({ powerSystemName: '修仙体系', worldRules: '允许修行' }), true);
assert.equal(academy.isCultivationWorldContext({ powerSystemName: '无修炼体系', worldRules: '不含修仙与武道' }), false, 'explicit no-cultivation worlds must not receive generated cultivation libraries');
assert.equal(academy.createDefaultFactionTechniqueOffers({ idPrefix: 'general', organizationType: 'company', factionName: '普通集团', factionTier: 2 }).length, 0);
assert.equal(academy.createDefaultFactionTechniqueOffers({ idPrefix: 'general', organizationType: 'company', factionName: '普通集团', factionTier: 2, forceCultivation: true }).length, 8);
for (const offer of offers) assert.deepEqual(academy.validateFactionLearningOffer(offer), [], `${offer.subCategory} offer validates`);
const spiritOffer = offers.find(row => row.subCategory === '精神修炼');
assert.ok(spiritOffer.effectProfile.spiritGrowthBonusBps > 0);
const books = library.createDefaultFactionLibraryOffers({ idPrefix: 'sect_test', learningOffers: offers });
assert.equal(books.length, offers.length);
const book = library.buildFactionLibraryBook({ offer: books.find(row => row.sourceOfferId === spiritOffer.id), purchaseId: 'book_technique_001', factionId: 'sect_test' });
assert.ok(book.effects.abilityDefinition.effectProfile.spiritGrowthBonusBps > 0, 'physical book preserves the operational technique effect profile');

const kill = combat.resolveCombatAbilityProfile({ id: 'kill_1', name: '火元攻式', category: 'technique', subCategory: '杀法', damageMode: 'energy', elementalAffinity: ['火'] });
const mental = combat.resolveCombatAbilityProfile({ id: 'mental_1', name: '定念攻心式', category: 'spirit_technique', subCategory: '精神攻击', effectProfile: { combatChannel: 'mental' } });
assert.equal(kill.isAttack, true);
assert.equal(kill.channel, 'elemental_energy');
assert.equal(mental.isAttack, true);
assert.equal(mental.channel, 'mental');
assert.equal(technique.techniqueRuntimeSlotForAbility({ category: 'combat', subCategory: '兵器' }), 'killing', 'legacy weapon abilities are included in the unified active killing-technique category');
assert.equal(technique.techniqueRuntimeSlotForAbility({ category: 'combat', subCategory: '元素攻防' }), 'killing', 'elemental energy attacks are included in the killing category');
assert.equal(technique.techniqueRuntimeSlotForAbility({ category: 'combat', subCategory: '精神攻防' }), 'killing', 'mental attacks are included in the killing category');
assert.equal(technique.techniqueRuntimeSlotForAbility({ category: 'combat', subCategory: '身法' }), 'movement', 'legacy combat movement abilities occupy the passive movement category');
assert.equal(technique.techniqueRuntimeSlotForAbility({ category: 'combat', subCategory: '防御' }), 'defense', 'legacy combat defense abilities occupy the passive defense category');
assert.ok(technique.createTechniqueEffectProfile({ category: 'combat', subCategory: '身法', tier: 3, qualityTier: 3 }).dodgeBonusBps > 0);
assert.ok(technique.createTechniqueEffectProfile({ category: 'combat', subCategory: '防御', tier: 3, qualityTier: 3 }).externalDefenseBonusBps > 0);
assert.equal(technique.isTechniqueAttackCategory('combat', '防御'), false, 'passive combat defense must not require an active attack hotbar slot');
assert.equal(technique.isTechniqueAttackCategory('combat', '身法'), false, 'passive combat movement must not require an active attack hotbar slot');
assert.equal(technique.isTechniqueAttackCategory('combat', '精神攻防'), true, 'mental combat attacks still require the legacy attack hotbar');
const longevity = combat.resolveCombatAbilityProfile({ id: 'longevity_1', name: '延寿篇', category: 'secret_art', subCategory: '延寿', effectProfile: { lifespanBonusDays: 365 } });
assert.equal(longevity.channel, 'utility', 'longevity arts are not misclassified as unresolved attacks');
const combatStats = { totalExternalHealth: 1000, totalInternalHealth: 1000, totalHitRate: 100, totalDodgeRate: 0,
  totalPhysicalDamage: 100, totalEnergyDamage: 100, totalMentalDamage: 100, totalExternalDamageReduction: 0, totalInternalDamageReduction: 0,
  fireAffinityAptitude: { tier: 5 }, goldAffinityAptitude: { tier: 1 }, woodAffinityAptitude: { tier: 1 }, waterAffinityAptitude: { tier: 1 },
  earthAffinityAptitude: { tier: 1 }, windAffinityAptitude: { tier: 1 }, thunderAffinityAptitude: { tier: 1 },
  cultivationLevel: { tier: 3, subTier: 1 }, spirit: { tier: 3, subTier: 1 }, enlightenment: { tier: 1, subTier: 1 } };
const attacker = { characterId: 'char_attack_0001', name: '攻击者', lifeStatus: 'alive', combatStats };
const defender = { characterId: 'char_attack_0002', name: '防御者', lifeStatus: 'alive', combatStats: { ...combatStats, totalDodgeRate: 0 }, combatResources: { currentExternalHealth: 1000, currentInternalHealth: 1000 } };
const defenseChannelAttacker = {
  characterId: 'energy-attacker', name: '能量攻击者', combatStatus: 'active',
  combatStats: { totalHitRate: 100, totalPhysicalDamage: 100, totalEnergyDamage: 100, totalMentalDamage: 100 },
};
const defenseChannelDefender = {
  characterId: 'energy-defender', name: '多通道防御者', combatStatus: 'active',
  combatStats: {
    totalHitRate: 100, totalDodgeRate: 0,
    totalPhysicalDamage: 0, totalEnergyDamage: 0, totalMentalDamage: 0,
    totalExternalDamageReduction: 0, totalInternalDamageReduction: 0,
    totalEnergyDamageReduction: 100,
    totalExternalHealth: 1000, totalInternalHealth: 1000,
  },
  combatResources: { currentExternalHealth: 1000, currentInternalHealth: 1000 },
};
const energyReduced = basicCombat.resolveBasicAttack({
  commandId: 'v335-energy-resistance-test', attacker: defenseChannelAttacker,
  defender: defenseChannelDefender, damageType: DamageType.ENERGY,
});
const physicalUnreduced = basicCombat.resolveBasicAttack({
  commandId: 'v335-energy-resistance-physical-test', attacker: defenseChannelAttacker,
  defender: defenseChannelDefender, damageType: DamageType.PHYSICAL,
});
assert.equal(energyReduced.damage, 50,
  'energy attacks use the explicit energy resistance channel');
assert.equal(physicalUnreduced.damage, 100,
  'the same elemental-energy defense cannot reduce physical damage');
const techniqueAttack = combatExecutor.resolveCombatAbilityAttack({ commandId: 'v335-technique-attack',
  ability: { id: 'kill_1', name: '火元攻式', category: 'technique', subCategory: '杀法', tier: 3, qualityTier: 3, damageMode: 'energy', elementalAffinity: ['火'], effectProfile: { combatChannel: 'elemental_energy' } }, attacker, defender });
assert.ok(techniqueAttack.components[0].rawDamage > 140, 'technique attack damage scales by ability tier, quality and matching elemental aptitude');
const femaleOnlyKillingAbility = {
  id: 'female-only-killing', name: '女修专属火元杀式', category: 'technique', subCategory: '杀法',
  tier: 3, qualityTier: 3, femaleOnly: true,
  damageMode: 'energy', elementalAffinity: ['火'],
  effectProfile: technique.createTechniqueEffectProfile({
    category: 'technique', subCategory: '杀法', tier: 3, qualityTier: 3, combatChannel: 'elemental_energy',
  }),
};
assert.throws(() => combatExecutor.resolveCombatAbilityAttack({
  commandId: 'v335-female-only-male-block', ability: femaleOnlyKillingAbility,
  attacker: { ...attacker, gender: '男性' }, defender,
}), /女性专属/,
  'pure combat execution rejects a male attacker even when an imported female-only attack reaches the resolver');
assert.ok(combatExecutor.resolveCombatAbilityAttack({
  commandId: 'v335-female-only-female-allow', ability: femaleOnlyKillingAbility,
  attacker: { ...attacker, gender: '女性' }, defender,
}).damage > 0);
assert.throws(() => combatExecutor.resolveCombatAbilityAttack({
  commandId: 'v335-dual-attack-block', ability: {
    ...femaleOnlyKillingAbility, id: 'dual-attack-injected', dualCultivation: true,
  }, attacker: { ...attacker, gender: '女性' }, defender,
}), /DUAL_SCENE_CONTEXT_REQUIRED/,
  'dual-marked abilities are never executable through an enemy combat channel');
const explicitActiveKilling = {
  ...femaleOnlyKillingAbility,
  effectMode: 'active', techniqueModeOrigin: 'explicit-template',
  templateId: 'technique.killing.v1', templateVersion: 1,
};
assert.throws(() => combatExecutor.resolveCombatAbilityAttack({
  commandId: 'v335-state-killing-no-attack', ability: {
    ...explicitActiveKilling, effectMode: 'state',
  }, attacker: { ...attacker, gender: '女性' }, defender,
}), /TECHNIQUE_MODE_NOT_ACTIVE_ATTACK/,
  'a pure-state technique cannot be executed as an enemy attack');
assert.throws(() => combatExecutor.resolveCombatAbilityAttack({
  commandId: 'v335-passive-killing-no-attack', ability: {
    ...explicitActiveKilling, effectMode: 'passive',
  }, attacker: { ...attacker, gender: '女性' }, defender,
}), /TECHNIQUE_MODE_NOT_ACTIVE_ATTACK/,
  'a passive technique cannot be executed as an enemy attack');
assert.ok(combatExecutor.resolveCombatAbilityAttack({
  commandId: 'v335-explicit-active-killing', ability: explicitActiveKilling,
  attacker: { ...attacker, gender: '女性' }, defender,
}).damage > 0,
  'explicit active killing techniques still execute through deterministic combat');
const abilityServiceSource = fs.readFileSync(path.join(root, 'services/abilityService.ts'), 'utf8');
assert.match(abilityServiceSource, /TECHNIQUE_PASSIVE_NO_DIRECT_USE/);
assert.match(abilityServiceSource, /TECHNIQUE_STATE_AUTO_APPLIED/);
assert.match(abilityServiceSource, /TECHNIQUE_ACTIVE_REQUIRES_COMBAT_CONTEXT/);
const legacyHighRankAttack = combatExecutor.resolveCombatAbilityAttack({
  commandId: 'v335-legacy-high-rank-capped-attack',
  ability: {
    id: 'legacy-kill-rank7', name: '旧存档七阶杀法', category: 'technique', subCategory: '杀法',
    tier: 7, qualityTier: 3, damageMode: 'energy', elementalAffinity: ['火'],
    effectProfile: technique.createTechniqueEffectProfile({
      category: 'technique', subCategory: '杀法', tier: 7, qualityTier: 3, combatChannel: 'elemental_energy',
    }),
  }, attacker, defender,
});
const legacyRankThreeAttack = combatExecutor.resolveCombatAbilityAttack({
  commandId: 'v335-legacy-rank3-reference',
  ability: {
    id: 'legacy-kill-rank3', name: '三阶杀法基准', category: 'technique', subCategory: '杀法',
    tier: 3, qualityTier: 3, damageMode: 'energy', elementalAffinity: ['火'],
    effectProfile: technique.createTechniqueEffectProfile({
      category: 'technique', subCategory: '杀法', tier: 3, qualityTier: 3, combatChannel: 'elemental_energy',
    }),
  }, attacker, defender,
});
assert.equal(legacyHighRankAttack.components[0].rawDamage, legacyRankThreeAttack.components[0].rawDamage,
  'legacy active attacks use the same capability-capped rank as passive projections without rewriting the old record');
const v2HighPotentialAttack = combatExecutor.resolveCombatAbilityAttack({
  commandId: 'v335-v2-potential-rank7-runtime-rank1',
  ability: {
    id: 'v2-kill-rank7', name: '七阶潜力一阶运行杀法', category: 'technique', subCategory: '杀法',
    tier: 1, potentialTier: 7, progressionModelVersion: 2, masteryRealm: 1, proficiency: 20,
    qualityTier: 3, damageMode: 'energy', elementalAffinity: ['火'],
    effectProfile: technique.createTechniqueEffectProfile({
      category: 'technique', subCategory: '杀法', tier: 1, qualityTier: 3, proficiency: 20, combatChannel: 'elemental_energy',
    }),
  }, attacker, defender,
});
const runtimeRankOneAttack = combatExecutor.resolveCombatAbilityAttack({
  commandId: 'v335-v2-runtime-rank1-reference',
  ability: {
    id: 'v2-kill-rank1', name: '一阶运行杀法', category: 'technique', subCategory: '杀法',
    tier: 1, potentialTier: 1, progressionModelVersion: 2, masteryRealm: 1, proficiency: 20,
    qualityTier: 3, damageMode: 'energy', elementalAffinity: ['火'],
    effectProfile: technique.createTechniqueEffectProfile({
      category: 'technique', subCategory: '杀法', tier: 1, qualityTier: 3, proficiency: 20, combatChannel: 'elemental_energy',
    }),
  }, attacker, defender,
});
assert.equal(v2HighPotentialAttack.components[0].rawDamage, runtimeRankOneAttack.components[0].rawDamage,
  'a potential-rank-seven V2 killing method deals only runtime-rank-one damage before progression');
const masteredKillingAbility = {
  id: 'kill_1', name: '火元攻式', category: 'technique', subCategory: '杀法',
  tier: 3, potentialTier: 3, progressionModelVersion: 2, masteryRealm: 4,
  proficiency: 100, uses: 0, creditedUseCount: 0,
  qualityTier: 3, damageMode: 'energy', elementalAffinity: ['火'],
  effectProfile: technique.createTechniqueEffectProfile({
    category: 'technique', subCategory: '杀法', tier: 3, qualityTier: 3,
    proficiency: 100, combatChannel: 'elemental_energy',
  }),
};
const equippedAttack = combatExecutor.resolveCombatAbilityAttack({
  commandId: 'v335-technique-attack-equipped', ability: masteredKillingAbility,
  attacker: { ...attacker, activeTechniqueLoadout: { schemaVersion: 1, killing: ['kill_1'], movement: [], defense: [], auxiliary: [], secretArt: [] } }, defender,
});
assert.ok(equippedAttack.components[0].rawDamage > techniqueAttack.components[0].rawDamage,
  'the active killing technique applies its attained proficiency bonus when executed, independent of passive loadout-stat projection');
const unequippedMasteredAttack = combatExecutor.resolveCombatAbilityAttack({
  commandId: 'v335-technique-attack-unequipped-mastered', ability: masteredKillingAbility, attacker, defender,
});
assert.equal(equippedAttack.components[0].rawDamage, unequippedMasteredAttack.components[0].rawDamage,
  'equipping a killing technique does not duplicate or alter its per-skill mastery multiplier');
const legacyCombatAttack = combatExecutor.resolveCombatAbilityAttack({ commandId: 'v335-legacy-combat',
  ability: { id: 'combat_1', name: '既有能量技', category: 'combat', subCategory: '元素攻防', tier: 3, qualityTier: 3, damageMode: 'energy', elementalAffinity: ['火'] }, attacker, defender });
assert.equal(legacyCombatAttack.components[0].rawDamage, 100, 'legacy combat-category damage remains unchanged');
const spiritAttack = combatExecutor.resolveCombatAbilityAttack({ commandId: 'v335-spirit-attack',
  ability: { id: 'mental_1', name: '定念攻心式', category: 'spirit_technique', subCategory: '精神攻击', tier: 3, qualityTier: 3, effectProfile: { combatChannel: 'mental' } }, attacker, defender });
assert.ok(spiritAttack.components[0].rawDamage >= 118, 'spirit attack scales by technique tier and quality');
const skillRow = { id: 'kill_1', category: 'technique', subCategory: '杀法', tier: 1, qualityTier: 1, proficiency: 0, resourceCost: 1, cooldownHours: 0, slotIndex: null };
assert.equal(abilityRules.validateAbilitySlot([skillRow], 'kill_1', 1).ok, true, 'technique kill methods can use the existing five attack slots');
assert.equal(abilityRules.validateAbilitySlot([{ ...skillRow, subCategory: '主修心法' }], 'kill_1', 1).ok, false, 'passive heart methods cannot occupy attack slots');
assert.equal(abilityRules.validateAbilitySlot([{ ...skillRow, category: 'combat', subCategory: '防御' }], 'kill_1', 1).ok, false, 'passive combat defense cannot occupy attack slots');
assert.equal(abilityRules.validateAbilityUse({ ability: { category: 'combat', subCategory: '身法', effectProfile: {}, slotIndex: null, resourceCost: 0, cooldownHours: 0 }, currentEnergy: 10, nowHours: 0 }).ok, true, 'passive combat movement is not incorrectly forced into the attack hotbar');
const dualAbility = { ...aux, requiresCultivation: true, prerequisiteAbilityIds: [], minimumAptitudeTier: 1, effectProfile: technique.createTechniqueEffectProfile({ category: 'technique', subCategory: '辅助功法', tier: 2, qualityTier: 2, techniqueEffectKind: 'dualCultivation' }) };
assert.equal(abilityRules.validateAbilityLearning(dualAbility, { enlightenmentTier: 12, cultivationTier: 12, learnedAbilityIds: [], gender: '男性', isNpc: true }).ok, false, 'male NPC cannot learn dual-cultivation methods');
assert.equal(abilityRules.validateAbilityLearning(dualAbility, { enlightenmentTier: 12, cultivationTier: 12, learnedAbilityIds: [], gender: '女性', isNpc: true }).ok, true, 'female NPC can learn dual-cultivation methods');
assert.equal(abilityRules.validateAbilityLearning(dualAbility, { enlightenmentTier: 12, cultivationTier: 12, learnedAbilityIds: [], gender: '女性', isNpc: false }).ok, false, 'protagonist cannot learn female-NPC-only dual-cultivation methods');

const sourceCharacter = { ...baseCharacter, characterId: 'char_source_0001', name: '快照成员甲', skills: [heart] };
const sourceFaction = { id: 'faction_source_01', name: '青云剑宗', tier: 3, description: '已锁定势力', leader: '快照成员甲', members: ['快照成员甲'], assets: { currency: 12345 }, diplomacy: [],
  memberCharacterIds: ['char_source_0001'], leaderCharacterId: 'char_source_0001', roleAssignments: [{ characterId: 'char_source_0001', characterName: '快照成员甲', roleKind: 'leader', title: '掌门' }],
  applications: [{ characterId: 'char_source_0001', characterName: '快照成员甲', status: 'pending', appliedAtHours: 1, decidedAtHours: 0, reason: '' }],
  jobApplications: [{ schemaVersion: 1, applicationId: 'npc-job-application:fixture', characterId: 'char_source_0001', factionId: 'faction_source_01',
    jobOpeningId: 'opening-fixture', characterName: '快照成员甲', status: 'pending', submittedAtHours: 2, skillId: 'skill-fixture', skillTier: 2,
    requiredSkillCategory: 'life_profession', requiredSkillSubCategory: '经营与管理', positionTier: 2, annualSalarySnapshot: 1000,
    employerReview: { schemaVersion: 1, reviewId: 'review-fixture', verdict: 'invite_interview', reasonCode: 'ELIGIBLE_FOR_INTERVIEW',
      reviewedAtHours: 2, sourceWorldVersion: 17, sourceFingerprint: '1234abcd', applicantEntityVersion: 1,
      skillId: 'skill-fixture', skillTier: 2, openingId: 'opening-fixture', openingsRemaining: 1,
      employerPayrollCommitment: 500, employerBalance: 12345 },
    interviewInvitation: { schemaVersion: 1, interviewId: 'interview-fixture', reviewId: 'review-fixture', invitedAtHours: 2, scheduledAtHours: 26, status: 'scheduled' } }],
  enrollments: [{ characterId: 'char_source_0001', joinedAtHours: 1, annualStudyYear: 1, annualStudyTierUsed: 1 }], techniqueOffers: offers };
const sourceWorldCountries = [{
  id: 'country_source_01', name: '源测试国', description: '',
  cities: [{
    id: 'city_source_01', name: '源测试城', description: '', population: 100,
    factions: [{ ...sourceFaction, memberCohorts: [], unitTemplates: [], unitCohorts: [] }],
  }],
}];
assert.throws(() => snapshots.createInitialFactionSnapshot({
  faction: sourceFaction, characters: [sourceCharacter], capturedAtHours: 240, capturedWorldVersion: 17,
}), /完整世界势力图谱/u,
  'initial faction snapshots must not bypass the complete world Cohort graph gate');
const snapshot = snapshots.createInitialFactionSnapshot({
  faction: sourceFaction, characters: [sourceCharacter], worldCountries: sourceWorldCountries,
  capturedAtHours: 240, capturedWorldVersion: 17,
});
assert.equal(snapshots.validateInitialFactionSnapshot(snapshot).ok, true);
const persistedFaction = academy.sanitizeFactionWorldContent({ ...sourceFaction, initialSnapshot: snapshot });
assert.equal(persistedFaction.initialSnapshot.snapshotId, snapshot.snapshotId, 'faction sanitizer preserves validated immutable snapshots');
assert.equal(persistedFaction.jobApplications[0].applicationId, 'npc-job-application:fixture', 'world sanitizer preserves valid employment applications');
assert.equal(persistedFaction.jobApplications[0].employerReview.reviewId, 'review-fixture', 'world sanitizer preserves valid employer review evidence');
assert.equal(persistedFaction.jobApplications[0].interviewInvitation.interviewId, 'interview-fixture', 'world sanitizer preserves a review-bound interview invitation');
assert.equal(snapshot.faction.assets.currency, 12345);
sourceFaction.assets.currency = 1;
assert.equal(snapshot.faction.assets.currency, 12345, 'locked snapshot is detached from later live faction mutations');
const tampered = structuredClone(snapshot); tampered.faction.tier = 9;
assert.equal(snapshots.validateInitialFactionSnapshot(tampered).ok, false, 'snapshot tampering fails closed');
const sanitizedTampered = academy.sanitizeFactionWorldContent({ ...sourceFaction, initialSnapshot: tampered });
assert.equal(sanitizedTampered.initialSnapshot, undefined, 'malformed snapshot payloads are not retained in the authoritative faction store');
const newCharacter = { ...sourceCharacter, characterId: 'char_new_0001' };
const rebound = snapshots.remapInitialFactionSnapshotReferences(snapshot, [newCharacter]);
assert.deepEqual(rebound.memberCharacterIds, ['char_new_0001']);
assert.equal(rebound.leaderCharacterId, 'char_new_0001');
assert.equal(rebound.roleAssignments[0].characterId, 'char_new_0001');
assert.equal(rebound.applications[0].characterId, 'char_new_0001');
assert.equal(rebound.jobApplications[0].characterId, 'char_new_0001');
assert.equal(rebound.jobApplications[0].factionId, 'faction_source_01');
assert.equal(rebound.jobApplications[0].employerReview, undefined, 'world-template identity remapping invalidates source-world review evidence');
assert.equal(rebound.jobApplications[0].interviewInvitation, undefined, 'world-template identity remapping clears stale interview invitations');
assert.equal(rebound.enrollments[0].characterId, 'char_new_0001');
assert.throws(() => snapshots.remapInitialFactionSnapshotReferences(snapshot, [newCharacter, { ...newCharacter, characterId: 'char_new_0002' }]), /无法唯一绑定/u);
const missingMemberWorldCountries = structuredClone(sourceWorldCountries);
missingMemberWorldCountries[0].cities[0].factions[0].members = ['缺失成员'];
assert.throws(() => snapshots.createInitialFactionSnapshot({
  faction: missingMemberWorldCountries[0].cities[0].factions[0],
  characters: [sourceCharacter],
  worldCountries: missingMemberWorldCountries,
  capturedAtHours: 240,
  capturedWorldVersion: 17,
}), /无法唯一解析/u,
  'the complete authoritative world graph must be present before testing missing member identity resolution');
const revokedRecord = snapshots.revokeInitialFactionSnapshotBinding({ template: { factions: [{ name: '青云剑宗', initialSnapshot: snapshot }, { name: '其他势力', initialSnapshot: { snapshotId: 'keep' } }] } }, snapshot.snapshotId);
assert.equal(revokedRecord.template.factions[0].initialSnapshot, undefined);
assert.equal(revokedRecord.template.factions[1].initialSnapshot.snapshotId, 'keep');
const templateMember = snapshots.templateCharacterFromSnapshot(sourceCharacter);
assert.equal(templateMember.characterSnapshot.characterId, 'char_source_0001');

const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const ui = read('components/CharacterScreen.tsx');
const factionUi = read('components/FactionScreen.tsx');
const setupUi = read('components/SetupScreen.tsx');
const templateApply = read('services/templateApplier.ts');
const worldStore = read('stores/useWorldStore.ts');
const abilityService = read('services/abilityService.ts');
const factionEditor = read('components/FactionOrganizationEditor.tsx');
assert.match(ui, /当前运行功法/u);
assert.match(ui, /AUXILIARY_EFFECT_LABELS/u, 'the learned-technique list and loadout must show the concrete auxiliary effect kind, not only the generic auxiliary category');
assert.match(ui, /延寿类（稀有）/u);
assert.match(ui, /双修类/u);
assert.match(ui, /setActivePracticeMethod/u);
assert.match(ui, /isTechniqueRuntimeSupported/u);
assert.match(factionUi, /锁定初始势力生成/u);
assert.match(setupUi, /绑定已锁定的初始势力快照/u);
assert.match(templateApply, /remapInitialFactionSnapshotReferences/u);
assert.match(templateApply, /initialFactionIds/u);
assert.match(templateApply, /diplomacy: \(faction\.diplomacy/u);
assert.match(templateApply, /isCultivationWorldContext/u);
assert.match(templateApply, /_internal_setCultivationSystemMap\(mapFromRanks, isCultivationWorldContext/u);
assert.match(worldStore, /cultivationWorldEnabled/u);
assert.match(templateApply, /createDefaultFactionTechniqueOffers/u);
assert.match(abilityService, /createInsightDraft/u);
assert.match(abilityService, /useCharacterStore\.setState\(state => \(/u);
assert.doesNotMatch(abilityService, /characterStore\.setState\(/u, 'skill writes must call StoreApi.setState, not the getState snapshot');
assert.match(abilityService, /setActivePracticeMethod/u);
assert.match(factionEditor, /createTechniqueEffectProfile/u);

console.log('V20.71 technique runtime, passive growth, attack-slot integration, faction curriculum and immutable initial-faction snapshot tests passed.');
