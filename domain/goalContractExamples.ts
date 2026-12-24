import { createGoalContractDraft, type GoalContract, type GoalTargetRef } from './goalContract';

export interface ProfessionHireGoalInput {
  goalId: string;
  contractId: string;
  characterId: string;
  factionId: string;
  jobOpeningId: string;
  skillId: string;
  positionName: string;
  description: string;
  annualSalary: number;
  positionTier: number;
  requiredSkillCategory: string;
  requiredSkillSubCategory: string;
  oneMonthPayrollCommitment: number;
}

/**
 * Read-only mapping of the existing profession.hire use case.
 * It creates a GoalContract fixture only; it does not call professionalService,
 * mint a GameCommand, read Stores, reserve a job opening, or alter world state.
 */
export function createProfessionHireGoalContract(input: ProfessionHireGoalInput): GoalContract {
  const character: GoalTargetRef = { kind: 'character', id: input.characterId };
  const faction: GoalTargetRef = { kind: 'faction', id: input.factionId };
  const opening: GoalTargetRef = { kind: 'job-opening', id: input.jobOpeningId };
  const skill: GoalTargetRef = { kind: 'ability', id: input.skillId };

  return createGoalContractDraft({
    goalId: input.goalId,
    goalVersion: 2,
    intent: {
      goalType: 'profession.hire',
      description: `为指定角色取得「${input.positionName.trim()}」岗位，并建立有效雇佣关系。`,
      motivation: '获得与角色技能、修为及组织条件相符的职业岗位和收入。',
      targetRefs: [character, faction, opening, skill],
      successCriteria: [
        '指定角色存在一份状态为 active 的雇佣合同，且雇主、岗位和绑定技能均与目标一致。',
        '雇佣操作不得自动改变该角色既有的组织成员身份、地域民众身份或学员 Enrollment；这些关系由各自独立流程管理。',
        '公开招聘岗位的剩余名额按本次入职准确扣减一次。',
        'profession.hire 命令及关联领域事件进入权威事务记录。',
      ],
    },
    conditions: {
      preconditions: [
        { id: 'hire.employee.exists', description: '员工由稳定 characterId 唯一解析。' },
        { id: 'hire.employee.alive', description: '员工在正式提交时不是 deceased。' },
        { id: 'hire.contract.id.available', description: 'contractId 未被其他角色占用，且员工没有内容不一致的同 ID 合同。' },
        { id: 'hire.skill.qualified', description: '绑定 skillId 的类别、专业方向、技能等阶和修为满足岗位规则。' },
        { id: 'hire.faction.exists', description: '招聘组织由 factionId 唯一定位。' },
        { id: 'hire.faction.tier.supports.position', description: '组织等阶不低于岗位等阶。' },
        { id: 'hire.opening.matches.contract', description: '岗位处于 active、有剩余名额，且名称、说明、工资、岗位等阶和技能要求与合同一致。' },
      ],
      resourceRequirements: [{
        predicateRefId: 'hire.employer.one-month-payroll.covered',
        resourceType: 'currency',
        minimumAmount: input.oneMonthPayrollCommitment,
        unit: 'game-currency',
        holderRef: faction,
      }],
      // Current hireCharacterToFaction has no separate domain-specific permission predicate.
      // A future Permit/authorization requirement must not be inferred from this empty list.
      permissionRequirements: [],
      environmentRequirements: [
        { id: 'hire.world.version.current', description: '命令执行前使用当前 worldVersion 形成版本前置条件。' },
        { id: 'hire.character.entity-version.current', description: '正式 mutate 前员工 entityVersion 与预备阶段快照一致。' },
      ],
      forbiddenOutcomes: [
        { id: 'hire.employee.deceased-at-commit', description: '禁止已故角色在提交时入职。' },
        { id: 'hire.opening.overbooked', description: '禁止招聘岗位名额被重复占用或扣减到负数。' },
        { id: 'hire.payroll.underfunded', description: '禁止组织资金低于现有及新合同的一个月工资承诺。' },
      ],
    },
    path: {
      planId: `${input.goalId}:profession-hire-plan:v2`,
      steps: [
        { stepId: 'hire-preflight', kind: 'precondition_check', operationId: 'professionalService.hireCharacterToFaction.initial-preflight',
          description: '读取角色、技能、合同 ID、组织、招聘岗位和一个月工资承诺，按既有职业规则检查。', targetRefs: [character, faction, opening, skill] },
        { stepId: 'hire-command', kind: 'command', operationId: 'executeAuthoritativeMutation.profession.hire', commandType: 'profession.hire',
          description: '在 TurnTransaction 内重读并复核实时前置条件；beforeExecute 仅更新并回读岗位名额，不改变成员身份或学员 Enrollment；然后 GameCommand mutate 写入角色 Profession 合同。', targetRefs: [character, faction, opening, skill] },
        { stepId: 'hire-transaction-commit', kind: 'transaction_commit', operationId: 'authoritativeMutation.transaction-commit',
          description: '由现有 TurnTransaction / GameCommand 边界提交或失败回滚。', targetRefs: [character, faction] },
        { stepId: 'hire-result-verification', kind: 'readback', operationId: 'goal.result.authoritative-readback-required',
          description: '完成后按 ResultContract 分别确认 Profession 合同与组织状态；此为目标验收要求，不宣称现有服务已完成 Profession 提交后的独立回读。', targetRefs: [character, faction, opening] },
      ],
      dependencyEdges: [
        { fromStepId: 'hire-preflight', toStepId: 'hire-command' },
        { fromStepId: 'hire-command', toStepId: 'hire-transaction-commit' },
        { fromStepId: 'hire-transaction-commit', toStepId: 'hire-result-verification' },
      ],
      failurePolicy: 'stop',
      retryPolicy: { maxAttempts: 0, retryableFailureCodes: [] },
    },
    result: {
      expectedFacts: [
        { id: 'hire.result.profession-active', description: '角色拥有指定岗位、组织、招聘岗位及技能绑定的 active Profession 合同。' },
        { id: 'hire.result.membership-unchanged', description: '提交前后组织成员 ID/兼容姓名名册保持不变；正式成员关系须通过独立准入流程建立。' },
        { id: 'hire.result.enrollment-unchanged', description: '提交前后学员 Enrollment 保持不变；聘用不等于入学或课程注册。' },
        { id: 'hire.result.opening-capacity-decremented', description: '招聘岗位 openingsRemaining 相对执行前快照恰好减少 1。' },
      ],
      successPredicate: { id: 'hire.result.success', description: '四项预期事实均通过权威证据验证。' },
      failurePredicate: { id: 'hire.result.failure', description: '命令失败、事务回滚或结果与预期后置条件不一致。' },
      completionEvidence: [
        { evidenceId: 'hire.evidence.profession-readback', predicateRefId: 'hire.result.profession-active', source: 'authoritative_readback', outcome: 'success', required: true },
        { evidenceId: 'hire.evidence.membership-unchanged-readback', predicateRefId: 'hire.result.membership-unchanged', source: 'authoritative_readback', outcome: 'success', required: true },
        { evidenceId: 'hire.evidence.enrollment-unchanged-readback', predicateRefId: 'hire.result.enrollment-unchanged', source: 'authoritative_readback', outcome: 'success', required: true },
        { evidenceId: 'hire.evidence.opening-readback', predicateRefId: 'hire.result.opening-capacity-decremented', source: 'authoritative_readback', outcome: 'success', required: true },
        { evidenceId: 'hire.evidence.result-readback', predicateRefId: 'hire.result.success', source: 'authoritative_readback', outcome: 'success', required: true },
        { evidenceId: 'hire.evidence.failure-receipt', predicateRefId: 'hire.result.failure', source: 'transaction_receipt', outcome: 'failure', required: true },
      ],
    },
    precision: 'functional',
  });
}

export const PROFESSION_HIRE_GOAL_MAPPING_EVIDENCE = Object.freeze({
  kind: 'READ_ONLY_GOAL_CONTRACT_MAPPING',
  sourceFlow: 'FactionScreen → hireCharacterViaLcse → professionHireLcseAdapter → hireCharacterToFaction → committed readback',
  productionIntegration: 'LCSE_ENTRY_ADAPTER',
  storeReads: false,
  storeWrites: false,
  commandExecuted: false,
  currentCodeEvidence: Object.freeze({
    stableCharacterIdResolution: 'IMPLEMENTED',
    skillCategoryDirectionTierAndCultivationChecks: 'IMPLEMENTED',
    factionTierAndJobOpeningChecks: 'IMPLEMENTED',
    oneMonthPayrollCommitmentCheck: 'IMPLEMENTED',
    preExecuteRevalidation: 'IMPLEMENTED',
    employmentWritesMembershipOrEnrollment: 'REMOVED_PRE07',
    membershipAndEnrollmentAreIndependent: 'EXPLICIT_SEPARATE_FLOWS',
    openingCapacityReadback: 'IMPLEMENTED_IN_ADAPTER',
    characterProfessionWrite: 'IMPLEMENTED',
    independentProfessionReadbackAfterMutation: 'IMPLEMENTED_IN_ADAPTER',
    membershipAndEnrollmentUnchangedReadback: 'IMPLEMENTED_IN_ADAPTER',
    explicitDomainPermitForProfessionHire: 'NOT_ESTABLISHED_IN_THIS_SERVICE_PATH',
  }),
  completionEvidenceRequirement: 'The production LCSE adapter re-reads the committed Profession and job-opening capacity, and verifies that organization membership and student enrollment are unchanged from the pre-execution snapshot. This read-only GoalContract mapping does not itself execute the hire operation.',
});
