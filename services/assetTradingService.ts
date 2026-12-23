import type { Asset, PlayerAssets } from '../types';
import '../domain/v214ModelExtensions';
import { appendEconomySettlementLedger } from '../domain/economy';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import type { Character } from '../types';
import { assertWorldTextAllowed } from '../domain/worldContentPolicy';

export type TradeableAssetCategory = 'realEstate' | 'businesses' | 'vehicles' | 'specialVehicles' | 'knowledgeReserve';
const TRADEABLE_ASSET_CATEGORIES = new Set<TradeableAssetCategory>([
  'realEstate', 'businesses', 'vehicles', 'specialVehicles', 'knowledgeReserve',
]);
function assertTradeableCategory(value: unknown): asserts value is TradeableAssetCategory {
  if (typeof value !== 'string' || !TRADEABLE_ASSET_CATEGORIES.has(value as TradeableAssetCategory)) {
    throw new Error('不支持的资产交易类别');
  }
}
function findCharacter(characterId: string): Character {
  const matches = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === characterId);
  if (matches.length !== 1) throw new Error(matches.length ? '资产持有人身份不唯一' : '找不到资产持有人');
  return matches[0];
}
function validatePrice(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${label}必须为非负安全整数`);
  return value;
}
function assertValidWallet(currency: number): void {
  if (!Number.isSafeInteger(currency) || currency < 0) throw new Error('资产钱包余额不是有效的非负安全整数');
}
function assetIds(assets: PlayerAssets): Set<string> {
  const ids = new Set<string>();
  const categories: Array<TradeableAssetCategory | 'stocks' | 'ownedFactions'> = ['realEstate', 'businesses', 'vehicles', 'specialVehicles', 'knowledgeReserve', 'stocks', 'ownedFactions'];
  for (const key of categories) {
    for (const asset of assets[key] || []) {
      if (!asset?.id || ids.has(asset.id)) throw new Error(`资产目录 ${key} 存在缺失或重复 ID`);
      ids.add(asset.id);
    }
  }
  return ids;
}
function assertLedgerEntry(actualAssets: PlayerAssets, expected: {
  id: string; kind: 'asset_purchase' | 'asset_sale'; occurredAtHours: number; amount: number;
  currencyBefore: number; currencyAfter: number; description: string; referenceId: string;
}): void {
  const matches = (Array.isArray(actualAssets.ledger) ? actualAssets.ledger : []).filter(row => row.id === expected.id);
  if (matches.length !== 1) throw new Error(`资产交易回读失败：账本 ${expected.id} 不存在或不唯一`);
  const row = matches[0];
  if (row.kind !== expected.kind || row.occurredAtHours !== expected.occurredAtHours
    || row.amount !== expected.amount || row.currencyBefore !== expected.currencyBefore
    || row.currencyAfter !== expected.currencyAfter || row.description !== expected.description
    || row.referenceId !== expected.referenceId) {
    throw new Error(`资产交易回读失败：账本 ${expected.id} 内容不一致`);
  }
}

/** Buy a generated, priced property/business/vehicle/knowledge asset into an owned portfolio. */
export async function purchaseAsset(input: {
  transactionId: string; ownerCharacterId: string; category: TradeableAssetCategory; asset: Asset; price: number;
}): Promise<void> {
  if (typeof input.transactionId !== 'string' || !input.transactionId.trim()) throw new Error('资产交易 ID 不能为空');
  assertTradeableCategory(input.category);
  const price = validatePrice(input.price, '资产买入价格');
  if (typeof input.ownerCharacterId !== 'string' || !input.ownerCharacterId.trim()) throw new Error('资产持有人身份无效');
  if (!input.asset || typeof input.asset.id !== 'string' || !input.asset.id.trim()
    || typeof input.asset.name !== 'string' || !input.asset.name.trim()
    || !Number.isSafeInteger(input.asset.value) || input.asset.value < 0) throw new Error('待购资产信息无效');
  const safeAsset = { ...input.asset, name: assertWorldTextAllowed(input.asset.name.trim(), '交易资产名称'), description: assertWorldTextAllowed(String(input.asset.description || ''), '交易资产说明') };
  // Bind every purchased asset property into the command fingerprint; reusing a
  // transaction ID with altered asset details must be rejected, not replayed.
  let commandAsset: Asset;
  try { commandAsset = JSON.parse(JSON.stringify(safeAsset)) as Asset; }
  catch { throw new Error('待购资产必须是可持久化的普通数据对象'); }
  const character = findCharacter(input.ownerCharacterId);
  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'economy.asset.purchase', actorId: character.characterId!, targetId: character.characterId!,
    commandId: `asset-buy:${input.transactionId}`, origin: 'economy:asset-purchase',
    parameters: { transactionId: input.transactionId, category: input.category, assetId: commandAsset.id, price, asset: commandAsset },
    mutate: () => {
      // State-dependent checks deliberately live inside mutate: exact command replay
      // is resolved by executeAuthoritativeMutation before this handler runs.
      const current = findCharacter(input.ownerCharacterId);
      if (current.lifeStatus === 'deceased') throw new Error('已故角色不能进行资产交易');
      assertValidWallet(current.assets.currency);
      if (assetIds(current.assets).has(commandAsset.id)) throw new Error('当前资产组合已存在该资产 ID');
      if (current.assets.currency < price) throw new Error('资产买入资金不足');
      const currencyBefore = current.assets.currency;
      const currencyAfter = currencyBefore - price;
      const occurredAtHours = useGameStore.getState().gameTimeInHours;
      const entry = { id: `asset-buy:${input.transactionId}:ledger`, kind: 'asset_purchase' as const,
        occurredAtHours, amount: -price, currencyBefore, currencyAfter,
        description: `购买资产：${commandAsset.name}`, referenceId: commandAsset.id };
      const expectedAsset = { ...commandAsset, value: price };
      const nextAssets = appendEconomySettlementLedger({ ...current.assets, currency: currencyAfter,
        [input.category]: [...(current.assets[input.category] || []), expectedAsset] } as PlayerAssets, [entry]);
      useCharacterStore.getState()._internal_updateCharacter(input.ownerCharacterId, { assets: nextAssets },
        { origin: 'economy:asset-purchase', parameters: { transactionId: input.transactionId, assetId: commandAsset.id, price } });

      const readback = findCharacter(input.ownerCharacterId).assets;
      assertValidWallet(readback.currency);
      if (readback.currency !== currencyAfter) throw new Error('资产交易回读失败：买入后钱包余额不一致');
      const owned = (readback[input.category] || []).filter(row => row.id === commandAsset.id);
      if (owned.length !== 1 || JSON.stringify(owned[0]) !== JSON.stringify(expectedAsset)) {
        throw new Error('资产交易回读失败：买入资产所有权或内容不一致');
      }
      if (!assetIds(readback).has(commandAsset.id)) throw new Error('资产交易回读失败：买入资产未进入权威组合');
      assertLedgerEntry(readback, entry);
    },
  });
}

/** Sell an owned asset. Ownership removal and proceeds are one authoritative command. */
export async function sellOwnedAsset(input: {
  transactionId: string; ownerCharacterId: string; category: TradeableAssetCategory; assetId: string; salePrice: number;
}): Promise<void> {
  if (typeof input.transactionId !== 'string' || !input.transactionId.trim()) throw new Error('资产交易 ID 不能为空');
  assertTradeableCategory(input.category);
  const salePrice = validatePrice(input.salePrice, '资产出售价格');
  if (typeof input.ownerCharacterId !== 'string' || !input.ownerCharacterId.trim()) throw new Error('资产持有人身份无效');
  if (typeof input.assetId !== 'string' || !input.assetId.trim()) throw new Error('出售资产 ID 无效');
  const character = findCharacter(input.ownerCharacterId);
  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'economy.asset.sell', actorId: character.characterId!, targetId: character.characterId!,
    commandId: `asset-sell:${input.transactionId}`, origin: 'economy:asset-sale',
    parameters: { transactionId: input.transactionId, category: input.category, assetId: input.assetId, salePrice },
    mutate: () => {
      const current = findCharacter(input.ownerCharacterId);
      if (current.lifeStatus === 'deceased') throw new Error('已故角色不能进行资产交易');
      assertValidWallet(current.assets.currency);
      const currentIds = assetIds(current.assets);
      const rows = current.assets[input.category] || [];
      const matches = rows.filter(row => row.id === input.assetId);
      if (matches.length !== 1 || !currentIds.has(input.assetId)) throw new Error('出售资产必须且只能属于当前角色');
      const currencyBefore = current.assets.currency;
      const currencyAfter = currencyBefore + salePrice;
      if (!Number.isSafeInteger(currencyAfter)) throw new Error('出售所得超出安全整数范围');
      const assetName = matches[0].name;
      const occurredAtHours = useGameStore.getState().gameTimeInHours;
      const entry = { id: `asset-sell:${input.transactionId}:ledger`, kind: 'asset_sale' as const,
        occurredAtHours, amount: salePrice, currencyBefore, currencyAfter,
        description: `出售资产：${assetName}`, referenceId: input.assetId };
      const nextAssets = appendEconomySettlementLedger({ ...current.assets, currency: currencyAfter,
        [input.category]: rows.filter(row => row.id !== input.assetId) } as PlayerAssets, [entry]);
      useCharacterStore.getState()._internal_updateCharacter(input.ownerCharacterId, { assets: nextAssets },
        { origin: 'economy:asset-sale', parameters: { transactionId: input.transactionId, assetId: input.assetId, salePrice } });

      const readback = findCharacter(input.ownerCharacterId).assets;
      assertValidWallet(readback.currency);
      if (readback.currency !== currencyAfter) throw new Error('资产交易回读失败：出售后钱包余额不一致');
      if (assetIds(readback).has(input.assetId)) throw new Error('资产交易回读失败：出售资产仍保留在持有人组合中');
      assertLedgerEntry(readback, entry);
    },
  });
}
