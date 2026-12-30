import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { WorldEvent, Country } from '../types';
import type { GameCommandType } from '../domain/gameCommand';
import { idbStorage } from '../services/persistentStorage';
import { getDomainEventJournalReadSnapshot } from '../services/domainEventJournal';
import { ecsManager } from '../services/ecsManager';
import { useCharacterStore } from './useCharacterStore';
import { useGameStore } from './useGameStore';
import { isValidCharacterId } from '../domain/characterIdentity';
import { assertWorldTextAllowed, sanitizeNarrativeWorldText } from '../domain/worldContentPolicy';
import { sanitizeFactionWorldContent } from '../domain/factionAcademyRules';
import { validateFactionCohortWorldGraph } from '../domain/factionCohortRules';
import { mergeWorldGraphAdditions, normalizeWorldGraphIds } from '../domain/worldGraphRules';
import '../domain/v213ModelExtensions';
import {
    buildTechniqueDefinition, buildTechniqueDefinitionBatch, collectTechniqueDefinitionReferences,
    mergeTechniqueDefinitionSnapshotBundle, resolveCurrentTechniqueDefinition, type CreateTechniqueDefinitionInput,
    type TechniqueDefinitionRecord, type TechniqueDefinitionReference,
} from '../domain/techniqueLibraryRules';
import {
    createTechniqueTemplateExampleRecord, duplicateTechniqueTemplateExampleRecord,
    reviseTechniqueTemplateExampleRecord, retireTechniqueTemplateExampleRecord,
    validateTechniqueTemplateExampleRecord, versionTechniqueTemplateExampleLock,
    type CreateTechniqueTemplateExampleInput, type TechniqueTemplateExample,
    type TechniqueTemplateExamplePatch, type TechniqueTemplateExampleRecord,
} from '../domain/techniqueTemplateExamples';
import {
    cancelWorldScheduledTask, createEmptyWorldTickRuntimeState, enqueueWorldScheduledTask,
    processWorldTickRuntime, transitionReadyWorldScheduledTask, validateWorldTickRuntimeState, type CreateWorldScheduledTaskInput, type WorldTickProcessSummary,
    type WorldRuntimeEvent, type WorldTickRuntimeState,
} from '../domain/worldTickRuntime';
import {
    createEmptyProfessionDefinitionLibraryStateV1,
    createProfessionDefinitionV1 as applyProfessionDefinitionCreateV1,
    createProfessionDefinitionsBulkV1 as applyProfessionDefinitionBulkCreateV1,
    updateProfessionDefinitionV1 as applyProfessionDefinitionUpdateV1,
    activateProfessionDefinitionV1 as applyProfessionDefinitionActivationV1,
    duplicateProfessionDefinitionV1 as applyProfessionDefinitionDuplicateV1,
    retireProfessionDefinitionV1 as applyProfessionDefinitionRetireV1,
    validateProfessionDefinitionLibraryStateV1,
    type ProfessionDefinitionCreateInputV1,
    type ProfessionDefinitionBulkCreateInputV1,
    type ProfessionDefinitionLibraryStateV1,
    resolveCurrentProfessionDefinitionCatalogV1,
} from '../domain/professionDefinitionLibrary';
import {
    createEmptyProfessionQualificationLibraryStateV1,
    createProfessionQualificationDefinitionV1 as applyProfessionQualificationCreateV1,
    createProfessionQualificationDefinitionsBulkV1 as applyProfessionQualificationBulkCreateV1,
    updateProfessionQualificationDefinitionV1 as applyProfessionQualificationUpdateV1,
    activateProfessionQualificationDefinitionV1 as applyProfessionQualificationActivationV1,
    duplicateProfessionQualificationDefinitionV1 as applyProfessionQualificationDuplicateV1,
    retireProfessionQualificationDefinitionV1 as applyProfessionQualificationRetireV1,
    validateProfessionQualificationLibraryStateV1,
    type ProfessionQualificationCreateInputV1,
    type ProfessionQualificationBulkCreateInputV1,
    type ProfessionQualificationLibraryStateV1,
} from '../domain/professionQualificationLibrary';
import type { ProfessionQualificationDefinitionV1 } from '../domain/professionQualificationRules';
import {
    createEmptyProfessionQualificationIssuerRegistryStateV1,
    validateProfessionQualificationIssuerRegistryStateV1,
    type ProfessionQualificationIssuerRegistryMutationV1,
    type ProfessionQualificationIssuerRegistryStateV1,
} from '../domain/professionQualificationIssuerRegistry';
import { mutateProfessionQualificationIssuerRegistryV1 } from '../services/professionQualificationIssuerRegistryService';
import {
    createEmptyProfessionQualificationAssessmentLedgerV1,
    validateProfessionQualificationAssessmentLedgerV1,
    type ProfessionQualificationAssessmentLedgerStateV1,
    type AppendProfessionQualificationAssessmentInputV1,
} from '../domain/professionQualificationAssessmentLedger';
import { recordProfessionQualificationAssessmentV1 } from '../services/professionQualificationAssessmentService';
import {
    createEmptyProfessionBookStudyReceiptLedgerV1,
    type ProfessionBookStudyReceiptLedgerStateV1,
} from '../domain/professionBookStudyReceiptLedger';
import {
    createEmptyProfessionToolItemBindingStateV1,
    type ProfessionToolItemBindingStateV1,
} from '../domain/professionToolItemBindingRules';
import {
    createEmptyProfessionBookLibraryStateV1, validateProfessionBookLibraryStateV1,
    createProfessionBookDefinitionsBulkV1, updateProfessionBookDefinitionV1,
    duplicateProfessionBookDefinitionV1, activateProfessionBookDefinitionV1,
    retireProfessionBookDefinitionV1, type ProfessionBookLibraryStateV1,
} from '../domain/professionBookCatalog';
import {
    createEmptyProfessionBookItemBindingStateV1,
    type ProfessionBookItemBindingStateV1,
} from '../domain/professionBookItemBindingRules';
import {
    createEmptyProfessionToolLibraryStateV1, validateProfessionToolLibraryStateV1,
    createProfessionToolDefinitionsBulkV1, updateProfessionToolDefinitionV1,
    duplicateProfessionToolDefinitionV1, activateProfessionToolDefinitionV1,
    retireProfessionToolDefinitionV1, type ProfessionToolLibraryStateV1,
} from '../domain/professionToolCatalog';
import {
    createEmptyProfessionFacilityLibraryStateV1,
    createProfessionFacilityDefinitionV1 as applyProfessionFacilityCreateV1,
    createProfessionFacilityDefinitionsBulkV1 as applyProfessionFacilityBulkCreateV1,
    updateProfessionFacilityDefinitionV1 as applyProfessionFacilityUpdateV1,
    duplicateProfessionFacilityDefinitionV1 as applyProfessionFacilityDuplicateV1,
    retireProfessionFacilityDefinitionV1 as applyProfessionFacilityRetireV1,
    validateProfessionFacilityLibraryStateV1,
    type ProfessionFacilityCreateInputV1,
    type ProfessionFacilityBulkCreateInputV1,
    type ProfessionFacilityLibraryStateV1,
    type ProfessionFacilityDefinitionV1,
} from '../domain/professionFacilityCatalog';
import {
    createEmptyProfessionCourseLibraryStateV1,
    createProfessionCourseDefinitionV1 as applyProfessionCourseCreateV1,
    createProfessionCourseDefinitionsBulkV1 as applyProfessionCourseBulkCreateV1,
    updateProfessionCourseDefinitionV1 as applyProfessionCourseUpdateV1,
    activateProfessionCourseDefinitionV1 as applyProfessionCourseActivationV1,
    duplicateProfessionCourseDefinitionV1 as applyProfessionCourseDuplicateV1,
    retireProfessionCourseDefinitionV1 as applyProfessionCourseRetireV1,
    validateProfessionCourseLibraryStateV1,
    type ProfessionCourseCreateInputV1,
    type ProfessionCourseBulkCreateInputV1,
    type ProfessionCourseLibraryStateV1,
    type ProfessionCourseDefinitionV1,
} from '../domain/professionCourseCatalog';
import {
    createEmptyProfessionCourseOfferingStateV1,
    type ProfessionCourseOfferingStateV1,
} from '../domain/professionCourseOfferingRuntime';
import {
    createEmptyProfessionJobProfileLibraryStateV1,
    createProfessionJobProfileDefinitionV1 as applyProfessionJobProfileCreateV1,
    createProfessionJobProfileDefinitionsBulkV1 as applyProfessionJobProfileBulkCreateV1,
    updateProfessionJobProfileDefinitionV1 as applyProfessionJobProfileUpdateV1,
    duplicateProfessionJobProfileDefinitionV1 as applyProfessionJobProfileDuplicateV1,
    retireProfessionJobProfileDefinitionV1 as applyProfessionJobProfileRetireV1,
    activateProfessionJobProfileForVacancyV1 as applyProfessionJobProfileActivationV1,
    validateProfessionJobProfileLibraryStateV1,
    type ProfessionJobProfileCreateInputV1,
    type ProfessionJobProfileBulkCreateInputV1,
    type ProfessionJobProfileLibraryStateV1,
    type ProfessionJobProfileVacancyActivationInputV1,
} from '../domain/professionJobProfileLibrary';
import type { ProfessionJobProfileDefinitionV1 } from '../domain/professionJobProfileRules';
import { validateProfessionJobProfileReferencesV1 } from '../domain/professionJobProfileReferenceBindings';

const SAVE_GAME_KEY = 'visualNovelWorldState_v2';

function resolveCurrentWorldProfessionDefinitions(
    professionLibrary: ProfessionDefinitionLibraryStateV1 | undefined,
): ReturnType<typeof resolveCurrentProfessionDefinitionCatalogV1> {
    return resolveCurrentProfessionDefinitionCatalogV1(
        professionLibrary || createEmptyProfessionDefinitionLibraryStateV1(),
        { includeRetired: true },
    );
}

function assertProfessionQualificationLibraryCompatible(
    qualificationLibrary: ProfessionQualificationLibraryStateV1 | undefined,
    professionLibrary: ProfessionDefinitionLibraryStateV1 | undefined,
): void {
    const errors = validateProfessionQualificationLibraryStateV1(
        qualificationLibrary || createEmptyProfessionQualificationLibraryStateV1(),
        resolveCurrentWorldProfessionDefinitions(professionLibrary),
    );
    if (errors.length) {
        throw new Error('PROFESSION_DEFINITION_CHANGE_BREAKS_QUALIFICATION_REFERENCES:' + errors.join('|'));
    }
}

interface WorldState {
    worldEvents: WorldEvent[];
    /** Canonical versioned technique definitions; learned abilities and faction offers store definitionId/version snapshots. */
    techniqueLibrary: TechniqueDefinitionRecord[];
    /** Editable, lockable, versioned examples; system seeds remain immutable defaults. */
    techniqueTemplateExamples: TechniqueTemplateExampleRecord[];
    /** PRE-09 versioned profession definition library. Missing on legacy saves resolves to an empty override history. */
    professionDefinitionLibrary: ProfessionDefinitionLibraryStateV1;
    createProfessionDefinition: (input: ProfessionDefinitionCreateInputV1) => Promise<ProfessionDefinitionLibraryStateV1>;
    createProfessionDefinitionsBulk: (input: ProfessionDefinitionBulkCreateInputV1) => Promise<ProfessionDefinitionLibraryStateV1>;
    updateProfessionDefinition: (input: {
        definitionId: string; expectedVersion: number; candidate: import('../domain/professionDefinitionCatalog').ProfessionDefinitionV1;
        source: 'manual' | 'ai'; updatedAtWorldHours: number;
    }) => Promise<ProfessionDefinitionLibraryStateV1>;
    activateProfessionDefinition: (input: { definitionId: string; expectedVersion: number; actorCharacterId: string; activatedAtWorldHours: number; }) => Promise<ProfessionDefinitionLibraryStateV1>;
    duplicateProfessionDefinition: (input: {
        sourceDefinitionId: string; newDefinitionId: string; newDisplayName: string; createdAtWorldHours: number;
    }) => Promise<ProfessionDefinitionLibraryStateV1>;
    retireProfessionDefinition: (input: {
        definitionId: string; expectedVersion: number; retiredAtWorldHours: number;
    }) => Promise<ProfessionDefinitionLibraryStateV1>;
    professionQualificationLibrary: ProfessionQualificationLibraryStateV1;
    createProfessionQualificationDefinition: (input: ProfessionQualificationCreateInputV1) => Promise<ProfessionQualificationLibraryStateV1>;
    createProfessionQualificationDefinitionsBulk: (input: ProfessionQualificationBulkCreateInputV1) => Promise<ProfessionQualificationLibraryStateV1>;
    updateProfessionQualificationDefinition: (input: {
        qualificationId: string; expectedVersion: number; candidate: ProfessionQualificationDefinitionV1;
        source: 'manual' | 'ai'; updatedAtWorldHours: number;
    }) => Promise<ProfessionQualificationLibraryStateV1>;
    duplicateProfessionQualificationDefinition: (input: {
        sourceQualificationId: string; newQualificationId: string; newDisplayName: string; createdAtWorldHours: number;
    }) => Promise<ProfessionQualificationLibraryStateV1>;
    retireProfessionQualificationDefinition: (input: {
        qualificationId: string; expectedVersion: number; retiredAtWorldHours: number;
    }) => Promise<ProfessionQualificationLibraryStateV1>;
    activateProfessionQualificationDefinition: (input: {
        qualificationId: string; expectedVersion: number; actorCharacterId: string; activatedAtWorldHours: number;
    }) => Promise<ProfessionQualificationLibraryStateV1>;
    professionQualificationIssuerRegistry: ProfessionQualificationIssuerRegistryStateV1;
    mutateProfessionQualificationIssuerRegistry: (input: ProfessionQualificationIssuerRegistryMutationV1) => Promise<ProfessionQualificationIssuerRegistryStateV1>;
    /** PRE-09/V521 append-only assessment results and reviewer authority snapshots. */
    professionQualificationAssessmentLedger: ProfessionQualificationAssessmentLedgerStateV1;
    recordProfessionQualificationAssessment: (input: Omit<AppendProfessionQualificationAssessmentInputV1, 'nowWorldHours'>) => Promise<ProfessionQualificationAssessmentLedgerStateV1>;
    professionCourseLibrary: ProfessionCourseLibraryStateV1;
    /** PRE-09/V514 authoritative course Offering/Session world state; absent legacy data hydrates empty. */
    professionCourseOfferingState: ProfessionCourseOfferingStateV1;
    createProfessionCourseDefinition: (input: ProfessionCourseCreateInputV1) => Promise<ProfessionCourseLibraryStateV1>;
    createProfessionCourseDefinitionsBulk: (input: ProfessionCourseBulkCreateInputV1) => Promise<ProfessionCourseLibraryStateV1>;
    updateProfessionCourseDefinition: (input: {
        courseId: string; expectedVersion: number; candidate: ProfessionCourseDefinitionV1;
        source: 'manual' | 'ai'; updatedAtWorldHours: number;
    }) => Promise<ProfessionCourseLibraryStateV1>;
    duplicateProfessionCourseDefinition: (input: {
        sourceCourseId: string; newCourseId: string; newDisplayName: string; createdAtWorldHours: number;
    }) => Promise<ProfessionCourseLibraryStateV1>;
    retireProfessionCourseDefinition: (input: {
        courseId: string; expectedVersion: number; retiredAtWorldHours: number;
    }) => Promise<ProfessionCourseLibraryStateV1>;
    activateProfessionCourseDefinition: (input: {
        courseId: string; expectedVersion: number; actorCharacterId: string; activatedAtWorldHours: number;
    }) => Promise<ProfessionCourseLibraryStateV1>;
    professionJobProfileLibrary: ProfessionJobProfileLibraryStateV1;
    createProfessionJobProfileDefinition: (input: ProfessionJobProfileCreateInputV1) => Promise<ProfessionJobProfileLibraryStateV1>;
    createProfessionJobProfileDefinitionsBulk: (input: ProfessionJobProfileBulkCreateInputV1) => Promise<ProfessionJobProfileLibraryStateV1>;
    updateProfessionJobProfileDefinition: (input: {
        profileId: string; expectedVersion: number; candidate: ProfessionJobProfileDefinitionV1;
        source: 'manual' | 'ai'; updatedAtWorldHours: number;
    }) => Promise<ProfessionJobProfileLibraryStateV1>;
    duplicateProfessionJobProfileDefinition: (input: {
        sourceProfileId: string; newProfileId: string; newDisplayName: string; createdAtWorldHours: number;
    }) => Promise<ProfessionJobProfileLibraryStateV1>;
    retireProfessionJobProfileDefinition: (input: {
        profileId: string; expectedVersion: number; retiredAtWorldHours: number;
    }) => Promise<ProfessionJobProfileLibraryStateV1>;
    activateProfessionJobProfileForVacancy: (input: ProfessionJobProfileVacancyActivationInputV1) => Promise<ProfessionJobProfileLibraryStateV1>;
    createProfessionBookDefinitionsBulk: (input: Parameters<typeof createProfessionBookDefinitionsBulkV1>[2]) => Promise<ProfessionBookLibraryStateV1>;
    updateProfessionBookDefinition: (input: Omit<Parameters<typeof updateProfessionBookDefinitionV1>[0], 'state' | 'professions'>) => Promise<ProfessionBookLibraryStateV1>;
    duplicateProfessionBookDefinition: (input: Omit<Parameters<typeof duplicateProfessionBookDefinitionV1>[0], 'state' | 'professions'>) => Promise<ProfessionBookLibraryStateV1>;
    activateProfessionBookDefinition: (input: Omit<Parameters<typeof activateProfessionBookDefinitionV1>[0], 'state' | 'professions'>) => Promise<ProfessionBookLibraryStateV1>;
    retireProfessionBookDefinition: (input: Omit<Parameters<typeof retireProfessionBookDefinitionV1>[0], 'state' | 'professions'>) => Promise<ProfessionBookLibraryStateV1>;
    createProfessionToolDefinitionsBulk: (input: Parameters<typeof createProfessionToolDefinitionsBulkV1>[2]) => Promise<ProfessionToolLibraryStateV1>;
    updateProfessionToolDefinition: (input: Omit<Parameters<typeof updateProfessionToolDefinitionV1>[0], 'state' | 'professions'>) => Promise<ProfessionToolLibraryStateV1>;
    duplicateProfessionToolDefinition: (input: Omit<Parameters<typeof duplicateProfessionToolDefinitionV1>[0], 'state' | 'professions'>) => Promise<ProfessionToolLibraryStateV1>;
    activateProfessionToolDefinition: (input: Omit<Parameters<typeof activateProfessionToolDefinitionV1>[0], 'state' | 'professions'>) => Promise<ProfessionToolLibraryStateV1>;
    retireProfessionToolDefinition: (input: Omit<Parameters<typeof retireProfessionToolDefinitionV1>[0], 'state' | 'professions'>) => Promise<ProfessionToolLibraryStateV1>;
    professionBookLibrary: ProfessionBookLibraryStateV1;
    /** PRE-09/RES-06 append-only bindings from existing physical Profession Book items to exact catalog versions. */
    professionBookItemBindingState: ProfessionBookItemBindingStateV1;
    /** PRE-09/V522 append-only receipts proving completed study of bound physical Profession Books. */
    professionBookStudyReceiptLedger: ProfessionBookStudyReceiptLedgerStateV1;
    professionToolLibrary: ProfessionToolLibraryStateV1;
    /** PRE-09/RES-07 append-only bindings from physical portable Profession Tool items to exact catalog versions. */
    professionToolItemBindingState: ProfessionToolItemBindingStateV1;
    professionFacilityLibrary: ProfessionFacilityLibraryStateV1;
    createProfessionFacilityDefinition: (input: ProfessionFacilityCreateInputV1) => Promise<ProfessionFacilityLibraryStateV1>;
    createProfessionFacilityDefinitionsBulk: (input: ProfessionFacilityBulkCreateInputV1) => Promise<ProfessionFacilityLibraryStateV1>;
    updateProfessionFacilityDefinition: (input: {
        facilityId: string; expectedVersion: number; candidate: ProfessionFacilityDefinitionV1;
        source: 'manual' | 'ai'; updatedAtWorldHours: number;
    }) => Promise<ProfessionFacilityLibraryStateV1>;
    duplicateProfessionFacilityDefinition: (input: {
        sourceFacilityId: string; newFacilityId: string; newDisplayName: string; createdAtWorldHours: number;
    }) => Promise<ProfessionFacilityLibraryStateV1>;
    retireProfessionFacilityDefinition: (input: {
        facilityId: string; expectedVersion: number; retiredAtWorldHours: number;
    }) => Promise<ProfessionFacilityLibraryStateV1>;
    createTechniqueTemplateExample: (input: Omit<CreateTechniqueTemplateExampleInput, 'exampleId'> & { exampleId?: string }) => Promise<TechniqueTemplateExampleRecord>;
    updateTechniqueTemplateExample: (exampleId: string, expectedVersion: number, patch: TechniqueTemplateExamplePatch, updatedAtWorldHours: number) => Promise<TechniqueTemplateExampleRecord>;
    duplicateTechniqueTemplateExample: (example: TechniqueTemplateExample, newExampleId?: string, createdAtWorldHours?: number) => Promise<TechniqueTemplateExampleRecord>;
    setTechniqueTemplateExampleLocked: (exampleId: string, expectedVersion: number, locked: boolean, updatedAtWorldHours: number) => Promise<TechniqueTemplateExampleRecord>;
    retireTechniqueTemplateExample: (exampleId: string, expectedVersion: number, updatedAtWorldHours: number) => Promise<TechniqueTemplateExampleRecord>;
    deleteTechniqueTemplateExample: (exampleId: string) => Promise<void>;
    getTechniqueTemplateExampleReferences: (exampleId: string) => Promise<TechniqueDefinitionRecord[]>;
    createTechniqueDefinition: (input: Omit<CreateTechniqueDefinitionInput, 'definitionId'> & { definitionId?: string }) => Promise<TechniqueDefinitionRecord>;
    createTechniqueDefinitionsBulk: (inputs: readonly (Omit<CreateTechniqueDefinitionInput, 'definitionId'> & { definitionId?: string })[]) => Promise<TechniqueDefinitionRecord[]>;
    importTechniqueDefinitionSnapshots: (definitions: readonly TechniqueDefinitionRecord[]) => Promise<TechniqueDefinitionRecord[]>;
    updateTechniqueDefinition: (definitionId: string, expectedVersion: number, patch: Partial<Omit<CreateTechniqueDefinitionInput, 'definitionId' | 'definitionVersion' | 'createdAtWorldHours' | 'updatedAtWorldHours' | 'createdBy' | 'source'>>, updatedAtWorldHours: number) => Promise<TechniqueDefinitionRecord>;
    duplicateTechniqueDefinition: (definitionId: string, newDefinitionId?: string, createdAtWorldHours?: number) => Promise<TechniqueDefinitionRecord>;
    retireTechniqueDefinition: (definitionId: string, expectedVersion: number, updatedAtWorldHours: number) => Promise<TechniqueDefinitionRecord>;
    deleteTechniqueDefinition: (definitionId: string) => Promise<void>;
    getTechniqueDefinitionReferences: (definitionId: string) => Promise<TechniqueDefinitionReference[]>;
    countries: Country[];
    cultivationSystemMap: Record<string, number>;
    /** Explicit world-rule flag; undefined on legacy saves falls back to the existing cultivation map. */
    cultivationWorldEnabled?: boolean;
    /** Typed scheduler signals/tasks; separate from narrative worldEvents. */
    worldTickRuntime: WorldTickRuntimeState;
    scheduleWorldTask: (input: CreateWorldScheduledTaskInput) => Promise<{ taskId: string; status: string; taskVersion: number; idempotentReplay: boolean }>;
    cancelWorldTask: (taskId: string, reason: string) => Promise<{ taskId: string; status: string; taskVersion: number; idempotentReplay: boolean } | null>;
    _internal_processWorldTickRuntime: (input: { tickId: string; fromWorldHours: number; toWorldHours: number }) => WorldTickProcessSummary;
    _internal_transitionReadyWorldTask: (input: { taskId: string; action: 'start' | 'complete' | 'block'; atWorldHours: number; errorCode?: string; domainEventId?: string; resultPayload?: Record<string, unknown> }) => { taskId: string; status: string; taskVersion: number; event?: WorldRuntimeEvent };
    _internal_addWorldEvents: (turn: number, descriptions: string[]) => Promise<void>;
    addRumorEvent: (turn: number, description: string) => Promise<void>;
    removeWorldEvent: (id: string) => Promise<void>;
    confirmWorldEvent: (id: string) => Promise<void>;
    addManualWorldEvent: (turn: number, description: string) => Promise<void>;
    confirmAllRumors: () => Promise<string[]>;
    _internal_applyWorldUpdate: (update: any) => Promise<void>;
    _internal_setCultivationSystemMap: (map: Record<string, number>, enabled?: boolean) => Promise<void>;
    _internal_setCountries: (countries: Country[]) => Promise<void>;
    reset: () => Promise<void>;
}

const initialState = {
    worldEvents: [] as WorldEvent[],
    techniqueLibrary: [] as TechniqueDefinitionRecord[],
    techniqueTemplateExamples: [] as TechniqueTemplateExampleRecord[],
    professionDefinitionLibrary: createEmptyProfessionDefinitionLibraryStateV1(),
    professionQualificationLibrary: createEmptyProfessionQualificationLibraryStateV1(),
    professionQualificationIssuerRegistry: createEmptyProfessionQualificationIssuerRegistryStateV1(),
    professionQualificationAssessmentLedger: createEmptyProfessionQualificationAssessmentLedgerV1(),
    professionCourseLibrary: createEmptyProfessionCourseLibraryStateV1(),
    professionCourseOfferingState: createEmptyProfessionCourseOfferingStateV1(),
    professionBookLibrary: createEmptyProfessionBookLibraryStateV1(),
    professionBookItemBindingState: createEmptyProfessionBookItemBindingStateV1(),
    professionBookStudyReceiptLedger: createEmptyProfessionBookStudyReceiptLedgerV1(),
    professionToolLibrary: createEmptyProfessionToolLibraryStateV1(),
    professionToolItemBindingState: createEmptyProfessionToolItemBindingStateV1(),
    professionFacilityLibrary: createEmptyProfessionFacilityLibraryStateV1(),
    professionJobProfileLibrary: createEmptyProfessionJobProfileLibraryStateV1(),
    countries: [] as Country[],
    cultivationSystemMap: {} as Record<string, number>,
    cultivationWorldEnabled: undefined as boolean | undefined,
    worldTickRuntime: createEmptyWorldTickRuntimeState(),
};

function newId(prefix: string): string {
    const cryptoApi = globalThis.crypto;
    return cryptoApi && typeof cryptoApi.randomUUID === 'function'
        ? `${prefix}_${cryptoApi.randomUUID()}`
        : `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

async function commitWorldCommand<T>(commandType: GameCommandType, origin: string, parameters: Record<string, unknown>, handler: () => T): Promise<T> {
    // Every world/faction mutation gets a rollback snapshot, command identity and
    // durable event record. Nested callers join their existing parent transaction.
    const { executeAuthoritativeMutation } = await import('../services/authoritativeMutation');
    return executeAuthoritativeMutation({
        mode: 'story', commandType, actorId: 'system', origin, parameters,
        mutate: handler,
    });
}

function assertProfessionJobProfileReferences(
    get: () => WorldState,
    override: Partial<Pick<WorldState,
        | 'professionDefinitionLibrary'
        | 'professionQualificationLibrary'
        | 'professionCourseLibrary'
        | 'professionFacilityLibrary'
        | 'professionBookLibrary'
        | 'professionToolLibrary'
        | 'professionJobProfileLibrary'
    >> = {},
    phase: 'PREVIEW' | 'COMMIT' | 'READBACK' = 'COMMIT',
): void {
    const state = get();
    const errors = validateProfessionJobProfileReferencesV1({
        professionDefinitionLibrary: override.professionDefinitionLibrary ?? state.professionDefinitionLibrary,
        professionQualificationLibrary: override.professionQualificationLibrary ?? state.professionQualificationLibrary,
        professionCourseLibrary: override.professionCourseLibrary ?? state.professionCourseLibrary,
        professionFacilityLibrary: override.professionFacilityLibrary ?? state.professionFacilityLibrary,
        professionBookLibrary: override.professionBookLibrary ?? state.professionBookLibrary,
        professionToolLibrary: override.professionToolLibrary ?? state.professionToolLibrary,
        professionJobProfileLibrary: override.professionJobProfileLibrary ?? state.professionJobProfileLibrary,
    });
    if (errors.length) {
        throw new Error('PROFESSION_JOB_PROFILE_REFERENCE_' + phase + '_CONFLICT:' + errors.join('|'));
    }
}

function commitProfessionQualificationLibraryMutation(
    get: () => WorldState,
    set: (partial: Partial<WorldState>) => void,
    commandType: GameCommandType,
    origin: string,
    parameters: Record<string, unknown>,
    apply: (
        current: ProfessionQualificationLibraryStateV1,
        professions: ReturnType<typeof resolveCurrentProfessionDefinitionCatalogV1>,
    ) => ProfessionQualificationLibraryStateV1,
): Promise<ProfessionQualificationLibraryStateV1> {
    const current = get().professionQualificationLibrary || createEmptyProfessionQualificationLibraryStateV1();
    const professionLibrary = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
    const professionRevision = professionLibrary.revision;
    const professions = resolveCurrentWorldProfessionDefinitions(professionLibrary);
    const preview = apply(current, professions);
    assertProfessionJobProfileReferences(get, { professionQualificationLibrary: preview }, 'PREVIEW');
    return commitWorldCommand(commandType, origin, {
        ...parameters,
        expectedRevision: current.revision,
        expectedProfessionRevision: professionRevision,
    }, () => {
        const latest = get().professionQualificationLibrary || createEmptyProfessionQualificationLibraryStateV1();
        const latestProfessionLibrary = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
        if (latest.revision !== current.revision || latestProfessionLibrary.revision !== professionRevision) {
            throw new Error('PROFESSION_QUALIFICATION_LIBRARY_REVISION_CONFLICT');
        }
        const liveProfessions = resolveCurrentWorldProfessionDefinitions(latestProfessionLibrary);
        const next = apply(latest, liveProfessions);
        assertProfessionJobProfileReferences(get, { professionQualificationLibrary: next }, 'COMMIT');
        set({ professionQualificationLibrary: next });
        return next;
    }).then(result => {
        const saved = get().professionQualificationLibrary || createEmptyProfessionQualificationLibraryStateV1();
        const savedProfessions = resolveCurrentWorldProfessionDefinitions(
            get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1(),
        );
        const errors = validateProfessionQualificationLibraryStateV1(saved, savedProfessions);
        if (errors.length || saved.revision !== preview.revision || JSON.stringify(saved) !== JSON.stringify(result)) {
            throw new Error('PROFESSION_QUALIFICATION_LIBRARY_READBACK_MISMATCH:' + errors.join('|'));
        }
        assertProfessionJobProfileReferences(get, {}, 'READBACK');
        return structuredClone(saved);
    });
}

function commitProfessionCourseLibraryMutation(
    get: () => WorldState,
    set: (partial: Partial<WorldState>) => void,
    commandType: GameCommandType,
    origin: string,
    parameters: Record<string, unknown>,
    apply: (
        current: ProfessionCourseLibraryStateV1,
        professions: ProfessionDefinitionLibraryStateV1,
    ) => ProfessionCourseLibraryStateV1,
): Promise<ProfessionCourseLibraryStateV1> {
    const current = get().professionCourseLibrary || createEmptyProfessionCourseLibraryStateV1();
    const professionLibrary = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
    const professionRevision = professionLibrary.revision;
    const preview = apply(current, professionLibrary);
    assertProfessionJobProfileReferences(get, { professionCourseLibrary: preview }, 'PREVIEW');
    return commitWorldCommand(commandType, origin, {
        ...parameters,
        expectedRevision: current.revision,
        expectedProfessionRevision: professionRevision,
    }, () => {
        const latest = get().professionCourseLibrary || createEmptyProfessionCourseLibraryStateV1();
        const latestProfessions = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
        if (latest.revision !== current.revision || latestProfessions.revision !== professionRevision) {
            throw new Error('PROFESSION_COURSE_LIBRARY_REVISION_CONFLICT');
        }
        const next = apply(latest, latestProfessions);
        assertProfessionJobProfileReferences(get, { professionCourseLibrary: next }, 'COMMIT');
        set({ professionCourseLibrary: next });
        return next;
    }).then(result => {
        const saved = get().professionCourseLibrary || createEmptyProfessionCourseLibraryStateV1();
        const savedProfessions = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
        const errors = validateProfessionCourseLibraryStateV1(saved, savedProfessions);
        if (errors.length || saved.revision !== preview.revision || JSON.stringify(saved) !== JSON.stringify(result)) {
            throw new Error('PROFESSION_COURSE_LIBRARY_READBACK_MISMATCH:' + errors.join('|'));
        }
        assertProfessionJobProfileReferences(get, {}, 'READBACK');
        return structuredClone(saved);
    });
}

function commitProfessionBookLibraryMutation(
    get: () => WorldState, set: (partial: Partial<WorldState>) => void,
    commandType: GameCommandType, origin: string, parameters: Record<string, unknown>,
    apply: (current: ProfessionBookLibraryStateV1, professions: ProfessionDefinitionLibraryStateV1) => ProfessionBookLibraryStateV1,
): Promise<ProfessionBookLibraryStateV1> {
    const current = get().professionBookLibrary || createEmptyProfessionBookLibraryStateV1();
    const professions = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
    const preview = apply(current, professions);
    assertProfessionJobProfileReferences(get, { professionBookLibrary: preview }, 'PREVIEW');
    return commitWorldCommand(commandType, origin, {
        ...parameters, expectedRevision: current.revision, expectedProfessionRevision: professions.revision,
    }, () => {
        const latest = get().professionBookLibrary || createEmptyProfessionBookLibraryStateV1();
        const latestProfessions = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
        if (latest.revision !== current.revision || latestProfessions.revision !== professions.revision) {
            throw new Error('PROFESSION_BOOK_LIBRARY_REVISION_CONFLICT');
        }
        const next = apply(latest, latestProfessions);
        assertProfessionJobProfileReferences(get, { professionBookLibrary: next }, 'COMMIT');
        set({ professionBookLibrary: next });
        return next;
    }).then(result => {
        const saved = get().professionBookLibrary || createEmptyProfessionBookLibraryStateV1();
        const savedProfessions = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
        const errors = validateProfessionBookLibraryStateV1(saved, savedProfessions);
        if (errors.length || saved.revision !== preview.revision || JSON.stringify(saved) !== JSON.stringify(result)) {
            throw new Error('PROFESSION_BOOK_LIBRARY_READBACK_MISMATCH:' + errors.join('|'));
        }
        assertProfessionJobProfileReferences(get, {}, 'READBACK');
        return structuredClone(saved);
    });
}

function commitProfessionToolLibraryMutation(
    get: () => WorldState, set: (partial: Partial<WorldState>) => void,
    commandType: GameCommandType, origin: string, parameters: Record<string, unknown>,
    apply: (current: ProfessionToolLibraryStateV1, professions: ProfessionDefinitionLibraryStateV1) => ProfessionToolLibraryStateV1,
): Promise<ProfessionToolLibraryStateV1> {
    const current = get().professionToolLibrary || createEmptyProfessionToolLibraryStateV1();
    const professions = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
    const preview = apply(current, professions);
    assertProfessionJobProfileReferences(get, { professionToolLibrary: preview }, 'PREVIEW');
    return commitWorldCommand(commandType, origin, {
        ...parameters, expectedRevision: current.revision, expectedProfessionRevision: professions.revision,
    }, () => {
        const latest = get().professionToolLibrary || createEmptyProfessionToolLibraryStateV1();
        const latestProfessions = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
        if (latest.revision !== current.revision || latestProfessions.revision !== professions.revision) {
            throw new Error('PROFESSION_TOOL_LIBRARY_REVISION_CONFLICT');
        }
        const next = apply(latest, latestProfessions);
        assertProfessionJobProfileReferences(get, { professionToolLibrary: next }, 'COMMIT');
        set({ professionToolLibrary: next });
        return next;
    }).then(result => {
        const saved = get().professionToolLibrary || createEmptyProfessionToolLibraryStateV1();
        const savedProfessions = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
        const errors = validateProfessionToolLibraryStateV1(saved, savedProfessions);
        if (errors.length || saved.revision !== preview.revision || JSON.stringify(saved) !== JSON.stringify(result)) {
            throw new Error('PROFESSION_TOOL_LIBRARY_READBACK_MISMATCH:' + errors.join('|'));
        }
        assertProfessionJobProfileReferences(get, {}, 'READBACK');
        return structuredClone(saved);
    });
}

function commitProfessionFacilityLibraryMutation(
    get: () => WorldState,
    set: (partial: Partial<WorldState>) => void,
    commandType: GameCommandType,
    origin: string,
    parameters: Record<string, unknown>,
    apply: (
        current: ProfessionFacilityLibraryStateV1,
        professions: ProfessionDefinitionLibraryStateV1,
    ) => ProfessionFacilityLibraryStateV1,
): Promise<ProfessionFacilityLibraryStateV1> {
    const current = get().professionFacilityLibrary || createEmptyProfessionFacilityLibraryStateV1();
    const professionLibrary = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
    const professionRevision = professionLibrary.revision;
    const preview = apply(current, professionLibrary);
    assertProfessionJobProfileReferences(get, { professionFacilityLibrary: preview }, 'PREVIEW');
    return commitWorldCommand(commandType, origin, {
        ...parameters,
        expectedRevision: current.revision,
        expectedProfessionRevision: professionRevision,
    }, () => {
        const latest = get().professionFacilityLibrary || createEmptyProfessionFacilityLibraryStateV1();
        const latestProfessions = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
        if (latest.revision !== current.revision || latestProfessions.revision !== professionRevision) {
            throw new Error('PROFESSION_FACILITY_LIBRARY_REVISION_CONFLICT');
        }
        const next = apply(latest, latestProfessions);
        assertProfessionJobProfileReferences(get, { professionFacilityLibrary: next }, 'COMMIT');
        set({ professionFacilityLibrary: next });
        return next;
    }).then(result => {
        const saved = get().professionFacilityLibrary || createEmptyProfessionFacilityLibraryStateV1();
        const savedProfessions = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
        const errors = validateProfessionFacilityLibraryStateV1(saved, savedProfessions);
        if (errors.length || saved.revision !== preview.revision || JSON.stringify(saved) !== JSON.stringify(result)) {
            throw new Error('PROFESSION_FACILITY_LIBRARY_READBACK_MISMATCH:' + errors.join('|'));
        }
        assertProfessionJobProfileReferences(get, {}, 'READBACK');
        return structuredClone(saved);
    });
}

function commitProfessionJobProfileLibraryMutation(
    get: () => WorldState,
    set: (partial: Partial<WorldState>) => void,
    commandType: GameCommandType,
    origin: string,
    parameters: Record<string, unknown>,
    apply: (
        current: ProfessionJobProfileLibraryStateV1,
        professions: ProfessionDefinitionLibraryStateV1,
    ) => ProfessionJobProfileLibraryStateV1,
): Promise<ProfessionJobProfileLibraryStateV1> {
    const current = get().professionJobProfileLibrary || createEmptyProfessionJobProfileLibraryStateV1();
    const professionLibrary = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
    const professionRevision = professionLibrary.revision;
    const preview = apply(current, professionLibrary);
    assertProfessionJobProfileReferences(get, { professionJobProfileLibrary: preview }, 'PREVIEW');
    return commitWorldCommand(commandType, origin, {
        ...parameters,
        expectedRevision: current.revision,
        expectedProfessionRevision: professionRevision,
    }, () => {
        const latest = get().professionJobProfileLibrary || createEmptyProfessionJobProfileLibraryStateV1();
        const latestProfessions = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
        if (latest.revision !== current.revision || latestProfessions.revision !== professionRevision) {
            throw new Error('PROFESSION_JOB_PROFILE_LIBRARY_REVISION_CONFLICT');
        }
        const next = apply(latest, latestProfessions);
        assertProfessionJobProfileReferences(get, { professionJobProfileLibrary: next }, 'COMMIT');
        set({ professionJobProfileLibrary: next });
        return next;
    }).then(result => {
        const saved = get().professionJobProfileLibrary || createEmptyProfessionJobProfileLibraryStateV1();
        const savedProfessions = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
        const errors = validateProfessionJobProfileLibraryStateV1(saved, savedProfessions);
        if (errors.length || saved.revision !== preview.revision || JSON.stringify(saved) !== JSON.stringify(result)) {
            throw new Error('PROFESSION_JOB_PROFILE_LIBRARY_READBACK_MISMATCH:' + errors.join('|'));
        }
        assertProfessionJobProfileReferences(get, {}, 'READBACK');
        return structuredClone(saved);
    });
}

function legacyEventId(event: WorldEvent, index: number): string {
    return event.id || `legacy-${index}-${event.turn}-${(event.description || '').slice(0, 24)}`;
}

export const useWorldStore = create<WorldState>()(
    persist(
        (set, get) => ({
            ...initialState,

            scheduleWorldTask: async input => {
                const currentRuntime = get().worldTickRuntime || createEmptyWorldTickRuntimeState();
                const transitionPreview = enqueueWorldScheduledTask(currentRuntime, input);
                // Exact replays return their original receipt even if the actor has
                // since been removed from the live ECS registry.
                if (transitionPreview.idempotentReplay) return {
                    taskId: transitionPreview.task.taskId, status: transitionPreview.task.status,
                    taskVersion: transitionPreview.task.taskVersion, idempotentReplay: true,
                };
                // Actor references are resolved against the live ECS identity registry.
                // Display names and legacy aliases are deliberately not accepted here.
                const assertActorResolved = (): void => {
                    if (input.actorId !== 'system'
                        && (!isValidCharacterId(input.actorId) || !ecsManager.getComponent(input.actorId, 'character'))) {
                        throw new Error('WORLD_TASK_ACTOR_IDENTITY_UNKNOWN');
                    }
                };
                assertActorResolved();
                let committedDomainEventIds = new Set<string>();
                if ((input.evidenceRefs || []).length > 0) {
                    // Evidence refs are accepted only when an authoritative runtime
                    // event or committed DomainEvent can be read back. Unknown refs
                    // remain UNKNOWN and fail closed; they are never presumed valid.
                    const journal = await import('../services/domainEventJournal');
                    await journal.hydrateDomainEventJournal();
                    await journal.flushDomainEventJournal();
                    committedDomainEventIds = new Set(journal.getDomainEventJournalSnapshot()
                        .filter(event => event.status === 'committed').map(event => event.eventId));
                    const runtimeEventIds = new Set([
                        ...currentRuntime.events.map(event => event.eventId),
                        ...(currentRuntime.taskTombstones || []).flatMap(task => task.resultEventId ? [task.resultEventId] : []),
                    ]);
                    const unresolved = (input.evidenceRefs || []).filter(ref => !runtimeEventIds.has(ref) && !committedDomainEventIds.has(ref));
                    if (unresolved.length > 0) throw new Error(`WORLD_TASK_EVIDENCE_REFERENCE_UNKNOWN:${unresolved.join(',')}`);
                }
                const { executeAuthoritativeMutation } = await import('../services/authoritativeMutation');
                const requestFingerprint = transitionPreview.task.requestFingerprint;
                return executeAuthoritativeMutation({
                    mode: 'story', commandType: 'world.scheduled-task.enqueue', actorId: input.actorId,
                    commandId: `world.task.enqueue:${input.idempotencyKey}`,
                    origin: 'world-tick-runtime:schedule-task',
                    parameters: {
                        taskId: input.taskId, idempotencyKey: input.idempotencyKey, requestFingerprint,
                        actorId: input.actorId, taskType: input.taskType, dueAtWorldHours: input.dueAtWorldHours,
                    },
                    mutate: () => {
                        assertActorResolved();
                        const latestRuntime = get().worldTickRuntime || createEmptyWorldTickRuntimeState();
                        const latestRuntimeEventIds = new Set([
                            ...latestRuntime.events.map(event => event.eventId),
                            ...(latestRuntime.taskTombstones || []).flatMap(task => task.resultEventId ? [task.resultEventId] : []),
                        ]);
                        const unresolvedLatestEvidence = (input.evidenceRefs || []).filter(ref =>
                            !latestRuntimeEventIds.has(ref) && !committedDomainEventIds.has(ref));
                        if (unresolvedLatestEvidence.length > 0) {
                            throw new Error(`WORLD_TASK_EVIDENCE_REFERENCE_UNKNOWN:${unresolvedLatestEvidence.join(',')}`);
                        }
                        const transition = enqueueWorldScheduledTask(latestRuntime, input);
                        if (!transition.idempotentReplay) set({ worldTickRuntime: transition.state });
                        return {
                            taskId: transition.task.taskId, status: transition.task.status,
                            taskVersion: transition.task.taskVersion, idempotentReplay: transition.idempotentReplay,
                        };
                    },
                });
            },

            cancelWorldTask: async (taskId, reason) => {
                const currentState = get().worldTickRuntime || createEmptyWorldTickRuntimeState();
                const currentTask = currentState.tasks.find(task => task.taskId === taskId);
                const archivedTask = (currentState.taskTombstones || []).find(task => task.taskId === taskId);
                if (!currentTask) return archivedTask
                    ? { taskId, status: archivedTask.status, taskVersion: archivedTask.taskVersion, idempotentReplay: true }
                    : null;
                if (['COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED', 'BLOCKED'].includes(currentTask.status)) {
                    return { taskId, status: currentTask.status, taskVersion: currentTask.taskVersion, idempotentReplay: true };
                }
                const { executeAuthoritativeMutation } = await import('../services/authoritativeMutation');
                const { useGameStore } = await import('./useGameStore');
                const cancelAtWorldHours = useGameStore.getState().gameTimeInHours;
                return executeAuthoritativeMutation({
                    mode: 'story', commandType: 'world.scheduled-task.cancel', actorId: 'system',
                    commandId: `world.task.cancel:${taskId}:${currentTask.taskVersion}`,
                    origin: 'world-tick-runtime:cancel-task',
                    parameters: { taskId, taskVersion: currentTask.taskVersion, reason },
                    mutate: () => {
                        const transition = cancelWorldScheduledTask(get().worldTickRuntime || createEmptyWorldTickRuntimeState(),
                            taskId, cancelAtWorldHours, reason);
                        if (!transition) return null;
                        set({ worldTickRuntime: transition.state });
                        return {
                            taskId: transition.task.taskId, status: transition.task.status,
                            taskVersion: transition.task.taskVersion, idempotentReplay: transition.idempotentReplay,
                        };
                    },
                });
            },

            _internal_processWorldTickRuntime: input => {
                const current = get().worldTickRuntime || createEmptyWorldTickRuntimeState();
                const runtimeValidation = validateWorldTickRuntimeState(current);
                if (!runtimeValidation.valid) {
                    throw new Error(`WORLD_TICK_RUNTIME_STATE_INVALID:${runtimeValidation.errors.join(',')}`);
                }
                const journalSnapshot = getDomainEventJournalReadSnapshot();
                const committedDomainEventIds = new Set(journalSnapshot.journal.events
                    .filter(event => event.status === 'committed').map(event => event.eventId));
                const runtimeEventIds = new Set([
                    ...current.events.map(event => event.eventId),
                    ...(current.taskTombstones || []).flatMap(task => task.resultEventId ? [task.resultEventId] : []),
                ]);
                const processed = processWorldTickRuntime(current, {
                    ...input,
                    resolveActor: actorId => actorId === 'system' ? 'TRUE'
                        : isValidCharacterId(actorId) && ecsManager.getComponent(actorId, 'character') ? 'TRUE' : 'FALSE',
                    resolveEvidence: refs => refs.every(ref => runtimeEventIds.has(ref)
                        || (journalSnapshot.readiness.ready && committedDomainEventIds.has(ref))) ? 'TRUE' : 'UNKNOWN',
                });
                if (processed.state !== current) set({ worldTickRuntime: processed.state });
                return processed.summary;
            },
            _internal_transitionReadyWorldTask: input => {
                const current = get().worldTickRuntime || createEmptyWorldTickRuntimeState();
                const transition = transitionReadyWorldScheduledTask(current, input);
                if (transition.state !== current) set({ worldTickRuntime: transition.state });
                return { taskId: transition.task.taskId, status: transition.task.status,
                    taskVersion: transition.task.taskVersion, ...(transition.event ? { event: transition.event } : {}) };
            },

            _internal_addWorldEvents: async (turn, descriptions) => {
                const clean = Array.isArray(descriptions) ? descriptions.filter(item => typeof item === 'string' && item.trim())
                    .map(item => sanitizeNarrativeWorldText(item).text).filter(Boolean) : [];
                if (clean.length === 0) return;
                const newEvents = clean.map(description => ({ id: newId('wevt'), turn, description, status: 'player' as const }));
                await commitWorldCommand('world.events.add', 'world-store:add-world-events', { eventIds: newEvents.map(event => event.id), count: newEvents.length }, () => {
                    set(state => ({ worldEvents: [...state.worldEvents, ...newEvents] }));
                });
            },

            addRumorEvent: async (turn, description) => {
                const clean = typeof description === 'string' ? sanitizeNarrativeWorldText(description).text : '';
                if (!clean) return;
                const event = { id: newId('wevt'), turn, description: clean, status: 'rumor' as const };
                await commitWorldCommand('world.events.add', 'world-store:add-rumor', { eventId: event.id, status: event.status }, () => {
                    set(state => ({ worldEvents: [...state.worldEvents, event] }));
                });
            },

            removeWorldEvent: async id => {
                const matched = get().worldEvents.some((event, index) => legacyEventId(event, index) === id || event.description === id);
                if (!matched) return;
                await commitWorldCommand('world.events.remove', 'world-store:remove-event', { reference: id }, () => {
                    set(state => ({
                        worldEvents: state.worldEvents.filter((event, index) => legacyEventId(event, index) !== id && event.description !== id),
                    }));
                });
            },

            confirmWorldEvent: async id => {
                const matched = get().worldEvents.some((event, index) => event.id === id || (!event.id && event.description === id)
                    || legacyEventId(event, index) === id);
                if (!matched) return;
                await commitWorldCommand('world.events.confirm', 'world-store:confirm-event', { reference: id }, () => {
                    set(state => ({
                        worldEvents: state.worldEvents.map((event, index) =>
                            event.id === id || legacyEventId(event, index) === id || (!event.id && event.description === id)
                                ? { ...event, id: event.id || legacyEventId(event, index), status: 'confirmed' as const }
                                : event,
                        ),
                    }));
                });
            },

            addManualWorldEvent: async (turn, description) => {
                const clean = typeof description === 'string' ? sanitizeNarrativeWorldText(description).text : '';
                if (!clean) return;
                const event = { id: newId('wevt'), turn, description: clean, status: 'rumor' as const };
                await commitWorldCommand('world.events.add', 'world-store:add-manual-event', { eventId: event.id, status: event.status }, () => {
                    set(state => ({ worldEvents: [...state.worldEvents, event] }));
                });
            },

            confirmAllRumors: async () => {
                const rumors = get().worldEvents.filter(event => (event.status || 'player') === 'rumor');
                if (rumors.length === 0) return [];
                return await commitWorldCommand('world.events.confirm-all', 'world-store:confirm-all-rumors', { count: rumors.length }, () => {
                    const ids: string[] = [];
                    set(state => ({
                        worldEvents: state.worldEvents.map((event, index) => {
                            if ((event.status || 'player') !== 'rumor') return event;
                            const id = event.id || legacyEventId(event, index);
                            ids.push(id);
                            return { ...event, id, status: 'confirmed' as const };
                        }),
                    }));
                    return ids;
                });
            },

            _internal_applyWorldUpdate: async update => {
                if (!update || !Array.isArray(update.newCountries)) return;
                // Country names are presentation text, never authoritative identity.
                // Merge by stable CountryId, accepting distinct same-name entities,
                // ignoring exact idempotent replays, and rejecting conflicting IDs
                // before the Store's single durable world.countries.set command.
                const merged = mergeWorldGraphAdditions(get().countries, update.newCountries as Country[]);
                if (merged.addedCountryIds.length === 0) return;
                await get()._internal_setCountries(merged.countries);
            },

            _internal_setCultivationSystemMap: async (map, enabled) => {
                const safeMap = Object.fromEntries(Object.entries(map || {}).filter(([, value]) => typeof value === 'number' && Number.isFinite(value)));
                await commitWorldCommand('world.cultivation-map.set', 'world-store:set-cultivation-map', { keys: Object.keys(safeMap), ...(typeof enabled === 'boolean' ? { enabled } : {}) }, () => {
                    set({ cultivationSystemMap: safeMap, ...(typeof enabled === 'boolean' ? { cultivationWorldEnabled: enabled } : {}) });
                });
            },

            getTechniqueDefinitionReferences: async definitionId => {
                const [{ useCharacterStore }, { useGameStore }, { useInventoryStore }, { useCharacterInventoryStore }] = await Promise.all([
                    import('./useCharacterStore'), import('./useGameStore'), import('./useInventoryStore'), import('./useCharacterInventoryStore'),
                ]);
                const characters = useCharacterStore.getState().getAllCharacters();
                const game = useGameStore.getState();
                const protagonistId = useCharacterStore.getState().protagonistId;
                const roots = [
                    ...characters.map(character => ({
                        ownerType: 'character-ability' as const,
                        ownerId: character.characterId || character.name,
                        value: character,
                        description: `角色 ${character.name}`,
                    })),
                    ...get().countries.map(country => ({
                        ownerType: 'faction-course' as const,
                        ownerId: country.id,
                        value: country,
                        description: `世界地域 ${country.name}`,
                    })),
                    {
                        ownerType: 'owned-book' as const,
                        ownerId: protagonistId || 'protagonist:inventory',
                        value: { inventory: useInventoryStore.getState().inventory || [] },
                        description: '主角背包中的典籍',
                    },
                    ...Object.entries(useCharacterInventoryStore.getState().inventories || {}).map(([characterId, items]) => ({
                        ownerType: 'owned-book' as const,
                        ownerId: characterId,
                        value: { inventory: items || [] },
                        description: `NPC ${characterId} 背包中的典籍`,
                    })),
                    {
                        ownerType: 'story-archive' as const,
                        ownerId: 'active-world:recent-story-window',
                        value: game.storyHistory || [],
                        description: '当前世界最近剧情窗口',
                    },
                ];
                const liveReferences = collectTechniqueDefinitionReferences(roots)
                    .filter(reference => reference.definitionId === definitionId);
                // The archive repository verifies page hashes/metadata while scanning
                // every visible segment, including inherited prefixes after a fork.
                // Errors propagate: unknown historical references must block hard delete.
                const archiveRepository = await import('../services/storyArchiveRepository');
                const archivedReferences = await archiveRepository.getStoryArchiveTechniqueDefinitionReferences(definitionId);
                const unique = new Map<string, typeof liveReferences[number]>();
                for (const reference of [...liveReferences, ...archivedReferences]) {
                    const key = `${reference.ownerType}|${reference.ownerId}|${reference.definitionId}|${reference.definitionVersion}`;
                    if (!unique.has(key)) unique.set(key, reference);
                }
                return [...unique.values()];
            },

            createTechniqueTemplateExample: async input => {
                const exampleId = input.exampleId || newId('tech-example');
                const existing = get().techniqueTemplateExamples || [];
                if (existing.some(row => row.exampleId === exampleId)) {
                    throw new Error('TECHNIQUE_TEMPLATE_EXAMPLE_ID_ALREADY_EXISTS');
                }
                const record = createTechniqueTemplateExampleRecord({ ...input, exampleId });
                await commitWorldCommand('world.technique-example.create', 'world:technique-example:create', {
                    exampleId, exampleVersion: record.exampleVersion, kind: record.kind,
                    expectedTemplateId: record.expectedTemplateId,
                }, () => {
                    const latestRows = get().techniqueTemplateExamples || [];
                    if (latestRows.some(row => row.exampleId === exampleId)) {
                        throw new Error('TECHNIQUE_TEMPLATE_EXAMPLE_ID_ALREADY_EXISTS');
                    }
                    set({ techniqueTemplateExamples: [...latestRows, record] });
                });
                return record;
            },

            updateTechniqueTemplateExample: async (exampleId, expectedVersion, patch, updatedAtWorldHours) => {
                const rows = get().techniqueTemplateExamples || [];
                const current = rows.filter(row => row.exampleId === exampleId && row.status === 'active')
                    .sort((a, b) => b.exampleVersion - a.exampleVersion)[0];
                if (!current || current.exampleVersion !== expectedVersion) {
                    throw new Error('TECHNIQUE_TEMPLATE_EXAMPLE_VERSION_CONFLICT');
                }
                let committed = reviseTechniqueTemplateExampleRecord(current, patch, updatedAtWorldHours);
                await commitWorldCommand('world.technique-example.update', 'world:technique-example:update', {
                    exampleId, expectedVersion, nextVersion: committed.exampleVersion,
                }, () => {
                    const latestRows = get().techniqueTemplateExamples || [];
                    const latest = latestRows.find(row => row.exampleId === exampleId
                        && row.exampleVersion === expectedVersion && row.status === 'active');
                    if (!latest || latest.locked) throw new Error('TECHNIQUE_TEMPLATE_EXAMPLE_VERSION_CONFLICT');
                    committed = reviseTechniqueTemplateExampleRecord(latest, patch, updatedAtWorldHours);
                    set({
                        techniqueTemplateExamples: latestRows
                            .map(row => row.exampleId === exampleId && row.exampleVersion === expectedVersion
                                ? { ...row, status: 'superseded' as const } : row)
                            .concat(committed),
                    });
                });
                return committed;
            },

            duplicateTechniqueTemplateExample: async (example, newExampleId, createdAtWorldHours) => {
                const id = newExampleId || newId('tech-example');
                const rows = get().techniqueTemplateExamples || [];
                if (rows.some(row => row.exampleId === id)) throw new Error('TECHNIQUE_TEMPLATE_EXAMPLE_ID_ALREADY_EXISTS');
                const now = Number.isFinite(createdAtWorldHours) ? Number(createdAtWorldHours) : (await import('./useGameStore')).useGameStore.getState().gameTimeInHours;
                const record = duplicateTechniqueTemplateExampleRecord(example, id, now);
                await commitWorldCommand('world.technique-example.duplicate', 'world:technique-example:duplicate', {
                    sourceExampleId: example.exampleId, sourceVersion: example.exampleVersion,
                    exampleId: id, exampleVersion: record.exampleVersion,
                }, () => {
                    const latestRows = get().techniqueTemplateExamples || [];
                    if (latestRows.some(row => row.exampleId === id)) throw new Error('TECHNIQUE_TEMPLATE_EXAMPLE_ID_ALREADY_EXISTS');
                    set({ techniqueTemplateExamples: [...latestRows, record] });
                });
                return record;
            },

            setTechniqueTemplateExampleLocked: async (exampleId, expectedVersion, locked, updatedAtWorldHours) => {
                const rows = get().techniqueTemplateExamples || [];
                const current = rows.filter(row => row.exampleId === exampleId && row.status === 'active')
                    .sort((a, b) => b.exampleVersion - a.exampleVersion)[0];
                if (!current || current.exampleVersion !== expectedVersion) {
                    throw new Error('TECHNIQUE_TEMPLATE_EXAMPLE_VERSION_CONFLICT');
                }
                const preview = versionTechniqueTemplateExampleLock(current, locked, updatedAtWorldHours);
                if (preview === current) return current;
                let committed = preview;
                await commitWorldCommand('world.technique-example.lock', 'world:technique-example:lock', {
                    exampleId, expectedVersion, nextVersion: preview.exampleVersion, locked,
                }, () => {
                    const latestRows = get().techniqueTemplateExamples || [];
                    const latest = latestRows.find(row => row.exampleId === exampleId
                        && row.exampleVersion === expectedVersion && row.status === 'active');
                    if (!latest) throw new Error('TECHNIQUE_TEMPLATE_EXAMPLE_VERSION_CONFLICT');
                    committed = versionTechniqueTemplateExampleLock(latest, locked, updatedAtWorldHours);
                    if (committed === latest) return;
                    set({
                        techniqueTemplateExamples: latestRows
                            .map(row => row.exampleId === exampleId && row.exampleVersion === expectedVersion
                                ? { ...row, status: 'superseded' as const } : row)
                            .concat(committed),
                    });
                });
                return committed;
            },

            retireTechniqueTemplateExample: async (exampleId, expectedVersion, updatedAtWorldHours) => {
                const rows = get().techniqueTemplateExamples || [];
                const current = rows.filter(row => row.exampleId === exampleId && row.status === 'active')
                    .sort((a, b) => b.exampleVersion - a.exampleVersion)[0];
                if (!current || current.exampleVersion !== expectedVersion) {
                    throw new Error('TECHNIQUE_TEMPLATE_EXAMPLE_VERSION_CONFLICT');
                }
                let retired = retireTechniqueTemplateExampleRecord(current, updatedAtWorldHours);
                await commitWorldCommand('world.technique-example.retire', 'world:technique-example:retire', {
                    exampleId, expectedVersion, retiredVersion: retired.exampleVersion,
                }, () => {
                    const latestRows = get().techniqueTemplateExamples || [];
                    const latest = latestRows.find(row => row.exampleId === exampleId
                        && row.exampleVersion === expectedVersion && row.status === 'active');
                    if (!latest) throw new Error('TECHNIQUE_TEMPLATE_EXAMPLE_VERSION_CONFLICT');
                    retired = retireTechniqueTemplateExampleRecord(latest, updatedAtWorldHours);
                    set({
                        techniqueTemplateExamples: latestRows
                            .map(row => row.exampleId === exampleId && row.exampleVersion === expectedVersion
                                ? { ...row, status: 'superseded' as const } : row)
                            .concat(retired),
                    });
                });
                return retired;
            },

            getTechniqueTemplateExampleReferences: async exampleId => {
                const prefix = `template-example:${exampleId}@`;
                return (get().techniqueLibrary || []).filter(definition => definition.createdBy?.startsWith(prefix));
            },

            deleteTechniqueTemplateExample: async exampleId => {
                const rows = get().techniqueTemplateExamples || [];
                if (!rows.some(row => row.exampleId === exampleId)) throw new Error('TECHNIQUE_TEMPLATE_EXAMPLE_NOT_FOUND');
                const references = await get().getTechniqueTemplateExampleReferences(exampleId);
                if (references.length) {
                    throw new Error(`TECHNIQUE_TEMPLATE_EXAMPLE_REFERENCED:${references.map(row => `${row.definitionId}@${row.definitionVersion}`).join(',')}`);
                }
                await commitWorldCommand('world.technique-example.delete', 'world:technique-example:delete', {
                    exampleId, deletedVersions: rows.filter(row => row.exampleId === exampleId).map(row => row.exampleVersion),
                }, () => {
                    const latestRows = get().techniqueTemplateExamples || [];
                    if (!latestRows.some(row => row.exampleId === exampleId)) {
                        throw new Error('TECHNIQUE_TEMPLATE_EXAMPLE_NOT_FOUND');
                    }
                    // Recheck in the authoritative mutation: a definition may have
                    // been created after the preflight reference scan.
                    const prefix = `template-example:${exampleId}@`;
                    const latestReferences = (get().techniqueLibrary || []).filter(definition =>
                        definition.createdBy?.startsWith(prefix));
                    if (latestReferences.length > 0) {
                        throw new Error(`TECHNIQUE_TEMPLATE_EXAMPLE_REFERENCED:${latestReferences.map(row => `${row.definitionId}@${row.definitionVersion}`).join(',')}`);
                    }
                    set({ techniqueTemplateExamples: latestRows.filter(row => row.exampleId !== exampleId) });
                });
            },

            createTechniqueDefinition: async input => {
                const definitionId = input.definitionId || newId('techdef');
                const currentRows = get().techniqueLibrary || [];
                if (currentRows.some(row => row.definitionId === definitionId)) {
                    throw new Error('TECHNIQUE_DEFINITION_ID_ALREADY_EXISTS');
                }
                const record = buildTechniqueDefinition({ ...input, definitionId, definitionVersion: 1 });
                await commitWorldCommand('world.technique-library.create', 'world:technique-library:create', {
                    definitionId, definitionVersion: record.definitionVersion, templateId: record.templateId,
                    category: record.category, subCategory: record.subCategory,
                }, () => {
                    set(state => ({ techniqueLibrary: [...(state.techniqueLibrary || []), record] }));
                });
                return record;
            },

            createTechniqueDefinitionsBulk: async inputs => {
                if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > 100) {
                    throw new Error('TECHNIQUE_LIBRARY_BATCH_SIZE_INVALID');
                }
                const currentRows = get().techniqueLibrary || [];
                const preparedInputs = inputs.map(input => ({
                    ...input,
                    definitionId: input.definitionId || newId('techdef'),
                    definitionVersion: 1,
                }));
                const records = buildTechniqueDefinitionBatch(preparedInputs);
                const existingIds = new Set(currentRows.map(row => row.definitionId));
                const conflicts = records.filter(row => existingIds.has(row.definitionId)).map(row => row.definitionId);
                if (conflicts.length) {
                    throw new Error(`TECHNIQUE_DEFINITION_ID_ALREADY_EXISTS:${conflicts.join(',')}`);
                }
                return await commitWorldCommand(
                    'world.technique-library.bulk-create',
                    'world:technique-library:bulk-create',
                    {
                        definitionIds: records.map(row => row.definitionId),
                        definitionVersions: records.map(row => row.definitionVersion),
                        count: records.length,
                        sourceKinds: [...new Set(records.map(row => row.source))],
                    },
                    () => {
                        // Recheck against the latest snapshot inside the authoritative
                        // mutation. The single set is the only write for the whole batch.
                        const latestRows = get().techniqueLibrary || [];
                        const latestIds = new Set(latestRows.map(row => row.definitionId));
                        const latestConflicts = records.filter(row => latestIds.has(row.definitionId)).map(row => row.definitionId);
                        if (latestConflicts.length) {
                            throw new Error(`TECHNIQUE_DEFINITION_ID_ALREADY_EXISTS:${latestConflicts.join(',')}`);
                        }
                        set(state => ({
                            techniqueLibrary: [...(state.techniqueLibrary || []), ...records],
                        }));
                        return records;
                    },
                );
            },

            importTechniqueDefinitionSnapshots: async definitions => {
                const currentRows = get().techniqueLibrary || [];
                const preview = mergeTechniqueDefinitionSnapshotBundle(currentRows, definitions);
                if (preview.length === currentRows.length) return currentRows;
                const addedRows = preview.slice(currentRows.length);
                return await commitWorldCommand(
                    'world.technique-library.snapshot-import',
                    'world:technique-library:snapshot-import',
                    {
                        definitionIds: addedRows.map(row => row.definitionId),
                        definitionVersions: addedRows.map(row => row.definitionVersion),
                        count: addedRows.length,
                    },
                    () => {
                        // Recompute against the latest library inside the same
                        // authoritative transaction; never overwrite an existing
                        // immutable version or silently accept a version-set conflict.
                        const latestRows = get().techniqueLibrary || [];
                        const latestMerged = mergeTechniqueDefinitionSnapshotBundle(latestRows, definitions);
                        if (latestMerged.length !== latestRows.length) {
                            set({ techniqueLibrary: latestMerged });
                        }
                        return latestMerged;
                    },
                );
            },

            updateTechniqueDefinition: async (definitionId, expectedVersion, patch, updatedAtWorldHours) => {
                const rows = get().techniqueLibrary || [];
                const current = resolveCurrentTechniqueDefinition(rows, definitionId);
                if (!current || current.definitionVersion !== expectedVersion) {
                    throw new Error('TECHNIQUE_DEFINITION_VERSION_CONFLICT');
                }
                const record = buildTechniqueDefinition({
                    ...current,
                    ...patch,
                    definitionId,
                    definitionVersion: current.definitionVersion + 1,
                    createdAtWorldHours: current.createdAtWorldHours,
                    updatedAtWorldHours,
                    createdBy: current.createdBy,
                    source: current.source,
                    status: 'active',
                });
                await commitWorldCommand('world.technique-library.update', 'world:technique-library:update', {
                    definitionId, expectedVersion, nextVersion: record.definitionVersion,
                }, () => {
                    set(state => ({
                        techniqueLibrary: (state.techniqueLibrary || []).map(row =>
                            row.definitionId === definitionId && row.definitionVersion === current.definitionVersion
                                ? { ...row, status: 'superseded' as const } : row
                        ).concat(record),
                    }));
                });
                return record;
            },

            duplicateTechniqueDefinition: async (definitionId, newDefinitionId, createdAtWorldHours) => {
                const rows = get().techniqueLibrary || [];
                const current = resolveCurrentTechniqueDefinition(rows, definitionId);
                if (!current) throw new Error('TECHNIQUE_DEFINITION_NOT_FOUND_OR_RETIRED');
                const duplicateId = newDefinitionId || newId('techdef');
                if (rows.some(row => row.definitionId === duplicateId)) throw new Error('TECHNIQUE_DEFINITION_ID_ALREADY_EXISTS');
                const now = Number.isFinite(createdAtWorldHours) ? Number(createdAtWorldHours) : current.updatedAtWorldHours;
                const record = buildTechniqueDefinition({
                    ...current,
                    definitionId: duplicateId,
                    definitionVersion: 1,
                    createdAtWorldHours: now,
                    updatedAtWorldHours: now,
                    createdBy: 'duplicate',
                    source: 'manual',
                    status: 'active',
                });
                await commitWorldCommand('world.technique-library.duplicate', 'world:technique-library:duplicate', {
                    sourceDefinitionId: definitionId, definitionId: duplicateId, definitionVersion: 1,
                }, () => {
                    set(state => ({ techniqueLibrary: [...(state.techniqueLibrary || []), record] }));
                });
                return record;
            },

            retireTechniqueDefinition: async (definitionId, expectedVersion, updatedAtWorldHours) => {
                const rows = get().techniqueLibrary || [];
                const current = resolveCurrentTechniqueDefinition(rows, definitionId);
                if (!current || current.definitionVersion !== expectedVersion) {
                    throw new Error('TECHNIQUE_DEFINITION_VERSION_CONFLICT');
                }
                const retired = buildTechniqueDefinition({
                    ...current,
                    definitionId,
                    definitionVersion: current.definitionVersion + 1,
                    createdAtWorldHours: current.createdAtWorldHours,
                    updatedAtWorldHours,
                    createdBy: current.createdBy,
                    source: current.source,
                    status: 'retired',
                });
                await commitWorldCommand('world.technique-library.retire', 'world:technique-library:retire', {
                    definitionId, expectedVersion, retiredVersion: retired.definitionVersion,
                }, () => {
                    set(state => ({
                        techniqueLibrary: (state.techniqueLibrary || []).map(row =>
                            row.definitionId === definitionId && row.definitionVersion === current.definitionVersion
                                ? { ...row, status: 'superseded' as const } : row
                        ).concat(retired),
                    }));
                });
                return retired;
            },

            deleteTechniqueDefinition: async definitionId => {
                const rows = get().techniqueLibrary || [];
                const references = await get().getTechniqueDefinitionReferences(definitionId);
                if (references.length > 0) {
                    throw new Error(`TECHNIQUE_DEFINITION_REFERENCED:${references.map(row => `${row.ownerType}:${row.ownerId}`).join(',')}`);
                }
                if (!rows.some(row => row.definitionId === definitionId)) throw new Error('TECHNIQUE_DEFINITION_NOT_FOUND');
                await commitWorldCommand('world.technique-library.delete', 'world:technique-library:delete', {
                    definitionId, deletedVersions: rows.filter(row => row.definitionId === definitionId).map(row => row.definitionVersion),
                }, () => {
                    set(state => ({ techniqueLibrary: (state.techniqueLibrary || []).filter(row => row.definitionId !== definitionId) }));
                });
            },

            _internal_setCountries: async countries => {
                const safeCountries = (Array.isArray(countries) ? countries : []).flatMap(country => {
                    try {
                        const name = assertWorldTextAllowed(String(country?.name || ''), '地域名称');
                        const description = assertWorldTextAllowed(String(country?.description || ''), '地域简介');
                        const rootFactions = (Array.isArray(country?.factions) ? country.factions : []).flatMap(faction => {
                            const safeFaction = sanitizeFactionWorldContent(faction);
                            if (!safeFaction) { console.warn('[world-content-policy] skipped root faction with prohibited identity or description'); return []; }
                            return [safeFaction];
                        });
                        const cities = (Array.isArray(country?.cities) ? country.cities : []).flatMap(city => {
                            try {
                                const cityName = assertWorldTextAllowed(String(city?.name || ''), '城市名称');
                                const cityDescription = assertWorldTextAllowed(String(city?.description || ''), '城市简介');
                                const factions = (Array.isArray(city?.factions) ? city.factions : []).flatMap(faction => {
                                    const safeFaction = sanitizeFactionWorldContent(faction);
                                    if (!safeFaction) {
                                        console.warn('[world-content-policy] skipped faction with prohibited identity or description');
                                        return [];
                                    }
                                    return [safeFaction];
                                });
                                return [{ ...city, name: cityName, description: cityDescription, factions }];
                            } catch (error) { console.warn('[world-content-policy] skipped prohibited city', error); return []; }
                        });
                        return [{ ...country, name, description, cities, factions: rootFactions }];
                    } catch (error) { console.warn('[world-content-policy] skipped prohibited region', error); return []; }
                });
                // Stable identity is assigned/validated before authoritative commit.
                // Duplicate IDs fail closed; duplicate display names remain legal.
                const normalizedCountries = normalizeWorldGraphIds(safeCountries);
                const cohortGraph = validateFactionCohortWorldGraph(normalizedCountries);
                if (!cohortGraph.ok) throw new Error('FACTION_COHORT_WORLD_GRAPH_INVALID:' + cohortGraph.errors.join('|'));

                const issuerRegistry = get().professionQualificationIssuerRegistry === undefined ? createEmptyProfessionQualificationIssuerRegistryStateV1() : get().professionQualificationIssuerRegistry;
                const issuerErrors = validateProfessionQualificationIssuerRegistryStateV1(issuerRegistry, normalizedCountries);
                if (issuerErrors.length) throw new Error('PROFESSION_QUALIFICATION_ISSUER_FACTION_REFERENCE_CONFLICT:' + issuerErrors.join('|'));
                const assessmentLedger = get().professionQualificationAssessmentLedger === undefined
                    ? createEmptyProfessionQualificationAssessmentLedgerV1() : get().professionQualificationAssessmentLedger;
                const assessmentErrors = validateProfessionQualificationAssessmentLedgerV1(assessmentLedger, {
                    countries: normalizedCountries,
                    characters: useCharacterStore.getState().getAllCharacters(),
                    professionDefinitionLibrary: get().professionDefinitionLibrary,
                    professionQualificationLibrary: get().professionQualificationLibrary,
                    professionQualificationIssuerRegistry: issuerRegistry,
                });
                if (assessmentErrors.length) throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_FACTION_REFERENCE_CONFLICT:' + assessmentErrors.join('|'));
                await commitWorldCommand('world.countries.set', 'world-store:set-countries', {
                    countryIds: normalizedCountries.map(country => country.id),
                    cityCount: normalizedCountries.reduce((sum, country) => sum + country.cities.length, 0),
                    factionCount: normalizedCountries.reduce((sum, country) => sum + (country.factions?.length || 0) + country.cities.reduce((citySum, city) => citySum + city.factions.length, 0), 0),
                }, () => {
                    const latestCohortGraph = validateFactionCohortWorldGraph(normalizedCountries);
                    if (!latestCohortGraph.ok) throw new Error('FACTION_COHORT_WORLD_GRAPH_INVALID:' + latestCohortGraph.errors.join('|'));
                    const latestIssuerRegistry = get().professionQualificationIssuerRegistry === undefined ? createEmptyProfessionQualificationIssuerRegistryStateV1() : get().professionQualificationIssuerRegistry;
                    const latestIssuerErrors = validateProfessionQualificationIssuerRegistryStateV1(latestIssuerRegistry, normalizedCountries);
                    if (latestIssuerErrors.length) throw new Error('PROFESSION_QUALIFICATION_ISSUER_FACTION_REFERENCE_CONFLICT:' + latestIssuerErrors.join('|'));
                    const latestAssessmentLedger = get().professionQualificationAssessmentLedger === undefined
                        ? createEmptyProfessionQualificationAssessmentLedgerV1() : get().professionQualificationAssessmentLedger;
                    const latestAssessmentErrors = validateProfessionQualificationAssessmentLedgerV1(latestAssessmentLedger, {
                        countries: normalizedCountries,
                        characters: useCharacterStore.getState().getAllCharacters(),
                        professionDefinitionLibrary: get().professionDefinitionLibrary,
                        professionQualificationLibrary: get().professionQualificationLibrary,
                        professionQualificationIssuerRegistry: latestIssuerRegistry,
                    });
                    if (latestAssessmentErrors.length) throw new Error('PROFESSION_QUALIFICATION_ASSESSMENT_FACTION_REFERENCE_CONFLICT:' + latestAssessmentErrors.join('|'));
                    set({ countries: normalizedCountries });
                });
            },


            createProfessionDefinition: async input => {
                const current = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                const preview = applyProfessionDefinitionCreateV1(current, input);
                const profileLibrary = get().professionJobProfileLibrary || createEmptyProfessionJobProfileLibraryStateV1();
                const expectedJobProfileRevision = profileLibrary.revision;
                assertProfessionJobProfileReferences(get, { professionDefinitionLibrary: preview }, 'PREVIEW');
                assertProfessionQualificationLibraryCompatible(get().professionQualificationLibrary, preview);
                const result = await commitWorldCommand(
                    'world.profession-library.create',
                    'world-store:profession-definition:create',
                    {
                        definitionId: input.definition.id,
                        definitionVersion: input.definition.definitionVersion,
                        source: input.source,
                        expectedRevision: current.revision,
                        expectedJobProfileRevision,
                    },
                    () => {
                        const latest = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                        if (latest.revision !== current.revision) throw new Error('PROFESSION_LIBRARY_REVISION_CONFLICT');
                        const latestProfiles=get().professionJobProfileLibrary||createEmptyProfessionJobProfileLibraryStateV1();
                        if(latestProfiles.revision!==expectedJobProfileRevision)throw new Error('PROFESSION_LIBRARY_JOB_PROFILE_REVISION_CONFLICT');
                        const next = applyProfessionDefinitionCreateV1(latest, input);
                        assertProfessionQualificationLibraryCompatible(get().professionQualificationLibrary, next);
                        assertProfessionJobProfileReferences(get,{professionDefinitionLibrary:next},'COMMIT');
                        set({ professionDefinitionLibrary: next });
                        return next;
                    },
                );
                const saved = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                const errors = validateProfessionDefinitionLibraryStateV1(saved);
                assertProfessionJobProfileReferences(get,{},'READBACK');
                if (errors.length || saved.revision !== preview.revision || JSON.stringify(saved) !== JSON.stringify(result)) {
                    throw new Error('PROFESSION_LIBRARY_CREATE_READBACK_MISMATCH:' + errors.join('|'));
                }
                return structuredClone(saved);
            },

            createProfessionDefinitionsBulk: async input => {
                const current = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                const preview = applyProfessionDefinitionBulkCreateV1(current, input);
                const profileLibrary = get().professionJobProfileLibrary || createEmptyProfessionJobProfileLibraryStateV1();
                const expectedJobProfileRevision = profileLibrary.revision;
                assertProfessionJobProfileReferences(get, { professionDefinitionLibrary: preview }, 'PREVIEW');
                assertProfessionQualificationLibraryCompatible(get().professionQualificationLibrary, preview);
                const result = await commitWorldCommand(
                    'world.profession-library.bulk-create',
                    'world-store:profession-definition:bulk-create',
                    {
                        definitionIds: input.definitions.map(row => row.id),
                        definitionCount: input.definitions.length,
                        source: input.source,
                        expectedRevision: current.revision,
                        expectedJobProfileRevision,
                    },
                    () => {
                        const latest = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                        if (latest.revision !== current.revision) throw new Error('PROFESSION_LIBRARY_REVISION_CONFLICT');
                        const latestProfiles=get().professionJobProfileLibrary||createEmptyProfessionJobProfileLibraryStateV1();
                        if(latestProfiles.revision!==expectedJobProfileRevision)throw new Error('PROFESSION_LIBRARY_JOB_PROFILE_REVISION_CONFLICT');
                        const next = applyProfessionDefinitionBulkCreateV1(latest, input);
                        assertProfessionQualificationLibraryCompatible(get().professionQualificationLibrary, next);
                        assertProfessionJobProfileReferences(get,{professionDefinitionLibrary:next},'COMMIT');
                        set({ professionDefinitionLibrary: next });
                        return next;
                    },
                );
                const saved = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                const errors = validateProfessionDefinitionLibraryStateV1(saved);
                assertProfessionJobProfileReferences(get,{},'READBACK');
                if (errors.length || saved.revision !== preview.revision || JSON.stringify(saved) !== JSON.stringify(result)) {
                    throw new Error('PROFESSION_LIBRARY_BULK_CREATE_READBACK_MISMATCH:' + errors.join('|'));
                }
                return structuredClone(saved);
            },

            updateProfessionDefinition: async input => {
                const current = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                const preview = applyProfessionDefinitionUpdateV1({ state: current, ...input });
                const profileLibrary = get().professionJobProfileLibrary || createEmptyProfessionJobProfileLibraryStateV1();
                const expectedJobProfileRevision = profileLibrary.revision;
                assertProfessionJobProfileReferences(get, { professionDefinitionLibrary: preview }, 'PREVIEW');
                assertProfessionQualificationLibraryCompatible(get().professionQualificationLibrary, preview);
                const result = await commitWorldCommand(
                    'world.profession-library.update',
                    'world-store:profession-definition:update',
                    {
                        definitionId: input.definitionId,
                        expectedVersion: input.expectedVersion,
                        nextVersion: input.candidate.definitionVersion,
                        source: input.source,
                        expectedRevision: current.revision,
                        expectedJobProfileRevision,
                    },
                    () => {
                        const latest = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                        if (latest.revision !== current.revision) throw new Error('PROFESSION_LIBRARY_REVISION_CONFLICT');
                        const latestProfiles=get().professionJobProfileLibrary||createEmptyProfessionJobProfileLibraryStateV1();
                        if(latestProfiles.revision!==expectedJobProfileRevision)throw new Error('PROFESSION_LIBRARY_JOB_PROFILE_REVISION_CONFLICT');
                        const next = applyProfessionDefinitionUpdateV1({ state: latest, ...input });
                        assertProfessionQualificationLibraryCompatible(get().professionQualificationLibrary, next);
                        assertProfessionJobProfileReferences(get,{professionDefinitionLibrary:next},'COMMIT');
                        set({ professionDefinitionLibrary: next });
                        return next;
                    },
                );
                const saved = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                const errors = validateProfessionDefinitionLibraryStateV1(saved);
                assertProfessionJobProfileReferences(get,{},'READBACK');
                if (errors.length || saved.revision !== preview.revision || JSON.stringify(saved) !== JSON.stringify(result)) {
                    throw new Error('PROFESSION_LIBRARY_UPDATE_READBACK_MISMATCH:' + errors.join('|'));
                }
                return structuredClone(saved);
            },

            activateProfessionDefinition: async input => {
                const assertApprover = () => {
                    const liveStore = useCharacterStore.getState();
                    if (!input.actorCharacterId || liveStore.protagonistId !== input.actorCharacterId) throw new Error('PROFESSION_LIBRARY_ACTIVATION_APPROVER_NOT_PROTAGONIST');
                    const actor = liveStore.getAllCharacters().find(row => row.characterId === input.actorCharacterId);
                    if (!actor || actor.lifeStatus !== 'alive') throw new Error('PROFESSION_LIBRARY_ACTIVATION_APPROVER_NOT_ALIVE');
                };
                assertApprover();
                const activatedAtWorldHours = input.activatedAtWorldHours;
                if (!Number.isFinite(activatedAtWorldHours) || activatedAtWorldHours < 0) throw new Error('PROFESSION_LIBRARY_ACTIVATION_WORLD_TIME_INVALID');
                const current = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                const preview = applyProfessionDefinitionActivationV1({ state: current, ...input, activatedAtWorldHours });
                const dependencyRevisions = { qualification: get().professionQualificationLibrary.revision, course: get().professionCourseLibrary.revision,
                    facility: get().professionFacilityLibrary.revision, book: get().professionBookLibrary.revision,
                    tool: get().professionToolLibrary.revision, jobProfile: get().professionJobProfileLibrary.revision };
                assertProfessionJobProfileReferences(get, { professionDefinitionLibrary: preview }, 'PREVIEW');
                assertProfessionQualificationLibraryCompatible(get().professionQualificationLibrary, preview);
                const result = await commitWorldCommand('world.profession-library.activate', 'world-store:profession-definition:activate', {
                    definitionId: input.definitionId, expectedVersion: input.expectedVersion, nextVersion: input.expectedVersion + 1,
                    actorCharacterId: input.actorCharacterId, activatedAtWorldHours, expectedRevision: current.revision, dependencyRevisions,
                }, () => {
                    assertApprover();
                    const latest = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                    if (latest.revision !== current.revision) throw new Error('PROFESSION_LIBRARY_REVISION_CONFLICT');
                    const latestDependencies = { qualification: get().professionQualificationLibrary.revision, course: get().professionCourseLibrary.revision,
                        facility: get().professionFacilityLibrary.revision, book: get().professionBookLibrary.revision,
                        tool: get().professionToolLibrary.revision, jobProfile: get().professionJobProfileLibrary.revision };
                    if (JSON.stringify(latestDependencies) !== JSON.stringify(dependencyRevisions)) throw new Error('PROFESSION_LIBRARY_DEPENDENCY_REVISION_CONFLICT');
                    const next = applyProfessionDefinitionActivationV1({ state: latest, ...input, activatedAtWorldHours });
                    assertProfessionJobProfileReferences(get, { professionDefinitionLibrary: next }, 'COMMIT');
                    assertProfessionQualificationLibraryCompatible(get().professionQualificationLibrary, next);
                    set({ professionDefinitionLibrary: next });
                    return next;
                });
                const saved = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                const errors = validateProfessionDefinitionLibraryStateV1(saved);
                assertProfessionJobProfileReferences(get, {}, 'READBACK');
                if (errors.length || saved.revision !== preview.revision || JSON.stringify(saved) !== JSON.stringify(result)) throw new Error('PROFESSION_LIBRARY_ACTIVATION_READBACK_MISMATCH:' + errors.join('|'));
                return structuredClone(saved);
            },

            duplicateProfessionDefinition: async input => {
                const current = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                const preview = applyProfessionDefinitionDuplicateV1({ state: current, ...input });
                const profileLibrary = get().professionJobProfileLibrary || createEmptyProfessionJobProfileLibraryStateV1();
                const expectedJobProfileRevision = profileLibrary.revision;
                assertProfessionJobProfileReferences(get, { professionDefinitionLibrary: preview }, 'PREVIEW');
                assertProfessionQualificationLibraryCompatible(get().professionQualificationLibrary, preview);
                const result = await commitWorldCommand(
                    'world.profession-library.duplicate',
                    'world-store:profession-definition:duplicate',
                    {
                        sourceDefinitionId: input.sourceDefinitionId,
                        newDefinitionId: input.newDefinitionId,
                        expectedRevision: current.revision,
                        expectedJobProfileRevision,
                    },
                    () => {
                        const latest = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                        if (latest.revision !== current.revision) throw new Error('PROFESSION_LIBRARY_REVISION_CONFLICT');
                        const latestProfiles=get().professionJobProfileLibrary||createEmptyProfessionJobProfileLibraryStateV1();
                        if(latestProfiles.revision!==expectedJobProfileRevision)throw new Error('PROFESSION_LIBRARY_JOB_PROFILE_REVISION_CONFLICT');
                        const next = applyProfessionDefinitionDuplicateV1({ state: latest, ...input });
                        assertProfessionQualificationLibraryCompatible(get().professionQualificationLibrary, next);
                        assertProfessionJobProfileReferences(get,{professionDefinitionLibrary:next},'COMMIT');
                        set({ professionDefinitionLibrary: next });
                        return next;
                    },
                );
                const saved = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                const errors = validateProfessionDefinitionLibraryStateV1(saved);
                assertProfessionJobProfileReferences(get,{},'READBACK');
                if (errors.length || saved.revision !== preview.revision || JSON.stringify(saved) !== JSON.stringify(result)) {
                    throw new Error('PROFESSION_LIBRARY_DUPLICATE_READBACK_MISMATCH:' + errors.join('|'));
                }
                return structuredClone(saved);
            },

            retireProfessionDefinition: async input => {
                const current = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                const preview = applyProfessionDefinitionRetireV1({ state: current, ...input });
                const profileLibrary = get().professionJobProfileLibrary || createEmptyProfessionJobProfileLibraryStateV1();
                const expectedJobProfileRevision = profileLibrary.revision;
                assertProfessionJobProfileReferences(get, { professionDefinitionLibrary: preview }, 'PREVIEW');
                assertProfessionQualificationLibraryCompatible(get().professionQualificationLibrary, preview);
                const result = await commitWorldCommand(
                    'world.profession-library.retire',
                    'world-store:profession-definition:retire',
                    {
                        definitionId: input.definitionId,
                        expectedVersion: input.expectedVersion,
                        retiredVersion: input.expectedVersion + 1,
                        expectedRevision: current.revision,
                        expectedJobProfileRevision,
                    },
                    () => {
                        const latest = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                        if (latest.revision !== current.revision) throw new Error('PROFESSION_LIBRARY_REVISION_CONFLICT');
                        const latestProfiles=get().professionJobProfileLibrary||createEmptyProfessionJobProfileLibraryStateV1();
                        if(latestProfiles.revision!==expectedJobProfileRevision)throw new Error('PROFESSION_LIBRARY_JOB_PROFILE_REVISION_CONFLICT');
                        const next = applyProfessionDefinitionRetireV1({ state: latest, ...input });
                        assertProfessionQualificationLibraryCompatible(get().professionQualificationLibrary, next);
                        assertProfessionJobProfileReferences(get,{professionDefinitionLibrary:next},'COMMIT');
                        set({ professionDefinitionLibrary: next });
                        return next;
                    },
                );
                const saved = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                const errors = validateProfessionDefinitionLibraryStateV1(saved);
                assertProfessionJobProfileReferences(get,{},'READBACK');
                if (errors.length || saved.revision !== preview.revision || JSON.stringify(saved) !== JSON.stringify(result)) {
                    throw new Error('PROFESSION_LIBRARY_RETIRE_READBACK_MISMATCH:' + errors.join('|'));
                }
                return structuredClone(saved);
            },

            createProfessionQualificationDefinition: async input => commitProfessionQualificationLibraryMutation(
                get, set, 'world.profession-qualification-library.create',
                'world-store:profession-qualification:create',
                { qualificationId: input.definition.id, definitionVersion: input.definition.definitionVersion, source: input.source },
                (state, professions) => applyProfessionQualificationCreateV1(state, professions, input),
            ),

            createProfessionQualificationDefinitionsBulk: async input => commitProfessionQualificationLibraryMutation(
                get, set, 'world.profession-qualification-library.bulk-create',
                'world-store:profession-qualification:bulk-create',
                { qualificationIds: input.definitions.map(row => row.id), definitionCount: input.definitions.length, source: input.source },
                (state, professions) => applyProfessionQualificationBulkCreateV1(state, professions, input),
            ),

            updateProfessionQualificationDefinition: async input => commitProfessionQualificationLibraryMutation(
                get, set, 'world.profession-qualification-library.update',
                'world-store:profession-qualification:update',
                { qualificationId: input.qualificationId, expectedVersion: input.expectedVersion, nextVersion: input.candidate.definitionVersion, source: input.source },
                (state, professions) => applyProfessionQualificationUpdateV1({ state, professions, ...input }),
            ),

            duplicateProfessionQualificationDefinition: async input => commitProfessionQualificationLibraryMutation(
                get, set, 'world.profession-qualification-library.duplicate',
                'world-store:profession-qualification:duplicate',
                { sourceQualificationId: input.sourceQualificationId, newQualificationId: input.newQualificationId },
                (state, professions) => applyProfessionQualificationDuplicateV1({ state, professions, ...input }),
            ),

            retireProfessionQualificationDefinition: async input => commitProfessionQualificationLibraryMutation(
                get, set, 'world.profession-qualification-library.retire',
                'world-store:profession-qualification:retire',
                { qualificationId: input.qualificationId, expectedVersion: input.expectedVersion, retiredVersion: input.expectedVersion + 1 },
                (state, professions) => applyProfessionQualificationRetireV1({ state, professions, ...input }),
            ),

            activateProfessionQualificationDefinition: async input => {
                const applyActivation = (state: ProfessionQualificationLibraryStateV1,
                    professions: ReturnType<typeof resolveCurrentProfessionDefinitionCatalogV1>) => {
                    const liveStore = useCharacterStore.getState();
                    if (!input.actorCharacterId || liveStore.protagonistId !== input.actorCharacterId) {
                        throw new Error('PROFESSION_QUALIFICATION_LIBRARY_ACTIVATION_APPROVER_NOT_PROTAGONIST');
                    }
                    const actor = liveStore.getAllCharacters().find(row => row.characterId === input.actorCharacterId);
                    if (!actor || actor.lifeStatus !== 'alive') {
                        throw new Error('PROFESSION_QUALIFICATION_LIBRARY_ACTIVATION_APPROVER_NOT_ALIVE');
                    }
                    return applyProfessionQualificationActivationV1({ state, professions, ...input });
                };
                return commitProfessionQualificationLibraryMutation(
                    get, set, 'world.profession-qualification-library.activate',
                    'world-store:profession-qualification:activate',
                    { qualificationId: input.qualificationId, expectedVersion: input.expectedVersion,
                        actorCharacterId: input.actorCharacterId, activatedAtWorldHours: input.activatedAtWorldHours,
                        nextVersion: input.expectedVersion + 1 },
                    applyActivation,
                );
            },

            mutateProfessionQualificationIssuerRegistry: async input =>
                mutateProfessionQualificationIssuerRegistryV1(input, {
                    getWorldState: () => ({
                        countries: get().countries,
                        professionQualificationIssuerRegistry: get().professionQualificationIssuerRegistry,
                    }),
                    setWorldState: patch => set(patch),
                    getCharacterState: () => useCharacterStore.getState(),
                    commitWorldCommand,
                }),

            recordProfessionQualificationAssessment: async input =>
                recordProfessionQualificationAssessmentV1(input, {
                    getWorldState: () => ({
                        countries: get().countries,
                        professionDefinitionLibrary: get().professionDefinitionLibrary,
                        professionQualificationLibrary: get().professionQualificationLibrary,
                        professionQualificationIssuerRegistry: get().professionQualificationIssuerRegistry,
                        professionQualificationAssessmentLedger: get().professionQualificationAssessmentLedger,
                    }),
                    setWorldState: patch => set(patch),
                    getCharacterState: () => useCharacterStore.getState(),
                    getWorldHours: () => useGameStore.getState().gameTimeInHours,
                    getCommandActorCharacterId: () => useCharacterStore.getState().protagonistId,
                    commitWorldCommand,
                }),


            createProfessionCourseDefinition: async input => commitProfessionCourseLibraryMutation(
                get, set, 'world.profession-course-library.create',
                'world-store:profession-course:create',
                { courseId: input.definition.id, definitionVersion: input.definition.definitionVersion, source: input.source },
                (state, professionState) => applyProfessionCourseCreateV1(state, professionState, input),
            ),

            createProfessionCourseDefinitionsBulk: async input => commitProfessionCourseLibraryMutation(
                get, set, 'world.profession-course-library.bulk-create',
                'world-store:profession-course:bulk-create',
                { courseIds: input.definitions.map(row => row.id), definitionCount: input.definitions.length, source: input.source },
                (state, professionState) => applyProfessionCourseBulkCreateV1(state, professionState, input),
            ),

            updateProfessionCourseDefinition: async input => commitProfessionCourseLibraryMutation(
                get, set, 'world.profession-course-library.update',
                'world-store:profession-course:update',
                { courseId: input.courseId, expectedVersion: input.expectedVersion, nextVersion: input.candidate.definitionVersion, source: input.source },
                (state, professionState) => applyProfessionCourseUpdateV1({ state, professions: professionState, ...input }),
            ),

            duplicateProfessionCourseDefinition: async input => commitProfessionCourseLibraryMutation(
                get, set, 'world.profession-course-library.duplicate',
                'world-store:profession-course:duplicate',
                { sourceCourseId: input.sourceCourseId, newCourseId: input.newCourseId },
                (state, professionState) => applyProfessionCourseDuplicateV1({ state, professions: professionState, ...input }),
            ),

            retireProfessionCourseDefinition: async input => commitProfessionCourseLibraryMutation(
                get, set, 'world.profession-course-library.retire',
                'world-store:profession-course:retire',
                { courseId: input.courseId, expectedVersion: input.expectedVersion, retiredVersion: input.expectedVersion + 1 },
                (state, professionState) => applyProfessionCourseRetireV1({ state, professions: professionState, ...input }),
            ),

            activateProfessionCourseDefinition: async input => {
                const assertApprover = () => {
                    const liveStore = useCharacterStore.getState();
                    if (!input.actorCharacterId || liveStore.protagonistId !== input.actorCharacterId) {
                        throw new Error('PROFESSION_COURSE_LIBRARY_ACTIVATION_APPROVER_NOT_PROTAGONIST');
                    }
                    const actor = liveStore.getAllCharacters().find(row => row.characterId === input.actorCharacterId);
                    if (!actor || actor.lifeStatus !== 'alive') {
                        throw new Error('PROFESSION_COURSE_LIBRARY_ACTIVATION_APPROVER_NOT_ALIVE');
                    }
                };
                assertApprover();
                const activatedAtWorldHours = input.activatedAtWorldHours;
                if (!Number.isFinite(activatedAtWorldHours) || activatedAtWorldHours < 0) {
                    throw new Error('PROFESSION_COURSE_LIBRARY_ACTIVATION_WORLD_TIME_INVALID');
                }
                const current = get().professionCourseLibrary || createEmptyProfessionCourseLibraryStateV1();
                const professions = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                const dependencyRevisions = {
                    profession: professions.revision,
                    qualification: get().professionQualificationLibrary.revision,
                    facility: get().professionFacilityLibrary.revision,
                    book: get().professionBookLibrary.revision,
                    tool: get().professionToolLibrary.revision,
                    jobProfile: get().professionJobProfileLibrary.revision,
                };
                const preview = applyProfessionCourseActivationV1({
                    state: current, professions, ...input, activatedAtWorldHours,
                });
                assertProfessionJobProfileReferences(get, { professionCourseLibrary: preview }, 'PREVIEW');
                const result = await commitWorldCommand(
                    'world.profession-course-library.activate',
                    'world-store:profession-course:activate',
                    {
                        courseId: input.courseId, expectedVersion: input.expectedVersion,
                        nextVersion: input.expectedVersion + 1, actorCharacterId: input.actorCharacterId,
                        activatedAtWorldHours, expectedRevision: current.revision, dependencyRevisions,
                    },
                    () => {
                        assertApprover();
                        const latest = get().professionCourseLibrary || createEmptyProfessionCourseLibraryStateV1();
                        const latestProfessions = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                        const latestDependencies = {
                            profession: latestProfessions.revision,
                            qualification: get().professionQualificationLibrary.revision,
                            facility: get().professionFacilityLibrary.revision,
                            book: get().professionBookLibrary.revision,
                            tool: get().professionToolLibrary.revision,
                            jobProfile: get().professionJobProfileLibrary.revision,
                        };
                        if (latest.revision !== current.revision) {
                            throw new Error('PROFESSION_COURSE_LIBRARY_REVISION_CONFLICT');
                        }
                        if (JSON.stringify(latestDependencies) !== JSON.stringify(dependencyRevisions)) {
                            throw new Error('PROFESSION_COURSE_LIBRARY_DEPENDENCY_REVISION_CONFLICT');
                        }
                        const next = applyProfessionCourseActivationV1({
                            state: latest, professions: latestProfessions, ...input, activatedAtWorldHours,
                        });
                        assertProfessionJobProfileReferences(get, { professionCourseLibrary: next }, 'COMMIT');
                        set({ professionCourseLibrary: next });
                        return next;
                    },
                );
                const saved = get().professionCourseLibrary || createEmptyProfessionCourseLibraryStateV1();
                const latestProfessions = get().professionDefinitionLibrary || createEmptyProfessionDefinitionLibraryStateV1();
                const errors = validateProfessionCourseLibraryStateV1(saved, latestProfessions);
                assertProfessionJobProfileReferences(get, {}, 'READBACK');
                if (errors.length || saved.revision !== preview.revision || JSON.stringify(saved) !== JSON.stringify(result)) {
                    throw new Error('PROFESSION_COURSE_LIBRARY_ACTIVATION_READBACK_MISMATCH:' + errors.join('|'));
                }
                return structuredClone(saved);
            },


            createProfessionBookDefinitionsBulk: async input => commitProfessionBookLibraryMutation(
                get, set, 'world.profession-book-library.create',
                'world-store:profession-book:create', { ids: input.definitions.map(row => row.id), source: input.source }, (state, professions) => createProfessionBookDefinitionsBulkV1(state, professions, input),
            ),
            updateProfessionBookDefinition: async input => commitProfessionBookLibraryMutation(
                get, set, 'world.profession-book-library.update',
                'world-store:profession-book:update', { id: input.definitionId, expectedVersion: input.expectedVersion, source: input.source }, (state, professions) => updateProfessionBookDefinitionV1({ ...input, state, professions }),
            ),
            duplicateProfessionBookDefinition: async input => commitProfessionBookLibraryMutation(
                get, set, 'world.profession-book-library.duplicate',
                'world-store:profession-book:duplicate', { sourceId: input.sourceDefinitionId, newId: input.candidate.id, source: input.source }, (state, professions) => duplicateProfessionBookDefinitionV1({ ...input, state, professions }),
            ),
            activateProfessionBookDefinition: async input => commitProfessionBookLibraryMutation(
                get, set, 'world.profession-book-library.activate',
                'world-store:profession-book:activate', { id: input.definitionId, expectedVersion: input.expectedVersion }, (state, professions) => activateProfessionBookDefinitionV1({ ...input, state, professions }),
            ),
            retireProfessionBookDefinition: async input => commitProfessionBookLibraryMutation(
                get, set, 'world.profession-book-library.retire',
                'world-store:profession-book:retire', { id: input.definitionId, expectedVersion: input.expectedVersion }, (state, professions) => retireProfessionBookDefinitionV1({ ...input, state, professions }),
            ),
            createProfessionToolDefinitionsBulk: async input => commitProfessionToolLibraryMutation(
                get, set, 'world.profession-tool-library.create',
                'world-store:profession-tool:create', { ids: input.definitions.map(row => row.id), source: input.source }, (state, professions) => createProfessionToolDefinitionsBulkV1(state, professions, input),
            ),
            updateProfessionToolDefinition: async input => commitProfessionToolLibraryMutation(
                get, set, 'world.profession-tool-library.update',
                'world-store:profession-tool:update', { id: input.definitionId, expectedVersion: input.expectedVersion, source: input.source }, (state, professions) => updateProfessionToolDefinitionV1({ ...input, state, professions }),
            ),
            duplicateProfessionToolDefinition: async input => commitProfessionToolLibraryMutation(
                get, set, 'world.profession-tool-library.duplicate',
                'world-store:profession-tool:duplicate', { sourceId: input.sourceDefinitionId, newId: input.candidate.id, source: input.source }, (state, professions) => duplicateProfessionToolDefinitionV1({ ...input, state, professions }),
            ),
            activateProfessionToolDefinition: async input => commitProfessionToolLibraryMutation(
                get, set, 'world.profession-tool-library.activate',
                'world-store:profession-tool:activate', { id: input.definitionId, expectedVersion: input.expectedVersion }, (state, professions) => activateProfessionToolDefinitionV1({ ...input, state, professions }),
            ),
            retireProfessionToolDefinition: async input => commitProfessionToolLibraryMutation(
                get, set, 'world.profession-tool-library.retire',
                'world-store:profession-tool:retire', { id: input.definitionId, expectedVersion: input.expectedVersion }, (state, professions) => retireProfessionToolDefinitionV1({ ...input, state, professions }),
            ),

            createProfessionFacilityDefinition: async input => commitProfessionFacilityLibraryMutation(
                get, set, 'world.profession-facility-library.create',
                'world-store:profession-facility:create',
                { facilityId: input.definition.id, definitionVersion: input.definition.definitionVersion, source: input.source },
                (state, professionState) => applyProfessionFacilityCreateV1(state, professionState, input),
            ),

            createProfessionFacilityDefinitionsBulk: async input => commitProfessionFacilityLibraryMutation(
                get, set, 'world.profession-facility-library.bulk-create',
                'world-store:profession-facility:bulk-create',
                { facilityIds: input.definitions.map(row => row.id), definitionCount: input.definitions.length, source: input.source },
                (state, professionState) => applyProfessionFacilityBulkCreateV1(state, professionState, input),
            ),

            updateProfessionFacilityDefinition: async input => commitProfessionFacilityLibraryMutation(
                get, set, 'world.profession-facility-library.update',
                'world-store:profession-facility:update',
                { facilityId: input.facilityId, expectedVersion: input.expectedVersion, nextVersion: input.candidate.definitionVersion, source: input.source },
                (state, professionState) => applyProfessionFacilityUpdateV1({ state, professions: professionState, ...input }),
            ),

            duplicateProfessionFacilityDefinition: async input => commitProfessionFacilityLibraryMutation(
                get, set, 'world.profession-facility-library.duplicate',
                'world-store:profession-facility:duplicate',
                { sourceFacilityId: input.sourceFacilityId, newFacilityId: input.newFacilityId },
                (state, professionState) => applyProfessionFacilityDuplicateV1({ state, professions: professionState, ...input }),
            ),

            retireProfessionFacilityDefinition: async input => commitProfessionFacilityLibraryMutation(
                get, set, 'world.profession-facility-library.retire',
                'world-store:profession-facility:retire',
                { facilityId: input.facilityId, expectedVersion: input.expectedVersion, retiredVersion: input.expectedVersion + 1 },
                (state, professionState) => applyProfessionFacilityRetireV1({ state, professions: professionState, ...input }),
            ),


            createProfessionJobProfileDefinition: async input => commitProfessionJobProfileLibraryMutation(
                get, set, 'world.profession-job-profile-library.create',
                'world-store:profession-job-profile:create',
                { profileId: input.definition.id, definitionVersion: input.definition.definitionVersion, source: input.source },
                (state, professions) => applyProfessionJobProfileCreateV1(state, professions, input),
            ),

            createProfessionJobProfileDefinitionsBulk: async input => commitProfessionJobProfileLibraryMutation(
                get, set, 'world.profession-job-profile-library.bulk-create',
                'world-store:profession-job-profile:bulk-create',
                { profileIds: input.definitions.map(row => row.id), definitionCount: input.definitions.length, source: input.source },
                (state, professions) => applyProfessionJobProfileBulkCreateV1(state, professions, input),
            ),

            updateProfessionJobProfileDefinition: async input => commitProfessionJobProfileLibraryMutation(
                get, set, 'world.profession-job-profile-library.update',
                'world-store:profession-job-profile:update',
                { profileId: input.profileId, expectedVersion: input.expectedVersion, nextVersion: input.candidate.definitionVersion, source: input.source },
                (state, professions) => applyProfessionJobProfileUpdateV1({ state, professions, ...input }),
            ),

            duplicateProfessionJobProfileDefinition: async input => commitProfessionJobProfileLibraryMutation(
                get, set, 'world.profession-job-profile-library.duplicate',
                'world-store:profession-job-profile:duplicate',
                { sourceProfileId: input.sourceProfileId, newProfileId: input.newProfileId },
                (state, professions) => applyProfessionJobProfileDuplicateV1({ state, professions, ...input }),
            ),

            retireProfessionJobProfileDefinition: async input => commitProfessionJobProfileLibraryMutation(
                get, set, 'world.profession-job-profile-library.retire',
                'world-store:profession-job-profile:retire',
                { profileId: input.profileId, expectedVersion: input.expectedVersion, retiredVersion: input.expectedVersion + 1 },
                (state, professions) => applyProfessionJobProfileRetireV1({ state, professions, ...input }),
            ),

            activateProfessionJobProfileForVacancy: async input => commitProfessionJobProfileLibraryMutation(
                get, set, 'world.profession-job-profile-library.activate',
                'world-store:profession-job-profile:activate-vacancy',
                { profileId: input.profileId, expectedVersion: input.expectedVersion, factionId: input.factionId,
                    openingId: input.openingId, openingSnapshotFingerprint: input.openingSnapshotFingerprint },
                (state, professions) => applyProfessionJobProfileActivationV1(state, professions, input),
            ),

            reset: async () => {
                await commitWorldCommand('world.reset', 'world-store:reset', { previousEvents: get().worldEvents.length, previousCountries: get().countries.length }, () => {
                    set({ ...initialState });
                });
            },
        }),
        { name: SAVE_GAME_KEY, storage: createJSONStorage(() => idbStorage) },
    ),
);
