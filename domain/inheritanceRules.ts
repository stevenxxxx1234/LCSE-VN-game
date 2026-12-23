import type { Character, PlayerAssets } from '../types';
import type { InheritanceEstateState, EconomyLedgerEntry } from './v214ModelExtensions';

const ASSET_ARRAY_KEYS = ['realEstate', 'businesses', 'stocks', 'vehicles', 'specialVehicles', 'ownedFactions', 'knowledgeReserve'] as const;
type AssetArrayKey = typeof ASSET_ARRAY_KEYS[number];

function safeCurrency(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) throw new Error('遗产资金必须是有限的非负安全数值');
  return value;
}

function collectAssetIds(assets: Partial<PlayerAssets>): string[] {
  const ids: string[] = [];
  for (const key of ASSET_ARRAY_KEYS) {
    const rows = (assets as any)[key];
    if (rows === undefined) continue;
    if (!Array.isArray(rows)) throw new Error(`遗产资产 ${key} 清单格式无效`);
    for (const row of rows) {
      if (!row || typeof row.id !== 'string' || !row.id.trim()) throw new Error(`遗产资产 ${key} 缺少稳定 ID`);
      ids.push(row.id);
    }
  }
  if (new Set(ids).size !== ids.length) throw new Error('遗产中存在跨类别重复资产 ID，拒绝分配');
  return ids.sort();
}

export function createInheritanceEstate(input: {
  owner: Pick<Character, 'characterId' | 'name' | 'designatedHeirCharacterId' | 'assets'>;
  deceasedAtHours: number;
  itemIds?: readonly string[];
}): InheritanceEstateState {
  if (!input.owner.characterId) throw new Error('死亡角色缺少稳定 ID，无法建立遗产事件');
  if (!Number.isFinite(input.deceasedAtHours) || input.deceasedAtHours < 0) throw new Error('死亡时间无效');
  const heir = input.owner.designatedHeirCharacterId || null;
  if (heir === input.owner.characterId) throw new Error('角色不能指定自己为继承人');
  const currencyAtDeath = safeCurrency(input.owner.assets?.currency ?? 0);
  const assetIds = collectAssetIds(input.owner.assets || {});
  return {
    eventId: `inheritance:${input.owner.characterId}:${input.deceasedAtHours}`,
    ownerCharacterId: input.owner.characterId,
    beneficiaryCharacterId: heir,
    createdAtHours: input.deceasedAtHours,
    status: 'pending',
    currencyAtDeath,
    assetIds,
    itemIds: (() => { const values = [...(input.itemIds || [])]; if (values.some(id => typeof id !== 'string' || !id.trim()) || new Set(values).size !== values.length) throw new Error('遗产物品 ID 缺失或重复'); return values.sort(); })(),
  };
}

export interface InheritanceDistributionPlan {
  deceasedAssets: PlayerAssets;
  beneficiaryAssets: PlayerAssets;
  deceasedLedgerEntry: EconomyLedgerEntry;
  beneficiaryLedgerEntry: EconomyLedgerEntry;
}

export function planInheritanceDistribution(input: {
  estate: InheritanceEstateState;
  deceasedAssets: PlayerAssets;
  beneficiaryAssets: PlayerAssets;
  deceasedCharacterId: string;
  beneficiaryCharacterId: string;
  nowHours: number;
}): InheritanceDistributionPlan {
  const { estate } = input;
  if (estate.status !== 'pending') throw new Error('该遗产已完成分配或不处于待处理状态');
  if (!estate.beneficiaryCharacterId || estate.beneficiaryCharacterId !== input.beneficiaryCharacterId) throw new Error('继承人不匹配或尚未指定继承人');
  if (estate.ownerCharacterId !== input.deceasedCharacterId || input.deceasedCharacterId === input.beneficiaryCharacterId) throw new Error('遗产所有人或继承人身份不合法');
  if (!Number.isFinite(input.nowHours) || input.nowHours < estate.createdAtHours) throw new Error('遗产分配时间不能早于死亡时间');
  const deceasedCurrency = safeCurrency(input.deceasedAssets.currency);
  const beneficiaryCurrency = safeCurrency(input.beneficiaryAssets.currency);
  if (deceasedCurrency !== estate.currencyAtDeath) throw new Error('死亡后遗产资金发生变化，已阻止不一致分配');
  const currentAssetIds = collectAssetIds(input.deceasedAssets);
  if (JSON.stringify(currentAssetIds) !== JSON.stringify([...estate.assetIds].sort())) throw new Error('死亡后遗产资产清单发生变化，已阻止不一致分配');

  const nextBeneficiary = { ...input.beneficiaryAssets } as PlayerAssets;
  const nextDeceased = { ...input.deceasedAssets } as PlayerAssets;
  for (const key of ASSET_ARRAY_KEYS) {
    const inherited = ((input.deceasedAssets as any)[key] || []) as any[];
    const existing = ((input.beneficiaryAssets as any)[key] || []) as any[];
    const existingIds = new Set(existing.map(row => row.id));
    if (inherited.some(row => existingIds.has(row.id))) throw new Error(`继承资产 ${key} 与继承人现有资产 ID 冲突`);
    (nextBeneficiary as any)[key] = [...existing, ...inherited];
    (nextDeceased as any)[key] = [];
  }
  const total = beneficiaryCurrency + deceasedCurrency;
  if (!Number.isFinite(total) || total > Number.MAX_SAFE_INTEGER) throw new Error('继承后资金超出安全数值范围');
  nextBeneficiary.currency = total;
  nextDeceased.currency = 0;
  const baseId = `${estate.eventId}:distribution`;
  const beneficiaryEntry: EconomyLedgerEntry = {
    id: `${baseId}:credit`, kind: 'inheritance', occurredAtHours: input.nowHours,
    amount: deceasedCurrency, currencyBefore: beneficiaryCurrency, currencyAfter: total,
    description: `继承 ${estate.ownerCharacterId} 的遗产`, referenceId: estate.eventId,
    counterpartyCharacterId: estate.ownerCharacterId,
  };
  const deceasedEntry: EconomyLedgerEntry = {
    id: `${baseId}:debit`, kind: 'inheritance', occurredAtHours: input.nowHours,
    amount: -deceasedCurrency, currencyBefore: deceasedCurrency, currencyAfter: 0,
    description: `遗产已分配给 ${input.beneficiaryCharacterId}`, referenceId: estate.eventId,
    counterpartyCharacterId: input.beneficiaryCharacterId,
  };
  return { deceasedAssets: nextDeceased, beneficiaryAssets: nextBeneficiary,
    deceasedLedgerEntry: deceasedEntry, beneficiaryLedgerEntry: beneficiaryEntry };
}
