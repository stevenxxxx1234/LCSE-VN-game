import '../domain/mediaModelExtensions';
import { canonicalizeGender } from '../services/genderUtils';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Character, CombatStats, AptitudeStat, TieredStat, Item, EquipmentSlot, PlayerAssets, Skill, Profession, SkillType, Location, NpcScheduleBlock, MaleBodyType, FemaleBodyType, MaleBodyTypeOptions, FemaleBodyTypeOptions, AutonomousAffinityRecord, RelationshipState } from '../types';
import type { DerivedEPAttribute } from '../domain/v213ModelExtensions';
import * as characterImageService from '../services/characterImageService';
import { getAllPortraitAssets, registerPortraitAssetReferenceReader } from '../services/portraitAssetService';
import { calculateCombatStats, calculateCharm, calculateLifespan, getEPForTier, getTierFromEP, generateTieredStatName, parseTieredStatName } from '../services/systemCalculator';
import { ecsManager } from '../services/ecsManager';
import { eventBus } from '../services/eventBus';
import { useWorldStore } from './useWorldStore'; // Import world store for cultivation map
import { idbStorage } from '../services/persistentStorage';
import { createCharacterId, ensureCharacterId } from '../domain/characterIdentity';
import { assertUniqueCharacterDisplayName } from '../domain/characterIdentityRules';
import { assertCharacterDeathTransitionAllowed, assertCharacterPolicyMutationAllowed, assertCharacterRelationshipProjectionAllowed, assertExclusivePolicyTargetAllowed } from '../domain/characterPolicyRules';
import { calculateAptitudeDerivedEP, normalizeAptitudeStat } from '../domain/aptitudeRules';
import { reconcileSpiritProgression } from '../domain/spiritProgressionRules';
import { resolveTechniqueRuntimeBonuses } from '../domain/techniqueRules';
import { normalizeAffinityRecords } from '../domain/affinityRules';
import { calculateDerivedEP, calculateDerivedEPAdjustment, calculateEquipmentEPBonuses } from '../domain/attributeRules';
import { sanitizeEconomyLedger } from '../domain/economy';
import '../domain/v213ModelExtensions';
import '../domain/v214ModelExtensions';
import '../domain/v444ModelExtensions';
import '../domain/v493ModelExtensions';
import '../domain/v511ModelExtensions';
import '../domain/v513ModelExtensions';
import { validateCharacterProfessionCourseCompletionLedgerV1 } from '../domain/professionCourseCompletionLedger';
import { validateCharacterProfessionCareerProgressionLedgerV1 } from '../domain/professionCareerProgressionRules';
import '../domain/v495ModelExtensions';
import { validateCharacterProfessionCredentialLedgerV1 } from '../domain/professionQualificationCharacterLedger';
import { findCharacterProfessionQualificationAssessmentReferenceBlockersV1 } from '../domain/professionQualificationAssessmentLedger';
import '../domain/v216ModelExtensions';
import { projectCharacterRuntimeExtensions } from '../domain/characterRuntimeExtensions';
import { makeAdministrativeSpatialBinding, resolveAdministrativeLocationRef } from '../domain/spatialBindingRules';
import { assertWorldTextAllowed, assertGeneratedWorldPayload, assertFemaleDescriptionPayload } from '../domain/worldContentPolicy';
import { ensureNpcAgentProfile } from '../domain/npcAgentRules';
import { normalizeAbilityList } from '../domain/abilityCatalog';
import { createGameCommand, gameCommandExecutor, type GameCommandType } from '../domain/gameCommand';
import { useGameStore } from './useGameStore';
import { assertAuthoritativeWriteContext } from '../domain/authoritativeWriteContext';
import { findCharacterOrganizationReferenceBlockers } from '../domain/factionOrganizationStructureRules';

const SAVE_GAME_KEY = 'visualNovelCharacterState_v10'; // Version bump for new data structures

const objectUrlCache = new Map<string, string>();
const createManagedObjectURL = (file: File) => { const url = URL.createObjectURL(file); objectUrlCache.set(url, file.name); return url; };
const revokeManagedObjectURL = (url?: string) => {
    if (!url || !objectUrlCache.has(url)) return;
    try { URL.revokeObjectURL(url); }
    catch (error) { console.warn('[character-media] failed to revoke transient object URL', error); }
    finally { objectUrlCache.delete(url); }
};

const APTITUDE_TIERS: Readonly<AptitudeStat[]> = [ { name: '普通', tier: 1 }, { name: '优秀', tier: 2 }, { name: '精英', tier: 3 }, { name: '天才', tier: 4 }, { name: '传说', tier: 5 }, ];
const MALE_CHARM_TIERS: Readonly<AptitudeStat[]> = [ { name: '普通容貌资质', tier: 1 }, { name: '较好容貌资质', tier: 2 }, { name: '优秀容貌资质', tier: 3 }, { name: '俊秀容貌资质', tier: 4 }, { name: '英俊容貌资质', tier: 5 }, ];
const FEMALE_CHARM_TIERS: Readonly<AptitudeStat[]> = [ { name: '普通容貌资质', tier: 1 }, { name: '秀美容貌资质', tier: 2 }, { name: '美艳容貌资质', tier: 3 }, { name: '柔美容貌资质', tier: 4 }, { name: '绝美容貌资质', tier: 5 }, ];

const findAptitude = (value: any, tiers: Readonly<AptitudeStat[]>, defaultTier: AptitudeStat): AptitudeStat =>
    normalizeAptitudeStat(value, tiers, defaultTier);

interface CharacterState {
    protagonistId: string | null;
    version: number;

    getProtagonist: () => Character | null;
    getFollowedNPCs: () => Character[];
    getStrangerNPCs: () => Character[]; // 法则归正: 新增
    getAllCharacters: () => Character[];
    getLivingCharacters: () => Character[];
    
    sanitizeAndCalculateStats: (newCharData: Partial<Character>, baseCharData: Partial<Character>) => Character;
    
    _internal_setProtagonist: (char: Character) => void;
    _internal_addOrUpdateCharacter: (char: Character) => void;
    _internal_removeCharacter: (name: string, forcePurge?: boolean) => void;
    _internal_updateCharacter: (name: string, updates: Partial<Character>, commandMeta?: { commandType?: GameCommandType; origin?: string; parameters?: Record<string, unknown> }) => void;
    _internal_renameCharacter: (oldName: string, newName: string) => void;
    _internal_clearAllCharacters: () => Promise<void>;
    _internal_setCharacterImage: (characterName: string, type: 'portrait' | 'fullBody', file: File) => void;
    _loadCharacterPortraits: () => Promise<void>;
    _cleanupUnusedManagedObjectURLs: () => void;
}

export const useCharacterStore = create<CharacterState>()(
    persist(
        (set, get) => {
            /**
             * 根本性修复：实现一个健壮的“深层合并”算法。
             * @param target 原始对象 (e.g., a full character object)
             * @param source 要合并的更新对象 (e.g., { combatStats: { cultivationAptitude: ... } })
             * @returns 一个新的、被正确合并了所有嵌套属性的对象
             */
            const deepMerge = (target: any, source: any): any => {
                const output = { ...target };
            
                for (const key in source) {
                    if (Object.prototype.hasOwnProperty.call(source, key)) {
                        const sourceValue = source[key];
                        const targetValue = target[key];
            
                        if (
                            typeof sourceValue === 'object' &&
                            sourceValue !== null &&
                            !Array.isArray(sourceValue) &&
                            targetValue &&
                            typeof targetValue === 'object' &&
                            !Array.isArray(targetValue)
                        ) {
                            output[key] = deepMerge(targetValue, sourceValue);
                        } else {
                            output[key] = sourceValue;
                        }
                    }
                }
            
                return output;
            };
        
            return {
            protagonistId: null,
            version: 0,
            
            getProtagonist: () => { const id = get().protagonistId; if (!id) return null; return ecsManager.getComponent<Character>(id, 'character') || null; },
            getFollowedNPCs: () => { const protagonistId = get().protagonistId; return ecsManager.getAllEntitiesWithComponent('character').map(e => e.components.character).filter(c => c.characterId !== protagonistId && c.isFollowed && c.lifeStatus !== 'deceased'); },
            getStrangerNPCs: () => { const protagonistId = get().protagonistId; return ecsManager.getAllEntitiesWithComponent('character').map(e => e.components.character).filter(c => c.characterId !== protagonistId && !c.isFollowed && c.lifeStatus !== 'deceased'); },
            getAllCharacters: () => ecsManager.getAllEntitiesWithComponent('character').map(e => e.components.character),
            getLivingCharacters: () => ecsManager.getAllEntitiesWithComponent('character').map(e => e.components.character).filter(c => c.lifeStatus !== 'deceased'),

            /**
             * **“天道”中枢**: 此函数是角色数据更新的唯一入口和绝对法则。
             * 无论何时何地对角色数据进行任何修改（手动、AI、时间流逝），都必须经过此函数。
             * 它会严格按照“天道”法则，重新计算所有衍生属性，确保数据的绝对一致性和实时联动。
             */
            sanitizeAndCalculateStats: (characterInput, baseCharInput) => {
                const { cultivationSystemMap } = useWorldStore.getState();
                const baseChar = (baseCharInput || {}) as Partial<Character>;
                const genderCanon = canonicalizeGender(characterInput.gender || baseChar.gender || '男性');
                const isMale = genderCanon === '男性';
                characterInput = { ...characterInput, gender: genderCanon };
                
                let merged = { ...baseChar, ...characterInput, gender: genderCanon } as Partial<Character>;
                merged.affinities = normalizeAffinityRecords(merged.affinities);
                // Scan every textual leaf, including nested generated profile fields,
                // before any derived calculation or ECS write.
                assertGeneratedWorldPayload(merged, '角色权威数据');
                if (genderCanon === '女性') assertFemaleDescriptionPayload(merged, `女性角色 ${String(merged.name || '')} 权威资料`);

                const safeEquipmentEntries: Array<[string, Item | null]> = Object.entries(merged.equipment || {}).map(([slot, item]): [string, Item | null] => {
                    if (!item) return [slot, item];
                    try {
                        const bonuses = calculateEquipmentEPBonuses({ [slot]: item });
                        const sanitizedBonuses = Object.keys(bonuses).length ? bonuses : undefined;
                        return [slot, { ...item, name: assertWorldTextAllowed(String(item.name || ''), '装备名称'), description: assertWorldTextAllowed(String(item.description || ''), '装备说明'), derivedEPBonuses: sanitizedBonuses }];
                    } catch (error) { throw new Error(`装备 ${String(item.name || item.id || slot)} 数据校验失败：${error instanceof Error ? error.message : String(error)}`); }
                });
                const safeEquipment = Object.fromEntries(safeEquipmentEntries) as Character['equipment'];
                merged = { ...merged, equipment: safeEquipment };
                
                // **天道法则：年龄双向同步**
                let finalAge = merged.age ?? 18;
                let finalAgeInDays = merged.ageInDays ?? 18 * 365;

                const ageWasManuallyUpdated = characterInput.age !== undefined && characterInput.age !== baseChar.age;
                const ageInDaysWasUpdatedByTime = characterInput.ageInDays !== undefined && characterInput.ageInDays !== baseChar.ageInDays;

                if (ageWasManuallyUpdated && !ageInDaysWasUpdatedByTime) {
                    finalAge = characterInput.age!;
                    finalAgeInDays = finalAge * 365;
                } else if (ageInDaysWasUpdatedByTime) {
                    finalAgeInDays = characterInput.ageInDays!;
                    finalAge = Math.floor(finalAgeInDays / 365);
                }

                let sanitizedBodyType = merged.bodyType || (isMale ? MaleBodyType.NORMAL : FemaleBodyType.NORMAL);
                const validOptions: string[] = isMale ? MaleBodyTypeOptions : FemaleBodyTypeOptions;
                if (!validOptions.includes(sanitizedBodyType)) {
                    sanitizedBodyType = isMale ? MaleBodyType.NORMAL : FemaleBodyType.NORMAL;
                }
                
                const s_new = (characterInput.combatStats || {}) as Partial<CombatStats>;
                const s_base = (baseChar.combatStats || {}) as Partial<CombatStats>;

                // 1. **最高指令仲裁**: 确立两大核心驱动力的权威状态。
                const processCoreStat = ( statName: 'cultivationLevel' | 'spirit', epName: 'cultivationEP' | 'spiritEP' ): { tieredStat: TieredStat, ep: number } => {
                    const newTieredStatInput = s_new[statName];
                    const baseTieredStat = s_base[statName] || { name: '未入阶', tier: 0, subTier: 0 };
                    const newEpInput = s_new[epName];
                    const rawBaseEp = s_base[epName];
                    const baseEp = typeof rawBaseEp === 'number' && Number.isFinite(rawBaseEp) && rawBaseEp >= 0
                        ? rawBaseEp
                        : getEPForTier(baseTieredStat.tier || 0, baseTieredStat.subTier || 0);

                    const nameChanged = newTieredStatInput && typeof newTieredStatInput === 'object' && newTieredStatInput.name !== baseTieredStat.name;
                    const hasValidNewEp = typeof newEpInput === 'number' && Number.isFinite(newEpInput) && newEpInput >= 0;
                    const epChanged = hasValidNewEp && newEpInput !== baseEp;

                    if (nameChanged) { // 手动修改名称具有最高权威
                        const newName = newTieredStatInput.name;
                        const { tier, subTier } = parseTieredStatName(newName, cultivationSystemMap);
                        const newEp = getEPForTier(tier, subTier);
                        return { tieredStat: { name: newName, tier, subTier }, ep: newEp };
                    }

                    if (epChanged) { // 系统更新EP具有次级权威
                        const newEp = newEpInput as number;
                        const { tier, subTier } = getTierFromEP(newEp);
                        const newName = generateTieredStatName(tier, subTier, cultivationSystemMap);
                        return { tieredStat: { name: newName, tier, subTier }, ep: newEp };
                    }
                    
                    // 无主动变更时，保持EP，但根据最新法则（如自定义修炼体系）重新生成名称以确保一致性
                    const { tier, subTier } = getTierFromEP(baseEp);
                    const consistentName = generateTieredStatName(tier, subTier, cultivationSystemMap);
                    return { tieredStat: { name: consistentName, tier, subTier }, ep: baseEp };
                };

                const { tieredStat: finalCultivationLevel, ep: finalCultivationEP } = processCoreStat('cultivationLevel', 'cultivationEP');
                const { ep: finalSpiritEP } = processCoreStat('spirit', 'spiritEP');

                // 2. **提取天赋**: 净化所有资质数据。
                const defaultAptitude: AptitudeStat = { name: '普通', tier: 1 };
                const charmTiers = isMale ? MALE_CHARM_TIERS : FEMALE_CHARM_TIERS;
                const defaultCharm = isMale ? MALE_CHARM_TIERS[0] : FEMALE_CHARM_TIERS[0];
                const aptitudes = {
                    cultivation: findAptitude(s_new.cultivationAptitude, APTITUDE_TIERS, defaultAptitude),
                    spirit: findAptitude(s_new.spiritAptitude ?? s_base.spiritAptitude, APTITUDE_TIERS, defaultAptitude),
                    enlightenment: findAptitude(s_new.enlightenmentAptitude, APTITUDE_TIERS, defaultAptitude),
                    strength: findAptitude(s_new.strengthAptitude, APTITUDE_TIERS, defaultAptitude),
                    agility: findAptitude(s_new.agilityAptitude, APTITUDE_TIERS, defaultAptitude),
                    constitution: findAptitude(s_new.constitutionAptitude, APTITUDE_TIERS, defaultAptitude),
                    charm: findAptitude(s_new.charmAptitude, charmTiers, defaultCharm),
                    gold: findAptitude(s_new.goldAffinityAptitude, APTITUDE_TIERS, defaultAptitude),
                    wood: findAptitude(s_new.woodAffinityAptitude, APTITUDE_TIERS, defaultAptitude),
                    water: findAptitude(s_new.waterAffinityAptitude, APTITUDE_TIERS, defaultAptitude),
                    fire: findAptitude(s_new.fireAffinityAptitude, APTITUDE_TIERS, defaultAptitude),
                    earth: findAptitude(s_new.earthAffinityAptitude, APTITUDE_TIERS, defaultAptitude),
                    wind: findAptitude(s_new.windAffinityAptitude, APTITUDE_TIERS, defaultAptitude),
                    thunder: findAptitude(s_new.thunderAffinityAptitude, APTITUDE_TIERS, defaultAptitude),
                };

                // 3. Unified derived-EP authority: all derived attributes persist
                // their source breakdown and manual offset. Later source growth
                // therefore never erases a deliberate EP edit.
                const getTieredStatFromEP = (ep: number): TieredStat => {
                    const { tier, subTier } = getTierFromEP(ep);
                    return { name: generateTieredStatName(tier, subTier, cultivationSystemMap), tier, subTier };
                };
                const baseCultivationEPForLink = (() => {
                    const value = s_base.cultivationEP;
                    const tiered = s_base.cultivationLevel || { tier: 0, subTier: 0 };
                    return typeof value === 'number' && Number.isFinite(value) && value >= 0
                        ? value : getEPForTier(tiered.tier || 0, tiered.subTier || 0);
                })();
                const baseSpiritEPForLink = (() => {
                    const value = s_base.spiritEP;
                    const tiered = s_base.spirit || { tier: 0, subTier: 0 };
                    return typeof value === 'number' && Number.isFinite(value) && value >= 0
                        ? value : getEPForTier(tiered.tier || 0, tiered.subTier || 0);
                })();
                const activeTechniqueBonuses = resolveTechniqueRuntimeBonuses(merged as unknown as Record<string, unknown>);
                const activeSpiritGrowthBonusBps = activeTechniqueBonuses.spiritGrowthBonusBps;
                const spiritProgression = reconcileSpiritProgression({
                    baseCultivationEP: baseCultivationEPForLink,
                    nextCultivationEP: finalCultivationEP,
                    baseSpiritEP: baseSpiritEPForLink,
                    requestedSpiritEP: finalSpiritEP,
                    baseSpiritAptitudeTier: findAptitude(s_base.spiritAptitude, APTITUDE_TIERS, defaultAptitude).tier,
                    nextSpiritAptitudeTier: aptitudes.spirit.tier,
                    hasExistingCharacter: typeof baseChar.characterId === 'string' && baseChar.characterId.length > 0,
                    allowIndependentSpiritGrowth: activeSpiritGrowthBonusBps > 0,
                    baseProgressionRuleVersion: baseChar.spiritProgressionRuleVersion,
                    baseSpiritEPProgressionOffset: s_base.spiritEPProgressionOffset,
                    requestedSpiritEPProgressionOffset: s_new.spiritEPProgressionOffset,
                    spiritGrowthBonusBps: activeSpiritGrowthBonusBps,
                });
                const finalSpiritEPLinked = spiritProgression.spiritEP;
                const finalSpiritLinked = getTieredStatFromEP(finalSpiritEPLinked);
                const derivedSpecs: Array<{
                    key: DerivedEPAttribute; statKey: keyof CombatStats; aptitudeTier: number;
                    cultivationSourceEP: number; spiritSourceEP: number;
                }> = [
                    { key: 'enlightenment', statKey: 'enlightenment', aptitudeTier: aptitudes.enlightenment.tier, cultivationSourceEP: finalCultivationEP, spiritSourceEP: finalSpiritEPLinked },
                    { key: 'strength', statKey: 'strength', aptitudeTier: aptitudes.strength.tier, cultivationSourceEP: finalCultivationEP, spiritSourceEP: 0 },
                    { key: 'agility', statKey: 'agility', aptitudeTier: aptitudes.agility.tier, cultivationSourceEP: finalCultivationEP, spiritSourceEP: 0 },
                    { key: 'constitution', statKey: 'constitution', aptitudeTier: aptitudes.constitution.tier, cultivationSourceEP: finalCultivationEP, spiritSourceEP: 0 },
                    { key: 'goldControl', statKey: 'goldControl', aptitudeTier: aptitudes.gold.tier, cultivationSourceEP: finalCultivationEP, spiritSourceEP: 0 },
                    { key: 'woodControl', statKey: 'woodControl', aptitudeTier: aptitudes.wood.tier, cultivationSourceEP: finalCultivationEP, spiritSourceEP: 0 },
                    { key: 'waterControl', statKey: 'waterControl', aptitudeTier: aptitudes.water.tier, cultivationSourceEP: finalCultivationEP, spiritSourceEP: 0 },
                    { key: 'fireControl', statKey: 'fireControl', aptitudeTier: aptitudes.fire.tier, cultivationSourceEP: finalCultivationEP, spiritSourceEP: 0 },
                    { key: 'earthControl', statKey: 'earthControl', aptitudeTier: aptitudes.earth.tier, cultivationSourceEP: finalCultivationEP, spiritSourceEP: 0 },
                    { key: 'windControl', statKey: 'windControl', aptitudeTier: aptitudes.wind.tier, cultivationSourceEP: finalCultivationEP, spiritSourceEP: 0 },
                    { key: 'thunderControl', statKey: 'thunderControl', aptitudeTier: aptitudes.thunder.tier, cultivationSourceEP: finalCultivationEP, spiritSourceEP: 0 },
                ];
                const baseCombat = s_base as Partial<CombatStats> & {
                    enlightenmentBaseEP?: number; enlightenmentEPAdjustment?: number;
                    derivedEPBaseValues?: Partial<Record<DerivedEPAttribute, number>>;
                    derivedEPAdjustments?: Partial<Record<DerivedEPAttribute, number>>;
                    derivedAttributeEPs?: Partial<Record<DerivedEPAttribute, number>>;
                };
                const inputCombat = s_new as Partial<CombatStats> & {
                    enlightenmentBaseEP?: number; enlightenmentEPAdjustment?: number;
                    derivedEPBaseValues?: Partial<Record<DerivedEPAttribute, number>>;
                    derivedEPAdjustments?: Partial<Record<DerivedEPAttribute, number>>;
                    derivedAttributeEPs?: Partial<Record<DerivedEPAttribute, number>>;
                };
                const equipmentEPBonuses = calculateEquipmentEPBonuses(safeEquipment);
                const adjustments: Partial<Record<DerivedEPAttribute, number>> = { ...(baseCombat.derivedEPAdjustments || {}) };
                const bases: Partial<Record<DerivedEPAttribute, number>> = { ...(baseCombat.derivedEPBaseValues || {}) };
                const calculatedEPs: Partial<Record<DerivedEPAttribute, number>> = {};
                const breakdowns: NonNullable<CombatStats['derivedEPBreakdowns']> = {};
                const enlightenmentBaseEP = Number.isFinite(baseCombat.enlightenmentBaseEP) ? Math.max(0, baseCombat.enlightenmentBaseEP!) : 0;
                const legacyEnlightenmentAdjustment = Number.isFinite(baseCombat.enlightenmentEPAdjustment) ? baseCombat.enlightenmentEPAdjustment! : 0;
                for (const spec of derivedSpecs) {
                    const previousBreakdown = baseCombat.derivedEPBreakdowns?.[spec.key];
                    const baseEP = spec.key === 'enlightenment'
                        ? enlightenmentBaseEP
                        : (Number.isFinite(bases[spec.key]) ? Math.max(0, bases[spec.key]!) : Math.max(0, Number(previousBreakdown?.baseEP) || 0));
                    const baseDerivedEP = calculateAptitudeDerivedEP(spec.cultivationSourceEP + spec.spiritSourceEP, spec.aptitudeTier);
                    const derivedGrowthBonusBps = activeTechniqueBonuses.aptitudeGrowthBonusBps
                        + (spec.key === 'enlightenment' ? activeTechniqueBonuses.enlightenmentGrowthBonusBps : 0);
                    const derivedEP = baseDerivedEP * (10_000 + Math.min(15_000, derivedGrowthBonusBps)) / 10_000;
                    bases[spec.key] = baseEP;
                    const equipmentEP = equipmentEPBonuses[spec.key] || 0;
                    const inputTiered = inputCombat[spec.statKey] as TieredStat | undefined;
                    const baseTiered = baseCombat[spec.statKey] as TieredStat | undefined;
                    const explicitInputEP = spec.key === 'enlightenment' ? inputCombat.enlightenmentEP
                        : spec.key === 'strength' ? inputCombat.strengthEP
                        : spec.key === 'agility' ? inputCombat.agilityEP
                        : spec.key === 'constitution' ? inputCombat.constitutionEP
                        : inputCombat.derivedAttributeEPs?.[spec.key];
                    const explicitBaseEP = spec.key === 'enlightenment' ? baseCombat.enlightenmentEP
                        : spec.key === 'strength' ? baseCombat.strengthEP
                        : spec.key === 'agility' ? baseCombat.agilityEP
                        : spec.key === 'constitution' ? baseCombat.constitutionEP
                        : baseCombat.derivedAttributeEPs?.[spec.key];
                    const inputStoredEP = Number.isFinite(explicitInputEP) ? explicitInputEP
                        : inputTiered ? getEPForTier(inputTiered.tier, inputTiered.subTier) : undefined;
                    const baseStoredEP = Number.isFinite(explicitBaseEP) ? explicitBaseEP
                        : baseTiered ? getEPForTier(baseTiered.tier, baseTiered.subTier) : undefined;
                    const hasPersistedBaseline = spec.key === 'enlightenment'
                        ? Number.isFinite(baseCombat.enlightenmentBaseEP) || Number.isFinite(baseCombat.enlightenmentEPAdjustment)
                        : Number.isFinite(bases[spec.key]) || !!previousBreakdown;
                    let adjustmentEP = Number.isFinite(adjustments[spec.key]) ? adjustments[spec.key]!
                        : (spec.key === 'enlightenment' ? legacyEnlightenmentAdjustment : 0);
                    const tierNameChanged = !!inputTiered && inputTiered.name !== baseTiered?.name;
                    const epChanged = inputStoredEP !== undefined && inputStoredEP !== baseStoredEP;
                    // One-time backward-compatible migration: V20.12 and earlier saves
                    // stored the displayed derived EP but had no explicit source/baseline
                    // contract for most attributes. Preserve that visible value as a
                    // manual offset instead of recomputing it down to an unbased default.
                    if (!hasPersistedBaseline && Number.isFinite(baseStoredEP)) {
                        adjustmentEP = calculateDerivedEPAdjustment(baseStoredEP, baseEP, derivedEP, equipmentEP);
                    }
                    if (tierNameChanged) {
                        const parsed = parseTieredStatName(inputTiered!.name, cultivationSystemMap);
                        if (parsed.tier > 0 || inputTiered!.name === '未入阶') {
                            adjustmentEP = calculateDerivedEPAdjustment(getEPForTier(parsed.tier, parsed.subTier), baseEP, derivedEP, equipmentEP);
                        }
                    } else if (epChanged && Number.isFinite(inputStoredEP) && inputStoredEP! >= 0) {
                        adjustmentEP = calculateDerivedEPAdjustment(inputStoredEP, baseEP, derivedEP, equipmentEP);
                    }
                    const finalEP = calculateDerivedEP({ baseEP, cultivationSourceEP: spec.cultivationSourceEP,
                        spiritSourceEP: spec.spiritSourceEP, aptitudeTier: spec.aptitudeTier, derivedEP,
                        equipmentEP, manualAdjustmentEP: adjustmentEP, finalEP: 0 });
                    adjustments[spec.key] = adjustmentEP;
                    calculatedEPs[spec.key] = finalEP;
                    breakdowns[spec.key] = { baseEP, cultivationSourceEP: spec.cultivationSourceEP,
                        spiritSourceEP: spec.spiritSourceEP, aptitudeTier: spec.aptitudeTier, derivedEP,
                        equipmentEP, manualAdjustmentEP: adjustmentEP, finalEP };
                }
                const enlightenmentEP = calculatedEPs.enlightenment || 0;
                const strengthEP = calculatedEPs.strength || 0;
                const agilityEP = calculatedEPs.agility || 0;
                const constitutionEP = calculatedEPs.constitution || 0;
                const goldControlEP = calculatedEPs.goldControl || 0;
                const woodControlEP = calculatedEPs.woodControl || 0;
                const waterControlEP = calculatedEPs.waterControl || 0;
                const fireControlEP = calculatedEPs.fireControl || 0;
                const earthControlEP = calculatedEPs.earthControl || 0;
                const windControlEP = calculatedEPs.windControl || 0;
                const thunderControlEP = calculatedEPs.thunderControl || 0;
                const enlightenmentAdjustment = adjustments.enlightenment || 0;

                const sanitizedBaseStats: CombatStats = {
                    cultivationLevel: finalCultivationLevel, spirit: finalSpiritLinked, enlightenment: getTieredStatFromEP(enlightenmentEP),
                    strength: getTieredStatFromEP(strengthEP), agility: getTieredStatFromEP(agilityEP), constitution: getTieredStatFromEP(constitutionEP),
                    goldControl: getTieredStatFromEP(goldControlEP), woodControl: getTieredStatFromEP(woodControlEP), waterControl: getTieredStatFromEP(waterControlEP),
                    fireControl: getTieredStatFromEP(fireControlEP), earthControl: getTieredStatFromEP(earthControlEP), windControl: getTieredStatFromEP(windControlEP),
                    thunderControl: getTieredStatFromEP(thunderControlEP),
                    cultivationAptitude: aptitudes.cultivation, spiritAptitude: aptitudes.spirit, enlightenmentAptitude: aptitudes.enlightenment,
                    strengthAptitude: aptitudes.strength, agilityAptitude: aptitudes.agility, constitutionAptitude: aptitudes.constitution,
                    charmAptitude: aptitudes.charm, goldAffinityAptitude: aptitudes.gold, woodAffinityAptitude: aptitudes.wood,
                    waterAffinityAptitude: aptitudes.water, fireAffinityAptitude: aptitudes.fire, earthAffinityAptitude: aptitudes.earth,
                    windAffinityAptitude: aptitudes.wind, thunderAffinityAptitude: aptitudes.thunder,
                    cultivationEP: finalCultivationEP, spiritEP: finalSpiritEPLinked,
                    spiritEPProgressionOffset: spiritProgression.spiritEPProgressionOffset,
                    enlightenmentEP, strengthEP, agilityEP, constitutionEP,
                    enlightenmentBaseEP, enlightenmentEPAdjustment: enlightenmentAdjustment,
                    derivedEPAdjustments: adjustments,
                    derivedEPBaseValues: bases,
                    derivedAttributeEPs: { ...calculatedEPs },
                    derivedEPBreakdowns: breakdowns,
                    basePhysicalDamage: 0, baseEnergyDamage: 0, baseMentalDamage: 0, baseDodgeRate: 0, baseHitRate: 0,
                    baseExternalDamageReduction: 0, baseInternalDamageReduction: 0, baseExternalHealth: 0, baseInternalHealth: 0,
                    totalPhysicalDamage: 0, totalEnergyDamage: 0, totalMentalDamage: 0, totalDodgeRate: 0, totalHitRate: 0,
                    totalExternalDamageReduction: 0, totalInternalDamageReduction: 0, totalExternalHealth: 0, totalInternalHealth: 0,
                };

                // 5. **组装最终角色数据**:
                const defaultAssets: PlayerAssets = { currency: 0, realEstate: [], businesses: [], stocks: [], vehicles: [], specialVehicles: [], ownedFactions: [], knowledgeReserve: [] };
                const defaultLocation: Location = { countryName: '未知国度', cityName: '初始之地' };
                const rawAssets = { ...defaultAssets, ...((merged.assets || {}) as Partial<PlayerAssets>) };
                const sanitizeAssetList = (values: unknown, label: string): any[] => Array.isArray(values) ? values.flatMap(value => {
                    if (!value || typeof value !== 'object') return [];
                    try { return [{ ...value, name: assertWorldTextAllowed(String((value as any).name || ''), `${label}名称`), description: assertWorldTextAllowed(String((value as any).description || ''), `${label}说明`) }]; }
                    catch { return []; }
                }) : [];
                const safeAssets: PlayerAssets = {
                    ...rawAssets,
                    currency: Number.isFinite(rawAssets.currency) ? Math.max(0, rawAssets.currency) : 0,
                    realEstate: sanitizeAssetList(rawAssets.realEstate, '房产'), businesses: sanitizeAssetList(rawAssets.businesses, '企业资产'),
                    vehicles: sanitizeAssetList(rawAssets.vehicles, '交通工具'), specialVehicles: sanitizeAssetList(rawAssets.specialVehicles, '特殊交通工具'),
                    knowledgeReserve: sanitizeAssetList(rawAssets.knowledgeReserve, '学识储备'),
                    stocks: Array.isArray(rawAssets.stocks) ? rawAssets.stocks.flatMap(stock => {
                        if (!stock || typeof stock !== 'object') return [];
                        try { return [{ ...stock, name: assertWorldTextAllowed(String(stock.name || ''), '股票名称'), companyInfo: assertWorldTextAllowed(String(stock.companyInfo || ''), '股票公司简介') }]; }
                        catch { return []; }
                    }) : [],
                    ownedFactions: Array.isArray(rawAssets.ownedFactions) ? rawAssets.ownedFactions.flatMap(faction => {
                        if (!faction || typeof faction !== 'object') return [];
                        try { return [{ ...faction, name: assertWorldTextAllowed(String(faction.name || ''), '持有组织名称'), description: assertWorldTextAllowed(String(faction.description || ''), '持有组织简介'), leader: assertWorldTextAllowed(String(faction.leader || ''), '组织负责人'), members: (Array.isArray(faction.members) ? faction.members : []).map(name => assertWorldTextAllowed(String(name), '组织成员姓名')) }]; }
                        catch { return []; }
                    }) : [],
                    ...((rawAssets as any).ledger !== undefined ? { ledger: sanitizeEconomyLedger((rawAssets as any).ledger) } : {}),
                };
                const safeSkills = normalizeAbilityList(Array.isArray(merged.skills) ? merged.skills as unknown[] : [], useGameStore.getState().gameTimeInHours);
                const safeProfessions = Array.isArray(merged.professions) ? merged.professions.flatMap(profession => {
                    if (!profession || typeof profession !== 'object' || typeof profession.id !== 'string' || !profession.id.trim()
                        || !Number.isFinite(profession.annualSalary) || profession.annualSalary < 0
                        || !Number.isInteger(profession.tier) || profession.tier < 1 || profession.tier > 12) return [];
                    if (profession.salaryLastSettledAtHours !== undefined
                        && (!Number.isFinite(profession.salaryLastSettledAtHours) || profession.salaryLastSettledAtHours < 0)) return [];
                    if (profession.salaryFractionalRemainder !== undefined
                        && (!Number.isFinite(profession.salaryFractionalRemainder) || profession.salaryFractionalRemainder < 0 || profession.salaryFractionalRemainder >= 1)) return [];
                    if (profession.employerFactionId !== undefined
                        && (typeof profession.employerFactionId !== 'string' || !profession.employerFactionId.trim())) return [];
                    if (profession.contractStatus !== undefined && !['active', 'terminated'].includes(profession.contractStatus)) return [];
                    try {
                        const schedule = profession.schedule && typeof profession.schedule === 'object' ? { ...profession.schedule,
                            blocks: Array.isArray(profession.schedule.blocks) ? profession.schedule.blocks.slice(0, 64).map((block: NpcScheduleBlock) => ({ ...block,
                                activity: assertWorldTextAllowed(String(block.activity || ''), '职业日程'),
                                location: block.location ? { countryName: assertWorldTextAllowed(String(block.location.countryName || ''), '日程国家/区域'), cityName: assertWorldTextAllowed(String(block.location.cityName || ''), '日程城市') } : undefined,
                            })) : [] } : profession.schedule;
                        return [{ ...profession, name: assertWorldTextAllowed(String(profession.name || ''), '职业名称'), description: assertWorldTextAllowed(String(profession.description || ''), '职业说明'), employerName: assertWorldTextAllowed(String(profession.employerName || ''), '雇主名称'), schedule }];
                    } catch { return []; }
                }) : [];
                const safeProfessionQualifications = Array.isArray(merged.professionQualifications)
                    ? merged.professionQualifications.flatMap((qualification: any) => {
                        if (!qualification || typeof qualification !== 'object'
                            || typeof qualification.id !== 'string' || !qualification.id.trim()
                            || typeof qualification.annualSalary !== 'number' || !Number.isFinite(qualification.annualSalary)
                            || qualification.annualSalary < 0
                            || !Number.isInteger(qualification.tier) || qualification.tier < 1 || qualification.tier > 12
                            || !Object.values(SkillType).includes(qualification.type)) return [];
                        try {
                            return [{
                                ...qualification,
                                name: assertWorldTextAllowed(String(qualification.name || ''), '职业资格名称'),
                                description: assertWorldTextAllowed(String(qualification.description || ''), '职业资格说明'),
                                employerName: assertWorldTextAllowed(String(qualification.employerName || ''), '职业资格来源组织'),
                            }];
                        } catch { return []; }
                    })
                    : [];
                const rawCredentialLedger = (merged as any).professionQualificationCredentials;
                let safeProfessionQualificationCredentials: Character['professionQualificationCredentials'];
                if (rawCredentialLedger !== undefined) {
                    const credentialValidation = validateCharacterProfessionCredentialLedgerV1({
                        characterId: ensureCharacterId(merged.characterId, merged.name || 'legacy', merged.name || '未知'),
                        credentials: rawCredentialLedger,
                        nowWorldHours: useGameStore.getState().gameTimeInHours,
                    });
                    if (credentialValidation.ok) safeProfessionQualificationCredentials = credentialValidation.credentials;
                    else console.warn('[profession-qualification] rejected Character credential ledger:', credentialValidation.errors);
                }
                const rawCourseCompletionLedger = (merged as any).professionCourseCompletionReceipts;
                let safeProfessionCourseCompletionReceipts: Character['professionCourseCompletionReceipts'];
                if (rawCourseCompletionLedger !== undefined) {
                    const courseReceiptValidation = validateCharacterProfessionCourseCompletionLedgerV1({
                        characterId: ensureCharacterId(merged.characterId, merged.name || 'legacy', merged.name || '未知'),
                        receipts: rawCourseCompletionLedger,
                        nowWorldHours: useGameStore.getState().gameTimeInHours,
                    });
                    if (courseReceiptValidation.ok) safeProfessionCourseCompletionReceipts = courseReceiptValidation.receipts;
                    else console.warn('[profession-course] rejected Character course-completion ledger:', courseReceiptValidation.errors);
                }
                const rawCareerProgressions = (merged as any).professionCareerProgressions;
                let safeProfessionCareerProgressions: Character['professionCareerProgressions'];
                if (rawCareerProgressions !== undefined) {
                    const careerProgressionValidation = validateCharacterProfessionCareerProgressionLedgerV1({
                        characterId: ensureCharacterId(merged.characterId, merged.name || 'legacy', merged.name || '未知'),
                        progressions: rawCareerProgressions,
                        nowWorldHours: useGameStore.getState().gameTimeInHours,
                    });
                    if (careerProgressionValidation.ok) safeProfessionCareerProgressions = careerProgressionValidation.progressions;
                    else console.warn('[profession-career] rejected Character career progression ledger:', careerProgressionValidation.errors);
                }
                const rawServiceHistory = Array.isArray((merged as any).serviceHistory) ? (merged as any).serviceHistory.slice(-500) : [];
                const seenReceiptIds = new Set<string>();
                const safeServiceHistory = rawServiceHistory.flatMap((receipt: any) => {
                    if (!receipt || typeof receipt.id !== 'string' || !receipt.id.trim() || seenReceiptIds.has(receipt.id)
                        || typeof receipt.providerCharacterId !== 'string' || typeof receipt.clientCharacterId !== 'string'
                        || receipt.providerCharacterId === receipt.clientCharacterId || typeof receipt.skillId !== 'string'
                        || !Number.isSafeInteger(receipt.fee) || receipt.fee < 0
                        || !Number.isFinite(receipt.deliveredAtHours) || receipt.deliveredAtHours < 0 || receipt.status !== 'delivered') return [];
                    try {
                        seenReceiptIds.add(receipt.id);
                        return [{ ...receipt, title: assertWorldTextAllowed(String(receipt.title || ''), '服务标题'), description: assertWorldTextAllowed(String(receipt.description || ''), '服务说明') }];
                    } catch { return []; }
                });
                const rawAgent = (merged as any).npcAgent;
                let safeNpcAgent: any = undefined;
                if (rawAgent && rawAgent.schemaVersion === 1 && Array.isArray(rawAgent.goals) && Array.isArray(rawAgent.memories)) {
                    try {
                        safeNpcAgent = ensureNpcAgentProfile({ ...merged, characterId: ensureCharacterId(merged.characterId, merged.name || 'legacy', merged.name || '未知'), npcAgent: rawAgent } as Character,
                            Number.isFinite(rawAgent.lastDecisionAtHours) ? Math.max(0, rawAgent.lastDecisionAtHours) : 0);
                    } catch { safeNpcAgent = undefined; }
                }
                const rawCombatEffects = Array.isArray((merged as any).combatEffects) ? (merged as any).combatEffects.slice(0, 32) : [];
                const seenEffectIds = new Set<string>();
                const safeCombatEffects = rawCombatEffects.filter((effect: any) => {
                    if (!effect || typeof effect.id !== 'string' || !effect.id.trim() || seenEffectIds.has(effect.id)
                        || !['bleeding', 'stunned', 'guarded', 'exposed'].includes(effect.type)
                        || !Number.isInteger(effect.remainingTurns) || effect.remainingTurns < 1 || effect.remainingTurns > 99
                        || !Number.isFinite(effect.magnitude) || effect.magnitude < 0 || effect.magnitude > 1000000) return false;
                    seenEffectIds.add(effect.id); return true;
                });
                const rawEstate = (merged as any).inheritanceEstate;
                const validIdList = (rows: unknown, max: number) => Array.isArray(rows) && rows.length <= max
                    && rows.every((id: unknown) => typeof id === 'string' && id.trim().length > 0)
                    && new Set(rows).size === rows.length;
                const safeEstate = rawEstate && typeof rawEstate.eventId === 'string' && rawEstate.eventId.trim()
                    && typeof rawEstate.ownerCharacterId === 'string' && rawEstate.ownerCharacterId.trim()
                    && (rawEstate.beneficiaryCharacterId === null || (typeof rawEstate.beneficiaryCharacterId === 'string' && rawEstate.beneficiaryCharacterId.trim()))
                    && rawEstate.ownerCharacterId === merged.characterId
                    && rawEstate.beneficiaryCharacterId !== rawEstate.ownerCharacterId
                    && Number.isFinite(rawEstate.createdAtHours) && rawEstate.createdAtHours >= 0
                    && Number.isFinite(rawEstate.currencyAtDeath) && rawEstate.currencyAtDeath >= 0 && rawEstate.currencyAtDeath <= Number.MAX_SAFE_INTEGER
                    && validIdList(rawEstate.assetIds, 20000) && validIdList(rawEstate.itemIds, 20000)
                    && ['pending', 'distributed'].includes(rawEstate.status) ? rawEstate : undefined;
                const rawCombatSession = (merged as any).combatSession;
                const safeCombatSession = rawCombatSession && typeof rawCombatSession.id === 'string' && rawCombatSession.id.trim()
                    && typeof rawCombatSession.opponentCharacterId === 'string' && rawCombatSession.opponentCharacterId.trim()
                    && Number.isInteger(rawCombatSession.turn) && rawCombatSession.turn >= 1
                    && Number.isFinite(rawCombatSession.startedAtHours) && rawCombatSession.startedAtHours >= 0
                    && ['active', 'won', 'lost', 'draw', 'escaped'].includes(rawCombatSession.status)
                    && (rawCombatSession.lastCommandId === undefined || (typeof rawCombatSession.lastCommandId === 'string' && rawCombatSession.lastCommandId.trim()))
                    && (rawCombatSession.lastRoundResult === undefined || (rawCombatSession.lastRoundResult && typeof rawCombatSession.lastRoundResult === 'object' && !Array.isArray(rawCombatSession.lastRoundResult)))
                    ? rawCombatSession : undefined;
                // A previously deceased character remains deceased forever. A living protected
                // character stays alive even if an untrusted update attempts to set lifeStatus.
                const wasAlreadyDeceased = baseChar.lifeStatus === 'deceased'
                    || (!baseChar.characterId && merged.lifeStatus === 'deceased');
                const protectedFromDeath = merged.preventDeath === true && !wasAlreadyDeceased;
                let finalCharacter: Character = {
                    characterId: ensureCharacterId(merged.characterId, merged.name || 'legacy', merged.name || '未知'),
                    spiritProgressionRuleVersion: 4,
                    entityVersion: Number.isInteger(merged.entityVersion) && (merged.entityVersion as number) >= 0 ? merged.entityVersion as number : 0,
                    name: assertWorldTextAllowed(String(merged.name || '未知'), '角色姓名'), gender: genderCanon, age: finalAge, ageInDays: finalAgeInDays, lifespanDays: merged.lifespanDays || 36500,
                    lifeStatus: wasAlreadyDeceased ? 'deceased' : (protectedFromDeath ? 'alive' : (merged.lifeStatus === 'deceased' ? 'deceased' : 'alive')),
                    deceasedAtHours: wasAlreadyDeceased || (!protectedFromDeath && merged.lifeStatus === 'deceased')
                        ? (Number.isFinite(merged.deceasedAtHours) ? merged.deceasedAtHours : undefined) : undefined,
                    lifespanBonusDays: Number.isFinite(merged.lifespanBonusDays) ? Math.max(0, Math.min(365_000, Number(merged.lifespanBonusDays))) : 0,
                    preventDeath: protectedFromDeath,
                    protagonistExclusive: !isMale && merged.protagonistExclusive === true,
                    lifeSupportHistory: Array.isArray(merged.lifeSupportHistory) ? merged.lifeSupportHistory.filter((row: any) => row && typeof row.id === 'string' && Number.isFinite(row.occurredAtHours) && ['cultivation', 'longevity_search'].includes(row.action) && typeof row.description === 'string').slice(-50) : [],
                    description: assertWorldTextAllowed(String(merged.description || ''), '角色简介'), descriptionAddOnly: merged.descriptionAddOnly || false,
                    height: merged.height || '180cm', bodyType: sanitizedBodyType, location: { countryName: assertWorldTextAllowed(String(merged.location?.countryName || defaultLocation.countryName), '角色国家/区域'), cityName: assertWorldTextAllowed(String(merged.location?.cityName || defaultLocation.cityName), '角色城市') }, 
                    personalityTraitsText: assertWorldTextAllowed(String(merged.personalityTraitsText || ''), '人物性格'), personalityTraitsAddOnly: merged.personalityTraitsAddOnly || false,
                    motivation: assertWorldTextAllowed(String(merged.motivation || ''), '人物动机'), charm: merged.charm || 0,
                    portraitUrl: merged.portraitUrl, fullBodyPortraitUrl: merged.fullBodyPortraitUrl,
                    portraitAssetId: Number.isSafeInteger((merged as any).portraitAssetId) && (merged as any).portraitAssetId > 0
                        ? (merged as any).portraitAssetId : undefined,
                    stats: [], attributes: [], assets: safeAssets, skills: safeSkills, professions: safeProfessions,
                    professionQualifications: safeProfessionQualifications,
                    ...(rawCredentialLedger !== undefined && safeProfessionQualificationCredentials
                        ? { professionQualificationCredentials: safeProfessionQualificationCredentials } : {}),
                    ...(rawCourseCompletionLedger !== undefined && safeProfessionCourseCompletionReceipts
                        ? { professionCourseCompletionReceipts: safeProfessionCourseCompletionReceipts } : {}),
                    ...(rawCareerProgressions !== undefined && safeProfessionCareerProgressions
                        ? { professionCareerProgressions: safeProfessionCareerProgressions } : {}),
                    affinities: merged.affinities || [],
                    preferences: { ...(merged.preferences || { text: '', isLocked: false }), text: assertWorldTextAllowed(String(merged.preferences?.text || ''), '人物喜好') },
                    relationships: merged.relationships || [],
                    equipment: safeEquipment, 
                    isFollowed: merged.isFollowed ?? false, // 法则归正: 确保isFollowed状态被正确处理
                    combatStats: sanitizedBaseStats,
                    combatResources: merged.combatResources,
                    combatStatus: merged.combatStatus,
                    currentActivity: merged.currentActivity ? assertWorldTextAllowed(String(merged.currentActivity), '人物当前活动') : undefined,
                    lastWorldSimulationAt: Number.isFinite(merged.lastWorldSimulationAt) ? merged.lastWorldSimulationAt : 0,
                    npcAgent: safeNpcAgent,
                    combatEffects: safeCombatEffects,
                    combatSession: safeCombatSession,
                    designatedHeirCharacterId: typeof (merged as any).designatedHeirCharacterId === 'string' ? (merged as any).designatedHeirCharacterId : null,
                    inheritanceEstate: safeEstate,
                    serviceHistory: safeServiceHistory,
                };
                // Preserve validated runtime extensions before derived calculations:
                // selected defense/movement techniques are inputs to combat-stat projection.
                Object.assign(finalCharacter, projectCharacterRuntimeExtensions(
                    merged as Character, finalCharacter, useGameStore.getState().gameTimeInHours,
                ));

                // 6. **最终计算**: 调用其他计算器，得出最终的战斗参数、魅力值和寿命。
                finalCharacter.combatStats = calculateCombatStats(finalCharacter);
                const maxExternal = Math.max(1, finalCharacter.combatStats.totalExternalHealth);
                const maxInternal = Math.max(1, finalCharacter.combatStats.totalInternalHealth);
                const previousCombatResources = merged.combatResources;
                const skillEnergyMax = Math.max(10, Math.min(1_000_000, Math.round(Math.sqrt(Math.max(0, finalSpiritEPLinked)) * 10)));
                const previousSkillResources = (previousCombatResources || {}) as NonNullable<Character['combatResources']> & { currentSkillEnergy?: number; skillEnergyMax?: number };
                const currentSkillEnergy = Number.isFinite(previousSkillResources.currentSkillEnergy)
                    ? Math.max(0, Math.min(skillEnergyMax, previousSkillResources.currentSkillEnergy!)) : skillEnergyMax;
                type CharacterCombatResourcesWithSkill = NonNullable<Character['combatResources']> & {
                    currentSkillEnergy: number;
                    skillEnergyMax: number;
                };
                const combatResources: CharacterCombatResourcesWithSkill = {
                    currentExternalHealth: Number.isFinite(previousCombatResources?.currentExternalHealth)
                        ? Math.max(0, Math.min(maxExternal, previousCombatResources!.currentExternalHealth)) : maxExternal,
                    currentInternalHealth: Number.isFinite(previousCombatResources?.currentInternalHealth)
                        ? Math.max(0, Math.min(maxInternal, previousCombatResources!.currentInternalHealth)) : maxInternal,
                    currentSkillEnergy, skillEnergyMax,
                };
                finalCharacter.combatResources = combatResources;
                finalCharacter.combatStatus = (combatResources.currentExternalHealth <= 0 || combatResources.currentInternalHealth <= 0)
                    ? 'defeated' : (merged.combatStatus === 'defeated' ? 'defeated' : 'active');
                finalCharacter.lifespanDays = calculateLifespan(finalCharacter);
                finalCharacter.charm = calculateCharm(finalCharacter);
                const spatial = (merged as any).spatialBinding;
                const safeSpatial = spatial && spatial.schemaVersion === 1
                    && ['administrative-only', 'node-bound', 'in-transit'].includes(spatial.bindingStatus)
                    && (spatial.mapNodeId === undefined || (typeof spatial.mapNodeId === 'string' && spatial.mapNodeId.trim()))
                    && (spatial.activeRouteId === undefined || (typeof spatial.activeRouteId === 'string' && spatial.activeRouteId.trim()))
                    && (spatial.mapNode === undefined || (spatial.mapNode && typeof spatial.mapNode.mapId === 'string' && spatial.mapNode.mapId.trim() && typeof spatial.mapNode.nodeId === 'string' && spatial.mapNode.nodeId.trim() && typeof spatial.mapNode.graphVersion === 'string' && spatial.mapNode.graphVersion.trim()))
                    && (spatial.activeRoute === undefined || (spatial.activeRoute && typeof spatial.activeRoute.routeId === 'string' && spatial.activeRoute.routeId.trim() && typeof spatial.activeRoute.graphVersion === 'string' && spatial.activeRoute.graphVersion.trim() && typeof spatial.activeRoute.fromNodeId === 'string' && spatial.activeRoute.fromNodeId.trim() && typeof spatial.activeRoute.toNodeId === 'string' && spatial.activeRoute.toNodeId.trim() && (spatial.activeRoute.estimatedTravelHours === undefined || (Number.isFinite(spatial.activeRoute.estimatedTravelHours) && spatial.activeRoute.estimatedTravelHours >= 0))))
                    && (spatial.administrativeLocation === undefined || (spatial.administrativeLocation && typeof spatial.administrativeLocation.countryId === 'string' && spatial.administrativeLocation.countryId.trim() && typeof spatial.administrativeLocation.cityId === 'string' && spatial.administrativeLocation.cityId.trim()))
                    ? spatial : undefined;
                finalCharacter.spatialBinding = makeAdministrativeSpatialBinding(
                    resolveAdministrativeLocationRef(finalCharacter.location, useWorldStore.getState().countries), safeSpatial,
                );

                return finalCharacter;
            },
            
            _internal_setProtagonist: (char) => {
                assertAuthoritativeWriteContext('设置主角');
                const uniqueName = assertUniqueCharacterDisplayName(get().getAllCharacters(), char.name);
                if ((char as any).professionQualificationCredentials !== undefined) {
                    throw new Error('角色职业资格凭证不能通过主角初始化注入。');
                }
                if ((char as any).professionCourseCompletionReceipts !== undefined) {
                    throw new Error('职业课程完成收据不能通过主角初始化注入。');
                }
                if ((char as any).professionCareerProgressions !== undefined) {
                    throw new Error('职业生涯等级记录不能通过主角初始化注入。');
                }
                const finalChar = get().sanitizeAndCalculateStats({ ...char, name: uniqueName, characterId: createCharacterId(), isFollowed: true, preventDeath: false, protagonistExclusive: false }, {});
                const command = createGameCommand({
                    commandType: 'character.create', targetId: finalChar.characterId || null,
                    expectedWorldVersion: useGameStore.getState().worldVersion || 0,
                    expectedEntityVersion: null, origin: 'character-store:set-protagonist',
                    parameters: { displayName: finalChar.name },
                });
                gameCommandExecutor.execute(command, {
                    getWorldVersion: () => useGameStore.getState().worldVersion || 0,
                    getEntityVersion: id => ecsManager.getComponent<Character>(id, 'character')?.entityVersion,
                    incrementWorldVersion: () => useGameStore.getState()._incrementWorldVersion(),
                }, () => {
                    ecsManager.addEntity({ id: finalChar.characterId!, components: { character: { ...finalChar, entityVersion: 1 } } });
                    set(state => ({ protagonistId: finalChar.characterId || null, version: state.version + 1 }));
                });
            },

            _internal_addOrUpdateCharacter: (char) => {
                assertAuthoritativeWriteContext('创建或更新角色');
                // Existing identities must be addressed by CharacterId. Keep the
                // absence of an entity distinct from an existing-but-partial legacy row.
                const existingCharacter = char.characterId
                    ? ecsManager.getComponent<Character>(char.characterId, 'character')
                    : undefined;
                if (existingCharacter) {
                    assertCharacterDeathTransitionAllowed(existingCharacter, { lifeStatus: char.lifeStatus, preventDeath: char.preventDeath });
                    assertCharacterPolicyMutationAllowed(existingCharacter, { preventDeath: char.preventDeath, protagonistExclusive: char.protagonistExclusive });
                    assertExclusivePolicyTargetAllowed(existingCharacter, get().protagonistId, { protagonistExclusive: char.protagonistExclusive });
                }
                if (char.relationships !== undefined || char.affinities !== undefined) {
                    const candidate = { ...(existingCharacter || {}), ...char } as Character;
                    assertCharacterRelationshipProjectionAllowed(candidate,
                        get().getAllCharacters().filter(row => row.characterId !== existingCharacter?.characterId),
                        get().protagonistId,
                        { relationships: char.relationships ?? candidate.relationships, affinities: char.affinities ?? candidate.affinities });
                }
                if (existingCharacter) {
                    const previousById = new Map((existingCharacter.professions || []).map(row => [row.id, row]));
                    const nextById = new Map((char.professions || []).map(row => [row.id, row]));
                    const immutableFields = ['professionJobProfileId','professionJobProfileVersion',
                        'professionDefinitionId','professionDefinitionVersion','privateServiceTargetCharacterId'] as const;
                    for (const previous of existingCharacter.professions || []) {
                        if (!immutableFields.some(field => (previous as any)[field] !== undefined)) continue;
                        if (!nextById.has(previous.id)) throw new Error('导入更新不能删除已固定职业合同。');
                        const next = nextById.get(previous.id) as any;
                        for (const field of immutableFields) {
                            if ((previous as any)[field] !== next[field]) {
                                throw new Error('导入更新不能更改已固定职业合同字段：' + field);
                            }
                        }
                    }
                    void previousById;
                }
                const incomingCredentialLedger = (char as any).professionQualificationCredentials;
                const existingCredentialLedger = (existingCharacter as any)?.professionQualificationCredentials;
                if (incomingCredentialLedger !== undefined
                    && JSON.stringify(incomingCredentialLedger) !== JSON.stringify(existingCredentialLedger || [])) {
                    throw new Error('角色职业资格凭证不能通过通用 upsert 导入或覆盖。');
                }
                const incomingCourseCompletionLedger = (char as any).professionCourseCompletionReceipts;
                const existingCourseCompletionLedger = (existingCharacter as any)?.professionCourseCompletionReceipts;
                if (incomingCourseCompletionLedger !== undefined
                    && JSON.stringify(incomingCourseCompletionLedger) !== JSON.stringify(existingCourseCompletionLedger || [])) {
                    throw new Error('职业课程完成收据不能通过通用 upsert 导入或覆盖。');
                }
                const incomingCareerProgressions = (char as any).professionCareerProgressions;
                const existingCareerProgressions = (existingCharacter as any)?.professionCareerProgressions;
                if (incomingCareerProgressions !== undefined
                    && JSON.stringify(incomingCareerProgressions) !== JSON.stringify(existingCareerProgressions || [])) {
                    throw new Error('职业生涯等级记录不能通过通用 upsert 导入或覆盖。');
                }
                if (existingCharacter && char.name !== existingCharacter.name) {
                    throw new Error('角色显示姓名不能通过 upsert 修改；请使用按 CharacterId 的正式重命名命令');
                }
                const uniqueName = existingCharacter
                    ? existingCharacter.name
                    : assertUniqueCharacterDisplayName(get().getAllCharacters(), char.name);
                const inputWithStableId = {
                    ...char,
                    name: uniqueName,
                    characterId: existingCharacter?.characterId || createCharacterId(),
                    preventDeath: existingCharacter ? existingCharacter.preventDeath === true : false,
                    protagonistExclusive: existingCharacter ? existingCharacter.protagonistExclusive === true : false,
                };
                const finalChar = get().sanitizeAndCalculateStats(inputWithStableId, existingCharacter || {});
                const isExisting = !!existingCharacter;
                const targetId = finalChar.characterId!;
                const command = createGameCommand({
                    commandType: isExisting ? 'character.update' : 'character.create', targetId,
                    expectedWorldVersion: useGameStore.getState().worldVersion || 0,
                    expectedEntityVersion: isExisting ? (existingCharacter.entityVersion || 0) : null,
                    origin: 'character-store:upsert', parameters: { displayName: finalChar.name },
                });
                gameCommandExecutor.execute(command, {
                    getWorldVersion: () => useGameStore.getState().worldVersion || 0,
                    getEntityVersion: id => ecsManager.getComponent<Character>(id, 'character')?.entityVersion,
                    incrementWorldVersion: () => useGameStore.getState()._incrementWorldVersion(),
                }, () => {
                    const committed = { ...finalChar, entityVersion: isExisting ? (existingCharacter.entityVersion || 0) + 1 : 1 };
                    ecsManager.addEntity({ id: targetId, components: { character: committed } });
                    set(state => ({ version: state.version + 1 }));
                });
                // Auto-assignment is opt-in and runs only on a genuine new NPC identity.
                if (!isExisting) {
                    const createdIdentity = finalChar.characterId!;
                    queueMicrotask(() => {
                        void import('../services/portraitAutoAssignment').then(({ autoAssignPortraitForNewNpc }) =>
                            autoAssignPortraitForNewNpc(createdIdentity)
                        ).catch(error => console.warn('[portrait-library] optional auto-assignment skipped', error));
                    });
                }
            },

            _internal_removeCharacter: (name: string, forcePurge = false) => {
                assertAuthoritativeWriteContext('删除角色');
                const { useInteractionStore } = (window as any).stores;
                const char = ecsManager.getComponent<Character>(name, 'character');
                if (!char) return;
                if (char.characterId) {
                    const equityBlockers = findCharacterOrganizationReferenceBlockers(
                        useWorldStore.getState().countries || [],
                        char.characterId,
                    );
                    if (equityBlockers.length > 0) {
                        throw new Error(`角色“${char.name}”仍被 ${equityBlockers.map(row => row.sourceFactionName).join('、')} 持有股权引用，请先转让或清除股权后再删除角色。`);
                    }
                    const assessmentBlockers = findCharacterProfessionQualificationAssessmentReferenceBlockersV1(
                        useWorldStore.getState().professionQualificationAssessmentLedger
                            || { schemaVersion: 1, revision: 0, records: [] },
                        char.characterId,
                    );
                    if (assessmentBlockers.length > 0) {
                        throw new Error(`角色“${char.name}”仍被职业资格考核历史引用（考核/候选人/评审人），请先按历史档案保留规则处理，不能直接删除。`);
                    }
                }
                const personalInventoryStore = (window as any).stores?.useCharacterInventoryStore;
                const personalInventories = personalInventoryStore?.getState?.()?.inventories as Record<string, Item[]> | undefined;
                const personalBag = personalInventories?.[char.characterId || ''] || [];
                const equippedItems = Object.values(char.equipment || {}).filter(Boolean);
                if (!forcePurge && (personalBag.length > 0 || equippedItems.length > 0)) {
                    throw new Error(`角色“${char.name}”仍持有 ${personalBag.length} 件个人背包物品、${equippedItems.length} 件装备，请先转交或卸下后再删除角色。`);
                }
                const command = createGameCommand({
                    commandType: 'character.remove', targetId: char.characterId || name,
                    expectedWorldVersion: useGameStore.getState().worldVersion || 0,
                    expectedEntityVersion: char.entityVersion || 0, origin: 'character-store:remove',
                });
                gameCommandExecutor.execute(command, {
                    getWorldVersion: () => useGameStore.getState().worldVersion || 0,
                    getEntityVersion: id => ecsManager.getComponent<Character>(id, 'character')?.entityVersion,
                    incrementWorldVersion: () => useGameStore.getState()._incrementWorldVersion(),
                }, () => {
                    ecsManager.removeEntity(char.characterId || name);
                    if (personalInventories && personalInventories[char.characterId || '']) {
                        const nextInventories = { ...personalInventories };
                        delete nextInventories[char.characterId || ''];
                        personalInventoryStore.setState({ inventories: nextInventories });
                    }
                    useInteractionStore.getState().removeInteractionTarget(name);
                    useInteractionStore.getState().removeStoryInteractionTarget(name);
                    set(state => ({ version: state.version + 1 }));
                });
                // Release transient media only after the command executor confirms success.
                revokeManagedObjectURL(char.portraitUrl);
                revokeManagedObjectURL(char.fullBodyPortraitUrl);
            },

            _internal_updateCharacter: (name, updates, commandMeta) => {
                assertAuthoritativeWriteContext('修改角色');
                const char = ecsManager.getComponent<Character>(name, 'character');
                if (!char) return;
                assertCharacterDeathTransitionAllowed(char, updates);
                assertCharacterPolicyMutationAllowed(char, updates, commandMeta?.origin);
                assertExclusivePolicyTargetAllowed(char, get().protagonistId, updates);
                if (updates.professions !== undefined) {
                    const existingProfessions = Array.isArray(char.professions) ? char.professions : [];
                    const incomingProfessions = Array.isArray(updates.professions) ? updates.professions : [];
                    const incomingById = new Map(incomingProfessions.map(row => [row.id, row]));
                    const existingById = new Map(existingProfessions.map(row => [row.id, row]));
                    const pinnedFields = ['professionJobProfileId','professionJobProfileVersion',
                        'professionDefinitionId','professionDefinitionVersion'] as const;
                    const commandType = commandMeta?.commandType || '';
                    const origin = commandMeta?.origin || '';
                    for (const previous of existingProfessions) {
                        const isPinned = pinnedFields.some(field => (previous as any)[field] !== undefined);
                        if (isPinned && !incomingById.has(previous.id)) {
                            throw new Error('已绑定职业标准版本的雇佣合同不能通过通用职业列表更新删除。');
                        }
                        const next = incomingById.get(previous.id) as any;
                        if (!next) continue;
                        for (const field of pinnedFields) {
                            if ((previous as any)[field] !== next[field]) {
                                throw new Error('雇佣合同已固定的职业标准和定义版本不可更改：' + field);
                            }
                        }
                        const priorTarget = (previous as any).privateServiceTargetCharacterId;
                        const nextTarget = next.privateServiceTargetCharacterId;
                        if (priorTarget !== nextTarget) {
                            const allowed = priorTarget === undefined && typeof nextTarget === 'string' && !!nextTarget.trim()
                                && origin === 'profession:private-service-target:bind'
                                && commandType === 'economy.service.deliver';
                            if (!allowed) throw new Error('专属私人服务客户绑定只能在首笔已交付服务的权威交易中设置一次。');
                        }
                    }
                    for (const next of incomingProfessions as any[]) {
                        if (existingById.has(next.id)) continue;
                        if (next.privateServiceTargetCharacterId !== undefined) {
                            throw new Error('私人服务客户不能在雇佣创建时预设，必须由首笔实际交付交易绑定。');
                        }
                        const carriesBinding = pinnedFields.some(field => next[field] !== undefined);
                        if (carriesBinding) {
                            const allowed = origin === 'profession:hire-contract' && commandType === 'profession.hire'
                                && typeof next.professionJobProfileId === 'string' && !!next.professionJobProfileId.trim()
                                && Number.isSafeInteger(next.professionJobProfileVersion) && next.professionJobProfileVersion > 0
                                && typeof next.professionDefinitionId === 'string' && !!next.professionDefinitionId.trim()
                                && Number.isSafeInteger(next.professionDefinitionVersion) && next.professionDefinitionVersion > 0;
                            if (!allowed) throw new Error('固定职业标准只能由正式 C 层雇佣交易写入。');
                        }
                    }
                }
                if (Object.prototype.hasOwnProperty.call(updates, 'professionQualificationCredentials')
                    && !(commandMeta?.origin === 'profession-qualification:credential-ledger:store'
                        && ['character.profession-qualification.credential.issue', 'character.profession-qualification.credential.revoke'].includes(commandMeta.commandType || ''))) {
                    throw new Error('角色职业资格凭证只能通过已验证的资格签发/撤销事务写入。');
                }
                if (Object.prototype.hasOwnProperty.call(updates, 'professionCourseCompletionReceipts')
                    && !(commandMeta?.origin === 'profession-course:completion-ledger:store'
                        && commandMeta.commandType === 'character.profession-course.completion.record')) {
                    throw new Error('职业课程完成收据只能通过已验证的课程完成事务写入。');
                }
                if (Object.prototype.hasOwnProperty.call(updates, 'professionCareerProgressions')) {
                    const currentCareerProgressions = char.professionCareerProgressions || [];
                    const nextCareerProgressions = updates.professionCareerProgressions || [];
                    const isHireInitialization = commandMeta?.origin === 'profession:hire-contract'
                        && commandMeta.commandType === 'profession.hire';
                    const isPromotion = commandMeta?.origin === 'profession-career:progression-ledger:store'
                        && commandMeta.commandType === 'character.profession-career.progress';
                    if (!isHireInitialization && !isPromotion) {
                        throw new Error('职业生涯等级记录只能由正式入职初始化或职业晋升事务写入。');
                    }
                    const validation = validateCharacterProfessionCareerProgressionLedgerV1({
                        characterId: char.characterId || '',
                        progressions: nextCareerProgressions,
                        nowWorldHours: useGameStore.getState().gameTimeInHours,
                    });
                    if (!validation.ok) throw new Error('职业生涯等级记录校验失败：' + validation.errors.join('|'));
                    if (isHireInitialization) {
                        const unchanged = currentCareerProgressions.every((row, index) =>
                            JSON.stringify(row) === JSON.stringify(nextCareerProgressions[index]));
                        const additions = nextCareerProgressions.slice(currentCareerProgressions.length);
                        const professionRows = updates.professions || char.professions || [];
                        const contractId = commandMeta?.parameters?.contractId;
                        const newHireContract = professionRows.find(profession => profession.id === contractId
                            && profession.contractStatus === 'active'
                            && !char.professions.some(existing => existing.id === contractId));
                        if (!unchanged || additions.length !== 1 || additions.some(row => row.initialCareerGrade !== 1
                                || row.currentCareerGrade !== 1 || row.promotionReceipts.length !== 0
                                || row.startedAtWorldHours !== useGameStore.getState().gameTimeInHours
                                || row.updatedAtWorldHours !== useGameStore.getState().gameTimeInHours)
                            || !newHireContract || additions.some(row =>
                                newHireContract.professionDefinitionId !== row.professionDefinitionId
                                || newHireContract.professionDefinitionVersion !== row.professionDefinitionVersion)) {
                            throw new Error('入职只能为本次新增且已固定职业定义的活动合同初始化一次 1 阶职业生涯记录。');
                        }
                    } else {
                        if (nextCareerProgressions.length !== currentCareerProgressions.length) {
                            throw new Error('职业晋升不能创建、删除或迁移职业定义记录。');
                        }
                        const changed = nextCareerProgressions.filter((row, index) =>
                            JSON.stringify(row) !== JSON.stringify(currentCareerProgressions[index]));
                        if (changed.length !== 1) throw new Error('单次职业晋升必须只追加一条生涯等级凭证。');
                        const before = currentCareerProgressions.find(row => row.progressionId === changed[0].progressionId);
                        const after = changed[0];
                        if (!before || after.characterId !== before.characterId
                            || after.professionDefinitionId !== before.professionDefinitionId
                            || after.professionDefinitionVersion !== before.professionDefinitionVersion
                            || after.careerTrack !== before.careerTrack
                            || after.initialCareerGrade !== before.initialCareerGrade
                            || after.startedAtWorldHours !== before.startedAtWorldHours
                            || after.entryEvidenceFingerprint !== before.entryEvidenceFingerprint
                            || after.promotionReceipts.length !== before.promotionReceipts.length + 1
                            || before.promotionReceipts.some((row, index) => JSON.stringify(row) !== JSON.stringify(after.promotionReceipts[index]))
                            || after.currentCareerGrade !== before.currentCareerGrade + 1
                            || after.updatedAtWorldHours !== useGameStore.getState().gameTimeInHours
                            || after.promotionReceipts[after.promotionReceipts.length - 1]?.promotedAtWorldHours
                                !== useGameStore.getState().gameTimeInHours) {
                            throw new Error('职业晋升必须保持定义固定并仅追加一条连续等级凭证。');
                        }
                    }
                }
                if (updates.relationships !== undefined || updates.affinities !== undefined) {
                    const candidate = { ...char, ...updates } as Character;
                    assertCharacterRelationshipProjectionAllowed(candidate, get().getAllCharacters().filter(row => row.characterId !== char.characterId), get().protagonistId,
                        { relationships: updates.relationships ?? candidate.relationships, affinities: updates.affinities ?? candidate.affinities });
                }
                const targetId = char.characterId || name;
                const command = createGameCommand({
                    commandType: commandMeta?.commandType || 'character.update', targetId,
                    expectedWorldVersion: useGameStore.getState().worldVersion || 0,
                    expectedEntityVersion: char.entityVersion || 0, origin: commandMeta?.origin || 'character-store:update',
                    parameters: { fields: Object.keys(updates), ...(commandMeta?.parameters || {}) },
                });
                gameCommandExecutor.execute(command, {
                    getWorldVersion: () => useGameStore.getState().worldVersion || 0,
                    getEntityVersion: id => ecsManager.getComponent<Character>(id, 'character')?.entityVersion,
                    incrementWorldVersion: () => useGameStore.getState()._incrementWorldVersion(),
                }, () => {
                    const safeUpdates = { ...updates };
                    delete (safeUpdates as any).characterId;
                    delete (safeUpdates as any).entityVersion;
                    delete (safeUpdates as any).name; // identity/display-name changes must use the rename command
                    const merged = deepMerge(char, safeUpdates);
                    const final = get().sanitizeAndCalculateStats(merged, char);
                    ecsManager.updateComponent(targetId, 'character', { ...final, entityVersion: (char.entityVersion || 0) + 1 });
                    set(state => ({ version: state.version + 1 }));
                });
            },

            _internal_renameCharacter: (oldName, newName) => {
                assertAuthoritativeWriteContext('重命名角色');
                const charData = ecsManager.getComponent<Character>(oldName, 'character');
                if (!charData || !newName.trim() || oldName === newName) return;
                const canonicalNewName = assertUniqueCharacterDisplayName(get().getAllCharacters(), newName, charData.characterId);
                const targetId = charData.characterId || oldName;
                const command = createGameCommand({
                    commandType: 'character.rename', targetId,
                    expectedWorldVersion: useGameStore.getState().worldVersion || 0,
                    expectedEntityVersion: charData.entityVersion || 0, origin: 'character-store:rename',
                    parameters: { oldName, newName: canonicalNewName },
                });
                gameCommandExecutor.execute(command, {
                    getWorldVersion: () => useGameStore.getState().worldVersion || 0,
                    getEntityVersion: id => ecsManager.getComponent<Character>(id, 'character')?.entityVersion,
                    incrementWorldVersion: () => useGameStore.getState()._incrementWorldVersion(),
                }, () => {
                    ecsManager.updateComponent(targetId, 'character', {
                        name: canonicalNewName, entityVersion: (charData.entityVersion || 0) + 1,
                    });
                    // The protagonist pointer is a stable CharacterId; renaming never changes identity.
                    set(state => ({ version: state.version + 1 }));
                });
            },

            _internal_clearAllCharacters: async () => {
                assertAuthoritativeWriteContext('清空角色');
                const characters = get().getAllCharacters();
                const assessmentLedger = useWorldStore.getState().professionQualificationAssessmentLedger
                    || { schemaVersion: 1, revision: 0, records: [] };
                const assessmentBlockers = characters.flatMap(character => character.characterId
                    ? findCharacterProfessionQualificationAssessmentReferenceBlockersV1(
                        assessmentLedger, character.characterId,
                    )
                    : []);
                if (assessmentBlockers.length > 0) {
                    throw new Error('仍有职业资格考核历史引用现存角色，不能仅清空角色而遗失考核主体与评审人身份。');
                }
                const command = createGameCommand({
                    commandType: 'character.clear', expectedWorldVersion: useGameStore.getState().worldVersion || 0,
                    origin: 'character-store:clear-all',
                    parameters: { characterCount: characters.length },
                });
                gameCommandExecutor.execute(command, {
                    getWorldVersion: () => useGameStore.getState().worldVersion || 0,
                    getEntityVersion: id => ecsManager.getComponent<Character>(id, 'character')?.entityVersion,
                    incrementWorldVersion: () => useGameStore.getState()._incrementWorldVersion(),
                }, () => {
                    ecsManager.clear();
                    set({ protagonistId: null, version: 0 });
                });
                // A version conflict or rejected command must not revoke still-live portraits.
                for (const char of characters) {
                    revokeManagedObjectURL(char.portraitUrl);
                    revokeManagedObjectURL(char.fullBodyPortraitUrl);
                }
            },

            _internal_setCharacterImage: (characterName, type, file) => {
                assertAuthoritativeWriteContext('更新角色图片');
                const char = ecsManager.getComponent<Character>(characterName, 'character');
                if (!char) throw new Error(`无法更新立绘：角色 ${characterName} 不存在`);

                const targetId = char.characterId || characterName;
                const updateKey = type === 'portrait' ? 'portraitUrl' : 'fullBodyPortraitUrl';
                const oldUrl = type === 'portrait' ? char.portraitUrl : char.fullBodyPortraitUrl;
                const url = createManagedObjectURL(file);
                try {
                    const command = createGameCommand({
                        commandType: 'character.update', targetId,
                        expectedWorldVersion: useGameStore.getState().worldVersion || 0,
                        expectedEntityVersion: char.entityVersion || 0,
                        origin: 'character-store:set-character-image',
                        parameters: { fields: [updateKey], fileName: file.name, fileSize: file.size, mimeType: file.type },
                    });
                    gameCommandExecutor.execute(command, {
                        getWorldVersion: () => useGameStore.getState().worldVersion || 0,
                        getEntityVersion: id => ecsManager.getComponent<Character>(id, 'character')?.entityVersion,
                        incrementWorldVersion: () => useGameStore.getState()._incrementWorldVersion(),
                    }, () => {
                        ecsManager.updateComponent(targetId, 'character', {
                            [updateKey]: url, entityVersion: (char.entityVersion || 0) + 1,
                        });
                        set(state => ({ version: state.version + 1 }));
                    });
                } catch (error) {
                    revokeManagedObjectURL(url);
                    throw error;
                }
                // Do not invalidate the old URL until the command has committed successfully.
                revokeManagedObjectURL(oldUrl);
            },

            _cleanupUnusedManagedObjectURLs: () => {
                const activeUrls = new Set(get().getAllCharacters().flatMap(character => [
                    character.portraitUrl, character.fullBodyPortraitUrl,
                ].filter((url): url is string => typeof url === 'string' && !!url)));
                for (const url of Array.from(objectUrlCache.keys())) {
                    if (!activeUrls.has(url)) revokeManagedObjectURL(url);
                }
            },

            _loadCharacterPortraits: async () => {
                const characters = get().getAllCharacters();
                let changed = false;
                // Fetch all shared assets once instead of opening one IDB transaction
                // per NPC. The resource library is independent and may be reused widely.
                const referencedAssetIds = new Set<number>(characters
                    .map(character => character.portraitAssetId)
                    .filter((id): id is number => Number.isSafeInteger(id) && (id as number) > 0));
                const portraitAssetsById = new Map<number, { portraitFile: File; fullBodyFile: File }>();
                if (referencedAssetIds.size > 0) {
                    const allAssets = await getAllPortraitAssets();
                    for (const asset of allAssets) {
                        if (referencedAssetIds.has(asset.id)) {
                            portraitAssetsById.set(asset.id, { portraitFile: asset.portraitFile, fullBodyFile: asset.fullBodyFile });
                        }
                    }
                }
                for (const char of characters) {
                    let portraitFile: File | null = null;
                    let fullBodyFile: File | null = null;
                    if (char.portraitAssetId !== undefined) {
                        // A library reference is authoritative. A missing asset must not
                        // silently fall back to the legacy per-character media keys.
                        const asset = portraitAssetsById.get(char.portraitAssetId);
                        if (asset) {
                            portraitFile = asset.portraitFile;
                            fullBodyFile = asset.fullBodyFile;
                        } else {
                            console.warn(`[portrait-library] missing asset ${char.portraitAssetId} referenced by ${char.characterId || char.name}`);
                        }
                    } else {
                        portraitFile = await characterImageService.getCharacterImage(char.name, 'portrait', char.characterId);
                        fullBodyFile = await characterImageService.getCharacterImage(char.name, 'fullBody', char.characterId);
                    }
                    const current = ecsManager.getComponent<Character>(char.characterId || char.name, 'character');
                    if (!current) continue;

                    const nextPortraitUrl = portraitFile ? createManagedObjectURL(portraitFile) : undefined;
                    const nextFullBodyUrl = fullBodyFile ? createManagedObjectURL(fullBodyFile) : undefined;
                    // Repeated startup/undo hydration must not leak old Blob URLs, and a
                    // deleted IndexedDB file must not leave a stale portrait on the entity.
                    if (current.portraitUrl !== nextPortraitUrl) revokeManagedObjectURL(current.portraitUrl);
                    if (current.fullBodyPortraitUrl !== nextFullBodyUrl) revokeManagedObjectURL(current.fullBodyPortraitUrl);
                    if (current.portraitUrl !== nextPortraitUrl || current.fullBodyPortraitUrl !== nextFullBodyUrl) {
                        ecsManager.updateComponent(char.characterId || char.name, 'character', {
                            portraitUrl: nextPortraitUrl,
                            fullBodyPortraitUrl: nextFullBodyUrl,
                        });
                        changed = true;
                    }
                }
                if (changed) set(state => ({ version: state.version + 1 }));
            },
        }
    },
        {
            name: SAVE_GAME_KEY,
            storage: {
                getItem: async (name) => {
                    const str = await idbStorage.getItem(name);
                    if (!str) {
                        // 迁移：尝试 localStorage 旧档
                        let legacy: string | null;
                        try { legacy = localStorage.getItem(name); }
                        catch (error) { throw new Error(`无法读取旧版角色存档，已停止自动初始化以避免覆盖：${error instanceof Error ? error.message : String(error)}`); }
                        if (!legacy) return null;
                        try {
                            const parsed = JSON.parse(legacy);
                            const state = parsed?.state;
                            if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('旧版角色存档缺少有效 state');
                            if (state.ecsState !== undefined) {
                                if (!state.ecsState || typeof state.ecsState !== 'object' || Array.isArray(state.ecsState)) throw new Error('旧版角色存档 ECS 数据损坏');
                                ecsManager.fromJSON(state.ecsState);
                            }
                            const protagonist = state.protagonistId ? ecsManager.getComponent<Character>(state.protagonistId, 'character') : null;
                            if (state.protagonistId && !protagonist) throw new Error('旧版角色存档中的主角实体不存在');
                            return { state: { protagonistId: protagonist?.characterId || null, version: Number.isInteger(state.version) && state.version >= 0 ? state.version : 0 }, version: 0 };
                        } catch (error) {
                            console.error('旧版角色存档迁移失败；保留原始存档并停止自动覆盖', error);
                            throw new Error(`旧版角色存档迁移失败：${error instanceof Error ? error.message : String(error)}`);
                        }
                    }
                    try {
                        const { state } = JSON.parse(str);
                        if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('角色主存档缺少有效 state');
                        if (state.ecsState) ecsManager.fromJSON(state.ecsState);
                        const protagonist = state.protagonistId ? ecsManager.getComponent<Character>(state.protagonistId, 'character') : null;
                        if (state.protagonistId && !protagonist) throw new Error('角色主存档引用的主角身份不存在，拒绝静默清空主角引用');
                        return { state: { protagonistId: protagonist?.characterId || null, version: Number.isSafeInteger(state.version) && state.version >= 0 ? state.version : 0 }, version: 0 };
                    } catch (e) {
                        console.error('角色存档解析失败', e);
                        throw e;
                    }
                },
                setItem: async (name, value) => {
                    try {
                        const stateToPersist = { protagonistId: value.state.protagonistId, version: value.state.version, ecsState: ecsManager.toJSON() };
                        // Propagate persistence errors so a multi-store command cannot commit partially.
                        await idbStorage.setItem(name, JSON.stringify({ state: stateToPersist, version: value.version }));
                    } catch (e) {
                        console.error('角色存档写入失败', e);
                        throw e;
                    }
                },
                removeItem: async (name) => { await idbStorage.removeItem(name); },
            }
        }
    )
);

registerPortraitAssetReferenceReader(() => useCharacterStore.getState().getAllCharacters()
    .flatMap(character => Number.isSafeInteger(character.portraitAssetId) && (character.portraitAssetId as number) > 0
        ? [{ id: character.portraitAssetId as number, name: character.name }]
        : []));

if (typeof window !== 'undefined') {
    if (!(window as any).stores) { (window as any).stores = {}; }
    (window as any).stores.useCharacterStore = useCharacterStore;
}
