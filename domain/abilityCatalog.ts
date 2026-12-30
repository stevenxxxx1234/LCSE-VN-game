import { MAX_CULTIVATION_TIER, MAX_ITEM_RARITY_TIER, MIN_ITEM_RARITY_TIER, MIN_PROGRESSION_TIER } from './numericRulePack';
import { ItemType, SkillType, type Item, type Skill } from '../types';
import { assertWorldTextAllowed } from './worldContentPolicy';
import { createTechniqueEffectProfile, validateTechniqueEffectProfile, type TechniqueEffectKind } from './techniqueRules';
import { appendLearningSource, compareAbilityMastery, createLearningSourceRecord, normalizeLearningSources, type LearningSourceRecord } from './learningSourceRules';
import { migrateLegacyTechniqueForExplicitWrite, isTechniqueProgressionCategory, resolveTechniqueRuntimeState, type TechniqueCapabilityContext } from './techniqueProgressionRules';
import {
  resolveTechniqueDefinitionMetadata, validateTechniqueDefinitionMetadata,
  type TechniqueEffectMode, type TechniqueEffectScope,
} from './techniqueTemplateRules';

export type AbilityCategory =
  | 'life_profession'
  | 'combat'
  | 'cultivation_profession'
  | 'technique'
  | 'spirit_technique'
  | 'secret_art';

export interface AbilityCategoryDefinition {
  id: AbilityCategory;
  label: string;
  group: '生活技能' | '战斗技能' | '修行技能';
  subCategories: readonly string[];
  maxTier: number;
  requiresCultivation: boolean;
}

export const ABILITY_CATEGORY_CATALOG: readonly AbilityCategoryDefinition[] = Object.freeze([
  {
    id: 'life_profession', label: '生活/职业技能', group: '生活技能', maxTier: 9, requiresCultivation: false,
    subCategories: ['制造与工艺', '烹饪与营养', '商业与贸易', '经营与管理', '医疗与护理', '学术与教育', '社交与表演', '建筑与维修', '法律服务', '金融投资', '计算机与信息技术', '物流与供应链'],
  },
  {
    id: 'combat', label: '战斗技能', group: '战斗技能', maxTier: 12, requiresCultivation: false,
    subCategories: ['兵器', '徒手', '身法', '防御', '元素攻防', '能量攻防', '精神攻防', '治疗与支援', '控制与反制'],
  },
  {
    id: 'cultivation_profession', label: '修行职业技能', group: '修行技能', maxTier: 12, requiresCultivation: true,
    subCategories: ['药剂研发', '装备制造', '能量阵列设计', '能量编码设计', '植物科学', '医学研究', '材料鉴定', '营养膳食', '机甲设计', '舰队指挥', '宇宙飞舰设计'],
  },
  {
    id: 'technique', label: '功法', group: '修行技能', maxTier: 12, requiresCultivation: true,
    subCategories: ['主修心法', '辅助功法', '身法', '防御', '杀法'],
  },
  {
    id: 'spirit_technique', label: '精神功法', group: '修行技能', maxTier: 12, requiresCultivation: true,
    subCategories: ['精神修炼', '精神攻击', '精神防御', '元素能量防御', '探查与屏蔽探查'],
  },
  {
    id: 'secret_art', label: '绝学/密术', group: '修行技能', maxTier: 12, requiresCultivation: true,
    subCategories: ['增幅秘术', '遁法秘术', '延寿', '双修', '悟性秘术', '增强资质', '爆发绝招'],
  },
]);

export const ELEMENTAL_AFFINITIES = ['金', '木', '水', '火', '土', '风', '雷'] as const;
export type ElementalAffinity = typeof ELEMENTAL_AFFINITIES[number];
export type AbilityDamageMode = 'physical' | 'energy' | 'dual';

export interface AbilityRecord extends Skill {
  category: AbilityCategory;
  subCategory: string;
  qualityTier: number;
  proficiency: number;
  source: '书籍' | '传授' | '自创' | '悟道' | '初始' | '势力课程' | '势力传承' | '商店研修' | '遗迹研修';
  sourceBookIds: string[];
  learnedAtHours: number;
  lastUsedAtHours?: number;
  cooldownHours: number;
  resourceCost: number;
  slotIndex: number | null;
  uses: number;
  requiresCultivation: boolean;
  prerequisiteAbilityIds: string[];
  effectProfile: Record<string, number | string | boolean>;
  /** Canonical technique effect-kind projection used by immutable definition reference validation. */
  techniqueEffectKind?: TechniqueEffectKind;
  taughtByCharacterId?: string;
  sourceFactionId?: string;
  damageMode?: AbilityDamageMode;
  elementalAffinity?: ElementalAffinity[];
  minimumAptitudeTier?: number;
  minimumCultivationTier?: number;
  requiredProfessionCategory?: AbilityCategory;
  minimumProfessionTier?: number;
  /** Full provenance; `source` remains as a legacy display projection. */
  learningSources?: LearningSourceRecord[];
  /** V2 separates the book/manual potential from the rank actually attained through practice. */
  progressionModelVersion?: 2;
  potentialTier?: number;
  masteryRealm?: 1 | 2 | 3 | 4 | 5;
  /** Successful active uses already credited to progression; never inferred from historic uses on read. */
  creditedUseCount?: number;
  minimumEnlightenmentTier?: number;
  /** Immutable reference to the canonical technique definition used when this ability was acquired. */
  definitionId?: string;
  definitionVersion?: number;
  /** Versioned category/mode/scope contract; absent legacy data is resolved by its canonical template. */
  templateId?: string;
  templateVersion?: number;
  effectMode?: TechniqueEffectMode;
  effectScope?: TechniqueEffectScope;
  /** Distinguishes explicit template mode from a compatibility projection for pre-template saves. */
  techniqueModeOrigin?: 'explicit-template' | 'legacy-default';
  femaleOnly?: boolean;
  dualCultivation?: boolean;
  femaleNpcOnly?: boolean;
  /** Invalid/unsupported saved schema metadata is preserved as an inert, fail-closed record. */
  techniqueMetadataInvalid?: boolean;
}

export interface ResolvedBookAbility {
  id: string;
  name: string;
  description: string;
  category: AbilityCategory;
  subCategory: string;
  bookTier: number;
  qualityTier: number;
  resourceCost: number;
  cooldownHours: number;
  requiresCultivation: boolean;
  prerequisiteAbilityIds: string[];
  effectProfile: Record<string, number | string | boolean>;
  damageMode?: AbilityDamageMode;
  elementalAffinity?: ElementalAffinity[];
  minimumAptitudeTier?: number;
  minimumCultivationTier?: number;
  requiredProfessionCategory?: AbilityCategory;
  minimumProfessionTier?: number;
  minimumEnlightenmentTier?: number;
  definitionId?: string;
  definitionVersion?: number;
  templateId?: string;
  templateVersion?: number;
  effectMode?: TechniqueEffectMode;
  effectScope?: TechniqueEffectScope;
  femaleOnly?: boolean;
  dualCultivation?: boolean;
  femaleNpcOnly?: boolean;
}

const DEFAULT_CATEGORY_BY_BOOK: Readonly<Partial<Record<ItemType, AbilityCategory>>> = Object.freeze({
  [ItemType.SKILL_BOOK]: 'combat',
  [ItemType.PROFESSION_BOOK]: 'life_profession',
  [ItemType.TECHNIQUE_BOOK]: 'technique',
  [ItemType.SPIRIT_BOOK]: 'spirit_technique',
  [ItemType.ULTIMATE_SKILL_BOOK]: 'secret_art',
});

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function safeText(value: unknown, fallback: string, limit = 1000): string {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, limit) : fallback;
}

function safeTier(value: unknown, fallback: number, max: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max ? value : fallback;
}

function safeNonNegative(value: unknown, fallback: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(max, value) : fallback;
}

function slugify(value: string): string {
  const normalized = value.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '-').replace(/^-+|-+$/g, '');
  return normalized.slice(0, 80) || 'unnamed';
}

const LEGACY_SUBCATEGORY_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  '炼丹': '药剂研发', '炼器': '装备制造', '阵法': '能量阵列设计', '制符': '能量编码设计', '符号工程': '能量编码设计',
  '灵植': '植物科学', '灵医': '医学研究', '鉴宝': '材料鉴定', '灵膳': '营养膳食',
});

function normalizeAbilitySubCategory(category: AbilityCategory, rawValue: unknown): string | null {
  const definition = ABILITY_CATEGORY_CATALOG.find(entry => entry.id === category)!;
  if (typeof rawValue !== 'string' || !rawValue.trim()) return definition.subCategories[0];
  const raw = rawValue.trim();
  try { assertWorldTextAllowed(raw, '技能/功法子分类'); } catch { return null; }
  const aliased = LEGACY_SUBCATEGORY_ALIASES[raw] || raw;
  return definition.subCategories.includes(aliased) ? aliased : null;
}

export function isAbilityBook(item: Item): boolean {
  return Object.prototype.hasOwnProperty.call(DEFAULT_CATEGORY_BY_BOOK, item.type);
}

export function resolveBookAbility(item: Item): ResolvedBookAbility {
  if (!isAbilityBook(item)) throw new Error('该物品不是可研修的技能或功法书籍。');
  const effects = asRecord(item.effects);
  const supplied = asRecord(effects.abilityDefinition ?? effects.ability);
  const allowedCategories = new Set(ABILITY_CATEGORY_CATALOG.map(category => category.id));
  const proposedCategory = supplied.category ?? effects.abilityCategory;
  if (typeof proposedCategory === 'string' && !allowedCategories.has(proposedCategory as AbilityCategory)) {
    assertWorldTextAllowed(proposedCategory, '技能/功法分类');
    throw new Error(`技能/功法分类未被当前规则允许：${proposedCategory}。`);
  }
  const defaultCategory = DEFAULT_CATEGORY_BY_BOOK[item.type]!;
  const category = typeof proposedCategory === 'string' && allowedCategories.has(proposedCategory as AbilityCategory)
    ? proposedCategory as AbilityCategory : defaultCategory;
  const categoryDefinition = ABILITY_CATEGORY_CATALOG.find(entry => entry.id === category)!;
  const rawBookTier = item.grade?.tier;
  if (!Number.isInteger(rawBookTier) || rawBookTier! < MIN_PROGRESSION_TIER || rawBookTier! > MAX_CULTIVATION_TIER) {
    throw new Error('技能/功法书籍等阶必须是 1 至 12 阶的有效整数。');
  }
  const bookTier = rawBookTier!;
  if (category === 'life_profession' && bookTier > 9) throw new Error('生活/职业技能最高为九阶，九阶以上书籍不能归入此类别。');
  const name = assertWorldTextAllowed(safeText(supplied.name ?? effects.abilityName ?? effects.skillName, item.name.replace(/(技能书|秘籍|功法书|精神修炼书|密术)$/u, '').trim() || item.name, 100), '技能/功法名称');
  const description = assertWorldTextAllowed(safeText(supplied.description ?? effects.abilityDescription, item.description, 2000), '技能/功法说明');
  const rawSubCategory = supplied.subCategory ?? effects.abilitySubCategory;
  const proposedSubCategory = safeText(rawSubCategory, categoryDefinition.subCategories[0], 80);
  const normalizedSubCategory = normalizeAbilitySubCategory(category, proposedSubCategory);
  if (!normalizedSubCategory) throw new Error(`该技能/功法子分类未被当前目录允许：${proposedSubCategory}。`);
  const subCategory = normalizedSubCategory;
  const damageModeValue = supplied.damageMode ?? effects.damageMode;
  const requiresDamageMode = (category === 'technique' && subCategory === '杀法')
    || (category === 'combat' && ['兵器', '徒手', '元素攻防', '能量攻防'].includes(subCategory));
  const defaultDamageMode: AbilityDamageMode | undefined = category === 'technique' && subCategory === '杀法'
    ? 'energy' : category === 'combat' && ['兵器', '徒手'].includes(subCategory) ? 'physical'
      : category === 'combat' && requiresDamageMode ? 'energy' : undefined;
  const resolvedDamageMode = ['physical', 'energy', 'dual'].includes(String(damageModeValue))
    ? damageModeValue as AbilityDamageMode : defaultDamageMode;
  if (requiresDamageMode && !resolvedDamageMode) {
    throw new Error('攻击类能力必须明确指定物理、能量或双重攻击模式。');
  }
  const rawEffect = asRecord(supplied.effectProfile ?? effects.effectProfile);
  const effectProfile: Record<string, number | string | boolean> = {};
  for (const [key, value] of Object.entries(rawEffect)) {
    if (/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)
      && (typeof value === 'string' && value.length <= 120 || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value))) {
      effectProfile[key] = value as number | string | boolean;
    }
  }
  const id = safeText(supplied.id ?? effects.abilityId, `${category}:${slugify(name)}`, 120);
  const rawQualityTier = item.grade?.rarityTier;
  if (!Number.isInteger(rawQualityTier) || rawQualityTier! < MIN_ITEM_RARITY_TIER || rawQualityTier! > MAX_ITEM_RARITY_TIER) {
    throw new Error('技能/功法书籍品质必须是 1 至 5 阶的有效整数。');
  }
  const qualityTier = rawQualityTier!;
  const rawAffinity = supplied.elementalAffinity ?? effects.elementalAffinity;
  const elementalAffinity = Array.isArray(rawAffinity)
    ? [...new Set(rawAffinity.filter((value): value is ElementalAffinity => typeof value === 'string' && ELEMENTAL_AFFINITIES.includes(value as ElementalAffinity)))].slice(0, 7)
    : [];
  const rawMinimumCultivationTier = supplied.minimumCultivationTier ?? effects.minimumCultivationTier;
  if (rawMinimumCultivationTier !== undefined && (!Number.isInteger(rawMinimumCultivationTier)
    || Number(rawMinimumCultivationTier) < MIN_PROGRESSION_TIER || Number(rawMinimumCultivationTier) > MAX_CULTIVATION_TIER)) {
    throw new Error('书籍最低修为门槛必须为一至十二阶。');
  }
  const rawRequiredProfessionCategory = supplied.requiredProfessionCategory ?? effects.requiredProfessionCategory;
  if (rawRequiredProfessionCategory !== undefined && !allowedCategories.has(String(rawRequiredProfessionCategory) as AbilityCategory)) {
    throw new Error('书籍前置职业类别无效。');
  }
  const rawMinimumProfessionTier = supplied.minimumProfessionTier ?? effects.minimumProfessionTier;
  const rawMinimumEnlightenmentTier = supplied.minimumEnlightenmentTier ?? effects.minimumEnlightenmentTier;
  const rawDefinitionId = supplied.definitionId ?? effects.definitionId;
  const rawDefinitionVersion = supplied.definitionVersion ?? effects.definitionVersion;
  if ((rawDefinitionId === undefined) !== (rawDefinitionVersion === undefined)
    || rawDefinitionId !== undefined && (typeof rawDefinitionId !== 'string'
      || !/^[a-zA-Z0-9:_-]{8,180}$/.test(rawDefinitionId))
    || rawDefinitionVersion !== undefined && (!Number.isSafeInteger(rawDefinitionVersion) || Number(rawDefinitionVersion) < 1)) {
    throw new Error('功法定义引用 ID/版本必须同时存在且格式有效。');
  }
  if (rawMinimumEnlightenmentTier !== undefined && (!Number.isInteger(rawMinimumEnlightenmentTier)
    || Number(rawMinimumEnlightenmentTier) < MIN_PROGRESSION_TIER || Number(rawMinimumEnlightenmentTier) > MAX_CULTIVATION_TIER)) {
    throw new Error('书籍最低悟性门槛必须为一至十二阶。');
  }
  if (rawMinimumProfessionTier !== undefined && (!Number.isInteger(rawMinimumProfessionTier)
    || Number(rawMinimumProfessionTier) < MIN_PROGRESSION_TIER || Number(rawMinimumProfessionTier) > MAX_CULTIVATION_TIER)) {
    throw new Error('书籍前置职业等阶必须为一至十二阶。');
  }
  if (rawMinimumProfessionTier !== undefined && rawRequiredProfessionCategory === undefined) {
    throw new Error('书籍设置职业等阶时必须指定前置职业类别。');
  }
  const generatedTechniqueEffects = ['technique', 'spirit_technique', 'secret_art'].includes(category)
    ? createTechniqueEffectProfile({
      category, subCategory, tier: bookTier, qualityTier,
      combatChannel: typeof effectProfile.combatChannel === 'string' ? effectProfile.combatChannel : undefined,
      techniqueEffectKind: typeof effectProfile.techniqueEffectKind === 'string' ? effectProfile.techniqueEffectKind as import('./techniqueRules').TechniqueEffectKind : undefined,
      dualCultivation: supplied.dualCultivation === true || effects.dualCultivation === true,
    })
    : {};
  const resolvedEffectProfile = { ...generatedTechniqueEffects, ...effectProfile };
  if (category === 'technique' && subCategory === '杀法' && resolvedDamageMode === 'dual') {
    if (resolvedEffectProfile.physicalRatio === undefined) resolvedEffectProfile.physicalRatio = 0.5;
    if (resolvedEffectProfile.energyRatio === undefined) resolvedEffectProfile.energyRatio = 0.5;
  }
  if (resolvedEffectProfile.combatChannel === 'hybrid') {
    if (resolvedEffectProfile.physicalRatio === undefined) resolvedEffectProfile.physicalRatio = 0.5;
    if (resolvedEffectProfile.energyRatio === undefined) resolvedEffectProfile.energyRatio = 0.5;
  }
  if (category === 'secret_art' && subCategory === '爆发绝招') {
    if (!['physical', 'elemental_energy', 'pure_energy', 'mental', 'hybrid', 'utility'].includes(String(resolvedEffectProfile.combatChannel))) {
      throw new Error('爆发绝招书籍必须明确配置有效的战斗通道。');
    }
    if (resolvedEffectProfile.combatChannel === 'elemental_energy' && elementalAffinity.length === 0) {
      throw new Error('元素能量爆发绝招必须至少指定一种元素亲和。');
    }
    if (resolvedEffectProfile.combatChannel === 'hybrid') {
      if (resolvedEffectProfile.physicalRatio === undefined) resolvedEffectProfile.physicalRatio = 0.5;
      if (resolvedEffectProfile.energyRatio === undefined) resolvedEffectProfile.energyRatio = 0.5;
    }
  }
  const effectErrors = validateTechniqueEffectProfile(category, subCategory, resolvedEffectProfile);
  if (effectErrors.length) throw new Error(effectErrors.join('；'));
  const techniqueMetadata = isTechniqueProgressionCategory(category)
    ? resolveTechniqueDefinitionMetadata({
      category, subCategory, effectKind: resolvedEffectProfile.techniqueEffectKind,
      effectMode: supplied.effectMode ?? effects.effectMode,
      effectScope: supplied.effectScope ?? effects.effectScope,
      femaleOnly: supplied.femaleOnly ?? effects.femaleOnly,
      dualCultivation: supplied.dualCultivation ?? effects.dualCultivation,
      femaleNpcOnly: supplied.femaleNpcOnly ?? effects.femaleNpcOnly,
    })
    : undefined;
  return {
    id, name, description, category, subCategory, bookTier, qualityTier,
    resourceCost: safeNonNegative(supplied.resourceCost ?? effects.resourceCost, Math.max(1, bookTier + qualityTier - 1), 10_000),
    cooldownHours: safeNonNegative(supplied.cooldownHours ?? effects.cooldownHours, 0, 8_760),
    // Categories that are intrinsically cultivation-based cannot be made
    // cultivation-free by untrusted item metadata.
    requiresCultivation: categoryDefinition.requiresCultivation
      || supplied.requiresCultivation === true || effects.requiresCultivation === true,
    prerequisiteAbilityIds: Array.isArray(supplied.prerequisiteAbilityIds)
      ? supplied.prerequisiteAbilityIds.filter((value): value is string => typeof value === 'string' && value.trim().length > 0).slice(0, 32)
      : [],
    effectProfile: resolvedEffectProfile,
    damageMode: resolvedDamageMode,
    elementalAffinity,
    minimumAptitudeTier: safeTier(supplied.minimumAptitudeTier ?? effects.minimumAptitudeTier, 1, 5),
    ...(rawMinimumCultivationTier !== undefined ? { minimumCultivationTier: Number(rawMinimumCultivationTier) } : {}),
    ...(rawRequiredProfessionCategory !== undefined ? { requiredProfessionCategory: rawRequiredProfessionCategory as AbilityCategory } : {}),
    ...(rawMinimumProfessionTier !== undefined ? { minimumProfessionTier: Number(rawMinimumProfessionTier) } : {}),
    ...(rawMinimumEnlightenmentTier !== undefined ? { minimumEnlightenmentTier: Number(rawMinimumEnlightenmentTier) } : {}),
    ...(typeof rawDefinitionId === 'string' ? { definitionId: rawDefinitionId, definitionVersion: Number(rawDefinitionVersion) } : {}),
    ...(techniqueMetadata ? techniqueMetadata : {}),
  };
}

export function toAbilityRecord(input: {
  book: Item;
  definition: ResolvedBookAbility;
  existing?: AbilityRecord;
  gameTimeInHours: number;
  /** Required only when an explicit write upgrades a legacy technique record. */
  capabilityContext?: TechniqueCapabilityContext;
}): AbilityRecord {
  const { book, definition, existing, gameTimeInHours, capabilityContext } = input;
  if (existing && (existing.category !== definition.category || existing.subCategory !== definition.subCategory)) {
    throw new Error('同一能力 ID 对应不同能力分类或子分类，拒绝覆盖既有掌握记录。');
  }
  const type = definition.category === 'life_profession' ? SkillType.LIFE : SkillType.CULTIVATION;
  const sourceBookIds = [...new Set([...(existing?.sourceBookIds || []), book.id])];
  const technique = isTechniqueProgressionCategory(definition.category);
  const existingPotentialTier = existing ? (existing.potentialTier ?? existing.tier) : 0;
  const upgrade = compareAbilityMastery(existing ? { tier: existingPotentialTier, qualityTier: existing.qualityTier } : undefined,
    { tier: definition.bookTier, qualityTier: definition.qualityTier }) > 0;
  let migratedLegacy: ReturnType<typeof migrateLegacyTechniqueForExplicitWrite> | undefined;
  if (technique && existing && existing.progressionModelVersion !== 2) {
    if (!capabilityContext) throw new Error('TECHNIQUE_LEGACY_EXPLICIT_MIGRATION_REQUIRES_CHARACTER_CONTEXT');
    migratedLegacy = migrateLegacyTechniqueForExplicitWrite({ ability: existing, context: capabilityContext });
  }
  const runtimeTier = technique
    ? (existing?.progressionModelVersion === 2 ? existing.tier : migratedLegacy?.tier ?? 1)
    : (existing?.tier ?? definition.bookTier);
  const potentialTier = technique
    ? Math.max(definition.bookTier, migratedLegacy?.potentialTier ?? existingPotentialTier)
    : undefined;
  const runtimeMasteryRealm = technique
    ? (existing?.progressionModelVersion === 2 ? existing.masteryRealm
      : migratedLegacy?.masteryRealm ?? 1)
    : undefined;
  const effectRuntimeTier = technique && capabilityContext
    ? resolveTechniqueRuntimeState({
      category: definition.category, tier: runtimeTier, potentialTier,
      progressionModelVersion: 2, proficiency: existing?.proficiency ?? 0,
      masteryRealm: runtimeMasteryRealm,
    }, capabilityContext).effectiveRuntimeTier
    : runtimeTier;
  const hasExistingEffects = !!existing && Object.keys(existing.effectProfile || {}).length > 0;
  const techniqueEffectSource = upgrade || !hasExistingEffects ? definition.effectProfile : existing!.effectProfile;
  const generatedRuntimeEffects = technique
    ? createTechniqueEffectProfile({
      category: definition.category, subCategory: definition.subCategory, tier: effectRuntimeTier,
      qualityTier: Math.max(existing?.qualityTier || 0, definition.qualityTier),
      proficiency: existing?.proficiency || 0,
      combatChannel: typeof techniqueEffectSource.combatChannel === 'string' ? techniqueEffectSource.combatChannel : undefined,
      physicalRatio: typeof techniqueEffectSource.physicalRatio === 'number' ? techniqueEffectSource.physicalRatio : undefined,
      energyRatio: typeof techniqueEffectSource.energyRatio === 'number' ? techniqueEffectSource.energyRatio : undefined,
      techniqueEffectKind: typeof techniqueEffectSource.techniqueEffectKind === 'string'
        ? techniqueEffectSource.techniqueEffectKind as import('./techniqueRules').TechniqueEffectKind : undefined,
      dualCultivation: definition.dualCultivation === true || existing?.dualCultivation === true,
    })
    : {};
  const candidateEffects = technique
    ? { ...techniqueEffectSource, ...generatedRuntimeEffects }
    : (upgrade || !hasExistingEffects ? { ...definition.effectProfile } : existing!.effectProfile);
  const learnedAtHours = existing?.learnedAtHours ?? gameTimeInHours;
  // When a book does not improve the existing ability's potential/quality,
  // retain its already-earned immutable definition reference. A lower/equal
  // book must not silently replace a more advanced canonical definition.
  const preferExistingTechniqueDefinition = technique && !!existing && !upgrade
    && !!existing.definitionId && Number.isInteger(existing.definitionVersion);
  const factionLibrary = asRecord(asRecord(book.effects).factionLibrary);
  const sourceFactionId = typeof factionLibrary.factionId === 'string' && factionLibrary.factionId.trim() ? factionLibrary.factionId : existing?.sourceFactionId;
  const learningSource = createLearningSourceRecord({ kind: 'book', sourceId: book.id, acquiredAtHours: gameTimeInHours,
    ...(sourceFactionId ? { organizationId: sourceFactionId } : {}) });
  return {
    id: definition.id,
    name: upgrade || !existing ? definition.name : existing!.name,
    description: upgrade || !existing ? definition.description : existing!.description,
    type,
    tier: technique ? runtimeTier : Math.max(existing?.tier || 0, definition.bookTier),
    ...(technique ? { progressionModelVersion: 2 as const, potentialTier, masteryRealm: runtimeMasteryRealm,
      creditedUseCount: existing?.progressionModelVersion === 2 ? existing.creditedUseCount ?? existing.uses ?? 0 : migratedLegacy?.creditedUseCount ?? 0 } : {}),
    subTier: existing?.subTier || 1,
    currentEP: existing?.currentEP || 0,
    category: definition.category,
    subCategory: definition.subCategory,
    qualityTier: Math.max(existing?.qualityTier || 0, definition.qualityTier),
    proficiency: Math.max(0, Math.min(100, existing?.proficiency || 0)),
    source: existing?.source || (sourceFactionId ? '商店研修' : '书籍'),
    sourceBookIds,
    learningSources: appendLearningSource(existing?.learningSources, learningSource),
    learnedAtHours,
    lastUsedAtHours: existing?.lastUsedAtHours,
    cooldownHours: upgrade || !existing ? definition.cooldownHours : existing!.cooldownHours,
    resourceCost: upgrade || !existing ? definition.resourceCost : existing!.resourceCost,
    slotIndex: existing?.slotIndex ?? null,
    uses: existing?.uses || 0,
    requiresCultivation: upgrade || !existing ? definition.requiresCultivation : existing!.requiresCultivation,
    prerequisiteAbilityIds: upgrade || !existing ? definition.prerequisiteAbilityIds : existing!.prerequisiteAbilityIds,
    effectProfile: candidateEffects,
    taughtByCharacterId: existing?.taughtByCharacterId,
    sourceFactionId,
    damageMode: upgrade ? definition.damageMode ?? existing?.damageMode : existing?.damageMode ?? definition.damageMode,
    elementalAffinity: upgrade ? definition.elementalAffinity ?? existing?.elementalAffinity ?? [] : existing?.elementalAffinity ?? definition.elementalAffinity ?? [],
    minimumAptitudeTier: upgrade ? definition.minimumAptitudeTier ?? existing?.minimumAptitudeTier ?? 1 : existing?.minimumAptitudeTier ?? definition.minimumAptitudeTier ?? 1,
    minimumCultivationTier: upgrade ? definition.minimumCultivationTier ?? existing?.minimumCultivationTier : existing?.minimumCultivationTier ?? definition.minimumCultivationTier,
    requiredProfessionCategory: upgrade ? definition.requiredProfessionCategory ?? existing?.requiredProfessionCategory : existing?.requiredProfessionCategory ?? definition.requiredProfessionCategory,
    minimumProfessionTier: upgrade ? definition.minimumProfessionTier ?? existing?.minimumProfessionTier : existing?.minimumProfessionTier ?? definition.minimumProfessionTier,
    minimumEnlightenmentTier: upgrade ? definition.minimumEnlightenmentTier ?? existing?.minimumEnlightenmentTier : existing?.minimumEnlightenmentTier ?? definition.minimumEnlightenmentTier,
    ...(technique ? {
      // An explicit source-book reference wins only when the incoming book really carries one.
      // If an upgraded legacy book has no reference, clear the stale prior pointer so the
      // acquisition transaction can materialize a new immutable book-derived version.
      definitionId: preferExistingTechniqueDefinition ? existing!.definitionId : definition.definitionId,
      definitionVersion: preferExistingTechniqueDefinition ? existing!.definitionVersion : definition.definitionVersion,
      templateId: preferExistingTechniqueDefinition ? existing!.templateId : definition.templateId ?? existing?.templateId,
      templateVersion: preferExistingTechniqueDefinition ? existing!.templateVersion : definition.templateVersion ?? existing?.templateVersion,
      effectMode: preferExistingTechniqueDefinition ? existing!.effectMode : definition.effectMode ?? existing?.effectMode,
      effectScope: preferExistingTechniqueDefinition ? existing!.effectScope : definition.effectScope ?? existing?.effectScope,
      techniqueModeOrigin: preferExistingTechniqueDefinition ? existing!.techniqueModeOrigin : definition.templateId || definition.effectMode ? 'explicit-template' : existing?.techniqueModeOrigin ?? 'legacy-default',
      femaleOnly: preferExistingTechniqueDefinition ? existing!.femaleOnly : definition.femaleOnly ?? existing?.femaleOnly ?? false,
      dualCultivation: preferExistingTechniqueDefinition ? existing!.dualCultivation : definition.dualCultivation ?? existing?.dualCultivation ?? false,
      femaleNpcOnly: preferExistingTechniqueDefinition ? existing!.femaleNpcOnly : definition.femaleNpcOnly ?? existing?.femaleNpcOnly ?? false,
    } : {}),
  };
}

function sanitizeEffectProfile(value: unknown): Record<string, number | string | boolean> {
  const input = asRecord(value);
  const result: Record<string, number | string | boolean> = {};
  for (const [key, entry] of Object.entries(input)) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)) continue;
    if (typeof entry === 'string' && entry.length <= 120 || typeof entry === 'boolean' || typeof entry === 'number' && Number.isFinite(entry)) {
      result[key] = entry as number | string | boolean;
    }
  }
  return result;
}

/** Safely upgrade legacy Skill rows to the additive ability-record shape. */
export function normalizeAbilityList(values: readonly unknown[], nowHours = 0): AbilityRecord[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const result: AbilityRecord[] = [];
  for (const value of values) {
    if (!value || typeof value !== 'object') continue;
    const raw = value as Record<string, unknown>;
    if (typeof raw.id !== 'string' || !raw.id.trim() || seen.has(raw.id)) continue;
    const categoryValue = raw.category;
    const recognizedCategory = ABILITY_CATEGORY_CATALOG.some(entry => entry.id === categoryValue);
    // A missing category is a legacy row and may be migrated from SkillType;
    // an explicitly unknown/removed category is invalid and must not be
    // silently reclassified into an unrelated technique.
    if (categoryValue !== undefined && categoryValue !== null && categoryValue !== '' && !recognizedCategory) continue;
    const category: AbilityCategory = recognizedCategory
      ? categoryValue as AbilityCategory
      : raw.type === SkillType.LIFE ? 'life_profession' : 'technique';
    const categoryDefinition = ABILITY_CATEGORY_CATALOG.find(entry => entry.id === category)!;
    const tier = typeof raw.tier === 'number' && Number.isInteger(raw.tier) && raw.tier >= 1
      ? Math.min(categoryDefinition.maxTier, raw.tier) : 1;
    const qualityTier = typeof raw.qualityTier === 'number' && Number.isInteger(raw.qualityTier) && raw.qualityTier >= MIN_ITEM_RARITY_TIER
      ? Math.min(MAX_ITEM_RARITY_TIER, raw.qualityTier) : MIN_ITEM_RARITY_TIER;
    let safeName = safeText(raw.name, '未命名能力', 100);
    let safeDescription = safeText(raw.description, '', 2000);
    try { safeName = assertWorldTextAllowed(safeName, '已掌握能力名称'); safeDescription = assertWorldTextAllowed(safeDescription, '已掌握能力说明'); }
    catch { continue; }
    const normalizedSubCategory = normalizeAbilitySubCategory(category, raw.subCategory);
    if (!normalizedSubCategory) continue;
    const subCategory = normalizedSubCategory;
    const proficiency = safeNonNegative(raw.proficiency, safeNonNegative(raw.currentEP, 0, 100), 100);
    const effectProfile = sanitizeEffectProfile(raw.effectProfile);
    const techniqueCategory = isTechniqueProgressionCategory(category);
    const hasExplicitTechniqueMode = raw.effectMode !== undefined
      || raw.templateId !== undefined || raw.templateVersion !== undefined;
    const hasDefinitionRef = raw.definitionId !== undefined || raw.definitionVersion !== undefined;
    const definitionRefValid = !hasDefinitionRef
      || typeof raw.definitionId === 'string' && /^[a-zA-Z0-9:_-]{8,180}$/.test(raw.definitionId)
        && Number.isSafeInteger(raw.definitionVersion) && Number(raw.definitionVersion) >= 1;
    let techniqueMetadata: ReturnType<typeof resolveTechniqueDefinitionMetadata> | undefined;
    let techniqueMetadataInvalid = techniqueCategory && !definitionRefValid;
    if (techniqueCategory) {
      try {
        techniqueMetadata = resolveTechniqueDefinitionMetadata({
          category, subCategory,
          effectKind: effectProfile.techniqueEffectKind,
          templateId: raw.templateId, templateVersion: raw.templateVersion,
          effectMode: raw.effectMode, effectScope: raw.effectScope,
          femaleOnly: raw.femaleOnly, dualCultivation: raw.dualCultivation,
          femaleNpcOnly: raw.femaleNpcOnly,
        });
      } catch {
        techniqueMetadataInvalid = true;
      }
    }
    const slot = raw.slotIndex;
    const slotIndex = Number.isInteger(slot) && Number(slot) >= 1 && Number(slot) <= 5 && category === 'combat' ? Number(slot) : null;
    seen.add(raw.id);
    result.push({
      id: raw.id,
      name: safeName,
      description: safeDescription,
      type: category === 'life_profession' ? SkillType.LIFE : SkillType.CULTIVATION,
      tier,
      subTier: safeTier(raw.subTier, 1, 4),
      currentEP: safeNonNegative(raw.currentEP, 0, Number.MAX_SAFE_INTEGER),
      category,
      subCategory,
      qualityTier,
      proficiency,
      source: ['传授', '自创', '悟道', '初始', '势力课程', '势力传承', '商店研修', '遗迹研修'].includes(String(raw.source)) ? raw.source as AbilityRecord['source'] : '书籍',
      sourceBookIds: Array.isArray(raw.sourceBookIds) ? [...new Set(raw.sourceBookIds.filter((v): v is string => typeof v === 'string' && v.trim().length > 0))] : [],
      learnedAtHours: safeNonNegative(raw.learnedAtHours, 0, Number.MAX_SAFE_INTEGER),
      lastUsedAtHours: raw.lastUsedAtHours === undefined ? undefined : safeNonNegative(raw.lastUsedAtHours, 0, Number.MAX_SAFE_INTEGER),
      cooldownHours: safeNonNegative(raw.cooldownHours, 0, 8_760),
      resourceCost: safeNonNegative(raw.resourceCost, 1, 10_000),
      slotIndex,
      uses: safeNonNegative(raw.uses, 0, Number.MAX_SAFE_INTEGER),
      // Saved legacy data cannot clear an intrinsic category requirement.
      requiresCultivation: categoryDefinition.requiresCultivation || raw.requiresCultivation === true,
      prerequisiteAbilityIds: Array.isArray(raw.prerequisiteAbilityIds) ? raw.prerequisiteAbilityIds.filter((v): v is string => typeof v === 'string').slice(0, 32) : [],
      effectProfile,
      ...(typeof effectProfile.techniqueEffectKind === 'string' ? { techniqueEffectKind: effectProfile.techniqueEffectKind as TechniqueEffectKind } : {}),
      taughtByCharacterId: typeof raw.taughtByCharacterId === 'string' ? raw.taughtByCharacterId : undefined,
      sourceFactionId: typeof raw.sourceFactionId === 'string' ? raw.sourceFactionId : undefined,
      damageMode: ['physical', 'energy', 'dual'].includes(String(raw.damageMode)) ? raw.damageMode as AbilityDamageMode : undefined,
      elementalAffinity: Array.isArray(raw.elementalAffinity) ? [...new Set(raw.elementalAffinity.filter((v): v is ElementalAffinity => ELEMENTAL_AFFINITIES.includes(v as ElementalAffinity)))] : [],
      minimumAptitudeTier: safeTier(raw.minimumAptitudeTier, 1, 5),
      ...(Number.isInteger(raw.minimumCultivationTier) && Number(raw.minimumCultivationTier) >= MIN_PROGRESSION_TIER && Number(raw.minimumCultivationTier) <= MAX_CULTIVATION_TIER ? { minimumCultivationTier: Number(raw.minimumCultivationTier) } : {}),
      ...(typeof raw.requiredProfessionCategory === 'string' && ABILITY_CATEGORY_CATALOG.some(entry => entry.id === raw.requiredProfessionCategory) ? { requiredProfessionCategory: raw.requiredProfessionCategory as AbilityCategory } : {}),
      ...(Number.isInteger(raw.minimumProfessionTier) && Number(raw.minimumProfessionTier) >= MIN_PROGRESSION_TIER && Number(raw.minimumProfessionTier) <= MAX_CULTIVATION_TIER ? { minimumProfessionTier: Number(raw.minimumProfessionTier) } : {}),
      ...(raw.progressionModelVersion === 2 && Number.isInteger(raw.potentialTier) && Number(raw.potentialTier) >= MIN_PROGRESSION_TIER && Number(raw.potentialTier) <= MAX_CULTIVATION_TIER
        ? { progressionModelVersion: 2 as const, potentialTier: Number(raw.potentialTier) } : {}),
      ...(raw.progressionModelVersion === 2 && Number.isInteger(raw.masteryRealm) && Number(raw.masteryRealm) >= 1 && Number(raw.masteryRealm) <= 5
        ? { masteryRealm: Number(raw.masteryRealm) as AbilityRecord['masteryRealm'] } : {}),
      ...(raw.progressionModelVersion === 2
        ? { creditedUseCount: Number.isInteger(raw.creditedUseCount) && Number(raw.creditedUseCount) >= 0 && Number(raw.creditedUseCount) <= safeNonNegative(raw.uses, 0, Number.MAX_SAFE_INTEGER)
          ? Number(raw.creditedUseCount) : safeNonNegative(raw.uses, 0, Number.MAX_SAFE_INTEGER) } : {}),
      ...(Number.isInteger(raw.minimumEnlightenmentTier) && Number(raw.minimumEnlightenmentTier) >= MIN_PROGRESSION_TIER && Number(raw.minimumEnlightenmentTier) <= MAX_CULTIVATION_TIER
        ? { minimumEnlightenmentTier: Number(raw.minimumEnlightenmentTier) } : {}),
      learningSources: normalizeLearningSources(raw.learningSources),
      ...(definitionRefValid && typeof raw.definitionId === 'string' ? {
        definitionId: raw.definitionId, definitionVersion: Number(raw.definitionVersion),
      } : {}),
      ...(techniqueMetadata ? techniqueMetadata : {}),
      ...(techniqueCategory ? { techniqueModeOrigin: hasExplicitTechniqueMode ? 'explicit-template' as const : 'legacy-default' as const } : {}),
      ...(techniqueMetadataInvalid ? { techniqueMetadataInvalid: true } : {}),
    });
  }
  return result;
}
