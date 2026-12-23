import { DamageType, type Character } from '../types';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { beginTurnTransaction, commitTurnTransaction, rollbackTurnTransaction } from './turnTransaction';
import { resolveBasicAttack, type CombatAttackResult } from './combatCalculator';
import { resolveTechniqueEffectProfileAtRuntime, resolveTechniqueRuntimeBonuses } from '../domain/techniqueRules';
import { buildTechniqueCapabilityContext } from '../domain/abilityRules';
import { isTechniqueProgressionCategory, resolveTechniqueRuntimeState, type TechniqueProgressionRecord } from '../domain/techniqueProgressionRules';

function resolveCharacter(identifier: string): Character | undefined {
  if (!identifier || typeof identifier !== 'string') return undefined;
  // Combat commands must resolve stable IDs only. Display names are not unique.
  return useCharacterStore.getState().getAllCharacters().find(character => character.characterId === identifier);
}

/** Executes a deterministic basic combat turn inside the shared rollback transaction. */
export async function executeCombatBasicAttack(input: {
  attackerId: string;
  defenderId: string;
  commandId?: string;
}): Promise<CombatAttackResult> {
  const commandId = input.commandId || `combat_${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`}`;
  const transactionId = await beginTurnTransaction('interaction');
  try {
    // Resolve after the rollback snapshot is reserved, so an older UI render
    // cannot resolve combat from a character state that changed while awaiting.
    const attacker = resolveCharacter(input.attackerId);
    const defender = resolveCharacter(input.defenderId);
    if (!attacker || !defender) throw new Error('战斗参与者不存在或角色 ID 无法解析');
    const result = resolveBasicAttack({
      commandId,
      attacker,
      defender,
      damageType: DamageType.PHYSICAL,
    });
    useCharacterStore.getState()._internal_updateCharacter(defender.characterId || defender.name, {
      combatResources: result.resources,
      combatStatus: result.defeated ? 'defeated' : 'active',
    }, {
      commandType: 'combat.resolve-basic-attack',
      origin: 'combat-engine',
      parameters: {
        commandId,
        attackerCharacterId: attacker.characterId || '',
        damageType: result.damageType,
        hit: result.hit,
        damage: result.damage,
        defeated: result.defeated,
      },
    });
    await commitTurnTransaction(transactionId);
    return result;
  } catch (error) {
    try { await rollbackTurnTransaction(transactionId); }
    catch (rollbackError) {
      const recovery = rollbackError instanceof Error ? rollbackError.message : String(rollbackError);
      throw new Error(`${error instanceof Error ? error.message : String(error)}；战斗回合回退失败：${recovery}`);
    }
    throw error;
  }
}

import '../domain/v214ModelExtensions';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { resolveCombatRound, type CombatDefenderAction, type CombatRoundResult } from '../domain/combatRoundRules';
import { buildCombatRoundSnapshot } from '../domain/combatSnapshot';
import { assertCombatSessionPairConsistency, resolveCombatEncounterId, resolveCombatSessionOutcome } from '../domain/combatSessionRules';
import { assertCombatEncounterIntent, COMBAT_POLICY_DEFAULTS_V1, getDefaultCombatSkillAward, resolveCombatEscape, resolveSparringStop, resolveSparringAffinityGain, getBattleSkillTierProjection, type CombatEncounterIntent } from '../domain/combatEncounterPolicy';
import { useRelationStore, getDirectedAffinity } from '../stores/useRelationStore';
import { normalizeAffinityRecords, applyAffinityDelta, mapSharedAffinityValueToState } from '../domain/affinityRules';
import { normalizeAbilityList, type AbilityRecord } from '../domain/abilityCatalog';
import { validateAbilityLearning, validateAbilitySlot, validateAbilityUse } from '../domain/abilityRules';
import { assertCombatAbilityConfigured } from '../domain/combatAbilityRules';

/** Full deterministic exchange with persisted combat session, effects and command-id idempotency. */
export async function executeCombatRound(input: {
  attackerId: string;
  defenderId: string;
  defenderAction?: CombatDefenderAction;
  /** Optional actor-owned learned ability. Omission preserves the legacy basic physical round. */
  abilityId?: string;
  commandId: string;
  /** Explicit encounter intent; legacy callers default to standard combat. */
  intent?: CombatEncounterIntent;
}): Promise<CombatRoundResult> {
  const encounterIntent: CombatEncounterIntent = input.intent || 'standard';
  if (encounterIntent !== 'standard' && encounterIntent !== 'sparring') throw new Error('未知战斗意图。');
  if (!input.commandId?.trim()) throw new Error('战斗回合必须提供稳定 commandId');
  if (input.abilityId !== undefined && (typeof input.abilityId !== 'string' || !input.abilityId.trim())) throw new Error('战斗能力必须提供有效 AbilityId。');
  const attackerBefore = resolveCharacter(input.attackerId);
  const defenderBefore = resolveCharacter(input.defenderId);
  if (!attackerBefore || !defenderBefore) throw new Error('战斗参与者不存在或角色 ID 无法解析');
  const savedA = attackerBefore.combatSession?.lastCommandId === input.commandId ? attackerBefore.combatSession.lastRoundResult : undefined;
  const savedD = defenderBefore.combatSession?.lastCommandId === input.commandId ? defenderBefore.combatSession.lastRoundResult : undefined;
  if (savedA || savedD) {
    if (!savedA || !savedD || JSON.stringify(savedA) !== JSON.stringify(savedD)) throw new Error('战斗回合幂等记录不一致，已阻止重复结算');
    const savedAbilityId = (savedA as Record<string, unknown>).abilityId;
    const savedIntent = attackerBefore.combatSession?.intent || 'standard';
    if (savedIntent !== encounterIntent) throw new Error('同一 commandId 不得改变战斗意图；已拒绝不一致重放。');
    if ((savedAbilityId || undefined) !== (input.abilityId || undefined)) throw new Error('同一 commandId 不得替换战斗能力；已拒绝不一致重放。');
    return savedA as unknown as CombatRoundResult;
  }

  return executeAuthoritativeMutation({
    mode: 'interaction', commandType: 'combat.resolve-round', actorId: attackerBefore.characterId || input.attackerId,
    targetId: defenderBefore.characterId || input.defenderId, commandId: input.commandId,
    origin: 'combat:deterministic-round',
    parameters: { attackerId: attackerBefore.characterId, defenderId: defenderBefore.characterId,
      defenderAction: input.defenderAction || 'none', basicAttackChannel: input.abilityId ? undefined : 'physical', abilityId: input.abilityId || null, intent: encounterIntent },
    mutate: () => {
      const attacker = resolveCharacter(input.attackerId);
      const defender = resolveCharacter(input.defenderId);
      if (!attacker || !defender) throw new Error('战斗提交前参与者已不存在');
      if (input.abilityId && (attacker.entityVersion !== attackerBefore.entityVersion || defender.entityVersion !== defenderBefore.entityVersion)) {
        throw new Error('战斗参与者版本已变化，请刷新状态后重新发起技能战斗命令。');
      }
      let usedAbility: AbilityRecord | undefined;
      let remainingSkillEnergy: number | undefined;
      let skillEnergyMax: number | undefined;
      let updatedAttackerSkills: AbilityRecord[] | undefined;
      let runtimeAbility: AbilityRecord | undefined;
      if (input.abilityId) {
        if (attacker.lifeStatus === 'deceased' || defender.lifeStatus === 'deceased') throw new Error('已故角色不能参与战斗。');
        const nowHours = useGameStore.getState().gameTimeInHours;
        const latestSkills = normalizeAbilityList(attacker.skills as unknown[], nowHours);
        usedAbility = latestSkills.find(skill => skill.id === input.abilityId);
        if (!usedAbility) throw new Error('攻击方未掌握该能力，或 AbilityId 不属于当前角色。');
        runtimeAbility = usedAbility;
        let learningAbility = usedAbility;
        if (isTechniqueProgressionCategory(usedAbility.category)) {
          const capabilityContext = buildTechniqueCapabilityContext(attacker);
          const runtime = resolveTechniqueRuntimeState(usedAbility as TechniqueProgressionRecord, capabilityContext);
          if (runtime.effectiveRuntimeTier < 1) throw new Error('该功法当前没有可运行的修为/精神等阶。');
          runtimeAbility = {
            ...usedAbility,
            tier: runtime.effectiveRuntimeTier,
            potentialTier: runtime.potentialTier,
            proficiency: runtime.proficiency,
            masteryRealm: runtime.masteryRealm,
            effectProfile: resolveTechniqueEffectProfileAtRuntime(
              usedAbility as unknown as Record<string, unknown>, capabilityContext,
            ) as AbilityRecord['effectProfile'],
          };
          // Already-learned legacy techniques have no V2 marker. Validate their
          // current use against a read-only V2-shaped eligibility projection so
          // old book-tier values do not become hidden current-stat use gates.
          learningAbility = {
            ...runtimeAbility,
            progressionModelVersion: 2,
            creditedUseCount: usedAbility.creditedUseCount ?? usedAbility.uses ?? 0,
          };
        }
        const aptitudeTiers = [attacker.combatStats.cultivationAptitude.tier, attacker.combatStats.spiritAptitude.tier, attacker.combatStats.enlightenmentAptitude.tier,
          attacker.combatStats.strengthAptitude.tier, attacker.combatStats.agilityAptitude.tier, attacker.combatStats.constitutionAptitude.tier,
          attacker.combatStats.goldAffinityAptitude.tier, attacker.combatStats.woodAffinityAptitude.tier, attacker.combatStats.waterAffinityAptitude.tier,
          attacker.combatStats.fireAffinityAptitude.tier, attacker.combatStats.earthAffinityAptitude.tier, attacker.combatStats.windAffinityAptitude.tier, attacker.combatStats.thunderAffinityAptitude.tier];
        const elementalAffinities = [['金', attacker.combatStats.goldAffinityAptitude], ['木', attacker.combatStats.woodAffinityAptitude], ['水', attacker.combatStats.waterAffinityAptitude],
          ['火', attacker.combatStats.fireAffinityAptitude], ['土', attacker.combatStats.earthAffinityAptitude], ['风', attacker.combatStats.windAffinityAptitude], ['雷', attacker.combatStats.thunderAffinityAptitude]]
          .filter(([, aptitude]) => (aptitude as { tier: number }).tier >= 2).map(([element]) => element as string);
        const learning = validateAbilityLearning(learningAbility, { enlightenmentTier: attacker.combatStats.enlightenment.tier, cultivationTier: attacker.combatStats.cultivationLevel.tier,
          learnedAbilityIds: latestSkills.map(skill => skill.id), aptitudeTiers, elementalAffinities,
          professionQualifications: latestSkills.map(skill => ({ category: skill.category, tier: skill.tier, type: skill.type })),
          gender: attacker.gender, isNpc: attacker.characterId !== useCharacterStore.getState().protagonistId });
        if (!learning.ok) throw new Error(learning.error || '能力前置条件不满足。');
        const resources = (attacker.combatResources || {}) as NonNullable<Character['combatResources']> & { currentSkillEnergy?: number; skillEnergyMax?: number };
        skillEnergyMax = Number.isFinite(resources.skillEnergyMax) ? resources.skillEnergyMax! : 10;
        const currentEnergy = Number.isFinite(resources.currentSkillEnergy) ? resources.currentSkillEnergy! : skillEnergyMax;
        const slotValidation = validateAbilitySlot(latestSkills, usedAbility.id, usedAbility.slotIndex);
        if (!slotValidation.ok) throw new Error(slotValidation.error || '技能栏位状态无效。');
        const useValidation = validateAbilityUse({ ability: usedAbility, currentEnergy, nowHours });
        if (!useValidation.ok) throw new Error(useValidation.error || '技能当前不可施展。');
        const profile = assertCombatAbilityConfigured(runtimeAbility || usedAbility);
        if (!profile.isAttack) throw new Error('该能力属于非攻击用途；位移、治疗、防御、控制等效果须待独立效果契约完成后才能进入战斗回合。');
        remainingSkillEnergy = currentEnergy - usedAbility.resourceCost;
        updatedAttackerSkills = latestSkills.map(skill => skill.id === usedAbility!.id ? { ...skill, lastUsedAtHours: nowHours, uses: skill.uses + 1 } : skill);
      }
      const sessionId = resolveCombatEncounterId({
        attackerCharacterId: attacker.characterId!, defenderCharacterId: defender.characterId!,
        attackerSession: attacker.combatSession, defenderSession: defender.combatSession,
        // The command executor handles replay before mutation; a fresh ID is
        // minted only for a genuinely new encounter, never for an active round.
        newEncounterId: `encounter_${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`}`,
      });
      for (const [character, opponentId] of [[attacker, defender.characterId!], [defender, attacker.characterId!]] as const) {
        if (character.combatSession?.status === 'active'
          && (character.combatSession.id !== sessionId || character.combatSession.opponentCharacterId !== opponentId)) {
          throw new Error(`${character.name} 已处于另一场未结束战斗，不能并行开战`);
        }
      }
      const continuingEncounter = attacker.combatSession?.status === 'active'
        && defender.combatSession?.status === 'active'
        && attacker.combatSession.id === sessionId && defender.combatSession.id === sessionId;
      if (continuingEncounter && (attacker.combatSession?.intent || 'standard') !== encounterIntent) {
        throw new Error('同一活动遭遇不能在普通战与切磋之间切换。');
      }
      if (!continuingEncounter && encounterIntent === 'sparring') {
        const affinityA = getDirectedAffinity(attacker.name, defender.name);
        const affinityD = getDirectedAffinity(defender.name, attacker.name);
        assertCombatEncounterIntent({ intent: encounterIntent, affinity: { initiatorToOpponent: affinityA as number, opponentToInitiator: affinityD as number } });
      }
      const snapshot = buildCombatRoundSnapshot({
        // A terminal/absent prior session is not the new encounter's turn clock.
        // Keep legacy active-session turns intact; reset only at the new boundary.
        attacker: continuingEncounter ? attacker : { ...attacker, combatSession: undefined },
        defender: continuingEncounter ? defender : { ...defender, combatSession: undefined },
        attackerEffects: attacker.combatEffects || [], defenderEffects: defender.combatEffects || [],
      });
      let result = resolveCombatRound({
        commandId: input.commandId, attacker: snapshot.attacker, defender: snapshot.defender,
        attackerEffects: snapshot.attackerEffects, defenderEffects: snapshot.defenderEffects,
        defenderAction: input.defenderAction || 'none',
        ...(runtimeAbility ? { ability: runtimeAbility } : {}),
      });
      let sparringTerminal = false;
      if (encounterIntent === 'sparring') {
        const stop = resolveSparringStop({
          attackerExternal: result.attackerResources.currentExternalHealth,
          attackerInternal: result.attackerResources.currentInternalHealth,
          attackerMaxExternal: snapshot.attacker.combatStats.totalExternalHealth,
          attackerMaxInternal: snapshot.attacker.combatStats.totalInternalHealth,
          defenderExternal: result.defenderResources.currentExternalHealth,
          defenderInternal: result.defenderResources.currentInternalHealth,
          defenderMaxExternal: snapshot.defender.combatStats.totalExternalHealth,
          defenderMaxInternal: snapshot.defender.combatStats.totalInternalHealth,
        });
        sparringTerminal = stop.stop;
        result = {
          ...result,
          attackerResources: { ...result.attackerResources, currentExternalHealth: stop.attackerExternal, currentInternalHealth: stop.attackerInternal },
          defenderResources: { ...result.defenderResources, currentExternalHealth: stop.defenderExternal, currentInternalHealth: stop.defenderInternal },
          attackerDefeated: false,
          defenderDefeated: false,
          winnerCharacterId: stop.stop
            ? stop.attackerReached === stop.defenderReached ? null : stop.attackerReached ? defender.characterId! : attacker.characterId!
            : null,
        };
      }
      if (usedAbility && !result.abilityAttack) {
        // Opening defeat/stun can prevent the action; an unexecuted ability is not charged or counted as used.
        remainingSkillEnergy = undefined;
        updatedAttackerSkills = undefined;
      }
      const now = useGameStore.getState().gameTimeInHours;
      const lifecycle = resolveCombatSessionOutcome({ attackerCharacterId: attacker.characterId!, defenderCharacterId: defender.characterId!,
        attackerDefeated: result.attackerDefeated, defenderDefeated: result.defenderDefeated, winnerCharacterId: result.winnerCharacterId });
      const statusA = lifecycle.attackerStatus;
      const statusD = lifecycle.defenderStatus;
      const effectiveStatusA = encounterIntent === 'sparring'
        ? (!sparringTerminal ? 'active' : result.winnerCharacterId ? (result.winnerCharacterId === attacker.characterId ? 'won' : 'lost') : 'draw')
        : statusA;
      const effectiveStatusD = encounterIntent === 'sparring'
        ? (!sparringTerminal ? 'active' : result.winnerCharacterId ? (result.winnerCharacterId === defender.characterId ? 'won' : 'lost') : 'draw')
        : statusD;
      const sessionA = { id: sessionId, opponentCharacterId: defender.characterId!, turn: result.turn,
        startedAtHours: attacker.combatSession?.id === sessionId ? attacker.combatSession.startedAtHours : now,
        status: statusA, intent: encounterIntent, lastCommandId: input.commandId, lastRoundResult: result as unknown as Record<string, unknown> };
      const sessionD = { id: sessionId, opponentCharacterId: attacker.characterId!, turn: result.turn,
        startedAtHours: defender.combatSession?.id === sessionId ? defender.combatSession.startedAtHours : now,
        status: statusD, intent: encounterIntent, lastCommandId: input.commandId, lastRoundResult: result as unknown as Record<string, unknown> };
      const effectiveSessionA = { ...sessionA, status: effectiveStatusA };
      const effectiveSessionD = { ...sessionD, status: effectiveStatusD };
      // Use the effective terminal projection. Sparring intentionally leaves combatStatus
      // active/undefeated, so the ordinary defeat lifecycle remains active even when
      // the sparring stop-line has produced a terminal won/lost/draw encounter.
      const encounterFinished = effectiveStatusA !== 'active' && effectiveStatusD !== 'active';
      const currentAProgress = attacker.battleSkillProgression || { schemaVersion: 1 as const, experience: 0, tier: 0, masteryRealm: 0, settlementReceipts: [] as string[] };
      const currentDProgress = defender.battleSkillProgression || { schemaVersion: 1 as const, experience: 0, tier: 0, masteryRealm: 0, settlementReceipts: [] as string[] };
      const xpOutcomeA = effectiveStatusA === 'won' ? 'win' : effectiveStatusA === 'lost' ? 'loss' : effectiveStatusA === 'draw' ? 'draw' : 'escaped';
      const xpOutcomeD = effectiveStatusD === 'won' ? 'win' : effectiveStatusD === 'lost' ? 'loss' : effectiveStatusD === 'draw' ? 'draw' : 'escaped';
      const hasReceiptA = currentAProgress.settlementReceipts.includes(sessionId);
      const hasReceiptD = currentDProgress.settlementReceipts.includes(sessionId);
      if (encounterFinished && hasReceiptA !== hasReceiptD) throw new Error('战斗技巧成长结算凭证不一致，拒绝重复或单边结算。');
      const nextProgress = (current: typeof currentAProgress, outcome: 'win' | 'loss' | 'draw' | 'escaped') => {
        if (!encounterFinished || current.settlementReceipts.includes(sessionId)) return current;
        const experience = current.experience + getDefaultCombatSkillAward(encounterIntent, outcome);
        const { tier, masteryRealm } = getBattleSkillTierProjection(experience);
        return { schemaVersion: 1 as const, ruleId: COMBAT_POLICY_DEFAULTS_V1.battleSkill.ruleId, experience, tier, masteryRealm, settlementReceipts: [...current.settlementReceipts, sessionId].slice(-200) };
      };
      const nextAProgress = nextProgress(currentAProgress, xpOutcomeA);
      const nextDProgress = nextProgress(currentDProgress, xpOutcomeD);
      // Sparring affinity is a directed pair fact. Read from RelationEdge SSOT,
      // update both directions in this same enclosing command transaction, and
      // keep Character.affinities as a compatibility projection only.
      const sparringAffinityPlan = encounterFinished && encounterIntent === 'sparring'
        ? (() => {
            const gains = resolveSparringAffinityGain({
              actorInterest: attacker.sparringInterest ?? 50,
              recipientInterest: defender.sparringInterest ?? 50,
            });
            const currentAToB = getDirectedAffinity(attacker.name, defender.name);
            const currentBToA = getDirectedAffinity(defender.name, attacker.name);
            return {
              aToB: applyAffinityDelta(currentAToB, gains.actorGain),
              bToA: applyAffinityDelta(currentBToA, gains.recipientGain),
            };
          })()
        : undefined;
      const projectAffinity = (character: Character, targetName: string, value: number) => {
        const rows = normalizeAffinityRecords(character.affinities || []);
        const next = rows.filter(row => row.targetName !== targetName);
        next.push({ targetName, affinityValue: value, state: mapSharedAffinityValueToState(value) });
        return next;
      };
      const attackerAffinityProjection = sparringAffinityPlan
        ? projectAffinity(attacker, defender.name, sparringAffinityPlan.aToB) : undefined;
      const defenderAffinityProjection = sparringAffinityPlan
        ? projectAffinity(defender, attacker.name, sparringAffinityPlan.bToA) : undefined;
      const attackerResourcesWithSkill = { ...((attacker.combatResources || {}) as Record<string, unknown>), ...result.attackerResources,
        ...(remainingSkillEnergy !== undefined ? { currentSkillEnergy: remainingSkillEnergy, skillEnergyMax } : {}) };
      useCharacterStore.getState()._internal_updateCharacter(attacker.characterId!, {
        ...(updatedAttackerSkills ? { skills: updatedAttackerSkills } : {}),
        combatResources: attackerResourcesWithSkill as Character['combatResources'],
        combatEffects: result.attackerEffects,
        combatStatus: result.attackerDefeated ? 'defeated' : 'active',
        combatSession: effectiveSessionA,
        ...(encounterFinished ? { battleSkillProgression: nextAProgress } : {}),
        ...(attackerAffinityProjection ? { affinities: attackerAffinityProjection } : {}),
      }, { commandType: 'combat.resolve-round', origin: 'combat:attacker-resolution',
        parameters: { commandId: input.commandId, turn: result.turn, damageTaken: result.counterAttack?.damage || 0, defeated: result.attackerDefeated, abilityId: input.abilityId || null } });
      useCharacterStore.getState()._internal_updateCharacter(defender.characterId!, {
        combatResources: result.defenderResources,
        combatEffects: result.defenderEffects,
        combatStatus: result.defenderDefeated ? 'defeated' : 'active',
        combatSession: effectiveSessionD,
        ...(encounterFinished ? { battleSkillProgression: nextDProgress } : {}),
        ...(defenderAffinityProjection ? { affinities: defenderAffinityProjection } : {}),
      }, { commandType: 'combat.resolve-round', origin: 'combat:defender-resolution',
        parameters: { commandId: input.commandId, turn: result.turn, damageTaken: result.abilityAttack?.damage ?? result.attack?.damage ?? 0, defeated: result.defenderDefeated, abilityId: input.abilityId || null } });

      if (sparringAffinityPlan) {
        const relations = useRelationStore.getState();
        relations.setAffinity(attacker.name, defender.name, sparringAffinityPlan.aToB);
        relations.setAffinity(defender.name, attacker.name, sparringAffinityPlan.bToA);
      }
      // Independent authoritative readback: both combatants must reflect the same
      // deterministic result before the surrounding transaction may commit.
      const committedAttacker = resolveCharacter(attacker.characterId!);
      const committedDefender = resolveCharacter(defender.characterId!);
      const assertReadback = (character: Character | undefined, expected: {
        resources: Record<string, unknown>;
        effects: typeof result.attackerEffects;
        status: 'active' | 'defeated';
        session: typeof effectiveSessionA;
      }, label: string) => {
        if (!character
          || character.combatStatus !== expected.status
          || !character.combatResources
          || character.combatResources.currentExternalHealth !== expected.resources.currentExternalHealth
          || character.combatResources.currentInternalHealth !== expected.resources.currentInternalHealth
          || JSON.stringify(character.combatEffects || []) !== JSON.stringify(expected.effects)
          || JSON.stringify(character.combatSession) !== JSON.stringify(expected.session)) {
          throw new Error(`战斗${label}提交后回读与确定性结算不一致，已触发事务回滚。`);
        }
      };
      assertReadback(committedAttacker, {
        resources: attackerResourcesWithSkill as Record<string, unknown>, effects: result.attackerEffects,
        status: result.attackerDefeated ? 'defeated' : 'active', session: effectiveSessionA,
      }, '攻击方');
      assertReadback(committedDefender, {
        resources: result.defenderResources as unknown as Record<string, unknown>, effects: result.defenderEffects,
        status: result.defenderDefeated ? 'defeated' : 'active', session: effectiveSessionD,
      }, '防守方');
      // Cross-entity invariant: independent readbacks must also form one coherent
      // paired encounter before the transaction is allowed to commit.
      if (!committedAttacker?.combatSession || !committedDefender?.combatSession) {
        throw new Error('战斗双方会话回读缺失，已触发事务回滚。');
      }
      assertCombatSessionPairConsistency({
        attackerCharacterId: attacker.characterId!, defenderCharacterId: defender.characterId!,
        attackerSession: committedAttacker.combatSession,
        defenderSession: committedDefender.combatSession,
      });
      if (encounterFinished && (!committedAttacker?.battleSkillProgression || !committedDefender?.battleSkillProgression
        || JSON.stringify(committedAttacker.battleSkillProgression) !== JSON.stringify(nextAProgress)
        || JSON.stringify(committedDefender.battleSkillProgression) !== JSON.stringify(nextDProgress))) {
        throw new Error('战斗技巧经验结算回读不一致，已触发事务回滚。');
      }
      if (sparringAffinityPlan) {
        const edgeAToB = getDirectedAffinity(attacker.name, defender.name);
        const edgeBToA = getDirectedAffinity(defender.name, attacker.name);
        const readbackAAffinity = normalizeAffinityRecords(committedAttacker?.affinities || []).find(row => row.targetName === defender.name)?.affinityValue;
        const readbackBAffinity = normalizeAffinityRecords(committedDefender?.affinities || []).find(row => row.targetName === attacker.name)?.affinityValue;
        if (edgeAToB !== sparringAffinityPlan.aToB || edgeBToA !== sparringAffinityPlan.bToA
          || readbackAAffinity !== sparringAffinityPlan.aToB || readbackBAffinity !== sparringAffinityPlan.bToA) {
          throw new Error('切磋双方好感权威边及角色投影读回不一致，事务回滚。');
        }
      }
      if (input.abilityId && updatedAttackerSkills) {
        const readbackSkills = committedAttacker ? normalizeAbilityList(committedAttacker.skills as unknown[], useGameStore.getState().gameTimeInHours) : [];
        const readbackAbility = readbackSkills.find(skill => skill.id === input.abilityId);
        const readbackResources = (committedAttacker?.combatResources || {}) as NonNullable<Character['combatResources']> & { currentSkillEnergy?: number };
        if (!readbackAbility || readbackAbility.uses !== (usedAbility!.uses + 1)
          || readbackAbility.lastUsedAtHours !== useGameStore.getState().gameTimeInHours
          || readbackResources.currentSkillEnergy !== remainingSkillEnergy) {
          throw new Error('战斗技能使用次数、冷却时间或技能能量回读不一致，已触发事务回滚。');
        }
      }
      return result;
    },
  });
}


/** Escape is a deterministic encounter command; the world rule pack is versioned in domain policy. */
export async function executeCombatEscape(input: { actorId: string; opponentId: string; commandId: string }): Promise<{ escaped: boolean; agilityDifference: number; successBasisPoints: number; ruleId: string }> {
  if (!input.commandId?.trim()) throw new Error('逃跑命令必须提供稳定 commandId。');
  const actorBefore = resolveCharacter(input.actorId);
  const opponentBefore = resolveCharacter(input.opponentId);
  if (!actorBefore || !opponentBefore || !actorBefore.characterId || !opponentBefore.characterId) throw new Error('逃跑参与者不存在。');
  const savedA = actorBefore.combatSession?.lastCommandId === input.commandId ? actorBefore.combatSession.lastRoundResult : undefined;
  const savedB = opponentBefore.combatSession?.lastCommandId === input.commandId ? opponentBefore.combatSession.lastRoundResult : undefined;
  if (savedA || savedB) {
    if (!savedA || !savedB || JSON.stringify(savedA) !== JSON.stringify(savedB)) throw new Error('逃跑命令幂等记录不一致。');
    return savedA as unknown as { escaped: boolean; agilityDifference: number; successBasisPoints: number; ruleId: string };
  }
  return executeAuthoritativeMutation({
    mode: 'interaction', commandType: 'combat.resolve-round', actorId: actorBefore.characterId, targetId: opponentBefore.characterId,
    commandId: input.commandId, origin: 'combat:agility-escape',
    parameters: { actorId: actorBefore.characterId, opponentId: opponentBefore.characterId },
    mutate: () => {
      const actor = resolveCharacter(input.actorId); const opponent = resolveCharacter(input.opponentId);
      if (!actor?.combatSession || !opponent?.combatSession) throw new Error('双方不存在可继续的战斗会话。');
      assertCombatSessionPairConsistency({ attackerCharacterId: actor.characterId!, defenderCharacterId: opponent.characterId!,
        attackerSession: actor.combatSession, defenderSession: opponent.combatSession });
      if (actor.combatSession.status !== 'active' || opponent.combatSession.status !== 'active') throw new Error('只有进行中的常规战可以尝试逃跑。');
      if ((actor.combatSession.intent || 'standard') !== 'standard') throw new Error('切磋不允许逃跑处置。');
      const agilityScore = (character: Character) => {
        const stat = character.combatStats.agility;
        if (!stat || !Number.isFinite(stat.tier) || !Number.isFinite(stat.subTier)) throw new Error('逃跑判定缺少有效敏捷数值。');
        const baseScore = stat.tier * 5 + stat.subTier;
        const bonuses = resolveTechniqueRuntimeBonuses(character as unknown as Record<string, unknown>);
        const speedBonusBps = Math.max(bonuses.escapeSpeedBonusBps, bonuses.movementSpeedBonusBps);
        return baseScore * (10_000 + speedBonusBps) / 10_000;
      };
      // Stable FNV-1a roll: replaying the same command always produces the same result.
      let hash = 2166136261;
      for (const char of input.commandId) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
      const roll = (hash >>> 0) % 10_000;
      const result = resolveCombatEscape({ actorAgility: agilityScore(actor), pursuerAgility: agilityScore(opponent),
        deterministicRollBasisPoints: roll, rules: COMBAT_POLICY_DEFAULTS_V1.escape });
      const escaped = result.escaped;
      const nextTurn = Math.max(actor.combatSession.turn, opponent.combatSession.turn) + 1;
      const shared = { escaped, agilityDifference: result.agilityDifference,
        successBasisPoints: COMBAT_POLICY_DEFAULTS_V1.escape.bands.find(b => result.agilityDifference >= b.minDifference && (b.maxDifference === null || result.agilityDifference <= b.maxDifference))!.successBasisPoints,
        ruleId: result.ruleId };
      const statusActor = escaped ? 'escaped' as const : 'active' as const;
      const statusOpponent = escaped ? 'won' as const : 'active' as const;
      const sessionActor = { ...actor.combatSession, turn: nextTurn, status: statusActor, lastCommandId: input.commandId, lastRoundResult: shared };
      const sessionOpponent = { ...opponent.combatSession, turn: nextTurn, status: statusOpponent, lastCommandId: input.commandId, lastRoundResult: shared };
      const currentActorProgress = actor.battleSkillProgression || { schemaVersion: 1 as const, experience: 0, tier: 0, masteryRealm: 0, settlementReceipts: [] as string[] };
      const currentOpponentProgress = opponent.battleSkillProgression || { schemaVersion: 1 as const, experience: 0, tier: 0, masteryRealm: 0, settlementReceipts: [] as string[] };
      const nextProgress = (current: typeof currentActorProgress, award: number) => {
        if (!escaped || current.settlementReceipts.includes(actor.combatSession!.id)) return current;
        const experience = current.experience + award;
        return { schemaVersion: 1 as const, ruleId: COMBAT_POLICY_DEFAULTS_V1.battleSkill.ruleId, experience,
          ...getBattleSkillTierProjection(experience),
          settlementReceipts: [...current.settlementReceipts, actor.combatSession!.id].slice(-200) };
      };
      const nextActorProgress = nextProgress(currentActorProgress, getDefaultCombatSkillAward('standard', 'escaped'));
      const nextOpponentProgress = nextProgress(currentOpponentProgress, getDefaultCombatSkillAward('standard', 'win'));
      useCharacterStore.getState()._internal_updateCharacter(actor.characterId!, { combatSession: sessionActor,
        ...(escaped ? { battleSkillProgression: nextActorProgress } : {}) },
        { commandType: 'combat.resolve-round', origin: 'combat:escape-actor', parameters: { commandId: input.commandId, ...shared } });
      useCharacterStore.getState()._internal_updateCharacter(opponent.characterId!, { combatSession: sessionOpponent,
        ...(escaped ? { battleSkillProgression: nextOpponentProgress } : {}) },
        { commandType: 'combat.resolve-round', origin: 'combat:escape-opponent', parameters: { commandId: input.commandId, ...shared } });
      const readActor = resolveCharacter(actor.characterId!); const readOpponent = resolveCharacter(opponent.characterId!);
      if (!readActor?.combatSession || !readOpponent?.combatSession
        || JSON.stringify(readActor.combatSession) !== JSON.stringify(sessionActor)
        || JSON.stringify(readOpponent.combatSession) !== JSON.stringify(sessionOpponent)
        || (escaped && (JSON.stringify(readActor.battleSkillProgression) !== JSON.stringify(nextActorProgress)
          || JSON.stringify(readOpponent.battleSkillProgression) !== JSON.stringify(nextOpponentProgress)))) throw new Error('逃跑双方会话或成长读回不一致，事务回滚。');
      assertCombatSessionPairConsistency({ attackerCharacterId: actor.characterId!, defenderCharacterId: opponent.characterId!,
        attackerSession: readActor.combatSession, defenderSession: readOpponent.combatSession });
      return shared;
    },
  });
}
