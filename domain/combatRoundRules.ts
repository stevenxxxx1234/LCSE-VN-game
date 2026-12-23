import { DamageType } from '../types';
import type { CombatStatusEffect } from './v214ModelExtensions';
import type { CombatantSnapshot } from './combatSnapshot';
import type { AbilityRecord } from './abilityCatalog';
import { resolveCombatAbilityAttack, type CombatAbilityAttackResult } from './combatAbilityExecutor';
import { resolveBasicAttack, type CombatAttackResult, type CombatResources } from '../services/combatCalculator';

export type CombatDefenderAction = 'counter' | 'guard' | 'none';
export interface CombatRoundInput {
  commandId: string;
  attacker: CombatantSnapshot;
  defender: CombatantSnapshot;
  attackerEffects?: readonly CombatStatusEffect[];
  defenderEffects?: readonly CombatStatusEffect[];
  defenderAction: CombatDefenderAction;
  /** When supplied, the attack is resolved from this actor-owned ability; omitted preserves the legacy physical attack exactly. */
  ability?: Pick<AbilityRecord, 'id' | 'name' | 'category' | 'subCategory' | 'damageMode' | 'elementalAffinity' | 'effectProfile'>;
}
export interface CombatRoundResult {
  commandId: string;
  abilityId?: string;
  turn: number;
  openingDamage: number;
  attack: CombatAttackResult | null;
  abilityAttack?: CombatAbilityAttackResult;
  counterAttack: CombatAttackResult | null;
  attackerResources: CombatResources;
  defenderResources: CombatResources;
  attackerEffects: CombatStatusEffect[];
  defenderEffects: CombatStatusEffect[];
  attackerDefeated: boolean;
  defenderDefeated: boolean;
  winnerCharacterId: string | null;
}

function clamp(value: number, min: number, max: number): number { return Math.max(min, Math.min(max, value)); }
function readResources(character: CombatantSnapshot): CombatResources {
  const rawMaxExternal = character.combatStats.totalExternalHealth;
  const rawMaxInternal = character.combatStats.totalInternalHealth;
  if (typeof rawMaxExternal !== 'number' || !Number.isFinite(rawMaxExternal)
    || typeof rawMaxInternal !== 'number' || !Number.isFinite(rawMaxInternal)) {
    throw new Error('战斗双方生命上限必须是有限数值');
  }
  const maxExternal = Math.max(1, rawMaxExternal);
  const maxInternal = Math.max(1, rawMaxInternal);
  const current = character.combatResources || { currentExternalHealth: maxExternal, currentInternalHealth: maxInternal };
  if (!Number.isFinite(current.currentExternalHealth) || !Number.isFinite(current.currentInternalHealth)) throw new Error('战斗生命资源必须是有限数值');
  return { currentExternalHealth: clamp(current.currentExternalHealth, 0, maxExternal), currentInternalHealth: clamp(current.currentInternalHealth, 0, maxInternal) };
}
function tickEffects(effects: readonly CombatStatusEffect[] = [], resources: CombatResources): { effects: CombatStatusEffect[]; activeEffects: CombatStatusEffect[]; resources: CombatResources; stunned: boolean } {
  const nextResources = { ...resources };
  const nextEffects: CombatStatusEffect[] = [];
  const activeEffects: CombatStatusEffect[] = [];
  let stunned = false;
  for (const effect of effects) {
    if (!effect || !effect.id || !Number.isInteger(effect.remainingTurns) || effect.remainingTurns <= 0
      || !Number.isFinite(effect.magnitude) || effect.magnitude < 0) continue;
    activeEffects.push({ ...effect });
    if (effect.type === 'bleeding') nextResources.currentExternalHealth = Math.max(0, nextResources.currentExternalHealth - Math.round(effect.magnitude));
    if (effect.type === 'stunned') stunned = true;
    if (effect.remainingTurns > 1) nextEffects.push({ ...effect, remainingTurns: effect.remainingTurns - 1 });
  }
  return { effects: nextEffects, activeEffects, resources: nextResources, stunned };
}
function combatantWithEffects(character: CombatantSnapshot, effects: readonly CombatStatusEffect[]): CombatantSnapshot {
  const exposed = effects.filter(effect => effect.type === 'exposed').reduce((sum, effect) => sum + effect.magnitude, 0);
  return { ...character, combatStats: { ...character.combatStats, totalDodgeRate: Math.max(0, character.combatStats.totalDodgeRate - exposed) } };
}
function withGuard(character: CombatantSnapshot, effects: readonly CombatStatusEffect[]): CombatantSnapshot {
  const guard = effects.filter(effect => effect.type === 'guarded').reduce((sum, effect) => sum + effect.magnitude, 0);
  if (guard <= 0) return character;
  const stats = { ...character.combatStats };
  // The current panel exposes only a basic physical attack. Ability-driven
  // energy/mental defence is resolved by the P4 ability executor, not a UI toggle.
  stats.totalExternalDamageReduction += guard;
  return { ...character, combatStats: stats };
}
function safeEffects(input: readonly CombatStatusEffect[] | undefined): CombatStatusEffect[] {
  const seen = new Set<string>();
  const result: CombatStatusEffect[] = [];
  for (const effect of input || []) {
    if (!effect || typeof effect.id !== 'string' || !effect.id.trim() || seen.has(effect.id)) throw new Error('战斗状态效果 ID 缺失或重复');
    if (!['bleeding', 'stunned', 'guarded', 'exposed'].includes(effect.type)
      || !Number.isInteger(effect.remainingTurns) || effect.remainingTurns < 1 || effect.remainingTurns > 99
      || !Number.isFinite(effect.magnitude) || effect.magnitude < 0 || effect.magnitude > 1_000_000) throw new Error('战斗状态效果数据无效');
    seen.add(effect.id); result.push({ ...effect });
  }
  return result;
}

/**
 * Deterministic one-round exchange. It resolves opening status ticks, one attack,
 * and an optional counter/guard action. No AI output is trusted as a result.
 */
export function resolveCombatRound(input: CombatRoundInput): CombatRoundResult {
  if (!input.commandId?.trim()) throw new Error('战斗回合 commandId 不能为空');
  if (!['counter', 'guard', 'none'].includes(input.defenderAction)) throw new Error('未知的防守行动');
  const attacker = input.attacker; const defender = input.defender;
  if (!attacker.characterId || !defender.characterId || attacker.characterId === defender.characterId) throw new Error('战斗双方必须具有不同的稳定角色 ID');
  if (attacker.lifeStatus === 'deceased' || defender.lifeStatus === 'deceased') throw new Error('已故角色不能参与战斗');
  if (attacker.combatStatus === 'defeated' || defender.combatStatus === 'defeated') throw new Error('已结束的战斗不能继续执行新回合');
  const attackerOpening = tickEffects(safeEffects(input.attackerEffects), readResources(attacker));
  const defenderOpening = tickEffects(safeEffects(input.defenderEffects), readResources(defender));
  const attackerDefeatedAtStart = attackerOpening.resources.currentExternalHealth <= 0 || attackerOpening.resources.currentInternalHealth <= 0;
  const defenderDefeatedAtStart = defenderOpening.resources.currentExternalHealth <= 0 || defenderOpening.resources.currentInternalHealth <= 0;
  if (attackerDefeatedAtStart || defenderDefeatedAtStart) {
    return {
      commandId: input.commandId, ...(input.ability ? { abilityId: input.ability.id } : {}), turn: Math.max(1, (attacker.combatSession?.turn || defender.combatSession?.turn || 0) + 1),
      openingDamage: Math.max(0, readResources(attacker).currentExternalHealth - attackerOpening.resources.currentExternalHealth)
        + Math.max(0, readResources(attacker).currentInternalHealth - attackerOpening.resources.currentInternalHealth)
        + Math.max(0, readResources(defender).currentExternalHealth - defenderOpening.resources.currentExternalHealth)
        + Math.max(0, readResources(defender).currentInternalHealth - defenderOpening.resources.currentInternalHealth),
      attack: null, counterAttack: null,
      attackerResources: attackerOpening.resources, defenderResources: defenderOpening.resources,
      attackerEffects: attackerOpening.effects, defenderEffects: defenderOpening.effects,
      attackerDefeated: attackerDefeatedAtStart, defenderDefeated: defenderDefeatedAtStart,
      winnerCharacterId: attackerDefeatedAtStart === defenderDefeatedAtStart ? null : attackerDefeatedAtStart ? defender.characterId : attacker.characterId,
    };
  }
  const damageType = DamageType.PHYSICAL;
  if (attackerOpening.stunned) {
    return { commandId: input.commandId, ...(input.ability ? { abilityId: input.ability.id } : {}), turn: Math.max(1, (attacker.combatSession?.turn || defender.combatSession?.turn || 0) + 1),
      openingDamage: Math.max(0, readResources(attacker).currentExternalHealth - attackerOpening.resources.currentExternalHealth)
        + Math.max(0, readResources(attacker).currentInternalHealth - attackerOpening.resources.currentInternalHealth)
        + Math.max(0, readResources(defender).currentExternalHealth - defenderOpening.resources.currentExternalHealth)
        + Math.max(0, readResources(defender).currentInternalHealth - defenderOpening.resources.currentInternalHealth),
      attack: null, counterAttack: null, attackerResources: attackerOpening.resources, defenderResources: defenderOpening.resources,
      attackerEffects: attackerOpening.effects, defenderEffects: defenderOpening.effects, attackerDefeated: false, defenderDefeated: false, winnerCharacterId: null };
  }
  const defenderActionEffects = input.defenderAction === 'guard'
    ? [...defenderOpening.activeEffects, { id: `${input.commandId}:guard`, type: 'guarded' as const, remainingTurns: 1, magnitude: 100, sourceCharacterId: defender.characterId }]
    : defenderOpening.activeEffects;
  const guardedDefender = withGuard(combatantWithEffects(defender, defenderActionEffects), defenderActionEffects);
  let attack: CombatAttackResult | null;
  let abilityAttack: CombatAbilityAttackResult | undefined;
  if (input.ability) {
    abilityAttack = resolveCombatAbilityAttack({ commandId: `${input.commandId}:ability`, ability: input.ability,
      attacker, defender: guardedDefender, defenderResources: defenderOpening.resources });
    if (abilityAttack.outcome !== 'attack' || abilityAttack.components.length === 0) {
      throw new Error('非攻击能力尚无正式战斗效果契约，不能作为战斗攻击回合提交。');
    }
    attack = abilityAttack.components[0];
  } else {
    // Keep the established no-ability physical attack path unchanged.
    attack = resolveBasicAttack({ commandId: `${input.commandId}:attack`, attacker, defender: guardedDefender,
      defenderResources: defenderOpening.resources, damageType });
  }
  let attackerResources = attackerOpening.resources;
  let defenderResources = abilityAttack ? abilityAttack.resources : attack!.resources;
  let attackerEffects = attackerOpening.effects;
  let defenderEffects = defenderOpening.effects;
  const attackHit = abilityAttack ? abilityAttack.hit : Boolean(attack?.hit);
  const attackDamage = abilityAttack ? abilityAttack.damage : (attack?.damage || 0);
  if (attackHit && attackDamage > 0 && !defenderEffects.some(effect => effect.type === 'exposed')) {
    defenderEffects = [...defenderEffects, { id: `${input.commandId}:exposed`, type: 'exposed', remainingTurns: 1, magnitude: 5, sourceCharacterId: attacker.characterId }];
  }
  const defenderDefeatedAfterAttack = defenderResources.currentExternalHealth <= 0 || defenderResources.currentInternalHealth <= 0;
  let counterAttack: CombatAttackResult | null = null;
  if (!defenderDefeatedAfterAttack && input.defenderAction === 'counter' && !defenderOpening.stunned) {
    counterAttack = resolveBasicAttack({ commandId: `${input.commandId}:counter`, attacker: combatantWithEffects(defender, defenderOpening.activeEffects),
      defender: combatantWithEffects(attacker, attackerOpening.activeEffects), defenderResources: attackerResources, damageType });
    attackerResources = counterAttack.resources;
  }
  const attackerDefeated = attackerResources.currentExternalHealth <= 0 || attackerResources.currentInternalHealth <= 0;
  const defenderDefeated = defenderResources.currentExternalHealth <= 0 || defenderResources.currentInternalHealth <= 0;
  return {
    commandId: input.commandId, ...(input.ability ? { abilityId: input.ability.id } : {}),
    turn: Math.max(1, (attacker.combatSession?.turn || defender.combatSession?.turn || 0) + 1),
    openingDamage: Math.max(0, readResources(attacker).currentExternalHealth - attackerOpening.resources.currentExternalHealth)
      + Math.max(0, readResources(defender).currentExternalHealth - defenderOpening.resources.currentExternalHealth),
    attack, ...(abilityAttack ? { abilityAttack } : {}), counterAttack, attackerResources, defenderResources,
    attackerEffects, defenderEffects, attackerDefeated, defenderDefeated,
    winnerCharacterId: attackerDefeated === defenderDefeated ? null : attackerDefeated ? defender.characterId : attacker.characterId,
  };
}
