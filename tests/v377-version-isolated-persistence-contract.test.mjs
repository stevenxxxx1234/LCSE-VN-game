import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const db = fs.readFileSync(path.join(root, 'services/indexedDbCore.ts'), 'utf8');
const storage = fs.readFileSync(path.join(root, 'services/persistentStorage.ts'), 'utf8');
const command = fs.readFileSync(path.join(root, 'domain/gameCommand.ts'), 'utf8');

assert.match(db, /VN_SIMULATOR_PERSIST_DB_NAME\s*=\s*'vn_simulator_persist_v10'/);
assert.match(db, /VN_SIMULATOR_LEGACY_PERSIST_DB_NAMES\s*=\s*\['vn_simulator_persist_v9'\]/);
assert.match(db, /indexedDB\.open\(name\)/, 'legacy database must be opened without a version upgrade');
assert.match(db, /legacyDb\.transaction\([^,]+,\s*'readonly'\)/, 'legacy migration must be read-only');
assert.match(db, /targetDb\.transaction\([^,]+,\s*'readwrite'\)/, 'target copy and marker must be atomic');
assert.match(db, /DB_MIGRATION_MARKER_KEY/);
assert.match(db, /hasLegacyMigrationCompleted\(targetDb\)/);
assert.ok(db.indexOf('hasLegacyMigrationCompleted(targetDb)') < db.indexOf('readLegacyDatabaseSnapshot(name)'), 'completed migration must not enumerate the v9 database on later launches');
assert.match(db, /copiedKeyCount/);
assert.doesNotMatch(db, /legacyDb\.transaction\([^,]+,\s*'readwrite'\)/);
assert.doesNotMatch(db, /legacyDb\.delete\(/);

assert.match(storage, /const IDB_ONLY_EXACT_KEYS = new Set/);
assert.match(storage, /'visualNovelDomainEventJournal_v1'/);
assert.match(storage, /'visualNovelStoryArchive_v1'/);
assert.match(storage, /if \(isIdbOnlyKey\(key\)\) continue/);
assert.match(storage, /if \(isIdbOnlyKey\(name\)\)\s*\{[\s\S]*?resolveIdbOnlyStoredValue\(name, fromIdb\.value, fromIdb\.tombstoned\)/);
assert.doesNotMatch(storage, /if \(isIdbOnlyKey\(name\)\)\s*\{[\s\S]{0,400}?idbSet\(name, legacyMirror\)/, 'IDB-only archive and journal records must never be resurrected from localStorage');
assert.match(storage, /createStartupRecoveryArchive\(\)[\s\S]*?const db = await openDb\(\)/);

// L0 is placed at the common authoritative executor—not in any individual UI.
assert.match(command, /assertAuthoritativeCommandMetaLogic\(/);
assert.equal((command.match(/assertAuthoritativeCommandMetaLogic\(/g) || []).length, 2,
  'all authoritative commands need both pre-execution and result-correspondence checks');

console.log('PASS v377 version-isolated persistence + authoritative boundary contract');
