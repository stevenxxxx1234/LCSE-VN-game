import { mapSharedAffinityValueToState } from '../domain/affinityRules';
import { isMaleSex } from './genderUtils';
import '../domain/v444ModelExtensions';
import {
    BOOK_READING_RULES_V1,
    CHARM_RULES_V1,
    ITEM_NUMERIC_RULES_V1,
    MAX_CULTIVATION_TIER,
    MIN_PROGRESSION_TIER,
    NUMERIC_RULE_PACK_V2_ID,
    SUB_TIER_PROGRESS_BOUNDARIES,
    TIER_ENERGY_VALUES as RULE_TIER_ENERGY_VALUES,
} from '../domain/numericRulePack';
import {
    calculateCombatStats as calculateCombatStatsFromDomain,
    calculateLifespanDays,
    calculatePassiveEpGains as calculatePassiveEpGainsFromDomain,
    getEPForTier,
    getTierFromEP,
} from '../domain/numericCalculationRules';
import { createNumericCalculationResult, type NumericCalculationResult } from '../domain/numericRuleProvenance';
import { CombatStats, AptitudeStat, TieredStat, Character, Item, PlayerAssets, EquipmentSlot, ItemStats, ItemCategory, RelationshipState, MaleBodyType, FemaleBodyType, EroticTag } from '../types';

// ==================================
//  第二章：万物量化 - 核心法则
// ==================================

/**
 * 核心概念：能量值 (Energy Point, EP)
 * 定义：衡量世间万物强度（修为、精神力、悟性、物品等）的统一基础单位。
 * 它呈指数级增长，确保高阶与低阶之间存在质的差距。
 * 所有UI上显示的“等阶/境界”都是能量值在特定区间的“可读标签”。
 */
/** Public compatibility export; authoritative values live in numericRulePack.ts. */
export const TIER_ENERGY_VALUES: Readonly<Record<number, number>> = RULE_TIER_ENERGY_VALUES;

/**
 * Public compatibility export. These are progress boundaries inside a tier,
 * not fractions of the absolute tier cap.
 */
export const SUB_TIER_MULTIPLIERS: Readonly<Record<number, number>> = {
    0: 0,
    ...SUB_TIER_PROGRESS_BOUNDARIES,
};

/** Compatibility exports retained for existing stores, templates and UI callers. */
export { getEPForTier, getTierFromEP };

// ==================================
// 被动成长法则 - 核心引擎
// ==================================

export const TIER_NAMES_MAP: Readonly<Record<number, string>> = { 0: '未入阶', 1: '一阶', 2: '二阶', 3: '三阶', 4: '四阶', 5: '五阶', 6: '六阶', 7: '七阶', 8: '八阶', 9: '九阶', 10: '十阶', 11: '十一阶', 12: '十二阶', };
export const SUB_TIER_NAMES_MAP: Readonly<Record<number, string>> = { 0: '', 1: '(初期)', 2: '(中期)', 3: '(后期)', 4: '(圆满)', };

export const parseTieredStatName = (name: string, cultivationSystemMap?: Record<string, number>): { tier: number, subTier: number } => {
    const defaultResult = { tier: 0, subTier: 0 };
    if (!name || name === '未入阶') return defaultResult;

    let subTier = 4; // Default to '圆满'
    if (name.includes('初期')) subTier = 1;
    else if (name.includes('中期')) subTier = 2;
    else if (name.includes('后期')) subTier = 3;
    
    const baseName = name.replace(/\s*\(.*?\)\s*|s*（.*?）\s*/, '').trim();

    if (cultivationSystemMap && cultivationSystemMap[baseName] !== undefined) {
        return { tier: cultivationSystemMap[baseName], subTier };
    }
    
    for (const [tierKey, tierValue] of Object.entries(TIER_NAMES_MAP)) {
        if (tierValue === baseName) {
            return { tier: Number(tierKey), subTier };
        }
    }

    console.warn(`Could not parse tier for name: "${name}"`);
    return defaultResult;
};

export const generateTieredStatName = (tier: number, subTier: number, cultivationSystemMap?: Record<string, number>): string => {
    if (tier === 0) return TIER_NAMES_MAP[0];

    let tierName: string | undefined;

    if (cultivationSystemMap) {
        for (const [name, t] of Object.entries(cultivationSystemMap)) {
            if (t === tier) {
                tierName = name;
                break;
            }
        }
    }
    
    if (!tierName) {
        tierName = TIER_NAMES_MAP[tier];
    }

    return `${tierName} ${SUB_TIER_NAMES_MAP[subTier]}`.trim();
};


/**
 * **职责净化**: 此函数现在只负责计算“修为”和“精神”这两个主引擎因时间流逝而获得的能量值（EP）增量。
 * 所有后续的属性联动计算将完全交由核心的“天道”中枢 (`sanitizeAndCalculateStats`) 处理。
 */
export function calculatePassiveEpGains(character: Character, hours: number): Partial<CombatStats> | null {
    return calculatePassiveEpGainsFromDomain(character, hours);
}


// ==================================
//  核心系统计算
// ==================================

/**
 * 计算角色的总战斗参数，这是游戏战斗系统的核心。
 * @param character 完整的角色对象
 * @returns 计算并填充完毕的CombatStats对象
 */
export function calculateCombatStats(character: Character): CombatStats {
    return calculateCombatStatsFromDomain(character);
}

export const calculateTotalAssetValue = (assets: PlayerAssets): number => {
    if (!assets) return 0;
    const realEstateValue = assets.realEstate?.reduce((sum, asset) => sum + (asset.value || 0), 0) ?? 0;
    const businessesValue = assets.businesses?.reduce((sum, asset) => sum + (asset.value || 0), 0) ?? 0;
    const stocksValue = assets.stocks?.reduce((sum, asset) => sum + (asset.totalValue || 0), 0) ?? 0;
    const vehiclesValue = assets.vehicles?.reduce((sum, asset) => sum + (asset.value || 0), 0) ?? 0;
    const specialVehiclesValue = assets.specialVehicles?.reduce((sum, asset) => sum + (asset.value || 0), 0) ?? 0;
    const knowledgeValue = assets.knowledgeReserve?.reduce((sum, asset) => sum + (asset.value || 0), 0) ?? 0;
    return (assets.currency || 0) + realEstateValue + businessesValue + stocksValue + vehiclesValue + specialVehiclesValue + knowledgeValue;
};


export function calculateCharm(character: Character): number {
    const isMale = isMaleSex(character.gender);
    const safeNum = (n: unknown, fallback = 0): number => {
        const v = typeof n === 'number' ? n : Number(n);
        return Number.isFinite(v) ? v : fallback;
    };


    const combat = character.combatStats || ({} as CombatStats);
    const charmTier = safeNum(combat.charmAptitude?.tier, 1);
    const cultivationTier = safeNum(combat.cultivationLevel?.tier, 0);

    if (isMale) {
        const baseCharm = CHARM_RULES_V1.maleBaseByAptitude[charmTier as 1|2|3|4|5] ?? 30;
        const totalAssetValue = safeNum(calculateTotalAssetValue(character.assets || ({} as PlayerAssets)), 0);
        const assetComponent = Math.min(CHARM_RULES_V1.maleAssetCap, Math.log10(Math.max(0, totalAssetValue) + 1) * CHARM_RULES_V1.maleAssetLogScale);
        const powerComponent = Math.min(CHARM_RULES_V1.maleCultivationCap, cultivationTier * CHARM_RULES_V1.maleCultivationPerTier);
        const professions = Array.isArray(character.professions) ? character.professions : [];
        const professionTier = Math.max(
            professions.reduce((max, p) => Math.max(max, safeNum(p?.tier, 0)), 0),
            Array.isArray(character.professionQualifications)
                ? character.professionQualifications.reduce((max, p) => Math.max(max, safeNum(p?.tier, 0)), 0)
                : 0,
        );
        const professionComponent = Math.min(CHARM_RULES_V1.maleProfessionCap, professionTier * CHARM_RULES_V1.maleProfessionPerTier);

        const bodyComponent = CHARM_RULES_V1.maleBodyBonus[character.bodyType as keyof typeof CHARM_RULES_V1.maleBodyBonus] ?? 0;

        const totalCharm = baseCharm + assetComponent + powerComponent + professionComponent + bodyComponent;
        const rounded = Math.round(totalCharm);
        return Number.isFinite(rounded) ? Math.min(CHARM_RULES_V1.maleCap, Math.max(0, rounded)) : 30;
    }

    const appearanceCharm = CHARM_RULES_V1.femaleBaseByAptitude[charmTier as 1|2|3|4|5] ?? 50;
    const bodyCharm = CHARM_RULES_V1.femaleBodyBonus[character.bodyType as keyof typeof CHARM_RULES_V1.femaleBodyBonus] ?? 0;
    let baseTotal = appearanceCharm + bodyCharm;

    const equipment = character.equipment ? Object.values(character.equipment) : [];
    const attireBonus = equipment.reduce((sum, item) => sum + safeNum(item?.charmBonus, 0), 0);
    const wearsEroticAttire = equipment.some(item => item?.category === ItemCategory.EROTIC_ATTIRE);
    const finalCap = wearsEroticAttire ? CHARM_RULES_V1.femaleEroticAttireCap : CHARM_RULES_V1.femaleCap;
    const totalCharm = baseTotal + attireBonus;
    const rounded = Math.round(totalCharm);
    return Number.isFinite(rounded) ? Math.min(finalCap, Math.max(0, rounded)) : 50;
}

/** Provenance is returned beside the value and is never injected into Character or save state. */
export function calculateCharmWithProvenance(character: Character): NumericCalculationResult<number> {
    const characterId = typeof character.characterId === 'string' && character.characterId.trim() ? character.characterId : undefined;
    const inputEntityVersions = characterId && Number.isSafeInteger(character.entityVersion) && Number(character.entityVersion) >= 0
        ? { [characterId]: Number(character.entityVersion) } : {};
    return createNumericCalculationResult(calculateCharm(character), {
        evaluatorRef: `services.systemCalculator.calculateCharm@${NUMERIC_RULE_PACK_V2_ID}`,
        sourceRefs: [
            'gender', 'bodyType', 'combatStats.charmAptitude.tier', 'combatStats.cultivationLevel.tier',
            'assets.*.value', 'professions.*.tier', 'equipment.*.charmBonus', 'equipment.*.category',
        ],
        inputEntityVersions,
        roundingPolicy: 'IEEE-754 binary64 components; final charm rounded with Math.round then clamped by existing gender/equipment cap',
    });
}

export function calculateLifespan(character: Character): number {
    return calculateLifespanDays(character);
}

/**
 * Framework rule: a reader may study a book only when their enlightenment
 * tier is at least the book tier; study duration equals the book tier in days.
 * Rarity affects book quality, not the reading-time formula.
 */
export function calculateBookReadingTime(character: Character, bookTier: number, _bookRarityTier: number): number {
    if (!Number.isInteger(bookTier) || bookTier < MIN_PROGRESSION_TIER || bookTier > MAX_CULTIVATION_TIER) {
        throw new Error('书籍等阶必须为 1 至 12 阶。');
    }
    const enlightenmentTier = character?.combatStats?.enlightenment?.tier;
    if (!Number.isInteger(enlightenmentTier) || enlightenmentTier < bookTier) {
        throw new Error(`悟性不足：阅读${bookTier}阶书籍至少需要${bookTier}阶悟性。`);
    }
    return bookTier * BOOK_READING_RULES_V1.daysPerBookTier;
}

export function calculateBookReadingTimeWithProvenance(
    character: Character, bookTier: number, bookRarityTier: number,
): NumericCalculationResult<number> {
    const value = calculateBookReadingTime(character, bookTier, bookRarityTier);
    const characterId = typeof character.characterId === 'string' && character.characterId.trim() ? character.characterId : undefined;
    const inputEntityVersions = characterId && Number.isSafeInteger(character.entityVersion) && Number(character.entityVersion) >= 0
        ? { [characterId]: Number(character.entityVersion) } : {};
    return createNumericCalculationResult(value, {
        evaluatorRef: `services.systemCalculator.calculateBookReadingTime@${NUMERIC_RULE_PACK_V2_ID}`,
        sourceRefs: ['bookTier', 'combatStats.enlightenment.tier', 'BOOK_READING_RULES_V1.daysPerBookTier'],
        inputEntityVersions,
        roundingPolicy: 'integer framework days per book tier; multiplication without additional rounding',
    });
}

/**
 * 根据物品的描述性数据，计算其具体的游戏内数值。
 * @param itemDesc AI返回的、不包含具体数值的物品描述对象
 * @returns 包含计算出的stats, value, charmBonus和eroticTags的对象
 */
// Fix: Corrected the input type to match the ItemSpark definition, which excludes calculated fields.
export function calculateItemStats(itemDesc: Omit<Item, 'id' | 'stats' | 'value' | 'charmBonus' | 'eroticTags'>): { stats: Partial<ItemStats>, value: number, charmBonus?: number, eroticTags?: EroticTag[] } {
    const { grade, category, name } = itemDesc;
    const stats: Partial<ItemStats> = {};
    let charmBonus: number | undefined = undefined;
    let eroticTags: EroticTag[] = [];

    const itemEP = (TIER_ENERGY_VALUES[grade.tier] || 0) * (grade.rarityTier * ITEM_NUMERIC_RULES_V1.rarityScalePerTier + ITEM_NUMERIC_RULES_V1.rarityBaseFactor);
    const value = Math.round(itemEP * ITEM_NUMERIC_RULES_V1.valuePerEP);

    switch (category) {
        case ItemCategory.WEAPON:
            stats.physicalDamage = Math.round(itemEP * ITEM_NUMERIC_RULES_V1.weaponPhysicalDamagePerEP);
            stats.hitRate = Math.round(itemEP * ITEM_NUMERIC_RULES_V1.weaponHitRatePerEP);
            break;
        case ItemCategory.ARMOR:
            stats.externalDamageReduction = Math.round(itemEP * ITEM_NUMERIC_RULES_V1.armorExternalReductionPerEP);
            break;
        case ItemCategory.ACCESSORY:
            stats.dodgeRate = Math.round(itemEP * ITEM_NUMERIC_RULES_V1.accessoryDodgePerEP);
            stats.internalDamageReduction = Math.round(itemEP * ITEM_NUMERIC_RULES_V1.accessoryInternalReductionPerEP);
            break;
        case ItemCategory.EROTIC_ATTIRE:
            // **AUDIT FIX**: Corrected formula to match design doc examples.
            charmBonus = Math.round(grade.tier * ITEM_NUMERIC_RULES_V1.attireCharmPerTierAndRarity * grade.rarityTier);

            // **AUDIT FIX**: Added missing "Erotic Tag" engine.
            if (grade.rarityTier >= ITEM_NUMERIC_RULES_V1.eroticTagMinimumRarityTier) { // 紫色级稀有度以上
                if (name.includes('露乳')) eroticTags.push('乳交敏感');
                if (name.includes('开档') || name.includes('开裆')) eroticTags.push('穴交敏感');
                if (name.includes('超薄')) eroticTags.push('吮吸欲望');
                if (name.includes('黑丝袜')) eroticTags.push('足交敏感');
            }
            break;
    }

    return { stats, value, charmBonus, eroticTags: eroticTags.length > 0 ? eroticTags : undefined };
}


/** Item stat generation keeps its legacy result shape; provenance is opt-in and separate. */
export function calculateItemStatsWithProvenance(
    itemDesc: Omit<Item, 'id' | 'stats' | 'value' | 'charmBonus' | 'eroticTags'>,
    inputEntityVersions: Readonly<Record<string, number>> = {},
): NumericCalculationResult<ReturnType<typeof calculateItemStats>> {
    return createNumericCalculationResult(calculateItemStats(itemDesc), {
        evaluatorRef: `services.systemCalculator.calculateItemStats@${NUMERIC_RULE_PACK_V2_ID}`,
        sourceRefs: ['grade.tier', 'grade.rarityTier', 'category', 'name', 'TIER_ENERGY_VALUES', 'ITEM_NUMERIC_RULES_V1'],
        inputEntityVersions,
        roundingPolicy: 'existing Math.round semantics applied at each item output; rarity multiplier is rarityTier * 0.2 + 0.8',
    });
}

/**
 * 根据角色资产和流逝天数计算经济收益。
 * @param assets 玩家的资产对象
 * @param days 流逝的天数
 * @returns 这段时间内未取整的理论收益
 * @deprecated 正式存档结算请使用 domain/economy.settlePassiveIncome，
 * 并将小数结余保存到 PlayerAssets.incomeAccrualRemainder；否则分段推进会丢失小额收益。
 */
export function calculateIncome(assets: PlayerAssets, days: number): number {
    if (days <= 0) return 0;

    const dailyIncomeFrom = (assetArray: { annualIncome?: number }[] | undefined): number => {
        if (!assetArray) return 0;
        return assetArray.reduce((sum, asset) => sum + (asset.annualIncome || 0), 0) / 365;
    };

    const dailyIncome =
        dailyIncomeFrom(assets.realEstate) +
        dailyIncomeFrom(assets.businesses) +
        dailyIncomeFrom(assets.knowledgeReserve) +
        dailyIncomeFrom(assets.vehicles) +
        dailyIncomeFrom(assets.specialVehicles);

    return dailyIncome * days;
}

/** 所有互动模式共享同一套关系状态映射；模式只影响本次增量计算。 */
export function mapAffinityValueToState(value: number): RelationshipState {
    return mapSharedAffinityValueToState(value);
}
