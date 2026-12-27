import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [ability, ledger, bindings, transaction, snapshot, save] = await Promise.all([
  read('services/abilityService.ts'),
  read('domain/professionBookStudyReceiptLedger.ts'),
  read('domain/professionBookItemBindingRules.ts'),
  read('services/turnTransaction.ts'),
  read('services/turnSnapshotContract.ts'),
  read('domain/saveBundleContract.ts'),
]);

assert.match(ability, /function appendBoundProfessionBookStudyReceipt/);
assert.match(ability, /input\.bookItem\.type !== ItemType\.PROFESSION_BOOK/);
assert.match(ability, /resolveCurrentProfessionBookItemBindingsV1\(bindingState\)/,
  'receipt issuance requires an existing current physical-item binding');
assert.match(ability, /appendProfessionBookStudyReceiptV1\(ledger/);
assert.match(ability, /validateProfessionBookStudyReceiptLedgerV1\(readback/);
assert.match(ability, /requestId: 'request\.book-study\.' \+ token/);
assert.match(ability, /sourceEventId: 'event\.book-study\.' \+ token/);

const playerStart = ability.indexOf('export async function studyAbilityBook');
const playerEnd = ability.indexOf('export async function forgetAbility', playerStart);
assert.ok(playerStart >= 0 && playerEnd > playerStart);
const player = ability.slice(playerStart, playerEnd);
assert.match(player, /const studyStartedAtWorldHours = useGameStore\.getState\(\)\.gameTimeInHours/);
assert.match(player, /beforeCommit: \(\) => advanceWorldTime\(studyDays \* 24\)/,
  'player reading keeps the existing world-time and daily-tick pipeline');
assert.match(player, /appendBoundProfessionBookStudyReceipt\(\{[\s\S]*?startedAtWorldHours: studyStartedAtWorldHours[\s\S]*?completedAtWorldHours: useGameStore\.getState\(\)\.gameTimeInHours[\s\S]*?studyHours: studyDays \* 24/);
assert.match(player, /learningSource = abilityReadback\.learningSources\?\.find\(row =>\s*row\.kind === 'book' && row\.sourceId === bookId/);

assert.match(player, /BOOK_STUDY_POST_COMMAND_READBACK_MISMATCH/);
assert.match(player, /assertBoundProfessionBookStudyReceipt\\(/,
  'player command-cache replay must verify the receipt after the mutation boundary');

const npcStart = ability.indexOf('export async function executeNpcBookStudyDuringWorldTick');
const npcEnd = ability.indexOf('export async function executeNpcWorkShiftDuringWorldTick', npcStart);
assert.ok(npcStart >= 0 && npcEnd > npcStart);
const npc = ability.slice(npcStart, npcEnd);
assert.doesNotMatch(npc, /advanceWorldTime\s*\(/, 'NPC study remains inside the parent world.advance tick');
assert.match(npc, /appendBoundProfessionBookStudyReceipt\(\{[\s\S]*?startedAtWorldHours: contract\.createdAtWorldHours[\s\S]*?completedAtWorldHours: input\.worldTimeHours[\s\S]*?studyHours: contract\.durationHours/);
assert.match(npc, /assertBoundProfessionBookStudyReceipt\(/,
  'NPC command-cache replay is independently checked against committed receipt readback');
assert.match(npc, /sourceBookConsumed: false/);
assert.doesNotMatch(npc, /removeItem|removeItemFromInventory|_internal_removeItem/,
  'study receipt does not consume the physical book');

assert.match(ledger, /bindingAtStart\.bindingVersion !== bindingAtCompletion\.bindingVersion/);
assert.match(ledger, /itemFingerprint/);
assert.match(ledger, /resolveProfessionBookStudyEvidenceV1/);
assert.match(ledger, /status: missingBookIds\.length \? 'UNKNOWN' : 'RESOLVED'/);
assert.match(bindings, /export function resolveCurrentProfessionBookItemBindingsV1/);

assert.match(transaction, /professionBookStudyReceiptLedger: cloneSerializable/);
assert.match(transaction, /validateProfessionBookStudyReceiptLedgerV1\(/);
assert.match(transaction, /professionBookStudyReceiptLedger: restoredBookStudyReceiptLedger/);
assert.match(snapshot, /validateProfessionBookStudyReceiptLedgerV1\(/);
assert.match(save, /validateProfessionBookStudyReceiptLedgerV1\(/);

console.log('PRE-09/V522-03 bound Profession Book player/NPC study receipt integration and rollback guards: PASS');
