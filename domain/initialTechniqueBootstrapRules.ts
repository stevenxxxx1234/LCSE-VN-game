import type { Character } from '../types';
import { normalizeAbilityList, type AbilityRecord } from './abilityCatalog';
import { canonicalizeGeneratedNpcTechniqueReferences } from './generatedNpcTechniqueRules';
import { isFemaleGenderLabel } from './genderRules';
import {
  buildInsightTechniqueDefinition,
  linkTechniqueAbilityToDefinition,
} from './techniqueInsightDefinitionRules';
import type { TechniqueDefinitionRecord } from './techniqueLibraryRules';
import { isTechniqueProgressionCategory } from './techniqueProgressionRules';

export interface InitialProtagonistTechniqueBootstrapResult {
  protagonist: Character;
  definitions: TechniqueDefinitionRecord[];
}

function safeDefinitionIdPart(value: string): string {
  const normalized = value.replace(/[^a-zA-Z0-9:_-]/g, '_').slice(0, 96);
  return normalized || 'skill';
}

/**
 * Materialize the AI-produced opening protagonist's technique candidates into
 * the one authoritative world technique library. AI text/category/potential
 * candidates are retained, while runtime progress and numeric effect payloads
 * are rebuilt from the registered deterministic template. This is an opening
 * world bootstrap, not a second acquisition or progression engine.
 */
export function buildInitialProtagonistTechniqueBootstrap(
  protagonist: Character,
  worldTimeHours: number,
): InitialProtagonistTechniqueBootstrapResult {
  if (!protagonist || typeof protagonist !== 'object' || typeof protagonist.name !== 'string'
    || !protagonist.name.trim() || typeof protagonist.gender !== 'string'
    || !Number.isFinite(worldTimeHours) || worldTimeHours < 0) {
    throw new Error('INITIAL_PROTAGONIST_TECHNIQUE_CONTEXT_INVALID');
  }
  const rawSkills = Array.isArray(protagonist.skills) ? protagonist.skills as unknown[] : [];
  const preparedRaw: Array<Record<string, unknown> & { id: string }> = rawSkills.map((value, index) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`INITIAL_PROTAGONIST_SKILL_ROW_INVALID:${index}`);
    }
    const row = value as Record<string, unknown>;
    const id = typeof row.id === 'string' && row.id.trim()
      ? row.id.trim() : `initial-skill-${index + 1}`;
    return { ...row, id };
  });
  const seenIds = new Set<string>();
  for (const row of preparedRaw) {
    const id = String(row.id);
    if (seenIds.has(id)) throw new Error(`INITIAL_PROTAGONIST_SKILL_ID_DUPLICATE:${id}`);
    seenIds.add(id);
    if (row.definitionId !== undefined || row.definitionVersion !== undefined) {
      throw new Error(`INITIAL_PROTAGONIST_SKILL_MUST_NOT_SUPPLY_LIBRARY_REFERENCE:${id}`);
    }
  }
  const normalized = normalizeAbilityList(preparedRaw, worldTimeHours);
  if (normalized.length !== preparedRaw.length) {
    throw new Error('INITIAL_PROTAGONIST_SKILL_NORMALIZATION_DROPPED_ROW');
  }
  const rawById = new Map<string, Record<string, unknown> & { id: string }>(preparedRaw.map(row => [String(row.id), row]));
  const definitions: TechniqueDefinitionRecord[] = [];
  const linkedSkills: AbilityRecord[] = normalized.map((ability, index) => {
    const raw: Record<string, unknown> = rawById.get(ability.id) || {};
    if (!isTechniqueProgressionCategory(ability.category)) return ability;
    if (ability.techniqueMetadataInvalid === true) {
      throw new Error(`INITIAL_PROTAGONIST_TECHNIQUE_METADATA_INVALID:${ability.id}`);
    }
    const requiresExplicitDamageMode = (ability.category === 'technique' && ability.subCategory === '杀法')
      || (ability.category === 'secret_art' && ability.subCategory === '爆发绝招');
    const hasExplicitDamageMode = ['physical', 'energy', 'dual'].includes(String(ability.damageMode))
      || typeof ability.effectProfile.combatChannel === 'string';
    if (requiresExplicitDamageMode && !hasExplicitDamageMode) {
      throw new Error(`INITIAL_PROTAGONIST_ACTIVE_TECHNIQUE_CHANNEL_REQUIRED:${ability.id}`);
    }
    const rawPotential = raw.potentialTier ?? raw.tier ?? ability.tier;
    const potentialTier = Number.isInteger(rawPotential) ? Number(rawPotential) : ability.tier;
    if (!Number.isInteger(potentialTier) || potentialTier < 1 || potentialTier > 12) {
      throw new Error(`INITIAL_PROTAGONIST_TECHNIQUE_POTENTIAL_INVALID:${ability.id}`);
    }
    const seed: AbilityRecord = {
      ...ability,
      tier: 1,
      subTier: 1,
      proficiency: 0,
      currentEP: 0,
      uses: 0,
      creditedUseCount: 0,
      masteryRealm: 1,
      progressionModelVersion: 2,
      potentialTier,
      cooldownHours: 0,
      resourceCost: 1,
      prerequisiteAbilityIds: [],
      taughtByCharacterId: undefined,
      sourceFactionId: undefined,
      source: '初始',
      learnedAtHours: worldTimeHours,
      lastUsedAtHours: undefined,
      sourceBookIds: [],
      learningSources: [],
    };
    const definitionId = `techdef:initial:${index + 1}:${safeDefinitionIdPart(ability.id)}`;
    const definition = buildInsightTechniqueDefinition({
      ability: seed,
      characterId: `initial-protagonist:${protagonist.name}`,
      definitionId,
      definitionVersion: 1,
      source: 'world',
      createdBy: 'world.initialize:protagonist',
      learnedAtWorldHours: worldTimeHours,
    });
    if (!definition) throw new Error(`INITIAL_PROTAGONIST_TECHNIQUE_TEMPLATE_UNSUPPORTED:${ability.id}`);
    if (definition.dualCultivation || definition.femaleNpcOnly || definition.effectScope === 'dual_scene') {
      throw new Error(`INITIAL_PROTAGONIST_FEMALE_NPC_ONLY_TECHNIQUE_FORBIDDEN:${ability.id}`);
    }
    if (definition.femaleOnly && !isFemaleGenderLabel(protagonist.gender)) {
      throw new Error(`INITIAL_PROTAGONIST_FEMALE_ONLY_TECHNIQUE_FORBIDDEN:${ability.id}`);
    }
    definitions.push(definition);
    return linkTechniqueAbilityToDefinition(seed, definition);
  });
  const canonicalized = canonicalizeGeneratedNpcTechniqueReferences(
    [{ ...protagonist, skills: linkedSkills }], definitions,
  );
  if (canonicalized.errors.length || canonicalized.npcs.length !== 1) {
    throw new Error(`INITIAL_PROTAGONIST_TECHNIQUE_CANONICALIZATION_FAILED:${canonicalized.errors.join('|') || 'invalid result'}`);
  }
  return {
    protagonist: canonicalized.npcs[0],
    definitions,
  };
}
