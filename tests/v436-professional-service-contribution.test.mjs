import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const membershipRules = require('../.test-build/domain/factionMembershipRules.js');
const membershipContribution = require('../.test-build/domain/factionMembershipContributionRules.js');
const positionRules = require('../.test-build/domain/factionPositionRules.js');
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const factionId = 'faction:v436:company';
const providerId = 'char_v436_professional';
const professionId = 'profession:v436:service-contract';
const skillId = 'skill:v436:professional-service';
const eventOne = 'evt:professional-service:v436:001';
const eventTwo = 'evt:professional-service:v436:002';
const timeOne = 200;
const timeTwo = 225;

const bPolicy = {
  ...membershipRules.createDefaultFactionMembershipPolicy({
    organizationType: 'company',
    programKind: 'commercial-subscriber',
  }),
  serviceDeliveryContributionPoints: 30,
  tiers: [
    { tier: 1, label: '普通会员', description: '完成基本加入条件。', allOf: {}, anyOf: [], minimumSatisfiedAnyOfGroups: 0 },
    { tier: 2, label: '银卡会员', description: '完成一次组织岗位服务交付。', allOf: { contributionPoints: 30 }, anyOf: [], minimumSatisfiedAnyOfGroups: 0 },
    { tier: 3, label: '金卡会员', description: '累计完成三次组织岗位服务交付。', allOf: { contributionPoints: 90 }, anyOf: [], minimumSatisfiedAnyOfGroups: 0 },
    { tier: 4, label: '铂金会员', description: '累计完成六次组织岗位服务交付。', allOf: { contributionPoints: 180 }, anyOf: [], minimumSatisfiedAnyOfGroups: 0 },
    { tier: 5, label: '钻石会员', description: '累计完成十次组织岗位服务交付。', allOf: { contributionPoints: 300 }, anyOf: [], minimumSatisfiedAnyOfGroups: 0 },
  ],
};
assert.deepEqual(membershipRules.validateFactionMembershipPolicy(bPolicy), []);
assert.ok(membershipRules.validateFactionMembershipPolicy({
  ...bPolicy, serviceDeliveryContributionPoints: 1.5,
}).includes('FACTION_MEMBERSHIP_SERVICE_DELIVERY_POINTS_INVALID'));

const bRecord = membershipRules.createFactionMembershipRecord({
  membershipId: 'membership:v436:active',
  factionId,
  characterId: providerId,
  programKind: bPolicy.programKind,
  joinedAtHours: 100,
  policy: bPolicy,
});
const bInput = {
  factionId,
  characterId: providerId,
  professionId,
  sourceReferenceId: eventOne,
  occurredAtHours: timeOne,
};
const bReceipt = membershipContribution.createFactionMembershipServiceDeliveryReceipt(bInput, bPolicy);
assert.ok(bReceipt);
assert.equal(bReceipt.kind, 'service');
assert.equal(bReceipt.contributionPoints, 30);
assert.equal(bReceipt.currencyAmount, 0,
  'the customer payment is paid to the Character provider, not recorded as organization membership spend');
assert.equal(bReceipt.serviceHours, 0,
  'a delivered service receipt carries no unmeasured duration');
assert.equal(bReceipt.attendanceCount, 0,
  'a customer service delivery is not an employee attendance event');
assert.equal(bReceipt.sourceReferenceId, eventOne);

const bApplied = membershipContribution.applyFactionMembershipServiceDelivery({
  ...bInput,
  membershipRecords: [bRecord],
  policy: bPolicy,
});
assert.ok(bApplied);
assert.equal(bApplied.changed, true);
assert.equal(bApplied.updatedRecord.contributionPoints, 30);
assert.equal(bApplied.updatedRecord.lifetimeSpend, 0);
assert.equal(bApplied.updatedRecord.serviceHours, 0);
assert.equal(bApplied.updatedRecord.attendanceCount, 0);
assert.equal(bApplied.updatedRecord.currentTier, 2);
assert.equal(bApplied.updatedRecord.contributionReceipts.length, 1);

const bReplay = membershipContribution.applyFactionMembershipServiceDelivery({
  ...bInput,
  membershipRecords: bApplied.membershipRecords,
  policy: bPolicy,
});
assert.ok(bReplay);
assert.equal(bReplay.changed, false);
assert.equal(bReplay.updatedRecord.contributionReceipts.length, 1);

const bSecond = membershipContribution.applyFactionMembershipServiceDelivery({
  ...bInput, sourceReferenceId: eventTwo, occurredAtHours: timeTwo,
  membershipRecords: bApplied.membershipRecords, policy: bPolicy,
});
assert.ok(bSecond);
assert.equal(bSecond.updatedRecord.contributionPoints, 60);
assert.equal(bSecond.updatedRecord.currentTier, 2);
assert.equal(bSecond.updatedRecord.contributionReceipts.length, 2);

const suspended = { ...bRecord, status: 'suspended', updatedAtHours: 100 };
assert.equal(membershipContribution.applyFactionMembershipServiceDelivery({
  ...bInput, membershipRecords: [suspended], policy: bPolicy,
}), undefined, 'suspended memberships receive no new organization service contributions');
const noMembership = membershipContribution.applyFactionMembershipServiceDelivery({
  ...bInput, membershipRecords: [], policy: bPolicy,
});
assert.equal(noMembership, undefined, 'employment/service work never creates B-layer membership');
assert.equal(membershipContribution.createFactionMembershipServiceDeliveryReceipt(
  bInput, { ...bPolicy, serviceDeliveryContributionPoints: 0 },
), undefined, 'a zero-point policy explicitly disables the source');

const cPolicy = {
  ...positionRules.createDefaultFactionPositionPolicy(),
  serviceDeliveryContributionPoints: 20,
  tiers: [
    { tier: 1, label: '初任', description: '完成基础岗位职责。', allOf: {} },
    { tier: 2, label: '熟练', description: '完成一次核验服务交付。', allOf: { contributionPoints: 20 } },
    { tier: 3, label: '资深', description: '累计完成三次核验服务交付。', allOf: { contributionPoints: 60 } },
    { tier: 4, label: '核心', description: '累计完成六次核验服务交付。', allOf: { contributionPoints: 120 } },
    { tier: 5, label: '领袖', description: '累计完成十次核验服务交付。', allOf: { contributionPoints: 200 } },
  ],
};
assert.deepEqual(positionRules.validateFactionPositionPolicy(cPolicy), []);
assert.ok(positionRules.validateFactionPositionPolicy({
  ...cPolicy, serviceDeliveryContributionPoints: Number.MAX_SAFE_INTEGER,
}).includes('FACTION_POSITION_SERVICE_DELIVERY_POINTS_INVALID'));

const profession = {
  id: professionId,
  employerFactionId: factionId,
  contractStatus: 'active',
  tier: 4,
  linkedSkillId: skillId,
  organizationPositionRoleKind: 'custom',
  organizationPositionTier: 1,
  highestOrganizationPositionTier: 1,
  organizationPositionPolicyVersion: 1,
  organizationPositionContributionPoints: 0,
  organizationPositionServiceHours: 0,
  organizationPositionAttendanceCount: 0,
  organizationPositionReceipts: [],
};
const cInput = {
  employerFactionId: factionId,
  characterId: providerId,
  contractId: professionId,
  sourceReferenceId: eventOne,
  occurredAtHours: timeOne,
};
const cReceipt = positionRules.createFactionPositionServiceDeliveryReceipt(cInput, cPolicy, profession);
assert.ok(cReceipt);
assert.equal(cReceipt.kind, 'service-delivery');
assert.equal(cReceipt.contributionPoints, 20);
assert.equal(cReceipt.serviceHours, 0);
assert.equal(cReceipt.attendanceCount, 0);

const cApplied = positionRules.applyFactionPositionServiceDelivery({
  ...cInput, policy: cPolicy, profession,
});
assert.ok(cApplied);
assert.equal(cApplied.changed, true);
assert.equal(cApplied.profession.organizationPositionContributionPoints, 20);
assert.equal(cApplied.profession.organizationPositionTier, 2);
assert.equal(cApplied.profession.highestOrganizationPositionTier, 2);
assert.equal(cApplied.profession.organizationPositionServiceHours, 0);
assert.equal(cApplied.profession.organizationPositionAttendanceCount, 0);

const cReplay = positionRules.applyFactionPositionServiceDelivery({
  ...cInput, policy: cPolicy, profession: cApplied.profession,
});
assert.ok(cReplay);
assert.equal(cReplay.changed, false);
assert.equal(cReplay.profession.organizationPositionReceipts.length, 1);

const cSecond = positionRules.applyFactionPositionServiceDelivery({
  ...cInput, sourceReferenceId: eventTwo, occurredAtHours: timeTwo,
  policy: cPolicy, profession: cApplied.profession,
});
assert.ok(cSecond);
assert.equal(cSecond.profession.organizationPositionContributionPoints, 40);
assert.equal(cSecond.profession.organizationPositionTier, 2);
assert.equal(cSecond.profession.organizationPositionReceipts.length, 2);
assert.equal(cSecond.profession.organizationPositionServiceHours, 0);

assert.equal(positionRules.createFactionPositionServiceDeliveryReceipt(
  cInput, { ...cPolicy, serviceDeliveryContributionPoints: 0 }, profession,
), undefined);
assert.equal(positionRules.createFactionPositionServiceDeliveryReceipt(
  cInput, cPolicy, { ...profession, organizationPositionTier: undefined, organizationPositionRoleKind: undefined },
), undefined, 'legacy C contracts without an explicit grade do not receive inferred position evidence');
assert.throws(() => positionRules.applyFactionPositionServiceDelivery({
  ...cInput, policy: cPolicy, profession: { ...profession, id: 'profession:v436:other' },
}), /FACTION_POSITION_SERVICE_DELIVERY_CONTRACT_MISMATCH/);
assert.throws(() => membershipContribution.applyFactionMembershipServiceDelivery({
  ...bInput,
  sourceReferenceId: eventOne,
  occurredAtHours: 99,
  membershipRecords: bSecond.membershipRecords,
  policy: bPolicy,
}), /FACTION_MEMBERSHIP_/);

const service = read('services/professionalService.ts');
const model = read('domain/v214ModelExtensions.ts');
assert.ok(service.includes('contributionFactionId?: string'));
assert.ok(service.includes('profession.employerFactionId !== input.contributionFactionId'));
assert.ok(service.includes("eventId, origin: 'economy:service-delivery'"));
assert.ok(service.includes('applyFactionMembershipServiceDelivery({'));
assert.ok(service.includes('applyFactionPositionServiceDelivery({'));
assert.ok(service.includes('sourceReferenceId: eventId'));
assert.ok(service.includes('await useWorldStore.getState()._internal_setCountries(nextCountries)'));
assert.ok(service.includes('row.sourceReferenceId === eventId && row.kind === \'service\''),
  'B-layer contribution readback is bound to the service event and receipt kind');
assert.ok(service.includes('row.sourceReferenceId === eventId && row.kind === \'service-delivery\''),
  'C-layer contribution readback is bound to the service event and receipt kind');
assert.ok(service.includes('serviceHours: 0') === false,
  'the production service integration must not synthesize service duration');
assert.ok(service.includes('PROFESSIONAL_SERVICE_C_POSITION_CONTRIBUTION_READBACK_MISMATCH'));
assert.ok(service.includes('PROFESSIONAL_SERVICE_B_MEMBERSHIP_CONTRIBUTION_READBACK_MISMATCH'));
assert.ok(model.includes('sourceEventId?: string'));
assert.ok(model.includes('contributionFactionId?: string'));
console.log('V436 verified professional services accrue opt-in B/C contribution points only to the exact active employer membership and Profession, without converting customer fees into organization spend or inventing service hours/attendance — PASS');
