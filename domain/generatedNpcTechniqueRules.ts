import type { Character } from '../types';
import { normalizeAbilityList, type AbilityRecord } from './abilityCatalog';
import { isTechniqueProgressionCategory } from './techniqueProgressionRules';
import {
  resolveAndValidateTechniqueAbilityReference,
  type TechniqueDefinitionRecord,
} from './techniqueLibraryRules';

/**
 * AI world-simulation NPCs are new authoritative identities, not a legacy-save
 * migration surface. Any technique they arrive with must point to one exact
 * immutable world-library definition. The definition, not AI-authored numeric
 * fields, supplies the authoritative ability snapshot.
 *
 * Non-technique skills retain their existing compatibility behavior. This
 * guard deliberately does not create definitions or infer numeric effects; it
 * hydrates them from the selected immutable definition.
 */
export interface GeneratedNpcTechniqueCanonicalizationResult {
  npcs: Character[];
  errors: string[];
}

function canonicalizeTechniqueAbility(
  ability: AbilityRecord,
  definitions: readonly TechniqueDefinitionRecord[],
): AbilityRecord {
  const matches = definitions.filter(row =>
    row.definitionId === (ability as AbilityRecord & { definitionId?: string }).definitionId
    && row.definitionVersion === (ability as AbilityRecord & { definitionVersion?: number }).definitionVersion);
  if (matches.length !== 1) throw new Error('TECHNIQUE_ABILITY_REFERENCE_NOT_FOUND_OR_AMBIGUOUS');
  const definition = matches[0];
  const canonical: AbilityRecord = {
    ...ability,
    name: definition.name,
    description: definition.description,
    category: definition.category as AbilityRecord['category'],
    subCategory: definition.subCategory,
    potentialTier: definition.potentialTier,
    qualityTier: definition.qualityTier,
    templateId: definition.templateId,
    templateVersion: definition.templateVersion,
    effectMode: definition.effectMode,
    effectScope: definition.effectScope,
    techniqueEffectKind: definition.techniqueEffectKind,
    femaleOnly: definition.femaleOnly,
    dualCultivation: definition.dualCultivation,
    femaleNpcOnly: definition.femaleNpcOnly,
    minimumCultivationTier: definition.minimumCultivationTier,
    minimumEnlightenmentTier: definition.minimumEnlightenmentTier,
    minimumAptitudeTier: definition.minimumAptitudeTier ?? 1,
    requiredProfessionCategory: definition.requiredProfessionCategory as AbilityRecord['requiredProfessionCategory'],
    minimumProfessionTier: definition.minimumProfessionTier,
    elementalAffinity: (definition.elementalAffinity || []) as AbilityRecord['elementalAffinity'],
    damageMode: definition.damageMode as AbilityRecord['damageMode'],
    effectProfile: definition.effectProfile,
    definitionId: definition.definitionId,
    definitionVersion: definition.definitionVersion,
    progressionModelVersion: 2,
    techniqueModeOrigin: 'explicit-template',
  };
  if (!resolveAndValidateTechniqueAbilityReference(definitions, canonical)) {
    throw new Error('TECHNIQUE_ABILITY_DEFINITION_REFERENCE_REQUIRED');
  }
  return canonical;
}

/**
 * Normalize AI skill rows exactly as CharacterStore does, then bind every
 * technique instance to its immutable library definition. AI may choose an
 * existing definition, but it never authors the definition's numeric payload.
 */
export function canonicalizeGeneratedNpcTechniqueReferences(
  npcs: readonly Character[],
  definitions: readonly TechniqueDefinitionRecord[],
  options: { requireReferences?: boolean } = {},
): GeneratedNpcTechniqueCanonicalizationResult {
  if (!Array.isArray(npcs) || !Array.isArray(definitions)) {
    return { npcs: [...(Array.isArray(npcs) ? npcs : [])], errors: ['SIMULATION_NPC_TECHNIQUE_INPUT_INVALID'] };
  }
  const errors: string[] = [];
  const canonicalNpcs = npcs.map((npc, npcIndex) => {
    if (!npc || typeof npc !== 'object') {
      errors.push(`SIMULATION_NPC_INVALID:${npcIndex}`);
      return npc;
    }
    // Match CharacterStore's existing normalization contract: absent or
    // malformed legacy skill containers normalize to an empty list.
    const rawSkills: unknown[] = Array.isArray(npc.skills) ? npc.skills as unknown[] : [];
    const skills = normalizeAbilityList(rawSkills, 0);
    const rawById = new Map<string, Record<string, unknown>>();
    for (const value of rawSkills) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      const row = value as Record<string, unknown>;
      if (typeof row.id === 'string') rawById.set(row.id, row);
    }
    const canonicalSkills = skills.flatMap((ability, skillIndex) => {
      const raw = rawById.get(ability.id) || {};
      const hasReference = raw.definitionId !== undefined || raw.definitionVersion !== undefined;
      if (!isTechniqueProgressionCategory(ability.category)) {
        if (hasReference) {
          errors.push(`SIMULATION_NPC_NON_TECHNIQUE_HAS_DEFINITION_REFERENCE:${npcIndex}:${skillIndex}`);
        }
        return [ability];
      }
      if (!hasReference) {
        if (options.requireReferences === false) return [ability]; // legacy snapshot skills remain readable.
        errors.push(`SIMULATION_NPC_TECHNIQUE_DEFINITION_REQUIRED:${npcIndex}:${skillIndex}`);
        return [ability];
      }
      if (typeof raw.definitionId !== 'string' || !raw.definitionId.trim()
        || typeof raw.definitionVersion !== 'number' || !Number.isSafeInteger(raw.definitionVersion) || raw.definitionVersion < 1) {
        errors.push(`SIMULATION_NPC_TECHNIQUE_DEFINITION_REQUIRED:${npcIndex}:${skillIndex}`);
        return [ability];
      }
      try {
        return [canonicalizeTechniqueAbility({
          ...ability,
          definitionId: raw.definitionId,
          definitionVersion: Number(raw.definitionVersion),
        } as AbilityRecord, definitions)];
      } catch (error) {
        errors.push(`SIMULATION_NPC_TECHNIQUE_REFERENCE_INVALID:${npcIndex}:${skillIndex}:${error instanceof Error ? error.message : String(error)}`);
        return [ability];
      }
    });
    return { ...npc, skills: canonicalSkills };
  });
  return { npcs: canonicalNpcs, errors };
}

/** Error-only adapter retained for concise domain tests and callers. */
export function validateGeneratedNpcTechniqueReferences(
  npcs: readonly Character[],
  definitions: readonly TechniqueDefinitionRecord[],
): string[] {
  return canonicalizeGeneratedNpcTechniqueReferences(npcs, definitions).errors;
}
