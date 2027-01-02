import type { Faction } from '../types';
import type { Item } from '../types';
import { MAX_APTITUDE_TIER, MAX_ITEM_RARITY_TIER, MAX_ITEM_TIER, MIN_APTITUDE_TIER, MIN_ITEM_RARITY_TIER, MIN_ITEM_TIER, MIN_PROGRESSION_TIER } from './numericRulePack';
import { ItemCategory, ItemType } from '../types';
import type { FactionLearningOffer } from './v213ModelExtensions';
import type { FactionLibraryOffer } from './v215ModelExtensions';
import { ABILITY_CATEGORY_CATALOG, ELEMENTAL_AFFINITIES } from './abilityCatalog';
import { assertWorldTextAllowed } from './worldContentPolicy';
import { createTechniqueEffectProfile, validateTechniqueEffectProfile } from './techniqueRules';

export function createDefaultFactionLibraryOffers(input: { idPrefix: string; learningOffers: readonly FactionLearningOffer[] }): FactionLibraryOffer[] {
  const partialReference = input.learningOffers.find(offer => !!offer
    && (offer.definitionId === undefined) !== (offer.definitionVersion === undefined));
  if (partialReference) throw new Error(`FACTION_LIBRARY_TECHNIQUE_REFERENCE_PARTIAL:${partialReference.id}`);
  return input.learningOffers.filter(offer => offer && typeof offer.id === 'string' && typeof offer.abilityId === 'string'
    && Number.isInteger(offer.tier) && offer.tier >= MIN_ITEM_TIER && offer.tier <= MAX_ITEM_TIER
    && Number.isInteger(offer.qualityTier) && offer.qualityTier >= MIN_ITEM_RARITY_TIER && offer.qualityTier <= MAX_ITEM_RARITY_TIER
    && Number.isSafeInteger(offer.tuition) && offer.tuition >= 0).map(offer => ({
    id: `${input.idPrefix}:library:${offer.id}`,
    sourceOfferId: offer.id,
    abilityId: offer.abilityId,
    ...(offer.definitionId !== undefined && offer.definitionVersion !== undefined
      ? { definitionId: offer.definitionId, definitionVersion: offer.definitionVersion } : {}),
    name: offer.name,
    // Canonical library references are immutable snapshots: do not decorate or rewrite
    // the description that is later verified against definitionId/definitionVersion.
    description: offer.definitionId ? offer.description : `${offer.description}（典籍副本，可重复购买研修）`,
    category: offer.category,
    subCategory: offer.subCategory,
    tier: offer.tier,
    qualityTier: offer.qualityTier,
    price: Math.min(Number.MAX_SAFE_INTEGER, Math.max(100, offer.tuition > 0 ? offer.tuition * 2 : offer.tier * offer.qualityTier * 100)),
    stockRemaining: null,
    requiresCultivation: offer.requiresCultivation,
    minimumCultivationTier: offer.minimumCultivationTier,
    requiredProfessionCategory: offer.requiredProfessionCategory,
    minimumProfessionTier: offer.minimumProfessionTier,
    resourceCost: offer.resourceCost,
    cooldownHours: offer.cooldownHours,
    damageMode: offer.damageMode,
    elementalAffinity: offer.elementalAffinity,
    minimumAptitudeTier: offer.minimumAptitudeTier,
    prerequisiteAbilityIds: offer.prerequisiteAbilityIds ? [...offer.prerequisiteAbilityIds] : undefined,
    effectProfile: offer.effectProfile ? { ...offer.effectProfile } : undefined,
    templateId: offer.templateId,
    templateVersion: offer.templateVersion,
    effectMode: offer.effectMode,
    effectScope: offer.effectScope,
    femaleOnly: offer.femaleOnly,
    dualCultivation: offer.dualCultivation,
    femaleNpcOnly: offer.femaleNpcOnly,
    minimumEnlightenmentTier: offer.minimumEnlightenmentTier,
    requiresMembership: true,
  }));
}

/** Resolve a library listing to one exact tiered catalog OfferId; ambiguous legacy rows fail closed. */
export function resolveFactionLibrarySourceOffer(
  book: Pick<FactionLibraryOffer, 'sourceOfferId' | 'abilityId' | 'name' | 'category' | 'subCategory' | 'tier' | 'qualityTier'>,
  offers: readonly FactionLearningOffer[],
): FactionLearningOffer | null {
  if (book.sourceOfferId) {
    const exact = offers.find(offer => offer.id === book.sourceOfferId && offer.abilityId === book.abilityId);
    return exact || null;
  }
  const candidates = offers.filter(offer => offer.abilityId === book.abilityId);
  if (candidates.length === 1) return candidates[0];
  const exactLegacy = candidates.filter(offer => offer.name === book.name && offer.category === book.category
    && offer.subCategory === book.subCategory && offer.tier === book.tier && offer.qualityTier === book.qualityTier);
  return exactLegacy.length === 1 ? exactLegacy[0] : null;
}

export function validateFactionLibraryOffer(offer: FactionLibraryOffer): string[] {
  if (!offer || typeof offer !== 'object' || Array.isArray(offer)) return ['典籍商品数据结构无效。'];
  const errors: string[] = [];
  if (typeof offer.id !== 'string' || !offer.id.trim() || typeof offer.abilityId !== 'string' || !offer.abilityId.trim()) return ['典籍商品 ID 不能为空或格式无效。'];
  if (typeof offer.name !== 'string' || !offer.name.trim() || typeof offer.description !== 'string' || !offer.description.trim()) return ['典籍名称与说明不能为空。'];
  const category = ABILITY_CATEGORY_CATALOG.find(entry => entry.id === offer.category);
  if (!category || !category.subCategories.includes(offer.subCategory)) errors.push('典籍能力分类或子分类无效。');
  if (!Number.isSafeInteger(offer.price) || offer.price < 0) errors.push('典籍售价必须为非负安全整数。');
  if (offer.stockRemaining !== null && (!Number.isSafeInteger(offer.stockRemaining) || offer.stockRemaining < 0)) errors.push('典籍库存必须为非负安全整数或无限库存。');
  if (!offer.id.trim() || !offer.abilityId.trim()) errors.push('典籍商品 ID 不能为空。');
  if (offer.sourceOfferId !== undefined && (typeof offer.sourceOfferId !== 'string' || !offer.sourceOfferId.trim() || offer.sourceOfferId.length > 180)) errors.push('典籍来源 OfferId 无效。');
  if ((offer.definitionId === undefined) !== (offer.definitionVersion === undefined)
    || offer.definitionId !== undefined && (typeof offer.definitionId !== 'string'
      || !/^[a-zA-Z0-9:_-]{8,180}$/.test(offer.definitionId))
    || offer.definitionVersion !== undefined && (!Number.isSafeInteger(offer.definitionVersion) || Number(offer.definitionVersion) < 1)) {
    errors.push('典籍对应的功法库定义引用 ID/版本无效。');
  }
  if (!Number.isInteger(offer.tier) || offer.tier < MIN_ITEM_TIER || offer.tier > (category?.maxTier ?? MAX_ITEM_TIER)) errors.push('典籍等阶超出能力类别上限。');
  if (!Number.isInteger(offer.qualityTier) || offer.qualityTier < MIN_ITEM_RARITY_TIER || offer.qualityTier > MAX_ITEM_RARITY_TIER) errors.push('典籍品质必须为一至五阶。');
  try { assertWorldTextAllowed(offer.name, '典籍名称'); assertWorldTextAllowed(offer.description, '典籍说明'); }
  catch (error) { errors.push(error instanceof Error ? error.message : '典籍内容违反世界规则。'); }
  if (typeof offer.requiresCultivation !== 'boolean') errors.push('典籍修为要求标记无效。');
  if (offer.minimumCultivationTier !== undefined && (!Number.isInteger(offer.minimumCultivationTier) || offer.minimumCultivationTier < MIN_PROGRESSION_TIER || offer.minimumCultivationTier > MAX_ITEM_TIER)) errors.push('典籍最低修为门槛必须为一至十二阶。');
  if (offer.requiredProfessionCategory !== undefined && !ABILITY_CATEGORY_CATALOG.some(entry => entry.id === offer.requiredProfessionCategory)) errors.push('典籍前置职业类别无效。');
  if (offer.minimumProfessionTier !== undefined && (!Number.isInteger(offer.minimumProfessionTier) || offer.minimumProfessionTier < MIN_PROGRESSION_TIER
    || offer.minimumProfessionTier > (ABILITY_CATEGORY_CATALOG.find(entry => entry.id === offer.requiredProfessionCategory)?.maxTier ?? 12))) errors.push('典籍前置职业等阶必须在所属类别上限内。');
  if (offer.minimumProfessionTier !== undefined && offer.requiredProfessionCategory === undefined) errors.push('设置典籍前置职业等阶时必须指定前置职业类别。')
  if (offer.resourceCost !== undefined && (!Number.isFinite(offer.resourceCost) || offer.resourceCost < 0 || offer.resourceCost > 1_000_000)) errors.push('典籍资源消耗必须为非负安全整数。');
  if (offer.cooldownHours !== undefined && (!Number.isFinite(offer.cooldownHours) || offer.cooldownHours < 0 || offer.cooldownHours > 8_760)) errors.push('典籍冷却时间必须为非负安全整数。');
  if (offer.minimumAptitudeTier !== undefined && (!Number.isInteger(offer.minimumAptitudeTier) || offer.minimumAptitudeTier < MIN_APTITUDE_TIER || offer.minimumAptitudeTier > MAX_APTITUDE_TIER)) errors.push('典籍最低资质要求必须为一至五阶。');
  if (offer.elementalAffinity !== undefined && (!Array.isArray(offer.elementalAffinity) || offer.elementalAffinity.some(value => !ELEMENTAL_AFFINITIES.includes(value as typeof ELEMENTAL_AFFINITIES[number])))) errors.push('典籍元素属性只能是金、木、水、火、土、风、雷。');
  if (offer.prerequisiteAbilityIds && (!Array.isArray(offer.prerequisiteAbilityIds) || offer.prerequisiteAbilityIds.length > 32
    || offer.prerequisiteAbilityIds.some(value => typeof value !== 'string' || !value.trim() || value.length > 160)
    || new Set(offer.prerequisiteAbilityIds).size !== offer.prerequisiteAbilityIds.length)) errors.push('典籍前置能力列表无效。');
  if (offer.effectProfile !== undefined) {
    if (!offer.effectProfile || typeof offer.effectProfile !== 'object' || Array.isArray(offer.effectProfile) || Object.keys(offer.effectProfile).length > 40
      || Object.entries(offer.effectProfile).some(([key, value]) => !/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)
        || !(typeof value === 'boolean' || typeof value === 'string' && value.length <= 120
          || typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1_000_000))) {
      errors.push('典籍效果配置无效。');
    }
  }
  if (offer.effectProfile !== undefined) errors.push(...validateTechniqueEffectProfile(offer.category, offer.subCategory, offer.effectProfile));
  if (offer.category === 'secret_art' && ['增强资质', '爆发绝招'].includes(offer.subCategory)
    && (offer.tier < 7 || offer.qualityTier < 4)) errors.push('增强资质与爆发绝招属于高阶稀有秘术，必须七阶及以上且品质紫色及以上。');
  if (offer.category === 'secret_art' && offer.subCategory === '延寿'
    && !(typeof offer.effectProfile?.lifespanBonusDays === 'number' && Number.isInteger(offer.effectProfile.lifespanBonusDays)
      && offer.effectProfile.lifespanBonusDays >= 1 && offer.effectProfile.lifespanBonusDays <= 36_500)) {
    errors.push('延寿绝学必须设置一至 36500 天的延寿效果。');
  }
  if ((offer.category === 'technique' && offer.subCategory === '杀法')
    || (offer.category === 'combat' && ['兵器', '徒手', '元素攻防', '能量攻防'].includes(offer.subCategory))) {
    if (!offer.damageMode) errors.push('攻击类典籍必须注明物理、能量或双重攻击模式。');
  }
  return errors;
}

function categoryRequiresCultivation(category: FactionLibraryOffer['category']): boolean {
  return !!ABILITY_CATEGORY_CATALOG.find(row => row.id === category)?.requiresCultivation;
}

function itemTypeForCategory(category: FactionLibraryOffer['category']): ItemType {
  switch (category) {
    case 'life_profession':
    case 'cultivation_profession': return ItemType.PROFESSION_BOOK;
    case 'combat': return ItemType.SKILL_BOOK;
    case 'technique': return ItemType.TECHNIQUE_BOOK;
    case 'spirit_technique': return ItemType.SPIRIT_BOOK;
    case 'secret_art': return ItemType.ULTIMATE_SKILL_BOOK;
  }
}

export function buildFactionLibraryBook(input: { offer: FactionLibraryOffer; purchaseId: string; factionId?: string }): Item {
  const errors = validateFactionLibraryOffer(input.offer);
  if (errors.length) throw new Error(errors.join('；'));
  if (!/^[a-zA-Z0-9:_-]{8,160}$/.test(input.purchaseId)) throw new Error('典籍购买编号格式无效。');
  return {
    id: `faction-book:${input.purchaseId}`,
    name: assertWorldTextAllowed(input.offer.name, '典籍物品名称'),
    description: assertWorldTextAllowed(input.offer.description, '典籍物品说明'),
    category: ItemCategory.BOOK,
    type: itemTypeForCategory(input.offer.category),
    grade: { name: `${input.offer.tier}阶品质${input.offer.qualityTier}`, tier: input.offer.tier, rarityTier: input.offer.qualityTier },
    stats: {},
    value: input.offer.price,
    // Ownership and trade remain independent from the ability's use restriction.
    femaleOnly: input.offer.femaleOnly === true,
    effects: { abilityDefinition: {
      id: input.offer.abilityId, name: input.offer.name, description: input.offer.description,
      category: input.offer.category, subCategory: input.offer.subCategory,
      potentialTier: input.offer.tier,
      qualityTier: input.offer.qualityTier,
      ...(input.offer.definitionId ? { definitionId: input.offer.definitionId, definitionVersion: input.offer.definitionVersion } : {}),
      ...(input.offer.minimumEnlightenmentTier !== undefined ? { minimumEnlightenmentTier: input.offer.minimumEnlightenmentTier } : {}),
      ...(input.offer.templateId ? { templateId: input.offer.templateId, templateVersion: input.offer.templateVersion } : {}),
      ...(input.offer.effectMode ? { effectMode: input.offer.effectMode } : {}),
      ...(input.offer.effectScope ? { effectScope: input.offer.effectScope } : {}),
      ...(input.offer.femaleOnly !== undefined ? { femaleOnly: input.offer.femaleOnly } : {}),
      ...(input.offer.dualCultivation !== undefined ? { dualCultivation: input.offer.dualCultivation } : {}),
      ...(input.offer.femaleNpcOnly !== undefined ? { femaleNpcOnly: input.offer.femaleNpcOnly } : {}),
      resourceCost: input.offer.resourceCost ?? Math.max(1, input.offer.tier + input.offer.qualityTier - 1),
      cooldownHours: input.offer.cooldownHours ?? 0,
      requiresCultivation: !!categoryRequiresCultivation(input.offer.category) || input.offer.requiresCultivation,
      prerequisiteAbilityIds: input.offer.prerequisiteAbilityIds || [],
      effectProfile: {
        ...(['technique', 'spirit_technique', 'secret_art'].includes(input.offer.category)
          ? createTechniqueEffectProfile({
            category: input.offer.category, subCategory: input.offer.subCategory,
            tier: input.offer.tier, qualityTier: input.offer.qualityTier,
            techniqueEffectKind: typeof input.offer.effectProfile?.techniqueEffectKind === 'string'
              ? input.offer.effectProfile.techniqueEffectKind as import('./techniqueRules').TechniqueEffectKind : undefined,
            dualCultivation: input.offer.dualCultivation === true,
            combatChannel: typeof input.offer.effectProfile?.combatChannel === 'string'
              ? input.offer.effectProfile.combatChannel : undefined,
            physicalRatio: typeof input.offer.effectProfile?.physicalRatio === 'number'
              ? input.offer.effectProfile.physicalRatio : undefined,
            energyRatio: typeof input.offer.effectProfile?.energyRatio === 'number'
              ? input.offer.effectProfile.energyRatio : undefined,
          }) : {}),
        ...(input.offer.effectProfile || {}),
      },
      ...(input.offer.damageMode ? { damageMode: input.offer.damageMode } : {}),
      ...(input.offer.elementalAffinity ? { elementalAffinity: input.offer.elementalAffinity } : {}),
      ...(input.offer.minimumAptitudeTier !== undefined ? { minimumAptitudeTier: input.offer.minimumAptitudeTier } : {}),
      ...(input.offer.minimumCultivationTier !== undefined ? { minimumCultivationTier: input.offer.minimumCultivationTier } : {}),
      ...(input.offer.requiredProfessionCategory ? { requiredProfessionCategory: input.offer.requiredProfessionCategory } : {}),
      ...(input.offer.minimumProfessionTier !== undefined ? { minimumProfessionTier: input.offer.minimumProfessionTier } : {}),
    }, factionLibrary: { offerId: input.offer.id, sourceOfferId: input.offer.sourceOfferId || input.offer.id, price: input.offer.price, ...(input.factionId ? { factionId: input.factionId } : {}) } },
  };
}

export function planFactionLibraryPurchase(input: {
  offer: FactionLibraryOffer;
  characterCurrency: number;
  factionCurrency: number;
  isMember: boolean;
}): { ok: true; characterCurrencyAfter: number; factionCurrencyAfter: number; stockAfter: number | null } | { ok: false; reason: string } {
  const errors = validateFactionLibraryOffer(input.offer);
  if (errors.length) return { ok: false, reason: errors.join('；') };
  if (input.offer.requiresMembership !== false && !input.isMember) return { ok: false, reason: '需要先加入该组织才能进入内部功法阁。' };
  if (!Number.isSafeInteger(input.characterCurrency) || input.characterCurrency < 0
    || !Number.isSafeInteger(input.factionCurrency) || input.factionCurrency < 0) return { ok: false, reason: '买卖双方资金账户无效。' };
  if (input.offer.stockRemaining !== null && input.offer.stockRemaining <= 0) return { ok: false, reason: '该典籍当前库存不足。' };
  if (input.characterCurrency < input.offer.price) return { ok: false, reason: '角色资金不足。' };
  if (!Number.isSafeInteger(input.factionCurrency + input.offer.price)) return { ok: false, reason: '组织入账后超出安全资金范围。' };
  return { ok: true, characterCurrencyAfter: input.characterCurrency - input.offer.price,
    factionCurrencyAfter: input.factionCurrency + input.offer.price,
    stockAfter: input.offer.stockRemaining === null ? null : input.offer.stockRemaining - 1 };
}
