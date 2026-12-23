import assert from 'node:assert/strict';
import {
  resolveFactionAdmission,
  validateFactionAdmissionPolicy,
  parseCharacterHeightCm,
  describeFactionAdmissionPolicy,
} from '../.test-build/domain/factionAcademyRules.js';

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
    characterId: 'npc-1', name: '测试角色', gender: '女性', age: 26, height: '168cm', charm: 90,
    lifeStatus: 'alive', combatStats, skills: [], ...overrides,
    combatStats: { ...combatStats, ...(overrides.combatStats || {}) },
  };
}
function faction(policy = {}, extras = {}) {
  return { id: 'f-1', name: '测试组织', tier: 1, description: '', leader: '', members: [], assets: {}, diplomacy: [], organizationType: 'general', admissionPolicy: policy, ...extras };
}
function check(person, policy, extras = {}) {
  return resolveFactionAdmission(person, faction(policy, extras));
}

assert.equal(parseCharacterHeightCm('165cm'), 165);
assert.equal(parseCharacterHeightCm('165厘米'), 165);
assert.equal(parseCharacterHeightCm('1.65m'), 165);
assert.equal(parseCharacterHeightCm('1.65米'), 165);
assert.equal(parseCharacterHeightCm('身高约 170'), 170);
assert.equal(parseCharacterHeightCm('未知'), null);

assert.equal(validateFactionAdmissionPolicy({ genderRestriction: 'other' }).length > 0, true);
assert.equal(validateFactionAdmissionPolicy({ ageRestrictionMode: 'minimum' }).length > 0, true);
assert.equal(validateFactionAdmissionPolicy({ ageRestrictionMode: 'range', minimumAge: 50, maximumAge: 20 }).length > 0, true);
assert.equal(check(character(), { genderRestriction: 'female' }).ok, true);
assert.equal(check(character({ gender: '男性' }), { genderRestriction: 'female' }).ok, false);
assert.equal(check(character(), { genderRestriction: 'male' }).ok, false);
assert.equal(check(character({ age: 19 }), { ageRestrictionMode: 'minimum', minimumAge: 20 }).ok, false);
assert.equal(check(character({ age: 20 }), { ageRestrictionMode: 'minimum', minimumAge: 20 }).ok, true);
assert.equal(check(character({ age: 21 }), { ageRestrictionMode: 'maximum', maximumAge: 20 }).ok, false);
assert.equal(check(character({ age: 30 }), { ageRestrictionMode: 'range', minimumAge: 20, maximumAge: 30 }).ok, true);
assert.equal(check(character({ age: 40 }), { ageRestrictionMode: 'none', minimumAge: 20, maximumAge: 30 }).ok, true);
assert.equal(check(character({ age: 17 }), {}, { organizationType: 'university' }).ok, false,
  'legacy organization default age requirement remains active without custom override');
assert.equal(check(character({ height: '164cm' }), { minimumHeightCm: 165 }).ok, false);
assert.equal(check(character({ height: '1.65m' }), { minimumHeightCm: 165 }).ok, true);
assert.equal(check(character({ height: '未知' }), { minimumHeightCm: 165 }).ok, false,
  'unparseable height fails closed when a height rule is configured');
assert.equal(check(character({ charm: 79 }), { genderRestriction: 'female', minimumFemaleCharm: 80 }).ok, false);
assert.equal(check(character({ charm: 99 }), { genderRestriction: 'female', minimumFemaleCharm: 80 }).ok, true);
assert.equal(check(character({ gender: '男性', charm: 0 }), { minimumFemaleCharm: 100 }).ok, true,
  'female charm gate does not constrain male or unrestricted groups');
assert.equal(check(character({ combatStats: { charmAptitude: makeAptitude(2) } }), { genderRestriction: 'female', minimumFemaleCharmAptitudeTier: 3 }).ok, false);

const statRules = [
  ['minimumCultivationRealmTier', 'cultivationLevel', 5], ['minimumSpiritTier', 'spirit', 5],
  ['minimumCultivationAptitudeTier', 'cultivationAptitude', 5], ['minimumEnlightenmentAptitudeTier', 'enlightenmentAptitude', 5],
  ['minimumSpiritAptitudeTier', 'spiritAptitude', 5], ['minimumStrengthAptitudeTier', 'strengthAptitude', 5],
  ['minimumAgilityAptitudeTier', 'agilityAptitude', 5], ['minimumConstitutionAptitudeTier', 'constitutionAptitude', 5],
  ['minimumGoldAffinityAptitudeTier', 'goldAffinityAptitude', 5], ['minimumWoodAffinityAptitudeTier', 'woodAffinityAptitude', 5],
  ['minimumWaterAffinityAptitudeTier', 'waterAffinityAptitude', 5], ['minimumFireAffinityAptitudeTier', 'fireAffinityAptitude', 5],
  ['minimumEarthAffinityAptitudeTier', 'earthAffinityAptitude', 5], ['minimumWindAffinityAptitudeTier', 'windAffinityAptitude', 5],
  ['minimumThunderAffinityAptitudeTier', 'thunderAffinityAptitude', 5],
];
for (const [policyKey, statKey, required] of statRules) {
  assert.equal(check(character(), { [policyKey]: required }).ok, false, `${policyKey} must enforce an independent admission gate`);
  const raised = statKey.endsWith('Level') || statKey === 'spirit' ? makeStat(5) : makeAptitude(5);
  assert.equal(check(character({ combatStats: { [statKey]: raised } }), { [policyKey]: required }).ok, true, `${policyKey} accepts the threshold`);
}

const allTogether = {
  genderRestriction: 'female', ageRestrictionMode: 'minimum', minimumAge: 20,
  minimumHeightCm: 165, minimumFemaleCharm: 80, minimumFemaleCharmAptitudeTier: 3,
  minimumCultivationRealmTier: 3, minimumSpiritTier: 3,
  minimumCultivationAptitudeTier: 3, minimumEnlightenmentAptitudeTier: 3, minimumSpiritAptitudeTier: 3,
  minimumStrengthAptitudeTier: 3, minimumAgilityAptitudeTier: 3, minimumConstitutionAptitudeTier: 3,
  minimumGoldAffinityAptitudeTier: 3, minimumWoodAffinityAptitudeTier: 3, minimumWaterAffinityAptitudeTier: 3,
  minimumFireAffinityAptitudeTier: 3, minimumEarthAffinityAptitudeTier: 3, minimumWindAffinityAptitudeTier: 3,
  minimumThunderAffinityAptitudeTier: 3,
};
assert.equal(check(character(), allTogether).ok, true, 'every configured custom condition is an AND gate');
assert.match(describeFactionAdmissionPolicy(faction(allTogether)).join(' '), /仅女性/);
console.log('Faction admission criteria, legacy compatibility and validation tests passed');
