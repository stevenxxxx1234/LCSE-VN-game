import { SkillType, type Country } from '../types';
import { assertWorldTextAllowed } from './worldContentPolicy';
import {
  FACTION_COHORT_RULESET_V1,
  type CohortAptitude,
  type CohortAptitudeDistribution,
  type CohortCombatAttribute,
  type CohortSkillProfileV1,
  type CohortGenderDistribution,
} from './factionCohortRules';
import { allWorldFactions } from './worldTerritory';
import { normalizeWorldGraphIds } from './worldGraphRules';
import './v442ModelExtensions';
import './v442ModelExtensions';

export const TERRITORY_POPULATION_RULESET_V1 = Object.freeze({
  id: 'territory-population-v1',
  version: 1,
  maximumPopulation: 1_000_000_000_000,
  maximumProfileBuckets: FACTION_COHORT_RULESET_V1.maximumDistributionBuckets,
  maximumAgeInDays: 36_500_000,
  maximumCharmValue: 1_000_000,
} as const);

export type PopulationTerritoryKind = 'country' | 'city';

export interface TerritoryPopulationTransitionV1 {
  transitionId: string;
  transitionType: 'initialized' | 'census-adjustment' | 'profile-update';
  fromRevision: number;
  toRevision: number;
  actorCharacterId: string;
  occurredAtWorldHours: number;
  sourceEventId: string;
}

export interface TerritoryPopulationStateV1 {
  schemaVersion: 1;
  rulesetId: typeof TERRITORY_POPULATION_RULESET_V1.id;
  territoryId: string;
  territoryKind: PopulationTerritoryKind;
  revision: number;
  totalPopulationCount: number;
  /** Gender counts always sum to the entire geographic population. */
  genderDistribution: CohortGenderDistribution;
  /** Exact game-day ages; unassessed people are tracked separately. */
  ageInDaysDistribution: Record<string, number>;
  unassessedAgeCount: number;
  /** Exact Character charm values; this is not the charm aptitude tier. */
  charmValueDistribution: Record<string, number>;
  unassessedCharmCount: number;
  cultivationTierDistribution: Record<string, number>;
  spiritTierDistribution: Record<string, number>;
  combatStatDistribution: Record<CohortCombatAttribute, Record<string, number>>;
  aptitudeTierDistribution: CohortAptitudeDistribution;
  /** Skill profiles are disjoint population buckets; no individual skill is counted as a person. */
  skillProfileDistribution: CohortSkillProfileV1[];
  unassessedSkillProfileCount: number;
  updatedAtWorldHours: number;
  updatedByCharacterId: string;
  sourceEventId: string;
  transitions: TerritoryPopulationTransitionV1[];
}

export interface TerritoryPopulationValidation {
  ok: boolean;
  errors: string[];
}

const GENDERS = ['男性', '女性', '未知'] as const;
const APTITUDES: readonly CohortAptitude[] = [
  'cultivation', 'spirit', 'enlightenment', 'strength', 'agility', 'constitution', 'charm',
  'goldAffinity', 'woodAffinity', 'waterAffinity', 'fireAffinity', 'earthAffinity', 'windAffinity', 'thunderAffinity',
];
const COMBAT_ATTRIBUTES: readonly CohortCombatAttribute[] = [
  'enlightenment', 'strength', 'agility', 'constitution',
  'goldControl', 'woodControl', 'waterControl', 'fireControl', 'earthControl', 'windControl', 'thunderControl',
];
const TIER_KEYS = Array.from({ length: 13 }, (_, index) => String(index));
const APTITUDE_KEYS = Array.from({ length: 6 }, (_, index) => String(index));
const COMBAT_KEYS = new Set(Array.from({ length: 65 }, (_, index) =>
  `${Math.floor(index / 5)}:${index % 5}`));
const ID_PATTERN = /^[a-zA-Z0-9:._-]{3,180}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function isId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value);
}
function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0
    && Number(value) <= TERRITORY_POPULATION_RULESET_V1.maximumPopulation;
}
function isWorldHour(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
function validateFixedDistribution(
  value: unknown,
  expectedCount: number,
  keys: readonly string[],
  label: string,
  errors: string[],
): void {
  if (!isRecord(value) || Object.keys(value).some(key => !keys.includes(key))
    || keys.some(key => !Object.prototype.hasOwnProperty.call(value, key))) {
    errors.push(`TERRITORY_POPULATION_${label}_DISTRIBUTION_INVALID`);
    return;
  }
  let sum = 0;
  for (const key of keys) {
    if (!isCount(value[key])) errors.push(`TERRITORY_POPULATION_${label}_COUNT_INVALID`);
    else sum += Number(value[key]);
  }
  if (sum !== expectedCount) errors.push(`TERRITORY_POPULATION_${label}_TOTAL_MISMATCH`);
}
function validateValueDistribution(
  value: unknown,
  maximumValue: number,
  unassessed: unknown,
  expectedCount: number,
  label: string,
  errors: string[],
): void {
  if (!isRecord(value) || !isCount(unassessed)) {
    errors.push(`TERRITORY_POPULATION_${label}_DISTRIBUTION_INVALID`);
    return;
  }
  let sum = Number(unassessed);
  for (const [key, count] of Object.entries(value)) {
    if (!/^\d{1,10}$/.test(key) || Number(key) > maximumValue || !isCount(count)) {
      errors.push(`TERRITORY_POPULATION_${label}_BUCKET_INVALID`);
    } else sum += count;
  }
  if (sum !== expectedCount) errors.push(`TERRITORY_POPULATION_${label}_TOTAL_MISMATCH`);
}
function validateCombatDistribution(value: unknown, total: number, errors: string[]): void {
  if (!isRecord(value) || Object.keys(value).some(key => !COMBAT_ATTRIBUTES.includes(key as CohortCombatAttribute))
    || COMBAT_ATTRIBUTES.some(key => !Object.prototype.hasOwnProperty.call(value, key))) {
    errors.push('TERRITORY_POPULATION_COMBAT_DISTRIBUTION_INVALID');
    return;
  }
  for (const attribute of COMBAT_ATTRIBUTES) {
    const rows = value[attribute];
    if (!isRecord(rows) || Object.keys(rows).some(key => !COMBAT_KEYS.has(key))) {
      errors.push(`TERRITORY_POPULATION_COMBAT_${attribute.toUpperCase()}_BUCKET_INVALID`);
      continue;
    }
    let sum = 0;
    for (const count of Object.values(rows)) {
      if (!isCount(count)) errors.push(`TERRITORY_POPULATION_COMBAT_${attribute.toUpperCase()}_COUNT_INVALID`);
      else sum += count;
    }
    if (sum !== total) errors.push(`TERRITORY_POPULATION_COMBAT_${attribute.toUpperCase()}_TOTAL_MISMATCH`);
  }
}
function validateAptitudeDistribution(value: unknown, total: number, errors: string[]): void {
  if (!isRecord(value) || Object.keys(value).some(key => !APTITUDES.includes(key as CohortAptitude))
    || APTITUDES.some(key => !Object.prototype.hasOwnProperty.call(value, key))) {
    errors.push('TERRITORY_POPULATION_APTITUDE_DISTRIBUTION_INVALID');
    return;
  }
  for (const aptitude of APTITUDES) {
    validateFixedDistribution(value[aptitude], total, APTITUDE_KEYS, `APTITUDE_${aptitude.toUpperCase()}`, errors);
  }
}
function validateSkillProfiles(value: unknown, unassessed: unknown, total: number, errors: string[]): void {
  if (!Array.isArray(value) || value.length > TERRITORY_POPULATION_RULESET_V1.maximumProfileBuckets
    || !isCount(unassessed)) {
    errors.push('TERRITORY_POPULATION_SKILL_PROFILES_INVALID');
    return;
  }
  const profileIds = new Set<string>();
  let sum = Number(unassessed);
  for (const raw of value) {
    if (!isRecord(raw) || Object.keys(raw).some(key => !['profileId', 'count', 'skills'].includes(key))) {
      errors.push('TERRITORY_POPULATION_SKILL_PROFILE_INVALID');
      continue;
    }
    if (!isId(raw.profileId) || profileIds.has(raw.profileId)) errors.push('TERRITORY_POPULATION_SKILL_PROFILE_ID_INVALID');
    if (isId(raw.profileId)) profileIds.add(raw.profileId);
    if (!isCount(raw.count) || raw.count < 1) errors.push('TERRITORY_POPULATION_SKILL_PROFILE_COUNT_INVALID');
    else sum += raw.count;
    if (!Array.isArray(raw.skills) || raw.skills.length > 128) {
      errors.push('TERRITORY_POPULATION_SKILL_PROFILE_SKILLS_INVALID');
      continue;
    }
    const keys = new Set<string>();
    for (const skill of raw.skills) {
      if (!isRecord(skill) || Object.keys(skill).some(key => ![
        'id', 'name', 'description', 'type', 'tier', 'subTier', 'currentEP',
        'category', 'subCategory', 'qualityTier', 'proficiency',
      ].includes(key))
        || typeof skill.id !== 'string' || !ID_PATTERN.test(skill.id)
        || typeof skill.name !== 'string' || !skill.name.trim() || skill.name.length > 80
        || typeof skill.description !== 'string' || skill.description.length > 500
        || !Object.values(SkillType).includes(skill.type as SkillType)
        || typeof skill.tier !== 'number' || !Number.isInteger(skill.tier) || skill.tier < 0 || skill.tier > 12
        || typeof skill.subTier !== 'number' || !Number.isInteger(skill.subTier) || skill.subTier < 0 || skill.subTier > 4
        || typeof skill.currentEP !== 'number' || !Number.isFinite(skill.currentEP) || skill.currentEP < 0
        || skill.category !== undefined && (typeof skill.category !== 'string' || !skill.category.trim() || skill.category.length > 80)
        || skill.subCategory !== undefined && (typeof skill.subCategory !== 'string' || !skill.subCategory.trim() || skill.subCategory.length > 80)
        || (skill.category === undefined) !== (skill.subCategory === undefined)
        || skill.qualityTier !== undefined && (typeof skill.qualityTier !== 'number' || !Number.isInteger(skill.qualityTier) || skill.qualityTier < 1 || skill.qualityTier > 5)
        || skill.proficiency !== undefined && (typeof skill.proficiency !== 'number' || !Number.isFinite(skill.proficiency) || skill.proficiency < 0 || skill.proficiency > 100)) {
        errors.push('TERRITORY_POPULATION_SKILL_PROFILE_SKILL_INVALID');
        continue;
      }
      try {
        assertWorldTextAllowed(skill.name, '人口技能名称');
        assertWorldTextAllowed(skill.description, '人口技能说明');
        if (skill.category) assertWorldTextAllowed(skill.category, '人口技能类别');
        if (skill.subCategory) assertWorldTextAllowed(skill.subCategory, '人口技能子类别');
      } catch {
        errors.push('TERRITORY_POPULATION_SKILL_PROFILE_SKILL_TEXT_FORBIDDEN');
      }
      const key = [
        skill.id, skill.name, skill.description, skill.type, skill.category || '', skill.subCategory || '',
        skill.tier, skill.subTier, skill.currentEP,
        skill.qualityTier ?? '', skill.proficiency ?? '',
      ].join('|');
      if (keys.has(key)) errors.push('TERRITORY_POPULATION_SKILL_PROFILE_DUPLICATE_SKILL');
      keys.add(key);
    }
  }
  if (sum !== total) errors.push('TERRITORY_POPULATION_SKILL_PROFILE_TOTAL_MISMATCH');
}

export function validateTerritoryPopulationState(value: unknown, expected: {
  territoryId: string;
  territoryKind: PopulationTerritoryKind;
}): TerritoryPopulationValidation {
  const errors: string[] = [];
  if (!isRecord(value) || Object.keys(value).some(key => ![
    'schemaVersion', 'rulesetId', 'territoryId', 'territoryKind', 'revision', 'totalPopulationCount',
    'genderDistribution', 'ageInDaysDistribution', 'unassessedAgeCount', 'charmValueDistribution',
    'unassessedCharmCount', 'cultivationTierDistribution', 'spiritTierDistribution',
    'combatStatDistribution', 'aptitudeTierDistribution', 'skillProfileDistribution',
    'unassessedSkillProfileCount', 'updatedAtWorldHours', 'updatedByCharacterId',
    'sourceEventId', 'transitions',
  ].includes(key))) return { ok: false, errors: ['TERRITORY_POPULATION_OBJECT_INVALID'] };

  const state = value as unknown as TerritoryPopulationStateV1;
  if (state.schemaVersion !== 1 || state.rulesetId !== TERRITORY_POPULATION_RULESET_V1.id) {
    errors.push('TERRITORY_POPULATION_SCHEMA_INVALID');
  }
  if (state.territoryId !== expected.territoryId || !isId(state.territoryId)
    || state.territoryKind !== expected.territoryKind) errors.push('TERRITORY_POPULATION_TARGET_MISMATCH');
  if (!Number.isSafeInteger(state.revision) || state.revision < 1) errors.push('TERRITORY_POPULATION_REVISION_INVALID');
  if (!isCount(state.totalPopulationCount)) errors.push('TERRITORY_POPULATION_TOTAL_INVALID');
  const total = isCount(state.totalPopulationCount) ? state.totalPopulationCount : 0;

  validateFixedDistribution(state.genderDistribution, total, GENDERS, 'GENDER', errors);
  validateValueDistribution(state.ageInDaysDistribution, TERRITORY_POPULATION_RULESET_V1.maximumAgeInDays,
    state.unassessedAgeCount, total, 'AGE_IN_DAYS', errors);
  validateValueDistribution(state.charmValueDistribution, TERRITORY_POPULATION_RULESET_V1.maximumCharmValue,
    state.unassessedCharmCount, total, 'CHARM', errors);
  validateFixedDistribution(state.cultivationTierDistribution, total, TIER_KEYS, 'CULTIVATION', errors);
  validateFixedDistribution(state.spiritTierDistribution, total, TIER_KEYS, 'SPIRIT', errors);
  validateCombatDistribution(state.combatStatDistribution, total, errors);
  validateAptitudeDistribution(state.aptitudeTierDistribution, total, errors);
  validateSkillProfiles(state.skillProfileDistribution, state.unassessedSkillProfileCount, total, errors);

  if (!isWorldHour(state.updatedAtWorldHours) || !isId(state.updatedByCharacterId) || !isId(state.sourceEventId)) {
    errors.push('TERRITORY_POPULATION_PROVENANCE_INVALID');
  }
  if (!Array.isArray(state.transitions) || state.transitions.length !== state.revision
    || state.transitions.length > 100_000) {
    errors.push('TERRITORY_POPULATION_TRANSITIONS_INVALID');
  } else {
    let nextRevision = 0;
    let previousTime = 0;
    const transitionIds = new Set<string>();
    for (const raw of state.transitions) {
      if (!raw || !isId(raw.transitionId) || transitionIds.has(raw.transitionId)
        || !['initialized', 'census-adjustment', 'profile-update'].includes(raw.transitionType)
        || raw.fromRevision !== nextRevision || raw.toRevision !== nextRevision + 1
        || !isId(raw.actorCharacterId) || !isWorldHour(raw.occurredAtWorldHours)
        || raw.occurredAtWorldHours < previousTime || !isId(raw.sourceEventId)) {
        errors.push('TERRITORY_POPULATION_TRANSITION_INVALID');
        continue;
      }
      transitionIds.add(raw.transitionId);
      nextRevision = raw.toRevision;
      previousTime = raw.occurredAtWorldHours;
    }
    if (nextRevision !== state.revision
      || (state.transitions.length && previousTime !== state.updatedAtWorldHours)) {
      errors.push('TERRITORY_POPULATION_TRANSITION_HISTORY_MISMATCH');
    }
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)] };
}

function unknownCountMap(keys: readonly string[], unknownCount: number): Record<string, number> {
  return Object.fromEntries(keys.map(key => [key, 0 === Number(key) ? unknownCount : 0]));
}
function emptyCombatDistribution(total: number): Record<CohortCombatAttribute, Record<string, number>> {
  const buckets = Array.from({ length: 65 }, (_, index) =>
    [`${Math.floor(index / 5)}:${index % 5}`, index === 0 ? total : 0] as const);
  return Object.fromEntries(COMBAT_ATTRIBUTES.map(attribute => [attribute, Object.fromEntries(buckets)])) as Record<CohortCombatAttribute, Record<string, number>>;
}
function emptyAptitudes(total: number): CohortAptitudeDistribution {
  return Object.fromEntries(APTITUDES.map(aptitude => [
    aptitude, Object.fromEntries(APTITUDE_KEYS.map(key => [key, key === '0' ? total : 0])),
  ])) as unknown as CohortAptitudeDistribution;
}

export function createInitialTerritoryPopulationState(input: {
  territoryId: string;
  territoryKind: PopulationTerritoryKind;
  totalPopulationCount: number;
  actorCharacterId: string;
  occurredAtWorldHours: number;
  sourceEventId: string;
}): TerritoryPopulationStateV1 {
  if (!isId(input.territoryId) || !['country', 'city'].includes(input.territoryKind)
    || !isCount(input.totalPopulationCount) || !isId(input.actorCharacterId)
    || !isWorldHour(input.occurredAtWorldHours) || !isId(input.sourceEventId)) {
    throw new Error('TERRITORY_POPULATION_INITIALIZATION_INPUT_INVALID');
  }
  const transition: TerritoryPopulationTransitionV1 = {
    transitionId: input.sourceEventId,
    transitionType: 'initialized',
    fromRevision: 0,
    toRevision: 1,
    actorCharacterId: input.actorCharacterId,
    occurredAtWorldHours: input.occurredAtWorldHours,
    sourceEventId: input.sourceEventId,
  };
  const total = input.totalPopulationCount;
  return {
    schemaVersion: 1,
    rulesetId: TERRITORY_POPULATION_RULESET_V1.id,
    territoryId: input.territoryId,
    territoryKind: input.territoryKind,
    revision: 1,
    totalPopulationCount: total,
    genderDistribution: { 男性: 0, 女性: 0, 未知: total },
    ageInDaysDistribution: {},
    unassessedAgeCount: total,
    charmValueDistribution: {},
    unassessedCharmCount: total,
    cultivationTierDistribution: unknownCountMap(TIER_KEYS, total),
    spiritTierDistribution: unknownCountMap(TIER_KEYS, total),
    combatStatDistribution: emptyCombatDistribution(total),
    aptitudeTierDistribution: emptyAptitudes(total),
    skillProfileDistribution: [],
    unassessedSkillProfileCount: total,
    updatedAtWorldHours: input.occurredAtWorldHours,
    updatedByCharacterId: input.actorCharacterId,
    sourceEventId: input.sourceEventId,
    transitions: [transition],
  };
}

export function validateTerritoryPopulationWorldGraph(worldCountries: readonly Country[]): TerritoryPopulationValidation {
  let countries: Country[];
  try { countries = normalizeWorldGraphIds([...worldCountries]); }
  catch { return { ok: false, errors: ['TERRITORY_POPULATION_WORLD_GRAPH_INVALID'] }; }
  const factions = allWorldFactions(countries);
  if (new Set(factions.map(row => row.id)).size !== factions.length) {
    return { ok: false, errors: ['TERRITORY_POPULATION_WORLD_FACTION_ID_AMBIGUOUS'] };
  }
  const errors: string[] = [];
  for (const country of countries) {
    const countryPopulation = (country as Country & { territoryPopulation?: TerritoryPopulationStateV1 }).territoryPopulation;
    if (countryPopulation !== undefined) {
      errors.push(...validateTerritoryPopulationState(countryPopulation, {
        territoryId: country.id, territoryKind: 'country',
      }).errors);
    }
    for (const city of country.cities || []) {
      const cityPopulation = (city as typeof city & { territoryPopulation?: TerritoryPopulationStateV1 }).territoryPopulation;
      if (cityPopulation !== undefined) {
        errors.push(...validateTerritoryPopulationState(cityPopulation, {
          territoryId: city.id, territoryKind: 'city',
        }).errors);
        if (typeof city.population === 'number' && city.population !== cityPopulation.totalPopulationCount) {
          errors.push('TERRITORY_POPULATION_CITY_COUNT_READMODEL_MISMATCH');
        }
      }
    }
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)] };
}

export function getTerritoryPopulationSnapshot(input: {
  worldCountries: readonly Country[];
  territoryId: string;
  territoryKind: PopulationTerritoryKind;
}): TerritoryPopulationStateV1 | undefined {
  const matches: TerritoryPopulationStateV1[] = [];
  let targetCount = 0;
  for (const country of input.worldCountries) {
    if (input.territoryKind === 'country' && country.id === input.territoryId) {
      targetCount += 1;
      if ((country as Country & { territoryPopulation?: TerritoryPopulationStateV1 }).territoryPopulation) {
        matches.push((country as Country & { territoryPopulation: TerritoryPopulationStateV1 }).territoryPopulation);
      }
    }
    if (input.territoryKind === 'city') for (const city of country.cities || []) {
      if (city.id === input.territoryId) {
        targetCount += 1;
        if ((city as typeof city & { territoryPopulation?: TerritoryPopulationStateV1 }).territoryPopulation) {
          matches.push((city as typeof city & { territoryPopulation: TerritoryPopulationStateV1 }).territoryPopulation);
        }
      }
    }
  }
  if (targetCount > 1 || matches.length > 1) throw new Error('TERRITORY_POPULATION_TARGET_AMBIGUOUS');
  return matches.length ? structuredClone(matches[0]) : undefined;
}

export function getTerritoryPopulationCount(state: TerritoryPopulationStateV1 | undefined): number {
  return state && isCount(state.totalPopulationCount) ? state.totalPopulationCount : 0;
}


export type TerritoryPopulationPatchV1 = Pick<TerritoryPopulationStateV1,
  | 'totalPopulationCount'
  | 'genderDistribution'
  | 'ageInDaysDistribution'
  | 'unassessedAgeCount'
  | 'charmValueDistribution'
  | 'unassessedCharmCount'
  | 'cultivationTierDistribution'
  | 'spiritTierDistribution'
  | 'combatStatDistribution'
  | 'aptitudeTierDistribution'
  | 'skillProfileDistribution'
  | 'unassessedSkillProfileCount'
>;

/** Pure, event-backed population adjustment; callers must provide reconciled new distributions. */
export function applyTerritoryPopulationPatch(input: {
  current: TerritoryPopulationStateV1;
  patch: TerritoryPopulationPatchV1;
  transitionType: Exclude<TerritoryPopulationTransitionV1['transitionType'], 'initialized'>;
  actorCharacterId: string;
  occurredAtWorldHours: number;
  sourceEventId: string;
}): TerritoryPopulationStateV1 {
  const currentValidation = validateTerritoryPopulationState(input.current, {
    territoryId: input.current.territoryId,
    territoryKind: input.current.territoryKind,
  });
  if (!currentValidation.ok) {
    throw new Error(`TERRITORY_POPULATION_CURRENT_INVALID:${currentValidation.errors.join(';')}`);
  }
  if (!isId(input.actorCharacterId) || !isWorldHour(input.occurredAtWorldHours)
    || input.occurredAtWorldHours < input.current.updatedAtWorldHours || !isId(input.sourceEventId)) {
    throw new Error('TERRITORY_POPULATION_PATCH_PROVENANCE_INVALID');
  }
  const allowed = [
    'totalPopulationCount', 'genderDistribution', 'ageInDaysDistribution', 'unassessedAgeCount',
    'charmValueDistribution', 'unassessedCharmCount', 'cultivationTierDistribution',
    'spiritTierDistribution', 'combatStatDistribution', 'aptitudeTierDistribution',
    'skillProfileDistribution', 'unassessedSkillProfileCount',
  ];
  const keys = Object.keys(input.patch);
  if (!keys.length || keys.some(key => !allowed.includes(key))) {
    throw new Error('TERRITORY_POPULATION_PATCH_FIELDS_INVALID');
  }
  const changed = keys.filter(key => JSON.stringify(
    (input.current as unknown as Record<string, unknown>)[key] ?? null,
  ) !== JSON.stringify((input.patch as unknown as Record<string, unknown>)[key] ?? null));
  if (!changed.length) throw new Error('TERRITORY_POPULATION_PATCH_NO_CHANGE');

  const nextRevision = input.current.revision + 1;
  const transition: TerritoryPopulationTransitionV1 = {
    transitionId: input.sourceEventId,
    transitionType: input.transitionType,
    fromRevision: input.current.revision,
    toRevision: nextRevision,
    actorCharacterId: input.actorCharacterId,
    occurredAtWorldHours: input.occurredAtWorldHours,
    sourceEventId: input.sourceEventId,
  };
  const next: TerritoryPopulationStateV1 = {
    ...input.current,
    ...input.patch,
    revision: nextRevision,
    updatedAtWorldHours: input.occurredAtWorldHours,
    updatedByCharacterId: input.actorCharacterId,
    sourceEventId: input.sourceEventId,
    transitions: [...input.current.transitions, transition],
  };
  const validation = validateTerritoryPopulationState(next, {
    territoryId: next.territoryId,
    territoryKind: next.territoryKind,
  });
  if (!validation.ok) {
    throw new Error(`TERRITORY_POPULATION_PATCH_INVALID:${validation.errors.join(';')}`);
  }
  return next;
}
