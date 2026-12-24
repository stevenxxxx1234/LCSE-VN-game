import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/factionMembershipRules.js');

const university = rules.createDefaultFactionMembershipPolicy({ organizationType: 'university' });
assert.equal(university.enabled, true);
assert.equal(university.programKind, 'school-student');
assert.deepEqual(university.tiers.map(row => row.label), ['普通', '优秀', '精英', '天才', '序列']);
assert.equal(rules.validateFactionMembershipPolicy(university).length, 0);

const sect = rules.createDefaultFactionMembershipPolicy({ organizationType: 'sect' });
assert.equal(sect.programKind, 'sect-member');
assert.deepEqual(sect.tiers.map(row => row.label), ['外门', '内门', '精英', '核心', '序列']);

const companyWithoutMemberProgram = rules.createDefaultFactionMembershipPolicy({ organizationType: 'company' });
assert.equal(companyWithoutMemberProgram.enabled, false,
  'a purely operational company has no B-layer membership program unless the designer explicitly enables one');
assert.throws(() => rules.createFactionMembershipRecord({
  membershipId: 'membership:v416:disabled',
  factionId: 'faction:v416:company',
  characterId: 'character:v416:disabled',
  programKind: 'generic-member',
  joinedAtHours: 1,
  policy: companyWithoutMemberProgram,
}), /PROGRAM_DISABLED/);

const luxuryClub = rules.createDefaultFactionMembershipPolicy({
  organizationType: 'company',
  programKind: 'commercial-subscriber',
});
assert.equal(luxuryClub.enabled, true);
assert.equal(luxuryClub.tierRetention, 'highest-attained');
assert.deepEqual(luxuryClub.tiers.map(row => row.label), ['普通会员', '银卡', '金卡', '铂金', '钻石']);

const invalidTierCount = { ...university, tiers: university.tiers.slice(0, 4) };
assert.ok(rules.validateFactionMembershipPolicy(invalidTierCount).includes('FACTION_MEMBERSHIP_POLICY_REQUIRES_FIVE_TIERS'));
assert.throws(() => rules.createFactionMembershipPolicy({
  programKind: 'generic-member',
  tiers: [
    ...rules.createDefaultFactionMembershipPolicy({ programKind: 'generic-member' }).tiers.slice(0, 4),
    { ...rules.createDefaultFactionMembershipPolicy({ programKind: 'generic-member' }).tiers[4], tier: 4 },
  ],
}), /TIER_ORDER_INVALID/);
assert.throws(() => rules.createFactionMembershipPolicy({
  programKind: 'generic-member',
  tiers: rules.createDefaultFactionMembershipPolicy({ programKind: 'generic-member' }).tiers.map((row, index) =>
    index === 1 ? { ...row, label: '动物主题会员' } : row),
}), /FACTION_MEMBERSHIP_POLICY_INVALID/);

const schoolRecord0 = rules.createFactionMembershipRecord({
  membershipId: 'membership:v416:school-001',
  factionId: 'faction:v416:university',
  characterId: 'character:v416:student',
  programKind: 'school-student',
  joinedAtHours: 10,
  policy: university,
});
assert.equal(schoolRecord0.currentTier, 1);
assert.equal(schoolRecord0.contributionPoints, 0);
assert.equal(schoolRecord0.attendanceCount, 0);
const attended = rules.recordFactionMembershipContribution(schoolRecord0, {
  receiptId: 'receipt:v416:attendance',
  kind: 'attendance',
  contributionPoints: 5,
  currencyAmount: 0,
  serviceHours: 0,
  attendanceCount: 10,
  occurredAtHours: 20,
  description: '完成十次课程出勤。',
}, university);
assert.equal(attended.attendanceCount, 10);
assert.equal(attended.contributionPoints, 5);
const attendedIdempotent = rules.recordFactionMembershipContribution(attended, {
  receiptId: 'receipt:v416:attendance',
  kind: 'attendance',
  contributionPoints: 5,
  currencyAmount: 0,
  serviceHours: 0,
  attendanceCount: 10,
  occurredAtHours: 20,
  description: '完成十次课程出勤。',
}, university);
assert.strictEqual(attendedIdempotent, attended,
  'replaying an identical receipt ID has no second effect');
assert.throws(() => rules.recordFactionMembershipContribution(attended, {
  receiptId: 'receipt:v416:attendance',
  kind: 'attendance',
  contributionPoints: 500,
  currencyAmount: 0,
  serviceHours: 0,
  attendanceCount: 10,
  occurredAtHours: 20,
  description: '复用同一收据 ID 的不同内容。',
}, university), /RECEIPT_ID_CONFLICT/);
const studentTier2 = rules.updateFactionMembershipEvidence(attended, {
  examScore: 60,
  cultivationAptitudeTier: 2,
}, university, 21);
assert.equal(studentTier2.currentTier, 2,
  'school tier requires attendance plus one recognized qualification route');
assert.equal(studentTier2.highestTierAttained, 2);
const studentDemoted = rules.updateFactionMembershipEvidence(studentTier2, {
  examScore: 20,
  cultivationAptitudeTier: 1,
}, university, 22);
assert.equal(studentDemoted.currentTier, 1,
  'school policy defaults to current eligibility rather than permanent rank retention');
assert.equal(studentDemoted.highestTierAttained, 2,
  'highest attained tier remains an audit fact after a current-eligibility demotion');

const sectRecord = rules.createFactionMembershipRecord({
  membershipId: 'membership:v416:sect-001',
  factionId: 'faction:v416:sect',
  characterId: 'character:v416:disciple',
  programKind: 'sect-member',
  joinedAtHours: 1,
  policy: sect,
  qualificationEvidence: { cultivationTier: 2 },
});
const sectTier2 = rules.recordFactionMembershipContribution(sectRecord, {
  receiptId: 'receipt:v416:sect-001',
  kind: 'service',
  contributionPoints: 100,
  currencyAmount: 0,
  serviceHours: 0,
  attendanceCount: 0,
  occurredAtHours: 2,
  description: '完成宗门事务贡献。',
}, sect);
assert.equal(sectTier2.currentTier, 2,
  'sect member promotion is a composite of contribution and one of several qualification routes');
const sectTier3Evidence = rules.updateFactionMembershipEvidence(sectTier2, {
  cultivationTier: 3,
  cultivationAptitudeTier: 3,
}, sect, 3);
const sectTier3 = rules.recordFactionMembershipContribution(sectTier3Evidence, {
  receiptId: 'receipt:v416:sect-002',
  kind: 'service',
  contributionPoints: 400,
  currencyAmount: 0,
  serviceHours: 0,
  attendanceCount: 0,
  occurredAtHours: 4,
  description: '继续完成宗门事务。',
}, sect);
assert.equal(sectTier3.currentTier, 3);
assert.equal(sectTier3.contributionPoints, 500);

const subscriber = rules.createFactionMembershipRecord({
  membershipId: 'membership:v416:subscriber-001',
  factionId: 'faction:v416:luxury-club',
  characterId: 'character:v416:customer',
  programKind: 'commercial-subscriber',
  joinedAtHours: 1,
  policy: luxuryClub,
});
const diamond = rules.recordFactionMembershipContribution(subscriber, {
  receiptId: 'receipt:v416:lifetime-spend',
  kind: 'purchase',
  contributionPoints: 0,
  currencyAmount: 200_000,
  serviceHours: 0,
  attendanceCount: 0,
  occurredAtHours: 10,
  description: '累计消费达到钻石会员门槛。',
}, luxuryClub);
assert.equal(diamond.currentTier, 5);
assert.equal(diamond.highestTierAttained, 5);
const retainedDiamond = rules.updateFactionMembershipEvidence(diamond, {}, luxuryClub, 11);
assert.equal(retainedDiamond.currentTier, 5,
  'commercial subscriber tier uses highest-attained retention after the spend threshold is reached');

const suspended = rules.transitionFactionMembershipStatus(retainedDiamond, 'suspended', luxuryClub, 12);
assert.equal(suspended.status, 'suspended');
assert.throws(() => rules.recordFactionMembershipContribution(suspended, {
  receiptId: 'receipt:v416:suspended',
  kind: 'purchase',
  contributionPoints: 1,
  currencyAmount: 1,
  serviceHours: 0,
  attendanceCount: 0,
  occurredAtHours: 13,
  description: '暂停期间不允许写入贡献。',
}, luxuryClub), /RECORD_NOT_ACTIVE/);
const reinstated = rules.transitionFactionMembershipStatus(suspended, 'active', luxuryClub, 14);
const terminated = rules.transitionFactionMembershipStatus(reinstated, 'terminated', luxuryClub, 15);
assert.equal(terminated.status, 'terminated');
assert.throws(() => rules.transitionFactionMembershipStatus(terminated, 'active', luxuryClub, 16),
  /TERMINATED_IS_FINAL/);

assert.equal(rules.validateFactionMembershipRecord(diamond, luxuryClub).length, 0);
assert.ok(rules.validateFactionMembershipRecord({
  ...diamond,
  contributionReceipts: [null],
}, luxuryClub).includes('FACTION_MEMBERSHIP_RECEIPT_INVALID'),
'malformed receipt rows fail closed instead of crashing aggregate validation');
assert.ok(rules.validateFactionMembershipRecord({
  ...diamond,
  contributionPoints: 99,
}, luxuryClub).includes('FACTION_MEMBERSHIP_RECEIPT_AGGREGATE_MISMATCH:contributionPoints'));
assert.ok(rules.validateFactionMembershipRecord({
  ...diamond,
  currentTier: 2,
}, luxuryClub).includes('FACTION_MEMBERSHIP_TIER_RESOLUTION_MISMATCH'));
assert.throws(() => rules.recordFactionMembershipContribution(subscriber, {
  receiptId: 'receipt:v416:service-overflow',
  kind: 'service',
  contributionPoints: 0,
  currencyAmount: 0,
  serviceHours: rules.FACTION_MEMBERSHIP_RULESET_V1.maxServiceHours + 1,
  attendanceCount: 0,
  occurredAtHours: 2,
  description: '超过服务时长上限。',
}, luxuryClub), /RECEIPT_INVALID/);
assert.throws(() => rules.recordFactionMembershipContribution(subscriber, {
  receiptId: 'receipt:v416:currency-overflow',
  kind: 'purchase',
  contributionPoints: 0,
  currencyAmount: Number.MAX_SAFE_INTEGER + 1,
  serviceHours: 0,
  attendanceCount: 0,
  occurredAtHours: 2,
  description: '超过货币安全整数范围。',
}, luxuryClub), /RECEIPT_INVALID/);
assert.throws(() => rules.recordFactionMembershipContribution(subscriber, {
  receiptId: 'receipt:v416:empty',
  kind: 'other',
  contributionPoints: 0,
  currencyAmount: 0,
  serviceHours: 0,
  attendanceCount: 0,
  occurredAtHours: 2,
  description: '空收据。',
}, luxuryClub), /RECEIPT_HAS_NO_EFFECT/);
assert.throws(() => rules.recordFactionMembershipContribution(retainedDiamond, {
  receiptId: 'receipt:v416:time-regress',
  kind: 'manual',
  contributionPoints: 1,
  currencyAmount: 0,
  serviceHours: 0,
  attendanceCount: 0,
  occurredAtHours: 10,
  description: '时间倒退。',
}, luxuryClub), /RECEIPT_TIME_REGRESSION/);

const extension = readFileSync(new URL('../domain/v416ModelExtensions.ts', import.meta.url), 'utf8');
const factionModel = readFileSync(new URL('../domain/v213ModelExtensions.ts', import.meta.url), 'utf8');
assert.ok(extension.includes('membershipPolicy?: FactionMembershipPolicy'));
assert.ok(extension.includes('membershipRecords?: FactionMembershipRecord[]'));
assert.ok(factionModel.includes('interface Faction {') && factionModel.includes('memberCharacterIds?: string[]'));
assert.ok(!extension.includes('professionContracts') && !extension.includes('enrollments'),
  'the generic member record does not reuse employment or student course structures');

console.log('V416 five-tier faction membership policy, composite qualification and idempotent contribution receipts — PASS');
