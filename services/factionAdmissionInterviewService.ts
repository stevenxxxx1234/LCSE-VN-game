import type { AIConfig, Character, Item } from '../types';
import { normalizeCharacterDisplayName, assertUniqueCharacterDisplayName } from '../domain/characterIdentityRules';
import { preparePlayerJobInterviewerCharacterDrafts } from './playerJobInterviewCandidateService';
import { generatePlayerJobInterviewCandidateSeeds, generatePlayerJobInterviewStrategyTextAssessment, generatePlayerJobInterviewRoundThoughtHypotheses } from './aiService';
import { useWorldStore } from '../stores/useWorldStore';
import { useGameStore } from '../stores/useGameStore';
import { dispatchGameAction, awaitPostCommitEroticStatusRefresh } from './actionHandler';
import { beginTurnTransaction, hasActiveTurnTransaction, rollbackTurnTransaction } from './turnTransaction';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { allWorldFactions, mapWorldFactions } from '../domain/worldTerritory';
import { buildFactionAdmissionPlan, hasEligiblePublishedFactionAdmissionJob, validateFactionAdmissionCSelection, fingerprintPlayerJobInterviewSourceV1, createFactionAdmissionCustomProfessionSnapshotV1, type FactionAdmissionApplicationRecord, type FactionAdmissionPlayerInterviewV1, type FactionAdmissionInterviewStrategyV1, type FactionAdmissionInterviewEvaluationV1, type FactionAdmissionInterviewProgressV1, type FactionAdmissionInterviewRoundReceiptV1, type FactionAdmissionInterviewRoundResultV1, type FactionAdmissionInterviewRoundDecisionV1 } from '../domain/factionAdmissionRules';
import { validatePlayerJobInterviewerSelectionV1 } from '../domain/playerJobInterviewRules';
import { resolveCurrentProfessionDefinitionCatalogV1 } from '../domain/professionDefinitionLibrary';
import { validateFactionJobOpening } from '../domain/professionRules';
import { assertGeneratedWorldPayload, assertFemaleDescriptionPayload, assertWorldTextAllowed } from '../domain/worldContentPolicy';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useInventoryStore } from '../stores/useInventoryStore';
import { useCharacterInventoryStore } from '../stores/useCharacterInventoryStore';
import { useSystemInventoryStore } from '../stores/useSystemInventoryStore';
import { normalizeInventoryItems, validateUniqueItemOwnership } from '../domain/itemOwnership';
import { getDirectedAffinity } from '../stores/useRelationStore';
import { getActiveStoryArchiveManifest, getStoryArchiveSceneById } from './storyArchiveRepository';
import { validatePlayerJobInterviewRoundThoughtContextV1, type PlayerJobInterviewRoundThoughtContextV1 } from '../domain/playerJobInterviewRoundResultRules';
import { calculatePlayerJobInterviewProfessionFitV1, calculatePlayerJobInterviewThresholdPreviewV1, calculatePlayerJobInterviewStrategyQualityScoreV1, type PlayerJobInterviewStrategyAssessmentContextV1, type PlayerJobInterviewInterviewerRelationV1 } from '../domain/playerJobInterviewAssessmentRules';
import { createPlayerInterviewSalaryAcceptanceV1, type InterviewSalaryQuoteBoundV1 } from '../domain/playerJobInterviewSalaryPolicy';

const INTERVIEW_PREPARATION_REQUEST_PATTERN = /^[a-zA-Z0-9:._-]{3,120}$/;

function interviewFingerprint(value: unknown): string {
  const source = JSON.stringify(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) hash = Math.imul(hash ^ source.charCodeAt(index), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, '0');
}

function interviewNameHints(characters: readonly Character[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const character of characters) {
    const displayName = String(character.name || '').trim();
    const normalized = normalizeCharacterDisplayName(displayName);
    if (!displayName || !normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(displayName);
  }
  return result;
}

interface PlayerInterviewSourceSnapshot {
  factionId: string;
  applicantCharacterId: string;
  factionName: string;
  context: import('../domain/playerJobInterviewRules').PlayerJobInterviewGenerationContextV1;
  fingerprint: string;
  application: FactionAdmissionApplicationRecord;
  openings: Array<{ id: string; annualSalary: number }>;
}

function resolvePlayerInterviewSource(factionId: string, applicationId: string): PlayerInterviewSourceSnapshot {
  const countries = useWorldStore.getState().countries || [];
  const factionRows = allWorldFactions(countries).filter(row => row.id === factionId);
  if (factionRows.length !== 1) throw new Error('PLAYER_JOB_INTERVIEW_FACTION_ID_UNKNOWN_OR_AMBIGUOUS');
  const faction = factionRows[0];
  const matches = (faction.factionAdmissionApplications || []).filter(row => row.applicationId === applicationId);
  if (matches.length !== 1) throw new Error('PLAYER_JOB_INTERVIEW_APPLICATION_UNKNOWN_OR_AMBIGUOUS');
  const application = matches[0];
  if (application.factionId !== faction.id || !application.selectedDimensions.includes('C')
    || !application.selectedJobOptions.length || (application.dimensionStatuses?.C ?? 'pending') !== 'pending'
    || !['pending', 'partially-approved'].includes(application.status)) {
    throw new Error('PLAYER_JOB_INTERVIEW_C_APPLICATION_NOT_PENDING');
  }
  const characterRows = useCharacterStore.getState().getAllCharacters()
    .filter(row => row.characterId === application.applicantCharacterId);
  if (characterRows.length !== 1 || characterRows[0].lifeStatus === 'deceased') {
    throw new Error('PLAYER_JOB_INTERVIEW_APPLICANT_UNKNOWN_OR_DECEASED');
  }
  const applicant = characterRows[0];
  const plan = buildFactionAdmissionPlan({ worldCountries: countries, factionId, character: applicant });
  // Interview preparation is a C-layer workflow. Revalidate only its own job selection;
  // independent A/B decisions must not invalidate a still-pending C application.
  const customRequest = application.selection.customProfessionRequest;
  let cSelection: { jobOpeningIds: string[]; jobSkillIdByOpeningId: Record<string, string>; interviewerPreferenceText?: string };
  let openingRows: Array<any>;
  if (customRequest) {
    if (hasEligiblePublishedFactionAdmissionJob(plan)) throw new Error('PLAYER_JOB_INTERVIEW_CUSTOM_PROFESSION_ORDINARY_JOB_AVAILABLE');
    if ((plan.dimensionErrors?.C || []).length) throw new Error('PLAYER_JOB_INTERVIEW_CUSTOM_PROFESSION_C_LAYER_CONFIG_STALE:' + (plan.dimensionErrors?.C || []).join(';'));
    const snapshot = createFactionAdmissionCustomProfessionSnapshotV1({
      faction, applicant, request: customRequest, applicationId: application.applicationId,
      professionDefinitions: resolveCurrentProfessionDefinitionCatalogV1(useWorldStore.getState().professionDefinitionLibrary, { includeRetired: true }),
    });
    const stored = application.selectedJobOptions.length === 1 ? application.selectedJobOptions[0] : null;
    if (!stored || stored.jobOpeningId !== snapshot.jobOption.jobOpeningId || stored.title !== snapshot.jobOption.title
      || stored.skillTier !== snapshot.jobOption.skillTier || JSON.stringify(stored.customProfession) !== JSON.stringify(snapshot.jobOption.customProfession)
      || stored.eligibleSkills.length !== 1 || stored.eligibleSkills[0].skillId !== customRequest.skillId) {
      throw new Error('PLAYER_JOB_INTERVIEW_CUSTOM_PROFESSION_SNAPSHOT_STALE');
    }
    cSelection = {
      jobOpeningIds: [snapshot.jobOption.jobOpeningId],
      jobSkillIdByOpeningId: { [snapshot.jobOption.jobOpeningId]: customRequest.skillId },
      ...(application.selection.interviewerPreferenceText !== undefined ? { interviewerPreferenceText: application.selection.interviewerPreferenceText } : {}),
    };
    openingRows = [snapshot.opening];
  } else {
    cSelection = {
      jobOpeningIds: [...application.selection.jobOpeningIds],
      jobSkillIdByOpeningId: { ...application.selection.jobSkillIdByOpeningId },
      ...(application.selection.interviewerPreferenceText !== undefined ? { interviewerPreferenceText: application.selection.interviewerPreferenceText } : {}),
    };
    const selectionValidation = validateFactionAdmissionCSelection(plan, cSelection);
    if (!selectionValidation.ok) {
      throw new Error('PLAYER_JOB_INTERVIEW_C_APPLICATION_SELECTION_STALE:' + selectionValidation.errors.join(';'));
    }
    openingRows = application.selectedJobOptions.map(option => {
      const found = (faction.jobOpenings || []).filter(row => row.id === option.jobOpeningId);
      if (found.length !== 1) throw new Error('PLAYER_JOB_INTERVIEW_JOB_OPENING_UNKNOWN_OR_AMBIGUOUS');
      const opening = found[0];
      if (!opening.active || opening.openingsRemaining <= 0 || validateFactionJobOpening(opening).length) {
        throw new Error('PLAYER_JOB_INTERVIEW_JOB_OPENING_NOT_AVAILABLE');
      }
      return opening;
    }).sort((a, b) => a.id.localeCompare(b.id));
  }
  const names = interviewNameHints(useCharacterStore.getState().getAllCharacters());
  const openingIds = openingRows.map(row => row.id);
  const openingKey = openingIds.length === 1 ? openingIds[0] : 'multi:' + interviewFingerprint(openingIds);
  const jobTitle = openingRows.length === 1 ? openingRows[0].title : '多岗位联合面试（' + openingRows.length + ' 个岗位）';
  const jobDescription = (customRequest
    ? [openingRows[0].title + '：' + openingRows[0].description, '申请人职业经验：' + customRequest.careerExperience, '专业背景：' + customRequest.professionalBackground,
      '薪资参考区间：' + (application.selectedJobOptions[0]?.customProfession?.minimumAnnualSalary ?? 0) + '–' + (application.selectedJobOptions[0]?.customProfession?.maximumAnnualSalary ?? 0),
      '相关技能证据：' + (application.selectedJobOptions[0]?.eligibleSkills[0]?.skillName ?? '') + '（等级 ' + (application.selectedJobOptions[0]?.eligibleSkills[0]?.tier ?? 0) + '）'].join('\n')
    : openingRows.map(row => row.title + '：' + row.description).join('\n')).slice(0, 1200);
  const context = {
    applicationId: application.applicationId,
    factionId: faction.id,
    factionName: faction.name,
    organizationType: typeof (faction as any).organizationType === 'string' ? (faction as any).organizationType : undefined,
    factionDescription: String(faction.description || '').slice(0, 1200),
    jobOpeningId: openingKey,
    jobTitle: jobTitle.slice(0, 100),
    jobDescription,
    interviewerPreferenceText: application.selection.interviewerPreferenceText || '',
    existingCharacterNames: names.slice(0, 500),
  };
  const fingerprint = fingerprintPlayerJobInterviewSourceV1({
    applicationId: application.applicationId,
    factionId: faction.id,
    factionName: faction.name,
    factionDescription: faction.description,
    organizationType: (faction as any).organizationType || null,
    cDimensionStatus: application.dimensionStatuses?.C ?? 'pending',
    cSelection: {
      jobOpeningIds: [...cSelection.jobOpeningIds],
      jobSkillIdByOpeningId: { ...cSelection.jobSkillIdByOpeningId },
      interviewerPreferenceText: cSelection.interviewerPreferenceText || '',
    },
    selectedJobOptions: application.selectedJobOptions,
    customProfessionRequest: customRequest || null,
    openings: openingRows,
    applicant: { characterId: applicant.characterId, name: applicant.name, lifeStatus: applicant.lifeStatus },
  });
  return {
    factionId,
    applicantCharacterId: applicant.characterId!,
    factionName: faction.name,
    context,
    fingerprint,
    application,
    openings: openingRows.map(row => ({ id: row.id, annualSalary: row.annualSalary })),
  };
}

/**
 * Generate the three full Character-shaped interviewer previews and persist them
 * inside the existing player A/B/C application record. No Character identity or
 * relationship is created; selection/materialization is a later distinct command.
 */
export async function preparePlayerJobInterviewForAdmission(input: {
  factionId: string;
  applicationId: string;
  actorCharacterId: string;
  requestId: string;
  aiConfig: AIConfig;
}): Promise<FactionAdmissionApplicationRecord> {
  if (!input || !INTERVIEW_PREPARATION_REQUEST_PATTERN.test(input.requestId || '')) {
    throw new Error('PLAYER_JOB_INTERVIEW_REQUEST_ID_INVALID');
  }
  if (!input.factionId?.trim() || !input.applicationId?.trim() || !input.actorCharacterId?.trim()) {
    throw new Error('PLAYER_JOB_INTERVIEW_INPUT_INVALID');
  }
  const protagonistId = useCharacterStore.getState().getProtagonist()?.characterId;
  if (!protagonistId || protagonistId !== input.actorCharacterId) throw new Error('PLAYER_JOB_INTERVIEW_PLAYER_ONLY');
  const initial = resolvePlayerInterviewSource(input.factionId, input.applicationId);
  if (initial.applicantCharacterId !== input.actorCharacterId) throw new Error('PLAYER_JOB_INTERVIEW_APPLICANT_MISMATCH');
  const existing = initial.application.playerInterview;
  if (existing) {
    if (existing.generationRequestId === input.requestId) return structuredClone(initial.application);
    throw new Error('PLAYER_JOB_INTERVIEW_DRAFTS_ALREADY_PREPARED');
  }
  const seeds = await generatePlayerJobInterviewCandidateSeeds(initial.context, input.aiConfig);
  const drafts = await preparePlayerJobInterviewerCharacterDrafts({ context: initial.context, candidates: seeds });
  if (drafts.length !== 3 || drafts.some((row, index) => row.ordinal !== index + 1)) {
    throw new Error('PLAYER_JOB_INTERVIEW_CHARACTER_DRAFT_SET_INVALID');
  }
  const latestWorldVersion = useGameStore.getState().worldVersion || 0;
  const eventId = 'evt:faction-admission:interview-prep:' + input.requestId;
  const commandId = 'cmd:faction-admission:interview-prep:' + input.requestId;
  const preparedAtWorldHours = useGameStore.getState().gameTimeInHours;
  let committed: FactionAdmissionApplicationRecord | null = null;
  await executeAuthoritativeMutation({
    mode: 'story',
    commandType: 'faction.admission.interview.prepare',
    actorId: input.actorCharacterId,
    targetId: input.actorCharacterId,
    commandId,
    eventId,
    origin: 'faction-admission:player-interviewer-candidates',
    expectedWorldVersion: latestWorldVersion,
    parameters: { factionId: input.factionId, applicationId: input.applicationId, requestId: input.requestId, sourceFingerprint: initial.fingerprint, candidateIds: drafts.map(row => row.candidateId) },
    beforeExecute: async () => {
      const latest = resolvePlayerInterviewSource(input.factionId, input.applicationId);
      if (latest.application.playerInterview || latest.applicantCharacterId !== input.actorCharacterId || latest.fingerprint !== initial.fingerprint) {
        throw new Error('PLAYER_JOB_INTERVIEW_SOURCE_CHANGED_REQUIRES_RETRY');
      }
      assertInterviewerNamesRemainAvailable(drafts.map(row => row.character.name));
    },
    mutate: async () => {
      assertInterviewerNamesRemainAvailable(drafts.map(row => row.character.name));
      const countries = useWorldStore.getState().countries || [];
      const faction = allWorldFactions(countries).find(row => row.id === input.factionId);
      if (!faction) throw new Error('PLAYER_JOB_INTERVIEW_FACTION_NOT_FOUND_AT_COMMIT');
      const applications = faction.factionAdmissionApplications || [];
      const appMatches = applications.filter(row => row.applicationId === input.applicationId);
      if (appMatches.length !== 1 || appMatches[0].playerInterview) {
        throw new Error('PLAYER_JOB_INTERVIEW_APPLICATION_CHANGED_AT_COMMIT');
      }
      const playerInterview: FactionAdmissionPlayerInterviewV1 = {
        schemaVersion: 1,
        status: 'candidate-drafts-ready',
        generationRequestId: input.requestId,
        preparedAtWorldHours,
        sourceWorldVersion: latestWorldVersion,
        sourceFingerprint: initial.fingerprint,
        preferenceSnapshot: initial.context.interviewerPreferenceText,
        candidates: drafts.map(row => ({
          candidateId: row.candidateId, ordinal: row.ordinal, interviewRole: row.interviewRole,
          departmentPerspective: row.departmentPerspective, selectionRationale: row.selectionRationale,
          character: structuredClone(row.character),
        })),
        selectedCandidateIds: [],
        revision: 1,
      };
      const nextCountries = mapWorldFactions(countries, row => row.id === input.factionId
        ? {
            ...row,
            factionAdmissionApplications: applications.map(application => application.applicationId === input.applicationId
              ? { ...application, playerInterview } : application),
          }
        : row);
      await useWorldStore.getState()._internal_setCountries(nextCountries);
      const committedFaction = allWorldFactions(useWorldStore.getState().countries || []).find(row => row.id === input.factionId);
      const rows = (committedFaction?.factionAdmissionApplications || []).filter(row => row.applicationId === input.applicationId);
      if (rows.length !== 1 || JSON.stringify(rows[0].playerInterview) !== JSON.stringify(playerInterview)) {
        throw new Error('PLAYER_JOB_INTERVIEW_DRAFTS_READBACK_MISMATCH');
      }
      committed = rows[0];
      return rows[0];
    },
  });
  if (!committed) {
    const latest = allWorldFactions(useWorldStore.getState().countries || []).find(row => row.id === input.factionId);
    const rows = (latest?.factionAdmissionApplications || []).filter(row => row.applicationId === input.applicationId);
    if (rows.length !== 1 || rows[0].playerInterview?.generationRequestId !== input.requestId) {
      throw new Error('PLAYER_JOB_INTERVIEW_DRAFTS_POST_COMMIT_READBACK_MISMATCH');
    }
    return structuredClone(rows[0]);
  }
  return structuredClone(committed);
}

function assertInterviewerNamesRemainAvailable(names: readonly string[]): void {
  const existing = new Set(interviewNameHints(useCharacterStore.getState().getAllCharacters()).map(normalizeCharacterDisplayName));
  if (names.some(name => existing.has(normalizeCharacterDisplayName(name)))) {
    throw new Error('PLAYER_JOB_INTERVIEW_SELECTED_CANDIDATE_NAME_ALREADY_EXISTS');
  }
}

/**
 * Persist the applicant's explicit choice of one, two or three from the exact
 * three Character previews. This changes only the pending C-application interview
 * state; it does not create Characters, relationships, employment or permissions.
 */
export async function selectPlayerJobInterviewersForAdmission(input: {
  factionId: string;
  applicationId: string;
  actorCharacterId: string;
  requestId: string;
  selectedCandidateIds: string[];
}): Promise<FactionAdmissionApplicationRecord> {
  if (!input || !INTERVIEW_PREPARATION_REQUEST_PATTERN.test(input.requestId || '')) {
    throw new Error('PLAYER_JOB_INTERVIEW_SELECTION_REQUEST_ID_INVALID');
  }
  if (!input.factionId?.trim() || !input.applicationId?.trim() || !input.actorCharacterId?.trim()) {
    throw new Error('PLAYER_JOB_INTERVIEW_SELECTION_INPUT_INVALID');
  }
  const protagonistId = useCharacterStore.getState().getProtagonist()?.characterId;
  if (!protagonistId || protagonistId !== input.actorCharacterId) throw new Error('PLAYER_JOB_INTERVIEW_PLAYER_ONLY');
  const initial = resolvePlayerInterviewSource(input.factionId, input.applicationId);
  if (initial.applicantCharacterId !== input.actorCharacterId) throw new Error('PLAYER_JOB_INTERVIEW_APPLICANT_MISMATCH');
  const interview = initial.application.playerInterview;
  if (!interview || !['candidate-drafts-ready', 'interviewers-selected'].includes(interview.status)) {
    throw new Error('PLAYER_JOB_INTERVIEW_CANDIDATE_DRAFTS_NOT_READY');
  }
  if (interview.sourceFingerprint !== initial.fingerprint) {
    throw new Error('PLAYER_JOB_INTERVIEW_C_SOURCE_CHANGED_REQUIRES_REGENERATION');
  }
  const candidateIds = interview.candidates.map(row => row.candidateId);
  const selection = validatePlayerJobInterviewerSelectionV1(candidateIds, input.selectedCandidateIds);
  if (!selection.ok) throw new Error(selection.errors.join(';'));
  const selectedRows = interview.candidates.filter(row => selection.selectedCandidateIds.includes(row.candidateId));
  assertInterviewerNamesRemainAvailable(selectedRows.map(row => row.character.name));
  const worldVersion = useGameStore.getState().worldVersion || 0;
  const commandId = 'cmd:faction-admission:interview-select:' + input.requestId;
  const eventId = 'evt:faction-admission:interview-select:' + input.requestId;
  let committed: FactionAdmissionApplicationRecord | null = null;
  await executeAuthoritativeMutation({
    mode: 'story',
    commandType: 'faction.admission.interview.select',
    actorId: input.actorCharacterId,
    targetId: input.actorCharacterId,
    commandId,
    eventId,
    origin: 'faction-admission:player-interviewer-selection',
    expectedWorldVersion: worldVersion,
    parameters: { factionId: input.factionId, applicationId: input.applicationId, requestId: input.requestId, selectedCandidateIds: selection.selectedCandidateIds, sourceFingerprint: interview.sourceFingerprint },
    beforeExecute: async () => {
      const latest = resolvePlayerInterviewSource(input.factionId, input.applicationId);
      const latestInterview = latest.application.playerInterview;
      if (latest.applicantCharacterId !== input.actorCharacterId || !latestInterview
        || latest.fingerprint !== interview.sourceFingerprint
        || latestInterview.sourceFingerprint !== interview.sourceFingerprint
        || latestInterview.generationRequestId !== interview.generationRequestId) {
        throw new Error('PLAYER_JOB_INTERVIEW_SOURCE_CHANGED_REQUIRES_REGENERATION');
      }
      const currentSelection = validatePlayerJobInterviewerSelectionV1(
        latestInterview.candidates.map(row => row.candidateId), selection.selectedCandidateIds,
      );
      if (!currentSelection.ok) throw new Error(currentSelection.errors.join(';'));
      const currentRows = latestInterview.candidates.filter(row => currentSelection.selectedCandidateIds.includes(row.candidateId));
      assertInterviewerNamesRemainAvailable(currentRows.map(row => row.character.name));
    },
    mutate: async () => {
      const countries = useWorldStore.getState().countries || [];
      const factionRows = allWorldFactions(countries).filter(row => row.id === input.factionId);
      if (factionRows.length !== 1) throw new Error('PLAYER_JOB_INTERVIEW_FACTION_NOT_FOUND_AT_SELECTION');
      const faction = factionRows[0];
      const applications = faction.factionAdmissionApplications || [];
      const appRows = applications.filter(row => row.applicationId === input.applicationId);
      if (appRows.length !== 1 || !appRows[0].playerInterview
        || appRows[0].playerInterview.sourceFingerprint !== interview.sourceFingerprint
        || appRows[0].playerInterview.generationRequestId !== interview.generationRequestId) {
        throw new Error('PLAYER_JOB_INTERVIEW_APPLICATION_CHANGED_AT_SELECTION');
      }
      const currentInterview = appRows[0].playerInterview;
      const currentCandidateIds = currentInterview.candidates.map(row => row.candidateId);
      const checked = validatePlayerJobInterviewerSelectionV1(currentCandidateIds, selection.selectedCandidateIds);
      if (!checked.ok) throw new Error(checked.errors.join(';'));
      const nextInterview: FactionAdmissionPlayerInterviewV1 = {
        ...structuredClone(currentInterview),
        status: 'interviewers-selected',
        selectedCandidateIds: checked.selectedCandidateIds,
        revision: currentInterview.revision + 1,
      };
      const nextCountries = mapWorldFactions(countries, row => row.id === input.factionId
        ? {
            ...row,
            factionAdmissionApplications: applications.map(application => application.applicationId === input.applicationId
              ? { ...application, playerInterview: nextInterview } : application),
          }
        : row);
      await useWorldStore.getState()._internal_setCountries(nextCountries);
      const committedFaction = allWorldFactions(useWorldStore.getState().countries || []).find(row => row.id === input.factionId);
      const committedRows = (committedFaction?.factionAdmissionApplications || []).filter(row => row.applicationId === input.applicationId);
      if (committedRows.length !== 1 || JSON.stringify(committedRows[0].playerInterview) !== JSON.stringify(nextInterview)) {
        throw new Error('PLAYER_JOB_INTERVIEW_SELECTION_READBACK_MISMATCH');
      }
      committed = committedRows[0];
      return committedRows[0];
    },
  });
  if (!committed) {
    const latestFaction = allWorldFactions(useWorldStore.getState().countries || []).find(row => row.id === input.factionId);
    const rows = (latestFaction?.factionAdmissionApplications || []).filter(row => row.applicationId === input.applicationId);
    if (rows.length !== 1 || rows[0].playerInterview?.selectedCandidateIds.join('|') !== selection.selectedCandidateIds.join('|')) {
      throw new Error('PLAYER_JOB_INTERVIEW_SELECTION_POST_COMMIT_READBACK_MISMATCH');
    }
    return structuredClone(rows[0]);
  }
  return structuredClone(committed);
}


/** Selected-only Character creation inside the existing ECS + WorldStore transaction. */
export async function materializeSelectedPlayerJobInterviewersForAdmission(input: {
  factionId: string; applicationId: string; actorCharacterId: string; requestId: string;
}): Promise<FactionAdmissionApplicationRecord> {
  if (!input || !INTERVIEW_PREPARATION_REQUEST_PATTERN.test(input.requestId || '')) throw new Error('PLAYER_JOB_INTERVIEW_MATERIALIZE_REQUEST_ID_INVALID');
  if (!input.factionId?.trim() || !input.applicationId?.trim() || !input.actorCharacterId?.trim()) throw new Error('PLAYER_JOB_INTERVIEW_MATERIALIZE_INPUT_INVALID');
  const protagonistId = useCharacterStore.getState().getProtagonist()?.characterId;
  if (!protagonistId || protagonistId !== input.actorCharacterId) throw new Error('PLAYER_JOB_INTERVIEW_PLAYER_ONLY');
  const initial = resolvePlayerInterviewSource(input.factionId, input.applicationId);
  if (initial.applicantCharacterId !== input.actorCharacterId) throw new Error('PLAYER_JOB_INTERVIEW_APPLICANT_MISMATCH');
  const interview = initial.application.playerInterview;
  if (!interview) throw new Error('PLAYER_JOB_INTERVIEW_CANDIDATE_DRAFTS_NOT_READY');
  const selectedIds = [...interview.selectedCandidateIds];
  const selectedDrafts = interview.candidates.filter(row => selectedIds.includes(row.candidateId));
  if (['interviewers-materialized','interview-in-progress','completed','cancelled'].includes(interview.status)) {
    const live = useCharacterStore.getState().getAllCharacters();
    const valid = selectedIds.length >= 1 && selectedDrafts.length === selectedIds.length && selectedDrafts.every(row => {
      const matches = live.filter(character => character.characterId === row.materializedCharacterId);
      return !!row.materializedCharacterId && matches.length === 1 && matches[0].name === row.character.name && matches[0].gender === row.character.gender;
    });
    if (valid) return structuredClone(initial.application);
    throw new Error('PLAYER_JOB_INTERVIEW_MATERIALIZATION_STATE_INCONSISTENT');
  }
  if (interview.status !== 'interviewers-selected') throw new Error('PLAYER_JOB_INTERVIEWERS_NOT_SELECTED');
  const selection = validatePlayerJobInterviewerSelectionV1(interview.candidates.map(row => row.candidateId), selectedIds);
  if (!selection.ok) throw new Error(selection.errors.join(';'));
  const selectedRows = selection.selectedCandidateIds.map(id => {
    const matches = interview.candidates.filter(candidate => candidate.candidateId === id);
    if (matches.length !== 1 || matches[0].materializedCharacterId) throw new Error('PLAYER_JOB_INTERVIEW_SELECTED_CANDIDATE_UNKNOWN_OR_MATERIALIZED');
    return matches[0];
  });
  const selectedNames = selectedRows.map(row => row.character.name);
  const nameKeys = selectedNames.map(normalizeCharacterDisplayName);
  if (nameKeys.some(name => !name) || new Set(nameKeys).size !== nameKeys.length) throw new Error('PLAYER_JOB_INTERVIEW_SELECTED_CANDIDATE_NAMES_NOT_UNIQUE');
  const existing = useCharacterStore.getState().getAllCharacters();
  assertInterviewerNamesRemainAvailable(selectedNames);
  selectedRows.forEach(row => {
    const profile = row.character as Character;
    if (profile.characterId || profile.entityVersion || !profile.name?.trim()
      || (profile.gender !== '男性' && profile.gender !== '女性')
      || !Number.isInteger(profile.age) || profile.age < 18 || profile.age > 150
      || !Number.isInteger(profile.ageInDays) || profile.ageInDays !== profile.age * 365
      || profile.isFollowed !== false) throw new Error('PLAYER_JOB_INTERVIEW_CANDIDATE_CHARACTER_PROFILE_INVALID');
    if ((profile.relationships || []).length || (profile.professions || []).length
      || (profile.skills || []).length || Object.values(profile.equipment || {}).some(item => !!item)) {
      throw new Error('PLAYER_JOB_INTERVIEW_CANDIDATE_PREVIEW_CONTAINS_UNEXPECTED_WORLD_LINKS');
    }
    assertUniqueCharacterDisplayName(existing, profile.name);
    assertGeneratedWorldPayload(profile, `求职面试官真实人物创建.${row.ordinal}`);
    if (profile.gender === '女性') assertFemaleDescriptionPayload(profile, `求职面试官女性真实人物创建.${row.ordinal}`);
  });
  const materializedAtWorldHours = useGameStore.getState().gameTimeInHours;
  const expectedWorldVersion = useGameStore.getState().worldVersion || 0;
  const commandId = 'cmd:faction-admission:interview-materialize:' + input.requestId;
  const eventId = 'evt:faction-admission:interview-materialize:' + input.requestId;
  const idsByCandidate = new Map<string,string>();
  let committed: FactionAdmissionApplicationRecord | null = null;
  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'faction.admission.interview.materialize',
    actorId: input.actorCharacterId, targetId: input.actorCharacterId,
    commandId, eventId, origin: 'faction-admission:player-interviewer-materialization',
    expectedWorldVersion,
    parameters: { factionId: input.factionId, applicationId: input.applicationId, requestId: input.requestId,
      sourceFingerprint: initial.fingerprint, selectedCandidateIds: selection.selectedCandidateIds },
    beforeExecute: async () => {
      const latest = resolvePlayerInterviewSource(input.factionId, input.applicationId);
      const current = latest.application.playerInterview;
      if (latest.applicantCharacterId !== input.actorCharacterId || latest.fingerprint !== initial.fingerprint
        || !current || current.status !== 'interviewers-selected' || current.revision !== interview.revision
        || current.generationRequestId !== interview.generationRequestId || current.sourceFingerprint !== interview.sourceFingerprint
        || current.selectedCandidateIds.join('|') !== selection.selectedCandidateIds.join('|')
        || JSON.stringify(current.candidates) !== JSON.stringify(interview.candidates)) throw new Error('PLAYER_JOB_INTERVIEW_SOURCE_CHANGED_REQUIRES_RETRY');
      assertInterviewerNamesRemainAvailable(selectedNames);
    },
    mutate: async () => {
      const countries = useWorldStore.getState().countries || [];
      const factions = allWorldFactions(countries).filter(row => row.id === input.factionId);
      if (factions.length !== 1) throw new Error('PLAYER_JOB_INTERVIEW_FACTION_NOT_FOUND_AT_MATERIALIZATION');
      const applications = factions[0].factionAdmissionApplications || [];
      const appRows = applications.filter(row => row.applicationId === input.applicationId);
      if (appRows.length !== 1 || !appRows[0].playerInterview || appRows[0].playerInterview.status !== 'interviewers-selected'
        || appRows[0].playerInterview.revision !== interview.revision
        || appRows[0].playerInterview.generationRequestId !== interview.generationRequestId
        || appRows[0].playerInterview.sourceFingerprint !== interview.sourceFingerprint
        || appRows[0].playerInterview.selectedCandidateIds.join('|') !== selection.selectedCandidateIds.join('|')) throw new Error('PLAYER_JOB_INTERVIEW_APPLICATION_CHANGED_AT_MATERIALIZATION');
      assertInterviewerNamesRemainAvailable(selectedNames);
      for (const candidate of selectedRows) {
        const displayName = assertUniqueCharacterDisplayName(useCharacterStore.getState().getAllCharacters(), candidate.character.name);
        const normalizedName = normalizeCharacterDisplayName(displayName);
        const snapshot = structuredClone(candidate.character) as Character;
        if (snapshot.characterId || snapshot.entityVersion) throw new Error('PLAYER_JOB_INTERVIEW_PREVIEW_ALREADY_HAS_CHARACTER_ID');
        snapshot.name = displayName;
        snapshot.isFollowed = false;
        snapshot.relationships = [];
        snapshot.affinities = [];
        snapshot.professions = [];
        (snapshot as any).professionQualifications = [];
        snapshot.skills = [];
        snapshot.equipment = {};
        snapshot.assets = {
          currency: 0, incomeAccrualRemainder: 0, realEstate: [], businesses: [], stocks: [],
          vehicles: [], specialVehicles: [], ownedFactions: [], knowledgeReserve: [],
        };
        (snapshot as any).designatedHeirCharacterId = null;
        (snapshot as any).inheritanceEstate = [];
        (snapshot as any).serviceHistory = [];
        (snapshot as any).lifeSupportHistory = [];
        assertGeneratedWorldPayload(snapshot, `求职面试官真实人物创建.${candidate.ordinal}`);
        if (snapshot.gender === '女性') assertFemaleDescriptionPayload(snapshot, `求职面试官女性真实人物创建.${candidate.ordinal}`);
        useCharacterStore.getState()._internal_addOrUpdateCharacter(snapshot);
        const rows = useCharacterStore.getState().getAllCharacters().filter(character => normalizeCharacterDisplayName(character.name) === normalizedName);
        if (rows.length !== 1 || !rows[0].characterId || rows[0].name !== displayName
          || rows[0].gender !== candidate.character.gender || rows[0].age !== candidate.character.age
          || rows[0].ageInDays !== candidate.character.ageInDays || rows[0].isFollowed !== false
          || (rows[0].relationships || []).length || (rows[0].affinities || []).length
          || (rows[0].professions || []).length || (rows[0] as any).professionQualifications?.length
          || (rows[0].skills || []).length || Object.values(rows[0].equipment || {}).some(item => !!item)
          || (rows[0].assets?.currency || 0) !== 0 || (rows[0].assets?.incomeAccrualRemainder || 0) !== 0
          || (rows[0].assets?.realEstate || []).length || (rows[0].assets?.businesses || []).length
          || (rows[0].assets?.stocks || []).length || (rows[0].assets?.vehicles || []).length
          || (rows[0].assets?.specialVehicles || []).length || (rows[0].assets?.ownedFactions || []).length
          || (rows[0].assets?.knowledgeReserve || []).length) throw new Error('PLAYER_JOB_INTERVIEW_CREATED_CHARACTER_READBACK_MISMATCH');
        idsByCandidate.set(candidate.candidateId, rows[0].characterId!);
      }
      const selectedSet = new Set(selection.selectedCandidateIds);
      const nextInterview: FactionAdmissionPlayerInterviewV1 = {
        ...structuredClone(appRows[0].playerInterview!), status: 'interviewers-materialized', materializedAtWorldHours,
        candidates: appRows[0].playerInterview!.candidates.map(candidate => selectedSet.has(candidate.candidateId)
          ? { ...candidate, materializedCharacterId: idsByCandidate.get(candidate.candidateId) } : candidate),
        revision: appRows[0].playerInterview!.revision + 1,
      };
      if (selection.selectedCandidateIds.some(id => !nextInterview.candidates.some(candidate => candidate.candidateId === id && !!candidate.materializedCharacterId))) throw new Error('PLAYER_JOB_INTERVIEW_MATERIALIZED_ID_SET_INCOMPLETE');
      const nextCountries = mapWorldFactions(countries, faction => faction.id === input.factionId ? {
        ...faction,
        factionAdmissionApplications: applications.map(application => application.applicationId === input.applicationId
          ? { ...application, playerInterview: nextInterview } : application),
      } : faction);
      await useWorldStore.getState()._internal_setCountries(nextCountries);
      const committedFaction = allWorldFactions(useWorldStore.getState().countries || []).find(row => row.id === input.factionId);
      const committedRows = (committedFaction?.factionAdmissionApplications || []).filter(row => row.applicationId === input.applicationId);
      if (committedRows.length !== 1 || JSON.stringify(committedRows[0].playerInterview) !== JSON.stringify(nextInterview)) throw new Error('PLAYER_JOB_INTERVIEW_MATERIALIZATION_READBACK_MISMATCH');
      const live = useCharacterStore.getState().getAllCharacters();
      for (const id of selection.selectedCandidateIds) {
        const candidate = nextInterview.candidates.find(row => row.candidateId === id);
        if (!candidate?.materializedCharacterId || live.filter(character => character.characterId === candidate.materializedCharacterId).length !== 1) throw new Error('PLAYER_JOB_INTERVIEW_CHARACTER_ID_READBACK_MISMATCH');
      }
      committed = committedRows[0];
      return committedRows[0];
    },
  });
  if (!committed) {
    const faction = allWorldFactions(useWorldStore.getState().countries || []).find(row => row.id === input.factionId);
    const rows = (faction?.factionAdmissionApplications || []).filter(row => row.applicationId === input.applicationId);
    const state = rows[0]?.playerInterview;
    const ids = new Set(useCharacterStore.getState().getAllCharacters().map(row => row.characterId));
    if (rows.length !== 1 || !state || !['interviewers-materialized','interview-in-progress','completed','cancelled'].includes(state.status)
      || !selection.selectedCandidateIds.every(id => { const candidate = state.candidates.find(row => row.candidateId === id); return !!candidate?.materializedCharacterId && ids.has(candidate.materializedCharacterId); })) {
      throw new Error('PLAYER_JOB_INTERVIEW_MATERIALIZATION_POST_COMMIT_READBACK_MISMATCH');
    }
    return structuredClone(rows[0]);
  }
  return structuredClone(committed);
}


export interface SavePlayerJobInterviewStrategyInput {
  factionId: string;
  applicationId: string;
  actorCharacterId: string;
  requestId: string;
  generalText: string;
  generalLocked: boolean;
  itemOffer?: {
    itemIds: string[];
    targetKind: 'faction' | 'interviewer';
    targetCharacterId?: string;
    description: string;
    locked: boolean;
  };
  cashOffer?: {
    amount: number;
    purpose: 'bribe' | 'capital-injection' | 'equity-investment';
    description: string;
    locked: boolean;
  };
  affectionOffer?: { description: string; locked: boolean };
  lockStrategy: boolean;
  /** Omitted for round 1; later-round drafts are stored in roundProgress.roundStrategies. */
  roundNumber?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
}

/**
 * Persist the applicant's PRE-10 interview strategy without executing its offers.
 * Item and cash ownership remain unchanged. A later interview-settlement command
 * must revalidate ownership, balance, target eligibility and the locked strategy.
 */
export async function savePlayerJobInterviewStrategyForAdmission(
  input: SavePlayerJobInterviewStrategyInput,
): Promise<FactionAdmissionApplicationRecord> {
  if (!input || !INTERVIEW_PREPARATION_REQUEST_PATTERN.test(input.requestId || '')) {
    throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_REQUEST_ID_INVALID');
  }
  if (!input.factionId?.trim() || !input.applicationId?.trim() || !input.actorCharacterId?.trim()) {
    throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_INPUT_INVALID');
  }
  const protagonistId = useCharacterStore.getState().getProtagonist()?.characterId;
  if (!protagonistId || protagonistId !== input.actorCharacterId) {
    throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_PLAYER_ONLY');
  }
  const initial = resolvePlayerInterviewSource(input.factionId, input.applicationId);
  if (initial.applicantCharacterId !== input.actorCharacterId) {
    throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_APPLICANT_MISMATCH');
  }
  const initialInterview = initial.application.playerInterview;
  const roundNumber = input.roundNumber ?? 1;
  if (!initialInterview || !Number.isInteger(roundNumber) || roundNumber < 1 || roundNumber > 7) {
    throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_ROUND_INVALID');
  }
  const initialProgress = initialInterview.roundProgress;
  if (roundNumber === 1) {
    if (initialInterview.status !== 'interviewers-materialized' || initialProgress) {
      throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_REQUIRES_MATERIALIZED_INTERVIEWERS');
    }
  } else if (initialInterview.status !== 'interview-in-progress' || !initialProgress
    || initialProgress.status !== 'continued' || initialProgress.currentRound !== roundNumber - 1
    || initialProgress.nextRoundNumber !== roundNumber || initialProgress.rounds.length !== initialProgress.currentRound) {
    throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_NEXT_ROUND_NOT_READY');
  }
  const previousRoundStrategy = roundNumber === 1
    ? initialInterview.strategy
    : initialProgress?.roundStrategies?.find(row => row.round === roundNumber);
  if (previousRoundStrategy?.status === 'locked') {
    throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_ALREADY_LOCKED');
  }

  const selectedIds = [...initialInterview.selectedCandidateIds];
  if (selectedIds.length < 1 || selectedIds.length > 3 || new Set(selectedIds).size !== selectedIds.length) {
    throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_SELECTED_SET_INVALID');
  }
  const candidateRows = selectedIds.map(candidateId => {
    const matches = initialInterview.candidates.filter(row => row.candidateId === candidateId);
    if (matches.length !== 1 || !matches[0].materializedCharacterId) {
      throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_CANDIDATE_ID_MISSING');
    }
    return matches[0];
  });
  const allCharacters = useCharacterStore.getState().getAllCharacters();
  const selectedCharacters = candidateRows.map(candidate => {
    const matches = allCharacters.filter(row => row.characterId === candidate.materializedCharacterId);
    if (matches.length !== 1 || matches[0].lifeStatus === 'deceased'
      || matches[0].age < 18 || matches[0].ageInDays < 18 * 365) {
      throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_INTERVIEWER_NOT_AVAILABLE');
    }
    return matches[0];
  });
  const femaleTargetIds = selectedCharacters
    .filter(character => character.gender === '女性')
    .map(character => character.characterId!);

  const normalizeStrategyText = (value: unknown, label: string, maximum: number, required: boolean): string => {
    if (typeof value !== 'string') throw new Error(label + '必须为文本');
    const normalized = assertWorldTextAllowed(value.trim(), label);
    if ((required && !normalized) || normalized.length > maximum) {
      throw new Error(label + (required ? '不能为空' : '') + '且不得超过 ' + maximum + ' 字');
    }
    return normalized;
  };
  const generalText = normalizeStrategyText(input.generalText, '面试总策略', 4000, true);
  const generalLocked = input.generalLocked === true;
  if (input.lockStrategy && !generalLocked) {
    throw new Error('PLAYER_JOB_INTERVIEW_GENERAL_STRATEGY_NOT_LOCKED');
  }

  const player = useCharacterStore.getState().getAllCharacters()
    .filter(character => character.characterId === protagonistId);
  if (player.length !== 1 || player[0].lifeStatus === 'deceased') {
    throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_PROTAGONIST_NOT_AVAILABLE');
  }
  const currencyBalance = player[0].assets?.currency;
  if (!Number.isSafeInteger(currencyBalance) || currencyBalance < 0) {
    throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_CURRENCY_BALANCE_INVALID');
  }

  const itemIds = input.itemOffer?.itemIds ?? [];
  let itemOffer: FactionAdmissionInterviewStrategyV1['itemOffer'];
  if (!Array.isArray(itemIds) || itemIds.length > 10 || new Set(itemIds).size !== itemIds.length
    || itemIds.some(id => typeof id !== 'string' || !id.trim())) {
    throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_ITEM_SET_INVALID');
  }
  if (itemIds.length > 0) {
    const rawInventory = useInventoryStore.getState().inventory;
    const normalizedInventory = normalizeInventoryItems(rawInventory);
    if (!normalizedInventory.ok || normalizedInventory.removedDuplicateIds.length > 0) {
      throw new Error(normalizedInventory.error || '主角背包存在重复物品身份，不能用于面试投入。');
    }
    const characterInventories = useCharacterInventoryStore.getState().inventories;
    const systemInventory = useSystemInventoryStore.getState().inventory;
    const ownership = validateUniqueItemOwnership(
      normalizedInventory.items, allCharacters, characterInventories, systemInventory,
    );
    if (!ownership.ok) throw new Error(ownership.error || '全局物品所有权状态无效，拒绝面试投入。');
    const snapshots: Array<{ itemId: string; name: string; category: Item['category']; type: Item['type']; grade: Item['grade']; value: number }> = [];
    for (const itemId of itemIds) {
      const matches = normalizedInventory.items.filter(item => item.id === itemId);
      if (matches.length !== 1) throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_ITEM_NOT_OWNED:' + itemId);
      const item = matches[0];
      if (!Number.isFinite(item.value) || item.value < 0) throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_ITEM_VALUE_INVALID:' + itemId);
      snapshots.push({
        itemId: item.id, name: item.name, category: item.category, type: item.type,
        grade: item.grade, value: item.value,
      });
    }
    const targetKind = input.itemOffer?.targetKind;
    const targetCharacterId = input.itemOffer?.targetCharacterId;
    if (targetKind !== 'faction' && targetKind !== 'interviewer') {
      throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_ITEM_TARGET_INVALID');
    }
    if (targetKind === 'interviewer' && (!targetCharacterId
      || !selectedCharacters.some(character => character.characterId === targetCharacterId))) {
      throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_ITEM_INTERVIEWER_TARGET_INVALID');
    }
    if (targetKind === 'faction' && targetCharacterId) {
      throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_FACTION_TARGET_MUST_NOT_HAVE_CHARACTER_ID');
    }
    const description = normalizeStrategyText(input.itemOffer?.description, '物品投入策略', 2000, true);
    const locked = input.itemOffer?.locked === true;
    if (input.lockStrategy && !locked) throw new Error('PLAYER_JOB_INTERVIEW_ITEM_BRANCH_NOT_LOCKED');
    itemOffer = {
      itemIds: [...itemIds], items: snapshots, targetKind,
      ...(targetKind === 'interviewer' ? { targetCharacterId } : {}),
      description, locked, executionStatus: 'not-executed',
    };
  } else if (input.itemOffer && (input.itemOffer.description?.trim() || input.itemOffer.locked)) {
    throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_ITEM_BRANCH_WITHOUT_ITEMS');
  }

  let cashOffer: FactionAdmissionInterviewStrategyV1['cashOffer'];
  const cashAmount = input.cashOffer?.amount ?? 0;
  if (!Number.isSafeInteger(cashAmount) || cashAmount < 0) {
    throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_CASH_AMOUNT_INVALID');
  }
  if (cashAmount > 0) {
    if (cashAmount > currencyBalance) throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_CASH_EXCEEDS_CURRENT_BALANCE');
    const purpose = input.cashOffer?.purpose;
    if (purpose !== 'bribe' && purpose !== 'capital-injection' && purpose !== 'equity-investment') {
      throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_CASH_PURPOSE_INVALID');
    }
    const description = normalizeStrategyText(input.cashOffer?.description, '资金投入策略', 2000, true);
    const locked = input.cashOffer?.locked === true;
    if (input.lockStrategy && !locked) throw new Error('PLAYER_JOB_INTERVIEW_CASH_BRANCH_NOT_LOCKED');
    cashOffer = {
      amount: cashAmount, purpose, description, locked,
      balanceSnapshot: currencyBalance, executionStatus: 'not-executed',
    };
  } else if (input.cashOffer && (input.cashOffer.description?.trim() || input.cashOffer.locked || input.cashOffer.purpose !== undefined)) {
    throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_CASH_BRANCH_WITHOUT_AMOUNT');
  }

  let affectionOffer: FactionAdmissionInterviewStrategyV1['affectionOffer'];
  const affectionText = normalizeStrategyText(
    input.affectionOffer?.description ?? '', '情爱交互策略', 2000, false,
  );
  const affectionLocked = input.affectionOffer?.locked === true;
  if (affectionText || affectionLocked) {
    if (femaleTargetIds.length === 0) throw new Error('PLAYER_JOB_INTERVIEW_AFFECTION_BRANCH_REQUIRES_SELECTED_FEMALE');
    if (affectionLocked && !affectionText) throw new Error('PLAYER_JOB_INTERVIEW_AFFECTION_BRANCH_TEXT_REQUIRED');
    if (input.lockStrategy && affectionText && !affectionLocked) {
      throw new Error('PLAYER_JOB_INTERVIEW_AFFECTION_BRANCH_MUST_BE_LOCKED_OR_CLEARED');
    }
    affectionOffer = {
      targetCharacterIds: femaleTargetIds, description: affectionText,
      locked: affectionLocked,
    };
  }
  const mode = affectionOffer?.locked ? 'erotic' : 'story';
  const status = input.lockStrategy ? 'locked' : 'draft';
  const now = useGameStore.getState().gameTimeInHours;
  const requestFingerprint = interviewFingerprint({
    applicationId: input.applicationId, factionId: input.factionId, actorCharacterId: input.actorCharacterId,
    generalText, generalLocked, itemOffer: input.itemOffer ?? null,
    cashOffer: input.cashOffer ?? null, affectionOffer: input.affectionOffer ?? null,
    lockStrategy: input.lockStrategy, selectedIds, roundNumber,
  });
  const strategy: FactionAdmissionInterviewStrategyV1 = {
    schemaVersion: 1, status, round: roundNumber, requestId: input.requestId, requestFingerprint,
    selectedInterviewerIds: selectedIds,
    general: { text: generalText, locked: generalLocked },
    ...(itemOffer ? { itemOffer } : {}),
    ...(cashOffer ? { cashOffer } : {}),
    ...(affectionOffer ? { affectionOffer } : {}),
    mode, executionStatus: 'not-executed',
    revision: (previousRoundStrategy?.revision || 0) + 1,
    createdAtWorldHours: previousRoundStrategy?.createdAtWorldHours ?? now,
    updatedAtWorldHours: now,
    ...(input.lockStrategy ? { lockedAtWorldHours: now } : {}),
  };

  const expectedWorldVersion = useGameStore.getState().worldVersion || 0;
  const commandId = 'cmd:faction-admission:interview-strategy:' + input.requestId;
  const eventId = 'evt:faction-admission:interview-strategy:' + input.requestId;
  let committed: FactionAdmissionApplicationRecord | null = null;
  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'faction.admission.interview.strategy.configure',
    actorId: input.actorCharacterId, targetId: input.actorCharacterId,
    commandId, eventId, origin: 'faction-admission:player-interview-strategy',
    expectedWorldVersion,
    parameters: {
      factionId: input.factionId, applicationId: input.applicationId,
      requestId: input.requestId, sourceFingerprint: initial.fingerprint,
      roundNumber, strategyRevision: strategy.revision, strategyStatus: strategy.status,
      selectedInterviewerIds: selectedIds, itemIds: strategy.itemOffer?.itemIds || [],
      cashAmount: strategy.cashOffer?.amount || 0, mode,
      requestFingerprint,
    },
    beforeExecute: async () => {
      const latest = resolvePlayerInterviewSource(input.factionId, input.applicationId);
      const current = latest.application.playerInterview;
      const liveProgress = current?.roundProgress;
      const liveRoundStrategy = !current ? undefined : roundNumber === 1
        ? current.strategy : liveProgress?.roundStrategies?.find(row => row.round === roundNumber);
      const roundStateMatches = roundNumber === 1
        ? current?.status === 'interviewers-materialized' && !liveProgress
        : current?.status === 'interview-in-progress' && liveProgress?.status === 'continued'
          && liveProgress.currentRound === roundNumber - 1 && liveProgress.nextRoundNumber === roundNumber
          && liveProgress.revision === initialProgress?.revision;
      if (latest.applicantCharacterId !== input.actorCharacterId || latest.fingerprint !== initial.fingerprint
        || !current || !roundStateMatches
        || current.revision !== initialInterview.revision
        || current.generationRequestId !== initialInterview.generationRequestId
        || current.selectedCandidateIds.join('|') !== selectedIds.join('|')
        || liveRoundStrategy?.status === 'locked'
        || JSON.stringify(liveRoundStrategy || null) !== JSON.stringify(previousRoundStrategy || null)) {
        throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_SOURCE_CHANGED_REQUIRES_RETRY');
      }
    },
    mutate: async () => {
      const countries = useWorldStore.getState().countries || [];
      const factions = allWorldFactions(countries).filter(row => row.id === input.factionId);
      if (factions.length !== 1) throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_FACTION_NOT_FOUND');
      const applications = factions[0].factionAdmissionApplications || [];
      const rows = applications.filter(row => row.applicationId === input.applicationId);
      const liveInterview = rows[0]?.playerInterview;
      const liveProgress = liveInterview?.roundProgress;
      const liveRoundStrategy = !liveInterview ? undefined : roundNumber === 1
        ? liveInterview.strategy : liveProgress?.roundStrategies?.find(row => row.round === roundNumber);
      const roundStateMatches = roundNumber === 1
        ? liveInterview?.status === 'interviewers-materialized' && !liveProgress
        : liveInterview?.status === 'interview-in-progress' && liveProgress?.status === 'continued'
          && liveProgress.currentRound === roundNumber - 1 && liveProgress.nextRoundNumber === roundNumber
          && liveProgress.revision === initialProgress?.revision;
      if (rows.length !== 1 || !liveInterview || !roundStateMatches
        || liveInterview.revision !== initialInterview.revision
        || liveInterview.selectedCandidateIds.join('|') !== selectedIds.join('|')
        || liveInterview.generationRequestId !== initialInterview.generationRequestId
        || liveRoundStrategy?.status === 'locked'
        || JSON.stringify(liveRoundStrategy || null) !== JSON.stringify(previousRoundStrategy || null)) {
        throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_APPLICATION_CHANGED');
      }

      // The write boundary rechecks the selected identities, global item ownership
      // and wallet snapshot. This remains an intent record; it does not transfer.
      const liveCharacters = useCharacterStore.getState().getAllCharacters();
      for (const candidate of candidateRows) {
        const matches = liveCharacters.filter(character => character.characterId === candidate.materializedCharacterId);
        if (matches.length !== 1 || matches[0].lifeStatus === 'deceased' || matches[0].age < 18) {
          throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_INTERVIEWER_CHANGED');
        }
      }
      const latestPlayer = liveCharacters.filter(character => character.characterId === protagonistId);
      if (latestPlayer.length !== 1 || latestPlayer[0].lifeStatus === 'deceased'
        || !Number.isSafeInteger(latestPlayer[0].assets?.currency) || latestPlayer[0].assets.currency < 0) {
        throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_PLAYER_CHANGED');
      }
      if (strategy.cashOffer && strategy.cashOffer.amount > latestPlayer[0].assets.currency) {
        throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_CASH_BALANCE_CHANGED');
      }
      if (strategy.itemOffer) {
        const raw = normalizeInventoryItems(useInventoryStore.getState().inventory);
        if (!raw.ok || raw.removedDuplicateIds.length) throw new Error(raw.error || '提交时主角背包身份无效。');
        const ownership = validateUniqueItemOwnership(
          raw.items, liveCharacters, useCharacterInventoryStore.getState().inventories,
          useSystemInventoryStore.getState().inventory,
        );
        if (!ownership.ok) throw new Error(ownership.error || '提交时全局物品所有权无效。');
        for (const itemId of strategy.itemOffer.itemIds) {
          if (raw.items.filter(item => item.id === itemId).length !== 1) {
            throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_ITEM_OWNERSHIP_CHANGED:' + itemId);
          }
        }
      }
      const nowAtCommit = useGameStore.getState().gameTimeInHours;
      const committedStrategy = {
        ...strategy,
        updatedAtWorldHours: nowAtCommit,
        ...(input.lockStrategy ? { lockedAtWorldHours: nowAtCommit } : {}),
      };
      const currentInterview = rows[0]?.playerInterview;
      if (!currentInterview) throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_APPLICATION_INTERVIEW_MISSING');
      let nextInterview: FactionAdmissionPlayerInterviewV1;
      if (roundNumber === 1) {
        nextInterview = {
          ...currentInterview,
          strategy: committedStrategy,
          revision: currentInterview.revision + 1,
        };
      } else {
        const currentProgress = currentInterview.roundProgress!;
        const roundStrategies = (currentProgress.roundStrategies || []).filter(row => row.round !== roundNumber);
        roundStrategies.push(committedStrategy);
        roundStrategies.sort((a, b) => a.round - b.round);
        const nextProgress: FactionAdmissionInterviewProgressV1 = {
          ...currentProgress, roundStrategies, revision: currentProgress.revision + 1,
          updatedAtWorldHours: nowAtCommit,
        };
        nextInterview = {
          ...currentInterview, roundProgress: nextProgress, revision: currentInterview.revision + 1,
        };
      }
      const nextCountries = mapWorldFactions(countries, faction => faction.id === input.factionId ? {
        ...faction,
        factionAdmissionApplications: applications.map(application => application.applicationId === input.applicationId
          ? { ...application, playerInterview: nextInterview } : application),
      } : faction);
      await useWorldStore.getState()._internal_setCountries(nextCountries);
      const committedFaction = allWorldFactions(useWorldStore.getState().countries || [])
        .find(faction => faction.id === input.factionId);
      const committedRows = (committedFaction?.factionAdmissionApplications || [])
        .filter(application => application.applicationId === input.applicationId);
      const savedInterview = committedRows[0]?.playerInterview;
      const savedProgress = savedInterview?.roundProgress;
      const savedRoundStrategy = !savedInterview ? undefined : roundNumber === 1
        ? savedInterview.strategy : savedProgress?.roundStrategies?.find(row => row.round === roundNumber);
      if (committedRows.length !== 1
        || JSON.stringify(savedRoundStrategy) !== JSON.stringify(committedStrategy)
        || savedInterview?.revision !== nextInterview.revision
        || (roundNumber > 1 && savedProgress?.revision !== nextInterview.roundProgress?.revision)) {
        throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_READBACK_MISMATCH');
      }
      committed = committedRows[0];
      return committedRows[0];
    },
  });

  if (!committed) {
    const faction = allWorldFactions(useWorldStore.getState().countries || []).find(row => row.id === input.factionId);
    const rows = (faction?.factionAdmissionApplications || []).filter(row => row.applicationId === input.applicationId);
    const replayInterview = rows[0]?.playerInterview;
    const replayStrategy = !replayInterview ? undefined : roundNumber === 1
      ? replayInterview.strategy : replayInterview.roundProgress?.roundStrategies?.find(row => row.round === roundNumber);
    if (rows.length !== 1 || !replayStrategy || replayStrategy.requestId !== input.requestId
      || replayStrategy.requestFingerprint !== requestFingerprint) {
      throw new Error('PLAYER_JOB_INTERVIEW_STRATEGY_POST_COMMIT_READBACK_MISMATCH');
    }
    return structuredClone(rows[0]);
  }
  return structuredClone(committed);
}


interface PlayerJobInterviewStrategyAssessmentSnapshotV1 {
  source: PlayerInterviewSourceSnapshot;
  interview: FactionAdmissionPlayerInterviewV1;
  strategy: FactionAdmissionInterviewStrategyV1;
  applicant: Character;
  selectedCharacters: Character[];
  reviewerRelations: PlayerJobInterviewInterviewerRelationV1[];
  thresholdSelectedIds: string[];
  professionFit: ReturnType<typeof calculatePlayerJobInterviewProfessionFitV1>;
  thresholdPreview: ReturnType<typeof calculatePlayerJobInterviewThresholdPreviewV1>;
  context: PlayerJobInterviewStrategyAssessmentContextV1;
  fingerprint: string;
  roundNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  progressRevision?: number;
  sourceWorldVersion: number;
  evaluatedAtWorldHours: number;
}

function resolvePlayerJobInterviewStrategyAssessmentSnapshotV1(input: {
  factionId: string; applicationId: string; actorCharacterId: string;
  roundNumber?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
}): PlayerJobInterviewStrategyAssessmentSnapshotV1 {
  const roundNumber=input.roundNumber ?? 1;
  const source=resolvePlayerInterviewSource(input.factionId,input.applicationId);
  if(source.applicantCharacterId!==input.actorCharacterId)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_APPLICANT_MISMATCH');
  const interview=source.application.playerInterview;
  if(!interview)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_REQUIRES_MATERIALIZED_INTERVIEWERS');
  const progress=interview.roundProgress;
  if(roundNumber===1){
    if(interview.status!=='interviewers-materialized'||progress)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_REQUIRES_FIRST_ROUND_PREPARATION');
  }else if(interview.status!=='interview-in-progress'||!progress||progress.status!=='continued'
    ||progress.currentRound!==roundNumber-1||progress.nextRoundNumber!==roundNumber
    ||progress.rounds.length!==progress.currentRound){
    throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_NEXT_ROUND_NOT_READY');
  }
  const strategy=roundNumber===1?interview.strategy:progress?.roundStrategies?.find(row=>row.round===roundNumber);
  if(!strategy||strategy.status!=='locked'||!strategy.general.locked)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_REQUIRES_LOCKED_STRATEGY');
  if(strategy.executionStatus!=='not-executed'||strategy.itemOffer?.executionStatus&&strategy.itemOffer.executionStatus!=='not-executed'
    ||strategy.cashOffer?.executionStatus&&strategy.cashOffer.executionStatus!=='not-executed')throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_STRATEGY_ALREADY_EXECUTED');
  const countries=useWorldStore.getState().countries||[];
  const factions=allWorldFactions(countries).filter(row=>row.id===input.factionId);
  if(factions.length!==1)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_FACTION_UNKNOWN_OR_AMBIGUOUS');
  const faction=factions[0];
  const characterRows=useCharacterStore.getState().getAllCharacters();
  const applicants=characterRows.filter(row=>row.characterId===input.actorCharacterId);
  if(applicants.length!==1||applicants[0].lifeStatus==='deceased')throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_APPLICANT_UNAVAILABLE');
  const applicant=applicants[0];
  const selectedIds=[...interview.selectedCandidateIds];
  if(selectedIds.length<1||selectedIds.length>3||new Set(selectedIds).size!==selectedIds.length
    ||strategy.selectedInterviewerIds.join('|')!==selectedIds.join('|'))throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_SELECTED_SET_MISMATCH');
  const selectedCandidates=selectedIds.map(id=>{
    const rows=interview.candidates.filter(row=>row.candidateId===id);
    if(rows.length!==1||!rows[0].materializedCharacterId)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_CANDIDATE_ID_INVALID');
    return rows[0];
  });
  const selectedCharacters=selectedCandidates.map(candidate=>{
    const rows=characterRows.filter(row=>row.characterId===candidate.materializedCharacterId);
    if(rows.length!==1||rows[0].lifeStatus==='deceased'||rows[0].age<18||rows[0].ageInDays<18*365
      ||rows[0].name!==candidate.character.name||rows[0].gender!==candidate.character.gender)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_INTERVIEWER_UNAVAILABLE');
    return rows[0];
  });
  const openings=source.application.selectedJobOptions.map(option=>{
    const rows=(faction.jobOpenings||[]).filter(row=>row.id===option.jobOpeningId);
    if(rows.length!==1||!rows[0].active||rows[0].openingsRemaining<=0||validateFactionJobOpening(rows[0]).length)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_JOB_OPENING_CHANGED');
    return rows[0];
  }).sort((a,b)=>a.id.localeCompare(b.id));
  const professionFit=calculatePlayerJobInterviewProfessionFitV1({
    jobs:openings.map(opening=>{
      const selectedSkillId=source.application.selection.jobSkillIdByOpeningId[opening.id];
      if(typeof selectedSkillId!=='string'||!selectedSkillId.trim())throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_SELECTED_SKILL_MISSING:'+opening.id);
      return {jobOpeningId:opening.id,title:opening.title,requiredSkillCategory:opening.requiredSkillCategory,
        requiredSkillSubCategory:opening.requiredSkillSubCategory,minimumSkillTier:opening.minimumSkillTier,
        positionTier:opening.positionTier,selectedSkillId};
    }),
    skills:applicant.skills.map(skill=>({id:skill.id,name:skill.name,tier:skill.tier,
      category:(skill as typeof skill & {category?:string}).category,
      subCategory:(skill as typeof skill & {subCategory?:string}).subCategory})),
  });
  const reviewerRelations:PlayerJobInterviewInterviewerRelationV1[]=selectedCharacters.map(character=>({
    characterId:character.characterId!,name:character.name,
    interviewerToApplicantAffinity:getDirectedAffinity(character.name,applicant.name),
    applicantToInterviewerAffinity:getDirectedAffinity(applicant.name,character.name),
  }));
  const thresholdPreview=calculatePlayerJobInterviewThresholdPreviewV1(reviewerRelations,professionFit.overallScore);
  const thresholdSelectedIds=thresholdPreview.consideredInterviewerIds;
  const now=useGameStore.getState().gameTimeInHours;
  const worldVersion=useGameStore.getState().worldVersion||0;

  let itemOfferContext:PlayerJobInterviewStrategyAssessmentContextV1['strategy']['itemOffer'];
  if(strategy.itemOffer){
    const normalized=normalizeInventoryItems(useInventoryStore.getState().inventory);
    if(!normalized.ok||normalized.removedDuplicateIds.length)throw new Error(normalized.error||'面试评估时主角背包身份无效。');
    const ownership=validateUniqueItemOwnership(normalized.items,characterRows,useCharacterInventoryStore.getState().inventories,useSystemInventoryStore.getState().inventory);
    if(!ownership.ok)throw new Error(ownership.error||'面试评估时全局物品所有权无效。');
    const items=strategy.itemOffer.itemIds.map(itemId=>{
      const rows=normalized.items.filter(item=>item.id===itemId);
      if(rows.length!==1)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_ITEM_NOT_OWNED:'+itemId);
      const item=rows[0],saved=strategy.itemOffer!.items.find(row=>row.itemId===itemId);
      if(!saved||saved.name!==item.name||saved.category!==item.category||saved.type!==item.type||saved.grade!==item.grade||saved.value!==item.value){
        throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_ITEM_SNAPSHOT_CHANGED:'+itemId);
      }
      return {itemId:item.id,name:item.name,description:item.description||'',category:String(item.category),type:String(item.type),grade:String(item.grade),value:item.value};
    });
    const targetName=strategy.itemOffer.targetKind==='faction'?faction.name:selectedCharacters.find(row=>row.characterId===strategy.itemOffer?.targetCharacterId)?.name;
    if(!targetName)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_ITEM_TARGET_UNAVAILABLE');
    itemOfferContext={targetKind:strategy.itemOffer.targetKind,targetName,description:strategy.itemOffer.description,items};
  }
  const playerBalance=applicant.assets?.currency;
  if(!Number.isSafeInteger(playerBalance)||playerBalance<0)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_CURRENCY_BALANCE_INVALID');
  let cashOfferContext:PlayerJobInterviewStrategyAssessmentContextV1['strategy']['cashOffer'];
  if(strategy.cashOffer){
    if(strategy.cashOffer.amount>playerBalance)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_CASH_NO_LONGER_AVAILABLE');
    cashOfferContext={amount:strategy.cashOffer.amount,purpose:strategy.cashOffer.purpose,description:strategy.cashOffer.description};
  }
  const femaleTargets=selectedCharacters.filter(row=>row.gender==='女性');
  let affectionOfferContext:PlayerJobInterviewStrategyAssessmentContextV1['strategy']['affectionOffer'];
  if(strategy.affectionOffer){
    if(strategy.mode!=='erotic'||!strategy.affectionOffer.locked||!femaleTargets.length
      ||strategy.affectionOffer.targetCharacterIds.join('|')!==femaleTargets.map(row=>row.characterId).join('|'))throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_AFFECTION_BRANCH_INVALID');
    affectionOfferContext={description:strategy.affectionOffer.description,targetNames:femaleTargets.map(row=>row.name)};
  }else if(strategy.mode==='erotic')throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_EROTIC_MODE_WITHOUT_AFFECTION_BRANCH');

  const context:PlayerJobInterviewStrategyAssessmentContextV1={
    schemaVersion:1,applicationId:input.applicationId,factionName:faction.name,roundNumber,
    ...(typeof (faction as any).organizationType==='string'&&(faction as any).organizationType?{organizationType:(faction as any).organizationType}:{}),
    jobs:openings.map(opening=>({jobOpeningId:opening.id,title:opening.title,description:opening.description,
      requiredSkillCategory:opening.requiredSkillCategory,requiredSkillSubCategory:opening.requiredSkillSubCategory,
      minimumSkillTier:opening.minimumSkillTier,positionTier:opening.positionTier,
      ...(opening.department?{department:opening.department}:{}),...(opening.businessDomain?{businessDomain:opening.businessDomain}:{})})),
    interviewers:selectedCandidates.map((candidate,index)=>{
      const character=selectedCharacters[index];
      return {characterId:character.characterId!,name:character.name,gender:character.gender as '男性'|'女性',
        age:character.age,interviewRole:candidate.interviewRole,departmentPerspective:candidate.departmentPerspective,
        description:character.description||'',personalityTraitsText:character.personalityTraitsText||'',
        motivation:character.motivation||'',preferencesText:character.preferences?.text||''};
    }),
    strategy:{generalText:strategy.general.text,mode:strategy.mode,
      ...(itemOfferContext?{itemOffer:itemOfferContext}:{}),...(cashOfferContext?{cashOffer:cashOfferContext}:{}),
      ...(affectionOfferContext?{affectionOffer:affectionOfferContext}:{})},
  };
  // This is a semantic evidence fingerprint, not a storage-version fingerprint.
  // The evaluation transaction itself increments interview.revision and worldVersion;
  // including either here would make a freshly committed evaluation self-invalidating.
  const fingerprint=interviewFingerprint({
    roundNumber,sourceFingerprint:source.fingerprint,
    strategyRequestFingerprint:strategy.requestFingerprint,selectedInterviewerIds:selectedIds,
    interviewerProfiles:selectedCharacters.map(row=>({characterId:row.characterId,name:row.name,gender:row.gender,age:row.age,
      description:row.description,personalityTraitsText:row.personalityTraitsText,motivation:row.motivation,preferences:row.preferences?.text||''})),
    reviewerRelations,professionFit,context,playerBalance,
  });
  return {source,interview,strategy,applicant,selectedCharacters,reviewerRelations,thresholdSelectedIds,professionFit,thresholdPreview,context,fingerprint,
    roundNumber,progressRevision:progress?.revision,sourceWorldVersion:worldVersion,evaluatedAtWorldHours:now};
}

export async function evaluatePlayerJobInterviewStrategyForAdmission(input:{
  factionId:string;applicationId:string;actorCharacterId:string;requestId:string;aiConfig:AIConfig;
  roundNumber?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
}):Promise<FactionAdmissionApplicationRecord>{
  if(!input||!INTERVIEW_PREPARATION_REQUEST_PATTERN.test(input.requestId||''))throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_REQUEST_ID_INVALID');
  if(!input.factionId?.trim()||!input.applicationId?.trim()||!input.actorCharacterId?.trim())throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_INPUT_INVALID');
  const protagonistId=useCharacterStore.getState().getProtagonist()?.characterId;
  if(!protagonistId||protagonistId!==input.actorCharacterId)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_PLAYER_ONLY');
  const initial=resolvePlayerJobInterviewStrategyAssessmentSnapshotV1(input);
  if(initial.strategy.evaluation){
    if(initial.strategy.evaluation.evaluationFingerprint===initial.fingerprint)return structuredClone(initial.source.application);
    throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_EXISTING_SNAPSHOT_STALE');
  }
  const aiReview=await generatePlayerJobInterviewStrategyTextAssessment(initial.context,initial.strategy.requestFingerprint,input.aiConfig);
  const quality=calculatePlayerJobInterviewStrategyQualityScoreV1(aiReview);
  const requestFingerprint=interviewFingerprint({requestId:input.requestId,applicationId:input.applicationId,roundNumber:initial.roundNumber,
    strategyRequestFingerprint:initial.strategy.requestFingerprint,evaluationFingerprint:initial.fingerprint,sourceFingerprint:initial.source.fingerprint});
  const evaluation:FactionAdmissionInterviewEvaluationV1={
    schemaVersion:1,status:'pre-scene-reviewed',requestId:input.requestId,requestFingerprint,
    evaluationFingerprint:initial.fingerprint,sourceFingerprint:initial.source.fingerprint,
    strategyRequestFingerprint:initial.strategy.requestFingerprint,roundNumber:initial.roundNumber,sourceWorldVersion:initial.sourceWorldVersion,
    evaluatedAtWorldHours:useGameStore.getState().gameTimeInHours,selectedInterviewerIds:[...initial.interview.selectedCandidateIds],
    system:{reviewers:initial.reviewerRelations.map(row=>({...row,thresholdSelected:initial.thresholdSelectedIds.includes(row.characterId)})),
      professionFit:initial.professionFit,thresholdPreview:initial.thresholdPreview},
    aiReview,strategyQualityScore:quality.strategyQualityScore,branchQualityScore:quality.branchQualityScore,
  };
  const commandId='cmd:faction-admission:interview-evaluate:'+input.requestId;
  const eventId='evt:faction-admission:interview-evaluate:'+input.requestId;
  let committed:FactionAdmissionApplicationRecord|null=null;
  await executeAuthoritativeMutation({
    mode:'story',commandType:'faction.admission.interview.evaluate',actorId:input.actorCharacterId,targetId:input.actorCharacterId,
    commandId,eventId,origin:'faction-admission:player-interview-strategy-assessment',
    expectedWorldVersion:initial.sourceWorldVersion,
    parameters:{factionId:input.factionId,applicationId:input.applicationId,requestId:input.requestId,
      sourceFingerprint:initial.source.fingerprint,strategyRequestFingerprint:initial.strategy.requestFingerprint,
      evaluationFingerprint:initial.fingerprint,roundNumber:initial.roundNumber,strategyQualityScore:quality.strategyQualityScore,
      relationshipValues:initial.reviewerRelations.map(row=>({characterId:row.characterId,interviewerToApplicantAffinity:row.interviewerToApplicantAffinity})),
      professionFitScore:initial.professionFit.overallScore},
    beforeExecute:async()=>{
      const latest=resolvePlayerJobInterviewStrategyAssessmentSnapshotV1({...input,roundNumber:initial.roundNumber});
      if(latest.source.fingerprint!==initial.source.fingerprint||latest.interview.revision!==initial.interview.revision
        ||latest.progressRevision!==initial.progressRevision
        ||latest.strategy.status!=='locked'||latest.strategy.requestFingerprint!==initial.strategy.requestFingerprint
        ||latest.strategy.evaluation||latest.fingerprint!==initial.fingerprint)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_SOURCE_CHANGED_REQUIRES_REVIEW');
    },
    mutate:async()=>{
      const countries=useWorldStore.getState().countries||[],factions=allWorldFactions(countries).filter(row=>row.id===input.factionId);
      if(factions.length!==1)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_FACTION_NOT_FOUND');
      const applications=factions[0].factionAdmissionApplications||[],rows=applications.filter(row=>row.applicationId===input.applicationId);
      const liveInterview=rows[0]?.playerInterview,liveProgress=liveInterview?.roundProgress;
      const liveStrategy=!liveInterview?undefined:initial.roundNumber===1?liveInterview.strategy
        :liveProgress?.roundStrategies?.find(row=>row.round===initial.roundNumber);
      const roundStateMatches=initial.roundNumber===1
        ?liveInterview?.status==='interviewers-materialized'&&!liveProgress
        :liveInterview?.status==='interview-in-progress'&&liveProgress?.status==='continued'
          &&liveProgress.currentRound===initial.roundNumber-1&&liveProgress.nextRoundNumber===initial.roundNumber
          &&liveProgress.revision===initial.progressRevision;
      if(rows.length!==1||!liveInterview||!roundStateMatches||liveInterview.revision!==initial.interview.revision
        ||liveStrategy?.status!=='locked'||liveStrategy.requestFingerprint!==initial.strategy.requestFingerprint||liveStrategy.evaluation){
        throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_APPLICATION_CHANGED');
      }
      if(resolvePlayerJobInterviewStrategyAssessmentSnapshotV1({...input,roundNumber:initial.roundNumber}).fingerprint!==initial.fingerprint)
        throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_COMMIT_SNAPSHOT_CHANGED');
      const nextStrategy:FactionAdmissionInterviewStrategyV1={...liveStrategy,evaluation};
      let nextInterview:FactionAdmissionPlayerInterviewV1;
      if(initial.roundNumber===1){
        nextInterview={...liveInterview,strategy:nextStrategy,revision:liveInterview.revision+1};
      }else{
        const roundStrategies=(liveProgress!.roundStrategies||[]).map(row=>row.round===initial.roundNumber?nextStrategy:row);
        const nextProgress:FactionAdmissionInterviewProgressV1={...liveProgress!,roundStrategies,
          revision:liveProgress!.revision+1,updatedAtWorldHours:useGameStore.getState().gameTimeInHours};
        nextInterview={...liveInterview,roundProgress:nextProgress,revision:liveInterview.revision+1};
      }
      const nextCountries=mapWorldFactions(countries,faction=>faction.id===input.factionId?{
        ...faction,factionAdmissionApplications:applications.map(application=>application.applicationId===input.applicationId?{...application,playerInterview:nextInterview}:application),
      }:faction);
      await useWorldStore.getState()._internal_setCountries(nextCountries);
      const savedFaction=allWorldFactions(useWorldStore.getState().countries||[]).find(row=>row.id===input.factionId);
      const savedRows=(savedFaction?.factionAdmissionApplications||[]).filter(row=>row.applicationId===input.applicationId);
      const savedInterview=savedRows[0]?.playerInterview;
      const savedStrategy=!savedInterview?undefined:initial.roundNumber===1?savedInterview.strategy
        :savedInterview.roundProgress?.roundStrategies?.find(row=>row.round===initial.roundNumber);
      if(savedRows.length!==1||JSON.stringify(savedStrategy?.evaluation)!==JSON.stringify(evaluation)
        ||savedInterview?.revision!==nextInterview.revision
        ||(initial.roundNumber>1&&savedInterview?.roundProgress?.revision!==nextInterview.roundProgress?.revision))
        throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_READBACK_MISMATCH');
      committed=savedRows[0];return savedRows[0];
    },
  });
  if(!committed){
    const faction=allWorldFactions(useWorldStore.getState().countries||[]).find(row=>row.id===input.factionId);
    const rows=(faction?.factionAdmissionApplications||[]).filter(row=>row.applicationId===input.applicationId);
    const replayInterview=rows[0]?.playerInterview;
    const replayStrategy=!replayInterview?undefined:initial.roundNumber===1?replayInterview.strategy
      :replayInterview.roundProgress?.roundStrategies?.find(row=>row.round===initial.roundNumber);
    const replayed=replayStrategy?.evaluation;
    if(rows.length!==1||!replayed||replayed.requestId!==input.requestId||replayed.requestFingerprint!==requestFingerprint
      ||replayed.evaluationFingerprint!==initial.fingerprint)throw new Error('PLAYER_JOB_INTERVIEW_ASSESSMENT_POST_COMMIT_READBACK_MISMATCH');
    return structuredClone(rows[0]);
  }
  return structuredClone(committed);
}


/**
 * Run the first interview round through the existing story/erotic game-action
 * pipeline. The created scene and its durable round receipt share one
 * TurnTransaction; a rejected callback rolls both back together.
 */
export async function startPlayerJobInterviewRoundForAdmission(input: {
  factionId: string;
  applicationId: string;
  actorCharacterId: string;
  requestId: string;
  roundNumber?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
}): Promise<FactionAdmissionApplicationRecord> {
  if (!input || !INTERVIEW_PREPARATION_REQUEST_PATTERN.test(input.requestId || '')) {
    throw new Error('PLAYER_JOB_INTERVIEW_SCENE_REQUEST_ID_INVALID');
  }
  if (!input.factionId?.trim() || !input.applicationId?.trim() || !input.actorCharacterId?.trim()) {
    throw new Error('PLAYER_JOB_INTERVIEW_SCENE_INPUT_INVALID');
  }
  const protagonistId = useCharacterStore.getState().getProtagonist()?.characterId;
  if (!protagonistId || protagonistId !== input.actorCharacterId) {
    throw new Error('PLAYER_JOB_INTERVIEW_SCENE_PLAYER_ONLY');
  }

  // Replaying the same request returns its durable round receipt. A new round is
  // accepted only after the player explicitly continued from the immediately prior result.
  const roundNumber = input.roundNumber ?? 1;
  if (!Number.isInteger(roundNumber) || roundNumber < 1 || roundNumber > 7) {
    throw new Error('PLAYER_JOB_INTERVIEW_SCENE_ROUND_INVALID');
  }
  const currentFaction = allWorldFactions(useWorldStore.getState().countries || [])
    .filter(row => row.id === input.factionId);
  if (currentFaction.length !== 1) throw new Error('PLAYER_JOB_INTERVIEW_SCENE_FACTION_UNKNOWN_OR_AMBIGUOUS');
  const currentApplications = (currentFaction[0].factionAdmissionApplications || [])
    .filter(row => row.applicationId === input.applicationId);
  if (currentApplications.length !== 1) throw new Error('PLAYER_JOB_INTERVIEW_SCENE_APPLICATION_UNKNOWN_OR_AMBIGUOUS');
  if (currentApplications[0].applicantCharacterId !== input.actorCharacterId) {
    throw new Error('PLAYER_JOB_INTERVIEW_SCENE_APPLICANT_MISMATCH');
  }
  const currentInterview = currentApplications[0].playerInterview;
  const priorProgress = currentInterview?.roundProgress;
  if (priorProgress) {
    const replay = priorProgress.rounds.find(row =>
      row.roundNumber === roundNumber && row.requestId === input.requestId && row.sceneSegmentId,
    );
    if (replay) return structuredClone(currentApplications[0]);
    if (roundNumber === 1 || currentInterview?.status !== 'interview-in-progress'
      || priorProgress.status !== 'continued' || priorProgress.currentRound !== roundNumber - 1
      || priorProgress.nextRoundNumber !== roundNumber || priorProgress.rounds.length !== priorProgress.currentRound) {
      throw new Error('PLAYER_JOB_INTERVIEW_ROUND_NOT_CONTINUABLE');
    }
  } else if (roundNumber !== 1) {
    throw new Error('PLAYER_JOB_INTERVIEW_ROUND_PROGRESS_REQUIRED');
  }

  const initial = resolvePlayerJobInterviewStrategyAssessmentSnapshotV1({ ...input, roundNumber });
  const interview = initial.interview;
  const strategy = initial.strategy;
  const evaluation = strategy.evaluation;
  if (!evaluation || evaluation.status !== 'pre-scene-reviewed'
    || evaluation.evaluationFingerprint !== initial.fingerprint
    || evaluation.strategyRequestFingerprint !== strategy.requestFingerprint
    || evaluation.selectedInterviewerIds.join('|') !== interview.selectedCandidateIds.join('|')
    || (roundNumber === 1 ? evaluation.roundNumber !== undefined && evaluation.roundNumber !== 1
      : evaluation.roundNumber !== roundNumber)) {
    throw new Error('PLAYER_JOB_INTERVIEW_SCENE_REQUIRES_CURRENT_PRE_SCENE_ASSESSMENT');
  }
  const priorRoundProgress = interview.roundProgress;
  if (roundNumber === 1) {
    if (interview.status !== 'interviewers-materialized' || priorRoundProgress) {
      throw new Error('PLAYER_JOB_INTERVIEW_SCENE_STATE_NOT_READY');
    }
  } else if (interview.status !== 'interview-in-progress' || !priorRoundProgress
    || priorRoundProgress.status !== 'continued' || priorRoundProgress.currentRound !== roundNumber - 1
    || priorRoundProgress.nextRoundNumber !== roundNumber || priorRoundProgress.revision !== initial.progressRevision
    || priorRoundProgress.rounds.length !== priorRoundProgress.currentRound) {
    throw new Error('PLAYER_JOB_INTERVIEW_SCENE_NEXT_ROUND_STATE_NOT_READY');
  }

  const selectedCharacters = initial.selectedCharacters;
  const allSelectedIds = selectedCharacters.map(character => character.characterId!);
  const targetCharacters = strategy.mode === 'erotic'
    ? selectedCharacters.filter(character => strategy.affectionOffer?.targetCharacterIds.includes(character.characterId || ''))
    : selectedCharacters;
  if (strategy.mode === 'erotic') {
    if (!strategy.affectionOffer?.locked || targetCharacters.length < 1
      || targetCharacters.some(character => character.gender !== '女性')) {
      throw new Error('PLAYER_JOB_INTERVIEW_SCENE_EROTIC_TARGETS_INVALID');
    }
  }
  const targetNames = targetCharacters.map(character => character.name);
  const targetCharacterIds = targetCharacters.map(character => character.characterId!);
  if (targetNames.length < 1 || targetCharacterIds.length !== targetNames.length
    || new Set(targetCharacterIds).size !== targetCharacterIds.length) {
    throw new Error('PLAYER_JOB_INTERVIEW_SCENE_TARGET_SET_INVALID');
  }

  const context = initial.context;
  const prompt = assertWorldTextAllowed([
    '【组织招聘面试 · 第 ' + roundNumber + ' 轮正式场景】',
    '请通过本游戏当前选择的互动模式，展开本组织与所选岗位的第 ' + roundNumber + ' 轮真实面试场景。',
    '本轮只呈现面试官提问、专业讨论、应聘者回答与现场反馈，不得在此轮直接宣布最终录用、正式入职、薪酬合同生效、组织成员身份、股权或权限授予。',
    '场景可以体现应聘者的实际表现与人物关系，但不得把策略评估分数当作现实事实，也不得凭旁白直接修改任何数值或世界状态。',
    '玩家策略中的物品/资金仍是“投入意向”。除非游戏现有权威交易流程已明确完成，不得描述为已转移、已收取或已入账。',
    '不得替换或绕过当前模式的世界规则、关系变化验证、情爱状态卡、全局内容禁令及现有场景处理流程。',
    '【组织与职位资料】' + JSON.stringify({
      factionName: context.factionName,
      organizationType: context.organizationType || '',
      jobs: context.jobs,
    }),
    '【应聘者】' + JSON.stringify({
      characterId: initial.applicant.characterId,
      name: initial.applicant.name,
      description: initial.applicant.description,
      personality: initial.applicant.personalityTraitsText,
      motivation: initial.applicant.motivation,
      selectedSkills: initial.professionFit.jobs,
    }),
    '【已选面试官】' + JSON.stringify(context.interviewers),
    '【玩家锁定的本轮策略】' + JSON.stringify(context.strategy),
    '【场景前策略评估摘要】' + JSON.stringify({
      summary: evaluation.aiReview.overall.summary,
      logicScore: evaluation.aiReview.overall.logicScore,
      causalScore: evaluation.aiReview.overall.causalScore,
      jobAlignmentScore: evaluation.aiReview.overall.jobAlignmentScore,
      targetSpecificityScore: evaluation.aiReview.overall.targetSpecificityScore,
      riskFlags: evaluation.aiReview.riskFlags,
    }),
    '请让面试官按照各自部门视角与职位职责提出有差异的问题，场景须有实际来回互动；仅生成本轮，不输出结构化录用结果面板。',
  ].join('\n'), '玩家求职面试第一轮场景请求');

  const startedAtWorldHours = useGameStore.getState().gameTimeInHours;
  const mode = strategy.mode;
  const turnMode = mode === 'erotic' ? 'interaction' : 'story';
  const commandId = 'cmd:faction-admission:interview-scene:' + input.requestId;
  const receiptFingerprint = interviewFingerprint({
    requestId: input.requestId,
    roundNumber,
    applicationId: input.applicationId,
    sourceFingerprint: initial.source.fingerprint,
    strategyRequestFingerprint: strategy.requestFingerprint,
    evaluationFingerprint: evaluation.evaluationFingerprint,
    selectedInterviewerCharacterIds: allSelectedIds,
    sceneTargetCharacterIds: targetCharacterIds,
    mode,
  });
  let committedApplication: FactionAdmissionApplicationRecord | null = null;
  const transactionId = await beginTurnTransaction(turnMode);
  try {
    const accepted = await dispatchGameAction({
      mode,
      source: 'faction-interview-panel',
      prompt,
      generateText: true,
      hoursToAdvance: 1,
      trackedGoal: null,
      targetNames,
      turnTransactionId: transactionId,
      onNarrativePrepared: async receipt => {
        assertWorldTextAllowed(receipt.storyText, '玩家求职面试第 ' + roundNumber + ' 轮已生成场景');
        const expectedWorldVersion = useGameStore.getState().worldVersion || 0;
        const eventId = 'evt:faction-admission:interview-scene:' + input.requestId;
        const saved = await executeAuthoritativeMutation({
          mode: turnMode,
          commandType: 'faction.admission.interview.scene.commit',
          actorId: input.actorCharacterId,
          targetId: input.actorCharacterId,
          commandId,
          eventId,
          origin: 'faction-admission:player-interview-scene-receipt',
          expectedWorldVersion,
          parameters: {
            factionId: input.factionId,
            applicationId: input.applicationId,
            requestId: input.requestId,
            receiptFingerprint,
            sourceFingerprint: initial.source.fingerprint,
            strategyRequestFingerprint: strategy.requestFingerprint,
            evaluationFingerprint: evaluation.evaluationFingerprint,
            roundNumber,
            sceneSegmentId: receipt.segmentId,
            mode,
            selectedInterviewerCharacterIds: allSelectedIds,
            sceneTargetCharacterIds: targetCharacterIds,
          },
          beforeExecute: async () => {
            const currentFactionRows = allWorldFactions(useWorldStore.getState().countries || [])
              .filter(row => row.id === input.factionId);
            const apps = currentFactionRows[0]?.factionAdmissionApplications || [];
            const matches = apps.filter(row => row.applicationId === input.applicationId);
            const current = matches[0]?.playerInterview;
            const currentProgress = current?.roundProgress;
            const currentStrategy = !current ? undefined : roundNumber === 1
              ? current.strategy : currentProgress?.roundStrategies?.find(row => row.round === roundNumber);
            const roundStateMatches = roundNumber === 1
              ? current?.status === 'interviewers-materialized' && !currentProgress
              : current?.status === 'interview-in-progress' && currentProgress?.status === 'continued'
                && currentProgress.currentRound === roundNumber - 1 && currentProgress.nextRoundNumber === roundNumber
                && currentProgress.revision === initial.progressRevision;
            const sceneRows = useGameStore.getState().storyHistory.filter(row => row.id === receipt.segmentId);
            if (currentFactionRows.length !== 1 || matches.length !== 1 || !current || !roundStateMatches
              || current.revision !== interview.revision
              || current.selectedCandidateIds.join('|') !== interview.selectedCandidateIds.join('|')
              || currentStrategy?.status !== 'locked'
              || currentStrategy.requestFingerprint !== strategy.requestFingerprint
              || currentStrategy.evaluation?.evaluationFingerprint !== evaluation.evaluationFingerprint
              || sceneRows.length !== 1 || sceneRows[0].story !== receipt.storyText) {
              throw new Error('PLAYER_JOB_INTERVIEW_SCENE_SOURCE_CHANGED_REQUIRES_RETRY');
            }
          },
          mutate: async () => {
            const countries = useWorldStore.getState().countries || [];
            const factions = allWorldFactions(countries).filter(row => row.id === input.factionId);
            if (factions.length !== 1) throw new Error('PLAYER_JOB_INTERVIEW_SCENE_FACTION_NOT_FOUND');
            const applications = factions[0].factionAdmissionApplications || [];
            const rows = applications.filter(row => row.applicationId === input.applicationId);
            if (rows.length !== 1 || !rows[0].playerInterview) {
              throw new Error('PLAYER_JOB_INTERVIEW_SCENE_APPLICATION_CHANGED');
            }
            const liveInterview = rows[0].playerInterview;
            const liveProgress = liveInterview.roundProgress;
            const liveStrategy = roundNumber === 1
              ? liveInterview.strategy : liveProgress?.roundStrategies?.find(row => row.round === roundNumber);
            const roundStateMatches = roundNumber === 1
              ? liveInterview.status === 'interviewers-materialized' && !liveProgress
              : liveInterview.status === 'interview-in-progress' && liveProgress?.status === 'continued'
                && liveProgress.currentRound === roundNumber - 1 && liveProgress.nextRoundNumber === roundNumber
                && liveProgress.revision === initial.progressRevision;
            if (!roundStateMatches || liveInterview.revision !== interview.revision
              || liveInterview.selectedCandidateIds.join('|') !== interview.selectedCandidateIds.join('|')
              || liveStrategy?.status !== 'locked'
              || liveStrategy.requestFingerprint !== strategy.requestFingerprint
              || liveStrategy.evaluation?.evaluationFingerprint !== evaluation.evaluationFingerprint) {
              throw new Error('PLAYER_JOB_INTERVIEW_SCENE_APPLICATION_STALE');
            }
            const sceneRows = useGameStore.getState().storyHistory.filter(row => row.id === receipt.segmentId);
            if (sceneRows.length !== 1 || sceneRows[0].story !== receipt.storyText) {
              throw new Error('PLAYER_JOB_INTERVIEW_SCENE_STORY_READBACK_MISMATCH');
            }
            const committedAtWorldHours = useGameStore.getState().gameTimeInHours;
            const roundReceipt: FactionAdmissionInterviewRoundReceiptV1 = {
              schemaVersion: 1,
              roundNumber: 1,
              status: 'scene-committed',
              requestId: input.requestId,
              requestFingerprint: receiptFingerprint,
              sourceFingerprint: initial.source.fingerprint,
              strategyRequestFingerprint: strategy.requestFingerprint,
              strategyEvaluationFingerprint: evaluation.evaluationFingerprint,
              sourceWorldVersion: evaluation.sourceWorldVersion,
              sceneSegmentId: receipt.segmentId,
              sceneTextFingerprint: interviewFingerprint(receipt.storyText),
              mode,
              selectedInterviewerCharacterIds: allSelectedIds,
              sceneTargetCharacterIds: targetCharacterIds,
              startedAtWorldHours,
              sceneCommittedAtWorldHours: committedAtWorldHours,
            };
            const progress: FactionAdmissionInterviewProgressV1 = roundNumber === 1
              ? {
                  schemaVersion: 1, status: 'awaiting-round-result', currentRound: 1, maximumRounds: 7,
                  rounds: [roundReceipt], revision: 1, updatedAtWorldHours: committedAtWorldHours,
                }
              : {
                  ...liveProgress!, status: 'awaiting-round-result', currentRound: roundNumber,
                  rounds: [...liveProgress!.rounds, roundReceipt], nextRoundNumber: undefined,
                  revision: liveProgress!.revision + 1, updatedAtWorldHours: committedAtWorldHours,
                };
            const nextInterview: FactionAdmissionPlayerInterviewV1 = {
              ...liveInterview,
              status: 'interview-in-progress',
              roundProgress: progress,
              revision: liveInterview.revision + 1,
            };
            const nextCountries = mapWorldFactions(countries, faction => faction.id === input.factionId
              ? {
                  ...faction,
                  factionAdmissionApplications: applications.map(application => application.applicationId === input.applicationId
                    ? { ...application, playerInterview: nextInterview } : application),
                }
              : faction);
            await useWorldStore.getState()._internal_setCountries(nextCountries);
            const savedFaction = allWorldFactions(useWorldStore.getState().countries || [])
              .find(row => row.id === input.factionId);
            const savedRows = (savedFaction?.factionAdmissionApplications || [])
              .filter(row => row.applicationId === input.applicationId);
            if (savedRows.length !== 1
              || JSON.stringify(savedRows[0].playerInterview?.roundProgress) !== JSON.stringify(progress)
              || savedRows[0].playerInterview?.status !== 'interview-in-progress'
              || savedRows[0].playerInterview?.revision !== nextInterview.revision) {
              throw new Error('PLAYER_JOB_INTERVIEW_SCENE_RECEIPT_READBACK_MISMATCH');
            }
            return savedRows[0];
          },
        });
        committedApplication = saved;
      },
    });
    if (!accepted) {
      throw new Error(useGameStore.getState().error || 'PLAYER_JOB_INTERVIEW_SCENE_DISPATCH_REJECTED');
    }
    // TypeScript cannot observe assignment inside the async narrative callback;
    // take an explicit post-dispatch snapshot after the action has completed.
    const sceneCommittedApplication = committedApplication as FactionAdmissionApplicationRecord | null;
    if (!sceneCommittedApplication) throw new Error('PLAYER_JOB_INTERVIEW_SCENE_RECEIPT_NOT_COMMITTED');
    // The existing erotic action path still schedules the female status-card
    // projection after its narrative commit. PRE-10 waits for that same projection
    // before the subsequent asynchronous interviewer-result panel is produced.
    if (mode === 'erotic') await awaitPostCommitEroticStatusRefresh(
      sceneCommittedApplication.playerInterview?.roundProgress?.rounds[sceneCommittedApplication.playerInterview.roundProgress.rounds.length - 1]?.sceneSegmentId || '',
    );
    return structuredClone(sceneCommittedApplication);
  } catch (error) {
    if (hasActiveTurnTransaction()) {
      try {
        await rollbackTurnTransaction(transactionId);
      } catch (rollbackError) {
        throw new Error('PLAYER_JOB_INTERVIEW_SCENE_ROLLBACK_FAILED: '
          + (rollbackError instanceof Error ? rollbackError.message : String(rollbackError)));
      }
    }
    throw error;
  }
}


interface PlayerJobInterviewRoundResultSnapshotV1 {
 source:PlayerInterviewSourceSnapshot;interview:FactionAdmissionPlayerInterviewV1;progress:FactionAdmissionInterviewProgressV1;
 receipt:FactionAdmissionInterviewRoundReceiptV1;applicant:Character;selectedCharacters:Character[];
 reviewerRelations:PlayerJobInterviewInterviewerRelationV1[];
 professionFit:ReturnType<typeof calculatePlayerJobInterviewProfessionFitV1>;
 thresholdPreview:ReturnType<typeof calculatePlayerJobInterviewThresholdPreviewV1>;
 thoughtContext:PlayerJobInterviewRoundThoughtContextV1;sceneTextFingerprint:string;
 sourceWorldVersion:number;evaluatedAtWorldHours:number;fingerprint:string;
}

async function resolvePlayerJobInterviewRoundResultSnapshotV1(input:{
 factionId:string;applicationId:string;actorCharacterId:string;
}):Promise<PlayerJobInterviewRoundResultSnapshotV1>{
 const source=resolvePlayerInterviewSource(input.factionId,input.applicationId);
 if(source.applicantCharacterId!==input.actorCharacterId)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_APPLICANT_MISMATCH');
 const interview=source.application.playerInterview;
 if(!interview||interview.status!=='interview-in-progress'||!interview.roundProgress)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_PROGRESS_MISSING');
 const progress=interview.roundProgress;
 if(progress.status!=='awaiting-round-result'||progress.currentRound<1||progress.currentRound>7||progress.rounds.length!==progress.currentRound)
  throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_NOT_AWAITING');
 const receipt=progress.rounds[progress.rounds.length-1];
 if(!receipt||receipt.roundNumber!==progress.currentRound||receipt.status!=='scene-committed'||receipt.result)
  throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_RECEIPT_INVALID');
 const strategy=receipt.roundNumber===1?interview.strategy:progress.roundStrategies?.find(row=>row.round===receipt.roundNumber);
 if(!strategy||strategy.round!==receipt.roundNumber||strategy.status!=='locked'||strategy.requestFingerprint!==receipt.strategyRequestFingerprint
  ||strategy.evaluation?.evaluationFingerprint!==receipt.strategyEvaluationFingerprint||strategy.evaluation?.status!=='pre-scene-reviewed'
  ||(receipt.roundNumber===1?strategy.evaluation.roundNumber!==undefined&&strategy.evaluation.roundNumber!==1
    :strategy.evaluation.roundNumber!==receipt.roundNumber))
  throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_STRATEGY_REFERENCE_INVALID');
 const expectedIds=interview.selectedCandidateIds.map(id=>interview.candidates.find(row=>row.candidateId===id)?.materializedCharacterId||'');
 if(receipt.selectedInterviewerCharacterIds.join('|')!==expectedIds.join('|')||expectedIds.some(id=>!id))
  throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_SELECTED_SET_CHANGED');

 const manifest=await getActiveStoryArchiveManifest();
 const scene=await getStoryArchiveSceneById(manifest.activeGenerationId,receipt.sceneSegmentId);
 if(!scene||scene.id!==receipt.sceneSegmentId||typeof scene.story!=='string'||!scene.story.trim())
  throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_ARCHIVED_SCENE_MISSING');
 const sceneTextFingerprint=interviewFingerprint(scene.story);
 if(sceneTextFingerprint!==receipt.sceneTextFingerprint)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_ARCHIVED_SCENE_FINGERPRINT_MISMATCH');
 if((receipt.mode==='erotic')!==!!scene.isInteractionSegment)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_SCENE_MODE_MISMATCH');

 const countries=useWorldStore.getState().countries||[];
 const factionRows=allWorldFactions(countries).filter(row=>row.id===input.factionId);
 if(factionRows.length!==1)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_FACTION_UNKNOWN');
 const faction=factionRows[0];
 const characters=useCharacterStore.getState().getAllCharacters();
 const applicantRows=characters.filter(row=>row.characterId===input.actorCharacterId);
 if(applicantRows.length!==1||applicantRows[0].lifeStatus==='deceased')throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_APPLICANT_UNAVAILABLE');
 const applicant=applicantRows[0];
 const candidates=interview.selectedCandidateIds.map(candidateId=>{
  const rows=interview.candidates.filter(row=>row.candidateId===candidateId);
  if(rows.length!==1||!rows[0].materializedCharacterId)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_CANDIDATE_INVALID');
  return rows[0];
 });
 const selectedCharacters=candidates.map(candidate=>{
  const rows=characters.filter(row=>row.characterId===candidate.materializedCharacterId);
  if(rows.length!==1||rows[0].lifeStatus==='deceased'||rows[0].age<18||rows[0].ageInDays<18*365
   ||rows[0].name!==candidate.character.name||rows[0].gender!==candidate.character.gender)
   throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_INTERVIEWER_UNAVAILABLE');
  return rows[0];
 });
 if(receipt.selectedInterviewerCharacterIds.length!==selectedCharacters.length
  ||receipt.selectedInterviewerCharacterIds.some((id,index)=>id!==selectedCharacters[index].characterId))
  throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_RECEIPT_INTERVIEWER_MISMATCH');
 const sceneTargetCharacters=selectedCharacters.filter(row=>receipt.sceneTargetCharacterIds.includes(row.characterId||''));
 if(sceneTargetCharacters.length!==receipt.sceneTargetCharacterIds.length||sceneTargetCharacters.length<1)
  throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_SCENE_TARGET_SET_INVALID');
 if(receipt.mode==='erotic'){
  if(strategy.mode!=='erotic'||!strategy.affectionOffer?.locked
   ||sceneTargetCharacters.some(row=>row.gender!=='女性'||!strategy.affectionOffer?.targetCharacterIds.includes(row.characterId||'')))
   throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_EROTIC_TARGET_SCOPE_INVALID');
 }else if(receipt.mode!=='story'||strategy.mode!=='story'
  ||receipt.sceneTargetCharacterIds.join('|')!==receipt.selectedInterviewerCharacterIds.join('|'))
  throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_STORY_TARGET_SCOPE_INVALID');

 const openings=source.application.selectedJobOptions.map(option=>{
  const rows=(faction.jobOpenings||[]).filter(row=>row.id===option.jobOpeningId);
  if(rows.length!==1||!rows[0].active||rows[0].openingsRemaining<=0||validateFactionJobOpening(rows[0]).length)
   throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_JOB_OPENING_CHANGED');
  return rows[0];
 }).sort((a,b)=>a.id.localeCompare(b.id));
 const professionFit=calculatePlayerJobInterviewProfessionFitV1({
  jobs:openings.map(opening=>{
   const selectedSkillId=source.application.selection.jobSkillIdByOpeningId[opening.id];
   if(typeof selectedSkillId!=='string'||!selectedSkillId.trim())throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_SELECTED_SKILL_MISSING');
   return {jobOpeningId:opening.id,title:opening.title,requiredSkillCategory:opening.requiredSkillCategory,
    requiredSkillSubCategory:opening.requiredSkillSubCategory,minimumSkillTier:opening.minimumSkillTier,
    positionTier:opening.positionTier,selectedSkillId};
  }),
  skills:applicant.skills.map(skill=>({id:skill.id,name:skill.name,tier:skill.tier,
   category:(skill as typeof skill & {category?:string}).category,subCategory:(skill as typeof skill & {subCategory?:string}).subCategory})),
 });
 const reviewerRelations:PlayerJobInterviewInterviewerRelationV1[]=selectedCharacters.map(character=>({
  characterId:character.characterId!,name:character.name,
  interviewerToApplicantAffinity:getDirectedAffinity(character.name,applicant.name),
  applicantToInterviewerAffinity:getDirectedAffinity(applicant.name,character.name),
 }));
 const thresholdPreview=calculatePlayerJobInterviewThresholdPreviewV1(reviewerRelations,professionFit.overallScore);
 const thoughtContext=validatePlayerJobInterviewRoundThoughtContextV1({
  schemaVersion:1,applicationId:input.applicationId,roundNumber:receipt.roundNumber,sceneSegmentId:receipt.sceneSegmentId,
  sceneText:scene.story,factionName:faction.name,mode:receipt.mode,
  jobs:openings.map(opening=>({jobOpeningId:opening.id,title:opening.title,description:opening.description,
   ...(opening.department?{department:opening.department}:{}),...(opening.businessDomain?{businessDomain:opening.businessDomain}:{})})),
  applicant:{characterId:applicant.characterId!,name:applicant.name,description:applicant.description||'',
   personalityTraitsText:applicant.personalityTraitsText||'',motivation:applicant.motivation||''},
  interviewers:sceneTargetCharacters.map(character=>{
   const candidate=candidates.find(row=>row.materializedCharacterId===character.characterId);
   if(!candidate)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_TARGET_CANDIDATE_MISSING');
   return {characterId:character.characterId!,name:character.name,gender:character.gender as '男性'|'女性',
    interviewRole:candidate.interviewRole,departmentPerspective:candidate.departmentPerspective,
    description:character.description||'',personalityTraitsText:character.personalityTraitsText||'',
    motivation:character.motivation||'',preferencesText:character.preferences?.text||''};
  }),
 });
 const sourceWorldVersion=useGameStore.getState().worldVersion||0;
 const evaluatedAtWorldHours=useGameStore.getState().gameTimeInHours;
 const fingerprint=interviewFingerprint({
  receipt:{requestId:receipt.requestId,requestFingerprint:receipt.requestFingerprint,sceneSegmentId:receipt.sceneSegmentId,
   sceneTextFingerprint:receipt.sceneTextFingerprint,strategyRequestFingerprint:receipt.strategyRequestFingerprint,
   strategyEvaluationFingerprint:receipt.strategyEvaluationFingerprint,mode:receipt.mode,
   selectedInterviewerCharacterIds:receipt.selectedInterviewerCharacterIds,sceneTargetCharacterIds:receipt.sceneTargetCharacterIds},
  applicant:{characterId:applicant.characterId,name:applicant.name,lifeStatus:applicant.lifeStatus},
  selectedCharacters:selectedCharacters.map(row=>({characterId:row.characterId,name:row.name,gender:row.gender,age:row.age,
   description:row.description,personalityTraitsText:row.personalityTraitsText,motivation:row.motivation,preferences:row.preferences?.text||''})),
  reviewerRelations,professionFit,sourceWorldVersion,
 });
 return {source,interview,progress,receipt,applicant,selectedCharacters,reviewerRelations,professionFit,
  thresholdPreview,thoughtContext,sceneTextFingerprint,sourceWorldVersion,evaluatedAtWorldHours,fingerprint};
}

export async function evaluatePlayerJobInterviewRoundForAdmission(input:{
 factionId:string;applicationId:string;actorCharacterId:string;requestId:string;aiConfig:AIConfig;
}):Promise<FactionAdmissionApplicationRecord>{
 if(!input||!INTERVIEW_PREPARATION_REQUEST_PATTERN.test(input.requestId||''))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_REQUEST_ID_INVALID');
 if(!input.factionId?.trim()||!input.applicationId?.trim()||!input.actorCharacterId?.trim())throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_INPUT_INVALID');
 const protagonistId=useCharacterStore.getState().getProtagonist()?.characterId;
 if(!protagonistId||protagonistId!==input.actorCharacterId)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_PLAYER_ONLY');
 const factions=allWorldFactions(useWorldStore.getState().countries||[]).filter(row=>row.id===input.factionId);
 if(factions.length!==1)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_FACTION_UNKNOWN');
 const applications=(factions[0].factionAdmissionApplications||[]).filter(row=>row.applicationId===input.applicationId);
 if(applications.length!==1||applications[0].applicantCharacterId!==input.actorCharacterId||!applications[0].playerInterview?.roundProgress)
  throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_APPLICATION_UNKNOWN');
 const progress=applications[0].playerInterview!.roundProgress!;
 const existing=progress.rounds[progress.rounds.length-1];
 if(existing?.result)return structuredClone(applications[0]);
 if(progress.status!=='awaiting-round-result')throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_NOT_AWAITING');

 const initial=await resolvePlayerJobInterviewRoundResultSnapshotV1(input);
 const thoughts=await generatePlayerJobInterviewRoundThoughtHypotheses(initial.thoughtContext,input.aiConfig);
 const outcome=initial.thresholdPreview.signal==='below-preview-threshold'?'failed':'passed';
 const requestFingerprint=interviewFingerprint({requestId:input.requestId,applicationId:input.applicationId,
  roundNumber:initial.receipt.roundNumber,receiptRequestFingerprint:initial.receipt.requestFingerprint,resultEvidenceFingerprint:initial.fingerprint});
 const result:FactionAdmissionInterviewRoundResultV1={
  schemaVersion:1,status:'result-ready',requestId:input.requestId,requestFingerprint,sourceFingerprint:initial.source.fingerprint,
  sceneSegmentId:initial.receipt.sceneSegmentId,sceneTextFingerprint:initial.sceneTextFingerprint,
  sourceWorldVersion:initial.sourceWorldVersion,evaluatedAtWorldHours:useGameStore.getState().gameTimeInHours,outcome,
  reviewers:initial.reviewerRelations.map(row=>({...row,thresholdSelected:initial.thresholdPreview.consideredInterviewerIds.includes(row.characterId)})),
  professionFit:initial.professionFit,threshold:{...initial.thresholdPreview,finalOutcome:true,roundOutcome:outcome},aiThoughts:thoughts,
 };
 const commandId='cmd:faction-admission:interview-result:'+input.requestId,eventId='evt:faction-admission:interview-result:'+input.requestId;
 let committed:FactionAdmissionApplicationRecord|null=null;
 await executeAuthoritativeMutation({
  mode:initial.receipt.mode==='erotic'?'interaction':'story',commandType:'faction.admission.interview.result.record',
  actorId:input.actorCharacterId,targetId:input.actorCharacterId,commandId,eventId,
  origin:'faction-admission:player-interview-round-result',expectedWorldVersion:initial.sourceWorldVersion,
  parameters:{factionId:input.factionId,applicationId:input.applicationId,requestId:input.requestId,
   roundNumber:initial.receipt.roundNumber,receiptRequestFingerprint:initial.receipt.requestFingerprint,
   sceneSegmentId:initial.receipt.sceneSegmentId,resultEvidenceFingerprint:initial.fingerprint,roundOutcome:outcome,
   professionFitScore:initial.professionFit.overallScore,
   relationshipValues:initial.reviewerRelations.map(row=>({characterId:row.characterId,interviewerToApplicantAffinity:row.interviewerToApplicantAffinity}))},
  beforeExecute:async()=>{
   const latest=await resolvePlayerJobInterviewRoundResultSnapshotV1(input);
   if(latest.source.fingerprint!==initial.source.fingerprint||latest.progress.revision!==initial.progress.revision
    ||latest.receipt.sceneSegmentId!==initial.receipt.sceneSegmentId||latest.receipt.result||latest.fingerprint!==initial.fingerprint)
    throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_SOURCE_CHANGED_REQUIRES_REVIEW');
  },
  mutate:async()=>{
   const countries=useWorldStore.getState().countries||[],liveFactions=allWorldFactions(countries).filter(row=>row.id===input.factionId);
   if(liveFactions.length!==1)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_FACTION_CHANGED');
   const liveApplications=liveFactions[0].factionAdmissionApplications||[];
   const rows=liveApplications.filter(row=>row.applicationId===input.applicationId),liveInterview=rows[0]?.playerInterview;
   if(rows.length!==1||rows[0].applicantCharacterId!==input.actorCharacterId||!liveInterview||liveInterview.status!=='interview-in-progress'
    ||!liveInterview.roundProgress||liveInterview.roundProgress.status!=='awaiting-round-result'
    ||liveInterview.roundProgress.revision!==initial.progress.revision)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_APPLICATION_CHANGED');
   const currentReceipt=liveInterview.roundProgress.rounds[liveInterview.roundProgress.rounds.length-1];
   if(!currentReceipt||currentReceipt.sceneSegmentId!==initial.receipt.sceneSegmentId||currentReceipt.result
    ||currentReceipt.requestFingerprint!==initial.receipt.requestFingerprint)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_RECEIPT_CHANGED');
   const latest=await resolvePlayerJobInterviewRoundResultSnapshotV1(input);
   if(latest.fingerprint!==initial.fingerprint)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_COMMIT_SNAPSHOT_CHANGED');
   const nextReceipt:FactionAdmissionInterviewRoundReceiptV1={...currentReceipt,result};
   const terminalRoundFailure=outcome==='failed'&&initial.progress.currentRound===7;
   const resultRecordedAtWorldHours=useGameStore.getState().gameTimeInHours;
   const nextProgress:FactionAdmissionInterviewProgressV1={...liveInterview.roundProgress,
    status:terminalRoundFailure?'failed':'round-result-ready',
    rounds:liveInterview.roundProgress.rounds.map(row=>row.roundNumber===currentReceipt.roundNumber?nextReceipt:row),
    revision:liveInterview.roundProgress.revision+1,updatedAtWorldHours:resultRecordedAtWorldHours,
    ...(terminalRoundFailure?{completedAtWorldHours:resultRecordedAtWorldHours}:{})};
   const nextInterview:FactionAdmissionPlayerInterviewV1={...liveInterview,
    ...(terminalRoundFailure?{status:'completed' as const}:{}),
    roundProgress:nextProgress,revision:liveInterview.revision+1};
   const nextCountries=mapWorldFactions(countries,faction=>faction.id===input.factionId?{
    ...faction,factionAdmissionApplications:liveApplications.map(application=>application.applicationId===input.applicationId
     ?{...application,playerInterview:nextInterview}:application),
   }:faction);
   await useWorldStore.getState()._internal_setCountries(nextCountries);
   const savedFaction=allWorldFactions(useWorldStore.getState().countries||[]).find(row=>row.id===input.factionId);
   const savedRows=(savedFaction?.factionAdmissionApplications||[]).filter(row=>row.applicationId===input.applicationId);
   const savedInterview=savedRows[0]?.playerInterview,savedProgress=savedInterview?.roundProgress;
   const savedReceipt=savedProgress?.rounds.find(row=>row.roundNumber===currentReceipt.roundNumber);
   if(savedRows.length!==1||savedInterview?.revision!==nextInterview.revision||savedProgress?.revision!==nextProgress.revision
    ||savedProgress.status!==nextProgress.status||savedInterview?.status!==nextInterview.status
    ||JSON.stringify(savedReceipt?.result)!==JSON.stringify(result))
    throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_READBACK_MISMATCH');
   committed=savedRows[0];return savedRows[0];
  },
 });
 if(!committed){
  const faction=allWorldFactions(useWorldStore.getState().countries||[]).find(row=>row.id===input.factionId);
  const rows=(faction?.factionAdmissionApplications||[]).filter(row=>row.applicationId===input.applicationId);
  const receipt=rows[0]?.playerInterview?.roundProgress?.rounds.find(row=>row.roundNumber===initial.receipt.roundNumber);
  if(rows.length!==1||!receipt?.result||receipt.result.requestId!==input.requestId
   ||receipt.result.requestFingerprint!==requestFingerprint||receipt.result.sceneSegmentId!==initial.receipt.sceneSegmentId)
   throw new Error('PLAYER_JOB_INTERVIEW_ROUND_RESULT_POST_COMMIT_READBACK_MISMATCH');
  return structuredClone(rows[0]);
 }
 return structuredClone(committed);
}



export async function decidePlayerJobInterviewRoundForAdmission(input:{
 factionId:string;
 applicationId:string;
 actorCharacterId:string;
 requestId:string;
 decision:'continue'|'finish-now';
}):Promise<FactionAdmissionApplicationRecord>{
 if(!input||!INTERVIEW_PREPARATION_REQUEST_PATTERN.test(input.requestId||''))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_REQUEST_ID_INVALID');
 if(!input.factionId?.trim()||!input.applicationId?.trim()||!input.actorCharacterId?.trim()
  ||(input.decision!=='continue'&&input.decision!=='finish-now'))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_INPUT_INVALID');
 const protagonistId=useCharacterStore.getState().getProtagonist()?.characterId;
 if(!protagonistId||protagonistId!==input.actorCharacterId)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_PLAYER_ONLY');
 const initial=resolvePlayerInterviewSource(input.factionId,input.applicationId);
 if(initial.applicantCharacterId!==input.actorCharacterId)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_APPLICANT_MISMATCH');
 const interview=initial.application.playerInterview,progress=interview?.roundProgress;
 if(!interview||!progress)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_PROGRESS_MISSING');
 const latestReceipt=progress.rounds.find(row=>row.roundNumber===progress.currentRound);
 if(!latestReceipt?.result||latestReceipt.roundNumber!==progress.currentRound)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_RESULT_MISSING');
 const requestFingerprint=interviewFingerprint({
  requestId:input.requestId,applicationId:input.applicationId,roundNumber:progress.currentRound,
  resultRequestFingerprint:latestReceipt.result.requestFingerprint,decision:input.decision,
 });
 const priorRequest=progress.decisions?.find(row=>row.requestId===input.requestId);
 if(priorRequest){
  if(priorRequest.decision!==input.decision||priorRequest.roundNumber!==progress.currentRound
   ||priorRequest.requestFingerprint!==requestFingerprint)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_REPLAY_MISMATCH');
  return structuredClone(initial.application);
 }
 if(interview.status!=='interview-in-progress'||progress.status!=='round-result-ready')throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_NOT_AVAILABLE');
 if(progress.rounds.length!==progress.currentRound||progress.currentRound<1||progress.currentRound>7
  ||progress.maximumRounds!==7)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_PROGRESS_INVALID');
 if(progress.decisions?.some(row=>row.roundNumber===progress.currentRound))throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_ALREADY_RECORDED');
 const passed=latestReceipt.result.outcome==='passed';
 if(input.decision==='finish-now'&&!passed)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_CANNOT_FINISH_FAILED_ROUND');
 if(input.decision==='continue'&&progress.currentRound>=7)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_MAXIMUM_REACHED');
 if(latestReceipt.result.outcome!=='passed'&&latestReceipt.result.outcome!=='failed')throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_RESULT_INVALID');

 const expectedWorldVersion=useGameStore.getState().worldVersion||0;
 const decisionRecord:FactionAdmissionInterviewRoundDecisionV1={
  schemaVersion:1,roundNumber:progress.currentRound,decision:input.decision,
  requestId:input.requestId,requestFingerprint,sourceFingerprint:initial.fingerprint,
  resultRequestFingerprint:latestReceipt.result.requestFingerprint,
  decidedAtWorldHours:useGameStore.getState().gameTimeInHours,
 };
 const commandId='cmd:faction-admission:interview-round-decision:'+input.requestId;
 const eventId='evt:faction-admission:interview-round-decision:'+input.requestId;
 let committed:FactionAdmissionApplicationRecord|null=null;
 await executeAuthoritativeMutation({
  mode:latestReceipt.mode==='erotic'?'interaction':'story',
  commandType:'faction.admission.interview.round.decision',
  actorId:input.actorCharacterId,targetId:input.actorCharacterId,commandId,eventId,
  origin:'faction-admission:player-interview-round-decision',
  expectedWorldVersion,
  parameters:{factionId:input.factionId,applicationId:input.applicationId,requestId:input.requestId,
   decision:input.decision,roundNumber:progress.currentRound,progressRevision:progress.revision,
   resultRequestFingerprint:latestReceipt.result.requestFingerprint,decisionRequestFingerprint:requestFingerprint},
  beforeExecute:async()=>{
   const latest=resolvePlayerInterviewSource(input.factionId,input.applicationId);
   const latestInterview=latest.application.playerInterview,latestProgress=latestInterview?.roundProgress;
   const latestReceipt=latestProgress?.rounds.find(row=>row.roundNumber===progress.currentRound);
   if(latest.fingerprint!==initial.fingerprint||latest.applicantCharacterId!==input.actorCharacterId
    ||latestInterview?.status!=='interview-in-progress'||latestProgress?.status!=='round-result-ready'
    ||latestProgress.revision!==progress.revision||!latestReceipt?.result
    ||latestReceipt.result.requestFingerprint!==decisionRecord.resultRequestFingerprint
    ||latestProgress.decisions?.some(row=>row.roundNumber===progress.currentRound)){
    throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_SOURCE_CHANGED_REQUIRES_REVIEW');
   }
  },
  mutate:async()=>{
   const countries=useWorldStore.getState().countries||[];
   const factions=allWorldFactions(countries).filter(row=>row.id===input.factionId);
   if(factions.length!==1)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_FACTION_NOT_FOUND');
   const applications=factions[0].factionAdmissionApplications||[];
   const rows=applications.filter(row=>row.applicationId===input.applicationId);
   const liveInterview=rows[0]?.playerInterview,liveProgress=liveInterview?.roundProgress;
   if(rows.length!==1||rows[0].applicantCharacterId!==input.actorCharacterId
    ||liveInterview?.status!=='interview-in-progress'||!liveProgress
    ||liveProgress.status!=='round-result-ready'||liveProgress.revision!==progress.revision
    ||liveProgress.currentRound!==progress.currentRound||liveProgress.maximumRounds!==7){
    throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_APPLICATION_CHANGED');
   }
   const currentReceipt=liveProgress.rounds.find(row=>row.roundNumber===progress.currentRound);
   if(!currentReceipt?.result||currentReceipt.result.requestFingerprint!==decisionRecord.resultRequestFingerprint
    ||liveProgress.decisions?.some(row=>row.roundNumber===progress.currentRound)){
    throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_RESULT_CHANGED');
   }
   if(input.decision==='finish-now'&&currentReceipt.result.outcome!=='passed')throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_FINISH_GATE_CHANGED');
   if(input.decision==='continue'&&liveProgress.currentRound>=7)throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_MAXIMUM_REACHED');
   const committedAt=useGameStore.getState().gameTimeInHours;
   const nextProgress:FactionAdmissionInterviewProgressV1={
    ...liveProgress,
    status:input.decision==='continue'?'continued':'passed',
    ...(input.decision==='continue'?{nextRoundNumber:(liveProgress.currentRound+1) as 2|3|4|5|6|7}:{nextRoundNumber:undefined,completedAtWorldHours:committedAt}),
    decisions:[...(liveProgress.decisions||[]),{...decisionRecord,decidedAtWorldHours:committedAt}],
    revision:liveProgress.revision+1,updatedAtWorldHours:committedAt,
   };
   const nextInterview:FactionAdmissionPlayerInterviewV1={
    ...liveInterview,
    ...(input.decision==='finish-now'?{status:'completed' as const}:{}),
    roundProgress:nextProgress,revision:liveInterview.revision+1,
   };
   const nextCountries=mapWorldFactions(countries,faction=>faction.id===input.factionId?{
    ...faction,factionAdmissionApplications:applications.map(application=>application.applicationId===input.applicationId
     ?{...application,playerInterview:nextInterview}:application),
   }:faction);
   await useWorldStore.getState()._internal_setCountries(nextCountries);
   const committedFaction=allWorldFactions(useWorldStore.getState().countries||[]).find(row=>row.id===input.factionId);
   const savedRows=(committedFaction?.factionAdmissionApplications||[]).filter(row=>row.applicationId===input.applicationId);
   const savedInterview=savedRows[0]?.playerInterview,savedProgress=savedInterview?.roundProgress;
   const savedDecision=savedProgress?.decisions?.find(row=>row.requestId===input.requestId);
   if(savedRows.length!==1||savedInterview?.revision!==nextInterview.revision||savedInterview?.status!==nextInterview.status
    ||savedProgress?.revision!==nextProgress.revision||savedProgress?.status!==nextProgress.status
    ||savedProgress?.nextRoundNumber!==nextProgress.nextRoundNumber
    ||JSON.stringify(savedDecision)!==JSON.stringify(nextProgress.decisions?.[nextProgress.decisions.length-1])){
    throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_READBACK_MISMATCH');
   }
   committed=savedRows[0];return savedRows[0];
  },
 });
 if(!committed){
  const latest=resolvePlayerInterviewSource(input.factionId,input.applicationId);
  const savedDecision=latest.application.playerInterview?.roundProgress?.decisions?.find(row=>row.requestId===input.requestId);
  if(!savedDecision||savedDecision.requestFingerprint!==requestFingerprint||savedDecision.decision!==input.decision){
   throw new Error('PLAYER_JOB_INTERVIEW_ROUND_DECISION_POST_COMMIT_READBACK_MISMATCH');
  }
  return structuredClone(latest.application);
 }
 return structuredClone(committed);
}


/**
 * Applicant explicitly accepts the salary quotes tied to the completed interview.
 * This receipt is separate from C-layer approval, employment, and payroll.
 */
export async function acceptPlayerInterviewSalaryQuoteForAdmission(input: {
  factionId: string;
  applicationId: string;
  actorCharacterId: string;
  requestId: string;
}): Promise<FactionAdmissionApplicationRecord> {
  if (!input || !INTERVIEW_PREPARATION_REQUEST_PATTERN.test(input.requestId || '')
    || !input.factionId?.trim() || !input.applicationId?.trim() || !input.actorCharacterId?.trim()) {
    throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_INPUT_INVALID');
  }
  const protagonistId = useCharacterStore.getState().getProtagonist()?.characterId;
  if (!protagonistId || protagonistId !== input.actorCharacterId) {
    throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_PLAYER_ONLY');
  }
  const initial = resolvePlayerInterviewSource(input.factionId, input.applicationId);
  if (initial.applicantCharacterId !== input.actorCharacterId) {
    throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_APPLICANT_MISMATCH');
  }
  const interview = initial.application.playerInterview;
  const progress = interview?.roundProgress;
  if (!interview || interview.status !== 'completed' || !progress || progress.status !== 'passed') {
    throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_FINISH_REQUIRED');
  }
  if (initial.fingerprint !== interview.sourceFingerprint) {
    throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_SOURCE_STALE');
  }

  const existing = interview.salaryAcceptance;
  if (existing) {
    if (existing.requestId === input.requestId
      && existing.acceptedByCharacterId === input.actorCharacterId
      && existing.sourceFingerprint === initial.fingerprint) {
      resolveAcceptedPlayerJobInterviewSalaryQuotesForAdmission({
        factionId: input.factionId,
        applicationId: input.applicationId,
        applicantCharacterId: input.actorCharacterId,
      });
      return structuredClone(initial.application);
    }
    throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ALREADY_ACCEPTED');
  }

  const acceptance = createPlayerInterviewSalaryAcceptanceV1({
    requestId: input.requestId,
    sourceFingerprint: initial.fingerprint,
    acceptedByCharacterId: input.actorCharacterId,
    acceptedAtWorldHours: useGameStore.getState().gameTimeInHours,
    progress,
    selectedJobOpeningIds: initial.application.selectedJobOptions.map(row => row.jobOpeningId),
    openings: initial.openings,
  });
  const expectedWorldVersion = useGameStore.getState().worldVersion || 0;
  const commandId = 'cmd:faction-admission:interview-salary-accept:' + input.requestId;
  const eventId = 'evt:faction-admission:interview-salary-accept:' + input.requestId;
  let committed: FactionAdmissionApplicationRecord | null = null;
  await executeAuthoritativeMutation({
    mode: 'story',
    commandType: 'faction.admission.interview.salary.accept',
    actorId: input.actorCharacterId,
    targetId: input.actorCharacterId,
    commandId,
    eventId,
    origin: 'faction-admission:player-interview-salary-acceptance',
    expectedWorldVersion,
    parameters: {
      factionId: input.factionId,
      applicationId: input.applicationId,
      requestId: input.requestId,
      sourceFingerprint: initial.fingerprint,
      acceptanceFingerprint: acceptance.requestFingerprint,
      roundNumber: acceptance.roundNumber,
      resultRequestFingerprint: acceptance.resultRequestFingerprint,
      decisionRequestFingerprint: acceptance.decisionRequestFingerprint,
      quotes: acceptance.quotes,
    },
    beforeExecute: async () => {
      const latest = resolvePlayerInterviewSource(input.factionId, input.applicationId);
      const latestInterview = latest.application.playerInterview;
      if (latest.applicantCharacterId !== input.actorCharacterId
        || latest.fingerprint !== initial.fingerprint
        || latestInterview?.sourceFingerprint !== initial.fingerprint
        || latestInterview.status !== 'completed'
        || latestInterview.roundProgress?.status !== 'passed'
        || latestInterview.roundProgress.revision !== progress.revision
        || latestInterview.salaryAcceptance) {
        throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_SOURCE_CHANGED_REQUIRES_REVIEW');
      }
    },
    mutate: async () => {
      const latest = resolvePlayerInterviewSource(input.factionId, input.applicationId);
      const liveInterview = latest.application.playerInterview;
      const liveProgress = liveInterview?.roundProgress;
      if (latest.fingerprint !== initial.fingerprint
        || latest.applicantCharacterId !== input.actorCharacterId
        || !liveInterview || liveInterview.status !== 'completed'
        || liveInterview.sourceFingerprint !== initial.fingerprint
        || !liveProgress || liveProgress.status !== 'passed'
        || liveProgress.revision !== progress.revision
        || liveInterview.salaryAcceptance) {
        throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_APPLICATION_CHANGED');
      }
      const nextInterview = {
        ...liveInterview,
        salaryAcceptance: acceptance,
        revision: liveInterview.revision + 1,
      };
      const countries = useWorldStore.getState().countries || [];
      const factions = allWorldFactions(countries).filter(row => row.id === input.factionId);
      if (factions.length !== 1) throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_FACTION_NOT_FOUND');
      const applications = factions[0].factionAdmissionApplications || [];
      const rows = applications.filter(row => row.applicationId === input.applicationId);
      if (rows.length !== 1 || rows[0].applicantCharacterId !== input.actorCharacterId) {
        throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_APPLICATION_NOT_FOUND');
      }
      const nextCountries = mapWorldFactions(countries, faction => faction.id === input.factionId ? {
        ...faction,
        factionAdmissionApplications: applications.map(application => application.applicationId === input.applicationId
          ? { ...application, playerInterview: nextInterview } : application),
      } : faction);
      await useWorldStore.getState()._internal_setCountries(nextCountries);
      const savedFaction = allWorldFactions(useWorldStore.getState().countries || [])
        .find(row => row.id === input.factionId);
      const savedRows = (savedFaction?.factionAdmissionApplications || [])
        .filter(row => row.applicationId === input.applicationId);
      if (savedRows.length !== 1
        || savedRows[0].playerInterview?.revision !== nextInterview.revision
        || JSON.stringify(savedRows[0].playerInterview?.salaryAcceptance) !== JSON.stringify(acceptance)) {
        throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_READBACK_MISMATCH');
      }
      committed = savedRows[0];
      return savedRows[0];
    },
  });
  if (!committed) {
    const latest = resolvePlayerInterviewSource(input.factionId, input.applicationId);
    const saved = latest.application.playerInterview?.salaryAcceptance;
    if (!saved || saved.requestId !== input.requestId
      || saved.requestFingerprint !== acceptance.requestFingerprint) {
      throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_POST_COMMIT_READBACK_MISMATCH');
    }
    return structuredClone(latest.application);
  }
  return structuredClone(committed);
}

/** Revalidate a stored acceptance against the live C-layer source before hiring. */
export function resolveAcceptedPlayerJobInterviewSalaryQuotesForAdmission(input: {
  factionId: string;
  applicationId: string;
  applicantCharacterId: string;
}): InterviewSalaryQuoteBoundV1[] {
  if (!input?.factionId?.trim() || !input.applicationId?.trim() || !input.applicantCharacterId?.trim()) {
    throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTED_QUOTE_INPUT_INVALID');
  }
  const initial = resolvePlayerInterviewSource(input.factionId, input.applicationId);
  if (initial.applicantCharacterId !== input.applicantCharacterId) {
    throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTED_QUOTE_APPLICANT_MISMATCH');
  }
  const interview = initial.application.playerInterview;
  const acceptance = interview?.salaryAcceptance;
  const progress = interview?.roundProgress;
  if (!interview || interview.status !== 'completed' || !progress || progress.status !== 'passed' || !acceptance) {
    throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_REQUIRED_BEFORE_HIRING');
  }
  if (initial.fingerprint !== interview.sourceFingerprint
    || acceptance.sourceFingerprint !== initial.fingerprint
    || acceptance.acceptedByCharacterId !== initial.applicantCharacterId) {
    throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_SOURCE_STALE');
  }
  const reconstructed = createPlayerInterviewSalaryAcceptanceV1({
    requestId: acceptance.requestId,
    sourceFingerprint: initial.fingerprint,
    acceptedByCharacterId: acceptance.acceptedByCharacterId,
    acceptedAtWorldHours: acceptance.acceptedAtWorldHours,
    progress,
    selectedJobOpeningIds: initial.application.selectedJobOptions.map(row => row.jobOpeningId),
    openings: initial.openings,
  });
  if (JSON.stringify(reconstructed) !== JSON.stringify(acceptance)) {
    throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_BINDING_MISMATCH');
  }
  return structuredClone(acceptance.quotes);
}
