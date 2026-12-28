import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { resolveProfessionCourseInstructorAuthorityV1 } = require('../.test-build/domain/professionCourseInstructorAuthority.js');
const issuerRules = require('../.test-build/domain/professionQualificationIssuerRegistry.js');

const teacherId = 'char_teacher_0001';
const administratorId = 'char_admin_0001';
const factionId = 'faction_school_001';
const professionId = 'profession_craft_01';
const qualificationId = 'qualification_craft_01';
const now = 120;
const faction = {
  id: factionId, name: '职业技术学校', tier: 2, description: '课程教师机构',
  leader: '校长', members: [], assets: {}, diplomacy: [],
  roleAssignments: [{
    characterId: teacherId, characterName: '教师甲', roleKind: 'custom',
    title: '教师', assignedAtHours: 12, source: 'manual',
  }],
};
const countries = [{ id: 'country_instructor_01', name: '测试国', description: '', cities: [], factions: [faction] }];
const teacher = {
  characterId: teacherId, name: '教师甲', gender: '男性', lifeStatus: 'alive',
  professionQualificationCredentials: [],
};
const course = { professionDefinitionId: professionId, professionDefinitionVersion: 1 };

function stableSerialize(value) {
  if (Array.isArray(value)) return '[' + value.map(stableSerialize).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stableSerialize(value[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}
function fingerprint(value) {
  const source = stableSerialize(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) hash = Math.imul(hash ^ source.charCodeAt(index), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, '0');
}
function credential(overrides = {}) {
  const evidence = {
    skillEvidence: [], completedCourses: [], completedBooks: [], practiceHours: 0,
    assessment: { assessmentId: 'assessment_craft_01', kind: 'written-exam', outcome: 'passed',
      score: 90, assessedAtWorldHours: 100, reviewerIds: [administratorId] },
    prerequisiteCredentialIds: [],
  };
  const issuer = { kind: 'school', issuerId: factionId, displayName: faction.name, accredited: true };
  const row = {
    schemaVersion: 1, credentialId: 'credential_teacher_01', requestId: 'request_teacher_01',
    issuedByCharacterId: administratorId, characterId: teacherId, characterGenderAtIssue: '男性',
    qualificationId, qualificationDefinitionVersion: 1, professionDefinitionId: professionId,
    professionDefinitionVersion: 1, issuer, issuedAtWorldHours: 100, status: 'active', evidence,
    evidenceFingerprint: '', ...overrides,
  };
  row.evidenceFingerprint = fingerprint({
    characterId: row.characterId, characterGender: row.characterGenderAtIssue,
    careerTierAtIssue: row.careerTierAtIssue, qualificationId: row.qualificationId,
    qualificationDefinitionVersion: row.qualificationDefinitionVersion,
    professionDefinitionId: row.professionDefinitionId,
    professionDefinitionVersion: row.professionDefinitionVersion,
    issuer: row.issuer, evidence: row.evidence,
  });
  return row;
}
function accreditedRegistry() {
  let state = issuerRules.createEmptyProfessionQualificationIssuerRegistryStateV1();
  state = issuerRules.appendProfessionQualificationIssuerRegistryEventV1(state, {
    action: 'register', issuerId: factionId, issuerKind: 'school', expectedRegistryRevision: 0,
    actorCharacterId: administratorId, atWorldHours: 10, reason: '学校注册',
    requestId: 'request_school_register_01',
  }, countries);
  return issuerRules.appendProfessionQualificationIssuerRegistryEventV1(state, {
    action: 'accredit', issuerId: factionId, expectedRegistryRevision: 1, expectedIssuerVersion: 1,
    actorCharacterId: administratorId, atWorldHours: 11, reason: '学校资质审核通过',
    requestId: 'request_school_accredit_01',
  }, countries);
}
const accredited = accreditedRegistry();
teacher.professionQualificationCredentials = [credential()];

const eligible = resolveProfessionCourseInstructorAuthorityV1({
  character: teacher, course, countries, issuerRegistry: accredited, nowWorldHours: now,
});
assert.equal(eligible.status, 'ELIGIBLE', JSON.stringify(eligible));
assert.deepEqual(eligible.evidence, {
  credentialId: 'credential_teacher_01', qualificationId,
  issuerId: factionId, issuerKind: 'school', issuerRegistryVersion: 2, instructorRoleTitle: '教师',
});

assert.equal(resolveProfessionCourseInstructorAuthorityV1({
  character: { ...teacher, professionQualificationCredentials: undefined },
  course, countries, issuerRegistry: accredited, nowWorldHours: now,
}).status, 'UNKNOWN', 'missing credentials are not silently treated as a negative or a pass');
assert.equal(resolveProfessionCourseInstructorAuthorityV1({
  character: { ...teacher, professionQualificationCredentials: [] },
  course, countries, issuerRegistry: accredited, nowWorldHours: now,
}).status, 'BLOCKED');
assert.equal(resolveProfessionCourseInstructorAuthorityV1({
  character: teacher, course: { ...course, professionDefinitionId: 'profession_other_01' },
  countries, issuerRegistry: accredited, nowWorldHours: now,
}).status, 'BLOCKED', 'another profession credential cannot authorize this course');

const noTeacherPosition = structuredClone(countries);
noTeacherPosition[0].factions[0].roleAssignments = [];
assert.equal(resolveProfessionCourseInstructorAuthorityV1({
  character: teacher, course, countries: noTeacherPosition, issuerRegistry: accredited, nowWorldHours: now,
}).status, 'BLOCKED', 'an institution credential without an explicit teacher appointment is insufficient');

const managerTitleOnly = structuredClone(countries);
managerTitleOnly[0].factions[0].roleAssignments = [{
  characterId: teacherId, characterName: '教师甲', roleKind: 'manager', title: '教师', assignedAtHours: 12,
}];
assert.equal(resolveProfessionCourseInstructorAuthorityV1({
  character: teacher, course, countries: managerTitleOnly, issuerRegistry: accredited, nowWorldHours: now,
}).status, 'BLOCKED', 'management title alone cannot substitute for an explicit custom teacher role');

const futureAppointment = structuredClone(countries);
futureAppointment[0].factions[0].roleAssignments[0].assignedAtHours = now + 1;
assert.equal(resolveProfessionCourseInstructorAuthorityV1({
  character: teacher, course, countries: futureAppointment, issuerRegistry: accredited, nowWorldHours: now,
}).status, 'BLOCKED', 'future teacher appointments are not yet effective');

assert.equal(resolveProfessionCourseInstructorAuthorityV1({
  character: teacher, course, countries, issuerRegistry: undefined, nowWorldHours: now,
}).status, 'UNKNOWN', 'missing institution registry remains unknown');

const suspended = issuerRules.appendProfessionQualificationIssuerRegistryEventV1(accredited, {
  action: 'suspend', issuerId: factionId, expectedRegistryRevision: 2, expectedIssuerVersion: 2,
  actorCharacterId: administratorId, atWorldHours: 121, reason: '暂停资质',
  requestId: 'request_school_suspend_01',
}, countries);
assert.equal(resolveProfessionCourseInstructorAuthorityV1({
  character: teacher, course, countries, issuerRegistry: suspended, nowWorldHours: 122,
}).status, 'BLOCKED', 'suspended institutions cannot authorize current teaching');

const staleIssuerSnapshot = { ...teacher, professionQualificationCredentials: [credential({
  issuer: { kind: 'school', issuerId: factionId, displayName: faction.name, accredited: false },
})] };
assert.equal(resolveProfessionCourseInstructorAuthorityV1({
  character: staleIssuerSnapshot, course, countries, issuerRegistry: accredited, nowWorldHours: now,
}).status, 'CONFLICT', 'credential issuer snapshot cannot contradict current accredited registry');

assert.equal(resolveProfessionCourseInstructorAuthorityV1({
  character: { ...teacher, lifeStatus: 'deceased' }, course, countries, issuerRegistry: accredited, nowWorldHours: now,
}).status, 'BLOCKED');
const expired = { ...teacher, professionQualificationCredentials: [credential({ expiresAtWorldHours: 110 })] };
assert.equal(resolveProfessionCourseInstructorAuthorityV1({
  character: expired, course, countries, issuerRegistry: accredited, nowWorldHours: now,
}).status, 'BLOCKED', 'expired credentials cannot authorize teaching');

console.log('PRE-09/V528-01 institutional instructor authority: credential, accredited issuer, explicit teacher position, exact Profession version and fail-closed states — PASS');
