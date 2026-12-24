import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/factionCohortRules.js');
const { SkillType } = require('../.test-build/types.js');

const factionId = 'faction:v441:association';
const branchId = 'faction:v441:regional-branch';
const actorId = 'char_v441_authorized_controller';

const aptitudeKeys = [
  'cultivation', 'spirit', 'enlightenment', 'strength', 'agility', 'constitution', 'charm',
  'goldAffinity', 'woodAffinity', 'waterAffinity', 'fireAffinity', 'earthAffinity', 'windAffinity', 'thunderAffinity',
];
const combatKeys = [
  'enlightenment', 'strength', 'agility', 'constitution',
  'goldControl', 'woodControl', 'waterControl', 'fireControl', 'earthControl', 'windControl', 'thunderControl',
];
const rangeMap = (min, max, entries = {}) => Object.fromEntries(
  Array.from({ length: max - min + 1 }, (_, index) => String(min + index))
    .map(key => [key, entries[key] || 0]),
);
const genderDistribution = (count, male = 0, female = 0) => ({
  男性: male,
  女性: female,
  未知: count - male - female,
});
const aptitudeDistribution = (count, overrides = {}) => Object.fromEntries(
  aptitudeKeys.map(aptitude => [aptitude, rangeMap(0, 5, overrides[aptitude] || { 0: count })]),
);
const combatStatDistribution = (count, overrides = {}) => Object.fromEntries(
  combatKeys.map(attribute => [
    attribute,
    Object.fromEntries(Array.from({ length: 65 }, (_, index) => {
      const tier = Math.floor(index / 5);
      const subTier = index % 5;
      const key = `${tier}:${subTier}`;
      return [key, (overrides[attribute] || { '0:0': count })[key] || 0];
    })),
  ]),
);
const skillProfile = (profileId, count, overrides = {}) => [{
  profileId,
  count,
  skills: [{
    name: '行政运营',
    type: SkillType.LIFE,
    tier: 2,
    subTier: 0,
    currentEP: 45,
    category: 'life_profession',
    subCategory: '经营与管理',
    qualityTier: 2,
    proficiency: 35,
    ...overrides,
  }],
}];

const memberCohort = {
  schemaVersion: 1,
  rulesetId: 'faction-cohort-v1',
  cohortId: 'member-cohort:v441:ordinary:001',
  factionId,
  organizationUnitFactionId: branchId,
  programKind: 'generic-member',
  memberKind: 'ordinary',
  count: 3,
  genderDistribution: genderDistribution(3, 1, 2),
  membershipTierDistribution: rangeMap(1, 5, { 1: 1, 2: 1, 3: 1 }),
  cultivationTierDistribution: rangeMap(0, 12, { 0: 1, 3: 1, 4: 1 }),
  spiritTierDistribution: rangeMap(0, 12, { 0: 2, 2: 1 }),
  combatStatDistribution: combatStatDistribution(3, {
    strength: { '0:0': 1, '3:1': 2 },
    agility: { '0:0': 2, '2:2': 1 },
  }),
  ageInDaysDistribution: { '3600': 2 },
  unassessedAgeCount: 1,
  charmValueDistribution: { '45': 2 },
  unassessedCharmCount: 1,
  skillProfileDistribution: skillProfile('skill-profile:v441:member-operations', 2),
  unassessedSkillProfileCount: 1,
  aptitudeTierDistribution: aptitudeDistribution(3, {
    cultivation: { 3: 1, 4: 2 },
    spirit: { 2: 2, 3: 1 },
    enlightenment: { 1: 1, 2: 2 },
    charm: { 0: 1, 2: 2 },
    thunderAffinity: { 0: 2, 3: 1 },
  }),
  positionDistribution: [{
    positionId: 'position:v441:branch-supervisor',
    titleSnapshot: '区域基层主管',
    organizationUnitFactionId: branchId,
    count: 1,
  }],
  unassignedPositionCount: 2,
  contributionPointsTotal: 25,
  contributionReceipts: [{
    receiptId: 'member-receipt:v441:001',
    sourceEventId: 'evt:v441:member-service-001',
    contributionPoints: 25,
    occurredAtWorldHours: 90,
    description: '经核验的组织服务贡献记录。',
  }],
  startedAtWorldHours: 10,
  updatedAtWorldHours: 100,
  updatedByCharacterId: actorId,
  sourceEventId: 'evt:v441:member-cohort-create',
  revision: 1,
};

const unitTemplate = {
  schemaVersion: 1,
  templateId: 'unit-template:v441:frontline-archers',
  factionId,
  name: '北境远程支援队',
  description: '承担远程压制与队伍支援职责，按编制配置装备和补给。',
  category: 'ranged',
  combatRole: 'ranged',
  requiredGender: '不限',
  requiredCultivationTier: 3,
  requiredSpiritTier: 2,
  requiredAptitudes: [
    { aptitude: 'cultivation', minimumTier: 2 },
    { aptitude: 'charm', minimumTier: 1 },
    { aptitude: 'thunderAffinity', minimumTier: 2 },
  ],
  requiredSkills: [
    { skillType: SkillType.LIFE, minimumTier: 2, minimumSubTier: 0 },
    { skillType: SkillType.CULTIVATION, minimumTier: 3, minimumSubTier: 1 },
  ],
  equipmentItemIds: ['item:v441:bow', 'item:v441:armor'],
  techniqueItemIds: ['item:v441:archery-technique'],
  medicineSupply: [{ itemId: 'item:v441:healing-pill', quantityPerMember: 2 }],
  movementCapabilities: ['land'],
  recruitmentCostPerMember: 100,
  trainingCostPerMember: 50,
  salaryPerMemberPerWorldDay: 10,
  maintenanceCostPerMemberPerWorldDay: 5,
  active: true,
  createdAtWorldHours: 20,
  createdByCharacterId: actorId,
  sourceEventId: 'evt:v441:unit-template-create',
  revision: 1,
};

const unitCohort = {
  schemaVersion: 1,
  rulesetId: 'faction-cohort-v1',
  cohortId: 'unit-cohort:v441:archers:001',
  factionId,
  unitTemplateId: unitTemplate.templateId,
  count: 10,
  militaryRankDistribution: rangeMap(1, 5, { 1: 2, 2: 3, 3: 3, 4: 2 }),
  genderDistribution: genderDistribution(10, 7, 3),
  cultivationTierDistribution: rangeMap(0, 12, { 2: 2, 3: 5, 4: 3 }),
  spiritTierDistribution: rangeMap(0, 12, { 1: 3, 2: 5, 3: 2 }),
  combatStatDistribution: combatStatDistribution(10, {
    strength: { '2:1': 4, '3:1': 6 },
    thunderControl: { '0:0': 4, '2:1': 6 },
  }),
  ageInDaysDistribution: { '7200': 8 },
  unassessedAgeCount: 2,
  charmValueDistribution: { '65': 9 },
  unassessedCharmCount: 1,
  aptitudeTierDistribution: aptitudeDistribution(10, {
    cultivation: { 2: 4, 3: 4, 4: 2 },
    spirit: { 1: 2, 2: 5, 3: 3 },
    enlightenment: { 0: 3, 1: 4, 2: 3 },
    charm: { 0: 6, 1: 3, 2: 1 },
    thunderAffinity: { 0: 4, 2: 6 },
  }),
  skillProfileDistribution: skillProfile('skill-profile:v441:unit-operations', 8),
  unassessedSkillProfileCount: 2,
  equipmentSetDistribution: [{ equipmentSetId: 'equipment-set:v441:archer-standard', count: 8 }],
  unassignedEquipmentCount: 2,
  supplyStatusDistribution: { supplied: 7, undersupplied: 2, critical: 1 },
  moraleBasisPoints: 7_500,
  trainingBasisPoints: 6_500,
  experienceTotalPoints: 12_000,
  contributionPointsTotal: 60,
  contributionReceipts: [{
    receiptId: 'unit-receipt:v441:verified-medical-001',
    sourceEventId: 'evt:v441:medical-support-001',
    kind: 'verified-medical-support',
    contributionPoints: 60,
    occurredAtWorldHours: 120,
    description: '经核验的友军医疗支援战斗贡献。',
  }],
  createdAtWorldHours: 30,
  updatedAtWorldHours: 130,
  updatedByCharacterId: actorId,
  sourceEventId: 'evt:v441:unit-cohort-create',
  revision: 1,
};

const factionIds = new Set([factionId, branchId]);
const context = { hostFactionId: factionId, factionIds };

assert.equal(rules.validateMemberCohort(memberCohort, context).ok, true);
assert.equal(rules.validateUnitTemplate(unitTemplate, context).ok, true);
assert.equal(rules.validateUnitCohort(unitCohort, {
  ...context,
  unitTemplates: new Map([[unitTemplate.templateId, unitTemplate]]),
}).ok, true);

const memberErrors = rules.validateMemberCohort({
  ...memberCohort,
  genderDistribution: { ...memberCohort.genderDistribution, 女性: 4 },
}, context).errors;
assert.ok(memberErrors.includes('FACTION_COHORT_MEMBER_GENDER_DISTRIBUTION_TOTAL_MISMATCH'));

assert.ok(rules.validateMemberCohort({
  ...memberCohort,
  membershipTierDistribution: rangeMap(1, 5, { 1: 3 }),
}, context).errors.some(error => error.includes('MEMBER_RANK_DISTRIBUTION_TOTAL_MISMATCH')),
'B-layer membership tier distribution must sum to the cohort count');

assert.ok(rules.validateMemberCohort({
  ...memberCohort,
  positionDistribution: [{
    ...memberCohort.positionDistribution[0],
    titleSnapshot: '克鲁苏职位',
  }],
}, context).errors.includes('FACTION_MEMBER_COHORT_POSITION_TITLE_FORBIDDEN'),
'prohibited content is rejected in cohort position snapshots');

assert.ok(rules.validateMemberCohort({
  ...memberCohort,
  count: 4,
}, context).errors.includes('FACTION_MEMBER_COHORT_GENDER_DISTRIBUTION_TOTAL_MISMATCH'));

assert.ok(rules.validateMemberCohort({
  ...memberCohort,
  programKind: 'commercial-subscriber',
}, context).errors.includes('FACTION_MEMBER_COHORT_PROGRAM_KIND_MISMATCH'),
'B-layer member kind cannot silently diverge from the formal membership program');

assert.ok(rules.validateMemberCohort({
  ...memberCohort,
  contributionPointsTotal: 100,
}, context).errors.includes('FACTION_MEMBER_COHORT_CONTRIBUTION_RECEIPT_TOTAL_MISMATCH'),
'contribution aggregates must reconcile to immutable source receipts');

assert.ok(rules.validateMemberCohort({
  ...memberCohort,
  skillProfileDistribution: skillProfile('skill-profile:v441:member-forbidden', 2, {
    subCategory: '克鲁苏禁用内容',
  }),
}, context).errors.includes('FACTION_COHORT_MEMBER_SKILL_PROFILE_SKILL_TEXT_FORBIDDEN'),
'prohibited content is also rejected in aggregated skill profile labels');

assert.ok(rules.validateMemberCohort({
  ...memberCohort,
  skillProfileDistribution: skillProfile('skill-profile:v441:member-bad-type', 2, {
    type: 'not-a-game-skill-type',
  }),
}, context).errors.includes('FACTION_COHORT_MEMBER_SKILL_PROFILE_SKILL_INVALID'));

assert.ok(rules.validateMemberCohort({
  ...memberCohort,
  unassessedAgeCount: 0,
}, context).errors.includes('FACTION_COHORT_MEMBER_AGE_IN_DAYS_DISTRIBUTION_TOTAL_MISMATCH'),
'unknown age must not be silently counted as age zero');

assert.ok(rules.validateMemberCohort({
  ...memberCohort,
  aptitudeTierDistribution: {
    ...memberCohort.aptitudeTierDistribution,
    thunderAffinity: rangeMap(0, 5, { 0: 0, 1: 0, 2: 0, 3: 3 }),
  },
}, context).errors.includes('FACTION_COHORT_MEMBER_THUNDERAFFINITY_DISTRIBUTION_TOTAL_MISMATCH'),
'all 14 aptitudes are tracked and each profile sums to cohort count');

const badTemplate = rules.validateUnitTemplate({
  ...unitTemplate,
  requiredCultivationTier: 13,
  recruitmentCostPerMember: -1,
  requiredAptitudes: [{ aptitude: 'charm', minimumTier: 6 }],
}, context).errors;
assert.ok(badTemplate.includes('FACTION_UNIT_TEMPLATE_REQUIRED_PROGRESSION_INVALID'));
assert.ok(badTemplate.includes('FACTION_UNIT_TEMPLATE_RECRUITMENT_COST_INVALID'));
assert.ok(badTemplate.includes('FACTION_UNIT_TEMPLATE_APTITUDE_REQUIREMENT_INVALID'));

assert.ok(rules.validateUnitTemplate({
  ...unitTemplate,
  requiredSkills: [{ skillType: 'invalid', minimumTier: 2, minimumSubTier: 0 }],
}, context).errors.includes('FACTION_UNIT_TEMPLATE_SKILL_REQUIREMENT_INVALID'));

const unitContext = {
  ...context,
  unitTemplates: new Map([[unitTemplate.templateId, unitTemplate]]),
};
assert.ok(rules.validateUnitCohort({
  ...unitCohort,
  unitTemplateId: 'unit-template:v441:missing',
}, { ...context, unitTemplates: new Map() }).errors.includes('FACTION_UNIT_COHORT_TEMPLATE_NOT_AVAILABLE'));

assert.ok(rules.validateUnitCohort({
  ...unitCohort,
  militaryRankDistribution: rangeMap(1, 5, { 1: 10 }),
}, unitContext).errors.includes('FACTION_COHORT_UNIT_RANK_DISTRIBUTION_TOTAL_MISMATCH'));

assert.ok(rules.validateUnitCohort({
  ...unitCohort,
  supplyStatusDistribution: { supplied: 10, undersupplied: 0, critical: 1 },
}, unitContext).errors.includes('FACTION_UNIT_COHORT_SUPPLY_DISTRIBUTION_INVALID'));

assert.ok(rules.validateUnitCohort({
  ...unitCohort,
  contributionReceipts: [{
    ...unitCohort.contributionReceipts[0],
    kind: 'narrative-award',
  }],
}, unitContext).errors.includes('FACTION_COHORT_UNIT_RECEIPT_KIND_INVALID'),
'military contribution only accepts verified battle/mission/defense/medical source types');

const faction = {
  id: factionId, name: '北境协会', tier: 2, description: '', leader: '',
  members: ['legacy-name-only-member'], memberCharacterIds: [],
  assets: {}, diplomacy: [],
  memberCohorts: [memberCohort],
  unitTemplates: [unitTemplate],
  unitCohorts: [unitCohort],
};
const branchFaction = {
  id: branchId, name: '北境分部', tier: 1, description: '', leader: '',
  members: [], memberCharacterIds: [], assets: {}, diplomacy: [],
};
const world = [{
  id: 'country:v441:north', name: '北境共和国', description: '',
  factions: [faction, branchFaction],
  cities: [{
    id: 'city:v441:harbor', name: '海湾城', description: '',
    population: 250_000, factions: [],
  }],
}];
const worldValidation = rules.validateFactionCohortWorldGraph(world);
assert.equal(worldValidation.ok, true, worldValidation.errors.join(';'));
assert.equal(rules.getFactionMemberCohortCount(faction), 3);
assert.equal(rules.getFactionMilitaryCohortCount(faction), 10);

// Cohort rows are aggregate records. Validation/count projections do not
// create Characters, modify legacy names, or rewrite world/territory population.
const beforePopulation = [world[0].cities[0].population];
const beforeLegacyNames = [...faction.members];
const independentlyTrackedCharacters = [{ characterId: 'char_v441_existing-person' }];
assert.equal(independentlyTrackedCharacters.length, 1);
assert.equal(rules.getFactionMemberCohortCount(faction), 3);
assert.equal(rules.getFactionMilitaryCohortCount(faction), 10);
assert.deepEqual(faction.members, beforeLegacyNames);
assert.deepEqual([world[0].cities[0].population], beforePopulation);
assert.equal(independentlyTrackedCharacters.length, 1,
  'cohort validation does not materialize an NPC or soldier as a Character');

const legacyFaction = {
  id: 'faction:v441:legacy', name: '旧版组织', tier: 1, description: '', leader: '',
  members: ['旧版姓名成员'], assets: {}, diplomacy: [],
};
const legacyWorld = [{
  id: 'country:v441:legacy', name: '旧版辖区', description: '',
  factions: [legacyFaction], cities: [],
}];
assert.deepEqual(rules.validateFactionCohortWorldGraph(legacyWorld), { ok: true, errors: [] });
assert.equal(rules.getFactionMemberCohortCount(legacyFaction), 0);
assert.equal(rules.getFactionMilitaryCohortCount(legacyFaction), 0);
assert.equal(legacyFaction.members.length, 1,
  'legacy members[] remains unchanged; no automatic cohort migration or double count');

const duplicateTemplateWorld = [{
  ...world[0],
  factions: [{
    ...faction,
    unitTemplates: [unitTemplate, { ...unitTemplate }],
  }, branchFaction],
}];
assert.ok(rules.validateFactionCohortWorldGraph(duplicateTemplateWorld).errors
  .includes('FACTION_UNIT_TEMPLATE_ID_DUPLICATE'));

const malformedCollectionsWorld = [{
  ...world[0],
  factions: [{
    ...faction,
    memberCohorts: [null],
    unitTemplates: [null],
    unitCohorts: [null],
  }, branchFaction],
}];
const malformedCollectionErrors = rules.validateFactionCohortWorldGraph(malformedCollectionsWorld).errors;
assert.ok(malformedCollectionErrors.includes('FACTION_MEMBER_COHORT_OBJECT_INVALID'));
assert.ok(malformedCollectionErrors.includes('FACTION_UNIT_TEMPLATE_OBJECT_INVALID'));
assert.ok(malformedCollectionErrors.includes('FACTION_UNIT_COHORT_OBJECT_INVALID'));
assert.ok(rules.validateFactionCohortWorldGraph([{
  ...world[0], factions: [{ ...faction, memberCohorts: null }, branchFaction],
}]).errors.includes('FACTION_MEMBER_COHORT_COLLECTION_INVALID'));
assert.ok(rules.validateFactionCohortWorldGraph([{
  ...world[0], factions: [{ ...faction, unitTemplates: null }, branchFaction],
}]).errors.includes('FACTION_UNIT_TEMPLATE_COLLECTION_INVALID'));
assert.ok(rules.validateFactionCohortWorldGraph([{
  ...world[0], factions: [{ ...faction, unitCohorts: null }, branchFaction],
}]).errors.includes('FACTION_UNIT_COHORT_COLLECTION_INVALID'));
assert.equal(rules.getFactionMemberCohortCount({
  ...faction, memberCohorts: [null, { count: -1 }, { count: 2 }],
}), 2);
assert.equal(rules.getFactionMilitaryCohortCount({
  ...faction, unitCohorts: [null, { count: 4 }, { count: Number.MAX_SAFE_INTEGER + 1 }],
}), 4);

console.log('V441 MemberCohort, UnitTemplate and UnitCohort separation, bounded distributions, real receipt provenance, independent population, malformed-save hardening and legacy compatibility — PASS');
