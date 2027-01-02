import type { Faction, Character, Country } from '../types';
import { useWorldStore } from '../stores/useWorldStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { allWorldFactions, mapWorldFactions } from '../domain/worldTerritory';
import {
  buildFactionAdmissionPlan,
  hasEligiblePublishedFactionAdmissionJob,
  validateFactionAdmissionSelection,
  validateFactionAdmissionCSelection,
  createFactionAdmissionCustomProfessionSnapshotV1,
  fingerprintPlayerJobInterviewSourceV1,
  type FactionAdmissionApplicationRecord,
  type FactionAdmissionJobOption,
  type FactionAdmissionSelection,
} from '../domain/factionAdmissionRules';
import '../domain/v432ModelExtensions';
import { assertTerritorialAuthorityController } from '../domain/territorialAuthorityRules';
import { findWorldFactionLocations } from '../domain/worldTerritory';
import { applyToFaction } from './factionAcademyService';
import { validateFactionJobOpening } from '../domain/professionRules';
import { resolveCurrentProfessionDefinitionCatalogV1 } from '../domain/professionDefinitionLibrary';

import { grantTerritorialAffiliation, endTerritorialAffiliation } from './territorialAffiliationService';
import { hireCharacterToFaction } from './professionalService';
import type { FactionAdmissionDimension } from '../domain/factionAdmissionRules';

const REQUEST_PATTERN = /^[a-zA-Z0-9:._-]{3,160}$/;

function requireStableRequestId(value: unknown): string {
  if (typeof value !== 'string' || !REQUEST_PATTERN.test(value)) {
    throw new Error('FACTION_ADMISSION_REQUEST_ID_INVALID');
  }
  return value;
}

function makeAttemptEventId(action: 'apply' | 'withdraw' | 'approve' | 'reject', requestId: string): string {
  const cryptoApi = globalThis.crypto;
  const attemptId = cryptoApi && typeof cryptoApi.randomUUID === 'function'
    ? cryptoApi.randomUUID()
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  return `evt:faction-admission:${action}:${requestId}:${attemptId}`;
}

function findFaction(countries: ReturnType<typeof useWorldStore.getState>['countries'], factionId: string): Faction {
  const matches = allWorldFactions(countries || []).filter(row => row.id === factionId);
  if (matches.length !== 1) {
    throw new Error(matches.length ? 'FACTION_ADMISSION_FACTION_ID_AMBIGUOUS' : 'FACTION_ADMISSION_FACTION_NOT_FOUND');
  }
  return matches[0];
}

function buildCustomProfessionApplicationJobOption(input: {
  faction: Faction;
  applicant: Character;
  request: NonNullable<FactionAdmissionSelection['customProfessionRequest']>;
  applicationId: string;
}): FactionAdmissionJobOption {
  const professionDefinitions = resolveCurrentProfessionDefinitionCatalogV1(useWorldStore.getState().professionDefinitionLibrary, { includeRetired: true });
  return createFactionAdmissionCustomProfessionSnapshotV1({ ...input, professionDefinitions }).jobOption;
}

function findCharacter(characterId: string): Character {
  const matches = useCharacterStore.getState().getAllCharacters()
    .filter(row => row.characterId === characterId);
  if (matches.length !== 1) {
    throw new Error(matches.length ? 'FACTION_ADMISSION_CHARACTER_ID_AMBIGUOUS' : 'FACTION_ADMISSION_CHARACTER_NOT_FOUND');
  }
  return matches[0];
}

/** Resolve and validate the applicant Character behind this non-Character application aggregate. */
function resolveAdmissionApplicationApplicantCharacterId(factionId: string, applicationId: string): string {
  const faction = findFaction(useWorldStore.getState().countries || [], factionId);
  const matches = (faction.factionAdmissionApplications || []).filter(row => row.applicationId === applicationId);
  if (matches.length !== 1) throw new Error('FACTION_ADMISSION_APPLICATION_NOT_FOUND');
  const applicantCharacterId = matches[0].applicantCharacterId;
  if (typeof applicantCharacterId !== 'string' || !applicantCharacterId.trim()) {
    throw new Error('FACTION_ADMISSION_APPLICATION_APPLICANT_ID_INVALID');
  }
  findCharacter(applicantCharacterId);
  return applicantCharacterId;
}

function resolveAcceptedPlayerInterviewSalaryQuotesForApproval(
  faction: Faction,
  application: FactionAdmissionApplicationRecord,
  applicant: Character,
  countries: Country[],
): Array<{
  jobOpeningId: string;
  resultRequestFingerprint: string;
  baseAnnualSalary: number;
  minimumAnnualSalary: number;
  maximumAnnualSalary: number;
  quotedAnnualSalary: number;
  score: number;
  roundNumber: number;
  policyVersion: 'pre10-salary-quote-v1';
}> {
  const interview = application.playerInterview;
  const progress = interview?.roundProgress;
  const acceptance = interview?.salaryAcceptance;
  if (!interview || interview.status !== 'completed' || !progress || progress.status !== 'passed' || !acceptance) {
    throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_REQUIRED_BEFORE_HIRING');
  }
  const plan = buildFactionAdmissionPlan({ worldCountries: countries, factionId: faction.id, character: applicant });
  const customRequest = application.selection.customProfessionRequest;
  let cSelection: { jobOpeningIds: string[]; jobSkillIdByOpeningId: Record<string, string>; interviewerPreferenceText?: string };
  let openingRows: Array<any>;
  if (customRequest) {
    if (hasEligiblePublishedFactionAdmissionJob(plan)) throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_CUSTOM_PROFESSION_ORDINARY_JOB_AVAILABLE');
    if ((plan.dimensionErrors?.C || []).length) throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_CUSTOM_PROFESSION_C_LAYER_CONFIG_STALE:' + (plan.dimensionErrors?.C || []).join(';'));
    const snapshot = createFactionAdmissionCustomProfessionSnapshotV1({
      faction, applicant, request: customRequest, applicationId: application.applicationId,
      professionDefinitions: resolveCurrentProfessionDefinitionCatalogV1(useWorldStore.getState().professionDefinitionLibrary),
    });
    const stored = application.selectedJobOptions.length === 1 ? application.selectedJobOptions[0] : null;
    if (!stored || stored.jobOpeningId !== snapshot.jobOption.jobOpeningId || stored.title !== snapshot.jobOption.title
      || stored.skillTier !== snapshot.jobOption.skillTier || JSON.stringify(stored.customProfession) !== JSON.stringify(snapshot.jobOption.customProfession)
      || stored.eligibleSkills.length !== 1 || stored.eligibleSkills[0].skillId !== customRequest.skillId) {
      throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_CUSTOM_PROFESSION_STALE');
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
      ...(application.selection.interviewerPreferenceText !== undefined
        ? { interviewerPreferenceText: application.selection.interviewerPreferenceText } : {}),
    };
    const selectionValidation = validateFactionAdmissionCSelection(plan, cSelection);
    if (!selectionValidation.ok) throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_C_SELECTION_STALE');
    openingRows = application.selectedJobOptions.map(option => {
      const rows = (faction.jobOpenings || []).filter(row => row.id === option.jobOpeningId);
      if (rows.length !== 1 || !rows[0].active || rows[0].openingsRemaining <= 0 || validateFactionJobOpening(rows[0]).length) {
        throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_OPENING_STALE');
      }
      return rows[0];
    }).sort((a, b) => a.id.localeCompare(b.id));
  }
  const sourceFingerprint = fingerprintPlayerJobInterviewSourceV1({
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
  if (sourceFingerprint !== interview.sourceFingerprint || acceptance.sourceFingerprint !== sourceFingerprint
    || acceptance.acceptedByCharacterId !== applicant.characterId
    || acceptance.policyVersion !== 'pre10-salary-acceptance-v1' || acceptance.schemaVersion !== 1
    || !Number.isFinite(acceptance.acceptedAtWorldHours) || acceptance.acceptedAtWorldHours < 0
    || !/^[a-zA-Z0-9:._-]{3,120}$/.test(acceptance.requestId || '')) {
    throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_SOURCE_STALE');
  }
  const roundNumber = progress.currentRound;
  const roundReceipts = progress.rounds.filter(row => row.roundNumber === roundNumber);
  const roundDecisions = (progress.decisions || []).filter(row => row.roundNumber === roundNumber);
  const result = roundReceipts[0]?.result;
  const decision = roundDecisions[0];
  if (progress.maximumRounds !== 7 || !Number.isInteger(roundNumber) || roundNumber < 1 || roundNumber > 7
    || progress.rounds.length !== roundNumber || roundReceipts.length !== 1 || roundDecisions.length !== 1
    || decision?.decision !== 'finish-now' || !decision.requestFingerprint
    || !result || result.outcome !== 'passed' || result.threshold.finalOutcome !== true
    || result.threshold.roundOutcome !== 'passed' || !result.requestFingerprint
    || decision.resultRequestFingerprint !== result.requestFingerprint
    || acceptance.roundNumber !== roundNumber || acceptance.resultRequestFingerprint !== result.requestFingerprint
    || acceptance.decisionRequestFingerprint !== decision.requestFingerprint) {
    throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_FINAL_ROUND_MISMATCH');
  }
  const expectedIds = openingRows.map(row => row.id);
  const quoteIds = acceptance.quotes.map(row => row.jobOpeningId);
  if (quoteIds.length !== expectedIds.length || quoteIds.some((id, index) => id !== expectedIds[index])
    || new Set(quoteIds).size !== quoteIds.length
    || acceptance.quotes.some(quote => quote.roundNumber !== roundNumber
      || quote.resultRequestFingerprint !== result.requestFingerprint
      || quote.score !== result.threshold.compositeScore
      || quote.baseAnnualSalary !== openingRows.find(row => row.id === quote.jobOpeningId)?.annualSalary)) {
    throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_JOB_BINDING_MISMATCH');
  }
  if (customRequest && (acceptance.quotes.length !== 1
    || acceptance.quotes[0].minimumAnnualSalary < application.selectedJobOptions[0].customProfession!.minimumAnnualSalary
    || acceptance.quotes[0].maximumAnnualSalary > application.selectedJobOptions[0].customProfession!.maximumAnnualSalary)) {
    throw new Error('PLAYER_JOB_INTERVIEW_CUSTOM_PROFESSION_SALARY_OUTSIDE_REFERENCE_RANGE');
  }
  const fingerprintInput = {
    policyVersion: 'pre10-salary-acceptance-v1',
    requestId: acceptance.requestId,
    sourceFingerprint,
    acceptedByCharacterId: acceptance.acceptedByCharacterId,
    acceptedAtWorldHours: acceptance.acceptedAtWorldHours,
    roundNumber,
    resultRequestFingerprint: result.requestFingerprint,
    decisionRequestFingerprint: decision.requestFingerprint,
    quotes: acceptance.quotes,
  };
  if (fingerprintPlayerJobInterviewSourceV1(fingerprintInput) !== acceptance.requestFingerprint) {
    throw new Error('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_FINGERPRINT_MISMATCH');
  }
  return structuredClone(acceptance.quotes);
}

function cloneSelection(selection: FactionAdmissionSelection): FactionAdmissionSelection {
  return {
    territorialOptionIds: [...selection.territorialOptionIds],
    requestMembership: selection.requestMembership,
    jobOpeningIds: [...selection.jobOpeningIds],
    jobSkillIdByOpeningId: { ...selection.jobSkillIdByOpeningId },
    ...(selection.interviewerPreferenceText !== undefined ? { interviewerPreferenceText: selection.interviewerPreferenceText } : {}),
    ...(selection.customProfessionRequest ? { customProfessionRequest: structuredClone(selection.customProfessionRequest) } : {}),
    retainExistingTerritorialAffiliationIds: [...selection.retainExistingTerritorialAffiliationIds],
    endExistingTerritorialAffiliationIds: [...selection.endExistingTerritorialAffiliationIds],
  };
}

function cloneApplicationRecord(record: FactionAdmissionApplicationRecord): FactionAdmissionApplicationRecord {
  return {
    ...record,
    selectedDimensions: [...record.selectedDimensions],
    selection: cloneSelection(record.selection),
    dimensionStatuses: {
      ...(record.dimensionStatuses || {}),
      A: record.dimensionStatuses?.A ?? 'pending',
      B: record.dimensionStatuses?.B ?? 'pending',
      C: record.dimensionStatuses?.C ?? 'pending',
    },
    decisionHistory: (record.decisionHistory || []).map(row => ({ ...row })),
    selectedTerritorialOptions: record.selectedTerritorialOptions.map(row => ({ ...row })),
    ...(record.selectedMembershipOption ? { selectedMembershipOption: { ...record.selectedMembershipOption } } : {}),
    selectedJobOptions: record.selectedJobOptions.map(row => ({
      ...row,
      eligibleSkills: row.eligibleSkills.map(skill => ({ ...skill })),
      ...(row.customProfession ? { customProfession: { ...row.customProfession } } : {}),
    })),
    ...(record.playerInterview ? { playerInterview: structuredClone(record.playerInterview) } : {}),
    ...(record.playerInterview ? { playerInterview: structuredClone(record.playerInterview) } : {}),
  };
}

/**
 * Stores one explicit, pending application spanning any selected subset of A/B/C.
 * It does not grant A, approve B or hire C; each approval still passes through its
 * own authoritative service and permission boundary.
 */
export async function submitFactionAdmissionApplication(input: {
  factionId: string;
  applicantCharacterId: string;
  requestId: string;
  selection: FactionAdmissionSelection;
  expectedWorldVersion?: number;
}): Promise<FactionAdmissionApplicationRecord> {
  const requestId = requireStableRequestId(input?.requestId);
  if (!input?.factionId || !input?.applicantCharacterId || !input.selection) {
    throw new Error('FACTION_ADMISSION_INPUT_INVALID');
  }
  const protagonist = useCharacterStore.getState().getProtagonist();
  if (!protagonist?.characterId || protagonist.characterId !== input.applicantCharacterId) {
    throw new Error('FACTION_ADMISSION_PLAYER_ONLY');
  }
  const applicationId = `faction-admission:${requestId}`;
  const eventId = makeAttemptEventId('apply', requestId);
  const snapshotSelection = cloneSelection(input.selection);
  const worldVersion = input.expectedWorldVersion ?? useGameStore.getState().worldVersion;

  const result = await executeAuthoritativeMutation({
    mode: 'story',
    commandType: 'faction.admission.apply',
    actorId: input.applicantCharacterId,
    targetId: input.applicantCharacterId,
    expectedWorldVersion: worldVersion,
    origin: 'faction-admission:explicit-a-b-c-application',
    parameters: {
      factionId: input.factionId,
      applicationId,
      selection: snapshotSelection,
    },
    commandId: `cmd:faction-admission:apply:${requestId}`,
    eventId,
    mutate: async () => {
      const countries = useWorldStore.getState().countries || [];
      const faction = findFaction(countries, input.factionId);
      const applicant = findCharacter(input.applicantCharacterId);
      if (applicant.lifeStatus === 'deceased') throw new Error('FACTION_ADMISSION_DECEASED_APPLICANT');
      const plan = buildFactionAdmissionPlan({
        worldCountries: countries,
        factionId: input.factionId,
        character: applicant,
      });
      const validation = validateFactionAdmissionSelection(plan, snapshotSelection);
      if (!validation.ok) throw new Error(`FACTION_ADMISSION_SELECTION_INVALID:${validation.errors.join(';')}`);

      const currentApplications = faction.factionAdmissionApplications || [];
      const prior = currentApplications.find(row => row.applicationId === applicationId);
      if (prior) {
        if (prior.applicantCharacterId !== applicant.characterId
          || prior.factionId !== faction.id
          || JSON.stringify(prior.selection) !== JSON.stringify(snapshotSelection)) {
          throw new Error('FACTION_ADMISSION_APPLICATION_ID_CONFLICT');
        }
        return cloneApplicationRecord(prior);
      }
      if (currentApplications.some(row => row.applicantCharacterId === applicant.characterId
        && row.status === 'pending'
        && row.selectedDimensions.some(dimension => validation.selectedDimensions.includes(dimension)))) {
        throw new Error('FACTION_ADMISSION_PENDING_APPLICATION_ALREADY_EXISTS');
      }

      const customProfessionJobOption = snapshotSelection.customProfessionRequest
        ? buildCustomProfessionApplicationJobOption({ faction, applicant, request: snapshotSelection.customProfessionRequest, applicationId })
        : null;
      const selectedJobOptions: FactionAdmissionJobOption[] = [
        ...validation.selectedJobs.map(row => ({ ...row, eligibleSkills: row.eligibleSkills.map(skill => ({ ...skill })) })),
        ...(customProfessionJobOption ? [customProfessionJobOption] : []),
      ];

      const record: FactionAdmissionApplicationRecord = {
        schemaVersion: 1,
        applicationId,
        requestId,
        factionId: faction.id,
        factionNameSnapshot: faction.name,
        applicantCharacterId: applicant.characterId!,
        submittedAtWorldHours: useGameStore.getState().gameTimeInHours,
        sourceEventId: eventId,
        status: 'pending',
        selectedDimensions: [...validation.selectedDimensions],
        selection: snapshotSelection,
        dimensionStatuses: { A: 'pending', B: 'pending', C: 'pending' },
        decisionHistory: [],
        selectedTerritorialOptions: validation.selectedTerritorialOptions.map(row => ({ ...row })),
        ...(plan.membership && snapshotSelection.requestMembership
          ? { selectedMembershipOption: { ...plan.membership } }
          : {}),
        selectedJobOptions,
      };
      const updatedCountries = mapWorldFactions(countries, row => row.id === faction.id
        ? { ...row, factionAdmissionApplications: [...currentApplications, record] }
        : row);
      await useWorldStore.getState()._internal_setCountries(updatedCountries);

      const committedFaction = findFaction(useWorldStore.getState().countries || [], faction.id);
      const committedRows = (committedFaction.factionAdmissionApplications || [])
        .filter(row => row.applicationId === applicationId);
      if (committedRows.length !== 1 || JSON.stringify(committedRows[0]) !== JSON.stringify(record)) {
        throw new Error('FACTION_ADMISSION_APPLICATION_READBACK_MISMATCH');
      }
      return record;
    },
  });
  return cloneApplicationRecord(result as FactionAdmissionApplicationRecord);
}

export async function withdrawFactionAdmissionApplication(input: {
  factionId: string;
  applicantCharacterId: string;
  requestId: string;
  applicationId: string;
  expectedWorldVersion?: number;
}): Promise<FactionAdmissionApplicationRecord> {
  const requestId = requireStableRequestId(input?.requestId);
  if (!input?.factionId || !input?.applicantCharacterId || !input.applicationId) {
    throw new Error('FACTION_ADMISSION_WITHDRAW_INPUT_INVALID');
  }
  const eventId = makeAttemptEventId('withdraw', requestId);
  const result = await executeAuthoritativeMutation({
    mode: 'story',
    commandType: 'faction.admission.withdraw',
    actorId: input.applicantCharacterId,
    targetId: input.applicantCharacterId,
    expectedWorldVersion: input.expectedWorldVersion ?? useGameStore.getState().worldVersion,
    origin: 'faction-admission:applicant-withdrawal',
    parameters: { factionId: input.factionId, applicationId: input.applicationId },
    commandId: `cmd:faction-admission:withdraw:${requestId}`,
    eventId,
    mutate: async () => {
      const countries = useWorldStore.getState().countries || [];
      const faction = findFaction(countries, input.factionId);
      const applicant = findCharacter(input.applicantCharacterId);
      const rows = faction.factionAdmissionApplications || [];
      const matches = rows.filter(row => row.applicationId === input.applicationId
        && row.applicantCharacterId === applicant.characterId);
      if (matches.length !== 1) throw new Error('FACTION_ADMISSION_APPLICATION_NOT_FOUND');
      const prior = matches[0];
      if (prior.status === 'withdrawn') return cloneApplicationRecord(prior);
      if (prior.status !== 'pending') throw new Error('FACTION_ADMISSION_APPLICATION_NOT_WITHDRAWABLE');
      const withdrawn: FactionAdmissionApplicationRecord = { ...prior, status: 'withdrawn' };
      const nextCountries = mapWorldFactions(countries, row => row.id === faction.id
        ? {
          ...row,
          factionAdmissionApplications: rows.map(item => item.applicationId === prior.applicationId ? withdrawn : item),
        }
        : row);
      await useWorldStore.getState()._internal_setCountries(nextCountries);
      const committedFaction = findFaction(useWorldStore.getState().countries || [], faction.id);
      const committed = (committedFaction.factionAdmissionApplications || [])
        .filter(row => row.applicationId === prior.applicationId);
      if (committed.length !== 1 || JSON.stringify(committed[0]) !== JSON.stringify(withdrawn)) {
        throw new Error('FACTION_ADMISSION_WITHDRAW_READBACK_MISMATCH');
      }
      return withdrawn;
    },
  });
  return cloneApplicationRecord(result as FactionAdmissionApplicationRecord);
}


function assertAdmissionReviewer(faction: Faction, reviewerCharacterId: string): void {
  if ((faction as Faction & { controllerCharacterId?: string }).controllerCharacterId === reviewerCharacterId) return;
  const privileged = (faction.roleAssignments || []).some(row =>
    row.characterId === reviewerCharacterId
    && ['leader', 'owner', 'controller', 'manager', 'executive'].includes(row.roleKind));
  if (!privileged) throw new Error('FACTION_ADMISSION_REVIEW_PERMISSION_DENIED');
}

function createAdmissionChildRequestId(prefix: 'a-renounce' | 'a-grant', applicationId: string, optionOrAffiliationId: string): string {
  const value = `${applicationId}:${optionOrAffiliationId}`;
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < value.length; index += 1) {
    first = Math.imul(first ^ value.charCodeAt(index), 0x01000193);
    second = Math.imul(second ^ value.charCodeAt(index), 0x85ebca6b);
  }
  return `${prefix}:${(first >>> 0).toString(16).padStart(8, '0')}${(second >>> 0).toString(16).padStart(8, '0')}`;
}


function createDirectEntryRequestId(requestId: string, dimension: 'parent' | FactionAdmissionDimension): string {
  const value = `${requestId}:${dimension}`;
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < value.length; index += 1) {
    first = Math.imul(first ^ value.charCodeAt(index), 0x01000193);
    second = Math.imul(second ^ value.charCodeAt(index), 0x85ebca6b);
  }
  return `direct-entry:${dimension}:${(first >>> 0).toString(16).padStart(8, '0')}${(second >>> 0).toString(16).padStart(8, '0')}`;
}

/** A-layer review is delegated to each exact territorial issuer, not the target organization. */
function assertAdmissionDimensionReviewer(
  countries: readonly Country[],
  faction: Faction,
  application: FactionAdmissionApplicationRecord,
  dimension: FactionAdmissionDimension,
  reviewerCharacterId: string,
): void {
  const reviewer = findCharacter(reviewerCharacterId);
  if (reviewer.lifeStatus === 'deceased') throw new Error('FACTION_ADMISSION_REVIEWER_DECEASED');
  const applicant = findCharacter(application.applicantCharacterId);
  if (applicant.lifeStatus === 'deceased') throw new Error('FACTION_ADMISSION_DECEASED_APPLICANT');

  if (dimension !== 'A') {
    assertAdmissionReviewer(faction, reviewerCharacterId);
    return;
  }

  if (!application.selectedTerritorialOptions.length) {
    throw new Error('FACTION_ADMISSION_TERRITORIAL_ISSUER_OPTIONS_MISSING');
  }
  const livePlan = buildFactionAdmissionPlan({
    worldCountries: countries,
    factionId: faction.id,
    character: applicant,
  });
  const liveOptions = new Map(livePlan.territorial.map(row => [row.optionId, row]));
  for (const option of application.selectedTerritorialOptions) {
    const live = liveOptions.get(option.optionId);
    if (!live || live.alreadyActive || live.issuerFactionId !== option.issuerFactionId) {
      throw new Error('FACTION_ADMISSION_TERRITORIAL_ISSUER_OR_OPTION_CHANGED');
    }
  }
  const issuerIds = [...new Set(application.selectedTerritorialOptions.map(row => row.issuerFactionId))];
  for (const issuerFactionId of issuerIds) {
    const matches = findWorldFactionLocations(countries, issuerFactionId);
    if (matches.length !== 1) {
      throw new Error(matches.length
        ? 'FACTION_ADMISSION_TERRITORIAL_ISSUER_AMBIGUOUS'
        : 'FACTION_ADMISSION_TERRITORIAL_ISSUER_NOT_FOUND');
    }
    assertTerritorialAuthorityController(matches[0].faction, reviewerCharacterId);
  }
}

function summarizeApplicationStatus(
  record: FactionAdmissionApplicationRecord,
  statuses: FactionAdmissionApplicationRecord['dimensionStatuses'],
): FactionAdmissionApplicationRecord['status'] {
  const selected = record.selectedDimensions.map(dimension => statuses[dimension]);
  if (selected.every(status => status === 'approved')) return 'approved';
  if (selected.every(status => status === 'rejected')) return 'rejected';
  if (selected.some(status => status === 'approved' || status === 'rejected')) return 'partially-approved';
  return 'pending';
}

async function commitAdmissionDecision(
  factionId: string,
  applicationId: string,
  dimension: FactionAdmissionDimension,
  decision: 'approved' | 'rejected',
  reviewerCharacterId: string,
  reviewedAtWorldHours: number,
  sourceEventId: string,
  note?: string,
): Promise<FactionAdmissionApplicationRecord> {
  const countries = useWorldStore.getState().countries || [];
  const faction = findFaction(countries, factionId);
  const rows = faction.factionAdmissionApplications || [];
  const matches = rows.filter(row => row.applicationId === applicationId);
  if (matches.length !== 1) throw new Error('FACTION_ADMISSION_APPLICATION_NOT_FOUND');
  const prior = matches[0];
  if (!prior.selectedDimensions.includes(dimension)) {
    throw new Error('FACTION_ADMISSION_DIMENSION_NOT_SELECTED');
  }
  if (prior.status === 'withdrawn' || prior.status === 'rejected' || prior.status === 'approved') {
    throw new Error('FACTION_ADMISSION_APPLICATION_ALREADY_FINAL');
  }
  const priorDimensionStatuses = {
    ...(prior.dimensionStatuses || {}),
    A: prior.dimensionStatuses?.A ?? 'pending',
    B: prior.dimensionStatuses?.B ?? 'pending',
    C: prior.dimensionStatuses?.C ?? 'pending',
  } as FactionAdmissionApplicationRecord['dimensionStatuses'];
  const priorDecisionHistory = prior.decisionHistory || [];
  if (priorDimensionStatuses[dimension] !== 'pending') {
    throw new Error('FACTION_ADMISSION_DIMENSION_ALREADY_REVIEWED');
  }
  const dimensionStatuses = { ...priorDimensionStatuses, [dimension]: decision };
  const next: FactionAdmissionApplicationRecord = {
    ...prior,
    dimensionStatuses,
    decisionHistory: [...priorDecisionHistory, {
      dimension,
      decision,
      reviewedByCharacterId: reviewerCharacterId,
      reviewedAtWorldHours,
      sourceEventId,
      ...(note ? { note } : {}),
    }],
    status: summarizeApplicationStatus(prior, dimensionStatuses),
    reviewedByCharacterId: reviewerCharacterId,
    reviewedAtWorldHours,
    reviewEventId: sourceEventId,
    ...(note ? { reviewNote: note } : {}),
  };
  const nextCountries = mapWorldFactions(countries, row => row.id === faction.id
    ? { ...row, factionAdmissionApplications: rows.map(item => item.applicationId === applicationId ? next : item) }
    : row);
  await useWorldStore.getState()._internal_setCountries(nextCountries);
  const committedFaction = findFaction(useWorldStore.getState().countries || [], faction.id);
  const committed = (committedFaction.factionAdmissionApplications || [])
    .filter(row => row.applicationId === applicationId);
  if (committed.length !== 1 || JSON.stringify(committed[0]) !== JSON.stringify(next)) {
    throw new Error('FACTION_ADMISSION_REVIEW_READBACK_MISMATCH');
  }
  return committed[0];
}

/**
 * Approves exactly one selected dimension. A/B/C permissions are checked independently;
 * this service never signs for another territorial issuer or organization controller.
 */
export async function approveFactionAdmissionDimension(input: {
  factionId: string;
  applicationId: string;
  dimension: FactionAdmissionDimension;
  reviewerCharacterId: string;
  requestId: string;
  note?: string;
  expectedWorldVersion?: number;
}): Promise<FactionAdmissionApplicationRecord> {
  const requestId = requireStableRequestId(input?.requestId);
  if (!input?.factionId || !input.applicationId || !input.reviewerCharacterId
    || !['A', 'B', 'C'].includes(input.dimension)) {
    throw new Error('FACTION_ADMISSION_REVIEW_INPUT_INVALID');
  }
  const targetApplicantCharacterId = resolveAdmissionApplicationApplicantCharacterId(input.factionId, input.applicationId);
  const eventId = makeAttemptEventId('approve', requestId);
  const result = await executeAuthoritativeMutation({
    mode: 'story',
    commandType: 'faction.admission.approve',
    actorId: input.reviewerCharacterId,
    // The command target is a non-Character admission aggregate. The applicant Character is validated separately;
    // nested A/B/C domain services may update that Character inside this parent transaction.
    targetId: null,
    ...(input.expectedWorldVersion === undefined ? {} : { expectedWorldVersion: input.expectedWorldVersion }),
    origin: 'faction-admission:dimension-approval',
    parameters: {
      factionId: input.factionId,
      applicationId: input.applicationId,
      dimension: input.dimension,
      note: input.note || '',
    },
    commandId: `cmd:faction-admission:approve:${requestId}`,
    eventId,
    mutate: async () => {
      const countries = useWorldStore.getState().countries || [];
      const faction = findFaction(countries, input.factionId);
      const rows = faction.factionAdmissionApplications || [];
      const matches = rows.filter(row => row.applicationId === input.applicationId);
      if (matches.length !== 1) throw new Error('FACTION_ADMISSION_APPLICATION_NOT_FOUND');
      const application = matches[0];
      if (application.applicantCharacterId !== targetApplicantCharacterId) {
        throw new Error('FACTION_ADMISSION_APPLICATION_TARGET_CHANGED');
      }
      if (application.status === 'withdrawn' || application.status === 'rejected' || application.status === 'approved') {
        throw new Error('FACTION_ADMISSION_APPLICATION_ALREADY_FINAL');
      }
      if (!application.selectedDimensions.includes(input.dimension)
        || application.dimensionStatuses[input.dimension] !== 'pending') {
        throw new Error('FACTION_ADMISSION_DIMENSION_ALREADY_REVIEWED_OR_NOT_SELECTED');
      }
      const applicant = findCharacter(application.applicantCharacterId);
      assertAdmissionDimensionReviewer(countries, faction, application, input.dimension, input.reviewerCharacterId);
      const now = useGameStore.getState().gameTimeInHours;

      if (input.dimension === 'A') {
        const selectedOptions = application.selectedTerritorialOptions;
        for (const affiliationId of application.selection.endExistingTerritorialAffiliationIds) {
          await endTerritorialAffiliation({
            // Renunciation is the applicant's explicit choice made at submission;
            // execute it as the applicant, not as the target territory's issuer.
            actorCharacterId: applicant.characterId!,
            characterId: applicant.characterId!,
            affiliationId,
            requestId: createAdmissionChildRequestId('a-renounce', application.applicationId, affiliationId),
            mode: 'voluntary',
          });
        }
        for (const option of selectedOptions) {
          await grantTerritorialAffiliation({
            actorCharacterId: input.reviewerCharacterId,
            characterId: applicant.characterId!,
            territoryId: option.territoryId,
            territoryKind: option.territoryKind,
            kind: option.kind,
            ...(option.militaryFactionId ? { militaryFactionId: option.militaryFactionId } : {}),
            requestId: createAdmissionChildRequestId('a-grant', application.applicationId, option.optionId),
          });
        }
        const committedApplicant = findCharacter(applicant.characterId!);
        const committedAffiliations = committedApplicant.territorialAffiliations || [];
        for (const option of selectedOptions) {
          const matches = committedAffiliations.filter(row => row.status === 'active'
            && row.territoryId === option.territoryId
            && row.territoryKind === option.territoryKind
            && row.kind === option.kind
            && row.militaryFactionId === option.militaryFactionId);
          if (matches.length !== 1) {
            throw new Error('FACTION_ADMISSION_TERRITORIAL_GRANT_READBACK_MISMATCH');
          }
        }
      } else if (input.dimension === 'B') {
        const livePlan = buildFactionAdmissionPlan({
          worldCountries: useWorldStore.getState().countries || [],
          factionId: faction.id,
          character: findCharacter(applicant.characterId!),
        });
        if (!application.selectedMembershipOption || !livePlan.membership
          || livePlan.membership.programKind !== application.selectedMembershipOption.programKind) {
          throw new Error('FACTION_ADMISSION_MEMBERSHIP_POLICY_CHANGED');
        }
        if (livePlan.existingActiveMembership) throw new Error('FACTION_ADMISSION_MEMBERSHIP_ALREADY_ACTIVE');

        // Reuse the mature V418 membership admission path. It owns qualification
        // evidence, application decisions, legacy member arrays, course Enrollment,
        // application-fee double-entry ledger and complete readback. Its nested
        // transaction now joins this parent approval transaction.
        const membershipResult = await applyToFaction(applicant.characterId!, faction.id);
        if (!membershipResult.accepted) {
          return await commitAdmissionDecision(
            faction.id, application.applicationId, input.dimension, 'rejected',
            input.reviewerCharacterId, now, eventId,
            membershipResult.reason || input.note,
          );
        }
        if (!membershipResult.membershipId) {
          throw new Error('FACTION_ADMISSION_MEMBERSHIP_RECORD_MISSING');
        }
        const committedFaction = findFaction(useWorldStore.getState().countries || [], faction.id);
        const membershipRows = (committedFaction.membershipRecords || []).filter(row =>
          row.membershipId === membershipResult.membershipId
          && row.factionId === faction.id
          && row.characterId === applicant.characterId
          && row.status === 'active');
        if (membershipRows.length !== 1) throw new Error('FACTION_ADMISSION_MEMBERSHIP_READBACK_MISMATCH');
      } else {
        let currentFaction = findFaction(useWorldStore.getState().countries || [], faction.id);
        // Unified A/B/C admission applications are protagonist-submitted. The C
        // approval boundary must not infer that an application became an NPC
        // application merely because the player later switched protagonists.
        // Legacy/NPC hiring uses its own service path; every C-layer admission
        // approval therefore requires durable interview + salary acceptance.
        if (!application.playerInterview) {
          throw new Error('PLAYER_JOB_INTERVIEW_REQUIRED_BEFORE_HIRING');
        }
        const acceptedSalaryQuotes = resolveAcceptedPlayerInterviewSalaryQuotesForApproval(
          currentFaction, application, applicant, useWorldStore.getState().countries || [],
        );
        if (application.selection.customProfessionRequest) {
          const customPlan = buildFactionAdmissionPlan({ worldCountries: useWorldStore.getState().countries || [], factionId: currentFaction.id, character: applicant });
          if (hasEligiblePublishedFactionAdmissionJob(customPlan)) throw new Error('FACTION_ADMISSION_CUSTOM_PROFESSION_ORDINARY_JOB_AVAILABLE');
          if ((customPlan.dimensionErrors?.C || []).length) throw new Error('FACTION_ADMISSION_CUSTOM_PROFESSION_C_LAYER_CONFIG_STALE:' + (customPlan.dimensionErrors?.C || []).join(';'));
          const snapshot = createFactionAdmissionCustomProfessionSnapshotV1({
            faction: currentFaction, applicant, request: application.selection.customProfessionRequest,
            applicationId: application.applicationId,
            professionDefinitions: resolveCurrentProfessionDefinitionCatalogV1(useWorldStore.getState().professionDefinitionLibrary),
          });
          const stored = application.selectedJobOptions.length === 1 ? application.selectedJobOptions[0] : null;
          if (!stored || stored.jobOpeningId !== snapshot.jobOption.jobOpeningId
            || JSON.stringify(stored.customProfession) !== JSON.stringify(snapshot.jobOption.customProfession)) {
            throw new Error('FACTION_ADMISSION_CUSTOM_PROFESSION_SNAPSHOT_STALE');
          }
          if ((currentFaction.jobOpenings || []).some(row => row.id === snapshot.opening.id)) throw new Error('FACTION_ADMISSION_CUSTOM_PROFESSION_OPENING_ALREADY_EXISTS');
          const updatedCountries = mapWorldFactions(useWorldStore.getState().countries || [], row => row.id === currentFaction.id
            ? { ...row, jobOpenings: [...(row.jobOpenings || []), snapshot.opening] }
            : row);
          await useWorldStore.getState()._internal_setCountries(updatedCountries);
          currentFaction = findFaction(useWorldStore.getState().countries || [], currentFaction.id);
          const readback = (currentFaction.jobOpenings || []).filter(row => row.id === snapshot.opening.id);
          if (readback.length !== 1 || validateFactionJobOpening(readback[0]).length) throw new Error('FACTION_ADMISSION_CUSTOM_PROFESSION_OPENING_READBACK_MISMATCH');
        }
        for (const job of application.selectedJobOptions) {
          const opening = (currentFaction.jobOpenings || []).find(row => row.id === job.jobOpeningId);
          if (!opening || !opening.active || opening.openingsRemaining <= 0
            || validateFactionJobOpening(opening).length
            || opening.positionTier !== job.skillTier
            || opening.organizationPositionRoleKind !== job.organizationPositionRoleKind
            || opening.organizationPositionTier !== job.organizationPositionTier) {
            throw new Error('FACTION_ADMISSION_JOB_OPENING_CHANGED');
          }
          const acceptedSalaryQuote = acceptedSalaryQuotes.find(row => row.jobOpeningId === job.jobOpeningId);
          if (application.playerInterview && !acceptedSalaryQuote) {
            throw new Error('FACTION_ADMISSION_INTERVIEW_SALARY_QUOTE_MISSING');
          }
          const skillId = application.selection.customProfessionRequest && job.customProfession
            ? application.selection.customProfessionRequest.skillId
            : application.selection.jobSkillIdByOpeningId[job.jobOpeningId];
          const skill = (applicant.skills || []).find(row => {
            // Profession category/subcategory are additive runtime metadata on
            // Skill rows; the protected base Skill interface intentionally stays generic.
            const categorized = row as typeof row & { category?: string; subCategory?: string };
            return categorized.id === skillId
              && categorized.category === opening.requiredSkillCategory
              && categorized.subCategory === opening.requiredSkillSubCategory
              && categorized.tier >= opening.minimumSkillTier;
          });
          if (!skill) throw new Error('FACTION_ADMISSION_JOB_SKILL_NO_LONGER_ELIGIBLE');
          await hireCharacterToFaction({
            contractId: `${application.applicationId}:profession:${job.jobOpeningId}`,
            characterId: applicant.characterId!,
            factionId: currentFaction.id,
            skillId,
            positionName: opening.title,
            description: opening.description,
            annualSalary: acceptedSalaryQuote?.quotedAnnualSalary ?? opening.annualSalary,
            ...(acceptedSalaryQuote ? { interviewSalaryQuote: acceptedSalaryQuote } : {}),
            tier: opening.positionTier,
            jobOpeningId: opening.id,
            requiredSkillCategory: opening.requiredSkillCategory,
            requiredSkillSubCategory: opening.requiredSkillSubCategory,
            organizationPositionRoleKind: opening.organizationPositionRoleKind,
            organizationPositionTier: opening.organizationPositionTier,
          });
        }
      }

      return await commitAdmissionDecision(
        faction.id, application.applicationId, input.dimension, 'approved',
        input.reviewerCharacterId, now, eventId, input.note,
      );
    },
  });
  return cloneApplicationRecord(result as FactionAdmissionApplicationRecord);
}


/**
 * Direct-entry composite approval. All selected A/B/C consequences are executed
 * as nested commands inside one parent TurnTransaction. Each nested dimension
 * still revalidates its own exact issuer/organization authority and domain gates.
 */
export async function approveFactionAdmissionDirectEntry(input: {
  factionId: string;
  applicationId: string;
  reviewerCharacterIds: Partial<Record<FactionAdmissionDimension, string>>;
  requestId: string;
  expectedWorldVersion?: number;
}): Promise<FactionAdmissionApplicationRecord> {
  const requestId = requireStableRequestId(input?.requestId);
  if (!input?.factionId || !input.applicationId || !input.reviewerCharacterIds) {
    throw new Error('FACTION_ADMISSION_DIRECT_ENTRY_INPUT_INVALID');
  }
  const targetApplicantCharacterId = resolveAdmissionApplicationApplicantCharacterId(input.factionId, input.applicationId);
  const initialFaction = findFaction(useWorldStore.getState().countries || [], input.factionId);
  const initialMatches = (initialFaction.factionAdmissionApplications || [])
    .filter(row => row.applicationId === input.applicationId);
  if (initialMatches.length !== 1) throw new Error('FACTION_ADMISSION_APPLICATION_NOT_FOUND');
  const initialApplication = initialMatches[0];
  const dimensions = (['A', 'B', 'C'] as const)
    .filter(dimension => initialApplication.selectedDimensions.includes(dimension));
  if (!dimensions.includes('C') || !dimensions.some(dimension => dimension !== 'C')) {
    throw new Error('FACTION_ADMISSION_DIRECT_ENTRY_REQUIRES_C_AND_IDENTITY_LAYER');
  }
  if (initialApplication.status !== 'pending'
    || dimensions.some(dimension => (initialApplication.dimensionStatuses?.[dimension] || 'pending') !== 'pending')) {
    throw new Error('FACTION_ADMISSION_DIRECT_ENTRY_REQUIRES_ALL_SELECTED_DIMENSIONS_PENDING');
  }
  const reviewerIds = {} as Record<FactionAdmissionDimension, string>;
  for (const dimension of dimensions) {
    const reviewerCharacterId = input.reviewerCharacterIds[dimension];
    if (typeof reviewerCharacterId !== 'string' || !reviewerCharacterId.trim()) {
      throw new Error('FACTION_ADMISSION_DIRECT_ENTRY_REVIEWER_REQUIRED:' + dimension);
    }
    reviewerIds[dimension] = reviewerCharacterId;
  }

  const result = await executeAuthoritativeMutation({
    mode: 'story',
    commandType: 'faction.admission.approve',
    actorId: reviewerIds.C,
    targetId: null,
    ...(input.expectedWorldVersion === undefined ? {} : { expectedWorldVersion: input.expectedWorldVersion }),
    origin: 'faction-admission:direct-entry-atomic-approval',
    parameters: {
      factionId: input.factionId,
      applicationId: input.applicationId,
      selectedDimensions: dimensions,
      reviewerCharacterIds: reviewerIds,
      atomicDirectEntry: true,
    },
    commandId: `cmd:faction-admission:${createDirectEntryRequestId(requestId, 'parent')}`,
    eventId: makeAttemptEventId('approve', requestId),
    mutate: async () => {
      const countries = useWorldStore.getState().countries || [];
      const faction = findFaction(countries, input.factionId);
      const matches = (faction.factionAdmissionApplications || [])
        .filter(row => row.applicationId === input.applicationId);
      if (matches.length !== 1) throw new Error('FACTION_ADMISSION_APPLICATION_NOT_FOUND');
      const application = matches[0];
      if (application.applicantCharacterId !== targetApplicantCharacterId) {
        throw new Error('FACTION_ADMISSION_APPLICATION_TARGET_CHANGED');
      }
      const liveDimensions = (['A', 'B', 'C'] as const)
        .filter(dimension => application.selectedDimensions.includes(dimension));
      if (liveDimensions.join('|') !== dimensions.join('|')) {
        throw new Error('FACTION_ADMISSION_DIRECT_ENTRY_SELECTION_CHANGED');
      }
      if (application.status !== 'pending'
        || dimensions.some(dimension => (application.dimensionStatuses?.[dimension] || 'pending') !== 'pending')) {
        throw new Error('FACTION_ADMISSION_DIRECT_ENTRY_REQUIRES_ALL_SELECTED_DIMENSIONS_PENDING');
      }

      let latest = application;
      for (const dimension of dimensions) {
        latest = await approveFactionAdmissionDimension({
          factionId: input.factionId,
          applicationId: input.applicationId,
          dimension,
          reviewerCharacterId: reviewerIds[dimension],
          requestId: createDirectEntryRequestId(requestId, dimension),
        });
        if (latest.dimensionStatuses?.[dimension] !== 'approved') {
          throw new Error('FACTION_ADMISSION_DIRECT_ENTRY_DIMENSION_NOT_APPROVED:' + dimension);
        }
      }

      const committedFaction = findFaction(useWorldStore.getState().countries || [], input.factionId);
      const committedMatches = (committedFaction.factionAdmissionApplications || [])
        .filter(row => row.applicationId === input.applicationId);
      if (committedMatches.length !== 1) throw new Error('FACTION_ADMISSION_APPLICATION_NOT_FOUND');
      const committed = committedMatches[0];
      if (committed.status !== 'approved'
        || dimensions.some(dimension => committed.dimensionStatuses?.[dimension] !== 'approved')) {
        throw new Error('FACTION_ADMISSION_DIRECT_ENTRY_READBACK_MISMATCH');
      }
      return cloneApplicationRecord(committed);
    },
  });
  return cloneApplicationRecord(result as FactionAdmissionApplicationRecord);
}

export async function rejectFactionAdmissionDimension(input: {
  factionId: string;
  applicationId: string;
  dimension: FactionAdmissionDimension;
  reviewerCharacterId: string;
  requestId: string;
  note?: string;
  expectedWorldVersion?: number;
}): Promise<FactionAdmissionApplicationRecord> {
  const requestId = requireStableRequestId(input?.requestId);
  if (!input?.factionId || !input.applicationId || !input.reviewerCharacterId
    || !['A', 'B', 'C'].includes(input.dimension)) {
    throw new Error('FACTION_ADMISSION_REVIEW_INPUT_INVALID');
  }
  const targetApplicantCharacterId = resolveAdmissionApplicationApplicantCharacterId(input.factionId, input.applicationId);
  const eventId = makeAttemptEventId('reject', requestId);
  const result = await executeAuthoritativeMutation({
    mode: 'story',
    commandType: 'faction.admission.reject',
    actorId: input.reviewerCharacterId,
    // The command target is a non-Character admission aggregate. The applicant Character is validated separately;
    // nested A/B/C domain services may update that Character inside this parent transaction.
    targetId: null,
    ...(input.expectedWorldVersion === undefined ? {} : { expectedWorldVersion: input.expectedWorldVersion }),
    origin: 'faction-admission:dimension-rejection',
    parameters: { factionId: input.factionId, applicationId: input.applicationId, dimension: input.dimension, note: input.note || '' },
    commandId: `cmd:faction-admission:reject:${requestId}`,
    eventId,
    mutate: async () => {
      const countries = useWorldStore.getState().countries || [];
      const faction = findFaction(countries, input.factionId);
      const applications = (faction.factionAdmissionApplications || [])
        .filter(row => row.applicationId === input.applicationId);
      if (applications.length !== 1) throw new Error('FACTION_ADMISSION_APPLICATION_NOT_FOUND');
      if (applications[0].applicantCharacterId !== targetApplicantCharacterId) {
        throw new Error('FACTION_ADMISSION_APPLICATION_TARGET_CHANGED');
      }
      assertAdmissionDimensionReviewer(
        countries, faction, applications[0], input.dimension, input.reviewerCharacterId,
      );
      return await commitAdmissionDecision(
        faction.id, input.applicationId, input.dimension, 'rejected',
        input.reviewerCharacterId, useGameStore.getState().gameTimeInHours, eventId, input.note,
      );
    },
  });
  return cloneApplicationRecord(result as FactionAdmissionApplicationRecord);
}
