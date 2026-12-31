import { EquipmentSlot, Item } from '../types';
import { canCharacterUseEroticAttireSlots, isItemCompatibleWithSlot } from './equipmentRules';
import { isFemaleSex } from '../services/genderUtils';
import { planInventoryAdditions, validateUniqueItemOwnership } from './itemOwnership';
import { validateFemaleOnlyItemUse } from './femaleOnlyRules';

export interface ItemTransactionCharacter {
  characterId?: string;
  name: string;
  gender?: string;
  charm?: number;
  lifeStatus?: string;
  equipment?: Partial<Record<EquipmentSlot, Item | null>>;
}

export interface ItemContainerState {
  inventory: Item[];
  characterInventories: Record<string, Item[]>;
  /** System-owned item instances; a first-class owner container, not a UI cache. */
  systemInventory?: Item[];
}

export interface ItemContainerPlan extends ItemContainerState {
  ok: boolean;
  error?: string;
  targetCharacterId?: string;
  targetEquipment?: Partial<Record<EquipmentSlot, Item | null>>;
  item?: Item;
  sourceContainerId?: string | null;
  destinationContainerId?: string | null;
}

function copyInventories(input: Record<string, Item[]>): Record<string, Item[]> {
  return Object.fromEntries(Object.entries(input || {}).map(([id, items]) => [id, [...items]]));
}

function fail(state: ItemContainerState, error: string): ItemContainerPlan {
  return { ok: false, inventory: [...state.inventory], characterInventories: copyInventories(state.characterInventories), systemInventory: [...(state.systemInventory || [])], error };
}

function getBag(state: ItemContainerState, containerId: string | null): Item[] {
  return containerId === null ? state.inventory : (state.characterInventories[containerId] || []);
}

function setBag(state: ItemContainerState, containerId: string | null, items: Item[]): ItemContainerState {
  if (containerId === null) return { inventory: items, characterInventories: copyInventories(state.characterInventories), systemInventory: [...(state.systemInventory || [])] };
  return {
    inventory: [...state.inventory],
    characterInventories: { ...copyInventories(state.characterInventories), [containerId]: items },
    systemInventory: [...(state.systemInventory || [])],
  };
}

function canonicalContainerId(containerId: string | null, protagonistId: string | null): string | null {
  return containerId === protagonistId ? null : containerId;
}

function validateState(state: ItemContainerState, characters: readonly ItemTransactionCharacter[]): string | null {
  const ownership = validateUniqueItemOwnership(state.inventory, characters, state.characterInventories, state.systemInventory || []);
  return ownership.ok ? null : ownership.error || '物品所有权状态无效。';
}

export function planPickupItems(
  state: ItemContainerState,
  incoming: readonly Item[],
  characters: readonly ItemTransactionCharacter[],
): ItemContainerPlan {
  const plan = planInventoryAdditions(state.inventory, incoming, characters, state.characterInventories, state.systemInventory || []);
  if (!plan.ok) return fail(state, plan.error || '拾取物品校验失败。');
  return {
    ok: true,
    inventory: [...plan.items, ...plan.additions],
    characterInventories: copyInventories(state.characterInventories),
    systemInventory: [...(state.systemInventory || [])],
  };
}

/**
 * Grant one newly-created, uniquely-owned item directly to a protagonist or NPC
 * bag. This is for domain-issued rewards (e.g. an insight technique book), not
 * a transfer from another owner. The target bag is removed from the auxiliary
 * ownership map while additions are planned, then restored in the returned
 * complete container snapshot so ownership is validated exactly once.
 */
export function planGrantCreatedItemToCharacter(input: {
  state: ItemContainerState;
  characters: readonly ItemTransactionCharacter[];
  protagonistId: string | null;
  item: Item;
  toCharacterId: string;
}): ItemContainerPlan {
  const { state, characters, protagonistId, item, toCharacterId } = input;
  const initialError = validateState(state, characters);
  if (initialError) return fail(state, initialError);
  if (typeof toCharacterId !== 'string' || !toCharacterId.trim()) {
    return fail(state, '新建物品发放目标缺少稳定角色 ID。');
  }
  const targets = characters.filter(character => character.characterId === toCharacterId);
  if (targets.length !== 1) return fail(state, targets.length ? '新建物品发放目标角色 ID 不唯一。' : '新建物品发放目标角色不存在。');
  if (targets[0].lifeStatus === 'deceased') return fail(state, '已故角色不能接收新建物品。');
  if (toCharacterId === protagonistId && (!protagonistId || characters.filter(row => row.characterId === protagonistId).length !== 1)) {
    return fail(state, '主角身份无效，无法发放新建物品。');
  }

  const destinationId = canonicalContainerId(toCharacterId, protagonistId);
  const destinationBag = getBag(state, destinationId);
  const otherCharacterInventories = copyInventories(state.characterInventories);
  if (destinationId !== null) delete otherCharacterInventories[destinationId];
  const additionPlan = planInventoryAdditions(
    destinationBag, [item], characters, otherCharacterInventories, state.systemInventory || [],
  );
  if (!additionPlan.ok) return fail(state, additionPlan.error || '新建物品所有权计划无效。');

  const nextState = setBag(state, destinationId, [...additionPlan.items, ...additionPlan.additions]);
  const nextError = validateState(nextState, characters);
  if (nextError) return fail(state, nextError);
  return {
    ok: true, ...nextState, item,
    sourceContainerId: null, destinationContainerId: destinationId,
  };
}

/** Move an owned character-bag item into the system-owned pool. */
export function planRecycleItem(input: {
  state: ItemContainerState;
  characters: readonly ItemTransactionCharacter[];
  protagonistId: string | null;
  itemId: string;
  fromCharacterId: string | null;
}): ItemContainerPlan {
  const { state, characters, protagonistId, itemId } = input;
  const initialError = validateState(state, characters);
  if (initialError) return fail(state, initialError);
  const sourceId = canonicalContainerId(input.fromCharacterId, protagonistId);
  if (sourceId !== null && characters.filter(character => character.characterId === sourceId).length !== 1) {
    return fail(state, '回收来源角色不存在或身份不唯一。');
  }
  const source = getBag(state, sourceId);
  const matches = source.filter(item => item.id === itemId);
  if (matches.length !== 1) return fail(state, '回收物品必须且只能存在于指定角色背包中。');
  const systemInventory = [...(state.systemInventory || [])];
  if (systemInventory.some(item => item.id === itemId)) return fail(state, '系统物品池已存在该物品实例，拒绝重复回收。');
  const nextState = setBag(state, sourceId, source.filter(item => item.id !== itemId));
  const next = { ...nextState, systemInventory: [...systemInventory, matches[0]] };
  const nextError = validateState(next, characters);
  if (nextError) return fail(state, nextError);
  return { ok: true, ...next, item: matches[0], sourceContainerId: sourceId, destinationContainerId: 'system' };
}

/** Grant one system-owned item to the protagonist or a uniquely identified NPC. */
export function planGrantSystemItem(input: {
  state: ItemContainerState;
  characters: readonly ItemTransactionCharacter[];
  protagonistId: string | null;
  itemId: string;
  toCharacterId: string | null;
}): ItemContainerPlan {
  const { state, characters, protagonistId, itemId } = input;
  const initialError = validateState(state, characters);
  if (initialError) return fail(state, initialError);
  const targetId = canonicalContainerId(input.toCharacterId, protagonistId);
  if (targetId !== null && characters.filter(character => character.characterId === targetId).length !== 1) {
    return fail(state, '发放目标角色不存在或身份不唯一。');
  }
  const targetCharacter = characters.find(character => character.characterId === (targetId || protagonistId));
  if (!targetCharacter || targetCharacter.lifeStatus === 'deceased') return fail(state, '系统物品只能发放给有效且未死亡的角色。');
  if (targetId === null && (!protagonistId || characters.filter(character => character.characterId === protagonistId).length !== 1)) {
    return fail(state, '找不到有效主角，无法发放到主角背包。');
  }
  const systemInventory = [...(state.systemInventory || [])];
  const matches = systemInventory.filter(item => item.id === itemId);
  if (matches.length !== 1) return fail(state, '系统物品池中找不到唯一的该物品实例。');
  const destination = getBag(state, targetId);
  if (destination.some(item => item.id === itemId)) return fail(state, '目标背包已存在该物品实例，拒绝重复发放。');
  const nextState = setBag(state, targetId, [...destination, matches[0]]);
  const next = { ...nextState, systemInventory: systemInventory.filter(item => item.id !== itemId) };
  const nextError = validateState(next, characters);
  if (nextError) return fail(state, nextError);
  return { ok: true, ...next, item: matches[0], sourceContainerId: 'system', destinationContainerId: targetId };
}

/** Permanently delete only an item that is currently owned by the system pool. */
export function planCleanupSystemItem(input: {
  state: ItemContainerState;
  characters: readonly ItemTransactionCharacter[];
  itemId: string;
}): ItemContainerPlan {
  const { state, characters, itemId } = input;
  const initialError = validateState(state, characters);
  if (initialError) return fail(state, initialError);
  const systemInventory = [...(state.systemInventory || [])];
  const matches = systemInventory.filter(item => item.id === itemId);
  if (matches.length !== 1) return fail(state, '永久清理仅允许删除系统物品池中唯一存在的物品。');
  return { ok: true, inventory: [...state.inventory], characterInventories: copyInventories(state.characterInventories),
    systemInventory: systemInventory.filter(item => item.id !== itemId), item: matches[0], sourceContainerId: 'system' };
}

export function planEquipItem(input: {
  state: ItemContainerState;
  characters: readonly ItemTransactionCharacter[];
  protagonistId: string | null;
  targetCharacterId: string;
  itemId: string;
  slot: EquipmentSlot;
}): ItemContainerPlan {
  const { state, characters, protagonistId, targetCharacterId, itemId, slot } = input;
  const initialError = validateState(state, characters);
  if (initialError) return fail(state, initialError);
  const targets = characters.filter(character => character.characterId === targetCharacterId);
  if (targets.length !== 1) return fail(state, targets.length ? '装备目标角色 ID 不唯一。' : '找不到装备目标角色。');
  if (!canCharacterUseEroticAttireSlots(targets[0], slot, protagonistId)) {
    const target = targets[0];
    if ((slot === EquipmentSlot.LINGERIE || slot === EquipmentSlot.STOCKINGS)
      && isFemaleSex(target.gender) && target.characterId !== protagonistId && (!Number.isFinite(Number(target.charm)) || Number(target.charm) < 70)) {
      return fail(state, '女性 NPC 的魅力值必须达到 70，才能装备情爱内衣或情爱丝袜。');
    }
    return fail(state, '情爱内衣与情爱丝袜仅允许女性 NPC 穿戴，主角与男性 NPC 不可装备。');
  }

  const sourceContainerId = canonicalContainerId(targetCharacterId, protagonistId);
  const sourceBag = getBag(state, sourceContainerId);
  const matches = sourceBag.filter(candidate => candidate.id === itemId);
  if (matches.length !== 1) return fail(state, '物品必须且只能存在于装备者自己的规范背包中。');
  const item = matches[0];
  const femaleOnlyUse = validateFemaleOnlyItemUse(item, targets[0]);
  if (!femaleOnlyUse.ok) return fail(state, femaleOnlyUse.error);
  if (!isItemCompatibleWithSlot(item, slot)) return fail(state, `物品类型“${item.type}”不能放入“${slot}”槽位。`);

  const currentEquipment = targets[0].equipment || {};
  const previousItem = currentEquipment[slot] || null;
  const nextEquipment = { ...currentEquipment, [slot]: item };
  let nextState = setBag(state, sourceContainerId, sourceBag.filter(candidate => candidate.id !== itemId));
  if (previousItem) {
    const nextBag = getBag(nextState, sourceContainerId);
    nextState = setBag(nextState, sourceContainerId, [...nextBag, previousItem]);
  }
  const nextCharacters = characters.map(character => character.characterId === targetCharacterId
    ? { ...character, equipment: nextEquipment }
    : character);
  const nextError = validateState(nextState, nextCharacters);
  if (nextError) return fail(state, nextError);
  return {
    ok: true, ...nextState, targetCharacterId, targetEquipment: nextEquipment,
    item, sourceContainerId,
  };
}

export function planUnequipItem(input: {
  state: ItemContainerState;
  characters: readonly ItemTransactionCharacter[];
  protagonistId: string | null;
  targetCharacterId: string;
  slot: EquipmentSlot;
}): ItemContainerPlan {
  const { state, characters, protagonistId, targetCharacterId, slot } = input;
  const initialError = validateState(state, characters);
  if (initialError) return fail(state, initialError);
  const targets = characters.filter(character => character.characterId === targetCharacterId);
  if (targets.length !== 1) return fail(state, targets.length ? '卸装目标角色 ID 不唯一。' : '找不到卸装目标角色。');
  const equipment = targets[0].equipment || {};
  const item = equipment[slot];
  if (!item) return fail(state, '该装备槽当前为空。');
  const destinationContainerId = canonicalContainerId(targetCharacterId, protagonistId);
  const destinationBag = getBag(state, destinationContainerId);
  if (destinationBag.some(candidate => candidate.id === item.id)) return fail(state, '卸下的物品已存在于目标背包，拒绝重复创建。');
  const nextEquipment = { ...equipment, [slot]: null };
  const nextState = setBag(state, destinationContainerId, [...destinationBag, item]);
  const nextCharacters = characters.map(character => character.characterId === targetCharacterId
    ? { ...character, equipment: nextEquipment }
    : character);
  const nextError = validateState(nextState, nextCharacters);
  if (nextError) return fail(state, nextError);
  return {
    ok: true, ...nextState, targetCharacterId, targetEquipment: nextEquipment,
    item, destinationContainerId,
  };
}

export function planTransferItem(input: {
  state: ItemContainerState;
  characters: readonly ItemTransactionCharacter[];
  protagonistId: string | null;
  itemId: string;
  fromCharacterId: string | null;
  toCharacterId: string | null;
}): ItemContainerPlan {
  const { state, characters, protagonistId, itemId } = input;
  const fromId = canonicalContainerId(input.fromCharacterId, protagonistId);
  const toId = canonicalContainerId(input.toCharacterId, protagonistId);
  const initialError = validateState(state, characters);
  if (initialError) return fail(state, initialError);
  if (fromId === toId) return fail(state, '物品来源与接收容器相同，无需转移。');
  for (const id of [fromId, toId]) {
    if (id !== null && characters.filter(character => character.characterId === id).length !== 1) {
      return fail(state, `转移目标角色“${id}”不存在或身份不唯一。`);
    }
  }
  const source = getBag(state, fromId);
  const matches = source.filter(item => item.id === itemId);
  if (matches.length !== 1) return fail(state, '来源容器中找不到唯一的该物品实例。');
  const destination = getBag(state, toId);
  if (destination.some(item => item.id === itemId)) return fail(state, '接收容器已拥有同一物品 ID，拒绝转移。');
  let nextState = setBag(state, fromId, source.filter(item => item.id !== itemId));
  nextState = setBag(nextState, toId, [...getBag(nextState, toId), matches[0]]);
  const nextError = validateState(nextState, characters);
  if (nextError) return fail(state, nextError);
  return {
    ok: true, ...nextState, item: matches[0],
    sourceContainerId: fromId, destinationContainerId: toId,
  };
}

