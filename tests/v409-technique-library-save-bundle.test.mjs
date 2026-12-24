import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import Module from 'node:module';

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
  const library = require('../.test-build/domain/techniqueLibraryRules.js');
  const examples = require('../.test-build/domain/techniqueTemplateExamples.js');

  const definition = library.buildTechniqueDefinition({
    definitionId: 'techdef:v409:save-roundtrip',
    definitionVersion: 1,
    name: '存档归元心诀',
    description: '通过调息提升自身修炼，不改变角色当前运行等阶。',
    category: 'technique',
    subCategory: '主修心法',
    potentialTier: 7,
    qualityTier: 4,
    effectMode: 'state',
    effectScope: 'cultivation',
    createdAtWorldHours: 96,
  });
  const example = examples.createTechniqueTemplateExampleRecord({
    exampleId: 'tech-example:v409:save-roundtrip',
    kind: 'standard',
    title: '存档测试范例',
    input: {
      name: '存档测试心诀',
      description: '作为可编辑版本化范例参与存档。',
      category: 'technique',
      subCategory: '主修心法',
      potentialTier: 5,
      qualityTier: 3,
      effectMode: 'state',
      effectScope: 'cultivation',
      femaleOnly: false,
      dualCultivation: false,
      femaleNpcOnly: false,
    },
    createdAtWorldHours: 96,
  });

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
        state: { storyHistory: [], gameTimeInHours: 96, worldVersion: 1 },
        version: 1,
      }),
    },
    gameSchemaVersion: contract.CURRENT_GAME_SCHEMA_VERSION,
    createdAt: '2026-12-24T00:00:00.000Z',
  });

  const validWorld = world({
    techniqueLibrary: [definition],
    techniqueTemplateExamples: [example],
  });
  const bundle = makeBundle(validWorld);
  const valid = contract.validateSaveBundle(bundle);
  assert.equal(valid.ok, true, valid.error || 'new technique library/example records should survive a complete save bundle round-trip');
  const replacement = contract.createSaveReplacementData(valid.bundle);
  const roundTripWorld = JSON.parse(replacement.visualNovelWorldState_v2);
  assert.equal(roundTripWorld.state.techniqueLibrary[0].definitionId, definition.definitionId);
  assert.equal(roundTripWorld.state.techniqueTemplateExamples[0].exampleId, example.exampleId);

  const legacyWorld = makeBundle(world());
  assert.equal(contract.validateSaveBundle(legacyWorld).ok, true,
    'older world saves that omit PRE-03 fields remain backward compatible');
  const legacyReplacement = contract.createSaveReplacementData(legacyWorld);
  const legacyWorldState = JSON.parse(legacyReplacement.visualNovelWorldState_v2);
  assert.equal(legacyWorldState.state.techniqueLibrary, undefined);
  assert.equal(legacyWorldState.state.techniqueTemplateExamples, undefined);

  assert.throws(() => makeBundle(world({ techniqueLibrary: {} })), /techniqueLibrary/);
  assert.throws(() => makeBundle(world({ techniqueTemplateExamples: null })), /techniqueTemplateExamples/);
  assert.throws(() => makeBundle(world({ techniqueLibrary: [
    definition, { ...definition, effectProfile: { cultivationGrowthBonusBps: 999999 } },
  ] })), /功法库定义无效/);
  assert.throws(() => makeBundle(world({ techniqueLibrary: [definition, { ...definition }] })), /重复定义版本/);
  assert.throws(() => makeBundle(world({ techniqueTemplateExamples: [
    example, { ...example, input: { ...example.input, dualCultivation: true } },
  ] })), /功法范例无效/);
  assert.throws(() => makeBundle(world({ techniqueTemplateExamples: [
    example, { ...example },
  ] })), /重复版本/);

  const tampered = { ...bundle, data: {
    ...bundle.data,
    visualNovelWorldState_v2: world({
      techniqueLibrary: [{ ...definition, effectProfile: { cultivationGrowthBonusBps: 999999 } }],
      techniqueTemplateExamples: [example],
    }),
  } };
  const { checksum: _oldChecksum, ...unsigned } = tampered;
  const tamperedWithChecksum = {
    ...unsigned,
    checksum: contract.calculateSaveBundleChecksum(unsigned),
  };
  const rejected = contract.validateSaveBundle(tamperedWithChecksum);
  assert.equal(rejected.ok, false);
  assert.match(rejected.error, /功法库定义无效/);

  console.log('V409 save bundle import/export validates PRE-03 library and examples while preserving legacy omission — PASS');
} finally {
  Module._load = originalLoad;
}
