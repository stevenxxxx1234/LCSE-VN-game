import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const membership = require('../.test-build/domain/factionMembershipRules.js');
const lifecycle = require('../.test-build/domain/factionMembershipLifecycleRules.js');
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const factionId = 'f:v419:sect:001';
const characterId = 'c:v419:member:001';
const policy = membership.createDefaultFactionMembershipPolicy({ programKind: 'sect-member' });
const evidence = {
  cultivationTier: 4,
  spiritTier: 3,
  cultivationAptitudeTier: 5,
  spiritAptitudeTier: 4,
  enlightenmentAptitudeTier: 3,
};
const createRecord = (id = 'membership:v419:001', target = characterId) => membership.createFactionMembershipRecord({
  membershipId: id,
  factionId,
  characterId: target,
  programKind: policy.programKind,
  joinedAtHours: 240,
  policy,
  qualificationEvidence: evidence,
});
const receipt = {
  receiptId: 'receipt:v419:donation:001',
  kind: 'donation',
  contributionPoints: 5,
  currencyAmount: 2,
  serviceHours: 1.5,
  attendanceCount: 0,
  occurredAtHours: 250,
  sourceId: 'economy:v419:donation:001',
  description: '已核验的组织捐赠凭证',
};
const withReceipt = membership.recordFactionMembershipContribution(createRecord(), receipt, policy);
assert.equal(withReceipt.contributionReceipts.length, 1);
assert.equal(membership.validateFactionMembershipRecord(withReceipt, policy).length, 0);

const activePlan = lifecycle.prepareFactionMembershipDeparture({
  factionId,
  characterId,
  membershipRecords: [withReceipt],
  membershipPolicy: policy,
  updatedAtHours: 260,
});
assert.equal(activePlan.terminatedMembershipId, withReceipt.membershipId);
assert.equal(activePlan.membershipRecords.length, 1);
const terminated = activePlan.membershipRecords[0];
assert.equal(terminated.status, 'terminated');
assert.equal(terminated.updatedAtHours, 260);
assert.equal(terminated.currentTier, withReceipt.currentTier);
assert.equal(terminated.highestTierAttained, withReceipt.highestTierAttained);
assert.equal(terminated.contributionPoints, withReceipt.contributionPoints);
assert.equal(terminated.lifetimeSpend, withReceipt.lifetimeSpend);
assert.equal(terminated.serviceHours, withReceipt.serviceHours);
assert.equal(terminated.attendanceCount, withReceipt.attendanceCount);
assert.deepEqual(terminated.qualificationEvidence, withReceipt.qualificationEvidence);
assert.deepEqual(terminated.contributionReceipts, withReceipt.contributionReceipts,
  'termination preserves every source receipt; it never deletes member contribution history');
assert.equal(membership.validateFactionMembershipRecord(terminated, policy).length, 0);

const suspended = membership.transitionFactionMembershipStatus(withReceipt, 'suspended', policy, 255);
const suspendedPlan = lifecycle.prepareFactionMembershipDeparture({
  factionId,
  characterId,
  membershipRecords: [suspended],
  membershipPolicy: policy,
  updatedAtHours: 270,
});
assert.equal(suspendedPlan.membershipRecords[0].status, 'terminated',
  'a suspended membership is still B-layer identity and can be terminated by departure');

const secondActiveRecord = membership.recordFactionMembershipContribution(
  createRecord('membership:v419:002'),
  { ...receipt, receiptId: 'receipt:v419:donation:002', sourceId: 'economy:v419:donation:002' },
  policy,
);
const departureWithOtherHistory = lifecycle.prepareFactionMembershipDeparture({
  factionId,
  characterId,
  membershipRecords: [terminated, secondActiveRecord],
  membershipPolicy: policy,
  updatedAtHours: 280,
});
assert.equal(departureWithOtherHistory.terminatedMembershipId, secondActiveRecord.membershipId);
assert.equal(departureWithOtherHistory.membershipRecords[0], terminated,
  'already-terminated history is immutable when a separate active membership incarnation is terminated');
assert.equal(departureWithOtherHistory.membershipRecords[1].status, 'terminated');

const noRecord = lifecycle.prepareFactionMembershipDeparture({
  factionId,
  characterId: 'c:v419:legacy-only',
  membershipRecords: [terminated],
  membershipPolicy: policy,
  updatedAtHours: 300,
});
assert.deepEqual(noRecord.membershipRecords, [terminated]);
assert.equal(noRecord.terminatedMembershipId, undefined);
assert.deepEqual(lifecycle.prepareFactionMembershipDeparture({
  factionId,
  characterId,
  membershipRecords: undefined,
  membershipPolicy: undefined,
  updatedAtHours: 300,
}), {}, 'pre-policy legacy factions remain record-less');

assert.throws(() => lifecycle.prepareFactionMembershipDeparture({
  factionId, characterId, membershipRecords: [withReceipt],
  membershipPolicy: undefined, updatedAtHours: 300,
}), /FACTION_MEMBERSHIP_POLICY_REQUIRED_FOR_ACTIVE_RECORD/);
assert.throws(() => lifecycle.prepareFactionMembershipDeparture({
  factionId, characterId, membershipRecords: [withReceipt],
  membershipPolicy: { ...policy, enabled: false }, updatedAtHours: 300,
}), /FACTION_MEMBERSHIP_POLICY_INVALID_FOR_DEPARTURE/);
assert.throws(() => lifecycle.prepareFactionMembershipDeparture({
  factionId, characterId, membershipRecords: [withReceipt],
  membershipPolicy: policy, updatedAtHours: 249,
}), /FACTION_MEMBERSHIP_TIME_REGRESSION/);
assert.throws(() => lifecycle.prepareFactionMembershipDeparture({
  factionId, characterId, membershipRecords: [withReceipt, { ...withReceipt, membershipId: 'membership:v419:duplicate:001' }],
  membershipPolicy: policy, updatedAtHours: 300,
}), /FACTION_MEMBERSHIP_ACTIVE_RECORD_AMBIGUOUS/);
assert.throws(() => lifecycle.prepareFactionMembershipDeparture({
  factionId, characterId, membershipRecords: [withReceipt, null],
  membershipPolicy: policy, updatedAtHours: 300,
}), /FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID/);
assert.throws(() => lifecycle.prepareFactionMembershipDeparture({
  factionId, characterId, membershipRecords: [withReceipt, { ...createRecord('membership:v419:other:001', 'c:v419:other:001'), factionId: 'f:v419:other:001' }],
  membershipPolicy: policy, updatedAtHours: 300,
}), /FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID/);

const service = read('services/factionIdentityService.ts');
const editor = read('components/FactionOrganizationEditor.tsx');
const panel = read('components/OrganizationAffiliationPanel.tsx');
for (const functionName of ['leaveFactionMembership', 'expelFactionMember']) {
  const start = service.indexOf(`export async function ${functionName}`);
  const end = service.indexOf('\n}\n', start);
  assert.ok(start >= 0 && end > start);
  const body = service.slice(start, end);
  assert.ok(body.includes('prepareFactionMembershipDeparture'),
    'both voluntary exit and administrative expulsion terminate the B-layer membership record');
  assert.ok(body.includes('membershipRecords: departure.membershipRecords'));
  assert.ok(body.includes("row.status === 'terminated'"));
  assert.ok(body.includes('membershipProgramConfigured'));
  assert.ok(body.includes('JSON.stringify(committed.enrollments || [])'),
    'the explicit membership policy path proves course Enrollment is unchanged');
  assert.ok(body.includes("row.roleKind === 'member'"),
    'only the member-role projection is removed');
  assert.ok(!body.includes('activeContracts'),
    'active employment cannot block or be terminated by a B-layer departure');
}
const removeStart = service.indexOf('export async function removeFactionRoleAssignment');
const removeEnd = service.indexOf('export async function leaveFactionMembership', removeStart);
const removeBody = service.slice(removeStart, removeEnd);
assert.ok(removeBody.includes('prepareFactionMembershipDeparture'),
  'manual removal of a member-role appointment also terminates its formal MembershipRecord');
assert.ok(removeBody.includes('roleKind === \'member\''));
assert.ok(service.includes('职位分配不能绕过会员资格审核'));
assert.ok(service.includes('不能通过 AI 添加人物绕过正式成员申请'));

assert.ok(editor.includes('const canExpel = !!row.characterId && !row.unresolvedLegacy && !protectedRole;'),
  'ordinary manager/supervisor appointments do not block B-layer expulsion');
assert.ok(editor.includes('普通管理任命与独立雇佣合同继续保留'));
assert.ok(panel.includes('普通管理/运营职位可在退出成员身份后继续保留'));
assert.doesNotMatch(panel, /hasActiveEmployment|请先结束该势力的在职合同/u);

console.log('V419 formal member exit/expulsion terminates B-layer records append-only while preserving Enrollment, appointments, employment and legacy behavior — PASS');
