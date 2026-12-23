import type { NpcJobOpeningCandidate } from './npcJobSearchRules';
import type { FactionJobApplication } from './v213ModelExtensions';

export const NPC_JOB_APPLICATION_SCHEMA_VERSION = 1 as const;
export const NPC_JOB_APPLICATION_RULESET_V1 = Object.freeze({ version: 1, maxSubmissionsPerWorldTick: 4 });

export function createNpcJobApplicationId(input: {
  characterId: string; factionId: string; jobOpeningId: string; submittedAtHours: number;
}): string {
  if (![input.characterId, input.factionId, input.jobOpeningId].every(value => typeof value === 'string' && value.trim())
    || !Number.isSafeInteger(input.submittedAtHours) || input.submittedAtHours < 0) {
    throw new Error('NPC 求职申请身份或世界时间无效。');
  }
  return `npc-job-application:${encodeURIComponent(input.characterId)}:${encodeURIComponent(input.factionId)}:${encodeURIComponent(input.jobOpeningId)}:${input.submittedAtHours}`;
}

export function buildNpcJobApplication(input: {
  applicationId: string;
  characterId: string;
  characterName: string;
  factionId: string;
  candidate: NpcJobOpeningCandidate;
  submittedAtHours: number;
}): FactionJobApplication {
  if (!input.applicationId.trim() || !input.characterId.trim() || !input.factionId.trim()
    || input.candidate.factionId !== input.factionId || !input.candidate.openingId.trim()
    || !input.candidate.skillId.trim() || !input.characterName.trim()
    || !Number.isSafeInteger(input.submittedAtHours) || input.submittedAtHours < 0) {
    throw new Error('NPC 求职申请结构不完整。');
  }
  return {
    schemaVersion: NPC_JOB_APPLICATION_SCHEMA_VERSION,
    applicationId: input.applicationId,
    characterId: input.characterId,
    factionId: input.factionId,
    jobOpeningId: input.candidate.openingId,
    characterName: input.characterName,
    status: 'pending',
    submittedAtHours: input.submittedAtHours,
    skillId: input.candidate.skillId,
    skillTier: input.candidate.skillTier,
    requiredSkillCategory: input.candidate.requiredSkillCategory,
    requiredSkillSubCategory: input.candidate.requiredSkillSubCategory,
    positionTier: input.candidate.positionTier,
    annualSalarySnapshot: input.candidate.annualSalary,
  };
}

export function findExistingNpcJobApplication(
  applications: readonly FactionJobApplication[] | undefined,
  characterId: string,
  jobOpeningId: string,
): FactionJobApplication | undefined {
  return (applications || []).filter(row => row.characterId === characterId && row.jobOpeningId === jobOpeningId
    && (row.status === 'pending' || row.status === 'accepted'))
    .sort((a, b) => b.submittedAtHours - a.submittedAtHours || a.applicationId.localeCompare(b.applicationId))[0];
}
