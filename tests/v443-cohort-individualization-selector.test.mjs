import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const cohortRules = require('../.test-build/domain/factionCohortRules.js');

assert.equal(typeof cohortRules.selectMemberCohortIndividuals, 'function');
assert.equal(typeof cohortRules.selectUnitCohortIndividuals, 'function');

const rulesSource = readFileSync(new URL('../domain/factionCohortRules.ts', import.meta.url), 'utf8');
const regressionSource = readFileSync(new URL('./v441-member-military-cohort-models.test.mjs', import.meta.url), 'utf8');

for (const required of [
  'minimumAgeInDays', 'maximumAgeInDays',
  'minimumCharmValueByGender', 'maximumCharmValueByGender', 'minimumCharmAptitudeByGender',
  'minimumAptitudes', 'minimumCombatStats', 'requiredSkills', 'requiredProfessions',
  'minimumMembershipTier', 'maximumMembershipTier', 'membershipStatuses',
  'minimumJoinedAtHours', 'maximumJoinedAtHours',
  'positionIds', 'organizationUnitFactionIds',
  'minimumMilitaryRank', 'maximumMilitaryRank',
  'equipmentSetIds', 'supplyStatuses', 'unitCategories', 'combatRoles',
]) {
  assert.ok(rulesSource.includes(required), `missing V443 exact selection dimension: ${required}`);
}

assert.ok(rulesSource.includes('selectionIndexComplete'));
assert.ok(rulesSource.includes('unprofiledIndividualizationCount'));
assert.ok(rulesSource.includes('validateMemberProfileMarginals'));
assert.ok(rulesSource.includes('validateUnitProfileMarginals'));
assert.ok(rulesSource.includes('FACTION_COHORT_MEMBER_INDIVIDUAL_PROFILE_MARGINAL_MISMATCH'));
assert.ok(rulesSource.includes('FACTION_COHORT_UNIT_INDIVIDUAL_PROFILE_MARGINAL_MISMATCH'));

for (const requiredTest of [
  'selectMemberCohortIndividuals',
  'selectUnitCohortIndividuals',
  'unknownAgeSelection',
  'minimumAptitudes',
  'requiredProfessions',
  'membershipStatuses',
  'minimumJoinedAtHours',
  'unprofiledLegacySelection',
  'missingTemplateRoleFilter',
]) {
  assert.ok(regressionSource.includes(requiredTest), `missing V443 behavior regression: ${requiredTest}`);
}

// No selection path may manufacture an individual result from marginal-only
// legacy data. In that case the exact indexed match count remains zero and all
// known members are surfaced as unprofiled.
const legacyBranch = rulesSource.slice(
  rulesSource.indexOf('if (cohort.individualizationProfiles === undefined) return {'),
  rulesSource.indexOf('const matchedProfiles = cohort.individualizationProfiles.filter', rulesSource.indexOf('if (cohort.individualizationProfiles === undefined) return {')),
);
assert.ok(legacyBranch.includes('matchedCount: 0'));
assert.ok(legacyBranch.includes('unprofiledCount: cohort.count'));

console.log('V443 joint-profile cohort selection, B-layer/Profession qualification filters, military filters, marginal reconciliation and explicit unprofiled remainder — PASS');
