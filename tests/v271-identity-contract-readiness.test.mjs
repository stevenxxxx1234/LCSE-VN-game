import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  IDENTITY_CONTRACT_READINESS,
  IDENTITY_REFERENCE_READINESS,
  getIdentityContractReadinessSummary,
} from '../.test-build/domain/identityContractReadiness.js';

const expectedKinds = ['character', 'city', 'country', 'faction', 'item', 'location', 'relationship'];
assert.deepEqual(Object.keys(IDENTITY_CONTRACT_READINESS).sort(), expectedKinds);
assert.deepEqual(Object.keys(IDENTITY_REFERENCE_READINESS).sort(), [
  'diplomacyReference', 'employment', 'factionMembershipAndRoles', 'headquartersReference',
]);

const summary = getIdentityContractReadinessSummary();
assert.equal(summary.objectCount, 7);
assert.equal(summary.supportedFragmentCount, 8);
assert.deepEqual(summary.deferredObjectKinds, ['location']);
assert.deepEqual(summary.partialObjectKinds, ['character', 'item', 'country', 'city', 'faction', 'relationship']);

const fragmentIds = new Set();
for (const record of Object.values(IDENTITY_CONTRACT_READINESS)) {
  assert.ok(record.objectKind);
  assert.ok(record.deferredGuarantees.length > 0, `${record.objectKind} must state unsupported guarantees`);
  for (const fragment of record.fragments) {
    assert.equal(fragment.status, 'SUPPORTED_FRAGMENT');
    assert.ok(fragment.predicateId && !fragmentIds.has(fragment.predicateId), `duplicate/missing predicate id: ${fragment.predicateId}`);
    fragmentIds.add(fragment.predicateId);
    assert.ok(fragment.fields.length > 0);
    assert.ok(fragment.evidence.length > 0);
    assert.ok(fragment.limitations.length > 0);
    for (const evidence of fragment.evidence) {
      assert.ok(evidence.file && evidence.symbol && evidence.role && evidence.note);
    }
  }
}
assert.equal(fragmentIds.size, 8);
assert.equal(IDENTITY_CONTRACT_READINESS.location.rootField, null);
assert.equal(IDENTITY_CONTRACT_READINESS.location.fragments.length, 0);
assert.match(IDENTITY_CONTRACT_READINESS.character.deferredGuarantees.join('\n'), /identity root/);
assert.match(IDENTITY_CONTRACT_READINESS.character.protectedSemantics.join('\n'), /NPC death\/purge/);
assert.match(IDENTITY_CONTRACT_READINESS.item.deferredGuarantees.join('\n'), /clone\/split/);
assert.match(IDENTITY_CONTRACT_READINESS.relationship.protectedSemantics.join('\n'), /aToB\/bToA/);
assert.match(IDENTITY_REFERENCE_READINESS.employment.observedLifecycle, /preserves employerFactionId/);
assert.match(IDENTITY_REFERENCE_READINESS.employment.observedLifecycle, /historical reference/);
assert.match(IDENTITY_REFERENCE_READINESS.diplomacyReference.observedLifecycle, /no dedicated field-specific/);

function assertFrozenDeep(value, label) {
  if (!value || typeof value !== 'object') return;
  assert.ok(Object.isFrozen(value), `${label} is not frozen`);
  for (const [key, child] of Object.entries(value)) assertFrozenDeep(child, `${label}.${key}`);
}
assertFrozenDeep(IDENTITY_CONTRACT_READINESS, 'IDENTITY_CONTRACT_READINESS');
assertFrozenDeep(IDENTITY_REFERENCE_READINESS, 'IDENTITY_REFERENCE_READINESS');

const root = process.cwd();
const read = path => readFileSync(join(root, path), 'utf8');
const ecs = read('services/ecsManager.ts');
const characterIdentity = read('domain/characterIdentity.ts');
const snapshotService = read('services/structureContractSnapshotService.ts');
const identityContracts = read('domain/identityContracts.ts');
const itemOwnership = read('domain/itemOwnership.ts');
const itemTransaction = read('domain/itemTransaction.ts');
const itemTransactionService = read('services/itemTransactionService.ts');
const craftingRules = read('domain/craftingRules.ts');
const actionHandler = read('services/actionHandler.ts');
const factionLibraryRules = read('domain/factionLibraryRules.ts');
const worldGraphRules = read('domain/worldGraphRules.ts');
const worldStore = read('stores/useWorldStore.ts');
const relationStore = read('stores/useRelationStore.ts');
const relationshipService = read('services/authoritativeRelationshipService.ts');
const factionScreen = read('components/FactionScreen.tsx');
const factionService = read('services/factionIdentityService.ts');
const factionRules = read('domain/factionIdentityRules.ts');
const factionAcademyRules = read('domain/factionAcademyRules.ts');
const professionalService = read('services/professionalService.ts');
const characterLifecycle = read('services/characterLifecycle.ts');
const types = read('types.ts');

// Character identity is rooted in the component ID; legacy hydration remains the existing path.
assert.match(characterIdentity, /export function createCharacterId\(/);
assert.match(characterIdentity, /export function createLegacyCharacterId\(/);
assert.match(characterIdentity, /export function isValidCharacterId\(/);
assert.match(ecs, /const stableId = character\.characterId \|\| createCharacterId\(\)/);
assert.match(ecs, /sourceCharacter\.characterId \|\| createLegacyCharacterId\(legacyKey, sourceCharacter\.name\)/);
assert.match(ecs, /nextEntities\.has\(stableId\)/);
assert.match(ecs, /this\.entities\.set\(stableId, \{ id: stableId/);
assert.match(snapshotService, /getAllEntitiesWithComponent\('character'\)/);
assert.match(identityContracts, /CHARACTER_RUNTIME_ID_MISMATCH/);

// Item identity and ownership remain distinct; movement preserves the same Item instance.
assert.match(itemOwnership, /export function validateUniqueItemOwnership\(/);
assert.match(itemTransaction, /export function planTransferItem\(/);
assert.match(itemTransaction, /\[\.\.\.getBag\(nextState, toId\), matches\[0\]\]/);
assert.match(itemTransactionService, /export async function transferItem\(/);
assert.match(actionHandler, /function forgeItem\(/);
assert.match(actionHandler, /id: crypto\.randomUUID\(\)/);
assert.match(factionLibraryRules, /id: `faction-book:\$\{input\.purchaseId\}`/);
assert.match(itemTransactionService, /outputIdAlreadyOwned/);
assert.match(craftingRules, /id: input\.outputItemId/);
assert.match(craftingRules, /consumedMaterialIds\.push\(remaining\[index\]\.id\)/);
assert.doesNotMatch(`${itemTransaction}\n${itemTransactionService}`, /export (?:async )?function (?:cloneItem|splitItem)\(/);

// Country/City/Faction ID normalization occurs on the existing write path, not on read/hydrate.
assert.match(worldGraphRules, /export function normalizeWorldGraphIds\(/);
assert.match(worldGraphRules, /legacy-\$\{kind\}-\$\{hash32\(path\)\}/);
assert.match(worldGraphRules, /countryOccurrence/);
assert.match(worldGraphRules, /cityOccurrence/);
assert.match(worldGraphRules, /factionOccurrence/);
assert.match(worldStore, /normalizeWorldGraphIds\(safeCountries\)/);
assert.match(worldStore, /\{ name: SAVE_GAME_KEY, storage: createJSONStorage\(\(\) => idbStorage\) \}/);
assert.doesNotMatch(worldStore, /\bmigrate\s*:/);
assert.match(snapshotService, /readCountries:.*useWorldStore\.getState\(\)\.countries/s);

// Location is a name pair in the current model, not a durable LocationId.
const locationType = types.match(/export interface Location\s*\{[^}]+\}/)?.[0] || '';
assert.match(locationType, /countryName: string/);
assert.match(locationType, /cityName: string/);
assert.doesNotMatch(locationType, /\bid\s*:/);

// Relationship is name-keyed and direction is tied to the sorted stored endpoints.
assert.match(relationStore, /function edgeId\(a: string, b: string\)\s*\{\s*return \[a, b\]\.sort\(\)\.join\('::'\)/);
assert.match(relationStore, /export type RelationEdge = \{\s*id: string;\s*a: string;\s*b: string;\s*tags: string\[\];\s*aToB: number;\s*bToA: number;/);
assert.match(relationStore, /name: 'visualNovelRelationEdges_v18', version: 1, migrate: migrateRelationState/);
assert.match(relationshipService, /export async function syncRelationshipPair\(/);
assert.match(identityContracts, /RELATIONSHIP_STORE_KEY_MISMATCH/);

// Faction references retain their intentional lifecycle and deletion protections.
assert.match(factionScreen, /const addFaction = async/);
assert.match(factionScreen, /headquartersFactionId = headquarters\.id/);
assert.match(factionScreen, /validateFactionHierarchy\(/);
assert.match(factionAcademyRules, /export function validateFactionHierarchy\(/);
assert.match(factionService, /export async function assignExistingCharacterRole\(/);
assert.match(factionService, /export async function removeFactionRoleAssignment\(/);
assert.match(factionService, /export async function deleteFactionOrganization\(/);
assert.match(factionRules, /profession\.employerFactionId !== faction\.id \|\| profession\.contractStatus === 'terminated'/);
assert.match(professionalService, /employerFactionId: input\.factionId/);
assert.match(professionalService, /contractStatus: 'terminated' as const/);
assert.match(factionService, /row\.headquartersFactionId === factionId/);
assert.match(factionService, /edge\.targetFactionId === factionId/);
assert.match(characterLifecycle, /const memberCharacterIds = \(f\.memberCharacterIds \|\| \[\]\)\.filter/);
assert.match(characterLifecycle, /const ownerCharacterId = !targetId/);
assert.match(characterLifecycle, /const controllerCharacterId = !targetId/);

// This readiness catalog is not wired into gameplay or permission checks.
function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === '.test-build' || name === 'node_modules' || name === 'tests') continue;
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) out.push(...walk(path));
    else if (/\.(?:ts|tsx)$/.test(name)) out.push(path);
  }
  return out;
}
const productionFiles = walk(root).filter(path => !path.endsWith('domain/identityContractReadiness.ts') && !path.endsWith('domain/identityContractDefinitions.ts'));
const imports = productionFiles.filter(path => /identityContractReadiness/.test(readFileSync(path, 'utf8')));
assert.deepEqual(imports, [], `readiness catalog unexpectedly wired into production: ${imports.map(path => relative(root, path)).join(', ')}`);

console.log('V20.58.9 read-only P_id readiness catalog and source evidence guards passed.');
