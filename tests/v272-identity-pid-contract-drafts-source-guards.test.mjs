import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const read = path => readFileSync(join(root, path), 'utf8');
const definitions = read('domain/identityContractDefinitions.ts');
const readiness = read('domain/identityContractReadiness.ts');
const contracts = read('domain/identityContracts.ts');
const ecs = read('services/ecsManager.ts');
const itemOwnership = read('domain/itemOwnership.ts');
const itemTransaction = read('domain/itemTransaction.ts');
const itemTransactionService = read('services/itemTransactionService.ts');
const worldGraph = read('domain/worldGraphRules.ts');
const worldStore = read('stores/useWorldStore.ts');
const relationStore = read('stores/useRelationStore.ts');
const types = read('types.ts');

// The contract draft catalog is versioned and explicitly non-runtime/non-authorizing.
assert.match(definitions, /IDENTITY_P_ID_DRAFT_VERSION = '0\.1\.0-draft'/);
assert.match(definitions, /not an active[\s\S]*IdentityContractRegistry, validator, Store adapter, command guard, or Permit/);
assert.match(definitions, /lineageRules: deferred/);
assert.match(definitions, /allowedLifecycleTransitions: deferred/);
assert.match(definitions, /clonePolicy: deferred/);
assert.match(definitions, /mergePolicy: deferred/);
assert.match(definitions, /splitPolicy: deferred/);
assert.match(definitions, /revivalPolicy: deferred/);
assert.match(definitions, /deletionPolicy: deferred/);

// Correctly scoped Character ID behavior: hydration checks format; add/update do not fully guard it.
assert.match(ecs, /const stableId = character\.characterId \|\| createCharacterId\(\)/);
assert.match(ecs, /sourceCharacter\.characterId \|\| createLegacyCharacterId\(legacyKey, sourceCharacter\.name\)/);
assert.match(ecs, /if \(typeof stableId !== 'string' \|\| !\/\^char_\[A-Za-z0-9_-\]\{8,80\}\$\/\.test\(stableId\)\)/);
assert.match(ecs, /const updated = \{ \.\.\.entity\.components\[componentName\], \.\.\.updates \}/);
const addEntityBody = ecs.match(/addEntity\(entity: Entity\): void \{([\s\S]*?)\n    \}\n\n    getEntity/)?.[1] || '';
assert.ok(addEntityBody.length > 0);
assert.doesNotMatch(addEntityBody, /isValidCharacterId|CHARACTER_ID_PATTERN/);
const updateBody = ecs.match(/updateComponent\(identifier: string, componentName: ComponentName, updates: Partial<Component>\): void \{([\s\S]*?)\n    \}\n\n    getAllEntities/)?.[1] || '';
assert.ok(updateBody.length > 0);
assert.doesNotMatch(updateBody, /characterId\s*===|characterId\s*!==|isValidCharacterId/);
assert.match(contracts, /CHARACTER_RUNTIME_ID_MISMATCH/);

// Item identity stays Item.id; owner uniqueness is a separate invariant; transfer carries same item object.
assert.match(itemOwnership, /export function validateUniqueItemOwnership\(/);
assert.match(itemTransaction, /\[\.\.\.getBag\(nextState, toId\), matches\[0\]\]/);
assert.match(itemTransactionService, /const latestPlan = planTransferItem/);
assert.match(definitions, /owner\/container is a mutable relation/i);

// Graph IDs are evidence only after the existing normalizing write path; no hydrate normalizer is added.
assert.match(worldGraph, /export function normalizeWorldGraphIds\(/);
assert.match(worldGraph, /const countryOccurrence = countryNameCounts\.get\(countryName\) \|\| 0/);
assert.match(worldStore, /const normalizedCountries = normalizeWorldGraphIds\(safeCountries\)/);
assert.doesNotMatch(worldStore, /\bmigrate\s*:/);
assert.match(definitions, /after-successful-normalized-world-write/);

// Location remains without a persisted id; relationship pair key and direction stay name-based.
const location = types.match(/export interface Location\s*\{[^}]+\}/)?.[0] || '';
assert.match(location, /countryName: string/);
assert.match(location, /cityName: string/);
assert.doesNotMatch(location, /\bid\s*:/);
assert.match(relationStore, /function edgeId\(a: string, b: string\)\s*\{\s*return \[a, b\]\.sort\(\)\.join\('::'\)/);
assert.match(relationStore, /aToB: number;\s*bToA: number;/);

// All referenced evidence source files exist in this package.
for (const match of definitions.matchAll(/source\('([^']+)'/g)) {
  assert.ok(existsSync(join(root, match[1])), `missing evidence source path: ${match[1]}`);
}

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    if (name === '.test-build' || name === 'node_modules' || name === 'tests') return [];
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) return walk(path);
    return /\.(?:ts|tsx)$/.test(name) ? [path] : [];
  });
}
const productionFiles = walk(root).filter(path => !path.endsWith('domain/identityContractDefinitions.ts'));
const consumers = productionFiles.filter(path => /identityContractDefinitions/.test(readFileSync(path, 'utf8')));
assert.deepEqual(consumers, [], `P_id draft catalog unexpectedly wired into production: ${consumers.map(path => relative(root, path)).join(', ')}`);
assert.doesNotMatch(definitions, /from ['"]zustand|useCharacterStore|useWorldStore|executeAuthoritativeMutation|dispatchGameAction/);

console.log('V20.59.0 P_id source guards passed: exact boundaries, deferred policies, no production wiring.');
