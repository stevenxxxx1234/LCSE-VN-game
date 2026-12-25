import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { quotePlayerInterviewSalaryV1: quote } = require('../.test-build/domain/playerJobInterviewSalaryPolicy.js');
const passed = (score, roundNumber = 1) => ({
  roundNumber, outcome: 'passed', threshold: { finalOutcome: true, roundOutcome: 'passed', compositeScore: score },
});
assert.deepEqual(quote(12000, passed(50)), {
  policyVersion: 'pre10-salary-quote-v1', baseAnnualSalary: 12000,
  minimumAnnualSalary: 9600, maximumAnnualSalary: 14400, quotedAnnualSalary: 12000, score: 50, roundNumber: 1,
});
assert.equal(quote(12000, passed(0)).quotedAnnualSalary, 9600);
assert.equal(quote(12000, passed(100, 7)).quotedAnnualSalary, 14400);
assert.ok(quote(12000, passed(80)).quotedAnnualSalary > quote(12000, passed(60)).quotedAnnualSalary);
assert.equal(quote(0, passed(75)).quotedAnnualSalary, 0);
const max = quote(Number.MAX_SAFE_INTEGER, passed(100));
assert.equal(max.maximumAnnualSalary, Number.MAX_SAFE_INTEGER);
assert.ok(Number.isSafeInteger(max.quotedAnnualSalary));
for (const base of [-1, 1.2, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
  assert.throws(() => quote(base, passed(50)), /BASE_INVALID/);
for (const round of [0, 8, 1.5])
  assert.throws(() => quote(12000, passed(50, round)), /PASSED_ROUND/);
assert.throws(() => quote(12000, { ...passed(50), outcome: 'failed' }), /PASSED_ROUND/);
assert.throws(() => quote(12000, { ...passed(50), threshold: { ...passed(50).threshold, finalOutcome: false } }), /PASSED_ROUND/);
for (const score of [-1, 101, NaN, Infinity])
  assert.throws(() => quote(12000, passed(score)), /SCORE_INVALID/);
console.log('V464 salary quotation policy — PASS');
