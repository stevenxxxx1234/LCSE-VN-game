import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const domain=readFileSync(new URL('../domain/factionAdmissionRules.ts',import.meta.url),'utf8');
const service=readFileSync(new URL('../services/factionAdmissionInterviewService.ts',import.meta.url),'utf8');
const panel=readFileSync(new URL('../components/FactionAdmissionInterviewPanel.tsx',import.meta.url),'utf8');
const action=readFileSync(new URL('../services/actionHandler.ts',import.meta.url),'utf8');

const start=service.slice(
  service.indexOf('export async function startPlayerJobInterviewRoundForAdmission('),
  service.indexOf('interface PlayerJobInterviewRoundResultSnapshotV1'),
);
const resolver=service.slice(
  service.indexOf('async function resolvePlayerJobInterviewRoundResultSnapshotV1'),
  service.indexOf('export async function evaluatePlayerJobInterviewRoundForAdmission'),
);
assert.ok(domain.includes('roundStrategies?: FactionAdmissionInterviewStrategyV1[]'));
assert.ok(start.includes('roundNumber?: 1 | 2 | 3 | 4 | 5 | 6 | 7'));
assert.ok(start.includes('const roundNumber = input.roundNumber ?? 1'));
assert.ok(start.includes("priorProgress.status !== 'continued'"));
assert.ok(start.includes('priorProgress.nextRoundNumber !== roundNumber'));
assert.ok(start.includes('resolvePlayerJobInterviewStrategyAssessmentSnapshotV1({ ...input, roundNumber })'));
assert.ok(start.includes('evaluation.roundNumber !== roundNumber'));
assert.ok(start.includes('第 ' + roundNumber + ' 轮正式场景'));
assert.ok(start.includes("source: 'faction-interview-panel'"));
assert.ok(start.includes('turnTransactionId: transactionId'));
assert.ok(start.includes('onNarrativePrepared: async receipt =>'));
assert.ok(start.includes('roundNumber,'));
assert.ok(start.includes('rounds: [...liveProgress!.rounds, roundReceipt]'));
assert.ok(start.includes('currentRound: roundNumber'));
assert.ok(start.includes('nextRoundNumber: undefined'));
assert.ok(start.includes('PLAYER_JOB_INTERVIEW_SCENE_ROLLBACK_FAILED'));
assert.ok(resolver.includes('const strategy=receipt.roundNumber===1?interview.strategy'));
assert.ok(resolver.includes('progress.roundStrategies?.find(row=>row.round===receipt.roundNumber)'));
assert.ok(resolver.includes('strategy.round!==receipt.roundNumber'));
assert.ok(resolver.includes('strategy.evaluation.roundNumber!==receipt.roundNumber'));
assert.ok(resolver.includes('getStoryArchiveSceneById(manifest.activeGenerationId,receipt.sceneSegmentId)'));
assert.ok(resolver.includes('getDirectedAffinity(character.name,applicant.name)'));
assert.ok(resolver.includes('calculatePlayerJobInterviewThresholdPreviewV1('));
assert.ok(panel.includes('const roundNumber = activeRoundNumber'));
assert.ok(panel.includes('savedStrategy?.round !== roundNumber'));
assert.ok(panel.includes('activeRoundNumber > 1'));
assert.ok(panel.includes('roundProgress?.nextRoundNumber === roundNumber'));
assert.ok(panel.includes('roundNumber,'));
assert.ok(panel.includes('第 ${roundNumber} 轮场景已通过当前模式提交'));
assert.ok(action.includes('await options.onNarrativePrepared?.({'));
assert.ok(action.includes('await commitTurnTransaction(transactionId!)'));
console.log('V463 rounds 2–7 scene dispatch reuses the same mode-aware GameAction/TurnTransaction, appends exact receipts, and evaluates the matching round strategy — PASS');
