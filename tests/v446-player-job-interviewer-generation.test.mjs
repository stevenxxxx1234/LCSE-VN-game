import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/playerJobInterviewRules.js');

const context = {
  applicationId: 'faction-admission:v446:application-001',
  factionId: 'faction:v446:company',
  factionName: '明辉商贸公司',
  organizationType: 'company',
  factionDescription: '从事商业运营、管理与技术服务。',
  jobOpeningId: 'job:v446:operations-manager',
  jobTitle: '运营管理专员',
  jobDescription: '负责运营流程、部门协调与业务执行。',
  interviewerPreferenceText: '希望有熟悉运营管理、成本控制和团队协作的面试官。',
  existingCharacterNames: ['主角', '现有主管'],
};
const raw = [
  { index: 0, name: '周启明', gender: '男性', age: 36, interviewRole: '运营管理评估', departmentPerspective: '综合运营部门', profileSeed: '成年运营主管候选人，熟悉跨部门流程与团队协调。', selectionRationale: '能够评估岗位要求中的流程组织和协作能力。' },
  { index: 1, name: '顾清岚', gender: '女性', age: 32, interviewRole: '成本与资源评估', departmentPerspective: '财务管理部门', profileSeed: '成年财务管理候选人，注重成本核算、预算与资源配置。', selectionRationale: '能够从成本与资源约束角度评估申请者。' },
  { index: 2, name: '沈致远', gender: '男性', age: 36, interviewRole: '业务执行评估', departmentPerspective: '业务执行部门', profileSeed: '成年业务主管候选人，重视执行计划、风险控制和交付质量。', selectionRationale: '能够检验策略是否可执行并符合业务目标。' },
];

const normalizedContext = rules.validatePlayerJobInterviewGenerationContextV1(context);
assert.equal(normalizedContext.applicationId, context.applicationId);
assert.equal(normalizedContext.existingCharacterNames.length, 2);

const candidates = rules.validatePlayerJobInterviewerCandidateSeedsV1(raw, normalizedContext);
assert.equal(candidates.length, 3);
assert.deepEqual(candidates.map(row => row.ordinal), [1, 2, 3]);
assert.ok(candidates.every(row => row.candidateId.startsWith('player-job-interviewer:')));
assert.deepEqual(candidates.map(row => row.gender), ['男性', '女性', '男性']);
assert.equal(new Set(candidates.map(row => row.candidateId)).size, 3);
assert.equal(candidates[1].name, '顾清岚');
assert.ok(candidates.every(row => row.age >= 18 && row.age <= 150));

// Player selection supports one, two or all three candidates.
for (const count of [1, 2, 3]) {
  const result = rules.validatePlayerJobInterviewerSelectionV1(
    candidates.map(row => row.candidateId),
    candidates.slice(0, count).map(row => row.candidateId),
  );
  assert.equal(result.ok, true);
  assert.equal(result.selectedCandidateIds.length, count);
}
assert.ok(rules.validatePlayerJobInterviewerSelectionV1(
  candidates.map(row => row.candidateId), [],
).errors.includes('PLAYER_JOB_INTERVIEW_SELECTION_COUNT_OR_DUPLICATE_INVALID'));
assert.ok(rules.validatePlayerJobInterviewerSelectionV1(
  candidates.map(row => row.candidateId), [candidates[0].candidateId, candidates[0].candidateId],
).errors.includes('PLAYER_JOB_INTERVIEW_SELECTION_COUNT_OR_DUPLICATE_INVALID'));
assert.ok(rules.validatePlayerJobInterviewerSelectionV1(
  candidates.map(row => row.candidateId), ['player-job-interviewer:unknown'],
).errors.includes('PLAYER_JOB_INTERVIEW_SELECTED_CANDIDATE_UNKNOWN'));

// Fail closed on malformed, duplicate, conflicting, prohibited or over-privileged output.
assert.throws(() => rules.validatePlayerJobInterviewerCandidateSeedsV1(raw.slice(0, 2), context),
  /CANDIDATE_COUNT_INVALID/);
assert.throws(() => rules.validatePlayerJobInterviewerCandidateSeedsV1([
  raw[0], { ...raw[1], name: raw[0].name }, raw[2],
], context), /CANDIDATE_NAME_COLLISION/);
assert.throws(() => rules.validatePlayerJobInterviewerCandidateSeedsV1([
  raw[0], { ...raw[1], index: 0 }, raw[2],
], context), /CANDIDATE_INDEX_INVALID/);
assert.throws(() => rules.validatePlayerJobInterviewerCandidateSeedsV1([
  raw[0], { ...raw[1], gender: '未知' }, raw[2],
], context), /CANDIDATE_GENDER_INVALID/);
assert.throws(() => rules.validatePlayerJobInterviewerCandidateSeedsV1([
  raw[0], { ...raw[1], age: 17 }, raw[2],
], context), /CANDIDATE_AGE_INVALID/);
assert.throws(() => rules.validatePlayerJobInterviewerCandidateSeedsV1([
  raw[0], { ...raw[1], name: '现有主管' }, raw[2],
], context), /CANDIDATE_NAME_COLLISION/);
assert.throws(() => rules.validatePlayerJobInterviewerCandidateSeedsV1([
  raw[0], { ...raw[1], profileSeed: '此候选人以妖兽背景为特色' }, raw[2],
], context), error => error?.code === 'WORLD_CONTENT_POLICY_VIOLATION');
assert.throws(() => rules.validatePlayerJobInterviewGenerationContextV1({
  ...context, applicantStrategyText: 'not an allowed schema field',
}), /CONTEXT_UNKNOWN_FIELD/);
assert.throws(() => rules.validatePlayerJobInterviewGenerationContextV1({
  ...context, existingCharacterNames: ['旧名', '旧名'],
}), /EXISTING_NAME_HINTS_DUPLICATE/);

console.log('V446 interviewer draft schema, exact three candidates, 1–3 selection and content-policy gates — PASS');
