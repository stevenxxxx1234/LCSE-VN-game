import {
  MAX_TECHNIQUE_DEFINITION_BATCH_SIZE,
  type CreateTechniqueDefinitionInput,
  type TechniqueDefinitionSource,
} from './techniqueLibraryRules';

export type TechniqueDefinitionBulkCreateInput =
  Omit<CreateTechniqueDefinitionInput, 'definitionId'> & { definitionId?: string };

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
    for (const key of REQUIRED_STRING_FIELDS) assertStringField(candidate, key, true, index);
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
      source: options.source,
      createdAtWorldHours: options.nowWorldHours,
      updatedAtWorldHours: options.nowWorldHours,
    } as TechniqueDefinitionBulkCreateInput;
  });
}
