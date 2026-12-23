import { migrateCharacterInventoryOwnerKeys } from '../domain/characterSaveMigration';
import { normalizeInventoryItems, validateUniqueItemOwnership } from '../domain/itemOwnership';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useSystemInventoryStore } from '../stores/useSystemInventoryStore';

/** One-time startup migration for legacy name-keyed NPC bags. No container is merged or discarded. */
export async function migrateLegacyCharacterInventoryOwnership(): Promise<{ migratedKeys: number }> {
  const characterState = useCharacterStore.getState();
  const characters = characterState.getAllCharacters();
  const protagonistCharacterId = characterState.getProtagonist()?.characterId;
  const source = useCharacterInventoryStore.getState().inventories;
  const migrated = migrateCharacterInventoryOwnerKeys(source, characters, { protagonistCharacterId });
  const normalized: Record<string, any[]> = {};
  for (const [characterId, items] of Object.entries(migrated.inventories)) {
    const result = normalizeInventoryItems(items as any[]);
    if (!result.ok || result.removedDuplicateIds.length > 0) {
      throw new Error(result.error || `角色 ${characterId} 的个人背包存在重复物品，拒绝自动迁移`);
    }
    normalized[characterId] = result.items;
  }
  const ownership = validateUniqueItemOwnership(useInventoryStore.getState().inventory, characters, normalized, useSystemInventoryStore.getState().inventory);
  if (!ownership.ok) throw new Error(`角色身份迁移发现物品所有权冲突：${ownership.error || '未知冲突'}`);

  const changed = migrated.migratedKeys > 0 || JSON.stringify(source) !== JSON.stringify(normalized);
  if (changed) {
    const before = source;
    useCharacterInventoryStore.setState({ inventories: normalized });
    try {
      const { flushPendingStorageWrites } = await import('./persistentStorage');
      await flushPendingStorageWrites();
    } catch (error) {
      useCharacterInventoryStore.setState({ inventories: before });
      try {
        const { flushPendingStorageWrites } = await import('./persistentStorage');
        await flushPendingStorageWrites();
      } catch (restoreError) {
        throw new AggregateError([error, restoreError], '旧档个人背包身份迁移及恢复均失败，已阻止启动');
      }
      throw new Error(`旧档个人背包身份迁移未能持久化：${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return { migratedKeys: migrated.migratedKeys };
}
