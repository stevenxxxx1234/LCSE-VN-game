import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const iface = readFileSync(new URL('../services/IAiProvider.ts', import.meta.url), 'utf8');
const gemini = readFileSync(new URL('../services/geminiProvider.ts', import.meta.url), 'utf8');
const openAi = readFileSync(new URL('../services/openAICompatibleProvider.ts', import.meta.url), 'utf8');
const aiService = readFileSync(new URL('../services/aiService.ts', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../domain/playerJobInterviewRules.ts', import.meta.url), 'utf8');

assert.ok(iface.includes('generatePlayerJobInterviewCandidates(context: PlayerJobInterviewGenerationContextV1)'));
assert.ok(gemini.includes('public async generatePlayerJobInterviewCandidates('));
assert.ok(openAi.includes('public async generatePlayerJobInterviewCandidates('));
assert.ok(gemini.includes('generateValidatedJson(prompt'));
assert.ok(gemini.includes('responseSchema'));
assert.ok(openAi.includes('this.makeRequest(['));
assert.ok(openAi.includes("{ type: 'json_object' }"));
for (const source of [gemini, openAi]) {
  assert.ok(source.includes('WORLD_CONTENT_POLICY_PROMPT'));
  assert.ok(source.includes('面试官候选草案生成器'));
  assert.ok(source.includes('18至150岁'));
  assert.ok(source.includes('不得输出 CharacterId'));
  assert.ok(source.includes('index'));
  assert.ok(source.includes('age'));
}
assert.ok(aiService.includes('export async function generatePlayerJobInterviewCandidateSeeds('));
assert.ok(aiService.includes('provider.generatePlayerJobInterviewCandidates(validatedContext)'));
assert.ok(aiService.includes('validateAiResponse('));
assert.ok(aiService.includes('validatePlayerJobInterviewerCandidateSeedsV1(response, validatedContext)'));
assert.ok(rules.includes('PLAYER_JOB_INTERVIEW_CANDIDATE_AGE_INVALID'));
console.log('V447 Gemini/OpenAI interviewer seed provider and application-layer validation wiring — PASS');
