import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const manifestApi = require('../.test-build/domain/saveManifest.js');
const registryApi = require('../.test-build/domain/saveMigrationRegistry.js');
const saves = require('../.test-build/domain/saveBundleContract.js');

const emptyData = Object.fromEntries(saves.CURRENT_GAME_SAVE_KEYS.map(key => [key, null]));
emptyData.visualNovelGameState_v9 = JSON.stringify({ state: { gameTimeInHours: 12 }, version: 0 });
const bundle = saves.createSaveBundle({ data: emptyData, createdAt: '2026-12-12T00:00:00.000Z' });
const manifest = manifestApi.createSaveManifest(bundle);
assert.equal(manifest.format, 'vn-simulator-save-manifest');
assert.equal(manifest.gameSchemaVersion, saves.CURRENT_GAME_SCHEMA_VERSION);
assert.deepEqual(manifest.includedKeys, Object.keys(bundle.data).sort());
assert.equal(manifestApi.validateSaveManifest(manifest, bundle).ok, true);

const wrongBytes = { ...manifest, payloadByteLength: manifest.payloadByteLength + 1 };
assert.equal(manifestApi.validateSaveManifest(wrongBytes, bundle).ok, false, 'manifest byte length mismatch must fail closed');
const wrongKeys = { ...manifest, includedKeys: [...manifest.includedKeys].reverse() };
assert.equal(manifestApi.validateSaveManifest(wrongKeys, bundle).ok, false, 'manifest key inventory mismatch must fail closed');
const wrongChecksum = { ...manifest, bundleChecksum: '00000000' };
assert.equal(manifestApi.validateSaveManifest(wrongChecksum, bundle).ok, false, 'manifest checksum binding mismatch must fail closed');
assert.equal(manifestApi.validateSaveManifest({ ...manifest, manifestVersion: 99 }, bundle).ok, false);

const registry = registryApi.createSaveKeyMigrationRegistry([
  { migrationId: 'legacy-a', sourceKey: 'old_a', targetKey: 'current_a' },
  { migrationId: 'legacy-b', sourceKey: 'old_b', targetKey: 'current_a' },
], ['current_a']);
assert.equal(registry.bySourceKey.get('old_a').targetKey, 'current_a');
assert.equal(registry.bySourceKey.get('old_b').targetKey, 'current_a', 'multiple legacy aliases may converge on one current key');
assert.throws(() => registryApi.createSaveKeyMigrationRegistry([
  { migrationId: 'dup', sourceKey: 'old_a', targetKey: 'current_a' },
  { migrationId: 'dup', sourceKey: 'old_b', targetKey: 'current_a' },
]), /迁移 ID 重复/);
assert.throws(() => registryApi.createSaveKeyMigrationRegistry([
  { migrationId: 'dup-source-a', sourceKey: 'old_a', targetKey: 'current_a' },
  { migrationId: 'dup-source-b', sourceKey: 'old_a', targetKey: 'current_b' },
]), /源键重复/);
assert.throws(() => registryApi.createSaveKeyMigrationRegistry([
  { migrationId: 'bad-target', sourceKey: 'old_a', targetKey: 'missing' },
], ['current_a']), /目标不是当前允许键/);
assert.throws(() => registryApi.createSaveKeyMigrationRegistry([
  { migrationId: 'chain-a', sourceKey: 'old_a', targetKey: 'old_b' },
  { migrationId: 'chain-b', sourceKey: 'old_b', targetKey: 'current_a' },
]), /迁移链不允许/);
assert.throws(() => registryApi.createSaveKeyMigrationRegistry([
  { migrationId: 'self', sourceKey: 'same', targetKey: 'same' },
]), /不能指向自身/);

// Historical aliases converge deterministically: current keys win, identical
// legacy aliases are harmless, and conflicting legacy-only aliases are rejected.
const aliasBase = Object.fromEntries(saves.CURRENT_GAME_SAVE_KEYS.map(key => [key, null]));
aliasBase.visualNovelSetupSettings_v1 = JSON.stringify({ sparkText: 'older' });
aliasBase.visualNovelSetupSettings_v2 = JSON.stringify({ sparkText: 'newer' });
assert.throws(() => saves.createSaveBundle({ data: aliasBase }), /多个旧版键迁移到 visualNovelSetupSettings_v3.*内容冲突/);
const identicalAliases = { ...aliasBase, visualNovelSetupSettings_v2: aliasBase.visualNovelSetupSettings_v1 };
assert.equal(JSON.parse(saves.createSaveBundle({ data: identicalAliases }).data.visualNovelSetupSettings_v3).sparkText, 'older');
const currentWins = { ...aliasBase, visualNovelSetupSettings_v3: JSON.stringify({ sparkText: 'current' }) };
assert.equal(JSON.parse(saves.createSaveBundle({ data: currentWins }).data.visualNovelSetupSettings_v3).sparkText, 'current');
const legacyGameState = Object.fromEntries(saves.CURRENT_GAME_SAVE_KEYS.map(key => [key, null]));
legacyGameState.visualNovelGameState_v8 = JSON.stringify({ gameTimeInHours: 5 });
assert.equal(JSON.parse(saves.createSaveBundle({ data: legacyGameState }).data.visualNovelGameState_v9).state.gameTimeInHours, 5);

console.log('V20.57 save manifest binding, deterministic legacy-key migration registry and alias conflict tests passed.');
