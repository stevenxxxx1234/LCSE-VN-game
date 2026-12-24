import assert from 'node:assert/strict';
import { assignFactionRole, clearFactionRole, deriveFactionRoster, deriveCharacterFactionAffiliations } from '../.test-build/domain/factionIdentityRules.js';
import { sanitizeFactionWorldContent } from '../.test-build/domain/factionAcademyRules.js';

const character = (characterId, name, extra = {}) => ({
  characterId, name, gender: '男性', lifeStatus: 'alive', professions: [], assets: { ownedFactions: [] }, ...extra,
});
const baseFaction = () => ({
  id: 'fac-company-1', name: '星海科技', tier: 3, description: '测试组织', leader: '', members: [],
  memberCharacterIds: [], assets: { currency: 100000 }, diplomacy: [],
});

// Stable-ID roles add the target to canonical membership and compatibility projections.
const boss = character('char-boss-001', '林总');
let faction = assignFactionRole(baseFaction(), boss, 'owner', '公司所有者', 100);
faction = assignFactionRole(faction, boss, 'controller', '实际掌控人', 100);
faction = assignFactionRole(faction, boss, 'manager', '总经理', 100);
assert.equal(faction.ownerCharacterId, boss.characterId);
assert.equal(faction.controllerCharacterId, boss.characterId);
assert.ok(faction.memberCharacterIds.includes(boss.characterId));
assert.ok(faction.members.includes(boss.name));
assert.equal(faction.roleAssignments.filter(row => row.characterId === boss.characterId).length, 3);
 
// PRE-07 callers may register appointments without manufacturing a B-layer member.
const appointmentOnly = assignFactionRole(baseFaction(), character('char-manager-only', '纯任命经理'),
  'manager', '运营经理', 150, 'manual', { membershipEffect: 'preserve' });
assert.deepEqual(appointmentOnly.memberCharacterIds, []);
assert.deepEqual(appointmentOnly.members, []);
assert.ok(appointmentOnly.roleAssignments.some(row => row.roleKind === 'manager'));
const explicitMember = assignFactionRole(baseFaction(), character('char-explicit-member', '正式成员'),
  'member', '正式成员', 160, 'manual', { membershipEffect: 'preserve' });
assert.deepEqual(explicitMember.memberCharacterIds, ['char-explicit-member'],
  'an explicit member role always establishes B-layer membership even when preserve is requested');

// Replacing singleton leadership cannot leave the old leader in the leader role.
const newLeader = character('char-leader-002', '周掌门');
faction = assignFactionRole(faction, newLeader, 'leader', '宗主', 120);
const otherLeader = character('char-leader-003', '顾掌门');
faction = assignFactionRole(faction, otherLeader, 'leader', '新任宗主', 140);
assert.equal(faction.leaderCharacterId, otherLeader.characterId);
assert.equal(faction.roleAssignments.filter(row => row.roleKind === 'leader').length, 1);
assert.equal(faction.roleAssignments.find(row => row.roleKind === 'leader').characterId, otherLeader.characterId);

const employee = character('char-employee-004', '陈工程师', {
  professions: [{ id: 'contract-1', name: '高级工程师', description: '', type: 'life_profession', tier: 4,
    annualSalary: 240000, employerName: faction.name, employerFactionId: faction.id, contractStatus: 'active' }],
});
const memberByIdOnly = character('char-member-005', '赵成员');
const legacyUnique = character('char-legacy-006', '孙旧成员');
faction = { ...faction, memberCharacterIds: [...faction.memberCharacterIds, memberByIdOnly.characterId], members: [...faction.members, '孙旧成员'] };
const roster = deriveFactionRoster(faction, [boss, newLeader, otherLeader, employee, memberByIdOnly, legacyUnique]);
assert.ok(roster.some(row => row.characterId === memberByIdOnly.characterId && row.character?.name === memberByIdOnly.name));
assert.ok(roster.some(row => row.characterId === employee.characterId && row.roleTitles.some(title => title.includes('高级工程师'))));
assert.ok(roster.some(row => row.characterId === legacyUnique.characterId && row.roleTitles.includes('成员')));

// Same display name is never merged across distinct CharacterIds.
const duplicateA = character('char-dup-A', '同名角色');
const duplicateB = character('char-dup-B', '同名角色');
const ambiguousFaction = { ...baseFaction(), members: ['同名角色'] };
const ambiguousRoster = deriveFactionRoster(ambiguousFaction, [duplicateA, duplicateB]);
assert.equal(ambiguousRoster.length, 1);
assert.equal(ambiguousRoster[0].characterId, null);
assert.equal(ambiguousRoster[0].character, null);
assert.equal(ambiguousRoster[0].unresolvedLegacy, true);

// Profile projection merges memberships, leadership, ownership, manager title and employment.
const countries = [{ id: 'country-1', name: '联邦', description: '', cities: [{ id: 'city-1', name: '星港', description: '', population: 1000, factions: [faction] }] }];
const affiliations = deriveCharacterFactionAffiliations(countries, boss, [boss, employee]);
assert.equal(affiliations.length, 1);
assert.ok(affiliations[0].roleTitles.includes('公司所有者'));
assert.ok(affiliations[0].roleTitles.includes('实际掌控人'));
assert.ok(affiliations[0].roleTitles.includes('总经理'));

// Canonical world ownership overrides a stale embedded owner mirror after a transfer.
const formerOwner = character('char-former-owner', '原股东', { assets: { ownedFactions: [{ ...faction, id: faction.id, name: faction.name }] } });
const transferred = { ...faction, ownerCharacterId: 'char-new-owner', roleAssignments: [
  ...(faction.roleAssignments || []).filter(row => row.roleKind !== 'owner'),
  { characterId: 'char-new-owner', characterName: '新所有者', roleKind: 'owner', title: '所有者' },
] };
const formerOwnerAffiliations = deriveCharacterFactionAffiliations(countries.map(country => ({
  ...country, cities: country.cities.map(city => ({ ...city, factions: city.factions.map(row => row.id === faction.id ? transferred : row) }))
})), formerOwner, [formerOwner, boss, employee]);
assert.equal(formerOwnerAffiliations[0].roleTitles.includes('所有者'), false);

// Legacy embedded company ownership is visible but explicitly unlinked until its same ID is registered.
const legacyCompany = { ...baseFaction(), id: 'legacy-company-22', name: '旧公司' };
const legacyOwner = character('char-old-owner', '旧公司老板', { assets: { ownedFactions: [legacyCompany] } });
const legacyProjection = deriveCharacterFactionAffiliations([], legacyOwner, [legacyOwner]);
assert.equal(legacyProjection.length, 1);
assert.equal(legacyProjection[0].status, 'asset-unlinked');
assert.ok(legacyProjection[0].roleTitles.some(title => title.includes('资产所有者')));
const legacyController = character('char-legacy-controller', '旧公司掌控人', { assets: { ownedFactions: [{ ...legacyCompany, controllerCharacterId: 'char-legacy-controller', roleAssignments: [{ characterId: 'char-legacy-controller', characterName: '旧公司掌控人', roleKind: 'controller', title: '实际掌控人' }] }] } });
const legacyControllerProjection = deriveCharacterFactionAffiliations([], legacyController, [legacyController]);
assert.ok(legacyControllerProjection[0].roleTitles.includes('实际掌控人'));
assert.ok(legacyControllerProjection[0].roleTitles.includes('掌控人')); 

// Clearing singleton role clears only that role assignment and its direct ID field.
const cleared = clearFactionRole(faction, 'owner');
assert.equal(cleared.ownerCharacterId, undefined);
assert.ok(!cleared.roleAssignments.some(row => row.roleKind === 'owner'));

// World sanitizer must preserve and sanitize stable organization identity extension fields.
const sanitized = sanitizeFactionWorldContent({
  ...faction,
  roleAssignments: [{ characterId: 'char-safe-1', characterName: '王主管', roleKind: 'manager', title: '运营主管', assignedAtHours: 12, source: 'manual' }],
  leaderCharacterId: otherLeader.characterId,
  ownerCharacterId: boss.characterId,
  controllerCharacterId: boss.characterId,
});
assert.ok(sanitized);
assert.equal(sanitized.leaderCharacterId, undefined);
assert.equal(sanitized.controllerCharacterId, boss.characterId, 'legacy leader identity is migrated into canonical controller identity unless an explicit controller exists');
assert.equal(sanitized.ownerCharacterId, boss.characterId);
assert.equal(sanitized.roleAssignments[0].characterName, '王主管');
assert.equal(sanitized.roleAssignments[0].title, '运营主管');

console.log('V20.24 faction identity tests passed');
