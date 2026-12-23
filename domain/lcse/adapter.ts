import type { GoalContract } from '../goalContract';
import type { EventTask } from '../eventTask';
import type { TransitionSpecification } from '../transitionSpecification';
import type {
  LcseExecutionReceipt,
  LcseIndependentCheck,
  LcsePreparedOperation,
  LcseReadbackReport,
} from '../lcseRuntime';
import type { LcsePermit } from './permitGate';

export interface LcseOperationRequest {
  operationType: string;
  idempotencyKey: string;
  principalId: string;
  activePrincipalId: string;
  principalKind: 'PLAYER' | 'NPC' | 'SYSTEM';
  actorId: string;
  input: Record<string, unknown>;
  requestedAt: number;
}

export interface LcseContinuationCheck {
  verdict: import('../goalContract').GoalVerdict;
  worldVersion: number;
  evidenceRefs: readonly string[];
  checkerRef: string;
}

export interface LcseContractSet {
  goalContract: GoalContract;
  eventTask: EventTask;
  eventTaskHistory: import('../eventTask').EventTaskTransitionRecord[];
  /** Full current task registry for cross-event dependency and parent/child validation. */
  eventTaskRegistry?: EventTask[];
  transitionSpecification: TransitionSpecification;
}

export interface LcseDomainAdapter {
  readonly domainId: string;
  readonly operationType: string;
  readonly adapterVersion: string;
  readonly supportedStructureTypes: readonly string[];
  readonly riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  /** Stable conflict scope prevents a fresh random idempotency key bypassing an unresolved operation. */
  getOperationScope(input: Record<string, unknown>, actorId: string): string;
  createContracts(request: LcseOperationRequest): Promise<LcseContractSet> | LcseContractSet;
  prepare(request: LcseOperationRequest, contracts: LcseContractSet): Promise<LcsePreparedOperation>;
  independentCheck(prepared: LcsePreparedOperation, request: LcseOperationRequest): Promise<LcseIndependentCheck>;
  execute(prepared: LcsePreparedOperation, permit: LcsePermit, request: LcseOperationRequest): Promise<LcseExecutionReceipt>;
  readback(prepared: LcsePreparedOperation, receipt: LcseExecutionReceipt, request: LcseOperationRequest): Promise<LcseReadbackReport>;
  /** Revalidates continuation constraints against a fresh world version after a committed mutation. */
  revalidateAfterMutation?(prepared: LcsePreparedOperation, request: LcseOperationRequest, minimumWorldVersion: number): Promise<LcseContinuationCheck>;
  /** Used only to reconcile a durable run after a crash; never re-executes the operation. */
  recoverReadback?(run: import('./persistence').LcseOperationRun): Promise<LcseReadbackReport | null>;
  /** Read-only reconciliation; must never replay the domain command. */
  recoverOutcome?(run: import('./persistence').LcseOperationRun): Promise<{ receipt: LcseExecutionReceipt; readback?: LcseReadbackReport } | null>;
}

export interface LcseAdapterDescriptor {
  domainId: string;
  operationType: string;
  adapterVersion: string;
  supportedStructureTypes: readonly string[];
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'REGISTERED' | 'NOT_REGISTERED';
}

export function describeLcseAdapter(adapter: LcseDomainAdapter): LcseAdapterDescriptor {
  return {
    domainId: adapter.domainId,
    operationType: adapter.operationType,
    adapterVersion: adapter.adapterVersion,
    supportedStructureTypes: [...adapter.supportedStructureTypes],
    riskLevel: adapter.riskLevel,
    status: 'REGISTERED',
  };
}

