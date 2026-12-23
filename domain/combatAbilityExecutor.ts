import { DamageType } from '../types';
import type { AbilityRecord } from './abilityCatalog';
import { assertCombatAbilityConfigured, resolveCombatAbilityProfile } from './combatAbilityRules';
import { calculateAbilityAttackMultiplierBps, resolveTechniqueEffectProfileAtRuntime, resolveTechniqueModeForAbility } from './techniqueRules';
import { isTechniqueProgressionCategory, resolveTechniqueRuntimeState, type TechniqueProgressionRecord } from './techniqueProgressionRules';
import { isFemaleGenderLabel } from './genderRules';
import type { CombatantSnapshot } from './combatSnapshot';
import { resolveBasicAttack, type CombatAttackResult, type CombatResources } from '../services/combatCalculator';

export interface CombatAbilityAttackResult {
  commandId: string;
  abilityId: string;
  channel: ReturnType<typeof resolveCombatAbilityProfile>['channel'];
  outcome: 'attack' | 'non_attack';
  components: CombatAttackResult[];
  hit: boolean;
  damage: number;
  resources: CombatResources;
}

function scaledAttacker(attacker: CombatantSnapshot, physicalRatio: number, energyRatio: number): CombatantSnapshot {
  return {
    ...attacker,
    combatStats: {
      ...attacker.combatStats,
      totalPhysicalDamage: attacker.combatStats.totalPhysicalDamage * physicalRatio,
      totalEnergyDamage: attacker.combatStats.totalEnergyDamage * energyRatio,
    },
  };
}

function abilityScaledAttacker(attacker: CombatantSnapshot, ability: Pick<AbilityRecord, 'id' | 'name' | 'category' | 'subCategory' | 'damageMode' | 'elementalAffinity' | 'effectProfile'> & Partial<Pick<AbilityRecord, 'tier' | 'potentialTier' | 'progressionModelVersion' | 'masteryRealm' | 'proficiency' | 'uses' | 'creditedUseCount' | 'qualityTier' | 'femaleOnly' | 'dualCultivation' | 'femaleNpcOnly' | 'effectMode' | 'techniqueModeOrigin' | 'templateId' | 'templateVersion'>>, channel: ReturnType<typeof resolveCombatAbilityProfile>['channel']): CombatantSnapshot {
  // Legacy combat-category skills retain exact V20.68 damage parity. New cultivation/spirit techniques
  // use their own tier/quality progression without changing the base combat calculator.
  if (ability.category === 'combat') return attacker;
  const context = {
    cultivationTier: Number(attacker.combatStats.cultivationLevel?.tier),
    spiritTier: Number(attacker.combatStats.spirit?.tier ?? 0),
    enlightenmentTier: Number(attacker.combatStats.enlightenment?.tier ?? 1),
  };
  let effectiveTier = Number(ability.tier);
  let effectiveProfile: Record<string, unknown> = ability.effectProfile || {};
  if (isTechniqueProgressionCategory(ability.category)) {
    // Hydrated AbilityRecords normally contain proficiency, but older imported
    // combat fixtures/saves may omit it. The legacy V1 contract defines that
    // absence as zero progress; V2 remains strict because its progress fields
    // are authoritative and versioned.
    const progressionRecord = ability.progressionModelVersion === 2
      ? ability
      : {
        ...ability,
        proficiency: typeof ability.proficiency === 'number' && Number.isFinite(ability.proficiency)
          ? ability.proficiency : 0,
      };
    const state = resolveTechniqueRuntimeState(progressionRecord as unknown as TechniqueProgressionRecord, context);
    if (state.effectiveRuntimeTier < 1) throw new Error('该功法当前没有可运行的修为/精神等阶。');
    effectiveTier = state.effectiveRuntimeTier;
    effectiveProfile = resolveTechniqueEffectProfileAtRuntime(
      progressionRecord as unknown as Record<string, unknown>, context,
    );
  }
  const abilityMultiplier = calculateAbilityAttackMultiplierBps({ tier: effectiveTier, qualityTier: Number(ability.qualityTier) }) / 10_000;
  let elementalMultiplier = 1;
  if (['technique', 'secret_art'].includes(ability.category) && (channel === 'elemental_energy' || channel === 'hybrid')) {
    const keys: Record<string, keyof CombatantSnapshot['combatStats']> = {
      '金': 'goldAffinityAptitude', '木': 'woodAffinityAptitude', '水': 'waterAffinityAptitude',
      '火': 'fireAffinityAptitude', '土': 'earthAffinityAptitude', '风': 'windAffinityAptitude', '雷': 'thunderAffinityAptitude',
    };
    const tiers = (ability.elementalAffinity || []).map(element => Number((attacker.combatStats[keys[element]] as { tier?: number } | undefined)?.tier) || 1);
    const bestTier = Math.max(1, ...tiers);
    elementalMultiplier = 1 + (bestTier - 1) * 0.05;
  }
  const profile = effectiveProfile;
  // A killing method is an active attack. Its mastery modifier belongs to
  // this AbilityRecord's execution, never to the Character-wide passive combat
  // projection. This preserves per-skill identity and prevents equipped methods
  // from amplifying unrelated attacks through the shared base-stat snapshot.
  const masteryDamageBonusBps = typeof profile.combatDamageBonusBps === 'number'
    && Number.isFinite(profile.combatDamageBonusBps)
    ? Math.max(0, Math.min(30_000, profile.combatDamageBonusBps)) : 0;
  const burstBonusBps = ability.category === 'secret_art' && typeof profile.burstDamageBonusBps === 'number' && Number.isFinite(profile.burstDamageBonusBps)
    ? Math.max(0, Math.min(30_000, profile.burstDamageBonusBps)) : 0;
  const techniqueDamageMultiplier = (10_000 + masteryDamageBonusBps + burstBonusBps) / 10_000;
  return {
    ...attacker,
    combatStats: {
      ...attacker.combatStats,
      totalPhysicalDamage: attacker.combatStats.totalPhysicalDamage * abilityMultiplier * techniqueDamageMultiplier,
      totalEnergyDamage: attacker.combatStats.totalEnergyDamage * abilityMultiplier * elementalMultiplier * techniqueDamageMultiplier,
      totalMentalDamage: attacker.combatStats.totalMentalDamage * abilityMultiplier * techniqueDamageMultiplier,
    },
  };
}

/**
 * Deterministic channel executor for already-learned abilities. It consumes only
 * the V20.66-derived combatStats and the existing hit/resistance calculator.
 * It deliberately does not mutate ability usage, cooldown or skill energy; those
 * belong to the authoritative command service and are checked at commit time.
 */
export function resolveCombatAbilityAttack(input: {
  commandId: string;
  ability: Pick<AbilityRecord, 'id' | 'name' | 'category' | 'subCategory' | 'damageMode' | 'elementalAffinity' | 'effectProfile'> & Partial<Pick<AbilityRecord, 'tier' | 'potentialTier' | 'progressionModelVersion' | 'masteryRealm' | 'proficiency' | 'uses' | 'creditedUseCount' | 'qualityTier' | 'femaleOnly' | 'dualCultivation' | 'femaleNpcOnly' | 'effectMode' | 'techniqueModeOrigin' | 'templateId' | 'templateVersion'>>;
  attacker: CombatantSnapshot;
  defender: CombatantSnapshot;
  defenderResources?: CombatResources;
}): CombatAbilityAttackResult {
  if (typeof input.commandId !== 'string' || !input.commandId.trim()) throw new Error('战斗能力 commandId 不能为空。');
  if (input.attacker.characterId === input.defender.characterId) throw new Error('角色不能对自己发动战斗能力。');
  if (input.attacker.lifeStatus === 'deceased' || input.defender.lifeStatus === 'deceased') throw new Error('已故角色不能参与战斗能力结算。');
  const dualMarked = input.ability.dualCultivation === true || input.ability.subCategory === '双修'
    || input.ability.effectProfile?.techniqueEffectKind === 'dualCultivation';
  if (dualMarked) throw new Error('DUAL_SCENE_CONTEXT_REQUIRED');
  if (input.ability.femaleOnly === true
    && !isFemaleGenderLabel(input.attacker.gender)) throw new Error('该能力为女性专属，男性角色不能在战斗中使用。');
  if (input.ability.femaleNpcOnly === true
    && !isFemaleGenderLabel(input.attacker.gender)) throw new Error('该能力仅限女性 NPC 使用。');
  if (isTechniqueProgressionCategory(input.ability.category)
    && resolveTechniqueModeForAbility(input.ability as unknown as Record<string, unknown>) !== 'active') {
    throw new Error('TECHNIQUE_MODE_NOT_ACTIVE_ATTACK');
  }
  const profile = assertCombatAbilityConfigured(input.ability);
  if (!profile.isAttack) {
    return { commandId: input.commandId, abilityId: profile.abilityId, channel: profile.channel,
      outcome: 'non_attack', components: [], hit: false, damage: 0,
      resources: input.defenderResources || {
        currentExternalHealth: input.defender.combatResources?.currentExternalHealth ?? input.defender.combatStats.totalExternalHealth,
        currentInternalHealth: input.defender.combatResources?.currentInternalHealth ?? input.defender.combatStats.totalInternalHealth,
      } };
  }

  const attack = (damageType: DamageType, commandSuffix: string, attacker = input.attacker, resources = input.defenderResources) =>
    resolveBasicAttack({ commandId: `${input.commandId}:${commandSuffix}`, attacker, defender: input.defender,
      defenderResources: resources, damageType });
  const poweredAttacker = abilityScaledAttacker(input.attacker, input.ability, profile.channel);

  let components: CombatAttackResult[];
  if (profile.channel === 'physical') {
    components = [attack(DamageType.PHYSICAL, 'physical', poweredAttacker)];
  } else if (profile.channel === 'elemental_energy' || profile.channel === 'pure_energy') {
    components = [attack(DamageType.ENERGY, 'energy', poweredAttacker)];
  } else if (profile.channel === 'mental') {
    components = [attack(DamageType.MENTAL, 'mental', poweredAttacker)];
  } else if (profile.channel === 'hybrid') {
    const physicalRatio = input.ability.effectProfile?.physicalRatio;
    const energyRatio = input.ability.effectProfile?.energyRatio;
    if (typeof physicalRatio !== 'number' || typeof energyRatio !== 'number'
      || !Number.isFinite(physicalRatio) || !Number.isFinite(energyRatio)
      || physicalRatio < 0 || energyRatio < 0 || physicalRatio > 1 || energyRatio > 1
      || Math.abs(physicalRatio + energyRatio - 1) > 1e-6) {
      throw new Error('混合战技必须明确配置 physicalRatio 与 energyRatio，均在 0-1 且总和为 1；未配置时拒绝结算。');
    }
    const physical = attack(DamageType.PHYSICAL, 'hybrid-physical', scaledAttacker(poweredAttacker, physicalRatio, 0));
    const energy = attack(DamageType.ENERGY, 'hybrid-energy', scaledAttacker(poweredAttacker, 0, energyRatio), physical.resources);
    components = [physical, energy];
  } else {
    throw new Error('该能力的战斗通道尚未具备确定性执行器。');
  }
  const last = components[components.length - 1];
  return { commandId: input.commandId, abilityId: profile.abilityId, channel: profile.channel,
    outcome: 'attack', components, hit: components.some(component => component.hit),
    damage: components.reduce((sum, component) => sum + component.damage, 0), resources: last.resources };
}
