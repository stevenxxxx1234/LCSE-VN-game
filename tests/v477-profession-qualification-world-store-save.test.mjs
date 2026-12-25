import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import Module from 'node:module';

const require = createRequire(import.meta.url);
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === './saveBundlePreflight') return { preflightAndMigrateSaveOwnership: data => data };
  if (request === './lcse/persistence') return {
    normalizeLcseRuntimeSnapshot: value => value,
    validateLcseRuntimeSnapshot: () => ({ valid: true }),
  };
  if (request === './worldTickRuntime') return { validateWorldTickRuntimeState: () => ({ valid: true }) };
  return originalLoad.call(this, request, parent, isMain);
};

try {
  const contract=require('../.test-build/domain/saveBundleContract.js');
  const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
  const professionLibrary=require('../.test-build/domain/professionDefinitionLibrary.js');
  const qualificationRules=require('../.test-build/domain/professionQualificationRules.js');
  const qualificationLibrary=require('../.test-build/domain/professionQualificationLibrary.js');

  const now=240;
  const qualificationId='qualification.life.v477.legal-license';
  const courseId='course.life.v477.legal-foundation';
  const bookId='book.life.v477.legal-practice';
  const seed=professionCatalog.getProfessionDefinitionByIdV1('profession.life.legal-services');
  assert.ok(seed);
  const candidateProfession={
    ...seed,
    definitionVersion:seed.definitionVersion+1,
    qualificationIds:[qualificationId],
    courseIds:[courseId],
    bookIds:[bookId],
  };
  const professionState=professionLibrary.updateProfessionDefinitionV1({
    state:professionLibrary.createEmptyProfessionDefinitionLibraryStateV1(),
    definitionId:seed.id,
    expectedVersion:seed.definitionVersion,
    candidate:candidateProfession,
    source:'manual',
    updatedAtWorldHours:now,
  });
  const professions=professionLibrary.resolveCurrentProfessionDefinitionCatalogV1(
    professionState,{includeRetired:true},
  );
  const profession=professions.find(row=>row.id===seed.id);
  assert.ok(profession);
  assert.ok(profession.qualificationIds.includes(qualificationId));

  const qualification={
    schemaVersion:1,definitionVersion:1,id:qualificationId,
    displayName:'法律服务专业资格',
    description:'证明持有人完成基础课程、专业实务研修和能力考核，具备相应专业服务知识。',
    lifecycle:'draft',professionDefinitionId:profession.id,kind:'professional-license',
    minimumCareerTier:1,
    skillRequirements:[{
      skillCategory:'life_profession',skillSubCategory:'法律服务',
      minimumSkillTier:5,skillNodeId:profession.skillTree.nodes[0].nodeId,
    }],
    prerequisiteQualificationIds:[],
    requiredCourseIds:[courseId],requiredBookIds:[bookId],
    minimumPracticeHours:120,
    assessmentPolicy:{allowedAssessmentKinds:['written-exam'],minimumScore:80,minimumReviewerCount:2},
    issuerPolicy:{allowedIssuerKinds:['school'],authorizedIssuerIds:['school.legal'],requiresAccreditedIssuer:true},
    validityPolicy:{kind:'duration',durationWorldHours:8760},
    renewalPolicy:{allowed:true,minimumAssessmentScore:85,requiredCourseIds:[courseId]},
    provenance:{sourceKind:'player-authored',sourceId:qualificationId,createdUnderSchemaVersion:1},
  };
  assert.deepEqual(qualificationRules.validateProfessionQualificationDefinitionV1(qualification,profession),[]);
  const qualificationState=qualificationLibrary.createProfessionQualificationDefinitionV1(
    qualificationLibrary.createEmptyProfessionQualificationLibraryStateV1(),
    professions,
    {definition:qualification,source:'manual',createdAtWorldHours:now},
  );
  assert.deepEqual(qualificationLibrary.validateProfessionQualificationLibraryStateV1(qualificationState,professions),[]);
  assert.equal(qualificationState.revision,1);

  const makeWorld=patch=>JSON.stringify({
    state:{
      worldEvents:[],countries:[],cultivationSystemMap:{},
      professionDefinitionLibrary:professionState,
      ...(patch||{}),
    },
    version:0,
  });
  const makeBundle=worldPatch=>contract.createSaveBundle({
    data:{
      visualNovelWorldState_v2:makeWorld(worldPatch),
      visualNovelGameState_v9:JSON.stringify({
        state:{storyHistory:[],gameTimeInHours:now,worldVersion:3},version:1,
      }),
    },
    gameSchemaVersion:contract.CURRENT_GAME_SCHEMA_VERSION,
    createdAt:'2026-12-26T00:00:00.000Z',
  });

  const validBundle=makeBundle({professionQualificationLibrary:qualificationState});
  const valid=contract.validateSaveBundle(validBundle);
  assert.equal(valid.ok,true,valid.error||'qualification and profession libraries validate together');
  const replacement=contract.createSaveReplacementData(valid.bundle);
  const restoredWorld=JSON.parse(replacement.visualNovelWorldState_v2);
  assert.deepEqual(restoredWorld.state.professionQualificationLibrary,qualificationState);
  assert.deepEqual(qualificationLibrary.validateProfessionQualificationLibraryStateV1(
    restoredWorld.state.professionQualificationLibrary,professions,
  ),[]);

  const emptyState=qualificationLibrary.createEmptyProfessionQualificationLibraryStateV1();
  assert.equal(contract.validateSaveBundle(makeBundle({professionQualificationLibrary:emptyState})).ok,true);
  const legacyBundle=contract.createSaveBundle({
    data:{
      visualNovelWorldState_v2:JSON.stringify({
        state:{worldEvents:[],countries:[],cultivationSystemMap:{}},version:0,
      }),
      visualNovelGameState_v9:JSON.stringify({
        state:{storyHistory:[],gameTimeInHours:now,worldVersion:3},version:1,
      }),
    },
    gameSchemaVersion:contract.CURRENT_GAME_SCHEMA_VERSION,
    createdAt:'2026-12-26T00:00:00.000Z',
  });
  assert.equal(contract.validateSaveBundle(legacyBundle).ok,true,
    'legacy world saves without either profession library remain valid');
  assert.equal(JSON.parse(contract.createSaveReplacementData(legacyBundle)
    .visualNovelWorldState_v2).state.professionQualificationLibrary,undefined);

  assert.throws(()=>makeBundle({professionQualificationLibrary:null}),/professionQualificationLibrary/);
  assert.throws(()=>makeBundle({professionQualificationLibrary:[]}),/professionQualificationLibrary|职业资格定义库存档无效/);
  const corrupt=structuredClone(qualificationState);
  corrupt.records[0].recordId=qualificationId+'@2';
  assert.throws(()=>makeBundle({professionQualificationLibrary:corrupt}),/professionQualificationLibrary|职业资格定义库存档无效/);

  const detachedProfession={
    ...profession,
    definitionVersion:profession.definitionVersion+1,
    qualificationIds:[],courseIds:[],bookIds:[],
  };
  const detachedProfessionState=professionLibrary.updateProfessionDefinitionV1({
    state:professionState,definitionId:profession.id,
    expectedVersion:profession.definitionVersion,candidate:detachedProfession,
    source:'manual',updatedAtWorldHours:now+1,
  });
  const detachedProfessions=professionLibrary.resolveCurrentProfessionDefinitionCatalogV1(
    detachedProfessionState,{includeRetired:true},
  );
  const detachedErrors=qualificationLibrary.validateProfessionQualificationLibraryStateV1(
    qualificationState,detachedProfessions,
  );
  assert.ok(detachedErrors.some(error=>error.includes('NOT_LINKED_FROM_PROFESSION')
    || error.includes('COURSE_NOT_LINKED') || error.includes('BOOK_NOT_LINKED')));
  assert.throws(()=>makeBundle({
    professionDefinitionLibrary:detachedProfessionState,
    professionQualificationLibrary:qualificationState,
  }),/professionQualificationLibrary|职业资格定义库存档无效/);

  const store=readFileSync(new URL('../stores/useWorldStore.ts',import.meta.url),'utf8');
  const commands=readFileSync(new URL('../domain/gameCommand.ts',import.meta.url),'utf8');
  for(const method of [
    'professionQualificationLibrary: createEmptyProfessionQualificationLibraryStateV1()',
    'createProfessionQualificationDefinition:', 'createProfessionQualificationDefinitionsBulk:',
    'updateProfessionQualificationDefinition:', 'duplicateProfessionQualificationDefinition:',
    'retireProfessionQualificationDefinition:',
  ]) assert.ok(store.includes(method),method);
  for(const command of [
    'world.profession-qualification-library.create','world.profession-qualification-library.bulk-create',
    'world.profession-qualification-library.update','world.profession-qualification-library.duplicate',
    'world.profession-qualification-library.retire',
  ]) {
    assert.ok(store.includes(command),command);
    assert.ok(commands.includes("'" + command + "'"),command);
  }
  assert.ok(store.includes('commitProfessionQualificationLibraryMutation'));
  assert.ok(store.includes('PROFESSION_QUALIFICATION_LIBRARY_REVISION_CONFLICT'));
  assert.ok(store.includes('PROFESSION_QUALIFICATION_LIBRARY_READBACK_MISMATCH'));
  assert.ok(store.includes('assertProfessionQualificationLibraryCompatible'),
    'profession-definition mutations must preserve qualification links');

  const saveSource=readFileSync(new URL('../domain/saveBundleContract.ts',import.meta.url),'utf8');
  assert.ok(saveSource.includes("optionalShape('professionQualificationLibrary'"));
  assert.ok(saveSource.includes('validateProfessionQualificationLibraryStateV1'));
  console.log('V477 qualification library WorldStore authority, cross-library reference guard and SaveBundle/legacy compatibility — PASS');
} finally {
  Module._load=originalLoad;
}
