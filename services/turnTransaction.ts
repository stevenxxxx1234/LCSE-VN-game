import { gameCommandExecutor } from '../domain/gameCommand';
import { ecsManager } from './ecsManager';
import { idbStorage, flushPendingStorageWrites } from './persistentStorage';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useWorldStore } from '../stores/useWorldStore';
import { useRelationStore } from '../stores/useRelationStore';
import { useJournalStore } from '../stores/useJournalStore';
import { useEroticStatusStore } from '../stores/useEroticStatusStore';
import { TURN_HISTORY_STORAGE_KEY, useTurnHistoryStore } from '../stores/useTurnHistoryStore';
import type { GameTurnMode, GameTurnSnapshot } from './turnSnapshotContract';
import type { Character, StorySegment } from '../types';
import { postcheckWorld } from '../execution/postcheck';
import { assertValidTurnSnapshot, selectLatestCommittedSnapshot } from './turnSnapshotContract';
import { validateFactionOrganizationReferenceClosure } from '../domain/factionOrganizationStructureRules';
import { validateFactionCohortWorldGraph } from '../domain/factionCohortRules';
import { createEmptyProfessionCourseOfferingStateV1 } from '../domain/professionCourseOfferingRuntime';
import {
    createEmptyProfessionBookItemBindingStateV1,
    validateProfessionBookItemBindingStateV1,
} from '../domain/professionBookItemBindingRules';
import { validateProfessionCareerCourseReferenceClosureV1 } from '../domain/professionCareerCourseReferenceClosure';
import { validateProfessionUniquenessAcrossWorldV1 } from '../domain/professionUniquenessRules';
import {
    createEmptyProfessionDefinitionLibraryStateV1, validateProfessionDefinitionLibraryStateV1,
    resolveCurrentProfessionDefinitionCatalogV1,
} from '../domain/professionDefinitionLibrary';
import { createEmptyProfessionQualificationLibraryStateV1, validateProfessionQualificationLibraryStateV1 } from '../domain/professionQualificationLibrary';
import { createEmptyProfessionCourseLibraryStateV1, validateProfessionCourseLibraryStateV1 } from '../domain/professionCourseCatalog';
import { createEmptyProfessionBookLibraryStateV1, validateProfessionBookLibraryStateV1 } from '../domain/professionBookCatalog';
import { createEmptyProfessionToolLibraryStateV1, validateProfessionToolLibraryStateV1 } from '../domain/professionToolCatalog';
import { createEmptyProfessionFacilityLibraryStateV1, validateProfessionFacilityLibraryStateV1 } from '../domain/professionFacilityCatalog';
import { createEmptyProfessionJobProfileLibraryStateV1, validateProfessionJobProfileLibraryStateV1 } from '../domain/professionJobProfileLibrary';
import { validateProfessionJobProfileReferencesV1 } from '../domain/professionJobProfileReferenceBindings';
import {
    createEmptyProfessionQualificationIssuerRegistryStateV1,
    validateProfessionQualificationIssuerRegistryStateV1,
} from '../domain/professionQualificationIssuerRegistry';
import { createEmptyProfessionQualificationAssessmentLedgerV1, validateProfessionQualificationAssessmentLedgerV1 } from '../domain/professionQualificationAssessmentLedger';
import { createEmptyProfessionBookStudyReceiptLedgerV1, validateProfessionBookStudyReceiptLedgerV1 } from '../domain/professionBookStudyReceiptLedger';
import { createEmptyProfessionToolItemBindingStateV1, validateProfessionToolItemBindingStateV1 } from '../domain/professionToolItemBindingRules';
import { setDomainEventTransactionId, setDomainEventTransactionStatus, reconcileDomainEventTransactions, flushDomainEventJournal, getDomainEventJournalSnapshot } from './domainEventJournal';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { useSystemInventoryStore } from '../stores/useSystemInventoryStore';
import { useStoryArchiveStore } from '../stores/useStoryArchiveStore';
import { canStartAuthoritativeTransaction } from '../domain/transactionBoundary';
import { setAuthoritativeWriteContext } from '../domain/authoritativeWriteContext';
import { migrateCharacterInventoryOwnerKeys } from '../domain/characterSaveMigration';
import { createLegacyCharacterId, isValidCharacterId } from '../domain/characterIdentity';
import { validateUniqueItemOwnership } from '../domain/itemOwnership';
import { normalizeSnapshotPersistentGraph } from '../domain/persistentGraphPreflight';
import { getLcseRuntimeSnapshot, restoreLcseRuntimeSnapshot } from '../stores/useLcseRuntimeStore';

let activeTransactionId: string | null = null;
let transactionReservation = false;
let saveBarrierActive = false;

/** Prevent a new authoritative turn while a consistent full-world snapshot is read or replaced. */
export function acquireSaveBarrier(): () => void {
    const game = useGameStore.getState();
    if (transactionReservation || activeTransactionId !== null || saveBarrierActive || game.isLoading || game.isStoryCruising) {
        throw new Error('当前游戏行动、剧情生成或存档操作尚未结束，请等待本轮稳定后再试。');
    }
    saveBarrierActive = true;
    let released = false;
    return () => {
        if (released) return;
        released = true;
        saveBarrierActive = false;
    };
}

function cloneSerializable<T>(value: T, label: string): T {
    try {
        const encoded = JSON.stringify(value);
        if (encoded === undefined) throw new Error('数据无法序列化');
        return JSON.parse(encoded) as T;
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`无法创建回退快照（${label}）：${reason}`);
    }
}

async function persistTurnHistoryNow(): Promise<void> {
    const value = {
        state: { snapshots: useTurnHistoryStore.getState().snapshots },
        version: 1,
    };
    await idbStorage.setItem(TURN_HISTORY_STORAGE_KEY, JSON.stringify(value));
}

function updateUndoAvailability(): void {
    const canGoBack = useTurnHistoryStore.getState().snapshots.some(item => item.status === 'restoring' || (item.status === 'committed' && !item.internalCheckpoint));
    useGameStore.setState({ canGoBack });
}

async function captureSnapshot(mode: GameTurnMode): Promise<GameTurnSnapshot> {
    await useStoryArchiveStore.getState().hydrate();
    const archive = useStoryArchiveStore.getState();
    if (!archive.generationId || archive.hydrationError) {
        throw new Error(archive.hydrationError || '完整剧情归档尚未就绪，不能建立回合回退点。');
    }
    const game = useGameStore.getState();
    const character = useCharacterStore.getState();
    const inventory = useInventoryStore.getState();
    const world = useWorldStore.getState();
    const relations = useRelationStore.getState();
    const journal = useJournalStore.getState();
    const eroticStatus = useEroticStatusStore.getState();
    const { useInteractionStore } = await import('../stores/useInteractionStore');
    const interaction = useInteractionStore.getState();

    const raw: GameTurnSnapshot = {
        id: crypto.randomUUID(),
        mode,
        createdAt: Date.now(),
        status: 'pending',
        game: {
            gamePhase: game.gamePhase,
            storyHistory: game.storyHistory,
            gameTimeInHours: game.gameTimeInHours,
            startYear: game.startYear,
            lastNpcUpdateInHours: game.lastNpcUpdateInHours,
            worldVersion: game.worldVersion || 0,
            isStoryCruising: game.isStoryCruising,
        },
        characters: {
            protagonistId: character.protagonistId,
            // ECS serialization removes transient Object URLs and captures every NPC plus the protagonist.
            ecsState: ecsManager.toJSON() as unknown as Record<string, unknown>,
        },
        inventory: { inventory: inventory.inventory },
        characterInventories: { inventories: cloneSerializable(useCharacterInventoryStore.getState().inventories, 'character-inventories') },
        systemInventory: { inventory: cloneSerializable(useSystemInventoryStore.getState().inventory, 'system-inventory') },
        world: {
            worldEvents: world.worldEvents,
            countries: world.countries,
            cultivationSystemMap: world.cultivationSystemMap,
            worldTickRuntime: world.worldTickRuntime,
            techniqueLibrary: cloneSerializable(world.techniqueLibrary || [], 'technique-library'),
            techniqueTemplateExamples: cloneSerializable(world.techniqueTemplateExamples || [], 'technique-template-examples'),
            professionCourseOfferingState: cloneSerializable(world.professionCourseOfferingState === undefined ? createEmptyProfessionCourseOfferingStateV1() : world.professionCourseOfferingState, 'profession-course-offerings'),
            professionBookItemBindingState: cloneSerializable(
                world.professionBookItemBindingState === undefined
                    ? createEmptyProfessionBookItemBindingStateV1() : world.professionBookItemBindingState,
                'profession-book-item-bindings',
            ),
            professionBookStudyReceiptLedger: cloneSerializable(
                world.professionBookStudyReceiptLedger === undefined
                    ? createEmptyProfessionBookStudyReceiptLedgerV1() : world.professionBookStudyReceiptLedger,
                'profession-book-study-receipts',
            ),
            professionToolItemBindingState: cloneSerializable(
                world.professionToolItemBindingState === undefined
                    ? createEmptyProfessionToolItemBindingStateV1() : world.professionToolItemBindingState,
                'profession-tool-item-bindings',
            ),
            professionDefinitionLibrary: cloneSerializable(
                world.professionDefinitionLibrary === undefined ? createEmptyProfessionDefinitionLibraryStateV1() : world.professionDefinitionLibrary, 'profession-definitions',
            ),
            professionQualificationLibrary: cloneSerializable(
                world.professionQualificationLibrary === undefined ? createEmptyProfessionQualificationLibraryStateV1() : world.professionQualificationLibrary, 'profession-qualifications',
            ),
            professionCourseLibrary: cloneSerializable(
                world.professionCourseLibrary === undefined ? createEmptyProfessionCourseLibraryStateV1() : world.professionCourseLibrary, 'profession-courses',
            ),
            professionBookLibrary: cloneSerializable(
                world.professionBookLibrary === undefined ? createEmptyProfessionBookLibraryStateV1() : world.professionBookLibrary, 'profession-books',
            ),
            professionToolLibrary: cloneSerializable(
                world.professionToolLibrary === undefined ? createEmptyProfessionToolLibraryStateV1() : world.professionToolLibrary, 'profession-tools',
            ),
            professionFacilityLibrary: cloneSerializable(
                world.professionFacilityLibrary === undefined ? createEmptyProfessionFacilityLibraryStateV1() : world.professionFacilityLibrary, 'profession-facilities',
            ),
            professionJobProfileLibrary: cloneSerializable(
                world.professionJobProfileLibrary === undefined ? createEmptyProfessionJobProfileLibraryStateV1() : world.professionJobProfileLibrary, 'profession-job-profiles',
            ),
            professionQualificationIssuerRegistry: cloneSerializable(
                world.professionQualificationIssuerRegistry === undefined
                    ? createEmptyProfessionQualificationIssuerRegistryStateV1() : world.professionQualificationIssuerRegistry,
                'profession-qualification-issuer-registry',
            ),
            professionQualificationAssessmentLedger: cloneSerializable(
                world.professionQualificationAssessmentLedger === undefined
                    ? createEmptyProfessionQualificationAssessmentLedgerV1() : world.professionQualificationAssessmentLedger,
                'profession-qualification-assessment-ledger',
            ),
        },
        relations: { edges: relations.edges },
        journal: {
            goals: journal.goals,
            rumors: journal.rumors,
            trackedGoalId: journal.trackedGoalId,
        },
        // Keep mode-specific state aligned with the shared turn ledger; no prompts or generation rules are authored here.
        eroticStatus: { cards: eroticStatus.cards },
        storyArchiveGenerationId: archive.generationId,
        storyArchiveCursor: archive.cursor,
        interaction: {
            interactionTargets: interaction.interactionTargets,
            storyInteractionTargets: interaction.storyInteractionTargets,
            lastInteractionPrompt: interaction.lastInteractionPrompt,
        },
        lcseRuntime: getLcseRuntimeSnapshot(),
    };

    const snapshot = cloneSerializable(raw, 'game-state');
    const persistentGraph = normalizeSnapshotPersistentGraph(snapshot, `新建回退快照“${snapshot.id}”`);
    snapshot.world.worldEvents = persistentGraph.worldEvents;
    snapshot.relations.edges = persistentGraph.relationEdges;
    snapshot.journal = persistentGraph.journal;
    snapshot.eroticStatus.cards = persistentGraph.eroticCards;
    assertValidTurnSnapshot(snapshot);
    const protagonistExists = !snapshot.characters.protagonistId || Object.values(snapshot.characters.ecsState).some((entity: any) => entity?.components?.character?.characterId === snapshot.characters.protagonistId) || Object.prototype.hasOwnProperty.call(snapshot.characters.ecsState, snapshot.characters.protagonistId);
    if (!protagonistExists) {
        throw new Error('回退快照中的主角 ID 与角色实体不匹配');
    }
    return snapshot;
}

async function applySnapshot(snapshot: GameTurnSnapshot, reloadPortraits = true): Promise<void> {
    // Validate the entire cross-store snapshot before touching any live store.
    assertValidTurnSnapshot(snapshot);
    const liveWorldForCourseRestore = useWorldStore.getState();
    // Older snapshots do not carry the PRE-09 catalog bundle. In that case
    // preserve the current libraries rather than erasing definitions created
    // after the historical snapshot was written.
    const restoredProfessionDefinitionLibrary = snapshot.world.professionDefinitionLibrary
        ? cloneSerializable(snapshot.world.professionDefinitionLibrary, 'profession-definitions')
        : liveWorldForCourseRestore.professionDefinitionLibrary === undefined ? createEmptyProfessionDefinitionLibraryStateV1() : liveWorldForCourseRestore.professionDefinitionLibrary;
    const restoredProfessionQualificationLibrary = snapshot.world.professionQualificationLibrary
        ? cloneSerializable(snapshot.world.professionQualificationLibrary, 'profession-qualifications')
        : liveWorldForCourseRestore.professionQualificationLibrary === undefined ? createEmptyProfessionQualificationLibraryStateV1() : liveWorldForCourseRestore.professionQualificationLibrary;
    const restoredProfessionCourseLibrary = snapshot.world.professionCourseLibrary
        ? cloneSerializable(snapshot.world.professionCourseLibrary, 'profession-courses')
        : liveWorldForCourseRestore.professionCourseLibrary === undefined ? createEmptyProfessionCourseLibraryStateV1() : liveWorldForCourseRestore.professionCourseLibrary;
    const restoredProfessionBookLibrary = snapshot.world.professionBookLibrary
        ? cloneSerializable(snapshot.world.professionBookLibrary, 'profession-books')
        : liveWorldForCourseRestore.professionBookLibrary === undefined ? createEmptyProfessionBookLibraryStateV1() : liveWorldForCourseRestore.professionBookLibrary;
    const restoredProfessionToolLibrary = snapshot.world.professionToolLibrary
        ? cloneSerializable(snapshot.world.professionToolLibrary, 'profession-tools')
        : liveWorldForCourseRestore.professionToolLibrary === undefined ? createEmptyProfessionToolLibraryStateV1() : liveWorldForCourseRestore.professionToolLibrary;
    const restoredProfessionFacilityLibrary = snapshot.world.professionFacilityLibrary
        ? cloneSerializable(snapshot.world.professionFacilityLibrary, 'profession-facilities')
        : liveWorldForCourseRestore.professionFacilityLibrary === undefined ? createEmptyProfessionFacilityLibraryStateV1() : liveWorldForCourseRestore.professionFacilityLibrary;
    const restoredProfessionJobProfileLibrary = snapshot.world.professionJobProfileLibrary
        ? cloneSerializable(snapshot.world.professionJobProfileLibrary, 'profession-job-profiles')
        : liveWorldForCourseRestore.professionJobProfileLibrary === undefined ? createEmptyProfessionJobProfileLibraryStateV1() : liveWorldForCourseRestore.professionJobProfileLibrary;
    const restoredProfessionQualificationIssuerRegistry = snapshot.world.professionQualificationIssuerRegistry
        ? cloneSerializable(snapshot.world.professionQualificationIssuerRegistry, 'profession-qualification-issuer-registry')
        : liveWorldForCourseRestore.professionQualificationIssuerRegistry === undefined
            ? createEmptyProfessionQualificationIssuerRegistryStateV1()
            : liveWorldForCourseRestore.professionQualificationIssuerRegistry;
    const restoredProfessionQualificationAssessmentLedger = snapshot.world.professionQualificationAssessmentLedger
        ? cloneSerializable(snapshot.world.professionQualificationAssessmentLedger, 'profession-qualification-assessment-ledger')
        : liveWorldForCourseRestore.professionQualificationAssessmentLedger === undefined
            ? createEmptyProfessionQualificationAssessmentLedgerV1()
            : liveWorldForCourseRestore.professionQualificationAssessmentLedger;
    const issuerRegistryErrors = validateProfessionQualificationIssuerRegistryStateV1(
        restoredProfessionQualificationIssuerRegistry, snapshot.world.countries || [],
    );
    if (issuerRegistryErrors.length) {
        throw new Error('回退快照中的职业资格签发机构注册表校验失败：' + issuerRegistryErrors.join('|'));
    }
    const professionCatalogErrors = [
        ...validateProfessionDefinitionLibraryStateV1(restoredProfessionDefinitionLibrary),
        ...validateProfessionQualificationLibraryStateV1(
            restoredProfessionQualificationLibrary,
            resolveCurrentProfessionDefinitionCatalogV1(restoredProfessionDefinitionLibrary, { includeRetired: true }),
        ),
        ...validateProfessionCourseLibraryStateV1(restoredProfessionCourseLibrary, restoredProfessionDefinitionLibrary),
        ...validateProfessionBookLibraryStateV1(restoredProfessionBookLibrary, restoredProfessionDefinitionLibrary),
        ...validateProfessionToolLibraryStateV1(restoredProfessionToolLibrary, restoredProfessionDefinitionLibrary),
        ...validateProfessionFacilityLibraryStateV1(restoredProfessionFacilityLibrary, restoredProfessionDefinitionLibrary),
        ...validateProfessionJobProfileLibraryStateV1(restoredProfessionJobProfileLibrary, restoredProfessionDefinitionLibrary),
        ...validateProfessionJobProfileReferencesV1({
            professionDefinitionLibrary: restoredProfessionDefinitionLibrary,
            professionQualificationLibrary: restoredProfessionQualificationLibrary,
            professionCourseLibrary: restoredProfessionCourseLibrary,
            professionFacilityLibrary: restoredProfessionFacilityLibrary,
            professionBookLibrary: restoredProfessionBookLibrary,
            professionToolLibrary: restoredProfessionToolLibrary,
            professionJobProfileLibrary: restoredProfessionJobProfileLibrary,
        }),
    ];
    if (professionCatalogErrors.length) {
        throw new Error('回退快照中的 PRE-09 职业目录依赖闭合校验失败：' + professionCatalogErrors.join('|'));
    }
    const assessmentLedgerErrors = validateProfessionQualificationAssessmentLedgerV1(
        restoredProfessionQualificationAssessmentLedger, {
            countries: snapshot.world.countries || [],
            characters: [],
            professionDefinitionLibrary: restoredProfessionDefinitionLibrary,
            professionQualificationLibrary: restoredProfessionQualificationLibrary,
            professionQualificationIssuerRegistry: restoredProfessionQualificationIssuerRegistry,
        },
    );
    if (assessmentLedgerErrors.length) {
        throw new Error('回退快照中的职业资格考核台账校验失败：' + assessmentLedgerErrors.join('|'));
    }
    const restoredCourseOfferingState = snapshot.world.professionCourseOfferingState
        ? cloneSerializable(snapshot.world.professionCourseOfferingState, 'profession-course-offerings')
        : createEmptyProfessionCourseOfferingStateV1();
    const restoredBookItemBindingState = snapshot.world.professionBookItemBindingState
        ? cloneSerializable(snapshot.world.professionBookItemBindingState, 'profession-book-item-bindings')
        : createEmptyProfessionBookItemBindingStateV1();
    const bookBindingErrors = validateProfessionBookItemBindingStateV1(
        restoredBookItemBindingState,
        restoredProfessionBookLibrary,
        restoredProfessionDefinitionLibrary,
    );
    if (bookBindingErrors.length) {
        throw new Error('回退快照中的职业实体书绑定账本与当前不可变目录不一致：' + bookBindingErrors.join('|'));
    }
    const restoredBookStudyReceiptLedger = snapshot.world.professionBookStudyReceiptLedger
        ? cloneSerializable(snapshot.world.professionBookStudyReceiptLedger, 'profession-book-study-receipts')
        : liveWorldForCourseRestore.professionBookStudyReceiptLedger === undefined
            ? createEmptyProfessionBookStudyReceiptLedgerV1()
            : liveWorldForCourseRestore.professionBookStudyReceiptLedger;
    const restoredToolItemBindingState = snapshot.world.professionToolItemBindingState
        ? cloneSerializable(snapshot.world.professionToolItemBindingState, 'profession-tool-item-bindings')
        : createEmptyProfessionToolItemBindingStateV1();
    const toolBindingErrors = validateProfessionToolItemBindingStateV1(
        restoredToolItemBindingState, restoredProfessionToolLibrary, restoredProfessionDefinitionLibrary,
    );
    if (toolBindingErrors.length) {
        throw new Error('回退快照中的职业实体工具绑定账本与当前不可变目录不一致：' + toolBindingErrors.join('|'));
    }
    const bookStudyReceiptErrors = validateProfessionBookStudyReceiptLedgerV1(
        restoredBookStudyReceiptLedger, {
            bookItemBindingState: restoredBookItemBindingState,
            bookLibrary: restoredProfessionBookLibrary,
            professionLibrary: restoredProfessionDefinitionLibrary,
        },
    );
    if (bookStudyReceiptErrors.length) {
        throw new Error('回退快照中的职业教材研修回执台账校验失败：' + bookStudyReceiptErrors.join('|'));
    }
    const persistentGraph = normalizeSnapshotPersistentGraph(snapshot, `回退快照“${snapshot.id}”`);
    if (snapshot.storyArchiveGenerationId !== undefined && snapshot.storyArchiveCursor !== undefined) {
        const archiveRepository = await import('./storyArchiveRepository');
        await archiveRepository.assertStoryArchiveCursor(snapshot.storyArchiveGenerationId, snapshot.storyArchiveCursor);
    }
    const ecsState = snapshot.characters.ecsState as Record<string, any>;
    const serializedEntries = Object.entries(ecsState || {});
    // Match ECSManager.fromJSON's deterministic legacy identity algorithm before
    // validating any dependent store; do not touch live stores until all checks pass.
    const seenSnapshotNames = new Set<string>();
    const seenSnapshotIds = new Set<string>();
    const normalizedSnapshotCharacters = serializedEntries.map(([legacyKey, entity]: [string, any]) => {
        const sourceCharacter = entity?.components?.character;
        if (!sourceCharacter || typeof sourceCharacter.name !== 'string' || !sourceCharacter.name.trim()) {
            throw new Error(`回退快照角色实体“${legacyKey}”缺少有效身份，已拒绝恢复`);
        }
        // Keep the exact legacy display name for deterministic ID parity with ECSManager.fromJSON.
        const characterId = sourceCharacter.characterId || createLegacyCharacterId(legacyKey, sourceCharacter.name);
        if (!isValidCharacterId(characterId)) throw new Error(`回退快照角色“${sourceCharacter.name}”包含无效 CharacterId`);
        if (seenSnapshotNames.has(sourceCharacter.name)) throw new Error(`回退快照存在同名角色“${sourceCharacter.name}”，已拒绝恢复`);
        if (seenSnapshotIds.has(characterId)) throw new Error(`回退快照存在重复 CharacterId“${characterId}”，已拒绝恢复`);
        seenSnapshotNames.add(sourceCharacter.name);
        seenSnapshotIds.add(characterId);
        return { ...sourceCharacter, characterId } as Character;
    });
    const careerCourseClosure = validateProfessionCareerCourseReferenceClosureV1({
        characters: normalizedSnapshotCharacters,
        professionDefinitionLibrary: restoredProfessionDefinitionLibrary,
        professionCourseLibrary: restoredProfessionCourseLibrary,
        offeringState: restoredCourseOfferingState,
        nowWorldHours: snapshot.game.gameTimeInHours,
    });
    if (!careerCourseClosure.ok) {
        throw new Error('回合快照职业生涯/课程证据引用无效：' + careerCourseClosure.errors.join('；'));
    }
    const organizationReferences = validateFactionOrganizationReferenceClosure(
        snapshot.world.countries,
        normalizedSnapshotCharacters,
    );
    if (!organizationReferences.ok) {
        throw new Error(`回退快照势力组织引用无效：${organizationReferences.errors.join('；')}`);
    }
    const cohortGraph = validateFactionCohortWorldGraph(snapshot.world.countries);
    if (!cohortGraph.ok) {
        throw new Error(`回退快照势力 Cohort 图谱无效：${cohortGraph.errors.join('；')}`);
    }
    const protagonistCharacter = snapshot.characters.protagonistId
        ? normalizedSnapshotCharacters.find(character => character.characterId === snapshot.characters.protagonistId || character.name === snapshot.characters.protagonistId)
        : undefined;
    if (snapshot.characters.protagonistId && !protagonistCharacter) {
        throw new Error('回退快照缺少主角实体，已拒绝恢复');
    }
    const restoredUniqueness = validateProfessionUniquenessAcrossWorldV1({
        definitions: resolveCurrentProfessionDefinitionCatalogV1(restoredProfessionDefinitionLibrary, { includeRetired: true }),
        characters: normalizedSnapshotCharacters,
        protagonistCharacterId: protagonistCharacter?.characterId,
    });
    if (!restoredUniqueness.ok) {
        throw new Error('回合快照职业唯一性恢复校验失败：' + restoredUniqueness.errors.join('|'));
    }
    const migratedInventories = migrateCharacterInventoryOwnerKeys(
        cloneSerializable(snapshot.characterInventories?.inventories || {}, 'character-inventories'),
        normalizedSnapshotCharacters,
        { protagonistCharacterId: protagonistCharacter?.characterId },
    );
    const restoredOwnership = validateUniqueItemOwnership(
        cloneSerializable(snapshot.inventory.inventory, 'inventory'),
        normalizedSnapshotCharacters,
        migratedInventories.inventories,
        cloneSerializable(snapshot.systemInventory?.inventory || [], 'system-inventory'),
    );
    if (!restoredOwnership.ok) throw new Error(`回合快照角色个人背包恢复失败：${restoredOwnership.error || '物品所有权冲突'}`);

    // Rebuild ECS first, then publish the matching protagonist pointer. All
    // cross-store migration and ownership checks above completed before this point.
    for (const character of useCharacterStore.getState().getAllCharacters()) {
        if (character.portraitUrl?.startsWith('blob:')) URL.revokeObjectURL(character.portraitUrl);
        if (character.fullBodyPortraitUrl?.startsWith('blob:')) URL.revokeObjectURL(character.fullBodyPortraitUrl);
    }
    ecsManager.fromJSON(ecsState as any);
    const restoredProtagonist = snapshot.characters.protagonistId
        ? ecsManager.getComponent<Character>(snapshot.characters.protagonistId, 'character')
        : null;
    useCharacterStore.setState(state => ({
        protagonistId: restoredProtagonist?.characterId || null,
        version: state.version + 1,
    }));

    useInventoryStore.setState({ inventory: cloneSerializable(snapshot.inventory.inventory, 'inventory') });
    useCharacterInventoryStore.setState({ inventories: migratedInventories.inventories });
    useSystemInventoryStore.setState({ inventory: cloneSerializable(snapshot.systemInventory?.inventory || [], 'system-inventory') });
    useWorldStore.setState({
        worldEvents: cloneSerializable(persistentGraph.worldEvents, 'world-events'),
        countries: cloneSerializable(snapshot.world.countries, 'countries'),
        cultivationSystemMap: cloneSerializable(snapshot.world.cultivationSystemMap, 'cultivation-map'),
        worldTickRuntime: cloneSerializable(snapshot.world.worldTickRuntime || (await import('../domain/worldTickRuntime')).createEmptyWorldTickRuntimeState(), 'world-tick-runtime'),
        techniqueLibrary: cloneSerializable(snapshot.world.techniqueLibrary || [], 'technique-library'),
        techniqueTemplateExamples: cloneSerializable(snapshot.world.techniqueTemplateExamples || [], 'technique-template-examples'),
        professionCourseOfferingState: restoredCourseOfferingState,
        professionBookItemBindingState: restoredBookItemBindingState,
        professionToolItemBindingState: restoredToolItemBindingState,
        professionBookStudyReceiptLedger: restoredBookStudyReceiptLedger,
        professionDefinitionLibrary: restoredProfessionDefinitionLibrary,
        professionQualificationLibrary: restoredProfessionQualificationLibrary,
        professionCourseLibrary: restoredProfessionCourseLibrary,
        professionBookLibrary: restoredProfessionBookLibrary,
        professionToolLibrary: restoredProfessionToolLibrary,
        professionFacilityLibrary: restoredProfessionFacilityLibrary,
        professionJobProfileLibrary: restoredProfessionJobProfileLibrary,
        professionQualificationIssuerRegistry: restoredProfessionQualificationIssuerRegistry,
        professionQualificationAssessmentLedger: restoredProfessionQualificationAssessmentLedger,
    });
    useRelationStore.setState({ edges: cloneSerializable(persistentGraph.relationEdges, 'relations') });
    useJournalStore.setState({
        goals: cloneSerializable(persistentGraph.journal.goals, 'journal-goals'),
        rumors: cloneSerializable(persistentGraph.journal.rumors, 'journal-rumors'),
        trackedGoalId: persistentGraph.journal.trackedGoalId,
    });
    useEroticStatusStore.setState({ cards: cloneSerializable(persistentGraph.eroticCards, 'mode-status') });
    // LCSE task/run state shares the same rollback boundary as the domain writes it orchestrates.
    // A pre-V20.65 snapshot intentionally restores an empty LCSE ledger.
    restoreLcseRuntimeSnapshot(snapshot.lcseRuntime);

    const { useInteractionStore } = await import('../stores/useInteractionStore');
    useInteractionStore.setState({
        interactionTargets: [...snapshot.interaction.interactionTargets],
        storyInteractionTargets: [...snapshot.interaction.storyInteractionTargets],
        lastInteractionPrompt: snapshot.interaction.lastInteractionPrompt,
    });

    if (snapshot.storyArchiveGenerationId !== undefined && snapshot.storyArchiveCursor !== undefined) {
        await useStoryArchiveStore.getState().restoreCursor(snapshot.storyArchiveGenerationId, snapshot.storyArchiveCursor);
    } else if (snapshot.storyArchiveLength !== undefined) {
        // Backward compatibility for pending snapshots created by the v1 single-array archive.
        await useStoryArchiveStore.getState().truncateSegments(snapshot.storyArchiveLength);
    }
    useStoryArchiveStore.getState().clearPendingSegments();
    useGameStore.setState({
        gamePhase: snapshot.game.gamePhase,
        storyHistory: cloneSerializable(snapshot.game.storyHistory, 'story-history'),
        gameTimeInHours: snapshot.game.gameTimeInHours,
        startYear: snapshot.game.startYear,
        lastNpcUpdateInHours: snapshot.game.lastNpcUpdateInHours,
        worldVersion: snapshot.game.worldVersion ?? 0,
        isStoryCruising: false,
        isLoading: false,
        loadingMessage: '',
    });

    // Character portrait URLs are intentionally transient and are reconstructed from the media store.
    if (reloadPortraits) {
        try { await useCharacterStore.getState()._loadCharacterPortraits(); }
        catch (error) { console.warn('角色立绘回载失败；角色数据已恢复', error); }
    }
    const postcheck = postcheckWorld();
    if (!postcheck.ok) {
        console.warn('[turn-restore postcheck]', postcheck.issues);
    }
}

export async function beginTurnTransaction(
    mode: GameTurnMode,
    options: { allowWhileLoading?: boolean; internalCheckpoint?: boolean } = {},
): Promise<string> {
    // Reserve synchronously before captureSnapshot's first await to prevent two actions
    // from both passing the concurrency check and capturing the same pre-turn state.
    if (saveBarrierActive) throw new Error('正在读取或恢复完整世界存档，请稍后再执行游戏行动。');
    if (!canStartAuthoritativeTransaction({
        transactionReserved: transactionReservation,
        activeTransaction: activeTransactionId !== null,
        isLoading: useGameStore.getState().isLoading,
        allowWhileLoading: options.allowWhileLoading,
    })) {
        throw new Error('已有游戏行动正在执行，请等待当前行动结束');
    }
    transactionReservation = true;
    useStoryArchiveStore.getState().clearPendingSegments();
    let snapshot: GameTurnSnapshot | null = null;
    try {
        snapshot = await captureSnapshot(mode);
        if (options.internalCheckpoint) {
            snapshot.internalCheckpoint = true;
            useTurnHistoryStore.getState().pushInternalSnapshot(snapshot);
        } else {
            useTurnHistoryStore.getState().pushSnapshot(snapshot);
        }
        // Persist the rollback point before exposing the active write context to any
        // synchronous Store projection. Concurrent callers remain blocked by reservation.
        await persistTurnHistoryNow();
        activeTransactionId = snapshot.id;
        setAuthoritativeWriteContext(snapshot.id);
        setDomainEventTransactionId(snapshot.id);
        updateUndoAvailability();
        return snapshot.id;
    } catch (error) {
        if (snapshot) useTurnHistoryStore.getState().removeSnapshot(snapshot.id);
        activeTransactionId = null;
        setAuthoritativeWriteContext(null);
        setDomainEventTransactionId(null);
        throw new Error(`无法安全保存回退点：${error instanceof Error ? error.message : String(error)}`);
    } finally {
        transactionReservation = false;
    }
}


export function getActiveTurnTransactionId(): string | null {
    return activeTransactionId;
}

export function assertActiveTurnTransaction(id: string): void {
    const snapshot = useTurnHistoryStore.getState().snapshots.find(item => item.id === id);
    if (!snapshot || snapshot.status !== 'pending' || activeTransactionId !== id) {
        throw new Error('本次游戏行动的回退事务无效，已阻止继续修改游戏状态。');
    }
}

export async function commitTurnTransaction(id: string): Promise<void> {
    const snapshot = useTurnHistoryStore.getState().snapshots.find(item => item.id === id);
    if (!snapshot || snapshot.status !== 'pending' || activeTransactionId !== id) {
        throw new Error('游戏回合快照不存在或不再处于待提交状态');
    }

    // Unique profession/ability ownership is a world invariant, not a UI-only
    // hiring rule. Check it after all nested writes and before any commit side effect.
    const currentCharacterState = useCharacterStore.getState();
    const uniqueness = validateProfessionUniquenessAcrossWorldV1({
        definitions: resolveCurrentProfessionDefinitionCatalogV1(
            useWorldStore.getState().professionDefinitionLibrary, { includeRetired: true }),
        characters: currentCharacterState.getAllCharacters(),
        protagonistCharacterId: currentCharacterState.protagonistId,
    });
    if (!uniqueness.ok) {
        throw new Error('职业唯一性事务提交校验失败：' + uniqueness.errors.join('|'));
    }

    // The append-only transcript repository stores only page metadata/cache in RAM.
    // Complete scene bodies are committed to immutable generation pages in IndexedDB;
    // the snapshot carries a generation+cursor so rollback never clones historical text.
    const committedGame = useGameStore.getState();
    // The transaction snapshot gives the exact narrative delta. Do not rescan
    // and re-index the 80-scene UI window on every turn; only newly committed
    // scene facts enter the append-only archive.
    const pendingArchiveBatch = useStoryArchiveStore.getState().getPendingCommitBatch();
    const beforeStory = (snapshot.game.storyHistory || []) as StorySegment[];
    const committedStory = (committedGame.storyHistory || []) as StorySegment[];
    const priorSceneIds = new Set<string>(beforeStory.map(segment => segment.id));
    // Prefer this turn's explicit append queue. GameStore intentionally keeps
    // only the latest 80 entries; a cruise action may produce more than 80 before
    // commit, so diffing that UI window would otherwise silently drop old scenes.
    const newlyCommittedSegments = pendingArchiveBatch.segments.length
        ? pendingArchiveBatch.segments
        : committedStory.filter(segment => !priorSceneIds.has(segment.id));
    const charactersByName = new Map<string, string>();
    for (const character of useCharacterStore.getState().getAllCharacters() as Character[]) {
        if (character.characterId) charactersByName.set(character.name, character.characterId);
    }
    const participantCharacterIdsBySegmentId: Record<string, string[]> = {};
    for (const segment of newlyCommittedSegments) {
        participantCharacterIdsBySegmentId[segment.id] = [...new Set<string>([
            ...(pendingArchiveBatch.participantCharacterIdsBySegmentId[segment.id] || []),
            ...(segment.charactersInScene || []).map(row => charactersByName.get(row.name) || '').filter(Boolean),
        ])];
    }
    const turnEventSources = getDomainEventJournalSnapshot()
        .filter(event => event.transactionId === id && event.status !== 'rolled_back')
        .map(event => ({ sourceType: 'DOMAIN_EVENT' as const, ref: event.eventId, scope: 'turn' as const }));
    const pendingWorldTimes = pendingArchiveBatch.worldTimeHoursBySegmentId || {};
    const worldTimeHoursBySegmentId: Record<string, number | null> = {};
    for (const segment of newlyCommittedSegments) {
        const queuedTime = pendingWorldTimes[segment.id];
        worldTimeHoursBySegmentId[segment.id] = Number.isFinite(queuedTime)
            ? Number(queuedTime) : Number.isFinite(committedGame.gameTimeInHours) ? committedGame.gameTimeInHours : null;
    }
    await useStoryArchiveStore.getState().appendSegments(newlyCommittedSegments, {
        participantCharacterIdsBySegmentId,
        worldTimeHours: committedGame.gameTimeInHours,
        worldTimeHoursBySegmentId,
        sourceRefs: [
            { sourceType: 'TRANSACTION', ref: id, scope: 'turn' },
            ...turnEventSources,
        ],
        turnId: id,
        sourceTransactionId: id,
        worldVersion: committedGame.worldVersion || 0,
        mode: snapshot.mode,
    });

    // Commit barrier: drain all domain-store writes and the pending event journal
    // before marking the rollback snapshot committed. A crash before the snapshot
    // commit therefore recovers the old state; a crash after it can reconcile the
    // still-pending journal events as committed during boot.
    await flushPendingStorageWrites();
    await flushDomainEventJournal();

    useTurnHistoryStore.getState().updateSnapshotStatus(id, 'committed');
    await persistTurnHistoryNow();
    await flushPendingStorageWrites();

    // Journal status is the final commit marker. If this fails, the caller can
    // still restore the snapshot and mark its events rolled back.
    await setDomainEventTransactionStatus(id, 'committed');
    await flushDomainEventJournal();
    useStoryArchiveStore.getState().clearPendingSegments();

    if (activeTransactionId === id) activeTransactionId = null;
    setAuthoritativeWriteContext(null);
    setDomainEventTransactionId(null);
    updateUndoAvailability();
}

/**
 * Remove an internal committed checkpoint after its changes have been folded
 * into the surrounding logical player action. The original action snapshot is
 * retained, so one user-visible Undo still restores the complete action.
 * This is intentionally limited to the newest committed snapshot and can only
 * run while no authoritative transaction is active.
 */
export async function discardCommittedTurnSnapshot(id: string): Promise<void> {
    if (saveBarrierActive || transactionReservation || activeTransactionId) {
        throw new Error('游戏行动仍在执行，不能合并内部回退快照。');
    }
    const before = useTurnHistoryStore.getState().snapshots;
    const snapshot = before.find(item => item.id === id);
    if (!snapshot || snapshot.status !== 'committed' || !snapshot.internalCheckpoint) {
        throw new Error('只能合并已经提交的内部回退快照。');
    }
    if (before[before.length - 1]?.id !== id) {
        throw new Error('内部回退快照不是最新记录，拒绝改变回退顺序。');
    }

    // Keep a transaction reservation during history compaction. Post-commit TTS
    // and status-card projections must not race a late rollback if persistence
    // of the compacted history fails. New player actions are blocked as well.
    transactionReservation = true;
    useTurnHistoryStore.getState().removeSnapshot(id);
    try {
        await persistTurnHistoryNow();
        await flushPendingStorageWrites();
        updateUndoAvailability();
    } catch (error) {
        // Fail safe: preserve the committed recovery record if its removal was
        // not durably persisted. The operation may then expose an extra Undo
        // entry, but it will never lose the only recovery point.
        useTurnHistoryStore.setState({ snapshots: before });
        try { await persistTurnHistoryNow(); } catch (restoreError) {
            console.error('内部回退快照合并失败，且恢复原历史持久化失败', restoreError);
        }
        updateUndoAvailability();
        throw new Error(`无法安全合并内部回退快照：${error instanceof Error ? error.message : String(error)}`);
    } finally {
        transactionReservation = false;
    }
}

export async function rollbackTurnTransaction(id: string): Promise<void> {
    if (saveBarrierActive) throw new Error('正在读取或恢复完整世界存档，当前不能执行回退。');
    const snapshot = useTurnHistoryStore.getState().snapshots.find(item => item.id === id);
    if (!snapshot) {
        if (activeTransactionId === id) activeTransactionId = null;
        setAuthoritativeWriteContext(null);
        setDomainEventTransactionId(null);
        return;
    }
    if (activeTransactionId && activeTransactionId !== id) {
        throw new Error('另一个游戏事务仍在执行，拒绝交叉回退。');
    }
    activeTransactionId = id;
    setAuthoritativeWriteContext(id);
    try {
        useTurnHistoryStore.getState().updateSnapshotStatus(id, 'restoring');
        try { await persistTurnHistoryNow(); }
        catch (error) { console.warn('回退恢复标记暂未持久化；仍将执行内存状态恢复', error); }
        await applySnapshot(snapshot);
        await flushPendingStorageWrites();
        // A rollback restores the command preconditions. Clear process-local
        // idempotency entries so the same user action can safely be retried.
        gameCommandExecutor.clearProcessCache();
        await setDomainEventTransactionStatus(id, 'rolled_back');
        await flushDomainEventJournal();
        useTurnHistoryStore.getState().removeSnapshot(id);
        await persistTurnHistoryNow();
        await flushPendingStorageWrites();
        updateUndoAvailability();
    } catch (error) {
        // Fail closed: keep the restoring snapshot and the in-process lock. The
        // next launch can replay the same recovery point instead of accepting
        // writes on top of a state whose durability is uncertain.
        console.error('[turn-rollback] durable rollback did not complete; retaining recovery point', error);
        throw error;
    } finally {
        if (!useTurnHistoryStore.getState().snapshots.some(item => item.id === id)) {
            if (activeTransactionId === id) activeTransactionId = null;
            setAuthoritativeWriteContext(null);
            setDomainEventTransactionId(null);
        }
        updateUndoAvailability();
    }
}

export async function restoreLatestTurnSnapshot(): Promise<{ ok: boolean; message: string }> {
    const game = useGameStore.getState();
    if (game.isLoading || saveBarrierActive || activeTransactionId || transactionReservation) {
        return { ok: false, message: '当前行动尚未结束，暂时不能回退。' };
    }
    const snapshots = useTurnHistoryStore.getState().snapshots;
    // A failed restore remains retryable in the current session as well as after restart.
    const interruptedRestore = [...snapshots].reverse().find(item => item.status === 'restoring');
    const snapshot = interruptedRestore || selectLatestCommittedSnapshot(snapshots);
    if (!snapshot) {
        updateUndoAvailability();
        return { ok: false, message: '没有可回退的已完成行动。' };
    }
    await rollbackTurnTransaction(snapshot.id);
    return {
        ok: true,
        message: snapshot.mode === 'interaction'
            ? '已完整回退上一轮互动行动及其关联游戏状态。'
            : '已完整回退上一轮游戏行动及其关联游戏状态。',
    };
}

/** Recover an action interrupted by a process crash, then synchronize the Back button. */
export async function recoverInterruptedTurnTransaction(): Promise<void> {
    const snapshots = useTurnHistoryStore.getState().snapshots;
    const interrupted = [...snapshots].reverse().find(item => item.status === 'pending' || item.status === 'restoring');
    if (interrupted) {
        console.warn('[turn-recovery] 正在恢复未完成的游戏行动', interrupted.id, interrupted.mode);
        useTurnHistoryStore.getState().updateSnapshotStatus(interrupted.id, 'restoring');
        try { await persistTurnHistoryNow(); } catch (error) { console.warn('启动恢复标记暂未持久化', error); }
        await applySnapshot(interrupted, false);
        await flushPendingStorageWrites();
        await setDomainEventTransactionStatus(interrupted.id, 'rolled_back');
        await flushDomainEventJournal();
        useTurnHistoryStore.getState().removeSnapshot(interrupted.id);
        await persistTurnHistoryNow();
        await flushPendingStorageWrites();
    }
    // A crash can happen after the internal world-time checkpoint commits but
    // before the surrounding narrative transaction compacts it. Remove such
    // hidden checkpoints at boot; the player-visible narrative Undo remains.
    const committedInternal = useTurnHistoryStore.getState().snapshots
        .filter(snapshot => snapshot.internalCheckpoint && snapshot.status === 'committed');
    if (committedInternal.length) {
        for (const snapshot of committedInternal) useTurnHistoryStore.getState().removeSnapshot(snapshot.id);
        await persistTurnHistoryNow();
        await flushPendingStorageWrites();
    }
    const statuses = new Map(useTurnHistoryStore.getState().snapshots.map(snapshot => [snapshot.id, snapshot.status] as const));
    await reconcileDomainEventTransactions(statuses);
    updateUndoAvailability();
}

export function isTurnTransactionActive(): boolean {
    return transactionReservation || activeTransactionId !== null;
}

/** True only after the parent snapshot and event-journal transaction are active. */
export function hasActiveTurnTransaction(): boolean {
    return activeTransactionId !== null;
}

export async function clearTurnHistory(): Promise<void> {
    if (saveBarrierActive || transactionReservation || activeTransactionId) {
        throw new Error('游戏行动或存档操作尚未结束，不能清空回退历史。');
    }
    useTurnHistoryStore.getState().clearSnapshots();
    activeTransactionId = null;
    setAuthoritativeWriteContext(null);
    await persistTurnHistoryNow();
    updateUndoAvailability();
}
