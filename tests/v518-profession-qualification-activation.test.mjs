import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const catalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const professions=require('../.test-build/domain/professionDefinitionLibrary.js');
const rules=require('../.test-build/domain/professionQualificationRules.js');
const library=require('../.test-build/domain/professionQualificationLibrary.js');
const commands=require('../.test-build/domain/gameCommand.js');

const seed=catalog.getProfessionDefinitionByIdV1('profession.life.legal-services');
assert.ok(seed);
const professionId='profession.custom.v518-01';
const qualificationId='qualification.custom.v518-01';
const courseId='course.custom.v518-01';
const bookId='book.custom.v518-01';
const professionDraft={...structuredClone(seed),id:professionId,qualificationIds:[qualificationId],
  courseIds:[courseId],bookIds:[bookId],
  provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1}};
const professionCreated=professions.createProfessionDefinitionV1(
  professions.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition:professionDraft,source:'manual',createdAtWorldHours:1});
const professionActive=professions.activateProfessionDefinitionV1({state:professionCreated,
  definitionId:professionId,expectedVersion:1,actorCharacterId:'character.player.v518-01',activatedAtWorldHours:2});
const profession=professions.resolveCurrentProfessionDefinitionCatalogV1(professionActive)
  .find(row=>row.id===professionId);
assert.equal(profession.lifecycle,'active');
assert.equal(profession.definitionVersion,2);

const makeQualification=(id,patch={})=>({schemaVersion:1,definitionVersion:1,id,
  displayName:'法律服务专业资格',
  description:'证明持有人完成基础课程、专业实务研修和能力考核，具备相应专业服务知识。',
  lifecycle:'draft',professionDefinitionId:professionId,kind:'professional-license',minimumCareerTier:1,
  skillRequirements:[{skillCategory:'life_profession',skillSubCategory:'法律服务',minimumSkillTier:5,
    skillNodeId:profession.skillTree.nodes[0].nodeId}],
  prerequisiteQualificationIds:[],requiredCourseIds:[courseId],requiredBookIds:[bookId],
  minimumPracticeHours:120,
  assessmentPolicy:{allowedAssessmentKinds:['written-exam','portfolio-review'],minimumScore:80,minimumReviewerCount:2},
  issuerPolicy:{allowedIssuerKinds:['school','government'],authorizedIssuerIds:['school.legal.accredited'],
    requiresAccreditedIssuer:true},
  validityPolicy:{kind:'duration',durationWorldHours:8760},
  renewalPolicy:{allowed:true,minimumAssessmentScore:85,requiredCourseIds:[courseId]},
  provenance:{sourceKind:'player-authored',sourceId:id,createdUnderSchemaVersion:1},...patch});

let state=library.createProfessionQualificationDefinitionV1(
  library.createEmptyProfessionQualificationLibraryStateV1(),[profession],
  {definition:makeQualification(qualificationId),source:'manual',createdAtWorldHours:3});
assert.equal(state.records[0].definition.lifecycle,'draft');
assert.deepEqual(rules.validateProfessionQualificationDefinitionV1(state.records[0].definition,profession),[]);
assert.throws(()=>library.updateProfessionQualificationDefinitionV1({state,professions:[profession],
  qualificationId,expectedVersion:1,candidate:{...makeQualification(qualificationId),definitionVersion:2,lifecycle:'active'},
  source:'manual',updatedAtWorldHours:4}),/ACTIVATION_REQUIRES_EVIDENCE_GATE/);

const activated=library.activateProfessionQualificationDefinitionV1({state,professions:[profession],
  qualificationId,expectedVersion:1,actorCharacterId:'character.player.v518-01',activatedAtWorldHours:5});
assert.equal(activated.revision,2);
assert.equal(activated.records.length,2);
assert.equal(activated.records[0].definition.lifecycle,'draft');
assert.equal(activated.records[1].changeKind,'activate');
assert.equal(activated.records[1].definition.definitionVersion,2);
assert.equal(activated.records[1].definition.lifecycle,'active');
assert.deepEqual(activated.records[1].activationEvidence,{approvedByCharacterId:'character.player.v518-01',
  approvedAtWorldHours:5,sourceDefinitionVersion:1});
assert.equal(library.resolveCurrentProfessionQualificationCatalogV1(activated,[profession])[0].lifecycle,'active');
assert.deepEqual(library.validateProfessionQualificationLibraryStateV1(activated,[profession]),[]);
assert.throws(()=>library.activateProfessionQualificationDefinitionV1({state:activated,professions:[profession],
  qualificationId,expectedVersion:1,actorCharacterId:'character.player.v518-01',activatedAtWorldHours:6}),/VERSION_CONFLICT/);
assert.throws(()=>library.activateProfessionQualificationDefinitionV1({state,professions:[profession],
  qualificationId,expectedVersion:1,actorCharacterId:'bad id',activatedAtWorldHours:6}),/ACTIVATION_APPROVER_INVALID/);
assert.throws(()=>library.activateProfessionQualificationDefinitionV1({state,professions:[profession],
  qualificationId,expectedVersion:1,actorCharacterId:'character.player.v518-01',activatedAtWorldHours:-1}),/WORLD_HOUR_INVALID/);

const retired=library.retireProfessionQualificationDefinitionV1({state,professions:[profession],
  qualificationId,expectedVersion:1,retiredAtWorldHours:6});
assert.throws(()=>library.activateProfessionQualificationDefinitionV1({state:retired,professions:[profession],
  qualificationId,expectedVersion:2,actorCharacterId:'character.player.v518-01',activatedAtWorldHours:7}),
  /CANNOT_ACTIVATE_RETIRED/);

const inactiveProfession={...profession,lifecycle:'template'};
assert.throws(()=>library.activateProfessionQualificationDefinitionV1({state,professions:[inactiveProfession],
  qualificationId,expectedVersion:1,actorCharacterId:'character.player.v518-01',activatedAtWorldHours:7}),
  /PROFESSION_NOT_ACTIVE/);

const badEvidence=structuredClone(activated);
badEvidence.records[1].activationEvidence.approvedByCharacterId='bad id';
assert.ok(library.validateProfessionQualificationLibraryStateV1(badEvidence,[profession])
  .some(error=>error.includes('ACTIVATION_APPROVER_INVALID')));
const badContent=structuredClone(activated);
badContent.records[1].definition.displayName='approval must not mutate definition content';
assert.ok(library.validateProfessionQualificationLibraryStateV1(badContent,[profession])
  .some(error=>error.includes('ACTIVATION_MUTATES_CONTENT')));

const store=readFileSync(new URL('../stores/useWorldStore.ts',import.meta.url),'utf8');
const command=readFileSync(new URL('../domain/gameCommand.ts',import.meta.url),'utf8');
const panel=readFileSync(new URL('../components/ProfessionQualificationLibraryPanel.tsx',import.meta.url),'utf8');
assert.ok(store.includes('activateProfessionQualificationDefinition: async input =>'));
assert.ok(store.includes("'world.profession-qualification-library.activate'"));
assert.ok(store.includes('PROFESSION_QUALIFICATION_LIBRARY_ACTIVATION_APPROVER_NOT_PROTAGONIST'));
assert.ok(store.includes('PROFESSION_QUALIFICATION_LIBRARY_ACTIVATION_APPROVER_NOT_ALIVE'));
assert.ok(command.includes("'world.profession-qualification-library.activate'"));
assert.equal(commands.isGameCommandType('world.profession-qualification-library.activate'),true);
assert.ok(panel.includes('主角审批激活'));
assert.ok(panel.includes('activateDefinition({'));
assert.ok(panel.includes('actorCharacterId: protagonistId'));
console.log('V518-01 explicit Qualification Definition activation evidence, active Profession gate, append-only history and guarded UI/store wiring — PASS');
