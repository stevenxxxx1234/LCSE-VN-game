import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const evidence = read('domain/characterLifecycleJournalEvidence.ts');
const journal = read('services/domainEventJournal.ts');
const events = read('domain/domainEvent.ts');
const executor = read('domain/gameCommand.ts');
const characterStore = read('stores/useCharacterStore.ts');
const lifecycle = read('services/characterLifecycle.ts');
const actionHandler = read('services/actionHandler.ts');
const inheritance = read('services/inheritanceService.ts');

assert.match(evidence, /buildCharacterLifecycleJournalEvidenceAudit/);
assert.match(evidence, /completeness:\s*'NOT_ESTABLISHED'/);
assert.match(evidence, /CHARACTER_UPDATE_COMMAND_UNSPECIFIED/);
assert.match(evidence, /WORLD_RESET_COMMAND/);
assert.match(evidence, /INHERITANCE_ASSET_DISTRIBUTION_COMMAND/);
assert.match(evidence, /summaryAvailability/);
assert.match(evidence, /interiorSequenceGapCount/);
assert.doesNotMatch(evidence, /from ['"]\.\.\/services\/domainEventJournal|from ['"]\.\.\/stores\/|executeAuthoritativeMutation|setState\s*\(/,
  'the evidence builder must remain a pure caller-supplied projection');

assert.match(journal, /MAX_DOMAIN_EVENT_RECORDS\s*=\s*20_000/);
assert.match(journal, /\.slice\(-MAX_DOMAIN_EVENT_RECORDS\)/);
assert.match(events, /MAX_JSON_BYTES\s*=\s*8_192/);
assert.match(events, /depth > 5/);
assert.match(events, /value\.slice\(0, MAX_TEXT\)/);
assert.match(executor, /this\.commitObserver\?\.\(/);
assert.ok(executor.indexOf('const result = handler();') < executor.indexOf('this.commitObserver?.('),
  'commit observer runs only after the command handler returns successfully');
assert.match(characterStore, /commandType: 'character\.clear'/);
assert.match(characterStore, /commandType: 'character\.remove'/);
assert.match(lifecycle, /commandType: 'character\.purge'/);
assert.match(actionHandler, /commandType: 'world\.reset'/);
assert.match(inheritance, /commandType: 'inheritance\.distribute'/);
console.log('V20.58.7 source guards passed: bounded journal evidence, explicit command/status semantics, no gameplay wiring.');
