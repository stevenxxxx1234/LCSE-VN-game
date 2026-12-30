import type { ProfessionDefinitionV1 } from './professionDefinitionCatalog';

export interface ProfessionUniquenessCharacterSnapshotV1 {
  characterId?: unknown;
  name?: unknown;
  skills?: unknown;
  abilities?: unknown;
  professions?: unknown;
  professionCareerProgressions?: unknown;
}

export type ProfessionUniquenessCandidateStatusV1 = 'NOT_REQUIRED' | 'ELIGIBLE' | 'BLOCKED' | 'UNKNOWN';

export interface ProfessionUniquenessCandidateResultV1 {
  status: ProfessionUniquenessCandidateStatusV1;
  reasons: string[];
  ownerCharacterIds: string[];
}

export interface ProfessionUniquenessWorldResultV1 {
  ok: boolean;
  errors: string[];
}

const CHARACTER_ID_PATTERN = /^char_[A-Za-z0-9_-]{8,80}$/;

function asRows(value: unknown, label: string, errors: string[]): any[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    errors.push(label + '_NOT_ARRAY');
    return [];
  }
  return value;
}

function normalizeName(value: unknown): string {
  return typeof value === 'string' ? value.normalize('NFKC').trim().toLocaleLowerCase('en-US') : '';
}

function uniquePolicy(definition: ProfessionDefinitionV1): {
  scope: 'world-unique' | 'protagonist-only';
  uniqueKey: string;
  abilityIds: string[];
} | null {
  const policy = (definition as any)?.uniquenessPolicy;
  if (!policy || policy.scope === 'repeatable') return null;
  if (policy.scope !== 'world-unique' && policy.scope !== 'protagonist-only') return null;
  if (typeof policy.uniqueKey !== 'string' || !policy.uniqueKey.trim()
    || !Array.isArray(policy.uniqueAbilityDefinitionIds)
    || policy.uniqueAbilityDefinitionIds.length === 0
    || policy.uniqueAbilityDefinitionIds.some((id: unknown) => typeof id !== 'string' || !id.trim())
    || new Set(policy.uniqueAbilityDefinitionIds).size !== policy.uniqueAbilityDefinitionIds.length) return null;
  return { scope: policy.scope, uniqueKey: policy.uniqueKey, abilityIds: policy.uniqueAbilityDefinitionIds as string[] };
}

function collectOwners(definition: ProfessionDefinitionV1, characters: readonly ProfessionUniquenessCharacterSnapshotV1[]): {
  ownerCharacterIds: string[];
  errors: string[];
} {
  const errors: string[] = [];
  const policy = uniquePolicy(definition);
  if (!policy) return { ownerCharacterIds: [], errors: ['PROFESSION_UNIQUENESS_POLICY_INVALID:' + String((definition as any)?.id || '*')] };
  if (typeof definition.id !== 'string' || !definition.id.trim()
    || typeof definition.displayName !== 'string' || !definition.displayName.trim()) {
    return { ownerCharacterIds: [], errors: ['PROFESSION_UNIQUENESS_DEFINITION_IDENTITY_INVALID'] };
  }
  const ownerIds = new Set<string>();
  const displayName = normalizeName(definition.displayName);
  const abilityIds = new Set(policy.abilityIds);
  for (const character of characters) {
    const characterId = character?.characterId;
    if (typeof characterId !== 'string' || !CHARACTER_ID_PATTERN.test(characterId)) {
      errors.push('PROFESSION_UNIQUENESS_CHARACTER_ID_INVALID');
      continue;
    }
    const skills = asRows(character.skills, 'PROFESSION_UNIQUENESS_SKILLS', errors);
    const abilities = asRows(character.abilities, 'PROFESSION_UNIQUENESS_ABILITIES', errors);
    const professions = asRows(character.professions, 'PROFESSION_UNIQUENESS_PROFESSIONS', errors);
    const progressions = asRows(character.professionCareerProgressions, 'PROFESSION_UNIQUENESS_CAREER_PROGRESSIONS', errors);
    const ownsAbility = [...skills, ...abilities].some(row => row && typeof row.id === 'string' && abilityIds.has(row.id));
    const ownsProfession = professions.some(row => row && row.professionDefinitionId === definition.id)
      || progressions.some(row => row && row.professionDefinitionId === definition.id);
    if (ownsAbility || ownsProfession) ownerIds.add(characterId);
    const ambiguousLegacyContract = professions.some(row => row
      && !(typeof row.professionDefinitionId === 'string' && row.professionDefinitionId.trim())
      && ((typeof row.id === 'string' && row.id === definition.id) || normalizeName(row.name) === displayName));
    if (ambiguousLegacyContract) errors.push('PROFESSION_UNIQUENESS_LEGACY_CONTRACT_UNPINNED:' + characterId);
  }
  return { ownerCharacterIds: [...ownerIds].sort(), errors: [...new Set(errors)].sort() };
}

/** Early read-only gate used by job discovery and authoritative hiring revalidation. */
export function inspectProfessionUniquenessForCandidateV1(input: {
  definition: ProfessionDefinitionV1 | undefined;
  candidateCharacterId: string | undefined;
  protagonistCharacterId?: string | null;
  allCharacters?: readonly ProfessionUniquenessCharacterSnapshotV1[];
}): ProfessionUniquenessCandidateResultV1 {
  const definition = input.definition;
  if (!definition) return { status: 'UNKNOWN', reasons: ['PROFESSION_UNIQUENESS_DEFINITION_NOT_MATERIALIZED'], ownerCharacterIds: [] };
  const rawPolicy = (definition as any).uniquenessPolicy;
  if (rawPolicy?.scope === 'repeatable') return { status: 'NOT_REQUIRED', reasons: [], ownerCharacterIds: [] };
  const policy = uniquePolicy(definition);
  if (!policy) return { status: 'UNKNOWN', reasons: ['PROFESSION_UNIQUENESS_POLICY_INVALID'], ownerCharacterIds: [] };
  if (typeof input.candidateCharacterId !== 'string' || !CHARACTER_ID_PATTERN.test(input.candidateCharacterId)
    || !Array.isArray(input.allCharacters)) {
    return { status: 'UNKNOWN', reasons: ['PROFESSION_UNIQUENESS_WORLD_IDENTITY_NOT_MATERIALIZED'], ownerCharacterIds: [] };
  }
  const candidateMatches = input.allCharacters.filter(row => row?.characterId === input.candidateCharacterId);
  if (candidateMatches.length !== 1) {
    return { status: 'UNKNOWN', reasons: ['PROFESSION_UNIQUENESS_CANDIDATE_ID_AMBIGUOUS'], ownerCharacterIds: [] };
  }
  const allIds = input.allCharacters.map(row => row?.characterId);
  if (allIds.some(id => typeof id !== 'string' || !CHARACTER_ID_PATTERN.test(id))
    || new Set(allIds).size !== allIds.length) {
    return { status: 'UNKNOWN', reasons: ['PROFESSION_UNIQUENESS_WORLD_CHARACTER_IDS_INVALID'], ownerCharacterIds: [] };
  }
  if (policy.scope === 'protagonist-only') {
    if (typeof input.protagonistCharacterId !== 'string' || !CHARACTER_ID_PATTERN.test(input.protagonistCharacterId)
      || !allIds.includes(input.protagonistCharacterId)) {
      return { status: 'UNKNOWN', reasons: ['PROFESSION_UNIQUENESS_PROTAGONIST_ID_NOT_MATERIALIZED'], ownerCharacterIds: [] };
    }
    if (input.candidateCharacterId !== input.protagonistCharacterId) {
      return { status: 'BLOCKED', reasons: ['PROFESSION_UNIQUENESS_PROTAGONIST_ONLY'], ownerCharacterIds: [] };
    }
  }
  const ownership = collectOwners(definition, input.allCharacters);
  if (ownership.errors.length) {
    return { status: 'UNKNOWN', reasons: ownership.errors, ownerCharacterIds: ownership.ownerCharacterIds };
  }
  const otherOwners = ownership.ownerCharacterIds.filter(id => id !== input.candidateCharacterId);
  if (otherOwners.length) {
    return { status: 'BLOCKED', reasons: ['PROFESSION_UNIQUENESS_ALREADY_OWNED_BY_OTHER_CHARACTER:' + otherOwners.join(',')],
      ownerCharacterIds: ownership.ownerCharacterIds };
  }
  return { status: 'ELIGIBLE', reasons: [], ownerCharacterIds: ownership.ownerCharacterIds };
}

/** Global invariant checked at transaction, snapshot and save boundaries. */
export function validateProfessionUniquenessAcrossWorldV1(input: {
  definitions: readonly ProfessionDefinitionV1[] | undefined;
  characters: readonly ProfessionUniquenessCharacterSnapshotV1[] | undefined;
  protagonistCharacterId?: string | null;
}): ProfessionUniquenessWorldResultV1 {
  if (!Array.isArray(input.definitions)) return { ok: false, errors: ['PROFESSION_UNIQUENESS_DEFINITIONS_NOT_MATERIALIZED'] };
  const definitions = input.definitions.filter(definition => (definition as any)?.uniquenessPolicy?.scope !== 'repeatable');
  if (definitions.length === 0) return { ok: true, errors: [] };
  if (!Array.isArray(input.characters)) return { ok: false, errors: ['PROFESSION_UNIQUENESS_CHARACTERS_NOT_MATERIALIZED'] };
  const errors: string[] = [];
  const seenCharacterIds = new Set<string>();
  for (const character of input.characters) {
    const id = character?.characterId;
    if (typeof id !== 'string' || !CHARACTER_ID_PATTERN.test(id)) errors.push('PROFESSION_UNIQUENESS_CHARACTER_ID_INVALID');
    else if (seenCharacterIds.has(id)) errors.push('PROFESSION_UNIQUENESS_DUPLICATE_CHARACTER_ID:' + id);
    else seenCharacterIds.add(id);
  }
  const seenDefinitionIds = new Set<string>();
  const seenUniqueKeys = new Map<string, string>();
  const seenAbilityIds = new Map<string, string>();
  for (const definition of definitions) {
    const policy = uniquePolicy(definition);
    if (!policy) {
      errors.push('PROFESSION_UNIQUENESS_POLICY_INVALID:' + String((definition as any)?.id || '*'));
      continue;
    }
    if (seenDefinitionIds.has(definition.id)) errors.push('PROFESSION_UNIQUENESS_DUPLICATE_DEFINITION_ID:' + definition.id);
    seenDefinitionIds.add(definition.id);
    const priorKey = seenUniqueKeys.get(policy.uniqueKey);
    if (priorKey && priorKey !== definition.id) errors.push('PROFESSION_UNIQUENESS_DUPLICATE_UNIQUE_KEY:' + policy.uniqueKey);
    else seenUniqueKeys.set(policy.uniqueKey, definition.id);
    for (const abilityId of policy.abilityIds) {
      const priorDefinition = seenAbilityIds.get(abilityId);
      if (priorDefinition && priorDefinition !== definition.id) errors.push('PROFESSION_UNIQUENESS_DUPLICATE_ABILITY_DEFINITION_ID:' + abilityId);
      else seenAbilityIds.set(abilityId, definition.id);
    }
    const ownership = collectOwners(definition, input.characters);
    errors.push(...ownership.errors);
    if (policy.scope === 'world-unique' && ownership.ownerCharacterIds.length > 1) {
      errors.push('PROFESSION_UNIQUENESS_WORLD_UNIQUE_MULTIPLE_OWNERS:' + definition.id + ':' + ownership.ownerCharacterIds.join(','));
    }
    if (policy.scope === 'protagonist-only' && ownership.ownerCharacterIds.length) {
      if (typeof input.protagonistCharacterId !== 'string' || !CHARACTER_ID_PATTERN.test(input.protagonistCharacterId)) {
        errors.push('PROFESSION_UNIQUENESS_PROTAGONIST_ID_REQUIRED:' + definition.id);
      } else {
        const nonProtagonistOwners = ownership.ownerCharacterIds.filter(id => id !== input.protagonistCharacterId);
        if (nonProtagonistOwners.length) errors.push('PROFESSION_UNIQUENESS_PROTAGONIST_ONLY_OWNER_MISMATCH:' + definition.id
          + ':' + nonProtagonistOwners.join(','));
      }
    }
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)].sort() };
}
