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
  const professions = require('../.test-build/domain/professionDefinitionLibrary.js');
  const professionCatalog = require('../.test-build/domain/professionDefinitionCatalog.js');
  const books = require('../.test-build/domain/professionBookCatalog.js');
  const binding = require('../.test-build/domain/professionBookItemBindingRules.js');
  const receipts = require('../.test-build/domain/professionBookStudyReceiptLedger.js');
  const qualifications = require('../.test-build/domain/professionQualificationLibrary.js');
  const courses = require('../.test-build/domain/professionCourseCatalog.js');
  const tools = require('../.test-build/domain/professionToolCatalog.js');
  const facilities = require('../.test-build/domain/professionFacilityCatalog.js');
  const jobProfiles = require('../.test-build/domain/professionJobProfileLibrary.js');
  const issuer = require('../.test-build/domain/professionQualificationIssuerRegistry.js');
  const types = require('../.test-build/types.js');

  const actorId = 'character.player.v522persist';
  const professionId = 'profession.custom.v522persist';
  const bookId = 'book.custom.v522persist';
  const seed = professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row => row.id === 'profession.life.legal-services');
  assert.ok(seed);
  const professionDraft = {
    ...structuredClone(seed), id: professionId, definitionVersion: 1, lifecycle: 'template', bookIds: [bookId],
    provenance: { sourceKind: 'player-authored', sourceId: professionId, createdUnderCatalogVersion: 1 },
  };
  const professionCreated = professions.createProfessionDefinitionV1(
    professions.createEmptyProfessionDefinitionLibraryStateV1(),
    { definition: professionDraft, source: 'manual', createdAtWorldHours: 1 },
  );
  const professionDefinitionLibrary = professions.activateProfessionDefinitionV1({
    state: professionCreated, definitionId: professionId, expectedVersion: 1,
    actorCharacterId: actorId, activatedAtWorldHours: 2,
  });
  const profession = professions.resolveCurrentProfessionDefinitionCatalogV1(professionDefinitionLibrary)
    .find(row => row.id === professionId);
  const bookDraft = {
    schemaVersion: 1, definitionVersion: 1, id: bookId, displayName: 'Persistence textbook',
    description: 'Bound Profession Book for save and rollback persistence.',
    lifecycle: 'draft', professionDefinitionId: professionId, professionDefinitionVersion: 2,
    careerTrack: profession.careerTrack, minimumCareerGrade: 1, supportedSkillNodeIds: [],
    requiredQualificationIds: [], requiredCourseIds: [], tags: ['PRE-09/V522'],
    lockedFields: [], bookKind: 'textbook',
    contentSections: [{ sectionId: 'section.v522persist', title: 'Section', summary: 'Professional foundations.' }],
    learningObjectives: ['Demonstrate professional knowledge'], readingWorldHours: 12,
    provenance: { sourceKind: 'player-authored', sourceId: bookId, catalogVersion: 1 },
  };
  const bookDraftState = books.createProfessionBookDefinitionsBulkV1(
    books.createEmptyProfessionBookLibraryStateV1(), professionDefinitionLibrary,
    { definitions: [bookDraft], source: 'manual', createdAtWorldHours: 3 },
  );
  const professionBookLibrary = books.activateProfessionBookDefinitionV1({
    state: bookDraftState, professions: professionDefinitionLibrary,
    definitionId: bookId, expectedVersion: 1, activatedAtWorldHours: 4,
  });
  const physicalBook = {
    id: 'item.physical.v522persist', name: 'Physical Profession Book', description: 'Bound textbook instance.',
    category: types.ItemCategory.BOOK, type: types.ItemType.PROFESSION_BOOK,
    grade: { name: 'Ordinary', tier: 1, rarityTier: 1 }, stats: {}, value: 120,
    effects: { professionBook: true },
  };
  const professionBookItemBindingState = binding.bindProfessionBookItemV1({
    state: binding.createEmptyProfessionBookItemBindingStateV1(),
    bookLibrary: professionBookLibrary, professionLibrary: professionDefinitionLibrary,
    item: physicalBook, itemId: physicalBook.id, bookDefinitionId: bookId,
    bookDefinitionVersion: 2, actorCharacterId: actorId, boundAtWorldHours: 5,
  });
  const context = {
    bookItemBindingState: professionBookItemBindingState,
    bookLibrary: professionBookLibrary,
    professionLibrary: professionDefinitionLibrary,
  };
  const study = {
    expectedRevision: 0, requestId: 'request.book-study.v522.persist.001',
    sourceEventId: 'event.book-study.v522.persist.001',
    characterId: actorId, actorCharacterId: actorId, bookItem: physicalBook,
    learningSourceId: 'learning.book.v522.persist.001', abilityId: 'ability.profession.v522.persist',
    startedAtWorldHours: 5, completedAtWorldHours: 17, studyHours: 12,
  };
  const professionBookStudyReceiptLedger = receipts.appendProfessionBookStudyReceiptV1(
    receipts.createEmptyProfessionBookStudyReceiptLedgerV1(), study, context,
  );
  const world = {
    worldEvents: [], countries: [], cultivationSystemMap: {},
    professionDefinitionLibrary,
    professionQualificationLibrary: qualifications.createEmptyProfessionQualificationLibraryStateV1(),
    professionQualificationIssuerRegistry: issuer.createEmptyProfessionQualificationIssuerRegistryStateV1(),
    professionCourseLibrary: courses.createEmptyProfessionCourseLibraryStateV1(),
    professionBookLibrary,
    professionBookItemBindingState,
    professionBookStudyReceiptLedger,
    professionToolLibrary: tools.createEmptyProfessionToolLibraryStateV1(),
    professionFacilityLibrary: facilities.createEmptyProfessionFacilityLibraryStateV1(),
    professionJobProfileLibrary: jobProfiles.createEmptyProfessionJobProfileLibraryStateV1(),
    professionCourseOfferingState: { schemaVersion: 1, revision: 0, offerings: [] },
  };
  const makeSnapshot = () => ({
    id: 'v522-book-study-snapshot', mode: 'story', createdAt: 1, status: 'pending',
    game: { gamePhase: 'PLAYING', storyHistory: [], gameTimeInHours: 17, startYear: 1, lastNpcUpdateInHours: 0, isStoryCruising: false },
    characters: { protagonistId: actorId, ecsState: { [actorId]: { id: actorId, components: { character: { name: 'Reader' } } } } },
    inventory: { inventory: [physicalBook] },
    world: structuredClone(world),
    relations: { edges: {} }, journal: { goals: [], rumors: [], trackedGoalId: null },
    eroticStatus: { cards: {} },
    interaction: { interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' },
  });
  assert.deepEqual(receipts.validateProfessionBookStudyReceiptLedgerV1(professionBookStudyReceiptLedger, context), []);
  assert.equal(snapshotContract.validateTurnSnapshotShape(makeSnapshot()), true,
    'TurnSnapshot preserves the append-only study receipt and its exact catalog/binding provenance');

  const tampered = makeSnapshot();
  tampered.world.professionBookStudyReceiptLedger.records[0].studyHours = 13;
  assert.equal(snapshotContract.validateTurnSnapshotShape(tampered), false,
    'TurnSnapshot rejects modified receipt evidence');
  const missingBinding = makeSnapshot();
  delete missingBinding.world.professionBookItemBindingState;
  assert.equal(snapshotContract.validateTurnSnapshotShape(missingBinding), false,
    'receipt history cannot be restored without the physical book binding ledger');
  const nullLedger = makeSnapshot();
  nullLedger.world.professionBookStudyReceiptLedger = null;
  assert.equal(snapshotContract.validateTurnSnapshotShape(nullLedger), false,
    'null receipt ledger fails closed');
  const legacySnapshot = makeSnapshot();
  delete legacySnapshot.world.professionBookStudyReceiptLedger;
  assert.equal(snapshotContract.validateTurnSnapshotShape(legacySnapshot), true,
    'legacy snapshots without this optional ledger remain readable');

  const worldText = JSON.stringify({ state: world, version: 0 });
  const makeBundle = state => save.createSaveBundle({
    data: {
      visualNovelWorldState_v2: JSON.stringify({ state, version: 0 }),
      visualNovelGameState_v9: JSON.stringify({ state: { storyHistory: [], gameTimeInHours: 17, worldVersion: 1 }, version: 1 }),
    },
    gameSchemaVersion: save.CURRENT_GAME_SCHEMA_VERSION,
    createdAt: '2026-12-27T00:00:00.000Z',
  });
  const validBundle = makeBundle(world);
  assert.equal(save.validateSaveBundle(validBundle).ok, true,
    'SaveBundle accepts valid study receipts with full catalog and binding provenance');
  const legacyWorld = { ...world };
  delete legacyWorld.professionBookStudyReceiptLedger;
  assert.equal(save.validateSaveBundle(makeBundle(legacyWorld)).ok, true,
    'legacy SaveBundles without this optional ledger remain compatible');
  assert.throws(() => makeBundle({ ...world, professionBookStudyReceiptLedger: null }),
    /professionBookStudyReceiptLedger/u, 'SaveBundle creation rejects a null receipt ledger');
  assert.throws(() => makeBundle((({ professionBookItemBindingState, ...rest }) => rest) (world)),
    /professionBookStudyReceiptLedger/u, 'SaveBundle rejects receipt history without its binding dependency');

  console.log('PRE-09/V522-02 Profession Book study receipt SaveBundle and TurnSnapshot persistence: PASS');
} finally {
  Module._load = originalLoad;
}
