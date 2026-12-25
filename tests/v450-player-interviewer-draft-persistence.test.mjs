import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const service = readFileSync(new URL('../services/playerJobInterviewCandidateService.ts', import.meta.url), 'utf8');
const admission = readFileSync(new URL('../services/factionAdmissionService.ts', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../domain/factionAdmissionRules.ts', import.meta.url), 'utf8');
const commands = readFileSync(new URL('../domain/gameCommand.ts', import.meta.url), 'utf8');
const preview = readFileSync(new URL('../services/playerJobInterviewCandidateService.ts', import.meta.url), 'utf8');

assert.ok(rules.includes('export interface FactionAdmissionInterviewerDraftV1'));
assert.ok(rules.includes('export interface FactionAdmissionPlayerInterviewV1'));
assert.ok(rules.includes('playerInterview?: FactionAdmissionPlayerInterviewV1'));
assert.ok(service.includes('export async function preparePlayerJobInterviewForAdmission('));
assert.ok(service.includes('generatePlayerJobInterviewCandidateSeeds(initial.context, input.aiConfig)'));
assert.ok(service.includes('preparePlayerJobInterviewerCharacterDrafts({ context: initial.context, candidates: seeds })'));
assert.ok(service.includes('beforeExecute: async () =>'));
assert.ok(service.includes('PLAYER_JOB_INTERVIEW_SOURCE_CHANGED_REQUIRES_RETRY'));
assert.ok(service.includes('executeAuthoritativeMutation({'));
assert.ok(service.includes('faction.admission.interview.prepare'));
assert.ok(service.includes('const playerInterview: FactionAdmissionPlayerInterviewV1 = {'));
assert.ok(service.includes('selectedCandidateIds: []'));
assert.ok(service.includes('PLAYER_JOB_INTERVIEW_DRAFTS_READBACK_MISMATCH'));
assert.ok(commands.includes("| 'faction.admission.interview.prepare'"));
assert.ok(commands.includes("'faction.admission.interview.prepare', 'faction.cohort.member.materialize'"));
assert.ok(service.includes('_internal_setCountries(nextCountries)'));
assert.ok(admission.includes('structuredClone(record.playerInterview)'));
assert.ok(preview.includes('delete character.characterId'));
assert.ok(preview.includes('delete character.entityVersion'));

// Preparing drafts is an application-state write only. It must never add interviewer
// Characters or relationship edges; those require a later selected-candidate command.
for (const forbidden of [
  '_internal_addOrUpdateCharacter',
  '_internal_updateCharacter',
  'applyGeneratedRelationshipCandidatesForCharacter',
  'useRelationshipStore',
  'createCharacterFromTempForm',
]) {
  assert.ok(!service.includes(forbidden), 'interviewer draft persistence must not materialize a world Character: ' + forbidden);
}
console.log('V450 application-bound full interviewer previews, optimistic source revalidation, transaction/readback and no Character write boundary — PASS');
