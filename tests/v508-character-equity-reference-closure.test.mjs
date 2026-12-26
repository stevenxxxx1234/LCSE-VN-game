import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rules = require('../.test-build/domain/factionOrganizationStructureRules.js');

const shareholderId = 'char_v508_shareholder_001';
const missingId = 'char_v508_missing_001';
const faction = {
  id: 'faction:v508:equity-issuer',
  name: 'V508 Equity Issuer',
  tier: 1,
  description: '',
  leader: '',
  members: [],
  assets: { currency: 0 },
  diplomacy: [],
  organizationStructure: {
    schemaVersion: 1,
    nodeKind: 'headquarters',
    controlMode: 'none',
    controllerFactionIds: [],
    equityHoldings: [
      { holderKind: 'character', holderId: shareholderId, shareBasisPoints: 2_500 },
    ],
  },
};
const countries = [{
  id: 'country:v508:root',
  name: 'V508 Country',
  description: '',
  cities: [{ id: 'city:v508:root', name: 'V508 City', population: 0, factions: [faction] }],
}];

assert.equal(
  rules.validateFactionOrganizationReferenceClosure(countries, [{ characterId: shareholderId }]).ok,
  true,
  'a character equity holder resolves against the authoritative CharacterId set',
);
const missingValidation = rules.validateFactionOrganizationReferenceClosure(countries, [{ characterId: 'char_v508_other' }]);
assert.equal(missingValidation.ok, false);
assert.ok(missingValidation.errors.includes('FACTION_ORGANIZATION_EQUITY_CHARACTER_HOLDER_NOT_FOUND'));
assert.deepEqual(
  rules.findCharacterOrganizationReferenceBlockers(countries, shareholderId).map(row => [
    row.sourceFactionId, row.targetCharacterId, row.relationKind,
  ]),
  [[faction.id, shareholderId, 'equity-holder']],
);
assert.deepEqual(rules.findCharacterOrganizationReferenceBlockers(countries, missingId), []);

const identityService = fs.readFileSync('services/factionIdentityService.ts', 'utf8');
assert.match(identityService,
  /validateFactionOrganizationReferenceClosure\(nextCountries, useCharacterStore\.getState\(\)\.getAllCharacters\(\)\)/u,
  'faction edits validate character holders against the single authoritative character store');

const characterStore = fs.readFileSync('stores/useCharacterStore.ts', 'utf8');
const removeStart = characterStore.indexOf('_internal_removeCharacter: (name: string, forcePurge = false) => {');
const removeEnd = characterStore.indexOf('_internal_updateCharacter:', removeStart);
assert.ok(removeStart >= 0 && removeEnd > removeStart);
const removeBody = characterStore.slice(removeStart, removeEnd);
const equityGuardAt = removeBody.indexOf('findCharacterOrganizationReferenceBlockers(');
const removeEntityAt = removeBody.indexOf('ecsManager.removeEntity(');
assert.ok(equityGuardAt >= 0 && removeEntityAt > equityGuardAt,
  'character deletion blocks while organization equity still references its CharacterId');

const preflight = fs.readFileSync('domain/saveBundlePreflight.ts', 'utf8');
assert.ok(preflight.includes('result.characters'), 'main SaveBundle preflight passes its normalized character identity graph');
assert.ok(preflight.includes('ownership.characters'), 'Undo import preflight passes its normalized character identity graph');

const turnTransaction = fs.readFileSync('services/turnTransaction.ts', 'utf8');
const applyStart = turnTransaction.indexOf('async function applySnapshot(');
const normalizedAt = turnTransaction.indexOf('const normalizedSnapshotCharacters =', applyStart);
const validationAt = turnTransaction.indexOf('validateFactionOrganizationReferenceClosure(', normalizedAt);
const mutationAt = turnTransaction.indexOf('ecsManager.fromJSON', applyStart);
assert.ok(applyStart >= 0 && normalizedAt > applyStart && validationAt > normalizedAt && mutationAt > validationAt,
  'runtime Undo restore validates character equity references after deterministic ID migration and before live mutation');

console.log('PRE-08/V508 character equity reference closure, faction mutation, character deletion, SaveBundle, Undo import and runtime restore — PASS');
