import { assertWorldTextAllowed } from './worldContentPolicy';
import {
  MAX_TECHNIQUE_DEFINITION_BATCH_SIZE,
  type CreateTechniqueDefinitionInput,
  type TechniqueDefinitionSource,
} from './techniqueLibraryRules';

export type TechniqueDefinitionBulkCreateInput =
  Omit<CreateTechniqueDefinitionInput, 'definitionId'> & { definitionId?: string };

export type TechniqueDefinitionCompletionMode = 'story' | 'erotic';

export interface TechniqueDefinitionSuggestionSeed {
  index: number;
  category: string;
  subCategory: string;
  effectKind?: string;
  effectMode?: string;
  femaleOnly: boolean;
  dualCultivation: boolean;
  /** Text-generation route only; never persisted as a game rule or AI-authored field. */
  completionMode?: TechniqueDefinitionCompletionMode;
  name?: string;
  description?: string;
  /** Text-only approved examples used as diversity hints; never authority for numeric or eligibility rules. */
  referenceExamples?: readonly { name: string; description: string }[];
}

export interface TechniqueDefinitionTextSuggestion {
  index: number;
  name: string;
  description: string;
}

export interface TechniqueDefinitionBatchImportOptions {
  nowWorldHours: number;
  source: Extract<TechniqueDefinitionSource, 'manual' | 'ai-assisted'>;
}

const ALLOWED_IMPORT_FIELDS = new Set([
  'definitionId', 'name', 'description', 'category', 'subCategory',
  'potentialTier', 'qualityTier', 'effectKind', 'effectMode', 'effectScope',
  'femaleOnly', 'dualCultivation', 'femaleNpcOnly',
  'minimumCultivationTier', 'minimumEnlightenmentTier', 'minimumAptitudeTier',
  'elementalAffinity', 'requiredProfessionCategory', 'minimumProfessionTier',
  'damageMode', 'combatChannel', 'physicalRatio', 'energyRatio',
]);

const REQUIRED_STRING_FIELDS = ['name', 'description', 'category', 'subCategory'] as const;
const OPTIONAL_STRING_FIELDS = [
  'definitionId', 'effectKind', 'effectMode', 'effectScope',
  'requiredProfessionCategory', 'damageMode', 'combatChannel',
] as const;
const REQUIRED_NUMBER_FIELDS = ['potentialTier', 'qualityTier'] as const;
const OPTIONAL_NUMBER_FIELDS = [
  'minimumCultivationTier', 'minimumEnlightenmentTier', 'minimumAptitudeTier',
  'minimumProfessionTier', 'physicalRatio', 'energyRatio',
] as const;
const BOOLEAN_FIELDS = ['femaleOnly', 'dualCultivation', 'femaleNpcOnly'] as const;

export function isEroticTechniqueDefinitionSuggestionEligible(input: { category: string; subCategory: string; effectKind?: string; femaleOnly?: boolean }): boolean {
  if (input.femaleOnly !== true) return false;
  return (input.category === 'technique' && input.subCategory === '主修心法')
    || (input.category === 'technique' && input.subCategory === '辅助功法' && input.effectKind === 'dualCultivation')
    || (input.category === 'secret_art' && input.subCategory === '双修');
}
export function assertTechniqueDefinitionSuggestionSeeds(seeds: readonly TechniqueDefinitionSuggestionSeed[]): void {
  if (!Array.isArray(seeds) || seeds.length < 1 || seeds.length > 20) throw new Error('TECHNIQUE_LIBRARY_AI_SUGGESTION_BATCH_SIZE_INVALID');
  for (let index = 0; index < seeds.length; index += 1) {
    const seed = seeds[index], mode = seed.completionMode ?? 'story';
    if (mode !== 'story' && mode !== 'erotic') throw new Error('TECHNIQUE_AI_COMPLETION_MODE_INVALID:' + index);
    const requiresDualMarker = (seed.category === 'technique' && seed.subCategory === '辅助功法')
      || (seed.category === 'secret_art' && seed.subCategory === '双修');
    if (mode === 'erotic' && (!isEroticTechniqueDefinitionSuggestionEligible(seed)
      || (requiresDualMarker && seed.dualCultivation !== true))) {
      throw new Error('TECHNIQUE_AI_EROTIC_COMPLETION_NOT_ALLOWED:' + index);
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function assertStringField(
  row: Record<string, unknown>, key: string, required: boolean, index: number,
): void {
  const value = row[key];
  if (value === undefined && !required) return;
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`TECHNIQUE_LIBRARY_IMPORT_ITEM_INVALID:${index}:FIELD_${key.toUpperCase()}_INVALID`);
  }
}

function assertNumberField(
  row: Record<string, unknown>, key: string, required: boolean, index: number,
): void {
  const value = row[key];
  if (value === undefined && !required) return;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`TECHNIQUE_LIBRARY_IMPORT_ITEM_INVALID:${index}:FIELD_${key.toUpperCase()}_INVALID`);
  }
}

export function parseTechniqueDefinitionBatchJson(
  json: string,
  options: TechniqueDefinitionBatchImportOptions,
): TechniqueDefinitionBulkCreateInput[] {
  if (typeof json !== 'string' || !json.trim()) {
    throw new Error('TECHNIQUE_LIBRARY_IMPORT_JSON_EMPTY');
  }
  if (!Number.isFinite(options?.nowWorldHours) || options.nowWorldHours < 0
    || options.source !== 'manual' && options.source !== 'ai-assisted') {
    throw new Error('TECHNIQUE_LIBRARY_IMPORT_CONTEXT_INVALID');
  }

  let parsed: unknown;
  try { parsed = JSON.parse(json); }
  catch { throw new Error('TECHNIQUE_LIBRARY_IMPORT_JSON_INVALID'); }
  if (!Array.isArray(parsed) || parsed.length < 1
    || parsed.length > MAX_TECHNIQUE_DEFINITION_BATCH_SIZE) {
    throw new Error('TECHNIQUE_LIBRARY_BATCH_SIZE_INVALID');
  }

  return parsed.map((candidate, index) => {
    if (!isRecord(candidate)) {
      throw new Error(`TECHNIQUE_LIBRARY_IMPORT_ITEM_INVALID:${index}:OBJECT_REQUIRED`);
    }
    const unknownFields = Object.keys(candidate).filter(key => !ALLOWED_IMPORT_FIELDS.has(key));
    if (unknownFields.length) {
      throw new Error(`TECHNIQUE_LIBRARY_IMPORT_ITEM_INVALID:${index}:UNKNOWN_FIELDS:${unknownFields.sort().join(',')}`);
    }
    for (const key of REQUIRED_STRING_FIELDS) {
      const pendingAiText = options.source === 'ai-assisted' && (key === 'name' || key === 'description');
      assertStringField(candidate, key, !pendingAiText, index);
    }
    for (const key of OPTIONAL_STRING_FIELDS) assertStringField(candidate, key, false, index);
    for (const key of REQUIRED_NUMBER_FIELDS) assertNumberField(candidate, key, true, index);
    for (const key of OPTIONAL_NUMBER_FIELDS) assertNumberField(candidate, key, false, index);
    for (const key of BOOLEAN_FIELDS) {
      const value = candidate[key];
      if (value !== undefined && typeof value !== 'boolean') {
        throw new Error(`TECHNIQUE_LIBRARY_IMPORT_ITEM_INVALID:${index}:FIELD_${key.toUpperCase()}_INVALID`);
      }
    }
    if (candidate.elementalAffinity !== undefined
      && (!Array.isArray(candidate.elementalAffinity)
        || candidate.elementalAffinity.some(value => typeof value !== 'string'))) {
      throw new Error(`TECHNIQUE_LIBRARY_IMPORT_ITEM_INVALID:${index}:FIELD_ELEMENTAL_AFFINITY_INVALID`);
    }

    return {
      ...candidate,
      name: typeof candidate.name === 'string' ? candidate.name : '',
      description: typeof candidate.description === 'string' ? candidate.description : '',
      source: options.source,
      createdAtWorldHours: options.nowWorldHours,
      updatedAtWorldHours: options.nowWorldHours,
    } as TechniqueDefinitionBulkCreateInput;
  });
}


/**
 * Enforce exact one-to-one mapping for AI text-only suggestions.
 * Numeric effects, template identity, execution mode and eligibility are never AI-authored.
 */
export function validateTechniqueDefinitionTextSuggestions(
  seeds: readonly TechniqueDefinitionSuggestionSeed[],
  candidates: unknown,
): TechniqueDefinitionTextSuggestion[] {
  if (!Array.isArray(seeds) || seeds.length < 1 || seeds.length > 20
    || !Array.isArray(candidates) || candidates.length !== seeds.length) {
    throw new Error('TECHNIQUE_LIBRARY_AI_SUGGESTION_BATCH_SIZE_INVALID');
  }
  assertTechniqueDefinitionSuggestionSeeds(seeds);
  const byIndex = new Map<number, TechniqueDefinitionTextSuggestion>();
  for (const candidate of candidates) {
    if (!isRecord(candidate)) throw new Error('TECHNIQUE_LIBRARY_AI_SUGGESTION_INVALID');
    if (Object.keys(candidate).some(key => !['index', 'name', 'description'].includes(key))) {
      throw new Error('TECHNIQUE_LIBRARY_AI_SUGGESTION_EXTRA_FIELDS_REJECTED');
    }
    const { index, name, description } = candidate;
    if (!Number.isInteger(index) || Number(index) < 0 || Number(index) >= seeds.length
      || typeof name !== 'string' || !name.trim() || name.length > 100
      || typeof description !== 'string' || !description.trim() || description.length > 2400) {
      throw new Error('TECHNIQUE_LIBRARY_AI_SUGGESTION_INVALID');
    }
    if (byIndex.has(Number(index))) throw new Error('TECHNIQUE_LIBRARY_AI_SUGGESTION_DUPLICATE_INDEX');
    assertWorldTextAllowed(name, 'AI 功法名称候选[' + index + ']');
    assertWorldTextAllowed(description, 'AI 功法说明候选[' + index + ']');
    byIndex.set(Number(index), { index: Number(index), name: name.trim(), description: description.trim() });
  }
  const ordered: TechniqueDefinitionTextSuggestion[] = [];
  for (let index = 0; index < seeds.length; index += 1) {
    const suggestion = byIndex.get(index);
    if (!suggestion) throw new Error('TECHNIQUE_LIBRARY_AI_SUGGESTION_MISSING_INDEX:' + index);
    ordered.push(suggestion);
  }
  return ordered;
}
