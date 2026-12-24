import type { Faction, Character } from '../types';
import { useWorldStore } from '../stores/useWorldStore';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { allWorldFactions, mapWorldFactions } from '../domain/worldTerritory';
import {
  buildFactionAdmissionPlan,
  validateFactionAdmissionSelection,
  type FactionAdmissionApplicationRecord,
  type FactionAdmissionSelection,
} from '../domain/factionAdmissionRules';
import '../domain/v432ModelExtensions';

const REQUEST_PATTERN = /^[a-zA-Z0-9:._-]{3,160}$/;

function requireStableRequestId(value: unknown): string {
  if (typeof value !== 'string' || !REQUEST_PATTERN.test(value)) {
    throw new Error('FACTION_ADMISSION_REQUEST_ID_INVALID');
  }
  return value;
}

function makeAttemptEventId(action: 'apply' | 'withdraw', requestId: string): string {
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

function findCharacter(characterId: string): Character {
  const matches = useCharacterStore.getState().getAllCharacters()
    .filter(row => row.characterId === characterId);
  if (matches.length !== 1) {
    throw new Error(matches.length ? 'FACTION_ADMISSION_CHARACTER_ID_AMBIGUOUS' : 'FACTION_ADMISSION_CHARACTER_NOT_FOUND');
  }
  return matches[0];
}

function cloneSelection(selection: FactionAdmissionSelection): FactionAdmissionSelection {
  return {
    territorialOptionIds: [...selection.territorialOptionIds],
    requestMembership: selection.requestMembership,
    jobOpeningIds: [...selection.jobOpeningIds],
    jobSkillIdByOpeningId: { ...selection.jobSkillIdByOpeningId },
    retainExistingTerritorialAffiliationIds: [...selection.retainExistingTerritorialAffiliationIds],
    endExistingTerritorialAffiliationIds: [...selection.endExistingTerritorialAffiliationIds],
  };
}

function cloneApplicationRecord(record: FactionAdmissionApplicationRecord): FactionAdmissionApplicationRecord {
  return {
    ...record,
    selectedDimensions: [...record.selectedDimensions],
    selection: cloneSelection(record.selection),
    dimensionStatuses: { ...record.dimensionStatuses },
    decisionHistory: record.decisionHistory.map(row => ({ ...row })),
    selectedTerritorialOptions: record.selectedTerritorialOptions.map(row => ({ ...row })),
    ...(record.selectedMembershipOption ? { selectedMembershipOption: { ...record.selectedMembershipOption } } : {}),
    selectedJobOptions: record.selectedJobOptions.map(row => ({
      ...row,
      eligibleSkills: row.eligibleSkills.map(skill => ({ ...skill })),
    })),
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
  const applicationId = `faction-admission:${requestId}`;
  const eventId = makeAttemptEventId('apply', requestId);
  const snapshotSelection = cloneSelection(input.selection);
  const worldVersion = input.expectedWorldVersion ?? useGameStore.getState().worldVersion;

  const result = await executeAuthoritativeMutation({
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
        selectedJobOptions: validation.selectedJobs.map(row => ({
          ...row,
          eligibleSkills: row.eligibleSkills.map(skill => ({ ...skill })),
        })),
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
