import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const root = path.resolve(new URL('..', import.meta.url).pathname);
const ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js');
require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  module._compile(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true }, fileName: filename }).outputText, filename);
};
const { GameCommandExecutor, createGameCommand } = require(path.join(root, 'domain/gameCommand.ts'));
const { assessAuthoritativeCommandMetaLogic } = require(path.join(root, 'domain/lcse/unifiedMetaLogicBoundary.ts'));

const executor = new GameCommandExecutor();
let worldVersion = 0;
let entityVersion = 1;
let handlerCalls = 0;
const context = {
  getWorldVersion: () => worldVersion,
  getEntityVersion: () => entityVersion,
  incrementWorldVersion: () => { worldVersion += 1; },
};

const command = createGameCommand({
  commandType: 'character.update', actorId: 'system', targetId: 'char-001',
  expectedWorldVersion: 0, expectedEntityVersion: 1, origin: 'v376-test',
  commandId: 'cmd-v376-valid', eventId: 'evt-v376-valid', parameters: { name: 'Lin' },
});

// Before handler execution only result correspondence is unresolved; all structural preconditions pass.
const preflight = assessAuthoritativeCommandMetaLogic({
  commandId: command.commandId, commandType: command.commandType, actorId: command.actorId, targetId: command.targetId,
  expectedWorldVersion: command.expectedWorldVersion, actualWorldVersion: worldVersion,
  expectedEntityVersion: command.expectedEntityVersion, actualEntityVersion: entityVersion,
  eventId: command.eventId, fingerprint: 'fingerprint-v376', handlerAvailable: true,
});
assert.equal(preflight.verdict, 'UNKNOWN');
assert.deepEqual(preflight.unresolvedObligationIds, ['command.result-correspondence']);

const result = executor.execute(command, context, () => { handlerCalls += 1; return { updated: true, characterId: 'char-001' }; });
assert.deepEqual(result, { updated: true, characterId: 'char-001' });
assert.equal(handlerCalls, 1);
assert.equal(worldVersion, 1);

// A stale entity version is rejected before the domain handler can mutate anything.
const stale = createGameCommand({
  commandType: 'character.update', actorId: 'system', targetId: 'char-001',
  expectedWorldVersion: 1, expectedEntityVersion: 0, origin: 'v376-test',
  commandId: 'cmd-v376-stale', eventId: 'evt-v376-stale', parameters: { name: 'Bad' },
});
assert.throws(() => executor.execute(stale, context, () => { handlerCalls += 1; return true; }), /Entity version conflict/);
assert.equal(handlerCalls, 1);

// Invalid post-handler result correspondence is rejected; the surrounding authoritative transaction owns rollback.
const badResult = createGameCommand({
  commandType: 'character.update', actorId: 'system', targetId: 'char-001',
  expectedWorldVersion: 1, expectedEntityVersion: 1, origin: 'v376-test',
  commandId: 'cmd-v376-bad-result', eventId: 'evt-v376-bad-result', parameters: { name: 'BadResult' },
});
const cyclic = {}; cyclic.self = cyclic;
assert.throws(() => executor.execute(badResult, context, () => cyclic), /LCSE L0/);
assert.equal(worldVersion, 1, 'failed result correspondence must not advance worldVersion');
console.log('PASS v376 LCSE L0 authoritative command boundary');
