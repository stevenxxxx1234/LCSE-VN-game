import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const learning = require('../.test-build/domain/learningSourceRules.js');
const ability = require('../.test-build/domain/abilityCatalog.js');
const abilityRules = require('../.test-build/domain/abilityRules.js');
const profession = require('../.test-build/domain/professionRules.js');
const library = require('../.test-build/domain/factionLibraryRules.js');
const { ItemCategory, ItemType, SkillType } = require('../.test-build/types.js');

const sourceBook = learning.createLearningSourceRecord({ kind: 'book', sourceId: 'book_1', acquiredAtHours: 10 });
assert.deepEqual(learning.appendLearningSource([sourceBook], sourceBook), [sourceBook], 'replayed source does not duplicate provenance');
assert.throws(() => learning.createLearningSourceRecord({ kind: 'mentor', sourceId: 'x', acquiredAtHours: -1 }), /时间/u);
assert.throws(() => learning.appendLearningSource([sourceBook], { ...sourceBook, sourceId: 'book_other' }), /冲突/u);
assert.equal(learning.compareAbilityMastery({ tier: 3, qualityTier: 4 }, { tier: 2, qualityTier: 5 }), -1);
assert.equal(learning.compareAbilityMastery({ tier: 3, qualityTier: 4 }, { tier: 3, qualityTier: 5 }), 1);

const makeBook = (id, tier, qualityTier, effect) => ({ id, name: `技能书${tier}`, description: '合法的技能书', category: ItemCategory.BOOK,
  type: ItemType.SKILL_BOOK, grade: { name: `${tier}阶`, tier, rarityTier: qualityTier }, stats: {}, value: 100,
  effects: { abilityDefinition: { id: 'combat:basic', name: '基础格斗', description: '格斗技能', category: 'combat', subCategory: '徒手',
    resourceCost: 4, cooldownHours: 2, effectProfile: { damageMultiplier: effect }, damageMode: 'physical' } } });
const strong = ability.toAbilityRecord({ book: makeBook('book_strong', 4, 3, 3), definition: ability.resolveBookAbility(makeBook('book_strong', 4, 3, 3)), gameTimeInHours: 20 });
const weak = ability.toAbilityRecord({ book: makeBook('book_weak', 2, 1, 1), definition: ability.resolveBookAbility(makeBook('book_weak', 2, 1, 1)), existing: strong, gameTimeInHours: 30 });
assert.equal(weak.tier, 4, 'a weaker book cannot reduce mastered tier');
assert.equal(weak.qualityTier, 3, 'a weaker book cannot reduce mastered quality');
assert.deepEqual(weak.effectProfile, { damageMultiplier: 3 }, 'a weaker book cannot overwrite a stronger effect profile');
assert.deepEqual(weak.learningSources.map(row => row.sourceId), ['book_strong', 'book_weak']);
assert.throws(() => ability.toAbilityRecord({ book: makeBook('book_conflict', 5, 5, 9), definition: {
  ...ability.resolveBookAbility(makeBook('book_conflict', 5, 5, 9)), category: 'technique', subCategory: '主修心法' }, existing: strong, gameTimeInHours: 40 }), /分类或子分类/u);


const courseOffer = { id: 'course_basics', abilityId: 'technique:core', name: '基础主修心法', description: '组织课程', category: 'technique',
  subCategory: '主修心法', tier: 1, qualityTier: 1, tuition: 0, requiresCultivation: true, resourceCost: 1, cooldownHours: 0 };
const shelf = library.createDefaultFactionLibraryOffers({ idPrefix: 'faction_test', learningOffers: [courseOffer] });
assert.equal(shelf.length, 1);
assert.equal(shelf[0].price, 100, 'free entry courses can still have a separately priced physical book copy');
const physicalBook = library.buildFactionLibraryBook({ offer: shelf[0], purchaseId: 'purchase_0001' });
assert.equal(physicalBook.type, ItemType.TECHNIQUE_BOOK);
assert.equal(physicalBook.effects.abilityDefinition.id, courseOffer.abilityId);
assert.equal(physicalBook.value, shelf[0].price);
const purchase = library.planFactionLibraryPurchase({ offer: { ...shelf[0], stockRemaining: 1 }, characterCurrency: 500,
  factionCurrency: 200, isMember: true });
assert.deepEqual(purchase, { ok: true, characterCurrencyAfter: 400, factionCurrencyAfter: 300, stockAfter: 0 });
assert.equal(library.planFactionLibraryPurchase({ offer: shelf[0], characterCurrency: 500, factionCurrency: 200, isMember: false }).ok, false);
assert.equal(library.planFactionLibraryPurchase({ offer: { ...shelf[0], stockRemaining: 0 }, characterCurrency: 500, factionCurrency: 200, isMember: true }).ok, false);
assert.equal(library.planFactionLibraryPurchase({ offer: shelf[0], characterCurrency: 10, factionCurrency: 200, isMember: true }).ok, false);
assert.ok(library.validateFactionLibraryOffer({ ...shelf[0], price: 1.5 }).some(row => /安全整数/u.test(row)));

const companyOpening = profession.createDefaultFactionJobOpenings({ idPrefix: 'company_a', organizationType: 'company', factionName: '测试公司', factionTier: 1 });
assert.equal(companyOpening[0].requiredSkillCategory, 'life_profession');
assert.equal(companyOpening[0].requiredSkillSubCategory, '经营与管理');
assert.equal(profession.validateFactionJobOpening(companyOpening[0]).length, 0);
assert.ok(profession.validateFactionJobOpening({ ...companyOpening[0], annualSalary: 0.5 }).length > 0);
const mechaOpening = profession.createDefaultFactionJobOpenings({ idPrefix: 'mecha_a', organizationType: 'association', factionName: '机甲设计协会', factionTier: 2 });
assert.equal(mechaOpening[0].requiredSkillSubCategory, '机甲设计');

const linkedContract = { id: 'contract_a', name: '高级制造师', type: SkillType.LIFE, tier: 3, annualSalary: 1000,
  employerName: '测试公司', description: '', linkedSkillId: 'skill_a', linkedSkillCategory: 'life_profession', linkedSkillSubCategory: '制造与工艺' };
const linkedSkill = { id: 'skill_a', name: '装备制造', description: '', type: SkillType.LIFE, tier: 3, subTier: 1, currentEP: 0,
  category: 'life_profession', subCategory: '制造与工艺' };
assert.equal(profession.isProfessionLinkedToSkill(linkedContract, linkedSkill), true);
assert.equal(profession.isProfessionLinkedToSkill(linkedContract, { ...linkedSkill, id: 'skill_b', name: '会计' }), false,
  'a new contract may only authorize the exact skill it stores');
assert.equal(profession.isProfessionLinkedToSkill(linkedContract, { ...linkedSkill, category: 'combat' }), false);
const oldContract = { ...linkedContract, linkedSkillId: undefined, name: linkedSkill.name };
assert.equal(profession.isProfessionLinkedToSkill(oldContract, linkedSkill), true, 'legacy contracts retain narrow name compatibility');
assert.equal(profession.validateProfessionRoleSkill({ skill: { ...linkedSkill, category: 'cultivation_profession' }, minimumTier: 4,
  characterCultivationTier: 3 }).ok, false);
assert.equal(profession.validateProfessionRoleSkill({ skill: { ...linkedSkill, tier: 5, category: 'life_profession' }, minimumTier: 4,
  requiredCategory: 'cultivation_profession', characterCultivationTier: 12 }).ok, false);

console.log('V20.15 learning provenance, safe mastery upgrade and profession-skill contract tests passed');

// Study qualification remains authoritative even if legacy metadata falsely
// says that a cultivation technique has no cultivation requirement.
const academy = require('../.test-build/domain/factionAcademyRules.js');
const applicant = {
  characterId: 'student_01', name: '测试学员', age: 20, lifeStatus: 'alive', skills: [],
  combatStats: {
    cultivationLevel: { tier: 1 }, enlightenment: { tier: 4 },
    cultivationAptitude: { tier: 2 }, spiritAptitude: { tier: 2 }, enlightenmentAptitude: { tier: 2 },
    strengthAptitude: { tier: 1 }, agilityAptitude: { tier: 1 }, constitutionAptitude: { tier: 1 },
    goldAffinityAptitude: { tier: 1 }, woodAffinityAptitude: { tier: 1 }, waterAffinityAptitude: { tier: 1 },
    fireAffinityAptitude: { tier: 1 }, earthAffinityAptitude: { tier: 1 }, windAffinityAptitude: { tier: 1 }, thunderAffinityAptitude: { tier: 1 },
  },
};
const memberFaction = { id: 'sect_01', name: '测试宗门', tier: 1, organizationType: 'sect',
  enrollments: [{ characterId: applicant.characterId, joinedAtHours: 0, annualStudyYear: 0, annualStudyTierUsed: 0 }] };
const techniqueCourse = { id: 'core_2', abilityId: 'technique:core_2', name: '二阶主修心法', description: '课程说明',
  category: 'technique', subCategory: '主修心法', tier: 2, qualityTier: 2, tuition: 0,
  requiresCultivation: false, resourceCost: 2, cooldownHours: 0 };
const uninitiatedApplicant = { ...applicant, combatStats: { ...applicant.combatStats, cultivationLevel: { tier: 0 } } };
assert.equal(academy.resolveFactionStudy({ character: uninitiatedApplicant, faction: memberFaction, offer: techniqueCourse,
  currentYear: 0, currentYearUsedTier: 0 }).ok, false,
  'legacy false requiresCultivation flag cannot bypass a category-mandated cultivation gate');
const prerequisiteCourse = { id: 'academic_1', abilityId: 'life:academic_1', name: '研究进阶', description: '课程说明',
  category: 'life_profession', subCategory: '学术与教育', tier: 1, qualityTier: 1, tuition: 0,
  requiresCultivation: false, resourceCost: 1, cooldownHours: 0, prerequisiteAbilityIds: ['life:academic_foundation'] };
assert.equal(academy.resolveFactionStudy({ character: applicant, faction: memberFaction, offer: prerequisiteCourse,
  currentYear: 0, currentYearUsedTier: 0 }).ok, false, 'missing prerequisite ability blocks course enrollment');
const qualifiedApplicant = { ...applicant, skills: [{ id: 'life:academic_foundation', name: '研究基础', description: '基础',
  type: SkillType.LIFE, tier: 1, subTier: 1, currentEP: 0, category: 'life_profession', subCategory: '学术与教育' }] };
assert.equal(academy.resolveFactionStudy({ character: qualifiedApplicant, faction: memberFaction, offer: prerequisiteCourse,
  currentYear: 0, currentYearUsedTier: 0 }).ok, true, 'meeting course prerequisites permits study');
const professionGatedCourse = { ...prerequisiteCourse, id: 'profession_gated', abilityId: 'life:profession_gated',
  requiredProfessionCategory: 'cultivation_profession', minimumProfessionTier: 2 };
assert.ok(academy.validateFactionLearningOffer(professionGatedCourse).length === 0);
assert.equal(academy.resolveFactionStudy({ character: qualifiedApplicant, faction: memberFaction, offer: professionGatedCourse,
  currentYear: 0, currentYearUsedTier: 0 }).ok, false, 'course profession prerequisites block unqualified applicants');
const highCultivationCourse = { ...prerequisiteCourse, id: 'minimum_cultivation', abilityId: 'life:minimum_cultivation', minimumCultivationTier: 3 };
assert.equal(academy.resolveFactionStudy({ character: qualifiedApplicant, faction: memberFaction, offer: highCultivationCourse,
  currentYear: 0, currentYearUsedTier: 0 }).ok, false, 'explicit minimum cultivation requirement is respected');
const elementCourse = { ...prerequisiteCourse, id: 'element_course', abilityId: 'life:element_course', elementalAffinity: ['雷'] };
assert.equal(academy.resolveFactionStudy({ character: qualifiedApplicant, faction: memberFaction, offer: elementCourse,
  currentYear: 0, currentYearUsedTier: 0 }).ok, false, 'element affinity prerequisite is respected for organization courses');
assert.equal(academy.resolveFactionStudy({ character: qualifiedApplicant, faction: memberFaction, offer: prerequisiteCourse,
  currentYear: 0, currentYearUsedTier: 4 }).ok, false, 'annual study tier budget is enforced across courses');

const longevityOffer = { id: 'longevity_1', abilityId: 'secret:longevity_1', name: '延寿绝学', description: '延长角色自然寿命',
  category: 'secret_art', subCategory: '延寿', tier: 1, qualityTier: 1, tuition: 1,
  requiresCultivation: true, resourceCost: 1, cooldownHours: 0, effectProfile: { lifespanBonusDays: 365 } };
const longevityLibrary = library.createDefaultFactionLibraryOffers({ idPrefix: 'sect_01', learningOffers: [longevityOffer] })[0];
assert.equal(library.validateFactionLibraryOffer(longevityLibrary).length, 0);
const longevityBook = library.buildFactionLibraryBook({ offer: longevityLibrary, purchaseId: 'longevity_01', factionId: 'sect_01' });
assert.equal(longevityBook.effects.abilityDefinition.effectProfile.lifespanBonusDays, 365,
  'bookstore physical copies preserve validated structured effects');
const shopAbility = ability.toAbilityRecord({ book: longevityBook, definition: ability.resolveBookAbility(longevityBook), gameTimeInHours: 25 });
assert.equal(shopAbility.source, '商店研修');
assert.deepEqual(shopAbility.learningSources[0], { id: 'book:faction-book:longevity_01::sect_01', kind: 'book', sourceId: 'faction-book:longevity_01', acquiredAtHours: 25, organizationId: 'sect_01' },
  'book study provenance identifies the selling faction, not just the physical item');
const gatedOffer = { ...longevityLibrary, id: 'gated_book', abilityId: 'secret:gated', minimumCultivationTier: 5,
  requiredProfessionCategory: 'cultivation_profession', minimumProfessionTier: 3, prerequisiteAbilityIds: ['profession:base'] };
const gatedBook = library.buildFactionLibraryBook({ offer: gatedOffer, purchaseId: 'gated_copy_01' });
const gatedDefinition = ability.resolveBookAbility(gatedBook);
assert.equal(gatedDefinition.minimumCultivationTier, 5);
assert.equal(gatedDefinition.requiredProfessionCategory, 'cultivation_profession');
assert.equal(gatedDefinition.minimumProfessionTier, 3);
assert.deepEqual(gatedDefinition.prerequisiteAbilityIds, ['profession:base']);
const gatedRecord = ability.toAbilityRecord({ book: gatedBook, definition: gatedDefinition, gameTimeInHours: 50 });
assert.equal(abilityRules.validateAbilityLearning(gatedRecord, { enlightenmentTier: 8, cultivationTier: 4, learnedAbilityIds: ['profession:base'], professionQualifications: [{ category: 'cultivation_profession', tier: 3, type: SkillType.CULTIVATION }] }).ok, false,
  'book study enforces explicit cultivation threshold beyond the ability tier');
assert.equal(abilityRules.validateAbilityLearning(gatedRecord, { enlightenmentTier: 8, cultivationTier: 5, learnedAbilityIds: ['profession:base'], professionQualifications: [{ category: 'cultivation_profession', tier: 2, type: SkillType.CULTIVATION }] }).ok, false,
  'book study enforces exact profession qualification tier');
assert.equal(abilityRules.validateAbilityLearning(gatedRecord, { enlightenmentTier: 8, cultivationTier: 5, learnedAbilityIds: ['profession:base'], professionQualifications: [{ category: 'cultivation_profession', tier: 3, type: SkillType.CULTIVATION }] }).ok, true,
  'book study accepts a character that meets every structured prerequisite');
assert.equal(library.buildFactionLibraryBook({ offer: { ...shelf[0], category: 'technique', subCategory: '主修心法', requiresCultivation: false }, purchaseId: 'core_copy_01' }).effects.abilityDefinition.requiresCultivation, true,
  'physical book definitions cannot downgrade category-mandated cultivation requirements');
assert.ok(library.validateFactionLibraryOffer({ ...longevityLibrary, effectProfile: { lifespanBonusDays: 0 } }).some(row => /延寿/u.test(row)));

const migratedFaction = academy.sanitizeFactionWorldContent({ id: 'migration_01', name: '旧宗门', tier: 1,
  description: '旧存档组织', leader: '', members: [], assets: {}, diplomacy: [], learningOffers: [courseOffer],
  libraryOffers: [shelf[0], { ...shelf[0], id: 'bad_book', name: '占卜宝典' }],
  jobOpenings: [companyOpening[0], { ...companyOpening[0], id: 'bad_job', title: '占卜师' }] });
assert.ok(migratedFaction);
assert.deepEqual(migratedFaction.libraryOffers.map(row => row.id), [shelf[0].id], 'invalid bookstore offers are dropped at the world write boundary');
assert.deepEqual(migratedFaction.jobOpenings.map(row => row.id), [companyOpening[0].id], 'invalid job postings are dropped at the world write boundary');
const legacyWithoutShopAndJobs = academy.sanitizeFactionWorldContent({ id: 'legacy_02', name: '旧学院', tier: 1,
  description: '', leader: '', members: [], assets: {}, diplomacy: [] });
assert.equal(legacyWithoutShopAndJobs.libraryOffers, undefined, 'legacy absent bookstore data remains absent for additive migration');
assert.equal(legacyWithoutShopAndJobs.jobOpenings, undefined, 'legacy absent job data remains absent for additive migration');

assert.equal(abilityRules.getAbilityTierCap('life_profession'), 9, 'life professions retain their mandated nine-tier cap');
assert.equal(abilityRules.getAbilityTierCap('technique'), 12, 'techniques retain their twelve-tier cap');
const legacyIntrinsic = ability.normalizeAbilityList([{ id: 'legacy-core', name: '基础心法', description: '旧存档', type: SkillType.CULTIVATION, tier: 1, subTier: 1, currentEP: 0, category: 'technique', subCategory: '主修心法', requiresCultivation: false }]);
assert.equal(legacyIntrinsic[0].requiresCultivation, true, 'legacy/corrupt save flags cannot clear intrinsic cultivation requirements');
const universityPolicy = academy.createDefaultFactionAdmissionPolicy({ organizationType: 'university', factionName: '现代大学', tier: 1, administrativeLevel: 3 });
assert.equal(universityPolicy.minimumAge, 18, 'modern university admission defaults to high-school graduation age');
const sectPolicy = academy.createDefaultFactionAdmissionPolicy({ organizationType: 'sect', factionName: '修行宗门', tier: 1, administrativeLevel: 3 });
assert.equal(sectPolicy.minimumAge, 12, 'sect selection defaults to a self-sufficient age around twelve');
assert.ok(academy.validateFactionLearningOffer({ ...prerequisiteCourse, requiresCultivation: 'false' }).length > 0, 'course cultivation flag must be a boolean');


// Legacy organizations that predate explicit admission policies must still
// enforce real career type/caps instead of trusting category strings alone.
const invalidlyTypedCompanyApplicant = { ...applicant, skills: [{ id: 'fake_life', name: '伪职业', description: '',
  type: SkillType.CULTIVATION, tier: 12, subTier: 1, currentEP: 0, category: 'life_profession', subCategory: '经营与管理' }] };
assert.equal(academy.resolveFactionAdmission(invalidlyTypedCompanyApplicant, {
  id: 'legacy_company', name: '旧公司', tier: 1, organizationType: 'company', administrativeLevel: 3,
}).ok, false, 'legacy company gates reject life-profession skills with the wrong SkillType');
const legacyAssociationApplicant = { ...applicant, combatStats: { ...applicant.combatStats,
  cultivationLevel: { tier: 1 } }, skills: [] };
assert.equal(academy.resolveFactionAdmission(legacyAssociationApplicant, {
  id: 'legacy_association', name: '旧协会', tier: 3, organizationType: 'association', administrativeLevel: 3,
}).ok, false, 'legacy association must not silently default to zero cultivation gate');
const cappedOutCompanyApplicant = { ...applicant, skills: [{ id: 'over_cap', name: '超阶技能', description: '',
  type: SkillType.LIFE, tier: 10, subTier: 1, currentEP: 0, category: 'life_profession', subCategory: '经营与管理' }] };
assert.equal(academy.resolveFactionAdmission(cappedOutCompanyApplicant, {
  id: 'legacy_company_cap', name: '旧公司', tier: 1, organizationType: 'company', administrativeLevel: 3,
}).ok, false, 'legacy company gates reject life skills above the nine-tier cap');


const abilityGateContext = { enlightenmentTier: 6, cultivationTier: 1, learnedAbilityIds: [],
  aptitudeTiers: [5], elementalAffinities: [], professionQualifications: [] };
const insightTechniqueWithFalseFlag = { id: 'insight:core', category: 'technique', tier: 3, requiresCultivation: false, prerequisiteAbilityIds: [] };
assert.equal(abilityRules.validateAbilityLearning(insightTechniqueWithFalseFlag, abilityGateContext).ok, false,
  'technique category always enforces cultivation even when a caller supplies requiresCultivation=false');
const professionPrerequisiteAbility = { id: 'requires:research', category: 'secret_art', subCategory: '增幅秘术', tier: 1, requiresCultivation: true,
  effectProfile: { techniqueEffectKind: 'amplification' }, effectMode: 'state', effectScope: 'general_runtime',
  templateId: 'secret-art.增幅秘术.amplification.v1', templateVersion: 1,
  femaleOnly: false, dualCultivation: false, femaleNpcOnly: false,
  minimumAptitudeTier: 1, requiredProfessionCategory: 'life_profession', minimumProfessionTier: 3, prerequisiteAbilityIds: [] };
assert.equal(abilityRules.validateAbilityLearning(professionPrerequisiteAbility, { ...abilityGateContext, cultivationTier: 3,
  professionQualifications: [{ category: 'life_profession', tier: 3, type: SkillType.CULTIVATION }] }).ok, false,
  'a category label cannot replace the correct profession SkillType');
assert.equal(abilityRules.validateAbilityLearning(professionPrerequisiteAbility, { ...abilityGateContext, cultivationTier: 3,
  professionQualifications: [{ category: 'life_profession', tier: 3, type: SkillType.LIFE }] }).ok, true);
const validTechniqueForTraining = { category: 'technique', tier: 1, proficiency: 0, requiresCultivation: false };
assert.equal(abilityRules.addTrainingProficiency(validTechniqueForTraining, 24, 1).tier, 1,
  'training does not exceed the intrinsic cultivation tier cap');
assert.throws(() => abilityRules.addTrainingProficiency({ ...validTechniqueForTraining, tier: 2 }, 24, 1), /修为不足/u,
  'training refuses a corrupt or obsolete technique whose tier exceeds supporting cultivation');


const payroll = profession.calculateOneMonthPayrollCommitment([
  { professions: [
    { id: 'active_a', annualSalary: 1_000, employerFactionId: 'company_payroll', contractStatus: 'active' },
    { id: 'active_b', annualSalary: 2_000, employerFactionId: 'company_payroll', contractStatus: 'active' },
    { id: 'ended', annualSalary: 99_999, employerFactionId: 'company_payroll', contractStatus: 'terminated' },
    { id: 'other', annualSalary: 99_999, employerFactionId: 'other_company', contractStatus: 'active' },
  ] },
], 'company_payroll', 12_000);
assert.equal(payroll, 1_251, 'hiring reserves the rounded-up monthly commitment of all active contracts plus the new role');
assert.throws(() => profession.calculateOneMonthPayrollCommitment([{ professions: [{ id: 'bad', annualSalary: -1,
  employerFactionId: 'company_payroll', contractStatus: 'active' }] }], 'company_payroll'), /无效的在职合同薪资/u);
