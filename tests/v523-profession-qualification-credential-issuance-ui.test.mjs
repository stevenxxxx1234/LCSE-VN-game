import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const panel = readFileSync('components/ProfessionQualificationAssessmentPanel.tsx', 'utf8');
const service = readFileSync('services/professionQualificationCredentialService.ts', 'utf8');
const assessmentUi = readFileSync('tests/v521-profession-qualification-assessment-ui.test.mjs', 'utf8');

assert.match(panel, /issueProfessionQualificationCredentialV1/u,
  'the existing qualification assessment workflow must call the authoritative issuance service');
assert.match(panel, /row\.outcome === 'passed'/u,
  'only passed assessment records can expose the issuance action');
assert.match(panel, /candidate\.qualificationId === row\.qualificationId/u,
  'the supersession check must compare candidate and qualification identity');
assert.match(panel, /\.slice\(-1\)\[0\]\?\.assessmentId === row\.assessmentId/u,
  'an older passed assessment cannot expose issuance after a newer matching assessment supersedes it');
  'an older passed assessment cannot expose issuance after a newer matching assessment supersedes it');
assert.match(panel, /characterId: record\.candidateCharacterId/u);
assert.match(panel, /professionDefinitionId: record\.professionDefinitionId/u);
assert.match(panel, /qualificationId: record\.qualificationId/u);
assert.match(panel, /issuerId: record\.issuerId/u);
assert.match(panel, /credentialId: makeCredentialId\('credential'\)/u);
assert.match(panel, /requestId: makeCredentialId\('request'\)/u);
assert.match(panel, /resolveProfessionQualificationCredentialStatusV1/u,
  'an already-active Character credential must not expose a duplicate issuance action');
assert.match(panel, /重新核验并签发资格/u);
assert.match(panel, /考核引用 ID 不会被当作资格证明/u,
  'manual assessment references must not be represented as qualification evidence');
assert.match(panel, /result\.status !== 'ISSUED'/u,
  'BLOCKED, UNKNOWN and CONFLICT outcomes must be surfaced rather than shown as success');
assert.match(service, /resolveProfessionQualificationEvidenceV1/u);
assert.match(service, /executeAuthoritativeMutation/u);
assert.doesNotMatch(panel, /_internal_updateCharacter/u,
  'the panel cannot bypass the credential issuance service or Character write boundary');
assert.match(assessmentUi, /通过\/未通过由资格定义的最低分数策略计算/u,
  'the existing assessment pass/fail authority must remain intact');

console.log('PRE-09/V523-03 credential issuance UI authority and evidence-boundary tests passed');
