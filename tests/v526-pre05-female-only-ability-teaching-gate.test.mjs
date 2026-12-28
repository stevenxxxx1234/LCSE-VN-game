import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../services/abilityService.ts', import.meta.url), 'utf8');
const start = source.indexOf('export async function teachAbility(');
const end = source.indexOf('\n}', start);
assert.ok(start >= 0 && end > start, 'teachAbility service entry point must remain identifiable');
const body = source.slice(start, end);

const preflight = body.indexOf('assertDualCultivationAccess(teacher, ability)');
const mutation = body.indexOf('assertDualCultivationAccess(currentTeacher, latestAbility)');
const recipientLearning = body.indexOf('validateAbilityLearning(ability, buildAbilityLearningContext(recipient');
assert.ok(preflight >= 0 && preflight < recipientLearning,
  'the teaching actor must pass female-only eligibility before any teaching interaction is initiated');
assert.ok(mutation > preflight,
  'the teaching actor eligibility must be revalidated against authoritative state inside the command mutation');
assert.ok(body.includes('validateAbilityLearning(latestAbility, buildAbilityLearningContext(target'),
  'recipient learning eligibility remains independently validated at commit time');
assert.ok(body.includes('origin: \'ability:teach\''),
  'the established teaching command identity and transaction boundary remain unchanged');

console.log('PRE-05/V526-01 female-only ability teaching actor gate — PASS');
