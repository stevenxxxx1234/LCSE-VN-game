import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const position = require('../.test-build/domain/factionPositionRules.js');
const identity = require('../.test-build/domain/factionIdentityRules.js');
const membership = require('../.test-build/domain/factionMembershipRules.js');
const skillRules = require('../.test-build/domain/professionRules.js');
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const policy = position.createDefaultFactionPositionPolicy();
assert.equal(policy.tiers.length, 5);
assert.deepEqual(policy.initialTierByRoleKind, {
  leader: 3, owner: 3, controller: 3, manager: 3, supervisor: 3, executive: 3, custom: 1,
});
assert.deepEqual(position.validateFactionPositionPolicy(policy), []);
assert.equal(position.getFactionPositionInitialTier(policy, 'manager'), 3);
assert.equal(position.getFactionPositionInitialTier(policy, 'custom'), 1);

const policyErrors = position.validateFactionPositionPolicy({
  ...policy,
  initialTierByRoleKind: { ...policy.initialTierByRoleKind, manager: 2 },
});
assert.ok(policyErrors.includes('FACTION_POSITION_MANAGEMENT_STARTS_BELOW_TIER_THREE'));
assert.ok(position.validateFactionPositionPolicy({
  ...policy, tiers: policy.tiers.slice(0, 4),
}).includes('FACTION_POSITION_POLICY_REQUIRES_FIVE_TIERS'));
assert.ok(position.validateFactionPositionPolicy({
  ...policy,
  tiers: policy.tiers.map(row => row.tier === 5
    ? { ...row, allOf: { contributionPoints: 10 } } : row),
}).includes('FACTION_POSITION_TIER_THRESHOLDS_NOT_MONOTONIC'));
assert.ok(position.validateFactionPositionPolicy({
  ...policy,
  tiers: policy.tiers.map(row => row.tier === 5
    ? { ...row, label: '甲'.repeat(49) } : row),
}).includes('FACTION_POSITION_TIER_RULE_INVALID'),
'a tier label exceeding the defined field limit is rejected before persistence');

const withEvidence = {
  ...policy,
  tiers: policy.tiers.map(row => ({
    ...row,
    allOf: row.tier === 1 ? {} : {
      contributionPoints: [0, 50, 250, 800, 2_000][row.tier - 1],
      attendanceCount: [0, 2, 8, 20, 50][row.tier - 1],
    },
  })),
};
const atTierFour = position.resolveFactionPositionTier({
  policy: withEvidence,
  roleKind: 'custom',
  evidence: { contributionPoints: 900, serviceHours: 0, attendanceCount: 25 },
});
assert.equal(atTierFour.initialTier, 1);
assert.equal(atTierFour.currentTier, 4);
assert.equal(atTierFour.highestTierAttained, 4);
const historyRetained = position.resolveFactionPositionTier({
  policy: { ...withEvidence, tierRetention: 'highest-attained' },
  roleKind: 'custom',
  evidence: { contributionPoints: 20, serviceHours: 0, attendanceCount: 0 },
  previousHighestTierAttained: 4,
});
assert.equal(historyRetained.currentTier, 4);
assert.equal(historyRetained.highestTierAttained, 4);
const currentEligibility = position.resolveFactionPositionTier({
  policy: { ...withEvidence, tierRetention: 'current-eligibility' },
  roleKind: 'custom',
  evidence: { contributionPoints: 20, serviceHours: 0, attendanceCount: 0 },
  previousHighestTierAttained: 4,
});
assert.equal(currentEligibility.currentTier, 1);
assert.equal(currentEligibility.highestTierAttained, 4);
const managementFloor = position.resolveFactionPositionTier({
  policy: withEvidence,
  roleKind: 'manager',
  evidence: { contributionPoints: 0, serviceHours: 0, attendanceCount: 0 },
});
assert.equal(managementFloor.initialTier, 3);
assert.equal(managementFloor.currentTier, 3,
  'a manager appointment starts at the configured organizational grade three even without service evidence');

const factionId = 'faction:v427:company';
const roleCharacterId = 'char_v427_position_holder';
const policyFaction = {
  id: factionId, name: '五阶职位测试公司', tier: 4, description: '', leader: '',
  members: ['旧版成员'], memberCharacterIds: ['char_v427_legacy_member'],
  positionPolicy: policy,
  roleAssignments: [],
  jobOpenings: [{
    ...skillRules.createDefaultFactionJobOpenings({
      idPrefix: 'v427:company',
      organizationType: 'company',
      factionName: '五阶职位测试公司',
      factionDescription: '负责运营管理',
      factionTier: 4,
    })[0],
    id: 'job:v427:manager',
    title: '运营经理',
    organizationPositionRoleKind: 'manager',
    organizationPositionTier: 3,
  }],
  enrollments: [], assets: { currency: 10_000 }, diplomacy: [],
};
const roleCharacter = { characterId: roleCharacterId, name: '测试职位持有人' };
const appointedManager = identity.assignFactionRole(
  policyFaction, roleCharacter, 'manager', '运营经理', 100, 'manual', { membershipEffect: 'preserve' },
);
const managerAssignment = appointedManager.roleAssignments.find(row => row.roleKind === 'manager');
assert.ok(managerAssignment);
assert.equal(managerAssignment.organizationPositionTier, 3);
assert.equal(managerAssignment.highestOrganizationPositionTier, 3);
assert.equal(managerAssignment.organizationPositionPolicyVersion, 1);
assert.equal(appointedManager.memberCharacterIds.includes(roleCharacterId), false,
  'assigning a C-layer manager position does not create B-layer membership when the PRE-07 entry flow preserves membership');

const customAssistant = identity.assignFactionRole(
  appointedManager, roleCharacter, 'custom', '技术运营专员', 110, 'manual', { membershipEffect: 'preserve' },
);
const customAssignment = customAssistant.roleAssignments.find(row => row.roleKind === 'custom');
assert.equal(customAssignment.organizationPositionTier, 1,
  'a regular custom operations appointment starts at grade one rather than reusing a skill tier');
assert.equal(customAssistant.roleAssignments.find(row => row.roleKind === 'manager').organizationPositionTier, 3);
assert.equal(customAssistant.memberCharacterIds.includes(roleCharacterId), false);

const characters = [{
  characterId: roleCharacterId,
  name: '测试职位持有人',
  professions: [],
  skills: [],
}];
const layers = identity.deriveFactionRosterLayers(customAssistant, characters);
const projected = layers.positions.find(row => row.characterId === roleCharacterId);
assert.ok(projected);
assert.equal(projected.organizationPositionTier, undefined,
  'a character with multiple independent positions has no misleading single scalar grade');
assert.equal(projected.organizationPositionAssignments.length, 2);
assert.deepEqual(projected.organizationPositionAssignments.map(row => row.tier).sort(), [1, 3]);
assert.deepEqual(projected.organizationPositionAssignments.map(row => row.title).sort(), ['技术运营专员', '运营经理']);
assert.equal(layers.members.some(row => row.characterId === roleCharacterId), false);
assert.equal(layers.employees.length, 0);

const reappointed = identity.assignFactionRole(
  customAssistant, roleCharacter, 'manager', '运营经理', 120, 'manual', { membershipEffect: 'preserve' },
);
assert.equal(reappointed.roleAssignments.find(row => row.roleKind === 'manager').organizationPositionTier, 3);
assert.equal(reappointed.roleAssignments.find(row => row.roleKind === 'manager').highestOrganizationPositionTier, 3);

const legacyFaction = {
  ...policyFaction,
  id: 'faction:v427:legacy',
  positionPolicy: undefined,
  roleAssignments: [],
  members: [],
  memberCharacterIds: [],
};
const legacyAppointment = identity.assignFactionRole(
  legacyFaction, roleCharacter, 'manager', '旧版运营经理', 120, 'manual', { membershipEffect: 'preserve' },
);
assert.equal(legacyAppointment.roleAssignments[0].organizationPositionTier, undefined,
  'legacy organizations without explicit policies do not infer a C-tier grade from role names');

assert.deepEqual(skillRules.validateFactionJobOpening(policyFaction.jobOpenings[0]), []);
assert.ok(skillRules.validateFactionJobOpening({
  ...policyFaction.jobOpenings[0], organizationPositionTier: 6,
}).includes('C 层运营职位等级必须为 1 至 5 阶。'));
assert.ok(skillRules.validateFactionJobOpening({
  ...policyFaction.jobOpenings[0], organizationPositionRoleKind: undefined,
}).includes('C 层运营职位类别与五阶等级必须同时配置。'));

// Static cross-layer contract: C rank travels with the actual Profession contract;
// it never overwrites the existing 1–12 skill requirement.
const professionalService = read('services/professionalService.ts');
const adapter = read('domain/lcse/professionHireAdapter.ts');
const entry = read('services/lcse/professionHireEntry.ts');
const editor = read('components/FactionOrganizationEditor.tsx');
const screen = read('components/FactionScreen.tsx');
assert.ok(professionalService.includes('岗位技能等阶') === false);
assert.ok(professionalService.includes('organizationPositionRoleKind: positionGrade.organizationPositionRoleKind'));
assert.ok(professionalService.includes('organizationPositionTier: positionGrade.organizationPositionTier'));
assert.ok(professionalService.includes('organizationPositionPolicyVersion: 1 as const'));
assert.ok(professionalService.includes('opening.organizationPositionRoleKind'));
assert.ok(professionalService.includes('opening.organizationPositionTier'));
assert.ok(adapter.includes('hire.position.grade.valid'));
assert.ok(adapter.includes('profession.organizationPositionTier === input.organizationPositionTier'));
assert.ok(adapter.includes('positionPolicy: state.faction.positionPolicy'));
assert.ok(adapter.includes('organizationPositionRoleKind: input.organizationPositionRoleKind'));
assert.ok(entry.includes('organizationPositionRoleKind?'));
assert.ok(screen.includes('岗位技能等阶（1–12）') || screen.includes('技能等阶 {opening.positionTier}/12'));
assert.ok(screen.includes('organizationPositionAssignments?.map'));
assert.ok(editor.includes('C 层运营职位五阶体系'));
assert.ok(editor.includes('岗位技能等阶（1–12）'));
assert.ok(editor.includes('organizationPositionTier'));

console.log('V427 C-layer five-tier policy, management grade-three floor, separate skill tier, independent appointments and Profession contract gate — PASS');
