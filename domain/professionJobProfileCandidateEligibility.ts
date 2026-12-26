import type { Character } from '../types';
import type { FactionJobOpening } from './v215ModelExtensions';
import type { ProfessionDefinitionLibraryStateV1 } from './professionDefinitionLibrary';
import type { ProfessionJobProfileLibraryStateV1 } from './professionJobProfileLibrary';
import { resolveProfessionDefinitionSnapshotForJobProfileV1 } from './professionJobProfileRules';
import { inspectProfessionJobProfileVacancyBindingV1 } from './professionJobProfileVacancyBinding';
import { validateProfessionRoleSkill } from './professionRules';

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
function genderMatches(gender: string, required: 'female-only' | 'male-only'): boolean {
  return required === 'female-only' ? /女|female|woman/iu.test(gender) : /男|^male$|^man$/iu.test(gender.trim());
}

/** Read-only candidate gate for an exact Job Profile vacancy binding; legacy openings retain their prior path. */
export function inspectProfessionJobProfileCandidateEligibilityV1(input: {
  character: Character | undefined;
  opening: FactionJobOpening | undefined;
  professionJobProfileLibrary?: ProfessionJobProfileLibraryStateV1;
  professionDefinitionLibrary?: ProfessionDefinitionLibraryStateV1;
}): ProfessionJobProfileCandidateEligibilityV1 {
  const opening = input?.opening;
  const openingId = typeof opening?.id === 'string' && opening.id.trim() ? opening.id : '*';
  if (!opening || (opening.professionJobProfileId === undefined && opening.professionJobProfileVersion === undefined)) {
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
  // Profession career grade is independent of Ability skill tier and existing employment contract tier.
  if (profile.minimumCareerGrade > 1) unknown.push('CAREER_GRADE_EVIDENCE_NOT_MATERIALIZED');
  if ((owner.entryRequirements?.requiredQualificationIds || []).length
    || (owner.entryRequirements?.prerequisiteProfessionDefinitionIds || []).length
    || profile.requiredQualificationIds.length) unknown.push('QUALIFICATION_OR_CAREER_HISTORY_EVIDENCE_NOT_MATERIALIZED');
  if (profile.requiredCourseIds.length) unknown.push('COURSE_COMPLETION_EVIDENCE_NOT_MATERIALIZED');
  if (profile.requiredBookIds.length) unknown.push('BOOK_STUDY_OR_POSSESSION_EVIDENCE_NOT_MATERIALIZED');
  if (profile.requiredToolIds.length) unknown.push('TOOL_POSSESSION_EVIDENCE_NOT_MATERIALIZED');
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
