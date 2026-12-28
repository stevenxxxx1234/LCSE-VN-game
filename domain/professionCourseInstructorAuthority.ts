import type { Character, Country, Faction } from '../types';
import { isValidCharacterId } from './characterIdentity';
import { validateCharacterProfessionCredentialLedgerV1 } from './professionQualificationCharacterLedger';
import {
  resolveProfessionQualificationCredentialStatusV1,
  type ProfessionQualificationCredentialV1,
  type ProfessionQualificationIssuerKindV1,
} from './professionQualificationRules';
import {
  resolveCurrentProfessionQualificationIssuerRegistryV1,
  type ProfessionQualificationIssuerRegistryStateV1,
} from './professionQualificationIssuerRegistry';
import { findWorldFactionLocations } from './worldTerritory';

export interface ProfessionCourseInstructorCourseReferenceV1 {
  professionDefinitionId: string;
  professionDefinitionVersion: number;
}
export interface ProfessionCourseInstructorAuthorityEvidenceV1 {
  credentialId: string;
  qualificationId: string;
  issuerId: string;
  issuerKind: ProfessionQualificationIssuerKindV1;
  issuerRegistryVersion: number;
  instructorRoleTitle: string;
}
export type ProfessionCourseInstructorAuthorityResultV1 =
  | { status: 'ELIGIBLE'; evidence: ProfessionCourseInstructorAuthorityEvidenceV1; reasons: [] }
  | { status: 'BLOCKED' | 'UNKNOWN' | 'CONFLICT'; reasons: string[] };

const INSTRUCTOR_ROLE_TITLES = new Set([
  '教师', '授课教师', '讲师', '导师', 'teacher', 'instructor', 'lecturer', 'tutor',
]);
function fail(status: 'BLOCKED' | 'UNKNOWN' | 'CONFLICT', ...reasons: string[]): ProfessionCourseInstructorAuthorityResultV1 {
  return { status, reasons: [...new Set(reasons)] };
}

/**
 * Resolve a course instructor from authoritative Character, Faction position
 * and qualification-issuer records. A living/assigned Character alone is not
 * teaching authority. Reuses existing Character credentials and Faction roles;
 * it does not create a parallel school, instructor or membership identity store.
 */
export function resolveProfessionCourseInstructorAuthorityV1(input: {
  character: Character & { lifeStatus?: string; professionQualificationCredentials?: ProfessionQualificationCredentialV1[] };
  course: ProfessionCourseInstructorCourseReferenceV1;
  countries: readonly Country[];
  issuerRegistry?: ProfessionQualificationIssuerRegistryStateV1;
  nowWorldHours: number;
}): ProfessionCourseInstructorAuthorityResultV1 {
  const character = input?.character;
  const characterId = character?.characterId || '';
  if (!isValidCharacterId(characterId) || character.lifeStatus !== 'alive') {
    return fail('BLOCKED', 'PROFESSION_COURSE_INSTRUCTOR_NOT_ALIVE_OR_STABLE');
  }
  if (!input.course || typeof input.course.professionDefinitionId !== 'string'
    || !Number.isSafeInteger(input.course.professionDefinitionVersion)
    || input.course.professionDefinitionVersion < 1) {
    return fail('CONFLICT', 'PROFESSION_COURSE_INSTRUCTOR_COURSE_REFERENCE_INVALID');
  }
  if (!Number.isFinite(input.nowWorldHours) || input.nowWorldHours < 0) {
    return fail('UNKNOWN', 'PROFESSION_COURSE_INSTRUCTOR_WORLD_TIME_UNKNOWN');
  }
  const rawCredentials = character.professionQualificationCredentials;
  if (rawCredentials === undefined) {
    return fail('UNKNOWN', 'PROFESSION_COURSE_INSTRUCTOR_CREDENTIAL_LEDGER_NOT_MATERIALIZED');
  }
  if (!Array.isArray(rawCredentials)) {
    return fail('CONFLICT', 'PROFESSION_COURSE_INSTRUCTOR_CREDENTIAL_LEDGER_INVALID');
  }
  const ledger = validateCharacterProfessionCredentialLedgerV1({
    characterId, credentials: rawCredentials, nowWorldHours: input.nowWorldHours,
  });
  if (!ledger.ok) {
    return fail('CONFLICT', ...ledger.errors.map(error => 'PROFESSION_COURSE_INSTRUCTOR_' + error));
  }
  const matchingCredentials = ledger.credentials
    .filter(credential => credential.professionDefinitionId === input.course.professionDefinitionId
      && credential.professionDefinitionVersion === input.course.professionDefinitionVersion
      && resolveProfessionQualificationCredentialStatusV1(credential, input.nowWorldHours) === 'active')
    .sort((a, b) => a.credentialId.localeCompare(b.credentialId));
  if (!matchingCredentials.length) {
    return fail('BLOCKED', 'PROFESSION_COURSE_INSTRUCTOR_ACTIVE_PROFESSION_QUALIFICATION_REQUIRED');
  }
  if (!input.issuerRegistry) {
    return fail('UNKNOWN', 'PROFESSION_COURSE_INSTRUCTOR_ISSUER_REGISTRY_NOT_MATERIALIZED');
  }
  let issuers: ReturnType<typeof resolveCurrentProfessionQualificationIssuerRegistryV1>;
  try {
    issuers = resolveCurrentProfessionQualificationIssuerRegistryV1(input.issuerRegistry, input.countries);
  } catch (error) {
    return fail('CONFLICT', 'PROFESSION_COURSE_INSTRUCTOR_ISSUER_REGISTRY_INVALID',
      error instanceof Error ? error.message : String(error));
  }
  const blocked: string[] = [];
  const conflicts: string[] = [];
  for (const credential of matchingCredentials) {
    const issuerId = credential.issuer?.issuerId || '';
    const issuer = issuers.find(row => row.issuerId === issuerId);
    if (!issuer) {
      conflicts.push('PROFESSION_COURSE_INSTRUCTOR_ISSUER_NOT_REGISTERED:' + issuerId);
      continue;
    }
    if (issuer.issuerKind !== credential.issuer.kind || credential.issuer.accredited !== true) {
      conflicts.push('PROFESSION_COURSE_INSTRUCTOR_ISSUER_SNAPSHOT_MISMATCH:' + issuerId);
      continue;
    }
    if (issuer.status !== 'accredited' || !issuer.accredited) {
      blocked.push('PROFESSION_COURSE_INSTRUCTOR_ISSUER_NOT_ACCREDITED:' + issuerId);
      continue;
    }
    const locations = findWorldFactionLocations(input.countries, issuerId);
    if (locations.length !== 1) {
      conflicts.push(locations.length === 0
        ? 'PROFESSION_COURSE_INSTRUCTOR_INSTITUTION_NOT_FOUND:' + issuerId
        : 'PROFESSION_COURSE_INSTRUCTOR_INSTITUTION_AMBIGUOUS:' + issuerId);
      continue;
    }
    const faction = locations[0].faction as Faction & {
      roleAssignments?: Array<{ characterId?: string; roleKind?: string; title?: string; assignedAtHours?: number }>;
    };
    const assignment = (Array.isArray(faction.roleAssignments) ? faction.roleAssignments : [])
      .filter(row => row.characterId === characterId && row.roleKind === 'custom'
        && typeof row.title === 'string'
        && INSTRUCTOR_ROLE_TITLES.has(row.title.trim().toLocaleLowerCase()))
      .sort((a, b) => String(a.title).localeCompare(String(b.title)))[0];
    if (!assignment) {
      blocked.push('PROFESSION_COURSE_INSTRUCTOR_INSTITUTION_TEACHER_POSITION_REQUIRED:' + issuerId);
      continue;
    }
    if (assignment.assignedAtHours !== undefined
      && (!Number.isFinite(assignment.assignedAtHours) || assignment.assignedAtHours > input.nowWorldHours)) {
      blocked.push('PROFESSION_COURSE_INSTRUCTOR_POSITION_NOT_YET_EFFECTIVE:' + issuerId);
      continue;
    }
    return {
      status: 'ELIGIBLE',
      evidence: {
        credentialId: credential.credentialId, qualificationId: credential.qualificationId,
        issuerId, issuerKind: issuer.issuerKind, issuerRegistryVersion: issuer.version,
        instructorRoleTitle: assignment.title!,
      },
      reasons: [],
    };
  }
  if (conflicts.length) return fail('CONFLICT', ...conflicts, ...blocked);
  return fail('BLOCKED', ...blocked, 'PROFESSION_COURSE_INSTRUCTOR_AUTHORITY_NOT_ESTABLISHED');
}
