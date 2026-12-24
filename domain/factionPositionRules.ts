import { assertWorldTextAllowed } from './worldContentPolicy';
import './v214ModelExtensions';

export const FACTION_POSITION_RULESET_V1 = Object.freeze({
  id: 'faction-position-tier-v1',
  version: 1,
  tierCount: 5,
  maximumPositionContributionPoints: 1_000_000_000,
  maximumPositionServiceHours: 10_000_000,
  maximumPositionAttendanceCount: 1_000_000,
  maximumReceiptsPerAssignment: 5_000,
} as const);

export type FactionPositionTier = 1 | 2 | 3 | 4 | 5;
export type FactionPositionRoleKind =
  | 'leader'
  | 'owner'
  | 'controller'
  | 'manager'
  | 'supervisor'
  | 'executive'
  | 'custom';
export type FactionPositionTierRetention = 'current-eligibility' | 'highest-attained';

export interface FactionPositionEvidenceThreshold {
  contributionPoints?: number;
  serviceHours?: number;
  attendanceCount?: number;
}

export interface FactionPositionTierRule {
  tier: FactionPositionTier;
  label: string;
  description: string;
  /** Every configured metric must be satisfied to reach this tier by contribution. */
  allOf: FactionPositionEvidenceThreshold;
}

export type FactionPositionRoleStartingTiers = Record<FactionPositionRoleKind, FactionPositionTier>;

export interface FactionPositionPolicy {
  schemaVersion: 1;
  rulesetId: typeof FACTION_POSITION_RULESET_V1.id;
  enabled: boolean;
  tierRetention: FactionPositionTierRetention;
  /** Explicit role-based appointment floor; management/governance roles default to tier three. */
  initialTierByRoleKind: FactionPositionRoleStartingTiers;
  /** Explicit points per completed, ledger-backed professional service from this position. Zero disables this source. */
  serviceDeliveryContributionPoints?: number;
  tiers: FactionPositionTierRule[];
}

export interface FactionPositionContributionReceipt {
  receiptId: string;
  sourceId: string;
  sourceReferenceId: string;
  kind: 'work-shift-attendance' | 'service-delivery' | 'performance';
  contributionPoints: number;
  serviceHours: number;
  attendanceCount: number;
  occurredAtHours: number;
  description: string;
}

export interface FactionPositionEvidence {
  contributionPoints: number;
  serviceHours: number;
  attendanceCount: number;
}

export interface FactionPositionTierResolution {
  initialTier: FactionPositionTier;
  currentTier: FactionPositionTier;
  highestTierAttained: FactionPositionTier;
}

const ROLE_KINDS: readonly FactionPositionRoleKind[] = [
  'leader', 'owner', 'controller', 'manager', 'supervisor', 'executive', 'custom',
];

const DEFAULT_TIER_LABELS = [
  ['初任', '完成基础岗位职责并建立履职记录。'],
  ['熟练', '能够稳定独立承担本岗位职责。'],
  ['资深', '具备成熟业务经验或承担管理/核心专业职责。'],
  ['核心', '承担关键运营、跨部门协调或重要管理责任。'],
  ['领袖', '承担组织级战略、治理或最高专业责任。'],
] as const;

const DEFAULT_STARTING_TIERS: FactionPositionRoleStartingTiers = {
  leader: 3,
  owner: 3,
  controller: 3,
  manager: 3,
  supervisor: 3,
  executive: 3,
  custom: 1,
};

function isTier(value: unknown): value is FactionPositionTier {
  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 5;
}

function isNonNegativeSafeInteger(value: unknown, maximum: number): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= maximum;
}

function validateThreshold(value: unknown): value is FactionPositionEvidenceThreshold {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  if (Object.keys(row).some(key => !['contributionPoints', 'serviceHours', 'attendanceCount'].includes(key))) return false;
  return Object.entries(row).every(([key, metric]) => key === 'contributionPoints'
    ? isNonNegativeSafeInteger(metric, FACTION_POSITION_RULESET_V1.maximumPositionContributionPoints)
    : key === 'serviceHours'
      ? typeof metric === 'number' && Number.isFinite(metric) && metric >= 0 && metric <= FACTION_POSITION_RULESET_V1.maximumPositionServiceHours
      : isNonNegativeSafeInteger(metric, FACTION_POSITION_RULESET_V1.maximumPositionAttendanceCount));
}

export function createDefaultFactionPositionPolicy(): FactionPositionPolicy {
  return {
    schemaVersion: 1,
    rulesetId: FACTION_POSITION_RULESET_V1.id,
    enabled: true,
    tierRetention: 'current-eligibility',
    initialTierByRoleKind: { ...DEFAULT_STARTING_TIERS },
    serviceDeliveryContributionPoints: 0,
    tiers: DEFAULT_TIER_LABELS.map(([label, description], index) => ({
      tier: (index + 1) as FactionPositionTier,
      label,
      description,
      allOf: index === 0 ? {} : {
        contributionPoints: [0, 50, 250, 800, 2_000][index],
      },
    })),
  };
}

export function validateFactionPositionPolicy(value: unknown): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return ['FACTION_POSITION_POLICY_INVALID'];
  }
  const policy = value as Partial<FactionPositionPolicy>;
  if (policy.schemaVersion !== 1 || policy.rulesetId !== FACTION_POSITION_RULESET_V1.id
    || typeof policy.enabled !== 'boolean'
    || !['current-eligibility', 'highest-attained'].includes(String(policy.tierRetention))
    || !policy.initialTierByRoleKind || typeof policy.initialTierByRoleKind !== 'object'
    || Array.isArray(policy.initialTierByRoleKind)
    || Object.keys(policy).some(key => ![
      'schemaVersion', 'rulesetId', 'enabled', 'tierRetention', 'initialTierByRoleKind', 'serviceDeliveryContributionPoints', 'tiers',
    ].includes(key))) {
    return ['FACTION_POSITION_POLICY_INVALID'];
  }

  const errors: string[] = [];
  if (policy.serviceDeliveryContributionPoints !== undefined
    && (!isNonNegativeSafeInteger(policy.serviceDeliveryContributionPoints,
      FACTION_POSITION_RULESET_V1.maximumPositionContributionPoints))) {
    errors.push('FACTION_POSITION_SERVICE_DELIVERY_POINTS_INVALID');
  }
  const starting = policy.initialTierByRoleKind as Record<string, unknown>;
  if (Object.keys(starting).length !== ROLE_KINDS.length
    || ROLE_KINDS.some(kind => !isTier(starting[kind]))
    || Object.keys(starting).some(kind => !ROLE_KINDS.includes(kind as FactionPositionRoleKind))) {
    errors.push('FACTION_POSITION_ROLE_STARTING_TIERS_INVALID');
  } else {
    // Governance and management positions cannot be silently initialized as
    // entry-level labor; the stage specification explicitly permits them to
    // start at tier three while ordinary/custom operations begin at tier one.
    for (const roleKind of ['leader', 'owner', 'controller', 'manager', 'supervisor', 'executive'] as const) {
      if ((starting[roleKind] as number) < 3) {
        errors.push('FACTION_POSITION_MANAGEMENT_STARTS_BELOW_TIER_THREE');
      }
    }
  }

  if (!Array.isArray(policy.tiers) || policy.tiers.length !== FACTION_POSITION_RULESET_V1.tierCount) {
    errors.push('FACTION_POSITION_POLICY_REQUIRES_FIVE_TIERS');
  } else {
    for (let index = 0; index < policy.tiers.length; index += 1) {
      const row = policy.tiers[index];
      if (!row || row.tier !== index + 1 || typeof row.label !== 'string'
        || !row.label.trim() || row.label.length > 48 || typeof row.description !== 'string'
        || row.description.length > 500 || !validateThreshold(row.allOf)) {
        errors.push('FACTION_POSITION_TIER_RULE_INVALID');
        continue;
      }
      try {
        assertWorldTextAllowed(row.label, '组织职位等级称号');
        assertWorldTextAllowed(row.description, '组织职位等级说明');
      } catch {
        errors.push('FACTION_POSITION_TIER_TEXT_FORBIDDEN');
      }
      if (index > 0) {
        const previous = policy.tiers[index - 1].allOf || {};
        const current = row.allOf || {};
        for (const metric of ['contributionPoints', 'serviceHours', 'attendanceCount'] as const) {
          const priorValue = previous[metric] ?? 0;
          const currentValue = current[metric] ?? 0;
          if (currentValue < priorValue) errors.push('FACTION_POSITION_TIER_THRESHOLDS_NOT_MONOTONIC');
        }
      }
    }
  }
  return [...new Set(errors)];
}

export function getFactionPositionInitialTier(
  policy: FactionPositionPolicy,
  roleKind: FactionPositionRoleKind,
): FactionPositionTier {
  const errors = validateFactionPositionPolicy(policy);
  if (errors.length) throw new Error(`FACTION_POSITION_POLICY_INVALID:${errors.join(';')}`);
  if (!policy.enabled) throw new Error('FACTION_POSITION_POLICY_DISABLED');
  const tier = policy.initialTierByRoleKind[roleKind];
  if (!isTier(tier)) throw new Error('FACTION_POSITION_ROLE_STARTING_TIER_NOT_CONFIGURED');
  return tier;
}

function meetsThreshold(evidence: FactionPositionEvidence, threshold: FactionPositionEvidenceThreshold): boolean {
  return (threshold.contributionPoints === undefined || evidence.contributionPoints >= threshold.contributionPoints)
    && (threshold.serviceHours === undefined || evidence.serviceHours >= threshold.serviceHours)
    && (threshold.attendanceCount === undefined || evidence.attendanceCount >= threshold.attendanceCount);
}

export function resolveFactionPositionTier(input: {
  policy: FactionPositionPolicy;
  roleKind: FactionPositionRoleKind;
  evidence: FactionPositionEvidence;
  previousHighestTierAttained?: FactionPositionTier;
}): FactionPositionTierResolution {
  const initialTier = getFactionPositionInitialTier(input.policy, input.roleKind);
  const evidence = input.evidence;
  if (!isNonNegativeSafeInteger(evidence.contributionPoints, FACTION_POSITION_RULESET_V1.maximumPositionContributionPoints)
    || typeof evidence.serviceHours !== 'number' || !Number.isFinite(evidence.serviceHours)
    || evidence.serviceHours < 0 || evidence.serviceHours > FACTION_POSITION_RULESET_V1.maximumPositionServiceHours
    || !isNonNegativeSafeInteger(evidence.attendanceCount, FACTION_POSITION_RULESET_V1.maximumPositionAttendanceCount)) {
    throw new Error('FACTION_POSITION_EVIDENCE_INVALID');
  }
  const contributionEligibleTier = input.policy.tiers.reduce<FactionPositionTier>((highest, rule) =>
    meetsThreshold(evidence, rule.allOf) ? rule.tier : highest, 1);
  const currentTier = Math.max(initialTier, contributionEligibleTier) as FactionPositionTier;
  const highestTierAttained = Math.max(
    currentTier,
    input.previousHighestTierAttained || 1,
  ) as FactionPositionTier;
  return {
    initialTier,
    currentTier: input.policy.tierRetention === 'highest-attained' ? highestTierAttained : currentTier,
    highestTierAttained,
  };
}

export function cloneFactionPositionPolicy(policy: FactionPositionPolicy): FactionPositionPolicy {
  return {
    ...policy,
    initialTierByRoleKind: { ...policy.initialTierByRoleKind },
    tiers: policy.tiers.map(row => ({ ...row, allOf: { ...row.allOf } })),
  };
}

/** A role assignment's starting grade is derived from the explicit org policy, never from its title/name. */
export function resolveFactionPositionAssignment(input: {
  policy?: FactionPositionPolicy;
  roleKind: FactionPositionRoleKind;
  existing?: {
    organizationPositionTier?: FactionPositionTier;
    highestOrganizationPositionTier?: FactionPositionTier;
    organizationPositionContributionPoints?: number;
    organizationPositionServiceHours?: number;
    organizationPositionAttendanceCount?: number;
  };
}): {
  organizationPositionTier?: FactionPositionTier;
  highestOrganizationPositionTier?: FactionPositionTier;
  organizationPositionPolicyVersion?: 1;
  organizationPositionContributionPoints?: number;
  organizationPositionServiceHours?: number;
  organizationPositionAttendanceCount?: number;
} {
  if (!input.policy) return {};
  if (!input.policy.enabled) return {};
  const evidence = {
    contributionPoints: input.existing?.organizationPositionContributionPoints ?? 0,
    serviceHours: input.existing?.organizationPositionServiceHours ?? 0,
    attendanceCount: input.existing?.organizationPositionAttendanceCount ?? 0,
  };
  const resolved = resolveFactionPositionTier({
    policy: input.policy,
    roleKind: input.roleKind,
    evidence,
    previousHighestTierAttained: input.existing?.highestOrganizationPositionTier,
  });
  return {
    organizationPositionTier: input.existing?.organizationPositionTier
      ? Math.max(input.existing.organizationPositionTier, resolved.currentTier) as FactionPositionTier
      : resolved.currentTier,
    highestOrganizationPositionTier: Math.max(
      input.existing?.highestOrganizationPositionTier || 1,
      resolved.highestTierAttained,
    ) as FactionPositionTier,
    organizationPositionPolicyVersion: 1,
    organizationPositionContributionPoints: evidence.contributionPoints,
    organizationPositionServiceHours: evidence.serviceHours,
    organizationPositionAttendanceCount: evidence.attendanceCount,
  };
}


export interface FactionPositionWorkShiftAttendanceInput {
  employerFactionId: string;
  characterId: string;
  contractId: string;
  sourceReferenceId: string;
  occurredAtHours: number;
}

export interface FactionPositionWorkShiftAttendanceUpdate {
  profession: import('../types').Profession;
  receipt: FactionPositionContributionReceipt;
  changed: boolean;
}

function stablePositionSourceHash(value: string): string {
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < value.length; index += 1) {
    first = Math.imul(first ^ value.charCodeAt(index), 0x01000193);
    second = Math.imul(second ^ value.charCodeAt(index), 0x85ebca6b);
  }
  return `${(first >>> 0).toString(16).padStart(8, '0')}${(second >>> 0).toString(16).padStart(8, '0')}`;
}

function validStablePositionId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9:._-]{3,180}$/.test(value);
}

function samePositionReceipt(
  left: FactionPositionContributionReceipt,
  right: FactionPositionContributionReceipt,
): boolean {
  return left.receiptId === right.receiptId
    && left.sourceId === right.sourceId
    && left.sourceReferenceId === right.sourceReferenceId
    && left.kind === right.kind
    && left.contributionPoints === right.contributionPoints
    && left.serviceHours === right.serviceHours
    && left.attendanceCount === right.attendanceCount
    && left.occurredAtHours === right.occurredAtHours
    && left.description === right.description;
}

/**
 * A verified NPC work shift adds one C-layer attendance fact to the exact
 * employment contract. It does not imply full service hours, delivered work,
 * production output, contribution points, a pay change, or any B-layer membership.
 */
export function createFactionPositionWorkShiftAttendanceReceipt(
  input: FactionPositionWorkShiftAttendanceInput,
  policy: FactionPositionPolicy,
  profession: import('../types').Profession,
): FactionPositionContributionReceipt | undefined {
  const errors = validateFactionPositionPolicy(policy);
  if (errors.length) throw new Error(`FACTION_POSITION_POLICY_INVALID:${errors.join(';')}`);
  if (!policy.enabled) return undefined;
  if (!validStablePositionId(input?.employerFactionId)
    || !validStablePositionId(input?.characterId)
    || !validStablePositionId(input?.contractId)
    || !validStablePositionId(input?.sourceReferenceId)
    || !Number.isFinite(input.occurredAtHours) || input.occurredAtHours < 0) {
    throw new Error('FACTION_POSITION_WORK_SHIFT_INPUT_INVALID');
  }
  if (!profession || profession.id !== input.contractId
    || profession.employerFactionId !== input.employerFactionId
    || profession.contractStatus !== 'active') {
    throw new Error('FACTION_POSITION_WORK_SHIFT_CONTRACT_MISMATCH');
  }
  const roleKind = profession.organizationPositionRoleKind;
  const grade = profession.organizationPositionTier;
  const highestGrade = profession.highestOrganizationPositionTier ?? grade;
  if (roleKind === undefined && grade === undefined) return undefined;
  if (!roleKind || !isTier(grade) || !isTier(highestGrade)
    || profession.organizationPositionPolicyVersion !== 1
    || grade < policy.initialTierByRoleKind[roleKind]
    || highestGrade < grade) {
    throw new Error('FACTION_POSITION_WORK_SHIFT_POSITION_GRADE_INVALID');
  }
  // Event-scoped identity permits many attendance facts on one long-lived
  // Profession contract while keeping one immutable receipt per committed event.
  const sourceHash = stablePositionSourceHash(JSON.stringify([
    input.employerFactionId, input.characterId, input.contractId, input.sourceReferenceId,
  ]));
  return {
    receiptId: `receipt:c-position-work-shift:${sourceHash}`,
    sourceId: `c-position-work-shift:${sourceHash}`,
    sourceReferenceId: input.sourceReferenceId,
    kind: 'work-shift-attendance',
    contributionPoints: 0,
    serviceHours: 0,
    attendanceCount: 1,
    occurredAtHours: input.occurredAtHours,
    description: '完成经合同、排班、资格与地点核验的一次工作班次到岗（仅计 C 层一次出勤）',
  };
}

/** Idempotently adds a verified arrival to one C-layer Profession contract. */
export function applyFactionPositionWorkShiftAttendance(
  input: FactionPositionWorkShiftAttendanceInput & {
    policy: FactionPositionPolicy;
    profession: import('../types').Profession;
  },
): FactionPositionWorkShiftAttendanceUpdate | undefined {
  const receipt = createFactionPositionWorkShiftAttendanceReceipt(input, input.policy, input.profession);
  if (!receipt) return undefined;
  const profession = input.profession;
  const receipts = profession.organizationPositionReceipts || [];
  if (!Array.isArray(receipts) || receipts.length > FACTION_POSITION_RULESET_V1.maximumReceiptsPerAssignment) {
    throw new Error('FACTION_POSITION_RECEIPT_LIMIT_EXCEEDED');
  }
  const receiptIds = new Set<string>();
  for (const raw of receipts as unknown[]) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('FACTION_POSITION_RECEIPT_INVALID');
    }
    const row = raw as FactionPositionContributionReceipt;
    if (!validStablePositionId(row.receiptId) || !validStablePositionId(row.sourceId)
      || !validStablePositionId(row.sourceReferenceId)
      || !['work-shift-attendance', 'service-delivery', 'performance'].includes(row.kind)
      || !isNonNegativeSafeInteger(row.contributionPoints, FACTION_POSITION_RULESET_V1.maximumPositionContributionPoints)
      || typeof row.serviceHours !== 'number' || !Number.isFinite(row.serviceHours) || row.serviceHours < 0
      || !isNonNegativeSafeInteger(row.attendanceCount, FACTION_POSITION_RULESET_V1.maximumPositionAttendanceCount)
      || !Number.isFinite(row.occurredAtHours) || row.occurredAtHours < 0
      || typeof row.description !== 'string' || !row.description.trim()) {
      throw new Error('FACTION_POSITION_RECEIPT_INVALID');
    }
    if (receiptIds.has(row.receiptId)) throw new Error('FACTION_POSITION_RECEIPT_DUPLICATE_ID');
    receiptIds.add(row.receiptId);
  }
  const prior = receipts.find(row => row.receiptId === receipt.receiptId);
  if (prior) {
    if (!samePositionReceipt(prior, receipt)) {
      throw new Error('FACTION_POSITION_RECEIPT_ID_CONFLICT');
    }
    return { profession, receipt: prior, changed: false };
  }
  if (receipts.length >= FACTION_POSITION_RULESET_V1.maximumReceiptsPerAssignment) {
    throw new Error('FACTION_POSITION_RECEIPT_LIMIT_EXCEEDED');
  }

  const priorPoints = profession.organizationPositionContributionPoints ?? 0;
  const priorHours = profession.organizationPositionServiceHours ?? 0;
  const priorAttendance = profession.organizationPositionAttendanceCount ?? 0;
  if (!isNonNegativeSafeInteger(priorPoints, FACTION_POSITION_RULESET_V1.maximumPositionContributionPoints)
    || typeof priorHours !== 'number' || !Number.isFinite(priorHours)
    || priorHours < 0 || priorHours > FACTION_POSITION_RULESET_V1.maximumPositionServiceHours
    || !isNonNegativeSafeInteger(priorAttendance, FACTION_POSITION_RULESET_V1.maximumPositionAttendanceCount)) {
    throw new Error('FACTION_POSITION_EVIDENCE_INVALID');
  }
  if (receipt.occurredAtHours < (receipts.length ? receipts[receipts.length - 1].occurredAtHours : 0)) {
    throw new Error('FACTION_POSITION_RECEIPT_TIME_OUT_OF_ORDER');
  }

  const evidence = {
    contributionPoints: priorPoints,
    serviceHours: priorHours,
    attendanceCount: priorAttendance + 1,
  };
  if (evidence.attendanceCount > FACTION_POSITION_RULESET_V1.maximumPositionAttendanceCount) {
    throw new Error('FACTION_POSITION_EVIDENCE_INVALID');
  }
  const resolved = resolveFactionPositionTier({
    policy: input.policy,
    roleKind: profession.organizationPositionRoleKind!,
    evidence,
    previousHighestTierAttained: profession.highestOrganizationPositionTier ?? profession.organizationPositionTier,
  });
  const nextProfession: import('../types').Profession = {
    ...profession,
    organizationPositionTier: resolved.currentTier,
    highestOrganizationPositionTier: resolved.highestTierAttained,
    organizationPositionPolicyVersion: 1,
    organizationPositionContributionPoints: evidence.contributionPoints,
    organizationPositionServiceHours: evidence.serviceHours,
    organizationPositionAttendanceCount: evidence.attendanceCount,
    organizationPositionReceipts: [...receipts, receipt],
  };
  return { profession: nextProfession, receipt, changed: true };
}


export interface FactionPositionServiceDeliveryInput {
  employerFactionId: string;
  characterId: string;
  contractId: string;
  sourceReferenceId: string;
  occurredAtHours: number;
}

/**
 * Creates an opt-in C-layer receipt for a real professional service transaction.
 * It only awards organization-configured contribution points; a service receipt
 * does not imply unmeasured service hours or attendance.
 */
export function createFactionPositionServiceDeliveryReceipt(
  input: FactionPositionServiceDeliveryInput,
  policy: FactionPositionPolicy,
  profession: import('../types').Profession,
): FactionPositionContributionReceipt | undefined {
  const policyErrors = validateFactionPositionPolicy(policy);
  if (policyErrors.length) throw new Error(`FACTION_POSITION_POLICY_INVALID:${policyErrors.join(';')}`);
  if (!policy.enabled || (policy.serviceDeliveryContributionPoints ?? 0) === 0) return undefined;
  const points = policy.serviceDeliveryContributionPoints ?? 0;
  if (!isNonNegativeSafeInteger(points, FACTION_POSITION_RULESET_V1.maximumPositionContributionPoints)) {
    throw new Error('FACTION_POSITION_SERVICE_DELIVERY_POINTS_INVALID');
  }
  if (!validStablePositionId(input?.employerFactionId)
    || !validStablePositionId(input?.characterId)
    || !validStablePositionId(input?.contractId)
    || !validStablePositionId(input?.sourceReferenceId)
    || !Number.isFinite(input.occurredAtHours) || input.occurredAtHours < 0) {
    throw new Error('FACTION_POSITION_SERVICE_DELIVERY_INPUT_INVALID');
  }
  if (!profession || profession.id !== input.contractId
    || profession.employerFactionId !== input.employerFactionId
    || profession.contractStatus !== 'active') {
    throw new Error('FACTION_POSITION_SERVICE_DELIVERY_CONTRACT_MISMATCH');
  }
  const roleKind = profession.organizationPositionRoleKind;
  const tier = profession.organizationPositionTier;
  const highest = profession.highestOrganizationPositionTier ?? tier;
  if (roleKind === undefined && tier === undefined) return undefined;
  if (!roleKind || !isTier(tier) || !isTier(highest)
    || profession.organizationPositionPolicyVersion !== 1
    || tier < policy.initialTierByRoleKind[roleKind] || highest < tier) {
    throw new Error('FACTION_POSITION_SERVICE_DELIVERY_POSITION_INVALID');
  }
  const sourceHash = stablePositionSourceHash(JSON.stringify([
    input.employerFactionId, input.characterId, input.contractId, input.sourceReferenceId,
  ]));
  const sourceId = `c-position-service-delivery:${sourceHash}`;
  return {
    receiptId: `receipt:${sourceId}`,
    sourceId,
    sourceReferenceId: input.sourceReferenceId,
    kind: 'service-delivery',
    contributionPoints: points,
    serviceHours: 0,
    attendanceCount: 0,
    occurredAtHours: input.occurredAtHours,
    description: '完成经在职 Profession、生活职业技能和双方服务交易账本核验的岗位服务交付（按组织配置记贡献点）',
  };
}

export function applyFactionPositionServiceDelivery(
  input: FactionPositionServiceDeliveryInput & {
    policy: FactionPositionPolicy;
    profession: import('../types').Profession;
  },
): FactionPositionWorkShiftAttendanceUpdate | undefined {
  const receipt = createFactionPositionServiceDeliveryReceipt(input, input.policy, input.profession);
  if (!receipt) return undefined;
  const profession = input.profession;
  const receipts = profession.organizationPositionReceipts || [];
  if (!Array.isArray(receipts) || receipts.length > FACTION_POSITION_RULESET_V1.maximumReceiptsPerAssignment) {
    throw new Error('FACTION_POSITION_RECEIPT_LIMIT_EXCEEDED');
  }
  const receiptIds = new Set<string>();
  for (const raw of receipts as unknown[]) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('FACTION_POSITION_RECEIPT_INVALID');
    }
    const row = raw as FactionPositionContributionReceipt;
    if (!validStablePositionId(row.receiptId) || !validStablePositionId(row.sourceId)
      || !validStablePositionId(row.sourceReferenceId)
      || !['work-shift-attendance', 'service-delivery', 'performance'].includes(row.kind)
      || !isNonNegativeSafeInteger(row.contributionPoints, FACTION_POSITION_RULESET_V1.maximumPositionContributionPoints)
      || typeof row.serviceHours !== 'number' || !Number.isFinite(row.serviceHours) || row.serviceHours < 0
      || !isNonNegativeSafeInteger(row.attendanceCount, FACTION_POSITION_RULESET_V1.maximumPositionAttendanceCount)
      || !Number.isFinite(row.occurredAtHours) || row.occurredAtHours < 0
      || typeof row.description !== 'string' || !row.description.trim()) {
      throw new Error('FACTION_POSITION_RECEIPT_INVALID');
    }
    if (receiptIds.has(row.receiptId)) throw new Error('FACTION_POSITION_RECEIPT_DUPLICATE_ID');
    receiptIds.add(row.receiptId);
  }
  const prior = receipts.find(row => row.receiptId === receipt.receiptId);
  if (prior) {
    if (!samePositionReceipt(prior, receipt)) throw new Error('FACTION_POSITION_RECEIPT_ID_CONFLICT');
    return { profession, receipt: prior, changed: false };
  }
  if (receipts.length >= FACTION_POSITION_RULESET_V1.maximumReceiptsPerAssignment) {
    throw new Error('FACTION_POSITION_RECEIPT_LIMIT_EXCEEDED');
  }
  const priorPoints = profession.organizationPositionContributionPoints ?? 0;
  const priorHours = profession.organizationPositionServiceHours ?? 0;
  const priorAttendance = profession.organizationPositionAttendanceCount ?? 0;
  if (!isNonNegativeSafeInteger(priorPoints, FACTION_POSITION_RULESET_V1.maximumPositionContributionPoints)
    || typeof priorHours !== 'number' || !Number.isFinite(priorHours) || priorHours < 0
    || priorHours > FACTION_POSITION_RULESET_V1.maximumPositionServiceHours
    || !isNonNegativeSafeInteger(priorAttendance, FACTION_POSITION_RULESET_V1.maximumPositionAttendanceCount)) {
    throw new Error('FACTION_POSITION_EVIDENCE_INVALID');
  }
  if (receipt.occurredAtHours < (receipts.length ? receipts[receipts.length - 1].occurredAtHours : 0)) {
    throw new Error('FACTION_POSITION_RECEIPT_TIME_OUT_OF_ORDER');
  }
  const contributionPoints = priorPoints + receipt.contributionPoints;
  if (!isNonNegativeSafeInteger(contributionPoints, FACTION_POSITION_RULESET_V1.maximumPositionContributionPoints)) {
    throw new Error('FACTION_POSITION_EVIDENCE_INVALID');
  }
  const evidence = {
    contributionPoints,
    serviceHours: priorHours,
    attendanceCount: priorAttendance,
  };
  const resolved = resolveFactionPositionTier({
    policy: input.policy,
    roleKind: profession.organizationPositionRoleKind!,
    evidence,
    previousHighestTierAttained: profession.highestOrganizationPositionTier ?? profession.organizationPositionTier,
  });
  const nextProfession: import('../types').Profession = {
    ...profession,
    organizationPositionTier: resolved.currentTier,
    highestOrganizationPositionTier: resolved.highestTierAttained,
    organizationPositionPolicyVersion: 1,
    organizationPositionContributionPoints: evidence.contributionPoints,
    organizationPositionServiceHours: evidence.serviceHours,
    organizationPositionAttendanceCount: evidence.attendanceCount,
    organizationPositionReceipts: [...receipts, receipt],
  };
  return { profession: nextProfession, receipt, changed: true };
}
