// services/blueprints.ts
import { Item, Character, CharacterRelationshipRecord } from '../types';
import type { InitialFactionSnapshotV1 } from '../domain/v217ModelExtensions';

/**
 * AI 生成的角色「火花」：描述性字段 + 与背景一致的外观/境界初值。
 * 系统再据此计算战斗等数值，避免全员同一套默认属性。
 */
export interface CharacterSpark {
    name: string;
    gender: string;
    description: string;
    personalityTraitsText: string;
    motivation: string;
    /** 按背景推断的年龄（岁），须为合理正整数 */
    age?: number;
    /** 身高，如 "175cm" */
    height?: string;
    /** 身材描述，应尽量匹配游戏体型枚举文案 */
    bodyType?: string;
    /** 魅力 0-100，按外貌与气质推断 */
    charm?: number;
    /** 修为/境界名称，如「练气三层」「凡人」 */
    cultivationLevelName?: string;
    /** 寿元（天），可按设定种族/境界推断 */
    lifespanDays?: number;
    /** 由背景故事明确支持、待领域规则验证的现存角色关系候选。 */
    relationshipCandidates?: Array<Omit<TemplateRelationship, 'with'> & { with: string; evidence: string }>;
}

export type ItemSpark = Omit<Item, 'id' | 'stats' | 'value' | 'charmBonus' | 'eroticTags'>;

export interface WorldContext {
    fullStory: string;
    existingNames: string[];
}

/** 开局预览：用户确认前可编辑的世界与主角草案 */
export interface WorldPreviewDraft {
    worldSummary: string;
    openingStory: string;
    protagonist: {
        name: string;
        gender: string;
        age: number;
        height: string;
        bodyType: string;
        charm: number;
        cultivationLevelName: string;
        description: string;
        personalityTraitsText: string;
        motivation: string;
        lifespanDays: number;
    };
    sceneCharacters: { name: string; gender: string }[];
}


/** 开局可编辑的「初始世界与人物模板」（形式化字段，由 AI 填空 + 玩家修订） */
export type TemplateRelationship = Omit<CharacterRelationshipRecord, 'with'> & { with: string };

export interface TemplateCharacter {
    name: string;
    gender: string;
    age: number;
    height: string;
    bodyType: string;
    charm: number;
    cultivationLevelName: string;
    spiritLevelName?: string;
    preferencesText?: string;
    goldAffinityTier?: number;
    woodAffinityTier?: number;
    waterAffinityTier?: number;
    fireAffinityTier?: number;
    earthAffinityTier?: number;
    windAffinityTier?: number;
    thunderAffinityTier?: number;
    description: string;
    personalityTraitsText: string;
    motivation: string;
    isProtagonist: boolean;
    identity?: string;
    /** 与主角的关系称谓，如养母；无则空 */
    relationToProtagonist?: string;
    /** 初始世界中该角色与其他角色的结构化关系描述。 */
    relationships?: TemplateRelationship[];
    /** Full source-character snapshot used only when importing a locked initial-faction roster. */
    characterSnapshot?: Character;
    /** 资质 1-5，写入人物面板；缺省为 1 */
    cultivationAptitudeTier?: number;
    spiritAptitudeTier?: number;
    enlightenmentAptitudeTier?: number;
    strengthAptitudeTier?: number;
    agilityAptitudeTier?: number;
    constitutionAptitudeTier?: number;
    charmAptitudeTier?: number;
}

export interface TemplateFaction {
    name: string;
    initialSnapshot?: InitialFactionSnapshotV1;
    tier: number; // 1-12
    description: string;
    territory?: string;
}

export interface TemplateCity {
    name: string;
    region?: string;
    description: string;
}

/** 地图区域：上级区域名可空（顶层） */
export interface TemplateMapRegion {
    name: string;
    parentName?: string; // 所属上级区域，空=顶层
    level: '星域' | '星球' | '国家' | '地区' | '城市' | string;
    description: string;
    id?: string;
    parentId?: string;
}

export interface InitialWorldTemplate {
    worldTitle: string;
    era: string;
    /** 世界普遍力量体系名称（非单人） */
    powerSystemName: string;
    cultivationRankNames: string[]; // 十二阶称谓，全员境界用语以此为准
    worldRules: string;
    openingHint: string;
    characters: TemplateCharacter[];
    factions: TemplateFaction[];
    /** @deprecated 兼容旧字段，优先 mapRegions */
    cities: TemplateCity[];
    mapRegions?: TemplateMapRegion[];
}
