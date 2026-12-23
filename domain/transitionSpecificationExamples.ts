import type { EventTask } from './eventTask';
import type { GoalContract, GoalTargetRef } from './goalContract';
import type { GameCommandType } from './gameCommand';
import type { TransitionSpecification, TransitionPredicate } from './transitionSpecification';

function target(goal: GoalContract, kind: GoalTargetRef['kind']): GoalTargetRef {
  const refs = goal.intent.targetRefs.filter(item => item.kind === kind);
  if (refs.length !== 1) throw new Error(`PROFESSION_HIRE_TARGET_REF_INVALID:${kind}`);
  return refs[0];
}

function predicate(
  predicateId: string,
  sourcePredicateRefId: string | undefined,
  group: TransitionPredicate['group'],
  description: string,
  evaluatorRef: string,
  implementationStatus: TransitionPredicate['implementationStatus'],
  expectedVerdict: 'TRUE' | 'FALSE' = 'TRUE',
): TransitionPredicate {
  return {
    predicateId,
    ...(sourcePredicateRefId ? { sourcePredicateRefId } : {}),
    group,
    description,
    expectedVerdict,
    evaluatorRef,
    implementationStatus,
  };
}

/**
 * V20.64 read-only mapping of the actual profession.hire write path.
 * This creates a TransitionSpecification contract only. It never calls
 * professionalService, creates GameCommands, reads Stores, reserves resources,
 * executes a mutation, or claims a post-commit readback has occurred.
 */
export function createProfessionHireTransitionSpecification(
  goalContract: GoalContract,
  eventTask: EventTask,
): TransitionSpecification {
  if (goalContract.intent.goalType !== 'profession.hire' || eventTask.eventType !== 'profession.hire') {
    throw new Error('PROFESSION_HIRE_TRANSITION_BINDING_TYPE_MISMATCH');
  }
  const character = target(goalContract, 'character');
  const faction = target(goalContract, 'faction');
  const opening = target(goalContract, 'job-opening');
  const skill = target(goalContract, 'ability');
  const resource = goalContract.conditions.resourceRequirements.find(item => item.resourceType === 'currency');
  if (!resource || resource.holderRef.kind !== 'faction' || resource.holderRef.id !== faction.id) {
    throw new Error('PROFESSION_HIRE_PAYROLL_RESOURCE_BINDING_MISSING');
  }

  const expectedFacts = goalContract.result.expectedFacts;
  const expectedFact = (suffix: string) => {
    const match = expectedFacts.find(item => item.id === `hire.result.${suffix}`);
    if (!match) throw new Error(`PROFESSION_HIRE_EXPECTED_FACT_MISSING:${suffix}`);
    return match;
  };
  const professionFact = expectedFact('profession-active');
  const memberFact = expectedFact('faction-member');
  const enrollmentFact = expectedFact('faction-enrollment');
  const openingFact = expectedFact('opening-capacity-decremented');
  const goalSteps = new Map(goalContract.path.steps.map(step => [step.stepId, step]));
  const requiredStep = (id: string) => {
    const step = goalSteps.get(id);
    if (!step) throw new Error(`PROFESSION_HIRE_GOAL_STEP_MISSING:${id}`);
    return step;
  };
  requiredStep('hire-preflight');
  requiredStep('hire-command');
  requiredStep('hire-transaction-commit');
  requiredStep('hire-result-verification');

  const preconditions = goalContract.conditions.preconditions.map(item => predicate(
    `transition.pre.${item.id}`, item.id, 'PRECONDITION', item.description,
    'services/professionalService.ts#hireCharacterToFaction.beforeExecute', 'IMPLEMENTED_IN_SERVICE',
  ));
  const environment = goalContract.conditions.environmentRequirements.map(item => predicate(
    `transition.pre.${item.id}`, item.id, 'PRECONDITION', item.description,
    'services/authoritativeMutation.ts#executeAuthoritativeMutation', 'IMPLEMENTED_IN_SERVICE',
  ));
  const forbiddenOutcomes = goalContract.conditions.forbiddenOutcomes.map(item => predicate(
    `transition.forbidden.${item.id}`, item.id, 'FORBIDDEN_OUTCOME', item.description,
    'services/professionalService.ts#hireCharacterToFaction.beforeExecute', 'IMPLEMENTED_IN_SERVICE', 'FALSE',
  ));

  const identityInvariants = [
    predicate('hire.pid.character', undefined, 'P_ID', '执行前后员工仍由同一个稳定 characterId 唯一定位；Profession 写入不得替换角色身份。',
      'services/professionalService.ts#findCharacter', 'IMPLEMENTED_IN_SERVICE'),
    predicate('hire.pid.faction', undefined, 'P_ID', '招聘组织始终由同一个 factionId 定位；名称仅作显示，不充当身份键。',
      'services/professionalService.ts#locateFaction', 'IMPLEMENTED_IN_SERVICE'),
    predicate('hire.pid.opening', undefined, 'P_ID', '本次占用的招聘岗位始终由同一个 jobOpeningId 定位。',
      'services/professionalService.ts#hireCharacterToFaction', 'IMPLEMENTED_IN_SERVICE'),
    predicate('hire.pid.skill', undefined, 'P_ID', '被绑定的技能始终由员工对象中的同一个 skillId 定位。',
      'services/professionalService.ts#hireCharacterToFaction', 'IMPLEMENTED_IN_SERVICE'),
    predicate('hire.pid.contract', undefined, 'P_ID', '新雇佣合同由 contractId 唯一定位；既存合同只有完全相同才作为幂等结果返回。',
      'services/professionalService.ts#hireCharacterToFaction', 'IMPLEMENTED_IN_SERVICE'),
  ];

  const executionConstraints = [
    predicate('hire.pexec.employee.alive', 'hire.employee.alive', 'P_EXEC', '正式提交前角色不能处于 deceased 状态。',
      'services/professionalService.ts#hireCharacterToFaction.beforeExecute', 'IMPLEMENTED_IN_SERVICE'),
    predicate('hire.pexec.skill.qualification', 'hire.skill.qualified', 'P_EXEC', '技能类别、专业方向、技能阶级和角色修为必须满足既有职业规则。',
      'domain/professionRules.ts#validateProfessionRoleSkill', 'IMPLEMENTED'),
    predicate('hire.pexec.faction.tier', 'hire.faction.tier.supports.position', 'P_EXEC', '组织等阶必须支持岗位等阶。',
      'services/professionalService.ts#hireCharacterToFaction.beforeExecute', 'IMPLEMENTED_IN_SERVICE'),
    predicate('hire.pexec.opening.capacity', 'hire.opening.matches.contract', 'P_EXEC', '招聘岗位必须存在、有效、启用且有剩余名额；合同参数必须匹配公开岗位。',
      'domain/professionRules.ts#validateFactionJobOpening', 'IMPLEMENTED'),
    predicate('hire.pexec.payroll.coverage', resource.predicateRefId, 'P_EXEC', '雇主当前可用资金必须覆盖既有与新合同合计的一个月工资承诺；这是可负担性检查，不是扣款或预留。',
      'domain/professionRules.ts#calculateOneMonthPayrollCommitment', 'IMPLEMENTED'),
    predicate('hire.pexec.schedule.valid', undefined, 'P_EXEC', '可选岗位排班必须通过星期、时间段和活动内容校验。',
      'services/professionalService.ts#validateSchedule', 'IMPLEMENTED_IN_SERVICE'),
    predicate('hire.pexec.contract.unique', 'hire.contract.id.available', 'P_EXEC', '不能覆盖其他角色的合同，也不能以不同内容复用现有 contractId。',
      'services/professionalService.ts#hireCharacterToFaction', 'IMPLEMENTED_IN_SERVICE'),
  ];

  const taskConstraints = [
    predicate('hire.ptask.active-profession', professionFact.id, 'P_TASK', professionFact.description,
      'V20.65 ReadbackService + ResultContract checker', 'NOT_ESTABLISHED'),
    predicate('hire.ptask.faction-member', memberFact.id, 'P_TASK', memberFact.description,
      'V20.65 ReadbackService + ResultContract checker', 'PARTIALLY_IMPLEMENTED'),
    predicate('hire.ptask.faction-enrollment', enrollmentFact.id, 'P_TASK', enrollmentFact.description,
      'V20.65 ReadbackService + ResultContract checker', 'PARTIALLY_IMPLEMENTED'),
    predicate('hire.ptask.opening-decrement', openingFact.id, 'P_TASK', openingFact.description,
      'V20.65 ReadbackService + ResultContract checker', 'PARTIALLY_IMPLEMENTED'),
    predicate('hire.ptask.success', goalContract.result.successPredicate.id, 'P_TASK', goalContract.result.successPredicate.description,
      'domain/goalContract.ts#verifyGoalResult', 'IMPLEMENTED'),
  ];

  const nodes = [
    { nodeId: 'hire.initial-preflight', goalStepId: 'hire-preflight', kind: 'preflight' as const,
      operationRef: 'services/professionalService.ts#hireCharacterToFaction.initial-preflight', sideEffect: 'READ_ONLY' as const,
      implementationStatus: 'IMPLEMENTED_IN_SERVICE' as const },
    { nodeId: 'hire.transaction-preflight', goalStepId: 'hire-command', kind: 'preflight' as const,
      operationRef: 'services/professionalService.ts#hireCharacterToFaction.beforeExecute', sideEffect: 'READ_ONLY' as const,
      implementationStatus: 'IMPLEMENTED_IN_SERVICE' as const },
    { nodeId: 'hire.faction-write', goalStepId: 'hire-command', kind: 'command' as const,
      operationRef: 'stores/useWorldStore.ts#_internal_setCountries → commitWorldCommand', sideEffect: 'WORLD_WRITE' as const,
      implementationStatus: 'IMPLEMENTED_IN_SERVICE' as const, commandRole: 'NESTED' as const, commandType: 'world.countries.set' as GameCommandType },
    { nodeId: 'hire.organization-stage-readback', goalStepId: 'hire-command', kind: 'readback' as const,
      operationRef: 'services/professionalService.ts#hireCharacterToFaction.beforeExecute:locateFaction', sideEffect: 'READ_ONLY' as const,
      implementationStatus: 'IMPLEMENTED_IN_SERVICE' as const, readbackStage: 'PRE_COMMIT' as const,
      predicateRefs: [memberFact.id, enrollmentFact.id, openingFact.id] },
    { nodeId: 'hire.profession-write', goalStepId: 'hire-command', kind: 'command' as const,
      operationRef: 'stores/useCharacterStore.ts#_internal_updateCharacter', sideEffect: 'CHARACTER_WRITE' as const,
      implementationStatus: 'IMPLEMENTED_IN_SERVICE' as const, commandRole: 'NESTED' as const, commandType: 'character.update' as GameCommandType },
    { nodeId: 'hire.primary-command-record', goalStepId: 'hire-command', kind: 'command' as const,
      operationRef: 'services/authoritativeMutation.ts#executeAuthoritativeMutation → GameCommandExecutor.execute', sideEffect: 'ORCHESTRATION' as const,
      implementationStatus: 'IMPLEMENTED_IN_SERVICE' as const, commandRole: 'PRIMARY' as const, commandType: 'profession.hire' as GameCommandType },
    { nodeId: 'hire.transaction-commit', goalStepId: 'hire-transaction-commit', kind: 'transaction_commit' as const,
      operationRef: 'services/turnTransaction.ts#commitTurnTransaction', sideEffect: 'TRANSACTION_COMMIT' as const,
      implementationStatus: 'IMPLEMENTED' as const },
    { nodeId: 'hire.postcommit-readback', goalStepId: 'hire-result-verification', kind: 'readback' as const,
      operationRef: 'NOT_ESTABLISHED: independent post-commit readback of Profession + Faction + Enrollment + opening capacity', sideEffect: 'READ_ONLY' as const,
      implementationStatus: 'NOT_ESTABLISHED' as const, readbackStage: 'POST_COMMIT' as const,
      predicateRefs: [professionFact.id, memberFact.id, enrollmentFact.id, openingFact.id, goalContract.result.successPredicate.id] },
  ];

  const postconditions = [professionFact, memberFact, enrollmentFact, openingFact].map(item => predicate(
    `transition.post.${item.id}`, item.id, 'POSTCONDITION', item.description,
    'V20.65 ReadbackService + PostconditionChecker',
    item.id === professionFact.id ? 'NOT_ESTABLISHED' : 'PARTIALLY_IMPLEMENTED',
  ));
  const resourceKey = `faction:${faction.id}:payroll`;

  const spec: TransitionSpecification = {
    schemaVersion: 1,
    transitionId: `${goalContract.goalId}:profession.hire:transition`,
    transitionVersion: 1,
    operationType: 'profession.hire',
    precision: 'functional',
    binding: {
      goalId: goalContract.goalId,
      goalVersion: goalContract.goalVersion,
      eventId: eventTask.eventId,
      eventVersion: eventTask.eventVersion,
      planId: goalContract.path.planId,
    },
    inputStructureTypes: ['Character', 'Faction', 'FactionJobOpening', 'CharacterSkill'],
    outputStructureTypes: ['Character.Profession', 'Faction.memberCharacterIds', 'Faction.enrollments', 'FactionJobOpening.openingsRemaining'],
    structureIdentityRefs: [
      { structureType: 'Character', targetRef: character, role: 'INPUT_OUTPUT', identityPolicy: 'PRESERVE', versionAnchor: 'CHARACTER_ENTITY_VERSION', versionStatus: 'IMPLEMENTED' },
      { structureType: 'Faction', targetRef: faction, role: 'INPUT_OUTPUT', identityPolicy: 'PRESERVE', versionAnchor: 'GLOBAL_WORLD_VERSION', versionStatus: 'PARTIALLY_IMPLEMENTED' },
      { structureType: 'FactionJobOpening', targetRef: opening, role: 'INPUT_OUTPUT', identityPolicy: 'PRESERVE', versionAnchor: 'GLOBAL_WORLD_VERSION', versionStatus: 'PARTIALLY_IMPLEMENTED' },
      { structureType: 'CharacterSkill', targetRef: skill, role: 'INPUT', identityPolicy: 'PRESERVE', versionAnchor: 'CHARACTER_ENTITY_VERSION', versionStatus: 'IMPLEMENTED' },
    ],
    outputStructures: [
      { structureType: 'Character.Profession', identitySource: 'command.parameters.contractId', storagePath: 'Character.professions[]', lifecycle: 'CREATE', implementationStatus: 'IMPLEMENTED_IN_SERVICE' },
      { structureType: 'Faction.memberCharacterIds', identitySource: 'Character.characterId', storagePath: 'Country.cities[].factions[].memberCharacterIds[]', lifecycle: 'RELATION_PROJECTION', implementationStatus: 'IMPLEMENTED_IN_SERVICE' },
      { structureType: 'Faction.enrollments', identitySource: 'Character.characterId', storagePath: 'Country.cities[].factions[].enrollments[]', lifecycle: 'RELATION_PROJECTION', implementationStatus: 'IMPLEMENTED_IN_SERVICE' },
      { structureType: 'FactionJobOpening.openingsRemaining', identitySource: 'FactionJobOpening.id', storagePath: 'Country.cities[].factions[].jobOpenings[].openingsRemaining', lifecycle: 'UPDATE', implementationStatus: 'IMPLEMENTED_IN_SERVICE' },
    ],
    preconditions: [...preconditions, ...environment],
    identityInvariants,
    executionConstraints,
    taskConstraints,
    forbiddenOutcomes,
    resourceRequirements: [{
      predicateRefId: resource.predicateRefId,
      resourceType: resource.resourceType,
      unit: resource.unit,
      mode: 'AFFORDABILITY_CHECK',
      amountSource: 'domain/professionRules.ts#calculateOneMonthPayrollCommitment(currentCharacters, factionId, annualSalary)',
      declaredMinimumAmount: resource.minimumAmount,
      holderRef: resource.holderRef,
      implementationStatus: 'IMPLEMENTED_IN_SERVICE',
    }],
    resourceCosts: [],
    permissionRequirements: [],
    authorizationAssessment: {
      status: 'NOT_ESTABLISHED',
      permitGateRequiredBeforeAdapterExecution: true,
      notes: [
        '当前 hireCharacterToFaction 服务路径未发现独立的 profession.hire 领域权限判定或 Permit 签发/消费步骤。',
        '空 permissionRequirements 表示当前生产路径没有已证实的权限契约，不表示“无需权限”。V20.65 必须由授权策略 Owner 明确裁决并接入 PermitGate。',
      ],
    },
    deterministicEvaluator: {
      kind: 'PROGRAM_FUNCTIONS',
      ruleFunctions: [
        { functionRef: 'domain/professionRules.ts#validateProfessionRoleSkill', implementationStatus: 'IMPLEMENTED', deterministic: true },
        { functionRef: 'domain/professionRules.ts#validateFactionJobOpening', implementationStatus: 'IMPLEMENTED', deterministic: true },
        { functionRef: 'domain/professionRules.ts#calculateOneMonthPayrollCommitment', implementationStatus: 'IMPLEMENTED', deterministic: true },
        { functionRef: 'services/professionalService.ts#validateSchedule', implementationStatus: 'IMPLEMENTED_IN_SERVICE', deterministic: true },
        { functionRef: 'services/professionalService.ts#locateFaction', implementationStatus: 'IMPLEMENTED_IN_SERVICE', deterministic: true },
      ],
      compositeServiceRef: 'services/professionalService.ts#hireCharacterToFaction',
      compositeStatus: 'COMPOSED_IN_SERVICE',
    },
    inputParameters: [
      { name: 'contractId', valueType: 'string', required: true, source: 'FactionScreen-generated stable contract identity', validationRef: 'services/professionalService.ts#hireCharacterToFaction' },
      { name: 'factionId', valueType: 'string', required: true, source: 'bound GoalTargetRef:faction', validationRef: 'locateFaction' },
      { name: 'skillId', valueType: 'string', required: true, source: 'bound GoalTargetRef:ability', validationRef: 'validateProfessionRoleSkill' },
      { name: 'requiredSkillCategory', valueType: 'string', required: true, source: 'FactionJobOpening.requiredSkillCategory', validationRef: 'validateProfessionRoleSkill' },
      { name: 'requiredSkillSubCategory', valueType: 'string', required: true, source: 'FactionJobOpening.requiredSkillSubCategory', validationRef: 'validateProfessionRoleSkill' },
      { name: 'jobOpeningId', valueType: 'string', required: true, source: 'bound GoalTargetRef:job-opening', validationRef: 'validateFactionJobOpening' },
      { name: 'tier', valueType: 'integer', required: true, source: 'FactionJobOpening.positionTier', validationRef: 'professionalService.hireCharacterToFaction' },
      { name: 'annualSalary', valueType: 'integer', required: true, source: 'FactionJobOpening.annualSalary', validationRef: 'professionalService.hireCharacterToFaction' },
      { name: 'positionName', valueType: 'string', required: true, source: 'FactionJobOpening.title', validationRef: 'assertWorldTextAllowed' },
      { name: 'description', valueType: 'string', required: true, source: 'FactionJobOpening.description', validationRef: 'assertWorldTextAllowed' },
      { name: 'schedule', valueType: 'object', required: false, source: 'optional FactionJobOpening schedule', validationRef: 'professionalService.ts#validateSchedule' },
    ],
    operationGraph: {
      nodes,
      edges: [
        { fromNodeId: 'hire.initial-preflight', toNodeId: 'hire.transaction-preflight' },
        { fromNodeId: 'hire.transaction-preflight', toNodeId: 'hire.faction-write' },
        { fromNodeId: 'hire.faction-write', toNodeId: 'hire.organization-stage-readback' },
        { fromNodeId: 'hire.organization-stage-readback', toNodeId: 'hire.profession-write' },
        { fromNodeId: 'hire.profession-write', toNodeId: 'hire.primary-command-record' },
        { fromNodeId: 'hire.primary-command-record', toNodeId: 'hire.transaction-commit' },
        { fromNodeId: 'hire.transaction-commit', toNodeId: 'hire.postcommit-readback' },
      ],
    },
    expectedEvents: [
      { nodeId: 'hire.faction-write', commandType: 'world.countries.set', recordKind: 'DOMAIN_EVENT_JOURNAL_COMMAND_RECORD', semantics: 'COMMAND_EXECUTION_FACT_ONLY', transactionScoped: true, implementationStatus: 'IMPLEMENTED' },
      { nodeId: 'hire.profession-write', commandType: 'character.update', recordKind: 'DOMAIN_EVENT_JOURNAL_COMMAND_RECORD', semantics: 'COMMAND_EXECUTION_FACT_ONLY', transactionScoped: true, implementationStatus: 'IMPLEMENTED' },
      { nodeId: 'hire.primary-command-record', commandType: 'profession.hire', recordKind: 'DOMAIN_EVENT_JOURNAL_COMMAND_RECORD', semantics: 'COMMAND_EXECUTION_FACT_ONLY', transactionScoped: true, implementationStatus: 'IMPLEMENTED' },
    ],
    postconditions,
    readbackRequirements: [
      { readbackId: 'hire.readback.member.stage', predicateRefId: memberFact.id, source: 'AUTHORITATIVE_STORE', stage: 'PRE_COMMIT', strength: 'STAGE_LOCAL', implementationStatus: 'IMPLEMENTED_IN_SERVICE', scope: 'beforeExecute 中 world.countries.set 后读取 Faction.memberCharacterIds；早于 Character Profession 写入和事务最终提交。' },
      { readbackId: 'hire.readback.enrollment.stage', predicateRefId: enrollmentFact.id, source: 'AUTHORITATIVE_STORE', stage: 'PRE_COMMIT', strength: 'STAGE_LOCAL', implementationStatus: 'IMPLEMENTED_IN_SERVICE', scope: 'beforeExecute 中 world.countries.set 后读取 Faction.enrollments；早于 Character Profession 写入和事务最终提交。' },
      { readbackId: 'hire.readback.opening.stage', predicateRefId: openingFact.id, source: 'AUTHORITATIVE_STORE', stage: 'PRE_COMMIT', strength: 'STAGE_LOCAL', implementationStatus: 'IMPLEMENTED_IN_SERVICE', scope: 'beforeExecute 中读取 openingsRemaining，确认恰好扣减一次；仍属于事务内阶段回读。' },
      { readbackId: 'hire.readback.profession.final', predicateRefId: professionFact.id, source: 'AUTHORITATIVE_STORE', stage: 'POST_COMMIT', strength: 'AUTHORITATIVE_FINAL', implementationStatus: 'NOT_ESTABLISHED', scope: '当前 mutate 返回 prepared.profession，但没有在事务提交后重新从 Character Store/ECS 独立读取 Profession 并核对字段。' },
      { readbackId: 'hire.readback.member.final', predicateRefId: memberFact.id, source: 'AUTHORITATIVE_STORE', stage: 'POST_COMMIT', strength: 'AUTHORITATIVE_FINAL', implementationStatus: 'NOT_ESTABLISHED', scope: '当前只证明写入后、Profession mutate 前的事务内阶段回读；尚无事务提交后的最终回读。' },
      { readbackId: 'hire.readback.enrollment.final', predicateRefId: enrollmentFact.id, source: 'AUTHORITATIVE_STORE', stage: 'POST_COMMIT', strength: 'AUTHORITATIVE_FINAL', implementationStatus: 'NOT_ESTABLISHED', scope: '当前只证明写入后、Profession mutate 前的事务内阶段回读；尚无事务提交后的最终回读。' },
      { readbackId: 'hire.readback.opening.final', predicateRefId: openingFact.id, source: 'AUTHORITATIVE_STORE', stage: 'POST_COMMIT', strength: 'AUTHORITATIVE_FINAL', implementationStatus: 'NOT_ESTABLISHED', scope: '当前只证明写入后、Profession mutate 前的事务内阶段回读；尚无事务提交后的最终回读。' },
      { readbackId: 'hire.readback.command-event', predicateRefId: goalContract.result.successPredicate.id, source: 'DOMAIN_EVENT_JOURNAL', stage: 'POST_COMMIT', strength: 'CORRELATION_ONLY', implementationStatus: 'IMPLEMENTED', scope: '只能证明相关 GameCommand 的领域事件记录随事务提交；不能单独证明四项业务后置条件成立。' },
    ],
    snapshotBinding: {
      worldVersionSource: 'useGameStore.getState().worldVersion',
      worldVersionCapture: 'AFTER_BEFORE_EXECUTE',
      entityVersionRefs: [
        { targetRef: character, versionSource: 'ecsManager.getComponent(characterId).entityVersion; rechecked in mutate and by GameCommandExecutor', implementationStatus: 'IMPLEMENTED' },
        { targetRef: skill, versionSource: 'Character.entityVersion (skill is embedded in Character.skills)', implementationStatus: 'IMPLEMENTED' },
        { targetRef: faction, versionSource: 'global worldVersion only; no faction-specific entityVersion was found in this service path', implementationStatus: 'PARTIALLY_IMPLEMENTED' },
        { targetRef: opening, versionSource: 'global worldVersion only; no JobOpening-specific entityVersion was found in this service path', implementationStatus: 'PARTIALLY_IMPLEMENTED' },
      ],
      limitations: [
        'executeAuthoritativeMutation creates a preliminary command before beforeExecute for idempotency lookup, then captures the execution expectedWorldVersion after beforeExecute; do not interpret the preliminary value as the original business snapshot guard.',
        'Faction and JobOpening are protected by transaction serialization and global worldVersion command checks, not independent per-structure version counters.',
        'The character entityVersion is captured after beforeExecute and checked again before the Profession update.',
      ],
    },
    idempotencyPolicy: {
      commandIdTemplate: 'profession-hire:{contractId}',
      semanticFingerprintSource: 'domain/gameCommand.ts#fingerprintGameCommand; commandType, actorId, targetId and semantic parameters; excludes createdAt, eventId and version preconditions',
      replayBehavior: 'RETURN_PRIOR_RESULT_BEFORE_SIDE_EFFECTS',
      conflictingReuseBehavior: 'REJECT',
      nestedCommandIds: 'GENERATED_BY_COMMAND_FACTORY',
      implementationStatus: 'IMPLEMENTED',
    },
    failurePolicy: [
      { failureCode: 'hire.precondition.rejected', when: 'initial or beforeExecute preconditions fail before the first nested world write', outcome: 'REJECTED', automaticRetry: 'NEVER', implementationStatus: 'IMPLEMENTED_IN_SERVICE' },
      { failureCode: 'hire.transaction.write.failed', when: 'a nested world/character command or the outer hire command throws before transaction commit', outcome: 'ROLLED_BACK', automaticRetry: 'NEVER', implementationStatus: 'IMPLEMENTED' },
      { failureCode: 'hire.version.conflict', when: 'worldVersion or character entityVersion changes across the guarded command boundary', outcome: 'ROLLED_BACK', automaticRetry: 'NEVER', implementationStatus: 'IMPLEMENTED' },
      { failureCode: 'hire.rollback.failed', when: 'the original write fails and TurnTransaction rollback also fails', outcome: 'COMPENSATION_REQUIRED', automaticRetry: 'NEVER', implementationStatus: 'PARTIALLY_IMPLEMENTED' },
      { failureCode: 'hire.postcommit.readback.mismatch', when: 'a future post-commit ReadbackService cannot prove one or more ResultContract postconditions', outcome: 'COMPENSATION_REQUIRED', automaticRetry: 'NEVER', implementationStatus: 'NOT_ESTABLISHED' },
    ],
    compensationPolicy: {
      strategy: 'TURN_TRANSACTION_ROLLBACK',
      implementationStatus: 'IMPLEMENTED',
      externalSideEffectsDeclared: false,
      afterCommitMismatch: 'HUMAN_RECOVERY_REQUIRED',
      forwardCompensatorStatus: 'NOT_ESTABLISHED',
      notes: [
        '当前所有已识别写入位于同一个 TurnTransaction 的 Store 快照范围内；事务提交前失败依赖快照恢复，不另行扣回工资（本操作没有工资扣款）。',
        '当前没有独立的提交后反向补偿命令；若未来回读发现已提交事实不一致，不能假装提交前快照仍可回滚，必须由 V20.65 reconciliation/补偿策略处理。',
        '如果 TurnTransaction 回滚本身失败，当前服务只会抛出 AggregateError；不能把它标为已恢复。',
      ],
    },
    readiness: {
      status: 'CANDIDATE_ONLY',
      executable: false,
      blockingIssues: [
        'AUTHORIZATION_PERMIT_GATE_NOT_ESTABLISHED',
        'COMPOSITE_DETERMINISTIC_EVALUATOR_NOT_EXTRACTED',
        'EXECUTION_ADAPTER_NOT_IMPLEMENTED',
        'POST_COMMIT_READBACK_NOT_ESTABLISHED',
        'FORWARD_COMPENSATOR_NOT_ESTABLISHED',
      ],
    },
  };
  return spec;
}

export const PROFESSION_HIRE_TRANSITION_MAPPING_EVIDENCE = Object.freeze({
  kind: 'READ_ONLY_TRANSITION_SPECIFICATION_MAPPING',
  operationType: 'profession.hire',
  sourceFlow: 'FactionScreen → hireCharacterToFaction → executeAuthoritativeMutation → nested world.countries.set + character.update → profession.hire DomainEvent → TurnTransaction commit',
  productionIntegration: 'NONE',
  gameCommandExecuted: false,
  storeReads: false,
  storeWrites: false,
  resourceReservedOrDebited: false,
  currentCodeEvidence: Object.freeze({
    deterministicSkillAndOpeningRules: 'IMPLEMENTED',
    payrollAffordabilityCheck: 'IMPLEMENTED_NO_DEBIT_OR_RESERVATION',
    beforeExecuteRevalidation: 'IMPLEMENTED',
    nestedFactionMembershipEnrollmentAndOpeningWrite: 'IMPLEMENTED',
    preProfessionStageReadback: 'IMPLEMENTED',
    characterProfessionNestedWrite: 'IMPLEMENTED',
    commandIdIdempotencyAndConflict: 'IMPLEMENTED',
    transactionRollbackBoundary: 'IMPLEMENTED',
    commandDomainEventJournalRecords: 'IMPLEMENTED_GENERIC_COMMAND_RECORDS_NOT_A_DEDICATED_PROFESSION_HIRED_EVENT',
    postCommitProfessionReadback: 'NOT_ESTABLISHED',
    postCommitFactionAndOpeningReadback: 'NOT_ESTABLISHED',
    explicitProfessionHirePermissionOrPermit: 'NOT_ESTABLISHED',
    standalonePureCompositeEvaluator: 'NOT_ESTABLISHED',
    dedicatedForwardCompensator: 'NOT_ESTABLISHED',
  }),
  transitionOutcome: 'CANDIDATE_ONLY_NOT_EXECUTABLE',
});
