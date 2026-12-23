import type { EventTask } from '../eventTask';
import type { GoalContract } from '../goalContract';
import type { TransitionSpecification } from '../transitionSpecification';
import { validateGameSIRProgram, type CanonicalStructureSnapshot, type EvidenceGraph, type GameSIRProgram, type LcseRiskLevel, type RuleProtocol } from '../lcseRuntime';

export interface CompileGameSIRInput {
  programId: string;
  actorId: string;
  idempotencyKey: string;
  riskLevel: LcseRiskLevel;
  goalContract: GoalContract;
  eventTask: EventTask;
  transitionSpecification: TransitionSpecification;
  snapshot: CanonicalStructureSnapshot;
  ruleProtocol: RuleProtocol;
  evidenceGraph: EvidenceGraph;
}

/** Compiles the declarative Transition DAG without invoking any executor. */
export function compileGameSIRProgram(input: CompileGameSIRInput): GameSIRProgram {
  const steps = new Map(input.goalContract.path.steps.map(step => [step.stepId, step]));
  const predicates = new Set<string>([
    ...input.ruleProtocol.rules.map(row => row.predicateRefId),
    ...input.transitionSpecification.preconditions.map(row => row.predicateId),
    ...input.transitionSpecification.identityInvariants.map(row => row.predicateId),
    ...input.transitionSpecification.executionConstraints.map(row => row.predicateId),
    ...input.transitionSpecification.taskConstraints.map(row => row.predicateId),
    ...input.transitionSpecification.forbiddenOutcomes.map(row => row.predicateId),
    ...input.transitionSpecification.postconditions.map(row => row.predicateId),
    ...input.goalContract.result.expectedFacts.map(row => row.id),
    input.goalContract.result.successPredicate.id,
    input.goalContract.result.failurePredicate.id,
    ...(input.goalContract.result.partialSuccessPredicate ? [input.goalContract.result.partialSuccessPredicate.id] : []),
  ]);
  const operations = input.transitionSpecification.operationGraph.nodes.map(node => {
    const step = steps.get(node.goalStepId);
    if (!step) throw new Error(`LCSE_SIR_GOAL_STEP_NOT_FOUND:${node.goalStepId}`);
    const targetRefs = [...new Set((step.targetRefs || []).map(ref => ref.id))].sort();
    const preconditionRefs = [...new Set([
      ...input.transitionSpecification.preconditions.map(row => row.predicateId),
      ...input.transitionSpecification.executionConstraints.map(row => row.predicateId),
    ])].sort();
    const invariantRefs = input.transitionSpecification.identityInvariants.map(row => row.predicateId).sort();
    const postconditionRefs = [...new Set([
      ...input.transitionSpecification.postconditions.map(row => row.predicateId),
      ...(node.predicateRefs || []),
    ])].sort();
    const executorKey = node.commandType ? `game.command.${node.commandType}` : `game.${node.kind}`;
    return {
      operationId: node.nodeId,
      operationType: `${input.transitionSpecification.operationType}.${node.kind}`,
      executorKey,
      actorId: input.actorId,
      targetRefs,
      input: {
        nodeId: node.nodeId,
        goalStepId: node.goalStepId,
        operationRef: node.operationRef,
        commandType: node.commandType ?? null,
        sideEffect: node.sideEffect,
      },
      preconditionRefs,
      invariantRefs,
      postconditionRefs,
      idempotencyKey: `${input.idempotencyKey}:${node.nodeId}`,
      riskLevel: input.riskLevel,
    };
  });
  const program: GameSIRProgram = {
    schemaVersion: 1,
    sirVersion: '1.0',
    programId: input.programId,
    goalId: input.goalContract.goalId,
    goalVersion: input.goalContract.goalVersion,
    eventId: input.eventTask.eventId,
    eventVersion: input.eventTask.eventVersion,
    transitionId: input.transitionSpecification.transitionId,
    transitionVersion: input.transitionSpecification.transitionVersion,
    sourceSnapshotId: input.snapshot.snapshotId,
    sourceWorldVersion: input.snapshot.worldVersion,
    operationType: input.transitionSpecification.operationType,
    riskLevel: input.riskLevel,
    executionMode: input.transitionSpecification.compensationPolicy.strategy === 'TURN_TRANSACTION_ROLLBACK' ? 'ATOMIC' : 'SAGA',
    operations,
    dependencyEdges: input.transitionSpecification.operationGraph.edges.map(edge => ({
      fromOperationId: edge.fromNodeId, toOperationId: edge.toNodeId,
    })),
    expectedPredicateRefs: [...predicates].sort(),
    requiredEvidenceIds: input.evidenceGraph.nodes.filter(row => row.resolvesPredicate).map(row => row.evidenceId).sort(),
  };
  const report = validateGameSIRProgram(program, {
    goalContract: input.goalContract,
    eventTask: input.eventTask,
    transitionSpecification: input.transitionSpecification,
    snapshot: input.snapshot,
  });
  if (!report.valid) throw new Error(`LCSE_SIR_INVALID:${report.issues.join(',')}`);
  return program;
}
