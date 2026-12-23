import {
  evaluateGoalConditions,
  verifyGoalResult,
  type GoalConditionEvidence,
  type GoalResultObservation,
  type GoalVerdict,
} from '../../domain/goalContract';
import {
  transitionEventTask,
  type EventTaskAction,
  type EventTaskTransitionRecord,
} from '../../domain/eventTask';
import {
  validatePreparedLcseOperation,
  type LcseExecutionReceipt,
  type LcseIndependentCheck,
  type LcsePreparedOperation,
  type LcseReadbackReport,
} from '../../domain/lcseRuntime';
import { defaultLcsePermitGate } from '../../domain/lcse/permitGate';
import type { LcseDomainAdapter, LcseOperationRequest } from '../../domain/lcse/adapter';
import { getLcseDomainAdapter } from '../../domain/lcse/adapterRegistry';
import { canonicalizeLcseJson, fingerprintLcseJson } from '../../domain/lcseRuntime';
import type { LcseOperationRun, LcseRunPhase } from '../../domain/lcse/persistence';
import { validateLcseOperationRun } from '../../domain/lcse/persistence';
import { useLcseRuntimeStore } from '../../stores/useLcseRuntimeStore';
import { flushPendingStorageWrites } from '../persistentStorage';
import { validateCommittedReadback } from '../../domain/lcse/readback';

export interface LcseKernelExecutionInput {
  operationType: string;
  idempotencyKey: string;
  principalId: string;
  activePrincipalId: string;
  principalKind: 'PLAYER' | 'NPC' | 'SYSTEM';
  actorId: string;
  input: Record<string, unknown>;
}

export interface LcseKernelExecutionResult {
  run: LcseOperationRun;
  idempotentReplay: boolean;
}

function nowWorldTime(prepared: LcsePreparedOperation): number { return prepared.snapshot.worldTime; }
function makeId(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}:${random}`;
}
function goalObservationSource(source: string): GoalResultObservation['source'] {
  switch (source) {
    case 'DOMAIN_EVENT': return 'domain_event';
    case 'TRANSACTION_RECEIPT': return 'transaction_receipt';
    default: return 'authoritative_readback';
  }
}
function terminalTaskContext(run: LcseOperationRun) {
  return { goalContract: run.goalContract, eventTasks: run.eventTaskRegistry }; 
}

function appendTaskTransition(run: LcseOperationRun, action: EventTaskAction, evidenceRefs: readonly string[], reasonCode: string): void {
  const worldTime = run.snapshot?.worldTime ?? run.eventTask.updatedAtWorldTime;
  const sequence = run.eventTaskHistory.length;
  const result = transitionEventTask(run.eventTask, {
    transitionId: `${run.eventTask.eventId}:lcse:${sequence}:${action.type}`,
    idempotencyKey: `${run.eventTask.eventId}:lcse:${sequence}:${action.type}:v1`,
    occurredAtWorldTime: worldTime,
    actorRef: run.actorId,
    reasonCode,
    evidenceRefs,
    action,
  }, run.eventTaskHistory, terminalTaskContext(run));
  run.eventTask = result.task;
  run.eventTaskRegistry = run.eventTaskRegistry.map(task => task.eventId === result.task.eventId ? structuredClone(result.task) : task);
  run.eventTaskHistory = [...run.eventTaskHistory, result.transition];
}

function updateRun(run: LcseOperationRun, phase: LcseRunPhase, now = Date.now()): LcseOperationRun {
  run.phase = phase;
  run.updatedAt = now;
  const report = validateLcseOperationRun(run);
  if (!report.valid) throw new Error(`LCSE 运行状态更新失败：${report.issues.join(', ')}`);
  useLcseRuntimeStore.getState().upsertRun(run);
  return run;
}

async function persistRun(run: LcseOperationRun): Promise<void> {
  useLcseRuntimeStore.getState().upsertRun(run);
  await flushPendingStorageWrites();
}

function makeFailureObservations(run: LcseOperationRun, receipt: LcseExecutionReceipt, verdict: GoalVerdict): GoalResultObservation[] {
  return [
    { predicateRefId: run.goalContract.result.successPredicate.id, verdict: 'FALSE', source: 'transaction_receipt', evidenceRef: receipt.receiptId },
    ...(run.goalContract.result.partialSuccessPredicate ? [{ predicateRefId: run.goalContract.result.partialSuccessPredicate.id, verdict: 'FALSE' as const, source: 'transaction_receipt' as const, evidenceRef: receipt.receiptId }] : []),
    { predicateRefId: run.goalContract.result.failurePredicate.id, verdict: verdict === 'CONFLICT' ? 'CONFLICT' : 'TRUE', source: 'transaction_receipt', evidenceRef: receipt.receiptId },
  ];
}

async function advancePlanStep(
  run: LcseOperationRun,
  adapter: LcseDomainAdapter,
  request: LcseOperationRequest,
  prepared: LcsePreparedOperation,
  stepId: string,
  observedWorldVersion: number,
  evidenceRefs: string[],
  reasonCode: string,
): Promise<void> {
  const steps = run.goalContract.path.steps;
  const index = steps.findIndex(step => step.stepId === stepId);
  if (index < 0 || run.eventTask.currentStepId !== stepId) throw new Error(`LCSE_EVENT_TASK_PLAN_STEP_ORDER_MISMATCH:${stepId}`);
  appendTaskTransition(run, {
    type: 'advance_step', completedStepId: stepId,
    nextStepId: steps[index + 1]?.stepId,
    observedWorldVersion,
  }, evidenceRefs, reasonCode);
  if (run.eventTask.currentState === 'VALIDATING') {
    const continuation = await adapter.revalidateAfterMutation?.(prepared, request, observedWorldVersion);
    if (!continuation || continuation.verdict !== 'TRUE' || !Number.isSafeInteger(continuation.worldVersion)
      || continuation.worldVersion < observedWorldVersion || !Array.isArray(continuation.evidenceRefs) || continuation.evidenceRefs.length === 0) {
      appendTaskTransition(run, { type: 'block', verdict: continuation?.verdict === 'CONFLICT' ? 'CONFLICT' : 'UNKNOWN',
        blockerRefs: [`lcse.post-mutation-revalidation:${stepId}`] }, continuation?.evidenceRefs ? [...continuation.evidenceRefs] : evidenceRefs,
      'lcse.post-mutation-revalidation.blocked');
      throw new Error('LCSE_POST_MUTATION_REVALIDATION_NOT_TRUE');
    }
    appendTaskTransition(run, { type: 'validation_passed', attestation: {
      conditionsVerdict: 'TRUE', dependenciesVerdict: 'TRUE',
      validatedWorldVersion: continuation.worldVersion,
      evidenceRefs: [...continuation.evidenceRefs],
    } }, [...continuation.evidenceRefs], 'lcse.post-mutation-revalidation.passed');
    appendTaskTransition(run, { type: 'start', currentWorldVersion: continuation.worldVersion }, [], 'lcse.post-mutation-revalidation.resume');
  }
}

function asReadbackObservations(report: LcseReadbackReport): GoalResultObservation[] {
  return report.observations.map(row => ({
    predicateRefId: row.predicateRefId,
    verdict: row.verdict,
    source: goalObservationSource(row.sourceKind),
    evidenceRef: row.evidenceId,
  }));
}

function buildSuccessObservations(run: LcseOperationRun, receipt: LcseExecutionReceipt, readback: LcseReadbackReport): GoalResultObservation[] {
  const observations = asReadbackObservations(readback);
  observations.push({ predicateRefId: run.goalContract.result.successPredicate.id, verdict: 'TRUE', source: 'authoritative_readback', evidenceRef: readback.reportId });
  observations.push({ predicateRefId: run.goalContract.result.failurePredicate.id, verdict: 'FALSE', source: 'validated_output', evidenceRef: `lcse-result:${receipt.receiptId}:failure-false` });
  if (run.goalContract.result.partialSuccessPredicate) observations.push({
    predicateRefId: run.goalContract.result.partialSuccessPredicate.id, verdict: 'FALSE', source: 'validated_output', evidenceRef: `lcse-result:${receipt.receiptId}:partial-false`,
  });
  return observations;
}

function ensureIndependentCheck(prepared: LcsePreparedOperation, report: LcseIndependentCheck): void {
  if (!report || report.verdict !== 'TRUE' || report.independentlyReRead !== true
    || report.snapshotId !== prepared.snapshot.snapshotId || report.worldVersion !== prepared.snapshot.worldVersion
    || !Array.isArray(report.checkedPredicateRefs) || report.checkedPredicateRefs.length === 0
    || !Array.isArray(report.evidenceRefs) || report.evidenceRefs.length === 0) {
    throw new Error('LCSE_INDEPENDENT_CHECK_NOT_SATISFIED');
  }
  const required = new Set(prepared.ruleProtocol.rules.map(row => row.predicateRefId));
  const checked = new Set(report.checkedPredicateRefs);
  for (const predicateRef of required) if (!checked.has(predicateRef)) throw new Error(`LCSE_INDEPENDENT_CHECK_MISSING_PREDICATE:${predicateRef}`);
}

function buildInitialRun(
  adapter: LcseDomainAdapter,
  request: LcseOperationRequest,
  fingerprint: string,
  prepared: LcsePreparedOperation,
  taskHistory: EventTaskTransitionRecord[],
  taskRegistry: import('../../domain/eventTask').EventTask[],
): LcseOperationRun {
  return {
    schemaVersion: 1,
    runId: makeId('lcse-run'),
    domainId: adapter.domainId,
    operationType: adapter.operationType,
    adapterVersion: adapter.adapterVersion,
    idempotencyKey: request.idempotencyKey,
    requestFingerprint: fingerprint,
    principalId: request.principalId,
    activePrincipalId: request.activePrincipalId,
    principalKind: request.principalKind,
    actorId: request.actorId,
    requestInput: structuredClone(request.input),
    phase: 'PREPARED',
    goalContract: structuredClone(prepared.goalContract),
    eventTask: structuredClone(prepared.eventTask),
    eventTaskRegistry: structuredClone(taskRegistry),
    eventTaskHistory: structuredClone(taskHistory),
    transitionSpecification: structuredClone(prepared.transitionSpecification),
    snapshot: structuredClone(prepared.snapshot),
    ruleProtocol: structuredClone(prepared.ruleProtocol),
    evidenceGraph: structuredClone(prepared.evidenceGraph),
    sirProgram: structuredClone(prepared.sirProgram),
    authorization: structuredClone(prepared.authorization),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

/**
 * Cross-domain orchestration boundary. Domain adapters may read authoritative
 * stores and invoke existing GameCommand services, but the kernel alone controls
 * validation order, one-shot permits, durable run phases, task transitions and
 * post-commit result classification.
 */
export async function executeLcseOperation(input: LcseKernelExecutionInput): Promise<LcseKernelExecutionResult> {
  const adapter = getLcseDomainAdapter(input.operationType);
  if (!adapter) throw new Error(`LCSE_ADAPTER_NOT_REGISTERED:${input.operationType}`);
  if (!input.idempotencyKey?.trim() || !input.principalId?.trim() || !input.activePrincipalId?.trim()
    || !input.actorId?.trim() || (input.principalKind === 'PLAYER' && input.principalId !== input.activePrincipalId)
    || !['PLAYER', 'NPC', 'SYSTEM'].includes(input.principalKind)
    || !input.input || typeof input.input !== 'object' || Array.isArray(input.input)) throw new Error('LCSE_REQUEST_INVALID_OR_PRINCIPAL_NOT_ACTIVE');
  const requestedAt = Date.now();
  const request: LcseOperationRequest = { ...structuredClone(input), requestedAt };
  const requestIdentity = { operationType: input.operationType, idempotencyKey: input.idempotencyKey,
    principalId: input.principalId, activePrincipalId: input.activePrincipalId, principalKind: input.principalKind,
    actorId: input.actorId, input: input.input };
  const canonicalRequestIdentity = canonicalizeLcseJson(requestIdentity);
  const fingerprint = fingerprintLcseJson(requestIdentity);
  const previous = useLcseRuntimeStore.getState().getRunByIdempotency(input.operationType, input.idempotencyKey);
  if (previous) {
    const previousIdentity = canonicalizeLcseJson({ operationType: previous.operationType, idempotencyKey: previous.idempotencyKey,
      principalId: previous.principalId, activePrincipalId: previous.activePrincipalId, principalKind: previous.principalKind,
      actorId: previous.actorId, input: previous.requestInput });
    if (previous.requestFingerprint !== fingerprint || previousIdentity !== canonicalRequestIdentity) {
      throw new Error('LCSE_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_INPUT');
    }
    if (previous.phase === 'VERIFIED_COMMITTED' || previous.phase === 'REJECTED' || previous.phase === 'ROLLED_BACK') {
      return { run: previous, idempotentReplay: true };
    }
    throw new Error(`LCSE_PRIOR_RUN_REQUIRES_RECONCILIATION:${previous.phase}`);
  }
  const scope = adapter.getOperationScope(input.input, input.actorId);
  if (typeof scope !== 'string' || !scope.trim()) throw new Error('LCSE_OPERATION_SCOPE_INVALID');
  const unresolved = useLcseRuntimeStore.getState().runs.find(run => run.operationType === input.operationType
    && !['VERIFIED_COMMITTED', 'REJECTED', 'ROLLED_BACK'].includes(run.phase)
    && adapter.getOperationScope(run.requestInput, run.actorId) === scope);
  if (unresolved) throw new Error(`LCSE_OPERATION_SCOPE_REQUIRES_RECONCILIATION:${unresolved.runId}:${unresolved.phase}`);

  const contracts = await adapter.createContracts(request);
  if (contracts.goalContract.status !== 'validated') throw new Error('LCSE_ADAPTER_MUST_RETURN_VALIDATED_GOAL_CONTRACT');
  if (contracts.eventTaskHistory.length === 0) throw new Error('LCSE_ADAPTER_MUST_RETURN_EVENT_TASK_CREATION_HISTORY');
  const prepared = await adapter.prepare(request, contracts);
  const preparedValidation = validatePreparedLcseOperation(prepared);
  if (!preparedValidation.valid) throw new Error(`LCSE_PREPARED_OPERATION_REJECTED:${preparedValidation.blockers.join(',')}`);
  const taskReport = evaluateGoalConditions(prepared.goalContract, adapterConditionEvidence(prepared));
  if (taskReport.verdict !== 'TRUE') throw new Error(`LCSE_GOAL_CONDITIONS_NOT_TRUE:${taskReport.verdict}`);

  const independent = await adapter.independentCheck(prepared, request);
  ensureIndependentCheck(prepared, independent);
  const permitDecision = defaultLcsePermitGate.issue(prepared, independent);
  if (!permitDecision.allowed || !permitDecision.permit) throw new Error(`LCSE_PERMIT_DENIED:${permitDecision.blockers.join(',')}`);

  const run = buildInitialRun(adapter, request, fingerprint, prepared, contracts.eventTaskHistory, contracts.eventTaskRegistry || [contracts.eventTask]);
  appendTaskTransition(run, { type: 'begin_validation' }, [], 'lcse.validation.begin');
  appendTaskTransition(run, {
    type: 'validation_passed', attestation: {
      conditionsVerdict: 'TRUE', dependenciesVerdict: 'TRUE',
      validatedWorldVersion: prepared.snapshot.worldVersion,
      evidenceRefs: independent.evidenceRefs,
    },
  }, independent.evidenceRefs, 'lcse.validation.passed');
  updateRun(run, 'VALIDATING');
  const consumed = defaultLcsePermitGate.consume(permitDecision.permit, prepared, independent);
  if (!consumed.allowed) throw new Error(`LCSE_PERMIT_CONSUMPTION_DENIED:${consumed.blockers.join(',')}`);
  appendTaskTransition(run, { type: 'start', currentWorldVersion: prepared.snapshot.worldVersion }, [], 'lcse.execution.start');
  updateRun(run, 'AUTHORIZED');
  await persistRun(run);

  try {
    appendTaskTransition(run, {
      type: 'advance_step', completedStepId: run.eventTask.currentStepId!,
      nextStepId: run.goalContract.path.steps[1]?.stepId,
      observedWorldVersion: prepared.snapshot.worldVersion,
    }, independent.evidenceRefs, 'lcse.step.preflight');
    updateRun(run, 'EXECUTING');
    await persistRun(run);

    const receipt = await adapter.execute(prepared, permitDecision.permit, request);
    run.receipt = structuredClone(receipt);
    if (receipt.status === 'REJECTED' || receipt.status === 'ROLLED_BACK') {
      const failureVerdict: GoalVerdict = receipt.status === 'ROLLED_BACK' ? 'FALSE' : 'FALSE';
      const observations = makeFailureObservations(run, receipt, failureVerdict);
      const result = verifyGoalResult(run.goalContract, observations);
      appendTaskTransition(run, { type: 'verify_result', observations }, result.evidenceRefs, 'lcse.execution.failed');
      run.resultVerification = {
        verdict: result.verdict, classification: result.classification,
        missingEvidenceIds: [...result.missingEvidenceIds], contradictoryPredicateRefs: [...result.contradictoryPredicateRefs], evidenceRefs: [...result.evidenceRefs],
      };
      updateRun(run, receipt.status === 'ROLLED_BACK' ? 'ROLLED_BACK' : 'REJECTED');
      await persistRun(run);
      return { run, idempotentReplay: false };
    }
    if (receipt.status !== 'COMMITTED') {
      appendTaskTransition(run, { type: 'block', verdict: 'UNKNOWN', blockerRefs: ['lcse.execution.outcome-unknown'] }, [receipt.receiptId], 'lcse.execution.unknown');
      updateRun(run, 'OUTCOME_UNKNOWN');
      await persistRun(run);
      return { run, idempotentReplay: false };
    }

    updateRun(run, 'APPLIED');
    await persistRun(run);
    const commandStep = run.goalContract.path.steps.find(step => step.kind === 'command');
    const commitStep = run.goalContract.path.steps.find(step => step.kind === 'transaction_commit');
    const readbackStep = run.goalContract.path.steps.find(step => step.kind === 'readback');
    if (!commandStep || !commitStep || !readbackStep || run.eventTask.currentStepId !== commandStep.stepId) {
      throw new Error('LCSE_PRIMARY_COMMAND_PLAN_MAPPING_INCOMPLETE');
    }
    await advancePlanStep(run, adapter, request, prepared, commandStep.stepId, receipt.worldVersionAfter,
      receipt.commandEventId ? [receipt.commandEventId] : [receipt.receiptId], 'lcse.step.command.committed');
    await advancePlanStep(run, adapter, request, prepared, commitStep.stepId, receipt.worldVersionAfter,
      [receipt.receiptId], 'lcse.step.transaction-commit.confirmed');
    updateRun(run, 'APPLIED');
    await persistRun(run);

    const readback = await adapter.readback(prepared, receipt, request);
    run.readback = structuredClone(readback);
    const readbackValidation = validateCommittedReadback(readback, run.goalContract, receipt);
    if (readback.goalId !== run.goalContract.goalId || readback.goalVersion !== run.goalContract.goalVersion
      || readback.eventId !== run.eventTask.eventId || readback.snapshotId !== prepared.snapshot.snapshotId
      || readback.operationType !== run.operationType || !readbackValidation.valid || readback.verdict !== 'TRUE') {
      const verdict = readback.verdict === 'CONFLICT' || readbackValidation.verdict === 'CONFLICT' ? 'CONFLICT'
        : readback.verdict === 'FALSE' || readbackValidation.verdict === 'FALSE' ? 'FALSE' : 'UNKNOWN';
      appendTaskTransition(run, { type: 'block', verdict, blockerRefs: readbackValidation.blockers.length ? readbackValidation.blockers : ['lcse.readback.not-verified'] },
        readback.observations.map(row => row.evidenceId), 'lcse.readback.unresolved');
      updateRun(run, verdict === 'CONFLICT' || verdict === 'FALSE' ? 'COMPENSATION_REQUIRED' : 'OUTCOME_UNKNOWN');
      run.failureCode = verdict === 'CONFLICT' || verdict === 'FALSE' ? 'lcse.readback.conflict-or-mismatch' : 'lcse.readback.unresolved';
      run.failureMessage = `提交后权威回读未能完整证明目标结果。${readbackValidation.blockers.join(',')}`;
      await persistRun(run);
      return { run, idempotentReplay: false };
    }
    await advancePlanStep(run, adapter, request, prepared, readbackStep.stepId, readback.worldVersion,
      readback.observations.map(row => row.evidenceId), 'lcse.step.readback.verified');
    appendTaskTransition(run, { type: 'begin_completion' }, [receipt.receiptId], 'lcse.completion.begin');
    const observations = buildSuccessObservations(run, receipt, readback);
    const result = verifyGoalResult(run.goalContract, observations);
    run.resultVerification = {
      verdict: result.verdict, classification: result.classification,
      missingEvidenceIds: [...result.missingEvidenceIds], contradictoryPredicateRefs: [...result.contradictoryPredicateRefs], evidenceRefs: [...result.evidenceRefs],
    };
    if (result.verdict === 'TRUE' && result.classification === 'SUCCESS') {
      appendTaskTransition(run, { type: 'verify_result', observations }, result.evidenceRefs, 'lcse.completion.verified');
      updateRun(run, 'VERIFIED_COMMITTED');
      await persistRun(run);
      return { run, idempotentReplay: false };
    }
    appendTaskTransition(run, { type: 'block', verdict: result.verdict === 'CONFLICT' ? 'CONFLICT' : 'UNKNOWN',
      blockerRefs: result.missingEvidenceIds.length ? [...result.missingEvidenceIds] : ['lcse.result-contract.not-verified'] },
      result.evidenceRefs, 'lcse.result-contract.unresolved');
    updateRun(run, result.verdict === 'CONFLICT' ? 'COMPENSATION_REQUIRED' : 'OUTCOME_UNKNOWN');
    await persistRun(run);
    return { run, idempotentReplay: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // A thrown error after permit issuance is not proof that no world mutation happened.
    // Keep a durable unresolved record; only adapter-level command/journal reconciliation
    // may later classify it as rejected or rolled back.
    if (!['EXECUTING', 'APPLIED'].includes(run.phase)) run.phase = 'OUTCOME_UNKNOWN';
    else run.phase = 'OUTCOME_UNKNOWN';
    run.failureCode = 'lcse.kernel.unexpected-execution-error';
    run.failureMessage = message.slice(0, 1000);
    run.updatedAt = Date.now();
    useLcseRuntimeStore.getState().upsertRun(run);
    await flushPendingStorageWrites();
    throw new Error(`LCSE 操作结果未知，已冻结自动重试并保留恢复记录：${message}`);
  }
}

function adapterConditionEvidence(prepared: LcsePreparedOperation): GoalConditionEvidence[] {
  return prepared.evidenceGraph.nodes.filter(row => row.resolvesPredicate).map(row => ({
    predicateRefId: row.predicateRefId,
    verdict: row.verdict,
    evidenceRef: row.evidenceId,
    source: row.sourceKind === 'AUTHORITATIVE_READBACK' || row.sourceKind === 'AUTHORITATIVE_STORE' ? 'authoritative_snapshot'
      : row.sourceKind === 'DOMAIN_EVENT' ? 'domain_event'
      : row.sourceKind === 'TRANSACTION_RECEIPT' ? 'domain_event'
      : row.sourceKind === 'RULE_EVALUATOR' ? 'rule_engine' : 'authoritative_snapshot',
  }));
}

export async function reconcileLcseRuntimeRuns(): Promise<void> {
  const { listLcseAdapterDescriptors, getLcseDomainAdapter } = await import('../../domain/lcse/adapterRegistry');
  const adapters = new Map<string, LcseDomainAdapter>();
  for (const descriptor of listLcseAdapterDescriptors()) {
    const adapter = getLcseDomainAdapter(descriptor.operationType);
    if (adapter) adapters.set(adapter.operationType, adapter);
  }
  const store = useLcseRuntimeStore.getState();
  for (const original of [...store.runs]) {
    if (!['AUTHORIZED', 'EXECUTING', 'APPLIED', 'OUTCOME_UNKNOWN', 'COMPENSATION_REQUIRED'].includes(original.phase)) continue;
    const adapter = adapters.get(original.operationType);
    if (!adapter?.recoverOutcome) {
      store.upsertRun({ ...original, phase: 'OUTCOME_UNKNOWN', recoveryNote: '适配器未提供只读执行结果与业务回读恢复；禁止自动重放。', updatedAt: Date.now() });
      continue;
    }
    let recovered: { receipt: LcseExecutionReceipt; readback?: LcseReadbackReport } | null = null;
    try { recovered = await adapter.recoverOutcome(original); } catch { recovered = null; }
    if (!recovered) {
      store.upsertRun({ ...original, phase: 'OUTCOME_UNKNOWN', recoveryNote: '只读恢复未能找到可核实的执行收据；保持冻结，不自动重放命令。', updatedAt: Date.now() });
      continue;
    }
    const run = structuredClone(original);
    run.receipt = structuredClone(recovered.receipt);
    if (recovered.receipt.status === 'REJECTED' || recovered.receipt.status === 'ROLLED_BACK') {
      const observations = makeFailureObservations(run, recovered.receipt, 'FALSE');
      const result = verifyGoalResult(run.goalContract, observations);
      try {
        appendTaskTransition(run, { type: 'verify_result', observations }, result.evidenceRefs, 'lcse.recovery.failure-confirmed');
        run.resultVerification = { verdict: result.verdict, classification: result.classification,
          missingEvidenceIds: [...result.missingEvidenceIds], contradictoryPredicateRefs: [...result.contradictoryPredicateRefs], evidenceRefs: [...result.evidenceRefs] };
      } catch (error) {
        run.recoveryNote = error instanceof Error ? error.message.slice(0, 1000) : 'LCSE_FAILURE_RECOVERY_CLASSIFICATION_FAILED';
      }
      run.phase = recovered.receipt.status === 'ROLLED_BACK' ? 'ROLLED_BACK' : 'REJECTED';
      run.recoveryNote ||= '通过权威命令日志只读确认原操作未提交或已回滚；未重放命令。';
      run.updatedAt = Date.now();
      store.upsertRun(run);
      continue;
    }
    if (recovered.receipt.status !== 'COMMITTED' || !recovered.readback || !run.snapshot) {
      run.phase = 'OUTCOME_UNKNOWN';
      run.recoveryNote = '恢复结果缺少已提交收据、快照或独立业务回读；不自动重放。';
      run.updatedAt = Date.now();
      store.upsertRun(run);
      continue;
    }
    const report = recovered.readback;
    const readbackValidation = validateCommittedReadback(report, run.goalContract, recovered.receipt);
    if (!readbackValidation.valid || report.verdict !== 'TRUE' || report.eventId !== run.eventTask.eventId
      || report.snapshotId !== run.snapshot.snapshotId || report.operationType !== run.operationType) {
      run.readback = structuredClone(report);
      run.phase = readbackValidation.verdict === 'FALSE' || readbackValidation.verdict === 'CONFLICT' ? 'COMPENSATION_REQUIRED' : 'OUTCOME_UNKNOWN';
      run.failureCode = 'lcse.recovery.readback-not-verified';
      run.recoveryNote = `已确认命令提交，但提交后权威回读未能完整证明结果：${readbackValidation.blockers.join(',')}`;
      run.updatedAt = Date.now();
      store.upsertRun(run);
      continue;
    }

    try {
      run.readback = structuredClone(report);
      const taskState = run.eventTask.currentState;
      if (taskState === 'BLOCKED' || taskState === 'SUSPENDED') {
        appendTaskTransition(run, { type: 'resume' }, [recovered.receipt.receiptId], 'lcse.recovery.resume-for-readback');
      } else if (taskState === 'READY') {
        appendTaskTransition(run, { type: 'start', currentWorldVersion: report.worldVersion }, [recovered.receipt.receiptId], 'lcse.recovery.start-for-readback');
      } else if (!['RUNNING', 'VALIDATING'].includes(taskState)) {
        throw new Error(`LCSE_RECOVERY_EVENT_TASK_STATE_UNSUPPORTED:${taskState}`);
      }
      if (run.eventTask.currentState === 'VALIDATING') {
        appendTaskTransition(run, { type: 'validation_passed', attestation: {
          conditionsVerdict: 'TRUE', dependenciesVerdict: 'TRUE', validatedWorldVersion: report.worldVersion,
          evidenceRefs: report.observations.map(row => row.evidenceId),
        } }, report.observations.map(row => row.evidenceId), 'lcse.recovery.validation-passed');
        appendTaskTransition(run, { type: 'start', currentWorldVersion: report.worldVersion }, [recovered.receipt.receiptId], 'lcse.recovery.resume-execution');
      }

      const commandStep = run.goalContract.path.steps.find(step => step.kind === 'command');
      const commitStep = run.goalContract.path.steps.find(step => step.kind === 'transaction_commit');
      const readbackStep = run.goalContract.path.steps.find(step => step.kind === 'readback');
      if (!commandStep || !commitStep || !readbackStep) throw new Error('LCSE_RECOVERY_PLAN_STEPS_MISSING');
      if (run.eventTask.currentStepId === commandStep.stepId) {
        await advancePlanStep(run, adapter, {
          operationType: run.operationType, idempotencyKey: run.idempotencyKey, principalId: run.principalId,
          activePrincipalId: run.activePrincipalId, principalKind: run.principalKind, actorId: run.actorId,
          input: structuredClone(run.requestInput), requestedAt: run.createdAt,
        }, {
          goalContract: run.goalContract, eventTask: run.eventTask, transitionSpecification: run.transitionSpecification,
          snapshot: run.snapshot, ruleProtocol: run.ruleProtocol!, evidenceGraph: run.evidenceGraph!, sirProgram: run.sirProgram!, authorization: run.authorization!,
        }, commandStep.stepId, recovered.receipt.worldVersionAfter,
        recovered.receipt.commandEventId ? [recovered.receipt.commandEventId] : [recovered.receipt.receiptId], 'lcse.recovery.command-confirmed');
      }
      if (run.eventTask.currentStepId === commitStep.stepId) {
        await advancePlanStep(run, adapter, {
          operationType: run.operationType, idempotencyKey: run.idempotencyKey, principalId: run.principalId,
          activePrincipalId: run.activePrincipalId, principalKind: run.principalKind, actorId: run.actorId,
          input: structuredClone(run.requestInput), requestedAt: run.createdAt,
        }, {
          goalContract: run.goalContract, eventTask: run.eventTask, transitionSpecification: run.transitionSpecification,
          snapshot: run.snapshot, ruleProtocol: run.ruleProtocol!, evidenceGraph: run.evidenceGraph!, sirProgram: run.sirProgram!, authorization: run.authorization!,
        }, commitStep.stepId, recovered.receipt.worldVersionAfter, [recovered.receipt.receiptId], 'lcse.recovery.commit-confirmed');
      }
      if (run.eventTask.currentStepId === readbackStep.stepId) {
        await advancePlanStep(run, adapter, {
          operationType: run.operationType, idempotencyKey: run.idempotencyKey, principalId: run.principalId,
          activePrincipalId: run.activePrincipalId, principalKind: run.principalKind, actorId: run.actorId,
          input: structuredClone(run.requestInput), requestedAt: run.createdAt,
        }, {
          goalContract: run.goalContract, eventTask: run.eventTask, transitionSpecification: run.transitionSpecification,
          snapshot: run.snapshot, ruleProtocol: run.ruleProtocol!, evidenceGraph: run.evidenceGraph!, sirProgram: run.sirProgram!, authorization: run.authorization!,
        }, readbackStep.stepId, report.worldVersion, report.observations.map(row => row.evidenceId), 'lcse.recovery.readback-confirmed');
      }
      if (run.eventTask.currentState !== 'COMPLETING') appendTaskTransition(run, { type: 'begin_completion' }, [recovered.receipt.receiptId], 'lcse.recovery.completion-begin');
      const result = verifyGoalResult(run.goalContract, buildSuccessObservations(run, recovered.receipt, report));
      run.resultVerification = { verdict: result.verdict, classification: result.classification,
        missingEvidenceIds: [...result.missingEvidenceIds], contradictoryPredicateRefs: [...result.contradictoryPredicateRefs], evidenceRefs: [...result.evidenceRefs] };
      if (result.verdict === 'TRUE' && result.classification === 'SUCCESS') {
        appendTaskTransition(run, { type: 'verify_result', observations: buildSuccessObservations(run, recovered.receipt, report) }, result.evidenceRefs, 'lcse.recovery.verified');
        run.phase = 'VERIFIED_COMMITTED';
        run.recoveryNote = '重启后通过只读权威收据与提交后业务回读完成结果验收；未重放命令。';
      } else {
        run.phase = result.verdict === 'CONFLICT' ? 'COMPENSATION_REQUIRED' : 'OUTCOME_UNKNOWN';
        run.recoveryNote = `恢复回读已完成，但 ResultContract 尚未通过：${result.missingEvidenceIds.join(',')}`;
      }
      run.updatedAt = Date.now();
      const validation = validateLcseOperationRun(run);
      if (!validation.valid) throw new Error(`LCSE_RECOVERY_RUN_INVALID:${validation.issues.join(',')}`);
      store.upsertRun(run);
    } catch (error) {
      store.upsertRun({ ...run, phase: 'OUTCOME_UNKNOWN', recoveryNote: error instanceof Error ? error.message.slice(0, 1000) : 'LCSE_RECOVERY_FAILED', updatedAt: Date.now() });
    }
  }
  await flushPendingStorageWrites();
}
