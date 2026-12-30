import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const panel = readFileSync(new URL('../components/FactionAdmissionInterviewPanel.tsx', import.meta.url), 'utf8');
const service = readFileSync(new URL('../services/factionAdmissionInterviewService.ts', import.meta.url), 'utf8');
const harness = readFileSync(new URL('./browser/prestage-turn-recovery.mjs', import.meta.url), 'utf8');
const fixture = readFileSync(new URL('./browser/mount-player-job-interview-panel.tsx', import.meta.url), 'utf8');

assert.ok(panel.includes('确认接受全部薪酬报价'));
assert.ok(panel.includes('acceptPlayerInterviewSalaryQuoteForAdmission({'));
assert.ok(panel.includes('正式入职仍须通过 C 层授权审批；当前未建立雇佣合同。'));
assert.ok(service.includes("commandType: 'faction.admission.interview.salary.accept'"));
assert.ok(service.includes('fingerprintPlayerJobInterviewSourceV1'));
assert.ok(service.includes('PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_SOURCE_CHANGED_REQUIRES_REVIEW'));
assert.ok(!service.includes('hireCharacterToFaction'), 'salary acceptance must not directly hire the applicant');
assert.ok(fixture.includes('fingerprintPlayerJobInterviewSourceV1({'));
assert.ok(fixture.includes('roundProgress'));
assert.ok(fixture.includes('salaryAcceptance: application?.playerInterview?.salaryAcceptance ?? null'));
assert.ok(harness.includes('mountPlayerJobInterviewSalaryAcceptanceFixture'));
assert.ok(harness.includes("getByRole('button', { name: '确认接受全部薪酬报价' })"));
assert.ok(harness.includes('V540 applicant salary acceptance must not create an employment contract'));
console.log('PRE-10/V540 browser salary acceptance UI, source-bound quote and no-auto-hire contract boundary — PASS');
