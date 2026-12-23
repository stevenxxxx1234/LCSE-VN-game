import { allWorldFactions, mapWorldFactions } from '../domain/worldTerritory';
import type { Character, Country, Faction } from '../types';
import '../domain/v215ModelExtensions';
import type { EconomyLedgerEntry } from '../domain/v214ModelExtensions';
import { appendEconomyLedger } from '../domain/economy';
import { buildFactionLibraryBook, planFactionLibraryPurchase } from '../domain/factionLibraryRules';
import { validateUniqueItemOwnership } from '../domain/itemOwnership';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { pickupItems } from './itemTransactionService';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useWorldStore } from '../stores/useWorldStore';
import { useGameStore } from '../stores/useGameStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { useSystemInventoryStore } from '../stores/useSystemInventoryStore';

function findCharacter(characterId: string): Character {
  const matches = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === characterId);
  if (matches.length !== 1) throw new Error(matches.length ? '角色身份 ID 不唯一。' : '找不到购买者角色。');
  return matches[0];
}

function locateFaction(countries: readonly Country[], factionId: string): Faction | undefined {
  const rows = allWorldFactions(countries).filter(row => row.id === factionId);
  if (rows.length > 1) throw new Error('组织 ID 重复，已拒绝典籍交易。');
  return rows[0];
}

function cloneCountries(): Country[] {
  return JSON.parse(JSON.stringify(useWorldStore.getState().countries || [])) as Country[];
}

function getCurrentOffer(faction: Faction, offerId: string) {
  const matches = (faction.libraryOffers || []).filter(row => row.id === offerId);
  if (matches.length !== 1) throw new Error(matches.length ? '功法阁商品 ID 重复。' : '该组织没有此典籍商品。');
  return matches[0];
}

function sameOfferSnapshot(left: unknown, right: unknown): boolean {
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  const project = (value: any) => ({
    id: value.id, abilityId: value.abilityId, name: value.name, description: value.description,
    category: value.category, subCategory: value.subCategory, tier: value.tier, qualityTier: value.qualityTier,
    price: value.price, stockRemaining: value.stockRemaining, requiresMembership: value.requiresMembership,
    requiresCultivation: value.requiresCultivation, minimumCultivationTier: value.minimumCultivationTier,
    requiredProfessionCategory: value.requiredProfessionCategory, minimumProfessionTier: value.minimumProfessionTier,
    resourceCost: value.resourceCost, cooldownHours: value.cooldownHours, damageMode: value.damageMode,
    elementalAffinity: Array.isArray(value.elementalAffinity) ? [...value.elementalAffinity].sort() : value.elementalAffinity,
    minimumAptitudeTier: value.minimumAptitudeTier, effectProfile: value.effectProfile,
    prerequisiteAbilityIds: Array.isArray(value.prerequisiteAbilityIds) ? [...value.prerequisiteAbilityIds].sort() : value.prerequisiteAbilityIds,
  });
  return JSON.stringify(project(left)) === JSON.stringify(project(right));
}

function isMember(faction: Faction, characterId: string): boolean {
  return (faction.memberCharacterIds || []).includes(characterId)
    || (faction.enrollments || []).some(row => row.characterId === characterId);
}

function ownsPurchasedBook(characterId: string, protagonistId: string | null, itemId: string): boolean {
  const inventory = useInventoryStore.getState().inventory;
  const characters = useCharacterStore.getState().getAllCharacters();
  const characterInventories = useCharacterInventoryStore.getState().inventories;
  const systemInventory = useSystemInventoryStore.getState().inventory;
  const ownership = validateUniqueItemOwnership(inventory, characters, characterInventories, systemInventory);
  if (!ownership.ok) return false;
  const items = characterId === protagonistId ? inventory : (characterInventories[characterId] || []);
  return items.filter(item => item?.id === itemId).length === 1;
}

/** Place a newly purchased book in the buyer's own authoritative container. */
function deliverPurchasedBook(characterId: string, protagonistId: string | null, book: ReturnType<typeof buildFactionLibraryBook>): void {
  if (characterId === protagonistId) {
    throw new Error('主角典籍必须通过既有拾取事务入包。');
  }
  const characterStore = useCharacterStore.getState();
  const inventoryStore = useInventoryStore.getState();
  const characterInventoryStore = useCharacterInventoryStore.getState();
  const currentInventories = characterInventoryStore.inventories || {};
  const nextInventories = {
    ...currentInventories,
    [characterId]: [...(currentInventories[characterId] || []), book],
  };
  const ownership = validateUniqueItemOwnership(
    inventoryStore.inventory, characterStore.getAllCharacters(), nextInventories,
    useSystemInventoryStore.getState().inventory
  );
  if (!ownership.ok) throw new Error(`NPC 典籍入库前所有权校验失败：${ownership.error || '未知所有权冲突'}`);
  useCharacterInventoryStore.setState({ inventories: nextInventories });
  if (!ownsPurchasedBook(characterId, protagonistId, book.id)) {
    throw new Error('典籍未能进入购买 NPC 的个人物品容器。');
  }
}

/**
 * Purchases one physical study book. Buyer-owned inventory delivery, both wallets
 * and shop stock share the same outer turn snapshot, so any later failure restores
 * every affected domain. A caller-supplied purchaseId makes retries safe.
 */
export async function purchaseFactionLibraryBook(input: {
  characterId: string;
  factionId: string;
  offerId: string;
  purchaseId: string;
}): Promise<{ itemId: string; itemName: string; price: number }> {
  if (!/^[a-zA-Z0-9:_-]{8,160}$/.test(input.purchaseId)) throw new Error('典籍购买编号无效。');
  const initialCharacter = findCharacter(input.characterId);
  const referenceId = `faction-library:${input.purchaseId}`;
  const priorBuyerEntry = (initialCharacter.assets.ledger || []).find(entry => entry.id === `${referenceId}:buyer`);
  if (priorBuyerEntry) {
    const expectedItemId = `faction-book:${input.purchaseId}`;
    if (priorBuyerEntry.kind !== 'book_purchase' || priorBuyerEntry.referenceId !== referenceId
      || priorBuyerEntry.counterpartyFactionId !== input.factionId || priorBuyerEntry.relatedOfferId !== input.offerId
      || priorBuyerEntry.relatedItemId !== expectedItemId || typeof priorBuyerEntry.relatedItemName !== 'string'
      || !Number.isSafeInteger(priorBuyerEntry.amount) || priorBuyerEntry.amount >= 0) {
      throw new Error('典籍购买编号已绑定不同交易，拒绝重复执行。');
    }
    const replayFaction = locateFaction(cloneCountries(), input.factionId);
    const sellerEntry = (replayFaction?.assets as any)?.ledger?.find((entry: any) => entry.id === `${referenceId}:seller`);
    if (!sellerEntry || sellerEntry.kind !== 'book_purchase' || sellerEntry.referenceId !== referenceId
      || sellerEntry.amount !== -priorBuyerEntry.amount || sellerEntry.counterpartyCharacterId !== input.characterId
      || sellerEntry.relatedOfferId !== input.offerId || sellerEntry.relatedItemId !== expectedItemId
      || sellerEntry.relatedItemName !== priorBuyerEntry.relatedItemName) {
      throw new Error('典籍交易的买卖双方账本不一致，已阻止将不完整交易报告为成功。');
    }
    if (!ownsPurchasedBook(input.characterId, useCharacterStore.getState().protagonistId, expectedItemId)) {
      throw new Error('典籍购买账本存在，但物品未归属于原购买角色；拒绝将不完整交易报告为成功。');
    }
    return { itemId: expectedItemId, itemName: priorBuyerEntry.relatedItemName, price: -priorBuyerEntry.amount };
  }
  const protagonistId = useCharacterStore.getState().protagonistId;
  if (!input.characterId || !initialCharacter.characterId) throw new Error('购买者必须具有稳定角色身份 ID。');
  if (initialCharacter.lifeStatus === 'deceased') throw new Error('已故角色不能购买典籍。');
  const initialCountries = cloneCountries();
  const initialFaction = locateFaction(initialCountries, input.factionId);
  if (!initialFaction) throw new Error('典籍所属组织不存在。');
  const initialOffer = getCurrentOffer(initialFaction, input.offerId);
  const initialPlan = planFactionLibraryPurchase({ offer: initialOffer, characterCurrency: initialCharacter.assets.currency,
    factionCurrency: initialFaction.assets?.currency ?? 0, isMember: isMember(initialFaction, input.characterId) });
  if (!initialPlan.ok) throw new Error(initialPlan.reason);
  const book = buildFactionLibraryBook({ offer: initialOffer, purchaseId: input.purchaseId, factionId: input.factionId });

  let preparedPurchase: {
    currencyBefore: number;
    characterEntry: EconomyLedgerEntry;
    result: { itemId: string; itemName: string; price: number };
  } | null = null;

  return executeAuthoritativeMutation({
    mode: 'story', commandType: 'economy.book.purchase', actorId: input.characterId, targetId: input.characterId,
    commandId: `faction-library-purchase:${input.purchaseId}`, origin: 'faction-library:purchase',
    parameters: { purchaseId: input.purchaseId, factionId: input.factionId, offerId: input.offerId,
      itemId: book.id, abilityId: initialOffer.abilityId, price: initialOffer.price },
    beforeExecute: async () => {
      const latestCharacter = findCharacter(input.characterId);
      const latestProtagonistId = useCharacterStore.getState().protagonistId;
      if (latestCharacter.lifeStatus === 'deceased' || !latestCharacter.characterId
        || latestProtagonistId !== protagonistId) {
        throw new Error('购买期间角色状态或背包身份发生变化。');
      }
      const latestFaction = locateFaction(useWorldStore.getState().countries || [], input.factionId);
      if (!latestFaction) throw new Error('购买期间目标组织已不存在。');
      const latestOffer = getCurrentOffer(latestFaction, input.offerId);
      const plan = planFactionLibraryPurchase({ offer: latestOffer, characterCurrency: latestCharacter.assets.currency,
        factionCurrency: latestFaction.assets?.currency ?? 0, isMember: isMember(latestFaction, input.characterId) });
      if (!plan.ok) throw new Error(plan.reason);
      if (!sameOfferSnapshot(latestOffer, initialOffer)) throw new Error('购买期间典籍价格、库存或能力内容发生变化。');

      // Item placement and the two-sided money/stock settlement all happen under
      // the outer transaction snapshot. The synchronous command handler below
      // must never return a Promise: GameCommandExecutor commits synchronously.
      if (input.characterId === latestProtagonistId) {
        await pickupItems([book]);
      } else {
        deliverPurchasedBook(input.characterId, latestProtagonistId, book);
      }
      const character = findCharacter(input.characterId);
      if (character.lifeStatus === 'deceased' || !ownsPurchasedBook(input.characterId, latestProtagonistId, book.id)) {
        throw new Error('典籍未能归属购买角色，交易已回滚。');
      }

      const countries = cloneCountries();
      const faction = locateFaction(countries, input.factionId);
      if (!faction) throw new Error('正式结算时组织已不存在。');
      const offer = getCurrentOffer(faction, input.offerId);
      const currentPlan = planFactionLibraryPurchase({ offer, characterCurrency: character.assets.currency,
        factionCurrency: faction.assets?.currency ?? 0, isMember: isMember(faction, input.characterId) });
      if (!currentPlan.ok) throw new Error(currentPlan.reason);
      if (!sameOfferSnapshot(offer, initialOffer)) throw new Error('典籍内容、库存或售价发生变化，交易已取消。');

      const happenedAt = useGameStore.getState().gameTimeInHours;
      const referenceId = `faction-library:${input.purchaseId}`;
      if ((character.assets.ledger || []).some(entry => entry.id === `${referenceId}:buyer`)) throw new Error('典籍购买已结算，禁止重复扣款。');
      if (((faction.assets as any)?.ledger || []).some((entry: any) => entry.id === `${referenceId}:seller`)) throw new Error('组织账本中已存在相同典籍交易编号。');
      const characterEntry = { id: `${referenceId}:buyer`, kind: 'book_purchase' as const, occurredAtHours: happenedAt,
        amount: -offer.price, currencyBefore: character.assets.currency, currencyAfter: currentPlan.characterCurrencyAfter,
        description: `从组织 ${faction.name} 购买典籍：${offer.name}`, referenceId, counterpartyFactionId: faction.id,
        relatedOfferId: offer.id, relatedItemId: book.id, relatedItemName: book.name };

      let updated = false;
      const nextCountries = mapWorldFactions(countries, current => {
        if (current.id !== faction.id) return current;
        const currentOffer = getCurrentOffer(current, input.offerId);
        if (currentOffer.stockRemaining !== null && currentOffer.stockRemaining <= 0) throw new Error('典籍库存已被其他交易售罄。');
        const factionEntry = { id: `${referenceId}:seller`, kind: 'book_purchase' as const, occurredAtHours: happenedAt,
          amount: offer.price, currencyBefore: faction.assets?.currency ?? 0, currencyAfter: currentPlan.factionCurrencyAfter,
          description: `出售典籍：${offer.name}`, referenceId, counterpartyCharacterId: character.characterId!, counterpartyFactionId: faction.id,
          relatedOfferId: offer.id, relatedItemId: book.id, relatedItemName: book.name };
        updated = true;
        return { ...current, assets: appendEconomyLedger({ ...(current.assets || {}), currency: currentPlan.factionCurrencyAfter }, [factionEntry]),
          libraryOffers: (current.libraryOffers || []).map(row => row.id === offer.id ? { ...row, stockRemaining: currentPlan.stockAfter } : row) };
      });
      if (!updated) throw new Error('组织典籍库存无法更新。');
      countries.splice(0, countries.length, ...nextCountries);

      // The world-store API is asynchronous and command-wrapped. Await it during
      // preflight, while the parent snapshot is open, never from mutate().
      await useWorldStore.getState()._internal_setCountries(countries);
      const committedFaction = locateFaction(useWorldStore.getState().countries || [], input.factionId);
      if (!committedFaction || committedFaction.assets?.currency !== currentPlan.factionCurrencyAfter
        || !((committedFaction.assets as any)?.ledger || []).some((entry: any) => entry.id === `${referenceId}:seller`
          && entry.relatedItemId === book.id && entry.amount === offer.price)) {
        throw new Error('组织典籍交易记录未能完整写入，交易已回滚。');
      }
      const committedOffer = getCurrentOffer(committedFaction, input.offerId);
      if (committedOffer.stockRemaining !== currentPlan.stockAfter) throw new Error('组织典籍库存写入结果不一致，交易已回滚。');

      preparedPurchase = {
        currencyBefore: character.assets.currency,
        characterEntry,
        result: { itemId: book.id, itemName: book.name, price: offer.price },
      };
    },
    mutate: () => {
      // Keep GameCommandExecutor's handler strictly synchronous. Returning an
      // async handler here would mark the command committed before its writes.
      const prepared = preparedPurchase;
      if (!prepared) throw new Error('典籍交易尚未完成异步预检，拒绝提交。');
      const character = findCharacter(input.characterId);
      if (character.lifeStatus === 'deceased' || !ownsPurchasedBook(input.characterId, useCharacterStore.getState().protagonistId, prepared.result.itemId)) {
        throw new Error('典籍结算期间购买角色死亡或物品所有权发生变化。');
      }
      if (character.assets.currency !== prepared.currencyBefore
        || (character.assets.ledger || []).some(entry => entry.id === prepared.characterEntry.id)) {
        throw new Error('购买者资金或账本在典籍结算期间发生变化，交易已回滚。');
      }
      useCharacterStore.getState()._internal_updateCharacter(character.characterId!, {
        assets: appendEconomyLedger({ ...character.assets, currency: prepared.characterEntry.currencyAfter }, [prepared.characterEntry]),
      }, { origin: 'faction-library:purchase-wallet', parameters: { purchaseId: input.purchaseId, factionId: input.factionId,
        offerId: input.offerId, price: prepared.result.price } });
      const committedBuyer = findCharacter(input.characterId);
      const committedEntry = (committedBuyer.assets.ledger || []).filter(entry => entry.id === prepared.characterEntry.id);
      if (committedBuyer.assets.currency !== prepared.characterEntry.currencyAfter || committedEntry.length !== 1
        || committedEntry[0].amount !== prepared.characterEntry.amount
        || !ownsPurchasedBook(input.characterId, useCharacterStore.getState().protagonistId, prepared.result.itemId)) {
        throw new Error('购买者钱包、账本或典籍所有权回读不一致，交易已回滚。');
      }
      return prepared.result;
    },
  });
}
