import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const membership = require('../.test-build/domain/factionMembershipRules.js');
const contribution = require('../.test-build/domain/factionMembershipContributionRules.js');
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const factionId = 'f:v420:commercial-school';
const characterId = 'c:v420:student';
const policy = membership.createDefaultFactionMembershipPolicy({
  organizationType: 'company',
  programKind: 'commercial-subscriber',
});
const createRecord = (id = 'membership:v420:001') => membership.createFactionMembershipRecord({
  membershipId: id,
  factionId,
  characterId,
  programKind: policy.programKind,
  joinedAtHours: 1,
  policy,
});

const source = {
  factionId,
  characterId,
  offerId: 'course:v420:professional-track',
  sourceReferenceId: 'transaction:v420:tuition:001',
  tuition: 1_200,
  occurredAtHours: 12,
};
const first = contribution.applyFactionMembershipCoursePurchase({
  ...source,
  policy,
  membershipRecords: [createRecord()],
});
assert.ok(first);
assert.equal(first.changed, true);
assert.equal(first.receipt.kind, 'purchase');
assert.equal(first.receipt.currencyAmount, 1_200);
assert.equal(first.receipt.contributionPoints, 0);
assert.equal(first.receipt.serviceHours, 0);
assert.equal(first.receipt.attendanceCount, 0);
assert.match(first.receipt.receiptId, /^receipt:faction-course-purchase:[a-f0-9]{16}$/u);
assert.match(first.receipt.sourceId, /^faction-course-purchase:[a-f0-9]{16}$/u);
assert.equal(first.receipt.sourceReferenceId, source.sourceReferenceId,
  'the membership receipt retains the exact payer/payee ledger transfer reference');
assert.equal(first.updatedRecord.lifetimeSpend, 1_200);
assert.equal(first.updatedRecord.currentTier, 2,
  'the configured commercial-subscriber tier advances from a verified course tuition spend');
assert.equal(first.updatedRecord.contributionReceipts.length, 1);
assert.equal(membership.validateFactionMembershipRecord(first.updatedRecord, policy).length, 0);

const replay = contribution.applyFactionMembershipCoursePurchase({
  ...source,
  policy,
  membershipRecords: first.membershipRecords,
});
assert.ok(replay);
assert.equal(replay.changed, false,
  'replaying the same source event and stable receipt ID cannot increase lifetime spend twice');
assert.strictEqual(replay.updatedRecord, first.updatedRecord);
assert.strictEqual(replay.membershipRecords, first.membershipRecords);
assert.equal(replay.updatedRecord.lifetimeSpend, 1_200);
assert.equal(replay.updatedRecord.contributionReceipts.length, 1);

assert.throws(() => contribution.applyFactionMembershipCoursePurchase({
  ...source,
  sourceReferenceId: 'transaction:v420:tuition:replayed',
  policy,
  membershipRecords: first.membershipRecords,
}), /RECEIPT_ID_CONFLICT/,
'a replay that points at a different transaction cannot silently rebind the original source event');

assert.throws(() => contribution.applyFactionMembershipCoursePurchase({
  ...source,
  tuition: 1_500,
  policy,
  membershipRecords: first.membershipRecords,
}), /RECEIPT_ID_CONFLICT/,
'changed transaction amounts under the same faction/character/course source key fail closed');

const stableReceiptA = contribution.createFactionMembershipCoursePurchaseReceipt(source);
const stableReceiptB = contribution.createFactionMembershipCoursePurchaseReceipt({
  ...source,
  occurredAtHours: 20,
});
assert.equal(stableReceiptA.receiptId, stableReceiptB.receiptId,
  'the idempotency key is based on the source tuple, not retry time');
assert.equal(stableReceiptA.sourceId, stableReceiptB.sourceId);
assert.equal(stableReceiptA.sourceReferenceId, stableReceiptB.sourceReferenceId);
assert.notEqual(contribution.createFactionMembershipCoursePurchaseReceipt({
  ...source, offerId: 'course:v420:other',
}).receiptId, stableReceiptA.receiptId);
assert.notEqual(contribution.createFactionMembershipCoursePurchaseReceipt({
  ...source, characterId: 'c:v420:other',
}).receiptId, stableReceiptA.receiptId);
assert.notEqual(contribution.createFactionMembershipCoursePurchaseReceipt({
  ...source, factionId: 'f:v420:other',
}).receiptId, stableReceiptA.receiptId);

assert.equal(contribution.createFactionMembershipCoursePurchaseReceipt({ ...source, tuition: 0 }), undefined,
  'a free course does not append an invalid zero-effect purchase receipt');
assert.equal(contribution.applyFactionMembershipCoursePurchase({
  ...source, tuition: 0, policy, membershipRecords: [createRecord()],
}), undefined);
assert.equal(contribution.applyFactionMembershipCoursePurchase({
  ...source, policy, membershipRecords: undefined,
}), undefined, 'a legacy/no-record faction never receives an inferred membership record');

const suspended = membership.transitionFactionMembershipStatus(createRecord(), 'suspended', policy, 10);
assert.equal(contribution.applyFactionMembershipCoursePurchase({
  ...source, policy, membershipRecords: [suspended],
}), undefined, 'a suspended B-layer member does not accrue membership purchases');
const terminated = membership.transitionFactionMembershipStatus(createRecord(), 'terminated', policy, 10);
assert.equal(contribution.applyFactionMembershipCoursePurchase({
  ...source, policy, membershipRecords: [terminated],
}), undefined, 'a terminated member remains historical and cannot receive new contribution receipts');

assert.throws(() => contribution.applyFactionMembershipCoursePurchase({
  ...source,
  policy,
  membershipRecords: [createRecord('membership:v420:active:001'), createRecord('membership:v420:active:002')],
}), /ACTIVE_RECORD_AMBIGUOUS/);
assert.throws(() => contribution.applyFactionMembershipCoursePurchase({
  ...source,
  policy,
  membershipRecords: [createRecord(), { ...createRecord('membership:v420:wrong-faction'), factionId: 'f:v420:other' }],
}), /RECORD_COLLECTION_INVALID/);
assert.throws(() => contribution.applyFactionMembershipCoursePurchase({
  ...source,
  policy,
  membershipRecords: [createRecord(), null],
}), /RECORD_COLLECTION_INVALID/);
assert.throws(() => contribution.applyFactionMembershipCoursePurchase({
  ...source,
  policy,
  membershipRecords: [createRecord(), createRecord()],
}), /DUPLICATE_ID/);
assert.throws(() => contribution.createFactionMembershipCoursePurchaseReceipt({ ...source, tuition: -1 }), /TUITION_INVALID/);
assert.throws(() => contribution.createFactionMembershipCoursePurchaseReceipt({ ...source, tuition: 1.5 }), /TUITION_INVALID/);
assert.throws(() => contribution.createFactionMembershipCoursePurchaseReceipt({ ...source, occurredAtHours: Number.NaN }), /TIME_INVALID/);

const service = read('services/factionAcademyService.ts');
const start = service.indexOf('export async function studyFactionOffer');
const end = service.indexOf('\nexport function findFactionLearningOffers', start);
assert.ok(start >= 0 && end > start);
const body = service.slice(start, end);
assert.ok(body.includes("return inWorldTransaction('组织课程'"),
  'the contribution is written inside the existing course-study rollback transaction');
assert.ok(body.includes('resolveFactionMembershipApplicationMode(faction.membershipPolicy)'),
  'only an explicitly enabled B-layer membership program can receive the contribution');
assert.ok(body.includes('membershipMode.kind === \'enabled\''));
assert.ok(body.includes('applyFactionMembershipCoursePurchase({'));
assert.ok(body.includes('sourceReferenceId: transferId'),
  'the membership receipt is tied to the same transfer ID used by the authoritative double-entry tuition ledgers');
assert.ok(body.includes('tuition: offer.tuition') && body.includes('occurredAtHours: now'),
  'the receipt is derived from the verified current course offer and committed game time');
assert.ok(body.includes('membershipRecords: faction.membershipRecords'));
assert.ok(body.includes('...(membershipContribution?.changed ? { membershipRecords: membershipContribution.membershipRecords } : {})'),
  'membership contribution and tuition ledger share the same world-state commit');
assert.ok(body.includes('await useWorldStore.getState()._internal_setCountries(countries);'));
assert.ok(body.includes('组织课程学费对应的正式成员累计消费凭证权威回读失败。'),
  'the contribution record is authoritatively read back before the course transaction succeeds');
assert.ok(body.indexOf('applyFactionMembershipCoursePurchase({') < body.indexOf('_internal_updateCharacter'),
  'membership receipt validation happens before the first wallet mutation');

console.log('V420 verified tuition-to-membership receipt, stable source idempotency, B-layer eligibility and transaction readback — PASS');
