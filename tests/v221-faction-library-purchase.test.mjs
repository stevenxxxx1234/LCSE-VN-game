import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../services/factionLibraryService.ts', import.meta.url), 'utf8');
const executor = await readFile(new URL('../services/authoritativeMutation.ts', import.meta.url), 'utf8');
const command = await readFile(new URL('../domain/gameCommand.ts', import.meta.url), 'utf8');
const professional = await readFile(new URL('../services/professionalService.ts', import.meta.url), 'utf8');

const serviceStart = source.indexOf('export async function purchaseFactionLibraryBook');
assert.notEqual(serviceStart, -1, 'Faction library purchase entry point must exist');
const service = source.slice(serviceStart);

assert.match(service, /beforeExecute: async \(\) => \{[\s\S]*?await pickupItems\(\[book\]\)[\s\S]*?await useWorldStore\.getState\(\)\._internal_setCountries\(countries\)/,
  'All awaited inventory and faction-store writes must finish in async preflight under the parent snapshot');
assert.match(service, /const committedFaction = locateFaction\(useWorldStore\.getState\(\)\.countries \|\| \[\], input\.factionId\)[\s\S]*?committedOffer\.stockRemaining !== currentPlan\.stockAfter/,
  'The seller ledger, currency and offer stock must be read back and verified after async persistence');

const mutateStart = service.indexOf('mutate: () => {');
assert.notEqual(mutateStart, -1, 'Purchase must finish through the synchronous authoritative handler');
let depth = 0;
let bodyStart = service.indexOf('{', mutateStart);
let end = -1;
for (let i = bodyStart; i < service.length; i += 1) {
  if (service[i] === '{') depth += 1;
  else if (service[i] === '}') {
    depth -= 1;
    if (depth === 0) { end = i + 1; break; }
  }
}
assert.ok(end > bodyStart, 'Purchase mutate handler must have a complete body');
const mutateBody = service.slice(bodyStart, end);
assert.doesNotMatch(mutateBody, /\bawait\b/, 'GameCommand mutate handler must never contain await');
assert.doesNotMatch(service.slice(mutateStart, end), /mutate:\s*async/, 'Async command handlers are forbidden');
assert.match(mutateBody, /const prepared = preparedPurchase[\s\S]*?_internal_updateCharacter[\s\S]*?return prepared\.result/,
  'The synchronous handler must commit the buyer wallet only after async preflight has prepared and verified the seller side');
assert.match(mutateBody, /character\.assets\.currency !== prepared\.currencyBefore[\s\S]*?账本在典籍结算期间发生变化/,
  'Buyer balance must be revalidated at the final synchronous commit point');

assert.match(executor, /beforeExecute\?: \(\) => Promise<void>[\s\S]*?mutate: \(\) => T/,
  'The authoritative mutation contract must continue to separate async preflight from sync mutation');
assert.match(command, /handler: \(\) => T[\s\S]*?const result = handler\(\)[\s\S]*?context\.incrementWorldVersion\(\)/,
  'GameCommandExecutor commits synchronously and must not receive Promise-returning handlers');

for (const [label, marker] of [['hire', 'export async function hireCharacterToFaction'], ['terminate', 'export async function terminateProfessionContract']]) {
  const start = professional.indexOf(marker);
  assert.notEqual(start, -1, `${label} entry point must exist`);
  const end = label === 'hire' ? professional.indexOf('/** Ends an employment contract', start) : professional.indexOf('export interface DeliverProfessionalServiceInput', start);
  const block = professional.slice(start, end);
  assert.match(block, /beforeExecute: async \(\) => \{[\s\S]*?await useWorldStore\.getState\(\)\._internal_setCountries/,
    `${label}: async faction-store writes must complete in preflight under the outer transaction`);
  const handlerStart = block.indexOf('mutate: () => {');
  assert.notEqual(handlerStart, -1, `${label}: synchronous GameCommand handler must exist`);
  let depth = 0;
  const handlerBodyStart = block.indexOf('{', handlerStart);
  let handlerEnd = -1;
  for (let i = handlerBodyStart; i < block.length; i += 1) {
    if (block[i] === '{') depth += 1;
    else if (block[i] === '}') {
      depth -= 1;
      if (depth === 0) { handlerEnd = i + 1; break; }
    }
  }
  assert.ok(handlerEnd > handlerBodyStart, `${label}: handler body must be complete`);
  assert.doesNotMatch(block.slice(handlerBodyStart, handlerEnd), /\bawait\b/,
    `${label}: GameCommand handler must not return before asynchronous world persistence finishes`);
}

console.log('V20.20.1 faction-library and profession async-preflight/sync-commit regression checks passed');
