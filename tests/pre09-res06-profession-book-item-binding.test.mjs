import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const professions=require('../.test-build/domain/professionDefinitionLibrary.js');
const professionCatalog=require('../.test-build/domain/professionDefinitionCatalog.js');
const books=require('../.test-build/domain/professionBookCatalog.js');
const binding=require('../.test-build/domain/professionBookItemBindingRules.js');
const types=require('../.test-build/types.js');

const seed=professionCatalog.PROFESSION_DEFINITION_CATALOG_V1.find(row=>row.id==='profession.life.legal-services');
assert.ok(seed);
const professionId='profession.custom.res06';
const bookId='book.custom.res06';
const actorId='character.player.res06';
const professionDraft={...structuredClone(seed),id:professionId,bookIds:[bookId],
  provenance:{sourceKind:'player-authored',sourceId:professionId,createdUnderCatalogVersion:1}};
const professionCreated=professions.createProfessionDefinitionV1(
  professions.createEmptyProfessionDefinitionLibraryStateV1(),
  {definition:professionDraft,source:'manual',createdAtWorldHours:1});
const professionActive=professions.activateProfessionDefinitionV1({state:professionCreated,
  definitionId:professionId,expectedVersion:1,actorCharacterId:actorId,activatedAtWorldHours:2});
const profession=professions.resolveCurrentProfessionDefinitionCatalogV1(professionActive)
  .find(row=>row.id===professionId);
assert.equal(profession.lifecycle,'active');
assert.equal(profession.definitionVersion,2);

const bookDraft={schemaVersion:1,definitionVersion:1,id:bookId,displayName:'职业专业教材',
  description:'用于核验职业课程所需实体教材实例的教材定义。',lifecycle:'draft',
  professionDefinitionId:professionId,professionDefinitionVersion:2,careerTrack:profession.careerTrack,
  minimumCareerGrade:1,supportedSkillNodeIds:[],requiredQualificationIds:[],requiredCourseIds:[],
  tags:['RES-06'],lockedFields:[],bookKind:'textbook',
  contentSections:[{sectionId:'section.res06',title:'基础章节',summary:'职业知识与实务基础。'}],
  learningObjectives:['掌握基础职业知识'],readingWorldHours:12,
  provenance:{sourceKind:'player-authored',sourceId:bookId,catalogVersion:1}};
const bookDraftState=books.createProfessionBookDefinitionsBulkV1(
  books.createEmptyProfessionBookLibraryStateV1(),professionActive,
  {definitions:[bookDraft],source:'manual',createdAtWorldHours:3});
const bookActiveState=books.activateProfessionBookDefinitionV1({state:bookDraftState,
  professions:professionActive,definitionId:bookId,expectedVersion:1,activatedAtWorldHours:4});
const activeBook=books.resolveCurrentProfessionBookCatalogV1(bookActiveState,professionActive)
  .find(row=>row.id===bookId);
assert.equal(activeBook.lifecycle,'active');
assert.equal(activeBook.definitionVersion,2);

const physicalBook={id:'item.physical.res06',name:'职业专业教材（实体）',description:'实体职业教材。',
  category:types.ItemCategory.BOOK,type:types.ItemType.PROFESSION_BOOK,
  grade:{name:'普通',tier:1,rarityTier:1},stats:{},value:120,effects:{professionBook:true}};
const fingerprint=binding.fingerprintProfessionBookPhysicalItemV1(physicalBook);
assert.match(fingerprint,/^[a-f0-9]{16}$/u);
assert.throws(()=>binding.fingerprintProfessionBookPhysicalItemV1({
  ...physicalBook,type:types.ItemType.TECHNIQUE_BOOK}),/PHYSICAL_PROFESSION_BOOK_REQUIRED/);

let state=binding.createEmptyProfessionBookItemBindingStateV1();
assert.deepEqual(binding.validateProfessionBookItemBindingStateV1(state,bookActiveState,professionActive),[]);
const missing=binding.resolveProfessionBookEnrollmentEvidenceV1({state,bookLibrary:bookActiveState,
  professionLibrary:professionActive,requiredBookIds:[bookId],ownedItems:[],allItems:[]});
assert.equal(missing.status,'UNKNOWN');
assert.ok(missing.reasons.includes('PROFESSION_BOOK_ITEM_BINDING_NOT_MATERIALIZED:'+bookId));

state=binding.bindProfessionBookItemV1({state,bookLibrary:bookActiveState,professionLibrary:professionActive,
  item:physicalBook,itemId:physicalBook.id,bookDefinitionId:bookId,bookDefinitionVersion:2,
  actorCharacterId:actorId,boundAtWorldHours:5});
assert.equal(state.revision,1);
assert.equal(state.records[0].changeKind,'bind');
assert.equal(state.records[0].itemFingerprint,fingerprint);
assert.equal(state.records[0].bookLifecycleAtBinding,'active');
assert.equal(state.records[0].professionLifecycleAtBinding,'active');
assert.deepEqual(binding.validateProfessionBookItemBindingStateV1(state,bookActiveState,professionActive),[]);
assert.equal(binding.resolveCurrentProfessionBookItemBindingsV1(state).length,1);
assert.throws(()=>binding.bindProfessionBookItemV1({state,bookLibrary:bookActiveState,professionLibrary:professionActive,
  item:physicalBook,itemId:physicalBook.id,bookDefinitionId:bookId,bookDefinitionVersion:2,
  actorCharacterId:actorId,boundAtWorldHours:6}),/ITEM_ALREADY_BOUND/);

const owned=binding.resolveProfessionBookEnrollmentEvidenceV1({state,bookLibrary:bookActiveState,
  professionLibrary:professionActive,requiredBookIds:[bookId],ownedItems:[physicalBook],allItems:[physicalBook]});
assert.equal(owned.status,'RESOLVED');
assert.deepEqual(owned.ownedBookIds,[bookId]);
const notOwned=binding.resolveProfessionBookEnrollmentEvidenceV1({state,bookLibrary:bookActiveState,
  professionLibrary:professionActive,requiredBookIds:[bookId],ownedItems:[],allItems:[physicalBook]});
assert.equal(notOwned.status,'RESOLVED');
assert.deepEqual(notOwned.ownedBookIds,[]);
const missingInstance=binding.resolveProfessionBookEnrollmentEvidenceV1({state,bookLibrary:bookActiveState,
  professionLibrary:professionActive,requiredBookIds:[bookId],ownedItems:[],allItems:[]});
assert.equal(missingInstance.status,'UNKNOWN');
const duplicateGlobal=binding.resolveProfessionBookEnrollmentEvidenceV1({state,bookLibrary:bookActiveState,
  professionLibrary:professionActive,requiredBookIds:[bookId],ownedItems:[],allItems:[physicalBook,physicalBook]});
assert.equal(duplicateGlobal.status,'CONFLICT');
assert.ok(duplicateGlobal.reasons.includes('PROFESSION_BOOK_ITEM_IDENTITY_AMBIGUOUS:'+physicalBook.id));
const duplicateOwned=binding.resolveProfessionBookEnrollmentEvidenceV1({state,bookLibrary:bookActiveState,
  professionLibrary:professionActive,requiredBookIds:[bookId],ownedItems:[physicalBook,physicalBook],allItems:[physicalBook]});
assert.equal(duplicateOwned.status,'CONFLICT');
const mutated={...physicalBook,value:999,effects:{professionBook:false}};
const fingerprintConflict=binding.resolveProfessionBookEnrollmentEvidenceV1({state,bookLibrary:bookActiveState,
  professionLibrary:professionActive,requiredBookIds:[bookId],ownedItems:[mutated],allItems:[mutated]});
assert.equal(fingerprintConflict.status,'CONFLICT');
assert.ok(fingerprintConflict.reasons.some(reason=>reason.startsWith('PROFESSION_BOOK_ITEM_FINGERPRINT_CONFLICT:')));
const ownershipSnapshotConflict=binding.resolveProfessionBookEnrollmentEvidenceV1({state,bookLibrary:bookActiveState,
  professionLibrary:professionActive,requiredBookIds:[bookId],ownedItems:[mutated],allItems:[physicalBook]});
assert.equal(ownershipSnapshotConflict.status,'CONFLICT');
assert.ok(ownershipSnapshotConflict.reasons.some(reason=>reason.startsWith('PROFESSION_BOOK_OWNERSHIP_ITEM_FINGERPRINT_CONFLICT:')));
assert.equal(binding.resolveProfessionBookEnrollmentEvidenceV1({state,bookLibrary:bookActiveState,
  professionLibrary:professionActive,requiredBookIds:[bookId,bookId],ownedItems:[physicalBook],allItems:[physicalBook]}).status,'CONFLICT');

const unbound=binding.unbindProfessionBookItemV1({state,bookLibrary:bookActiveState,professionLibrary:professionActive,
  itemId:physicalBook.id,expectedBindingVersion:1,actorCharacterId:actorId,unboundAtWorldHours:7});
assert.equal(unbound.revision,2);
assert.equal(unbound.records[1].changeKind,'unbind');
assert.equal(binding.resolveCurrentProfessionBookItemBindingsV1(unbound).length,0);
assert.deepEqual(binding.validateProfessionBookItemBindingStateV1(unbound,bookActiveState,professionActive),[]);
assert.throws(()=>binding.unbindProfessionBookItemV1({state:unbound,bookLibrary:bookActiveState,
  professionLibrary:professionActive,itemId:physicalBook.id,expectedBindingVersion:1,
  actorCharacterId:actorId,unboundAtWorldHours:8}),/VERSION_CONFLICT/);
const rebound=binding.bindProfessionBookItemV1({state:unbound,bookLibrary:bookActiveState,
  professionLibrary:professionActive,item:physicalBook,itemId:physicalBook.id,
  bookDefinitionId:bookId,bookDefinitionVersion:2,actorCharacterId:actorId,boundAtWorldHours:9});
assert.equal(rebound.records.at(-1).bindingVersion,3);
assert.equal(binding.resolveCurrentProfessionBookItemBindingsV1(rebound).length,1);
assert.deepEqual(binding.validateProfessionBookItemBindingStateV1(rebound,bookActiveState,professionActive),[]);
const revisedBookLibrary=books.retireProfessionBookDefinitionV1({state:bookActiveState,professions:professionActive,
  definitionId:bookId,expectedVersion:2,retiredAtWorldHours:10});
assert.deepEqual(binding.validateProfessionBookItemBindingStateV1(rebound,revisedBookLibrary,professionActive),[],
  'a later catalog revision must not invalidate the lifecycle facts captured when the physical book was bound');
const unboundAfterBookRevision=binding.unbindProfessionBookItemV1({state:rebound,bookLibrary:revisedBookLibrary,
  professionLibrary:professionActive,itemId:physicalBook.id,expectedBindingVersion:3,
  actorCharacterId:actorId,unboundAtWorldHours:11});
assert.equal(unboundAfterBookRevision.records.at(-1).changeKind,'unbind');
assert.deepEqual(binding.validateProfessionBookItemBindingStateV1(unboundAfterBookRevision,revisedBookLibrary,professionActive),[]);
const retiredDefinitionEvidence=binding.resolveProfessionBookEnrollmentEvidenceV1({state:rebound,
  bookLibrary:revisedBookLibrary,professionLibrary:professionActive,requiredBookIds:[bookId],
  ownedItems:[physicalBook],allItems:[physicalBook]});
assert.equal(retiredDefinitionEvidence.status,'CONFLICT',
  'a retired current Book Definition cannot satisfy a course requirement even when an older bound instance still exists');
const timeRegression=structuredClone(rebound);
timeRegression.records[1].createdAtWorldHours=4;
assert.ok(binding.validateProfessionBookItemBindingStateV1(timeRegression,bookActiveState,professionActive)
  .includes('PROFESSION_BOOK_ITEM_BINDING:WORLD_TIME_REGRESSION:'+physicalBook.id));

assert.throws(()=>binding.bindProfessionBookItemV1({state:rebound,bookLibrary:bookActiveState,
  professionLibrary:professionActive,item:physicalBook,itemId:physicalBook.id,
  bookDefinitionId:bookId,bookDefinitionVersion:1,actorCharacterId:actorId,boundAtWorldHours:10}),
  /ACTIVE_BOOK_DEFINITION_REQUIRED/);
assert.throws(()=>binding.bindProfessionBookItemV1({state:rebound,bookLibrary:bookActiveState,
  professionLibrary:professionActive,item:physicalBook,itemId:physicalBook.id,
  bookDefinitionId:bookId,bookDefinitionVersion:2,actorCharacterId:'bad actor',boundAtWorldHours:10}),
  /ACTOR_INVALID/);
assert.throws(()=>binding.bindProfessionBookItemV1({state:rebound,bookLibrary:bookActiveState,
  professionLibrary:professionActive,item:physicalBook,itemId:physicalBook.id,
  bookDefinitionId:bookId,bookDefinitionVersion:2,actorCharacterId:actorId,boundAtWorldHours:-1}),
  /WORLD_HOUR_INVALID/);
assert.deepEqual(binding.validateProfessionBookItemBindingStateV1({
  ...rebound,revision:rebound.revision+1},bookActiveState,professionActive),
  ['PROFESSION_BOOK_ITEM_BINDING:STATE_INVALID']);

console.log('PRE-09/RES-06 physical Profession Book binding ledger tests passed.');
