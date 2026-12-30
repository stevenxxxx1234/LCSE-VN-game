import type { Character, Country, Faction, Skill } from '../types';
import '../domain/v215ModelExtensions';
import type { FactionJobOpening } from './v215ModelExtensions';
import { calculateOneMonthPayrollCommitment, validateFactionJobOpening, validateProfessionRoleSkill } from './professionRules';
import type { ProfessionDefinitionLibraryStateV1 } from './professionDefinitionLibrary';
import type { Item } from '../types';
import type { ProfessionToolLibraryStateV1 } from './professionToolCatalog';
import type { ProfessionToolItemBindingStateV1 } from './professionToolItemBindingRules';
import type { ProfessionJobProfileLibraryStateV1 } from './professionJobProfileLibrary';
import { inspectProfessionJobProfileCandidateEligibilityV1 } from './professionJobProfileCandidateEligibility';

export interface NpcJobOpeningCandidate {
  factionId: string;
  factionName: string;
  factionTier: number;
  openingId: string;
  title: string;
  description: string;
  annualSalary: number;
  positionTier: number;
  skillId: string;
  skillTier: number;
  requiredSkillCategory: string;
  requiredSkillSubCategory: string;
}

export interface NpcJobSearchResult {
  verdict: 'ELIGIBLE' | 'NO_MATCH' | 'UNKNOWN';
  candidates: NpcJobOpeningCandidate[];
  rejectedCount: number;
  reason?: string;
}

function activeEmployment(character: Character): boolean {
  return (character.professions || []).some(row => row.contractStatus !== 'terminated');
}

function compareText(a: string, b: string): number { return a.localeCompare(b); }

/**
 * Deterministic, read-only job discovery. It evaluates the same opening and skill
 * constraints used by professionalService.hireCharacterToFaction; it never
 * creates an application, changes membership, reserves a vacancy, or hires.
 */
export function discoverNpcJobOpeningCandidates(input: {
  character: Character | undefined;
  countries: readonly Country[] | undefined;
  characters: readonly Character[] | undefined;
  professionJobProfileLibrary?: ProfessionJobProfileLibraryStateV1;
  professionDefinitionLibrary?: ProfessionDefinitionLibraryStateV1;
  professionToolLibrary?: ProfessionToolLibraryStateV1;
  professionToolItemBindingState?: ProfessionToolItemBindingStateV1;
  ownedItems?: readonly Item[];
  allItems?: readonly Item[];
  nowWorldHours?: number;
  protagonistCharacterId?: string | null;
}): NpcJobSearchResult {
  const character = input.character;
  if (!character || !character.characterId || !Array.isArray(character.skills)
    || !Array.isArray(input.countries) || !Array.isArray(input.characters)) {
    return { verdict: 'UNKNOWN', candidates: [], rejectedCount: 0, reason: 'NPC_JOB_SEARCH_SOURCE_UNKNOWN' };
  }
  if (character.lifeStatus !== 'alive' || activeEmployment(character)) {
    return { verdict: 'NO_MATCH', candidates: [], rejectedCount: 0,
      reason: character.lifeStatus !== 'alive' ? 'NPC_JOB_SEARCH_ACTOR_NOT_ALIVE' : 'NPC_ALREADY_EMPLOYED' };
  }

  const factionRows = input.countries.flatMap((country: Country) => [
    ...(country.factions || []).map((faction: Faction) => ({ faction, countryId: country.id, cityId: undefined as string | undefined })),
    ...(country.cities || []).flatMap((city: Country['cities'][number]) =>
      (city.factions || []).map((faction: Faction) => ({ faction, countryId: country.id, cityId: city.id }))),
  ]);
  const factionIdCounts = new Map<string, number>();
  for (const row of factionRows) factionIdCounts.set(row.faction.id, (factionIdCounts.get(row.faction.id) || 0) + 1);
  const candidates: NpcJobOpeningCandidate[] = [];
  let rejectedCount = 0;
  let unknownProfileCount = 0;

  for (const row of factionRows) {
    const faction = row.faction as Faction;
    if (!faction || typeof faction.id !== 'string' || !faction.id.trim()
      || factionIdCounts.get(faction.id) !== 1) {
      rejectedCount += Array.isArray((faction as any)?.jobOpenings) ? (faction as any).jobOpenings.length : 1;
      continue;
    }
    const openings = faction.jobOpenings || [];
    const openingCounts = new Map<string, number>();
    for (const opening of openings) openingCounts.set(opening.id, (openingCounts.get(opening.id) || 0) + 1);
    for (const opening of openings) {
      if (!opening || openingCounts.get(opening.id) !== 1 || validateFactionJobOpening(opening).length
        || !opening.active || opening.openingsRemaining <= 0
        || !Number.isSafeInteger(faction.tier) || faction.tier < opening.positionTier) {
        rejectedCount += 1;
        continue;
      }
      const eligibility = inspectProfessionJobProfileCandidateEligibilityV1({
        character, opening,
        professionJobProfileLibrary: input.professionJobProfileLibrary,
        professionDefinitionLibrary: input.professionDefinitionLibrary,
        professionToolLibrary: input.professionToolLibrary,
        professionToolItemBindingState: input.professionToolItemBindingState,
        ownedItems: input.ownedItems,
        allItems: input.allItems,
        nowWorldHours: input.nowWorldHours,
        allCharacters: input.characters,
        protagonistCharacterId: input.protagonistCharacterId,
      });
      if (eligibility.status === 'BLOCKED' || eligibility.status === 'UNKNOWN') {
        rejectedCount += 1;
        if (eligibility.status === 'UNKNOWN') unknownProfileCount += 1;
        continue;
      }
      let payrollCommitment: number;
      try { payrollCommitment = calculateOneMonthPayrollCommitment(input.characters, faction.id, opening.annualSalary); }
      catch { rejectedCount += 1; continue; }
      const employerBalance = faction.assets?.currency ?? 0;
      if (!Number.isSafeInteger(employerBalance) || employerBalance < payrollCommitment) {
        rejectedCount += 1;
        continue;
      }
      const qualifyingSkills = (character.skills as Skill[]).filter(skill => {
        const result = validateProfessionRoleSkill({ skill: skill as any, minimumTier: opening.positionTier,
          requiredCategory: opening.requiredSkillCategory, requiredSubCategory: opening.requiredSkillSubCategory,
          characterCultivationTier: character.combatStats?.cultivationLevel?.tier ?? -1 });
        return result.ok;
      }).sort((a, b) => b.tier - a.tier || compareText(a.id, b.id));
      const skill = qualifyingSkills[0];
      if (!skill) { rejectedCount += 1; continue; }
      candidates.push({ factionId: faction.id, factionName: faction.name, factionTier: faction.tier,
        openingId: opening.id, title: opening.title, description: opening.description,
        annualSalary: opening.annualSalary, positionTier: opening.positionTier,
        skillId: skill.id, skillTier: skill.tier,
        requiredSkillCategory: opening.requiredSkillCategory,
        requiredSkillSubCategory: opening.requiredSkillSubCategory });
    }
  }

  candidates.sort((a, b) => b.annualSalary - a.annualSalary || b.positionTier - a.positionTier
    || compareText(a.factionId, b.factionId) || compareText(a.openingId, b.openingId));
  return {
    verdict: candidates.length ? 'ELIGIBLE' : unknownProfileCount > 0 ? 'UNKNOWN' : 'NO_MATCH',
    candidates, rejectedCount,
    ...(candidates.length ? {} : {
      reason: unknownProfileCount > 0 ? 'NPC_JOB_SEARCH_PROFILE_EVIDENCE_UNKNOWN' : 'NO_ELIGIBLE_OPENING_FOUND',
    }),
  };
}
