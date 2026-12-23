import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const moduleSource = read('domain/relationshipWorldIdentityReadiness.ts');
const packageJson = JSON.parse(read('package.json'));

// The audit module may describe production source paths, but must not be imported by gameplay.
assert.doesNotMatch(moduleSource, /import\s+.+from\s+['"](?:\.\.\/)?(?:stores|services|components)\//);
assert.doesNotMatch(moduleSource, /getState\(\)\.setState|executeAuthoritativeMutation\s*\(/);
assert.match(moduleSource, /canInferTypedRelationInstanceCount:\s*false/);
assert.match(moduleSource, /canInferPerTagLifecycle:\s*false/);
assert.match(moduleSource, /PROTAGONIST_NEW_ROUND|protagonist-new-round/);
assert.match(moduleSource, /PERSISTED_VERSION_NOT_NAMESPACE/);
assert.match(moduleSource, /EDGE_FALSE_WITH_CHARACTER_ROWS/);
assert.match(moduleSource, /metCanBeInferredFromAffinityValue:\s*false/);
assert.match(moduleSource, /currentProductionFalseWritesFound:\s*false/);

// Source anchors: worldVersion is a write version, not a world namespace.
const gameStore = read('stores/useGameStore.ts');
assert.match(gameStore, /worldVersion:\s*number/);
assert.match(gameStore, /_incrementWorldVersion:\s*\(\)\s*=>\s*set\(state\s*=>\s*\(\{\s*worldVersion:\s*\(state\.worldVersion\s*\|\|\s*0\)\s*\+\s*1/);
assert.match(gameStore, /worldVersion:\s*state\.worldVersion\s*\|\|\s*0/);
const turnTransaction = read('services/turnTransaction.ts');
assert.match(turnTransaction, /worldVersion:\s*snapshot\.game\.worldVersion\s*\?\?\s*0/);

// The manifest explicitly avoids fabricating a world identity; WORLD_ID_MISSING checks graph-node IDs.
assert.match(read('domain/saveManifest.ts'), /does not expose a stable worldId contract/);
assert.match(read('domain/saveBundleContract.ts'), /visualNovelWorldState_v2/);
const identityContracts = read('domain/identityContracts.ts');
assert.match(identityContracts, /WORLD_ID_MISSING/);
assert.match(identityContracts, /inspectIdRows\(countries, 'country'/);
assert.match(identityContracts, /inspectIdRows\(allCities, 'city'/);
assert.match(identityContracts, /inspectIdRows\(allFactions, 'faction'/);

// Current relation label writes are pair-set replacement / deduplication, not per-tag event instances.
const relationshipService = read('services/authoritativeRelationshipService.ts');
assert.match(relationshipService, /filter\(item\s*=>\s*item\.with\s*!==\s*bName\),\s*\.\.\.types\.map/);
assert.match(relationshipService, /filter\(item\s*=>\s*item\.with\s*!==\s*aName\),\s*\.\.\.types\.map/);
assert.match(relationshipService, /relations\.setTags\(aName,\s*bName,\s*types\)/);
assert.match(relationshipService, /sources:\s*\['meet'\]/);
const relationStore = read('stores/useRelationStore.ts');
assert.match(relationStore, /tags:\s*\[\.\.\.new Set\(tags\.filter\(Boolean\)\)\]/);
assert.match(relationStore, /setTags:\s*\(a,\s*b,\s*tags\)/);
assert.match(relationStore, /removeEdge:\s*\(a,\s*b\)/);
assert.match(relationStore, /setTags:\s*\(a,\s*b,\s*tags\)[\s\S]{0,180}met:\s*true/);
assert.match(relationStore, /setAffinity:\s*\(from,\s*to,\s*value\)[\s\S]{0,240}met:\s*true/);
assert.doesNotMatch(relationStore, /met:\s*false/);
const projection = read('domain/relationshipProjection.ts');
assert.match(projection, /pair\s*=\s*\{\s*a,\s*b,\s*tags:\s*\[\],\s*met:\s*true\s*\}/);
assert.match(projection, /relationship\?\.type\s*===\s*'string'\s*\?\s*relationship\.type\.trim\(\)/);
assert.match(projection, /if\s*\(!pair\.tags\.includes\(tag\)\)\s*pair\.tags\.push\(tag\)/);

// Reset and rename are still transaction-contained; no world epoch is assigned by these paths.
const action = read('services/actionHandler.ts');
const restartStart = action.indexOf('export async function restartGame');
const restart = action.slice(restartStart, restartStart + 3000);
assert.match(restart, /commandType:\s*'world\.reset'/);
assert.match(restart, /useRelationStore\.getState\(\)\.reset\(\)/);
assert.match(restart, /_initializeGameClock\(1\)/);
assert.doesNotMatch(restart, /worldId|resetEpoch|worldEpoch/);
assert.match(action, /renameRelationEdgeEndpoints\(relationState\.edges,\s*oldName,\s*newName\)/);

// Existing dormant legacy routes must remain unconnected to production consumers.
const allTs = [];
function walk(dir) { for (const ent of fs.readdirSync(dir, { withFileTypes: true })) { const full = path.join(dir, ent.name); if (ent.isDirectory()) walk(full); else if (/\.(ts|tsx)$/.test(ent.name)) allTs.push(full); } }
for (const dir of ['services', 'stores', 'components', 'domain']) walk(path.join(root, dir));
const externalConsumers = allTs.filter(file => !file.endsWith(path.join('services', 'relationshipSync.ts')) && !file.endsWith(path.join('stores', 'useRelationStore.ts')))
  .filter(file => /from\s+['"][^'"]*relationshipSync['"]/.test(fs.readFileSync(file, 'utf8')));
assert.deepEqual(externalConsumers, []);
assert.doesNotMatch(allTs.filter(file => !file.endsWith(path.join('stores', 'useRelationStore.ts'))).map(file => fs.readFileSync(file, 'utf8')).join('\n'), /\.migrateFromCharacters\s*\(/);
const relationshipMutationFiles = [
  'stores/useRelationStore.ts', 'services/authoritativeRelationshipService.ts',
  'services/itemTransactionService.ts', 'services/actionHandler.ts',
  'services/characterPolicyService.ts', 'services/characterLifecycle.ts',
  'services/interactionEngine.ts', 'domain/relationshipProjection.ts',
].map(file => path.join(root, file));
const stripComments = source => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const metFalseWriteFiles = relationshipMutationFiles.filter(file => /\bmet\s*:\s*false\b|\bmet\s*=\s*false\b/.test(stripComments(fs.readFileSync(file, 'utf8'))));
assert.deepEqual(metFalseWriteFiles, [], 'audited relationship mutation sources must not add a met=false write path');

assert.match(packageJson.scripts['test:v282-relationship-world-identity-readiness'], /relationshipWorldIdentityReadiness\.ts/);
console.log('V20.61.8 world identity and relationship mutation source guards passed');
