import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const attributeRules = require('../.test-build/domain/attributeRules.js');
const lifeCycle = require('../.test-build/domain/lifeCycleRules.js');
const policy = require('../.test-build/domain/worldContentPolicy.js');
const catalog = require('../.test-build/domain/abilityCatalog.js');
const factionRules = require('../.test-build/domain/factionAcademyRules.js');
const calculator = require('../.test-build/services/systemCalculator.js');
const persistenceBarrier = require('../.test-build/domain/persistenceBarrier.js');
const save = require('../.test-build/domain/saveBundleContract.js');
const { ItemType, ItemCategory, SkillType } = require('../.test-build/types.js');

await persistenceBarrier.assertPendingWritesSucceeded([Promise.resolve(), Promise.resolve()]);
assert.throws(() => persistenceBarrier.throwIfPendingWriteFailures([new Error('settled before flush')]), /settled before flush/u,
  'a failure retained after a promise has settled still blocks the persistence barrier');
await assert.rejects(
  persistenceBarrier.assertPendingWritesSucceeded([Promise.resolve(), Promise.reject(new Error('IndexedDB quota exceeded'))]),
  /持久化提交屏障检测到 1 项写入失败.*IndexedDB quota exceeded/u,
  'a failed Store write must block commit instead of being swallowed by allSettled',
);

// P2: every derived EP stat uses one offset formula and keeps explicit edits
// when cultivation/spirit/aptitude sources move.
assert.equal(attributeRules.calculateDerivedEPAdjustment(900, 100, 600, 50), 150);
assert.equal(attributeRules.calculateDerivedEP({ baseEP: 100, cultivationSourceEP: 200, spiritSourceEP: 100,
  aptitudeTier: 4, derivedEP: 600, equipmentEP: 50, manualAdjustmentEP: 150, finalEP: 0 }), 900);
assert.equal(attributeRules.normalizeCultivationTier(999), 12);
assert.equal(attributeRules.normalizeCultivationTier(-5), 0);

// Life-cycle boundary is exact, deterministic and monotonic.
const death = lifeCycle.resolveLifeCycle({ ageInDays: 9.5, lifespanDays: 10, elapsedHours: 24,
  worldTimeAfterAdvanceHours: 1000, currentStatus: 'alive' });
assert.equal(death.status, 'deceased');
assert.equal(death.ageInDays, 10);
assert.equal(death.deceasedAtHours, 988);
assert.equal(death.newlyDeceased, true);
const alreadyDead = lifeCycle.resolveLifeCycle({ ageInDays: 10, lifespanDays: 10, elapsedHours: 100,
  worldTimeAfterAdvanceHours: 1100, currentStatus: 'deceased', deceasedAtHours: 988 });
assert.equal(alreadyDead.newlyDeceased, false);
assert.equal(alreadyDead.deceasedAtHours, 988);
assert.equal(lifeCycle.resolveLifeCycle({ ageInDays: 1, lifespanDays: 10, elapsedHours: 24,
  worldTimeAfterAdvanceHours: 24 }).ageInDays, 2);
const lifespanCharacter = { combatStats: { cultivationLevel: { tier: 1 } } };
assert.equal(calculator.calculateLifespan({ ...lifespanCharacter, lifespanBonusDays: 0 }), 36_500);
assert.equal(calculator.calculateLifespan({ ...lifespanCharacter, lifespanBonusDays: 365 }), 36_865,
  'consumed longevity secret arts extend the deterministic lifespan limit');
assert.equal(calculator.calculateLifespan({ ...lifespanCharacter, lifespanBonusDays: 9_999_999 }), 401_500,
  'lifespan extension is clamped to a bounded ceiling');

// Setting boundary: the character-level animal ban must reject raw road
// wording too; the validator may not claim a rewrite without committing it.
assert.equal(policy.normalizeWorldText('马路、馬路'), '马路、馬路');
assert.throws(() => policy.assertWorldTextAllowed('马路、馬路'), /禁止/);
assert.equal(policy.assertWorldTextAllowed('街道与宇宙飞舰设计'), '街道与宇宙飞舰设计');
assert.throws(() => policy.assertWorldTextAllowed('妖兽出现在街道'), /(禁止|未被当前目录允许)/);
assert.throws(() => policy.assertWorldTextAllowed('猛虎拳'), /(禁止|未被当前目录允许)/);
assert.throws(() => policy.assertWorldTextAllowed('占卜课程'), /(禁止|未被当前目录允许)/);
assert.throws(() => policy.assertWorldTextAllowed('小兔出现在广场'), /(禁止|未被当前目录允许)/);
assert.throws(() => policy.assertWorldTextAllowed('小鹿出现在广场'), /(禁止|未被当前目录允许)/);
assert.throws(() => policy.assertWorldTextAllowed('兽皮披风'), /(禁止|未被当前目录允许)/);
assert.throws(() => policy.assertWorldTextAllowed('龙凤诀'), /(禁止|未被当前目录允许)/);
assert.throws(() => policy.assertWorldTextAllowed('我马上前往街道'), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION', 'the character-level 马 prohibition applies even inside common words');
const scrubbed = policy.sanitizeNarrativeWorldText('他走进街道。妖魔出现在广场。她进入大学。');
assert.equal(scrubbed.text, '他走进街道。她进入大学。');
assert.equal(scrubbed.removedSentences, 1);
const prohibitedChoice = policy.sanitizeNarrativeWorldText('调查街道上的妖兽');
assert.ok(prohibitedChoice.removedSentences > 0, 'atomic choices containing prohibited setting terms can be removed');
const safeChoice = policy.sanitizeNarrativeWorldText('前往街道拜访大学');
assert.equal(safeChoice.removedSentences, 0);
assert.equal(safeChoice.text, '前往街道拜访大学');

// Taxonomy is strict and the modern professions are first-class categories.
const lifeCategory = catalog.ABILITY_CATEGORY_CATALOG.find(x => x.id === 'life_profession');
const professionCategory = catalog.ABILITY_CATEGORY_CATALOG.find(x => x.id === 'cultivation_profession');
const techniqueCategory = catalog.ABILITY_CATEGORY_CATALOG.find(x => x.id === 'technique');
const spiritCategory = catalog.ABILITY_CATEGORY_CATALOG.find(x => x.id === 'spirit_technique');
const secretCategory = catalog.ABILITY_CATEGORY_CATALOG.find(x => x.id === 'secret_art');
assert.ok(lifeCategory.subCategories.includes('金融投资'));
assert.ok(professionCategory.subCategories.includes('机甲设计'));
assert.ok(professionCategory.subCategories.includes('舰队指挥'));
assert.ok(professionCategory.subCategories.includes('宇宙飞舰设计'));
assert.ok(professionCategory.subCategories.includes('能量编码设计'));
for (const forbidden of ['御兽', '占卜', '傀儡']) {
  assert.equal(catalog.ABILITY_CATEGORY_CATALOG.some(category => category.subCategories.includes(forbidden)), false);
}
assert.deepEqual(techniqueCategory.subCategories, ['主修心法', '辅助功法', '身法', '防御', '杀法']);
assert.deepEqual(spiritCategory.subCategories, ['精神修炼', '精神攻击', '精神防御', '元素能量防御', '探查与屏蔽探查']);
assert.deepEqual(secretCategory.subCategories, ['增幅秘术', '遁法秘术', '延寿', '双修', '悟性秘术', '增强资质', '爆发绝招']);
assert.ok(lifeCategory.maxTier === 9);

function book(id, type, category, subCategory, name, extraEffects = {}) {
  return { id, type, name: `${name}书`, description: '安全课程说明', category: ItemCategory.BOOK,
    grade: { name: '一阶品质一', tier: 1, rarityTier: 1 }, effects: { abilityDefinition: {
      id, name, description: '可学习的合规内容', category, subCategory, ...extraEffects,
    } } };
}
const techBook = book('tech', ItemType.TECHNIQUE_BOOK, 'technique', '杀法', '基础能量杀法', { damageMode: 'energy', elementalAffinity: ['火', '雷'] });
const techDef = catalog.resolveBookAbility(techBook);
assert.equal(techDef.damageMode, 'energy');
assert.deepEqual(techDef.elementalAffinity, ['火', '雷']);
assert.throws(() => catalog.resolveBookAbility(book('bad-tech', ItemType.TECHNIQUE_BOOK, 'technique', '杀法', '猛虎拳')), /(禁止|未被当前目录允许)/);
assert.throws(() => catalog.resolveBookAbility(book('bad-sub', ItemType.PROFESSION_BOOK, 'cultivation_profession', '御兽', '伙伴训练')), /(禁止|未被当前目录允许)/);
assert.equal(catalog.resolveBookAbility(book('legacy-alchemy', ItemType.PROFESSION_BOOK, 'cultivation_profession', '炼丹', '药剂研究')).subCategory, '药剂研发');
assert.equal(catalog.resolveBookAbility(book('legacy-coding', ItemType.PROFESSION_BOOK, 'cultivation_profession', '符号工程', '能量编码研究')).subCategory, '能量编码设计');
const normalized = catalog.normalizeAbilityList([
  { id: 'legacy-beast', name: '御兽训练', description: '旧内容', type: SkillType.CULTIVATION, tier: 1, subTier: 1, currentEP: 0, category: 'cultivation_profession', subCategory: '御兽' },
  { id: 'safe-modern', name: '机甲设计', description: '现代工程技术', type: SkillType.CULTIVATION, tier: 1, subTier: 1, currentEP: 0, category: 'cultivation_profession', subCategory: '机甲设计' },
]);
assert.deepEqual(normalized.map(x => x.id), ['safe-modern'], 'legacy entries using forbidden categories are not silently reclassified');
const unknownCategory = catalog.normalizeAbilityList([{ id: 'invalid-category', name: '普通技能', description: '合法说明', type: SkillType.CULTIVATION, tier: 1, subTier: 1, currentEP: 0, category: 'beast_training', subCategory: '基础' }]);
assert.deepEqual(unknownCategory, [], 'unknown explicit categories are rejected rather than silently remapped');

// Faction academy: legacy faction classification, tiered pricing, admission
// gates, enrollment, course progression and tuition validation.
assert.equal(factionRules.inferFactionOrganizationType('星际机甲设计协会'), 'association');
assert.equal(factionRules.inferFactionOrganizationType('东部综合大学'), 'university');
const assocHq = { id: 'assoc-hq', organizationType: 'association', administrativeLevel: 5 };
assert.deepEqual(factionRules.validateFactionHierarchy({ id: 'assoc-branch', organizationType: 'association', administrativeLevel: 2, headquartersFactionId: 'assoc-hq' }, assocHq), []);
assert.ok(factionRules.validateFactionHierarchy({ id: 'assoc-branch', organizationType: 'association', administrativeLevel: 5, headquartersFactionId: 'assoc-hq' }, assocHq).length > 0);
assert.ok(factionRules.validateFactionHierarchy({ id: 'company-branch', organizationType: 'company', administrativeLevel: 2, headquartersFactionId: 'assoc-hq' }, assocHq).length > 0);
const offers = factionRules.createDefaultFactionLearningOffers({ idPrefix: 'test-org', organizationType: 'association', factionName: '机甲设计协会' });
assert.equal(offers.length, 3);
assert.equal(offers[0].tuition, 0);
assert.ok(offers[1].tuition > 0 && offers[2].tuition > offers[1].tuition);
assert.equal(offers[0].subCategory, '机甲设计');
assert.deepEqual(factionRules.validateFactionLearningOffer(offers[0]), []);
assert.ok(factionRules.validateFactionLearningOffer({ ...offers[0], subCategory: '御兽' }).length > 0);
const sanitizedFaction = factionRules.sanitizeFactionWorldContent({
  id: 'sanitize-faction', name: '合规机甲协会', tier: 1, description: '现代科技组织', leader: '负责人甲',
  members: ['成员甲', '妖兽成员'], assets: {}, diplomacy: [],
  learningOffers: [offers[0], { ...offers[1], name: '御兽课程' }],
  applications: [
    { characterId: 'applicant-a', characterName: '申请者甲', status: 'approved', appliedAtHours: 0, decidedAtHours: 0, reason: '符合条件' },
    { characterId: 'applicant-b', characterName: '妖兽申请者', status: 'rejected', appliedAtHours: 0, decidedAtHours: 0, reason: '不符合条件' },
  ],
});
assert.ok(sanitizedFaction);
assert.deepEqual(sanitizedFaction.members, ['成员甲'], 'prohibited member names must not persist in faction records');
assert.deepEqual(sanitizedFaction.learningOffers.map(x => x.id), [offers[0].id], 'prohibited courses must be removed at the authoritative world write boundary');
assert.deepEqual(sanitizedFaction.applications.map(x => x.characterId), ['applicant-a'], 'prohibited applicant metadata must not persist');
assert.equal(factionRules.sanitizeFactionWorldContent({ id: 'bad-faction', name: '妖兽协会', tier: 1, description: '', leader: '', members: [], assets: {}, diplomacy: [] }), null,
  'a faction with prohibited identity must be rejected as a whole');
const legacyFactionWithoutCourses = factionRules.sanitizeFactionWorldContent({ id: 'legacy-faction', name: '旧大学', tier: 1, description: '', leader: '', members: [], assets: {}, diplomacy: [] });
assert.equal(legacyFactionWithoutCourses.learningOffers, undefined, 'legacy factions without a course field must remain eligible for one-time course seeding');
const applicant = {
  characterId: 'applicant-01', name: '申请者', age: 18, lifeStatus: 'alive', skills: [],
  combatStats: { cultivationLevel: { tier: 1 }, enlightenment: { tier: 3 },
    cultivationAptitude: { tier: 1 }, spiritAptitude: { tier: 1 }, enlightenmentAptitude: { tier: 1 },
    strengthAptitude: { tier: 1 }, agilityAptitude: { tier: 1 }, constitutionAptitude: { tier: 1 },
    goldAffinityAptitude: { tier: 1 }, woodAffinityAptitude: { tier: 1 }, waterAffinityAptitude: { tier: 1 },
    fireAffinityAptitude: { tier: 1 }, earthAffinityAptitude: { tier: 1 }, windAffinityAptitude: { tier: 1 }, thunderAffinityAptitude: { tier: 1 } },
};
const branchPolicy = factionRules.createDefaultFactionAdmissionPolicy({ organizationType: 'association', factionName: '武者协会分部', tier: 1, administrativeLevel: 1 });
assert.equal(branchPolicy.qualificationMode, 'any');
assert.equal(branchPolicy.minimumCultivationTier, 1);
assert.equal(branchPolicy.minimumProfessionTier, 1);
const branchFaction = { id: 'martial-branch', name: '武者协会分部', tier: 1, organizationType: 'association', administrativeLevel: 1, admissionPolicy: branchPolicy, members: [], assets: {}, diplomacy: [] };
assert.equal(factionRules.resolveFactionAdmission(applicant, branchFaction).ok, true, 'entry cultivation qualification can admit a novice to a low-level branch');
const professionQualifiedApplicant = { ...applicant, combatStats: { ...applicant.combatStats, cultivationLevel: { tier: 0 } }, skills: [{ id: 'martial-basic', name: '基础格斗', description: '基础训练', type: SkillType.CULTIVATION, tier: 1, subTier: 1, currentEP: 0, category: 'combat', subCategory: '徒手' }] };
assert.equal(factionRules.resolveFactionAdmission(professionQualifiedApplicant, branchFaction).ok, true, 'a low-level association branch also accepts the corresponding entry profession skill');
const unqualifiedApplicant = { ...professionQualifiedApplicant, skills: [] };
assert.equal(factionRules.resolveFactionAdmission(unqualifiedApplicant, branchFaction).ok, false);
const headquartersPolicy = factionRules.createDefaultFactionAdmissionPolicy({ organizationType: 'association', factionName: '武者协会总部', tier: 7, administrativeLevel: 5 });
assert.equal(headquartersPolicy.minimumCultivationTier, 9);
const mechaPolicy = factionRules.createDefaultFactionAdmissionPolicy({ organizationType: 'association', factionName: '机甲设计协会分部', tier: 1, administrativeLevel: 1 });
assert.equal(mechaPolicy.requiredProfessionCategory, 'cultivation_profession');
assert.equal(mechaPolicy.requiredProfessionSubCategory, '机甲设计');
const highSchool = { id: 'hs', name: '城市高中', tier: 1, organizationType: 'high_school', administrativeLevel: 3, members: [], assets: {}, diplomacy: [] };
assert.equal(factionRules.resolveFactionAdmission(applicant, highSchool).ok, true);
const sect = { id: 'sect', name: '高阶宗门', tier: 8, organizationType: 'sect', administrativeLevel: 5, members: [], assets: {}, diplomacy: [] };
assert.equal(factionRules.resolveFactionAdmission(applicant, sect).ok, false, 'higher administrative/tier sects enforce cultivation entry thresholds');
const enrolled = { ...highSchool, enrollments: [{ characterId: applicant.characterId, joinedAtHours: 0, annualStudyYear: 0, annualStudyTierUsed: 0 }] };
const basicStudy = { ...offers[0], requiresCultivation: false, category: 'life_profession', subCategory: '学术与教育' };
assert.equal(factionRules.resolveFactionStudy({ character: applicant, faction: enrolled, offer: basicStudy,
  currentYear: 0, currentYearUsedTier: 0 }).ok, true);
assert.equal(factionRules.resolveFactionStudy({ character: applicant, faction: enrolled, offer: { ...basicStudy, tier: 4 },
  currentYear: 0, currentYearUsedTier: 0 }).ok, false, 'insufficient insight / annual study budget blocks over-tier enrollment');

assert.equal(save.CURRENT_GAME_SCHEMA_VERSION, 30);
assert.ok(save.CURRENT_GAME_SAVE_KEYS.includes('visualNovelCharacterInventories_v1'));
console.log('V20.13 domain contracts: derived EP synchronization, exact lifespan transitions, prohibited-content policy, ability taxonomy, and faction academy rules — all passed.');
