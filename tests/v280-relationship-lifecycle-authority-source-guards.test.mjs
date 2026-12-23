import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const modulePath = path.join(root, 'domain/relationshipLifecycleAuthorityReadiness.ts');
const source = fs.readFileSync(modulePath, 'utf8');

assert.match(source, /read-only/i);
assert.match(source, /DRAFT_NOT_EXECUTABLE/);
assert.match(source, /SAME_ENDPOINT_IDENTITY_CANDIDATE/);
assert.match(source, /END_EXISTING_LINEAGE_TOMBSTONE_REQUIRED/);
assert.match(source, /NEW_WORLD_EPOCH_SCOPE_REQUIRED/);
assert.match(source, /PROTAGONIST_NEW_ROUND/);
assert.match(source, /VERIFIED_COMMITTED_CANDIDATE/);
assert.match(source, /OUTCOME_UNKNOWN/);
assert.match(source, /BEFORE_AFTER_AND_TOMBSTONE/);
assert.match(source, /RELATIONSHIP_LIFECYCLE_SOURCE_INVENTORY/);
assert.match(source, /reader-manual-character-sheet-relationship-editor/);
assert.match(source, /reader-narrative-ai-update-excludes-relationship-fields/);
assert.match(source, /reader-action-proposal-profile-field-allowlist/);
assert.match(source, /reader-ai-profile-refresh-excludes-relationship-fields/);
assert.match(source, /remapDirectedAffinityByCharacterId/);
assert.match(source, /last-row-wins compatibility/);
assert.match(source, /localeCompare/);
assert.match(source, /LEGACY_DORMANT_NOT_CONNECTED/);
assert.match(source, /RELATIONSHIP_IDENTITY_LINEAGE_DRAFT/);
assert.match(source, /MAX_DOMAIN_EVENT_RECORDS|journalRetentionLimit/);
assert.match(source, /pair aggregate/);
assert.doesNotMatch(source, /^\s*import\s.*(?:stores|services)\//m);
assert.doesNotMatch(source, /executeAuthoritativeMutation\s*\(|useRelationStore\.(?:getState|setState)\s*\(|useCharacterStore\.(?:getState|setState)\s*\(|gameCommandExecutor\./);
assert.doesNotMatch(source, /localStorage|indexedDB|crypto\.randomUUID|Date\.now\s*\(|new Date\s*\(/);
assert.doesNotMatch(source, /\.setState\s*\(|\.removeEdge\s*\(|\.setAffinity\s*\(/);

const inventory = [
  ['services/templateApplier.ts', 'applyConfirmedTemplateInternal'],
  ['services/actionHandler.ts', 'startGame'],
  ['services/actionHandler.ts', '_fleshOutNpcDetails'],
  ['components/CharacterScreen.tsx', '添加关系类型'],
  ['services/actionHandler.ts', 'function mergeAiCharacterUpdate'],
  ['services/actionHandler.ts', 'export async function updateCharacterInfo'],
  ['domain/actionProposal.ts', 'export interface CharacterProfilePatch'],
  ['domain/actionProposal.ts', "const allowed = new Set(['description', 'personalityTraitsText', 'motivation'])"],
  ['services/actionHandler.ts', 'processAdjudicationAction'],
  ['services/actionHandler.ts', 'processSimulationAction'],
  ['services/factionIdentityService.ts', 'generateFactionMember'],
  ['services/characterLifecycle.ts', 'createCharacterFromTempForm'],
  ['services/actionHandler.ts', '_ensureCharacterExists'],
  ['stores/useCharacterStore.ts', '_internal_setProtagonist'],
  ['stores/useCharacterStore.ts', '_internal_addOrUpdateCharacter'],
  ['services/ecsManager.ts', 'fromJSON'],
  ['stores/useRelationStore.ts', 'visualNovelRelationEdges_v18'],
  ['services/authoritativeRelationshipService.ts', 'removeAffinityPair'],
  ['services/actionHandler.ts', 'renameCharacter'],
  ['services/characterPolicyService.ts', 'setCharacterProtagonistExclusive'],
  ['services/characterLifecycle.ts', 'purgeCharacterCompletely'],
  ['services/actionHandler.ts', 'restartGame'],
  ['services/authoritativeRelationshipService.ts', 'synchronizeRelationEdgesFromCharacters'],
  ['services/authoritativeRelationshipService.ts', 'markCharactersAsMet'],
  ['services/turnTransaction.ts', 'commitTurnTransaction'],
  ['services/domainEventJournal.ts', 'MAX_DOMAIN_EVENT_RECORDS'],
  ['services/authoritativeRelationshipService.ts', 'getRelationTypes'],
  ['domain/relationshipBonusRules.ts', 'getMarriageExclusivityError'],
  ['services/abilityService.ts', 'spouseOrPartner'],
  ['components/CharacterScreen.tsx', 'AffinitySection'],
  ['components/SocialGraphScreen.tsx', 'processedData'],
  ['components/InventoryScreen.tsx', 'senderLinked'],
  ['services/interactionEngine.ts', 'applyPassiveAffinityDrift'],
  ['services/geminiProvider.ts', 'updateRules'],
  ['stores/useRelationStore.ts', 'getDirectedAffinity'],
  ['domain/affinityRules.ts', 'normalizeAffinityRecords'],
  ['domain/relationshipProjection.ts', 'buildRelationshipPairProjections'],
  ['domain/characterPolicyRules.ts', 'assertCharacterRelationshipProjectionAllowed'],
  ['services/interactionEngine.ts', 'updateAffinitiesFromStory'],
  ['services/itemTransactionService.ts', 'transferItem'],
  ['domain/itemTransferPolicy.ts', 'canQuickGiftBetween'],
  ['components/GameScreen.tsx', 'protagonist?.affinities.find'],
  ['services/aiService.ts', 'updateEroticStatusCard'],
  ['services/openAICompatibleProvider.ts', 'updateRules'],
  ['domain/saveBundlePreflight.ts', 'normalizeRelationEdges'],
  ['services/relationshipSync.ts', 'syncProtagonistRelations'],
];
for (const [relative, needle] of inventory) {
  const file = path.join(root, relative);
  assert.ok(fs.existsSync(file), `missing production source ${relative}`);
  assert.ok(fs.readFileSync(file, 'utf8').includes(needle), `missing source marker ${relative}: ${needle}`);
}

// Read-only readiness consumers may not connect to production modules.
const productionFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['.test-build', 'node_modules', 'tests'].includes(entry.name)) continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (/\.(ts|tsx)$/.test(entry.name)) productionFiles.push(file);
  }
}
walk(root);
const consumers = productionFiles.filter(file => file !== modulePath
  && /(?:from\s+['"][^'"]*relationshipLifecycleAuthorityReadiness|import\s+.*relationshipLifecycleAuthorityReadiness)/.test(fs.readFileSync(file, 'utf8')));
assert.deepEqual(consumers, [], 'lifecycle readiness draft must remain disconnected from production runtime');
const legacyCallers = productionFiles.filter(file => file !== path.join(root, 'services/relationshipSync.ts')
  && /(?:from\s+['"][^'"]*relationshipSync|import\s+.*relationshipSync|migrateFromCharacters\s*\()/.test(fs.readFileSync(file, 'utf8'))
  && !/relationshipLifecycleAuthorityReadiness/.test(fs.readFileSync(file, 'utf8')));
assert.deepEqual(legacyCallers, [], 'legacy relationship sync/migrate functions must remain disconnected');
const projection = fs.readFileSync(path.join(root, 'domain/relationshipProjection.ts'), 'utf8');
const store = fs.readFileSync(path.join(root, 'stores/useRelationStore.ts'), 'utf8');
assert.match(projection, /\.sort\(\(x, y\) => x\.localeCompare\(y\)\)/);
assert.match(store, /\[a, b\]\.sort\(\)/);

const actionHandler = fs.readFileSync(path.join(root, 'services/actionHandler.ts'), 'utf8');
assert.match(actionHandler, /if \(k === 'affinities' \|\| k === 'relationships'\)\s*\{\s*\/\/ 亲和\/关系由专门逻辑处理/s);
const proposalSource = fs.readFileSync(path.join(root, 'domain/actionProposal.ts'), 'utf8');
assert.match(proposalSource, /interface CharacterProfilePatch[\s\S]*?description\?: string[\s\S]*?personalityTraitsText\?: string[\s\S]*?motivation\?: string/);
assert.match(proposalSource, /const allowed = new Set\(\['description', 'personalityTraitsText', 'motivation'\]\)/);
const characterScreen = fs.readFileSync(path.join(root, 'components/CharacterScreen.tsx'), 'utf8');
assert.match(characterScreen, /type: row\?\.type \|\| ''/);
assert.match(characterScreen, /relationshipEditor\.type\.trim\(\)/);
assert.match(characterScreen, /collectCurrentRelationshipPairTypes\(character\.name, relationshipEditor\.otherName\)/);
assert.match(characterScreen, /collectCurrentRelationshipPairTypes\(character\.name, otherName\)\.filter\(type => type !== removeType\)/);
assert.match(characterScreen, /await syncRelationshipPair\([\s\S]{0,260}relationshipEditor\.otherName[\s\S]{0,220}nextTypes[\s\S]{0,180}affinityPolicy: relationshipEditor\.originalType \? 'preserve-current'/);
assert.doesNotMatch(characterScreen, /all\.push\(\{ with: protagonistName \|\| '主角', type: '' \}\)/, 'empty relationship labels stay in controlled draft state rather than being persisted');

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const script = pkg.scripts['test:v280-relationship-lifecycle-authority'];
assert.match(script, /relationshipLifecycleAuthorityReadiness\.ts/);
assert.match(script, /v280-relationship-lifecycle-authority\.test\.mjs/);
assert.match(script, /v280-relationship-lifecycle-authority-source-guards\.test\.mjs/);

const renameStart = actionHandler.indexOf('export async function renameCharacter');
const renameEnd = actionHandler.indexOf('export async function renameItem', renameStart);
const renameBody = actionHandler.slice(renameStart, renameEnd);
assert.match(renameBody, /renameRelationEdgeEndpoints\(relationState\.edges, oldName, newName\)/);
assert.doesNotMatch(renameBody, /synchronizeRelationEdgesFromCharacters\s*\(/,
  'rename must re-key existing edges without globally reconciling historical Character/Edge conflicts');
assert.match(source, /改名不触发全局关系投影 reconcile/);
console.log('V20.61.10 lifecycle source guards passed: exact ingress/lifecycle/reader markers, rename preserves edge evidence, and isolated audit module remains disconnected.');
