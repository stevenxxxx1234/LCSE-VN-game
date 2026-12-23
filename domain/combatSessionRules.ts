/**
 * Authoritative lifecycle projection and paired-session invariants for one
 * deterministic two-character combat encounter. This module classifies facts
 * already resolved by the combat kernel; it never computes damage, chooses a
 * winner, or infers combat intent from relationship/narrative data.
 */
export type CombatSessionStatus = 'active' | 'won' | 'lost' | 'draw' | 'escaped';

export interface CombatRoundTerminalFacts {
  attackerCharacterId: string;
  defenderCharacterId: string;
  attackerDefeated: boolean;
  defenderDefeated: boolean;
  winnerCharacterId: string | null;
}

export interface CombatSessionOutcome {
  attackerStatus: CombatSessionStatus;
  defenderStatus: CombatSessionStatus;
  terminal: boolean;
  outcome: 'ongoing' | 'attacker_won' | 'defender_won' | 'mutual_defeat';
}

/** Maps the combat kernel's result to symmetric, terminal session states. */
export function resolveCombatSessionOutcome(facts: CombatRoundTerminalFacts): CombatSessionOutcome {
  const { attackerCharacterId, defenderCharacterId, attackerDefeated, defenderDefeated, winnerCharacterId } = facts;
  if (!attackerCharacterId?.trim() || !defenderCharacterId?.trim() || attackerCharacterId === defenderCharacterId) {
    throw new Error('战斗会话生命周期必须引用两个不同的稳定角色 ID。');
  }
  if (typeof attackerDefeated !== 'boolean' || typeof defenderDefeated !== 'boolean') {
    throw new Error('战斗终局事实缺失，不能推断会话状态。');
  }

  if (attackerDefeated && defenderDefeated) {
    if (winnerCharacterId !== null) throw new Error('双方同时失去战斗能力时不得指定单方胜者。');
    return { attackerStatus: 'draw', defenderStatus: 'draw', terminal: true, outcome: 'mutual_defeat' };
  }
  if (attackerDefeated) {
    if (winnerCharacterId !== defenderCharacterId) throw new Error('攻击方失去战斗能力时，胜者必须是防守方。');
    return { attackerStatus: 'lost', defenderStatus: 'won', terminal: true, outcome: 'defender_won' };
  }
  if (defenderDefeated) {
    if (winnerCharacterId !== attackerCharacterId) throw new Error('防守方失去战斗能力时，胜者必须是攻击方。');
    return { attackerStatus: 'won', defenderStatus: 'lost', terminal: true, outcome: 'attacker_won' };
  }
  if (winnerCharacterId !== null) throw new Error('双方均未失去战斗能力时不得提前指定胜者。');
  return { attackerStatus: 'active', defenderStatus: 'active', terminal: false, outcome: 'ongoing' };
}


/**
 * Selects the encounter identity for a new round. An active reciprocal pair
 * continues its existing encounter; a terminal/absent pair starts a distinct
 * encounter identity supplied by the command boundary. A half-active or
 * mismatched pair is corruption and must not be silently repaired.
 */
export function resolveCombatEncounterId(input: {
  attackerCharacterId: string;
  defenderCharacterId: string;
  attackerSession?: CombatSessionPairRecord | null;
  defenderSession?: CombatSessionPairRecord | null;
  newEncounterId: string;
}): string {
  const { attackerCharacterId, defenderCharacterId, attackerSession: a, defenderSession: d, newEncounterId } = input;
  if (!attackerCharacterId?.trim() || !defenderCharacterId?.trim() || attackerCharacterId === defenderCharacterId) {
    throw new Error('新战斗遭遇必须引用两个不同的稳定角色 ID。');
  }
  if (!newEncounterId?.trim()) throw new Error('新战斗遭遇缺少独立 encounterId。');
  const attackerActive = a?.status === 'active';
  const defenderActive = d?.status === 'active';
  if (attackerActive !== defenderActive) throw new Error('战斗双方会话仅一方处于 active，已拒绝继续遭遇。');
  if (attackerActive && defenderActive) {
    if (!a!.id?.trim() || a!.id !== d!.id || a!.opponentCharacterId !== defenderCharacterId || d!.opponentCharacterId !== attackerCharacterId) {
      throw new Error('活动战斗遭遇身份或对手引用不一致，已拒绝继续。');
    }
    return a!.id;
  }
  return newEncounterId;
}

export function isCombatSessionTerminal(status: CombatSessionStatus): boolean {
  return status !== 'active';
}

export interface CombatSessionPairRecord {
  id: string;
  opponentCharacterId: string;
  turn: number;
  status: CombatSessionStatus;
  /** Legacy sessions without intent are interpreted as standard combat. */
  intent?: 'standard' | 'sparring';
  lastCommandId?: string;
  lastRoundResult?: Record<string, unknown>;
}

/**
 * Verifies that both participants read back the same committed encounter fact.
 * The only asymmetric statuses permitted are winner/loser and escapee/winner.
 */
export function assertCombatSessionPairConsistency(input: {
  attackerCharacterId: string;
  defenderCharacterId: string;
  attackerSession: CombatSessionPairRecord;
  defenderSession: CombatSessionPairRecord;
}): void {
  const { attackerCharacterId, defenderCharacterId, attackerSession: a, defenderSession: d } = input;
  if (!attackerCharacterId?.trim() || !defenderCharacterId?.trim() || attackerCharacterId === defenderCharacterId) {
    throw new Error('战斗会话配对校验需要两个不同的稳定角色 ID。');
  }
  if (!a || !d || a.id !== d.id || !a.id?.trim()) throw new Error('战斗双方会话 ID 不一致。');
  if (a.opponentCharacterId !== defenderCharacterId || d.opponentCharacterId !== attackerCharacterId) {
    throw new Error('战斗双方会话的对手身份引用不一致。');
  }
  if ((a.intent || 'standard') !== (d.intent || 'standard')) throw new Error('战斗双方会话的遭遇意图不一致。');
  if (!Number.isSafeInteger(a.turn) || a.turn < 1 || a.turn !== d.turn) throw new Error('战斗双方会话回合号不一致。');
  if (!a.lastCommandId || a.lastCommandId !== d.lastCommandId) throw new Error('战斗双方会话命令 ID 不一致。');
  if (JSON.stringify(a.lastRoundResult) !== JSON.stringify(d.lastRoundResult)) throw new Error('战斗双方会话结果快照不一致。');

  const pair = `${a.status}:${d.status}`;
  const validPairs = new Set(['active:active', 'won:lost', 'lost:won', 'draw:draw', 'escaped:won', 'won:escaped']);
  if (!validPairs.has(pair)) throw new Error('战斗双方会话终态不构成有效的互补状态组合。');
}
