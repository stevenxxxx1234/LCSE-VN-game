import assert from 'node:assert/strict';
import Module from 'node:module';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === './saveBundlePreflight') return { preflightAndMigrateSaveOwnership: data => data };
  if (request === './lcse/persistence') return { normalizeLcseRuntimeSnapshot: value => value, validateLcseRuntimeSnapshot: () => ({ valid: true }) };
  if (request === './worldTickRuntime') return { validateWorldTickRuntimeState: () => ({ valid: true }) };
  return originalLoad.call(this, request, parent, isMain);
};
try {
  const save = require('../.test-build/domain/saveBundleContract.js');
  const registry = require('../.test-build/domain/professionQualificationIssuerRegistry.js');
  const issuerId = 'faction:v520:save';
  const countries = [{
    id: 'country:v520:save', name: 'Northland', description: '',
    factions: [{ id: issuerId, name: 'North Professional Institute', tier: 1, description: '', leader: '', members: [], roleAssignments: [], assets: { currency: 0 }, diplomacy: [] }],
    cities: [],
  }];
  const baseWorld = extra => JSON.stringify({ state: {
    worldEvents: [], countries, cultivationSystemMap: {}, ...extra,
  }, version: 0 });
  const makeBundle = extra => save.createSaveBundle({ data: {
    visualNovelWorldState_v2: baseWorld(extra),
    visualNovelGameState_v9: JSON.stringify({ state: { storyHistory: [], gameTimeInHours: 5, worldVersion: 1 }, version: 1 }),
  }, gameSchemaVersion: save.CURRENT_GAME_SCHEMA_VERSION, createdAt: '2026-12-27T00:00:00.000Z' });

  const legacy = save.validateSaveBundle(makeBundle({}));
  assert.equal(legacy.ok, true, legacy.error || 'legacy WorldState without issuer registry remains compatible');

  const empty = registry.createEmptyProfessionQualificationIssuerRegistryStateV1();
  const emptyValid = save.validateSaveBundle(makeBundle({ professionQualificationIssuerRegistry: empty }));
  assert.equal(emptyValid.ok, true, emptyValid.error || 'empty issuer registry persists');

  const accredited = registry.appendProfessionQualificationIssuerRegistryEventV1(empty, {
    action: 'register', issuerId, issuerKind: 'school', expectedRegistryRevision: 0,
    actorCharacterId: 'character:v520:admin', atWorldHours: 1, reason: 'Save test issuer',
    requestId: 'req:v520:save1',
  }, countries);
  const withAccredited = registry.appendProfessionQualificationIssuerRegistryEventV1(accredited, {
    action: 'accredit', issuerId, expectedRegistryRevision: 1, expectedIssuerVersion: 1,
    actorCharacterId: 'character:v520:admin', atWorldHours: 2, reason: 'Save test accreditation',
    requestId: 'req:v520:save2',
  }, countries);
  const valid = save.validateSaveBundle(makeBundle({ professionQualificationIssuerRegistry: withAccredited }));
  assert.equal(valid.ok, true, valid.error || 'registered and accredited issuer history survives SaveBundle validation');

  const missingFaction = structuredClone(withAccredited);
  const invalid = save.validateSaveBundle(makeBundle({
    professionQualificationIssuerRegistry: missingFaction,
    countries: [],
  }));
  assert.equal(invalid.ok, false, 'issuer history cannot point to a missing Faction identity');

  const nullState = save.validateSaveBundle(makeBundle({ professionQualificationIssuerRegistry: null }));
  assert.equal(nullState.ok, false, 'null issuer registry must fail closed');

  console.log('PRE-09/V520-01 issuer registry SaveBundle persistence, legacy compatibility and Faction reference closure — PASS');
} finally {
  Module._load = originalLoad;
}
