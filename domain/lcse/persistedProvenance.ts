import { isGameCommandType, type GameCommandType } from '../gameCommand';
import type { DomainEvent, DomainEventJournalEnvelope } from '../domainEvent';
import { validateDomainEventJournal } from '../domainEvent';
import type { GoalResultObservation, GoalVerdict } from '../goalContract';
import { verifyGoalResult } from '../goalContract';
import type { LcseOperationRun } from './persistence';
import { validateLcseOperationRun } from './persistence';
import type { GameTurnSnapshot } from '../../services/turnSnapshotContract';
import { validateTurnSnapshotShape } from '../../services/turnSnapshotContract';
import { validateCommittedReadback } from './readback';

export type PersistedProvenanceStatus =
  | 'VERIFIED_PERSISTED_CROSS_LINKED'
  | 'UNRESOLVED'
  | 'REJECTED'
  | 'CONFLICT';

export type PersistedProvenanceTrust = 'LOCAL_PERSISTED_CROSS_LINKED' | 'NONE';

/**
 * Operation-specific binding supplied by trusted application code. The generic
 * resolver never guesses how a domain command maps to its input contract.
 */
export interface PersistedReadbackBinding {
  predicateRefId: string;
  sourceRef: string;
  scope: string;
  owner: string;
  sourceVersionPolicy: 'WORLD_REPORT_VERSION' | 'ENTITY_SNAPSHOT_INCREMENT';
  /** Required for ENTITY_SNAPSHOT_INCREMENT; binds the report to a versioned input structure. */
  sourceStructureId?: string;
  /** Exact entity-version delta applied by this operation. Defaults to one only when omitted. */
  entityVersionIncrement?: number;
}

export interface PersistedProvenanceBinding {
  policyRef: string;
  policyVersion: string;
  operationType: string;
  commandType: GameCommandType;
  commandId: string;
  origin?: string;
  actorId: string;
  targetId: string | null;
  expectedParameters?: Readonly<Record<string, unknown>>;
  expectedReceiptId?: (event: DomainEvent) => string;
  /** Domain-owned identity matcher for nonterminal attempts that have no receipt yet. */
  matchesRunCommand?: (run: LcseOperationRun) => boolean;
  expectedReadback: readonly PersistedReadbackBinding[];
  requireTransactionId?: boolean;
}

export interface PersistedProvenanceInput {
  runId: string;
  runs: readonly unknown[];
  journal: unknown;
  turnSnapshots: readonly unknown[];
  binding: PersistedProvenanceBinding;
}

export interface PersistedProvenanceReport {
  schemaVersion: 1;
  runId: string;
  status: PersistedProvenanceStatus;
  trust: PersistedProvenanceTrust;
  integrityAssurance: 'CROSS_RECORD_CONSISTENCY_ONLY' | 'NONE';
  cryptographicAuthentication: 'NOT_PROVIDED';
  policyRef?: string;
  policyVersion?: string;
  operationType?: string;
  commandEventId?: string;
  transactionId?: string | null;
  readbackReportId?: string;
  journalSequence?: number;
  matchedTransactionSnapshot: boolean;
  transactionSnapshotRetained: boolean;
  blockers: readonly string[];
  warnings: readonly string[];
  evidenceRefs: readonly string[];
}

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function canonicalJson(value: unknown): string {
  const encoded = JSON.stringify(value, (_key, current: unknown) => {
    if (current && typeof current === 'object' && !Array.isArray(current)) {
      const record = current as Record<string, unknown>;
      return Object.fromEntries(Object.keys(record).sort().map(key => [key, record[key]]));
    }
    return current;
  });
  return encoded ?? '__undefined__';
}

function sameValue(left: unknown, right: unknown): boolean {
  try { return canonicalJson(left) === canonicalJson(right); } catch { return false; }
}

function sameStringSet(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  const leftSorted = [...left].sort();
  const rightSorted = [...right].sort();
  return leftSorted.every((value, index) => value === rightSorted[index]);
}

function matchesReadbackSourceVersion(
  binding: PersistedReadbackBinding,
  sourceVersion: string,
  readbackWorldVersion: number,
  run: LcseOperationRun,
): boolean {
  if (binding.sourceVersionPolicy === 'WORLD_REPORT_VERSION') return sourceVersion === `world:${readbackWorldVersion}`;
  if (!binding.sourceStructureId) return false;
  const source = run.snapshot?.structures.find(row => row.structureId === binding.sourceStructureId);
  if (!source || source.versionScope !== 'ENTITY' || source.entityVersion === null) return false;
  const increment = binding.entityVersionIncrement ?? 1;
  if (!Number.isSafeInteger(increment) || increment < 0) return false;
  const expectedVersion = source.entityVersion + increment;
  return Number.isSafeInteger(expectedVersion) && sourceVersion === `entity:${expectedVersion}`;
}

function resultObservations(run: LcseOperationRun): GoalResultObservation[] {
  const receipt = run.receipt!;
  const report = run.readback!;
  const observations: GoalResultObservation[] = report.observations.map(row => ({
    predicateRefId: row.predicateRefId,
    verdict: row.verdict,
    source: row.sourceKind === 'AUTHORITATIVE_READBACK' ? 'authoritative_readback'
      : row.sourceKind === 'DOMAIN_EVENT' ? 'domain_event' : 'transaction_receipt',
    evidenceRef: row.evidenceId,
  }));
  observations.push({ predicateRefId: run.goalContract.result.successPredicate.id, verdict: 'TRUE', source: 'authoritative_readback', evidenceRef: report.reportId });
  observations.push({ predicateRefId: run.goalContract.result.failurePredicate.id, verdict: 'FALSE', source: 'validated_output', evidenceRef: `lcse-result:${receipt.receiptId}:failure-false` });
  if (run.goalContract.result.partialSuccessPredicate) observations.push({
    predicateRefId: run.goalContract.result.partialSuccessPredicate.id,
    verdict: 'FALSE', source: 'validated_output', evidenceRef: `lcse-result:${receipt.receiptId}:partial-false`,
  });
  return observations;
}

function compareResultVerification(run: LcseOperationRun): boolean {
  if (!run.resultVerification || !run.receipt || !run.readback) return false;
  const result = verifyGoalResult(run.goalContract, resultObservations(run));
  const stored = run.resultVerification;
  return result.verdict === stored.verdict
    && result.classification === stored.classification
    && sameStringSet(result.missingEvidenceIds, stored.missingEvidenceIds)
    && sameStringSet(result.contradictoryPredicateRefs, stored.contradictoryPredicateRefs)
    && sameStringSet(result.evidenceRefs, stored.evidenceRefs);
}

function report(
  runId: string,
  status: PersistedProvenanceStatus,
  blockers: string[],
  warnings: string[] = [],
  extras: Partial<PersistedProvenanceReport> = {},
): PersistedProvenanceReport {
  const verified = status === 'VERIFIED_PERSISTED_CROSS_LINKED';
  return {
    schemaVersion: 1,
    runId,
    status,
    trust: verified ? 'LOCAL_PERSISTED_CROSS_LINKED' : 'NONE',
    integrityAssurance: verified ? 'CROSS_RECORD_CONSISTENCY_ONLY' : 'NONE',
    cryptographicAuthentication: 'NOT_PROVIDED',
    matchedTransactionSnapshot: false,
    transactionSnapshotRetained: false,
    blockers,
    warnings,
    evidenceRefs: [],
    ...extras,
  };
}

/**
 * Read-only local provenance resolver. A success means the persisted LCSE run,
 * DomainEvent journal, transaction marker (when retained), receipt and authoritative
 * readback agree. It is not a cryptographic signature or tamper-proof proof.
 */
export function resolvePersistedLcseRunProvenance(input: PersistedProvenanceInput): PersistedProvenanceReport {
  const { runId, runs, journal, turnSnapshots, binding } = input;
  if (typeof runId !== 'string' || !runId.trim() || !Array.isArray(runs) || !Array.isArray(turnSnapshots)) {
    return report(String(runId || 'unknown'), 'REJECTED', ['PROVENANCE_INPUT_INVALID']);
  }
  const runMatches = runs.filter(row => isRecord(row) && row.runId === runId);
  if (runMatches.length === 0) return report(runId, 'UNRESOLVED', ['LCSE_RUN_NOT_FOUND']);
  if (runMatches.length !== 1) return report(runId, 'CONFLICT', ['LCSE_RUN_ID_NOT_UNIQUE']);
  const rawRun = runMatches[0];
  const validation = validateLcseOperationRun(rawRun);
  if (!validation.valid) return report(runId, 'REJECTED', [`LCSE_RUN_INVALID:${validation.issues.join('|')}`]);
  const run = rawRun as LcseOperationRun;

  if (run.phase === 'ROLLED_BACK' || run.receipt?.status === 'ROLLED_BACK') {
    return report(runId, 'REJECTED', ['LCSE_OPERATION_ROLLED_BACK'], [], { operationType: run.operationType, commandEventId: run.receipt?.commandEventId || undefined,
      transactionId: run.receipt?.transactionId });
  }
  if (run.phase !== 'VERIFIED_COMMITTED' || !run.receipt || !run.readback || !run.resultVerification) {
    return report(runId, 'UNRESOLVED', [`LCSE_RUN_NOT_VERIFIED_COMMITTED:${run.phase}`], [], { operationType: run.operationType,
      commandEventId: run.receipt?.commandEventId || undefined, transactionId: run.receipt?.transactionId });
  }
  if (!run.snapshot) return report(runId, 'UNRESOLVED', ['LCSE_RUN_SNAPSHOT_MISSING'], [], { operationType: run.operationType });
  if (run.eventTask.currentState !== 'COMPLETED' || run.eventTask.resultClassification !== 'SUCCESS' || run.eventTask.terminalAtWorldTime === undefined) {
    return report(runId, 'UNRESOLVED', ['EVENT_TASK_SUCCESS_TERMINAL_STATE_NOT_ESTABLISHED'], [], { operationType: run.operationType });
  }

  if (!binding || !isRecord(binding) || typeof binding.policyRef !== 'string' || !binding.policyRef.trim()
    || typeof binding.policyVersion !== 'string' || !binding.policyVersion.trim()
    || binding.operationType !== run.operationType || !isGameCommandType(binding.commandType)
    || !binding.commandId || !binding.actorId || !(binding.targetId === null || typeof binding.targetId === 'string')
    || !Array.isArray(binding.expectedReadback) || binding.expectedReadback.length === 0
    || binding.expectedReadback.some(row => !isRecord(row) || typeof row.predicateRefId !== 'string' || !row.predicateRefId.trim()
      || typeof row.sourceRef !== 'string' || !row.sourceRef.trim() || typeof row.scope !== 'string' || !row.scope.trim()
      || typeof row.owner !== 'string' || !row.owner.trim()
      || !['WORLD_REPORT_VERSION', 'ENTITY_SNAPSHOT_INCREMENT'].includes(row.sourceVersionPolicy)
      || (row.sourceVersionPolicy === 'ENTITY_SNAPSHOT_INCREMENT' && (typeof row.sourceStructureId !== 'string'
        || !row.sourceStructureId.trim() || (row.entityVersionIncrement !== undefined
          && (!Number.isSafeInteger(row.entityVersionIncrement) || row.entityVersionIncrement < 0)))))) {
    return report(runId, 'REJECTED', ['PROVENANCE_OPERATION_BINDING_INVALID'], [], { operationType: run.operationType });
  }
  if (binding.operationType !== run.operationType || run.receipt.operationType !== run.operationType
    || run.receipt.commandId !== binding.commandId || run.actorId !== binding.actorId
    || run.transitionSpecification.operationType !== run.operationType) {
    return report(runId, 'REJECTED', ['PROVENANCE_OPERATION_IDENTITY_MISMATCH'], [], { operationType: run.operationType,
      commandEventId: run.receipt.commandEventId, transactionId: run.receipt.transactionId });
  }

  if (!validateDomainEventJournal(journal)) return report(runId, 'CONFLICT', ['DOMAIN_EVENT_JOURNAL_INVALID_OR_INCONSISTENT'], [], {
    operationType: run.operationType, commandEventId: run.receipt.commandEventId, transactionId: run.receipt.transactionId,
  });
  const envelope = journal as DomainEventJournalEnvelope;
  const eventMatches = envelope.events.filter(event => event.eventId === run.receipt!.commandEventId);
  if (eventMatches.length === 0) return report(runId, 'UNRESOLVED', ['COMMAND_EVENT_NOT_FOUND_IN_PERSISTED_JOURNAL'], [], {
    operationType: run.operationType, commandEventId: run.receipt.commandEventId, transactionId: run.receipt.transactionId,
  });
  if (eventMatches.length !== 1) return report(runId, 'CONFLICT', ['COMMAND_EVENT_ID_NOT_UNIQUE'], [], {
    operationType: run.operationType, commandEventId: run.receipt.commandEventId, transactionId: run.receipt.transactionId,
  });
  const event = eventMatches[0];
  const sameCommandAttempts = envelope.events.filter(row => row.commandId === event.commandId && row.eventId !== event.eventId);
  if (sameCommandAttempts.some(row => row.status === 'committed')) return report(runId, 'CONFLICT', ['MULTIPLE_COMMITTED_EVENTS_FOR_SAME_COMMAND_ID'], [], {
    operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
    journalSequence: event.journalSequence,
  });
  if (sameCommandAttempts.some(row => row.status === 'pending')) return report(runId, 'UNRESOLVED', ['OTHER_PENDING_ATTEMPT_FOR_SAME_COMMAND_ID'], [], {
    operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
    journalSequence: event.journalSequence,
  });

  if (event.status === 'rolled_back') return report(runId, 'REJECTED', ['DOMAIN_EVENT_TRANSACTION_ROLLED_BACK'], [], {
    operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
    journalSequence: event.journalSequence,
  });
  if (event.status !== 'committed') return report(runId, 'UNRESOLVED', ['DOMAIN_EVENT_NOT_COMMITTED'], [], {
    operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
    journalSequence: event.journalSequence,
  });
  const relatedTransactionEvents = event.transactionId
    ? envelope.events.filter(row => row.transactionId === event.transactionId)
    : [];
  if (relatedTransactionEvents.some(row => row.status === 'pending')) return report(runId, 'UNRESOLVED', ['TRANSACTION_HAS_PENDING_DOMAIN_EVENTS'], [], {
    operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
    journalSequence: event.journalSequence,
  });
  if (relatedTransactionEvents.some(row => row.status === 'rolled_back')) return report(runId, 'CONFLICT', ['TRANSACTION_DOMAIN_EVENT_STATUS_MIXED'], [], {
    operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
    journalSequence: event.journalSequence,
  });
  const sameCommandRuns: Record<string, any>[] = [];
  for (const candidate of runs) {
    if (!isRecord(candidate) || candidate.runId === runId || candidate.operationType !== binding.operationType) continue;
    let matches = isRecord(candidate.receipt) && candidate.receipt.commandId === binding.commandId;
    if (!matches && binding.matchesRunCommand) {
      try { matches = binding.matchesRunCommand(candidate as unknown as LcseOperationRun); }
      catch { return report(runId, 'UNRESOLVED', ['PROVENANCE_RUN_MATCH_POLICY_FAILED'], [], {
        operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
        journalSequence: event.journalSequence,
      }); }
    }
    if (matches) sameCommandRuns.push(candidate);
  }
  if (sameCommandRuns.some(row => row.phase === 'VERIFIED_COMMITTED')) return report(runId, 'CONFLICT', ['MULTIPLE_VERIFIED_LCSE_RUNS_FOR_COMMAND_ID'], [], {
    operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
    journalSequence: event.journalSequence,
  });
  if (sameCommandRuns.some(row => !['ROLLED_BACK', 'REJECTED'].includes(String(row.phase)))) return report(runId, 'UNRESOLVED', ['OTHER_NONTERMINAL_LCSE_RUN_FOR_COMMAND_ID'], [], {
    operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
    journalSequence: event.journalSequence,
  });

  if (run.receipt.status !== 'COMMITTED' || run.receipt.commandEventId !== event.eventId
    || run.receipt.commandId !== event.commandId || run.receipt.transactionId !== event.transactionId
    || run.receipt.worldVersionBefore !== event.worldVersionBefore || run.receipt.worldVersionAfter !== event.worldVersionAfter
    || run.receipt.occurredAt !== event.occurredAt) {
    return report(runId, 'CONFLICT', ['RECEIPT_DOMAIN_EVENT_CROSS_LINK_MISMATCH'], [], {
      operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
      journalSequence: event.journalSequence,
    });
  }
  if (run.snapshot.worldVersion !== event.worldVersionBefore) return report(runId, 'CONFLICT', ['LCSE_PREPARED_SNAPSHOT_WORLD_VERSION_MISMATCH'], [], {
    policyRef: binding.policyRef, policyVersion: binding.policyVersion, operationType: run.operationType,
    commandEventId: event.eventId, transactionId: event.transactionId, journalSequence: event.journalSequence,
  });
  if (event.commandId !== binding.commandId || event.commandType !== binding.commandType || event.actorId !== binding.actorId
    || event.targetId !== binding.targetId || (binding.origin !== undefined && event.origin !== binding.origin)) {
    return report(runId, 'REJECTED', ['DOMAIN_EVENT_OPERATION_BINDING_MISMATCH'], [], {
      operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
      journalSequence: event.journalSequence,
    });
  }
  if (binding.expectedReceiptId) {
    let expectedReceiptId: string;
    try { expectedReceiptId = binding.expectedReceiptId(event); }
    catch { return report(runId, 'REJECTED', ['RECEIPT_ID_POLICY_EVALUATION_FAILED'], [], { operationType: run.operationType,
      commandEventId: event.eventId, transactionId: event.transactionId, journalSequence: event.journalSequence }); }
    if (typeof expectedReceiptId !== 'string' || !expectedReceiptId.trim() || run.receipt.receiptId !== expectedReceiptId) {
      return report(runId, 'CONFLICT', ['RECEIPT_ID_DERIVATION_MISMATCH'], [], { operationType: run.operationType,
        commandEventId: event.eventId, transactionId: event.transactionId, journalSequence: event.journalSequence });
    }
  }
  if (binding.requireTransactionId && !event.transactionId) return report(runId, 'REJECTED', ['EXPECTED_TRANSACTION_ID_MISSING'], [], {
    operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
  });
  if (binding.expectedParameters) {
    if (!event.parametersSummary || (event.parametersSummary as Record<string, unknown>).omitted === true) {
      return report(runId, 'UNRESOLVED', ['DOMAIN_EVENT_PARAMETER_SUMMARY_UNAVAILABLE'], [], { operationType: run.operationType,
        commandEventId: event.eventId, transactionId: event.transactionId, journalSequence: event.journalSequence });
    }
    for (const [key, expected] of Object.entries(binding.expectedParameters)) {
      if (!Object.prototype.hasOwnProperty.call(event.parametersSummary, key)) {
        return report(runId, 'UNRESOLVED', [`DOMAIN_EVENT_PARAMETER_MISSING:${key}`], [], { operationType: run.operationType,
          commandEventId: event.eventId, transactionId: event.transactionId, journalSequence: event.journalSequence });
      }
      if (!sameValue(event.parametersSummary[key], expected)) {
        return report(runId, 'REJECTED', [`DOMAIN_EVENT_PARAMETER_MISMATCH:${key}`], [], { operationType: run.operationType,
          commandEventId: event.eventId, transactionId: event.transactionId, journalSequence: event.journalSequence });
      }
    }
  }

  const matchedSnapshots = event.transactionId ? turnSnapshots.filter(row => isRecord(row) && row.id === event.transactionId) : [];
  if (matchedSnapshots.length > 1) return report(runId, 'CONFLICT', ['TRANSACTION_SNAPSHOT_ID_NOT_UNIQUE'], [], {
    operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
    journalSequence: event.journalSequence,
  });
  let snapshotMatched = false;
  let snapshotRetained = false;
  const warnings: string[] = [];
  if (event.transactionId && matchedSnapshots.length === 1) {
    const candidate = matchedSnapshots[0];
    snapshotRetained = true;
    if (!validateTurnSnapshotShape(candidate)) return report(runId, 'CONFLICT', ['MATCHED_TRANSACTION_SNAPSHOT_INVALID'], [], {
      operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
      journalSequence: event.journalSequence, transactionSnapshotRetained: true,
    });
    const snapshot = candidate as GameTurnSnapshot;
    if (snapshot.status !== 'committed') return report(runId, 'UNRESOLVED', [`TRANSACTION_SNAPSHOT_NOT_COMMITTED:${snapshot.status}`], [], {
      operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
      journalSequence: event.journalSequence, transactionSnapshotRetained: true,
    });
    if (snapshot.createdAt > event.occurredAt) return report(runId, 'CONFLICT', ['TRANSACTION_SNAPSHOT_CREATED_AFTER_COMMAND_EVENT'], [], {
      operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
      journalSequence: event.journalSequence, transactionSnapshotRetained: true,
    });
    if (snapshot.game.worldVersion !== undefined && snapshot.game.worldVersion !== event.worldVersionBefore) {
      return report(runId, 'CONFLICT', ['TRANSACTION_SNAPSHOT_WORLD_VERSION_MISMATCH'], [], {
        operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
        journalSequence: event.journalSequence, transactionSnapshotRetained: true,
      });
    }
    if (snapshot.game.worldVersion === undefined) {
      warnings.push('TRANSACTION_SNAPSHOT_WORLD_VERSION_NOT_RETAINED_LEGACY_COMPATIBILITY');
    } else {
      snapshotMatched = true;
    }
  } else if (event.transactionId) {
    // Turn history is deliberately bounded and may prune old committed undo points.
    // The final committed DomainEvent remains the durable transaction marker.
    warnings.push('TRANSACTION_SNAPSHOT_NOT_RETAINED_DOMAIN_EVENT_FINAL_MARKER_USED');
  }

  const readback = run.readback;
  if (readback.operationType !== run.operationType || readback.goalId !== run.goalContract.goalId
    || readback.goalVersion !== run.goalContract.goalVersion || readback.eventId !== run.eventTask.eventId
    || readback.snapshotId !== run.snapshot.snapshotId || readback.receiptId !== run.receipt.receiptId
    || readback.commandEventId !== event.eventId || readback.transactionId !== event.transactionId
    || readback.readAt < event.occurredAt || readback.worldVersion < event.worldVersionAfter
    || readback.verdict !== 'TRUE' || readback.unresolvedPredicateRefs.length || readback.contradictoryPredicateRefs.length) {
    return report(runId, 'UNRESOLVED', ['AUTHORITATIVE_READBACK_BINDING_OR_VERDICT_NOT_CLOSED'], warnings, {
      operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
      readbackReportId: readback.reportId, journalSequence: event.journalSequence,
      matchedTransactionSnapshot: snapshotMatched, transactionSnapshotRetained: snapshotRetained,
    });
  }
  const readbackValidation = validateCommittedReadback(readback, run.goalContract, run.receipt);
  if (!readbackValidation.valid || readbackValidation.verdict !== 'TRUE') return report(runId, 'UNRESOLVED', [
    ...readbackValidation.blockers.map(blocker => `READBACK_VALIDATION:${blocker}`),
  ], warnings, { operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
    readbackReportId: readback.reportId, journalSequence: event.journalSequence,
    matchedTransactionSnapshot: snapshotMatched, transactionSnapshotRetained: snapshotRetained });

  {
    const expectedIds = binding.expectedReadback.map(row => row.predicateRefId);
    const goalExpectedIds = run.goalContract.result.expectedFacts.map(row => row.id);
    if (new Set(expectedIds).size !== expectedIds.length || !sameStringSet(expectedIds, goalExpectedIds)) {
      return report(runId, 'REJECTED', ['READBACK_SOURCE_POLICY_DOES_NOT_COVER_GOAL_EXPECTED_FACTS'], warnings, {
        policyRef: binding.policyRef, policyVersion: binding.policyVersion, operationType: run.operationType,
        commandEventId: event.eventId, transactionId: event.transactionId, readbackReportId: readback.reportId,
        journalSequence: event.journalSequence, matchedTransactionSnapshot: snapshotMatched,
        transactionSnapshotRetained: snapshotRetained,
      });
    }
    for (const expected of binding.expectedReadback) {
      const rows = readback.observations.filter(row => row.predicateRefId === expected.predicateRefId
        && row.sourceKind === 'AUTHORITATIVE_READBACK');
      if (rows.length !== 1) return report(runId, 'UNRESOLVED', [`READBACK_SOURCE_CARDINALITY:${expected.predicateRefId}:${rows.length}`], warnings, {
        policyRef: binding.policyRef, policyVersion: binding.policyVersion, operationType: run.operationType,
        commandEventId: event.eventId, transactionId: event.transactionId, readbackReportId: readback.reportId,
        journalSequence: event.journalSequence, matchedTransactionSnapshot: snapshotMatched,
        transactionSnapshotRetained: snapshotRetained,
      });
      const row = rows[0];
      if (row.sourceRef !== expected.sourceRef || row.scope !== expected.scope || row.owner !== expected.owner) {
        return report(runId, 'REJECTED', [`READBACK_SOURCE_BINDING_MISMATCH:${expected.predicateRefId}`], warnings, {
          policyRef: binding.policyRef, policyVersion: binding.policyVersion, operationType: run.operationType,
          commandEventId: event.eventId, transactionId: event.transactionId, readbackReportId: readback.reportId,
          journalSequence: event.journalSequence, matchedTransactionSnapshot: snapshotMatched,
          transactionSnapshotRetained: snapshotRetained,
        });
      }
      if (!matchesReadbackSourceVersion(expected, row.sourceVersion, readback.worldVersion, run)) {
        return report(runId, 'UNRESOLVED', [`READBACK_SOURCE_VERSION_NOT_BOUND:${expected.predicateRefId}`], warnings, {
          policyRef: binding.policyRef, policyVersion: binding.policyVersion, operationType: run.operationType,
          commandEventId: event.eventId, transactionId: event.transactionId, readbackReportId: readback.reportId,
          journalSequence: event.journalSequence, matchedTransactionSnapshot: snapshotMatched,
          transactionSnapshotRetained: snapshotRetained,
        });
      }
    }
  }

  const evidenceIds = readback.observations.map(row => row.evidenceId);
  if (new Set(evidenceIds).size !== evidenceIds.length) return report(runId, 'CONFLICT', ['READBACK_EVIDENCE_ID_DUPLICATE'], warnings, {
    operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
    readbackReportId: readback.reportId, journalSequence: event.journalSequence,
  });
  if (!compareResultVerification(run)) return report(runId, 'CONFLICT', ['PERSISTED_GOAL_RESULT_VERIFICATION_MISMATCH'], warnings, {
    operationType: run.operationType, commandEventId: event.eventId, transactionId: event.transactionId,
    readbackReportId: readback.reportId, journalSequence: event.journalSequence,
  });

  return report(runId, 'VERIFIED_PERSISTED_CROSS_LINKED', [], warnings, {
    policyRef: binding.policyRef,
    policyVersion: binding.policyVersion,
    operationType: run.operationType,
    commandEventId: event.eventId,
    transactionId: event.transactionId,
    readbackReportId: readback.reportId,
    journalSequence: event.journalSequence,
    matchedTransactionSnapshot: snapshotMatched,
    transactionSnapshotRetained: snapshotRetained,
    evidenceRefs: [event.eventId, run.receipt.receiptId, readback.reportId, ...evidenceIds],
  });
}

export function unresolvedPersistedProvenance(runId: string, blockers: readonly string[]): PersistedProvenanceReport {
  return report(runId, 'UNRESOLVED', [...blockers]);
}

export function conflictingPersistedProvenance(runId: string, blockers: readonly string[]): PersistedProvenanceReport {
  return report(runId, 'CONFLICT', [...blockers]);
}
