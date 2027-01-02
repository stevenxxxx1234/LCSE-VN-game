import type { Country, Faction } from '../types';
import type { FactionLearningOffer } from './v213ModelExtensions';
import type { FactionLibraryOffer } from './v215ModelExtensions';
import {
  buildTechniqueDefinition,
  resolveAndValidateTechniqueDefinitionReference,
  type CreateTechniqueDefinitionInput,
  type TechniqueDefinitionRecord,
} from './techniqueLibraryRules';
import { ABILITY_CATEGORY_CATALOG } from './abilityCatalog';
import { TECHNIQUE_EFFECT_KINDS, type TechniqueEffectKind } from './techniqueRules';
import { createDefaultFactionLibraryOffers, validateFactionLibraryOffer } from './factionLibraryRules';
import {
  isFactionTechniqueOffer,
  splitLegacyFactionCatalogs,
  validateFactionLearningOffer,
  validateFactionProgramCatalogs,
} from './factionAcademyRules';
import './v213ModelExtensions';
import './v215ModelExtensions';

const TECHNIQUE_CATEGORIES = new Set(['technique', 'spirit_technique', 'secret_art']);
const EFFECT_CHANNELS = new Set(['physical', 'elemental_energy', 'pure_energy', 'mental', 'hybrid', 'utility']);

function stableValue(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableValue).join(',')}]`;
  if (value && typeof value === 'object') {
    const row = value as Record<string, unknown>;
    return `{${Object.keys(row).sort().map(key => `${JSON.stringify(key)}:${stableValue(row[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'undefined';
}

function stableHash(value: string): string {
  let hash = 14695981039346656037n;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= BigInt(value.charCodeAt(index));
    hash = (hash * 1099511628211n) & 0xffffffffffffffffn;
  }
  return hash.toString(16).padStart(16, '0');
}

export function factionTechniqueDefinitionId(factionId: string, offerId: string): string {
  if (!factionId.trim() || !offerId.trim()) throw new Error('FACTION_TECHNIQUE_IDENTITY_REQUIRED');
  return `techdef:faction:${stableHash(`${factionId}|${offerId}`)}`;
}

function profileRecord(offer: FactionLearningOffer): Record<string, unknown> {
  const value = offer.effectProfile;
  if (value === undefined) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('FACTION_TECHNIQUE_EFFECT_PROFILE_INVALID');
  }
  return value as Record<string, unknown>;
}

function inferredCombatChannel(offer: FactionLearningOffer, profile: Record<string, unknown>): string | undefined {
  const explicit = profile.combatChannel;
  if (typeof explicit === 'string' && EFFECT_CHANNELS.has(explicit)) return explicit;
  if (offer.category === 'spirit_technique' && offer.subCategory === '精神攻击') return 'mental';
  if (offer.subCategory === '杀法' || offer.category === 'secret_art' && offer.subCategory === '爆发绝招') {
    if (offer.damageMode === 'physical') return 'physical';
    if (offer.damageMode === 'energy') return offer.elementalAffinity?.length ? 'elemental_energy' : 'pure_energy';
    if (offer.damageMode === 'dual') return 'hybrid';
  }
  return undefined;
}

export function buildFactionTechniqueDefinitionInput(
  factionId: string,
  offer: FactionLearningOffer,
  createdAtWorldHours: number,
): CreateTechniqueDefinitionInput {
  if (!factionId || !offer || !isFactionTechniqueOffer(offer)) {
    throw new Error('FACTION_TECHNIQUE_OFFER_REQUIRED');
  }
  const errors = validateFactionLearningOffer(offer);
  if (errors.length) throw new Error(`FACTION_TECHNIQUE_OFFER_INVALID:${errors.join('|')}`);
  const profile = profileRecord(offer);
  const rawEffectKind = profile.techniqueEffectKind;
  if (rawEffectKind !== undefined
    && (typeof rawEffectKind !== 'string' || !(TECHNIQUE_EFFECT_KINDS as readonly string[]).includes(rawEffectKind))) {
    throw new Error('FACTION_TECHNIQUE_EFFECT_KIND_INVALID');
  }
  const rawChannel = inferredCombatChannel(offer, profile);
  const rawDamageMode = offer.category === 'spirit_technique' && offer.subCategory === '精神攻击'
    ? 'mental' : offer.damageMode === 'dual' ? 'hybrid' : offer.damageMode;
  const activeCombat = offer.category === 'technique' && offer.subCategory === '杀法'
    || offer.category === 'spirit_technique' && offer.subCategory === '精神攻击'
    || offer.category === 'secret_art' && offer.subCategory === '爆发绝招'
      && (offer.effectMode ?? 'active') === 'active';
  if (activeCombat && (!rawDamageMode || !rawChannel)) {
    throw new Error('FACTION_TECHNIQUE_ACTIVE_COMBAT_CHANNEL_REQUIRED');
  }
  const input: CreateTechniqueDefinitionInput = {
    definitionId: factionTechniqueDefinitionId(factionId, offer.id),
    name: offer.name,
    description: offer.description,
    category: offer.category,
    subCategory: offer.subCategory,
    potentialTier: offer.tier,
    qualityTier: offer.qualityTier,
    ...(rawEffectKind ? { effectKind: rawEffectKind as TechniqueEffectKind } : {}),
    ...(offer.effectMode ? { effectMode: offer.effectMode } : {}),
    ...(offer.effectScope ? { effectScope: offer.effectScope } : {}),
    femaleOnly: offer.femaleOnly,
    dualCultivation: offer.dualCultivation,
    femaleNpcOnly: offer.femaleNpcOnly,
    ...(offer.minimumCultivationTier !== undefined ? { minimumCultivationTier: offer.minimumCultivationTier } : {}),
    ...(offer.minimumEnlightenmentTier !== undefined ? { minimumEnlightenmentTier: offer.minimumEnlightenmentTier } : {}),
    ...(offer.minimumAptitudeTier !== undefined ? { minimumAptitudeTier: offer.minimumAptitudeTier } : {}),
    ...(offer.elementalAffinity?.length ? { elementalAffinity: [...offer.elementalAffinity] } : {}),
    ...(offer.requiredProfessionCategory ? { requiredProfessionCategory: offer.requiredProfessionCategory } : {}),
    ...(offer.minimumProfessionTier !== undefined ? { minimumProfessionTier: offer.minimumProfessionTier } : {}),
    ...(rawDamageMode ? { damageMode: rawDamageMode as TechniqueDefinitionRecord['damageMode'] } : {}),
    ...(rawChannel ? { combatChannel: rawChannel as TechniqueDefinitionRecord['combatChannel'] } : {}),
    ...(typeof profile.physicalRatio === 'number' ? { physicalRatio: profile.physicalRatio } : {}),
    ...(typeof profile.energyRatio === 'number' ? { energyRatio: profile.energyRatio } : {}),
    source: 'faction',
    createdAtWorldHours,
    createdBy: `faction:${factionId}:${offer.id}`,
  };
  const candidate = buildTechniqueDefinition(input);
  if (offer.effectProfile !== undefined && stableValue(candidate.effectProfile) !== stableValue(offer.effectProfile)) {
    throw new Error('FACTION_TECHNIQUE_LEGACY_EFFECT_PROFILE_REQUIRES_REVIEW');
  }
  return input;
}

export function buildFactionTechniqueOfferSnapshot(
  offer: FactionLearningOffer,
  definition: TechniqueDefinitionRecord,
): FactionLearningOffer {
  if (!TECHNIQUE_CATEGORIES.has(definition.category) || definition.status !== 'active') {
    throw new Error('FACTION_TECHNIQUE_DEFINITION_NOT_ACTIVE_OR_SUPPORTED');
  }
  // Remove optional compatibility fields before rebuilding them from the immutable
  // definition. Explicit undefined own-properties are semantically absent in JSON
  // but remain visible to stableValue/readback and made new offers appear non-canonical.
  const snapshot = { ...offer };
  delete snapshot.minimumCultivationTier;
  delete snapshot.minimumEnlightenmentTier;
  delete snapshot.requiredProfessionCategory;
  delete snapshot.minimumProfessionTier;
  delete snapshot.damageMode;
  delete snapshot.elementalAffinity;
  return {
    ...snapshot,
    abilityId: offer.abilityId || definition.definitionId,
    name: definition.name,
    description: definition.description,
    category: definition.category as FactionLearningOffer['category'],
    subCategory: definition.subCategory,
    tier: definition.potentialTier,
    qualityTier: definition.qualityTier,
    requiresCultivation: ABILITY_CATEGORY_CATALOG.find(row => row.id === definition.category)?.requiresCultivation ?? false,
    ...(definition.minimumCultivationTier !== undefined ? { minimumCultivationTier: definition.minimumCultivationTier } : {}),
    ...(definition.minimumEnlightenmentTier !== undefined ? { minimumEnlightenmentTier: definition.minimumEnlightenmentTier } : {}),
    minimumAptitudeTier: definition.minimumAptitudeTier ?? 1,
    ...(definition.requiredProfessionCategory ? { requiredProfessionCategory: definition.requiredProfessionCategory as FactionLearningOffer['requiredProfessionCategory'] } : {}),
    ...(definition.minimumProfessionTier !== undefined ? { minimumProfessionTier: definition.minimumProfessionTier } : {}),
    ...(definition.damageMode === 'hybrid' ? { damageMode: 'dual' as const }
      : definition.damageMode === 'physical' || definition.damageMode === 'energy' ? { damageMode: definition.damageMode } : {}),
    ...(definition.elementalAffinity?.length ? { elementalAffinity: [...definition.elementalAffinity] as NonNullable<FactionLearningOffer['elementalAffinity']> } : {}),
    definitionId: definition.definitionId,
    definitionVersion: definition.definitionVersion,
    templateId: definition.templateId,
    templateVersion: definition.templateVersion,
    effectMode: definition.effectMode,
    effectScope: definition.effectScope,
    femaleOnly: definition.femaleOnly,
    dualCultivation: definition.dualCultivation,
    femaleNpcOnly: definition.femaleNpcOnly,
    effectProfile: { ...definition.effectProfile },
  };
}


export function factionTechniqueOfferId(factionId: string, definitionId: string): string {
  if (!factionId.trim() || !definitionId.trim()) throw new Error('FACTION_TECHNIQUE_IDENTITY_REQUIRED');
  return `faction:${stableHash(`${factionId}|${definitionId}`)}`;
}

export function buildFactionTechniqueOfferFromDefinition(
  factionId: string,
  definition: TechniqueDefinitionRecord,
): FactionLearningOffer {
  if (!TECHNIQUE_CATEGORIES.has(definition.category) || definition.status !== 'active') {
    throw new Error('FACTION_TECHNIQUE_DEFINITION_NOT_ACTIVE_OR_SUPPORTED');
  }
  const offer: FactionLearningOffer = {
    id: factionTechniqueOfferId(factionId, definition.definitionId),
    abilityId: definition.definitionId,
    name: definition.name,
    description: definition.description,
    category: definition.category as FactionLearningOffer['category'],
    subCategory: definition.subCategory,
    tier: definition.potentialTier,
    qualityTier: definition.qualityTier,
    tuition: 0,
    requiresCultivation: ABILITY_CATEGORY_CATALOG.find(row => row.id === definition.category)?.requiresCultivation ?? false,
    ...(definition.minimumCultivationTier !== undefined ? { minimumCultivationTier: definition.minimumCultivationTier } : {}),
    ...(definition.minimumEnlightenmentTier !== undefined ? { minimumEnlightenmentTier: definition.minimumEnlightenmentTier } : {}),
    minimumAptitudeTier: definition.minimumAptitudeTier ?? 1,
    ...(definition.requiredProfessionCategory ? { requiredProfessionCategory: definition.requiredProfessionCategory as FactionLearningOffer['requiredProfessionCategory'] } : {}),
    ...(definition.minimumProfessionTier !== undefined ? { minimumProfessionTier: definition.minimumProfessionTier } : {}),
    resourceCost: 0,
    cooldownHours: 0,
    ...(definition.damageMode === 'hybrid' ? { damageMode: 'dual' as const }
      : definition.damageMode === 'physical' || definition.damageMode === 'energy' ? { damageMode: definition.damageMode } : {}),
    ...(definition.elementalAffinity?.length ? { elementalAffinity: [...definition.elementalAffinity] as NonNullable<FactionLearningOffer['elementalAffinity']> } : {}),
    definitionId: definition.definitionId,
    definitionVersion: definition.definitionVersion,
    templateId: definition.templateId,
    templateVersion: definition.templateVersion,
    effectMode: definition.effectMode,
    effectScope: definition.effectScope,
    femaleOnly: definition.femaleOnly,
    dualCultivation: definition.dualCultivation,
    femaleNpcOnly: definition.femaleNpcOnly,
    effectProfile: { ...definition.effectProfile },
  };
  const errors = validateFactionLearningOffer(offer);
  if (errors.length) throw new Error(`FACTION_TECHNIQUE_OFFER_FROM_DEFINITION_INVALID:${errors.join('|')}`);
  return offer;
}

export function buildFactionTechniqueLibrarySnapshot(
  factionId: string,
  offer: FactionLearningOffer,
  existing?: FactionLibraryOffer,
): FactionLibraryOffer {
  const generated = createDefaultFactionLibraryOffers({ idPrefix: factionId, learningOffers: [offer] })[0];
  if (!generated) throw new Error('FACTION_TECHNIQUE_LIBRARY_SNAPSHOT_BUILD_FAILED');
  const result: FactionLibraryOffer = existing ? {
    ...generated,
    id: existing.id,
    sourceOfferId: offer.id,
    price: existing.price,
    stockRemaining: existing.stockRemaining,
    requiresMembership: existing.requiresMembership,
  } : generated;
  const errors = validateFactionLibraryOffer(result);
  if (errors.length) throw new Error(`FACTION_TECHNIQUE_LIBRARY_SNAPSHOT_INVALID:${errors.join('|')}`);
  return result;
}

function libraryOfferToTechniqueOffer(factionId: string, book: FactionLibraryOffer): FactionLearningOffer {
  const offerId = book.sourceOfferId || `legacy:${stableHash(`${factionId}|${book.id}`)}`;
  return {
    id: offerId,
    abilityId: book.abilityId,
    name: book.name,
    description: book.description,
    category: book.category,
    subCategory: book.subCategory,
    tier: book.tier,
    qualityTier: book.qualityTier,
    tuition: 0,
    requiresCultivation: book.requiresCultivation,
    minimumCultivationTier: book.minimumCultivationTier,
    minimumEnlightenmentTier: book.minimumEnlightenmentTier,
    requiredProfessionCategory: book.requiredProfessionCategory,
    minimumProfessionTier: book.minimumProfessionTier,
    resourceCost: book.resourceCost,
    cooldownHours: book.cooldownHours,
    damageMode: book.damageMode,
    elementalAffinity: book.elementalAffinity ? [...book.elementalAffinity] : undefined,
    minimumAptitudeTier: book.minimumAptitudeTier,
    effectProfile: book.effectProfile ? { ...book.effectProfile } : undefined,
    prerequisiteAbilityIds: book.prerequisiteAbilityIds ? [...book.prerequisiteAbilityIds] : undefined,
    definitionId: book.definitionId,
    definitionVersion: book.definitionVersion,
    templateId: book.templateId,
    templateVersion: book.templateVersion,
    effectMode: book.effectMode,
    effectScope: book.effectScope,
    femaleOnly: book.femaleOnly,
    dualCultivation: book.dualCultivation,
    femaleNpcOnly: book.femaleNpcOnly,
  };
}

function canonicalizeFaction(
  faction: Faction,
  definitions: TechniqueDefinitionRecord[],
  now: number,
): { faction: Faction; created: TechniqueDefinitionRecord[]; changed: boolean } {
  const split = splitLegacyFactionCatalogs(faction);
  const existingBooks = Array.isArray(faction.libraryOffers) ? faction.libraryOffers : [];
  const techniqueBooks = existingBooks.filter(isFactionTechniqueOffer);
  const sourceOffers = [...split.techniqueOffers];
  for (const book of techniqueBooks) {
    const linked = sourceOffers.some(offer => offer.id === book.sourceOfferId
      || book.sourceOfferId === undefined && offer.abilityId === book.abilityId
        && offer.category === book.category && offer.subCategory === book.subCategory
        && offer.tier === book.tier && offer.qualityTier === book.qualityTier);
    if (!linked) sourceOffers.push(libraryOfferToTechniqueOffer(faction.id, book));
  }

  const created: TechniqueDefinitionRecord[] = [];
  const canonicalOffers = sourceOffers.flatMap(offer => {
    if ((offer.definitionId === undefined) !== (offer.definitionVersion === undefined)) {
      throw new Error(`FACTION_TECHNIQUE_REFERENCE_PARTIAL:${faction.id}:${offer.id}`);
    }
    let definition: TechniqueDefinitionRecord;
    if (offer.definitionId !== undefined) {
      const exact = definitions.filter(row => row.definitionId === offer.definitionId && row.definitionVersion === offer.definitionVersion);
      if (exact.length !== 1) throw new Error(`FACTION_TECHNIQUE_REFERENCE_NOT_FOUND_OR_AMBIGUOUS:${faction.id}:${offer.id}`);
      const active = definitions.filter(row => row.definitionId === offer.definitionId && row.status === 'active');
      if (active.length === 0) {
        const latest = definitions.filter(row => row.definitionId === offer.definitionId)
          .sort((a, b) => b.definitionVersion - a.definitionVersion)[0];
        if (latest?.status === 'retired') return [];
        throw new Error(`FACTION_TECHNIQUE_REFERENCE_NOT_ACTIVE:${faction.id}:${offer.id}`);
      }
      if (active.length !== 1) throw new Error(`FACTION_TECHNIQUE_REFERENCE_NOT_ACTIVE:${faction.id}:${offer.id}`);
      definition = active[0];
      if (definition.definitionVersion === offer.definitionVersion) {
        resolveAndValidateTechniqueDefinitionReference(definitions, offer);
      }
    } else {
      const input = buildFactionTechniqueDefinitionInput(faction.id, offer, now);
      const history = definitions.filter(row => row.definitionId === input.definitionId);
      const existing = history.filter(row => row.status === 'active');
      if (existing.length > 1) throw new Error(`FACTION_TECHNIQUE_STABLE_ID_AMBIGUOUS:${faction.id}:${offer.id}`);
      if (existing.length === 0 && history.length > 0) {
        const latest = [...history].sort((a, b) => b.definitionVersion - a.definitionVersion)[0];
        throw new Error(latest.status === 'retired'
          ? `FACTION_TECHNIQUE_STABLE_ID_RETIRED:${faction.id}:${offer.id}`
          : `FACTION_TECHNIQUE_STABLE_ID_NO_ACTIVE_VERSION:${faction.id}:${offer.id}`);
      }
      if (existing.length === 1) {
        definition = existing[0];
        const expected = buildTechniqueDefinition(input);
        if (stableValue({
          name: expected.name, description: expected.description, category: expected.category,
          subCategory: expected.subCategory, potentialTier: expected.potentialTier,
          qualityTier: expected.qualityTier, effectProfile: expected.effectProfile,
        }) !== stableValue({
          name: definition.name, description: definition.description, category: definition.category,
          subCategory: definition.subCategory, potentialTier: definition.potentialTier,
          qualityTier: definition.qualityTier, effectProfile: definition.effectProfile,
        })) throw new Error(`FACTION_TECHNIQUE_STABLE_ID_CONTENT_CONFLICT:${faction.id}:${offer.id}`);
      } else {
        definition = buildTechniqueDefinition(input);
        created.push(definition);
        definitions.push(definition);
      }
    }
    return [buildFactionTechniqueOfferSnapshot(offer, definition)];
  });

  const nextBooks = canonicalOffers.map(offer => {
    const matches = techniqueBooks.filter(book => book.sourceOfferId === offer.id
      || book.sourceOfferId === undefined && book.abilityId === offer.abilityId
        && book.category === offer.category && book.subCategory === offer.subCategory
        && book.tier === offer.tier && book.qualityTier === offer.qualityTier);
    if (matches.length > 1) throw new Error(`FACTION_TECHNIQUE_LIBRARY_LINK_AMBIGUOUS:${faction.id}:${offer.id}`);
    return buildFactionTechniqueLibrarySnapshot(faction.id, offer, matches[0]);
  });
  const remainingBooks = [...nextBooks];
  const nextLibraryOffers = existingBooks.flatMap(book => {
    if (!isFactionTechniqueOffer(book)) return [book];
    const index = remainingBooks.findIndex(candidate => book.sourceOfferId !== undefined
      ? candidate.sourceOfferId === book.sourceOfferId
      : candidate.abilityId === book.abilityId && candidate.category === book.category
        && candidate.subCategory === book.subCategory && candidate.tier === book.tier
        && candidate.qualityTier === book.qualityTier);
    return index < 0 ? [] : [remainingBooks.splice(index, 1)[0]];
  });
  nextLibraryOffers.push(...remainingBooks);
  const nextFaction: Faction = {
    ...faction,
    learningOffers: split.learningOffers,
    techniqueOffers: canonicalOffers,
    libraryOffers: nextLibraryOffers,
  };
  const changed = stableValue({
    learningOffers: faction.learningOffers || [],
    techniqueOffers: faction.techniqueOffers || [],
    libraryOffers: faction.libraryOffers || [],
  }) !== stableValue({
    learningOffers: nextFaction.learningOffers || [],
    techniqueOffers: nextFaction.techniqueOffers || [],
    libraryOffers: nextFaction.libraryOffers || [],
  });
  const errors = validateFactionProgramCatalogs(nextFaction.learningOffers || [], nextFaction.techniqueOffers || []);
  if (errors.length) throw new Error(`FACTION_TECHNIQUE_CATALOG_INVALID:${faction.id}:${errors.join('|')}`);
  return { faction: nextFaction, created, changed };
}

export function canonicalizeFactionTechniqueCatalogs(
  countries: readonly Country[],
  existingDefinitions: readonly TechniqueDefinitionRecord[],
  nowWorldHours: number,
): { countries: Country[]; definitionsToCreate: TechniqueDefinitionRecord[]; changed: boolean } {
  if (!Array.isArray(countries) || !Number.isFinite(nowWorldHours) || nowWorldHours < 0) {
    throw new Error('FACTION_TECHNIQUE_CATALOG_CONTEXT_INVALID');
  }
  const definitions = [...existingDefinitions];
  const created: TechniqueDefinitionRecord[] = [];
  let changed = false;
  const canonicalize = (faction: Faction): Faction => {
    const result = canonicalizeFaction(faction, definitions, nowWorldHours);
    created.push(...result.created);
    changed ||= result.changed;
    return result.faction;
  };
  const next = countries.map(country => ({
    ...country,
    factions: (country.factions || []).map(canonicalize),
    cities: (country.cities || []).map((city: Country['cities'][number]) => ({
      ...city,
      factions: (city.factions || []).map(canonicalize),
    })),
  }));
  const unique = new Map<string, TechniqueDefinitionRecord>();
  for (const definition of created) {
    const key = `${definition.definitionId}@${definition.definitionVersion}`;
    const previous = unique.get(key);
    if (previous && stableValue(previous) !== stableValue(definition)) {
      throw new Error(`FACTION_TECHNIQUE_DEFINITION_DUPLICATE_CONFLICT:${key}`);
    }
    unique.set(key, definition);
  }
  return { countries: next, definitionsToCreate: [...unique.values()], changed: changed || unique.size > 0 };
}
