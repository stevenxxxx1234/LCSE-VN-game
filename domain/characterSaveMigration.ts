import { createLegacyCharacterId, isValidCharacterId } from './characterIdentity';
import { normalizeCharacterDisplayName } from './characterIdentityRules';

export interface LegacyCharacterRow {
  name: string;
  characterId?: string;
  [key: string]: unknown;
}

export interface CharacterIdentityMigrationResult<T extends LegacyCharacterRow> {
  characters: T[];
  byLegacyName: Map<string, string>;
  migratedCount: number;
}

/**
 * Deterministically migrates name-keyed/ID-less character rows. It never merges
 * duplicate display names or duplicate IDs. The caller commits the returned map
 * only after every cross-store reference has also been validated.
 */
export function migrateCharacterIdentityRows<T extends LegacyCharacterRow>(
  rows: readonly T[],
  legacyEntityKeys?: readonly string[],
): CharacterIdentityMigrationResult<T> {
  const names = new Set<string>();
  const ids = new Set<string>();
  let migratedCount = 0;
  const byLegacyName = new Map<string, string>();
  const characters = rows.map((row, index) => {
    if (!row || typeof row.name !== 'string' || !row.name.trim()) throw new Error(`旧档第 ${index + 1} 个角色缺少有效姓名`);
    const normalizedName = row.name.trim();
    const nameKey = normalizeCharacterDisplayName(normalizedName);
    if (names.has(nameKey)) throw new Error(`旧档存在规范化后同名角色“${normalizedName}”，无法安全自动迁移身份`);
    names.add(nameKey);
    const legacyKey = legacyEntityKeys?.[index] || normalizedName;
    let characterId = row.characterId;
    if (characterId !== undefined && !isValidCharacterId(characterId)) throw new Error(`角色“${normalizedName}”的 CharacterId 格式无效`);
    if (!characterId) {
      characterId = createLegacyCharacterId(legacyKey, normalizedName);
      migratedCount += 1;
    }
    if (ids.has(characterId)) throw new Error(`旧档存在重复 CharacterId：${characterId}`);
    ids.add(characterId);
    byLegacyName.set(normalizedName, characterId);
    return { ...row, name: normalizedName, characterId } as T;
  });
  return { characters, byLegacyName, migratedCount };
}

/** Migrate legacy NPC inventory owner keys without losing or merging containers. */
export function migrateCharacterInventoryOwnerKeys<T>(
  inventories: Record<string, T>,
  characters: readonly LegacyCharacterRow[],
  options: { protagonistCharacterId?: string } = {},
): { inventories: Record<string, T>; migratedKeys: number } {
  const byName = new Map<string, string>();
  const byId = new Set<string>();
  for (const character of characters) {
    if (!character.characterId || !isValidCharacterId(character.characterId)) throw new Error(`角色“${character.name}”缺少有效 CharacterId，无法迁移个人背包`);
    if (byName.has(character.name)) throw new Error(`角色名“${character.name}”重复，拒绝按姓名迁移个人背包`);
    byName.set(character.name, character.characterId);
    byId.add(character.characterId);
  }
  const next: Record<string, T> = {};
  let migratedKeys = 0;
  for (const [ownerKey, items] of Object.entries(inventories || {})) {
    let targetId = ownerKey;
    if (!isValidCharacterId(ownerKey)) {
      targetId = byName.get(ownerKey) || '';
      if (!targetId) throw new Error(`旧存档个人背包所有者“${ownerKey}”无法唯一对应角色，已拒绝丢弃或猜测归属`);
      migratedKeys += 1;
    } else if (!byId.has(ownerKey)) {
      throw new Error(`个人背包引用了不存在的 CharacterId：${ownerKey}`);
    }
    if (options.protagonistCharacterId && targetId === options.protagonistCharacterId) {
      throw new Error('主角个人物品必须存放在主角全局背包中，拒绝迁入 NPC 个人背包表');
    }
    if (Object.prototype.hasOwnProperty.call(next, targetId)) {
      throw new Error(`个人背包迁移发生所有者键冲突：${targetId}；已拒绝合并容器`);
    }
    next[targetId] = items;
  }
  return { inventories: next, migratedKeys };
}
