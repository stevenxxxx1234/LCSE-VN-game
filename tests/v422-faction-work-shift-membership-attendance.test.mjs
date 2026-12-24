import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const membership = require('../.test-build/domain/factionMembershipRules.js');
const contribution = require('../.test-build/domain/factionMembershipContributionRules.js');
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const factionId = 'f:v422:association';
const characterId = 'c:v422:employee-member';
const disabledSourcePolicy = membership.createDefaultFactionMembershipPolicy({ programKind: 'generic-member' });
assert.deepEqual(disabledSourcePolicy.attendanceSources, [],
  'new membership policies do not silently count work attendance');
assert.equal(membership.validateFactionMembershipPolicy(disabledSourcePolicy).length, 0);
assert.deepEqual(membership.validateFactionMembershipPolicy({
  ...disabledSourcePolicy, attendanceSources: ['work-shift', 'work-shift'],
}), ['FACTION_MEMBERSHIP_ATTENDANCE_SOURCES_INVALID']);
assert.deepEqual(membership.validateFactionMembershipPolicy({
  ...disabledSourcePolicy, attendanceSources: ['unverified-scene'],
}), ['FACTION_MEMBERSHIP_ATTENDANCE_SOURCES_INVALID']);
const schoolPolicy = membership.createDefaultFactionMembershipPolicy({ programKind: 'school-student' });
assert.deepEqual(membership.validateFactionMembershipPolicy({
  ...schoolPolicy, attendanceSources: ['work-shift'],
}), ['FACTION_MEMBERSHIP_WORK_SHIFT_CANNOT_COUNT_AS_SCHOOL_ATTENDANCE'],
'school-member attendance represents education participation and cannot be manufactured from employee arrival');

const optedInPolicy = {
  ...disabledSourcePolicy,
  attendanceSources: ['work-shift'],
  tiers: disabledSourcePolicy.tiers.map(row => row.tier === 2
    ? { ...row, allOf: { attendanceCount: 1 }, anyOf: [], minimumSatisfiedAnyOfGroups: 0 }
    : row),
};
assert.equal(membership.validateFactionMembershipPolicy(optedInPolicy).length, 0);
const createMember = (id = 'membership:v422:001') => membership.createFactionMembershipRecord({
  membershipId: id,
  factionId,
  characterId,
  programKind: optedInPolicy.programKind,
  joinedAtHours: 1,
  policy: optedInPolicy,
});
const member = createMember();
const shift = {
  factionId,
  characterId,
  contractId: 'npc.work.shift:c:v422:employee-member:profession:v422:001:24',
  sourceReferenceId: 'npc.work.domain:npc.work.shift:c:v422:employee-member:profession:v422:001:24',
  occurredAtHours: 25,
};
assert.throws(() => contribution.createFactionMembershipWorkShiftAttendanceReceipt(shift, {
  ...schoolPolicy, attendanceSources: ['work-shift'],
}), /WORK_SHIFT_CANNOT_COUNT_AS_SCHOOL_ATTENDANCE/);

assert.equal(contribution.createFactionMembershipWorkShiftAttendanceReceipt(shift, disabledSourcePolicy), undefined,
  'work attendance is fail-closed until the organization explicitly opts in');
assert.equal(contribution.applyFactionMembershipWorkShiftAttendance({
  ...shift, policy: disabledSourcePolicy, membershipRecords: [member],
}), undefined);

const receipt = contribution.createFactionMembershipWorkShiftAttendanceReceipt(shift, optedInPolicy);
assert.ok(receipt);
assert.equal(receipt.kind, 'attendance');
assert.equal(receipt.attendanceCount, 1);
assert.equal(receipt.contributionPoints, 0);
assert.equal(receipt.currencyAmount, 0);
assert.equal(receipt.serviceHours, 0,
  'one timestamped arrival is not converted to a full shift duration');
assert.equal(receipt.sourceReferenceId, shift.sourceReferenceId,
  'the receipt points directly to the committed work attendance domain event');
assert.match(receipt.receiptId, /^receipt:membership-work-shift:[a-f0-9]{16}$/u);
assert.match(receipt.sourceId, /^npc-work-shift:[a-f0-9]{16}$/u);
assert.equal(membership.validateFactionMembershipRecord(
  contribution.applyFactionMembershipWorkShiftAttendance({
    ...shift, policy: optedInPolicy, membershipRecords: [member],
  }).updatedRecord,
  optedInPolicy,
).length, 0);

const first = contribution.applyFactionMembershipWorkShiftAttendance({
  ...shift, policy: optedInPolicy, membershipRecords: [member],
});
assert.ok(first);
assert.equal(first.changed, true);
assert.equal(first.updatedRecord.attendanceCount, 1);
assert.equal(first.updatedRecord.currentTier, 2,
  'only the explicitly configured attendance threshold can use the verified shift fact');
assert.equal(first.updatedRecord.contributionPoints, 0);
assert.equal(first.updatedRecord.lifetimeSpend, 0);
assert.equal(first.updatedRecord.serviceHours, 0);
assert.equal(first.updatedRecord.contributionReceipts.length, 1);

const replay = contribution.applyFactionMembershipWorkShiftAttendance({
  ...shift, policy: optedInPolicy, membershipRecords: first.membershipRecords,
});
assert.ok(replay);
assert.equal(replay.changed, false,
  'replaying the same scheduled shift does not increment attendance a second time');
assert.strictEqual(replay.updatedRecord, first.updatedRecord);
assert.equal(replay.updatedRecord.attendanceCount, 1);
assert.throws(() => contribution.applyFactionMembershipWorkShiftAttendance({
  ...shift,
  sourceReferenceId: 'npc.work.domain:conflicting-attempt',
  policy: optedInPolicy,
  membershipRecords: first.membershipRecords,
}), /RECEIPT_ID_CONFLICT/,
'same shift identity cannot be rebound to a different committed event');

const nextShift = contribution.applyFactionMembershipWorkShiftAttendance({
  ...shift,
  contractId: shift.contractId.replace(':24', ':48'),
  sourceReferenceId: shift.sourceReferenceId.replace(':24', ':48'),
  occurredAtHours: 49,
  policy: optedInPolicy,
  membershipRecords: first.membershipRecords,
});
assert.ok(nextShift);
assert.equal(nextShift.updatedRecord.attendanceCount, 2);
assert.equal(nextShift.updatedRecord.contributionReceipts.length, 2);
assert.notEqual(nextShift.receipt.receiptId, first.receipt.receiptId);

assert.equal(contribution.applyFactionMembershipWorkShiftAttendance({
  ...shift, policy: optedInPolicy, membershipRecords: undefined,
}), undefined, 'legacy/no-record employment never creates a B-layer member record');
assert.equal(contribution.applyFactionMembershipWorkShiftAttendance({
  ...shift, policy: optedInPolicy, membershipRecords: [],
}), undefined);
const suspended = membership.transitionFactionMembershipStatus(member, 'suspended', optedInPolicy, 10);
assert.equal(contribution.applyFactionMembershipWorkShiftAttendance({
  ...shift, policy: optedInPolicy, membershipRecords: [suspended],
}), undefined);
const terminated = membership.transitionFactionMembershipStatus(member, 'terminated', optedInPolicy, 10);
assert.equal(contribution.applyFactionMembershipWorkShiftAttendance({
  ...shift, policy: optedInPolicy, membershipRecords: [terminated],
}), undefined);
assert.equal(contribution.applyFactionMembershipWorkShiftAttendance({
  ...shift, policy: optedInPolicy,
  membershipRecords: [{ ...member, updatedAtHours: 30 }],
}), undefined, 'older shift facts are not appended after the member evidence ledger advanced');
assert.equal(contribution.applyFactionMembershipWorkShiftAttendance({
  ...shift, occurredAtHours: 0, policy: optedInPolicy, membershipRecords: [member],
}), undefined, 'a shift predating the membership incarnation is not credited');
assert.throws(() => contribution.applyFactionMembershipWorkShiftAttendance({
  ...shift,
  policy: optedInPolicy,
  membershipRecords: [member, createMember('membership:v422:002')],
}), /ACTIVE_RECORD_AMBIGUOUS/);
assert.throws(() => contribution.applyFactionMembershipWorkShiftAttendance({
  ...shift,
  policy: optedInPolicy,
  membershipRecords: [member, null],
}), /RECORD_COLLECTION_INVALID/);
assert.throws(() => contribution.createFactionMembershipWorkShiftAttendanceReceipt({
  ...shift, sourceReferenceId: '',
}, optedInPolicy), /SOURCE_REFERENCE_ID_INVALID/);
assert.throws(() => contribution.createFactionMembershipWorkShiftAttendanceReceipt({
  ...shift, occurredAtHours: Number.NaN,
}, optedInPolicy), /TIME_INVALID/);

const ability = read('services/abilityService.ts');
const start = ability.indexOf('export async function executeNpcWorkShiftDuringWorldTick');
const end = ability.indexOf('export interface ExecuteNpcSocialEncounterResult', start);
assert.ok(start >= 0 && end > start);
const execute = ability.slice(start, end);
assert.ok(execute.includes('validateNpcWorkShiftContract(current, contract, input.worldTimeHours)'),
  'the attendance source is only reached after current contract, skill, time and location revalidation');
assert.ok(execute.includes('createNpcWorkShiftCommandIdentity(contract)'));
assert.ok(execute.includes('applyFactionMembershipWorkShiftAttendance({'));
assert.ok(execute.includes('membershipPolicy?.enabled') || execute.includes('employerFaction?.membershipPolicy?.enabled'));
assert.ok(execute.includes('attendanceSources') === false,
  'attendance-source opt-in remains enforced by the domain contribution rule, not duplicated in the service');
assert.ok(execute.includes('sourceReferenceId: domainEventId'));
assert.ok(execute.includes('contractId: contract.contractId'));
assert.ok(execute.includes('membershipRecords: employerFaction.membershipRecords'));
assert.ok(execute.includes('mapWorldFactions(liveCountries'));
assert.ok(execute.includes('await useWorldStore.getState()._internal_setCountries(nextCountries)'));
assert.ok(execute.includes('NPC_WORK_SHIFT_MEMBERSHIP_ATTENDANCE_READBACK_MISMATCH'));
assert.ok(execute.includes('const employerFaction = employerRows.length === 1 ? employerRows[0] : undefined'),
  'ambiguous/missing employer identity skips only the optional B-layer projection');
assert.ok(execute.includes("if (!reason.startsWith('FACTION_MEMBERSHIP_')) throw error"),
  'corrupt or incompatible optional membership data cannot roll back the independently valid C-layer attendance command');
assert.ok(execute.includes('membershipAttendance = undefined'),
  'membership projection failure fails closed without preventing the verified work attendance fact');
assert.ok(execute.indexOf('validateNpcWorkShiftContract(current') < execute.indexOf('applyFactionMembershipWorkShiftAttendance({'));
assert.ok(execute.includes('This does not award service hours or wages.'));

const workRules = read('domain/npcWorkRules.ts');
assert.ok(workRules.includes('contractId: `npc.work.shift:${character.characterId}:${professionId}:${shift.start}`'),
  'the source key distinguishes actor, profession and exact shift start');
assert.ok(workRules.includes('Stable semantic identity: one attendance fact per actor and scheduled shift.'));
const v344 = read('tests/v344-npc-work-attendance-execution.test.mjs');
assert.ok(v344.includes('assert.doesNotMatch(abilityService, /work_output_created|productionQuantity|consumedMaterialIds|salaryLedger/'),
  'the existing work-attendance contract explicitly excludes invented production and payroll settlement');
const v345 = read('tests/v345-npc-work-attendance-transaction.test.mjs');
assert.ok(v345.includes('runTransactionLifecycle'));
assert.ok(v345.includes('hasActiveTurnTransaction\\(\\)') && v345.includes('executeInside\\(\\)'),
  'membership attendance must join the active parent transaction rather than creating a nested parent');
assert.ok(v345.includes("['committed', 'rolled_back']") || v345.includes("'committed', 'rolled_back'"),
  'the existing work-shift transaction contract retains commit/rollback evidence');
assert.ok(execute.includes('executeAuthoritativeMutation'),
  'the production work-shift mutation remains within the existing authoritative mutation boundary');

const editor = read('components/FactionOrganizationEditor.tsx');
assert.ok(editor.includes("membershipPolicy.attendanceSources || []).includes('work-shift')"));
assert.ok(editor.includes('只对已经拥有本组织有效 B 层成员记录的角色生效'));
assert.ok(editor.includes('不推算整班工时、生产产出、服务交付或工资'));

console.log('V422 opt-in verified work-shift attendance, stable event replay, active-member boundary and transaction readback — PASS');
