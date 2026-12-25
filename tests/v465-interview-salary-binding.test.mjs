import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { bindPlayerInterviewSalaryQuoteV1: bind } = require('../.test-build/domain/playerJobInterviewSalaryPolicy.js');
const result = { roundNumber: 2, outcome: 'passed', requestFingerprint: 'result-2',
  threshold: { finalOutcome: true, roundOutcome: 'passed', compositeScore: 75 },
  professionFit: { jobs: [{ jobOpeningId: 'job-a' }, { jobOpeningId: 'job-b' }] } };
const progress = { status: 'passed', currentRound: 2, maximumRounds: 7,
  rounds: [{ roundNumber: 1 }, { roundNumber: 2, result }],
  decisions: [{ roundNumber: 2, decision: 'finish-now', resultRequestFingerprint: 'result-2' }] };
const input = { progress, selectedJobOpeningIds: ['job-a','job-b'], opening: { id: 'job-a', annualSalary: 12000 } };
assert.equal(bind(input).quotedAnnualSalary, 13200);
assert.equal(bind(input).jobOpeningId, 'job-a');
assert.equal(bind(input).resultRequestFingerprint, 'result-2');
assert.equal(bind({ ...input, opening: { id: 'job-b', annualSalary: 24000 } }).quotedAnnualSalary, 26400);
assert.throws(() => bind({ ...input, progress: { ...progress, status: 'continued' } }), /FINISH_REQUIRED/);
assert.throws(() => bind({ ...input, progress: { ...progress, decisions: [] } }), /FINISH_REQUIRED/);
assert.throws(() => bind({ ...input, progress: { ...progress, decisions: [{ ...progress.decisions[0], resultRequestFingerprint: 'old' }] } }), /FINISH_REQUIRED/);
assert.throws(() => bind({ ...input, selectedJobOpeningIds: ['job-b'] }), /JOB_MISMATCH/);
assert.throws(() => bind({ ...input, opening: { id: 'job-c', annualSalary: 100 } }), /JOB_MISMATCH/);
assert.throws(() => bind({ ...input, progress: { ...progress, rounds: [{ roundNumber: 2, result }, { roundNumber: 2, result }] } }), /FINISH_REQUIRED/);
console.log('V465 finished-round and selected-job salary binding — PASS');
