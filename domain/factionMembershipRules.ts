import './v416ModelExtensions';
import { assertWorldTextAllowed } from './worldContentPolicy';

export const FACTION_MEMBERSHIP_RULESET_V1 = Object.freeze({
  id: 'faction-membership-v1',
  version: 1,
  tierCount: 5,
  maxReceiptsPerRecord: 10_000,
  maxCurrencyAmount: Number.MAX_SAFE_INTEGER,
  maxServiceHours: 10_000_000,
} as const);

export type FactionMembershipProgramKind =
  | 'school-student'
  | 'sect-member'
  | 'commercial-subscriber'
  | 'association-member'
  | 'party-member'
  | 'generic-member';

export type FactionMembershipStatus = 'active' | 'suspended' | 'terminated';

/** Explicitly opted-in provenance sources for the B-layer attendance metric. */
export type FactionMembershipAttendanceSource = 'work-shift';

export type FactionMembershipMetric =
  | 'contributionPoints'
  | 'lifetimeSpend'
  | 'serviceHours'
  | 'attendanceCount'
  | 'examScore'
  | 'performanceScore'
  | 'cultivationTier'
  | 'spiritTier'
  | 'cultivationAptitudeTier'
  | 'spiritAptitudeTier'
  | 'enlightenmentAptitudeTier'
  | 'professionTier'
  | 'appointmentTier';

export type FactionMembershipMetricThreshold = Partial<Record<FactionMembershipMetric, number>>;

export interface FactionMembershipTierRule {
  tier: 1 | 2 | 3 | 4 | 5;
  label: string;
  description: string;
  /** Every configured metric must meet its threshold. */
  allOf: FactionMembershipMetricThreshold;
  /** Each entry is an AND-group; enough whole groups must be satisfied. */
  anyOf: FactionMembershipMetricThreshold[];
  minimumSatisfiedAnyOfGroups: number;
}

export interface FactionMembershipPolicy {
  schemaVersion: 1;
  rulesetId: typeof FACTION_MEMBERSHIP_RULESET_V1.id;
  enabled: boolean;
  programKind: FactionMembershipProgramKind;
  /** current-eligibility permits demotion; highest-attained retains prior tier. */
  tierRetention: 'current-eligibility' | 'highest-attained';
  /** Optional explicit sources that may count toward attendanceCount; absent/empty is fail-closed. */
  attendanceSources?: FactionMembershipAttendanceSource[];
  /** Points per verified service delivered by an active member as part of this exact organization. Zero disables this source. */
  serviceDeliveryContributionPoints?: number;
  tiers: FactionMembershipTierRule[];
}

export interface FactionMembershipQualificationEvidence {
  examScore?: number;
  performanceScore?: number;
  cultivationTier?: number;
  spiritTier?: number;
  cultivationAptitudeTier?: number;
  spiritAptitudeTier?: number;
  enlightenmentAptitudeTier?: number;
  professionTier?: number;
  appointmentTier?: number;
}

export interface FactionMembershipContributionReceipt {
  receiptId: string;
  kind: 'donation' | 'purchase' | 'service' | 'attendance' | 'study' | 'performance' | 'manual' | 'other';
  contributionPoints: number;
  currencyAmount: number;
  serviceHours: number;
  attendanceCount: number;
  occurredAtHours: number;
  /** Stable provenance key for the originating domain event. */
  sourceId?: string;
  /** Optional authoritative transaction/ledger reference for direct reconciliation. */
  sourceReferenceId?: string;
  description: string;
}

export interface FactionMembershipRecord {
  schemaVersion: 1;
  membershipId: string;
  factionId: string;
  characterId: string;
  programKind: FactionMembershipProgramKind;
  status: FactionMembershipStatus;
  currentTier: 1 | 2 | 3 | 4 | 5;
  highestTierAttained: 1 | 2 | 3 | 4 | 5;
  joinedAtHours: number;
  updatedAtHours: number;
  contributionPoints: number;
  lifetimeSpend: number;
  serviceHours: number;
  attendanceCount: number;
  qualificationEvidence: FactionMembershipQualificationEvidence;
  contributionReceipts: FactionMembershipContributionReceipt[];
}

export interface CreateFactionMembershipPolicyInput {
  programKind: FactionMembershipProgramKind;
  tierRetention?: 'current-eligibility' | 'highest-attained';
  tiers?: readonly FactionMembershipTierRule[];
  enabled?: boolean;
  serviceDeliveryContributionPoints?: number;
}

export interface CreateFactionMembershipRecordInput {
  membershipId: string;
  factionId: string;
  characterId: string;
  programKind: FactionMembershipProgramKind;
  joinedAtHours: number;
  policy: FactionMembershipPolicy;
  qualificationEvidence?: FactionMembershipQualificationEvidence;
}

export interface FactionMembershipTierResolution {
  eligibleTier: 1 | 2 | 3 | 4 | 5;
  currentTier: 1 | 2 | 3 | 4 | 5;
  highestTierAttained: 1 | 2 | 3 | 4 | 5;
  retention: 'current-eligibility' | 'highest-attained';
}

const TIER_LABELS: Record<FactionMembershipProgramKind, readonly string[]> = {
  'school-student': ['普通', '优秀', '精英', '天才', '序列'],
  'sect-member': ['外门', '内门', '精英', '核心', '序列'],
  'commercial-subscriber': ['普通会员', '银卡', '金卡', '铂金', '钻石'],
  'association-member': ['普通成员', '活跃成员', '骨干成员', '资深成员', '荣誉成员'],
  'party-member': ['普通成员', '积极成员', '骨干成员', '核心成员', '高级成员'],
  'generic-member': ['普通成员', '优秀成员', '精英成员', '核心成员', '序列成员'],
};

const DEFAULT_TIER_DESCRIPTIONS = [
  '正式加入该组织体系，取得基础成员身份。',
  '在基础参与、资格或贡献方面达到第二级标准。',
  '在组织认可的多项资格或贡献维度中达到第三级标准。',
  '在组织认可的多项资格或贡献维度中达到第四级标准。',
  '达到该组织体系的最高成员等级；具体称谓由组织配置。',
] as const;

const threshold = (...entries: Array<[FactionMembershipMetric, number]>): FactionMembershipMetricThreshold =>
  Object.fromEntries(entries) as FactionMembershipMetricThreshold;

function buildTier(
  tier: 1 | 2 | 3 | 4 | 5,
  label: string,
  allOf: FactionMembershipMetricThreshold = {},
  anyOf: FactionMembershipMetricThreshold[] = [],
  minimumSatisfiedAnyOfGroups = 0,
): FactionMembershipTierRule {
  return {
    tier,
    label,
    description: DEFAULT_TIER_DESCRIPTIONS[tier - 1],
    allOf,
    anyOf,
    minimumSatisfiedAnyOfGroups,
  };
}

function defaultTierRules(programKind: FactionMembershipProgramKind): FactionMembershipTierRule[] {
  const labels = TIER_LABELS[programKind];
  const t1 = buildTier(1, labels[0]);
  if (programKind === 'school-student') {
    return [
      t1,
      buildTier(2, labels[1], threshold(['attendanceCount', 8]), [
        threshold(['examScore', 60]), threshold(['cultivationAptitudeTier', 2]), threshold(['cultivationTier', 2]),
      ], 1),
      buildTier(3, labels[2], threshold(['attendanceCount', 20]), [
        threshold(['examScore', 75]), threshold(['cultivationAptitudeTier', 3]),
        threshold(['spiritAptitudeTier', 3]), threshold(['cultivationTier', 3]),
      ], 1),
      buildTier(4, labels[3], threshold(['attendanceCount', 40]), [
        threshold(['examScore', 85]), threshold(['cultivationAptitudeTier', 4]),
        threshold(['spiritAptitudeTier', 4]), threshold(['performanceScore', 85]),
      ], 2),
      buildTier(5, labels[4], threshold(['attendanceCount', 60]), [
        threshold(['examScore', 95]), threshold(['cultivationAptitudeTier', 5]),
        threshold(['spiritAptitudeTier', 5]), threshold(['performanceScore', 95]),
      ], 2),
    ];
  }
  if (programKind === 'sect-member') {
    return [
      t1,
      buildTier(2, labels[1], threshold(['contributionPoints', 100]), [
        threshold(['cultivationTier', 2]), threshold(['cultivationAptitudeTier', 2]), threshold(['appointmentTier', 1]),
      ], 1),
      buildTier(3, labels[2], threshold(['contributionPoints', 500]), [
        threshold(['cultivationTier', 3]), threshold(['cultivationAptitudeTier', 3]), threshold(['spiritAptitudeTier', 3]),
        threshold(['appointmentTier', 2]), threshold(['performanceScore', 70]),
      ], 1),
      buildTier(4, labels[3], threshold(['contributionPoints', 1_500]), [
        threshold(['cultivationTier', 5]), threshold(['cultivationAptitudeTier', 4]),
        threshold(['appointmentTier', 3]), threshold(['performanceScore', 85]),
      ], 2),
      buildTier(5, labels[4], threshold(['contributionPoints', 5_000]), [
        threshold(['cultivationTier', 8]), threshold(['cultivationAptitudeTier', 5]),
        threshold(['appointmentTier', 4]), threshold(['performanceScore', 95]),
      ], 2),
    ];
  }
  if (programKind === 'commercial-subscriber') {
    return [
      t1,
      buildTier(2, labels[1], threshold(['lifetimeSpend', 1_000])),
      buildTier(3, labels[2], threshold(['lifetimeSpend', 10_000])),
      buildTier(4, labels[3], threshold(['lifetimeSpend', 50_000])),
      buildTier(5, labels[4], threshold(['lifetimeSpend', 200_000])),
    ];
  }
  const contributions = [0, 100, 500, 1_500, 5_000] as const;
  const hours = [0, 5, 20, 60, 150] as const;
  return [
    t1,
    buildTier(2, labels[1], threshold(['contributionPoints', contributions[1]]), [
      threshold(['serviceHours', hours[1]]), threshold(['attendanceCount', 5]),
    ], 1),
    buildTier(3, labels[2], threshold(['contributionPoints', contributions[2]]), [
      threshold(['serviceHours', hours[2]]), threshold(['attendanceCount', 20]), threshold(['performanceScore', 65]),
    ], 1),
    buildTier(4, labels[3], threshold(['contributionPoints', contributions[3]]), [
      threshold(['serviceHours', hours[3]]), threshold(['attendanceCount', 50]), threshold(['performanceScore', 80]),
    ], 2),
    buildTier(5, labels[4], threshold(['contributionPoints', contributions[4]]), [
      threshold(['serviceHours', hours[4]]), threshold(['attendanceCount', 100]), threshold(['performanceScore', 95]),
    ], 2),
  ];
}

function safeText(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`FACTION_MEMBERSHIP_${field.toUpperCase()}_INVALID`);
  return assertWorldTextAllowed(value.trim(), field);
}

function validFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function validateThresholdMap(value: unknown, field: string): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [`FACTION_MEMBERSHIP_${field}_INVALID`];
  const errors: string[] = [];
  const allowed = new Set<FactionMembershipMetric>([
    'contributionPoints', 'lifetimeSpend', 'serviceHours', 'attendanceCount', 'examScore',
    'performanceScore', 'cultivationTier', 'spiritTier', 'cultivationAptitudeTier',
    'spiritAptitudeTier', 'enlightenmentAptitudeTier', 'professionTier', 'appointmentTier',
  ]);
  for (const [key, raw] of Object.entries(value)) {
    if (!allowed.has(key as FactionMembershipMetric) || !validFiniteNonNegative(raw)) {
      errors.push(`FACTION_MEMBERSHIP_${field}_METRIC_INVALID:${key}`);
      continue;
    }
    if (['examScore', 'performanceScore'].includes(key) && raw > 100) errors.push(`FACTION_MEMBERSHIP_${field}_SCORE_OUT_OF_RANGE:${key}`);
    if (key.endsWith('Tier') && (!Number.isInteger(raw) || raw > 12)) errors.push(`FACTION_MEMBERSHIP_${field}_TIER_OUT_OF_RANGE:${key}`);
    if (['contributionPoints', 'lifetimeSpend', 'attendanceCount'].includes(key) && !Number.isSafeInteger(raw)) {
      errors.push(`FACTION_MEMBERSHIP_${field}_COUNT_NOT_INTEGER:${key}`);
    }
  }
  return errors;
}

const QUALIFICATION_METRICS: readonly FactionMembershipMetric[] = [
  'examScore', 'performanceScore', 'cultivationTier', 'spiritTier', 'cultivationAptitudeTier',
  'spiritAptitudeTier', 'enlightenmentAptitudeTier', 'professionTier', 'appointmentTier',
];

function validateQualificationEvidence(value: unknown): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['FACTION_MEMBERSHIP_EVIDENCE_INVALID'];
  const errors: string[] = [];
  for (const [key, raw] of Object.entries(value)) {
    if (!(QUALIFICATION_METRICS as readonly string[]).includes(key) || !validFiniteNonNegative(raw)) {
      errors.push(`FACTION_MEMBERSHIP_EVIDENCE_METRIC_INVALID:${key}`);
      continue;
    }
    if (['examScore', 'performanceScore'].includes(key) && raw > 100) errors.push(`FACTION_MEMBERSHIP_EVIDENCE_SCORE_OUT_OF_RANGE:${key}`);
    if (key.endsWith('Tier') && (!Number.isInteger(raw) || raw > 12)) errors.push(`FACTION_MEMBERSHIP_EVIDENCE_TIER_OUT_OF_RANGE:${key}`);
  }
  return errors;
}

export function createDefaultFactionMembershipPolicy(input: {
  organizationType?: string;
  programKind?: FactionMembershipProgramKind | 'none';
  tierRetention?: 'current-eligibility' | 'highest-attained';
} = {}): FactionMembershipPolicy {
  const defaultProgramKind = ({
    high_school: 'school-student',
    university: 'school-student',
    sect: 'sect-member',
    association: 'association-member',
    government: 'party-member',
    research_institute: 'generic-member',
  } as Record<string, FactionMembershipProgramKind>)[input.organizationType || ''] || 'none';
  const programKind = input.programKind ?? defaultProgramKind;
  const enabled = programKind !== 'none';
  if (!enabled) {
    // A purely operational company/general organization has no member system
    // unless the designer explicitly chooses a membership program.
    return {
      schemaVersion: 1,
      rulesetId: FACTION_MEMBERSHIP_RULESET_V1.id,
      enabled: false,
      programKind: 'generic-member',
      tierRetention: input.tierRetention || 'current-eligibility',
      attendanceSources: [],
      serviceDeliveryContributionPoints: 0,
      tiers: defaultTierRules('generic-member'),
    };
  }
  return {
    schemaVersion: 1,
    rulesetId: FACTION_MEMBERSHIP_RULESET_V1.id,
    enabled: true,
    programKind,
    tierRetention: input.tierRetention || (programKind === 'commercial-subscriber' ? 'highest-attained' : 'current-eligibility'),
    attendanceSources: [],
    serviceDeliveryContributionPoints: 0,
    tiers: defaultTierRules(programKind),
  };
}

export function createFactionMembershipPolicy(input: CreateFactionMembershipPolicyInput): FactionMembershipPolicy {
  const policy: FactionMembershipPolicy = {
    schemaVersion: 1,
    rulesetId: FACTION_MEMBERSHIP_RULESET_V1.id,
    enabled: input.enabled !== false,
    programKind: input.programKind,
    tierRetention: input.tierRetention || (input.programKind === 'commercial-subscriber' ? 'highest-attained' : 'current-eligibility'),
    serviceDeliveryContributionPoints: input.serviceDeliveryContributionPoints ?? 0,
    tiers: (input.tiers || defaultTierRules(input.programKind)).map(row => ({
      ...row, allOf: { ...row.allOf }, anyOf: row.anyOf.map(group => ({ ...group })),
    })),
  };
  const errors = validateFactionMembershipPolicy(policy);
  if (errors.length) throw new Error(`FACTION_MEMBERSHIP_POLICY_INVALID:${errors.join(';')}`);
  return policy;
}

export function validateFactionMembershipPolicy(value: unknown): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['FACTION_MEMBERSHIP_POLICY_INVALID'];
  const policy = value as Record<string, unknown>;
  const validPrograms: readonly string[] = [
    'school-student', 'sect-member', 'commercial-subscriber', 'association-member', 'party-member', 'generic-member',
  ];
  if (policy.schemaVersion !== 1 || policy.rulesetId !== FACTION_MEMBERSHIP_RULESET_V1.id
    || typeof policy.enabled !== 'boolean' || !validPrograms.includes(String(policy.programKind))
    || !['current-eligibility', 'highest-attained'].includes(String(policy.tierRetention))) {
    return ['FACTION_MEMBERSHIP_POLICY_HEADER_INVALID'];
  }
  if (policy.attendanceSources !== undefined
    && (!Array.isArray(policy.attendanceSources)
      || policy.attendanceSources.some(source => source !== 'work-shift')
      || new Set(policy.attendanceSources).size !== policy.attendanceSources.length)) {
    return ['FACTION_MEMBERSHIP_ATTENDANCE_SOURCES_INVALID'];
  }
  if (policy.serviceDeliveryContributionPoints !== undefined
    && (!Number.isSafeInteger(policy.serviceDeliveryContributionPoints)
      || Number(policy.serviceDeliveryContributionPoints) < 0
      || Number(policy.serviceDeliveryContributionPoints) > 1_000_000_000)) {
    return ['FACTION_MEMBERSHIP_SERVICE_DELIVERY_POINTS_INVALID'];
  }
  if (policy.programKind === 'school-student'
    && Array.isArray(policy.attendanceSources)
    && policy.attendanceSources.includes('work-shift')) {
    return ['FACTION_MEMBERSHIP_WORK_SHIFT_CANNOT_COUNT_AS_SCHOOL_ATTENDANCE'];
  }
  if (!Array.isArray(policy.tiers) || policy.tiers.length !== FACTION_MEMBERSHIP_RULESET_V1.tierCount) {
    return ['FACTION_MEMBERSHIP_POLICY_REQUIRES_FIVE_TIERS'];
  }
  const errors: string[] = [];
  for (let index = 0; index < policy.tiers.length; index += 1) {
    const row = policy.tiers[index] as Record<string, unknown>;
    if (!row || row.tier !== index + 1) {
      errors.push(`FACTION_MEMBERSHIP_TIER_ORDER_INVALID:${index + 1}`);
      continue;
    }
    try { safeText(row.label, `成员等级${index + 1}名称`); } catch (error) { errors.push(error instanceof Error ? error.message : String(error)); }
    try { safeText(row.description, `成员等级${index + 1}说明`); } catch (error) { errors.push(error instanceof Error ? error.message : String(error)); }
    errors.push(...validateThresholdMap(row.allOf, `TIER_${index + 1}_ALLOF`));
    if (!Array.isArray(row.anyOf)) {
      errors.push(`FACTION_MEMBERSHIP_TIER_ANYOF_INVALID:${index + 1}`);
    } else {
      row.anyOf.forEach((group, groupIndex) => errors.push(...validateThresholdMap(group, `TIER_${index + 1}_ANYOF_${groupIndex + 1}`)));
    }
    if (!Number.isSafeInteger(row.minimumSatisfiedAnyOfGroups) || Number(row.minimumSatisfiedAnyOfGroups) < 0
      || Number(row.minimumSatisfiedAnyOfGroups) > (Array.isArray(row.anyOf) ? row.anyOf.length : 0)) {
      errors.push(`FACTION_MEMBERSHIP_TIER_ANYOF_COUNT_INVALID:${index + 1}`);
    }
  }
  const tierOne = policy.tiers[0] as Record<string, unknown>;
  if (tierOne && (Object.keys((tierOne.allOf || {}) as object).length > 0
    || Array.isArray(tierOne.anyOf) && (tierOne.anyOf.length > 0 || tierOne.minimumSatisfiedAnyOfGroups !== 0))) {
    errors.push('FACTION_MEMBERSHIP_BASE_TIER_MUST_BE_UNCONDITIONAL');
  }
  return errors;
}

function readMetrics(record: Pick<FactionMembershipRecord, 'contributionPoints' | 'lifetimeSpend' | 'serviceHours' | 'attendanceCount'>,
  evidence: FactionMembershipQualificationEvidence): Record<FactionMembershipMetric, number | undefined> {
  return {
    contributionPoints: record.contributionPoints,
    lifetimeSpend: record.lifetimeSpend,
    serviceHours: record.serviceHours,
    attendanceCount: record.attendanceCount,
    examScore: evidence.examScore,
    performanceScore: evidence.performanceScore,
    cultivationTier: evidence.cultivationTier,
    spiritTier: evidence.spiritTier,
    cultivationAptitudeTier: evidence.cultivationAptitudeTier,
    spiritAptitudeTier: evidence.spiritAptitudeTier,
    enlightenmentAptitudeTier: evidence.enlightenmentAptitudeTier,
    professionTier: evidence.professionTier,
    appointmentTier: evidence.appointmentTier,
  };
}

function groupSatisfied(group: FactionMembershipMetricThreshold, metrics: Record<FactionMembershipMetric, number | undefined>): boolean {
  return Object.entries(group).every(([key, required]) =>
    metrics[key as FactionMembershipMetric] !== undefined && Number(metrics[key as FactionMembershipMetric]) >= Number(required));
}

export function resolveFactionMembershipTier(input: {
  policy: FactionMembershipPolicy;
  evidence: FactionMembershipQualificationEvidence;
  contributionPoints?: number;
  lifetimeSpend?: number;
  serviceHours?: number;
  attendanceCount?: number;
  priorHighestTier?: number;
}): FactionMembershipTierResolution {
  const { policy } = input;
  const policyErrors = validateFactionMembershipPolicy(policy);
  if (policyErrors.length) throw new Error(`FACTION_MEMBERSHIP_POLICY_INVALID:${policyErrors.join(';')}`);
  if (!policy.enabled) throw new Error('FACTION_MEMBERSHIP_PROGRAM_DISABLED');
  const aggregate = {
    contributionPoints: input.contributionPoints ?? 0,
    lifetimeSpend: input.lifetimeSpend ?? 0,
    serviceHours: input.serviceHours ?? 0,
    attendanceCount: input.attendanceCount ?? 0,
  };
  for (const [key, value] of Object.entries(aggregate)) {
    if (!validFiniteNonNegative(value)) throw new Error(`FACTION_MEMBERSHIP_METRIC_INVALID:${key}`);
    if (key === 'attendanceCount' && !Number.isSafeInteger(value)) throw new Error('FACTION_MEMBERSHIP_METRIC_INVALID:attendanceCount');
  }
  const evidenceErrors = validateQualificationEvidence(input.evidence || {});
  if (evidenceErrors.length) throw new Error(`FACTION_MEMBERSHIP_EVIDENCE_INVALID:${evidenceErrors.join(';')}`);
  const metrics = readMetrics(aggregate, input.evidence || {});
  let eligibleTier: 1 | 2 | 3 | 4 | 5 = 1;
  for (const raw of policy.tiers) {
    const row = raw as FactionMembershipTierRule;
    if (!groupSatisfied(row.allOf, metrics)) continue;
    const satisfiedAnyOf = row.anyOf.filter(group => groupSatisfied(group, metrics)).length;
    if (satisfiedAnyOf < row.minimumSatisfiedAnyOfGroups) continue;
    eligibleTier = row.tier;
  }
  const priorHighest = input.priorHighestTier ?? 1;
  if (!Number.isInteger(priorHighest) || priorHighest < 1 || priorHighest > 5) throw new Error('FACTION_MEMBERSHIP_PRIOR_TIER_INVALID');
  const highestTierAttained = Math.max(priorHighest, eligibleTier) as 1 | 2 | 3 | 4 | 5;
  const currentTier = policy.tierRetention === 'highest-attained' ? highestTierAttained : eligibleTier;
  return {
    eligibleTier,
    currentTier,
    highestTierAttained,
    retention: policy.tierRetention,
  };
}

/**
 * Reconstitutes an already-existing B-layer membership when an aggregate
 * MemberCohort member is materialized as an individual Character.
 *
 * Unlike createFactionMembershipRecord (new admission), this factory preserves
 * the existing qualification evidence, status, tier history and verified
 * contribution ledger. It never charges admission fees or invents receipts.
 */
export interface RestoreFactionMembershipRecordInput {
  membershipId: string;
  factionId: string;
  characterId: string;
  programKind: FactionMembershipProgramKind;
  status: FactionMembershipStatus;
  currentTier: 1 | 2 | 3 | 4 | 5;
  highestTierAttained: 1 | 2 | 3 | 4 | 5;
  joinedAtHours: number;
  updatedAtHours: number;
  contributionPoints: number;
  lifetimeSpend: number;
  serviceHours: number;
  attendanceCount: number;
  qualificationEvidence: FactionMembershipQualificationEvidence;
  contributionReceipts: readonly FactionMembershipContributionReceipt[];
  policy: FactionMembershipPolicy;
}

export function restoreFactionMembershipRecordFromCohort(
  input: RestoreFactionMembershipRecordInput,
): FactionMembershipRecord {
  if (!input || !['active', 'suspended', 'terminated'].includes(input.status)
    || !Number.isInteger(input.currentTier) || input.currentTier < 1 || input.currentTier > 5
    || !Number.isInteger(input.highestTierAttained)
    || input.highestTierAttained < input.currentTier || input.highestTierAttained > 5
    || !validFiniteNonNegative(input.joinedAtHours)
    || !validFiniteNonNegative(input.updatedAtHours) || input.updatedAtHours < input.joinedAtHours
    || !validFiniteNonNegative(input.contributionPoints) || !Number.isSafeInteger(input.contributionPoints)
    || !validFiniteNonNegative(input.lifetimeSpend) || !Number.isSafeInteger(input.lifetimeSpend)
    || !validFiniteNonNegative(input.serviceHours)
    || !validFiniteNonNegative(input.attendanceCount) || !Number.isSafeInteger(input.attendanceCount)
    || !Array.isArray(input.contributionReceipts)) {
    throw new Error('FACTION_MEMBERSHIP_COHORT_SNAPSHOT_INVALID');
  }
  if (input.policy.programKind !== input.programKind) {
    throw new Error('FACTION_MEMBERSHIP_PROGRAM_KIND_MISMATCH');
  }
  const record: FactionMembershipRecord = {
    schemaVersion: 1,
    membershipId: input.membershipId,
    factionId: input.factionId,
    characterId: input.characterId,
    programKind: input.programKind,
    status: input.status,
    currentTier: input.currentTier,
    highestTierAttained: input.highestTierAttained,
    joinedAtHours: input.joinedAtHours,
    updatedAtHours: input.updatedAtHours,
    contributionPoints: input.contributionPoints,
    lifetimeSpend: input.lifetimeSpend,
    serviceHours: input.serviceHours,
    attendanceCount: input.attendanceCount,
    qualificationEvidence: { ...input.qualificationEvidence },
    contributionReceipts: input.contributionReceipts.map(receipt => ({ ...receipt })),
  };
  const errors = validateFactionMembershipRecord(record, input.policy);
  if (errors.length) {
    throw new Error(`FACTION_MEMBERSHIP_COHORT_SNAPSHOT_NOT_RECONCILABLE:${errors.join(';')}`);
  }
  return record;
}

export function createFactionMembershipRecord(input: CreateFactionMembershipRecordInput): FactionMembershipRecord {
  if (!/^[a-zA-Z0-9:_-]{8,180}$/.test(input.membershipId)
    || !/^[a-zA-Z0-9:_-]{3,180}$/.test(input.factionId)
    || !/^[a-zA-Z0-9:_-]{3,180}$/.test(input.characterId)
    || !validFiniteNonNegative(input.joinedAtHours)) {
    throw new Error('FACTION_MEMBERSHIP_ID_OR_TIME_INVALID');
  }
  const policyErrors = validateFactionMembershipPolicy(input.policy);
  if (policyErrors.length) throw new Error(`FACTION_MEMBERSHIP_POLICY_INVALID:${policyErrors.join(';')}`);
  if (!input.policy.enabled) throw new Error('FACTION_MEMBERSHIP_PROGRAM_DISABLED');
  if (input.policy.programKind !== input.programKind) throw new Error('FACTION_MEMBERSHIP_PROGRAM_KIND_MISMATCH');
  const evidence = { ...(input.qualificationEvidence || {}) };
  const evidenceErrors = validateQualificationEvidence(evidence);
  if (evidenceErrors.length) throw new Error(`FACTION_MEMBERSHIP_EVIDENCE_INVALID:${evidenceErrors.join(';')}`);
  const resolution = resolveFactionMembershipTier({
    policy: input.policy, evidence, priorHighestTier: 1,
  });
  return {
    schemaVersion: 1,
    membershipId: input.membershipId,
    factionId: input.factionId,
    characterId: input.characterId,
    programKind: input.programKind,
    status: 'active',
    currentTier: resolution.currentTier,
    highestTierAttained: resolution.highestTierAttained,
    joinedAtHours: input.joinedAtHours,
    updatedAtHours: input.joinedAtHours,
    contributionPoints: 0,
    lifetimeSpend: 0,
    serviceHours: 0,
    attendanceCount: 0,
    qualificationEvidence: evidence,
    contributionReceipts: [],
  };
}

function validateReceipt(value: unknown, joinedAtHours: number): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['FACTION_MEMBERSHIP_RECEIPT_INVALID'];
  const row = value as Record<string, unknown>;
  const validKinds = ['donation', 'purchase', 'service', 'attendance', 'study', 'performance', 'manual', 'other'];
  const errors: string[] = [];
  if (typeof row.receiptId !== 'string' || !/^[a-zA-Z0-9:_-]{8,180}$/.test(row.receiptId)
    || !validKinds.includes(String(row.kind))
    || !validFiniteNonNegative(row.contributionPoints) || !Number.isSafeInteger(row.contributionPoints)
    || !validFiniteNonNegative(row.currencyAmount) || !Number.isSafeInteger(row.currencyAmount)
    || !validFiniteNonNegative(row.serviceHours)
    || !validFiniteNonNegative(row.attendanceCount) || !Number.isSafeInteger(row.attendanceCount)
    || !validFiniteNonNegative(row.occurredAtHours) || Number(row.occurredAtHours) < joinedAtHours
    || typeof row.description !== 'string' || !row.description.trim()) {
    errors.push('FACTION_MEMBERSHIP_RECEIPT_FIELDS_INVALID');
  }
  if (validFiniteNonNegative(row.contributionPoints) && !Number.isSafeInteger(row.contributionPoints)) errors.push('FACTION_MEMBERSHIP_RECEIPT_POINTS_OVERFLOW');
  if (validFiniteNonNegative(row.currencyAmount) && Number(row.currencyAmount) > FACTION_MEMBERSHIP_RULESET_V1.maxCurrencyAmount) {
    errors.push('FACTION_MEMBERSHIP_RECEIPT_CURRENCY_OVERFLOW');
  }
  if (validFiniteNonNegative(row.serviceHours) && Number(row.serviceHours) > FACTION_MEMBERSHIP_RULESET_V1.maxServiceHours) {
    errors.push('FACTION_MEMBERSHIP_RECEIPT_SERVICE_HOURS_OVERFLOW');
  }
  try { safeText(row.description, '贡献收据说明'); } catch (error) { errors.push(error instanceof Error ? error.message : String(error)); }
  if (row.sourceId !== undefined && (typeof row.sourceId !== 'string' || !/^[a-zA-Z0-9:_-]{3,180}$/.test(row.sourceId))) {
    errors.push('FACTION_MEMBERSHIP_RECEIPT_SOURCE_ID_INVALID');
  }
  if (row.sourceReferenceId !== undefined
    && (typeof row.sourceReferenceId !== 'string' || !/^[a-zA-Z0-9:._-]{3,180}$/.test(row.sourceReferenceId))) {
    errors.push('FACTION_MEMBERSHIP_RECEIPT_SOURCE_REFERENCE_INVALID');
  }
  if ((Number(row.contributionPoints) || 0) === 0 && (Number(row.currencyAmount) || 0) === 0
    && (Number(row.serviceHours) || 0) === 0 && (Number(row.attendanceCount) || 0) === 0) {
    errors.push('FACTION_MEMBERSHIP_RECEIPT_HAS_NO_EFFECT');
  }
  return errors;
}

export function recordFactionMembershipContribution(
  current: FactionMembershipRecord,
  receipt: FactionMembershipContributionReceipt,
  policy: FactionMembershipPolicy,
): FactionMembershipRecord {
  const validation = validateFactionMembershipRecord(current, policy);
  if (validation.length) throw new Error(`FACTION_MEMBERSHIP_RECORD_INVALID:${validation.join(';')}`);
  if (current.status !== 'active') throw new Error('FACTION_MEMBERSHIP_RECORD_NOT_ACTIVE');
  const receiptErrors = validateReceipt(receipt, current.joinedAtHours);
  if (receiptErrors.length) throw new Error(`FACTION_MEMBERSHIP_RECEIPT_INVALID:${receiptErrors.join(';')}`);
  const existing = current.contributionReceipts.find(row => row.receiptId === receipt.receiptId);
  if (existing) {
    if (JSON.stringify(existing) !== JSON.stringify(receipt)) throw new Error('FACTION_MEMBERSHIP_RECEIPT_ID_CONFLICT');
    return current;
  }
  if (current.contributionReceipts.length >= FACTION_MEMBERSHIP_RULESET_V1.maxReceiptsPerRecord) {
    throw new Error('FACTION_MEMBERSHIP_RECEIPT_LIMIT_REACHED');
  }
  if (receipt.occurredAtHours < current.updatedAtHours) throw new Error('FACTION_MEMBERSHIP_RECEIPT_TIME_REGRESSION');
  const aggregate = {
    contributionPoints: current.contributionPoints + receipt.contributionPoints,
    lifetimeSpend: current.lifetimeSpend + receipt.currencyAmount,
    serviceHours: current.serviceHours + receipt.serviceHours,
    attendanceCount: current.attendanceCount + receipt.attendanceCount,
  };
  for (const [key, value] of Object.entries(aggregate)) {
    if (!Number.isSafeInteger(value) && key !== 'serviceHours') throw new Error(`FACTION_MEMBERSHIP_AGGREGATE_OVERFLOW:${key}`);
    if (!Number.isFinite(value) || value < 0) throw new Error(`FACTION_MEMBERSHIP_AGGREGATE_INVALID:${key}`);
    if (key === 'serviceHours' && value > FACTION_MEMBERSHIP_RULESET_V1.maxServiceHours) {
      throw new Error('FACTION_MEMBERSHIP_AGGREGATE_OVERFLOW:serviceHours');
    }
  }
  const resolution = resolveFactionMembershipTier({
    policy, evidence: current.qualificationEvidence, ...aggregate, priorHighestTier: current.highestTierAttained,
  });
  return {
    ...current,
    ...aggregate,
    currentTier: resolution.currentTier,
    highestTierAttained: resolution.highestTierAttained,
    updatedAtHours: receipt.occurredAtHours,
    contributionReceipts: [...current.contributionReceipts, { ...receipt }],
  };
}

export function updateFactionMembershipEvidence(
  current: FactionMembershipRecord,
  evidence: FactionMembershipQualificationEvidence,
  policy: FactionMembershipPolicy,
  updatedAtHours: number,
): FactionMembershipRecord {
  const validation = validateFactionMembershipRecord(current, policy);
  if (validation.length) throw new Error(`FACTION_MEMBERSHIP_RECORD_INVALID:${validation.join(';')}`);
  if (current.status !== 'active') throw new Error('FACTION_MEMBERSHIP_RECORD_NOT_ACTIVE');
  if (!validFiniteNonNegative(updatedAtHours) || updatedAtHours < current.updatedAtHours) {
    throw new Error('FACTION_MEMBERSHIP_TIME_REGRESSION');
  }
  const nextEvidence = { ...evidence };
  const evidenceErrors = validateQualificationEvidence(nextEvidence);
  if (evidenceErrors.length) throw new Error(`FACTION_MEMBERSHIP_EVIDENCE_INVALID:${evidenceErrors.join(';')}`);
  const resolution = resolveFactionMembershipTier({
    policy,
    evidence: nextEvidence,
    contributionPoints: current.contributionPoints,
    lifetimeSpend: current.lifetimeSpend,
    serviceHours: current.serviceHours,
    attendanceCount: current.attendanceCount,
    priorHighestTier: current.highestTierAttained,
  });
  return {
    ...current,
    currentTier: resolution.currentTier,
    highestTierAttained: resolution.highestTierAttained,
    qualificationEvidence: nextEvidence,
    updatedAtHours,
  };
}

/**
 * Membership lifecycle is B-layer only. It never edits employment contracts,
 * course Enrollment or territory citizenship projections.
 */
export function transitionFactionMembershipStatus(
  current: FactionMembershipRecord,
  nextStatus: FactionMembershipStatus,
  policy: FactionMembershipPolicy,
  updatedAtHours: number,
): FactionMembershipRecord {
  const validation = validateFactionMembershipRecord(current, policy);
  if (validation.length) throw new Error(`FACTION_MEMBERSHIP_RECORD_INVALID:${validation.join(';')}`);
  if (!['active', 'suspended', 'terminated'].includes(nextStatus)) {
    throw new Error('FACTION_MEMBERSHIP_STATUS_INVALID');
  }
  if (current.status === 'terminated' && nextStatus !== 'terminated') {
    throw new Error('FACTION_MEMBERSHIP_TERMINATED_IS_FINAL');
  }
  if (!validFiniteNonNegative(updatedAtHours) || updatedAtHours < current.updatedAtHours) {
    throw new Error('FACTION_MEMBERSHIP_TIME_REGRESSION');
  }
  if (current.status === nextStatus) return current;
  return { ...current, status: nextStatus, updatedAtHours };
}

export function validateFactionMembershipRecord(
  value: unknown,
  policy: FactionMembershipPolicy,
): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['FACTION_MEMBERSHIP_RECORD_INVALID'];
  const row = value as Record<string, unknown>;
  const errors: string[] = [];
  if (row.schemaVersion !== 1
    || typeof row.membershipId !== 'string' || !/^[a-zA-Z0-9:_-]{8,180}$/.test(row.membershipId)
    || typeof row.factionId !== 'string' || !row.factionId.trim()
    || typeof row.characterId !== 'string' || !row.characterId.trim()
    || row.programKind !== policy.programKind
    || !['active', 'suspended', 'terminated'].includes(String(row.status))
    || !Number.isInteger(row.currentTier) || Number(row.currentTier) < 1 || Number(row.currentTier) > 5
    || !Number.isInteger(row.highestTierAttained) || Number(row.highestTierAttained) < Number(row.currentTier)
    || Number(row.highestTierAttained) > 5
    || !validFiniteNonNegative(row.joinedAtHours) || !validFiniteNonNegative(row.updatedAtHours)
    || Number(row.updatedAtHours) < Number(row.joinedAtHours)
    || !validFiniteNonNegative(row.contributionPoints) || !Number.isSafeInteger(row.contributionPoints)
    || !validFiniteNonNegative(row.lifetimeSpend) || !Number.isSafeInteger(row.lifetimeSpend)
    || !validFiniteNonNegative(row.serviceHours) || !validFiniteNonNegative(row.attendanceCount)
    || !Number.isSafeInteger(row.attendanceCount)
    || !Array.isArray(row.contributionReceipts) || row.contributionReceipts.length > FACTION_MEMBERSHIP_RULESET_V1.maxReceiptsPerRecord) {
    errors.push('FACTION_MEMBERSHIP_RECORD_FIELDS_INVALID');
    return errors;
  }
  errors.push(...validateQualificationEvidence(row.qualificationEvidence));
  const receipts = row.contributionReceipts as FactionMembershipContributionReceipt[];
  const receiptIds = new Set<string>();
  const validReceipts: FactionMembershipContributionReceipt[] = [];
  const aggregate = { contributionPoints: 0, lifetimeSpend: 0, serviceHours: 0, attendanceCount: 0 };
  let lastReceiptTime = Number(row.joinedAtHours);
  for (const receipt of receipts) {
    const receiptErrors = validateReceipt(receipt, Number(row.joinedAtHours));
    errors.push(...receiptErrors);
    if (receiptErrors.length || !receipt || typeof receipt !== 'object' || Array.isArray(receipt)) continue;
    validReceipts.push(receipt);
    if (receiptIds.has(receipt.receiptId)) errors.push(`FACTION_MEMBERSHIP_DUPLICATE_RECEIPT:${receipt.receiptId}`);
    receiptIds.add(receipt.receiptId);
    if (receipt.occurredAtHours < lastReceiptTime) errors.push(`FACTION_MEMBERSHIP_RECEIPT_ORDER_INVALID:${receipt.receiptId}`);
    lastReceiptTime = receipt.occurredAtHours;
    aggregate.contributionPoints += receipt.contributionPoints;
    aggregate.lifetimeSpend += receipt.currencyAmount;
    aggregate.serviceHours += receipt.serviceHours;
    aggregate.attendanceCount += receipt.attendanceCount;
  }
  for (const [key, value] of Object.entries(aggregate)) {
    if (key !== 'serviceHours' && !Number.isSafeInteger(value)) {
      errors.push(`FACTION_MEMBERSHIP_RECEIPT_AGGREGATE_OVERFLOW:${key}`);
    } else if (!Number.isFinite(value) || value < 0
      || key === 'serviceHours' && value > FACTION_MEMBERSHIP_RULESET_V1.maxServiceHours) {
      errors.push(`FACTION_MEMBERSHIP_RECEIPT_AGGREGATE_INVALID:${key}`);
    }
  }
  for (const key of Object.keys(aggregate) as (keyof typeof aggregate)[]) {
    if (aggregate[key] !== row[key]) errors.push(`FACTION_MEMBERSHIP_RECEIPT_AGGREGATE_MISMATCH:${key}`);
  }
  if (validReceipts.some(receipt => receipt.occurredAtHours > Number(row.updatedAtHours))) {
    errors.push('FACTION_MEMBERSHIP_RECEIPT_AFTER_RECORD_UPDATE');
  }
  if (errors.length === 0) {
    const resolution = resolveFactionMembershipTier({
      policy,
      evidence: row.qualificationEvidence as FactionMembershipQualificationEvidence,
      contributionPoints: Number(row.contributionPoints),
      lifetimeSpend: Number(row.lifetimeSpend),
      serviceHours: Number(row.serviceHours),
      attendanceCount: Number(row.attendanceCount),
      priorHighestTier: Number(row.highestTierAttained),
    });
    if (resolution.currentTier !== row.currentTier || resolution.highestTierAttained !== row.highestTierAttained) {
      errors.push('FACTION_MEMBERSHIP_TIER_RESOLUTION_MISMATCH');
    }
  }
  return errors;
}
