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
  const setup = JSON.stringify({
    sparkText: '旧世界模板', storyDirectives: '沿用既有叙事规则',
    template: { worldTitle: '旧版测试世界', characters: [], factions: [], cities: [] },
    templateLibraryRecordId: 'named-template-record-001',
  });
  const legacyFlat = {
    format: 'vn-simulator-legacy-export',
    version: 1,
    formatVersion: 1,
    exportedAt: '2026-12-19T12:00:00.000Z',
    visualNovelSetupSettings_v3: setup,
    visualNovelGameState_v9: JSON.stringify({ state: { storyHistory: [], gameTimeInHours: 0, worldVersion: 0 }, version: 1 }),
  };
  const legacyResult = contract.validateSaveBundle(legacyFlat);
  assert.equal(legacyResult.ok, true, legacyResult.error || 'flat legacy export with metadata should import');
  assert.equal(legacyResult.legacy, true);
  const importedSetup = JSON.parse(legacyResult.bundle.data.visualNovelSetupSettings_v3);
  assert.equal(importedSetup.templateLibraryRecordId, 'named-template-record-001', 'named-template library reference must survive round-trip');

  const modernData = {
    visualNovelSetupSettings_v3: setup,
    visualNovelGameState_v9: JSON.stringify({ state: { storyHistory: [], gameTimeInHours: 42, worldVersion: 3 }, version: 1 }),
    visualNovelStoryArchive_v1: JSON.stringify({ state: { segments: [{ id: 'scene-1', story: '完整原文一' }, { id: 'scene-2', story: '完整原文二' }] }, version: 1 }),
  };
  const bundle = contract.createSaveBundle({ data: modernData, gameSchemaVersion: contract.CURRENT_GAME_SCHEMA_VERSION });
  const validated = contract.validateSaveBundle(bundle);
  assert.equal(validated.ok, true, validated.error || 'new generated-world save should validate');
  const replacement = contract.createSaveReplacementData(validated.bundle);
  const archive = JSON.parse(replacement.visualNovelStoryArchive_v1);
  assert.deepEqual(archive.state.segments.map(row => row.id), ['scene-1', 'scene-2']);
  assert.ok(contract.CURRENT_GAME_SAVE_KEYS.includes('visualNovelStoryArchive_v1'));

  const badLegacy = { ...legacyFlat, unsupportedArbitraryKey: 'must remain rejected' };
  const badResult = contract.validateSaveBundle(badLegacy);
  assert.equal(badResult.ok, false, 'legacy file metadata compatibility must not become arbitrary-key acceptance');
  assert.match(badResult.error, /不受支持的键/);

  const invalidMetadata = { ...legacyFlat, version: { malicious: true } };
  assert.equal(contract.validateSaveBundle(invalidMetadata).ok, false, 'metadata values must remain primitive and bounded by contract');
  console.log('V369 save bundle compatibility: templateLibraryRecordId, flat legacy metadata, complete story archive key and strict unknown-key rejection passed.');
} finally {
  Module._load = originalLoad;
}
