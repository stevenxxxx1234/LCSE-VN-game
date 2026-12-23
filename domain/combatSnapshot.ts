import type { Character } from '../types';
import type { CombatSessionState, CombatStatusEffect } from './v214ModelExtensions';
import type { TechniqueLoadoutV1 } from './techniqueRules';

/**
 * Immutable-by-convention input boundary for deterministic combat rules.
 * Presentation-only and unrelated character fields are intentionally excluded.
 */
export interface CombatantSnapshot {
  characterId: string;
  name: string;
  gender?: Character['gender'];
  lifeStatus?: Character['lifeStatus'];
  combatStatus?: Character['combatStatus'];
  combatStats: Character['combatStats'];
  combatResources?: Character['combatResources'];
  combatSession?: CombatSessionState;
  /** Detached equipment selection; only the deterministic combat executor may consume it. */
  activeTechniqueLoadout?: TechniqueLoadoutV1;
}

export interface CombatRoundSnapshot {
  attacker: CombatantSnapshot;
  defender: CombatantSnapshot;
  attackerEffects: CombatStatusEffect[];
  defenderEffects: CombatStatusEffect[];
}

const REQUIRED_COMBAT_NUMBERS = [
  'totalExternalHealth', 'totalInternalHealth', 'totalHitRate', 'totalDodgeRate',
  'totalPhysicalDamage', 'totalEnergyDamage', 'totalMentalDamage',
  'totalExternalDamageReduction', 'totalInternalDamageReduction',
] as const;

function copyCombatant(character: Character): CombatantSnapshot {
  if (!character || typeof character.characterId !== 'string' || !character.characterId.trim()) {
    throw new Error('战斗参与者缺少稳定 CharacterId。');
  }
  if (typeof character.name !== 'string' || !character.name.trim()) throw new Error('战斗参与者缺少有效名称。');
  if (!character.combatStats || typeof character.combatStats !== 'object') throw new Error('战斗参与者缺少权威战斗属性投影。');
  for (const key of REQUIRED_COMBAT_NUMBERS) {
    const value = character.combatStats[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`战斗快照字段 ${key} 必须是有限数值。`);
  }
  if (character.combatResources) {
    for (const key of ['currentExternalHealth', 'currentInternalHealth'] as const) {
      const value = character.combatResources[key];
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`战斗快照资源 ${key} 必须是有限数值。`);
    }
  }
  return {
    characterId: character.characterId,
    name: character.name,
    gender: character.gender,
    lifeStatus: character.lifeStatus,
    combatStatus: character.combatStatus,
    combatStats: { ...character.combatStats },
    combatResources: character.combatResources ? { ...character.combatResources } : undefined,
    combatSession: character.combatSession ? { ...character.combatSession } : undefined,
    activeTechniqueLoadout: character.activeTechniqueLoadout ? {
      schemaVersion: 1,
      killing: [...character.activeTechniqueLoadout.killing],
      movement: [...character.activeTechniqueLoadout.movement],
      defense: [...character.activeTechniqueLoadout.defense],
      auxiliary: [...character.activeTechniqueLoadout.auxiliary],
      secretArt: [...character.activeTechniqueLoadout.secretArt],
    } : undefined,
  };
}

export function buildCombatRoundSnapshot(input: {
  attacker: Character;
  defender: Character;
  attackerEffects?: readonly CombatStatusEffect[];
  defenderEffects?: readonly CombatStatusEffect[];
}): CombatRoundSnapshot {
  const attacker = copyCombatant(input.attacker);
  const defender = copyCombatant(input.defender);
  if (attacker.characterId === defender.characterId) throw new Error('战斗双方必须具有不同的稳定角色 ID。');
  return {
    attacker,
    defender,
    attackerEffects: (input.attackerEffects || []).map(effect => ({ ...effect })),
    defenderEffects: (input.defenderEffects || []).map(effect => ({ ...effect })),
  };
}
