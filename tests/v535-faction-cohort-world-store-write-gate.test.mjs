import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { validateFactionCohortWorldGraph } = require('../.test-build/domain/factionCohortRules.js');
const worldStoreSource = readFileSync('stores/useWorldStore.ts', 'utf8');
const methodStart = worldStoreSource.lastIndexOf('_internal_setCountries: async countries =>');
assert.ok(methodStart >= 0, 'the authoritative WorldStore country writer exists');
const methodEnd = worldStoreSource.indexOf('createProfessionDefinition: async input =>', methodStart);
assert.ok(methodEnd > methodStart, 'the authoritative country writer has a bounded source region');
const method = worldStoreSource.slice(methodStart, methodEnd);
const normalizeAt = method.indexOf('const normalizedCountries = normalizeWorldGraphIds(safeCountries);');
const preflightAt = method.indexOf('const cohortGraph = validateFactionCohortWorldGraph(normalizedCountries);');
const commitAt = method.indexOf("await commitWorldCommand('world.countries.set'");
const commitRecheckAt = method.indexOf('const latestCohortGraph = validateFactionCohortWorldGraph(normalizedCountries);');
const writeAt = method.indexOf('set({ countries: normalizedCountries });');
assert.ok(normalizeAt >= 0 && preflightAt > normalizeAt && preflightAt < commitAt,
  'the complete normalized world Cohort graph is validated before the authoritative command starts');
assert.ok(commitRecheckAt > commitAt && commitRecheckAt < writeAt,
  'the Cohort graph is revalidated inside the commit callback before countries are written');
assert.ok(method.includes('FACTION_COHORT_WORLD_GRAPH_INVALID'),
  'invalid Cohort graphs fail closed with a stable error prefix');

const legacyWorld = [{
  id: 'country:v535:legacy', name: 'Legacy', description: '', cities: [],
  factions: [{ id: 'faction:v535:legacy', name: 'Legacy faction', description: '' }],
}];
assert.equal(validateFactionCohortWorldGraph(legacyWorld).ok, true,
  'legacy factions without optional Cohort arrays remain valid');
const malformedMemberWorld = [{
  id: 'country:v535:member', name: 'Member', description: '', cities: [],
  factions: [{ id: 'faction:v535:member', name: 'Member faction', description: '', memberCohorts: null }],
}];
assert.equal(validateFactionCohortWorldGraph(malformedMemberWorld).ok, false,
  'malformed MemberCohort collections are rejected by the same canonical validator');
const malformedUnitWorld = [{
  id: 'country:v535:unit', name: 'Unit', description: '', cities: [],
  factions: [{ id: 'faction:v535:unit', name: 'Unit faction', description: '', unitTemplates: [], unitCohorts: [null] }],
}];
assert.equal(validateFactionCohortWorldGraph(malformedUnitWorld).ok, false,
  'malformed UnitCohort rows are rejected by the same canonical validator');

console.log('PRE-07/V535 normalized WorldStore Cohort graph write gate, commit-time recheck and legacy compatibility — PASS');