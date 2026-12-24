import type {
  FactionMembershipContributionReceipt,
  FactionMembershipPolicy,
  FactionMembershipRecord,
} from './factionMembershipRules';
import { recordFactionMembershipContribution } from './factionMembershipRules';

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
