import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const uniqueness = require('../.test-build/domain/professionUniquenessRules.js');
const evaluator = require('../.test-build/domain/professionJobProfileCandidateEligibility.js');
const catalog = require('../.test-build/domain/professionDefinitionCatalog.js');
const definitionLibrary = require('../.test-build/domain/professionDefinitionLibrary.js');
const profileLibrary = require('../.test-build/domain/professionJobProfileLibrary.js');
const { SkillType } = require('../.test-build/types.js');

const seed = catalog.PROFESSION_DEFINITION_CATALOG_V1.find(row => row.id === 'profession.life.legal-services');
assert.ok(seed, 'profession seed fixture exists');
const node = seed.skillTree.nodes.find(row => row.skillCategory === 'life_profession' && row.minimumSkillTier <= 8);
assert.ok(node, 'profession seed has a materialized career skill node');

const protagonistId = 'char_v532_protagonist0001';
const applicantId = 'char_v532_applicant0001';

function makeDefinition(scope, suffix) {
  const id = 'profession.unique.' + suffix;
  const abilityId = 'ability.unique.' + suffix;
  const profileId = 'job-profile.unique.' + suffix;
  const definition = {
    ...structuredClone(seed), id, displayName: '唯一职业 ' + suffix,
    definitionVersion: 1, lifecycle: 'template', jobProfileIds: [profileId],
    uniquenessPolicy: { scope, uniqueKey: 'unique.profession.' + suffix, uniqueAbilityDefinitionIds: [abilityId] },
    skillTree: { ...structuredClone(seed.skillTree), nodes: seed.skillTree.nodes.map(row =>
      row.nodeId === node.nodeId ? { ...row, abilityDefinitionId: abilityId } : { ...row }) },
    provenance: { sourceKind: 'player-authored', sourceId: id, createdUnderCatalogVersion: 1 },
  };
  const definitions = definitionLibrary.createProfessionDefinitionV1(
    definitionLibrary.createEmptyProfessionDefinitionLibraryStateV1(),
    { definition, source: 'manual', createdAtWorldHours: 1 },
  );
  return { id, abilityId, profileId, definition, definitions };
}

function makeProfile(definitionSet, openingId) {
  const { definition, profileId } = definitionSet;
  const profileDefinition = {
    schemaVersion: 1, definitionVersion: 1, id: profileId,
    displayName: definition.displayName + '岗位', description: '绑定唯一职业身份与能力。',
    lifecycle: 'draft', professionDefinitionId: definition.id, professionDefinitionVersion: 1,
    careerTrack: 'life', minimumCareerGrade: 1,
    skillRequirements: [{ skillNodeId: node.nodeId, minimumSkillTier: Math.max(2, node.minimumSkillTier), required: true }],
    requiredQualificationIds: [], requiredCourseIds: [], requiredBookIds: [], requiredToolIds: [], requiredFacilityIds: [],
    responsibilities: ['执行唯一职业岗位职责'], tags: ['唯一职业'],
    lockedFields: ['professionDefinitionId', 'professionDefinitionVersion', 'careerTrack', 'minimumCareerGrade', 'skillRequirements',
      'requiredQualificationIds', 'requiredCourseIds', 'requiredBookIds', 'requiredToolIds', 'requiredFacilityIds'],
    provenance: { sourceKind: 'player-authored', sourceId: profileId, catalogVersion: 1 },
  };
  const draft = profileLibrary.createProfessionJobProfileDefinitionV1(
    profileLibrary.createEmptyProfessionJobProfileLibraryStateV1(), definitionSet.definitions,
    { definition: profileDefinition, source: 'manual', createdAtWorldHours: 2 },
  );
  const opening0 = {
    id: openingId, title: definition.displayName + '岗位', description: '唯一职业岗位。',
    requiredSkillCategory: node.skillCategory, requiredSkillSubCategory: node.skillSubCategory,
    minimumSkillTier: 1, positionTier: 1, annualSalary: 10000, openingsRemaining: 1, active: true,
    professionJobProfileId: profileId, professionJobProfileVersion: 1,
  };
  const activated = profileLibrary.activateProfessionJobProfileForVacancyV1(draft, definitionSet.definitions, {
    profileId, expectedVersion: 1, factionId: 'faction.v532', openingId, opening: opening0,
    openingSnapshotFingerprint: profileLibrary.fingerprintProfessionJobOpeningSnapshotV1(opening0),
    activatedByCharacterId: protagonistId, activatedAtWorldHours: 3,
  });
  return { profiles: activated, opening: { ...opening0, professionJobProfileVersion: 2 } };
}

const skillNodeById = new Map(seed.skillTree.nodes.map(row => [row.nodeId, row]));
function requiredSkillNodeIds(nodeId, result = new Set()) {
  if (result.has(nodeId)) return result;
  const requiredNode = skillNodeById.get(nodeId);
  if (!requiredNode) throw new Error('V532 fixture references a missing skill node: ' + nodeId);
  result.add(nodeId);
  for (const prerequisiteId of requiredNode.prerequisiteNodeIds || []) {
    requiredSkillNodeIds(prerequisiteId, result);
  }
  return result;
}
const prerequisiteNodeIds = [...requiredSkillNodeIds(node.nodeId)];
function character(id, name, abilityId) {
  return {
    characterId: id, name, gender: '女性', lifeStatus: 'alive',
    skills: prerequisiteNodeIds.map(nodeId => {
      const skillNode = skillNodeById.get(nodeId);
      return {
        id: nodeId === node.nodeId ? abilityId : (skillNode.abilityDefinitionId || 'ability.v532.prerequisite.' + nodeId),
        name: nodeId === node.nodeId ? '唯一能力' : '职业前置能力',
        tier: Math.max(3, skillNode.minimumSkillTier + 1),
        type: skillNode.skillCategory === 'life_profession' ? SkillType.LIFE : SkillType.CULTIVATION,
        category: skillNode.skillCategory,
        subCategory: skillNode.skillSubCategory,
      };
    }),
    professions: [], professionCareerProgressions: [], combatStats: { cultivationLevel: { tier: 1 } },
  };
}

const worldUnique = makeDefinition('world-unique', 'world');
const worldProfile = makeProfile(worldUnique, 'opening.v532.world');
const applicant = character(applicantId, '申请者', worldUnique.abilityId);
const protagonist = character(protagonistId, '主角', 'ability.other.v532');
const worldRun = (allCharacters = [applicant, protagonist]) => evaluator.inspectProfessionJobProfileCandidateEligibilityV1({
  character: applicant, opening: worldProfile.opening, professionJobProfileLibrary: worldProfile.profiles,
  professionDefinitionLibrary: worldUnique.definitions, allCharacters, protagonistCharacterId: protagonistId, nowWorldHours: 3,
});
const worldUniqueEligibility = worldRun();
assert.equal(worldUniqueEligibility.status, 'ELIGIBLE',
  'a world-unique profession is available while this applicant is its only current owner: ' + JSON.stringify(worldUniqueEligibility));
const duplicateAbilityOwner = character('char_v532_othernpc0001', '另一 NPC', worldUnique.abilityId);
assert.equal(worldRun([applicant, protagonist, duplicateAbilityOwner]).status, 'BLOCKED',
  'another character holding the unique ability blocks a second profession owner');
const duplicateProfessionOwner = {
  ...character('char_v532_otherjob0001', '另一职业者', 'ability.other.v532'),
  professions: [{ id: 'contract.v532', name: worldUnique.definition.displayName,
    professionDefinitionId: worldUnique.id, professionDefinitionVersion: 1 }],
};
assert.equal(worldRun([applicant, protagonist, duplicateProfessionOwner]).status, 'BLOCKED',
  'a pinned profession contract also reserves the world-unique profession identity');
const duplicateCareerOwner = {
  ...character('char_v532_othercareer0001', '另一职业者', 'ability.other.v532'),
  professionCareerProgressions: [{ professionDefinitionId: worldUnique.id, professionDefinitionVersion: 1 }],
};
assert.equal(worldRun([applicant, protagonist, duplicateCareerOwner]).status, 'BLOCKED',
  'career history remains an ownership fact after the employment contract changes');

const protagonistOnly = makeDefinition('protagonist-only', 'hero');
const protagonistProfile = makeProfile(protagonistOnly, 'opening.v532.hero');
const npcApplicant = character(applicantId, 'NPC 申请者', protagonistOnly.abilityId);
const hero = character(protagonistId, '主角', protagonistOnly.abilityId);
const protagonistOnlyRun = (candidate, rows) => evaluator.inspectProfessionJobProfileCandidateEligibilityV1({
  character: candidate, opening: protagonistProfile.opening, professionJobProfileLibrary: protagonistProfile.profiles,
  professionDefinitionLibrary: protagonistOnly.definitions, allCharacters: rows,
  protagonistCharacterId: protagonistId, nowWorldHours: 3,
});
assert.equal(protagonistOnlyRun(npcApplicant, [npcApplicant, protagonist]).status, 'BLOCKED',
  'protagonist-only professions cannot be acquired by NPCs');
assert.ok(protagonistOnlyRun(npcApplicant, [npcApplicant, protagonist]).reasons.includes('PROFESSION_UNIQUENESS_PROTAGONIST_ONLY'));
assert.equal(protagonistOnlyRun(hero, [hero]).status, 'ELIGIBLE',
  'the protagonist may own the protagonist-only profession when no conflicting owner exists');

const unboundUnique = evaluator.inspectProfessionJobProfileCandidateEligibilityV1({
  character: applicant,
  opening: { id: 'opening.v532.unbound', title: worldUnique.definition.displayName, description: 'legacy opening',
    requiredSkillCategory: node.skillCategory, requiredSkillSubCategory: node.skillSubCategory,
    minimumSkillTier: 1, positionTier: 1, annualSalary: 10000, openingsRemaining: 1, active: true },
  professionDefinitionLibrary: worldUnique.definitions,
});
assert.equal(unboundUnique.status, 'BLOCKED', 'a legacy unbound vacancy cannot bypass a same-name unique profession definition');
assert.ok(unboundUnique.reasons.includes('UNIQUE_PROFESSION_REQUIRES_PINNED_JOB_PROFILE'));
assert.equal(evaluator.inspectProfessionJobProfileCandidateEligibilityV1({
  character: applicant,
  opening: { id: 'opening.v532.ordinary', title: '普通岗位', description: 'legacy opening',
    requiredSkillCategory: node.skillCategory, requiredSkillSubCategory: node.skillSubCategory,
    minimumSkillTier: 1, positionTier: 1, annualSalary: 10000, openingsRemaining: 1, active: true },
  professionDefinitionLibrary: worldUnique.definitions,
}).status, 'NOT_REQUIRED', 'ordinary legacy openings keep their existing path');
const generatedLegacyUnique = evaluator.inspectProfessionJobProfileCandidateEligibilityV1({
  character: applicant,
  opening: { id: 'opening.v532.generated-legacy', title: '普通岗位', description: 'generated legacy opening',
    requiredSkillCategory: node.skillCategory, requiredSkillSubCategory: node.skillSubCategory,
    minimumSkillTier: 1, positionTier: 1, annualSalary: 10000, openingsRemaining: 1, active: true,
    source: 'generated_profile', profileHash: 'profile-hash-v532' },
  professionDefinitionLibrary: worldUnique.definitions,
});
assert.equal(generatedLegacyUnique.status, 'UNKNOWN',
  'generated legacy vacancies with only a shared skill-category match need an exact pinned profession identity');
assert.ok(generatedLegacyUnique.reasons.includes('UNIQUE_PROFESSION_GENERATED_OPENING_REQUIRES_PINNED_JOB_PROFILE'));

assert.equal(uniqueness.inspectProfessionUniquenessForCandidateV1({
  definition: worldUnique.definition, candidateCharacterId: applicantId, protagonistCharacterId: protagonistId,
  allCharacters: [applicant, protagonist],
}).status, 'ELIGIBLE');
assert.equal(uniqueness.inspectProfessionUniquenessForCandidateV1({
  definition: worldUnique.definition, candidateCharacterId: applicantId, protagonistCharacterId: protagonistId,
  allCharacters: [applicant, protagonist, duplicateAbilityOwner],
}).status, 'BLOCKED');
assert.equal(uniqueness.inspectProfessionUniquenessForCandidateV1({
  definition: worldUnique.definition, candidateCharacterId: applicantId,
}).status, 'UNKNOWN', 'missing world identity must fail closed');
assert.equal(uniqueness.validateProfessionUniquenessAcrossWorldV1({
  definitions: [worldUnique.definition], characters: [applicant, protagonist], protagonistCharacterId: protagonistId,
}).ok, true);
assert.equal(uniqueness.validateProfessionUniquenessAcrossWorldV1({
  definitions: [worldUnique.definition], characters: [applicant, protagonist, duplicateAbilityOwner], protagonistCharacterId: protagonistId,
}).ok, false, 'global invariant detects duplicate ability ownership');
assert.equal(uniqueness.validateProfessionUniquenessAcrossWorldV1({
  definitions: [protagonistOnly.definition], characters: [npcApplicant, protagonist], protagonistCharacterId: protagonistId,
}).ok, false, 'global invariant rejects a non-protagonist owner');

const npcRulesSource = readFileSync('domain/npcJobSearchRules.ts', 'utf8');
const npcServiceSource = readFileSync('services/npcJobSearchService.ts', 'utf8');
const hireServiceSource = readFileSync('services/professionalService.ts', 'utf8');
assert.ok(npcRulesSource.includes('allCharacters: input.characters'));
assert.ok(npcRulesSource.includes('protagonistCharacterId: input.protagonistCharacterId'));
assert.ok(npcServiceSource.includes('protagonistCharacterId: characterState.protagonistId'));
assert.ok(hireServiceSource.includes('allCharacters: characters'));
assert.ok(hireServiceSource.includes('protagonistCharacterId: characterState.protagonistId'));

console.log('PRE-09/V532-01 profession uniqueness candidate gate: PASS');
