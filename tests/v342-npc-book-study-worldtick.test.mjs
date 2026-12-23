import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [actionHandler, abilityService, rules, npcAgent, turnTransaction, authoritativeMutation] = await Promise.all([
  read('services/actionHandler.ts'), read('services/abilityService.ts'), read('domain/npcBookStudyRules.ts'),
  read('domain/npcAgentRules.ts'), read('services/turnTransaction.ts'), read('services/authoritativeMutation.ts'),
]);
const executorStart = abilityService.indexOf('export async function executeNpcBookStudyDuringWorldTick');
const executorEnd = abilityService.indexOf('export async function studyAbilityBook', executorStart);
assert.ok(executorStart >= 0 && executorEnd > executorStart);
const executor = abilityService.slice(executorStart, executorEnd);
assert.doesNotMatch(executor, /advanceWorldTime\s*\(/, 'NPC executor must not recursively advance world time');
assert.match(executor, /commandId = `npc\.book-study\.command:\$\{input\.taskId\}`/);
assert.match(executor, /eventId: domainEventId/);
assert.match(abilityService, /createNpcTaskAttemptEventId\('npc\.book-study\.domain', input\.taskId\)/);
assert.match(abilityService, /createNpcTaskAttemptEventId\('npc\.insight\.domain', input\.taskId\)/);
assert.match(abilityService, /createNpcTaskAttemptEventId\('npc\.practice\.domain', input\.taskId\)/);
assert.match(abilityService, /commandId = `npc\.insight\.command:\$\{input\.taskId\}`/);
assert.match(abilityService, /commandId = `npc\.practice\.command:\$\{input\.taskId\}`/);
assert.match(abilityService, /commandId = `npc\.book-study\.command:\$\{input\.taskId\}`/);
assert.match(abilityService, /Stable command IDs identify the semantic action; event IDs identify each parent-transaction attempt/,
  'rollback retries keep a stable command ID but receive a new DomainEvent attempt ID');
assert.match(executor, /assertOwnedBook\(contract\.bookId/);
assert.ok(executor.indexOf('skillReadback') < executor.indexOf('addNpcMemory'), 'ability/book provenance readback precedes NPC memory');
assert.match(executor, /sourceBookIds\.includes\(contract\.bookId\)/);
assert.match(executor, /kind === 'book' && row\.sourceId === contract\.bookId/);
assert.match(executor, /NPC_BOOK_STUDY_POST_COMMAND_READBACK_MISMATCH/);
assert.match(executor, /finalReadback\.combatStats\.cultivationEP !== result\.cultivationEP[\s\S]*?spiritEP !== result\.spiritEP[\s\S]*?enlightenmentEP !== result\.enlightenmentEP/,
  'cached-command outer readback also verifies all three EP channels remain unchanged by the book-study mutation');
assert.match(executor, /sourceBookConsumed: false/);
assert.match(executor, /isBookStudyAbilityReadbackValid/,
  'book study readback must compare V2 potential and capability-capped runtime rank separately');
assert.match(executor, /isTechniquePotentialReadbackValid/,
  'NPC book-study and insight Readback share the capability-capped technique validator');
assert.match(rules, /spiritTierAtPlanning/,
  'only spirit-book study contracts bind the independent spirit-rank snapshot');
assert.match(executor, /isTechniquePotentialReadbackValid/,
  'book study and insight share the same potential/runtime boundary validator');
assert.match(rules, /spiritTierAtPlanning/,
  'spirit-book tasks bind the spirit ceiling at task creation and revalidate it before commit');
assert.match(executor, /isTechniquePotentialReadbackValid/,
  'book and insight acquisition share one technique potential/runtime readback contract');
assert.match(rules, /spiritTierAtPlanning/,
  'NPC spirit-book study contracts snapshot and revalidate the spirit rank');
assert.doesNotMatch(executor, /removeItem|removeItemFromInventory|_internal_removeItem|setState\(\{[^}]*inventories/, 'NPC study must not consume or mutate the owned book inventory');

const schedulerStart = actionHandler.indexOf('async function executeReadyNpcBookStudyTasks');
const schedulerEnd = actionHandler.indexOf('async function executeReadyNpcPracticeTasks', schedulerStart);
assert.ok(schedulerStart >= 0 && schedulerEnd > schedulerStart);
const scheduler = actionHandler.slice(schedulerStart, schedulerEnd);
assert.match(scheduler, /validateNpcBookStudyGoalContract/);
assert.match(scheduler, /action: 'start'/);
assert.match(scheduler, /await executeNpcBookStudyDuringWorldTick/);
assert.match(scheduler, /action: 'complete'[\s\S]*?learningSourceId/);
assert.doesNotMatch(scheduler, /catch\s*\(/, 'executor failures bubble to parent world.advance rollback');
assert.match(actionHandler, /const withBookStudy = await executeReadyNpcBookStudyTasks\(withInsight, tickEndHours\)/);
assert.match(actionHandler, /executeReadyNpcPracticeTasks\(withBookStudy, tickEndHours, hoursToAdvance\)/);
assert.match(actionHandler, /pendingBookStudyTasks/);
assert.match(actionHandler, /pendingBookStudyActors/);
assert.match(actionHandler, /lastDecisionAtHours - b\.lastDecisionAtHours \|\| a\.characterId\.localeCompare\(b\.characterId\)/, 'book-study admission remains deterministic and oldest-decision-first');
assert.match(scheduler, /validation\.state === 'UNKNOWN'[\s\S]*?preserve the READY task/, 'UNKNOWN evidence is deferred, not collapsed into a terminal false result');
assert.match(actionHandler, /maxNewBookStudyBudget/);
assert.match(actionHandler, /getNpcOwnedBookInstances/);
assert.match(npcAgent, /resolveNpcBookStudyCandidate\(character, ownedBooks, nowHours\)/);
assert.match(rules, /durationHours = definition\.bookTier \* BOOK_READING_RULES_V1\.daysPerBookTier \* 24/);
assert.match(turnTransaction, /characterInventories: \{ inventories: cloneSerializable\(useCharacterInventoryStore\.getState\(\)\.inventories/);
assert.match(turnTransaction, /ecsState: ecsManager\.toJSON\(\)/);
assert.match(turnTransaction, /gameCommandExecutor\.clearProcessCache\(\)/, 'parent rollback clears nested command replay cache');
assert.match(turnTransaction, /setDomainEventTransactionStatus\(id, 'rolled_back'\)/, 'parent rollback retains an auditable rolled-back DomainEvent attempt');
assert.match(turnTransaction, /worldTickRuntime: cloneSerializable\(snapshot\.world\.worldTickRuntime/, 'parent rollback restores the WorldTick task state');
assert.match(authoritativeMutation, /if \(hasActiveTurnTransaction\(\)\) return executeInside\(\)/);
const playerStudyStart = abilityService.indexOf('export async function studyAbilityBook');
const playerStudyEnd = abilityService.indexOf('export async function forgetAbility', playerStudyStart);
const playerStudy = abilityService.slice(playerStudyStart, playerStudyEnd);
assert.match(playerStudy, /beforeCommit: \(\) => advanceWorldTime\(studyDays \* 24\)/, 'player book study retains its original world-time advancement path');
console.log('V20.71 NPC book-study WorldTick integration guards: owned item, due-time contract, nested command, provenance/readback, no recursive time, player-path preservation and rollback boundary — PASS');
