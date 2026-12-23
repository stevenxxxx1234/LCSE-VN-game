import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const matrixPath = path.join(root, 'domain/relationshipAuthorityMatrix.ts');
const matrix = fs.readFileSync(matrixPath, 'utf8');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

// This module remains a pure, static catalogue. One explicitly bounded read-only
// V20.61.4 audit may reference it; runtime Store/command wiring remains forbidden.
assert.doesNotMatch(matrix, /^\s*import\s/m);
assert.doesNotMatch(matrix, /from\s+['\"][^'\"]*(?:stores|services)\//);
assert.doesNotMatch(matrix, /\.setState\s*\(|executeAuthoritativeMutation\s*\(/);
assert.doesNotMatch(matrix, /localStorage|indexedDB|crypto\.randomUUID|Date\.now\s*\(/);
assert.match(matrix, /productionIntegration: 'NONE'/);
assert.match(matrix, /PARTIAL_DUAL_SOURCE_REMAINS/);

// Verify the catalog's source references still point at real implementation symbols.
const relationStore = read('stores/useRelationStore.ts');
const relationService = read('services/authoritativeRelationshipService.ts');
const interaction = read('services/interactionEngine.ts');
const actionHandler = read('services/actionHandler.ts');
const itemTransactions = read('services/itemTransactionService.ts');
const preflight = read('domain/persistentGraphPreflight.ts');
const projection = read('domain/relationshipProjection.ts');
const eventDomain = read('domain/domainEvent.ts');
const eventJournal = read('services/domainEventJournal.ts');
const identityAudit = read('domain/identityDriftAudit.ts');
const factionIdentity = read('services/factionIdentityService.ts');
const factionAcademy = read('services/factionAcademyService.ts');
const professional = read('services/professionalService.ts');
const lifecycle = read('services/characterLifecycle.ts');

assert.match(relationStore, /export type RelationEdge/);
assert.match(relationStore, /function edgeId\(a: string, b: string\)/);
assert.match(relationStore, /return \[a, b\]\.sort\(\)\.join\('::'\)/);
assert.match(relationStore, /name: 'visualNovelRelationEdges_v18'/);
assert.match(relationStore, /migrateFromCharacters:/);
assert.match(relationStore, /setAffinity:/);
assert.match(relationStore, /getEdge:/);
assert.match(relationStore, /removeEdge:/);

assert.match(relationService, /commandType: 'relationship\.set'/);
assert.match(relationService, /commandType: 'relationship\.remove'/);
assert.match(relationService, /syncRelationshipPair/);
assert.match(relationService, /synchronizeRelationEdgesFromCharacters/);
assert.match(relationService, /markCharactersAsMet/);
assert.match(relationService, /clearRelationships/);
assert.match(relationService, /getRelationTypes/);

assert.match(interaction, /updateAffinitiesFromStory/);
assert.match(interaction, /applyPassiveAffinityDrift/);
assert.match(interaction, /_internal_updateCharacter/);
assert.match(actionHandler, /await synchronizeChangedAffinityEdgesFromCharacters\(/);
assert.match(actionHandler, /world\.initialize[\s\S]*?synchronizeRelationEdgesFromCharacters\(\)/);
assert.match(actionHandler, /projectCommittedNarrativeRelationships/);
assert.match(actionHandler, /advanceTimeAndWorld/);
assert.match(actionHandler, /beginTurnTransaction\('cruise'\)/);
assert.match(actionHandler, /combinedSegmentForAffinityUpdate/);
assert.match(read('services/templateApplier.ts'), /syncRelationshipPair/);
assert.match(itemTransactions, /commandType: 'item\.transaction'/);
assert.match(itemTransactions, /canQuickGiftBetween/);
assert.match(itemTransactions, /setAffinity\(latestRecipient\.name, latestSender\.name, nextValue\)/);
assert.match(preflight, /normalizeRelationEdges/);
assert.match(projection, /renameRelationEdgeEndpoints/);
assert.match(eventDomain, /transactionId/);
assert.match(eventJournal, /recordCommit/);
assert.match(identityAudit, /RelationEdge/);
assert.match(identityAudit, /memberCharacterIds/);
assert.match(lifecycle, /removeAffinityPair/);

// Existing Character-side projections remain live readers/writers; do not rewrite them here.
assert.match(read('components/CharacterScreen.tsx'), /relationships/);
assert.match(read('domain/relationshipBonusRules.ts'), /getMarriageExclusivityError/);
assert.match(read('components/CharacterScreen.tsx'), /aToB|bToA|AffinitySection/);

// The historical direct helper and Store migration API are intentionally dormant;
// prove they are not pulled into active production by imports/callsites.
const productionFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.test-build' || entry.name === 'node_modules' || entry.name === 'tests') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx)$/.test(entry.name)) productionFiles.push(full);
  }
}
walk(root);
const otherProductionFiles = productionFiles.filter(file => file !== matrixPath);
const matrixConsumers = otherProductionFiles.filter(file => /(?:from\s+['\"][^'\"]*relationshipAuthorityMatrix|import\s+.*RELATIONSHIP_AUTHORITY_AUDIT)/.test(fs.readFileSync(file, 'utf8')));
const allowedReadOnlyConsumer = path.join(root, 'domain/relationshipFieldAuthorityReadiness.ts');
assert.deepEqual(matrixConsumers, fs.existsSync(allowedReadOnlyConsumer) ? [allowedReadOnlyConsumer] : [], `Relationship authority catalogue may only be referenced by the V20.61.4 read-only field audit: ${matrixConsumers.join(', ')}`);
if (fs.existsSync(allowedReadOnlyConsumer)) {
  const consumer = fs.readFileSync(allowedReadOnlyConsumer, 'utf8');
  assert.match(consumer, /from '\.\/relationshipAuthorityMatrix'/);
  assert.match(consumer, /RELATIONSHIP_AUTHORITY_AUDIT/);
  assert.doesNotMatch(consumer, /^\s*import\s.*(?:stores|services)\//m);
  assert.doesNotMatch(consumer, /executeAuthoritativeMutation\s*\(|useRelationStore\.(?:getState|setState)\s*\(|useCharacterStore\.(?:getState|setState)\s*\(/);
}
const relationshipSyncImports = otherProductionFiles.filter(file => /from\s+['"][^'"]*relationshipSync['"]/.test(fs.readFileSync(file, 'utf8')));
assert.deepEqual(relationshipSyncImports, [], `Legacy relationshipSync helper unexpectedly has production consumers: ${relationshipSyncImports.join(', ')}`);
const migrateCallers = otherProductionFiles.filter(file => file !== path.join(root, 'stores/useRelationStore.ts') && /\.migrateFromCharacters\s*\(/.test(fs.readFileSync(file, 'utf8')));
assert.deepEqual(migrateCallers, [], `Legacy Store migration API unexpectedly has production callers: ${migrateCallers.join(', ')}`);

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.match(pkg.scripts['test:v274-relationship-authority-matrix'], /relationshipAuthorityMatrix\.ts/);
assert.match(pkg.scripts['test:v274-relationship-authority-matrix'], /v274-relationship-authority-matrix\.test\.mjs/);

console.log('V20.61.0 source guards passed: source-backed relationship matrix, existing live dual projections retained, legacy helpers dormant, and zero production integration.');
