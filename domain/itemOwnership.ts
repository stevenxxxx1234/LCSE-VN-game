import type { EquipmentSlot, Item } from '../types';

export interface ItemOwnerCharacter {
  characterId?: string;
  name?: string;
  equipment?: Partial<Record<EquipmentSlot, Item | null>>;
}

export interface InventoryNormalizationResult {
  ok: boolean;
  items: Item[];
  removedDuplicateIds: string[];
  error?: string;
}

export interface InventoryAdditionPlan extends InventoryNormalizationResult {
  additions: Item[];
}

function stableJson(value: unknown, seen = new Set<object>()): string | null {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') return Number.isFinite(value) ? JSON.stringify(value) : null;
  if (value === undefined) return 'null'; // JSON array semantics; object properties are omitted below.
  if (typeof value !== 'object') return null;
  if (seen.has(value)) return null;
  if (Array.isArray(value)) {
    seen.add(value);
    const parts: string[] = [];
    for (let i = 0; i < value.length; i += 1) {
      if (!Object.prototype.hasOwnProperty.call(value, i)) { seen.delete(value); return null; }
      const part = stableJson(value[i], seen);
      if (part === null) { seen.delete(value); return null; }
      parts.push(part);
    }
    seen.delete(value);
    return `[${parts.join(',')}]`;
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return null;
  seen.add(value);
  const keys = Reflect.ownKeys(value);
  if (keys.some(key => typeof key !== 'string')) { seen.delete(value); return null; }
  const parts: string[] = [];
  for (const key of (keys as string[]).sort()) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
      seen.delete(value);
      return null;
    }
    // Match JSON persistence semantics: undefined object properties are omitted.
    if (descriptor.value === undefined) continue;
    const part = stableJson(descriptor.value, seen);
    if (part === null) { seen.delete(value); return null; }
    parts.push(`${JSON.stringify(key)}:${part}`);
  }
  seen.delete(value);
  return `{${parts.join(',')}}`;
}

/**
 * Repairs exact duplicate inventory snapshots produced by earlier batch-add
 * behavior. Conflicting records with the same instance ID are rejected rather
 * than guessing which item's data is authoritative.
 */
export function normalizeInventoryItems(items: readonly Item[]): InventoryNormalizationResult {
  if (!Array.isArray(items)) return { ok: false, items: [], removedDuplicateIds: [], error: '背包数据不是有效数组。' };
  const byId = new Map<string, Item>();
  const normalized: Item[] = [];
  const removedDuplicateIds: string[] = [];

  for (const item of items) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id.trim()) {
      return { ok: false, items: [...items], removedDuplicateIds, error: '背包中存在缺少唯一物品 ID 的记录，已拒绝修改。' };
    }
    // Legacy items may omit femaleOnly. If the new optional field is present,
    // it must be a boolean so malformed AI/import data cannot be treated as
    // unrestricted or accidentally grant access.
    if (Object.prototype.hasOwnProperty.call(item, 'femaleOnly') && typeof item.femaleOnly !== 'boolean') {
      return { ok: false, items: [...items], removedDuplicateIds, error: `物品“${item.id}”的 femaleOnly 标记不是有效布尔值。` };
    }
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, item);
      normalized.push(item);
      continue;
    }
    const previousJson = stableJson(existing);
    const currentJson = stableJson(item);
    if (previousJson === null || currentJson === null || previousJson !== currentJson) {
      return { ok: false, items: [...items], removedDuplicateIds, error: `物品 ID“${item.id}”对应多条不同数据，无法安全判定所有权。` };
    }
    removedDuplicateIds.push(item.id);
  }

  return { ok: true, items: normalized, removedDuplicateIds };
}

/**
 * Creates an all-or-nothing inventory addition plan. Re-adding an already
 * owned identical ID is idempotent; duplicates inside one incoming batch are
 * rejected so an AI response cannot create two instances with one identity.
 */
export function planInventoryAdditions(
  existingItems: readonly Item[],
  incomingItems: readonly Item[],
  characters: readonly ItemOwnerCharacter[] = [],
  characterInventories: Readonly<Record<string, readonly Item[]>> = {},
  systemInventory: readonly Item[] = [],
): InventoryAdditionPlan {
  const normalized = normalizeInventoryItems(existingItems);
  if (!normalized.ok) return { ...normalized, additions: [] };
  if (!Array.isArray(incomingItems)) {
    return { ok: false, items: normalized.items, removedDuplicateIds: normalized.removedDuplicateIds, additions: [], error: '新增物品数据不是有效数组。' };
  }

  const existingById = new Map(normalized.items.map(item => [item.id, item]));
  const incomingIds = new Set<string>();
  const additions: Item[] = [];
  for (const item of incomingItems) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id.trim()) {
      return { ok: false, items: normalized.items, removedDuplicateIds: normalized.removedDuplicateIds, additions: [], error: '新增物品缺少有效唯一 ID。' };
    }
    if (incomingIds.has(item.id)) {
      return { ok: false, items: normalized.items, removedDuplicateIds: normalized.removedDuplicateIds, additions: [], error: `本次新增批次包含重复物品 ID“${item.id}”，已拒绝整批写入。` };
    }
    incomingIds.add(item.id);

    const alreadyOwned = existingById.get(item.id);
    if (alreadyOwned) {
      const previousJson = stableJson(alreadyOwned);
      const currentJson = stableJson(item);
      if (previousJson === null || currentJson === null || previousJson !== currentJson) {
        return { ok: false, items: normalized.items, removedDuplicateIds: normalized.removedDuplicateIds, additions: [], error: `物品 ID“${item.id}”已被不同物品数据占用。` };
      }
      continue;
    }
    additions.push(item);
  }

  // Validate the resulting inventory against every character's equipped items
  // before exposing a write plan. This closes the bypass where an already
  // equipped instance could be reintroduced into the bag by an AI item grant.
  const resultingInventory = [...normalized.items, ...additions];
  const ownership = validateUniqueItemOwnership(resultingInventory, characters, characterInventories, systemInventory);
  if (!ownership.ok) {
    return {
      ok: false,
      items: normalized.items,
      removedDuplicateIds: normalized.removedDuplicateIds,
      additions: [],
      error: ownership.error || '物品新增会破坏唯一所有权。',
    };
  }

  return { ok: true, items: normalized.items, removedDuplicateIds: normalized.removedDuplicateIds, additions };
}

/** Ensures every item instance exists in exactly one global/personal bag or equipment slot. */
export function validateUniqueItemOwnership(
  inventory: readonly Item[],
  characters: readonly ItemOwnerCharacter[],
  characterInventories: Readonly<Record<string, readonly Item[]>> = {},
  systemInventory: readonly Item[] = [],
): { ok: boolean; error?: string } {
  const normalized = normalizeInventoryItems(inventory);
  if (!normalized.ok) return { ok: false, error: normalized.error };
  if (normalized.removedDuplicateIds.length > 0) {
    return { ok: false, error: '主角背包中存在重复物品 ID，必须先完成背包身份修复。' };
  }

  const ownerById = new Map<string, string>();
  const claim = (items: readonly Item[], owner: string): string | null => {
    if (!Array.isArray(items)) return `${owner}数据不是有效数组。`;
    const local = normalizeInventoryItems(items);
    if (!local.ok) return local.error || `${owner}物品数据无效。`;
    if (local.removedDuplicateIds.length > 0) return `${owner}中存在重复物品 ID，必须先完成容器身份修复。`;
    for (const item of local.items) {
      const previous = ownerById.get(item.id);
      if (previous) return `物品 ID“${item.id}”同时存在于“${previous}”和“${owner}”，所有权冲突。`;
      ownerById.set(item.id, owner);
    }
    return null;
  };

  const globalBagError = claim(normalized.items, '主角背包');
  if (globalBagError) return { ok: false, error: globalBagError };
  const systemPoolError = claim(systemInventory, '系统物品池');
  if (systemPoolError) return { ok: false, error: systemPoolError };

  const knownCharacterIds = new Set(characters.map(character => character.characterId).filter((id): id is string => typeof id === 'string' && id.trim().length > 0));
  for (const [characterId, items] of Object.entries(characterInventories || {})) {
    if (typeof characterId !== 'string' || !characterId.trim()) {
      return { ok: false, error: 'NPC 个人背包缺少有效角色 ID。' };
    }
    if (!knownCharacterIds.has(characterId)) {
      return { ok: false, error: `个人背包“${characterId}”找不到对应角色实体，拒绝产生孤儿物品容器。` };
    }
    const bagError = claim(items, `角色 ${characterId} 的个人背包`);
    if (bagError) return { ok: false, error: bagError };
  }

  for (const character of characters) {
    const seenSlots = new Set<string>();
    for (const [slot, item] of Object.entries(character.equipment ?? {})) {
      if (!item) continue;
      if (typeof item.id !== 'string' || !item.id.trim()) {
        return { ok: false, error: `角色“${character.name || character.characterId || '未知'}”的装备槽“${slot}”存在无效物品 ID。` };
      }
      const previousSlot = [...seenSlots].find(id => id === item.id);
      if (previousSlot) {
        return { ok: false, error: `角色“${character.name}”的多个装备槽重复持有物品 ID“${item.id}”。` };
      }
      seenSlots.add(item.id);
      const previousOwner = ownerById.get(item.id);
      if (previousOwner) {
        if (previousOwner.startsWith('角色“') && previousOwner.includes('装备槽')) {
          return { ok: false, error: `多个装备槽重复持有物品 ID“${item.id}”（${previousOwner}；角色“${character.name}”装备槽“${slot}”）。` };
        }
        const isGlobalBag = previousOwner === '主角背包';
        const containerLabel = isGlobalBag ? '背包' : previousOwner.endsWith('个人背包') ? '个人背包' : previousOwner;
        const equipmentConflict = isGlobalBag
          ? `物品 ID“${item.id}”同时存在于背包和装备槽（${previousOwner}；角色“${character.name}”装备槽“${slot}”），所有权冲突。`
          : `物品 ID“${item.id}”同时存在于“${containerLabel}”和角色“${character.name}”装备槽“${slot}”，所有权冲突。`;
        return { ok: false, error: equipmentConflict };
      }
      ownerById.set(item.id, `角色“${character.name}”装备槽“${slot}”`);
    }
  }
  return { ok: true };
}
