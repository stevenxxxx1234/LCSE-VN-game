import type { AbilityRecord } from './abilityCatalog';
import {
  buildTechniqueDefinition,
  type TechniqueDefinitionRecord,
} from './techniqueLibraryRules';
import { TECHNIQUE_EFFECT_KINDS } from './techniqueRules';
import { assertWorldTextAllowed } from './worldContentPolicy';

const TECHNIQUE_CATEGORIES = new Set(['technique', 'spirit_technique', 'secret_art']);
const COMBAT_CHANNELS = new Set([
  'physical', 'elemental_energy', 'pure_energy', 'mental', 'hybrid', 'utility',
]);

export interface InsightTechniqueDefinitionContext {
  ability: AbilityRecord;
  characterId: string;
  learnedAtWorldHours: number;
  definitionId?: string;
  definitionVersion?: number;
  source?: 'insight' | 'book' | 'world';
  createdBy?: string;
}

export interface BookTechniqueDefinitionContext {
  ability: AbilityRecord;
  learnedAtWorldHours: number;
  definitionVersion?: number;
}

/**
 * Materialize the canonical potential/quality template record for a technique
 * created by enlightenment. It deliberately does not replace the learnt
 * AbilityRecord's runtime effectProfile: a high-potential technique still
 * starts at runtime rank one and grows only through the progression rules.
 */
export function buildInsightTechniqueDefinition(
  context: InsightTechniqueDefinitionContext,
): TechniqueDefinitionRecord | null {
  const { ability, characterId, learnedAtWorldHours } = context;
  const definitionId = context.definitionId || `techdef:insight:${characterId}:${ability.id}`;
  const definitionVersion = context.definitionVersion ?? 1;
  const source = context.source ?? 'insight';
  const createdBy = context.createdBy ?? `insight:${characterId}`;
  if (!TECHNIQUE_CATEGORIES.has(ability.category)) return null;
  if (!characterId || !Number.isFinite(learnedAtWorldHours) || learnedAtWorldHours < 0
    || !Number.isInteger(definitionVersion) || definitionVersion < 1) {
    throw new Error('INSIGHT_TECHNIQUE_DEFINITION_CONTEXT_INVALID');
  }
  const potentialTier = ability.potentialTier;
  if (!Number.isInteger(potentialTier) || Number(potentialTier) < 1 || Number(potentialTier) > 12) {
    throw new Error('INSIGHT_TECHNIQUE_POTENTIAL_TIER_INVALID');
  }

  const profile = ability.effectProfile || {};
  const rawEffectKind = profile.techniqueEffectKind;
  const effectKind = typeof rawEffectKind === 'string'
    && (TECHNIQUE_EFFECT_KINDS as readonly string[]).includes(rawEffectKind)
    ? rawEffectKind as typeof TECHNIQUE_EFFECT_KINDS[number]
    : undefined;
  const rawChannel = profile.combatChannel;
  const abilityDamageMode = ability.damageMode;
  let combatChannel = typeof rawChannel === 'string' && COMBAT_CHANNELS.has(rawChannel)
    ? rawChannel
    : undefined;

  // The old AbilityRecord stores a smaller damage-mode vocabulary. Normalize
  // that projection into the canonical channel without changing live combat data.
  if (!combatChannel) {
    if (abilityDamageMode === 'physical') combatChannel = 'physical';
    else if (abilityDamageMode === 'energy') combatChannel = 'pure_energy';
    else if (abilityDamageMode === 'dual') combatChannel = 'hybrid';
    else if (ability.category === 'spirit_technique' && ability.subCategory === '精神攻击') combatChannel = 'mental';
  }
  if (ability.category === 'secret_art' && ability.subCategory === '爆发绝招' && !combatChannel) {
    throw new Error('INSIGHT_TECHNIQUE_ACTIVE_CHANNEL_UNKNOWN');
  }

  const isActiveCombat = ability.category === 'technique' && ability.subCategory === '杀法'
    || ability.category === 'spirit_technique' && ability.subCategory === '精神攻击'
    || ability.category === 'secret_art' && ability.subCategory === '爆发绝招'
      && ability.effectMode === 'active';
  const damageMode = !isActiveCombat || !combatChannel ? undefined
    : combatChannel === 'physical' ? 'physical'
      : combatChannel === 'elemental_energy' || combatChannel === 'pure_energy' ? 'energy'
        : combatChannel === 'mental' ? 'mental'
          : combatChannel === 'hybrid' ? 'hybrid'
            : combatChannel === 'utility' ? 'utility' : undefined;

  const physicalRatio = typeof profile.physicalRatio === 'number'
    && Number.isFinite(profile.physicalRatio) && profile.physicalRatio >= 0 && profile.physicalRatio <= 1
    ? profile.physicalRatio : combatChannel === 'hybrid' ? 0.5 : undefined;
  const energyRatio = typeof profile.energyRatio === 'number'
    && Number.isFinite(profile.energyRatio) && profile.energyRatio >= 0 && profile.energyRatio <= 1
    ? profile.energyRatio : combatChannel === 'hybrid' ? 0.5 : undefined;

  return buildTechniqueDefinition({
    definitionId,
    definitionVersion,
    name: ability.name,
    description: ability.description,
    category: ability.category,
    subCategory: ability.subCategory,
    potentialTier: Number(potentialTier),
    qualityTier: ability.qualityTier,
    effectKind,
    effectMode: ability.effectMode,
    effectScope: ability.effectScope,
    femaleOnly: ability.femaleOnly === true,
    dualCultivation: ability.dualCultivation === true,
    femaleNpcOnly: ability.femaleNpcOnly === true,
    minimumCultivationTier: ability.minimumCultivationTier,
    minimumEnlightenmentTier: ability.minimumEnlightenmentTier,
    minimumAptitudeTier: ability.minimumAptitudeTier,
    requiredProfessionCategory: ability.requiredProfessionCategory,
    minimumProfessionTier: ability.minimumProfessionTier,
    elementalAffinity: ability.elementalAffinity,
    damageMode,
    combatChannel: isActiveCombat ? combatChannel as TechniqueDefinitionRecord['combatChannel'] : undefined,
    physicalRatio: isActiveCombat ? physicalRatio : undefined,
    energyRatio: isActiveCombat ? energyRatio : undefined,
    source,
    createdAtWorldHours: learnedAtWorldHours,
    updatedAtWorldHours: learnedAtWorldHours,
    createdBy,
  });
}

export function buildBookTechniqueDefinition(
  context: BookTechniqueDefinitionContext,
): TechniqueDefinitionRecord | null {
  const abilityKey = `${context.ability.category}:${context.ability.id}`;
  let hash = 14695981039346656037n;
  for (let index = 0; index < abilityKey.length; index += 1) {
    hash ^= BigInt(abilityKey.charCodeAt(index));
    hash = (hash * 1099511628211n) & 0xffffffffffffffffn;
  }
  return buildInsightTechniqueDefinition({
    ability: context.ability,
    characterId: 'canonical-book',
    definitionId: `techdef:book:${hash.toString(16).padStart(16, '0')}`,
    definitionVersion: context.definitionVersion ?? 1,
    source: 'book',
    createdBy: 'book:canonical-ability-catalog',
    learnedAtWorldHours: context.learnedAtWorldHours,
  });
}

/**
 * Link the learned runtime ability to an immutable canonical definition. Keep
 * its runtime effect profile byte-for-byte intact; it may be below potential.
 */
export function linkInsightAbilityToDefinition(
  ability: AbilityRecord,
  definition: TechniqueDefinitionRecord,
): AbilityRecord {
  const mismatches = [
    definition.category !== ability.category ? 'category' : '',
    definition.subCategory !== ability.subCategory ? 'subCategory' : '',
    definition.potentialTier !== ability.potentialTier ? 'potentialTier' : '',
    definition.qualityTier !== ability.qualityTier ? 'qualityTier' : '',
    definition.name !== assertWorldTextAllowed(ability.name, '悟道功法名称') ? 'name' : '',
    definition.description !== assertWorldTextAllowed(ability.description, '悟道功法说明') ? 'description' : '',
  ].filter(Boolean);
  if (mismatches.length) {
    throw new Error(`INSIGHT_TECHNIQUE_DEFINITION_SNAPSHOT_MISMATCH:${mismatches.join(',')}`);
  }
  return {
    ...ability,
    name: definition.name,
    description: definition.description,
    definitionId: definition.definitionId,
    definitionVersion: definition.definitionVersion,
    templateId: definition.templateId,
    templateVersion: definition.templateVersion,
    effectMode: definition.effectMode,
    effectScope: definition.effectScope,
    femaleOnly: definition.femaleOnly,
    dualCultivation: definition.dualCultivation,
    femaleNpcOnly: definition.femaleNpcOnly,
    techniqueModeOrigin: 'explicit-template',
  };
}

/** Shared alias for non-insight acquisition paths. */
export const linkTechniqueAbilityToDefinition = linkInsightAbilityToDefinition;
