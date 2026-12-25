import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const catalog = require('../.test-build/domain/professionDefinitionCatalog.js');
const {
  PROFESSION_DEFINITION_CATALOG_V1: definitions,
  LIFE_PROFESSION_GRADE_LABELS_V1: lifeLabels,
  CULTIVATION_PROFESSION_GRADE_LABELS_V1: cultivationLabels,
  validateProfessionDefinitionV1: validate,
  validateProfessionDefinitionCatalogV1: validateCatalog,
  validateProfessionDefinitionProposalV1: validateProposal,
  getProfessionCareerGradesV1: gradesFor,
  getProfessionDefinitionByIdV1: getById,
  isFemaleOnlyProfessionV1: isFemaleOnly,
  fingerprintProfessionDefinitionCatalogV1: fingerprint,
} = catalog;

assert.equal(definitions.length, 13);
assert.deepEqual(validateCatalog(definitions), []);
assert.equal(lifeLabels.length, 5);
assert.deepEqual(lifeLabels, ['初级', '中级', '高级', '专业级', '职业级']);
assert.equal(cultivationLabels.length, 12);
assert.deepEqual(gradesFor('life').map(row => row.tier), [1,2,3,4,5]);
assert.deepEqual(gradesFor('cultivation').map(row => row.tier), Array.from({length:12},(_,i)=>i+1));
assert.ok(definitions.every(row => row.lifecycle === 'template'));
assert.ok(definitions.every(row => validate(row).length === 0));
assert.ok(Object.isFrozen(definitions) && Object.isFrozen(definitions[0]) && Object.isFrozen(definitions[0].skillTree.nodes));

const life = getById('profession.life.legal-services');
const cultivation = getById('profession.cultivation.energy-array-designer');
assert.ok(life && cultivation);
assert.equal(life.careerTierCap, 5);
assert.equal(life.skillTree.nodes[0].skillCategory, 'life_profession');
assert.equal(life.skillTree.nodes[0].minimumSkillTier, 1);
assert.equal(cultivation.careerTierCap, 12);
assert.equal(cultivation.skillTree.nodes[0].skillCategory, 'cultivation_profession');
assert.equal(definitions.find(row => row.id === life.id).careerTierCap, 5,
  'life career grade cap remains distinct from the existing life_profession Ability skill rank cap');
assert.equal(fingerprint(), fingerprint([...definitions]));
assert.notEqual(fingerprint(), fingerprint([...definitions].reverse()));

const femaleAssistant = definitions.find(row => row.id === 'profession.life.female-personal-assistant');
assert.ok(femaleAssistant && isFemaleOnly(femaleAssistant));
assert.equal(femaleAssistant.entryRequirements.genderEligibility, 'female-only');
assert.equal(femaleAssistant.privateServicePolicy.targetCardinality, 'exactly-one-character');
assert.equal(femaleAssistant.privateServicePolicy.relationshipThresholdForResignationReview, 0);
assert.ok(femaleAssistant.lockedFields.includes('privateServicePolicy'),
  'AI must not silently change the private-service threshold or exactly-one-target policy');
const femaleReference = definitions.find(row => row.id === 'profession.life.female-erotic-reference');
assert.ok(femaleReference && femaleReference.templateClass === 'female-erotic-reference');
assert.ok(isFemaleOnly(femaleReference));
assert.equal(femaleReference.lifecycle, 'template', 'a reference template cannot activate an erotic mode');

const mutate = (source, patch) => structuredClone({ ...source, ...patch });
const invalidFemale = mutate(life, {
  displayName: '女性法律服务人员',
  definitionVersion: 2,
});
assert.ok(validate(invalidFemale).includes('PROFESSION_DEFINITION:FEMALE_LABEL_REQUIRES_FEMALE_ONLY'));

const badLifeGrade = mutate(life, { careerTierCap: 9, definitionVersion: 2 });
assert.ok(validate(badLifeGrade).includes('PROFESSION_DEFINITION:CAREER_TIER_CAP'));
const badCultivationGrade = mutate(cultivation, {
  careerGrades: cultivation.careerGrades.slice(0, 5),
  definitionVersion: 2,
});
assert.ok(validate(badCultivationGrade).includes('PROFESSION_DEFINITION:CAREER_GRADES'));

const lifeSkillCapMismatch = mutate(life, {
  skillTree: { nodes: [{ ...life.skillTree.nodes[0], minimumSkillTier: 10 }] },
  definitionVersion: 2,
});
assert.ok(validate(lifeSkillCapMismatch).includes('PROFESSION_DEFINITION:SKILL_TIER'),
  'life career 5-grade cap does not rewrite the existing life skill 9-rank boundary');

const wrongTrackSkill = mutate(life, {
  skillTree: { nodes: [{ ...life.skillTree.nodes[0], skillCategory: 'cultivation_profession' }] },
  definitionVersion: 2,
});
assert.ok(validate(wrongTrackSkill).includes('PROFESSION_DEFINITION:SKILL_CATEGORY_TRACK_MISMATCH'));

const unknownSubcategory = mutate(life, {
  skillTree: { nodes: [{ ...life.skillTree.nodes[0], skillSubCategory: '不存在的技能域' }] },
  definitionVersion: 2,
});
assert.ok(validate(unknownSubcategory).includes('PROFESSION_DEFINITION:SKILL_SUBCATEGORY'));

const cycle = mutate(life, {
  skillTree: { nodes: [
    { ...life.skillTree.nodes[0], nodeId: 'node-a', prerequisiteNodeIds: ['node-b'] },
    { ...life.skillTree.nodes[0], nodeId: 'node-b', prerequisiteNodeIds: ['node-a'] },
  ]},
  definitionVersion: 2,
});
assert.ok(validate(cycle).includes('PROFESSION_DEFINITION:SKILL_TREE_CYCLE'));

const unboundQualification = mutate(life, {
  entryRequirements: { ...life.entryRequirements, requiredQualificationIds: ['qualification.legal.license'] },
  definitionVersion: 2,
});
assert.ok(validate(unboundQualification).includes('PROFESSION_DEFINITION:ENTRY_QUALIFICATION_UNBOUND'));

const invalidSalary = mutate(life, {
  salaryPolicy: {kind:'fixed-range',currencyId:'world.credit',minimumAnnualSalary:100,referenceAnnualSalary:50,maximumAnnualSalary:200},
  definitionVersion: 2,
});
assert.ok(validate(invalidSalary).includes('PROFESSION_DEFINITION:SALARY_RANGE'));

const bannedContent = mutate(life, {description:'动物相关加工岗位。',definitionVersion:2});
assert.ok(validate(bannedContent).includes('PROFESSION_DEFINITION:GLOBAL_CONTENT_POLICY'));

const cookingTitle = mutate(life, {displayName:'厨师',definitionVersion:2});
assert.ok(validate(cookingTitle).includes('PROFESSION_DEFINITION:PROHIBITED_OCCUPATION_CONTENT'));
const cookingSkill = mutate(life, {
  skillTree:{nodes:[{...life.skillTree.nodes[0],skillSubCategory:'烹饪与营养'}]},
  definitionVersion:2,
});
assert.ok(validate(cookingSkill).includes('PROFESSION_DEFINITION:PROHIBITED_OCCUPATION_CONTENT'),
  'a prohibited occupation cannot be hidden inside a skill category reference');
const foodDescription = mutate(life,{description:'从事食品加工与食谱编写。',definitionVersion:2});
assert.ok(validate(foodDescription).includes('PROFESSION_DEFINITION:PROHIBITED_OCCUPATION_CONTENT'));

const aiPrivateServiceThreshold = structuredClone(femaleAssistant);
aiPrivateServiceThreshold.definitionVersion += 1;
aiPrivateServiceThreshold.lifecycle = 'proposed';
aiPrivateServiceThreshold.privateServicePolicy.relationshipThresholdForResignationReview = -50;
assert.ok(validateProposal({current:femaleAssistant,candidate:aiPrivateServiceThreshold,source:'ai'})
  .includes('PROFESSION_PROPOSAL:AI_LOCKED_FIELD:privateServicePolicy'));

const uniqueBase = mutate(life, {
  uniquenessPolicy: {
    scope:'protagonist-only',
    uniqueKey:'profession.unique.protagonist',
    uniqueAbilityDefinitionIds:['ability.unique.protagonist-core'],
  },
  skillTree: {nodes:[{...life.skillTree.nodes[0],abilityDefinitionId:'ability.unique.protagonist-core'}]},
  definitionVersion:2,
});
assert.deepEqual(validate(uniqueBase), []);
const uniqueDuplicate = mutate(cultivation, {
  uniquenessPolicy: {
    scope:'world-unique',
    uniqueKey:'profession.unique.protagonist',
    uniqueAbilityDefinitionIds:['ability.unique.protagonist-core'],
  },
  skillTree: {nodes:[{...cultivation.skillTree.nodes[0],abilityDefinitionId:'ability.unique.protagonist-core'}]},
  definitionVersion:2,
});
assert.ok(validateCatalog([uniqueBase, uniqueDuplicate]).some(row => row.startsWith('PROFESSION_CATALOG:DUPLICATE_UNIQUE_KEY')));
assert.ok(validateCatalog([uniqueBase, uniqueDuplicate]).some(row => row.startsWith('PROFESSION_CATALOG:DUPLICATE_UNIQUE_ABILITY')));

const current = femaleAssistant;
const aiDescriptionEdit = structuredClone(current);
aiDescriptionEdit.definitionVersion += 1;
aiDescriptionEdit.lifecycle = 'proposed';
aiDescriptionEdit.description = '提供日程协调、行政支持与工作流程管理服务。';
assert.deepEqual(validateProposal({current,candidate:aiDescriptionEdit,source:'ai'}), []);

const aiGenderEdit = structuredClone(aiDescriptionEdit);
aiGenderEdit.femaleOnly = false;
aiGenderEdit.entryRequirements.genderEligibility = 'any';
assert.ok(validateProposal({current,candidate:aiGenderEdit,source:'ai'}).some(row => row === 'PROFESSION_PROPOSAL:AI_LOCKED_FIELD:entryRequirements'));
assert.ok(validateProposal({current,candidate:aiGenderEdit,source:'ai'}).some(row => row === 'PROFESSION_PROPOSAL:AI_LOCKED_FIELD:femaleOnly'));

const aiUniqueEdit = structuredClone(aiDescriptionEdit);
aiUniqueEdit.uniquenessPolicy = {scope:'world-unique',uniqueKey:'profession.x',uniqueAbilityDefinitionIds:['ability.x']};
assert.ok(validateProposal({current,candidate:aiUniqueEdit,source:'ai'}).some(row => row === 'PROFESSION_PROPOSAL:AI_LOCKED_FIELD:uniquenessPolicy'));

const aiLockRemoval = structuredClone(aiDescriptionEdit);
aiLockRemoval.lockedFields = [];
assert.ok(validateProposal({current,candidate:aiLockRemoval,source:'ai'}).includes('PROFESSION_PROPOSAL:AI_CANNOT_CHANGE_LOCK_SET'));

const manualGenderEdit = structuredClone(aiGenderEdit);
manualGenderEdit.displayName = '生活行政助理';
manualGenderEdit.description = '提供行政支持与流程管理服务。';
manualGenderEdit.templateClass = 'standard';
manualGenderEdit.femaleOnly = false;
manualGenderEdit.entryRequirements.genderEligibility = 'any';
manualGenderEdit.lockedFields = ['careerTrack','careerTierCap','careerGrades','salaryPolicy'];
assert.deepEqual(validateProposal({current,candidate:manualGenderEdit,source:'manual'}), []);
assert.ok(validateProposal({current,candidate:{...manualGenderEdit,definitionVersion:1},source:'manual'}).includes('PROFESSION_PROPOSAL:VERSION_MUST_INCREMENT_BY_ONE'));

assert.notEqual(fingerprint(), '');
assert.equal(getById('profession.not-found'), null);
console.log('V467 PRE-09 Profession Definition/Career Catalog schema, policy, skill-tree and AI lock validation — PASS');
