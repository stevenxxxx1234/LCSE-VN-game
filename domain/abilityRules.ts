import { MAX_APTITUDE_TIER, MAX_CULTIVATION_TIER, MIN_APTITUDE_TIER, MIN_PROGRESSION_TIER } from './numericRulePack';
import { SkillType, type Character } from '../types';
import { ABILITY_CATEGORY_CATALOG, type AbilityCategory, type AbilityRecord } from './abilityCatalog';
import { isTechniqueAttackCategory, isTechniqueRuntimeSupported } from './techniqueRules';
import { isFemaleGenderLabel } from './genderRules';
import { validateTechniqueDefinitionMetadata } from './techniqueTemplateRules';
import { calculateTechniqueProgression, isTechniqueProgressionCategory, migrateLegacyTechniqueForExplicitWrite, type TechniqueCapabilityContext, type TechniqueProgressionResult, type TechniqueProgressionRecord } from './techniqueProgressionRules';

export interface AbilityLearningContext {
  enlightenmentTier: number;
  cultivationTier: number;
  spiritTier?: number;
  learnedAbilityIds: readonly string[];
  aptitudeTiers?: readonly number[];
  elementalAffinities?: readonly string[];
  professionQualifications?: readonly { category: string; tier: number; type?: string }[];
  gender?: string;
  isNpc?: boolean;
}

/** Shared deterministic learning context used by player and NPC book/insight paths. */
export function buildAbilityLearningContext(character: Character, skills: readonly AbilityRecord[], isNpc = false): AbilityLearningContext {
  const stats = character.combatStats;
  const elementalAffinities = [
    ['金', stats.goldAffinityAptitude.tier], ['木', stats.woodAffinityAptitude.tier], ['水', stats.waterAffinityAptitude.tier],
    ['火', stats.fireAffinityAptitude.tier], ['土', stats.earthAffinityAptitude.tier], ['风', stats.windAffinityAptitude.tier], ['雷', stats.thunderAffinityAptitude.tier],
  ].filter(([, aptitude]) => Number(aptitude) >= 2).map(([element]) => element as string);
  return {
    enlightenmentTier: stats.enlightenment.tier,
    cultivationTier: stats.cultivationLevel.tier,
    spiritTier: stats.spirit.tier,
    learnedAbilityIds: skills.map(skill => skill.id),
    aptitudeTiers: [stats.cultivationAptitude.tier, stats.spiritAptitude.tier, stats.enlightenmentAptitude.tier,
      stats.strengthAptitude.tier, stats.agilityAptitude.tier, stats.constitutionAptitude.tier,
      stats.goldAffinityAptitude.tier, stats.woodAffinityAptitude.tier, stats.waterAffinityAptitude.tier,
      stats.fireAffinityAptitude.tier, stats.earthAffinityAptitude.tier, stats.windAffinityAptitude.tier, stats.thunderAffinityAptitude.tier],
    elementalAffinities,
    professionQualifications: skills.map(skill => ({ category: skill.category, tier: skill.tier, type: skill.type })),
    gender: character.gender,
    isNpc,
  };
}

export function buildTechniqueCapabilityContext(character: Character): TechniqueCapabilityContext {
  const stats = character.combatStats;
  // Older R1 saves and NPC fixtures may omit the separately persisted
  // enlightenment rank. The defined baseline rank is one; do not infer it
  // from enlightenment aptitude.
  const rawEnlightenmentTier = stats.enlightenment?.tier;
  return {
    cultivationTier: stats.cultivationLevel.tier,
    spiritTier: stats.spirit?.tier ?? 0,
    enlightenmentTier: Number.isInteger(rawEnlightenmentTier) && Number(rawEnlightenmentTier) >= 0
      ? Number(rawEnlightenmentTier) : 1,
  };
}

export function calculateAbilityTechniqueProgression(
  ability: AbilityRecord,
  character: Character,
  hours: number,
): { ability: AbilityRecord; result: TechniqueProgressionResult } {
  if (!isTechniqueProgressionCategory(ability.category)) throw new Error('TECHNIQUE_V2_PROGRESS_REQUIRED');
  const context = buildTechniqueCapabilityContext(character);
  const prepared = ability.progressionModelVersion === 2
    ? ability
    : { ...ability, ...migrateLegacyTechniqueForExplicitWrite({ ability: ability as TechniqueProgressionRecord, context }) } as AbilityRecord;
  const result = calculateTechniqueProgression({ ability: prepared as TechniqueProgressionRecord, context, hours });
  return { ability: prepared, result };
}

export function calculateAbilityTrainingProgression(
  ability: AbilityRecord,
  character: Character,
  hours: number,
): { ability: AbilityRecord; tier: number; proficiency: number; tierUps: number;
  techniqueResult?: TechniqueProgressionResult } {
  if (isTechniqueProgressionCategory(ability.category)) {
    const prepared = calculateAbilityTechniqueProgression(ability, character, hours);
    return { ability: prepared.ability, ...prepared.result, techniqueResult: prepared.result };
  }
  return { ability, ...addTrainingProficiency(ability, hours, character.combatStats.cultivationLevel.tier) };
}

export function getAbilityTierCap(category: AbilityCategory): number {
  return ABILITY_CATEGORY_CATALOG.find(entry => entry.id === category)?.maxTier ?? MAX_CULTIVATION_TIER;
}

export function validateAbilityLearning(
  ability: Pick<AbilityRecord, 'id' | 'category' | 'tier' | 'requiresCultivation' | 'prerequisiteAbilityIds'> & Partial<Pick<AbilityRecord, 'minimumAptitudeTier' | 'elementalAffinity' | 'minimumCultivationTier' | 'requiredProfessionCategory' | 'minimumProfessionTier' | 'minimumEnlightenmentTier' | 'subCategory' | 'qualityTier' | 'effectProfile' | 'progressionModelVersion' | 'potentialTier' | 'masteryRealm' | 'creditedUseCount' | 'uses' | 'templateId' | 'templateVersion' | 'effectMode' | 'effectScope'
    | 'femaleOnly' | 'dualCultivation' | 'femaleNpcOnly' | 'techniqueMetadataInvalid'>>,
  context: AbilityLearningContext,
): { ok: boolean; error?: string } {
  const isTechniqueV2 = isTechniqueProgressionCategory(ability.category) && ability.progressionModelVersion === 2;
  // Technique potential is not a minimum learning requirement. V2 definitions
  // use only an explicitly authored enlightenment gate; legacy V1 records retain
  // their historical tier-based gate through the compatibility adapter.
  const requiredEnlightenmentTier = ability.minimumEnlightenmentTier
    ?? (isTechniqueV2 ? 0 : ability.tier);
  if (!Number.isInteger(context.enlightenmentTier) || context.enlightenmentTier < requiredEnlightenmentTier) {
    return { ok: false, error: `悟性不足：学习该能力至少需要${requiredEnlightenmentTier}阶悟性。` };
  }
  if (!Number.isInteger(ability.tier) || ability.tier < 1 || ability.tier > getAbilityTierCap(ability.category)) {
    return { ok: false, error: '该能力当前运行等阶超出所属类别允许的范围。' };
  }
  const definitionTier = isTechniqueV2 ? ability.potentialTier : ability.tier;
  if (isTechniqueV2 && (!Number.isInteger(ability.potentialTier) || Number(ability.potentialTier) < 1
    || Number(ability.potentialTier) > getAbilityTierCap(ability.category)
    || ability.masteryRealm !== undefined && (!Number.isInteger(ability.masteryRealm) || ability.masteryRealm < 1 || ability.masteryRealm > 5)
    || ability.creditedUseCount !== undefined && (!Number.isInteger(ability.creditedUseCount) || ability.creditedUseCount < 0
      || Number(ability.creditedUseCount) > Number(ability.uses || 0)))) {
    return { ok: false, error: '功法潜力、境界熟练度或已计入使用次数数据无效。' };
  }
  if (ability.minimumCultivationTier !== undefined && (!Number.isInteger(ability.minimumCultivationTier) || ability.minimumCultivationTier < MIN_PROGRESSION_TIER || ability.minimumCultivationTier > MAX_CULTIVATION_TIER)) {
    return { ok: false, error: '能力最低修为门槛配置无效。' };
  }
  if (ability.minimumProfessionTier !== undefined && (!Number.isInteger(ability.minimumProfessionTier) || ability.minimumProfessionTier < MIN_PROGRESSION_TIER || ability.minimumProfessionTier > MAX_CULTIVATION_TIER)) {
    return { ok: false, error: '能力前置职业门槛配置无效。' };
  }
  const categoryDefinition = ABILITY_CATEGORY_CATALOG.find(entry => entry.id === ability.category);
  if (!categoryDefinition) return { ok: false, error: '能力类别不存在。' };
  if (isTechniqueProgressionCategory(ability.category)) {
    if (ability.techniqueMetadataInvalid === true
      || !isTechniqueRuntimeSupported(ability.category, String(ability.subCategory || ''), ability.effectProfile?.techniqueEffectKind)) {
      return { ok: false, error: '该功法子类别或模板结构尚无完整的确定性运行规则，不可学习或装备。' };
    }
    const isDualTechnique = ability.dualCultivation === true
      || ability.subCategory === '双修'
      || ability.effectProfile?.techniqueEffectKind === 'dualCultivation';
    const femaleOnly = ability.femaleOnly === true || isDualTechnique;
    const femaleNpcOnly = ability.femaleNpcOnly === true || isDualTechnique;
    const templateErrors = validateTechniqueDefinitionMetadata({
      category: ability.category, subCategory: String(ability.subCategory || ''),
      effectKind: ability.effectProfile?.techniqueEffectKind,
      templateId: ability.templateId, templateVersion: ability.templateVersion,
      effectMode: ability.effectMode, effectScope: ability.effectScope,
      femaleOnly, dualCultivation: isDualTechnique, femaleNpcOnly,
    });
    if (templateErrors.length) return { ok: false, error: templateErrors.join('；') };
    if (femaleOnly && !isFemaleGenderLabel(context.gender)) {
      return { ok: false, error: '该功法为女性专属，男性角色不能学习或修炼。' };
    }
    if (femaleNpcOnly && (context.isNpc !== true || !isFemaleGenderLabel(context.gender))) {
      return { ok: false, error: '该功法仅限女性 NPC 学习和修炼。' };
    }
  }
  if (ability.category === 'secret_art' && ['增强资质', '爆发绝招'].includes(String(ability.subCategory))
    && (!(Number.isInteger(definitionTier) && Number(definitionTier) >= 7) || !(Number.isInteger(ability.qualityTier) && Number(ability.qualityTier) >= 4))) {
    return { ok: false, error: '增强资质与爆发绝招属于高阶稀有秘术，必须达到七阶及以上且品质为紫色或更高。' };
  }
  const minimumCultivationTier = Math.max(
    categoryDefinition.requiresCultivation || ability.requiresCultivation
      ? (isTechniqueV2 ? 1 : ability.tier) : 0,
    ability.minimumCultivationTier || 0,
  );
  if (minimumCultivationTier > 0 && (!Number.isInteger(context.cultivationTier) || context.cultivationTier < minimumCultivationTier)) {
    return { ok: false, error: `修为不足：该能力要求至少${minimumCultivationTier}阶修为。` };
  }
  if (ability.requiredProfessionCategory) {
    const requiredTier = Math.max(1, ability.minimumProfessionTier || 1);
    const requiredCategory = ABILITY_CATEGORY_CATALOG.find(row => row.id === ability.requiredProfessionCategory);
    if (!requiredCategory || !(context.professionQualifications || []).some(row => row.category === ability.requiredProfessionCategory
      && Number.isInteger(row.tier) && row.tier >= requiredTier && row.tier <= requiredCategory.maxTier
      && row.type === (row.category === 'life_profession' ? SkillType.LIFE : SkillType.CULTIVATION)
      && (!requiredCategory.requiresCultivation || (Number.isInteger(context.cultivationTier) && context.cultivationTier >= row.tier)))) {
      return { ok: false, error: `缺少前置职业资格：需要有效的 ${ability.requiredProfessionCategory} 至少 ${requiredTier} 阶。` };
    }
  }
  const minimumAptitudeTier = ability.minimumAptitudeTier ?? 1;
  if (!Number.isInteger(minimumAptitudeTier) || minimumAptitudeTier < MIN_APTITUDE_TIER || minimumAptitudeTier > MAX_APTITUDE_TIER) return { ok: false, error: '能力最低资质门槛配置无效。' };
  if (minimumAptitudeTier > 1 && !(context.aptitudeTiers || []).some(tier => Number.isInteger(tier) && tier >= minimumAptitudeTier)) {
    return { ok: false, error: `资质不足：至少需要一项 ${minimumAptitudeTier} 阶资质。` };
  }
  const requiredElements = ability.elementalAffinity || [];
  if (requiredElements.length && !requiredElements.some(element => (context.elementalAffinities || []).includes(element))) {
    return { ok: false, error: `元素属性不匹配：该能力要求 ${requiredElements.join('、')} 属性。` };
  }
  const missing = ability.prerequisiteAbilityIds.filter(id => !context.learnedAbilityIds.includes(id));
  if (missing.length) return { ok: false, error: `缺少前置能力：${missing.join('、')}。` };
  return { ok: true };
}

export function addTrainingProficiency(
  ability: Pick<AbilityRecord, 'category' | 'tier' | 'proficiency' | 'requiresCultivation'>,
  hours: number,
  cultivationTier: number,
): { tier: number; proficiency: number; tierUps: number } {
  if (!Number.isInteger(hours) || hours < 1 || hours > 24) throw new Error('单次训练时间必须为 1 至 24 小时。');
  if (!Number.isInteger(ability.tier) || ability.tier < 1 || ability.tier > getAbilityTierCap(ability.category)
      || !Number.isFinite(ability.proficiency) || ability.proficiency < 0 || ability.proficiency > 100
      || !Number.isInteger(cultivationTier) || cultivationTier < 0) {
    throw new Error('技能等级、熟练度或角色修为状态无效，已拒绝训练。');
  }
  const categoryDefinition = ABILITY_CATEGORY_CATALOG.find(entry => entry.id === ability.category);
  if (!categoryDefinition) throw new Error('技能类别不存在，无法训练。');
  const cap = categoryDefinition.maxTier;
  const intrinsicallyRequiresCultivation = categoryDefinition.requiresCultivation;
  const requiresCultivation = ability.requiresCultivation || intrinsicallyRequiresCultivation;
  if (requiresCultivation && cultivationTier < ability.tier) throw new Error('当前修为不足以支撑该能力等阶，不能继续训练。');
  const effectiveCap = !requiresCultivation ? cap : Math.min(cap, Math.max(0, Number.isInteger(cultivationTier) ? cultivationTier : 0));
  let tier = Math.max(1, Math.min(cap, Math.floor(ability.tier)));
  let proficiency = Math.max(0, Math.min(100, ability.proficiency)) + hours;
  let tierUps = 0;
  while (proficiency >= 100 && tier < effectiveCap) {
    proficiency -= 100;
    tier += 1;
    tierUps += 1;
  }
  if (tier >= effectiveCap && proficiency >= 100) proficiency = 100;
  return { tier, proficiency: Math.min(100, proficiency), tierUps };
}

export function validateAbilityUse(input: {
  ability: Pick<AbilityRecord, 'category' | 'subCategory' | 'effectProfile' | 'slotIndex' | 'resourceCost' | 'cooldownHours' | 'lastUsedAtHours'>;
  currentEnergy: number;
  nowHours: number;
}): { ok: boolean; error?: string } {
  if (isTechniqueAttackCategory(input.ability.category, input.ability.subCategory, input.ability.effectProfile) && !(Number.isInteger(input.ability.slotIndex) && input.ability.slotIndex! >= 1 && input.ability.slotIndex! <= 5)) {
    return { ok: false, error: '战斗技能必须先配置到技能栏 1-5 才能施展。' };
  }
  if (!Number.isFinite(input.nowHours) || input.nowHours < 0
      || !Number.isFinite(input.ability.resourceCost) || input.ability.resourceCost < 0
      || !Number.isFinite(input.ability.cooldownHours) || input.ability.cooldownHours < 0
      || (input.ability.lastUsedAtHours !== undefined && (!Number.isFinite(input.ability.lastUsedAtHours) || input.ability.lastUsedAtHours < 0))) {
    return { ok: false, error: '技能资源、冷却或游戏时间数据无效。' };
  }
  if (!Number.isFinite(input.currentEnergy) || input.currentEnergy < 0 || input.currentEnergy < input.ability.resourceCost) {
    return { ok: false, error: '技能能量不足。' };
  }
  if (input.ability.lastUsedAtHours !== undefined && input.nowHours - input.ability.lastUsedAtHours < input.ability.cooldownHours) {
    const remaining = input.ability.cooldownHours - (input.nowHours - input.ability.lastUsedAtHours);
    return { ok: false, error: `技能冷却中，还需 ${Math.ceil(remaining)} 小时。` };
  }
  return { ok: true };
}

export function validateAbilitySlot(abilities: readonly AbilityRecord[], abilityId: string, slotIndex: number | null): { ok: boolean; error?: string } {
  const ability = abilities.find(entry => entry.id === abilityId);
  if (!ability) return { ok: false, error: '找不到指定能力。' };
  if (slotIndex === null) return { ok: true };
  if (!Number.isInteger(slotIndex) || slotIndex < 1 || slotIndex > 5) return { ok: false, error: '技能栏位必须为 1 至 5。' };
  if (!isTechniqueAttackCategory(ability.category, ability.subCategory, ability.effectProfile)) return { ok: false, error: '只有攻击型战斗能力可以占用战斗技能栏。' };
  if (abilities.some(entry => entry.id !== abilityId && entry.slotIndex === slotIndex)) return { ok: false, error: `技能栏 ${slotIndex} 已有其他战斗技能。` };
  return { ok: true };
}
