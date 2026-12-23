import type { Character } from '../types';
import { appendEconomyLedger } from '../domain/economy';
import { planCharacterCurrencyTransfer } from '../domain/currencyTransferRules';
import { assertWorldTextAllowed } from '../domain/worldContentPolicy';
import '../domain/v214ModelExtensions';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { createGameCommand, gameCommandExecutor } from '../domain/gameCommand';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';

export interface CharacterCurrencyTransferInput {
  transactionId: string;
  payerCharacterId: string;
  payeeCharacterId: string;
  amount: number;
  description: string;
}

export interface CharacterCurrencyTransferReceipt {
  transactionId: string;
  ruleId: 'currency-transfer-v1';
  payerCharacterId: string;
  payeeCharacterId: string;
  amount: number;
  occurredAtHours: number;
  payerBalanceAfter: number;
  payeeBalanceAfter: number;
}

function findCharacter(characterId: string): Character {
  const matches = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === characterId);
  if (matches.length !== 1) throw new Error(matches.length > 1 ? `角色身份 ${characterId} 不唯一` : `找不到角色 ${characterId}`);
  return matches[0];
}

/**
 * General character-wallet transfer. It is actor-neutral: protagonist/NPC and
 * NPC/NPC pairs use the same command and wallet rules. NPC intent alone never
 * authorizes this operation; a caller must submit a typed, explicit transfer.
 */
export async function transferCharacterCurrency(input: CharacterCurrencyTransferInput): Promise<CharacterCurrencyTransferReceipt> {
  if (typeof input.transactionId !== 'string' || !input.transactionId.trim() || input.transactionId.length > 160) {
    throw new Error('资金交易 ID 无效');
  }
  if (typeof input.payerCharacterId !== 'string' || !input.payerCharacterId.trim()
    || typeof input.payeeCharacterId !== 'string' || !input.payeeCharacterId.trim()) throw new Error('付款方和收款方必须使用稳定角色 ID');
  if (input.payerCharacterId === input.payeeCharacterId) throw new Error('不能向自身转账');
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new Error('转账金额必须为正安全整数');
  if (typeof input.description !== 'string') throw new Error('资金转账说明必须为文本');
  const description = assertWorldTextAllowed(input.description.trim(), '资金转账说明');
  if (!description || description.length > 160) throw new Error('资金转账说明不能为空且不得超过 160 字');

  const parameters = { transactionId: input.transactionId, payerCharacterId: input.payerCharacterId,
    payeeCharacterId: input.payeeCharacterId, amount: input.amount, description, ruleId: 'currency-transfer-v1' };
  const commandId = `currency-transfer:${input.transactionId}`;
  const replayCommand = createGameCommand({ commandType: 'economy.currency.transfer', actorId: input.payerCharacterId,
    targetId: input.payeeCharacterId, commandId, expectedWorldVersion: useGameStore.getState().worldVersion || 0,
    origin: 'economy:character-currency-transfer', parameters });
  const replay = gameCommandExecutor.getCompletedResult<CharacterCurrencyTransferReceipt>(replayCommand);
  if (replay.found) return replay.result;

  // Stable identity lookup occurs after idempotent replay resolution; wallet
  // sufficiency is deliberately checked only inside the authoritative callback.
  const payer = findCharacter(input.payerCharacterId);
  const payee = findCharacter(input.payeeCharacterId);
  const now = useGameStore.getState().gameTimeInHours;
  const receipt: CharacterCurrencyTransferReceipt = {
    transactionId: input.transactionId,
    ruleId: 'currency-transfer-v1',
    payerCharacterId: input.payerCharacterId,
    payeeCharacterId: input.payeeCharacterId,
    amount: input.amount,
    occurredAtHours: now,
    payerBalanceAfter: 0,
    payeeBalanceAfter: 0,
  };

  return executeAuthoritativeMutation({
    mode: 'story', commandType: 'economy.currency.transfer',
    actorId: payer.characterId!, targetId: payee.characterId!,
    commandId,
    origin: 'economy:character-currency-transfer',
    parameters,
    mutate: () => {
      const currentPayer = findCharacter(input.payerCharacterId);
      const currentPayee = findCharacter(input.payeeCharacterId);
      if (currentPayer.lifeStatus === 'deceased' || currentPayee.lifeStatus === 'deceased') throw new Error('已故角色不能参与资金转账');
      const payerBalance = currentPayer.assets?.currency;
      const payeeBalance = currentPayee.assets?.currency;
      const plan = planCharacterCurrencyTransfer({
        transactionId: input.transactionId, payerCharacterId: input.payerCharacterId,
        payeeCharacterId: input.payeeCharacterId, amount: input.amount,
        payerBalance, payeeBalance, occurredAtHours: useGameStore.getState().gameTimeInHours, description,
      });
      const payerLedgerId = plan.payerLedgerEntry.id;
      const payeeLedgerId = plan.payeeLedgerEntry.id;
      if ((currentPayer.assets.ledger || []).some(row => row.id === payerLedgerId)
        || (currentPayee.assets.ledger || []).some(row => row.id === payeeLedgerId)) {
        throw new Error('资金交易 ID 已存在于钱包账本，但命令回放记录缺失；拒绝重复扣款');
      }
      const payerAssets = appendEconomyLedger({ ...currentPayer.assets, currency: plan.payerBalanceAfter }, [plan.payerLedgerEntry]);
      const payeeAssets = appendEconomyLedger({ ...currentPayee.assets, currency: plan.payeeBalanceAfter }, [plan.payeeLedgerEntry]);

      useCharacterStore.getState()._internal_updateCharacter(input.payerCharacterId, { assets: payerAssets }, {
        origin: 'economy:character-currency-transfer:payer',
        parameters: { transactionId: input.transactionId, amount: input.amount, counterpartyCharacterId: input.payeeCharacterId },
      });
      useCharacterStore.getState()._internal_updateCharacter(input.payeeCharacterId, { assets: payeeAssets }, {
        origin: 'economy:character-currency-transfer:payee',
        parameters: { transactionId: input.transactionId, amount: input.amount, counterpartyCharacterId: input.payerCharacterId },
      });

      // Independent post-write readback is part of the command, before the outer
      // TurnTransaction commit barrier. Any mismatch throws and restores both wallets.
      const readPayer = findCharacter(input.payerCharacterId);
      const readPayee = findCharacter(input.payeeCharacterId);
      const readPayerEntry = (readPayer.assets.ledger || []).find(row => row.id === payerLedgerId);
      const readPayeeEntry = (readPayee.assets.ledger || []).find(row => row.id === payeeLedgerId);
      if (readPayer.assets.currency !== plan.payerBalanceAfter || readPayee.assets.currency !== plan.payeeBalanceAfter
        || !readPayerEntry || readPayerEntry.amount !== -input.amount
        || readPayerEntry.currencyBefore !== plan.payerBalanceBefore || readPayerEntry.currencyAfter !== plan.payerBalanceAfter
        || !readPayeeEntry || readPayeeEntry.amount !== input.amount
        || readPayeeEntry.currencyBefore !== plan.payeeBalanceBefore || readPayeeEntry.currencyAfter !== plan.payeeBalanceAfter
        || readPayerEntry.counterpartyCharacterId !== input.payeeCharacterId
        || readPayeeEntry.counterpartyCharacterId !== input.payerCharacterId
        || readPayerEntry.kind !== 'transfer' || readPayeeEntry.kind !== 'transfer'
        || readPayerEntry.referenceId !== `currency-transfer:${input.transactionId}`
        || readPayeeEntry.referenceId !== `currency-transfer:${input.transactionId}`) {
        throw new Error('资金转账双边余额或账本读回不一致，事务已拒绝提交');
      }
      return { ...receipt, occurredAtHours: plan.payerLedgerEntry.occurredAtHours,
        payerBalanceAfter: plan.payerBalanceAfter, payeeBalanceAfter: plan.payeeBalanceAfter };
    },
  });
}
