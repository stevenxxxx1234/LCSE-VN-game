import { DamageType, type Character } from '../types';

export interface CombatResources {
  currentExternalHealth: number;
  currentInternalHealth: number;
}

export interface CombatAttackRequest {
  commandId: string;
  attacker: Pick<Character, 'characterId' | 'name' | 'combatStats' | 'combatStatus'>;
  defender: Pick<Character, 'characterId' | 'name' | 'combatStats' | 'combatResources' | 'combatStatus'>;
  defenderResources?: CombatResources;
  damageType: DamageType;
}

export interface CombatAttackResult {
  commandId: string;
  attackerCharacterId: string;
  defenderCharacterId: string;
  damageType: DamageType;
  hit: boolean;
  hitChance: number;
  roll: number;
  rawDamage: number;
  damage: number;
  remainingExternalHealth: number;
  remainingInternalHealth: number;
  defeated: boolean;
  resources: CombatResources;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function deterministicRoll(seed: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % 10000 / 100; // [0, 100)
}

function finiteStat(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`Invalid combat stat: ${label}`);
  return value;
}

function resourceFor(character: CombatAttackRequest['defender']): CombatResources {
  const maxExternal = Math.max(1, finiteStat(character.combatStats.totalExternalHealth, 'totalExternalHealth'));
  const maxInternal = Math.max(1, finiteStat(character.combatStats.totalInternalHealth, 'totalInternalHealth'));
  const currentExternal = character.combatResources?.currentExternalHealth ?? maxExternal;
  const currentInternal = character.combatResources?.currentInternalHealth ?? maxInternal;
  return {
    currentExternalHealth: clamp(finiteStat(currentExternal, 'currentExternalHealth'), 0, maxExternal),
    currentInternalHealth: clamp(finiteStat(currentInternal, 'currentInternalHealth'), 0, maxInternal),
  };
}

/**
 * Deterministic first-slice, turn-based basic attack resolver.
 * Hit chance is clamped to 5–95%; resistance uses a diminishing-return curve
 * (damage × 100 / (100 + resistance)). No model decides hit, damage, or defeat.
 */
export function resolveBasicAttack(request: CombatAttackRequest): CombatAttackResult {
  const { attacker, defender, damageType, commandId } = request;
  if (typeof commandId !== 'string' || !commandId.trim()) throw new Error('Combat commandId is required');
  if (!attacker.characterId || !defender.characterId) throw new Error('Combatants must have stable character IDs');
  if (attacker.characterId === defender.characterId) throw new Error('A character cannot attack itself');
  if (!Object.values(DamageType).includes(damageType)) throw new Error('Unsupported damage type');
  if (attacker.combatStatus === 'defeated') throw new Error('Defeated characters cannot attack');
  if (defender.combatStatus === 'defeated') throw new Error('Target has already been defeated');

  const resources = request.defenderResources ?? resourceFor(defender as CombatAttackRequest['defender']);
  if (resources.currentExternalHealth <= 0 || resources.currentInternalHealth <= 0) throw new Error('Target has already lost one of its combat health pools');

  const statsA = attacker.combatStats;
  const statsD = defender.combatStats;
  const hitRate = finiteStat(statsA.totalHitRate, 'attacker.totalHitRate');
  const dodgeRate = finiteStat(statsD.totalDodgeRate, 'defender.totalDodgeRate');
  const hitChance = clamp(hitRate - dodgeRate, 5, 95);
  const roll = deterministicRoll(commandId);
  const hit = roll < hitChance;

  const isPhysical = damageType === DamageType.PHYSICAL;
  const isMental = damageType === DamageType.MENTAL;
  const rawDamage = Math.max(0, finiteStat(isPhysical ? statsA.totalPhysicalDamage : isMental ? statsA.totalMentalDamage : statsA.totalEnergyDamage, 'attacker.damage'));
  const energyResistance = statsD.totalEnergyDamageReduction ?? statsD.totalInternalDamageReduction;
  const resistance = Math.max(0, finiteStat(
    isPhysical ? statsD.totalExternalDamageReduction : isMental ? statsD.totalInternalDamageReduction : energyResistance,
    'defender.damageReduction',
  ));
  const damage = hit && rawDamage > 0 ? Math.max(1, Math.round(rawDamage * 100 / (100 + resistance))) : 0;

  const next = { ...resources };
  if (damage > 0) {
    if (isPhysical) next.currentExternalHealth = Math.max(0, next.currentExternalHealth - damage);
    else next.currentInternalHealth = Math.max(0, next.currentInternalHealth - damage);
  }
  const defeated = next.currentExternalHealth <= 0 || next.currentInternalHealth <= 0;

  return {
    commandId,
    attackerCharacterId: attacker.characterId,
    defenderCharacterId: defender.characterId,
    damageType,
    hit,
    hitChance,
    roll,
    rawDamage,
    damage,
    remainingExternalHealth: next.currentExternalHealth,
    remainingInternalHealth: next.currentInternalHealth,
    defeated,
    resources: next,
  };
}
