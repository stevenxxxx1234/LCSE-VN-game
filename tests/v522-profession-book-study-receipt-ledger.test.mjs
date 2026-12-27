import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const professions = require('../.test-build/domain/professionDefinitionLibrary.js');
const professionCatalog = require('../.test-build/domain/professionDefinitionCatalog.js');
const books = require('../.test-build/domain/professionBookCatalog.js');
const binding = require('../.test-build/domain/professionBookItemBindingRules.js');
const ledger = require('../.test-build/domain/professionBookStudyReceiptLedger.js');
const types = require('../.test-build/types.js');

const seed = professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row => row.id === 'profession.life.legal-services');
assert.ok(seed);
const professionId = 'profession.custom.v522';
const bookId = 'book.custom.v522';
const actorId = 'character.player.v522';
const professionDraft = {
  ...structuredClone(seed), id: professionId, definitionVersion: 1, lifecycle: 'template', bookIds: [bookId],
  provenance: { sourceKind: 'player-authored', sourceId: professionId, createdUnderCatalogVersion: 1 },
};
const professionCreated = professions.createProfessionDefinitionV1(
  professions.createEmptyProfessionDefinitionLibraryStateV1(),
  { definition: professionDraft, source: 'manual', createdAtWorldHours: 1 },
);
const professionActive = professions.activateProfessionDefinitionV1({
  state: professionCreated, definitionId: professionId, expectedVersion: 1,
  actorCharacterId: actorId, activatedAtWorldHours: 2,
});
const profession = professions.resolveCurrentProfessionDefinitionCatalogV1(professionActive)
  .find(row => row.id === professionId);
assert.equal(profession.lifecycle, 'active');

const bookDraft = {
  schemaVersion: 1, definitionVersion: 1, id: bookId, displayName: '职业专业教材',
  description: '用于验证职业专业知识学习证据的实体教材。',
  lifecycle: 'draft', professionDefinitionId: professionId, professionDefinitionVersion: 2,
  careerTrack: profession.careerTrack, minimumCareerGrade: 1, supportedSkillNodeIds: [],
  requiredQualificationIds: [], requiredCourseIds: [], tags: ['PRE-09/V522'],
  lockedFields: [], bookKind: 'textbook',
  contentSections: [{ sectionId: 'section.v522', title: '基础章节', summary: '职业知识与实务基础。' }],
  learningObjectives: ['掌握基础职业知识'], readingWorldHours: 12,
  provenance: { sourceKind: 'player-authored', sourceId: bookId, catalogVersion: 1 },
};
const bookDraftState = books.createProfessionBookDefinitionsBulkV1(
  books.createEmptyProfessionBookLibraryStateV1(), professionActive,
  { definitions: [bookDraft], source: 'manual', createdAtWorldHours: 3 },
);
const bookLibrary = books.activateProfessionBookDefinitionV1({
  state: bookDraftState, professions: professionActive, definitionId: bookId,
  expectedVersion: 1, activatedAtWorldHours: 4,
});
const physicalBook = {
  id: 'item.physical.v522', name: '职业专业教材（实体）', description: '实体职业教材。',
  category: types.ItemCategory.BOOK, type: types.ItemType.PROFESSION_BOOK,
  grade: { name: '普通', tier: 1, rarityTier: 1 }, stats: {}, value: 120,
  effects: { professionBook: true },
};
let bindings = binding.bindProfessionBookItemV1({
  state: binding.createEmptyProfessionBookItemBindingStateV1(),
  bookLibrary, professionLibrary: professionActive, item: physicalBook,
  itemId: physicalBook.id, bookDefinitionId: bookId, bookDefinitionVersion: 2,
  actorCharacterId: actorId, boundAtWorldHours: 5,
});
const context = () => ({ bookItemBindingState: bindings, bookLibrary, professionLibrary: professionActive });
let receipts = ledger.createEmptyProfessionBookStudyReceiptLedgerV1();
assert.deepEqual(ledger.validateProfessionBookStudyReceiptLedgerV1(receipts, context()), []);

const study = {
  expectedRevision: 0, requestId: 'request.book-study.v522.001',
  sourceEventId: 'event.book-study.v522.001',
  characterId: actorId, actorCharacterId: actorId, bookItem: physicalBook,
  learningSourceId: 'learning.book.v522.001', abilityId: 'ability.profession.v522',
  startedAtWorldHours: 5, completedAtWorldHours: 17, studyHours: 12,
};
receipts = ledger.appendProfessionBookStudyReceiptV1(receipts, study, context());
assert.equal(receipts.revision, 1);
assert.equal(receipts.records.length, 1);
assert.equal(receipts.records[0].bookDefinitionVersion, 2);
assert.equal(receipts.records[0].professionDefinitionVersion, 2);
assert.equal(receipts.records[0].bindingVersion, 1);
assert.deepEqual(ledger.validateProfessionBookStudyReceiptLedgerV1(receipts, context()), []);
assert.deepEqual(ledger.appendProfessionBookStudyReceiptV1(receipts, study, context()), receipts,
  'retrying the exact request is idempotent');

const completed = ledger.resolveProfessionBookStudyEvidenceV1({
  state: receipts, context: context(), characterId: actorId,
  professionDefinitionId: professionId, requiredBookIds: [bookId], nowWorldHours: 17,
});
assert.equal(completed.status, 'RESOLVED');
assert.deepEqual(completed.missingBookIds, []);
assert.equal(completed.evidence[0].studyReceiptId, study.requestId);
assert.equal(ledger.resolveProfessionBookStudyEvidenceV1({
  state: receipts, context: context(), characterId: actorId,
  professionDefinitionId: professionId, requiredBookIds: [bookId], nowWorldHours: 16,
}).status, 'UNKNOWN');

const missing = ledger.resolveProfessionBookStudyEvidenceV1({
  state: receipts, context: context(), characterId: actorId,
  professionDefinitionId: professionId, requiredBookIds: ['book.other.v522'], nowWorldHours: 17,
});
assert.equal(missing.status, 'UNKNOWN');
assert.deepEqual(missing.missingBookIds, ['book.other.v522']);

assert.throws(() => ledger.appendProfessionBookStudyReceiptV1(receipts, {
  ...study, expectedRevision: 1, abilityId: 'ability.conflicting.v522',
}, context()), /REQUEST_ID_CONFLICT/);
assert.throws(() => ledger.appendProfessionBookStudyReceiptV1(receipts, {
  ...study, expectedRevision: 1, requestId: 'request.book-study.v522.002',
}, context()), /EVENT_ID_CONFLICT/);
assert.throws(() => ledger.appendProfessionBookStudyReceiptV1(receipts, {
  ...study, expectedRevision: 0, requestId: 'request.book-study.v522.003',
  sourceEventId: 'event.book-study.v522.003',
}, context()), /REVISION_CONFLICT/);

const unboundAfterStudy = binding.unbindProfessionBookItemV1({
  state: bindings, bookLibrary, professionLibrary: professionActive,
  itemId: physicalBook.id, expectedBindingVersion: 1,
  actorCharacterId: actorId, unboundAtWorldHours: 18,
});
bindings = unboundAfterStudy;
assert.deepEqual(ledger.validateProfessionBookStudyReceiptLedgerV1(receipts, context()), [],
  'a later unbind does not erase a completed historical study');
assert.equal(ledger.resolveProfessionBookStudyEvidenceV1({
  state: receipts, context: context(), characterId: actorId,
  professionDefinitionId: professionId, requiredBookIds: [bookId], nowWorldHours: 24,
}).status, 'RESOLVED');

const tampered = structuredClone(receipts);
tampered.records[0].studyHours = 13;
assert.notDeepEqual(ledger.validateProfessionBookStudyReceiptLedgerV1(tampered, context()), []);

let changedBindings = binding.bindProfessionBookItemV1({
  state: binding.createEmptyProfessionBookItemBindingStateV1(),
  bookLibrary, professionLibrary: professionActive, item: physicalBook,
  itemId: physicalBook.id, bookDefinitionId: bookId, bookDefinitionVersion: 2,
  actorCharacterId: actorId, boundAtWorldHours: 5,
});
changedBindings = binding.unbindProfessionBookItemV1({
  state: changedBindings, bookLibrary, professionLibrary: professionActive,
  itemId: physicalBook.id, expectedBindingVersion: 1,
  actorCharacterId: actorId, unboundAtWorldHours: 10,
});
changedBindings = binding.bindProfessionBookItemV1({
  state: changedBindings, bookLibrary, professionLibrary: professionActive, item: physicalBook,
  itemId: physicalBook.id, bookDefinitionId: bookId, bookDefinitionVersion: 2,
  actorCharacterId: actorId, boundAtWorldHours: 12,
});
assert.throws(() => ledger.appendProfessionBookStudyReceiptV1(
  ledger.createEmptyProfessionBookStudyReceiptLedgerV1(),
  { ...study, requestId: 'request.book-study.v522.004', sourceEventId: 'event.book-study.v522.004' },
  { bookItemBindingState: changedBindings, bookLibrary, professionLibrary: professionActive },
), /BINDING_CHANGED_DURING_STUDY/);

const wrongActor = { ...study, requestId: 'request.book-study.v522.005',
  sourceEventId: 'event.book-study.v522.005', actorCharacterId: 'character.other.v522' };
assert.throws(() => ledger.appendProfessionBookStudyReceiptV1(
  ledger.createEmptyProfessionBookStudyReceiptLedgerV1(), wrongActor, context()), /INPUT_INVALID/);

console.log('PRE-09/V522-01 Profession Book study receipt ledger: all assertions passed.');
