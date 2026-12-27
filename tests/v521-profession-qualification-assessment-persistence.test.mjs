import assert from 'node:assert/strict';
import Module from 'node:module';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === './saveBundlePreflight') return { preflightAndMigrateSaveOwnership: data => data };
  if (request === './lcse/persistence') return { normalizeLcseRuntimeSnapshot: value => value, validateLcseRuntimeSnapshot: () => ({ valid: true }) };
  if (request === './worldTickRuntime') return { validateWorldTickRuntimeState: () => ({ valid: true }) };
  return originalLoad.call(this, request, parent, isMain);
};

try {
  const save = require('../.test-build/domain/saveBundleContract.js');
  const snapshotContract = require('../.test-build/services/turnSnapshotContract.js');
  const catalog = require('../.test-build/domain/professionDefinitionCatalog.js');
  const position = require('../.test-build/domain/factionPositionRules.js');
  const professionLibrary = require('../.test-build/domain/professionDefinitionLibrary.js');
  const qualificationLibrary = require('../.test-build/domain/professionQualificationLibrary.js');
  const courseLibrary = require('../.test-build/domain/professionCourseCatalog.js');
  const bookLibrary = require('../.test-build/domain/professionBookCatalog.js');
  const toolLibrary = require('../.test-build/domain/professionToolCatalog.js');
  const facilityLibrary = require('../.test-build/domain/professionFacilityCatalog.js');
  const jobProfileLibrary = require('../.test-build/domain/professionJobProfileLibrary.js');
  const issuerRules = require('../.test-build/domain/professionQualificationIssuerRegistry.js');
  const assessmentRules = require('../.test-build/domain/professionQualificationAssessmentLedger.js');

  const issuerId = 'faction:v521:persistence';
  const candidateId = 'char_v521persistCandidate00';
  const controllerId = 'char_v521persistController00';
  const managerId = 'char_v521persistManager000';
  const qualificationId = 'qualification.v521.persistence';
  const professionSeed = catalog.getProfessionDefinitionByIdV1('profession.life.legal-services');
  const profession = { ...professionSeed, definitionVersion: 1, lifecycle: 'active',
    qualificationIds: [qualificationId], courseIds: [], bookIds: [] };
  const qualification = {
    schemaVersion: 1, definitionVersion: 1, id: qualificationId,
    displayName: 'Persistence qualification', description: 'Qualification for persistence verification.',
    lifecycle: 'active', professionDefinitionId: profession.id, kind: 'professional-license',
    minimumCareerTier: 1, skillRequirements: [], prerequisiteQualificationIds: [],
    requiredCourseIds: [], requiredBookIds: [], minimumPracticeHours: 0,
    assessmentPolicy: { allowedAssessmentKinds: ['written-exam'], minimumScore: 80, minimumReviewerCount: 2 },
    issuerPolicy: { allowedIssuerKinds: ['school'], authorizedIssuerIds: [issuerId], requiresAccreditedIssuer: true },
    validityPolicy: { kind: 'permanent' },
    renewalPolicy: { allowed: false, minimumAssessmentScore: 80, requiredCourseIds: [] },
    provenance: { sourceKind: 'player-authored', sourceId: qualificationId, createdUnderSchemaVersion: 1 },
  };
  const professionDefinitionLibrary = { schemaVersion: 1, revision: 1, records: [{
    schemaVersion: 1, recordId: profession.id + '@1', changeKind: 'baseline',
    createdAtWorldHours: 0, definition: profession,
  }] };
  const professionQualificationLibrary = { schemaVersion: 1, revision: 1, records: [{
    schemaVersion: 1, recordId: qualificationId + '@1', changeKind: 'baseline',
    createdAtWorldHours: 0, definition: qualification,
  }] };
  const faction = {
    id: issuerId, name: 'Persistence Institute', tier: 1, description: '', leader: '', members: [],
    controllerCharacterId: controllerId,
    roleAssignments: [{
      characterId: managerId, characterName: 'Manager', roleKind: 'manager', title: 'Assessment Director',
      organizationPositionTier: 3, highestOrganizationPositionTier: 3, organizationPositionPolicyVersion: 1,
      organizationPositionContributionPoints: 250, organizationPositionServiceHours: 100,
      organizationPositionAttendanceCount: 20,
    }],
    positionPolicy: position.createDefaultFactionPositionPolicy(),
    assets: { currency: 0 }, diplomacy: [],
  };
  const countries = [{ id: 'country:v521:persistence', name: 'Persistence Region', description: '', factions: [faction], cities: [] }];
  const characters = [
    { characterId: candidateId, name: 'Candidate', lifeStatus: 'alive', professions: [] },
    { characterId: controllerId, name: 'Controller', lifeStatus: 'alive', professions: [] },
    { characterId: managerId, name: 'Manager', lifeStatus: 'alive', professions: [] },
  ];
  let issuerRegistry = issuerRules.createEmptyProfessionQualificationIssuerRegistryStateV1();
  issuerRegistry = issuerRules.appendProfessionQualificationIssuerRegistryEventV1(issuerRegistry, {
    action: 'register', issuerId, issuerKind: 'school', expectedRegistryRevision: 0,
    actorCharacterId: controllerId, atWorldHours: 1, reason: 'Register issuer',
    requestId: 'req:v521persist:register',
  }, countries);
  issuerRegistry = issuerRules.appendProfessionQualificationIssuerRegistryEventV1(issuerRegistry, {
    action: 'accredit', issuerId, expectedRegistryRevision: 1, expectedIssuerVersion: 1,
    actorCharacterId: controllerId, atWorldHours: 2, reason: 'Accredit issuer',
    requestId: 'req:v521persist:accredit',
  }, countries);
  const context = {
    countries, characters, professionDefinitionLibrary, professionQualificationLibrary,
    professionQualificationIssuerRegistry: issuerRegistry,
  };
  const input = {
    assessmentId: 'assessment:v521:persistence001', candidateCharacterId: candidateId,
    qualificationId, expectedQualificationDefinitionVersion: 1, expectedProfessionDefinitionVersion: 1,
    issuerId, assessmentKind: 'written-exam', score: 91, assessedAtWorldHours: 10, nowWorldHours: 10,
    actorCharacterId: controllerId, reviewerCharacterIds: [controllerId, managerId],
    evidenceReferenceIds: ['paper:v521:persistence001'], expectedRevision: 0,
    requestId: 'request:v521:persistence001',
  };
  const assessmentLedger = assessmentRules.appendProfessionQualificationAssessmentEventV1(
    assessmentRules.createEmptyProfessionQualificationAssessmentLedgerV1(), input, context,
  );

  const world = {
    worldEvents: [], countries, cultivationSystemMap: {},
    professionDefinitionLibrary, professionQualificationLibrary,
    professionQualificationIssuerRegistry: issuerRegistry,
    professionQualificationAssessmentLedger: assessmentLedger,
    professionCourseLibrary: courseLibrary.createEmptyProfessionCourseLibraryStateV1(),
    professionBookLibrary: bookLibrary.createEmptyProfessionBookLibraryStateV1(),
    professionToolLibrary: toolLibrary.createEmptyProfessionToolLibraryStateV1(),
    professionFacilityLibrary: facilityLibrary.createEmptyProfessionFacilityLibraryStateV1(),
    professionJobProfileLibrary: jobProfileLibrary.createEmptyProfessionJobProfileLibraryStateV1(),
  };
  const makeSnapshot = () => ({
    id: 'v521-assessment-snapshot', mode: 'story', createdAt: 1, status: 'pending',
    game: { gamePhase: 'PLAYING', storyHistory: [], gameTimeInHours: 10, startYear: 1, lastNpcUpdateInHours: 0, isStoryCruising: false },
    characters: { protagonistId: controllerId, ecsState: { [controllerId]: { id: controllerId, components: { character: { name: 'Controller' } } } } },
    inventory: { inventory: [] },
    world: {
      ...structuredClone(world),
      professionCourseOfferingState: { schemaVersion: 1, revision: 0, offerings: [] },
    },
    relations: { edges: {} }, journal: { goals: [], rumors: [], trackedGoalId: null },
    eroticStatus: { cards: {} },
    interaction: { interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' },
  });

  assert.deepEqual(assessmentRules.validateProfessionQualificationAssessmentLedgerV1(assessmentLedger, context), []);
  assert.equal(snapshotContract.validateTurnSnapshotShape(makeSnapshot()), true,
    'complete snapshot preserves the append-only assessment ledger with its issuer and catalog dependencies');
  const tamperedSnapshot = makeSnapshot();
  tamperedSnapshot.world.professionQualificationAssessmentLedger.records[0].outcome = 'failed';
  assert.equal(snapshotContract.validateTurnSnapshotShape(tamperedSnapshot), false,
    'snapshot rejects caller-tampered assessment outcome');
  const missingIssuerSnapshot = makeSnapshot();
  delete missingIssuerSnapshot.world.professionQualificationIssuerRegistry;
  assert.equal(snapshotContract.validateTurnSnapshotShape(missingIssuerSnapshot), false,
    'assessment history cannot restore without its trusted issuer registry');

  const worldText = JSON.stringify({ state: world, version: 0 });
  const bundle = save.createSaveBundle({
    data: {
      visualNovelWorldState_v2: worldText,
      visualNovelGameState_v9: JSON.stringify({ state: { storyHistory: [], gameTimeInHours: 10, worldVersion: 1 }, version: 1 }),
    },
    gameSchemaVersion: save.CURRENT_GAME_SCHEMA_VERSION,
    createdAt: '2026-12-27T00:00:00.000Z',
  });
  const validated = save.validateSaveBundle(bundle);
  assert.equal(validated.ok, true, validated.error || 'SaveBundle validates the assessment ledger and its catalog/issuer references');

  const corruptBundle = save.createSaveBundle({
    data: {
      visualNovelWorldState_v2: JSON.stringify({ state: {
        ...world,
        professionQualificationAssessmentLedger: { ...assessmentLedger, records: [{ ...assessmentLedger.records[0], outcome: 'failed' }] },
      }, version: 0 }),
      visualNovelGameState_v9: JSON.stringify({ state: { storyHistory: [], gameTimeInHours: 10, worldVersion: 1 }, version: 1 }),
    },
    gameSchemaVersion: save.CURRENT_GAME_SCHEMA_VERSION,
    createdAt: '2026-12-27T00:00:00.000Z',
  });
  assert.equal(save.validateSaveBundle(corruptBundle).ok, false,
    'SaveBundle rejects corrupted assessment result provenance');

  console.log('PRE-09/V521-02 assessment ledger SaveBundle and TurnSnapshot persistence tests passed');
} finally {
  Module._load = originalLoad;
}
