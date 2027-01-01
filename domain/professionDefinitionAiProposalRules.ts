import {
  PROFESSION_DEFINITION_CATALOG_VERSION_V1,
  validateProfessionDefinitionCatalogV1,
  validateProfessionDefinitionTextV1,
  validateProfessionDefinitionV1,
  type ProfessionDefinitionV1,
  type ProfessionTemplateClassV1,
  type ProfessionTrackV1,
} from './professionDefinitionCatalog';

export const MAX_PROFESSION_DEFINITION_AI_BATCH_V1 = 20;
export type ProfessionDefinitionCompletionModeV1 = 'story' | 'erotic';
export interface ProfessionDefinitionReferenceExampleV1 { displayName: string; description: string; }

export interface ProfessionDefinitionSuggestionSeedV1 {
  index: number;
  sourceDefinitionId: string;
  sourceDisplayName: string;
  sourceDescription: string;
  careerTrack: ProfessionTrackV1;
  careerTierCap: 5 | 12;
  templateClass: ProfessionTemplateClassV1;
  femaleOnly: boolean;
  skillSubCategories: string[];
  hasPrivateServicePolicy: boolean;
  generationBrief?: string;
  completionMode?: ProfessionDefinitionCompletionModeV1;
  referenceExamples?: ProfessionDefinitionReferenceExampleV1[];
}

export interface ProfessionDefinitionTextSuggestionV1 {
  index: number;
  displayName: string;
  description: string;
}

const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u;
const ALLOWED_TEMPLATE_CLASSES = new Set(['standard', 'female-exclusive', 'female-erotic-reference']);

function normalizedText(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/gu, '').toLocaleLowerCase();
}

function assertSafeProfessionText(value: string, code: string): void {
  const errors = validateProfessionDefinitionTextV1(value);
  if (errors.length) throw new Error(code + ':' + errors.join('|'));
}

export function validateProfessionDefinitionSuggestionSeedsV1(
  seeds: readonly ProfessionDefinitionSuggestionSeedV1[],
): ProfessionDefinitionSuggestionSeedV1[] {
  if (!Array.isArray(seeds) || seeds.length < 1 || seeds.length > MAX_PROFESSION_DEFINITION_AI_BATCH_V1) {
    throw new Error('PROFESSION_AI_SUGGESTION_BATCH_SIZE_INVALID');
  }
  return seeds.map((seed, expectedIndex) => {
    if (!seed || typeof seed !== 'object' || seed.index !== expectedIndex
      || !ID_PATTERN.test(seed.sourceDefinitionId || '')
      || typeof seed.sourceDisplayName !== 'string' || !seed.sourceDisplayName.trim()
      || seed.sourceDisplayName.length > 100
      || typeof seed.sourceDescription !== 'string' || !seed.sourceDescription.trim()
      || seed.sourceDescription.length > 1200) {
      throw new Error('PROFESSION_AI_SUGGESTION_SEED_INVALID:' + expectedIndex);
    }
    if (seed.careerTrack !== 'life' && seed.careerTrack !== 'cultivation') {
      throw new Error('PROFESSION_AI_SUGGESTION_TRACK_INVALID:' + expectedIndex);
    }
    const expectedCap = seed.careerTrack === 'life' ? 5 : 12;
    const completionMode = seed.completionMode ?? 'story';
    if (completionMode !== 'story' && completionMode !== 'erotic') {
      throw new Error('PROFESSION_AI_COMPLETION_MODE_INVALID:' + expectedIndex);
    }
    if (seed.careerTierCap !== expectedCap
      || !ALLOWED_TEMPLATE_CLASSES.has(seed.templateClass)
      || typeof seed.femaleOnly !== 'boolean'
      || (seed.templateClass !== 'standard' && !seed.femaleOnly)
      || (seed.templateClass === 'standard' && seed.femaleOnly)
      || typeof seed.hasPrivateServicePolicy !== 'boolean') {
      throw new Error('PROFESSION_AI_SUGGESTION_LOCKED_CONTEXT_INVALID:' + expectedIndex);
    }
    // This blank reference template is intentionally reserved for controlled
    // human review, not automatic occupation generation or mode switching.
    if (seed.templateClass === 'female-erotic-reference') {
      throw new Error('PROFESSION_AI_REFERENCE_TEMPLATE_REQUIRES_HUMAN_REVIEW');
    }
    if (completionMode === 'erotic' && (!seed.femaleOnly || seed.templateClass !== 'female-exclusive')) {
      throw new Error('PROFESSION_AI_EROTIC_COMPLETION_NOT_ALLOWED:' + expectedIndex);
    }
    if (completionMode === 'erotic') {
      if (!Array.isArray(seed.referenceExamples) || seed.referenceExamples.length < 1 || seed.referenceExamples.length > 2) {
        throw new Error('PROFESSION_AI_EROTIC_REFERENCE_EXAMPLES_REQUIRED:' + expectedIndex);
      }
      for (const reference of seed.referenceExamples) {
        if (!reference || typeof reference.displayName !== 'string' || !reference.displayName.trim() || reference.displayName.length > 100
          || typeof reference.description !== 'string' || !reference.description.trim() || reference.description.length > 1200) {
          throw new Error('PROFESSION_AI_REFERENCE_EXAMPLE_INVALID:' + expectedIndex);
        }
        assertSafeProfessionText(reference.displayName, 'PROFESSION_AI_REFERENCE_NAME_POLICY:' + expectedIndex);
        assertSafeProfessionText(reference.description, 'PROFESSION_AI_REFERENCE_DESCRIPTION_POLICY:' + expectedIndex);
      }
    } else if (seed.referenceExamples !== undefined && seed.referenceExamples.length > 0) {
      throw new Error('PROFESSION_AI_REFERENCE_EXAMPLES_REQUIRE_EROTIC_MODE:' + expectedIndex);
    }
    if (!Array.isArray(seed.skillSubCategories) || seed.skillSubCategories.length < 1
      || seed.skillSubCategories.length > 20
      || seed.skillSubCategories.some((value: unknown) => typeof value !== 'string' || !value.trim())
      || new Set((seed.skillSubCategories as string[]).map(normalizedText)).size !== seed.skillSubCategories.length) {
      throw new Error('PROFESSION_AI_SUGGESTION_SKILL_CONTEXT_INVALID:' + expectedIndex);
    }
    assertSafeProfessionText(seed.sourceDisplayName, 'PROFESSION_AI_SOURCE_NAME_POLICY:' + expectedIndex);
    assertSafeProfessionText(seed.sourceDescription, 'PROFESSION_AI_SOURCE_DESCRIPTION_POLICY:' + expectedIndex);
    for (const category of seed.skillSubCategories) {
      assertSafeProfessionText(category, 'PROFESSION_AI_SKILL_CATEGORY_POLICY:' + expectedIndex);
    }
    if (seed.generationBrief !== undefined) {
      if (typeof seed.generationBrief !== 'string' || seed.generationBrief.length > 400) {
        throw new Error('PROFESSION_AI_GENERATION_BRIEF_INVALID:' + expectedIndex);
      }
      assertSafeProfessionText(seed.generationBrief, 'PROFESSION_AI_GENERATION_BRIEF_POLICY:' + expectedIndex);
    }
    return structuredClone(seed);
  });
}

export function validateProfessionDefinitionTextSuggestionsV1(
  seeds: readonly ProfessionDefinitionSuggestionSeedV1[],
  raw: unknown,
): ProfessionDefinitionTextSuggestionV1[] {
  const validatedSeeds = validateProfessionDefinitionSuggestionSeedsV1(seeds);
  if (!Array.isArray(raw) || raw.length !== validatedSeeds.length) {
    throw new Error('PROFESSION_AI_SUGGESTION_BATCH_SIZE_MISMATCH');
  }
  const ordered: Array<ProfessionDefinitionTextSuggestionV1 | undefined> = new Array(validatedSeeds.length);
  const normalizedNames = new Set<string>();
  for (const candidate of raw) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      throw new Error('PROFESSION_AI_SUGGESTION_INVALID');
    }
    const row = candidate as Record<string, unknown>;
    const keys = Object.keys(row).sort();
    if (keys.join('|') !== 'description|displayName|index') {
      throw new Error('PROFESSION_AI_SUGGESTION_EXTRA_FIELDS_REJECTED');
    }
    if (!Number.isInteger(row.index) || (row.index as number) < 0
      || (row.index as number) >= validatedSeeds.length) {
      throw new Error('PROFESSION_AI_SUGGESTION_INDEX_INVALID');
    }
    const index = row.index as number;
    if (ordered[index]) throw new Error('PROFESSION_AI_SUGGESTION_DUPLICATE_INDEX:' + index);
    if (typeof row.displayName !== 'string' || !row.displayName.trim()
      || row.displayName.length > 100
      || typeof row.description !== 'string' || row.description.trim().length < 20
      || row.description.length > 1200) {
      throw new Error('PROFESSION_AI_SUGGESTION_TEXT_INVALID:' + index);
    }
    const displayName = row.displayName.trim();
    const description = row.description.trim();
    if (normalizedText(displayName) === normalizedText(validatedSeeds[index].sourceDisplayName)) {
      throw new Error('PROFESSION_AI_SUGGESTION_NAME_UNCHANGED:' + index);
    }
    const normalizedName = normalizedText(displayName);
    if (normalizedNames.has(normalizedName)) throw new Error('PROFESSION_AI_SUGGESTION_DUPLICATE_NAME:' + index);
    normalizedNames.add(normalizedName);
    assertSafeProfessionText(displayName, 'PROFESSION_AI_SUGGESTION_NAME_POLICY:' + index);
    assertSafeProfessionText(description, 'PROFESSION_AI_SUGGESTION_DESCRIPTION_POLICY:' + index);
    ordered[index] = { index, displayName, description };
  }
  if (ordered.some(row => !row)) throw new Error('PROFESSION_AI_SUGGESTION_INDEX_MISSING');
  return ordered as ProfessionDefinitionTextSuggestionV1[];
}

export function buildProfessionDefinitionAiProposalsV1(input: {
  templates: readonly ProfessionDefinitionV1[];
  suggestions: readonly ProfessionDefinitionTextSuggestionV1[];
  proposalIds: readonly string[];
  existingDefinitions: readonly ProfessionDefinitionV1[];
  completionMode?: ProfessionDefinitionCompletionModeV1;
  referenceExamples?: ProfessionDefinitionReferenceExampleV1[];
  requireDistinctTemplates?: boolean;
}): ProfessionDefinitionV1[] {
  const templates = [...input.templates];
  const existing = [...input.existingDefinitions];
  if (input.requireDistinctTemplates === true && new Set(templates.map(template => template.id)).size !== templates.length) {
    throw new Error('PROFESSION_AI_TEMPLATE_SOURCE_DUPLICATE');
  }
  if (templates.some(template => template.templateClass === 'female-erotic-reference')) throw new Error('PROFESSION_AI_REFERENCE_TEMPLATE_REQUIRES_HUMAN_REVIEW');
  if (templates.some(template => template.uniquenessPolicy.scope !== 'repeatable')) throw new Error('PROFESSION_AI_UNIQUENESS_TEMPLATE_REQUIRES_HUMAN_REVIEW');
  if (templates.length < 1 || templates.length > MAX_PROFESSION_DEFINITION_AI_BATCH_V1
    || input.proposalIds.length !== templates.length) {
    throw new Error('PROFESSION_AI_PROPOSAL_INPUT_SIZE_INVALID');
  }
  const seeds = templates.map((template, index): ProfessionDefinitionSuggestionSeedV1 => ({
    index,
    sourceDefinitionId: template.id,
    sourceDisplayName: template.displayName,
    sourceDescription: template.description,
    careerTrack: template.careerTrack,
    careerTierCap: template.careerTierCap,
    templateClass: template.templateClass,
    femaleOnly: template.femaleOnly,
    skillSubCategories: [...new Set(template.skillTree.nodes.map(node => node.skillSubCategory))],
    hasPrivateServicePolicy: !!template.privateServicePolicy,
    completionMode: input.completionMode ?? 'story',
    ...(input.referenceExamples ? { referenceExamples: structuredClone(input.referenceExamples) } : {}),
  }));
  const suggestions = validateProfessionDefinitionTextSuggestionsV1(seeds, input.suggestions);
  if (existing.some(definition => validateProfessionDefinitionV1(definition).length > 0)) {
    throw new Error('PROFESSION_AI_EXISTING_CATALOG_INVALID');
  }
  const existingIds = new Set(existing.map(definition => definition.id));
  const existingNames = new Set(existing.map(definition => normalizedText(definition.displayName)));
  const proposalIds = [...input.proposalIds];
  if (proposalIds.some(id => typeof id !== 'string' || !ID_PATTERN.test(id))
    || new Set(proposalIds).size !== proposalIds.length
    || proposalIds.some(id => existingIds.has(id))) {
    throw new Error('PROFESSION_AI_PROPOSAL_ID_INVALID_OR_DUPLICATE');
  }

  const candidates = templates.map((template, index): ProfessionDefinitionV1 => {
    if (template.lifecycle !== 'template' && template.lifecycle !== 'proposed') {
      throw new Error('PROFESSION_AI_SOURCE_MUST_BE_NONACTIVE_TEMPLATE:' + index);
    }
    if (template.templateClass === 'female-erotic-reference') {
      throw new Error('PROFESSION_AI_REFERENCE_TEMPLATE_REQUIRES_HUMAN_REVIEW');
    }
    const displayName = suggestions[index].displayName;
    const description = suggestions[index].description;
    const normalizedName = normalizedText(displayName);
    if (existingNames.has(normalizedName)) {
      throw new Error('PROFESSION_AI_PROPOSAL_NAME_ALREADY_EXISTS:' + index);
    }
    existingNames.add(normalizedName);

    const id = proposalIds[index];
    const nodeMap = new Map(template.skillTree.nodes.map((node, nodeIndex) =>
      [node.nodeId, id + '.skill.' + (nodeIndex + 1)] as const));
    const remap = (ids: readonly string[]) => ids.map(nodeId => nodeMap.get(nodeId) || nodeId);
    const copyUniqueAbilityBindings = template.uniquenessPolicy.scope === 'repeatable';
    const nodes = template.skillTree.nodes.map(node => {
      const next = {
        ...structuredClone(node),
        nodeId: nodeMap.get(node.nodeId)!,
        prerequisiteNodeIds: remap(node.prerequisiteNodeIds),
      };
      if (!copyUniqueAbilityBindings && next.abilityDefinitionId !== undefined) {
        delete (next as { abilityDefinitionId?: string }).abilityDefinitionId;
      }
      return next;
    });
    const candidate: ProfessionDefinitionV1 = {
      ...structuredClone(template),
      id,
      definitionVersion: 1,
      displayName,
      description,
      lifecycle: 'proposed',
      skillTree: { nodes },
      entryRequirements: {
        ...structuredClone(template.entryRequirements),
        requiredSkillNodeIds: remap(template.entryRequirements.requiredSkillNodeIds),
      },
      promotionRules: template.promotionRules.map(rule => ({
        ...structuredClone(rule),
        requiredSkillNodeIds: remap(rule.requiredSkillNodeIds),
      })),
      careerTransitions: template.careerTransitions.map(rule => ({
        ...structuredClone(rule),
        requiredSkillNodeIds: remap(rule.requiredSkillNodeIds),
      })),
      uniquenessPolicy: structuredClone(template.uniquenessPolicy),
      provenance: {
        sourceKind: 'ai-proposal',
        sourceId: template.id,
        createdUnderCatalogVersion: PROFESSION_DEFINITION_CATALOG_VERSION_V1,
      },
    };
    const errors = validateProfessionDefinitionV1(candidate);
    if (errors.length) throw new Error('PROFESSION_AI_PROPOSAL_DOMAIN_REJECTED:' + index + ':' + errors.join('|'));
    return candidate;
  });
  const catalogErrors = validateProfessionDefinitionCatalogV1([...existing, ...candidates]);
  if (catalogErrors.length) throw new Error('PROFESSION_AI_PROPOSAL_CATALOG_REJECTED:' + catalogErrors.join('|'));
  return candidates;
}
