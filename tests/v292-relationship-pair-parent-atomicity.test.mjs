import assert from 'node:assert/strict';
import path from 'node:path';
const root = process.cwd();
const {
  executeRelationshipPairProjectionWrites,
  RelationshipPairProjectionWriteError,
  mustAbortParentForRelationshipPairFailure,
} = await import(path.join(root, '.test-build/domain/relationshipPairMutation.js'));
const { runTransactionLifecycle } = await import(path.join(root, '.test-build/domain/transactionBoundary.js'));

const clone = value => structuredClone(value);
function makeState() {
  return {
    characters: {
      A: { relationships: [] }, B: { relationships: [] },
      C: { relationships: [] }, D: { relationships: [] },
    },
    edges: {}, commits: 0, rollbacks: 0, before: null,
  };
}
function writePair(state, a, b, { failAt = null, badReadback = false } = {}) {
  executeRelationshipPairProjectionWrites({
    writeCharacterA() {
      state.characters[a].relationships = [{ with: b, type: '同伴' }];
      if (failAt === 'character-a') throw new Error('A write adapter failed after mutation');
    },
    writeCharacterB() {
      state.characters[b].relationships = [{ with: a, type: '同伴' }];
      if (failAt === 'character-b') throw new Error('B write adapter failed after mutation');
    },
    writeRelationEdge() {
      state.edges[[a, b].sort().join('::')] = { a, b, tags: badReadback ? ['错误'] : ['同伴'] };
      if (failAt === 'relation-edge') throw new Error('Edge write adapter failed after mutation');
    },
    readbackAndAssert() {
      if (failAt === 'readback' || state.edges[[a, b].sort().join('::')]?.tags[0] !== '同伴') {
        throw new Error('pair readback mismatch');
      }
    },
  });
}
function adapter(state, { failCommit = false, failRollback = false } = {}) {
  return {
    begin: async () => {
      state.before = clone({ characters: state.characters, edges: state.edges });
      return 'parent-tx';
    },
    commit: async () => {
      if (failCommit) throw new Error('commit barrier failed');
      state.commits += 1;
      state.before = null;
    },
    rollback: async () => {
      state.rollbacks += 1;
      if (failRollback) throw new Error('rollback adapter failed');
      state.characters = clone(state.before.characters);
      state.edges = clone(state.before.edges);
      state.before = null;
    },
  };
}

// The production write sequence wraps failures at each stage, including a
// mutation that changed data before its adapter threw.
for (const phase of ['character-a', 'character-b', 'relation-edge', 'readback']) {
  const state = makeState();
  await assert.rejects(
    runTransactionLifecycle(adapter(state), async () => writePair(state, 'A', 'B', { failAt: phase })),
    error => error instanceof RelationshipPairProjectionWriteError && error.phase === phase,
  );
  assert.deepEqual(state.characters.A.relationships, []);
  assert.deepEqual(state.characters.B.relationships, []);
  assert.deepEqual(state.edges, {});
  assert.equal(state.commits, 0);
  assert.equal(state.rollbacks, 1);
}

// In a nested parent, the failure classifier requires propagation. If swallowed,
// a parent could otherwise commit A's already-written projection.
{
  const state = makeState();
  await assert.rejects(runTransactionLifecycle(adapter(state), async () => {
    try {
      writePair(state, 'A', 'B', { failAt: 'character-b' });
    } catch (error) {
      assert.equal(mustAbortParentForRelationshipPairFailure(error, true), true);
      throw error;
    }
  }), RelationshipPairProjectionWriteError);
  assert.deepEqual(state.characters.A.relationships, []);
  assert.deepEqual(state.characters.B.relationships, []);
  assert.deepEqual(state.edges, {});
  assert.equal(state.commits, 0);
}

// Preflight errors are not classified as partial projection failures; independent
// pair batches can still continue when no write phase was entered.
{
  const ordinaryError = new Error('stale endpoint preflight');
  assert.equal(mustAbortParentForRelationshipPairFailure(ordinaryError, true), false);
  assert.equal(mustAbortParentForRelationshipPairFailure(new RelationshipPairProjectionWriteError('character-a', ordinaryError), false), false);
}

// Two successful pairs in one parent share exactly one commit barrier.
{
  const state = makeState();
  await runTransactionLifecycle(adapter(state), async () => {
    writePair(state, 'A', 'B');
    writePair(state, 'C', 'D');
  });
  assert.equal(state.commits, 1);
  assert.equal(state.rollbacks, 0);
  assert.equal(state.edges['A::B'].tags[0], '同伴');
  assert.equal(state.edges['C::D'].tags[0], '同伴');
}

// Commit-barrier failure rolls back every pair in the parent.
{
  const state = makeState();
  await assert.rejects(runTransactionLifecycle(adapter(state, { failCommit: true }), async () => {
    writePair(state, 'A', 'B');
    writePair(state, 'C', 'D');
  }), /commit barrier failed/);
  assert.deepEqual(state.characters.A.relationships, []);
  assert.deepEqual(state.characters.C.relationships, []);
  assert.deepEqual(state.edges, {});
  assert.equal(state.rollbacks, 1);
}

// A failed rollback leaves the recovery image available instead of pretending
// the partially-mutated state is safe to continue from.
{
  const state = makeState();
  await assert.rejects(runTransactionLifecycle(adapter(state, { failRollback: true }), async () => {
    writePair(state, 'A', 'B', { failAt: 'character-b' });
  }), AggregateError);
  assert.ok(state.before, 'recovery snapshot remains retained');
  assert.equal(state.rollbacks, 1);
}

// Retry after a completed rollback starts from the restored state and commits.
{
  const state = makeState();
  await assert.rejects(runTransactionLifecycle(adapter(state), async () => writePair(state, 'A', 'B', { failAt: 'character-b' })));
  await runTransactionLifecycle(adapter(state), async () => writePair(state, 'A', 'B'));
  assert.equal(state.commits, 1);
  assert.equal(state.edges['A::B'].tags[0], '同伴');
}

console.log('V20.61.18 relationship pair parent-transaction atomicity contracts passed.');
