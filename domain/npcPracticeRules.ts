import type { Character } from '../types';
import './v217ModelExtensions';
import { normalizeAbilityList, type AbilityRecord } from './abilityCatalog';
import { addTrainingProficiency, calculateAbilityTrainingProgression } from './abilityRules';
import { isTechniqueRuntimeSupported, techniqueRuntimeSlotForAbility } from './techniqueRules';
import { isFemaleGenderLabel } from './genderRules';

export const NPC_PRACTICE_TASK_TYPE = 'npc.practice.execute' as const;

export const NPC_PRACTICE_RULESET_V1 = Object.freeze({
  id: 'npc-practice-v1', version: 1, practiceHoursPerAction: 1, maxActionsPerTick: 32,
} as const);

export const NPC_PRACTICE_RULESET_V2 = Object.freeze({
  id: 'npc-practice-v2', version: 2, practiceHoursPerAction: 1, maxActionsPerTick: 32,
} as const);

export type NpcPracticeSlot = 'cultivation' | 'spirit';

export function createNpcPracticeTaskIdentity(actorCharacterId: string, goalId: string, tickId: string): { taskId: string; idempotencyKey: string } {
  if (![actorCharacterId, goalId, tickId].every(value => typeof value === 'string' && value.trim())) {
    throw new Error('NPC_PRACTICE_TASK_IDENTITY_INVALID');
  }
  const source = `${actorCharacterId}|${goalId}|${tickId}`;
  let left = 0x811c9dc5, right = 0x9e3779b9;
  for (let index = 0; index < source.length; index += 1) {
    const code = source.charCodeAt(index);
    left = Math.imul(left ^ code, 0x01000193) >>> 0;
    right = Math.imul(right ^ (code + index), 0x85ebca6b) >>> 0;
  }
  const identity = `npc.practice:${left.toString(16).padStart(8, '0')}${right.toString(16).padStart(8, '0')}`;
  return { taskId: identity, idempotencyKey: identity };
}

export interface NpcPracticeGoalContract {
  schemaVersion: 1 | 2;
  ruleId: typeof NPC_PRACTICE_RULESET_V1.id | typeof NPC_PRACTICE_RULESET_V2.id;
  contractId: string;
  actorCharacterId: string;
  goalId: string;
  abilityId: string;
  slot: NpcPracticeSlot;
  activationRequired: boolean;
  abilityCategory: 'technique' | 'spirit_technique';
  abilitySubCategory: '主修心法' | '辅助功法' | '精神修炼';
  sourceFactionId?: string;
  taughtByCharacterId?: string;
  sourceBookIds: string[];
  learningSourceIds: string[];
  abilityTierBefore: number;
  abilityProficiencyBefore: number;
  qualityTier: number;
  cultivationTierAtPlanning: number;
  /** Required for the spirit slot because spirit rank bounds its runtime progression. */
  spiritTierAtPlanning?: number;
  practiceHours: 1;
  createdAtWorldHours: number;
  expectedTierAfter: number;
  expectedProficiencyAfter: number;
  /** V2 snapshot keeps manual potential separate from learned runtime state. */
  progressionModelVersionBefore?: number;
  potentialTierBefore?: number;
  masteryRealmBefore?: number;
  creditedUseCountBefore?: number;
  expectedPotentialTierAfter?: number;
  expectedMasteryRealmAfter?: number;
  expectedCreditedUseCountAfter?: number;
}

export interface NpcPracticeResultContract {
  schemaVersion: 1 | 2;
  ruleId: typeof NPC_PRACTICE_RULESET_V1.id | typeof NPC_PRACTICE_RULESET_V2.id;
  taskId: string;
  actorCharacterId: string;
  abilityId: string;
  slot: NpcPracticeSlot;
  practiceHours: 1;
  tierBefore: number;
  proficiencyBefore: number;
  tierAfter: number;
  proficiencyAfter: number;
  cultivationEPBefore: number;
  cultivationEPAfter: number;
  spiritEPBefore: number;
  spiritEPAfter: number;
  worldTimeHours: number;
  progressionModelVersion?: number;
  potentialTierBefore?: number;
  potentialTierAfter?: number;
  masteryRealmBefore?: number;
  masteryRealmAfter?: number;
  creditedUseCountBefore?: number;
  creditedUseCountAfter?: number;
}

export interface NpcPracticeCandidate {
  ability: AbilityRecord;
  slot: NpcPracticeSlot;
  activationRequired: boolean;
}

function finiteNonNegative(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

/** Only an already-learned method, explicitly selected or deterministically selected from known methods, can become an NPC practice target. */
export function resolveNpcPracticeCandidate(character: Character): NpcPracticeCandidate | null {
  if (!character?.characterId || character.lifeStatus !== 'alive') return null;
  const skills = normalizeAbilityList(character.skills as unknown[], 0);
  const cultivationTier = character.combatStats?.cultivationLevel?.tier;
  if (!Number.isInteger(cultivationTier) || cultivationTier < 0) return null;
  const candidates: NpcPracticeCandidate[] = [];
  const collect = (slot: NpcPracticeSlot, selectedId: unknown): void => {
    if (selectedId !== undefined && selectedId !== null && selectedId !== '' && typeof selectedId !== 'string') return;
    const activationRequired = !(typeof selectedId === 'string' && selectedId.trim());
    let rowGroups: AbilityRecord[][];
    if (!activationRequired) {
      rowGroups = [skills.filter(skill => skill.id === selectedId)];
    } else if (slot === 'cultivation') {
      const mainMethods = skills.filter(skill => skill.category === 'technique' && skill.subCategory === '主修心法');
      rowGroups = [mainMethods];
    } else {
      rowGroups = [skills.filter(skill => skill.category === 'spirit_technique' && skill.subCategory === '精神修炼')];
    }
    for (const rows of rowGroups) {
      rows.sort((a, b) => (a.tier * 101 + a.proficiency) - (b.tier * 101 + b.proficiency) || a.id.localeCompare(b.id));
      for (const ability of rows) {
        const runtimeSlot = techniqueRuntimeSlotForAbility(ability as unknown as Record<string, unknown>);
        const dualMarked = ability.dualCultivation === true || ability.subCategory === '双修'
          || ability.effectProfile?.techniqueEffectKind === 'dualCultivation';
        const femaleOnly = ability.femaleOnly === true || dualMarked;
        const femaleNpcOnly = ability.femaleNpcOnly === true || dualMarked;
        if ((femaleOnly || femaleNpcOnly) && !isFemaleGenderLabel(character.gender)) continue;
        if (runtimeSlot !== slot || !isTechniqueRuntimeSupported(ability.category, ability.subCategory)) continue;
        if (slot === 'cultivation' && !(ability.category === 'technique' && ability.subCategory === '主修心法')) continue;
        if (slot === 'spirit' && !(ability.category === 'spirit_technique' && ability.subCategory === '精神修炼')) continue;
        try {
          const next = calculateAbilityTrainingProgression(ability, character, NPC_PRACTICE_RULESET_V2.practiceHoursPerAction);
          if (next.tier === ability.tier && next.proficiency === ability.proficiency
            && (!next.techniqueResult || next.techniqueResult.creditedUseCount === (ability.creditedUseCount ?? ability.uses ?? 0))) continue;
        } catch { continue; }
        candidates.push({ ability, slot, activationRequired });
        break;
      }
      if (candidates.some(candidate => candidate.slot === slot)) break;
    }
  };
  collect('cultivation', character.activeCultivationMethodId);
  collect('spirit', character.activeSpiritMethodId);
  // Practice the less-mastered selected/available method first; ties go to the
  // mandatory heart method. A known but inactive method is activated atomically
  // with its first NPC practice, never fabricated or learned by the executor.
  return candidates.sort((a, b) => {
    const mastery = (ability: AbilityRecord) => (ability.tier * 101 + ability.proficiency);
    return mastery(a.ability) - mastery(b.ability) || (a.slot === 'cultivation' ? -1 : 1);
  })[0] || null;
}

export function createNpcPracticeGoalContract(
  character: Character,
  goalId: string,
  worldTimeHours: number,
  expectedAbilityId?: string,
): NpcPracticeGoalContract | null {
  if (!character.characterId || character.lifeStatus !== 'alive'
    || typeof goalId !== 'string' || !goalId.trim() || !Number.isFinite(worldTimeHours) || worldTimeHours < 0) return null;
  const candidate = resolveNpcPracticeCandidate(character);
  if (!candidate || (expectedAbilityId && candidate.ability.id !== expectedAbilityId)) return null;
  const cultivationTier = character.combatStats?.cultivationLevel?.tier;
  const spiritTier = candidate.slot === 'spirit' ? character.combatStats?.spirit?.tier : undefined;
  if (!Number.isInteger(cultivationTier) || cultivationTier < 0
    || candidate.slot === 'spirit' && (!Number.isInteger(spiritTier) || Number(spiritTier) < 0)) return null;
  let plan: ReturnType<typeof calculateAbilityTrainingProgression>;
  try { plan = calculateAbilityTrainingProgression(candidate.ability, character, NPC_PRACTICE_RULESET_V2.practiceHoursPerAction); }
  catch { return null; }
  if (plan.tier === candidate.ability.tier && plan.proficiency === candidate.ability.proficiency) return null;
  return {
    schemaVersion: 2,
    ruleId: NPC_PRACTICE_RULESET_V2.id,
    contractId: `npc.practice.goal:${character.characterId}:${goalId}:${worldTimeHours}${spiritTier !== undefined ? `:s${spiritTier}` : ''}`,
    actorCharacterId: character.characterId,
    goalId,
    abilityId: candidate.ability.id,
    slot: candidate.slot,
    activationRequired: candidate.activationRequired,
    abilityCategory: candidate.ability.category as NpcPracticeGoalContract['abilityCategory'],
    abilitySubCategory: candidate.ability.subCategory as NpcPracticeGoalContract['abilitySubCategory'],
    ...(candidate.ability.sourceFactionId ? { sourceFactionId: candidate.ability.sourceFactionId } : {}),
    ...(candidate.ability.taughtByCharacterId ? { taughtByCharacterId: candidate.ability.taughtByCharacterId } : {}),
    sourceBookIds: [...candidate.ability.sourceBookIds].sort(),
    learningSourceIds: [...(candidate.ability.learningSources || [])].map(row => row.id).sort(),
    abilityTierBefore: candidate.ability.tier,
    abilityProficiencyBefore: candidate.ability.proficiency,
    qualityTier: candidate.ability.qualityTier,
    cultivationTierAtPlanning: cultivationTier,
    ...(spiritTier !== undefined ? { spiritTierAtPlanning: spiritTier } : {}),
    practiceHours: NPC_PRACTICE_RULESET_V2.practiceHoursPerAction,
    createdAtWorldHours: worldTimeHours,
    expectedTierAfter: plan.tier,
    expectedProficiencyAfter: plan.proficiency,
    progressionModelVersionBefore: candidate.ability.progressionModelVersion,
    potentialTierBefore: candidate.ability.potentialTier,
    masteryRealmBefore: candidate.ability.masteryRealm,
    creditedUseCountBefore: candidate.ability.creditedUseCount,
    expectedPotentialTierAfter: plan.techniqueResult?.potentialTier,
    expectedMasteryRealmAfter: plan.techniqueResult?.masteryRealm,
    expectedCreditedUseCountAfter: plan.techniqueResult?.creditedUseCount,
  };
}

/** P_id, P_exec and P_task checks for a queued practice action; no state is mutated. */
export function validateNpcPracticeGoalContract(
  character: Character | undefined,
  contract: unknown,
  nowWorldHours: number,
): { ok: true; contract: NpcPracticeGoalContract; ability: AbilityRecord } | { ok: false; reason: string } {
  if (!character) return { ok: false, reason: 'NPC_PRACTICE_ACTOR_UNKNOWN' };
  if (!contract || typeof contract !== 'object' || Array.isArray(contract)) return { ok: false, reason: 'NPC_PRACTICE_CONTRACT_INVALID' };
  const value = contract as Partial<NpcPracticeGoalContract>;
  const v1 = value.schemaVersion === 1 && value.ruleId === NPC_PRACTICE_RULESET_V1.id;
  const v2 = value.schemaVersion === 2 && value.ruleId === NPC_PRACTICE_RULESET_V2.id;
  if ((!v1 && !v2)
    || value.actorCharacterId !== character.characterId || typeof value.goalId !== 'string' || !value.goalId.trim()
    || typeof value.abilityId !== 'string' || !value.abilityId.trim()
    || typeof value.contractId !== 'string'
    || value.contractId !== `npc.practice.goal:${character.characterId}:${value.goalId}:${value.createdAtWorldHours}${value.spiritTierAtPlanning !== undefined ? `:s${value.spiritTierAtPlanning}` : ''}`
    || !['cultivation', 'spirit'].includes(String(value.slot))
    || typeof value.activationRequired !== 'boolean'
    || value.practiceHours !== 1 || !Number.isFinite(value.createdAtWorldHours) || Number(value.createdAtWorldHours) < 0
    || !Number.isInteger(value.cultivationTierAtPlanning) || Number(value.cultivationTierAtPlanning) < 0
    || (value.slot === 'spirit' && !Number.isInteger(value.spiritTierAtPlanning))
    || (value.spiritTierAtPlanning !== undefined && (!Number.isInteger(value.spiritTierAtPlanning) || Number(value.spiritTierAtPlanning) < 0))
    || !Array.isArray(value.sourceBookIds) || !Array.isArray(value.learningSourceIds)
    || !Number.isFinite(nowWorldHours) || nowWorldHours < Number(value.createdAtWorldHours)) {
    return { ok: false, reason: 'NPC_PRACTICE_IDENTITY_OR_TASK_CONTRACT_MISMATCH' };
  }
  if (character.lifeStatus !== 'alive') return { ok: false, reason: 'NPC_PRACTICE_ACTOR_NOT_ALIVE' };
  if (value.spiritTierAtPlanning !== undefined
    && character.combatStats?.spirit?.tier !== value.spiritTierAtPlanning) {
    return { ok: false, reason: 'NPC_PRACTICE_SPIRIT_CAPABILITY_SNAPSHOT_STALE' };
  }
  const currentGoal = character.npcAgent?.goals?.find(goal => goal.id === value.goalId);
  if (!currentGoal || currentGoal.type !== 'cultivate' || currentGoal.status !== 'active' || currentGoal.targetId !== value.abilityId) {
    return { ok: false, reason: 'NPC_PRACTICE_GOAL_NO_LONGER_ACTIVE' };
  }
  const activeMethodId = value.slot === 'cultivation' ? character.activeCultivationMethodId : character.activeSpiritMethodId;
  if (activeMethodId && activeMethodId !== value.abilityId) return { ok: false, reason: 'NPC_PRACTICE_SELECTED_METHOD_CHANGED' };
  if (!value.activationRequired && activeMethodId !== value.abilityId) return { ok: false, reason: 'NPC_PRACTICE_SELECTED_METHOD_CHANGED' };
  const matches = normalizeAbilityList(character.skills as unknown[], nowWorldHours).filter(skill => skill.id === value.abilityId);
  if (matches.length !== 1) return { ok: false, reason: 'NPC_PRACTICE_ABILITY_IDENTITY_UNKNOWN' };
  const ability = matches[0];
  const dualMarked = ability.dualCultivation === true || ability.subCategory === '双修'
    || ability.effectProfile?.techniqueEffectKind === 'dualCultivation';
  if ((ability.femaleOnly === true || ability.femaleNpcOnly === true || dualMarked)
    && !isFemaleGenderLabel(character.gender)) {
    return { ok: false, reason: 'NPC_PRACTICE_FEMALE_ONLY_METHOD_REQUIRED' };
  }
  const runtimeSlot = techniqueRuntimeSlotForAbility(ability as unknown as Record<string, unknown>);
  if (runtimeSlot !== value.slot || (value.slot === 'cultivation'
      ? !(ability.category === 'technique' && ability.subCategory === '主修心法')
      : !(ability.category === 'spirit_technique' && ability.subCategory === '精神修炼'))) {
    return { ok: false, reason: 'NPC_PRACTICE_ABILITY_CATEGORY_MISMATCH' };
  }
  if (ability.category !== value.abilityCategory || ability.subCategory !== value.abilitySubCategory
    || ability.sourceFactionId !== value.sourceFactionId || ability.taughtByCharacterId !== value.taughtByCharacterId
    || JSON.stringify([...ability.sourceBookIds].sort()) !== JSON.stringify(value.sourceBookIds)
    || JSON.stringify([...(ability.learningSources || [])].map(row => row.id).sort()) !== JSON.stringify(value.learningSourceIds)
    || ability.tier !== value.abilityTierBefore || ability.proficiency !== value.abilityProficiencyBefore
    || ability.qualityTier !== value.qualityTier
    || (v2 && (ability.progressionModelVersion !== value.progressionModelVersionBefore
      || ability.potentialTier !== value.potentialTierBefore
      || ability.masteryRealm !== value.masteryRealmBefore
      || ability.creditedUseCount !== value.creditedUseCountBefore))) {
    return { ok: false, reason: 'NPC_PRACTICE_ABILITY_SNAPSHOT_STALE' };
  }
  const remainingHours = (character.lifespanDays - character.ageInDays) * 24;
  if (Number.isFinite(remainingHours) && remainingHours <= 1) return { ok: false, reason: 'NPC_PRACTICE_REMAINING_LIFESPAN_INSUFFICIENT' };
  const cultivationTier = character.combatStats?.cultivationLevel?.tier;
  if (!Number.isInteger(cultivationTier) || cultivationTier < 0) {
    return { ok: false, reason: 'NPC_PRACTICE_CULTIVATION_GATE_NOT_MET' };
  }
  if (v1 && cultivationTier < ability.tier) return { ok: false, reason: 'NPC_PRACTICE_CULTIVATION_GATE_NOT_MET' };
  let plan: ReturnType<typeof calculateAbilityTrainingProgression> | ReturnType<typeof addTrainingProficiency>;
  try {
    plan = v2
      ? calculateAbilityTrainingProgression(ability, character, 1)
      : addTrainingProficiency(ability, 1, cultivationTier);
  } catch { return { ok: false, reason: 'NPC_PRACTICE_PROGRESSION_RULE_REJECTED' }; }
  const techniqueResult = v2 ? (plan as ReturnType<typeof calculateAbilityTrainingProgression>).techniqueResult : undefined;
  if (plan.tier !== value.expectedTierAfter || plan.proficiency !== value.expectedProficiencyAfter
    || (plan.tier === ability.tier && plan.proficiency === ability.proficiency)
    || (v2 && (!techniqueResult
      || techniqueResult.potentialTier !== value.expectedPotentialTierAfter
      || techniqueResult.masteryRealm !== value.expectedMasteryRealmAfter
      || techniqueResult.creditedUseCount !== value.expectedCreditedUseCountAfter))) {
    return { ok: false, reason: 'NPC_PRACTICE_RESULT_CONTRACT_MISMATCH' };
  }
  return { ok: true, contract: value as NpcPracticeGoalContract, ability };
}

export function buildNpcPracticeResultContract(input: {
  taskId: string;
  character: Character;
  before: AbilityRecord;
  after: AbilityRecord;
  slot: NpcPracticeSlot;
  worldTimeHours: number;
}): NpcPracticeResultContract {
  const cultivationEPBefore = finiteNonNegative(input.character.combatStats?.cultivationEP);
  const spiritEPBefore = finiteNonNegative(input.character.combatStats?.spiritEP);
  if (cultivationEPBefore === null || spiritEPBefore === null) throw new Error('NPC_PRACTICE_EP_READBACK_UNKNOWN');
  const v2 = input.after.progressionModelVersion === 2;
  return {
    schemaVersion: v2 ? 2 : 1,
    ruleId: v2 ? NPC_PRACTICE_RULESET_V2.id : NPC_PRACTICE_RULESET_V1.id,
    taskId: input.taskId,
    actorCharacterId: input.character.characterId!, abilityId: input.after.id, slot: input.slot,
    practiceHours: 1, tierBefore: input.before.tier, proficiencyBefore: input.before.proficiency,
    tierAfter: input.after.tier, proficiencyAfter: input.after.proficiency,
    cultivationEPBefore, cultivationEPAfter: cultivationEPBefore,
    spiritEPBefore, spiritEPAfter: spiritEPBefore,
    worldTimeHours: input.worldTimeHours,
    ...(v2 ? {
      progressionModelVersion: 2,
      potentialTierBefore: input.before.potentialTier,
      potentialTierAfter: input.after.potentialTier,
      masteryRealmBefore: input.before.masteryRealm,
      masteryRealmAfter: input.after.masteryRealm,
      creditedUseCountBefore: input.before.creditedUseCount,
      creditedUseCountAfter: input.after.creditedUseCount,
    } : {}),
  };
}
