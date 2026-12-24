import {
  transitionFactionMembershipStatus,
  validateFactionMembershipPolicy,
  validateFactionMembershipRecord,
  type FactionMembershipPolicy,
  type FactionMembershipRecord,
} from './factionMembershipRules';

export interface FactionMembershipDeparturePlan {
  /** undefined means the legacy Faction had no membershipRecords field. */
  membershipRecords?: FactionMembershipRecord[];
  terminatedMembershipId?: string;
}

/**
 * Prepare an append-only B-layer departure transition.
 * Does not touch course Enrollment, appointments, employment, or territory.
 * Malformed/ambiguous history is never silently discarded.
 */
export function prepareFactionMembershipDeparture(input: {
  factionId: string;
  characterId: string;
  membershipRecords?: unknown;
  membershipPolicy?: unknown;
  updatedAtHours: number;
}): FactionMembershipDeparturePlan {
  if (input.membershipRecords === undefined) return {};
  if (!Array.isArray(input.membershipRecords)) {
    throw new Error('FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID');
  }
  const rows = input.membershipRecords as unknown[];
  const seenIds = new Set<string>();
  const activeMatches: Array<{ index: number; record: FactionMembershipRecord }> = [];

  for (let index = 0; index < rows.length; index += 1) {
    const raw = rows[index];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID');
    }
    const record = raw as FactionMembershipRecord;
    if (record.factionId !== input.factionId
      || typeof record.membershipId !== 'string' || !record.membershipId.trim()
      || seenIds.has(record.membershipId)
      || typeof record.characterId !== 'string' || !record.characterId.trim()
      || !['active', 'suspended', 'terminated'].includes(String(record.status))) {
      throw new Error('FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID');
    }
    seenIds.add(record.membershipId);
    if (record.characterId === input.characterId
      && (record.status === 'active' || record.status === 'suspended')) {
      activeMatches.push({ index, record });
    }
  }

  if (activeMatches.length > 1) {
    throw new Error('FACTION_MEMBERSHIP_ACTIVE_RECORD_AMBIGUOUS');
  }
  if (activeMatches.length === 0) {
    return { membershipRecords: rows as FactionMembershipRecord[] };
  }
  if (input.membershipPolicy === undefined) {
    throw new Error('FACTION_MEMBERSHIP_POLICY_REQUIRED_FOR_ACTIVE_RECORD');
  }
  const policyErrors = validateFactionMembershipPolicy(input.membershipPolicy);
  if (policyErrors.length || !(input.membershipPolicy as FactionMembershipPolicy).enabled) {
    throw new Error(`FACTION_MEMBERSHIP_POLICY_INVALID_FOR_DEPARTURE:${policyErrors.join(';')}`);
  }
  const policy = input.membershipPolicy as FactionMembershipPolicy;
  const { index, record } = activeMatches[0];
  const recordErrors = validateFactionMembershipRecord(record, policy);
  if (recordErrors.length) {
    throw new Error(`FACTION_MEMBERSHIP_ACTIVE_RECORD_INVALID:${recordErrors.join(';')}`);
  }
  const terminated = transitionFactionMembershipStatus(record, 'terminated', policy, input.updatedAtHours);
  const next = rows.slice() as FactionMembershipRecord[];
  next[index] = terminated;
  return {
    membershipRecords: next,
    terminatedMembershipId: record.membershipId,
  };
}
