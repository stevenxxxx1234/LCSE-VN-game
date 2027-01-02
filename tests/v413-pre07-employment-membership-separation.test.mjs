import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const professionalService = read('services/professionalService.ts');
const adapter = read('domain/lcse/professionHireAdapter.ts');
const adapterVersion = read('domain/lcse/professionHireAdapterVersion.ts');
const goal = read('domain/goalContractExamples.ts');
const transition = read('domain/transitionSpecificationExamples.ts');
const entry = read('services/lcse/professionHireEntry.ts');
const screen = read('components/FactionScreen.tsx');
const v308 = read('tests/v308-profession-hire-runtime-isolation.test.mjs');

const hireStart = professionalService.indexOf('export async function hireCharacterToFaction');
const hireEnd = professionalService.indexOf('\nexport async function ', hireStart + 1);
assert.ok(hireStart >= 0, 'the authoritative existing hire service remains the entry authority');
const hire = professionalService.slice(hireStart, hireEnd > hireStart ? hireEnd : undefined);
const writeStart = hire.indexOf('// PRE-07: an employment contract is layer C');
const writeEnd = hire.indexOf('preparedHire =', writeStart);
assert.ok(writeStart >= 0 && writeEnd > writeStart, 'the employment-only faction opening mutation is present');
const factionWrite = hire.slice(writeStart, writeEnd);
assert.ok(factionWrite.includes('jobOpenings'));
assert.doesNotMatch(factionWrite, /\bmembers\s*:/,
  'employment must not add a display-name membership projection');
assert.doesNotMatch(factionWrite, /\bmemberCharacterIds\s*:/,
  'employment must not create formal organization membership');
assert.doesNotMatch(factionWrite, /\benrollments\s*:/,
  'employment must not create school enrollment');
assert.ok(factionWrite.includes('if (!committedFaction)'),
  'the world-store faction identity remains authoritatively read back');
assert.ok(factionWrite.includes('committedOpening.openingsRemaining'),
  'the opening capacity still receives a transaction-local readback');

assert.ok(adapter.includes("members: [...(state.faction.members || [])]"));
assert.ok(adapter.includes("memberCharacterIds: [...(state.faction.memberCharacterIds || [])]"));
assert.ok(adapter.includes("enrollments: structuredClone(state.faction.enrollments || [])"),
  'the immutable pre-state records all three independent relationship projections');
assert.ok(adapter.includes("faction.memberCharacterIds || []) === JSON.stringify(beforeFaction.memberCharacterIds || [])"));
assert.ok(adapter.includes("faction.members || []) === JSON.stringify(beforeFaction.members || [])"));
assert.ok(adapter.includes("faction.enrollments || []) === JSON.stringify(beforeFaction.enrollments || [])"));
assert.ok(adapter.includes("'hire.result.membership-unchanged'"));
assert.ok(adapter.includes("'hire.result.enrollment-unchanged'"));
assert.ok(adapter.includes("'hire.result.profession-active'"));
assert.ok(adapter.includes("'hire.result.opening-capacity-decremented'"));

assert.ok(adapterVersion.includes("'2.0.0'"),
  'the adapter version changes because the domain side-effect contract has changed');
assert.ok(goal.includes("goalVersion: 2"));
assert.ok(goal.includes("hire.result.membership-unchanged"));
assert.ok(goal.includes("hire.result.enrollment-unchanged"));
assert.ok(!goal.includes("hire.result.faction-member"));
assert.ok(!goal.includes("hire.result.faction-enrollment"));
assert.ok(transition.includes("transitionVersion: 2"));
assert.ok(transition.includes("hire.readback.membership-unchanged.final"));
assert.ok(transition.includes("hire.readback.enrollment-unchanged.final"));
assert.ok(transition.includes("outputStructureTypes: ['Character.Profession', 'FactionJobOpening.openingsRemaining']"));
assert.ok(!transition.includes("'Faction.memberCharacterIds'"));
assert.ok(!transition.includes("'Faction.enrollments'"));
assert.ok(entry.includes('executeLcseOperation'));
assert.ok(screen.includes('不会自动加入组织成员或学员名册'));
assert.ok(screen.includes('组织成员身份和学员 Enrollment 不会自动改变'));
assert.ok(v308.includes("result.capture.adapterVersion, '2.0.0'"));

console.log('V413 PRE-07 employment is independent from organization membership and student enrollment — PASS');
