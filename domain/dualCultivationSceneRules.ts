import type { Character } from '../types';
import { normalizeAbilityList, type AbilityRecord } from './abilityCatalog';
import { calculatePassiveEpGains, getTierFromEP, resolveAuthoritativeEP } from './numericCalculationRules';
import { isFemaleGenderLabel } from './genderRules';
import { resolveDualCultivationSceneBonusBps, resolveTechniqueRuntimeBonuses } from './techniqueRules';
import type { TechniqueCapabilityContext } from './techniqueProgressionRules';

/**
 * PRE-04 scene-only rule pack. Coefficients not fixed in the design source are
 * explicit V1 calibrations; ordinary passive growth and the base numeric pack
 * remain unchanged.
 */
export const DUAL_CULTIVATION_SCENE_RULESET_V1 = Object.freeze({
  id: 'dual-cultivation-scene-v1',
  version: 1,
  maxDurationHours: 24 * 365 * 10,
  maxParticipants: 32,
  maxSelectedAbilityIdsPerParticipant: 32,
  maxSceneDualBonusBps: 15_000,
  // Frozen V1 rates calibrated from the current 12-stage cultivation EP bands.
  // Later numeric-pack edits must not silently mutate this released ruleset.
  cultivationEpPerHourByTier: Object.freeze({
    1: 0.01, 2: 0.04, 3: 0.2, 4: 1, 5: 5, 6: 25,
    7: 125, 8: 625, 9: 3_125, 10: 15_625, 11: 78_125, 12: 390_625,
  }),
  charmBonusBps: Object.freeze([
    { min: 110, bonusBps: 7_000 },
    { min: 100, bonusBps: 5_000 },
    { min: 90, bonusBps: 4_000 },
    { min: 80, bonusBps: 3_000 },
    { min: 70, bonusBps: 2_000 },
  ]),
  // Existing male charm is capped at 100; the 110+ band is female-only.
  maleCharmBonusBps: Object.freeze([
    { min: 100, bonusBps: 5_000 },
    { min: 90, bonusBps: 4_000 },
    { min: 80, bonusBps: 3_000 },
    { min: 70, bonusBps: 2_000 },
  ]),
  aptitudeMultipliers: Object.freeze({ 1: 1, 2: 1.5, 3: 2, 4: 2.5, 5: 3 }),
} as const);

export interface DualCultivationSceneParticipantInput {
  characterId: string;
  abilityIds: string[];
}

export interface DualCultivationSceneRequest {
  participants: DualCultivationSceneParticipantInput[];
  durationHours: number;
}

export interface DualCultivationGrowthContribution {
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

export interface DualCultivationScenePlan {
  rulesetId: typeof DUAL_CULTIVATION_SCENE_RULESET_V1.id;
  durationHours: number;
  protagonist: DualCultivationGrowthContribution;
  participants: DualCultivationGrowthContribution[];
  femaleAverageCharm: number;
  protagonistCharm: number;
}

export function resolveDualCultivationCharmBonusBps(charm: number, femaleCharm: boolean): number {
  if (!Number.isFinite(charm) || charm < 0) return 0;
  const table = femaleCharm
    ? DUAL_CULTIVATION_SCENE_RULESET_V1.charmBonusBps
    : DUAL_CULTIVATION_SCENE_RULESET_V1.maleCharmBonusBps;
  return table.find(row => charm >= row.min)?.bonusBps ?? 0;
}

function isMaleGender(value: unknown): boolean {
  const label = String(value ?? '').trim().normalize('NFKC').toLocaleLowerCase();
  return /^(男性|男|男的|男人|male|man)$/u.test(label);
}

function techniqueContext(character: Character): TechniqueCapabilityContext {
  const stats = character.combatStats;
  const validTier = (value: unknown, fallback: number): number =>
    Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 12 ? Number(value) : fallback;
  return {
    cultivationTier: validTier(stats?.cultivationLevel?.tier, 0),
    spiritTier: validTier(stats?.spirit?.tier, 0),
    enlightenmentTier: validTier(stats?.enlightenment?.tier, 1),
  };
}

function resolveAptitudeMultiplier(character: Character): number {
  const raw = character.combatStats?.cultivationAptitude?.tier;
  const tier = Number.isInteger(raw) ? Math.max(1, Math.min(5, Number(raw))) : 1;
  return DUAL_CULTIVATION_SCENE_RULESET_V1.aptitudeMultipliers[tier as 1 | 2 | 3 | 4 | 5];
}

function resolveTierBaseRate(character: Character): { tier: number; epPerHour: number } {
  const stats = character.combatStats;
  const ep = resolveAuthoritativeEP(
    stats?.cultivationEP, stats?.cultivationLevel?.tier ?? 0, stats?.cultivationLevel?.subTier ?? 0,
  );
  const tier = Math.max(1, Math.min(12, getTierFromEP(ep).tier));
  const epPerHour = DUAL_CULTIVATION_SCENE_RULESET_V1.cultivationEpPerHourByTier[
    tier as keyof typeof DUAL_CULTIVATION_SCENE_RULESET_V1.cultivationEpPerHourByTier
  ];
  if (!Number.isFinite(epPerHour) || epPerHour <= 0) {
    throw new Error('DUAL_CULTIVATION_TIER_BASE_RATE_UNAVAILABLE');
  }
  return { tier, epPerHour };
}

function isEligibleFemaleNpcDualAbility(ability: AbilityRecord): boolean {
  const marked = ability.dualCultivation === true
    || ability.subCategory === '双修'
    || ability.effectProfile?.techniqueEffectKind === 'dualCultivation';
  if (!marked || ability.femaleOnly !== true || ability.femaleNpcOnly !== true) return false;
  return (ability.category === 'technique'
    && ['主修心法', '辅助功法'].includes(ability.subCategory))
    || (ability.category === 'secret_art' && ability.subCategory === '双修');
}

function activeMainHeart(character: Character, abilities: readonly AbilityRecord[]): AbilityRecord | undefined {
  const activeId = (character as Character & { activeCultivationMethodId?: string }).activeCultivationMethodId;
  if (!activeId) return undefined;
  return abilities.find(ability => ability.id === activeId
    && ability.category === 'technique' && ability.subCategory === '主修心法');
}

function resolveMainHeartGrowthBonusBps(character: Character, owned: readonly AbilityRecord[]): number {
  const heart = activeMainHeart(character, owned);
  if (!heart) return 0;
  const result = resolveTechniqueRuntimeBonuses({
    gender: character.gender,
    combatStats: character.combatStats,
    skills: [heart],
    activeCultivationMethodId: heart.id,
  });
  return Number.isInteger(result.cultivationGrowthBonusBps)
    ? Math.max(0, result.cultivationGrowthBonusBps) : 0;
}

function validateLivingDuration(character: Character, durationHours: number): void {
  if ((character as Character & { lifeStatus?: string }).lifeStatus === 'deceased') throw new Error('DUAL_CULTIVATION_PARTICIPANT_DECEASED');
  const lifespan = Number(character.lifespanDays);
  const ageDays = Number.isFinite(character.ageInDays)
    ? Number(character.ageInDays) : Math.max(0, Number(character.age) || 0) * 365;
  if (Number.isFinite(lifespan) && lifespan > 0 && ageDays + durationHours / 24 >= lifespan) {
    throw new Error('DUAL_CULTIVATION_DURATION_EXCEEDS_PARTICIPANT_LIFESPAN');
  }
}

function buildContribution(input: {
  character: Character;
  selectedAbilities: readonly AbilityRecord[];
  charmBonusBps: number;
  dualBonusBps: number;
}): DualCultivationGrowthContribution {
  const { character, selectedAbilities, charmBonusBps, dualBonusBps } = input;
  const owned = normalizeAbilityList(character.skills || []);
  const { tier, epPerHour } = resolveTierBaseRate(character);
  const currentCultivationEp = resolveAuthoritativeEP(
    character.combatStats?.cultivationEP,
    character.combatStats?.cultivationLevel?.tier ?? 0,
    character.combatStats?.cultivationLevel?.subTier ?? 0,
  );
  const ordinaryPassiveProjection = calculatePassiveEpGains(character, 1);
  const projectedPassiveEp = ordinaryPassiveProjection?.cultivationEP ?? currentCultivationEp;
  const baselinePassiveCultivationEpPerHour = projectedPassiveEp - currentCultivationEp;
  if (!Number.isFinite(baselinePassiveCultivationEpPerHour) || baselinePassiveCultivationEpPerHour < 0) {
    throw new Error('DUAL_CULTIVATION_PASSIVE_BASELINE_INVALID');
  }
  const aptitudeMultiplier = resolveAptitudeMultiplier(character);
  const mainHeartGrowthBonusBps = resolveMainHeartGrowthBonusBps(character, owned);
  const totalEpPerHour = epPerHour
    * aptitudeMultiplier
    * (10_000 + mainHeartGrowthBonusBps) / 10_000
    * (10_000 + charmBonusBps) / 10_000
    * (10_000 + dualBonusBps) / 10_000;
  if (!Number.isFinite(totalEpPerHour) || totalEpPerHour < 0) {
    throw new Error('DUAL_CULTIVATION_GROWTH_RATE_INVALID');
  }
  return {
    characterId: character.characterId || '',
    characterName: character.name,
    selectedAbilityIds: selectedAbilities.map(row => row.id),
    selectedAbilityNames: selectedAbilities.map(row => row.name),
    startingCultivationTier: tier,
    baseCultivationEpPerHour: epPerHour,
    aptitudeMultiplier,
    mainHeartGrowthBonusBps,
    charmBonusBps,
    dualCultivationGrowthBonusBps: dualBonusBps,
    baselinePassiveCultivationEpPerHour,
    totalEpPerHour,
  };
}

/** Resolve one fixed scene plan from current Character and ability authorities. */
export function resolveDualCultivationScenePlan(input: {
  protagonist: Character;
  participants: readonly DualCultivationSceneParticipantInput[];
  characters: readonly Character[];
  durationHours: number;
  charmByCharacterId: Readonly<Record<string, number>>;
}): DualCultivationScenePlan {
  const { protagonist, participants, characters, durationHours, charmByCharacterId } = input;
  if (!protagonist?.characterId || !isMaleGender(protagonist.gender) || (protagonist as Character & { lifeStatus?: string }).lifeStatus === 'deceased') {
    throw new Error('DUAL_CULTIVATION_PROTAGONIST_MUST_BE_LIVING_MALE');
  }
  if (!Number.isInteger(durationHours) || durationHours <= 0
    || durationHours > DUAL_CULTIVATION_SCENE_RULESET_V1.maxDurationHours) {
    throw new Error('DUAL_CULTIVATION_DURATION_INVALID');
  }
  validateLivingDuration(protagonist, durationHours);
  if (!Array.isArray(participants) || participants.length < 1
    || participants.length > DUAL_CULTIVATION_SCENE_RULESET_V1.maxParticipants) {
    throw new Error('DUAL_CULTIVATION_PARTICIPANTS_INVALID');
  }
  const participantIds = participants.map(row => row?.characterId);
  if (participantIds.some(id => typeof id !== 'string' || !/^char_[A-Za-z0-9_-]{8,80}$/u.test(id))
    || new Set(participantIds).size !== participantIds.length) {
    throw new Error('DUAL_CULTIVATION_PARTICIPANT_IDS_INVALID');
  }
  const protagonistCharm = charmByCharacterId[protagonist.characterId];
  if (!Number.isFinite(protagonistCharm) || protagonistCharm < 0 || protagonistCharm > 100) {
    throw new Error('DUAL_CULTIVATION_PROTAGONIST_CHARM_INVALID');
  }

  const byId = new Map<string, Character[]>();
  for (const character of characters) {
    if (!character.characterId) continue;
    const matches = byId.get(character.characterId) || [];
    matches.push(character);
    byId.set(character.characterId, matches);
  }

  const resolved: { character: Character; abilities: AbilityRecord[]; dualBonusBps: number }[] = [];
  let femaleCharmTotal = 0;
  for (const participant of participants) {
    const selectedAbilityIds: readonly string[] = participant.abilityIds;
    if (!Array.isArray(selectedAbilityIds) || selectedAbilityIds.length < 1
      || selectedAbilityIds.length > DUAL_CULTIVATION_SCENE_RULESET_V1.maxSelectedAbilityIdsPerParticipant
      || selectedAbilityIds.some((id: string) => typeof id !== 'string' || !id.trim())
      || new Set(selectedAbilityIds).size !== selectedAbilityIds.length) {
      throw new Error('DUAL_CULTIVATION_SELECTED_ABILITIES_INVALID');
    }
    const matches = byId.get(participant.characterId) || [];
    if (matches.length !== 1) throw new Error('DUAL_CULTIVATION_TARGET_ID_NOT_UNIQUE');
    const character = matches[0];
    const targetCharacterId = character.characterId;
    if (!targetCharacterId || targetCharacterId === protagonist.characterId || !isFemaleGenderLabel(character.gender)) {
      throw new Error('DUAL_CULTIVATION_TARGET_MUST_BE_FEMALE_NPC');
    }
    validateLivingDuration(character, durationHours);
    const charm = charmByCharacterId[targetCharacterId];
    if (!Number.isFinite(charm) || charm < 0 || charm > 200) {
      throw new Error('DUAL_CULTIVATION_FEMALE_CHARM_INVALID');
    }
    femaleCharmTotal += charm;

    const owned = normalizeAbilityList(character.skills || []);
    const selectedIds = new Set(selectedAbilityIds);
    const heart = activeMainHeart(character, owned);
    if (heart && isEligibleFemaleNpcDualAbility(heart)) selectedIds.add(heart.id);
    const selectedAbilities = [...selectedIds].map(id => {
      const ownedMatches = owned.filter(ability => ability.id === id);
      if (ownedMatches.length !== 1 || !isEligibleFemaleNpcDualAbility(ownedMatches[0])) {
        throw new Error('DUAL_CULTIVATION_ABILITY_NOT_OWNED_OR_NOT_ELIGIBLE');
      }
      return ownedMatches[0];
    });
    const dualBonusBps = resolveDualCultivationSceneBonusBps(
      selectedAbilities, true, techniqueContext(character),
    );
    if (dualBonusBps <= 0) throw new Error('DUAL_CULTIVATION_SELECTED_METHOD_HAS_NO_RUNTIME_EFFECT');
    resolved.push({ character, abilities: selectedAbilities, dualBonusBps });
  }

  const femaleAverageCharm = femaleCharmTotal / resolved.length;
  const protagonistDualBonusBps = Math.min(
    DUAL_CULTIVATION_SCENE_RULESET_V1.maxSceneDualBonusBps,
    resolved.reduce((sum, row) => sum + row.dualBonusBps, 0),
  );
  return {
    rulesetId: DUAL_CULTIVATION_SCENE_RULESET_V1.id,
    durationHours,
    femaleAverageCharm,
    protagonistCharm,
    protagonist: buildContribution({
      character: protagonist,
      selectedAbilities: resolved.flatMap(row => row.abilities),
      charmBonusBps: resolveDualCultivationCharmBonusBps(femaleAverageCharm, true),
      dualBonusBps: protagonistDualBonusBps,
    }),
    participants: resolved.map(row => buildContribution({
      character: row.character,
      selectedAbilities: row.abilities,
      charmBonusBps: resolveDualCultivationCharmBonusBps(protagonistCharm, false),
      dualBonusBps: row.dualBonusBps,
    })),
  };
}

export function calculateDualCultivationSceneEpGain(
  contribution: DualCultivationGrowthContribution,
  durationHours: number,
): number {
  if (!Number.isInteger(durationHours) || durationHours <= 0
    || !Number.isFinite(contribution.totalEpPerHour) || contribution.totalEpPerHour < 0) {
    throw new Error('DUAL_CULTIVATION_GROWTH_INPUT_INVALID');
  }
  const gain = contribution.totalEpPerHour * durationHours;
  if (!Number.isFinite(gain) || gain < 0) throw new Error('DUAL_CULTIVATION_GROWTH_OVERFLOW');
  return gain;
}

/** The normal world Tick has already booked passive EP; apply only the scene remainder. */
export function calculateDualCultivationSceneAdditionalEpGain(
  contribution: DualCultivationGrowthContribution,
  durationHours: number,
): number {
  if (!Number.isInteger(durationHours) || durationHours <= 0
    || !Number.isFinite(contribution.baselinePassiveCultivationEpPerHour)
    || contribution.baselinePassiveCultivationEpPerHour < 0) {
    throw new Error('DUAL_CULTIVATION_PASSIVE_OFFSET_INPUT_INVALID');
  }
  const targetSceneGain = calculateDualCultivationSceneEpGain(contribution, durationHours);
  const alreadyBookedPassiveGain = contribution.baselinePassiveCultivationEpPerHour * durationHours;
  if (!Number.isFinite(alreadyBookedPassiveGain) || alreadyBookedPassiveGain < 0) {
    throw new Error('DUAL_CULTIVATION_PASSIVE_OFFSET_OVERFLOW');
  }
  return Math.max(0, targetSceneGain - alreadyBookedPassiveGain);
}

export function addDualCultivationSceneEp(currentEp: number, gain: number): number {
  if (!Number.isFinite(currentEp) || currentEp < 0 || !Number.isFinite(gain) || gain < 0) {
    throw new Error('DUAL_CULTIVATION_EP_INPUT_INVALID');
  }
  const next = currentEp + gain;
  if (!Number.isFinite(next)) throw new Error('DUAL_CULTIVATION_EP_OVERFLOW');
  return next;
}
