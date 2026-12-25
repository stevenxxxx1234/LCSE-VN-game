import type { FactionJobOpening } from './v215ModelExtensions';
import type { ProfessionDefinitionLibraryStateV1 } from './professionDefinitionLibrary';
import type { ProfessionJobProfileDefinitionV1 } from './professionJobProfileRules';
import type { ProfessionJobProfileLibraryStateV1 } from './professionJobProfileLibrary';
import {
  resolveProfessionDefinitionSnapshotForJobProfileV1,
  validateProfessionJobProfileDefinitionV1,
} from './professionJobProfileRules';
import { validateProfessionJobProfileLibraryStateV1 } from './professionJobProfileLibrary';

export type ProfessionJobProfileVacancyBindingStatusV1 =
  | 'UNBOUND'
  | 'RESOLVED'
  | 'UNKNOWN'
  | 'CONFLICT';

export type ProfessionJobProfileVacancyGateV1 =
  | 'NOT_REQUIRED'
  | 'SATISFIED'
  | 'BLOCKED'
  | 'UNKNOWN';

export interface ProfessionJobProfileVacancyBindingInspectionV1 {
  status: ProfessionJobProfileVacancyBindingStatusV1;
  gate: ProfessionJobProfileVacancyGateV1;
  openingId: string;
  profileId?: string;
  profileVersion?: number;
  profileLifecycle?: ProfessionJobProfileDefinitionV1['lifecycle'];
  reason?: string;
  profile?: ProfessionJobProfileDefinitionV1;
}

/**
 * Resolve the optional exact-version link from a FactionJobOpening to a reusable
 * Profession Job Profile. This reports only reference integrity/profile gate,
 * not whole-candidate eligibility or the employer's operational constraints.
 */
export function inspectProfessionJobProfileVacancyBindingV1(input: {
  opening: FactionJobOpening;
  professionJobProfileLibrary?: ProfessionJobProfileLibraryStateV1;
  professionDefinitionLibrary?: ProfessionDefinitionLibraryStateV1;
}): ProfessionJobProfileVacancyBindingInspectionV1 {
  const opening = input.opening;
  const openingId = typeof opening?.id === 'string' && opening.id.trim() ? opening.id : '*';
  const profileId = opening?.professionJobProfileId;
  const profileVersion = opening?.professionJobProfileVersion;

  if (profileId === undefined && profileVersion === undefined) {
    return {
      status: 'UNBOUND',
      gate: 'NOT_REQUIRED',
      openingId,
      reason: 'LEGACY_OPENING_UNBOUND',
    };
  }
  if (typeof profileId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u.test(profileId)
    || !Number.isSafeInteger(profileVersion) || (profileVersion as number) < 1) {
    return {
      status: 'CONFLICT',
      gate: 'BLOCKED',
      openingId,
      ...(typeof profileId === 'string' ? { profileId } : {}),
      ...(typeof profileVersion === 'number' ? { profileVersion } : {}),
      reason: 'INCOMPLETE_OR_INVALID_PROFILE_REFERENCE',
    };
  }

  const profileLibrary = input.professionJobProfileLibrary;
  if (!profileLibrary || !Array.isArray(profileLibrary.records)) {
    return {
      status: 'UNKNOWN',
      gate: 'UNKNOWN',
      openingId,
      profileId,
      profileVersion,
      reason: 'JOB_PROFILE_LIBRARY_NOT_AVAILABLE',
    };
  }
  const professionLibrary = input.professionDefinitionLibrary;
  if (!professionLibrary) {
    return {
      status: 'UNKNOWN',
      gate: 'UNKNOWN',
      openingId,
      profileId,
      profileVersion,
      reason: 'PROFESSION_DEFINITION_LIBRARY_NOT_AVAILABLE',
    };
  }

  const libraryErrors = validateProfessionJobProfileLibraryStateV1(profileLibrary, professionLibrary);
  if (libraryErrors.length) {
    return {
      status: 'CONFLICT',
      gate: 'BLOCKED',
      openingId,
      profileId,
      profileVersion,
      reason: 'JOB_PROFILE_LIBRARY_INVALID:' + libraryErrors.join('|'),
    };
  }

  const record = profileLibrary.records.find(row =>
    row.definition.id === profileId && row.definition.definitionVersion === profileVersion);
  if (!record) {
    return {
      status: 'UNKNOWN',
      gate: 'UNKNOWN',
      openingId,
      profileId,
      profileVersion,
      reason: 'EXACT_JOB_PROFILE_VERSION_NOT_MATERIALIZED',
    };
  }

  const profile = record.definition;
  if (profile.lifecycle === 'retired') {
    return {
      status: 'CONFLICT',
      gate: 'BLOCKED',
      openingId,
      profileId,
      profileVersion,
      profileLifecycle: profile.lifecycle,
      reason: 'JOB_PROFILE_VERSION_RETIRED',
    };
  }

  const owner = resolveProfessionDefinitionSnapshotForJobProfileV1(
    professionLibrary,
    profile.professionDefinitionId,
    profile.professionDefinitionVersion,
  );
  if (!owner) {
    return {
      status: 'UNKNOWN',
      gate: 'UNKNOWN',
      openingId,
      profileId,
      profileVersion,
      profileLifecycle: profile.lifecycle,
      reason: 'PINNED_PROFESSION_SNAPSHOT_NOT_MATERIALIZED',
    };
  }

  const profileErrors = validateProfessionJobProfileDefinitionV1(profile, owner);
  if (profileErrors.length || !owner.jobProfileIds.includes(profile.id)) {
    return {
      status: 'CONFLICT',
      gate: 'BLOCKED',
      openingId,
      profileId,
      profileVersion,
      profileLifecycle: profile.lifecycle,
      reason: 'JOB_PROFILE_OWNER_OR_DEFINITION_CONFLICT:' + profileErrors.join('|'),
    };
  }

  const track = opening.requiredSkillCategory === 'life_profession' ? 'life'
    : opening.requiredSkillCategory === 'cultivation_profession' ? 'cultivation' : null;
  if (!track) {
    return {
      status: 'CONFLICT',
      gate: 'BLOCKED',
      openingId,
      profileId,
      profileVersion,
      reason: 'JOB_PROFILE_ONLY_APPLIES_TO_PROFESSION_SKILL_OPENINGS',
    };
  }
  if (profile.careerTrack !== track) {
    return {
      status: 'CONFLICT',
      gate: 'BLOCKED',
      openingId,
      profileId,
      profileVersion,
      profileLifecycle: profile.lifecycle,
      reason: 'JOB_PROFILE_CAREER_TRACK_MISMATCH',
    };
  }

  return {
    status: 'RESOLVED',
    gate: profile.lifecycle === 'active' ? 'SATISFIED' : 'BLOCKED',
    openingId,
    profileId,
    profileVersion,
    profileLifecycle: profile.lifecycle,
    ...(profile.lifecycle === 'active' ? {} : { reason: 'JOB_PROFILE_NOT_ACTIVE' }),
    profile: structuredClone(profile),
  };
}

export function validateProfessionJobProfileVacancyBindingV1(input: {
  opening: FactionJobOpening;
  professionJobProfileLibrary?: ProfessionJobProfileLibraryStateV1;
  professionDefinitionLibrary?: ProfessionDefinitionLibraryStateV1;
}): string[] {
  const inspection = inspectProfessionJobProfileVacancyBindingV1(input);
  return inspection.status === 'CONFLICT'
    ? ['PROFESSION_JOB_PROFILE_VACANCY_BINDING:' + inspection.reason + ':' + inspection.openingId]
    : [];
}
