import '../domain/mediaModelExtensions';
import { useRelationStore, getDirectedAffinity } from '../stores/useRelationStore';
import { collectCurrentRelationshipPairTypes, syncRelationshipPair, removeAffinityPair } from '../services/authoritativeRelationshipService';
import { updateCharacterAuthoritatively } from '../services/authoritativeCharacterService';
import { isFemaleSex, isMaleSex } from '../services/genderUtils';
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { Character, CharacterRelationshipRecord, KeyValueData, CombatStats, MaleBodyTypeOptions, FemaleBodyTypeOptions, EquipmentSlot, Item, Profession, AutonomousAffinityRecord, RelationshipState, TieredStat, FemaleBodyType } from '../types';
import { findMirroredRelationshipPresentationConflicts, fingerprintMirroredRelationshipPresentation, type RelationshipPresentationInput } from '../domain/relationshipPresentation';
import type { DerivedEPAttribute } from '../domain/v213ModelExtensions';
import '../domain/v213ModelExtensions';
import '../domain/v214ModelExtensions';
import '../domain/v216ModelExtensions';
import '../domain/v217ModelExtensions';
import { isTechniqueRuntimeSupported, techniqueLoadoutSlotForAbility, normalizeTechniqueLoadout, getTechniqueExtraSlotCapacity, countTechniqueExtraSlots, resolveTechniqueModeForAbility, isExplicitTechniqueModeForAbility, type TechniqueEffectKind, type TechniqueLoadoutSlot } from '../domain/techniqueRules';
import type { TechniqueEffectMode } from '../domain/techniqueTemplateRules';
import { allWorldFactions } from '../domain/worldTerritory';
import { ensureCharacterProfileMemory, updateCharacterProfileInitial, updateCharacterProfileMode, buildCharacterBehaviorProfile } from '../domain/characterProfileRules';
import { ensureCharacterActivityTimeline, buildCharacterActivityReport } from '../domain/characterTimelineRules';
import { CHARACTER_PROFILE_POLICY_V1 } from '../domain/characterProfilePolicy';
import { matchesCharacterRegistrySearch } from '../domain/characterIdentityRules';
import { setCharacterPreventDeath, setCharacterProtagonistExclusive } from '../services/characterPolicyService';
import LoadingIndicator from './LoadingIndicator';
import EditableNameButton from './EditableNameButton';
import EditableStat from './EditableStat';
import InventoryScreen from './InventoryScreen';
import AssetScreen from './AssetScreen'; // Import the new component
import PortraitLibraryModal from './PortraitLibraryModal';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { ABILITY_CATEGORY_CATALOG, ELEMENTAL_AFFINITIES, isAbilityBook, normalizeAbilityList, type AbilityCategory, type AbilityDamageMode, type AbilityRecord, type ElementalAffinity } from '../domain/abilityCatalog';
import { resolveTechniqueRuntimeState, type TechniqueProgressionRecord } from '../domain/techniqueProgressionRules';
import { formatCombatChannel, resolveCombatAbilityProfile } from '../domain/combatAbilityRules';
import * as actionHandler from '../services/actionHandler';
import { executeCombatEscape } from '../services/combatService';
import { captureCharacter, getEligibleRansomFactionIds, getEligibleRansomPayerCharacterIds, killCharacterAndCollectLoot, releaseCapturedCharacter, settleRansom } from '../services/combatDispositionService';
import { TIER_NAMES_MAP, SUB_TIER_NAMES_MAP, mapAffinityValueToState } from '../services/systemCalculator';
import { useWorldStore } from '../stores/useWorldStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useGameStore } from '../stores/useGameStore';
import OrganizationAffiliationPanel from './OrganizationAffiliationPanel';
import { isEroticAttireSlot } from '../domain/equipmentRules';
import TechniqueLibraryPanel from './TechniqueLibraryPanel';
import { grantInitialTechniqueFromLibrary } from '../services/abilityService';


// ==================================
//  Constants & Styles
// ==================================

const APTITUDE_TIERS: Readonly<import('../types').AptitudeStat[]> = [ { name: '普通', tier: 1 }, { name: '优秀', tier: 2 }, { name: '精英', tier: 3 }, { name: '天才', tier: 4 }, { name: '传说', tier: 5 }, ];
const MALE_CHARM_TIERS: Readonly<import('../types').AptitudeStat[]> = [ { name: '普通容貌资质', tier: 1 }, { name: '较好容貌资质', tier: 2 }, { name: '优秀容貌资质', tier: 3 }, { name: '俊秀容貌资质', tier: 4 }, { name: '英俊容貌资质', tier: 5 }, ];
const FEMALE_CHARM_TIERS: Readonly<import('../types').AptitudeStat[]> = [ { name: '普通容貌资质', tier: 1 }, { name: '秀美容貌资质', tier: 2 }, { name: '美艳容貌资质', tier: 3 }, { name: '柔美容貌资质', tier: 4 }, { name: '绝美容貌资质', tier: 5 }, ];
const APTITUDE_STYLES: { [key: number]: string } = { 1: 'bg-white text-black hover:bg-gray-200', 2: 'bg-blue-500 text-white hover:bg-blue-400', 3: 'bg-yellow-400 text-black hover:bg-yellow-300', 4: 'bg-purple-500 text-white hover:bg-purple-400', 5: 'bg-red-500 text-white hover:bg-red-400', };
const RARITY_STYLES: { [key: number]: string } = { 1: 'border-gray-400', 2: 'border-blue-500', 3: 'border-yellow-400', 4: 'border-purple-500', 5: 'border-red-500', };
const AFFINITY_CARD_STYLE = 'bg-gray-700';
const STATE_STYLES: { [key: string]: string } = {
    [RelationshipState.HATRED]: 'text-red-400', [RelationshipState.DISGUST]: 'text-red-500', [RelationshipState.ANTAGONISM]: 'text-orange-400',
    [RelationshipState.INDIFFERENCE]: 'text-gray-400', [RelationshipState.NEUTRAL]: 'text-gray-300', [RelationshipState.NORMAL]: 'text-gray-200',
    [RelationshipState.FRIENDLY]: 'text-green-400', [RelationshipState.GOODWILL]: 'text-green-300', [RelationshipState.FAMILIAR]: 'text-cyan-300', [RelationshipState.DEVOTION]: 'text-cyan-200 font-bold',
};

// ==================================
//  Reusable UI Components
// ==================================

const Section: React.FC<{ title: string; children: React.ReactNode; rightContent?: React.ReactNode }> = ({ title, children, rightContent }) => (
    <div>
        <div className="flex justify-between items-center mb-2 border-b border-gray-700 pb-1">
            <h3 className="text-lg font-semibold text-indigo-300">{title}</h3>
            {rightContent}
        </div>
        {children}
    </div>
);

const CombatStatRow: React.FC<{ label: string; value: number | string }> = ({ label, value }) => (
    <div className="flex justify-between items-center bg-gray-900 p-2 rounded text-sm">
        <span className="text-gray-400">{label}</span>
        <span className="font-mono text-white">{typeof value === 'number' ? value.toFixed(0) : value}</span>
    </div>
);

const CombatStatsPanel: React.FC<{ character: Character, onUpdate: (fieldPath: string, newValue: any) => void; tieredStatOptions: readonly string[]; }> = ({ character, onUpdate, tieredStatOptions }) => {
    const { combatStats } = character;

    const renderEditableTieredStat = (label: string, field: keyof CombatStats) => {
        const value = (combatStats[field] as TieredStat) || { name: '未入阶', tier: 0, subTier: 0 };
        return ( <EditableStat label={label} value={value.name} onSave={(newName) => { onUpdate(`combatStats.${field}.name`, newName); }} valueClassName="bg-white text-black hover:bg-gray-200" options={tieredStatOptions} /> );
    };

    const renderReadOnlyTieredStat = (label: string, field: keyof CombatStats) => {
        const value = (combatStats[field] as TieredStat) || { name: '未入阶', tier: 0, subTier: 0 };
        return ( <div className="flex gap-x-2 text-sm items-center"> <dt className="font-medium text-gray-400 whitespace-nowrap">{label}</dt> <dd className="text-gray-200 flex-grow"> <span className="w-full text-center block px-3 py-1 rounded shadow bg-gray-700">{value.name}</span> </dd> </div> );
    };
    const getDerivedEP = (key: DerivedEPAttribute): number => {
        if (key === 'enlightenment') return combatStats.enlightenmentEP;
        if (key === 'strength') return combatStats.strengthEP;
        if (key === 'agility') return combatStats.agilityEP;
        if (key === 'constitution') return combatStats.constitutionEP;
        return combatStats.derivedAttributeEPs?.[key] ?? combatStats.derivedEPBreakdowns?.[key]?.finalEP ?? 0;
    };
    const renderEditableEP = (label: string, key: DerivedEPAttribute) => (
        <EditableStat label={`${label} EP`} value={String(getDerivedEP(key))} onSave={value => {
            const parsed = Number(value);
            if (!Number.isFinite(parsed) || parsed < 0) return;
            if (key === 'enlightenment' || key === 'strength' || key === 'agility' || key === 'constitution') {
                onUpdate(`combatStats.${key === 'enlightenment' ? 'enlightenmentEP' : `${key}EP`}`, parsed);
            } else {
                onUpdate(`combatStats.derivedAttributeEPs.${key}`, parsed);
            }
        }} />
    );

    return (
    <Section title="战斗参数">
        <div className="p-3 bg-gray-900/50 rounded-lg space-y-4">
            <div>
                <h4 className="text-base font-semibold text-gray-300 mb-2">修为/属性等阶</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2">
                    {renderEditableTieredStat("修为境界", "cultivationLevel")}
                    {renderEditableTieredStat("精神等阶", "spirit")}
                    <div className="space-y-1">
                        {renderEditableTieredStat("悟性等阶", "enlightenment")}
                        {renderEditableEP("悟性", 'enlightenment')}
                        <p className="text-[11px] text-gray-500">基值 {Number(combatStats.derivedEPBreakdowns?.enlightenment?.baseEP ?? (combatStats as any).enlightenmentBaseEP ?? 0).toFixed(0)} · 派生 {Number(combatStats.derivedEPBreakdowns?.enlightenment?.derivedEP || 0).toFixed(0)} · 手动修正 {Number(combatStats.derivedEPAdjustments?.enlightenment ?? (combatStats as any).enlightenmentEPAdjustment ?? 0).toFixed(0)}</p>
                    </div>
                    <div className="space-y-1">{renderReadOnlyTieredStat("力量等阶", "strength")}{renderEditableEP("力量", 'strength')}</div>
                    <div className="space-y-1">{renderReadOnlyTieredStat("敏捷等阶", "agility")}{renderEditableEP("敏捷", 'agility')}</div>
                    <div className="space-y-1">{renderReadOnlyTieredStat("体质等阶", "constitution")}{renderEditableEP("体质", 'constitution')}</div>
                </div>
            </div>
             <div className="pt-2 border-t border-gray-700/50">
                <h4 className="text-base font-semibold text-gray-300 mb-2">元素掌控</h4>
                 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2">
                    <div className="space-y-1">{renderReadOnlyTieredStat("金", "goldControl")}{renderEditableEP("金", 'goldControl')}</div>
                    <div className="space-y-1">{renderReadOnlyTieredStat("木", "woodControl")}{renderEditableEP("木", 'woodControl')}</div>
                    <div className="space-y-1">{renderReadOnlyTieredStat("水", "waterControl")}{renderEditableEP("水", 'waterControl')}</div>
                    <div className="space-y-1">{renderReadOnlyTieredStat("火", "fireControl")}{renderEditableEP("火", 'fireControl')}</div>
                    <div className="space-y-1">{renderReadOnlyTieredStat("土", "earthControl")}{renderEditableEP("土", 'earthControl')}</div>
                    <div className="space-y-1">{renderReadOnlyTieredStat("风", "windControl")}{renderEditableEP("风", 'windControl')}</div>
                    <div className="space-y-1">{renderReadOnlyTieredStat("雷", "thunderControl")}{renderEditableEP("雷", 'thunderControl')}</div>
                </div>
            </div>
            <div className="pt-2 border-t border-gray-700/50">
                <h4 className="text-base font-semibold text-gray-300 mb-2">最终战斗参数</h4>
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
                    <CombatStatRow label="物理伤害" value={combatStats.totalPhysicalDamage} />
                    <CombatStatRow label="能量伤害" value={combatStats.totalEnergyDamage} />
                    <CombatStatRow label="精神伤害" value={combatStats.totalMentalDamage} />
                    <CombatStatRow label="闪避" value={combatStats.totalDodgeRate} />
                    <CombatStatRow label="命中" value={combatStats.totalHitRate} />
                    <CombatStatRow label="外伤害减免" value={combatStats.totalExternalDamageReduction} />
                    <CombatStatRow label="内伤害减免" value={combatStats.totalInternalDamageReduction} />
                    <CombatStatRow label="外伤害总承受" value={combatStats.totalExternalHealth} />
                    <CombatStatRow label="内伤害总承受" value={combatStats.totalInternalHealth} />
                </div>
            </div>
        </div>
    </Section>
);
};


const EquipmentPanel: React.FC<{ character: Character; isProtagonist: boolean }> = ({ character, isProtagonist }) => {
    const [inventorySlot, setInventorySlot] = useState<EquipmentSlot | null>(null);
    const protagonistId = useCharacterStore(state => state.protagonistId);
    
    const handleEquip = (item: Item) => {
        if (!inventorySlot) return Promise.reject(new Error('未选择装备槽位。'));
        return actionHandler.equipItem(character.characterId || character.name, item, inventorySlot);
    };
    const handleUnequip = (slot: EquipmentSlot) => {
        if (!character.equipment[slot]) return;
        void actionHandler.unequipItem(character.characterId || character.name, slot).catch(error => {
            useGameStore.getState()._setError(error instanceof Error ? error.message : String(error));
        });
    };
    
    const renderSlot = (slot: EquipmentSlot, className: string = "") => {
        const item = character.equipment?.[slot];
        const charmRequirementMet = !isEroticAttireSlot(slot) || Number(character.charm) >= 70;
        return (
            <div key={slot} className={`relative ${className}`}>
                <button onClick={() => setInventorySlot(slot)} disabled={!charmRequirementMet} title={!charmRequirementMet ? '女性 NPC 魅力值达到 70 后才可装备' : undefined} className={`w-full h-20 rounded-lg border-2 border-dashed flex flex-col items-center justify-center p-2 text-center transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${item ? RARITY_STYLES[item.grade.rarityTier] : 'border-gray-600 hover:border-indigo-500 hover:bg-gray-700/50'}`}>
                    <span className={`text-xs font-semibold ${item ? 'text-white' : 'text-gray-500'}`}>{slot}</span>
                    {item && <span className="text-sm font-bold truncate block w-full">{item.name}</span>}
                </button>
                {item && <button onClick={() => handleUnequip(slot)} className="absolute -top-2 -right-2 w-6 h-6 bg-red-600 text-white rounded-full flex items-center justify-center text-xs font-bold hover:bg-red-500" title={`卸下 ${item.name}`}>&times;</button>}
            </div>
        );
    };

    // These slots exist only on female NPCs; visibility is independent of charm.
    const canWearEroticAttire = !isProtagonist && isFemaleSex(character.gender);

    return (
        <Section title="装备">
            <div className="grid grid-cols-4 gap-4">
                {renderSlot(EquipmentSlot.LEFT_HAND, "col-start-1")}
                {renderSlot(EquipmentSlot.RIGHT_HAND, "col-start-4")}
                {renderSlot(EquipmentSlot.CLOTHES, "col-start-2 col-span-2")}
                {renderSlot(EquipmentSlot.SHOES, "col-start-2 col-span-2")}
                {renderSlot(EquipmentSlot.RING, "col-start-1")}
                {renderSlot(EquipmentSlot.NECKLACE, "col-start-4")}
                {renderSlot(EquipmentSlot.SPECIAL, "col-span-4")}
                {canWearEroticAttire && renderSlot(EquipmentSlot.LINGERIE, "col-start-1 col-span-2")}
                {canWearEroticAttire && renderSlot(EquipmentSlot.STOCKINGS, "col-start-3 col-span-2")}
            </div>
            {inventorySlot && <InventoryScreen onClose={() => setInventorySlot(null)} equipmentSlotFilter={inventorySlot} ownerCharacterId={character.characterId === protagonistId ? null : character.characterId || null} onEquip={handleEquip} />}
        </Section>
    );
};

const AptitudePanel: React.FC<{ character: Character; onUpdate: (fieldPath: string, newValue: any) => void; }> = ({ character, onUpdate }) => {
    const { combatStats } = character;
    const isMale = isMaleSex(character.gender);
    const charmAptitudeTiers = isMale ? MALE_CHARM_TIERS : FEMALE_CHARM_TIERS;
    const renderAptitudeStat = (label: string, field: keyof CombatStats, tiers: Readonly<import('../types').AptitudeStat[]>) => {
        const value = (combatStats[field] as import('../types').AptitudeStat) || tiers[0];
        return ( <EditableStat label={label} value={value.name} onSave={(newName) => { const selected = tiers.find(t => t.name === newName) || tiers[0]; onUpdate(`combatStats.${field}`, selected); }} valueClassName={APTITUDE_STYLES[value.tier] || 'bg-white text-black'} options={tiers.map(t => t.name)} /> );
    };

    return (
        <Section title="人物资质">
            <div className="p-3 bg-gray-900/50 rounded-lg space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2">
                    {renderAptitudeStat(isMale ? "男性魅力资质" : "女性魅力资质", "charmAptitude", charmAptitudeTiers)}
                    {renderAptitudeStat("修为资质", "cultivationAptitude", APTITUDE_TIERS)}
                    {renderAptitudeStat("悟性资质", "enlightenmentAptitude", APTITUDE_TIERS)}
                    {renderAptitudeStat("精神资质", "spiritAptitude", APTITUDE_TIERS)}
                    {renderAptitudeStat("力量资质", "strengthAptitude", APTITUDE_TIERS)}
                    {renderAptitudeStat("敏捷资质", "agilityAptitude", APTITUDE_TIERS)}
                    {renderAptitudeStat("体质资质", "constitutionAptitude", APTITUDE_TIERS)}
                </div>
                <h4 className="text-base font-semibold text-gray-300 pt-2 border-t border-gray-700/50">元素亲和</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2">
                    {renderAptitudeStat("金", "goldAffinityAptitude", APTITUDE_TIERS)}
                    {renderAptitudeStat("木", "woodAffinityAptitude", APTITUDE_TIERS)}
                    {renderAptitudeStat("水", "waterAffinityAptitude", APTITUDE_TIERS)}
                    {renderAptitudeStat("火", "fireAffinityAptitude", APTITUDE_TIERS)}
                    {renderAptitudeStat("土", "earthAffinityAptitude", APTITUDE_TIERS)}
                    {renderAptitudeStat("风", "windAffinityAptitude", APTITUDE_TIERS)}
                    {renderAptitudeStat("雷", "thunderAffinityAptitude", APTITUDE_TIERS)}
                </div>
            </div>
        </Section>
    );
};

const ABILITY_GROUP_LABELS: Record<string, string> = {
    life_profession: '生活/职业技能', combat: '战斗技能', cultivation_profession: '修行职业技能',
    technique: '功法', spirit_technique: '精神功法', secret_art: '秘术/绝学',
};

const AUXILIARY_EFFECT_LABELS: Record<string, string> = {
    amplification: '增幅类', escape: '遁法类', longevity: '延寿类（稀有）',
    dualCultivation: '双修类', enlightenment: '悟性类',
};

function abilitySubcategoryDisplay(ability: { category: string; subCategory: string; effectProfile?: Record<string, unknown> }): string {
    if (ability.category === 'technique' && ability.subCategory === '辅助功法') {
        const kind = String(ability.effectProfile?.techniqueEffectKind || 'amplification');
        return `辅修功法 · ${AUXILIARY_EFFECT_LABELS[kind] || '增幅类'}`;
    }
    return ability.subCategory;
}

function abilityProgressDisplay(ability: AbilityRecord, character: Character): string {
    const isTechnique = ['technique', 'spirit_technique', 'secret_art'].includes(ability.category);
    if (!isTechnique || ability.progressionModelVersion !== 2) return `${ability.tier}阶`;
    try {
        const state = resolveTechniqueRuntimeState(ability as unknown as TechniqueProgressionRecord, {
            cultivationTier: character.combatStats.cultivationLevel.tier,
            spiritTier: character.combatStats.spirit?.tier ?? 0,
            enlightenmentTier: Number.isInteger(character.combatStats.enlightenment?.tier)
                ? Number(character.combatStats.enlightenment?.tier) : 1,
        });
        const realms = ['未定', '初境', '中境', '后境', '大圆满', '超然境'];
        return `运行 ${state.effectiveRuntimeTier}阶 / 潜力 ${state.potentialTier}阶 · ${realms[state.masteryRealm] || '未定'}`;
    } catch {
        return `运行数据待校验 / 潜力 ${ability.potentialTier ?? ability.tier}阶`;
    }
}

const SkillPanel: React.FC<{ character: Character }> = ({ character }) => {
    const [selectedBookId, setSelectedBookId] = useState('');
    const [teachingTargetId, setTeachingTargetId] = useState('');
    const [transferTargetId, setTransferTargetId] = useState('__protagonist__');
    const [trainingHours, setTrainingHours] = useState(1);
    const [busyKey, setBusyKey] = useState('');
    const [message, setMessage] = useState('');
    const [insightCategory, setInsightCategory] = useState<AbilityCategory>('technique');
    const [insightSubCategory, setInsightSubCategory] = useState('主修心法');
    const [insightName, setInsightName] = useState('');
    const [insightDescription, setInsightDescription] = useState('');
    const [insightTier, setInsightTier] = useState(1);
    const [insightQuality, setInsightQuality] = useState(1);
    const [insightDamageMode, setInsightDamageMode] = useState<AbilityDamageMode>('energy');
    const [insightCombatChannel, setInsightCombatChannel] = useState<'physical' | 'elemental_energy' | 'pure_energy' | 'mental' | 'hybrid' | 'utility'>('physical');
    const [insightElements, setInsightElements] = useState<ElementalAffinity[]>([]);
    const [insightMinAptitude, setInsightMinAptitude] = useState(1);
    const [insightLifespanYears, setInsightLifespanYears] = useState(1);
    const [insightEffectKind, setInsightEffectKind] = useState<TechniqueEffectKind>('amplification');
    const [insightDualSkillMode, setInsightDualSkillMode] = useState<TechniqueEffectMode>('state');
    const [showInitialTechniqueLibrary, setShowInitialTechniqueLibrary] = useState(false);
    const gameTimeInHours = useGameStore(state => state.gameTimeInHours);
    const techniqueDefinitions = useWorldStore(state => state.techniqueLibrary || []);
    const globalInventory = useInventoryStore(state => state.inventory);
    const personalInventories = useCharacterInventoryStore(state => state.inventories);
    const protagonistId = useCharacterStore(state => state.protagonistId);
    const rosterVersion = useCharacterStore(state => state.version);
    const recipients = useMemo(() => useCharacterStore.getState().getAllCharacters()
        .filter(candidate => candidate.characterId && candidate.characterId !== character.characterId), [rosterVersion, character.characterId]);
    const inventory = character.characterId === protagonistId
        ? globalInventory : personalInventories[character.characterId || ''] || [];
    const legacyEquippedBooks = Object.values(character.equipment || {}).filter((item): item is Item => !!item && isAbilityBook(item));
    const books = useMemo(() => [...inventory, ...legacyEquippedBooks].filter(isAbilityBook)
        .filter((book, index, all) => all.findIndex(candidate => candidate.id === book.id) === index), [inventory, character.equipment]);
    const abilities = useMemo(() => normalizeAbilityList(character.skills as unknown[]), [character.skills]);
    const isProtagonist = character.characterId === protagonistId;
    const canCreateDualCultivation = !isProtagonist && isFemaleSex(character.gender);
    const techniqueIsDualMarked = (ability: AbilityRecord): boolean => ability.dualCultivation === true
        || ability.subCategory === '双修' || ability.effectProfile?.techniqueEffectKind === 'dualCultivation';
    const techniqueIsFemaleOnly = (ability: AbilityRecord): boolean => ability.femaleOnly === true || techniqueIsDualMarked(ability);
    const techniqueIsFemaleNpcOnly = (ability: AbilityRecord): boolean => ability.femaleNpcOnly === true || techniqueIsDualMarked(ability);
    const canCharacterUseAbility = (ability: AbilityRecord): boolean =>
        (!techniqueIsFemaleOnly(ability) || isFemaleSex(character.gender))
        && (!techniqueIsFemaleNpcOnly(ability) || (!isProtagonist && isFemaleSex(character.gender)));
    const techniqueModeFor = (ability: AbilityRecord) => resolveTechniqueModeForAbility(ability as unknown as Record<string, unknown>);
    const explicitTechniqueModeFor = (ability: AbilityRecord) => isExplicitTechniqueModeForAbility(ability as unknown as Record<string, unknown>);
    const canUseTechniqueDirectly = (ability: AbilityRecord): boolean => {
        if (!explicitTechniqueModeFor(ability)) return true;
        const mode = techniqueModeFor(ability);
        return mode === 'state' && ability.category === 'secret_art' && ability.subCategory === '延寿';
    };
    const techniqueModeDescription = (ability: AbilityRecord): string => {
        if (!explicitTechniqueModeFor(ability)) return '';
        const mode = techniqueModeFor(ability);
        if (!mode) return ' · 模式无效';
        if (techniqueIsDualMarked(ability)) return ' · 双修场景专用';
        if (mode === 'state') return ability.category === 'secret_art' && ability.subCategory === '延寿'
            ? ' · 状态型 · 可启用一次' : ' · 状态型 · 掌握后自动生效';
        if (mode === 'passive') return ' · 被动型 · 装备后生效';
        return ' · 主动型 · 战斗中使用';
    };
    const techniqueLoadout = normalizeTechniqueLoadout(character.activeTechniqueLoadout, abilities, {
        activeCultivationMethodId: character.activeCultivationMethodId,
        activeDefenseTechniqueId: character.activeDefenseTechniqueId,
        activeMovementTechniqueId: character.activeMovementTechniqueId,
    });
    const extraTechniqueSlotsUsed = countTechniqueExtraSlots(techniqueLoadout);
    const extraTechniqueSlotsCapacity = getTechniqueExtraSlotCapacity(character.combatStats.enlightenment?.tier);

    const run = async (key: string, action: () => Promise<unknown>, successText: string) => {
        if (busyKey) return;
        setBusyKey(key);
        setMessage('');
        try {
            await action();
            setMessage(successText);
        } catch (error) {
            setMessage(error instanceof Error ? error.message : '技能操作失败。');
        } finally {
            setBusyKey('');
        }
    };

    const groupOrder = ['life_profession', 'combat', 'cultivation_profession', 'technique', 'spirit_technique', 'secret_art'];
    const insightCategoryDefinition = ABILITY_CATEGORY_CATALOG.find(entry => entry.id === insightCategory)!;
    const availableInsightSubCategories = insightCategoryDefinition.subCategories.filter(sub => !(insightCategory === 'secret_art' && sub === '双修') || canCreateDualCultivation);
    const effectiveInsightSubCategory = availableInsightSubCategories.includes(insightSubCategory) ? insightSubCategory : availableInsightSubCategories[0];
    const usesElementAffinity = (insightCategory === 'combat' && effectiveInsightSubCategory === '元素攻防')
        || (insightCategory === 'technique' && effectiveInsightSubCategory === '杀法')
        || (insightCategory === 'secret_art' && effectiveInsightSubCategory === '爆发绝招');
    const needsDamageMode = (insightCategory === 'technique' && effectiveInsightSubCategory === '杀法')
        || (insightCategory === 'combat' && ['兵器', '徒手', '元素攻防', '能量攻防'].includes(effectiveInsightSubCategory));
    const insightIsTechniqueCategory = ['technique', 'spirit_technique', 'secret_art'].includes(insightCategory);
    const insightNeedsRareGate = insightCategory === 'secret_art' && ['增强资质', '爆发绝招'].includes(effectiveInsightSubCategory) && (insightTier < 7 || insightQuality < 4);
    const insightDualBlocked = (insightCategory === 'secret_art' && effectiveInsightSubCategory === '双修'
        || insightCategory === 'technique' && effectiveInsightSubCategory === '辅助功法' && insightEffectKind === 'dualCultivation') && !canCreateDualCultivation;
    const effectiveTechniqueEffectKind = insightCategory === 'technique' && effectiveInsightSubCategory === '辅助功法' ? insightEffectKind : undefined;
    const insightSupportsDualSkillMode = canCreateDualCultivation
        && (insightCategory === 'technique' && effectiveInsightSubCategory === '辅助功法' && insightEffectKind === 'dualCultivation'
            || insightCategory === 'secret_art' && effectiveInsightSubCategory === '双修');
    const insightUnsupported = insightIsTechniqueCategory && (!isTechniqueRuntimeSupported(insightCategory, effectiveInsightSubCategory, effectiveTechniqueEffectKind) || insightNeedsRareGate || insightDualBlocked);
    const canAutoGenerateInsight = insightIsTechniqueCategory && !insightUnsupported;
    return (
        <>
        <Section title="技能与功法管理">
            <div className="p-3 bg-gray-900/50 rounded-lg space-y-4">
                {gameTimeInHours === 0 && <div className="rounded border border-cyan-800 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-semibold text-cyan-300">开局初始功法授予</h4>
                        <button type="button" disabled={!!busyKey || !techniqueDefinitions.some(row => row.status === 'active')}
                            onClick={() => setShowInitialTechniqueLibrary(true)} className="rounded bg-cyan-800 px-3 py-2 text-xs text-white disabled:opacity-40">从统一功法库选择并授予</button>
                    </div>
                    <p className="text-xs text-gray-400">仅在世界时间仍为 0 小时的开局配置窗口可用；直接授予所选角色的技能记录，不消耗书籍或游戏时间。仍须满足性别、修为、悟性、资质、职业和前置能力条件；双修功法仅能授予符合规则的女性 NPC。授予来源与定义版本会随角色存档保存。</p>
                    {!techniqueDefinitions.some(row => row.status === 'active') && <p className="text-xs text-amber-300">统一功法库当前没有可授予的有效定义。</p>}
                </div>}
                <div className="rounded border border-indigo-800 p-3 space-y-3">
                    <h4 className="font-semibold text-indigo-300">悟道创造能力</h4>
                    <p className="text-xs text-gray-400">悟道会按正式功法模板生成可运行的能力定义；也可自行填写名称和说明。仍需满足悟性、修为、资质与元素亲和条件，并消耗与能力等阶对应的游戏时间。</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label className="text-xs text-gray-300">能力类别
                            <select value={insightCategory} onChange={event => { const next = event.target.value as AbilityCategory; setInsightCategory(next); const nextDefinition = ABILITY_CATEGORY_CATALOG.find(entry => entry.id === next); setInsightSubCategory(nextDefinition?.subCategories[0] || ''); }} className="block w-full mt-1 bg-gray-800 border border-gray-600 rounded px-2 py-2 text-sm text-white">
                                {ABILITY_CATEGORY_CATALOG.map(entry => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
                            </select>
                        </label>
                        <label className="text-xs text-gray-300">能力子类
                            <select value={effectiveInsightSubCategory} onChange={event => setInsightSubCategory(event.target.value)} className="block w-full mt-1 bg-gray-800 border border-gray-600 rounded px-2 py-2 text-sm text-white">
                                {availableInsightSubCategories.map(sub => <option key={sub} value={sub}>{sub}</option>)}
                            </select>
                        </label>
                        <label className="text-xs text-gray-300">能力名称
                            <input value={insightName} onChange={event => setInsightName(event.target.value)} maxLength={48} className="block w-full mt-1 bg-gray-800 border border-gray-600 rounded px-2 py-2 text-sm text-white" placeholder={canAutoGenerateInsight ? '留空则按功法模板自动生成' : '输入原创能力名称'} />
                        </label>
                        <label className="text-xs text-gray-300">能力说明
                            <input value={insightDescription} onChange={event => setInsightDescription(event.target.value)} maxLength={240} className="block w-full mt-1 bg-gray-800 border border-gray-600 rounded px-2 py-2 text-sm text-white" placeholder={canAutoGenerateInsight ? '留空则自动生成规则说明' : '说明能力原理和用途'} />
                        </label>
                        <label className="text-xs text-gray-300">能力等阶
                            <select value={insightTier} onChange={event => setInsightTier(Number(event.target.value))} className="block w-full mt-1 bg-gray-800 border border-gray-600 rounded px-2 py-2 text-sm text-white">
                                {Array.from({ length: insightCategoryDefinition.maxTier }, (_, index) => index + 1).map(tier => <option key={tier} value={tier}>{tier}阶</option>)}
                            </select>
                        </label>
                        <label className="text-xs text-gray-300">品质
                            <select value={insightQuality} onChange={event => setInsightQuality(Number(event.target.value))} className="block w-full mt-1 bg-gray-800 border border-gray-600 rounded px-2 py-2 text-sm text-white">
                                {[1, 2, 3, 4, 5].map(tier => <option key={tier} value={tier}>品质{tier}</option>)}
                            </select>
                        </label>
                        {needsDamageMode && <label className="text-xs text-gray-300">攻击方式
                            <select value={insightDamageMode} onChange={event => setInsightDamageMode(event.target.value as AbilityDamageMode)} className="block w-full mt-1 bg-gray-800 border border-gray-600 rounded px-2 py-2 text-sm text-white">
                                <option value="physical">物理</option><option value="energy">能量</option><option value="dual">物理 + 能量</option>
                            </select>
                        </label>}
                        {insightCategory === 'secret_art' && effectiveInsightSubCategory === '爆发绝招' && <label className="text-xs text-gray-300">绝学战斗通道（必选）
                            <select value={insightCombatChannel} onChange={event => setInsightCombatChannel(event.target.value as typeof insightCombatChannel)} className="block w-full mt-1 bg-gray-800 border border-gray-600 rounded px-2 py-2 text-sm text-white">
                                <option value="physical">物理</option><option value="elemental_energy">元素能量</option><option value="pure_energy">纯能量</option><option value="mental">精神</option><option value="hybrid">混合</option><option value="utility">非直接攻击</option>
                            </select>
                        </label>}
                        {insightCategory === 'technique' && effectiveInsightSubCategory === '辅助功法' && <label className="text-xs text-gray-300">辅修功法效果类型
                            <select value={insightEffectKind} onChange={event => setInsightEffectKind(event.target.value as TechniqueEffectKind)} className="block w-full mt-1 bg-gray-800 border border-gray-600 rounded px-2 py-2 text-sm text-white">
                                <option value="amplification">增幅类</option><option value="escape">遁法类</option><option value="longevity">延寿类（稀有）</option>{canCreateDualCultivation && <option value="dualCultivation">双修类（女性专属）</option>}<option value="enlightenment">悟性类</option>
                            </select>
                        </label>}
                        {insightSupportsDualSkillMode && <label className="text-xs text-gray-300">双修技能效果模式
                            <select value={insightDualSkillMode} onChange={event => setInsightDualSkillMode(event.target.value as TechniqueEffectMode)} className="block w-full mt-1 bg-gray-800 border border-gray-600 rounded px-2 py-2 text-sm text-white">
                                <option value="state">状态增益（自动生效）</option><option value="active">主动双修技能（每轮选择）</option><option value="passive">被动双修技能（装备后生效）</option>
                            </select>
                        </label>}
                        <label className="text-xs text-gray-300">最低资质
                            <select value={insightMinAptitude} onChange={event => setInsightMinAptitude(Number(event.target.value))} className="block w-full mt-1 bg-gray-800 border border-gray-600 rounded px-2 py-2 text-sm text-white">
                                {[1, 2, 3, 4, 5].map(tier => <option key={tier} value={tier}>资质{tier}</option>)}
                            </select>
                        </label>
                    </div>
                    {insightCategory === 'secret_art' && effectiveInsightSubCategory === '延寿' && <label className="block text-xs text-gray-300">本次延寿年数（1-100 年，一次性）
                        <input type="number" min={1} max={100} value={insightLifespanYears} onChange={event => setInsightLifespanYears(Math.max(1, Math.min(100, Number(event.target.value) || 1)))} className="block w-full mt-1 bg-gray-800 border border-gray-600 rounded px-2 py-2 text-sm text-white" />
                    </label>}
                    {insightNeedsRareGate && <p className="text-xs text-amber-300">该类秘术必须达到七阶及以上且品质至少紫色（品质4）。</p>}
                    {insightDualBlocked && <p className="text-xs text-amber-300">双修功法仅女性 NPC 可以悟道和修行，主角及男性 NPC 不提供此选项。</p>}
                    {insightUnsupported && !insightNeedsRareGate && !insightDualBlocked && <p className="text-xs text-amber-300">该子类尚未满足确定性运行规则，当前不能生成无效功法。</p>}
                    {usesElementAffinity && <div className="flex flex-wrap gap-2">
                        <span className="text-xs text-gray-400">元素要求：</span>
                        {ELEMENTAL_AFFINITIES.map(element => <label key={element} className="text-xs text-gray-300 flex items-center gap-1"><input type="checkbox" checked={insightElements.includes(element)} onChange={event => setInsightElements(current => event.target.checked ? [...current, element] : current.filter(value => value !== element))} />{element}</label>)}
                    </div>}
                    <button type="button" disabled={!!busyKey || insightUnsupported || (!canAutoGenerateInsight && (!insightName.trim() || !insightDescription.trim()))} onClick={() => run('insight', () => actionHandler.createAbilityThroughInsight(character.characterId || character.name, { name: insightName, description: insightDescription, category: insightCategory, subCategory: effectiveInsightSubCategory, tier: insightTier, qualityTier: insightQuality, damageMode: needsDamageMode ? insightDamageMode : undefined, elementalAffinity: insightElements, minimumAptitudeTier: insightMinAptitude, techniqueEffectKind: insightCategory === 'technique' && effectiveInsightSubCategory === '辅助功法' ? insightEffectKind : undefined, effectMode: insightSupportsDualSkillMode ? insightDualSkillMode : undefined, effectProfile: insightCategory === 'secret_art' && effectiveInsightSubCategory === '延寿' ? { lifespanBonusDays: insightLifespanYears * 365 } : insightCategory === 'secret_art' && effectiveInsightSubCategory === '爆发绝招' ? { combatChannel: insightCombatChannel } : undefined, combatChannel: insightCategory === 'secret_art' && effectiveInsightSubCategory === '爆发绝招' ? insightCombatChannel : undefined, ...(canCreateDualCultivation && insightCategory === 'technique' && effectiveInsightSubCategory === '主修心法' ? { femaleOnly: true, dualCultivation: true, femaleNpcOnly: true, effectMode: 'state' as const, effectScope: 'cultivation' as const } : {}) }), '悟道创造完成；能力已登记在当前角色技能目录。')} className="px-3 py-2 rounded bg-indigo-700 text-white text-sm disabled:opacity-40">{busyKey === 'insight' ? '悟道中…' : '开始悟道创造'}</button>
                </div>
                <div className="rounded border border-gray-700 p-3 space-y-2">
                    <h4 className="font-semibold text-indigo-300">书籍研修 / 学习新能力</h4>
                    <div className="flex flex-wrap gap-2">
                        <select value={selectedBookId} onChange={event => setSelectedBookId(event.target.value)} className="flex-1 min-w-[220px] bg-gray-800 border border-gray-600 rounded px-2 py-2 text-sm text-white">
                            <option value="">选择角色持有的技能书/功法书</option>
                            {books.map(book => <option key={book.id} value={book.id}>{book.name} · {book.grade.tier}阶 / 品质{book.grade.rarityTier}</option>)}
                        </select>
                        <button type="button" disabled={!selectedBookId || !!busyKey} onClick={() => run('study', () => actionHandler.studyAbilityBook(character.characterId || character.name, selectedBookId), '研修完成；书籍保留在原容器中，记录已写入技能目录。')} className="px-4 py-2 rounded bg-indigo-600 text-white disabled:opacity-40">{busyKey === 'study' ? '研修中…' : '研修学习'}</button>
                    </div>
                    <p className="text-xs text-gray-400">功法书等阶定义潜力上限，不自动构成悟性或修为门槛；新功法从一阶运行，受当前修为封顶，精神功法还受精神等阶封顶。仅当书籍明确声明最低悟性、修为、资质或前置能力要求时才按该条件校验。研修用时等于书籍潜力阶数天。书籍暂不消耗，但同一物品实例不能重复领取学习收益；旧存档中仍放在技能/功法装备槽的书籍也可研修，不会被静默删除。</p>
                </div>

                {character.characterId !== protagonistId && <div className="rounded border border-gray-700 p-3 space-y-2">
                    <div className="flex flex-wrap justify-between gap-2 items-center">
                        <h4 className="font-semibold text-indigo-300">角色个人背包（{inventory.length} 件）</h4>
                        <div className="flex flex-wrap gap-2 items-center">
                            <label className="text-xs text-gray-400">转交至</label>
                            <select value={transferTargetId} onChange={event => setTransferTargetId(event.target.value)} className="bg-gray-800 border border-gray-600 rounded px-2 py-1 text-xs text-white">
                                <option value="__protagonist__">主角背包</option>
                                {recipients.filter(candidate => candidate.characterId !== protagonistId).map(candidate => <option key={candidate.characterId} value={candidate.characterId}>{candidate.name}</option>)}
                            </select>
                        </div>
                    </div>
                    {inventory.length === 0 ? <p className="text-xs text-gray-500">个人背包为空。角色被删除前，必须先转出其中所有物品。</p> : <div className="space-y-1">
                        {inventory.map(item => <div key={item.id} className="flex flex-wrap justify-between gap-2 items-center bg-gray-800/70 rounded px-2 py-2">
                            <span className="text-sm text-gray-200">{item.name} <span className="text-xs text-gray-500">· {item.grade?.tier ?? 0}阶</span></span>
                            <button type="button" disabled={!!busyKey} onClick={() => run(`transfer:${item.id}`, () => actionHandler.transferItem(item.id, character.characterId || null, transferTargetId === '__protagonist__' ? null : transferTargetId), '物品转交完成。')} className="px-2 py-1 rounded bg-teal-700 text-xs text-white disabled:opacity-40">转交</button>
                        </div>)}
                    </div>}
                </div>}

                <div className="flex flex-wrap items-center gap-2 text-sm">
                    <label className="text-gray-400">单次训练时长</label>
                    <select value={trainingHours} onChange={event => setTrainingHours(Number(event.target.value))} className="bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white">
                        {[1, 5, 10, 24].map(hours => <option key={hours} value={hours}>{hours} 小时</option>)}
                    </select>
                    <label className="text-gray-400 ml-2">传授对象</label>
                    <select value={teachingTargetId} onChange={event => setTeachingTargetId(event.target.value)} className="bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white min-w-[150px]">
                        <option value="">选择角色</option>
                        {recipients.map(candidate => <option key={candidate.characterId} value={candidate.characterId}>{candidate.name}</option>)}
                    </select>
                </div>

                <div className="rounded border border-emerald-800/70 bg-gray-950/50 p-3 space-y-2">
                    <h4 className="font-semibold text-emerald-300">当前运行功法</h4>
                    <p className="text-xs text-gray-400">主修心法与精神修炼功法各自只有一个固定运行位。杀法、身法、防御、辅修功法、秘术各有一个基础装备位；额外装备位共享悟性阶位额度，最多十二个。额外装备只应用已装备功法的确定性效果，战斗技能快捷栏 1–5 保持原规则。</p>
                    {([
                        ['cultivation', '主修心法（限一门）', abilities.filter(row => row.category === 'technique' && row.subCategory === '主修心法'), character.activeCultivationMethodId],
                        ['spirit', '精神修炼（限一门）', abilities.filter(row => row.category === 'spirit_technique' && row.subCategory === '精神修炼'), character.activeSpiritMethodId],
                    ] as const).map(([slot, label, rows, selected]) => <label key={slot} className="flex flex-wrap items-center gap-2 text-xs text-gray-300">
                        <span className="w-32">{label}</span>
                        <select value={selected || ''} disabled={!!busyKey} onChange={event => run(`practice:${slot}`, () => actionHandler.setActivePracticeMethod(character.characterId || character.name, slot, event.target.value || null), `${label}运行状态已更新。`)} className="min-w-0 flex-1 bg-gray-900 border border-gray-600 rounded px-2 py-1.5 text-xs text-white">
                            <option value="">未运行</option>{rows.map(row => <option key={row.id} value={row.id}>{row.name} · {row.tier}阶 / 品质{row.qualityTier}</option>)}
                        </select>
                    </label>)}
                </div>
                <div className="rounded border border-emerald-900/70 bg-gray-950/40 p-3 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-semibold text-emerald-300">多功法装备栏</h4>
                        <span className="text-xs text-gray-300">额外槽：{extraTechniqueSlotsUsed}/{extraTechniqueSlotsCapacity}（悟性每阶解锁一格，上限 12）</span>
                    </div>
                    {([
                        ['killing', '杀法 / 主动攻击', abilities.filter(row => techniqueLoadoutSlotForAbility(row as unknown as Record<string, unknown>) === 'killing')],
                        ['movement', '身法 / 被动移动', abilities.filter(row => techniqueLoadoutSlotForAbility(row as unknown as Record<string, unknown>) === 'movement')],
                        ['defense', '防御 / 体质、精神、能量防御', abilities.filter(row => techniqueLoadoutSlotForAbility(row as unknown as Record<string, unknown>) === 'defense')],
                        ['auxiliary', '辅修功法 / 五类常规辅助', abilities.filter(row => techniqueLoadoutSlotForAbility(row as unknown as Record<string, unknown>) === 'auxiliary')],
                        ['secretArt', '秘术 / 七类稀缺特殊效果', abilities.filter(row => techniqueLoadoutSlotForAbility(row as unknown as Record<string, unknown>) === 'secretArt')],
                    ] as const).map(([slot, label, rows]) => <div key={slot} className="space-y-1">
                        <div className="flex justify-between text-xs"><span className="text-gray-200">{label}</span><span className="text-gray-500">已装备 {techniqueLoadout[slot as TechniqueLoadoutSlot].length} 门（首门不占额外槽）</span></div>
                        {rows.length ? rows.map(row => {
                            const equipped = techniqueLoadout[slot as TechniqueLoadoutSlot].includes(row.id);
                            const canEquipExtra = equipped || techniqueLoadout[slot as TechniqueLoadoutSlot].length === 0 || extraTechniqueSlotsUsed < extraTechniqueSlotsCapacity;
                            const isDualOnly = techniqueIsDualMarked(row);
                            const isFemaleOnly = techniqueIsFemaleOnly(row);
                            const canEquipByGender = canCharacterUseAbility(row);
                            return <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-gray-900/80 px-2 py-1.5">
                                <span className="text-xs text-gray-300">{row.name} · {abilitySubcategoryDisplay(row)} · {abilityProgressDisplay(row, character)} / 品质{row.qualityTier}{isFemaleOnly ? ' · 女性专属' : ''}{isDualOnly ? ' · 双修场景专用' : ''}</span>
                                <button type="button" disabled={!!busyKey || (!equipped && (!canEquipExtra || !canEquipByGender))} onClick={() => run(`loadout:${row.id}`, () => actionHandler.setTechniqueLoadoutEquipped(character.characterId || character.name, row.id, !equipped), equipped ? '已卸下该功法。' : '已装备该功法。')} className={`rounded px-2 py-1 text-[11px] disabled:opacity-40 ${equipped ? 'bg-amber-800 text-amber-100' : 'bg-emerald-800 text-emerald-100'}`}>{equipped ? '卸下' : !canEquipByGender ? '女性NPC专属' : canEquipExtra ? '装备' : '悟性槽已满'}</button>
                            </div>;
                        }) : <p className="text-[11px] text-gray-600">尚未掌握此类功法。</p>}
                    </div>)}
                </div>
                {abilities.length === 0 && <p className="text-gray-500 text-sm">暂未掌握技能。可从角色持有的书籍研修，或由其他角色传授。</p>}
                {groupOrder.map(group => {
                    const rows = abilities.filter(ability => ability.category === group);
                    if (!rows.length) return null;
                    return <div key={group} className="space-y-2">
                        <h4 className="font-semibold text-gray-300 border-b border-gray-700 pb-1">{ABILITY_GROUP_LABELS[group]}</h4>
                        {rows.map(ability => {
                            const isDualOnly = techniqueIsDualMarked(ability);
                            const isFemaleOnly = techniqueIsFemaleOnly(ability);
                            const abilityAllowedByGender = canCharacterUseAbility(ability);
                            return <div key={ability.id} className="p-3 rounded bg-gray-800/80 border border-gray-700 space-y-2">
                            <div className="flex flex-wrap justify-between gap-2">
                                <div>
                                    <p className="font-semibold text-white">{ability.name} <span className="text-xs text-gray-400">{abilityProgressDisplay(ability, character)} · 品质{ability.qualityTier}</span></p>
                                    <p className="text-xs text-gray-400">{abilitySubcategoryDisplay(ability)}{isFemaleOnly ? ' · 女性专属' : ''}{techniqueModeDescription(ability)} · {ability.source} · 已施展 {ability.uses} 次</p>
                                </div>
                                <span className="text-xs text-indigo-300">熟练度 {ability.proficiency}/100</span>
                            </div>
                            <div className="h-2 bg-gray-700 rounded overflow-hidden"><div className="h-full bg-indigo-500" style={{ width: `${Math.max(0, Math.min(100, ability.proficiency))}%` }} /></div>
                            {ability.description && <p className="text-xs text-gray-300">{ability.description}</p>}
                            {ability.category !== 'life_profession' && ability.category !== 'cultivation_profession' && <p className="text-[11px] text-cyan-300">战斗通道：{formatCombatChannel(resolveCombatAbilityProfile(ability))}</p>}
                            <div className="flex flex-wrap items-center gap-2">
                                {resolveCombatAbilityProfile(ability).isAttack
                                    && (!explicitTechniqueModeFor(ability) || techniqueModeFor(ability) === 'active') && <>
                                    <label className="text-xs text-gray-400">战斗技能栏</label>
                                    <select value={ability.slotIndex ?? ''} disabled={!!busyKey || !abilityAllowedByGender} onChange={event => run(`slot:${ability.id}`, () => actionHandler.setCombatSkillSlot(character.characterId || character.name, ability.id, event.target.value ? Number(event.target.value) : null), '技能栏配置已更新。')} className="bg-gray-900 border border-gray-600 rounded px-2 py-1 text-xs text-white">
                                        <option value="">未激活</option>{[1, 2, 3, 4, 5].map(slot => <option key={slot} value={slot}>技能栏 {slot}</option>)}
                                    </select>
                                </>}
                                <button type="button" disabled={!!busyKey || !abilityAllowedByGender} onClick={() => run(`train:${ability.id}`, () => actionHandler.trainAbility(character.characterId || character.name, ability.id, trainingHours), `训练完成：消耗 ${trainingHours} 小时。`)} className="px-2 py-1 rounded bg-blue-700 text-xs text-white disabled:opacity-40">训练</button>
                                {isDualOnly
                                    ? <span className="text-[11px] text-amber-300">仅双修场景可用</span>
                                    : explicitTechniqueModeFor(ability) && !canUseTechniqueDirectly(ability)
                                        ? <span className="text-[11px] text-cyan-300">{techniqueModeFor(ability) === 'active' ? '战斗中施展' : techniqueModeFor(ability) === 'passive' ? '被动效果' : techniqueModeFor(ability) === 'state' ? '状态自动生效' : '模式无效'}</span>
                                        : <button type="button" disabled={!!busyKey || !abilityAllowedByGender} onClick={() => run(`use:${ability.id}`, () => actionHandler.useAbility(character.characterId || character.name, ability.id), ability.category === 'secret_art' && ability.subCategory === '延寿' ? '寿元状态已启用。' : '施展记录已写入，灵能已按技能消耗结算。')} className="px-2 py-1 rounded bg-purple-700 text-xs text-white disabled:opacity-40">{explicitTechniqueModeFor(ability) && techniqueModeFor(ability) === 'state' ? '启用延寿' : '施展/执行'}</button>}
                                <button type="button" disabled={!!busyKey || !teachingTargetId || !abilityAllowedByGender} onClick={() => run(`teach:${ability.id}`, () => actionHandler.teachAbility(character.characterId || character.name, teachingTargetId, ability.id), '传授完成；原掌握者仍保留该技能。')} className="px-2 py-1 rounded bg-teal-700 text-xs text-white disabled:opacity-40">传授</button>
                                <button type="button" disabled={!!busyKey} onClick={() => { if (window.confirm(`确定遗忘“${ability.name}”？技能栏占用会一并解除。`)) void run(`forget:${ability.id}`, () => actionHandler.forgetAbility(character.characterId || character.name, ability.id), '技能已遗忘。'); }} className="px-2 py-1 rounded bg-red-800 text-xs text-white disabled:opacity-40">遗忘</button>
                            </div>
                        </div>;
                        })}
                    </div>;
                })}
                {message && <p className="text-xs text-amber-200" role="status">{message}</p>}
                <p className="text-xs text-gray-500">系统把生活/职业、战斗、修行职业、功法、精神功法和秘术统一存入角色唯一的技能记录。战斗栏最多五格，可配置战斗技能、杀法和精神攻击；施展会消耗灵能，灵能随游戏时间每小时恢复 1 点。能力的战斗通道由技能分类、功法类别、攻击模式和元素亲和共同决定；当前战斗面板仅提供基础物理攻击，完整技能战斗将在 P4 接入。</p>
            </div>
        </Section>
        {showInitialTechniqueLibrary && <TechniqueLibraryPanel onClose={() => setShowInitialTechniqueLibrary(false)} selectionMode
            onSelectDefinition={definition => {
                setShowInitialTechniqueLibrary(false);
                void run(`initial-grant:${definition.definitionId}@${definition.definitionVersion}`,
                    () => grantInitialTechniqueFromLibrary(character.characterId || character.name, definition.definitionId, definition.definitionVersion),
                    `已向 ${character.name} 初始授予「${definition.name}」；技能记录与定义版本已完成读回。`);
            }} />}
        </>
    );
};

const CombatRoundPanel: React.FC<{ character: Character; allCharacters: Character[] }> = ({ character, allCharacters }) => {
    const opponents = allCharacters.filter(candidate => candidate.characterId && candidate.characterId !== character.characterId
        && candidate.lifeStatus !== 'deceased' && candidate.combatStatus !== 'defeated');
    const [opponentId, setOpponentId] = useState('');
    const [defenderAction, setDefenderAction] = useState<'none' | 'guard' | 'counter'>('guard');
    const [encounterIntent, setEncounterIntent] = useState<'standard' | 'sparring'>('standard');
    const [selectedAbilityId, setSelectedAbilityId] = useState('');
    const protagonistId = useCharacterStore(state => state.protagonistId);
    const isProtagonist = character.characterId === protagonistId;
    const combatAbilities = useMemo(() => normalizeAbilityList(character.skills as unknown[], useGameStore.getState().gameTimeInHours)
        .filter(ability => {
            const dualMarked = ability.dualCultivation === true || ability.subCategory === '双修'
                || ability.effectProfile?.techniqueEffectKind === 'dualCultivation';
            const femaleOnly = ability.femaleOnly === true || dualMarked;
            const femaleNpcOnly = ability.femaleNpcOnly === true || dualMarked;
            const genderEligible = (!femaleOnly || isFemaleSex(character.gender))
                && (!femaleNpcOnly || (!isProtagonist && isFemaleSex(character.gender)));
            return genderEligible && Number.isInteger(ability.slotIndex) && (ability.slotIndex || 0) >= 1 && (ability.slotIndex || 0) <= 5
                && resolveCombatAbilityProfile(ability).isAttack;
        }), [character.skills, character.gender, character.characterId, isProtagonist]);
    useEffect(() => {
        if (selectedAbilityId && !combatAbilities.some(ability => ability.id === selectedAbilityId)) {
            setSelectedAbilityId('');
        }
    }, [selectedAbilityId, combatAbilities]);
    const [busy, setBusy] = useState(false);
    const [resultText, setResultText] = useState('');
    const [dispositionTargetId, setDispositionTargetId] = useState('');
    const [dispositionBusy, setDispositionBusy] = useState(false);
    const [ransomPayerIds, setRansomPayerIds] = useState<string[]>([]);
    const [ransomFactionIds, setRansomFactionIds] = useState<string[]>([]);
    const worldCountries = useWorldStore(state => state.countries);
    const [ransomAmount, setRansomAmount] = useState('');

    const handleRound = async () => {
        if (!character.characterId || !opponentId || busy) return;
        setBusy(true);
        setResultText('');
        try {
            const result = await actionHandler.executeCombatRound({
                attackerId: character.characterId,
                defenderId: opponentId,
                defenderAction,
                intent: encounterIntent,
                ...(selectedAbilityId ? { abilityId: selectedAbilityId } : {}),
                commandId: `combat-round:${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`,
            });
            const attackerName = character.name;
            const defender = opponents.find(row => row.characterId === opponentId);
            const attackText = result.abilityAttack
                ? `${result.abilityAttack.hit ? '技能命中' : '技能未命中'}，伤害 ${result.abilityAttack.damage}`
                : result.attack
                    ? `${result.attack.hit ? '命中' : '未命中'}，伤害 ${result.attack.damage}`
                    : '本回合未能发动攻击（可能受到控制状态影响）';
            const counterText = result.counterAttack
                ? `；反击${result.counterAttack.hit ? '命中' : '未命中'}，伤害 ${result.counterAttack.damage}`
                : '';
            const winnerText = result.winnerCharacterId
                ? `；胜者：${result.winnerCharacterId === character.characterId ? attackerName : defender?.name || '对手'}`
                : result.attackerDefeated && result.defenderDefeated ? '；双方同时失去战斗能力，战斗以平局结束' : '';
            const defeatedId = result.winnerCharacterId
                ? (result.winnerCharacterId === character.characterId ? opponentId : character.characterId) : '';
            setDispositionTargetId(defeatedId);
            setResultText(`第 ${result.turn} 回合：${attackText}${counterText}${winnerText}`);
        } catch (error) {
            setResultText(error instanceof Error ? error.message : '回合结算失败，状态未提交。');
        } finally {
            setBusy(false);
        }
    };

    const handleEscape = async () => {
        if (!character.characterId || !opponentId || busy || encounterIntent !== 'standard') return;
        setBusy(true);
        setResultText('');
        try {
            const result = await executeCombatEscape({ actorId: character.characterId, opponentId,
                commandId: `combat-escape:${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}` });
            setResultText(result.escaped
                ? `逃跑成功：敏捷差 ${result.agilityDifference}，成功率 ${(result.successBasisPoints / 100).toFixed(0)}%。本场战斗结束。`
                : `逃跑失败：敏捷差 ${result.agilityDifference}，成功率 ${(result.successBasisPoints / 100).toFixed(0)}%。战斗继续。`);
        } catch (error) {
            setResultText(error instanceof Error ? error.message : '逃跑判定失败，状态未提交。');
        } finally { setBusy(false); }
    };

    return (
        <Section title="确定性回合战斗">
            <div className="p-3 rounded-lg bg-gray-900/50 space-y-3">
                <p className="text-xs text-gray-400">可选择常规战或切磋；切磋由服务端复核双方相互好感度均≥30，生命降至各自上限30%时点到为止，不进入生死处置。常规战可按敏捷差尝试逃跑。战斗技巧经验与修为分离。未选择技能时仍执行原有基础物理攻击。攻击能力由权威技能规则校验。</p>
                <p className="text-xs text-cyan-200">战斗技巧：{character.battleSkillProgression?.experience ?? 0} EXP · 第 {character.battleSkillProgression?.tier ?? 1}/12 阶 · 五重精通 {character.battleSkillProgression?.masteryRealm ?? 1}/5（不占用修为经验）</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select value={encounterIntent} onChange={event => setEncounterIntent(event.target.value as 'standard' | 'sparring')} className="bg-gray-800 border border-gray-600 rounded px-2 py-2 text-white" disabled={busy}>
                        <option value="standard">常规战</option>
                        <option value="sparring">切磋（双方好感度≥30）</option>
                    </select>
                    <select value={opponentId} onChange={event => setOpponentId(event.target.value)} className="bg-gray-800 border border-gray-600 rounded px-2 py-2 text-white" disabled={busy}>
                        <option value="">选择对手</option>
                        {opponents.map(row => <option key={row.characterId} value={row.characterId}>{row.name}</option>)}
                    </select>
                    <select value={defenderAction} onChange={event => setDefenderAction(event.target.value as 'none' | 'guard' | 'counter')} className="bg-gray-800 border border-gray-600 rounded px-2 py-2 text-white" disabled={busy}>
                        <option value="guard">对手格挡</option>
                        <option value="counter">对手反击</option>
                        <option value="none">对手不防守</option>
                    </select>
                </div>
                <div className="space-y-1">
                    <label className="text-xs text-gray-400" htmlFor="combat-ability-selection">攻击方式</label>
                    <select id="combat-ability-selection" value={selectedAbilityId} onChange={event => setSelectedAbilityId(event.target.value)} disabled={busy} className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-2 text-white">
                        <option value="">基础物理攻击（不消耗技能能量）</option>
                        {combatAbilities.map(ability => <option key={ability.id} value={ability.id}>技能栏 {ability.slotIndex} · {ability.name}（消耗 {ability.resourceCost} 灵能）</option>)}
                    </select>
                    {!combatAbilities.length && <p className="text-xs text-gray-500">暂无已配置栏位的攻击型能力；可在技能面板配置战斗技能栏。</p>}
                </div>
                <button type="button" onClick={handleRound} disabled={!opponentId || busy || !character.characterId || character.lifeStatus === 'deceased' || character.combatStatus === 'defeated'} className="w-full rounded bg-red-700 hover:bg-red-600 text-white font-semibold py-2 disabled:opacity-40">
                    {busy ? '回合结算中…' : '执行一回合'}
                </button>
                <button type="button" onClick={handleEscape} disabled={!opponentId || busy || !character.characterId || encounterIntent !== 'standard' || character.lifeStatus === 'deceased' || character.combatStatus === 'defeated'} className="w-full rounded bg-amber-700 hover:bg-amber-600 text-white font-semibold py-2 disabled:opacity-40">尝试逃跑（按敏捷差判定）</button>
                {resultText && <p role="status" className="text-sm text-amber-200">{resultText}</p>}
                {dispositionTargetId && encounterIntent === 'standard' && <div className="border border-amber-700/60 rounded p-2 space-y-2">
                    <p className="text-xs text-amber-200">对失去战斗能力的一方进行明确处置；战败本身不会自动杀死或收缴物品。</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button type="button" disabled={busy || dispositionBusy} onClick={async () => { setDispositionBusy(true); try { await captureCharacter({ captorCharacterId: character.characterId === dispositionTargetId ? opponentId : character.characterId!, captiveCharacterId: dispositionTargetId }); setResultText('俘虏事务已提交：目标进入被俘虏状态，尚未死亡，随身资产未转移。'); setDispositionTargetId(''); } catch (e) { setResultText(e instanceof Error ? e.message : '俘虏处置失败'); } finally { setDispositionBusy(false); } }} className="rounded bg-amber-700 px-3 py-2 text-sm text-white disabled:opacity-40">俘虏</button>
                        <button type="button" disabled={busy || dispositionBusy} onClick={async () => { setDispositionBusy(true); try { const killerId = character.characterId === dispositionTargetId ? opponentId : character.characterId!; const result = await killCharacterAndCollectLoot({ killerCharacterId: killerId, victimCharacterId: dispositionTargetId }); setResultText(`正式死亡事务完成：收缴 ${result.itemIds.length} 件实际随身物品及 ${result.currency} 现金；非随身资产保留在遗产中。`); setDispositionTargetId(''); } catch (e) { setResultText(e instanceof Error ? e.message : '正式死亡处置失败'); } finally { setDispositionBusy(false); } }} className="rounded bg-red-800 px-3 py-2 text-sm text-white disabled:opacity-40">杀死并收缴随身战利品</button>
                    </div>
                </div>}
                {character.captivity?.status === 'captured' && <div className="border border-amber-700/60 rounded p-2 space-y-2">
                    <p className="text-sm text-amber-200">被俘虏中 · 看押者：{allCharacters.find(row => row.characterId === character.captivity?.captorCharacterId)?.name || character.captivity.captorCharacterId}</p>
                    <p className="text-xs text-gray-400">看押地点：{character.captivity.custodyLocationId} · 救援信号：{character.captivity.rescueEligible ? '存在高关系候选者' : '当前无高关系候选者'}</p>
                </div>}
                {allCharacters.filter(row => row.captivity?.status === 'captured' && row.captivity.captorCharacterId === character.characterId).map(captive => <div key={captive.characterId} className="border border-amber-700/60 rounded p-2 space-y-2">
                    <p className="text-sm text-amber-200">看押中：{captive.name}</p>
                    <button type="button" disabled={busy || dispositionBusy} onClick={async () => { setDispositionBusy(true); try { await releaseCapturedCharacter({ captorCharacterId: character.characterId!, captiveCharacterId: captive.characterId! }); setResultText(`已自愿释放 ${captive.name}。`); } catch (e) { setResultText(e instanceof Error ? e.message : '释放失败'); } finally { setDispositionBusy(false); } }} className="rounded bg-amber-700 px-3 py-2 text-sm text-white disabled:opacity-40">自愿释放</button>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select multiple value={ransomPayerIds} onChange={e => setRansomPayerIds(Array.from(e.target.selectedOptions).map(option => option.value))} className="bg-gray-800 border border-gray-600 rounded px-2 py-2 text-white text-xs min-h-16">
                            {allCharacters.filter(row => row.lifeStatus !== 'deceased' && row.characterId && getEligibleRansomPayerCharacterIds(captive.characterId!).includes(row.characterId) && (row.assets?.currency || 0) > 0).map(row => <option key={row.characterId} value={row.characterId}>{row.name}（现金 {row.assets.currency}）</option>)}
                        </select>
                        <select multiple value={ransomFactionIds} onChange={e => setRansomFactionIds(Array.from(e.target.selectedOptions).map(option => option.value))} className="bg-gray-800 border border-gray-600 rounded px-2 py-2 text-white text-xs min-h-16">
                            {allWorldFactions(worldCountries).filter(faction => getEligibleRansomFactionIds(captive.characterId!).includes(faction.id) && (faction.assets?.currency || 0) > 0).map(faction => <option key={faction.id} value={faction.id}>势力金库：{faction.name}（{faction.assets?.currency || 0}）</option>)}
                        </select>
                        <input type="number" min="1" step="1" value={ransomAmount} onChange={e => setRansomAmount(e.target.value)} placeholder="赎金金额" className="bg-gray-800 border border-gray-600 rounded px-2 py-2 text-white text-xs" />
                        <button type="button" disabled={busy || dispositionBusy || (!ransomPayerIds.length && !ransomFactionIds.length) || !Number.isSafeInteger(Number(ransomAmount)) || Number(ransomAmount) <= 0} onClick={async () => { setDispositionBusy(true); try { const paid = await settleRansom({ captorCharacterId: character.characterId!, captiveCharacterId: captive.characterId!, payerCharacterIds: ransomPayerIds, payerFactionIds: ransomFactionIds, amount: Number(ransomAmount) }); setResultText(`收到赎金并释放 ${captive.name}：${paid.reduce((sum, row) => sum + row.amount, 0)}。`); setRansomAmount(''); setRansomPayerIds([]); setRansomFactionIds([]); } catch (e) { setResultText(e instanceof Error ? e.message : '赎金结算失败'); } finally { setDispositionBusy(false); } }} className="rounded bg-emerald-700 px-3 py-2 text-sm text-white disabled:opacity-40">收取赎金并释放</button>
                    </div>
                    <p className="text-xs text-gray-500">付款上限按被俘者对付款人的有向好感 SSOT 计算；可同时多选角色付款人与所属势力金库，按各自关系意愿上限真实扣款并记账；领地转让凭证仍属于后续扩展。</p>
                </div>)}
                {!opponents.length && <p className="text-xs text-gray-500">当前没有可参与战斗的角色。</p>}
            </div>
        </Section>
    );
};

const ProfessionPanel: React.FC<{ character: Character }> = ({ character }) => {
    const [busyContractId, setBusyContractId] = useState<string | null>(null);
    const [message, setMessage] = useState('');
    const professions = character.professions || [];
    const terminate = async (profession: Profession) => {
        if (!character.characterId || busyContractId) return;
        setBusyContractId(profession.id);
        setMessage('');
        try {
            await actionHandler.terminateProfessionContract(character.characterId, profession.id);
            setMessage(`已结清到期工资并终止「${profession.name}」合同。`);
        } catch (error) {
            setMessage(error instanceof Error ? error.message : '合同终止失败，原合同保持不变。');
        } finally {
            setBusyContractId(null);
        }
    };
    return (
        <Section title="职业履历">
            {professions.length > 0 ? <div className="p-3 bg-gray-900/50 rounded-lg space-y-2">
                {professions.map(prof => <div key={prof.id} className="p-3 bg-gray-800 rounded-md space-y-2">
                    <div className="flex justify-between gap-3">
                        <div><p className="font-semibold text-white">{prof.name} <span className="text-xs text-gray-400">({prof.tier}阶)</span></p>
                            <p className="text-xs text-gray-400">{prof.employerName || '未记录雇主'} · 年薪 {Math.floor(prof.annualSalary || 0)} · 月度周期基准 {Math.floor((prof.annualSalary || 0) / 12)}</p></div>
                        <span className={`text-xs ${prof.contractStatus === 'terminated' ? 'text-gray-500' : 'text-green-300'}`}>{prof.contractStatus === 'terminated' ? '已终止' : '在职'}</span>
                    </div>
                    {prof.contractStatus !== 'terminated' && <button type="button" disabled={!!busyContractId || character.lifeStatus === 'deceased'} onClick={() => void terminate(prof)}
                        className="px-3 py-1 rounded bg-red-800 hover:bg-red-700 text-xs text-white disabled:opacity-40">
                        {busyContractId === prof.id ? '结清并终止中…' : '结清工资并终止合同'}
                    </button>}
                </div>)}
            </div> : <p className="text-gray-500 text-sm p-3">暂无任何职业。</p>}
            {message && <p className="text-xs text-amber-200" role="status">{message}</p>}
        </Section>
    );
};

const isMeaningfulAffinity = (aff?: AutonomousAffinityRecord | null) => {
    // 有记录即表示见过面/有关系；同场建档可能是 0。陌生人根本不应出现在 affinities 数组里。
    return !!aff && typeof aff.targetName === 'string' && aff.targetName.length > 0;
};

const AffinitySection: React.FC<{ character: Character; allCharacters: Character[]; }> = ({ character, allCharacters }) => {
    const edges = useRelationStore(s => s.listFor(character.name));

    const displayAffinities = useMemo(() => {
        // OPT-PLAN §D2：有边表时以边为 SSOT 投影；无边则回退 affinities 中有意义项
        if (edges.length > 0) {
            return edges.filter(e => e.met).map(e => {
                const other = e.a === character.name ? e.b : e.a;
                const val = getDirectedAffinity(character.name, other);
                return { targetName: other, affinityValue: val, state: mapAffinityValueToState(val) };
            });
        }
        return [...(character.affinities || [])];
    }, [character.affinities, character.name, edges]);

    const protagonist = useCharacterStore.getState().getProtagonist();
    const { toggleCharacterScreen, toggleSocialGraph, setSocialGraphSubject, setCharacterScreenInitialTarget } = useSettingsStore();
    const handleOpenSocialGraph = () => {
        setCharacterScreenInitialTarget(null, null);
        setSocialGraphSubject(character.characterId || null, character.name);
        toggleCharacterScreen();
        toggleSocialGraph();
    };
    const [manageMode, setManageMode] = useState(false);
    const [newRelationTarget, setNewRelationTarget] = useState('');
    const [relationshipEditor, setRelationshipEditor] = useState<{
        otherName: string;
        sourceCharacterId: string | null;
        otherCharacterId: string | null;
        originalType: string | null;
        type: string;
        aIdentity: string;
        bIdentity: string;
        fullDescription: string;
        initialPresentationFingerprint: string;
        acknowledgedConflictFingerprint: string | null;
        conflictFields: string[];
        conflictAcknowledged: boolean;
    } | null>(null);
    const [relationshipSaving, setRelationshipSaving] = useState(false);

    const relationshipRowsByTarget = useMemo(() => {
        const grouped = new Map<string, CharacterRelationshipRecord[]>();
        const add = (otherName: string, type: string, row?: CharacterRelationshipRecord) => {
            const normalizedType = String(type || '').trim();
            if (!otherName || otherName === character.name || !normalizedType) return;
            const rows = grouped.get(otherName) || [];
            const existingIndex = rows.findIndex(item => item.type === normalizedType);
            if (existingIndex >= 0) {
                // When one Character projection contains an older sparse row and
                // the opposite projection has richer descriptors, merge only the
                // missing presentation fields. Never replace a non-empty local
                // value with an empty mirrored value.
                const existing = rows[existingIndex];
                rows[existingIndex] = {
                    ...existing,
                    selfIdentity: existing.selfIdentity || row?.selfIdentity,
                    otherIdentity: existing.otherIdentity || row?.otherIdentity,
                    fullDescription: existing.fullDescription || row?.fullDescription,
                };
            } else {
                rows.push(row ? { ...row, with: otherName, type: normalizedType } : { with: otherName, type: normalizedType });
            }
            grouped.set(otherName, rows);
        };
        for (const row of character.relationships || []) add(row.with, row.type, row);
        // A legacy pair may be present only on the opposite Character projection.
        // Mirror its directional descriptors for display without changing storage.
        for (const otherCharacter of allCharacters) {
            if (otherCharacter.name === character.name) continue;
            for (const reverseRow of otherCharacter.relationships || []) {
                if (reverseRow.with !== character.name) continue;
                add(otherCharacter.name, reverseRow.type, {
                    with: otherCharacter.name,
                    type: reverseRow.type,
                    selfIdentity: reverseRow.otherIdentity,
                    otherIdentity: reverseRow.selfIdentity,
                    fullDescription: reverseRow.fullDescription,
                });
            }
        }
        // RelationEdge may contain a legacy tag that is temporarily absent from
        // both Character projections. Keep its pill visible instead of hiding it.
        for (const edge of edges) {
            const otherName = edge.a === character.name ? edge.b : edge.a;
            for (const tag of edge.tags || []) add(otherName, tag);
        }
        return grouped;
    }, [allCharacters, character.name, character.relationships, edges]);

    const relationshipRowsWith = (otherName: string): CharacterRelationshipRecord[] =>
        relationshipRowsByTarget.get(otherName) || [];

    // Empty labels stay in local modal state only; this draft never enters either character's persisted relationship rows.
    const startRelationshipEditor = useCallback((otherName: string, row?: CharacterRelationshipRecord) => {
        const other = allCharacters.find(item => item.name === otherName);
        const conflictFields = row?.type
            ? findMirroredRelationshipPresentationConflicts(
                character.relationships || [], other?.relationships || [], row.type,
            )
            : [];
        setRelationshipEditor({
            otherName,
            sourceCharacterId: character.characterId || null,
            otherCharacterId: other?.characterId || null,
            originalType: row?.type || null,
            type: row?.type || '', // New relation drafts intentionally use type: '' until the player saves a label.
            aIdentity: row?.selfIdentity || '',
            bIdentity: row?.otherIdentity || '',
            fullDescription: row?.fullDescription || '',
            initialPresentationFingerprint: row?.type
                ? fingerprintMirroredRelationshipPresentation(
                    character.relationships || [], other?.relationships || [], row.type,
                )
                : fingerprintMirroredRelationshipPresentation([], [], ''),
            acknowledgedConflictFingerprint: null,
            conflictFields,
            conflictAcknowledged: false,
        });
    }, [allCharacters, character.characterId, character.name, character.relationships]);

    // The legacy character-summary panel routes to this same editor instead of
    // maintaining a second free-text relationship mutation path.
    useEffect(() => {
        const handleOpen = (event: Event) => {
            const detail = (event as CustomEvent<{ sourceName?: string; otherName?: string; type?: string }>).detail;
            if (!detail || detail.sourceName !== character.name || !detail.otherName) return;
            const row = detail.type
                ? (character.relationships || []).find(item => item.with === detail.otherName && item.type === detail.type)
                : undefined;
            startRelationshipEditor(detail.otherName, row);
        };
        window.addEventListener('vn-open-relationship-editor', handleOpen);
        return () => window.removeEventListener('vn-open-relationship-editor', handleOpen);
    }, [character.name, character.relationships, startRelationshipEditor]);

    const saveRelationshipEditor = async () => {
        if (!relationshipEditor || relationshipSaving) return;
        const shortName = relationshipEditor.type.trim();
        if (!shortName) {
            useGameStore.getState()._setError('关系简称不能为空。');
            return;
        }
        const latestCharacters = useCharacterStore.getState().getAllCharacters();
        const latestA = latestCharacters.find(item => item.name === character.name);
        const latestB = latestCharacters.find(item => item.name === relationshipEditor.otherName);
        if (!latestA || !latestB
            || !relationshipEditor.sourceCharacterId
            || latestA.characterId !== relationshipEditor.sourceCharacterId
            || !relationshipEditor.otherCharacterId
            || latestB.characterId !== relationshipEditor.otherCharacterId) {
            useGameStore.getState()._setError('关系双方身份已变化或已被同名新角色替换；请关闭窗口并重新打开后编辑。');
            return;
        }
        const liveFingerprint = relationshipEditor.originalType
            ? fingerprintMirroredRelationshipPresentation(
                latestA.relationships || [], latestB.relationships || [], relationshipEditor.originalType,
            )
            : fingerprintMirroredRelationshipPresentation([], [], '');
        if (liveFingerprint !== relationshipEditor.initialPresentationFingerprint) {
            useGameStore.getState()._setError('关系资料在编辑期间已被其他操作修改；请关闭窗口并重新打开，以免覆盖较新的关系描述。');
            return;
        }
        const liveConflicts = relationshipEditor.originalType
            ? findMirroredRelationshipPresentationConflicts(
                latestA.relationships || [], latestB.relationships || [], relationshipEditor.originalType,
            )
            : [];
        const conflictWasConfirmedForCurrentSnapshot = relationshipEditor.conflictAcknowledged
            && relationshipEditor.acknowledgedConflictFingerprint === liveFingerprint;
        if (liveConflicts.length && !conflictWasConfirmedForCurrentSnapshot) {
            setRelationshipEditor(current => current ? {
                ...current,
                conflictFields: liveConflicts,
                conflictAcknowledged: true,
                acknowledgedConflictFingerprint: liveFingerprint,
            } : current);
            return;
        }
        const existingTypes = collectCurrentRelationshipPairTypes(character.name, relationshipEditor.otherName);
        if (relationshipEditor.originalType && !existingTypes.includes(relationshipEditor.originalType)) {
            useGameStore.getState()._setError('该关系已被其他操作删除或更名；请关闭窗口并重新打开后编辑。');
            return;
        }
        const retainedTypes = relationshipEditor.originalType
            ? existingTypes.filter(type => type !== relationshipEditor.originalType)
            : existingTypes;
        if (retainedTypes.includes(shortName)) {
            useGameStore.getState()._setError(`关系简称“${shortName}”已存在，请编辑现有按钮。`);
            return;
        }
        const nextTypes = [...retainedTypes, shortName];
        if (nextTypes.length > 32) {
            useGameStore.getState()._setError('同一人物对最多支持32种关系标签。');
            return;
        }
        const detail: RelationshipPresentationInput = {
            type: shortName,
            aIdentity: relationshipEditor.aIdentity,
            bIdentity: relationshipEditor.bIdentity,
            fullDescription: relationshipEditor.fullDescription,
        };
        setRelationshipSaving(true);
        try {
            await syncRelationshipPair(
                character.name,
                relationshipEditor.otherName,
                nextTypes,
                [detail],
                { affinityPolicy: relationshipEditor.originalType ? 'preserve-current' : 'apply-initial-bonus' },
            );
            setRelationshipEditor(null);
        } catch (error) {
            useGameStore.getState()._setError(error instanceof Error ? error.message : String(error));
        } finally {
            setRelationshipSaving(false);
        }
    };

    const removeRelationshipType = async (otherName: string, removeType: string) => {
        const latestCharacters = useCharacterStore.getState().getAllCharacters();
        if (!latestCharacters.some(item => item.name === character.name) || !latestCharacters.some(item => item.name === otherName)) return;
        const nextTypes = collectCurrentRelationshipPairTypes(character.name, otherName).filter(type => type !== removeType);
        try {
            await syncRelationshipPair(character.name, otherName, nextTypes);
        } catch (error) {
            useGameStore.getState()._setError(error instanceof Error ? error.message : String(error));
        }
    };

    const affinitiesToOthers = useMemo(() => {
        return (displayAffinities || character.affinities || []).filter(isMeaningfulAffinity);
    }, [character.affinities, character.relationships, displayAffinities]);

    const affinitiesFromOthers = useMemo(() => {
        return allCharacters
            .filter(c => c.name !== character.name)
            .map(c => ({ sourceName: c.name, affinity: c.affinities.find(aff => aff.targetName === character.name) }))
            .filter(item => isMeaningfulAffinity(item.affinity));
    }, [character.name, allCharacters]);

    // A durable relation may legitimately carry no affinity row (for example a
    // zero-bonus social tie). Keep those relationship pills visible without
    // manufacturing a synthetic affinity value/state.
    const relationshipOnlyGroups = useMemo(() => {
        const affinityTargets = new Set(affinitiesToOthers.map(item => item.targetName));
        return [...relationshipRowsByTarget.entries()]
            .filter(([otherName]) => !affinityTargets.has(otherName))
            .map(([otherName, rows]) => ({ otherName, rows }));
    }, [relationshipRowsByTarget, affinitiesToOthers]);

    const protagonistAffinityToCharacter = protagonist
        ? protagonist.affinities.find(aff => aff.targetName === character.name)
        : undefined;

    const removeOutgoing = async (targetName: string) => {
        await removeAffinityPair(character.name, targetName, true);
    };
    const removeIncoming = async (sourceName: string) => {
        await removeAffinityPair(sourceName, character.name, true);
    };

    const renderAffinityList = (title: string, list: (AutonomousAffinityRecord & { sourceName?: string })[], direction: 'out' | 'in') => (
        <div className="p-3 bg-gray-900/50 rounded-lg">
            <div className="flex justify-between items-center mb-2">
                <h4 className="font-semibold text-gray-200">{title}</h4>
            </div>
            {list && list.length > 0 ? (
                <div className="space-y-2">
                    {list.map((aff, index) => {
                        const other = aff.sourceName || aff.targetName;
                        const relRows = direction === 'out' ? relationshipRowsWith(other) : [];
                        return (
                            <div key={index} className={`p-2 rounded-md text-sm ${AFFINITY_CARD_STYLE}`}>
                                <div className="flex justify-between items-center gap-2">
                                    <span className="font-bold text-white">{other}</span>
                                    <span className={`font-semibold ${STATE_STYLES[aff.state]}`}>{aff.state}</span>
                                    <span className="font-mono text-gray-400">{aff.affinityValue}</span>
                                    {manageMode && (
                                        <button type="button" className="text-xs text-red-400" onClick={async () => { try { await (direction === 'out' ? removeOutgoing(other) : removeIncoming(other)); } catch (error) { useGameStore.getState()._setError(error instanceof Error ? error.message : String(error)); } }}>删除</button>
                                    )}
                                </div>
                                {direction === 'out' && (
                                    <div className="mt-2 flex flex-wrap gap-1 items-center">
                                        {relRows.map(row => (
                                            <span key={row.type} className="inline-flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    className="rounded-full border border-pink-500/60 bg-pink-950/70 px-2.5 py-1 text-xs text-pink-200 hover:bg-pink-900"
                                                    title="点击查看或编辑双方身份称谓与完整关系说明"
                                                    onClick={() => startRelationshipEditor(other, row)}
                                                >{row.type}</button>
                                                {manageMode && <button type="button" className="text-[10px] text-red-300" title={`移除${row.type}关系`} onClick={() => void removeRelationshipType(other, row.type)}>×</button>}
                                            </span>
                                        ))}
                                        {relRows.length === 0 && <span className="text-[10px] text-gray-500">尚无明确关系类型</span>}
                                        {manageMode && (
                                            <button type="button" className="rounded-full border border-dashed border-indigo-400 px-2 py-1 text-[10px] text-indigo-300 hover:bg-indigo-900/50" onClick={() => startRelationshipEditor(other)}>+ 添加关系类型</button>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            ) : <p className="text-gray-500 text-sm">暂无记录（需同场见过、背景自带关系或已互动才会出现）。</p>}
        </div>
    );

    const availableRelationTargets = allCharacters.filter(item => item.name !== character.name);

    return (
        <Section title="自主好感度" rightContent={
            <div className="flex gap-2 items-center">
                <button type="button" onClick={() => setManageMode(m => !m)} className="text-sm text-amber-400 hover:text-amber-300">{manageMode ? '完成管理' : '管理'}</button>
                <button type="button" onClick={handleOpenSocialGraph} className="text-sm text-indigo-400 hover:text-indigo-300">人际关系详单 →</button>
            </div>
        }>
            <div className="space-y-4">
                {manageMode && availableRelationTargets.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-indigo-800/70 bg-indigo-950/30 p-3">
                        <span className="text-xs text-gray-300">新增人物关系</span>
                        <select className="min-w-[10rem] flex-1 rounded bg-gray-950 border border-gray-700 px-2 py-1 text-sm text-gray-200" value={newRelationTarget} onChange={event => setNewRelationTarget(event.target.value)}>
                            <option value="">选择关系对象</option>
                            {availableRelationTargets.map(item => <option key={item.characterId || item.name} value={item.name}>{item.name}</option>)}
                        </select>
                        <button type="button" disabled={!newRelationTarget} className="rounded bg-indigo-700 px-3 py-1 text-xs text-white disabled:opacity-40" onClick={() => startRelationshipEditor(newRelationTarget)}>添加关系类型</button>
                    </div>
                )}
                {character.name !== protagonist?.name && (
                    <div className="p-3 bg-indigo-900/50 rounded-lg">
                        <h4 className="font-semibold text-gray-200 mb-2">您对TA的好感度</h4>
                        <div className={`p-2 rounded-md text-sm ${AFFINITY_CARD_STYLE}`}>
                            {protagonistAffinityToCharacter && isMeaningfulAffinity(protagonistAffinityToCharacter) ? (
                                <div className="flex justify-between items-center">
                                    <span className="font-bold text-white">{character.name}</span>
                                    <span className={`font-semibold ${STATE_STYLES[protagonistAffinityToCharacter.state]}`}>{protagonistAffinityToCharacter.state}</span>
                                    <span className="font-mono text-gray-400">{protagonistAffinityToCharacter.affinityValue}</span>
                                </div>
                            ) : <p className="text-gray-400 text-center font-bold">{relationshipRowsWith(protagonist?.name || '').length ? '已建立关系，暂未单独记录好感' : '陌生'}</p>}
                            {relationshipRowsWith(protagonist?.name || '').length > 0 && (
                                <div className="mt-2 flex flex-wrap items-center gap-1">
                                    <span className="text-xs text-pink-300">关系：</span>
                                    {relationshipRowsWith(protagonist?.name || '').map(row => (
                                        <button key={row.type} type="button" className="rounded-full border border-pink-500/60 bg-pink-950/70 px-2 py-1 text-xs text-pink-200 hover:bg-pink-900" title="点击查看或编辑双方身份称谓与完整关系说明" onClick={() => startRelationshipEditor(protagonist!.name, row)}>{row.type}</button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}
                {renderAffinityList(`${character.name} 的情感链接`, affinitiesToOthers, 'out')}
                {renderAffinityList(`世人眼中的 ${character.name}`, affinitiesFromOthers.map(item => ({...item.affinity!, sourceName: item.sourceName})), 'in')}
                {relationshipOnlyGroups.length > 0 && (
                    <div className="rounded-lg border border-pink-900/50 bg-gray-900/50 p-3">
                        <h4 className="mb-2 font-semibold text-gray-200">已建立关系（未单独记录好感）</h4>
                        <div className="space-y-2">
                            {relationshipOnlyGroups.map(group => (
                                <div key={group.otherName} className="flex flex-wrap items-center gap-2 rounded bg-gray-950/50 p-2">
                                    <span className="mr-1 text-sm font-semibold text-white">{group.otherName}</span>
                                    {group.rows.map(row => (
                                        <span key={row.type} className="inline-flex items-center gap-1">
                                            <button type="button" className="rounded-full border border-pink-500/60 bg-pink-950/70 px-2.5 py-1 text-xs text-pink-200 hover:bg-pink-900" title="点击查看或编辑双方身份称谓与完整关系说明" onClick={() => startRelationshipEditor(group.otherName, row)}>{row.type}</button>
                                            {manageMode && <button type="button" className="text-[10px] text-red-300" title={`移除${row.type}关系`} onClick={() => void removeRelationshipType(group.otherName, row.type)}>×</button>}
                                        </span>
                                    ))}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
            {relationshipEditor && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !relationshipSaving) setRelationshipEditor(null); }}>
                    <div className="w-full max-w-xl rounded-xl border border-indigo-500/60 bg-gray-900 p-5 shadow-2xl" role="dialog" aria-modal="true" aria-label="编辑人物关系">
                        <div className="mb-4 flex items-center justify-between gap-3">
                            <h3 className="text-lg font-semibold text-indigo-200">人物关系设定</h3>
                            <button type="button" disabled={relationshipSaving} className="text-gray-400 hover:text-white" onClick={() => setRelationshipEditor(null)}>关闭</button>
                        </div>
                        <p className="mb-3 text-xs text-gray-400">保存仍经由现有关系权威服务；新增关系沿用原关系类型的初始好感规则，编辑既有关系说明不会重置当前好感值；相识状态及婚姻/主角专属规则继续按原有服务处理。</p>
                        <label className="mb-3 block text-sm text-gray-300">关系简称（按钮文字）
                            <input autoFocus maxLength={64} className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-white" value={relationshipEditor.type} onChange={event => setRelationshipEditor(current => current ? { ...current, type: event.target.value, conflictAcknowledged: false, acknowledgedConflictFingerprint: null } : current)} placeholder="例如：姐妹" />
                        </label>
                        <div className="mb-3 grid gap-3 sm:grid-cols-2">
                            <label className="block text-sm text-gray-300">人物A：{character.name} 的身份
                                <input maxLength={80} className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-white" value={relationshipEditor.aIdentity} onChange={event => setRelationshipEditor(current => current ? { ...current, aIdentity: event.target.value, conflictAcknowledged: false, acknowledgedConflictFingerprint: null } : current)} placeholder="例如：人物B的姐姐" />
                            </label>
                            <label className="block text-sm text-gray-300">人物B：{relationshipEditor.otherName} 的身份
                                <input maxLength={80} className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-white" value={relationshipEditor.bIdentity} onChange={event => setRelationshipEditor(current => current ? { ...current, bIdentity: event.target.value, conflictAcknowledged: false, acknowledgedConflictFingerprint: null } : current)} placeholder="例如：人物A的妹妹" />
                            </label>
                        </div>
                        <label className="mb-4 block text-sm text-gray-300">完整关系说明
                            <textarea maxLength={600} rows={4} className="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-white" value={relationshipEditor.fullDescription} onChange={event => setRelationshipEditor(current => current ? { ...current, fullDescription: event.target.value, conflictAcknowledged: false, acknowledgedConflictFingerprint: null } : current)} placeholder="说明关系由来、彼此定位或其他需要补充的信息。" />
                        </label>
                        {relationshipEditor.conflictFields.length > 0 && (
                            <div className="mb-4 rounded border border-amber-600/60 bg-amber-950/30 p-3 text-xs text-amber-100" role="alert">
                                <p className="font-semibold">检测到双方旧关系说明不一致：{relationshipEditor.conflictFields.join('、')}。</p>
                                <p className="mt-1">缺失字段不会自动判为冲突；当前编辑框按本人物视角显示，并在本侧缺项时补入对侧已有内容。首次点击保存只确认此差异；再次点击保存才会按当前编辑框内容同步双方描述。此操作不会改变双方好感数值。</p>
                                {relationshipEditor.conflictAcknowledged && <p className="mt-1 font-semibold">差异已确认；再次点击“保存关系”执行同步。</p>}
                            </div>
                        )}
                        <div className="flex justify-end gap-2">
                            <button type="button" disabled={relationshipSaving} className="rounded border border-gray-600 px-3 py-2 text-sm text-gray-300" onClick={() => setRelationshipEditor(null)}>取消</button>
                            <button type="button" disabled={relationshipSaving || !relationshipEditor.type.trim()} className="rounded bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" onClick={() => void saveRelationshipEditor()}>{relationshipSaving ? '保存中…' : '保存关系'}</button>
                        </div>
                    </div>
                </div>
            )}
        </Section>
    );
};

const EditableTextArea: React.FC<{ label: string; value: string; flagLabel: string; isFlagChecked?: boolean; isDisabled?: boolean; onValueChange: (newValue: string) => void; onFlagChange?: (newFlag: boolean) => void; }> = ({ label, value, flagLabel, isFlagChecked, isDisabled = false, onValueChange, onFlagChange }) => {
    const [isEditing, setIsEditing] = useState(false); const [currentValue, setCurrentValue] = useState(value); const textareaRef = useRef<HTMLTextAreaElement>(null);
    useEffect(() => { setCurrentValue(value); }, [value]);
    useEffect(() => { if (isEditing) { textareaRef.current?.focus(); textareaRef.current?.select(); } }, [isEditing]);
    const handleSave = () => { setIsEditing(false); const trimmedValue = currentValue.trim(); if (trimmedValue !== value) { onValueChange(trimmedValue); } };
    const hint = flagLabel === '仅添加新证据' ? '只保留新证据支持的信息，并将新旧内容重新归纳为一份摘要，不会逐条累加。' : flagLabel === '锁定初始设定' ? '锁定后，AI 年度归纳和手动编辑均不会改写初始设定；当前经历摘要仍可更新。' : '';
    return (<div><div className="flex justify-between items-center mb-2"><h3 className="text-base font-semibold text-indigo-300">{label}</h3>{onFlagChange && (<label className="flex items-center space-x-2 cursor-pointer text-sm text-gray-400" title={hint}><input type="checkbox" checked={!!isFlagChecked} onChange={(e) => onFlagChange(e.target.checked)} className="form-checkbox h-4 w-4 text-indigo-600 bg-gray-800 border-gray-600 rounded focus:ring-indigo-500"/><span>{flagLabel}</span></label>)}</div>{isEditing ? (<textarea ref={textareaRef} disabled={isDisabled} value={currentValue} onChange={(e) => setCurrentValue(e.target.value)} onBlur={handleSave} rows={4} className="w-full bg-gray-900 border border-indigo-500 rounded-md p-2 text-gray-200 text-sm disabled:opacity-50"/>) : (<p className={`text-gray-300 leading-relaxed whitespace-pre-wrap text-sm p-2 bg-gray-900/50 rounded-md min-h-[4rem] ${isDisabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`} onClick={() => { if (!isDisabled) setIsEditing(true); }}>{value || (isDisabled ? '初始设定已锁定' : `点击编辑${label}...`)}</p>)}</div>);
};

const CharacterActivityTimelinePanel: React.FC<{ character: Character }> = ({ character }) => {
    const [expanded, setExpanded] = useState(false);
    const nowHours = useGameStore(state => state.gameTimeInHours);
    const startYear = useGameStore(state => state.startYear);
    const timeline = ensureCharacterActivityTimeline(character, nowHours);
    const activityReport = buildCharacterActivityReport(timeline, nowHours);
    const memories = (character.npcAgent?.memories || []).slice().sort((a, b) => b.occurredAtHours - a.occurredAtHours).slice(0, 20);
    const entries = timeline.entries.slice().sort((a, b) => b.occurredAtHours - a.occurredAtHours).slice(0, 24);
    const summaries = timeline.summaries.slice().sort((a, b) => b.toHours - a.toHours).slice(0, 12);
    const yearAt = (hours: number) => startYear + Math.floor(Math.max(0, hours) / CHARACTER_PROFILE_POLICY_V1.annualPeriodHours);
    return <section className="mt-6 rounded-lg border border-cyan-800/60 bg-gray-900/70 p-3 space-y-3">
        <button type="button" className="w-full flex items-center justify-between text-left" onClick={() => setExpanded(value => !value)}>
            <span className="font-semibold text-cyan-200">角色活动时间线</span>
            <span className="text-xs text-gray-400">{expanded ? '收起' : '展开动态、阶段总结'} · {entries.length + memories.length} 条近期记录</span>
        </button>
        <div className="grid grid-cols-1 gap-1 text-xs text-gray-300">
            <div>近期动态汇报：<span className="text-cyan-100">{activityReport}</span></div>
            <div>当前活动投影：<span className="text-cyan-100">{character.currentActivity || '暂无明确日程活动'}</span></div>
            <div>历史记录容量：<span className="text-gray-400">{timeline.droppedEvidenceCount ? `已有 ${timeline.droppedEvidenceCount} 条较早记录压缩；年度总结会标明证据缺口` : '当前记录未发生容量压缩'}</span></div>
            <div>当前位置：<span className="text-cyan-100">{character.location?.countryName || '未知区域'} · {character.location?.cityName || '未知地点'}</span></div>
            <div>空间绑定：<span className="text-gray-400">{character.spatialBinding?.bindingStatus === 'node-bound' ? `地图节点 ${character.spatialBinding.mapNode?.nodeId || character.spatialBinding.mapNodeId || '已绑定'}` : character.spatialBinding?.bindingStatus === 'in-transit' ? '地图路线移动中' : character.spatialBinding?.administrativeLocation ? '行政地点已解析，等待地图节点绑定' : '地点身份未能唯一解析，地图绑定待补充'}</span></div>
            {character.spatialBinding?.administrativeLocation && <div>地点身份：<span className="text-gray-400">{character.spatialBinding.administrativeLocation.countryId} / {character.spatialBinding.administrativeLocation.cityId}</span></div>}
            {character.spatialBinding?.movementIntent && <div>移动事态：<span className="text-gray-400">{character.spatialBinding.movementIntent.status} · {character.spatialBinding.movementIntent.movementId}</span></div>}
        </div>
        {expanded && <div className="space-y-4 border-t border-gray-700 pt-3">
            <div><h4 className="text-sm font-semibold text-amber-200 mb-2">年度 / 多年阶段人物架构总结</h4>
                {summaries.length ? <div className="space-y-2">{summaries.map(summary => <article key={summary.id} className="rounded border border-gray-700 bg-gray-800/70 p-2">
                    <div className="flex justify-between gap-2 text-xs"><b className={summary.kind === 'decade' ? 'text-amber-200' : 'text-cyan-200'}>{summary.kind === 'decade' ? `${summary.endYear - summary.startYear + 1}年总结` : '年度总结'} · {summary.startYear}{summary.endYear !== summary.startYear ? `—${summary.endYear}` : ''} 年</b><span className="text-gray-500">{summary.evidenceRefs.length} 项证据</span></div>
                    <p className="text-xs text-gray-300 mt-1 whitespace-pre-wrap">{summary.summaryText}</p>
                    <div className="text-[11px] text-gray-500 mt-1">本次生成时资料快照（非历史回溯）：简介 {summary.profileSnapshot.description ? '已记录' : '无'} · 性格 {summary.profileSnapshot.personalityTraitsText ? '已记录' : '无'} · 喜好 {summary.profileSnapshot.preferencesText ? '已记录' : '无'}</div>
                </article>)}</div> : <p className="text-xs text-gray-500">达到完整游戏年后生成首份年度总结；每 {CHARACTER_PROFILE_POLICY_V1.decadeYears} 个年度周期形成一次阶段总览。</p>}
            </div>
            <div><h4 className="text-sm font-semibold text-cyan-200 mb-2">近期活动记录</h4>
                <div className="space-y-2">{entries.map(entry => <article key={entry.id} className="border-l-2 border-cyan-700 pl-2">
                    <div className="text-[11px] text-gray-500">第 {yearAt(entry.occurredAtHours)} 年 · 世界时间 {entry.occurredAtHours.toFixed(1)}h · {entry.confidence === 'schedule-projection' ? '日程投影' : entry.confidence === 'intent-proposal' ? '意图候选' : entry.confidence === 'recorded-event' ? '已记录事件' : entry.confidence === 'scene-record' ? '剧情场景' : '追赶摘要'}</div>
                    <div className="text-xs text-gray-200 font-medium">{entry.title}</div><div className="text-xs text-gray-400">{entry.description}</div>
                    {entry.location && <div className="text-[11px] text-gray-500">地点：{entry.location.countryName} · {entry.location.cityName}</div>}
                </article>)}
                {memories.map(memory => <article key={memory.id} className="border-l-2 border-amber-700 pl-2">
                    <div className="text-[11px] text-gray-500">第 {yearAt(memory.occurredAtHours)} 年 · 记忆事件 · 重要度 {memory.importance}</div>
                    <div className="text-xs text-gray-300">{memory.description}</div>
                </article>)}
                {!entries.length && !memories.length && <p className="text-xs text-gray-500">尚无已保存的角色动态。调度器只记录实际存在的职业日程投影和明确事件，不编造 NPC 行为。</p>}</div>
            </div>
            <p className="text-[11px] text-gray-500">说明：当前地点使用现有国家/城市字段；活动记录明确区分“日程投影”和已记录记忆。地图节点、坐标、道路与实际旅行执行尚未建立，未绑定的地点不会被伪装成地图移动。</p>
        </div>}
    </section>;
};

const ImagePlaceholder: React.FC = () => ( <div className="w-full h-full flex flex-col items-center justify-center bg-gray-900 text-gray-500"> <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}><path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg> <span className="text-xs">点击下方按钮上传</span> </div> );

const CharacterDetailView: React.FC<{ character: Character; isProtagonist: boolean; allCharacters: Character[]; onCloseList: () => void; }> = ({ character, isProtagonist, allCharacters, onCloseList }) => {
    const protagonistName = useCharacterStore.getState().getProtagonist()?.name;
    const profileMemory = ensureCharacterProfileMemory(character, useGameStore.getState().gameTimeInHours);
    const updateCharacter = async (updates: Partial<Character>) => {
        try { await updateCharacterAuthoritatively(character.characterId || character.name, updates, 'character-sheet:manual-edit', character.entityVersion || 0); }
        catch (error) { useGameStore.getState()._setError(error instanceof Error ? error.message : String(error)); }
    };
    
    const [isUpdating, setIsUpdating] = useState(false); const [isAssetScreenVisible, setIsAssetScreenVisible] = useState(false);
    const [isDeleteConfirmVisible, setIsDeleteConfirmVisible] = useState(false);
    const [isPortraitLibraryVisible, setIsPortraitLibraryVisible] = useState(false);
    const [isPolicyBusy, setIsPolicyBusy] = useState(false);

    const { cultivationSystemMap } = useWorldStore.getState();

    const TIERED_STAT_OPTIONS = useMemo(() => {
        const effectiveTierMap = (cultivationSystemMap && Object.keys(cultivationSystemMap).length > 0) ? Object.fromEntries(Object.entries(cultivationSystemMap).map(([name, tier]) => [tier, name])) : TIER_NAMES_MAP;
        const sortedTiers = Object.entries(effectiveTierMap).map(([tier, name]) => ({ tier: Number(tier), name })).filter(item => item.tier > 0).sort((a, b) => a.tier - b.tier);
        return ['未入阶', ...sortedTiers.flatMap(tierItem => Object.entries(SUB_TIER_NAMES_MAP).filter(([subTier]) => Number(subTier) > 0).map(([_, subTierName]) => `${tierItem.name} ${subTierName}`.trim()) )];
    }, [cultivationSystemMap]);


    const handleUpdate = async () => { setIsUpdating(true); await actionHandler.updateCharacterInfo(character.characterId || character.name); setIsUpdating(false); };
    const handleClearPortraitLibraryLink = async () => {
        await updateCharacter({ portraitAssetId: undefined });
        await useCharacterStore.getState()._loadCharacterPortraits();
    };
    
    const handleRename = (newName: string) => actionHandler.renameCharacter(character.name, newName);
    // FIX: Changed to call 'unfollowNpc' which correctly represents the action of removing a character from the followed list, aligning with UI patterns and preventing data corruption from a non-existent function.
    const handleConfirmDelete = async () => {
        const story = (window as any).stores?.useGameStore?.getState?.()?.storyHistory?.slice(-1)?.[0]?.story || '';
        const inScene = story.includes(character.name);
        // 粗略：在场其他人名（非自己）是否出现
        const others = allCharacters.filter(c => c.name !== character.name && !c.name.includes('主角') && story.includes(c.name));
        const name = character.name;
        await actionHandler.permanentlyDeleteCharacter(name, { isInCurrentScene: inScene, aloneInScene: inScene && others.length === 0 });
        setIsDeleteConfirmVisible(false);
        onCloseList();
        window.dispatchEvent(new CustomEvent('vn-character-purged', { detail: { name } }));
    };
    
    const handleStatUpdate = async (fieldPath: string, newValue: any) => { const setNestedValue = (obj: any, path: string, value: any) => { const keys = path.split('.'); const lastKey = keys.pop()!; let current = obj; for(const key of keys) { if(current[key] === undefined) current[key] = {}; current = current[key]; } current[lastKey] = value; }; const updates: Record<string, unknown> = {}; setNestedValue(updates, fieldPath, newValue); await updateCharacter(updates as Partial<Character>); };

    const isMale = isMaleSex(character.gender);
    const bodyTypeOptions = isMale ? MaleBodyTypeOptions : FemaleBodyTypeOptions;
    const bodyTypeStyle = isMale ? 'bg-sky-200 text-black hover:bg-sky-300' : 'bg-pink-300 text-white hover:bg-pink-400';
    const charmLabel = isMale ? '男性魅力' : '女性魅力';
    const charmStyle = isMale ? 'bg-sky-200 text-black' : 'bg-pink-300 text-white';

    const lifespanYears = isFinite(character.lifespanDays) ? (character.lifespanDays / 365).toFixed(0) : '不朽';
    const ageYears = Math.floor(character.ageInDays / 365);
    
    const relationshipsWithProtagonist = useMemo(() => {
        if (isProtagonist || !character.relationships || !protagonistName) { return []; }
        return character.relationships.filter(r => r.with === protagonistName);
    }, [character.relationships, isProtagonist, protagonistName]);

    return (
        <>
            <div className="flex-grow overflow-y-auto p-6 flex flex-col xl:flex-row gap-6">
                <div className="w-full xl:w-2/5 flex flex-col gap-6 flex-shrink-0">
                    <div className="rounded-lg border border-indigo-800/60 bg-gray-900/70 p-3 space-y-2">
                        <div className="text-xs text-gray-400">角色立绘与男女独立素材库</div>
                        <button onClick={() => setIsPortraitLibraryVisible(true)} aria-label="打开男女立绘库并上传或管理角色立绘" className="w-full py-2 px-3 bg-indigo-700 text-white rounded-md hover:bg-indigo-600 transition-colors text-sm">上传立绘 / 管理男女立绘库</button>
                    </div>
                    {!isProtagonist && !isMale ? (
                        <div className="flex flex-col gap-6">
                            <div className="flex-1 min-h-0">
                                <div className="aspect-[3/4] w-full bg-gray-900 rounded-lg overflow-hidden relative">
                                    {character.portraitUrl ? <img src={character.portraitUrl} alt="角色上半身立绘" className="w-full h-full object-cover"/> : <ImagePlaceholder />}
                                </div>
                                <div className="mt-1 text-center text-xs text-gray-400">上半身</div>
                            </div>
                            <div className="flex-1 min-h-0">
                                <div className="aspect-[9/16] w-full bg-gray-900 rounded-lg overflow-hidden relative">
                                    {character.fullBodyPortraitUrl ? <img src={character.fullBodyPortraitUrl} alt="角色全身立绘" className="w-full h-full object-cover"/> : <ImagePlaceholder />}
                                </div>
                                <div className="mt-1 text-center text-xs text-gray-400">全身</div>
                            </div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <div className="aspect-[3/4] bg-gray-900 rounded-lg overflow-hidden relative">{character.portraitUrl ? <img src={character.portraitUrl} alt="角色上半身立绘" className="w-full h-full object-cover"/> : <ImagePlaceholder />}</div>
                                <div className="mt-1 text-center text-xs text-gray-400">上半身</div>
                            </div>
                            <div>
                                <div className="aspect-[9/16] bg-gray-900 rounded-lg overflow-hidden relative">{character.fullBodyPortraitUrl ? <img src={character.fullBodyPortraitUrl} alt="角色全身立绘" className="w-full h-full object-cover"/> : <ImagePlaceholder />}</div>
                                <div className="mt-1 text-center text-xs text-gray-400">全身</div>
                            </div>
                        </div>
                    )}
                    <div className="space-y-2">
                        <div className="text-xs text-gray-500 text-center">{character.portraitAssetId !== undefined ? `当前关联独立立绘组 #${character.portraitAssetId}` : '尚未关联立绘库资源'}</div>
                        {character.portraitAssetId !== undefined && <button onClick={() => void handleClearPortraitLibraryLink()} className="w-full py-2 px-4 bg-gray-700 text-gray-200 rounded-md hover:bg-gray-600 transition-colors text-sm">解除立绘库关联</button>}
                    </div>
                    {!isProtagonist && <button onClick={() => setIsDeleteConfirmVisible(true)} className="w-full mt-8 mb-2 flex-shrink-0 py-2 px-4 bg-red-800/80 text-white rounded-md hover:bg-red-700 transition-colors text-sm">清除因果</button>}
                    <CharacterActivityTimelinePanel character={character} />
                </div>

                <div className="w-full xl:w-3/5 space-y-6">
                    <div className="flex justify-between items-start gap-4">
                        <EditableNameButton initialName={character.name} gender={character.gender} onSave={handleRename}/>
                        <div className="flex flex-col sm:flex-row gap-2 flex-shrink-0">
                            <button onClick={handleUpdate} disabled={isUpdating} className="py-2 px-3 bg-gray-700 text-white rounded-md hover:bg-gray-600 disabled:opacity-50 transition-colors text-sm">{isUpdating ? '更新中...' : '更新信息'}</button>
                            {!isProtagonist && (character.isFollowed
                                ? <button onClick={() => { void actionHandler.unfollowNpc(character.name); }} className="py-2 px-3 bg-yellow-700 text-white rounded-md hover:bg-yellow-600 transition-colors text-sm">不再关注</button>
                                : <button onClick={() => { void actionHandler.followNewNpc(character.name, character.gender); }} className="py-2 px-3 bg-indigo-700 text-white rounded-md hover:bg-indigo-600 transition-colors text-sm">可关注</button>)}
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-md border border-gray-700 bg-gray-900/50 p-3 text-sm">
                        <label className="flex items-center gap-2 text-amber-200">
                            <input type="checkbox" checked={character.preventDeath === true} disabled={isPolicyBusy || character.lifeStatus === 'deceased' || !character.characterId}
                                onChange={async event => {
                                    const enabled = event.target.checked;
                                    if (!window.confirm(enabled
                                        ? `确认对「${character.name}」启用禁止死亡？世界模拟将阻止寿命、战斗和剧情数值将其标记为死亡，并记录合理的延寿行动。`
                                        : `确认取消「${character.name}」的禁止死亡？此后将恢复正常寿命死亡规则。`)) { event.target.checked = character.preventDeath === true; return; }
                                    setIsPolicyBusy(true);
                                    try { await setCharacterPreventDeath(character.characterId!, enabled); }
                                    catch (error) { useGameStore.getState()._setError(error instanceof Error ? error.message : String(error)); }
                                    finally { setIsPolicyBusy(false); }
                                }} />
                            <span>禁止死亡</span>
                        </label>
                        {!isProtagonist && isFemaleSex(character.gender) && <label className="flex items-center gap-2 text-pink-200">
                            <input type="checkbox" checked={character.protagonistExclusive === true} disabled={isPolicyBusy || !character.characterId}
                                onChange={async event => {
                                    const enabled = event.target.checked;
                                    if (!window.confirm(enabled
                                        ? `确认将「${character.name}」设为主角专属？与其他男性 NPC 的现有关联将被清除，今后不会与其他男性 NPC 建立相识或情感/性关系。`
                                        : `确认取消「${character.name}」的主角专属限制？此后恢复普通社交规则。`)) { event.target.checked = character.protagonistExclusive === true; return; }
                                    setIsPolicyBusy(true);
                                    try { await setCharacterProtagonistExclusive(character.characterId!, enabled); }
                                    catch (error) { useGameStore.getState()._setError(error instanceof Error ? error.message : String(error)); }
                                    finally { setIsPolicyBusy(false); }
                                }} />
                            <span>主角专属</span>
                        </label>}
                        {isPolicyBusy && <span className="text-xs text-gray-400">规则应用中…</span>}
                        {character.lifeStatus === 'deceased' && <span className="text-xs text-gray-500">正常死亡记录（不可复活）</span>}
                    </div>

                     <div className="p-3 bg-gray-900/30 rounded-lg space-y-4">
                        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                            <div className="flex gap-x-2 text-sm items-center">
                                <dt className="font-medium text-gray-400 col-span-1 truncate">性别</dt>
                                <dd className="text-gray-200 flex-grow">
                                    <select
                                        className="w-full text-center px-3 py-1 rounded shadow bg-gray-700 text-white border border-gray-600"
                                        value={(character.gender || '').includes('女') ? '女性' : '男性'}
                                        onChange={(e) => {
                                            const g = e.target.value === '女性' ? '女性' : '男性';
                                            const cur = (character.gender || '').includes('女') ? '女性' : '男性';
                                            if (g === cur) return;
                                            // 交给外层 CharacterDetailView 的弹窗状态——用自定义事件
                                            window.dispatchEvent(new CustomEvent('vn-gender-replace', { detail: { name: character.name, from: cur, to: g, description: buildCharacterBehaviorProfile(character).description || '' } }));
                                            // 立刻把 UI 选回原性别，等用户确认后再真改
                                            e.target.value = cur;
                                        }}
                                    >
                                        <option value="男性">男性</option>
                                        <option value="女性">女性</option>
                                    </select>
                                </dd>
                            </div>
                            <EditableStat label="年龄" value={String(character.age)} onSave={(val) => updateCharacter({ age: parseInt(val, 10) || character.age })} />
                            <div className="flex gap-x-2 text-sm items-center"><dt className="font-medium text-gray-400 whitespace-nowrap">寿命</dt><dd className="text-gray-200 flex-grow" title={`当前年龄: ${ageYears} / ${lifespanYears}`}><span className={`w-full text-center block px-3 py-1 rounded shadow bg-gray-700`}>{ageYears} / {lifespanYears} 年 · {character.lifeStatus === 'deceased' ? '已死亡' : '存活'}</span></dd></div>
                            <EditableStat label="身高" value={character.height} onSave={(val) => updateCharacter({ height: val })} />
                            <EditableStat label="身材" value={character.bodyType} onSave={(val) => updateCharacter({ bodyType: val })} options={bodyTypeOptions} valueClassName={bodyTypeStyle} />
                            <div className="flex gap-x-2 text-sm items-center"><dt className="font-medium text-gray-400 whitespace-nowrap">{charmLabel}</dt><dd className="text-gray-200 flex-grow"><span className={`w-full text-center block px-3 py-1 rounded shadow ${charmStyle}`}>{Number.isFinite(Number(character.charm)) ? Number(character.charm) : 0}</span></dd></div>
                            <EditableStat label="修为境界" value={character.combatStats?.cultivationLevel?.name || '凡人'} onSave={(val) => updateCharacter({ combatStats: { ...character.combatStats, cultivationLevel: { ...character.combatStats.cultivationLevel, name: val } }})} valueClassName="bg-white text-black hover:bg-gray-200 font-bold" options={TIERED_STAT_OPTIONS} />
                        </div>
                         {!isProtagonist && (
                         <div className="pt-4 border-t border-gray-700/50 space-y-2">
                           <div className="flex gap-x-2 text-sm items-start">
                             <dt className="font-medium text-gray-400 mt-1 whitespace-nowrap">与主角关系</dt>
                             <dd className="text-gray-200 flex-grow space-y-2">
                               {(character.relationships || []).filter(r => !protagonistName || r.with === protagonistName).length === 0 && (
                                 <p className="text-xs text-gray-500">暂无已确认关系；可在下方“自主好感度”中管理或添加。</p>
                               )}
                               <div className="flex flex-wrap gap-1">
                                 {(character.relationships || []).filter(r => !protagonistName || r.with === protagonistName).filter(r => !!String(r.type || '').trim()).map(rel => (
                                   <button key={rel.type} type="button" className="rounded-full border border-pink-500/60 bg-pink-950/70 px-2.5 py-1 text-xs text-pink-200 hover:bg-pink-900" title="点击查看或编辑双方身份称谓与完整关系说明" onClick={() => window.dispatchEvent(new CustomEvent('vn-open-relationship-editor', { detail: { sourceName: character.name, otherName: rel.with, type: rel.type } }))}>{rel.type}</button>
                                 ))}
                                 {protagonistName && <button type="button" className="rounded-full border border-dashed border-indigo-400 px-2.5 py-1 text-xs text-indigo-300 hover:bg-indigo-900/50" onClick={() => window.dispatchEvent(new CustomEvent('vn-open-relationship-editor', { detail: { sourceName: character.name, otherName: protagonistName } }))}>+ 添加关系类型</button>}
                               </div>
                             </dd>
                           </div>
                         </div>
                       )}
                         <button onClick={() => setIsAssetScreenVisible(true)} className="w-full text-center py-2 px-4 bg-yellow-600/80 text-black rounded-md hover:bg-yellow-500 transition-colors text-sm font-semibold">资产清单</button>
                    </div>
                    
                    <div className="mb-3">
                        <button
                            type="button"
                            onClick={async () => {
                                try {
                                    await actionHandler.confirmCharacterSheetSave(character.name);
                                    alert('角色资料已保存；需要同步的女性状态卡也已完成事务提交。');
                                } catch (error) {
                                    useGameStore.getState()._setError(error instanceof Error ? error.message : '角色资料确认保存失败。');
                                }
                            }}
                            className="w-full py-2 px-3 bg-indigo-700 hover:bg-indigo-600 text-white text-sm rounded"
                        >
                            确认保存角色设定（写入底层逻辑）
                        </button>
                        <p className="text-xs text-gray-500 mt-1">修改外貌/性格/数值后请点击，确保剧情与性爱状态读取最新面板。</p>
                    </div>
                    <div className="rounded-lg border border-indigo-800/50 bg-gray-900/40 p-3 space-y-4">
                        <div><h3 className="text-lg font-bold text-indigo-200">人物初始设定（独立保存）</h3><p className="text-xs text-gray-500">初始资料与后续经历摘要分开存储。锁定只保护初始设定，不阻止当前经历摘要继续更新。</p></div>
                        <EditableTextArea label="初始人物简介" value={profileMemory.initial.description} flagLabel="锁定初始设定" isFlagChecked={profileMemory.initial.locked.description} isDisabled={profileMemory.initial.locked.description} onValueChange={(val) => void updateCharacter({ profileMemory: updateCharacterProfileInitial(character, 'description', val), description: val })} onFlagChange={(flag) => void updateCharacter({ profileMemory: updateCharacterProfileInitial(character, 'description', profileMemory.initial.description, flag) })} />
                        <EditableTextArea label="初始人物性格及特点" value={profileMemory.initial.personalityTraitsText} flagLabel="锁定初始设定" isFlagChecked={profileMemory.initial.locked.personalityTraitsText} isDisabled={profileMemory.initial.locked.personalityTraitsText} onValueChange={(val) => void updateCharacter({ profileMemory: updateCharacterProfileInitial(character, 'personalityTraitsText', val), personalityTraitsText: val })} onFlagChange={(flag) => void updateCharacter({ profileMemory: updateCharacterProfileInitial(character, 'personalityTraitsText', profileMemory.initial.personalityTraitsText, flag) })} />
                        <EditableTextArea label="初始人物喜好" value={profileMemory.initial.preferencesText} flagLabel="锁定初始设定" isFlagChecked={profileMemory.initial.locked.preferencesText} isDisabled={profileMemory.initial.locked.preferencesText} onValueChange={(val) => void updateCharacter({ profileMemory: updateCharacterProfileInitial(character, 'preferencesText', val), preferences: { ...character.preferences, text: val } })} onFlagChange={(flag) => void updateCharacter({ profileMemory: updateCharacterProfileInitial(character, 'preferencesText', profileMemory.initial.preferencesText, flag), preferences: { ...character.preferences, isLocked: flag } })} />
                    </div>
                    <div className="rounded-lg border border-cyan-800/50 bg-gray-900/40 p-3 space-y-4">
                        <div><h3 className="text-lg font-bold text-cyan-200">人物当前状态归纳</h3><p className="text-xs text-gray-500">年度资料更新会基于剧情和已记录事件重新归纳当前状态，采用整合摘要，不会把每次输出无限追加。行为上下文同时读取初始设定与当前归纳。</p></div>
                        <EditableTextArea label="当前人物简介摘要" value={profileMemory.current.description} flagLabel="仅添加新证据" isFlagChecked={profileMemory.updateMode.description === 'evidence-add'} onValueChange={(val) => void updateCharacter({ profileMemory: { ...profileMemory, current: { ...profileMemory.current, description: val } } })} onFlagChange={(flag) => void updateCharacter({ profileMemory: updateCharacterProfileMode(character, 'description', flag ? 'evidence-add' : 'consolidate') })} />
                        <EditableTextArea label="当前性格及特点摘要" value={profileMemory.current.personalityTraitsText} flagLabel="仅添加新证据" isFlagChecked={profileMemory.updateMode.personalityTraitsText === 'evidence-add'} onValueChange={(val) => void updateCharacter({ profileMemory: { ...profileMemory, current: { ...profileMemory.current, personalityTraitsText: val } } })} onFlagChange={(flag) => void updateCharacter({ profileMemory: updateCharacterProfileMode(character, 'personalityTraitsText', flag ? 'evidence-add' : 'consolidate') })} />
                        <EditableTextArea label="当前人物喜好摘要" value={profileMemory.current.preferencesText} flagLabel="仅添加新证据" isFlagChecked={profileMemory.updateMode.preferencesText === 'evidence-add'} onValueChange={(val) => void updateCharacter({ profileMemory: { ...profileMemory, current: { ...profileMemory.current, preferencesText: val } } })} onFlagChange={(flag) => void updateCharacter({ profileMemory: updateCharacterProfileMode(character, 'preferencesText', flag ? 'evidence-add' : 'consolidate') })} />
                    </div>
                    <AptitudePanel character={character} onUpdate={handleStatUpdate} />
                    <AffinitySection character={character} allCharacters={allCharacters} />
                    <CombatStatsPanel character={character} onUpdate={handleStatUpdate} tieredStatOptions={TIERED_STAT_OPTIONS} />
                    <CombatRoundPanel character={character} allCharacters={allCharacters} />
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                        <ProfessionPanel character={character} />
                        <OrganizationAffiliationPanel character={character} />
                    </div>
                    <SkillPanel character={character} />
                    <EquipmentPanel character={character} isProtagonist={isProtagonist} />
                    {isUpdating && <LoadingIndicator message="正在从故事中提取最新信息..."/>}
                    {isAssetScreenVisible && ( <AssetScreen assets={character.assets} onClose={() => setIsAssetScreenVisible(false)} /> )}
                </div>
            </div>
            {isPortraitLibraryVisible && <PortraitLibraryModal targetCharacter={character} onClose={() => setIsPortraitLibraryVisible(false)} />}
            {isDeleteConfirmVisible && (
                <div className="fixed inset-0 bg-black bg-opacity-80 z-50 flex items-center justify-center" onClick={() => setIsDeleteConfirmVisible(false)}>
                    <div className="bg-gray-800 p-6 rounded-lg shadow-xl" onClick={e => e.stopPropagation()}>
                        <h3 className="text-lg font-bold text-red-400">确认清除因果？</h3>
                        <p className="text-gray-300 my-4">此操作将从世界中彻底抹除角色“{character.name}”及其所有相关数据，且无法恢复。是否继续？</p>
                        <div className="flex justify-end gap-4"><button onClick={() => setIsDeleteConfirmVisible(false)} className="px-4 py-2 bg-gray-600 rounded">取消</button><button onClick={handleConfirmDelete} className="px-4 py-2 bg-red-600 text-white rounded">确认清除</button></div>
                    </div>
                </div>
            )}
        </>
    );
}

const CharacterList: React.FC<{ characters: Character[]; onSelect: (character: Character) => void; message: string; }> = ({ characters, onSelect, message }) => (
    <div className="flex-grow p-6 overflow-y-auto">
        {characters.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {characters.map(npc => (
                    <div key={npc.characterId || npc.name} className="text-left group">
                        <button onClick={() => onSelect(npc)} className="w-full">
                            <div className="aspect-[3/4] bg-gray-900 rounded-lg overflow-hidden relative transition-all duration-300 transform group-hover:scale-105">
                                {npc.portraitUrl ? <img src={npc.portraitUrl} alt={npc.name} className="w-full h-full object-cover" /> : <div className="w-full h-full bg-gray-900 flex items-center justify-center text-gray-500 text-2xl">{npc.name[0]}</div>}
                                <div className="absolute inset-0 bg-black/30 group-hover:bg-black/10 transition-colors"></div>
                            </div>
                        </button>
                        <div className="mt-2 text-center font-semibold text-gray-200 group-hover:text-indigo-300">
                            <EditableNameButton initialName={npc.name} gender={npc.gender} onSave={(newName) => actionHandler.renameCharacter(npc.name, newName)}/>
                        </div>
                    </div>
                ))}
            </div>
        ) : (<div className="flex items-center justify-center h-full text-gray-500"><p>{message}</p></div>)}
    </div>
);


const CharacterRegistryPanel: React.FC<{
    characters: Character[];
    query: string; setQuery: (value: string) => void;
    gender: '全部' | '男性' | '女性'; setGender: (value: '全部' | '男性' | '女性') => void;
    minimumTier: number; setMinimumTier: (value: number) => void;
    onSelect: (character: Character) => void;
    onTogglePreventDeath: (character: Character, enabled: boolean) => void;
    onToggleExclusive: (character: Character, enabled: boolean) => void;
    busyCharacterId: string | null;
    selectedIds: string[];
    protagonistId?: string;
    onToggleSelected: (id: string, checked: boolean) => void;
    onSelectAllFiltered: () => void;
    onClearSelection: () => void;
    onBulkPolicy: (field: 'preventDeath' | 'protagonistExclusive', enabled: boolean) => void;
}> = ({ characters, query, setQuery, gender, setGender, minimumTier, setMinimumTier, onSelect, onTogglePreventDeath, onToggleExclusive, busyCharacterId, selectedIds, protagonistId, onToggleSelected, onSelectAllFiltered, onClearSelection, onBulkPolicy }) => {
    return <div className="flex-grow overflow-y-auto p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 rounded-lg border border-gray-700 bg-gray-900/60 p-3">
            <input value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索姓名、简介或关系中出现的人物…" className="bg-gray-800 border border-gray-600 rounded px-3 py-2 text-sm text-white" />
            <select value={gender} onChange={event => setGender(event.target.value as '全部' | '男性' | '女性')} className="bg-gray-800 border border-gray-600 rounded px-3 py-2 text-sm text-white">
                <option value="全部">全部性别</option><option value="男性">男性</option><option value="女性">女性</option>
            </select>
            <select value={minimumTier} onChange={event => setMinimumTier(Number(event.target.value))} className="bg-gray-800 border border-gray-600 rounded px-3 py-2 text-sm text-white">
                <option value={0}>全部修为等阶</option>{Array.from({ length: 12 }, (_, index) => index + 1).map(tier => <option key={tier} value={tier}>{`${tier} 阶及以上`}</option>)}
            </select>
        </div>
        <div className="rounded-lg border border-indigo-800/60 bg-gray-900/70 p-3 space-y-2"><div className="flex flex-wrap items-center gap-2 text-xs text-gray-300"><span>批量政策操作 · 当前筛选 {characters.length} 人 · 已选 {selectedIds.length} 人</span><button type="button" disabled={!characters.length || !!busyCharacterId} onClick={onSelectAllFiltered} className="rounded bg-indigo-800 px-2 py-1 text-white disabled:opacity-40">全选当前筛选</button><button type="button" disabled={!selectedIds.length || !!busyCharacterId} onClick={onClearSelection} className="rounded bg-gray-700 px-2 py-1 text-white disabled:opacity-40">取消全选</button></div><div className="flex flex-wrap gap-2"><button type="button" disabled={!selectedIds.length || !!busyCharacterId} onClick={() => onBulkPolicy('preventDeath', true)} className="rounded bg-amber-800 px-3 py-1.5 text-xs text-white disabled:opacity-40">批量启用禁止死亡</button><button type="button" disabled={!selectedIds.length || !!busyCharacterId} onClick={() => onBulkPolicy('preventDeath', false)} className="rounded bg-gray-700 px-3 py-1.5 text-xs text-white disabled:opacity-40">批量取消禁止死亡</button><button type="button" disabled={!selectedIds.length || !!busyCharacterId || !characters.some(row => selectedIds.includes(row.characterId || '') && isFemaleSex(row.gender) && row.characterId !== protagonistId)} onClick={() => onBulkPolicy('protagonistExclusive', true)} className="rounded bg-pink-800 px-3 py-1.5 text-xs text-white disabled:opacity-40">批量启用主角专属（仅女性 NPC）</button><button type="button" disabled={!selectedIds.length || !!busyCharacterId || !characters.some(row => selectedIds.includes(row.characterId || '') && isFemaleSex(row.gender) && row.characterId !== protagonistId)} onClick={() => onBulkPolicy('protagonistExclusive', false)} className="rounded bg-gray-700 px-3 py-1.5 text-xs text-white disabled:opacity-40">批量取消主角专属</button></div><p className="text-[11px] text-gray-500">仅对当前筛选中的已选人物操作；主角专属只对女性 NPC 生效，男性 NPC 与主角自动跳过。每人独立提交，失败项会保留在选择中。</p></div>
        <div className="text-xs text-gray-400">现有活着的人物：{characters.length} 人。已故人物保留在历史中，不列入现有游戏人物总登记。</div>
        {characters.length ? <div className="space-y-2">
            {characters.map(character => <div key={character.characterId || character.name} className="grid grid-cols-1 lg:grid-cols-[28px_minmax(180px,1fr)_80px_120px_110px_110px] gap-3 items-center rounded-lg border border-gray-700 bg-gray-800/70 p-3"><input aria-label={`选择${character.name}`} type="checkbox" checked={!!character.characterId && selectedIds.includes(character.characterId)} disabled={!character.characterId || !!busyCharacterId} onChange={event => character.characterId && onToggleSelected(character.characterId, event.target.checked)} />
                <div className="min-w-0">
                    <button type="button" onClick={() => onSelect(character)} className="font-semibold text-left text-indigo-200 hover:text-white truncate max-w-full">{character.name}</button>
                    <p className="text-xs text-gray-400 truncate">{buildCharacterBehaviorProfile(character).description || '暂无人物简介'}</p>
                </div>
                <div className="text-xs text-gray-300">{character.gender}</div>
                <div className="text-xs text-gray-400">修为：{character.combatStats?.cultivationLevel?.name || '未入阶'}</div>
                <label className="flex items-center gap-2 text-xs text-amber-200">
                    <input type="checkbox" checked={character.preventDeath === true} disabled={!character.characterId || character.lifeStatus === 'deceased' || !!busyCharacterId} onChange={event => onTogglePreventDeath(character, event.target.checked)} />
                    禁止死亡
                </label>
                {character.characterId !== useCharacterStore.getState().protagonistId && isFemaleSex(character.gender)
                    ? <label className="flex items-center gap-2 text-xs text-pink-200"><input type="checkbox" checked={character.protagonistExclusive === true} disabled={!character.characterId || !!busyCharacterId} onChange={event => onToggleExclusive(character, event.target.checked)} />主角专属</label>
                    : <span className="text-xs text-gray-500">{character.characterId === useCharacterStore.getState().protagonistId ? '主角' : '—'}</span>}
            </div>)}
        </div> : <div className="text-center text-gray-500 py-12">没有符合筛选条件的活着人物。</div>}
    </div>;
};

interface CharacterScreenProps { onClose: () => void; initialSelectedName?: string | null; initialSelectedCharacterId?: string | null; }

const CharacterScreen: React.FC<CharacterScreenProps> = ({ onClose, initialSelectedName, initialSelectedCharacterId }) => {
    useCharacterStore(state => state.version);
    const { getProtagonist, getFollowedNPCs, getStrangerNPCs, getAllCharacters } = useCharacterStore.getState();
    const protagonist = getProtagonist();
    const followedNpcs = getFollowedNPCs();
    const strangerNpcs = getStrangerNPCs();
    const allCharacters = getAllCharacters();
    
    type MainTab = 'protagonist' | 'npc';
    type NpcSubTab = 'followed' | 'stranger' | 'registry';
    const initialTargetIsProtagonist = (!!initialSelectedCharacterId && initialSelectedCharacterId === protagonist?.characterId)
        || (!!initialSelectedName && initialSelectedName === protagonist?.name);

    const [activeMainTab, setActiveMainTab] = useState<MainTab>(initialTargetIsProtagonist ? 'protagonist' : initialSelectedCharacterId || initialSelectedName ? 'npc' : 'protagonist');
    const [activeNpcSubTab, setActiveNpcSubTab] = useState<NpcSubTab>('followed');
    const [registryQuery, setRegistryQuery] = useState('');
    const [registryGender, setRegistryGender] = useState<'全部' | '男性' | '女性'>('全部');
    const [registryMinimumTier, setRegistryMinimumTier] = useState(0);
    const [registryPolicyBusyId, setRegistryPolicyBusyId] = useState<string | null>(null);
    const [registrySelectedIds, setRegistrySelectedIds] = useState<string[]>([]);
    const [selectedNpcId, setSelectedNpcId] = useState<string | null>(initialSelectedCharacterId || null);
    const [selectedNpcName, setSelectedNpcName] = useState<string | null>(initialSelectedName || null);
    useEffect(() => {
        if (initialTargetIsProtagonist) {
            setActiveMainTab('protagonist');
            setSelectedNpcId(null);
            setSelectedNpcName(null);
        } else if (initialSelectedCharacterId || initialSelectedName) {
            setActiveMainTab('npc');
            setSelectedNpcId(initialSelectedCharacterId || null);
            setSelectedNpcName(initialSelectedName || null);
        }
    }, [initialSelectedCharacterId, initialSelectedName, initialTargetIsProtagonist]);

    const [genderModal, setGenderModal] = useState<null | { name: string; from: string; to: '男性' | '女性'; description: string }>(null);
    const [tempForm, setTempForm] = useState({ name: '', gender: '女性' as '男性' | '女性', summary: '', sceneInteraction: '', rewriteScene: true });
    const [genderBusy, setGenderBusy] = useState(false);

    useEffect(() => {
        const handler = (ev: Event) => {
            const d = (ev as CustomEvent).detail as { name: string; from: string; to: '男性' | '女性'; description: string };
            if (!d?.name) return;
            setGenderModal(d);
            setTempForm({
                name: '',
                gender: d.to,
                summary: '',
                sceneInteraction: '',
                rewriteScene: true,
            });
        };
        window.addEventListener('vn-gender-replace', handler as any);
        return () => window.removeEventListener('vn-gender-replace', handler as any);
    }, []);

    useEffect(() => {
        if ((selectedNpcId && !allCharacters.some(c => c.characterId === selectedNpcId)) || (selectedNpcName && !selectedNpcId && !allCharacters.some(c => c.name === selectedNpcName))) { setSelectedNpcId(null); setSelectedNpcName(null); }
    }, [allCharacters, selectedNpcId, selectedNpcName]);

    useEffect(() => {
        const onPurge = (ev: Event) => {
            const name = (ev as CustomEvent).detail?.name;
            if (name && selectedNpcName === name) setSelectedNpcName(null);
        };
        window.addEventListener('vn-character-purged', onPurge as any);
        return () => window.removeEventListener('vn-character-purged', onPurge as any);
    }, [selectedNpcName]);
    
    const selectNpc = (character: Character) => { setSelectedNpcId(character.characterId || null); setSelectedNpcName(character.name); setActiveMainTab('npc'); };
    const handleMainTabClick = (tab: MainTab) => { if (tab !== activeMainTab) { setSelectedNpcId(null); setSelectedNpcName(null); } setActiveMainTab(tab); };
    const registryCharacters = useMemo(() => allCharacters.filter(character => character.lifeStatus !== 'deceased'
        && matchesCharacterRegistrySearch(character, registryQuery)
        && (registryGender === '全部' || (registryGender === '女性' ? isFemaleSex(character.gender) : isMaleSex(character.gender)))
        && Math.max(0, Number(character.combatStats?.cultivationLevel?.tier || 0)) >= registryMinimumTier)
        .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')), [allCharacters, registryQuery, registryGender, registryMinimumTier]);
    const handleRegistrySelect = (character: Character) => {
        if (character.characterId && character.characterId === protagonist?.characterId) { setSelectedNpcId(null); setSelectedNpcName(null); setActiveMainTab('protagonist'); return; }
        selectNpc(character);
    };
    const handleRegistryPolicyToggle = async (character: Character, field: 'preventDeath' | 'protagonistExclusive', enabled: boolean) => {
        if (!character.characterId) return;
        const confirmed = window.confirm(field === 'preventDeath'
            ? (enabled ? `确认对「${character.name}」启用禁止死亡？` : `确认取消「${character.name}」的禁止死亡？`)
            : (enabled ? `确认将「${character.name}」设为主角专属？现有其他男性 NPC 关系将被清除。` : `确认取消「${character.name}」的主角专属限制？`));
        if (!confirmed) return;
        if (registryPolicyBusyId) return;
        setRegistryPolicyBusyId(character.characterId);
        try {
            if (field === 'preventDeath') await setCharacterPreventDeath(character.characterId, enabled);
            else await setCharacterProtagonistExclusive(character.characterId, enabled);
        } catch (error) { useGameStore.getState()._setError(error instanceof Error ? error.message : String(error)); }
        finally { setRegistryPolicyBusyId(null); }
    };
    const handleRegistryBulkPolicy = async (field: 'preventDeath' | 'protagonistExclusive', enabled: boolean) => {
        if (registryPolicyBusyId || !registrySelectedIds.length) return;
        const selected = registryCharacters.filter(character => character.characterId && registrySelectedIds.includes(character.characterId));
        const eligible = field === 'protagonistExclusive'
            ? selected.filter(character => character.characterId !== protagonist?.characterId && isFemaleSex(character.gender))
            : selected.filter(character => character.lifeStatus !== 'deceased');
        const skipped = selected.length - eligible.length;
        if (!eligible.length) { useGameStore.getState()._setError('当前选择中没有符合该批量规则的人物。'); return; }
        const action = enabled ? '启用' : '取消';
        const fieldLabel = field === 'preventDeath' ? '禁止死亡' : '主角专属';
        if (!window.confirm(`确认对当前筛选中已选的 ${eligible.length} 人批量${action}${fieldLabel}吗？${skipped ? `\n另有 ${skipped} 人因性别、主角身份或状态限制而跳过。` : ''}\n每个人物独立提交，失败项会保留并列出。`)) return;
        const failures: string[] = [];
        const failedIds: string[] = [];
        for (const character of eligible) {
            const id = character.characterId!;
            setRegistryPolicyBusyId(id);
            try {
                if (field === 'preventDeath') await setCharacterPreventDeath(id, enabled);
                else await setCharacterProtagonistExclusive(id, enabled);
            } catch (error) { failures.push(`${character.name}：${error instanceof Error ? error.message : String(error)}`); failedIds.push(id); }
        }
        setRegistryPolicyBusyId(null);
        const succeeded = eligible.length - failures.length;
        setRegistrySelectedIds(failedIds);
        useGameStore.getState()._setError(`批量${fieldLabel}${action}完成：成功 ${succeeded} 人，失败 ${failures.length} 人，规则跳过 ${skipped} 人。${failures.length ? `\n${failures.join('；')}` : ''}`);
    };
    const selectedNpc = activeMainTab === 'npc' ? (selectedNpcId ? allCharacters.find(c => c.characterId === selectedNpcId) || null : selectedNpcName ? allCharacters.find(c => c.name === selectedNpcName) || null : null) : null;
    const characterToShow = activeMainTab === 'protagonist' ? protagonist : selectedNpc;
    
    if (!protagonist) return null;

    return (
    <>
        <div className="fixed inset-0 bg-black bg-opacity-70 z-50 flex items-center justify-center animate-fade-in" onClick={event => { event.stopPropagation(); onClose(); }}>
            <div className="bg-gray-800 rounded-lg shadow-2xl w-full max-w-7xl h-[95vh] flex flex-col" onClick={e => e.stopPropagation()}>
                <div className="flex justify-between items-center p-4 border-b border-gray-700 flex-shrink-0">
                    <div className="flex items-center gap-2">
                        <button onClick={() => handleMainTabClick('protagonist')} className={`px-4 py-2 text-lg rounded-md transition-colors ${activeMainTab === 'protagonist' ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:bg-gray-700'}`}>
                            {protagonist.name}
                        </button>
                        <button onClick={() => handleMainTabClick('npc')} className={`px-4 py-2 text-lg rounded-md transition-colors ${activeMainTab === 'npc' ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:bg-gray-700'}`}>
                            世间百态
                        </button>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
                        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>
                
                {characterToShow ? (
                    <CharacterDetailView character={characterToShow} isProtagonist={!!characterToShow.characterId && characterToShow.characterId === protagonist.characterId} allCharacters={allCharacters} onCloseList={() => { setSelectedNpcId(null); setSelectedNpcName(null); }} />
                ) : (
                    <div className="flex-grow flex flex-col overflow-hidden">
                        <div className="p-4 border-b border-gray-700 flex-shrink-0">
                             <div className="flex items-center gap-2">
                                <button onClick={() => setActiveNpcSubTab('followed')} className={`px-3 py-1 text-sm rounded-md transition-colors ${activeNpcSubTab === 'followed' ? 'bg-indigo-500' : 'bg-gray-700'}`}>
                                    已关注 ({followedNpcs.length})
                                </button>
                                <button onClick={() => setActiveNpcSubTab('stranger')} className={`px-3 py-1 text-sm rounded-md transition-colors ${activeNpcSubTab === 'stranger' ? 'bg-indigo-500' : 'bg-gray-700'}`}>
                                    陌生人 ({strangerNpcs.length})
                                </button>
                                <button onClick={() => setActiveNpcSubTab('registry')} className={`px-3 py-1 text-sm rounded-md transition-colors ${activeNpcSubTab === 'registry' ? 'bg-indigo-500' : 'bg-gray-700'}`}>
                                    人物总登记 ({allCharacters.filter(character => character.lifeStatus !== 'deceased').length})
                                </button>
                            </div>
                        </div>
                        {activeNpcSubTab === 'followed' && <CharacterList characters={followedNpcs} onSelect={selectNpc} message="你尚未关注任何人。" />}
                        {activeNpcSubTab === 'stranger' && <CharacterList characters={strangerNpcs} onSelect={selectNpc} message="你尚未遇到任何陌生人。" />}
                        {activeNpcSubTab === 'registry' && <CharacterRegistryPanel characters={registryCharacters} query={registryQuery} setQuery={setRegistryQuery} gender={registryGender} setGender={setRegistryGender} minimumTier={registryMinimumTier} setMinimumTier={setRegistryMinimumTier} onSelect={handleRegistrySelect} onTogglePreventDeath={(character, enabled) => void handleRegistryPolicyToggle(character, 'preventDeath', enabled)} onToggleExclusive={(character, enabled) => void handleRegistryPolicyToggle(character, 'protagonistExclusive', enabled)} busyCharacterId={registryPolicyBusyId} selectedIds={registrySelectedIds} protagonistId={protagonist?.characterId} onToggleSelected={(id, checked) => setRegistrySelectedIds(current => checked ? [...new Set([...current, id])] : current.filter(value => value !== id))} onSelectAllFiltered={() => setRegistrySelectedIds(registryCharacters.map(character => character.characterId).filter((id): id is string => !!id))} onClearSelection={() => setRegistrySelectedIds([])} onBulkPolicy={(field, enabled) => void handleRegistryBulkPolicy(field, enabled)} />}
                    </div>
                )}
            </div>
        </div>
{genderModal && (
                <div className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4" onClick={(e) => e.stopPropagation()}>
                    <div className="bg-gray-800 border border-pink-700 rounded-xl p-5 max-w-lg w-full space-y-3 shadow-2xl">
                        <h3 className="text-lg font-bold text-pink-300">是否删除当下人物，并生成相应性别的新人物？</h3>
                        <p className="text-sm text-gray-300">将全维度删除「{genderModal.name}」的面板、关系、性爱状态卡、势力成员引用等，再按下方临时面板生成新人。</p>
                        <p className="text-xs text-gray-500">原性别：{genderModal.from} → 目标：{genderModal.to}</p>
                        <label className="block text-sm text-gray-400">人物名字
                            <input className="mt-1 w-full bg-gray-900 border border-gray-600 rounded px-2 py-1.5 text-white" placeholder="可沿用原姓名；也可输入其他未被占用的姓名" value={tempForm.name} onChange={e => setTempForm(f => ({ ...f, name: e.target.value }))} />
                        </label>
                        <label className="block text-sm text-gray-400">性别
                            <select className="mt-1 w-full bg-gray-900 border border-gray-600 rounded px-2 py-1.5 text-white" value={tempForm.gender} onChange={e => setTempForm(f => ({ ...f, gender: e.target.value as '男性' | '女性' }))}>
                                <option value="男性">男性</option>
                                <option value="女性">女性</option>
                            </select>
                        </label>
                        <label className="block text-sm text-gray-400">人物总述
                            <textarea className="mt-1 w-full bg-gray-900 border border-gray-600 rounded px-2 py-1.5 text-white text-sm" rows={3} value={tempForm.summary} onChange={e => setTempForm(f => ({ ...f, summary: e.target.value }))} />
                        </label>
                        <label className="flex items-center gap-2 text-sm text-gray-300">
                            <input type="checkbox" checked={tempForm.rewriteScene} onChange={e => setTempForm(f => ({ ...f, rewriteScene: e.target.checked }))} />
                            当下场景互动（若为当前场景角色，勾选后可输入互动并重写本段场景）
                        </label>
                        {tempForm.rewriteScene && (
                            <textarea className="w-full bg-gray-900 border border-gray-600 rounded px-2 py-1.5 text-white text-sm" rows={2} placeholder="与这个新人物在当前场景的互动…" value={tempForm.sceneInteraction} onChange={e => setTempForm(f => ({ ...f, sceneInteraction: e.target.value }))} />
                        )}
                        <div className="flex gap-2 justify-end pt-2">
                            <button type="button" className="px-4 py-2 rounded bg-gray-600 text-white" disabled={genderBusy} onClick={() => setGenderModal(null)}>取消</button>
                            <button type="button" className="px-4 py-2 rounded bg-pink-700 text-white" disabled={genderBusy || !tempForm.name.trim()} onClick={async () => {
                                setGenderBusy(true);
                                try {
                                    await actionHandler.replaceCharacterWithGenderForm(genderModal.name, {
                                        name: tempForm.name.trim(),
                                        gender: tempForm.gender,
                                        summary: tempForm.summary,
                                        sceneInteraction: tempForm.sceneInteraction,
                                        rewriteScene: tempForm.rewriteScene,
                                    });
                                    setSelectedNpcId(null); setSelectedNpcName(tempForm.name.trim()); setActiveMainTab('npc');
                                    setGenderModal(null);
                                } catch (err) {
                                    console.error(err);
                                    alert('生成失败：' + (err instanceof Error ? err.message : String(err)));
                                } finally {
                                    setGenderBusy(false);
                                }
                            }}>{genderBusy ? '处理中…' : '确定'}</button>
                        </div>
                    </div>
                </div>
            )}

    </>
    );
};

export default CharacterScreen;
