// services/genesisEngine.ts
import { Character, Item } from '../types';
import { CharacterSpark, ItemSpark, WorldContext } from './blueprints';
import * as aiService from './aiService';
import * as systemCalculator from './systemCalculator';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { canonicalizeGender } from './genderUtils';

/**
 * 锻造物品：AI 描述 → 完整数值实体。
 */
export function forgeItem(itemSpark: ItemSpark): Item {
    const { stats, value, charmBonus, eroticTags } = systemCalculator.calculateItemStats(itemSpark);
    return {
        ...itemSpark,
        id: crypto.randomUUID(),
        stats,
        value,
        charmBonus,
        eroticTags,
    };
}

/**
 * 锻造角色：名字+性别 → AI 按故事背景生成外貌/境界等火花 → 系统计算完整数据。
 * 年龄、身高、身材、魅力、修为等优先采用 AI 按背景推断的值，避免全员统一默认。
 */
export async function forgeCharacterWithRelationshipCandidates(name: string, gender: string, context: WorldContext): Promise<{ character: Character; relationshipCandidates: NonNullable<CharacterSpark['relationshipCandidates']> }> {
    const { aiConfig } = useSettingsStore.getState();
    const { sanitizeAndCalculateStats } = useCharacterStore.getState();

    const spark = await aiService.generateCharacterSpark(name, gender, context, aiConfig);

    const resolvedGender = canonicalizeGender(gender);
    const characterData: Partial<Character> = {
        name,
        gender: resolvedGender,
        description: spark.description,
        personalityTraitsText: spark.personalityTraitsText,
        motivation: spark.motivation,
    };

    if (typeof spark.age === 'number' && spark.age > 0 && Number.isFinite(spark.age)) {
        characterData.age = Math.max(1, Math.min(5000, Math.round(spark.age)));
        characterData.ageInDays = characterData.age * 365;
    }
    if (spark.height && String(spark.height).trim()) {
        characterData.height = String(spark.height).trim();
    }
    if (spark.bodyType && String(spark.bodyType).trim()) {
        characterData.bodyType = String(spark.bodyType).trim();
    }
    if (typeof spark.charm === 'number' && Number.isFinite(spark.charm)) {
        characterData.charm = Math.max(0, Math.min(100, Math.round(spark.charm)));
    }
    if (typeof spark.lifespanDays === 'number' && spark.lifespanDays > 0) {
        characterData.lifespanDays = Math.round(spark.lifespanDays);
    }
    if (spark.cultivationLevelName && String(spark.cultivationLevelName).trim()) {
        characterData.combatStats = {
            ...(characterData.combatStats as any),
            cultivationLevel: { name: String(spark.cultivationLevelName).trim(), tier: 0, subTier: 0 },
        } as any;
    }

    // 从上下文/描述启发式补全资质（AI 未给时）
    const blob = `${context.fullStory}
${spark.description || ''}
${name}`;
    const charmTier = /绝美|倾国|天仙|绝色/.test(blob) ? 5
        : /美艳|绝美|绝色|倾城|妖艳/.test(blob) ? 4
        : /美丽|漂亮|清秀|俊秀|英俊|好看/.test(blob) ? 3
        : /端正|标致/.test(blob) ? 2 : 1;
    const witTier = /天才|聪慧绝顶|冰雪聪明/.test(blob) ? 5
        : /聪明|机智|睿智|悟性/.test(blob) ? 3
        : 1;
    const strTier = /力大|猛将|孔武|强壮/.test(blob) ? 4 : 1;
    const isMale = resolvedGender === '男性';
    const charmName = isMale
        ? (['普通容貌资质','较好容貌资质','优秀容貌资质','俊秀容貌资质','英俊容貌资质'][charmTier-1])
        : (['普通容貌资质','秀美容貌资质','美艳容貌资质','柔美容貌资质','绝美容貌资质'][charmTier-1]);
    const apt = (tier: number, label: string) => ({ name: label, tier });
    const aptLabels = ['普通','优秀','精英','天才','传说'];
    characterData.combatStats = {
        ...(characterData.combatStats as any),
        charmAptitude: { name: charmName, tier: charmTier },
        enlightenmentAptitude: apt(witTier, aptLabels[witTier-1] || '普通'),
        cultivationAptitude: apt(1, '普通'),
        spiritAptitude: apt(1, '普通'),
        strengthAptitude: apt(strTier, aptLabels[Math.min(strTier,5)-1] || '普通'),
        agilityAptitude: apt(1, '普通'),
        constitutionAptitude: apt(1, '普通'),
    } as any;

    const forged = sanitizeAndCalculateStats(characterData, {});
    forged.gender = resolvedGender;
    // 强制资质不被 sanitize 抹成默认后丢失 charm tier
    if (forged.combatStats) {
        forged.combatStats.charmAptitude = { name: charmName, tier: charmTier };
        forged.combatStats.enlightenmentAptitude = apt(witTier, aptLabels[witTier-1] || '普通');
        forged.combatStats.strengthAptitude = apt(strTier, aptLabels[Math.min(strTier,5)-1] || '普通');
    }
    return { character: forged, relationshipCandidates: spark.relationshipCandidates || [] };
}

/** Backward-compatible character-only adapter for callers outside relationship generation. */
export async function forgeCharacter(name: string, gender: string, context: WorldContext): Promise<Character> {
    return (await forgeCharacterWithRelationshipCandidates(name, gender, context)).character;
}
