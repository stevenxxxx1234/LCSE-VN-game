import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/factionAcademyRules.js');
const { SkillType } = require('../.test-build/types.js');

const makeAptitude = tier => ({ name: `T${tier}`, tier });
const makeStat = tier => ({ name: `R${tier}`, tier, subTier: 0 });
function character(overrides = {}) {
  const combatStats = {
    cultivationLevel: makeStat(4), spirit: makeStat(4), enlightenment: makeStat(4),
    strength: makeStat(4), agility: makeStat(4), constitution: makeStat(4),
    cultivationAptitude: makeAptitude(4), spiritAptitude: makeAptitude(4), enlightenmentAptitude: makeAptitude(4),
    strengthAptitude: makeAptitude(4), agilityAptitude: makeAptitude(4), constitutionAptitude: makeAptitude(4),
    charmAptitude: makeAptitude(4), goldAffinityAptitude: makeAptitude(4), woodAffinityAptitude: makeAptitude(4),
    waterAffinityAptitude: makeAptitude(4), fireAffinityAptitude: makeAptitude(4), earthAffinityAptitude: makeAptitude(4),
    windAffinityAptitude: makeAptitude(4), thunderAffinityAptitude: makeAptitude(4),
  };
  return {
    characterId: 'npc:v412:001', name: '职业准入测试角色', gender: '女性', age: 26, height: '168cm',
    charm: 90, lifeStatus: 'alive', combatStats, skills: [], professions: [], ...overrides,
    combatStats: { ...combatStats, ...(overrides.combatStats || {}) },
  };
}
function faction(policy = {}, extras = {}) {
  return {
    id: 'f:v412:001', name: '职业准入测试组织', tier: 1, description: '', leader: '',
    members: [], assets: {}, diplomacy: [], organizationType: 'general',
    admissionPolicy: policy, ...extras,
  };
}
function check(person, policy, extras = {}) {
  return rules.resolveFactionAdmission(person, faction(policy, extras));
}
const professionSkill = {
  id: 'ability:v412:academic',
  name: '专业教育能力',
  description: '用于教育专业工作的资格能力。',
  type: SkillType.LIFE,
  tier: 4,
  subTier: 1,
  currentEP: 10,
  category: 'life_profession',
  subCategory: '学术与教育',
};
const activeLifeProfession = {
  id: 'profession:v412:academic',
  name: '教育专业人员',
  description: '承担教育专业工作。',
  type: SkillType.LIFE,
  tier: 3,
  annualSalary: 60000,
  employerName: '既有雇主',
  contractStatus: 'active',
  linkedSkillId: professionSkill.id,
  linkedSkillCategory: 'life_profession',
  linkedSkillSubCategory: '学术与教育',
};
const careerGate = {
  requiredAdmissionProfessionCategory: 'life_profession',
  requiredAdmissionProfessionSubCategory: '学术与教育',
  minimumAdmissionProfessionTier: 3,
};

assert.equal(check(character({ skills: [professionSkill] }), careerGate).ok, false,
  'a learned professional ability alone does not satisfy the separate actual-profession gate');
assert.equal(check(character({ professions: [activeLifeProfession], skills: [professionSkill] }), careerGate).ok, true,
  'an active linked life-profession record with the required career tier and exact specialty satisfies PRE-06');
assert.equal(check(character({ professions: [{ ...activeLifeProfession, tier: 2 }], skills: [professionSkill] }), careerGate).ok, false,
  'the profession tier, not merely the linked skill tier, is authoritative for this admission gate');
assert.equal(check(character({ professions: [{ ...activeLifeProfession, linkedSkillSubCategory: '商业与贸易' }], skills: [professionSkill] }), careerGate).ok, false,
  'the specialty must match the selected profession branch');
assert.equal(check(character({ professions: [{ ...activeLifeProfession, contractStatus: 'terminated' }], skills: [professionSkill] }), careerGate).ok, false,
  'terminated profession contracts cannot satisfy admission');
assert.equal(check(character({ professions: [{ ...activeLifeProfession, contractStatus: 'pending' }], skills: [professionSkill] }), careerGate).ok, false,
  'unknown non-active contract states fail closed');
assert.equal(check(character({ professions: [activeLifeProfession], skills: [{ ...professionSkill, id: 'ability:v412:wrong' }] }), careerGate).ok, false,
  'a profession with a modern skill reference must resolve one exact skill ID');
assert.equal(check(character({ professions: [activeLifeProfession, { ...activeLifeProfession, id: 'profession:v412:duplicate' }], skills: [professionSkill] }), careerGate).ok, true,
  'two valid profession records do not duplicate or bypass the qualification rule');

const legacyLifeProfession = {
  id: 'profession:v412:legacy-life',
  name: '旧版生活职业记录',
  description: '旧版职业记录没有新式技能引用。',
  type: SkillType.LIFE,
  tier: 2,
  annualSalary: 1,
  employerName: '旧版雇主',
};
assert.equal(check(character({ professions: [legacyLifeProfession] }), {
  requiredAdmissionProfessionCategory: 'life_profession',
  minimumAdmissionProfessionTier: 2,
}).ok, true,
'legacy profession rows without new provenance retain category/tier semantics when no specialty is required');
assert.equal(check(character({ professions: [legacyLifeProfession] }), careerGate).ok, false,
  'legacy rows without specialty provenance cannot guess a specifically required specialty');

const cultivationSkill = {
  id: 'ability:v412:craft',
  name: '装备制造',
  description: '修行职业技能。',
  type: SkillType.CULTIVATION,
  tier: 5,
  subTier: 1,
  currentEP: 0,
  category: 'cultivation_profession',
  subCategory: '装备制造',
};
const activeCultivationProfession = {
  id: 'profession:v412:craft',
  name: '修行装备制造师',
  description: '以修行能力从事装备制造。',
  type: SkillType.CULTIVATION,
  tier: 5,
  annualSalary: 1,
  employerName: '装备组织',
  contractStatus: 'active',
  linkedSkillId: cultivationSkill.id,
  linkedSkillCategory: 'cultivation_profession',
  linkedSkillSubCategory: '装备制造',
};
assert.equal(check(character({ professions: [activeCultivationProfession], skills: [cultivationSkill] }), {
  requiredAdmissionProfessionCategory: 'cultivation_profession',
  requiredAdmissionProfessionSubCategory: '装备制造',
  minimumAdmissionProfessionTier: 5,
}).ok, true);
assert.equal(check(character({ professions: [{ ...activeCultivationProfession, type: SkillType.LIFE }], skills: [cultivationSkill] }), {
  requiredAdmissionProfessionCategory: 'cultivation_profession',
}).ok, false, 'profession category derives from the actual profession type and cannot be spoofed by a linked skill');
assert.equal(check(character({ professions: [{ ...activeCultivationProfession, linkedSkillCategory: 'life_profession' }], skills: [cultivationSkill] }), {
  requiredAdmissionProfessionCategory: 'cultivation_profession',
}).ok, false, 'conflicting linked profession category is rejected');

const legacySkillOnlyPolicy = {
  minimumCultivationTier: 4,
  requiredProfessionCategory: 'life_profession',
  requiredProfessionSubCategory: '学术与教育',
  minimumProfessionTier: 4,
  qualificationMode: 'any',
};
assert.equal(check(character({
  skills: [professionSkill],
  combatStats: { cultivationLevel: makeStat(4) },
}), { ...legacySkillOnlyPolicy, ...careerGate }).ok, false,
'qualificationMode:any cannot bypass the new independent profession requirement');
assert.equal(check(character({
  skills: [professionSkill],
  professions: [activeLifeProfession],
  combatStats: { cultivationLevel: makeStat(4) },
}), { ...legacySkillOnlyPolicy, ...careerGate }).ok, true,
'legacy any-of skill/cultivation behavior remains, while the separate career condition is also satisfied');

assert.ok(rules.validateFactionAdmissionPolicy({
  requiredAdmissionProfessionCategory: 'combat',
}).length > 0);
assert.ok(rules.validateFactionAdmissionPolicy({
  requiredAdmissionProfessionCategory: 'life_profession',
  requiredAdmissionProfessionSubCategory: '不存在的职业方向',
}).length > 0);
assert.ok(rules.validateFactionAdmissionPolicy({
  requiredAdmissionProfessionCategory: 'life_profession',
  minimumAdmissionProfessionTier: 10,
}).length > 0, 'life profession cannot exceed its nine-tier catalog cap');
assert.ok(rules.validateFactionAdmissionPolicy({
  requiredAdmissionProfessionSubCategory: '学术与教育',
}).length > 0);
assert.ok(rules.validateFactionAdmissionPolicy({
  minimumAdmissionProfessionTier: 2,
}).length > 0);
assert.ok(rules.validateFactionAdmissionPolicy({
  requiredAdmissionProfessionCategory: 'cultivation_profession',
  minimumAdmissionProfessionTier: 13,
}).length > 0);
assert.equal(rules.validateFactionAdmissionPolicy({
  requiredAdmissionProfessionCategory: 'cultivation_profession',
  requiredAdmissionProfessionSubCategory: '装备制造',
  minimumAdmissionProfessionTier: 12,
}).length, 0);

const defaultUniversity = rules.createDefaultFactionAdmissionPolicy({
  organizationType: 'university', factionName: '测试大学', tier: 3, administrativeLevel: 3,
});
assert.equal(defaultUniversity.requiredAdmissionProfessionCategory, undefined,
  'old organization defaults are not silently converted from legacy skill gates into current profession contracts');
assert.equal(defaultUniversity.requiredProfessionCategory, 'life_profession');

const described = rules.describeFactionAdmissionPolicy(faction(careerGate)).join(' ');
assert.match(described, /职业准入：生活\/职业技能.*学术与教育.*职业等阶至少 3 阶/);

const editor = readFileSync(new URL('../components/FactionOrganizationEditor.tsx', import.meta.url), 'utf8');
const admissionSource = readFileSync(new URL('../domain/factionAcademyRules.ts', import.meta.url), 'utf8');
assert.ok(editor.includes('requiredAdmissionProfessionCategory'));
assert.ok(editor.includes('requiredAdmissionProfessionSubCategory'));
assert.ok(editor.includes('minimumAdmissionProfessionTier'));
assert.ok(editor.includes('不限职业'));
assert.ok(editor.includes('独立职业准入条件'));
assert.ok(editor.includes("assertWorldTextAllowed(value, '职业准入专业方向')"));
assert.ok(admissionSource.includes('policy.requiredProfessionCategory'));
assert.ok(admissionSource.includes('policy.minimumProfessionTier'));
assert.ok(admissionSource.includes('qualificationMode'));
assert.ok(editor.includes('原有组织类型、修为和职业技能审核继续保留'),
  'the editor explicitly tells users the existing legacy skill gate remains separate and intact');

console.log('V412 PRE-06 profession admission is distinct, validated, UI-wired and legacy-compatible — PASS');
