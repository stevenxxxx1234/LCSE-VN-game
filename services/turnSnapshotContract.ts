import type { Country, GamePhase, Goal, Item, StorySegment, WorldEvent, EroticStatusCard, Rumor } from '../types';
import type { LcseRuntimeSnapshot } from '../domain/lcse/persistence';
import { validateLcseRuntimeSnapshot } from '../domain/lcse/persistence';
import { validateFemaleOnlyEquipmentSlotShape } from '../domain/characterEquipmentSlotRules';
import { createLegacyCharacterId } from '../domain/characterIdentity';
import { validateWorldTickRuntimeState, type WorldTickRuntimeState } from '../domain/worldTickRuntime';
import { validateTechniqueDefinitionRecord, type TechniqueDefinitionRecord } from '../domain/techniqueLibraryRules';
import { validateProfessionUniquenessAcrossWorldV1 } from '../domain/professionUniquenessRules';
import { validateTechniqueTemplateExampleRecord, type TechniqueTemplateExampleRecord } from '../domain/techniqueTemplateExamples';
import type { ProfessionCourseOfferingStateV1 } from '../domain/professionCourseOfferingRuntime';
import {
    validateProfessionDefinitionLibraryStateV1, resolveCurrentProfessionDefinitionCatalogV1,
    type ProfessionDefinitionLibraryStateV1,
} from '../domain/professionDefinitionLibrary';
import { validateProfessionQualificationLibraryStateV1, type ProfessionQualificationLibraryStateV1 } from '../domain/professionQualificationLibrary';
import { validateProfessionCourseLibraryStateV1, type ProfessionCourseLibraryStateV1 } from '../domain/professionCourseCatalog';
import { validateProfessionBookLibraryStateV1, type ProfessionBookLibraryStateV1 } from '../domain/professionBookCatalog';
import { validateProfessionToolLibraryStateV1, type ProfessionToolLibraryStateV1 } from '../domain/professionToolCatalog';
import { validateProfessionFacilityLibraryStateV1, type ProfessionFacilityLibraryStateV1 } from '../domain/professionFacilityCatalog';
import { validateProfessionJobProfileLibraryStateV1, type ProfessionJobProfileLibraryStateV1 } from '../domain/professionJobProfileLibrary';
import { validateProfessionJobProfileReferencesV1 } from '../domain/professionJobProfileReferenceBindings';
import { validateProfessionQualificationIssuerRegistryStateV1, type ProfessionQualificationIssuerRegistryStateV1 } from '../domain/professionQualificationIssuerRegistry';
import { validateProfessionQualificationAssessmentLedgerV1, type ProfessionQualificationAssessmentLedgerStateV1 } from '../domain/professionQualificationAssessmentLedger';
import {
    validateProfessionBookItemBindingStateShapeV1,
    type ProfessionBookItemBindingStateV1,
} from '../domain/professionBookItemBindingRules';
import { validateProfessionBookStudyReceiptLedgerV1, type ProfessionBookStudyReceiptLedgerStateV1 } from '../domain/professionBookStudyReceiptLedger';
import { validateProfessionToolItemBindingStateV1, type ProfessionToolItemBindingStateV1 } from '../domain/professionToolItemBindingRules';

export type GameTurnMode = 'story' | 'interaction' | 'cruise';
export type GameTurnSnapshotStatus = 'pending' | 'committed' | 'restoring';

/** Shared undo contract. Keep this independent of Zustand so it can be validated in isolation. */
export interface GameTurnSnapshot {
    id: string;
    mode: GameTurnMode;
    createdAt: number;
    status: GameTurnSnapshotStatus;
    /** Internal rollback checkpoint merged into a surrounding user action; never shown as a separate Undo entry. */
    internalCheckpoint?: boolean;
    game: {
        gamePhase: GamePhase;
        storyHistory: StorySegment[];
        gameTimeInHours: number;
        startYear: number;
        lastNpcUpdateInHours: number;
        /** Optional for compatibility with V20.2 and earlier turn snapshots. */
        worldVersion?: number;
        isStoryCruising: boolean;
    };
    characters: { protagonistId: string | null; ecsState: Record<string, unknown> };
    inventory: { inventory: Item[] };
    /** Added in V20.12; optional so older rollback snapshots remain readable. */
    characterInventories?: { inventories: Record<string, Item[]> };
    /** Added with the system-owned item pool; absent in older snapshots. */
    systemInventory?: { inventory: Item[] };
    world: { worldEvents: WorldEvent[]; countries: Country[]; cultivationSystemMap: Record<string, number>; worldTickRuntime?: WorldTickRuntimeState; techniqueLibrary?: TechniqueDefinitionRecord[]; techniqueTemplateExamples?: TechniqueTemplateExampleRecord[]; professionCourseOfferingState?: ProfessionCourseOfferingStateV1; professionBookItemBindingState?: ProfessionBookItemBindingStateV1; professionToolItemBindingState?: ProfessionToolItemBindingStateV1; professionBookStudyReceiptLedger?: ProfessionBookStudyReceiptLedgerStateV1; professionDefinitionLibrary?: ProfessionDefinitionLibraryStateV1; professionQualificationLibrary?: ProfessionQualificationLibraryStateV1; professionCourseLibrary?: ProfessionCourseLibraryStateV1; professionBookLibrary?: ProfessionBookLibraryStateV1; professionToolLibrary?: ProfessionToolLibraryStateV1; professionFacilityLibrary?: ProfessionFacilityLibraryStateV1; professionJobProfileLibrary?: ProfessionJobProfileLibraryStateV1; professionQualificationIssuerRegistry?: ProfessionQualificationIssuerRegistryStateV1; professionQualificationAssessmentLedger?: ProfessionQualificationAssessmentLedgerStateV1 };
    relations: { edges: Record<string, unknown> };
    journal: { goals: Goal[]; rumors: Rumor[]; trackedGoalId: string | null };
    eroticStatus: { cards: Record<string, EroticStatusCard> };
    /** Immutable transcript archive generation/cursor; optional for pre-v2 snapshots. */
    storyArchiveGenerationId?: string;
    storyArchiveCursor?: number;
    /** Legacy single-array archive cursor retained for old turn snapshots only. */
    storyArchiveLength?: number;
    interaction: { interactionTargets: string[]; storyInteractionTargets: string[]; lastInteractionPrompt: string };
    /** Optional for V20.64 and earlier snapshots; contains no transient Permit tokens. */
    lcseRuntime?: LcseRuntimeSnapshot;
}

const MODES: readonly GameTurnMode[] = ['story', 'interaction', 'cruise'];
const STATUSES: readonly GameTurnSnapshotStatus[] = ['pending', 'committed', 'restoring'];

function isRecord(value: unknown): value is Record<string, any> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

function isStringArray(value: unknown): value is string[] {
    return Array.isArray(value) && value.every(item => typeof item === 'string');
}

/** Validate the complete rollback envelope before any live store is mutated. */
export function validateTurnSnapshotShape(value: unknown): value is GameTurnSnapshot {
    if (!isRecord(value)) return false;
    if (typeof value.id !== 'string' || !value.id.trim()) return false;
    if (!MODES.includes(value.mode)) return false;
    if (!STATUSES.includes(value.status)) return false;
    if (!isFiniteNumber(value.createdAt)) return false;
    if (value.internalCheckpoint !== undefined && typeof value.internalCheckpoint !== 'boolean') return false;

    const game = value.game;
    if (!isRecord(game)
        || typeof game.gamePhase !== 'string'
        || !Array.isArray(game.storyHistory)
        || !isFiniteNumber(game.gameTimeInHours) || game.gameTimeInHours < 0
        || !isFiniteNumber(game.startYear)
        || !isFiniteNumber(game.lastNpcUpdateInHours) || game.lastNpcUpdateInHours < 0
        || (game.worldVersion !== undefined && (!Number.isSafeInteger(game.worldVersion) || game.worldVersion < 0))
        || typeof game.isStoryCruising !== 'boolean') return false;

    const characters = value.characters;
    if (!isRecord(characters)
        || !(characters.protagonistId === null || typeof characters.protagonistId === 'string')
        || !isRecord(characters.ecsState)) return false;
    const seenCharacterIds = new Set<string>();
    for (const [entityId, entity] of Object.entries(characters.ecsState)) {
        if (!isRecord(entity) || entity.id !== entityId || !isRecord(entity.components)
            || !isRecord(entity.components.character)
            || typeof entity.components.character.name !== 'string') return false;
        if (!validateFemaleOnlyEquipmentSlotShape(entity.components.character).ok) return false;
        const characterId = entity.components.character.characterId;
        if (characterId !== undefined) {
            if (typeof characterId !== 'string' || !/^char_[A-Za-z0-9_-]{8,80}$/.test(characterId) || seenCharacterIds.has(characterId)) return false;
            seenCharacterIds.add(characterId);
        }
        const entityVersion = entity.components.character.entityVersion;
        if (entityVersion !== undefined && (!Number.isSafeInteger(entityVersion) || entityVersion < 0)) return false;
    }
    if (characters.protagonistId) {
        const matchesStableId = Object.values(characters.ecsState).some(entity =>
            isRecord(entity) && isRecord(entity.components) && isRecord(entity.components.character)
            && entity.components.character.characterId === characters.protagonistId
        );
        const matchesLegacyNameKey = Object.prototype.hasOwnProperty.call(characters.ecsState, characters.protagonistId);
        if (!matchesStableId && !matchesLegacyNameKey) return false;
    }

    if (!isRecord(value.inventory) || !Array.isArray(value.inventory.inventory)) return false;
    if (value.systemInventory !== undefined && (!isRecord(value.systemInventory) || !Array.isArray(value.systemInventory.inventory))) return false;
    if (value.characterInventories !== undefined) {
        if (!isRecord(value.characterInventories) || !isRecord(value.characterInventories.inventories)) return false;
        for (const [characterId, items] of Object.entries(value.characterInventories.inventories)) {
            if (typeof characterId !== 'string' || !characterId.trim() || characterId.length > 256 || !Array.isArray(items)) return false;
        }
    }
    const world = value.world;
    if (!isRecord(world) || !Array.isArray(world.worldEvents) || !Array.isArray(world.countries)
        || !isRecord(world.cultivationSystemMap)
        || !Object.values(world.cultivationSystemMap).every(isFiniteNumber)
        || (world.worldTickRuntime !== undefined && !validateWorldTickRuntimeState(world.worldTickRuntime).valid)) return false;
    if (world.professionCourseOfferingState !== undefined) {
        const courseState = world.professionCourseOfferingState;
        if (!isRecord(courseState) || courseState.schemaVersion !== 1
            || !Number.isSafeInteger(courseState.revision) || courseState.revision < 0
            || !Array.isArray(courseState.offerings) || courseState.offerings.length > 2_000) return false;
    }
    // Added with PRE-09/RES-06; old snapshots omit the field and restore to an empty ledger.
    if (world.professionBookItemBindingState !== undefined
        && validateProfessionBookItemBindingStateShapeV1(world.professionBookItemBindingState).length > 0) return false;
    // RES-07: Tool binding history must restore with its exact Tool and Profession snapshots.
    // Legacy snapshots without this optional ledger remain readable.
    if (world.professionToolItemBindingState !== undefined) {
        if (world.professionToolLibrary === undefined || world.professionDefinitionLibrary === undefined) return false;
        if (validateProfessionToolItemBindingStateV1(
            world.professionToolItemBindingState as ProfessionToolItemBindingStateV1,
            world.professionToolLibrary as ProfessionToolLibraryStateV1,
            world.professionDefinitionLibrary as ProfessionDefinitionLibraryStateV1,
        ).length > 0) return false;
    }
    if (world.professionBookStudyReceiptLedger !== undefined) {
        if (world.professionBookItemBindingState === undefined
            || world.professionBookLibrary === undefined
            || world.professionDefinitionLibrary === undefined) return false;
        const receiptErrors = validateProfessionBookStudyReceiptLedgerV1(
            world.professionBookStudyReceiptLedger as ProfessionBookStudyReceiptLedgerStateV1, {
                bookItemBindingState: world.professionBookItemBindingState as ProfessionBookItemBindingStateV1,
                bookLibrary: world.professionBookLibrary as ProfessionBookLibraryStateV1,
                professionLibrary: world.professionDefinitionLibrary as ProfessionDefinitionLibraryStateV1,
            },
        );
        if (receiptErrors.length) return false;
    }
    if (world.professionQualificationIssuerRegistry !== undefined
        && validateProfessionQualificationIssuerRegistryStateV1(
            world.professionQualificationIssuerRegistry, Array.isArray(world.countries) ? world.countries : [],
        ).length > 0) return false;
    if (world.professionQualificationAssessmentLedger !== undefined) {
        if (world.professionQualificationIssuerRegistry === undefined) return false;
        if (['professionDefinitionLibrary', 'professionQualificationLibrary', 'professionCourseLibrary', 'professionBookLibrary', 'professionToolLibrary', 'professionFacilityLibrary', 'professionJobProfileLibrary'].some(field => (world as Record<string, unknown>)[field] === undefined)) return false;
        const assessmentErrors = validateProfessionQualificationAssessmentLedgerV1(
            world.professionQualificationAssessmentLedger, {
                countries: Array.isArray(world.countries) ? world.countries : [],
                characters: [],
                professionDefinitionLibrary: world.professionDefinitionLibrary as ProfessionDefinitionLibraryStateV1,
                professionQualificationLibrary: world.professionQualificationLibrary as ProfessionQualificationLibraryStateV1,
                professionQualificationIssuerRegistry: world.professionQualificationIssuerRegistry,
            },
        );
        if (assessmentErrors.length) return false;
    }

    // PRE-09 versioned catalogs form one dependency bundle. New snapshots carry
    // all seven together so a failed catalog command can roll back atomically.
    // Historical snapshots omit the whole bundle and remain readable.
    const professionCatalogFields = [
        'professionDefinitionLibrary', 'professionQualificationLibrary', 'professionCourseLibrary',
        'professionBookLibrary', 'professionToolLibrary', 'professionFacilityLibrary',
        'professionJobProfileLibrary',
    ] as const;
    const presentProfessionCatalogFields = professionCatalogFields.filter(field => world[field] !== undefined);
    if (presentProfessionCatalogFields.length !== 0 && presentProfessionCatalogFields.length !== professionCatalogFields.length) {
        return false;
    }
    if (presentProfessionCatalogFields.length === professionCatalogFields.length) {
        const professionLibrary = world.professionDefinitionLibrary as ProfessionDefinitionLibraryStateV1;
        const qualificationLibrary = world.professionQualificationLibrary as ProfessionQualificationLibraryStateV1;
        const courseLibrary = world.professionCourseLibrary as ProfessionCourseLibraryStateV1;
        const bookLibrary = world.professionBookLibrary as ProfessionBookLibraryStateV1;
        const toolLibrary = world.professionToolLibrary as ProfessionToolLibraryStateV1;
        const facilityLibrary = world.professionFacilityLibrary as ProfessionFacilityLibraryStateV1;
        const jobProfileLibrary = world.professionJobProfileLibrary as ProfessionJobProfileLibraryStateV1;
        if (validateProfessionDefinitionLibraryStateV1(professionLibrary).length > 0) return false;
        const professions = resolveCurrentProfessionDefinitionCatalogV1(professionLibrary, { includeRetired: true });
        if (validateProfessionQualificationLibraryStateV1(qualificationLibrary, professions).length > 0
            || validateProfessionCourseLibraryStateV1(courseLibrary, professionLibrary).length > 0
            || validateProfessionBookLibraryStateV1(bookLibrary, professionLibrary).length > 0
            || validateProfessionToolLibraryStateV1(toolLibrary, professionLibrary).length > 0
            || validateProfessionFacilityLibraryStateV1(facilityLibrary, professionLibrary).length > 0
            || validateProfessionJobProfileLibraryStateV1(jobProfileLibrary, professionLibrary).length > 0) return false;
        if (validateProfessionJobProfileReferencesV1({
            professionDefinitionLibrary: professionLibrary,
            professionQualificationLibrary: qualificationLibrary,
            professionCourseLibrary: courseLibrary,
            professionFacilityLibrary: facilityLibrary,
            professionBookLibrary: bookLibrary,
            professionToolLibrary: toolLibrary,
            professionJobProfileLibrary: jobProfileLibrary,
        }).length > 0) return false;

        const snapshotCharacterEntries = Object.entries(characters.ecsState as Record<string, any>);
        const snapshotCharacterRows = snapshotCharacterEntries.map(([entityKey, entity]) => {
            const character = entity?.components?.character as Record<string, any>;
            const characterId = typeof character.characterId === 'string' && character.characterId.trim()
                ? character.characterId
                : createLegacyCharacterId(entityKey, character.name);
            return { ...character, characterId };
        });
        const protagonistRef = typeof characters.protagonistId === 'string' ? characters.protagonistId : undefined;
        const protagonistEntry = protagonistRef
            ? snapshotCharacterEntries.find(([entityKey, entity]) => {
                const character = entity?.components?.character;
                return character?.characterId === protagonistRef || entityKey === protagonistRef || character?.name === protagonistRef;
            })
            : undefined;
        const protagonistCharacterId = protagonistEntry
            ? (protagonistEntry[1].components.character.characterId
                || createLegacyCharacterId(protagonistEntry[0], protagonistEntry[1].components.character.name))
            : undefined;
        const uniqueness = validateProfessionUniquenessAcrossWorldV1({
            definitions: professions,
            characters: snapshotCharacterRows,
            protagonistCharacterId,
        });
        if (!uniqueness.ok) return false;
    }

    // Optional for snapshots created before PRE-03 introduced the canonical
    // technique library. When present, every immutable definition/version must
    // survive the same rollback boundary as the character ability that references it.
    if (world.techniqueLibrary !== undefined) {
        if (!Array.isArray(world.techniqueLibrary)) return false;
        const seenTechniqueVersions = new Set<string>();
        for (const definition of world.techniqueLibrary) {
            if (validateTechniqueDefinitionRecord(definition).length > 0) return false;
            const key = `${definition.definitionId}@${definition.definitionVersion}`;
            if (seenTechniqueVersions.has(key)) return false;
            seenTechniqueVersions.add(key);
        }
    }

    // Optional for snapshots created before PRE-03 template example governance.
    // When captured, example identity/version history rolls back atomically with the library.
    if (world.techniqueTemplateExamples !== undefined) {
        if (!Array.isArray(world.techniqueTemplateExamples)) return false;
        const seenExampleVersions = new Set<string>();
        for (const example of world.techniqueTemplateExamples) {
            if (validateTechniqueTemplateExampleRecord(example).length > 0) return false;
            const key = `${example.exampleId}@${example.exampleVersion}`;
            if (seenExampleVersions.has(key)) return false;
            seenExampleVersions.add(key);
        }
    }

    if (!isRecord(value.relations) || !isRecord(value.relations.edges)) return false;
    const journal = value.journal;
    if (!isRecord(journal) || !Array.isArray(journal.goals) || !Array.isArray(journal.rumors)
        || !(journal.trackedGoalId === null || typeof journal.trackedGoalId === 'string')) return false;
    if (!isRecord(value.eroticStatus) || !isRecord(value.eroticStatus.cards)) return false;
    if (value.storyArchiveLength !== undefined
        && (!Number.isSafeInteger(value.storyArchiveLength) || value.storyArchiveLength < 0)) return false;
    if ((value.storyArchiveGenerationId === undefined) !== (value.storyArchiveCursor === undefined)) return false;
    if (value.storyArchiveGenerationId !== undefined
        && (typeof value.storyArchiveGenerationId !== 'string' || !value.storyArchiveGenerationId.trim()
            || !Number.isSafeInteger(value.storyArchiveCursor) || Number(value.storyArchiveCursor) < 0)) return false;
    if (value.lcseRuntime !== undefined && !validateLcseRuntimeSnapshot(value.lcseRuntime).valid) return false;
    const interaction = value.interaction;
    if (!isRecord(interaction) || !isStringArray(interaction.interactionTargets)
        || !isStringArray(interaction.storyInteractionTargets)
        || typeof interaction.lastInteractionPrompt !== 'string') return false;

    return true;
}

export function assertValidTurnSnapshot(value: unknown): asserts value is GameTurnSnapshot {
    if (!validateTurnSnapshotShape(value)) {
        throw new Error('回退快照结构不完整或数据损坏，已拒绝恢复');
    }
}

export function selectLatestCommittedSnapshot<T extends { status: GameTurnSnapshotStatus; internalCheckpoint?: boolean }>(snapshots: readonly T[]): T | undefined {
    for (let index = snapshots.length - 1; index >= 0; index -= 1) {
        if (snapshots[index].status === 'committed' && !snapshots[index].internalCheckpoint) return snapshots[index];
    }
    return undefined;
}

export function appendBoundedSnapshot<T>(snapshots: readonly T[], snapshot: T, limit: number): T[] {
    if (!Number.isInteger(limit) || limit < 1) throw new Error('快照保留数量必须为正整数');
    return [...snapshots, snapshot].slice(-limit);
}
