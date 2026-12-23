import { allWorldFactions, mapWorldFactions } from './worldTerritory';
import type { Country } from '../types';
import { appendEconomyLedger } from './economy';
import type { EconomyLedgerEntry } from './v214ModelExtensions';
import './v214ModelExtensions';

export interface FactionPayrollDebitResult {
  countries: Country[];
  paid: boolean;
}

/**
 * Deterministically debit exactly one employer faction wallet for an accrued salary.
 * This is a pure data transformation: callers retain responsibility for transaction,
 * Store writes, employee credit, salary cursor advancement, and world-version handling.
 *
 * Compatibility note: a zero amount succeeds before faction lookup, matching the
 * pre-extraction actionHandler behavior. A missing faction fails closed; duplicate IDs
 * throw; malformed wallet balances are treated as zero; duplicate settlement ledger identities fail closed before any second debit.
 */
export function chargeFactionPayroll(
  countries: Country[],
  factionId: string,
  amount: number,
  employeeCharacterId: string,
  professionId: string,
  occurredAtHours: number,
): FactionPayrollDebitResult {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('工资支付金额无效');
  if (amount === 0) return { countries, paid: true };

  const matches = allWorldFactions(countries).filter(faction => faction.id === factionId);
  if (matches.length !== 1) {
    if (matches.length > 1) throw new Error(`雇主势力 ID ${factionId} 不唯一，已拒绝工资结算`);
    return { countries, paid: false };
  }

  let paid = false;
  const nextCountries = mapWorldFactions(countries, faction => {
    if (faction.id !== factionId) return faction;
    const ledgerId = `payroll:${employeeCharacterId}:${professionId}:${occurredAtHours}:employer`;
    if ((faction.assets?.ledger || []).some(entry => entry.id === ledgerId)) throw new Error(`工资结算账本已存在：${ledgerId}，拒绝重复扣款`);
    const balance = Number.isSafeInteger(faction.assets?.currency) ? faction.assets!.currency! : 0;
    if (balance < amount) return faction;
    const after = balance - amount;
    const entry: EconomyLedgerEntry = { id: ledgerId, kind: 'salary', occurredAtHours, amount: -amount,
      currencyBefore: balance, currencyAfter: after, description: `向角色 ${employeeCharacterId} 支付职业工资`,
      referenceId: `${professionId}:${occurredAtHours}`, counterpartyCharacterId: employeeCharacterId, counterpartyFactionId: factionId };
    paid = true;
    return { ...faction, assets: appendEconomyLedger({ ...(faction.assets || {}), currency: after }, [entry]) };
  });

  return { countries: nextCountries, paid };
}


export interface FactionPayrollReadbackExpectation {
  factionId: string;
  ledgerId: string;
}

/** Verify the committed employer-side debit independently from the employee wallet. */
export function assertFactionPayrollReadback(
  actualCountries: Country[],
  expectedCountries: Country[],
  expectations: readonly FactionPayrollReadbackExpectation[],
): void {
  for (const expectation of expectations) {
    const actualMatches = allWorldFactions(actualCountries).filter(faction => faction.id === expectation.factionId);
    const expectedMatches = allWorldFactions(expectedCountries).filter(faction => faction.id === expectation.factionId);
    if (actualMatches.length !== 1 || expectedMatches.length !== 1) {
      throw new Error(`工资雇主账本回读失败：雇主势力 ${expectation.factionId} 不存在或不唯一`);
    }
    const actual = actualMatches[0].assets;
    const expected = expectedMatches[0].assets;
    if (!actual || !expected || actual.currency !== expected.currency) {
      throw new Error(`工资雇主账本回读失败：雇主势力 ${expectation.factionId} 余额不一致`);
    }
    const actualRows = (actual.ledger || []).filter(entry => entry.id === expectation.ledgerId);
    const expectedRows = (expected.ledger || []).filter(entry => entry.id === expectation.ledgerId);
    if (actualRows.length !== 1 || expectedRows.length !== 1) {
      throw new Error(`工资雇主账本回读失败：记录 ${expectation.ledgerId} 不存在或不唯一`);
    }
    const actualRow = actualRows[0];
    const expectedRow = expectedRows[0];
    const fields: (keyof EconomyLedgerEntry)[] = [
      'id', 'kind', 'occurredAtHours', 'amount', 'currencyBefore', 'currencyAfter',
      'description', 'referenceId', 'counterpartyCharacterId', 'counterpartyFactionId',
    ];
    if (fields.some(field => actualRow[field] !== expectedRow[field])
      || actualRow.kind !== 'salary' || actualRow.amount >= 0
      || actualRow.counterpartyFactionId !== expectation.factionId) {
      throw new Error(`工资雇主账本回读失败：记录 ${expectation.ledgerId} 内容不一致`);
    }
  }
}
