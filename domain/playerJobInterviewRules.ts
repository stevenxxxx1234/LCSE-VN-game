import { assertWorldTextAllowed } from './worldContentPolicy';
import { normalizeCharacterDisplayName } from './characterIdentityRules';

export const PLAYER_JOB_INTERVIEW_RULESET_V1 = Object.freeze({
  schemaVersion: 1,
  candidateCount: 3,
  minimumSelectedInterviewers: 1,
  maximumSelectedInterviewers: 3,
  maximumRounds: 7,
  minimumAdultAge: 18,
  maximumExistingNameHints: 500,
} as const);

export interface PlayerJobInterviewGenerationContextV1 {
  applicationId: string;
  factionId: string;
  factionName: string;
  organizationType?: string;
  factionDescription: string;
  jobOpeningId: string;
  jobTitle: string;
  jobDescription: string;
  /** Untrusted applicant preference text. It may shape candidate variety only. */
  interviewerPreferenceText: string;
  /** Name hints only; rechecked against live Characters before any later commit. */
  existingCharacterNames: string[];
}

export interface PlayerJobInterviewerCandidateSeedV1 {
  candidateId: string;
  ordinal: 1 | 2 | 3;
  name: string;
  gender: '男性' | '女性';
  age: number;
  interviewRole: string;
  departmentPerspective: string;
  profileSeed: string;
  selectionRationale: string;
}

interface RawPlayerJobInterviewerCandidateV1 {
  index: number;
  name: string;
  gender: '男性' | '女性';
  age: number;
  interviewRole: string;
  departmentPerspective: string;
  profileSeed: string;
  selectionRationale: string;
}

const MAX_TEXT_LENGTH = Object.freeze({
  factionName: 100,
  factionDescription: 1200,
  jobTitle: 100,
  jobDescription: 1200,
  interviewerPreferenceText: 1200,
  name: 50,
  interviewRole: 80,
  departmentPerspective: 80,
  profileSeed: 600,
  selectionRationale: 400,
});

function requireBoundedText(value: unknown, field: string, maximum: number, required = true): string {
  if (typeof value !== 'string' || value.length > maximum || (required && !value.trim())) {
    throw new Error(`PLAYER_JOB_INTERVIEW_${field.toUpperCase()}_INVALID`);
  }
  const text = value.trim();
  if (text) assertWorldTextAllowed(text, `玩家求职面试候选人.${field}`);
  return text;
}

function normalizedNameSet(values: readonly string[]): Set<string> {
  return new Set(values.map(normalizeCharacterDisplayName).filter(Boolean));
}

/** Validate the bounded, public context sent to the candidate-draft AI call. */
export function validatePlayerJobInterviewGenerationContextV1(
  value: unknown,
): PlayerJobInterviewGenerationContextV1 {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('PLAYER_JOB_INTERVIEW_CONTEXT_INVALID');
  }
  const row = value as Record<string, unknown>;
  const allowed = [
    'applicationId', 'factionId', 'factionName', 'organizationType', 'factionDescription',
    'jobOpeningId', 'jobTitle', 'jobDescription', 'interviewerPreferenceText', 'existingCharacterNames',
  ];
  if (Object.keys(row).some(key => !allowed.includes(key))) {
    throw new Error('PLAYER_JOB_INTERVIEW_CONTEXT_UNKNOWN_FIELD');
  }
  const applicationId = requireBoundedText(row.applicationId, 'applicationId', 180);
  const factionId = requireBoundedText(row.factionId, 'factionId', 160);
  const factionName = requireBoundedText(row.factionName, 'factionName', MAX_TEXT_LENGTH.factionName);
  const organizationType = row.organizationType === undefined
    ? undefined
    : requireBoundedText(row.organizationType, 'organizationType', 80, false);
  const factionDescription = requireBoundedText(row.factionDescription ?? '', 'factionDescription', MAX_TEXT_LENGTH.factionDescription, false);
  const jobOpeningId = requireBoundedText(row.jobOpeningId, 'jobOpeningId', 160);
  const jobTitle = requireBoundedText(row.jobTitle, 'jobTitle', MAX_TEXT_LENGTH.jobTitle);
  const jobDescription = requireBoundedText(row.jobDescription ?? '', 'jobDescription', MAX_TEXT_LENGTH.jobDescription, false);
  const interviewerPreferenceText = requireBoundedText(
    row.interviewerPreferenceText ?? '', 'interviewerPreferenceText',
    MAX_TEXT_LENGTH.interviewerPreferenceText, false,
  );
  if (!Array.isArray(row.existingCharacterNames)
    || row.existingCharacterNames.length > PLAYER_JOB_INTERVIEW_RULESET_V1.maximumExistingNameHints
    || row.existingCharacterNames.some(name => typeof name !== 'string' || !name.trim() || name.length > MAX_TEXT_LENGTH.name)) {
    throw new Error('PLAYER_JOB_INTERVIEW_EXISTING_NAME_HINTS_INVALID');
  }
  const existingCharacterNames = row.existingCharacterNames.map((name, index) =>
    requireBoundedText(name, `existingCharacterNames[${index}]`, MAX_TEXT_LENGTH.name));
  if (normalizedNameSet(existingCharacterNames).size !== existingCharacterNames.length) {
    throw new Error('PLAYER_JOB_INTERVIEW_EXISTING_NAME_HINTS_DUPLICATE');
  }
  return {
    applicationId, factionId, factionName,
    ...(organizationType ? { organizationType } : {}),
    factionDescription, jobOpeningId, jobTitle, jobDescription,
    interviewerPreferenceText,
    existingCharacterNames,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Convert provider JSON into exactly three bounded interviewer drafts.
 * Candidate drafts are descriptive proposals only: this function creates no
 * Character, relationship, employment, membership, salary or world fact.
 */
export function validatePlayerJobInterviewerCandidateSeedsV1(
  value: unknown,
  contextInput: PlayerJobInterviewGenerationContextV1,
): PlayerJobInterviewerCandidateSeedV1[] {
  const context = validatePlayerJobInterviewGenerationContextV1(contextInput);
  if (!Array.isArray(value) || value.length !== PLAYER_JOB_INTERVIEW_RULESET_V1.candidateCount) {
    throw new Error('PLAYER_JOB_INTERVIEW_CANDIDATE_COUNT_INVALID');
  }
  const existingNames = normalizedNameSet(context.existingCharacterNames);
  const seenNames = new Set<string>();
  const seenIndexes = new Set<number>();
  const candidates = value.map((raw): RawPlayerJobInterviewerCandidateV1 => {
    if (!isRecord(raw)) throw new Error('PLAYER_JOB_INTERVIEW_CANDIDATE_INVALID');
    const allowed = [
      'index', 'name', 'gender', 'age', 'interviewRole', 'departmentPerspective', 'profileSeed', 'selectionRationale',
    ];
    if (Object.keys(raw).some(key => !allowed.includes(key))) {
      throw new Error('PLAYER_JOB_INTERVIEW_CANDIDATE_UNKNOWN_FIELD');
    }
    if (!Number.isInteger(raw.index) || Number(raw.index) < 0
      || Number(raw.index) >= PLAYER_JOB_INTERVIEW_RULESET_V1.candidateCount
      || seenIndexes.has(Number(raw.index))) {
      throw new Error('PLAYER_JOB_INTERVIEW_CANDIDATE_INDEX_INVALID');
    }
    const index = Number(raw.index);
    seenIndexes.add(index);
    const name = requireBoundedText(raw.name, 'name', MAX_TEXT_LENGTH.name);
    const normalizedName = normalizeCharacterDisplayName(name);
    if (existingNames.has(normalizedName) || seenNames.has(normalizedName)) {
      throw new Error('PLAYER_JOB_INTERVIEW_CANDIDATE_NAME_COLLISION');
    }
    seenNames.add(normalizedName);
    if (raw.gender !== '男性' && raw.gender !== '女性') {
      throw new Error('PLAYER_JOB_INTERVIEW_CANDIDATE_GENDER_INVALID');
    }
    if (!Number.isInteger(raw.age) || Number(raw.age) < PLAYER_JOB_INTERVIEW_RULESET_V1.minimumAdultAge || Number(raw.age) > 150) {
      throw new Error('PLAYER_JOB_INTERVIEW_CANDIDATE_AGE_INVALID');
    }
    return {
      index,
      name,
      gender: raw.gender,
      age: Number(raw.age),
      interviewRole: requireBoundedText(raw.interviewRole, 'interviewRole', MAX_TEXT_LENGTH.interviewRole),
      departmentPerspective: requireBoundedText(
        raw.departmentPerspective, 'departmentPerspective', MAX_TEXT_LENGTH.departmentPerspective,
      ),
      profileSeed: requireBoundedText(raw.profileSeed, 'profileSeed', MAX_TEXT_LENGTH.profileSeed),
      selectionRationale: requireBoundedText(
        raw.selectionRationale, 'selectionRationale', MAX_TEXT_LENGTH.selectionRationale,
      ),
    };
  }).sort((a, b) => a.index - b.index);
  if (seenIndexes.size !== PLAYER_JOB_INTERVIEW_RULESET_V1.candidateCount
    || candidates.some((row, index) => row.index !== index)) {
    throw new Error('PLAYER_JOB_INTERVIEW_CANDIDATE_INDEX_SET_INVALID');
  }
  return candidates.map((row, index) => ({
    candidateId: `player-job-interviewer:${encodeURIComponent(context.applicationId)}:${encodeURIComponent(context.jobOpeningId)}:${index + 1}`,
    ordinal: (index + 1) as 1 | 2 | 3,
    name: row.name,
    gender: row.gender,
    age: row.age,
    interviewRole: row.interviewRole,
    departmentPerspective: row.departmentPerspective,
    profileSeed: row.profileSeed,
    selectionRationale: row.selectionRationale,
  }));
}

/** Player may select one, two or three candidates from the generated panel. */
export function validatePlayerJobInterviewerSelectionV1(
  candidateIds: readonly string[],
  selectedCandidateIds: readonly string[],
): { ok: boolean; errors: string[]; selectedCandidateIds: string[] } {
  const errors: string[] = [];
  if (!Array.isArray(candidateIds) || candidateIds.length !== 3
    || candidateIds.some(id => typeof id !== 'string' || !id.trim())
    || new Set(candidateIds).size !== 3) {
    errors.push('PLAYER_JOB_INTERVIEW_CANDIDATE_IDS_INVALID');
  }
  if (!Array.isArray(selectedCandidateIds)
    || selectedCandidateIds.length < PLAYER_JOB_INTERVIEW_RULESET_V1.minimumSelectedInterviewers
    || selectedCandidateIds.length > PLAYER_JOB_INTERVIEW_RULESET_V1.maximumSelectedInterviewers
    || selectedCandidateIds.some(id => typeof id !== 'string' || !id.trim())
    || new Set(selectedCandidateIds).size !== selectedCandidateIds.length) {
    errors.push('PLAYER_JOB_INTERVIEW_SELECTION_COUNT_OR_DUPLICATE_INVALID');
  } else if (selectedCandidateIds.some(id => !candidateIds.includes(id))) {
    errors.push('PLAYER_JOB_INTERVIEW_SELECTED_CANDIDATE_UNKNOWN');
  }
  return {
    ok: errors.length === 0,
    errors,
    selectedCandidateIds: errors.length ? [] : [...selectedCandidateIds],
  };
}
