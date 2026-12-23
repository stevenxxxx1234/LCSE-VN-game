import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [mutation, items, relations, command] = await Promise.all([
  read('services/authoritativeMutation.ts'),
  read('services/itemTransactionService.ts'),
  read('services/authoritativeRelationshipService.ts'),
  read('domain/gameCommand.ts'),
]);
assert.match(mutation, /expectedWorldVersion\?: number/, 'authoritative mutation must accept a pinned preparation version');
assert.match(mutation, /expectedWorldVersion: input\.expectedWorldVersion \?\? \(useGameStore\.getState\(\)\.worldVersion \|\| 0\)/g,
  'both preliminary idempotency envelope and final command must preserve caller-pinned world version');
assert.match(items, /expectedWorldVersion: input\.expectedWorldVersion, mutate: input\.handler/,
  'compound item command must forward the snapshot version captured before planning');
for (const marker of [
  "origin: 'relationship:sync-pair', expectedWorldVersion",
  "origin: 'relationship:remove-pair', expectedWorldVersion",
  'commandId: `relationship.meet:${expectedWorldVersion}:${hash}`',
  "origin: 'relationship:reconcile-character-projections', commandId, expectedWorldVersion",
]) assert.ok(relations.includes(marker), `relationship multi-entity operation must pin its preparation version: ${marker}`);
assert.match(command, /actualWorldVersion !== command\.expectedWorldVersion/,
  'the existing GameCommand world-version compare remains the final fail-closed guard');
const { createGameCommand, GameCommandExecutor, GameCommandConflictError } = require('../.test-build/domain/gameCommand.js');
const executor = new GameCommandExecutor();
const staleCommand = createGameCommand({ commandType: 'item.transaction', actorId: 'system', targetId: null,
  expectedWorldVersion: 7, origin: 'test:stale-plan', parameters: { operation: 'equip' } });
let writes = 0;
assert.throws(() => executor.execute(staleCommand, {
  getWorldVersion: () => 8, getEntityVersion: () => undefined, incrementWorldVersion: () => {},
}, () => { writes += 1; }), GameCommandConflictError);
assert.equal(writes, 0, 'stale multi-entity plan must fail before any write');
console.log('V20.53.3 stale multi-entity preparation version guards passed');
