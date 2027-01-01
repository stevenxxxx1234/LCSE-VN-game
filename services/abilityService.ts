import { MAX_APTITUDE_TIER, MAX_ITEM_RARITY_TIER, MIN_APTITUDE_TIER, MIN_ITEM_RARITY_TIER } from '../domain/numericRulePack';
import { ItemType, SkillType, type Character, type Item } from '../types';
import '../domain/v213ModelExtensions';
import type { GameCommandType } from '../domain/gameCommand';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import {
  ABILITY_CATEGORY_CATALOG, ELEMENTAL_AFFINITIES, normalizeAbilityList, resolveBookAbility, toAbilityRecord,
  type AbilityCategory, type AbilityRecord, type AbilityDamageMode, type ElementalAffinity,
} from '../domain/abilityCatalog';
import { assertWorldTextAllowed } from '../domain/worldContentPolicy';
import { createTechniqueEffectProfile, techniqueRuntimeSlotForAbility, techniqueLoadoutSlotForAbility, normalizeTechniqueLoadout, validateTechniqueLoadout, isTechniqueRuntimeSupported, isExplicitTechniqueModeForAbility, resolveTechniqueModeForAbility, type TechniqueEffectKind, type TechniqueLoadoutSlot } from '../domain/techniqueRules';
import '../domain/v217ModelExtensions';
import { addNpcMemory, ensureNpcAgentProfile } from '../domain/npcAgentRules';
import { buildNpcPracticeResultContract, validateNpcPracticeGoalContract, type NpcPracticeGoalContract, type NpcPracticeResultContract } from '../domain/npcPracticeRules';
import { isTechniqueProgressionCategory, resolveTechniqueRuntimeState, type TechniqueProgressionRecord } from '../domain/techniqueProgressionRules';
import { matchesNpcInsightCandidate, validateNpcInsightGoalContract, type NpcInsightGoalContract } from '../domain/npcInsightRules';
import { resolveTechniqueDefinitionMetadata, type TechniqueEffectMode, type TechniqueEffectScope } from '../domain/techniqueTemplateRules';
import { buildTechniqueDefinitionBook, resolveAndValidateTechniqueDefinitionReference, resolveAndValidateTechniqueAbilityReference, validateTechniqueDefinitionRecord } from '../domain/techniqueLibraryRules';
import { buildInsightTechniqueDefinition, buildBookTechniqueDefinition, linkInsightAbilityToDefinition, linkTechniqueAbilityToDefinition } from '../domain/techniqueInsightDefinitionRules';
import type { TechniqueDefinitionRecord } from '../domain/techniqueLibraryRules';
import { validateNpcBookStudyGoalContract, type NpcBookStudyGoalContract } from '../domain/npcBookStudyRules';
import { createNpcWorkShiftCommandIdentity, validateNpcWorkShiftContract, type NpcWorkShiftContract } from '../domain/npcWorkRules';
import { applyFactionMembershipWorkShiftAttendance } from '../domain/factionMembershipContributionRules';
import { applyFactionPositionWorkShiftAttendance } from '../domain/factionPositionRules';
import '../domain/v427ModelExtensions';
import { allWorldFactions, mapWorldFactions } from '../domain/worldTerritory';
import { appendRecordedCharacterEvent, ensureCharacterActivityTimeline } from '../domain/characterTimelineRules';
import { appendLearningSource, createLearningSourceRecord } from '../domain/learningSourceRules';
import { addTrainingProficiency, calculateAbilityTrainingProgression, buildAbilityLearningContext, buildTechniqueCapabilityContext, validateAbilityLearning, validateAbilitySlot, validateAbilityUse } from '../domain/abilityRules';
import { calculateBookReadingTime } from './systemCalculator';
import { ecsManager } from './ecsManager';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { grantCreatedItemToCharacter } from './itemTransactionService';
import { useRelationStore, getDirectedAffinity } from '../stores/useRelationStore';
import { markCharactersAsMet } from './authoritativeRelationshipService';
import { isRelationshipBlockedByProtagonistExclusive } from '../domain/characterPolicyRules';
import { resolveAdministrativeLocationRef } from '../domain/spatialBindingRules';
import { isFemaleGenderLabel } from '../domain/genderRules';
import { useWorldStore } from '../stores/useWorldStore';
import {
  appendProfessionBookStudyReceiptV1,
  createEmptyProfessionBookStudyReceiptLedgerV1,
  validateProfessionBookStudyReceiptLedgerV1,
} from '../domain/professionBookStudyReceiptLedger';
import { resolveCurrentProfessionBookItemBindingsV1 } from '../domain/professionBookItemBindingRules';

function findCharacter(identifier: string): Character {
  const matches = useCharacterStore.getState().getAllCharacters()
    .filter(character => character.characterId === identifier || character.name === identifier);
  if (matches.length !== 1 || !matches[0].characterId) {
    throw new Error(matches.length > 1 ? '角色身份不唯一，请使用稳定角色 ID。' : '找不到该角色或角色缺少稳定 ID。');
  }
  return matches[0];
}

function normalizedSkills(character: Character): AbilityRecord[] {
  return normalizeAbilityList(character.skills as unknown[], useGameStore.getState().gameTimeInHours);
}

function isDualCultivationAbility(ability: AbilityRecord): boolean {
  return ability.dualCultivation === true || ability.subCategory === '双修'
    || ability.effectProfile?.techniqueEffectKind === 'dualCultivation';
}

function assertGenericAbilityUseAllowed(ability: AbilityRecord): void {
  if (isDualCultivationAbility(ability)) throw new Error('DUAL_SCENE_CONTEXT_REQUIRED');
  if (!isTechniqueProgressionCategory(ability.category)
    || !isExplicitTechniqueModeForAbility(ability as unknown as Record<string, unknown>)) return;
  const mode = resolveTechniqueModeForAbility(ability as unknown as Record<string, unknown>);
  if (mode === 'passive') throw new Error('TECHNIQUE_PASSIVE_NO_DIRECT_USE');
  if (mode === 'active') throw new Error('TECHNIQUE_ACTIVE_REQUIRES_COMBAT_CONTEXT');
  if (mode === 'state' && !(ability.category === 'secret_art' && ability.subCategory === '延寿')) {
    throw new Error('TECHNIQUE_STATE_AUTO_APPLIED');
  }
  if (!mode) throw new Error('TECHNIQUE_MODE_INVALID');
}

function assertDualCultivationAccess(character: Character, ability: AbilityRecord): void {
  const isDual = ability.dualCultivation === true || ability.subCategory === '双修'
    || ability.effectProfile?.techniqueEffectKind === 'dualCultivation';
  const femaleOnly = ability.femaleOnly === true || isDual;
  const femaleNpcOnly = ability.femaleNpcOnly === true || isDual;
  if (femaleOnly && !isFemaleGenderLabel(character.gender)) {
    throw new Error('该功法为女性专属，男性角色不能学习、装备或修炼。');
  }
  if (femaleNpcOnly && (character.characterId === useCharacterStore.getState().protagonistId
    || !isFemaleGenderLabel(character.gender))) {
    throw new Error('该功法仅限女性 NPC 学习、装备和修行。');
  }
}

/**
 * Returns the Character Store's deterministic EP projection without mutating
 * ECS. Legacy saves can be normalized on first write: spiritEP is raised to
 * the cultivation × aptitude baseline, and enlightenmentEP is recalculated
 * from that linked spirit source. Readback contracts must compare all affected
 * EP values against this same canonical projection rather than stale raw save
 * values, or unrelated skill operations can fail during the one-time repair.
 */
function canonicalCharacterEPBaseline(character: Character): { cultivationEP: number; spiritEP: number; enlightenmentEP: number } {
  const canonical = useCharacterStore.getState().sanitizeAndCalculateStats(character, character);
  const values = {
    cultivationEP: canonical.combatStats?.cultivationEP,
    spiritEP: canonical.combatStats?.spiritEP,
    enlightenmentEP: canonical.combatStats?.enlightenmentEP,
  };
  if (!Object.values(values).every(value => Number.isFinite(value) && value >= 0)) {
    throw new Error('CHARACTER_CANONICAL_EP_BASELINE_UNKNOWN');
  }
  return values as { cultivationEP: number; spiritEP: number; enlightenmentEP: number };
}

/** Stable command IDs identify the semantic action; event IDs identify each parent-transaction attempt. */
function createNpcTaskAttemptEventId(namespace: 'npc.insight.domain' | 'npc.book-study.domain' | 'npc.practice.domain' | 'npc.work.domain', taskId: string): string {
  return `${namespace}:${taskId}:${crypto.randomUUID()}`;
}

function updateCharacterSkills(characterId: string, skills: AbilityRecord[], resourcePatch?: Record<string, number>, characterPatch?: Partial<Character>): void {
  const characterStore = useCharacterStore.getState();
  const current = ecsManager.getComponent<Character>(characterId, 'character');
  if (!current) throw new Error('技能操作期间角色实体已不存在。');
  const existingResources = (current.combatResources || {}) as NonNullable<Character['combatResources']> & Record<string, number>;
  const nextResources = resourcePatch ? { ...existingResources, ...resourcePatch } : existingResources;
  const normalized = characterStore.sanitizeAndCalculateStats({ ...current, ...characterPatch, skills, combatResources: nextResources }, current);
  ecsManager.updateComponent(characterId, 'character', {
    ...normalized,
    entityVersion: (current.entityVersion || 0) + 1,
  });
  // getState() returns the state snapshot; setState belongs to the Zustand
  // StoreApi itself. Keep this notification after the authoritative ECS write.
  useCharacterStore.setState(state => ({ version: state.version + 1 }));
}

async function runAbilityCommand<T>(input: {
  commandType: GameCommandType;
  actorId: string;
  targetId?: string | null;
  origin: string;
  parameters: Record<string, unknown>;
  commandId?: string;
  eventId?: string;
  beforeCommit?: () => Promise<void>;
  mutate: () => T | Promise<T>;
}): Promise<T> {
  return executeAuthoritativeMutation({
    mode: 'story', commandType: input.commandType, actorId: input.actorId,
    targetId: input.targetId ?? input.actorId, origin: input.origin,
    parameters: input.parameters, commandId: input.commandId, eventId: input.eventId,
    beforeExecute: input.beforeCommit, mutate: input.mutate,
  });
}

async function advanceWorldTime(hours: number): Promise<void> {
  // Reuse the authoritative world-time pipeline so book study/training also
  // applies age, passive EP, income, NPC schedules and daily world events.
  const actionHandler = await import('./actionHandler');
  try { await actionHandler.advanceTimeAndWorld(hours); }
  finally { useGameStore.getState()._setLoading(false); }
}

function assertAliveForTimedAction(character: Character, durationHours: number): void {
  if (character.lifeStatus === 'deceased') throw new Error('已故角色不能进行学习、训练或传授。');
  const remainingHours = Math.max(0, (character.lifespanDays - character.ageInDays) * 24);
  if (Number.isFinite(remainingHours) && durationHours >= remainingHours) {
    throw new Error('剩余寿命不足以完成该行动；请先选择耗时更短的行动或取得延寿效果。');
  }
}

export interface CreateAbilityThroughInsightInput {
  name?: string;
  description?: string;
  category: AbilityCategory;
  subCategory: string;
  tier: number;
  qualityTier: number;
  requiresCultivation?: boolean;
  resourceCost?: number;
  cooldownHours?: number;
  damageMode?: AbilityDamageMode;
  combatChannel?: 'physical' | 'elemental_energy' | 'pure_energy' | 'mental' | 'hybrid' | 'utility';
  elementalAffinity?: ElementalAffinity[];
  minimumAptitudeTier?: number;
  effectProfile?: Record<string, number | string | boolean>;
  techniqueEffectKind?: TechniqueEffectKind;
  femaleOnly?: boolean;
  dualCultivation?: boolean;
  femaleNpcOnly?: boolean;
  effectMode?: TechniqueEffectMode;
  effectScope?: TechniqueEffectScope;
}

/** Add an insight definition inside its parent authoritative world transaction. */
function registerInsightTechniqueDefinition(ability: AbilityRecord, characterId: string, learnedAtWorldHours: number): AbilityRecord {
  const definition = buildInsightTechniqueDefinition({ ability, characterId, learnedAtWorldHours });
  if (!definition) return ability;
  const currentRows = useWorldStore.getState().techniqueLibrary || [];
  if (currentRows.some(row => row.definitionId === definition.definitionId)) throw new Error('INSIGHT_TECHNIQUE_DEFINITION_ALREADY_EXISTS');
  // Do not start another async command here: this write must join the ability command rollback boundary.
  useWorldStore.setState(state => {
    const rows = state.techniqueLibrary || [];
    if (rows.some(row => row.definitionId === definition.definitionId)) throw new Error('INSIGHT_TECHNIQUE_DEFINITION_ALREADY_EXISTS');
    return { techniqueLibrary: [...rows, definition] };
  });
  const readback = (useWorldStore.getState().techniqueLibrary || []).find(row => row.definitionId === definition.definitionId && row.definitionVersion === definition.definitionVersion);
  if (!readback || validateTechniqueDefinitionRecord(readback).length > 0) throw new Error('INSIGHT_TECHNIQUE_DEFINITION_READBACK_MISMATCH');
  resolveAndValidateTechniqueDefinitionReference(useWorldStore.getState().techniqueLibrary || [], readback);
  return linkInsightAbilityToDefinition(ability, readback);
}

function insightTechniqueBookInstanceId(characterId: string, abilityId: string, definitionId: string, definitionVersion: number): string {
  const source = `${characterId}|${abilityId}|${definitionId}@${definitionVersion}`;
  let hash = 14695981039346656037n;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= BigInt(source.charCodeAt(index));
    hash = (hash * 1099511628211n) & 0xffffffffffffffffn;
  }
  return `insight-technique-book:${hash.toString(16).padStart(16, '0')}`;
}

/** Issue one exact canonical technique book to the character who completed insight. */
async function ensureInsightTechniqueBook(
  characterId: string, ability: AbilityRecord, learnedAtWorldHours: number,
): Promise<Item | null> {
  if (!isTechniqueProgressionCategory(ability.category)) return null;
  const rows = useWorldStore.getState().techniqueLibrary || [];
  const definition = resolveAndValidateTechniqueAbilityReference(rows, ability);
  if (!definition) throw new Error('INSIGHT_TECHNIQUE_BOOK_DEFINITION_MISSING');
  const bookInstanceId = insightTechniqueBookInstanceId(
    characterId, ability.id, definition.definitionId, definition.definitionVersion,
  );
  const canonicalBook = buildTechniqueDefinitionBook({ definition, bookInstanceId, price: 0 });
  const book: Item = {
    ...canonicalBook,
    effects: {
      ...(canonicalBook.effects || {}),
      insightGrant: {
        characterId, abilityId: ability.id,
        definitionId: definition.definitionId, definitionVersion: definition.definitionVersion,
        grantedAtWorldHours: learnedAtWorldHours,
      },
    },
  };
  await grantCreatedItemToCharacter(book, characterId);
  const owner = findCharacter(characterId);
  const bag = characterId === useCharacterStore.getState().protagonistId
    ? useInventoryStore.getState().inventory
    : useCharacterInventoryStore.getState().inventories[characterId] || [];
  const matches = bag.filter(item => item.id === book.id);
  if (matches.length !== 1 || JSON.stringify(matches[0]) !== JSON.stringify(book)
    || owner.lifeStatus === 'deceased') {
    throw new Error('INSIGHT_TECHNIQUE_BOOK_INVENTORY_READBACK_MISMATCH');
  }
  return matches[0];
}
function createInsightDraft(
  character: Character, category: AbilityCategory, subCategory: string, tier: number, qualityTier: number,
  techniqueEffectKind?: TechniqueEffectKind, damageMode?: AbilityDamageMode, elementalAffinity?: ElementalAffinity[],
): { name: string; description: string } {
  const stats = character.combatStats;
  const affinityRows: Array<[string, number]> = [['金', stats.goldAffinityAptitude.tier], ['木', stats.woodAffinityAptitude.tier], ['水', stats.waterAffinityAptitude.tier], ['火', stats.fireAffinityAptitude.tier], ['土', stats.earthAffinityAptitude.tier], ['风', stats.windAffinityAptitude.tier], ['雷', stats.thunderAffinityAptitude.tier]];
  const affinity = affinityRows.filter(row => row[1] >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || '本源';
  const names: Record<string, string> = {
    'technique:主修心法': `${character.name}·${affinity}元主修心诀`,
    'technique:辅助功法': `${affinity}元辅助篇`,
    'technique:身法': `${affinity}影身法`,
    'technique:防御': `${affinity}脉护身诀`,
    'technique:杀法': `${affinity}元攻式`,
    'spirit_technique:精神修炼': `${affinity}识念修习篇`,
    'spirit_technique:精神攻击': '定念攻心式',
    'spirit_technique:精神防御': '凝神守意篇',
    'spirit_technique:探查与屏蔽探查': '静识感知篇',
    'secret_art:爆发绝招': `${affinity}元爆发式`,
    'secret_art:增强资质': `${affinity}资质精进篇`,
    'secret_art:增幅秘术': `${affinity}增幅秘术`,
    'secret_art:遁法秘术': `${affinity}遁法秘术`,
    'secret_art:悟性秘术': `${affinity}悟性秘术`,
    'secret_art:双修': `${affinity}双修秘术`,
  };
  const key = `${category}:${subCategory}`;
  const auxiliaryNames: Partial<Record<TechniqueEffectKind, string>> = {
    amplification: `${affinity}增幅辅修功法`, escape: `${affinity}遁法辅修功法`, longevity: `${affinity}延寿辅修功法`,
    dualCultivation: `${affinity}双修辅修功法`, enlightenment: `${affinity}悟性辅修功法`,
  };
  const combatTechniqueName = category === 'technique' && subCategory === '杀法'
    ? damageMode === 'physical' ? `${affinity}元破式`
      : damageMode === 'energy' && elementalAffinity?.length ? `${elementalAffinity[0]}元术攻式`
        : damageMode === 'energy' ? `${affinity}纯能攻式`
          : damageMode === 'dual' ? `${affinity}双相攻式` : `${affinity}元攻式`
    : undefined;
  const name = combatTechniqueName
    || (category === 'technique' && subCategory === '辅助功法' && techniqueEffectKind
      ? auxiliaryNames[techniqueEffectKind] || `${character.name}·辅助功法悟道篇`
      : names[key] || `${character.name}·${subCategory}悟道篇`);
  return { name, description: `通过悟性推演形成的${subCategory}能力。潜力等阶${tier}、品质${qualityTier}；新掌握的运行等阶从一阶起步，实际效果受角色当前修为与精神能力上限约束，并由确定性领域规则计算。` };
}

function buildInsightAbilityCandidate(
  character: Character,
  input: CreateAbilityThroughInsightInput,
  abilityId: string,
  learnedAtHours: number,
): AbilityRecord {
  if (character.lifeStatus === 'deceased') throw new Error('已故角色不能悟道创造能力。');
  const category = ABILITY_CATEGORY_CATALOG.find(entry => entry.id === input.category);
  if (!category || !category.subCategories.includes(input.subCategory)) throw new Error('能力分类或子分类不在正式目录中。');
  if (['technique', 'spirit_technique', 'secret_art'].includes(input.category) && !isTechniqueRuntimeSupported(input.category, input.subCategory, input.techniqueEffectKind)) {
    throw new Error('该功法子类尚未接入确定性领域执行规则，当前不能通过悟道生成空效果能力。');
  }
  if (!Number.isInteger(input.tier) || input.tier < 1 || input.tier > category.maxTier) throw new Error(`该类别能力等阶必须为 1 至 ${category.maxTier} 阶。`);
  if (!Number.isInteger(input.qualityTier) || input.qualityTier < MIN_ITEM_RARITY_TIER || input.qualityTier > MAX_ITEM_RARITY_TIER) throw new Error('能力品质必须为 1 至 5 阶。');
  if (input.category === 'secret_art' && ['增强资质', '爆发绝招'].includes(input.subCategory) && (input.tier < 7 || input.qualityTier < 4)) throw new Error('增强资质与爆发绝招属于高阶稀有秘术，必须七阶及以上且品质紫色及以上。');
  const generated = createInsightDraft(character, input.category, input.subCategory, input.tier, input.qualityTier,
    input.techniqueEffectKind, input.damageMode, input.elementalAffinity);
  const name = assertWorldTextAllowed((input.name || '').trim() || generated.name, '悟道能力名称');
  const description = assertWorldTextAllowed((input.description || '').trim() || generated.description, '悟道能力说明');
  if (!name || !description) throw new Error('能力名称和说明不能为空。');
  const requiresDamageMode = (input.category === 'technique' && input.subCategory === '杀法')
    || (input.category === 'combat' && ['兵器', '徒手', '元素攻防', '能量攻防'].includes(input.subCategory));
  if (requiresDamageMode && !['physical', 'energy', 'dual'].includes(String(input.damageMode))) throw new Error('攻击类能力必须指定物理、能量或双重攻击模式。');
  const elementalAffinity = [...new Set((input.elementalAffinity || []).filter(value => ELEMENTAL_AFFINITIES.includes(value)))];
  const allowedCombatChannels = ['physical', 'elemental_energy', 'pure_energy', 'mental', 'hybrid', 'utility'];
  if (input.category === 'secret_art' && input.subCategory === '爆发绝招' && !allowedCombatChannels.includes(String(input.combatChannel))) {
    throw new Error('爆发绝学必须明确选择物理、元素能量、纯能量、精神、混合或非攻击通道。');
  }
  if (input.combatChannel === 'elemental_energy' && elementalAffinity.length === 0) throw new Error('元素能量绝学必须至少指定一种元素亲和。');
  const isTechniqueRecord = ['technique', 'spirit_technique', 'secret_art'].includes(input.category);
  const runtimeTier = isTechniqueRecord ? 1 : input.tier;
  const effectProfile: Record<string, number | string | boolean> = isTechniqueRecord
    ? createTechniqueEffectProfile({
      category: input.category, subCategory: input.subCategory, tier: runtimeTier,
      qualityTier: input.qualityTier, combatChannel: input.combatChannel,
      techniqueEffectKind: input.techniqueEffectKind, dualCultivation: input.dualCultivation === true,
    })
    : {};
  const techniqueMetadata = isTechniqueRecord
    ? resolveTechniqueDefinitionMetadata({
      category: input.category, subCategory: input.subCategory,
      effectKind: input.techniqueEffectKind ?? effectProfile.techniqueEffectKind,
      femaleOnly: input.femaleOnly, dualCultivation: input.dualCultivation,
      femaleNpcOnly: input.femaleNpcOnly, effectMode: input.effectMode, effectScope: input.effectScope,
    })
    : undefined;
  if (input.effectProfile && typeof input.effectProfile === 'object') {
    for (const [key, value] of Object.entries(input.effectProfile)) {
      if (key === 'lifespanBonusDays' && input.category === 'secret_art' && input.subCategory === '延寿'
        && typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 36_500) effectProfile[key] = value;
      if (key === 'combatChannel' && typeof value === 'string' && allowedCombatChannels.includes(value)) effectProfile[key] = value;
      if (key === 'physicalRatio' || key === 'energyRatio') if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1) effectProfile[key] = value;
    }
  }
  if (input.category === 'technique' && input.subCategory === '杀法' && input.damageMode === 'dual') {
    effectProfile.physicalRatio = typeof effectProfile.physicalRatio === 'number' ? effectProfile.physicalRatio : 0.5;
    effectProfile.energyRatio = typeof effectProfile.energyRatio === 'number' ? effectProfile.energyRatio : 0.5;
  }
  if (input.combatChannel === 'hybrid') {
    effectProfile.physicalRatio = typeof effectProfile.physicalRatio === 'number' ? effectProfile.physicalRatio : 0.5;
    effectProfile.energyRatio = typeof effectProfile.energyRatio === 'number' ? effectProfile.energyRatio : 0.5;
  }
  if (input.category === 'secret_art' && input.subCategory === '延寿' && !(typeof effectProfile.lifespanBonusDays === 'number' && effectProfile.lifespanBonusDays > 0)) {
    throw new Error('延寿绝学必须明确设定延寿天数（1 至 36500 天）。');
  }
  if (input.minimumAptitudeTier !== undefined && (!Number.isInteger(input.minimumAptitudeTier) || input.minimumAptitudeTier < MIN_APTITUDE_TIER || input.minimumAptitudeTier > MAX_APTITUDE_TIER)) throw new Error('最低资质要求必须为 1 至 5 阶。');
  const skills = normalizedSkills(character);
  if (skills.some(skill => skill.category === input.category && skill.name.toLocaleLowerCase() === name.toLocaleLowerCase())) throw new Error('已经掌握同名同类别能力，不能重复创建。');
  const requiresCultivation = input.requiresCultivation ?? category.requiresCultivation;
  const placeholder: AbilityRecord = {
    id: abilityId, name, description, type: input.category === 'life_profession' ? SkillType.LIFE : SkillType.CULTIVATION,
    tier: runtimeTier, subTier: 1, currentEP: 0, category: input.category, subCategory: input.subCategory,
    ...(isTechniqueRecord ? { progressionModelVersion: 2 as const, potentialTier: input.tier, masteryRealm: 1 as const, creditedUseCount: 0 } : {}),
    qualityTier: input.qualityTier, proficiency: 0, source: '悟道', sourceBookIds: [], learnedAtHours,
    cooldownHours: Number.isFinite(input.cooldownHours) ? Math.max(0, input.cooldownHours!) : 0,
    resourceCost: Number.isFinite(input.resourceCost) ? Math.max(0, input.resourceCost!) : Math.max(1, input.tier + input.qualityTier - 1),
    slotIndex: null, uses: 0, requiresCultivation: category.requiresCultivation || requiresCultivation, prerequisiteAbilityIds: [], effectProfile,
    learningSources: [createLearningSourceRecord({ kind: 'enlightenment', sourceId: abilityId, acquiredAtHours: learnedAtHours, actorCharacterId: character.characterId! })],
    damageMode: input.damageMode, elementalAffinity, minimumAptitudeTier: input.minimumAptitudeTier ?? 1,
    ...(techniqueMetadata ? { ...techniqueMetadata, techniqueModeOrigin: 'explicit-template' as const } : {}),
  };
  const isNpc = character.characterId !== useCharacterStore.getState().protagonistId;
  const validation = validateAbilityLearning(placeholder, buildAbilityLearningContext(character, skills, isNpc));
  if (!validation.ok) throw new Error(validation.error || '当前属性不足以完成悟道创造。');
  return placeholder;
}

export async function createAbilityThroughInsight(characterIdentifier: string, input: CreateAbilityThroughInsightInput): Promise<AbilityRecord> {
  const character = findCharacter(characterIdentifier);
  const id = `${input.category}:${crypto.randomUUID()}`;
  const placeholder = buildInsightAbilityCandidate(character, input, id, useGameStore.getState().gameTimeInHours);
  const hours = input.tier * 24;
  assertAliveForTimedAction(character, hours);
  return runAbilityCommand({
    commandType: 'ability.skill.create', actorId: character.characterId!, targetId: character.characterId,
    origin: 'ability:insight-create', parameters: { abilityId: id, category: input.category, tier: input.tier, qualityTier: input.qualityTier, hours },
    beforeCommit: () => advanceWorldTime(hours),
    mutate: async () => {
      const current = findCharacter(character.characterId!);
      if (current.lifeStatus === 'deceased') throw new Error('悟道期间寿命到期，未能完成创造。');
      const latestSkills = normalizedSkills(current);
      if (latestSkills.some(skill => skill.category === input.category && skill.name.toLocaleLowerCase() === placeholder.name.toLocaleLowerCase())) throw new Error('悟道期间已获得同名能力，拒绝重复写入。');
      const learnedAtWorldHours = useGameStore.getState().gameTimeInHours;
      const candidate = buildInsightAbilityCandidate(current, input, id, learnedAtWorldHours);
      const learned = registerInsightTechniqueDefinition(candidate, current.characterId!, learnedAtWorldHours);
      updateCharacterSkills(current.characterId!, [...latestSkills, learned]);
      const characterReadback = findCharacter(current.characterId!);
      const learnedReadback = normalizedSkills(characterReadback).find(skill => skill.id === id);
      if (!learnedReadback || learnedReadback.definitionId !== learned.definitionId || learnedReadback.definitionVersion !== learned.definitionVersion) {
        throw new Error('INSIGHT_TECHNIQUE_ABILITY_LIBRARY_READBACK_MISMATCH');
      }
      if (learnedReadback.definitionId) resolveAndValidateTechniqueAbilityReference(useWorldStore.getState().techniqueLibrary || [], learnedReadback);
      await ensureInsightTechniqueBook(current.characterId!, learnedReadback, learnedAtWorldHours);
      return learnedReadback;
    },
  });
}

export interface ExecuteNpcInsightResult {
  ability: AbilityRecord;
  learningSourceId: string;
  cultivationEP: number;
  spiritEP: number;
  enlightenmentEP: number;
  domainEventId: string;
}

/** Executes a previously elapsed insight action inside the parent world.advance transaction. */
export async function executeNpcInsightDuringWorldTick(input: {
  characterId: string;
  taskId: string;
  contract: NpcInsightGoalContract;
  worldTimeHours: number;
}): Promise<ExecuteNpcInsightResult> {
  const character = findCharacter(input.characterId);
  const preflight = validateNpcInsightGoalContract(character, input.contract, input.worldTimeHours);
  if (!preflight.ok) throw new Error(preflight.reason);
  const contract = preflight.contract;
  // Resolve optional contract metadata to the canonical template defaults before
  // comparing authoritative readback. An omitted false/default field is not a
  // different gameplay rule from its explicit canonical value.
  const expectedTechniqueMetadata = resolveTechniqueDefinitionMetadata({
    category: contract.category, subCategory: contract.subCategory,
    effectKind: contract.techniqueEffectKind,
    effectMode: contract.effectMode, effectScope: contract.effectScope,
    femaleOnly: contract.femaleOnly, dualCultivation: contract.dualCultivation,
    femaleNpcOnly: contract.femaleNpcOnly,
  });
  const abilityInput: CreateAbilityThroughInsightInput = {
    category: contract.category, subCategory: contract.subCategory,
    tier: contract.tier, qualityTier: contract.qualityTier,
    techniqueEffectKind: contract.techniqueEffectKind, damageMode: contract.damageMode, elementalAffinity: contract.elementalAffinity,
    femaleOnly: expectedTechniqueMetadata.femaleOnly, dualCultivation: expectedTechniqueMetadata.dualCultivation,
    femaleNpcOnly: expectedTechniqueMetadata.femaleNpcOnly,
    effectMode: expectedTechniqueMetadata.effectMode, effectScope: expectedTechniqueMetadata.effectScope,
    ...(contract.category === 'secret_art' && contract.subCategory === '延寿'
      ? { effectProfile: { lifespanBonusDays: Math.min(36_500, Math.max(365, contract.tier * 365)) } }
      : contract.category === 'secret_art' && contract.subCategory === '爆发绝招'
        ? { combatChannel: 'physical' as const, effectProfile: { combatChannel: 'physical' } }
        : {}),
  };
  const commandId = `npc.insight.command:${input.taskId}`;
  const domainEventId = createNpcTaskAttemptEventId('npc.insight.domain', input.taskId);
  const result = await runAbilityCommand({
    commandType: 'ability.skill.create', actorId: contract.actorCharacterId, targetId: contract.actorCharacterId,
    commandId, eventId: domainEventId, origin: 'npc:insight',
    parameters: {
      characterId: contract.actorCharacterId, abilityId: contract.abilityId, taskId: input.taskId,
      goalId: contract.goalId, category: contract.category, subCategory: contract.subCategory,
      tier: contract.tier, qualityTier: contract.qualityTier, hours: contract.durationHours,
      rulesetId: contract.ruleId,
    },
    mutate: async () => {
      const current = findCharacter(contract.actorCharacterId);
      const currentValidation = validateNpcInsightGoalContract(current, contract, input.worldTimeHours);
      if (!currentValidation.ok) throw new Error(currentValidation.reason);
      const currentSkills = normalizedSkills(current);
      const canonicalEP = canonicalCharacterEPBaseline(current);
      const epBefore = { cultivation: canonicalEP.cultivationEP, spirit: canonicalEP.spiritEP, enlightenment: canonicalEP.enlightenmentEP };
      if (!Object.values(epBefore).every(value => Number.isFinite(value) && value >= 0)) throw new Error('NPC_INSIGHT_EP_READBACK_UNKNOWN');
      const candidate = buildInsightAbilityCandidate(current, abilityInput, contract.abilityId, input.worldTimeHours);
      const learned = registerInsightTechniqueDefinition(candidate, current.characterId!, input.worldTimeHours);
      if (currentSkills.some(skill => skill.id === learned.id || matchesNpcInsightCandidate(skill, contract))) {
        throw new Error('NPC_INSIGHT_DUPLICATE_ABILITY_REJECTED');
      }
      updateCharacterSkills(current.characterId!, [...currentSkills, learned]);
      const skillReadback = findCharacter(contract.actorCharacterId);
      const readbackAbility = normalizedSkills(skillReadback).find(skill => skill.id === contract.abilityId);
      const source = readbackAbility?.learningSources?.find(row => row.kind === 'enlightenment' && row.sourceId === contract.abilityId);
      if (!readbackAbility || !source || readbackAbility.category !== contract.category
        || readbackAbility.subCategory !== contract.subCategory || readbackAbility.potentialTier !== contract.tier
        || readbackAbility.qualityTier !== contract.qualityTier || readbackAbility.source !== '悟道'
        || readbackAbility.femaleOnly !== expectedTechniqueMetadata.femaleOnly
        || readbackAbility.dualCultivation !== expectedTechniqueMetadata.dualCultivation
        || readbackAbility.femaleNpcOnly !== expectedTechniqueMetadata.femaleNpcOnly
        || (isTechniqueProgressionCategory(contract.category) && (!readbackAbility.definitionId || readbackAbility.definitionVersion !== 1
          || !useWorldStore.getState().techniqueLibrary.some(row => row.definitionId === readbackAbility.definitionId && row.definitionVersion === readbackAbility.definitionVersion)))
        || readbackAbility.effectMode !== expectedTechniqueMetadata.effectMode
        || readbackAbility.effectScope !== expectedTechniqueMetadata.effectScope
        || contract.dualCultivation === true
          && readbackAbility.effectProfile?.dualCultivationGrowthBonusBps !== readbackAbility.effectProfile?.cultivationGrowthBonusBps
        || skillReadback.combatStats.cultivationEP !== epBefore.cultivation
        || skillReadback.combatStats.spiritEP !== epBefore.spirit
        || skillReadback.combatStats.enlightenmentEP !== epBefore.enlightenment) {
        throw new Error('NPC_INSIGHT_AUTHORITATIVE_READBACK_MISMATCH');
      }
      if (isTechniqueProgressionCategory(readbackAbility.category)) {
        resolveAndValidateTechniqueAbilityReference(useWorldStore.getState().techniqueLibrary || [], readbackAbility);
      }
      const agent = ensureNpcAgentProfile(skillReadback, input.worldTimeHours);
      const nextAgent = addNpcMemory(agent, {
        id: `memory:npc-insight:${input.taskId}`, type: 'learning',
        description: `悟道完成，领会并创造${readbackAbility.name}（${contract.category}/${contract.subCategory}，${contract.tier}阶）。`,
        occurredAtHours: input.worldTimeHours, relatedCharacterIds: [], importance: 65,
      });
      updateCharacterSkills(skillReadback.characterId!, normalizedSkills(skillReadback), undefined, { npcAgent: nextAgent });
      await ensureInsightTechniqueBook(contract.actorCharacterId, readbackAbility, input.worldTimeHours);
      const finalReadback = findCharacter(contract.actorCharacterId);
      const finalAbility = normalizedSkills(finalReadback).find(skill => skill.id === contract.abilityId);
      const finalSource = finalAbility?.learningSources?.find(row => row.kind === 'enlightenment' && row.sourceId === contract.abilityId);
      const memory = finalReadback.npcAgent?.memories?.find(row => row.id === `memory:npc-insight:${input.taskId}`);
      if (!finalAbility || !finalSource || !memory || finalAbility.name !== readbackAbility.name
        || finalAbility.category !== contract.category || finalAbility.subCategory !== contract.subCategory
        || finalAbility.potentialTier !== contract.tier || finalAbility.qualityTier !== contract.qualityTier
        || finalAbility.femaleOnly !== expectedTechniqueMetadata.femaleOnly
        || finalAbility.dualCultivation !== expectedTechniqueMetadata.dualCultivation
        || finalAbility.femaleNpcOnly !== expectedTechniqueMetadata.femaleNpcOnly
        || finalAbility.effectMode !== expectedTechniqueMetadata.effectMode
        || finalAbility.effectScope !== expectedTechniqueMetadata.effectScope
        || contract.dualCultivation === true
          && finalAbility.effectProfile?.dualCultivationGrowthBonusBps !== finalAbility.effectProfile?.cultivationGrowthBonusBps
        || finalReadback.combatStats.cultivationEP !== epBefore.cultivation
        || finalReadback.combatStats.spiritEP !== epBefore.spirit
        || finalReadback.combatStats.enlightenmentEP !== epBefore.enlightenment) {
        throw new Error('NPC_INSIGHT_FINAL_READBACK_MISMATCH');
      }
      return { ability: finalAbility, learningSourceId: finalSource.id, cultivationEP: epBefore.cultivation,
        spiritEP: epBefore.spirit, enlightenmentEP: epBefore.enlightenment, domainEventId };
    },
  });
  // This outer readback also runs when the command gateway returns a cached
  // idempotent result and therefore skips the mutate callback above.
  const finalReadback = findCharacter(contract.actorCharacterId);
  const finalAbility = normalizedSkills(finalReadback).find(skill => skill.id === contract.abilityId);
  const finalSource = finalAbility?.learningSources?.find(row => row.kind === 'enlightenment' && row.sourceId === contract.abilityId);
  const finalMemory = finalReadback.npcAgent?.memories?.find(row => row.id === `memory:npc-insight:${input.taskId}`);
  if (!finalAbility || !finalSource || !finalMemory || finalAbility.category !== contract.category
    || finalAbility.subCategory !== contract.subCategory
    || !isTechniquePotentialReadbackValid(finalAbility, contract.category, contract.tier, contract.qualityTier, finalReadback)
    || finalAbility.progressionModelVersion !== 2 || finalAbility.potentialTier !== contract.tier
    || finalAbility.femaleOnly !== expectedTechniqueMetadata.femaleOnly
    || finalAbility.dualCultivation !== expectedTechniqueMetadata.dualCultivation
    || finalAbility.femaleNpcOnly !== expectedTechniqueMetadata.femaleNpcOnly
    || finalAbility.effectMode !== expectedTechniqueMetadata.effectMode
    || finalAbility.effectScope !== expectedTechniqueMetadata.effectScope
    || contract.dualCultivation === true
      && finalAbility.effectProfile?.dualCultivationGrowthBonusBps !== finalAbility.effectProfile?.cultivationGrowthBonusBps
    || finalAbility.source !== '悟道'
    || finalSource.id !== result.learningSourceId) {
    throw new Error('NPC_INSIGHT_POST_COMMAND_READBACK_MISMATCH');
  }
  if (isTechniqueProgressionCategory(finalAbility.category)) {
    resolveAndValidateTechniqueAbilityReference(useWorldStore.getState().techniqueLibrary || [], finalAbility);
    const expectedBookId = insightTechniqueBookInstanceId(contract.actorCharacterId, finalAbility.id,
      finalAbility.definitionId || '', finalAbility.definitionVersion || 1);
    const finalBag = contract.actorCharacterId === useCharacterStore.getState().protagonistId
      ? useInventoryStore.getState().inventory
      : useCharacterInventoryStore.getState().inventories[contract.actorCharacterId] || [];
    const book = finalBag.find(item => item.id === expectedBookId);
    if (!book || (book.effects as any)?.abilityDefinition?.definitionId !== finalAbility.definitionId
      || (book.effects as any)?.abilityDefinition?.definitionVersion !== finalAbility.definitionVersion) {
      throw new Error('NPC_INSIGHT_TECHNIQUE_BOOK_READBACK_MISMATCH');
    }
  }
  return { ...result, ability: finalAbility };
}

function assertCanonicalTechniqueBookReference(definition: ReturnType<typeof resolveBookAbility>): void {
  if (definition.definitionId === undefined && definition.definitionVersion === undefined) return;
  resolveAndValidateTechniqueDefinitionReference(useWorldStore.getState().techniqueLibrary || [], definition);
}

function sameTechniqueDefinitionPayload(left: TechniqueDefinitionRecord, right: TechniqueDefinitionRecord): boolean {
  const keys = [
    'name', 'description', 'category', 'subCategory', 'potentialTier', 'qualityTier',
    'templateId', 'templateVersion', 'effectMode', 'effectScope', 'femaleOnly',
    'dualCultivation', 'femaleNpcOnly', 'minimumAptitudeTier', 'minimumCultivationTier',
    'requiredProfessionCategory', 'minimumProfessionTier', 'minimumEnlightenmentTier',
    'damageMode', 'combatChannel', 'physicalRatio', 'energyRatio',
  ] as const;
  return keys.every(key => left[key] === right[key])
    && JSON.stringify(left.elementalAffinity || []) === JSON.stringify(right.elementalAffinity || [])
    && JSON.stringify(left.effectProfile) === JSON.stringify(right.effectProfile);
}

/** Canonicalize learned book techniques inside their parent ability command transaction. */
function registerBookTechniqueDefinition(ability: AbilityRecord, learnedAtWorldHours: number): AbilityRecord {
  if (!isTechniqueProgressionCategory(ability.category)) return ability;
  const rows = useWorldStore.getState().techniqueLibrary || [];
  const hasReference = ability.definitionId !== undefined || ability.definitionVersion !== undefined;
  if (hasReference) {
    const resolved = resolveAndValidateTechniqueAbilityReference(rows, ability);
    if (!resolved) throw new Error('BOOK_TECHNIQUE_DEFINITION_REFERENCE_MISSING');
    return linkTechniqueAbilityToDefinition(ability, resolved);
  }
  const draft = buildBookTechniqueDefinition({ ability, learnedAtWorldHours });
  if (!draft) return ability;
  const sameIdentity = rows.filter(row => row.definitionId === draft.definitionId);
  const matching = sameIdentity.find(row => sameTechniqueDefinitionPayload(row, draft));
  if (matching) return linkTechniqueAbilityToDefinition(ability, matching);
  const latestVersion = sameIdentity.reduce((max, row) => Math.max(max, row.definitionVersion), 0);
  const definition = latestVersion === 0 ? draft : buildBookTechniqueDefinition({
    ability, learnedAtWorldHours, definitionVersion: latestVersion + 1,
  });
  if (!definition) return ability;
  useWorldStore.setState(state => {
    const latestRows = state.techniqueLibrary || [];
    if (latestRows.some(row => row.definitionId === definition.definitionId
      && row.definitionVersion === definition.definitionVersion)) {
      throw new Error('BOOK_TECHNIQUE_DEFINITION_VERSION_CONFLICT');
    }
    return { techniqueLibrary: [...latestRows, definition] };
  });
  const readback = (useWorldStore.getState().techniqueLibrary || []).find(row =>
    row.definitionId === definition.definitionId && row.definitionVersion === definition.definitionVersion);
  if (!readback || validateTechniqueDefinitionRecord(readback).length > 0) {
    throw new Error('BOOK_TECHNIQUE_DEFINITION_READBACK_MISMATCH');
  }
  resolveAndValidateTechniqueDefinitionReference(useWorldStore.getState().techniqueLibrary || [], readback);
  return linkTechniqueAbilityToDefinition(ability, readback);
}

function assertOwnedBook(bookId: string, characterId: string): Item {
  const isProtagonist = useCharacterStore.getState().protagonistId === characterId;
  const inventory = isProtagonist ? useInventoryStore.getState().inventory
    : useCharacterInventoryStore.getState().inventories[characterId] || [];
  const character = findCharacter(characterId);
  // Old saves could store books in legacy skill/technique equipment slots. Keep
  // those instances readable without silently moving or deleting legacy data.
  const equipped = Object.values(character.equipment || {}).filter((item): item is Item => !!item && item.id === bookId);
  const found = [...inventory.filter(item => item.id === bookId), ...equipped];
  if (found.length !== 1) throw new Error('书籍必须且只能由当前角色持有（个人背包或旧版已装备槽）才能研修。');
  const book = found[0];
  if (![ItemType.SKILL_BOOK, ItemType.PROFESSION_BOOK, ItemType.TECHNIQUE_BOOK, ItemType.SPIRIT_BOOK, ItemType.ULTIMATE_SKILL_BOOK].includes(book.type)) {
    throw new Error('该物品不是可研修的正式技能书籍。');
  }
  return book;
}

export interface ExecuteNpcBookStudyResult {
  ability: AbilityRecord;
  bookId: string;
  learningSourceId: string;
  cultivationEP: number;
  spiritEP: number;
  enlightenmentEP: number;
  domainEventId: string;
}

function isTechniquePotentialReadbackValid(
  ability: AbilityRecord | undefined,
  category: string,
  potentialTier: number,
  qualityTier: number,
  character: Character,
): boolean {
  if (!ability || ability.category !== category || ability.qualityTier < qualityTier) return false;
  if (!isTechniqueProgressionCategory(category)) return ability.tier >= potentialTier;
  if (ability.progressionModelVersion !== 2
    || !Number.isInteger(ability.potentialTier) || Number(ability.potentialTier) < potentialTier
    || !Number.isInteger(ability.tier) || ability.tier < 1) return false;
  try {
    const runtime = resolveTechniqueRuntimeState(
      ability as unknown as TechniqueProgressionRecord,
      buildTechniqueCapabilityContext(character),
    );
    return runtime.model === 'v2' && runtime.effectiveCeiling > 0
      && runtime.effectiveRuntimeTier >= 1
      && runtime.effectiveRuntimeTier <= runtime.effectiveCeiling
      && runtime.potentialTier >= potentialTier;
  } catch {
    return false;
  }
}

function isBookStudyAbilityReadbackValid(
  ability: AbilityRecord | undefined,
  contract: NpcBookStudyGoalContract,
  character: Character,
): boolean {
  return !!ability && ability.subCategory === contract.abilitySubCategory
    && isTechniquePotentialReadbackValid(ability, contract.abilityCategory, contract.bookTier, contract.qualityTier, character);
}

function getOwnedBookInstances(character: Character): Item[] {
  const isProtagonist = useCharacterStore.getState().protagonistId === character.characterId;
  const inventory = isProtagonist ? useInventoryStore.getState().inventory
    : useCharacterInventoryStore.getState().inventories[character.characterId!] || [];
  const equipped = Object.values(character.equipment || {}).filter((item): item is Item => !!item);
  return [...inventory, ...equipped];
}

/** Executes an already elapsed NPC book-study task inside its parent world.advance transaction. */
export async function executeNpcBookStudyDuringWorldTick(input: {
  characterId: string;
  taskId: string;
  contract: NpcBookStudyGoalContract;
  worldTimeHours: number;
}): Promise<ExecuteNpcBookStudyResult> {
  const character = findCharacter(input.characterId);
  const preflight = validateNpcBookStudyGoalContract(character, input.contract, getOwnedBookInstances(character), input.worldTimeHours);
  if (!preflight.ok) throw new Error(`${preflight.state}:${preflight.reason}`);
  const contract = preflight.contract;
  const commandId = `npc.book-study.command:${input.taskId}`;
  const domainEventId = createNpcTaskAttemptEventId('npc.book-study.domain', input.taskId);
  const result = await runAbilityCommand({
    commandType: 'ability.skill.learn', actorId: contract.actorCharacterId, targetId: contract.actorCharacterId,
    commandId, eventId: domainEventId, origin: 'npc:book-study',
    parameters: {
      characterId: contract.actorCharacterId, bookId: contract.bookId, abilityId: contract.abilityId,
      taskId: input.taskId, goalId: contract.goalId, bookTier: contract.bookTier,
      qualityTier: contract.qualityTier, studyHours: contract.durationHours, sourceBookConsumed: false,
    },
    mutate: () => {
      const current = findCharacter(contract.actorCharacterId);
      const currentBook = assertOwnedBook(contract.bookId, current.characterId!);
      const currentValidation = validateNpcBookStudyGoalContract(current, contract, getOwnedBookInstances(current), input.worldTimeHours);
      if (!currentValidation.ok) throw new Error(`${currentValidation.state}:${currentValidation.reason}`);
      if (currentValidation.book.id !== currentBook.id) throw new Error('NPC_BOOK_STUDY_OWNERSHIP_READBACK_MISMATCH');
      const currentSkills = normalizedSkills(current);
      const definition = resolveBookAbility(currentBook);
      assertCanonicalTechniqueBookReference(definition);
      if (definition.id !== contract.abilityId || definition.category !== contract.abilityCategory
        || definition.subCategory !== contract.abilitySubCategory || definition.bookTier !== contract.bookTier
        || definition.qualityTier !== contract.qualityTier) throw new Error('NPC_BOOK_STUDY_BOOK_DEFINITION_STALE');
      const prior = currentSkills.find(skill => skill.id === definition.id);
      if (prior?.sourceBookIds.includes(contract.bookId)) throw new Error('NPC_BOOK_STUDY_DUPLICATE_SOURCE_REJECTED');
      const abilityCandidate = toAbilityRecord({ book: currentBook, definition, existing: prior, gameTimeInHours: input.worldTimeHours, capabilityContext: buildTechniqueCapabilityContext(current) });
      const learned = registerBookTechniqueDefinition(abilityCandidate, input.worldTimeHours);
      const eligibility = validateAbilityLearning(learned, buildAbilityLearningContext(current, currentSkills, current.characterId !== useCharacterStore.getState().protagonistId));
      if (!eligibility.ok) throw new Error(eligibility.error || 'NPC_BOOK_STUDY_LEARNING_GATE_REJECTED');
      const canonicalEP = canonicalCharacterEPBaseline(current);
      const epBefore = {
        cultivation: canonicalEP.cultivationEP,
        spirit: canonicalEP.spiritEP,
        enlightenment: canonicalEP.enlightenmentEP,
      };
      if (!Object.values(epBefore).every(value => Number.isFinite(value) && value >= 0)) throw new Error('NPC_BOOK_STUDY_EP_READBACK_UNKNOWN');
      const skillsAfter = prior
        ? currentSkills.map(skill => skill.id === learned.id ? learned : skill)
        : [...currentSkills, learned];
      updateCharacterSkills(current.characterId!, skillsAfter);
      const skillReadback = findCharacter(contract.actorCharacterId);
      const readbackAbility = normalizedSkills(skillReadback).find(skill => skill.id === contract.abilityId);
      const source = readbackAbility?.learningSources?.find(row => row.kind === 'book' && row.sourceId === contract.bookId);
      if (!readbackAbility || !source || !readbackAbility.sourceBookIds.includes(contract.bookId)
        || (isTechniqueProgressionCategory(contract.abilityCategory) && (!readbackAbility.definitionId || !readbackAbility.definitionVersion
          || !useWorldStore.getState().techniqueLibrary.some(row => row.definitionId === readbackAbility.definitionId && row.definitionVersion === readbackAbility.definitionVersion)))
        || !isBookStudyAbilityReadbackValid(readbackAbility, contract, skillReadback)
        || skillReadback.combatStats.cultivationEP !== epBefore.cultivation
        || skillReadback.combatStats.spiritEP !== epBefore.spirit
        || skillReadback.combatStats.enlightenmentEP !== epBefore.enlightenment) {
        throw new Error('NPC_BOOK_STUDY_AUTHORITATIVE_READBACK_MISMATCH');
      }
      if (isTechniqueProgressionCategory(readbackAbility.category)) {
        resolveAndValidateTechniqueAbilityReference(useWorldStore.getState().techniqueLibrary || [], readbackAbility);
      }
      const agent = ensureNpcAgentProfile(skillReadback, input.worldTimeHours);
      const nextAgent = addNpcMemory(agent, {
        id: `memory:npc-book-study:${input.taskId}`, type: 'learning',
        description: `完成书籍研修《${readbackAbility.name}》（${contract.abilityCategory}/${contract.abilitySubCategory}，${readbackAbility.tier}阶）。`,
        occurredAtHours: input.worldTimeHours, relatedCharacterIds: [], importance: 55,
      });
      updateCharacterSkills(skillReadback.characterId!, normalizedSkills(skillReadback), undefined, { npcAgent: nextAgent });
      const finalReadback = findCharacter(contract.actorCharacterId);
      const finalAbility = normalizedSkills(finalReadback).find(skill => skill.id === contract.abilityId);
      const finalSource = finalAbility?.learningSources?.find(row => row.kind === 'book' && row.sourceId === contract.bookId);
      const memory = finalReadback.npcAgent?.memories?.find(row => row.id === `memory:npc-book-study:${input.taskId}`);
      if (!finalAbility || !finalSource || !finalAbility.sourceBookIds.includes(contract.bookId) || !memory
        || !isBookStudyAbilityReadbackValid(finalAbility, contract, finalReadback)
        || finalReadback.combatStats.cultivationEP !== epBefore.cultivation
        || finalReadback.combatStats.spiritEP !== epBefore.spirit
        || finalReadback.combatStats.enlightenmentEP !== epBefore.enlightenment) {
        throw new Error('NPC_BOOK_STUDY_FINAL_READBACK_MISMATCH');
      }
      appendBoundProfessionBookStudyReceipt({
        characterId: contract.actorCharacterId,
        bookItem: currentBook,
        learningSourceId: finalSource.id,
        abilityId: finalAbility.id,
        startedAtWorldHours: contract.createdAtWorldHours,
        completedAtWorldHours: input.worldTimeHours,
        studyHours: contract.durationHours,
      });
      return { ability: finalAbility, bookId: contract.bookId, learningSourceId: finalSource.id,
        cultivationEP: epBefore.cultivation, spiritEP: epBefore.spirit, enlightenmentEP: epBefore.enlightenment, domainEventId };
    },
  });
  // A cached command result skips mutate; require independent authoritative state and memory readback again.
  const finalReadback = findCharacter(contract.actorCharacterId);
  const finalAbility = normalizedSkills(finalReadback).find(skill => skill.id === contract.abilityId);
  const finalSource = finalAbility?.learningSources?.find(row => row.kind === 'book' && row.sourceId === contract.bookId);
  const finalMemory = finalReadback.npcAgent?.memories?.find(row => row.id === `memory:npc-book-study:${input.taskId}`);
  if (!finalAbility || !finalSource || !finalMemory || !finalAbility.sourceBookIds.includes(contract.bookId)
    || !isBookStudyAbilityReadbackValid(finalAbility, contract, finalReadback)
    || finalSource.id !== result.learningSourceId
    || finalReadback.combatStats.cultivationEP !== result.cultivationEP
    || finalReadback.combatStats.spiritEP !== result.spiritEP
    || finalReadback.combatStats.enlightenmentEP !== result.enlightenmentEP) throw new Error('NPC_BOOK_STUDY_POST_COMMAND_READBACK_MISMATCH');
  if (isTechniqueProgressionCategory(finalAbility.category)) {
    resolveAndValidateTechniqueAbilityReference(useWorldStore.getState().techniqueLibrary || [], finalAbility);
  }
  assertBoundProfessionBookStudyReceipt({
    characterId: contract.actorCharacterId,
    bookItem: preflight.book,
    learningSourceId: finalSource.id,
    abilityId: finalAbility.id,
  });
  return { ...result, ability: finalAbility };
}

export interface ExecuteNpcWorkShiftResult {
  actorCharacterId: string;
  shiftStartWorldHours: number;
  shiftEndWorldHours: number;
  attendedAtWorldHours: number;
  contractId: string;
  domainEventId: string;
  outcome: 'shift_attended';
}

/** Records verified presence during an active contracted shift; it never asserts production or salary settlement. */
export async function executeNpcWorkShiftDuringWorldTick(input: {
  characterId: string; contract: NpcWorkShiftContract; worldTimeHours: number;
}): Promise<ExecuteNpcWorkShiftResult> {
  const character = findCharacter(input.characterId);
  const preflight = validateNpcWorkShiftContract(character, input.contract, input.worldTimeHours);
  if (!preflight.ok) throw new Error(`${preflight.state}:${preflight.reason}`);
  const contract = preflight.contract;
  const identity = createNpcWorkShiftCommandIdentity(contract);
  const domainEventId = createNpcTaskAttemptEventId('npc.work.domain', identity.taskId);
  const execute = async () => {
    const current = findCharacter(contract.actorCharacterId);
    const currentValidation = validateNpcWorkShiftContract(current, contract, input.worldTimeHours);
    if (!currentValidation.ok) throw new Error(`${currentValidation.state}:${currentValidation.reason}`);
    const canonicalEP = canonicalCharacterEPBaseline(current);
    const before = { cultivation: canonicalEP.cultivationEP, spirit: canonicalEP.spiritEP, enlightenment: canonicalEP.enlightenmentEP, currency: current.assets?.currency };
    const timeline = ensureCharacterActivityTimeline(current, input.worldTimeHours);
    const nextTimeline = appendRecordedCharacterEvent(timeline, {
      characterId: contract.actorCharacterId, worldHour: input.worldTimeHours,
      title: `已到岗：${current.professions?.find(row => row.id === contract.professionId)?.name || '职业工作'}`,
      description: `经职业合同、关联技能资格、周排班、班次时间及角色所在地复核，确认角色在${contract.location.countryName}·${contract.location.cityName}处于工作班次。此记录仅证明该时点到岗，不代表完整班次工时、生产产出、服务交付、商品销售或工资结算。`,
      sourceRef: `npc-work-shift:${contract.contractId}`, location: contract.location,
    });
    if (nextTimeline === timeline) {
      const existing = timeline.entries.find(row => row.sourceRef === `npc-work-shift:${contract.contractId}`);
      if (!existing || existing.kind !== 'recorded_event') throw new Error('NPC_WORK_SHIFT_DUPLICATE_EVIDENCE_MISMATCH');
      // Even an idempotent evidence replay must migrate a legacy under-linked
      // spirit projection before the authoritative readback is evaluated.
      if (current.combatStats.cultivationEP !== before.cultivation || current.combatStats.spiritEP !== before.spirit
        || current.combatStats.enlightenmentEP !== before.enlightenment) {
        updateCharacterSkills(current.characterId!, normalizedSkills(current));
      }
    } else {
      updateCharacterSkills(current.characterId!, normalizedSkills(current), undefined, { activityTimeline: nextTimeline });
    }
    const readback = findCharacter(contract.actorCharacterId);
    const entry = readback.activityTimeline?.entries.find(row => row.sourceRef === `npc-work-shift:${contract.contractId}`);
    if (!entry || entry.kind !== 'recorded_event' || entry.occurredAtHours !== input.worldTimeHours
      || readback.combatStats.cultivationEP !== before.cultivation || readback.combatStats.spiritEP !== before.spirit
      || readback.combatStats.enlightenmentEP !== before.enlightenment || readback.assets?.currency !== before.currency) {
      throw new Error('NPC_WORK_SHIFT_AUTHORITATIVE_READBACK_MISMATCH');
    }
    const agent = ensureNpcAgentProfile(readback, input.worldTimeHours);
    const nextAgent = addNpcMemory(agent, {
      id: `memory:npc-work-shift:${contract.contractId}`, type: 'profession',
      description: `在${contract.location.countryName}·${contract.location.cityName}完成工作班次到岗核验；仅记录到岗，不推定产出或工资。`,
      occurredAtHours: input.worldTimeHours, relatedCharacterIds: [], importance: 45,
    });
    updateCharacterSkills(readback.characterId!, normalizedSkills(readback), undefined, { npcAgent: nextAgent });
    const finalReadback = findCharacter(contract.actorCharacterId);
    const finalEntry = finalReadback.activityTimeline?.entries.find(row => row.sourceRef === `npc-work-shift:${contract.contractId}`);
    const memory = finalReadback.npcAgent?.memories?.find(row => row.id === `memory:npc-work-shift:${contract.contractId}`);
    if (!finalEntry || !memory || finalEntry.kind !== 'recorded_event'
      || finalReadback.combatStats.cultivationEP !== before.cultivation || finalReadback.combatStats.spiritEP !== before.spirit
      || finalReadback.combatStats.enlightenmentEP !== before.enlightenment || finalReadback.assets?.currency !== before.currency) {
      throw new Error('NPC_WORK_SHIFT_FINAL_READBACK_MISMATCH');
    }

    // Employment remains independent from B-layer membership: only an explicitly
    // opted-in employer policy and one existing active membership record can receive
    // the one-shift attendance fact. This does not award service hours or wages.
    const liveCountries = useWorldStore.getState().countries || [];
    const employerRows = allWorldFactions(liveCountries).filter(row => row.id === contract.employerFactionId);
    const employerFaction = employerRows.length === 1 ? employerRows[0] : undefined;
    let membershipAttendance: ReturnType<typeof applyFactionMembershipWorkShiftAttendance> | undefined;
    if (employerFaction?.membershipPolicy?.enabled) {
      try {
        membershipAttendance = applyFactionMembershipWorkShiftAttendance({
          factionId: contract.employerFactionId,
          characterId: contract.actorCharacterId,
          contractId: contract.contractId,
          sourceReferenceId: domainEventId,
          occurredAtHours: input.worldTimeHours,
          membershipRecords: employerFaction.membershipRecords,
          policy: employerFaction.membershipPolicy,
        });
      } catch (error) {
        // A corrupt, ambiguous or incompatible optional B-layer ledger must not
        // invalidate the already-verified C-layer work attendance command.
        // Unexpected failures still abort the cross-store transaction.
        const reason = error instanceof Error ? error.message : String(error);
        if (!reason.startsWith('FACTION_MEMBERSHIP_')) throw error;
        membershipAttendance = undefined;
      }
    }
    if (membershipAttendance) {
      if (membershipAttendance.changed) {
        const nextCountries = mapWorldFactions(liveCountries, faction => faction.id === contract.employerFactionId
          ? { ...faction, membershipRecords: membershipAttendance.membershipRecords }
          : faction);
        await useWorldStore.getState()._internal_setCountries(nextCountries);
      }
      const committedEmployerRows = allWorldFactions(useWorldStore.getState().countries || [])
        .filter(row => row.id === contract.employerFactionId);
      const committedRows = (committedEmployerRows[0]?.membershipRecords || [])
        .filter(row => row.membershipId === membershipAttendance.updatedRecord.membershipId);
      if (committedEmployerRows.length !== 1 || committedRows.length !== 1
        || JSON.stringify(committedRows[0]) !== JSON.stringify(membershipAttendance.updatedRecord)
        || !committedRows[0].contributionReceipts.some(row =>
          row.receiptId === membershipAttendance.receipt.receiptId
          && row.sourceReferenceId === domainEventId)) {
        throw new Error('NPC_WORK_SHIFT_MEMBERSHIP_ATTENDANCE_READBACK_MISMATCH');
      }
    }

    // C-layer employment evidence is a separate optional projection. A verified
    // shift adds one attendance fact to this exact Profession contract only; it
    // does not add contribution points, service hours, output or payroll.
    const currentPositionCharacter = findCharacter(contract.actorCharacterId);
    const matchingPositionContracts = (currentPositionCharacter.professions || [])
      .filter(row => row.id === contract.professionId && row.employerFactionId === contract.employerFactionId
        && row.contractStatus === 'active');
    if (employerFaction?.positionPolicy?.enabled && matchingPositionContracts.length === 1) {
      try {
        const positionUpdate = applyFactionPositionWorkShiftAttendance({
          employerFactionId: contract.employerFactionId,
          characterId: contract.actorCharacterId,
          contractId: contract.contractId,
          sourceReferenceId: domainEventId,
          occurredAtHours: input.worldTimeHours,
          policy: employerFaction.positionPolicy,
          profession: matchingPositionContracts[0],
        });
        if (positionUpdate?.changed) {
          const updatedProfessions = currentPositionCharacter.professions.map(row =>
            row.id === contract.professionId ? positionUpdate.profession : row);
          updateCharacterSkills(currentPositionCharacter.characterId!, normalizedSkills(currentPositionCharacter),
            undefined, { professions: updatedProfessions });
          const committedPositionCharacter = findCharacter(contract.actorCharacterId);
          const committedPositionContracts = (committedPositionCharacter.professions || [])
            .filter(row => row.id === contract.professionId && row.employerFactionId === contract.employerFactionId);
          if (committedPositionContracts.length !== 1
            || JSON.stringify(committedPositionContracts[0]) !== JSON.stringify(positionUpdate.profession)
            || !committedPositionContracts[0].organizationPositionReceipts?.some(row =>
              row.receiptId === positionUpdate.receipt.receiptId
              && row.sourceReferenceId === domainEventId
              && row.kind === 'work-shift-attendance')) {
            throw new Error('NPC_WORK_SHIFT_POSITION_ATTENDANCE_READBACK_MISMATCH');
          }
        }
      } catch (error) {
        // An optional malformed C-layer position ledger cannot erase or roll back
        // a valid underlying C-layer employment attendance event. Other failures
        // remain transaction failures and are not swallowed.
        const reason = error instanceof Error ? error.message : String(error);
        if (!reason.startsWith('FACTION_POSITION_')) throw error;
      }
    }

    return { actorCharacterId: contract.actorCharacterId, shiftStartWorldHours: contract.shiftStartWorldHours,
      shiftEndWorldHours: contract.shiftEndWorldHours, attendedAtWorldHours: input.worldTimeHours,
      contractId: contract.contractId, domainEventId, outcome: 'shift_attended' as const };
  };
  const result = await executeAuthoritativeMutation({
    mode: 'story', commandType: 'npc.work.execute', actorId: contract.actorCharacterId, targetId: contract.actorCharacterId,
    commandId: identity.commandId, eventId: domainEventId, origin: 'npc:work-shift-attendance',
    parameters: { taskId: identity.taskId, contractId: contract.contractId, professionId: contract.professionId,
      employerFactionId: contract.employerFactionId, jobOpeningId: contract.jobOpeningId, linkedSkillId: contract.linkedSkillId,
      shiftStartWorldHours: contract.shiftStartWorldHours, shiftEndWorldHours: contract.shiftEndWorldHours,
      // The semantic command is one attendance fact per shift. The first qualifying
      // Tick timestamp is captured by the committed result/event, not the command
      // fingerprint; otherwise a later Tick in the same shift conflicts with the
      // stable commandId instead of replaying the original attendance receipt.
      outcome: 'shift_attended', snapshotFingerprint: contract.snapshotFingerprint,
      location: contract.location },
    mutate: execute,
  });
  const finalReadback = findCharacter(contract.actorCharacterId);
  const entry = finalReadback.activityTimeline?.entries.find(row => row.sourceRef === `npc-work-shift:${contract.contractId}`);
  const memory = finalReadback.npcAgent?.memories?.find(row => row.id === `memory:npc-work-shift:${contract.contractId}`);
  if (!entry || entry.kind !== 'recorded_event' || !memory) throw new Error('NPC_WORK_SHIFT_POST_COMMAND_READBACK_MISMATCH');
  return result;
}



export interface ExecuteNpcSocialEncounterResult {
  actorCharacterId: string;
  targetCharacterId: string;
  occurredAtWorldHours: number;
  commandId: string;
  outcome: 'social_encounter_recorded';
}

/**
 * Records a minimal NPC-to-NPC social encounter through the existing relationship
 * authority. It may establish the neutral "met" fact, but never invents affinity,
 * relationship labels, romance, dialogue, or a mode-specific interaction outcome.
 */
export async function executeNpcSocialEncounterDuringWorldTick(input: {
  actorCharacterId: string;
  targetCharacterId: string;
  worldTimeHours: number;
}): Promise<ExecuteNpcSocialEncounterResult> {
  if (!Number.isFinite(input.worldTimeHours) || input.worldTimeHours < 0
    || !input.actorCharacterId.trim() || !input.targetCharacterId.trim()
    || input.actorCharacterId === input.targetCharacterId) throw new Error('NPC_SOCIAL_INPUT_INVALID');
  const actor = findCharacter(input.actorCharacterId);
  const target = findCharacter(input.targetCharacterId);
  if (actor.lifeStatus !== 'alive' || target.lifeStatus !== 'alive') throw new Error('NPC_SOCIAL_PARTICIPANT_NOT_ALIVE');
  const actorLocation = resolveAdministrativeLocationRef(actor.location, useWorldStore.getState().countries);
  const targetLocation = resolveAdministrativeLocationRef(target.location, useWorldStore.getState().countries);
  if (!actorLocation || !targetLocation || actorLocation.countryId !== targetLocation.countryId || actorLocation.cityId !== targetLocation.cityId) {
    throw new Error('NPC_SOCIAL_PARTICIPANTS_NOT_IN_SAME_RESOLVED_CITY');
  }
  const characterState = useCharacterStore.getState();
  if (isRelationshipBlockedByProtagonistExclusive(actor, target, characterState.protagonistId)) {
    throw new Error('NPC_SOCIAL_PROTAGONIST_EXCLUSIVE_POLICY_BLOCKED');
  }
  const day = Math.floor(input.worldTimeHours / 24);
  const commandId = `npc.social.encounter:${actor.characterId}:${target.characterId}:${day}`;
  const eventId = `npc.social.event:${actor.characterId}:${target.characterId}:${day}`;
  const sourceRef = `npc-social:${actor.characterId}:${target.characterId}:${day}`;
  const description = `与${target.name}进行了一次社交接触；双方均在同一已解析城市，系统仅记录相识/接触事实，不自动增加好感或建立关系标签。`;

  const reverseSourceRef = `npc-social:${target.characterId}:${actor.characterId}:${day}`;
  const existingActor = actor.activityTimeline?.entries.find(row => row.sourceRef === sourceRef || row.sourceRef === reverseSourceRef);
  const existingTarget = target.activityTimeline?.entries.find(row => row.sourceRef === reverseSourceRef || row.sourceRef === sourceRef);
  if (existingActor || existingTarget) {
    if (!existingActor || !existingTarget) throw new Error('NPC_SOCIAL_EXISTING_EVENT_PAIR_MISMATCH');
    return { actorCharacterId: actor.characterId!, targetCharacterId: target.characterId!,
      occurredAtWorldHours: Math.max(existingActor.occurredAtHours, existingTarget.occurredAtHours), commandId, outcome: 'social_encounter_recorded' };
  }

  const liveActor = findCharacter(actor.characterId!);
  const liveTarget = findCharacter(target.characterId!);
  const liveCountries = useWorldStore.getState().countries;
  const liveActorLocation = resolveAdministrativeLocationRef(liveActor.location, liveCountries);
  const liveTargetLocation = resolveAdministrativeLocationRef(liveTarget.location, liveCountries);
  if (liveActor.lifeStatus !== 'alive' || liveTarget.lifeStatus !== 'alive'
    || !liveActorLocation || !liveTargetLocation
    || liveActorLocation.countryId !== actorLocation.countryId || liveActorLocation.cityId !== actorLocation.cityId
    || liveTargetLocation.countryId !== actorLocation.countryId || liveTargetLocation.cityId !== actorLocation.cityId) {
    throw new Error('NPC_SOCIAL_LOCATION_SNAPSHOT_STALE');
  }
  if (isRelationshipBlockedByProtagonistExclusive(liveActor, liveTarget, useCharacterStore.getState().protagonistId)) {
    throw new Error('NPC_SOCIAL_PROTAGONIST_EXCLUSIVE_POLICY_BLOCKED');
  }
  // Relationship authority is a separate nested command inside the existing
  // world.advance parent transaction. Its neutral met/affinity readback is checked
  // before the social event and memory command is allowed to commit.
  await markCharactersAsMet([liveActor.name, liveTarget.name]);
  const afterMeetActor = findCharacter(actor.characterId!);
  const afterMeetTarget = findCharacter(target.characterId!);
  const edge = useRelationStore.getState().getEdge(afterMeetActor.name, afterMeetTarget.name);
  const actorAffinity = (afterMeetActor.affinities || []).find(row => row.targetName === afterMeetTarget.name);
  const targetAffinity = (afterMeetTarget.affinities || []).find(row => row.targetName === afterMeetActor.name);
  if (!edge?.met || !actorAffinity || !targetAffinity) throw new Error('NPC_SOCIAL_RELATIONSHIP_READBACK_FAILED');

  const result = await executeAuthoritativeMutation({
    mode: 'story', commandType: 'npc.social.execute', actorId: actor.characterId!, targetId: target.characterId!,
    commandId, eventId, origin: 'npc:social-encounter',
    parameters: { actorCharacterId: actor.characterId, targetCharacterId: target.characterId,
      day, location: actorLocation, outcome: 'social_encounter_recorded' },
    mutate: () => {
      const currentActor = findCharacter(actor.characterId!);
      const currentTarget = findCharacter(target.characterId!);
      if (currentActor.entityVersion !== afterMeetActor.entityVersion || currentTarget.entityVersion !== afterMeetTarget.entityVersion) {
        throw new Error('NPC_SOCIAL_PARTICIPANT_VERSION_STALE');
      }
      const currentEdge = useRelationStore.getState().getEdge(currentActor.name, currentTarget.name);
      const currentActorAffinity = (currentActor.affinities || []).find(row => row.targetName === currentTarget.name);
      const currentTargetAffinity = (currentTarget.affinities || []).find(row => row.targetName === currentActor.name);
      if (!currentEdge?.met || !currentActorAffinity || !currentTargetAffinity) throw new Error('NPC_SOCIAL_RELATIONSHIP_READBACK_FAILED');

      for (const [participant, other] of [[currentActor, currentTarget], [currentTarget, currentActor]] as const) {
        const timeline = ensureCharacterActivityTimeline(participant, input.worldTimeHours);
        const nextTimeline = appendRecordedCharacterEvent(timeline, {
          characterId: participant.characterId!, worldHour: input.worldTimeHours,
          title: `与${other.name}进行社交接触`, description: `在${participant.location?.countryName || '未知区域'}·${participant.location?.cityName || '未知城市'}与${other.name}发生一次可追溯的社交接触。该记录不推定对话内容、好感变化或关系标签。`,
          sourceRef: `npc-social:${participant.characterId}:${other.characterId}:${day}`, location: participant.location,
        });
        const profile = ensureNpcAgentProfile(participant, input.worldTimeHours);
        const nextProfile = addNpcMemory(profile, {
          id: `memory:npc-social:${participant.characterId}:${other.characterId}:${day}`,
          type: 'relationship', description: `与${other.name}进行了一次社交接触；仅记录已发生接触，不推定好感变化。`,
          occurredAtHours: input.worldTimeHours, relatedCharacterIds: [other.characterId!], importance: 25,
        });
        useCharacterStore.getState()._internal_updateCharacter(participant.characterId!, {
          ...(nextTimeline !== timeline ? { activityTimeline: nextTimeline } : {}),
          ...(nextProfile !== participant.npcAgent ? { npcAgent: nextProfile } : {}),
        }, { origin: 'npc:social-encounter', parameters: { otherCharacterId: other.characterId, day } });
      }
      const finalActorInCommand = findCharacter(actor.characterId!);
      const finalTargetInCommand = findCharacter(target.characterId!);
      const actorEvent = finalActorInCommand.activityTimeline?.entries.find(row => row.sourceRef === sourceRef);
      const targetEvent = finalTargetInCommand.activityTimeline?.entries.find(row => row.sourceRef === `npc-social:${target.characterId}:${actor.characterId}:${day}`);
      const actorMemory = finalActorInCommand.npcAgent?.memories?.find(row => row.id === `memory:npc-social:${actor.characterId}:${target.characterId}:${day}`);
      const targetMemory = finalTargetInCommand.npcAgent?.memories?.find(row => row.id === `memory:npc-social:${target.characterId}:${actor.characterId}:${day}`);
      if (!actorEvent || !targetEvent || !actorMemory || !targetMemory) throw new Error('NPC_SOCIAL_FINAL_READBACK_FAILED');
      return { actorCharacterId: actor.characterId!, targetCharacterId: target.characterId!,
        occurredAtWorldHours: input.worldTimeHours, commandId, outcome: 'social_encounter_recorded' as const };
    },
  });
  const finalActor = findCharacter(actor.characterId!);
  const finalTarget = findCharacter(target.characterId!);
  if (!finalActor.activityTimeline?.entries.some(row => row.sourceRef === sourceRef)
    || !finalTarget.npcAgent?.memories?.some(row => row.id === `memory:npc-social:${target.characterId}:${actor.characterId}:${day}`)) {
    throw new Error('NPC_SOCIAL_POST_COMMAND_READBACK_FAILED');
  }
  return result;
}

function professionBookStudyReceiptIdentity(characterId: string, bookItemId: string, learningSourceId: string): {
  requestId: string; sourceEventId: string;
} {
  const source = [characterId, bookItemId, learningSourceId].join('|');
  let hash = 0xcbf29ce484222325n;
  const mask = 0xffffffffffffffffn;
  for (let index = 0; index < source.length; index += 1) {
    hash = ((hash ^ BigInt(source.charCodeAt(index))) * 0x100000001b3n) & mask;
  }
  const token = hash.toString(16).padStart(16, '0');
  return {
    requestId: 'request.book-study.' + token,
    sourceEventId: 'event.book-study.' + token,
  };
}

/**
 * A Profession Book study receipt is emitted only when the already-owned
 * physical item has an authoritative RES-06 binding. Unbound legacy books
 * retain their existing learning behavior but cannot satisfy qualification
 * evidence; a bound book must keep the same exact binding for the whole study.
 */
function appendBoundProfessionBookStudyReceipt(input: {
  characterId: string;
  bookItem: Item;
  learningSourceId: string;
  abilityId: string;
  startedAtWorldHours: number;
  completedAtWorldHours: number;
  studyHours: number;
}): string | null {
  if (input.bookItem.type !== ItemType.PROFESSION_BOOK) return null;
  const world = useWorldStore.getState();
  const bindingState = world.professionBookItemBindingState;
  if (!bindingState) return null;
  const currentBinding = resolveCurrentProfessionBookItemBindingsV1(bindingState)
    .find(row => row.itemId === input.bookItem.id);
  if (!currentBinding) return null;
  const bookLibrary = world.professionBookLibrary;
  const professionLibrary = world.professionDefinitionLibrary;
  if (!bookLibrary || !professionLibrary) {
    throw new Error('PROFESSION_BOOK_STUDY_RECEIPT_CATALOG_CONTEXT_MISSING');
  }
  const identity = professionBookStudyReceiptIdentity(
    input.characterId, input.bookItem.id, input.learningSourceId,
  );
  const ledger = world.professionBookStudyReceiptLedger || createEmptyProfessionBookStudyReceiptLedgerV1();
  const next = appendProfessionBookStudyReceiptV1(ledger, {
    expectedRevision: ledger.revision,
    requestId: identity.requestId,
    sourceEventId: identity.sourceEventId,
    characterId: input.characterId,
    actorCharacterId: input.characterId,
    bookItem: input.bookItem,
    learningSourceId: input.learningSourceId,
    abilityId: input.abilityId,
    startedAtWorldHours: input.startedAtWorldHours,
    completedAtWorldHours: input.completedAtWorldHours,
    studyHours: input.studyHours,
  }, {
    bookItemBindingState: bindingState,
    bookLibrary,
    professionLibrary,
  });
  useWorldStore.setState({ professionBookStudyReceiptLedger: next });
  const readback = useWorldStore.getState().professionBookStudyReceiptLedger;
  const errors = validateProfessionBookStudyReceiptLedgerV1(readback, {
    bookItemBindingState: bindingState, bookLibrary, professionLibrary,
  });
  if (errors.length || !readback.records.some(row =>
    row.requestId === identity.requestId && row.learningSourceId === input.learningSourceId
      && row.abilityId === input.abilityId && row.characterId === input.characterId)) {
    throw new Error('PROFESSION_BOOK_STUDY_RECEIPT_AUTHORITATIVE_READBACK_MISMATCH:' + errors.join('|'));
  }
  return identity.requestId;
}

function assertBoundProfessionBookStudyReceipt(input: {
  characterId: string; bookItem: Item; learningSourceId: string; abilityId: string;
}): void {
  if (input.bookItem.type !== ItemType.PROFESSION_BOOK) return;
  const world = useWorldStore.getState();
  const bindingState = world.professionBookItemBindingState;
  if (!bindingState || !resolveCurrentProfessionBookItemBindingsV1(bindingState)
    .some(row => row.itemId === input.bookItem.id)) return;
  const identity = professionBookStudyReceiptIdentity(
    input.characterId, input.bookItem.id, input.learningSourceId,
  );
  const receipt = world.professionBookStudyReceiptLedger?.records.find(row =>
    row.requestId === identity.requestId && row.characterId === input.characterId
      && row.learningSourceId === input.learningSourceId && row.abilityId === input.abilityId);
  if (!receipt) throw new Error('PROFESSION_BOOK_STUDY_RECEIPT_FINAL_READBACK_MISSING');
}


function initialTechniqueGrantIdentity(characterId: string, definitionId: string, definitionVersion: number): string {
  const source = characterId + '|' + definitionId + '@' + definitionVersion;
  let hash = 14695981039346656037n;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= BigInt(source.charCodeAt(index));
    hash = (hash * 1099511628211n) & 0xffffffffffffffffn;
  }
  return 'initial-technique-grant:' + hash.toString(16).padStart(16, '0');
}

function buildInitialTechniqueGrantAbility(
  character: Character, definition: TechniqueDefinitionRecord, worldTimeHours: number, grantId: string,
): AbilityRecord {
  const book = buildTechniqueDefinitionBook({
    definition, bookInstanceId: 'initial-technique-grant-book:' + grantId.slice(-16), price: 0,
  });
  const candidate = toAbilityRecord({
    book, definition: resolveBookAbility(book), gameTimeInHours: worldTimeHours,
    capabilityContext: buildTechniqueCapabilityContext(character),
  });
  const learningSource = createLearningSourceRecord({
    kind: 'initial_grant', sourceId: grantId, acquiredAtHours: worldTimeHours,
  });
  return {
    ...candidate,
    source: '初始',
    sourceBookIds: [],
    learningSources: appendLearningSource([], learningSource),
    learnedAtHours: worldTimeHours,
    tier: 1,
    proficiency: 0,
    masteryRealm: 1,
    progressionModelVersion: 2,
    potentialTier: definition.potentialTier,
    creditedUseCount: 0,
    uses: 0,
    slotIndex: null,
    lastUsedAtHours: undefined,
  };
}

/**
 * Assign one exact active library definition as a character's opening technique.
 * This is a setup-only grant (world time must still be zero), not a substitute
 * for book study, insight, faction courses or normal acquisition during play.
 */
export async function grantInitialTechniqueFromLibrary(
  characterIdentifier: string, definitionId: string, definitionVersion: number,
): Promise<AbilityRecord> {
  const character = findCharacter(characterIdentifier);
  if (!character.characterId) throw new Error('INITIAL_TECHNIQUE_CHARACTER_ID_REQUIRED');
  if (character.lifeStatus === 'deceased') throw new Error('DECEASED_CHARACTER_CANNOT_RECEIVE_INITIAL_TECHNIQUE');
  const worldTimeHours = useGameStore.getState().gameTimeInHours;
  if (worldTimeHours !== 0) throw new Error('INITIAL_TECHNIQUE_GRANT_WINDOW_CLOSED');
  const rows = useWorldStore.getState().techniqueLibrary || [];
  const definitionMatches = rows.filter(row => row.definitionId === definitionId && row.definitionVersion === definitionVersion);
  if (definitionMatches.length !== 1) throw new Error('INITIAL_TECHNIQUE_DEFINITION_NOT_FOUND_OR_AMBIGUOUS');
  const definition = definitionMatches[0];
  const definitionErrors = validateTechniqueDefinitionRecord(definition);
  if (definitionErrors.length || definition.status !== 'active' || !isTechniqueProgressionCategory(definition.category)) {
    throw new Error('INITIAL_TECHNIQUE_DEFINITION_NOT_ACTIVE_OR_UNSUPPORTED');
  }
  const grantId = initialTechniqueGrantIdentity(character.characterId, definition.definitionId, definition.definitionVersion);
  const commandResult = await runAbilityCommand({
    commandType: 'ability.skill.learn',
    actorId: character.characterId,
    targetId: character.characterId,
    origin: 'ability:initial-technique-grant',
    commandId: grantId,
    parameters: { characterId: character.characterId, definitionId: definition.definitionId,
      definitionVersion: definition.definitionVersion, acquisition: 'initial_grant' },
    mutate: () => {
      const current = findCharacter(character.characterId!);
      if (current.lifeStatus === 'deceased') throw new Error('DECEASED_CHARACTER_CANNOT_RECEIVE_INITIAL_TECHNIQUE');
      const now = useGameStore.getState().gameTimeInHours;
      if (now !== 0) throw new Error('INITIAL_TECHNIQUE_GRANT_WINDOW_CLOSED');
      const currentMatches = (useWorldStore.getState().techniqueLibrary || []).filter(row =>
        row.definitionId === definitionId && row.definitionVersion === definitionVersion);
      if (currentMatches.length !== 1) throw new Error('INITIAL_TECHNIQUE_DEFINITION_VERSION_CONFLICT');
      const currentDefinition = currentMatches[0];
      if (validateTechniqueDefinitionRecord(currentDefinition).length || currentDefinition.status !== 'active') {
        throw new Error('INITIAL_TECHNIQUE_DEFINITION_VERSION_CONFLICT');
      }
      const currentSkills = normalizedSkills(current);
      const existing = currentSkills.find(skill => skill.definitionId === definitionId
        && skill.definitionVersion === definitionVersion);
      if (existing) {
        const priorGrant = existing.learningSources?.find(source =>
          source.kind === 'initial_grant' && source.sourceId === grantId);
        if (priorGrant) return existing;
        throw new Error('INITIAL_TECHNIQUE_ALREADY_KNOWN_WITHOUT_GRANT_PROVENANCE');
      }
      if (currentSkills.some(skill => skill.id === definitionId)) {
        throw new Error('INITIAL_TECHNIQUE_ABILITY_ID_CONFLICT');
      }
      const ability = buildInitialTechniqueGrantAbility(current, currentDefinition, now, grantId);
      assertDualCultivationAccess(current, ability);
      const validation = validateAbilityLearning(
        ability, buildAbilityLearningContext(current, currentSkills,
          current.characterId !== useCharacterStore.getState().protagonistId),
      );
      if (!validation.ok) throw new Error(validation.error || 'INITIAL_TECHNIQUE_LEARNING_REQUIREMENTS_NOT_MET');
      updateCharacterSkills(current.characterId!, [...currentSkills, ability]);
      const readback = findCharacter(current.characterId!);
      const learned = normalizedSkills(readback).find(skill => skill.id === ability.id);
      const source = learned?.learningSources?.find(row => row.kind === 'initial_grant' && row.sourceId === grantId);
      if (!learned || !source || learned.source !== '初始' || learned.sourceBookIds.length !== 0
        || learned.definitionId !== definitionId || learned.definitionVersion !== definitionVersion) {
        throw new Error('INITIAL_TECHNIQUE_GRANT_READBACK_MISMATCH');
      }
      resolveAndValidateTechniqueAbilityReference(useWorldStore.getState().techniqueLibrary || [], learned);
      return learned;
    },
  });
  const finalCharacter = findCharacter(character.characterId);
  const finalAbility = normalizedSkills(finalCharacter).find(skill => skill.id === commandResult.id);
  const finalSource = finalAbility?.learningSources?.find(row =>
    row.kind === 'initial_grant' && row.sourceId === grantId);
  if (!finalAbility || !finalSource || finalAbility.definitionId !== definitionId
    || finalAbility.definitionVersion !== definitionVersion) {
    throw new Error('INITIAL_TECHNIQUE_GRANT_POST_COMMAND_READBACK_MISMATCH');
  }
  return finalAbility;
}

export async function studyAbilityBook(characterIdentifier: string, bookId: string): Promise<AbilityRecord> {
  const character = findCharacter(characterIdentifier);
  const book = assertOwnedBook(bookId, character.characterId!);
  const definition = resolveBookAbility(book);
  const skills = normalizedSkills(character);
  const existing = skills.find(skill => skill.id === definition.id);
  if (existing?.sourceBookIds.includes(book.id)) throw new Error('该角色已经研修过这本书，不能重复领取技能收益。');
  if (existing && (existing.category !== definition.category || existing.subCategory !== definition.subCategory)) {
    throw new Error('这本书的能力 ID 与角色既有掌握记录分类冲突。');
  }
  const placeholder = toAbilityRecord({ book, definition, existing, gameTimeInHours: useGameStore.getState().gameTimeInHours, capabilityContext: buildTechniqueCapabilityContext(character) });
  const validation = validateAbilityLearning(placeholder, buildAbilityLearningContext(character, skills, character.characterId !== useCharacterStore.getState().protagonistId));
  if (!validation.ok) throw new Error(validation.error || '技能学习条件不满足。');
  const studyDays = calculateBookReadingTime(character, definition.bookTier, definition.qualityTier);
  assertAliveForTimedAction(character, studyDays * 24);
  const studyStartedAtWorldHours = useGameStore.getState().gameTimeInHours;
  const result = await runAbilityCommand({
    commandType: 'ability.skill.learn', actorId: character.characterId!, targetId: character.characterId,
    origin: 'ability:book-study',
    parameters: { characterId: character.characterId, bookId, abilityId: definition.id, bookTier: definition.bookTier, studyDays, sourceBookConsumed: false },
    beforeCommit: () => advanceWorldTime(studyDays * 24),
    mutate: () => {
      const current = findCharacter(character.characterId!);
      const currentBook = assertOwnedBook(bookId, current.characterId!);
      const currentDefinition = resolveBookAbility(currentBook);
      assertCanonicalTechniqueBookReference(currentDefinition);
      if (currentDefinition.id !== definition.id || currentDefinition.category !== definition.category
        || currentDefinition.subCategory !== definition.subCategory || currentDefinition.bookTier !== definition.bookTier
        || currentDefinition.qualityTier !== definition.qualityTier) {
        throw new Error('研修期间书籍内容发生变化，请重新打开书籍详情后再研修。');
      }
      const currentSkills = normalizedSkills(current);
      const prior = currentSkills.find(skill => skill.id === currentDefinition.id);
      if (prior?.sourceBookIds.includes(bookId)) throw new Error('研修记录已存在，拒绝重复写入。');
      if (prior && (prior.category !== currentDefinition.category || prior.subCategory !== currentDefinition.subCategory)) {
        throw new Error('书籍能力 ID 与当前掌握记录冲突，已拒绝写入。');
      }
      const abilityCandidate = toAbilityRecord({ book: currentBook, definition: currentDefinition, existing: prior, gameTimeInHours: useGameStore.getState().gameTimeInHours, capabilityContext: buildTechniqueCapabilityContext(current) });
       const learnedAbility = registerBookTechniqueDefinition(abilityCandidate, useGameStore.getState().gameTimeInHours);
      const latestCheck = validateAbilityLearning(learnedAbility, buildAbilityLearningContext(current, currentSkills, current.characterId !== useCharacterStore.getState().protagonistId));
      if (!latestCheck.ok) throw new Error(latestCheck.error || '研修期间角色学习条件发生变化，拒绝授予能力。');
      const skillsAfter = prior ? currentSkills.map(skill => skill.id === learnedAbility.id ? learnedAbility : skill) : [...currentSkills, learnedAbility];
      updateCharacterSkills(current.characterId!, skillsAfter);
      const characterReadback = findCharacter(current.characterId!);
      const abilityReadback = normalizedSkills(characterReadback).find(skill => skill.id === learnedAbility.id);
      if (!abilityReadback || (isTechniqueProgressionCategory(abilityReadback.category) && !abilityReadback.definitionId)) {
        throw new Error('BOOK_TECHNIQUE_ABILITY_LIBRARY_READBACK_MISMATCH');
      }
      if (isTechniqueProgressionCategory(abilityReadback.category)) {
        resolveAndValidateTechniqueAbilityReference(useWorldStore.getState().techniqueLibrary || [], abilityReadback);
      }
      const learningSource = abilityReadback.learningSources?.find(row =>
        row.kind === 'book' && row.sourceId === bookId);
      if (!learningSource) throw new Error('BOOK_STUDY_LEARNING_SOURCE_READBACK_MISSING');
      appendBoundProfessionBookStudyReceipt({
        characterId: current.characterId!,
        bookItem: currentBook,
        learningSourceId: learningSource.id,
        abilityId: abilityReadback.id,
        startedAtWorldHours: studyStartedAtWorldHours,
        completedAtWorldHours: useGameStore.getState().gameTimeInHours,
        studyHours: studyDays * 24,
      });
      return abilityReadback;
    },
  });
  // Cached-command replay skips mutate, so independently verify the learning
  // provenance and any required bound-book receipt after the command boundary.
  const finalReadback = findCharacter(character.characterId!);
  const finalAbility = normalizedSkills(finalReadback).find(skill => skill.id === result.id);
  const finalSource = finalAbility?.learningSources?.find(row =>
    row.kind === 'book' && row.sourceId === bookId);
  if (!finalAbility || !finalSource || !finalAbility.sourceBookIds.includes(bookId)) {
    throw new Error('BOOK_STUDY_POST_COMMAND_READBACK_MISMATCH');
  }
  assertBoundProfessionBookStudyReceipt({
    characterId: character.characterId!,
    bookItem: book,
    learningSourceId: finalSource.id,
    abilityId: finalAbility.id,
  });
  return finalAbility;
}

export async function forgetAbility(characterIdentifier: string, abilityId: string): Promise<void> {
  const character = findCharacter(characterIdentifier);
  const skills = normalizedSkills(character);
  if (!skills.some(skill => skill.id === abilityId)) throw new Error('找不到要遗忘的技能。');
  await runAbilityCommand({
    commandType: 'ability.skill.forget', actorId: character.characterId!, targetId: character.characterId,
    origin: 'ability:forget', parameters: { characterId: character.characterId, abilityId },
    mutate: () => {
      const current = findCharacter(character.characterId!);
      const latestSkills = normalizedSkills(current);
      if (!latestSkills.some(skill => skill.id === abilityId)) throw new Error('提交时该技能已不存在，拒绝过期遗忘操作。');
      updateCharacterSkills(current.characterId!, latestSkills.filter(skill => skill.id !== abilityId));
    },
  });
}

export async function trainAbility(characterIdentifier: string, abilityId: string, hours = 1): Promise<AbilityRecord> {
  const character = findCharacter(characterIdentifier);
  const skills = normalizedSkills(character);
  const ability = skills.find(skill => skill.id === abilityId);
  if (!ability) throw new Error('找不到要训练的技能。');
  assertDualCultivationAccess(character, ability);
  assertAliveForTimedAction(character, hours);
  const plan = calculateAbilityTrainingProgression(ability, character, hours);
  return runAbilityCommand({
    commandType: 'ability.skill.train', actorId: character.characterId!, targetId: character.characterId,
    origin: 'ability:training', parameters: {
      characterId: character.characterId, abilityId, hours,
      tierAfter: plan.tier, proficiencyAfter: plan.proficiency,
      potentialTierAfter: plan.techniqueResult?.potentialTier,
      masteryRealmAfter: plan.techniqueResult?.masteryRealm,
      creditedUseCountAfter: plan.techniqueResult?.creditedUseCount,
      progressionModel: plan.techniqueResult ? 'technique-progression-v2' : 'legacy-skill-v1',
    },
    beforeCommit: () => advanceWorldTime(hours),
    mutate: () => {
      const current = findCharacter(character.characterId!);
      const currentSkills = normalizedSkills(current);
      const currentAbility = currentSkills.find(skill => skill.id === abilityId);
      if (!currentAbility) throw new Error('训练期间该技能已不再存在。');
      assertDualCultivationAccess(current, currentAbility);
      const currentPlan = calculateAbilityTrainingProgression(currentAbility, current, hours);
      const progression = currentPlan.techniqueResult;
      const updated: AbilityRecord = progression ? {
        ...currentPlan.ability,
        tier: progression.tier,
        potentialTier: progression.potentialTier,
        progressionModelVersion: 2,
        masteryRealm: progression.masteryRealm,
        creditedUseCount: progression.creditedUseCount,
        proficiency: progression.proficiency,
        currentEP: progression.proficiency,
        subTier: progression.subTier,
        effectProfile: {
          ...currentPlan.ability.effectProfile,
          ...createTechniqueEffectProfile({
            category: currentAbility.category, subCategory: currentAbility.subCategory,
            tier: progression.tier, qualityTier: currentAbility.qualityTier,
            proficiency: progression.proficiency,
            combatChannel: typeof currentAbility.effectProfile?.combatChannel === 'string' ? currentAbility.effectProfile.combatChannel : undefined,
            physicalRatio: typeof currentAbility.effectProfile?.physicalRatio === 'number' ? currentAbility.effectProfile.physicalRatio : undefined,
            energyRatio: typeof currentAbility.effectProfile?.energyRatio === 'number' ? currentAbility.effectProfile.energyRatio : undefined,
            techniqueEffectKind: typeof currentAbility.effectProfile?.techniqueEffectKind === 'string'
              ? currentAbility.effectProfile.techniqueEffectKind as TechniqueEffectKind : undefined,
              dualCultivation: currentAbility.dualCultivation === true,
          }),
          ...(currentAbility.category === 'secret_art' && currentAbility.subCategory === '延寿'
            && Number.isInteger(currentAbility.effectProfile?.lifespanBonusDays)
            ? { lifespanBonusDays: currentAbility.effectProfile!.lifespanBonusDays as number } : {}),
        },
      } : {
        ...currentAbility,
        tier: currentPlan.tier,
        proficiency: currentPlan.proficiency,
        currentEP: currentPlan.proficiency,
        subTier: Math.min(4, Math.floor(currentPlan.proficiency / 25) + 1),
      };
      updateCharacterSkills(current.characterId!, currentSkills.map(skill => skill.id === abilityId ? updated : skill));
      return updated;
    },
  });
}

export interface ExecuteNpcPracticeResult {
  ability: AbilityRecord;
  resultContract: NpcPracticeResultContract;
  domainEventId: string;
}

/**
 * Executes one NPC practice action inside the already-open world.advance transaction.
 * Unlike player trainAbility, this path never advances the global clock a second time.
 */
export async function executeNpcPracticeDuringWorldTick(input: {
  characterId: string;
  taskId: string;
  contract: NpcPracticeGoalContract;
  worldTimeHours: number;
}): Promise<ExecuteNpcPracticeResult> {
  const character = findCharacter(input.characterId);
  const preflight = validateNpcPracticeGoalContract(character, input.contract, input.worldTimeHours);
  if (!preflight.ok) throw new Error(preflight.reason);
  const contract = preflight.contract;
  const commandId = `npc.practice.command:${input.taskId}`;
  const domainEventId = createNpcTaskAttemptEventId('npc.practice.domain', input.taskId);
  return runAbilityCommand({
    commandType: 'ability.skill.train', actorId: contract.actorCharacterId, targetId: contract.actorCharacterId,
    commandId, eventId: domainEventId, origin: 'npc:practice',
    parameters: {
      characterId: contract.actorCharacterId, abilityId: contract.abilityId, taskId: input.taskId,
      goalId: contract.goalId, practiceSlot: contract.slot, hours: contract.practiceHours,
      expectedTierAfter: contract.expectedTierAfter, expectedProficiencyAfter: contract.expectedProficiencyAfter,
      expectedPotentialTierAfter: contract.expectedPotentialTierAfter,
      expectedMasteryRealmAfter: contract.expectedMasteryRealmAfter,
      expectedCreditedUseCountAfter: contract.expectedCreditedUseCountAfter,
      rulesetId: contract.ruleId,
    },
    mutate: () => {
      const current = findCharacter(contract.actorCharacterId);
      const currentValidation = validateNpcPracticeGoalContract(current, contract, input.worldTimeHours);
      if (!currentValidation.ok) throw new Error(currentValidation.reason);
      const currentSkills = normalizedSkills(current);
      const currentAbility = currentSkills.find(skill => skill.id === contract.abilityId);
      if (!currentAbility) throw new Error('NPC_PRACTICE_ABILITY_READBACK_UNKNOWN');
      const canonicalEP = canonicalCharacterEPBaseline(current);
      const cultivationEPBefore = canonicalEP.cultivationEP;
      const spiritEPBefore = canonicalEP.spiritEP;
      const v2 = contract.schemaVersion === 2;
      const progressionPlan = v2
        ? calculateAbilityTrainingProgression(currentAbility, current, contract.practiceHours)
        : undefined;
      const legacyPlan = v2
        ? undefined
        : addTrainingProficiency(currentAbility, contract.practiceHours, current.combatStats.cultivationLevel.tier);
      const tierAfter = progressionPlan?.tier ?? legacyPlan!.tier;
      const proficiencyAfter = progressionPlan?.proficiency ?? legacyPlan!.proficiency;
      const techniqueResult = progressionPlan?.techniqueResult;
      if (tierAfter !== contract.expectedTierAfter || proficiencyAfter !== contract.expectedProficiencyAfter
        || (v2 && (!techniqueResult
          || techniqueResult.potentialTier !== contract.expectedPotentialTierAfter
          || techniqueResult.masteryRealm !== contract.expectedMasteryRealmAfter
          || techniqueResult.creditedUseCount !== contract.expectedCreditedUseCountAfter))) {
        throw new Error('NPC_PRACTICE_RESULT_CONTRACT_MISMATCH');
      }
      const updated: AbilityRecord = techniqueResult && progressionPlan ? {
        ...progressionPlan.ability,
        tier: techniqueResult.tier,
        potentialTier: techniqueResult.potentialTier,
        progressionModelVersion: 2,
        masteryRealm: techniqueResult.masteryRealm,
        creditedUseCount: techniqueResult.creditedUseCount,
        proficiency: techniqueResult.proficiency,
        currentEP: techniqueResult.proficiency,
        subTier: techniqueResult.subTier,
        effectProfile: {
          ...progressionPlan.ability.effectProfile,
          ...createTechniqueEffectProfile({
            category: currentAbility.category, subCategory: currentAbility.subCategory,
            tier: techniqueResult.tier, qualityTier: currentAbility.qualityTier,
            proficiency: techniqueResult.proficiency,
            combatChannel: typeof currentAbility.effectProfile?.combatChannel === 'string' ? currentAbility.effectProfile.combatChannel : undefined,
            physicalRatio: typeof currentAbility.effectProfile?.physicalRatio === 'number' ? currentAbility.effectProfile.physicalRatio : undefined,
            energyRatio: typeof currentAbility.effectProfile?.energyRatio === 'number' ? currentAbility.effectProfile.energyRatio : undefined,
            techniqueEffectKind: typeof currentAbility.effectProfile?.techniqueEffectKind === 'string'
              ? currentAbility.effectProfile.techniqueEffectKind as TechniqueEffectKind : undefined,
              dualCultivation: currentAbility.dualCultivation === true,
          }),
        },
      } : {
        ...currentAbility, tier: tierAfter, proficiency: proficiencyAfter, currentEP: proficiencyAfter,
        subTier: Math.min(4, Math.floor(proficiencyAfter / 25) + 1),
        effectProfile: {
          ...currentAbility.effectProfile,
          ...createTechniqueEffectProfile({
            category: currentAbility.category, subCategory: currentAbility.subCategory,
            tier: tierAfter, qualityTier: currentAbility.qualityTier, proficiency: proficiencyAfter,
            combatChannel: typeof currentAbility.effectProfile?.combatChannel === 'string' ? currentAbility.effectProfile.combatChannel : undefined,
            physicalRatio: typeof currentAbility.effectProfile?.physicalRatio === 'number' ? currentAbility.effectProfile.physicalRatio : undefined,
            energyRatio: typeof currentAbility.effectProfile?.energyRatio === 'number' ? currentAbility.effectProfile.energyRatio : undefined,
            techniqueEffectKind: typeof currentAbility.effectProfile?.techniqueEffectKind === 'string'
              ? currentAbility.effectProfile.techniqueEffectKind as TechniqueEffectKind : undefined,
              dualCultivation: currentAbility.dualCultivation === true,
          }),
        },
      };
      const activeMethodPatch = contract.activationRequired
        ? (contract.slot === 'cultivation' ? { activeCultivationMethodId: contract.abilityId } : { activeSpiritMethodId: contract.abilityId })
        : {};
      updateCharacterSkills(current.characterId!, currentSkills.map(skill => skill.id === contract.abilityId ? updated : skill), undefined, activeMethodPatch);

      // Independent authoritative readback must succeed before procedural memory is written.
      const skillReadback = findCharacter(contract.actorCharacterId);
      const readbackAbility = normalizedSkills(skillReadback).find(skill => skill.id === contract.abilityId);
      const activeMethodReadback = contract.slot === 'cultivation' ? skillReadback.activeCultivationMethodId : skillReadback.activeSpiritMethodId;
      if (!readbackAbility || activeMethodReadback !== contract.abilityId || readbackAbility.tier !== tierAfter || readbackAbility.proficiency !== proficiencyAfter
        || (v2 && (readbackAbility.progressionModelVersion !== 2
          || readbackAbility.potentialTier !== contract.expectedPotentialTierAfter
          || readbackAbility.masteryRealm !== contract.expectedMasteryRealmAfter
          || readbackAbility.creditedUseCount !== contract.expectedCreditedUseCountAfter))
        || skillReadback.combatStats.cultivationEP !== cultivationEPBefore
        || skillReadback.combatStats.spiritEP !== spiritEPBefore) {
        throw new Error('NPC_PRACTICE_AUTHORITATIVE_READBACK_MISMATCH');
      }
      const resultContractCharacter = { ...current, combatStats: { ...current.combatStats, cultivationEP: cultivationEPBefore, spiritEP: spiritEPBefore } };
      const resultContract = buildNpcPracticeResultContract({ taskId: input.taskId, character: resultContractCharacter,
        before: currentAbility, after: readbackAbility, slot: contract.slot, worldTimeHours: input.worldTimeHours });
      const agent = ensureNpcAgentProfile(skillReadback, input.worldTimeHours);
      const nextAgent = addNpcMemory(agent, {
        id: `memory:npc-practice:${input.taskId}`, type: 'learning',
        description: `${contract.activationRequired ? '选定并' : ''}${contract.slot === 'cultivation' ? '心法' : '精神功法'}修炼完成：${readbackAbility.name}熟练度 ${proficiencyAfter}，运行等阶 ${tierAfter}${readbackAbility.potentialTier ? `（潜力等阶 ${readbackAbility.potentialTier}）` : ''}。`,
        occurredAtHours: input.worldTimeHours, relatedCharacterIds: [], importance: 50,
      });
      updateCharacterSkills(skillReadback.characterId!, normalizedSkills(skillReadback), undefined, { npcAgent: nextAgent });
      const finalReadback = findCharacter(contract.actorCharacterId);
      const finalAbility = normalizedSkills(finalReadback).find(skill => skill.id === contract.abilityId);
      const memory = finalReadback.npcAgent?.memories?.find(row => row.id === `memory:npc-practice:${input.taskId}`);
      const finalActiveMethodId = contract.slot === 'cultivation' ? finalReadback.activeCultivationMethodId : finalReadback.activeSpiritMethodId;
      if (!finalAbility || finalActiveMethodId !== contract.abilityId || finalAbility.tier !== tierAfter || finalAbility.proficiency !== proficiencyAfter
        || (v2 && (finalAbility.progressionModelVersion !== 2 || finalAbility.potentialTier !== contract.expectedPotentialTierAfter
          || finalAbility.masteryRealm !== contract.expectedMasteryRealmAfter || finalAbility.creditedUseCount !== contract.expectedCreditedUseCountAfter))
        || !memory || finalReadback.combatStats.cultivationEP !== cultivationEPBefore
        || finalReadback.combatStats.spiritEP !== spiritEPBefore) {
        throw new Error('NPC_PRACTICE_FINAL_READBACK_MISMATCH');
      }
      return { ability: finalAbility, resultContract: {
        ...resultContract, cultivationEPAfter: finalReadback.combatStats.cultivationEP,
        spiritEPAfter: finalReadback.combatStats.spiritEP,
      }, domainEventId };
    },
  });
}

export async function setActivePracticeMethod(characterIdentifier: string, slot: 'cultivation' | 'spirit' | 'defense' | 'movement', abilityId: string | null): Promise<void> {
  const character = findCharacter(characterIdentifier);
  const skills = normalizedSkills(character);
  const fields = { cultivation: 'activeCultivationMethodId', spirit: 'activeSpiritMethodId', defense: 'activeDefenseTechniqueId', movement: 'activeMovementTechniqueId' } as const;
  if (abilityId !== null) {
    const ability = skills.find(row => row.id === abilityId);
    if (!ability || techniqueRuntimeSlotForAbility(ability as unknown as Record<string, unknown>) !== slot) throw new Error('所选功法与运行位置不匹配。');
    assertDualCultivationAccess(character, ability);
    if (character.lifeStatus === 'deceased') throw new Error('已故角色不能切换运行功法。');
  }
  const field = fields[slot];
  await runAbilityCommand({
    commandType: 'ability.skill.activate', actorId: character.characterId!, targetId: character.characterId,
    origin: 'ability:practice-method', parameters: { characterId: character.characterId, slot, abilityId },
    mutate: () => {
      const current = findCharacter(character.characterId!);
      const currentSkills = normalizedSkills(current);
      if (abilityId !== null) {
        const currentAbility = currentSkills.find(row => row.id === abilityId);
        if (!currentAbility || techniqueRuntimeSlotForAbility(currentAbility as unknown as Record<string, unknown>) !== slot) throw new Error('提交时功法已变化或不再符合运行位置。');
        assertDualCultivationAccess(current, currentAbility);
      }
      updateCharacterSkills(current.characterId!, currentSkills, undefined, { [field]: abilityId || undefined } as Partial<Character>);
      const readback = findCharacter(current.characterId!);
      if ((readback as any)[field] !== (abilityId || undefined)) throw new Error('运行功法回读不一致。');
    },
  });
}

export async function setTechniqueLoadoutEquipped(
  characterIdentifier: string,
  abilityId: string,
  equipped: boolean,
): Promise<void> {
  const character = findCharacter(characterIdentifier);
  if (character.lifeStatus === 'deceased') throw new Error('已故角色不能切换功法装备。');
  const skills = normalizedSkills(character);
  const ability = skills.find(row => row.id === abilityId);
  const slot = ability ? techniqueLoadoutSlotForAbility(ability as unknown as Record<string, unknown>) : null;
  if (!ability || !slot) throw new Error('该能力不属于可装备的杀法、身法、防御、辅修功法或秘术类别。');
  if (equipped) assertDualCultivationAccess(character, ability);
  const commandType: GameCommandType = 'ability.skill.activate';
  await runAbilityCommand({
    commandType, actorId: character.characterId!, targetId: character.characterId,
    origin: 'ability:technique-loadout', parameters: { characterId: character.characterId, abilityId, slot, equipped },
    mutate: () => {
      const current = findCharacter(character.characterId!);
      const currentSkills = normalizedSkills(current);
      const currentAbility = currentSkills.find(row => row.id === abilityId);
      if (!currentAbility || techniqueLoadoutSlotForAbility(currentAbility as unknown as Record<string, unknown>) !== slot) {
        throw new Error('提交时功法已变化或不再符合装备类别。');
      }
      if (equipped) assertDualCultivationAccess(current, currentAbility);
      const loadout = normalizeTechniqueLoadout(current.activeTechniqueLoadout, currentSkills, {
        activeCultivationMethodId: current.activeCultivationMethodId,
        activeDefenseTechniqueId: current.activeDefenseTechniqueId,
        activeMovementTechniqueId: current.activeMovementTechniqueId,
      });
      const next = { ...loadout, [slot]: [...loadout[slot]] };
      const present = next[slot].includes(abilityId);
      if (equipped && !present) next[slot].push(abilityId);
      if (!equipped && present) next[slot] = next[slot].filter(id => id !== abilityId);
      const errors = validateTechniqueLoadout(next, currentSkills, current.combatStats.enlightenment?.tier, equipped);
      if (errors.length) throw new Error(errors[0]);
      updateCharacterSkills(current.characterId!, currentSkills, undefined, { activeTechniqueLoadout: next });
      const readback = findCharacter(current.characterId!);
      const actual = readback.activeTechniqueLoadout?.[slot] || [];
      if (actual.includes(abilityId) !== equipped) throw new Error('功法装备状态回读不一致。');
    },
  });
}

export async function setCombatSkillSlot(characterIdentifier: string, abilityId: string, slotIndex: number | null): Promise<void> {
  const character = findCharacter(characterIdentifier);
  const skills = normalizedSkills(character);
  const validation = validateAbilitySlot(skills, abilityId, slotIndex);
  if (!validation.ok) throw new Error(validation.error || '技能栏位配置无效。');
  const ability = skills.find(skill => skill.id === abilityId);
  if (slotIndex !== null && ability) assertDualCultivationAccess(character, ability);
  await runAbilityCommand({
    commandType: 'ability.skill.activate', actorId: character.characterId!, targetId: character.characterId,
    origin: 'ability:skill-slot', parameters: { characterId: character.characterId, abilityId, slotIndex },
    mutate: () => {
      const current = findCharacter(character.characterId!);
      const latestSkills = normalizedSkills(current);
      const latestValidation = validateAbilitySlot(latestSkills, abilityId, slotIndex);
      if (!latestValidation.ok) throw new Error(latestValidation.error || '提交时技能栏位条件已变化。');
      const latestAbility = latestSkills.find(skill => skill.id === abilityId);
      if (slotIndex !== null && latestAbility) assertDualCultivationAccess(current, latestAbility);
      updateCharacterSkills(current.characterId!, latestSkills.map(skill => skill.id === abilityId ? { ...skill, slotIndex } : skill));
    },
  });
}

export async function useAbility(characterIdentifier: string, abilityId: string): Promise<{ energySpent: number; remainingEnergy: number; effectProfile: AbilityRecord['effectProfile'] }> {
  const character = findCharacter(characterIdentifier);
  if (character.lifeStatus === 'deceased') throw new Error('已故角色不能施展或执行能力。');
  const skills = normalizedSkills(character);
  const ability = skills.find(skill => skill.id === abilityId);
  if (!ability) throw new Error('找不到要施展的技能。');
  assertDualCultivationAccess(character, ability);
  assertGenericAbilityUseAllowed(ability);
  const resources = (character.combatResources || {}) as NonNullable<Character['combatResources']> & { currentSkillEnergy?: number; skillEnergyMax?: number };
  const maxEnergy = Number.isFinite(resources.skillEnergyMax) ? resources.skillEnergyMax! : 10;
  const currentEnergy = Number.isFinite(resources.currentSkillEnergy) ? resources.currentSkillEnergy! : maxEnergy;
  const now = useGameStore.getState().gameTimeInHours;
  const validation = validateAbilityUse({ ability, currentEnergy, nowHours: now });
  if (!validation.ok) throw new Error(validation.error || '技能当前不可施展。');
  const remainingEnergy = currentEnergy - ability.resourceCost;
  return runAbilityCommand({
    commandType: 'ability.skill.use', actorId: character.characterId!, targetId: character.characterId,
    origin: 'ability:use', parameters: { characterId: character.characterId, abilityId, resourceCost: ability.resourceCost, remainingEnergy },
    mutate: () => {
      const refreshed = findCharacter(character.characterId!);
      const currentSkills = normalizedSkills(refreshed);
      const current = currentSkills.find(skill => skill.id === abilityId);
      if (!current) throw new Error('该能力已不存在。');
      assertDualCultivationAccess(refreshed, current);
      assertGenericAbilityUseAllowed(current);
      const currentResources = (refreshed.combatResources || {}) as NonNullable<Character['combatResources']> & { currentSkillEnergy?: number; skillEnergyMax?: number };
      const energy = Number.isFinite(currentResources.currentSkillEnergy) ? currentResources.currentSkillEnergy! : (currentResources.skillEnergyMax || 10);
      const currentValidation = validateAbilityUse({ ability: current, currentEnergy: energy, nowHours: useGameStore.getState().gameTimeInHours });
      if (!currentValidation.ok) throw new Error(currentValidation.error || '技能当前不可施展。');
      const after = energy - current.resourceCost;
      const updated = { ...current, lastUsedAtHours: useGameStore.getState().gameTimeInHours, uses: current.uses + 1 };
      const characterPatch: Partial<Character> = {};
      if (current.category === 'secret_art' && current.subCategory === '延寿') {
        const bonusDays = Number(current.effectProfile?.lifespanBonusDays);
        if (current.uses > 0) throw new Error('延寿绝学为一次性效果，已使用过的能力不能重复延寿。');
        if (!Number.isFinite(bonusDays) || bonusDays <= 0 || bonusDays > 36_500) throw new Error('延寿绝学缺少有效的延寿参数，已拒绝执行。');
        const alreadyGranted = Number.isFinite(refreshed.lifespanBonusDays) ? Math.max(0, refreshed.lifespanBonusDays || 0) : 0;
        characterPatch.lifespanBonusDays = Math.min(365_000, alreadyGranted + bonusDays);
      }
      updateCharacterSkills(refreshed.characterId!, currentSkills.map(skill => skill.id === abilityId ? updated : skill), { currentSkillEnergy: after }, characterPatch);
      return { energySpent: current.resourceCost, remainingEnergy: after, effectProfile: current.effectProfile };
    },
  });
}

export async function teachAbility(teacherIdentifier: string, recipientIdentifier: string, abilityId: string): Promise<void> {
  const teacher = findCharacter(teacherIdentifier);
  const recipient = findCharacter(recipientIdentifier);
  if (teacher.characterId === recipient.characterId) throw new Error('不能向自己传授技能。');
  if (teacher.lifeStatus === 'deceased' || recipient.lifeStatus === 'deceased') throw new Error('已故角色不能参与技能传授。');
  const teacherSkills = normalizedSkills(teacher);
  const ability = teacherSkills.find(skill => skill.id === abilityId);
  if (!ability) throw new Error('传授者尚未掌握该技能。');
  // Reject use of a female-only ability by an ineligible teaching actor,
  // including legacy/imported records that bypassed the learning boundary.
  assertDualCultivationAccess(teacher, ability);
  const relationStore = useRelationStore.getState();
  const relationship = relationStore.getEdge(teacher.name, recipient.name);
  const spouseOrPartner = !!relationship?.tags.some(tag => /夫妻|配偶|伴侣|情人|男友|女友/u.test(tag));
  const directedAffinity = getDirectedAffinity(teacher.name, recipient.name);
  if (!spouseOrPartner && directedAffinity < 60) {
    throw new Error(`传授关系不足：授课者对接收者的好感度需达到 60，或双方已有配偶/伴侣关系（当前 ${directedAffinity}）。`);
  }
  const recipientSkills = normalizedSkills(recipient);
  if (recipientSkills.some(skill => skill.id === abilityId)) throw new Error('接收者已经掌握该技能。');
  const learningCheck = validateAbilityLearning(ability, buildAbilityLearningContext(recipient, recipientSkills, recipient.characterId !== useCharacterStore.getState().protagonistId));
  if (!learningCheck.ok) throw new Error(learningCheck.error || '接收者不满足传授条件。');
  const teachHours = Math.max(1, Math.min(24, ability.tier));
  assertAliveForTimedAction(teacher, teachHours);
  assertAliveForTimedAction(recipient, teachHours);
  await runAbilityCommand({
    commandType: 'ability.skill.teach', actorId: teacher.characterId!, targetId: recipient.characterId,
    origin: 'ability:teach', parameters: { teacherCharacterId: teacher.characterId, recipientCharacterId: recipient.characterId, abilityId, timeCostHours: teachHours, sourceBookConsumed: false },
    beforeCommit: () => advanceWorldTime(teachHours),
    mutate: () => {
      const currentTeacher = findCharacter(teacher.characterId!);
      const target = findCharacter(recipient.characterId!);
      if (currentTeacher.lifeStatus === 'deceased' || target.lifeStatus === 'deceased') throw new Error('传授期间参与者已死亡，拒绝授予能力。');
      const latestTeacherSkills = normalizedSkills(currentTeacher);
      const latestAbility = latestTeacherSkills.find(skill => skill.id === abilityId);
      if (!latestAbility) throw new Error('传授期间授课者已不再掌握该能力。');
      assertDualCultivationAccess(currentTeacher, latestAbility);
      const currentRelationship = useRelationStore.getState().getEdge(currentTeacher.name, target.name);
      const currentSpouseOrPartner = !!currentRelationship?.tags.some(tag => /夫妻|配偶|伴侣|情人|男友|女友/u.test(tag));
      const currentAffinity = getDirectedAffinity(currentTeacher.name, target.name);
      if (!currentSpouseOrPartner && currentAffinity < 60) throw new Error('传授期间双方关系条件已不满足，拒绝授予能力。');
      const updatedSkills = normalizedSkills(target);
      if (updatedSkills.some(skill => skill.id === abilityId)) throw new Error('传授期间接收者已掌握该技能。');
      const latestCheck = validateAbilityLearning(latestAbility, buildAbilityLearningContext(target, updatedSkills, target.characterId !== useCharacterStore.getState().protagonistId));
      if (!latestCheck.ok) throw new Error(latestCheck.error || '接收者学习条件已变化，拒绝授予能力。');
      const learnedAtHours = useGameStore.getState().gameTimeInHours;
      const learned = { ...latestAbility, source: '传授' as const, learnedAtHours, slotIndex: null,
        taughtByCharacterId: currentTeacher.characterId,
        learningSources: appendLearningSource(latestAbility.learningSources,
          createLearningSourceRecord({ kind: 'mentor', sourceId: abilityId, acquiredAtHours: learnedAtHours, actorCharacterId: currentTeacher.characterId! })) };
      updateCharacterSkills(target.characterId!, [...updatedSkills, learned]);
    },
  });
}
