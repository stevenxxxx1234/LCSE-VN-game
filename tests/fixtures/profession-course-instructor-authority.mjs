import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const issuerRules = require('../../.test-build/domain/professionQualificationIssuerRegistry.js');
function stableSerialize(value) {
  if (Array.isArray(value)) return '[' + value.map(stableSerialize).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stableSerialize(value[key])).join(',') + '}';
  return JSON.stringify(value);
}
function fingerprint(value) {
  const source = stableSerialize(value); let hash = 0x811c9dc5;
  for (let i = 0; i < source.length; i += 1) hash = Math.imul(hash ^ source.charCodeAt(i), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, '0');
}
export function createProfessionCourseInstructorFixture(input) {
  const teacherIds = [...input.teacherIds], administratorId = input.administratorId || 'char_school_admin_001';
  const issuerKind = input.issuerKind || 'school';
  const faction = {
    id: input.factionId, name: input.factionName || '职业技术学校', tier: 2,
    description: '经注册与认证的职业教育机构。', leader: '校长', members: [], assets: {}, diplomacy: [],
    roleAssignments: teacherIds.map((characterId, index) => ({
      characterId, characterName: '教师' + (index + 1), roleKind: 'custom',
      title: '教师', assignedAtHours: 1, source: 'manual',
    })),
  };
  const countries = [{ id: 'country.' + input.factionId, name: '测试国', description: '', cities: [], factions: [faction] }];
  let issuerRegistry = issuerRules.createEmptyProfessionQualificationIssuerRegistryStateV1();
  issuerRegistry = issuerRules.appendProfessionQualificationIssuerRegistryEventV1(issuerRegistry, {
    action: 'register', issuerId: input.factionId, issuerKind, expectedRegistryRevision: 0,
    actorCharacterId: administratorId, atWorldHours: 0, reason: '注册职业教育机构',
    requestId: 'request.register.' + input.factionId,
  }, countries);
  issuerRegistry = issuerRules.appendProfessionQualificationIssuerRegistryEventV1(issuerRegistry, {
    action: 'accredit', issuerId: input.factionId, expectedRegistryRevision: 1, expectedIssuerVersion: 1,
    actorCharacterId: administratorId, atWorldHours: 1, reason: '完成职业教育机构认证',
    requestId: 'request.accredit.' + input.factionId,
  }, countries);
  const credentials = {};
  for (const [index, characterId] of teacherIds.entries()) {
    const evidence = {
      skillEvidence: [], completedCourses: [], completedBooks: [], practiceHours: 0,
      assessment: { assessmentId: 'assessment.instructor.' + index + '.' + input.factionId,
        kind: 'written-exam', outcome: 'passed', score: 90, assessedAtWorldHours: 1, reviewerIds: [administratorId] },
      prerequisiteCredentialIds: [],
    };
    const issuer = { kind: issuerKind, issuerId: input.factionId, displayName: faction.name, accredited: true };
    const credential = {
      schemaVersion: 1, credentialId: 'credential.' + characterId,
      requestId: 'request.credential.' + characterId, issuedByCharacterId: administratorId,
      characterId, characterGenderAtIssue: '未知', qualificationId: 'qualification.' + input.professionId,
      qualificationDefinitionVersion: 1, professionDefinitionId: input.professionId,
      professionDefinitionVersion: input.professionDefinitionVersion || 1,
      issuer, issuedAtWorldHours: 1, status: 'active', evidence, evidenceFingerprint: '',
    };
    credential.evidenceFingerprint = fingerprint({
      characterId: credential.characterId, characterGender: credential.characterGenderAtIssue,
      careerTierAtIssue: credential.careerTierAtIssue, qualificationId: credential.qualificationId,
      qualificationDefinitionVersion: credential.qualificationDefinitionVersion,
      professionDefinitionId: credential.professionDefinitionId,
      professionDefinitionVersion: credential.professionDefinitionVersion,
      issuer: credential.issuer, evidence: credential.evidence,
    });
    credentials[characterId] = credential;
  }
  return { faction, countries, issuerRegistry, credentials, administratorId };
}
