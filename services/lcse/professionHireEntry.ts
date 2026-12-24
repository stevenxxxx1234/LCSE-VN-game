import type { Profession } from '../../types';
import { useCharacterStore } from '../../stores/useCharacterStore';
import { executeLcseOperation } from './kernel';
import { ensureProfessionHireAdapterRegistered, PROFESSION_HIRE_OPERATION } from '../../domain/lcse/professionHireAdapter';

export interface ProfessionHireEntryInput {
  contractId: string;
  characterId: string;
  factionId: string;
  skillId: string;
  positionName: string;
  description: string;
  annualSalary: number;
  tier: number;
  jobOpeningId: string;
  requiredSkillCategory: string;
  requiredSkillSubCategory: string;
  organizationPositionRoleKind?: import('../../domain/factionPositionRules').FactionPositionRoleKind;
  organizationPositionTier?: import('../../domain/factionPositionRules').FactionPositionTier;
  schedule?: unknown;
}

/**
 * Existing UI use-case entrypoint. The UI contract and returned Profession shape
 * remain unchanged; all writes still delegate to hireCharacterToFaction through
 * the generic LCSE kernel and its domain adapter.
 */
export async function hireCharacterViaLcse(input: ProfessionHireEntryInput): Promise<Profession> {
  ensureProfessionHireAdapterRegistered();
  const protagonist = useCharacterStore.getState().getProtagonist();
  if (!protagonist?.characterId || input.characterId !== protagonist.characterId) {
    throw new Error('只能由当前玩家主角申请自己的岗位。');
  }
  const principalId = protagonist.characterId;
  const result = await executeLcseOperation({
    operationType: PROFESSION_HIRE_OPERATION,
    idempotencyKey: `lcse.profession.hire:${input.contractId}`,
    principalId,
    activePrincipalId: principalId,
    principalKind: 'PLAYER',
    actorId: protagonist.characterId,
    input: { ...input },
  });
  if (result.run.phase !== 'VERIFIED_COMMITTED') {
    const message = result.run.failureMessage || result.run.failureCode || result.run.phase;
    if (result.run.phase === 'OUTCOME_UNKNOWN' || result.run.phase === 'COMPENSATION_REQUIRED') {
      throw new Error(`雇佣操作结果尚未完成权威核验，系统已冻结自动重试；请先执行恢复核对。${message}`);
    }
    throw new Error(`雇佣未完成：${message}`);
  }
  const matches = useCharacterStore.getState().getAllCharacters()
    .filter(row => row.characterId === input.characterId)
    .flatMap(row => row.professions.filter(contract => contract.id === input.contractId && contract.contractStatus === 'active'));
  if (matches.length !== 1) throw new Error('雇佣事务已提交，但主角 Profession 独立回读无法唯一确认；请先执行恢复核对。');
  return matches[0];
}
