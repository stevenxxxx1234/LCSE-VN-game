import type { Item } from '../types';

/** V20.68 combat disposition defaults. Deterministic, bounded and versioned. */
export const COMBAT_DISPOSITION_DEFAULTS_V1 = Object.freeze({
  schemaVersion: 1,
  ruleId: 'combat-disposition-v1',
  ransom: {
    minimumWillingnessPercent: 5,
    maximumWillingnessPercent: 55,
    affinitySlopePercentPerPoint: 0.25,
    minimumAffinity: -100,
    maximumAffinity: 100,
  },
  rescue: {
    minimumAffinity: 65,
    minimumRescueScore: 65,
  },
  custody: {
    defaultLocationKind: 'captor-residence' as const,
    protagonistLocationId: 'protagonist-home',
    futureFacilityRequired: true,
  },
});

export interface RansomPayerCapacity {
  payerId: string;
  availableCurrency: number;
  captiveToPayerAffinity: number;
}
export interface RansomContribution {
  payerId: string;
  willingnessPercent: number;
  maximumContribution: number;
}

function finiteInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${label}必须是非负安全整数`);
  return value;
}

export function getRansomWillingnessPercent(affinity: number): number {
  if (!Number.isFinite(affinity)) throw new Error('赎金关系证据无效');
  const bounded = Math.max(-100, Math.min(100, affinity));
  const p = COMBAT_DISPOSITION_DEFAULTS_V1.ransom;
  return Math.max(p.minimumWillingnessPercent,
    Math.min(p.maximumWillingnessPercent, p.minimumWillingnessPercent + (bounded + 100) * p.affinitySlopePercentPerPoint));
}

export function planRansomContributions(payers: readonly RansomPayerCapacity[]): RansomContribution[] {
  const ids = new Set<string>();
  return payers.map(payer => {
    if (!payer.payerId || ids.has(payer.payerId)) throw new Error('赎金付款人身份缺失或重复');
    ids.add(payer.payerId);
    const available = finiteInteger(payer.availableCurrency, '付款人可用现金');
    const willingnessPercent = getRansomWillingnessPercent(payer.captiveToPayerAffinity);
    return { payerId: payer.payerId, willingnessPercent,
      maximumContribution: Math.floor(available * willingnessPercent / 100) };
  });
}

/** Stable proportional allocation; never exceeds any payer's relationship-based cap. */
export function allocateRansomPayment(contributions: readonly RansomContribution[], requestedAmount: number): Array<{ payerId: string; amount: number }> {
  const amount = finiteInteger(requestedAmount, '赎金金额');
  const caps = contributions.map(row => ({ ...row, maximumContribution: finiteInteger(row.maximumContribution, '付款人赎金上限') }))
    .sort((a, b) => a.payerId.localeCompare(b.payerId));
  if (new Set(caps.map(row => row.payerId)).size !== caps.length) throw new Error('赎金付款人重复');
  const totalCapacity = caps.reduce((sum, row) => sum + row.maximumContribution, 0);
  if (!Number.isSafeInteger(totalCapacity) || amount > totalCapacity) throw new Error('赎金超过付款人关系意愿与可用现金的合计上限');
  if (amount === 0) return caps.map(row => ({ payerId: row.payerId, amount: 0 }));
  const result = caps.map(row => ({ payerId: row.payerId,
    amount: totalCapacity ? Math.floor(amount * row.maximumContribution / totalCapacity) : 0 }));
  let remaining = amount - result.reduce((sum, row) => sum + row.amount, 0);
  for (let i = 0; remaining > 0 && i < caps.length; i = (i + 1) % caps.length) {
    if (result[i].amount < caps[i].maximumContribution) { result[i].amount += 1; remaining -= 1; }
  }
  return result;
}

export function shouldAttemptRescue(affinity: number, rescueScore = affinity): boolean {
  if (!Number.isFinite(affinity) || !Number.isFinite(rescueScore)) return false;
  return affinity >= COMBAT_DISPOSITION_DEFAULTS_V1.rescue.minimumAffinity
    && rescueScore >= COMBAT_DISPOSITION_DEFAULTS_V1.rescue.minimumRescueScore;
}


export interface CombatLootContainerPlan {
  nextPlayerInventory: Item[];
  nextCharacterInventories: Record<string, Item[]>;
  victimEquipment: Record<string, Item | null>;
  lootItems: Item[];
  itemIds: string[];
}

/** Pure, identity-preserving transfer of the victim's actual bag and equipped instances. */
export function planCombatLootContainerTransfer(input: {
  playerInventory: readonly Item[];
  characterInventories: Readonly<Record<string, readonly Item[]>>;
  victimCharacterId: string;
  killerCharacterId: string;
  protagonistId: string | null;
  victimEquipment: Readonly<Record<string, Item | null | undefined>>;
}): CombatLootContainerPlan {
  if (!input.victimCharacterId || !input.killerCharacterId || input.victimCharacterId === input.killerCharacterId) throw new Error('战利品转移双方身份无效');
  const victimIsPlayer = input.victimCharacterId === input.protagonistId;
  const killerIsPlayer = input.killerCharacterId === input.protagonistId;
  const nextPlayerInventory = [...input.playerInventory];
  const nextCharacterInventories = Object.fromEntries(Object.entries(input.characterInventories).map(([id, items]) => [id, [...items]]));
  const victimBag = victimIsPlayer ? [...input.playerInventory] : [...(input.characterInventories[input.victimCharacterId] || [])];
  const equipped = Object.values(input.victimEquipment).filter((item): item is Item => !!item);
  const lootItems = [...victimBag, ...equipped];
  const itemIds = lootItems.map(item => item.id).sort();
  if (itemIds.some(id => typeof id !== 'string' || !id.trim()) || new Set(itemIds).size !== itemIds.length) throw new Error('死者随身物品存在缺失或重复实例');
  const killerBag = killerIsPlayer ? [...input.playerInventory] : [...(input.characterInventories[input.killerCharacterId] || [])];
  if (killerBag.some(item => itemIds.includes(item.id))) throw new Error('胜者容器已存在同 ID 物品，拒绝重复所有权');
  if (victimIsPlayer) nextPlayerInventory.splice(0, nextPlayerInventory.length);
  else if (killerIsPlayer) nextPlayerInventory.push(...lootItems);
  if (!victimIsPlayer) nextCharacterInventories[input.victimCharacterId] = [];
  if (!killerIsPlayer) nextCharacterInventories[input.killerCharacterId] = [...killerBag, ...lootItems];
  const victimEquipment = Object.fromEntries(Object.keys(input.victimEquipment).map(slot => [slot, null])) as Record<string, Item | null>;
  return { nextPlayerInventory, nextCharacterInventories, victimEquipment, lootItems, itemIds };
}
