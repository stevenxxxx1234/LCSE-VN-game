import assert from 'node:assert/strict';
import fs from 'node:fs';
const contract = fs.readFileSync('domain/saveBundleContract.ts', 'utf8');
const preflight = fs.readFileSync('domain/saveBundlePreflight.ts', 'utf8');
const persistence = fs.readFileSync('services/persistentStorage.ts', 'utf8');
assert.ok(contract.includes('preflightAndMigrateSaveOwnership(canonical)'), 'all SaveBundle canonicalization must run cross-store preflight');
assert.ok(preflight.includes('normalizeCharacterDisplayName'), 'save import and undo snapshot preflight must use the canonical normalized full-name identity key');
assert.ok(preflight.includes('migrateCharacterInventoryOwnerKeys'), 'import migration must reuse the canonical CharacterId owner migration');
assert.ok(preflight.includes('validateUniqueItemOwnership'), 'import must validate ownership across main bag, NPC bags and equipment');
assert.ok(preflight.includes('validateTurnSnapshotShape'), 'import must validate rollback snapshot structure');
assert.ok(preflight.includes('重复快照 ID'), 'ambiguous duplicate rollback IDs must fail closed');
assert.ok(preflight.includes('!input.protagonistId.trim()'), 'empty protagonist pointers must not be silently downgraded to null');
assert.ok(preflight.includes('Object.create(null)'), 'prototype-sensitive legacy entity keys must be preserved safely');
const importBody = persistence.slice(
  persistence.indexOf('export async function importFullSave'),
  persistence.indexOf('/** Restore the last pre-import backup'),
);
assert.ok(importBody.indexOf('validateSaveBundle(parsed)') < importBody.indexOf('commitStoryArchiveActivation(activation, archiveExpectedManifestRaw, writes)'), 'full semantic validation must finish before atomic StoryArchive/SaveBundle activation');
console.log('V20.28 P1-A save import preflight source guards passed');
