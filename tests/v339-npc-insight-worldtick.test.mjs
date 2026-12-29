import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [actionHandler, abilityService, practiceRules, insightRules, transactionService, transactionLifecycle, turnTransaction] = await Promise.all([
  read('services/actionHandler.ts'), read('services/abilityService.ts'), read('domain/npcPracticeRules.ts'),
  read('domain/npcInsightRules.ts'), read('services/authoritativeMutation.ts'),
  read('domain/transactionBoundary.ts'), read('services/turnTransaction.ts'),
]);

const insightExecutorStart = abilityService.indexOf('export async function executeNpcInsightDuringWorldTick');
const insightExecutorEnd = abilityService.indexOf('function assertOwnedBook', insightExecutorStart);
const insightExecutor = abilityService.slice(insightExecutorStart, insightExecutorEnd);
assert.ok(insightExecutorStart >= 0 && insightExecutorEnd > insightExecutorStart);
assert.doesNotMatch(insightExecutor, /advanceWorldTime\s*\(/, 'NPC insight executor must not recursively advance world time');
assert.match(insightExecutor, /commandId = `npc\.insight\.command:\$\{input\.taskId\}`/);
assert.match(insightExecutor, /eventId: domainEventId/);
assert.ok(insightExecutor.indexOf('skillReadback') < insightExecutor.indexOf('addNpcMemory'), 'authoritative ability/provenance readback precedes learning memory');
assert.ok(insightExecutor.indexOf('finalReadback') < insightExecutor.indexOf('return { ability:'), 'in-mutation final ability, provenance and memory readback precedes success');
assert.match(insightExecutor, /outer readback also runs when the command gateway returns a cached/);
assert.match(insightExecutor, /NPC_INSIGHT_POST_COMMAND_READBACK_MISMATCH/);
assert.match(insightExecutor, /kind === 'enlightenment'[\s\S]*?sourceId === contract\.abilityId/);
assert.match(insightExecutor, /readbackAbility\.source !== '悟道'/);
assert.match(insightExecutor, /femaleOnly: contract\.femaleOnly[\s\S]*?dualCultivation: contract\.dualCultivation[\s\S]*?femaleNpcOnly: contract\.femaleNpcOnly/,
  'female dual-heart flags are copied from the frozen NPC insight contract into the authoritative ability candidate');
assert.match(insightExecutor, /readbackAbility\.dualCultivation !== expectedTechniqueMetadata\.dualCultivation/,
  'the first authoritative Readback verifies the canonical template-resolved main-heart dual marker');
assert.match(insightExecutor, /dualCultivationGrowthBonusBps !== readbackAbility\.effectProfile\?\.cultivationGrowthBonusBps/,
  'dual-heart scene growth is persisted as a separate modifier while ordinary self-cultivation remains active');
assert.match(abilityService, /dualCultivation: input\.dualCultivation === true/,
  'insight-generated effect profiles are generated with the contract dual marker');
assert.match(abilityService, /resolveTechniqueDefinitionMetadata/,
  'insight-generated records share the canonical category/mode/scope registry');
assert.match(insightRules, /const mainHeartCandidate: NpcInsightCandidate = femaleNpc/,
  'female NPC main-heart insight uses the dual-heart template while male insight stays ordinary');
assert.match(insightRules, /currentCandidate\.dualCultivation !== value\.dualCultivation/,
  'pending insight contracts conflict when the candidate gender/scope metadata changes');
assert.match(insightExecutor, /finalAbility\.potentialTier !== contract\.tier/,
  'cached NPC insight readback compares book potential instead of the attained runtime tier');
assert.match(insightExecutor, /isTechniquePotentialReadbackValid/,
  'NPC insight readback also enforces the character capability ceiling');
assert.match(insightRules, /spiritTierAtPlanning/,
  'spirit insight contracts snapshot the separate spirit rank');
assert.match(insightExecutor, /cultivationEP !== epBefore\.cultivation[\s\S]*?spiritEP !== epBefore\.spirit[\s\S]*?enlightenmentEP !== epBefore\.enlightenment/);

const insightSchedulerStart = actionHandler.indexOf('async function executeReadyNpcInsightTasks');
const insightSchedulerEnd = actionHandler.indexOf('async function executeReadyNpcPracticeTasks', insightSchedulerStart);
const insightScheduler = actionHandler.slice(insightSchedulerStart, insightSchedulerEnd);
assert.ok(insightSchedulerStart >= 0 && insightSchedulerEnd > insightSchedulerStart);
assert.match(insightScheduler, /validateNpcInsightGoalContract/);
assert.match(insightScheduler, /actors\.length === 0 \? 'UNKNOWN' as const : 'CONFLICT' as const/, 'missing and duplicate actor identity outcomes remain distinct');
assert.match(insightScheduler, /\$\{validation\.state\}:\$\{validation\.reason\}/, 'UNKNOWN and CONFLICT outcomes remain distinguishable in task evidence');
assert.match(insightScheduler, /_internal_transitionReadyWorldTask\([\s\S]*?action: 'start'/);
assert.match(insightScheduler, /await executeNpcInsightDuringWorldTick/);
assert.match(insightScheduler, /action: 'complete'[\s\S]*?learningSourceId/);
assert.doesNotMatch(insightScheduler, /catch\s*\(/, 'execution failure must bubble to the parent world.advance rollback boundary');
assert.match(actionHandler, /dueAtWorldHours: contract\.dueAtWorldHours/);
assert.match(actionHandler, /const withInsight = await executeReadyNpcInsightTasks\(summary, tickEndHours\)/);
assert.match(actionHandler, /const withBookStudy = await executeReadyNpcBookStudyTasks\(withInsight, tickEndHours\)/);
assert.match(actionHandler, /executeReadyNpcPracticeTasks\(withBookStudy, tickEndHours, hoursToAdvance\)/, 'new V20.71 book-study slice shares the existing practice budget without changing the practice executor');
assert.match(actionHandler, /remainingWorldTaskBudget[\s\S]*?maxNewInsightBudget[\s\S]*?newPracticeBudget/);

assert.match(transactionService, /if \(hasActiveTurnTransaction\(\)\) return executeInside\(\)/,
  'nested insight command joins the active parent transaction');
assert.match(transactionService, /beforeExecute\?\.\(\)[\s\S]*?gameCommandExecutor\.execute/);
assert.match(actionHandler, /beforeExecute: async \(\) => \{\s*tickRuntimeSummary = await advanceTimeAndWorldCore/);
assert.match(actionHandler, /const withInsight = await executeReadyNpcInsightTasks/,
  'insight executor runs within the world.advance beforeExecute callback');
assert.match(transactionLifecycle, /catch \(primaryError\)[\s\S]*?await adapter\.rollback\(transactionId\)[\s\S]*?throw primaryError/);
assert.match(turnTransaction, /worldTickRuntime: world\.worldTickRuntime/,
  'parent snapshot captures WorldTick queue and task lifecycle');
assert.match(turnTransaction, /ecsState: ecsManager\.toJSON\(\)/,
  'parent snapshot captures authoritative character skill and NPC memory state');
assert.match(turnTransaction, /setDomainEventTransactionStatus\(id, 'rolled_back'\)/,
  'parent rollback marks the associated event journal transaction rolled back');

const playerInsightStart = abilityService.indexOf('export async function createAbilityThroughInsight');
const playerInsightEnd = abilityService.indexOf('export interface ExecuteNpcInsightResult', playerInsightStart);
const playerInsight = abilityService.slice(playerInsightStart, playerInsightEnd);
assert.match(playerInsight, /beforeCommit: \(\) => advanceWorldTime\(hours\)/,
  'player insight keeps its existing world-time cost path');
assert.match(playerInsight, /buildInsightAbilityCandidate/,
  'NPC and player insight reuse the same deterministic ability candidate validation');
assert.match(insightRules, /const durationHours = tier \* NPC_INSIGHT_RULESET_V1\.hoursPerTier/);
assert.match(insightRules, /nowWorldHours < Number\(value\.dueAtWorldHours\)/,
  'NPC insight cannot be committed before its existing tier-based time cost elapses');
console.log('V20.73 NPC insight WorldTick integration guards: nested command, elapsed-time gate, readback-before-memory, shared task budget and parent rollback wiring — PASS');
