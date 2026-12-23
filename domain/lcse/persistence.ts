import type { GoalContract, GoalVerdict } from '../goalContract';
import { validateGoalContract } from '../goalContract';
import type { EventTask, EventTaskTransitionRecord } from '../eventTask';
import { validateEventTask, validateEventTaskTransitionHistory, validateEventTaskRegistry } from '../eventTask';
import type { TransitionSpecification } from '../transitionSpecification';
import { validateTransitionSpecification } from '../transitionSpecification';
import type {
  CanonicalStructureSnapshot,
  EvidenceGraph,
  LcseAuthorizationRequest,
  GameSIRProgram,
  LcseExecutionReceipt,
  LcseReadbackReport,
  RuleProtocol,
} from '../lcseRuntime';
import {
  GAME_LCSE_RUNTIME_SCHEMA_VERSION,
  isPlainJsonValue,
  validateCanonicalStructureSnapshot,
  validateEvidenceGraph,
  validateGameSIRProgram,
  validateRuleProtocol,
} from '../lcseRuntime';

export const LCSE_RUNTIME_STORAGE_KEY = 'visualNovelLcseRuntime_v1';
export const LCSE_RUNTIME_PERSIST_VERSION = 3;
export const LCSE_RUNTIME_MAX_RUNS = 500;

export type LcseRunPhase =
  | 'PREPARED'
  | 'VALIDATING'
  | 'AUTHORIZED'
  | 'EXECUTING'
  | 'APPLIED'
  | 'VERIFIED_COMMITTED'
  | 'REJECTED'
  | 'ROLLED_BACK'
  | 'OUTCOME_UNKNOWN'
  | 'COMPENSATION_REQUIRED';

export interface LcseOperationRun {
  schemaVersion: 1;
  runId: string;
  domainId: string;
  operationType: string;
  adapterVersion: string;
  idempotencyKey: string;
  requestFingerprint: string;
  principalId: string;
  activePrincipalId: string;
  principalKind: 'PLAYER' | 'NPC' | 'SYSTEM';
  actorId: string;
  requestInput: Record<string, unknown>;
  phase: LcseRunPhase;
  goalContract: GoalContract;
  eventTask: EventTask;
  eventTaskRegistry: EventTask[];
  eventTaskHistory: EventTaskTransitionRecord[];
  transitionSpecification: TransitionSpecification;
  snapshot?: CanonicalStructureSnapshot;
  ruleProtocol?: RuleProtocol;
  evidenceGraph?: EvidenceGraph;
  sirProgram?: GameSIRProgram;
  authorization?: LcseAuthorizationRequest;
  receipt?: LcseExecutionReceipt;
  readback?: LcseReadbackReport;
  resultVerification?: {
    verdict: GoalVerdict;
    classification: 'SUCCESS' | 'PARTIAL_SUCCESS' | 'FAILURE' | 'UNRESOLVED' | 'NOT_MET';
    missingEvidenceIds: string[];
    contradictoryPredicateRefs: string[];
    evidenceRefs: string[];
  };
  createdAt: number;
  updatedAt: number;
  failureCode?: string;
  failureMessage?: string;
  recoveryNote?: string;
}

export interface LcseRuntimeSnapshot {
  schemaVersion: typeof GAME_LCSE_RUNTIME_SCHEMA_VERSION;
  runs: LcseOperationRun[];
}

const RUN_PHASES: readonly LcseRunPhase[] = [
  'PREPARED', 'VALIDATING', 'AUTHORIZED', 'EXECUTING', 'APPLIED', 'VERIFIED_COMMITTED',
  'REJECTED', 'ROLLED_BACK', 'OUTCOME_UNKNOWN', 'COMPENSATION_REQUIRED',
];
const RESULT_CLASSIFICATIONS = ['SUCCESS', 'PARTIAL_SUCCESS', 'FAILURE', 'UNRESOLVED', 'NOT_MET'] as const;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:_-]{0,255}$/;

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isId(value: unknown): value is string { return typeof value === 'string' && ID.test(value); }
function isVersion(value: unknown): value is number { return Number.isSafeInteger(value) && Number(value) >= 0; }
function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const allowed = new Set(keys);
  return Object.keys(value).every(key => allowed.has(key));
}

function validateReceipt(value: unknown): boolean {
  return isRecord(value) && hasOnlyKeys(value, [
    'receiptId', 'operationType', 'commandId', 'commandEventId', 'transactionId', 'status',
    'worldVersionBefore', 'worldVersionAfter', 'occurredAt', 'idempotentReplay', 'source',
  ]) && isId(value.receiptId) && isId(value.operationType) && isId(value.commandId)
    && (value.commandEventId === '' || isId(value.commandEventId))
    && (value.transactionId === null || isId(value.transactionId))
    && ['COMMITTED', 'ROLLED_BACK', 'OUTCOME_UNKNOWN', 'REJECTED'].includes(value.status)
    && isVersion(value.worldVersionBefore) && isVersion(value.worldVersionAfter)
    && Number.isFinite(value.occurredAt) && Number(value.occurredAt) >= 0
    && typeof value.idempotentReplay === 'boolean' && value.source === 'GAME_DOMAIN_EXECUTOR';
}

function validateReadback(value: unknown): boolean {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'reportId', 'operationType', 'goalId', 'goalVersion', 'eventId', 'snapshotId', 'receiptId', 'commandEventId', 'transactionId', 'readAt', 'worldVersion',
    'observations', 'verdict', 'unresolvedPredicateRefs', 'contradictoryPredicateRefs',
  ])) return false;
  if (!isId(value.reportId) || !isId(value.operationType) || !isId(value.goalId) || !isVersion(value.goalVersion)
    || !isId(value.eventId) || !isId(value.snapshotId) || !isId(value.receiptId) || !isId(value.commandEventId)
    || !(value.transactionId === null || isId(value.transactionId)) || !Number.isFinite(value.readAt) || Number(value.readAt) < 0
    || !isVersion(value.worldVersion) || !Array.isArray(value.observations) || value.observations.length > 4096
    || !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(value.verdict)
    || !Array.isArray(value.unresolvedPredicateRefs) || !value.unresolvedPredicateRefs.every(isId)
    || !Array.isArray(value.contradictoryPredicateRefs) || !value.contradictoryPredicateRefs.every(isId)) return false;
  return value.observations.every((row: unknown) => isRecord(row)
    && hasOnlyKeys(row, ['predicateRefId', 'verdict', 'evidenceId', 'sourceKind', 'sourceRef', 'sourceVersion', 'scope', 'owner'])
    && isId(row.predicateRefId) && ['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(row.verdict)
    && isId(row.evidenceId) && ['AUTHORITATIVE_READBACK', 'DOMAIN_EVENT', 'TRANSACTION_RECEIPT'].includes(row.sourceKind)
    && isId(row.sourceRef) && typeof row.sourceVersion === 'string' && !!row.sourceVersion.trim()
    && typeof row.scope === 'string' && !!row.scope.trim() && isId(row.owner));
}

export function validateLcseOperationRun(value: unknown): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  const keys = [
    'schemaVersion', 'runId', 'domainId', 'operationType', 'adapterVersion', 'idempotencyKey', 'requestFingerprint',
    'principalId', 'activePrincipalId', 'principalKind', 'actorId', 'requestInput', 'phase', 'goalContract', 'eventTask', 'eventTaskRegistry', 'eventTaskHistory', 'transitionSpecification',
    'snapshot', 'ruleProtocol', 'evidenceGraph', 'sirProgram', 'authorization', 'receipt', 'readback', 'resultVerification',
    'createdAt', 'updatedAt', 'failureCode', 'failureMessage', 'recoveryNote',
  ];
  if (!isPlainJsonValue(value) || !isRecord(value) || !hasOnlyKeys(value, keys)) {
    return { valid: false, issues: ['LCSE_RUN_NOT_PLAIN_JSON_OR_UNKNOWN_FIELDS'] };
  }
  if (value.schemaVersion !== 1 || !isId(value.runId) || !isId(value.domainId) || !isId(value.operationType)
    || typeof value.adapterVersion !== 'string' || !value.adapterVersion.trim() || !isId(value.idempotencyKey)
    || typeof value.requestFingerprint !== 'string' || !value.requestFingerprint.startsWith('fnv1a32:')
    || !isId(value.principalId) || !isId(value.activePrincipalId) || !['PLAYER', 'NPC', 'SYSTEM'].includes(value.principalKind) || !isId(value.actorId) || !isRecord(value.requestInput)
    || !RUN_PHASES.includes(value.phase) || !Number.isFinite(value.createdAt) || !Number.isFinite(value.updatedAt)
    || Number(value.createdAt) < 0 || Number(value.updatedAt) < value.createdAt) issues.push('LCSE_RUN_HEADER_INVALID');
  const goal = validateGoalContract(value.goalContract);
  if (goal.verdict !== 'TRUE') issues.push('LCSE_RUN_GOAL_INVALID');
  const task = validateEventTask(value.eventTask, { goalContract: value.goalContract });
  if (!task.valid) issues.push('LCSE_RUN_EVENT_TASK_INVALID');
  if (!Array.isArray(value.eventTaskRegistry) || !value.eventTaskRegistry.some((row: unknown) => isRecord(row) && row.eventId === value.eventTask?.eventId)
    || !validateEventTaskRegistry(value.eventTaskRegistry).valid) issues.push('LCSE_RUN_EVENT_TASK_REGISTRY_INVALID');
  if (Array.isArray(value.eventTaskRegistry)) {
    const registered = value.eventTaskRegistry.filter((row: unknown) => isRecord(row) && row.eventId === value.eventTask?.eventId);
    if (registered.length !== 1 || JSON.stringify(registered[0]) !== JSON.stringify(value.eventTask)) issues.push('LCSE_RUN_EVENT_TASK_REGISTRY_CURRENT_MISMATCH');
  }
  const history = validateEventTaskTransitionHistory(value.eventTaskHistory, value.eventTask?.eventId);
  if (!history.valid || history.latestEventVersion !== value.eventTask?.eventVersion || history.latestState !== value.eventTask?.currentState) issues.push('LCSE_RUN_EVENT_TASK_HISTORY_INVALID');
  const terminalEventTask = isRecord(value.eventTask) && ['COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(String(value.eventTask.currentState));
  const transition = validateTransitionSpecification(value.transitionSpecification, { goalContract: value.goalContract, eventTask: value.eventTask }, {
    allowHistoricalTerminalEventTaskBinding: terminalEventTask,
  });
  if (!transition.valid) issues.push('LCSE_RUN_TRANSITION_INVALID');
  if (terminalEventTask && isRecord(value.transitionSpecification) && isRecord(value.transitionSpecification.binding)
    && Array.isArray(value.eventTaskHistory)) {
    const boundVersion = value.transitionSpecification.binding.eventVersion;
    const historicalBinding = value.eventTaskHistory.find((record: unknown) => isRecord(record)
      && record.eventVersion === boundVersion && record.eventId === value.eventTask.eventId);
    if (!historicalBinding || ['COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(String(historicalBinding.toState))) {
      issues.push('LCSE_RUN_TRANSITION_HISTORICAL_BINDING_NOT_IN_EVENT_TASK_HISTORY');
    }
  }
  if (value.snapshot !== undefined && !validateCanonicalStructureSnapshot(value.snapshot).valid) issues.push('LCSE_RUN_SNAPSHOT_INVALID');
  if (value.ruleProtocol !== undefined && !validateRuleProtocol(value.ruleProtocol).valid) issues.push('LCSE_RUN_RULE_PROTOCOL_INVALID');
  if (value.evidenceGraph !== undefined) {
    if (value.ruleProtocol === undefined || !validateEvidenceGraph(value.evidenceGraph, value.ruleProtocol).valid) issues.push('LCSE_RUN_EVIDENCE_GRAPH_INVALID');
  }
  if (value.sirProgram !== undefined && !validateGameSIRProgram(value.sirProgram).valid) issues.push('LCSE_RUN_SIR_INVALID');
  if (value.authorization !== undefined && (!isRecord(value.authorization) || !isPlainJsonValue(value.authorization)
    || !isId(value.authorization.principalId) || !isId(value.authorization.activePrincipalId) || !isId(value.authorization.actorId)
    || !isId(value.authorization.operationType) || !isId(value.authorization.goalId) || !isVersion(value.authorization.goalVersion)
    || !isId(value.authorization.eventId) || !isId(value.authorization.transitionId) || !isVersion(value.authorization.transitionVersion)
    || !isId(value.authorization.sirProgramId) || !isId(value.authorization.snapshotId) || !isVersion(value.authorization.worldVersion)
    || !isId(value.authorization.idempotencyKey) || !isId(value.authorization.policyRef)
    || !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(value.authorization.policyVerdict)
    || !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(value.authorization.evidenceVerdict)
    || typeof value.authorization.snapshotFresh !== 'boolean')) issues.push('LCSE_RUN_AUTHORIZATION_INVALID');
  if (value.receipt !== undefined && !validateReceipt(value.receipt)) issues.push('LCSE_RUN_RECEIPT_INVALID');
  if (value.readback !== undefined && !validateReadback(value.readback)) issues.push('LCSE_RUN_READBACK_INVALID');
  if (value.resultVerification !== undefined) {
    const result = value.resultVerification;
    if (!isRecord(result) || !hasOnlyKeys(result, ['verdict', 'classification', 'missingEvidenceIds', 'contradictoryPredicateRefs', 'evidenceRefs'])
      || !['TRUE', 'FALSE', 'UNKNOWN', 'CONFLICT'].includes(result.verdict)
      || !RESULT_CLASSIFICATIONS.includes(result.classification)
      || !Array.isArray(result.missingEvidenceIds) || !result.missingEvidenceIds.every(isId)
      || !Array.isArray(result.contradictoryPredicateRefs) || !result.contradictoryPredicateRefs.every(isId)
      || !Array.isArray(result.evidenceRefs) || !result.evidenceRefs.every(isId)) issues.push('LCSE_RUN_RESULT_VERIFICATION_INVALID');
  }
  if (value.failureCode !== undefined && !isId(value.failureCode)) issues.push('LCSE_RUN_FAILURE_CODE_INVALID');
  if (value.failureMessage !== undefined && (typeof value.failureMessage !== 'string' || value.failureMessage.length > 1000)) issues.push('LCSE_RUN_FAILURE_MESSAGE_INVALID');
  if (value.recoveryNote !== undefined && (typeof value.recoveryNote !== 'string' || value.recoveryNote.length > 1000)) issues.push('LCSE_RUN_RECOVERY_NOTE_INVALID');
  if (value.phase === 'VERIFIED_COMMITTED' && (!value.receipt || value.receipt.status !== 'COMMITTED' || !value.readback || !value.resultVerification || value.resultVerification.verdict !== 'TRUE')) {
    issues.push('LCSE_VERIFIED_RUN_MISSING_COMMIT_AND_READBACK');
  }
  if (value.phase === 'EXECUTING' && value.receipt !== undefined) issues.push('LCSE_EXECUTING_RUN_MUST_NOT_HAVE_RECEIPT');
  if (value.phase === 'ROLLED_BACK' && value.receipt && value.receipt.status !== 'ROLLED_BACK') issues.push('LCSE_ROLLED_BACK_STATUS_MISMATCH');
  return { valid: issues.length === 0, issues };
}


/**
 * Versioned migration for the persisted LCSE ledger. V20.65 introduced the full
 * current EventTask registry in each run; an older single-task run is safely
 * normalized to a one-item registry. No verdict, permit, receipt or evidence is
 * synthesized. Any unrecognized or unverifiable historical record fails closed.
 */
export function normalizeLcseRuntimeSnapshot(value: unknown): LcseRuntimeSnapshot | null {
  if (!isPlainJsonValue(value) || !isRecord(value) || !hasOnlyKeys(value, ['schemaVersion', 'runs'])
    || value.schemaVersion !== GAME_LCSE_RUNTIME_SCHEMA_VERSION || !Array.isArray(value.runs)
    || value.runs.length > LCSE_RUNTIME_MAX_RUNS) return null;
  const runs = value.runs.map((raw: unknown) => {
    if (!isRecord(raw)) return raw;
    if (!isRecord(raw.eventTask)) return raw;
    const auth = isRecord(raw.authorization) ? raw.authorization : undefined;
    const principalKind = raw.principalKind ?? auth?.principalKind;
    const activePrincipalId = raw.activePrincipalId ?? auth?.activePrincipalId;
    if (!['PLAYER', 'NPC', 'SYSTEM'].includes(String(principalKind)) || typeof activePrincipalId !== 'string' || !activePrincipalId.trim()) return raw;
    return { ...raw, principalKind, activePrincipalId, ...(raw.eventTaskRegistry === undefined ? { eventTaskRegistry: [raw.eventTask] } : {}) };
  });
  const candidate: LcseRuntimeSnapshot = { schemaVersion: GAME_LCSE_RUNTIME_SCHEMA_VERSION, runs: runs as LcseOperationRun[] };
  return validateLcseRuntimeSnapshot(candidate).valid ? candidate : null;
}

export function validateLcseRuntimeSnapshot(value: unknown): { valid: boolean; issues: string[] } {
  if (!isPlainJsonValue(value) || !isRecord(value) || !hasOnlyKeys(value, ['schemaVersion', 'runs'])
    || value.schemaVersion !== GAME_LCSE_RUNTIME_SCHEMA_VERSION || !Array.isArray(value.runs)
    || value.runs.length > LCSE_RUNTIME_MAX_RUNS) return { valid: false, issues: ['LCSE_RUNTIME_SNAPSHOT_INVALID'] };
  const issues: string[] = [];
  const runIds = new Set<string>();
  const keys = new Set<string>();
  for (const run of value.runs) {
    const report = validateLcseOperationRun(run);
    if (!report.valid) issues.push(...report.issues);
    if (isRecord(run)) {
      if (runIds.has(String(run.runId))) issues.push(`LCSE_DUPLICATE_RUN_ID:${String(run.runId)}`);
      runIds.add(String(run.runId));
      const key = `${String(run.operationType)}::${String(run.idempotencyKey)}`;
      if (keys.has(key)) issues.push(`LCSE_DUPLICATE_IDEMPOTENCY_KEY:${key}`);
      keys.add(key);
    }
  }
  return { valid: issues.length === 0, issues };
}

export function emptyLcseRuntimeSnapshot(): LcseRuntimeSnapshot {
  return { schemaVersion: GAME_LCSE_RUNTIME_SCHEMA_VERSION, runs: [] };
}
