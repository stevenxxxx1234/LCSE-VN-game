import type { DriftCharacter, DriftCountry, DriftRelationshipEdge, IdentityDriftAuditInput } from './identityDriftAudit';
import { createLegacyCharacterId, isValidCharacterId } from './characterIdentity';

export interface RollbackIdentitySnapshotSource {
  characters: { ecsState: Record<string, unknown> };
  world: { countries: unknown[] };
  relations: { edges: Record<string, unknown> };
}

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Convert the identity-relevant part of a persisted Turn snapshot into the same
 * projection used by the live audit. Legacy CharacterIds are derived with the
 * exact algorithm used by applySnapshot/ECSManager.fromJSON; source data is never changed.
 */
export function projectRollbackSnapshotIdentityInput(snapshot: RollbackIdentitySnapshotSource): IdentityDriftAuditInput {
  const seenNames = new Set<string>();
  const seenIds = new Set<string>();
  const characters: DriftCharacter[] = Object.entries(snapshot.characters.ecsState).map(([entityId, rawEntity]) => {
    const entity = rawEntity as Record<string, any>;
    const character = entity?.components?.character;
    if (!isRecord(character) || typeof character.name !== 'string' || !character.name.trim()) {
      throw new Error(`回滚快照角色实体 ${entityId} 缺少可审计 Character 投影`);
    }
    const characterId = character.characterId || createLegacyCharacterId(entityId, character.name);
    if (!isValidCharacterId(characterId)) throw new Error(`回滚快照角色 ${character.name} 的 CharacterId 无效`);
    if (seenNames.has(character.name)) throw new Error(`回滚快照存在同名角色 ${character.name}`);
    if (seenIds.has(characterId)) throw new Error(`回滚快照存在重复 CharacterId ${characterId}`);
    seenNames.add(character.name);
    seenIds.add(characterId);

    if (character.location !== undefined && !isRecord(character.location)) {
      throw new Error(`回滚快照角色 ${character.name} 的 Location 投影格式无效`);
    }
    const location = isRecord(character.location) ? character.location : undefined;
    if (location) {
      for (const key of ['countryName', 'cityName'] as const) {
        if (location[key] !== undefined && typeof location[key] !== 'string') throw new Error(`回滚快照角色 ${character.name} 的 Location.${key} 格式无效`);
      }
    }
    if (character.affinities !== undefined && !Array.isArray(character.affinities)) {
      throw new Error(`回滚快照角色 ${character.name} 的 Affinity 投影格式无效`);
    }
    if (character.relationships !== undefined && !Array.isArray(character.relationships)) {
      throw new Error(`回滚快照角色 ${character.name} 的 Relationship 投影格式无效`);
    }
    const affinities = (character.affinities || []).map((row: any) => {
      if (!isRecord(row) || typeof row.targetName !== 'string' || typeof row.affinityValue !== 'number' || !Number.isFinite(row.affinityValue)) {
        throw new Error(`回滚快照角色 ${character.name} 包含无效 Affinity 投影项`);
      }
      return { targetName: row.targetName, affinityValue: row.affinityValue };
    });
    const relationships = (character.relationships || []).map((row: any) => {
      if (!isRecord(row) || typeof row.with !== 'string' || typeof row.type !== 'string') {
        throw new Error(`回滚快照角色 ${character.name} 包含无效 Relationship 投影项`);
      }
      return { with: row.with, type: row.type };
    });
    return {
      characterId,
      name: character.name,
      ...(location ? { location: {
        ...(typeof location.countryName === 'string' ? { countryName: location.countryName } : {}),
        ...(typeof location.cityName === 'string' ? { cityName: location.cityName } : {}),
      } } : {}),
      affinities,
      relationships,
    };
  });

  for (const [countryIndex, rawCountry] of snapshot.world.countries.entries()) {
    if (!isRecord(rawCountry) || typeof rawCountry.id !== 'string' || typeof rawCountry.name !== 'string') {
      throw new Error(`回滚快照 Country[${countryIndex}] 缺少有效 ID/名称`);
    }
    if (rawCountry.cities !== undefined && !Array.isArray(rawCountry.cities)) throw new Error(`回滚快照 Country ${rawCountry.id} 的 cities 格式无效`);
    for (const [cityIndex, rawCity] of (rawCountry.cities || []).entries()) {
      if (!isRecord(rawCity) || typeof rawCity.id !== 'string' || typeof rawCity.name !== 'string') {
        throw new Error(`回滚快照 City[${countryIndex}:${cityIndex}] 缺少有效 ID/名称`);
      }
      if (rawCity.factions !== undefined && !Array.isArray(rawCity.factions)) throw new Error(`回滚快照 City ${rawCity.id} 的 factions 格式无效`);
      for (const [factionIndex, rawFaction] of (rawCity.factions || []).entries()) {
        if (!isRecord(rawFaction) || typeof rawFaction.id !== 'string' || typeof rawFaction.name !== 'string') {
          throw new Error(`回滚快照 Faction[${countryIndex}:${cityIndex}:${factionIndex}] 缺少有效 ID/名称`);
        }
        for (const key of ['memberCharacterIds', 'members'] as const) {
          const value = rawFaction[key];
          if (value !== undefined && (!Array.isArray(value) || !value.every((item: unknown) => typeof item === 'string'))) {
            throw new Error(`回滚快照 Faction ${rawFaction.id} 的 ${key} 格式无效`);
          }
        }
        if (rawFaction.roleAssignments !== undefined && (!Array.isArray(rawFaction.roleAssignments) || !rawFaction.roleAssignments.every((item: unknown) => {
          if (!isRecord(item)) return false;
          return ['characterId', 'characterName', 'roleKind', 'title'].every(key => item[key] === undefined || typeof item[key] === 'string');
        }))) {
          throw new Error(`回滚快照 Faction ${rawFaction.id} 的 roleAssignments 格式无效`);
        }
        for (const key of ['leader', 'leaderCharacterId', 'ownerCharacterId', 'controllerCharacterId'] as const) {
          if (rawFaction[key] !== undefined && typeof rawFaction[key] !== 'string') throw new Error(`回滚快照 Faction ${rawFaction.id} 的 ${key} 格式无效`);
        }
      }
    }
  }
  const countries = snapshot.world.countries as DriftCountry[];
  const relationshipEdges: DriftRelationshipEdge[] = Object.entries(snapshot.relations.edges).map(([storeKey, rawEdge]) => {
    if (!isRecord(rawEdge) || typeof rawEdge.a !== 'string' || typeof rawEdge.b !== 'string') {
      throw new Error(`回滚快照关系边 ${storeKey} 缺少有效端点`);
    }
    if (rawEdge.id !== undefined && typeof rawEdge.id !== 'string') throw new Error(`回滚快照关系边 ${storeKey} 的 ID 无效`);
    if (rawEdge.tags !== undefined && (!Array.isArray(rawEdge.tags) || !rawEdge.tags.every((tag: unknown) => typeof tag === 'string'))) {
      throw new Error(`回滚快照关系边 ${storeKey} 的标签投影无效`);
    }
    for (const key of ['aToB', 'bToA'] as const) {
      if (rawEdge[key] !== undefined && (typeof rawEdge[key] !== 'number' || !Number.isFinite(rawEdge[key]))) {
        throw new Error(`回滚快照关系边 ${storeKey} 的 ${key} 方向值无效`);
      }
    }
    if (rawEdge.met !== undefined && typeof rawEdge.met !== 'boolean') throw new Error(`回滚快照关系边 ${storeKey} 的 met 标记无效`);
    return { ...rawEdge, storeKey } as DriftRelationshipEdge;
  });
  return { characters, countries, relationshipEdges };
}
