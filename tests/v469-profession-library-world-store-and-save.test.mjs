import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import Module from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === './saveBundlePreflight') return { preflightAndMigrateSaveOwnership: data => data };
  if (request === './lcse/persistence') return {
    normalizeLcseRuntimeSnapshot: value => value,
    validateLcseRuntimeSnapshot: () => ({ valid: true }),
  };
  if (request === './worldTickRuntime') return { validateWorldTickRuntimeState: () => ({ valid: true }) };
  return originalLoad.call(this, request, parent, isMain);
};

try {
  const contract = require('../.test-build/domain/saveBundleContract.js');
  const catalog = require('../.test-build/domain/professionDefinitionCatalog.js');
  const library = require('../.test-build/domain/professionDefinitionLibrary.js');

  const state = library.createEmptyProfessionDefinitionLibraryStateV1();
  const seed = catalog.getProfessionDefinitionByIdV1('profession.life.legal-services');
  const custom = {
    ...seed,
    id: 'profession.custom.v469-contracts',
    displayName: '合同合规专员',
    definitionVersion: 1,
    lifecycle: 'template',
    provenance: {
      sourceKind: 'player-authored',
      sourceId: 'profession.custom.v469-contracts',
      createdUnderCatalogVersion: 1,
    },
  };
  const persistedLibrary = library.createProfessionDefinitionV1(state, {
    definition: custom, source: 'manual', createdAtWorldHours: 240,
  });
  assert.deepEqual(library.validateProfessionDefinitionLibraryStateV1(persistedLibrary), []);
  assert.equal(persistedLibrary.revision, 1);

  const world = (patch = {}) => JSON.stringify({
    state: {
      worldEvents: [],
      countries: [],
      cultivationSystemMap: {},
      ...patch,
    },
    version: 0,
  });
  const makeBundle = worldRaw => contract.createSaveBundle({
    data: {
      visualNovelWorldState_v2: worldRaw,
      visualNovelGameState_v9: JSON.stringify({
        state: { storyHistory: [], gameTimeInHours: 240, worldVersion: 3 },
        version: 1,
      }),
    },
    gameSchemaVersion: contract.CURRENT_GAME_SCHEMA_VERSION,
    createdAt: '2026-12-26T00:00:00.000Z',
  });

  const validBundle = makeBundle(world({ professionDefinitionLibrary: persistedLibrary }));
  const valid = contract.validateSaveBundle(validBundle);
  assert.equal(valid.ok, true, valid.error || 'valid profession library should be export/import safe');
  const replacement = contract.createSaveReplacementData(valid.bundle);
  const restoredWorld = JSON.parse(replacement.visualNovelWorldState_v2);
  assert.deepEqual(restoredWorld.state.professionDefinitionLibrary, persistedLibrary);
  assert.deepEqual(
    library.validateProfessionDefinitionLibraryStateV1(restoredWorld.state.professionDefinitionLibrary), [],
  );

  const emptyBundle = makeBundle(world({ professionDefinitionLibrary: state }));
  assert.equal(contract.validateSaveBundle(emptyBundle).ok, true);
  const legacyBundle = makeBundle(world());
  assert.equal(contract.validateSaveBundle(legacyBundle).ok, true,
    'legacy world-state save without PRE-09 Profession Library remains valid');
  const legacyRestored = contract.createSaveReplacementData(legacyBundle);
  assert.equal(JSON.parse(legacyRestored.visualNovelWorldState_v2).state.professionDefinitionLibrary, undefined);

  assert.throws(() => makeBundle(world({ professionDefinitionLibrary: null })), /professionDefinitionLibrary/);
  assert.throws(() => makeBundle(world({ professionDefinitionLibrary: [] })), /professionDefinitionLibrary|职业定义库存档无效/);

  const corruptHistory = structuredClone(persistedLibrary);
  corruptHistory.records[0].recordId = 'profession.custom.v469-contracts@2';
  assert.throws(() => makeBundle(world({ professionDefinitionLibrary: corruptHistory })), /professionDefinitionLibrary|字段格式无效|职业定义库存档无效/);

  const badRevision = { ...persistedLibrary, revision: -1 };
  assert.throws(() => makeBundle(world({ professionDefinitionLibrary: badRevision })), /professionDefinitionLibrary|字段格式无效|职业定义库存档无效/);

  const tampered = {
    ...validBundle,
    data: { ...validBundle.data, visualNovelWorldState_v2: world({ professionDefinitionLibrary: badRevision }) },
  };
  const { checksum: _oldChecksum, ...unsigned } = tampered;
  const withCorrectChecksum = { ...unsigned, checksum: contract.calculateSaveBundleChecksum(unsigned) };
  const rejected = contract.validateSaveBundle(withCorrectChecksum);
  assert.equal(rejected.ok, false);
  assert.match(rejected.error, /professionDefinitionLibrary|字段格式无效|职业定义库存档无效/);

  const storeSource = readFileSync(new URL('../stores/useWorldStore.ts', import.meta.url), 'utf8');
  const commandSource = readFileSync(new URL('../domain/gameCommand.ts', import.meta.url), 'utf8');
  assert.ok(storeSource.includes("professionDefinitionLibrary: createEmptyProfessionDefinitionLibraryStateV1()"));
  for (const method of [
    'createProfessionDefinition:', 'createProfessionDefinitionsBulk:',
    'updateProfessionDefinition:', 'duplicateProfessionDefinition:', 'retireProfessionDefinition:',
  ]) assert.ok(storeSource.includes(method), method);
  for (const command of [
    'world.profession-library.create', 'world.profession-library.bulk-create',
    'world.profession-library.update', 'world.profession-library.duplicate', 'world.profession-library.retire',
  ]) {
    assert.ok(storeSource.includes(command), command);
    assert.ok(commandSource.includes("'" + command + "'"), command);
  }
  assert.ok(storeSource.includes('commitWorldCommand('), 'profession mutations must use existing authoritative world mutation boundary');
  assert.ok(storeSource.includes('PROFESSION_LIBRARY_REVISION_CONFLICT'));
  assert.ok(storeSource.includes('PROFESSION_LIBRARY_CREATE_READBACK_MISMATCH'));
  assert.ok(storeSource.includes('PROFESSION_LIBRARY_BULK_CREATE_READBACK_MISMATCH'));
  assert.ok(storeSource.includes('PROFESSION_LIBRARY_UPDATE_READBACK_MISMATCH'));
  assert.ok(storeSource.includes('PROFESSION_LIBRARY_DUPLICATE_READBACK_MISMATCH'));
  assert.ok(storeSource.includes('PROFESSION_LIBRARY_RETIRE_READBACK_MISMATCH'));

  const saveSource = readFileSync(new URL('../domain/saveBundleContract.ts', import.meta.url), 'utf8');
  assert.ok(saveSource.includes("optionalShape('professionDefinitionLibrary'"));
  assert.ok(saveSource.includes('validateProfessionDefinitionLibraryStateV1'));

  console.log('V469 Profession Library authoritative WorldStore CRUD + SaveBundle round-trip/legacy validation — PASS');
} finally {
  Module._load = originalLoad;
}
