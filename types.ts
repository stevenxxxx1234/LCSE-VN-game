export enum GamePhase {
    SETUP = 'SETUP',
    PLAYING = 'PLAYING',
}

// ==================================
//  第二纪元：法则 - 关系与情感
// ==================================

/** 定义好感度状态的枚举 */
export enum RelationshipState {
    // 所有互动模式共享的唯一关系状态映射
    HATRED = '仇恨', 
    DISGUST = '厌恶', 
    ANTAGONISM = '反感',
    INDIFFERENCE = '冷漠', 
    NEUTRAL = '平淡', 
    NORMAL = '普通',
    FRIENDLY = '友善', 
    GOODWILL = '友好', 
    FAMILIAR = '相熟',
    DEVOTION = '超过生死',

}

/** 代表一个角色对另一个角色的单向情感状态 */
export interface AutonomousAffinityRecord {
    targetName: string;      // 情感指向的目标角色名
    affinityValue: number;   // 内部计算用的好感度数值 (-100 to 100)
    state: RelationshipState; // 由 affinityValue 映射出的可读状态
}


// ==================================
//  万物量化 - 核心数值体系
// ==================================

/** 代表一个定性的等阶，如资质或稀有度。 */
export interface AptitudeStat {
    name: string; // 显示名称, e.g., "传说" or "红色传说级"
    tier: number; // 逻辑等阶 (1-5)
}

/** 代表一个有主等阶和子等阶的数值，如修为境界。 */
export interface TieredStat {
    name: string; // 显示名称, e.g., "练气期 (初期)"
    tier: number; // 主等阶 (0-12)
    subTier: number; // 子等阶 (0-4)
}

/** 代表物品的二维等级系统。 */
export interface ItemGrade {
    name: string;       // 完整显示名称, e.g., "一阶传说级"
    tier: number;       // 主等阶 (1-12)
    rarityTier: number; // 稀有度 (1-5)
}

// ==================================
//  社会百态 - 技能与职业
// ==================================

export enum SkillType {
    LIFE = '生活',
    CULTIVATION = '修行',
}

export interface Skill {
    id: string;
    name: string;
    description: string;
    type: SkillType;
    tier: number;
    subTier: number;
    currentEP: number; // 当前技能的能量值
}

export interface NpcScheduleBlock {
    daysOfWeek: number[]; // 0 = first day of the in-game week
    startHour: number; // [0, 24)
    endHour: number;   // [0, 24], endHour < startHour means the next day; equal is invalid
    activity: string;
    location?: Location;
}

export interface NpcWeeklySchedule {
    blocks: NpcScheduleBlock[];
    priority?: number;
}

export interface Profession {
    id:string;
    name:string;
    description: string;
    type: SkillType;
    tier: number;
    annualSalary: number;
    employerName: string; // 雇主（势力）名称
    schedule?: NpcWeeklySchedule | any; // old saves may contain untyped legacy schedule values
}

// ==================================
//  社会百态 - 资产帝国
// ==================================

export interface Asset {
    id: string;
    name: string;
    description: string;
    tier: number;
    rarityTier: number;
    value: number; // 资产估值
    annualIncome: number; // 年收益
}

export interface StockAsset {
    id: string;
    name: string;
    companyInfo: string;
    sharesOwned: number;
    totalValue: number;
}

export interface PlayerAssets {
    currency: number;
    /** Fractional passive-income currency carried across time advances (0 <= value < 1). */
    incomeAccrualRemainder?: number;
    realEstate: Asset[];
    businesses: Asset[];
    stocks: StockAsset[];
    vehicles: Asset[];
    specialVehicles: Asset[];
    ownedFactions: Faction[];
    knowledgeReserve: Asset[]; // Recipes, blueprints, created techniques
}

// ==================================
//  世界脉动 - 势力与地理
// ==================================

export interface FactionDiplomacy {
    targetFactionId: string;
    friendliness: number; // -100 to 100
    status: '征伐' | '臣服' | '竞争' | '从属' | '无关' | '往来' | '合作' | '同盟';
}

export interface Faction {
    id: string;
    name: string;
    tier: number;
    description: string;
    leader: string; // 领袖名字
    members: string[]; // 成员名字列表
    assets: Partial<PlayerAssets>;
    diplomacy: FactionDiplomacy[];
}

export interface City {
    id: string;
    name: string;
    description: string;
    population: number;
    factions: Faction[];
    /** Stable parent link for arbitrary-depth geographic hierarchy. */
    parentRegionId?: string;
    level?: string;
    depth?: number;
}

export interface Country {
    id: string;
    name: string;
    description: string;
    cities: City[];
    /** Factions registered directly at the top-level region, not a child city. */
    factions?: Faction[];
    level?: string;
}

export interface Location {
    countryName: string;
    cityName: string;
}


// ==================================
//  统一物品系统
// ==================================

export enum ItemCategory {
    WEAPON = '武器',
    ARMOR = '防具',
    ACCESSORY = '饰品',
    SPECIAL = '特殊装备',
    CONSUMABLE = '消耗品',
    BOOK = '书籍',
    MATERIAL = '材料',
    EROTIC_ATTIRE = '情爱妆扮',
}

export enum ItemType {
    // Weapons
    SINGLE_HANDED_WEAPON = '单手武器',
    // Armor
    CLOTHES = '衣服',
    SHOES = '鞋子',
    // Accessories
    RING = '戒指',
    NECKLACE = '项链',
    // Special
    SPECIAL_EQUIPMENT = '特殊装备',
    // Erotic Attire
    LINGERIE = '情爱内衣',
    STOCKINGS = '情爱丝袜',
    // Consumables
    PILL = '丹药',
    // Books
    TECHNIQUE_BOOK = '功法书',
    SPIRIT_BOOK = '精神修炼书',
    SKILL_BOOK = '秘籍',
    ULTIMATE_SKILL_BOOK = '密术',
    PROFESSION_BOOK = '职业技能书',
}

export enum EquipmentSlot {
    LEFT_HAND = '左手',
    RIGHT_HAND = '右手',
    CLOTHES = '衣服',
    SHOES = '鞋子',
    RING = '戒指',
    NECKLACE = '项链',
    SPECIAL = '特殊装备',
    LINGERIE = '情爱内衣',
    STOCKINGS = '情爱丝袜',
    TECHNIQUE = '功法',
    SPIRIT_TECHNIQUE = '精神功法',
    SKILL_1 = '技能1',
    SKILL_2 = '技能2',
    SKILL_3 = '技能3',
    SKILL_4 = '技能4',
    SKILL_5 = '技能5',
    ULTIMATE_1 = '密术1',
    ULTIMATE_2 = '密术2',
}

export enum DamageType {
    PHYSICAL = '物理伤害',
    ENERGY = '能量伤害',
    MENTAL = '精神伤害',
}

export type EroticTag = '乳交敏感' | '穴交敏感' | '足交敏感' | '吮吸欲望';

export interface ItemStats {
    physicalDamage: number;
    energyDamage: number;
    mentalDamage: number;
    dodgeRate: number;
    hitRate: number;
    externalDamageReduction: number;
    internalDamageReduction: number;
}


export interface Item {
    id: string;
    name: string;
    description: string;
    category: ItemCategory;
    type: ItemType;
    grade: ItemGrade;
    stats: Partial<ItemStats>;
    value: number;
    damageType?: DamageType;
    // 扩展字段
    charmBonus?: number; // 仅情爱妆扮
    eroticTags?: EroticTag[]; // 仅情爱妆扮
    /** Explicit access restriction; absent on legacy items means unrestricted. */
    femaleOnly?: boolean;
    effects?: any;
}

// ==================================
//  角色与故事结构
// ==================================

export interface CharacterRelationshipRecord {
    with: string;
    /** 现有 pair 关系标签/简称；仍映射到旧关系 type。 */
    type: string;
    /** 当前角色相对于关系另一方的身份称谓（展示元数据）。 */
    selfIdentity?: string;
    /** 关系另一方相对于当前角色的身份称谓（展示元数据）。 */
    otherIdentity?: string;
    /** 玩家可读的补充关系说明，不替代关系规则。 */
    fullDescription?: string;
}

export interface RelationshipChangeCandidate {
    source: string;
    target: string;
    type: string;
    sourceIdentity?: string;
    targetIdentity?: string;
    fullDescription?: string;
    /** 必须是当前故事正文中的逐字证据片段。 */
    evidence: string;
}

export interface DualCultivationGrowthContributionSnapshot {
    characterId: string;
    characterName: string;
    selectedAbilityIds: string[];
    selectedAbilityNames: string[];
    startingCultivationTier: number;
    baseCultivationEpPerHour: number;
    aptitudeMultiplier: number;
    mainHeartGrowthBonusBps: number;
    charmBonusBps: number;
    dualCultivationGrowthBonusBps: number;
    baselinePassiveCultivationEpPerHour: number;
    totalEpPerHour: number;
}

export interface DualCultivationSceneSnapshot {
    schemaVersion: 1;
    rulesetId: string;
    durationHours: number;
    femaleAverageCharm: number;
    protagonistCharm: number;
    protagonist: DualCultivationGrowthContributionSnapshot;
    participants: DualCultivationGrowthContributionSnapshot[];
}

export interface StorySegment {
    id: string;
    story: string;
    choices: string[];
    interactionChoices?: string[];
    groundingChunks?: { web: { uri: string; title: string } }[];
    charactersInScene?: { name: string; gender: string; }[];
    itemsInScene?: Omit<Item, 'id' | 'stats' | 'value'>[];
    isInteractionSegment?: boolean;
    audioUrl?: string;
    affinityChanges?: { source: string; target: string; change: number; reason: string; }[];
    /** 剧情模式的关系候选；提交前须经证据、端点和领域规则校验。 */
    relationshipChanges?: RelationshipChangeCandidate[];
    /** Server-authored PRE-04 calculation snapshot; never accepted from the AI DTO. */
    dualCultivationScene?: DualCultivationSceneSnapshot;
}

export interface WorldEvent {
    id: string;
    turn: number;
    description: string;
    /** player = 玩家触发仅记录；rumor = 系统传闻待确认；confirmed = 已确认改世界 */
    status?: 'player' | 'rumor' | 'confirmed';
}

export interface Goal {
    id: string;
    description: string;
}

export interface Rumor {
    id: string;
    description: string;
}

export interface KeyValueData {
    key: string;
    value: string;
}

export type CharacterStats = KeyValueData[];
export type CharacterAttributes = KeyValueData[];

export interface CombatStats {
    // Qualitative Stats
    cultivationLevel: TieredStat;
    spirit: TieredStat;
    enlightenment: TieredStat;
    strength: TieredStat;
    agility: TieredStat;
    constitution: TieredStat;
    goldControl: TieredStat;
    woodControl: TieredStat;
    waterControl: TieredStat;
    fireControl: TieredStat;
    earthControl: TieredStat;
    windControl: TieredStat;
    thunderControl: TieredStat;

    // Aptitudes
    cultivationAptitude: AptitudeStat;
    spiritAptitude: AptitudeStat;
    enlightenmentAptitude: AptitudeStat;
    strengthAptitude: AptitudeStat;
    agilityAptitude: AptitudeStat;
    constitutionAptitude: AptitudeStat;
    charmAptitude: AptitudeStat;
    goldAffinityAptitude: AptitudeStat;
    woodAffinityAptitude: AptitudeStat;
    waterAffinityAptitude: AptitudeStat;
    fireAffinityAptitude: AptitudeStat;
    earthAffinityAptitude: AptitudeStat;
    windAffinityAptitude: AptitudeStat;
    thunderAffinityAptitude: AptitudeStat;
    
    // Energy Points (EP) for internal calculation
    cultivationEP: number;
    spiritEP: number;
    /** Signed initial/progression offset from cultivation-linked spirit EP. */
    spiritEPProgressionOffset?: number;
    enlightenmentEP: number;
    strengthEP: number;
    agilityEP: number;
    constitutionEP: number;

    // Calculated Parameters (Base)
    basePhysicalDamage: number;
    baseEnergyDamage: number;
    baseMentalDamage: number;
    baseDodgeRate: number;
    baseHitRate: number;
    baseExternalDamageReduction: number;
    baseInternalDamageReduction: number;
    /** Optional for legacy saves; absent energy resistance falls back to internal resistance. */
    baseEnergyDamageReduction?: number;
    baseExternalHealth: number;
    baseInternalHealth: number;

    // Calculated Parameters (Total)
    totalPhysicalDamage: number;
    totalEnergyDamage: number;
    totalMentalDamage: number;
    totalDodgeRate: number;
    totalHitRate: number;
    totalExternalDamageReduction: number;
    totalInternalDamageReduction: number;
    /** Optional for legacy saves; calculated projections always populate this channel. */
    totalEnergyDamageReduction?: number;
    totalExternalHealth: number;
    totalInternalHealth: number;
}

export enum MaleBodyType {
    NORMAL = '普通',
    SLIM = '消瘦',
    ATHLETIC = '矫健',
    ROBUST = '健壮',
    STANDARD = '标准',
}
export const MaleBodyTypeOptions = Object.values(MaleBodyType);

export enum FemaleBodyType {
    NORMAL = '普通',
    SLENDER = '高挑美丽',
    CURVY = '曲线迷人',
    VOLUPTUOUS = '风情曼妙',
    VOLUPTUOUS_SEDUCTION = '情欲诱惑',
}
export const FemaleBodyTypeOptions = Object.values(FemaleBodyType);


export interface Character {
    /** Stable identity. Optional only to allow safe hydration of pre-V20.3 saves. */
    characterId?: string;
    /** Monotonic aggregate version for optimistic command validation. */
    entityVersion?: number;
    /** Signed spirit-progression offset semantics; absent legacy saves use v1 migration behavior. */
    /** Spirit progression rule marker; v2 saves require signed-offset migration compatibility. */
    spiritProgressionRuleVersion?: 2 | 4;
    name: string;
    gender: string;
    age: number;
    ageInDays: number;
    lifespanDays: number;
    description: string;
    descriptionAddOnly?: boolean;
    height: string;
    bodyType: MaleBodyType | FemaleBodyType | string;
    location: Location;
    personalityTraitsText: string;
    personalityTraitsAddOnly?: boolean;
    motivation: string;
    charm: number;
    portraitUrl?: string;
    fullBodyPortraitUrl?: string;
    stats: CharacterStats;
    attributes: CharacterAttributes;
    assets: PlayerAssets;
    skills: Skill[];
    professions: Profession[];
    combatStats: CombatStats;
    affinities: AutonomousAffinityRecord[];
    preferences: { text: string; isLocked: boolean; };
    relationships: CharacterRelationshipRecord[];
    equipment: Partial<Record<EquipmentSlot, Item | null>>;
    isFollowed: boolean; // 法则归正: '关注'状态的核心标志
    /** Current combat resources are separate from max/derived combatStats. */
    combatResources?: {
        currentExternalHealth: number;
        currentInternalHealth: number;
    };
    combatStatus?: 'active' | 'defeated';
    /** Deterministic scheduler projection; optional for older saves. */
    currentActivity?: string;
    lastWorldSimulationAt?: number;
}

// Helper type for what the AI returns as a story segment
export type StorySegmentFromAI = Omit<StorySegment, 'id' | 'isInteractionSegment' | 'audioUrl' | 'dualCultivationScene'>;

export interface GameDataPayload {
    storySegment?: StorySegmentFromAI;
    storySegments?: StorySegmentFromAI[];
    protagonist: Omit<Character, 'portraitUrl' | 'fullBodyPortraitUrl' | 'equipment' | 'affinities'>;
}

export enum AIPlatform {
    GEMINI = 'gemini',
    AIHUBMIX = 'aihubmix',
    TOKENFLUX = 'tokenflux',
    /** 任意 OpenAI 兼容接口（自定义 Base URL / Key / Model） */
    CUSTOM = 'custom',
}

// Unified config for OpenAI-compatible text-only platforms
export interface OpenAICompatibleConfig {
    textApiUrl: string;
    textApiKey: string;
    textModel: string;
    temperature?: number;
    topP?: number;
    contextWindow?: number;
}

export interface SiliconCloudConfig {
    apiUrl: string;
    apiKey: string;
    model: string;
    voice: string;
}

export type AIConfig =
    | { platform: AIPlatform.GEMINI; apiKey?: string; speechConfig?: SiliconCloudConfig }
    | { platform: AIPlatform.AIHUBMIX; config: OpenAICompatibleConfig; speechConfig?: SiliconCloudConfig }
    | { platform: AIPlatform.TOKENFLUX; config: OpenAICompatibleConfig; speechConfig?: SiliconCloudConfig }
    | { platform: AIPlatform.CUSTOM; config: OpenAICompatibleConfig; speechConfig?: SiliconCloudConfig };

export interface VideoFile {
    id: number;
    name: string;
    file: File;
}

export interface ImageFile {
    id: number;
    name: string;
    file: File;
}

export interface CharacterImage {
    id: string; // Composite key: `${characterName}_${imageType}`
    file: File;
}

export interface AudioFile {
    id: number;
    name: string;
    audioBlob: Blob;
}

/** 仅女性 NPC 使用的性爱状态卡（不用于主角与非女性角色） */
export interface EroticStatusCard {
    characterName: string;
    identity: string;
    appearance: string;
    attire: string;
    personality: string;
    fetishes: string;
    currentMood: string;
    currentThought: string;
    desireValue: number; // 0-100
    bodyDetails: {
        lips: string;
        breasts: string;
        vagina: string;
        hips: string;
        anus: string;
        legs: string;
        pose: string;
    };
    stats: {
        totalOrgasmsWithProtagonist: number;
        sceneOrgasms: number;
        totalCreampies: number;
        sceneCreampies: number;
    };
    updatedAtSegmentId?: string;
}
