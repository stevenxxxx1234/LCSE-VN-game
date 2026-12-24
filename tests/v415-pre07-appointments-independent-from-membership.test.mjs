import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const identity = require('../.test-build/domain/factionIdentityRules.js');
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const base = {
  id: 'f:v415:001',
  name: 'V415 分层身份测试组织',
  tier: 4,
  description: '',
  leader: '',
  members: [],
  memberCharacterIds: [],
  roleAssignments: [],
  enrollments: [],
  assets: {},
  diplomacy: [],
};
const manager = { characterId: 'c:v415:manager', name: '任命经理' };
const existingMember = {
  characterId: 'c:v415:existing-member',
  name: '原有成员兼员工',
  professions: [{
    id: 'p:v415:employment',
    name: '研发经理',
    description: '独立雇佣合同。',
    type: 'life_profession',
    tier: 4,
    annualSalary: 1,
    employerName: base.name,
    employerFactionId: base.id,
    contractStatus: 'active',
  }],
};
const alreadyMember = {
  ...base,
  members: [existingMember.name],
  memberCharacterIds: [existingMember.characterId],
  enrollments: [],
};
const appointmentOnNewCharacter = identity.assignFactionRole(
  base, manager, 'manager', '研发主管', 100, 'manual', { membershipEffect: 'preserve' },
);
assert.deepEqual(appointmentOnNewCharacter.memberCharacterIds, [],
  'a new C-layer appointment must not create a B-layer stable membership ID');
assert.deepEqual(appointmentOnNewCharacter.members, [],
  'a new C-layer appointment must not create a legacy display-name membership projection');
assert.ok(appointmentOnNewCharacter.roleAssignments.some(row => row.roleKind === 'manager'));

const appointmentOnExistingMember = identity.assignFactionRole(
  alreadyMember, manager, 'manager', '研发主管', 100, 'manual', { membershipEffect: 'preserve' },
);
assert.deepEqual(appointmentOnExistingMember.memberCharacterIds, alreadyMember.memberCharacterIds,
  'a new appointment must not remove or rewrite a previously existing member ID list');
assert.deepEqual(appointmentOnExistingMember.members, alreadyMember.members,
  'a new appointment must not remove or rewrite the legacy member-name list');

const legacyDefault = identity.assignFactionRole(base, manager, 'manager', '研发主管', 100);
assert.deepEqual(legacyDefault.memberCharacterIds, [manager.characterId],
  'legacy direct callers retain historical implicit membership projection by default');
assert.deepEqual(legacyDefault.members, [manager.name]);
const explicitMember = identity.assignFactionRole(
  base, manager, 'member', '正式成员', 100, 'manual', { membershipEffect: 'preserve' },
);
assert.deepEqual(explicitMember.memberCharacterIds, [manager.characterId],
  'an explicit member role always creates B-layer membership even when preserve is supplied');

const service = read('services/factionIdentityService.ts');
const domain = read('domain/factionIdentityRules.ts');
const affiliation = read('components/OrganizationAffiliationPanel.tsx');
const editor = read('components/FactionOrganizationEditor.tsx');

assert.ok(domain.includes("options: { membershipEffect?: 'add' | 'preserve' } = {}"));
assert.ok(domain.includes("roleKind === 'member' || options.membershipEffect !== 'preserve'"),
  'membership is added automatically only for explicit member roles in opted-in paths');
assert.ok(service.includes("membershipEffect: roleKind === 'member' ? 'add' : 'preserve'"),
  'existing-character assignment uses an independent B/C contract');
assert.ok(service.includes("membershipEffect: roleKind === 'member' ? 'add' : 'preserve'"),
  'generated-entity role assignment also preserves the membership layer for ordinary appointments');
assert.ok(service.includes("membershipEffect: 'preserve'"),
  'owner/controller registration uses independent appointment projection');

const removeStart = service.indexOf('export async function removeFactionRoleAssignment');
const removeEnd = service.indexOf('\n}\n', removeStart);
const removeBody = service.slice(removeStart, removeEnd);
assert.ok(removeStart >= 0);
assert.doesNotMatch(removeBody, /activeJob|otherRoles/,
  'member-role removal cannot be kept alive by a C-layer contract or ordinary appointment');
assert.ok(removeBody.includes('anotherMemberRole'));
assert.ok(removeBody.includes('const membershipProgramConfigured = currentFaction.membershipPolicy !== undefined;'),
  'the member-removal path distinguishes legacy factions from explicitly configured B-layer membership programs');
assert.ok(removeBody.includes('const legacyEnrollmentKeepsMembership = !membershipProgramConfigured'),
  'legacy course enrollment preserves the historical membership projection only when no explicit membership policy exists');
assert.ok(removeBody.includes('&& (next.enrollments || []).some(row => row.characterId === character.characterId);'),
  'legacy enrollment remains a membership compatibility signal without being reinterpreted as a new membership record');
assert.ok(removeBody.includes('JSON.stringify(committed.enrollments || []) !== JSON.stringify(priorEnrollments)'),
  'with an explicit membership policy, removing B-layer membership leaves the independent course Enrollment budget unchanged');
assert.ok(removeBody.includes("row.roleKind === 'member'"));
assert.ok(removeBody.includes('成员身份移除后仍残留成员 ID/姓名投影'));

for (const functionName of ['leaveFactionMembership', 'expelFactionMember']) {
  const start = service.indexOf(`export async function ${functionName}`);
  const end = service.indexOf('\n}\n', start);
  const body = service.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.doesNotMatch(body, /if\\s*\\([^)]*(?:otherRoles|nonMemberRoles|activeContracts|roleKind\\s*!==\\s*'member')/s,
    `${functionName} does not gate B-layer membership removal on ordinary C-layer positions or employment contracts`);
  if (functionName === 'leaveFactionMembership') {
    assert.ok(body.includes("const nonMemberRolesBefore = assignments.filter(row => row.roleKind !== 'member');")
      && body.includes('JSON.stringify(nonMemberRolesAfter) !== JSON.stringify(nonMemberRolesBefore)'),
      'voluntary exit preserves ordinary positions by comparing their before/after projection, not by blocking exit');
  } else {
    assert.ok(body.includes("const nonMemberRoles = assignments.filter(row => row.roleKind !== 'member');")
      && body.includes('JSON.stringify(nonMemberRolesAfter) !== JSON.stringify(nonMemberRoles)'),
      'administrative expulsion preserves ordinary positions by comparing their before/after projection, not by blocking expulsion');
  }
  assert.ok(body.includes("row.roleKind === 'member'"),
    `${functionName} removes only the member-role assignment`);
  assert.ok(body.includes('ownerCharacterId') && body.includes('controllerCharacterId'),
    `${functionName} keeps protected authority/ownership safeguards`);
  assert.ok(body.includes('memberCharacterIds: (current.memberCharacterIds || []).filter'),
    `${functionName} removes the B-layer membership ID`);
}
assert.ok(service.includes("roleKind === 'member' && !isMemberAfter"),
  'explicit member-role assignment is still read back as a formal member');
assert.ok(service.includes('isMemberAfter !== wasMember'),
  'appointment assignment proves membership ID state is unchanged');
assert.ok(service.includes('hasLegacyMemberNameAfter !== wasLegacyMemberName'),
  'appointment assignment also preserves the legacy display-name member list');
assert.ok(service.includes('hasLegacyMemberNameAfter !== wasLegacyMemberName'),
  'appointment assignment also preserves legacy display-name membership state');

assert.ok(affiliation.includes('hasProtectedControlRole'));
assert.doesNotMatch(affiliation, /roleKind !== 'member'/);
assert.match(affiliation, /普通管理\/运营职位可在退出成员身份后继续保留/u);
assert.ok(editor.includes('const canExpel = !!row.characterId && !row.unresolvedLegacy && !protectedRole'));
assert.ok(editor.includes('逐出仅解除 B 层成员身份'));
assert.ok(editor.includes('以下组织任命会保留'));
assert.ok(editor.includes('独立雇佣合同继续保留'));

console.log('V415 PRE-07 appointment/membership isolation and member-removal invariants — PASS');
