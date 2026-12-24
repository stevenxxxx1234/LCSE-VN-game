import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/factionMembershipRules.js');
const application = require('../.test-build/domain/factionMembershipApplicationRules.js');
const academy = require('../.test-build/domain/factionAcademyRules.js');
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const factionId = 'f:v418:sect:001';
const characterId = 'c:v418:player:001';
const policy = rules.createDefaultFactionMembershipPolicy({ programKind: 'sect-member' });
const evidence = {
  cultivationTier: 4,
  spiritTier: 3,
  cultivationAptitudeTier: 5,
  spiritAptitudeTier: 4,
  enlightenmentAptitudeTier: 3,
  professionTier: 4,
  appointmentTier: 3,
};

const legacyMode = application.resolveFactionMembershipApplicationMode(undefined);
assert.equal(legacyMode.kind, 'legacy');
assert.equal(application.createFactionMembershipRecordForApplication({
  mode: legacyMode,
  factionId, characterId, membershipId: 'membership:v418:legacy',
  joinedAtHours: 120, qualificationEvidence: evidence,
}), undefined, 'a pre-V417 faction with no policy remains on the old membership/application path');

const disabledMode = application.resolveFactionMembershipApplicationMode({ ...policy, enabled: false });
assert.equal(disabledMode.kind, 'disabled');
assert.throws(() => application.createFactionMembershipRecordForApplication({
  mode: disabledMode, factionId, characterId, membershipId: 'membership:v418:disabled',
  joinedAtHours: 120,
}), /FACTION_MEMBERSHIP_PROGRAM_DISABLED/);
assert.throws(() => application.resolveFactionMembershipApplicationMode(null),
  /FACTION_MEMBERSHIP_POLICY_INVALID/,
  'an explicit null policy is not silently treated as a legacy missing policy');
assert.throws(() => application.resolveFactionMembershipApplicationMode({
  ...policy, tiers: policy.tiers.slice(0, 4),
}), /FACTION_MEMBERSHIP_POLICY_INVALID/);

const enabledMode = application.resolveFactionMembershipApplicationMode(policy);
assert.equal(enabledMode.kind, 'enabled');
const record = application.createFactionMembershipRecordForApplication({
  mode: enabledMode,
  factionId,
  characterId,
  membershipId: 'membership:v418:accepted:001',
  joinedAtHours: 240,
  qualificationEvidence: evidence,
});
assert.ok(record);
assert.equal(record.status, 'active');
assert.equal(record.joinedAtHours, 240);
assert.equal(record.contributionPoints, 0);
assert.equal(record.lifetimeSpend, 0);
assert.equal(record.serviceHours, 0);
assert.equal(record.attendanceCount, 0);
assert.deepEqual(record.contributionReceipts, [],
  'admission does not invent contribution/spend/service/attendance receipts');
assert.deepEqual(record.qualificationEvidence, evidence,
  'initial qualification evidence is an explicit projection of existing facts');
assert.equal(rules.validateFactionMembershipRecord(record, policy).length, 0);

const persistedFaction = {
  id: factionId,
  name: 'V418成员记录保存测试组织',
  tier: 4,
  description: '验证世界 Store 净化不会丢弃正式成员记录。',
  leader: '',
  members: ['V418旧兼容成员'],
  memberCharacterIds: ['c:v418:legacy-member'],
  membershipPolicy: policy,
  membershipRecords: [record],
  enrollments: [{
    characterId: 'c:v418:course-student',
    joinedAtHours: 200,
    annualStudyYear: 0,
    annualStudyTierUsed: 2,
  }],
  applications: [],
  assets: { currency: 1000 },
  diplomacy: [],
};
const sanitizedFaction = academy.sanitizeFactionWorldContent(persistedFaction);
assert.ok(sanitizedFaction);
assert.deepEqual(sanitizedFaction.membershipRecords, [record],
  'world store sanitation must preserve the B-layer membership record rather than dropping it');
assert.deepEqual(sanitizedFaction.enrollments, persistedFaction.enrollments,
  'membership record sanitation never rewrites independent course Enrollment budgets');
assert.deepEqual(sanitizedFaction.memberCharacterIds, persistedFaction.memberCharacterIds);
assert.deepEqual(sanitizedFaction.members, persistedFaction.members);

const malformedHistoryFaction = {
  ...persistedFaction,
  membershipRecords: [null, record],
};
const malformedHistorySanitized = academy.sanitizeFactionWorldContent(malformedHistoryFaction);
assert.ok(malformedHistorySanitized);
assert.deepEqual(malformedHistorySanitized.membershipRecords, [null, record],
  'malformed historical records are preserved for explicit recovery, not silently discarded by a sanitizer');

const invalidPolicyHistoryFaction = {
  ...persistedFaction,
  membershipPolicy: { ...policy, tiers: policy.tiers.slice(0, 4) },
  membershipRecords: [record],
};
const invalidPolicySanitized = academy.sanitizeFactionWorldContent(invalidPolicyHistoryFaction);
assert.ok(invalidPolicySanitized);
assert.equal(invalidPolicySanitized.membershipPolicy, undefined,
  'an invalid optional policy is quarantined');
assert.deepEqual(invalidPolicySanitized.membershipRecords, [record],
  'quarantining an invalid policy never deletes the membership history it governed');


assert.throws(() => application.createFactionMembershipRecordForApplication({
  mode: enabledMode,
  existingRecords: [record],
  factionId,
  characterId,
  membershipId: 'membership:v418:duplicate',
  joinedAtHours: 250,
}), /FACTION_MEMBERSHIP_ALREADY_ACTIVE/,
'active members cannot create a second active B-layer record');
const suspended = rules.transitionFactionMembershipStatus(record, 'suspended', policy, 245);
assert.throws(() => application.createFactionMembershipRecordForApplication({
  mode: enabledMode,
  existingRecords: [suspended],
  factionId,
  characterId,
  membershipId: 'membership:v418:suspended-duplicate',
  joinedAtHours: 250,
}), /FACTION_MEMBERSHIP_ALREADY_ACTIVE/,
'suspended members remain members and cannot reapply');

const terminated = rules.transitionFactionMembershipStatus(record, 'terminated', policy, 260);
assert.equal(terminated.status, 'terminated');
const rejoin = application.createFactionMembershipRecordForApplication({
  mode: enabledMode,
  existingRecords: [terminated],
  factionId,
  characterId,
  membershipId: 'membership:v418:rejoin:001',
  joinedAtHours: 300,
  qualificationEvidence: evidence,
});
assert.ok(rejoin);
assert.equal(rejoin.status, 'active',
  'a formally terminated prior membership can rejoin as a new append-only record');
assert.equal(terminated.status, 'terminated',
  'rejoining never rewrites or deletes terminated membership history');
assert.notEqual(rejoin.membershipId, terminated.membershipId);

const anotherProgram = rules.createDefaultFactionMembershipPolicy({ programKind: 'commercial-subscriber' });
const oldProgramRecord = rules.createFactionMembershipRecord({
  membershipId: 'membership:v418:commercial-old',
  factionId,
  characterId: 'c:v418:former-subscriber',
  programKind: anotherProgram.programKind,
  joinedAtHours: 100,
  policy: anotherProgram,
});
const oldProgramTerminated = rules.transitionFactionMembershipStatus(oldProgramRecord, 'terminated', anotherProgram, 110);
const newProgramRecord = application.createFactionMembershipRecordForApplication({
  mode: enabledMode,
  existingRecords: [oldProgramTerminated],
  factionId,
  characterId: 'c:v418:new-sect-member',
  membershipId: 'membership:v418:new-sect:001',
  joinedAtHours: 300,
});
assert.ok(newProgramRecord,
  'a new active policy template may coexist with terminated records from an older program kind');
assert.equal(oldProgramTerminated.programKind, 'commercial-subscriber');

assert.throws(() => application.createFactionMembershipRecordForApplication({
  mode: enabledMode, existingRecords: [null], factionId, characterId,
  membershipId: 'membership:v418:null-row', joinedAtHours: 300,
}), /FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID/);
assert.throws(() => application.createFactionMembershipRecordForApplication({
  mode: enabledMode, existingRecords: { not: 'an array' }, factionId, characterId,
  membershipId: 'membership:v418:bad-array', joinedAtHours: 300,
}), /FACTION_MEMBERSHIP_RECORD_COLLECTION_INVALID/);
assert.throws(() => application.createFactionMembershipRecordForApplication({
  mode: enabledMode,
  existingRecords: [terminated, { ...terminated }],
  factionId, characterId: 'c:v418:other',
  membershipId: 'membership:v418:dup-old-id', joinedAtHours: 300,
}), /FACTION_MEMBERSHIP_DUPLICATE_RECORD_ID/);
assert.throws(() => application.createFactionMembershipRecordForApplication({
  mode: enabledMode,
  existingRecords: [{ ...terminated, factionId: 'f:v418:other' }],
  factionId, characterId: 'c:v418:other',
  membershipId: 'membership:v418:wrong-faction', joinedAtHours: 300,
}), /FACTION_MEMBERSHIP_RECORD_FACTION_MISMATCH/);

const service = read('services/factionAcademyService.ts');
const identityService = read('services/factionIdentityService.ts');
const identityRules = read('domain/factionIdentityRules.ts');
const factionScreen = read('components/FactionScreen.tsx');
const helperSource = read('domain/factionMembershipApplicationRules.ts');
const applyStart = service.indexOf('export async function applyToFaction(');
const applyEnd = service.indexOf('function toFactionAbilityRecord', applyStart);
assert.ok(applyStart >= 0 && applyEnd > applyStart);
const applyBody = service.slice(applyStart, applyEnd);
assert.ok(applyBody.includes('resolveFactionMembershipApplicationMode(initialFaction.membershipPolicy)'));
assert.ok(applyBody.includes('resolveFactionMembershipApplicationMode(updatedFaction.membershipPolicy)'),
  'the policy is re-read inside the transaction before any member facts or fee are committed');
assert.ok(applyBody.includes('latestAdmission.ok') && applyBody.includes("latestMembershipMode.kind === 'enabled'"));
assert.ok(applyBody.includes('createFactionMembershipRecordForApplication'));
assert.ok(applyBody.includes('membershipRecords: [...(faction.membershipRecords || []), newMembershipRecord]'));
assert.ok(applyBody.includes('const existingCourseEnrollmentRows'));
assert.ok(applyBody.includes('existingCourseEnrollmentRows[0] ||'),
  'an existing student enrollment and its annual learning budget must be preserved');
assert.ok(applyBody.includes('courseEnrollmentForAdmission'),
  'only applicants without an existing course enrollment receive a new course-accounting row');
assert.ok(applyBody.includes('annualStudyTierUsed: 0'),
  'the old course Enrollment annual budget is still separately initialized');
assert.ok(applyBody.includes('validateFactionMembershipRecord(membershipRows[0], latestMembershipMode.policy)'));
assert.ok(applyBody.includes('memberCharacterIds: latestAdmission.ok'));
assert.ok(applyBody.includes('members: latestAdmission.ok'));
assert.ok(applyBody.includes('appendEconomyLedger'));
assert.ok(applyBody.includes('${transferId}:faction'));
assert.ok(applyBody.includes('${transferId}:character'));
assert.ok(applyBody.includes('amount: latestAdmission.applicationFee'));
assert.ok(applyBody.includes('amount: -latestAdmission.applicationFee'));
assert.ok(applyBody.includes('buildFactionMembershipQualificationEvidence'));
assert.ok(!applyBody.includes('examScore:'));
assert.ok(!applyBody.includes('performanceScore:'));
assert.ok(!applyBody.includes('contributionPoints:'));

assert.ok(helperSource.includes("if (value === undefined) return { kind: 'legacy' }"));
assert.ok(helperSource.includes("return policy.enabled ? { kind: 'enabled', policy } : { kind: 'disabled' }"));
assert.ok(identityService.includes('组织仍有有效或暂停中的正式成员记录，不能关闭或移除五级成员计划'));
assert.ok(identityService.includes('不能直接更换成员计划类型'));
assert.ok(identityRules.includes('validateFactionMembershipRecord(record, membershipPolicy)'));
assert.ok(identityRules.includes('membership-record'));
const sanitizerSource = read('domain/factionAcademyRules.ts');
assert.ok(sanitizerSource.includes('membershipRecordsPatch'));
assert.ok(sanitizerSource.includes('成员贡献凭证说明'));
assert.ok(sanitizerSource.includes('membershipRecords: Array.isArray(rawMembershipRecords)'));

assert.ok(factionScreen.includes('membershipProgramDisabled'));
assert.ok(factionScreen.includes('该组织不设正式成员制度'));
assert.ok(factionScreen.includes('selectedFactionRosterLayers.members.find'));

console.log('V418 faction application creates independent B-layer membership records only for enabled policies; legacy behavior, Enrollment, application fees and readback remain protected — PASS');
