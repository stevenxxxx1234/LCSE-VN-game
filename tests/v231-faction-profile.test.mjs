import assert from 'node:assert/strict';
import * as academy from '../.test-build/domain/factionAcademyRules.js';
import * as identity from '../.test-build/domain/factionIdentityRules.js';
import * as profession from '../.test-build/domain/professionRules.js';
import * as library from '../.test-build/domain/factionLibraryRules.js';

const sectTechniques = academy.createDefaultFactionTechniqueOffers({
  idPrefix: 'thunder-sword-sect', organizationType: 'sect', factionName: '九霄雷剑宗',
  factionDescription: '以雷霆剑道为根基，兼修护体、遁法与破阵杀招。',
});
assert.equal(sectTechniques.length, 8, 'a sect library seeds heart, auxiliary, defense, movement, combat and spirit technique branches');
assert.equal(new Set(sectTechniques.map(row => row.abilityId)).size, 8);
assert.ok(sectTechniques.some(row => row.subCategory === '主修心法' && row.effectProfile?.cultivationGrowthBonusBps > 0));
assert.ok(sectTechniques.some(row => row.subCategory === '精神修炼' && row.effectProfile?.spiritGrowthBonusBps > 0));
assert.ok(sectTechniques.every(row => ['technique', 'spirit_technique', 'secret_art'].includes(row.category)));
assert.ok(sectTechniques.every(row => row.description.includes('九霄雷剑宗')));
assert.ok(sectTechniques.some(row => row.elementalAffinity?.includes('雷')));

const sectCourses = academy.createDefaultFactionLearningOffers({
  idPrefix: 'thunder-sword-sect', organizationType: 'sect', factionName: '九霄雷剑宗',
  factionDescription: '以雷霆剑道为根基，宗门设有灵植园与丹房。',
});
assert.equal(sectCourses.length, 3, 'course progression remains tiered');
assert.equal(new Set(sectCourses.map(row => row.abilityId)).size, 1, 'tiers share one learned ability identity');
assert.equal(new Set(sectCourses.map(row => row.id)).size, 3, 'each tier has its own offer identity');
const courseBooks = library.createDefaultFactionLibraryOffers({ idPrefix: 'thunder-sword-sect', learningOffers: sectCourses });
assert.equal(courseBooks.length, 3);
assert.deepEqual(courseBooks.map(row => row.sourceOfferId), sectCourses.map(row => row.id), 'each physical book listing must point to its exact tier offer, not only the shared AbilityId');
assert.deepEqual(courseBooks.map(row => row.tier), [1, 2, 3]);
assert.equal(library.resolveFactionLibrarySourceOffer(courseBooks[1], sectCourses)?.id, sectCourses[1].id);
const legacyTierBook = { ...courseBooks[1], sourceOfferId: undefined };
assert.equal(library.resolveFactionLibrarySourceOffer(legacyTierBook, sectCourses)?.id, sectCourses[1].id, 'legacy books can migrate by exact tier/name when unambiguous');
assert.equal(library.resolveFactionLibrarySourceOffer({ ...legacyTierBook, name: '模糊旧书', tier: 99 }, sectCourses), null, 'ambiguous or mismatched legacy book references fail closed');
assert.ok(sectCourses.every(row => !['technique', 'spirit_technique', 'secret_art'].includes(row.category)));
assert.ok(sectCourses.every(row => row.description.includes('灵植园')));
assert.equal(academy.validateFactionProgramCatalogs(sectCourses, sectTechniques).length, 0, 'same AbilityId may have multiple tiered offers when category and subcategory are consistent');
assert.ok(academy.validateFactionProgramCatalogs(sectCourses, [{ ...sectTechniques[0], abilityId: sectCourses[0].abilityId }]).some(message => message.includes('多个类别')), 'one AbilityId cannot be assigned to unrelated skill families');

const legacy = {
  id: 'legacy-sect', name: '旧宗门', tier: 3, description: '旧档', leader: '旧掌门', leaderCharacterId: 'char-old-master',
  members: ['弟子甲'], assets: {}, diplomacy: [],
  learningOffers: [sectCourses[0], sectTechniques[0]], techniqueOffers: [sectTechniques[1]],
};
const split = academy.splitLegacyFactionCatalogs(legacy);
assert.deepEqual(split.learningOffers.map(row => row.id), [sectCourses[0].id]);
assert.equal(split.techniqueOffers.length, 2);
const canonical = identity.normalizeLegacyFactionLeadership(legacy);
const sanitizedGenerated = academy.sanitizeFactionWorldContent({ ...legacy, owner: '资产所有人', controller: '掌控人甲' });
assert.equal(sanitizedGenerated.owner, '资产所有人');
assert.equal(sanitizedGenerated.controller, '掌控人甲');
assert.equal(sanitizedGenerated.controllerCharacterId, 'char-old-master');
assert.equal(canonical.controllerCharacterId, 'char-old-master');
assert.equal(canonical.leaderCharacterId, undefined);
assert.equal(canonical.leader, '');

const owner = { characterId: 'char-owner', name: '资产所有者', professions: [], assets: {}, skills: [], combatStats: { cultivationLevel: { tier: 1 } } };
const controller = { characterId: 'char-old-master', name: '旧掌门', professions: [], assets: {}, skills: [], combatStats: { cultivationLevel: { tier: 1 } } };
const roster = identity.deriveFactionRoster(canonical, [owner, controller]);
assert.ok(roster.find(row => row.characterId === 'char-old-master')?.roleTitles.includes('掌控人'));
const ownedOnly = identity.assignFactionRole({ ...legacy, controllerCharacterId: undefined, leaderCharacterId: undefined, leader: '' }, owner, 'owner');
assert.equal(ownedOnly.ownerCharacterId, 'char-owner');
assert.equal(ownedOnly.controllerCharacterId, undefined, 'owner does not imply day-to-day controller');


const cultivationContract = { id: 'profession-cultivation', name: '药剂研发师', linkedSkillId: 'ability-alchemy', linkedSkillCategory: 'cultivation_profession', linkedSkillSubCategory: '药剂研发' };
const cultivationSkill = { id: 'ability-alchemy', name: '高阶药剂研发', type: '修行', category: 'cultivation_profession', subCategory: '药剂研发' };
assert.equal(profession.isProfessionLinkedToSkill(cultivationContract, cultivationSkill), true, 'modern cultivation-profession contracts must remain linked to their exact skill');
assert.equal(profession.isProfessionLinkedToSkill(cultivationContract, { ...cultivationSkill, id: 'other-ability' }), false);
const combatContract = { id: 'profession-instructor', name: '护宗教习', linkedSkillId: 'ability-defence', linkedSkillCategory: 'combat', linkedSkillSubCategory: '防御' };
assert.equal(profession.isProfessionLinkedToSkill(combatContract, { id: 'ability-defence', name: '护体防御', type: '修行', category: 'combat', subCategory: '防御' }), true, 'combat instructor roles can be bound to the exact combat ability used as their qualification');

const companyJobs = profession.createDefaultFactionJobOpenings({ idPrefix: 'quantum-labs', organizationType: 'company', factionName: '量子软件集团', factionDescription: '主营云平台、人工智能和数据安全产品。', factionTier: 4 });
assert.ok(companyJobs.length >= 2, 'organization has multiple functional positions');
assert.ok(companyJobs.some(row => row.requiredSkillSubCategory === '计算机与信息技术'));
assert.ok(companyJobs.every(row => row.description.includes('云平台')));
assert.ok(companyJobs.every(row => row.source === 'generated_profile' && /^[a-f0-9]{8}$/.test(row.profileHash)));
const sectJobs = profession.createDefaultFactionJobOpenings({ idPrefix: 'alchemy-sect', organizationType: 'sect', factionName: '百草丹宗', factionDescription: '专精灵植培育、丹药炼制与药理研究。', factionTier: 5 });
assert.ok(sectJobs.some(row => row.requiredSkillSubCategory === '药剂研发'));
assert.ok(sectJobs.some(row => row.requiredSkillSubCategory === '经营与管理'));
assert.ok(sectJobs.every(row => profession.validateFactionJobOpening(row).length === 0));
console.log('V20.31 faction profile, technique/course separation, legacy leadership migration and faction-linked hiring tests passed');
