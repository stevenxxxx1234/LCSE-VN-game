import { assertWorldTextAllowed } from './worldContentPolicy';
import { ItemCategory, ItemType, type Item } from '../types';
import { ABILITY_CATEGORY_CATALOG } from './abilityCatalog';
import { createTechniqueEffectProfile, validateTechniqueEffectProfile, type TechniqueEffectKind } from './techniqueRules';
import {
  resolveTechniqueDefinitionMetadata,
  validateTechniqueDefinitionMetadata,
  type TechniqueDefinitionMetadata,
  type TechniqueEffectMode,
  type TechniqueEffectScope,
} from './techniqueTemplateRules';

export const TECHNIQUE_LIBRARY_RULESET_V1 = Object.freeze({
  id: 'technique-library-v1',
  version: 1,
  minPotentialTier: 1,
  maxPotentialTier: 12,
  minQualityTier: 1,
  maxQualityTier: 5,
} as const);

export type TechniqueDefinitionStatus = 'active' | 'retired' | 'superseded';
export type TechniqueDefinitionSource = 'manual' | 'ai-assisted' | 'faction' | 'world' | 'insight' | 'book';

export interface TechniqueDefinitionRecord extends TechniqueDefinitionMetadata {
  definitionId: string;
  definitionVersion: number;
  libraryRulesetId: typeof TECHNIQUE_LIBRARY_RULESET_V1.id;
  name: string;
  description: string;
  category: string;
  subCategory: string;
  potentialTier: number;
  qualityTier: number;
  minimumCultivationTier?: number;
  minimumEnlightenmentTier?: number;
  minimumAptitudeTier?: number;
  elementalAffinity?: string[];
  requiredProfessionCategory?: string;
  minimumProfessionTier?: number;
  damageMode?: 'physical' | 'energy' | 'mental' | 'hybrid' | 'utility';
  combatChannel?: 'physical' | 'elemental_energy' | 'pure_energy' | 'mental' | 'hybrid' | 'utility';
  physicalRatio?: number;
  energyRatio?: number;
  techniqueEffectKind?: TechniqueEffectKind;
  effectProfile: Record<string, number | string | boolean>;
  status: TechniqueDefinitionStatus;
  source: TechniqueDefinitionSource;
  createdAtWorldHours: number;
  updatedAtWorldHours: number;
  createdBy?: string;
}

export interface CreateTechniqueDefinitionInput {
  definitionId: string;
  definitionVersion?: number;
  name: string;
  description: string;
  category: string;
  subCategory: string;
  potentialTier: number;
  qualityTier: number;
  effectKind?: TechniqueEffectKind;
  effectMode?: TechniqueEffectMode;
  effectScope?: TechniqueEffectScope;
  femaleOnly?: boolean;
  dualCultivation?: boolean;
  femaleNpcOnly?: boolean;
  minimumCultivationTier?: number;
  minimumEnlightenmentTier?: number;
  minimumAptitudeTier?: number;
  elementalAffinity?: string[];
  requiredProfessionCategory?: string;
  minimumProfessionTier?: number;
  damageMode?: TechniqueDefinitionRecord['damageMode'];
  combatChannel?: TechniqueDefinitionRecord['combatChannel'];
  physicalRatio?: number;
  energyRatio?: number;
  source?: TechniqueDefinitionSource;
  createdAtWorldHours: number;
  updatedAtWorldHours?: number;
  createdBy?: string;
  status?: TechniqueDefinitionStatus;
}

function assertOptionalTier(value: unknown, label: string, max = 12): void {
  if (value === undefined) return;
  if (!Number.isInteger(value) || Number(value) < 1 || Number(value) > max) {
    throw new Error(`TECHNIQUE_LIBRARY_${label.toUpperCase()}_INVALID`);
  }
}

function assertSafeId(value: unknown, code: string): asserts value is string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9:_-]{8,180}$/.test(value)) throw new Error(code);
}

function validateInput(input: CreateTechniqueDefinitionInput): void {
  assertSafeId(input.definitionId, 'TECHNIQUE_DEFINITION_ID_INVALID');
  if (!Number.isSafeInteger(input.definitionVersion ?? 1) || (input.definitionVersion ?? 1) < 1) {
    throw new Error('TECHNIQUE_DEFINITION_VERSION_INVALID');
  }
  if (!Number.isInteger(input.potentialTier) || input.potentialTier < 1 || input.potentialTier > 12) {
    throw new Error('TECHNIQUE_POTENTIAL_TIER_INVALID');
  }
  if (!Number.isInteger(input.qualityTier) || input.qualityTier < 1 || input.qualityTier > 5) {
    throw new Error('TECHNIQUE_QUALITY_TIER_INVALID');
  }
  if (!Number.isFinite(input.createdAtWorldHours) || input.createdAtWorldHours < 0) {
    throw new Error('TECHNIQUE_DEFINITION_TIME_INVALID');
  }
  assertOptionalTier(input.minimumCultivationTier, 'minimum_cultivation');
  assertOptionalTier(input.minimumEnlightenmentTier, 'minimum_enlightenment');
  assertOptionalTier(input.minimumAptitudeTier, 'minimum_aptitude', 5);
  assertOptionalTier(input.minimumProfessionTier, 'minimum_profession');
  if (input.status !== undefined && !['active', 'retired', 'superseded'].includes(input.status)) {
    throw new Error('TECHNIQUE_DEFINITION_STATUS_INVALID');
  }
  if (input.damageMode !== undefined && !['physical', 'energy', 'mental', 'hybrid', 'utility'].includes(input.damageMode)) {
    throw new Error('TECHNIQUE_DAMAGE_MODE_INVALID');
  }
  if (input.elementalAffinity?.some(value => !['金', '木', '水', '火', '土', '风', '雷'].includes(value))) {
    throw new Error('TECHNIQUE_ELEMENTAL_AFFINITY_INVALID');
  }
  const activeCombatTemplate = input.category === 'technique' && input.subCategory === '杀法'
    || input.category === 'spirit_technique' && input.subCategory === '精神攻击'
    || input.category === 'secret_art' && input.subCategory === '爆发绝招' && (input.effectMode ?? 'active') === 'active';
  if (activeCombatTemplate && (!input.damageMode || !input.combatChannel)) {
    throw new Error('TECHNIQUE_ACTIVE_COMBAT_CHANNEL_REQUIRED');
  }
  if (input.category === 'spirit_technique' && input.subCategory === '精神攻击'
    && input.damageMode !== 'mental') {
    throw new Error('TECHNIQUE_SPIRIT_ATTACK_MUST_BE_MENTAL');
  }
  if (input.damageMode === 'physical' && input.combatChannel !== 'physical'
    || input.damageMode === 'mental' && input.combatChannel !== 'mental'
    || input.damageMode === 'hybrid' && input.combatChannel !== 'hybrid'
    || input.damageMode === 'energy' && !['elemental_energy', 'pure_energy'].includes(String(input.combatChannel))
    || input.damageMode === 'utility' && input.combatChannel !== 'utility') {
    throw new Error('TECHNIQUE_DAMAGE_CHANNEL_MISMATCH');
  }
  const activeCombat = (input.category === 'technique' && input.subCategory === '杀法')
    || (input.category === 'spirit_technique' && input.subCategory === '精神攻击')
    || (input.category === 'secret_art' && input.subCategory === '爆发绝招'
      && (input.effectMode ?? 'active') === 'active');
  if (!activeCombat && (input.damageMode !== undefined || input.combatChannel !== undefined
    || input.physicalRatio !== undefined || input.energyRatio !== undefined)) {
    throw new Error('TECHNIQUE_NON_COMBAT_TEMPLATE_HAS_ATTACK_PAYLOAD');
  }
  if (input.physicalRatio !== undefined && (!Number.isFinite(input.physicalRatio) || input.physicalRatio < 0 || input.physicalRatio > 1)) {
    throw new Error('TECHNIQUE_PHYSICAL_RATIO_INVALID');
  }
  if (input.energyRatio !== undefined && (!Number.isFinite(input.energyRatio) || input.energyRatio < 0 || input.energyRatio > 1)) {
    throw new Error('TECHNIQUE_ENERGY_RATIO_INVALID');
  }
  if (input.damageMode === 'hybrid'
    && (typeof input.physicalRatio !== 'number' || typeof input.energyRatio !== 'number'
      || Math.abs(input.physicalRatio + input.energyRatio - 1) > 1e-6)) {
    throw new Error('TECHNIQUE_HYBRID_RATIO_REQUIRED');
  }
  if (!['manual', 'ai-assisted', 'faction', 'world', 'insight', 'book'].includes(input.source ?? 'manual')) {
    throw new Error('TECHNIQUE_DEFINITION_SOURCE_INVALID');
  }
}

export function buildTechniqueDefinition(input: CreateTechniqueDefinitionInput): TechniqueDefinitionRecord {
  validateInput(input);
  const name = assertWorldTextAllowed(String(input.name || ''), '功法名称');
  const description = assertWorldTextAllowed(String(input.description || ''), '功法说明');
  if (!name || !description) throw new Error('TECHNIQUE_DEFINITION_TEXT_REQUIRED');
  const metadata = resolveTechniqueDefinitionMetadata({
    category: input.category,
    subCategory: input.subCategory,
    effectKind: input.effectKind,
    effectMode: input.effectMode,
    effectScope: input.effectScope,
    femaleOnly: input.femaleOnly,
    dualCultivation: input.dualCultivation,
    femaleNpcOnly: input.femaleNpcOnly,
  });
  const effectProfile = createTechniqueEffectProfile({
    category: input.category,
    subCategory: input.subCategory,
    tier: input.potentialTier,
    qualityTier: input.qualityTier,
    techniqueEffectKind: input.effectKind,
    dualCultivation: metadata.dualCultivation,
    combatChannel: input.combatChannel,
    physicalRatio: input.physicalRatio,
    energyRatio: input.energyRatio,
  });
  const effectErrors = validateTechniqueEffectProfile(input.category, input.subCategory, effectProfile);
  if (effectErrors.length) throw new Error(`TECHNIQUE_EFFECT_PROFILE_INVALID:${effectErrors.join('|')}`);
  const modeErrors = validateTechniqueDefinitionMetadata({
    category: input.category, subCategory: input.subCategory,
    effectKind: input.effectKind,
    ...metadata,
  });
  if (modeErrors.length) throw new Error(`TECHNIQUE_TEMPLATE_INVALID:${modeErrors.join('|')}`);
  const record: TechniqueDefinitionRecord = {
    ...metadata,
    definitionId: input.definitionId,
    definitionVersion: input.definitionVersion ?? 1,
    libraryRulesetId: TECHNIQUE_LIBRARY_RULESET_V1.id,
    name,
    description,
    category: input.category,
    subCategory: input.subCategory,
    potentialTier: input.potentialTier,
    qualityTier: input.qualityTier,
    ...(input.minimumCultivationTier !== undefined ? { minimumCultivationTier: input.minimumCultivationTier } : {}),
    ...(input.minimumEnlightenmentTier !== undefined ? { minimumEnlightenmentTier: input.minimumEnlightenmentTier } : {}),
    ...(input.minimumAptitudeTier !== undefined ? { minimumAptitudeTier: input.minimumAptitudeTier } : {}),
    ...(input.elementalAffinity?.length ? { elementalAffinity: [...new Set(input.elementalAffinity)] } : {}),
    ...(input.requiredProfessionCategory ? { requiredProfessionCategory: input.requiredProfessionCategory } : {}),
    ...(input.minimumProfessionTier !== undefined ? { minimumProfessionTier: input.minimumProfessionTier } : {}),
    ...(input.damageMode ? { damageMode: input.damageMode } : {}),
    ...(input.combatChannel ? { combatChannel: input.combatChannel } : {}),
    ...(input.physicalRatio !== undefined ? { physicalRatio: input.physicalRatio } : {}),
    ...(input.energyRatio !== undefined ? { energyRatio: input.energyRatio } : {}),
    ...(input.effectKind ? { techniqueEffectKind: input.effectKind } : {}),
    effectProfile,
    status: input.status ?? 'active',
    source: input.source ?? 'manual',
    createdAtWorldHours: input.createdAtWorldHours,
    updatedAtWorldHours: input.updatedAtWorldHours ?? input.createdAtWorldHours,
    ...(input.createdBy ? { createdBy: input.createdBy } : {}),
  };
  return record;
}

export function validateTechniqueDefinitionRecord(value: unknown): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['功法定义记录必须是对象。'];
  const row = value as Partial<TechniqueDefinitionRecord>;
  const errors: string[] = [];
  if (typeof row.definitionId !== 'string' || !/^[a-zA-Z0-9:_-]{8,180}$/.test(row.definitionId)) errors.push('功法定义 ID 无效。');
  if (!Number.isSafeInteger(row.definitionVersion) || Number(row.definitionVersion) < 1) errors.push('功法定义版本无效。');
  if (row.libraryRulesetId !== TECHNIQUE_LIBRARY_RULESET_V1.id) errors.push('功法库规则版本无效。');
  let rebuilt: TechniqueDefinitionRecord | undefined;
  try {
    rebuilt = buildTechniqueDefinition({
      definitionId: row.definitionId || '',
      definitionVersion: row.definitionVersion || 0,
      name: row.name || '',
      description: row.description || '',
      category: row.category || '',
      subCategory: row.subCategory || '',
      potentialTier: row.potentialTier || 0,
      qualityTier: row.qualityTier || 0,
      effectKind: row.techniqueEffectKind,
      effectMode: row.effectMode,
      effectScope: row.effectScope,
      femaleOnly: row.femaleOnly,
      dualCultivation: row.dualCultivation,
      femaleNpcOnly: row.femaleNpcOnly,
      minimumCultivationTier: row.minimumCultivationTier,
      minimumEnlightenmentTier: row.minimumEnlightenmentTier,
      minimumAptitudeTier: row.minimumAptitudeTier,
      elementalAffinity: row.elementalAffinity,
      requiredProfessionCategory: row.requiredProfessionCategory,
      minimumProfessionTier: row.minimumProfessionTier,
      damageMode: row.damageMode,
      combatChannel: row.combatChannel,
      physicalRatio: row.physicalRatio,
      energyRatio: row.energyRatio,
      source: row.source,
      createdAtWorldHours: row.createdAtWorldHours ?? 0,
      updatedAtWorldHours: row.updatedAtWorldHours,
      createdBy: row.createdBy,
      status: row.status,
    });
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
  if (rebuilt) {
    for (const key of [
      'definitionId', 'definitionVersion', 'libraryRulesetId', 'templateId', 'templateVersion',
      'name', 'description', 'category', 'subCategory', 'potentialTier', 'qualityTier',
      'minimumCultivationTier', 'minimumEnlightenmentTier', 'minimumAptitudeTier',
      'requiredProfessionCategory', 'minimumProfessionTier', 'elementalAffinity',
      'damageMode', 'combatChannel', 'physicalRatio', 'energyRatio',
      'effectMode', 'effectScope', 'femaleOnly', 'dualCultivation', 'femaleNpcOnly',
      'techniqueEffectKind', 'effectProfile', 'status', 'source',
      'createdAtWorldHours', 'updatedAtWorldHours', 'createdBy',
    ] as const) {
      if (stableReferenceValue((row as Record<string, unknown>)[key])
        !== stableReferenceValue((rebuilt as unknown as Record<string, unknown>)[key])) {
        errors.push(`功法定义字段篡改或与规则派生不一致：${key}`);
      }
    }
  }
  return errors;
}
/**
 * Validates and materializes an entire technique-library batch before any caller
 * performs a write. This gives manual/AI-assisted bulk creation one deterministic
 * validation boundary: one invalid row rejects the whole batch.
 */
export const MAX_TECHNIQUE_DEFINITION_BATCH_SIZE = 100;

export function buildTechniqueDefinitionBatch(
  inputs: readonly CreateTechniqueDefinitionInput[],
): TechniqueDefinitionRecord[] {
  if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > MAX_TECHNIQUE_DEFINITION_BATCH_SIZE) {
    throw new Error('TECHNIQUE_LIBRARY_BATCH_SIZE_INVALID');
  }
  const records: TechniqueDefinitionRecord[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < inputs.length; index += 1) {
    try {
      const input = inputs[index];
      if (!input || typeof input !== 'object') throw new Error('TECHNIQUE_DEFINITION_INPUT_INVALID');
      const record = buildTechniqueDefinition(input);
      if (seen.has(record.definitionId)) {
        throw new Error(`TECHNIQUE_LIBRARY_BATCH_DUPLICATE_ID:${record.definitionId}`);
      }
      seen.add(record.definitionId);
      records.push(record);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.startsWith('TECHNIQUE_LIBRARY_BATCH_DUPLICATE_ID:')) throw error;
      throw new Error(`TECHNIQUE_LIBRARY_BATCH_ITEM_INVALID:${index}:${message}`);
    }
  }
  return records;
}

export function resolveTechniqueDefinitionVersion(
  definitions: readonly TechniqueDefinitionRecord[],
  definitionId: string,
  definitionVersion?: number,
): TechniqueDefinitionRecord | null {
  const matches = definitions.filter(row => row.definitionId === definitionId
    && (definitionVersion === undefined || row.definitionVersion === definitionVersion));
  if (matches.length !== 1) return null;
  return matches[0];
}

export interface TechniqueDefinitionReference {
  ownerType: 'character-ability' | 'owned-book' | 'faction-course' | 'faction-library' | 'npc-memory' | 'story-archive';
  ownerId: string;
  definitionId: string;
  definitionVersion: number;
  description: string;
}

export function collectTechniqueDefinitionReferences(
  inputs: readonly { ownerType: TechniqueDefinitionReference['ownerType']; ownerId: string; value: unknown; description: string }[],
): TechniqueDefinitionReference[] {
  const references: TechniqueDefinitionReference[] = [];
  for (const input of inputs) {
    const seen = new WeakSet<object>();
    const visit = (value: unknown, path: string, depth: number): void => {
      if (!value || typeof value !== 'object' || depth > 24 || seen.has(value as object)) return;
      seen.add(value as object);
      if (!Array.isArray(value)) {
        const row = value as Record<string, unknown>;
        const hasDefinitionIdentity = Object.prototype.hasOwnProperty.call(row, 'definitionId')
          || Object.prototype.hasOwnProperty.call(row, 'definitionVersion');
        if (hasDefinitionIdentity) {
          if (typeof row.definitionId !== 'string' || !row.definitionId.trim()
            || !Number.isSafeInteger(row.definitionVersion) || Number(row.definitionVersion) < 1) {
            throw new Error(`TECHNIQUE_DEFINITION_REFERENCE_INVALID:${input.ownerType}:${input.ownerId}:${path}`);
          }
          const lowerPath = path.toLowerCase();
          const ownerType: TechniqueDefinitionReference['ownerType'] =
            /memory|memories/.test(lowerPath) ? 'npc-memory'
              : /libraryoffers|libraryentries|librarycatalog/.test(lowerPath) ? 'faction-library'
                : /course|learningoffers|academy/.test(lowerPath) ? 'faction-course'
                  : /book|inventory|items/.test(lowerPath) ? 'owned-book'
                    : input.ownerType;
          references.push({
            ownerType, ownerId: input.ownerId, definitionId: row.definitionId,
            definitionVersion: Number(row.definitionVersion),
            description: path ? `${input.description} → ${path}` : input.description,
          });
        }
        for (const [key, nested] of Object.entries(row)) visit(nested, path ? `${path}.${key}` : key, depth + 1);
      } else {
        value.forEach((nested, index) => visit(nested, path ? `${path}[${index}]` : `[${index}]`, depth + 1));
      }
    };
    visit(input.value, '', 0);
  }
  const unique = new Map<string, TechniqueDefinitionReference>();
  for (const row of references) {
    const key = `${row.ownerType}|${row.ownerId}|${row.definitionId}|${row.definitionVersion}`;
    if (!unique.has(key)) unique.set(key, row);
  }
  return [...unique.values()];
}

export function resolveCurrentTechniqueDefinition(
  definitions: readonly TechniqueDefinitionRecord[],
  definitionId: string,
): TechniqueDefinitionRecord | null {
  const active = definitions.filter(row => row.definitionId === definitionId && row.status === 'active');
  return active.length === 1 ? active[0] : null;
}

function stableReferenceValue(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableReferenceValue).join(',')}]`;
  if (value && typeof value === 'object') {
    const row = value as Record<string, unknown>;
    return `{${Object.keys(row).sort().map(key => `${JSON.stringify(key)}:${stableReferenceValue(row[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'undefined';
}

/**
 * Resolves an exact immutable definition reference and proves the book/course
 * snapshot still matches that version. Older records without a reference stay
 * on their legacy compatibility path; malformed or dangling references fail closed.
 */
export function resolveAndValidateTechniqueDefinitionReference(
  definitions: readonly TechniqueDefinitionRecord[],
  snapshot: unknown,
): TechniqueDefinitionRecord | null {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return null;
  const row = snapshot as Record<string, unknown>;
  const hasId = row.definitionId !== undefined;
  const hasVersion = row.definitionVersion !== undefined;
  if (!hasId && !hasVersion) return null;
  if (!hasId || !hasVersion || typeof row.definitionId !== 'string'
    || !Number.isSafeInteger(row.definitionVersion) || Number(row.definitionVersion) < 1) {
    throw new Error('TECHNIQUE_DEFINITION_REFERENCE_INVALID');
  }
  const matches = definitions.filter(definition =>
    definition.definitionId === row.definitionId && definition.definitionVersion === row.definitionVersion);
  if (matches.length !== 1) throw new Error('TECHNIQUE_DEFINITION_REFERENCE_NOT_FOUND_OR_AMBIGUOUS');
  const definition = matches[0];
  const potentialTier = row.potentialTier ?? row.bookTier ?? row.tier;
  const rawDamageMode = row.damageMode;
  const profileChannel = (row.effectProfile as Record<string, unknown> | undefined)?.combatChannel;
  const snapshotChannel = row.combatChannel ?? profileChannel;
  const actualDamageMode = rawDamageMode === 'dual' && snapshotChannel === 'hybrid'
    ? 'hybrid'
    : rawDamageMode === undefined && snapshotChannel === 'mental'
      ? 'mental' : rawDamageMode;
  const actual = {
    name: row.name,
    description: row.description,
    category: row.category,
    subCategory: row.subCategory,
    potentialTier,
    qualityTier: row.qualityTier,
    templateId: row.templateId,
    templateVersion: row.templateVersion,
    effectMode: row.effectMode,
    effectScope: row.effectScope,
    femaleOnly: row.femaleOnly ?? false,
    dualCultivation: row.dualCultivation ?? false,
    femaleNpcOnly: row.femaleNpcOnly ?? false,
    minimumCultivationTier: row.minimumCultivationTier,
    minimumEnlightenmentTier: row.minimumEnlightenmentTier,
    minimumAptitudeTier: row.minimumAptitudeTier,
    requiredProfessionCategory: row.requiredProfessionCategory,
    minimumProfessionTier: row.minimumProfessionTier,
    elementalAffinity: row.elementalAffinity || [],
    damageMode: actualDamageMode,
    combatChannel: row.combatChannel ?? (row.effectProfile as Record<string, unknown> | undefined)?.combatChannel,
    physicalRatio: row.physicalRatio ?? (row.effectProfile as Record<string, unknown> | undefined)?.physicalRatio,
    energyRatio: row.energyRatio ?? (row.effectProfile as Record<string, unknown> | undefined)?.energyRatio,
    effectProfile: row.effectProfile,
  };
  const expected = {
    name: definition.name,
    description: definition.description,
    category: definition.category,
    subCategory: definition.subCategory,
    potentialTier: definition.potentialTier,
    qualityTier: definition.qualityTier,
    templateId: definition.templateId,
    templateVersion: definition.templateVersion,
    effectMode: definition.effectMode,
    effectScope: definition.effectScope,
    femaleOnly: definition.femaleOnly,
    dualCultivation: definition.dualCultivation,
    femaleNpcOnly: definition.femaleNpcOnly,
    minimumCultivationTier: definition.minimumCultivationTier,
    minimumEnlightenmentTier: definition.minimumEnlightenmentTier,
    minimumAptitudeTier: definition.minimumAptitudeTier ?? 1,
    requiredProfessionCategory: definition.requiredProfessionCategory,
    minimumProfessionTier: definition.minimumProfessionTier,
    elementalAffinity: definition.elementalAffinity || [],
    damageMode: definition.damageMode,
    combatChannel: definition.combatChannel,
    physicalRatio: definition.physicalRatio,
    energyRatio: definition.energyRatio,
    effectProfile: definition.effectProfile,
  };
  const actualSnapshot = actual as Record<string, unknown>;
  const expectedSnapshot = expected as Record<string, unknown>;
  const snapshotFields = Object.keys(expectedSnapshot);
  const mismatchedField = snapshotFields.find(key =>
    stableReferenceValue(actualSnapshot[key]) !== stableReferenceValue(expectedSnapshot[key]));
  if (mismatchedField) {
    throw new Error(`TECHNIQUE_DEFINITION_REFERENCE_SNAPSHOT_MISMATCH:${mismatchedField}`);
  }
  return definition;
}

/**
 * Validate the immutable identity portion of a learned character AbilityRecord.
 *
 * A learned ability's effectProfile is a live runtime projection recalculated
 * from attained rank/proficiency. It is intentionally NOT the same payload as
 * the library definition's potential-tier profile. Books/course snapshots must
 * continue using resolveAndValidateTechniqueDefinitionReference (full snapshot
 * equality); character abilities use this narrower contract and verify that
 * the referenced immutable definition still exists and that authored metadata,
 * eligibility and execution channel still match.
 */
export function resolveAndValidateTechniqueAbilityReference(
  definitions: readonly TechniqueDefinitionRecord[],
  ability: unknown,
): TechniqueDefinitionRecord | null {
  if (!ability || typeof ability !== 'object' || Array.isArray(ability)) return null;
  const row = ability as Record<string, unknown>;
  const hasId = row.definitionId !== undefined;
  const hasVersion = row.definitionVersion !== undefined;
  if (!hasId && !hasVersion) return null;
  if (!hasId || !hasVersion || typeof row.definitionId !== 'string' || !row.definitionId.trim()
    || !Number.isSafeInteger(row.definitionVersion) || Number(row.definitionVersion) < 1) {
    throw new Error('TECHNIQUE_ABILITY_REFERENCE_INVALID');
  }
  const matches = definitions.filter(definition =>
    definition.definitionId === row.definitionId && definition.definitionVersion === row.definitionVersion);
  if (matches.length !== 1) throw new Error('TECHNIQUE_ABILITY_REFERENCE_NOT_FOUND_OR_AMBIGUOUS');
  const definition = matches[0];
  const profile = row.effectProfile && typeof row.effectProfile === 'object' && !Array.isArray(row.effectProfile)
    ? row.effectProfile as Record<string, unknown> : {};
  const expectedProfile = definition.effectProfile || {};
  const rawDamageMode = row.damageMode;
  // Legacy AbilityRecord stores a narrower damageMode vocabulary than the
  // immutable definition. Mirror buildInsightTechniqueDefinition's exact
  // projection when the runtime effect profile has no explicit channel.
  const inferredLegacyChannel = rawDamageMode === 'physical' ? 'physical'
    : rawDamageMode === 'energy' ? 'pure_energy'
      : rawDamageMode === 'dual' ? 'hybrid'
        : rawDamageMode === 'mental' ? 'mental'
          : rawDamageMode === 'utility' ? 'utility'
            : row.category === 'spirit_technique' && row.subCategory === '精神攻击' ? 'mental' : undefined;
  const actualChannel = row.combatChannel ?? profile.combatChannel ?? inferredLegacyChannel;
  const expectedChannel = definition.combatChannel ?? expectedProfile.combatChannel;
  const channelDamageMode = actualChannel === 'physical' ? 'physical'
    : actualChannel === 'elemental_energy' || actualChannel === 'pure_energy' ? 'energy'
      : actualChannel === 'hybrid' ? 'hybrid'
        : actualChannel === 'mental' ? 'mental'
          : actualChannel === 'utility' ? 'utility' : undefined;
  const actualDamageMode = rawDamageMode === 'dual' && actualChannel === 'hybrid'
    ? 'hybrid'
    : rawDamageMode === undefined ? channelDamageMode : rawDamageMode;
  const expectedDamageMode = definition.damageMode === undefined && expectedChannel === 'mental'
    || definition.damageMode === undefined && expectedChannel === 'utility'
    ? expectedChannel : definition.damageMode;
  const actual = {
    name: row.name,
    description: row.description,
    category: row.category,
    subCategory: row.subCategory,
    potentialTier: row.potentialTier ?? row.bookTier ?? row.tier,
    qualityTier: row.qualityTier,
    templateId: row.templateId,
    templateVersion: row.templateVersion,
    effectMode: row.effectMode,
    effectScope: row.effectScope,
    femaleOnly: row.femaleOnly ?? false,
    dualCultivation: row.dualCultivation ?? false,
    femaleNpcOnly: row.femaleNpcOnly ?? false,
    minimumCultivationTier: row.minimumCultivationTier,
    minimumEnlightenmentTier: row.minimumEnlightenmentTier,
    minimumAptitudeTier: row.minimumAptitudeTier ?? 1,
    requiredProfessionCategory: row.requiredProfessionCategory,
    minimumProfessionTier: row.minimumProfessionTier,
    elementalAffinity: row.elementalAffinity || [],
    damageMode: actualDamageMode,
    combatChannel: actualChannel,
    physicalRatio: row.physicalRatio ?? profile.physicalRatio,
    energyRatio: row.energyRatio ?? profile.energyRatio,
    techniqueEffectKind: row.techniqueEffectKind ?? profile.techniqueEffectKind,
  };
  const expected = {
    name: definition.name,
    description: definition.description,
    category: definition.category,
    subCategory: definition.subCategory,
    potentialTier: definition.potentialTier,
    qualityTier: definition.qualityTier,
    templateId: definition.templateId,
    templateVersion: definition.templateVersion,
    effectMode: definition.effectMode,
    effectScope: definition.effectScope,
    femaleOnly: definition.femaleOnly,
    dualCultivation: definition.dualCultivation,
    femaleNpcOnly: definition.femaleNpcOnly,
    minimumCultivationTier: definition.minimumCultivationTier,
    minimumEnlightenmentTier: definition.minimumEnlightenmentTier,
    minimumAptitudeTier: definition.minimumAptitudeTier ?? 1,
    requiredProfessionCategory: definition.requiredProfessionCategory,
    minimumProfessionTier: definition.minimumProfessionTier,
    elementalAffinity: definition.elementalAffinity || [],
    damageMode: expectedDamageMode,
    combatChannel: expectedChannel,
    physicalRatio: definition.physicalRatio ?? expectedProfile.physicalRatio,
    energyRatio: definition.energyRatio ?? expectedProfile.energyRatio,
    techniqueEffectKind: definition.techniqueEffectKind ?? expectedProfile.techniqueEffectKind,
  };
  const actualSnapshot = actual as Record<string, unknown>;
  const expectedSnapshot = expected as Record<string, unknown>;
  const mismatchedField = Object.keys(expectedSnapshot).find(key =>
    stableReferenceValue(actualSnapshot[key]) !== stableReferenceValue(expectedSnapshot[key]));
  if (mismatchedField) {
    throw new Error(`TECHNIQUE_ABILITY_REFERENCE_SNAPSHOT_MISMATCH:${mismatchedField}`);
  }
  return definition;
}

function bookTypeForTechniqueCategory(category: string): ItemType {
  switch (category) {
    case 'technique': return ItemType.TECHNIQUE_BOOK;
    case 'spirit_technique': return ItemType.SPIRIT_BOOK;
    case 'secret_art': return ItemType.ULTIMATE_SKILL_BOOK;
    default: throw new Error('TECHNIQUE_LIBRARY_CATEGORY_HAS_NO_BOOK_TYPE');
  }
}

/** Build an owned-book item from one exact canonical definition version. */
export function buildTechniqueDefinitionBook(input: {
  definition: TechniqueDefinitionRecord;
  bookInstanceId: string;
  price: number;
  factionId?: string;
}): Item {
  const { definition } = input;
  const errors = validateTechniqueDefinitionRecord(definition);
  if (errors.length) throw new Error(`TECHNIQUE_DEFINITION_INVALID:${errors.join('|')}`);
  if (definition.status !== 'active') throw new Error('TECHNIQUE_DEFINITION_RETIRED');
  if (!/^[a-zA-Z0-9:_-]{8,180}$/.test(input.bookInstanceId)) throw new Error('TECHNIQUE_BOOK_INSTANCE_ID_INVALID');
  if (!Number.isSafeInteger(input.price) || input.price < 0) throw new Error('TECHNIQUE_BOOK_PRICE_INVALID');
  const category = ABILITY_CATEGORY_CATALOG.find(row => row.id === definition.category);
  if (!category || !category.subCategories.includes(definition.subCategory)) throw new Error('TECHNIQUE_DEFINITION_CATEGORY_INVALID');
  const abilityDefinition = {
    id: definition.definitionId,
    definitionId: definition.definitionId,
    definitionVersion: definition.definitionVersion,
    name: assertWorldTextAllowed(definition.name, '功法书籍名称'),
    description: assertWorldTextAllowed(definition.description, '功法书籍说明'),
    category: definition.category,
    subCategory: definition.subCategory,
    potentialTier: definition.potentialTier,
    qualityTier: definition.qualityTier,
    templateId: definition.templateId,
    templateVersion: definition.templateVersion,
    effectMode: definition.effectMode,
    effectScope: definition.effectScope,
    femaleOnly: definition.femaleOnly,
    dualCultivation: definition.dualCultivation,
    femaleNpcOnly: definition.femaleNpcOnly,
    requiresCultivation: category.requiresCultivation,
    effectProfile: { ...definition.effectProfile },
    ...(definition.minimumCultivationTier !== undefined ? { minimumCultivationTier: definition.minimumCultivationTier } : {}),
    ...(definition.minimumEnlightenmentTier !== undefined ? { minimumEnlightenmentTier: definition.minimumEnlightenmentTier } : {}),
    ...(definition.minimumAptitudeTier !== undefined ? { minimumAptitudeTier: definition.minimumAptitudeTier } : {}),
    ...(definition.elementalAffinity?.length ? { elementalAffinity: [...definition.elementalAffinity] } : {}),
    ...(definition.requiredProfessionCategory ? { requiredProfessionCategory: definition.requiredProfessionCategory } : {}),
    ...(definition.minimumProfessionTier !== undefined ? { minimumProfessionTier: definition.minimumProfessionTier } : {}),
    ...(definition.damageMode && definition.damageMode !== 'mental'
      ? { damageMode: definition.damageMode === 'hybrid' ? 'dual' : definition.damageMode } : {}),
    ...(definition.combatChannel ? { combatChannel: definition.combatChannel } : {}),
    ...(definition.physicalRatio !== undefined ? { physicalRatio: definition.physicalRatio } : {}),
    ...(definition.energyRatio !== undefined ? { energyRatio: definition.energyRatio } : {}),
  };
  return {
    id: input.bookInstanceId,
    name: abilityDefinition.name,
    description: abilityDefinition.description,
    category: ItemCategory.BOOK,
    type: bookTypeForTechniqueCategory(definition.category),
    grade: {
      name: `${definition.potentialTier}阶${(['白','蓝','黄','紫','红'][definition.qualityTier - 1])}`,
      tier: definition.potentialTier,
      rarityTier: definition.qualityTier,
    },
    stats: {},
    value: input.price,
    // The book remains ownable/transferable by anyone; femaleOnly limits use
    // (study) and is also surfaced in inventory UI for clear player feedback.
    femaleOnly: definition.femaleOnly,
    effects: {
      abilityDefinition,
      ...(input.factionId ? { factionLibrary: { factionId: input.factionId, definitionId: definition.definitionId, definitionVersion: definition.definitionVersion } } : {}),
    },
  };
}

/**
 * Merge the immutable definition history carried by an InitialFactionSnapshot.
 * Existing rows are never overwritten. The same definition ID must have the
 * same complete version set; overlapping versions must match in every field
 * except lifecycle status (which remains owned by the destination world).
 */
export function mergeTechniqueDefinitionSnapshotBundle(
  current: readonly TechniqueDefinitionRecord[],
  incoming: readonly TechniqueDefinitionRecord[],
): TechniqueDefinitionRecord[] {
  if (!Array.isArray(current) || !Array.isArray(incoming) || incoming.length > 5_000) {
    throw new Error('TECHNIQUE_SNAPSHOT_BUNDLE_INVALID');
  }
  const keyOf = (row: TechniqueDefinitionRecord) => `${row.definitionId}@${row.definitionVersion}`;
  const currentByKey = new Map<string, TechniqueDefinitionRecord>();
  for (const row of current) {
    const key = keyOf(row);
    if (currentByKey.has(key)) throw new Error(`TECHNIQUE_LIBRARY_DUPLICATE_VERSION:${key}`);
    currentByKey.set(key, row);
  }
  const incomingByKey = new Map<string, TechniqueDefinitionRecord>();
  for (const row of incoming) {
    const errors = validateTechniqueDefinitionRecord(row);
    if (errors.length) throw new Error(`TECHNIQUE_SNAPSHOT_DEFINITION_INVALID:${errors.join('|')}`);
    const key = keyOf(row);
    const previous = incomingByKey.get(key);
    if (previous) {
      const previousContent: Partial<TechniqueDefinitionRecord> = { ...previous };
      const nextContent: Partial<TechniqueDefinitionRecord> = { ...row };
      delete previousContent.status;
      delete nextContent.status;
      if (stableReferenceValue(previousContent) !== stableReferenceValue(nextContent)) {
        throw new Error(`TECHNIQUE_SNAPSHOT_DUPLICATE_VERSION_CONFLICT:${key}`);
      }
      // Snapshots may have been captured at different world times. Lifecycle
      // status is not immutable definition content; retain the furthest
      // progressed status so an older snapshot cannot reactivate a version.
      const lifecycleRank: Record<TechniqueDefinitionRecord['status'], number> = {
        active: 0,
        superseded: 1,
        retired: 2,
      };
      if (lifecycleRank[row.status as TechniqueDefinitionStatus] > lifecycleRank[previous.status as TechniqueDefinitionStatus]) incomingByKey.set(key, row);
    } else {
      incomingByKey.set(key, row);
    }
  }

  const incomingGroups = new Map<string, TechniqueDefinitionRecord[]>();
  for (const row of incomingByKey.values()) {
    const group = incomingGroups.get(row.definitionId) || [];
    group.push(row);
    incomingGroups.set(row.definitionId, group);
  }

  const additions: TechniqueDefinitionRecord[] = [];
  const mergedCurrentByKey = new Map(currentByKey);
  const lifecycleRank: Record<TechniqueDefinitionStatus, number> = {
    active: 0,
    superseded: 1,
    retired: 2,
  };
  for (const [definitionId, group] of incomingGroups) {
    const currentGroup = current.filter(row => row.definitionId === definitionId);
    if (currentGroup.length === 0) {
      additions.push(...group);
      continue;
    }
    const currentVersions = new Set(currentGroup.map(row => row.definitionVersion));
    const incomingVersions = new Set(group.map(row => row.definitionVersion));
    if (currentVersions.size !== incomingVersions.size
      || [...currentVersions].some(version => !incomingVersions.has(version))) {
      throw new Error(`TECHNIQUE_SNAPSHOT_VERSION_SET_CONFLICT:${definitionId}`);
    }
    for (const snapshotRow of group) {
      const existing = currentByKey.get(keyOf(snapshotRow));
      if (!existing) throw new Error(`TECHNIQUE_SNAPSHOT_VERSION_SET_CONFLICT:${definitionId}`);
      const existingContent: Partial<TechniqueDefinitionRecord> = { ...existing };
      const snapshotContent: Partial<TechniqueDefinitionRecord> = { ...snapshotRow };
      delete existingContent.status;
      delete snapshotContent.status;
      if (stableReferenceValue(existingContent) !== stableReferenceValue(snapshotContent)) {
        throw new Error(`TECHNIQUE_SNAPSHOT_DEFINITION_CONTENT_CONFLICT:${keyOf(snapshotRow)}`);
      }
      // Lifecycle state only moves forward across world snapshots. A stale
      // snapshot must never reactivate a superseded or retired definition.
      if (lifecycleRank[snapshotRow.status] > lifecycleRank[existing.status]) {
        mergedCurrentByKey.set(keyOf(snapshotRow), snapshotRow);
      }
    }
  }
  const mergedCurrent = current.map(row => mergedCurrentByKey.get(keyOf(row)) || row);
  return additions.length || mergedCurrent.some((row, index) => row !== current[index])
    ? [...mergedCurrent, ...additions]
    : [...current];
}

