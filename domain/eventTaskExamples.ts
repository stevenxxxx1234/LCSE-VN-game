import { createProfessionHireGoalContract, type ProfessionHireGoalInput } from './goalContractExamples';
import { createEventTaskDraft, type EventTaskDraftInput, type EventTask } from './eventTask';
import type { GoalContract } from './goalContract';

export interface ProfessionHireEventTaskInput extends ProfessionHireGoalInput {
  eventId: string;
  createdAtWorldTime: number;
  priority?: number;
  maxStepsPerTick?: number;
  actorRef: string;
}

export interface ProfessionHireEventTaskDraft {
  goalContract: GoalContract;
  task: EventTask;
  initialTransition: ReturnType<typeof createEventTaskDraft>['transition'];
}

/**
 * Read-only composition of the V20.62 profession.hire GoalContract fixture and
 * the V20.63 EventTask lifecycle. This creates JSON domain objects only: it does
 * not call the profession service, mint a GameCommand, reserve payroll, mutate
 * Stores, or advance the world.
 */
export function createProfessionHireEventTaskDraft(input: ProfessionHireEventTaskInput): ProfessionHireEventTaskDraft {
  const goalContract = createProfessionHireGoalContract(input);
  const draftInput: EventTaskDraftInput = {
    eventId: input.eventId,
    goalContract,
    eventType: 'profession.hire',
    subjectStructureIds: [input.characterId, input.factionId],
    targetStructureIds: [input.jobOpeningId, input.skillId],
    createdAtWorldTime: input.createdAtWorldTime,
    priority: input.priority ?? 50,
    resourceBudget: [{
      resourceKey: `faction:${input.factionId}:payroll`,
      unit: 'game-currency',
      maxAmount: input.oneMonthPayrollCommitment,
    }],
    maxStepsPerTick: input.maxStepsPerTick ?? 2,
    transitionId: `${input.eventId}:created`,
    idempotencyKey: `${input.eventId}:create:v1`,
    actorRef: input.actorRef,
  };
  const created = createEventTaskDraft(draftInput);
  return { goalContract, task: created.task, initialTransition: created.transition };
}

export const PROFESSION_HIRE_EVENT_TASK_MAPPING_EVIDENCE = Object.freeze({
  kind: 'READ_ONLY_EVENT_TASK_MAPPING',
  goalContractSource: 'domain/goalContractExamples.ts:createProfessionHireGoalContract',
  eventType: 'profession.hire',
  currentStepBinding: 'GoalContract.path topological first step',
  resourceBudgetMeaning: 'declarative upper bound only; no reservation or deduction occurs here',
  productionIntegration: 'NONE',
  storeReads: false,
  storeWrites: false,
  commandExecuted: false,
  npcGoalReplacement: false,
  legacyWorldEventReplacement: false,
  resultReadback: 'NOT_ESTABLISHED_BY_THIS_FIXTURE',
});
