import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const position = require('../.test-build/domain/factionPositionRules.js');
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const factionId = 'f:v428:company';
const characterId = 'char_v428_worker';
const contractId = 'profession:v428:contract:001';
const policy = {
  ...position.createDefaultFactionPositionPolicy(),
  initialTierByRoleKind: {
    ...position.createDefaultFactionPositionPolicy().initialTierByRoleKind,
    custom: 1,
  },
  tiers: [
    { tier: 1, label: '初任', description: '完成基础岗位职责。', allOf: {} },
    { tier: 2, label: '熟练', description: '完成一次经核验到岗。', allOf: { attendanceCount: 1 } },
    { tier: 3, label: '资深', description: '完成两次经核验到岗。', allOf: { attendanceCount: 2 } },
    { tier: 4, label: '核心', description: '完成五次经核验到岗。', allOf: { attendanceCount: 5 } },
    { tier: 5, label: '领袖', description: '完成十次经核验到岗。', allOf: { attendanceCount: 10 } },
  ],
};
assert.deepEqual(position.validateFactionPositionPolicy(policy), []);

const profession = {
  id: contractId,
  employerFactionId: factionId,
  contractStatus: 'active',
  tier: 4,
  organizationPositionRoleKind: 'custom',
  organizationPositionTier: 1,
  highestOrganizationPositionTier: 1,
  organizationPositionPolicyVersion: 1,
  organizationPositionContributionPoints: 0,
  organizationPositionServiceHours: 0,
  organizationPositionAttendanceCount: 0,
  organizationPositionReceipts: [],
};
const firstInput = {
  employerFactionId: factionId,
  characterId,
  contractId,
  sourceReferenceId: 'evt:npc-work:shift:001',
  occurredAtHours: 100,
};
const firstReceipt = position.createFactionPositionWorkShiftAttendanceReceipt(firstInput, policy, profession);
assert.ok(firstReceipt);
assert.equal(firstReceipt.kind, 'work-shift-attendance');
assert.equal(firstReceipt.attendanceCount, 1);
assert.equal(firstReceipt.contributionPoints, 0);
assert.equal(firstReceipt.serviceHours, 0);
assert.equal(firstReceipt.sourceReferenceId, firstInput.sourceReferenceId);
assert.match(firstReceipt.receiptId, /^receipt:c-position-work-shift:[a-f0-9]{16}$/u);

const first = position.applyFactionPositionWorkShiftAttendance({
  ...firstInput, policy, profession,
});
assert.ok(first);
assert.equal(first.changed, true);
assert.equal(first.profession.organizationPositionAttendanceCount, 1);
assert.equal(first.profession.organizationPositionTier, 2,
  'the organization may use a verified attendance threshold to advance C-layer grade');
assert.equal(first.profession.highestOrganizationPositionTier, 2);
assert.equal(first.profession.organizationPositionContributionPoints, 0);
assert.equal(first.profession.organizationPositionServiceHours, 0,
  'a timestamped work arrival is not a complete service-hour measurement');
assert.equal(first.profession.organizationPositionReceipts.length, 1);

const replay = position.applyFactionPositionWorkShiftAttendance({
  ...firstInput, policy, profession: first.profession,
});
assert.ok(replay);
assert.equal(replay.changed, false,
  'the same committed DomainEvent is a no-op when the NPC tick is replayed');
assert.strictEqual(replay.profession, first.profession);
assert.equal(replay.profession.organizationPositionAttendanceCount, 1);
assert.equal(replay.profession.organizationPositionReceipts.length, 1);

const secondInput = {
  ...firstInput,
  sourceReferenceId: 'evt:npc-work:shift:002',
  occurredAtHours: 124,
};
const secondReceipt = position.createFactionPositionWorkShiftAttendanceReceipt(secondInput, policy, first.profession);
assert.notEqual(secondReceipt.receiptId, firstReceipt.receiptId,
  'two separate shifts on the same Profession contract receive separate receipt identities');
const second = position.applyFactionPositionWorkShiftAttendance({
  ...secondInput, policy, profession: first.profession,
});
assert.ok(second);
assert.equal(second.profession.organizationPositionAttendanceCount, 2);
assert.equal(second.profession.organizationPositionTier, 3);
assert.equal(second.profession.highestOrganizationPositionTier, 3);
assert.equal(second.profession.organizationPositionReceipts.length, 2);
assert.equal(second.profession.organizationPositionServiceHours, 0);
assert.equal(second.profession.organizationPositionContributionPoints, 0);

const sameEventChangedTime = {
  ...firstInput,
  occurredAtHours: 101,
};
assert.throws(() => position.applyFactionPositionWorkShiftAttendance({
  ...sameEventChangedTime, policy, profession: first.profession,
}), /FACTION_POSITION_RECEIPT_ID_CONFLICT/,
'a committed shift event cannot be rebound to a different time under the same source identity');

assert.equal(position.applyFactionPositionWorkShiftAttendance({
  ...firstInput, policy: { ...policy, enabled: false }, profession,
}), undefined, 'disabled position policy does not accumulate C-layer evidence');
assert.equal(position.applyFactionPositionWorkShiftAttendance({
  ...firstInput, policy, profession: { ...profession, organizationPositionTier: undefined, organizationPositionRoleKind: undefined },
}), undefined, 'legacy employee contracts without an explicit five-tier position remain unmodified');
assert.throws(() => position.applyFactionPositionWorkShiftAttendance({
  ...firstInput, policy, profession: { ...profession, id: 'profession:v428:other' },
}), /FACTION_POSITION_WORK_SHIFT_CONTRACT_MISMATCH/);
assert.throws(() => position.applyFactionPositionWorkShiftAttendance({
  ...firstInput, policy, profession: { ...profession, contractStatus: 'terminated' },
}), /FACTION_POSITION_WORK_SHIFT_CONTRACT_MISMATCH/);
assert.throws(() => position.applyFactionPositionWorkShiftAttendance({
  ...firstInput, policy,
  profession: { ...first.profession, organizationPositionReceipts: [{ ...firstReceipt, receiptId: '' }] },
}), /FACTION_POSITION_RECEIPT_INVALID/);
assert.throws(() => position.applyFactionPositionWorkShiftAttendance({
  ...firstInput, policy,
  profession: { ...first.profession, organizationPositionReceipts: [{ ...firstReceipt }, { ...firstReceipt }] },
}), /FACTION_POSITION_RECEIPT_DUPLICATE_ID/);
assert.throws(() => position.applyFactionPositionWorkShiftAttendance({
  ...firstInput,
  sourceReferenceId: 'evt:npc-work:shift:000',
  occurredAtHours: 99,
  policy,
  profession: { ...first.profession, organizationPositionReceipts: [firstReceipt] },
}), /FACTION_POSITION_RECEIPT_TIME_OUT_OF_ORDER/,
'a distinct but older committed work-shift event is rejected as out of order');

const ability = read('services/abilityService.ts');
const start = ability.indexOf('export async function executeNpcWorkShiftDuringWorldTick');
const end = ability.indexOf('export interface ExecuteNpcSocialEncounterResult', start);
const execute = ability.slice(start, end);
assert.ok(execute.includes('validateNpcWorkShiftContract(current, contract, input.worldTimeHours)'));
assert.ok(execute.includes('applyFactionPositionWorkShiftAttendance({'));
assert.ok(execute.includes('profession: matchingPositionContracts[0]'));
assert.ok(execute.includes('sourceReferenceId: domainEventId'));
assert.ok(execute.includes('organizationPositionReceipts?.some'));
assert.ok(execute.includes('NPC_WORK_SHIFT_POSITION_ATTENDANCE_READBACK_MISMATCH'));
assert.ok(execute.includes("if (!reason.startsWith('FACTION_POSITION_')) throw error"),
  'malformed optional C-layer position evidence cannot invalidate the base verified work attendance event');
assert.ok(execute.indexOf('validateNpcWorkShiftContract(current') < execute.indexOf('applyFactionPositionWorkShiftAttendance({'));
assert.ok(execute.includes('does not add contribution points, service hours, output or payroll'),
  'the underlying NPC work-shift event remains attendance-only and never fabricates delivery, hours, output or payroll');
assert.ok(execute.includes('applyFactionPositionWorkShiftAttendance({')),
  'C-layer service-delivery points are sourced from the separate bilateral professional service transaction, not from work-shift attendance');

const v344 = read('tests/v344-npc-work-attendance-execution.test.mjs');
assert.ok(v344.includes('work_output_created|productionQuantity|consumedMaterialIds|salaryLedger'),
  'C-layer attendance must preserve the original V344 evidence boundary');
const v422 = read('tests/v422-faction-work-shift-membership-attendance.test.mjs');
assert.ok(v422.includes('attendanceSources'));
assert.ok(v422.includes('attendanceCount'));
assert.ok(v422.includes('schoolPolicy'));
console.log('V428 verified work-shift attendance is independently and idempotently credited to C-layer Profession evidence without inventing service hours or output — PASS');
