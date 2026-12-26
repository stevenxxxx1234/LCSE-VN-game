import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/factionOrganizationStructureRules.js');

const faction = (id, extra = {}) => ({
  id, name: id, tier: 1, description: '', leader: '', members: [],
  roleAssignments: [], enrollments: [], assets: { currency: 0 }, diplomacy: [],
  ...extra,
});
const structure = (extra = {}) => ({
  schemaVersion: 1, nodeKind: 'headquarters', controlMode: 'none',
  controllerFactionIds: [], equityHoldings: [], ...extra,
});
const targetId = 'faction:v502:target';
const parent = faction('faction:v502:parent', {
  organizationStructure: structure({ nodeKind: 'branch', parentFactionId: targetId,
    controlMode: 'operational', controllerFactionIds: [targetId] }),
});
const controller = faction('faction:v502:controller', {
  organizationStructure: structure({ controllerFactionIds: [targetId], controlMode: 'governance' }),
});
const equity = faction('faction:v502:equity', {
  organizationStructure: structure({ equityHoldings: [
    { holderKind: 'faction', holderId: targetId, shareBasisPoints: 2_500 },
  ] }),
});
const headquarters = faction('faction:v502:headquarters', { headquartersFactionId: targetId });
const diplomatic = faction('faction:v502:diplomatic', {
  diplomacy: [{ targetFactionId: targetId, relation: 'neutral' }],
});
const world = [{
  id: 'country:v502:one', name: 'One', description: '',
  factions: [faction(targetId), parent, controller, equity, headquarters, diplomatic], cities: [],
}];
const blockers = rules.findFactionOrganizationReferenceBlockers(world, targetId);
assert.deepEqual(blockers.map(row => [row.sourceFactionId, row.relationKind]), [
  [parent.id, 'controller'], [parent.id, 'parent'], [controller.id, 'controller'],
  [diplomatic.id, 'diplomacy-target'], [equity.id, 'equity-holder'], [headquarters.id, 'headquarters'],
].sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1])));
assert.equal(rules.findFactionOrganizationReferenceBlockers(world, 'faction:v502:unreferenced').length, 0);
assert.throws(() => rules.findFactionOrganizationReferenceBlockers(world, ''),
  /FACTION_ORGANIZATION_REFERENCE_TARGET_INVALID/u);

const service = fs.readFileSync('services/factionIdentityService.ts', 'utf8');
const start = service.indexOf('export async function deleteFactionOrganization');
const end = service.indexOf('\n}', start);
const body = service.slice(start, end);
assert.match(body, /findFactionOrganizationReferenceBlockers\(countries, factionId\)/u);
assert.ok(body.indexOf('findFactionOrganizationReferenceBlockers') < body.indexOf('removeWorldFaction'));
console.log('V502 PRE-08 faction delete reference guard — PASS');
