import type { Character } from '../types';
import { normalizeAbilityList, type AbilityRecord } from './abilityCatalog';
import { ABILITY_CATEGORY_CATALOG, type AbilityCategory, type AbilityDamageMode, type ElementalAffinity } from './abilityCatalog';
import { MIN_ITEM_RARITY_TIER } from './numericRulePack';
import { isFemaleGenderLabel } from './genderRules';
import type { TechniqueEffectKind } from './techniqueRules';
import type { TechniqueEffectMode, TechniqueEffectScope } from './techniqueTemplateRules';

export const NPC_INSIGHT_TASK_TYPE = 'npc.insight.execute' as const;
export const NPC_INSIGHT_RULESET_V1 = Object.freeze({
  id: 'npc-insight-v1', version: 1, hoursPerTier: 24, maxActionsPerTick: 8,
} as const);

export interface NpcInsightCandidate {
  category: 'technique' | 'spirit_technique' | 'secret_art';
  subCategory: string;
  tier: number;
  qualityTier: number;
  durationHours: number;
  techniqueEffectKind?: TechniqueEffectKind;
  damageMode?: AbilityDamageMode;
  elementalAffinity?: ElementalAffinity[];
  femaleOnly?: boolean;
  dualCultivation?: boolean;
  femaleNpcOnly?: boolean;
  effectMode?: TechniqueEffectMode;
  effectScope?: TechniqueEffectScope;
}
export type NpcInsightValidationState = 'VALID' | 'FALSE' | 'UNKNOWN' | 'CONFLICT';

/** Same identity relation used by both candidate resolution and execution duplicate guards. */
export function matchesNpcInsightCandidate(
  skill: Pick<AbilityRecord, 'category' | 'subCategory' | 'damageMode' | 'elementalAffinity' | 'effectProfile'>,
  candidate: Pick<NpcInsightCandidate, 'category' | 'subCategory' | 'techniqueEffectKind' | 'damageMode' | 'elementalAffinity'>,
): boolean {
  if (skill.category !== candidate.category || skill.subCategory !== candidate.subCategory) return false;
  if (candidate.category === 'technique' && candidate.subCategory === '辅助功法') {
    return (skill.effectProfile?.techniqueEffectKind || 'amplification') === (candidate.techniqueEffectKind || 'amplification');
  }
  if (candidate.category === 'technique' && candidate.subCategory === '杀法') {
    const skillAffinity = [...new Set(skill.elementalAffinity || [])].sort();
    const candidateAffinity = [...new Set(candidate.elementalAffinity || [])].sort();
    return skill.damageMode === candidate.damageMode && JSON.stringify(skillAffinity) === JSON.stringify(candidateAffinity);
  }
  return true;
}

export interface NpcInsightGoalContract {
  schemaVersion: 1;
  ruleId: typeof NPC_INSIGHT_RULESET_V1.id;
  contractId: string;
  actorCharacterId: string;
  goalId: string;
  category: NpcInsightCandidate['category'];
  subCategory: string;
  tier: number;
  qualityTier: number;
  durationHours: number;
  createdAtWorldHours: number;
  dueAtWorldHours: number;
  cultivationTierAtPlanning: number;
  enlightenmentTierAtPlanning: number;
  /** Required for spirit-technique insight because its runtime ceiling uses spirit rank. */
  spiritTierAtPlanning?: number;
  abilityId: string;
  techniqueEffectKind?: TechniqueEffectKind;
  damageMode?: AbilityDamageMode;
  elementalAffinity?: ElementalAffinity[];
  femaleOnly?: boolean;
  dualCultivation?: boolean;
  femaleNpcOnly?: boolean;
  effectMode?: TechniqueEffectMode;
  effectScope?: TechniqueEffectScope;
}

function validNonNegativeInt(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}
function hash(value: string): string {
  let left = 0x811c9dc5, right = 0x9e3779b9;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    left = Math.imul(left ^ code, 0x01000193) >>> 0;
    right = Math.imul(right ^ (code + index), 0x85ebca6b) >>> 0;
  }
  return `${left.toString(16).padStart(8, '0')}${right.toString(16).padStart(8, '0')}`;
}
function candidateIdentitySuffix(candidate: Partial<NpcInsightCandidate>): string {
  // Preserve historical IDs for candidates with no explicit category metadata.
  const hasCombatExtension = !!candidate.techniqueEffectKind || !!candidate.damageMode || !!candidate.elementalAffinity?.length;
  const combatSuffix = hasCombatExtension
    ? `|${candidate.techniqueEffectKind || ''}|${candidate.damageMode || ''}|${(candidate.elementalAffinity || []).join(',')}` : '';
  const hasTemplateExtension = candidate.femaleOnly === true || candidate.dualCultivation === true
    || candidate.femaleNpcOnly === true || candidate.effectMode !== undefined || candidate.effectScope !== undefined;
  const templateSuffix = hasTemplateExtension
    ? `|female:${candidate.femaleOnly === true ? 1 : 0}|dual:${candidate.dualCultivation === true ? 1 : 0}|femaleNpc:${candidate.femaleNpcOnly === true ? 1 : 0}|mode:${candidate.effectMode || ''}|scope:${candidate.effectScope || ''}`
    : '';
  return combatSuffix + templateSuffix;
}
function identityForContract(
  value: Pick<NpcInsightGoalContract, 'actorCharacterId' | 'goalId' | 'createdAtWorldHours' | 'category' | 'subCategory' | 'tier' | 'qualityTier'>
    & Partial<Pick<NpcInsightGoalContract, 'spiritTierAtPlanning'>> & Partial<NpcInsightCandidate>,
): string {
  const spiritSnapshot = value.spiritTierAtPlanning === undefined ? '' : `|spirit:${value.spiritTierAtPlanning}`;
  return `${value.actorCharacterId}|${value.goalId}|${value.createdAtWorldHours}|${value.category}|${value.subCategory}|${value.tier}|${value.qualityTier}${candidateIdentitySuffix(value)}${spiritSnapshot}`;
}

export function npcInsightGoalId(actorCharacterId: string, candidate: Pick<NpcInsightCandidate, 'category' | 'subCategory'> & Partial<NpcInsightCandidate>): string {
  if (!actorCharacterId.trim()) throw new Error('NPC_INSIGHT_ACTOR_ID_INVALID');
  return `goal:npc-insight:${hash(`${actorCharacterId}|${candidate.category}|${candidate.subCategory}${candidateIdentitySuffix(candidate)}`)}`;
}

/**
 * Deterministic NPC insight sequence. It uses only categories with current
 * authoritative runtime consumers. Unsupported perception/utility stubs are
 * intentionally excluded rather than emitted as empty abilities.
 */
export function resolveNpcInsightCandidate(character: Character, config: { checkRemainingLifespan?: boolean } = {}): NpcInsightCandidate | null {
  if (!character.characterId || character.lifeStatus !== 'alive') return null;
  const cultivationTier = character.combatStats?.cultivationLevel?.tier;
  const enlightenmentTier = character.combatStats?.enlightenment?.tier;
  const spiritTier = character.combatStats?.spirit?.tier;
  const enlightenmentAptitudeTier = character.combatStats?.enlightenmentAptitude?.tier;
  if (!validNonNegativeInt(cultivationTier) || cultivationTier < 1
    || !validNonNegativeInt(enlightenmentTier) || enlightenmentTier < 1
    || !Number.isInteger(enlightenmentAptitudeTier) || Number(enlightenmentAptitudeTier) < 1) return null;

  const skills = normalizeAbilityList(character.skills as unknown[], 0);
  const has = (candidate: NpcInsightCandidate) => skills.some(skill => matchesNpcInsightCandidate(skill, candidate));
  const femaleNpc = isFemaleGenderLabel(character.gender);
  const currentTier = Math.min(cultivationTier, enlightenmentTier);
  const spiritPotentialTier = validNonNegativeInt(spiritTier)
    ? Math.min(currentTier, spiritTier) : 0;
  const elementRows = [
    ['金', 'goldAffinityAptitude'], ['木', 'woodAffinityAptitude'], ['水', 'waterAffinityAptitude'],
    ['火', 'fireAffinityAptitude'], ['土', 'earthAffinityAptitude'], ['风', 'windAffinityAptitude'], ['雷', 'thunderAffinityAptitude'],
  ] as const;
  const elementalAptitude = character.combatStats as unknown as Record<string, unknown>;
  const bestElement = elementRows.map(([element, key], index) => ({ element, index, tier: Number((elementalAptitude[key] as { tier?: unknown } | undefined)?.tier) || 0 }))
    .filter(row => row.tier >= 2)
    .sort((left, right) => right.tier - left.tier || left.index - right.index)[0]?.element;
  const mainHeartCandidate: NpcInsightCandidate = femaleNpc
    ? {
      category: 'technique', subCategory: '主修心法', tier: 0,
      qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0,
      femaleOnly: true, dualCultivation: true, femaleNpcOnly: true,
      effectMode: 'state', effectScope: 'cultivation',
    }
    : { category: 'technique', subCategory: '主修心法', tier: 0,
      qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0, effectMode: 'state', effectScope: 'cultivation' };
  const options: NpcInsightCandidate[] = [
    mainHeartCandidate,
    { category: 'spirit_technique', subCategory: '精神修炼', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 },
    { category: 'technique', subCategory: '杀法', damageMode: 'physical', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 },
    ...(bestElement ? [{ category: 'technique' as const, subCategory: '杀法', damageMode: 'energy' as const, elementalAffinity: [bestElement], tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 }] : []),
    { category: 'technique', subCategory: '杀法', damageMode: 'energy', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 },
    { category: 'spirit_technique', subCategory: '精神攻击', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 },
    { category: 'technique', subCategory: '身法', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 },
    { category: 'technique', subCategory: '防御', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 },
    { category: 'spirit_technique', subCategory: '精神防御', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 },
    { category: 'spirit_technique', subCategory: '元素能量防御', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 },
    { category: 'technique', subCategory: '辅助功法', techniqueEffectKind: 'amplification', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 },
    { category: 'technique', subCategory: '辅助功法', techniqueEffectKind: 'escape', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 },
    { category: 'technique', subCategory: '辅助功法', techniqueEffectKind: 'longevity', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 },
    ...(femaleNpc ? [{ category: 'technique' as const, subCategory: '辅助功法', techniqueEffectKind: 'dualCultivation' as const, tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 }] : []),
    { category: 'technique', subCategory: '辅助功法', techniqueEffectKind: 'enlightenment', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 },
    { category: 'secret_art', subCategory: '增幅秘术', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 },
    { category: 'secret_art', subCategory: '遁法秘术', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 },
    { category: 'secret_art', subCategory: '延寿', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 },
    { category: 'secret_art', subCategory: '悟性秘术', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 },
    ...(femaleNpc ? [{ category: 'secret_art' as const, subCategory: '双修', tier: 0, qualityTier: MIN_ITEM_RARITY_TIER, durationHours: 0 }] : []),
    ...(currentTier >= 7 ? [
      { category: 'secret_art' as const, subCategory: '增强资质', tier: 0, qualityTier: 4, durationHours: 0 },
      { category: 'secret_art' as const, subCategory: '爆发绝招', tier: 0, qualityTier: 4, durationHours: 0 },
    ] : []),
  ];

  for (const option of options) {
    if (has(option)) continue;
    const category = ABILITY_CATEGORY_CATALOG.find(row => row.id === option.category);
    if (!category || !category.subCategories.includes(option.subCategory)) continue;
    const candidateCeiling = option.category === 'spirit_technique' ? spiritPotentialTier : currentTier;
    const tier = Math.min(candidateCeiling, category.maxTier);
    if (!Number.isInteger(tier) || tier < 1 || (['增强资质', '爆发绝招'].includes(option.subCategory) && tier < 7)) continue;
    const qualityTier = option.qualityTier;
    const durationHours = tier * NPC_INSIGHT_RULESET_V1.hoursPerTier;
    const remainingLifeHours = Math.max(0, (character.lifespanDays - character.ageInDays) * 24);
    if (config.checkRemainingLifespan !== false && Number.isFinite(remainingLifeHours) && durationHours >= remainingLifeHours) return null;
    return { ...option, tier, qualityTier, durationHours };
  }
  return null;
}

export function createNpcInsightGoalContract(character: Character, goalId: string, createdAtWorldHours: number): NpcInsightGoalContract | null {
  if (!character.characterId || character.lifeStatus !== 'alive' || !goalId.trim()
    || !Number.isFinite(createdAtWorldHours) || createdAtWorldHours < 0) return null;
  const candidate = resolveNpcInsightCandidate(character);
  if (!candidate || npcInsightGoalId(character.characterId, candidate) !== goalId) return null;
  const cultivationTier = character.combatStats.cultivationLevel.tier;
  const enlightenmentTier = character.combatStats.enlightenment.tier;
  const spiritTier = candidate.category === 'spirit_technique'
    ? character.combatStats.spirit?.tier : undefined;
  const identity = identityForContract({ actorCharacterId: character.characterId, goalId, createdAtWorldHours, ...candidate,
    ...(spiritTier !== undefined ? { spiritTierAtPlanning: spiritTier } : {}) });
  const abilityId = `${candidate.category}:npc-insight-${hash(identity)}`;
  return {
    schemaVersion: 1, ruleId: NPC_INSIGHT_RULESET_V1.id,
    contractId: `npc.insight.contract:${hash(identity)}`, actorCharacterId: character.characterId, goalId,
    category: candidate.category, subCategory: candidate.subCategory, tier: candidate.tier, qualityTier: candidate.qualityTier,
    durationHours: candidate.durationHours, createdAtWorldHours, dueAtWorldHours: createdAtWorldHours + candidate.durationHours,
    cultivationTierAtPlanning: cultivationTier, enlightenmentTierAtPlanning: enlightenmentTier, abilityId,
    ...(spiritTier !== undefined ? { spiritTierAtPlanning: spiritTier } : {}),
    ...(candidate.techniqueEffectKind ? { techniqueEffectKind: candidate.techniqueEffectKind } : {}),
    ...(candidate.damageMode ? { damageMode: candidate.damageMode } : {}),
    ...(candidate.elementalAffinity?.length ? { elementalAffinity: [...candidate.elementalAffinity] } : {}),
    ...(candidate.femaleOnly ? { femaleOnly: true } : {}),
    ...(candidate.dualCultivation ? { dualCultivation: true } : {}),
    ...(candidate.femaleNpcOnly ? { femaleNpcOnly: true } : {}),
    ...(candidate.effectMode ? { effectMode: candidate.effectMode } : {}),
    ...(candidate.effectScope ? { effectScope: candidate.effectScope } : {}),
  };
}

/** P_id/P_exec/P_task validation for a pending insight action. */
export function validateNpcInsightGoalContract(
  character: Character | undefined, raw: unknown, nowWorldHours: number,
): { ok: true; state: 'VALID'; contract: NpcInsightGoalContract } | { ok: false; state: Exclude<NpcInsightValidationState, 'VALID'>; reason: string } {
  if (!character) return { ok: false, state: 'UNKNOWN', reason: 'NPC_INSIGHT_ACTOR_UNKNOWN' };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, state: 'FALSE', reason: 'NPC_INSIGHT_CONTRACT_INVALID' };
  const value = raw as Partial<NpcInsightGoalContract>;
  const definition = ABILITY_CATEGORY_CATALOG.find(row => row.id === value.category);
  if (value.schemaVersion !== 1 || value.ruleId !== NPC_INSIGHT_RULESET_V1.id
    || value.actorCharacterId !== character.characterId || typeof value.goalId !== 'string' || !value.goalId.trim()
    || typeof value.contractId !== 'string' || !/^npc\.insight\.contract:[0-9a-f]{16}$/.test(value.contractId)
    || !['technique', 'spirit_technique', 'secret_art'].includes(String(value.category))
    || !definition || !definition.subCategories.includes(String(value.subCategory))
    || !validNonNegativeInt(value.tier) || value.tier < 1 || value.tier > 12
    || !validNonNegativeInt(value.qualityTier) || value.qualityTier < 1 || value.qualityTier > 5
    || !validNonNegativeInt(value.durationHours) || value.durationHours !== value.tier * NPC_INSIGHT_RULESET_V1.hoursPerTier
    || !Number.isFinite(value.createdAtWorldHours) || Number(value.createdAtWorldHours) < 0
    || !Number.isFinite(value.dueAtWorldHours) || Number(value.dueAtWorldHours) !== Number(value.createdAtWorldHours) + value.durationHours
    || !validNonNegativeInt(value.cultivationTierAtPlanning) || !validNonNegativeInt(value.enlightenmentTierAtPlanning)
    || value.category === 'spirit_technique' && !validNonNegativeInt(value.spiritTierAtPlanning)
    || value.spiritTierAtPlanning !== undefined && !validNonNegativeInt(value.spiritTierAtPlanning)
    || value.femaleOnly !== undefined && typeof value.femaleOnly !== 'boolean'
    || value.dualCultivation !== undefined && typeof value.dualCultivation !== 'boolean'
    || value.femaleNpcOnly !== undefined && typeof value.femaleNpcOnly !== 'boolean'
    || value.effectMode !== undefined && !['state', 'active', 'passive'].includes(String(value.effectMode))
    || value.effectScope !== undefined && !['cultivation', 'spirit_cultivation', 'combat', 'movement', 'general_runtime', 'dual_scene', 'utility'].includes(String(value.effectScope))
    || typeof value.abilityId !== 'string' || !value.abilityId.startsWith(`${value.category}:npc-insight-`)
    || !Number.isFinite(nowWorldHours) || nowWorldHours < 0) {
    return { ok: false, state: 'FALSE', reason: 'NPC_INSIGHT_IDENTITY_OR_TASK_CONTRACT_MISMATCH' };
  }
  if (value.techniqueEffectKind !== undefined && !['amplification', 'escape', 'longevity', 'dualCultivation', 'enlightenment', 'aptitude', 'burst'].includes(value.techniqueEffectKind)) {
    return { ok: false, state: 'FALSE', reason: 'NPC_INSIGHT_EFFECT_KIND_INVALID' };
  }
  const isDual = value.dualCultivation === true || value.subCategory === '双修'
    || value.techniqueEffectKind === 'dualCultivation';
  const femaleOnly = value.femaleOnly === true || isDual;
  const femaleNpcOnly = value.femaleNpcOnly === true || isDual;
  if (femaleOnly && !isFemaleGenderLabel(character.gender)) {
    return { ok: false, state: 'FALSE', reason: 'NPC_INSIGHT_FEMALE_ONLY' };
  }
  if (femaleNpcOnly && (!isFemaleGenderLabel(character.gender) || character.lifeStatus !== 'alive')) {
    return { ok: false, state: 'FALSE', reason: 'NPC_INSIGHT_DUAL_CULTIVATION_FEMALE_ONLY' };
  }
  if (isDual && (!femaleOnly || !femaleNpcOnly)) {
    return { ok: false, state: 'FALSE', reason: 'NPC_INSIGHT_DUAL_FLAGS_INVALID' };
  }
  if (['增强资质', '爆发绝招'].includes(String(value.subCategory)) && (value.tier! < 7 || value.qualityTier! < 4)) {
    return { ok: false, state: 'FALSE', reason: 'NPC_INSIGHT_RARE_SECRET_ART_GATE_FAILED' };
  }
  const identity = identityForContract({ actorCharacterId: value.actorCharacterId!, goalId: value.goalId!, createdAtWorldHours: value.createdAtWorldHours!,
    category: value.category!, subCategory: value.subCategory!, tier: value.tier!, qualityTier: value.qualityTier!,
    techniqueEffectKind: value.techniqueEffectKind, damageMode: value.damageMode, elementalAffinity: value.elementalAffinity,
    femaleOnly: value.femaleOnly, dualCultivation: value.dualCultivation, femaleNpcOnly: value.femaleNpcOnly,
    effectMode: value.effectMode, effectScope: value.effectScope,
    ...(value.spiritTierAtPlanning !== undefined ? { spiritTierAtPlanning: value.spiritTierAtPlanning } : {}) });
  if (value.contractId !== `npc.insight.contract:${hash(identity)}` || value.abilityId !== `${value.category}:npc-insight-${hash(identity)}`) {
    return { ok: false, state: 'CONFLICT', reason: 'NPC_INSIGHT_STABLE_IDENTITY_MISMATCH' };
  }
  if (nowWorldHours < Number(value.dueAtWorldHours)) return { ok: false, state: 'UNKNOWN', reason: 'NPC_INSIGHT_NOT_DUE' };
  if (character.lifeStatus !== 'alive') return { ok: false, state: 'FALSE', reason: 'NPC_INSIGHT_ACTOR_NOT_ALIVE' };
  const goal = character.npcAgent?.goals?.find(row => row.id === value.goalId);
  if (!goal || goal.type !== 'insight' || goal.status !== 'active' || goal.targetId !== `${value.category}:${value.subCategory}`) {
    return { ok: false, state: 'CONFLICT', reason: 'NPC_INSIGHT_GOAL_NO_LONGER_ACTIVE' };
  }
  const currentCandidate = resolveNpcInsightCandidate(character, { checkRemainingLifespan: false });
  if (!currentCandidate || currentCandidate.category !== value.category || currentCandidate.subCategory !== value.subCategory
    || currentCandidate.tier !== value.tier || currentCandidate.qualityTier !== value.qualityTier
    || currentCandidate.techniqueEffectKind !== value.techniqueEffectKind || currentCandidate.damageMode !== value.damageMode
    || JSON.stringify(currentCandidate.elementalAffinity || []) !== JSON.stringify(value.elementalAffinity || [])
    || currentCandidate.femaleOnly !== value.femaleOnly
    || currentCandidate.dualCultivation !== value.dualCultivation
    || currentCandidate.femaleNpcOnly !== value.femaleNpcOnly
    || currentCandidate.effectMode !== value.effectMode || currentCandidate.effectScope !== value.effectScope
    || character.combatStats.cultivationLevel.tier !== value.cultivationTierAtPlanning
    || character.combatStats.enlightenment.tier !== value.enlightenmentTierAtPlanning
    || value.spiritTierAtPlanning !== undefined
      && character.combatStats.spirit?.tier !== value.spiritTierAtPlanning) {
    return { ok: false, state: 'CONFLICT', reason: 'NPC_INSIGHT_CANDIDATE_SNAPSHOT_STALE' };
  }
  const skills = normalizeAbilityList(character.skills as unknown[], nowWorldHours);
  const targetCandidate: NpcInsightCandidate = {
    category: value.category!, subCategory: value.subCategory!, tier: value.tier!, qualityTier: value.qualityTier!,
    durationHours: value.durationHours!, techniqueEffectKind: value.techniqueEffectKind,
    damageMode: value.damageMode, elementalAffinity: value.elementalAffinity,
    femaleOnly: value.femaleOnly, dualCultivation: value.dualCultivation, femaleNpcOnly: value.femaleNpcOnly,
    effectMode: value.effectMode, effectScope: value.effectScope,
  };
  const sameTargetAlreadyLearned = skills.some(row => {
    if (row.category !== targetCandidate.category || row.subCategory !== targetCandidate.subCategory) return false;
    if (targetCandidate.category === 'technique' && targetCandidate.subCategory === '辅助功法') {
      return (row.effectProfile?.techniqueEffectKind || 'amplification') === (targetCandidate.techniqueEffectKind || 'amplification');
    }
    if (targetCandidate.category === 'technique' && targetCandidate.subCategory === '杀法') {
      const rowAffinity = [...new Set(row.elementalAffinity || [])].sort();
      const targetAffinity = [...new Set(targetCandidate.elementalAffinity || [])].sort();
      return row.damageMode === targetCandidate.damageMode && JSON.stringify(rowAffinity) === JSON.stringify(targetAffinity);
    }
    return true;
  });
  if (skills.some(row => row.id === value.abilityId) || sameTargetAlreadyLearned) {
    return { ok: false, state: 'CONFLICT', reason: 'NPC_INSIGHT_TARGET_ALREADY_LEARNED_OR_CONFLICTED' };
  }
  return { ok: true, state: 'VALID', contract: value as NpcInsightGoalContract };
}

export function createNpcInsightTaskIdentity(actorCharacterId: string, goalId: string, tickId: string): { taskId: string; idempotencyKey: string } {
  if (![actorCharacterId, goalId, tickId].every(value => typeof value === 'string' && value.trim())) throw new Error('NPC_INSIGHT_TASK_IDENTITY_INVALID');
  const identity = `npc.insight:${hash(`${actorCharacterId}|${goalId}|${tickId}`)}`;
  return { taskId: identity, idempotencyKey: identity };
}
