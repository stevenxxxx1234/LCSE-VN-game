import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertGameCommandsDeclaredAndRegistered } from './game-command-registration-assertions.mjs';

const interviewService = readFileSync(new URL('../services/factionAdmissionInterviewService.ts', import.meta.url), 'utf8');
const commands = readFileSync(new URL('../domain/gameCommand.ts', import.meta.url), 'utf8');
const admissionRules = readFileSync(new URL('../domain/factionAdmissionRules.ts', import.meta.url), 'utf8');
const candidateRules = readFileSync(new URL('../domain/playerJobInterviewRules.ts', import.meta.url), 'utf8');

assertGameCommandsDeclaredAndRegistered(commands, ["faction.admission.interview.prepare","faction.admission.interview.select"]);
assert.ok(admissionRules.includes("'candidate-drafts-ready' | 'interviewers-selected'"));
assert.ok(admissionRules.includes('revision: number;'));
assert.ok(interviewService.includes('export async function selectPlayerJobInterviewersForAdmission('));
assert.ok(interviewService.includes('validateFactionAdmissionCSelection(plan, cSelection)'));
assert.ok(!interviewService.includes('validateFactionAdmissionSelection(plan, cSelection)'));
assert.ok(interviewService.includes('validatePlayerJobInterviewerSelectionV1(candidateIds, input.selectedCandidateIds)'));
assert.ok(interviewService.includes('PLAYER_JOB_INTERVIEW_SELECTED_CANDIDATE_NAME_ALREADY_EXISTS'));
assert.ok(interviewService.includes('assertInterviewerNamesRemainAvailable(drafts.map(row => row.character.name))'));
assert.ok(interviewService.includes("commandType: 'faction.admission.interview.select'"));
assert.ok(interviewService.includes('beforeExecute: async () =>'));
assert.ok(interviewService.includes('PLAYER_JOB_INTERVIEW_SOURCE_CHANGED_REQUIRES_REGENERATION'));
assert.ok(interviewService.includes('revision: currentInterview.revision + 1'));
assert.ok(interviewService.includes('PLAYER_JOB_INTERVIEW_SELECTION_READBACK_MISMATCH'));
assert.ok(interviewService.includes('PLAYER_JOB_INTERVIEW_SELECTION_POST_COMMIT_READBACK_MISMATCH'));

// The selection command may only persist the selected IDs and interview-state metadata.
// It must not create Characters, relationships, membership, contracts or salary/assets.
const selectionStart = interviewService.indexOf('export async function selectPlayerJobInterviewersForAdmission(');
const materializationStart = interviewService.indexOf('export async function materializeSelectedPlayerJobInterviewersForAdmission(');
assert.ok(selectionStart >= 0 && materializationStart > selectionStart, 'the V451 selection and V454 materialization commands must have separate function boundaries');
const selectionFunction = interviewService.slice(selectionStart, materializationStart);
for (const forbidden of [
  '_internal_addOrUpdateCharacter',
  '_internal_updateCharacter',
  'applyGeneratedRelationshipCandidatesForCharacter',
  'useRelationshipStore',
  'hireCharacterToFaction',
  'terminateProfessionContract',
]) {
  assert.ok(!selectionFunction.includes(forbidden), 'interviewer selection must not materialize or hire a Character: ' + forbidden);
}

assert.ok(candidateRules.includes('PLAYER_JOB_INTERVIEW_SELECTION_COUNT_OR_DUPLICATE_INVALID'));
assert.ok(candidateRules.includes('PLAYER_JOB_INTERVIEW_SELECTED_CANDIDATE_UNKNOWN'));
console.log('V451 C-layer-isolated interviewer selection, 1–3 candidate gate, optimistic source revalidation and transaction/readback — PASS');
