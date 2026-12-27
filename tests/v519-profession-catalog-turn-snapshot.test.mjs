import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const contract = require('../.test-build/services/turnSnapshotContract.js');
const profession = require('../.test-build/domain/professionDefinitionLibrary.js');
const qualification = require('../.test-build/domain/professionQualificationLibrary.js');
const course = require('../.test-build/domain/professionCourseCatalog.js');
const book = require('../.test-build/domain/professionBookCatalog.js');
const tool = require('../.test-build/domain/professionToolCatalog.js');
const facility = require('../.test-build/domain/professionFacilityCatalog.js');
const jobProfile = require('../.test-build/domain/professionJobProfileLibrary.js');

function fixture() {
  return {
    id: 'v519-snapshot', mode: 'story', createdAt: 1, status: 'pending',
    game: { gamePhase: 'PLAYING', storyHistory: [], gameTimeInHours: 10, startYear: 1, lastNpcUpdateInHours: 0, isStoryCruising: false },
    characters: { protagonistId: 'hero', ecsState: { hero: { id: 'hero', components: { character: { name: 'Hero' } } } } },
    inventory: { inventory: [] },
    world: { worldEvents: [], countries: [], cultivationSystemMap: {} },
    relations: { edges: {} },
    journal: { goals: [], rumors: [], trackedGoalId: null },
    eroticStatus: { cards: {} },
    interaction: { interactionTargets: [], storyInteractionTargets: [], lastInteractionPrompt: '' },
  };
}
function attachEmptyCatalogBundle(snapshot) {
  Object.assign(snapshot.world, {
    professionDefinitionLibrary: profession.createEmptyProfessionDefinitionLibraryStateV1(),
    professionQualificationLibrary: qualification.createEmptyProfessionQualificationLibraryStateV1(),
    professionCourseLibrary: course.createEmptyProfessionCourseLibraryStateV1(),
    professionBookLibrary: book.createEmptyProfessionBookLibraryStateV1(),
    professionToolLibrary: tool.createEmptyProfessionToolLibraryStateV1(),
    professionFacilityLibrary: facility.createEmptyProfessionFacilityLibraryStateV1(),
    professionJobProfileLibrary: jobProfile.createEmptyProfessionJobProfileLibraryStateV1(),
  });
  return snapshot;
}

const legacy = fixture();
assert.equal(contract.validateTurnSnapshotShape(legacy), true,
  'pre-V519 snapshots without the optional profession catalog bundle remain readable');

const complete = attachEmptyCatalogBundle(fixture());
assert.equal(contract.validateTurnSnapshotShape(complete), true,
  'new snapshots accept the complete seven-catalog bundle');

const partial = structuredClone(complete);
delete partial.world.professionToolLibrary;
assert.equal(contract.validateTurnSnapshotShape(partial), false,
  'partial catalog bundles fail closed instead of restoring mixed revisions');

const nullCatalog = structuredClone(complete);
nullCatalog.world.professionQualificationLibrary = null;
assert.equal(contract.validateTurnSnapshotShape(nullCatalog), false,
  'null catalog payloads are corruption, not a legacy empty-library default');

const nullOffering = fixture();
nullOffering.world.professionCourseOfferingState = null;
assert.equal(contract.validateTurnSnapshotShape(nullOffering), false,
  'null Course Offering state is rejected rather than normalized to an empty schedule');

const corruptDefinitionLibrary = structuredClone(complete);
corruptDefinitionLibrary.world.professionDefinitionLibrary.revision = -1;
assert.equal(contract.validateTurnSnapshotShape(corruptDefinitionLibrary), false,
  'corrupt Profession Definition history blocks snapshot restore');

const corruptQualificationLibrary = structuredClone(complete);
corruptQualificationLibrary.world.professionQualificationLibrary.records = [{ invalid: true }];
assert.equal(contract.validateTurnSnapshotShape(corruptQualificationLibrary), false,
  'corrupt Qualification history blocks snapshot restore');

const corruptCourseLibrary = structuredClone(complete);
corruptCourseLibrary.world.professionCourseLibrary.revision = -1;
assert.equal(contract.validateTurnSnapshotShape(corruptCourseLibrary), false,
  'corrupt Course history blocks snapshot restore');

const corruptBookLibrary = structuredClone(complete);
corruptBookLibrary.world.professionBookLibrary.revision = -1;
assert.equal(contract.validateTurnSnapshotShape(corruptBookLibrary), false,
  'corrupt Book history blocks snapshot restore');

const corruptToolLibrary = structuredClone(complete);
corruptToolLibrary.world.professionToolLibrary.revision = -1;
assert.equal(contract.validateTurnSnapshotShape(corruptToolLibrary), false,
  'corrupt Tool history blocks snapshot restore');

const corruptFacilityLibrary = structuredClone(complete);
corruptFacilityLibrary.world.professionFacilityLibrary.revision = -1;
assert.equal(contract.validateTurnSnapshotShape(corruptFacilityLibrary), false,
  'corrupt Facility history blocks snapshot restore');

const corruptJobProfileLibrary = structuredClone(complete);
corruptJobProfileLibrary.world.professionJobProfileLibrary.revision = -1;
assert.equal(contract.validateTurnSnapshotShape(corruptJobProfileLibrary), false,
  'corrupt Job Profile history blocks snapshot restore');

console.log('PRE-09/V519-01 Profession catalog snapshot contract: legacy compatibility, complete bundle, partial bundle rejection and seven catalog corruption gates — PASS.');
