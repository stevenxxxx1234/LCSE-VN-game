import { EquipmentSlot, FemaleBodyType, MaleBodyType, SkillType, type Character, type Faction, type Item, type Location, type PlayerAssets, type Skill } from '../types';
import { assertGeneratedWorldPayload, assertWorldTextAllowed } from './worldContentPolicy';
import { ABILITY_CATEGORY_CATALOG, type AbilityRecord } from './abilityCatalog';
import { normalizeTechniqueLoadout, techniqueRuntimeSlotForAbility, type TechniqueLoadoutV1 } from './techniqueRules';
import { validateTerritorialAffiliationRecords, type TerritorialAffiliationRecord } from './territorialAffiliationRules';
import { normalizeInventoryItems } from './itemOwnership';
import type {
  FactionMembershipProgramKind,
  FactionMembershipPolicy,
  FactionMembershipQualificationEvidence,
  FactionMembershipContributionReceipt,
} from './factionMembershipRules';
import {
  restoreFactionMembershipRecordFromCohort,
  validateFactionMembershipPolicy,
} from './factionMembershipRules';
import type { FactionRoleKind, FactionRoleAssignment } from './factionIdentityRules';
import type { FactionPositionTier } from './factionPositionRules';
import { allWorldFactions } from './worldTerritory';

export const FACTION_COHORT_RULESET_V1 = Object.freeze({
  id: 'faction-cohort-v1',
  version: 1,
  maximumCohortCount: 1_000_000_000,
  maximumCohortRecordsPerFaction: 20_000,
  maximumDistributionBuckets: 32,
  maximumContributionPoints: Number.MAX_SAFE_INTEGER,
  maximumContributionReceipts: 100_000,
  maximumCurrencyPerMemberPerWorldDay: Number.MAX_SAFE_INTEGER,
} as const);

export type CohortGender = '男性' | '女性' | '未知';
export type CohortAptitude =
  | 'cultivation' | 'spirit' | 'enlightenment'
  | 'strength' | 'agility' | 'constitution' | 'charm'
  | 'goldAffinity' | 'woodAffinity' | 'waterAffinity' | 'fireAffinity'
  | 'earthAffinity' | 'windAffinity' | 'thunderAffinity';
export type CohortCombatAttribute =
  | 'enlightenment' | 'strength' | 'agility' | 'constitution'
  | 'goldControl' | 'woodControl' | 'waterControl' | 'fireControl'
  | 'earthControl' | 'windControl' | 'thunderControl';
/** Exact base Character Skill plus every optional AbilityRecord runtime/provenance field. */
export type CohortSkillProfileSkillV1 = Skill & Partial<Omit<AbilityRecord, keyof Skill>>;

export interface CohortSkillProfileV1 {
  profileId: string;
  count: number;
  skills: CohortSkillProfileSkillV1[];
}

/** Exact non-scheduled Character.Profession fields used for qualification filtering. */
export interface CohortProfessionSnapshotV1 {
  id: string;
  name: string;
  description: string;
  type: SkillType;
  tier: number;
  annualSalary: number;
  employerName: string;
}

export interface CohortProfessionProfileV1 {
  profileId: string;
  count: number;
  professions: CohortProfessionSnapshotV1[];
}

/** Exact Character-owned value containers; empty is a deliberate snapshot, not a missing default. */
export interface CharacterLifeSupportHistoryEntryV1 {
  id: string;
  occurredAtHours: number;
  action: 'cultivation' | 'longevity_search';
  description: string;
}

export interface MemberCohortCharacterSnapshotV1 {
  /** Character value fields not represented by cohort demographics or combat attributes. */
  description: Character['description'];
  personalityTraitsText: Character['personalityTraitsText'];
  motivation: Character['motivation'];
  preferences: Character['preferences'];
  /** Total lifespan is derived from this bonus using the existing numeric rules. */
  lifespanBonusDays: number;
  lifeSupportHistory: CharacterLifeSupportHistoryEntryV1[];
  /** Exact active technique selection; knowing an ability does not imply equipping it. */
  activeCultivationMethodId?: string;
  activeSpiritMethodId?: string;
  activeDefenseTechniqueId?: string;
  activeMovementTechniqueId?: string;
  activeTechniqueLoadout?: TechniqueLoadoutV1;
  /** Independent A-layer resident/citizen/military facts. */
  territorialAffiliations?: TerritorialAffiliationRecord[];
  height: Character['height'];
  location?: Location;
  assets: PlayerAssets;
  equipment: Character['equipment'];
  /** Exact inventory is committed to CharacterInventoryStore, not embedded in Character. */
  inventoryItems: Item[];
}

/** Full, per-individual B-layer ledger required to materialize without dropping history. */
export interface MemberCohortMembershipSnapshotV1 {
  highestTierAttained: 1 | 2 | 3 | 4 | 5;
  updatedAtHours: number;
  contributionPoints: number;
  lifetimeSpend: number;
  serviceHours: number;
  attendanceCount: number;
  qualificationEvidence: FactionMembershipQualificationEvidence;
  contributionReceipts: FactionMembershipContributionReceipt[];
  /** Exact cohort-level contribution receipt IDs transferred with this person's B-layer ledger. */
  cohortContributionReceiptIds: string[];
}

/** Exact school-course enrollment quota, separate from B-layer membership and C-layer employment. */
export interface MemberCohortCourseEnrollmentSnapshotV1 {
  annualStudyYear: number;
  annualStudyTierUsed: number;
}

/** Exact C-layer appointment snapshot; never reconstructed from a title string alone. */
export interface MemberCohortPositionSnapshotV1 {
  roleKind: Exclude<FactionRoleKind, 'employee'>;
  title: string;
  assignedAtHours?: number;
  source?: FactionRoleAssignment['source'];
  organizationPositionTier?: FactionPositionTier;
  highestOrganizationPositionTier?: FactionPositionTier;
  organizationPositionPolicyVersion?: 1;
  organizationPositionContributionPoints?: number;
  organizationPositionServiceHours?: number;
  organizationPositionAttendanceCount?: number;
}

export interface CohortIndividualProfileBaseV1 {
  /** Stable joint profile identity; all fields below describe the same people. */
  profileId: string;
  count: number;
  sourceEventId: string;
  createdAtWorldHours: number;
  gender: CohortGender;
  ageInDays: number | null;
  charmValue: number | null;
  /** Optional exact body archetype; PRE-07 materialization requires it to reproduce derived Charm. */
  bodyType?: MaleBodyType | FemaleBodyType;
  cultivationTier: number;
  cultivationSubTier?: number;
  spiritTier: number;
  spiritSubTier?: number;
  combatStats: Record<CohortCombatAttribute, { tier: number; subTier: number }>;
  /** null means not assessed; 1–5 are the real Character AptitudeStat tiers. */
  aptitudes: Record<CohortAptitude, number | null>;
  skillsAssessed: boolean;
  skills: CohortSkillProfileSkillV1[];
  professionsAssessed: boolean;
  professions: CohortProfessionSnapshotV1[];
}

export interface MemberCohortIndividualizationProfileV1 extends CohortIndividualProfileBaseV1 {
  membershipTier: number;
  membershipStatus: 'active' | 'suspended';
  joinedAtHours: number;
  /** Required for V444 materialization; older V441/V443 cohort profiles remain readable without it. */
  membershipSnapshot?: MemberCohortMembershipSnapshotV1;
  /** Distinguishes a verified empty employment list from an unassessed one. */
  employmentContractsAssessed?: boolean;
  /** Exact independent C-layer employment contracts; separate from profession qualifications and B membership. */
  employmentContracts?: Character['professions'];
  /** Required for school-student materialization; preserves the separate Faction.enrollments quota. */
  enrollmentSnapshot?: MemberCohortCourseEnrollmentSnapshotV1;
  /** Complete, explicit A-layer data required before an aggregate B member can become a Character. */
  characterSnapshot?: MemberCohortCharacterSnapshotV1;
  positionId: string | null;
  positionSnapshot?: MemberCohortPositionSnapshotV1;
  /** Missing means the host Faction; explicit branch IDs remain independently addressable. */
  organizationUnitFactionId?: string;
}

export interface UnitCohortIndividualizationProfileV1 extends CohortIndividualProfileBaseV1 {
  militaryRank: number;
  equipmentSetId: string | null;
  supplyStatus: 'supplied' | 'undersupplied' | 'critical';
}
export type FactionMemberKind =
  | 'ordinary'
  | 'student'
  | 'sect-disciple'
  | 'commercial-subscriber'
  | 'association-member'
  | 'party-member';

export interface CohortGenderDistribution {
  男性: number;
  女性: number;
  未知: number;
}

export type TierCountDistribution = Record<string, number>;

export type CohortAptitudeDistribution = Record<CohortAptitude, TierCountDistribution>;

export interface MemberCohortPositionDistributionRowV1 {
  positionId: string;
  titleSnapshot: string;
  organizationUnitFactionId: string;
  count: number;
}

export interface MemberCohortContributionReceiptV1 {
  receiptId: string;
  sourceEventId: string;
  contributionPoints: number;
  occurredAtWorldHours: number;
  description: string;
}

export interface MemberCohortV1 {
  schemaVersion: 1;
  rulesetId: typeof FACTION_COHORT_RULESET_V1.id;
  cohortId: string;
  factionId: string;
  /** Branch/sub-unit Faction where this cohort is organized; absent means host Faction. */
  organizationUnitFactionId?: string;
  programKind: FactionMembershipProgramKind;
  memberKind: FactionMemberKind;
  count: number;
  genderDistribution: CohortGenderDistribution;
  /** B-layer membership rank only (1–5); never the C-layer position grade. */
  membershipTierDistribution: TierCountDistribution;
  /** Current B-layer membership states; terminated records are archived outside the live cohort. */
  membershipStatusDistribution?: { active: number; suspended: number };
  /** Game-hour join-time buckets; unassessed members are counted separately. */
  joinedAtHoursDistribution?: Record<string, number>;
  unassessedJoinedAtCount?: number;
  /** 0 is unassessed/unknown, 1–12 are cultivation/spirit skill tiers. */
  cultivationTierDistribution: TierCountDistribution;
  spiritTierDistribution: TierCountDistribution;
  /** Combat attributes preserve main tier + sub-tier as an exact bucket key, e.g. "3:2"; "0:0" is unassessed. */
  combatStatDistribution: Record<CohortCombatAttribute, Record<string, number>>;
  /** Exact age/charm values; unassessed counts remain distinct from real zero values. */
  ageInDaysDistribution: Record<string, number>;
  unassessedAgeCount: number;
  charmValueDistribution: Record<string, number>;
  unassessedCharmCount: number;
  skillProfileDistribution: CohortSkillProfileV1[];
  unassessedSkillProfileCount: number;
  professionProfileDistribution?: CohortProfessionProfileV1[];
  unassessedProfessionProfileCount?: number;
  /** Optional joint profile index. Marginal distributions are never used to fabricate individual records. */
  individualizationProfiles?: MemberCohortIndividualizationProfileV1[];
  unprofiledIndividualizationCount?: number;
  /** Each aptitude distribution covers all 14 game aptitudes; 0=unknown and 1–5=aptitude tier. */
  aptitudeTierDistribution: CohortAptitudeDistribution;
  positionDistribution: MemberCohortPositionDistributionRowV1[];
  unassignedPositionCount: number;
  contributionPointsTotal: number;
  contributionReceipts: MemberCohortContributionReceiptV1[];
  startedAtWorldHours: number;
  updatedAtWorldHours: number;
  updatedByCharacterId: string;
  sourceEventId: string;
  revision: number;
}

export type UnitCategory =
  | 'melee'
  | 'ranged'
  | 'defense'
  | 'support'
  | 'medical'
  | 'reconnaissance'
  | 'special';
export type UnitCombatRole =
  | 'frontline'
  | 'ranged'
  | 'defense'
  | 'support'
  | 'medical'
  | 'reconnaissance'
  | 'special';
export type UnitMovementCapability = 'land' | 'water' | 'air' | 'space';

export interface UnitAptitudeRequirementV1 {
  aptitude: CohortAptitude;
  minimumTier: number;
}

export interface UnitSkillRequirementV1 {
  skillType: SkillType;
  minimumTier: number;
  minimumSubTier: number;
}

export interface UnitMedicineSupplyV1 {
  itemId: string;
  quantityPerMember: number;
}

export interface UnitTemplateV1 {
  schemaVersion: 1;
  templateId: string;
  factionId: string;
  name: string;
  description: string;
  category: UnitCategory;
  combatRole: UnitCombatRole;
  requiredGender: '不限' | '男性' | '女性';
  requiredCultivationTier: number;
  requiredSpiritTier: number;
  requiredAptitudes: UnitAptitudeRequirementV1[];
  requiredSkills: UnitSkillRequirementV1[];
  equipmentItemIds: string[];
  techniqueItemIds: string[];
  medicineSupply: UnitMedicineSupplyV1[];
  movementCapabilities: UnitMovementCapability[];
  recruitmentCostPerMember: number;
  trainingCostPerMember: number;
  salaryPerMemberPerWorldDay: number;
  maintenanceCostPerMemberPerWorldDay: number;
  active: boolean;
  createdAtWorldHours: number;
  createdByCharacterId: string;
  sourceEventId: string;
  revision: number;
}

export interface UnitContributionReceiptV1 {
  receiptId: string;
  sourceEventId: string;
  kind: 'verified-battle' | 'verified-mission' | 'verified-defense' | 'verified-medical-support';
  contributionPoints: number;
  occurredAtWorldHours: number;
  description: string;
}

export interface UnitCohortV1 {
  schemaVersion: 1;
  rulesetId: typeof FACTION_COHORT_RULESET_V1.id;
  cohortId: string;
  factionId: string;
  unitTemplateId: string;
  count: number;
  /** Military unit ranks (1–5), independent from B membership and C job positions. */
  militaryRankDistribution: TierCountDistribution;
  genderDistribution: CohortGenderDistribution;
  cultivationTierDistribution: TierCountDistribution;
  spiritTierDistribution: TierCountDistribution;
  combatStatDistribution: Record<CohortCombatAttribute, Record<string, number>>;
  ageInDaysDistribution: Record<string, number>;
  unassessedAgeCount: number;
  charmValueDistribution: Record<string, number>;
  unassessedCharmCount: number;
  skillProfileDistribution: CohortSkillProfileV1[];
  unassessedSkillProfileCount: number;
  professionProfileDistribution?: CohortProfessionProfileV1[];
  unassessedProfessionProfileCount?: number;
  /** Optional joint profile index for safe filtering and later individualization. */
  individualizationProfiles?: UnitCohortIndividualizationProfileV1[];
  unprofiledIndividualizationCount?: number;
  aptitudeTierDistribution: CohortAptitudeDistribution;
  equipmentSetDistribution: Array<{ equipmentSetId: string; count: number }>;
  unassignedEquipmentCount: number;
  supplyStatusDistribution: {
    supplied: number;
    undersupplied: number;
    critical: number;
  };
  moraleBasisPoints: number;
  trainingBasisPoints: number;
  experienceTotalPoints: number;
  contributionPointsTotal: number;
  contributionReceipts: UnitContributionReceiptV1[];
  createdAtWorldHours: number;
  updatedAtWorldHours: number;
  updatedByCharacterId: string;
  sourceEventId: string;
  revision: number;
}

export interface FactionCohortValidationContext {
  hostFactionId: string;
  factionIds: ReadonlySet<string>;
  unitTemplates?: ReadonlyMap<string, UnitTemplateV1>;
  membershipPolicy?: FactionMembershipPolicy;
}

export interface CohortValidation {
  ok: boolean;
  errors: string[];
}

const STABLE_ID = /^[a-zA-Z0-9:._-]{3,180}$/;
const APTITUDES: readonly CohortAptitude[] = [
  'cultivation', 'spirit', 'enlightenment', 'strength', 'agility', 'constitution', 'charm',
  'goldAffinity', 'woodAffinity', 'waterAffinity', 'fireAffinity', 'earthAffinity', 'windAffinity', 'thunderAffinity',
];
const COMBAT_ATTRIBUTES: readonly CohortCombatAttribute[] = [
  'enlightenment', 'strength', 'agility', 'constitution',
  'goldControl', 'woodControl', 'waterControl', 'fireControl', 'earthControl', 'windControl', 'thunderControl',
];
const GENDERS: readonly CohortGender[] = ['男性', '女性', '未知'];
const MEMBER_KINDS: readonly FactionMemberKind[] = [
  'ordinary', 'student', 'sect-disciple', 'commercial-subscriber', 'association-member', 'party-member',
];
const MEMBER_KIND_BY_PROGRAM: Record<FactionMembershipProgramKind, FactionMemberKind> = {
  'school-student': 'student',
  'sect-member': 'sect-disciple',
  'commercial-subscriber': 'commercial-subscriber',
  'association-member': 'association-member',
  'party-member': 'party-member',
  'generic-member': 'ordinary',
};
const UNIT_CATEGORIES: readonly UnitCategory[] = [
  'melee', 'ranged', 'defense', 'support', 'medical', 'reconnaissance', 'special',
];
const UNIT_ROLES: readonly UnitCombatRole[] = [
  'frontline', 'ranged', 'defense', 'support', 'medical', 'reconnaissance', 'special',
];
const MOVEMENT: readonly UnitMovementCapability[] = ['land', 'water', 'air', 'space'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function isStableId(value: unknown): value is string {
  return typeof value === 'string' && STABLE_ID.test(value);
}
function isNonNegativeSafeInteger(value: unknown, maximum = Number.MAX_SAFE_INTEGER): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= maximum;
}
function isWorldHour(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
function checkFactionRef(errors: string[], id: unknown, label: string, context: FactionCohortValidationContext): void {
  if (!isStableId(id)) errors.push(`FACTION_COHORT_${label}_ID_INVALID`);
  else if (!context.factionIds.has(id)) errors.push(`FACTION_COHORT_${label}_NOT_FOUND`);
}
function validateCountMap(
  value: unknown,
  keys: readonly string[],
  expectedCount: number,
  label: string,
  errors: string[],
): void {
  if (!isRecord(value) || Object.keys(value).some(key => !keys.includes(key))
    || keys.some(key => !Object.prototype.hasOwnProperty.call(value, key))) {
    errors.push(`FACTION_COHORT_${label}_DISTRIBUTION_INVALID`);
    return;
  }
  let sum = 0;
  for (const key of keys) {
    const count = value[key];
    if (!isNonNegativeSafeInteger(count, FACTION_COHORT_RULESET_V1.maximumCohortCount)) {
      errors.push(`FACTION_COHORT_${label}_DISTRIBUTION_COUNT_INVALID`);
    } else sum += Number(count);
  }
  if (sum !== expectedCount) errors.push(`FACTION_COHORT_${label}_DISTRIBUTION_TOTAL_MISMATCH`);
}
function genderKeys(): string[] { return [...GENDERS]; }
function tierKeys(min: number, max: number): string[] {
  return Array.from({ length: max - min + 1 }, (_, index) => String(min + index));
}
function validateExactValueDistribution(
  value: unknown,
  unassessedCount: unknown,
  expectedCount: number,
  label: string,
  maximumValue: number,
  errors: string[],
): void {
  if (!isRecord(value) || !isNonNegativeSafeInteger(unassessedCount, FACTION_COHORT_RULESET_V1.maximumCohortCount)) {
    errors.push(`FACTION_COHORT_${label}_DISTRIBUTION_INVALID`);
    return;
  }
  let sum = unassessedCount;
  for (const [key, rawCount] of Object.entries(value)) {
    if (!/^\d{1,10}$/.test(key) || Number(key) > maximumValue
      || !isNonNegativeSafeInteger(rawCount, FACTION_COHORT_RULESET_V1.maximumCohortCount)) {
      errors.push(`FACTION_COHORT_${label}_DISTRIBUTION_VALUE_INVALID`);
    } else sum += rawCount;
  }
  if (sum !== expectedCount) errors.push(`FACTION_COHORT_${label}_DISTRIBUTION_TOTAL_MISMATCH`);
}

function validateCombatStatDistribution(
  value: unknown,
  expectedCount: number,
  label: string,
  errors: string[],
): void {
  if (!isRecord(value) || Object.keys(value).some(key => !COMBAT_ATTRIBUTES.includes(key as CohortCombatAttribute))
    || COMBAT_ATTRIBUTES.some(key => !Object.prototype.hasOwnProperty.call(value, key))) {
    errors.push(`FACTION_COHORT_${label}_COMBAT_DISTRIBUTION_INVALID`);
    return;
  }
  const validBuckets = new Set<string>();
  for (let tier = 0; tier <= 12; tier += 1) {
    for (let subTier = 0; subTier <= 4; subTier += 1) validBuckets.add(`${tier}:${subTier}`);
  }
  for (const attribute of COMBAT_ATTRIBUTES) {
    const distribution = value[attribute];
    if (!isRecord(distribution) || Object.keys(distribution).some(key => !validBuckets.has(key))) {
      errors.push(`FACTION_COHORT_${label}_${attribute.toUpperCase()}_COMBAT_BUCKET_INVALID`);
      continue;
    }
    let sum = 0;
    for (const rawCount of Object.values(distribution)) {
      if (!isNonNegativeSafeInteger(rawCount, FACTION_COHORT_RULESET_V1.maximumCohortCount)) {
        errors.push(`FACTION_COHORT_${label}_${attribute.toUpperCase()}_COMBAT_COUNT_INVALID`);
      } else sum += rawCount;
    }
    if (sum !== expectedCount) errors.push(`FACTION_COHORT_${label}_${attribute.toUpperCase()}_COMBAT_TOTAL_MISMATCH`);
  }
}

function validateSkillProfileDistribution(
  profiles: unknown,
  unassessedCount: unknown,
  expectedCount: number,
  label: string,
  errors: string[],
): void {
  if (!Array.isArray(profiles) || profiles.length > FACTION_COHORT_RULESET_V1.maximumDistributionBuckets
    || !isNonNegativeSafeInteger(unassessedCount, FACTION_COHORT_RULESET_V1.maximumCohortCount)) {
    errors.push(`FACTION_COHORT_${label}_SKILL_PROFILES_INVALID`);
    return;
  }
  const profileIds = new Set<string>();
  let total = unassessedCount;
  for (const raw of profiles) {
    if (!isRecord(raw) || Object.keys(raw).some(key => !['profileId', 'count', 'skills'].includes(key))) {
      errors.push(`FACTION_COHORT_${label}_SKILL_PROFILE_INVALID`);
      continue;
    }
    if (!isStableId(raw.profileId) || profileIds.has(raw.profileId)) errors.push(`FACTION_COHORT_${label}_SKILL_PROFILE_ID_INVALID`);
    if (isStableId(raw.profileId)) profileIds.add(raw.profileId);
    if (!isNonNegativeSafeInteger(raw.count, FACTION_COHORT_RULESET_V1.maximumCohortCount) || raw.count < 1) {
      errors.push(`FACTION_COHORT_${label}_SKILL_PROFILE_COUNT_INVALID`);
    } else total += raw.count;
    if (!Array.isArray(raw.skills) || raw.skills.length > 128) {
      errors.push(`FACTION_COHORT_${label}_SKILL_PROFILE_SKILLS_INVALID`);
      continue;
    }
    const skillKeys = new Set<string>();
    for (const skill of raw.skills) {
      if (!isRecord(skill) || Object.keys(skill).some(key => ![
        'id', 'name', 'description', 'type', 'tier', 'subTier', 'currentEP',
        'category', 'subCategory', 'qualityTier', 'proficiency',
        'source', 'sourceBookIds', 'learnedAtHours', 'lastUsedAtHours',
        'cooldownHours', 'resourceCost', 'slotIndex', 'uses', 'requiresCultivation',
        'prerequisiteAbilityIds', 'effectProfile', 'taughtByCharacterId', 'sourceFactionId',
        'damageMode', 'elementalAffinity', 'minimumAptitudeTier', 'minimumCultivationTier',
        'requiredProfessionCategory', 'minimumProfessionTier', 'learningSources',
        'progressionModelVersion', 'potentialTier', 'masteryRealm', 'creditedUseCount',
        'minimumEnlightenmentTier', 'definitionId', 'definitionVersion', 'templateId',
        'templateVersion', 'effectMode', 'effectScope', 'techniqueModeOrigin',
        'femaleOnly', 'dualCultivation', 'femaleNpcOnly', 'techniqueMetadataInvalid',
      ].includes(key))
        || !isStableId(skill.id)
        || typeof skill.name !== 'string' || !skill.name.trim() || skill.name.length > 80
        || typeof skill.description !== 'string' || skill.description.length > 500
        || !Object.values(SkillType).includes(skill.type as SkillType)
        || typeof skill.tier !== 'number' || !Number.isInteger(skill.tier) || skill.tier < 0 || skill.tier > 12
        || typeof skill.subTier !== 'number' || !Number.isInteger(skill.subTier) || skill.subTier < 0 || skill.subTier > 4
        || typeof skill.currentEP !== 'number' || !Number.isFinite(skill.currentEP) || skill.currentEP < 0
        || skill.category !== undefined && (typeof skill.category !== 'string' || !ABILITY_CATEGORY_CATALOG.some(row => row.id === skill.category))
        || skill.subCategory !== undefined && (typeof skill.subCategory !== 'string' || skill.subCategory.length > 80)
        || (skill.category === undefined) !== (skill.subCategory === undefined)
        || skill.qualityTier !== undefined && (typeof skill.qualityTier !== 'number' || !Number.isInteger(skill.qualityTier) || skill.qualityTier < 1 || skill.qualityTier > 5)
        || skill.proficiency !== undefined && (typeof skill.proficiency !== 'number' || !Number.isFinite(skill.proficiency) || skill.proficiency < 0 || skill.proficiency > 100)) {
        errors.push(`FACTION_COHORT_${label}_SKILL_PROFILE_SKILL_INVALID`);
        continue;
      }
      if (skill.source !== undefined && ![
        '书籍', '传授', '自创', '悟道', '初始', '势力课程', '势力传承', '商店研修', '遗迹研修',
      ].includes(String(skill.source))
        || skill.sourceBookIds !== undefined && (!Array.isArray(skill.sourceBookIds)
          || skill.sourceBookIds.length > 200 || skill.sourceBookIds.some(id => !isStableId(id)))
        || skill.learnedAtHours !== undefined && !isWorldHour(skill.learnedAtHours)
        || skill.lastUsedAtHours !== undefined && !isWorldHour(skill.lastUsedAtHours)
        || skill.cooldownHours !== undefined && (typeof skill.cooldownHours !== 'number' || !Number.isFinite(skill.cooldownHours) || skill.cooldownHours < 0)
        || skill.resourceCost !== undefined && (typeof skill.resourceCost !== 'number' || !Number.isFinite(skill.resourceCost) || skill.resourceCost < 0)
        || skill.slotIndex !== undefined && skill.slotIndex !== null && (typeof skill.slotIndex !== 'number' || !Number.isInteger(skill.slotIndex) || skill.slotIndex < 1 || skill.slotIndex > 5)
        || skill.uses !== undefined && !isNonNegativeSafeInteger(skill.uses)
        || skill.requiresCultivation !== undefined && typeof skill.requiresCultivation !== 'boolean'
        || skill.prerequisiteAbilityIds !== undefined && (!Array.isArray(skill.prerequisiteAbilityIds)
          || skill.prerequisiteAbilityIds.length > 32 || skill.prerequisiteAbilityIds.some(id => !isStableId(id)))
        || skill.effectProfile !== undefined && (!isRecord(skill.effectProfile)
          || Object.entries(skill.effectProfile).some(([key, value]) => !/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)
            || !(typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value)
              || typeof value === 'string' && value.length <= 120)))
        || skill.damageMode !== undefined && !['physical', 'energy', 'dual'].includes(String(skill.damageMode))
        || skill.elementalAffinity !== undefined && (!Array.isArray(skill.elementalAffinity)
          || skill.elementalAffinity.length > 7 || skill.elementalAffinity.some(value => !['金', '木', '水', '火', '土', '风', '雷'].includes(value)))
        || skill.minimumAptitudeTier !== undefined && (typeof skill.minimumAptitudeTier !== 'number' || !Number.isInteger(skill.minimumAptitudeTier) || skill.minimumAptitudeTier < 1 || skill.minimumAptitudeTier > 5)
        || skill.minimumCultivationTier !== undefined && (typeof skill.minimumCultivationTier !== 'number' || !Number.isInteger(skill.minimumCultivationTier) || skill.minimumCultivationTier < 1 || skill.minimumCultivationTier > 12)
        || skill.requiredProfessionCategory !== undefined && !ABILITY_CATEGORY_CATALOG.some(row => row.id === skill.requiredProfessionCategory)
        || skill.minimumProfessionTier !== undefined && (typeof skill.minimumProfessionTier !== 'number' || !Number.isInteger(skill.minimumProfessionTier) || skill.minimumProfessionTier < 1 || skill.minimumProfessionTier > 12)
        || skill.minimumEnlightenmentTier !== undefined && (typeof skill.minimumEnlightenmentTier !== 'number' || !Number.isInteger(skill.minimumEnlightenmentTier) || skill.minimumEnlightenmentTier < 1 || skill.minimumEnlightenmentTier > 12)
        || skill.progressionModelVersion !== undefined && skill.progressionModelVersion !== 2
        || skill.potentialTier !== undefined && (typeof skill.potentialTier !== 'number' || !Number.isInteger(skill.potentialTier) || skill.potentialTier < 1 || skill.potentialTier > 12)
        || skill.masteryRealm !== undefined && (typeof skill.masteryRealm !== 'number' || !Number.isInteger(skill.masteryRealm) || skill.masteryRealm < 1 || skill.masteryRealm > 5)
        || skill.creditedUseCount !== undefined && !isNonNegativeSafeInteger(skill.creditedUseCount)
        || skill.definitionId !== undefined && !isStableId(skill.definitionId)
        || skill.definitionVersion !== undefined && !isNonNegativeSafeInteger(skill.definitionVersion)
        || skill.templateId !== undefined && !isStableId(skill.templateId)
        || skill.templateVersion !== undefined && !isNonNegativeSafeInteger(skill.templateVersion)
        || skill.effectMode !== undefined && !['active', 'passive'].includes(String(skill.effectMode))
        || skill.effectScope !== undefined && !['self', 'target', 'area', 'world'].includes(String(skill.effectScope))
        || skill.techniqueModeOrigin !== undefined && !['explicit-template', 'legacy-default'].includes(String(skill.techniqueModeOrigin))
        || skill.femaleOnly !== undefined && typeof skill.femaleOnly !== 'boolean'
        || skill.dualCultivation !== undefined && typeof skill.dualCultivation !== 'boolean'
        || skill.femaleNpcOnly !== undefined && typeof skill.femaleNpcOnly !== 'boolean'
        || skill.techniqueMetadataInvalid !== undefined && typeof skill.techniqueMetadataInvalid !== 'boolean') {
        errors.push(`FACTION_COHORT_${label}_SKILL_PROFILE_ABILITY_METADATA_INVALID`);
        continue;
      }
      if (skill.learningSources !== undefined && (!Array.isArray(skill.learningSources)
        || skill.learningSources.length > 50
        || skill.learningSources.some(source => !isRecord(source)
          || !isStableId(source.id)
          || !['book', 'faction_course', 'faction_technique', 'mentor', 'enlightenment', 'ruin', 'trade'].includes(String(source.kind))
          || typeof source.sourceId !== 'string' || !source.sourceId.trim() || source.sourceId.length > 160
          || !isWorldHour(source.acquiredAtHours)
          || source.actorCharacterId !== undefined && !isStableId(source.actorCharacterId)
          || source.organizationId !== undefined && !isStableId(source.organizationId)))) {
        errors.push(`FACTION_COHORT_${label}_SKILL_PROFILE_LEARNING_SOURCE_INVALID`);
        continue;
      }
      if (skill.taughtByCharacterId !== undefined && !isStableId(skill.taughtByCharacterId)
        || skill.sourceFactionId !== undefined && !isStableId(skill.sourceFactionId)) {
        errors.push(`FACTION_COHORT_${label}_SKILL_PROFILE_SOURCE_REFERENCE_INVALID`);
        continue;
      }
      try {
        assertWorldTextAllowed(skill.name, '聚合技能名称');
        assertWorldTextAllowed(skill.description, '聚合技能说明');
        if (skill.category) assertWorldTextAllowed(skill.category, '聚合技能类别');
        if (skill.subCategory) assertWorldTextAllowed(skill.subCategory, '聚合技能子类别');
      } catch {
        errors.push(`FACTION_COHORT_${label}_SKILL_PROFILE_SKILL_TEXT_FORBIDDEN`);
      }
      const key = JSON.stringify(skill);
      if (skillKeys.has(key)) errors.push(`FACTION_COHORT_${label}_SKILL_PROFILE_DUPLICATE_SKILL`);
      skillKeys.add(key);
    }
  }
  if (total !== expectedCount) errors.push(`FACTION_COHORT_${label}_SKILL_PROFILE_TOTAL_MISMATCH`);
}

function validateProfessionProfileDistribution(
  profiles: unknown,
  unassessedCount: unknown,
  expectedCount: number,
  label: string,
  errors: string[],
): void {
  if (!Array.isArray(profiles) || profiles.length > FACTION_COHORT_RULESET_V1.maximumDistributionBuckets
    || !isNonNegativeSafeInteger(unassessedCount, FACTION_COHORT_RULESET_V1.maximumCohortCount)) {
    errors.push(`FACTION_COHORT_${label}_PROFESSION_PROFILES_INVALID`);
    return;
  }
  const ids = new Set<string>();
  let total = unassessedCount;
  for (const raw of profiles) {
    if (!isRecord(raw) || Object.keys(raw).some(key => !['profileId', 'count', 'professions'].includes(key))) {
      errors.push(`FACTION_COHORT_${label}_PROFESSION_PROFILE_INVALID`);
      continue;
    }
    if (!isStableId(raw.profileId) || ids.has(raw.profileId)) errors.push(`FACTION_COHORT_${label}_PROFESSION_PROFILE_ID_INVALID`);
    if (isStableId(raw.profileId)) ids.add(raw.profileId);
    if (!isNonNegativeSafeInteger(raw.count, FACTION_COHORT_RULESET_V1.maximumCohortCount) || raw.count < 1) {
      errors.push(`FACTION_COHORT_${label}_PROFESSION_PROFILE_COUNT_INVALID`);
    } else total += raw.count;
    if (!Array.isArray(raw.professions) || raw.professions.length > 40) {
      errors.push(`FACTION_COHORT_${label}_PROFESSION_PROFILE_ROWS_INVALID`);
      continue;
    }
    const professionIds = new Set<string>();
    for (const profession of raw.professions) {
      if (!isRecord(profession) || Object.keys(profession).some(key => ![
        'id', 'name', 'description', 'type', 'tier', 'annualSalary', 'employerName',
      ].includes(key))
        || !isStableId(profession.id) || professionIds.has(profession.id)
        || typeof profession.name !== 'string' || !profession.name.trim() || profession.name.length > 80
        || typeof profession.description !== 'string' || profession.description.length > 500
        || !Object.values(SkillType).includes(profession.type as SkillType)
        || !isNonNegativeSafeInteger(profession.tier, 12) || profession.tier < 1
        || typeof profession.annualSalary !== 'number' || !Number.isFinite(profession.annualSalary) || profession.annualSalary < 0
        || typeof profession.employerName !== 'string' || profession.employerName.length > 120) {
        errors.push(`FACTION_COHORT_${label}_PROFESSION_PROFILE_PROFESSION_INVALID`);
        continue;
      }
      professionIds.add(profession.id);
      try {
        assertWorldTextAllowed(profession.name, '职业画像名称');
        assertWorldTextAllowed(profession.description, '职业画像说明');
        assertWorldTextAllowed(profession.employerName, '职业画像雇主');
      } catch {
        errors.push(`FACTION_COHORT_${label}_PROFESSION_PROFILE_TEXT_FORBIDDEN`);
      }
    }
  }
  if (total !== expectedCount) errors.push(`FACTION_COHORT_${label}_PROFESSION_PROFILE_TOTAL_MISMATCH`);
}

function validateAptitudes(
  value: unknown,
  expectedCount: number,
  label: string,
  errors: string[],
): void {
  if (!isRecord(value) || Object.keys(value).some(key => !APTITUDES.includes(key as CohortAptitude))
    || APTITUDES.some(key => !Object.prototype.hasOwnProperty.call(value, key))) {
    errors.push(`FACTION_COHORT_${label}_APTITUDE_DISTRIBUTION_INVALID`);
    return;
  }
  for (const aptitude of APTITUDES) {
    validateCountMap(value[aptitude], tierKeys(0, 5), expectedCount, `${label}_${aptitude.toUpperCase()}`, errors);
  }
}
function validateReceipts(
  value: unknown,
  kind: 'member' | 'unit',
  errors: string[],
): number {
  if (!Array.isArray(value) || value.length > FACTION_COHORT_RULESET_V1.maximumContributionReceipts) {
    errors.push(`FACTION_COHORT_${kind.toUpperCase()}_RECEIPTS_INVALID`);
    return 0;
  }
  const ids = new Set<string>();
  const events = new Set<string>();
  let total = 0;
  let previousTime = 0;
  for (const raw of value) {
    if (!isRecord(raw) || Object.keys(raw).some(key => ![
      'receiptId', 'sourceEventId', 'contributionPoints', 'occurredAtWorldHours', 'description', 'kind',
    ].includes(key))) {
      errors.push(`FACTION_COHORT_${kind.toUpperCase()}_RECEIPT_INVALID`);
      continue;
    }
    if (!isStableId(raw.receiptId) || ids.has(raw.receiptId)) errors.push(`FACTION_COHORT_${kind.toUpperCase()}_RECEIPT_ID_INVALID`);
    if (isStableId(raw.receiptId)) ids.add(raw.receiptId);
    if (!isStableId(raw.sourceEventId) || events.has(raw.sourceEventId)) errors.push(`FACTION_COHORT_${kind.toUpperCase()}_RECEIPT_EVENT_INVALID`);
    if (isStableId(raw.sourceEventId)) events.add(raw.sourceEventId);
    if (!isNonNegativeSafeInteger(raw.contributionPoints, FACTION_COHORT_RULESET_V1.maximumContributionPoints)) {
      errors.push(`FACTION_COHORT_${kind.toUpperCase()}_RECEIPT_POINTS_INVALID`);
    } else total += Number(raw.contributionPoints);
    if (!isWorldHour(raw.occurredAtWorldHours) || raw.occurredAtWorldHours < previousTime) {
      errors.push(`FACTION_COHORT_${kind.toUpperCase()}_RECEIPT_TIME_INVALID`);
    }
    if (isWorldHour(raw.occurredAtWorldHours)) previousTime = raw.occurredAtWorldHours;
    if (typeof raw.description !== 'string' || !raw.description.trim() || raw.description.length > 300) {
      errors.push(`FACTION_COHORT_${kind.toUpperCase()}_RECEIPT_DESCRIPTION_INVALID`);
    } else {
      try { assertWorldTextAllowed(raw.description, '群体贡献凭证说明'); }
      catch { errors.push(`FACTION_COHORT_${kind.toUpperCase()}_RECEIPT_DESCRIPTION_FORBIDDEN`); }
    }
    if (kind === 'unit' && ![
      'verified-battle', 'verified-mission', 'verified-defense', 'verified-medical-support',
    ].includes(String(raw.kind))) {
      errors.push('FACTION_COHORT_UNIT_RECEIPT_KIND_INVALID');
    }
    if (kind === 'member' && raw.kind !== undefined) {
      errors.push('FACTION_COHORT_MEMBER_RECEIPT_KIND_NOT_SUPPORTED');
    }
  }
  return total;
}

function validateIndividualProfileBase(
  raw: unknown,
  label: string,
  errors: string[],
): void {
  if (!isRecord(raw)) {
    errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_PROFILE_INVALID`);
    return;
  }
  if (!isStableId(raw.profileId) || !isStableId(raw.sourceEventId)
    || !isWorldHour(raw.createdAtWorldHours)
    || !isNonNegativeSafeInteger(raw.count, FACTION_COHORT_RULESET_V1.maximumCohortCount)
    || raw.count < 1) {
    errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_PROFILE_PROVENANCE_OR_COUNT_INVALID`);
  }
  if (!GENDERS.includes(raw.gender as CohortGender)) errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_GENDER_INVALID`);
  if (raw.bodyType !== undefined) {
    const allowedBodyTypes = raw.gender === '男性' ? Object.values(MaleBodyType)
      : raw.gender === '女性' ? Object.values(FemaleBodyType) : [];
    if (typeof raw.bodyType !== 'string' || !allowedBodyTypes.includes(raw.bodyType as never)) {
      errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_BODY_TYPE_INVALID`);
    }
  }
  if (raw.ageInDays !== null && !isNonNegativeSafeInteger(raw.ageInDays, 36_500_000)) {
    errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_AGE_INVALID`);
  }
  if (raw.charmValue !== null && (typeof raw.charmValue !== 'number' || !Number.isFinite(raw.charmValue)
    || raw.charmValue < 0 || raw.charmValue > 1_000_000)) {
    errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_CHARM_INVALID`);
  }
  if (typeof raw.cultivationTier !== 'number' || !Number.isInteger(raw.cultivationTier) || raw.cultivationTier < 0 || raw.cultivationTier > 12
    || typeof raw.spiritTier !== 'number' || !Number.isInteger(raw.spiritTier) || raw.spiritTier < 0 || raw.spiritTier > 12) {
    errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_PROGRESSION_INVALID`);
  }
  for (const [tier, subTier, attribute] of [
    [raw.cultivationTier, raw.cultivationSubTier, 'CULTIVATION'],
    [raw.spiritTier, raw.spiritSubTier, 'SPIRIT'],
  ] as const) {
    if (subTier !== undefined && (typeof subTier !== 'number' || !Number.isInteger(subTier)
      || subTier < 0 || subTier > 4 || tier === 0 && subTier !== 0)) {
      errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_${attribute}_SUB_TIER_INVALID`);
    }
  }
  if (!isRecord(raw.combatStats)
    || Object.keys(raw.combatStats).some(key => !COMBAT_ATTRIBUTES.includes(key as CohortCombatAttribute))
    || COMBAT_ATTRIBUTES.some(key => !Object.prototype.hasOwnProperty.call(raw.combatStats, key))) {
    errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_COMBAT_STATS_INVALID`);
  } else {
    for (const attribute of COMBAT_ATTRIBUTES) {
      const stat = raw.combatStats[attribute];
      if (!isRecord(stat) || Object.keys(stat).some(key => !['tier', 'subTier'].includes(key))
        || typeof stat.tier !== 'number' || !Number.isInteger(stat.tier) || stat.tier < 0 || stat.tier > 12
        || typeof stat.subTier !== 'number' || !Number.isInteger(stat.subTier) || stat.subTier < 0 || stat.subTier > 4
        || stat.tier === 0 && stat.subTier !== 0) {
        errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_COMBAT_STAT_INVALID`);
      }
    }
  }
  if (!isRecord(raw.aptitudes)
    || Object.keys(raw.aptitudes).some(key => !APTITUDES.includes(key as CohortAptitude))
    || APTITUDES.some(key => !Object.prototype.hasOwnProperty.call(raw.aptitudes, key))) {
    errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_APTITUDES_INVALID`);
  } else {
    for (const aptitude of APTITUDES) {
      const tier = raw.aptitudes[aptitude];
      if (tier !== null && (typeof tier !== 'number' || !Number.isInteger(tier) || tier < 1 || tier > 5)) {
        errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_APTITUDE_TIER_INVALID`);
      }
    }
  }
  if (typeof raw.skillsAssessed !== 'boolean' || !Array.isArray(raw.skills)
    || raw.skills.length > 128 || raw.skillsAssessed === false && raw.skills.length > 0) {
    errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_SKILL_PROFILE_INVALID`);
  } else {
    const skillValidation: string[] = [];
    const profileCount = isNonNegativeSafeInteger(raw.count) ? raw.count : 0;
    validateSkillProfileDistribution(raw.skillsAssessed
      ? [{ profileId: raw.profileId, count: profileCount, skills: raw.skills }]
      : [], raw.skillsAssessed ? 0 : profileCount, profileCount, `${label}_INDIVIDUAL`, skillValidation);
    errors.push(...skillValidation);
  }
  if (typeof raw.professionsAssessed !== 'boolean' || !Array.isArray(raw.professions)
    || raw.professions.length > 40 || raw.professionsAssessed === false && raw.professions.length > 0) {
    errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_PROFESSIONS_INVALID`);
  } else {
    const professionIds = new Set<string>();
    for (const profession of raw.professions) {
      if (!isRecord(profession) || Object.keys(profession).some(key => ![
        'id', 'name', 'description', 'type', 'tier', 'annualSalary', 'employerName',
      ].includes(key))
        || !isStableId(profession.id) || professionIds.has(profession.id)
        || typeof profession.name !== 'string' || !profession.name.trim() || profession.name.length > 80
        || typeof profession.description !== 'string' || profession.description.length > 500
        || !Object.values(SkillType).includes(profession.type as SkillType)
        || !isNonNegativeSafeInteger(profession.tier, 12)
        || typeof profession.annualSalary !== 'number' || !Number.isFinite(profession.annualSalary) || profession.annualSalary < 0
        || typeof profession.employerName !== 'string' || profession.employerName.length > 120) {
        errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_PROFESSION_INVALID`);
        continue;
      }
      professionIds.add(profession.id);
      try {
        assertWorldTextAllowed(profession.name, '聚合职业名称');
        assertWorldTextAllowed(profession.description, '聚合职业说明');
        assertWorldTextAllowed(profession.employerName, '聚合职业雇主');
      } catch {
        errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_PROFESSION_TEXT_FORBIDDEN`);
      }
    }
  }
}

function addProfileBucket(map: Map<string, number>, key: string, count: number): void {
  map.set(key, (map.get(key) || 0) + count);
}

function assertProfileBucketsAreSubset(
  observed: ReadonlyMap<string, number>,
  fullDistribution: unknown,
  label: string,
  errors: string[],
): void {
  if (!isRecord(fullDistribution)) return;
  for (const [key, count] of observed) {
    const available = fullDistribution[key];
    if (!isNonNegativeSafeInteger(available) || count > available) {
      errors.push(`FACTION_COHORT_${label}_INDIVIDUAL_PROFILE_MARGINAL_MISMATCH`);
    }
  }
}

function individualSkillSignature(skills: readonly CohortSkillProfileSkillV1[]): string {
  return JSON.stringify(skills.map(skill => JSON.stringify(skill)).sort());
}

function individualProfessionSignature(professions: readonly CohortProfessionSnapshotV1[]): string {
  const normalized = professions.map(profession => [
    profession.id, profession.name, profession.description, profession.type,
    profession.tier, profession.annualSalary, profession.employerName,
  ]);
  normalized.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return JSON.stringify(normalized);
}

function validateMemberProfileMarginals(
  profiles: readonly MemberCohortIndividualizationProfileV1[],
  cohort: MemberCohortV1,
  errors: string[],
): void {
  const gender = new Map<string, number>();
  const age = new Map<string, number>();
  const charm = new Map<string, number>();
  const cultivation = new Map<string, number>();
  const spirit = new Map<string, number>();
  const membership = new Map<string, number>();
  const membershipStatus = new Map<string, number>();
  const joinedAt = new Map<string, number>();
  const position = new Map<string, number>();
  const combat = new Map<CohortCombatAttribute, Map<string, number>>(
    COMBAT_ATTRIBUTES.map(attribute => [attribute, new Map<string, number>()]),
  );
  const aptitudes = new Map<CohortAptitude, Map<string, number>>(
    APTITUDES.map(aptitude => [aptitude, new Map<string, number>()]),
  );
  const skills = new Map<string, number>();
  const professions = new Map<string, number>();
  let unassessedProfessions = 0;
  let unassessedAge = 0;
  let unassessedCharm = 0;
  let unassessedSkills = 0;
  let unassessedJoinedAt = 0;
  let unassignedPosition = 0;

  for (const profile of profiles) {
    const count = isNonNegativeSafeInteger(profile.count) ? profile.count : 0;
    if (GENDERS.includes(profile.gender)) addProfileBucket(gender, profile.gender, count);
    if (profile.ageInDays === null) unassessedAge += count;
    else if (isNonNegativeSafeInteger(profile.ageInDays)) addProfileBucket(age, String(profile.ageInDays), count);
    if (profile.charmValue === null) unassessedCharm += count;
    else if (typeof profile.charmValue === 'number' && Number.isFinite(profile.charmValue)) {
      addProfileBucket(charm, String(profile.charmValue), count);
    }
    if (Number.isInteger(profile.cultivationTier)) addProfileBucket(cultivation, String(profile.cultivationTier), count);
    if (Number.isInteger(profile.spiritTier)) addProfileBucket(spirit, String(profile.spiritTier), count);
    if (Number.isInteger(profile.membershipTier)) addProfileBucket(membership, String(profile.membershipTier), count);
    if (profile.membershipStatus === 'active' || profile.membershipStatus === 'suspended') {
      addProfileBucket(membershipStatus, profile.membershipStatus, count);
    }
    if (isWorldHour(profile.joinedAtHours)) addProfileBucket(joinedAt, String(profile.joinedAtHours), count);
    else unassessedJoinedAt += count;
    if (profile.positionId === null) unassignedPosition += count;
    else if (typeof profile.positionId === 'string') addProfileBucket(position, profile.positionId, count);

    for (const attribute of COMBAT_ATTRIBUTES) {
      const stat = profile.combatStats?.[attribute];
      if (stat && Number.isInteger(stat.tier) && Number.isInteger(stat.subTier)) {
        addProfileBucket(combat.get(attribute)!, `${stat.tier}:${stat.subTier}`, count);
      }
    }
    for (const aptitude of APTITUDES) {
      const tier = profile.aptitudes?.[aptitude];
      if (tier === null) addProfileBucket(aptitudes.get(aptitude)!, '0', count);
      else if (Number.isInteger(tier)) addProfileBucket(aptitudes.get(aptitude)!, String(tier), count);
    }
    if (!profile.skillsAssessed) unassessedSkills += count;
    else addProfileBucket(skills, individualSkillSignature(profile.skills || []), count);
    if (!profile.professionsAssessed) unassessedProfessions += count;
    else addProfileBucket(professions, individualProfessionSignature(profile.professions || []), count);
  }

  const cohortReceiptById = new Map((cohort.contributionReceipts || []).map(row => [row.receiptId, row]));
  const claimedCohortReceiptIds = new Set<string>();
  for (const profile of profiles) {
    const snapshot = profile.membershipSnapshot;
    if (!snapshot || !Array.isArray(snapshot.cohortContributionReceiptIds)) continue;
    let transferredPoints = 0;
    for (const receiptId of snapshot.cohortContributionReceiptIds) {
      const receipt = cohortReceiptById.get(receiptId);
      if (!receipt || claimedCohortReceiptIds.has(receiptId)) {
        errors.push('FACTION_COHORT_MEMBER_INDIVIDUAL_CONTRIBUTION_RECEIPT_MISMATCH');
        continue;
      }
      claimedCohortReceiptIds.add(receiptId);
      transferredPoints += receipt.contributionPoints;
    }
    if (transferredPoints !== snapshot.contributionPoints) {
      errors.push('FACTION_COHORT_MEMBER_INDIVIDUAL_CONTRIBUTION_TOTAL_MISMATCH');
    }
  }

  assertProfileBucketsAreSubset(gender, cohort.genderDistribution, 'MEMBER_GENDER', errors);
  assertProfileBucketsAreSubset(age, cohort.ageInDaysDistribution, 'MEMBER_AGE', errors);
  assertProfileBucketsAreSubset(charm, cohort.charmValueDistribution, 'MEMBER_CHARM', errors);
  assertProfileBucketsAreSubset(cultivation, cohort.cultivationTierDistribution, 'MEMBER_CULTIVATION', errors);
  assertProfileBucketsAreSubset(spirit, cohort.spiritTierDistribution, 'MEMBER_SPIRIT', errors);
  assertProfileBucketsAreSubset(membership, cohort.membershipTierDistribution, 'MEMBER_RANK', errors);
  if (cohort.membershipStatusDistribution !== undefined) {
    assertProfileBucketsAreSubset(membershipStatus, cohort.membershipStatusDistribution, 'MEMBER_STATUS', errors);
  }
  if (cohort.joinedAtHoursDistribution !== undefined) {
    assertProfileBucketsAreSubset(joinedAt, cohort.joinedAtHoursDistribution, 'MEMBER_JOINED_AT', errors);
    if (unassessedJoinedAt > (cohort.unassessedJoinedAtCount ?? 0)) {
      errors.push('FACTION_COHORT_MEMBER_INDIVIDUAL_PROFILE_MARGINAL_MISMATCH');
    }
  }
  if (unassessedAge > cohort.unassessedAgeCount || unassessedCharm > cohort.unassessedCharmCount
    || unassessedSkills > cohort.unassessedSkillProfileCount || unassignedPosition > cohort.unassignedPositionCount) {
    errors.push('FACTION_COHORT_MEMBER_INDIVIDUAL_PROFILE_MARGINAL_MISMATCH');
  }
  for (const attribute of COMBAT_ATTRIBUTES) {
    assertProfileBucketsAreSubset(combat.get(attribute)!, cohort.combatStatDistribution?.[attribute],
      `MEMBER_COMBAT_${attribute.toUpperCase()}`, errors);
  }
  for (const aptitude of APTITUDES) {
    assertProfileBucketsAreSubset(aptitudes.get(aptitude)!, cohort.aptitudeTierDistribution?.[aptitude],
      `MEMBER_APTITUDE_${aptitude.toUpperCase()}`, errors);
  }
  const positions = new Map((cohort.positionDistribution || []).filter(row => row && isStableId(row.positionId))
    .map(row => [row.positionId, row.count]));
  assertProfileBucketsAreSubset(position, Object.fromEntries(positions), 'MEMBER_POSITION', errors);
  const skillBuckets = new Map((cohort.skillProfileDistribution || []).filter(row => row && Array.isArray(row.skills))
    .map(row => [individualSkillSignature(row.skills), row.count]));
  assertProfileBucketsAreSubset(skills, Object.fromEntries(skillBuckets), 'MEMBER_SKILL_PROFILE', errors);
  if (cohort.professionProfileDistribution !== undefined) {
    const professionBuckets = new Map((Array.isArray(cohort.professionProfileDistribution)
      ? cohort.professionProfileDistribution : []).filter(row => row && Array.isArray(row.professions))
      .map(row => [individualProfessionSignature(row.professions), row.count]));
    assertProfileBucketsAreSubset(professions, Object.fromEntries(professionBuckets), 'MEMBER_PROFESSION_PROFILE', errors);
    if (unassessedProfessions > (cohort.unassessedProfessionProfileCount ?? 0)) {
      errors.push('FACTION_COHORT_MEMBER_INDIVIDUAL_PROFILE_MARGINAL_MISMATCH');
    }
  }
}

function validateUnitProfileMarginals(
  profiles: readonly UnitCohortIndividualizationProfileV1[],
  cohort: UnitCohortV1,
  errors: string[],
): void {
  const gender = new Map<string, number>();
  const age = new Map<string, number>();
  const charm = new Map<string, number>();
  const cultivation = new Map<string, number>();
  const spirit = new Map<string, number>();
  const ranks = new Map<string, number>();
  const equipment = new Map<string, number>();
  const supply = new Map<string, number>();
  const combat = new Map<CohortCombatAttribute, Map<string, number>>(
    COMBAT_ATTRIBUTES.map(attribute => [attribute, new Map<string, number>()]),
  );
  const aptitudes = new Map<CohortAptitude, Map<string, number>>(
    APTITUDES.map(aptitude => [aptitude, new Map<string, number>()]),
  );
  const skills = new Map<string, number>();
  const professions = new Map<string, number>();
  let unassessedAge = 0;
  let unassessedCharm = 0;
  let unassessedSkills = 0;
  let unassessedProfessions = 0;
  let unassignedEquipment = 0;

  for (const profile of profiles) {
    const count = isNonNegativeSafeInteger(profile.count) ? profile.count : 0;
    if (GENDERS.includes(profile.gender)) addProfileBucket(gender, profile.gender, count);
    if (profile.ageInDays === null) unassessedAge += count;
    else if (isNonNegativeSafeInteger(profile.ageInDays)) addProfileBucket(age, String(profile.ageInDays), count);
    if (profile.charmValue === null) unassessedCharm += count;
    else if (typeof profile.charmValue === 'number' && Number.isFinite(profile.charmValue)) {
      addProfileBucket(charm, String(profile.charmValue), count);
    }
    if (Number.isInteger(profile.cultivationTier)) addProfileBucket(cultivation, String(profile.cultivationTier), count);
    if (Number.isInteger(profile.spiritTier)) addProfileBucket(spirit, String(profile.spiritTier), count);
    if (Number.isInteger(profile.militaryRank)) addProfileBucket(ranks, String(profile.militaryRank), count);
    if (profile.equipmentSetId === null) unassignedEquipment += count;
    else if (typeof profile.equipmentSetId === 'string') addProfileBucket(equipment, profile.equipmentSetId, count);
    if (typeof profile.supplyStatus === 'string') addProfileBucket(supply, profile.supplyStatus, count);

    for (const attribute of COMBAT_ATTRIBUTES) {
      const stat = profile.combatStats?.[attribute];
      if (stat && Number.isInteger(stat.tier) && Number.isInteger(stat.subTier)) {
        addProfileBucket(combat.get(attribute)!, `${stat.tier}:${stat.subTier}`, count);
      }
    }
    for (const aptitude of APTITUDES) {
      const tier = profile.aptitudes?.[aptitude];
      if (tier === null) addProfileBucket(aptitudes.get(aptitude)!, '0', count);
      else if (Number.isInteger(tier)) addProfileBucket(aptitudes.get(aptitude)!, String(tier), count);
    }
    if (!profile.skillsAssessed) unassessedSkills += count;
    else addProfileBucket(skills, individualSkillSignature(profile.skills || []), count);
    if (!profile.professionsAssessed) unassessedProfessions += count;
    else addProfileBucket(professions, individualProfessionSignature(profile.professions || []), count);
  }

  assertProfileBucketsAreSubset(gender, cohort.genderDistribution, 'UNIT_GENDER', errors);
  assertProfileBucketsAreSubset(age, cohort.ageInDaysDistribution, 'UNIT_AGE', errors);
  assertProfileBucketsAreSubset(charm, cohort.charmValueDistribution, 'UNIT_CHARM', errors);
  assertProfileBucketsAreSubset(cultivation, cohort.cultivationTierDistribution, 'UNIT_CULTIVATION', errors);
  assertProfileBucketsAreSubset(spirit, cohort.spiritTierDistribution, 'UNIT_SPIRIT', errors);
  assertProfileBucketsAreSubset(ranks, cohort.militaryRankDistribution, 'UNIT_RANK', errors);
  assertProfileBucketsAreSubset(equipment, Object.fromEntries((cohort.equipmentSetDistribution || [])
    .filter(row => row && isStableId(row.equipmentSetId)).map(row => [row.equipmentSetId, row.count])), 'UNIT_EQUIPMENT', errors);
  assertProfileBucketsAreSubset(supply, cohort.supplyStatusDistribution, 'UNIT_SUPPLY', errors);
  if (unassessedAge > cohort.unassessedAgeCount || unassessedCharm > cohort.unassessedCharmCount
    || unassessedSkills > cohort.unassessedSkillProfileCount || unassignedEquipment > cohort.unassignedEquipmentCount) {
    errors.push('FACTION_COHORT_UNIT_INDIVIDUAL_PROFILE_MARGINAL_MISMATCH');
  }
  for (const attribute of COMBAT_ATTRIBUTES) {
    assertProfileBucketsAreSubset(combat.get(attribute)!, cohort.combatStatDistribution?.[attribute],
      `UNIT_COMBAT_${attribute.toUpperCase()}`, errors);
  }
  for (const aptitude of APTITUDES) {
    assertProfileBucketsAreSubset(aptitudes.get(aptitude)!, cohort.aptitudeTierDistribution?.[aptitude],
      `UNIT_APTITUDE_${aptitude.toUpperCase()}`, errors);
  }
  const skillBuckets = new Map((cohort.skillProfileDistribution || [])
    .map(row => [individualSkillSignature(row.skills), row.count]));
  assertProfileBucketsAreSubset(skills, Object.fromEntries(skillBuckets), 'UNIT_SKILL_PROFILE', errors);
  if (cohort.professionProfileDistribution !== undefined) {
    const professionBuckets = new Map((Array.isArray(cohort.professionProfileDistribution)
      ? cohort.professionProfileDistribution : []).filter(row => row && Array.isArray(row.professions))
      .map(row => [individualProfessionSignature(row.professions), row.count]));
    assertProfileBucketsAreSubset(professions, Object.fromEntries(professionBuckets), 'UNIT_PROFESSION_PROFILE', errors);
    if (unassessedProfessions > (cohort.unassessedProfessionProfileCount ?? 0)) {
      errors.push('FACTION_COHORT_UNIT_INDIVIDUAL_PROFILE_MARGINAL_MISMATCH');
    }
  }
}

/**
 * Validates the exact pre-existing Character values required by V444.
 * It intentionally does not derive prose, assets, equipment, history, or a lifespan value.
 */
export function validateMemberCohortCharacterSnapshot(
  value: unknown,
  ageInDays: number | null,
  skills: readonly CohortSkillProfileSkillV1[] = [],
): CohortValidation {
  const errors: string[] = [];
  if (!isRecord(value) || Object.keys(value).some(key => ![
    'description', 'personalityTraitsText', 'motivation', 'preferences',
    'lifespanBonusDays', 'lifeSupportHistory',
    'activeCultivationMethodId', 'activeSpiritMethodId', 'activeDefenseTechniqueId', 'activeMovementTechniqueId',
    'activeTechniqueLoadout', 'territorialAffiliations',
    'height', 'location', 'assets', 'equipment', 'inventoryItems',
  ].includes(key))) {
    return { ok: false, errors: ['CHARACTER_SNAPSHOT_OBJECT_INVALID'] };
  }
  if (typeof value.description !== 'string' || value.description.length > 6000
    || typeof value.personalityTraitsText !== 'string' || value.personalityTraitsText.length > 4000
    || typeof value.motivation !== 'string' || value.motivation.length > 4000
    || typeof value.height !== 'string' || !value.height.trim() || value.height.length > 32) {
    errors.push('CHARACTER_SNAPSHOT_TEXT_FIELDS_INVALID');
  } else {
    try {
      if (value.description) assertWorldTextAllowed(value.description, '人物背景说明');
      if (value.personalityTraitsText) assertWorldTextAllowed(value.personalityTraitsText, '人物性格');
      if (value.motivation) assertWorldTextAllowed(value.motivation, '人物动机');
      assertWorldTextAllowed(value.height, '人物身高');
    } catch {
      errors.push('CHARACTER_SNAPSHOT_TEXT_FORBIDDEN');
    }
  }
  if (!isRecord(value.preferences) || Object.keys(value.preferences).some(key => !['text', 'isLocked'].includes(key))
    || typeof value.preferences.text !== 'string' || value.preferences.text.length > 4000
    || typeof value.preferences.isLocked !== 'boolean') {
    errors.push('CHARACTER_SNAPSHOT_PREFERENCES_INVALID');
  } else if (value.preferences.text) {
    try { assertWorldTextAllowed(value.preferences.text, '人物偏好'); }
    catch { errors.push('CHARACTER_SNAPSHOT_PREFERENCES_FORBIDDEN'); }
  }
  if (ageInDays === null || !isNonNegativeSafeInteger(ageInDays, 36_500_000)) {
    errors.push('CHARACTER_SNAPSHOT_AGE_REQUIRED_FOR_LIFESPAN_RULE');
  }
  if (typeof value.lifespanBonusDays !== 'number' || !Number.isFinite(value.lifespanBonusDays)
    || value.lifespanBonusDays < 0 || value.lifespanBonusDays > 365_000) {
    errors.push('CHARACTER_SNAPSHOT_LIFESPAN_BONUS_INVALID');
  }
  if (!Array.isArray(value.lifeSupportHistory) || value.lifeSupportHistory.length > 50) {
    errors.push('CHARACTER_SNAPSHOT_LIFE_SUPPORT_HISTORY_INVALID');
  } else {
    const historyIds = new Set<string>();
    for (const raw of value.lifeSupportHistory) {
      if (!isRecord(raw) || Object.keys(raw).some(key => !['id', 'occurredAtHours', 'action', 'description'].includes(key))
        || !isStableId(raw.id) || historyIds.has(raw.id)
        || !isWorldHour(raw.occurredAtHours)
        || !['cultivation', 'longevity_search'].includes(String(raw.action))
        || typeof raw.description !== 'string' || !raw.description.trim() || raw.description.length > 500) {
        errors.push('CHARACTER_SNAPSHOT_LIFE_SUPPORT_ENTRY_INVALID');
        continue;
      }
      historyIds.add(raw.id);
      try { assertWorldTextAllowed(raw.description, '寿命历史说明'); }
      catch { errors.push('CHARACTER_SNAPSHOT_LIFE_SUPPORT_TEXT_FORBIDDEN'); }
    }
  }
  // Assets/equipment/inventory are user-supplied structured data, not prose-only
  // fields. Scan every nested string and dynamic key so effects, tags, metadata,
  // asset addresses and other extension fields cannot bypass global world bans.
  try {
    assertGeneratedWorldPayload({
      assets: value.assets,
      equipment: value.equipment,
      inventoryItems: value.inventoryItems,
    }, 'MemberCohort Character assets/equipment/inventory');
  } catch {
    errors.push('CHARACTER_SNAPSHOT_CONTENT_FORBIDDEN');
  }
  if (value.location !== undefined) {
    if (!isRecord(value.location) || Object.keys(value.location).some(key => !['countryName', 'cityName'].includes(key))
      || typeof value.location.countryName !== 'string' || !value.location.countryName.trim()
      || typeof value.location.cityName !== 'string' || !value.location.cityName.trim()) {
      errors.push('CHARACTER_SNAPSHOT_LOCATION_INVALID');
    } else {
      try {
        assertWorldTextAllowed(value.location.countryName, '个体所在国家/区域');
        assertWorldTextAllowed(value.location.cityName, '个体所在城市');
      } catch { errors.push('CHARACTER_SNAPSHOT_LOCATION_FORBIDDEN'); }
    }
  }
  const techniqueMethodFields = [
    ['activeCultivationMethodId', 'cultivation'],
    ['activeSpiritMethodId', 'spirit'],
    ['activeDefenseTechniqueId', 'defense'],
    ['activeMovementTechniqueId', 'movement'],
  ] as const;
  for (const [field, expectedSlot] of techniqueMethodFields) {
    const id = value[field];
    if (id !== undefined && (typeof id !== 'string' || !isStableId(id)
      || !skills.some(skill => skill.id === id
        && techniqueRuntimeSlotForAbility(skill as unknown as Record<string, unknown>) === expectedSlot))) {
      errors.push(`CHARACTER_SNAPSHOT_${field.toUpperCase()}_INVALID`);
    }
  }
  if (value.activeTechniqueLoadout !== undefined) {
    // Keep the same legacy-scalar-to-loadout projection used by CharacterStore.
    const normalized = normalizeTechniqueLoadout(value.activeTechniqueLoadout, skills, {
      activeCultivationMethodId: value.activeCultivationMethodId,
      activeDefenseTechniqueId: value.activeDefenseTechniqueId,
      activeMovementTechniqueId: value.activeMovementTechniqueId,
    });
    if (JSON.stringify(normalized) !== JSON.stringify(value.activeTechniqueLoadout)) {
      errors.push('CHARACTER_SNAPSHOT_TECHNIQUE_LOADOUT_INVALID');
    }
  }
  if (value.territorialAffiliations !== undefined) {
    const affiliationErrors = validateTerritorialAffiliationRecords(value.territorialAffiliations);
    errors.push(...affiliationErrors.map(error => `CHARACTER_SNAPSHOT_${error}`));
  }
  const assetsSnapshot = value.assets;
  if (!isRecord(assetsSnapshot) || typeof assetsSnapshot.currency !== 'number' || !Number.isFinite(assetsSnapshot.currency)
    || assetsSnapshot.currency < 0
    || !['realEstate', 'businesses', 'stocks', 'vehicles', 'specialVehicles', 'ownedFactions', 'knowledgeReserve']
      .every(key => Array.isArray(assetsSnapshot[key]))) {
    errors.push('CHARACTER_SNAPSHOT_ASSETS_INVALID');
  }
  else {
    const assetTextFields: Array<[string, readonly string[]]> = [
      ['realEstate', ['name', 'description']],
      ['businesses', ['name', 'description']],
      ['stocks', ['name', 'companyInfo']],
      ['vehicles', ['name', 'description']],
      ['specialVehicles', ['name', 'description']],
      ['knowledgeReserve', ['name', 'description']],
      ['ownedFactions', ['name', 'description', 'leader']],
    ];
    for (const [collection, fields] of assetTextFields) {
      for (const raw of assetsSnapshot[collection] as unknown[]) {
        if (!isRecord(raw)) {
          errors.push('CHARACTER_SNAPSHOT_ASSET_ENTRY_INVALID');
          continue;
        }
        for (const field of fields) {
          if (raw[field] === undefined) continue;
          if (typeof raw[field] !== 'string') {
            errors.push('CHARACTER_SNAPSHOT_ASSET_TEXT_INVALID');
            continue;
          }
          try { assertWorldTextAllowed(raw[field] as string, `人物资产 ${collection} ${field}`); }
          catch { errors.push('CHARACTER_SNAPSHOT_ASSET_TEXT_FORBIDDEN'); }
        }
        if (collection === 'ownedFactions' && raw.members !== undefined) {
          if (!Array.isArray(raw.members)) errors.push('CHARACTER_SNAPSHOT_ASSET_MEMBERS_INVALID');
          else for (const member of raw.members) {
            if (typeof member !== 'string') errors.push('CHARACTER_SNAPSHOT_ASSET_MEMBER_INVALID');
            else {
              try { assertWorldTextAllowed(member, '持有组织成员姓名'); }
              catch { errors.push('CHARACTER_SNAPSHOT_ASSET_TEXT_FORBIDDEN'); }
            }
          }
        }
      }
    }
  }
  if (!isRecord(value.equipment)
    || Object.keys(value.equipment).some(key => !Object.values(EquipmentSlot).includes(key as EquipmentSlot))) {
    errors.push('CHARACTER_SNAPSHOT_EQUIPMENT_INVALID');
  }
  if (!Array.isArray(value.inventoryItems)) errors.push('CHARACTER_SNAPSHOT_INVENTORY_INVALID');
  else {
    try {
      const inventory = normalizeInventoryItems(value.inventoryItems as Item[]);
      if (!inventory.ok || inventory.removedDuplicateIds.length > 0) errors.push('CHARACTER_SNAPSHOT_INVENTORY_INVALID');
      for (const rawItem of value.inventoryItems) {
        if (!isRecord(rawItem) || typeof rawItem.name !== 'string' || !rawItem.name.trim()
          || typeof rawItem.description !== 'string') {
          errors.push('CHARACTER_SNAPSHOT_INVENTORY_ITEM_FIELDS_INVALID');
          continue;
        }
        try {
          assertWorldTextAllowed(rawItem.name, '人物个人物品名称');
          assertWorldTextAllowed(rawItem.description, '人物个人物品说明');
        } catch { errors.push('CHARACTER_SNAPSHOT_INVENTORY_ITEM_TEXT_FORBIDDEN'); }
      }
    } catch { errors.push('CHARACTER_SNAPSHOT_INVENTORY_INVALID'); }
  }
  if (isRecord(value.equipment) && Array.isArray(value.inventoryItems)) {
    const ownedIds = new Set<string>();
    for (const [slot, rawItem] of Object.entries(value.equipment)) {
      if (rawItem === null) continue;
      if (!isRecord(rawItem) || !isStableId(rawItem.id) || ownedIds.has(rawItem.id)) {
        errors.push('CHARACTER_SNAPSHOT_EQUIPMENT_ITEM_ID_INVALID');
        continue;
      }
      ownedIds.add(rawItem.id);
      try {
        assertWorldTextAllowed(String(rawItem.name || ''), `装备 ${slot} 名称`);
        assertWorldTextAllowed(String(rawItem.description || ''), `装备 ${slot} 说明`);
      } catch { errors.push('CHARACTER_SNAPSHOT_EQUIPMENT_TEXT_FORBIDDEN'); }
    }
    for (const rawItem of value.inventoryItems) {
      if (!isRecord(rawItem) || !isStableId(rawItem.id) || ownedIds.has(rawItem.id)) {
        errors.push('CHARACTER_SNAPSHOT_INVENTORY_ITEM_ID_INVALID');
        continue;
      }
      ownedIds.add(rawItem.id);
    }
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)] };
}

function validateMemberIndividualizationProfiles(
  profiles: unknown,
  unprofiledCount: unknown,
  cohortCount: number,
  context: FactionCohortValidationContext,
  cohort: MemberCohortV1,
  errors: string[],
): void {
  if (profiles === undefined) {
    if (unprofiledCount !== undefined) errors.push('FACTION_MEMBER_COHORT_UNPROFILED_COUNT_WITHOUT_INDEX');
    return;
  }
  if (!Array.isArray(profiles) || profiles.length > FACTION_COHORT_RULESET_V1.maximumDistributionBuckets
    || !isNonNegativeSafeInteger(unprofiledCount, FACTION_COHORT_RULESET_V1.maximumCohortCount)) {
    errors.push('FACTION_MEMBER_COHORT_INDIVIDUALIZATION_INDEX_INVALID');
    return;
  }
  const ids = new Set<string>();
  const events = new Set<string>();
  let total = unprofiledCount;
  for (const raw of profiles) {
    if (!isRecord(raw) || Object.keys(raw).some(key => ![
      'profileId', 'count', 'sourceEventId', 'createdAtWorldHours', 'gender', 'ageInDays', 'charmValue',
      'cultivationTier', 'cultivationSubTier', 'spiritTier', 'spiritSubTier', 'bodyType', 'combatStats', 'aptitudes', 'skillsAssessed', 'skills',
      'professionsAssessed', 'professions', 'membershipTier', 'membershipStatus', 'joinedAtHours',
      'membershipSnapshot', 'employmentContractsAssessed', 'employmentContracts', 'enrollmentSnapshot', 'characterSnapshot', 'positionId', 'positionSnapshot', 'organizationUnitFactionId',
    ].includes(key))) {
      errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_PROFILE_OBJECT_INVALID');
      continue;
    }
    validateIndividualProfileBase(raw, 'MEMBER', errors);
    if (isStableId(raw.profileId)) {
      if (ids.has(raw.profileId)) errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_PROFILE_ID_DUPLICATE');
      ids.add(raw.profileId);
    }
    if (isStableId(raw.sourceEventId)) {
      if (events.has(raw.sourceEventId)) errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_PROFILE_EVENT_DUPLICATE');
      events.add(raw.sourceEventId);
    }
    const profileCount = isNonNegativeSafeInteger(raw.count) ? raw.count : 0;
    if (isNonNegativeSafeInteger(raw.count)) total += profileCount;
    const membershipTier = typeof raw.membershipTier === 'number' ? raw.membershipTier : -1;
    const joinedAtHours = typeof raw.joinedAtHours === 'number' ? raw.joinedAtHours : -1;
    if (!['active', 'suspended'].includes(String(raw.membershipStatus))
      || !isWorldHour(raw.joinedAtHours)) {
      errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_MEMBERSHIP_STATUS_OR_JOIN_TIME_INVALID');
    }
    if (typeof raw.membershipTier !== 'number' || !Number.isInteger(raw.membershipTier) || raw.membershipTier < 1 || raw.membershipTier > 5) {
      errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_MEMBERSHIP_TIER_INVALID');
    }
    if (raw.enrollmentSnapshot !== undefined) {
      const enrollment = raw.enrollmentSnapshot;
      if (!isRecord(enrollment) || Object.keys(enrollment).some(key => !['annualStudyYear', 'annualStudyTierUsed'].includes(key))
        || !isNonNegativeSafeInteger(enrollment.annualStudyYear, 1_000_000)
        || !isNonNegativeSafeInteger(enrollment.annualStudyTierUsed, 12)) {
        errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_ENROLLMENT_SNAPSHOT_INVALID');
      }
    }
    if (raw.employmentContractsAssessed !== undefined || raw.employmentContracts !== undefined) {
      if (typeof raw.employmentContractsAssessed !== 'boolean' || !Array.isArray(raw.employmentContracts)
        || raw.employmentContracts.length > 32) {
        errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_EMPLOYMENT_SNAPSHOT_INVALID');
      } else {
        const contractIds = new Set<string>();
        for (const rawContract of raw.employmentContracts) {
          if (!isRecord(rawContract) || Object.keys(rawContract).some(key => ![
            'id', 'name', 'description', 'type', 'tier', 'annualSalary', 'employerName', 'schedule',
            'salaryLastSettledAtHours', 'salaryFractionalRemainder', 'contractStatus', 'employerFactionId',
            'jobOpeningId', 'linkedSkillId', 'linkedSkillCategory', 'linkedSkillSubCategory',
          ].includes(key))
            || !isStableId(rawContract.id) || contractIds.has(rawContract.id)
            || typeof rawContract.name !== 'string' || !rawContract.name.trim() || rawContract.name.length > 120
            || typeof rawContract.description !== 'string' || rawContract.description.length > 2000
            || !Object.values(SkillType).includes(rawContract.type as SkillType)
            || !Number.isInteger(rawContract.tier) || Number(rawContract.tier) < 1 || Number(rawContract.tier) > 12
            || typeof rawContract.annualSalary !== 'number' || !Number.isFinite(rawContract.annualSalary)
            || rawContract.annualSalary < 0
            || typeof rawContract.employerName !== 'string' || !rawContract.employerName.trim()
            || rawContract.salaryLastSettledAtHours !== undefined && !isWorldHour(rawContract.salaryLastSettledAtHours)
            || rawContract.salaryFractionalRemainder !== undefined
              && (typeof rawContract.salaryFractionalRemainder !== 'number'
                || !Number.isFinite(rawContract.salaryFractionalRemainder)
                || rawContract.salaryFractionalRemainder < 0 || rawContract.salaryFractionalRemainder >= 1)
            || rawContract.contractStatus !== undefined && !['active', 'terminated'].includes(String(rawContract.contractStatus))
            || rawContract.employerFactionId !== undefined && !isStableId(rawContract.employerFactionId)
            || rawContract.jobOpeningId !== undefined && !isStableId(rawContract.jobOpeningId)
            || rawContract.linkedSkillId !== undefined && !isStableId(rawContract.linkedSkillId)
            || rawContract.linkedSkillCategory !== undefined
              && !ABILITY_CATEGORY_CATALOG.some(row => row.id === rawContract.linkedSkillCategory)
            || rawContract.linkedSkillSubCategory !== undefined
              && (typeof rawContract.linkedSkillSubCategory !== 'string'
                || !rawContract.linkedSkillSubCategory.trim() || rawContract.linkedSkillSubCategory.length > 80)
            || rawContract.linkedSkillCategory !== undefined && rawContract.linkedSkillSubCategory !== undefined
              && !ABILITY_CATEGORY_CATALOG.find(row => row.id === rawContract.linkedSkillCategory)?.subCategories.includes(rawContract.linkedSkillSubCategory as string)
            || rawContract.linkedSkillSubCategory !== undefined && rawContract.linkedSkillCategory === undefined
            || rawContract.schedule !== undefined && (!isRecord(rawContract.schedule)
              || Object.keys(rawContract.schedule).some(key => !['blocks', 'priority'].includes(key))
              || !Array.isArray(rawContract.schedule.blocks) || rawContract.schedule.blocks.length > 64
              || rawContract.schedule.priority !== undefined && (typeof rawContract.schedule.priority !== 'number'
                || !Number.isFinite(rawContract.schedule.priority)))) {
            errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_EMPLOYMENT_CONTRACT_INVALID');
            continue;
          }
          contractIds.add(rawContract.id as string);
          if (rawContract.linkedSkillId !== undefined
            && !(Array.isArray(raw.skills) && raw.skills.some(skill => isRecord(skill) && skill.id === rawContract.linkedSkillId))) {
            errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_EMPLOYMENT_SKILL_REFERENCE_INVALID');
          }
          if (rawContract.schedule !== undefined) {
            for (const block of rawContract.schedule.blocks as unknown[]) {
              if (!isRecord(block) || Object.keys(block).some(key => !['daysOfWeek', 'startHour', 'endHour', 'activity', 'location'].includes(key))
                || !Array.isArray(block.daysOfWeek) || block.daysOfWeek.length < 1 || block.daysOfWeek.length > 7
                || block.daysOfWeek.some(day => !Number.isInteger(day) || day < 0 || day > 6)
                || new Set(block.daysOfWeek).size !== block.daysOfWeek.length
                || typeof block.startHour !== 'number' || !Number.isFinite(block.startHour) || block.startHour < 0 || block.startHour >= 24
                || typeof block.endHour !== 'number' || !Number.isFinite(block.endHour) || block.endHour < 0 || block.endHour > 24
                || block.endHour === block.startHour
                || typeof block.activity !== 'string' || !block.activity.trim()
                || block.location !== undefined && (!isRecord(block.location)
                  || typeof block.location.countryName !== 'string' || typeof block.location.cityName !== 'string')) {
                errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_EMPLOYMENT_SCHEDULE_INVALID');
                continue;
              }
            }
          }
          try {
            assertGeneratedWorldPayload(rawContract, 'Cohort Employment Contract');
          } catch {
            errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_EMPLOYMENT_CONTENT_FORBIDDEN');
          }
        }
        if (!raw.employmentContractsAssessed && (raw.employmentContracts as unknown[]).length > 0) {
          errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_EMPLOYMENT_UNASSESSED_WITH_CONTRACTS');
        }
      }
    }
    if (raw.membershipSnapshot !== undefined) {
      const snapshot = raw.membershipSnapshot;
      if (!isRecord(snapshot) || Object.keys(snapshot).some(key => ![
        'highestTierAttained', 'updatedAtHours', 'contributionPoints', 'lifetimeSpend',
        'serviceHours', 'attendanceCount', 'qualificationEvidence', 'contributionReceipts',
        'cohortContributionReceiptIds',
      ].includes(key))
        || typeof snapshot.highestTierAttained !== 'number' || !Number.isInteger(snapshot.highestTierAttained)
        || (snapshot.highestTierAttained as number) < membershipTier || (snapshot.highestTierAttained as number) > 5
        || typeof snapshot.updatedAtHours !== 'number' || !isWorldHour(snapshot.updatedAtHours)
        || (snapshot.updatedAtHours as number) < joinedAtHours
        || !isNonNegativeSafeInteger(snapshot.contributionPoints)
        || !isNonNegativeSafeInteger(snapshot.lifetimeSpend)
        || typeof snapshot.serviceHours !== 'number' || !Number.isFinite(snapshot.serviceHours) || snapshot.serviceHours < 0
        || !isNonNegativeSafeInteger(snapshot.attendanceCount)
        || !isRecord(snapshot.qualificationEvidence) || !Array.isArray(snapshot.contributionReceipts)
        || !Array.isArray(snapshot.cohortContributionReceiptIds)
        || snapshot.cohortContributionReceiptIds.some((id: unknown) => !isStableId(id))
        || new Set(snapshot.cohortContributionReceiptIds).size !== snapshot.cohortContributionReceiptIds.length
        || profileCount !== 1) {
        errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_MEMBERSHIP_SNAPSHOT_INVALID');
      } else if (context.membershipPolicy) {
        try {
          const policyErrors = validateFactionMembershipPolicy(context.membershipPolicy);
          if (policyErrors.length || context.membershipPolicy.programKind !== cohort.programKind) {
            throw new Error('FACTION_MEMBERSHIP_POLICY_MISMATCH');
          }
          restoreFactionMembershipRecordFromCohort({
            membershipId: `membership:validation:${raw.profileId}`,
            factionId: cohort.factionId,
            characterId: `char_validation_${raw.profileId}`,
            programKind: cohort.programKind,
            status: raw.membershipStatus as 'active' | 'suspended',
            currentTier: raw.membershipTier as 1 | 2 | 3 | 4 | 5,
            highestTierAttained: snapshot.highestTierAttained as 1 | 2 | 3 | 4 | 5,
            joinedAtHours,
            updatedAtHours: snapshot.updatedAtHours,
            contributionPoints: snapshot.contributionPoints,
            lifetimeSpend: snapshot.lifetimeSpend,
            serviceHours: snapshot.serviceHours,
            attendanceCount: snapshot.attendanceCount,
            qualificationEvidence: snapshot.qualificationEvidence as FactionMembershipQualificationEvidence,
            contributionReceipts: snapshot.contributionReceipts as FactionMembershipContributionReceipt[],
            policy: context.membershipPolicy,
          });
        } catch {
          errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_MEMBERSHIP_LEDGER_NOT_RECONCILABLE');
        }
      }
    }
    if (raw.positionSnapshot !== undefined) {
      const position = raw.positionSnapshot;
      if (!isRecord(position) || Object.keys(position).some(key => ![
        'roleKind', 'title', 'assignedAtHours', 'source',
        'organizationPositionTier', 'highestOrganizationPositionTier', 'organizationPositionPolicyVersion',
        'organizationPositionContributionPoints', 'organizationPositionServiceHours', 'organizationPositionAttendanceCount',
      ].includes(key))
        || !['member', 'leader', 'owner', 'controller', 'manager', 'supervisor', 'executive', 'custom'].includes(String(position.roleKind))
        || typeof position.title !== 'string' || !position.title.trim() || position.title.length > 48
        || position.assignedAtHours !== undefined && !isWorldHour(position.assignedAtHours)
        || position.source !== undefined && !['manual', 'admission', 'employment', 'ownership', 'migration'].includes(String(position.source))
        || position.organizationPositionTier !== undefined && (typeof position.organizationPositionTier !== 'number'
          || !Number.isInteger(position.organizationPositionTier)
          || (position.organizationPositionTier as number) < 1 || (position.organizationPositionTier as number) > 5)
        || position.highestOrganizationPositionTier !== undefined && (typeof position.highestOrganizationPositionTier !== 'number'
          || !Number.isInteger(position.highestOrganizationPositionTier)
          || (position.highestOrganizationPositionTier as number) < (typeof position.organizationPositionTier === 'number' ? position.organizationPositionTier : 1)
          || (position.highestOrganizationPositionTier as number) > 5)
        || (position.organizationPositionTier !== undefined || position.highestOrganizationPositionTier !== undefined)
          && position.organizationPositionPolicyVersion !== 1
        || position.organizationPositionContributionPoints !== undefined && !isNonNegativeSafeInteger(position.organizationPositionContributionPoints)
        || position.organizationPositionServiceHours !== undefined
          && (typeof position.organizationPositionServiceHours !== 'number' || !Number.isFinite(position.organizationPositionServiceHours) || position.organizationPositionServiceHours < 0)
        || position.organizationPositionAttendanceCount !== undefined && !isNonNegativeSafeInteger(position.organizationPositionAttendanceCount)
        || raw.positionId === null) {
        errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_POSITION_SNAPSHOT_INVALID');
      } else {
        try { assertWorldTextAllowed(position.title, '成员个体化组织任命'); }
        catch { errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_POSITION_TITLE_FORBIDDEN'); }
      }
    } else if (raw.positionId !== null && raw.count === 1) {
      // V441/V443 profiles can still be selected without the exact C-layer
      // assignment snapshot; V444 will fail closed rather than fabricate it.
    }
    if (raw.characterSnapshot !== undefined) {
      const snapshotValidation = validateMemberCohortCharacterSnapshot(raw.characterSnapshot,
        typeof raw.ageInDays === 'number' ? raw.ageInDays : null,
        Array.isArray(raw.skills) ? raw.skills as CohortSkillProfileSkillV1[] : []);
      errors.push(...snapshotValidation.errors.map(error => `FACTION_MEMBER_COHORT_INDIVIDUAL_${error}`));
    }
    if (raw.positionId !== null && !isStableId(raw.positionId)) {
      errors.push('FACTION_MEMBER_COHORT_INDIVIDUAL_POSITION_ID_INVALID');
    }
    if (raw.organizationUnitFactionId !== undefined) {
      checkFactionRef(errors, raw.organizationUnitFactionId, 'MEMBER_INDIVIDUAL_ORG_UNIT', context);
    }
  }
  if (total !== cohortCount) errors.push('FACTION_MEMBER_COHORT_INDIVIDUALIZATION_COUNT_MISMATCH');
  if (profiles.length && profiles.every(row => isRecord(row))) {
    validateMemberProfileMarginals(profiles as unknown as MemberCohortIndividualizationProfileV1[], cohort, errors);
  }
}

function validateUnitIndividualizationProfiles(
  profiles: unknown,
  unprofiledCount: unknown,
  cohortCount: number,
  equipmentSetIds: ReadonlySet<string>,
  cohort: UnitCohortV1,
  errors: string[],
): void {
  if (profiles === undefined) {
    if (unprofiledCount !== undefined) errors.push('FACTION_UNIT_COHORT_UNPROFILED_COUNT_WITHOUT_INDEX');
    return;
  }
  if (!Array.isArray(profiles) || profiles.length > FACTION_COHORT_RULESET_V1.maximumDistributionBuckets
    || !isNonNegativeSafeInteger(unprofiledCount, FACTION_COHORT_RULESET_V1.maximumCohortCount)) {
    errors.push('FACTION_UNIT_COHORT_INDIVIDUALIZATION_INDEX_INVALID');
    return;
  }
  const ids = new Set<string>();
  const events = new Set<string>();
  let total = unprofiledCount;
  for (const raw of profiles) {
    if (!isRecord(raw) || Object.keys(raw).some(key => ![
      'profileId', 'count', 'sourceEventId', 'createdAtWorldHours', 'gender', 'ageInDays', 'charmValue',
      'cultivationTier', 'spiritTier', 'bodyType', 'combatStats', 'aptitudes', 'skillsAssessed', 'skills',
      'professionsAssessed', 'professions', 'militaryRank', 'equipmentSetId', 'supplyStatus',
    ].includes(key))) {
      errors.push('FACTION_UNIT_COHORT_INDIVIDUAL_PROFILE_OBJECT_INVALID');
      continue;
    }
    validateIndividualProfileBase(raw, 'UNIT', errors);
    if (isStableId(raw.profileId)) {
      if (ids.has(raw.profileId)) errors.push('FACTION_UNIT_COHORT_INDIVIDUAL_PROFILE_ID_DUPLICATE');
      ids.add(raw.profileId);
    }
    if (isStableId(raw.sourceEventId)) {
      if (events.has(raw.sourceEventId)) errors.push('FACTION_UNIT_COHORT_INDIVIDUAL_PROFILE_EVENT_DUPLICATE');
      events.add(raw.sourceEventId);
    }
    if (isNonNegativeSafeInteger(raw.count)) total += raw.count;
    if (typeof raw.militaryRank !== 'number' || !Number.isInteger(raw.militaryRank) || raw.militaryRank < 1 || raw.militaryRank > 5) {
      errors.push('FACTION_UNIT_COHORT_INDIVIDUAL_MILITARY_RANK_INVALID');
    }
    if (raw.equipmentSetId !== null
      && (!isStableId(raw.equipmentSetId) || !equipmentSetIds.has(raw.equipmentSetId))) {
      errors.push('FACTION_UNIT_COHORT_INDIVIDUAL_EQUIPMENT_SET_INVALID');
    }
    if (!['supplied', 'undersupplied', 'critical'].includes(String(raw.supplyStatus))) {
      errors.push('FACTION_UNIT_COHORT_INDIVIDUAL_SUPPLY_STATUS_INVALID');
    }
  }
  if (total !== cohortCount) errors.push('FACTION_UNIT_COHORT_INDIVIDUALIZATION_COUNT_MISMATCH');
  if (profiles.length && profiles.every(row => isRecord(row))) {
    validateUnitProfileMarginals(profiles as unknown as UnitCohortIndividualizationProfileV1[], cohort, errors);
  }
}

export function validateMemberCohort(value: unknown, context: FactionCohortValidationContext): CohortValidation {
  const errors: string[] = [];
  if (!isRecord(value) || Object.keys(value).some(key => ![
    'schemaVersion', 'rulesetId', 'cohortId', 'factionId', 'organizationUnitFactionId',
    'programKind', 'memberKind', 'count', 'genderDistribution', 'membershipTierDistribution', 'membershipStatusDistribution',
    'joinedAtHoursDistribution', 'unassessedJoinedAtCount',
    'cultivationTierDistribution', 'spiritTierDistribution', 'combatStatDistribution',
    'ageInDaysDistribution', 'unassessedAgeCount', 'charmValueDistribution', 'unassessedCharmCount',
    'skillProfileDistribution', 'unassessedSkillProfileCount', 'professionProfileDistribution',
    'unassessedProfessionProfileCount', 'individualizationProfiles',
    'unprofiledIndividualizationCount', 'aptitudeTierDistribution', 'positionDistribution',
    'unassignedPositionCount', 'contributionPointsTotal',
    'contributionReceipts', 'startedAtWorldHours', 'updatedAtWorldHours',
    'updatedByCharacterId', 'sourceEventId', 'revision',
  ].includes(key))) {
    return { ok: false, errors: ['FACTION_MEMBER_COHORT_OBJECT_INVALID'] };
  }
  const cohort = value as unknown as MemberCohortV1;
  if (cohort.schemaVersion !== 1 || cohort.rulesetId !== FACTION_COHORT_RULESET_V1.id) {
    errors.push('FACTION_MEMBER_COHORT_SCHEMA_INVALID');
  }
  if (!isStableId(cohort.cohortId) || cohort.factionId !== context.hostFactionId) {
    errors.push('FACTION_MEMBER_COHORT_ID_OR_HOST_FACTION_INVALID');
  }
  checkFactionRef(errors, cohort.factionId, 'MEMBER_HOST_FACTION', context);
  if (cohort.organizationUnitFactionId !== undefined) {
    checkFactionRef(errors, cohort.organizationUnitFactionId, 'MEMBER_ORG_UNIT', context);
  }
  if (!['school-student', 'sect-member', 'commercial-subscriber', 'association-member', 'party-member', 'generic-member']
    .includes(String(cohort.programKind)) || !MEMBER_KINDS.includes(cohort.memberKind)) {
    errors.push('FACTION_MEMBER_COHORT_PROGRAM_OR_KIND_INVALID');
  } else if (MEMBER_KIND_BY_PROGRAM[cohort.programKind] !== cohort.memberKind) {
    errors.push('FACTION_MEMBER_COHORT_PROGRAM_KIND_MISMATCH');
  }
  if (!isNonNegativeSafeInteger(cohort.count, FACTION_COHORT_RULESET_V1.maximumCohortCount)
    || cohort.count < 1) errors.push('FACTION_MEMBER_COHORT_COUNT_INVALID');
  const count = isNonNegativeSafeInteger(cohort.count) ? cohort.count : 0;
  validateCountMap(cohort.genderDistribution, genderKeys(), count, 'MEMBER_GENDER', errors);
  validateCountMap(cohort.membershipTierDistribution, tierKeys(1, 5), count, 'MEMBER_RANK', errors);
  if (cohort.membershipStatusDistribution !== undefined) {
    validateCountMap(cohort.membershipStatusDistribution, ['active', 'suspended'], count, 'MEMBER_STATUS', errors);
  }
  if (cohort.joinedAtHoursDistribution !== undefined) {
    if (!isNonNegativeSafeInteger(cohort.unassessedJoinedAtCount, FACTION_COHORT_RULESET_V1.maximumCohortCount)
      || !isRecord(cohort.joinedAtHoursDistribution)) {
      errors.push('FACTION_MEMBER_COHORT_JOINED_AT_DISTRIBUTION_INVALID');
    } else {
      let joinedCount = Number(cohort.unassessedJoinedAtCount);
      for (const [key, value] of Object.entries(cohort.joinedAtHoursDistribution)) {
        const hours = Number(key);
        if (!Number.isFinite(hours) || hours < 0 || !isNonNegativeSafeInteger(value, FACTION_COHORT_RULESET_V1.maximumCohortCount)) {
          errors.push('FACTION_MEMBER_COHORT_JOINED_AT_BUCKET_INVALID');
        } else joinedCount += value;
      }
      if (joinedCount !== count) errors.push('FACTION_MEMBER_COHORT_JOINED_AT_TOTAL_MISMATCH');
    }
  } else if (cohort.unassessedJoinedAtCount !== undefined) {
    errors.push('FACTION_MEMBER_COHORT_JOINED_AT_UNASSESSED_WITHOUT_DISTRIBUTION');
  }
  validateCountMap(cohort.cultivationTierDistribution, tierKeys(0, 12), count, 'MEMBER_CULTIVATION', errors);
  validateCountMap(cohort.spiritTierDistribution, tierKeys(0, 12), count, 'MEMBER_SPIRIT', errors);
  validateCombatStatDistribution(cohort.combatStatDistribution, count, 'MEMBER', errors);
  validateExactValueDistribution(cohort.ageInDaysDistribution, cohort.unassessedAgeCount,
    count, 'MEMBER_AGE_IN_DAYS', 36_500_000, errors);
  validateExactValueDistribution(cohort.charmValueDistribution, cohort.unassessedCharmCount,
    count, 'MEMBER_CHARM', 1_000_000, errors);
  validateSkillProfileDistribution(cohort.skillProfileDistribution, cohort.unassessedSkillProfileCount, count, 'MEMBER', errors);
  if (cohort.professionProfileDistribution !== undefined) {
    validateProfessionProfileDistribution(
      cohort.professionProfileDistribution,
      cohort.unassessedProfessionProfileCount,
      count,
      'MEMBER',
      errors,
    );
  } else if (cohort.unassessedProfessionProfileCount !== undefined) {
    errors.push('FACTION_MEMBER_COHORT_PROFESSION_UNASSESSED_WITHOUT_DISTRIBUTION');
  }
  validateAptitudes(cohort.aptitudeTierDistribution, count, 'MEMBER', errors);
  validateMemberIndividualizationProfiles(
    cohort.individualizationProfiles,
    cohort.unprofiledIndividualizationCount,
    count,
    context,
    cohort,
    errors,
  );

  if (!Array.isArray(cohort.positionDistribution)
    || cohort.positionDistribution.length > FACTION_COHORT_RULESET_V1.maximumDistributionBuckets) {
    errors.push('FACTION_MEMBER_COHORT_POSITION_DISTRIBUTION_INVALID');
  } else {
    const positionIds = new Set<string>();
    let assigned = 0;
    for (const row of cohort.positionDistribution) {
      if (!row || !isStableId(row.positionId) || positionIds.has(row.positionId)
        || typeof row.titleSnapshot !== 'string' || !row.titleSnapshot.trim() || row.titleSnapshot.length > 48
        || !isStableId(row.organizationUnitFactionId)
        || !isNonNegativeSafeInteger(row.count, FACTION_COHORT_RULESET_V1.maximumCohortCount)
        || row.count < 1) {
        errors.push('FACTION_MEMBER_COHORT_POSITION_ROW_INVALID');
        continue;
      }
      positionIds.add(row.positionId);
      checkFactionRef(errors, row.organizationUnitFactionId, 'MEMBER_POSITION_ORG_UNIT', context);
      assigned += row.count;
      try { assertWorldTextAllowed(row.titleSnapshot, '群体职位称号'); }
      catch { errors.push('FACTION_MEMBER_COHORT_POSITION_TITLE_FORBIDDEN'); }
    }
    if (!isNonNegativeSafeInteger(cohort.unassignedPositionCount)
      || assigned + Number(cohort.unassignedPositionCount) !== count) {
      errors.push('FACTION_MEMBER_COHORT_POSITION_TOTAL_MISMATCH');
    }
  }

  if (!isNonNegativeSafeInteger(cohort.contributionPointsTotal, FACTION_COHORT_RULESET_V1.maximumContributionPoints)) {
    errors.push('FACTION_MEMBER_COHORT_CONTRIBUTION_TOTAL_INVALID');
  }
  const receiptTotal = validateReceipts(cohort.contributionReceipts, 'member', errors);
  if (receiptTotal !== cohort.contributionPointsTotal) errors.push('FACTION_MEMBER_COHORT_CONTRIBUTION_RECEIPT_TOTAL_MISMATCH');
  if (!isWorldHour(cohort.startedAtWorldHours) || !isWorldHour(cohort.updatedAtWorldHours)
    || cohort.updatedAtWorldHours < cohort.startedAtWorldHours
    || !isStableId(cohort.sourceEventId) || !isStableId(cohort.updatedByCharacterId)
    || !Number.isSafeInteger(cohort.revision) || cohort.revision < 1) {
    errors.push('FACTION_MEMBER_COHORT_PROVENANCE_INVALID');
  }
  if (cohort.contributionReceipts?.some(row => row.occurredAtWorldHours > cohort.updatedAtWorldHours)) {
    errors.push('FACTION_MEMBER_COHORT_RECEIPT_AFTER_UPDATED_AT');
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)] };
}

export function validateUnitTemplate(value: unknown, context: FactionCohortValidationContext): CohortValidation {
  const errors: string[] = [];
  if (!isRecord(value) || Object.keys(value).some(key => ![
    'schemaVersion', 'templateId', 'factionId', 'name', 'description', 'category', 'combatRole',
    'requiredGender', 'requiredCultivationTier', 'requiredSpiritTier', 'requiredAptitudes',
    'requiredSkills', 'equipmentItemIds', 'techniqueItemIds', 'medicineSupply',
    'movementCapabilities', 'recruitmentCostPerMember', 'trainingCostPerMember',
    'salaryPerMemberPerWorldDay', 'maintenanceCostPerMemberPerWorldDay', 'active',
    'createdAtWorldHours', 'createdByCharacterId', 'sourceEventId', 'revision',
  ].includes(key))) {
    return { ok: false, errors: ['FACTION_UNIT_TEMPLATE_OBJECT_INVALID'] };
  }
  const template = value as unknown as UnitTemplateV1;
  if (template.schemaVersion !== 1 || !isStableId(template.templateId)
    || template.factionId !== context.hostFactionId) errors.push('FACTION_UNIT_TEMPLATE_ID_OR_FACTION_INVALID');
  checkFactionRef(errors, template.factionId, 'UNIT_TEMPLATE_FACTION', context);
  if (typeof template.name !== 'string' || !template.name.trim() || template.name.length > 80
    || typeof template.description !== 'string' || template.description.length > 500) {
    errors.push('FACTION_UNIT_TEMPLATE_TEXT_INVALID');
  } else {
    try {
      assertWorldTextAllowed(template.name, '军事单位模板名称');
      assertWorldTextAllowed(template.description, '军事单位模板说明');
    } catch { errors.push('FACTION_UNIT_TEMPLATE_TEXT_FORBIDDEN'); }
  }
  if (!UNIT_CATEGORIES.includes(template.category) || !UNIT_ROLES.includes(template.combatRole)) {
    errors.push('FACTION_UNIT_TEMPLATE_CATEGORY_OR_ROLE_INVALID');
  }
  if (!['不限', '男性', '女性'].includes(String(template.requiredGender))) {
    errors.push('FACTION_UNIT_TEMPLATE_GENDER_INVALID');
  }
  if (!Number.isInteger(template.requiredCultivationTier) || template.requiredCultivationTier < 0 || template.requiredCultivationTier > 12
    || !Number.isInteger(template.requiredSpiritTier) || template.requiredSpiritTier < 0 || template.requiredSpiritTier > 12) {
    errors.push('FACTION_UNIT_TEMPLATE_REQUIRED_PROGRESSION_INVALID');
  }
  if (!Array.isArray(template.requiredAptitudes) || template.requiredAptitudes.length > APTITUDES.length) {
    errors.push('FACTION_UNIT_TEMPLATE_APTITUDES_INVALID');
  } else {
    const seen = new Set<string>();
    for (const row of template.requiredAptitudes) {
      if (!row || !APTITUDES.includes(row.aptitude) || seen.has(row.aptitude)
        || !Number.isInteger(row.minimumTier) || row.minimumTier < 0 || row.minimumTier > 5) {
        errors.push('FACTION_UNIT_TEMPLATE_APTITUDE_REQUIREMENT_INVALID');
      }
      if (row?.aptitude) seen.add(row.aptitude);
    }
  }
  if (!Array.isArray(template.requiredSkills) || template.requiredSkills.length > 40) {
    errors.push('FACTION_UNIT_TEMPLATE_SKILL_REQUIREMENTS_INVALID');
  } else {
    for (const row of template.requiredSkills) {
      if (!row || !Object.values(SkillType).includes(row.skillType)
        || !Number.isInteger(row.minimumTier) || row.minimumTier < 0 || row.minimumTier > 12
        || !Number.isInteger(row.minimumSubTier) || row.minimumSubTier < 0 || row.minimumSubTier > 4) {
        errors.push('FACTION_UNIT_TEMPLATE_SKILL_REQUIREMENT_INVALID');
      }
    }
  }
  const idSets: Array<[unknown, string]> = [
    [template.equipmentItemIds, 'EQUIPMENT'],
    [template.techniqueItemIds, 'TECHNIQUE'],
  ];
  for (const [valueRows, label] of idSets) {
    if (!Array.isArray(valueRows) || valueRows.length > 100
      || valueRows.some(id => !isStableId(id)) || new Set(valueRows).size !== valueRows.length) {
      errors.push(`FACTION_UNIT_TEMPLATE_${label}_IDS_INVALID`);
    }
  }
  if (!Array.isArray(template.medicineSupply) || template.medicineSupply.length > 100) {
    errors.push('FACTION_UNIT_TEMPLATE_MEDICINE_SUPPLY_INVALID');
  } else {
    const medicineIds = new Set<string>();
    for (const row of template.medicineSupply) {
      if (!row || !isStableId(row.itemId) || medicineIds.has(row.itemId)
        || !isNonNegativeSafeInteger(row.quantityPerMember, 1_000_000) || row.quantityPerMember < 1) {
        errors.push('FACTION_UNIT_TEMPLATE_MEDICINE_SUPPLY_ROW_INVALID');
      }
      if (row?.itemId) medicineIds.add(row.itemId);
    }
  }
  if (!Array.isArray(template.movementCapabilities) || !template.movementCapabilities.length
    || template.movementCapabilities.some(value => !MOVEMENT.includes(value))
    || new Set(template.movementCapabilities).size !== template.movementCapabilities.length) {
    errors.push('FACTION_UNIT_TEMPLATE_MOVEMENT_INVALID');
  }
  for (const [key, value] of [
    ['RECRUITMENT', template.recruitmentCostPerMember],
    ['TRAINING', template.trainingCostPerMember],
    ['SALARY', template.salaryPerMemberPerWorldDay],
    ['MAINTENANCE', template.maintenanceCostPerMemberPerWorldDay],
  ] as const) {
    if (!isNonNegativeSafeInteger(value, FACTION_COHORT_RULESET_V1.maximumCurrencyPerMemberPerWorldDay)) {
      errors.push(`FACTION_UNIT_TEMPLATE_${key}_COST_INVALID`);
    }
  }
  if (typeof template.active !== 'boolean' || !isWorldHour(template.createdAtWorldHours)
    || !isStableId(template.createdByCharacterId) || !isStableId(template.sourceEventId)
    || !Number.isSafeInteger(template.revision) || template.revision < 1) {
    errors.push('FACTION_UNIT_TEMPLATE_PROVENANCE_INVALID');
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)] };
}

export function validateUnitCohort(
  value: unknown,
  context: FactionCohortValidationContext,
): CohortValidation {
  const errors: string[] = [];
  if (!isRecord(value) || Object.keys(value).some(key => ![
    'schemaVersion', 'rulesetId', 'cohortId', 'factionId', 'unitTemplateId', 'count',
    'militaryRankDistribution', 'genderDistribution', 'cultivationTierDistribution',
    'spiritTierDistribution', 'combatStatDistribution', 'ageInDaysDistribution', 'unassessedAgeCount',
    'charmValueDistribution', 'unassessedCharmCount', 'skillProfileDistribution',
    'unassessedSkillProfileCount', 'professionProfileDistribution', 'unassessedProfessionProfileCount',
    'individualizationProfiles', 'unprofiledIndividualizationCount',
    'aptitudeTierDistribution', 'equipmentSetDistribution',
    'unassignedEquipmentCount', 'supplyStatusDistribution', 'moraleBasisPoints',
    'trainingBasisPoints', 'experienceTotalPoints', 'contributionPointsTotal',
    'contributionReceipts', 'createdAtWorldHours', 'updatedAtWorldHours',
    'updatedByCharacterId', 'sourceEventId', 'revision',
  ].includes(key))) return { ok: false, errors: ['FACTION_UNIT_COHORT_OBJECT_INVALID'] };
  const cohort = value as unknown as UnitCohortV1;
  if (cohort.schemaVersion !== 1 || cohort.rulesetId !== FACTION_COHORT_RULESET_V1.id
    || !isStableId(cohort.cohortId) || cohort.factionId !== context.hostFactionId) {
    errors.push('FACTION_UNIT_COHORT_SCHEMA_OR_ID_INVALID');
  }
  checkFactionRef(errors, cohort.factionId, 'UNIT_COHORT_FACTION', context);
  if (!isStableId(cohort.unitTemplateId)) errors.push('FACTION_UNIT_COHORT_TEMPLATE_ID_INVALID');
  const template = context.unitTemplates?.get(cohort.unitTemplateId);
  if (context.unitTemplates && (!template || template.factionId !== cohort.factionId || !template.active)) {
    errors.push('FACTION_UNIT_COHORT_TEMPLATE_NOT_AVAILABLE');
  }
  if (!isNonNegativeSafeInteger(cohort.count, FACTION_COHORT_RULESET_V1.maximumCohortCount) || cohort.count < 1) {
    errors.push('FACTION_UNIT_COHORT_COUNT_INVALID');
  }
  const count = isNonNegativeSafeInteger(cohort.count) ? cohort.count : 0;
  validateCountMap(cohort.militaryRankDistribution, tierKeys(1, 5), count, 'UNIT_RANK', errors);
  validateCountMap(cohort.genderDistribution, genderKeys(), count, 'UNIT_GENDER', errors);
  validateCountMap(cohort.cultivationTierDistribution, tierKeys(0, 12), count, 'UNIT_CULTIVATION', errors);
  validateCountMap(cohort.spiritTierDistribution, tierKeys(0, 12), count, 'UNIT_SPIRIT', errors);
  validateCombatStatDistribution(cohort.combatStatDistribution, count, 'UNIT', errors);
  validateExactValueDistribution(cohort.ageInDaysDistribution, cohort.unassessedAgeCount,
    count, 'UNIT_AGE_IN_DAYS', 36_500_000, errors);
  validateExactValueDistribution(cohort.charmValueDistribution, cohort.unassessedCharmCount,
    count, 'UNIT_CHARM', 1_000_000, errors);
  validateSkillProfileDistribution(cohort.skillProfileDistribution, cohort.unassessedSkillProfileCount, count, 'UNIT', errors);
  if (cohort.professionProfileDistribution !== undefined) {
    validateProfessionProfileDistribution(
      cohort.professionProfileDistribution,
      cohort.unassessedProfessionProfileCount,
      count,
      'UNIT',
      errors,
    );
  } else if (cohort.unassessedProfessionProfileCount !== undefined) {
    errors.push('FACTION_UNIT_COHORT_PROFESSION_UNASSESSED_WITHOUT_DISTRIBUTION');
  }
  validateAptitudes(cohort.aptitudeTierDistribution, count, 'UNIT', errors);
  const indexedEquipmentSetIds = new Set<string>();
  if (Array.isArray(cohort.equipmentSetDistribution)) {
    for (const row of cohort.equipmentSetDistribution) {
      if (row && isStableId(row.equipmentSetId)) indexedEquipmentSetIds.add(row.equipmentSetId);
    }
  }
  validateUnitIndividualizationProfiles(
    cohort.individualizationProfiles,
    cohort.unprofiledIndividualizationCount,
    count,
    indexedEquipmentSetIds,
    cohort,
    errors,
  );

  if (!Array.isArray(cohort.equipmentSetDistribution)
    || cohort.equipmentSetDistribution.length > FACTION_COHORT_RULESET_V1.maximumDistributionBuckets) {
    errors.push('FACTION_UNIT_COHORT_EQUIPMENT_DISTRIBUTION_INVALID');
  } else {
    const seen = new Set<string>();
    let equipped = 0;
    for (const row of cohort.equipmentSetDistribution) {
      if (!row || !isStableId(row.equipmentSetId) || seen.has(row.equipmentSetId)
        || !isNonNegativeSafeInteger(row.count, FACTION_COHORT_RULESET_V1.maximumCohortCount) || row.count < 1) {
        errors.push('FACTION_UNIT_COHORT_EQUIPMENT_ROW_INVALID');
      }
      if (row?.equipmentSetId) seen.add(row.equipmentSetId);
      if (isNonNegativeSafeInteger(row?.count)) equipped += Number(row.count);
    }
    if (!isNonNegativeSafeInteger(cohort.unassignedEquipmentCount)
      || equipped + Number(cohort.unassignedEquipmentCount) !== count) {
      errors.push('FACTION_UNIT_COHORT_EQUIPMENT_TOTAL_MISMATCH');
    }
  }
  const supply = cohort.supplyStatusDistribution;
  if (!isRecord(supply) || Object.keys(supply).some(key => !['supplied', 'undersupplied', 'critical'].includes(key))
    || !Object.prototype.hasOwnProperty.call(supply, 'supplied')
    || !Object.prototype.hasOwnProperty.call(supply, 'undersupplied')
    || !Object.prototype.hasOwnProperty.call(supply, 'critical')
    || !isNonNegativeSafeInteger(supply.supplied, FACTION_COHORT_RULESET_V1.maximumCohortCount)
    || !isNonNegativeSafeInteger(supply.undersupplied, FACTION_COHORT_RULESET_V1.maximumCohortCount)
    || !isNonNegativeSafeInteger(supply.critical, FACTION_COHORT_RULESET_V1.maximumCohortCount)
    || Number(supply.supplied) + Number(supply.undersupplied) + Number(supply.critical) !== count) {
    errors.push('FACTION_UNIT_COHORT_SUPPLY_DISTRIBUTION_INVALID');
  }
  if (!isNonNegativeSafeInteger(cohort.moraleBasisPoints, 10_000)
    || !isNonNegativeSafeInteger(cohort.trainingBasisPoints, 10_000)
    || !isNonNegativeSafeInteger(cohort.experienceTotalPoints)
    || !isNonNegativeSafeInteger(cohort.contributionPointsTotal, FACTION_COHORT_RULESET_V1.maximumContributionPoints)) {
    errors.push('FACTION_UNIT_COHORT_QUALITY_OR_CONTRIBUTION_INVALID');
  }
  const receiptTotal = validateReceipts(cohort.contributionReceipts, 'unit', errors);
  if (receiptTotal !== cohort.contributionPointsTotal) errors.push('FACTION_UNIT_COHORT_CONTRIBUTION_RECEIPT_TOTAL_MISMATCH');
  if (!isWorldHour(cohort.createdAtWorldHours) || !isWorldHour(cohort.updatedAtWorldHours)
    || cohort.updatedAtWorldHours < cohort.createdAtWorldHours
    || !isStableId(cohort.updatedByCharacterId) || !isStableId(cohort.sourceEventId)
    || !Number.isSafeInteger(cohort.revision) || cohort.revision < 1) {
    errors.push('FACTION_UNIT_COHORT_PROVENANCE_INVALID');
  }
  if (cohort.contributionReceipts?.some(row => row.occurredAtWorldHours > cohort.updatedAtWorldHours)) {
    errors.push('FACTION_UNIT_COHORT_RECEIPT_AFTER_UPDATED_AT');
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)] };
}

export function validateFactionCohortWorldGraph(
  worldCountries: readonly import('../types').Country[],
): CohortValidation {
  const allFactions = allWorldFactions(worldCountries as import('../types').Country[]) as unknown[];
  const factions = new Map<string, Faction>();
  const errors: string[] = [];
  for (const raw of allFactions) {
    if (!isRecord(raw) || !isStableId(raw.id) || factions.has(raw.id)) {
      errors.push('FACTION_COHORT_WORLD_FACTION_ID_AMBIGUOUS');
      continue;
    }
    factions.set(raw.id, raw as unknown as Faction);
  }
  const factionIds = new Set(factions.keys());
  for (const faction of factions.values()) {
    const rawMemberCohorts = (faction as Faction & { memberCohorts?: unknown }).memberCohorts;
    const rawTemplates = (faction as Faction & { unitTemplates?: unknown }).unitTemplates;
    const rawUnitCohorts = (faction as Faction & { unitCohorts?: unknown }).unitCohorts;

    if (rawMemberCohorts !== undefined) {
      if (!Array.isArray(rawMemberCohorts)
        || rawMemberCohorts.length > FACTION_COHORT_RULESET_V1.maximumCohortRecordsPerFaction) {
        errors.push('FACTION_MEMBER_COHORT_COLLECTION_INVALID');
      } else {
        const seen = new Set<string>();
        for (const cohort of rawMemberCohorts) {
          errors.push(...validateMemberCohort(cohort, {
            hostFactionId: faction.id,
            factionIds,
            ...(faction.membershipPolicy ? { membershipPolicy: faction.membershipPolicy } : {}),
          }).errors);
          if (isRecord(cohort) && isStableId(cohort.cohortId)) {
            if (seen.has(cohort.cohortId)) errors.push('FACTION_MEMBER_COHORT_ID_DUPLICATE');
            seen.add(cohort.cohortId);
          }
        }
      }
    }

    const templates = rawTemplates === undefined ? [] : rawTemplates;
    const templateMap = new Map<string, UnitTemplateV1>();
    if (!Array.isArray(templates)
      || templates.length > FACTION_COHORT_RULESET_V1.maximumCohortRecordsPerFaction) {
      errors.push('FACTION_UNIT_TEMPLATE_COLLECTION_INVALID');
    } else {
      for (const template of templates) {
        errors.push(...validateUnitTemplate(template, {
          hostFactionId: faction.id,
          factionIds,
        }).errors);
        if (isRecord(template) && isStableId(template.templateId)) {
          if (templateMap.has(template.templateId)) errors.push('FACTION_UNIT_TEMPLATE_ID_DUPLICATE');
          else templateMap.set(template.templateId, template as unknown as UnitTemplateV1);
        }
      }
    }

    const unitCohorts = rawUnitCohorts === undefined ? [] : rawUnitCohorts;
    if (!Array.isArray(unitCohorts)
      || unitCohorts.length > FACTION_COHORT_RULESET_V1.maximumCohortRecordsPerFaction) {
      errors.push('FACTION_UNIT_COHORT_COLLECTION_INVALID');
    } else {
      const seen = new Set<string>();
      for (const cohort of unitCohorts) {
        errors.push(...validateUnitCohort(cohort, {
          hostFactionId: faction.id,
          factionIds,
          unitTemplates: templateMap,
        }).errors);
        if (isRecord(cohort) && isStableId(cohort.cohortId)) {
          if (seen.has(cohort.cohortId)) errors.push('FACTION_UNIT_COHORT_ID_DUPLICATE');
          seen.add(cohort.cohortId);
        }
      }
    }
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)] };
}


export interface CohortIndividualSkillRequirementV1 {
  type: SkillType;
  category?: string;
  subCategory?: string;
  minimumTier: number;
  minimumSubTier?: number;
}

export interface CohortProfessionRequirementV1 {
  id?: string;
  name?: string;
  type?: SkillType;
  minimumTier?: number;
}

export interface CohortIndividualProfileFilterV1 {
  gender?: CohortGender[];
  minimumAgeInDays?: number;
  maximumAgeInDays?: number;
  minimumCharmValue?: number;
  maximumCharmValue?: number;
  minimumCharmValueByGender?: Partial<Record<'男性' | '女性', number>>;
  maximumCharmValueByGender?: Partial<Record<'男性' | '女性', number>>;
  minimumCharmAptitudeByGender?: Partial<Record<'男性' | '女性', number>>;
  minimumCultivationTier?: number;
  maximumCultivationTier?: number;
  minimumSpiritTier?: number;
  maximumSpiritTier?: number;
  minimumAptitudes?: Partial<Record<CohortAptitude, number>>;
  minimumCombatStats?: Partial<Record<CohortCombatAttribute, { tier: number; subTier: number }>>;
  requiredSkills?: CohortIndividualSkillRequirementV1[];
  requiredProfessions?: CohortProfessionRequirementV1[];
}

export interface MemberCohortIndividualSelectionFilterV1 extends CohortIndividualProfileFilterV1 {
  memberKinds?: FactionMemberKind[];
  programKinds?: FactionMembershipProgramKind[];
  minimumMembershipTier?: number;
  maximumMembershipTier?: number;
  membershipStatuses?: Array<'active' | 'suspended'>;
  minimumJoinedAtHours?: number;
  maximumJoinedAtHours?: number;
  positionIds?: string[];
  organizationUnitFactionIds?: string[];
}

export interface UnitCohortIndividualSelectionFilterV1 extends CohortIndividualProfileFilterV1 {
  unitTemplateIds?: string[];
  unitCategories?: UnitCategory[];
  combatRoles?: UnitCombatRole[];
  minimumMilitaryRank?: number;
  maximumMilitaryRank?: number;
  equipmentSetIds?: string[];
  supplyStatuses?: Array<'supplied' | 'undersupplied' | 'critical'>;
}

export interface CohortIndividualSelectionResultV1<T> {
  ok: boolean;
  errors: string[];
  matchedCount: number;
  /** People without a validated joint profile remain visible, but are never guessed into the match count. */
  unprofiledCount: number;
  selectionIndexComplete: boolean;
  matchedProfiles: T[];
}

function validateIndividualProfileFilter(
  filter: CohortIndividualProfileFilterV1,
  errors: string[],
): void {
  const numericBounds: Array<[unknown, number, string]> = [
    [filter.minimumAgeInDays, 36_500_000, 'AGE_MIN'],
    [filter.maximumAgeInDays, 36_500_000, 'AGE_MAX'],
    [filter.minimumCharmValue, 1_000_000, 'CHARM_MIN'],
    [filter.maximumCharmValue, 1_000_000, 'CHARM_MAX'],
    [filter.minimumCultivationTier, 12, 'CULTIVATION_MIN'],
    [filter.maximumCultivationTier, 12, 'CULTIVATION_MAX'],
    [filter.minimumSpiritTier, 12, 'SPIRIT_MIN'],
    [filter.maximumSpiritTier, 12, 'SPIRIT_MAX'],
  ];
  for (const [value, maximum, label] of numericBounds) {
    if (value !== undefined
      && (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > maximum
        || ['AGE_MIN', 'AGE_MAX', 'CULTIVATION_MIN', 'CULTIVATION_MAX', 'SPIRIT_MIN', 'SPIRIT_MAX'].includes(label)
          && !Number.isSafeInteger(value))) {
      errors.push(`FACTION_COHORT_SELECTION_${label}_INVALID`);
    }
  }
  if (filter.minimumAgeInDays !== undefined && filter.maximumAgeInDays !== undefined
    && filter.minimumAgeInDays > filter.maximumAgeInDays) errors.push('FACTION_COHORT_SELECTION_AGE_RANGE_INVALID');
  if (filter.minimumCharmValue !== undefined && filter.maximumCharmValue !== undefined
    && filter.minimumCharmValue > filter.maximumCharmValue) errors.push('FACTION_COHORT_SELECTION_CHARM_RANGE_INVALID');
  if (filter.minimumCultivationTier !== undefined && filter.maximumCultivationTier !== undefined
    && filter.minimumCultivationTier > filter.maximumCultivationTier) errors.push('FACTION_COHORT_SELECTION_CULTIVATION_RANGE_INVALID');
  if (filter.minimumSpiritTier !== undefined && filter.maximumSpiritTier !== undefined
    && filter.minimumSpiritTier > filter.maximumSpiritTier) errors.push('FACTION_COHORT_SELECTION_SPIRIT_RANGE_INVALID');

  if (filter.gender !== undefined && (!Array.isArray(filter.gender) || !filter.gender.length
    || filter.gender.some(value => !GENDERS.includes(value)) || new Set(filter.gender).size !== filter.gender.length)) {
    errors.push('FACTION_COHORT_SELECTION_GENDER_INVALID');
  }
  for (const [field, maximum] of [
    ['minimumCharmValueByGender', 1_000_000],
    ['maximumCharmValueByGender', 1_000_000],
    ['minimumCharmAptitudeByGender', 5],
  ] as const) {
    const values = filter[field];
    if (values !== undefined && (!isRecord(values)
      || Object.keys(values).some(key => !['男性', '女性'].includes(key)))) {
      errors.push(`FACTION_COHORT_SELECTION_${field.toUpperCase()}_INVALID`);
    } else if (values) {
      for (const value of Object.values(values)) {
        if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > maximum) {
          errors.push(`FACTION_COHORT_SELECTION_${field.toUpperCase()}_VALUE_INVALID`);
        }
      }
    }
  }
  for (const gender of ['男性', '女性'] as const) {
    const minimum = filter.minimumCharmValueByGender?.[gender];
    const maximum = filter.maximumCharmValueByGender?.[gender];
    if (minimum !== undefined && maximum !== undefined && minimum > maximum) {
      errors.push('FACTION_COHORT_SELECTION_GENDERED_CHARM_RANGE_INVALID');
    }
  }
  if (filter.minimumAptitudes !== undefined) {
    if (!isRecord(filter.minimumAptitudes)
      || Object.keys(filter.minimumAptitudes).some(key => !APTITUDES.includes(key as CohortAptitude))) {
      errors.push('FACTION_COHORT_SELECTION_APTITUDE_FILTER_INVALID');
    } else {
      for (const value of Object.values(filter.minimumAptitudes)) {
        if (!Number.isInteger(value) || Number(value) < 1 || Number(value) > 5) {
          errors.push('FACTION_COHORT_SELECTION_APTITUDE_TIER_INVALID');
        }
      }
    }
  }
  if (filter.minimumCombatStats !== undefined) {
    if (!isRecord(filter.minimumCombatStats)
      || Object.keys(filter.minimumCombatStats).some(key => !COMBAT_ATTRIBUTES.includes(key as CohortCombatAttribute))) {
      errors.push('FACTION_COHORT_SELECTION_COMBAT_FILTER_INVALID');
    } else {
      for (const raw of Object.values(filter.minimumCombatStats)) {
        if (!isRecord(raw) || !Number.isInteger(raw.tier) || raw.tier < 0 || raw.tier > 12
          || !Number.isInteger(raw.subTier) || raw.subTier < 0 || raw.subTier > 4
          || raw.tier === 0 && raw.subTier !== 0) {
          errors.push('FACTION_COHORT_SELECTION_COMBAT_TIER_INVALID');
        }
      }
    }
  }
  if (filter.requiredSkills !== undefined) {
    if (!Array.isArray(filter.requiredSkills) || filter.requiredSkills.length > 40) {
      errors.push('FACTION_COHORT_SELECTION_SKILL_FILTER_INVALID');
    } else {
      for (const skill of filter.requiredSkills) {
        if (!skill || !Object.values(SkillType).includes(skill.type)
          || !Number.isInteger(skill.minimumTier) || skill.minimumTier < 0 || skill.minimumTier > 12
          || skill.minimumSubTier !== undefined
            && (!Number.isInteger(skill.minimumSubTier) || skill.minimumSubTier < 0 || skill.minimumSubTier > 4)
          || skill.category !== undefined && (typeof skill.category !== 'string' || !skill.category.trim() || skill.category.length > 80)
          || skill.subCategory !== undefined && (typeof skill.subCategory !== 'string' || !skill.subCategory.trim() || skill.subCategory.length > 80)) {
          errors.push('FACTION_COHORT_SELECTION_SKILL_REQUIREMENT_INVALID');
          continue;
        }
        try {
          if (skill.category) assertWorldTextAllowed(skill.category, 'Cohort 筛选技能类别');
          if (skill.subCategory) assertWorldTextAllowed(skill.subCategory, 'Cohort 筛选技能方向');
        } catch {
          errors.push('FACTION_COHORT_SELECTION_SKILL_FILTER_TEXT_FORBIDDEN');
        }
      }
    }
  }
  if (filter.requiredProfessions !== undefined) {
    if (!Array.isArray(filter.requiredProfessions) || filter.requiredProfessions.length > 40) {
      errors.push('FACTION_COHORT_SELECTION_PROFESSION_FILTER_INVALID');
    } else {
      for (const profession of filter.requiredProfessions) {
        if (!profession || profession.id === undefined && profession.name === undefined && profession.type === undefined
          || profession.id !== undefined && !isStableId(profession.id)
          || profession.name !== undefined && (typeof profession.name !== 'string' || !profession.name.trim() || profession.name.length > 80)
          || profession.type !== undefined && !Object.values(SkillType).includes(profession.type)
          || profession.minimumTier !== undefined && (!Number.isInteger(profession.minimumTier)
            || profession.minimumTier < 0 || profession.minimumTier > 12)) {
          errors.push('FACTION_COHORT_SELECTION_PROFESSION_REQUIREMENT_INVALID');
          continue;
        }
        try {
          if (profession.name) assertWorldTextAllowed(profession.name, 'Cohort 筛选职业名称');
        } catch {
          errors.push('FACTION_COHORT_SELECTION_PROFESSION_FILTER_TEXT_FORBIDDEN');
        }
      }
    }
  }
}

function profileMatchesFilter(
  profile: CohortIndividualProfileBaseV1,
  filter: CohortIndividualProfileFilterV1,
): boolean {
  if (filter.gender && !filter.gender.includes(profile.gender)) return false;
  if (filter.minimumAgeInDays !== undefined
    && (profile.ageInDays === null || profile.ageInDays < filter.minimumAgeInDays)) return false;
  if (filter.maximumAgeInDays !== undefined
    && (profile.ageInDays === null || profile.ageInDays > filter.maximumAgeInDays)) return false;
  if (filter.minimumCharmValue !== undefined
    && (profile.charmValue === null || profile.charmValue < filter.minimumCharmValue)) return false;
  if (filter.maximumCharmValue !== undefined
    && (profile.charmValue === null || profile.charmValue > filter.maximumCharmValue)) return false;
  if (profile.gender === '未知'
    && (filter.minimumCharmValueByGender || filter.maximumCharmValueByGender || filter.minimumCharmAptitudeByGender)) return false;
  if (profile.gender === '男性' || profile.gender === '女性') {
    const genderMin = filter.minimumCharmValueByGender?.[profile.gender];
    const genderMax = filter.maximumCharmValueByGender?.[profile.gender];
    const aptitudeMin = filter.minimumCharmAptitudeByGender?.[profile.gender];
    if (genderMin !== undefined && (profile.charmValue === null || profile.charmValue < genderMin)) return false;
    if (genderMax !== undefined && (profile.charmValue === null || profile.charmValue > genderMax)) return false;
    if (aptitudeMin !== undefined) {
      const charmAptitude = profile.aptitudes.charm;
      if (charmAptitude === null || charmAptitude < aptitudeMin) return false;
    }
  }
  if (filter.minimumCultivationTier !== undefined && profile.cultivationTier < filter.minimumCultivationTier) return false;
  if (filter.maximumCultivationTier !== undefined && profile.cultivationTier > filter.maximumCultivationTier) return false;
  if (filter.minimumSpiritTier !== undefined && profile.spiritTier < filter.minimumSpiritTier) return false;
  if (filter.maximumSpiritTier !== undefined && profile.spiritTier > filter.maximumSpiritTier) return false;

  for (const [aptitude, minimum] of Object.entries(filter.minimumAptitudes || {}) as Array<[CohortAptitude, number]>) {
    const tier = profile.aptitudes[aptitude];
    if (tier === null || tier < minimum) return false;
  }
  for (const [attribute, minimum] of Object.entries(filter.minimumCombatStats || {}) as Array<
    [CohortCombatAttribute, { tier: number; subTier: number }]
  >) {
    const current = profile.combatStats[attribute];
    if (current.tier < minimum.tier
      || current.tier === minimum.tier && current.subTier < minimum.subTier) return false;
  }
  if (filter.requiredSkills?.length) {
    if (!profile.skillsAssessed) return false;
    for (const required of filter.requiredSkills) {
      const matched = profile.skills.some(skill =>
        skill.type === required.type
        && (required.category === undefined || skill.category === required.category)
        && (required.subCategory === undefined || skill.subCategory === required.subCategory)
        && (skill.tier > required.minimumTier
          || skill.tier === required.minimumTier && skill.subTier >= (required.minimumSubTier ?? 0))
      );
      if (!matched) return false;
    }
  }
  if (filter.requiredProfessions?.length) {
    if (!profile.professionsAssessed) return false;
    for (const required of filter.requiredProfessions) {
      const matched = profile.professions.some(profession =>
        (required.id === undefined || profession.id === required.id)
        && (required.name === undefined || profession.name === required.name)
        && (required.type === undefined || profession.type === required.type)
        && (required.minimumTier === undefined || profession.tier >= required.minimumTier)
      );
      if (!matched) return false;
    }
  }
  return true;
}

function validateCohortSelectionIds(values: unknown, label: string): string[] {
  if (!Array.isArray(values) || !values.length
    || values.some(value => !isStableId(value)) || new Set(values).size !== values.length) {
    throw new Error(`FACTION_COHORT_SELECTION_${label}_INVALID`);
  }
  return values as string[];
}

/** Queries only joint, explicit member profiles; never intersects independent marginals by guesswork. */
export function selectMemberCohortIndividuals(
  cohort: MemberCohortV1,
  filter: MemberCohortIndividualSelectionFilterV1 = {},
  factionIds: ReadonlySet<string> = new Set([
    cohort.factionId,
    ...(cohort.organizationUnitFactionId ? [cohort.organizationUnitFactionId] : []),
    ...(cohort.individualizationProfiles || []).flatMap(row => row.organizationUnitFactionId ? [row.organizationUnitFactionId] : []),
  ]),
): CohortIndividualSelectionResultV1<MemberCohortIndividualizationProfileV1> {
  const errors = validateMemberCohort(cohort, { hostFactionId: cohort.factionId, factionIds }).errors;
  try { validateIndividualProfileFilter(filter, errors); }
  catch (error) { errors.push(error instanceof Error ? error.message : 'FACTION_COHORT_SELECTION_FILTER_INVALID'); }
  if (filter.memberKinds !== undefined
    && (!Array.isArray(filter.memberKinds) || !filter.memberKinds.length
      || filter.memberKinds.some(value => !MEMBER_KINDS.includes(value))
      || new Set(filter.memberKinds).size !== filter.memberKinds.length)) {
    errors.push('FACTION_COHORT_SELECTION_MEMBER_KIND_INVALID');
  }
  if (filter.programKinds !== undefined
    && (!Array.isArray(filter.programKinds) || !filter.programKinds.length
      || filter.programKinds.some(value => ![
        'school-student', 'sect-member', 'commercial-subscriber', 'association-member', 'party-member', 'generic-member',
      ].includes(value))
      || new Set(filter.programKinds).size !== filter.programKinds.length)) {
    errors.push('FACTION_COHORT_SELECTION_PROGRAM_KIND_INVALID');
  }
  for (const [value, label] of [
    [filter.minimumMembershipTier, 'MEMBERSHIP_TIER_MIN'],
    [filter.maximumMembershipTier, 'MEMBERSHIP_TIER_MAX'],
  ] as const) {
    if (value !== undefined && (!Number.isInteger(value) || value < 1 || value > 5)) {
      errors.push(`FACTION_COHORT_SELECTION_${label}_INVALID`);
    }
  }
  if (filter.minimumMembershipTier !== undefined && filter.maximumMembershipTier !== undefined
    && filter.minimumMembershipTier > filter.maximumMembershipTier) errors.push('FACTION_COHORT_SELECTION_MEMBERSHIP_RANGE_INVALID');
  if (filter.membershipStatuses !== undefined
    && (!Array.isArray(filter.membershipStatuses) || !filter.membershipStatuses.length
      || filter.membershipStatuses.some(status => !['active', 'suspended'].includes(status))
      || new Set(filter.membershipStatuses).size !== filter.membershipStatuses.length)) {
    errors.push('FACTION_COHORT_SELECTION_MEMBERSHIP_STATUS_INVALID');
  }
  for (const [value, label] of [
    [filter.minimumJoinedAtHours, 'JOINED_AT_MIN'],
    [filter.maximumJoinedAtHours, 'JOINED_AT_MAX'],
  ] as const) {
    if (value !== undefined && !isWorldHour(value)) errors.push(`FACTION_COHORT_SELECTION_${label}_INVALID`);
  }
  if (filter.minimumJoinedAtHours !== undefined && filter.maximumJoinedAtHours !== undefined
    && filter.minimumJoinedAtHours > filter.maximumJoinedAtHours) {
    errors.push('FACTION_COHORT_SELECTION_JOINED_AT_RANGE_INVALID');
  }
  let positionIds: string[] | undefined;
  let organizationUnitFactionIds: string[] | undefined;
  try {
    if (filter.positionIds !== undefined) positionIds = validateCohortSelectionIds(filter.positionIds, 'POSITION_IDS');
    if (filter.organizationUnitFactionIds !== undefined) organizationUnitFactionIds = validateCohortSelectionIds(filter.organizationUnitFactionIds, 'ORG_UNIT_IDS');
  } catch (error) { errors.push(error instanceof Error ? error.message : 'FACTION_COHORT_SELECTION_IDS_INVALID'); }
  if (filter.memberKinds && !filter.memberKinds.includes(cohort.memberKind)
    || filter.programKinds && !filter.programKinds.includes(cohort.programKind)) {
    return { ok: errors.length === 0, errors, matchedCount: 0, unprofiledCount: cohort.individualizationProfiles === undefined
      ? cohort.count : cohort.unprofiledIndividualizationCount ?? 0, selectionIndexComplete: false, matchedProfiles: [] };
  }
  if (errors.length) return {
    ok: false, errors: [...new Set(errors)], matchedCount: 0,
    unprofiledCount: cohort.individualizationProfiles === undefined || cohort.unprofiledIndividualizationCount === undefined
      ? cohort.count : cohort.unprofiledIndividualizationCount,
    selectionIndexComplete: false, matchedProfiles: [],
  };
  if (cohort.individualizationProfiles === undefined) return {
    ok: true, errors: [], matchedCount: 0, unprofiledCount: cohort.count,
    selectionIndexComplete: false, matchedProfiles: [],
  };
  const matchedProfiles = cohort.individualizationProfiles.filter(profile =>
    profileMatchesFilter(profile, filter)
    && (filter.minimumMembershipTier === undefined || profile.membershipTier >= filter.minimumMembershipTier)
    && (filter.maximumMembershipTier === undefined || profile.membershipTier <= filter.maximumMembershipTier)
    && (!filter.membershipStatuses || filter.membershipStatuses.includes(profile.membershipStatus))
    && (filter.minimumJoinedAtHours === undefined || profile.joinedAtHours >= filter.minimumJoinedAtHours)
    && (filter.maximumJoinedAtHours === undefined || profile.joinedAtHours <= filter.maximumJoinedAtHours)
    && (!positionIds || profile.positionId !== null && positionIds.includes(profile.positionId))
    && (!organizationUnitFactionIds || organizationUnitFactionIds.includes(profile.organizationUnitFactionId || cohort.organizationUnitFactionId || cohort.factionId))
  );
  return {
    ok: true,
    errors: [],
    matchedCount: matchedProfiles.reduce((sum, row) => sum + row.count, 0),
    unprofiledCount: cohort.unprofiledIndividualizationCount || 0,
    selectionIndexComplete: (cohort.unprofiledIndividualizationCount || 0) === 0,
    matchedProfiles,
  };
}

/** Queries only joint military profiles and optionally verifies the referenced active UnitTemplate. */
export function selectUnitCohortIndividuals(
  cohort: UnitCohortV1,
  filter: UnitCohortIndividualSelectionFilterV1 = {},
  options: {
    factionIds?: ReadonlySet<string>;
    unitTemplate?: UnitTemplateV1;
  } = {},
): CohortIndividualSelectionResultV1<UnitCohortIndividualizationProfileV1> {
  const factionIds = options.factionIds || new Set([cohort.factionId]);
  const templateMap = options.unitTemplate
    ? new Map([[options.unitTemplate.templateId, options.unitTemplate]])
    : undefined;
  const errors = validateUnitCohort(cohort, {
    hostFactionId: cohort.factionId, factionIds, ...(templateMap ? { unitTemplates: templateMap } : {}),
  }).errors;
  try { validateIndividualProfileFilter(filter, errors); }
  catch (error) { errors.push(error instanceof Error ? error.message : 'FACTION_COHORT_SELECTION_FILTER_INVALID'); }
  for (const [value, label] of [
    [filter.minimumMilitaryRank, 'MILITARY_RANK_MIN'],
    [filter.maximumMilitaryRank, 'MILITARY_RANK_MAX'],
  ] as const) {
    if (value !== undefined && (!Number.isInteger(value) || value < 1 || value > 5)) {
      errors.push(`FACTION_COHORT_SELECTION_${label}_INVALID`);
    }
  }
  if (filter.minimumMilitaryRank !== undefined && filter.maximumMilitaryRank !== undefined
    && filter.minimumMilitaryRank > filter.maximumMilitaryRank) errors.push('FACTION_COHORT_SELECTION_MILITARY_RANK_RANGE_INVALID');
  for (const values of [filter.unitTemplateIds, filter.equipmentSetIds]) {
    if (values !== undefined && (!Array.isArray(values) || !values.length
      || values.some(value => !isStableId(value)) || new Set(values).size !== values.length)) {
      errors.push('FACTION_COHORT_SELECTION_UNIT_IDS_INVALID');
    }
  }
  if (filter.unitCategories !== undefined && (!Array.isArray(filter.unitCategories) || !filter.unitCategories.length
    || filter.unitCategories.some(value => !UNIT_CATEGORIES.includes(value)))) {
    errors.push('FACTION_COHORT_SELECTION_UNIT_CATEGORY_INVALID');
  }
  if (filter.combatRoles !== undefined && (!Array.isArray(filter.combatRoles) || !filter.combatRoles.length
    || filter.combatRoles.some(value => !UNIT_ROLES.includes(value)))) {
    errors.push('FACTION_COHORT_SELECTION_COMBAT_ROLE_INVALID');
  }
  if (filter.supplyStatuses !== undefined && (!Array.isArray(filter.supplyStatuses) || !filter.supplyStatuses.length
    || filter.supplyStatuses.some(value => !['supplied', 'undersupplied', 'critical'].includes(value)))) {
    errors.push('FACTION_COHORT_SELECTION_SUPPLY_STATUS_INVALID');
  }
  if ((filter.unitCategories?.length || filter.combatRoles?.length) && !options.unitTemplate) {
    errors.push('FACTION_COHORT_SELECTION_UNIT_TEMPLATE_REQUIRED_FOR_ROLE_FILTER');
  }
  if (options.unitTemplate && (options.unitTemplate.factionId !== cohort.factionId
    || options.unitTemplate.templateId !== cohort.unitTemplateId || !options.unitTemplate.active)) {
    errors.push('FACTION_COHORT_SELECTION_UNIT_TEMPLATE_MISMATCH');
  }
  if (filter.unitTemplateIds && !filter.unitTemplateIds.includes(cohort.unitTemplateId)) {
    return { ok: errors.length === 0, errors, matchedCount: 0, unprofiledCount: cohort.individualizationProfiles === undefined
        ? cohort.count : cohort.unprofiledIndividualizationCount ?? 0,
      selectionIndexComplete: false, matchedProfiles: [] };
  }
  if (filter.unitCategories && options.unitTemplate && !filter.unitCategories.includes(options.unitTemplate.category)
    || filter.combatRoles && options.unitTemplate && !filter.combatRoles.includes(options.unitTemplate.combatRole)) {
    return { ok: errors.length === 0, errors, matchedCount: 0, unprofiledCount: cohort.count, selectionIndexComplete: false, matchedProfiles: [] };
  }
  if (errors.length) return {
    ok: false, errors: [...new Set(errors)], matchedCount: 0,
    unprofiledCount: cohort.individualizationProfiles === undefined || cohort.unprofiledIndividualizationCount === undefined
      ? cohort.count : cohort.unprofiledIndividualizationCount,
    selectionIndexComplete: false, matchedProfiles: [],
  };
  if (cohort.individualizationProfiles === undefined) return {
    ok: true, errors: [], matchedCount: 0, unprofiledCount: cohort.count,
    selectionIndexComplete: false, matchedProfiles: [],
  };
  const equipmentSetIds = filter.equipmentSetIds && new Set(filter.equipmentSetIds);
  const supplyStatuses = filter.supplyStatuses && new Set(filter.supplyStatuses);
  const matchedProfiles = cohort.individualizationProfiles.filter(profile =>
    profileMatchesFilter(profile, filter)
    && (filter.minimumMilitaryRank === undefined || profile.militaryRank >= filter.minimumMilitaryRank)
    && (filter.maximumMilitaryRank === undefined || profile.militaryRank <= filter.maximumMilitaryRank)
    && (!equipmentSetIds || profile.equipmentSetId !== null && equipmentSetIds.has(profile.equipmentSetId))
    && (!supplyStatuses || supplyStatuses.has(profile.supplyStatus))
  );
  return {
    ok: true,
    errors: [],
    matchedCount: matchedProfiles.reduce((sum, row) => sum + row.count, 0),
    unprofiledCount: cohort.unprofiledIndividualizationCount || 0,
    selectionIndexComplete: (cohort.unprofiledIndividualizationCount || 0) === 0,
    matchedProfiles,
  };
}


export interface MemberCohortMaterializationProfileV1 {
  cohort: MemberCohortV1 | null;
  removedProfile: MemberCohortIndividualizationProfileV1;
  removedCount: 1;
}

/** Decrements every known marginal only after an exact, count-one individual profile is selected. */
export function decrementMemberCohortForMaterialization(input: {
  cohort: MemberCohortV1;
  profileId: string;
  factionIds: ReadonlySet<string>;
  membershipPolicy: FactionMembershipPolicy;
  occurredAtWorldHours: number;
  updatedByCharacterId: string;
  sourceEventId: string;
}): MemberCohortMaterializationProfileV1 {
  const { cohort } = input;
  const validation = validateMemberCohort(cohort, {
    hostFactionId: cohort.factionId,
    factionIds: input.factionIds,
    membershipPolicy: input.membershipPolicy,
  });
  if (!validation.ok) throw new Error(`FACTION_MEMBER_COHORT_INVALID:${validation.errors.join(';')}`);
  if (!isWorldHour(input.occurredAtWorldHours) || !isStableId(input.updatedByCharacterId)
    || !isStableId(input.sourceEventId)) throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_PROVENANCE_INVALID');
  if (input.membershipPolicy.programKind !== cohort.programKind
    || validateFactionMembershipPolicy(input.membershipPolicy).length) {
    throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_POLICY_INVALID');
  }
  const profile = (cohort.individualizationProfiles || []).find(row => row.profileId === input.profileId);
  if (!profile) throw new Error('FACTION_MEMBER_COHORT_INDIVIDUAL_PROFILE_NOT_FOUND');
  if (profile.count !== 1) throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_REQUIRES_COUNT_ONE_PROFILE');
  if (!profile.membershipSnapshot) throw new Error('FACTION_MEMBER_COHORT_MEMBERSHIP_LEDGER_SNAPSHOT_REQUIRED');
  if (!Array.isArray(profile.membershipSnapshot.cohortContributionReceiptIds)) {
    throw new Error('FACTION_MEMBER_COHORT_COHORT_CONTRIBUTION_RECEIPT_LINKS_REQUIRED');
  }
  if (!profile.skillsAssessed || !profile.professionsAssessed) {
    throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_REQUIRES_ASSESSED_SKILL_AND_PROFESSION_PROFILES');
  }
  if (profile.ageInDays === null || profile.gender === '未知'
    || Object.values(profile.aptitudes).some(tier => tier === null)) {
    throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_REQUIRES_COMPLETE_IDENTITY_ATTRIBUTES');
  }
  if (profile.positionId !== null && !profile.positionSnapshot) {
    throw new Error('FACTION_MEMBER_COHORT_POSITION_SNAPSHOT_REQUIRED');
  }
  if (input.occurredAtWorldHours < cohort.updatedAtWorldHours) {
    throw new Error('FACTION_MEMBER_COHORT_MATERIALIZATION_TIME_REGRESSION');
  }

  const subtractRequired = (distribution: Record<string, number>, key: string, label: string): Record<string, number> => {
    const current = distribution[key];
    if (!isNonNegativeSafeInteger(current) || current < 1) throw new Error(`FACTION_MEMBER_COHORT_${label}_BUCKET_UNDERFLOW`);
    return { ...distribution, [key]: current - 1 };
  };
  const subtractSparse = (distribution: Record<string, number>, key: string, label: string): Record<string, number> => {
    const current = distribution[key];
    if (!isNonNegativeSafeInteger(current) || current < 1) throw new Error(`FACTION_MEMBER_COHORT_${label}_BUCKET_UNDERFLOW`);
    const next = { ...distribution };
    if (current === 1) delete next[key];
    else next[key] = current - 1;
    return next;
  };

  const genderDistribution: CohortGenderDistribution = { ...cohort.genderDistribution };
  const currentGenderCount = genderDistribution[profile.gender];
  if (!isNonNegativeSafeInteger(currentGenderCount) || currentGenderCount < 1) {
    throw new Error('FACTION_MEMBER_COHORT_GENDER_BUCKET_UNDERFLOW');
  }
  genderDistribution[profile.gender] = currentGenderCount - 1;
  const membershipTierDistribution = subtractRequired(cohort.membershipTierDistribution, String(profile.membershipTier), 'MEMBERSHIP_TIER');
  const cultivationTierDistribution = subtractRequired(cohort.cultivationTierDistribution, String(profile.cultivationTier), 'CULTIVATION');
  const spiritTierDistribution = subtractRequired(cohort.spiritTierDistribution, String(profile.spiritTier), 'SPIRIT');
  const combatStatDistribution = Object.fromEntries(COMBAT_ATTRIBUTES.map(attribute => [
    attribute,
    subtractSparse(cohort.combatStatDistribution[attribute], `${profile.combatStats[attribute].tier}:${profile.combatStats[attribute].subTier}`,
      `COMBAT_${attribute.toUpperCase()}`),
  ])) as Record<CohortCombatAttribute, Record<string, number>>;
  const aptitudeTierDistribution = Object.fromEntries(APTITUDES.map(aptitude => [
    aptitude,
    subtractRequired(cohort.aptitudeTierDistribution[aptitude], String(profile.aptitudes[aptitude]), `APTITUDE_${aptitude.toUpperCase()}`),
  ])) as CohortAptitudeDistribution;

  let ageInDaysDistribution = cohort.ageInDaysDistribution;
  let unassessedAgeCount = cohort.unassessedAgeCount;
  if (profile.ageInDays === null) {
    if (unassessedAgeCount < 1) throw new Error('FACTION_MEMBER_COHORT_AGE_UNASSESSED_UNDERFLOW');
    unassessedAgeCount -= 1;
  } else ageInDaysDistribution = subtractSparse(ageInDaysDistribution, String(profile.ageInDays), 'AGE');

  let charmValueDistribution = cohort.charmValueDistribution;
  let unassessedCharmCount = cohort.unassessedCharmCount;
  if (profile.charmValue === null) {
    if (unassessedCharmCount < 1) throw new Error('FACTION_MEMBER_COHORT_CHARM_UNASSESSED_UNDERFLOW');
    unassessedCharmCount -= 1;
  } else charmValueDistribution = subtractSparse(charmValueDistribution, String(profile.charmValue), 'CHARM');

  let skillProfileDistribution = cohort.skillProfileDistribution;
  let unassessedSkillProfileCount = cohort.unassessedSkillProfileCount;
  if (profile.skillsAssessed) {
    const signature = individualSkillSignature(profile.skills);
    const index = skillProfileDistribution.findIndex(row => individualSkillSignature(row.skills) === signature);
    if (index < 0 || skillProfileDistribution[index].count < 1) throw new Error('FACTION_MEMBER_COHORT_SKILL_PROFILE_BUCKET_UNDERFLOW');
    skillProfileDistribution = skillProfileDistribution.flatMap((row, rowIndex) => {
      if (rowIndex !== index) return [row];
      return row.count === 1 ? [] : [{ ...row, count: row.count - 1 }];
    });
  } else {
    if (unassessedSkillProfileCount < 1) throw new Error('FACTION_MEMBER_COHORT_SKILL_UNASSESSED_UNDERFLOW');
    unassessedSkillProfileCount -= 1;
  }

  let professionProfileDistribution = cohort.professionProfileDistribution;
  let unassessedProfessionProfileCount = cohort.unassessedProfessionProfileCount;
  if (!professionProfileDistribution || !isNonNegativeSafeInteger(unassessedProfessionProfileCount)) {
    throw new Error('FACTION_MEMBER_COHORT_PROFESSION_AGGREGATE_REQUIRED');
  }
  if (profile.professionsAssessed) {
    const signature = individualProfessionSignature(profile.professions);
    const index = professionProfileDistribution.findIndex(row => individualProfessionSignature(row.professions) === signature);
    if (index < 0 || professionProfileDistribution[index].count < 1) throw new Error('FACTION_MEMBER_COHORT_PROFESSION_PROFILE_BUCKET_UNDERFLOW');
    professionProfileDistribution = professionProfileDistribution.flatMap((row, rowIndex) => {
      if (rowIndex !== index) return [row];
      return row.count === 1 ? [] : [{ ...row, count: row.count - 1 }];
    });
  } else {
    if (unassessedProfessionProfileCount < 1) throw new Error('FACTION_MEMBER_COHORT_PROFESSION_UNASSESSED_UNDERFLOW');
    unassessedProfessionProfileCount -= 1;
  }

  let membershipStatusDistribution = cohort.membershipStatusDistribution;
  if (membershipStatusDistribution) {
    membershipStatusDistribution = subtractRequired(
      membershipStatusDistribution,
      profile.membershipStatus,
      'MEMBERSHIP_STATUS',
    ) as { active: number; suspended: number };
  }
  let joinedAtHoursDistribution = cohort.joinedAtHoursDistribution;
  let unassessedJoinedAtCount = cohort.unassessedJoinedAtCount;
  if (joinedAtHoursDistribution) {
    if (!isNonNegativeSafeInteger(unassessedJoinedAtCount)) throw new Error('FACTION_MEMBER_COHORT_JOINED_AT_UNASSESSED_INVALID');
    joinedAtHoursDistribution = subtractSparse(joinedAtHoursDistribution, String(profile.joinedAtHours), 'JOINED_AT');
  }

  const cohortContributionReceiptIds = new Set(profile.membershipSnapshot.cohortContributionReceiptIds);
  const transferredCohortReceipts = cohort.contributionReceipts.filter(row => cohortContributionReceiptIds.has(row.receiptId));
  if (transferredCohortReceipts.length !== cohortContributionReceiptIds.size) {
    throw new Error('FACTION_MEMBER_COHORT_CONTRIBUTION_RECEIPT_LINK_NOT_FOUND');
  }
  const transferredContributionPoints = transferredCohortReceipts.reduce((sum, row) => sum + row.contributionPoints, 0);
  if (transferredContributionPoints !== profile.membershipSnapshot.contributionPoints
    || transferredContributionPoints > cohort.contributionPointsTotal) {
    throw new Error('FACTION_MEMBER_COHORT_CONTRIBUTION_RECEIPT_LINK_TOTAL_MISMATCH');
  }
  const contributionReceipts = cohort.contributionReceipts.filter(row => !cohortContributionReceiptIds.has(row.receiptId));
  const contributionPointsTotal = cohort.contributionPointsTotal - transferredContributionPoints;

  let positionDistribution = cohort.positionDistribution;
  let unassignedPositionCount = cohort.unassignedPositionCount;
  if (profile.positionId === null) {
    if (unassignedPositionCount < 1) throw new Error('FACTION_MEMBER_COHORT_POSITION_UNASSIGNED_UNDERFLOW');
    unassignedPositionCount -= 1;
  } else {
    const index = positionDistribution.findIndex(row =>
      row.positionId === profile.positionId
      && row.organizationUnitFactionId === (profile.organizationUnitFactionId || cohort.factionId)
      && row.titleSnapshot === profile.positionSnapshot?.title);
    if (index < 0 || positionDistribution[index].count < 1) {
      throw new Error('FACTION_MEMBER_COHORT_POSITION_BUCKET_UNDERFLOW');
    }
    positionDistribution = positionDistribution.flatMap((row, rowIndex) => {
      if (rowIndex !== index) return [row];
      return row.count === 1 ? [] : [{ ...row, count: row.count - 1 }];
    });
  }

  const remainingProfiles = (cohort.individualizationProfiles || []).filter(row => row.profileId !== profile.profileId);
  const nextCount = cohort.count - 1;
  if (nextCount === 0) {
    if ((cohort.unprofiledIndividualizationCount || 0) !== 0 || remainingProfiles.length !== 0) {
      throw new Error('FACTION_MEMBER_COHORT_EMPTY_WITH_REMAINDER');
    }
    return { cohort: null, removedProfile: profile, removedCount: 1 };
  }
  const nextCohort: MemberCohortV1 = {
    ...cohort,
    count: nextCount,
    genderDistribution,
    membershipTierDistribution,
    cultivationTierDistribution,
    spiritTierDistribution,
    combatStatDistribution,
    aptitudeTierDistribution,
    ageInDaysDistribution: { ...ageInDaysDistribution },
    unassessedAgeCount,
    charmValueDistribution: { ...charmValueDistribution },
    unassessedCharmCount,
    skillProfileDistribution,
    unassessedSkillProfileCount,
    professionProfileDistribution,
    unassessedProfessionProfileCount,
    individualizationProfiles: remainingProfiles,
    unprofiledIndividualizationCount: cohort.unprofiledIndividualizationCount || 0,
    ...(membershipStatusDistribution ? { membershipStatusDistribution } : {}),
    ...(joinedAtHoursDistribution ? { joinedAtHoursDistribution } : {}),
    ...(joinedAtHoursDistribution ? { unassessedJoinedAtCount } : {}),
    positionDistribution,
    unassignedPositionCount,
    contributionReceipts,
    contributionPointsTotal,
    updatedAtWorldHours: input.occurredAtWorldHours,
    updatedByCharacterId: input.updatedByCharacterId,
    sourceEventId: input.sourceEventId,
    revision: cohort.revision + 1,
  };
  const nextValidation = validateMemberCohort(nextCohort, {
    hostFactionId: nextCohort.factionId,
    factionIds: input.factionIds,
    membershipPolicy: input.membershipPolicy,
  });
  if (!nextValidation.ok) throw new Error(`FACTION_MEMBER_COHORT_POST_MATERIALIZATION_INVALID:${nextValidation.errors.join(';')}`);
  return { cohort: nextCohort, removedProfile: profile, removedCount: 1 };
}

export function getFactionMemberCohortCount(faction: Faction): number {
  const rows = (faction as Faction & { memberCohorts?: unknown }).memberCohorts;
  if (!Array.isArray(rows)) return 0;
  return rows.reduce((sum, row) => sum + (
    isRecord(row) && isNonNegativeSafeInteger(row.count, FACTION_COHORT_RULESET_V1.maximumCohortCount)
      ? row.count : 0
  ), 0);
}

export function getFactionMilitaryCohortCount(faction: Faction): number {
  const rows = (faction as Faction & { unitCohorts?: unknown }).unitCohorts;
  if (!Array.isArray(rows)) return 0;
  return rows.reduce((sum, row) => sum + (
    isRecord(row) && isNonNegativeSafeInteger(row.count, FACTION_COHORT_RULESET_V1.maximumCohortCount)
      ? row.count : 0
  ), 0);
}
