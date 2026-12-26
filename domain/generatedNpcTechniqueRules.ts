import type { Character } from '../types';
import { normalizeAbilityList } from './abilityCatalog';
import { isTechniqueProgressionCategory } from './techniqueProgressionRules';
import {
  resolveAndValidateTechniqueAbilityReference,
  type TechniqueDefinitionRecord,
} from './techniqueLibraryRules';

/**
 * AI world-simulation NPCs are new authoritative identities, not a legacy-save
 * migration surface. Any technique they arrive with must point to one exact
 * immutable world-library definition whose complete payload matches.
 *
 * Non-technique skills retain their existing compatibility behavior. This
 * guard deliberately does not create definitions or infer numeric effects.
 */
export function validateGeneratedNpcTechniqueReferences(
  npcs: readonly Character[],
  definitions: readonly TechniqueDefinitionRecord[],
): string[] {
  if (!Array.isArray(npcs) || !Array.isArray(definitions)) {
    return ['SIMULATION_NPC_TECHNIQUE_INPUT_INVALID'];
  }
  const errors: string[] = [];
  npcs.forEach((npc, npcIndex) => {
    if (!npc || typeof npc !== 'object') {
      errors.push(`SIMULATION_NPC_INVALID:${npcIndex}`);
      return;
    }
    // Use the exact CharacterStore normalizer so legacy SkillType-only rows
    // cannot evade this gate by omitting their canonical category field.
    const rawSkills = Array.isArray(npc.skills) ? npc.skills : [];
    const skills = normalizeAbilityList(rawSkills, 0);
    skills.forEach((candidate, skillIndex) => {
      if (!isTechniqueProgressionCategory(candidate.category)) return;
      try {
        const definition = resolveAndValidateTechniqueAbilityReference(definitions, candidate);
        if (!definition) {
          errors.push(`SIMULATION_NPC_TECHNIQUE_DEFINITION_REQUIRED:${npcIndex}:${skillIndex}`);
        }
      } catch (error) {
        errors.push(`SIMULATION_NPC_TECHNIQUE_REFERENCE_INVALID:${npcIndex}:${skillIndex}:${error instanceof Error ? error.message : String(error)}`);
      }
    });
  });
  return errors;
}
