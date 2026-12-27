import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const catalog = require('../.test-build/domain/professionDefinitionCatalog.js');
const professionLibraryModule = require('../.test-build/domain/professionDefinitionLibrary.js');
const qualificationLibraryModule = require('../.test-build/domain/professionQualificationLibrary.js');
const courseCatalog = require('../.test-build/domain/professionCourseCatalog.js');
const courseOffering = require('../.test-build/domain/professionCourseOfferingRuntime.js');
const courseCompletion = require('../.test-build/domain/professionCourseCompletionLedger.js');
const bookCatalog = require('../.test-build/domain/professionBookCatalog.js');
const bookBinding = require('../.test-build/domain/professionBookItemBindingRules.js');
const bookStudy = require('../.test-build/domain/professionBookStudyReceiptLedger.js');
const types = require('../.test-build/types.js');
const issuerRules = require('../.test-build/domain/professionQualificationIssuerRegistry.js');
const assessmentRules = require('../.test-build/domain/professionQualificationAssessmentLedger.js');
const positionRules = require('../.test-build/domain/factionPositionRules.js');
const resolver = require('../.test-build/domain/professionQualificationEvidenceResolver.js');

const candidateId = 'char_v523candidate0000';
const controllerId = 'char_v523controller0000';
const managerId = 'char_v523manager0000';
const issuerId = 'faction:v523:school';
const professionId = 'profession.custom.v523';
const qualificationId = 'qualification.custom.v523';
const courseId = 'course.custom.v523';
const bookId = 'book.custom.v523';

const seed = catalog.getProfessionDefinitionByIdV1('profession.life.legal-services');
assert.ok(seed);
const professionDraft = {
  ...structuredClone(seed),
  id: professionId,
  definitionVersion: 1,
  lifecycle: 'template',
  qualificationIds: [qualificationId],
  courseIds: [courseId],
  bookIds: [bookId],
  provenance: { sourceKind: 'player-authored', sourceId: professionId, createdUnderCatalogVersion: 1 },
};
let professionDefinitionLibrary = professionLibraryModule.createProfessionDefinitionV1(
  professionLibraryModule.createEmptyProfessionDefinitionLibraryStateV1(),
  { definition: professionDraft, source: 'manual', createdAtWorldHours: 1 },
);
professionDefinitionLibrary = {
  ...professionDefinitionLibrary,
  records: professionDefinitionLibrary.records.map(row => ({
    ...row, definition: { ...row.definition, lifecycle: 'active' },
  })),
};
const profession = professionLibraryModule.resolveCurrentProfessionDefinitionCatalogV1(
  professionDefinitionLibrary,
).find(row => row.id === professionId);
assert.ok(profession);
const node = profession.skillTree.nodes[0];
assert.ok(node);

const bookDraft = {
  schemaVersion: 1,
  definitionVersion: 1,
  id: bookId,
  displayName: '职业实务教材',
  description: '用于验证职业资格所需的专业知识学习证据。',
  lifecycle: 'draft',
  professionDefinitionId: professionId,
  professionDefinitionVersion: profession.definitionVersion,
  careerTrack: profession.careerTrack,
  minimumCareerGrade: 1,
  supportedSkillNodeIds: [node.nodeId],
  requiredQualificationIds: [],
  requiredCourseIds: [],
  tags: ['PRE-09', 'V523'],
  lockedFields: [],
  bookKind: 'textbook',
  contentSections: [{
    sectionId: 'section.v523.practice',
    title: '实务基础',
    summary: '职业知识与实务基础。',
  }],
  learningObjectives: ['掌握职业实务基础'],
  readingWorldHours: 12,
  provenance: { sourceKind: 'player-authored', sourceId: bookId, catalogVersion: 1 },
};
let professionBookLibrary = bookCatalog.createProfessionBookDefinitionsBulkV1(
  bookCatalog.createEmptyProfessionBookLibraryStateV1(),
  professionDefinitionLibrary,
  { definitions: [bookDraft], source: 'manual', createdAtWorldHours: 1 },
);
professionBookLibrary = bookCatalog.activateProfessionBookDefinitionV1({
  state: professionBookLibrary,
  professions: professionDefinitionLibrary,
  definitionId: bookId,
  expectedVersion: 1,
  activatedAtWorldHours: 2,
});
const physicalBook = {
  id: 'item.physical.v523',
  name: '职业实务教材（实体）',
  description: '实体职业教材。',
  category: types.ItemCategory.BOOK,
  type: types.ItemType.PROFESSION_BOOK,
  grade: { name: '普通', tier: 1, rarityTier: 1 },
  stats: {},
  value: 120,
  effects: { professionBook: true },
};
const professionBookItemBindingState = bookBinding.bindProfessionBookItemV1({
  state: bookBinding.createEmptyProfessionBookItemBindingStateV1(),
  bookLibrary: professionBookLibrary,
  professionLibrary: professionDefinitionLibrary,
  item: physicalBook,
  itemId: physicalBook.id,
  bookDefinitionId: bookId,
  bookDefinitionVersion: 2,
  actorCharacterId: candidateId,
  boundAtWorldHours: 5,
});
const professionBookStudyReceiptLedger = bookStudy.appendProfessionBookStudyReceiptV1(
  bookStudy.createEmptyProfessionBookStudyReceiptLedgerV1(),
  {
    expectedRevision: 0,
    requestId: 'request.book-study.v523.001',
    sourceEventId: 'event.book-study.v523.001',
    characterId: candidateId,
    actorCharacterId: candidateId,
    bookItem: physicalBook,
    learningSourceId: 'learning.book.v523.001',
    abilityId: 'ability.profession.v523.book',
    startedAtWorldHours: 5,
    completedAtWorldHours: 17,
    studyHours: 12,
  },
  {
    bookItemBindingState: professionBookItemBindingState,
    bookLibrary: professionBookLibrary,
    professionLibrary: professionDefinitionLibrary,
  },
);

const courseDraft = {
  schemaVersion: 1,
  definitionVersion: 1,
  id: courseId,
  displayName: '职业实务课程',
  description: '通过有记录的实务课程和导师确认的出勤完成职业实务训练。',
  lifecycle: 'draft',
  professionDefinitionId: professionId,
  professionDefinitionVersion: profession.definitionVersion,
  careerTrack: profession.careerTrack,
  courseKind: 'practical',
  minimumCareerGrade: 1,
  skillNodeIds: [node.nodeId],
  requiredQualificationIds: [],
  prerequisiteCourseIds: [],
  requiredBookIds: [],
  requiredToolIds: [],
  requiredFacilityIds: [],
  durationWorldHours: 10,
  enrollmentCapacity: 2,
  minimumInstructorCount: 1,
  deliveryModes: ['practical'],
  assessmentPolicy: {
    required: false, allowedAssessmentKinds: ['practical-exam'],
    minimumScore: 0, minimumReviewerCount: 1,
  },
  learningObjectives: ['完成有记录的职业实务训练'],
  tags: ['实务'],
  lockedFields: [
    'professionDefinitionId', 'professionDefinitionVersion', 'careerTrack',
    'courseKind', 'skillNodeIds', 'requiredQualificationIds', 'durationWorldHours',
    'assessmentPolicy',
  ],
  provenance: { sourceKind: 'player-authored', sourceId: courseId, catalogVersion: 1 },
};
let professionCourseLibrary = courseCatalog.createProfessionCourseDefinitionV1(
  courseCatalog.createEmptyProfessionCourseLibraryStateV1(),
  professionDefinitionLibrary,
  { definition: courseDraft, source: 'manual', createdAtWorldHours: 1 },
);
professionCourseLibrary = courseCatalog.activateProfessionCourseDefinitionV1({
  state: professionCourseLibrary,
  professions: professionDefinitionLibrary,
  courseId,
  expectedVersion: 1,
  actorCharacterId: controllerId,
  activatedAtWorldHours: 2,
});
const course = courseCatalog.resolveCurrentProfessionCourseCatalogV1(
  professionCourseLibrary, professionDefinitionLibrary,
).find(row => row.id === courseId);
assert.ok(course);
assert.equal(course.courseKind, 'practical');

const qualificationDraft = {
  schemaVersion: 1,
  definitionVersion: 1,
  id: qualificationId,
  displayName: '职业实务资格',
  description: '以职业技能、课程出勤、实务时长和合格考核形成可追溯资格。',
  lifecycle: 'draft',
  professionDefinitionId: professionId,
  kind: 'professional-license',
  minimumCareerTier: 1,
  skillRequirements: [{
    skillCategory: node.skillCategory,
    skillSubCategory: node.skillSubCategory,
    minimumSkillTier: node.minimumSkillTier,
    skillNodeId: node.nodeId,
  }],
  prerequisiteQualificationIds: [],
  requiredCourseIds: [courseId],
  requiredBookIds: [bookId],
  minimumPracticeHours: 10,
  assessmentPolicy: {
    allowedAssessmentKinds: ['written-exam'],
    minimumScore: 80,
    minimumReviewerCount: 2,
  },
  issuerPolicy: {
    allowedIssuerKinds: ['school'],
    authorizedIssuerIds: [issuerId],
    requiresAccreditedIssuer: true,
  },
  validityPolicy: { kind: 'permanent' },
  renewalPolicy: { allowed: false, minimumAssessmentScore: 80, requiredCourseIds: [] },
  provenance: {
    sourceKind: 'player-authored', sourceId: qualificationId, createdUnderSchemaVersion: 1,
  },
};
let professionQualificationLibrary = qualificationLibraryModule.createProfessionQualificationDefinitionV1(
  qualificationLibraryModule.createEmptyProfessionQualificationLibraryStateV1(),
  [profession],
  { definition: qualificationDraft, source: 'manual', createdAtWorldHours: 1 },
);
professionQualificationLibrary = qualificationLibraryModule.activateProfessionQualificationDefinitionV1({
  state: professionQualificationLibrary,
  professions: [profession],
  qualificationId,
  expectedVersion: 1,
  actorCharacterId: controllerId,
  activatedAtWorldHours: 3,
});
const qualification = qualificationLibraryModule.resolveCurrentProfessionQualificationCatalogV1(
  professionQualificationLibrary, [profession],
).find(row => row.id === qualificationId);
assert.ok(qualification);

const faction = {
  id: issuerId,
  name: 'V523 Accredited School',
  tier: 1,
  description: '',
  leader: '',
  members: [],
  controllerCharacterId: controllerId,
  roleAssignments: [{
    characterId: managerId,
    characterName: 'V523 Manager',
    roleKind: 'manager',
    title: 'Qualification Director',
    organizationPositionTier: 3,
    highestOrganizationPositionTier: 3,
    organizationPositionPolicyVersion: 1,
    organizationPositionContributionPoints: 250,
    organizationPositionServiceHours: 100,
    organizationPositionAttendanceCount: 20,
  }],
  positionPolicy: positionRules.createDefaultFactionPositionPolicy(),
  assets: { currency: 0 },
  diplomacy: [],
};
const countries = [{
  id: 'country:v523',
  name: 'V523 Region',
  description: '',
  factions: [faction],
  cities: [],
}];

const skill = {
  id: 'ability:v523:profession-skill',
  category: node.skillCategory,
  subCategory: node.skillSubCategory,
  tier: node.minimumSkillTier,
  ...(node.abilityDefinitionId ? { definitionId: node.abilityDefinitionId } : {}),
};
const candidate = {
  characterId: candidateId,
  name: 'Candidate',
  gender: '女性',
  lifeStatus: 'alive',
  currentCareerGrade: 1,
  professionCareerProgressions: [{
    schemaVersion: 1,
    progressionId: 'progression:v523:candidate',
    characterId: candidateId,
    professionDefinitionId: professionId,
    professionDefinitionVersion: profession.definitionVersion,
    careerTrack: profession.careerTrack,
    initialCareerGrade: 1,
    currentCareerGrade: 1,
    startedAtWorldHours: 1,
    updatedAtWorldHours: 1,
    entryEvidenceFingerprint: 'deadbeef',
    promotionReceipts: [],
  }],
  skills: [skill],
  professions: [],
  professionQualificationCredentials: [],
  professionCourseCompletionReceipts: [],
};
const controller = {
  characterId: controllerId, name: 'Controller', lifeStatus: 'alive', professions: [],
};
const manager = {
  characterId: managerId, name: 'Manager', lifeStatus: 'alive', professions: [],
};
let characters = [candidate, controller, manager];

let issuerRegistry = issuerRules.createEmptyProfessionQualificationIssuerRegistryStateV1();
issuerRegistry = issuerRules.appendProfessionQualificationIssuerRegistryEventV1(issuerRegistry, {
  action: 'register', issuerId, issuerKind: 'school', expectedRegistryRevision: 0,
  actorCharacterId: controllerId, atWorldHours: 1, reason: 'Register the qualification issuer',
  requestId: 'request:v523:issuer-register',
}, countries);
issuerRegistry = issuerRules.appendProfessionQualificationIssuerRegistryEventV1(issuerRegistry, {
  action: 'accredit', issuerId, expectedRegistryRevision: 1, expectedIssuerVersion: 1,
  actorCharacterId: controllerId, atWorldHours: 2, reason: 'Accredit the qualification issuer',
  requestId: 'request:v523:issuer-accredit',
}, countries);

let offering = courseOffering.createProfessionCourseOfferingV1({
  offeringId: 'offering:v523:practical',
  createdByCharacterId: controllerId,
  course,
  profession,
  deliveryMode: 'practical',
  createdAtWorldHours: 190,
  enrollmentOpenAtWorldHours: 195,
  enrollmentCloseAtWorldHours: 200,
  instructorCharacterIds: [controllerId],
  facilityIds: [],
  sessions: [{
    sessionId: 'session:v523:practical',
    scheduledStartWorldHours: 210,
    scheduledEndWorldHours: 220,
  }],
});
let offeringState = courseOffering.appendProfessionCourseOfferingV1({
  state: courseOffering.createEmptyProfessionCourseOfferingStateV1(),
  offering,
  course,
  profession,
  nowWorldHours: 190,
});
offeringState = courseOffering.enrollProfessionCourseCandidateV1({
  state: offeringState,
  offeringId: offering.offeringId,
  course,
  profession,
  character: { characterId: candidateId, lifeStatus: 'alive', currentCareerGrade: 1 },
  evidence: { currentCareerGrade: 1 },
  nowWorldHours: 198,
}).state;
offeringState = courseOffering.startProfessionCourseSessionV1({
  state: offeringState, offeringId: offering.offeringId,
  sessionId: 'session:v523:practical', nowWorldHours: 210,
});
offeringState = courseOffering.completeProfessionCourseSessionV1({
  state: offeringState, offeringId: offering.offeringId,
  sessionId: 'session:v523:practical', nowWorldHours: 220,
});
offeringState = courseOffering.recordProfessionCourseAttendanceV1({
  state: offeringState,
  offeringId: offering.offeringId,
  sessionId: 'session:v523:practical',
  attendance: {
    attendanceId: 'attendance:v523:practical',
    characterId: candidateId,
    attendedStartWorldHours: 210,
    attendedEndWorldHours: 220,
    recordedAtWorldHours: 221,
    recordedByCharacterId: controllerId,
  },
  nowWorldHours: 221,
});
offeringState = courseOffering.completeProfessionCourseOfferingV1({
  state: offeringState, offeringId: offering.offeringId, nowWorldHours: 221,
});
const courseReceipt = courseOffering.createProfessionCourseOfferingCompletionReceiptV1({
  state: offeringState,
  offeringId: offering.offeringId,
  characterId: candidateId,
  course,
  profession,
  issuedByCharacterId: controllerId,
  receiptId: 'receipt:v523:course',
  requestId: 'request:v523:course',
  nowWorldHours: 222,
});
offeringState = courseOffering.markProfessionCourseEnrollmentCompletedV1({
  state: offeringState,
  offeringId: offering.offeringId,
  characterId: candidateId,
  completionReceiptId: courseReceipt.receiptId,
});
candidate.professionCourseCompletionReceipts = courseCompletion.appendCharacterProfessionCourseCompletionReceiptV1({
  characterId: candidateId,
  current: [],
  receipt: courseReceipt,
  nowWorldHours: 222,
});

let assessmentLedger = assessmentRules.createEmptyProfessionQualificationAssessmentLedgerV1();
assessmentLedger = assessmentRules.appendProfessionQualificationAssessmentEventV1(assessmentLedger, {
  assessmentId: 'assessment:v523:passed',
  candidateCharacterId: candidateId,
  qualificationId,
  expectedQualificationDefinitionVersion: qualification.definitionVersion,
  expectedProfessionDefinitionVersion: profession.definitionVersion,
  issuerId,
  assessmentKind: 'written-exam',
  score: 91,
  assessedAtWorldHours: 222,
  nowWorldHours: 222,
  actorCharacterId: controllerId,
  reviewerCharacterIds: [controllerId, managerId],
  evidenceReferenceIds: ['evidence:v523:exam'],
  expectedRevision: 0,
  requestId: 'request:v523:assessment',
}, {
  countries,
  characters,
  professionDefinitionLibrary,
  professionQualificationLibrary,
  professionQualificationIssuerRegistry: issuerRegistry,
});

const input = {
  character: candidate,
  characters,
  countries,
  professionDefinitionLibrary,
  professionQualificationLibrary,
  professionCourseLibrary,
  professionCourseOfferingState: offeringState,
  professionBookLibrary,
  professionBookItemBindingState,
  professionBookStudyReceiptLedger,
  professionQualificationIssuerRegistry: issuerRegistry,
  professionQualificationAssessmentLedger: assessmentLedger,
  professionDefinitionId: professionId,
  qualificationId,
  issuerId,
  nowWorldHours: 222,
};
const result = resolver.resolveProfessionQualificationEvidenceV1(input);
assert.equal(result.status, 'ELIGIBLE', result.errors.join('|'));
assert.equal(result.evidence.practiceHours, 10,
  'practice hours derive from instructor-verified practical attendance intervals, not caller input');
assert.equal(result.evidence.skillEvidence[0].skillId, skill.id,
  'skill evidence preserves the actual Character skill identity');
assert.equal(result.evidence.skillEvidence[0].skillNodeId, node.nodeId,
  'skill evidence separately pins the exact Profession skill-tree node');
assert.deepEqual(result.evidence.completedCourses.map(row => row.courseId), [courseId]);
assert.equal(result.evidence.completedCourses[0].completionReceiptId, courseReceipt.receiptId);
assert.deepEqual(result.evidence.completedBooks.map(row => row.bookId), [bookId]);
assert.equal(result.evidence.completedBooks[0].studyReceiptId, 'request.book-study.v523.001');
assert.equal(result.evidence.assessment.assessmentId, 'assessment:v523:passed');
assert.equal(result.issuer.issuerId, issuerId);
assert.equal(result.evaluation.ok, true);

// Legacy records without explicit life-state evidence remain UNKNOWN.
const noLifeStatus = { ...candidate };
delete noLifeStatus.lifeStatus;
const noLifeStatusCharacters = [noLifeStatus, controller, manager];
const missingLifeStatus = resolver.resolveProfessionQualificationEvidenceV1({
  ...input, character: noLifeStatus, characters: noLifeStatusCharacters,
});
assert.equal(missingLifeStatus.status, 'UNKNOWN');
assert.ok(missingLifeStatus.errors.includes('PROFESSION_QUALIFICATION_CHARACTER_LIFE_STATUS_NOT_MATERIALIZED'));

// Explicitly deceased characters cannot receive a current qualification.
const deceased = { ...candidate, lifeStatus: 'deceased' };
const deceasedCharacters = [deceased, controller, manager];
const deceasedResult = resolver.resolveProfessionQualificationEvidenceV1({
  ...input, character: deceased, characters: deceasedCharacters,
});
assert.equal(deceasedResult.status, 'BLOCKED');
assert.ok(deceasedResult.errors.includes('PROFESSION_QUALIFICATION_CHARACTER_NOT_ALIVE'));

// Career-tier requirements must come from the matching version-bound progression.
const noCareerProgression = { ...candidate, professionCareerProgressions: [] };
const noCareerCharacters = [noCareerProgression, controller, manager];
const missingCareerProgression = resolver.resolveProfessionQualificationEvidenceV1({
  ...input, character: noCareerProgression, characters: noCareerCharacters,
});
assert.equal(missingCareerProgression.status, 'UNKNOWN');
assert.ok(missingCareerProgression.errors.includes('PROFESSION_QUALIFICATION_CAREER_PROGRESSION_NOT_MATERIALIZED'));

// Missing assessment state is UNKNOWN, never a fabricated passing result.
const noAssessment = resolver.resolveProfessionQualificationEvidenceV1({
  ...input, professionQualificationAssessmentLedger: undefined,
});
assert.equal(noAssessment.status, 'UNKNOWN');
assert.ok(noAssessment.errors.includes('PROFESSION_QUALIFICATION_ASSESSMENT_LEDGER_NOT_MATERIALIZED'));

// Missing Course receipts is UNKNOWN when courses/practical hours are required.
const noCourseReceipts = {
  ...candidate,
  professionCourseCompletionReceipts: undefined,
};
const noCourseCharacters = [noCourseReceipts, controller, manager];
const missingCourse = resolver.resolveProfessionQualificationEvidenceV1({
  ...input, character: noCourseReceipts, characters: noCourseCharacters,
});
assert.equal(missingCourse.status, 'UNKNOWN');
assert.ok(missingCourse.errors.includes('PROFESSION_QUALIFICATION_COURSE_RECEIPTS_NOT_MATERIALIZED'));

// Missing required Book-study evidence remains UNKNOWN; it is never inferred from a BookId.
const emptyBookStudy = bookStudy.createEmptyProfessionBookStudyReceiptLedgerV1();
const missingBookStudy = resolver.resolveProfessionQualificationEvidenceV1({
  ...input, professionBookStudyReceiptLedger: emptyBookStudy,
});
assert.equal(missingBookStudy.status, 'UNKNOWN');
assert.ok(missingBookStudy.errors.includes('PROFESSION_BOOK_STUDY_EVIDENCE_MISSING:' + bookId));

// A materialized but insufficient skill is BLOCKED, not UNKNOWN.
const lowSkill = { ...candidate, skills: [{ ...skill, tier: 0 }] };
const lowSkillCharacters = [lowSkill, controller, manager];
const blockedSkill = resolver.resolveProfessionQualificationEvidenceV1({
  ...input, character: lowSkill, characters: lowSkillCharacters,
});
assert.equal(blockedSkill.status, 'BLOCKED');
assert.ok(blockedSkill.errors.some(code => code.includes('SKILL_EVIDENCE_BLOCKED')));

// Tampered receipt provenance is CONFLICT and cannot become practice hours.
const tampered = {
  ...candidate,
  professionCourseCompletionReceipts: candidate.professionCourseCompletionReceipts.map(row => ({
    ...row, evidenceFingerprint: '00000000',
  })),
};
const tamperedCharacters = [tampered, controller, manager];
const tamperedResult = resolver.resolveProfessionQualificationEvidenceV1({
  ...input, character: tampered, characters: tamperedCharacters,
});
assert.equal(tamperedResult.status, 'CONFLICT');
assert.ok(tamperedResult.errors.some(code => code.includes('COURSE')));

// The resolver is read-only and consumes only authoritative source ledgers.
const source = readFileSync(new URL('../domain/professionQualificationEvidenceResolver.ts', import.meta.url), 'utf8');
assert.ok(source.includes('resolveProfessionBookStudyEvidenceV1'));
assert.ok(source.includes('validateProfessionCareerCourseReferenceClosureV1'));
assert.ok(source.includes('resolveProfessionSkillNodeEvidenceV1'));
assert.ok(!source.includes('useWorldStore'));
const inputStart = source.indexOf('export interface ResolveProfessionQualificationEvidenceInputV1 {');
const inputEnd = source.indexOf('\\n}', inputStart);
assert.ok(inputStart >= 0 && inputEnd > inputStart,
  'the resolver must expose its typed source-input contract');
const inputContract = source.slice(inputStart, inputEnd);
assert.ok(!inputContract.split('\\n').some(line => line.trim().startsWith('evidence')),
  'the resolver input must not accept a caller-supplied evidence snapshot');
console.log('PRE-09/V523-01 qualification evidence resolver: all assertions passed.');
