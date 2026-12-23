/**
 * Explicit registry for historical persisted-key aliases.
 * This registry does not guess schema-level transforms: those require a real
 * source-schema fixture and a tested pure migration before registration.
 */
export interface SaveKeyMigration {
  readonly migrationId: string;
  readonly sourceKey: string;
  readonly targetKey: string;
}

export const SAVE_KEY_MIGRATIONS: readonly SaveKeyMigration[] = Object.freeze([
  { migrationId: 'save-key-game-state-v8-to-v9', sourceKey: 'visualNovelGameState_v8', targetKey: 'visualNovelGameState_v9' },
  { migrationId: 'save-key-character-state-v8-to-v10', sourceKey: 'visualNovelCharacterState_v8', targetKey: 'visualNovelCharacterState_v10' },
  { migrationId: 'save-key-setup-settings-v1-to-v3', sourceKey: 'visualNovelSetupSettings_v1', targetKey: 'visualNovelSetupSettings_v3' },
  { migrationId: 'save-key-setup-settings-v2-to-v3', sourceKey: 'visualNovelSetupSettings_v2', targetKey: 'visualNovelSetupSettings_v3' },
]);

export interface SaveKeyMigrationRegistry {
  readonly bySourceKey: ReadonlyMap<string, SaveKeyMigration>;
  readonly migrationIds: ReadonlySet<string>;
}

export function createSaveKeyMigrationRegistry(
  migrations: readonly SaveKeyMigration[],
  currentKeys?: readonly string[],
): SaveKeyMigrationRegistry {
  const bySourceKey = new Map<string, SaveKeyMigration>();
  const migrationIds = new Set<string>();
  const current = currentKeys ? new Set(currentKeys) : null;
  for (const migration of migrations) {
    if (!migration || typeof migration.migrationId !== 'string' || typeof migration.sourceKey !== 'string'
        || typeof migration.targetKey !== 'string' || !migration.migrationId.trim()
        || !migration.sourceKey.trim() || !migration.targetKey.trim()) {
      throw new Error('存档迁移注册项缺少 migrationId/sourceKey/targetKey');
    }
    if (migration.sourceKey === migration.targetKey) throw new Error(`存档迁移不能指向自身：${migration.sourceKey}`);
    if (bySourceKey.has(migration.sourceKey)) throw new Error(`存档迁移源键重复：${migration.sourceKey}`);
    if (migrationIds.has(migration.migrationId)) throw new Error(`存档迁移 ID 重复：${migration.migrationId}`);
    if (current && !current.has(migration.targetKey)) throw new Error(`存档迁移目标不是当前允许键：${migration.targetKey}`);
    // Multiple historical aliases may intentionally converge on one current key;
    // precedence is resolved by the canonicalizer (current key wins).
    bySourceKey.set(migration.sourceKey, Object.freeze({ ...migration }));
    migrationIds.add(migration.migrationId);
  }
  // Reject migration chains/cycles. Historical aliases must map directly to a current key.
  for (const migration of migrations) {
    if (bySourceKey.has(migration.targetKey)) throw new Error(`存档迁移链不允许间接跳转：${migration.sourceKey} -> ${migration.targetKey}`);
  }
  return Object.freeze({ bySourceKey, migrationIds });
}

export const SAVE_KEY_MIGRATION_REGISTRY = createSaveKeyMigrationRegistry(SAVE_KEY_MIGRATIONS);
export function resolveSaveKeyMigration(sourceKey: string): SaveKeyMigration | undefined {
  return SAVE_KEY_MIGRATION_REGISTRY.bySourceKey.get(sourceKey);
}
