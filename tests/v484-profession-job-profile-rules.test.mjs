import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const catalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const library=require('../.test-build/domain/professionDefinitionLibrary.js');
const rules=require('../.test-build/domain/professionJobProfileRules.js');

const seed=catalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
assert.ok(seed);
const professionId='profession.custom.v484-legal';
const profileId='job-profile.life.v484-senior-analyst';
const qualificationId='qualification.life.v484-license';
const courseId='course.life.v484-regulatory-practice';
const bookId='book.life.v484-reference';
const toolId='tool.life.v484-measuring-system';
const facilityId='facility.life.v484-consulting-office';
const node=seed.skillTree.nodes[0];
const professionDefinition={
  ...seed,id:professionId,definitionVersion:1,
  qualificationIds:[qualificationId],courseIds:[courseId],bookIds:[bookId],toolIds:[toolId],facilityIds:[facilityId],
  jobProfileIds:[profileId],
  provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1},
};
const professionState=library.createProfessionDefinitionV1(
  library.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition:professionDefinition,source:'manual',createdAtWorldHours:1},
);
const snapshot=library.resolveCurrentProfessionDefinitionCatalogV1(professionState).find(row=>row.id===professionId);
const definition={
  schemaVersion:1,definitionVersion:1,id:profileId,displayName:'高级法律服务岗位标准',
  description:'负责复杂法律服务案件的专业分析、研究和合规审查。',
  lifecycle:'draft',professionDefinitionId:professionId,professionDefinitionVersion:1,careerTrack:'life',
  minimumCareerGrade:3,
  skillRequirements:[{skillNodeId:node.nodeId,minimumSkillTier:node.minimumSkillTier,required:true}],
  requiredQualificationIds:[qualificationId],requiredCourseIds:[courseId],requiredBookIds:[bookId],
  requiredToolIds:[toolId],requiredFacilityIds:[facilityId],
  responsibilities:['分析法律服务需求','维护专业合规记录'],tags:['法律服务','高级岗位'],
  lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','minimumCareerGrade',
    'skillRequirements','requiredQualificationIds','requiredCourseIds','requiredBookIds','requiredToolIds','requiredFacilityIds'],
  provenance:{sourceKind:'player-authored',sourceId:profileId,catalogVersion:1},
};
assert.deepEqual(rules.validateProfessionJobProfileDefinitionV1(definition,snapshot),[]);
assert.doesNotThrow(()=>rules.assertProfessionJobProfileDraftOnlyV1(definition));
assert.ok(rules.validateProfessionJobProfileDefinitionV1({...definition,id:'job-profile.life.unregistered'},snapshot)
  .includes('PROFESSION_JOB_PROFILE:NOT_LINKED_FROM_PROFESSION'));
assert.ok(rules.validateProfessionJobProfileDefinitionV1({...definition,professionDefinitionVersion:2},snapshot)
  .includes('PROFESSION_JOB_PROFILE:PROFESSION_VERSION_BINDING'));
assert.ok(rules.validateProfessionJobProfileDefinitionV1({...definition,careerTrack:'cultivation'},snapshot)
  .includes('PROFESSION_JOB_PROFILE:CAREER_TRACK_MISMATCH'));
assert.ok(rules.validateProfessionJobProfileDefinitionV1({...definition,minimumCareerGrade:6},snapshot)
  .includes('PROFESSION_JOB_PROFILE:MINIMUM_CAREER_GRADE'));
assert.ok(rules.validateProfessionJobProfileDefinitionV1({...definition,skillRequirements:[{skillNodeId:'skill.node.unknown',minimumSkillTier:1,required:true}]},snapshot)
  .includes('PROFESSION_JOB_PROFILE:SKILL_NODE_NOT_IN_PROFESSION_TREE'));
assert.ok(rules.validateProfessionJobProfileDefinitionV1({...definition,requiredBookIds:['book.unregistered']},snapshot)
  .includes('PROFESSION_JOB_PROFILE:BOOK_NOT_LINKED'));
assert.ok(rules.validateProfessionJobProfileDefinitionV1({...definition,description:'动物饲养岗位说明。'},snapshot).length>0);
assert.equal(rules.resolveProfessionDefinitionSnapshotForJobProfileV1(
  library.createEmptyProfessionDefinitionLibraryStateV1(),professionId,2),null);
assert.ok(rules.resolveProfessionDefinitionSnapshotForJobProfileV1(
  library.createEmptyProfessionDefinitionLibraryStateV1(),seed.id,1));
const aiCandidate={...definition,definitionVersion:2,displayName:'更新后的岗位名称'};
assert.deepEqual(rules.validateProfessionJobProfileAiProposalV1({current:definition,candidate:aiCandidate}),[]);
assert.ok(rules.validateProfessionJobProfileAiProposalV1({current:definition,candidate:{...aiCandidate,minimumCareerGrade:4}})
  .includes('PROFESSION_JOB_PROFILE_AI:LOCKED_FIELD:minimumCareerGrade'));
assert.throws(()=>rules.assertProfessionJobProfileDraftOnlyV1({...definition,lifecycle:'active'}),
  /ACTIVATION_REQUIRES_FACTION_JOB_OPENING_BINDING_GATE/);
console.log('V484 Profession Job Profile schema, exact Profession snapshot, career/skill separation, registered resources, content policy and AI locks — PASS');
