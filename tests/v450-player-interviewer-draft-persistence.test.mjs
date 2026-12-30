import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const preview = readFileSync(new URL('../services/playerJobInterviewCandidateService.ts', import.meta.url), 'utf8');
const persistence = readFileSync(new URL('../services/factionAdmissionInterviewService.ts', import.meta.url), 'utf8');
const admission = readFileSync(new URL('../services/factionAdmissionService.ts', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../domain/factionAdmissionRules.ts', import.meta.url), 'utf8');
const interviewRules = readFileSync(new URL('../domain/playerJobInterviewRules.ts', import.meta.url), 'utf8');
const commands = readFileSync(new URL('../domain/gameCommand.ts', import.meta.url), 'utf8');

assert.ok(rules.includes('export interface FactionAdmissionInterviewerDraftV1'));
assert.ok(rules.includes('export interface FactionAdmissionPlayerInterviewV1'));
assert.ok(rules.includes('playerInterview?: FactionAdmissionPlayerInterviewV1'));
assert.ok(persistence.includes('export async function preparePlayerJobInterviewForAdmission('));
assert.ok(persistence.includes('generatePlayerJobInterviewCandidateSeeds(initial.context, input.aiConfig)'));
assert.ok(persistence.includes('const cSelection = {'));
assert.ok(!persistence.includes('validateFactionAdmissionSelection(plan, application.selection)'));
assert.ok(persistence.includes('cDimensionStatus: application.dimensionStatuses?.C ?? \'pending\''));
assert.ok(persistence.includes('jobOpeningIds: [...cSelection.jobOpeningIds]'));
assert.ok(!persistence.includes('dimensionStatuses: application.dimensionStatuses'));
assert.ok(interviewRules.includes('validatePlayerJobInterviewerSelectionV1'));
assert.ok(persistence.includes('preparePlayerJobInterviewerCharacterDrafts({ context: initial.context, candidates: seeds })'));
assert.ok(persistence.includes('beforeExecute: async () =>'));
assert.ok(persistence.includes('PLAYER_JOB_INTERVIEW_SOURCE_CHANGED_REQUIRES_RETRY'));
assert.ok(persistence.includes('assertInterviewerNamesRemainAvailable(drafts.map(row => row.character.name))'));
assert.ok(persistence.includes('executeAuthoritativeMutation({'));
assert.ok(persistence.includes('faction.admission.interview.prepare'));
assert.ok(persistence.includes('const playerInterview: FactionAdmissionPlayerInterviewV1 = {'));
assert.ok(persistence.includes('selectedCandidateIds: []'));
assert.ok(persistence.includes('PLAYER_JOB_INTERVIEW_DRAFTS_READBACK_MISMATCH'));
assert.ok(commands.includes("| 'faction.admission.interview.prepare'"));
// GameCommandType is intentionally a pipe-delimited union while GAME_COMMAND_TYPES
// is the runtime registry. Assert each interview command in both representations;
// do not couple this persistence test to a legacy comma-separated formatting layout.
const interviewCommands = [
  'faction.admission.interview.prepare',
  'faction.admission.interview.select',
  'faction.admission.interview.materialize',
  'faction.admission.interview.strategy.configure',
  'faction.admission.interview.evaluate',
  'faction.admission.interview.scene.commit',
  'faction.admission.interview.result.record',
  'faction.admission.interview.round.decision',
  'faction.admission.interview.salary.accept',
  'faction.cohort.member.materialize',
];
const unionStart = commands.indexOf('export type GameCommandType');
const registryStart = commands.indexOf('export const GAME_COMMAND_TYPES');
const unionEnd = commands.indexOf(';', unionStart);
const registryOpen = commands.indexOf('[', registryStart);
const registryEnd = commands.indexOf('];', registryOpen);
const commandUnion = unionStart >= 0 && unionEnd > unionStart ? commands.slice(unionStart, unionEnd) : '';
const commandRegistry = registryStart >= 0 && registryEnd > registryOpen ? commands.slice(registryOpen + 1, registryEnd) : '';
assert.ok(commandUnion, 'GameCommandType union must be discoverable');
assert.ok(commandRegistry, 'GAME_COMMAND_TYPES runtime registry must be discoverable');
for (const command of interviewCommands) {
  assert.ok(commandUnion.includes(`'| ${command}'`), `interview command missing from GameCommandType: ${command}`);
  assert.ok(commandRegistry.includes(`'${command}'`), `interview command missing from GAME_COMMAND_TYPES: ${command}`);
}
assert.ok(persistence.includes('_internal_setCountries(nextCountries)'));
assert.ok(admission.includes('structuredClone(record.playerInterview)'));
assert.ok(preview.includes('export async function preparePlayerJobInterviewerCharacterDrafts('));
assert.ok(preview.includes('delete character.characterId'));
assert.ok(preview.includes('delete character.entityVersion'));
assert.ok(!preview.includes('executeAuthoritativeMutation'));
assert.ok(persistence.includes("from './playerJobInterviewCandidateService'"));

// Preparing drafts is an application-state write only. It must never add interviewer
// Characters or relationship edges; those require a later selected-candidate command.
for (const forbidden of [
  '_internal_addOrUpdateCharacter',
  '_internal_updateCharacter',
  'applyGeneratedRelationshipCandidatesForCharacter',
  'useRelationshipStore',
  'createCharacterFromTempForm',
]) {
  assert.ok(!preview.includes(forbidden), 'read-only candidate preview must not write world state: ' + forbidden);
}
console.log('V450 application-bound interviewer draft persistence, optimistic source revalidation, transaction/readback and isolated read-only preview service — PASS');
