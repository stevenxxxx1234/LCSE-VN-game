import { allWorldFactions, mapWorldFactions } from '../domain/worldTerritory';
import type { Character, Item, Faction } from '../types';
import '../domain/v214ModelExtensions';
import { createInheritanceEstate } from '../domain/inheritanceRules';
import { appendEconomyLedger } from '../domain/economy';
import { validateUniqueItemOwnership } from '../domain/itemOwnership';
import { COMBAT_DISPOSITION_DEFAULTS_V1, allocateRansomPayment, planCombatLootContainerTransfer, planRansomContributions, shouldAttemptRescue } from '../domain/combatDispositionRules';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useSystemInventoryStore } from '../stores/useSystemInventoryStore';
import { useGameStore } from '../stores/useGameStore';
import { useWorldStore } from '../stores/useWorldStore';
import { getDirectedAffinity, useRelationStore } from '../stores/useRelationStore';

/**
 * LCSE application boundary: P_id resolves stable CharacterId/FactionId; P_exec checks live/dead,
 * defeated/captor authority, ownership and current balances; P_task is the explicit disposition
 * operation. Evidence is captured from authoritative stores, deterministic planners calculate the
 * transition, GameCommand/TurnTransaction commit it, and independent store/ledger readback gates
 * success. This is a bounded domain adapter, not a claim of full LCSE V5 production certification.
 */

function requireCharacter(id: string): Character {
  const matches = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === id);
  if (matches.length !== 1) throw new Error(matches.length ? '处置角色 ID 不唯一' : '处置角色不存在');
  return matches[0];
}
function requireCurrency(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) throw new Error(`${label}必须是有限的非负安全数值`);
  return value;
}
function getItems(character: Character, protagonistId: string | null): { bag: Item[]; equipped: Item[] } {
  const id = character.characterId!;
  const bag = id === protagonistId ? useInventoryStore.getState().inventory : (useCharacterInventoryStore.getState().inventories[id] || []);
  const equipped = Object.values(character.equipment || {}).filter((item): item is Item => !!item);
  return { bag: [...bag], equipped };
}

const FAMILY_RELATION_PATTERN = /父|母|子|女|兄|弟|姐|妹|配偶|夫妻|妻|夫|祖|孙|亲属|family|parent|child|sibling|spouse|grand/i;


function getVerifiedDirectedAffinity(a: Character, b: Character): number | null {
  const characters = useCharacterStore.getState().getAllCharacters();
  if (characters.filter(row => row.name === a.name).length !== 1 || characters.filter(row => row.name === b.name).length !== 1) return null;
  if (!useRelationStore.getState().getEdge(a.name, b.name)) return null;
  const value = getDirectedAffinity(a.name, b.name);
  return Number.isFinite(value) ? Math.max(-100, Math.min(100, value)) : null;
}

function getConsistentRelationshipTypes(a: Character, b: Character): string[] {
  const all = useCharacterStore.getState().getAllCharacters();
  if (all.filter(row => row.name === a.name).length !== 1 || all.filter(row => row.name === b.name).length !== 1) return [];
  const aTypes = [...new Set((a.relationships || []).filter(row => row.with === b.name).map(row => String(row.type || '').trim()).filter(Boolean))].sort();
  const bTypes = [...new Set((b.relationships || []).filter(row => row.with === a.name).map(row => String(row.type || '').trim()).filter(Boolean))].sort();
  const edge = useRelationStore.getState().getEdge(a.name, b.name) as { tags?: string[] } | undefined;
  const edgeTypes = [...new Set((edge?.tags || []).map(type => String(type || '').trim()).filter(Boolean))].sort();
  const same = (left: string[], right: string[]) => JSON.stringify(left) === JSON.stringify(right);
  if (edge) {
    if (!edgeTypes.length && (aTypes.length || bTypes.length)) return [];
    if ((aTypes.length && !same(aTypes, edgeTypes)) || (bTypes.length && !same(bTypes, edgeTypes))) return [];
    if (aTypes.length && bTypes.length && !same(aTypes, bTypes)) return [];
    return edgeTypes;
  }
  return aTypes.length && bTypes.length && same(aTypes, bTypes) ? aTypes : [];
}

/** Resolve current direct-family and same-faction character payer candidates from existing identity data. */
export function getEligibleRansomPayerCharacterIds(captiveCharacterId: string): string[] {
  const captive = requireCharacter(captiveCharacterId);
  const characters = useCharacterStore.getState().getAllCharacters();
  const eligibleIds = new Set<string>([captiveCharacterId]);
  const addUniqueLegacyName = (name: string) => {
    const matches = characters.filter(row => row.name === name && row.characterId && row.lifeStatus !== 'deceased');
    if (matches.length === 1) eligibleIds.add(matches[0].characterId!);
  };
  for (const other of characters) {
    if (other.characterId && other.characterId !== captive.characterId
      && FAMILY_RELATION_PATTERN.test(getConsistentRelationshipTypes(captive, other).join(' '))) eligibleIds.add(other.characterId);
  }
  const factions = allWorldFactions(useWorldStore.getState().countries);
  const captiveFactionIds = new Set(factions.filter(faction => (faction.memberCharacterIds || []).includes(captive.characterId!)
    || faction.leaderCharacterId === captive.characterId
    || ((faction.members || []).includes(captive.name) || faction.leader === captive.name)
      && characters.filter(row => row.name === captive.name).length === 1).map(faction => faction.id));
  for (const faction of factions) {
    if (!captiveFactionIds.has(faction.id)) continue;
    if (faction.leaderCharacterId) eligibleIds.add(faction.leaderCharacterId);
    else if (faction.leader) addUniqueLegacyName(faction.leader);
    for (const memberId of faction.memberCharacterIds || []) eligibleIds.add(memberId);
    for (const member of faction.members || []) addUniqueLegacyName(member);
  }
  for (const owned of captive.assets?.ownedFactions || []) {
    if (owned.leaderCharacterId) eligibleIds.add(owned.leaderCharacterId);
    else if (owned.leader) addUniqueLegacyName(owned.leader);
    for (const memberId of owned.memberCharacterIds || []) eligibleIds.add(memberId);
    for (const member of owned.members || []) addUniqueLegacyName(member);
  }
  return characters.filter(row => row.characterId && row.lifeStatus !== 'deceased' && eligibleIds.has(row.characterId)
    && (row.characterId === captive.characterId || getVerifiedDirectedAffinity(captive, row) !== null))
    .map(row => row.characterId!).sort();
}

function findFactionById(factionId: string): Faction {
  const matches = allWorldFactions(useWorldStore.getState().countries)
    .filter(faction => faction.id === factionId);
  if (matches.length !== 1) throw new Error(matches.length ? `势力 ID ${factionId} 不唯一` : `找不到势力 ${factionId}`);
  return matches[0];
}

export function getEligibleRansomFactionIds(captiveCharacterId: string): string[] {
  const captive = requireCharacter(captiveCharacterId);
  const uniqueCaptiveName = useCharacterStore.getState().getAllCharacters().filter(row => row.name === captive.name).length === 1;
  const factions = allWorldFactions(useWorldStore.getState().countries);
  return factions.filter(faction => (faction.memberCharacterIds || []).includes(captive.characterId!)
    || faction.leaderCharacterId === captive.characterId
    || (uniqueCaptiveName && ((faction.members || []).includes(captive.name) || faction.leader === captive.name))
    || (captive.assets?.ownedFactions || []).some(owned => owned.id === faction.id))
    .filter(faction => getFactionAffinity(captive, faction) !== null).map(faction => faction.id).sort();
}

function getFactionAffinity(captive: Character, faction: Faction): number | null {
  const characters = useCharacterStore.getState().getAllCharacters();
  const leader = faction.leaderCharacterId
    ? characters.find(row => row.characterId === faction.leaderCharacterId)
    : characters.filter(row => row.name === faction.leader).length === 1 ? characters.find(row => row.name === faction.leader) : undefined;
  if (leader) { const affinity = getVerifiedDirectedAffinity(captive, leader); if (affinity !== null) return affinity; }
  const members = characters.filter(row => (faction.memberCharacterIds || []).includes(row.characterId || '')
    || ((faction.members || []).includes(row.name) && characters.filter(match => match.name === row.name).length === 1));
  const observed = members.map(member => getVerifiedDirectedAffinity(captive, member)).filter((value): value is number => value !== null);
  if (!observed.length) return null;
  return observed.reduce((sum, value) => sum + value, 0) / observed.length;
}

function getRescueEligible(captive: Character, captorId: string): boolean {
  const eligible = new Set(getEligibleRansomPayerCharacterIds(captive.characterId!));
  return useCharacterStore.getState().getAllCharacters().some(candidate => candidate.characterId
    && candidate.characterId !== captive.characterId && candidate.characterId !== captorId && eligible.has(candidate.characterId)
    && candidate.lifeStatus !== 'deceased' && getVerifiedDirectedAffinity(captive, candidate) !== null
    && shouldAttemptRescue(getVerifiedDirectedAffinity(captive, candidate)!));
}

/** Capture is a distinct reversible state. It never implies death or item confiscation. */
export async function captureCharacter(input: { captorCharacterId: string; captiveCharacterId: string; commandId?: string }): Promise<void> {
  const captor = requireCharacter(input.captorCharacterId);
  const captive = requireCharacter(input.captiveCharacterId);
  if (captor.characterId === captive.characterId) throw new Error('角色不能俘虏自己');
  if (captor.lifeStatus === 'deceased' || captive.lifeStatus === 'deceased') throw new Error('已故角色不能参与俘虏处置');
  if (captor.combatStatus === 'defeated' || captive.combatStatus !== 'defeated') throw new Error('俘虏处置必须由未失去战斗能力的一方，对已失去战斗能力的一方执行');
  if (captive.captivity?.status === 'captured') throw new Error('该角色已经处于被俘虏状态');
  const now = useGameStore.getState().gameTimeInHours;
  const captureCommandId = input.commandId || `combat-capture:${captive.characterId}:${captor.characterId}:${now}:${globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2, 10)}`;
  const protagonistId = useCharacterStore.getState().protagonistId;
  const custodyLocationId = captor.characterId === protagonistId
    ? COMBAT_DISPOSITION_DEFAULTS_V1.custody.protagonistLocationId : `captor-residence:${captor.characterId}`;
  await executeAuthoritativeMutation({
    mode: 'interaction', commandType: 'combat.disposition', actorId: captor.characterId!, targetId: captive.characterId!,
    commandId: captureCommandId,
    origin: 'combat:captivity-capture', parameters: { operation: 'capture', captorCharacterId: captor.characterId,
      captiveCharacterId: captive.characterId, capturedAtHours: now, ruleId: COMBAT_DISPOSITION_DEFAULTS_V1.ruleId },
    mutate: () => {
      const latestCaptor = requireCharacter(captor.characterId!);
      const latestCaptive = requireCharacter(captive.characterId!);
      if (latestCaptor.lifeStatus === 'deceased' || latestCaptive.lifeStatus === 'deceased' || latestCaptor.combatStatus === 'defeated'
        || latestCaptive.combatStatus !== 'defeated' || latestCaptive.captivity?.status === 'captured') {
        throw new Error('俘虏提交前角色状态已变化');
      }
      useCharacterStore.getState()._internal_updateCharacter(latestCaptive.characterId!, {
        combatStatus: 'defeated',
        captivity: { schemaVersion: 1, captureId: captureCommandId, captorCharacterId: latestCaptor.characterId!, capturedAtHours: now,
          status: 'captured', custodyLocationKind: 'captor-residence', custodyLocationId,
          rescueEligible: getRescueEligible(latestCaptive, latestCaptor.characterId!) },
      }, { origin: 'combat:captivity-capture', parameters: { captorCharacterId: latestCaptor.characterId, capturedAtHours: now } });
    },
  });
}

/** Voluntary release by the captor. No relationship or asset side effect is fabricated. */
export async function releaseCapturedCharacter(input: { captorCharacterId: string; captiveCharacterId: string; commandId?: string }): Promise<void> {
  const captor = requireCharacter(input.captorCharacterId);
  const captive = requireCharacter(input.captiveCharacterId);
  if (captor.lifeStatus === 'deceased') throw new Error('已故角色不能执行主动释放');
  const initialCapture = captive.captivity;
  if (!initialCapture || initialCapture.status !== 'captured' || initialCapture.captorCharacterId !== input.captorCharacterId) {
    throw new Error('该角色并非由当前角色俘虏');
  }
  await executeAuthoritativeMutation({
    mode: 'interaction', commandType: 'combat.disposition', actorId: input.captorCharacterId, targetId: input.captiveCharacterId,
    commandId: input.commandId || `combat-release:${initialCapture.captureId || `${input.captiveCharacterId}:${initialCapture.capturedAtHours}`}`,
    origin: 'combat:captivity-release', parameters: { operation: 'release', captorCharacterId: input.captorCharacterId,
      captiveCharacterId: input.captiveCharacterId, captureId: initialCapture.captureId || null },
    mutate: () => {
      const latestCaptor = requireCharacter(input.captorCharacterId);
      const latest = requireCharacter(input.captiveCharacterId);
      if (latestCaptor.lifeStatus === 'deceased' || latest.lifeStatus === 'deceased') throw new Error('释放提交时角色已死亡');
      if (latest.captivity?.status !== 'captured' || latest.captivity.captorCharacterId !== input.captorCharacterId
        || latest.captivity.captureId !== initialCapture.captureId) throw new Error('俘虏归属或看押事件已变化，拒绝释放');
      const hasRemainingHealth = (latest.combatResources?.currentExternalHealth ?? 0) > 0 || (latest.combatResources?.currentInternalHealth ?? 0) > 0;
      useCharacterStore.getState()._internal_updateCharacter(latest.characterId!, { captivity: undefined, combatStatus: hasRemainingHealth ? 'active' : 'defeated' },
        { origin: 'combat:captivity-release', parameters: { captorCharacterId: input.captorCharacterId } });
    },
  });
}

/**
 * Formal death + confiscation of only the victim's currently carried bag/equipment and cash.
 * Real estate, businesses, stocks, factions and other non-carried assets stay in the estate.
 */
export async function killCharacterAndCollectLoot(input: { killerCharacterId: string; victimCharacterId: string; commandId?: string }): Promise<{ itemIds: string[]; currency: number }> {
  const killer = requireCharacter(input.killerCharacterId);
  const victim = requireCharacter(input.victimCharacterId);
  if (killer.characterId === victim.characterId) throw new Error('角色不能收缴自己的战利品');
  if (killer.lifeStatus === 'deceased' || victim.lifeStatus === 'deceased') throw new Error('击杀双方必须处于有效生命状态');
  if (killer.combatStatus === 'defeated' || victim.combatStatus !== 'defeated') throw new Error('正式死亡处置必须由胜者对已失去战斗能力的目标执行');
  if (victim.preventDeath) throw new Error(`角色「${victim.name}」已启用禁止死亡，拒绝正式死亡处置`);
  if (victim.captivity && victim.captivity.captorCharacterId !== killer.characterId) throw new Error('当前击杀者不是该俘虏的看押者');
  const now = useGameStore.getState().gameTimeInHours;
  const protagonistId = useCharacterStore.getState().protagonistId;
  const expectedWorldVersion = useGameStore.getState().worldVersion || 0;
  const victimItems = getItems(victim, protagonistId);
  const itemIds = [...victimItems.bag, ...victimItems.equipped].map(item => item.id).sort();
  if (new Set(itemIds).size !== itemIds.length) throw new Error('死者随身物品存在重复实例，拒绝收缴');
  const currency = requireCurrency(victim.assets?.currency ?? 0, '死者随身现金');
  const killerCurrency = requireCurrency(killer.assets?.currency ?? 0, '胜者现金');
  if (!Number.isFinite(killerCurrency + currency) || killerCurrency + currency > Number.MAX_SAFE_INTEGER) throw new Error('战利品现金转移超出安全数值范围');
  const commandId = input.commandId || `combat-kill:${victim.characterId}:${killer.characterId}:${now}`;
  return executeAuthoritativeMutation({
    mode: 'interaction', commandType: 'combat.disposition', actorId: killer.characterId!, targetId: victim.characterId!,
    commandId, expectedWorldVersion, origin: 'combat:formal-death-loot-settlement',
    parameters: { operation: 'kill-and-collect', killerCharacterId: killer.characterId, victimCharacterId: victim.characterId,
      itemIds, carriedCurrency: currency, ruleId: COMBAT_DISPOSITION_DEFAULTS_V1.ruleId },
    mutate: () => {
      const currentKiller = requireCharacter(killer.characterId!);
      const currentVictim = requireCharacter(victim.characterId!);
      if (currentKiller.lifeStatus === 'deceased' || currentVictim.lifeStatus === 'deceased' || currentVictim.combatDispositionReceiptId) throw new Error('击杀者或目标已死亡/该角色已完成正式死亡处置');
      if (currentVictim.preventDeath) throw new Error('目标已启用禁止死亡，拒绝正式死亡处置');
      if (currentKiller.combatStatus === 'defeated' || currentVictim.combatStatus !== 'defeated') throw new Error('战斗状态已变化，拒绝过期正式死亡处置');
      if (currentVictim.captivity && currentVictim.captivity.captorCharacterId !== currentKiller.characterId) throw new Error('目标俘虏归属已变化，拒绝越权处置');
      const currentVictimCurrency = requireCurrency(currentVictim.assets?.currency ?? 0, '死者当前随身现金');
      const currentKillerCurrency = requireCurrency(currentKiller.assets?.currency ?? 0, '胜者当前现金');
      if (currentVictimCurrency !== currency || currentKillerCurrency !== killerCurrency) throw new Error('现金余额在战利品事务前发生变化，拒绝过期结算');
      const currentProtagonistId = useCharacterStore.getState().protagonistId;
      const playerInventory = [...useInventoryStore.getState().inventory];
      const npcInventories = { ...useCharacterInventoryStore.getState().inventories };
      const systemInventory = [...useSystemInventoryStore.getState().inventory];
      const lootPlan = planCombatLootContainerTransfer({ playerInventory, characterInventories: npcInventories,
        victimCharacterId: currentVictim.characterId!, killerCharacterId: currentKiller.characterId!,
        protagonistId: currentProtagonistId, victimEquipment: currentVictim.equipment || {} });
      if (JSON.stringify(lootPlan.itemIds) !== JSON.stringify(itemIds)) throw new Error('死者随身物品在处置前发生变化，拒绝过期战利品计划');
      const nextPlayerInventory = lootPlan.nextPlayerInventory;
      const nextNpcInventories = lootPlan.nextCharacterInventories;
      const nextCharacters = useCharacterStore.getState().getAllCharacters().map(row => row.characterId === currentVictim.characterId
        ? { ...row, equipment: lootPlan.victimEquipment } : row);
      const ownership = validateUniqueItemOwnership(nextPlayerInventory, nextCharacters, nextNpcInventories, systemInventory);
      if (!ownership.ok) throw new Error(`战利品所有权校验失败：${ownership.error || 'unknown'}`);

      const nextNow = useGameStore.getState().gameTimeInHours;
      const receiptId = `combat-death:${currentVictim.characterId}:${nextNow}`;
      const victimLedger = currency > 0 ? [{ id: `${receiptId}:victim`, kind: 'combat_loot' as const, occurredAtHours: nextNow,
        amount: -currency, currencyBefore: currency, currencyAfter: 0, description: `随身现金被 ${currentKiller.name} 收缴`,
        referenceId: receiptId, counterpartyCharacterId: currentKiller.characterId }] : [];
      const killerLedger = currency > 0 ? [{ id: `${receiptId}:killer`, kind: 'combat_loot' as const, occurredAtHours: nextNow,
        amount: currency, currencyBefore: killerCurrency, currencyAfter: killerCurrency + currency,
        description: `收缴 ${currentVictim.name} 的实际随身现金`, referenceId: receiptId,
        counterpartyCharacterId: currentVictim.characterId }] : [];
      const victimAssets = appendEconomyLedger({ ...currentVictim.assets, currency: 0 }, victimLedger);
      const killerAssets = appendEconomyLedger({ ...currentKiller.assets, currency: currentKillerCurrency + currency }, killerLedger);
      const estate = createInheritanceEstate({ owner: { ...currentVictim, assets: victimAssets }, deceasedAtHours: nextNow, itemIds: [] });

      useInventoryStore.setState({ inventory: nextPlayerInventory });
      useCharacterInventoryStore.setState({ inventories: nextNpcInventories });
      useCharacterStore.getState()._internal_updateCharacter(currentKiller.characterId!, { assets: killerAssets },
        { origin: 'combat:loot-credit', parameters: { receiptId, victimCharacterId: currentVictim.characterId, currency, itemIds } });
      useCharacterStore.getState()._internal_updateCharacter(currentVictim.characterId!, {
        lifeStatus: 'deceased', deceasedAtHours: nextNow, combatStatus: 'defeated', captivity: undefined,
        equipment: lootPlan.victimEquipment,
        assets: victimAssets, inheritanceEstate: estate, combatDispositionReceiptId: receiptId,
      }, { origin: 'combat:formal-death', parameters: { receiptId, killerCharacterId: currentKiller.characterId, itemIds } });
      const committed = useCharacterStore.getState().getAllCharacters();
      const committedOwnership = validateUniqueItemOwnership(useInventoryStore.getState().inventory, committed,
        useCharacterInventoryStore.getState().inventories, useSystemInventoryStore.getState().inventory);
      if (!committedOwnership.ok) throw new Error(`死亡战利品提交后所有权回读失败：${committedOwnership.error || 'unknown'}`);
      const reloadedVictim = requireCharacter(currentVictim.characterId!);
      const reloadedKiller = requireCharacter(currentKiller.characterId!);
      const killerContainer = currentKiller.characterId === currentProtagonistId
        ? useInventoryStore.getState().inventory : (useCharacterInventoryStore.getState().inventories[currentKiller.characterId!] || []);
      const committedLootIds = [...useInventoryStore.getState().inventory, ...Object.values(useCharacterInventoryStore.getState().inventories).flat(),
        ...useSystemInventoryStore.getState().inventory, ...committed.flatMap(row => Object.values(row.equipment || {}).filter((item): item is Item => !!item))]
        .filter(item => itemIds.includes(item.id)).map(item => item.id).sort();
      const estateAssetIds = reloadedVictim.inheritanceEstate?.assetIds || [];
      const expectedAssetIds = Object.entries(currentVictim.assets || {}).flatMap(([key, rows]) =>
        ['realEstate', 'businesses', 'stocks', 'vehicles', 'specialVehicles', 'ownedFactions', 'knowledgeReserve'].includes(key) && Array.isArray(rows)
          ? (rows as Array<{ id: string }>).map(row => row.id) : []).sort();
      if (reloadedVictim.lifeStatus !== 'deceased' || reloadedVictim.inheritanceEstate?.itemIds.length !== 0
        || reloadedVictim.assets.currency !== 0 || reloadedKiller.assets.currency !== killerCurrency + currency
        || JSON.stringify(committedLootIds) !== JSON.stringify(itemIds)
        || itemIds.some(id => !killerContainer.some(item => item.id === id))
        || JSON.stringify([...estateAssetIds].sort()) !== JSON.stringify(expectedAssetIds)) {
        throw new Error('正式死亡/物品所有权/现金/非随身遗产边界回读不一致，事务回滚');
      }
      return { itemIds, currency };
    },
  });
}

/** Real multi-character and faction-wallet cash settlement; non-cash asset certificates remain a separate future adapter. */
export async function settleRansom(input: { captorCharacterId: string; captiveCharacterId: string; payerCharacterIds: string[]; payerFactionIds?: string[]; amount: number; commandId?: string }): Promise<Array<{ payerId: string; amount: number }>> {
  const captor = requireCharacter(input.captorCharacterId);
  const captive = requireCharacter(input.captiveCharacterId);
  if (captor.lifeStatus === 'deceased') throw new Error('已故角色不能收取赎金');
  if (captive.lifeStatus === 'deceased') throw new Error('已故角色不能支付赎金或被释放');
  const initialCapture = captive.captivity;
  if (!initialCapture || initialCapture.status !== 'captured' || initialCapture.captorCharacterId !== captor.characterId) {
    throw new Error('赎金对象并非由当前角色俘虏');
  }
  const characterPayerIds = input.payerCharacterIds || [];
  const factionPayerIds = input.payerFactionIds || [];
  if (!characterPayerIds.length && !factionPayerIds.length) throw new Error('赎金付款人清单无效');
  if (characterPayerIds.includes(captor.characterId!)) throw new Error('俘虏方不能作为自己的赎金付款人');
  const eligibleCharacters = new Set(getEligibleRansomPayerCharacterIds(captive.characterId!));
  const eligibleFactions = new Set(getEligibleRansomFactionIds(captive.characterId!));
  if (characterPayerIds.some(id => !eligibleCharacters.has(id))) throw new Error('角色付款人必须是被俘者本人、其直系亲属或所属势力成员');
  if (factionPayerIds.some(id => !eligibleFactions.has(id))) throw new Error('势力付款人必须是被俘者所属势力');
  const payerKeys = [...characterPayerIds.map(id => `character:${id}`), ...factionPayerIds.map(id => `faction:${id}`)];
  if (new Set(payerKeys).size !== payerKeys.length) throw new Error('赎金付款人重复');
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new Error('赎金金额必须是正整数');
  const capacities = [
    ...characterPayerIds.map(id => { const payer = requireCharacter(id); if (payer.lifeStatus === 'deceased') throw new Error('已故角色不能支付赎金');
      return { payerId: `character:${id}`, availableCurrency: Math.floor(requireCurrency(payer.assets.currency, '付款人现金')), captiveToPayerAffinity: id === captive.characterId ? 100 : getVerifiedDirectedAffinity(captive, payer) ?? (() => { throw new Error('付款人关系好感证据缺失或身份冲突'); })() }; }),
    ...factionPayerIds.map(id => { const faction = findFactionById(id);
      return { payerId: `faction:${id}`, availableCurrency: Math.floor(requireCurrency(faction.assets?.currency ?? 0, '势力可用现金')), captiveToPayerAffinity: getFactionAffinity(captive, faction) ?? (() => { throw new Error('势力关系好感证据缺失或身份冲突'); })() }; }),
  ];
  const allocation = allocateRansomPayment(planRansomContributions(capacities), input.amount);
  const now = useGameStore.getState().gameTimeInHours;
  const captureId = initialCapture.captureId || `${captive.characterId}:${initialCapture.capturedAtHours}`;
  const commandId = input.commandId || `combat-ransom:${captureId}:${input.amount}`;
  return executeAuthoritativeMutation({
    mode: 'interaction', commandType: 'combat.disposition', actorId: captor.characterId!, targetId: captive.characterId!, commandId,
    origin: 'combat:ransom-settlement', parameters: { operation: 'ransom', captorCharacterId: captor.characterId,
      captiveCharacterId: captive.characterId, captureId, payerCharacterIds: characterPayerIds, payerFactionIds: factionPayerIds,
      allocation, amount: input.amount, ruleId: COMBAT_DISPOSITION_DEFAULTS_V1.ruleId },
    mutate: () => {
      const currentCaptor = requireCharacter(captor.characterId!);
      const currentCaptive = requireCharacter(captive.characterId!);
      const currentCapture = currentCaptive.captivity;
      if (currentCaptor.lifeStatus === 'deceased' || currentCaptive.lifeStatus === 'deceased'
        || !currentCapture || currentCapture.status !== 'captured'
        || currentCapture.captorCharacterId !== currentCaptor.characterId
        || (currentCapture.captureId || `${currentCaptive.characterId}:${currentCapture.capturedAtHours}`) !== captureId) {
        throw new Error('赎金提交时俘虏归属或看押事件已变化');
      }
      const currentEligibleCharacters = new Set(getEligibleRansomPayerCharacterIds(currentCaptive.characterId!));
      const currentEligibleFactions = new Set(getEligibleRansomFactionIds(currentCaptive.characterId!));
      if (characterPayerIds.some(id => !currentEligibleCharacters.has(id)) || factionPayerIds.some(id => !currentEligibleFactions.has(id))) {
        throw new Error('赎金提交时付款人亲属/势力资格已变化');
      }
      const currentCountries = useWorldStore.getState().countries;
      const currentFactions = allWorldFactions(currentCountries);
      const currentCapacities = [
        ...characterPayerIds.map(id => { const payer = requireCharacter(id); if (payer.lifeStatus === 'deceased') throw new Error('付款人在提交时已死亡'); return { payerId: `character:${id}`, availableCurrency: Math.floor(requireCurrency(payer.assets.currency, '付款人当前现金')), captiveToPayerAffinity: id === currentCaptive.characterId ? 100 : getVerifiedDirectedAffinity(currentCaptive, payer) ?? (() => { throw new Error('付款人关系好感证据缺失或身份冲突'); })() }; }),
        ...factionPayerIds.map(id => { const matches = currentFactions.filter(faction => faction.id === id); if (matches.length !== 1) throw new Error('势力付款身份在提交时不唯一或已不存在'); const faction = matches[0];
          return { payerId: `faction:${id}`, availableCurrency: Math.floor(requireCurrency(faction.assets?.currency ?? 0, '势力当前现金')), captiveToPayerAffinity: getFactionAffinity(currentCaptive, faction) ?? (() => { throw new Error('势力关系好感证据缺失或身份冲突'); })() }; }),
      ];
      const currentAllocation = allocateRansomPayment(planRansomContributions(currentCapacities), input.amount);
      if (JSON.stringify(currentAllocation) !== JSON.stringify(allocation)) throw new Error('付款人现金或关系证据发生变化，赎金计划已失效');

      let captorCurrency = requireCurrency(currentCaptor.assets.currency, '俘虏方现金');
      const captorBefore = captorCurrency;
      const characterUpdates: Array<{ character: Character; assets: Character['assets'] }> = [];
      const factionUpdates = new Map<string, Faction['assets']>();
      const captorLedgerEntries: Array<import('../domain/v214ModelExtensions').EconomyLedgerEntry> = [];
      const factionDebits = new Map<string, number>();
      const characterDebits = new Map<string, number>();
      for (const row of allocation) {
        if (row.amount === 0) continue;
        const [kind, id] = row.payerId.split(':', 2);
        const before = captorCurrency;
        captorCurrency += row.amount;
        if (!Number.isFinite(captorCurrency) || captorCurrency > Number.MAX_SAFE_INTEGER) throw new Error('赎金入账超出安全数值范围');
        if (kind === 'character') {
          const payer = requireCharacter(id);
          const payerBefore = requireCurrency(payer.assets.currency, '付款人当前现金');
          if (row.amount > payerBefore) throw new Error('付款人现金不足');
          const payerAfter = payerBefore - row.amount;
          const debit = { id: `${commandId}:${row.payerId}:debit`, kind: 'ransom' as const, occurredAtHours: now,
            amount: -row.amount, currencyBefore: payerBefore, currencyAfter: payerAfter, description: `为 ${currentCaptive.name} 支付赎金`,
            referenceId: commandId, counterpartyCharacterId: currentCaptor.characterId };
          characterUpdates.push({ character: payer, assets: appendEconomyLedger({ ...payer.assets, currency: payerAfter }, [debit]) });
          characterDebits.set(id, payerAfter);
          captorLedgerEntries.push({ id: `${commandId}:${row.payerId}:captor-credit`, kind: 'ransom', occurredAtHours: now,
            amount: row.amount, currencyBefore: before, currencyAfter: captorCurrency, description: `收到 ${payer.name} 支付的赎金`,
            referenceId: commandId, counterpartyCharacterId: payer.characterId });
        } else if (kind === 'faction') {
          const matches = currentFactions.filter(faction => faction.id === id);
          if (matches.length !== 1) throw new Error('势力付款账户不存在或身份冲突');
          const faction = matches[0];
          const payerBefore = requireCurrency(faction.assets?.currency ?? 0, '势力当前现金');
          if (row.amount > payerBefore) throw new Error('势力金库现金不足');
          const payerAfter = payerBefore - row.amount;
          const debit = { id: `${commandId}:${row.payerId}:debit`, kind: 'ransom' as const, occurredAtHours: now,
            amount: -row.amount, currencyBefore: payerBefore, currencyAfter: payerAfter, description: `为 ${currentCaptive.name} 支付赎金`,
            referenceId: commandId, counterpartyCharacterId: currentCaptor.characterId };
          factionUpdates.set(id, appendEconomyLedger({ ...faction.assets, currency: payerAfter }, [debit]));
          factionDebits.set(id, payerAfter);
          captorLedgerEntries.push({ id: `${commandId}:${row.payerId}:captor-credit`, kind: 'ransom', occurredAtHours: now,
            amount: row.amount, currencyBefore: before, currencyAfter: captorCurrency, description: `收到势力 ${faction.name} 支付的赎金`,
            referenceId: commandId, counterpartyFactionId: faction.id });
        } else throw new Error('未知赎金付款主体');
      }
      const captorAssets = appendEconomyLedger({ ...currentCaptor.assets, currency: captorCurrency }, captorLedgerEntries);
      for (const update of characterUpdates) useCharacterStore.getState()._internal_updateCharacter(update.character.characterId!, { assets: update.assets },
        { origin: 'combat:ransom-payer-debit', parameters: { commandId, captorCharacterId: currentCaptor.characterId } });
      if (factionUpdates.size) {
        const nextCountries = mapWorldFactions(currentCountries, faction => factionUpdates.has(faction.id) ? { ...faction, assets: factionUpdates.get(faction.id)! } : faction);
        useWorldStore.setState({ countries: nextCountries });
      }
      useCharacterStore.getState()._internal_updateCharacter(currentCaptor.characterId!, { assets: captorAssets },
        { origin: 'combat:ransom-captor-credit', parameters: { commandId, amount: input.amount, payerIds: allocation.map(row => row.payerId) } });
      const captiveHasHealth = (currentCaptive.combatResources?.currentExternalHealth ?? 0) > 0 || (currentCaptive.combatResources?.currentInternalHealth ?? 0) > 0;
      useCharacterStore.getState()._internal_updateCharacter(currentCaptive.characterId!, { captivity: undefined, combatStatus: captiveHasHealth ? 'active' : 'defeated' },
        { origin: 'combat:ransom-release', parameters: { commandId, totalPaid: input.amount } });
      const committedCaptor = requireCharacter(currentCaptor.characterId!);
      const committedCaptive = requireCharacter(currentCaptive.characterId!);
      if (committedCaptor.assets.currency !== captorBefore + input.amount
        || committedCaptive.captivity?.status === 'captured'
        || captorLedgerEntries.some(entry => !committedCaptor.assets.ledger?.some(saved => saved.id === entry.id))) throw new Error('赎金结算读回失败');
      for (const [id, balance] of characterDebits) { const payer = requireCharacter(id); if (payer.assets.currency !== balance || !payer.assets.ledger?.some(entry => entry.id === `${commandId}:character:${id}:debit`)) throw new Error(`付款人 ${id} 现金/账本回读失败`); }
      if (factionDebits.size) {
        const afterFactions = allWorldFactions(useWorldStore.getState().countries);
        for (const [id, balance] of factionDebits) { const rows = afterFactions.filter(faction => faction.id === id); if (rows.length !== 1 || (rows[0].assets.currency ?? 0) !== balance || !rows[0].assets.ledger?.some(entry => entry.id === `${commandId}:faction:${id}:debit`)) throw new Error(`势力 ${id} 金库/账本回读失败`); }
      }
      return allocation;
    },
  });
}

/** Current deterministic rescue signal; event scheduling and faction diplomacy are extension points. */
export function getCaptiveRescueCandidates(captiveCharacterId: string): string[] {
  const captive = requireCharacter(captiveCharacterId);
  const eligible = new Set(getEligibleRansomPayerCharacterIds(captiveCharacterId));
  return useCharacterStore.getState().getAllCharacters().filter(candidate => candidate.characterId
    && candidate.characterId !== captive.characterId && candidate.characterId !== captive.captivity?.captorCharacterId && candidate.lifeStatus !== 'deceased' && eligible.has(candidate.characterId)
    && getVerifiedDirectedAffinity(captive, candidate) !== null
    && shouldAttemptRescue(getVerifiedDirectedAffinity(captive, candidate)!)).map(candidate => candidate.characterId!);
}
