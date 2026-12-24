import type {
  FactionMembershipAttendanceSource,
  FactionMembershipContributionReceipt,
  FactionMembershipPolicy,
  FactionMembershipRecord,
} from './factionMembershipRules';
import { recordFactionMembershipContribution, validateFactionMembershipPolicy } from './factionMembershipRules';

export interface FactionMembershipCoursePurchaseInput {
  factionId: string;
  characterId: string;
  offerId: string;
  /** The exact transaction ID used by the payer/payee EconomyLedger pair. */
  sourceReferenceId: string;
  tuition: number;
  occurredAtHours: number;
}

export interface FactionMembershipCoursePurchaseUpdate {
  membershipRecords: FactionMembershipRecord[];
  updatedRecord: FactionMembershipRecord;
  receipt: FactionMembershipContributionReceipt;
  changed: boolean;
}

function requireStableId(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`FACTION_MEMBERSHIP_COURSE_PURCHASE_${field.toUpperCase()}_INVALID`);
  }
  return value.trim();
}

function stableEventHash(value: string): string {
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193);
    second = Math.imul(second ^ code, 0x85ebca6b);
  }
  return `${(first >>> 0).toString(16).padStart(8, '0')}${(second >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Builds a stable contribution receipt from an already-authoritative course
 * tuition transaction. Zero-cost courses do not create a zero-effect receipt.
 * The source key deliberately excludes amount/time: a replay with changed
 * transaction facts must conflict instead of minting a second receipt.
 */
export function createFactionMembershipCoursePurchaseReceipt(
  input: FactionMembershipCoursePurchaseInput,
): FactionMembershipContributionReceipt | undefined {
  const factionId = requireStableId(input?.factionId, 'faction_id');
  const characterId = requireStableId(input?.characterId, 'character_id');
  const offerId = requireStableId(input?.offerId, 'offer_id');
  const sourceReferenceId = requireStableId(input?.sourceReferenceId, 'source_reference_id');
  if (!Number.isSafeInteger(input.tuition) || input.tuition < 0) {
    throw new Error('FACTION_MEMBERSHIP_COURSE_PURCHASE_TUITION_INVALID');
  }
  if (!Number.isFinite(input.occurredAtHours) || input.occurredAtHours < 0) {
    throw new Error('FACTION_MEMBERSHIP_COURSE_PURCHASE_TIME_INVALID');
  }
  if (input.tuition === 0) return undefined;

  const sourceHash = stableEventHash(JSON.stringify([factionId, characterId, offerId]));
  const sourceId = `faction-course-purchase:${sourceHash}`;
  return {
    receiptId: `receipt:${sourceId}`,
    kind: 'purchase',
    contributionPoints: 0,
    currencyAmount: input.tuition,
    serviceHours: 0,
    attendanceCount: 0,
    occurredAtHours: input.occurredAtHours,
    sourceId,
    sourceReferenceId,
    description: '完成组织课程学费支付',
  };
}

/**
 * Projects one verified tuition purchase into the active B-layer membership
 * record. It never creates membership, mutates course Enrollment, or treats a
 * suspended/terminated/legacy enrollment as a current membership.
 */
export function applyFactionMembershipCoursePurchase(
  input: FactionMembershipCoursePurchaseInput & {
    membershipRecords?: readonly FactionMembershipRecord[];
    policy: FactionMembershipPolicy;
  },
): FactionMembershipCoursePurchaseUpdate | undefined {
  const receipt = createFactionMembershipCoursePurchaseReceipt(input);
  if (!receipt || input.membershipRecords === undefined) return undefined;
  if (!Array.isArray(input.membershipRecords)) {
    throw new Error('FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID');
  }

  const ids = new Set<string>();
  const currentRows: FactionMembershipRecord[] = [];
  for (const raw of input.membershipRecords as readonly unknown[]) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID');
    }
    const row = raw as FactionMembershipRecord;
    if (row.factionId !== input.factionId || typeof row.membershipId !== 'string' || !row.membershipId.trim()) {
      throw new Error('FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID');
    }
    if (ids.has(row.membershipId)) throw new Error('FACTION_MEMBERSHIP_RECORD_COLLECTION_DUPLICATE_ID');
    ids.add(row.membershipId);
    if (row.characterId === input.characterId && (row.status === 'active' || row.status === 'suspended')) {
      currentRows.push(row);
    }
    if (row.status !== 'active' && row.status !== 'suspended' && row.status !== 'terminated') {
      throw new Error('FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID');
    }
  }

  if (currentRows.length > 1) throw new Error('FACTION_MEMBERSHIP_ACTIVE_RECORD_AMBIGUOUS');
  const current = currentRows[0];
  if (!current || current.status !== 'active') return undefined;

  const updatedRecord = recordFactionMembershipContribution(current, receipt, input.policy);
  if (updatedRecord === current) {
    return {
      membershipRecords: input.membershipRecords as FactionMembershipRecord[],
      updatedRecord: current,
      receipt,
      changed: false,
    };
  }

  return {
    membershipRecords: input.membershipRecords.map(row =>
      row.membershipId === current.membershipId ? updatedRecord : row),
    updatedRecord,
    receipt,
    changed: true,
  };
}


export interface FactionMembershipWorkShiftAttendanceInput {
  factionId: string;
  characterId: string;
  /** Stable semantic identity of one scheduled shift, not a tick timestamp. */
  contractId: string;
  /** Committed domain event ID for the verified attendance command. */
  sourceReferenceId: string;
  occurredAtHours: number;
}

export interface FactionMembershipWorkShiftAttendanceUpdate {
  membershipRecords: FactionMembershipRecord[];
  updatedRecord: FactionMembershipRecord;
  receipt: FactionMembershipContributionReceipt;
  changed: boolean;
}

/**
 * A scheduled work shift is only one verified attendance fact. It is not a
 * completed shift duration, service-hour total, production result, or wage.
 * The organization must explicitly enable this source on its B-layer policy.
 */
export function createFactionMembershipWorkShiftAttendanceReceipt(
  input: FactionMembershipWorkShiftAttendanceInput,
  policy: FactionMembershipPolicy,
): FactionMembershipContributionReceipt | undefined {
  if (!policy?.enabled || !(policy.attendanceSources || []).includes('work-shift')) return undefined;
  const policyErrors = validateFactionMembershipPolicy(policy);
  if (policyErrors.length) throw new Error(`FACTION_MEMBERSHIP_POLICY_INVALID:${policyErrors.join(';')}`);
  const factionId = requireStableId(input?.factionId, 'faction_id');
  const characterId = requireStableId(input?.characterId, 'character_id');
  const contractId = requireStableId(input?.contractId, 'contract_id');
  const sourceReferenceId = requireStableId(input?.sourceReferenceId, 'source_reference_id');
  if (!Number.isFinite(input.occurredAtHours) || input.occurredAtHours < 0) {
    throw new Error('FACTION_MEMBERSHIP_WORK_SHIFT_TIME_INVALID');
  }
  const sourceHash = stableEventHash(JSON.stringify([factionId, characterId, contractId]));
  const sourceId = `npc-work-shift:${sourceHash}`;
  return {
    receiptId: `receipt:membership-work-shift:${sourceHash}`,
    kind: 'attendance',
    contributionPoints: 0,
    currencyAmount: 0,
    serviceHours: 0,
    attendanceCount: 1,
    occurredAtHours: input.occurredAtHours,
    sourceId,
    sourceReferenceId,
    description: '完成经劳动合同、排班、技能资格与地点核验的一次工作班次到岗（仅计一次出勤）',
  };
}

/**
 * Credits one work-shift attendance fact only to an already-active B-layer
 * member of the exact employer organization. Employment never creates or
 * implies membership; suspended/terminated/legacy workers accrue nothing.
 */
export function applyFactionMembershipWorkShiftAttendance(
  input: FactionMembershipWorkShiftAttendanceInput & {
    membershipRecords?: readonly FactionMembershipRecord[];
    policy: FactionMembershipPolicy;
  },
): FactionMembershipWorkShiftAttendanceUpdate | undefined {
  const receipt = createFactionMembershipWorkShiftAttendanceReceipt(input, input.policy);
  if (!receipt || input.membershipRecords === undefined) return undefined;
  if (!Array.isArray(input.membershipRecords)) {
    throw new Error('FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID');
  }

  const ids = new Set<string>();
  const currentRows: FactionMembershipRecord[] = [];
  for (const raw of input.membershipRecords as readonly unknown[]) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID');
    }
    const row = raw as FactionMembershipRecord;
    if (row.factionId !== input.factionId || typeof row.membershipId !== 'string' || !row.membershipId.trim()) {
      throw new Error('FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID');
    }
    if (ids.has(row.membershipId)) throw new Error('FACTION_MEMBERSHIP_RECORD_COLLECTION_DUPLICATE_ID');
    ids.add(row.membershipId);
    if (row.characterId === input.characterId && (row.status === 'active' || row.status === 'suspended')) {
      currentRows.push(row);
    }
    if (row.status !== 'active' && row.status !== 'suspended' && row.status !== 'terminated') {
      throw new Error('FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID');
    }
  }

  if (currentRows.length > 1) throw new Error('FACTION_MEMBERSHIP_ACTIVE_RECORD_AMBIGUOUS');
  const current = currentRows[0];
  if (!current || current.status !== 'active') return undefined;
  if (current.programKind !== input.policy.programKind) {
    throw new Error('FACTION_MEMBERSHIP_RECORD_PROGRAM_KIND_MISMATCH');
  }

  const priorReceipt = current.contributionReceipts.find(row => row.receiptId === receipt.receiptId);
  if (!priorReceipt && (receipt.occurredAtHours < current.joinedAtHours || receipt.occurredAtHours < current.updatedAtHours)) {
    // Do not backfill a historical shift into a later membership incarnation or
    // reorder an append-only ledger whose authoritative world time already advanced.
    return undefined;
  }
  const updatedRecord = recordFactionMembershipContribution(current, receipt, input.policy);
  if (updatedRecord === current) {
    return {
      membershipRecords: input.membershipRecords as FactionMembershipRecord[],
      updatedRecord: current,
      receipt,
      changed: false,
    };
  }

  return {
    membershipRecords: input.membershipRecords.map(row =>
      row.membershipId === current.membershipId ? updatedRecord : row),
    updatedRecord,
    receipt,
    changed: true,
  };
}
