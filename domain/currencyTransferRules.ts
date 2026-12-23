import type { EconomyLedgerEntry } from './v214ModelExtensions';

export const CURRENCY_TRANSFER_DEFAULTS_V1 = Object.freeze({
  schemaVersion: 1 as const,
  ruleId: 'currency-transfer-v1' as const,
  minimumAmount: 1,
  maximumAmount: Number.MAX_SAFE_INTEGER,
  descriptionMaxLength: 160,
});

export interface CurrencyTransferPlanInput {
  transactionId: string;
  payerCharacterId: string;
  payeeCharacterId: string;
  amount: number;
  payerBalance: number;
  payeeBalance: number;
  occurredAtHours: number;
  description: string;
}

export interface CurrencyTransferPlan {
  ruleId: typeof CURRENCY_TRANSFER_DEFAULTS_V1.ruleId;
  transactionId: string;
  payerCharacterId: string;
  payeeCharacterId: string;
  amount: number;
  payerBalanceBefore: number;
  payerBalanceAfter: number;
  payeeBalanceBefore: number;
  payeeBalanceAfter: number;
  payerLedgerEntry: EconomyLedgerEntry;
  payeeLedgerEntry: EconomyLedgerEntry;
}

function assertId(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || !value.trim() || value.length > 160) throw new Error(`${label}无效`);
}
function assertBalance(value: unknown, label: string): asserts value is number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) throw new Error(`${label}必须是非负安全整数`);
}

/** Pure two-wallet conservation plan. It neither mutates Stores nor authorizes a payer. */
export function planCharacterCurrencyTransfer(input: CurrencyTransferPlanInput): CurrencyTransferPlan {
  assertId(input.transactionId, '资金交易 ID');
  assertId(input.payerCharacterId, '付款角色身份');
  assertId(input.payeeCharacterId, '收款角色身份');
  if (input.payerCharacterId === input.payeeCharacterId) throw new Error('不能向自身转账');
  if (!Number.isSafeInteger(input.amount) || input.amount < CURRENCY_TRANSFER_DEFAULTS_V1.minimumAmount
    || input.amount > CURRENCY_TRANSFER_DEFAULTS_V1.maximumAmount) throw new Error('转账金额必须为正安全整数');
  assertBalance(input.payerBalance, '付款方余额');
  assertBalance(input.payeeBalance, '收款方余额');
  if (input.payerBalance < input.amount) throw new Error('付款方可用资金不足');
  const payeeAfter = input.payeeBalance + input.amount;
  if (!Number.isSafeInteger(payeeAfter)) throw new Error('收款方余额超出安全整数范围');
  if (!Number.isFinite(input.occurredAtHours) || input.occurredAtHours < 0) throw new Error('资金交易世界时间无效');
  if (typeof input.description !== 'string' || !input.description.trim()
    || input.description.trim().length > CURRENCY_TRANSFER_DEFAULTS_V1.descriptionMaxLength) throw new Error('转账说明无效');

  const payerAfter = input.payerBalance - input.amount;
  const referenceId = `currency-transfer:${input.transactionId}`;
  const shared = { kind: 'transfer' as const, occurredAtHours: input.occurredAtHours, referenceId };
  const payerLedgerEntry: EconomyLedgerEntry = {
    id: `${referenceId}:payer`, ...shared, amount: -input.amount,
    currencyBefore: input.payerBalance, currencyAfter: payerAfter,
    description: `转出：${input.description.trim()}`, counterpartyCharacterId: input.payeeCharacterId,
  };
  const payeeLedgerEntry: EconomyLedgerEntry = {
    id: `${referenceId}:payee`, ...shared, amount: input.amount,
    currencyBefore: input.payeeBalance, currencyAfter: payeeAfter,
    description: `转入：${input.description.trim()}`, counterpartyCharacterId: input.payerCharacterId,
  };
  return {
    ruleId: CURRENCY_TRANSFER_DEFAULTS_V1.ruleId,
    transactionId: input.transactionId,
    payerCharacterId: input.payerCharacterId,
    payeeCharacterId: input.payeeCharacterId,
    amount: input.amount,
    payerBalanceBefore: input.payerBalance,
    payerBalanceAfter: payerAfter,
    payeeBalanceBefore: input.payeeBalance,
    payeeBalanceAfter: payeeAfter,
    payerLedgerEntry,
    payeeLedgerEntry,
  };
}
