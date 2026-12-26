import { buildRuleProtocol, protocolSystemPrefix } from '../rules/ruleProtocol';
import { auditAppend } from '../audit/turnLog';
import { postcheckWorld } from '../execution/postcheck';
import { createGameActionRequest, selectTargetsForMode, validateGameActionRequest, type GameActionRequest, type GameActionRequestInput } from '../domain/gameActionContract';
import {
    resolveDualCultivationScenePlan,
    calculateDualCultivationSceneAdditionalEpGain,
    calculateDualCultivationSceneEpGain,
    addDualCultivationSceneEp,
    type DualCultivationScenePlan,
} from '../domain/dualCultivationSceneRules';
import { resolveAuthoritativeEP } from '../domain/numericCalculationRules';
import { executeStoryCruiseTickPlan, planStoryCruiseTickSlices } from '../domain/storyCruiseRules';
import { createNarrativeActionProposal, validateActionProposal, applyActionProposalProfilePatch } from '../domain/actionProposal';
import { planNpcScheduleUpdates } from '../domain/worldScheduler';
import { appendScheduleTimelineEntries, appendIntentTimelineEntry, appendRecordedCharacterEvent, appendCharacterSceneEntryWithResult, isCharacterSceneTimelineReadbackConsistent, advanceCharacterPeriodSummaries, ensureCharacterActivityTimeline } from '../domain/characterTimelineRules';
import { ensureCharacterProfileMemory, extractCurrentProfileText, buildCharacterBehaviorProfile } from '../domain/characterProfileRules';
import { makeAdministrativeSpatialBinding, resolveNpcScheduleLocation } from '../domain/spatialBindingRules';
import { CHARACTER_PROFILE_POLICY_V1 } from '../domain/characterProfilePolicy';
import '../domain/v216ModelExtensions';
import { buildWorldAdvanceCharacterCommandParameters } from '../domain/worldAdvanceCommandParameters';
import { settlePassiveIncome, settleMonthlySalary, appendEconomySettlementLedger, assertEconomySettlementReadback } from '../domain/economy';
import { assertFactionPayrollReadback, chargeFactionPayroll } from '../domain/factionPayroll';
import { createInheritanceEstate } from '../domain/inheritanceRules';
import { addNpcMemory, decideNpcIntent, ensureNpcAgentProfile } from '../domain/npcAgentRules';
import { createNpcPracticeGoalContract, createNpcPracticeTaskIdentity, NPC_PRACTICE_RULESET_V1, NPC_PRACTICE_TASK_TYPE, validateNpcPracticeGoalContract, type NpcPracticeGoalContract } from '../domain/npcPracticeRules';
import type { EconomyLedgerEntry } from '../domain/v214ModelExtensions';
import '../domain/v214ModelExtensions';
import { beginTurnTransaction, commitTurnTransaction, rollbackTurnTransaction, discardCommittedTurnSnapshot, clearTurnHistory, assertActiveTurnTransaction, hasActiveTurnTransaction, isTurnTransactionActive } from './turnTransaction';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { flushPendingStorageWrites } from './persistentStorage';
import { updateCharacterAuthoritatively, updateCharacterByIdAuthoritatively } from './authoritativeCharacterService';
import * as characterLifecycle from './characterLifecycle';
import { canonicalizeGender, inferGenderFromText, isFemaleSex } from './genderUtils';
import { validateDualModeText } from './dualModeValidator';
import { resolveLifeCycle } from '../domain/lifeCycleRules';
import { WORLD_CONTENT_POLICY_PROMPT, sanitizeNarrativeWorldText, assertWorldTextAllowed, assertGeneratedWorldPayload, assertFemaleContentPayload, WorldContentPolicyError } from '../domain/worldContentPolicy';
import '../domain/v213ModelExtensions';
import { useRelationStore } from '../stores/useRelationStore';
import { applyGeneratedRelationshipCandidatesForCharacter, collectCurrentRelationshipPairTypes, markCharactersAsMet, synchronizeChangedAffinityEdgesFromCharacters, synchronizeRelationEdgesFromCharacters, syncRelationshipPair } from './authoritativeRelationshipService';
import { validateRelationshipProposals, groupRelationshipProposalsByPair, buildRelationshipProposalWritePlan, filterRelationshipProposalBatchForMarriageConflict, normalizeRelationshipTypeLabels, type RelationshipPresentationInput } from '../domain/relationshipPresentation';
import { renameRelationEdgeEndpoints } from '../domain/relationshipProjection';
import { getMarriageExclusivityError, isMarriageRelationshipType } from '../domain/relationshipBonusRules';
import { assertUniqueCharacterDisplayName } from '../domain/characterIdentityRules';
import { filterAllowedAffinityChanges } from '../domain/characterPolicyRules';
import { attachAudioToStorySegment } from '../domain/storyAudioProjection';
import { mustAbortParentForRelationshipPairFailure } from '../domain/relationshipPairMutation';
import { preserveCompliantNarrativeText, prepareSingleFieldTextRepair, applySingleFieldTextRepair, isNarrativeTextPath } from '../domain/incrementalTextRepair';
import { allWorldFactions, mapWorldFactions } from '../domain/worldTerritory';
import type { FactionJobApplication } from '../domain/v213ModelExtensions';

/** Validate every narrative field against the unchanged dual-mode authority. */
function getStorySegmentDualModeReport(segment: Partial<StorySegment>, isInteraction: boolean) {
    const narrativeFields = [segment.story, ...(Array.isArray(segment.choices) ? segment.choices : []), ...(Array.isArray(segment.interactionChoices) ? segment.interactionChoices : [])]
        .filter((value): value is string => typeof value === 'string');
    const femaleNames = [...new Set([
        ...useCharacterStore.getState().getAllCharacters().filter(character => ['女性', '女'].includes(String(character.gender || '').trim())).map(character => character.name),
        ...(segment.charactersInScene || []).filter(character => ['女性', '女'].includes(String(character.gender || '').trim())).map(character => character.name),
    ])];
    return { result: validateDualModeText(narrativeFields.join('\n'), isInteraction, femaleNames), femaleNames, narrativeFields };
}

function buildWorldContentRepairInstruction(priorPayload: unknown, error: WorldContentPolicyError, source: string, attempt: number): string {
    return [
        `【全局内容规则增量修正｜${source}｜第 ${attempt}/5 次修正】`,
        '上一版完整 JSON 已生成。本轮必须在上一版原文基础上进行最小范围修正，不得从头重写，不得删减或重做已经合规的场景内容。',
        `校验定位：${error.fieldPath}；命中禁字：${error.hits.join('、')}。`,
        '只改动命中字段中触发规则的具体字词或句子；其余所有已合规文本、字段值、数组顺序、角色资料、数值和结构必须保持不变。',
        '不得改变双模式类型或降低原有规则；不得通过删除字段、空数组替代、缩短整段或移除选项规避检查。',
        '返回完整、结构不变的 JSON 对象，不要输出解释、markdown 或修正说明。',
        `上一版完整响应（唯一修正基准）：${JSON.stringify(priorPayload)}`,
    ].join('\n');
}

function buildLegacyValidatorRepairInstruction(priorPayload: unknown, errors: readonly string[], source: string, attempt: number): string {
    return [
        `【既有文本禁词规则增量修正｜${source}｜第 ${attempt}/5 次修正】`,
        '上一版完整 JSON 已生成。本轮只做最小必要的局部修正，不得从头重写，不得删减任何已合规的场景内容。',
        `文本校验发现：${errors.join('；')}`,
        '只修改 story 文本中触发上述规则的具体字词/短语/句子，其他合规内容、人物行为、叙事顺序、角色资料、数值、选择项及 JSON 结构必须保持不变。',
        '不得将内容替换为占位符，不得删除整段，不得通过缩短文本规避规则。',
        '返回完整、结构不变的 JSON 对象，不要输出解释、markdown 或修正说明。',
        `上一版完整响应（唯一修正基准）：${JSON.stringify(priorPayload)}`,
    ].join('\n');
}

function buildDualModeRepairInstruction(priorSegment: Partial<StorySegment>, report: ReturnType<typeof getStorySegmentDualModeReport>, source: string, attempt: number, priorPayload: unknown): string {
    return [
        `【双模式文本增量修正｜${source}｜第 ${attempt}/5 次修正】`,
        '上一版完整文本已经生成。本轮不是重新创作、不是重写场景，也不得丢弃或压缩已合规内容。',
        `规则校验失败：${report.result.step}；${report.result.message}。命中项：${(report.result.hits || []).join('、') || '规则判定项见上文'}。`,
        '只对触发规则的具体字词、短语或句子做最小必要改写；其他合规句子、叙事顺序、人物行为、场景事实、选项语义必须逐字保留。',
        '必须继续遵守当前模式既有规则和系统协议，不得通过删掉整段、缩短文本、改换模式或移除选择项规避检查。',
        'charactersInScene、人物资料、主角状态以及其他非文本结构字段保持与上一版完全一致；除文本修正外不得改动。',
        '返回与原 schema 完全一致的完整 JSON 对象，不要输出解释、markdown 或修正说明。',
        `上一版完整响应（唯一修正基准，所有非违规字段必须原样保留）：${JSON.stringify(priorPayload)}`,
        `本轮需要最小修正的文本段：${JSON.stringify(priorSegment)}`,
    ].join('\n');
}


// services/actionHandler.ts

import { Character, Faction, Goal, Item, GamePhase, RelationshipState, StorySegment } from '../types';
import * as aiService from './aiService';
import * as systemCalculator from './systemCalculator';
import * as characterImageService from './characterImageService';
import { validateAndSanitize } from './validatorService';
import { eventBus } from './eventBus';

import { useGameStore } from '../stores/useGameStore';
import { useStoryArchiveStore } from '../stores/useStoryArchiveStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useInteractionStore } from '../stores/useInteractionStore';
import { useJournalStore } from '../stores/useJournalStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { useSystemInventoryStore } from '../stores/useSystemInventoryStore';
import { useWorldStore } from '../stores/useWorldStore';
import { buildWorldTickJournalSummary, type WorldTickProcessSummary } from '../domain/worldTickRuntime';
import { executeNpcBookStudyDuringWorldTick, executeNpcInsightDuringWorldTick, executeNpcPracticeDuringWorldTick, executeNpcWorkShiftDuringWorldTick, executeNpcSocialEncounterDuringWorldTick } from './abilityService';
import { resolveNpcWorkShiftContract, selectNpcWorkShiftCandidates } from '../domain/npcWorkRules';
import { discoverNpcJobOpenings } from './npcJobSearchService';
import { submitNpcJobApplication } from './npcJobApplicationService';
import { reviewNpcJobApplicationDuringWorldTick } from './npcJobEmployerReviewService';
import { NPC_JOB_APPLICATION_RULESET_V1 } from '../domain/npcJobApplicationRules';
import { NPC_JOB_EMPLOYER_REVIEW_RULESET_V1 } from '../domain/npcJobEmployerReviewRules';
import { NPC_SOCIAL_RULESET_V1, resolveNpcSocialEncounterCandidate } from '../domain/npcSocialRules';
import { createNpcInsightGoalContract, createNpcInsightTaskIdentity, NPC_INSIGHT_RULESET_V1, NPC_INSIGHT_TASK_TYPE, validateNpcInsightGoalContract, type NpcInsightGoalContract } from '../domain/npcInsightRules';
import { createNpcBookStudyGoalContract, createNpcBookStudyTaskIdentity, NPC_BOOK_STUDY_RULESET_V1, NPC_BOOK_STUDY_TASK_TYPE, validateNpcBookStudyGoalContract, type NpcBookStudyGoalContract } from '../domain/npcBookStudyRules';
import { generateSpeech } from './ttsService';
import { clearSpeechGeneration, getSpeechGenerationSnapshot, markSpeechFailed, markSpeechGenerating } from './speechGenerationStatus';
import * as interactionEngine from './interactionEngine'; // 引擎接入
import { useEroticStatusStore, createEmptyEroticCard, buildCardFromCharacter, mergeCardFromSceneText } from '../stores/useEroticStatusStore';
import { applyConfirmedTemplate, registerSceneActorsToFactions } from './templateApplier';
import { InitialWorldTemplate } from './blueprints';
import * as genesisEngine from './genesisEngine'; // 引擎接入
// ==================================
//  Private Helper Functions
// ==================================

const createManagedObjectURL = (file: File) => URL.createObjectURL(file);

/** Apply the hard world policy to every structured narrative field, not only prose. */

function isNarrativeSentenceCompliant(text: string, isInteraction: boolean, femaleNames: string[]): boolean {
    try { assertWorldTextAllowed(text, '剧情文本'); } catch { return false; }
    return validateAndSanitize(text).isValid && validateDualModeText(text, isInteraction, femaleNames).ok;
}

function repairNarrativeField(previous: string, candidate: string, isInteraction: boolean, femaleNames: string[]): string | null {
    const result = preserveCompliantNarrativeText(
        previous,
        candidate,
        text => isNarrativeSentenceCompliant(text, isInteraction, femaleNames),
        sentence => isNarrativeSentenceCompliant(sentence, isInteraction, femaleNames),
    );
    return result?.text ?? null;
}

function repairStringArray(previous: unknown, candidate: unknown, isInteraction: boolean, femaleNames: string[]): string[] | undefined | null {
    if (!Array.isArray(previous)) return Array.isArray(candidate) ? candidate.filter((value): value is string => typeof value === 'string') : undefined;
    if (!Array.isArray(candidate) || candidate.length !== previous.length) return null;
    const repaired: string[] = [];
    for (let index = 0; index < previous.length; index += 1) {
        const oldValue = previous[index];
        const nextValue = candidate[index];
        if (typeof oldValue !== 'string' || typeof nextValue !== 'string') return null;
        const merged = repairNarrativeField(oldValue, nextValue, isInteraction, femaleNames);
        if (merged === null) return null;
        repaired.push(merged);
    }
    return repaired;
}

/**
 * On a retry, only previously non-compliant narrative spans may be changed.
 * All other StorySegment fields and all non-segment response data are retained
 * from the previous candidate, so a retry cannot silently rewrite choices,
 * character metadata, item projections, affinity proposals or protagonist data.
 */
function preserveStoryCandidate(previous: any, candidate: any, isInteraction: boolean): any | null {
    if (!previous?.storySegment || !candidate?.storySegment || typeof previous.storySegment.story !== 'string'
        || typeof candidate.storySegment.story !== 'string') return null;
    const report = getStorySegmentDualModeReport(previous.storySegment, isInteraction);
    const story = repairNarrativeField(previous.storySegment.story, candidate.storySegment.story, isInteraction, report.femaleNames);
    const choices = repairStringArray(previous.storySegment.choices, candidate.storySegment.choices, isInteraction, report.femaleNames);
    const interactionChoices = repairStringArray(previous.storySegment.interactionChoices, candidate.storySegment.interactionChoices, isInteraction, report.femaleNames);
    if (story === null || choices === null || interactionChoices === null) return null;
    const storySegment = {
        ...previous.storySegment,
        story,
        ...(choices === undefined ? {} : { choices }),
        ...(interactionChoices === undefined ? {} : { interactionChoices }),
    };
    return { ...previous, storySegment };
}

function preserveTargetedNarrativeRepair(
    previous: any,
    repair: NonNullable<ReturnType<typeof prepareSingleFieldTextRepair>>,
    isInteraction: boolean,
    cruise: boolean,
): any | null {
    const path = repair.path;
    let previousText: unknown;
    let femaleNames: string[] = [];
    if (cruise) {
        if (path[0] !== 'storySegments' || typeof path[1] !== 'number' || !Array.isArray(previous?.storySegments)) return null;
        const segment = previous.storySegments[path[1]];
        if (!segment) return null;
        femaleNames = getStorySegmentDualModeReport(segment, false).femaleNames;
        if (path[2] === 'story' && path.length === 3) previousText = segment.story;
        else if ((path[2] === 'choices' || path[2] === 'interactionChoices') && typeof path[3] === 'number' && path.length === 4) {
            previousText = Array.isArray(segment[path[2]]) ? segment[path[2]][path[3]] : undefined;
        } else return null;
    } else {
        if (path[0] !== 'storySegment' || !previous?.storySegment) return null;
        femaleNames = getStorySegmentDualModeReport(previous.storySegment, isInteraction).femaleNames;
        if (path[1] === 'story' && path.length === 2) previousText = previous.storySegment.story;
        else if ((path[1] === 'choices' || path[1] === 'interactionChoices') && typeof path[2] === 'number' && path.length === 3) {
            previousText = Array.isArray(previous.storySegment[path[1]]) ? previous.storySegment[path[1]][path[2]] : undefined;
        } else return null;
    }
    if (typeof previousText !== 'string') return null;
    const merged = repairNarrativeField(previousText, repair.replacement, isInteraction, femaleNames);
    if (merged === null) return null;
    return applySingleFieldTextRepair(previous, { path, replacement: merged });
}

function preserveCruiseCandidate(previous: any, candidate: any): any | null {
    if (!Array.isArray(previous?.storySegments) || !Array.isArray(candidate?.storySegments)
        || previous.storySegments.length !== candidate.storySegments.length) return null;
    const storySegments: any[] = [];
    for (let index = 0; index < previous.storySegments.length; index += 1) {
        const oldSegment = previous.storySegments[index];
        const nextSegment = candidate.storySegments[index];
        if (!oldSegment || !nextSegment || typeof oldSegment.story !== 'string' || typeof nextSegment.story !== 'string') return null;
        const report = getStorySegmentDualModeReport(oldSegment, false);
        const story = repairNarrativeField(oldSegment.story, nextSegment.story, false, report.femaleNames);
        const choices = repairStringArray(oldSegment.choices, nextSegment.choices, false, report.femaleNames);
        const interactionChoices = repairStringArray(oldSegment.interactionChoices, nextSegment.interactionChoices, false, report.femaleNames);
        if (story === null || choices === null || interactionChoices === null) return null;
        storySegments.push({ ...oldSegment, story,
            ...(choices === undefined ? {} : { choices }),
            ...(interactionChoices === undefined ? {} : { interactionChoices }),
        });
    }
    return { ...previous, storySegments };
}

function enforceSegmentWorldPolicy(segment: StorySegment, allowRelationshipChanges = true): void {
    const cleanChoiceList = (values: unknown): string[] => Array.isArray(values)
        ? values.flatMap(value => {
            if (typeof value !== 'string' || !value.trim()) return [];
            const cleaned = sanitizeNarrativeWorldText(rewriteAnimalForbidden(value));
            // A choice is atomic: remove the whole choice rather than leave a
            // misleading fragment after prohibited content was stripped.
            return cleaned.removedSentences > 0 ? [] : [cleaned.text];
        })
        : [];
    segment.choices = cleanChoiceList(segment.choices);
    if (segment.interactionChoices) segment.interactionChoices = cleanChoiceList(segment.interactionChoices);

    segment.charactersInScene = (segment.charactersInScene || []).flatMap(entry => {
        if (!entry || typeof entry.name !== 'string' || !entry.name.trim()) return [];
        try {
            const safeName = assertWorldTextAllowed(entry.name.trim(), '出场人物名称');
            const gender = canonicalizeGender(entry.gender || '');
            return [{ ...entry, name: safeName, gender }];
        } catch {
            return [];
        }
    });

    segment.affinityChanges = (segment.affinityChanges || []).flatMap(change => {
        if (!change || typeof change.source !== 'string' || typeof change.target !== 'string') return [];
        try {
            const source = assertWorldTextAllowed(change.source, '关系变更人物');
            const target = assertWorldTextAllowed(change.target, '关系变更人物');
            const reason = sanitizeNarrativeWorldText(rewriteAnimalForbidden(String(change.reason || '')));
            if (reason.removedSentences > 0 || !reason.text.trim()) return [];
            if (!Number.isFinite(change.change)) return [];
            return [{ ...change, source, target, change: Math.max(-100, Math.min(100, change.change)), reason: reason.text }];
        } catch {
            return [];
        }
    });
    const policyCharacters = useCharacterStore.getState().getAllCharacters();
    const allowedAffinityChanges = filterAllowedAffinityChanges(segment.affinityChanges, policyCharacters, useCharacterStore.getState().protagonistId);
    if (allowedAffinityChanges.length !== segment.affinityChanges.length) {
        console.warn('[character-policy] prohibited protagonist-exclusive affinity proposals were discarded');
    }
    segment.affinityChanges = allowedAffinityChanges;

    const knownRelationshipNames = [
        ...useCharacterStore.getState().getAllCharacters().map(character => character.name),
        ...(segment.charactersInScene || []).map(character => character.name),
    ];
    segment.relationshipChanges = allowRelationshipChanges
        ? validateRelationshipProposals(segment.relationshipChanges, segment.story || '', [...new Set(knownRelationshipNames)])
        : [];
}

async function _internal_checkAndTriggerMonthlyNpcUpdate() {
    const { gameTimeInHours, lastNpcUpdateInHours, _setLastNpcUpdate } = useGameStore.getState();
    const { getFollowedNPCs } = useCharacterStore.getState();
    const hoursInMonth = 30 * 24; // Simplified

    if (gameTimeInHours - lastNpcUpdateInHours >= hoursInMonth) {
        const npcsToUpdate = getFollowedNPCs();
        if (npcsToUpdate.length > 0) {
            useGameStore.getState()._setLoading(true, "正在同步NPC信息...");
            for (const npc of npcsToUpdate) {
                await updateCharacterInfo(npc.characterId || npc.name);
            }
        }
        // Advance the catch-up cursor even when no followed NPCs exist; otherwise
        // every subsequent world tick repeats the same empty monthly simulation.
        _setLastNpcUpdate(gameTimeInHours);
    }
}


/** Persist annual/decade character summaries for every identity, then run a bounded
 * number of AI-assisted profile consolidations. The AI only proposes text; the
 * character Store remains the sole authority and initial settings stay separate. */
async function _internal_checkAndTriggerAnnualCharacterProfileUpdate(): Promise<void> {
    const game = useGameStore.getState();
    const nowHours = game.gameTimeInHours;
    const startYear = game.startYear;
    const characters = [...useCharacterStore.getState().getAllCharacters()].sort((a, b) => {
        const rank = (character: Character) => character.characterId === useCharacterStore.getState().getProtagonist()?.characterId ? 0 : character.isFollowed ? 1 : 2;
        return rank(a) - rank(b) || String(a.characterId || a.name).localeCompare(String(b.characterId || b.name));
    });
    let remainingSummaryBudget = CHARACTER_PROFILE_POLICY_V1.maxSummaryPeriodsPerWorldTick;
    for (const character of characters) {
        const existingTimeline = ensureCharacterActivityTimeline(character, nowHours);
        const summaryNowHours = character.lifeStatus === 'deceased'
            ? (Number.isFinite(character.deceasedAtHours) ? Math.min(nowHours, character.deceasedAtHours!) : existingTimeline.lastAnnualSummaryAtHours)
            : nowHours;
        const timeline = remainingSummaryBudget > 0 ? advanceCharacterPeriodSummaries({
            character, timeline: existingTimeline, nowHours: summaryNowHours, startYear,
            policy: { maxAnnualPeriodsPerTick: Math.min(CHARACTER_PROFILE_POLICY_V1.maxAnnualPeriodsPerTick, remainingSummaryBudget) },
        }) : existingTimeline;
        const processedSummaryPeriods = Math.max(0, Math.floor((timeline.lastAnnualSummaryAtHours - existingTimeline.lastAnnualSummaryAtHours) / CHARACTER_PROFILE_POLICY_V1.annualPeriodHours));
        remainingSummaryBudget = Math.max(0, remainingSummaryBudget - processedSummaryPeriods);
        const memory = ensureCharacterProfileMemory(character, nowHours);
        const timelineChanged = timeline.lastAnnualSummaryAtHours !== (character.activityTimeline?.lastAnnualSummaryAtHours || 0)
            || timeline.summaries.length !== (character.activityTimeline?.summaries?.length || 0)
            || timeline.entries.length !== (character.activityTimeline?.entries?.length || 0)
            || timeline.createdAtHours !== character.activityTimeline?.createdAtHours
            || timeline.droppedEvidenceCount !== (character.activityTimeline?.droppedEvidenceCount || 0)
            || !character.activityTimeline;
        if (timelineChanged || !character.profileMemory) {
            const characterId = character.characterId || character.name;
            useCharacterStore.getState()._internal_updateCharacter(characterId, {
                activityTimeline: timeline, profileMemory: memory,
            }, { origin: 'world:character-period-summary', parameters: { policyVersion: 1, summaryCursorHours: timeline.lastAnnualSummaryAtHours } });
            const readback = useCharacterStore.getState().getAllCharacters().find(candidate => candidate.characterId === characterId);
            if (!readback || readback.activityTimeline?.lastAnnualSummaryAtHours !== timeline.lastAnnualSummaryAtHours
                || readback.activityTimeline?.summaries.length !== timeline.summaries.length
                || readback.activityTimeline?.createdAtHours !== timeline.createdAtHours
                || readback.activityTimeline?.droppedEvidenceCount !== timeline.droppedEvidenceCount
                || readback.profileMemory?.policyVersion !== 1) {
                throw new Error(`人物年度/十年总结回读失败：角色 ${characterId} 的总结游标或资料策略版本不一致`);
            }
        }
    }

    // Re-read authoritative Characters after summary writes. Profile consolidation
    // waits until at least one new annual evidence window has been committed.
    const updatedCharacters = useCharacterStore.getState().getAllCharacters();
    const profileDue = updatedCharacters.filter(character => {
        if (character.lifeStatus === 'deceased') return false;
        const memory = ensureCharacterProfileMemory(character, nowHours);
        const timeline = ensureCharacterActivityTimeline(character, nowHours);
        return nowHours - memory.lastProfileUpdateAtHours >= CHARACTER_PROFILE_POLICY_V1.annualPeriodHours
            && timeline.lastAnnualSummaryAtHours > memory.lastProfileUpdateAtHours;
    }).sort((a, b) => {
        const aMemory = ensureCharacterProfileMemory(a, nowHours), bMemory = ensureCharacterProfileMemory(b, nowHours);
        return aMemory.lastProfileUpdateAtHours - bMemory.lastProfileUpdateAtHours
            || String(a.characterId || a.name).localeCompare(String(b.characterId || b.name));
    }).slice(0, CHARACTER_PROFILE_POLICY_V1.maxAiProfileUpdatesPerTick);

    // Bound model calls per world advance. Remaining due identities are processed on
    // later ticks; failed generations retain their old cursor and are safely retryable.
    for (const character of profileDue) {
        try { await updateCharacterInfo(character.characterId || character.name); }
        catch (error) {
            useGameStore.getState()._setError(`角色 ${character.name} 年度资料归纳未完成，保留原资料并等待下次重试：${error instanceof Error ? error.message : String(error)}`);
        }
    }
}




function getNpcOwnedBookInstances(character: Character): Item[] {
    if (!character.characterId) return [];
    const inventory = useCharacterInventoryStore.getState().inventories[character.characterId] || [];
    const equipped = Object.values(character.equipment || {}).filter((item): item is Item => !!item);
    return [...inventory, ...equipped];
}

async function advanceTimeAndWorldCore(
    hoursToAdvance: number,
    tickId: string,
    options: { emitNarrativeWorldEvents?: boolean } = {},
): Promise<WorldTickProcessSummary> {
    if (hoursToAdvance <= 0) throw new Error('WORLD_TICK_NON_POSITIVE_INTERVAL');

    // 1. Advance the global game clock. All payroll/passive-income cursors use this exact interval.
    const worldTimeBeforeAdvance = useGameStore.getState().gameTimeInHours;
    useGameStore.getState()._advanceTime(hoursToAdvance);
    const { _setLoading } = useGameStore.getState();
    _setLoading(true, `时间流逝了...`);

    // 2. Age all characters, calculate passive growth and income
    const characterStore = useCharacterStore.getState();
    const { getAllCharacters, _internal_updateCharacter } = characterStore;
    const allChars = [...getAllCharacters()].sort((a, b) =>
        String(a.characterId || a.name).localeCompare(String(b.characterId || b.name)));
    // Stable employee order makes scarce employer payroll deterministic across runs.
    let payrollCountries = useWorldStore.getState().countries;
    let payrollWorldChanged = false;
    const payrollDebitExpectations: { factionId: string; ledgerId: string }[] = [];
    const protagonistAtAdvance = characterStore.getProtagonist();
    const npcPracticeContracts: NpcPracticeGoalContract[] = [];
    const npcInsightContracts: NpcInsightGoalContract[] = [];
    const npcBookStudyContracts: NpcBookStudyGoalContract[] = [];
    const terminalTaskStatuses = ['COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED', 'BLOCKED'];
    const pendingTasks = useWorldStore.getState().worldTickRuntime.tasks.filter(task => !terminalTaskStatuses.includes(task.status));
    const pendingPracticeTasks = pendingTasks.filter(task => task.taskType === NPC_PRACTICE_TASK_TYPE).length;
    const pendingInsightTasks = pendingTasks.filter(task => task.taskType === NPC_INSIGHT_TASK_TYPE).length;
    const pendingBookStudyTasks = pendingTasks.filter(task => task.taskType === NPC_BOOK_STUDY_TASK_TYPE).length;
    const pendingInsightActors = new Set(pendingTasks.filter(task => task.taskType === NPC_INSIGHT_TASK_TYPE).map(task => task.actorId));
    const pendingBookStudyActors = new Set(pendingTasks.filter(task => task.taskType === NPC_BOOK_STUDY_TASK_TYPE).map(task => task.actorId));
    const remainingWorldTaskBudget = Math.max(0, 32 - pendingPracticeTasks - pendingInsightTasks - pendingBookStudyTasks);
    const maxNewInsightBudget = Math.min(NPC_INSIGHT_RULESET_V1.maxActionsPerTick - pendingInsightTasks, remainingWorldTaskBudget);
    const dueInsightActors = allChars
        .filter(char => char.characterId && char.lifeStatus !== 'deceased' && char.characterId !== (protagonistAtAdvance?.characterId || '')
            && !pendingInsightActors.has(char.characterId))
        .map(char => {
            const ownedBooks = getNpcOwnedBookInstances(char);
            const profile = ensureNpcAgentProfile(char, worldTimeBeforeAdvance, ownedBooks);
            const decision = decideNpcIntent({ ...char, npcAgent: profile }, useGameStore.getState().gameTimeInHours, ownedBooks);
            return { characterId: char.characterId!, lastDecisionAtHours: profile.lastDecisionAtHours, decision };
        })
        .filter(row => row.decision.shouldExecute && row.decision.action === 'insight')
        .sort((a, b) => a.lastDecisionAtHours - b.lastDecisionAtHours || a.characterId.localeCompare(b.characterId))
        .slice(0, Math.max(0, maxNewInsightBudget));
    const npcInsightActorBudget = new Set(dueInsightActors.map(row => row.characterId));
    const remainingAfterInsightBudget = Math.max(0, remainingWorldTaskBudget - dueInsightActors.length);
    const maxNewBookStudyBudget = Math.min(NPC_BOOK_STUDY_RULESET_V1.maxActionsPerTick - pendingBookStudyTasks, remainingAfterInsightBudget);
    const dueBookStudyActors = allChars
        .filter(char => char.characterId && char.lifeStatus !== 'deceased' && char.characterId !== (protagonistAtAdvance?.characterId || '')
            && !pendingBookStudyActors.has(char.characterId))
        .map(char => {
            const ownedBooks = getNpcOwnedBookInstances(char);
            const profile = ensureNpcAgentProfile(char, worldTimeBeforeAdvance, ownedBooks);
            const decision = decideNpcIntent({ ...char, npcAgent: profile }, useGameStore.getState().gameTimeInHours, ownedBooks);
            return { characterId: char.characterId!, lastDecisionAtHours: profile.lastDecisionAtHours, decision };
        })
        .filter(row => row.decision.shouldExecute && row.decision.action === 'study' && row.decision.goal.id.startsWith('goal:npc-book-study:'))
        .sort((a, b) => a.lastDecisionAtHours - b.lastDecisionAtHours || a.characterId.localeCompare(b.characterId))
        .slice(0, Math.max(0, maxNewBookStudyBudget));
    const npcBookStudyActorBudget = new Set(dueBookStudyActors.map(row => row.characterId));
    const newPracticeBudget = Math.max(0, remainingAfterInsightBudget - dueBookStudyActors.length);
    const duePracticeActors = allChars
        .filter(char => char.characterId && char.lifeStatus !== 'deceased' && char.characterId !== (protagonistAtAdvance?.characterId || ''))
        .map(char => {
            const profile = ensureNpcAgentProfile(char, worldTimeBeforeAdvance);
            // Budget admission uses the pre-Tick authoritative state. If a method
            // becomes trainable only after this Tick's passive realm growth, it is
            // admitted on the next Tick rather than speculatively reserving capacity.
            const decision = decideNpcIntent({ ...char, npcAgent: profile }, useGameStore.getState().gameTimeInHours);
            return { characterId: char.characterId!, lastDecisionAtHours: profile.lastDecisionAtHours, decision };
        })
        .filter(row => row.decision.shouldExecute && row.decision.action === 'cultivate')
        .sort((a, b) => a.lastDecisionAtHours - b.lastDecisionAtHours || a.characterId.localeCompare(b.characterId))
        .slice(0, newPracticeBudget);
    const npcPracticeActorBudget = new Set(duePracticeActors.map(row => row.characterId));
    for (const char of allChars) {
        if (char.lifeStatus === 'deceased') continue;
        let updates: Partial<Character> = {};
        
        // Passive Growth Calculation
        const growthUpdates = systemCalculator.calculatePassiveEpGains(char, hoursToAdvance);
        if (growthUpdates) {
            // FIX: growthUpdates is the Partial<CombatStats> object itself, not an object containing it.
            updates.combatStats = { ...char.combatStats, ...growthUpdates };
        }

        // Project through the same pure Character Store authority used by the
        // eventual ECS write. This keeps linked spirit EP and every dependent
        // derived attribute synchronized during this tick's NPC decisions too.
        const projectedRawCombatStats = growthUpdates ? { ...char.combatStats, ...growthUpdates } : char.combatStats;
        const projectedCharacter = characterStore.sanitizeAndCalculateStats({ ...char, combatStats: projectedRawCombatStats }, char);
        const projectedCombatStats = projectedCharacter.combatStats;
        // Lifespan is a world rule, not a UI label. A single deterministic
        // transition records the exact simulated hour at which an entity dies.
        const projectedLifespan = systemCalculator.calculateLifespan({ ...char, combatStats: projectedCombatStats });
        const lifeTransition = resolveLifeCycle({
            ageInDays: char.ageInDays,
            lifespanDays: projectedLifespan,
            elapsedHours: hoursToAdvance,
            worldTimeAfterAdvanceHours: useGameStore.getState().gameTimeInHours,
            currentStatus: char.lifeStatus,
            deceasedAtHours: char.deceasedAtHours,
            preventDeath: char.preventDeath === true,
        });
        updates.ageInDays = lifeTransition.ageInDays;
        updates.age = Math.floor(lifeTransition.ageInDays / 365);
        if (lifeTransition.protectedBoundaryCrossed) {
            // A protected person is not allowed to die at the lifespan boundary.
            // Grant a deterministic buffer and record a plausible survival response;
            // the policy remains authoritative even after the numeric bonus cap.
            const currentBonus = Number.isFinite(char.lifespanBonusDays) ? Math.max(0, char.lifespanBonusDays || 0) : 0;
            const requiredBuffer = Math.max(3_650, Math.ceil((lifeTransition.ageInDays - projectedLifespan + 365) / 365) * 365);
            updates.lifespanBonusDays = Math.min(365_000, currentBonus + requiredBuffer);
            updates.currentActivity = '闭关修行并寻求延寿资源，以维持长期生命';
            const history = Array.isArray(char.lifeSupportHistory) ? char.lifeSupportHistory : [];
            const supportId = `life-support:${char.characterId || char.name}:${worldTimeBeforeAdvance}:${useGameStore.getState().gameTimeInHours}`;
            if (!history.some(entry => entry.id === supportId)) {
                updates.lifeSupportHistory = [...history, {
                    id: supportId, occurredAtHours: useGameStore.getState().gameTimeInHours,
                    action: 'cultivation' as const, description: '主动进行闭关修行并寻求延寿资源，避免寿命耗尽',
                }].slice(-50);
            }
        }
        if (lifeTransition.status === 'deceased') {
            updates.lifeStatus = 'deceased';
            updates.deceasedAtHours = lifeTransition.deceasedAtHours;
        } else if (char.lifeStatus !== 'alive') {
            updates.lifeStatus = 'alive';
        }
        if (lifeTransition.status === 'deceased') {
            const ownerId = char.characterId || char.name;
            const bagItems = ownerId === characterStore.protagonistId
                ? useInventoryStore.getState().inventory
                : (useCharacterInventoryStore.getState().inventories[ownerId] || []);
            const equippedItems = Object.values(char.equipment || {}).filter((item): item is Item => !!item);
            updates.inheritanceEstate = createInheritanceEstate({
                owner: char,
                deceasedAtHours: lifeTransition.deceasedAtHours ?? useGameStore.getState().gameTimeInHours,
                itemIds: [...bagItems.map(item => item.id), ...equippedItems.map(item => item.id)],
            });
        }

        // Skill energy recovers only while alive. A character who reaches the
        // lifespan boundary does not receive post-mortem regeneration.
        if (lifeTransition.status === 'alive') {
            const skillResources = (char.combatResources || {}) as NonNullable<Character['combatResources']> & { currentSkillEnergy?: number; skillEnergyMax?: number };
            const skillEnergyMax = Number.isFinite(skillResources.skillEnergyMax) ? skillResources.skillEnergyMax! : 10;
            const currentSkillEnergy = Number.isFinite(skillResources.currentSkillEnergy) ? skillResources.currentSkillEnergy! : skillEnergyMax;
            updates.combatResources = {
                ...char.combatResources,
                currentSkillEnergy: Math.min(skillEnergyMax, Math.max(0, currentSkillEnergy) + hoursToAdvance),
                skillEnergyMax,
            } as Character['combatResources'];
        }
        
        // Salary is accrued per active contract in 30-day employment periods.
        // Cursor-based settlement is independent of calendar boundaries and is idempotent
        // across repeated/split advances. A character who dies mid-advance accrues only
        // through the exact death hour.
        const aliveHours = lifeTransition.status === 'deceased'
            ? Math.max(0, Math.min(hoursToAdvance, (lifeTransition.deceasedAtHours ?? worldTimeBeforeAdvance) - worldTimeBeforeAdvance))
            : hoursToAdvance;
        const salaryNow = worldTimeBeforeAdvance + aliveHours;
        const ledgerEntries: EconomyLedgerEntry[] = [];
        let currency = Number.isFinite(char.assets?.currency) ? Math.max(0, char.assets.currency) : 0;
        const nextProfessions = (char.professions || []).map((profession, index) => {
            if (profession.contractStatus === 'terminated') return profession;
            const annualSalary = Number(profession.annualSalary);
            if (!Number.isFinite(annualSalary) || annualSalary < 0) return profession;
            // Legacy jobs are initialized at first observed time; they are never paid
            // retroactively for an unknown hire date.
            const last = Number.isFinite(profession.salaryLastSettledAtHours)
                ? Math.max(0, profession.salaryLastSettledAtHours!) : worldTimeBeforeAdvance;
            const settlement = settleMonthlySalary({
                annualSalary,
                lastSettledAtHours: last,
                nowHours: Math.max(worldTimeBeforeAdvance, salaryNow),
                fractionalRemainder: Number.isFinite(profession.salaryFractionalRemainder) ? profession.salaryFractionalRemainder : 0,
            });
            const characterId = char.characterId || char.name;
            const professionId = profession.id || `${profession.name}:${index}`;
            if (settlement.paid > 0) {
                if (profession.employerFactionId) {
                    const debit = chargeFactionPayroll(payrollCountries, profession.employerFactionId, settlement.paid,
                        characterId, professionId, settlement.nextSettledAtHours);
                    if (!debit.paid) {
                        // Unfunded payroll remains accrued: do not move the cursor or
                        // silently mint currency. The next advance retries the arrears.
                        return profession;
                    }
                    payrollCountries = debit.countries;
                    payrollDebitExpectations.push({ factionId: profession.employerFactionId,
                        ledgerId: `payroll:${characterId}:${professionId}:${settlement.nextSettledAtHours}:employer` });
                    payrollWorldChanged = true;
                }
                const before = currency;
                currency += settlement.paid;
                if (!Number.isSafeInteger(currency) || currency > Number.MAX_SAFE_INTEGER) throw new Error(`角色 ${char.name} 工资结算后资金超出安全数值范围`);
                const periodIndex = Math.floor(settlement.nextSettledAtHours / (30 * 24));
                ledgerEntries.push({
                    id: `salary:${characterId}:${professionId}:${settlement.nextSettledAtHours}:employee`,
                    kind: 'salary', occurredAtHours: settlement.nextSettledAtHours,
                    amount: settlement.paid, currencyBefore: before, currencyAfter: currency,
                    description: `${profession.employerName || '雇主'}支付${profession.name}工资（${settlement.periodsPaid} 个完整月度周期）${profession.employerFactionId ? '' : '；旧存档雇主未关联资金账户，按外部工资来源记账'}`,
                    referenceId: `${professionId}:${periodIndex}`,
                    ...(profession.employerFactionId ? { counterpartyFactionId: profession.employerFactionId } : {}),
                });
            }
            const previousCursor = Number.isFinite(profession.salaryLastSettledAtHours)
                ? profession.salaryLastSettledAtHours! : worldTimeBeforeAdvance;
            const previousRemainder = Number.isFinite(profession.salaryFractionalRemainder)
                ? profession.salaryFractionalRemainder! : 0;
            if (settlement.nextSettledAtHours === previousCursor && settlement.fractionalRemainder === previousRemainder
                && profession.salaryLastSettledAtHours !== undefined && profession.salaryFractionalRemainder !== undefined) {
                return profession;
            }
            return {
                ...profession,
                salaryLastSettledAtHours: settlement.nextSettledAtHours,
                salaryFractionalRemainder: settlement.fractionalRemainder,
            };
        });
        if (nextProfessions.some((profession, index) => profession !== char.professions?.[index])) updates.professions = nextProfessions;

        // All living asset owners receive passive income. Fractional remainders remain
        // attached to their own asset aggregate so small time slices cannot lose income.
        if (aliveHours > 0) {
            const settlement = settlePassiveIncome(char.assets, aliveHours);
            const before = currency;
            currency += settlement.credited;
            if (!Number.isSafeInteger(Math.floor(currency)) || currency > Number.MAX_SAFE_INTEGER) throw new Error(`角色 ${char.name} 被动收益结算超出安全数值范围`);
            if (settlement.credited > 0) {
                ledgerEntries.push({
                    id: `passive:${char.characterId || char.name}:${worldTimeBeforeAdvance}:${salaryNow}`,
                    kind: 'passive_income', occurredAtHours: salaryNow,
                    amount: settlement.credited, currencyBefore: before, currencyAfter: currency,
                    description: '房产、企业及其他收益资产的时间结算',
                });
            }
            const nextAssets = appendEconomySettlementLedger({
                ...char.assets,
                currency,
                incomeAccrualRemainder: settlement.remainder,
            }, ledgerEntries);
            const assetsChanged = settlement.credited > 0
                || settlement.remainder !== (char.assets.incomeAccrualRemainder || 0)
                || ledgerEntries.length > 0;
            if (assetsChanged) updates.assets = nextAssets;
        } else if (ledgerEntries.length > 0) {
            updates.assets = appendEconomySettlementLedger({ ...char.assets, currency }, ledgerEntries);
        }

        // NPC agents persist deterministic goals, intentions and durable memories.
        // These are plans only: no AI-generated or scheduled outcome is treated as
        // completed work unless another domain command performs the actual mutation.
        let npcPracticeGoalId: string | null = null;
        let npcPracticeTargetAbilityId: string | null = null;
        let npcInsightGoalId: string | null = null;
        let npcBookStudyGoalId: string | null = null;
        let npcBookStudyTargetBookId: string | null = null;
        if ((char.characterId || '') !== (protagonistAtAdvance?.characterId || '') && char.characterId) {
            const ownedBooks = char.characterId ? getNpcOwnedBookInstances(char) : [];
            let agent = ensureNpcAgentProfile(char, worldTimeBeforeAdvance, ownedBooks);
            const projectedPracticeTier = systemCalculator.getTierFromEP(projectedCombatStats.cultivationEP);
            const projectedPracticeSpirit = systemCalculator.getTierFromEP(projectedCombatStats.spiritEP);
            const projectedPracticeCombatStats = {
                ...projectedCombatStats,
                cultivationLevel: { ...projectedCombatStats.cultivationLevel, ...projectedPracticeTier },
                spirit: { ...projectedCombatStats.spirit, ...projectedPracticeSpirit },
            };
            const decision = lifeTransition.status === 'alive'
                ? decideNpcIntent({ ...char, combatStats: projectedPracticeCombatStats, npcAgent: agent }, useGameStore.getState().gameTimeInHours, ownedBooks)
                : null;
            if (decision && !(decision.shouldExecute && decision.action === 'cultivate' && !npcPracticeActorBudget.has(char.characterId))
                && !(decision.shouldExecute && decision.action === 'insight' && !npcInsightActorBudget.has(char.characterId))
                && !(decision.shouldExecute && decision.action === 'study' && decision.goal.id.startsWith('goal:npc-book-study:') && !npcBookStudyActorBudget.has(char.characterId))) {
                agent = decision.profile;
            }
            if (decision?.shouldExecute && decision.action === 'cultivate' && npcPracticeActorBudget.has(char.characterId)) {
                npcPracticeGoalId = decision.goal.id;
                npcPracticeTargetAbilityId = decision.goal.targetId || null;
            }
            if (decision?.shouldExecute && decision.action === 'insight' && npcInsightActorBudget.has(char.characterId)) {
                npcInsightGoalId = decision.goal.id;
            }
            if (decision?.shouldExecute && decision.action === 'study' && decision.goal.id.startsWith('goal:npc-book-study:')
                && npcBookStudyActorBudget.has(char.characterId) && decision.goal.targetId) {
                npcBookStudyGoalId = decision.goal.id;
                npcBookStudyTargetBookId = decision.goal.targetId;
            }
            for (const entry of ledgerEntries) {
                if (entry.kind === 'salary' || entry.kind === 'passive_income') {
                    agent = addNpcMemory(agent, {
                        id: `memory:${entry.id}`, type: 'economy', description: entry.description,
                        occurredAtHours: entry.occurredAtHours, relatedCharacterIds: [], importance: entry.kind === 'salary' ? 20 : 10,
                    });
                }
            }
            if (lifeTransition.protectedBoundaryCrossed) {
                const support = updates.lifeSupportHistory?.[updates.lifeSupportHistory.length - 1];
                if (support) agent = addNpcMemory(agent, {
                    id: `memory:${support.id}`, type: 'life_event', description: support.description,
                    occurredAtHours: support.occurredAtHours, relatedCharacterIds: [], importance: 90,
                });
            }
            if (lifeTransition.status === 'deceased') {
                agent = addNpcMemory(agent, {
                    id: `memory:death:${char.characterId}:${lifeTransition.deceasedAtHours}`,
                    type: 'life_event', description: '角色生命历程结束，遗产事件已建立',
                    occurredAtHours: lifeTransition.deceasedAtHours ?? useGameStore.getState().gameTimeInHours,
                    relatedCharacterIds: [], importance: 100,
                });
            }
            if (agent !== char.npcAgent) updates.npcAgent = agent;
        }

        const characterId = char.characterId || char.name;
        if (Object.keys(updates).length > 0) {
            _internal_updateCharacter(characterId, updates, {
                origin: 'world:time-advance',
                parameters: buildWorldAdvanceCharacterCommandParameters({
                    elapsedHours: hoursToAdvance,
                    billableHours: aliveHours,
                    fields: Object.keys(updates),
                    salaryPayments: ledgerEntries.filter(entry => entry.kind === 'salary').length,
                    ...(updates.lifeStatus === 'deceased'
                        ? { lifecycleEvent: 'character.death' }
                        : lifeTransition.protectedBoundaryCrossed ? { lifecycleEvent: 'character.life-support' } : {}),
                    ...(updates.inheritanceEstate?.eventId ? { inheritanceEventId: updates.inheritanceEstate.eventId } : {}),
                }),
            });

            // Read the canonical ECS character back before the parent world.advance
            // transaction can commit. A silent Store no-op or sanitizer loss must
            // abort the complete time/economy transaction rather than report success.
            const readbackMatches = useCharacterStore.getState().getAllCharacters()
                .filter(candidate => (candidate.characterId || candidate.name) === characterId);
            if (readbackMatches.length !== 1) throw new Error(`世界推进回读失败：角色 ${characterId} 身份不存在或不唯一`);
            const readback = readbackMatches[0];
            if (updates.assets) assertEconomySettlementReadback(readback.assets, updates.assets, ledgerEntries);
            if (updates.professions) {
                if (!Array.isArray(readback.professions) || readback.professions.length !== updates.professions.length) {
                    throw new Error(`工资结算回读失败：角色 ${characterId} 职业合同集合不一致`);
                }
                for (let index = 0; index < updates.professions.length; index += 1) {
                    const expected = updates.professions[index];
                    const actual = readback.professions[index];
                    if (actual.id !== expected.id
                        || actual.salaryLastSettledAtHours !== expected.salaryLastSettledAtHours
                        || actual.salaryFractionalRemainder !== expected.salaryFractionalRemainder) {
                        throw new Error(`工资结算回读失败：角色 ${characterId} 职业 ${expected.id} 结算游标不一致`);
                    }
                }
            }
        }
        if (npcInsightGoalId && char.characterId) {
            const latest = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === char.characterId);
            if (latest.length !== 1) throw new Error(`NPC 悟道目标身份回读失败：${char.characterId}`);
            const contract = createNpcInsightGoalContract(latest[0], npcInsightGoalId, useGameStore.getState().gameTimeInHours);
            if (contract) npcInsightContracts.push(contract);
        }
        if (npcBookStudyGoalId && npcBookStudyTargetBookId && char.characterId) {
            const latest = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === char.characterId);
            if (latest.length !== 1) throw new Error(`NPC 书籍研修目标身份回读失败：${char.characterId}`);
            const ownedBooks = getNpcOwnedBookInstances(latest[0]);
            const bookMatches = ownedBooks.filter(book => book.id === npcBookStudyTargetBookId);
            if (bookMatches.length === 1) {
                const contract = createNpcBookStudyGoalContract(latest[0], npcBookStudyGoalId, bookMatches[0], useGameStore.getState().gameTimeInHours);
                if (contract) npcBookStudyContracts.push(contract);
            }
        }
        if (npcPracticeGoalId && char.characterId) {
            const latest = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === char.characterId);
            if (latest.length !== 1) throw new Error(`NPC 修炼目标身份回读失败：${char.characterId}`);
            const contract = createNpcPracticeGoalContract(latest[0], npcPracticeGoalId, useGameStore.getState().gameTimeInHours, npcPracticeTargetAbilityId || undefined);
            if (contract) npcPracticeContracts.push(contract);
        }
    }

    // Insight is a time-bounded task. Its due time represents the existing
    // player-facing tier × 24-hour insight duration; the executor never advances
    // world time recursively and only commits after the elapsed time is observed.
    for (const contract of npcInsightContracts) {
        const taskIdentity = createNpcInsightTaskIdentity(contract.actorCharacterId, contract.goalId, tickId);
        await useWorldStore.getState().scheduleWorldTask({
            taskId: taskIdentity.taskId,
            idempotencyKey: taskIdentity.idempotencyKey,
            actorId: contract.actorCharacterId, taskType: NPC_INSIGHT_TASK_TYPE,
            payload: contract as unknown as Record<string, unknown>,
            createdAtWorldHours: contract.createdAtWorldHours, dueAtWorldHours: contract.dueAtWorldHours,
            priority: 74, maxRetries: 0,
        });
    }

    // NPC book study only uses a book instance already owned by that NPC; it never
    // purchases, transfers, consumes, or fabricates a source item.
    for (const contract of npcBookStudyContracts) {
        const taskIdentity = createNpcBookStudyTaskIdentity(contract.actorCharacterId, contract.goalId, tickId);
        await useWorldStore.getState().scheduleWorldTask({
            taskId: taskIdentity.taskId, idempotencyKey: taskIdentity.idempotencyKey,
            actorId: contract.actorCharacterId, taskType: NPC_BOOK_STUDY_TASK_TYPE,
            payload: contract as unknown as Record<string, unknown>,
            createdAtWorldHours: contract.createdAtWorldHours, dueAtWorldHours: contract.dueAtWorldHours,
            priority: 66, maxRetries: 0,
        });
    }

    // Schedule only already-known heart/spirit methods. If not active yet, method
    // selection is committed atomically with the first practice action below.
    for (const contract of npcPracticeContracts) {
        const taskIdentity = createNpcPracticeTaskIdentity(contract.actorCharacterId, contract.goalId, tickId);
        await useWorldStore.getState().scheduleWorldTask({
            taskId: taskIdentity.taskId,
            idempotencyKey: taskIdentity.idempotencyKey,
            actorId: contract.actorCharacterId, taskType: NPC_PRACTICE_TASK_TYPE,
            payload: contract as unknown as Record<string, unknown>,
            createdAtWorldHours: contract.createdAtWorldHours, dueAtWorldHours: contract.createdAtWorldHours,
            priority: 68, maxRetries: 0,
        });
    }
    
    if (payrollWorldChanged) {
        await useWorldStore.getState()._internal_setCountries(payrollCountries);
        // Employee credit and employer debit are one world-advance outcome. Re-read
        // the authoritative faction Store after its write; a missing/duplicated or
        // mismatched employer receipt must abort the parent transaction.
        assertFactionPayrollReadback(useWorldStore.getState().countries, payrollCountries, payrollDebitExpectations);
    }

    // 2.5 Deterministic NPC schedule projection. It is local rule execution; no AI or
    // relationship data is modified. Focus/nearby/important/background NPCs use LOD intervals.
    try {
        const gameNow = useGameStore.getState();
        const currentCharacters = useCharacterStore.getState().getAllCharacters().filter(character => character.lifeStatus !== 'deceased');
        const protagonist = useCharacterStore.getState().getProtagonist();
        const currentSegment = gameNow.storyHistory[gameNow.storyHistory.length - 1];
        const activeNames = [
            ...(currentSegment?.charactersInScene || []).map(actor => actor.name),
            ...useInteractionStore.getState().interactionTargets,
            ...useInteractionStore.getState().storyInteractionTargets,
        ];
        const focusCharacterIds = currentCharacters
            .filter(character => activeNames.includes(character.name))
            .map(character => character.characterId || '')
            .filter(Boolean);
        const scheduleUpdates = planNpcScheduleUpdates({
            characters: currentCharacters,
            worldHour: gameNow.gameTimeInHours,
            protagonistCharacterId: protagonist?.characterId || null,
            focusCharacterIds,
        });
        let npcJobApplicationsSubmitted = 0;
        for (const update of scheduleUpdates) {
            const character = currentCharacters.find(candidate => candidate.characterId === update.characterId);
            if (!character) continue;
            const patch: Partial<Character> = { lastWorldSimulationAt: update.simulatedAt };
            const currentTimeline = ensureCharacterActivityTimeline(character, gameNow.gameTimeInHours);
            const nextTimeline = appendScheduleTimelineEntries(currentTimeline, {
                characterId: update.characterId, transitions: update.transitions,
                omittedTransitionCount: update.omittedTransitionCount,
                fromHours: update.simulatedFrom, toHours: update.simulatedAt,
            });
            if (nextTimeline !== currentTimeline) patch.activityTimeline = nextTimeline;
            if (update.activity === null) {
                const intent = character.npcAgent?.currentIntent;
                const intentIsCurrent = !!intent && gameNow.gameTimeInHours >= intent.decidedAtHours && gameNow.gameTimeInHours - intent.decidedAtHours < 6;
                const professionName = character.professions?.find(row => row.contractStatus !== 'terminated')?.name;
                const jobSearch = intentIsCurrent && intent.action === 'search_job'
                    ? discoverNpcJobOpenings(update.characterId) : null;
                const jobApplication = jobSearch?.verdict === 'ELIGIBLE' && update.characterId !== (protagonist?.characterId || '')
                    && npcJobApplicationsSubmitted < NPC_JOB_APPLICATION_RULESET_V1.maxSubmissionsPerWorldTick
                    ? await submitNpcJobApplication({ characterId: update.characterId,
                        factionId: jobSearch.candidates[0].factionId, jobOpeningId: jobSearch.candidates[0].openingId,
                        skillId: jobSearch.candidates[0].skillId }) : null;
                if (jobApplication?.status === 'submitted') npcJobApplicationsSubmitted += 1;
                const intentActivity = intentIsCurrent
                    ? intent.action === 'work' ? `工作：${professionName || '职业活动'}`
                    : intent.action === 'study' ? '研修职业技能'
                    : intent.action === 'cultivate' ? '修炼心法/精神功法'
                    : intent.action === 'search_job' ? (jobSearch?.verdict === 'ELIGIBLE'
                        ? (jobApplication?.status === 'submitted' ? `已提交求职申请：${jobApplication.application.jobOpeningId}`
                        : jobApplication?.status === 'already_pending' ? `已有待处理或已接受的申请，发现${jobSearch.candidates.length}个符合条件的岗位`
                        : `发现${jobSearch.candidates.length}个符合条件的岗位，本轮未提交申请`)
                        : '寻找工作机会')
                    : intent.action === 'socialize' ? '社交活动'
                    : undefined
                    : undefined;
                if (intentActivity !== character.currentActivity) patch.currentActivity = intentActivity;
                if (intentActivity) {
                    const baseTimeline = (patch.activityTimeline as any) || currentTimeline;
                    patch.activityTimeline = appendIntentTimelineEntry(baseTimeline, {
                        characterId: update.characterId, worldHour: gameNow.gameTimeInHours,
                        activity: intentActivity, location: update.location || character.location,
                    });
                }
            } else if (update.activity !== character.currentActivity) {
                patch.currentActivity = update.activity;
            }
            const locationResolution = resolveNpcScheduleLocation({
                currentLocation: character.location, scheduledLocation: update.location,
                countries: useWorldStore.getState().countries,
            });
            if (locationResolution.shouldUpdateLocation && locationResolution.effectiveLocation) {
                patch.location = locationResolution.effectiveLocation;
            }
            const nextSpatialBinding = makeAdministrativeSpatialBinding(locationResolution.administrativeRef, character.spatialBinding);
            if (JSON.stringify(nextSpatialBinding) !== JSON.stringify(character.spatialBinding || null)) patch.spatialBinding = nextSpatialBinding;
            _internal_updateCharacter(character.characterId || character.name, patch, {
                commandType: 'world.npc-schedule', origin: 'world-scheduler',
                parameters: {
                    lod: update.lod, activity: update.activity, location: update.location || null,
                    timelinePolicyVersion: 1, timelineEntryCount: patch.activityTimeline?.entries.length || 0,
                    scheduleCatchUp: {
                        fromWorldHour: update.simulatedFrom,
                        toWorldHour: update.simulatedAt,
                        checkpointCount: update.checkpointCount,
                        coalescedCheckpointCount: update.coalescedCheckpointCount,
                        transitionCount: update.transitionCount,
                        omittedTransitionCount: update.omittedTransitionCount,
                        transitions: update.transitions,
                    },
                },
            });
            if (patch.activityTimeline || patch.spatialBinding) {
                const readback = useCharacterStore.getState().getAllCharacters().find(candidate => candidate.characterId === (character.characterId || character.name));
                if (!readback) throw new Error(`NPC 日程回读失败：角色 ${character.characterId || character.name} 不存在`);
                if (patch.activityTimeline) {
                    const expectedIds = patch.activityTimeline.entries.map(row => row.id);
                    const actualIds = new Set((readback.activityTimeline?.entries || []).map(row => row.id));
                    if (!expectedIds.every(id => actualIds.has(id))) throw new Error(`NPC 活动时间线回读失败：角色 ${character.characterId || character.name} 的活动记录未完整持久化`);
                }
                if (patch.spatialBinding && JSON.stringify(readback.spatialBinding) !== JSON.stringify(patch.spatialBinding)) {
                    throw new Error(`NPC 地点身份回读失败：角色 ${character.characterId || character.name} 的行政地点引用不一致`);
                }
            }
        }
        // Employer-side review is a bounded deterministic WorldTick action. It only
        // records a review and, when eligible, schedules an interview; it never
        // reserves an opening or creates membership/employment.
        const protagonistId = protagonist?.characterId || '';
        const employerReviewCandidates = allWorldFactions(useWorldStore.getState().countries)
            .flatMap((faction: Faction) => (faction.jobApplications || [])
                .filter((application: FactionJobApplication) => application.status === 'pending'
                    && (!application.employerReview || application.employerReview.verdict === 'deferred')
                    && application.characterId !== protagonistId)
                .map((application: FactionJobApplication) => ({ factionId: faction.id, applicationId: application.applicationId,
                    submittedAtHours: application.submittedAtHours, reviewState: application.employerReview?.verdict || 'new' })))
            .sort((a, b) => a.submittedAtHours - b.submittedAtHours
                || a.factionId.localeCompare(b.factionId) || a.applicationId.localeCompare(b.applicationId));
        const freshEmployerReviews = employerReviewCandidates.filter(row => row.reviewState === 'new');
        const deferredEmployerReviews = employerReviewCandidates.filter(row => row.reviewState === 'deferred');
        // Rotate deferred retries by world day so unchanged old applications cannot
        // monopolize the bounded review budget or starve newer applications.
        const deferredRotation = deferredEmployerReviews.length
            ? Math.floor(gameNow.gameTimeInHours / 24) % deferredEmployerReviews.length : 0;
        const rotatedDeferredReviews = [...deferredEmployerReviews.slice(deferredRotation), ...deferredEmployerReviews.slice(0, deferredRotation)];
        const pendingEmployerReviews = [...freshEmployerReviews, ...rotatedDeferredReviews];
        let employerReviewsProcessed = 0;
        for (const application of pendingEmployerReviews) {
            if (employerReviewsProcessed >= NPC_JOB_EMPLOYER_REVIEW_RULESET_V1.maxReviewsPerWorldTick) break;
            employerReviewsProcessed += 1;
            await reviewNpcJobApplicationDuringWorldTick({
                factionId: application.factionId, applicationId: application.applicationId,
            });
        }
        // A scheduled work shift becomes an authoritative attendance fact only after
        // the scheduler has projected the actor's location and the work contract is
        // revalidated. Attendance is deliberately not production or wage settlement.
        const workCandidates = useCharacterStore.getState().getAllCharacters()
            .filter(character => character.characterId && character.lifeStatus === 'alive'
                && character.characterId !== (protagonist?.characterId || ''))
            .map(character => ({ character, contract: resolveNpcWorkShiftContract(character, gameNow.gameTimeInHours) }))
            .filter((row): row is { character: Character; contract: NonNullable<ReturnType<typeof resolveNpcWorkShiftContract>> } => !!row.contract)
            .sort((a, b) => a.contract.shiftStartWorldHours - b.contract.shiftStartWorldHours
                || a.contract.actorCharacterId.localeCompare(b.contract.actorCharacterId));
        const admittedWorkCandidates = selectNpcWorkShiftCandidates(workCandidates, gameNow.gameTimeInHours);
        for (const row of admittedWorkCandidates) {
            await executeNpcWorkShiftDuringWorldTick({ characterId: row.contract.actorCharacterId,
                contract: row.contract, worldTimeHours: gameNow.gameTimeInHours });
        }
        // A bounded social encounter is executed only for an NPC whose current
        // deterministic intent is socialize. It requires two living NPCs with
        // uniquely resolved co-location; no dialogue, affinity gain or relationship
        // label is fabricated by this first-batch action.
        const socialNow = useGameStore.getState().gameTimeInHours;
        const socialCharacters = useCharacterStore.getState().getAllCharacters()
            .filter(character => character.characterId && character.lifeStatus === 'alive'
                && character.characterId !== (protagonist?.characterId || '')
                && character.npcAgent?.currentIntent?.action === 'socialize'
                && socialNow >= character.npcAgent.currentIntent.decidedAtHours
                && socialNow - character.npcAgent.currentIntent.decidedAtHours < 6
                && character.combatSession?.status !== 'active'
                && !resolveNpcWorkShiftContract(character, socialNow))
            .sort((a, b) => String(a.characterId).localeCompare(String(b.characterId)));
        let socialActions = 0;
        const socialDay = Math.floor(socialNow / 24);
        for (const actor of socialCharacters) {
            if (socialActions >= NPC_SOCIAL_RULESET_V1.maxActionsPerTick) break;
            const candidate = resolveNpcSocialEncounterCandidate({
                actor, candidates: useCharacterStore.getState().getAllCharacters().filter(target =>
                    target.combatSession?.status !== 'active' && !resolveNpcWorkShiftContract(target, socialNow)),
                countries: useWorldStore.getState().countries,
                protagonistId: useCharacterStore.getState().protagonistId,
                worldTimeHours: socialNow,
            });
            if (!candidate || candidate.worldDay !== socialDay) continue;
            await executeNpcSocialEncounterDuringWorldTick({ actorCharacterId: candidate.actorCharacterId,
                targetCharacterId: candidate.targetCharacterId, worldTimeHours: socialNow });
            socialActions += 1;
        }
    } catch (schedulerError) {
        // Scheduler errors abort the transaction rather than silently corrupting the world.
        throw schedulerError;
    }

    // 3. Process world events only if at least a full day has passed
    const daysToAdvance = Math.floor(hoursToAdvance / 24);
    
    // **引擎接入**: 调用“天道中枢”计算被动好感度漂移
    if (daysToAdvance > 0) {
        const beforePassiveDrift = useCharacterStore.getState().getAllCharacters();
        interactionEngine.applyPassiveAffinityDrift(beforePassiveDrift.filter(character => character.lifeStatus !== 'deceased'), daysToAdvance);
        await synchronizeChangedAffinityEdgesFromCharacters(beforePassiveDrift);
    }

    const shouldEmitNarrativeWorldEvents = options.emitNarrativeWorldEvents ?? (daysToAdvance > 0);
    if (shouldEmitNarrativeWorldEvents) {
        const { storyHistory } = useGameStore.getState();
        const { aiConfig } = useSettingsStore.getState();
        const turn = storyHistory.length;
        
        _setLoading(true, '世界正在运转...');
        const eventDescriptions = await aiService.generateWorldEvents(
            storyHistory.map(s => s.story).join('\n\n'),
            useCharacterStore.getState().getProtagonist()!,
            useCharacterStore.getState().getFollowedNPCs(),
            aiConfig
        );
        if (eventDescriptions.length > 0) {
            // 系统自动大事记以「传闻」入库，需玩家确认才改世界
            for (const desc of eventDescriptions) {
                await useWorldStore.getState().addRumorEvent(turn, desc);
            }
        }

        if (turn > 0 && turn % 5 === 0) {
            _setLoading(true, '神谕正在低语...');
            const { goals, rumors } = await aiService.generateGoalsAndRumors(
                storyHistory.map(s => s.story).join('\n\n'),
                useCharacterStore.getState().getProtagonist()!,
                useWorldStore.getState().worldEvents,
                aiConfig
            );
            useJournalStore.getState().setGoalsAndRumors(goals, rumors);
        }
    }
    
    // 4. Preserve the existing monthly followed-NPC refresh.
    await _internal_checkAndTriggerMonthlyNpcUpdate();
    // 5. Persist annual/decade activity summaries and bounded annual profile consolidation.
    await _internal_checkAndTriggerAnnualCharacterProfileUpdate();
    // 6. Process only typed runtime signals/tasks inside this same world.advance
    // transaction. Legacy narrative WorldEvent entries remain separate rumors/facts.
    const tickEndHours = useGameStore.getState().gameTimeInHours;
    const summary = useWorldStore.getState()._internal_processWorldTickRuntime({
        tickId, fromWorldHours: worldTimeBeforeAdvance, toWorldHours: tickEndHours,
    });
    const withInsight = await executeReadyNpcInsightTasks(summary, tickEndHours);
    const withBookStudy = await executeReadyNpcBookStudyTasks(withInsight, tickEndHours);
    return executeReadyNpcPracticeTasks(withBookStudy, tickEndHours, hoursToAdvance);
}

async function executeReadyNpcInsightTasks(
    initialSummary: WorldTickProcessSummary,
    worldTimeHours: number,
): Promise<WorldTickProcessSummary> {
    const summary: WorldTickProcessSummary = {
        ...initialSummary,
        processedTaskIds: [...initialSummary.processedTaskIds],
        executedTaskIds: [...initialSummary.executedTaskIds],
        blockedTaskIds: [...initialSummary.blockedTaskIds],
        unhandledTaskIds: [...initialSummary.unhandledTaskIds],
        eventIds: [...initialSummary.eventIds],
    };
    const remainingBudget = Math.max(0, 32 - summary.processedTaskIds.length);
    const readyInsightIds = summary.readyTaskIds.filter(taskId => {
        const task = useWorldStore.getState().worldTickRuntime.tasks.find(row => row.taskId === taskId);
        return task?.taskType === NPC_INSIGHT_TASK_TYPE && task.status === 'READY';
    }).slice(0, Math.min(NPC_INSIGHT_RULESET_V1.maxActionsPerTick, remainingBudget));
    for (const taskId of readyInsightIds) {
        const task = useWorldStore.getState().worldTickRuntime.tasks.find(row => row.taskId === taskId);
        if (!task || task.status !== 'READY' || task.taskType !== NPC_INSIGHT_TASK_TYPE) continue;
        const actors = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === task.actorId);
        const validation = actors.length === 1
            ? validateNpcInsightGoalContract(actors[0], task.payload, worldTimeHours)
            : { ok: false as const, state: actors.length === 0 ? 'UNKNOWN' as const : 'CONFLICT' as const,
                reason: actors.length === 0 ? 'NPC_INSIGHT_ACTOR_UNKNOWN' : 'NPC_INSIGHT_ACTOR_IDENTITY_DUPLICATE' };
        if (!validation.ok || task.actorId !== (task.payload as Record<string, unknown>).actorCharacterId) {
            useWorldStore.getState()._internal_transitionReadyWorldTask({
                taskId, action: 'block', atWorldHours: worldTimeHours,
                errorCode: validation.ok ? 'CONFLICT:NPC_INSIGHT_ACTOR_CONTRACT_MISMATCH' : `${validation.state}:${validation.reason}`,
            });
            summary.processedTaskIds = [...new Set([...summary.processedTaskIds, taskId])];
            summary.blockedTaskIds = [...new Set([...summary.blockedTaskIds, taskId])];
            summary.unhandledTaskIds = summary.unhandledTaskIds.filter(id => id !== taskId);
            continue;
        }
        useWorldStore.getState()._internal_transitionReadyWorldTask({ taskId, action: 'start', atWorldHours: worldTimeHours });
        const execution = await executeNpcInsightDuringWorldTick({
            characterId: task.actorId, taskId, contract: validation.contract, worldTimeHours,
        });
        const completed = useWorldStore.getState()._internal_transitionReadyWorldTask({
            taskId, action: 'complete', atWorldHours: worldTimeHours, domainEventId: execution.domainEventId,
            resultPayload: {
                actorCharacterId: task.actorId, abilityId: execution.ability.id,
                category: execution.ability.category, subCategory: execution.ability.subCategory,
                tier: execution.ability.tier, qualityTier: execution.ability.qualityTier,
                source: execution.ability.source, learningSourceId: execution.learningSourceId,
                cultivationEP: execution.cultivationEP, spiritEP: execution.spiritEP, enlightenmentEP: execution.enlightenmentEP,
            },
        });
        summary.processedTaskIds = [...new Set([...summary.processedTaskIds, taskId])];
        summary.executedTaskIds = [...new Set([...summary.executedTaskIds, taskId])];
        summary.unhandledTaskIds = summary.unhandledTaskIds.filter(id => id !== taskId);
        if (completed.event) summary.eventIds = [...new Set([...summary.eventIds, completed.event.eventId])];
    }
    summary.eventSequence = useWorldStore.getState().worldTickRuntime.nextEventSequence - 1;
    summary.resultClass = summary.deferredTaskIds.length > 0 ? 'PARTIAL_BUDGET'
        : summary.unhandledTaskIds.length > 0 ? 'READY_PENDING_EXECUTOR'
        : summary.executedTaskIds.length > 0 ? 'SIGNALS_PUBLISHED' : 'NOOP';
    return summary;
}

async function executeReadyNpcBookStudyTasks(
    initialSummary: WorldTickProcessSummary,
    worldTimeHours: number,
): Promise<WorldTickProcessSummary> {
    const summary: WorldTickProcessSummary = {
        ...initialSummary,
        processedTaskIds: [...initialSummary.processedTaskIds],
        executedTaskIds: [...initialSummary.executedTaskIds],
        blockedTaskIds: [...initialSummary.blockedTaskIds],
        unhandledTaskIds: [...initialSummary.unhandledTaskIds],
        eventIds: [...initialSummary.eventIds],
    };
    const remainingBudget = Math.max(0, 32 - summary.processedTaskIds.length);
    const readyIds = summary.readyTaskIds.filter(taskId => {
        const task = useWorldStore.getState().worldTickRuntime.tasks.find(row => row.taskId === taskId);
        return task?.taskType === NPC_BOOK_STUDY_TASK_TYPE && task.status === 'READY';
    }).slice(0, Math.min(NPC_BOOK_STUDY_RULESET_V1.maxActionsPerTick, remainingBudget));
    for (const taskId of readyIds) {
        const task = useWorldStore.getState().worldTickRuntime.tasks.find(row => row.taskId === taskId);
        if (!task || task.status !== 'READY' || task.taskType !== NPC_BOOK_STUDY_TASK_TYPE) continue;
        const actors = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === task.actorId);
        const actor = actors.length === 1 ? actors[0] : undefined;
        const validation = actors.length === 1
            ? validateNpcBookStudyGoalContract(actor, task.payload, getNpcOwnedBookInstances(actor!), worldTimeHours)
            : { ok: false as const, state: actors.length === 0 ? 'UNKNOWN' as const : 'CONFLICT' as const,
                reason: actors.length === 0 ? 'NPC_BOOK_STUDY_ACTOR_UNKNOWN' : 'NPC_BOOK_STUDY_ACTOR_IDENTITY_DUPLICATE' };
        if (!validation.ok && validation.state === 'UNKNOWN') {
            // UNKNOWN is not FALSE: preserve the READY task and its evidence so a
            // later tick can retry when authoritative actor evidence becomes available.
            summary.unhandledTaskIds = [...new Set([...summary.unhandledTaskIds, taskId])];
            continue;
        }
        if (!validation.ok || task.actorId !== (task.payload as Record<string, unknown>).actorCharacterId) {
            const reason = validation.ok ? 'NPC_BOOK_STUDY_ACTOR_CONTRACT_MISMATCH' : validation.reason;
            const verdict = validation.ok ? 'CONFLICT' : validation.state;
            const errorCode = `${verdict}_${reason}`.replace(/[^A-Z0-9_]/g, '_').slice(0, 96);
            useWorldStore.getState()._internal_transitionReadyWorldTask({ taskId, action: 'block', atWorldHours: worldTimeHours, errorCode });
            summary.processedTaskIds = [...new Set([...summary.processedTaskIds, taskId])];
            summary.blockedTaskIds = [...new Set([...summary.blockedTaskIds, taskId])];
            summary.unhandledTaskIds = summary.unhandledTaskIds.filter(id => id !== taskId);
            continue;
        }
        useWorldStore.getState()._internal_transitionReadyWorldTask({ taskId, action: 'start', atWorldHours: worldTimeHours });
        const execution = await executeNpcBookStudyDuringWorldTick({
            characterId: task.actorId, taskId, contract: validation.contract, worldTimeHours,
        });
        const completed = useWorldStore.getState()._internal_transitionReadyWorldTask({
            taskId, action: 'complete', atWorldHours: worldTimeHours, domainEventId: execution.domainEventId,
            resultPayload: {
                actorCharacterId: task.actorId, bookId: execution.bookId, abilityId: execution.ability.id,
                category: execution.ability.category, subCategory: execution.ability.subCategory,
                tier: execution.ability.tier, qualityTier: execution.ability.qualityTier,
                learningSourceId: execution.learningSourceId, source: execution.ability.source,
                cultivationEP: execution.cultivationEP, spiritEP: execution.spiritEP, enlightenmentEP: execution.enlightenmentEP,
            },
        });
        summary.processedTaskIds = [...new Set([...summary.processedTaskIds, taskId])];
        summary.executedTaskIds = [...new Set([...summary.executedTaskIds, taskId])];
        summary.unhandledTaskIds = summary.unhandledTaskIds.filter(id => id !== taskId);
        if (completed.event) summary.eventIds = [...new Set([...summary.eventIds, completed.event.eventId])];
    }
    summary.eventSequence = useWorldStore.getState().worldTickRuntime.nextEventSequence - 1;
    summary.resultClass = summary.deferredTaskIds.length > 0 ? 'PARTIAL_BUDGET'
        : summary.unhandledTaskIds.length > 0 ? 'READY_PENDING_EXECUTOR'
        : summary.executedTaskIds.length > 0 ? 'SIGNALS_PUBLISHED' : 'NOOP';
    return summary;
}

async function executeReadyNpcPracticeTasks(
    initialSummary: WorldTickProcessSummary,
    worldTimeHours: number,
    tickIntervalHours: number,
): Promise<WorldTickProcessSummary> {
    const summary: WorldTickProcessSummary = {
        ...initialSummary,
        processedTaskIds: [...initialSummary.processedTaskIds],
        executedTaskIds: [...initialSummary.executedTaskIds],
        blockedTaskIds: [...initialSummary.blockedTaskIds],
        unhandledTaskIds: [...initialSummary.unhandledTaskIds],
        eventIds: [...initialSummary.eventIds],
    };
    const processedPracticeIds = new Set(summary.processedTaskIds.filter(taskId =>
        useWorldStore.getState().worldTickRuntime.tasks.some(row => row.taskId === taskId && row.taskType === NPC_PRACTICE_TASK_TYPE)));
    const nonPracticeProcessedCount = summary.processedTaskIds.length - processedPracticeIds.size;
    const remainingTaskBudget = Math.max(0, NPC_PRACTICE_RULESET_V1.maxActionsPerTick - nonPracticeProcessedCount);
    const readyPracticeIds = summary.readyTaskIds.filter(taskId => {
        const task = useWorldStore.getState().worldTickRuntime.tasks.find(row => row.taskId === taskId);
        return task?.taskType === NPC_PRACTICE_TASK_TYPE && task.status === 'READY';
    }).slice(0, remainingTaskBudget);
    for (const taskId of readyPracticeIds) {
        if (tickIntervalHours < NPC_PRACTICE_RULESET_V1.practiceHoursPerAction) break;
        const task = useWorldStore.getState().worldTickRuntime.tasks.find(row => row.taskId === taskId);
        if (!task || task.status !== 'READY' || task.taskType !== NPC_PRACTICE_TASK_TYPE) continue;
        const actors = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === task.actorId);
        const actor = actors.length === 1 ? actors[0] : undefined;
        const validation = validateNpcPracticeGoalContract(actor, task.payload, worldTimeHours);
        if (!validation.ok || task.actorId !== (task.payload as Record<string, unknown>).actorCharacterId) {
            useWorldStore.getState()._internal_transitionReadyWorldTask({
                taskId, action: 'block', atWorldHours: worldTimeHours,
                errorCode: validation.ok ? 'NPC_PRACTICE_ACTOR_CONTRACT_MISMATCH' : validation.reason,
            });
            summary.processedTaskIds = [...new Set([...summary.processedTaskIds, taskId])];
            summary.blockedTaskIds = [...new Set([...summary.blockedTaskIds, taskId])];
            summary.unhandledTaskIds = summary.unhandledTaskIds.filter(id => id !== taskId);
            continue;
        }
        useWorldStore.getState()._internal_transitionReadyWorldTask({ taskId, action: 'start', atWorldHours: worldTimeHours });
        const execution = await executeNpcPracticeDuringWorldTick({
            characterId: task.actorId, taskId, contract: validation.contract, worldTimeHours,
        });
        const completed = useWorldStore.getState()._internal_transitionReadyWorldTask({
            taskId, action: 'complete', atWorldHours: worldTimeHours, domainEventId: execution.domainEventId,
            resultPayload: {
                actorCharacterId: task.actorId, abilityId: execution.ability.id,
                slot: execution.resultContract.slot, tierAfter: execution.ability.tier,
                proficiencyAfter: execution.ability.proficiency,
                cultivationEPBefore: execution.resultContract.cultivationEPBefore,
                cultivationEPAfter: execution.resultContract.cultivationEPAfter,
                spiritEPBefore: execution.resultContract.spiritEPBefore,
                spiritEPAfter: execution.resultContract.spiritEPAfter,
            },
        });
        summary.processedTaskIds = [...new Set([...summary.processedTaskIds, taskId])];
        summary.executedTaskIds = [...new Set([...summary.executedTaskIds, taskId])];
        summary.unhandledTaskIds = summary.unhandledTaskIds.filter(id => id !== taskId);
        if (completed.event) summary.eventIds = [...new Set([...summary.eventIds, completed.event.eventId])];
    }
    summary.eventSequence = useWorldStore.getState().worldTickRuntime.nextEventSequence - 1;
    summary.resultClass = summary.deferredTaskIds.length > 0 ? 'PARTIAL_BUDGET'
        : summary.unhandledTaskIds.length > 0 ? 'READY_PENDING_EXECUTOR'
        : summary.executedTaskIds.length > 0 ? 'SIGNALS_PUBLISHED' : 'NOOP';
    return summary;
}

/**
 * Global time is one canonical command. Aging, salary, passive income, schedules,
 * affinity drift and world-event updates all join this single rollback snapshot.
 */
export async function advanceTimeAndWorld(hoursToAdvance: number, options: { commandId?: string; emitNarrativeWorldEvents?: boolean; dualCultivationScene?: { segmentId: string; plan: DualCultivationScenePlan } } = {}): Promise<void> {
    if (!Number.isFinite(hoursToAdvance) || hoursToAdvance < 0 || hoursToAdvance > 24 * 365 * 10) {
        throw new Error('游戏时间推进必须是有限的非负数值，且单次不能超过十年');
    }
    if (hoursToAdvance === 0) return;
    const game = useGameStore.getState();
    const fromHours = game.gameTimeInHours;
    const worldVersion = game.worldVersion || 0;
    const protagonist = useCharacterStore.getState().getProtagonist();
    if (options.dualCultivationScene
        && (options.dualCultivationScene.plan.durationHours !== hoursToAdvance
            || !options.dualCultivationScene.segmentId)) {
        throw new Error('DUAL_CULTIVATION_SETTLEMENT_DURATION_OR_SEGMENT_MISMATCH');
    }
    const commandId = options.dualCultivationScene
        ? `world.advance:dual-cultivation:${options.dualCultivationScene.segmentId}`
        : options.commandId || `world.advance:${worldVersion}:${fromHours}:${hoursToAdvance}`;
    const tickId = commandId;
    const tickStartedAtReal = Date.now();
    let tickRuntimeSummary: WorldTickProcessSummary | null = null;
    let dualCultivationSettlement: Awaited<ReturnType<typeof settleCommittedDualCultivationScene>> | null = null;
    await executeAuthoritativeMutation({
        mode: 'story', commandType: 'world.advance',
        actorId: protagonist?.characterId || 'system', commandId,
        origin: 'world-clock:advance-and-simulate',
        parameters: {
            fromHours, elapsedHours: hoursToAdvance, worldVersion, tickId, tickStartedAtReal,
            ...(options.emitNarrativeWorldEvents !== undefined ? { emitNarrativeWorldEvents: options.emitNarrativeWorldEvents } : {}),
            ...(options.dualCultivationScene ? {
                dualCultivationSceneSegmentId: options.dualCultivationScene.segmentId,
                dualCultivationRulesetId: options.dualCultivationScene.plan.rulesetId,
                dualCultivationParticipantIds: [options.dualCultivationScene.plan.protagonist.characterId,
                    ...options.dualCultivationScene.plan.participants.map(row => row.characterId)],
            } : {}),
        },
        beforeExecute: async () => {
            tickRuntimeSummary = await advanceTimeAndWorldCore(hoursToAdvance, tickId, {
                emitNarrativeWorldEvents: options.emitNarrativeWorldEvents,
            });
            if (options.dualCultivationScene) {
                dualCultivationSettlement = await settleCommittedDualCultivationScene(
                    options.dualCultivationScene.segmentId, options.dualCultivationScene.plan,
                );
            }
        },
        mutate: () => {
            if (!tickRuntimeSummary) throw new Error('WORLD_TICK_RUNTIME_SUMMARY_MISSING');
            return {
                fromHours, toHours: useGameStore.getState().gameTimeInHours, tickId,
                tickCompletedAtReal: Date.now(), tickRuntime: buildWorldTickJournalSummary(tickRuntimeSummary, useWorldStore.getState().worldTickRuntime),
                ...(dualCultivationSettlement ? { dualCultivationSettlement } : {}),
            };
        },
    });
}

/** Rest is a neutral time-passage action only; it has no hunger, fatigue, stamina or recovery effects. */
export async function restCharacter(characterId: string, hours: number, requestId?: string): Promise<void> {
    if (!characterId.trim() || !Number.isFinite(hours) || hours <= 0 || hours > 24) throw new Error('NPC_REST_REQUEST_INVALID');
    const targets = useCharacterStore.getState().getAllCharacters().filter(row => row.characterId === characterId);
    if (targets.length !== 1 || targets[0].lifeStatus === 'deceased') throw new Error('NPC_REST_ACTOR_INVALID');
    const fromHours = useGameStore.getState().gameTimeInHours;
    await advanceTimeAndWorld(hours, { commandId: requestId || `character.rest:${characterId}:${fromHours}:${hours}` });
}

/**
 * Run a derived post-commit game projection behind its own hidden rollback point.
 * A failure here can restore only this projection; the accepted narrative snapshot
 * remains committed and remains the single user-visible Undo entry.
 */
async function runPostCommitInternalProjection(
    mode: 'story' | 'interaction',
    label: string,
    projection: () => Promise<void> | void,
): Promise<void> {
    let projectionTransactionId: string | null = null;
    try {
        projectionTransactionId = await beginTurnTransaction(mode, {
            allowWhileLoading: true,
            internalCheckpoint: true,
        });
        await projection();
        await commitTurnTransaction(projectionTransactionId);
        await discardCommittedTurnSnapshot(projectionTransactionId);
        projectionTransactionId = null;
    } catch (error) {
        if (projectionTransactionId) {
            try {
                await rollbackTurnTransaction(projectionTransactionId);
            } catch (rollbackError) {
                console.error(`${label}失败，且内部恢复点回滚未完成`, rollbackError);
                useGameStore.getState()._setError(
                    `场景文本已保存；${label}失败且恢复点仍被保留：${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`,
                );
                return;
            }
        }
        console.error(`场景文本已提交；独立${label}失败`, error);
        useGameStore.getState()._setError(
            `场景文本已保存；${label}失败，未撤销已生成场景：${error instanceof Error ? error.message : String(error)}`,
        );
    }
}

/** Social affinity and relation-graph projection is independent of text generation. */
async function applyNarrativeRelationshipChanges(segment: Pick<StorySegment, 'story' | 'relationshipChanges'>): Promise<number> {
    const characters = useCharacterStore.getState().getAllCharacters();
    const candidates = validateRelationshipProposals(
        segment.relationshipChanges,
        segment.story || '',
        characters.map(character => character.name),
    );
    let applied = 0;
    for (const originalBatch of groupRelationshipProposalsByPair(candidates)) {
        const current = useCharacterStore.getState().getAllCharacters();
        // A pair may have changed while a prior candidate transaction awaited.
        // Revalidate endpoint uniqueness and exact narrative evidence immediately
        // before planning this pair's single authoritative write.
        const liveProposals = validateRelationshipProposals(
            originalBatch,
            segment.story || '',
            current.map(character => character.name),
        );
        if (liveProposals.length !== originalBatch.length) continue;
        const liveBatch = groupRelationshipProposalsByPair(liveProposals)[0];
        if (!liveBatch) continue;
        const source = current.find(character => character.name === liveBatch[0].source);
        const target = current.find(character => character.name === liveBatch[0].target);
        if (!source || !target || source.characterId === target.characterId) continue;
        const existingTypes = collectCurrentRelationshipPairTypes(source.name, target.name);
        // Same-pair candidates are capacity-checked together; never apply the
        // first N labels and silently skip the remainder of an oversized batch.
        const plan = buildRelationshipProposalWritePlan(liveBatch, existingTypes);
        if (!plan || !plan.newProposals.length) continue;
        if (plan.exceedsTypeLimit) {
            console.warn('[relationship-candidate] story pair batch exceeds the 32-label limit; no labels were applied', {
                source: plan.source, target: plan.target,
                existingTypeCount: existingTypes.length, proposedTypeCount: plan.newProposals.length,
            });
            continue;
        }
        const marriageConflict = plan.nextTypes.some(isMarriageRelationshipType)
            ? getMarriageExclusivityError(source, target, current, Object.values(useRelationStore.getState().edges))
            : null;
        const policyPlan = filterRelationshipProposalBatchForMarriageConflict(
            plan.newProposals, existingTypes, !!marriageConflict,
        );
        if (policyPlan.rejectedMarriageTypes.length) {
            console.warn('[relationship-candidate] conflicting story marriage labels rejected without changing unrelated policy scope', {
                source: plan.source, target: plan.target, types: policyPlan.rejectedMarriageTypes, reason: marriageConflict,
            });
        }
        if (policyPlan.rejectAllForExistingMarriageConflict || !policyPlan.acceptedProposals.length) continue;
        const acceptedPlan = buildRelationshipProposalWritePlan(policyPlan.acceptedProposals, existingTypes);
        if (!acceptedPlan || acceptedPlan.exceedsTypeLimit || !acceptedPlan.newProposals.length) continue;
        try {
            await syncRelationshipPair(acceptedPlan.source, acceptedPlan.target, acceptedPlan.nextTypes, acceptedPlan.details);
            applied += acceptedPlan.newProposals.length;
        } catch (error) {
            // A nested parent has no pair-local savepoint. A failure after any
            // projection write must abort the parent so its snapshot restores all stores.
            if (mustAbortParentForRelationshipPairFailure(error, hasActiveTurnTransaction())) throw error;
            // The authoritative writer rechecks policy and transaction version inside
            // the mutation; a race/conflict rejects this pair batch fail-closed.
            console.warn('[relationship-candidate] story proposal batch rejected', {
                source: acceptedPlan.source, target: acceptedPlan.target, types: acceptedPlan.newProposals.map(item => item.type),
                reason: error instanceof Error ? error.message : String(error),
            });
        }
    }
    return applied;
}

async function projectCommittedNarrativeRelationships(
    outcome: NarrativeActionOutcome,
    mode: 'story' | 'interaction',
): Promise<void> {
    await runPostCommitInternalProjection(mode, '人物好感与关系同步', async () => {
        const segment = useGameStore.getState().storyHistory.find(item => item.id === outcome.segmentId);
        if (!segment) throw new Error('已提交场景段落不存在，拒绝对错误段落更新人物关系。');
        const beforeAffinityProjection = useCharacterStore.getState().getAllCharacters();
        interactionEngine.updateAffinitiesFromStory(
            segment,
            beforeAffinityProjection,
            mode === 'interaction' ? 'erotic' : 'story',
        );
        if (mode === 'story' && !segment.isInteractionSegment) {
            await applyNarrativeRelationshipChanges(segment);
        }
        await synchronizeChangedAffinityEdgesFromCharacters(beforeAffinityProjection);
    });
}

/** World clock and simulation can fail without rolling back the accepted scene. */
async function advanceWorldAfterCommittedNarrative(
    hoursToAdvance: number,
    mode: 'story' | 'interaction',
    segmentId: string,
): Promise<void> {
    if (hoursToAdvance === 0) return;
    await runPostCommitInternalProjection(mode, '本轮世界时间推进', async () => {
        const segment = useGameStore.getState().storyHistory.find(item => item.id === segmentId);
        if (!segment) throw new Error('世界时间推进找不到已提交场景，拒绝执行。');
        const sceneSnapshot = segment.dualCultivationScene;
        if (sceneSnapshot) {
            if (sceneSnapshot.durationHours !== hoursToAdvance || sceneSnapshot.schemaVersion !== 1) {
                throw new Error('双修场景归档时长/版本与本轮世界推进不匹配。');
            }
            await advanceTimeAndWorld(hoursToAdvance, {
                dualCultivationScene: {
                    segmentId,
                    plan: {
                        rulesetId: sceneSnapshot.rulesetId as DualCultivationScenePlan['rulesetId'],
                        durationHours: sceneSnapshot.durationHours,
                        femaleAverageCharm: sceneSnapshot.femaleAverageCharm,
                        protagonistCharm: sceneSnapshot.protagonistCharm,
                        protagonist: sceneSnapshot.protagonist,
                        participants: sceneSnapshot.participants,
                    },
                },
            });
        } else {
            await advanceTimeAndWorld(hoursToAdvance);
        }
    });
}

/**
 * **引擎接入**: “创世熔炉”的后台锻造流程
 * @param npcName 新NPC的姓名
 * @param npcGender 新NPC的性别
 */
async function _fleshOutNpcDetails(npcName: string, npcGender: string) {
    const { _setLoading, _setError } = useGameStore.getState();
    const managesTransaction = !hasActiveTurnTransaction();
    const managesLoading = managesTransaction;
    let transactionId: string | null = null;
    try {
        // Standalone callers get a snapshot before UI loading changes. During
        // world initialization, narrative turns, cruises and chronicle edits,
        // the caller already owns the transaction and this helper joins it.
        if (managesTransaction) {
            transactionId = await beginTurnTransaction('story');
            _setLoading(true, `正在根据剧情生成角色 ${npcName}...`);
        }

        const characterStore = useCharacterStore.getState();
        const existing = characterStore.getAllCharacters().find(c => c.name === npcName);
        if (!existing) throw new Error(`NPC ${npcName} 尚未建立人物实体，拒绝写入补全资料。`);
        const fullStory = useGameStore.getState().storyHistory.map(s => s.story).join('\n\n');

        // A complete template identity is authoritative. Only normalize a
        // legacy gender spelling; never allow AI to alter the character's sex.
        if (existing.description && existing.description.length > 40 && existing.height && existing.age > 0
            && existing.personalityTraitsText && existing.combatStats?.cultivationLevel?.name) {
            const canonical = canonicalizeGender(existing.gender || npcGender);
            if (existing.gender !== canonical) {
                await updateCharacterAuthoritatively(npcName, { gender: canonical }, 'npc:normalize-gender', existing.entityVersion || 0);
            }
            if (transactionId) {
                await commitTurnTransaction(transactionId);
                transactionId = null;
            }
            return;
        }

        const resolvedGender = canonicalizeGender(
            existing.gender || npcGender || inferGenderFromText(npcName, fullStory)
        );
        let forgedCharacter: Partial<Character>;
        let generatedRelationshipCandidates: NonNullable<import('./blueprints').CharacterSpark['relationshipCandidates']> = [];
        try {
            const forgedResult = await genesisEngine.forgeCharacterWithRelationshipCandidates(npcName, resolvedGender, {
                fullStory,
                existingNames: characterStore.getAllCharacters().map(c => c.name),
            });
            forgedCharacter = forgedResult.character;
            generatedRelationshipCandidates = forgedResult.relationshipCandidates;
        } catch (generationError) {
            // Model generation remains advisory. Keep the valid placeholder and
            // report the generation failure without corrupting the parent turn.
            const message = generationError instanceof Error ? generationError.message : `为 ${npcName} 生成详细信息失败。`;
            _setError(message);
            if (transactionId) {
                await commitTurnTransaction(transactionId);
                transactionId = null;
            }
            return;
        }
        assertGeneratedWorldPayload(forgedCharacter, `NPC ${npcName} 生成资料提交前`);

        const latest = useCharacterStore.getState().getAllCharacters().find(c => (c.characterId || c.name) === (existing.characterId || existing.name));
        if (!latest || latest.name !== npcName || (latest.entityVersion || 0) !== (existing.entityVersion || 0)) {
            throw new Error(`NPC ${npcName} 在资料生成期间身份或版本已变化，已拒绝过期资料。`);
        }
        const forgedForExistingIdentity = { ...forgedCharacter } as Partial<Character>;
        // A model response is never allowed to replace the stable entity ID or
        // version of an already-existing NPC. Genesis completion may refine the
        // still-unlocked initial profile, but never the mutable current summary.
        delete forgedForExistingIdentity.characterId;
        delete forgedForExistingIdentity.entityVersion;
        const existingProfileMemory = ensureCharacterProfileMemory(latest, useGameStore.getState().gameTimeInHours);
        const nextInitial = { ...existingProfileMemory.initial };
        if (!nextInitial.locked.description && typeof forgedCharacter.description === 'string' && forgedCharacter.description.trim()) nextInitial.description = forgedCharacter.description.trim();
        if (!nextInitial.locked.personalityTraitsText && typeof forgedCharacter.personalityTraitsText === 'string' && forgedCharacter.personalityTraitsText.trim()) nextInitial.personalityTraitsText = forgedCharacter.personalityTraitsText.trim();
        // Keep legacy projections aligned with the initial layer when a user has locked it.
        forgedForExistingIdentity.description = nextInitial.description;
        forgedForExistingIdentity.personalityTraitsText = nextInitial.personalityTraitsText;
        forgedForExistingIdentity.profileMemory = { ...existingProfileMemory, initial: nextInitial };
        const finalChar = useCharacterStore.getState().sanitizeAndCalculateStats(
            { ...forgedForExistingIdentity, name: npcName, gender: resolvedGender, characterId: latest.characterId, entityVersion: latest.entityVersion }, latest,
        );
        finalChar.name = npcName;
        finalChar.gender = resolvedGender;
        finalChar.characterId = latest.characterId;
        finalChar.entityVersion = latest.entityVersion;
        await updateCharacterAuthoritatively(npcName, finalChar, 'npc:genesis-details', existing.entityVersion || 0);
        if (generatedRelationshipCandidates.length) {
            await applyGeneratedRelationshipCandidatesForCharacter(npcName, generatedRelationshipCandidates, fullStory);
        }

        // The status card belongs to the same person and same transaction as
        // the NPC profile. It is not a separately committed mode/person model.
        const latestAfterProfile = useCharacterStore.getState().getAllCharacters().find(c => (c.characterId || c.name) === (existing.characterId || existing.name));
        if (!latestAfterProfile || latestAfterProfile.name !== npcName || latestAfterProfile.gender !== resolvedGender) {
            throw new Error(`NPC ${npcName} 的资料提交后身份状态不一致，已拒绝状态卡写入。`);
        }
        await executeAuthoritativeMutation({
            mode: 'story', commandType: 'character.update',
            actorId: useCharacterStore.getState().getProtagonist()?.characterId || 'system',
            targetId: latestAfterProfile.characterId || null,
            origin: 'npc:genesis-status-card',
            parameters: { characterId: latestAfterProfile.characterId || npcName, characterName: npcName, fields: ['eroticStatusCard'] },
            mutate: () => {
                const current = useCharacterStore.getState().getAllCharacters().find(c => (c.characterId || c.name) === (existing.characterId || existing.name));
                if (!current || current.name !== npcName || current.gender !== resolvedGender) {
                    throw new Error(`NPC ${npcName} 的身份在状态卡提交前发生变化。`);
                }
                const statusStore = useEroticStatusStore.getState();
                if (isFemaleSex(resolvedGender)) {
                    if (!statusStore.getCard(npcName)) {
                        statusStore.upsertCard(createEmptyEroticCard(npcName, {
                            appearance: buildCharacterBehaviorProfile(finalChar).description,
                            personality: buildCharacterBehaviorProfile(finalChar).personalityTraitsText,
                            identity: '',
                            desireValue: 15,
                        }));
                    }
                } else if (statusStore.getCard(npcName)) {
                    const nextCards = { ...statusStore.cards };
                    delete nextCards[npcName];
                    useEroticStatusStore.setState({ cards: nextCards });
                }
                return { characterId: current.characterId || current.name };
            },
        });

        if (transactionId) {
            await commitTurnTransaction(transactionId);
            transactionId = null;
        }
    } catch (error) {
        if (transactionId) {
            try { await rollbackTurnTransaction(transactionId); }
            catch (rollbackError) {
                throw new AggregateError([error, rollbackError], `NPC ${npcName} 资料更新失败且回滚未完成`);
            }
            transactionId = null;
        }
        // Authoritative write failures propagate to the parent turn so the
        // entire world/action snapshot is restored. Only AI generation failures
        // above remain non-fatal.
        throw error;
    } finally {
        if (managesLoading) _setLoading(false);
    }
}

async function _ensureCharacterExists(npcName: string, npcGender: string) {
    if (!npcName || npcName.trim() === '') return;
    const { getAllCharacters, sanitizeAndCalculateStats, _internal_addOrUpdateCharacter, _internal_updateCharacter } = useCharacterStore.getState();
    const story = useGameStore.getState().storyHistory.map(s => s.story).join('\n');
    const inferred = canonicalizeGender(npcGender || inferGenderFromText(npcName, story));
    const existing = getAllCharacters().find(c => c.name === npcName);

    if (existing) {
        // 场景再现：关注 + 性别归一；信息不全则补全
        const patch: any = {};
        if (!existing.isFollowed) patch.isFollowed = true;
        const canon = canonicalizeGender(existing.gender || inferred);
        if (existing.gender !== canon) patch.gender = canon;
        if (Object.keys(patch).length) _internal_updateCharacter(npcName, patch);
        const incomplete = !existing.description || existing.description.length < 20 || !existing.personalityTraitsText;
        if (incomplete) {
            await _fleshOutNpcDetails(npcName, canon);
        }
        return;
    }

    const placeholderNpc = sanitizeAndCalculateStats({
        name: npcName,
        gender: inferred,
        isFollowed: true,
    }, {});
    placeholderNpc.gender = inferred;
    _internal_addOrUpdateCharacter(placeholderNpc);
    await _fleshOutNpcDetails(npcName, inferred);
}

/**
 * 人物性别不是可编辑属性。旧调用统一拒绝，必须由 CharacterScreen 的
 * “删除旧人物并生成新人物”临时面板走 replaceCharacterWithGenderForm。
 */
export async function changeCharacterGender(_characterName: string, _nextGender: '男性' | '女性'): Promise<void> {
    throw new Error('人物性别不可直接修改。请使用“删除当前人物并生成新人物”的临时面板流程。');
}

/** 性别选择只执行“删除旧人物并生成新人”；允许新人物沿用显示姓名，但身份和资料必须全新。 */
export async function replaceCharacterWithGenderForm(
    oldName: string,
    form: { name: string; gender: '男性' | '女性'; summary: string; sceneInteraction?: string; rewriteScene?: boolean }
) {
    const currentCharacters = useCharacterStore.getState().getAllCharacters();
    const oldCharacter = currentCharacters.find(character => character.name === oldName);
    if (!oldCharacter) throw new Error('待替换的旧人物不存在。');
    // The old identity is being fully purged, so only its own CharacterId is excluded
    // from the preflight collision check. Other living/deceased identities remain reserved.
    const newName = assertUniqueCharacterDisplayName(currentCharacters, form.name, oldCharacter.characterId);
    const last = useGameStore.getState().storyHistory.slice(-1)[0];
    const inScene = !!(last?.story?.includes(oldName));
    // 严格先删除旧身份；无论后续新人生成是否成功，旧身份都不恢复。
    const removed = await characterLifecycle.purgeCharacterCompletely(oldName);
    if (!removed) throw new Error('旧人物删除未完成，已中止生成。');
    const created = await characterLifecycle.createCharacterFromTempForm({
        name: newName,
        gender: form.gender,
        summary: form.summary,
        sceneInteraction: form.sceneInteraction,
        rewriteCurrentScene: false,
    });
    if (created && inScene) {
        const remainingNames = useCharacterStore.getState().getAllCharacters().filter(character => character.name !== oldName && last?.story?.includes(character.name)).map(character => character.name);
        const prompt = `【系统场景重建】旧人物“${oldName}”已彻底删除。新人物“${newName}”（${form.gender}）是全新独立身份，不继承旧人物任何资料、关系、好感或状态卡。请重建当前场景，保留其他在场人物及其原有身份、关系和行为连续性，并让新人物按以下互动自然进入场景：${form.sceneInteraction?.trim() || '根据人物总述自然衔接'}。其他在场人物：${remainingNames.join('、') || '无' }。禁止旧人物再次出现。`;
        await processPlayerAction(prompt, false, { generateText: true, hoursToAdvance: 0, trackedGoal: null });
    }
    return created;
}


// ==================================
//  “天道”入口：游戏流程控制
// ==================================


/** Commit the mode-specific status-card projection through the shared transaction boundary. */
async function writeEroticStatusCardAuthoritatively(
    identity: string,
    characterName: string,
    card: Record<string, unknown>,
    origin: string,
): Promise<void> {
    const current = useCharacterStore.getState();
    const initial = current.getAllCharacters().find(character => (character.characterId || character.name) === identity);
    if (!initial || initial.name !== characterName || !isFemaleSex(initial.gender)) {
        throw new Error(`角色 ${characterName} 已变化，已拒绝过期状态卡写入。`);
    }
    assertFemaleContentPayload(card, `女性角色 ${characterName} 状态卡事务提交前校验`);
    await executeAuthoritativeMutation({
        mode: 'interaction', commandType: 'character.update',
        actorId: current.getProtagonist()?.characterId || 'system',
        targetId: initial.characterId || null,
        origin,
        parameters: { characterId: identity, characterName, fields: ['eroticStatusCard'] },
        mutate: () => {
            const latest = useCharacterStore.getState().getAllCharacters().find(character => (character.characterId || character.name) === identity);
            if (!latest || latest.name !== characterName || !isFemaleSex(latest.gender)) {
                throw new Error(`角色 ${characterName} 在状态卡提交前已变化，已拒绝过期写入。`);
            }
            assertFemaleContentPayload(card, `女性角色 ${characterName} 状态卡权威写入`);
            useEroticStatusStore.getState().upsertCard(card as any);
            return { characterId: identity };
        },
    });
}

/**
 * Status cards are a derived, female-NPC-only projection. Their AI refresh must
 * never be part of the narrative turn's commit/rollback path. Generate after the
 * story transaction commits, serialize per identity, and persist only while the
 * source scene is still the latest erotic scene.
 */
function isLatestEroticScene(segmentId: string): boolean {
    const latest = [...useGameStore.getState().storyHistory].reverse().find(segment => segment.isInteractionSegment);
    return latest?.id === segmentId;
}

async function waitForGameTurnIdle(): Promise<void> {
    while (isTurnTransactionActive() || useGameStore.getState().isLoading) {
        await new Promise<void>(resolve => setTimeout(resolve, 100));
    }
}

/**
 * TTS is a parallel presentation projection. Provider work starts without awaiting
 * it; the exact-segment audio patch waits until rollback-capable game transactions
 * are idle so an unrelated world rollback cannot erase a completed audioUrl.
 */
function schedulePostCommitEroticSpeech(outcome: NarrativeActionOutcome): void {
    if (!outcome.speechEligible) return;

    // This status is presentation-only: it is not persisted, snapshotted, or
    // included in the authoritative turn transaction.
    markSpeechGenerating(outcome.segmentId);
    const speechConfig = (useSettingsStore.getState().aiConfig as any).speechConfig;
    if (!speechConfig?.apiUrl?.trim() || !speechConfig?.apiKey?.trim() || !speechConfig?.model?.trim() || !speechConfig?.voice?.trim()) {
        const message = '语音生成未启动：语音 API 地址、密钥、模型 ID 或音色/reference_id 未完整配置。请在游戏设置中保存语音配置后重试。';
        markSpeechFailed(outcome.segmentId, message);
        useGameStore.getState()._setError(`${message} 情爱场景文本已独立保存。`);
        return;
    }

    void (async () => {
        try {
            const audioUrl = await generateSpeech(outcome.storyText, speechConfig);
            await waitForGameTurnIdle();
            let attached = false;
            useGameStore.setState(state => {
                const nextHistory = attachAudioToStorySegment(state.storyHistory, outcome.segmentId, audioUrl);
                attached = nextHistory !== state.storyHistory;
                return nextHistory === state.storyHistory ? state : { storyHistory: nextHistory };
            });
            if (attached) {
                clearSpeechGeneration(outcome.segmentId);
            } else {
                URL.revokeObjectURL(audioUrl);
                const message = '语音已生成，但对应剧情段落已不存在，未附加到其他段落。';
                markSpeechFailed(outcome.segmentId, message);
            }
        } catch (speechErr) {
            const message = speechErr instanceof Error ? speechErr.message : '未知语音错误';
            console.error('Post-commit speech projection failed; committed narrative is retained:', speechErr);
            markSpeechFailed(outcome.segmentId, message);
            useGameStore.getState()._setError(
                `语音生成失败：${message}；情爱场景文本已独立保存。`,
            );
        }
    })();
}


/**
 * Regenerate speech for an already committed erotic story segment.
 * This is a presentation-only media projection: it never invokes text generation,
 * creates a turn, or mutates authoritative world/character state. The current
 * speech configuration is read at click time so users can switch provider/model.
 */
const manualEroticSpeechInFlight = new Set<string>();

export async function regenerateEroticSpeechForSegment(segmentId: string): Promise<void> {
    if (!segmentId || manualEroticSpeechInFlight.has(segmentId)) return;

    const initialSegment = useGameStore.getState().storyHistory.find(
        segment => segment.id === segmentId && segment.isInteractionSegment,
    );
    if (!initialSegment) {
        useGameStore.getState()._setError('无法重新生成语音：找不到对应的情爱互动剧情段落。');
        return;
    }

    // Do not race the automatic post-commit generation already running for this segment.
    if (getSpeechGenerationSnapshot()[segmentId]?.status === 'generating') return;

    manualEroticSpeechInFlight.add(segmentId);
    const existingError = useGameStore.getState().error;
    if (typeof existingError === 'string' && (
        existingError.startsWith('语音生成失败：') ||
        existingError.startsWith('语音重新生成失败：') ||
        existingError.startsWith('语音生成未启动：')
    )) {
        useGameStore.getState().clearError();
    }
    markSpeechGenerating(segmentId);
    let generatedAudioUrl: string | undefined;

    try {
        // Read the latest saved configuration on every click; changing provider/model
        // in Settings and saving it is therefore enough before retrying this text.
        const speechConfig = (useSettingsStore.getState().aiConfig as any).speechConfig;
        if (!speechConfig?.apiUrl?.trim() || !speechConfig?.apiKey?.trim() ||
            !speechConfig?.model?.trim() || !speechConfig?.voice?.trim()) {
            throw new Error('语音 API 地址、密钥、模型 ID 或音色/reference_id 未完整配置。请先在设置中保存当前语音配置。');
        }
        if (!initialSegment.story?.trim()) {
            throw new Error('对应剧情文本为空，无法生成语音。');
        }

        // Reuse the exact committed prose; do not call any text model or game action.
        generatedAudioUrl = await generateSpeech(initialSegment.story, speechConfig);
        await waitForGameTurnIdle();

        let attached = false;
        let previousAudioUrl: string | undefined;
        useGameStore.setState(state => {
            const currentSegment = state.storyHistory.find(
                segment => segment.id === segmentId && segment.isInteractionSegment,
            );
            if (!currentSegment) return state;

            previousAudioUrl = currentSegment.audioUrl;
            const nextHistory = attachAudioToStorySegment(state.storyHistory, segmentId, generatedAudioUrl!);
            attached = nextHistory !== state.storyHistory;
            return attached ? { storyHistory: nextHistory } : state;
        });

        if (!attached) {
            URL.revokeObjectURL(generatedAudioUrl);
            generatedAudioUrl = undefined;
            throw new Error('语音已生成，但原情爱互动剧情段落已不存在；未将音频附加到其他段落。');
        }

        // Replace only the old media URL after the new audio has been attached.
        // The story text, segment ID, choices and all game state remain unchanged.
        if (previousAudioUrl && previousAudioUrl !== generatedAudioUrl && previousAudioUrl.startsWith('blob:')) {
            URL.revokeObjectURL(previousAudioUrl);
        }
        clearSpeechGeneration(segmentId);
    } catch (speechErr) {
        if (generatedAudioUrl) URL.revokeObjectURL(generatedAudioUrl);
        const message = speechErr instanceof Error ? speechErr.message : '未知语音错误';
        markSpeechFailed(segmentId, message);
        useGameStore.getState()._setError(
            `语音重新生成失败：${message}；原有情爱场景文本${initialSegment.audioUrl ? '及已生成语音' : ''}均已保留。`,
        );
    } finally {
        manualEroticSpeechInFlight.delete(segmentId);
    }
}

async function refreshEroticStatusForCommittedScene(
    segmentId: string,
    storyText: string,
    target: EroticStatusRefreshTarget,
): Promise<void> {
    // Start the provider projection immediately after narrative commit. Its write
    // remains deferred until rollback-capable game/world transactions are idle.
    if (!isLatestEroticScene(segmentId)) return;

    const ch = useCharacterStore.getState().getAllCharacters()
        .find(character => (character.characterId || character.name) === target.identity);
    if (!ch || ch.name !== target.name || !isFemaleSex(ch.gender)) return;

    const previous = useEroticStatusStore.getState().getCard(ch.name);
    let card: Record<string, unknown>;
    try {
        const payload = await aiService.updateEroticStatusCard(ch, storyText, JSON.stringify(previous || {}), useSettingsStore.getState().aiConfig);
        card = {
            characterName: ch.name,
            identity: String(payload.identity || previous?.identity || ''),
            appearance: String(payload.appearance || previous?.appearance || ''),
            attire: String(payload.attire || ''),
            personality: String(payload.personality || previous?.personality || ''),
            fetishes: String(payload.fetishes || '暂无明确性癖'),
            currentMood: String(payload.currentMood || ''),
            currentThought: String(payload.currentThought || ''),
            desireValue: Math.max(0, Math.min(100, Number(payload.desireValue) || 20)),
            bodyDetails: {
                lips: payload.bodyDetails?.lips || '', breasts: payload.bodyDetails?.breasts || '',
                vagina: payload.bodyDetails?.vagina || '', hips: payload.bodyDetails?.hips || '',
                anus: payload.bodyDetails?.anus || '', legs: payload.bodyDetails?.legs || '',
                pose: payload.bodyDetails?.pose || '',
            },
        };
    } catch (error) {
        console.warn('erotic AI refresh failed; using local scene projection', ch.name, error);
        card = mergeCardFromSceneText(buildCardFromCharacter(ch, previous), storyText) as unknown as Record<string, unknown>;
    }

    // The AI call may outlive one or more player actions. Never let an older
    // status-card response overwrite a newer erotic scene or race a turn snapshot.
    await waitForGameTurnIdle();
    if (!isLatestEroticScene(segmentId)) return;
    const latestCharacter = useCharacterStore.getState().getAllCharacters()
        .find(character => (character.characterId || character.name) === target.identity);
    if (!latestCharacter || latestCharacter.name !== target.name || !isFemaleSex(latestCharacter.gender)) return;

    const latestCard = useEroticStatusStore.getState().getCard(ch.name);
    if (latestCard?.updatedAtSegmentId === segmentId) return;
    const baseStats = latestCard?.stats || previous?.stats || {
        totalOrgasmsWithProtagonist: 0, sceneOrgasms: 0, totalCreampies: 0, sceneCreampies: 0,
    };
    const orgasm = /高潮/.test(storyText) ? 1 : 0;
    const cream = /内射|中出/.test(storyText) ? 1 : 0;
    card.stats = {
        totalOrgasmsWithProtagonist: (baseStats.totalOrgasmsWithProtagonist || 0) + orgasm,
        sceneOrgasms: (baseStats.sceneOrgasms || 0) + orgasm,
        totalCreampies: (baseStats.totalCreampies || 0) + cream,
        sceneCreampies: (baseStats.sceneCreampies || 0) + cream,
    };
    card.updatedAtSegmentId = segmentId;
    // upsertCard validates the female-only payload and persists it through the
    // store's IndexedDB adapter. This is a projection update, not a player turn.
    useEroticStatusStore.getState().upsertCard(card as any);
}

function schedulePostCommitEroticStatusRefresh(refresh: PostCommitEroticStatusRefresh): void {
    const completions: Promise<void>[] = [];
    for (const target of refresh.targets) {
        const previous = eroticStatusRefreshQueues.get(target.identity) || Promise.resolve();
        const next = previous.catch(() => undefined).then(() =>
            refreshEroticStatusForCommittedScene(refresh.segmentId, refresh.storyText, target)
        );
        eroticStatusRefreshQueues.set(target.identity, next);
        const settled = next.catch(error => {
            console.warn('post-commit erotic status-card refresh failed; committed scene retained', target.name, error);
        }).finally(() => {
            if (eroticStatusRefreshQueues.get(target.identity) === next) eroticStatusRefreshQueues.delete(target.identity);
        });
        completions.push(settled);
    }
    // Keep a bounded receipt window so callers may await even if the projection
    // finishes before dispatchGameAction returns.
    const completion = Promise.all(completions).then(() => undefined);
    eroticStatusRefreshBySegment.set(refresh.segmentId, completion);
    while (eroticStatusRefreshBySegment.size > 64) {
        const oldest = eroticStatusRefreshBySegment.keys().next().value;
        if (typeof oldest !== 'string' || oldest === refresh.segmentId) break;
        eroticStatusRefreshBySegment.delete(oldest);
    }
}


export async function refreshEroticStatusCard(characterName: string) {
    const { _setLoading, _setError, clearError, storyHistory } = useGameStore.getState();
    const { aiConfig } = useSettingsStore.getState();
    const ch = useCharacterStore.getState().getAllCharacters().find(c => c.name === characterName);
    if (!ch || !isFemaleSex(ch.gender)) return;

    const joinsParentTransaction = hasActiveTurnTransaction();
    let transactionId: string | null = null;
    const ownsLoadingState = !joinsParentTransaction;
    let cardWriteStarted = false;
    let generationFailure: unknown = null;
    try {
        if (!joinsParentTransaction) {
            transactionId = await beginTurnTransaction('interaction');
            _setLoading(true, `正在按协议更新 ${characterName} 的状态卡…`);
        }
        const identity = ch.characterId || ch.name;
        const eroticSegments = storyHistory.filter(s => s.isInteractionSegment).slice(-3);
        const story = eroticSegments.map(s => s.story).join('\n') || storyHistory.slice(-1).map(s => s.story).join('\n');
        const prev = useEroticStatusStore.getState().getCard(characterName);
        let card: Record<string, unknown>;
        try {
            const payload = await aiService.updateEroticStatusCard(ch, story, JSON.stringify(prev || {}), aiConfig);
            card = {
                characterName: ch.name,
                identity: String(payload.identity || prev?.identity || ''),
                appearance: String(payload.appearance || ''), attire: String(payload.attire || ''),
                personality: String(payload.personality || ''),
                fetishes: String(payload.fetishes || '暂无明确性癖'),
                currentMood: String(payload.currentMood || ''), currentThought: String(payload.currentThought || ''),
                desireValue: Math.max(0, Math.min(100, Number(payload.desireValue) || 20)),
                bodyDetails: {
                    lips: payload.bodyDetails?.lips || '', breasts: payload.bodyDetails?.breasts || '',
                    vagina: payload.bodyDetails?.vagina || '', hips: payload.bodyDetails?.hips || '',
                    anus: payload.bodyDetails?.anus || '', legs: payload.bodyDetails?.legs || '',
                    pose: payload.bodyDetails?.pose || '',
                },
                stats: prev?.stats || {
                    totalOrgasmsWithProtagonist: 0, sceneOrgasms: 0,
                    totalCreampies: 0, sceneCreampies: 0,
                },
            };
            const orgasm = /高潮/.test(story) ? 1 : 0;
            const cream = /内射|中出/.test(story) ? 1 : 0;
            const stats = card.stats as any;
            card.stats = {
                totalOrgasmsWithProtagonist: (stats.totalOrgasmsWithProtagonist || 0) + orgasm,
                sceneOrgasms: (stats.sceneOrgasms || 0) + orgasm,
                totalCreampies: (stats.totalCreampies || 0) + cream,
                sceneCreampies: (stats.sceneCreampies || 0) + cream,
            };
        } catch (error) {
            generationFailure = error;
            const synced = buildCardFromCharacter(ch, prev);
            const merged = mergeCardFromSceneText(synced, story);
            const traits = buildCharacterBehaviorProfile(ch).personalityTraitsText || '';
            if (!merged.fetishes || merged.fetishes.includes('待')) {
                const fetishPart = (traits.match(/(性癖|癖好|敏感点)[:：]?([^。；\n]+)/) || [])[2];
                merged.fetishes = fetishPart || '暂无明确性癖';
            }
            if (traits && !merged.personality) merged.personality = traits.split(/性癖|癖好/)[0].trim();
            card = merged as unknown as Record<string, unknown>;
        }

        cardWriteStarted = true;
        await writeEroticStatusCardAuthoritatively(identity, characterName, card, 'erotic-status:manual-refresh');
        if (transactionId) {
            await commitTurnTransaction(transactionId);
            transactionId = null;
        }
        if (generationFailure) {
            const message = generationFailure instanceof Error ? generationFailure.message : String(generationFailure);
            _setError(`状态卡 AI 更新失败，已用本地规则：${message}`);
            setTimeout(clearError, 4000);
        } else {
            _setError(`已保存 ${characterName} 的状态卡。`);
            setTimeout(clearError, 3000);
        }
    } catch (error) {
        if (transactionId) {
            try { await rollbackTurnTransaction(transactionId); }
            catch (rollbackError) {
                const rollbackMessage = rollbackError instanceof Error ? rollbackError.message : String(rollbackError);
                _setError(`状态卡更新失败：${error instanceof Error ? error.message : String(error)}；回滚失败：${rollbackMessage}`);
                transactionId = null;
                return;
            }
        } else if (joinsParentTransaction && cardWriteStarted) {
            throw error;
        }
        _setError(error instanceof Error ? `状态卡更新失败，未提交：${error.message}` : '状态卡更新失败，未提交');
    } finally {
        if (ownsLoadingState) _setLoading(false);
    }
}

/** 人物面板确认保存：资料字段已逐项保存；女性状态卡同步按事务完成。 */
export async function confirmCharacterSheetSave(characterName: string): Promise<void> {
    const ch = useCharacterStore.getState().getAllCharacters().find(c => c.name === characterName);
    if (!ch) throw new Error(`角色 ${characterName} 不存在，无法确认保存。`);
    if (isFemaleSex(ch.gender)) await refreshEroticStatusCard(characterName);
}

export async function startGame(characterDesc: string, worldDesc: string, template?: InitialWorldTemplate | null) {
    const { isNsfw, storyDirectives, webSearchEnabled, aiConfig } = useSettingsStore.getState();
    const { _setLoading, _setError, clearError, _setStoryHistory, _setGamePhase, _initializeGameClock } = useGameStore.getState();
    const { _internal_setProtagonist, _internal_addOrUpdateCharacter, sanitizeAndCalculateStats } = useCharacterStore.getState();

    clearError();

    // Clearing undo history is safe before preflight; canonical world data is
    // deliberately preserved until the new-world snapshot transaction begins.
    const initialGamePhase = useGameStore.getState().gamePhase;
    if (initialGamePhase !== GamePhase.SETUP) {
        _setError('请先返回开局界面，再创建新世界；当前世界未被修改。');
        return;
    }
    // Validate the player-confirmed draft before clearing undo history, calling
    // the opening AI, parsing cultivation rules, or opening the initialization
    // transaction. Invalid drafts must fail at the confirmation boundary.
    try {
        if (template) assertGeneratedWorldPayload(template, '玩家确认的初始世界模板');
    } catch (error) {
        _setError(error instanceof Error ? error.message : '初始世界模板未通过双模式完整规则校验；当前世界未被修改。');
        return;
    }
    await clearTurnHistory();
    const yearMatch = worldDesc.match(/(\d{4,})年/);
    const startYear = yearMatch ? parseInt(yearMatch[1], 10) : 1;
    _setLoading(true, "正在构建您的专属世界和角色，请稍候...");

    try {
        let storySegment: any;
        let initialProtagonist: any;
        const maxAttempts = 5;
        let lastErr: Error | null = null;
        let repairContext = '';
        let repairBaseCandidate: any | null = null;
        let repairFieldPath: string | null = null;
        const repairFieldRoot = '开局生成提交前完整响应';
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            _setLoading(true, attempt === 1 ? '正在构建您的专属世界和角色，请稍候...' : `开局文本正在增量修正 ${attempt}/${maxAttempts}...`);
            let candidate = await aiService.generateInitialGameData(characterDesc, worldDesc, `${storyDirectives || ''}${repairContext}`, isNsfw, webSearchEnabled, aiConfig);
            if (repairBaseCandidate) {
                if (repairFieldPath) {
                    const singleFieldRepair = prepareSingleFieldTextRepair(repairBaseCandidate, candidate, repairFieldPath, repairFieldRoot);
                    if (!singleFieldRepair) { lastErr = new Error(`开局修正未能只修改违规字段 ${repairFieldPath}；本轮候选已拒绝。`); continue; }
                    candidate = isNarrativeTextPath(singleFieldRepair.path, false)
                        ? preserveTargetedNarrativeRepair(repairBaseCandidate, singleFieldRepair, false, false)
                        : applySingleFieldTextRepair(repairBaseCandidate, singleFieldRepair);
                    if (!candidate) { lastErr = new Error(`开局违规字段 ${repairFieldPath} 无法在保留其他字段的前提下安全修正；本轮候选已拒绝。`); continue; }
                } else {
                    const preserved = preserveStoryCandidate(repairBaseCandidate, candidate, false);
                    if (!preserved) { lastErr = new Error('开局修正候选改变了合规句子边界或文本结构；已拒绝整段替换并继续下一轮。'); continue; }
                    candidate = preserved;
                }
            }
            try { assertGeneratedWorldPayload(candidate, '开局生成提交前完整响应'); }
            catch (error) {
                if (!(error instanceof WorldContentPolicyError)) throw error;
                lastErr = error;
                repairBaseCandidate = candidate;
                repairFieldPath = error.fieldPath;
                if (attempt < maxAttempts) repairContext = buildWorldContentRepairInstruction(candidate, error, '开局完整响应', attempt);
                continue;
            }
            const openingTextValidation = validateAndSanitize(candidate.storySegment.story || '');
            if (!openingTextValidation.isValid) {
                lastErr = new Error(`开局文本未通过既有禁词校验：${openingTextValidation.errors.join('；')}`);
                repairBaseCandidate = candidate;
                repairFieldPath = null;
                if (attempt < maxAttempts) repairContext = buildLegacyValidatorRepairInstruction(candidate, openingTextValidation.errors, '开局文本', attempt);
                continue;
            }
            const report = getStorySegmentDualModeReport(candidate.storySegment, false);
            if (!report.result.ok) {
                lastErr = new Error(`开局文本未通过双模式规则校验（${report.result.step}）：${report.result.message}${report.result.hits?.length ? `；命中：${report.result.hits.join('、')}` : ''}`);
                repairBaseCandidate = candidate;
                repairFieldPath = null;
                if (attempt < maxAttempts) repairContext = buildDualModeRepairInstruction(candidate.storySegment, report, '开局文本', attempt, candidate);
                continue;
            }
            storySegment = candidate.storySegment;
            initialProtagonist = candidate.protagonist;
            lastErr = null;
            break;
        }
        if (lastErr || !storySegment || !initialProtagonist) throw (lastErr || new Error('开局文本已使用 5 次增量修正机会，仍未通过规则校验；未写入游戏状态。'));
        
        _setLoading(true, "正在解析世界法则...");
        let cultivationMap: Record<string, number> = {};
        try {
            cultivationMap = await aiService.generateCultivationSystemMap(worldDesc, aiConfig);
        } catch (mapError) {
            console.warn("无法生成修行体系映射，本次开局将使用空映射。", mapError);
            cultivationMap = {};
        }

        // 按开局描述锁定的数值覆盖 AI 可能返回的统一默认值
        const overrideProtagonistFromDesc = (desc: string, proto: any) => {
            const next = { ...proto };
            // Initial character IDs and entity versions are allocated by the
            // local ECS, never accepted from the model's generated JSON.
            delete next.characterId;
            delete next.entityVersion;
            const ageM = desc.match(/年龄[:：]\s*(\d{1,4})\s*岁?/) || desc.match(/(\d{1,3})\s*岁/);
            if (ageM) {
                next.age = parseInt(ageM[1], 10);
                next.ageInDays = next.age * 365;
            }
            const heightM = desc.match(/身高[:：]\s*([^\n，,]+)/) || desc.match(/(\d{2,3})\s*cm/i);
            if (heightM) next.height = /cm/i.test(heightM[1]) ? heightM[1].trim() : `${heightM[1].trim()}cm`;
            const bodyM = desc.match(/身材[:：]\s*([^\n，,]+)/);
            if (bodyM) next.bodyType = bodyM[1].trim();
            const charmM = desc.match(/魅力[:：]\s*(\d{1,3})/);
            if (charmM) next.charm = Math.max(0, Math.min(100, parseInt(charmM[1], 10)));
            const cultM = desc.match(/修为境界[:：]\s*([^\n，,]+)/);
            if (cultM) {
                next.combatStats = {
                    ...(next.combatStats || {}),
                    cultivationLevel: {
                        ...((next.combatStats && next.combatStats.cultivationLevel) || { tier: 0, subTier: 0 }),
                        name: cultM[1].trim(),
                    },
                };
            }
            const nameM = desc.match(/主角姓名[:：]\s*([^\n，,]+)/);
            if (nameM) next.name = nameM[1].trim();
            const genderM = desc.match(/性别[:：]\s*([^\n，,]+)/);
            if (genderM) next.gender = genderM[1].trim();
            return next;
        };
        initialProtagonist = overrideProtagonistFromDesc(characterDesc, initialProtagonist);

        const sceneCharacterNames = (storySegment.charactersInScene || [])
            .filter((entry: any) => entry && typeof entry.name === 'string' && entry.name.trim())
            .map((entry: any) => entry.name.trim());
        const templateCharacterNames = (template?.characters || [])
            .filter(item => item?.name?.trim())
            .map(item => item.name.trim());
        let initializedSegmentId = '';

        // All generated world writes form one authoritative initialization command.
        // This is permitted while the setup screen shows loading progress; no other
        // command may bypass the loading guard, and transaction reservation still wins.
        await executeAuthoritativeMutation({
            mode: 'story', commandType: 'world.initialize', actorId: 'system', targetId: null,
            origin: 'game-start:initialize-generated-world',
            parameters: {
                startYear,
                protagonistName: String(initialProtagonist.name || ''),
                sceneCharacterNames,
                templateCharacterNames,
                worldTitle: template?.worldTitle || '',
            },
            allowWhileLoading: true,
            beforeExecute: async () => {
                if (useGameStore.getState().gamePhase !== GamePhase.SETUP) {
                    throw new Error('当前游戏已离开开局阶段，已拒绝重复初始化世界。');
                }
                // Reset and bootstrap are one atomic world.initialization unit.
                // If any later character, relationship, scene or item write fails,
                // rollback restores the previous canonical world and all people.
                await useCharacterStore.getState()._internal_clearAllCharacters();
                _initializeGameClock(startYear);
                _setStoryHistory([]);
                await useStoryArchiveStore.getState().switchToNewGeneration();
                useGameStore.getState()._setStoryCruising(false);
                useInteractionStore.getState().reset();
                useEroticStatusStore.getState().clearAll();
                useRelationStore.getState().reset();
                useJournalStore.getState().reset();
                await useInventoryStore.getState().reset();
                useCharacterInventoryStore.getState().reset();
                useSystemInventoryStore.setState({ inventory: [] });
                await useWorldStore.getState().reset();
                await useWorldStore.getState()._internal_setCultivationSystemMap(cultivationMap);

                // ========== 模板优先写入（玩家确认的数值/势力必须落地） ==========
                if (template && template.characters && template.characters.length > 0) {
                    await applyConfirmedTemplate(template, { ...initialProtagonist, affinities: initialProtagonist.affinities || [] });
                    // Nested failure must abort the parent initialization transaction; never swallow a partial template write.
                    const { forceReapplyTemplateStats } = await import('./templateApplier');
                    await forceReapplyTemplateStats(template);
                    // 场景中出现但不在模板里的角色，再补占位（不覆盖模板角色）
                    const existingNames = new Set(useCharacterStore.getState().getAllCharacters().map(c => c.name));
                    for (const npcInfo of (storySegment.charactersInScene || [])) {
                        if (!npcInfo?.name || existingNames.has(npcInfo.name)) continue;
                        const placeholder = sanitizeAndCalculateStats({
                            name: npcInfo.name,
                            gender: npcInfo.gender || '女',
                            isFollowed: false,
                            affinities: [],
                        }, {});
                        _internal_addOrUpdateCharacter(placeholder);
                        existingNames.add(npcInfo.name);
                        // 仅非模板角色才 AI 补全，避免覆盖玩家填写
                        await _fleshOutNpcDetails(placeholder.name, placeholder.gender);
                    }
                } else {
                    // Keep the historical no-template opening behavior: initial
                    // acquaintance rows remain neutral (0) rather than receiving
                    // the template path's relationship-type affinity bonus.
                    const initialRelationshipRows = Array.isArray(initialProtagonist.relationships)
                        ? initialProtagonist.relationships.filter((row: any) => row && typeof row.with === 'string' && typeof row.type === 'string')
                        : [];
                    const protagonistWithAffinities = {
                        ...initialProtagonist,
                        affinities: Array.isArray(initialProtagonist.affinities) ? [...initialProtagonist.affinities] : [],
                        relationships: [], // relationships are mirrored through the pair writer below
                    };
                    const sceneNpcsDataMap = new Map<string, Partial<Character>>();
                    (storySegment.charactersInScene || [])
                        .filter((c: any) => c && c.name && typeof c.name === 'string' && c.name.trim() !== '')
                        .forEach((npcInfo: any) => {
                            sceneNpcsDataMap.set(npcInfo.name.trim(), {
                                name: npcInfo.name.trim(),
                                gender: npcInfo.gender,
                                affinities: [],
                                relationships: [],
                                isFollowed: false,
                            });
                        });
                    const neutralTargets = new Set<string>();
                    for (const rel of initialRelationshipRows) {
                        const targetName = rel.with.trim();
                        const npcData = sceneNpcsDataMap.get(targetName);
                        if (!npcData || targetName === String(protagonistWithAffinities.name || '').trim()) continue;
                        if (neutralTargets.has(targetName)) continue;
                        neutralTargets.add(targetName);
                        const existingProtagonistRow = protagonistWithAffinities.affinities.find((row: any) => row?.targetName === targetName);
                        if (!existingProtagonistRow) protagonistWithAffinities.affinities.push({ targetName, affinityValue: 0, state: RelationshipState.NEUTRAL });
                        const npcAffinities = npcData.affinities as any[];
                        if (!npcAffinities.some(row => row?.targetName === protagonistWithAffinities.name)) {
                            npcAffinities.push({ targetName: protagonistWithAffinities.name, affinityValue: 0, state: RelationshipState.NEUTRAL });
                        }
                    }
                    const calculatedProtagonist = sanitizeAndCalculateStats(protagonistWithAffinities, {});
                    _internal_setProtagonist(calculatedProtagonist);
                    for (const npcData of sceneNpcsDataMap.values()) {
                        const calculatedNpc = sanitizeAndCalculateStats(npcData, {});
                        _internal_addOrUpdateCharacter(calculatedNpc);
                    }

                    // Initial AI relationship rows must not remain one-sided. Reuse
                    // the exact same authoritative pair writer as the setup-template
                    // path, but preserve the neutral affinity values above.
                    const relationshipPlans = new Map<string, { types: string[]; details: RelationshipPresentationInput[] }>();
                    for (const rel of initialRelationshipRows) {
                        const targetName = rel.with.trim();
                        if (!sceneNpcsDataMap.has(targetName) || targetName === String(protagonistWithAffinities.name || '').trim()) continue;
                        const type = rel.type.trim();
                        if (!type || type.length > 64) continue;
                        const plan = relationshipPlans.get(targetName) || { types: [], details: [] };
                        if (!plan.types.includes(type)) plan.types.push(type);
                        const detail: RelationshipPresentationInput = {
                            type,
                            aIdentity: typeof rel.selfIdentity === 'string' ? rel.selfIdentity : '',
                            bIdentity: typeof rel.otherIdentity === 'string' ? rel.otherIdentity : '',
                            fullDescription: typeof rel.fullDescription === 'string' ? rel.fullDescription : '',
                        };
                        if (type.length <= 64 && !plan.details.some(item => item.type === type)) plan.details.push(detail);
                        relationshipPlans.set(targetName, plan);
                    }
                    for (const [targetName, plan] of relationshipPlans) {
                        let normalizedTypes: string[];
                        try {
                            // The no-template opening path receives one AI candidate
                            // batch per protagonist/NPC pair. Never commit only the
                            // first 32 labels and silently discard the rest.
                            normalizedTypes = normalizeRelationshipTypeLabels(plan.types);
                        } catch (error) {
                            console.warn('[relationship-candidate] initial pair batch exceeds the 32-label limit; no labels were applied', {
                                source: String(protagonistWithAffinities.name), target: targetName,
                                proposedTypeCount: plan.types.length,
                                reason: error instanceof Error ? error.message : String(error),
                            });
                            continue;
                        }
                        await syncRelationshipPair(
                            String(protagonistWithAffinities.name), targetName, normalizedTypes, plan.details,
                            { affinityPolicy: 'preserve-current' },
                        );
                    }
                    for (const npcData of sceneNpcsDataMap.values()) {
                        await _fleshOutNpcDetails(npcData.name!, npcData.gender!);
                    }
                }

                const segmentWithId = { ...storySegment, id: crypto.randomUUID() };
                initializedSegmentId = segmentWithId.id;
                _setStoryHistory([segmentWithId]);
                _setGamePhase(GamePhase.PLAYING);
                await synchronizeRelationEdgesFromCharacters();

                if (Array.isArray(storySegment.itemsInScene) && storySegment.itemsInScene.length > 0) {
                    const processedItems = storySegment.itemsInScene.map((itemDesc: NonNullable<StorySegment['itemsInScene']>[number]) => {
                        const { stats, value, charmBonus } = systemCalculator.calculateItemStats(itemDesc);
                        return { ...itemDesc, id: crypto.randomUUID(), stats, value, charmBonus } as Item;
                    });
                    await useInventoryStore.getState()._internal_addItems(processedItems);
                }
            },
            mutate: () => {
                const game = useGameStore.getState();
                const protagonist = useCharacterStore.getState().getProtagonist();
                if (!protagonist?.characterId || game.gamePhase !== GamePhase.PLAYING
                    || game.storyHistory.length !== 1 || game.storyHistory[0]?.id !== initializedSegmentId) {
                    throw new Error('开局世界初始化未能完整建立主角、首段剧情与游戏阶段，已回滚全部初始化数据。');
                }
                return { protagonistId: protagonist.characterId, storySegmentId: initializedSegmentId };
            },
        });
        // The new world has committed. Remove character-image rows whose stable
        // CharacterId no longer exists; the independent user media library is kept.
        try {
            await characterImageService.reconcileCharacterImageOwnership(useCharacterStore.getState().getAllCharacters());
        } catch (error) {
            console.warn('[world-initialize] stale character-image cleanup deferred to next startup', error);
        }

    } catch (err) {
        console.error(err);
        const message = err instanceof Error ? err.message : '发生未知错误，无法开始游戏。';
        _setError(message);
        _setGamePhase(initialGamePhase);
    } finally {
        _setLoading(false);
    }
}

export async function restartGame() {
    await clearTurnHistory();
    const { _setLoading, _setGamePhase, _setStoryHistory, _initializeGameClock, clearError } = useGameStore.getState();
    
    clearError();
    await executeAuthoritativeMutation({
        mode: 'story', commandType: 'world.reset', actorId: 'system',
        origin: 'game-restart:reset-canonical-world',
        parameters: { reason: 'restart', previousWorldVersion: useGameStore.getState().worldVersion || 0 },
        beforeExecute: async () => {
            await useCharacterStore.getState()._internal_clearAllCharacters();
            useInteractionStore.getState().reset();
            useEroticStatusStore.getState().clearAll();
            useRelationStore.getState().reset();
            // Keep user settings and media library across world resets.
            useJournalStore.getState().reset();
            await useInventoryStore.getState().reset();
            useCharacterInventoryStore.getState().reset();
            useSystemInventoryStore.setState({ inventory: [] });
            await useWorldStore.getState().reset();
            _setGamePhase(GamePhase.SETUP);
            _initializeGameClock(1);
            _setStoryHistory([]);
            await useStoryArchiveStore.getState().switchToNewGeneration();
        },
        mutate: () => true,
    });
    try {
        await characterImageService.reconcileCharacterImageOwnership(useCharacterStore.getState().getAllCharacters());
    } catch (error) {
        console.warn('[world-reset] stale character-image cleanup deferred to next startup', error);
    }
    await clearTurnHistory();
    _setLoading(false);
}

// ==================================
//  “天道”入口：玩家行为处理
// ==================================

interface EroticStatusRefreshTarget {
    identity: string;
    name: string;
}

interface PostCommitEroticStatusRefresh {
    segmentId: string;
    storyText: string;
    targets: EroticStatusRefreshTarget[];
}

interface NarrativeActionOutcome {
    segmentId: string;
    storyText: string;
    speechEligible: boolean;
    statusRefresh?: PostCommitEroticStatusRefresh;
}

const eroticStatusRefreshQueues = new Map<string, Promise<void>>();
const eroticStatusRefreshBySegment = new Map<string, Promise<void>>();

/** Wait only for the optional erotic status-card projections associated with one committed scene. */
export async function awaitPostCommitEroticStatusRefresh(segmentId: string): Promise<void> {
    if (!segmentId || typeof segmentId !== 'string') return;
    await eroticStatusRefreshBySegment.get(segmentId);
}

interface ActionOptions {
    generateText: boolean;
    hoursToAdvance: number;
    trackedGoal: Goal | null;
    /** Mode-scoped target names frozen when the player submitted this action. */
    targetNames?: string[];
    targetCharacterIds?: string[];
    /** Versioned request metadata for traceability; it does not alter mode rules. */
    request?: GameActionRequest;
    /** Reuse a pre-captured transaction when an action has setup mutations before AI execution. */
    turnTransactionId?: string;
    /** Interview/UI caller persists its scene receipt inside the same transaction before commit. */
    onNarrativePrepared?: (receipt: { segmentId: string; storyText: string }) => void | Promise<void>;
}

/**
 * Shared application entry point for the two existing player interaction modes.
 * It freezes the selected targets for this request and then delegates to the
 * existing mode-specific generation, validation, and game-state pipeline.
 * Relationship schemas, relationship calculations, and mode rule texts are untouched.
 */

function resolveAuthoritativeDualCultivationPlan(request: GameActionRequest): DualCultivationScenePlan | null {
    const scene = request.dualCultivationScene;
    if (!scene) return null;
    if (request.mode !== 'erotic' || request.source !== 'erotic-panel-action') {
        throw new Error('双修场景只能由现有情爱快捷面板提交。');
    }
    const characterStore = useCharacterStore.getState();
    const protagonist = characterStore.getProtagonist();
    if (!protagonist?.characterId) throw new Error('双修场景缺少稳定身份的主角。');
    const characters = characterStore.getAllCharacters();
    const protagonistMatches = characters.filter(character => character.characterId === protagonist.characterId);
    if (protagonistMatches.length !== 1) throw new Error('双修主角 CharacterId 不唯一，拒绝结算。');
    const charmByCharacterId: Record<string, number> = Object.create(null);
    for (const character of characters) {
        if (!character.characterId) continue;
        charmByCharacterId[character.characterId] = systemCalculator.calculateCharm(character);
    }
    return resolveDualCultivationScenePlan({
        protagonist,
        participants: scene.participants,
        characters,
        durationHours: scene.durationHours,
        charmByCharacterId,
    });
}

async function settleCommittedDualCultivationScene(
    segmentId: string,
    plan: DualCultivationScenePlan,
): Promise<{ segmentId: string; rulesetId: string; durationHours: number; entries: Array<{
    characterId: string; targetSceneEpGain: number; passiveBaselineEp: number;
    additionalSceneEpGain: number; beforeEp: number; afterEp: number;
}> }> {
    if (!segmentId || plan.durationHours <= 0 || !Number.isInteger(plan.durationHours)) {
        throw new Error('DUAL_CULTIVATION_SETTLEMENT_REFERENCE_INVALID');
    }
    const contributions = [plan.protagonist, ...plan.participants];
    const ids = contributions.map(row => row.characterId);
    if (ids.some(id => !id) || new Set(ids).size !== ids.length) {
        throw new Error('DUAL_CULTIVATION_SETTLEMENT_CHARACTER_IDS_INVALID');
    }
    const entries: Array<{
        characterId: string;
        targetSceneEpGain: number;
        passiveBaselineEp: number;
        additionalSceneEpGain: number;
        beforeEp: number;
        afterEp: number;
    }> = [];
    for (const contribution of contributions) {
        const matches = useCharacterStore.getState().getAllCharacters()
            .filter(character => character.characterId === contribution.characterId);
        if (matches.length !== 1) throw new Error('DUAL_CULTIVATION_SETTLEMENT_TARGET_NOT_UNIQUE');
        const current = matches[0];
        if ((current as typeof current & { lifeStatus?: string }).lifeStatus === 'deceased') {
            throw new Error('DUAL_CULTIVATION_SETTLEMENT_TARGET_DECEASED');
        }
        const stats = current.combatStats;
        const beforeEp = resolveAuthoritativeEP(
            stats?.cultivationEP, stats?.cultivationLevel?.tier ?? 0, stats?.cultivationLevel?.subTier ?? 0,
        );
        const targetSceneEpGain = calculateDualCultivationSceneEpGain(contribution, plan.durationHours);
        const additionalSceneEpGain = calculateDualCultivationSceneAdditionalEpGain(contribution, plan.durationHours);
        const afterEp = addDualCultivationSceneEp(beforeEp, additionalSceneEpGain);
        const store = useCharacterStore.getState();
        const projected = store.sanitizeAndCalculateStats({
            ...current,
            combatStats: { ...stats, cultivationEP: afterEp },
        }, current);
        const expectedEntityVersion = (current as typeof current & { entityVersion?: number }).entityVersion;
        const childCommandId = `dual-cultivation:scene:${segmentId}:${contribution.characterId}`;
        await updateCharacterByIdAuthoritatively(
            contribution.characterId,
            { combatStats: projected.combatStats },
            'dual-cultivation:scene-settlement',
            expectedEntityVersion,
            childCommandId,
        );
        const readback = useCharacterStore.getState().getAllCharacters()
            .filter(character => character.characterId === contribution.characterId);
        if (readback.length !== 1) throw new Error('DUAL_CULTIVATION_SETTLEMENT_READBACK_NOT_UNIQUE');
        const readbackStats = readback[0].combatStats;
        const readbackEp = resolveAuthoritativeEP(
            readbackStats?.cultivationEP,
            readbackStats?.cultivationLevel?.tier ?? 0,
            readbackStats?.cultivationLevel?.subTier ?? 0,
        );
        const tolerance = Math.max(1e-9, Math.abs(afterEp) * 1e-10);
        if (!Number.isFinite(readbackEp) || Math.abs(readbackEp - afterEp) > tolerance) {
            throw new Error('DUAL_CULTIVATION_SETTLEMENT_EP_READBACK_MISMATCH');
        }
        entries.push({
            characterId: contribution.characterId,
            targetSceneEpGain,
            passiveBaselineEp: contribution.baselinePassiveCultivationEpPerHour * plan.durationHours,
            additionalSceneEpGain,
            beforeEp,
            afterEp: readbackEp,
        });
    }
    return {
        segmentId,
        rulesetId: plan.rulesetId,
        durationHours: plan.durationHours,
        entries,
    };
}

export async function dispatchGameAction(input: GameActionRequestInput): Promise<boolean> {
    if (input.onNarrativePrepared && !input.generateText) {
        useGameStore.getState()._setError('面试场景回执只能用于文本生成行动。');
        return false;
    }
    const interactionState = useInteractionStore.getState();
    const requestBase = createGameActionRequest(input, {
        storyInteractionTargets: interactionState.storyInteractionTargets,
        interactionTargets: interactionState.interactionTargets,
    });
    const characters = useCharacterStore.getState().getAllCharacters();
    const targetCharacterIds: string[] = [];
    for (const targetName of requestBase.targetNames) {
        const matches = characters.filter(character => character.name === targetName);
        if (matches.length !== 1 || !matches[0].characterId) {
            useGameStore.getState()._setError(`无法安全解析目标“${targetName}”的角色身份，请重新选择目标。`);
            return false;
        }
        targetCharacterIds.push(matches[0].characterId);
    }
    const request: GameActionRequest = { ...requestBase, targetCharacterIds };
    const validation = validateGameActionRequest(request);
    if (!validation.ok) {
        useGameStore.getState()._setError(`行动请求未通过检查：${validation.errors.join('；')}`);
        return false;
    }
    try {
        if (request.dualCultivationScene) resolveAuthoritativeDualCultivationPlan(request);
    } catch (error) {
        useGameStore.getState()._setError(error instanceof Error ? error.message : String(error));
        return false;
    }
    if (request.actionKind === 'story-cruise') {
        return handleStoryCruiseAction(request.prompt, { targetNames: request.targetNames, targetCharacterIds: request.targetCharacterIds, request });
    }

    // Uploaded video playback is deliberately not started here. It is a UI-only
    // side effect owned by the erotic instruction click, before this AI/game
    // dispatcher is called. This function handles only the validated game action.
    return processPlayerAction(request.prompt, request.mode === 'erotic', {
        generateText: request.generateText,
        hoursToAdvance: request.hoursToAdvance,
        trackedGoal: request.trackedGoal,
        targetNames: request.targetNames,
        targetCharacterIds: request.targetCharacterIds,
        request,
        turnTransactionId: input.turnTransactionId,
        onNarrativePrepared: input.onNarrativePrepared,
    });
}


/** OPT-PLAN-V2.0：AI 返回的角色更新不得覆盖权威字段 */

/** 程序侧强制改写常见动物字用法（非白名单放行，是替换为合规用语） */
function rewriteAnimalForbidden(text: string): string {
    if (!text) return text;
    let s = text;
    const pairs: [RegExp, string][] = [
        [/马上/g, '立刻'],
        [/眼尾/g, '眼角'],
        [/心猿意马/g, '心意不定'],
        [/龙蛇混杂/g, '人员混杂'],
        [/蛛丝马迹/g, '细微痕迹'],
        [/妖艳/g, '妩媚'],
        [/魔鬼身材/g, '曲线动人'],
        [/天使容颜/g, '绝美容颜'],
        [/像猫一样/g, '柔美地'],
        [/慵懒/g, '柔缓'],
    ];
    for (const [re, to] of pairs) s = s.replace(re, to);
    return s;
}

function mergeAiCharacterUpdate(base: any, incoming: any): any {
    if (!incoming) return base;
    const authority = new Set(['age','ageInDays','height','bodyType','charm','name','gender']);
    const out: any = { ...base };
    let profileMemory = ensureCharacterProfileMemory(base as Character, useGameStore.getState().gameTimeInHours);
    let profileChanged = false;
    for (const [k, v] of Object.entries(incoming)) {
        if (authority.has(k) || k === 'profileMemory' || k === 'descriptionAddOnly' || k === 'personalityTraitsAddOnly') continue;
        if (k === 'description' || k === 'personalityTraitsText') {
            const currentValue = extractCurrentProfileText(profileMemory.initial[k], v);
            if (currentValue) {
                profileMemory = { ...profileMemory, current: { ...profileMemory.current, [k]: currentValue } };
                profileChanged = true;
            }
            continue;
        }
        if (k === 'preferences' && v && typeof v === 'object') {
            const candidateText = (v as any).text;
            const currentValue = extractCurrentProfileText(profileMemory.initial.preferencesText, candidateText);
            if (currentValue) {
                profileMemory = { ...profileMemory, current: { ...profileMemory.current, preferencesText: currentValue } };
                profileChanged = true;
            }
            continue;
        }
        if (k === 'combatStats' && v && typeof v === 'object') {
            const prev = base.combatStats || {};
            const nextCs: any = { ...prev };
            for (const [ck, cv] of Object.entries(v as any)) {
                // Spirit EP and its tier label are deterministic projections of
                // cultivation × aptitude plus authorized spirit-method gains;
                // narrative/model patches cannot author either field.
                if (/Aptitude$/i.test(ck) || ck === 'cultivationLevel' || ck === 'spirit' || ck === 'spiritEP') continue;
                nextCs[ck] = cv;
            }
            if ((v as any).cultivationEP !== undefined) nextCs.cultivationEP = (v as any).cultivationEP;
            out.combatStats = nextCs;
            continue;
        }
        if (k === 'affinities' || k === 'relationships') continue;
        out[k] = v;
    }
    if (profileChanged) out.profileMemory = profileMemory;
    return out;
}


function recordCommittedSceneTimeline(
    segment: StorySegment,
    mode: 'story' | 'interaction' | 'cruise',
    additionalParticipantNames: string[] = [],
): string[] {
    const protagonist = useCharacterStore.getState().getProtagonist();
    const names = new Set([
        ...(mode !== 'cruise' && protagonist?.name ? [protagonist.name] : []),
        ...(segment.charactersInScene || []).map(row => row?.name || ''),
        ...additionalParticipantNames,
    ].filter(name => typeof name === 'string' && name.trim()));
    const characters = useCharacterStore.getState().getAllCharacters().filter(character => names.has(character.name));
    const worldHour = useGameStore.getState().gameTimeInHours;
    for (const character of characters) {
        const characterId = character.characterId || character.name;
        const timeline = ensureCharacterActivityTimeline(character, worldHour);
        const result = appendCharacterSceneEntryWithResult(timeline, {
            characterId, worldHour, segmentId: segment.id, mode,
            story: segment.story || '', location: character.location,
        });
        if (result.status === 'invalid_input') {
            throw new Error(`剧情场景时间线输入无效：角色 ${characterId}，场景 ${segment.id}`);
        }
        if (result.timeline !== timeline) {
            useCharacterStore.getState()._internal_updateCharacter(characterId, { activityTimeline: result.timeline }, {
                origin: 'story:character-scene-timeline', parameters: {
                    segmentId: segment.id, mode, policyVersion: 1, retentionOutcome: result.status,
                },
            });
        }
        const readback = useCharacterStore.getState().getAllCharacters().find(candidate => candidate.characterId === characterId);
        if (!isCharacterSceneTimelineReadbackConsistent(result, readback?.activityTimeline)) {
            throw new Error(`剧情场景时间线内存回读失败：角色 ${characterId} 的活动时间线未按预期更新（${result.status}）`);
        }
    }
    return [...new Set(characters.map(character => character.characterId).filter((id): id is string => !!id))];
}

async function processNarrativeAction(prompt: string, isInteraction: boolean, options: ActionOptions) {
    const { isNsfw, storyDirectives, webSearchEnabled, aiConfig } = useSettingsStore.getState();
    const { getProtagonist, getFollowedNPCs, sanitizeAndCalculateStats, _internal_updateCharacter, getAllCharacters } = useCharacterStore.getState();
    const { storyHistory, _addStorySegment, _setLoading, _setError } = useGameStore.getState();
    const { interactionTargets, storyInteractionTargets: storyTargets } = useInteractionStore.getState();
    
    const protagonist = getProtagonist()!;
    const followedNPCs = getFollowedNPCs();
    // Resolve only the target scope belonging to this action mode. The request
    // snapshot takes precedence so UI changes during an AI call cannot retarget it.
    const selectedTargetNames = options.targetNames || selectTargetsForMode(
        isInteraction ? 'erotic' : 'story',
        { interactionTargets, storyInteractionTargets: storyTargets },
    );
    const selectedTargetIds = options.targetCharacterIds || getAllCharacters()
        .filter(character => selectedTargetNames.includes(character.name))
        .map(character => character.characterId)
        .filter((id): id is string => !!id);

    let storyTextsForAI = storyHistory.map(s => s.story);
    if ((aiConfig.platform === 'aihubmix' || aiConfig.platform === 'tokenflux' || aiConfig.platform === 'custom') && aiConfig.config.contextWindow) {
        if (storyTextsForAI.length > aiConfig.config.contextWindow) {
            storyTextsForAI = storyTextsForAI.slice(-aiConfig.config.contextWindow);
        }
    }
    const currentStoryTextHistory = storyTextsForAI.join('\n\n');
    const targets = isInteraction ? getAllCharacters().filter(npc => selectedTargetIds.includes(npc.characterId || '') && isFemaleSex(npc.gender)) : [];
    const storyInteractionTargetChars = isInteraction
        ? []
        : getAllCharacters().filter(c => selectedTargetIds.includes(c.characterId || ''));
    const activeModeTargets = isInteraction ? targets : storyInteractionTargetChars;
    const protocol = buildRuleProtocol({
        mode: isInteraction ? 'erotic' : 'story',
        intent: prompt,
        scenePresence: activeModeTargets.map(x => x.name),
        authoritySummary: `${protagonist.name}|${protagonist.gender}|境界=${(protagonist.combatStats as any)?.cultivationLevel?.name || ''}`,
    });
    // 正式将本轮 RuleProtocol 传入语义执行层；剧情/互动模式共用同一协议入口。
    const protocolPrefix = `${protocolSystemPrefix(protocol)}\n${WORLD_CONTENT_POLICY_PROMPT}`;


    let nextSegment: Omit<StorySegment, 'id'> | null = null;
    let updatedProtagonist: Character | null = null;
    let acceptedDualModeResult: ReturnType<typeof validateDualModeText> | null = null;
    let acceptedTextValidation: ReturnType<typeof validateAndSanitize> | null = null;
    let repairContext = '';
    let repairBaseCandidate: any | null = null;
    let repairFieldPath: string | null = null;
    const repairFieldRoot = '剧情行动提交前完整响应';
    let lastNarrativeError: Error | null = null;
    for (let attempt = 1; attempt <= 5; attempt++) {
        let candidate = await aiService.generateNextGameData(currentStoryTextHistory, prompt, protagonist, followedNPCs, storyDirectives, isNsfw, webSearchEnabled, aiConfig, targets, isInteraction, options.trackedGoal, options.hoursToAdvance, storyInteractionTargetChars, `${protocolPrefix}\n${repairContext}`);
        if (repairBaseCandidate) {
            if (repairFieldPath) {
                const singleFieldRepair = prepareSingleFieldTextRepair(repairBaseCandidate, candidate, repairFieldPath, repairFieldRoot);
                if (!singleFieldRepair) { lastNarrativeError = new Error(`剧情修正未能只修改违规字段 ${repairFieldPath}；本轮候选已拒绝。`); continue; }
                candidate = isNarrativeTextPath(singleFieldRepair.path, false)
                    ? preserveTargetedNarrativeRepair(repairBaseCandidate, singleFieldRepair, isInteraction, false)
                    : applySingleFieldTextRepair(repairBaseCandidate, singleFieldRepair);
                if (!candidate) { lastNarrativeError = new Error(`剧情违规字段 ${repairFieldPath} 无法在保留其他字段的前提下安全修正；本轮候选已拒绝。`); continue; }
            } else {
                const preserved = preserveStoryCandidate(repairBaseCandidate, candidate, isInteraction);
                if (!preserved) { lastNarrativeError = new Error('剧情修正候选改变了合规句子边界或文本结构；已拒绝整段替换并继续下一轮。'); continue; }
                candidate = preserved;
            }
        }
        try { assertGeneratedWorldPayload(candidate, '剧情行动提交前完整响应'); }
        catch (error) {
            if (!(error instanceof WorldContentPolicyError)) throw error;
            lastNarrativeError = error;
            repairBaseCandidate = candidate;
            repairFieldPath = error.fieldPath;
            if (attempt < 5) repairContext = buildWorldContentRepairInstruction(candidate, error, '剧情行动完整响应', attempt);
            continue;
        }
        const textValidation = validateAndSanitize(candidate.storySegment.story || '');
        if (!textValidation.isValid) {
            lastNarrativeError = new Error(`剧情文本未通过既有禁词校验：${textValidation.errors.join('；')}`);
            repairBaseCandidate = candidate;
            repairFieldPath = null;
            if (attempt < 5) repairContext = buildLegacyValidatorRepairInstruction(candidate, textValidation.errors, '剧情文本', attempt);
            continue;
        }
        const report = getStorySegmentDualModeReport(candidate.storySegment, isInteraction);
        if (!report.result.ok) {
            lastNarrativeError = new Error(`剧情行动文本未通过双模式规则校验（${report.result.step}）：${report.result.message}${report.result.hits?.length ? `；命中：${report.result.hits.join('、')}` : ''}`);
            repairBaseCandidate = candidate;
            repairFieldPath = null;
            if (attempt < 5) repairContext = buildDualModeRepairInstruction(candidate.storySegment, report, '剧情行动文本', attempt, candidate);
            continue;
        }
        nextSegment = candidate.storySegment;
        updatedProtagonist = candidate.protagonist;
        acceptedDualModeResult = report.result;
        acceptedTextValidation = textValidation;
        lastNarrativeError = null;
        break;
    }
    if (!nextSegment || !updatedProtagonist) throw new Error(`${lastNarrativeError?.message || '剧情文本未通过规则校验'}。已使用 5 次增量修正机会，内容未写入游戏状态。`);
    
    const validationResult = acceptedTextValidation;
    if (!validationResult) throw new Error('剧情文本缺少已通过的禁词校验回执，已拒绝提交。');
    const worldNarrative = sanitizeNarrativeWorldText(rewriteAnimalForbidden(validationResult.sanitizedText || nextSegment.story));
    nextSegment.story = worldNarrative.text;
    validationResult.sanitizedText = worldNarrative.text;
    if (worldNarrative.removedSentences) {
        console.warn('[world-content-policy] omitted prohibited world-setting sentences', { hits: worldNarrative.hits, removed: worldNarrative.removedSentences });
    }
    enforceSegmentWorldPolicy(nextSegment as StorySegment, !isInteraction);
    if (!validationResult.isValid) {
        console.warn('AI response contained violations which were automatically sanitized:', validationResult.errors);
    }
    // The full response was checked before processing; this verifies the final
    // normalized text again and never stores a failed draft.
    const dualResult = acceptedDualModeResult;
    if (!dualResult?.ok) throw new Error('剧情文本未通过双模式规则校验；本次内容已拒绝，未写入游戏状态。');
    try {
        auditAppend({
            ts: Date.now(),
            mode: isInteraction ? 'erotic' : 'story',
            intent: (prompt || '').slice(0, 80),
            dualMode: { ok: !!dualResult.ok, step: dualResult.step || '', message: dualResult.message || '' },
            actionRequest: options.request ? {
                requestId: options.request.requestId,
                source: options.request.source,
                schemaVersion: options.request.schemaVersion,
                actionKind: options.request.actionKind,
            } : undefined,
        });
    } catch {}

    // **天门法则** - 在数据进入系统前净化
    const validCharactersInScene = (nextSegment.charactersInScene || []).filter(
        c => c && c.name && typeof c.name === 'string' && c.name.trim() !== ''
    );
    nextSegment.charactersInScene = validCharactersInScene;

    // **因果涟漪** - 确保新出现的角色被系统记录
    const sceneNames: string[] = [];
    for (const charInfo of validCharactersInScene) {
        const g = canonicalizeGender(charInfo.gender || inferGenderFromText(charInfo.name, (nextSegment?.story || validationResult?.sanitizedText || '')));
        await _ensureCharacterExists(charInfo.name, g);
        sceneNames.push(charInfo.name);
    }
    const pro = useCharacterStore.getState().getProtagonist();
    if (pro) sceneNames.push(pro.name);
    await markCharactersAsMet(sceneNames);
    // 将在场已关注角色登记进名称匹配的势力成员名单
    try {
        const followed = useCharacterStore.getState().getFollowedNPCs().map(c => c.name);
        const sceneNames = validCharactersInScene.map(c => c.name).filter(n => followed.includes(n) || true);
        const { countries, _internal_setCountries } = useWorldStore.getState() as any;
        if (countries?.length && sceneNames.length) {
            const chars = useCharacterStore.getState().getAllCharacters();
            const next = mapWorldFactions(countries, (faction: any) => {
                const toAdd = sceneNames.filter(n => {
                    const ch = chars.find(c => c.name === n);
                    if (!ch) return false;
                    const effectiveProfile = buildCharacterBehaviorProfile(ch);
                    const blob = `${effectiveProfile.description}|${effectiveProfile.personalityTraitsText}|${effectiveProfile.preferences.text}|${(ch.relationships||[]).map((r:any)=>r.type).join(',')}`;
                    return blob.includes(faction.name) || (faction.members || []).includes(n);
                });
                if (!toAdd.length) return faction;
                return { ...faction, members: Array.from(new Set([...(faction.members || []), ...toAdd])) };
            });
            await _internal_setCountries(next);
        }
    } catch (e) { console.warn('faction member register', e); }


    let segmentWithId = { ...nextSegment, story: validationResult.sanitizedText, id: crypto.randomUUID(), isInteractionSegment: isInteraction };
    try {
        const pc = postcheckWorld();
        if (!pc.ok) console.warn('[postcheck]', pc.issues);
    } catch {}


    if (isInteraction) {
        // Existing interaction-mode adjudication and character update behavior is intentionally retained.
        const mergedProtagonist = mergeAiCharacterUpdate(protagonist, updatedProtagonist);
        const finalProtagonist = sanitizeAndCalculateStats(mergedProtagonist, protagonist);
        _internal_updateCharacter(protagonist.characterId || protagonist.name, finalProtagonist);
    } else {
        const proposal = createNarrativeActionProposal({
            requestId: options.request?.requestId || `legacy-story-${Date.now()}`,
            mode: 'story', intent: prompt, narrativeDraft: validationResult.sanitizedText || nextSegment.story,
            targetCharacterId: protagonist.characterId || '', legacyCharacterUpdate: updatedProtagonist,
        });
        const proposalValidation = validateActionProposal(proposal, getAllCharacters().map(character => character.characterId || '').filter(Boolean));
        if (!proposalValidation.ok) throw new Error(`AI 行动提案未通过检查：${proposalValidation.errors.join('；')}`);
        const approvedCharacter = applyActionProposalProfilePatch(protagonist, proposal);
        const approvedPatch: Partial<Character> = {};
        const profileMemory = ensureCharacterProfileMemory(protagonist, useGameStore.getState().gameTimeInHours);
        const currentProfile = { ...profileMemory.current };
        const proposedDescription = extractCurrentProfileText(profileMemory.initial.description, approvedCharacter.description);
        const proposedPersonality = extractCurrentProfileText(profileMemory.initial.personalityTraitsText, approvedCharacter.personalityTraitsText);
        if (proposedDescription) currentProfile.description = proposedDescription;
        if (proposedPersonality) currentProfile.personalityTraitsText = proposedPersonality;
        if (proposedDescription || proposedPersonality) approvedPatch.profileMemory = { ...profileMemory, current: currentProfile };
        if (approvedCharacter.motivation !== protagonist.motivation) approvedPatch.motivation = approvedCharacter.motivation;
        if (Object.keys(approvedPatch).length) _internal_updateCharacter(protagonist.characterId || protagonist.name, approvedPatch);
        try { auditAppend({ ts: Date.now(), mode: 'story', intent: prompt.slice(0, 2000), actionProposal: { proposalId: proposal.proposalId, accepted: true, changes: proposal.changes.length } }); } catch {}
    }
    
    if (options.request?.dualCultivationScene) {
        if (!isInteraction) throw new Error('双修场景不能写入剧情模式。');
        const refreshedPlan = resolveAuthoritativeDualCultivationPlan(options.request);
        if (!refreshedPlan) throw new Error('双修场景权威计算计划缺失。');
        segmentWithId = {
            ...segmentWithId,
            dualCultivationScene: {
                schemaVersion: 1,
                ...refreshedPlan,
                protagonist: { ...refreshedPlan.protagonist, selectedAbilityIds: [...refreshedPlan.protagonist.selectedAbilityIds], selectedAbilityNames: [...refreshedPlan.protagonist.selectedAbilityNames] },
                participants: refreshedPlan.participants.map(row => ({ ...row, selectedAbilityIds: [...row.selectedAbilityIds], selectedAbilityNames: [...row.selectedAbilityNames] })),
            },
        };
    }

    if (nextSegment.itemsInScene && nextSegment.itemsInScene.length > 0) {
        const processedItems = nextSegment.itemsInScene.map((itemDesc: NonNullable<StorySegment['itemsInScene']>[number]) => {
            const { stats, value, charmBonus, eroticTags } = systemCalculator.calculateItemStats(itemDesc);
            return { ...itemDesc, id: crypto.randomUUID(), stats, value, charmBonus, eroticTags } as Item;
        });
        await useInventoryStore.getState()._internal_addItems(processedItems);
    }

    // Persist scene participation for protagonist and named NPCs before the
    // story segment remains the final write in this transaction. Queue the exact
    // same immutable segment for the append-only archive before updating the
    // bounded 80-scene GameStore window; otherwise ordinary story/interaction
    // turns can be lost when a same-turn batch exceeds that UI window.
    const archivedParticipantIds = recordCommittedSceneTimeline(
        segmentWithId,
        isInteraction ? 'interaction' : 'story',
        selectedTargetNames,
    );
    useStoryArchiveStore.getState().queuePendingSegment(segmentWithId, archivedParticipantIds, useGameStore.getState().gameTimeInHours);
    // Commit the narrative without waiting for optional TTS. Speech is generated
    // only after the authoritative game turn has committed, so a slow/failing
    // speech provider can never roll back already accepted story text.
    _addStorySegment(segmentWithId);

    // Keep the generated scene as the last write in this transaction.
    // Affinity and relation-graph projections run in their own post-commit scope.
    const allCharsForAffinity = useCharacterStore.getState().getAllCharacters();

    // Status-card AI is deliberately detached from the story transaction. The
    // caller schedules this projection only after the narrative turn is committed.
    let statusRefresh: PostCommitEroticStatusRefresh | undefined;
    if (isInteraction) {
        const femaleTargets = selectedTargetNames
            .map(name => allCharsForAffinity.find(character => character.name === name))
            .filter((character): character is Character => !!character && isFemaleSex(character.gender))
            .map(character => ({ identity: character.characterId || character.name, name: character.name }));
        if (femaleTargets.length > 0) {
            statusRefresh = { segmentId: segmentWithId.id, storyText: segmentWithId.story || '', targets: femaleTargets };
        }
    }
    // Keep both mode selectors intact. Switching to story mode must not erase the
    // previously selected erotic-mode targets; each entry point keeps its own UI selection.
    return { segmentId: segmentWithId.id, storyText: segmentWithId.story || '', speechEligible: isInteraction, statusRefresh } satisfies NarrativeActionOutcome;
}

async function processSimulationAction(prompt: string, daysToAdvance: number) {
    const { aiConfig } = useSettingsStore.getState();
    const { getProtagonist, sanitizeAndCalculateStats, _internal_addOrUpdateCharacter, _internal_updateCharacter } = useCharacterStore.getState();
    const { _setError, clearError } = useGameStore.getState();
    
    const result = await aiService.simulateWorldAction(prompt, daysToAdvance, getProtagonist()!, aiConfig);

    if (result.protagonistUpdate) {
        _internal_updateCharacter(getProtagonist()!.characterId || getProtagonist()!.name, result.protagonistUpdate);
    }
    if (result.worldUpdate) {
        await useWorldStore.getState()._internal_applyWorldUpdate(result.worldUpdate);
    }
    if (result.newNpcs && result.newNpcs.length > 0) {
        result.newNpcs.forEach(npc => {
            const finalNpc = sanitizeAndCalculateStats(npc, {});
            _internal_addOrUpdateCharacter(finalNpc);
        });
    }

    _setError(result.message);
    setTimeout(() => clearError(), 5000);
}

async function processAdjudicationAction(prompt: string, selectedTargetIds?: string[], selectedTargetNames?: string[]) {
    const { aiConfig } = useSettingsStore.getState();
    const { getProtagonist, getFollowedNPCs, _internal_updateCharacter } = useCharacterStore.getState();
    const { _setError, clearError } = useGameStore.getState();
    const targetNames = selectedTargetNames || useInteractionStore.getState().interactionTargets;
    const targets = getFollowedNPCs().filter(npc => selectedTargetIds?.length
        ? selectedTargetIds.includes(npc.characterId || '')
        : targetNames.includes(npc.name));

    const result = await aiService.adjudicateInteractionAction(prompt, getProtagonist()!, targets, aiConfig);

    if (result.protagonistUpdate) {
        _internal_updateCharacter(getProtagonist()!.characterId || getProtagonist()!.name, result.protagonistUpdate);
    }
    if (result.targetsUpdate && result.targetsUpdate.length > 0) {
        for(const targetUpdate of result.targetsUpdate) {
            if (targetUpdate.name) {
                _internal_updateCharacter(targetUpdate.name, targetUpdate);
            }
        }
    }
    
    _setError(result.message);
    setTimeout(() => clearError(), 3000);
}


export async function processPlayerAction(prompt: string, isInteraction: boolean, options: ActionOptions): Promise<boolean> {
    const { _setLoading, _setError, clearError } = useGameStore.getState();
    const protagonist = useCharacterStore.getState().getProtagonist();

    if (!protagonist) {
        if (options.turnTransactionId) {
            try {
                assertActiveTurnTransaction(options.turnTransactionId);
                await rollbackTurnTransaction(options.turnTransactionId);
            } catch (rollbackError) {
                console.error('缺少主角时回退预创建事务失败', rollbackError);
            }
        }
        _setError('角色未设定，无法继续。');
        return false;
    }

    let transactionId = options.turnTransactionId;
    let mayRollbackTransaction = false;
    let ownsLoadingState = false;
    let turnCommitted = false;
    let narrativeOutcome: NarrativeActionOutcome | null = null;
    try {
        // The first transaction contains the accepted narrative and its authoritative
        // character/item/relationship writes. Its durable commit is the point after
        // which no optional projection or world scheduler may erase the new scene.
        if (!transactionId) {
            transactionId = await beginTurnTransaction(isInteraction ? 'interaction' : 'story');
            mayRollbackTransaction = true;
        } else {
            assertActiveTurnTransaction(transactionId);
            mayRollbackTransaction = true;
        }

        _setLoading(true, options.generateText ? 'AI 正在思考...' : '正在模拟世界变化...');
        ownsLoadingState = true;
        if (isInteraction) {
            useInteractionStore.setState({ lastInteractionPrompt: prompt });
        }
        clearError();

        if (options.generateText) {
            narrativeOutcome = await processNarrativeAction(prompt, isInteraction, options) || null;
        } else if (isInteraction) {
            await processAdjudicationAction(prompt, options.targetCharacterIds, options.targetNames);
        } else {
            await processSimulationAction(prompt, Math.floor(options.hoursToAdvance / 24));
        }

        if (options.onNarrativePrepared && !narrativeOutcome) {
            throw new Error('GAME_ACTION_EXPECTED_NARRATIVE_BUT_NONE_CREATED');
        }
        if (narrativeOutcome) {
            // Receipt writes are part of the same transaction as the scene itself.
            // If the callback fails, the scene and all its authoritative changes roll back together.
            await options.onNarrativePrepared?.({
                segmentId: narrativeOutcome.segmentId,
                storyText: narrativeOutcome.storyText,
            });
            await commitTurnTransaction(transactionId!);
            transactionId = undefined;
            turnCommitted = true;

            // Both optional projections are started independently after the narrative
            // commit. Neither is awaited by the other, the video player, or world time.
            schedulePostCommitEroticSpeech(narrativeOutcome);
            if (narrativeOutcome.statusRefresh) {
                schedulePostCommitEroticStatusRefresh(narrativeOutcome.statusRefresh);
            }

            // Affinity/relation projection and world simulation each receive a separate
            // hidden rollback point; neither may revoke the accepted story segment.
            await projectCommittedNarrativeRelationships(
                narrativeOutcome, isInteraction ? 'interaction' : 'story',
            );
            await advanceWorldAfterCommittedNarrative(
                options.hoursToAdvance, isInteraction ? 'interaction' : 'story', narrativeOutcome.segmentId,
            );
        } else {
            // Non-narrative simulation/adjudication preserves the original single
            // transaction semantics because there is no accepted story segment to retain.
            await advanceTimeAndWorld(options.hoursToAdvance);
            await commitTurnTransaction(transactionId!);
            transactionId = undefined;
            turnCommitted = true;
        }
        return true;
    } catch (err) {
        console.error(err);
        const message = err instanceof Error ? err.message : '执行操作时发生未知错误。';
        let rollbackMessage = '';
        if (transactionId && mayRollbackTransaction && !turnCommitted) {
            try {
                await rollbackTurnTransaction(transactionId);
            } catch (rollbackError) {
                rollbackMessage = rollbackError instanceof Error ? rollbackError.message : String(rollbackError);
                console.error('回合自动回滚失败', rollbackError);
            }
        }
        _setError(rollbackMessage ? `${message}；自动恢复未能完成：${rollbackMessage}` : message);
        return false;
    } finally {
        if (ownsLoadingState) _setLoading(false);
    }
}

export async function handleStoryCruiseAction(
    prompt: string,
    options: { targetNames?: string[]; targetCharacterIds?: string[]; request?: GameActionRequest } = {},
): Promise<boolean> {
    const { _setLoading, _setError, clearError, _setStoryCruising, storyHistory, _addStorySegment } = useGameStore.getState();
    const { isNsfw, storyDirectives, webSearchEnabled, aiConfig } = useSettingsStore.getState();
    const { getProtagonist, getFollowedNPCs, sanitizeAndCalculateStats, _internal_updateCharacter, getAllCharacters } = useCharacterStore.getState();
    const { getTrackedGoal } = useJournalStore.getState();
    const { storyInteractionTargets: storyTargets } = useInteractionStore.getState();
    const selectedStoryTargetNames = options.targetNames ?? storyTargets;

    let transactionId: string | null = null;
    let ownsLoadingState = false;
    try {
        transactionId = await beginTurnTransaction('cruise');
        _setLoading(true, "天道巡航中，AI正在构思...");
        ownsLoadingState = true;
        _setStoryCruising(true);
        clearError();
        const protagonist = getProtagonist()!;
        const followedNPCs = getFollowedNPCs();
        const selectedStoryTargetIds = options.targetCharacterIds || getAllCharacters().filter(c => selectedStoryTargetNames.includes(c.name)).map(c => c.characterId || '').filter(Boolean);
        const storyInteractionTargetChars = getAllCharacters().filter(c => selectedStoryTargetIds.includes(c.characterId || ''));
        const trackedGoal = options.request ? options.request.trackedGoal : getTrackedGoal();
        const hoursToAdvance = options.request ? options.request.hoursToAdvance : 4; // Preserve the existing default cruise duration
        const cruiseTickSlices = planStoryCruiseTickSlices(hoursToAdvance);
        const cruiseRequestId = options.request?.requestId || transactionId || `story-cruise:${Date.now()}`;
        const cruiseProtocol = buildRuleProtocol({
            mode: 'cruise',
            intent: prompt,
            scenePresence: [...followedNPCs.map(x => x.name), ...storyInteractionTargetChars.map(x => x.name)],
            authoritySummary: `${protagonist.name}|${protagonist.gender}|境界=${(protagonist.combatStats as any)?.cultivationLevel?.name || ''}`,
        });
        const cruiseProtocolPrefix = `${protocolSystemPrefix(cruiseProtocol)}\n${WORLD_CONTENT_POLICY_PROMPT}`;
        try {
            auditAppend({
                ts: Date.now(),
                mode: 'story',
                intent: prompt.slice(0, 80),
                actionKind: 'story-cruise',
                actionRequest: options.request ? {
                    requestId: options.request.requestId,
                    source: options.request.source,
                    schemaVersion: options.request.schemaVersion,
                    actionKind: options.request.actionKind,
                } : undefined,
            });
        } catch {}

        let storySegments: Omit<StorySegment, 'id'>[] | null = null;
        let updatedProtagonist: Character | null = null;
        let cruiseRepairContext = '';
        let cruiseRepairBaseCandidate: any | null = null;
        let cruiseRepairFieldPath: string | null = null;
        const cruiseRepairFieldRoot = '剧情巡航提交前完整响应';
        let acceptedCruiseTextValidations = new Map<number, ReturnType<typeof validateAndSanitize>>();
        let lastCruiseError: Error | null = null;
        for (let attempt = 1; attempt <= 5; attempt++) {
            let candidate = await aiService.generateStoryCruiseGameData(
                storyHistory.map(s => s.story).join('\n\n'), prompt, protagonist, followedNPCs,
                storyDirectives, isNsfw, webSearchEnabled, aiConfig, trackedGoal, hoursToAdvance,
                storyInteractionTargetChars, `${cruiseProtocolPrefix}\n${cruiseRepairContext}`
            );
            if (cruiseRepairBaseCandidate) {
                if (cruiseRepairFieldPath) {
                    const singleFieldRepair = prepareSingleFieldTextRepair(cruiseRepairBaseCandidate, candidate, cruiseRepairFieldPath, cruiseRepairFieldRoot);
                    if (!singleFieldRepair) { lastCruiseError = new Error(`巡航修正未能只修改违规字段 ${cruiseRepairFieldPath}；本轮候选已拒绝。`); continue; }
                    candidate = isNarrativeTextPath(singleFieldRepair.path, true)
                        ? preserveTargetedNarrativeRepair(cruiseRepairBaseCandidate, singleFieldRepair, false, true)
                        : applySingleFieldTextRepair(cruiseRepairBaseCandidate, singleFieldRepair);
                    if (!candidate) { lastCruiseError = new Error(`巡航违规字段 ${cruiseRepairFieldPath} 无法在保留其他字段的前提下安全修正；本轮候选已拒绝。`); continue; }
                } else {
                    const preserved = preserveCruiseCandidate(cruiseRepairBaseCandidate, candidate);
                    if (!preserved) { lastCruiseError = new Error('巡航修正候选改变了合规幕的句子边界或文本结构；已拒绝整组替换并继续下一轮。'); continue; }
                    candidate = preserved;
                }
            }
            try { assertGeneratedWorldPayload(candidate, '剧情巡航提交前完整响应'); }
            catch (error) {
                if (!(error instanceof WorldContentPolicyError)) throw error;
                lastCruiseError = error;
                cruiseRepairBaseCandidate = candidate;
                cruiseRepairFieldPath = error.fieldPath;
                if (attempt < 5) cruiseRepairContext = buildWorldContentRepairInstruction(candidate, error, '剧情巡航完整响应', attempt);
                continue;
            }
            const segments = Array.isArray(candidate.storySegments) ? candidate.storySegments : [];
            const textValidations = segments.map(segment => validateAndSanitize(segment.story || ''));
            const invalidTextIndex = textValidations.findIndex(result => !result.isValid);
            if (invalidTextIndex >= 0) {
                const validation = textValidations[invalidTextIndex];
                lastCruiseError = new Error(`巡航第 ${invalidTextIndex + 1} 幕未通过既有禁词校验：${validation.errors.join('；')}`);
                cruiseRepairBaseCandidate = candidate;
                cruiseRepairFieldPath = null;
                if (attempt < 5) cruiseRepairContext = [buildLegacyValidatorRepairInstruction(candidate, validation.errors, `巡航第 ${invalidTextIndex + 1} 幕`, attempt), `只修正第 ${invalidTextIndex + 1} 幕的 story 字段，其他幕原样保留。`].join('\n');
                continue;
            }
            const failedIndex = segments.findIndex(segment => !getStorySegmentDualModeReport(segment, false).result.ok);
            if (failedIndex >= 0) {
                const failedSegment = segments[failedIndex];
                const report = getStorySegmentDualModeReport(failedSegment, false);
                lastCruiseError = new Error(`巡航第 ${failedIndex + 1} 幕未通过双模式规则校验（${report.result.step}）：${report.result.message}${report.result.hits?.length ? `；命中：${report.result.hits.join('、')}` : ''}`);
                cruiseRepairBaseCandidate = candidate;
                cruiseRepairFieldPath = null;
                if (attempt < 5) cruiseRepairContext = [buildDualModeRepairInstruction(failedSegment, report, `巡航第 ${failedIndex + 1} 幕`, attempt, candidate), `仅修正第 ${failedIndex + 1} 幕；其他通过校验的幕内容必须原样保留。上一版全部幕文本：${JSON.stringify(segments.map(segment => ({ story: segment.story, choices: segment.choices, interactionChoices: segment.interactionChoices })))}`].join('\n');
                continue;
            }
            storySegments = candidate.storySegments;
            acceptedCruiseTextValidations = new Map(textValidations.map((result, index) => [index, result]));
            updatedProtagonist = candidate.protagonist;
            lastCruiseError = null;
            break;
        }
        if (!storySegments || !updatedProtagonist) throw new Error(`${lastCruiseError?.message || '巡航文本未通过规则校验'}。已使用 5 次增量修正机会，巡航未写入游戏状态。`);

        if (!storySegments || !Array.isArray(storySegments) || storySegments.length === 0) {
            throw new Error("AI未能返回有效的故事序列。巡航已中止。");
        }

        const proposal = createNarrativeActionProposal({
            requestId: options.request?.requestId || `legacy-cruise-${Date.now()}`,
            mode: 'story', intent: prompt, narrativeDraft: storySegments.map(segment => segment.story || '').join('\n\n'),
            targetCharacterId: protagonist.characterId || '', legacyCharacterUpdate: updatedProtagonist,
        });
        const proposalValidation = validateActionProposal(proposal, getAllCharacters().map(character => character.characterId || '').filter(Boolean));
        if (!proposalValidation.ok) throw new Error(`巡航行动提案未通过检查：${proposalValidation.errors.join('；')}`);
        const approvedCharacter = applyActionProposalProfilePatch(protagonist, proposal);
        const approvedPatch: Partial<Character> = {};
        const profileMemory = ensureCharacterProfileMemory(protagonist, useGameStore.getState().gameTimeInHours);
        const currentProfile = { ...profileMemory.current };
        const proposedDescription = extractCurrentProfileText(profileMemory.initial.description, approvedCharacter.description);
        const proposedPersonality = extractCurrentProfileText(profileMemory.initial.personalityTraitsText, approvedCharacter.personalityTraitsText);
        if (proposedDescription) currentProfile.description = proposedDescription;
        if (proposedPersonality) currentProfile.personalityTraitsText = proposedPersonality;
        if (proposedDescription || proposedPersonality) approvedPatch.profileMemory = { ...profileMemory, current: currentProfile };
        if (approvedCharacter.motivation !== protagonist.motivation) approvedPatch.motivation = approvedCharacter.motivation;
        if (Object.keys(approvedPatch).length) _internal_updateCharacter(protagonist.characterId || protagonist.name, approvedPatch);
        try { auditAppend({ ts: Date.now(), mode: 'story', intent: prompt.slice(0, 2000), actionProposal: { proposalId: proposal.proposalId, accepted: true, changes: proposal.changes.length } }); } catch {}

        const allAffinityChanges: StorySegment['affinityChanges'] = [];
        const committedCruiseSegments: StorySegment[] = [];

        for (let i = 0; i < storySegments.length; i++) {
            if (!useGameStore.getState().isStoryCruising) {
                console.log("天道巡航被玩家中断。");
                break;
            }

            _setLoading(true, `天道巡航中... 正在呈现第 ${storyHistory.length + 1} 幕`);
            
            const segment = storySegments[i];
            const validationResult = acceptedCruiseTextValidations.get(i);
            if (!validationResult) throw new Error(`巡航第 ${i + 1} 幕缺少已通过的禁词校验回执，已拒绝提交。`);
            const worldNarrative = sanitizeNarrativeWorldText(rewriteAnimalForbidden(validationResult.sanitizedText));
            segment.story = worldNarrative.text;
            validationResult.sanitizedText = segment.story;
            if (worldNarrative.removedSentences) console.warn('[world-content-policy] cruise sentences omitted', { hits: worldNarrative.hits });
            enforceSegmentWorldPolicy(segment as StorySegment);

            const validChars = (segment.charactersInScene || []).filter(c => c && c.name && typeof c.name === 'string' && c.name.trim() !== '');
            segment.charactersInScene = validChars;
            for (const charInfo of validChars) {
                await _ensureCharacterExists(charInfo.name, charInfo.gender);
            }

            if (segment.itemsInScene && segment.itemsInScene.length > 0) {
                const processedItems = segment.itemsInScene.map(itemDesc => forgeItem(itemDesc));
                await useInventoryStore.getState()._internal_addItems(processedItems);
            }

            if (segment.affinityChanges) {
                allAffinityChanges.push(...segment.affinityChanges);
            }

            const segmentWithId = { ...segment, id: crypto.randomUUID(), isInteractionSegment: false };
            const archivedParticipantIds = recordCommittedSceneTimeline(segmentWithId, 'cruise');
            useStoryArchiveStore.getState().queuePendingSegment(segmentWithId, archivedParticipantIds, useGameStore.getState().gameTimeInHours);
            _addStorySegment(segmentWithId);
            committedCruiseSegments.push(segmentWithId);

            if (i < storySegments.length - 1) {
                await new Promise(resolve => setTimeout(resolve, 1500));
            }
        }

        const beforeCruiseAffinityProjection = useCharacterStore.getState().getAllCharacters();
        const combinedSegmentForAffinityUpdate = { id: 'cruise-summary', story: '', choices: [], affinityChanges: allAffinityChanges };
        interactionEngine.updateAffinitiesFromStory(combinedSegmentForAffinityUpdate, beforeCruiseAffinityProjection);
        for (const committedSegment of committedCruiseSegments) {
            await applyNarrativeRelationshipChanges(committedSegment);
        }
        await synchronizeChangedAffinityEdgesFromCharacters(beforeCruiseAffinityProjection);
        
        // Cruise is a long span, but each 24-hour slice reuses the normal
        // authoritative Tick so daily NPC schedules, work, social and task budgets
        // are revisited. Every slice remains inside this one outer cruise transaction.
        await executeStoryCruiseTickPlan(cruiseTickSlices, cruiseRequestId, async (slice, commandId) => {
            await advanceTimeAndWorld(slice.hours, {
                commandId,
                emitNarrativeWorldEvents: slice.emitNarrativeWorldEvents,
            });
        });
        if (transactionId) await commitTurnTransaction(transactionId);
        return true;

    } catch (err) {
        console.error("Error during Story Cruise:", err);
        const message = err instanceof Error ? err.message : '天道巡航时发生未知错误。';
        if (transactionId) {
            try { await rollbackTurnTransaction(transactionId); }
            catch (rollbackError) { console.error('巡航回滚失败', rollbackError); }
        }
        _setError(message);
        return false;
    } finally {
        if (ownsLoadingState) {
            _setLoading(false);
            _setStoryCruising(false);
        }
    }
}

// ==================================
//  “天道”入口：社会关系管理
// ==================================

export async function establishEroticRelationship(targetName: string, relationshipType: string, prompt: string) {
    const { getProtagonist, getFollowedNPCs } = useCharacterStore.getState();
    const protagonist = getProtagonist();
    const targetNpc = getFollowedNPCs().find(npc => npc.name === targetName);

    if (!protagonist || !targetNpc || !isFemaleSex(targetNpc.gender)) {
        useGameStore.getState()._setError('情爱关系只能由主角与已关注的女性 NPC 缔结。');
        return;
    }
    if (!relationshipType?.trim() || relationshipType.trim().length > 64) {
        useGameStore.getState()._setError('关系类型无效。');
        return;
    }

    const transactionId = await beginTurnTransaction('interaction');
    try {
        // One authoritative relation edge and one pair of directed values. The
        // relationship type determines only the initial bonus (+10/+20/0).
        await syncRelationshipPair(protagonist.name, targetNpc.name, [relationshipType.trim()]);
        const fullPrompt = `[你与 ${targetName} 结为 ${relationshipType.trim()} 关系。你对 ${targetName} ${prompt}]`;
        await processPlayerAction(fullPrompt, true, { generateText: true, hoursToAdvance: 1, trackedGoal: null, turnTransactionId: transactionId });
    } catch (error) {
        try { await rollbackTurnTransaction(transactionId); } catch (rollbackError) { console.error('关系创建回滚失败', rollbackError); }
        throw error;
    }
}

export async function followNewNpc(npcName: string, npcGender: string): Promise<void> {
    const { _setError, clearError } = useGameStore.getState();
    const initial = useCharacterStore.getState().getAllCharacters().find(character => character.name === npcName);
    try {
        await executeAuthoritativeMutation({
            mode: 'story', commandType: 'character.update',
            actorId: useCharacterStore.getState().getProtagonist()?.characterId || 'system',
            targetId: initial?.characterId || null,
            origin: 'character:follow',
            parameters: { characterName: npcName, operation: 'follow' },
            // Character creation/profile completion can itself perform several store writes.
            // Keep those writes inside this one outer rollback snapshot.
            beforeExecute: async () => { await _ensureCharacterExists(npcName, npcGender); },
            mutate: () => {
                const current = useCharacterStore.getState();
                const character = current.getAllCharacters().find(item => item.name === npcName);
                if (!character) throw new Error(`无法关注角色 ${npcName}：角色资料未建立`);
                if (!character.isFollowed) current._internal_updateCharacter(character.characterId || character.name, { isFollowed: true }, { origin: 'character:follow:store' });
                return { characterId: character.characterId || character.name, isFollowed: true };
            },
        });
        _setError(useCharacterStore.getState().getAllCharacters().find(character => character.name === npcName)?.isFollowed
            ? `已关注 ${npcName}。` : `未能关注 ${npcName}。`);
        setTimeout(clearError, 3000);
    } catch (error) {
        _setError(error instanceof Error ? error.message : `关注 ${npcName} 失败`);
    }
}

export async function unfollowNpc(npcName: string): Promise<void> {
    const { _setError, clearError } = useGameStore.getState();
    const current = useCharacterStore.getState();
    if (current.getProtagonist()?.name === npcName) {
        _setError('不能取消关注主角。');
        setTimeout(clearError, 3000);
        return;
    }
    const initial = current.getAllCharacters().find(character => character.name === npcName);
    if (!initial) return;
    try {
        await executeAuthoritativeMutation({
            mode: 'story', commandType: 'character.update',
            actorId: current.getProtagonist()?.characterId || 'system',
            targetId: initial.characterId || initial.name,
            origin: 'character:unfollow',
            parameters: { characterId: initial.characterId || initial.name, characterName: npcName, operation: 'unfollow' },
            mutate: () => {
                const latest = useCharacterStore.getState().getAllCharacters().find(character => (character.characterId || character.name) === (initial.characterId || initial.name));
                if (!latest || latest.name !== npcName) throw new Error('取消关注时角色身份已变化，拒绝写入');
                if (latest.isFollowed) useCharacterStore.getState()._internal_updateCharacter(latest.characterId || latest.name, { isFollowed: false }, { origin: 'character:unfollow:store' });
                const interaction = useInteractionStore.getState();
                interaction.removeInteractionTarget(npcName);
                interaction.removeStoryInteractionTarget(npcName);
                return { characterId: latest.characterId || latest.name, isFollowed: false };
            },
        });
        _setError(`已取消关注 ${npcName}。`);
        setTimeout(clearError, 3000);
    } catch (error) {
        _setError(error instanceof Error ? error.message : `取消关注 ${npcName} 失败`);
    }
}


/** 大事记确认：不流逝时间、不写新场景，仅根据描述尽量更新世界/生成相关 NPC */
export async function applyChronicleSilent(description: string) {
    const { _setLoading, _setError, clearError, storyHistory } = useGameStore.getState();
    const { aiConfig } = useSettingsStore.getState();
    if (!description?.trim()) return;
    const joinsParentTransaction = hasActiveTurnTransaction();
    const ownsLoadingState = !joinsParentTransaction;

    try {
        await executeAuthoritativeMutation({
            mode: 'story', commandType: 'world.events.add',
            actorId: useCharacterStore.getState().getProtagonist()?.characterId || 'system',
            origin: 'chronicle:silent-apply',
            parameters: { description: description.trim(), advancesScene: false },
            beforeExecute: async () => {
                // The authoritative snapshot is captured before the loading flag
                // changes. NPC creation, profile writes and event projections all
                // join this same chronicle transaction.
                if (ownsLoadingState) _setLoading(true, '正在根据大事记更新世界（无场景推进）...');
                let events: string[] = [];
                try {
                    events = await aiService.generateWorldEvents(
                        storyHistory.map(s => s.story).join('\n\n') + '\n\n【已确认大事记】' + description,
                        useCharacterStore.getState().getProtagonist()!,
                        useCharacterStore.getState().getFollowedNPCs(),
                        aiConfig,
                    ) || [];
                } catch (generationError) {
                    // Only model generation remains best-effort. Any subsequent
                    // authoritative Store/persistence error must abort this command.
                    console.warn('chronicle world-event generation', generationError);
                }
                const turn = storyHistory.length || 1;
                if (events.length) {
                    for (const eventDescription of events) {
                        await useWorldStore.getState()._internal_addWorldEvents(turn, [`（衍生）${eventDescription}`]);
                    }
                }

                // 选美等：简单启发式生成女 NPC。 The placeholder, generated
                // character details, and optional status card join this outer txn.
                if (/选美|佳丽|小姐/.test(description)) {
                    const names = ['苏倾城', '沈婉清', '白夜薇'];
                    for (const name of names) {
                        const existing = useCharacterStore.getState().getAllCharacters().find(c => c.name === name);
                        if (existing) continue;
                        await _ensureCharacterExists(name, '女性');
                        const live = useCharacterStore.getState().getAllCharacters().find(c => c.name === name);
                        if (live) {
                            useCharacterStore.getState()._internal_updateCharacter(live.characterId || name, {
                                bodyType: '曲线迷人' as any,
                                charm: Math.max(live.charm || 0, 85),
                                activityTimeline: appendRecordedCharacterEvent(ensureCharacterActivityTimeline(live, useGameStore.getState().gameTimeInHours), {
                                    characterId: live.characterId || name, worldHour: useGameStore.getState().gameTimeInHours,
                                    title: '大事记相关角色出场', description: `角色因已确认的大事记「${description.slice(0, 40)}」进入世界记录。`,
                                    sourceRef: `chronicle-beauty:${live.characterId || name}:${turn}:${description.slice(0, 40)}`,
                                    location: live.location,
                                }),
                            }, { origin: 'chronicle:beauty-event-character', parameters: { description: description.slice(0, 40) } });
                        }
                    }
                }
            },
            mutate: () => ({ applied: true, advancesScene: false }),
        });
        _setError('大事记已确认并尝试更新世界（未推进场景时间）。');
        setTimeout(clearError, 3000);
    } catch (error) {
        _setError(error instanceof Error ? `大事记更新失败，所有权威写入已回滚：${error.message}` : '大事记更新失败，所有权威写入已回滚。');
        throw error;
    } finally {
        if (ownsLoadingState) _setLoading(false);
    }
}

export async function permanentlyDeleteCharacter(characterName: string, options?: { isInCurrentScene?: boolean; aloneInScene?: boolean }) {
    const { _setError, clearError, _setStoryHistory, storyHistory } = useGameStore.getState();
    const { getProtagonist } = useCharacterStore.getState();

    if (getProtagonist()?.name === characterName) {
        _setError('不能清除主角。');
        setTimeout(clearError, 3000);
        return;
    }

    const lastSeg = storyHistory[storyHistory.length - 1];
    const inScene = options?.isInCurrentScene ?? !!(lastSeg?.story?.includes(characterName));
    const alone = options?.aloneInScene;

    const removed = await characterLifecycle.purgeCharacterCompletely(characterName);
    if (!removed) throw new Error(`角色“${characterName}”未删除：目标不存在或属于主角。`);

    if (inScene && alone) {
        // 先完成全维度删除，再恢复上一轮场景快照。
        _setStoryHistory(useGameStore.getState().storyHistory.slice(0, -1));
        _setError(`已彻底清除 ${characterName}，并返回上一轮场景。`);
    } else if (inScene && !alone) {
        // 先删干净，再以原场景其他人物为唯一保留名单生成新场景。
        const remainingNames = useCharacterStore.getState().getAllCharacters().filter(character => character.name !== characterName && lastSeg?.story?.includes(character.name)).map(character => character.name);
        const prompt = `【系统场景重建】人物“${characterName}”已被全维度永久删除，不得在新场景、人物名单、关系、好感、状态卡或大事记中再次出现。请只保留原场景中其他人物：${remainingNames.join('、') || '其余在场人物'}，保持他们原有身份、关系、状态与行为连续性，直接重建当前场景。`;
        const ok = await processPlayerAction(prompt, false, { generateText: true, hoursToAdvance: 0, trackedGoal: null });
        if (!ok) _setError(`已彻底删除 ${characterName}；其他角色数据未删除，但新场景生成失败，可再次发起场景重建。`);
    } else {
        _setError(`已全维度彻底清除 ${characterName} 的人物实体、资料、关系、好感、状态卡、势力引用及关联大事记。`);
    }
    setTimeout(clearError, 4000);
}


export async function renameCharacter(oldName: string, requestedName: string): Promise<boolean> {
    const { _setError, _setLoading, clearError } = useGameStore.getState();
    let newName = String(requestedName || '').normalize('NFKC').trim().replace(/\s+/gu, ' ');
    if (!newName || oldName === newName) return true;
    if (newName.length > 64) {
        _setError('角色姓名不能超过 64 个字符。');
        return false;
    }
    if (newName.includes('::')) {
        _setError('角色姓名不能包含关系边保留分隔符“::”。');
        return false;
    }
    try { assertWorldTextAllowed(newName, '角色姓名'); }
    catch (error) { _setError(error instanceof Error ? error.message : '角色姓名不符合世界规则'); return false; }

    const initialState = useCharacterStore.getState();
    const initial = initialState.getAllCharacters().find(character => character.name === oldName);
    if (!initial) { _setError(`找不到角色“${oldName}”。`); return false; }
    try { newName = assertUniqueCharacterDisplayName(initialState.getAllCharacters(), newName, initial.characterId); }
    catch (error) {
        _setError(error instanceof Error ? error.message : `名称 "${newName}" 已被占用。`);
        setTimeout(clearError, 3000);
        return false;
    }
    const cardsBefore = useEroticStatusStore.getState().cards || {};
    if (cardsBefore[newName]) {
        _setError(`目标名称“${newName}”已有情爱状态卡，已拒绝重命名以免将另一角色的状态卡错误关联到新姓名。`);
        return false;
    }

    const actorId = initialState.getProtagonist()?.characterId || 'system';
    let stagedMediaOperationId: string | null = null;
    try {
        await executeAuthoritativeMutation({
            mode: 'story', commandType: 'character.rename', actorId,
            targetId: initial.characterId || initial.name,
            origin: 'character:rename-authoritative',
            parameters: { characterId: initial.characterId || initial.name, oldName, newName },
            beforeExecute: async () => {
                const current = useCharacterStore.getState();
                const liveCharacters = current.getAllCharacters();
                const liveTarget = liveCharacters.find(character => (character.characterId || character.name) === (initial.characterId || initial.name));
                if (!liveTarget || liveTarget.name !== oldName) {
                    throw new Error('角色名称或身份在重命名提交前发生变化，已拒绝过期写入');
                }
                assertUniqueCharacterDisplayName(liveCharacters, newName, liveTarget.characterId);
                stagedMediaOperationId = await characterImageService.stageCharacterImageRename(
                    liveTarget.characterId || '', oldName, newName,
                );

                // Update the single shared affinity/relationship projection for every other
                // character before renaming the stable target entity. Numeric values, track,
                // relationship tags and the identity (CharacterId) are preserved.
                for (const character of liveCharacters) {
                    const patch: Partial<Character> = {};
                    if (character.affinities?.some(record => record.targetName === oldName)) {
                        patch.affinities = character.name === oldName
                            ? character.affinities.filter(record => record.targetName !== oldName)
                            : character.affinities.map(record => record.targetName === oldName
                                ? { ...record, targetName: newName } : record);
                    }
                    if (character.relationships?.some(record => record.with === oldName)) {
                        patch.relationships = character.name === oldName
                            ? character.relationships.filter(record => record.with !== oldName)
                            : character.relationships.map(record => record.with === oldName
                                ? { ...record, with: newName } : record);
                    }
                    const ownedFactions = character.assets?.ownedFactions;
                    if (Array.isArray(ownedFactions) && ownedFactions.some(faction => faction.leader === oldName || faction.members?.includes(oldName)
                        || faction.applications?.some(application => application.characterName === oldName)
                        || (faction as any).jobApplications?.some((application: any) => application.characterName === oldName))) {
                        patch.assets = {
                            ...character.assets,
                            ownedFactions: ownedFactions.map(faction => ({
                                ...faction,
                                leader: faction.leader === oldName ? newName : faction.leader,
                                members: [...new Set((faction.members || []).map(member => member === oldName ? newName : member))],
                                ...(Array.isArray(faction.applications) ? { applications: faction.applications.map(application => application.characterName === oldName
                                    ? { ...application, characterName: newName } : application) } : {}),
                                ...((faction as any).jobApplications ? { jobApplications: (faction as any).jobApplications.map((application: any) => application.characterName === oldName
                                    ? { ...application, characterName: newName } : application) } : {}),
                                ...((faction as any).roleAssignments ? { roleAssignments: (faction as any).roleAssignments.map((row: any) =>
                                    initial.characterId && row.characterId === initial.characterId ? { ...row, characterName: newName } : row) } : {}),
                            })),
                        };
                    }
                    if (Object.keys(patch).length) {
                        current._internal_updateCharacter(character.characterId || character.name, patch, {
                            origin: 'character:rename:relationship-projection',
                            parameters: { oldName, newName, fields: Object.keys(patch) },
                        });
                    }
                }

                // Faction headquarters/branch membership and application displays are name projections too.
                const world = useWorldStore.getState();
                if (world.countries?.length) {
                    const nextCountries = mapWorldFactions(world.countries, faction => ({
                        ...faction,
                        leader: faction.leader === oldName ? newName : faction.leader,
                        members: [...new Set((faction.members || []).map(member => member === oldName ? newName : member))],
                        ...(Array.isArray(faction.applications) ? { applications: faction.applications.map(application => application.characterName === oldName
                            ? { ...application, characterName: newName } : application) } : {}),
                        ...((faction as any).jobApplications ? { jobApplications: (faction as any).jobApplications.map((application: any) => application.characterName === oldName
                            ? { ...application, characterName: newName } : application) } : {}),
                        ...((faction as any).roleAssignments ? { roleAssignments: (faction as any).roleAssignments.map((row: any) =>
                            initial.characterId && row.characterId === initial.characterId ? { ...row, characterName: newName } : row) } : {}),
                    }));
                    if (JSON.stringify(nextCountries) !== JSON.stringify(world.countries)) await world._internal_setCountries(nextCountries);
                }

                // Rekey the existing directed relation edges without changing their values.
                const relationState = useRelationStore.getState();
                useRelationStore.setState({ edges: renameRelationEdgeEndpoints(relationState.edges, oldName, newName) });

                const interaction = useInteractionStore.getState();
                interaction.renameInteractionTarget(oldName, newName);
                interaction.renameStoryInteractionTarget(oldName, newName);

                const erotic = useEroticStatusStore.getState();
                if (erotic.cards?.[oldName]) {
                    if (erotic.cards[newName]) throw new Error('目标名称已有情爱状态卡，已拒绝覆盖');
                    const cards = { ...erotic.cards };
                    const previous = cards[oldName];
                    delete cards[oldName];
                    cards[newName] = { ...previous, characterName: newName };
                    useEroticStatusStore.setState({ cards });
                }

                current._internal_renameCharacter(oldName, newName);
                eventBus.emit('character:renamed', { oldName, newName });
                // Rename is an endpoint re-key, not a relationship-source adjudication.
                // Keep the re-keyed Edge exactly as-is (including Edge-only legacy tags,
                // direction values, met and sources); a global Character projection
                // reconcile here could erase facts that exist only on the Edge side.
            },
            mutate: () => ({ characterId: initial.characterId || initial.name, oldName, newName }),
        });
    } catch (error) {
        if (stagedMediaOperationId) {
            try { await characterImageService.rollbackCharacterImageOperation(stagedMediaOperationId); }
            catch (mediaRollbackError) {
                _setLoading(true, '角色图片恢复未完成，已锁定写入；请重新打开游戏完成恢复。');
                _setError(`${error instanceof Error ? error.message : '角色重命名失败'}；图片补偿失败，恢复日志已保留：${mediaRollbackError instanceof Error ? mediaRollbackError.message : String(mediaRollbackError)}`);
                return false;
            }
        }
        _setError(error instanceof Error ? error.message : '角色重命名失败，已恢复原状态');
        return false;
    }

    // The canonical rename has committed. If finalization fails, the durable media journal
    // remains and startup recovery will remove the old key without losing the new image.
    try { await characterImageService.commitCharacterImageOperation(stagedMediaOperationId); }
    catch (error) { console.warn('[character-rename] media finalization deferred to startup recovery', error); }
    try { await characterImageService.reconcileCharacterImageOwnership(useCharacterStore.getState().getAllCharacters()); }
    catch (error) { console.warn('[character-rename] orphaned character images cleanup deferred to startup recovery', error); }
    _setError(`"${oldName}" 已成功重命名为 "${newName}"。`);
    setTimeout(clearError, 3000);
    return true;
}

export async function renameItem(itemId: string, newName: string): Promise<boolean> {
    const { _setError, clearError } = useGameStore.getState();
    newName = newName.trim();
    if (!newName) return false;
    
    const { inventory, _internal_renameItem } = useInventoryStore.getState();
    const item = inventory.find(i => i.id === itemId);
    if (!item) return false;
    
    const oldName = item.name;
    if (oldName === newName) return true;

    await _internal_renameItem(itemId, newName);
    
    eventBus.emit('asset:renamed', { oldName, newName, type: 'item' });
    return true;
}


// ==================================
//  “天道”入口：角色数据管理
// ==================================

export async function updateCharacterInfo(characterIdentifier: string) {
    const { _setLoading, _setError, clearError } = useGameStore.getState();
    const { getAllCharacters } = useCharacterStore.getState();
    const allCharacters = getAllCharacters();
    const byId = allCharacters.find(character => character.characterId === characterIdentifier);
    const byName = byId ? [] : allCharacters.filter(character => character.name === characterIdentifier);
    const character = byId || (byName.length === 1 ? byName[0] : undefined);
    if (!character) {
        _setError(byName.length > 1
            ? `角色姓名“${characterIdentifier}”不唯一，请使用 CharacterId 更新资料。`
            : `错误：找不到身份为 ${characterIdentifier} 的角色。`);
        return;
    }
    const characterName = character.name;

    const joinsParentTransaction = hasActiveTurnTransaction();
    let transactionId: string | null = null;
    const ownsLoadingState = !joinsParentTransaction;
    let generationCompleted = false;
    try {
        // Capture the rollback snapshot before setting loading. During monthly NPC
        // updates this helper joins the already-open world-turn transaction instead.
        if (!joinsParentTransaction) {
            transactionId = await beginTurnTransaction('story');
            _setLoading(true, `正在更新 ${characterName} 的信息...`);
        }

        const recordedSceneRefs = new Set((character.activityTimeline?.entries || [])
            .filter(row => row.kind === 'scene_record').map(row => row.sourceRef));
        const relatedScenes = useGameStore.getState().storyHistory
            .filter(segment => Array.isArray(segment.charactersInScene) && segment.charactersInScene.some(row => row?.name === characterName)
                && !recordedSceneRefs.has(`story-segment:${segment.id || ''}`))
            .slice(-20)
            .map(segment => `【角色参与近期剧情片段 ${segment.id || 'legacy'}】${String(segment.story || '').slice(-2400)}`);

        // Full transcripts are not part of NPC runtime state or routine WorldTick.
        // Only an explicit profile refresh performs a bounded, identity-indexed
        // historical evidence lookup (at most eight scenes for this CharacterId).
        // The repository verifies each immutable page/content hash before use.
        let archivedCharacterScenes: string[] = [];
        if (character.characterId) {
            try {
                const archiveRepository = await import('./storyArchiveRepository');
                const archiveManifest = await archiveRepository.getActiveStoryArchiveManifest();
                const archivedEvidence = await archiveRepository.getStoryArchiveEntriesByCharacter(
                    archiveManifest.activeGenerationId, character.characterId, 8,
                );
                archivedCharacterScenes = archivedEvidence
                    .filter(entry => !recordedSceneRefs.has(`story-segment:${entry.segment.id}`))
                    .slice(-8)
                    .map(entry => `【角色历史原始场景 ${entry.segment.id} / 世界序号 ${entry.metadata.sequence}】${String(entry.segment.story || '').slice(-2400)}`);
            } catch (archiveError) {
                const reason = archiveError instanceof Error ? archiveError.message : String(archiveError);
                _setError(`角色 ${characterName} 的历史证据读取失败，本次资料归纳已停止，未使用不完整历史：${reason}`);
                if (!joinsParentTransaction) throw archiveError;
                return;
            }
        }
        const timelineEvidence = [
            ...relatedScenes,
            ...archivedCharacterScenes,
            ...(character.activityTimeline?.summaries || []).slice(-CHARACTER_PROFILE_POLICY_V1.maxSummaryRowsForProfileRefresh).map(row => `【${row.kind === 'decade' ? '十年总结' : '年度总结'} ${row.startYear}-${row.endYear}】${row.summaryText}`),
            ...(character.npcAgent?.memories || []).slice(-CHARACTER_PROFILE_POLICY_V1.maxMemoryRowsForProfileRefresh).map(row => `【已记录经历 ${row.occurredAtHours}h / ${row.type}】${row.description}`),
            ...(character.activityTimeline?.entries || []).slice(-CHARACTER_PROFILE_POLICY_V1.maxEvidenceRowsForProfileRefresh).map(row => `【活动投影 ${row.occurredAtHours}h】${row.title}；${row.location ? `${row.location.countryName}/${row.location.cityName}` : '地点未记录'}；${row.confidence}`),
            ...(character.activityTimeline?.droppedEvidenceCount ? [`【证据覆盖限制】时间线累计有 ${character.activityTimeline.droppedEvidenceCount} 条较早动态被容量策略压缩，无法据此推断其具体内容。`] : []),
        ].join('\n');
        const fullStory = `【角色相关剧情与可追溯经历】\n${timelineEvidence}`;
        const aiConfig = useSettingsStore.getState().aiConfig;

        const originalIdentity = character.characterId || character.name;
        const originalEntityVersion = character.entityVersion || 0;
        let creativeDetails: Awaited<ReturnType<typeof aiService.fetchUpdatedCharacterInfo>>;
        try {
            creativeDetails = await aiService.fetchUpdatedCharacterInfo(character, fullStory, aiConfig);
            assertGeneratedWorldPayload(creativeDetails, `人物 ${characterName} 资料更新提交前`);
            generationCompleted = true;
        } catch (generationError) {
            // AI generation is advisory. A failed monthly NPC refresh does not
            // abort the otherwise valid world-time transaction, matching prior UX.
            if (joinsParentTransaction) {
                const message = generationError instanceof Error ? generationError.message : String(generationError);
                _setError(`角色 ${characterName} 的信息生成失败，未修改其资料：${message}`);
                return;
            }
            throw generationError;
        }

        const latest = useCharacterStore.getState().getAllCharacters().find(item => (item.characterId || item.name) === originalIdentity);
        if (!latest || latest.name !== characterName || (latest.entityVersion || 0) !== originalEntityVersion) {
            throw new Error(`角色 ${characterName} 在 AI 更新期间已发生变化，已拒绝应用过期结果。`);
        }

        const updates: Partial<Character> = {};
        const profileMemory = ensureCharacterProfileMemory(character, useGameStore.getState().gameTimeInHours);
        // AI output updates one consolidated current-state snapshot. It never rewrites
        // initial fields and never concatenates raw monthly responses into an endless log.
        const current = { ...profileMemory.current };
        current.description = creativeDetails.description.trim().slice(0, CHARACTER_PROFILE_POLICY_V1.maxDescriptionLength) || current.description;
        current.personalityTraitsText = creativeDetails.personalityTraitsText.trim().slice(0, CHARACTER_PROFILE_POLICY_V1.maxTraitLength) || current.personalityTraitsText;
        current.preferencesText = creativeDetails.preferencesText.trim().slice(0, CHARACTER_PROFILE_POLICY_V1.maxTraitLength) || current.preferencesText;
        updates.profileMemory = { ...profileMemory, current, lastProfileUpdateAtHours: useGameStore.getState().gameTimeInHours };

        // The authoritative service detects and joins the outer turn transaction;
        // no second snapshot or loading-guard bypass is introduced here.
        await updateCharacterAuthoritatively(
            character.characterId || characterIdentifier,
            updates,
            'character:ai-info-update',
            originalEntityVersion,
        );
        const profileReadback = useCharacterStore.getState().getAllCharacters().find(item => item.characterId === originalIdentity);
        if (!profileReadback || profileReadback.profileMemory?.lastProfileUpdateAtHours !== updates.profileMemory?.lastProfileUpdateAtHours
            || profileReadback.profileMemory?.current.description !== current.description
            || profileReadback.profileMemory?.current.personalityTraitsText !== current.personalityTraitsText
            || profileReadback.profileMemory?.current.preferencesText !== current.preferencesText) {
            throw new Error(`角色 ${characterName} 的年度资料回读失败，当前简介/性格/喜好摘要未完整写入`);
        }
        if (transactionId) {
            await commitTurnTransaction(transactionId);
            transactionId = null;
        }

        _setError(`角色 ${characterName} 的文本信息已通过权威事务更新。`);
        setTimeout(clearError, 3000);

    } catch (err) {
        if (transactionId) {
            try { await rollbackTurnTransaction(transactionId); }
            catch (rollbackError) {
                const rollbackMessage = rollbackError instanceof Error ? rollbackError.message : String(rollbackError);
                _setError(`${err instanceof Error ? err.message : `更新 ${characterName} 信息失败。`}；回滚失败：${rollbackMessage}`);
                transactionId = null;
                return;
            }
        } else if (joinsParentTransaction && generationCompleted) {
            // A failed authoritative write must abort the parent world action so
            // it cannot commit a partially updated multi-store state.
            throw err;
        }
        console.error(`Error updating character info for ${characterName}:`, err);
        const message = err instanceof Error ? err.message : `更新 ${characterName} 信息失败。`;
        _setError(message);
    } finally {
        if (ownsLoadingState) _setLoading(false);
    }
}

export async function uploadCharacterImage(characterName: string, type: 'portrait' | 'fullBody', file: File) {
    const { _setLoading, _setError, clearError } = useGameStore.getState();
    const character = useCharacterStore.getState().getAllCharacters().find(item => item.name === characterName);
    if (!character?.characterId) {
        _setError(`找不到具有有效身份 ID 的角色“${characterName}”，图片未保存。`);
        return;
    }

    let transactionId: string | null = null;
    let mediaOperationId: string | null = null;
    let recoveryBlocked = false;
    try {
        // Reserve the canonical rollback point before any persistent media write.
        transactionId = await beginTurnTransaction('story');
        _setLoading(true, '正在上传图片...');
        mediaOperationId = await characterImageService.stageCharacterImageReplacement(
            character.characterId, character.name, type, file, character.entityVersion || 0,
        );
        useCharacterStore.getState()._internal_setCharacterImage(characterName, type, file);
        await flushPendingStorageWrites();
        await commitTurnTransaction(transactionId);
        transactionId = null;

        // The committed character update is authoritative. If journal cleanup fails,
        // startup recovery retains the new file because its CharacterId still exists.
        try { await characterImageService.commitCharacterImageOperation(mediaOperationId); }
        catch (mediaFinalizeError) { console.warn('[character-image] upload finalization deferred to startup recovery', mediaFinalizeError); }
        _setError('图片上传成功！');
        setTimeout(clearError, 3000);
    } catch (error) {
        const recoveryErrors: string[] = [];
        let mediaRollbackFailed = false;
        if (mediaOperationId) {
            try { await characterImageService.rollbackCharacterImageOperation(mediaOperationId); }
            catch (mediaError) {
                mediaRollbackFailed = true;
                recoveryErrors.push(`图片恢复失败：${mediaError instanceof Error ? mediaError.message : String(mediaError)}`);
            }
        }
        // If the durable media journal could not be rolled back, leave the turn
        // snapshot pending and keep the write lock. Startup recovery must first
        // restore canonical entityVersion, then decide whether the staged file
        // belongs to a committed or failed upload; do not create a mixed state.
        if (mediaRollbackFailed) {
            recoveryBlocked = true;
            const message = error instanceof Error ? error.message : '未知错误';
            _setError(`图片上传失败：${message}；${recoveryErrors.join('；')}。恢复日志与回合快照已保留，请关闭并重新打开游戏完成恢复，当前已锁定后续写入。`);
            return;
        }
        if (transactionId) {
            try {
                await rollbackTurnTransaction(transactionId);
                transactionId = null;
                useCharacterStore.getState()._cleanupUnusedManagedObjectURLs();
            } catch (turnError) {
                recoveryErrors.push(`角色状态回滚失败：${turnError instanceof Error ? turnError.message : String(turnError)}`);
            }
        }
        if (recoveryErrors.length) recoveryBlocked = true;
        const message = error instanceof Error ? error.message : '未知错误';
        _setError(`图片上传失败：${message}${recoveryErrors.length ? `；${recoveryErrors.join('；')}。恢复点已保留，请关闭并重新打开游戏完成恢复。` : '；原角色图片与人物状态已恢复。'}`);
    } finally {
        if (!recoveryBlocked) _setLoading(false);
    }
}

// ==================================
//  “天道”入口：物品与装备
// ==================================

export { equipItem, unequipItem, sellItem, transferItem, pickupItems, craftItem, recycleItem, grantSystemItem, cleanupSystemItem } from './itemTransactionService';
export { studyAbilityBook, forgetAbility, trainAbility, setCombatSkillSlot, setActivePracticeMethod, setTechniqueLoadoutEquipped, useAbility, teachAbility, createAbilityThroughInsight } from './abilityService';

function forgeItem(itemSpark: Omit<Item, "id" | "stats" | "value" | "charmBonus" | "eroticTags" | "effects">): Item {
    const safeItem = { ...itemSpark, name: assertWorldTextAllowed(String(itemSpark.name || ''), '物品名称'), description: assertWorldTextAllowed(String(itemSpark.description || ''), '物品说明') };
    const { stats, value, charmBonus, eroticTags } = systemCalculator.calculateItemStats(safeItem);
    return { ...safeItem, id: crypto.randomUUID(), stats, value, charmBonus, eroticTags };
}

export { executeCombatBasicAttack, executeCombatRound } from './combatService';
export { hireCharacterToFaction, terminateProfessionContract, deliverProfessionalService } from './professionalService';
export { purchaseAsset, sellOwnedAsset } from './assetTradingService';
export { designateInheritanceHeir, distributeInheritance } from './inheritanceService';
