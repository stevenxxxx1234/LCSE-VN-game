import type { Character, Item } from '../types';
import {
  appendProfessionCourseOfferingV1, completeProfessionCourseOfferingV1, completeProfessionCourseSessionV1,
  createEmptyProfessionCourseOfferingStateV1, createProfessionCourseOfferingV1, enrollProfessionCourseCandidateV1,
  recordProfessionCourseAttendanceV1,
  recordProfessionCourseAssessmentV1, startProfessionCourseSessionV1, withdrawProfessionCourseEnrollmentV1,
  type ProfessionCourseOfferingStateV1,
} from '../domain/professionCourseOfferingRuntime';
import { resolveProfessionDefinitionSnapshotForJobProfileV1 } from '../domain/professionJobProfileRules';
import { resolveCurrentProfessionFacilityCatalogV1 } from '../domain/professionFacilityCatalog';
import {
  resolveCharacterProfessionCareerProgressionV1, validateCharacterProfessionCareerProgressionLedgerV1,
  validateProfessionCareerProgressionForDefinitionV1,
} from '../domain/professionCareerProgressionRules';
import { validateProfessionCareerCourseReferenceClosureV1 } from '../domain/professionCareerCourseReferenceClosure';
import { evaluateProfessionCourseEnrollmentEligibilityV1, fingerprintProfessionCourseReferenceSnapshotV1 } from '../domain/professionCourseCompletionLedger';
import { resolveProfessionCourseInstructorAuthorityV1 } from '../domain/professionCourseInstructorAuthority';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useWorldStore } from '../stores/useWorldStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { useSystemInventoryStore } from '../stores/useSystemInventoryStore';
import { validateUniqueItemOwnership } from '../domain/itemOwnership';
import {
  createEmptyProfessionBookItemBindingStateV1,
  resolveProfessionBookEnrollmentEvidenceV1,
} from '../domain/professionBookItemBindingRules';
import {
  createEmptyProfessionToolItemBindingStateV1,
  resolveProfessionToolEnrollmentEvidenceV1,
} from '../domain/professionToolItemBindingRules';
import '../domain/v493ModelExtensions';
import '../domain/v511ModelExtensions';
import '../domain/v513ModelExtensions';

type WorldState = ReturnType<typeof useWorldStore.getState>;
type CourseDefinition = NonNullable<WorldState['professionCourseLibrary']['records'][number]['definition']>;
type ProfessionDefinition = ReturnType<typeof resolveProfessionDefinitionSnapshotForJobProfileV1>;
type Offering = ProfessionCourseOfferingStateV1['offerings'][number];
type OfferingSessionPlan = Parameters<typeof createProfessionCourseOfferingV1>[0]['sessions'][number];
type EnrollmentEvidence = Parameters<typeof enrollProfessionCourseCandidateV1>[0]['evidence'];
type ServiceResult = {
  status: 'CREATED' | 'ENROLLED' | 'WITHDRAWN' | 'SESSION_STARTED' | 'SESSION_COMPLETED'
    | 'ATTENDANCE_RECORDED' | 'ASSESSMENT_RECORDED' | 'OFFERING_COMPLETED';
  offeringId: string; characterId?: string; sessionId?: string; assessmentId?: string; outcome?: 'passed' | 'failed';
};
type EnrolledMutationResult = { status: 'ENROLLED'; offeringId: string; characterId: string; reasons: string[] };
export type ProfessionCourseEnrollmentAttemptV1 = EnrolledMutationResult
  | { status: 'BLOCKED' | 'UNKNOWN'; offeringId: string; characterId: string; reasons: string[] };

function worldTime(): number {
  const value = useGameStore.getState().gameTimeInHours;
  if (!Number.isFinite(value) || value < 0) throw new Error('PROFESSION_COURSE_WORLD_TIME_INVALID');
  return value;
}
function currentOfferingState(world: WorldState): ProfessionCourseOfferingStateV1 {
  return world.professionCourseOfferingState || createEmptyProfessionCourseOfferingStateV1();
}
function findCharacter(characters: Character[], characterId: string): Character {
  const matches = characters.filter(row => row.characterId === characterId);
  if (matches.length !== 1) throw new Error(matches.length
    ? 'PROFESSION_COURSE_CHARACTER_ID_AMBIGUOUS:' + characterId
    : 'PROFESSION_COURSE_CHARACTER_NOT_FOUND:' + characterId);
  return matches[0];
}
function requireAliveCharacter(characters: Character[], characterId: string): Character {
  const character = findCharacter(characters, characterId);
  if (character.lifeStatus !== 'alive') throw new Error('PROFESSION_COURSE_ACTOR_NOT_ALIVE:' + characterId);
  return character;
}
function assertCourseInstructorAuthority(world: WorldState, instructor: Character, course: CourseDefinition, nowWorldHours: number) {
  const result = resolveProfessionCourseInstructorAuthorityV1({
    character: instructor, course,
    countries: Array.isArray(world.countries) ? world.countries : [],
    issuerRegistry: world.professionQualificationIssuerRegistry, nowWorldHours,
  });
  if (result.status !== 'ELIGIBLE') {
    throw new Error('PROFESSION_COURSE_INSTRUCTOR_AUTHORITY_' + result.status + ':' + result.reasons.join('|'));
  }
  return result.evidence;
}
function resolveCourse(world: WorldState, courseId: string, version: number): CourseDefinition | null {
  return world.professionCourseLibrary.records.find(row =>
    row.definition.id === courseId && row.definition.definitionVersion === version)?.definition || null;
}
function resolveProfession(world: WorldState, professionId: string, version: number): ProfessionDefinition {
  return resolveProfessionDefinitionSnapshotForJobProfileV1(world.professionDefinitionLibrary, professionId, version);
}
function resolveOfferingContext(world: WorldState, offeringId: string): {
  state: ProfessionCourseOfferingStateV1; offering: Offering; course: CourseDefinition;
  profession: NonNullable<ProfessionDefinition>;
} {
  const state = currentOfferingState(world);
  const offering = state.offerings.find(row => row.offeringId === offeringId);
  if (!offering) throw new Error('PROFESSION_COURSE_OFFERING_NOT_FOUND:' + offeringId);
  const course = resolveCourse(world, offering.courseDefinitionId, offering.courseDefinitionVersion);
  const profession = resolveProfession(world, offering.professionDefinitionId, offering.professionDefinitionVersion);
  if (!course || !profession) throw new Error('PROFESSION_COURSE_PINNED_DEFINITION_NOT_FOUND:' + offeringId);
  return { state, offering, course, profession };
}
function validateRequestId(value: string): void {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,159}$/u.test(value)) {
    throw new Error('PROFESSION_COURSE_REQUEST_ID_INVALID');
  }
}
function validatePostState(world: WorldState, characters: Character[], state: ProfessionCourseOfferingStateV1, nowWorldHours: number): void {
  const closure = validateProfessionCareerCourseReferenceClosureV1({
    characters, professionDefinitionLibrary: world.professionDefinitionLibrary,
    professionCourseLibrary: world.professionCourseLibrary, offeringState: state, nowWorldHours,
  });
  if (!closure.ok) throw new Error('PROFESSION_COURSE_REFERENCE_CLOSURE_FAILED:' + closure.errors.join('|'));
}
interface PreparedMutation<T> { expectedRevision: number; nextState: ProfessionCourseOfferingStateV1; result: T; }
async function commitOfferingMutation<T>(input: {
  action: string; requestId: string; actorCharacterId: string; targetCharacterId: string;
  parameters: Record<string, unknown>;
  prepare: (world: WorldState, characters: Character[], nowWorldHours: number, state: ProfessionCourseOfferingStateV1) => {
    state: ProfessionCourseOfferingStateV1; result: T;
  };
  verify: (state: ProfessionCourseOfferingStateV1, result: T) => void;
}): Promise<T> {
  validateRequestId(input.requestId);
  const initialWorldHours = worldTime();
  let prepared: PreparedMutation<T> | null = null;
  const commandId = 'profession-course-offering:' + fingerprintProfessionCourseReferenceSnapshotV1([input.action, input.requestId]);
  const result = await executeAuthoritativeMutation<T>({
    mode: 'interaction', commandType: 'world.profession-course.offering.mutate',
    actorId: input.actorCharacterId, targetId: input.targetCharacterId, commandId,
    origin: 'profession-course:offering:runtime',
    parameters: { action: input.action, requestId: input.requestId, ...input.parameters },
    beforeExecute: async () => {
      if (worldTime() !== initialWorldHours) throw new Error('PROFESSION_COURSE_WORLD_TIME_CHANGED');
      const world = useWorldStore.getState();
      const characters = useCharacterStore.getState().getAllCharacters();
      const current = currentOfferingState(world);
      const next = input.prepare(world, characters, initialWorldHours, current);
      validatePostState(world, characters, next.state, initialWorldHours);
      prepared = { expectedRevision: current.revision, nextState: next.state, result: next.result };
    },
    mutate: () => {
      if (!prepared) throw new Error('PROFESSION_COURSE_MUTATION_NOT_PREPARED');
      const current = currentOfferingState(useWorldStore.getState());
      if (current.revision !== prepared.expectedRevision) throw new Error('PROFESSION_COURSE_OFFERING_REVISION_CONFLICT');
      useWorldStore.setState({ professionCourseOfferingState: prepared.nextState });
      const readback = currentOfferingState(useWorldStore.getState());
      if (JSON.stringify(readback) !== JSON.stringify(prepared.nextState)) throw new Error('PROFESSION_COURSE_OFFERING_READBACK_MISMATCH');
      return prepared.result;
    },
  });
  const world = useWorldStore.getState();
  const state = currentOfferingState(world);
  input.verify(state, result);
  validatePostState(world, useCharacterStore.getState().getAllCharacters(), state, worldTime());
  return result;
}
function materializeEnrollmentEvidence(world: WorldState, characters: Character[], character: Character,
  course: CourseDefinition, profession: NonNullable<ProfessionDefinition>, nowWorldHours: number):
  { evidence: EnrollmentEvidence; currentCareerGrade?: number } | { unknown: string[] } {
  const rawLedger = character.professionCareerProgressions === undefined ? [] : character.professionCareerProgressions;
  const careerLedger = validateCharacterProfessionCareerProgressionLedgerV1({
    characterId: character.characterId!, progressions: rawLedger, nowWorldHours,
  });
  if (!careerLedger.ok) return { unknown: careerLedger.errors };
  const progression = resolveCharacterProfessionCareerProgressionV1(character, profession.id, profession.definitionVersion);
  if (progression) {
    const errors = validateProfessionCareerProgressionForDefinitionV1({ progression, profession, nowWorldHours });
    if (errors.length) return { unknown: errors };
  }
  const evidence: EnrollmentEvidence = {};
  if (progression) evidence.currentCareerGrade = progression.currentCareerGrade;
  if (course.prerequisiteCourseIds.length && Array.isArray(character.professionCourseCompletionReceipts)) {
    evidence.priorCourseReceipts = character.professionCourseCompletionReceipts;
  }
  if (course.requiredQualificationIds.length && Array.isArray(character.professionQualificationCredentials)) {
    evidence.qualificationCredentials = character.professionQualificationCredentials;
  }
  if (course.requiredBookIds.length) {
    try {
      const protagonistId = useCharacterStore.getState().protagonistId;
      const inventory = useInventoryStore.getState().inventory;
      const characterInventories = useCharacterInventoryStore.getState().inventories;
      const systemInventory = useSystemInventoryStore.getState().inventory;
      const ownership = validateUniqueItemOwnership(inventory, characters, characterInventories, systemInventory);
      if (!ownership.ok) return { unknown: ['PROFESSION_BOOK_OWNERSHIP_GRAPH_INVALID:' + (ownership.error || 'UNKNOWN')] };
      const ownerBag = character.characterId === protagonistId
        ? inventory : (characterInventories[character.characterId!] || []);
      const ownerEquipment = Object.values(character.equipment || {}).filter((item): item is Item => !!item);
      const allItems = [
        ...inventory, ...Object.values(characterInventories).flat(), ...systemInventory,
        ...characters.flatMap(row => Object.values(row.equipment || {}).filter((item): item is NonNullable<typeof item> => !!item)),
      ];
      const resolution = resolveProfessionBookEnrollmentEvidenceV1({
        state: world.professionBookItemBindingState === undefined
          ? createEmptyProfessionBookItemBindingStateV1() : world.professionBookItemBindingState,
        bookLibrary: world.professionBookLibrary,
        professionLibrary: world.professionDefinitionLibrary,
        requiredBookIds: course.requiredBookIds,
        ownedItems: [...ownerBag, ...ownerEquipment],
        allItems,
      });
      if (resolution.status !== 'RESOLVED') {
        return { unknown: ['PROFESSION_BOOK_EVIDENCE_' + resolution.status + ':' + resolution.reasons.join('|')] };
      }
      evidence.ownedBookIds = resolution.ownedBookIds;
    } catch (error) {
      return { unknown: ['PROFESSION_BOOK_EVIDENCE_UNAVAILABLE:' + (error instanceof Error ? error.message : String(error))] };
    }
  }
  if (course.requiredToolIds.length) {
    try {
      const protagonistId = useCharacterStore.getState().protagonistId;
      const inventory = useInventoryStore.getState().inventory;
      const characterInventories = useCharacterInventoryStore.getState().inventories;
      const systemInventory = useSystemInventoryStore.getState().inventory;
      const ownership = validateUniqueItemOwnership(inventory, characters, characterInventories, systemInventory);
      if (!ownership.ok) return { unknown: ['PROFESSION_TOOL_OWNERSHIP_GRAPH_INVALID:' + (ownership.error || 'UNKNOWN')] };
      const ownerBag = character.characterId === protagonistId
        ? inventory : (characterInventories[character.characterId!] || []);
      const ownerEquipment = Object.values(character.equipment || {}).filter((item): item is Item => !!item);
      const allItems = [
        ...inventory, ...Object.values(characterInventories).flat(), ...systemInventory,
        ...characters.flatMap(row => Object.values(row.equipment || {}).filter((item): item is NonNullable<typeof item> => !!item)),
      ];
      const resolution = resolveProfessionToolEnrollmentEvidenceV1({
        state: world.professionToolItemBindingState === undefined
          ? createEmptyProfessionToolItemBindingStateV1() : world.professionToolItemBindingState,
        toolLibrary: world.professionToolLibrary,
        professionLibrary: world.professionDefinitionLibrary,
        requiredToolIds: course.requiredToolIds,
        ownedItems: [...ownerBag, ...ownerEquipment],
        allItems,
      });
      if (resolution.status !== 'RESOLVED') {
        return { unknown: ['PROFESSION_TOOL_EVIDENCE_' + resolution.status + ':' + resolution.reasons.join('|')] };
      }
      evidence.ownedToolIds = resolution.ownedToolIds;
    } catch (error) {
      return { unknown: ['PROFESSION_TOOL_EVIDENCE_UNAVAILABLE:' + (error instanceof Error ? error.message : String(error))] };
    }
  }
  // No facility claim is emitted here; enrollmentEligibility rejects non-empty facility references above.
  return { evidence, currentCareerGrade: progression?.currentCareerGrade };
}
function enrollmentEligibility(world: WorldState, characters: Character[], character: Character,
  course: CourseDefinition, profession: NonNullable<ProfessionDefinition>, offering: Offering, nowWorldHours: number):
  { status: 'ELIGIBLE' | 'BLOCKED' | 'UNKNOWN'; reasons: string[]; evidence?: EnrollmentEvidence; currentCareerGrade?: number } {
  if (!character.characterId || !character.lifeStatus) return { status: 'UNKNOWN', reasons: ['CHARACTER_LIFE_STATUS_OR_ID_UNKNOWN'] };
  if (!Array.isArray(offering.facilityIds)) {
    return { status: 'UNKNOWN', reasons: ['FACILITY_REFERENCE_SNAPSHOT_UNKNOWN'] };
  }
  if (offering.facilityIds.length > 0) {
    // A blueprint reference is not proof of a physical instance or this Character's access right.
    // Until Spatial Graph/Facility instances and Character-bound access evidence exist, do not enroll.
    return { status: 'UNKNOWN', reasons: ['FACILITY_ACCESS_EVIDENCE_NOT_MATERIALIZED'] };
  }
  const materialized = materializeEnrollmentEvidence(world, characters, character, course, profession, nowWorldHours);
  if ('unknown' in materialized) return { status: 'UNKNOWN', reasons: materialized.unknown };
  const eligibility = evaluateProfessionCourseEnrollmentEligibilityV1({
    character: { characterId: character.characterId, lifeStatus: character.lifeStatus, currentCareerGrade: materialized.currentCareerGrade },
    course, profession, evidence: materialized.evidence, nowWorldHours, courseStartAtWorldHours: offering.startsAtWorldHours,
  });
  return { status: eligibility.status, reasons: eligibility.reasons, evidence: materialized.evidence,
    currentCareerGrade: materialized.currentCareerGrade };
}

export function createProfessionCourseOfferingAuthoritativelyV1(input: {
  requestId: string; actorCharacterId: string; offeringId: string; courseId: string;
  courseDefinitionVersion: number; professionDefinitionId: string; professionDefinitionVersion: number;
  deliveryMode: Parameters<typeof createProfessionCourseOfferingV1>[0]['deliveryMode'];
  enrollmentOpenAtWorldHours: number; enrollmentCloseAtWorldHours: number;
  instructorCharacterIds: string[]; facilityIds: string[]; sessions: readonly OfferingSessionPlan[];
}): Promise<ServiceResult> {
  return commitOfferingMutation({
    action: 'create', requestId: input.requestId, actorCharacterId: input.actorCharacterId, targetCharacterId: input.actorCharacterId,
    parameters: { offeringId: input.offeringId, courseId: input.courseId, courseDefinitionVersion: input.courseDefinitionVersion,
      professionDefinitionId: input.professionDefinitionId, professionDefinitionVersion: input.professionDefinitionVersion,
      deliveryMode: input.deliveryMode, enrollmentOpenAtWorldHours: input.enrollmentOpenAtWorldHours,
      enrollmentCloseAtWorldHours: input.enrollmentCloseAtWorldHours, instructorCharacterIds: input.instructorCharacterIds,
      facilityIds: input.facilityIds, sessions: input.sessions },
    prepare: (world, characters, now, state) => {
      requireAliveCharacter(characters, input.actorCharacterId);
      const course = resolveCourse(world, input.courseId, input.courseDefinitionVersion);
      const profession = resolveProfession(world, input.professionDefinitionId, input.professionDefinitionVersion);
      if (!course || !profession || course.lifecycle !== 'active' || profession.lifecycle !== 'active') {
        throw new Error('PROFESSION_COURSE_ACTIVE_PINNED_DEFINITIONS_REQUIRED');
      }
      for (const instructorId of input.instructorCharacterIds) {
        const instructor = requireAliveCharacter(characters, instructorId);
        assertCourseInstructorAuthority(world, instructor, course, now);
      }
      if (input.facilityIds.length) {
        const facilities = resolveCurrentProfessionFacilityCatalogV1(world.professionFacilityLibrary, world.professionDefinitionLibrary);
        for (const facilityId of input.facilityIds) {
          const facility = facilities.find(row => row.id === facilityId && row.lifecycle === 'active'
            && row.professionDefinitionId === profession.id && row.professionDefinitionVersion === profession.definitionVersion);
          if (!facility) throw new Error('PROFESSION_COURSE_ACTIVE_FACILITY_NOT_FOUND:' + facilityId);
        }
      }
      const offering = createProfessionCourseOfferingV1({
        offeringId: input.offeringId, createdByCharacterId: input.actorCharacterId, course, profession,
        deliveryMode: input.deliveryMode, enrollmentOpenAtWorldHours: input.enrollmentOpenAtWorldHours,
        enrollmentCloseAtWorldHours: input.enrollmentCloseAtWorldHours, instructorCharacterIds: input.instructorCharacterIds,
        facilityIds: input.facilityIds, sessions: input.sessions, createdAtWorldHours: now,
      });
      const nextState = appendProfessionCourseOfferingV1({ state, offering, course, profession, nowWorldHours: now });
      return { state: nextState, result: { status: 'CREATED', offeringId: input.offeringId } as ServiceResult };
    },
    verify: state => { if (!state.offerings.some(row => row.offeringId === input.offeringId)) throw new Error('PROFESSION_COURSE_OFFERING_CREATE_READBACK_FAILED'); },
  });
}

export async function enrollCharacterInProfessionCourseOfferingV1(input: {
  requestId: string; characterId: string; offeringId: string;
}): Promise<ProfessionCourseEnrollmentAttemptV1> {
  validateRequestId(input.requestId);
  const world = useWorldStore.getState(), characters = useCharacterStore.getState().getAllCharacters();
  const character = findCharacter(characters, input.characterId);
  if (character.lifeStatus !== 'alive') return { status: character.lifeStatus ? 'BLOCKED' : 'UNKNOWN',
    offeringId: input.offeringId, characterId: input.characterId, reasons: ['CHARACTER_NOT_ALIVE_OR_LIFE_STATUS_UNKNOWN'] };
  const context = resolveOfferingContext(world, input.offeringId);
  const initialEligibility = enrollmentEligibility(world, characters, character, context.course, context.profession, context.offering, worldTime());
  if (initialEligibility.status !== 'ELIGIBLE' || !initialEligibility.evidence) {
    return { status: initialEligibility.status === 'ELIGIBLE' ? 'UNKNOWN' : initialEligibility.status,
      offeringId: input.offeringId, characterId: input.characterId, reasons: initialEligibility.reasons };
  }
  return commitOfferingMutation<EnrolledMutationResult>({
    action: 'enroll', requestId: input.requestId, actorCharacterId: input.characterId, targetCharacterId: input.characterId,
    parameters: { offeringId: input.offeringId, characterId: input.characterId },
    prepare: (latestWorld, latestCharacters, now, state) => {
      const latestCharacter = requireAliveCharacter(latestCharacters, input.characterId);
      const latestContext = resolveOfferingContext(latestWorld, input.offeringId);
      const eligibility = enrollmentEligibility(latestWorld, latestCharacters, latestCharacter, latestContext.course, latestContext.profession, latestContext.offering, now);
      if (eligibility.status !== 'ELIGIBLE' || !eligibility.evidence) {
        throw new Error('PROFESSION_COURSE_ENROLLMENT_REVALIDATION_FAILED:' + eligibility.status + ':' + eligibility.reasons.join('|'));
      }
      const enrolled = enrollProfessionCourseCandidateV1({ state, offeringId: input.offeringId, course: latestContext.course,
        profession: latestContext.profession, character: { characterId: input.characterId, lifeStatus: 'alive',
          currentCareerGrade: eligibility.currentCareerGrade }, evidence: eligibility.evidence, nowWorldHours: now });
      if (enrolled.eligibility.status !== 'ELIGIBLE') throw new Error('PROFESSION_COURSE_ENROLLMENT_NOT_ELIGIBLE');
      return { state: enrolled.state, result: { status: 'ENROLLED', offeringId: input.offeringId,
        characterId: input.characterId, reasons: [] } };
    },
    verify: state => { if (!state.offerings.find(row => row.offeringId === input.offeringId)?.enrollments
      .some(row => row.characterId === input.characterId)) throw new Error('PROFESSION_COURSE_ENROLLMENT_READBACK_FAILED'); },
  });
}

export function withdrawCharacterFromProfessionCourseOfferingV1(input: {
  requestId: string; characterId: string; offeringId: string;
}): Promise<ServiceResult> {
  return commitOfferingMutation({
    action: 'withdraw', requestId: input.requestId, actorCharacterId: input.characterId, targetCharacterId: input.characterId,
    parameters: { offeringId: input.offeringId, characterId: input.characterId },
    prepare: (_world, characters, now, state) => {
      requireAliveCharacter(characters, input.characterId);
      const nextState = withdrawProfessionCourseEnrollmentV1({ state, offeringId: input.offeringId,
        characterId: input.characterId, nowWorldHours: now });
      return { state: nextState, result: { status: 'WITHDRAWN', offeringId: input.offeringId,
        characterId: input.characterId } as ServiceResult };
    },
    verify: state => {
      const enrollment = state.offerings.find(row => row.offeringId === input.offeringId)?.enrollments.find(row => row.characterId === input.characterId);
      if (enrollment?.status !== 'withdrawn') throw new Error('PROFESSION_COURSE_WITHDRAW_READBACK_FAILED');
    },
  });
}
function requireOfferingInstructor(world: WorldState, characters: Character[],
  context: { offering: Offering; course: CourseDefinition }, actorId: string, nowWorldHours: number): void {
  const actor = requireAliveCharacter(characters, actorId);
  if (!context.offering.instructorCharacterIds.includes(actorId)) {
    throw new Error('PROFESSION_COURSE_ACTOR_NOT_ASSIGNED_INSTRUCTOR');
  }
  assertCourseInstructorAuthority(world, actor, context.course, nowWorldHours);
}
export function startProfessionCourseSessionAuthoritativelyV1(input: {
  requestId: string; actorCharacterId: string; offeringId: string; sessionId: string;
}): Promise<ServiceResult> {
  return commitOfferingMutation({
    action: 'start-session', requestId: input.requestId, actorCharacterId: input.actorCharacterId,
    targetCharacterId: input.actorCharacterId, parameters: { offeringId: input.offeringId, sessionId: input.sessionId },
    prepare: (world, characters, now, state) => {
      const context = resolveOfferingContext(world, input.offeringId);
      requireOfferingInstructor(world, characters, context, input.actorCharacterId, now);
      return { state: startProfessionCourseSessionV1({ state, offeringId: input.offeringId, sessionId: input.sessionId, nowWorldHours: now }),
        result: { status: 'SESSION_STARTED', offeringId: input.offeringId, sessionId: input.sessionId } as ServiceResult };
    },
    verify: state => {
      const session = state.offerings.find(row => row.offeringId === input.offeringId)?.sessions.find(row => row.sessionId === input.sessionId);
      if (session?.actualStartWorldHours === undefined) throw new Error('PROFESSION_COURSE_SESSION_START_READBACK_FAILED');
    },
  });
}
export function completeProfessionCourseSessionAuthoritativelyV1(input: {
  requestId: string; actorCharacterId: string; offeringId: string; sessionId: string;
}): Promise<ServiceResult> {
  return commitOfferingMutation({
    action: 'complete-session', requestId: input.requestId, actorCharacterId: input.actorCharacterId,
    targetCharacterId: input.actorCharacterId, parameters: { offeringId: input.offeringId, sessionId: input.sessionId },
    prepare: (world, characters, now, state) => {
      const context = resolveOfferingContext(world, input.offeringId);
      requireOfferingInstructor(world, characters, context, input.actorCharacterId, now);
      return { state: completeProfessionCourseSessionV1({ state, offeringId: input.offeringId, sessionId: input.sessionId, nowWorldHours: now }),
        result: { status: 'SESSION_COMPLETED', offeringId: input.offeringId, sessionId: input.sessionId } as ServiceResult };
    },
    verify: state => {
      const session = state.offerings.find(row => row.offeringId === input.offeringId)?.sessions.find(row => row.sessionId === input.sessionId);
      if (session?.actualEndWorldHours === undefined) throw new Error('PROFESSION_COURSE_SESSION_COMPLETE_READBACK_FAILED');
    },
  });
}
export function recordProfessionCourseAttendanceAuthoritativelyV1(input: {
  requestId: string; actorCharacterId: string; offeringId: string; sessionId: string; attendanceId: string;
  characterId: string; attendedStartWorldHours: number; attendedEndWorldHours: number;
}): Promise<ServiceResult> {
  return commitOfferingMutation({
    action: 'record-attendance', requestId: input.requestId, actorCharacterId: input.actorCharacterId,
    targetCharacterId: input.characterId,
    parameters: { offeringId: input.offeringId, sessionId: input.sessionId, attendanceId: input.attendanceId,
      characterId: input.characterId, attendedStartWorldHours: input.attendedStartWorldHours,
      attendedEndWorldHours: input.attendedEndWorldHours },
    prepare: (world, characters, now, state) => {
      const context = resolveOfferingContext(world, input.offeringId);
      requireOfferingInstructor(world, characters, context, input.actorCharacterId, now);
      findCharacter(characters, input.characterId);
      const nextState = recordProfessionCourseAttendanceV1({ state, offeringId: input.offeringId, sessionId: input.sessionId,
        attendance: { attendanceId: input.attendanceId, characterId: input.characterId,
          attendedStartWorldHours: input.attendedStartWorldHours, attendedEndWorldHours: input.attendedEndWorldHours,
          recordedAtWorldHours: now, recordedByCharacterId: input.actorCharacterId }, nowWorldHours: now });
      return { state: nextState, result: { status: 'ATTENDANCE_RECORDED', offeringId: input.offeringId,
        characterId: input.characterId } as ServiceResult };
    },
    verify: state => {
      const found = state.offerings.find(row => row.offeringId === input.offeringId)?.sessions
        .find(row => row.sessionId === input.sessionId)?.attendanceRecords.some(row => row.attendanceId === input.attendanceId);
      if (!found) throw new Error('PROFESSION_COURSE_ATTENDANCE_READBACK_FAILED');
    },
  });
}
export function recordProfessionCourseAssessmentAuthoritativelyV1(input: {
  requestId: string; actorCharacterId: string; offeringId: string; assessmentId: string; characterId: string;
  kind: Parameters<typeof recordProfessionCourseAssessmentV1>[0]['assessment']['kind'];
  score: number; reviewerCharacterIds: string[];
}): Promise<ServiceResult> {
  return commitOfferingMutation({
    action: 'record-assessment', requestId: input.requestId, actorCharacterId: input.actorCharacterId,
    targetCharacterId: input.characterId,
    parameters: { offeringId: input.offeringId, assessmentId: input.assessmentId, characterId: input.characterId,
      kind: input.kind, score: input.score, reviewerCharacterIds: input.reviewerCharacterIds },
    prepare: (world, characters, now, state) => {
      const context = resolveOfferingContext(world, input.offeringId);
      if (!Array.isArray(input.reviewerCharacterIds) || !input.reviewerCharacterIds.includes(input.actorCharacterId)) {
        throw new Error('PROFESSION_COURSE_ACTOR_NOT_ASSESSMENT_REVIEWER');
      }
      const teachingIssuerIds = new Set<string>();
      for (const instructorId of context.offering.instructorCharacterIds) {
        const instructor = requireAliveCharacter(characters, instructorId);
        teachingIssuerIds.add(assertCourseInstructorAuthority(world, instructor, context.course, now).issuerId);
      }
      for (const reviewerId of input.reviewerCharacterIds) {
        const reviewer = requireAliveCharacter(characters, reviewerId);
        const reviewerAuthority = assertCourseInstructorAuthority(world, reviewer, context.course, now);
        if (!teachingIssuerIds.has(reviewerAuthority.issuerId)) {
          throw new Error('PROFESSION_COURSE_REVIEWER_INSTITUTION_NOT_IN_TEACHING_TEAM');
        }
      }
      findCharacter(characters, input.characterId);
      const outcome = input.score >= context.course.assessmentPolicy.minimumScore ? 'passed' : 'failed';
      const nextState = recordProfessionCourseAssessmentV1({ state, offeringId: input.offeringId, course: context.course,
        assessment: { assessmentId: input.assessmentId, characterId: input.characterId, kind: input.kind,
          score: input.score, outcome, assessedAtWorldHours: now, reviewerCharacterIds: input.reviewerCharacterIds },
        nowWorldHours: now });
      return { state: nextState, result: { status: 'ASSESSMENT_RECORDED', offeringId: input.offeringId,
        characterId: input.characterId, assessmentId: input.assessmentId, outcome } as ServiceResult };
    },
    verify: state => {
      const found = state.offerings.find(row => row.offeringId === input.offeringId)?.assessments.some(row => row.assessmentId === input.assessmentId);
      if (!found) throw new Error('PROFESSION_COURSE_ASSESSMENT_READBACK_FAILED');
    },
  });
}
export function completeProfessionCourseOfferingAuthoritativelyV1(input: {
  requestId: string; actorCharacterId: string; offeringId: string;
}): Promise<ServiceResult> {
  return commitOfferingMutation({
    action: 'complete-offering', requestId: input.requestId, actorCharacterId: input.actorCharacterId,
    targetCharacterId: input.actorCharacterId, parameters: { offeringId: input.offeringId },
    prepare: (world, characters, now, state) => {
      const context = resolveOfferingContext(world, input.offeringId);
      requireOfferingInstructor(world, characters, context, input.actorCharacterId, now);
      return { state: completeProfessionCourseOfferingV1({ state, offeringId: input.offeringId, nowWorldHours: now }),
        result: { status: 'OFFERING_COMPLETED', offeringId: input.offeringId } as ServiceResult };
    },
    verify: state => {
      if (state.offerings.find(row => row.offeringId === input.offeringId)?.status !== 'completed') {
        throw new Error('PROFESSION_COURSE_OFFERING_COMPLETE_READBACK_FAILED');
      }
    },
  });
}
