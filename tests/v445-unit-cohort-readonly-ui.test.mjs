import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const component = readFileSync(new URL('../components/FactionUnitCohortPanel.tsx', import.meta.url), 'utf8');
const screen = readFileSync(new URL('../components/FactionScreen.tsx', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../domain/factionCohortRules.ts', import.meta.url), 'utf8');

assert.ok(component.includes('selectUnitCohortIndividuals'));
assert.ok(component.includes('UnitCohortIndividualSelectionFilterV1'));
assert.ok(component.includes('minimumMilitaryRank'));
assert.ok(component.includes('unitCategories'));
assert.ok(component.includes('combatRoles'));
assert.ok(component.includes('equipmentSetIds'));
assert.ok(component.includes('supplyStatuses'));
assert.ok(component.includes('minimumAptitudes'));
assert.ok(component.includes('minimumCombatStats'));
assert.ok(component.includes('matchedCount'));
assert.ok(component.includes('unprofiledCount'));
assert.ok(component.includes('selectionIndexComplete'));
assert.ok(component.includes('未画像人数'));
assert.ok(component.includes('补给危急'));
assert.ok(component.includes('不招募、个体化、调整装备或扣除补给'));

assert.ok(screen.includes("import FactionUnitCohortPanel from './FactionUnitCohortPanel';"));
assert.ok(screen.includes('<FactionUnitCohortPanel faction={selectedFaction} />'));
assert.ok(rules.includes('export function selectUnitCohortIndividuals('));

// This first UI slice is deliberately a read-only query projection. Military
// equipment, medicine, salary, enlistment and individualization remain owned
// by future authoritative domain operations, not by this presentation panel.
for (const forbidden of [
  'executeAuthoritativeMutation',
  'materializeMemberCohortIndividual',
  'materializeUnitCohortIndividual',
  'useCharacterStore',
  'useWorldStore.getState()',
  '.setState(',
]) {
  assert.ok(!component.includes(forbidden), `read-only panel must not perform world mutations: ${forbidden}`);
}

console.log('V445 read-only UnitCohort roster and joint-profile selector UI integration — PASS');
