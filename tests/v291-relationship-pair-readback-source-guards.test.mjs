import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(file, 'utf8');
const service = read('services/authoritativeRelationshipService.ts');
const mutation = read('services/authoritativeMutation.ts');
const transaction = read('services/turnTransaction.ts');
const action = read('services/actionHandler.ts');
const pairWriter = service.slice(service.indexOf('export async function syncRelationshipPair'), service.indexOf('/**\n * Collect the currently observed labels'));
assert.match(pairWriter, /current\._internal_updateCharacter\(latestA[\s\S]*?current\._internal_updateCharacter\(latestB[\s\S]*?relations\.setTags[\s\S]*?assertRelationshipPairReadback/,
  'both Character writes and RelationEdge projection must be followed by readback inside the authoritative mutate callback');
assert.match(pairWriter, /readbackCharacters[\s\S]*?getEdge\(aName, bName\)[\s\S]*?assertRelationshipPairReadback/);
assert.match(mutation, /if \(hasActiveTurnTransaction\(\)\) return executeInside\(\)/,
  'nested pair writes must join the parent transaction rather than commit independently');
assert.match(mutation, /return runTransactionLifecycle\([\s\S]*?beginTurnTransaction[\s\S]*?commitTurnTransaction[\s\S]*?rollbackTurnTransaction/);
assert.match(transaction, /await applySnapshot\(snapshot\)[\s\S]*?gameCommandExecutor\.clearProcessCache\(\)/,
  'rollback must restore the snapshot and clear process-local idempotency cache');
assert.match(action, /async function applyNarrativeRelationshipChanges[\s\S]*?for \(const originalBatch of groupRelationshipProposalsByPair\(candidates\)\)[\s\S]*?await syncRelationshipPair/,
  'Story proposals remain independently committed per pair');
assert.match(action, /async function projectCommittedNarrativeRelationships[\s\S]*?runPostCommitInternalProjection/,
  'relationship projection remains behind the accepted narrative commit boundary');
assert.match(action, /场景文本已保存；\$\{label\}失败/,
  'post-commit projection failure must be reported without retracting accepted story text');
assert.doesNotMatch(pairWriter, /beginTurnTransaction|commitTurnTransaction|rollbackTurnTransaction/,
  'pair writer must not create a second nested snapshot boundary');
console.log('V20.61.17 relationship pair readback source guards passed.');
