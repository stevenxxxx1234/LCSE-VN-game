import type { Character } from '../types';
import '../domain/v493ModelExtensions';
import { resolveProfessionQualificationCredentialStatusV1 } from './professionQualificationRules';
import { validateCharacterProfessionCredentialLedgerV1 } from './professionQualificationCharacterLedger';
import { resolveCharacterProfessionCareerProgressionV1, validateCharacterProfessionCareerProgressionLedgerV1, validateProfessionCareerProgressionForDefinitionV1 } from './professionCareerProgressionRules';
import type { FactionJobOpening } from './v215ModelExtensions';
import type { ProfessionDefinitionLibraryStateV1 } from './professionDefinitionLibrary';
import type { ProfessionJobProfileLibraryStateV1 } from './professionJobProfileLibrary';
import { resolveProfessionDefinitionSnapshotForJobProfileV1 } from './professionJobProfileRules';
import { resolveCurrentProfessionDefinitionCatalogV1 } from './professionDefinitionLibrary';
import { inspectProfessionUniquenessForCandidateV1, type ProfessionUniquenessCharacterSnapshotV1 } from './professionUniquenessRules';
import { inspectProfessionJobProfileVacancyBindingV1 } from './professionJobProfileVacancyBinding';
import { validateProfessionRoleSkill } from './professionRules';
import type { Item } from '../types';
import type { ProfessionToolLibraryStateV1 } from './professionToolCatalog';
import type { ProfessionToolItemBindingStateV1 } from './professionToolItemBindingRules';
import { resolveProfessionToolEnrollmentEvidenceV1 } from './professionToolItemBindingRules';

export type ProfessionJobProfileCandidateEligibilityStatusV1 = 'NOT_REQUIRED' | 'ELIGIBLE' | 'BLOCKED' | 'UNKNOWN';
export interface ProfessionJobProfileCandidateEligibilityV1 {
  status: ProfessionJobProfileCandidateEligibilityStatusV1;
  openingId: string;
  profileId?: string;
  profileVersion?: number;
  professionDefinitionId?: string;
  professionDefinitionVersion?: number;
  reasons: string[];
}
const unique = (values: readonly string[]) => [...new Set(values)];
function normalizeProfessionDisplayName(value: unknown): string {
  return typeof value === 'string' ? value.normalize('NFKC').trim().toLocaleLowerCase('en-US') : '';
}
function genderMatches(gender: string, required: 'female-only' | 'male-only'): boolean {
  return required === 'female-only' ? /女|female|woman/iu.test(gender) : /男|^male$|^man$/iu.test(gender.trim());
}

/** Read-only candidate gate for an exact Job Profile vacancy binding; legacy openings retain their prior path. */
export function inspectProfessionJobProfileCandidateEligibilityV1(input: {
  character: Character | undefined;
  opening: FactionJobOpening | undefined;
  professionJobProfileLibrary?: ProfessionJobProfileLibraryStateV1;
  professionDefinitionLibrary?: ProfessionDefinitionLibraryStateV1;
  professionToolLibrary?: ProfessionToolLibraryStateV1;
  professionToolItemBindingState?: ProfessionToolItemBindingStateV1;
  ownedItems?: readonly Item[];
  allItems?: readonly Item[];
  nowWorldHours?: number;
  allCharacters?: readonly ProfessionUniquenessCharacterSnapshotV1[];
  protagonistCharacterId?: string | null;
}): ProfessionJobProfileCandidateEligibilityV1 {
  const opening = input?.opening;
  const openingId = typeof opening?.id === 'string' && opening.id.trim() ? opening.id : '*';
  if (!opening) return { status: 'NOT_REQUIRED', openingId, reasons: ['LEGACY_OPENING_UNBOUND'] };
  if (opening.professionJobProfileId === undefined && opening.professionJobProfileVersion === undefined) {
    if (input.professionDefinitionLibrary) {
      try {
        const uniqueDefinitions = resolveCurrentProfessionDefinitionCatalogV1(input.professionDefinitionLibrary, { includeRetired: true })
          .filter(definition => definition.uniquenessPolicy?.scope !== 'repeatable');
        const titleKey = normalizeProfessionDisplayName(opening.title);
        const titleMatches = uniqueDefinitions.filter(definition =>
          !!titleKey && normalizeProfessionDisplayName(definition.displayName) === titleKey);
        if (titleMatches.length > 1) return { status: 'UNKNOWN', openingId, reasons: ['UNIQUE_PROFESSION_LEGACY_TITLE_MATCH_AMBIGUOUS'] };
        if (titleMatches.length === 1) return { status: 'BLOCKED', openingId,
          professionDefinitionId: titleMatches[0].id, professionDefinitionVersion: titleMatches[0].definitionVersion,
          reasons: ['UNIQUE_PROFESSION_REQUIRES_PINNED_JOB_PROFILE'] };

        // A shared skill category/subcategory is not proof that an ordinary
        // legacy vacancy belongs to one unique profession. Generated-profile
        // vacancies with that partial match remain UNKNOWN until an exact
        // Job Profile identity/version is pinned; never silently treat partial
        // evidence as either a confirmed identity or an ordinary profession.
        const skillMatches = uniqueDefinitions.filter(definition => {
          const uniqueAbilityIds = new Set(definition.uniquenessPolicy?.uniqueAbilityDefinitionIds || []);
          return Array.isArray(definition.skillTree?.nodes) && definition.skillTree.nodes.some(node =>
            typeof node.abilityDefinitionId === 'string' && uniqueAbilityIds.has(node.abilityDefinitionId)
            && normalizeProfessionDisplayName(node.skillCategory) === normalizeProfessionDisplayName(opening.requiredSkillCategory)
            && normalizeProfessionDisplayName(node.skillSubCategory) === normalizeProfessionDisplayName(opening.requiredSkillSubCategory));
        });
        const isGeneratedOpening = opening.source === 'generated_profile'
          || (opening.source === undefined && typeof opening.profileHash === 'string' && !!opening.profileHash.trim());
        if (isGeneratedOpening && skillMatches.length > 1) {
          return { status: 'UNKNOWN', openingId, reasons: ['UNIQUE_PROFESSION_GENERATED_OPENING_MATCH_AMBIGUOUS'] };
        }
        if (isGeneratedOpening && skillMatches.length === 1) {
          return { status: 'UNKNOWN', openingId, professionDefinitionId: skillMatches[0].id,
            professionDefinitionVersion: skillMatches[0].definitionVersion,
            reasons: ['UNIQUE_PROFESSION_GENERATED_OPENING_REQUIRES_PINNED_JOB_PROFILE'] };
        }
      } catch {
        return { status: 'UNKNOWN', openingId, reasons: ['PROFESSION_UNIQUENESS_LIBRARY_UNKNOWN'] };
      }
    }
    return { status: 'NOT_REQUIRED', openingId, reasons: ['LEGACY_OPENING_UNBOUND'] };
  }
  const base = { openingId,
    ...(typeof opening.professionJobProfileId === 'string' ? { profileId: opening.professionJobProfileId } : {}),
    ...(typeof opening.professionJobProfileVersion === 'number' ? { profileVersion: opening.professionJobProfileVersion } : {}) };
  const character = input.character;
  if (!character?.characterId || !Array.isArray(character.skills)) {
    return { ...base, status: 'UNKNOWN', reasons: ['CANDIDATE_SNAPSHOT_NOT_MATERIALIZED'] };
  }
  const binding = inspectProfessionJobProfileVacancyBindingV1({
    opening, professionJobProfileLibrary: input.professionJobProfileLibrary,
    professionDefinitionLibrary: input.professionDefinitionLibrary,
  });
  if (binding.status === 'UNKNOWN') return { ...base, status: 'UNKNOWN', reasons: [binding.reason || 'JOB_PROFILE_BINDING_UNKNOWN'] };
  if (binding.status === 'CONFLICT') return { ...base, status: 'BLOCKED', reasons: [binding.reason || 'JOB_PROFILE_BINDING_CONFLICT'] };
  if (binding.status === 'UNBOUND') return { status: 'NOT_REQUIRED', openingId, reasons: ['LEGACY_OPENING_UNBOUND'] };
  if (binding.gate !== 'SATISFIED' || !binding.profile) {
    return { ...base, status: 'BLOCKED', reasons: [binding.reason || 'JOB_PROFILE_NOT_ACTIVE'] };
  }
  const profile = binding.profile;
  const owner = input.professionDefinitionLibrary
    ? resolveProfessionDefinitionSnapshotForJobProfileV1(input.professionDefinitionLibrary,
      profile.professionDefinitionId, profile.professionDefinitionVersion) : null;
  if (!owner) return { ...base, status: 'UNKNOWN', reasons: ['PINNED_PROFESSION_SNAPSHOT_NOT_MATERIALIZED'] };

  const uniqueness = inspectProfessionUniquenessForCandidateV1({
    definition: owner, candidateCharacterId: character.characterId,
    protagonistCharacterId: input.protagonistCharacterId, allCharacters: input.allCharacters,
  });
  const definitionBase = { ...base, professionDefinitionId: owner.id, professionDefinitionVersion: owner.definitionVersion };
  if (uniqueness.status === 'BLOCKED') return { ...definitionBase, status: 'BLOCKED', reasons: uniqueness.reasons };
  if (uniqueness.status === 'UNKNOWN') return { ...definitionBase, status: 'UNKNOWN', reasons: uniqueness.reasons };

  const blocked: string[] = [], unknown: string[] = [];
  const gender = String(character.gender || '');
  const gate = owner.entryRequirements?.genderEligibility || 'any';
  if ((owner.femaleOnly || gate === 'female-only') && !genderMatches(gender, 'female-only')) blocked.push('CANDIDATE_GENDER_NOT_ELIGIBLE');
  if (gate === 'male-only' && !genderMatches(gender, 'male-only')) blocked.push('CANDIDATE_GENDER_NOT_ELIGIBLE');
  const minimumCultivationTier = owner.entryRequirements?.minimumCultivationTier;
  if (minimumCultivationTier !== undefined) {
    const current = character.combatStats?.cultivationLevel?.tier;
    if (!Number.isInteger(current)) unknown.push('CULTIVATION_TIER_EVIDENCE_NOT_MATERIALIZED');
    else if ((current as number) < minimumCultivationTier) blocked.push('CULTIVATION_TIER_BELOW_PROFESSION_ENTRY_MINIMUM');
  }
  if (owner.entryRequirements?.minimumAptitudeTier !== undefined) unknown.push('PROFESSION_APTITUDE_EVIDENCE_NOT_MATERIALIZED');
  // Career grade is a Character-owned, exact-definition ledger. Never infer it from
  // Ability skill tier, Profession.tier, or C-layer organizationPositionTier.
  const careerRows = (character as Character & { professionCareerProgressions?: unknown }).professionCareerProgressions;
  if (careerRows !== undefined) {
    const careerLedger = validateCharacterProfessionCareerProgressionLedgerV1({
      characterId: character.characterId,
      progressions: careerRows,
      nowWorldHours: typeof input.nowWorldHours === 'number' ? input.nowWorldHours : 0,
    });
    if (!careerLedger.ok) unknown.push('PROFESSION_CAREER_LEDGER_INVALID:' + careerLedger.errors.join('|'));
  }
  const anyCareerRecord = Array.isArray(careerRows)
    ? careerRows.find((row: any) => row?.professionDefinitionId === owner.id) as any : undefined;
  const careerProgression = resolveCharacterProfessionCareerProgressionV1(
    character, owner.id, owner.definitionVersion,
  );
  if (anyCareerRecord && anyCareerRecord.professionDefinitionVersion !== owner.definitionVersion) {
    unknown.push('PROFESSION_CAREER_DEFINITION_VERSION_MIGRATION_REQUIRED');
  } else if (careerProgression) {
    const careerErrors = validateProfessionCareerProgressionForDefinitionV1({
      progression: careerProgression, profession: owner,
      nowWorldHours: typeof input.nowWorldHours === 'number' ? input.nowWorldHours : 0,
    });
    if (careerErrors.length) unknown.push('PROFESSION_CAREER_PROGRESS_INVALID:' + careerErrors.join('|'));
    else if (careerProgression.currentCareerGrade < profile.minimumCareerGrade) {
      blocked.push('PROFESSION_CAREER_GRADE_INSUFFICIENT');
    }
  } else if (profile.minimumCareerGrade > 1) {
    unknown.push('CAREER_GRADE_EVIDENCE_NOT_MATERIALIZED');
  }
  const requiredQualificationIds = unique([
    ...(owner.entryRequirements?.requiredQualificationIds || []),
    ...profile.requiredQualificationIds,
  ]);
  if (requiredQualificationIds.length) {
    if (!Array.isArray(character.professionQualificationCredentials)) {
      unknown.push('CHARACTER_CREDENTIAL_LEDGER_NOT_MATERIALIZED');
    } else if (typeof input.nowWorldHours !== 'number' || !Number.isFinite(input.nowWorldHours) || input.nowWorldHours < 0) {
      unknown.push('CREDENTIAL_VALIDITY_WORLD_HOUR_NOT_MATERIALIZED');
    } else {
      const ledger = validateCharacterProfessionCredentialLedgerV1({
        characterId: character.characterId,
        credentials: character.professionQualificationCredentials,
        nowWorldHours: input.nowWorldHours,
      });
      if (!ledger.ok) {
        unknown.push('CHARACTER_CREDENTIAL_LEDGER_INVALID:' + ledger.errors.join('|'));
      } else {
        for (const qualificationId of requiredQualificationIds) {
          const matches = ledger.credentials.filter(row => row.qualificationId === qualificationId
            && row.professionDefinitionId === profile.professionDefinitionId);
          const active = matches.filter(row =>
            resolveProfessionQualificationCredentialStatusV1(row, input.nowWorldHours as number) === 'active');
          if (active.length === 0) blocked.push('REQUIRED_PROFESSION_QUALIFICATION_NOT_HELD:' + qualificationId);
          else if (active.length > 1) blocked.push('REQUIRED_PROFESSION_QUALIFICATION_NOT_UNIQUE:' + qualificationId);
        }
      }
    }
  }
  if ((owner.entryRequirements?.prerequisiteProfessionDefinitionIds || []).length) {
    unknown.push('PREREQUISITE_PROFESSION_CAREER_HISTORY_NOT_MATERIALIZED');
  }
  if (profile.requiredCourseIds.length) unknown.push('COURSE_COMPLETION_EVIDENCE_NOT_MATERIALIZED');
  if (profile.requiredBookIds.length) unknown.push('BOOK_STUDY_OR_POSSESSION_EVIDENCE_NOT_MATERIALIZED');
  if (profile.requiredToolIds.length) {
    if (!input.professionToolLibrary || !input.professionToolItemBindingState
      || !Array.isArray(input.ownedItems) || !Array.isArray(input.allItems)) {
      unknown.push('TOOL_POSSESSION_EVIDENCE_NOT_MATERIALIZED');
    } else {
      try {
        const toolEvidence = resolveProfessionToolEnrollmentEvidenceV1({
          state: input.professionToolItemBindingState,
          toolLibrary: input.professionToolLibrary,
          professionLibrary: input.professionDefinitionLibrary!,
          requiredToolIds: profile.requiredToolIds,
          ownedItems: input.ownedItems,
          allItems: input.allItems,
        });
        if (toolEvidence.status === 'UNKNOWN') {
          unknown.push('TOOL_POSSESSION_EVIDENCE_UNKNOWN:' + toolEvidence.reasons.join('|'));
        } else if (toolEvidence.status === 'CONFLICT') {
          unknown.push('TOOL_POSSESSION_EVIDENCE_CONFLICT:' + toolEvidence.reasons.join('|'));
        } else {
          for (const toolId of profile.requiredToolIds) {
            if (!toolEvidence.ownedToolIds.includes(toolId)) blocked.push('REQUIRED_TOOL_NOT_OWNED:' + toolId);
          }
        }
      } catch (error) {
        unknown.push('TOOL_POSSESSION_EVIDENCE_UNAVAILABLE:' + (error instanceof Error ? error.message : String(error)));
      }
    }
  }
  if (profile.requiredFacilityIds.length) unknown.push('FACILITY_ACCESS_EVIDENCE_NOT_MATERIALIZED');

  // Include prerequisite skill nodes so a higher node cannot bypass its profession-tree dependency chain.
  const nodeById = new Map(owner.skillTree.nodes.map(node => [node.nodeId, node]));
  const requiredNodes = new Map<string, number>();
  const visitNode = (id: string, minimum: number, visiting = new Set<string>()) => {
    const node = nodeById.get(id);
    if (!node) { blocked.push('PROFESSION_SKILL_NODE_INVALID:' + id); return; }
    if (visiting.has(id)) { blocked.push('PROFESSION_SKILL_NODE_CYCLE:' + id); return; }
    requiredNodes.set(id, Math.max(requiredNodes.get(id) || 0, minimum, node.minimumSkillTier));
    const next = new Set(visiting); next.add(id);
    for (const prerequisite of node.prerequisiteNodeIds || []) {
      visitNode(prerequisite, nodeById.get(prerequisite)?.minimumSkillTier || 1, next);
    }
  };
  for (const id of owner.entryRequirements?.requiredSkillNodeIds || []) {
    visitNode(id, nodeById.get(id)?.minimumSkillTier || 1);
  }
  for (const requirement of profile.skillRequirements) {
    if (requirement.required) visitNode(requirement.skillNodeId, requirement.minimumSkillTier);
  }
  const cultivationTier = character.combatStats?.cultivationLevel?.tier ?? -1;
  for (const [id, minimumTier] of requiredNodes) {
    const node = nodeById.get(id); if (!node) continue;
    const candidates = character.skills.filter((skill: any) => node.abilityDefinitionId
      ? skill?.id === node.abilityDefinitionId
      : skill?.category === node.skillCategory && skill?.subCategory === node.skillSubCategory);
    const satisfied = candidates.some((skill: any) => validateProfessionRoleSkill({
      skill, minimumTier, requiredCategory: node.skillCategory, requiredSubCategory: node.skillSubCategory,
      characterCultivationTier: cultivationTier,
    }).ok);
    if (!satisfied) blocked.push('REQUIRED_SKILL_NODE_NOT_SATISFIED:' + id);
  }
  const bound = { ...base, professionDefinitionId: profile.professionDefinitionId,
    professionDefinitionVersion: profile.professionDefinitionVersion };
  if (blocked.length) return { ...bound, status: 'BLOCKED', reasons: unique(blocked) };
  if (unknown.length) return { ...bound, status: 'UNKNOWN', reasons: unique(unknown) };
  return { ...bound, status: 'ELIGIBLE', reasons: [] };
}
