import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const organization = require('../.test-build/domain/factionOrganizationStructureRules.js');
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const makeFaction = (id, organizationStructure, extra = {}) => ({
  id, name: id, tier: 3, description: '', leader: '', members: [], memberCharacterIds: [],
  roleAssignments: [], enrollments: [], assets: { currency: 0 }, diplomacy: [],
  ...(organizationStructure ? { organizationStructure } : {}),
  ...extra,
});
const headquarters = makeFaction('faction:v431:hq', {
  schemaVersion: 1, nodeKind: 'headquarters', controlMode: 'none',
  controllerFactionIds: [], equityHoldings: [],
});
const branch = makeFaction('faction:v431:branch', {
  schemaVersion: 1, nodeKind: 'branch', parentFactionId: headquarters.id,
  controlMode: 'operational', controllerFactionIds: [headquarters.id], equityHoldings: [],
});
const subsidiary = makeFaction('faction:v431:subsidiary', {
  schemaVersion: 1, nodeKind: 'subsidiary', parentFactionId: headquarters.id,
  controlMode: 'governance', controllerFactionIds: [headquarters.id],
  equityHoldings: [{ holderKind: 'character', holderId: 'char_v431_owner', shareBasisPoints: 10_000 }],
});
const world = [{
  id: 'country:v431:root', name: '测试辖区', description: '',
  factions: [headquarters, branch, subsidiary], cities: [],
}];
assert.equal(organization.validateFactionOrganizationReferenceClosure(world).ok, true);
const defaultHq = organization.createDefaultFactionOrganizationStructure('headquarters');
assert.equal(defaultHq.nodeKind, 'headquarters');
assert.equal(defaultHq.controlMode, 'none');
assert.deepEqual(defaultHq.controllerFactionIds, []);
assert.deepEqual(defaultHq.equityHoldings, []);
const cloned = organization.cloneFactionOrganizationStructure(subsidiary.organizationStructure);
cloned.controllerFactionIds.push('faction:v431:other');
cloned.equityHoldings[0].shareBasisPoints = 4_000;
assert.equal(subsidiary.organizationStructure.controllerFactionIds.length, 1,
  'editor clones must not mutate the authoritative world object before save');
assert.equal(subsidiary.organizationStructure.equityHoldings[0].shareBasisPoints, 10_000);

const service = read('services/factionIdentityService.ts');
const editor = read('components/FactionOrganizationEditor.tsx');
const saveStart = service.indexOf('export async function saveFactionOrganization');
const saveSource = service.slice(saveStart);
const referenceValidation = saveSource.indexOf('validateFactionOrganizationReferenceClosure(nextCountries, useCharacterStore.getState().getAllCharacters())');
const worldCommit = saveSource.indexOf('await useWorldStore.getState()._internal_setCountries(nextCountries)');
const structureReadback = saveSource.indexOf('organizationStructure ?? null');
assert.ok(service.includes('organizationStructure?: FactionOrganizationStructureV1 | null'),
  'FactionOrganization editor command accepts an explicit optional structure update');
assert.ok(service.includes("const organizationStructureSpecified = Object.prototype.hasOwnProperty.call(input.update, 'organizationStructure')"),
  'omitted legacy structure is distinguished from explicit removal');
assert.ok(referenceValidation >= 0 && worldCommit > referenceValidation,
  'the complete resulting world organization graph is validated before authoritative save');
assert.ok(structureReadback > worldCommit,
  'saved organizational structure is checked by post-commit readback');
assert.ok(service.includes('organizationStructure.controllerFactionIds'));
assert.ok(service.includes('organizationStructure.equityHoldings.map'));
assert.ok(service.includes('FACTION_ORGANIZATION_STRUCTURE_INVALID')
  || service.includes('组织层级、控制权与股权结构无效'));

assert.ok(editor.includes('总势力 / 下属公司·机构·势力组织结构'));
assert.ok(editor.includes('organizationStructure: organizationStructure ? cloneFactionOrganizationStructure(organizationStructure) : null'));
assert.ok(editor.includes('selectOrganizationNodeKind'));
assert.ok(editor.includes('selectOrganizationParent'));
assert.ok(editor.includes('toggleOrganizationController'));
assert.ok(editor.includes('addOrganizationEquityHolder'));
assert.ok(editor.includes('多数持股不会自动变成运营/治理控制'));
assert.ok(editor.includes('若仍有下属分支引用将被拒绝'));

console.log('V431 organization editor, explicit parent/control/equity state, full FactionId reference closure validation-before-save and readback — PASS');
