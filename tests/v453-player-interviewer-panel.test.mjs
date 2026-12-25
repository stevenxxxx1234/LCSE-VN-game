import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const panel = readFileSync(new URL('../components/FactionAdmissionInterviewPanel.tsx', import.meta.url), 'utf8');
const parent = readFileSync(new URL('../components/FactionAdmissionPanel.tsx', import.meta.url), 'utf8');
const service = readFileSync(new URL('../services/factionAdmissionInterviewService.ts', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../domain/playerJobInterviewRules.ts', import.meta.url), 'utf8');

assert.ok(parent.includes('useWorldStore(state => state.countries)'));
assert.ok(parent.includes('<FactionAdmissionInterviewPanel'));
assert.ok(parent.includes("application.dimensionStatuses?.C === 'pending'"));
assert.ok(panel.includes('useSettingsStore(state => state.aiConfig)'));
assert.ok(panel.includes('state.getProtagonist()?.characterId === applicantCharacterId'));
assert.ok(panel.includes('preparePlayerJobInterviewForAdmission({'));
assert.ok(panel.includes('selectPlayerJobInterviewersForAdmission({'));
assert.ok(panel.includes("makeRequestId('prepare')"));
assert.ok(panel.includes("makeRequestId('select')"));
assert.ok(panel.includes('selectedIds.length < 1 || selectedIds.length > 3'));
assert.ok(panel.includes('selectedIds.length >= 3'));
assert.ok(panel.includes('Object.entries(character)'));
assert.ok(panel.includes('查看完整人物面板'));
assert.ok(panel.includes('portraitUrl'));
assert.ok(panel.includes('fullBodyPortraitUrl'));
assert.ok(panel.includes('尚无 CharacterId'));
assert.ok(service.includes('export async function preparePlayerJobInterviewForAdmission('));
assert.ok(service.includes('export async function selectPlayerJobInterviewersForAdmission('));
assert.ok(rules.includes('validatePlayerJobInterviewerSelectionV1'));

for (const forbidden of [
  '_internal_addOrUpdateCharacter',
  'createCharacterFromTempForm',
  'hireCharacterToFaction',
  'useRelationshipStore',
  'applyGeneratedRelationshipCandidatesForCharacter',
]) {
  assert.ok(!panel.includes(forbidden), 'the preview UI must not create/hire world Characters: ' + forbidden);
}
console.log('V453 player-only interviewer panel, full read-only Character preview, 1–3 selection and authoritative selection service wiring — PASS');
