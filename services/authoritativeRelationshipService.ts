import type { AutonomousAffinityRecord, Character, CharacterRelationshipRecord } from '../types';
import { mergeRelationshipPresentationFields, normalizeRelationshipPresentations, normalizeRelationshipTypeLabels, validateRelationshipProposals, groupRelationshipProposalsByPair, buildRelationshipProposalWritePlan, filterRelationshipProposalBatchForMarriageConflict, type RelationshipPresentationInput } from '../domain/relationshipPresentation';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { affinityBonusFromRelationTypes } from './characterLifecycle';
import { mapAffinityValueToState } from './systemCalculator';
import { useRelationStore } from '../stores/useRelationStore';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { buildChangedAffinityPairProjections, buildRelationshipPairProjections, pruneOrphanedRelationEdgeIds } from '../domain/relationshipProjection';
import { isRelationshipBlockedByProtagonistExclusive } from '../domain/characterPolicyRules';
import { normalizeAffinityRecords } from '../domain/affinityRules';
import { getMarriageExclusivityError, isMarriageRelationshipType } from '../domain/relationshipBonusRules';
import { assertRelationshipPairReadback } from '../domain/relationshipPairReadback';
import { executeRelationshipPairProjectionWrites, mustAbortParentForRelationshipPairFailure } from '../domain/relationshipPairMutation';
import { assertRelationshipPairPreconditions } from '../domain/relationshipPairPreconditions';
import { hasActiveTurnTransaction } from './turnTransaction';

function bumpAffinity(list: AutonomousAffinityRecord[], targetName: string, bonus: number): AutonomousAffinityRecord[] {
  const next = normalizeAffinityRecords(list);
  const index = next.findIndex(item => item.targetName === targetName);
  if (index >= 0) {
    const value = Math.max(next[index].affinityValue, bonus);
    next[index] = { targetName, affinityValue: value, state: mapAffinityValueToState(value) };
  } else if (bonus > 0) {
    next.push({ targetName, affinityValue: bonus, state: mapAffinityValueToState(bonus) });
  }
  return next;
}

/**
 * 唯一正式关系写入入口：角色双向投影与 RelationEdge SSOT 在同一个
 * GameCommand + 回合快照事务内提交。Story / Erotic 两种交互仍共享此关系数据。
 */
export interface RelationshipPairSyncOptions {
  /** Preserve already-seeded affinity values for initial bootstrap paths that historically used neutral zero rows. */
  affinityPolicy?: 'apply-initial-bonus' | 'preserve-current';
}

export async function syncRelationshipPair(
  aName: string,
  bName: string,
  relationTypes: string[],
  presentationDetails?: readonly RelationshipPresentationInput[],
  options: RelationshipPairSyncOptions = {},
): Promise<void> {
  const expectedWorldVersion = useGameStore.getState().worldVersion || 0;
  const types = normalizeRelationshipTypeLabels(relationTypes);
  const normalizedDetails = normalizeRelationshipPresentations(types, presentationDetails);
  const state = useCharacterStore.getState();
  const a = state.getAllCharacters().find(character => character.name === aName);
  const b = state.getAllCharacters().find(character => character.name === bName);
  if (!a || !b || a.characterId === b.characterId || a.name === b.name) throw new Error('关系双方必须是两个不同且已存在的角色');
  // ECS hydration assigns stable CharacterIds and entity versions to every live Character.
  // Refuse a name-only fallback here: persisted RelationEdge keys remain names, but
  // prepared command identity must be bound to the exact two Character entities.
  assertRelationshipPairPreconditions({
    expectedWorldVersion, actualWorldVersion: expectedWorldVersion,
    endpointA: a, endpointB: b, currentCharacters: state.getAllCharacters(),
  });
  if (isRelationshipBlockedByProtagonistExclusive(a, b, state.protagonistId)) {
    throw new Error('该女性 NPC 已设置为主角专属，不能与其他男性 NPC 建立相识、好感或关系。');
  }
  const preserveAffinity = options.affinityPolicy === 'preserve-current';
  const bonus = preserveAffinity ? 0 : affinityBonusFromRelationTypes(types);
  if (types.some(isMarriageRelationshipType)) {
    const conflict = getMarriageExclusivityError(a, b, state.getAllCharacters(), Object.values(useRelationStore.getState().edges));
    if (conflict) throw new Error(conflict);
  }

  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'relationship.set',
    actorId: a.characterId!, targetId: b.characterId!,
    origin: 'relationship:sync-pair', expectedWorldVersion,
    parameters: { aCharacterId: a.characterId!, bCharacterId: b.characterId!, aName, bName, tags: types, presentationTypes: [...normalizedDetails.keys()], affinityPolicy: preserveAffinity ? 'preserve-current' : 'apply-initial-bonus' },
    mutate: () => {
      const current = useCharacterStore.getState();
      const { latestA, latestB } = assertRelationshipPairPreconditions({
        expectedWorldVersion, actualWorldVersion: useGameStore.getState().worldVersion || 0,
        endpointA: a, endpointB: b, currentCharacters: current.getAllCharacters(),
      });
      if (types.some(isMarriageRelationshipType)) {
        const marriageConflict = getMarriageExclusivityError(latestA, latestB, current.getAllCharacters(), Object.values(useRelationStore.getState().edges));
        if (marriageConflict) throw new Error(marriageConflict);
      }

      const existingA = (latestA.relationships || []).filter(item => item.with === bName);
      const existingB = (latestB.relationships || []).filter(item => item.with === aName);
      const nextA: CharacterRelationshipRecord[] = [
        ...(latestA.relationships || []).filter(item => item.with !== bName),
        ...types.map(type => {
          const detail = normalizedDetails.get(type);
          const prior = existingA.find(item => item.type === type);
          if (!detail) return prior ? { ...prior, with: bName, type } : { with: bName, type };
          return {
            with: bName,
            type,
            ...mergeRelationshipPresentationFields(prior, detail, 'A_TO_B'),
          };
        }),
      ];
      const nextB: CharacterRelationshipRecord[] = [
        ...(latestB.relationships || []).filter(item => item.with !== aName),
        ...types.map(type => {
          const detail = normalizedDetails.get(type);
          const prior = existingB.find(item => item.type === type);
          if (!detail) return prior ? { ...prior, with: aName, type } : { with: aName, type };
          return {
            with: aName,
            type,
            ...mergeRelationshipPresentationFields(prior, detail, 'B_TO_A'),
          };
        }),
      ];
      const nextAAffinities = preserveAffinity ? (latestA.affinities || []) : bumpAffinity(latestA.affinities || [], bName, bonus);
      const nextBAffinities = preserveAffinity ? (latestB.affinities || []) : bumpAffinity(latestB.affinities || [], aName, bonus);
      const relations = useRelationStore.getState();
      const previousEdge = relations.getEdge(aName, bName);
      const previousAToB = previousEdge
        ? (previousEdge.a === aName ? previousEdge.aToB : previousEdge.bToA)
        : undefined;
      const previousBToA = previousEdge
        ? (previousEdge.a === bName ? previousEdge.aToB : previousEdge.bToA)
        : undefined;
      const nextAaffinity = (preserveAffinity ? normalizeAffinityRecords(latestA.affinities || []) : nextAAffinities).find(item => item.targetName === bName);
      const nextBaffinity = (preserveAffinity ? normalizeAffinityRecords(latestB.affinities || []) : nextBAffinities).find(item => item.targetName === aName);

      executeRelationshipPairProjectionWrites({
        writeCharacterA: () => current._internal_updateCharacter(latestA.characterId!, {
          relationships: nextA,
          affinities: nextAAffinities,
        }, { origin: 'relationship:pair-a', parameters: { otherCharacterId: latestB.characterId!, tags: types, affinityPolicy: preserveAffinity ? 'preserve-current' : 'apply-initial-bonus' } }),
        writeCharacterB: () => current._internal_updateCharacter(latestB.characterId!, {
          relationships: nextB,
          affinities: nextBAffinities,
        }, { origin: 'relationship:pair-b', parameters: { otherCharacterId: latestA.characterId!, tags: types, affinityPolicy: preserveAffinity ? 'preserve-current' : 'apply-initial-bonus' } }),
        writeRelationEdge: () => {
          relations.setTags(aName, bName, types);
          if (preserveAffinity) {
            // setTags historically applies an initial tag bonus when it creates an
            // edge. For a descriptor-only edit, restore each direction from its
            // existing Character projection, then the prior Edge, else neutral 0.
            relations.setAffinity(aName, bName, previousEdge ? (previousAToB ?? 0) : (nextAaffinity?.affinityValue ?? 0));
            relations.setAffinity(bName, aName, previousEdge ? (previousBToA ?? 0) : (nextBaffinity?.affinityValue ?? 0));
          } else {
            if (nextAaffinity) relations.setAffinity(aName, bName, nextAaffinity.affinityValue);
            if (nextBaffinity) relations.setAffinity(bName, aName, nextBaffinity.affinityValue);
          }
        },
        readbackAndAssert: () => {
          // Verify all three projections before the enclosing transaction can commit.
          const readbackCharacters = useCharacterStore.getState().getAllCharacters();
          const readbackA = readbackCharacters.find(character => character.characterId === latestA.characterId);
          const readbackB = readbackCharacters.find(character => character.characterId === latestB.characterId);
          const readbackEdge = useRelationStore.getState().getEdge(aName, bName);
          if (!readbackA || !readbackB) throw new Error('关系对读回失败：角色端点在写入后不可见');
          const readbackAAffinity = normalizeAffinityRecords(readbackA.affinities || []).find(item => item.targetName === bName)?.affinityValue;
          const readbackBAffinity = normalizeAffinityRecords(readbackB.affinities || []).find(item => item.targetName === aName)?.affinityValue;
          assertRelationshipPairReadback({
            aName, bName, expectedTypes: types,
            aRelationships: readbackA.relationships || [],
            bRelationships: readbackB.relationships || [],
            edge: readbackEdge,
            aAffinity: readbackAAffinity,
            bAffinity: readbackBAffinity,
          });
        },
      });
      return undefined;
    },
  });
}

/**
 * Collect the currently observed labels for one pair across both character
 * projections and the edge projection. This is a compatibility read helper;
 * it does not decide authority or mutate any source.
 */
export function collectCurrentRelationshipPairTypes(aName: string, bName: string): string[] {
  const characters = useCharacterStore.getState().getAllCharacters();
  const a = characters.find(character => character.name === aName);
  const b = characters.find(character => character.name === bName);
  const edgeTypes = useRelationStore.getState().getEdge(aName, bName)?.tags || [];
  return [...new Set([
    ...(a?.relationships || []).filter(row => row.with === bName).map(row => String(row.type || '').trim()).filter(Boolean),
    ...(b?.relationships || []).filter(row => row.with === aName).map(row => String(row.type || '').trim()).filter(Boolean),
    ...edgeTypes.map(type => String(type || '').trim()).filter(Boolean),
  ])];
}

/**
 * Apply AI-generated relationship candidates through the same authoritative
 * pair writer. AI output is accepted only when both endpoints are registered
 * and its exact evidence text appears in the supplied accepted narrative.
 */
export async function applyGeneratedRelationshipCandidatesForCharacter(
  sourceName: string,
  candidates: readonly { with: string; type: string; selfIdentity?: string; otherIdentity?: string; fullDescription?: string; evidence: string }[],
  evidenceText: string,
): Promise<number> {
  const initialCharacters = useCharacterStore.getState().getAllCharacters();
  const initialSource = initialCharacters.find(character => character.name === sourceName);
  if (!initialSource || !Array.isArray(candidates) || !candidates.length) return 0;
  const proposals = validateRelationshipProposals(
    candidates.map(candidate => ({
      source: sourceName,
      target: candidate.with,
      type: candidate.type,
      sourceIdentity: candidate.selfIdentity,
      targetIdentity: candidate.otherIdentity,
      fullDescription: candidate.fullDescription,
      evidence: candidate.evidence,
    })),
    evidenceText,
    initialCharacters.map(character => character.name),
  );
  let applied = 0;
  for (const originalBatch of groupRelationshipProposalsByPair(proposals)) {
    const characters = useCharacterStore.getState().getAllCharacters();
    // Recheck both current identity availability and normalized-name collisions
    // immediately before the pair-level write, not only at model-ingress time.
    const liveProposals = validateRelationshipProposals(
      originalBatch,
      evidenceText,
      characters.map(character => character.name),
    );
    if (liveProposals.length !== originalBatch.length) continue;
    const liveBatch = groupRelationshipProposalsByPair(liveProposals)[0];
    if (!liveBatch) continue;
    const source = characters.find(character => character.name === liveBatch[0].source);
    const target = characters.find(character => character.name === liveBatch[0].target);
    if (!source || !target || source.characterId === target.characterId) continue;
    const existingTypes = collectCurrentRelationshipPairTypes(source.name, target.name);
    const plan = buildRelationshipProposalWritePlan(liveBatch, existingTypes);
    if (!plan || !plan.newProposals.length) continue;
    if (plan.exceedsTypeLimit) {
      console.warn('[relationship-candidate] pair batch exceeds the 32-label limit; no labels were applied', {
        source: plan.source, target: plan.target, existingTypeCount: existingTypes.length,
        proposedTypeCount: plan.newProposals.length,
      });
      continue;
    }
    const marriageConflict = plan.nextTypes.some(isMarriageRelationshipType)
      ? getMarriageExclusivityError(source, target, characters, Object.values(useRelationStore.getState().edges))
      : null;
    const policyPlan = filterRelationshipProposalBatchForMarriageConflict(
      plan.newProposals, existingTypes, !!marriageConflict,
    );
    if (policyPlan.rejectedMarriageTypes.length) {
      console.warn('[relationship-candidate] conflicting marriage labels rejected without changing unrelated policy scope', {
        source: plan.source, target: plan.target, types: policyPlan.rejectedMarriageTypes, reason: marriageConflict,
      });
    }
    if (policyPlan.rejectAllForExistingMarriageConflict || !policyPlan.acceptedProposals.length) continue;
    const acceptedPlan = buildRelationshipProposalWritePlan(policyPlan.acceptedProposals, existingTypes);
    if (!acceptedPlan || acceptedPlan.exceedsTypeLimit || !acceptedPlan.newProposals.length) continue;
    try {
      await syncRelationshipPair(acceptedPlan.source, acceptedPlan.target, acceptedPlan.nextTypes, acceptedPlan.details);
      applied += acceptedPlan.newProposals.length;
    } catch (error) {
      // A nested parent has no pair-local savepoint. Never swallow a failure
      // after projection writes began, or the parent could commit a half-pair.
      if (mustAbortParentForRelationshipPairFailure(error, hasActiveTurnTransaction())) throw error;
      // The authoritative writer rechecks policy and transaction version inside
      // the mutation; a race/conflict rejects this pair batch fail-closed.
      console.warn('[relationship-candidate] rejected by authoritative rules', {
        source: acceptedPlan.source, target: acceptedPlan.target, types: acceptedPlan.newProposals.map(item => item.type),
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return applied;
}

/** Legacy-named adapter retained for existing UI callers. */
export async function syncProtagonistRelations(npcName: string, relationTypes: string[]): Promise<void> {
  const hero = useCharacterStore.getState().getProtagonist();
  if (!hero || hero.name === npcName) return;
  await syncRelationshipPair(npcName, hero.name, relationTypes);
}

/** Delete a directed affinity pair; optionally remove the mirrored relationship tags too. */
export async function removeAffinityPair(aName: string, bName: string, clearRelationships = true): Promise<void> {
  const expectedWorldVersion = useGameStore.getState().worldVersion || 0;
  const characters = useCharacterStore.getState().getAllCharacters();
  const a = characters.find(character => character.name === aName);
  const b = characters.find(character => character.name === bName);
  if (!a && !b) return;
  const actorId = a?.characterId || a?.name || b?.characterId || b?.name || 'system';
  const targetId = b && a ? (b.characterId || null) : null;

  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'relationship.remove', actorId, targetId,
    origin: 'relationship:remove-pair', expectedWorldVersion,
    parameters: {
      aCharacterId: a?.characterId || a?.name || null,
      bCharacterId: b?.characterId || b?.name || null,
      aName, bName, clearRelationships,
    },
    mutate: () => {
      const current = useCharacterStore.getState();
      const latestA = current.getAllCharacters().find(character => character.name === aName);
      const latestB = current.getAllCharacters().find(character => character.name === bName);
      if (latestA) current._internal_updateCharacter(latestA.characterId || latestA.name, {
        affinities: (latestA.affinities || []).filter(item => item.targetName !== bName),
        ...(clearRelationships ? { relationships: (latestA.relationships || []).filter(item => item.with !== bName) } : {}),
      }, { origin: 'relationship:remove-a', parameters: { otherName: bName } });
      if (latestB) current._internal_updateCharacter(latestB.characterId || latestB.name, {
        affinities: (latestB.affinities || []).filter(item => item.targetName !== aName),
        ...(clearRelationships ? { relationships: (latestB.relationships || []).filter(item => item.with !== aName) } : {}),
      }, { origin: 'relationship:remove-b', parameters: { otherName: aName } });
      useRelationStore.getState().removeEdge(aName, bName);
      return undefined;
    },
  });
}

/**
 * Remove only relation edges whose endpoints no longer exist. This is used by
 * permanent character purge: unlike full Character->Edge reconciliation, it
 * must not rewrite tags, direction values, met state, or sources for unrelated
 * active pairs (including legacy Edge-only facts whose authority is unresolved).
 */
export async function pruneOrphanedRelationEdgesAfterCharacterRemoval(): Promise<number> {
  const expectedWorldVersion = useGameStore.getState().worldVersion || 0;
  const activeCharacterNames = useCharacterStore.getState().getAllCharacters()
    .map(character => character.name).sort((a, b) => a.localeCompare(b));
  const capturedEdges = Object.values(useRelationStore.getState().edges);
  const capturedOrphanIds = pruneOrphanedRelationEdgeIds(
    capturedEdges.map(edge => ({ id: edge.id, a: edge.a, b: edge.b })),
    activeCharacterNames,
  );
  if (!capturedOrphanIds.length) return 0;

  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'relationship.remove', actorId: 'system',
    origin: 'relationship:purge-orphan-edges', expectedWorldVersion,
    parameters: { orphanEdgeIds: capturedOrphanIds, activeCharacterNames },
    mutate: () => {
      const liveNames = useCharacterStore.getState().getAllCharacters()
        .map(character => character.name).sort((a, b) => a.localeCompare(b));
      if (JSON.stringify(liveNames) !== JSON.stringify(activeCharacterNames)) {
        throw new Error('角色集合在关系孤儿边清理期间发生变化，已拒绝执行过期清理');
      }
      const relationStore = useRelationStore.getState();
      const liveEdges = Object.values(relationStore.edges);
      const liveOrphanIds = pruneOrphanedRelationEdgeIds(
        liveEdges.map(edge => ({ id: edge.id, a: edge.a, b: edge.b })),
        liveNames,
      );
      if (JSON.stringify(liveOrphanIds) !== JSON.stringify(capturedOrphanIds)) {
        throw new Error('关系边集合在孤儿清理期间发生变化，已拒绝执行过期清理');
      }
      for (const id of liveOrphanIds) {
        const edge = liveEdges.find(item => item.id === id);
        if (!edge) throw new Error(`关系孤儿边 ${id} 在清理前已变化`);
        relationStore.removeEdge(edge.a, edge.b);
      }
      return { orphanEdgesRemoved: liveOrphanIds.length };
    },
  });
  return capturedOrphanIds.length;
}

/** Mark mutually present characters as having met through one audited command. */
export async function markCharactersAsMet(names: string[]): Promise<void> {
  const expectedWorldVersion = useGameStore.getState().worldVersion || 0;
  const uniqueNames = [...new Set((names || []).map(name => String(name || '').trim()).filter(Boolean))].sort();
  if (uniqueNames.length < 2) return;
  const eligible = useCharacterStore.getState().getAllCharacters().filter(character => uniqueNames.includes(character.name));
  const eligibleNames = eligible.map(character => character.name);
  if (eligibleNames.length < 2) return;
  const pairs: Array<{ a: string; b: string }> = [];
  const byName = new Map(eligible.map(character => [character.name, character]));
  const protagonistId = useCharacterStore.getState().protagonistId;
  for (let i = 0; i < eligibleNames.length; i += 1) {
    for (let j = i + 1; j < eligibleNames.length; j += 1) {
      const a = byName.get(eligibleNames[i]); const b = byName.get(eligibleNames[j]);
      if (a && b && !isRelationshipBlockedByProtagonistExclusive(a, b, protagonistId)) pairs.push({ a: eligibleNames[i], b: eligibleNames[j] });
    }
  }
  if (!pairs.length) return;
  const payload = JSON.stringify(pairs);
  const hash = payload.split('').reduce((value, char) => ((value * 31) + char.charCodeAt(0)) >>> 0, 2166136261).toString(36);
  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'relationship.set', actorId: 'system',
    commandId: `relationship.meet:${expectedWorldVersion}:${hash}`,
    expectedWorldVersion, origin: 'relationship:characters-met', parameters: { pairs },
    mutate: () => {
      const current = useCharacterStore.getState();
      for (const pair of pairs) {
        for (const [name, targetName] of [[pair.a, pair.b], [pair.b, pair.a]] as const) {
          const character = current.getAllCharacters().find(item => item.name === name);
          if (!character) throw new Error(`角色 ${name} 在建立初遇关系时已不存在`);
          const affinities = [...(character.affinities || [])];
          if (!affinities.some(item => item.targetName === targetName)) {
            affinities.push({ targetName, affinityValue: 0, state: mapAffinityValueToState(0) });
            current._internal_updateCharacter(character.characterId || character.name, { affinities }, {
              origin: 'relationship:mark-met', parameters: { targetName },
            });
          }
        }
        useRelationStore.getState().upsertEdge(pair.a, pair.b, { met: true, sources: ['meet'] });
        const currentA = current.getAllCharacters().find(character => character.name === pair.a);
        const currentB = current.getAllCharacters().find(character => character.name === pair.b);
      }
      return { metPairs: pairs.length };
    },
  });
}

/** Read the canonical character-side relationship labels for legacy presentation. */
export function getRelationTypes(fromName: string, toName: string): string[] {
  const character = useCharacterStore.getState().getAllCharacters().find(item => item.name === fromName);
  if (!character) return [];
  return (character.relationships || []).filter(item => item.with === toName).map(item => item.type).filter(Boolean);
}


/**
 * Full Character -> Edge bootstrap/reconcile for world initialization only.
 * Runtime Story/Interaction/passive-drift paths must use
 * synchronizeChangedAffinityEdgesFromCharacters so an affinity-only legacy
 * write cannot rewrite unrelated Edge tags or met state. The caller must reset
 * RelationStore before using this full bootstrap for a newly initialized world.
 */
export async function synchronizeRelationEdgesFromCharacters(): Promise<void> {
  const expectedWorldVersion = useGameStore.getState().worldVersion || 0;
  const capturedCharacters = useCharacterStore.getState().getAllCharacters();
  const projections = buildRelationshipPairProjections(capturedCharacters);
  const capturedByName = new Map(capturedCharacters.map(character => [character.name, character]));
  for (const pair of projections) {
    if (!pair.tags.some(isMarriageRelationshipType)) continue;
    const existingPairEdge = useRelationStore.getState().getEdge(pair.a, pair.b);
    if (existingPairEdge?.tags.some(isMarriageRelationshipType)) continue;
    const a = capturedByName.get(pair.a); const b = capturedByName.get(pair.b);
    if (!a || !b) continue;
    const conflict = getMarriageExclusivityError(a, b, capturedCharacters, Object.values(useRelationStore.getState().edges));
    if (conflict) throw new Error(`AI/旧关系投影违反夫妻关系唯一性：${conflict}`);
  }
  const activeNames = capturedCharacters.map(character => character.name);
  const projectionJson = JSON.stringify(projections);
  const commandHash = projectionJson.split('').reduce((hash, char) => ((hash * 31) + char.charCodeAt(0)) >>> 0, 2166136261).toString(36);
  const commandId = `relationship.reconcile:${expectedWorldVersion}:${commandHash}`;

  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'relationship.set', actorId: 'system',
    origin: 'relationship:reconcile-character-projections', commandId, expectedWorldVersion,
    parameters: { projections, activeCharacterCount: activeNames.length },
    mutate: () => {
      const liveCharacters = useCharacterStore.getState().getAllCharacters();
      const liveProjections = buildRelationshipPairProjections(liveCharacters);
      if (JSON.stringify(liveProjections) !== projectionJson) {
        throw new Error('关系数据在同步期间发生变化，已拒绝写入过期关系投影');
      }
      const relationStore = useRelationStore.getState();
      const orphanIds = pruneOrphanedRelationEdgeIds(
        Object.values(relationStore.edges).map(edge => ({ id: edge.id, a: edge.a, b: edge.b })),
        activeNames,
      );
      for (const id of orphanIds) {
        const edge = relationStore.edges[id];
        if (edge) relationStore.removeEdge(edge.a, edge.b);
      }
      for (const pair of projections) {
        relationStore.upsertEdge(pair.a, pair.b, { met: pair.met, tags: pair.tags, sources: ['character-projection'] });
        if (pair.aToB !== undefined) relationStore.setAffinity(pair.a, pair.b, pair.aToB);
        if (pair.bToA !== undefined) relationStore.setAffinity(pair.b, pair.a, pair.bToA);
      }
      return { pairCount: projections.length, orphanEdgesRemoved: orphanIds.length };
    },
  });
}


/**
 * Project only directed affinity rows changed by the protected interaction
 * engine or passive-drift rules. Existing Edge tags/met/sources and unchanged
 * affinity directions are retained; a missing Edge is bootstrapped from the
 * current Character pair snapshot to preserve legacy first-projection behavior.
 */
export async function synchronizeChangedAffinityEdgesFromCharacters(previousCharacters: Character[]): Promise<number> {
  const expectedWorldVersion = useGameStore.getState().worldVersion || 0;
  const capturedCharacters = useCharacterStore.getState().getAllCharacters();
  const changes = buildChangedAffinityPairProjections(previousCharacters, capturedCharacters);
  if (!changes.length) return 0;

  const pairProjections = buildRelationshipPairProjections(capturedCharacters);
  const projectionByPair = new Map(pairProjections.map(pair => [JSON.stringify([pair.a, pair.b]), pair]));
  const changesJson = JSON.stringify(changes);
  const commandHash = changesJson.split('').reduce((hash, char) => ((hash * 31) + char.charCodeAt(0)) >>> 0, 2166136261).toString(36);
  const commandId = `relationship.affinity-projection:${expectedWorldVersion}:${commandHash}`;

  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'relationship.set', actorId: 'system',
    origin: 'relationship:project-changed-affinity-directions', commandId, expectedWorldVersion,
    parameters: { changes, changedPairCount: changes.length },
    mutate: () => {
      const liveCharacters = useCharacterStore.getState().getAllCharacters();
      const liveChanges = buildChangedAffinityPairProjections(previousCharacters, liveCharacters);
      if (JSON.stringify(liveChanges) !== changesJson) {
        throw new Error('人物好感方向在投影期间发生变化，已拒绝写入过期关系投影');
      }

      const relationStore = useRelationStore.getState();
      let createdEdgeCount = 0;
      for (const change of changes) {
        const existingEdge = relationStore.getEdge(change.a, change.b);
        if (change.endpointNameAmbiguous) {
          throw new Error(`关系端点显示名称 ${change.a}/${change.b} 在前后快照中存在 NFKC/大小写/空白规范化冲突，无法唯一解析，已拒绝好感投影`);
        }
        if (existingEdge) {
          if (change.endpointIdentityChanged) {
            throw new Error(`关系端点显示名称 ${change.a}/${change.b} 在投影快照间发生 CharacterId 变化，现有 Edge 缺少端点身份，已拒绝将旧边关联到新人物`);
          }
          // This is a projection of explicitly changed numeric directions only.
          // Do not use setAffinity(): its explicit-action contract upgrades met=true.
          if (change.aToB !== undefined) relationStore.setAffinityProjection(change.a, change.b, change.aToB);
          if (change.bToA !== undefined) relationStore.setAffinityProjection(change.b, change.a, change.bToA);
          continue;
        }

        // No Edge exists to preserve. Bootstrap it once from the current legacy
        // pair snapshot; later runtime updates never replace these Edge tags.
        const bootstrap = projectionByPair.get(JSON.stringify([change.a, change.b]));
        relationStore.upsertEdge(change.a, change.b, {
          tags: bootstrap?.tags || [], met: true, sources: ['character-projection'],
        });
        if (bootstrap?.aToB !== undefined) relationStore.setAffinityProjection(change.a, change.b, bootstrap.aToB);
        if (bootstrap?.bToA !== undefined) relationStore.setAffinityProjection(change.b, change.a, bootstrap.bToA);
        createdEdgeCount += 1;
      }
      return { changedPairCount: changes.length, createdEdgeCount };
    },
  });
  return changes.length;
}

function useGameWorldVersion(): number {
  return useGameStore.getState().worldVersion || 0;
}
