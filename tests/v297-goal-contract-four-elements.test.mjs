import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const {
  createGoalContractDraft,
  fingerprintGoalCoreIntent,
  validateGoalContract,
  evaluateGoalConditions,
  verifyGoalResult,
  validateGoalContractRevision,
} = require('../.test-build/domain/goalContract.js');
const { createProfessionHireGoalContract, PROFESSION_HIRE_GOAL_MAPPING_EVIDENCE } = require('../.test-build/domain/goalContractExamples.js');

const makeContract = (overrides = {}) => createGoalContractDraft({
  goalId: 'goal_purchase_001',
  goalVersion: 1,
  intent: {
    goalType: 'economy.item.purchase',
    description: '购买指定商品并取得所有权',
    motivation: '满足当前任务需求',
    targetRefs: [
      { kind: 'character', id: 'char_actor_0001' },
      { kind: 'item', id: 'item_0001' },
      { kind: 'faction', id: 'faction_shop_0001' },
    ],
    successCriteria: ['商品所有权转移给指定角色', '支付金额与商品订单一致'],
  },
  conditions: {
    preconditions: [{ id: 'actor.alive', description: '行动主体仍然存活' }, { id: 'item.in-stock', description: '目标商品有库存' }],
    resourceRequirements: [{ predicateRefId: 'actor.funds.sufficient', resourceType: 'currency', minimumAmount: 100, unit: 'game-currency', holderRef: { kind: 'character', id: 'char_actor_0001' } }],
    permissionRequirements: [{ predicateRefId: 'actor.can.purchase', permission: 'market.purchase', actorRef: { kind: 'character', id: 'char_actor_0001' }, scope: 'faction_shop_0001/item_0001' }],
    environmentRequirements: [{ id: 'shop.open', description: '商店处于营业状态' }],
    forbiddenOutcomes: [{ id: 'item.already.transferred', description: '商品不得已被他人取得' }],
  },
  path: {
    planId: 'plan_purchase_001',
    steps: [
      { stepId: 'check', kind: 'precondition_check', operationId: 'purchase.preflight', description: '核验商品、资金和权限。' },
      { stepId: 'purchase', kind: 'command', operationId: 'purchase.command', commandType: 'economy.book.purchase', description: '执行正式购买命令。' },
      { stepId: 'readback', kind: 'readback', operationId: 'purchase.readback', description: '回读所有权与账本。' },
    ],
    dependencyEdges: [{ fromStepId: 'check', toStepId: 'purchase' }, { fromStepId: 'purchase', toStepId: 'readback' }],
    failurePolicy: 'stop',
    retryPolicy: { maxAttempts: 0, retryableFailureCodes: [] },
  },
  result: {
    expectedFacts: [
      { id: 'result.item.owner', description: '商品当前所有者是指定角色。' },
      { id: 'result.payment.ledger', description: '交易账本记录正确。' },
    ],
    successPredicate: { id: 'result.purchase.complete', description: '商品所有权与交易账本均符合预期。' },
    failurePredicate: { id: 'result.purchase.failed', description: '购买事务失败或回读不一致。' },
    completionEvidence: [
      { evidenceId: 'ev-owner', predicateRefId: 'result.item.owner', source: 'authoritative_readback', outcome: 'success', required: true },
      { evidenceId: 'ev-ledger', predicateRefId: 'result.payment.ledger', source: 'authoritative_readback', outcome: 'success', required: true },
      { evidenceId: 'ev-event', predicateRefId: 'result.purchase.complete', source: 'domain_event', outcome: 'success', required: true },
      { evidenceId: 'ev-failure', predicateRefId: 'result.purchase.failed', source: 'domain_event', outcome: 'failure', required: true },
    ],
  },
  ...overrides,
});

// 1. Four elements are distinct, structurally complete, and form a valid acyclic plan.
{
  const contract = makeContract();
  const report = validateGoalContract(contract);
  assert.equal(contract.status, 'draft');
  assert.equal(report.scope, 'CONTRACT_STRUCTURE_ONLY');
  assert.equal(report.verdict, 'TRUE');
  assert.equal(report.canMarkValidated, true);
  assert.deepEqual(report.topologicalStepOrder, ['check', 'purchase', 'readback']);
  assert.equal(contract.schemaVersion, 1);
  assert.equal('eventId' in contract, false, 'V20.62 must not invent V20.63 EventTask binding');
  assert.equal('completed' in contract, false, 'GoalContract is not an execution lifecycle');
  assert.equal('permit' in contract, false, 'GoalContract does not grant a Permit');
}

// 2. Missing any one of the four goal elements blocks validation instead of silently filling it.
{
  const base = makeContract();
  for (const field of ['intent', 'conditions', 'path', 'result']) {
    const incomplete = Object.fromEntries(Object.entries(base).filter(([key]) => key !== field));
    assert.equal(validateGoalContract(incomplete).verdict, 'UNKNOWN', `${field} omission should remain unresolved`);
  }
  assert.equal(validateGoalContract(makeContract({ intent: { ...base.intent, successCriteria: [] } })).verdict, 'UNKNOWN');
  assert.equal(validateGoalContract(makeContract({ intent: { ...base.intent, successCriteria: ['同一成功标准', ' 同一成功标准 '] } })).verdict, 'FALSE', 'normalized duplicate success criteria are rejected');
  assert.equal(validateGoalContract(makeContract({ intent: { ...base.intent, targetRefs: [{ kind: 'character', id: ' char_actor_0001 ' }] } })).verdict, 'FALSE', 'stable target ids cannot hide whitespace normalization collisions');
  assert.equal(validateGoalContract({ ...base, experimentalExtension: true }).verdict, 'FALSE', 'unknown schema fields are not silently accepted');
  assert.equal(validateGoalContract({ ...base, result: { ...base.result, completionEvidence: [] } }).verdict, 'UNKNOWN');
  const noFailureEvidence = { ...base, result: { ...base.result, completionEvidence: base.result.completionEvidence.filter(row => row.evidenceId !== 'ev-failure') } };
  assert.equal(validateGoalContract(noFailureEvidence).verdict, 'UNKNOWN', 'failurePredicate must have required failure evidence');
}

// 3. The core-intent fingerprint ignores harmless order/spacing and motivation changes, but changes with core target/meaning.
{
  const base = makeContract();
  const reordered = fingerprintGoalCoreIntent({
    ...base.intent,
    motivation: 'totally different motivation',
    targetRefs: [...base.intent.targetRefs].reverse(),
    successCriteria: [...base.intent.successCriteria].reverse().map(value => `  ${value.replace(/ /g, '   ')}  `),
    description: `  ${base.intent.description.replace(/ /g, '   ')}  `,
  });
  assert.equal(reordered, base.intent.coreIntentHash);
  assert.notEqual(fingerprintGoalCoreIntent({ ...base.intent, targetRefs: [{ ...base.intent.targetRefs[0], id: 'char_actor_0002' }, ...base.intent.targetRefs.slice(1)] }), base.intent.coreIntentHash);
  assert.notEqual(fingerprintGoalCoreIntent({ ...base.intent, successCriteria: [...base.intent.successCriteria, '不得产生未授权副作用'] }), base.intent.coreIntentHash);
  assert.notEqual(fingerprintGoalCoreIntent({ ...base.intent, description: '将商品赠与另一角色' }), base.intent.coreIntentHash);
  assert.equal(validateGoalContract({ ...base, intent: { ...base.intent, coreIntentHash: 'forged-hash' } }).verdict, 'CONFLICT');
}

// 4. Version rules retain goalId for same core intent and require a new id for changed core intent.
{
  const previous = makeContract();
  const sameCoreNext = makeContract({
    goalVersion: 2,
    conditions: { ...previous.conditions, resourceRequirements: [{ ...previous.conditions.resourceRequirements[0], minimumAmount: 120 }] },
  });
  const keep = validateGoalContractRevision(previous, sameCoreNext);
  assert.equal(keep.accepted, true);
  assert.equal(keep.action, 'SAME_GOAL_NEW_VERSION');
  assert.equal(keep.requiresRevalidation, true);

  const noOp = makeContract({ goalVersion: 2 });
  assert.equal(validateGoalContractRevision(previous, noOp).accepted, false, 'version bump without content change is rejected');
  assert.equal(validateGoalContractRevision(previous, noOp).action, 'REJECT');

  const sameCoreWrongId = makeContract({ goalId: 'goal_purchase_other', goalVersion: 2 });
  assert.equal(validateGoalContractRevision(previous, sameCoreWrongId).accepted, false);

  const changedIntentSameId = makeContract({
    goalVersion: 2,
    intent: { ...previous.intent, description: '把指定商品赠与另一角色', successCriteria: ['指定商品归另一角色所有'] },
  });
  assert.equal(validateGoalContractRevision(previous, changedIntentSameId).accepted, false);

  const changedIntentNewId = createGoalContractDraft({
    goalId: 'goal_gift_001', goalVersion: 1,
    intent: { ...previous.intent, description: '把指定商品赠与另一角色', successCriteria: ['指定商品归另一角色所有'] },
    conditions: previous.conditions, path: previous.path, result: previous.result,
  });
  const changed = validateGoalContractRevision(previous, changedIntentNewId);
  assert.equal(changed.accepted, true);
  assert.equal(changed.action, 'NEW_GOAL_REQUIRED');
}

// 5. An altered success predicate requires revalidation even if the core-intent hash stays the same.
{
  const previous = makeContract();
  const next = makeContract({ goalVersion: 2, result: {
    ...previous.result,
    successPredicate: { id: 'result.purchase.complete.v2', description: '新成功标准：商品所有权、账本和订单回执全部正确。' },
    completionEvidence: previous.result.completionEvidence.map(row => row.predicateRefId === 'result.purchase.complete' ? { ...row, predicateRefId: 'result.purchase.complete.v2' } : row),
  } });
  const decision = validateGoalContractRevision(previous, next);
  assert.equal(decision.accepted, true);
  assert.equal(decision.requiresRevalidation, true);
  assert.ok(decision.reasons.some(reason => reason.includes('成功标准发生变化')));
}

// 6. Dependency graph rejects cycles, dangling edges, and unregistered command names.
{
  const base = makeContract();
  const cycle = makeContract({ path: { ...base.path, dependencyEdges: [
    { fromStepId: 'check', toStepId: 'purchase' }, { fromStepId: 'purchase', toStepId: 'readback' }, { fromStepId: 'readback', toStepId: 'check' },
  ] } });
  assert.equal(validateGoalContract(cycle).verdict, 'FALSE');
  assert.ok(validateGoalContract(cycle).issues.some(issue => issue.code === 'PLAN_DEPENDENCY_CYCLE'));
  const dangling = makeContract({ path: { ...base.path, dependencyEdges: [{ fromStepId: 'check', toStepId: 'ghost' }] } });
  assert.equal(validateGoalContract(dangling).verdict, 'FALSE');
  const badCommand = makeContract({ path: { ...base.path, steps: base.path.steps.map(step => step.kind === 'command' ? { ...step, commandType: 'arbitrary.javascript.eval' } : step) } });
  assert.equal(validateGoalContract(badCommand).verdict, 'FALSE');
  const nullStep = { ...base, path: { ...base.path, steps: [null] } };
  assert.equal(validateGoalContract(nullStep).verdict, 'FALSE');
}

// 7. Contradictory hard constraints are preserved as CONFLICT, not silently resolved.
{
  const base = makeContract();
  const conflict = makeContract({ conditions: {
    ...base.conditions,
    forbiddenOutcomes: [...base.conditions.forbiddenOutcomes, { id: 'actor.alive', description: '同一谓词被当作禁止结果' }],
  } });
  assert.equal(validateGoalContract(conflict).verdict, 'CONFLICT');
}

const conditionEvidence = [
  ...['actor.alive', 'item.in-stock', 'actor.funds.sufficient', 'actor.can.purchase', 'shop.open'].map((predicateRefId, index) => ({
    predicateRefId, verdict: 'TRUE', evidenceRef: `evidence:condition:${index}`, source: 'authoritative_readback',
  })),
  { predicateRefId: 'item.already.transferred', verdict: 'FALSE', evidenceRef: 'evidence:condition:forbidden', source: 'authoritative_readback' },
];

// 8. Condition evaluation implements four-valued evidence semantics and explicit forbidden-outcome polarity.
{
  const contract = makeContract();
  assert.equal(evaluateGoalConditions(contract, conditionEvidence).verdict, 'TRUE');
  assert.equal(evaluateGoalConditions(contract, conditionEvidence.filter(row => row.predicateRefId !== 'item.in-stock')).verdict, 'UNKNOWN');
  assert.equal(evaluateGoalConditions(contract, conditionEvidence.map(row => row.predicateRefId === 'actor.alive' ? { ...row, verdict: 'FALSE' } : row)).verdict, 'FALSE');
  assert.equal(evaluateGoalConditions(contract, conditionEvidence.map(row => row.predicateRefId === 'item.already.transferred' ? { ...row, verdict: 'TRUE' } : row)).verdict, 'FALSE');
  assert.equal(evaluateGoalConditions(contract, conditionEvidence.map(row => ({ ...row, source: 'ai_text' }))).verdict, 'UNKNOWN', 'AI text is not condition evidence');
  assert.equal(evaluateGoalConditions(contract, [null]).verdict, 'UNKNOWN', 'malformed condition evidence must fail closed');
  assert.equal(evaluateGoalConditions(contract, null).verdict, 'UNKNOWN', 'non-array condition evidence must fail closed');
  let getterInvoked = false;
  const getterEvidence = {};
  Object.defineProperty(getterEvidence, 'predicateRefId', { enumerable: true, get() { getterInvoked = true; return 'actor.alive'; } });
  assert.equal(evaluateGoalConditions(contract, [getterEvidence]).verdict, 'UNKNOWN', 'evidence accessors are rejected before property reads');
  assert.equal(getterInvoked, false);
  assert.equal(evaluateGoalConditions(contract, [
    ...conditionEvidence,
    { predicateRefId: 'actor.alive', verdict: 'FALSE', evidenceRef: 'evidence:contradiction', source: 'authoritative_snapshot' },
  ]).verdict, 'CONFLICT');
}

// 9. Results cannot be verified by AI text, a command response alone, or absent authoritative evidence.
{
  const contract = makeContract();
  assert.equal(verifyGoalResult(contract, []).verdict, 'UNKNOWN');
  assert.equal(verifyGoalResult(contract, [null]).verdict, 'UNKNOWN', 'malformed evidence records must fail closed');
  assert.equal(verifyGoalResult(contract, null).verdict, 'UNKNOWN', 'non-array result evidence must fail closed');
  let resultGetterInvoked = false;
  const getterObservation = {};
  Object.defineProperty(getterObservation, 'predicateRefId', { enumerable: true, get() { resultGetterInvoked = true; return 'result.purchase.complete'; } });
  assert.equal(verifyGoalResult(contract, [getterObservation]).verdict, 'UNKNOWN');
  assert.equal(resultGetterInvoked, false);
  const complete = [
    { predicateRefId: 'result.item.owner', verdict: 'TRUE', source: 'authoritative_readback', evidenceRef: 'readback:item-owner:v2' },
    { predicateRefId: 'result.payment.ledger', verdict: 'TRUE', source: 'authoritative_readback', evidenceRef: 'readback:ledger:v2' },
    { predicateRefId: 'result.purchase.complete', verdict: 'TRUE', source: 'authoritative_readback', evidenceRef: 'readback:aggregate:v2' },
    { predicateRefId: 'result.purchase.complete', verdict: 'TRUE', source: 'domain_event', evidenceRef: 'event:purchase-completed' },
  ];
  const unresolvedFailureState = verifyGoalResult(contract, complete);
  assert.equal(unresolvedFailureState.verdict, 'UNKNOWN', 'a positive success predicate cannot outrun an unresolved failure predicate');
  const completeWithNoFailure = [...complete, { predicateRefId: 'result.purchase.failed', verdict: 'FALSE', source: 'authoritative_readback', evidenceRef: 'readback:no-failure' }];
  const verified = verifyGoalResult(contract, completeWithNoFailure);
  assert.equal(verified.verdict, 'TRUE');
  assert.equal(verified.classification, 'SUCCESS');
  const noOwnerReadback = verifyGoalResult(contract, completeWithNoFailure.filter(row => row.predicateRefId !== 'result.item.owner'));
  assert.equal(noOwnerReadback.verdict, 'UNKNOWN');
  assert.ok(noOwnerReadback.missingEvidenceIds.includes('ev-owner'));
  const aiTextOnly = verifyGoalResult(contract, complete.map(row => ({ ...row, source: 'ai_text' })));
  assert.equal(aiTextOnly.verdict, 'UNKNOWN');
  const contradictory = verifyGoalResult(contract, [...completeWithNoFailure, { ...complete[0], verdict: 'FALSE', evidenceRef: 'readback:contradiction' }]);
  assert.equal(contradictory.verdict, 'CONFLICT');

  const successButFailureUnknown = verifyGoalResult(contract, complete);
  assert.equal(successButFailureUnknown.verdict, 'UNKNOWN', 'success cannot be declared while failure outcome is unresolved');
  const noFailure = completeWithNoFailure;
  const exclusiveSuccess = verifyGoalResult(contract, noFailure);
  assert.equal(exclusiveSuccess.verdict, 'TRUE');
  assert.equal(exclusiveSuccess.classification, 'SUCCESS');
  const simultaneousSuccessFailure = verifyGoalResult(contract, [
    ...noFailure,
    { predicateRefId: 'result.purchase.failed', verdict: 'TRUE', source: 'authoritative_readback', evidenceRef: 'readback:failure' },
    { predicateRefId: 'result.purchase.failed', verdict: 'TRUE', source: 'domain_event', evidenceRef: 'event:failure' },
  ]);
  assert.equal(simultaneousSuccessFailure.verdict, 'CONFLICT', 'success and failure cannot both be TRUE');

  const partialContract = makeContract({ result: {
    ...contract.result,
    partialSuccessPredicate: { id: 'result.purchase.partial', description: '商品已预留但尚未完成所有权转移。' },
    completionEvidence: [
      ...contract.result.completionEvidence,
      { evidenceId: 'ev-partial', predicateRefId: 'result.purchase.partial', source: 'domain_event', outcome: 'partial_success', required: true },
    ],
  } });
  assert.equal(validateGoalContract(partialContract).verdict, 'TRUE');
  const partial = verifyGoalResult(partialContract, [
    { predicateRefId: 'result.purchase.complete', verdict: 'FALSE', source: 'authoritative_readback', evidenceRef: 'readback:not-complete' },
    { predicateRefId: 'result.purchase.failed', verdict: 'FALSE', source: 'authoritative_readback', evidenceRef: 'readback:not-failed' },
    { predicateRefId: 'result.purchase.partial', verdict: 'TRUE', source: 'domain_event', evidenceRef: 'event:reservation' },
  ]);
  assert.equal(partial.verdict, 'TRUE');
  assert.equal(partial.classification, 'PARTIAL_SUCCESS');

  const failure = verifyGoalResult(contract, [
    { predicateRefId: 'result.purchase.complete', verdict: 'FALSE', source: 'authoritative_readback', evidenceRef: 'readback:not-complete' },
    { predicateRefId: 'result.purchase.failed', verdict: 'TRUE', source: 'authoritative_readback', evidenceRef: 'readback:failed' },
    { predicateRefId: 'result.purchase.failed', verdict: 'TRUE', source: 'domain_event', evidenceRef: 'event:failed' },
  ]);
  assert.equal(failure.verdict, 'TRUE');
  assert.equal(failure.classification, 'FAILURE');
}

// 10. Existing profession.hire is mapped to the same four elements without touching its runtime path.
{
  const hire = createProfessionHireGoalContract({
    goalId: 'goal_hire_001', contractId: 'contract_hire_001', characterId: 'char_employee_0001',
    factionId: 'faction_employer_0001', jobOpeningId: 'opening_0001', skillId: 'skill_0001',
    positionName: '丹药与药理师', description: '负责药材与丹药研究', annualSalary: 12000,
    positionTier: 3, requiredSkillCategory: 'cultivation_profession', requiredSkillSubCategory: '药剂研发',
    oneMonthPayrollCommitment: 1000,
  });
  assert.equal(validateGoalContract(hire).verdict, 'TRUE');
  assert.equal(hire.intent.goalType, 'profession.hire');
  assert.equal(hire.path.steps.filter(step => step.kind === 'command').length, 1);
  assert.equal(hire.path.steps.find(step => step.kind === 'command').commandType, 'profession.hire');
  assert.equal(hire.conditions.resourceRequirements[0].minimumAmount, 1000);
  assert.equal(hire.conditions.permissionRequirements.length, 0, 'Do not invent a separate permission check absent from current hire flow');
  assert.ok(hire.result.expectedFacts.some(row => row.id === 'hire.result.profession-active'));
  assert.ok(hire.result.completionEvidence.some(row => row.evidenceId === 'hire.evidence.profession-readback' && row.required));
  assert.equal(PROFESSION_HIRE_GOAL_MAPPING_EVIDENCE.productionIntegration, 'NONE');
  assert.equal(PROFESSION_HIRE_GOAL_MAPPING_EVIDENCE.storeReads, false);
  assert.equal(PROFESSION_HIRE_GOAL_MAPPING_EVIDENCE.storeWrites, false);
  assert.equal(PROFESSION_HIRE_GOAL_MAPPING_EVIDENCE.currentCodeEvidence.independentProfessionReadbackAfterMutation, 'NOT_ESTABLISHED');
}

// 11. Static source guards: mapping is a pure fixture and protected game flows remain untouched.
{
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const factionScreen = read('components/FactionScreen.tsx');
  const professionalService = read('services/professionalService.ts');
  const authoritativeMutation = read('services/authoritativeMutation.ts');
  const actionHandler = read('services/actionHandler.ts');
  const npcRules = read('domain/npcAgentRules.ts');
  const types = read('types.ts');
  const journalStore = read('stores/useJournalStore.ts');
  const lcseEntry = read('services/lcse/professionHireEntry.ts');
  const hireAdapter = read('domain/lcse/professionHireAdapter.ts');
  assert.match(factionScreen, /hireCharacterViaLcse\(/);
  assert.match(professionalService, /commandType:\s*'profession\.hire'/);
  assert.match(professionalService, /beforeExecute:\s*async\s*\(\)/);
  assert.match(professionalService, /memberCharacterIds/);
  assert.match(professionalService, /enrollments/);
  assert.match(professionalService, /committedOpening\.openingsRemaining/);
  assert.match(professionalService, /_internal_updateCharacter\(employee\.characterId/);
  assert.match(authoritativeMutation, /runTransactionLifecycle/);
  assert.match(authoritativeMutation, /gameCommandExecutor\.execute/);
  assert.match(actionHandler, /These are plans only/);
  assert.match(npcRules, /currentIntent/);
  assert.match(types, /export interface Goal\s*\{\s*id:\s*string;\s*description:\s*string;/);
  assert.match(journalStore, /setGoalsAndRumors/);
  assert.match(lcseEntry, /executeLcseOperation/);
  assert.match(hireAdapter, /hireCharacterToFaction/);
  assert.match(hireAdapter, /createProfessionHireEventTaskDraft/);
  assert.match(hireAdapter, /createProfessionHireTransitionSpecification/);
  assert.match(factionScreen, /hireCharacterViaLcse/);
}

console.log('V20.62 V297 GoalContract four-element, revision, evidence, DAG and profession.hire mapping compatibility tests passed');
