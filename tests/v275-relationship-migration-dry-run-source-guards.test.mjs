import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const modulePath = path.join(root, 'domain/relationshipMigrationDryRun.ts');
const source = fs.readFileSync(modulePath, 'utf8');

// The planner must reuse the existing domain compatibility functions, not copy
// their semantics into a parallel validator or touch runtime Stores/services.
assert.match(source, /from '\.\/affinityRules'/);
assert.match(source, /normalizeAffinityRecords/);
assert.match(source, /from '\.\/relationshipProjection'/);
assert.match(source, /buildRelationshipPairProjections/);
assert.match(source, /from '\.\/persistentGraphPreflight'/);
assert.match(source, /normalizeRelationEdges/);
assert.doesNotMatch(source, /^\s*import\s.*(?:stores|services)\//m);
assert.doesNotMatch(source, /executeAuthoritativeMutation|useRelationStore|useCharacterStore|\.setState\s*\(/);
assert.doesNotMatch(source, /localStorage|indexedDB|crypto\.randomUUID|Date\.now\s*\(|new Date\s*\(/);
assert.match(source, /writesStores: false/);
assert.match(source, /persists: false/);
assert.match(source, /appliesMigration: false/);
assert.match(source, /mintsIds: false/);
assert.match(source, /MANUAL_REVIEW/);
assert.match(source, /REJECT_DUPLICATE_EDGE_PAIR/);
assert.match(source, /PRUNE_ORPHAN_EDGE_CANDIDATE/);
assert.match(source, /snapshotCoverage/);
assert.match(source, /absenceInferenceAllowed/);
assert.match(source, /characterSnapshotCoverage/);
assert.match(source, /edgeSnapshotCoverage/);
assert.match(source, /LOCALE_SORT_PROJECTION_KEY_COLLISION/);

const productionFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['.test-build', 'node_modules', 'tests'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx)$/.test(entry.name)) productionFiles.push(full);
  }
}
walk(root);
const consumers = productionFiles.filter(file => file !== modulePath && /relationshipMigrationDryRun/.test(fs.readFileSync(file, 'utf8')));
assert.deepEqual(consumers, [], `dry-run planner must remain without production consumers: ${consumers.join(', ')}`);

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.match(pkg.scripts['test:v275-relationship-migration-dry-run'], /relationshipMigrationDryRun\.ts/);
assert.match(pkg.scripts['test:v275-relationship-migration-dry-run'], /v275-relationship-migration-dry-run\.test\.mjs/);
assert.match(pkg.scripts['test:v275-relationship-migration-dry-run'], /v275-relationship-migration-dry-run-source-guards\.test\.mjs/);

const test = fs.readFileSync(path.join(__dirname, 'v275-relationship-migration-dry-run.test.mjs'), 'utf8');
assert.match(test, /SYNTHETIC_ONLY_NOT_REAL_SAVE/);
assert.match(test, /No real user save fixture/);
console.log('V20.61.2 source guards passed: pure domain dependencies only, no Store/service consumers, no writes/persistence/IDs, and synthetic fixture provenance explicit.');
