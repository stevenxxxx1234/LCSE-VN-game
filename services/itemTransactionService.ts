import type { EquipmentSlot, Item, Character } from '../types';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { appendEconomyLedger, calculateItemSaleSettlement } from '../domain/economy';
import { planCrafting, readCraftingRecipe } from '../domain/craftingRules';
import '../domain/v214ModelExtensions';
import { validateUniqueItemOwnership } from '../domain/itemOwnership';
import { createGameCommand, gameCommandExecutor } from '../domain/gameCommand';
import { planCleanupSystemItem, planEquipItem, planGrantCreatedItemToCharacter, planGrantSystemItem, planPickupItems, planRecycleItem, planTransferItem, planUnequipItem, type ItemContainerState } from '../domain/itemTransaction';
import { ecsManager } from './ecsManager';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { useGameStore } from '../stores/useGameStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useSystemInventoryStore } from '../stores/useSystemInventoryStore';
import { useWorldStore } from '../stores/useWorldStore';
import {
  createEmptyProfessionBookItemBindingStateV1, resolveCurrentProfessionBookItemBindingsV1,
  validateProfessionBookItemBindingStateV1,
} from '../domain/professionBookItemBindingRules';
import {
  createEmptyProfessionToolItemBindingStateV1, resolveCurrentProfessionToolItemBindingsV1,
  validateProfessionToolItemBindingStateV1,
} from '../domain/professionToolItemBindingRules';
import { useRelationStore } from '../stores/useRelationStore';
import { canQuickGiftBetween, calculateQuickGiftAffinityBonus } from '../domain/itemTransferPolicy';
import { mapAffinityValueToState } from './systemCalculator';

function getItemState(): { state: ItemContainerState; characters: Character[]; protagonistId: string | null; expectedWorldVersion: number } {
  const characterStore = useCharacterStore.getState();
  return {
    state: {
      inventory: useInventoryStore.getState().inventory,
      characterInventories: useCharacterInventoryStore.getState().inventories,
      systemInventory: useSystemInventoryStore.getState().inventory,
    },
    characters: characterStore.getAllCharacters(),
    protagonistId: characterStore.protagonistId,
    expectedWorldVersion: useGameStore.getState().worldVersion || 0,
  };
}

function assertNoBoundProfessionBookItems(itemIds: readonly string[]): void {
  const ids = [...new Set(itemIds.filter(id => typeof id === 'string' && id.length > 0))];
  if (!ids.length) return;
  const world = useWorldStore.getState();
  const bindingState = world.professionBookItemBindingState === undefined
    ? createEmptyProfessionBookItemBindingStateV1() : world.professionBookItemBindingState;
  const errors = validateProfessionBookItemBindingStateV1(
    bindingState, world.professionBookLibrary, world.professionDefinitionLibrary,
  );
  if (errors.length) {
    throw new Error('物品操作已停止：职业实体书绑定账本无效，不能安全删除或消耗物品。' + errors.join('|'));
  }
  const boundIds = new Set(resolveCurrentProfessionBookItemBindingsV1(bindingState).map(row => row.itemId));
  const conflicts = ids.filter(id => boundIds.has(id));
  if (conflicts.length) {
    throw new Error('职业实体书仍绑定到职业书籍定义，必须先解除绑定才能出售、永久清理或作为制造材料消耗：' + conflicts.join(','));
  }
}

function assertNoBoundProfessionToolItems(itemIds: readonly string[]): void {
  const ids = [...new Set(itemIds.filter(id => typeof id === 'string' && id.length > 0))];
  if (!ids.length) return;
  const world = useWorldStore.getState();
  const bindingState = world.professionToolItemBindingState === undefined
    ? createEmptyProfessionToolItemBindingStateV1() : world.professionToolItemBindingState;
  const errors = validateProfessionToolItemBindingStateV1(
    bindingState, world.professionToolLibrary, world.professionDefinitionLibrary,
  );
  if (errors.length) {
    throw new Error('物品操作已停止：职业实体工具绑定账本无效，不能安全删除或消耗物品。' + errors.join('|'));
  }
  const boundIds = new Set(resolveCurrentProfessionToolItemBindingsV1(bindingState).map(row => row.itemId));
  const conflicts = ids.filter(id => boundIds.has(id));
  if (conflicts.length) {
    throw new Error('职业实体工具仍绑定到职业工具定义，必须先解除绑定才能出售、永久清理或作为制造材料消耗：' + conflicts.join(','));
  }
}

function sameItemIds(left: readonly Item[], right: readonly Item[]): boolean {
  return Array.isArray(left) && Array.isArray(right) && left.length === right.length
    && left.every((item, index) => item?.id === right[index]?.id);
}

function sameInventoryMap(left: Record<string, Item[]>, right: Record<string, Item[]>): boolean {
  const leftKeys = Object.keys(left || {}).sort();
  const rightKeys = Object.keys(right || {}).sort();
  return leftKeys.length === rightKeys.length
    && leftKeys.every((key, index) => key === rightKeys[index] && sameItemIds(left[key] || [], right[key] || []));
}

function sameEquipmentIds(left: Character['equipment'], right: Character['equipment']): boolean {
  const slots = new Set([...Object.keys(left || {}), ...Object.keys(right || {})]);
  for (const slot of slots) {
    const leftId = (left as Record<string, Item | null | undefined> | undefined)?.[slot]?.id ?? null;
    const rightId = (right as Record<string, Item | null | undefined> | undefined)?.[slot]?.id ?? null;
    if (leftId !== rightId) return false;
  }
  return true;
}

function applyPlan(plan: ItemContainerState, characterPatch?: { characterId: string; equipment: Character['equipment'] }): void {
  // Every next state has already been calculated and ownership-validated. The
  // synchronous in-memory writes below run inside one parent GameCommand.
  useInventoryStore.setState({ inventory: plan.inventory });
  useCharacterInventoryStore.setState({ inventories: plan.characterInventories });
  useSystemInventoryStore.setState({ inventory: plan.systemInventory || [] });
  if (characterPatch) {
    const store = useCharacterStore.getState();
    const current = ecsManager.getComponent<Character>(characterPatch.characterId, 'character');
    if (!current) throw new Error('角色在事务提交前已不存在，操作已取消。');
    const normalized = store.sanitizeAndCalculateStats({ ...current, equipment: characterPatch.equipment }, current);
    ecsManager.updateComponent(characterPatch.characterId, 'character', {
      ...normalized,
      entityVersion: (current.entityVersion || 0) + 1,
    });
    useCharacterStore.setState(state => ({ version: state.version + 1 }));
  }

  // Read back the authoritative containers before the parent transaction can
  // commit. Any mismatch throws here and is handled by the existing rollback.
  const committed = getItemState();
  const ownership = validateUniqueItemOwnership(
    committed.state.inventory, committed.characters,
    committed.state.characterInventories, committed.state.systemInventory || [],
  );
  if (!ownership.ok) throw new Error(`物品事务提交后回读失败：${ownership.error || '所有权约束不成立'}`);
  if (!sameItemIds(committed.state.inventory, plan.inventory)
    || !sameInventoryMap(committed.state.characterInventories, plan.characterInventories)
    || !sameItemIds(committed.state.systemInventory || [], plan.systemInventory || [])) {
    throw new Error('物品事务提交后回读失败：背包、角色容器或系统物品池与计划结果不一致。');
  }
  if (characterPatch) {
    const character = committed.characters.find(row => row.characterId === characterPatch.characterId);
    if (!character || !sameEquipmentIds(character.equipment, characterPatch.equipment)) {
      throw new Error('装备事务提交后回读失败：角色装备槽与计划结果不一致。');
    }
  }
}

async function runCompoundItemCommand<T>(input: {
  commandType: 'item.transaction' | 'crafting.execute';
  actorId: string;
  targetId?: string | null;
  origin: string;
  parameters: Record<string, unknown>;
  expectedWorldVersion: number;
  affectedCharacterId?: string;
  handler: () => T;
  commandId?: string;
}): Promise<T> {
  // The shared command gateway joins an enclosing story turn or owns a durable
  // rollback snapshot for standalone inventory actions.
  return executeAuthoritativeMutation({
    mode: 'story', commandType: input.commandType, actorId: input.actorId,
    targetId: input.targetId ?? input.affectedCharacterId ?? null,
    origin: input.origin, parameters: input.parameters, commandId: input.commandId,
    expectedWorldVersion: input.expectedWorldVersion, mutate: input.handler,
  });
}

export async function pickupItems(items: Item[]): Promise<boolean> {
  if (!Array.isArray(items) || items.length === 0) return true;
  const { state, characters, expectedWorldVersion } = getItemState();
  const plan = planPickupItems(state, items, characters);
  if (!plan.ok) throw new Error(plan.error || '拾取物品校验失败。');
  const protagonist = useCharacterStore.getState().getProtagonist();
  await runCompoundItemCommand({
    commandType: 'item.transaction', actorId: protagonist?.characterId || 'system',
    origin: 'item-transaction:pickup',
    parameters: { operation: 'pickup', itemIds: items.map(item => item.id) },
    expectedWorldVersion,
    handler: () => {
      const latest = getItemState();
      const latestPlan = planPickupItems(latest.state, items, latest.characters);
      if (!latestPlan.ok) throw new Error(latestPlan.error || '提交前物品容器已变化，拒绝过期拾取计划。');
      applyPlan(latestPlan);
      return true;
    },
  });
  return true;
}

/** Grant a freshly-created item to the protagonist or a specific NPC under the shared item transaction boundary. */
export async function grantCreatedItemToCharacter(item: Item, toCharacterId: string): Promise<boolean> {
  const initial = getItemState();
  const initialPlan = planGrantCreatedItemToCharacter({
    state: initial.state, characters: initial.characters, protagonistId: initial.protagonistId,
    item, toCharacterId,
  });
  if (!initialPlan.ok) throw new Error(initialPlan.error || '新建物品发放预检失败。');
  const actor = useCharacterStore.getState().getProtagonist();
  await runCompoundItemCommand({
    commandType: 'item.transaction', actorId: actor?.characterId || toCharacterId,
    targetId: toCharacterId, affectedCharacterId: toCharacterId,
    origin: 'item-transaction:grant-created-item',
    parameters: { operation: 'grant_created_item', itemId: item.id, itemName: item.name, toCharacterId },
    expectedWorldVersion: initial.expectedWorldVersion,
    commandId: `item-grant-created:${item.id}:${initial.expectedWorldVersion}`,
    handler: () => {
      const latest = getItemState();
      const latestPlan = planGrantCreatedItemToCharacter({
        state: latest.state, characters: latest.characters, protagonistId: latest.protagonistId,
        item, toCharacterId,
      });
      if (!latestPlan.ok) throw new Error(latestPlan.error || '提交前角色或物品容器已变化，拒绝过期发放计划。');
      applyPlan(latestPlan);
      return true;
    },
  });
  const committed = getItemState();
  const recipientBag = toCharacterId === committed.protagonistId
    ? committed.state.inventory : committed.state.characterInventories[toCharacterId] || [];
  const owned = recipientBag.filter(row => row.id === item.id);
  if (owned.length !== 1 || JSON.stringify(owned[0]) !== JSON.stringify(item)) {
    throw new Error('新建物品发放后的角色个人背包权威回读失败。');
  }
  return true;
}

export async function equipItem(characterIdentifier: string, item: Item, slot: EquipmentSlot): Promise<boolean> {
  const { state, characters, protagonistId, expectedWorldVersion } = getItemState();
  const idMatches = characters.filter(character => character.characterId === characterIdentifier);
  const targets = idMatches.length > 0 ? idMatches : characters.filter(character => character.name === characterIdentifier);
  if (targets.length !== 1) throw new Error(targets.length > 1 ? '装备目标不唯一，请使用稳定角色 ID。' : '找不到装备目标角色。');
  const target = targets[0];
  const targetId = target.characterId || '';
  const plan = planEquipItem({ state, characters, protagonistId, targetCharacterId: targetId, itemId: item.id, slot });
  if (!plan.ok || !plan.targetEquipment) throw new Error(plan.error || '装备操作未生成有效状态计划。');
  const actor = useCharacterStore.getState().getProtagonist();
  await runCompoundItemCommand({
    commandType: 'item.transaction', actorId: actor?.characterId || targetId,
    targetId, affectedCharacterId: targetId,
    origin: 'item-transaction:equip',
    parameters: { operation: 'equip', itemId: item.id, slot, replacedItemId: target.equipment?.[slot]?.id || null },
    expectedWorldVersion,
    handler: () => {
      const latest = getItemState();
      const latestTargets = latest.characters.filter(character => character.characterId === targetId);
      if (latestTargets.length !== 1) throw new Error('装备提交时目标角色身份已变化，拒绝过期计划。');
      const latestPlan = planEquipItem({ state: latest.state, characters: latest.characters,
        protagonistId: latest.protagonistId, targetCharacterId: targetId, itemId: item.id, slot });
      if (!latestPlan.ok || !latestPlan.targetEquipment) throw new Error(latestPlan.error || '提交前装备条件已变化，拒绝装备。');
      applyPlan(latestPlan, { characterId: targetId, equipment: latestPlan.targetEquipment });
      return true;
    },
  });
  return true;
}

export async function unequipItem(characterIdentifier: string, slot: EquipmentSlot): Promise<boolean> {
  const { state, characters, protagonistId, expectedWorldVersion } = getItemState();
  const idMatches = characters.filter(character => character.characterId === characterIdentifier);
  const targets = idMatches.length > 0 ? idMatches : characters.filter(character => character.name === characterIdentifier);
  if (targets.length !== 1) throw new Error(targets.length > 1 ? '卸装目标不唯一，请使用稳定角色 ID。' : '找不到卸装目标角色。');
  const target = targets[0];
  const targetId = target.characterId || '';
  const plan = planUnequipItem({ state, characters, protagonistId, targetCharacterId: targetId, slot });
  if (!plan.ok || !plan.targetEquipment || !plan.item) throw new Error(plan.error || '卸装操作未生成有效状态计划。');
  const actor = useCharacterStore.getState().getProtagonist();
  await runCompoundItemCommand({
    commandType: 'item.transaction', actorId: actor?.characterId || targetId,
    targetId, affectedCharacterId: targetId,
    origin: 'item-transaction:unequip',
    parameters: { operation: 'unequip', itemId: plan.item.id, slot, destinationContainerId: plan.destinationContainerId },
    expectedWorldVersion,
    handler: () => {
      const latest = getItemState();
      const latestTargets = latest.characters.filter(character => character.characterId === targetId);
      if (latestTargets.length !== 1) throw new Error('卸装提交时目标角色身份已变化，拒绝过期计划。');
      const latestPlan = planUnequipItem({ state: latest.state, characters: latest.characters,
        protagonistId: latest.protagonistId, targetCharacterId: targetId, slot });
      if (!latestPlan.ok || !latestPlan.targetEquipment || !latestPlan.item) throw new Error(latestPlan.error || '提交前装备状态已变化，拒绝卸装。');
      applyPlan(latestPlan, { characterId: targetId, equipment: latestPlan.targetEquipment });
      return true;
    },
  });
  return true;
}

/** Move one unique item instance between the player's bag and a character bag. */
export async function transferItem(
  itemId: string,
  fromCharacterId: string | null,
  toCharacterId: string | null,
): Promise<boolean> {
  const { state, characters, protagonistId, expectedWorldVersion } = getItemState();
  const plan = planTransferItem({ state, characters, protagonistId, itemId, fromCharacterId, toCharacterId });
  if (!plan.ok || !plan.item) throw new Error(plan.error || '物品转移未生成有效状态计划。');
  const sender = fromCharacterId
    ? characters.find(character => character.characterId === fromCharacterId)
    : characters.find(character => character.characterId === protagonistId);
  const recipient = toCharacterId
    ? characters.find(character => character.characterId === toCharacterId)
    : characters.find(character => character.characterId === protagonistId);
  if (!sender || !recipient) throw new Error('无法解析转交双方的稳定角色身份。');
  const relationship = useRelationStore.getState().getEdge(sender.name, recipient.name);
  const mutualRelationship = relationship ? {
    met: relationship.met,
    senderLinked: (sender.affinities || []).some(row => row.targetName === recipient.name),
    recipientLinked: (recipient.affinities || []).some(row => row.targetName === sender.name),
  } : undefined;
  if (!canQuickGiftBetween(sender, recipient, mutualRelationship)) {
    throw new Error('快速赠送仅允许转交给与自己已有相识/情感链接的角色；陌生角色不能直接收取物品。');
  }
  const giftAffinityBonus = calculateQuickGiftAffinityBonus(plan.item.value);
  const actor = useCharacterStore.getState().getProtagonist();
  await runCompoundItemCommand({
    commandType: 'item.transaction', actorId: actor?.characterId || fromCharacterId || 'system',
    targetId: toCharacterId, affectedCharacterId: toCharacterId || fromCharacterId || undefined,
    origin: 'item-transaction:transfer',
    parameters: {
      operation: 'transfer', itemId,
      fromContainerId: plan.sourceContainerId,
      toContainerId: plan.destinationContainerId,
      senderCharacterId: sender.characterId,
      recipientCharacterId: recipient.characterId,
      giftAffinityBonus,
    },
    expectedWorldVersion,
    handler: () => {
      // Re-plan and re-check both sides of the social link at commit time. A stale
      // UI selection or a relationship removed while the dialog was open must not
      // authorize an otherwise forbidden transfer.
      const latest = getItemState();
      const latestPlan = planTransferItem({ state: latest.state, characters: latest.characters,
        protagonistId: latest.protagonistId, itemId, fromCharacterId, toCharacterId });
      if (!latestPlan.ok || !latestPlan.item) throw new Error(latestPlan.error || '提交时物品所有权已变化，拒绝过期转交。');
      const latestSender = fromCharacterId
        ? latest.characters.find(character => character.characterId === fromCharacterId)
        : latest.characters.find(character => character.characterId === latest.protagonistId);
      const latestRecipient = toCharacterId
        ? latest.characters.find(character => character.characterId === toCharacterId)
        : latest.characters.find(character => character.characterId === latest.protagonistId);
      if (!latestSender || !latestRecipient) throw new Error('转交提交时角色身份已变化。');
      const latestEdge = useRelationStore.getState().getEdge(latestSender.name, latestRecipient.name);
      const latestMutual = latestEdge ? {
        met: latestEdge.met,
        senderLinked: (latestSender.affinities || []).some(row => row.targetName === latestRecipient.name),
        recipientLinked: (latestRecipient.affinities || []).some(row => row.targetName === latestSender.name),
      } : undefined;
      if (!canQuickGiftBetween(latestSender, latestRecipient, latestMutual)) {
        throw new Error('转交提交前双方关系已解除，拒绝转交。');
      }
      applyPlan(latestPlan);
      const committedGiftBonus = calculateQuickGiftAffinityBonus(latestPlan.item.value);
      if (committedGiftBonus > 0) {
        const relationStore = useRelationStore.getState();
        const currentEdge = relationStore.getEdge(latestRecipient.name, latestSender.name);
        const currentValue = currentEdge
          ? (latestRecipient.name === currentEdge.a ? currentEdge.aToB : currentEdge.bToA)
          : 0;
        const nextValue = Math.max(-100, Math.min(100, currentValue + committedGiftBonus));
        relationStore.setAffinity(latestRecipient.name, latestSender.name, nextValue);
        const currentRecipient = useCharacterStore.getState().getAllCharacters()
          .find(character => character.characterId === latestRecipient.characterId);
        if (currentRecipient) {
          const nextAffinities = [...(currentRecipient.affinities || [])];
          const index = nextAffinities.findIndex(row => row.targetName === latestSender.name);
          const projection = { targetName: latestSender.name, affinityValue: nextValue, state: mapAffinityValueToState(nextValue) };
          if (index >= 0) nextAffinities[index] = projection;
          else nextAffinities.push(projection);
          useCharacterStore.getState()._internal_updateCharacter(latestRecipient.characterId!, { affinities: nextAffinities }, {
            origin: 'item-gift:recipient-goodwill', parameters: { senderCharacterId: latestSender.characterId, itemId, itemValue: latestPlan.item.value, bonus: committedGiftBonus },
          });
        }
      }
    },
  });
  return true;
}

/** Recycle a character-owned bag item into the system pool without cloning its instance. */
export async function recycleItem(itemId: string, fromCharacterId: string | null = null): Promise<boolean> {
  const { state, characters, protagonistId, expectedWorldVersion } = getItemState();
  const plan = planRecycleItem({ state, characters, protagonistId, itemId, fromCharacterId });
  if (!plan.ok || !plan.item) throw new Error(plan.error || '回收未生成有效物品所有权计划。');
  const actor = useCharacterStore.getState().getProtagonist();
  const owner = fromCharacterId ? characters.find(character => character.characterId === fromCharacterId) : actor;
  if (!owner?.characterId) throw new Error('无法解析回收来源角色身份。');
  await runCompoundItemCommand({
    commandType: 'item.transaction', actorId: actor?.characterId || owner.characterId,
    targetId: owner.characterId, affectedCharacterId: owner.characterId,
    origin: 'item-transaction:recycle-to-system-pool', expectedWorldVersion,
    parameters: { operation: 'recycle', itemId, itemName: plan.item.name, fromCharacterId: owner.characterId, toContainerId: 'system' },
    handler: () => {
      const latest = getItemState();
      const latestPlan = planRecycleItem({ state: latest.state, characters: latest.characters,
        protagonistId: latest.protagonistId, itemId, fromCharacterId });
      if (!latestPlan.ok || !latestPlan.item) throw new Error(latestPlan.error || '提交前物品所有权已变化，拒绝回收。');
      applyPlan(latestPlan);
      return true;
    },
  });
  return true;
}

/** Grant a system-owned item to the protagonist (null) or a specific NPC CharacterId. */
export async function grantSystemItem(itemId: string, toCharacterId: string | null = null): Promise<boolean> {
  const { state, characters, protagonistId, expectedWorldVersion } = getItemState();
  const plan = planGrantSystemItem({ state, characters, protagonistId, itemId, toCharacterId });
  if (!plan.ok || !plan.item) throw new Error(plan.error || '系统发放未生成有效所有权计划。');
  const actor = useCharacterStore.getState().getProtagonist();
  const recipientId = toCharacterId || protagonistId;
  if (!recipientId) throw new Error('无法解析系统发放接收者。');
  const recipient = characters.find(character => character.characterId === recipientId);
  if (!recipient || recipient.lifeStatus === 'deceased') throw new Error('系统物品只能发放给有效且未死亡的角色。')
  await runCompoundItemCommand({
    commandType: 'item.transaction', actorId: actor?.characterId || 'system',
    targetId: recipientId, affectedCharacterId: recipientId,
    origin: 'item-transaction:grant-from-system-pool', expectedWorldVersion,
    parameters: { operation: 'system_grant', itemId, itemName: plan.item.name, fromContainerId: 'system', toCharacterId: recipientId },
    handler: () => {
      const latest = getItemState();
      const latestPlan = planGrantSystemItem({ state: latest.state, characters: latest.characters,
        protagonistId: latest.protagonistId, itemId, toCharacterId });
      const latestRecipient = latest.characters.find(character => character.characterId === recipientId);
      if (!latestRecipient || latestRecipient.lifeStatus === 'deceased') throw new Error('系统发放提交时接收者已失效或死亡。');
      if (!latestPlan.ok || !latestPlan.item) throw new Error(latestPlan.error || '提交前系统物品池或接收者已变化，拒绝发放。');
      applyPlan(latestPlan);
      return true;
    },
  });
  return true;
}

/** Permanently remove a system-owned item. Character-owned items cannot use this path. */
export async function cleanupSystemItem(itemId: string): Promise<boolean> {
  const { state, characters, expectedWorldVersion } = getItemState();
  const plan = planCleanupSystemItem({ state, characters, itemId });
  if (!plan.ok || !plan.item) throw new Error(plan.error || '永久清理未生成有效计划。');
  assertNoBoundProfessionBookItems([itemId]);
  assertNoBoundProfessionToolItems([itemId]);
  const actor = useCharacterStore.getState().getProtagonist();
  await runCompoundItemCommand({
    commandType: 'item.transaction', actorId: actor?.characterId || 'system',
    targetId: null, origin: 'item-transaction:permanent-system-cleanup', expectedWorldVersion,
    parameters: { operation: 'system_cleanup', itemId, itemName: plan.item.name, fromContainerId: 'system', permanent: true },
    handler: () => {
      const latest = getItemState();
      const latestPlan = planCleanupSystemItem({ state: latest.state, characters: latest.characters, itemId });
      if (!latestPlan.ok || !latestPlan.item) throw new Error(latestPlan.error || '提交前系统物品池已变化，拒绝永久清理。');
      assertNoBoundProfessionBookItems([itemId]);
      assertNoBoundProfessionToolItems([itemId]);
      applyPlan(latestPlan);
      return true;
    },
  });
  return true;
}

export async function sellItem(itemId: string): Promise<boolean> {
  const { state, characters, protagonistId, expectedWorldVersion } = getItemState();
  if (!protagonistId) throw new Error('找不到主角身份，无法出售物品。');
  const protagonist = characters.find(character => character.characterId === protagonistId);
  if (!protagonist) throw new Error('找不到主角数据。');
  const ownershipResult = validateUniqueItemOwnership(state.inventory, characters, state.characterInventories, state.systemInventory || []);
  if (!ownershipResult.ok) throw new Error(ownershipResult.error || '物品所有权校验失败。');
  const matches = state.inventory.filter(item => item.id === itemId);
  if (matches.length !== 1) throw new Error('出售物品必须且只能存在于主角背包中。');
  const item = matches[0];
  assertNoBoundProfessionBookItems([itemId]);
  assertNoBoundProfessionToolItems([itemId]);
  const settlement = calculateItemSaleSettlement(item.value, protagonist.assets.currency ?? 0);
  await runCompoundItemCommand({
    commandType: 'item.transaction', actorId: protagonistId,
    targetId: protagonistId, affectedCharacterId: protagonistId,
    origin: 'item-transaction:sell',
    parameters: {
      operation: 'sell', itemId, itemName: item.name, itemValue: item.value,
      saleRate: 0.75, saleValue: settlement.saleValue,
      currencyBefore: settlement.currencyBefore, currencyAfter: settlement.currencyAfter,
    },
    expectedWorldVersion,
    handler: () => {
      const latest = getItemState();
      const latestOwnership = validateUniqueItemOwnership(latest.state.inventory, latest.characters,
        latest.state.characterInventories, latest.state.systemInventory || []);
      if (!latestOwnership.ok) throw new Error(latestOwnership.error || '出售提交时物品所有权校验失败。');
      const latestMatches = latest.state.inventory.filter(candidate => candidate.id === itemId);
      if (latestMatches.length !== 1) throw new Error('提交时出售物品已不再由主角唯一持有。');
      assertNoBoundProfessionBookItems([itemId]);
      assertNoBoundProfessionToolItems([itemId]);
      const current = ecsManager.getComponent<Character>(protagonistId, 'character');
      if (!current || current.lifeStatus === 'deceased') throw new Error('出售结算时主角实体已不存在或已失效。');
      const latestSettlement = calculateItemSaleSettlement(latestMatches[0].value, current.assets.currency ?? 0);
      const occurredAtHours = useGameStore.getState().gameTimeInHours;
      const latestLedger = { id: `item-sale:${itemId}:${occurredAtHours}`, kind: 'asset_sale' as const,
        occurredAtHours, amount: latestSettlement.saleValue,
        currencyBefore: latestSettlement.currencyBefore, currencyAfter: latestSettlement.currencyAfter,
        description: `出售物品：${latestMatches[0].name}`, referenceId: itemId };
      const latestAssets = appendEconomyLedger({ ...current.assets, currency: latestSettlement.currencyAfter }, [latestLedger]);
      useInventoryStore.setState({ inventory: latest.state.inventory.filter(candidate => candidate.id !== itemId) });
      useCharacterInventoryStore.setState({ inventories: latest.state.characterInventories });
      useSystemInventoryStore.setState({ inventory: latest.state.systemInventory || [] });
      const normalized = useCharacterStore.getState().sanitizeAndCalculateStats({ ...current, assets: latestAssets }, current);
      ecsManager.updateComponent(protagonistId, 'character', {
        ...normalized, entityVersion: (current.entityVersion || 0) + 1,
      });
      useCharacterStore.setState(storeState => ({ version: storeState.version + 1 }));
      const readback = getItemState();
      const remaining = readback.state.inventory.filter(candidate => candidate.id === itemId);
      const updatedCharacter = readback.characters.find(row => row.characterId === protagonistId);
      if (remaining.length !== 0 || !updatedCharacter || updatedCharacter.assets.currency !== latestSettlement.currencyAfter
        || !(updatedCharacter.assets.ledger || []).some(row => row.id === latestLedger.id)) {
        throw new Error('出售提交后回读失败：物品移除、资金或账本记录不一致。');
      }
      return latestSettlement;
    },
  });
  return true;
}


/**
 * Crafts one product from a recipe/blueprint stored on an owned book item.
 * Material removal, one-tenth manufacturing fee, output insertion and ledger
 * write are committed as one turn transaction. The recipe book is retained.
 */
export async function craftItem(characterIdentifier: string, recipeItemId: string, outputItemId: string): Promise<Item> {
  const { state, characters, protagonistId, expectedWorldVersion } = getItemState();
  const targets = characters.filter(character => character.characterId === characterIdentifier || character.name === characterIdentifier);
  if (targets.length !== 1 || !targets[0].characterId) throw new Error(targets.length > 1 ? '制造者身份不唯一' : '找不到制造者');
  const crafter = targets[0];
  const crafterId = crafter.characterId;
  if (!crafterId) throw new Error('制造者缺少稳定角色身份，拒绝制造。');
  if (crafter.lifeStatus === 'deceased') throw new Error('已故角色不能制造物品');
  const ownership = validateUniqueItemOwnership(state.inventory, characters, state.characterInventories, state.systemInventory || []);
  if (!ownership.ok) throw new Error(ownership.error || '制造前物品所有权验证失败');
  const crafterBag = crafter.characterId === protagonistId
    ? state.inventory
    : (state.characterInventories[crafterId] || []);
  const recipeBooks = crafterBag.filter(item => item.id === recipeItemId);
  if (recipeBooks.length !== 1) throw new Error('配方/设计图必须且只能由制造者本人持有');
  const recipe = readCraftingRecipe(recipeBooks[0]);
  const outputIdAlreadyOwned = state.inventory.some(item => item.id === outputItemId)
    || (state.systemInventory || []).some(item => item.id === outputItemId)
    || Object.values(state.characterInventories).some(items => items.some(item => item.id === outputItemId))
    || characters.some(character => Object.values(character.equipment || {}).some(item => item?.id === outputItemId));
  if (outputIdAlreadyOwned) throw new Error('制造产物 ID 已在世界物品容器或装备栏中使用');
  const plan = planCrafting({ inventory: crafterBag, allCharacters: characters, assets: crafter.assets, recipe, outputItemId });
  assertNoBoundProfessionBookItems(plan.consumedMaterialIds);
  assertNoBoundProfessionToolItems(plan.consumedMaterialIds);
  const actor = useCharacterStore.getState().getProtagonist();
  const committedOutput = await runCompoundItemCommand<Item>({
    commandType: 'crafting.execute', actorId: actor?.characterId || crafterId,
    targetId: crafterId, affectedCharacterId: crafterId,
    origin: 'crafting:recipe-execution', expectedWorldVersion,
    parameters: { recipeItemId, outputItemId, consumedMaterialIds: plan.consumedMaterialIds, craftingFee: plan.craftingFee,
      currencyBefore: plan.currencyBefore, currencyAfter: plan.currencyAfter },
    handler: () => {
      // Re-resolve every authoritative input inside the command boundary. The
      // preflight plan is for early feedback only; it is never a commit payload.
      const latest = getItemState();
      const latestCrafters = latest.characters.filter(character => character.characterId === crafter.characterId);
      if (latestCrafters.length !== 1 || latestCrafters[0].lifeStatus === 'deceased') {
        throw new Error('制造提交时制造者身份已变化或已失效。');
      }
      const current = ecsManager.getComponent<Character>(crafterId, 'character');
      if (!current?.characterId) throw new Error('制造结算时角色实体已不存在或缺少稳定身份');
      const latestBag = current.characterId === latest.protagonistId
        ? latest.state.inventory
        : (latest.state.characterInventories[current.characterId!] || []);
      const latestBooks = latestBag.filter(item => item.id === recipeItemId);
      if (latestBooks.length !== 1) throw new Error('提交时配方/设计图已不再由制造者唯一持有。');
      const latestRecipe = readCraftingRecipe(latestBooks[0]);
      const latestOutputAlreadyOwned = latest.state.inventory.some(item => item.id === outputItemId)
        || (latest.state.systemInventory || []).some(item => item.id === outputItemId)
        || Object.values(latest.state.characterInventories).some(items => items.some(item => item.id === outputItemId))
        || latest.characters.some(character => Object.values(character.equipment || {}).some(item => item?.id === outputItemId));
      if (latestOutputAlreadyOwned) throw new Error('制造提交时产物 ID 已被占用。');
      const latestOwnership = validateUniqueItemOwnership(latest.state.inventory, latest.characters,
        latest.state.characterInventories, latest.state.systemInventory || []);
      if (!latestOwnership.ok) throw new Error(latestOwnership.error || '制造提交时物品所有权校验失败。');
      const latestPlan = planCrafting({ inventory: latestBag, allCharacters: latest.characters,
        assets: current.assets, recipe: latestRecipe, outputItemId });
      assertNoBoundProfessionBookItems(latestPlan.consumedMaterialIds);
      assertNoBoundProfessionToolItems(latestPlan.consumedMaterialIds);
      const latestLedger = {
        id: `crafting:${current.characterId}:${outputItemId}`, kind: 'crafting' as const,
        occurredAtHours: useGameStore.getState().gameTimeInHours,
        amount: -latestPlan.craftingFee, currencyBefore: latestPlan.currencyBefore,
        currencyAfter: latestPlan.currencyAfter,
        description: `按配方 ${latestBooks[0].name} 制造 ${latestPlan.outputItem.name}`, referenceId: outputItemId,
      };
      const committedAssets = appendEconomyLedger({ ...current.assets, currency: latestPlan.currencyAfter }, [latestLedger]);
      const committedGlobalInventory = current.characterId === latest.protagonistId ? latestPlan.inventory : latest.state.inventory;
      const committedCharacterInventories = current.characterId === latest.protagonistId
        ? latest.state.characterInventories
        : { ...latest.state.characterInventories, [current.characterId!]: latestPlan.inventory };
      useInventoryStore.setState({ inventory: committedGlobalInventory });
      useCharacterInventoryStore.setState({ inventories: committedCharacterInventories });
      useSystemInventoryStore.setState({ inventory: latest.state.systemInventory || [] });
      const normalized = useCharacterStore.getState().sanitizeAndCalculateStats({ ...current, assets: committedAssets }, current);
      ecsManager.updateComponent(current.characterId!, 'character', { ...normalized, entityVersion: (current.entityVersion || 0) + 1 });
      useCharacterStore.setState(storeState => ({ version: storeState.version + 1 }));
      const committed = getItemState();
      const committedOwnership = validateUniqueItemOwnership(committed.state.inventory, committed.characters,
        committed.state.characterInventories, committed.state.systemInventory || []);
      if (!committedOwnership.ok) throw new Error(`制作提交后回读失败：${committedOwnership.error || '物品所有权冲突'}`);
      const committedCharacter = committed.characters.find(row => row.characterId === current.characterId);
      if (!committedCharacter || committedCharacter.assets.currency !== latestPlan.currencyAfter
        || !(committedCharacter.assets.ledger || []).some(row => row.id === latestLedger.id)
        || ![...(current.characterId === latest.protagonistId ? committed.state.inventory : committed.state.characterInventories[current.characterId!] || [])]
          .some(item => item.id === outputItemId)) {
        throw new Error('制作提交后回读失败：资金账本、产物或制造者状态不一致。');
      }
      return latestPlan.outputItem;
    },
  });
  return committedOutput;
}
