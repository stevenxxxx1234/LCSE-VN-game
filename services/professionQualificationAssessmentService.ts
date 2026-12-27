import type { Character, Country } from '../types';
import { appendProfessionQualificationAssessmentEventV1, createEmptyProfessionQualificationAssessmentLedgerV1, validateProfessionQualificationAssessmentLedgerV1, type AppendProfessionQualificationAssessmentInputV1, type ProfessionQualificationAssessmentLedgerContextV1, type ProfessionQualificationAssessmentLedgerStateV1 } from '../domain/professionQualificationAssessmentLedger';
import type { ProfessionDefinitionLibraryStateV1 } from '../domain/professionDefinitionLibrary';
import type { ProfessionQualificationLibraryStateV1 } from '../domain/professionQualificationLibrary';
import type { ProfessionQualificationIssuerRegistryStateV1 } from '../domain/professionQualificationIssuerRegistry';
import type { GameCommandType } from '../domain/gameCommand';

export type ProfessionQualificationAssessmentMutationV1 =
  Omit<AppendProfessionQualificationAssessmentInputV1, 'nowWorldHours'>;

interface AssessmentWorldState {
  countries: Country[];
  professionDefinitionLibrary: ProfessionDefinitionLibraryStateV1;
  professionQualificationLibrary: ProfessionQualificationLibraryStateV1;
  professionQualificationIssuerRegistry: ProfessionQualificationIssuerRegistryStateV1;
  professionQualificationAssessmentLedger?: ProfessionQualificationAssessmentLedgerStateV1;
}

interface AssessmentCharacterState {
  getAllCharacters: () => Character[];
}

interface ProfessionQualificationAssessmentMutationDependencies {
  getWorldState: () => AssessmentWorldState;
  setWorldState: (patch: Partial<AssessmentWorldState>) => void;
  getCharacterState: () => AssessmentCharacterState;
  getWorldHours: () => number;
  getCommandActorCharacterId: () => string | null;
  commitWorldCommand: (
    commandType: GameCommandType,
    origin: string,
    parameters: Record<string, unknown>,
    mutation: () => unknown,
  ) => Promise<unknown>;
}

function buildContext(
  world: AssessmentWorldState,
  characters: readonly Character[],
): ProfessionQualificationAssessmentLedgerContextV1 {
  return {
    countries: world.countries,
    characters,
    professionDefinitionLibrary: world.professionDefinitionLibrary,
    professionQualificationLibrary: world.professionQualificationLibrary,
    professionQualificationIssuerRegistry: world.professionQualificationIssuerRegistry,
  };
}

export async function recordProfessionQualificationAssessmentV1(
  input: ProfessionQualificationAssessmentMutationV1,
  dependencies: ProfessionQualificationAssessmentMutationDependencies,
): Promise<ProfessionQualificationAssessmentLedgerStateV1> {
  const getCurrent = () => {
    const world = dependencies.getWorldState();
    const state = world.professionQualificationAssessmentLedger === undefined
      ? createEmptyProfessionQualificationAssessmentLedgerV1()
      : world.professionQualificationAssessmentLedger;
    const context = buildContext(world, dependencies.getCharacterState().getAllCharacters());
    return { world, state, context, nowWorldHours: dependencies.getWorldHours() };
  };
  const commandActorCharacterId = dependencies.getCommandActorCharacterId();
  if (!commandActorCharacterId || input.actorCharacterId !== commandActorCharacterId) {
    throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_COMMAND_ACTOR_MISMATCH');
  }
  const initial = getCurrent();
  const preview = appendProfessionQualificationAssessmentEventV1(
    initial.state, { ...input, nowWorldHours: initial.nowWorldHours }, initial.context,
  );
  const parameters: Record<string, unknown> = {
    assessmentId: input.assessmentId,
    candidateCharacterId: input.candidateCharacterId,
    qualificationId: input.qualificationId,
    expectedQualificationDefinitionVersion: input.expectedQualificationDefinitionVersion,
    expectedProfessionDefinitionVersion: input.expectedProfessionDefinitionVersion,
    issuerId: input.issuerId,
    assessmentKind: input.assessmentKind,
    score: input.score,
    assessedAtWorldHours: input.assessedAtWorldHours,
    actorCharacterId: input.actorCharacterId,
    reviewerCharacterIds: [...input.reviewerCharacterIds],
    evidenceReferenceIds: [...input.evidenceReferenceIds],
    expectedRevision: input.expectedRevision,
    requestId: input.requestId,
    nextRevision: preview.revision,
  };
  await dependencies.commitWorldCommand(
    'world.profession-qualification-assessment.record',
    'world-store:profession-qualification-assessment',
    parameters,
    () => {
      const latest = getCurrent();
      if (dependencies.getCommandActorCharacterId() !== commandActorCharacterId) {
        throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_COMMAND_ACTOR_MISMATCH');
      }
      if (latest.state.revision !== initial.state.revision
        || latest.world.professionDefinitionLibrary.revision !== initial.world.professionDefinitionLibrary.revision
        || latest.world.professionQualificationLibrary.revision !== initial.world.professionQualificationLibrary.revision
        || latest.world.professionQualificationIssuerRegistry.revision !== initial.world.professionQualificationIssuerRegistry.revision) {
        throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_CONTEXT_REVISION_CONFLICT');
      }
      const next = appendProfessionQualificationAssessmentEventV1(
        latest.state, { ...input, nowWorldHours: latest.nowWorldHours }, latest.context,
      );
      if (JSON.stringify(next) !== JSON.stringify(preview)) {
        throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_CONTEXT_REVISION_CONFLICT');
      }
      dependencies.setWorldState({ professionQualificationAssessmentLedger: next });
      const writeReadback = dependencies.getWorldState().professionQualificationAssessmentLedger
        || createEmptyProfessionQualificationAssessmentLedgerV1();
      if (JSON.stringify(writeReadback) !== JSON.stringify(next)) {
        throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_WRITE_READBACK_MISMATCH');
      }
      return next;
    },
  );
  const saved = getCurrent();
  const errors = validateProfessionQualificationAssessmentLedgerV1(saved.state, saved.context);
  if (errors.length || saved.state.revision !== preview.revision
    || JSON.stringify(saved.state) !== JSON.stringify(preview)) {
    throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_READBACK_MISMATCH:' + errors.join('|'));
  }
  return structuredClone(saved.state);
}
