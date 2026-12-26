import type { Character } from '../types';
import {
  evaluateProfessionCareerPromotionEligibilityV1,
  fingerprintProfessionCareerEvidenceV1,
  promoteProfessionCareerProgressionV1,
  resolveCharacterProfessionCareerProgressionV1,
  type ProfessionCareerProgressionV1,
} from '../domain/professionCareerProgressionRules';
import { resolveProfessionDefinitionSnapshotForJobProfileV1 } from '../domain/professionDefinitionLibrary';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useWorldStore } from '../stores/useWorldStore';
import '../domain/v513ModelExtensions';

export type ProfessionCareerPromotionServiceResultV1 =
  | { status: 'PROMOTED'; characterId: string; professionDefinitionId: string; professionDefinitionVersion: number; currentCareerGrade: number; receiptId: string; idempotent: boolean; }
  | { status: 'BLOCKED' | 'UNKNOWN'; reasons: string[]; };

function findCharacter(characterId: string): Character {
  const matches = useCharacterStore.getState().getAllCharacters()
    .filter(row => row.characterId === characterId);
  if (matches.length !== 1) throw new Error(matches.length ? 'PROFESSION_CAREER_CHARACTER_ID_AMBIGUOUS' : 'PROFESSION_CAREER_CHARACTER_NOT_FOUND');
  return matches[0];
}

function resolveDefinition(professionDefinitionId: string, professionDefinitionVersion: number) {
  return resolveProfessionDefinitionSnapshotForJobProfileV1(
    useWorldStore.getState().professionDefinitionLibrary,
    professionDefinitionId,
    professionDefinitionVersion,
  );
}

/** Applies one policy-defined career-grade step; missing service-hour evidence remains UNKNOWN. */
export async function promoteCharacterProfessionCareerV1(input: {
  characterId: string;
  professionDefinitionId: string;
  professionDefinitionVersion: number;
  requestId: string;
}): Promise<ProfessionCareerPromotionServiceResultV1> {
  if (!input || typeof input.characterId !== 'string' || !input.characterId.trim()
    || typeof input.professionDefinitionId !== 'string' || !input.professionDefinitionId.trim()
    || !Number.isSafeInteger(input.professionDefinitionVersion) || input.professionDefinitionVersion < 1
    || typeof input.requestId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,159}$/u.test(input.requestId)) {
    throw new Error('PROFESSION_CAREER_PROMOTION_REQUEST_INVALID');
  }
  const character = findCharacter(input.characterId);
  const progression = resolveCharacterProfessionCareerProgressionV1(
    character, input.professionDefinitionId, input.professionDefinitionVersion,
  );
  if (!progression) return { status: 'UNKNOWN', reasons: ['PROFESSION_CAREER_PROGRESSION_NOT_MATERIALIZED'] };
  const profession = resolveDefinition(input.professionDefinitionId, input.professionDefinitionVersion);
  if (!profession) return { status: 'UNKNOWN', reasons: ['PINNED_PROFESSION_DEFINITION_NOT_MATERIALIZED'] };
  const sourceEventId = 'career-promotion-event:' + fingerprintProfessionCareerEvidenceV1([
    input.characterId, input.professionDefinitionId, input.professionDefinitionVersion, input.requestId,
  ]);
  const prior = progression.promotionReceipts.find(row => row.requestId === input.requestId);
  if (prior) {
    if (prior.sourceEventId !== sourceEventId) throw new Error('PROFESSION_CAREER_PROMOTION_REQUEST_CONFLICT');
    return {
      status: 'PROMOTED', characterId: input.characterId,
      professionDefinitionId: input.professionDefinitionId,
      professionDefinitionVersion: input.professionDefinitionVersion,
      currentCareerGrade: progression.currentCareerGrade,
      receiptId: prior.receiptId, idempotent: true,
    };
  }
  const nowWorldHours = useGameStore.getState().gameTimeInHours;
  const eligibility = evaluateProfessionCareerPromotionEligibilityV1({
    character, progression, profession, nowWorldHours,
  });
  if (eligibility.status !== 'ELIGIBLE') return { status: eligibility.status, reasons: eligibility.reasons };

  let preparedProgressions: ProfessionCareerProgressionV1[] | null = null;
  const commandId = 'profession-career-promotion:' + fingerprintProfessionCareerEvidenceV1([
    progression.progressionId, input.requestId,
  ]);
  await executeAuthoritativeMutation({
    mode: 'interaction',
    commandType: 'character.profession-career.progress',
    actorId: input.characterId,
    targetId: input.characterId,
    commandId,
    origin: 'profession-career:progression-ledger:store',
    parameters: {
      professionDefinitionId: input.professionDefinitionId,
      professionDefinitionVersion: input.professionDefinitionVersion,
      requestId: input.requestId,
      fromCareerGrade: progression.currentCareerGrade,
      toCareerGrade: progression.currentCareerGrade + 1,
    },
    beforeExecute: async () => {
      const latestCharacter = findCharacter(input.characterId);
      const latestProgression = resolveCharacterProfessionCareerProgressionV1(
        latestCharacter, input.professionDefinitionId, input.professionDefinitionVersion,
      );
      const latestProfession = resolveDefinition(input.professionDefinitionId, input.professionDefinitionVersion);
      if (!latestProgression || !latestProfession) throw new Error('PROFESSION_CAREER_PINNED_SNAPSHOT_CHANGED');
      if (useGameStore.getState().gameTimeInHours !== nowWorldHours) {
        throw new Error('PROFESSION_CAREER_WORLD_TIME_CHANGED');
      }
      const latestEligibility = evaluateProfessionCareerPromotionEligibilityV1({
        character: latestCharacter, progression: latestProgression,
        profession: latestProfession, nowWorldHours,
      });
      if (latestEligibility.status !== 'ELIGIBLE') {
        throw new Error('PROFESSION_CAREER_PROMOTION_REVALIDATION_FAILED:' + latestEligibility.status
          + ':' + latestEligibility.reasons.join('|'));
      }
      const nextProgression = promoteProfessionCareerProgressionV1({
        character: latestCharacter, progression: latestProgression,
        profession: latestProfession, nowWorldHours,
        requestId: input.requestId, sourceEventId,
      });
      const currentRows = latestCharacter.professionCareerProgressions || [];
      preparedProgressions = currentRows.map(row => row.progressionId === nextProgression.progressionId
        ? nextProgression : row);
      if (!preparedProgressions.some(row => row.progressionId === nextProgression.progressionId)) {
        throw new Error('PROFESSION_CAREER_PROMOTION_TARGET_READBACK_MISSING');
      }
    },
    mutate: () => {
      if (!preparedProgressions) throw new Error('PROFESSION_CAREER_PROMOTION_PREPARATION_MISSING');
      useCharacterStore.getState()._internal_updateCharacter(input.characterId, {
        professionCareerProgressions: preparedProgressions,
      }, {
        origin: 'profession-career:progression-ledger:store',
        commandType: 'character.profession-career.progress',
        parameters: { professionDefinitionId: input.professionDefinitionId, requestId: input.requestId },
      });
    },
  });
  const committedCharacter = findCharacter(input.characterId);
  const committedProgression = resolveCharacterProfessionCareerProgressionV1(
    committedCharacter, input.professionDefinitionId, input.professionDefinitionVersion,
  );
  const receipt = committedProgression?.promotionReceipts.find(row => row.requestId === input.requestId);
  if (!committedProgression || !receipt
    || committedProgression.currentCareerGrade !== progression.currentCareerGrade + 1
    || receipt.sourceEventId !== sourceEventId) {
    throw new Error('PROFESSION_CAREER_PROMOTION_READBACK_FAILED');
  }
  return {
    status: 'PROMOTED', characterId: input.characterId,
    professionDefinitionId: input.professionDefinitionId,
    professionDefinitionVersion: input.professionDefinitionVersion,
    currentCareerGrade: committedProgression.currentCareerGrade,
    receiptId: receipt.receiptId, idempotent: false,
  };
}
