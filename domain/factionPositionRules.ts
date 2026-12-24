import { assertWorldTextAllowed } from './worldContentPolicy';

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
      'schemaVersion', 'rulesetId', 'enabled', 'tierRetention', 'initialTierByRoleKind', 'tiers',
    ].includes(key))) {
    return ['FACTION_POSITION_POLICY_INVALID'];
  }

  const errors: string[] = [];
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
