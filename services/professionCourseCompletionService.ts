import type { Character } from '../types';
import {
  appendCharacterProfessionCourseCompletionReceiptV1,
  fingerprintProfessionCourseReferenceSnapshotV1,
  validateCharacterProfessionCourseCompletionLedgerV1,
  type ProfessionCourseCompletionReceiptV1,
} from '../domain/professionCourseCompletionLedger';
import {
  createProfessionCourseOfferingCompletionReceiptV1,
  createEmptyProfessionCourseOfferingStateV1,
  markProfessionCourseEnrollmentCompletedV1,
  type ProfessionCourseOfferingStateV1,
} from '../domain/professionCourseOfferingRuntime';
import { resolveProfessionDefinitionSnapshotForJobProfileV1 } from '../domain/professionJobProfileRules';
import { validateProfessionCareerCourseReferenceClosureV1 } from '../domain/professionCareerCourseReferenceClosure';
import { resolveProfessionCourseInstructorAuthorityV1 } from '../domain/professionCourseInstructorAuthority';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useWorldStore } from '../stores/useWorldStore';
import '../domain/v493ModelExtensions';
import '../domain/v511ModelExtensions';
import '../domain/v513ModelExtensions';

type WorldState = ReturnType<typeof useWorldStore.getState>;
type Offering = ProfessionCourseOfferingStateV1['offerings'][number];
type Course = NonNullable<WorldState['professionCourseLibrary']['records'][number]>['definition'];
type Profession = NonNullable<ReturnType<typeof resolveProfessionDefinitionSnapshotForJobProfileV1>>;

export type ProfessionCourseCompletionIssueResultV1 = {
  status: 'ISSUED' | 'ALREADY_ISSUED';
  characterId: string;
  offeringId: string;
  receiptId: string;
  idempotent: boolean;
};

interface PreparedCompletionV1 {
  expectedRevision: number;
  previousReceipts: ProfessionCourseCompletionReceiptV1[];
  nextReceipts: ProfessionCourseCompletionReceiptV1[];
  nextOfferingState: ProfessionCourseOfferingStateV1;
  receipt: ProfessionCourseCompletionReceiptV1;
  result: ProfessionCourseCompletionIssueResultV1;
}

function validateRequestId(value: string): void {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,159}$/u.test(value)) {
    throw new Error('PROFESSION_COURSE_COMPLETION_REQUEST_ID_INVALID');
  }
}

function worldTime(): number {
  const value = useGameStore.getState().gameTimeInHours;
  if (!Number.isFinite(value) || value < 0) throw new Error('PROFESSION_COURSE_COMPLETION_WORLD_TIME_INVALID');
  return value;
}

function currentOfferingState(world: WorldState): ProfessionCourseOfferingStateV1 {
  return world.professionCourseOfferingState || createEmptyProfessionCourseOfferingStateV1();
}

function findCharacter(characters: Character[], characterId: string): Character {
  const matches = characters.filter(row => row.characterId === characterId);
  if (matches.length !== 1) throw new Error(matches.length
    ? 'PROFESSION_COURSE_COMPLETION_CHARACTER_ID_AMBIGUOUS:' + characterId
    : 'PROFESSION_COURSE_COMPLETION_CHARACTER_NOT_FOUND:' + characterId);
  return matches[0];
}

function requireAliveInstructor(world: WorldState, characters: Character[],
  context: { offering: Offering; course: Course }, actorCharacterId: string, nowWorldHours: number): Character {
  const actor = findCharacter(characters, actorCharacterId);
  if (actor.lifeStatus !== 'alive') throw new Error('PROFESSION_COURSE_COMPLETION_ISSUER_NOT_ALIVE');
  if (!context.offering.instructorCharacterIds.includes(actorCharacterId)) {
    throw new Error('PROFESSION_COURSE_COMPLETION_ISSUER_NOT_ASSIGNED_INSTRUCTOR');
  }
  const authority = resolveProfessionCourseInstructorAuthorityV1({
    character: actor, course: context.course,
    countries: Array.isArray(world.countries) ? world.countries : [],
    issuerRegistry: world.professionQualificationIssuerRegistry, nowWorldHours,
  });
  if (authority.status !== 'ELIGIBLE') {
    throw new Error('PROFESSION_COURSE_COMPLETION_INSTRUCTOR_AUTHORITY_' + authority.status + ':' + authority.reasons.join('|'));
  }
  return actor;
}

function resolveCourse(world: WorldState, courseId: string, version: number): Course | null {
  return world.professionCourseLibrary.records.find(row =>
    row.definition.id === courseId && row.definition.definitionVersion === version)?.definition || null;
}

function resolveProfession(world: WorldState, professionId: string, version: number): Profession | null {
  return resolveProfessionDefinitionSnapshotForJobProfileV1(
    world.professionDefinitionLibrary, professionId, version,
  );
}

function resolveContext(world: WorldState, offeringId: string): {
  state: ProfessionCourseOfferingStateV1;
  offering: Offering;
  course: Course;
  profession: Profession;
} {
  const state = currentOfferingState(world);
  const offering = state.offerings.find(row => row.offeringId === offeringId);
  if (!offering) throw new Error('PROFESSION_COURSE_COMPLETION_OFFERING_NOT_FOUND');
  const course = resolveCourse(world, offering.courseDefinitionId, offering.courseDefinitionVersion);
  const profession = resolveProfession(world, offering.professionDefinitionId, offering.professionDefinitionVersion);
  if (!course || !profession) throw new Error('PROFESSION_COURSE_COMPLETION_PINNED_DEFINITION_NOT_FOUND');
  return { state, offering, course, profession };
}

function currentReceipts(character: Character): ProfessionCourseCompletionReceiptV1[] {
  const raw = character.professionCourseCompletionReceipts;
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error('CHARACTER_COURSE_LEDGER_CURRENT_INVALID:NOT_ARRAY');
  return structuredClone(raw);
}

function validateClosure(
  world: WorldState,
  characters: Character[],
  offeringState: ProfessionCourseOfferingStateV1,
  nowWorldHours: number,
): void {
  const closure = validateProfessionCareerCourseReferenceClosureV1({
    characters,
    professionDefinitionLibrary: world.professionDefinitionLibrary,
    professionCourseLibrary: world.professionCourseLibrary,
    offeringState,
    nowWorldHours,
  });
  if (!closure.ok) throw new Error('PROFESSION_COURSE_COMPLETION_REFERENCE_CLOSURE_FAILED:' + closure.errors.join('|'));
}

function resolvePriorRequest(
  world: WorldState,
  character: Character,
  offeringId: string,
  requestId: string,
  nowWorldHours: number,
): ProfessionCourseCompletionIssueResultV1 | null {
  const receipts = currentReceipts(character);
  const ledger = validateCharacterProfessionCourseCompletionLedgerV1({
    characterId: character.characterId || '',
    receipts,
    nowWorldHours,
  });
  if (!ledger.ok) throw new Error('CHARACTER_COURSE_LEDGER_CURRENT_INVALID:' + ledger.errors.join('|'));
  const prior = ledger.receipts.find(row => row.requestId === requestId);
  if (!prior) return null;
  if (prior.offeringId !== offeringId || prior.characterId !== character.characterId) {
    throw new Error('PROFESSION_COURSE_COMPLETION_REQUEST_CONFLICT');
  }
  const offering = currentOfferingState(world).offerings.find(row => row.offeringId === offeringId);
  const enrollment = offering?.enrollments.find(row => row.characterId === character.characterId);
  if (!offering || offering.status !== 'completed' || enrollment?.status !== 'completed'
    || enrollment.completionReceiptId !== prior.receiptId) {
    throw new Error('PROFESSION_COURSE_COMPLETION_IDEMPOTENCY_STATE_MISMATCH');
  }
  return {
    status: 'ALREADY_ISSUED',
    characterId: character.characterId || '',
    offeringId,
    receiptId: prior.receiptId,
    idempotent: true,
  };
}

/**
 * Issues one immutable course receipt and closes its Offering enrollment in
 * the same TurnTransaction. The receipt and the Offering completion pointer
 * are a single cross-store fact; neither may commit without the other.
 */
export async function issueProfessionCourseCompletionReceiptAuthoritativelyV1(input: {
  requestId: string;
  actorCharacterId: string;
  characterId: string;
  offeringId: string;
}): Promise<ProfessionCourseCompletionIssueResultV1> {
  validateRequestId(input.requestId);
  for (const [key, value] of Object.entries({
    actorCharacterId: input.actorCharacterId, characterId: input.characterId, offeringId: input.offeringId,
  })) {
    if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,159}$/u.test(value)) {
      throw new Error('PROFESSION_COURSE_COMPLETION_' + key.toUpperCase() + '_INVALID');
    }
  }

  const initialWorldHours = worldTime();
  const initialWorld = useWorldStore.getState();
  const initialCharacters = useCharacterStore.getState().getAllCharacters();
  const initialStudent = findCharacter(initialCharacters, input.characterId);
  const initialContext = resolveContext(initialWorld, input.offeringId);
  requireAliveInstructor(initialWorld, initialCharacters, initialContext, input.actorCharacterId, initialWorldHours);
  const prior = resolvePriorRequest(initialWorld, initialStudent, input.offeringId, input.requestId, initialWorldHours);
  if (prior) {
    validateClosure(initialWorld, initialCharacters, currentOfferingState(initialWorld), initialWorldHours);
    return prior;
  }
  if (initialContext.offering.status !== 'completed') {
    throw new Error('PROFESSION_COURSE_COMPLETION_OFFERING_NOT_COMPLETED');
  }
  const initialEnrollment = initialContext.offering.enrollments.find(row => row.characterId === input.characterId);
  if (!initialEnrollment || initialEnrollment.status !== 'enrolled') {
    throw new Error('PROFESSION_COURSE_COMPLETION_ENROLLMENT_NOT_ISSUABLE');
  }

  const receiptId = 'course-completion:' + fingerprintProfessionCourseReferenceSnapshotV1([
    input.requestId, input.characterId, input.offeringId,
  ]);
  const commandId = 'profession-course-completion:' + fingerprintProfessionCourseReferenceSnapshotV1([
    input.requestId, input.characterId, input.offeringId,
  ]);
  let prepared: PreparedCompletionV1 | null = null;

  const result = await executeAuthoritativeMutation<ProfessionCourseCompletionIssueResultV1>({
    mode: 'interaction',
    commandType: 'character.profession-course.completion.record',
    actorId: input.actorCharacterId,
    targetId: input.characterId,
    commandId,
    origin: 'profession-course:completion-ledger:store',
    parameters: {
      requestId: input.requestId,
      characterId: input.characterId,
      offeringId: input.offeringId,
      receiptId,
    },
    beforeExecute: async () => {
      if (worldTime() !== initialWorldHours) throw new Error('PROFESSION_COURSE_COMPLETION_WORLD_TIME_CHANGED');
      const world = useWorldStore.getState();
      const characters = useCharacterStore.getState().getAllCharacters();
      const student = findCharacter(characters, input.characterId);
      const context = resolveContext(world, input.offeringId);
      requireAliveInstructor(world, characters, context, input.actorCharacterId, initialWorldHours);
      if (context.offering.status !== 'completed') throw new Error('PROFESSION_COURSE_COMPLETION_OFFERING_NOT_COMPLETED');
      const enrollment = context.offering.enrollments.find(row => row.characterId === input.characterId);
      if (!enrollment || enrollment.status !== 'enrolled') {
        throw new Error('PROFESSION_COURSE_COMPLETION_ENROLLMENT_NOT_ISSUABLE');
      }

      const previousReceipts = currentReceipts(student);
      const ledger = validateCharacterProfessionCourseCompletionLedgerV1({
        characterId: input.characterId, receipts: previousReceipts, nowWorldHours: initialWorldHours,
      });
      if (!ledger.ok) throw new Error('CHARACTER_COURSE_LEDGER_CURRENT_INVALID:' + ledger.errors.join('|'));
      if (ledger.receipts.some(row => row.requestId === input.requestId || row.receiptId === receiptId)) {
        throw new Error('PROFESSION_COURSE_COMPLETION_REQUEST_ALREADY_USED');
      }

      const receipt = createProfessionCourseOfferingCompletionReceiptV1({
        state: context.state,
        offeringId: input.offeringId,
        characterId: input.characterId,
        course: context.course,
        profession: context.profession,
        issuedByCharacterId: input.actorCharacterId,
        receiptId,
        requestId: input.requestId,
        nowWorldHours: initialWorldHours,
      });
      const nextReceipts = appendCharacterProfessionCourseCompletionReceiptV1({
        characterId: input.characterId,
        current: previousReceipts,
        receipt,
        nowWorldHours: initialWorldHours,
      });
      const nextOfferingState = markProfessionCourseEnrollmentCompletedV1({
        state: context.state,
        offeringId: input.offeringId,
        characterId: input.characterId,
        completionReceiptId: receiptId,
      });
      const nextCharacters = characters.map(row => row.characterId === input.characterId
        ? { ...row, professionCourseCompletionReceipts: nextReceipts } : row);
      validateClosure(world, nextCharacters, nextOfferingState, initialWorldHours);
      prepared = {
        expectedRevision: context.state.revision,
        previousReceipts,
        nextReceipts,
        nextOfferingState,
        receipt,
        result: {
          status: 'ISSUED', characterId: input.characterId,
          offeringId: input.offeringId, receiptId, idempotent: false,
        },
      };
    },
    mutate: () => {
      if (!prepared) throw new Error('PROFESSION_COURSE_COMPLETION_NOT_PREPARED');
      const world = useWorldStore.getState();
      const currentState = currentOfferingState(world);
      if (currentState.revision !== prepared.expectedRevision) {
        throw new Error('PROFESSION_COURSE_COMPLETION_OFFERING_REVISION_CONFLICT');
      }
      const student = findCharacter(useCharacterStore.getState().getAllCharacters(), input.characterId);
      if (fingerprintProfessionCourseReferenceSnapshotV1(currentReceipts(student))
        !== fingerprintProfessionCourseReferenceSnapshotV1(prepared.previousReceipts)) {
        throw new Error('PROFESSION_COURSE_COMPLETION_CHARACTER_LEDGER_CONFLICT');
      }
      useCharacterStore.getState()._internal_updateCharacter(input.characterId, {
        professionCourseCompletionReceipts: prepared.nextReceipts,
      }, {
        origin: 'profession-course:completion-ledger:store',
        commandType: 'character.profession-course.completion.record',
        parameters: { requestId: input.requestId, offeringId: input.offeringId, receiptId },
      });
      useWorldStore.setState({ professionCourseOfferingState: prepared.nextOfferingState });
      const readbackStudent = findCharacter(useCharacterStore.getState().getAllCharacters(), input.characterId);
      const readbackWorld = useWorldStore.getState();
      const readbackState = currentOfferingState(readbackWorld);
      const readbackReceipts = currentReceipts(readbackStudent);
      const readbackEnrollment = readbackState.offerings.find(row => row.offeringId === input.offeringId)
        ?.enrollments.find(row => row.characterId === input.characterId);
      if (readbackReceipts.find(row => row.receiptId === receiptId)?.evidenceFingerprint !== prepared.receipt.evidenceFingerprint
        || readbackEnrollment?.status !== 'completed' || readbackEnrollment.completionReceiptId !== receiptId) {
        throw new Error('PROFESSION_COURSE_COMPLETION_CROSS_STORE_READBACK_FAILED');
      }
      validateClosure(readbackWorld, useCharacterStore.getState().getAllCharacters(), readbackState, worldTime());
      return prepared.result;
    },
  });

  const committedWorld = useWorldStore.getState();
  const committedStudent = findCharacter(useCharacterStore.getState().getAllCharacters(), input.characterId);
  const committedReceipt = currentReceipts(committedStudent).find(row => row.receiptId === receiptId);
  const committedEnrollment = currentOfferingState(committedWorld).offerings.find(row => row.offeringId === input.offeringId)
    ?.enrollments.find(row => row.characterId === input.characterId);
  if (!committedReceipt || committedEnrollment?.status !== 'completed'
    || committedEnrollment.completionReceiptId !== receiptId) {
    throw new Error('PROFESSION_COURSE_COMPLETION_COMMITTED_READBACK_FAILED');
  }
  validateClosure(committedWorld, useCharacterStore.getState().getAllCharacters(),
    currentOfferingState(committedWorld), worldTime());
  return result;
}
