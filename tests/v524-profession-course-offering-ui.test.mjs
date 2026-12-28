import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const panel = readFileSync('components/ProfessionCourseOfferingPanel.tsx', 'utf8');
const library = readFileSync('components/ProfessionCourseLibraryPanel.tsx', 'utf8');
const offeringService = readFileSync('services/professionCourseOfferingService.ts', 'utf8');
const completionService = readFileSync('services/professionCourseCompletionService.ts', 'utf8');

assert.match(library, /ProfessionCourseOfferingPanel/u,
  'the runtime panel must be reachable from the existing Profession Course Library');
assert.match(library, /开课与学习运行/u);

for (const operation of [
  'createProfessionCourseOfferingAuthoritativelyV1',
  'enrollCharacterInProfessionCourseOfferingV1',
  'withdrawCharacterFromProfessionCourseOfferingV1',
  'startProfessionCourseSessionAuthoritativelyV1',
  'completeProfessionCourseSessionAuthoritativelyV1',
  'recordProfessionCourseAttendanceAuthoritativelyV1',
  'recordProfessionCourseAssessmentAuthoritativelyV1',
  'completeProfessionCourseOfferingAuthoritativelyV1',
]) assert.match(panel, new RegExp(operation, 'u'), 'UI must reuse existing authoritative operation ' + operation);

assert.match(panel, /ALREADY_ISSUED/u, 'receipt replays must be reported as idempotent readback rather than a new write');
assert.match(panel, /completionReceiptId/u, 'the UI must read back and display the enrollment receipt reference');
assert.match(panel, /issueProfessionCourseCompletionReceiptAuthoritativelyV1/u,
  'course completion must use the existing atomic receipt and enrollment closure service');
assert.match(panel, /resolveProfessionDefinitionSnapshotForJobProfileV1/u,
  'new Offerings must resolve the exact historical Profession Definition version pinned by the Course');
assert.match(panel, /courseLibrary\.records\.find\(row => row\.definition\.id === selectedOffering\.courseDefinitionId/u,
  'an existing Offering must resolve the exact pinned Course Definition rather than the current editor selection');
assert.match(panel, /row\.definition\.definitionVersion === selectedOffering\.courseDefinitionVersion/u,
  'assessment policy must come from the exact Course Definition version pinned by the Offering');
assert.match(panel, /if \(!instructors\.includes\(protagonistId\)\)/u,
  'the current player actor must be explicitly assigned as instructor before using instructor controls');
assert.match(panel, /characterId: protagonistId, offeringId: selectedOffering\.offeringId/u,
  'the enrollment entry point may enroll only the current protagonist as themself');
assert.match(panel, /selectedOffering\.instructorCharacterIds\.includes\(protagonistId\)/u,
  'a protagonist assigned as instructor cannot use the self-enrollment path');
assert.match(panel, /session\.actualStartWorldHours!/u);
assert.match(panel, /session\.actualEndWorldHours!/u);
assert.match(panel, /reviewers\.includes\(protagonistId\)/u,
  'the actor must be one of the assessment reviewers');
assert.match(panel, /selectedCourse\.requiredFacilityIds\.some/u,
  'all Course-required facilities must be included in the Offering');
assert.match(panel, /const sessionInterval = Math\.max\(24, durationPerSession \+ 1\)/u,
  'generated sessions must not overlap when a session exceeds one day');
assert.match(panel, /不自动推进时间/u);
assert.match(panel, /不自动授予技能/u);
assert.match(panel, /不自动签发职业资格/u);

assert.doesNotMatch(panel, /_internal_updateCharacter|useWorldStore\.setState/u,
  'the panel must not bypass the authoritative WorldStore/CharacterStore services');
assert.doesNotMatch(panel, /advanceWorldTime|advanceWorldHours|world\.advance|grantAbility|professionQualificationCredentials/u,
  'course UI must not advance time or directly grant skills/qualification credentials');
assert.match(offeringService, /actorCharacterId: input\.actorCharacterId/u);
assert.match(offeringService, /assertCourseInstructorAuthority\(world, instructor, course, now\)/u,
  'new Offerings must require the assigned instructor to hold a current accredited institution appointment and same-Profession credential');
assert.match(offeringService, /requireOfferingInstructor\(world, characters, context, input\.actorCharacterId, now\)/u,
  'session, attendance and Offering completion writes must revalidate the assigned instructor authority');
assert.match(offeringService, /PROFESSION_COURSE_REVIEWER_INSTITUTION_NOT_IN_TEACHING_TEAM/u,
  'assessment reviewers must be qualified teachers from the Offering teaching institution set');
assert.match(completionService, /requireAliveInstructor\(initialWorld, initialCharacters, initialContext, input\.actorCharacterId, initialWorldHours\)/u,
  'completion receipt issuance must resolve instructor authority against the current world and pinned Course');
assert.match(completionService, /PROFESSION_COURSE_COMPLETION_INSTRUCTOR_AUTHORITY_/u,
  'completion receipt issuance must fail closed when institutional teacher authority is not established');

console.log('PRE-09/V524-01 Profession Course Offering UI authority and preservation tests passed');
