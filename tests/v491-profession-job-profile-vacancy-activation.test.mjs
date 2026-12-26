import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const catalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const profession=require('../.test-build/domain/professionDefinitionLibrary.js');
const profile=require('../.test-build/domain/professionJobProfileLibrary.js');
const binding=require('../.test-build/domain/professionJobProfileVacancyBinding.js');
const seed=catalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
assert.ok(seed);
const professionId='profession.custom.v491-activation',profileId='job-profile.life.v491-activation';
const openingId='opening.life.v491-activation',factionId='faction.v491-activation';
const professionDefinition={...seed,id:professionId,definitionVersion:1,jobProfileIds:[profileId],
 provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1}};
const professionState=profession.createProfessionDefinitionV1(profession.createEmptyProfessionDefinitionLibraryStateV1(),
 {definition:professionDefinition,source:'manual',createdAtWorldHours:1});
const definition={schemaVersion:1,definitionVersion:1,id:profileId,displayName:'专业岗位标准',
 description:'定义该岗位的专业能力、资格与学习资源门槛。',lifecycle:'draft',
 professionDefinitionId:professionId,professionDefinitionVersion:1,careerTrack:'life',minimumCareerGrade:2,
 skillRequirements:[],requiredQualificationIds:[],requiredCourseIds:[],requiredBookIds:[],requiredToolIds:[],requiredFacilityIds:[],
 responsibilities:['履行专业岗位职责'],tags:['岗位标准'],
 lockedFields:['professionDefinitionId','professionDefinitionVersion','careerTrack','minimumCareerGrade','skillRequirements',
  'requiredQualificationIds','requiredCourseIds','requiredBookIds','requiredToolIds','requiredFacilityIds'],
 provenance:{sourceKind:'player-authored',sourceId:profileId,catalogVersion:1}};
const draft=profile.createProfessionJobProfileDefinitionV1(profile.createEmptyProfessionJobProfileLibraryStateV1(),professionState,
 {definition,source:'manual',createdAtWorldHours:2});
const opening={id:openingId,title:'高级法律服务岗位',description:'专业法律服务与合规审查。',
 requiredSkillCategory:'life_profession',requiredSkillSubCategory:'法律服务',minimumSkillTier:2,positionTier:2,
 annualSalary:90000,openingsRemaining:2,active:true,professionJobProfileId:profileId,professionJobProfileVersion:1};
const before=binding.inspectProfessionJobProfileVacancyBindingV1({opening,professionJobProfileLibrary:draft,professionDefinitionLibrary:professionState});
assert.equal(before.status,'RESOLVED');assert.equal(before.gate,'BLOCKED');
const openingSnapshotFingerprint=profile.fingerprintProfessionJobOpeningSnapshotV1(opening);
const input={profileId,expectedVersion:1,factionId,openingId,opening,openingSnapshotFingerprint,
 activatedByCharacterId:'system',activatedAtWorldHours:3};
const active=profile.activateProfessionJobProfileForVacancyV1(draft,professionState,input);
assert.equal(active.revision,draft.revision+1);
const record=active.records.find(row=>row.definition.id===profileId&&row.definition.definitionVersion===2);
assert.ok(record);assert.equal(record.changeKind,'activate');
assert.deepEqual(record.activationEvidence,{factionId,openingId,profileId,sourceProfileVersion:1,activatedProfileVersion:2,
 vacancyProfileId:profileId,vacancyProfileVersion:1,openingSnapshotFingerprint,
 activatedByCharacterId:'system',activatedAtWorldHours:3});
assert.deepEqual(profile.validateProfessionJobProfileLibraryStateV1(active,professionState),[]);
const after=binding.inspectProfessionJobProfileVacancyBindingV1({opening:{...opening,professionJobProfileVersion:2},
 professionJobProfileLibrary:active,professionDefinitionLibrary:professionState});
assert.equal(after.status,'RESOLVED');assert.equal(after.gate,'SATISFIED');assert.equal(after.profileLifecycle,'active');
assert.equal(after.profileVersion,2);
assert.equal(opening.annualSalary,90000);assert.equal(opening.openingsRemaining,2);assert.equal(opening.positionTier,2);
assert.throws(()=>profile.updateProfessionJobProfileDefinitionV1({state:draft,professions:professionState,profileId,
 expectedVersion:1,candidate:{...definition,definitionVersion:2,lifecycle:'active'},source:'manual',updatedAtWorldHours:4}),
 /LIFECYCLE_CHANGE_REQUIRES_EXPLICIT_TRANSITION/);
assert.throws(()=>profile.updateProfessionJobProfileDefinitionV1({state:active,professions:professionState,profileId,
 expectedVersion:2,candidate:{...record.definition,definitionVersion:3,displayName:'绕过激活路径'},
 source:'manual',updatedAtWorldHours:5}),/ACTIVE_PROFILE_IMMUTABLE/);
assert.throws(()=>profile.activateProfessionJobProfileForVacancyV1(draft,professionState,{...input,expectedVersion:2}),/VERSION_CONFLICT/);
assert.throws(()=>profile.activateProfessionJobProfileForVacancyV1(draft,professionState,{...input,openingSnapshotFingerprint:'deadbeef'}),
 /VACANCY_SNAPSHOT_FINGERPRINT_MISMATCH/);
assert.throws(()=>profile.activateProfessionJobProfileForVacancyV1(draft,professionState,{...input,opening:{...opening,professionJobProfileId:'job-profile.other'}}),
 /VACANCY_EXACT_PROFILE_BINDING_REQUIRED/);
assert.throws(()=>profile.activateProfessionJobProfileForVacancyV1(draft,professionState,{...input,opening:{...opening,active:false}}),
 /VACANCY_NOT_ACTIVE/);
assert.throws(()=>profile.activateProfessionJobProfileForVacancyV1(draft,professionState,{...input,opening:{...opening,openingsRemaining:0}}),
 /VACANCY_NO_REMAINING_CAPACITY/);
assert.throws(()=>profile.activateProfessionJobProfileForVacancyV1(draft,professionState,{...input,opening:{...opening,requiredSkillCategory:'cultivation_profession'}}),
 /VACANCY_CAREER_TRACK_MISMATCH/);
const forged={...active,records:active.records.map(row=>row.changeKind==='activate'
 ?{...row,activationEvidence:{...row.activationEvidence,vacancyProfileVersion:99}}:row)};
assert.ok(profile.validateProfessionJobProfileLibraryStateV1(forged,professionState)
 .includes('PROFESSION_JOB_PROFILE_LIBRARY:ACTIVATION_EVIDENCE'));
const changedProfession=profession.updateProfessionDefinitionV1({state:professionState,definitionId:professionId,expectedVersion:1,
 candidate:{...professionDefinition,definitionVersion:2,description:'新版本职业定义。'},source:'manual',updatedAtWorldHours:6});
assert.throws(()=>profile.activateProfessionJobProfileForVacancyV1(draft,changedProfession,{...input,activatedAtWorldHours:7}),
 /PROFESSION_SNAPSHOT_NOT_CURRENT/);
console.log('V491 append-only activation evidence, exact vacancy binding gate and active-profile immutability — PASS');
