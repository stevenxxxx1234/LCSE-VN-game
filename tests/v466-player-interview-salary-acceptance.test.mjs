import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { assertGameCommandsDeclaredAndRegistered } from './game-command-registration-assertions.mjs';

const require = createRequire(import.meta.url);
const { createPlayerInterviewSalaryAcceptanceV1: create } =
  require('../.test-build/domain/playerJobInterviewSalaryPolicy.js');

const result = {
  outcome: 'passed',
  requestFingerprint: 'result-round-2',
  threshold: { finalOutcome: true, roundOutcome: 'passed', compositeScore: 75 },
  professionFit: { jobs: [{ jobOpeningId: 'job-a' }, { jobOpeningId: 'job-b' }] },
};
const progress = {
  status: 'passed',
  currentRound: 2,
  maximumRounds: 7,
  rounds: [{ roundNumber: 1 }, { roundNumber: 2, result }],
  decisions: [{
    roundNumber: 2,
    decision: 'finish-now',
    requestFingerprint: 'decision-round-2',
    resultRequestFingerprint: 'result-round-2',
  }],
};
const input = {
  requestId: 'salary-accept:v466:001',
  sourceFingerprint: 'source-v466',
  acceptedByCharacterId: 'character-v466-applicant',
  acceptedAtWorldHours: 480.5,
  progress,
  selectedJobOpeningIds: ['job-a', 'job-b'],
  openings: [
    { id: 'job-b', annualSalary: 24000 },
    { id: 'job-a', annualSalary: 12000 },
  ],
};
const receipt = create(input);
assert.equal(receipt.schemaVersion, 1);
assert.equal(receipt.policyVersion, 'pre10-salary-acceptance-v1');
assert.equal(receipt.roundNumber, 2);
assert.equal(receipt.resultRequestFingerprint, 'result-round-2');
assert.equal(receipt.decisionRequestFingerprint, 'decision-round-2');
assert.equal(receipt.acceptedByCharacterId, input.acceptedByCharacterId);
assert.deepEqual(receipt.quotes.map(row => row.jobOpeningId), ['job-a', 'job-b']);
assert.deepEqual(receipt.quotes.map(row => row.quotedAnnualSalary), [13200, 26400]);
assert.deepEqual(receipt.quotes.map(row => row.minimumAnnualSalary), [9600, 19200]);
assert.deepEqual(receipt.quotes.map(row => row.maximumAnnualSalary), [14400, 28800]);
assert.deepEqual(create(input), receipt, 'same evidence creates a deterministic receipt');
assert.notEqual(create({ ...input, acceptedAtWorldHours: 481 }).requestFingerprint, receipt.requestFingerprint);

assert.throws(() => create({ ...input, selectedJobOpeningIds: ['job-a', 'job-a'] }), /JOB_SET_MISMATCH/);
assert.throws(() => create({ ...input, openings: [{ id: 'job-a', annualSalary: 12000 }] }), /JOB_SET_MISMATCH/);
assert.throws(() => create({ ...input, openings: [{ id: 'job-a', annualSalary: 12000 }, { id: 'job-c', annualSalary: 300 }] }), /JOB_SET_MISMATCH/);
assert.throws(() => create({ ...input, acceptedAtWorldHours: -1 }), /INPUT_INVALID/);
assert.throws(() => create({ ...input, sourceFingerprint: '' }), /INPUT_INVALID/);
assert.throws(() => create({ ...input, progress: { ...progress, status: 'continued' } }), /FINISH_REQUIRED/);
assert.throws(() => create({ ...input, progress: { ...progress, decisions: [] } }), /FINISH_REQUIRED/);
assert.throws(() => create({ ...input, progress: { ...progress, decisions: [{ ...progress.decisions[0], requestFingerprint: '' }] } }), /FINISH_REQUIRED/);
assert.throws(() => create({ ...input, progress: { ...progress, rounds: [{ roundNumber: 2, result }, { roundNumber: 2, result }] } }), /FINISH_REQUIRED/);
assert.throws(() => create({ ...input, progress: { ...progress, rounds: [{ roundNumber: 1 }, { roundNumber: 2, result: { ...result, outcome: 'failed' } }] } }), /FINISH_REQUIRED/);

const service = readFileSync(new URL('../services/factionAdmissionInterviewService.ts', import.meta.url), 'utf8');
const admission = readFileSync(new URL('../services/factionAdmissionService.ts', import.meta.url), 'utf8');
const hire = readFileSync(new URL('../services/professionalService.ts', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../components/FactionAdmissionInterviewPanel.tsx', import.meta.url), 'utf8');
const command = readFileSync(new URL('../domain/gameCommand.ts', import.meta.url), 'utf8');

assert.ok(service.includes('acceptPlayerInterviewSalaryQuoteForAdmission'));
assert.ok(service.includes("commandType: 'faction.admission.interview.salary.accept'"));
assert.ok(service.includes('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_SOURCE_CHANGED_REQUIRES_REVIEW'));
assert.ok(service.includes('resolveAcceptedPlayerJobInterviewSalaryQuotesForAdmission'));
assert.ok(service.includes('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_BINDING_MISMATCH'));
assert.ok(admission.includes('resolveAcceptedPlayerInterviewSalaryQuotesForApproval'));
assert.ok(admission.includes('fingerprintPlayerJobInterviewSourceV1'));
assert.ok(!admission.includes("from './factionAdmissionInterviewService'"),
  'existing A/B/C service stays independently loadable in isolated test builds');
assert.ok(admission.includes('annualSalary: acceptedSalaryQuote?.quotedAnnualSalary ?? opening.annualSalary'));
assert.ok(hire.includes('isValidInterviewSalaryQuoteForHire'));
assert.ok(hire.includes('latestSalaryBindingValid'));
assert.ok(hire.includes('latestOpening.annualSalary === input.annualSalary'));
assert.ok(panel.includes('确认接受全部薪酬报价'));
assert.ok(panel.includes('acceptPlayerInterviewSalaryQuoteForAdmission'));
assertGameCommandsDeclaredAndRegistered(command, ["faction.admission.interview.salary.accept"]);
console.log('V466 applicant-accepted final-round/job salary receipt and authorized C-layer hire binding — PASS');
