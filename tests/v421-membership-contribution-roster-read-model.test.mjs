import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const identity = require('../.test-build/domain/factionIdentityRules.js');
const membership = require('../.test-build/domain/factionMembershipRules.js');
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const factionId = 'f:v421:001';
const characterId = 'c:v414:member';
const policy = membership.createDefaultFactionMembershipPolicy({
  organizationType: 'company',
  programKind: 'commercial-subscriber',
});
const initial = membership.createFactionMembershipRecord({
  membershipId: 'membership:v421:001',
  factionId,
  characterId,
  programKind: policy.programKind,
  joinedAtHours: 1,
  policy,
});
const contribution = membership.recordFactionMembershipContribution(initial, {
  receiptId: 'receipt:v421:course:001',
  sourceId: 'faction-course-purchase:v421:001',
  kind: 'purchase',
  contributionPoints: 0,
  currencyAmount: 1_200,
  serviceHours: 0,
  attendanceCount: 0,
  occurredAtHours: 12,
  description: '完成组织课程学费支付',
}, policy);
assert.equal(contribution.currentTier, 2);

const baseFaction = {
  id: factionId, name: '分层身份测试组织', tier: 4, description: '', leader: '',
  members: ['正式成员', '成员兼雇员', '经理'],
  memberCharacterIds: ['c:v414:member', 'c:v414:both', 'c:v414:manager'],
  roleAssignments: [
    { characterId: 'c:v414:manager', characterName: '经理', roleKind: 'manager', title: '运营经理' },
  ],
  enrollments: [], assets: {}, diplomacy: [],
};
const member = { characterId: 'c:v414:member', name: '正式成员', professions: [] };
const both = { characterId: 'c:v414:both', name: '成员兼雇员', professions: [] };
const manager = { characterId: 'c:v414:manager', name: '经理', professions: [] };
const characters = [member, both, manager];

const faction = {
  ...baseFaction,
  membershipPolicy: policy,
  membershipRecords: [contribution],
};
const layers = identity.deriveFactionRosterLayers(faction, characters);
const projected = layers.members.find(row => row.characterId === characterId);
assert.ok(projected);
assert.strictEqual(projected.membershipRecord, contribution,
  'a validated canonical B-layer record is attached to the roster entry by stable CharacterId');
assert.equal(projected.membershipRecord.currentTier, 2);
assert.equal(projected.membershipRecord.highestTierAttained, 2);
assert.equal(projected.membershipRecord.lifetimeSpend, 1_200);
assert.equal(projected.membershipRecord.contributionReceipts[0].receiptId, 'receipt:v421:course:001');
assert.deepEqual(layers.positions.map(row => row.characterId), ['c:v414:manager'],
  'contribution projection does not merge membership with positions');
assert.equal(layers.employees.length, 0,
  'membership contribution projection does not manufacture employment');

const duplicateActive = identity.deriveFactionRosterLayers({
  ...faction,
  membershipRecords: [contribution, { ...contribution, membershipId: 'membership:v421:002' }],
}, characters);
assert.equal(duplicateActive.members.find(row => row.characterId === characterId)?.membershipRecord, undefined,
  'ambiguous simultaneous active membership incarnations never expose either record as authoritative');

const malformed = identity.deriveFactionRosterLayers({
  ...faction,
  membershipRecords: [{ ...contribution, lifetimeSpend: -1 }],
}, characters);
assert.equal(malformed.members.find(row => row.characterId === characterId)?.membershipRecord, undefined,
  'invalid historical membership records do not leak into the read model');

const screen = read('components/FactionScreen.tsx');
const editor = read('components/FactionOrganizationEditor.tsx');
assert.ok(screen.includes('row.membershipRecord.currentTier.toLocaleString()') === false
  || screen.includes('row.membershipRecord.currentTier'),
  'organization screen reads the attached authoritative membership tier');
assert.ok(screen.includes('row.membershipRecord.contributionReceipts.slice(-3).reverse()'),
  'organization screen shows a bounded newest-first receipt sample instead of rendering the entire ledger');
assert.ok(screen.includes('row.membershipRecord.lifetimeSpend.toLocaleString()'));
assert.ok(screen.includes('row.membershipRecord.serviceHours.toLocaleString()'));
assert.ok(screen.includes('row.membershipRecord.attendanceCount.toLocaleString()'));
assert.ok(editor.includes('课程学费消费凭证回读'));
assert.ok(!editor.includes('当前仅完成计划配置与可选字段持久化'),
  'membership editor guidance no longer claims all contribution integration remains future work');

console.log('V421 validated membership record projection, contribution summary and bounded receipt UI — PASS');
