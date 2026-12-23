import type { Character, Country, Faction } from '../types';
import '../domain/v213ModelExtensions';
import type { FactionJobApplication, NpcJobApplicationEmployerReview, NpcJobInterviewInvitation } from '../domain/v213ModelExtensions';
import '../domain/v215ModelExtensions';
import type { FactionJobOpening } from '../domain/v215ModelExtensions';
import { allWorldFactions, mapWorldFactions } from '../domain/worldTerritory';
import { calculateOneMonthPayrollCommitment, validateFactionJobOpening, validateProfessionRoleSkill } from '../domain/professionRules';
import { buildNpcJobEmployerReview } from '../domain/npcJobEmployerReviewRules';
import type { NpcJobEmployerReviewEvidence } from '../domain/npcJobEmployerReviewRules';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useWorldStore } from '../stores/useWorldStore';

export interface NpcJobEmployerReviewResult {
  status: 'reviewed' | 'already_reviewed' | 'skipped';
  review?: NpcJobApplicationEmployerReview;
  interviewInvitation?: NpcJobInterviewInvitation;
  reasonCode?: string;
}

function findCharacter(characterId: string): Character | undefined {
  const rows = useCharacterStore.getState().getAllCharacters().filter((row: Character) => row.characterId === characterId);
  return rows.length === 1 ? rows[0] : undefined;
}

function findFaction(factionId: string, countries: readonly Country[]): Faction | undefined {
  const rows = allWorldFactions(countries).filter((row: Faction) => row.id === factionId);
  return rows.length === 1 ? rows[0] : undefined;
}

function findApplication(faction: Faction, applicationId: string): FactionJobApplication | undefined {
  const rows = (faction.jobApplications || []).filter(row => row.applicationId === applicationId);
  return rows.length === 1 ? rows[0] : undefined;
}

function captureEvidence(input: {
  faction: Faction; application: FactionJobApplication; applicant: Character;
  countries: readonly Country[]; characters: readonly Character[]; worldTimeHours: number; worldVersion: number;
}): NpcJobEmployerReviewEvidence {
  const { faction, application, applicant } = input;
  const openingRows = (faction.jobOpenings || []).filter(row => row.id === application.jobOpeningId);
  const opening = openingRows.length === 1 ? openingRows[0] : undefined;
  const skillRows = (applicant.skills || []).filter(row => row.id === application.skillId);
  const skill = skillRows.length === 1 ? skillRows[0] : undefined;
  const structurallyValid = !!opening && openingRows.length === 1 && validateFactionJobOpening(opening).length === 0;
  let payrollCommitment: number | null = null;
  if (opening) {
    try { payrollCommitment = calculateOneMonthPayrollCommitment(input.characters, faction.id, opening.annualSalary); }
    catch { payrollCommitment = null; }
  }
  const qualification = skill ? validateProfessionRoleSkill({ skill: skill as any,
    minimumTier: opening?.positionTier ?? application.positionTier,
    requiredCategory: opening?.requiredSkillCategory ?? application.requiredSkillCategory,
    requiredSubCategory: opening?.requiredSkillSubCategory ?? application.requiredSkillSubCategory,
    characterCultivationTier: applicant.combatStats?.cultivationLevel?.tier ?? -1 }) : null;
  const openingSnapshot: FactionJobOpening = opening || {
    id: application.jobOpeningId, title: '', description: '', requiredSkillCategory: application.requiredSkillCategory as any,
    requiredSkillSubCategory: application.requiredSkillSubCategory, minimumSkillTier: application.skillTier,
    positionTier: application.positionTier, annualSalary: application.annualSalarySnapshot,
    openingsRemaining: 0, active: false,
  };
  return {
    application: {
      applicationId: application.applicationId, characterId: application.characterId, factionId: application.factionId,
      jobOpeningId: application.jobOpeningId, status: application.status, submittedAtHours: application.submittedAtHours,
      skillId: application.skillId, skillTier: application.skillTier,
      requiredSkillCategory: application.requiredSkillCategory, requiredSkillSubCategory: application.requiredSkillSubCategory,
      positionTier: application.positionTier, annualSalarySnapshot: application.annualSalarySnapshot,
    },
    applicant: {
      lifeStatus: applicant.lifeStatus === 'alive' ? 'alive' : applicant.lifeStatus === 'deceased' ? 'deceased' : 'unknown',
      activeEmploymentCount: (applicant.professions || []).filter(row => row.contractStatus !== 'terminated').length,
      entityVersion: Number.isSafeInteger(applicant.entityVersion) && (applicant.entityVersion || 0) >= 0 ? applicant.entityVersion || 0 : 0,
      skillId: skill?.id || application.skillId,
      skillTier: Number.isSafeInteger(skill?.tier) && (skill?.tier || 0) >= 0 ? skill!.tier : application.skillTier,
      skillCategory: (skill as any)?.category || application.requiredSkillCategory,
      skillSubCategory: (skill as any)?.subCategory || application.requiredSkillSubCategory,
      qualificationVerdict: !skill || skillRows.length !== 1 || !structurallyValid ? 'UNKNOWN'
        : qualification?.ok && skill.tier >= opening.minimumSkillTier ? 'TRUE' : 'FALSE',
    },
    employer: {
      factionId: faction.id, factionTier: Number.isSafeInteger(faction.tier) && faction.tier >= 0 ? faction.tier : 0,
      balance: Number.isSafeInteger(faction.assets?.currency) && (faction.assets?.currency || 0) >= 0 ? faction.assets?.currency || 0 : 0,
      payrollCommitment,
    },
    opening: {
      id: openingSnapshot.id, title: openingSnapshot.title, description: openingSnapshot.description,
      active: openingSnapshot.active, openingsRemaining: openingSnapshot.openingsRemaining,
      positionTier: openingSnapshot.positionTier, minimumSkillTier: openingSnapshot.minimumSkillTier,
      annualSalary: openingSnapshot.annualSalary, requiredSkillCategory: openingSnapshot.requiredSkillCategory,
      requiredSkillSubCategory: openingSnapshot.requiredSkillSubCategory, structurallyValid,
    },
    worldTimeHours: input.worldTimeHours,
    worldVersion: input.worldVersion,
  };
}

/**
 * Deterministic employer-side review. A successful review only schedules an interview;
 * it never reserves capacity, adds membership, changes the applicant's profession,
 * or treats an interview invitation as an employment decision.
 */
export async function reviewNpcJobApplicationDuringWorldTick(input: {
  factionId: string; applicationId: string;
}): Promise<NpcJobEmployerReviewResult> {
  if (!input.factionId?.trim() || !input.applicationId?.trim()) return { status: 'skipped', reasonCode: 'APPLICATION_REFERENCE_INVALID' };
  const characters = useCharacterStore.getState().getAllCharacters();
  const countries = useWorldStore.getState().countries;
  const faction = findFaction(input.factionId, countries);
  if (!faction) return { status: 'skipped', reasonCode: 'EMPLOYER_ID_UNKNOWN_OR_AMBIGUOUS' };
  const application = findApplication(faction, input.applicationId);
  if (!application || application.factionId !== input.factionId) return { status: 'skipped', reasonCode: 'APPLICATION_ID_UNKNOWN_OR_AMBIGUOUS' };
  if (application.status !== 'pending') return { status: 'skipped', reasonCode: 'APPLICATION_NOT_PENDING' };
  const applicant = findCharacter(application.characterId);
  if (!applicant) return { status: 'skipped', reasonCode: 'APPLICANT_ID_UNKNOWN_OR_AMBIGUOUS' };
  if (useCharacterStore.getState().getProtagonist()?.characterId === applicant.characterId) {
    return { status: 'skipped', reasonCode: 'PLAYER_APPLICATION_REQUIRES_PLAYER_FLOW' };
  }

  const worldTimeHours = useGameStore.getState().gameTimeInHours;
  const worldVersion = useGameStore.getState().worldVersion || 0;
  const evidence = captureEvidence({ faction, application, applicant, countries, characters, worldTimeHours, worldVersion });
  const prepared = buildNpcJobEmployerReview(evidence);
  const previousReview = application.employerReview;
  if (previousReview && (previousReview.verdict !== 'deferred'
    || previousReview.sourceFingerprint === prepared.review.sourceFingerprint)) {
    return { status: 'already_reviewed', review: previousReview,
      ...(application.interviewInvitation ? { interviewInvitation: application.interviewInvitation } : {}) };
  }
  let committedReview: NpcJobApplicationEmployerReview | null = null;
  let committedInvitation: NpcJobInterviewInvitation | undefined;

  await executeAuthoritativeMutation({
    mode: 'story', commandType: 'npc.job.review', actorId: 'system', targetId: applicant.characterId!,
    commandId: prepared.review.reviewId, eventId: `event:${prepared.review.reviewId}`,
    origin: 'npc:job-employer-review', expectedWorldVersion: worldVersion,
    parameters: { factionId: input.factionId, applicationId: input.applicationId,
      reviewId: prepared.review.reviewId, verdict: prepared.review.verdict,
      reasonCode: prepared.review.reasonCode, sourceFingerprint: prepared.review.sourceFingerprint,
      interviewId: prepared.interviewInvitation?.interviewId || null,
      scheduledAtHours: prepared.interviewInvitation?.scheduledAtHours ?? null },
    beforeExecute: async () => {
      const latestCountries = useWorldStore.getState().countries;
      const latestFaction = findFaction(input.factionId, latestCountries);
      const latestApplication = latestFaction ? findApplication(latestFaction, input.applicationId) : undefined;
      const latestApplicant = findCharacter(application.characterId);
      const latestCharacters = useCharacterStore.getState().getAllCharacters();
      const latestReview = latestApplication?.employerReview;
      const previousReviewStillCurrent = previousReview
        ? latestReview?.verdict === 'deferred' && latestReview.sourceFingerprint === previousReview.sourceFingerprint
        : !latestReview;
      if (!latestFaction || !latestApplication || !latestApplicant || latestApplication.status !== 'pending'
        || !previousReviewStillCurrent || useGameStore.getState().gameTimeInHours !== worldTimeHours
        || (useGameStore.getState().worldVersion || 0) !== worldVersion) {
        throw new Error('NPC_JOB_REVIEW_STALE_OR_ALREADY_PROCESSED');
      }
      const latestEvidence = captureEvidence({ faction: latestFaction, application: latestApplication,
        applicant: latestApplicant, countries: latestCountries, characters: latestCharacters,
        worldTimeHours, worldVersion });
      const latestPrepared = buildNpcJobEmployerReview(latestEvidence);
      if (latestPrepared.review.sourceFingerprint !== prepared.review.sourceFingerprint
        || latestPrepared.review.reviewId !== prepared.review.reviewId) {
        throw new Error('NPC_JOB_REVIEW_EVIDENCE_CHANGED_REQUIRES_RETRY');
      }
      const nextApplication: FactionJobApplication = { ...latestApplication,
        ...(latestPrepared.review.verdict === 'rejected'
          ? { status: 'rejected' as const, decidedAtHours: worldTimeHours, reason: latestPrepared.review.reasonCode }
          : {}),
        employerReview: latestPrepared.review,
        interviewInvitation: latestPrepared.interviewInvitation,
      };
      const nextCountries = mapWorldFactions(latestCountries, row => row.id === input.factionId
        ? { ...row, jobApplications: (row.jobApplications || []).map(item => item.applicationId === input.applicationId ? nextApplication : item) }
        : row);
      await useWorldStore.getState()._internal_setCountries(nextCountries);
      const readbackFaction = findFaction(input.factionId, useWorldStore.getState().countries);
      const readbackRows = (readbackFaction?.jobApplications || []).filter(row => row.applicationId === input.applicationId);
      const expectedApplicationStatus = prepared.review.verdict === 'rejected' ? 'rejected' : 'pending';
      if (readbackRows.length !== 1 || readbackRows[0].status !== expectedApplicationStatus
        || readbackRows[0].employerReview?.reviewId !== prepared.review.reviewId
        || readbackRows[0].employerReview?.sourceFingerprint !== prepared.review.sourceFingerprint
        || (prepared.interviewInvitation && readbackRows[0].interviewInvitation?.interviewId !== prepared.interviewInvitation.interviewId)) {
        throw new Error('NPC_JOB_REVIEW_AUTHORITATIVE_READBACK_MISMATCH');
      }
      committedReview = readbackRows[0].employerReview || null;
      committedInvitation = readbackRows[0].interviewInvitation;
    },
    mutate: () => {
      if (!committedReview) throw new Error('NPC_JOB_REVIEW_NOT_PREPARED');
      return { reviewId: committedReview.reviewId, interviewId: committedInvitation?.interviewId || null };
    },
  });

  const finalFaction = findFaction(input.factionId, useWorldStore.getState().countries);
  const finalRows = (finalFaction?.jobApplications || []).filter(row => row.applicationId === input.applicationId);
  const expectedFinalStatus = prepared.review.verdict === 'rejected' ? 'rejected' : 'pending';
  if (finalRows.length !== 1 || !finalRows[0].employerReview
    || finalRows[0].employerReview.reviewId !== prepared.review.reviewId
    || finalRows[0].status !== expectedFinalStatus) throw new Error('NPC_JOB_REVIEW_POST_COMMAND_READBACK_MISMATCH');
  return { status: 'reviewed', review: finalRows[0].employerReview,
    ...(finalRows[0].interviewInvitation ? { interviewInvitation: finalRows[0].interviewInvitation } : {}) };
}
