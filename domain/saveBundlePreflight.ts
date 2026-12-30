import { normalizeAffinityRecords } from './affinityRules';
import type { Country, Item } from '../types';
import { createLegacyCharacterId, isValidCharacterId } from './characterIdentity';
import { normalizeCharacterDisplayName } from './characterIdentityRules';
import { migrateCharacterInventoryOwnerKeys } from './characterSaveMigration';
import { validateUniqueItemOwnership, type ItemOwnerCharacter } from './itemOwnership';
import { validateTurnSnapshotShape, type GameTurnSnapshot } from '../services/turnSnapshotContract';
import { normalizeEroticStatusCards, normalizeJournalState, normalizeRelationEdges, normalizeSnapshotPersistentGraph, normalizeWorldEvents } from './persistentGraphPreflight';
import { validateFactionOrganizationReferenceClosure } from './factionOrganizationStructureRules';
import { validateFactionCohortWorldGraph } from './factionCohortRules';
import { validateWorldTickRuntimeState } from './worldTickRuntime';
import { createEmptyProfessionCourseOfferingStateV1 } from './professionCourseOfferingRuntime';
import { validateProfessionCareerCourseReferenceClosureV1 } from './professionCareerCourseReferenceClosure';
import { resolveCurrentProfessionDefinitionCatalogV1 } from './professionDefinitionLibrary';
import { validateProfessionUniquenessAcrossWorldV1 } from './professionUniquenessRules';

function isRecord(value: unknown): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

interface PersistedEnvelope {
  state: Record<string, any>;
  version?: number;
  [key: string]: unknown;
}

interface OwnershipPreflightResult {
  ecsState: Record<string, any>;
  protagonistId: string | null;
  inventory: Item[];
  inventories: Record<string, Item[]>;
  systemInventory: Item[];
  migratedOwnerKeys: number;
  characters: Array<{ characterId: string; name: string; professionCareerProgressions?: unknown; professionCourseCompletionReceipts?: unknown }>
}

/**
 * Preflight the same identity and cross-container ownership invariants used by
 * ECS hydration and turn rollback, but before an imported save can touch IDB.
 * This also materializes deterministic legacy CharacterIds in the bundle so
 * all references are migrated together rather than lazily after import.
 */
function preflightOwnershipGraph(input: {
  ecsState: unknown;
  protagonistId: unknown;
  inventory: unknown;
  inventories: unknown;
  systemInventory?: unknown;
  label: string;
}): OwnershipPreflightResult {
  if (!isRecord(input.ecsState)) throw new Error(`${input.label}缺少有效 ECS 角色实体表`);
  if (!(input.protagonistId === undefined || input.protagonistId === null || typeof input.protagonistId === 'string')
      || (typeof input.protagonistId === 'string' && !input.protagonistId.trim())) {
    throw new Error(`${input.label}主角引用格式无效`);
  }
  if (!Array.isArray(input.inventory)) throw new Error(`${input.label}主角背包不是有效数组`);
  if (!isRecord(input.inventories)) throw new Error(`${input.label}角色个人背包映射无效`);
  const systemInventory = input.systemInventory === undefined ? [] : input.systemInventory;
  if (!Array.isArray(systemInventory)) throw new Error(`${input.label}系统物品池不是有效数组`);

  const seenNames = new Set<string>();
  const seenIds = new Set<string>();
  const normalizedEcsState: Record<string, any> = Object.create(null) as Record<string, any>;
  const characters: Array<ItemOwnerCharacter & { name: string; characterId: string; [key: string]: unknown }> = [];

  for (const [legacyEntityKey, serialized] of Object.entries(input.ecsState)) {
    const sourceCharacter = serialized?.components?.character;
    if (!isRecord(sourceCharacter) || typeof sourceCharacter.name !== 'string' || !sourceCharacter.name.trim()) {
      throw new Error(`${input.label}角色实体“${legacyEntityKey}”缺少有效姓名`);
    }
    // Match ECSManager.fromJSON exactly: use the original entity key and the
    // original, untrimmed display name for deterministic IDs in legacy saves.
    const characterId = sourceCharacter.characterId || createLegacyCharacterId(legacyEntityKey, sourceCharacter.name);
    if (!isValidCharacterId(characterId)) {
      throw new Error(`${input.label}角色“${sourceCharacter.name}”包含无效 CharacterId`);
    }
    const normalizedNameKey = normalizeCharacterDisplayName(sourceCharacter.name);
    if (seenNames.has(normalizedNameKey)) {
      throw new Error(`${input.label}存在规范化后同名角色“${sourceCharacter.name}”，拒绝按姓名猜测身份`);
    }
    if (seenIds.has(characterId)) {
      throw new Error(`${input.label}存在重复 CharacterId“${characterId}”`);
    }
    if (sourceCharacter.equipment !== undefined && !isRecord(sourceCharacter.equipment)) {
      throw new Error(`${input.label}角色“${sourceCharacter.name}”装备数据结构无效`);
    }
    seenNames.add(normalizedNameKey);
    seenIds.add(characterId);

    const migratedCharacter = { ...sourceCharacter, affinities: normalizeAffinityRecords(sourceCharacter.affinities), characterId };
    normalizedEcsState[legacyEntityKey] = {
      ...(isRecord(serialized) ? serialized : {}),
      id: legacyEntityKey,
      components: { ...(isRecord(serialized?.components) ? serialized.components : {}), character: migratedCharacter },
    };
    characters.push({
      characterId,
      name: sourceCharacter.name,
      equipment: (sourceCharacter.equipment || {}) as ItemOwnerCharacter['equipment'],
      skills: sourceCharacter.skills,
      abilities: sourceCharacter.abilities,
      professions: sourceCharacter.professions,
      professionCareerProgressions: sourceCharacter.professionCareerProgressions,
      professionCourseCompletionReceipts: sourceCharacter.professionCourseCompletionReceipts,
    });
  }

  const protagonistReference = input.protagonistId as string | null | undefined;
  const protagonist = protagonistReference
    ? characters.find(character => character.characterId === protagonistReference || character.name === protagonistReference)
    : undefined;
  if (protagonistReference && !protagonist) {
    throw new Error(`${input.label}主角引用“${protagonistReference}”找不到对应角色实体`);
  }

  const migrated = migrateCharacterInventoryOwnerKeys(
    input.inventories as Record<string, Item[]>,
    characters,
    { protagonistCharacterId: protagonist?.characterId },
  );
  const ownership = validateUniqueItemOwnership(
    input.inventory as Item[],
    characters,
    migrated.inventories,
    systemInventory as Item[],
  );
  if (!ownership.ok) throw new Error(`${input.label}物品所有权预检失败：${ownership.error || '未知冲突'}`);

  return {
    ecsState: normalizedEcsState,
    protagonistId: protagonist?.characterId || null,
    inventory: input.inventory as Item[],
    inventories: migrated.inventories,
    systemInventory: systemInventory as Item[],
    migratedOwnerKeys: migrated.migratedKeys,
    characters: characters.map(character => ({
      characterId: character.characterId, name: character.name,
      skills: character.skills, abilities: character.abilities, professions: character.professions,
      professionCareerProgressions: character.professionCareerProgressions,
      professionCourseCompletionReceipts: character.professionCourseCompletionReceipts,
    })),
  };
}

function readPersistedEnvelope(raw: string | null, key: string): PersistedEnvelope | null {
  if (raw === null || raw === undefined) return null;
  let parsed: unknown;
  try { parsed = JSON.parse(raw); }
  catch { throw new Error(`存档键 ${key} 无法解析为 JSON`); }
  if (!isRecord(parsed) || !isRecord(parsed.state)) throw new Error(`存档键 ${key} 缺少有效 Zustand state`);
  return parsed as PersistedEnvelope;
}

function serializePersistedEnvelope(envelope: PersistedEnvelope, state: Record<string, any>): string {
  return JSON.stringify({ ...envelope, state });
}

function preflightMainSave(data: Record<string, string | null>): void {
  const characterEnvelope = readPersistedEnvelope(data.visualNovelCharacterState_v10, 'visualNovelCharacterState_v10');
  const inventoryEnvelope = readPersistedEnvelope(data.visualNovelInventoryState_v1, 'visualNovelInventoryState_v1');
  const personalInventoryEnvelope = readPersistedEnvelope(data.visualNovelCharacterInventories_v1, 'visualNovelCharacterInventories_v1');
  const systemInventoryEnvelope = readPersistedEnvelope(data.visualNovelSystemInventory_v1, 'visualNovelSystemInventory_v1');
  const worldEnvelope = readPersistedEnvelope(data.visualNovelWorldState_v2, 'visualNovelWorldState_v2');
  const gameEnvelope = readPersistedEnvelope(data.visualNovelGameState_v9, 'visualNovelGameState_v9');
  const relationEnvelope = readPersistedEnvelope(data.visualNovelRelationEdges_v18, 'visualNovelRelationEdges_v18');
  const journalEnvelope = readPersistedEnvelope(data.visualNovelJournalState_v1, 'visualNovelJournalState_v1');
  const eroticEnvelope = readPersistedEnvelope(data.visualNovelEroticStatus_v9, 'visualNovelEroticStatus_v9');

  const result = preflightOwnershipGraph({
    ecsState: characterEnvelope?.state.ecsState ?? {},
    protagonistId: characterEnvelope?.state.protagonistId ?? null,
    inventory: inventoryEnvelope?.state.inventory ?? [],
    inventories: personalInventoryEnvelope?.state.inventories ?? {},
    systemInventory: systemInventoryEnvelope?.state.inventory ?? [],
    label: '完整存档',
  });

  const uniqueness = validateProfessionUniquenessAcrossWorldV1({
    definitions: resolveCurrentProfessionDefinitionCatalogV1(worldEnvelope?.state.professionDefinitionLibrary, { includeRetired: true }),
    characters: result.characters,
    protagonistCharacterId: result.protagonistId,
  });
  if (!uniqueness.ok) throw new Error('完整存档职业唯一性预检失败：' + uniqueness.errors.join('|'));

  const careerCourseClosure = validateProfessionCareerCourseReferenceClosureV1({
    characters: result.characters,
    professionDefinitionLibrary: worldEnvelope?.state.professionDefinitionLibrary,
    professionCourseLibrary: worldEnvelope?.state.professionCourseLibrary,
    offeringState: worldEnvelope?.state.professionCourseOfferingState || createEmptyProfessionCourseOfferingStateV1(),
    nowWorldHours: Number.isFinite(gameEnvelope?.state.gameTimeInHours) ? gameEnvelope!.state.gameTimeInHours : 0,
  });
  if (!careerCourseClosure.ok) {
    throw new Error('完整存档职业生涯/课程证据引用预检失败：' + careerCourseClosure.errors.join('；'));
  }

  if (worldEnvelope?.state.countries !== undefined) {
    if (!Array.isArray(worldEnvelope.state.countries)) throw new Error('完整存档辖区/势力数据不是有效数组');
    const organizationReferences = validateFactionOrganizationReferenceClosure(
      worldEnvelope.state.countries as Country[],
      result.characters,
    );
    if (!organizationReferences.ok) {
      throw new Error(`完整存档势力组织引用预检失败：${organizationReferences.errors.join('；')}`);
    }
    const cohortGraph = validateFactionCohortWorldGraph(worldEnvelope.state.countries as Country[]);
    if (!cohortGraph.ok) {
      throw new Error(`完整存档势力 Cohort 图谱预检失败：${cohortGraph.errors.join('；')}`);
    }
  }

  if (characterEnvelope) {
    data.visualNovelCharacterState_v10 = serializePersistedEnvelope(characterEnvelope, {
      ...characterEnvelope.state,
      ecsState: result.ecsState,
      protagonistId: result.protagonistId,
    });
  }
  if (systemInventoryEnvelope) {
    data.visualNovelSystemInventory_v1 = serializePersistedEnvelope(systemInventoryEnvelope, {
      ...systemInventoryEnvelope.state, inventory: result.systemInventory,
    });
  }
  if (personalInventoryEnvelope) {
    data.visualNovelCharacterInventories_v1 = serializePersistedEnvelope(personalInventoryEnvelope, {
      ...personalInventoryEnvelope.state,
      inventories: result.inventories,
    });
  }
  if (worldEnvelope && (worldEnvelope.state.worldEvents !== undefined || worldEnvelope.state.worldTickRuntime !== undefined)) {
    if (worldEnvelope.state.worldTickRuntime !== undefined
      && !validateWorldTickRuntimeState(worldEnvelope.state.worldTickRuntime).valid) {
      throw new Error('完整存档世界 Tick 队列结构无效，拒绝导入');
    }
    data.visualNovelWorldState_v2 = serializePersistedEnvelope(worldEnvelope, {
      ...worldEnvelope.state,
      ...(worldEnvelope.state.worldEvents !== undefined
        ? { worldEvents: normalizeWorldEvents(worldEnvelope.state.worldEvents, '完整存档世界事件') } : {}),
    });
  }
  if (relationEnvelope && relationEnvelope.state.edges !== undefined) {
    data.visualNovelRelationEdges_v18 = serializePersistedEnvelope(relationEnvelope, {
      ...relationEnvelope.state,
      edges: normalizeRelationEdges(relationEnvelope.state.edges, '完整存档关系'),
    });
  }
  if (journalEnvelope && (journalEnvelope.state.goals !== undefined
      || journalEnvelope.state.rumors !== undefined || journalEnvelope.state.trackedGoalId !== undefined)) {
    data.visualNovelJournalState_v1 = serializePersistedEnvelope(journalEnvelope, {
      ...journalEnvelope.state,
      ...normalizeJournalState(journalEnvelope.state, '完整存档任务日志'),
    });
  }
  if (eroticEnvelope) {
    data.visualNovelEroticStatus_v9 = serializePersistedEnvelope(eroticEnvelope, {
      ...eroticEnvelope.state,
      cards: normalizeEroticStatusCards(eroticEnvelope.state.cards ?? {}, '完整存档特殊状态'),
    });
  }
}

function preflightTurnHistory(data: Record<string, string | null>): void {
  const worldEnvelope = readPersistedEnvelope(data.visualNovelWorldState_v2, 'visualNovelWorldState_v2');
  const envelope = readPersistedEnvelope(data.visualNovelTurnHistory_v1, 'visualNovelTurnHistory_v1');
  if (!envelope || envelope.state.snapshots === undefined) return;
  if (!Array.isArray(envelope.state.snapshots)) throw new Error('回合历史 snapshots 必须是数组');

  const seenSnapshotIds = new Set<string>();
  const snapshots = (envelope.state.snapshots as unknown[]).map((rawSnapshot, index) => {
    if (!validateTurnSnapshotShape(rawSnapshot)) {
      throw new Error(`回合历史第 ${index + 1} 个快照结构无效，拒绝导入不可恢复的回退记录`);
    }
    const snapshot = rawSnapshot as GameTurnSnapshot;
    if (seenSnapshotIds.has(snapshot.id)) throw new Error(`回合历史存在重复快照 ID“${snapshot.id}”，拒绝导入歧义回退记录`);
    seenSnapshotIds.add(snapshot.id);

    const ownership = preflightOwnershipGraph({
      ecsState: snapshot.characters.ecsState,
      protagonistId: snapshot.characters.protagonistId,
      inventory: snapshot.inventory.inventory,
      inventories: snapshot.characterInventories?.inventories ?? {},
      systemInventory: snapshot.systemInventory?.inventory ?? [],
      label: `回合快照“${snapshot.id}”`,
    });
    const uniqueness = validateProfessionUniquenessAcrossWorldV1({
      definitions: resolveCurrentProfessionDefinitionCatalogV1(
        snapshot.world.professionDefinitionLibrary ?? worldEnvelope?.state.professionDefinitionLibrary, { includeRetired: true }),
      characters: ownership.characters,
      protagonistCharacterId: ownership.protagonistId,
    });
    if (!uniqueness.ok) {
      throw new Error(`回合快照“${snapshot.id}”职业唯一性预检失败：` + uniqueness.errors.join('|'));
    }
    const careerCourseClosure = validateProfessionCareerCourseReferenceClosureV1({
      characters: ownership.characters,
      professionDefinitionLibrary: worldEnvelope?.state.professionDefinitionLibrary,
      professionCourseLibrary: worldEnvelope?.state.professionCourseLibrary,
      offeringState: snapshot.world.professionCourseOfferingState || createEmptyProfessionCourseOfferingStateV1(),
      nowWorldHours: snapshot.game.gameTimeInHours,
    });
    if (!careerCourseClosure.ok) {
      throw new Error(`回合快照“${snapshot.id}”职业生涯/课程证据引用预检失败：${careerCourseClosure.errors.join('；')}`);
    }
    const organizationReferences = validateFactionOrganizationReferenceClosure(
      snapshot.world.countries,
      ownership.characters,
    );
    if (!organizationReferences.ok) {
      throw new Error(`回合快照“${snapshot.id}”势力组织引用预检失败：${organizationReferences.errors.join('；')}`);
    }
    const cohortGraph = validateFactionCohortWorldGraph(snapshot.world.countries);
    if (!cohortGraph.ok) {
      throw new Error(`回合快照“${snapshot.id}”势力 Cohort 图谱预检失败：${cohortGraph.errors.join('；')}`);
    }
    const persistentGraph = normalizeSnapshotPersistentGraph(snapshot, `回合快照“${snapshot.id}”`);

    return {
      ...snapshot,
      characters: {
        ...snapshot.characters,
        protagonistId: ownership.protagonistId,
        ecsState: ownership.ecsState,
      },
      ...(snapshot.systemInventory || ownership.systemInventory.length > 0
        ? { systemInventory: { inventory: ownership.systemInventory } }
        : {}),
      ...(snapshot.characterInventories || Object.keys(ownership.inventories).length > 0
        ? { characterInventories: { inventories: ownership.inventories } }
        : {}),
      world: { ...snapshot.world, worldEvents: persistentGraph.worldEvents },
      relations: { ...snapshot.relations, edges: persistentGraph.relationEdges },
      journal: { ...snapshot.journal, ...persistentGraph.journal },
      eroticStatus: { ...snapshot.eroticStatus, cards: persistentGraph.eroticCards },
    };
  });
  data.visualNovelTurnHistory_v1 = serializePersistedEnvelope(envelope, { ...envelope.state, snapshots });
}

/** Validate and migrate the complete character/item ownership graph before export or import. */
export function preflightAndMigrateSaveOwnership(data: Record<string, string | null>): Record<string, string | null> {
  const next = { ...data };
  preflightMainSave(next);
  preflightTurnHistory(next);
  return next;
}
