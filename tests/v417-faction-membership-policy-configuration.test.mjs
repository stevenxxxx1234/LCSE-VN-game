import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const membership = require('../.test-build/domain/factionMembershipRules.js');
const academy = require('../.test-build/domain/factionAcademyRules.js');
const contentPolicy = require('../.test-build/domain/worldContentPolicy.js');
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const expected = [
  ['high_school', 'school-student', true],
  ['university', 'school-student', true],
  ['sect', 'sect-member', true],
  ['association', 'association-member', true],
  ['government', 'party-member', true],
  ['research_institute', 'generic-member', true],
  ['company', 'generic-member', false],
  ['general', 'generic-member', false],
];
for (const [organizationType, programKind, enabled] of expected) {
  const policy = membership.createDefaultFactionMembershipPolicy({ organizationType });
  assert.equal(policy.programKind, programKind, `${organizationType} chooses its correct default membership template`);
  assert.equal(policy.enabled, enabled, `${organizationType} has the expected default membership state`);
  assert.equal(membership.validateFactionMembershipPolicy(policy).length, 0);
  assert.equal(policy.tiers.length, 5);
}

const explicitCompanyMembership = membership.createDefaultFactionMembershipPolicy({
  organizationType: 'company',
  programKind: 'commercial-subscriber',
});
assert.equal(explicitCompanyMembership.enabled, true,
  'a commercial operator can explicitly opt into a separate subscriber/member program');
assert.equal(explicitCompanyMembership.tierRetention, 'highest-attained');

const validSectPolicy = membership.createDefaultFactionMembershipPolicy({ organizationType: 'sect' });
const faction = {
  id: 'f:v417:sect-001',
  name: 'V417测试宗门',
  tier: 4,
  description: '用于验证五级成员计划保存。',
  leader: '',
  members: ['旧版成员'],
  memberCharacterIds: ['c:v417:legacy'],
  assets: { currency: 1000 },
  diplomacy: [],
  organizationType: 'sect',
  membershipPolicy: validSectPolicy,
};
const sanitized = academy.sanitizeFactionWorldContent(faction);
assert.ok(sanitized, 'a faction with a valid optional V416 membership policy survives world content sanitation');
const expectedSanitizedPolicy = {
  ...validSectPolicy,
  tiers: validSectPolicy.tiers.map((row, index) => ({
    ...row,
    label: contentPolicy.assertWorldTextAllowed(row.label, `第 ${index + 1} 级成员称号`),
    description: contentPolicy.assertWorldTextAllowed(row.description, `第 ${index + 1} 级成员等级说明`),
  })),
};
assert.deepEqual(sanitized.membershipPolicy, expectedSanitizedPolicy,
  'the valid optional policy and five-tier rules survive existing global text normalization');
assert.deepEqual(sanitized.memberCharacterIds, ['c:v417:legacy']);
assert.deepEqual(sanitized.members, ['旧版成员']);

const legacyWithoutPolicy = {
  ...faction,
  id: 'f:v417:legacy-001',
  membershipPolicy: undefined,
};
delete legacyWithoutPolicy.membershipPolicy;
const legacySanitized = academy.sanitizeFactionWorldContent(legacyWithoutPolicy);
assert.ok(legacySanitized);
assert.equal(Object.prototype.hasOwnProperty.call(legacySanitized, 'membershipPolicy'), false,
  'a pre-V416 faction remains genuinely unconfigured after sanitation');
assert.deepEqual(legacySanitized.memberCharacterIds, ['c:v417:legacy'],
  'legacy member identity is untouched');

const invalidPolicyFaction = {
  ...faction,
  id: 'f:v417:invalid-001',
  membershipPolicy: {
    ...validSectPolicy,
    tiers: validSectPolicy.tiers.map((row, index) => index === 2 ? { ...row, label: '' } : row),
  },
};
const invalidSanitized = academy.sanitizeFactionWorldContent(invalidPolicyFaction);
assert.ok(invalidSanitized,
  'invalid optional membership configuration does not cause the whole Faction entity to disappear');
assert.equal(invalidSanitized.membershipPolicy, undefined,
  'invalid optional policy is quarantined instead of reaching the authoritative world store');
assert.deepEqual(invalidSanitized.memberCharacterIds, ['c:v417:legacy']);
assert.deepEqual(invalidSanitized.members, ['旧版成员']);

const editor = read('components/FactionOrganizationEditor.tsx');
const factionScreen = read('components/FactionScreen.tsx');
const service = read('services/factionIdentityService.ts');
const extension = read('domain/v416ModelExtensions.ts');
assert.ok(editor.includes('useState<FactionMembershipPolicy | null>'));
assert.ok(editor.includes('faction.membershipPolicy ? cloneMembershipPolicy(faction.membershipPolicy) : null'),
  'a faction with no V416 field opens in legacy-compatible mode without implicit migration');
assert.ok(editor.includes('faction.membershipPolicy ? cloneMembershipPolicy(faction.membershipPolicy) : null'));
assert.ok(editor.includes('...(membershipPolicy ? { membershipPolicy: cloneMembershipPolicy(membershipPolicy) } : {})'));
assert.ok(editor.includes('五级正式成员计划（B 层）'));
assert.ok(editor.includes('旧存档没有此字段时仍按原规则运行'));
assert.ok(editor.includes('已接入正式成员申请/退出/逐出、课程学费消费凭证回读，以及组织显式启用后的真实工作班次到岗出勤来源'));
assert.ok(editor.includes("attendanceSources: [...(policy.attendanceSources || [])]"));
assert.ok(editor.includes("membershipPolicy.attendanceSources || []).includes('work-shift')"));
assert.ok(editor.includes('真实工作班次到岗记录计入成员出勤'));
assert.ok(editor.includes('不推算整班工时、生产产出、服务交付或工资'));
assert.ok(editor.includes("membershipPolicy.programKind === 'school-student'"),
  'work shift attendance cannot be enabled for a school-student membership plan');
assert.ok(editor.includes('学校学员的课程出勤单独核算，不能用工作到岗代替'));
assert.ok(editor.includes('考试/绩效及其他服务时长仍须由各自权威事实入口接入'));
assert.ok(editor.includes('课程 Enrollment 与雇佣合同仍保持独立'));
assert.ok(editor.includes('已经拥有本组织有效 B 层成员记录'));
assert.ok(editor.includes('validateFactionMembershipPolicy') === false,
  'policy validation remains centralized at the authoritative service boundary');
assert.ok(factionScreen.includes('membershipPolicy: createDefaultFactionMembershipPolicy({ organizationType: newFaction.organizationType })'),
  'new factions receive organization-type-specific optional membership defaults');
assert.ok(service.includes('membershipPolicy?: FactionMembershipPolicy | null'));
assert.ok(service.includes("hasOwnProperty.call(input.update, 'membershipPolicy')"));
assert.ok(service.includes('validateFactionMembershipPolicy(membershipPolicy)'));
assert.ok(service.includes('JSON.stringify((committed as any).membershipPolicy ?? null)'));
assert.ok(extension.includes('membershipPolicy?: FactionMembershipPolicy'));
assert.ok(extension.includes('membershipRecords?: FactionMembershipRecord[]'));

console.log('V417 optional membership program configuration, defaults, legacy preservation and sanitizer — PASS');
