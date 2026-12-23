import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const storage = readFileSync(new URL('../services/persistentStorage.ts', import.meta.url), 'utf8');
const contract = readFileSync(new URL('../domain/saveBundleContract.ts', import.meta.url), 'utf8');
const registry = readFileSync(new URL('../domain/saveMigrationRegistry.ts', import.meta.url), 'utf8');

assert.match(storage, /manifest:\s*createSaveManifest\(validation\.bundle\)/, 'new pre-import backups must carry a manifest');
assert.match(storage, /if \(parsed\.manifest !== undefined\)/, 'legacy backup records without a manifest must remain accepted');
assert.match(storage, /validateSaveManifest\(parsed\.manifest, validation\.bundle\)/, 'present manifests must be validated against the canonical restored bundle');
const validateIndex = storage.indexOf('validateSaveManifest(parsed.manifest, validation.bundle)');
const writeIndex = storage.indexOf('await idbWriteManyAtomic(writes)', storage.indexOf('export async function restoreLatestPreImportBackup'));
assert.ok(validateIndex >= 0 && writeIndex > validateIndex, 'manifest validation must occur before any restore write');
assert.match(contract, /SAVE_KEY_MIGRATIONS\.map/, 'legacy key aliases must come from the explicit migration registry');
assert.match(registry, /迁移链不允许间接跳转/, 'migration registry must reject ambiguous multi-hop key migrations');
assert.match(storage, /transactions\.acquireSaveBarrier\(\)/, 'save/restore must acquire the shared transaction save barrier');
assert.match(storage, /await idbWriteManyAtomic\(writes\)/, 'save replacement and rollback image must keep the atomic IndexedDB write boundary');

console.log('V20.57 save-manager source guards passed: manifest-before-restore, legacy backup compatibility, migration registry, turn guard, atomic replacement.');
