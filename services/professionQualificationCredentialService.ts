import type { Character } from '../types';
import {
  createProfessionQualificationCredentialV1,
  type ProfessionQualificationCredentialV1,
} from '../domain/professionQualificationRules';
import {
  appendCharacterProfessionQualificationCredentialV1,
  validateCharacterProfessionCredentialLedgerV1,
} from '../domain/professionQualificationCharacterLedger';
import { resolveProfessionQualificationEvidenceV1 } from '../domain/professionQualificationEvidenceResolver';
import { resolveCharacterProfessionCareerProgressionV1 } from '../domain/professionCareerProgressionRules';
import { executeAuthoritativeMutation } from './authoritativeMutation';
import { useCharacterStore } from '../stores/useCharacterStore';
import { useGameStore } from '../stores/useGameStore';
import { useWorldStore } from '../stores/useWorldStore';
import '../domain/v493ModelExtensions';
import '../domain/v511ModelExtensions';
import '../domain/v513ModelExtensions';
import '../domain/v522ModelExtensions';

export type ProfessionQualificationCredentialIssueResultV1 =
  | { status: 'ISSUED'; credential: ProfessionQualificationCredentialV1; idempotent: boolean }
  | { status: 'BLOCKED' | 'UNKNOWN' | 'CONFLICT'; reasons: string[] };

const REQUEST_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{5,159}$/u;
const CREDENTIAL_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{5,159}$/u;
const ORIGIN = 'profession-qualification:credential-ledger:store';
const COMMAND_TYPE = 'character.profession-qualification.credential.issue' as const;

function findCharacter(characterId: string): Character {
  const matches = useCharacterStore.getState().getAllCharacters()
    .filter(row => row.characterId === characterId);
  if (matches.length !== 1) {
    throw new Error(matches.length
      ? 'PROFESSION_QUALIFICATION_CREDENTIAL_CHARACTER_ID_AMBIGUOUS'
      : 'PROFESSION_QUALIFICATION_CREDENTIAL_CHARACTER_NOT_FOUND');
  }
  return matches[0];
}

function assertIssuingActor(): Character {
  const store = useCharacterStore.getState();
  const actorId = store.protagonistId;
  if (!actorId) throw new Error('PROFESSION_QUALIFICATION_CREDENTIAL_ISSUER_NOT_PROTAGONIST');
  const matches = store.getAllCharacters().filter(row => row.characterId === actorId);
  if (matches.length !== 1 || matches[0].lifeStatus !== 'alive') {
    throw new Error('PROFESSION_QUALIFICATION_CREDENTIAL_ISSUER_NOT_ALIVE');
  }
  return matches[0];
}

function resolveCurrentEvidence(characterId: string) {
  const characterStore = useCharacterStore.getState();
  const characters = characterStore.getAllCharacters();
  const matches = characters.filter(row => row.characterId === characterId);
  if (matches.length !== 1) {
    throw new Error(matches.length
      ? 'PROFESSION_QUALIFICATION_CREDENTIAL_CHARACTER_ID_AMBIGUOUS'
      : 'PROFESSION_QUALIFICATION_CREDENTIAL_CHARACTER_NOT_FOUND');
  }
  const world = useWorldStore.getState();
  const nowWorldHours = useGameStore.getState().gameTimeInHours;
  const resolution = resolveProfessionQualificationEvidenceV1({
    character: matches[0],
    characters,
    countries: world.countries,
    professionDefinitionLibrary: world.professionDefinitionLibrary,
    professionQualificationLibrary: world.professionQualificationLibrary,
    professionCourseLibrary: world.professionCourseLibrary,
    professionCourseOfferingState: world.professionCourseOfferingState,
    professionBookLibrary: world.professionBookLibrary,
    professionBookItemBindingState: world.professionBookItemBindingState,
    professionBookStudyReceiptLedger: world.professionBookStudyReceiptLedger,
    professionQualificationIssuerRegistry: world.professionQualificationIssuerRegistry,
    professionQualificationAssessmentLedger: world.professionQualificationAssessmentLedger,
    professionDefinitionId: currentProfessionId,
    qualificationId: currentQualificationId,
    issuerId: currentIssuerId,
    nowWorldHours,
  });
  return { character: matches[0], world, nowWorldHours, resolution };
}

let currentProfessionId = '';
let currentQualificationId = '';
let currentIssuerId = '';

function buildCredential(input: {
  character: Character;
  professionId: string;
  credentialId: string;
  requestId: string;
  issuedByCharacterId: string;
  nowWorldHours: number;
  resolution: Extract<ReturnType<typeof resolveProfessionQualificationEvidenceV1>, { status: 'ELIGIBLE' }>;
}): { credential: ProfessionQualificationCredentialV1; credentials: ProfessionQualificationCredentialV1[] } {
  const progression = resolveCharacterProfessionCareerProgressionV1(
    input.character,
    input.resolution.profession.id,
    input.resolution.profession.definitionVersion,
  );
  const credential = createProfessionQualificationCredentialV1({
    credentialId: input.credentialId,
    requestId: input.requestId,
    issuedByCharacterId: input.issuedByCharacterId,
    definition: input.resolution.qualification,
    profession: input.resolution.profession,
    character: {
      characterId: input.character.characterId!,
      gender: input.character.gender,
      lifeStatus: input.character.lifeStatus!,
      ...(progression ? { currentCareerTier: progression.currentCareerGrade } : {}),
    },
    issuer: input.resolution.issuer,
    evidence: input.resolution.evidence,
    existingCredentials: input.resolution.existingCredentials,
    issuedAtWorldHours: input.nowWorldHours,
  });
  const credentials = appendCharacterProfessionQualificationCredentialV1({
    characterId: input.character.characterId!,
    current: input.resolution.existingCredentials,
    credential,
    nowWorldHours: input.nowWorldHours,
  });
  return { credential, credentials };
}

/**
 * Issues a Character credential only from a freshly resolved, authoritative
 * evidence snapshot. The protagonist is the explicit issuing actor; all
 * qualification evidence still comes from the registered issuer, reviewer,
 * Course, Book, skill and prerequisite ledgers.
 */
export async function issueProfessionQualificationCredentialV1(input: {
  characterId: string;
  professionDefinitionId: string;
  qualificationId: string;
  issuerId: string;
  credentialId: string;
  requestId: string;
}): Promise<ProfessionQualificationCredentialIssueResultV1> {
  if (!input || typeof input.characterId !== 'string' || !input.characterId.trim()
    || typeof input.professionDefinitionId !== 'string' || !input.professionDefinitionId.trim()
    || typeof input.qualificationId !== 'string' || !input.qualificationId.trim()
    || typeof input.issuerId !== 'string' || !input.issuerId.trim()
    || !CREDENTIAL_ID_PATTERN.test(input.credentialId || '')
    || !REQUEST_ID_PATTERN.test(input.requestId || '')) {
    throw new Error('PROFESSION_QUALIFICATION_CREDENTIAL_ISSUE_INPUT_INVALID');
  }

  const issuingActor = assertIssuingActor();
  const issuedByCharacterId = issuingActor.characterId!;
  const initialWorldVersion = useGameStore.getState().worldVersion || 0;
  const initialNowWorldHours = useGameStore.getState().gameTimeInHours;
  const initialCharacter = findCharacter(input.characterId);
  const priorRequest = (initialCharacter.professionQualificationCredentials || [])
    .find(row => row.requestId === input.requestId);
  if (priorRequest) {
    const matchesRequest = priorRequest.credentialId === input.credentialId
      && priorRequest.characterId === input.characterId
      && priorRequest.professionDefinitionId === input.professionDefinitionId
      && priorRequest.qualificationId === input.qualificationId
      && priorRequest.issuer.issuerId === input.issuerId
      && priorRequest.issuedByCharacterId === issuedByCharacterId;
    if (!matchesRequest) throw new Error('PROFESSION_QUALIFICATION_CREDENTIAL_ISSUE_REQUEST_CONFLICT');
    if (priorRequest.status !== 'active') {
      return { status: 'CONFLICT', reasons: ['PROFESSION_QUALIFICATION_CREDENTIAL_REQUEST_ALREADY_REVOKED'] };
    }
    return { status: 'ISSUED', credential: structuredClone(priorRequest), idempotent: true };
  }

  const currentIds = {
    profession: input.professionDefinitionId,
    qualification: input.qualificationId,
    issuer: input.issuerId,
  };
  currentProfessionId = currentIds.profession;
  currentQualificationId = currentIds.qualification;
  currentIssuerId = currentIds.issuer;
  const initial = resolveCurrentEvidence(input.characterId);
  if (initial.resolution.status !== 'ELIGIBLE') {
    return { status: initial.resolution.status, reasons: initial.resolution.errors };
  }

  let prepared: { credential: ProfessionQualificationCredentialV1; credentials: ProfessionQualificationCredentialV1[] } | null = null;
  const commandId = 'profession-qualification-credential-issue:' + input.characterId + ':' + input.requestId;
  const commandResult = await executeAuthoritativeMutation<ProfessionQualificationCredentialV1>({
    mode: 'interaction',
    commandType: COMMAND_TYPE,
    actorId: issuedByCharacterId,
    targetId: input.characterId,
    origin: ORIGIN,
    commandId,
    expectedWorldVersion: initialWorldVersion,
    parameters: {
      characterId: input.characterId,
      professionDefinitionId: input.professionDefinitionId,
      qualificationId: input.qualificationId,
      issuerId: input.issuerId,
      credentialId: input.credentialId,
      requestId: input.requestId,
      evidenceFingerprint: initial.resolution.evaluation.evidenceFingerprint,
      professionDefinitionVersion: initial.resolution.profession.definitionVersion,
      qualificationDefinitionVersion: initial.resolution.qualification.definitionVersion,
      issuerRegistryRevision: initial.world.professionQualificationIssuerRegistry.revision,
    },
    beforeExecute: async () => {
      const latestActor = assertIssuingActor();
      if (latestActor.characterId !== issuedByCharacterId) {
        throw new Error('PROFESSION_QUALIFICATION_CREDENTIAL_ISSUER_CHANGED');
      }
      const latest = resolveCurrentEvidence(input.characterId);
      if (latest.nowWorldHours !== initialNowWorldHours) {
        throw new Error('PROFESSION_QUALIFICATION_CREDENTIAL_WORLD_TIME_CHANGED');
      }
      if (latest.resolution.status !== 'ELIGIBLE') {
        throw new Error('PROFESSION_QUALIFICATION_CREDENTIAL_EVIDENCE_REVALIDATION_FAILED:'
          + latest.resolution.status + ':' + latest.resolution.errors.join('|'));
      }
      prepared = buildCredential({
        character: latest.character,
        professionId: input.professionDefinitionId,
        credentialId: input.credentialId,
        requestId: input.requestId,
        issuedByCharacterId,
        nowWorldHours: latest.nowWorldHours,
        resolution: latest.resolution,
      });
    },
    mutate: () => {
      if (!prepared) throw new Error('PROFESSION_QUALIFICATION_CREDENTIAL_PREPARATION_MISSING');
      useCharacterStore.getState()._internal_updateCharacter(input.characterId, {
        professionQualificationCredentials: prepared.credentials,
      }, {
        origin: ORIGIN,
        commandType: COMMAND_TYPE,
        parameters: {
          credentialId: input.credentialId,
          qualificationId: input.qualificationId,
          requestId: input.requestId,
        },
      });
      return prepared.credential;
    },
  });

  const committed = findCharacter(input.characterId);
  const readback = validateCharacterProfessionCredentialLedgerV1({
    characterId: input.characterId,
    credentials: committed.professionQualificationCredentials,
    nowWorldHours: useGameStore.getState().gameTimeInHours,
  });
  const credential = readback.ok
    ? readback.credentials.find(row => row.requestId === input.requestId)
    : undefined;
  if (!readback.ok || !credential || JSON.stringify(credential) !== JSON.stringify(commandResult)) {
    throw new Error('PROFESSION_QUALIFICATION_CREDENTIAL_ISSUE_READBACK_FAILED:'
      + (readback.ok ? 'CREDENTIAL_NOT_FOUND_OR_MISMATCH' : readback.errors.join('|')));
  }
  return { status: 'ISSUED', credential: structuredClone(credential), idempotent: prepared === null };
}
