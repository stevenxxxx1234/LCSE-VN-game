import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const action = readFileSync(new URL('../services/actionHandler.ts', import.meta.url), 'utf8');
const screen = readFileSync(new URL('../components/GameScreen.tsx', import.meta.url), 'utf8');
const types = readFileSync(new URL('../types.ts', import.meta.url), 'utf8');

const handlerStart = action.indexOf('export async function regenerateEroticSpeechForSegment');
const handlerEnd = action.indexOf('async function refreshEroticStatusForCommittedScene', handlerStart);
assert.ok(handlerStart >= 0 && handlerEnd > handlerStart, 'manual speech handler is exported and bounded');
const handler = action.slice(handlerStart, handlerEnd);
assert.match(handler, /segment\.id === segmentId && segment\.isInteractionSegment/, 'only existing erotic segments are eligible');
assert.match(handler, /generateSpeech\(initialSegment\.story, speechConfig\)/, 'retry synthesizes the stored story text');
assert.match(handler, /useSettingsStore\.getState\(\)\.aiConfig/, 'retry reads the latest saved speech provider/model/voice');
assert.match(handler, /attachAudioToStorySegment\(state\.storyHistory, segmentId, generatedAudioUrl!\)/, 'audio replaces only the target segment media');
assert.match(handler, /waitForGameTurnIdle\(\)/, 'audio projection waits for transaction safety');
assert.match(handler, /manualEroticSpeechInFlight/, 'duplicate requests for the same segment are guarded');
assert.match(handler, /existingError\.startsWith\('语音生成失败：'\)[\s\S]*?clearError\(\)/, 'retry clears only stale speech-related global errors');
assert.doesNotMatch(handler, /dispatchGameAction|handleInteractionAction|generateNarrative/i, 'retry does not invoke text generation or game turn');
assert.match(handler, /previousAudioUrl.*startsWith\('blob:'\)/, 'old object URL is released only after replacement succeeds');

const interactionCardStart = screen.indexOf('{storyHistory.map');
const interactionCardEnd = screen.indexOf('className=\"w-full mt-4\"', interactionCardStart);
const interactionCard = screen.slice(interactionCardStart, interactionCardEnd);
assert.match(interactionCard, /segment\.isInteractionSegment && \([\s\S]*?重新生成语音/, 'every erotic segment renders the retry control irrespective of audioUrl');
const retryButtonIndex = screen.indexOf('aria-label=\"重新生成这段情爱互动文本的语音\"');
const retryBlockStart = screen.lastIndexOf('{segment.isInteractionSegment && (', retryButtonIndex);
const retryBlockEnd = screen.indexOf('\n                                )}', retryButtonIndex);
assert.ok(retryBlockStart >= 0 && retryBlockEnd > retryButtonIndex, 'retry footer block is scoped to interaction segments');
const retryBlock = screen.slice(retryBlockStart, retryBlockEnd);
const retryButtonStart = retryBlock.indexOf('<button');
assert.ok(retryButtonStart >= 0, 'retry button exists in interaction footer');
assert.doesNotMatch(retryBlock.slice(0, retryButtonStart), /segment\.audioUrl\s*&&/, 'retry button rendering is not conditional on current audio success');
assert.match(interactionCard, /disabled=\{speechGenerationBySegment\[segment\.id\]\?\.status === 'generating'\}/, 'retry is disabled while this segment already generates audio');
assert.match(interactionCard, /actionHandler\.regenerateEroticSpeechForSegment\(segment\.id\)/, 'button invokes manual speech-only retry');
assert.match(types, /audioUrl\?: string/, 'existing StorySegment audio field remains compatible; no schema field added');

console.log('Manual erotic speech regeneration regression tests passed.');
