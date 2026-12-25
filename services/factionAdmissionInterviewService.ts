import type { AIConfig, Character } from '../types';
import { normalizeCharacterDisplayName } from '../domain/characterIdentityRules';
import { preparePlayerJobInterviewerCharacterDrafts } from './playerJobInterviewCandidateService';
import { generatePlayerJobInterviewCandidateSeeds } from './aiService';
import { useWorldStore } from '../stores/useWorldStore';
import { useGameStore } from '../stores/useGameStore';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { allWorldFactions, mapWorldFactions } from '../domain/worldTerritory';
import { buildFactionAdmissionPlan, validateFactionAdmissionSelection, type FactionAdmissionApplicationRecord, type FactionAdmissionPlayerInterviewV1, type FactionAdmissionSelection } from '../domain/factionAdmissionRules';
import { validatePlayerJobInterviewerSelectionV1 } from '../domain/playerJobInterviewRules';
import { validateFactionJobOpening } from '../domain/professionRules';
import { useCharacterStore } from '../stores/useCharacterStore';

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
  const cSelection: FactionAdmissionSelection = {
    territorialOptionIds: [],
    requestMembership: false,
    jobOpeningIds: [...application.selection.jobOpeningIds],
    jobSkillIdByOpeningId: { ...application.selection.jobSkillIdByOpeningId },
    ...(application.selection.interviewerPreferenceText !== undefined
      ? { interviewerPreferenceText: application.selection.interviewerPreferenceText } : {}),
    retainExistingTerritorialAffiliationIds: [],
    endExistingTerritorialAffiliationIds: [],
  };
  const selectionValidation = validateFactionAdmissionSelection(plan, cSelection);
  if (!selectionValidation.ok || !selectionValidation.selectedDimensions.includes('C')) {
    throw new Error('PLAYER_JOB_INTERVIEW_C_APPLICATION_SELECTION_STALE:' + selectionValidation.errors.join(';'));
  }
  const openingRows = application.selectedJobOptions.map(option => {
    const found = (faction.jobOpenings || []).filter(row => row.id === option.jobOpeningId);
    if (found.length !== 1) throw new Error('PLAYER_JOB_INTERVIEW_JOB_OPENING_UNKNOWN_OR_AMBIGUOUS');
    const opening = found[0];
    if (!opening.active || opening.openingsRemaining <= 0 || validateFactionJobOpening(opening).length) {
      throw new Error('PLAYER_JOB_INTERVIEW_JOB_OPENING_NOT_AVAILABLE');
    }
    return opening;
  }).sort((a, b) => a.id.localeCompare(b.id));
  const names = interviewNameHints(useCharacterStore.getState().getAllCharacters());
  const openingIds = openingRows.map(row => row.id);
  const openingKey = openingIds.length === 1 ? openingIds[0] : 'multi:' + interviewFingerprint(openingIds);
  const jobTitle = openingRows.length === 1 ? openingRows[0].title : '多岗位联合面试（' + openingRows.length + ' 个岗位）';
  const jobDescription = openingRows.map(row => row.title + '：' + row.description).join('\n').slice(0, 1200);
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
  const fingerprint = interviewFingerprint({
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
    openings: openingRows,
    applicant: { characterId: applicant.characterId, name: applicant.name, lifeStatus: applicant.lifeStatus },
  });
  return { factionId, applicantCharacterId: applicant.characterId!, factionName: faction.name, context, fingerprint, application };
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
