import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const identity = require('../.test-build/domain/factionIdentityRules.js');
const membership = require('../.test-build/domain/factionMembershipRules.js');
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const faction = {
  id: 'f:v414:001', name: '分层身份测试组织', tier: 4, description: '', leader: '',
  members: ['正式成员', '成员兼雇员', '经理'],
  memberCharacterIds: ['c:v414:member', 'c:v414:both', 'c:v414:manager'],
  roleAssignments: [
    { characterId: 'c:v414:manager', characterName: '经理', roleKind: 'manager', title: '运营经理' },
  ],
  enrollments: [], assets: {}, diplomacy: [],
};
const member = { characterId: 'c:v414:member', name: '正式成员', professions: [] };
const both = {
  characterId: 'c:v414:both', name: '成员兼雇员',
  professions: [{ id: 'p:v414:both', name: '工程师', description: '', type: 'life_profession',
    tier: 3, annualSalary: 1000, employerName: faction.name, employerFactionId: faction.id, contractStatus: 'active' }],
};
const employeeOnly = {
  characterId: 'c:v414:employee', name: '仅雇员',
  professions: [{ id: 'p:v414:employee', name: '研究员', description: '', type: 'life_profession',
    tier: 4, annualSalary: 2000, employerName: faction.name, employerFactionId: faction.id, contractStatus: 'active' }],
};
const formerOnly = {
  characterId: 'c:v414:former', name: '前雇员',
  professions: [{ id: 'p:v414:former', name: '前工程师', description: '', type: 'life_profession',
    tier: 2, annualSalary: 800, employerName: faction.name, employerFactionId: faction.id, contractStatus: 'terminated' }],
};
const characters = [member, both, employeeOnly, formerOnly,
  { characterId: 'c:v414:manager', name: '经理', professions: [] }];

const legacy = identity.deriveFactionRoster(faction, characters);
assert.ok(legacy.some(row => row.characterId === employeeOnly.characterId
  && row.roleTitles.some(title => title.includes('研究员'))),
'legacy merged roster remains available for older callers and old snapshots');

const layers = identity.deriveFactionRosterLayers(faction, characters);
assert.deepEqual(layers.members.map(row => row.characterId).sort(), [
  'c:v414:both', 'c:v414:manager', 'c:v414:member',
]);
assert.ok(!layers.members.some(row => row.characterId === employeeOnly.characterId),
  'a pure employee contract cannot manufacture a B-layer member entry');
assert.ok(!layers.members.some(row => row.characterId === formerOnly.characterId),
  'a terminated historical contract cannot manufacture current membership');
assert.ok(layers.positions.some(row => row.characterId === 'c:v414:manager'
  && row.roleTitles.includes('运营经理')));
const appointedOnly = {
  ...faction,
  members: [],
  memberCharacterIds: [],
  roleAssignments: [{ characterId: 'c:v414:manager', characterName: '经理', roleKind: 'manager', title: '运营经理' }],
};
const appointedLayers = identity.deriveFactionRosterLayers(appointedOnly, characters);
assert.equal(appointedLayers.members.length, 0,
  'a standalone appointment cannot manufacture a B-layer membership record');
assert.equal(appointedLayers.positions.length, 1,
  'a standalone appointment remains visible in the position projection');
assert.deepEqual(layers.employees.map(row => row.characterId).sort(), [
  'c:v414:both', 'c:v414:employee', 'c:v414:former',
]);
assert.equal(layers.employees.find(row => row.characterId === both.characterId).activeContracts.length, 1);
assert.equal(layers.employees.find(row => row.characterId === employeeOnly.characterId).activeContracts.length, 1);
assert.equal(layers.employees.find(row => row.characterId === formerOnly.characterId).activeContracts.length, 0);
assert.equal(layers.employees.find(row => row.characterId === formerOnly.characterId).formerContracts.length, 1,
  'former contracts remain visible in the C-layer history projection');
assert.ok(layers.members.some(row => row.characterId === both.characterId)
  && layers.employees.some(row => row.characterId === both.characterId),
'both facts may coexist for one stable CharacterId without being merged into one status');
assert.deepEqual(identity.deriveFactionRosterLayers(faction, characters).members,
  layers.members, 'the additive projection is deterministic');

const identityService = read('services/factionIdentityService.ts');
const affiliation = read('components/OrganizationAffiliationPanel.tsx');
const editor = read('components/FactionOrganizationEditor.tsx');
const screen = read('components/FactionScreen.tsx');
const domain = read('domain/factionIdentityRules.ts');
for (const functionName of ['leaveFactionMembership', 'expelFactionMember']) {
  const start = identityService.indexOf(`export async function ${functionName}`);
  assert.ok(start >= 0);
  const end = identityService.indexOf('\n}\n', start);
  const body = identityService.slice(start, end > start ? end : undefined);
  assert.ok(body.includes('withOrganizationTransaction'));
  assert.ok(body.includes('_internal_setCountries'));
  assert.doesNotMatch(body, /activeContracts|仍有在职合同|结束雇佣合同/u,
    'B-layer membership changes do not require terminating C-layer employment');
}
const leaveStart = identityService.indexOf('export async function leaveFactionMembership');
const leaveBody = identityService.slice(leaveStart, identityService.indexOf('\n}\n', leaveStart));
assert.ok(leaveBody.includes("row.roleKind === 'member'"),
  'voluntary exit removes only the member-role assignment');
const expelStart = identityService.indexOf('export async function expelFactionMember');
const expelBody = identityService.slice(expelStart, identityService.indexOf('\n}\n', expelStart));
assert.ok(expelBody.includes('nonMemberRolesAfter'),
  'expulsion snapshots and verifies ordinary non-member appointments independently');
assert.ok(expelBody.includes('JSON.stringify(nonMemberRolesAfter) !== JSON.stringify(nonMemberRoles)'),
  'expulsion preserves existing manager/supervisor/operational appointments');
assert.doesNotMatch(expelBody, /先独立解除该职务/u,
  'ordinary appointments are not a reason to block B-layer membership removal');
assert.ok(expelBody.includes("row.roleKind === 'member'"),
  'expulsion removes only B-layer membership roles');
assert.match(expelBody, /roleAssignments:\s*\(current\.roleAssignments \|\| \[\]\)\.filter\(row =>\s*!\(row\.characterId === characterId && row\.roleKind === 'member'\)\)/s,
  'expulsion removes only the B-layer member role while preserving independently appointed manager/supervisor roles');

assert.ok(affiliation.includes('退出后仍可继续在该组织任职'));
assert.doesNotMatch(affiliation, /hasActiveEmployment|请先结束该势力的在职合同/u);
assert.ok(editor.includes('deriveFactionRosterLayers'));
assert.ok(editor.includes('正式成员名册（B 层）'));
assert.ok(editor.includes('组织任命与管理职务'));
assert.ok(editor.includes('独立雇佣合同名册（C 层）'));
assert.ok(editor.includes('逐出成员不会解除这些合同'));
assert.ok(screen.includes('deriveFactionRosterLayers'));
assert.ok(screen.includes('正式成员与学员（B 层）'));
assert.ok(screen.includes('独立雇佣合同人员（C 层）'));
assert.ok(domain.includes('export function deriveFactionRoster('),
  'the legacy combined roster API remains for older consumers');
assert.ok(domain.includes('export function deriveFactionRosterLayers('));

const membershipPolicy = membership.createDefaultFactionMembershipPolicy({
  organizationType: 'company',
  programKind: 'commercial-subscriber',
});
const membershipRecord = membership.recordFactionMembershipContribution(
  membership.createFactionMembershipRecord({
    membershipId: 'membership:v421:001',
    factionId: faction.id,
    characterId: member.characterId,
    programKind: membershipPolicy.programKind,
    joinedAtHours: 1,
    policy: membershipPolicy,
  }),
  {
    receiptId: 'receipt:v421:course:001',
    sourceId: 'faction-course-purchase:v421:001',
    kind: 'purchase',
    contributionPoints: 0,
    currencyAmount: 1_200,
    serviceHours: 0,
    attendanceCount: 0,
    occurredAtHours: 12,
    description: '完成组织课程学费支付',
  },
  membershipPolicy,
);
assert.equal(membershipRecord.currentTier, 2);
const contributionLayers = identity.deriveFactionRosterLayers({
  ...faction,
  membershipPolicy,
  membershipRecords: [membershipRecord],
}, characters);
const contributedMember = contributionLayers.members.find(row => row.characterId === member.characterId);
assert.ok(contributedMember);
assert.strictEqual(contributedMember.membershipRecord, membershipRecord,
  'a validated canonical B-layer record is attached to the roster entry by stable CharacterId');
assert.equal(contributedMember.membershipRecord.currentTier, 2);
assert.equal(contributedMember.membershipRecord.highestTierAttained, 2);
assert.equal(contributedMember.membershipRecord.lifetimeSpend, 1_200);
assert.equal(contributedMember.membershipRecord.contributionReceipts[0].receiptId, 'receipt:v421:course:001');
assert.deepEqual(contributionLayers.positions.map(row => row.characterId), ['c:v414:manager'],
  'contribution projection does not merge membership with positions');
assert.equal(contributionLayers.employees.length, 3,
  'membership contribution projection does not manufacture or erase C-layer employment');

const duplicateActiveLayers = identity.deriveFactionRosterLayers({
  ...faction,
  membershipPolicy,
  membershipRecords: [membershipRecord, { ...membershipRecord, membershipId: 'membership:v421:002' }],
}, characters);
assert.equal(duplicateActiveLayers.members.find(row => row.characterId === member.characterId)?.membershipRecord, undefined,
  'ambiguous simultaneous active membership incarnations never expose either record as authoritative');
const malformedLayers = identity.deriveFactionRosterLayers({
  ...faction,
  membershipPolicy,
  membershipRecords: [{ ...membershipRecord, lifetimeSpend: -1 }],
}, characters);
assert.equal(malformedLayers.members.find(row => row.characterId === member.characterId)?.membershipRecord, undefined,
  'invalid membership records do not leak into the read model');

const contributionScreen = read('components/FactionScreen.tsx');
assert.ok(contributionScreen.includes('row.membershipRecord.currentTier'));
assert.ok(contributionScreen.includes('row.membershipRecord.contributionReceipts.slice(-3).reverse()'),
  'organization UI renders a bounded newest-first receipt sample');
assert.ok(contributionScreen.includes('row.membershipRecord.lifetimeSpend.toLocaleString()'));
assert.ok(contributionScreen.includes('row.membershipRecord.serviceHours.toLocaleString()'));
assert.ok(contributionScreen.includes('row.membershipRecord.attendanceCount.toLocaleString()'));
assert.ok(editor.includes('课程学费消费凭证回读'));
assert.ok(!editor.includes('当前仅完成计划配置与可选字段持久化'),
  'membership editor guidance reflects the verified source integration');

console.log('V414 PRE-07 membership, organizational positions and employment are independently projected and managed — PASS');
console.log('V421 membership contribution read model and bounded receipt UI — PASS');
