import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const read = async path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const require = createRequire(import.meta.url);
const { canStartAuthoritativeTransaction } = require('../.test-build/domain/transactionBoundary.js');
const [lifecycle, characterService, actionHandler, inventoryStore, patchService, characterScreen, packageJson, version, appVersion, mutationService, turnTransaction, transactionBoundary] = await Promise.all([
  read('services/characterLifecycle.ts'),
  read('services/authoritativeCharacterService.ts'),
  read('services/actionHandler.ts'),
  read('stores/useInventoryStore.ts'),
  read('execution/applyPatch.ts'),
  read('components/CharacterScreen.tsx'),
  read('package.json').then(JSON.parse),
  read('VERSION'),
  read('domain/version.ts'),
  read('services/authoritativeMutation.ts'),
  read('services/turnTransaction.ts'),
  read('domain/transactionBoundary.ts'),
]);

// Temporary-form NPC creation: AI generation is preflight-only; the new identity
// and its optional status-card projection must commit under one snapshot.
const createForm = lifecycle.slice(lifecycle.indexOf('export async function createCharacterFromTempForm'), lifecycle.indexOf('/** 返回上一步时'));
assert.match(createForm, /新人物生成失败；旧人物已经按规则彻底删除，不会恢复/,
  'A failed new identity generation must not claim the purged old identity was retained');
assert.match(createForm, /delete \(forgedForNewIdentity as Partial<Character>\)\.characterId/,
  'AI-provided identity IDs must be stripped before creating a new person');
assert.match(createForm, /delete \(forgedForNewIdentity as Partial<Character>\)\.entityVersion/,
  'AI-provided entity versions must not leak into a new identity');
assert.match(createForm, /await executeAuthoritativeMutation\([\s\S]*?commandType: 'character\.create'/,
  'Temporary-form character creation must own an authoritative transaction boundary');
assert.match(createForm, /matchesAtCommit[\s\S]*?已拒绝覆盖/,
  'Display-name uniqueness must be revalidated immediately before commit');
assert.match(createForm, /_internal_addOrUpdateCharacter\(finalChar\)[\s\S]*?erotic\.upsertCard[\s\S]*?createdCharacter = useCharacterStore/,
  'Character entity, status-card projection and canonical returned identity must be part of the same mutation');
assert.match(createForm, /if \(!createdCharacter\?\.characterId\) throw/,
  'Creation must fail closed unless the committed character has a stable CharacterId');

// AI text updates may not apply stale output after the user or another system has
// edited/replaced the character while the model request was in flight.
assert.match(characterService, /expectedEntityVersion\?: number/,
  'Authoritative character update must accept the source entity version');
assert.match(characterService, /latest\.entityVersion \|\| 0\) !== expectedEntityVersion/,
  'Authoritative character update must reject stale generated content');
const updateInfo = actionHandler.slice(actionHandler.indexOf('export async function updateCharacterInfo'), actionHandler.indexOf('export async function uploadCharacterImage'));
assert.match(updateInfo, /originalIdentity[\s\S]*?originalEntityVersion[\s\S]*?fetchUpdatedCharacterInfo/,
  'AI character profile update must capture stable identity and version before model generation');
assert.match(updateInfo, /await updateCharacterAuthoritatively\([\s\S]*?originalEntityVersion/,
  'AI character profile update must go through the authoritative mutation service');
assert.doesNotMatch(updateInfo, /_internal_updateCharacter\(/,
  'AI character profile update must not directly write the Character Store');
assert.match(patchService, /export async function applyCharacterPatch[\s\S]*?await executeAuthoritativeMutation[\s\S]*?mutate: \(\) => \{[\s\S]*?_internal_updateCharacter/,
  'Shared AI/player character patch entry point must use an authoritative snapshot boundary');
assert.match(patchService, /if \(source === 'ai'\)[\s\S]*?CHARACTER_AUTHORITY_FIELDS[\s\S]*?Aptitude\|cultivationLevel/,
  'The patch boundary must preserve AI restrictions on authoritative character fields');
assert.match(updateInfo, /transactionId = await beginTurnTransaction\('story'\)[\s\S]*?_setLoading\(true[\s\S]*?fetchUpdatedCharacterInfo[\s\S]*?updateCharacterAuthoritatively[\s\S]*?await commitTurnTransaction\(transactionId\)/,
  'AI profile refresh must capture its rollback snapshot before setting loading and commit the nested authoritative update');
assert.match(updateInfo, /if \(transactionId\)[\s\S]*?await rollbackTurnTransaction\(transactionId\)/,
  'AI profile refresh must rollback on generation, validation, or commit failure');
assert.match(updateInfo, /const joinsParentTransaction = hasActiveTurnTransaction\(\)[\s\S]*?if \(!joinsParentTransaction\) \{[\s\S]*?beginTurnTransaction\('story'\)[\s\S]*?_setLoading\(true/,
  'Standalone AI profile refresh must open its transaction before loading, while monthly updates join the parent');
assert.match(updateInfo, /else if \(joinsParentTransaction && generationCompleted\)[\s\S]*?throw err/,
  'A failed nested authoritative write must abort the parent world transaction');
assert.match(actionHandler, /async function writeEroticStatusCardAuthoritatively[\s\S]*?await executeAuthoritativeMutation[\s\S]*?upsertCard/,
  'Manual status-card edits remain authoritative and transactional');
const backgroundStatusRefresh = actionHandler.slice(
  actionHandler.indexOf('async function refreshEroticStatusForCommittedScene'),
  actionHandler.indexOf('function schedulePostCommitEroticStatusRefresh'),
);
assert.match(backgroundStatusRefresh, /await waitForGameTurnIdle\(\)[\s\S]*?isLatestEroticScene\(segmentId\)[\s\S]*?upsertCard/,
  'Story-derived status-card projection runs after commit and cannot join or roll back the narrative turn');
assert.doesNotMatch(backgroundStatusRefresh, /writeEroticStatusCardAuthoritatively/,
  'Background story projection must not open a nested write inside the player turn');
assert.doesNotMatch(actionHandler, /await _refreshEroticStatusFromStory\(segmentWithId\.story/,
  'The player narrative transaction must not wait for status-card AI generation');
assert.match(actionHandler, /await commitTurnTransaction\(transactionId\)[\s\S]*?turnCommitted = true[\s\S\S]*?schedulePostCommitEroticStatusRefresh/,
  'Status-card refresh is scheduled only after the player turn commits');
const manualCardRefresh = actionHandler.slice(actionHandler.indexOf('export async function refreshEroticStatusCard'), actionHandler.indexOf('export async function startGame'));
assert.match(manualCardRefresh, /transactionId = await beginTurnTransaction\('interaction'\)[\s\S]*?await writeEroticStatusCardAuthoritatively[\s\S]*?await commitTurnTransaction/);
assert.match(manualCardRefresh, /if \(transactionId\)[\s\S]*?await rollbackTurnTransaction/);
assert.match(characterScreen, /await actionHandler\.confirmCharacterSheetSave[\s\S]*?角色资料已保存/);

// NPC forge completion is a multi-store mutation: profile and optional mode
// status-card projection must join one outer transaction, and nested calls must
// not clear their caller's loading state. AI failure remains non-fatal, whereas
// authoritative write failure bubbles to the parent rollback boundary.
const npcForge = actionHandler.slice(actionHandler.indexOf('async function _fleshOutNpcDetails'), actionHandler.indexOf('async function _ensureCharacterExists'));
assert.match(npcForge, /const managesTransaction = !hasActiveTurnTransaction\(\)[\s\S]*?beginTurnTransaction\('story'\)/);
assert.match(npcForge, /const managesLoading = managesTransaction[\s\S]*?if \(managesTransaction\) \{[\s\S]*?_setLoading\(true/);
assert.match(npcForge, /await updateCharacterAuthoritatively\([\s\S]*?npc:genesis-details/);
assert.match(npcForge, /delete forgedForExistingIdentity\.characterId[\s\S]*?delete forgedForExistingIdentity\.entityVersion[\s\S]*?characterId: latest\.characterId[\s\S]*?entityVersion: latest\.entityVersion/,
  'AI NPC profiles must never replace stable entity identity or version');
assert.doesNotMatch(npcForge, /_internal_updateCharacter\(/,
  'NPC forge profile updates must not bypass the authoritative character service');
assert.match(npcForge, /await executeAuthoritativeMutation\([\s\S]*?npc:genesis-status-card[\s\S]*?upsertCard/);
assert.match(npcForge, /catch \(generationError\)[\s\S]*?Model generation remains advisory[\s\S]*?return/);
assert.match(npcForge, /Authoritative write failures propagate to the parent turn[\s\S]*?throw error/);

// Confirmed chronicle edits used to create NPCs and append world events with no
// single rollback point. They now own/join one command before loading or writes.
const chronicle = actionHandler.slice(actionHandler.indexOf('export async function applyChronicleSilent'), actionHandler.indexOf('export async function permanentlyDeleteCharacter'));
assert.match(chronicle, /await executeAuthoritativeMutation\([\s\S]*?commandType: 'world\.events\.add'[\s\S]*?beforeExecute: async \(\) =>/);
assert.match(chronicle, /_internal_addWorldEvents[\s\S]*?_ensureCharacterExists[\s\S]*?_internal_updateCharacter[\s\S]*?mutate: \(\) =>/);
assert.match(chronicle, /catch \(generationError\)[\s\S]*?Only model generation remains best-effort[\s\S]*?if \(events\.length\)[\s\S]*?_internal_addWorldEvents/,
  'Chronicle AI generation may fail softly, but accepted event writes must remain rollback-fatal');
assert.match(chronicle, /const joinsParentTransaction = hasActiveTurnTransaction\(\)[\s\S]*?if \(ownsLoadingState\) _setLoading\(true/);
assert.match(chronicle, /if \(ownsLoadingState\) _setLoading\(false\)/);

// Inventory rename/remove/reset are state mutations too. They must persist a
// pre-mutation snapshot and join an existing parent transaction when nested.
assert.match(inventoryStore, /_internal_renameItem: async \(itemId, newName\) => \{[\s\S]*?await executeAuthoritativeMutation/,
  'Inventory rename must use the authoritative mutation coordinator');
assert.match(inventoryStore, /_internal_removeItem: async \(itemId\) => \{[\s\S]*?await executeAuthoritativeMutation/,
  'Inventory removal must use the authoritative mutation coordinator');
assert.match(inventoryStore, /reset: async \(\) => \{[\s\S]*?await executeAuthoritativeMutation/,
  'Inventory reset must use the authoritative mutation coordinator');
assert.doesNotMatch(inventoryStore, /commitInventoryMutation|gameCommandExecutor/,
  'Inventory single-store mutations must not bypass the shared durable snapshot boundary');
assert.equal((actionHandler.match(/await useInventoryStore\.getState\(\)\.reset\(\)/g) || []).length, 2,
  'New-game and restart flows must await the now-async transactional inventory reset');

// Loading normally blocks writes; the only narrow exception is a new-world
// bootstrap. It must never bypass a reserved or active transaction.
assert.equal(canStartAuthoritativeTransaction({ transactionReserved: false, activeTransaction: false, isLoading: true }), false);
assert.equal(canStartAuthoritativeTransaction({ transactionReserved: false, activeTransaction: false, isLoading: true, allowWhileLoading: true }), true);
assert.equal(canStartAuthoritativeTransaction({ transactionReserved: true, activeTransaction: false, isLoading: true, allowWhileLoading: true }), false);
assert.equal(canStartAuthoritativeTransaction({ transactionReserved: false, activeTransaction: true, isLoading: true, allowWhileLoading: true }), false);
assert.equal(canStartAuthoritativeTransaction({ transactionReserved: false, activeTransaction: false, isLoading: false }), true);
assert.match(turnTransaction, /canStartAuthoritativeTransaction\([\s\S]*?allowWhileLoading: options\.allowWhileLoading/);
assert.match(mutationService, /allowWhileLoading && input\.commandType !== 'world\.initialize'/);
assert.match(actionHandler, /commandType: 'world\.initialize'[\s\S]*?allowWhileLoading: true[\s\S]*?beforeExecute: async \(\) => \{[\s\S]*?_internal_setCultivationSystemMap[\s\S]*?applyConfirmedTemplate[\s\S]*?_setStoryHistory\(\[segmentWithId\]\)[\s\S]*?synchronizeRelationEdgesFromCharacters[\s\S]*?_internal_addItems[\s\S]*?mutate: \(\) =>/);
const startGame = actionHandler.slice(actionHandler.indexOf('export async function startGame'), actionHandler.indexOf('export async function restartGame'));
assert.ok(startGame.indexOf('generateInitialGameData') < startGame.indexOf("commandType: 'world.initialize'"),
  'AI initial-world generation must complete before any canonical reset begins');
assert.match(startGame, /commandType: 'world\.initialize'[\s\S]*?beforeExecute: async \(\) => \{[\s\S]*?_internal_clearAllCharacters[\s\S]*?_setStoryHistory\(\[\]\)[\s\S]*?useWorldStore\.getState\(\)\.reset\(\)[\s\S]*?_internal_setCultivationSystemMap/,
  'Old-world reset must join the same rollback point as generated-world initialization');
assert.ok(startGame.indexOf('await characterImageService.reconcileCharacterImageOwnership') > startGame.indexOf("commandType: 'world.initialize'"),
  'Orphan character-image assets must be reconciled only after the new world initialization commits');
assert.doesNotMatch(startGame.slice(0, startGame.indexOf("commandType: 'world.initialize'")), /commandType: 'world\.reset'/,
  'There must not be a separately committed reset before initial-world preflight');
assert.match(actionHandler, /if \(useGameStore\.getState\(\)\.gamePhase !== GamePhase\.SETUP\)[\s\S]*?拒绝重复初始化世界/);
assert.match(actionHandler, /const overrideProtagonistFromDesc = \(desc: string, proto: any\)[\s\S]*?delete next\.characterId[\s\S]*?delete next\.entityVersion/,
  'Initial protagonist stable identity must be allocated locally rather than accepted from AI JSON');
assert.match(transactionBoundary, /export function canStartAuthoritativeTransaction/);

// Release identity must match the package and app-visible version.
assert.equal(version.trim(), packageJson.version);
assert.match(appVersion, new RegExp(`APP_VERSION = '${packageJson.version.replaceAll('.', '\\.')}'`),
  'The in-app displayed version must not lag behind the package/release version');

console.log('V20.20 P1 authoritative character/inventory/world-initialization write-boundary tests passed');
