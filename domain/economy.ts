import type { PlayerAssets } from '../types';
import type { EconomyLedgerEntry } from './v214ModelExtensions';

export interface PassiveIncomeSettlement {
  credited: number;
  remainder: number;
  annualIncome: number;
}

export interface ItemSaleSettlement {
  saleValue: number;
  currencyBefore: number;
  currencyAfter: number;
}

const HOURS_PER_YEAR = 365 * 24;
const FRACTION_EPSILON = 1e-9;
const MAX_SAFE_FRACTION_TOLERANCE = 0.25;

function requireFiniteNonNegative(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${label} 必须是有限的非负数`);
  }
  return value;
}

function sumAnnualIncome(rows: readonly { annualIncome?: number }[] | undefined, label: string): number {
  if (rows === undefined) return 0;
  if (!Array.isArray(rows)) throw new Error(`${label} 资产清单格式无效`);
  return rows.reduce((sum, asset, index) => {
    if (!asset || typeof asset !== 'object') throw new Error(`${label}[${index}] 资产数据无效`);
    const annualIncome = asset.annualIncome === undefined ? 0 : requireFiniteNonNegative(asset.annualIncome, `${label}[${index}].annualIncome`);
    const next = sum + annualIncome;
    if (!Number.isSafeInteger(Math.floor(next)) || !Number.isFinite(next)) throw new Error('年度总收益超出安全数值范围');
    return next;
  }, 0);
}

/**
 * Accrues passive income continuously and credits only whole currency units.
 * The fractional remainder must be stored with the character's assets so that
 * splitting the same elapsed time into smaller advances cannot change income.
 */
export function settlePassiveIncome(assets: PlayerAssets, hours: number): PassiveIncomeSettlement {
  if (!assets || typeof assets !== 'object') throw new Error('角色资产数据缺失');
  requireFiniteNonNegative(hours, '时间推进小时数');
  const currency = assets.currency === undefined || assets.currency === null
    ? 0
    : requireFiniteNonNegative(assets.currency, '当前货币');
  const remainder = assets.incomeAccrualRemainder === undefined
    ? 0
    : assets.incomeAccrualRemainder;
  if (!Number.isFinite(remainder) || remainder < 0 || remainder >= 1) {
    throw new Error('被动收益小数结余必须处于 [0, 1)');
  }

  const annualIncome =
    sumAnnualIncome(assets.realEstate, '房产') +
    sumAnnualIncome(assets.businesses, '企业') +
    sumAnnualIncome(assets.knowledgeReserve, '知识储备') +
    sumAnnualIncome(assets.vehicles, '车辆') +
    sumAnnualIncome(assets.specialVehicles, '特殊车辆');
  if (!Number.isFinite(annualIncome) || annualIncome > Number.MAX_SAFE_INTEGER) {
    throw new Error('年度总收益超出安全数值范围');
  }

  const accrued = remainder + (annualIncome * hours) / HOURS_PER_YEAR;
  if (!Number.isFinite(accrued) || accrued > Number.MAX_SAFE_INTEGER) {
    throw new Error('本次被动收益超出安全数值范围');
  }
  // Floating-point error grows with the magnitude of accrued income. A fixed
  // 1e-9 tolerance can lose a whole currency unit after many split advances
  // (for example, seven slices across ten years at 1,000,000 annual income).
  // Scale only the near-integer correction to the representable precision; if
  // uncertainty approaches a quarter currency unit, fail closed instead of
  // silently inventing or dropping money.
  const roundingTolerance = Math.max(
    FRACTION_EPSILON,
    Number.EPSILON * Math.max(1, Math.abs(accrued)) * 8,
  );
  if (roundingTolerance >= MAX_SAFE_FRACTION_TOLERANCE) {
    throw new Error('被动收益数值精度不足以可靠结算整单位货币');
  }
  const credited = Math.floor(accrued + roundingTolerance);
  let nextRemainder = accrued - credited;
  if (Math.abs(nextRemainder) < roundingTolerance) nextRemainder = 0;
  if (Math.abs(1 - nextRemainder) < roundingTolerance) nextRemainder = 0;
  if (!Number.isSafeInteger(credited) || nextRemainder < -roundingTolerance || nextRemainder >= 1 + roundingTolerance) {
    throw new Error('被动收益结算结果无效');
  }

  return {
    credited,
    remainder: Math.max(0, Math.min(0.999999999999, nextRemainder)),
    annualIncome,
  };
}

/** Reject missing, duplicated, or simultaneously equipped item ownership before a sale. */
export function assertItemAvailableForSale(
  itemId: string,
  inventoryItemIds: readonly string[],
  equippedItemIds: readonly string[],
): void {
  if (typeof itemId !== 'string' || !itemId.trim()) throw new Error('出售物品 ID 无效');
  const inventoryCount = inventoryItemIds.filter(id => id === itemId).length;
  if (inventoryCount === 0) throw new Error('物品已不在背包中，不能出售');
  if (inventoryCount > 1) throw new Error('背包中存在重复物品实例，已阻止出售');
  if (equippedItemIds.includes(itemId)) throw new Error('该物品同时出现在装备栏，已阻止出售');
}

/** Existing sale policy retained: a bag item sells for 75% of displayed value. */
export function calculateItemSaleSettlement(itemValue: number, currencyBefore: number): ItemSaleSettlement {
  requireFiniteNonNegative(itemValue, '物品估值');
  requireFiniteNonNegative(currencyBefore, '当前货币');
  const saleValue = Math.round(itemValue * 0.75);
  if (!Number.isSafeInteger(saleValue)) throw new Error('物品出售价格超出安全数值范围');
  const currencyAfter = currencyBefore + saleValue;
  if (!Number.isFinite(currencyAfter) || currencyAfter > Number.MAX_SAFE_INTEGER) throw new Error('出售后货币超出安全数值范围');
  return { saleValue, currencyBefore, currencyAfter };
}

export interface SalarySettlement {
  paid: number;
  periodsPaid: number;
  nextSettledAtHours: number;
  fractionalRemainder: number;
}

export const SALARY_PERIOD_HOURS = 30 * 24;
const SALARY_EPSILON = 1e-9;

/** Pays annualSalary/12 after each complete 30-day period from the hire cursor. */
export function settleMonthlySalary(input: {
  annualSalary: number;
  lastSettledAtHours: number;
  nowHours: number;
  fractionalRemainder?: number;
}): SalarySettlement {
  const salary = requireFiniteNonNegative(input.annualSalary, '年薪');
  const last = requireFiniteNonNegative(input.lastSettledAtHours, '工资结算游标');
  const now = requireFiniteNonNegative(input.nowHours, '当前世界时间');
  const remainder = input.fractionalRemainder ?? 0;
  if (!Number.isFinite(remainder) || remainder < 0 || remainder >= 1) throw new Error('工资小数结余必须处于 [0, 1)');
  if (now < last) throw new Error('世界时间早于工资结算游标，拒绝重复或倒序发薪');
  const periodsPaid = Math.floor((now - last) / SALARY_PERIOD_HOURS);
  const accrued = remainder + periodsPaid * salary / 12;
  if (!Number.isFinite(accrued) || accrued > Number.MAX_SAFE_INTEGER) throw new Error('工资结算金额超出安全数值范围');
  const paid = Math.floor(accrued + SALARY_EPSILON);
  let fractionalRemainder = accrued - paid;
  if (Math.abs(fractionalRemainder) < SALARY_EPSILON) fractionalRemainder = 0;
  if (Math.abs(1 - fractionalRemainder) < SALARY_EPSILON) fractionalRemainder = 0;
  fractionalRemainder = Math.max(0, Math.min(0.999999999999, fractionalRemainder));
  return {
    paid,
    periodsPaid,
    nextSettledAtHours: last + periodsPaid * SALARY_PERIOD_HOURS,
    fractionalRemainder,
  };
}


const ECONOMY_LEDGER_KINDS = new Set([
  'salary', 'passive_income', 'crafting', 'service', 'asset_purchase', 'asset_sale',
  'stock_purchase', 'stock_sale', 'inheritance', 'combat_loot', 'ransom', 'transfer', 'application_fee', 'tuition', 'book_purchase', 'capital_seed',
]);

/** Shared fail-closed ledger sanitizer used for both character and faction wallets. */
export function sanitizeEconomyLedger(value: unknown): import('./v214ModelExtensions').EconomyLedgerEntry[] {
  if (!Array.isArray(value)) return [];
  const rows = value.slice(-10_000).filter((entry: any) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)
      || typeof entry.id !== 'string' || !entry.id.trim()
      || !ECONOMY_LEDGER_KINDS.has(entry.kind)
      || !Number.isFinite(entry.occurredAtHours) || entry.occurredAtHours < 0
      || !Number.isFinite(entry.amount) || Math.abs(entry.amount) > Number.MAX_SAFE_INTEGER
      || !Number.isFinite(entry.currencyBefore) || entry.currencyBefore < 0 || entry.currencyBefore > Number.MAX_SAFE_INTEGER
      || !Number.isFinite(entry.currencyAfter) || entry.currencyAfter < 0 || entry.currencyAfter > Number.MAX_SAFE_INTEGER
      || Math.abs((entry.currencyAfter - entry.currencyBefore) - entry.amount) > 1e-6
      || typeof entry.description !== 'string' || !entry.description.trim()) return false;
    if (entry.referenceId !== undefined && (typeof entry.referenceId !== 'string' || !entry.referenceId.trim())) return false;
    if (entry.counterpartyCharacterId !== undefined && (typeof entry.counterpartyCharacterId !== 'string' || !entry.counterpartyCharacterId.trim())) return false;
    if (entry.counterpartyFactionId !== undefined && (typeof entry.counterpartyFactionId !== 'string' || !entry.counterpartyFactionId.trim())) return false;
    if (entry.relatedOfferId !== undefined && (typeof entry.relatedOfferId !== 'string' || !entry.relatedOfferId.trim())) return false;
    if (entry.relatedItemId !== undefined && (typeof entry.relatedItemId !== 'string' || !entry.relatedItemId.trim())) return false;
    if (entry.relatedItemName !== undefined && (typeof entry.relatedItemName !== 'string' || !entry.relatedItemName.trim())) return false;
    return true;
  });
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.id, (counts.get(row.id) || 0) + 1);
  return rows.filter(row => counts.get(row.id) === 1).map(row => ({
    id: row.id, kind: row.kind, occurredAtHours: row.occurredAtHours, amount: row.amount,
    currencyBefore: row.currencyBefore, currencyAfter: row.currencyAfter, description: row.description,
    ...(row.referenceId !== undefined ? { referenceId: row.referenceId } : {}),
    ...(row.counterpartyCharacterId !== undefined ? { counterpartyCharacterId: row.counterpartyCharacterId } : {}),
    ...(row.counterpartyFactionId !== undefined ? { counterpartyFactionId: row.counterpartyFactionId } : {}),
  })).sort((a, b) => a.occurredAtHours - b.occurredAtHours || a.id.localeCompare(b.id)).slice(-5000);
}

/**
 * Settlement writes are not ordinary idempotent projections: an existing ledger
 * identity without a matching parent-command replay must never authorize another
 * wallet credit. Keep appendEconomyLedger's compatibility semantics unchanged and
 * apply this stricter guard only to authoritative salary/passive-income settlement.
 */
export function appendEconomySettlementLedger<T extends { ledger?: EconomyLedgerEntry[] }>(
  assets: T,
  entries: readonly EconomyLedgerEntry[],
): T {
  const existingIds = new Set((Array.isArray(assets.ledger) ? assets.ledger : []).map(entry => entry.id));
  const submittedIds = new Set<string>();
  for (const entry of entries) {
    if (!entry || typeof entry.id !== 'string' || !entry.id.trim()) throw new Error('经济结算账本记录缺少稳定 ID');
    if (existingIds.has(entry.id)) throw new Error(`经济结算账本 ID 已存在，拒绝重复结算：${entry.id}`);
    if (submittedIds.has(entry.id)) throw new Error(`本次经济结算包含重复账本 ID：${entry.id}`);
    submittedIds.add(entry.id);
  }
  return appendEconomyLedger(assets, entries);
}

/** Verify authoritative wallet readback after a world-advance character mutation. */
export function assertEconomySettlementReadback(
  actualAssets: PlayerAssets | undefined,
  expectedAssets: PlayerAssets,
  expectedEntries: readonly EconomyLedgerEntry[],
): void {
  if (!actualAssets || actualAssets.currency !== expectedAssets.currency) {
    throw new Error('经济结算回读失败：角色钱包余额与预期不一致');
  }
  if (Object.prototype.hasOwnProperty.call(expectedAssets, 'incomeAccrualRemainder')) {
    const actualRemainder = actualAssets.incomeAccrualRemainder ?? 0;
    const expectedRemainder = expectedAssets.incomeAccrualRemainder ?? 0;
    if (!Number.isFinite(actualRemainder) || Math.abs(actualRemainder - expectedRemainder) > 1e-12) {
      throw new Error('经济结算回读失败：被动收益小数结余不一致');
    }
  }
  const actualLedger = Array.isArray(actualAssets.ledger) ? actualAssets.ledger : [];
  for (const expected of expectedEntries) {
    const matches = actualLedger.filter(entry => entry.id === expected.id);
    if (matches.length !== 1) throw new Error(`经济结算回读失败：账本 ${expected.id} 不存在或不唯一`);
    const actual = matches[0];
    const fields: (keyof EconomyLedgerEntry)[] = [
      'id', 'kind', 'occurredAtHours', 'amount', 'currencyBefore', 'currencyAfter',
      'description', 'referenceId', 'counterpartyCharacterId', 'counterpartyFactionId',
      'relatedOfferId', 'relatedItemId', 'relatedItemName',
    ];
    if (fields.some(field => actual[field] !== expected[field])) {
      throw new Error(`经济结算回读失败：账本 ${expected.id} 内容与预期不一致`);
    }
  }
}

export function appendEconomyLedger<T extends { ledger?: import('./v214ModelExtensions').EconomyLedgerEntry[] }>(
  assets: T,
  entries: readonly import('./v214ModelExtensions').EconomyLedgerEntry[],
): T {
  if (!entries.length) return assets;
  const previous = Array.isArray(assets.ledger) ? assets.ledger : [];
  const known = new Map(previous.map(entry => [entry.id, entry]));
  for (const entry of entries) {
    if (!entry || typeof entry.id !== 'string' || !entry.id.trim()) throw new Error('账本记录缺少稳定 ID');
    if (!Number.isFinite(entry.amount) || !Number.isFinite(entry.currencyBefore) || !Number.isFinite(entry.currencyAfter)
      || !Number.isFinite(entry.occurredAtHours) || entry.occurredAtHours < 0) throw new Error('账本记录包含无效金额或时间');
    const existing = known.get(entry.id);
    if (existing && JSON.stringify(existing) !== JSON.stringify(entry)) throw new Error(`账本幂等 ID 冲突：${entry.id}`);
    known.set(entry.id, entry);
  }
  return { ...assets, ledger: [...known.values()].sort((a, b) => a.occurredAtHours - b.occurredAtHours || a.id.localeCompare(b.id)).slice(-5000) };
}
