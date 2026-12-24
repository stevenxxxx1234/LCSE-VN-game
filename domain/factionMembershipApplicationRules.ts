import {
  createFactionMembershipRecord,
  validateFactionMembershipPolicy,
  validateFactionMembershipRecord,
  type FactionMembershipPolicy,
  type FactionMembershipQualificationEvidence,
  type FactionMembershipRecord,
} from './factionMembershipRules';

export type FactionMembershipApplicationMode =
  | { kind: 'legacy' }
  | { kind: 'disabled' }
  | { kind: 'enabled'; policy: FactionMembershipPolicy };

/**
 * Missing policy preserves pre-V416 admission semantics.
 * An explicit disabled policy is different: it means this organization does
 * not accept B-layer members (but may still employ people through C-layer jobs).
 */
export function resolveFactionMembershipApplicationMode(value: unknown): FactionMembershipApplicationMode {
  if (value === undefined) return { kind: 'legacy' };
  const errors = validateFactionMembershipPolicy(value);
  if (errors.length) throw new Error(`FACTION_MEMBERSHIP_POLICY_INVALID:${errors.join(';')}`);
  const policy = value as FactionMembershipPolicy;
  return policy.enabled ? { kind: 'enabled', policy } : { kind: 'disabled' };
}

export function createFactionMembershipRecordForApplication(input: {
  mode: FactionMembershipApplicationMode;
  existingRecords?: unknown;
  factionId: string;
  characterId: string;
  membershipId: string;
  joinedAtHours: number;
  qualificationEvidence?: FactionMembershipQualificationEvidence;
}): FactionMembershipRecord | undefined {
  if (input.mode.kind === 'legacy') return undefined;
  if (input.mode.kind === 'disabled') throw new Error('FACTION_MEMBERSHIP_PROGRAM_DISABLED');
  const { policy } = input.mode;
  const rows = input.existingRecords === undefined ? [] : input.existingRecords;
  if (!Array.isArray(rows)) throw new Error('FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID');

  const seenIds = new Set<string>();
  let existingActiveForCharacter = 0;
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID');
    }
    const record = raw as FactionMembershipRecord;
    if (record.factionId !== input.factionId) {
      throw new Error('FACTION_MEMBERSHIP_RECORD_FACTION_MISMATCH');
    }
    if (typeof record.membershipId !== 'string' || seenIds.has(record.membershipId)) {
      throw new Error('FACTION_MEMBERSHIP_DUPLICATE_RECORD_ID');
    }
    seenIds.add(record.membershipId);

    // Historical terminated rows retain the program kind under which they
    // were created. A later policy edit may change its active template, but
    // must not reinterpret or rewrite terminated membership history.
    const recordProgramKind = record.programKind;
    const historicalPolicy = recordProgramKind === policy.programKind
      ? policy
      : { ...policy, programKind: recordProgramKind } as FactionMembershipPolicy;
    const validation = validateFactionMembershipRecord(record, historicalPolicy);
    if (validation.length) {
      throw new Error(`FACTION_MEMBERSHIP_EXISTING_RECORD_INVALID:${validation.join(';')}`);
    }
    if (record.characterId === input.characterId && record.status !== 'terminated') {
      existingActiveForCharacter += 1;
    }
  }
  if (existingActiveForCharacter > 0) {
    throw new Error('FACTION_MEMBERSHIP_ALREADY_ACTIVE');
  }
  if (seenIds.has(input.membershipId)) throw new Error('FACTION_MEMBERSHIP_DUPLICATE_RECORD_ID');

  return createFactionMembershipRecord({
    membershipId: input.membershipId,
    factionId: input.factionId,
    characterId: input.characterId,
    programKind: policy.programKind,
    joinedAtHours: input.joinedAtHours,
    policy,
    qualificationEvidence: input.qualificationEvidence,
  });
}
