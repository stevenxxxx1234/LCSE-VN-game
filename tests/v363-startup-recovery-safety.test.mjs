import assert from 'node:assert/strict';
import fs from 'node:fs';

const storage = fs.readFileSync('services/persistentStorage.ts', 'utf8');
const app = fs.readFileSync('App.tsx', 'utf8');
const journal = fs.readFileSync('services/domainEventJournal.ts', 'utf8');
const idb = fs.readFileSync('services/indexedDbCore.ts', 'utf8');
const saveContract = fs.readFileSync('domain/saveBundleContract.ts', 'utf8');
const atomic = fs.readFileSync('domain/indexedDbSaveReplacementAdapter.ts', 'utf8');

// Export is read-only, opens only an existing DB, and does not parse/migrate damaged data.
assert.match(idb, /export function openExistingPersistentDatabase/);
assert.match(storage, /db\.transaction\(STORE, 'readonly'\)/);
assert.match(storage, /STARTUP_RECOVERY_ARCHIVE_FORMAT = 'vn-simulator-startup-recovery-archive'/);
assert.match(storage, /Raw recovery snapshot\. It is not a validated importable save/);
assert.match(storage, /records,\s*localStorageMirror/);
assert.match(storage, /ALLOWED_SAVE_KEYS/);
assert.match(storage, /visualNovelPreImportBackup_v2/);
assert.match(storage, /visualNovelDomainEventJournal_corrupt_/);
assert.doesNotMatch(storage.slice(storage.indexOf('export async function createStartupRecoveryArchive'), storage.indexOf('export async function resetGameSaveDataAfterRecoveryArchive')), /db\.transaction\(STORE, 'readwrite'\)|store\.put\(|store\.delete\(/, 'archive export must never mutate IndexedDB');

// Destructive recovery is opt-in, requires an unchanged matching raw archive, and only tombstones game keys.
const resetBody = storage.slice(storage.indexOf('export async function resetGameSaveDataAfterRecoveryArchive'), storage.indexOf('const PRE_IMPORT_BACKUP_KEY'));
assert.match(resetBody, /expectedChecksum/);
assert.match(resetBody, /currentArchive\.checksum !== expectedChecksum/);
assert.match(resetBody, /flushPendingStorageWrites\(\)/);
assert.match(resetBody, /ALLOWED_SAVE_KEYS/);
assert.match(resetBody, /STARTUP_RECOVERY_EXTRA_KEYS/);
assert.match(resetBody, /STARTUP_RECOVERY_QUARANTINE_PREFIXES/);
assert.match(resetBody, /idbWriteManyAtomic\(writes\)/);
assert.doesNotMatch(resetBody, /indexedDB\.deleteDatabase|localStorage\.clear\(\)|deleteDatabase\(/, 'recovery must not delete the whole DB or clear unrelated settings');
assert.match(atomic, /store\.delete\(key\)/);
assert.match(atomic, /store\.put\(true, tombstoneKey\(key\)\)/);
assert.match(saveContract, /visualNovelDomainEventJournal_v1/);

// Validated recovery imports preserve the original failed bytes before atomic replacement.
const recoveryImportBody = storage.slice(storage.indexOf('export async function importValidatedSaveFromRecovery'), storage.indexOf('export async function resetGameSaveDataAfterRecoveryArchive'));
assert.match(recoveryImportBody, /validateSaveBundle\(parsed\)/);
assert.match(recoveryImportBody, /currentArchive\.checksum !== expectedArchiveChecksum/);
assert.match(recoveryImportBody, /visualNovelPreRecoveryRawArchive_v1_\$\{currentArchive\.checksum\}/);
assert.match(recoveryImportBody, /commitStoryArchiveActivation\(activation, archiveExpectedManifestRaw, writes\)/);
assert.doesNotMatch(recoveryImportBody, /flushDomainEventJournal/);

// Corrupt journal bytes remain quarantined and block normal startup; recovery does not bypass normal validation.
assert.match(journal, /visualNovelDomainEventJournal_corrupt_\$\{Date\.now\(\)\}/);
assert.match(journal, /throw error/);
assert.match(idb, /export function openExistingPersistentDatabase/);
assert.match(idb, /request\.onupgradeneeded = \(\) => \{/);
assert.match(idb, /request\.transaction\?\.abort\(\)/);

// The UI must export first, require a matching archive checksum, and ask for an explicit confirmation.
assert.match(app, /await createStartupRecoveryArchive\(\)/);
assert.match(app, /setRecoveryArchiveChecksum\(archive\.checksum\)/);
assert.match(app, /!recoveryArchiveChecksum/);
assert.match(app, /window\.confirm\(/);
assert.match(app, /await resetGameSaveDataAfterRecoveryArchive\(recoveryArchiveChecksum\)/);
assert.match(app, /仅在没有有效存档时清理并重新开局/);
assert.match(app, /importValidatedSaveFromRecovery\(file, recoveryArchiveChecksum\)/, 'an independently validated save can restore the app without wiping the current evidence');
assert.match(app, /不删除独立媒体库/);
console.log('V20.73.0 startup recovery safety source guards passed');
